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
  buildActivePomodoroNotification,
  clampMinutes,
  createDefaultPomodoroState,
  DEFAULT_POMODORO_SETTINGS,
  enterRingingState,
  getLocalDayKey,
  getPhaseDurationMs,
  getRemainingMs,
  POMODORO_ACTIVE_NOTIFICATION_TAG,
  POMODORO_RINGING_NOTIFICATION_TAG,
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
import {
  clearTaggedNotifications,
  deliverBrowserNotification,
  ensureNotificationPermission,
  showActivePomodoroNotification,
  SwNotificationHost,
} from '@/lib/notificationHelper';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import { syncPomodoroScheduleToCloud } from '@/lib/cloudSync';
import { useAuth } from '@/components/Auth/AuthProvider';
import { usePwa } from '@/components/PWA/PwaProvider';

export interface PomodoroContextValue {
  phase: PomodoroPhase;
  status: PomodoroState['status'];
  remainingMs: number;
  studyMinutes: number;
  breakMinutes: number;
  completedToday: number;
  isTestingAlarm: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  enableNotifications: () => Promise<NotificationPermission | 'unsupported'>;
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
  notificationPermission: 'unsupported',
  enableNotifications: async () => 'unsupported',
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

async function getSwRegistration(): Promise<SwNotificationHost | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    if (typeof navigator.serviceWorker.getRegistration === 'function') {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        return reg as unknown as SwNotificationHost;
      }
    }
    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 600)),
    ]);
    return (readyReg as unknown as SwNotificationHost) || null;
  } catch {
    return null;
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
    const swRegistration = await getSwRegistration();

    await clearTaggedNotifications(swRegistration, POMODORO_ACTIVE_NOTIFICATION_TAG);

    const title =
      completedPhase === 'study' ? 'Study session complete!' : 'Break time is over!';
    const body =
      completedPhase === 'study'
        ? `Time is up! Stop the alarm and start your ${settings.breakMinutes}-minute break when ready.`
        : `Break is over! Stop the alarm when ready for your next ${settings.studyMinutes}-minute study session.`;

    await deliverBrowserNotification(
      {
        id: 'pomodoro-' + nowMs,
        dedupeKey: POMODORO_RINGING_NOTIFICATION_TAG,
        kind: 'pomodoro_phase',
        category: 'pomodoro',
        title,
        body,
        route: '/pomodoro/',
        priority: 'urgent',
        timestamp: nowMs,
      },
      swRegistration,
      notificationApi,
      {
        tagOverride: POMODORO_RINGING_NOTIFICATION_TAG,
        requireInteraction: true,
        renotify: true,
      }
    );
  } catch {
    // Notification delivery is best-effort
  }
}

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { ensurePushSubscription } = usePwa();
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
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >('unsupported');

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastCompletedEndRef = useRef<number | null>(null);

  const syncActiveNotification = useCallback(
    async (
      phase: PomodoroPhase,
      phaseEndsAt: number,
      totalMinutes: number,
      requestIfDefault: boolean
    ) => {
      try {
        if (typeof window === 'undefined') return;
        const notificationApi = 'Notification' in window ? window.Notification : null;
        if (!notificationApi) {
          setNotificationPermission('unsupported');
          return;
        }
        const permission = requestIfDefault
          ? await ensureNotificationPermission(notificationApi)
          : notificationApi.permission;
        setNotificationPermission(permission);
        if (permission !== 'granted') return;

        const swRegistration = await getSwRegistration();
        const payload = buildActivePomodoroNotification(phase, phaseEndsAt, totalMinutes);
        await showActivePomodoroNotification(payload, swRegistration, notificationApi);
        void ensurePushSubscription();
      } catch {
        // Notification delivery is best-effort
      }
    },
    [ensurePushSubscription]
  );

  const clearActiveNotification = useCallback(async () => {
    const swRegistration = await getSwRegistration();
    await clearTaggedNotifications(swRegistration, POMODORO_ACTIVE_NOTIFICATION_TAG);
  }, []);

  const clearRingingNotification = useCallback(async () => {
    const swRegistration = await getSwRegistration();
    await clearTaggedNotifications(swRegistration, POMODORO_RINGING_NOTIFICATION_TAG);
  }, []);

  const enableNotifications = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    const result = await ensureNotificationPermission(window.Notification);
    setNotificationPermission(result);
    if (
      result === 'granted' &&
      stateRef.current.status === 'running' &&
      stateRef.current.phaseEndsAt !== null
    ) {
      const currentSettings = settingsRef.current;
      const totalMins =
        stateRef.current.phase === 'study'
          ? currentSettings.studyMinutes
          : currentSettings.breakMinutes;
      void syncActiveNotification(
        stateRef.current.phase,
        stateRef.current.phaseEndsAt,
        totalMins,
        false
      );
    }
    return result;
  }, [syncActiveNotification]);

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

    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(window.Notification.permission);
    } else {
      setNotificationPermission('unsupported');
    }

    setSettings(loadedSettings);
    setState(loadedState);
    setNowMs(currentMs);
    setHydrated(true);

    if (loadedState.status === 'running' && loadedState.phaseEndsAt !== null) {
      const phaseMinutes =
        loadedState.phase === 'study'
          ? loadedSettings.studyMinutes
          : loadedSettings.breakMinutes;
      void syncActiveNotification(
        loadedState.phase,
        loadedState.phaseEndsAt,
        phaseMinutes,
        false
      );
    }
  }, [syncActiveNotification]);

  const persistState = useCallback(
    (next: PomodoroState) => {
      setState(next);
      if (typeof window !== 'undefined') {
        storage.set(STORAGE_KEYS.POMODORO_STATE, next);
      }
      void syncPomodoroScheduleToCloud(user?.id, {
        phase: next.phase,
        status: next.status,
        phaseEndsAt: next.phaseEndsAt,
        studyMinutes: settingsRef.current.studyMinutes,
        breakMinutes: settingsRef.current.breakMinutes,
      });
    },
    [user?.id]
  );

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
    const nextEndsAt = currentMs + durationMs;
    const phaseMinutes =
      rolled.phase === 'study'
        ? settingsRef.current.studyMinutes
        : settingsRef.current.breakMinutes;
    lastCompletedEndRef.current = null;
    setNowMs(currentMs);
    persistState({
      ...rolled,
      status: 'running',
      phaseEndsAt: nextEndsAt,
      remainingMsWhenPaused: null,
    });
    void clearRingingNotification();
    void syncActiveNotification(rolled.phase, nextEndsAt, phaseMinutes, true);
  }, [persistState, clearRingingNotification, syncActiveNotification]);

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
    void clearActiveNotification();
  }, [persistState, clearActiveNotification]);

  const resume = useCallback(() => {
    unlockRadarAudio();
    setIsTestingAlarm(false);
    const now = new Date();
    const currentMs = now.getTime();
    const currentState = rollDailyStats(stateRef.current, now);
    if (currentState.status !== 'paused') return;
    const remaining = getRemainingMs(currentState, settingsRef.current, currentMs);
    const duration = remaining > 0 ? remaining : getPhaseDurationMs(currentState.phase, settingsRef.current);
    const nextEndsAt = currentMs + duration;
    const phaseMinutes =
      currentState.phase === 'study'
        ? settingsRef.current.studyMinutes
        : settingsRef.current.breakMinutes;
    lastCompletedEndRef.current = null;
    setNowMs(currentMs);
    persistState({
      ...currentState,
      status: 'running',
      phaseEndsAt: nextEndsAt,
      remainingMsWhenPaused: null,
    });
    void syncActiveNotification(currentState.phase, nextEndsAt, phaseMinutes, true);
  }, [persistState, syncActiveNotification]);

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
    void clearActiveNotification();
    void clearRingingNotification();
  }, [persistState, clearActiveNotification, clearRingingNotification]);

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
    void clearActiveNotification();
    void clearRingingNotification();
  }, [persistState, clearActiveNotification, clearRingingNotification]);

  const stopAlarm = useCallback(() => {
    setIsTestingAlarm(false);
    stopRadarAlarmLoop();
    const nowMsValue = Date.now();
    setNowMs(nowMsValue);
    if (stateRef.current.status === 'ringing') {
      const next = stopAlarmAndAdvance(stateRef.current, settingsRef.current, nowMsValue, false);
      persistState(next);
    }
    void clearRingingNotification();
  }, [persistState, clearRingingNotification]);

  const stopAlarmAndStartNext = useCallback(() => {
    unlockRadarAudio();
    setIsTestingAlarm(false);
    stopRadarAlarmLoop();
    const nowMsValue = Date.now();
    setNowMs(nowMsValue);
    void clearRingingNotification();
    if (stateRef.current.status === 'ringing') {
      const next = stopAlarmAndAdvance(stateRef.current, settingsRef.current, nowMsValue, true);
      persistState(next);
      if (next.phaseEndsAt !== null) {
        const nextMinutes =
          next.phase === 'study'
            ? settingsRef.current.studyMinutes
            : settingsRef.current.breakMinutes;
        void syncActiveNotification(next.phase, next.phaseEndsAt, nextMinutes, true);
      }
    }
  }, [persistState, clearRingingNotification, syncActiveNotification]);

  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('action') === 'pause') {
        if (stateRef.current.status === 'running') {
          pause();
        }
        params.delete('action');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore URL cleanup errors
    }
  }, [hydrated, pause]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'POMODORO_ACTION' && event.data.action === 'pause') {
        pause();
      }
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [pause]);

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
      notificationPermission,
      enableNotifications,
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
      notificationPermission,
      enableNotifications,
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
