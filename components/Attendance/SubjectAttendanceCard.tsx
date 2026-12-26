'use client';

import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  User,
  CheckCircle2,
  Edit3,
  Clock,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  FileText,
  ExternalLink,
  Wifi,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  ClassEntry,
} from '@/lib/types';
import {
  formatAttendanceDisplayDate,
  generateScheduledSessions,
  normalizeCourseCode,
  ScheduledClassSession,
  SubjectAttendanceSummary,
} from '@/lib/attendanceHelper';
import {
  buildGoogleMapsUrl,
  formatOffCampusDistanceLabel,
} from '@/lib/attendanceLocationHelper';
import { formatTimeRange12h } from '@/lib/timeUtils';

export interface SubjectAttendanceCardProps {
  summary: SubjectAttendanceSummary;
  classes: ClassEntry[];
  records: AttendanceRecord[];
  semesterStartDate: string;
  todayDate: string;
  onQuickMarkPresent: (
    session: ScheduledClassSession,
    existingRecord?: AttendanceRecord | null
  ) => void;
  onEditSession: (
    session: ScheduledClassSession,
    existingRecord?: AttendanceRecord | null
  ) => void;
}

interface MergedSessionItem {
  key: string;
  session: ScheduledClassSession;
  record: AttendanceRecord | null;
}

function getRiskBadge(summary: SubjectAttendanceSummary) {
  if (summary.riskLevel === 'safe') {
    return {
      label: 'Safe >=85%',
      icon: ShieldCheck,
      pillClass:
        'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      barClass: 'bg-emerald-500',
    };
  }
  if (summary.riskLevel === 'warning') {
    return {
      label: 'Near 80%',
      icon: AlertTriangle,
      pillClass:
        'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
      barClass: 'bg-amber-500',
    };
  }
  return {
    label: 'Below 80% XB Risk',
    icon: AlertOctagon,
    pillClass:
      'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    barClass: 'bg-rose-500',
  };
}

function getSessionStatusStyle(status: AttendanceStatus | 'Unmarked'): string {
  switch (status) {
    case 'Present':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'Late':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30';
    case 'Medical Leave':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    case 'Absent':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    case 'Cancelled':
      return 'bg-bg text-muted border-border';
    case 'Unmarked':
      return 'bg-bg text-muted border-border border-dashed';
  }
}

