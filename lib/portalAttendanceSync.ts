import type {
  AttendanceRecord,
  AttendanceStatus,
  ClassEntry,
  PortalAttendanceSyncMeta,
  PortalSubjectMeta,
} from './types';
import {
  buildAttendanceRecordId,
  matchQrToTimetable,
  normalizeCourseCode,
} from './attendanceHelper.js';
import { parseTimeToMinutes } from './timeUtils.js';

export const PORTAL_ATTENDANCE_URL =
  'https://online1.unikl.edu.my/studAttendance.htm';
export const PORTAL_SYNC_HASH_PREFIX = '#portal-sync=';
export const PORTAL_SYNC_CODE_PREFIX = 'UNIKL-ATT-V1:';
export const PENDING_OFFICIAL_SCAN_KEY = 'unikl_pending_official_scan';

export type PortalSessionCode = 'A' | 'B' | 'L' | 'M';

export interface PortalImportedSession {
  sessionDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  statusCode: PortalSessionCode;
  classType?: string;
}

export interface PortalImportedSubject {
  code: string;
  name: string;
  lecturer: string;
  group?: string;
  totalAbsent: number;
  totalSession: number;
  portalAbsentPercent: number;
  sessions: PortalImportedSession[];
  summaryOnly?: boolean;
}

export interface PortalSyncPayload {
  version: 1;
  semesterCode: string;
  semesterLabel: string;
  studentId?: string;
  syncedAt: string; // ISO
  subjects: PortalImportedSubject[];
}

export type PortalPasteResult =
  | {
      ok: true;
      payload: PortalSyncPayload;
      format: 'sync-code' | 'portal-detail' | 'portal-summary';
    }
  | { ok: false; error: string };

export interface MergePortalSyncResult {
  mergedRecords: AttendanceRecord[];
  portalMeta: PortalAttendanceSyncMeta;
  stats: {
    subjectCount: number;
    sessionCount: number;
    updatedCount: number;
    preservedLocalCount: number;
  };
}

const MAX_SUBJECTS = 30;
const MAX_SESSIONS_PER_SUBJECT = 120;
const MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/**
 * Maps ECITIE selStatus option code ('A'|'B'|'L'|'M') to UniKL Hub AttendanceStatus.
 */
export function mapPortalStatusCode(code: PortalSessionCode): {
  status: AttendanceStatus;
  defaultRemark?: string;
} {
  switch (code) {
    case 'A':
      return { status: 'Present' };
    case 'B':
      return { status: 'Absent' };
    case 'L':
      return {
        status: 'Medical Leave',
        defaultRemark: 'On Leave (UniKL Portal)',
      };
    case 'M':
      return { status: 'Medical Leave' };
  }
}

