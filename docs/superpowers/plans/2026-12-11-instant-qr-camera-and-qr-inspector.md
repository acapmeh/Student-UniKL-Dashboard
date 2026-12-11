# Execution Plan: Instant Built-in QR Camera & QR Content Inspector

## Goal
Fix Android Chrome's Google Play Store fallback on the `SCAN` action by restoring UniKL Hub's built-in camera scanner (`QrScannerModal`) as the instant target for both the raised mobile `SCAN` button and the primary `/attendance/` action, while adding safe `https://` QR URL detection and a collapsible raw QR inspector.

## Changes
1. **`lib/attendanceHelper.ts` + `tests/attendanceHelper.test.mjs`**: Add pure `extractSafeHttpsUrl` validator accepting only `https:` URLs with valid hostnames and unit tests covering valid links, `http:`, `javascript:`, `data:`, JSON, opaque tokens, and blanks.
2. **`components/MobileBottomNav.tsx`**: Replace the Android `intent://` / App Store launch on the raised `SCAN` button with instant built-in camera launch (`/attendance?scan=1`, or dispatching `unikl_open_qr_scanner` when already on `/attendance/`).
3. **`components/Attendance/QrScannerModal.tsx` & `AttendanceResultCard.tsx`**: Pass `rawQrText` to the result card, remove the Google Play redirect button, render `Open Scanned Link (<host>)` for safe `https://` QR URLs, and add a collapsible `View Scanned QR Content` inspector + `Copy Raw QR` button across both success and error outcomes.
4. **`app/attendance/page.tsx`**: Make `Self-Attendance (Scan QR)` the primary accent CTA beside `Sync UniKL Portal` and `Test QR`, remove the Play Store launch/return banner, and listen for `unikl_open_qr_scanner` for same-page `SCAN` taps.

## Verification
- Full test suite (`run_full_build.py`): unit tests (`139/139`), `tsc --noEmit`, `npm run lint`, `npm run build`.
- Deploy to Netlify via `origin/main` push and verify Desktop (`1440x900`, `unikl-navy`) + Phone (`393x852`, `unikl-cream`) live.
