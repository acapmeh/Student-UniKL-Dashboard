export const POMODORO_LIMITS = {
  study: { min: 5, max: 90, default: 25 },
  break: { min: 1, max: 30, default: 5 },
} as const;

export type PomodoroPhase = 'study' | 'break';

export interface PomodoroSettings {
  studyMinutes: number;
  breakMinutes: number;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  status: 'idle' | 'running' | 'paused' | 'ringing';
  phaseEndsAt: number | null;
  remainingMsWhenPaused: number | null;
  completedToday: number;
  dayKey: string;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  studyMinutes: POMODORO_LIMITS.study.default,
  breakMinutes: POMODORO_LIMITS.break.default,
};

export function getLocalDayKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultPomodoroState(now: Date = new Date()): PomodoroState {
  return {
    phase: 'study',
    status: 'idle',
    phaseEndsAt: null,
    remainingMsWhenPaused: null,
    completedToday: 0,
    dayKey: getLocalDayKey(now),
  };
}

export function clampMinutes(kind: PomodoroPhase, value: number): number {
  const { min, max, default: fallback } = POMODORO_LIMITS[kind];
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value);
  return Math.max(min, Math.min(max, rounded));
}

/**
 * Maps a numeric value within [min, max] onto a 270-degree dial sweep [-135, +135],
 * where 0 deg is 12 o'clock, -90 deg is 9 o'clock, and +90 deg is 3 o'clock.
 */
export function valueToAngle(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || max <= min) {
    return -135;
  }
  const clamped = Math.max(min, Math.min(max, value));
  const ratio = (clamped - min) / (max - min);
  const angle = -135 + ratio * 270;
  return angle === 0 ? 0 : angle;
}

/**
 * Maps a dial angle in degrees (matching atan2(dx, -dy) where 0 deg is top)
 * onto [min, max] snapped to `step`, clamping smoothly at the bottom dead-zone
 * without wraparound jumps.
 */
export function angleToValue(angleDeg: number, min: number, max: number, step = 1): number {
  if (!Number.isFinite(angleDeg) || max <= min) {
    return min;
  }
  let normalized = ((angleDeg % 360) + 360) % 360;
  if (normalized > 180) {
    normalized -= 360;
  }
  const clampedAngle = Math.max(-135, Math.min(135, normalized));
  const ratio = (clampedAngle + 135) / 270;
  const raw = min + ratio * (max - min);
  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const snapped = min + Math.round((raw - min) / safeStep) * safeStep;
  const clampedValue = Math.max(min, Math.min(max, snapped));
  return clampedValue === 0 ? 0 : clampedValue;
}

export function getPhaseDurationMs(phase: PomodoroPhase, settings: PomodoroSettings): number {
  const minutes =
    phase === 'study'
      ? clampMinutes('study', settings.studyMinutes)
      : clampMinutes('break', settings.breakMinutes);
  return minutes * 60 * 1000;
}

export function getRemainingMs(
  state: PomodoroState,
  settings: PomodoroSettings,
  nowMs: number
): number {
  const fullDurationMs = getPhaseDurationMs(state.phase, settings);
  if (state.status === 'ringing') {
    return 0;
  }
  if (state.status === 'idle') {
    return fullDurationMs;
  }
  if (state.status === 'paused') {
    if (typeof state.remainingMsWhenPaused !== 'number' || !Number.isFinite(state.remainingMsWhenPaused)) {
      return fullDurationMs;
    }
    return Math.max(0, state.remainingMsWhenPaused);
  }
  if (typeof state.phaseEndsAt !== 'number' || !Number.isFinite(state.phaseEndsAt)) {
    return fullDurationMs;
  }
  return Math.max(0, state.phaseEndsAt - nowMs);
}

export function rollDailyStats(state: PomodoroState, now: Date): PomodoroState {
  const todayKey = getLocalDayKey(now);
  if (state.dayKey === todayKey) {
    return state;
  }
  return {
    ...state,
    completedToday: 0,
    dayKey: todayKey,
  };
}