function formatValidYmd(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(
    day
  ).padStart(2, '0')}`;
}

/**
 * Converts ECITIE portal date formats (`DD/MM/YYYY`, `DD-Mon-YY`, or `YYYY-MM-DD`) to `YYYY-MM-DD`.
 */
export function parsePortalDateDmyToYmd(input: string): string | null {
  if (!input || typeof input !== 'string') return null;
  const s = input.trim();

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) {
    return formatValidYmd(
      parseInt(iso[1], 10),
      parseInt(iso[2], 10),
      parseInt(iso[3], 10)
    );
  }

  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (dmy) {
    return formatValidYmd(
      parseInt(dmy[3], 10),
      parseInt(dmy[2], 10),
      parseInt(dmy[1], 10)
    );
  }

  const mon = /^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/.exec(s);
  if (mon) {
    const m = MONTH_MAP[mon[2].toLowerCase()];
    if (!m) return null;
    const rawYear = parseInt(mon[3], 10);
    const fullYear = mon[3].length === 2 ? 2000 + rawYear : rawYear;
    return formatValidYmd(fullYear, m, parseInt(mon[1], 10));
  }

  return null;
}

/**
 * Converts `09:00 am`, `04:00 pm`, or `16:00` to normalized `HH:MM` 24-hour time.
 */
export function parsePortalTimeTo24h(timeStr: string): string | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const s = timeStr.trim();

  const ampm = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(s);
  if (ampm) {
    let h = parseInt(ampm[1], 10);
    const m = parseInt(ampm[2], 10);
    const mer = ampm[3].toLowerCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (mer === 'am') {
      if (h === 12) h = 0;
    } else if (h !== 12) {
      h += 12;
    }
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  const h24 = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (h24) {
    const h = parseInt(h24[1], 10);
    const m = parseInt(h24[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  return null;
}

function encodeUtf8Base64Url(text: string): string {
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  return Buffer.from(text, 'utf8').toString('base64url');
}

function decodeUtf8Base64Url(token: string): string | null {
  try {
    const clean = token.trim();
    if (!clean || !/^[A-Za-z0-9\-_]+={0,2}$/.test(clean)) return null;
    const base64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);

    if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }

    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

type WireSession = [string, string, string, PortalSessionCode, string?];
type WireSubject = [
  string, // code
  string, // name
  string, // lecturer
  string, // group
  number, // totalAbsent
  number, // totalSession
  number, // portalAbsentPercent
  number, // summaryOnly (0 | 1)
  WireSession[]
];
interface WirePayload {
  v: 1;
  sc: string;
  sl: string;
  sid?: string;
  at: string;
  sub: WireSubject[];
}

function isPortalSessionCode(val: unknown): val is PortalSessionCode {
  return val === 'A' || val === 'B' || val === 'L' || val === 'M';
}

function isValidHhMm(val: unknown): val is string {
  return (
    typeof val === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(val.trim())
  );
}

/**
 * Encodes a PortalSyncPayload into a compact UTF-8 Base64URL token for URL hashes and sync codes.
 */
export function encodePortalSyncPayload(payload: PortalSyncPayload): string {
  const wire: WirePayload = {
    v: 1,
    sc: payload.semesterCode || '',
    sl: payload.semesterLabel || payload.semesterCode || 'Current Semester',
    ...(payload.studentId ? { sid: payload.studentId } : {}),
    at: payload.syncedAt || new Date().toISOString(),
    sub: payload.subjects.slice(0, MAX_SUBJECTS).map((s) => [
      s.code,
      s.name,
      s.lecturer || '',
      s.group || '',
      Number.isFinite(s.totalAbsent) ? Math.max(0, Math.round(s.totalAbsent)) : 0,
      Number.isFinite(s.totalSession) ? Math.max(0, Math.round(s.totalSession)) : 0,
      Number.isFinite(s.portalAbsentPercent)
        ? Math.max(0, Math.round(s.portalAbsentPercent * 100) / 100)
        : 0,
      s.summaryOnly ? 1 : 0,
      (s.sessions || [])
        .slice(0, MAX_SESSIONS_PER_SUBJECT)
        .map((sess): WireSession =>
          sess.classType
            ? [
                sess.sessionDate,
                sess.startTime,
                sess.endTime,
                sess.statusCode,
                sess.classType,
              ]
            : [sess.sessionDate, sess.startTime, sess.endTime, sess.statusCode]
        ),
    ]),
  };
  return encodeUtf8Base64Url(JSON.stringify(wire));
}

/**
 * Extracts the raw token from a URL hash (`#portal-sync=...`).
 */
export function extractPortalSyncTokenFromHash(hash: string): string | null {
  if (!hash || typeof hash !== 'string') return null;
  const idx = hash.indexOf(PORTAL_SYNC_HASH_PREFIX);
  if (idx === -1) return null;
  const after = hash.slice(idx + PORTAL_SYNC_HASH_PREFIX.length);
  const token = after.split('&')[0]?.trim() || '';
  return token.length > 0 ? token : null;
}

/**
 * Decodes a Base64URL token, `#portal-sync=...` URL/hash, or `UNIKL-ATT-V1:...` string.
 */
