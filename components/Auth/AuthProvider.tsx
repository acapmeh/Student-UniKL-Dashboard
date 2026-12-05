'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { User, Session } from '@supabase/supabase-js';
import { Profile } from '@/lib/types';
import { DEFAULT_PROFILE, storage, STORAGE_KEYS } from '@/lib/storage';
import { syncAllEntitiesWithCloud } from '@/lib/cloudSync';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile;
  loading: boolean;
  isPasswordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (params: {
    email: string;
    password: string;
    name: string;
    studentId: string;
    program?: string;
  }) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  lookupMaskedEmail: (
    studentId: string,
    fullName: string
  ) => Promise<{ maskedEmail: string | null; error: string | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const fetchProfile = async (userId: string, userMeta?: Record<string, unknown>) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (data && !error) {
        const loaded: Profile = {
          name: data.name || (userMeta?.name as string) || 'Asyraf Zulkifli',
          studentId: data.student_id || (userMeta?.student_id as string) || '52213123456',
          campus: data.campus || 'Universiti Kuala Lumpur (UniKL)',
          program: data.program || (userMeta?.program as string) || 'Bachelor of Financial Technology',
          currentSemester: data.current_semester || 'Semester 4',
          targetCgpa: data.target_cgpa ? parseFloat(data.target_cgpa) : 3.85,
        };
        setProfile(loaded);
        storage.set(STORAGE_KEYS.PROFILE, loaded);
      } else if (userMeta) {
        const fallback: Profile = {
          name: (userMeta.name as string) || 'Asyraf Zulkifli',
          studentId: (userMeta.student_id as string) || '52213123456',
          campus: 'Universiti Kuala Lumpur (UniKL)',
          program: (userMeta.program as string) || 'Bachelor of Financial Technology',
          currentSemester: 'Semester 4',
          targetCgpa: 3.85,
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

    if (
      typeof window !== 'undefined' &&
      window.location.hash.includes('type=recovery')
    ) {
      setIsPasswordRecovery(true);
    }

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!active) return;
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          setProfile(storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE));
          fetchProfile(session.user.id, session.user.user_metadata);
          void syncAllEntitiesWithCloud(session.user.id);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.warn('Offline session check fallback:', err);
        if (active) {
          setLoading(false);
        }
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          setIsPasswordRecovery(true);
        } else if (event === 'SIGNED_OUT') {
          setIsPasswordRecovery(false);
        }
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          await fetchProfile(session.user.id, session.user.user_metadata);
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

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return { error: error.message };
      }

      if (data.user) {
        await fetchProfile(data.user.id, data.user.user_metadata);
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
      const { error: rpcErr } = await supabase.rpc('register_student', {
        p_email: email.trim(),
        p_password: password,
        p_name: name.trim(),
        p_student_id: studentId.trim(),
        p_program: program.trim(),
      });

      if (rpcErr) {
        return { error: rpcErr.message };
      }

      return await signIn(email, password);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      return { error: msg };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setIsPasswordRecovery(false);
    setProfile(DEFAULT_PROFILE);
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id, user.user_metadata);
    }
  };

  const requestPasswordReset = async (email: string) => {
    try {
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/`
          : 'https://student-unikl-dashboard.netlify.app/';
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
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
      const res = data as { found?: boolean; masked_email?: string } | null;
      return {
        maskedEmail: res?.found && res.masked_email ? res.masked_email : null,
        error: null,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lookup failed.';
      return { maskedEmail: null, error: msg };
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
        signIn,
        signUp,
        signOut,
        refreshProfile,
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
