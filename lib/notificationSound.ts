import type { NotificationPreferences } from './notificationHelper';

export const NOTIFICATION_SOUND_URL = '/sounds/unikl-notification.wav';
const PLAY_DEBOUNCE_MS = 800;

export interface NotificationAudioLike {
  currentTime: number;
  volume?: number;
  muted?: boolean;
  preload?: string;
  play: () => Promise<void> | void;
  pause?: () => void;
}

export interface PlayNotificationSoundOptions {
  force?: boolean;
  createAudio?: (src: string) => NotificationAudioLike;
  nowMs?: number;
}

let sharedAudio: NotificationAudioLike | null = null;
let lastPlayedAtMs = 0;

/**
 * Resets cached audio element and debounce state (used by unit tests).
 */
export function resetNotificationSoundState(): void {
  sharedAudio = null;
  lastPlayedAtMs = 0;
}

/**
 * Returns true if the student has notifications enabled and the custom chime enabled
 * (defaults to true for legacy saved preferences missing `soundEnabled`).
 */
export function shouldPlayNotificationSound(
  prefs?: Pick<NotificationPreferences, 'enabled' | 'soundEnabled'> | null
): boolean {
  if (!prefs) return true;
  if (prefs.enabled === false) return false;
  return prefs.soundEnabled !== false;
}

/**
 * Returns true when the OS notification should be sent with `silent: true`
 * because the foreground app is open and playing the custom UniKL chime cleanly.
 * Always keeps background/locked OS sound AND Pomodoro ringing enabled.
 */
export function shouldMuteOsNotificationForCustomSound(ctx: {
  soundEnabled: boolean;
  isDocumentVisible: boolean;
  isPomodoroRinging?: boolean;
}): boolean {
  return Boolean(ctx.soundEnabled && ctx.isDocumentVisible && !ctx.isPomodoroRinging);
}

function getDefaultAudio(src: string): NotificationAudioLike | null {
  if (typeof Audio === 'undefined') {
    return null;
  }
  if (!sharedAudio) {
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = 1;
    sharedAudio = audio;
  }
  return sharedAudio;
}

/**
 * Warms/unlocks audio playback on the user's first interaction gesture so iOS Safari
 * and Android Chrome permit playing the custom chime when scheduled reminders fire.
 */
export function unlockNotificationSound(): void {
  try {
    const audio = getDefaultAudio(NOTIFICATION_SOUND_URL);
    if (!audio) return;
    audio.muted = true;
    const playPromise = audio.play();
    const restore = () => {
      try {
        if (typeof audio.pause === 'function') {
          audio.pause();
        }
        audio.currentTime = 0;
        audio.muted = false;
      } catch {
        // Ignore cleanup errors
      }
    };
    if (playPromise && typeof playPromise.then === 'function') {
      void playPromise.then(restore).catch(restore);
    } else {
      restore();
    }
  } catch {
    // Browser blocked or Audio unsupported
  }
}

/**
 * Plays UniKL Hub's custom notification chime, debouncing rapid back-to-back calls
 * within 800ms unless `force: true` is passed (e.g. from Settings Preview Sound).
 */
export async function playNotificationSound(
  options: PlayNotificationSoundOptions = {}
): Promise<boolean> {
  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  if (!options.force && lastPlayedAtMs > 0 && nowMs - lastPlayedAtMs < PLAY_DEBOUNCE_MS) {
    return false;
  }

  try {
    const audio = options.createAudio
      ? options.createAudio(NOTIFICATION_SOUND_URL)
      : getDefaultAudio(NOTIFICATION_SOUND_URL);

    if (!audio) {
      return false;
    }

    audio.muted = false;
    audio.volume = 1;
    audio.currentTime = 0;
    lastPlayedAtMs = nowMs;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}
