'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  ClipboardPaste,
  Bookmark,
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import {
  buildPortalSyncBookmarklet,
  parsePastedPortalAttendance,
  PORTAL_ATTENDANCE_URL,
  PortalSyncPayload,
} from '@/lib/portalAttendanceSync';

export interface PortalSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingPayload: PortalSyncPayload | null;
  onClearPendingPayload?: () => void;
  onApplySync: (payload: PortalSyncPayload) => void;
  lastSyncedAt?: string;
  lastSemesterLabel?: string;
}

function summarizeImportedSubject(sub: PortalSyncPayload['subjects'][number]) {
  if (sub.summaryOnly || sub.sessions.length === 0) {
    const pct = Math.max(
      0,
      Math.min(100, Math.round((100 - sub.portalAbsentPercent) * 100) / 100)
    );
    return {
      pct,
      attended: 0,
      recorded: 0,
      summaryOnly: true,
      isRisk: pct < 80 || sub.portalAbsentPercent > 20,
      isWarn: pct < 85 || sub.portalAbsentPercent >= 15,
    };
  }

  let attended = 0;
  for (const s of sub.sessions) {
    if (s.statusCode === 'A' || s.statusCode === 'L' || s.statusCode === 'M') {
      attended++;
    }
  }
  const recorded = sub.sessions.length;
  const pct =
    recorded > 0 ? Math.round((attended / recorded) * 10000) / 100 : 100;
  return {
    pct,
    attended,
    recorded,
    summaryOnly: false,
    isRisk: pct < 80 || sub.portalAbsentPercent > 20,
    isWarn: pct < 85 || sub.portalAbsentPercent >= 15,
  };
}

