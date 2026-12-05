import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NOTIFICATION_PREFS,
  evaluateClassAlerts,
  evaluateTaskDeadlineAlerts,
  evaluateEventAlerts,
  evaluateAllAlerts,
  deliverBrowserNotification,
  pruneSentNotificationKeys,
} from '../.tmp-test/lib/notificationHelper.js';

const SAMPLE_CLASSES = [
  {
    id: 'cls-fri-1',
    code: 'IEB20603',
    subject: 'Database Management Systems',
    classType: 'Lecture',
    lecturer: 'Madam Jawahir',
    room: 'Online MS Teams',
    isOnline: true,
    day: 4, // Friday
    startTime: '09:30',
    endTime: '11:00',
    color: '#93c5fd',
  },
  {
    id: 'cls-mon-1',
    code: 'CSD201',
    subject: 'Data Structures',
    classType: 'Lecture',
    lecturer: 'Dr. Rahim',
    room: '0.17 LT',
    isOnline: false,
    day: 0, // Monday
    startTime: '10:30',
    endTime: '12:30',
    color: '#fca5a5',
  },
];

const SAMPLE_TASKS = [
  {
    id: 'task-3d',
    title: 'Database Assignment',
    courseCode: 'IEB20603',
    type: 'Assignment',
    dueDate: '2026-12-07',
    dueTime: '23:59',
    status: 'Pending',
  },
  {
    id: 'task-1d',
    title: 'Infographic Report',
    courseCode: 'CSD201',
    type: 'Assignment',
    dueDate: '2026-12-05',
    dueTime: '23:59',
    status: 'Pending',
  },
  {
    id: 'task-0d',
    title: 'Korean Quiz 2',
    courseCode: 'WKD10201',
    type: 'Quiz',
    dueDate: '2026-12-04',
    dueTime: '23:59',
    status: 'Pending',
  },
  {
    id: 'task-done',
    title: 'Already Submitted Lab',
    courseCode: 'CSD201',
    type: 'Lab Report',
    dueDate: '2026-12-04',
    dueTime: '23:59',
    status: 'Submitted',
  },
];

test('evaluateClassAlerts triggers 30m and 10m alerts for matching weekday classes and deduplicates sent keys', () => {
  const sent = new Set();
  // Friday 2026-12-04 09:00:00 (exactly 30 mins before 09:30)
  const at30m = new Date(2026, 11, 4, 9, 0, 0);
  const alerts30 = evaluateClassAlerts(SAMPLE_CLASSES, at30m, sent);
  assert.equal(alerts30.length, 1);
  assert.equal(alerts30[0].kind, 'class_30m');
  assert.equal(alerts30[0].route, '/timetable/');
  assert.match(alerts30[0].title, /IEB20603/);

  // Same key is suppressed once marked sent
  sent.add(alerts30[0].dedupeKey);
  assert.equal(evaluateClassAlerts(SAMPLE_CLASSES, new Date(2026, 11, 4, 9, 5, 0), sent).length, 0);

  // At 09:20:00 (exactly 10 mins before 09:30), triggers class_10m
  const at10m = new Date(2026, 11, 4, 9, 20, 0);
  const alerts10 = evaluateClassAlerts(SAMPLE_CLASSES, at10m, sent);
  assert.equal(alerts10.length, 1);
  assert.equal(alerts10[0].kind, 'class_10m');
  assert.equal(alerts10[0].priority, 'urgent');

  sent.add(alerts10[0].dedupeKey);
  // Once class has started at 09:31, no pre-start alert fires
  assert.equal(evaluateClassAlerts(SAMPLE_CLASSES, new Date(2026, 11, 4, 9, 31, 0), new Set()).length, 0);
});

test('evaluateTaskDeadlineAlerts triggers at 3 days left, 1 day left, and due today for pending tasks only', () => {
  const now = new Date(2026, 11, 4, 14, 0, 0); // 2026-12-04
  const sent = new Set();
  const alerts = evaluateTaskDeadlineAlerts(SAMPLE_TASKS, now, sent);

  const kinds = alerts.map((a) => a.kind).sort();
  assert.deepEqual(kinds, ['task_1d', 'task_3d', 'task_due_today']);
  assert.equal(alerts.some((a) => a.title.includes('Already Submitted Lab')), false);

  for (const a of alerts) {
    sent.add(a.dedupeKey);
  }
  assert.equal(evaluateTaskDeadlineAlerts(SAMPLE_TASKS, now, sent).length, 0);
});

