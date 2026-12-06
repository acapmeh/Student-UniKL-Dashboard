import type { CalendarEvent, ExamPaper, TaskItem } from './types';
import { parseTimeToMinutes } from './timeUtils.js';

const ICS_DOMAIN = 'student-unikl-dashboard.netlify.app';
const MYT_OFFSET_MINUTES = 8 * 60;

export type IcsCalendarItem =
  | { kind: 'event'; event: CalendarEvent }
  | { kind: 'task'; task: TaskItem }
  | { kind: 'exam'; exam: ExamPaper };

export interface BuildIcsFeedInput {
  events?: CalendarEvent[];
  tasks?: TaskItem[];
  exams?: ExamPaper[];
  calendarName?: string;
  nowIso?: string;
}

export interface CalendarSubscriptionUrls {
  httpsUrl: string;
  webcalUrl: string;
  googleSubscribeUrl: string;
}

interface NormalizedCalendarPayload {
  uid: string;
  summary: string;
  description: string;
  location: string;
  allDay: boolean;
  startStamp: string;
  endStamp: string;
  updatedAt?: string;
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function getUtf8ByteLength(str: string): number {
  let bytes = 0;
  for (const ch of str) {
    const code = ch.codePointAt(0) ?? 0;
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code <= 0xffff) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

/**
 * Folds an RFC 5545 content line at 75 octets using CRLF + single SPACE continuation.
 */
export function foldIcsLine(line: string): string {
  if (getUtf8ByteLength(line) <= 75) {
    return line;
  }

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  let maxBytes = 75;

  for (const ch of line) {
    const chBytes = getUtf8ByteLength(ch);
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      maxBytes = 75;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks.join('\r\n');
}

function parseDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatDateYMD(year: number, month: number, day: number): string {
  return `${year}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

function nextDateYMD(dateStr: string): string | null {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  return formatDateYMD(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate()
  );
}

function formatUtcStampFromMs(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const h = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const sec = String(d.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${day}T${h}${min}${sec}Z`;
}

/**
 * Converts a local Malaysia (UTC+08:00) YYYY-MM-DD + minute-of-day into a UTC timestamp in ms.
 */
function mytToUtcMs(dateStr: string, minutesFromMidnight: number): number | null {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  const utcMidnightMs = Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0);
  return utcMidnightMs + (minutesFromMidnight - MYT_OFFSET_MINUTES) * 60 * 1000;
}

function resolveDtStamp(iso?: string): string {
  if (iso) {
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) {
      return formatUtcStampFromMs(parsed);
    }
  }
  return formatUtcStampFromMs(Date.now());
}

function sanitizeUidToken(id: string): string {
  return String(id || 'item').replace(/[^a-zA-Z0-9._-]/g, '-');
}

function buildValarmLines(allDay: boolean, summary: string): string[] {
  const desc = escapeIcsText(`Reminder: ${summary}`);
  if (allDay) {
    return [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${desc}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${desc}`,
      'TRIGGER:PT8H',
      'END:VALARM',
    ];
  }

  return [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${desc}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${desc}`,
    'TRIGGER:-PT1H',
    'END:VALARM',
  ];
}

function serializePayloadToVEventLines(
  payload: NormalizedCalendarPayload,
  nowIso?: string
): string[] {
  const dtstamp = resolveDtStamp(payload.updatedAt || nowIso);
  const lines: string[] = [
    'BEGIN:VEVENT',
    `UID:${payload.uid}`,
    `DTSTAMP:${dtstamp}`,
  ];

  if (payload.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${payload.startStamp}`);
    lines.push(`DTEND;VALUE=DATE:${payload.endStamp}`);
  } else {
    lines.push(`DTSTART:${payload.startStamp}`);
    lines.push(`DTEND:${payload.endStamp}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(payload.summary)}`);

  if (payload.location) {
    lines.push(`LOCATION:${escapeIcsText(payload.location)}`);
  }
  if (payload.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(payload.description)}`);
  }

  lines.push(...buildValarmLines(payload.allDay, payload.summary));
  lines.push('END:VEVENT');

  return lines.map(foldIcsLine);
}

