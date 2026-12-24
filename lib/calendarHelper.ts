import type { CalendarEvent, CalendarEventType, ExamPaper, TaskItem } from './types';
import { formatTime12h, formatTimeRange12h, parseTimeToMinutes } from './timeUtils.js';

export const CALENDAR_TYPE_COLORS: Record<CalendarEventType | 'Task' | 'Exam', string> = {
  Event: '#3B82F6',
  Programme: '#10B981',
  Test: '#F43F5E',
  Assignment: '#F59E0B',
  Other: '#8B5CF6',
  Task: '#F97316',
  Exam: '#EF4444',
};

export interface MonthGridCell {
  date: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
}

export interface AgendaItem {
  id: string;
  source: 'event' | 'task' | 'exam';
  title: string;
  subtitle: string;
  color: string;
  sortKey: string;
  readOnly: boolean;
  href?: string;
  event?: CalendarEvent;
  task?: TaskItem;
  exam?: ExamPaper;
}

export function formatLocalDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isValidYYYYMMDD(dateStr?: string): boolean {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return false;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  return (
    check.getFullYear() === year &&
    check.getMonth() === month - 1 &&
    check.getDate() === day
  );
}

function normalizeSortTime(time24?: string): string {
  const mins = parseTimeToMinutes(time24);
  if (mins === null) return '99:99';
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Builds a 42-cell Sunday-first month calendar grid for the given year and 0-based monthIndex.
 */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  today: Date
): MonthGridCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const todayStr = formatLocalDateISO(today);
  const cells: MonthGridCell[] = [];

  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(year, monthIndex, 1 - startOffset + i);
    const dateStr = formatLocalDateISO(cellDate);
    cells.push({
      date: dateStr,
      day: cellDate.getDate(),
      inMonth: cellDate.getMonth() === monthIndex && cellDate.getFullYear() === year,
      isToday: dateStr === todayStr,
    });
  }

  return cells;
}

function parseYmdUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return Date.UTC(y, m - 1, d);
}

/**
 * Expands a single-day or multi-day event date range into inclusive YYYY-MM-DD strings
 * (capped safely at 366 days). Returns `[startDate]` if `endDate` is omitted or invalid.
 */
