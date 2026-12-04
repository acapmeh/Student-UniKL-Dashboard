# Empty Default Academic Advisor & Quick-Edit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the hardcoded default Academic Advisor sample (`Assoc. Prof. Dr. Azman Bin Ahmad`, `azman.ahmad@unikl.edu.my`, `+60 12-345 6789`) for both new and existing students, display `(name of advisor)`, `(email of advisor)`, and `(phone number)` when empty, and let students fill or update their advisor directly from the dashboard card or Settings.

**Architecture:** Introduce a pure, zero-dependency module `lib/advisorHelper.ts` that owns placeholder copy, per-field legacy sample stripping, and contact-action link derivation (`mailto:` / `wa.me`). Wire `lib/storage.ts`, `lib/cloudSync.ts`, and `StudyPlanModal.tsx` to strip legacy defaults on load and sync without overwriting real student-entered fields, then add a focused `AdvisorEditModal.tsx` consumed by `QuickLaunchDock.tsx` alongside updated placeholders in `ProfileForm.tsx`.

**Tech Stack:** Next.js 14 (static export), React 18, TypeScript, Tailwind CSS, Lucide icons, Supabase LWW sync (`lib/cloudSync.ts`), Node built-in `node:test`.

## Global Constraints

- Exact empty display text on the Academic Advisor card: `(name of advisor)`, `(email of advisor)`, `(phone number)`.
- Exact input placeholders in both the quick-edit modal and `/settings#advisor`: `(name of advisor)`, `(email of advisor)`, `(phone number)` (no `Azman` sample strings anywhere in UI or defaults).
- Existing accounts with the legacy default sample (`Assoc. Prof. Dr. Azman Bin Ahmad`, `azman.ahmad@unikl.edu.my`, `+60 12-345 6789`) must have those sample fields cleared automatically on load and cloud merge without touching real student-entered or Study Plan PDF-imported fields.
- Zero new npm dependencies; preserve both `unikl-navy` and `unikl-cream` themes and zero horizontal overflow on desktop (`1440x900`) and mobile (`393x852`).
- All existing 57 unit tests must continue to pass alongside new advisor tests, with `tsc --noEmit`, `npm run lint`, and `npm run build` exiting `0`.

## Review Focus

1. **Partially migrated profile (real Study Plan PDF name + legacy dummy email/phone):** `sanitizeAdvisor` must preserve the real name and clear only the legacy dummy email and phone.
2. **Case or whitespace variations of legacy dummy fields:** e.g., `"  AZMAN.AHMAD@UNIKL.EDU.MY "` or `"60 12-345 6789"` must still be detected and cleared, while genuine UniKL addresses or phone numbers remain untouched.
3. **Partial contact info (email filled, phone empty — or vice versa):** Card must render active `Email` and disabled `WhatsApp` (or vice versa) and never produce a broken `mailto:` or `tel:` href.
4. **Clearing a previously saved advisor back to blank:** Saving empty fields must persist empty strings locally and to Supabase (not fall back to any hardcoded default or resurrect older remote values).
5. **Non-digit phone text (e.g., `"N/A"` or `"---"`):** Must not emit a broken `https://wa.me/` link with an empty path; `whatsappHref` must be `null`.

---

### Task 1: Pure Advisor Sanitization & Display Helper

- `lib/advisorHelper.ts` + `tests/advisorHelper.test.mjs`
- Exports: `ADVISOR_PLACEHOLDERS`, `EMPTY_ADVISOR`, `hadLegacyAdvisorSample`, `sanitizeAdvisor`, `getAdvisorDisplayState`.

### Task 2: Empty Default Seeding & Auto-Cleanup in Storage, Cloud Sync, and Study Plan Sync

- `lib/storage.ts`: clear `DEFAULT_PROFILE.advisor`.
- `lib/cloudSync.ts`: sanitize advisor on `syncProfileUpsert` and `loadAndMergeProfile`, clearing legacy Azman fields locally and remotely.
- `components/Timetable/StudyPlanModal.tsx`: sanitize existing advisor fields before merging Study Plan PDF `academicAdvisor`.

### Task 3: Quick-Edit Advisor Modal, QuickLaunchDock Card & Settings Form

- `components/Dashboard/AdvisorEditModal.tsx`: quick-edit modal with `(name of advisor)`, `(email of advisor)`, `(phone number)` placeholders.
- `components/Dashboard/QuickLaunchDock.tsx`: auto-clean legacy defaults, display exact placeholders when empty, open quick-edit modal on gear/Add Advisor Details, guard Email & WhatsApp actions individually.
- `components/Settings/ProfileForm.tsx`: sanitize loaded profile and use exact placeholders.
