CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 1. Activity tracking & warning columns on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_active_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  ADD COLUMN IF NOT EXISTS inactivity_warn_30d_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS inactivity_warn_7d_sent_at timestamptz;

-- 2. Safe backfill from existing profile, auth.users, and user-owned table activity
UPDATE public.profiles p
SET last_active_at = COALESCE(
  GREATEST(
    p.updated_at,
    p.created_at,
    (SELECT GREATEST(u.last_sign_in_at, u.created_at) FROM auth.users u WHERE u.id = p.id),
    (SELECT MAX(COALESCE(c.updated_at, c.created_at)) FROM public.classes c WHERE c.user_id = p.id),
    (SELECT MAX(COALESCE(s.updated_at, s.created_at)) FROM public.semesters s WHERE s.user_id = p.id),
    (SELECT MAX(COALESCE(t.updated_at, t.created_at)) FROM public.tasks t WHERE t.user_id = p.id),
    (SELECT MAX(COALESCE(a.updated_at, a.created_at)) FROM public.achievements a WHERE a.user_id = p.id),
    (SELECT MAX(COALESCE(e.updated_at, e.created_at)) FROM public.calendar_events e WHERE e.user_id = p.id),
    (SELECT MAX(COALESCE(x.updated_at, x.created_at)) FROM public.exams x WHERE x.user_id = p.id),
    (SELECT MAX(COALESCE(ar.updated_at, ar.created_at)) FROM public.attendance_records ar WHERE ar.user_id = p.id),
    (SELECT MAX(COALESCE(fi.updated_at, fi.created_at)) FROM public.student_finance_items fi WHERE fi.user_id = p.id)
  ),
  timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS profiles_inactive_cleanup_idx
  ON public.profiles (last_active_at)
  WHERE COALESCE(is_admin, false) = false;

-- 3. Authenticated heartbeat RPC: resets last_active_at and clears prior inactivity warning flags
CREATE OR REPLACE FUNCTION public.touch_student_activity()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := timezone('utc'::text, now());
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unauthorized');
  END IF;

  UPDATE public.profiles
  SET last_active_at = v_now,
      inactivity_warn_30d_sent_at = NULL,
      inactivity_warn_7d_sent_at = NULL
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'ok', true,
    'last_active_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.touch_student_activity() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.touch_student_activity() FROM anon;
GRANT EXECUTE ON FUNCTION public.touch_student_activity() TO authenticated;

-- 4. Privacy-safe audit log table (zero PII)
CREATE TABLE IF NOT EXISTS public.account_cleanup_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  dry_run boolean NOT NULL DEFAULT false,
  action text NOT NULL CHECK (action IN ('warn_30d', 'warn_7d', 'deleted', 'summary', 'error')),
  scanned_count integer NOT NULL DEFAULT 0,
  warned_30d_count integer NOT NULL DEFAULT 0,
  warned_7d_count integer NOT NULL DEFAULT 0,
  deleted_count integer NOT NULL DEFAULT 0,
  skipped_admin_count integer NOT NULL DEFAULT 0,
  storage_files_deleted integer NOT NULL DEFAULT 0,
  details jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS account_cleanup_log_run_at_idx
  ON public.account_cleanup_log (run_at DESC);

ALTER TABLE public.account_cleanup_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Deny all client access to account_cleanup_log" ON public.account_cleanup_log;
CREATE POLICY "Deny all client access to account_cleanup_log"
  ON public.account_cleanup_log
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- 5. Vault secret + service_role-only runtime accessor + daily pg_cron job (0 19 * * * UTC = 3:00 AM MYT)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cleanup_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'cleanup_cron_secret',
      'Shared cron secret for cleanup-inactive-accounts Edge Function'
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_cleanup_runtime_secrets()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_cron text;
BEGIN
  SELECT decrypted_secret INTO v_cron
  FROM vault.decrypted_secrets
  WHERE name = 'cleanup_cron_secret'
  LIMIT 1;

  RETURN jsonb_build_object(
    'cleanup_cron_secret', v_cron
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_cleanup_runtime_secrets() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_cleanup_runtime_secrets() FROM anon;
REVOKE ALL ON FUNCTION public.get_cleanup_runtime_secrets() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_cleanup_runtime_secrets() TO service_role;

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'unikl-hub-inactive-account-cleanup'
  LIMIT 1;

  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;
END;
$$;

SELECT cron.schedule(
  'unikl-hub-inactive-account-cleanup',
  '0 19 * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://tsmozdodmnjgyguchyhn.supabase.co/functions/v1/cleanup-inactive-accounts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cleanup-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cleanup_cron_secret' LIMIT 1)
    ),
    body := jsonb_build_object('source', 'pg_cron', 'triggered_at', now()),
    timeout_milliseconds := 60000
  );
  $cron$
);
