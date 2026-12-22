-- Global Academic Calendar (readable by all authenticated students, editable by admin)
-- Admin privilege flag + pgcrypto-hashed dedicated Admin Console password RPCs
-- Admin Feedback Inbox read/review RLS policies

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Admin flag on profiles (protected against self-promotion)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET is_admin = true
WHERE id = 'cf9f9c19-7d66-4ba1-985a-ce8ac036aaf7';

CREATE OR REPLACE FUNCTION public.prevent_profile_is_admin_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot modify admin privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_is_admin_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_is_admin_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_is_admin_escalation();

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_admin FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

-- 2. Private Admin Console password table (RLS enabled, ZERO direct client policies)
CREATE TABLE IF NOT EXISTS public.admin_secrets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  passcode_hash text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_secrets ENABLE ROW LEVEL SECURITY;

-- RPC: check if current admin has configured their Admin Console password
CREATE OR REPLACE FUNCTION public.admin_has_passcode()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT public.is_current_user_admin() THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.admin_secrets WHERE user_id = auth.uid()
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.admin_has_passcode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_has_passcode() TO authenticated;

-- RPC: first-time Admin Console password setup (bcrypt via pgcrypto)
CREATE OR REPLACE FUNCTION public.admin_setup_passcode(new_passcode text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  cleaned text := COALESCE(new_passcode, '');
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin access required.');
  END IF;

  IF EXISTS (SELECT 1 FROM public.admin_secrets WHERE user_id = auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin password is already set. Use Change Password instead.');
  END IF;

  IF length(trim(cleaned)) < 6 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin password must be at least 6 characters.');
  END IF;

  INSERT INTO public.admin_secrets (user_id, passcode_hash, failed_attempts, locked_until, updated_at)
  VALUES (auth.uid(), crypt(cleaned, gen_salt('bf', 10)), 0, NULL, now());

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_setup_passcode(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_setup_passcode(text) TO authenticated;

-- RPC: verify Admin Console password with 5-attempt / 5-minute lockout
CREATE OR REPLACE FUNCTION public.admin_verify_passcode(passcode text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  rec public.admin_secrets%ROWTYPE;
  next_attempts integer;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin access required.');
  END IF;

  SELECT * INTO rec FROM public.admin_secrets WHERE user_id = auth.uid();
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admin password has not been set yet.');
  END IF;

  IF rec.locked_until IS NOT NULL AND rec.locked_until > now() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'locked', true,
      'error', 'Too many failed attempts. Try again in a few minutes.'
    );
  END IF;

  IF crypt(COALESCE(passcode, ''), rec.passcode_hash) = rec.passcode_hash THEN
    UPDATE public.admin_secrets
    SET failed_attempts = 0, locked_until = NULL
    WHERE user_id = auth.uid();
    RETURN jsonb_build_object('ok', true);
  END IF;

  next_attempts := COALESCE(rec.failed_attempts, 0) + 1;
  IF next_attempts >= 5 THEN
    UPDATE public.admin_secrets
    SET failed_attempts = 0, locked_until = now() + interval '5 minutes'
    WHERE user_id = auth.uid();
    RETURN jsonb_build_object(
      'ok', false,
      'locked', true,
      'remaining_attempts', 0,
      'error', 'Too many failed attempts. Locked for 5 minutes.'
    );
  ELSE
    UPDATE public.admin_secrets
    SET failed_attempts = next_attempts
    WHERE user_id = auth.uid();
    RETURN jsonb_build_object(
      'ok', false,
      'remaining_attempts', GREATEST(0, 5 - next_attempts),
      'error', format('Incorrect admin password. %s attempt(s) remaining.', 5 - next_attempts)
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_verify_passcode(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_verify_passcode(text) TO authenticated;

-- RPC: change Admin Console password anytime after verifying current password
CREATE OR REPLACE FUNCTION public.admin_change_passcode(current_passcode text, new_passcode text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  verify_res jsonb;
  cleaned_new text := COALESCE(new_passcode, '');
BEGIN
  verify_res := public.admin_verify_passcode(current_passcode);
  IF COALESCE((verify_res ->> 'ok')::boolean, false) IS NOT TRUE THEN
    RETURN verify_res;
  END IF;

  IF length(trim(cleaned_new)) < 6 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'New admin password must be at least 6 characters.');
  END IF;

  UPDATE public.admin_secrets
  SET passcode_hash = crypt(cleaned_new, gen_salt('bf', 10)),
      failed_attempts = 0,
      locked_until = NULL,
      updated_at = now()
  WHERE user_id = auth.uid();

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_change_passcode(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_change_passcode(text, text) TO authenticated;

-- 3. Feedback review tracking & admin-only read/update RLS
ALTER TABLE public.feedback
  ADD COLUMN IF NOT EXISTS reviewed boolean NOT NULL DEFAULT false;

ALTER TABLE public.feedback
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

DROP POLICY IF EXISTS feedback_admin_select ON public.feedback;
CREATE POLICY feedback_admin_select
  ON public.feedback
  FOR SELECT
  TO authenticated
  USING (public.is_current_user_admin());

DROP POLICY IF EXISTS feedback_admin_update ON public.feedback;
CREATE POLICY feedback_admin_update
  ON public.feedback
  FOR UPDATE
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 4. Shared global Academic Calendar table (readable by all students, editable by admin)
CREATE TABLE IF NOT EXISTS public.academic_calendar_phases (
  id text PRIMARY KEY,
  session_id text NOT NULL,
  session_title text NOT NULL,
  session_code text NOT NULL,
  session_short_label text NOT NULL,
  is_short_sem boolean NOT NULL DEFAULT false,
  activity text NOT NULL,
  kind text NOT NULL,
  start_date text NOT NULL,
  end_date text NOT NULL,
  duration_label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.academic_calendar_phases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS academic_calendar_read_all ON public.academic_calendar_phases;
CREATE POLICY academic_calendar_read_all
  ON public.academic_calendar_phases
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS academic_calendar_admin_insert ON public.academic_calendar_phases;
CREATE POLICY academic_calendar_admin_insert
  ON public.academic_calendar_phases
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS academic_calendar_admin_update ON public.academic_calendar_phases;
CREATE POLICY academic_calendar_admin_update
  ON public.academic_calendar_phases
  FOR UPDATE
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS academic_calendar_admin_delete ON public.academic_calendar_phases;
CREATE POLICY academic_calendar_admin_delete
  ON public.academic_calendar_phases
  FOR DELETE
  TO authenticated
  USING (public.is_current_user_admin());

-- Seed all 22 official UniKL Academic Calendar 2027/2028 phases (Table 1a: 14w - 7w - 14w)
INSERT INTO public.academic_calendar_phases (
  id, session_id, session_title, session_code, session_short_label, is_short_sem,
  activity, kind, start_date, end_date, duration_label, sort_order
) VALUES
  ('2026-2027-2-registration', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'New Intake Registration', 'registration', '2027-02-27', '2027-02-27', '1 day', 1),
  ('2026-2027-2-orientation', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'Welcoming Orientation Week', 'orientation', '2027-02-28', '2027-03-02', '3 days', 2),
  ('2026-2027-2-lectures-1', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'Lectures (Part 1)', 'lectures', '2027-03-03', '2027-04-16', '7 weeks', 3),
  ('2026-2027-2-mid-break', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'Mid-Semester Break', 'mid-break', '2027-04-19', '2027-04-25', '1 week', 4),
  ('2026-2027-2-lectures-2', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'Lectures (Part 2)', 'lectures', '2027-04-26', '2027-06-15', '7 weeks', 5),
  ('2026-2027-2-revision', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'Revision Week', 'revision', '2027-06-16', '2027-06-20', '5 days', 6),
  ('2026-2027-2-exam', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'Final Examination', 'exam', '2027-06-21', '2027-07-04', '2 weeks', 7),
  ('2026-2027-2-sem-break', '2026-2027-2', 'MARCH 2027', '2026/2027-2', 'Mar 2027', false, 'Semester Break', 'sem-break', '2027-07-05', '2027-07-20', '2 weeks', 8),

  ('2026-2027-3-registration', '2026-2027-3', 'JULY 2027', '2026/2027-3 (short sem.)', 'Jul 2027', true, 'New Intake Registration', 'registration', '2027-07-17', '2027-07-17', '1 day', 9),
  ('2026-2027-3-orientation', '2026-2027-3', 'JULY 2027', '2026/2027-3 (short sem.)', 'Jul 2027', true, 'Welcoming Orientation Week', 'orientation', '2027-07-18', '2027-07-20', '3 days', 10),
  ('2026-2027-3-lectures', '2026-2027-3', 'JULY 2027', '2026/2027-3 (short sem.)', 'Jul 2027', true, 'Lectures (Short Sem.)', 'lectures', '2027-07-21', '2027-09-07', '7 weeks', 11),
  ('2026-2027-3-revision', '2026-2027-3', 'JULY 2027', '2026/2027-3 (short sem.)', 'Jul 2027', true, 'Revision Week', 'revision', '2027-09-08', '2027-09-12', '5 days', 12),
  ('2026-2027-3-exam', '2026-2027-3', 'JULY 2027', '2026/2027-3 (short sem.)', 'Jul 2027', true, 'Final Examination', 'exam', '2027-09-13', '2027-09-19', '1 week', 13),
  ('2026-2027-3-sem-break', '2026-2027-3', 'JULY 2027', '2026/2027-3 (short sem.)', 'Jul 2027', true, 'Semester Break', 'sem-break', '2027-09-20', '2027-10-03', '2 weeks', 14),

  ('2027-2028-1-registration', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'New Intake Registration', 'registration', '2027-09-25', '2027-09-25', '1 day', 15),
  ('2027-2028-1-orientation', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'Welcoming Orientation Week', 'orientation', '2027-09-26', '2027-09-28', '3 days', 16),
  ('2027-2028-1-lectures-1', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'Lectures (Part 1)', 'lectures', '2027-10-04', '2027-11-19', '7 weeks', 17),
  ('2027-2028-1-mid-break', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'Mid-Semester Break', 'mid-break', '2027-11-22', '2027-11-28', '1 week', 18),
  ('2027-2028-1-lectures-2', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'Lectures (Part 2)', 'lectures', '2027-11-29', '2028-01-14', '7 weeks', 19),
  ('2027-2028-1-revision', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'Revision Week', 'revision', '2028-01-17', '2028-01-21', '5 days', 20),
  ('2027-2028-1-exam', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'Final Examination', 'exam', '2028-01-22', '2028-02-06', '2 weeks', 21),
  ('2027-2028-1-sem-break', '2027-2028-1', 'OCTOBER 2027', '2027/2028-1', 'Oct 2027', false, 'Semester Break', 'sem-break', '2028-02-07', '2028-03-07', '4 weeks', 22)
ON CONFLICT (id) DO NOTHING;