export function decodePortalSyncPayload(
  tokenOrCode: string
): PortalSyncPayload | null {
  if (!tokenOrCode || typeof tokenOrCode !== 'string') return null;
  let token = tokenOrCode.trim();
  const hashIdx = token.indexOf(PORTAL_SYNC_HASH_PREFIX);
  if (hashIdx !== -1) {
    token = token.slice(hashIdx + PORTAL_SYNC_HASH_PREFIX.length).split(/[&\s]/)[0] || '';
  } else if (token.startsWith(PORTAL_SYNC_CODE_PREFIX)) {
    token = token.slice(PORTAL_SYNC_CODE_PREFIX.length).trim();
  }

  const jsonStr = decodeUtf8Base64Url(token);
  if (!jsonStr) return null;

  try {
    const raw = JSON.parse(jsonStr) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.sub)) {
      return null;
    }
    if (raw.sub.length === 0 || raw.sub.length > MAX_SUBJECTS) {
      return null;
    }

    const subjects: PortalImportedSubject[] = [];
    for (const item of raw.sub) {
      if (!Array.isArray(item) || item.length < 9) return null;
      const [
        code,
        name,
        lecturer,
        group,
        totalAbsent,
        totalSession,
        portalAbsentPercent,
        summaryFlag,
        rawSessions,
      ] = item;

      if (
        typeof code !== 'string' ||
        !code.trim() ||
        typeof name !== 'string' ||
        !Array.isArray(rawSessions) ||
        rawSessions.length > MAX_SESSIONS_PER_SUBJECT
      ) {
        return null;
      }

      const sessions: PortalImportedSession[] = [];
      for (const s of rawSessions) {
        if (!Array.isArray(s) || s.length < 4) return null;
        const [rawDate, rawStart, rawEnd, statusCode, classType] = s;
        const ymd = parsePortalDateDmyToYmd(String(rawDate));
        if (
          !ymd ||
          !isValidHhMm(rawStart) ||
          !isValidHhMm(rawEnd) ||
          !isPortalSessionCode(statusCode)
        ) {
          return null;
        }
        sessions.push({
          sessionDate: ymd,
          startTime: rawStart.trim(),
          endTime: rawEnd.trim(),
          statusCode,
          ...(typeof classType === 'string' && classType.trim()
            ? { classType: classType.trim() }
            : {}),
        });
      }

      subjects.push({
        code: code.trim(),
        name: (name || code).trim(),
        lecturer: typeof lecturer === 'string' ? lecturer.trim() : '',
        group: typeof group === 'string' && group.trim() ? group.trim() : undefined,
        totalAbsent: Math.max(0, Number(totalAbsent) || 0),
        totalSession: Math.max(0, Number(totalSession) || 0),
        portalAbsentPercent: Math.max(
          0,
          Math.min(100, Number(portalAbsentPercent) || 0)
        ),
        summaryOnly: Boolean(summaryFlag),
        sessions,
      });
    }

    return {
      version: 1,
      semesterCode: typeof raw.sc === 'string' ? raw.sc : '',
      semesterLabel:
        typeof raw.sl === 'string' && raw.sl.trim()
          ? raw.sl.trim()
          : typeof raw.sc === 'string' && raw.sc.trim()
            ? raw.sc.trim()
            : 'Current Semester',
      ...(typeof raw.sid === 'string' && raw.sid.trim()
        ? { studentId: raw.sid.trim() }
        : {}),
      syncedAt:
        typeof raw.at === 'string' && raw.at.trim()
          ? raw.at.trim()
          : new Date().toISOString(),
      subjects,
    };
  } catch {
    return null;
  }
}

function statusWordToPortalCode(word: string): PortalSessionCode | null {
  const norm = word.trim().toLowerCase();
  if (norm === 'present') return 'A';
  if (norm === 'absent') return 'B';
  if (norm === 'on leave') return 'L';
  if (norm === 'medical leave') return 'M';
  return null;
}

/**
 * Auto-detects and parses `UNIKL-ATT-V1:` sync codes, `#portal-sync=` URLs,
 * ECITIE Subject Detail pages, or ECITIE My Attendance Summary tables.
 */
