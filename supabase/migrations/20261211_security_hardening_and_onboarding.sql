-- UniKL Hub Security Hardening & First-Time User Onboarding Migration
-- 1. Add profiles.onboarding_completed (backfill true for existing users, false for new signups)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET onboarding_completed = true
WHERE onboarding_completed = false;

-- 2. Enforce unique Student ID across non-empty profiles
CREATE UNIQUE INDEX IF NOT EXISTS profiles_student_id_unique_idx
  ON public.profiles (lower(trim(student_id)))
  WHERE student_id IS NOT NULL AND trim(student_id) <> '';

-- 3. Auto-create student profile when a user registers via official supabase.auth.signUp()
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''), 'Student');
  v_student_id text := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'student_id'), ''), '');
  v_program text := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'program'), ''), 'Bachelor of Financial Technology');
BEGIN
  INSERT INTO public.profiles (
    id,
    name,
    student_id,
    program,
    current_semester,
    target_cgpa,
    onboarding_completed
  )
  VALUES (
    NEW.id,
    v_name,
    v_student_id,
    v_program,
    'Semester 1',
    3.85,
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_profile();

REVOKE ALL ON FUNCTION public.handle_new_user_profile() FROM PUBLIC, anon, authenticated;

-- 4. Drop legacy insecure registration RPC (replaced by official supabase.auth.signUp + email verification)
DROP FUNCTION IF EXISTS public.register_student(text, text, text, text, text);

-- 5. Restrict calendar feed token RPCs strictly to authenticated users
REVOKE ALL ON FUNCTION public.get_or_create_calendar_feed_token() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_calendar_feed_token() TO authenticated;

REVOKE ALL ON FUNCTION public.rotate_calendar_feed_token() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_calendar_feed_token() TO authenticated;

-- 6. Create rate-limit tracking table for Forgot Email lookup (service/SECURITY DEFINER only)
CREATE TABLE IF NOT EXISTS public.auth_lookup_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_lookup_attempts_sid_time_idx
  ON public.auth_lookup_attempts (student_id, attempted_at DESC);

ALTER TABLE public.auth_lookup_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Deny all client access to auth lookup attempts" ON public.auth_lookup_attempts;
CREATE POLICY "Deny all client access to auth lookup attempts"
  ON public.auth_lookup_attempts
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- 7. Harden lookup_student_email with exact full-name matching + DB rate limit (5 attempts / 15 min)
CREATE OR REPLACE FUNCTION public.lookup_student_email(p_student_id text, p_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sid text := lower(trim(coalesce(p_student_id, '')));
  v_name text := lower(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'));
  v_attempts integer := 0;
  v_email text;
  v_local text;
  v_domain text;
  v_masked text;
BEGIN
  DELETE FROM public.auth_lookup_attempts
  WHERE attempted_at < now() - interval '24 hours';

  IF length(v_sid) < 5 OR length(v_name) < 3 THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT count(*)::integer
    INTO v_attempts
  FROM public.auth_lookup_attempts
  WHERE student_id = v_sid
    AND attempted_at > now() - interval '15 minutes';

  IF v_attempts >= 5 THEN
    RETURN jsonb_build_object('found', false, 'rate_limited', true);
  END IF;

  INSERT INTO public.auth_lookup_attempts (student_id)
  VALUES (v_sid);

  SELECT u.email
    INTO v_email
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE lower(trim(coalesce(p.student_id, ''))) = v_sid
    AND lower(regexp_replace(trim(coalesce(p.name, '')), '\s+', ' ', 'g')) = v_name
  LIMIT 1;

  IF v_email IS NULL OR position('@' IN v_email) = 0 THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  v_local := split_part(v_email, '@', 1);
  v_domain := split_part(v_email, '@', 2);

  IF length(v_local) >= 5 THEN
    v_masked := left(v_local, 2) || '***' || right(v_local, 2) || '@' || v_domain;
  ELSIF length(v_local) >= 1 THEN
    v_masked := left(v_local, 1) || '***@' || v_domain;
  ELSE
    v_masked := '***@' || v_domain;
  END IF;

  RETURN jsonb_build_object('found', true, 'masked_email', v_masked);
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_student_email(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_student_email(text, text) TO anon, authenticated;

-- 8. Add explicit deny-all client RLS policy on push_delivery_log (Edge Functions use service_role)
ALTER TABLE public.push_delivery_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Deny all client access to push delivery log" ON public.push_delivery_log;
CREATE POLICY "Deny all client access to push delivery log"
  ON public.push_delivery_log
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
