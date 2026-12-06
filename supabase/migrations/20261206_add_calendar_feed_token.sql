ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS calendar_feed_token text UNIQUE
  DEFAULT (replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));

UPDATE public.profiles
SET calendar_feed_token = (replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
WHERE calendar_feed_token IS NULL;

CREATE OR REPLACE FUNCTION public.get_or_create_calendar_feed_token()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_token text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT calendar_feed_token INTO v_token
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND THEN
    v_token := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
    INSERT INTO public.profiles (id, name, calendar_feed_token)
    VALUES (v_uid, 'Student', v_token)
    ON CONFLICT (id) DO UPDATE
      SET calendar_feed_token = COALESCE(public.profiles.calendar_feed_token, EXCLUDED.calendar_feed_token)
    RETURNING calendar_feed_token INTO v_token;
  ELSIF v_token IS NULL THEN
    v_token := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
    UPDATE public.profiles
    SET calendar_feed_token = v_token, updated_at = timezone('utc'::text, now())
    WHERE id = v_uid;
  END IF;

  RETURN v_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.rotate_calendar_feed_token()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_token text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_token := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  UPDATE public.profiles
  SET calendar_feed_token = v_token, updated_at = timezone('utc'::text, now())
  WHERE id = v_uid;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, name, calendar_feed_token)
    VALUES (v_uid, 'Student', v_token);
  END IF;

  RETURN v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_create_calendar_feed_token() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_or_create_calendar_feed_token() TO authenticated;
REVOKE ALL ON FUNCTION public.rotate_calendar_feed_token() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rotate_calendar_feed_token() TO authenticated;