export function parsePastedPortalAttendance(
  rawText: string,
  nowIso = new Date().toISOString()
): PortalPasteResult {
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  if (!trimmed) {
    return {
      ok: false,
      error: 'Paste a UNIKL-ATT-V1 sync code or text copied from UniKL Portal.',
    };
  }

  // 1. Direct sync code or hash URL
  if (
    trimmed.includes(PORTAL_SYNC_CODE_PREFIX) ||
    trimmed.includes(PORTAL_SYNC_HASH_PREFIX)
  ) {
    const decoded = decodePortalSyncPayload(trimmed);
    if (decoded) {
      return { ok: true, payload: decoded, format: 'sync-code' };
    }
    return {
      ok: false,
      error: 'Sync code looks incomplete or corrupted. Try copying it again.',
    };
  }

  // Detect raw DOM innerText where disabled <select> dumped all option labels
  const hasDumpedSelectOptions =
    /Not yet updated/i.test(trimmed) &&
    /Present[\s\S]{0,60}Absent[\s\S]{0,60}On Leave[\s\S]{0,60}Medical Leave/i.test(
      trimmed
    );

  // 2. ECITIE Subject Detail Page (?action=statistic)
  const dateRowRegex =
    /(\d{1,2}\/\d{1,2}\/\d{4})\s+(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+)?(\d{1,2}:\d{2}\s*(?:am|pm)?)\s+(\d{1,2}:\d{2}\s*(?:am|pm)?)\s+(Present|Absent|On Leave|Medical Leave)/gi;

  if (dateRowRegex.test(trimmed) || hasDumpedSelectOptions) {
    if (hasDumpedSelectOptions) {
      return {
        ok: false,
        error:
          'Copied text from this page lacks selected dropdown statuses (<select> dumps all options). Please use the 1-Click Bookmarklet for full session sync, or copy the tab-separated My Attendance Summary table.',
      };
    }

    const codeMatch = /(?:^|\n)\s*Code\s*:\s*([A-Z]{2,6}\s*\d{4,5})/i.exec(trimmed);
    const nameMatch = /(?:^|\n)\s*Name\s*:\s*([^\n]+)/i.exec(trimmed);
    const lectMatch = /(?:^|\n)\s*Lecturer\s*:\s*([^\n]+)/i.exec(trimmed);
    const groupMatch = /(?:^|\n)\s*Group\s*:\s*([^\n]+)/i.exec(trimmed);
    const semMatch = /(?:^|\n)\s*Semester\s*:\s*([^\n]+)/i.exec(trimmed);
    const totalAbsentMatch = /(?:^|\n)\s*Total Absent\s*:\s*(\d+)/i.exec(trimmed);
    const totalSessionMatch = /(?:^|\n)\s*Total Session\s*:\s*(\d+)/i.exec(trimmed);
    const absentPctMatch = /(?:^|\n)\s*%\s*Absent\s*:\s*([\d.]+)/i.exec(trimmed);

    const sessions: PortalImportedSession[] = [];
    dateRowRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = dateRowRegex.exec(trimmed)) !== null) {
      const ymd = parsePortalDateDmyToYmd(m[1]);
      const st = parsePortalTimeTo24h(m[2]);
      const et = parsePortalTimeTo24h(m[3]);
      const sc = statusWordToPortalCode(m[4]);
      if (ymd && st && et && sc) {
        sessions.push({
          sessionDate: ymd,
          startTime: st,
          endTime: et,
          statusCode: sc,
          classType: 'Lecture',
        });
      }
    }

    if (sessions.length > 0 && codeMatch?.[1]) {
      const code = codeMatch[1].replace(/\s+/g, ' ').trim();
      const computedAbsent = sessions.filter((s) => s.statusCode === 'B').length;
      const totalAbsent = totalAbsentMatch
        ? parseInt(totalAbsentMatch[1], 10)
        : computedAbsent;
      const totalSession = totalSessionMatch
        ? parseInt(totalSessionMatch[1], 10)
        : sessions.length;
      const portalAbsentPercent = absentPctMatch
        ? parseFloat(absentPctMatch[1])
        : totalSession > 0
          ? Math.round((totalAbsent / totalSession) * 10000) / 100
          : 0;

      const semesterCode = semMatch?.[1]?.trim() || '';
      return {
        ok: true,
        format: 'portal-detail',
        payload: {
          version: 1,
          semesterCode,
          semesterLabel: semesterCode || 'UniKL Portal',
          syncedAt: nowIso,
          subjects: [
            {
              code,
              name: nameMatch?.[1]?.trim() || code,
              lecturer: lectMatch?.[1]?.trim() || '',
              group: groupMatch?.[1]?.trim() || undefined,
              totalAbsent,
              totalSession,
              portalAbsentPercent,
              sessions,
            },
          ],
        },
      };
    }
  }

  // 3. ECITIE Summary Table (# Code Name % Absent)
  const flattened = trimmed
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const summarySubjects: PortalImportedSubject[] = [];
  const linePattern =
    /^(\d{1,2})\s+([A-Z]{2,5}\s?\d{4,5})\s+(.+?)\s+(\d{1,3}(?:\.\d{1,2})?)%?$/i;

  for (const line of flattened) {
    const match = linePattern.exec(line);
    if (!match) continue;
    const code = match[2].toUpperCase().replace(/\s+/g, '');
    const name = match[3].trim();
    const absentPct = parseFloat(match[4]);
    if (!Number.isFinite(absentPct) || absentPct < 0 || absentPct > 100) continue;
    summarySubjects.push({
      code,
      name,
      lecturer: '',
      totalAbsent: 0,
      totalSession: 0,
      portalAbsentPercent: Math.round(absentPct * 100) / 100,
      summaryOnly: true,
      sessions: [],
    });
  }

  // Fallback for multi-line innerText summary copy where cells were split onto separate lines
  if (summarySubjects.length === 0) {
    const joined = flattened.join(' ');
    const blockRegex =
      /(?:^|\s)(\d{1,2})\s+([A-Z]{2,5}\s?\d{4,5})\s+(.+?)\s+(\d{1,3}(?:\.\d{1,2})?)(?=\s+\d{1,2}\s+[A-Z]{2,5}\s?\d{4,5}\b|\s*$)/gi;
    let bm: RegExpExecArray | null;
    while ((bm = blockRegex.exec(joined)) !== null) {
      const code = bm[2].toUpperCase().replace(/\s+/g, '');
      const name = bm[3].trim();
      const absentPct = parseFloat(bm[4]);
      if (!Number.isFinite(absentPct) || absentPct < 0 || absentPct > 100) continue;
      summarySubjects.push({
        code,
        name,
        lecturer: '',
        totalAbsent: 0,
        totalSession: 0,
        portalAbsentPercent: Math.round(absentPct * 100) / 100,
        summaryOnly: true,
        sessions: [],
      });
    }
  }

  if (summarySubjects.length > 0) {
    return {
      ok: true,
      format: 'portal-summary',
      payload: {
        version: 1,
        semesterCode: '',
        semesterLabel: 'UniKL Portal Summary',
        syncedAt: nowIso,
        subjects: summarySubjects,
      },
    };
  }

  return {
    ok: false,
    error:
      'Could not recognize UniKL Portal attendance rows in pasted text. Use the 1-Click Bookmarklet or copy the full table including subject codes and percentages.',
  };
}

