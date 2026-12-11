# UniKL Hub Security Hardening & First-Time User Onboarding Plan

## Scope Implemented
1. **Database & RPC Security (`supabase/migrations/20261211_security_hardening_and_onboarding.sql`)**
   - Added `public.profiles.onboarding_completed` (`false` default, existing users backfilled `true`).
   - Added unique index `profiles_student_id_unique_idx` on normalized non-empty `student_id`.
   - Added `on_auth_user_created` (`handle_new_user_profile`) trigger on `auth.users` and revoked client `EXECUTE` privileges on it.
   - Dropped legacy `public.register_student` RPC that bypassed email verification.
   - Revoked `PUBLIC` / `anon` execute access on `get_or_create_calendar_feed_token()` and `rotate_calendar_feed_token()`, granting only `authenticated`.
   - Created `public.auth_lookup_attempts` (RLS deny-all) and hardened `public.lookup_student_email` with exact full-name matching and a 5 attempts / 15-minute rate limit per Student ID.
   - Added deny-all client RLS policy on `public.push_delivery_log`.

2. **Authentication & Session Security**
   - Removed hardcoded `Quick Demo Login` credentials (`asyraf.test@siswa.unikl.edu.my`) from `LoginGate`.
   - Switched `AuthProvider.signUp` to `supabase.auth.signUp()` with UniKL email verification & resend flow.
   - Enforced 8+ character mixed password policy (`evaluatePasswordStrength`, `validateNewPassword`) and numeric 8–15 digit `validateStudentId`.
   - Required Current Password re-authentication before password changes in `ChangePasswordCard`.
   - Added optional TOTP 2FA enrollment, challenge verification, and disable controls across `AuthProvider`, `LoginGate`, and `ChangePasswordCard`.
   - Added `Sign Out All Devices` (`scope: 'global'`) and `storage.clearUserData()` on sign-out.
   - Added HTTP security headers (`HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `CSP`) in `netlify.toml`.

3. **First-Time Interactive Onboarding Tour**
   - Created `lib/onboardingHelper.ts` (6 feature walkthrough steps + `shouldAutoShowOnboarding`) and `components/Onboarding/WelcomeTourModal.tsx`.
   - Wired `<WelcomeTourModal />` globally in `app/layout.tsx` and added `App Guide` / `Replay App Guide` buttons in `Sidebar.tsx` and `ChangePasswordCard.tsx`.
