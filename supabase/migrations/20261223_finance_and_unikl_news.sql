-- Seed October 2026 (2026/2027-1) academic calendar session
-- Add finance_prefs to profiles
-- Create student_finance_items (per-student RLS)
-- Create unikl_news (global news, admin-write / authenticated-read RLS)
-- Configure public news-images storage bucket (admin-write / public-read)

-- 1. Seed October 2026 (2026/2027-1) into public.academic_calendar_phases
INSERT INTO public.academic_calendar_phases (
  id, session_id, session_title, session_code, session_short_label, is_short_sem,
  activity, kind, start_date, end_date, duration_label, sort_order
) VALUES
  ('2026-2027-1-lectures-1', '2026-2027-1', 'OCTOBER 2026', '2026/2027-1', 'Oct 2026', false, 'Lectures (Part 1)', 'lectures', '2026-10-12', '2026-11-29', '7 weeks', -6),
  ('2026-2027-1-mid-break', '2026-2027-1', 'OCTOBER 2026', '2026/2027-1', 'Oct 2026', false, 'Mid-Semester Break', 'mid-break', '2026-11-30', '2026-12-06', '1 week', -5),
  ('2026-2027-1-lectures-2', '2026-2027-1', 'OCTOBER 2026', '2026/2027-1', 'Oct 2026', false, 'Lectures (Part 2)', 'lectures', '2026-12-07', '2027-01-24', '7 weeks', -4),
  ('2026-2027-1-revision', '2026-2027-1', 'OCTOBER 2026', '2026/2027-1', 'Oct 2026', false, 'Study Week', 'revision', '2027-01-25', '2027-01-29', '5 days', -3),
  ('2026-2027-1-exam', '2026-2027-1', 'OCTOBER 2026', '2026/2027-1', 'Oct 2026', false, 'Final Examination', 'exam', '2027-01-30', '2027-02-14', '2 weeks', -2),
  ('2026-2027-1-sem-break', '2026-2027-1', 'OCTOBER 2026', '2026/2027-1', 'Oct 2026', false, 'Semester Break', 'sem-break', '2027-02-15', '2027-02-28', '2 weeks', -1)
ON CONFLICT (id) DO UPDATE SET
  session_id = EXCLUDED.session_id,
  session_title = EXCLUDED.session_title,
  session_code = EXCLUDED.session_code,
  session_short_label = EXCLUDED.session_short_label,
  is_short_sem = EXCLUDED.is_short_sem,
  activity = EXCLUDED.activity,
  kind = EXCLUDED.kind,
  start_date = EXCLUDED.start_date,
  end_date = EXCLUDED.end_date,
  duration_label = EXCLUDED.duration_label,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- 2. Add finance_prefs JSONB column to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS finance_prefs jsonb;

-- 3. Student Finance items table (strictly per-user RLS)
CREATE TABLE IF NOT EXISTS public.student_finance_items (
  id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL,
  semester text NOT NULL,
  total_amount numeric(12,2) NOT NULL DEFAULT 0,
  paid_amount numeric(12,2) NOT NULL DEFAULT 0,
  sponsor text NOT NULL DEFAULT 'Self-Sponsored',
  covered_by_mara boolean NOT NULL DEFAULT false,
  accommodation_type text,
  billing_cycle text DEFAULT 'per_semester',
  programme_id text,
  student_type text DEFAULT 'local',
  due_date text,
  receipt_ref text,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, user_id)
);

CREATE INDEX IF NOT EXISTS student_finance_items_user_updated_idx
  ON public.student_finance_items (user_id, updated_at DESC);

ALTER TABLE public.student_finance_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS student_finance_items_select_own ON public.student_finance_items;
CREATE POLICY student_finance_items_select_own
  ON public.student_finance_items
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS student_finance_items_insert_own ON public.student_finance_items;
CREATE POLICY student_finance_items_insert_own
  ON public.student_finance_items
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS student_finance_items_update_own ON public.student_finance_items;
CREATE POLICY student_finance_items_update_own
  ON public.student_finance_items
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS student_finance_items_delete_own ON public.student_finance_items;
CREATE POLICY student_finance_items_delete_own
  ON public.student_finance_items
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- 4. Global UniKL News table (authenticated read published / admin full access)
CREATE TABLE IF NOT EXISTS public.unikl_news (
  id text PRIMARY KEY,
  title text NOT NULL,
  summary text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'Campus Update',
  image_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  event_date text,
  action_label text,
  action_url text,
  show_in_popup boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT true,
  is_pinned boolean NOT NULL DEFAULT false,
  expires_at text,
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS unikl_news_published_idx
  ON public.unikl_news (is_published, is_pinned DESC, published_at DESC);

ALTER TABLE public.unikl_news ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS unikl_news_select_published_or_admin ON public.unikl_news;
CREATE POLICY unikl_news_select_published_or_admin
  ON public.unikl_news
  FOR SELECT
  TO authenticated
  USING (is_published = true OR public.is_current_user_admin());

DROP POLICY IF EXISTS unikl_news_admin_insert ON public.unikl_news;
CREATE POLICY unikl_news_admin_insert
  ON public.unikl_news
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS unikl_news_admin_update ON public.unikl_news;
CREATE POLICY unikl_news_admin_update
  ON public.unikl_news
  FOR UPDATE
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS unikl_news_admin_delete ON public.unikl_news;
CREATE POLICY unikl_news_admin_delete
  ON public.unikl_news
  FOR DELETE
  TO authenticated
  USING (public.is_current_user_admin());

-- 5. Public storage bucket for news-images (5 MB max, jpeg/png/webp)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'news-images',
  'news-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS news_images_public_select ON storage.objects;
CREATE POLICY news_images_public_select
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'news-images');

DROP POLICY IF EXISTS news_images_admin_insert ON storage.objects;
CREATE POLICY news_images_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'news-images' AND public.is_current_user_admin());

DROP POLICY IF EXISTS news_images_admin_update ON storage.objects;
CREATE POLICY news_images_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'news-images' AND public.is_current_user_admin())
  WITH CHECK (bucket_id = 'news-images' AND public.is_current_user_admin());

DROP POLICY IF EXISTS news_images_admin_delete ON storage.objects;
CREATE POLICY news_images_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'news-images' AND public.is_current_user_admin());