function findMatchingClassId(
  normalizedCode: string,
  sessionDate: string,
  startTime: string,
  classes: ClassEntry[]
): { classId: string; room?: string; classType?: string; lecturer?: string } {
  const candidates = classes.filter(
    (c) => normalizeCourseCode(c.code) === normalizedCode
  );
  if (candidates.length === 0) {
    return {
      classId: `portal-${normalizedCode}-${startTime.replace(':', '')}`,
    };
  }

  const parts = sessionDate.split('-').map((n) => parseInt(n, 10));
  const d =
    parts.length === 3
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
      : null;
  const jsDay = d ? d.getUTCDay() : 0;
  const mondayBased = jsDay === 0 ? 6 : jsDay - 1;
  const targetMin = parseTimeToMinutes(startTime) ?? 0;

  let best = candidates[0];
  let bestScore = Infinity;
  for (const c of candidates) {
    const dayPenalty = c.day === mondayBased ? 0 : 10_000;
    const cStart = parseTimeToMinutes(c.startTime) ?? 0;
    const score = dayPenalty + Math.abs(cStart - targetMin);
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return {
    classId: best.id,
    room: best.room,
    classType: best.classType,
    lecturer: best.lecturer,
  };
}

/**
 * Merges synced UniKL Portal subjects & sessions into existing AttendanceRecords using Smart Merge:
 * - Official Portal wins on synced dates while preserving existing user remarks.
 * - Preserves post-sync local QR/manual scans (`sessionDate > latestSessionDate`).
 * - Idempotent across repeated syncs and preserves subjects not included in partial imports.
 */
export function mergePortalSyncWithRecords(
  existingRecords: AttendanceRecord[],
  classes: ClassEntry[],
  payload: PortalSyncPayload,
  existingMeta?: PortalAttendanceSyncMeta | null
): MergePortalSyncResult {
  const nowIso = payload.syncedAt || new Date().toISOString();
  const nextSubjectsMeta: Record<string, PortalSubjectMeta> =
    existingMeta &&
    (!existingMeta.semesterCode ||
      !payload.semesterCode ||
      existingMeta.semesterCode === payload.semesterCode)
      ? { ...existingMeta.subjects }
      : {};

  const syncedDetailedCodes = new Set<string>();
  const portalLatestByCode = new Map<string, string>();
  const newPortalRecords: AttendanceRecord[] = [];

  for (const subj of payload.subjects) {
    const normCode = normalizeCourseCode(subj.code);
    if (!normCode) continue;

    if (!subj.summaryOnly && subj.sessions.length > 0) {
      syncedDetailedCodes.add(normCode);

      let latestDate = '';
      let attendedCount = 0;
      const seenSlots = new Set<string>();

      for (const sess of subj.sessions) {
        const slotKey = `${sess.sessionDate}__${sess.startTime}`;
        if (seenSlots.has(slotKey)) continue;
        seenSlots.add(slotKey);

        if (sess.sessionDate > latestDate) latestDate = sess.sessionDate;
        const mapped = mapPortalStatusCode(sess.statusCode);
        if (
          mapped.status === 'Present' ||
          mapped.status === 'Late' ||
          mapped.status === 'Medical Leave'
        ) {
          attendedCount++;
        }

        const matchedClass = findMatchingClassId(
          normCode,
          sess.sessionDate,
          sess.startTime,
          classes
        );
        const recId = buildAttendanceRecordId(matchedClass.classId, sess.sessionDate);

        // Preserve any prior user-written remark on matching id or (course, date, startTime)
        const prevMatch = existingRecords.find(
          (r) =>
            r.id === recId ||
            (normalizeCourseCode(r.courseCode) === normCode &&
              r.sessionDate === sess.sessionDate &&
              r.startTime === sess.startTime)
        );

        newPortalRecords.push({
          id: recId,
          classId: matchedClass.classId,
          courseCode: subj.code.trim(),
          subject: subj.name.trim(),
          lecturer: subj.lecturer.trim() || matchedClass.lecturer || '',
          classType: sess.classType || matchedClass.classType || 'Lecture',
          room: matchedClass.room || '',
          sessionDate: sess.sessionDate,
          startTime: sess.startTime,
          endTime: sess.endTime,
          status: mapped.status,
          source: 'portal',
          remark: prevMatch?.remark || mapped.defaultRemark,
          qrFingerprint: prevMatch?.qrFingerprint,
          scannedAt: prevMatch?.scannedAt,
          scanLat: prevMatch?.scanLat,
          scanLng: prevMatch?.scanLng,
          scanAccuracyM: prevMatch?.scanAccuracyM,
          scanLocationStatus: prevMatch?.scanLocationStatus,
          scanLocationLabel: prevMatch?.scanLocationLabel,
          scanCampusName: prevMatch?.scanCampusName,
          scanDistanceM: prevMatch?.scanDistanceM,
          scanLocationAt: prevMatch?.scanLocationAt,
          updatedAt: nowIso,
        });
      }

      portalLatestByCode.set(normCode, latestDate);
      nextSubjectsMeta[normCode] = {
        code: subj.code.trim(),
        normalizedCode: normCode,
        name: subj.name.trim(),
        lecturer: subj.lecturer.trim(),
        group: subj.group,
        totalAbsent: subj.totalAbsent,
        totalSession: subj.totalSession,
        portalAbsentPercent: subj.portalAbsentPercent,
        recordedSessions: newPortalRecords.filter(
          (r) => normalizeCourseCode(r.courseCode) === normCode
        ).length,
        attendedSessions: attendedCount,
        latestSessionDate: latestDate || undefined,
        summaryOnly: false,
      };
    } else {
      // Summary-only entry (keep any existing detailed meta unless previously unsynced)
      const prevMeta = nextSubjectsMeta[normCode];
      nextSubjectsMeta[normCode] = {
        code: subj.code.trim(),
        normalizedCode: normCode,
        name: subj.name.trim(),
        lecturer: subj.lecturer.trim() || prevMeta?.lecturer || '',
        group: subj.group || prevMeta?.group,
        totalAbsent: subj.totalAbsent || prevMeta?.totalAbsent || 0,
        totalSession: subj.totalSession || prevMeta?.totalSession || 0,
        portalAbsentPercent: subj.portalAbsentPercent,
        recordedSessions: prevMeta?.recordedSessions ?? 0,
        attendedSessions: prevMeta?.attendedSessions ?? 0,
        latestSessionDate: prevMeta?.latestSessionDate,
        summaryOnly: prevMeta && !prevMeta.summaryOnly ? false : true,
      };
    }
  }

  const portalRecordIds = new Set(newPortalRecords.map((r) => r.id));
  const portalSlotKeys = new Set(
    newPortalRecords.map(
      (r) => `${normalizeCourseCode(r.courseCode)}__${r.sessionDate}__${r.startTime}`
    )
  );

  let preservedLocalCount = 0;
  const keptExisting: AttendanceRecord[] = [];
  for (const existing of existingRecords) {
    const norm = normalizeCourseCode(existing.courseCode);
    const slotKey = `${norm}__${existing.sessionDate}__${existing.startTime}`;
    if (portalRecordIds.has(existing.id) || portalSlotKeys.has(slotKey)) {
      continue;
    }

    if (syncedDetailedCodes.has(norm)) {
      // Drop superseded portal records for re-synced subjects; keep post-sync local QR/manual scans
      const latestSynced = portalLatestByCode.get(norm) || '';
      if (existing.source !== 'portal' && existing.sessionDate > latestSynced) {
        keptExisting.push(existing);
        preservedLocalCount++;
      }
      continue;
    }

    keptExisting.push(existing);
    preservedLocalCount++;
  }

  const mergedRecords = [...keptExisting, ...newPortalRecords].sort((a, b) => {
    const cmp = b.sessionDate.localeCompare(a.sessionDate);
    return cmp !== 0 ? cmp : a.courseCode.localeCompare(b.courseCode);
  });

  const portalMeta: PortalAttendanceSyncMeta = {
    version: 1,
    semesterCode: payload.semesterCode || existingMeta?.semesterCode || '',
    semesterLabel:
      payload.semesterLabel || existingMeta?.semesterLabel || 'UniKL Portal',
    studentId: payload.studentId || existingMeta?.studentId,
    syncedAt: nowIso,
    subjects: nextSubjectsMeta,
  };

  return {
    mergedRecords,
    portalMeta,
    stats: {
      subjectCount: payload.subjects.length,
      sessionCount: newPortalRecords.length,
      updatedCount: newPortalRecords.length,
      preservedLocalCount,
    },
  };
}

/**
 * Finds the best candidate class for Smart 1-Scan Return confirmation after scanning in UniKL Link.
 */
export function findBestReturnScanClass(
  classes: ClassEntry[],
  now = new Date()
): { entry: ClassEntry | null; reason: string; candidates: ClassEntry[] } {
  if (!classes || classes.length === 0) {
    return { entry: null, reason: 'no-classes', candidates: [] };
  }

  const res = matchQrToTimetable(
    {
      kind: 'opaque-token',
      rawText: 'OFFICIAL_UNIKL_LINK_SCAN',
      fingerprint: 'official-scan',
    },
    classes,
    now
  );
  if (res.matched && res.entry) {
    return {
      entry: res.entry,
      reason: res.matchReason,
      candidates: res.candidates,
    };
  }

  return {
    entry: classes[0],
    reason: 'timetable-fallback',
    candidates: classes,
  };
}

/**
 * Generates a self-contained browser bookmarklet that extracts all subjects and session rows
 * directly inside the user's logged-in UniKL Student Portal session (`online1.unikl.edu.my`)
 * and opens UniKL Hub `/attendance/#portal-sync=...` with zero passwords stored.
 */
export function buildPortalSyncBookmarklet(hubOrigin: string): string {
  const cleanOrigin = hubOrigin.replace(/\/+$/, '');
  const targetPrefix = `${cleanOrigin}/attendance/#portal-sync=`;

  const scriptBody = `(async()=>{if(!location.hostname.includes('unikl.edu.my')){alert('Open UniKL Portal first');return;}const B=location.origin+'/studAttendance.htm',D=document,box=D.createElement('div');box.style.cssText='position:fixed;top:12px;right:12px;z-index:999999;background:#0f172a;color:#fff;border:2px solid #f59e0b;border-radius:12px;padding:12px;font:600 13px system-ui,sans-serif;max-width:300px';box.textContent='UniKL Hub: Syncing...';D.body.appendChild(box);const P=new DOMParser(),ft=async u=>P.parseFromString(await(await fetch(u,{credentials:'include'})).text(),'text/html'),pt=s=>{let m=/^(\\d{1,2}):(\\d{2})\\s*(am|pm)?$/i.exec((s||'').trim());if(!m)return'09:00';let h=+m[1],ap=(m[3]||'').toLowerCase();if(ap==='am'&&h===12)h=0;if(ap==='pm'&&h!==12)h+=12;return String(h).padStart(2,'0')+':'+m[2]},pd=s=>{let m=/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/.exec((s||'').trim());return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):null};try{let g=D.querySelector('#row a[href*="action=subjDetl"]')?D:await ft(B),L=[...g.querySelectorAll('#row a[href*="action=subjDetl"]')];if(!L.length){box.innerHTML='Open My Attendance & pick Semester. <a href="'+B+'" style="color:#fbbf24">Open</a>';return;}let S=g.querySelector('#selSemester'),sc=S?S.value||'':'',sl=S&&S.selectedOptions&&S.selectedOptions[0]?S.selectedOptions[0].textContent.trim():sc,sid='',sub=[],T=['Lecture','Tutorial','Lab','Workshop'];for(let i=0;i<L.length;i++){let a=L[i],u=new URL(a.getAttribute('href'),B),q=u.searchParams,cd=q.get('code')||'COURSE';if(!sid)sid=q.get('studId')||'';box.textContent='Syncing '+(i+1)+'/'+L.length+' '+cd;let d1=await ft(u.href),H=new Set(),K=[];for(let sa of d1.querySelectorAll('a[href*="action=statistic"]')){let su=new URL(sa.getAttribute('href'),B);if(!su.searchParams.get('group')||H.has(su.href))continue;H.add(su.href);let td=sa.closest('td'),ix=td&&td.parentElement?[...td.parentElement.children].indexOf(td):0;K.push({h:su.href,c:T[ix]||'Lecture'});}let ta=0,ts=0,ap=0,ss=[],V=new Set();for(let k of K){let d2=await ft(k.h),tx=(d2.body?d2.body.textContent:'').replace(/\\s+/g,' '),m1=/Total Absent\\s*:\\s*(\\d+)/i.exec(tx),m2=/Total Session\\s*:\\s*(\\d+)/i.exec(tx),m3=/%\\s*Absent\\s*:\\s*([\\d.]+)/i.exec(tx);if(m1)ta+=+m1[1];if(m2)ts+=+m2[1];if(m3&&K.length===1)ap=+m3[1];for(let r of d2.querySelectorAll('#row tbody tr')){let c=r.querySelectorAll('td');if(c.length<5)continue;let y=pd(c[1].textContent),sl2=r.querySelector('select'),v=sl2?sl2.value:'';if(!y||!v||!'ABLM'.includes(v))continue;let st=pt(c[3].textContent),et=pt(c[4].textContent),sk=y+'_'+st;if(V.has(sk))continue;V.add(sk);ss.push([y,st,et,v,k.c]);}}if(K.length>1&&ts>0)ap=Math.round((ta/ts)*10000)/100;sub.push([cd,q.get('subjDesc')||a.textContent.trim()||cd,q.get('lectName')||'',q.get('group')||'',ta,ts,ap,0,ss]);}let p=JSON.stringify({v:1,sc:sc||'2026/2027-1',sl:sl||'Semester',sid,at:new Date().toISOString(),sub}),b64=btoa(unescape(encodeURIComponent(p))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,''),url=${JSON.stringify(targetPrefix)}+b64,w=window.open(url,'_blank');box.innerHTML='<b>Ready ('+sub.length+')</b><div style="margin-top:6px;display:flex;gap:6px"><a href="'+url+'" target="_blank" style="background:#f59e0b;color:#0f172a;padding:4px 8px;border-radius:6px;text-decoration:none">Open Hub</a><button id="uhc" style="background:#1e293b;color:#fff;border:1px solid #475569;padding:4px 8px;border-radius:6px">Copy Code</button><button id="uhx" style="background:none;color:#94a3b8;border:0">x</button></div>';box.querySelector('#uhc').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText('UNIKL-ATT-V1:'+b64);box.querySelector('#uhc').textContent='Copied!'};box.querySelector('#uhx').onclick=()=>box.remove();if(w)setTimeout(()=>{try{box.remove()}catch{}},8e3);}catch(e){box.textContent='Sync error: '+(e&&e.message?e.message:e);}})();`;

  return `javascript:${scriptBody}`;
}
