# UniKL Hub: Netlify to Vercel Migration Plan

**Goal:** Migrate UniKL Hub from Netlify to Vercel (`team-acapmeh/unikl-hub`, `https://unikl-hub.vercel.app`), preserving all PWA cache rules, strict HTTP security headers, and static export output (`out/`).

## Tasks Executed
1. Created & linked Vercel project `team-acapmeh/unikl-hub` (`prj_y1SbCdKF0pRChsDTjU3L76YZBSzL`) with verified domain `unikl-hub.vercel.app`.
2. Created `vercel.json` with `buildCommand: "npm run build"`, `outputDirectory: "out"`, `trailingSlash: true`, `/sw.js`, `/manifest.webmanifest`, `/version.json` cache headers, and global security headers (`HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`). Removed `netlify.toml`.
3. Updated all production URLs and test assertions from `student-unikl-dashboard.netlify.app` to `unikl-hub.vercel.app` across `app/layout.tsx`, `components/Auth/AuthProvider.tsx`, `components/Attendance/PortalSyncModal.tsx`, `lib/icsHelper.ts`, Edge Functions (`calendar-feed`, `push-dispatch`), and unit tests.
4. Verified `164/164` tests, `tsc --noEmit`, `npm run lint`, and `npm run build`, pushed to `origin/main`, and deployed live to production via Vercel CLI (`vercel deploy --prod --yes`).
