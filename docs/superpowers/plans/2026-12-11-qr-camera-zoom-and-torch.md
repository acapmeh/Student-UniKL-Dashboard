# Execution Plan: QR Scanner Camera Zoom & Torch Controls

## Goal
Enable smooth zoom in/out controls in `QrScannerModal` so students can reliably scan distant lecture-hall projector QR codes on phone, tablet, and desktop.

## Design
1. **`lib/cameraZoomHelper.ts` + `tests/cameraZoomHelper.test.mjs`:** Pure ESM module providing hardware/digital capability resolution (`MAX_HARDWARE_ZOOM = 8`, digital fallback `1..5x`), bounds/step clamping, pinch-zoom math, dynamic preset generation (`1x`, `2x`, `3x`, `5x`), centered source-rect cropping for sharp digital decoding, and compact zoom label formatting.
2. **`components/Attendance/QrScannerModal.tsx`:**
   - Requests 1080p HD stream (`1920x1080` ideal, graceful fallback), starts fresh at `1.0x`, and inspects `track.getCapabilities()`.
   - Uses native `track.applyConstraints({ advanced: [{ zoom }] })` when supported (Android Chrome), falling back cleanly to centered digital scale + canvas crop decoding (`BarcodeDetector` & `jsQR`) on iOS/desktop.
   - Adds two-finger pinch-to-zoom (`touch-none` when active), quick preset pills, `-` Slider `+` bar, and an auto-detected Flashlight (Torch) toggle button.

## Verification
- Unit tests via `run_full_build.py` + TypeScript `tsc --noEmit` + ESLint + Next.js static export build.
- Commit and deploy to `origin/main` + verify Netlify `version.json` live build ID.
