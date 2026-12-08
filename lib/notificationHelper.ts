import type { ActivePomodoroNotificationPayload } from './pomodoroHelper';
import type { CalendarEvent, ClassEntry, TaskItem } from './types';
import { formatTime12h, formatTimeRange12h, parseTimeToMinutes } from './timeUtils.js';

export type NotificationRuleKind =
  | 'class_30m'
  | 'class_10m'
  | 'task_3d'
  | 'task_1d'
  | 'task_due_today'
  | 'event_1d'
  | 'event_1h'
  | 'event_morning'
  | 'pomodoro_phase';

export interface AlertItem {
  id: string;
  dedupeKey: string;
  kind: NotificationRuleKind;
  category: 'class' | 'assignment' | 'event' | 'pomodoro';
  title: string;
  body: string;
  route: '/timetable/' | '/tasks/' | '/calendar/' | '/pomodoro/';
  priority: 'info' | 'warning' | 'urgent';
  timestamp: number;
}

export interface NotificationPreferences {
  enabled: boolean;
  classReminders: boolean;
  taskReminders: boolean;
  eventReminders?: boolean;
  soundEnabled?: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  classReminders: true,
  taskReminders: true,
  eventReminders: true,
  soundEnabled: true,
};

function formatLocalDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalCalendarDate(dateStr: string): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.trim().split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setHours(0, 0, 0, 0);
    return parsed;
  }
  const local = new Date(parts[0], parts[1] - 1, parts[2]);
  local.setHours(0, 0, 0, 0);
  return local;
}

/**
 * Evaluates scheduled Mon-Fri classes for 30-minute and 10-minute pre-start alerts.
 * Skips any milestone already recorded in `sentKeys` for the current date.
 */
export function evaluateClassAlerts(
  classes: ClassEntry[],
  now: Date,
  sentKeys: Set<string>
): AlertItem[] {
  const jsDay = now.getDay();
  const mondayBasedDay = jsDay === 0 ? 6 : jsDay - 1;
  if (mondayBasedDay > 4) {
    return [];
  }

  const dateKey = formatLocalDateKey(now);
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const alerts: AlertItem[] = [];

  for (const entry of classes) {
    if (entry.day !== mondayBasedDay) continue;
    const startMin = parseTimeToMinutes(entry.startTime);
    if (startMin === null) continue;

    const diffSeconds = startMin * 60 - nowSeconds;
    if (diffSeconds <= 0 || diffSeconds > 30 * 60) continue;

    const diffMinutes = Math.ceil(diffSeconds / 60);
    const isTenMinWindow = diffSeconds <= 10 * 60;
    const kind: NotificationRuleKind = isTenMinWindow ? 'class_10m' : 'class_30m';
    const milestoneTag = isTenMinWindow ? '10m' : '30m';
    const dedupeKey = `class:${entry.id}:${dateKey}:${milestoneTag}`;

    if (sentKeys.has(dedupeKey)) continue;

    const venue = entry.isOnline ? 'Online' : entry.room || 'Campus';
    const timeLabel = formatTimeRange12h(entry.startTime, entry.endTime);
    const codePrefix = entry.code ? `${entry.code} ` : '';

    alerts.push({
      id: dedupeKey,
      dedupeKey,
      kind,
      category: 'class',
      title: isTenMinWindow
        ? `Starting in ${diffMinutes}m: ${codePrefix}${entry.subject}`
        : `Class in ${diffMinutes}m: ${codePrefix}${entry.subject}`,
      body: `${timeLabel} • ${venue}`,
      route: '/timetable/',
      priority: isTenMinWindow ? 'urgent' : 'warning',
      timestamp: now.getTime(),
    });
  }

  return alerts;
}

/**
 * Evaluates pending assignments/tasks for 3-day, 1-day, and due-today alerts.
 */
