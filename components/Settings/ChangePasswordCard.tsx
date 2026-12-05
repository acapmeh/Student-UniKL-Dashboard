'use client';

import React, { useState } from 'react';
import { KeyRound, Lock, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import { validateNewPassword } from '@/lib/authRecoveryHelper';

export function ChangePasswordCard() {
  const { updatePassword } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const check = validateNewPassword(newPassword, confirmPassword);
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }

    setSaving(true);
    const res = await updatePassword(newPassword);
    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg('Your dashboard password has been updated.');
    }
    setSaving(false);
  };

  return (
    <section
      id="security"
      className="rounded-3xl bg-card border border-border p-6 sm:p-8 shadow-card space-y-5"
    >
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
            <KeyRound size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-fg">Account Security &amp; Password</h2>
            <p className="text-xs text-muted mt-0.5">
              Update your sign-in password while logged in
            </p>
          </div>
        </div>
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

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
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
              minLength={6}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full pl-10 pr-10 py-3 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-fg cursor-pointer"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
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
              minLength={6}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none transition-colors"
            />
          </div>
        </div>

        <div className="sm:col-span-2 flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs font-bold hover:opacity-90 shadow-glow transition-all disabled:opacity-60 cursor-pointer"
          >
            <KeyRound size={14} />
            <span>{saving ? 'Updating...' : 'Change Password'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
