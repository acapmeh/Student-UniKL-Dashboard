import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POMODORO_ACTIVE_NOTIFICATION_TAG,
  POMODORO_RINGING_NOTIFICATION_TAG,
  formatClockTime12h,
  buildActivePomodoroNotification,
} from '../.tmp-test/lib/pomodoroHelper.js';
import {
  ensureNotificationPermission,
  showActivePomodoroNotification,
  clearTaggedNotifications,
} from '../.tmp-test/lib/notificationHelper.js';

test('Pomodoro notification tags match expected constants', () => {
  assert.equal(POMODORO_ACTIVE_NOTIFICATION_TAG, 'pomodoro-active');
  assert.equal(POMODORO_RINGING_NOTIFICATION_TAG, 'pomodoro-ringing');
});

test('formatClockTime12h formats local clock times cleanly', () => {
  assert.equal(formatClockTime12h(new Date(2026, 11, 6, 15, 12, 0)), '3:12 PM');
  assert.equal(formatClockTime12h(new Date(2026, 11, 6, 0, 5, 0)), '12:05 AM');
  assert.equal(formatClockTime12h(new Date(2026, 11, 6, 12, 0, 0)), '12:00 PM');
  assert.equal(formatClockTime12h(new Date(2026, 11, 6, 9, 8, 0)), '9:08 AM');
});

test('buildActivePomodoroNotification formats study and break payloads with Pause and Open Timer actions', () => {
  const studyEnd = new Date(2026, 11, 6, 15, 12, 0).getTime();
  const studyPayload = buildActivePomodoroNotification('study', studyEnd, 25);

  assert.equal(studyPayload.title, 'Pomodoro Time · Study in progress');
  assert.equal(studyPayload.body, 'Ends at 3:12 PM · 25 min focus');
  assert.equal(studyPayload.tag, 'pomodoro-active');
  assert.equal(studyPayload.route, '/pomodoro/');
  assert.equal(studyPayload.silent, false);
  assert.equal(studyPayload.requireInteraction, false);
  assert.deepEqual(studyPayload.actions, [
    { action: 'pause', title: 'Pause' },
    { action: 'open', title: 'Open Timer' },
  ]);

  const breakEnd = new Date(2026, 11, 6, 15, 17, 0).getTime();
  const breakPayload = buildActivePomodoroNotification('break', breakEnd, 5);
  assert.equal(breakPayload.title, 'Pomodoro Time · Break in progress');
  assert.equal(breakPayload.body, 'Ends at 3:17 PM · 5 min break');
});

test('showActivePomodoroNotification requires granted permission and uses ServiceWorker with actions', async () => {
  const payload = buildActivePomodoroNotification(
    'study',
    new Date(2026, 11, 6, 15, 12, 0).getTime(),
    25
  );

  const calls = [];
  const swReg = {
    async showNotification(title, options) {
      calls.push({ title, options });
    },
  };

  const deniedResult = await showActivePomodoroNotification(payload, swReg, {
    permission: 'default',
  });
  assert.equal(deniedResult, false);
  assert.equal(calls.length, 0);

  const okResult = await showActivePomodoroNotification(payload, swReg, {
    permission: 'granted',
  });
  assert.equal(okResult, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].title, 'Pomodoro Time · Study in progress');
  assert.equal(calls[0].options.tag, 'pomodoro-active');
  assert.equal(calls[0].options.silent, false);
  assert.equal(calls[0].options.renotify, false);
  assert.deepEqual(calls[0].options.actions, payload.actions);
  assert.deepEqual(calls[0].options.data, {
    url: '/pomodoro/',
    kind: 'pomodoro_active',
  });
});

test('showActivePomodoroNotification retries without actions when browser rejects actions (iOS PWA fallback)', async () => {
  const payload = buildActivePomodoroNotification(
    'study',
    new Date(2026, 11, 6, 15, 12, 0).getTime(),
    25
  );

  const calls = [];
  const swReg = {
    async showNotification(title, options) {
      calls.push({ title, options });
      if ('actions' in options) {
        throw new TypeError('actions not supported');
      }
    },
  };

  const okResult = await showActivePomodoroNotification(payload, swReg, {
    permission: 'granted',
  });
  assert.equal(okResult, true);
  assert.equal(calls.length, 2);
  assert.ok('actions' in calls[0].options);
  assert.equal('actions' in calls[1].options, false);
  assert.equal(calls[1].options.tag, 'pomodoro-active');
});

test('showActivePomodoroNotification falls back to Notification constructor when swRegistration is null', async () => {
  const payload = buildActivePomodoroNotification(
    'study',
    new Date(2026, 11, 6, 15, 12, 0).getTime(),
    25
  );

  const constructed = [];
  class FakeNotification {
    constructor(title, options) {
      constructed.push({ title, options });
    }
  }
  FakeNotification.permission = 'granted';

  const okResult = await showActivePomodoroNotification(payload, null, FakeNotification);
  assert.equal(okResult, true);
  assert.equal(constructed.length, 1);
  assert.equal(constructed[0].title, payload.title);
  assert.equal('actions' in constructed[0].options, false);
});

test('clearTaggedNotifications closes all matching ServiceWorker notifications safely', async () => {
  let closed = 0;
  let capturedFilter = null;
  const swReg = {
    async showNotification() {},
    async getNotifications(filter) {
      capturedFilter = filter;
      return [
        { close: () => { closed += 1; } },
        { close: () => { closed += 1; } },
      ];
    },
  };

  const count = await clearTaggedNotifications(swReg, 'pomodoro-active');
  assert.deepEqual(capturedFilter, { tag: 'pomodoro-active' });
  assert.equal(count, 2);
  assert.equal(closed, 2);

  assert.equal(await clearTaggedNotifications(null, 'pomodoro-active'), 0);
  assert.equal(
    await clearTaggedNotifications({ async showNotification() {} }, 'pomodoro-active'),
    0
  );
});

test('ensureNotificationPermission requests permission only when default', async () => {
  assert.equal(await ensureNotificationPermission(null), 'unsupported');

  let requested = 0;
  assert.equal(
    await ensureNotificationPermission({
      permission: 'granted',
      requestPermission: async () => {
        requested += 1;
        return 'granted';
      },
    }),
    'granted'
  );
  assert.equal(requested, 0);

  assert.equal(
    await ensureNotificationPermission({
      permission: 'denied',
      requestPermission: async () => {
        requested += 1;
        return 'granted';
      },
    }),
    'denied'
  );
  assert.equal(requested, 0);

  assert.equal(
    await ensureNotificationPermission({
      permission: 'default',
      requestPermission: async () => {
        requested += 1;
        return 'granted';
      },
    }),
    'granted'
  );
  assert.equal(requested, 1);
});
