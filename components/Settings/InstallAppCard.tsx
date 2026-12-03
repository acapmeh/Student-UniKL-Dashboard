'use client';

import React from 'react';
import {
  CheckCircle2,
  Download,
  HardDriveDownload,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { usePwa } from '@/components/PWA/PwaProvider';

export function InstallAppCard() {
  const {
    isOnline,
    isInstalled,
    platform,
    canPromptInstall,
    updateAvailable,
    isCheckingUpdate,
    swReady,
    updateStatusMessage,
    triggerInstall,
    applyUpdate,
    checkForUpdate,
  } = usePwa();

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