test('evaluateAllAlerts respects user notification preferences', () => {
  const now = new Date(2026, 11, 4, 9, 0, 0);
  const allOn = evaluateAllAlerts(SAMPLE_CLASSES, SAMPLE_TASKS, now, new Set(), DEFAULT_NOTIFICATION_PREFS);
  assert.equal(allOn.length, 4); // 1 class_30m + 3 task alerts

  const classesOnly = evaluateAllAlerts(SAMPLE_CLASSES, SAMPLE_TASKS, now, new Set(), {
    enabled: true,
    classReminders: true,
    taskReminders: false,
  });
  assert.equal(classesOnly.length, 1);
  assert.equal(classesOnly[0].category, 'class');

  const disabled = evaluateAllAlerts(SAMPLE_CLASSES, SAMPLE_TASKS, now, new Set(), {
    enabled: false,
    classReminders: true,
    taskReminders: true,
  });
  assert.equal(disabled.length, 0);
});

test('deliverBrowserNotification uses ServiceWorker showNotification when available and falls back to Notification API', async () => {
  const alert = {
    id: 'a1',
    dedupeKey: 'class:cls-fri-1:2026-12-04:10m',
    kind: 'class_10m',
    category: 'class',
    title: 'Starting in 10m: IEB20603',
    body: '9:30 AM – 11:00 AM • Online MS Teams',
    route: '/timetable/',
    priority: 'urgent',
    timestamp: 1000,
  };

  const swCalls = [];
  const swDelivered = await deliverBrowserNotification(
    alert,
    {
      showNotification(title, options) {
        swCalls.push({ title, options });
        return Promise.resolve();
      },
    },
    { permission: 'granted' }
  );
  assert.equal(swDelivered, true);
  assert.equal(swCalls.length, 1);
  assert.equal(swCalls[0].options.tag, alert.dedupeKey);
  assert.equal(swCalls[0].options.data.url, '/timetable/');

  const ctorCalls = [];
  function FakeNotification(title, options) {
    ctorCalls.push({ title, options });
  }
  FakeNotification.permission = 'granted';
  const fallbackDelivered = await deliverBrowserNotification(alert, null, FakeNotification);
  assert.equal(fallbackDelivered, true);
  assert.equal(ctorCalls.length, 1);

  const denied = await deliverBrowserNotification(alert, null, { permission: 'denied' });
  assert.equal(denied, false);
});

test('pruneSentNotificationKeys drops expired entries older than maxAgeMs', () => {
  const now = 10 * 24 * 60 * 60 * 1000;
  const maxAge = 7 * 24 * 60 * 60 * 1000;
  const pruned = pruneSentNotificationKeys(
    {
      oldKey: now - maxAge - 1000,
      freshKey: now - 1000,
    },
    now,
    maxAge
  );
  assert.deepEqual(pruned, { freshKey: now - 1000 });
});

const SAMPLE_EVENTS = [
  {
    id: 'ev-timed',
    title: 'Software Engineering Demo',
    type: 'Test',
    date: '2026-12-06',
    allDay: false,
    startTime: '14:00',
    endTime: '15:30',
    location: 'Lab 2',
  },
  {
    id: 'ev-allday',
    title: 'UniKL Cultural Night',
    type: 'Programme',
    date: '2026-12-06',
    allDay: true,
    location: 'Dewan Gemilang',
  },
];

