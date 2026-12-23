'use client';

import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Cloud,
  Download,
  HardDriveDownload,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { usePwa } from '@/components/PWA/PwaProvider';

export function InstallAppCard() {
  const [bgPushTestState, setBgPushTestState] = useState<{
    pending: boolean;
    message: string | null;
    ok: boolean | null;
  }>({ pending: false, message: null, ok: null });

  const {
    isOnline,
    isInstalled,
    platform,
    canPromptInstall,
    updateAvailable,
    isCheckingUpdate,
    swReady,
    updateStatusMessage,
    notificationPermission,
    notificationPrefs,
    pushStatus,
    pushError,
    pendingSyncCount,
    isSyncing,
    lastSyncedAt,
    triggerInstall,
    applyUpdate,
    checkForUpdate,
    requestNotificationPermission,
    updateNotificationPrefs,
    sendTestNotification,
    sendBackgroundPushTest,
    previewNotificationSound,
    syncNow,
  } = usePwa();

  const handleLockScreenTest = async () => {
    setBgPushTestState({
      pending: true,
      message: 'Lock your phone or close the app now — sending push in 5 seconds...',
      ok: null,
    });
    const res = await sendBackgroundPushTest(5);
    setBgPushTestState({
      pending: false,
      message: res.message,
      ok: res.ok,
    });
  };

  return (
    <div className="rounded-3xl bg-card border border-border p-6 sm:p-8 shadow-card space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent/20 text-accent flex items-center justify-center font-bold shadow-sm shrink-0">
            <Smartphone size={20} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-fg">
              App Installation &amp; Offline Mode
            </h2>
            <p className="text-xs sm:text-sm text-muted">
              Install UniKL Hub on your phone or desktop to open your timetable, tasks, and CGPA offline
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border flex items-center gap-1.5 ${
              isInstalled
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-accent/15 border-accent/35 text-accent'
            }`}
          >
            {isInstalled ? <CheckCircle2 size={13} /> : <Download size={13} />}
            {isInstalled ? 'Standalone Installed' : 'Browser Mode'}
          </span>

          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border flex items-center gap-1.5 ${
              swReady
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-bg border-border text-muted'
            }`}
          >
            <HardDriveDownload size={13} />
            {swReady ? 'Offline Ready' : 'Preparing Cache'}
          </span>

          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border flex items-center gap-1.5 ${
              isOnline
                ? 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300'
            }`}
          >
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>

      {/* Actions & Guidance */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-bold text-fg">
            {isInstalled
              ? 'UniKL Hub is installed on this device'
              : 'Launch fullscreen from your Home Screen or Desktop Dock'}
          </p>
          <p className="text-xs text-muted leading-relaxed">
            {isInstalled
              ? 'Cached pages and your saved localStorage data stay accessible even inside low-signal lecture halls.'
              : 'Long-press the installed app icon for instant shortcuts to My Timetable, Results & CGPA, and Tasks & Deadlines.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isInstalled && (
            <button
              type="button"
              onClick={() => triggerInstall()}
              className="px-4 py-2.5 rounded-2xl bg-accent hover:opacity-90 text-accent-fg text-xs sm:text-sm font-black flex items-center gap-2 shadow-sm transition-opacity cursor-pointer"
            >
              <Download size={16} />
              Install UniKL Hub App
            </button>
          )}

          {updateAvailable ? (
            <button
              type="button"
              onClick={applyUpdate}
              className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <RefreshCw size={16} />
              Apply Update &amp; Refresh
            </button>
          ) : (
            <button
              type="button"
              onClick={() => checkForUpdate()}
              disabled={isCheckingUpdate}
              className="px-4 py-2.5 rounded-2xl bg-bg hover:bg-card-hover text-fg border border-border hover:border-accent/40 text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                size={15}
                className={isCheckingUpdate ? 'animate-spin' : ''}
              />
              {isCheckingUpdate ? 'Checking...' : 'Check for App Update'}
            </button>
          )}
        </div>
      </div>

      {updateStatusMessage && (
        <p className="text-xs font-semibold text-accent">{updateStatusMessage}</p>
      )}

      {/* Class & Assignment Notifications Controls */}
      <div className="p-4 rounded-2xl bg-bg border border-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell size={16} className="text-accent shrink-0" />
            <div>
              <p className="text-xs sm:text-sm font-bold text-fg">
                Class &amp; Deadline Notifications
              </p>
              <p className="text-[11px] text-muted">
                Alerts 30m &amp; 10m before classes and at 3 days, 1 day, and due today for pending tasks
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={() => void requestNotificationPermission()}
                className="px-3 py-1.5 rounded-xl bg-accent text-accent-fg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <BellRing size={13} />
                Enable Browser Alerts
              </button>
            )}
            {notificationPermission === 'granted' && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
                Browser Alerts Enabled
              </span>
            )}
            {notificationPermission === 'denied' && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300">
                Browser Blocked (In-App Active)
              </span>
            )}
            {pushStatus === 'ready' && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
                Background Push Active
              </span>
            )}
            {pushStatus === 'needs-login' && notificationPermission === 'granted' && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300">
                Sign in for Closed-App Push
              </span>
            )}
            {pushStatus === 'ios-homescreen-required' && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-700 dark:text-sky-300">
                Add to Home Screen for iPhone Push
              </span>
            )}
            <button
              type="button"
              onClick={() => void sendTestNotification()}
              className="px-3 py-1.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg text-xs font-bold cursor-pointer"
            >
              Send Test Alert
            </button>
            <button
              type="button"
              onClick={() => void previewNotificationSound()}
              className="px-3 py-1.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 size={13} className="text-accent" />
              <span>Preview Sound</span>
            </button>
            <button
              type="button"
              disabled={bgPushTestState.pending}
              onClick={() => void handleLockScreenTest()}
              className="px-3 py-1.5 rounded-xl bg-accent/15 hover:bg-accent/25 border border-accent/40 text-accent text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {bgPushTestState.pending ? 'Sending in 5s...' : 'Test Lock-Screen Push (5s)'}
            </button>
          </div>
        </div>

        {(bgPushTestState.message || (pushStatus === 'error' && pushError)) && (
          <p
            role="status"
            className={`text-xs font-semibold ${
              bgPushTestState.ok === false || (pushStatus === 'error' && pushError && !bgPushTestState.message)
                ? 'text-rose-500'
                : bgPushTestState.ok
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-accent'
            }`}
          >
            {bgPushTestState.message || pushError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-fg font-semibold">
            <input
              type="checkbox"
              checked={notificationPrefs.enabled && notificationPrefs.classReminders}
              onChange={(e) =>
                updateNotificationPrefs({
                  enabled: true,
                  classReminders: e.target.checked,
                })
              }
              className="accent-[var(--color-accent)] rounded"
            />
            <span>Class reminders (30m &amp; 10m before)</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer text-fg font-semibold">
            <input
              type="checkbox"
              checked={notificationPrefs.enabled && notificationPrefs.taskReminders}
              onChange={(e) =>
                updateNotificationPrefs({
                  enabled: true,
                  taskReminders: e.target.checked,
                })
              }
              className="accent-[var(--color-accent)] rounded"
            />
            <span>Assignment deadlines (3d, 1d, today)</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer text-fg font-semibold">
            <input
              type="checkbox"
              checked={notificationPrefs.enabled && notificationPrefs.eventReminders !== false}
              onChange={(e) =>
                updateNotificationPrefs({
                  enabled: true,
                  eventReminders: e.target.checked,
                })
              }
              className="accent-[var(--color-accent)] rounded"
            />
            <span>Calendar event reminders (1d &amp; 1h before)</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer text-fg font-semibold">
            <input
              type="checkbox"
              checked={notificationPrefs.enabled && notificationPrefs.soundEnabled !== false}
              onChange={(e) =>
                updateNotificationPrefs({
                  enabled: true,
                  soundEnabled: e.target.checked,
                })
              }
              className="accent-[var(--color-accent)] rounded"
            />
            <span>Notification sound (custom chime)</span>
          </label>
        </div>

        <div className="p-3 rounded-xl bg-card border border-border space-y-1.5 text-[11px] leading-relaxed">
          <p className="font-bold text-fg">
            Not popping up at the top on Android / Samsung?
          </p>
          <ol className="list-decimal list-inside space-y-1 text-muted">
            <li>
              <strong className="text-fg">Allow Pop-up &amp; Sound:</strong> Long-press{' '}
              <strong className="text-fg">UniKL Hub</strong> (or Chrome &rarr; Notifications &rarr;{' '}
              <code className="text-accent">unikl-hub.vercel.app</code>) &rarr; set to{' '}
              <strong className="text-fg">Alert</strong> (not Silent) and turn on{' '}
              <strong className="text-fg">Show as pop-up</strong> +{' '}
              <strong className="text-fg">Sound</strong>. When closed, Android plays your phone&apos;s notification sound for this channel; the custom UniKL chime plays when the app is open.
            </li>
            <li>
              <strong className="text-fg">Prevent Samsung Sleeping Apps:</strong> Phone Settings &rarr;{' '}
              <strong className="text-fg">Battery &rarr; Background usage limits &rarr; Never auto sleeping apps</strong>{' '}
              &rarr; add <strong className="text-fg">Chrome</strong> /{' '}
              <strong className="text-fg">UniKL Hub</strong> so alerts arrive immediately while locked.
            </li>
          </ol>
        </div>
      </div>

      {/* Offline Edit Sync Status */}
      <div className="p-4 rounded-2xl bg-bg border border-border flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Cloud size={16} className="text-accent shrink-0" />
          <div>
            <p className="text-xs sm:text-sm font-bold text-fg">
              Offline Sync &amp; Cloud Reconciliation
            </p>
            <p className="text-[11px] text-muted">
              {pendingSyncCount > 0
                ? `${pendingSyncCount} offline change${pendingSyncCount > 1 ? 's' : ''} queued for sync`
                : lastSyncedAt
                ? `All changes synced • Last sync ${new Date(lastSyncedAt).toLocaleTimeString()}`
                : 'Offline edits auto-sync with Supabase when reconnected'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void syncNow()}
          disabled={!isOnline || isSyncing}
          className="px-3.5 py-1.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
          {isSyncing ? 'Syncing...' : 'Sync Now'}
        </button>
      </div>

      {/* 2-step iOS or fallback install hint when native prompt isn't available */}
      {!isInstalled && !canPromptInstall && (
        <div className="p-4 rounded-2xl bg-bg border border-border space-y-2.5">
          <p className="text-xs font-black uppercase tracking-wider text-muted">
            {platform === 'ios'
              ? 'iPhone & iPad (Safari) Quick Install'
              : 'Browser Manual Install Steps'}
          </p>
          {platform === 'ios' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-fg">
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-card border border-border">
                <Share size={16} className="text-accent shrink-0" />
                <span>
                  1. Tap <strong>Share</strong> in Safari&apos;s toolbar
                </span>
              </div>
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-card border border-border">
                <PlusSquare size={16} className="text-accent shrink-0" />
                <span>
                  2. Tap <strong>Add to Home Screen</strong>
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted leading-relaxed">
              Use the <strong>Install</strong> button in your browser&apos;s address bar or menu to install <strong>UniKL Student Dashboard</strong> as a standalone app.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