export function evaluateTaskDeadlineAlerts(
  tasks: TaskItem[],
  now: Date,
  sentKeys: Set<string>
): AlertItem[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const dateKey = formatLocalDateKey(today);
  const alerts: AlertItem[] = [];

  for (const task of tasks) {
    if (task.status === 'Submitted') continue;
    const due = parseLocalCalendarDate(task.dueDate);
    if (!due) continue;

    const diffDays = Math.round(
      (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );

    let kind: NotificationRuleKind | null = null;
    let milestoneTag = '';
    let titlePrefix = '';
    let priority: AlertItem['priority'] = 'info';

    if (diffDays === 3) {
      kind = 'task_3d';
      milestoneTag = '3d';
      titlePrefix = 'Assignment due in 3 days';
      priority = 'info';
    } else if (diffDays === 1) {
      kind = 'task_1d';
      milestoneTag = '1d';
      titlePrefix = 'Assignment due tomorrow';
      priority = 'warning';
    } else if (diffDays === 0) {
      kind = 'task_due_today';
      milestoneTag = '0d';
      titlePrefix = 'Assignment due today';
      priority = 'urgent';
    }

    if (!kind) continue;

    const dedupeKey = `task:${task.id}:${dateKey}:${milestoneTag}`;
    if (sentKeys.has(dedupeKey)) continue;

    const coursePart = task.courseCode ? `${task.courseCode} • ` : '';
    const dueTimePart = task.dueTime ? `Due ${task.dueTime}` : 'Due today';

    alerts.push({
      id: dedupeKey,
      dedupeKey,
      kind,
      category: 'assignment',
      title: `${titlePrefix}: ${task.title}`,
      body: `${coursePart}${task.type} • ${dueTimePart}`,
      route: '/tasks/',
      priority,
      timestamp: now.getTime(),
    });
  }

  return alerts;
}

/**
 * Evaluates calendar events for upcoming reminders:
 * - Timed events: 24h before (event_1d) and 60m before (event_1h)
 * - All-day events: day before >= 08:00 (event_1d) and event morning >= 08:00 (event_morning)
 */
export function evaluateEventAlerts(
  events: CalendarEvent[],
  now: Date,
  sentKeys: Set<string>
): AlertItem[] {
  const alerts: AlertItem[] = [];
  const nowMs = now.getTime();

  for (const event of events) {
    const eventDate = parseLocalCalendarDate(event.date);
    if (!eventDate) continue;

    if (!event.allDay && event.startTime) {
      const startMin = parseTimeToMinutes(event.startTime);
      if (startMin === null) continue;

      const eventStart = new Date(
        eventDate.getFullYear(),
        eventDate.getMonth(),
        eventDate.getDate(),
        Math.floor(startMin / 60),
        startMin % 60,
        0,
        0
      );
      const diffMs = eventStart.getTime() - nowMs;
      if (diffMs <= 0 || diffMs > 24 * 60 * 60 * 1000) continue;

      const isOneHourWindow = diffMs <= 60 * 60 * 1000;
      const kind: NotificationRuleKind = isOneHourWindow ? 'event_1h' : 'event_1d';
      const dedupeKey = `event:${event.id}:${kind}:${event.date}`;
      if (sentKeys.has(dedupeKey)) continue;

      const diffMinutes = Math.max(1, Math.ceil(diffMs / 60000));
      const timeLabel =
        formatTimeRange12h(event.startTime, event.endTime) ||
        formatTime12h(event.startTime);
      const locationOrType = event.location?.trim() || event.type;

      alerts.push({
        id: dedupeKey,
        dedupeKey,
        kind,
        category: 'event',
        title: isOneHourWindow
          ? `Event in ${diffMinutes}m: ${event.title}`
          : `Upcoming event: ${event.title}`,
        body: `${timeLabel} • ${locationOrType}`,
        route: '/calendar/',
        priority: isOneHourWindow ? 'urgent' : 'warning',
        timestamp: nowMs,
      });
    } else if (event.allDay) {
      const dayBefore0800 = new Date(
        eventDate.getFullYear(),
        eventDate.getMonth(),
        eventDate.getDate() - 1,
        8,
        0,
        0,
        0
      );
      const eventDay0800 = new Date(
        eventDate.getFullYear(),
        eventDate.getMonth(),
        eventDate.getDate(),
        8,
        0,
        0,
        0
      );
      const eventDayEnd = new Date(
        eventDate.getFullYear(),
        eventDate.getMonth(),
        eventDate.getDate(),
        23,
        59,
        59,
        999
      );

      let kind: NotificationRuleKind | null = null;
      let priority: AlertItem['priority'] = 'warning';
      let titlePrefix = '';

      if (nowMs >= eventDay0800.getTime() && nowMs <= eventDayEnd.getTime()) {
        kind = 'event_morning';
        priority = 'urgent';
        titlePrefix = 'Today';
      } else if (nowMs >= dayBefore0800.getTime() && nowMs < eventDay0800.getTime()) {
        kind = 'event_1d';
        priority = 'warning';
        titlePrefix = 'Tomorrow';
      }

      if (!kind) continue;

      const dedupeKey = `event:${event.id}:${kind}:${event.date}`;
      if (sentKeys.has(dedupeKey)) continue;

      const locationOrType = event.location?.trim() || event.type;
      alerts.push({
        id: dedupeKey,
        dedupeKey,
        kind,
        category: 'event',
        title: `${titlePrefix}: ${event.title}`,
        body: `All day • ${locationOrType}`,
        route: '/calendar/',
        priority,
        timestamp: nowMs,
      });
    }
  }

  return alerts;
}

/**
 * Evaluates all due class, assignment, and calendar event alerts respecting user preferences.
 */
export function evaluateAllAlerts(
  classes: ClassEntry[],
  tasks: TaskItem[],
  now: Date,
  sentKeys: Set<string>,
  prefs: NotificationPreferences = DEFAULT_NOTIFICATION_PREFS,
  events: CalendarEvent[] = []
): AlertItem[] {
  if (!prefs.enabled) {
    return [];
  }

  const results: AlertItem[] = [];
  if (prefs.classReminders) {
    results.push(...evaluateClassAlerts(classes, now, sentKeys));
  }
  if (prefs.taskReminders) {
    results.push(...evaluateTaskDeadlineAlerts(tasks, now, sentKeys));
  }
  if (prefs.eventReminders !== false) {
    results.push(...evaluateEventAlerts(events, now, sentKeys));
  }
  return results;
}

export interface SwNotificationHandle {
  close: () => void;
}

export interface SwNotificationHost {
  showNotification(title: string, options?: NotificationOptions & { actions?: Array<{ action: string; title: string }>; renotify?: boolean }): Promise<void>;
  getNotifications?: (filter?: { tag?: string }) => Promise<SwNotificationHandle[]>;
}

export interface NotificationConstructorLike {
  permission: NotificationPermission;
  new (title: string, options?: NotificationOptions): unknown;
}

export interface NotificationPermissionLike {
  permission: NotificationPermission;
  requestPermission?: () => Promise<NotificationPermission>;
}

export interface BrowserNotificationExtraOptions {
  requireInteraction?: boolean;
  renotify?: boolean;
  silent?: boolean;
  tagOverride?: string;
}

export async function ensureNotificationPermission(
  notificationApi: NotificationPermissionLike | null | undefined
): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationApi) {
    return 'unsupported';
  }
  if (notificationApi.permission !== 'default') {
    return notificationApi.permission;
  }
  if (typeof notificationApi.requestPermission !== 'function') {
    return 'default';
  }
  try {
    return await notificationApi.requestPermission();
  } catch {
    return notificationApi.permission;
  }
}

