'use client';

import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getCalendarFeedToken, rotateCalendarFeedToken } from '@/lib/cloudSync';
import { buildCalendarSubscriptionUrls } from '@/lib/icsHelper';
import type { CalendarEvent, ExamPaper, TaskItem } from '@/lib/types';
import { downloadFullScheduleIcs } from './calendarExportClient';

const SUPABASE_BASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://tsmozdodmnjgyguchyhn.supabase.co';

interface PhoneCalendarSyncModalProps {
  open: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  events: CalendarEvent[];
  tasks: TaskItem[];
  exams: ExamPaper[];
}

export function PhoneCalendarSyncModal({
  open,
  onClose,
  isAuthenticated,
  events,
  tasks,
  exams,
}: PhoneCalendarSyncModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !isAuthenticated) {
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void getCalendarFeedToken().then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.error || !res.token) {
        setError(res.error || 'Could not load your private calendar link.');
      } else {
        setToken(res.token);
      }
    });
    return () => {
      active = false;
    };
  }, [open, isAuthenticated]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const urls = token ? buildCalendarSubscriptionUrls(SUPABASE_BASE_URL, token) : null;
  const pendingTaskCount = tasks.filter((t) => t.status !== 'Submitted').length;

  const handleCopy = async () => {
    if (!urls) return;
    try {
      await navigator.clipboard.writeText(urls.httpsUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copy failed — please copy the link manually.');
    }
  };

  const handleRotate = async () => {
    if (
      !confirm(
        'Resetting this private link will stop syncing to calendars using the old link. Continue?'
      )
    ) {
      return;
    }
    setRotating(true);
    setError(null);
    const res = await rotateCalendarFeedToken();
    setRotating(false);
    if (res.error || !res.token) {
      setError(res.error || 'Unable to reset link.');
    } else {
      setToken(res.token);
      setCopied(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-calendar-sync-title"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 28 }
            }
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-2xl space-y-5"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-accent/20 text-accent flex items-center justify-center shrink-0">
                  <Smartphone size={20} />
                </div>
                <div className="min-w-0">
                  <h2 id="phone-calendar-sync-title" className="text-lg font-black text-fg">
                    Link Phone Calendar
                  </h2>
                  <p className="text-xs text-muted">
                    Sync {events.length} events, {pendingTaskCount} pending tasks & {exams.length} exams
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close phone calendar sync dialog"
                className="p-1.5 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Auto-Sync Live Feed */}
            <div className="rounded-2xl bg-bg border border-border p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarCheck size={16} className="text-accent shrink-0" />
                  <h3 className="text-sm font-extrabold text-fg">
                    Auto-Sync Live Subscription
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-accent/15 text-accent border border-accent/30">
                  Recommended
                </span>
              </div>

              <p className="text-xs text-muted leading-relaxed">
                Subscribe once and any event, assignment, or exam you add or update in UniKL Hub flows into your phone calendar with native reminders (1 day + 1 hour before).
              </p>

              {!isAuthenticated ? (
                <div className="rounded-xl bg-card border border-border p-3 text-xs font-semibold text-muted">
                  Sign in with your UniKL account in <strong className="text-fg">Settings</strong> to generate your private auto-sync calendar feed link. You can still export a snapshot below anytime.
                </div>
              ) : loading ? (
                <div className="rounded-xl bg-card border border-border p-3 text-xs font-semibold text-muted">
                  Loading your private feed link...
                </div>
              ) : error ? (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-xs font-semibold text-rose-500"
                >
                  {error}
                </div>
              ) : urls ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <a
                      href={urls.webcalUrl}
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-accent text-accent-fg font-extrabold text-xs hover:opacity-95 transition-opacity"
                    >
                      <Smartphone size={14} />
                      <span>Subscribe on iPhone</span>
                    </a>

                    <a
                      href={urls.googleSubscribeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg font-extrabold text-xs transition-colors"
                    >
                      <ExternalLink size={14} className="text-accent" />
                      <span>Subscribe in Google Calendar</span>
                    </a>
                  </div>

                  {/* URL Copy Box */}
                  <div className="flex items-center gap-2 rounded-xl bg-card border border-border px-3 py-2 min-w-0">
                    <input
                      type="text"
                      readOnly
                      value={urls.httpsUrl}
                      aria-label="Private calendar subscription URL"
                      className="flex-1 min-w-0 bg-transparent text-[11px] font-mono text-muted focus:outline-none truncate"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopy();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-bg border border-border hover:border-accent/40 text-[11px] font-bold text-fg transition-colors cursor-pointer shrink-0"
                    >
                      {copied ? (
                        <>
                          <Check size={12} className="text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy URL</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <p className="text-[11px] text-muted leading-snug">
                      Note: Google Calendar refreshes URL subscriptions periodically; tap the{' '}
                      <strong className="text-fg">Add to Phone</strong> icon on any item for instant alerts.
                    </p>
                    <button
                      type="button"
                      disabled={rotating}
                      onClick={() => {
                        void handleRotate();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-muted hover:text-fg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw size={11} className={rotating ? 'animate-spin' : ''} />
                      <span>{rotating ? 'Resetting...' : 'Reset private link'}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Instant Offline Snapshot */}
            <div className="rounded-2xl bg-bg border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <h3 className="text-sm font-extrabold text-fg">Instant .ics Export</h3>
                <p className="text-xs text-muted">
                  Download a one-time calendar file to import directly into Apple, Samsung, or Outlook Calendar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadFullScheduleIcs({ events, tasks, exams })}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-card hover:bg-card-hover border border-border text-xs font-bold text-fg transition-colors cursor-pointer shrink-0"
              >
                <Download size={14} className="text-accent" />
                <span>Download .ics</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
