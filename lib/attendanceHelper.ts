import type {
  AttendanceRecord,
  AttendanceStatus,
  ClassEntry,
  PortalAttendanceSyncMeta,
} from './types';
import { parseTimeToMinutes } from './timeUtils.js';

export const UNIKL_LINK_PACKAGE_ID = 'my.edu.unikl.uniklconnect';
export const UNIKL_LINK_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=my.edu.unikl.uniklconnect';
export const UNIKL_LINK_IOS_APP_STORE_URL =
  'https://apps.apple.com/my/app/unikl-link/id1534208220';
export const UNIKL_ATTENDANCE_MIN_PERCENT = 80;

const MAX_SCHEDULE_DAYS = 180;
const MS_PER_DAY = 86_400_000;
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface UniKlEcitieQrMeta {
  attendanceType: string; // e.g. "class"
  sessionId: string; // e.g. "3931531"
  datetimeRaw: string; // e.g. "11/12/2026 10:23:32"
  date: string; // e.g. "2026-12-11"
  time: string; // e.g. "10:23"
}

export type ParsedQrAttendance =
  | { kind: 'invalid'; reason: string }
  | {
      kind: 'structured';
      rawText: string;
      classId?: string;
      code?: string;
      subject?: string;
      lecturer?: string;
      classType?: string;
      room?: string;
      date?: string;
      startTime?: string;
      endTime?: string;
      fingerprint: string;
    }
  | {
      kind: 'unikl-ecitie';
      rawText: string;
      ecitie: UniKlEcitieQrMeta;
      fingerprint: string;
    }
  | {
      kind: 'opaque-token';
      rawText: string;
      fingerprint: string;
    };

export type QrMatchReason =
  | 'live-class'
  | 'upcoming-soon'
  | 'recently-ended'
  | 'today-nearest'
  | 'manual-select-required'
  | 'structured-class-id'
  | 'structured-course-code'
  | 'structured-synthesized'
  | string;

export interface QrTimetableMatchResult {
  matched: boolean;
  entry: ClassEntry | null;
  matchReason: QrMatchReason;
  candidates: ClassEntry[];
  fingerprint: string;
  sessionDate: string;
  ecitieMeta?: UniKlEcitieQrMeta;
}

export interface ScheduledClassSession {
  sessionDate: string;
  classId: string;
  courseCode: string;
  subject: string;
  lecturer: string;
  classType?: string;
  room: string;
  startTime: string;
  endTime: string;
}

export type AttendanceRiskLevel = 'safe' | 'warning' | 'xb_risk';

export interface SubjectAttendanceSummary {
  courseCode: string;
  normalizedCode: string;
  subject: string;
  heldSessions: number;
  attendedCount: number;
  presentCount: number;
  lateCount: number;
  medicalLeaveCount: number;
  absentCount: number;
  cancelledCount: number;
  unmarkedCount: number;
  percentage: number;
  riskLevel: AttendanceRiskLevel;
  canMissCount: number;
  needAttendCount: number;
  portalSynced?: boolean;
  portalSummaryOnly?: boolean;
  portalAbsentPercent?: number;
  portalTotalAbsent?: number;
  portalTotalSession?: number;
  portalLatestSessionDate?: string;
  portalSyncedAt?: string;
}

export interface OverallAttendanceSummary {
  summaries: SubjectAttendanceSummary[];
  overallPercent: number;
  totalCourses: number;
  totalAttended: number;
  totalHeld: number;
}

export interface UniKlLinkLaunchPlan {
  url: string;
  label: string;
  isIntent: boolean;
}

/**
 * Normalizes a course code for grouping/matching (trims, uppercases, removes whitespace).
 */