function normalizeCalendarEvent(event: CalendarEvent): NormalizedCalendarPayload | null {
  const parts = parseDateParts(event.date);
  if (!parts) return null;

  const startMin = parseTimeToMinutes(event.startTime);
  const endMin = parseTimeToMinutes(event.endTime);
  const isTimed = !event.allDay && startMin !== null;

  let allDay = true;
  let startStamp = formatDateYMD(parts.year, parts.month, parts.day);
  let endStamp = nextDateYMD(event.date) || startStamp;

  if (isTimed && startMin !== null) {
    const effectiveEndMin =
      endMin !== null && endMin > startMin ? endMin : Math.min(23 * 60 + 59, startMin + 60);
    const startUtcMs = mytToUtcMs(event.date, startMin);
    const endUtcMs = mytToUtcMs(event.date, effectiveEndMin);
    if (startUtcMs !== null && endUtcMs !== null) {
      allDay = false;
      startStamp = formatUtcStampFromMs(startUtcMs);
      endStamp = formatUtcStampFromMs(endUtcMs);
    }
  }

  const descParts: string[] = [event.type];
  if (event.notes?.trim()) {
    descParts.push(event.notes.trim());
  }

  return {
    uid: `unikl-event-${sanitizeUidToken(event.id)}@${ICS_DOMAIN}`,
    summary: event.title.trim() || 'Campus Event',
    description: descParts.join('\n'),
    location: event.location?.trim() || '',
    allDay,
    startStamp,
    endStamp,
    updatedAt: event.updatedAt,
  };
}

function normalizeTaskItem(task: TaskItem): NormalizedCalendarPayload | null {
  const parts = parseDateParts(task.dueDate);
  if (!parts) return null;

  const dueMin = parseTimeToMinutes(task.dueTime);
  let allDay = true;
  let startStamp = formatDateYMD(parts.year, parts.month, parts.day);
  let endStamp = nextDateYMD(task.dueDate) || startStamp;

  if (dueMin !== null) {
    const startMin = Math.max(0, dueMin - 60);
    const startUtcMs = mytToUtcMs(task.dueDate, startMin);
    const endUtcMs = mytToUtcMs(task.dueDate, dueMin);
    if (startUtcMs !== null && endUtcMs !== null) {
      allDay = false;
      startStamp = formatUtcStampFromMs(startUtcMs);
      endStamp = formatUtcStampFromMs(endUtcMs);
    }
  }

  const summary = task.courseCode?.trim()
    ? `[${task.type}] ${task.courseCode.trim()} · ${task.title.trim()}`
    : `[${task.type}] ${task.title.trim()}`;

  const descParts: string[] = [];
  if (task.courseName?.trim()) descParts.push(task.courseName.trim());
  if (typeof task.weightage === 'number') descParts.push(`Weightage: ${task.weightage}%`);
  if (task.submissionLink?.trim()) descParts.push(`Submission: ${task.submissionLink.trim()}`);
  if (task.notes?.trim()) descParts.push(task.notes.trim());

  return {
    uid: `unikl-task-${sanitizeUidToken(task.id)}@${ICS_DOMAIN}`,
    summary,
    description: descParts.join('\n'),
    location: '',
    allDay,
    startStamp,
    endStamp,
    updatedAt: task.updatedAt,
  };
}

function normalizeExamPaper(exam: ExamPaper): NormalizedCalendarPayload | null {
  const parts = parseDateParts(exam.examDate);
  if (!parts) return null;

  const startMin = parseTimeToMinutes(exam.startTime);
  const endMin = parseTimeToMinutes(exam.endTime);

  let allDay = true;
  let startStamp = formatDateYMD(parts.year, parts.month, parts.day);
  let endStamp = nextDateYMD(exam.examDate) || startStamp;

  if (startMin !== null) {
    const effectiveEndMin =
      endMin !== null && endMin > startMin ? endMin : Math.min(23 * 60 + 59, startMin + 120);
    const startUtcMs = mytToUtcMs(exam.examDate, startMin);
    const endUtcMs = mytToUtcMs(exam.examDate, effectiveEndMin);
    if (startUtcMs !== null && endUtcMs !== null) {
      allDay = false;
      startStamp = formatUtcStampFromMs(startUtcMs);
      endStamp = formatUtcStampFromMs(endUtcMs);
    }
  }

  const venue = exam.venue?.trim() || '';
  const seat = exam.seatNumber?.trim() || '';
  const location = venue ? (seat ? `${venue} (Seat ${seat})` : venue) : seat ? `Seat ${seat}` : '';

  return {
    uid: `unikl-exam-${sanitizeUidToken(exam.id)}@${ICS_DOMAIN}`,
    summary: `[Exam] ${exam.courseCode.trim()} · ${exam.courseName.trim()}`,
    description: location ? `Exam Venue: ${location}` : 'University Examination',
    location,
    allDay,
    startStamp,
    endStamp,
    updatedAt: exam.updatedAt,
  };
}

