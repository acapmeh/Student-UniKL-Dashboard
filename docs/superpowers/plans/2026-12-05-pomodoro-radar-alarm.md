# Pomodoro Radar Alarm & Manual Break Transition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the 1-second Pomodoro completion chime and automatic phase start with a looping iPhone Radar-style Web Audio alarm that rings continuously at `00:00` until the student stops it, queuing the next phase (**Break** or **Study**) in `Ready` state so they manually start it (with a 1-click **Stop & Start Break** / **Stop & Start Study** option alongside **Stop Alarm**).

**Architecture:** Extend `PomodoroState.status` in `lib/pomodoroHelper.ts` with `'ringing'` and pure transition helpers (`enterRingingState`, `stopAlarmAndAdvance`), create a dedicated Web Audio looping Radar synthesizer in `lib/radarAlarm.ts`, wire `PomodoroProvider.tsx` to loop the alarm while `status === 'ringing'` and expose `stopAlarm`, `stopAlarmAndStartNext`, `isTestingAlarm`, and `toggleTestAlarm`, and update `app/pomodoro/page.tsx` + `NextClassTopBar.tsx` so students can stop the alarm from any page.

**Tech Stack:** Next.js 14 (static export), React 18, TypeScript, Tailwind CSS, Web Audio API, Lucide icons, Node built-in `node:test`.

## Tasks

1. **Task 1 (TDD):** Add `'ringing'` status, `enterRingingState`, and `stopAlarmAndAdvance` in `lib/pomodoroHelper.ts` with tests in `tests/pomodoroHelper.test.mjs`.
2. **Task 2:** Implement `lib/radarAlarm.ts` synthesized looping iPhone Radar-style alarm (`unlockRadarAudio`, `startRadarAlarmLoop`, `stopRadarAlarmLoop`).
3. **Task 3:** Wire `'ringing'` alarm loop, manual Stop Alarm, `Test Alarm` preview, and top-bar `Stop Alarm` pill across `PomodoroProvider.tsx`, `app/pomodoro/page.tsx`, and `NextClassTopBar.tsx`.
4. **Task 4:** Run full tests, `tsc --noEmit`, `npm run lint`, `npm run build`, push to `origin/main`, verify Netlify deployment and live browser UI.