export function normalizeCourseCode(code: string): string {
  return (code ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Builds the deterministic ID for a class session's attendance record.
 */
export function buildAttendanceRecordId(classId: string, sessionDate: string): string {
  return `att-${classId}-${sessionDate}`;
}

/**
 * Serializes a structured test/demo attendance QR payload for a timetable class and date.
 */
export function buildTestQrPayload(entry: ClassEntry, sessionDate: string): string {
  return JSON.stringify({
    app: 'unikl-hub-att',
    v: 1,
    classId: entry.id,
    code: entry.code,
    subject: entry.subject,
    lecturer: entry.lecturer,
    classType: entry.classType || 'Lecture',
    room: entry.room,
    date: sessionDate,
    startTime: entry.startTime,
    endTime: entry.endTime,
  });
}

function computeQrFingerprint(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function asTrimmedString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseYmdUtcMs(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return utc.getTime();
}

function formatUtcMsToYmd(utcMs: number): string {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatLocalDateYmd(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayBasedDayFromDate(d: Date): number {
  const jsDay = d.getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

function parseEcitieQrDatetime(rawDatetime: string): {
  date: string;
  time: string;
  localClock: Date;
} | null {
  const match =
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(
      rawDatetime.trim()
    );
  if (!match) return null;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  const hour = parseInt(match[4], 10);
  const minute = parseInt(match[5], 10);
  const second = match[6] ? parseInt(match[6], 10) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  const utcCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    utcCheck.getUTCFullYear() !== year ||
    utcCheck.getUTCMonth() !== month - 1 ||
    utcCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const localClock = new Date(year, month - 1, day, hour, minute, second);
  return { date, time, localClock };
}

/**
 * Parses raw scanned QR text into an invalid, structured, UniKL ECITIE, or opaque-token representation.
 */
export function parseQrAttendancePayload(rawText: string): ParsedQrAttendance {
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  if (!trimmed) {
    return { kind: 'invalid', reason: 'QR code text is empty.' };
  }

  const fingerprint = computeQrFingerprint(trimmed);

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const classId = asTrimmedString(obj.classId);
        const code = asTrimmedString(obj.code ?? obj.courseCode);
        const subject = asTrimmedString(obj.subject);
        const isAppPayload = obj.app === 'unikl-hub-att';
        if (isAppPayload || classId || code || subject) {
          return {
            kind: 'structured',
            rawText: trimmed,
            classId,
            code,
            subject,
            lecturer: asTrimmedString(obj.lecturer),
            classType: asTrimmedString(obj.classType),
            room: asTrimmedString(obj.room),
            date: asTrimmedString(obj.date ?? obj.sessionDate),
            startTime: asTrimmedString(obj.startTime),
            endTime: asTrimmedString(obj.endTime),
            fingerprint,
          };
        }

        // Native UniKL ECITIE Portal QR: {"attendanceType":"class","session":"3931531","datetime":"11/12/2026 10:23:32"}
        const attendanceType = asTrimmedString(obj.attendanceType);
        const rawSession =
          typeof obj.session === 'number' && Number.isFinite(obj.session)
            ? String(obj.session)
            : asTrimmedString(obj.session);
        const rawDatetime = asTrimmedString(obj.datetime);
        if (attendanceType && rawSession && rawDatetime) {
          const dt = parseEcitieQrDatetime(rawDatetime);
          if (dt) {
            return {
              kind: 'unikl-ecitie',
              rawText: trimmed,
              ecitie: {
                attendanceType,
                sessionId: rawSession,
                datetimeRaw: rawDatetime,
                date: dt.date,
                time: dt.time,
              },
              fingerprint,
            };
          }
        }
      }
    } catch {
      // Fall through to URL or opaque-token handling
    }
  }

  if (trimmed.includes('://') || trimmed.startsWith('?')) {
    try {
      const url = trimmed.startsWith('?')
        ? new URL(`https://unikl.local/${trimmed}`)
        : new URL(trimmed);
      const sp = url.searchParams;
      const classId = asTrimmedString(sp.get('classId'));
      const code = asTrimmedString(sp.get('code') ?? sp.get('courseCode'));
      const subject = asTrimmedString(sp.get('subject'));
      if (classId || code || subject) {
        return {
          kind: 'structured',
          rawText: trimmed,
          classId,
          code,
          subject,
          lecturer: asTrimmedString(sp.get('lecturer')),
          classType: asTrimmedString(sp.get('classType')),
          room: asTrimmedString(sp.get('room')),
          date: asTrimmedString(sp.get('date') ?? sp.get('sessionDate')),
          startTime: asTrimmedString(sp.get('startTime')),
          endTime: asTrimmedString(sp.get('endTime')),
          fingerprint,
        };
      }
    } catch {
      // Fall through to opaque-token
    }
  }

  return {
    kind: 'opaque-token',
    rawText: trimmed,
    fingerprint,
  };
}

/**
 * Matches a parsed QR attendance payload against the student's timetable classes and local clock.
 */
export function matchQrToTimetable(
  parsed: ParsedQrAttendance,
  classes: ClassEntry[],
  now: Date
): QrTimetableMatchResult {
  const todayYmd = formatLocalDateYmd(now);

  if (parsed.kind === 'invalid') {
    return {
      matched: false,
      entry: null,
      matchReason: parsed.reason,
      candidates: classes,
      fingerprint: '',
      sessionDate: todayYmd,
    };
  }

  if (parsed.kind === 'structured') {
    const resolvedDate =
      parsed.date && parseYmdUtcMs(parsed.date) !== null ? parsed.date : todayYmd;

    if (parsed.classId) {
      const byId = classes.find((c) => c.id === parsed.classId);
      if (byId) {
        return {
          matched: true,
          entry: byId,
          matchReason: 'structured-class-id',
          candidates: [byId, ...classes.filter((c) => c.id !== byId.id)],
          fingerprint: parsed.fingerprint,
          sessionDate: resolvedDate,
        };
      }
    }

    if (parsed.code) {
      const targetCode = normalizeCourseCode(parsed.code);
      const codeMatches = classes.filter(
        (c) => normalizeCourseCode(c.code) === targetCode
      );
      if (codeMatches.length > 0) {
        const resolvedUtc = parseYmdUtcMs(resolvedDate);
        const resolvedDay =
          resolvedUtc !== null
            ? (() => {
                const d = new Date(resolvedUtc).getUTCDay();
                return d === 0 ? 6 : d - 1;
              })()
            : -1;
        const bestMatch =
          codeMatches.find(
            (c) =>
              (!parsed.classType || c.classType === parsed.classType) &&
              (!parsed.startTime || c.startTime === parsed.startTime) &&
              (resolvedDay < 0 || resolvedDay > 4 || c.day === resolvedDay)
          ) ||
          codeMatches.find((c) => !parsed.classType || c.classType === parsed.classType) ||
          codeMatches[0];

        return {
          matched: true,
          entry: bestMatch,
          matchReason: 'structured-course-code',
          candidates: [bestMatch, ...classes.filter((c) => c.id !== bestMatch.id)],
          fingerprint: parsed.fingerprint,
          sessionDate: resolvedDate,
        };
      }
    }

    const resolvedUtc = parseYmdUtcMs(resolvedDate);
    const utcDay =
      resolvedUtc !== null
        ? (() => {
            const d = new Date(resolvedUtc).getUTCDay();
            return d === 0 ? 6 : d - 1;
          })()
        : 0;
    const safeDay = (utcDay >= 0 && utcDay <= 4 ? utcDay : 0) as 0 | 1 | 2 | 3 | 4;

    const synthesized: ClassEntry = {
      id:
        parsed.classId ||
        `qr-${normalizeCourseCode(parsed.code || parsed.subject || parsed.fingerprint)}`,
      code: parsed.code || 'COURSE',
      subject: parsed.subject || parsed.code || 'Scheduled Class',
      classType: (parsed.classType as ClassEntry['classType']) || 'Lecture',
      lecturer: parsed.lecturer || '',
      room: parsed.room || '',
      day: safeDay,
      startTime: parsed.startTime || '09:00',
      endTime: parsed.endTime || '10:00',
      color: '#93c5fd',
    };

    return {
      matched: true,
      entry: synthesized,
      matchReason: 'structured-synthesized',
      candidates: classes,
      fingerprint: parsed.fingerprint,
      sessionDate: resolvedDate,
    };
  }

  // Native UniKL ECITIE QR or opaque token: resolve against class schedule clock
  const ecitieMeta =
    parsed.kind === 'unikl-ecitie' ? parsed.ecitie : undefined;
  const parsedClock =
    ecitieMeta && parseEcitieQrDatetime(ecitieMeta.datetimeRaw)?.localClock;
  const effectiveNow = parsedClock || now;
  const resolvedYmd = ecitieMeta ? ecitieMeta.date : todayYmd;

  const mondayBasedDay = getMondayBasedDayFromDate(effectiveNow);
  const nowMinutes =
    effectiveNow.getHours() * 60 +
    effectiveNow.getMinutes() +
    effectiveNow.getSeconds() / 60;

  const todayDated =
    mondayBasedDay <= 4
      ? classes
          .filter((c) => c.day === mondayBasedDay)
          .map((c) => ({
            entry: c,
            startMin: parseTimeToMinutes(c.startTime),
            endMin: parseTimeToMinutes(c.endTime),
          }))
          .filter(
            (x): x is { entry: ClassEntry; startMin: number; endMin: number } =>
              x.startMin !== null && x.endMin !== null && x.endMin > x.startMin
          )
          .sort((a, b) => a.startMin - b.startMin)
      : [];

  if (todayDated.length === 0) {
    return {
      matched: false,
      entry: null,
      matchReason: 'manual-select-required',
      candidates: classes,
      fingerprint: parsed.fingerprint,
      sessionDate: resolvedYmd,
      ...(ecitieMeta ? { ecitieMeta } : {}),
    };
  }

  const todayCandidates = todayDated.map((item) => item.entry);

  // 1) Currently live class
  const live = todayDated.find(
    (item) => nowMinutes >= item.startMin && nowMinutes < item.endMin
  );
  if (live) {
    return {
      matched: true,
      entry: live.entry,
      matchReason: 'live-class',
      candidates: todayCandidates,
      fingerprint: parsed.fingerprint,
      sessionDate: resolvedYmd,
      ...(ecitieMeta ? { ecitieMeta } : {}),
    };
  }

  // 2) Starting within 30m or ended within 20m
  let bestWindow: {
    entry: ClassEntry;
    distance: number;
    reason: 'upcoming-soon' | 'recently-ended';
  } | null = null;

  for (const item of todayDated) {
    const minsUntilStart = item.startMin - nowMinutes;
    if (minsUntilStart > 0 && minsUntilStart <= 30) {
      if (!bestWindow || minsUntilStart < bestWindow.distance) {
        bestWindow = {
          entry: item.entry,
          distance: minsUntilStart,
          reason: 'upcoming-soon',
        };
      }
    }
    const minsSinceEnd = nowMinutes - item.endMin;
    if (minsSinceEnd >= 0 && minsSinceEnd <= 20) {
      if (!bestWindow || minsSinceEnd < bestWindow.distance) {
        bestWindow = {
          entry: item.entry,
          distance: minsSinceEnd,
          reason: 'recently-ended',
        };
      }
    }
  }

  if (bestWindow) {
    return {
      matched: true,
      entry: bestWindow.entry,
      matchReason: bestWindow.reason,
      candidates: todayCandidates,
      fingerprint: parsed.fingerprint,
      sessionDate: resolvedYmd,
      ...(ecitieMeta ? { ecitieMeta } : {}),
    };
  }

  // 3) Nearest class today
  let nearest = todayDated[0];
  let nearestDist = Infinity;
  for (const item of todayDated) {
    const dist =
      nowMinutes < item.startMin
        ? item.startMin - nowMinutes
        : nowMinutes - item.endMin;
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = item;
    }
  }

  return {
    matched: true,
    entry: nearest.entry,
    matchReason: 'today-nearest',
    candidates: todayCandidates,
    fingerprint: parsed.fingerprint,
    sessionDate: resolvedYmd,
    ...(ecitieMeta ? { ecitieMeta } : {}),
  };
}

/**
 * Expands Mon-Fri timetable entries into dated sessions across `[semesterStartDate, todayDate]`
 * without timezone drift, capped at 180 calendar days.
 */
export function generateScheduledSessions(
  classes: ClassEntry[],
  semesterStartDate: string,
  todayDate: string
): ScheduledClassSession[] {
  const startMs = parseYmdUtcMs(semesterStartDate);
  const endMs = parseYmdUtcMs(todayDate);
  if (startMs === null || endMs === null || startMs > endMs) {
    return [];
  }

  const byDay = new Map<number, ClassEntry[]>();
  for (const c of classes) {
    if (c.day < 0 || c.day > 4) continue;
    const list = byDay.get(c.day) ?? [];
    list.push(c);
    byDay.set(c.day, list);
  }
  for (const list of Array.from(byDay.values())) {
    list.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }

  const sessions: ScheduledClassSession[] = [];
  for (
    let dayCount = 0, cursorMs = startMs;
    dayCount < MAX_SCHEDULE_DAYS && cursorMs <= endMs;
    dayCount++, cursorMs += MS_PER_DAY
  ) {
    const jsDay = new Date(cursorMs).getUTCDay();
    const mondayBasedDay = jsDay === 0 ? 6 : jsDay - 1;
    if (mondayBasedDay > 4) continue;

    const dayClasses = byDay.get(mondayBasedDay);
    if (!dayClasses || dayClasses.length === 0) continue;

    const sessionDate = formatUtcMsToYmd(cursorMs);
    for (const c of dayClasses) {
      sessions.push({
        sessionDate,
        classId: c.id,
        courseCode: c.code,
        subject: c.subject,
        lecturer: c.lecturer,
        classType: c.classType,
        room: c.room,
        startTime: c.startTime,
        endTime: c.endTime,
      });
    }
  }

  return sessions;
}

function isAttendedStatus(status: AttendanceStatus): boolean {
  return status === 'Present' || status === 'Late' || status === 'Medical Leave';
}

function classifyRiskLevel(percentage: number): AttendanceRiskLevel {
  if (percentage >= 85) return 'safe';
  if (percentage >= UNIKL_ATTENDANCE_MIN_PERCENT) return 'warning';
  return 'xb_risk';
}

interface CourseAccumulator {
  courseCode: string;
  normalizedCode: string;
  subject: string;
  heldSessions: number;
  attendedCount: number;
  presentCount: number;
  lateCount: number;
  medicalLeaveCount: number;
  absentCount: number;
  cancelledCount: number;
  unmarkedCount: number;
}

function getOrCreateAccumulator(
  map: Map<string, CourseAccumulator>,
  courseCode: string,
  subject: string
): CourseAccumulator {
  const normalizedCode = normalizeCourseCode(courseCode) || 'UNKNOWN';
  const existing = map.get(normalizedCode);
  if (existing) {
    if (!existing.subject && subject) {
      existing.subject = subject;
    }
    return existing;
  }
  const created: CourseAccumulator = {
    courseCode: courseCode.trim() || normalizedCode,
    normalizedCode,
    subject: subject || courseCode.trim() || normalizedCode,
    heldSessions: 0,
    attendedCount: 0,
    presentCount: 0,
    lateCount: 0,
    medicalLeaveCount: 0,
    absentCount: 0,
    cancelledCount: 0,
    unmarkedCount: 0,
  };
  map.set(normalizedCode, created);
  return created;
}

function applyStatusToAccumulator(
  acc: CourseAccumulator,
  status: AttendanceStatus | 'Unmarked'
): void {
  if (status === 'Cancelled') {
    acc.cancelledCount++;
    return;
  }

  acc.heldSessions++;

  if (status === 'Unmarked') {
    acc.unmarkedCount++;
    return;
  }

  if (status === 'Absent') {
    acc.absentCount++;
    return;
  }

  if (status === 'Present') acc.presentCount++;
  else if (status === 'Late') acc.lateCount++;
  else if (status === 'Medical Leave') acc.medicalLeaveCount++;

  if (isAttendedStatus(status)) {
    acc.attendedCount++;
  }
}

/**
 * Aggregates scheduled classes and logged attendance records per normalized course code
 * with UniKL 80% attendance threshold metrics and XB risk classification.
 */
export function computeSubjectAttendanceSummaries(
  classes: ClassEntry[],
  records: AttendanceRecord[],
  semesterStartDate: string,
  todayDate: string,
  portalMeta?: PortalAttendanceSyncMeta | null
): OverallAttendanceSummary {
  const courseMap = new Map<string, CourseAccumulator>();

  for (const cls of classes) {
    getOrCreateAccumulator(courseMap, cls.code, cls.subject);
  }

  const portalSubjectsMap = portalMeta?.subjects || {};
  const detailedPortalCodes = new Set<string>();
  const summaryOnlyPortalCodes = new Set<string>();

  for (const meta of Object.values(portalSubjectsMap)) {
    const norm = normalizeCourseCode(meta.normalizedCode || meta.code);
    if (!norm) continue;
    getOrCreateAccumulator(courseMap, meta.code, meta.name);
    const hasPortalRows = records.some(
      (r) => normalizeCourseCode(r.courseCode) === norm && r.source === 'portal'
    );
    if (!meta.summaryOnly && (meta.recordedSessions > 0 || hasPortalRows)) {
      detailedPortalCodes.add(norm);
    } else if (meta.summaryOnly && !hasPortalRows) {
      summaryOnlyPortalCodes.add(norm);
    }
  }

  const recordBySessionKey = new Map<string, AttendanceRecord>();
  for (const rec of records) {
    const key = `${rec.classId}__${rec.sessionDate}`;
    const prev = recordBySessionKey.get(key);
    if (!prev || (rec.updatedAt || '') >= (prev.updatedAt || '')) {
      recordBySessionKey.set(key, rec);
    }
  }

  const scheduled = generateScheduledSessions(classes, semesterStartDate, todayDate);
  const consumedKeys = new Set<string>();

  for (const session of scheduled) {
    const norm = normalizeCourseCode(session.courseCode);
    if (detailedPortalCodes.has(norm) || summaryOnlyPortalCodes.has(norm)) {
      continue;
    }
    const key = `${session.classId}__${session.sessionDate}`;
    consumedKeys.add(key);
    const rec = recordBySessionKey.get(key);
    const acc = getOrCreateAccumulator(courseMap, session.courseCode, session.subject);
    applyStatusToAccumulator(acc, rec ? rec.status : 'Unmarked');
  }

  const startMs = parseYmdUtcMs(semesterStartDate);
  const endMs = parseYmdUtcMs(todayDate);
  const hasValidRange = startMs !== null && endMs !== null && startMs <= endMs;

  const detailedSeenSlots = new Set<string>();
  for (const [key, rec] of Array.from(recordBySessionKey.entries())) {
    if (consumedKeys.has(key)) continue;
    const norm = normalizeCourseCode(rec.courseCode);
    if (detailedPortalCodes.has(norm)) {
      const meta = portalSubjectsMap[norm];
      const latestSynced = meta?.latestSessionDate || '';
      const isAllowed =
        rec.source === 'portal' || rec.sessionDate > latestSynced;
      if (!isAllowed) continue;

      const slotKey = `${norm}__${rec.sessionDate}__${rec.startTime}`;
      if (detailedSeenSlots.has(slotKey)) continue;
      detailedSeenSlots.add(slotKey);

      const acc = getOrCreateAccumulator(courseMap, rec.courseCode, rec.subject);
      applyStatusToAccumulator(acc, rec.status);
      continue;
    }

    if (summaryOnlyPortalCodes.has(norm)) continue;

    if (hasValidRange) {
      const recMs = parseYmdUtcMs(rec.sessionDate);
      if (recMs === null || recMs < startMs || recMs > endMs) continue;
    } else {
      continue;
    }
    const acc = getOrCreateAccumulator(courseMap, rec.courseCode, rec.subject);
    applyStatusToAccumulator(acc, rec.status);
  }

  const summaries: SubjectAttendanceSummary[] = Array.from(courseMap.values())
    .map((acc) => {
      const meta = portalSubjectsMap[acc.normalizedCode];
      const isPortalSynced = Boolean(meta);
      const isSummaryOnly =
        Boolean(meta?.summaryOnly) && acc.heldSessions === 0;

      const percentage = isSummaryOnly && meta
        ? Math.max(
            0,
            Math.min(100, Math.round((100 - meta.portalAbsentPercent) * 100) / 100)
          )
        : acc.heldSessions === 0
          ? 100
          : Math.round((acc.attendedCount / acc.heldSessions) * 10000) / 100;

      const riskLevel: AttendanceRiskLevel =
        isPortalSynced && meta
          ? percentage < 80 || meta.portalAbsentPercent > 20
            ? 'xb_risk'
            : percentage < 85 || meta.portalAbsentPercent >= 15
              ? 'warning'
              : 'safe'
          : classifyRiskLevel(percentage);

      // Exact integer comparison against 80% (4/5): 5 * attended >= 4 * held
      const surplus = 5 * acc.attendedCount - 4 * acc.heldSessions;
      const canMissCount = surplus >= 0 ? Math.floor(surplus / 4) : 0;
      const needAttendCount = surplus < 0 ? -surplus : 0;

      return {
        ...acc,
        percentage,
        riskLevel,
        canMissCount,
        needAttendCount,
        ...(meta
          ? {
              portalSynced: true,
              portalSummaryOnly: isSummaryOnly,
              portalAbsentPercent: meta.portalAbsentPercent,
              portalTotalAbsent: meta.totalAbsent,
              portalTotalSession: meta.totalSession,
              portalLatestSessionDate: meta.latestSessionDate,
              portalSyncedAt: portalMeta?.syncedAt,
            }
          : {}),
      };
    })
    .sort((a, b) => a.courseCode.localeCompare(b.courseCode));

  let totalAttended = 0;
  let totalHeld = 0;
  for (const s of summaries) {
    totalAttended += s.attendedCount;
    totalHeld += s.heldSessions;
  }

  const overallPercent =
    totalHeld === 0 ? 100 : Math.round((totalAttended / totalHeld) * 10000) / 100;

  return {
    summaries,
    overallPercent,
    totalCourses: summaries.length,
    totalAttended,
    totalHeld,
  };
}

/**
 * Builds a platform-aware launch plan for opening the official UniKL Link app.
 */
export function buildUniKlLinkLaunchPlan(
  platform: 'android' | 'ios' | 'desktop'
): UniKlLinkLaunchPlan {
  if (platform === 'android') {
    const intentUrl =
      `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;` +
      `package=${UNIKL_LINK_PACKAGE_ID};S.browser_fallback_url=${encodeURIComponent(UNIKL_LINK_PLAY_STORE_URL)};end`;
    return {
      url: intentUrl,
      label: 'Open UniKL Link App',
      isIntent: true,
    };
  }

  if (platform === 'ios') {
    return {
      url: UNIKL_LINK_IOS_APP_STORE_URL,
      label: 'Open UniKL Link (App Store)',
      isIntent: false,
    };
  }

  return {
    url: UNIKL_LINK_PLAY_STORE_URL,
    label: 'UniKL Link on Google Play',
    isIntent: false,
  };
}

/**
 * Validates and extracts a safe HTTPS URL from scanned QR text, rejecting non-HTTPS schemes and plain text.
 */
export function extractSafeHttpsUrl(rawText: string): string | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && parsed.hostname.length > 0) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Formats a `YYYY-MM-DD` date string into `'10 Dec 2026 (Thu)'` without timezone drift.
 */
export function formatAttendanceDisplayDate(dateStr: string): string {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const trimmed = dateStr.trim();
  const utcMs = parseYmdUtcMs(trimmed);
  if (utcMs === null) return trimmed;
  const d = new Date(utcMs);
  const day = d.getUTCDate();
  const month = SHORT_MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  const weekday = SHORT_WEEKDAYS[d.getUTCDay()];
  return `${day} ${month} ${year} (${weekday})`;
}
