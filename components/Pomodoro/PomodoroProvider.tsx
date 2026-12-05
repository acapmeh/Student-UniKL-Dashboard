'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  advancePhase,
  clampMinutes,
  createDefaultPomodoroState,
  DEFAULT_POMODORO_SETTINGS,
  getLocalDayKey,
  getPhaseDurationMs,
  getRemainingMs,
  PomodoroPhase,
  PomodoroSettings,
  PomodoroState,
  rollDailyStats,
} from '@/lib/pomodoroHelper';
import { deliverBrowserNotification } from '@/lib/notificationHelper';
import { storage, STORAGE_KEYS } from '@/lib/storage';

export interface PomodoroContextValue {
  phase: PomodoroPhase;
  status: 'idle' | 'running' | 'paused';
  remainingMs: number;
  studyMinutes: number;
  breakMinutes: number;
  completedToday: number;
  setStudyMinutes: (minutes: number) => void;
  setBreakMinutes: (minutes: number) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
}

const DEFAULT_POMODORO_VALUE: PomodoroContextValue = {
  phase: 'study',
  status: 'idle',
  remainingMs: DEFAULT_POMODORO_SETTINGS.studyMinutes * 60 * 1000,
  studyMinutes: DEFAULT_POMODORO_SETTINGS.studyMinutes,
  breakMinutes: DEFAULT_POMODORO_SETTINGS.breakMinutes,
  completedToday: 0,
  setStudyMinutes: () => {},
  setBreakMinutes: () => {},
  start: () => {},
  pause: () => {},
  resume: () => {},
  reset: () => {},
  skip: () => {},
};

const PomodoroContext = createContext<PomodoroContextValue>(DEFAULT_POMODORO_VALUE);

function sanitizeSettings(raw: unknown): PomodoroSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_POMODORO_SETTINGS;
  }
  const obj = raw as Partial<PomodoroSettings>;
  return {
    studyMinutes: clampMinutes('study', Number(obj.studyMinutes)),
    breakMinutes: clampMinutes('break', Number(obj.breakMinutes)),
  };
}

function sanitizeState(raw: unknown, now: Date): PomodoroState {
  const fallback = createDefaultPomodoroState(now);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const obj = raw as Partial<PomodoroState>;
  const phase: PomodoroPhase = obj.phase === 'break' ? 'break' : 'study';
  const status: PomodoroState['status'] =
    obj.status === 'running' || obj.status === 'paused' ? obj.status : 'idle';
  const phaseEndsAt =
    typeof obj.phaseEndsAt === 'number' && Number.isFinite(obj.phaseEndsAt)
      ? obj.phaseEndsAt
      : null;
  const remainingMsWhenPaused =
    typeof obj.remainingMsWhenPaused === 'number' && Number.isFinite(obj.remainingMsWhenPaused)
      ? Math.max(0, obj.remainingMsWhenPaused)
      : null;
  const completedToday =
    typeof obj.completedToday === 'number' && Number.isFinite(obj.completedToday) && obj.completedToday >= 0
      ? Math.floor(obj.completedToday)
      : 0;
  const dayKey = typeof obj.dayKey === 'string' && obj.dayKey ? obj.dayKey : getLocalDayKey(now);

  const normalized: PomodoroState = {
    phase,
    status: status === 'running' && phaseEndsAt === null ? 'idle' : status,
    phaseEndsAt,
    remainingMsWhenPaused,
    completedToday,
    dayKey,
  };

  return rollDailyStats(normalized, now);
}

function playPhaseChime(): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const scheduleTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(0.16, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    scheduleTone(523.25, 0, 0.32); // C5
    scheduleTone(659.25, 0.16, 0.45); // E5

    window.setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // Ignore close error
      }
    }, 1000);
  } catch {
    // Web Audio API unavailable or blocked by autoplay policy
  }
}

