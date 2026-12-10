'use client';

import React, { useMemo } from 'react';
import {
  CheckCircle2,
  XCircle,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  ArrowRightLeft,
  Calendar,
  Clock,
  User,
  MapPin,
  BookOpen,
} from 'lucide-react';
import { AttendanceRecord, ClassEntry } from '@/lib/types';
import {
  buildUniKlLinkLaunchPlan,
  formatAttendanceDisplayDate,
  QrMatchReason,
} from '@/lib/attendanceHelper';
import { formatTimeRange12h } from '@/lib/timeUtils';
import { usePwa } from '@/components/PWA/PwaProvider';

export interface AttendanceResultCardProps {
  outcome: 'success' | 'error';
  record?: AttendanceRecord | null;
  matchReason?: QrMatchReason;
  errorReason?: string;
  classes?: ClassEntry[];
  candidates?: ClassEntry[];
  onSwitchSubject?: (newClass: ClassEntry) => void;
  onDone?: () => void;
  onTryAgain?: () => void;
}

function isStructuredMatchReason(reason?: QrMatchReason): boolean {
  return (
    reason === 'structured-class-id' ||
    reason === 'structured-course-code' ||
    reason === 'structured-synthesized'
  );
}

export function AttendanceResultCard({
  outcome,
  record,
  matchReason,
  errorReason,
  classes = [],
  candidates = [],
  onSwitchSubject,
  onDone,
  onTryAgain,
}: AttendanceResultCardProps) {
  const { platform } = usePwa();
  const launchPlan = useMemo(() => buildUniKlLinkLaunchPlan(platform), [platform]);

  // Merge candidates (prioritized) and all timetable classes without duplicates
  const switchableClasses = useMemo(() => {
    const seen = new Set<string>();
    const ordered: ClassEntry[] = [];
    for (const entry of [...candidates, ...classes]) {
      if (!seen.has(entry.id)) {
        seen.add(entry.id);
        ordered.push(entry);
      }
    }
    return ordered;
  }, [candidates, classes]);

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedId = e.target.value;
    if (!selectedId || !onSwitchSubject) return;
    const found = switchableClasses.find((c) => c.id === selectedId);
    if (found) {
      onSwitchSubject(found);
    }
  };

  if (outcome === 'error' || !record) {
    return (
      <div className="w-full max-w-md mx-auto rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-card text-fg animate-fadeIn">
        <div className="flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
            <XCircle size={36} strokeWidth={2.2} aria-hidden={true} />
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-fg tracking-tight">
            Not Successful
          </h3>
          <p className="text-sm text-muted mt-2 max-w-sm leading-relaxed break-words">
            {errorReason ||
              'Unable to verify this attendance QR code against your timetable.'}
          </p>
        </div>

        {switchableClasses.length > 0 && onSwitchSubject && (
          <div className="mt-5 p-3.5 rounded-2xl bg-bg/70 border border-border">
            <label
              htmlFor="attendance-error-manual-select"
              className="flex items-center gap-1.5 text-xs font-bold text-muted mb-2"
            >
              <ArrowRightLeft size={13} className="text-accent" aria-hidden={true} />
              <span>Replacement class? Record manually instead:</span>
            </label>
            <select
              id="attendance-error-manual-select"
              value=""
              onChange={handleSelectChange}
              className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-card border border-border text-xs sm:text-sm font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="" disabled>
                Select a subject from your timetable...
              </option>
              {switchableClasses.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.code} — {entry.subject} ({entry.classType || 'Lecture'},{' '}
                  {formatTimeRange12h(entry.startTime, entry.endTime)})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {onTryAgain && (
            <button
              type="button"
              onClick={onTryAgain}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-accent text-accent-fg font-bold text-sm hover:opacity-95 transition-opacity shadow-glow cursor-pointer"
            >
              <RefreshCw size={16} aria-hidden={true} />
              <span>Try Again</span>
            </button>
          )}
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg font-semibold text-sm transition-colors cursor-pointer"
            >
              <span>Close</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const structuredVerified = isStructuredMatchReason(matchReason);
  const classTypeAndVenue = [record.classType, record.room].filter(Boolean).join(' • ');

  return (
    <div className="w-full max-w-md mx-auto rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-card text-fg animate-fadeIn">
      {/* Header Outcome */}
      <div className="flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3.5">
          <CheckCircle2 size={36} strokeWidth={2.2} aria-hidden={true} />
        </div>
        <h3 className="text-xl sm:text-2xl font-extrabold text-fg tracking-tight">
          Successful
        </h3>
        <p className="text-xs sm:text-sm text-muted mt-1">
          Self-attendance recorded to your UniKL Hub tracker
        </p>

        {/* Match Source Badge */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {structuredVerified ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <ShieldCheck size={13} aria-hidden={true} />
              <span>QR Payload Verified</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-accent/15 text-accent border border-accent/30">
              <Sparkles size={13} aria-hidden={true} />
              <span>Timetable Auto-Matched</span>
            </span>
          )}
        </div>
      </div>

      {/* Details Grid */}
      <div className="mt-5 rounded-2xl bg-bg/75 border border-border p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <BookOpen
            size={16}
            className="text-accent shrink-0 mt-0.5"
            aria-hidden={true}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Subject
            </p>
            <p className="text-sm font-extrabold text-accent break-words">
              {record.courseCode}
            </p>
            <p className="text-sm font-bold text-fg break-words leading-snug">
              {record.subject}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-border/70">
          <div className="flex items-start gap-2 min-w-0">
            <User size={15} className="text-muted shrink-0 mt-0.5" aria-hidden={true} />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Lecturer
              </p>
              <p className="text-xs sm:text-sm font-semibold text-fg break-words">
                {record.lecturer || 'Not specified'}
              </p>
            </div>
          </div>

          {classTypeAndVenue && (
            <div className="flex items-start gap-2 min-w-0">
              <MapPin
                size={15}
                className="text-muted shrink-0 mt-0.5"
                aria-hidden={true}
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  Class Type &amp; Venue
                </p>
                <p className="text-xs sm:text-sm font-semibold text-fg break-words">
                  {classTypeAndVenue}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 min-w-0">
            <Calendar
              size={15}
              className="text-muted shrink-0 mt-0.5"
              aria-hidden={true}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Date
              </p>
              <p className="text-xs sm:text-sm font-semibold text-fg break-words">
                {formatAttendanceDisplayDate(record.sessionDate)}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 min-w-0">
            <Clock size={15} className="text-muted shrink-0 mt-0.5" aria-hidden={true} />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Time of Class
              </p>
              <p className="text-xs sm:text-sm font-semibold text-fg break-words">
                {formatTimeRange12h(record.startTime, record.endTime) || 'Scheduled'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Compact 1-tap subject switch */}
      {switchableClasses.length > 0 && onSwitchSubject && (
        <div className="mt-3.5 flex items-center gap-2">
          <ArrowRightLeft
            size={14}
            className="text-muted shrink-0"
            aria-hidden={true}
          />
          <select
            aria-label="Wrong class? Switch subject"
            value=""
            onChange={handleSelectChange}
            className="w-full min-w-0 px-3 py-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent cursor-pointer"
          >
            <option value="" disabled>
              Wrong class? Switch subject...
            </option>
            {switchableClasses.map((entry) => (
              <option
                key={entry.id}
                value={entry.id}
                disabled={entry.id === record.classId}
              >
                {entry.code} — {entry.subject} ({entry.classType || 'Lecture'},{' '}
                {formatTimeRange12h(entry.startTime, entry.endTime)})
                {entry.id === record.classId ? ' [Current]' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Actions */}
      <div className="mt-5 flex flex-col gap-2.5">
        {onDone && (
          <button
            type="button"
            onClick={onDone}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-accent text-accent-fg font-bold text-sm hover:opacity-95 transition-opacity shadow-glow cursor-pointer"
          >
            <span>Done &amp; View Attendance</span>
          </button>
        )}

        <a
          href={launchPlan.url}
          {...(launchPlan.isIntent
            ? {}
            : { target: '_blank', rel: 'noopener noreferrer' })}
          title={launchPlan.label}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg font-semibold text-xs sm:text-sm transition-colors"
        >
          <ExternalLink size={15} className="text-accent shrink-0" aria-hidden={true} />
          <span>Open UniKL Link (Official)</span>
        </a>
      </div>
    </div>
  );
}