export function advancePhase(
  state: PomodoroState,
  settings: PomodoroSettings,
  nowMs: number,
  autoStart = true
): PomodoroState {
  const rolled = rollDailyStats(state, new Date(nowMs));
  const nextPhase: PomodoroPhase = rolled.phase === 'study' ? 'break' : 'study';
  const nextCompletedToday =
    rolled.phase === 'study' ? rolled.completedToday + 1 : rolled.completedToday;
  const nextDurationMs = getPhaseDurationMs(nextPhase, settings);

  if (autoStart) {
    return {
      phase: nextPhase,
      status: 'running',
      phaseEndsAt: nowMs + nextDurationMs,
      remainingMsWhenPaused: null,
      completedToday: nextCompletedToday,
      dayKey: rolled.dayKey,
    };
  }

  return {
    phase: nextPhase,
    status: 'idle',
    phaseEndsAt: null,
    remainingMsWhenPaused: null,
    completedToday: nextCompletedToday,
    dayKey: rolled.dayKey,
  };
}

export function enterRingingState(
  state: PomodoroState,
  nowMs: number
): PomodoroState {
  const rolled = rollDailyStats(state, new Date(nowMs));
  const nextCompletedToday =
    rolled.phase === 'study' ? rolled.completedToday + 1 : rolled.completedToday;

  return {
    phase: rolled.phase,
    status: 'ringing',
    phaseEndsAt: null,
    remainingMsWhenPaused: 0,
    completedToday: nextCompletedToday,
    dayKey: rolled.dayKey,
  };
}

export function stopAlarmAndAdvance(
  state: PomodoroState,
  settings: PomodoroSettings,
  nowMs: number,
  startNext = false
): PomodoroState {
  const rolled = rollDailyStats(state, new Date(nowMs));
  const nextPhase: PomodoroPhase = rolled.phase === 'study' ? 'break' : 'study';
  const nextDurationMs = getPhaseDurationMs(nextPhase, settings);

  if (startNext) {
    return {
      phase: nextPhase,
      status: 'running',
      phaseEndsAt: nowMs + nextDurationMs,
      remainingMsWhenPaused: null,
      completedToday: rolled.completedToday,
      dayKey: rolled.dayKey,
    };
  }

  return {
    phase: nextPhase,
    status: 'idle',
    phaseEndsAt: null,
    remainingMsWhenPaused: null,
    completedToday: rolled.completedToday,
    dayKey: rolled.dayKey,
  };
}

export function formatMMSS(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '00:00';
  }
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export const POMODORO_ACTIVE_NOTIFICATION_TAG = 'pomodoro-active';
export const POMODORO_RINGING_NOTIFICATION_TAG = 'pomodoro-ringing';

export interface PomodoroNotificationAction {
  action: 'pause' | 'open';
  title: string;
}

export interface ActivePomodoroNotificationPayload {
  title: string;
  body: string;
  tag: string;
  route: '/pomodoro/';
  silent: boolean;
  requireInteraction: boolean;
  actions: PomodoroNotificationAction[];
}

export function formatClockTime12h(date: Date): string {
  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${period}`;
}

export function buildActivePomodoroNotification(
  phase: PomodoroPhase,
  phaseEndsAt: number,
  totalMinutes: number
): ActivePomodoroNotificationPayload {
  const endDate = new Date(phaseEndsAt);
  const endLabel = Number.isFinite(endDate.getTime()) ? formatClockTime12h(endDate) : '';
  const safeMinutes = Math.max(1, Math.round(Number.isFinite(totalMinutes) ? totalMinutes : 1));
  const phaseTitle = phase === 'study' ? 'Study in progress' : 'Break in progress';
  const durationLabel = phase === 'study' ? `${safeMinutes} min focus` : `${safeMinutes} min break`;
  const body = endLabel ? `Ends at ${endLabel} · ${durationLabel}` : durationLabel;

  return {
    title: `Pomodoro Time · ${phaseTitle}`,
    body,
    tag: POMODORO_ACTIVE_NOTIFICATION_TAG,
    route: '/pomodoro/',
    silent: false,
    requireInteraction: false,
    actions: [
      { action: 'pause', title: 'Pause' },
      { action: 'open', title: 'Open Timer' },
    ],
  };
}
