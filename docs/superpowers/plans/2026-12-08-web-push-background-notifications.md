# Real Background Web Push & Status-Bar Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver real background Web Push notifications (VAPID + `pushManager` + Service Worker `push` handler + Supabase 1-minute `pg_cron` scheduler) for Pomodoro completion, classes, assignments, and calendar events even when UniKL Hub is closed or the screen is locked, while fixing Android status-bar hiding (`silent: false`) and stale Service Worker updates.

**Architecture:** Client PWAs auto-subscribe via `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` and store per-device keys + active Pomodoro timer end timestamps in Supabase Postgres. A `pg_cron` job triggers a Supabase Edge Function (`push-dispatch` using `npm:web-push` + Vault VAPID keys) every minute to push overdue Pomodoro alarms and upcoming class/task/event reminders to subscribed phones, while [public/sw.js](file:///c:/Users/asraf/Downloads/Asyraf%20Zulkifli/Project%20Antigravity/unikl-dashboard/public/sw.js) handles `push` events and auto-activates updates via `skipWaiting()`.

**Tech Stack:** Next.js 14.2.35 static export, React 18, TypeScript 5, Node `node --test`, Service Worker Web Push API, Supabase Postgres (`pg_cron`, `pg_net`, `supabase_vault`), Supabase Edge Functions (`npm:web-push@3.6.7`).

## Global Constraints

- **Pure `lib/*.ts` ESM convention:** Every testable `lib/*.ts` module keeps only `import type` from `./types` and uses `.js` extensions on relative runtime imports (`from './timeUtils.js'`).
- **Strict TDD (`RED -> GREEN`):** Write and watch every test fail before adding production code; verify all existing 113 tests + new tests pass.
- **No secrets committed:** VAPID private key and cron shared secret live strictly in `supabase_vault` inside Postgres and are read server-side only by `service_role`; never commit private keys or `.zip` archives (`chat-archive-43fc4c72-2026-12-04.zip`).
- **UI & Mobile PWA Rules:** Use CSS theme tokens (`bg-card`, `bg-bg`, `text-fg`, `text-muted`, `border-border`, `bg-accent`, `text-accent`, `text-accent-fg`), preserve iOS safe-area insets (`env(safe-area-inset-top/bottom)`), and verify `scrollWidth <= innerWidth` at `393x852` and `1440x900` in Dark Navy and Warm Campus Cream.

## Review Focus

- **Silent-notification Android status bar hiding:** Verify `buildActivePomodoroNotification` outputs `silent: false` so Android/Samsung One UI does not relegate the timer notification to the hidden Silent tray.
- **Expired/revoked Web Push endpoints (`404`/`410`):** Confirm `push-dispatch` deletes dead subscriptions without aborting delivery to other devices for the same user.
- **Deduplication of scheduled background alerts:** Confirm `push_delivery_log` primary key `(user_id, dedupe_key)` and `pomodoro_push_schedules.notified_for_end_at` prevent repeat push spam across 1-minute cron ticks.
- **iOS Safari & unauthenticated/demo graceful fallback:** Confirm `canSubscribeToWebPush` and UI status badges guide un-installed iOS browsers ("Add to Home Screen for iPhone Push") and demo-mode users cleanly without runtime errors.
- **No accidental unauthenticated trigger of batch cron endpoint:** Confirm `push-dispatch` rejects cron `POST` calls missing `x-push-cron-secret` with HTTP `401` while still serving `GET ?action=vapid-public-key` (`200`) and JWT-authenticated `POST ?action=test-push`.

---

### Task 1: Pure Web Push Helpers & Non-Silent Android Status-Bar Fix (TDD)

**Files:**
- Modify: `lib/pomodoroHelper.ts:220-268`
- Modify: `tests/pomodoroNotification.test.mjs:33-69`
- Create: `lib/pushHelper.ts`
- Test: `tests/pushHelper.test.mjs`

**Interfaces:**
- Produces in `lib/pomodoroHelper.ts`: `buildActivePomodoroNotification(phase, phaseEndsAt, totalMinutes)` returning `silent: false`.
- Produces in `lib/pushHelper.ts`:
  - `SerializedPushSubscription { endpoint: string; p256dh: string; auth: string }`
  - `PushNotificationPayload { title: string; body: string; route?: string; tag?: string; requireInteraction?: boolean; renotify?: boolean; silent?: boolean; vibrate?: number[]; actions?: Array<{ action: string; title: string }> }`
  - `urlBase64ToUint8Array(base64String: string): Uint8Array`
  - `serializePushSubscription(sub: unknown): SerializedPushSubscription | null`
  - `buildPushNotificationDisplayOptions(payload: Partial<PushNotificationPayload> | null | undefined): { title: string; options: { body: string; icon: string; badge: string; tag: string; silent: boolean; renotify: boolean; requireInteraction: boolean; vibrate: number[]; data: { url: string }; actions?: Array<{ action: string; title: string }> } }`
  - `canSubscribeToWebPush(env: { hasServiceWorker: boolean; hasPushManager: boolean; permission: string; isStandalone: boolean; platform: string }): { supported: boolean; reason: 'ready' | 'unsupported' | 'permission-needed' | 'permission-denied' | 'ios-homescreen-required' }`

- [ ] **Step 1: Update `tests/pomodoroNotification.test.mjs` and create `tests/pushHelper.test.mjs` (RED)**

Update `tests/pomodoroNotification.test.mjs` assertions to expect `studyPayload.silent === false` and `calls[0].options.silent === false`.

Write `tests/pushHelper.test.mjs`:
- `urlBase64ToUint8Array('SGVsbG8')` decodes UTF-8 `'Hello'` (`[72, 101, 108, 108, 111]`).
- `serializePushSubscription` extracts valid `{ endpoint, p256dh, auth }` from both `PushSubscription.toJSON()` shape and plain `{ endpoint, keys: { p256dh, auth } }` shape, returning `null` for missing keys or non-https endpoints.
- `buildPushNotificationDisplayOptions` fills defaults (`title: 'UniKL Hub'`, `tag: 'unikl-push'`, `data.url: '/'`, `silent: false`, `icon: '/icon-192.png'`, `badge: '/icon-192.png'`) and preserves provided `actions` / `requireInteraction` / `renotify`.
- `canSubscribeToWebPush` returns `ios-homescreen-required` when `platform === 'ios'` and `!isStandalone`, `permission-denied` when `'denied'`, `permission-needed` when `'default'`, `unsupported` when missing SW/PushManager, and `ready` when granted + supported.

- [ ] **Step 2: Run unit tests to verify RED**

Run: `python run_checks.py tests tests/pomodoroNotification.test.mjs tests/pushHelper.test.mjs`
Expected: FAIL (`silent: true !== false` and `ERR_MODULE_NOT_FOUND` for `pushHelper.js`).

- [ ] **Step 3: Implement changes in `lib/pomodoroHelper.ts` and `lib/pushHelper.ts`**

Set `silent: false` in `buildActivePomodoroNotification` and implement the pure Web Push helper functions in `lib/pushHelper.ts`.

- [ ] **Step 4: Run unit tests to verify GREEN**

Run: `python run_checks.py tests`
Expected: PASS (all existing + new tests pass, `fail 0`).

- [ ] **Step 5: Stage ready for commit after Task 1 passes.**

---

### Task 2: Service Worker `push` Handler & Auto-Activation

**Files:**
- Modify: `public/sw.js:82-116` and bottom of `public/sw.js`

**Interfaces:**
- Consumes JSON push payloads matching `PushNotificationPayload` from Task 1 (`{ title, body, route, tag, requireInteraction, renotify, silent, vibrate, actions }`).

- [ ] **Step 1: Add `self.skipWaiting()` in `install` listener in `public/sw.js`**

Call `self.skipWaiting()` inside `event.waitUntil(...)` after caching routes so installed mobile PWAs immediately upgrade to the newest Service Worker containing `push` and `notificationclick` handlers. Keep `SKIP_WAITING` message listener intact for manual triggers.

- [ ] **Step 2: Add `self.addEventListener('push', ...)` in `public/sw.js`**

Parse `event.data.json()` safely (with `event.data.text()` fallback) and always call `event.waitUntil(self.registration.showNotification(title, options))` with `/icon-192.png` icon/badge, `tag`, `silent: false` default, `vibrate`, `data: { url: route }`, and optional `actions` (with try/catch retry omitting `actions` if browser rejects it).

- [ ] **Step 3: Verify SW test suite passes**

Run: `python run_checks.py tests tests/swCache.test.mjs`
Expected: PASS.

---

### Task 3: Supabase VAPID Keys, Push Tables, `pg_cron` Scheduler & `push-dispatch` Edge Function

**Files:**
- Create: `supabase/migrations/20261208_web_push_notifications.sql`
- Create: `supabase/functions/push-dispatch/index.ts`
- Modify: `lib/cloudSync.ts` (bottom exports)
- Modify: `.env.local` (store `NEXT_PUBLIC_VAPID_PUBLIC_KEY` only — never private key!)

**Interfaces:**
- Produces RPCs & tables on Supabase (`tsmozdodmnjgyguchyhn`):
  - `public.push_subscriptions`, `public.pomodoro_push_schedules`, `public.push_delivery_log`
  - Vault secrets `vapid_public_key`, `vapid_private_key`, `push_cron_secret` + `service_role`-only RPC `public.get_push_vapid_credentials()`
  - `pg_cron` job `unikl-hub-push-reminders` (`* * * * *`)
- Produces Edge Function `push-dispatch` (`verify_jwt: false`):
  - `GET ?action=vapid-public-key` -> `{ publicKey }`
  - `POST ?action=test-push` (Bearer JWT verified) -> sends immediate or delayed (`delaySeconds` 0..10) push notification to the signed-in user's subscribed devices
  - `POST` (`x-push-cron-secret` verified) -> checks due `pomodoro_push_schedules`, upcoming `classes` (30m/10m MYT), pending `tasks` (3d/1d/0d), and `calendar_events` (1d/1h or 8:00 AM all-day), deduplicates via `push_delivery_log`, prunes expired `404`/`410` subscriptions, and sends Web Push via `npm:web-push@3.6.7`.
- Produces in `lib/cloudSync.ts`:
  - `fetchVapidPublicKey(): Promise<string | null>`
  - `upsertPushSubscription(userId: string, sub: SerializedPushSubscription, opts: { platform: string; userAgent?: string; prefs: NotificationPreferences }): Promise<boolean>`
  - `deletePushSubscription(endpoint: string): Promise<void>`
  - `syncPomodoroScheduleToCloud(userId: string, schedule: { phase: 'study' | 'break'; status: 'idle' | 'running' | 'paused' | 'ringing'; phaseEndsAt: number | null; studyMinutes: number; breakMinutes: number }): Promise<void>`
  - `triggerDelayedTestPush(accessToken: string, delaySeconds?: number): Promise<{ sent: number; failed: number; error: string | null }>`

- [ ] **Step 1: Generate VAPID keypair and cron secret via temporary Node check (never written to repo)**

Generate URL-safe P-256 VAPID keys (`publicKey`, `privateKey`) using `web-push` in a transient `run_workflow` call and inject them via `supabase_mcp` `apply_migration` into Vault (`vault.create_secret`), writing ONLY `NEXT_PUBLIC_VAPID_PUBLIC_KEY` to `.env.local` (public key).

- [ ] **Step 2: Apply migration & save `supabase/migrations/20261208_web_push_notifications.sql`**

Enable `pg_cron` and `pg_net`, create `push_subscriptions`, `pomodoro_push_schedules`, `push_delivery_log`, RLS policies, `service_role`-only `get_push_vapid_credentials()`, and schedule `* * * * *` cron job invoking `https://tsmozdodmnjgyguchyhn.supabase.co/functions/v1/push-dispatch`.

- [ ] **Step 3: Write & deploy `supabase/functions/push-dispatch/index.ts`**

Deploy via `supabase_mcp` `deploy_edge_function` (`verify_jwt: false`) and immediately probe live HTTP endpoints:
- `GET ?action=vapid-public-key` -> HTTP `200` JSON with `publicKey`
- Unauthenticated `POST` without `x-push-cron-secret` -> HTTP `401`
- Cron `POST` with valid secret -> HTTP `200` JSON summary `{ ok: true, ... }` (verifies `npm:web-push` + Vault RPC + DB queries work cleanly in Supabase Deno Edge Runtime!).

- [ ] **Step 4: Add client sync & push wrappers to `lib/cloudSync.ts`**

Implement `fetchVapidPublicKey`, `upsertPushSubscription`, `deletePushSubscription`, `syncPomodoroScheduleToCloud`, and `triggerDelayedTestPush`.

---

### Task 4: Frontend Push Auto-Subscription, Pomodoro Sync & Lock-Screen Test UI

**Files:**
- Modify: `components/PWA/PwaProvider.tsx`
- Modify: `components/Pomodoro/PomodoroProvider.tsx`
- Modify: `components/Settings/InstallAppCard.tsx`
- Modify: `app/pomodoro/page.tsx`

**Interfaces:**
- Consumes Task 1 (`canSubscribeToWebPush`, `serializePushSubscription`, `urlBase64ToUint8Array`), Task 3 (`fetchVapidPublicKey`, `upsertPushSubscription`, `deletePushSubscription`, `syncPomodoroScheduleToCloud`, `triggerDelayedTestPush`).
- Exposes on `usePwa()`: `pushStatus: 'ready' | 'subscribing' | 'needs-login' | 'ios-homescreen-required' | 'permission-needed' | 'permission-denied' | 'unsupported' | 'error'`, `sendBackgroundPushTest: (delaySeconds?: number) => Promise<{ ok: boolean; message: string }>`.

- [ ] **Step 1: Wire Web Push auto-subscription & `sendBackgroundPushTest` in `PwaProvider.tsx`**

Automatically ensure `registration.pushManager.subscribe(...)` and sync to `push_subscriptions` whenever `user?.id` is signed in, SW is ready, and `Notification.permission === 'granted'`. Re-sync preferences whenever `updateNotificationPrefs` changes.

- [ ] **Step 2: Sync Pomodoro running timer end timestamps in `PomodoroProvider.tsx`**

Call `syncPomodoroScheduleToCloud(userId, ...)` on `start()`, `resume()`, `pause()`, `reset()`, `skip()`, `stopAlarm()`, and `stopAlarmAndStartNext()` when authenticated (using `supabase.auth.getSession()` / auth state cleanly without blocking foreground UI).

- [ ] **Step 3: Surface Background Push status & "Test Lock-Screen Push (5s)" in `InstallAppCard.tsx` and `/pomodoro/`**

Add a compact background push status pill in both Settings (`InstallAppCard.tsx`) and `app/pomodoro/page.tsx` (e.g. `"Background Push Active"`, `"Sign in to receive alerts while closed"`, or `"Add to Home Screen for iPhone Push"`), plus the 1-tap **"Test Lock-Screen Push (5s)"** button in Settings so the user can lock their phone immediately after tapping and see the real push arrive in 5 seconds.

---

### Task 5: Full Verification Gate, Push to GitHub & Live Netlify Verification

- [ ] **Step 1: Run full local verification suite**

Run: `python run_full_build.py`
Expected: `100%` tests passing, `tsc --noEmit` exit `0`, `npm run lint` exit `0`, `npm run build` exit `0`.

- [ ] **Step 2: Stage, commit & push feature files only**

Never stage `chat-archive-43fc4c72-2026-12-04.zip`, `.zip`, or `.env.local` if sensitive; commit cleanly and push to `origin/main`.

- [ ] **Step 3: Poll Netlify live `/version.json` & verify in browser subagent**

Verify `/settings/`, `/pomodoro/`, and `/calendar/` at `1440x900` and `393x852` across Dark Navy and Warm Campus Cream, plus verify live Edge Function endpoints (`vapid-public-key`, `test-push`, cron auth).

---

### Self-Review Checklist
- Spec coverage: All 3 agreed items covered (VAPID Web Push + 1-min `pg_cron` scheduler for Pomodoro + classes/tasks/exams, `silent: false` status-bar icon fix + SW `skipWaiting`, auto-subscription + Lock-Screen Push 5s test button).
- Type consistency: `PushNotificationPayload`, `SerializedPushSubscription`, `buildPushNotificationDisplayOptions`, and Edge Function payload schemas match across Tasks 1–4.
- Review Focus pinned: Task 1 tests cover `silent: false`, `serializePushSubscription`, and `canSubscribeToWebPush`; Task 3 live HTTP checks cover `401` cron guard, Vault lookup, and `404`/`410` handling.
