import type { ClassEntry, TaskItem } from './types';
import {
  formatRemainingDuration,
  formatTime12h,
  parseTimeToMinutes,
} from './timeUtils.js';

export type TaskSortMode = 'dueDate' | 'weightage';

export interface NextOrLiveClassResult {
  state: 'live' | 'upcoming';
  entry: ClassEntry;
  label: string;
}

export interface GroupedTasks {
  dueThisWeek: TaskItem[];
  upcoming: TaskItem[];
  submitted: TaskItem[];
}

export interface WeekdayDateInfo {
  dayNumber: number | null;
  shortDate: string;
  isToday: boolean;
}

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

function parseLocalCalendarDate(dateStr: string): Date {
  const parts = (dateStr || '').trim().split('-').map((n) => parseInt(n, 10));
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const fallback = new Date(dateStr);
  if (Number.isNaN(fallback.getTime())) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  }
  fallback.setHours(0, 0, 0, 0);
  return fallback;
}

/**
 * Finds the currently live class or the next upcoming class scheduled for today.
 * Returns null on weekends, after the last class ends, or when `now` is null (SSR).
 */
export function getNextOrLiveClass(
  classes: ClassEntry[],
  now: Date | null
): NextOrLiveClassResult | null {
  if (!now) return null;

  const jsDay = now.getDay();
  const mondayBasedDay = jsDay === 0 ? 6 : jsDay - 1;
  if (mondayBasedDay > 4) return null;

  const nowSeconds =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const todayClasses = classes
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
    .sort((a, b) => a.startMin - b.startMin);

  for (const item of todayClasses) {
    const startSec = item.startMin * 60;
    const endSec = item.endMin * 60;
    if (nowSeconds >= startSec && nowSeconds < endSec) {
      const minutesRemaining = Math.max(1, Math.ceil((endSec - nowSeconds) / 60));
      return {
        state: 'live',
        entry: item.entry,
        label: `LIVE • ${formatRemainingDuration(minutesRemaining)}`,
      };
    }
  }

  for (const item of todayClasses) {
    const startSec = item.startMin * 60;
    if (startSec > nowSeconds) {
      const diffMinutes = Math.max(1, Math.ceil((startSec - nowSeconds) / 60));
      const formattedStart = formatTime12h(item.entry.startTime);
      const label =
        diffMinutes <= 60
          ? `In ${diffMinutes}m • ${formattedStart}`
          : `Next • ${formattedStart}`;
      return {
        state: 'upcoming',
        entry: item.entry,
        label,
      };
    }
  }

  return null;
}

/**
 * Sorts and groups tasks into Due This Week (<= 7 days or overdue), Upcoming (> 7 days),
 * and Submitted buckets.
 */
export function sortAndGroupTasks(
  tasks: TaskItem[],
  now: Date,
  sortBy: TaskSortMode = 'dueDate'
): GroupedTasks {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const compareTasks = (a: TaskItem, b: TaskItem): number => {
    const dueA = parseLocalCalendarDate(a.dueDate).getTime();
    const dueB = parseLocalCalendarDate(b.dueDate).getTime();
    if (sortBy === 'weightage') {
      const wDiff = (b.weightage ?? 0) - (a.weightage ?? 0);
      if (wDiff !== 0) return wDiff;
    }
    return dueA - dueB;
  };

  const dueThisWeek: TaskItem[] = [];
  const upcoming: TaskItem[] = [];
  const submitted: TaskItem[] = [];

  for (const task of tasks) {
    if (task.status === 'Submitted') {
      submitted.push(task);
      continue;
    }
    const due = parseLocalCalendarDate(task.dueDate);
    const diffDays = Math.round(
      (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays <= 7) {
      dueThisWeek.push(task);
    } else {
      upcoming.push(task);
    }
  }

  dueThisWeek.sort(compareTasks);
  upcoming.sort(compareTasks);
  submitted.sort((a, b) =>
    parseLocalCalendarDate(b.dueDate).getTime() -
    parseLocalCalendarDate(a.dueDate).getTime()
  );

  return { dueThisWeek, upcoming, submitted };
}

/**
 * Computes the calendar day number, short date string (e.g. "4 Dec"), and whether
 * `dayIndex` (0=Mon..4=Fri) matches today's local calendar date.
 */
export function getWeekdayDateInfo(
  dayIndex: number,
  now: Date | null
): WeekdayDateInfo {
  if (!now || dayIndex < 0 || dayIndex > 4) {
    return { dayNumber: null, shortDate: '', isToday: false };
  }

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const jsDay = today.getDay(); // 0=Sun..6=Sat

  const monday = new Date(today);
  if (jsDay === 6) {
    monday.setDate(today.getDate() + 2);
  } else if (jsDay === 0) {
    monday.setDate(today.getDate() + 1);
  } else {
    monday.setDate(today.getDate() - (jsDay - 1));
  }

  const target = new Date(monday);
  target.setDate(monday.getDate() + dayIndex);

  const dayNumber = target.getDate();
  const shortDate = `${dayNumber} ${SHORT_MONTHS[target.getMonth()]}`;
  const isToday = target.getTime() === today.getTime();

  return { dayNumber, shortDate, isToday };
}