/**
 * Posts (or updates) an active-session notification in the OS notification shade,
 * preferring ServiceWorkerRegistration.showNotification with action buttons and
 * falling back cleanly without actions if the browser rejects `actions` (iOS PWA).
 */
export async function showActivePomodoroNotification(
  payload: ActivePomodoroNotificationPayload,
  swRegistration: SwNotificationHost | null | undefined,
  notificationApi:
    | Pick<NotificationConstructorLike, 'permission'>
    | NotificationConstructorLike
    | null
    | undefined
): Promise<boolean> {
  if (!notificationApi || notificationApi.permission !== 'granted') {
    return false;
  }

  const baseOptions: NotificationOptions & { renotify?: boolean } = {
    body: payload.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: payload.tag,
    silent: payload.silent,
    requireInteraction: payload.requireInteraction,
    renotify: false,
    data: { url: payload.route, kind: 'pomodoro_active' },
  };

  if (swRegistration && typeof swRegistration.showNotification === 'function') {
    try {
      await swRegistration.showNotification(payload.title, {
        ...baseOptions,
        actions: payload.actions,
      });
      return true;
    } catch {
      // iOS Safari PWA or older Android builds can throw on `actions`
      try {
        await swRegistration.showNotification(payload.title, baseOptions);
        return true;
      } catch {
        return false;
      }
    }
  }

  if (typeof notificationApi === 'function') {
    new notificationApi(payload.title, baseOptions);
    return true;
  }

  return false;
}

/**
 * Closes any active ServiceWorker notifications matching `tag`.
 */
export async function clearTaggedNotifications(
  swRegistration: SwNotificationHost | null | undefined,
  tag: string
): Promise<number> {
  if (!swRegistration || typeof swRegistration.getNotifications !== 'function') {
    return 0;
  }
  try {
    const list = await swRegistration.getNotifications({ tag });
    let closed = 0;
    for (const item of list) {
      if (item && typeof item.close === 'function') {
        item.close();
        closed += 1;
      }
    }
    return closed;
  } catch {
    return 0;
  }
}

/**
 * Delivers a browser/PWA notification when permission is granted, preferring
 * ServiceWorkerRegistration.showNotification and falling back to `new Notification(...)`.
 */
export async function deliverBrowserNotification(
  alert: AlertItem,
  swRegistration: SwNotificationHost | null | undefined,
  notificationApi:
    | Pick<NotificationConstructorLike, 'permission'>
    | NotificationConstructorLike
    | null
    | undefined,
  extraOptions?: BrowserNotificationExtraOptions
): Promise<boolean> {
  if (!notificationApi || notificationApi.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { renotify?: boolean } = {
    body: alert.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: extraOptions?.tagOverride || alert.dedupeKey,
    data: { url: alert.route },
  };

  if (typeof extraOptions?.requireInteraction === 'boolean') {
    options.requireInteraction = extraOptions.requireInteraction;
  }
  if (typeof extraOptions?.renotify === 'boolean') {
    options.renotify = extraOptions.renotify;
  }
  if (typeof extraOptions?.silent === 'boolean') {
    options.silent = extraOptions.silent;
  }

  if (swRegistration && typeof swRegistration.showNotification === 'function') {
    await swRegistration.showNotification(alert.title, options);
    return true;
  }

  if (typeof notificationApi === 'function') {
    new notificationApi(alert.title, options);
    return true;
  }

  return false;
}

/**
 * Drops sent notification dedupe keys older than `maxAgeMs` (default 7 days).
 */
export function pruneSentNotificationKeys(
  sentMap: Record<string, number>,
  nowMs: number,
  maxAgeMs = 7 * 24 * 60 * 60 * 1000
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [key, ts] of Object.entries(sentMap)) {
    if (typeof ts === 'number' && nowMs - ts <= maxAgeMs) {
      next[key] = ts;
    }
  }
  return next;
}