function normalizeIcsItem(item: IcsCalendarItem): NormalizedCalendarPayload | null {
  if (item.kind === 'event') return normalizeCalendarEvent(item.event);
  if (item.kind === 'task') return normalizeTaskItem(item.task);
  return normalizeExamPaper(item.exam);
}

export function buildVEventFromCalendarEvent(
  event: CalendarEvent,
  nowIso?: string
): string[] {
  const normalized = normalizeCalendarEvent(event);
  return normalized ? serializePayloadToVEventLines(normalized, nowIso) : [];
}

export function buildVEventFromTask(task: TaskItem, nowIso?: string): string[] {
  const normalized = normalizeTaskItem(task);
  return normalized ? serializePayloadToVEventLines(normalized, nowIso) : [];
}

export function buildVEventFromExam(exam: ExamPaper, nowIso?: string): string[] {
  const normalized = normalizeExamPaper(exam);
  return normalized ? serializePayloadToVEventLines(normalized, nowIso) : [];
}

function wrapVCalendar(eventLines: string[], calendarName = 'UniKL Hub'): string {
  const headerLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniKL Student Dashboard//UniKL Hub//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Kuala_Lumpur',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ].map(foldIcsLine);

  const allLines = [...headerLines, ...eventLines, 'END:VCALENDAR'];
  return `${allLines.join('\r\n')}\r\n`;
}

export function buildIcsFeed({
  events = [],
  tasks = [],
  exams = [],
  calendarName = 'UniKL Hub',
  nowIso,
}: BuildIcsFeedInput): string {
  const eventLines: string[] = [];

  for (const ev of events) {
    eventLines.push(...buildVEventFromCalendarEvent(ev, nowIso));
  }
  for (const task of tasks) {
    if (task.status === 'Submitted') continue;
    eventLines.push(...buildVEventFromTask(task, nowIso));
  }
  for (const exam of exams) {
    eventLines.push(...buildVEventFromExam(exam, nowIso));
  }

  return wrapVCalendar(eventLines, calendarName);
}

export function buildSingleItemIcs(
  item: IcsCalendarItem,
  nowIso?: string,
  calendarName = 'UniKL Hub'
): string {
  const normalized = normalizeIcsItem(item);
  const lines = normalized ? serializePayloadToVEventLines(normalized, nowIso) : [];
  return wrapVCalendar(lines, calendarName);
}

export function buildGoogleCalendarUrl(item: IcsCalendarItem): string {
  const normalized = normalizeIcsItem(item);
  const params = new URLSearchParams({ action: 'TEMPLATE' });

  if (!normalized) {
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  params.set('text', normalized.summary);
  params.set('dates', `${normalized.startStamp}/${normalized.endStamp}`);
  params.set('ctz', 'Asia/Kuala_Lumpur');
  if (normalized.location) {
    params.set('location', normalized.location);
  }
  if (normalized.description) {
    params.set('details', normalized.description);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildCalendarSubscriptionUrls(
  supabaseUrl: string,
  token: string
): CalendarSubscriptionUrls {
  const base = (supabaseUrl || '').replace(/\/+$/, '');
  const safeToken = encodeURIComponent((token || '').trim());
  const httpsUrl = `${base}/functions/v1/calendar-feed?token=${safeToken}`;
  const webcalUrl = httpsUrl.replace(/^https?:\/\//i, 'webcal://');
  const googleSubscribeUrl = `https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(webcalUrl)}`;

  return {
    httpsUrl,
    webcalUrl,
    googleSubscribeUrl,
  };
}
