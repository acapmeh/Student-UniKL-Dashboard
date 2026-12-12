# Floating AI Study Helper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a floating **AI Study Helper** button across UniKL Hub that builds tailored academic prompts from live student data and launches the student's own **Google Gemini, ChatGPT, Claude, Perplexity, or Microsoft Copilot** account—with their preferred AI synced across phone, tablet, and laptop via Supabase `profiles.preferred_ai`.

**Architecture:** Zero external AI API keys or server proxy costs. `profiles.preferred_ai` syncs across devices in Supabase (`cloudSync.ts` + `AuthProvider.tsx`), while `lib/aiStudyHelper.ts` formats anonymized study context locally without exposing Student ID or email, copies the prompt to clipboard, and opens the chosen AI app (`noopener,noreferrer`).

**Tech Stack:** Next.js 14 (static export), TypeScript, Tailwind CSS, Supabase PostgreSQL, `node:test`.

## Tasks
1. Apply Supabase migration `supabase/migrations/20261212_preferred_ai_provider.sql` adding `profiles.preferred_ai`, update `lib/types.ts`, `lib/cloudSync.ts`, and `components/Auth/AuthProvider.tsx` (`updatePreferredAi`).
2. Create `lib/aiStudyHelper.ts` (5 AI providers, 6 smart study functions, anonymized context builder, query-prefill launch plan) + TDD tests in `tests/aiStudyHelper.test.mjs`.
3. Create `components/AI/AiStudyHelperFab.tsx` (responsive mobile/desktop FAB above bottom bar, preferred AI switcher, 6 preset cards, Subject Notes picker, Custom Ask chips, editable prompt preview, Copy & Open actions) and mount `<AiStudyHelperFab />` in `app/layout.tsx`.
4. Verify with `node --test tests/*.test.mjs`, `tsc --noEmit`, `npm run lint`, and `npm run build`, then commit, push to `origin/main`, and verify live on Netlify.
