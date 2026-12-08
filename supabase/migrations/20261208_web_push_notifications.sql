CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  platform text DEFAULT 'unknown',
  user_agent text,
  notifications_enabled boolean NOT NULL DEFAULT true,
  class_reminders boolean NOT NULL DEFAULT true,
  task_reminders boolean NOT NULL DEFAULT true,
  event_reminders boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx
  ON public.push_subscriptions (user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users manage own push subscriptions"
  ON public.push_subscriptions
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.pomodoro_push_schedules (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phase text NOT NULL CHECK (phase IN ('study', 'break')),
  status text NOT NULL CHECK (status IN ('idle', 'running', 'paused', 'ringing')),
  phase_ends_at timestamptz,
  study_minutes integer NOT NULL DEFAULT 25,
  break_minutes integer NOT NULL DEFAULT 5,
  notified_for_end_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS pomodoro_push_schedules_due_idx
  ON public.pomodoro_push_schedules (status, phase_ends_at);

ALTER TABLE public.pomodoro_push_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own pomodoro schedules" ON public.pomodoro_push_schedules;
CREATE POLICY "Users manage own pomodoro schedules"
  ON public.pomodoro_push_schedules
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.push_delivery_log (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dedupe_key text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (user_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS push_delivery_log_sent_idx
  ON public.push_delivery_log (sent_at);

ALTER TABLE public.push_delivery_log ENABLE ROW LEVEL SECURITY;

-- Note: Seed vault secrets 'vapid_public_key', 'vapid_private_key', and 'push_cron_secret'
-- via Supabase Vault out-of-band before enabling the cron job in a new environment.

CREATE OR REPLACE FUNCTION public.get_push_runtime_secrets()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_pub text;
  v_priv text;
  v_cron text;
BEGIN
  SELECT decrypted_secret INTO v_pub FROM vault.decrypted_secrets WHERE name = 'vapid_public_key' LIMIT 1;
  SELECT decrypted_secret INTO v_priv FROM vault.decrypted_secrets WHERE name = 'vapid_private_key' LIMIT 1;
  SELECT decrypted_secret INTO v_cron FROM vault.decrypted_secrets WHERE name = 'push_cron_secret' LIMIT 1;

  RETURN jsonb_build_object(
    'vapid_public_key', v_pub,
    'vapid_private_key', v_priv,
    'push_cron_secret', v_cron
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_push_runtime_secrets() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_push_runtime_secrets() FROM anon;
REVOKE ALL ON FUNCTION public.get_push_runtime_secrets() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_push_runtime_secrets() TO service_role;

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'unikl-hub-push-reminders' LIMIT 1;
  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;
END;
$$;

SELECT cron.schedule(
  'unikl-hub-push-reminders',
  '* * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://tsmozdodmnjgyguchyhn.supabase.co/functions/v1/push-dispatch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'push_cron_secret' LIMIT 1)
    ),
    body := jsonb_build_object('source', 'pg_cron', 'triggered_at', now()),
    timeout_milliseconds := 5000
  );
  $cron$
);
