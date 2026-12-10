# UniKL Hub QR Attendance & Mobile Bottom Bar — Implementation Plan

> **For agentic workers:** Executed by the UniKL Hub Swarm (`attendance-core`, `mobile-nav`, `attendance-ui`, `qa-verifier`).

**Goal:** Add a UniKL Link–inspired **QR Attendance** system (`/attendance/`) with live camera QR scanning, Timetable auto-matching (displaying **Lecturer Name, Subject Name, Subject Code, Date & Time** on success), schedule-based per-subject attendance percentages with UniKL's **80% minimum** warning bar, a 1-tap **Open UniKL Link (Official)** launcher, a built-in **Test QR** generator, and a **MAE-style mobile & tablet bottom navigation bar** with a centered raised **Scan** pill.

**Architecture & Tech Stack:**
- Next.js 14 static export (`output: 'export'`), React 18, TypeScript 5, Tailwind CSS v4 (strictly UniKL Hub CSS theme tokens: Dark Navy + Warm Campus Cream).
- `jsqr` (pure-JS QR decoder fallback for iOS Safari + Android Chrome alongside native `BarcodeDetector`) + `qrcode` (QR PNG/DataURL generator for the built-in Test QR modal).
- Pure ESM domain module `lib/attendanceHelper.ts` tested via strict TDD (`node --test`).
- Supabase Postgres table `public.attendance_records` (user RLS) + `profiles.semester_start_date`, synced via UniKL Hub's existing offline LWW `cloudSync.ts` queue.

## Global Constraints
- Never claim UniKL Hub submits to UniKL's private ECITIE/IUMS server; clearly label as a personal attendance tracker with a prominent 1-tap **Open UniKL Link (Official)** button (`my.edu.unikl.uniklconnect` Android Intent / Apple App Store `id1534208220`).
- Use CSS theme tokens only, preserve `env(safe-area-inset-top/bottom)`, and verify `scrollWidth <= innerWidth` across Phone (`393x852`), Tablet (`768x1024`), and Desktop (`1440x900`) in Dark Navy and Warm Campus Cream.
- Strict TDD (`RED -> GREEN`) + full test/tsc/lint/build gate; never commit `.zip` archives.

## Swarm Phases
1. **Phase 0:** Coordinator applies `add_attendance_records` Supabase migration (`public.attendance_records` + `public.profiles.semester_start_date`).
2. **Phase 1 (Parallel):**
   - `attendance-core`: installs `jsqr`, `qrcode`, `@types/qrcode`; extends `lib/types.ts`, `lib/storage.ts`, `lib/offlineSync.ts`; builds `lib/attendanceHelper.ts` via TDD (`tests/attendanceHelper.test.mjs`); wires `lib/cloudSync.ts` and `public/sw.js`.
   - `mobile-nav`: builds `components/MobileBottomNav.tsx` with raised center **Scan** pill; updates `components/Sidebar.tsx`, `app/layout.tsx`, `app/globals.css`, and `components/PWA/PwaProvider.tsx`.
3. **Phase 2:** `attendance-ui` builds `components/Attendance/*` (`QrScannerModal`, `TestQrModal`, `AttendanceResultCard`, `LeaveRemarkModal`, `SubjectAttendanceCard`) and `app/attendance/page.tsx`.
4. **Phase 3:** `qa-verifier` runs `run_full_build.py` and audits theme/layout compliance; Coordinator commits, pushes to `origin/main`, and verifies live on Netlify across phone, tablet, and desktop.
