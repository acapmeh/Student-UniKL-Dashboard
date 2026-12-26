'use client';

import React from 'react';
import { Clock, Mail, Palette, ShieldCheck, Sparkles } from 'lucide-react';
import { ThemePresets } from '@/components/Settings/ThemePresets';
import { ProfileForm } from '@/components/Settings/ProfileForm';
import { InstallAppCard } from '@/components/Settings/InstallAppCard';
import { ChangePasswordCard } from '@/components/Settings/ChangePasswordCard';
import { AdminConsoleCard } from '@/components/Settings/AdminConsoleCard';
import {
  INACTIVITY_LIMIT_DAYS,
  INACTIVITY_POLICY_SUMMARY,
  INACTIVITY_POLICY_TITLE,
  WARN_30D_AT_DAYS,
  WARN_7D_AT_DAYS,
} from '@/lib/accountRetentionHelper';

export default function SettingsPage() {
  return (
    <div className="space-y-8 animate-fadeIn pb-14 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="p-6 sm:p-9 rounded-3xl bg-card border border-border shadow-card relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Palette size={160} className="text-accent" />
        </div>

        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-3 mb-3">
            {/* UniKL Official Logo strictly from User's 2nd reference picture */}
            <div className="flex items-center mr-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/unikl-official-logo-badge.png"
                alt="UniKL Official Logo"
                className="h-7 w-auto object-contain rounded-md shadow-xs border border-white/10"
              />
            </div>

            <span className="text-xs px-3 py-1 rounded-full bg-accent/20 text-accent font-bold border border-accent/30 flex items-center gap-1.5">
              <Sparkles size={14} />
              Personalization & Settings
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-fg tracking-tight">
            Dashboard Themes & Student Profile
          </h1>
          <p className="text-sm text-muted mt-2 max-w-2xl leading-relaxed">
            Switch between 6 beautiful dark themes tailored for UniKL and student productivity. Update your profile information and manage your local data backup.
          </p>
        </div>
      </div>

      {/* Theme Presets */}
      <ThemePresets />

      {/* App Installation & Offline Mode */}
      <InstallAppCard />

      {/* Profile Form & Data Backup */}
      <ProfileForm />

      {/* Account Security & Change Password */}
      <ChangePasswordCard />

      {/* Account Retention & 6-Month Inactivity Policy */}
      <section className="p-6 sm:p-8 rounded-3xl bg-card border border-border shadow-card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
              <Clock size={20} />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Account Security &amp; Data Retention
              </span>
              <h2 className="text-lg sm:text-xl font-black text-fg mt-0.5">
                {INACTIVITY_POLICY_TITLE}
              </h2>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <ShieldCheck size={14} />
            Auto-Renewed on Sign-In
          </span>
        </div>

        <p className="text-sm text-muted leading-relaxed">
          {INACTIVITY_POLICY_SUMMARY}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-bg border border-border space-y-1">
            <p className="text-xs font-extrabold text-amber-400 flex items-center gap-1.5">
              <Mail size={14} />
              30-Day Warning ({WARN_30D_AT_DAYS} Days Inactive)
            </p>
            <p className="text-xs text-muted leading-relaxed">
              First reminder email sent to your UniKL Outlook address 30 days before scheduled cleanup.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-bg border border-border space-y-1">
            <p className="text-xs font-extrabold text-rose-400 flex items-center gap-1.5">
              <Mail size={14} />
              7-Day Final Notice ({WARN_7D_AT_DAYS} Days Inactive)
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Final warning email sent 7 days prior to deletion if the account remains inactive.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-bg border border-border space-y-1">
            <p className="text-xs font-extrabold text-emerald-400 flex items-center gap-1.5">
              <ShieldCheck size={14} />
              Automatic Reset ({INACTIVITY_LIMIT_DAYS} Days Limit)
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Opening UniKL Hub or signing in automatically resets your inactivity timer and clears any pending warnings.
            </p>
          </div>
        </div>
      </section>

      {/* Private Owner Admin Console (hidden for non-admin accounts) */}
      <AdminConsoleCard />
    </div>
  );
}
