ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS semester_start_date text;

CREATE TABLE IF NOT EXISTS public.attendance_records (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id text NOT NULL,
  course_code text NOT NULL,
  subject text NOT NULL,
  lecturer text NOT NULL DEFAULT '',
  class_type text,
  room text,
  session_date text NOT NULL,
  start_time text NOT NULL,
  end_time text NOT NULL,
  status text NOT NULL DEFAULT 'Present'
    CHECK (status IN ('Present', 'Late', 'Absent', 'Medical Leave', 'Cancelled')),
  source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('qr', 'manual', 'leave')),
  qr_fingerprint text,
  remark text,
  scanned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS attendance_records_user_date_idx
  ON public.attendance_records (user_id, session_date);

ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own attendance records" ON public.attendance_records;
CREATE POLICY "Users manage own attendance records"
  ON public.attendance_records
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