export function expandEventDateRange(startDate: string, endDate?: string): string[] {
  if (!isValidYYYYMMDD(startDate)) return [];
  if (!endDate || !isValidYYYYMMDD(endDate) || endDate <= startDate) {
    return [startDate];
  }

  const startMs = parseYmdUtcMs(startDate);
  const endMs = parseYmdUtcMs(endDate);
  const dayMs = 24 * 60 * 60 * 1000;
  const totalDays = Math.min(366, Math.round((endMs - startMs) / dayMs) + 1);
  const dates: string[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dt = new Date(startMs + i * dayMs);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const day = String(dt.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${day}`);
  }
  return dates;
}

/**
 * Returns `{ dayNumber, totalDays }` (1-indexed) if `date` falls inside a multi-day
 * event (`endDate > date`); otherwise returns `null`.
 */
export function getMultiDaySpanInfo(
  date: string,
  event: Pick<CalendarEvent, 'date' | 'endDate'>
): { dayNumber: number; totalDays: number } | null {
  if (!isValidYYYYMMDD(date) || !isValidYYYYMMDD(event.date)) return null;
  if (!event.endDate || !isValidYYYYMMDD(event.endDate) || event.endDate <= event.date) {
    return null;
  }
  if (date < event.date || date > event.endDate) return null;

  const dayMs = 24 * 60 * 60 * 1000;
  const startMs = parseYmdUtcMs(event.date);
  const endMs = parseYmdUtcMs(event.endDate);
  const currMs = parseYmdUtcMs(date);

  return {
    dayNumber: Math.round((currMs - startMs) / dayMs) + 1,
    totalDays: Math.round((endMs - startMs) / dayMs) + 1,
  };
}

/**
 * Formats an event's time label ("All day" or 12-hour range).
 */
export function formatEventTimeLabel(
  event: Pick<CalendarEvent, 'allDay' | 'startTime' | 'endTime'>
): string {
  if (event.allDay) return 'All day';
  const range = formatTimeRange12h(event.startTime, event.endTime);
  if (range) return range;
  return event.startTime ? formatTime12h(event.startTime) : '';
}

/**
 * Merges calendar events, pending tasks, and exams for a given YYYY-MM-DD date.
 * All-day items appear first, followed by timed items in ascending HH:MM order.
 */
export function getAgendaForDate(
  date: string,
  events: CalendarEvent[],
  tasks: TaskItem[],
  exams: ExamPaper[]
): AgendaItem[] {
  const items: AgendaItem[] = [];

  for (const event of events) {
    const effectiveEnd =
      event.endDate && isValidYYYYMMDD(event.endDate) && event.endDate >= event.date
        ? event.endDate
        : event.date;
    if (date < event.date || date > effectiveEnd) continue;

    const span = getMultiDaySpanInfo(date, event);
    const timeLabel = formatEventTimeLabel(event);
    const locationPart = event.location?.trim();
    const baseSubtitle = locationPart
      ? `${timeLabel} • ${locationPart}`
      : `${timeLabel} • ${event.type}`;
    const subtitle = span
      ? `Day ${span.dayNumber} of ${span.totalDays} • ${baseSubtitle}`
      : baseSubtitle;
    const sortKey = event.allDay
      ? `0-00:00-${event.title.toLowerCase()}`
      : `1-${normalizeSortTime(event.startTime)}-${event.title.toLowerCase()}`;

    items.push({
      id: `event:${event.id}`,
      source: 'event',
      title: event.title,
      subtitle,
      color: CALENDAR_TYPE_COLORS[event.type] || CALENDAR_TYPE_COLORS.Other,
      sortKey,
      readOnly: false,
      event,
    });
  }

  for (const task of tasks) {
    if (task.status === 'Submitted' || task.dueDate !== date) continue;
    const dueTimeLabel = task.dueTime
      ? `Due ${formatTime12h(task.dueTime)}`
      : 'Due today';
    const sortKey = task.dueTime
      ? `1-${normalizeSortTime(task.dueTime)}-${task.title.toLowerCase()}`
      : `0-00:00-${task.title.toLowerCase()}`;

    items.push({
      id: `task:${task.id}`,
      source: 'task',
      title: `${task.courseCode} · ${task.title}`,
      subtitle: `${dueTimeLabel} • ${task.type}`,
      color: CALENDAR_TYPE_COLORS.Task,
      sortKey,
      readOnly: true,
      href: '/tasks',
      task,
    });
  }

  for (const exam of exams) {
    if (exam.examDate !== date) continue;
    const timeLabel = formatTimeRange12h(exam.startTime, exam.endTime);
    const venuePart = exam.venue?.trim() ? ` • ${exam.venue.trim()}` : '';
    const seatPart = exam.seatNumber?.trim() ? ` (Seat ${exam.seatNumber.trim()})` : '';
    const sortKey = exam.startTime
      ? `1-${normalizeSortTime(exam.startTime)}-${exam.courseCode.toLowerCase()}`
      : `0-00:00-${exam.courseCode.toLowerCase()}`;

    items.push({
      id: `exam:${exam.id}`,
      source: 'exam',
      title: `${exam.courseCode} · ${exam.courseName}`,
      subtitle: `${timeLabel}${venuePart}${seatPart}`,
      color: CALENDAR_TYPE_COLORS.Exam,
      sortKey,
      readOnly: true,
      href: '/',
      exam,
    });
  }

  items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  return items;
}

/**
 * Returns the set of YYYY-MM-DD dates that have at least one event, pending task, or exam.
 */
export function getMarkedDates(
  events: CalendarEvent[],
  tasks: TaskItem[],
  exams: ExamPaper[]
): Set<string> {
  const dates = new Set<string>();
  for (const event of events) {
    for (const d of expandEventDateRange(event.date, event.endDate)) {
      dates.add(d);
    }
  }
  for (const task of tasks) {
    if (task.status !== 'Submitted' && task.dueDate) dates.add(task.dueDate);
  }
  for (const exam of exams) {
    if (exam.examDate) dates.add(exam.examDate);
  }
  return dates;
}

/**
 * Validates a calendar event draft, returning an array of human-readable error strings.
 */
export function validateCalendarEvent(e: Partial<CalendarEvent>): string[] {
  const errors: string[] = [];

  if (!e.title || !e.title.trim()) {
    errors.push('Event title is required.');
  }

  if (!isValidYYYYMMDD(e.date)) {
    errors.push('Valid date start (YYYY-MM-DD) is required.');
  }

  if (e.endDate) {
    if (!isValidYYYYMMDD(e.endDate)) {
      errors.push('Valid date end (YYYY-MM-DD) is required.');
    } else if (e.date && isValidYYYYMMDD(e.date) && e.endDate < e.date) {
      errors.push('Date end must be on or after Date start.');
    }
  }

  if (!e.allDay) {
    const startMin = parseTimeToMinutes(e.startTime);
    const endMin = parseTimeToMinutes(e.endTime);
    if (startMin === null) {
      errors.push('Start time is required for timed events.');
    }
    if (endMin === null) {
      errors.push('End time is required for timed events.');
    }
    if (startMin !== null && endMin !== null && endMin <= startMin) {
      errors.push('End time must be after start time.');
    }
  }

  return errors;
}