async function sendPhaseNotification(
  completedPhase: PomodoroPhase,
  settings: PomodoroSettings,
  nowMs: number
): Promise<void> {
  try {
    if (typeof window === 'undefined') return;
    const notificationApi = 'Notification' in window ? window.Notification : null;
    let swRegistration = null;
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof navigator.serviceWorker.getRegistration === 'function'
    ) {
      swRegistration = await navigator.serviceWorker.getRegistration();
    }

    const title =
      completedPhase === 'study' ? 'Study session complete!' : 'Break time is over!';
    const body =
      completedPhase === 'study'
        ? `Great focus! Time for a ${settings.breakMinutes}-minute break.`
        : `Ready for another ${settings.studyMinutes}-minute study session?`;

    await deliverBrowserNotification(
      {
        id: 'pomodoro-' + nowMs,
        dedupeKey: 'pomodoro-' + nowMs,
        kind: 'pomodoro_phase',
        category: 'pomodoro',
        title,
        body,
        route: '/pomodoro/',
        priority: 'info',
        timestamp: nowMs,
      },
      swRegistration,
      notificationApi
    );
  } catch {
    // Notification delivery is best-effort
  }
}

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<PomodoroSettings>(DEFAULT_POMODORO_SETTINGS);
  const [state, setState] = useState<PomodoroState>(() => ({
    phase: 'study',
    status: 'idle',
    phaseEndsAt: null,
    remainingMsWhenPaused: null,
    completedToday: 0,
    dayKey: '',
  }));
  const [nowMs, setNowMs] = useState<number>(() => 0);
  const [hydrated, setHydrated] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastCompletedEndRef = useRef<number | null>(null);

  useEffect(() => {
    const now = new Date();
    const currentMs = now.getTime();
    const rawSettings = storage.get<PomodoroSettings>(
      STORAGE_KEYS.POMODORO_SETTINGS,
      DEFAULT_POMODORO_SETTINGS
    );
    const loadedSettings = sanitizeSettings(rawSettings);

    const rawState = storage.get<PomodoroState>(
      STORAGE_KEYS.POMODORO_STATE,
      createDefaultPomodoroState(now)
    );
    let loadedState = sanitizeState(rawState, now);

    // If a persisted running phase already expired while the app was closed,
    // advance cleanly to the next phase in idle so the user isn't dropped mid-break hours later.
    if (
      loadedState.status === 'running' &&
      loadedState.phaseEndsAt !== null &&
      currentMs >= loadedState.phaseEndsAt
    ) {
      loadedState = advancePhase(loadedState, loadedSettings, currentMs, false);
      storage.set(STORAGE_KEYS.POMODORO_STATE, loadedState);
    }

    setSettings(loadedSettings);
    setState(loadedState);
    setNowMs(currentMs);
    setHydrated(true);
  }, []);

  const persistState = useCallback((next: PomodoroState) => {
    setState(next);
    if (typeof window !== 'undefined') {
      storage.set(STORAGE_KEYS.POMODORO_STATE, next);
    }
  }, []);

  const persistSettings = useCallback((next: PomodoroSettings) => {
    setSettings(next);
    if (typeof window !== 'undefined') {
      storage.set(STORAGE_KEYS.POMODORO_SETTINGS, next);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || state.status !== 'running') {
      return;
    }

    const tick = () => {
      const currentMs = Date.now();
      const currentState = stateRef.current;
      const currentSettings = settingsRef.current;

      setNowMs(currentMs);

      if (
        currentState.status === 'running' &&
        currentState.phaseEndsAt !== null &&
        currentMs >= currentState.phaseEndsAt &&
        lastCompletedEndRef.current !== currentState.phaseEndsAt
      ) {
        lastCompletedEndRef.current = currentState.phaseEndsAt;
        const completedPhase = currentState.phase;
        const nextState = advancePhase(currentState, currentSettings, currentMs, true);
        persistState(nextState);
        playPhaseChime();
        void sendPhaseNotification(completedPhase, currentSettings, currentMs);
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hydrated, state.status, persistState]);

  const setStudyMinutes = useCallback(
    (minutes: number) => {
      const clamped = clampMinutes('study', minutes);
      const next = { ...settingsRef.current, studyMinutes: clamped };
      persistSettings(next);
    },
    [persistSettings]
  );

  const setBreakMinutes = useCallback(
    (minutes: number) => {
      const clamped = clampMinutes('break', minutes);
      const next = { ...settingsRef.current, breakMinutes: clamped };
      persistSettings(next);
    },
    [persistSettings]
  );

  const start = useCallback(() => {
    const now = new Date();
    const currentMs = now.getTime();
    const rolled = rollDailyStats(stateRef.current, now);
    const durationMs = getPhaseDurationMs(rolled.phase, settingsRef.current);
    lastCompletedEndRef.current = null;
    setNowMs(currentMs);
    persistState({
      ...rolled,
      status: 'running',
      phaseEndsAt: currentMs + durationMs,
      remainingMsWhenPaused: null,
    });
  }, [persistState]);

  const pause = useCallback(() => {
    const currentState = stateRef.current;
    if (currentState.status !== 'running') return;
    const currentMs = Date.now();
    const remaining = getRemainingMs(currentState, settingsRef.current, currentMs);
    setNowMs(currentMs);
    persistState({
      ...currentState,
      status: 'paused',
      phaseEndsAt: null,
      remainingMsWhenPaused: remaining,
    });
  }, [persistState]);

  const resume = useCallback(() => {
    const now = new Date();
    const currentMs = now.getTime();
    const currentState = rollDailyStats(stateRef.current, now);
    if (currentState.status !== 'paused') return;
    const remaining = getRemainingMs(currentState, settingsRef.current, currentMs);
    const duration = remaining > 0 ? remaining : getPhaseDurationMs(currentState.phase, settingsRef.current);
    lastCompletedEndRef.current = null;
    setNowMs(currentMs);
    persistState({
      ...currentState,
      status: 'running',
      phaseEndsAt: currentMs + duration,
      remainingMsWhenPaused: null,
    });
  }, [persistState]);

  const reset = useCallback(() => {
    const now = new Date();
    const rolled = rollDailyStats(stateRef.current, now);
    lastCompletedEndRef.current = null;
    setNowMs(now.getTime());
    persistState({
      ...rolled,
      status: 'idle',
      phaseEndsAt: null,
      remainingMsWhenPaused: null,
    });
  }, [persistState]);

  const skip = useCallback(() => {
    const now = new Date();
    const rolled = rollDailyStats(stateRef.current, now);
    const nextPhase: PomodoroPhase = rolled.phase === 'study' ? 'break' : 'study';
    lastCompletedEndRef.current = null;
    setNowMs(now.getTime());
    persistState({
      ...rolled,
      phase: nextPhase,
      status: 'idle',
      phaseEndsAt: null,
      remainingMsWhenPaused: null,
    });
  }, [persistState]);

  const remainingMs = useMemo(() => {
    return getRemainingMs(state, settings, nowMs);
  }, [state, settings, nowMs]);

  const value = useMemo<PomodoroContextValue>(
    () => ({
      phase: state.phase,
      status: state.status,
      remainingMs,
      studyMinutes: settings.studyMinutes,
      breakMinutes: settings.breakMinutes,
      completedToday: state.completedToday,
      setStudyMinutes,
      setBreakMinutes,
      start,
      pause,
      resume,
      reset,
      skip,
    }),
    [
      state.phase,
      state.status,
      state.completedToday,
      remainingMs,
      settings.studyMinutes,
      settings.breakMinutes,
      setStudyMinutes,
      setBreakMinutes,
      start,
      pause,
      resume,
      reset,
      skip,
    ]
  );

  return <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>;
}

export function usePomodoro(): PomodoroContextValue {
  return useContext(PomodoroContext);
}
