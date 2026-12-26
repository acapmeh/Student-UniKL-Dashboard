'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  Code2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Wifi,
  AlertTriangle,
} from 'lucide-react';
import { AttendanceRecord, ClassEntry } from '@/lib/types';
import {
  extractSafeHttpsUrl,
  formatAttendanceDisplayDate,
  QrMatchReason,
  UniKlEcitieQrMeta,
} from '@/lib/attendanceHelper';
import {
  buildGoogleMapsUrl,
  formatOffCampusDistanceLabel,
} from '@/lib/attendanceLocationHelper';
import { formatTimeRange12h } from '@/lib/timeUtils';

export interface AttendanceResultCardProps {
  outcome: 'success' | 'error';
  record?: AttendanceRecord | null;
  matchReason?: QrMatchReason;
  errorReason?: string;
  rawQrText?: string;
  ecitieMeta?: UniKlEcitieQrMeta;
  classes?: ClassEntry[];
  candidates?: ClassEntry[];
  onSwitchSubject?: (newClass: ClassEntry) => void;
  onDone?: () => void;
  onTryAgain?: () => void;
}

function RawQrInspector({
  rawQrText,
  scannedHttpsUrl,
  scannedHost,
}: {
  rawQrText?: string;
  scannedHttpsUrl: string | null;
  scannedHost: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setExpanded(false);
    setCopied(false);
  }, [rawQrText]);

  if (!rawQrText && !scannedHttpsUrl) return null;

  const handleCopy = async () => {
    if (!rawQrText) return;
    try {
      await navigator.clipboard.writeText(rawQrText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable cleanly ignored
    }
  };

  return (
    <div className="mt-4 space-y-2.5">
      {scannedHttpsUrl && (
        <a
          href={scannedHttpsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/20 border border-sky-500/35 text-sky-700 dark:text-sky-300 font-bold text-xs sm:text-sm transition-colors"
        >
          <ExternalLink size={15} className="shrink-0" aria-hidden={true} />
          <span>Open Scanned Link ({scannedHost})</span>
        </a>
      )}

      {rawQrText && (
        <div className="rounded-2xl bg-bg/65 border border-border overflow-hidden">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-muted hover:text-fg transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Code2 size={14} className="text-accent shrink-0" aria-hidden={true} />
              <span>View Scanned QR Content</span>
            </span>
            {expanded ? (
              <ChevronUp size={15} aria-hidden={true} />
            ) : (
              <ChevronDown size={15} aria-hidden={true} />
            )}
          </button>

          {expanded && (
            <div className="px-3.5 pb-3.5 space-y-2 border-t border-border/60 pt-2.5">
              <pre className="text-[11px] leading-relaxed font-mono text-fg bg-card border border-border rounded-xl p-2.5 whitespace-pre-wrap break-all max-h-36 overflow-y-auto">
                {rawQrText}
              </pre>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card hover:bg-card-hover border border-border text-[11px] font-bold text-fg transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check size={13} className="text-emerald-500" aria-hidden={true} />
                    <span>Copied Raw QR</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} className="text-accent" aria-hidden={true} />
                    <span>Copy Raw QR</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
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
  rawQrText,
  ecitieMeta,
  classes = [],
  candidates = [],
  onSwitchSubject,
  onDone,
  onTryAgain,
}: AttendanceResultCardProps) {
  const scannedHttpsUrl = useMemo(
    () => extractSafeHttpsUrl(rawQrText || ''),
    [rawQrText]
  );
  const scannedHost = useMemo(() => {
    if (!scannedHttpsUrl) return null;
    try {
      return new URL(scannedHttpsUrl).hostname;
    } catch {
      return null;
    }
  }, [scannedHttpsUrl]);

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

        <RawQrInspector
          rawQrText={rawQrText}
          scannedHttpsUrl={scannedHttpsUrl}
          scannedHost={scannedHost}
        />

        <div className="mt-5 flex flex-col gap-2.5">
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
  const hasScanDistance =
    typeof record.scanDistanceM === 'number' && Number.isFinite(record.scanDistanceM);
  const hasScanCoords =
    typeof record.scanLat === 'number' &&
    Number.isFinite(record.scanLat) &&
    typeof record.scanLng === 'number' &&
    Number.isFinite(record.scanLng);
  const scanMapUrl = hasScanCoords
    ? buildGoogleMapsUrl(record.scanLat!, record.scanLng!)
    : null;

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

        {/* Match Source & Location Verification Badges */}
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
          {ecitieMeta && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
              <span>UniKL ECITIE Session #{ecitieMeta.sessionId}</span>
            </span>
          )}
          {record.scanLocationStatus === 'on_campus' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <MapPin size={13} aria-hidden={true} />
              <span>On Campus ✓</span>
            </span>
          )}
          {record.scanLocationStatus === 'off_campus_flagged' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-600 text-white border border-rose-700 shadow-sm">
              <AlertTriangle size={13} aria-hidden={true} />
              <span>
                Off-Campus Flagged ({formatOffCampusDistanceLabel(record.scanDistanceM)})
              </span>
            </span>
          )}
          {record.scanLocationStatus === 'online' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
              <Wifi size={13} aria-hidden={true} />
              <span>Online Class</span>
            </span>
          )}
        </div>

        {/* Location Verification Details */}
        {record.scanLocationStatus === 'on_campus' && (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mt-2">
            {record.scanCampusName || record.scanLocationLabel || 'UniKL Campus'}
            {hasScanDistance ? ` • ${record.scanDistanceM} m from campus` : ''}
          </p>
        )}

        {record.scanLocationStatus === 'off_campus_flagged' && (
          <div className="mt-2.5 w-full rounded-2xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-left space-y-1">
            {record.scanLocationLabel && (
              <p className="text-xs font-bold text-rose-700 dark:text-rose-200">
                Area: {record.scanLocationLabel}
              </p>
            )}
            {record.scanCampusName && (
              <p className="text-[11px] font-medium text-rose-700/90 dark:text-rose-300/90">
                Nearest campus: {record.scanCampusName}
                {hasScanDistance ? ` (${record.scanDistanceM} m)` : ''}
              </p>
            )}
            {scanMapUrl && (
              <a
                href={scanMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-extrabold text-rose-700 dark:text-rose-200 underline hover:opacity-85"
              >
                <ExternalLink size={12} aria-hidden={true} />
                <span>View on Map</span>
              </a>
            )}
          </div>
        )}

        {ecitieMeta && (
          <p className="text-[11px] font-medium text-muted mt-1.5">
            Portal QR timestamp: {ecitieMeta.datetimeRaw}
          </p>
        )}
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

      <RawQrInspector
        rawQrText={rawQrText}
        scannedHttpsUrl={scannedHttpsUrl}
        scannedHost={scannedHost}
      />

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

        <p className="text-[11px] text-center text-muted leading-relaxed px-2">
          Logged in UniKL Hub. For UniKL&apos;s official record, also scan in your UniKL Link app or sync later via <strong className="text-fg">Sync UniKL Portal</strong>.
        </p>
      </div>
    </div>
  );
}
