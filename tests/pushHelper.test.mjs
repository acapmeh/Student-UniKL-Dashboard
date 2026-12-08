import test from 'node:test';
import assert from 'node:assert/strict';
import {
  urlBase64ToUint8Array,
  serializePushSubscription,
  buildPushNotificationDisplayOptions,
  canSubscribeToWebPush,
} from '../.tmp-test/lib/pushHelper.js';

test('urlBase64ToUint8Array decodes URL-safe base64 strings into exact bytes', () => {
  const bytes = urlBase64ToUint8Array('SGVsbG8');
  assert.deepEqual(Array.from(bytes), [72, 101, 108, 108, 111]);

  const urlSafe = urlBase64ToUint8Array('-_8');
  assert.deepEqual(Array.from(urlSafe), [251, 255]);
});

test('serializePushSubscription extracts valid endpoint and encryption keys and rejects invalid shapes', () => {
  const fromToJson = serializePushSubscription({
    toJSON() {
      return {
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
        keys: {
          p256dh: 'BTestP256dhKeyValue',
          auth: 'TestAuthSecret',
        },
      };
    },
  });
  assert.deepEqual(fromToJson, {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
    p256dh: 'BTestP256dhKeyValue',
    auth: 'TestAuthSecret',
  });

  const fromPlain = serializePushSubscription({
    endpoint: 'https://web.push.apple.com/Q123',
    keys: { p256dh: 'p256val', auth: 'authval' },
  });
  assert.deepEqual(fromPlain, {
    endpoint: 'https://web.push.apple.com/Q123',
    p256dh: 'p256val',
    auth: 'authval',
  });

  assert.equal(serializePushSubscription(null), null);
  assert.equal(
    serializePushSubscription({
      endpoint: 'http://insecure.example/push',
      keys: { p256dh: 'a', auth: 'b' },
    }),
    null
  );
  assert.equal(
    serializePushSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: '', auth: 'b' },
    }),
    null
  );
});

test('buildPushNotificationDisplayOptions supplies safe non-silent defaults and preserves custom fields', () => {
  const fallback = buildPushNotificationDisplayOptions(null);
  assert.equal(fallback.title, 'UniKL Hub');
  assert.equal(fallback.options.icon, '/icon-192.png');
  assert.equal(fallback.options.badge, '/icon-192.png');
  assert.equal(fallback.options.tag, 'unikl-push');
  assert.equal(fallback.options.silent, false);
  assert.equal(fallback.options.renotify, true);
  assert.equal(fallback.options.requireInteraction, false);
  assert.deepEqual(fallback.options.data, { url: '/' });

  const custom = buildPushNotificationDisplayOptions({
    title: 'Study session complete!',
    body: 'Time is up! Tap to stop the alarm.',
    route: '/pomodoro/',
    tag: 'pomodoro-ringing',
    requireInteraction: true,
    renotify: true,
    silent: false,
    vibrate: [250, 100, 250],
    actions: [{ action: 'open', title: 'Open Timer' }],
  });
  assert.equal(custom.title, 'Study session complete!');
  assert.equal(custom.options.body, 'Time is up! Tap to stop the alarm.');
  assert.equal(custom.options.tag, 'pomodoro-ringing');
  assert.equal(custom.options.requireInteraction, true);
  assert.deepEqual(custom.options.vibrate, [250, 100, 250]);
  assert.deepEqual(custom.options.data, { url: '/pomodoro/' });
  assert.deepEqual(custom.options.actions, [{ action: 'open', title: 'Open Timer' }]);
});

test('canSubscribeToWebPush classifies iOS non-standalone, permissions, unsupported, and ready states', () => {
  assert.deepEqual(
    canSubscribeToWebPush({
      hasServiceWorker: true,
      hasPushManager: false,
      permission: 'default',
      isStandalone: false,
      platform: 'ios',
    }),
    { supported: false, reason: 'ios-homescreen-required' }
  );

  assert.deepEqual(
    canSubscribeToWebPush({
      hasServiceWorker: false,
      hasPushManager: false,
      permission: 'default',
      isStandalone: false,
      platform: 'android',
    }),
    { supported: false, reason: 'unsupported' }
  );

  assert.deepEqual(
    canSubscribeToWebPush({
      hasServiceWorker: true,
      hasPushManager: true,
      permission: 'denied',
      isStandalone: true,
      platform: 'android',
    }),
    { supported: true, reason: 'permission-denied' }
  );

  assert.deepEqual(
    canSubscribeToWebPush({
      hasServiceWorker: true,
      hasPushManager: true,
      permission: 'default',
      isStandalone: true,
      platform: 'android',
    }),
    { supported: true, reason: 'permission-needed' }
  );

  assert.deepEqual(
    canSubscribeToWebPush({
      hasServiceWorker: true,
      hasPushManager: true,
      permission: 'granted',
      isStandalone: true,
      platform: 'ios',
    }),
    { supported: true, reason: 'ready' }
  );
});
