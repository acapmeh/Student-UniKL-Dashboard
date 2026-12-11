'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Smartphone,
  LogOut,
  Compass,
  Copy,
  Check,
  Trash2,
} from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { useAuth } from '@/components/Auth/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '@/lib/authRecoveryHelper';
import { PasswordStrengthMeter } from '@/components/Auth/PasswordStrengthMeter';

interface TotpFactorSummary {
  id: string;
  friendlyName?: string;
}

interface PendingTotpEnrollment {
  factorId: string;
  qrCodeUrl: string;
  secret: string;
}

export function ChangePasswordCard() {
  const { user, updatePassword, signOutAllDevices } = useAuth();

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // 2FA TOTP state
  const [verifiedFactors, setVerifiedFactors] = useState<TotpFactorSummary[]>([]);
  const [loadingFactors, setLoadingFactors] = useState(true);
  const [pendingEnroll, setPendingEnroll] = useState<PendingTotpEnrollment | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [confirmDisableId, setConfirmDisableId] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaSuccess, setMfaSuccess] = useState<string | null>(null);

  // Global sign out state
  const [signingOutAll, setSigningOutAll] = useState(false);

  const loadMfaFactors = useCallback(async () => {
    setLoadingFactors(true);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (!error && data) {
        const verified = (data.totp || [])
          .filter((f) => f.status === 'verified')
          .map((f) => ({ id: f.id, friendlyName: f.friendly_name }));
        setVerifiedFactors(verified);
      }
    } catch (err) {
      console.warn('Unable to list MFA factors:', err);
    } finally {
      setLoadingFactors(false);
    }
  }, []);

  useEffect(() => {
    void loadMfaFactors();
  }, [loadMfaFactors]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentPassword) {
      setErrorMsg('Please enter your current password to verify your identity.');
      return;
    }

    const check = validateNewPassword(newPassword, confirmPassword);
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }

    if (!user?.email) {
      setErrorMsg('You must be signed in with a valid UniKL email to change your password.');
      return;
    }

    if (currentPassword === newPassword) {
      setErrorMsg('Your new password must be different from your current password.');
      return;
    }

    setSavingPassword(true);
    try {
      // Use a non-persisting ephemeral client so checking the current password
      // never downgrades the active session's 2FA (aal2) assurance level.
      const ephemeralClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://tsmozdodmnjgyguchyhn.supabase.co',
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
          'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRzbW96ZG9kbW5qZ3lndWNoeWhuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0NjQ3OTAsImV4cCI6MjExMTA0MDc5MH0.HhRXrr1WgRHzuEhCuUNdBvnm3ZTnd09f31F_aEfVjSg',
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
            storageKey: 'unikl_verify_pw_ephemeral',
          },
        }
      );

      const { error: verifyCurrentErr } = await ephemeralClient.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });

      if (verifyCurrentErr) {
        setErrorMsg('Current password is incorrect. Please check and try again.');
        setSavingPassword(false);
        return;
      }

      const res = await updatePassword(newPassword);
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setSuccessMsg('Your dashboard password has been updated securely.');
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleStartMfaEnroll = async () => {
    setMfaError(null);
    setMfaSuccess(null);
    setMfaBusy(true);
    try {
      // Remove any leftover unverified factors so re-enrollment is always clean
      const { data: existing } = await supabase.auth.mfa.listFactors();
      for (const f of existing?.all || []) {
        if (f.status === 'unverified') {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'UniKL Hub Authenticator',
      });

      if (error || !data?.totp) {
        setMfaError(error?.message || 'Unable to start 2FA authenticator setup.');
        return;
      }

      setPendingEnroll({
        factorId: data.id,
        qrCodeUrl: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setTotpCode('');
    } catch (err: unknown) {
      setMfaError(err instanceof Error ? err.message : 'Unable to start 2FA setup.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfaEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEnroll) return;
    setMfaError(null);
    setMfaSuccess(null);

    const cleanCode = totpCode.trim().replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setMfaError('Please enter the 6-digit code shown in your authenticator app.');
      return;
    }

    setMfaBusy(true);
    try {
      const { data: challengeData, error: challengeErr } = await supabase.auth.mfa.challenge({
        factorId: pendingEnroll.factorId,
      });
      if (challengeErr || !challengeData) {
        setMfaError(challengeErr?.message || 'Failed to initiate verification challenge.');
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: pendingEnroll.factorId,
        challengeId: challengeData.id,
        code: cleanCode,
      });

      if (verifyErr) {
        setMfaError(verifyErr.message || 'Invalid verification code. Please try again.');
        return;
      }

      setPendingEnroll(null);
      setTotpCode('');
      setMfaSuccess('Two-Factor Authentication (2FA) is now active on your account.');
      await loadMfaFactors();
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (factorId: string) => {
    setMfaError(null);
    setMfaSuccess(null);
    setMfaBusy(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) {
        setMfaError(
          error.message.includes('AAL2')
            ? 'Please sign out and sign back in with 2FA before disabling it.'
            : error.message
        );
        return;
      }
      setConfirmDisableId(null);
      setMfaSuccess('Two-Factor Authentication (2FA) has been disabled.');
      await loadMfaFactors();
    } finally {
      setMfaBusy(false);
    }
  };

  const handleCopySecret = async () => {
    if (!pendingEnroll?.secret || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(pendingEnroll.secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleSignOutAll = async () => {
    setSigningOutAll(true);
    const res = await signOutAllDevices();
    if (res.error) {
      setErrorMsg(res.error);
      setSigningOutAll(false);
    }
  };

  const isMfaEnabled = verifiedFactors.length > 0;

  return (
    <section
      id="security"
      className="rounded-3xl bg-card border border-border p-6 sm:p-8 shadow-card space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
            <KeyRound size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-fg">Account Security &amp; Access</h2>
            <p className="text-xs text-muted mt-0.5">
              Password protection, Two-Factor Authentication (2FA), and session controls
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('unikl_open_onboarding_tour'))}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg border border-border hover:border-accent/50 text-xs font-bold text-fg transition-colors cursor-pointer"
        >
          <Compass size={14} className="text-accent" />
          <span>Replay App Guide</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Password Update Form with Current Password Re-auth */}
      <form onSubmit={handlePasswordSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="settings-current-password"
            className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
          >
            Current Password
          </label>
          <div className="relative">
            <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="settings-current-password"
              type={showPassword ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password to verify"
              autoComplete="current-password"
              className="w-full pl-10 pr-10 py-3 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-fg cursor-pointer"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div>
            <label
              htmlFor="settings-new-password"
              className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
            >
              New Password
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="settings-new-password"
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                minLength={MIN_PASSWORD_LENGTH}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={`Minimum ${MIN_PASSWORD_LENGTH} chars (A-z + 0-9)`}
                autoComplete="new-password"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none transition-colors"
              />
            </div>
            <PasswordStrengthMeter password={newPassword} surface="theme" />
          </div>

          <div>
            <label
              htmlFor="settings-confirm-password"
              className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
            >
              Confirm New Password
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="settings-confirm-password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                minLength={MIN_PASSWORD_LENGTH}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none transition-colors"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs font-bold hover:opacity-90 shadow-glow transition-all disabled:opacity-60 cursor-pointer"
          >
            <KeyRound size={14} />
            <span>{savingPassword ? 'Verifying & Updating...' : 'Change Password'}</span>
          </button>
        </div>
      </form>

      {/* Two-Factor Authentication (2FA) */}
      <div className="pt-5 border-t border-border space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <Smartphone size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-fg">Two-Factor Authentication (2FA)</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                    isMfaEnabled
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'bg-bg border border-border text-muted'
                  }`}
                >
                  {loadingFactors ? 'Checking...' : isMfaEnabled ? 'Enabled' : 'Off'}
                </span>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Protect your UniKL Hub login with a 6-digit code from Google Authenticator, Microsoft Authenticator, or Apple Passwords.
              </p>
            </div>
          </div>

          {!loadingFactors && !isMfaEnabled && !pendingEnroll && (
            <button
              type="button"
              onClick={handleStartMfaEnroll}
              disabled={mfaBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck size={14} />
              <span>{mfaBusy ? 'Starting...' : 'Set Up 2FA'}</span>
            </button>
          )}
        </div>

        {mfaError && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{mfaError}</span>
          </div>
        )}

        {mfaSuccess && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{mfaSuccess}</span>
          </div>
        )}

        {pendingEnroll && (
          <div className="p-4 sm:p-5 rounded-2xl bg-bg border border-border space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 items-center">
              <div className="bg-white p-2.5 rounded-2xl border border-border shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingEnroll.qrCodeUrl}
                  alt="2FA Authenticator QR Code"
                  className="w-36 h-36 object-contain"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <p className="text-xs font-bold text-fg">
                  1. Scan this QR code in your authenticator app
                </p>
                <p className="text-xs text-muted leading-relaxed">
                  Can’t scan? Enter this setup key manually:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 truncate px-3 py-1.5 rounded-xl bg-card border border-border font-mono text-xs text-fg">
                    {pendingEnroll.secret}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopySecret}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-card border border-border hover:border-accent/50 text-xs font-bold text-fg cursor-pointer"
                  >
                    {copiedSecret ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            <form onSubmit={handleConfirmMfaEnroll} className="flex flex-wrap items-end gap-3 pt-2 border-t border-border">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">
                  2. Enter 6-Digit Verification Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-2.5 rounded-xl bg-card border border-border focus:border-accent font-mono tracking-[0.35em] text-sm font-bold text-fg outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingEnroll(null);
                    setTotpCode('');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-card border border-border text-xs font-bold text-muted hover:text-fg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={mfaBusy || totpCode.length !== 6}
                  className="px-4 py-2.5 rounded-xl bg-accent text-accent-fg text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {mfaBusy ? 'Verifying...' : 'Activate 2FA'}
                </button>
              </div>
            </form>
          </div>
        )}

        {isMfaEnabled && (
          <div className="space-y-2">
            {verifiedFactors.map((factor) => (
              <div
                key={factor.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-bg border border-border"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={16} className="text-emerald-500 shrink-0" />
                  <span className="text-xs font-bold text-fg">
                    {factor.friendlyName || 'Authenticator App (TOTP)'}
                  </span>
                </div>

                {confirmDisableId === factor.id ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-rose-500">Confirm disable?</span>
                    <button
                      type="button"
                      onClick={() => handleDisableMfa(factor.id)}
                      disabled={mfaBusy}
                      className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-bold hover:opacity-90 cursor-pointer"
                    >
                      Yes, Disable
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisableId(null)}
                      className="px-3 py-1.5 rounded-xl bg-card border border-border text-xs font-bold text-muted hover:text-fg cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDisableId(factor.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-card border border-border hover:border-rose-500/40 text-xs font-bold text-rose-500 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Disable 2FA</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Sessions */}
      <div className="pt-5 border-t border-border flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-fg">Active Sessions</h3>
          <p className="text-xs text-muted mt-0.5">
            Logged in on a lab PC or shared tablet? Revoke every active session across all browsers and devices immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSignOutAll}
          disabled={signingOutAll}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          <LogOut size={14} />
          <span>{signingOutAll ? 'Signing Out All...' : 'Sign Out All Devices'}</span>
        </button>
      </div>
    </section>
  );
}