test('evaluateEventAlerts triggers event_1d and event_1h for timed events and deduplicates sent keys', () => {
  const sent = new Set();
  const timedOnly = [SAMPLE_EVENTS[0]];

  // 25 hours before 2026-12-06 14:00 -> 2026-12-05 13:00 (too early)
  assert.equal(evaluateEventAlerts(timedOnly, new Date(2026, 11, 5, 12, 59, 0), sent).length, 0);

  // 20 hours before -> 2026-12-05 18:00 -> event_1d
  const alerts1d = evaluateEventAlerts(timedOnly, new Date(2026, 11, 5, 18, 0, 0), sent);
  assert.equal(alerts1d.length, 1);
  assert.equal(alerts1d[0].kind, 'event_1d');
  assert.equal(alerts1d[0].category, 'event');
  assert.equal(alerts1d[0].route, '/calendar/');
  assert.match(alerts1d[0].title, /Software Engineering Demo/);
  sent.add(alerts1d[0].dedupeKey);

  // Re-evaluating in 1d window does not re-fire
  assert.equal(evaluateEventAlerts(timedOnly, new Date(2026, 11, 6, 10, 0, 0), sent).length, 0);

  // 45 mins before -> 2026-12-06 13:15 -> event_1h
  const alerts1h = evaluateEventAlerts(timedOnly, new Date(2026, 11, 6, 13, 15, 0), sent);
  assert.equal(alerts1h.length, 1);
  assert.equal(alerts1h[0].kind, 'event_1h');
  assert.equal(alerts1h[0].priority, 'urgent');
  sent.add(alerts1h[0].dedupeKey);

  // After event start -> 2026-12-06 14:05 -> nothing
  assert.equal(evaluateEventAlerts(timedOnly, new Date(2026, 11, 6, 14, 5, 0), new Set()).length, 0);
});

test('evaluateEventAlerts triggers event_1d on day before (>=08:00) and event_morning on event day (>=08:00) for all-day events', () => {
  const sent = new Set();
  const allDayOnly = [SAMPLE_EVENTS[1]];

  // Day before at 07:30 -> too early
  assert.equal(evaluateEventAlerts(allDayOnly, new Date(2026, 11, 5, 7, 30, 0), sent).length, 0);

  // Day before at 08:00 -> event_1d
  const alerts1d = evaluateEventAlerts(allDayOnly, new Date(2026, 11, 5, 8, 0, 0), sent);
  assert.equal(alerts1d.length, 1);
  assert.equal(alerts1d[0].kind, 'event_1d');
  assert.equal(alerts1d[0].category, 'event');
  assert.equal(alerts1d[0].route, '/calendar/');
  sent.add(alerts1d[0].dedupeKey);

  // Event day at 08:15 -> event_morning
  const alertsMorning = evaluateEventAlerts(allDayOnly, new Date(2026, 11, 6, 8, 15, 0), sent);
  assert.equal(alertsMorning.length, 1);
  assert.equal(alertsMorning[0].kind, 'event_morning');
  sent.add(alertsMorning[0].dedupeKey);

  // Deduplicated
  assert.equal(evaluateEventAlerts(allDayOnly, new Date(2026, 11, 6, 11, 0, 0), sent).length, 0);

  // Next day -> nothing
  assert.equal(evaluateEventAlerts(allDayOnly, new Date(2026, 11, 7, 8, 0, 0), new Set()).length, 0);
});

test('evaluateAllAlerts integrates calendar events and respects eventReminders preference', () => {
  const now = new Date(2026, 11, 6, 8, 30, 0); // Sunday morning, event day for SAMPLE_EVENTS[1]
  const withEvents = evaluateAllAlerts([], [], now, new Set(), DEFAULT_NOTIFICATION_PREFS, SAMPLE_EVENTS);
  assert.equal(withEvents.some((a) => a.kind === 'event_morning' && a.category === 'event'), true);

  const eventsDisabled = evaluateAllAlerts(
    [],
    [],
    now,
    new Set(),
    { enabled: true, classReminders: true, taskReminders: true, eventReminders: false },
    SAMPLE_EVENTS
  );
  assert.equal(eventsDisabled.length, 0);

  // Undefined eventReminders defaults to enabled (!== false)
  const eventsDefaulted = evaluateAllAlerts(
    [],
    [],
    now,
    new Set(),
    { enabled: true, classReminders: true, taskReminders: true },
    SAMPLE_EVENTS
  );
  assert.equal(eventsDefaulted.some((a) => a.category === 'event'), true);
});
