'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { User, Session } from '@supabase/supabase-js';
import { PreferredAiProvider, Profile } from '@/lib/types';
import { DEFAULT_PROFILE, storage, STORAGE_KEYS } from '@/lib/storage';
import { syncAllEntitiesWithCloud } from '@/lib/cloudSync';
import { readCachedSupabaseSession, withTimeout } from '@/lib/startupHelper';
import { parseAuthUrlError, sanitizeOtpCode, validateOtpCode } from '@/lib/authRecoveryHelper';
import {
  ACTIVITY_TOUCH_STORAGE_KEY_PREFIX,
  getActivityTouchStorageKey,
  shouldTouchActivity,
} from '@/lib/accountRetentionHelper';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile;
  loading: boolean;
  isPasswordRecovery: boolean;
  needsMfaVerification: boolean;
  authUrlError: string | null;
  clearAuthUrlError: () => void;
  enterPasswordRecovery: () => void;
  verifyEmailOtp: (params: {
    email: string;
    token: string;
    type: 'recovery' | 'signup' | 'email';
  }) => Promise<{ error: string | null; needsSignIn?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (params: {
    email: string;
    password: string;
    name: string;
    studentId: string;
    program?: string;
  }) => Promise<{ error: string | null; needsEmailVerification?: boolean }>;
  resendVerificationEmail: (email: string) => Promise<{ error: string | null }>;
  verifyMfaCode: (code: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  signOutAllDevices: () => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  updatePreferredAi: (provider: PreferredAiProvider) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  lookupMaskedEmail: (
    studentId: string,
    fullName: string
  ) => Promise<{ maskedEmail: string | null; error: string | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getAuthRedirectUrl(): string {
  return typeof window !== 'undefined'
    ? `${window.location.origin}/`
    : 'https://unikl-hub.vercel.app/';
}

let inFlightTouchUserId: string | null = null;

function clearActivityTouchStorage(userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.removeItem(getActivityTouchStorageKey(userId));
    }
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(ACTIVITY_TOUCH_STORAGE_KEY_PREFIX)) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage access issues
  }
}

