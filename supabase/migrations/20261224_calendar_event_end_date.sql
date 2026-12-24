-- Support multi-day calendar events with optional inclusive end_date (YYYY-MM-DD)
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS end_date text;