export function PortalSyncModal({
  isOpen,
  onClose,
  pendingPayload,
  onClearPendingPayload,
  onApplySync,
  lastSyncedAt,
  lastSemesterLabel,
}: PortalSyncModalProps) {
  const [activeTab, setActiveTab] = useState<'bookmarklet' | 'paste'>('bookmarklet');
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pastedPreview, setPastedPreview] = useState<PortalSyncPayload | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [dragHint, setDragHint] = useState<string | null>(null);
  const [hubOrigin, setHubOrigin] = useState(
    'https://student-unikl-dashboard.netlify.app'
  );
  const bookmarkletAnchorRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setHubOrigin(window.location.origin);
    }
  }, []);

  const bookmarkletHref = useMemo(
    () => buildPortalSyncBookmarklet(hubOrigin),
    [hubOrigin]
  );

  // Set javascript: href imperatively so React avoids javascript-URL lint warnings
  useEffect(() => {
    const el = bookmarkletAnchorRef.current;
    if (el) {
      el.setAttribute('href', bookmarkletHref);
    }
  }, [bookmarkletHref, isOpen, activeTab, pendingPayload, pastedPreview]);

  useEffect(() => {
    if (!isOpen) {
      setPasteError(null);
      setPastedPreview(null);
      setCopiedCode(false);
      setDragHint(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const previewPayload = pendingPayload ?? pastedPreview;

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletHref);
      setCopiedCode(true);
      setDragHint(null);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setDragHint(
        'Clipboard access was blocked. Right-click or press-hold "Sync UniKL Attendance" and copy its link address instead.'
      );
    }
  };

  const handleParsePaste = () => {
    setPasteError(null);
    const result = parsePastedPortalAttendance(pasteText);
    if (!result.ok) {
      setPasteError(result.error);
      return;
    }
    setPastedPreview(result.payload);
  };

  const formattedLastSync = lastSyncedAt
    ? (() => {
        const d = new Date(lastSyncedAt);
        return Number.isNaN(d.getTime())
          ? lastSyncedAt
          : d.toLocaleString(undefined, {
              day: 'numeric',
              month: 'short',
              hour: 'numeric',
              minute: '2-digit',
            });
      })()
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-sync-modal-title"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-card border border-border shadow-2xl max-h-[88dvh] overflow-y-auto p-5 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-accent/15 text-accent text-[11px] font-bold border border-accent/25 mb-1.5">
              <RefreshCw size={12} aria-hidden={true} />
              <span>UniKL Portal &amp; UniKL Link Sync</span>
            </div>
            <h2
              id="portal-sync-modal-title"
              className="text-lg sm:text-xl font-extrabold text-fg"
            >
              {previewPayload
                ? 'Confirm Official Portal Sync'
                : 'Link Attendance with UniKL Portal'}
            </h2>
            {formattedLastSync && !previewPayload && (
              <p className="text-xs text-muted mt-0.5">
                Last synced{lastSemesterLabel ? ` (${lastSemesterLabel})` : ''}:{' '}
                <span className="font-semibold text-fg">{formattedLastSync}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close portal sync modal"
            className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-muted hover:text-fg transition-colors cursor-pointer shrink-0"
          >
            <X size={18} aria-hidden={true} />
          </button>
        </div>

        {/* Mode A: Import Preview Confirmation */}
        {previewPayload ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-bg/75 border border-border flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-muted">Semester: </span>
                <strong className="text-fg">{previewPayload.semesterLabel}</strong>
                {previewPayload.studentId && (
                  <>
                    <span className="text-muted"> • Student ID: </span>
                    <strong className="text-fg">{previewPayload.studentId}</strong>
                  </>
                )}
              </div>
              <div className="font-bold text-accent">
                {previewPayload.subjects.length} subjects •{' '}
                {previewPayload.subjects.reduce(
                  (acc, s) => acc + s.sessions.length,
                  0
                )}{' '}
                recorded sessions
              </div>
            </div>

            <div className="space-y-2.5 max-h-[42dvh] overflow-y-auto pr-1">
              {previewPayload.subjects.map((subj) => {
                const stats = summarizeImportedSubject(subj);
                const BadgeIcon = stats.isRisk
                  ? AlertOctagon
                  : stats.isWarn
                    ? AlertTriangle
                    : ShieldCheck;
                const badgeStyle = stats.isRisk
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                  : stats.isWarn
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';

                return (
                  <div
                    key={subj.code}
                    className="p-3.5 rounded-2xl bg-bg/75 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-accent uppercase">
                          {subj.code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${badgeStyle}`}
                        >
                          <BadgeIcon size={11} aria-hidden={true} />
                          <span>
                            {stats.isRisk
                              ? 'XB Risk'
                              : stats.isWarn
                                ? 'Near Limit'
                                : 'Safe'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-fg truncate mt-0.5">
                        {subj.name}
                      </p>
                      {subj.lecturer && (
                        <p className="text-[11px] text-muted truncate">
                          {subj.lecturer}
                        </p>
                      )}
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <p className="text-sm font-extrabold text-fg tabular-nums">
                        UniKL Link: {stats.pct.toFixed(stats.pct % 1 === 0 ? 0 : 2)}%
                      </p>
                      <p className="text-[11px] text-muted tabular-nums">
                        {stats.summaryOnly
                          ? `Summary only · Portal Absent: ${subj.portalAbsentPercent}%`
                          : `${stats.attended}/${stats.recorded} attended · Portal Absent: ${subj.portalAbsentPercent}% (${subj.totalAbsent}/${subj.totalSession || stats.recorded})`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/25 text-[11px] sm:text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
              Smart Merge updates official Portal dates while keeping your personal
              MC remarks and any newer local QR scans logged after these dates.
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              {!pendingPayload && pastedPreview && (
                <button
                  type="button"
                  onClick={() => setPastedPreview(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-xs sm:text-sm font-bold transition-colors cursor-pointer mr-auto"
                >
                  <ArrowLeft size={15} aria-hidden={true} />
                  <span>Back</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClearPendingPayload?.();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => onApplySync(previewPayload)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg text-xs sm:text-sm font-extrabold hover:opacity-95 transition-opacity shadow-glow cursor-pointer"
              >
                <Sparkles size={16} aria-hidden={true} />
                <span>Apply Official Sync</span>
              </button>
            </div>
          </div>
        ) : (
          /* Mode B: Setup & Paste Fallback */
          <div className="space-y-4">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-bg border border-border">
              <button
                type="button"
                onClick={() => setActiveTab('bookmarklet')}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  activeTab === 'bookmarklet'
                    ? 'bg-accent text-accent-fg shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                <Bookmark size={15} aria-hidden={true} />
                <span>1-Click Bookmarklet</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('paste')}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  activeTab === 'paste'
                    ? 'bg-accent text-accent-fg shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                <ClipboardPaste size={15} aria-hidden={true} />
                <span>Paste Fallback</span>
              </button>
            </div>

            {activeTab === 'bookmarklet' ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-bg/75 border border-border space-y-3">
                  <p className="text-xs sm:text-sm text-muted leading-relaxed">
                    Zero UniKL passwords are stored. Save this 1-click bookmarklet
                    once, then click it whenever you have{' '}
                    <strong className="text-fg">UniKL Student Portal</strong> open
                    to pull all 5 subjects &amp; session histories straight into
                    UniKL Hub.
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      ref={bookmarkletAnchorRef}
                      onClick={(e) => {
                        e.preventDefault();
                        setDragHint(
                          'Drag "Sync UniKL Attendance" onto your Bookmarks Bar (or tap Copy Bookmarklet Code for phone setup).'
                        );
                      }}
                      title="Drag this button to your browser Bookmarks Bar"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-accent-fg text-xs sm:text-sm font-extrabold shadow-glow cursor-grab active:cursor-grabbing select-none"
                    >
                      <Bookmark size={15} aria-hidden={true} />
                      <span>Sync UniKL Attendance</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleCopyBookmarklet}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check size={15} className="text-emerald-500" aria-hidden={true} />
                          <span>Copied Code!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={15} className="text-accent" aria-hidden={true} />
                          <span>Copy Bookmarklet Code</span>
                        </>
                      )}
                    </button>

                    <a
                      href={PORTAL_ATTENDANCE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <ExternalLink size={14} className="text-accent" aria-hidden={true} />
                      <span>Open UniKL Portal</span>
                    </a>
                  </div>

                  {dragHint && (
                    <p className="text-xs text-accent font-semibold">{dragHint}</p>
                  )}
                </div>

                <ol className="space-y-2 text-xs sm:text-sm text-muted list-decimal list-inside bg-bg/50 border border-border rounded-2xl p-4">
                  <li>
                    <strong className="text-fg">PC / Laptop:</strong> Drag the
                    amber <strong className="text-fg">Sync UniKL Attendance</strong>{' '}
                    pill to your Bookmarks Bar.
                  </li>
                  <li>
                    <strong className="text-fg">Android / iPhone Chrome:</strong>{' '}
                    Tap <strong className="text-fg">Copy Bookmarklet Code</strong>,
                    bookmark any page, edit its URL to paste the code, then type the
                    bookmark name in your address bar while viewing{' '}
                    <code className="text-fg font-semibold">online1.unikl.edu.my</code>.
                  </li>
                  <li>
                    Click <strong className="text-fg">Apply Official Sync</strong>{' '}
                    when UniKL Hub opens the confirmation preview — your phone,
                    tablet &amp; PC sync automatically via cloud!
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3">
                <label
                  htmlFor="portal-paste-textarea"
                  className="block text-xs sm:text-sm font-bold text-fg"
                >
                  Paste <code className="text-accent">UNIKL-ATT-V1:...</code> sync
                  code, UniKL Portal Summary table, or Subject Detail rows:
                </label>
                <textarea
                  id="portal-paste-textarea"
                  rows={6}
                  value={pasteText}
                  onChange={(e) => {
                    setPasteText(e.target.value);
                    if (pasteError) setPasteError(null);
                  }}
                  placeholder={
                    'Example:\n1\tEHB20403\tFINANCIAL MARKET AND INSTITUTIONS\t8\n4\tIKB10304\tIT SECURITY\t10\n\nOr paste a UNIKL-ATT-V1:... code'
                  }
                  className="w-full rounded-2xl bg-bg border border-border p-3.5 text-xs sm:text-sm text-fg placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent font-mono"
                />

                {pasteError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {pasteError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleParsePaste}
                    disabled={!pasteText.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg text-xs sm:text-sm font-extrabold hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
                  >
                    <ClipboardPaste size={15} aria-hidden={true} />
                    <span>Preview &amp; Import</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