async function touchStudentActivity(
  userId: string,
  opts?: { force?: boolean }
): Promise<void> {
  if (!userId || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const storageKey = getActivityTouchStorageKey(userId);
  if (!opts?.force) {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(storageKey);
    } catch {
      raw = null;
    }
    if (!shouldTouchActivity(raw, Date.now())) {
      return;
    }
  }

  if (inFlightTouchUserId === userId) return;
  inFlightTouchUserId = userId;
  try {
    const { data, error } = await supabase.rpc('touch_student_activity');
    const ok = !error && (data as { ok?: boolean } | null)?.ok !== false;
    if (ok) {
      try {
        window.localStorage.setItem(storageKey, String(Date.now()));
      } catch {
        // ignore localStorage quota errors
      }
    }
  } catch {
    // best-effort heartbeat; will retry on next focus or session check
  } finally {
    if (inFlightTouchUserId === userId) {
      inFlightTouchUserId = null;
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [needsMfaVerification, setNeedsMfaVerification] = useState(false);
  const [authUrlError, setAuthUrlError] = useState<string | null>(null);

  const checkMfaRequirement = async (): Promise<boolean> => {
    try {
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error || !data) {
        setNeedsMfaVerification(false);
        return false;
      }
      const pendingMfa = data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
      setNeedsMfaVerification(pendingMfa);
      return pendingMfa;
    } catch {
      setNeedsMfaVerification(false);
      return false;
    }
  };

  const fetchProfile = async (userId: string, userMeta?: Record<string, unknown>) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (data && !error) {
        const loaded: Profile = {
          name: data.name || (userMeta?.name as string) || 'Student',
          studentId: data.student_id || (userMeta?.student_id as string) || '',
          campus: data.campus || 'Universiti Kuala Lumpur (UniKL)',
          program: data.program || (userMeta?.program as string) || 'Bachelor of Financial Technology',
          currentSemester: data.current_semester || 'Semester 1',
          targetCgpa: data.target_cgpa ? parseFloat(data.target_cgpa) : 3.85,
          semesterStartDate: data.semester_start_date || undefined,
          portalAttendanceMeta: (data.portal_attendance_meta as Profile['portalAttendanceMeta']) ?? null,
          financePrefs: (data.finance_prefs as Profile['financePrefs']) ?? null,
          onboardingCompleted:
            data.onboarding_completed === true
              ? true
              : data.onboarding_completed === false
              ? false
              : undefined,
          isAdmin: data.is_admin === true,
          preferredAi: (data.preferred_ai as PreferredAiProvider) || 'gemini',
          advisor: data.advisor || undefined,
          updatedAt: data.updated_at || data.created_at,
        };
        setProfile(loaded);
        storage.set(STORAGE_KEYS.PROFILE, loaded);
      } else if (userMeta) {
        const fallback: Profile = {
          name: (userMeta.name as string) || 'Student',
          studentId: (userMeta.student_id as string) || '',
          campus: 'Universiti Kuala Lumpur (UniKL)',
          program: (userMeta.program as string) || 'Bachelor of Financial Technology',
          currentSemester: 'Semester 1',
          targetCgpa: 3.85,
          onboardingCompleted: false,
        };
        setProfile(fallback);
        storage.set(STORAGE_KEYS.PROFILE, fallback);
      }
    } catch (err) {
      console.warn('Error fetching profile from Supabase:', err);
    }
  };

  useEffect(() => {
    let active = true;

    if (typeof window !== 'undefined') {
      const urlErr = parseAuthUrlError(window.location.hash, window.location.search);
      if (urlErr) {
        setAuthUrlError(urlErr);
        window.history.replaceState(null, '', window.location.pathname);
      } else if (window.location.hash.includes('type=recovery')) {
        setIsPasswordRecovery(true);
      }
    }

    if (typeof window !== 'undefined') {
      setProfile(storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE));
    }

    withTimeout(supabase.auth.getSession(), 3500, null)
      .then(async (res) => {
        if (!active) return;

        if (res.timedOut || !res.value) {
          const cached =
            typeof window !== 'undefined'
              ? readCachedSupabaseSession(window.localStorage)
              : null;
          if (cached?.user) {
            setUser(cached.user as unknown as User);
            setLoading(false);
            void fetchProfile(cached.user.id, cached.user.user_metadata);
            void syncAllEntitiesWithCloud(cached.user.id);
            void touchStudentActivity(cached.user.id);
            return;
          }
          setLoading(false);
          return;
        }

        const {
          data: { session },
        } = res.value;
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          const mfaCheck = await withTimeout(checkMfaRequirement(), 2500, false);
          if (!active) return;
          if (!mfaCheck.value) {
            setLoading(false);
            void fetchProfile(session.user.id, session.user.user_metadata);
            void syncAllEntitiesWithCloud(session.user.id);
            void touchStudentActivity(session.user.id);
            return;
          }
        }
        setLoading(false);
      })
      .catch((err) => {
        console.warn('Offline session check fallback:', err);
        if (!active) return;
        const cached =
          typeof window !== 'undefined'
            ? readCachedSupabaseSession(window.localStorage)
            : null;
        if (cached?.user) {
          setUser(cached.user as unknown as User);
        }
        setLoading(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          setIsPasswordRecovery(true);
        } else if (event === 'SIGNED_OUT') {
          setIsPasswordRecovery(false);
          setNeedsMfaVerification(false);
        }
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          const mfaCheck = await withTimeout(checkMfaRequirement(), 2500, false);
          if (!mfaCheck.value) {
            void fetchProfile(session.user.id, session.user.user_metadata);
            void touchStudentActivity(session.user.id, {
              force: event === 'SIGNED_IN',
            });
          }
        } else {
          setProfile(DEFAULT_PROFILE);
        }
        setLoading(false);
      }
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Re-sync cloud entities whenever the phone/tablet/laptop app returns to the foreground
  useEffect(() => {
    if (!user || needsMfaVerification || typeof window === 'undefined') return;
    let lastForegroundSync = 0;

    const triggerForegroundSync = () => {
      if (document.visibilityState === 'hidden') return;
      void touchStudentActivity(user.id);
      const now = Date.now();
      if (now - lastForegroundSync < 15_000) return;
      lastForegroundSync = now;
      void syncAllEntitiesWithCloud(user.id);
    };

    window.addEventListener('focus', triggerForegroundSync);
    document.addEventListener('visibilitychange', triggerForegroundSync);
    return () => {
      window.removeEventListener('focus', triggerForegroundSync);
      document.removeEventListener('visibilitychange', triggerForegroundSync);
    };
  }, [user, needsMfaVerification]);

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          return {
            error:
              'Please verify your UniKL Outlook email first using the confirmation link sent during registration.',
          };
        }
        return { error: error.message };
      }

      if (data.user) {
        const pendingMfa = await checkMfaRequirement();
        if (!pendingMfa) {
          await fetchProfile(data.user.id, data.user.user_metadata);
          void syncAllEntitiesWithCloud(data.user.id);
          void touchStudentActivity(data.user.id, { force: true });
        }
      }

      return { error: null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An unexpected error occurred during sign in.';
      return { error: msg };
    }
  };

  const signUp = async ({
    email,
    password,
    name,
    studentId,
    program = 'Bachelor of Financial Technology',
  }: {
    email: string;
    password: string;
    name: string;
    studentId: string;
    program?: string;
  }) => {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: getAuthRedirectUrl(),
          data: {
            name: name.trim(),
            student_id: studentId.trim(),
            program: program.trim(),
          },
        },
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('already registered') || lower.includes('already exists')) {
          return { error: 'This UniKL email is already registered. Please sign in instead.' };
        }
        if (lower.includes('database error saving new user')) {
          return {
            error:
              'This Student ID or account is already registered. Please sign in or recover your username.',
          };
        }
        return { error: error.message };
      }

      // Supabase returns an empty identities array when sign-up is attempted for an existing confirmed email
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          error:
            'This UniKL email is already registered. Please sign in or use Forgot Password.',
        };
      }

      if (!data.session) {
        return { error: null, needsEmailVerification: true };
      }

      if (data.user) {
        await fetchProfile(data.user.id, data.user.user_metadata);
        void syncAllEntitiesWithCloud(data.user.id);
      }

      return { error: null, needsEmailVerification: false };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      return { error: msg };
    }
  };

  const resendVerificationEmail = async (email: string) => {
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: {
          emailRedirectTo: getAuthRedirectUrl(),
        },
      });
      if (error) {
        return { error: error.message };
      }
      return { error: null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to resend verification email.';
      return { error: msg };
    }
  };

  const verifyMfaCode = async (code: string) => {
    try {
      const cleanCode = code.trim().replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanCode)) {
        return { error: 'Please enter a valid 6-digit authenticator code.' };
      }

      const { data: factorsData, error: factorsErr } = await supabase.auth.mfa.listFactors();
      if (factorsErr) {
        return { error: factorsErr.message };
      }

      const verifiedFactor = factorsData?.totp?.find((f) => f.status === 'verified');
      if (!verifiedFactor) {
        setNeedsMfaVerification(false);
        return { error: 'No verified 2FA authenticator factor was found on this account.' };
      }

      const { data: challengeData, error: challengeErr } = await supabase.auth.mfa.challenge({
        factorId: verifiedFactor.id,
      });
      if (challengeErr || !challengeData) {
        return { error: challengeErr?.message || 'Unable to create 2FA verification challenge.' };
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: verifiedFactor.id,
        challengeId: challengeData.id,
        code: cleanCode,
      });
      if (verifyErr) {
        return { error: verifyErr.message || 'Invalid 2FA code. Please try again.' };
      }

      setNeedsMfaVerification(false);
      if (user) {
        await fetchProfile(user.id, user.user_metadata);
        void syncAllEntitiesWithCloud(user.id);
        void touchStudentActivity(user.id, { force: true });
      }
      return { error: null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '2FA verification failed.';
      return { error: msg };
    }
  };

  const signOut = async () => {
    const activeUserId = user?.id;
    await supabase.auth.signOut();
    storage.clearUserData();
    clearActivityTouchStorage(activeUserId);
    setUser(null);
    setSession(null);
    setIsPasswordRecovery(false);
    setNeedsMfaVerification(false);
    setProfile(DEFAULT_PROFILE);
  };

  const signOutAllDevices = async () => {
    const activeUserId = user?.id;
    try {
      const { error } = await supabase.auth.signOut({ scope: 'global' });
      storage.clearUserData();
      clearActivityTouchStorage(activeUserId);
      setUser(null);
      setSession(null);
      setIsPasswordRecovery(false);
      setNeedsMfaVerification(false);
      setProfile(DEFAULT_PROFILE);
      if (error) {
        return { error: error.message };
      }
      return { error: null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to sign out of all devices.';
      return { error: msg };
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id, user.user_metadata);
    }
  };

  const completeOnboarding = async () => {
    const updated: Profile = {
      ...profile,
      onboardingCompleted: true,
      updatedAt: new Date().toISOString(),
    };
    setProfile(updated);
    storage.set(STORAGE_KEYS.PROFILE, updated);
    storage.set(STORAGE_KEYS.ONBOARDING_DISMISSED, true);

    if (user) {
      const { error } = await supabase
        .from('profiles')
        .update({
          onboarding_completed: true,
          updated_at: updated.updatedAt,
        })
        .eq('id', user.id);
      if (error) {
        console.warn('Unable to sync onboarding completion status:', error.message);
      }
    }
  };

  const updatePreferredAi = async (provider: PreferredAiProvider) => {
    const updated: Profile = {
      ...profile,
      preferredAi: provider,
      updatedAt: new Date().toISOString(),
    };
    setProfile(updated);
    storage.set(STORAGE_KEYS.PROFILE, updated);

    if (user) {
      const { error } = await supabase
        .from('profiles')
        .update({
          preferred_ai: provider,
          updated_at: updated.updatedAt,
        })
        .eq('id', user.id);
      if (error) {
        console.warn('Unable to sync preferred AI provider:', error.message);
      }
    }
  };

  const requestPasswordReset = async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: getAuthRedirectUrl(),
      });
      if (error) {
        return { error: error.message };
      }
      return { error: null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to send reset link.';
      return { error: msg };
    }
  };

  const updatePassword = async (newPassword: string) => {
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        if (error.message.toLowerCase().includes('aal2')) {
          await checkMfaRequirement();
        }
        return { error: error.message };
      }
      setIsPasswordRecovery(false);
      if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      return { error: null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to update password.';
      return { error: msg };
    }
  };

  const lookupMaskedEmail = async (studentId: string, fullName: string) => {
    try {
      const { data, error } = await supabase.rpc('lookup_student_email', {
        p_student_id: studentId.trim(),
        p_name: fullName.trim(),
      });
      if (error) {
        return { maskedEmail: null, error: error.message };
      }
      const res = data as {
        found?: boolean;
        masked_email?: string;
        rate_limited?: boolean;
      } | null;
      if (res?.rate_limited) {
        return {
          maskedEmail: null,
          error:
            'Too many lookup attempts for this Student ID. Please wait 15 minutes before trying again.',
        };
      }
      return {
        maskedEmail: res?.found && res.masked_email ? res.masked_email : null,
        error: null,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lookup failed.';
      return { maskedEmail: null, error: msg };
    }
  };

  const clearAuthUrlError = () => setAuthUrlError(null);

  const enterPasswordRecovery = () => {
    setAuthUrlError(null);
    setIsPasswordRecovery(true);
    void checkMfaRequirement();
  };

  const verifyEmailOtp = async ({
    email,
    token,
    type,
  }: {
    email: string;
    token: string;
    type: 'recovery' | 'signup' | 'email';
  }): Promise<{ error: string | null; needsSignIn?: boolean }> => {
    try {
      const cleanToken = sanitizeOtpCode(token);
      const check = validateOtpCode(cleanToken);
      if (!check.ok) {
        return { error: check.error };
      }

      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: cleanToken,
        type,
      });

      if (error) {
        return {
          error: error.message || 'Invalid or expired verification code. Please request a new one.',
        };
      }

      setAuthUrlError(null);

      if (type === 'recovery') {
        if (data.session?.user) {
          setSession(data.session);
          setUser(data.session.user);
        }
        await withTimeout(checkMfaRequirement(), 2500, false);
        setIsPasswordRecovery(true);
        return { error: null };
      }

      if (data.session?.user) {
        setSession(data.session);
        setUser(data.session.user);
        await fetchProfile(data.session.user.id, data.session.user.user_metadata);
        void syncAllEntitiesWithCloud(data.session.user.id);
        void touchStudentActivity(data.session.user.id, { force: true });
        return { error: null, needsSignIn: false };
      }

      return { error: null, needsSignIn: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to verify code.';
      return { error: msg };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isPasswordRecovery,
        needsMfaVerification,
        authUrlError,
        clearAuthUrlError,
        enterPasswordRecovery,
        verifyEmailOtp,
        signIn,
        signUp,
        resendVerificationEmail,
        verifyMfaCode,
        signOut,
        signOutAllDevices,
        refreshProfile,
        completeOnboarding,
        updatePreferredAi,
        requestPasswordReset,
        updatePassword,
        lookupMaskedEmail,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
