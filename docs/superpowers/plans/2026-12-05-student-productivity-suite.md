# Student Productivity Suite Implementation Plan

**Goal:** Ship four Watermelon UI-inspired features—Student Feedback Pop-up, Calendar with Event Reminders, Pomodoro Time Knob Timer, and Wiggling Achievement Photo Cards—using `motion/react`, TDD unit tests, Supabase persistence/RLS, and two-phase swarm execution.

**Spec:** `docs/superpowers/specs/2026-12-05-student-productivity-suite-design.md`

## Phase 1: Foundation Worker (`foundation`)

1. Install `motion@latest` via `npm install` and verify `package.json` / `package-lock.json`.
2. Apply Supabase migration `add_calendar_feedback_and_achievement_photos`:
   - `achievements.photo_urls text[] not null default '{}'`
   - `calendar_events` table with own-user RLS policies
   - `feedback` table with insert-only own-user RLS policy
   - Check Supabase security advisors after migration.
3. Extend `lib/types.ts`, `lib/storage.ts`, `lib/offlineSync.ts`, `lib/cloudSync.ts`, and `lib/notificationHelper.ts` (type extensions only).
4. Create compile-ready stubs (`FeedbackDialog`, `app/calendar/page.tsx`, `app/pomodoro/page.tsx`, `PomodoroProvider`), wrap `app/layout.tsx` with `PomodoroProvider`, and add Sidebar links (`Calendar`, `Pomodoro Time`, and footer `Send Feedback`).
5. Run `run_checks.py` (61/61) and `tsc --noEmit` (exit 0).

## Phase 2: Parallel Feature Workers & Verifier

1. **Worker `feedback`:** `lib/feedbackHelper.ts`, `tests/feedbackHelper.test.mjs`, `lib/feedbackService.ts`, `components/Feedback/FeedbackDialog.tsx`.
2. **Worker `calendar`:** `lib/calendarHelper.ts`, `tests/calendarHelper.test.mjs`, `lib/notificationHelper.ts` (`evaluateEventAlerts` + `evaluateAllAlerts` 6th arg), `tests/notificationHelper.test.mjs`, `components/PWA/PwaProvider.tsx` (alert block), settings notification toggle, `components/Calendar/*`, `app/calendar/page.tsx`.
3. **Worker `pomodoro`:** `lib/pomodoroHelper.ts`, `tests/pomodoroHelper.test.mjs`, `components/Pomodoro/PomodoroProvider.tsx`, `components/Pomodoro/KnobSlider.tsx`, `app/pomodoro/page.tsx`, `components/Dashboard/NextClassTopBar.tsx` (Pomodoro live pill).
4. **Worker `achievements`:** `lib/achievementPhotos.ts`, `tests/achievementPhotos.test.mjs`, `lib/imageCompression.ts`, `components/Achievements/WigglingPhotoCards.tsx`, `PhotoLightbox.tsx`, `AddAchievementModal.tsx`, `AchievementCard.tsx`, `AchievementTimeline.tsx`.
5. **Worker `verifier`:** Audit file ownership, theme tokens (`unikl-navy` & `unikl-cream`), reduced-motion support, accessibility, 393px responsive width, and run `run_full_build.py`.

## Phase 3: Final Gate, Push, Deploy & Live Check (Coordinator)

1. Run `run_full_build.py` cleanly (`0` test failures, `tsc --noEmit` exit `0`, `npm run lint` exit `0`, `npm run build` exit `0`).
2. Stage only feature files + docs + lockfile (excluding untracked archive zip), commit, push to `origin/main`, verify Netlify deployment `buildId` update and HTTP 200 across routes.
3. Verify live `/` (Send Feedback pop-up + top bar), `/calendar/`, `/pomodoro/`, `/achievements/`, and `/settings/` in desktop (`1440x900`) and mobile (`393x852`) viewports across both themes.