export function SubjectAttendanceCard({
  summary,
  classes,
  records,
  semesterStartDate,
  todayDate,
  onQuickMarkPresent,
  onEditSession,
}: SubjectAttendanceCardProps) {
  const [expanded, setExpanded] = useState(false);

  const lecturerNames = useMemo(() => {
    const names = new Set<string>();
    for (const c of classes) {
      if (
        normalizeCourseCode(c.code) === summary.normalizedCode &&
        c.lecturer?.trim()
      ) {
        names.add(c.lecturer.trim());
      }
    }
    if (names.size === 0) {
      for (const r of records) {
        if (
          normalizeCourseCode(r.courseCode) === summary.normalizedCode &&
          r.lecturer?.trim()
        ) {
          names.add(r.lecturer.trim());
        }
      }
    }
    return Array.from(names).join(', ') || 'Lecturer not assigned';
  }, [classes, records, summary.normalizedCode]);

  const subjectSessions = useMemo<MergedSessionItem[]>(() => {
    const isPortalDetailed =
      Boolean(summary.portalSynced) && !summary.portalSummaryOnly;

    if (isPortalDetailed) {
      const latestSynced = summary.portalLatestSessionDate || '';
      const slotMap = new Map<string, AttendanceRecord>();
      for (const r of records) {
        if (normalizeCourseCode(r.courseCode) !== summary.normalizedCode) continue;
        const allowed = r.source === 'portal' || r.sessionDate > latestSynced;
        if (!allowed) continue;
        const slotKey = `${r.sessionDate}__${r.startTime}`;
        const prev = slotMap.get(slotKey);
        if (
          !prev ||
          (r.source === 'portal' && prev.source !== 'portal') ||
          (r.updatedAt || '') >= (prev.updatedAt || '')
        ) {
          slotMap.set(slotKey, r);
        }
      }

      const items: MergedSessionItem[] = Array.from(slotMap.entries()).map(
        ([key, rec]) => ({
          key: `${rec.id}__${key}`,
          session: {
            sessionDate: rec.sessionDate,
            classId: rec.classId,
            courseCode: rec.courseCode,
            subject: rec.subject,
            lecturer: rec.lecturer,
            classType: rec.classType,
            room: rec.room || '',
            startTime: rec.startTime,
            endTime: rec.endTime,
          },
          record: rec,
        })
      );

      items.sort((a, b) => {
        const dateCmp = b.session.sessionDate.localeCompare(a.session.sessionDate);
        if (dateCmp !== 0) return dateCmp;
        return b.session.startTime.localeCompare(a.session.startTime);
      });
      return items;
    }

    const subjectClasses = classes.filter(
      (c) => normalizeCourseCode(c.code) === summary.normalizedCode
    );
    const scheduled = generateScheduledSessions(
      subjectClasses,
      semesterStartDate,
      todayDate
    );

    const recordByKey = new Map<string, AttendanceRecord>();
    for (const r of records) {
      if (normalizeCourseCode(r.courseCode) !== summary.normalizedCode) continue;
      const key = `${r.classId}__${r.sessionDate}`;
      const prev = recordByKey.get(key);
      if (!prev || (r.updatedAt || '') >= (prev.updatedAt || '')) {
        recordByKey.set(key, r);
      }
    }

    const items: MergedSessionItem[] = [];
    const seenKeys = new Set<string>();

    for (const s of scheduled) {
      const key = `${s.classId}__${s.sessionDate}`;
      seenKeys.add(key);
      items.push({
        key,
        session: s,
        record: recordByKey.get(key) ?? null,
      });
    }

    // Include any extra logged records (e.g. replacement/QR sessions) within range
    for (const [key, rec] of Array.from(recordByKey.entries())) {
      if (seenKeys.has(key)) continue;
      if (
        semesterStartDate &&
        todayDate &&
        (rec.sessionDate < semesterStartDate || rec.sessionDate > todayDate)
      ) {
        continue;
      }
      items.push({
        key,
        session: {
          sessionDate: rec.sessionDate,
          classId: rec.classId,
          courseCode: rec.courseCode,
          subject: rec.subject,
          lecturer: rec.lecturer,
          classType: rec.classType,
          room: rec.room || '',
          startTime: rec.startTime,
          endTime: rec.endTime,
        },
        record: rec,
      });
    }

    // Newest sessions first
    items.sort((a, b) => {
      const dateCmp = b.session.sessionDate.localeCompare(a.session.sessionDate);
      if (dateCmp !== 0) return dateCmp;
      return b.session.startTime.localeCompare(a.session.startTime);
    });

    return items;
  }, [
    classes,
    records,
    semesterStartDate,
    todayDate,
    summary.normalizedCode,
    summary.portalSynced,
    summary.portalSummaryOnly,
    summary.portalLatestSessionDate,
  ]);

  const risk = getRiskBadge(summary);
  const RiskIcon = risk.icon;
  const clampedPercent = Math.max(0, Math.min(100, summary.percentage));

  const helperText =
    summary.heldSessions === 0
      ? 'No sessions held yet in this semester range'
      : summary.needAttendCount > 0
        ? `Attend next ${summary.needAttendCount} consecutive ${
            summary.needAttendCount === 1 ? 'session' : 'sessions'
          } to reach 80%`
        : summary.canMissCount > 0
          ? `Can miss ${summary.canMissCount} more ${
              summary.canMissCount === 1 ? 'session' : 'sessions'
            } while staying >= 80%`
          : 'Right at 80% minimum — attend next class to stay safe';

  return (
    <article className="rounded-3xl bg-card border border-border shadow-card overflow-hidden transition-colors">
      {/* Collapsed Header */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full text-left p-4 sm:p-5 hover:bg-card-hover/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-accent uppercase tracking-wide">
                {summary.courseCode}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${risk.pillClass}`}
              >
                <RiskIcon size={12} aria-hidden={true} />
                <span>{risk.label}</span>
              </span>
              {summary.portalSynced && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                  {summary.portalSummaryOnly ? 'Portal Summary' : 'Portal Synced'}
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-bold text-fg leading-snug break-words">
              {summary.subject}
            </h3>

            <p className="text-xs text-muted flex items-center gap-1.5 min-w-0">
              <User size={13} className="shrink-0" aria-hidden={true} />
              <span className="truncate">{lecturerNames}</span>
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              <p className="text-xs sm:text-sm font-extrabold text-fg tabular-nums">
                Attendance: {summary.percentage.toFixed(2)}%
              </p>
              <p className="text-[11px] text-muted font-medium tabular-nums">
                {summary.portalSummaryOnly
                  ? 'Based on official Portal %'
                  : `${summary.attendedCount} / ${summary.heldSessions} sessions`}
              </p>
              {summary.portalSynced &&
                typeof summary.portalAbsentPercent === 'number' && (
                  <p
                    className={`text-[10px] font-bold tabular-nums mt-0.5 ${
                      summary.portalAbsentPercent > 20
                        ? 'text-rose-600 dark:text-rose-300'
                        : summary.portalAbsentPercent >= 15
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-muted'
                    }`}
                  >
                    Portal Absent: {summary.portalAbsentPercent}%
                    {summary.portalTotalSession && summary.portalTotalSession > 0
                      ? ` (${summary.portalTotalAbsent ?? 0}/${summary.portalTotalSession})`
                      : ''}
                  </p>
                )}
            </div>
            <div className="p-1.5 rounded-xl bg-bg border border-border text-muted">
              {expanded ? (
                <ChevronUp size={18} aria-hidden={true} />
              ) : (
                <ChevronDown size={18} aria-hidden={true} />
              )}
            </div>
          </div>
        </div>

        {/* Progress Bar with 80% Marker */}
        <div className="mt-4 space-y-1.5">
          <div className="relative h-2.5 w-full rounded-full bg-bg border border-border overflow-visible">
            <div
              className={`h-full rounded-full transition-all duration-300 ${risk.barClass}`}
              style={{ width: `${clampedPercent}%` }}
            />
            {/* 80% UniKL Threshold Marker */}
            <div
              aria-hidden="true"
              title="80% UniKL Minimum Eligibility"
              className="absolute -top-1 -bottom-1 left-[80%] w-0.5 bg-fg/75 rounded-full"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-muted font-medium">{helperText}</span>
            <span className="text-muted font-bold tabular-nums shrink-0">
              Min 80%
            </span>
          </div>
        </div>
      </button>

      {/* Expanded Session Drawer */}
      {expanded && (
        <div className="border-t border-border bg-bg/55 p-4 sm:p-5 space-y-3 animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">
              Session History ({subjectSessions.length})
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span>Present: {summary.presentCount}</span>
              <span>•</span>
              <span>Late: {summary.lateCount}</span>
              <span>•</span>
              <span>MC: {summary.medicalLeaveCount}</span>
              <span>•</span>
              <span>Absent: {summary.absentCount}</span>
              {summary.unmarkedCount > 0 && (
                <>
                  <span>•</span>
                  <span>Unmarked: {summary.unmarkedCount}</span>
                </>
              )}
            </div>
          </div>

          {subjectSessions.length === 0 ? (
            <div className="p-4 rounded-2xl bg-card border border-border text-center text-xs text-muted">
              No scheduled sessions between{' '}
              <span className="font-semibold text-fg">
                {formatAttendanceDisplayDate(semesterStartDate)}
              </span>{' '}
              and today. Adjust your Semester Start Date above if needed.
            </div>
          ) : (
            <div className="space-y-2.5">
              {subjectSessions.map(({ key, session, record }) => {
                const status: AttendanceStatus | 'Unmarked' =
                  record?.status ?? 'Unmarked';
                const isAlreadyPresent = status === 'Present';
                const hasDistance =
                  typeof record?.scanDistanceM === 'number' &&
                  Number.isFinite(record.scanDistanceM);
                const hasCoords =
                  typeof record?.scanLat === 'number' &&
                  Number.isFinite(record.scanLat) &&
                  typeof record?.scanLng === 'number' &&
                  Number.isFinite(record.scanLng);
                const mapUrl = hasCoords
                  ? buildGoogleMapsUrl(record!.scanLat!, record!.scanLng!)
                  : null;

                return (
                  <div
                    key={key}
                    className="p-3.5 rounded-2xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-fg">
                          {formatAttendanceDisplayDate(session.sessionDate)}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getSessionStatusStyle(
                            status
                          )}`}
                        >
                          {status}
                        </span>
                        {record?.source === 'portal' && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                            Portal
                          </span>
                        )}
                        {record?.source === 'qr' && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-accent/15 text-accent border border-accent/25">
                            QR
                          </span>
                        )}
                        {record?.scanLocationStatus === 'on_campus' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            <MapPin size={10} aria-hidden={true} />
                            <span>
                              On Campus ✓
                              {record.scanLocationLabel
                                ? ` · ${record.scanLocationLabel}`
                                : hasDistance
                                  ? ` · ${record.scanDistanceM} m`
                                  : ''}
                            </span>
                          </span>
                        )}
                        {record?.scanLocationStatus === 'off_campus_flagged' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white border border-rose-700">
                            <AlertTriangle size={10} aria-hidden={true} />
                            <span>
                              Off-Campus Flagged (
                              {formatOffCampusDistanceLabel(record.scanDistanceM)})
                            </span>
                          </span>
                        )}
                        {record?.scanLocationStatus === 'online' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                            <Wifi size={10} aria-hidden={true} />
                            <span>Online Class</span>
                          </span>
                        )}
                      </div>

                      {record?.scanLocationStatus === 'off_campus_flagged' &&
                        (record.scanLocationLabel || mapUrl) && (
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                            {record.scanLocationLabel && (
                              <span>Area: {record.scanLocationLabel}</span>
                            )}
                            {mapUrl && (
                              <a
                                href={mapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 underline hover:opacity-85"
                              >
                                <ExternalLink size={11} aria-hidden={true} />
                                <span>View on Map</span>
                              </a>
                            )}
                          </div>
                        )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} aria-hidden={true} />
                          <span>
                            {formatTimeRange12h(
                              session.startTime,
                              session.endTime
                            )}
                          </span>
                        </span>
                        {(session.classType || session.room) && (
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <MapPin
                              size={12}
                              className="shrink-0"
                              aria-hidden={true}
                            />
                            <span className="truncate">
                              {[session.classType, session.room]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                          </span>
                        )}
                      </div>

                      {record?.remark && (
                        <p className="text-[11px] text-muted italic flex items-start gap-1.5 pt-0.5 break-words">
                          <FileText
                            size={12}
                            className="shrink-0 mt-0.5 text-accent"
                            aria-hidden={true}
                          />
                          <span>{record.remark}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onQuickMarkPresent(session, record)}
                        aria-label={`Mark ${session.courseCode} on ${session.sessionDate} Present`}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isAlreadyPresent
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-accent text-accent-fg border-transparent hover:opacity-95'
                        }`}
                      >
                        <CheckCircle2 size={14} aria-hidden={true} />
                        <span>Present</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditSession(session, record)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Edit3 size={14} className="text-accent" aria-hidden={true} />
                        <span>Edit / MC</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
