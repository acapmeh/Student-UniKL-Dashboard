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
  enterRingingState,
  getLocalDayKey,
  getPhaseDurationMs,
  getRemainingMs,
  PomodoroPhase,
  PomodoroSettings,
  PomodoroState,
  rollDailyStats,
  stopAlarmAndAdvance,
} from '@/lib/pomodoroHelper';
import {
  startRadarAlarmLoop,
  stopRadarAlarmLoop,
  unlockRadarAudio,
} from '@/lib/radarAlarm';
import { deliverBrowserNotification } from '@/lib/notificationHelper';
import { storage, STORAGE_KEYS } from '@/lib/storage';

export interface PomodoroContextValue {
  phase: PomodoroPhase;
  status: PomodoroState['status'];
  remainingMs: number;
  studyMinutes: number;
  breakMinutes: number;
  completedToday: number;
  isTestingAlarm: boolean;
  setStudyMinutes: (minutes: number) => void;
  setBreakMinutes: (minutes: number) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  stopAlarm: () => void;
  stopAlarmAndStartNext: () => void;
  toggleTestAlarm: () => void;
}

const DEFAULT_POMODORO_VALUE: PomodoroContextValue = {
  phase: 'study',
  status: 'idle',
  remainingMs: DEFAULT_POMODORO_SETTINGS.studyMinutes * 60 * 1000,
  studyMinutes: DEFAULT_POMODORO_SETTINGS.studyMinutes,
  breakMinutes: DEFAULT_POMODORO_SETTINGS.breakMinutes,
  completedToday: 0,
  isTestingAlarm: false,
  setStudyMinutes: () => {},
  setBreakMinutes: () => {},
  start: () => {},
  pause: () => {},
  resume: () => {},
  reset: () => {},
  skip: () => {},
  stopAlarm: () => {},
  stopAlarmAndStartNext: () => {},
  toggleTestAlarm: () => {},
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
    obj.status === 'running' || obj.status === 'paused' || obj.status === 'ringing'
      ? obj.status
      : 'idle';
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
        ? `Time is up! Stop the alarm and start your ${settings.breakMinutes}-minute break when ready.`
        : `Break is over! Stop the alarm when ready for your next ${settings.studyMinutes}-minute study session.`;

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
  const [isTestingAlarm, setIsTestingAlarm] = useState(false);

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
        const ringingState = enterRingingState(currentState, currentMs);
        persistState(ringingState);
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

  useEffect(() => {
    if (!hydrated) return;
    if (state.status === 'ringing' || isTestingAlarm) {
      startRadarAlarmLoop();
    } else {
      stopRadarAlarmLoop();
    }
  }, [hydrated, state.status, isTestingAlarm]);

  useEffect(() => {
    return () => {
      stopRadarAlarmLoop();
    };
  }, []);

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
    unlockRadarAudio();
    setIsTestingAlarm(false);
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
    unlockRadarAudio();
    setIsTestingAlarm(false);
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
    setIsTestingAlarm(false);
    stopRadarAlarmLoop();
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
    setIsTestingAlarm(false);
    stopRadarAlarmLoop();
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

  const stopAlarm = useCallback(() => {
    setIsTestingAlarm(false);
    stopRadarAlarmLoop();
    const nowMsValue = Date.now();
    setNowMs(nowMsValue);
    if (stateRef.current.status === 'ringing') {
      const next = stopAlarmAndAdvance(stateRef.current, settingsRef.current, nowMsValue, false);
      persistState(next);
    }
  }, [persistState]);

  const stopAlarmAndStartNext = useCallback(() => {
    unlockRadarAudio();
    setIsTestingAlarm(false);
    stopRadarAlarmLoop();
    const nowMsValue = Date.now();
    setNowMs(nowMsValue);
    if (stateRef.current.status === 'ringing') {
      const next = stopAlarmAndAdvance(stateRef.current, settingsRef.current, nowMsValue, true);
      persistState(next);
    }
  }, [persistState]);

  const toggleTestAlarm = useCallback(() => {
    setIsTestingAlarm((prev) => {
      const next = !prev;
      if (next) {
        unlockRadarAudio();
      } else {
        stopRadarAlarmLoop();
      }
      return next;
    });
  }, []);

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
      isTestingAlarm,
      setStudyMinutes,
      setBreakMinutes,
      start,
      pause,
      resume,
      reset,
      skip,
      stopAlarm,
      stopAlarmAndStartNext,
      toggleTestAlarm,
    }),
    [
      state.phase,
      state.status,
      state.completedToday,
      remainingMs,
      settings.studyMinutes,
      settings.breakMinutes,
      isTestingAlarm,
      setStudyMinutes,
      setBreakMinutes,
      start,
      pause,
      resume,
      reset,
      skip,
      stopAlarm,
      stopAlarmAndStartNext,
      toggleTestAlarm,
    ]
  );

  return <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>;
}

export function usePomodoro(): PomodoroContextValue {
  return useContext(PomodoroContext);
}
