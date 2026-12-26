ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS scan_lat double precision,
  ADD COLUMN IF NOT EXISTS scan_lng double precision,
  ADD COLUMN IF NOT EXISTS scan_accuracy_m integer,
  ADD COLUMN IF NOT EXISTS scan_location_status text,
  ADD COLUMN IF NOT EXISTS scan_location_label text,
  ADD COLUMN IF NOT EXISTS scan_campus_name text,
  ADD COLUMN IF NOT EXISTS scan_distance_m integer,
  ADD COLUMN IF NOT EXISTS scan_location_at timestamptz;

ALTER TABLE public.attendance_records
  DROP CONSTRAINT IF EXISTS attendance_records_scan_location_status_check;

ALTER TABLE public.attendance_records
  ADD CONSTRAINT attendance_records_scan_location_status_check
  CHECK (
    scan_location_status IS NULL
    OR scan_location_status IN ('on_campus', 'off_campus_flagged', 'online', 'not_required')
  );

CREATE INDEX IF NOT EXISTS attendance_records_scan_location_status_idx
  ON public.attendance_records (user_id, scan_location_status)
  WHERE scan_location_status IS NOT NULL;
