import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_NOTIFICATION_PREFS } from '../.tmp-test/lib/notificationHelper.js';
import {
  NOTIFICATION_SOUND_URL,
  shouldPlayNotificationSound,
  shouldMuteOsNotificationForCustomSound,
  playNotificationSound,
  resetNotificationSoundState,
} from '../.tmp-test/lib/notificationSound.js';

test('NOTIFICATION_SOUND_URL and DEFAULT_NOTIFICATION_PREFS expose custom chime defaults', () => {
  assert.equal(NOTIFICATION_SOUND_URL, '/sounds/unikl-notification.wav');
  assert.equal(DEFAULT_NOTIFICATION_PREFS.soundEnabled, true);
});

test('shouldPlayNotificationSound respects legacy undefined prefs, soundEnabled toggle, and master enabled flag', () => {
  assert.equal(shouldPlayNotificationSound(undefined), true);
  assert.equal(shouldPlayNotificationSound(null), true);
  assert.equal(
    shouldPlayNotificationSound({ enabled: true, classReminders: true, taskReminders: true }),
    true
  );
  assert.equal(
    shouldPlayNotificationSound({ enabled: true, soundEnabled: true }),
    true
  );
  assert.equal(
    shouldPlayNotificationSound({ enabled: true, soundEnabled: false }),
    false
  );
  assert.equal(
    shouldPlayNotificationSound({ enabled: false, soundEnabled: true }),
    false
  );
});

test('shouldMuteOsNotificationForCustomSound mutes duplicate OS beep only when visible, enabled, and not Pomodoro ringing', () => {
  assert.equal(
    shouldMuteOsNotificationForCustomSound({
      soundEnabled: true,
      isDocumentVisible: true,
      isPomodoroRinging: false,
    }),
    true
  );
  assert.equal(
    shouldMuteOsNotificationForCustomSound({
      soundEnabled: true,
      isDocumentVisible: false,
      isPomodoroRinging: false,
    }),
    false
  );
  assert.equal(
    shouldMuteOsNotificationForCustomSound({
      soundEnabled: false,
      isDocumentVisible: true,
      isPomodoroRinging: false,
    }),
    false
  );
  assert.equal(
    shouldMuteOsNotificationForCustomSound({
      soundEnabled: true,
      isDocumentVisible: true,
      isPomodoroRinging: true,
    }),
    false
  );
});

test('playNotificationSound plays audio, debounces rapid alerts within 800ms, allows force preview, and catches rejections', async () => {
  resetNotificationSoundState();

  let playCalls = 0;
  let lastSrc = '';
  const mockAudio = {
    currentTime: 1.5,
    muted: false,
    volume: 1,
    preload: 'auto',
    async play() {
      playCalls += 1;
    },
    pause() {},
  };

  const factory = (src) => {
    lastSrc = src;
    return mockAudio;
  };

  const first = await playNotificationSound({ createAudio: factory, nowMs: 1000 });
  assert.equal(first, true);
  assert.equal(lastSrc, '/sounds/unikl-notification.wav');
  assert.equal(playCalls, 1);
  assert.equal(mockAudio.currentTime, 0);

  // Debounced within 800ms window unless force: true
  const debounced = await playNotificationSound({ createAudio: factory, nowMs: 1400 });
  assert.equal(debounced, false);
  assert.equal(playCalls, 1);

  // Forced preview bypasses debounce cleanly
  mockAudio.currentTime = 0.8;
  const forced = await playNotificationSound({ createAudio: factory, nowMs: 1450, force: true });
  assert.equal(forced, true);
  assert.equal(playCalls, 2);
  assert.equal(mockAudio.currentTime, 0);

  // Plays again normally after debounce window passes
  const afterWindow = await playNotificationSound({ createAudio: factory, nowMs: 2500 });
  assert.equal(afterWindow, true);
  assert.equal(playCalls, 3);

  // Autoplay block / rejected promise fails softly
  resetNotificationSoundState();
  const blocked = await playNotificationSound({
    createAudio: () => ({
      currentTime: 0,
      async play() {
        throw new Error('NotAllowedError');
      },
    }),
    nowMs: 5000,
    force: true,
  });
  assert.equal(blocked, false);
});
