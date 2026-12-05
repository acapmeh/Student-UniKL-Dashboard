# Student Productivity Suite Design

**Date:** 2026-12-05
**Project:** UniKL Student Dashboard (`unikl-dashboard`)
**Inspiration:** Watermelon UI (`https://ui.watermelon.sh/home`) adapted to UniKL Navy (`#011C3B`) & Warm Campus Cream themes.

## Intent & Goals

Add four interactive productivity features inspired by Watermelon UI to help UniKL students organize deadlines, manage focused study sessions, share product feedback, and showcase achievement memories:

1. **Student Feedback Pop-up (`FeedbackDialog`)**
   - Accessible from a **Send Feedback** button in the sidebar (desktop and mobile drawer).
   - Watermelon-style animated pop-up with 1 to 5 rating selector, `Suggestion` / `Compliment` category toggle, and message input (1 to 1000 characters).
   - Saved directly to Supabase (`public.feedback`, insert-only RLS for authenticated students) with student name, student ID, page path, and app build ID.

2. **Academic & Personal Calendar (`/calendar`)**
   - Monthly calendar grid (Sunday-first, Watermelon "Calendar 11" style) paired with a color-coded daily agenda list and quick-add modal (`+`).
   - Combines user-created events (`Event`, `Programme`, `Test`, `Assignment`, `Other`) with existing pending Tasks and Final Exams (read-only links to `/tasks` and `/`).
   - Timed events support 1-day-before and 1-hour-before browser/toast reminders; all-day events support 1-day-before and 8:00 AM same-day reminders, powered by `notificationHelper.ts` + `PwaProvider.tsx`, with a Settings toggle.
   - Synced offline-first with Supabase `public.calendar_events` via Last-Write-Wins sync (`cloudSync.ts` + `offlineSync.ts`).

3. **Pomodoro Time (`/pomodoro`)**
   - Two tactile radial `KnobSlider` dials (Study: 5 to 90 min, default 25; Break: 1 to 30 min, default 5) using pointer-drag angle tracking and keyboard slider accessibility.
   - Big center countdown, `Start` / `Pause` / `Reset` / `Skip`, automatic Study <-> Break transitions with a synthesized Web Audio chime and browser notification, plus a daily completed-session counter.
   - Persisted across route switches via `PomodoroProvider` (`phaseEndsAt` in `localStorage`) and surfaced as a live pill in `NextClassTopBar` when running or paused.

4. **Wiggling Achievement Photo Cards (`WigglingPhotoCards`)**
   - Each achievement supports up to 5 compressed photos (resized client-side to max 1280px long edge at ~0.78 JPEG quality) uploaded to the existing Supabase `achievement-photos` bucket (`photo_urls text[]`, while preserving `photo_url` for backward compatibility).
   - Displays photos on each `AchievementCard` as stacked wiggling cards (hover wiggle, drag/swipe or chevron cycling, dot indicators, and full-size `PhotoLightbox`), respecting `useReducedMotion()`.

## Non-Goals

- No in-app admin feedback inbox (feedback is reviewed directly in the Supabase dashboard).
- No public or shared calendars across students.
- No shadcn CLI registry scaffolding (`components.json`); UI patterns are adapted directly onto the existing Tailwind CSS + CSS variable token system.
- No audio asset files (Web Audio API chime only).

## Considered Approaches

1. **Install `motion` (`motion/react`) + adapt Watermelon UI patterns to UniKL theme tokens (Selected)**
   - Preserves spring physics, drag gestures, `AnimatePresence`, and `useReducedMotion()` matching the Watermelon UI reference screenshots while avoiding UI framework lock-in.
2. **Zero-dependency CSS keyframe approximations (Rejected)**
   - Harder to deliver fluid pointer drag gestures on the Pomodoro knob and stacked wiggling carousel cards.
3. **shadcn CLI registry installation (Rejected)**
   - Requires scaffolding `components.json` and extra UI primitives across a static-export codebase already standardized on Tailwind utility classes and Lucide icons.
