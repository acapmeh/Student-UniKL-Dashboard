-- Remember each student's preferred external AI assistant across phone, tablet, and laptop
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_ai text NOT NULL DEFAULT 'gemini';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_preferred_ai_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_preferred_ai_check
  CHECK (preferred_ai IN ('gemini', 'chatgpt', 'claude', 'perplexity', 'copilot'));
