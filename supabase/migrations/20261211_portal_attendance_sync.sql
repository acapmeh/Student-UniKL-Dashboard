ALTER TABLE public.attendance_records
  DROP CONSTRAINT IF EXISTS attendance_records_source_check;

ALTER TABLE public.attendance_records
  ADD CONSTRAINT attendance_records_source_check
  CHECK (source IN ('qr', 'manual', 'leave', 'portal'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS portal_attendance_meta jsonb;
