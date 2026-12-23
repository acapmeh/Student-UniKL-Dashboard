'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import {
  Bell,
  Cloud,
  Download,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import {
  applyServiceWorkerUpdate,
  detectInstallPlatform,
  InstallPlatform,
  isNewBuildAvailable,
  isStandaloneDisplay,
  shouldAutoCheckForUpdate,
} from '@/lib/pwaHelper';
import {
  AlertItem,
  DEFAULT_NOTIFICATION_PREFS,
  deliverBrowserNotification,
  evaluateAllAlerts,
  NotificationPreferences,
  pruneSentNotificationKeys,
} from '@/lib/notificationHelper';
import {
  playNotificationSound,
  shouldMuteOsNotificationForCustomSound,
  shouldPlayNotificationSound,
  unlockNotificationSound,
} from '@/lib/notificationSound';
import {
  DEFAULT_CALENDAR_EVENTS,
  DEFAULT_TASKS,
  DEFAULT_TIMETABLE,
  storage,
  STORAGE_KEYS,
} from '@/lib/storage';
import { CalendarEvent, ClassEntry, TaskItem } from '@/lib/types';
import {
  flushPendingSync,
  getPendingSyncCount,
  getSyncMeta,
  syncAllEntitiesWithCloud,
  fetchVapidPublicKey,
  upsertPushSubscription,
  triggerDelayedTestPush,
} from '@/lib/cloudSync';
import {
  canSubscribeToWebPush,
  serializePushSubscription,
  urlBase64ToUint8Array,
} from '@/lib/pushHelper';
import { useAuth } from '@/components/Auth/AuthProvider';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

export type PushSubscriptionStatus =
  | 'ready'
  | 'subscribing'
  | 'needs-login'
  | 'ios-homescreen-required'
  | 'permission-needed'
  | 'permission-denied'
  | 'unsupported'
  | 'error';

export interface PwaContextType {
  isOnline: boolean;
  isInstalled: boolean;
  platform: InstallPlatform;
  canPromptInstall: boolean;
  updateAvailable: boolean;
  isCheckingUpdate: boolean;
  swReady: boolean;
  updateStatusMessage: string | null;
  notificationPermission: BrowserNotificationPermission;
  notificationPrefs: NotificationPreferences;
  pushStatus: PushSubscriptionStatus;
  pushError: string | null;
  activeAlerts: AlertItem[];
  pendingSyncCount: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  triggerInstall: () => Promise<void>;
  applyUpdate: () => void;
  checkForUpdate: (options?: { silent?: boolean }) => Promise<void>;
  openIosGuide: () => void;
  closeIosGuide: () => void;
  requestNotificationPermission: () => Promise<BrowserNotificationPermission>;
  updateNotificationPrefs: (next: Partial<NotificationPreferences>) => void;
  ensurePushSubscription: () => Promise<boolean>;
  sendBackgroundPushTest: (
    delaySeconds?: number
  ) => Promise<{ ok: boolean; message: string }>;
  previewNotificationSound: () => Promise<boolean>;
  dismissAlert: (id: string) => void;
  dismissAllAlerts: () => void;
  sendTestNotification: () => Promise<boolean>;
  syncNow: () => Promise<void>;
}

const PwaContext = createContext<PwaContextType>({
  isOnline: true,
  isInstalled: false,
  platform: 'desktop',
  canPromptInstall: false,
  updateAvailable: false,
  isCheckingUpdate: false,
  swReady: false,
  updateStatusMessage: null,
  notificationPermission: 'default',
  notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
  pushStatus: 'permission-needed',
  pushError: null,
  activeAlerts: [],
  pendingSyncCount: 0,
  isSyncing: false,
  lastSyncedAt: null,
  syncError: null,
  triggerInstall: async () => {},
  applyUpdate: () => {},
  checkForUpdate: async () => {},
  openIosGuide: () => {},
  closeIosGuide: () => {},
  requestNotificationPermission: async () => 'default',
  updateNotificationPrefs: () => {},
  ensurePushSubscription: async () => false,
  sendBackgroundPushTest: async () => ({
    ok: false,
    message: 'Background push unavailable.',
  }),
  previewNotificationSound: async () => false,
  dismissAlert: () => {},
  dismissAllAlerts: () => {},
  sendTestNotification: async () => false,
  syncNow: async () => {},
});

export const usePwa = () => useContext(PwaContext);

const AUTO_UPDATE_INTERVAL_MS = 10 * 60 * 1000;
const AUTO_UPDATE_THROTTLE_MS = 60 * 1000;
const NOTIFICATION_TICK_MS = 30 * 1000;

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [isOnline, setIsOnline] = useState(true);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>('desktop');
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [swReady, setSwReady] = useState(false);
  const [updateStatusMessage, setUpdateStatusMessage] = useState<string | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  const [notificationPermission, setNotificationPermission] =
    useState<BrowserNotificationPermission>('default');
  const [notificationPrefs, setNotificationPrefs] =
    useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);
  const [pushStatus, setPushStatus] =
    useState<PushSubscriptionStatus>('permission-needed');
  const [pushError, setPushError] = useState<string | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<AlertItem[]>([]);

  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadOnControllerChangeRef = useRef(false);
  const currentBuildIdRef = useRef<string | null>(null);
  const lastUpdateCheckRef = useRef<number>(0);

  const refreshSyncState = useCallback(() => {
    setPendingSyncCount(getPendingSyncCount());
    const meta = getSyncMeta();
    setLastSyncedAt(meta.lastSyncedAt ?? null);
    setSyncError(meta.lastError ?? null);
  }, []);

  const syncNow = useCallback(async () => {
    if (!user?.id || typeof navigator === 'undefined' || !navigator.onLine) {
      refreshSyncState();
      return;
    }

    setIsSyncing(true);
    try {
      const pendingBefore = getPendingSyncCount();
      if (pendingBefore > 0) {
        await flushPendingSync(user.id);
      } else {
        await syncAllEntitiesWithCloud(user.id);
      }
    } finally {
      setIsSyncing(false);
      refreshSyncState();
    }
  }, [user?.id, refreshSyncState]);

  const checkForUpdate = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!silent) {
          setUpdateStatusMessage('Offline — reconnect to check for updates.');
        }
        return;
      }

      lastUpdateCheckRef.current = Date.now();
      if (!silent) {
        setIsCheckingUpdate(true);
        setUpdateStatusMessage(null);
      }

      try {
        let detectedNew = false;

        if ('serviceWorker' in navigator) {
          const reg =
            registrationRef.current ||
            (await navigator.serviceWorker.getRegistration('/'));
          if (reg) {
            registrationRef.current = reg;
            await reg.update();

            if (reg.waiting && navigator.serviceWorker.controller) {
              setWaitingWorker(reg.waiting);
              setUpdateAvailable(true);
              setDismissedUpdateBanner(false);
              detectedNew = true;
            }
          }
        }

        // Also check /version.json (bypassing HTTP & SW caches) so static-export deploys trigger immediately
        try {
          const res = await fetch(`/version.json?t=${Date.now()}`, {
            cache: 'no-store',
          });
          if (res.ok) {
            const payload = (await res.json()) as { buildId?: string };
            if (!currentBuildIdRef.current && payload.buildId) {
              currentBuildIdRef.current = payload.buildId;
            } else if (isNewBuildAvailable(currentBuildIdRef.current, payload.buildId)) {
              detectedNew = true;
              setUpdateAvailable(true);
              setDismissedUpdateBanner(false);
            }
          }
        } catch {
          // Ignore version.json check failure in local dev / offline
        }

        if (!silent) {
          setUpdateStatusMessage(
            detectedNew
              ? 'New version ready — tap Refresh to update.'
              : 'Dashboard is up to date.'
          );
        }
      } catch {
        if (!silent) {
          setUpdateStatusMessage('Unable to check for updates right now.');
        }
      } finally {
        if (!silent) {
          setIsCheckingUpdate(false);
        }
      }
    },
    []
  );

  const runNotificationEvaluation = useCallback(async () => {
    if (typeof window === 'undefined') return;

    const prefs = storage.get<NotificationPreferences>(
      STORAGE_KEYS.NOTIFICATION_PREFS,
      DEFAULT_NOTIFICATION_PREFS
    );
    setNotificationPrefs(prefs);

    const classes = storage.get<ClassEntry[]>(
      STORAGE_KEYS.TIMETABLE,
      DEFAULT_TIMETABLE
    );
    const tasks = storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS);
    const events = storage.get<CalendarEvent[]>(
      STORAGE_KEYS.CALENDAR_EVENTS,
      DEFAULT_CALENDAR_EVENTS
    );
    const now = new Date();
    const nowMs = now.getTime();

    const sentRecord = pruneSentNotificationKeys(
      storage.get<Record<string, number>>(STORAGE_KEYS.NOTIFICATION_SENT, {}),
      nowMs
    );
    const sentSet = new Set(Object.keys(sentRecord));

    const dueAlerts = evaluateAllAlerts(classes, tasks, now, sentSet, prefs, events);
    if (dueAlerts.length === 0) return;

    const updatedSent = { ...sentRecord };
    for (const alert of dueAlerts) {
      updatedSent[alert.dedupeKey] = nowMs;
    }
    storage.set(STORAGE_KEYS.NOTIFICATION_SENT, updatedSent);

    setActiveAlerts((prev) => {
      const existingIds = new Set(prev.map((a) => a.id));
      const fresh = dueAlerts.filter((a) => !existingIds.has(a.id));
      return [...fresh, ...prev].slice(0, 6);
    });

    const notifApi = typeof Notification !== 'undefined' ? Notification : null;
    const soundAllowed = shouldPlayNotificationSound(prefs);
    const isVisible =
      typeof document !== 'undefined' && document.visibilityState === 'visible';
    if (soundAllowed && isVisible) {
      void playNotificationSound();
    }
    const muteOs = shouldMuteOsNotificationForCustomSound({
      soundEnabled: soundAllowed,
      isDocumentVisible: isVisible,
      isPomodoroRinging: false,
    });

    for (const alert of dueAlerts) {
      try {
        await deliverBrowserNotification(alert, registrationRef.current, notifApi, {
          silent: muteOs,
        });
      } catch {
        // Ignore browser notification errors cleanly; in-app alert remains visible
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);
    setPlatform(
      detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints || 0)
    );
    setNotificationPrefs(
      storage.get<NotificationPreferences>(
        STORAGE_KEYS.NOTIFICATION_PREFS,
        DEFAULT_NOTIFICATION_PREFS
      )
    );
    if (typeof Notification !== 'undefined') {
      setNotificationPermission(Notification.permission);
    } else {
      setNotificationPermission('unsupported');
    }
    refreshSyncState();

    // Capture baseline build ID for deployment auto-update detection
    fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { buildId?: string } | null) => {
        if (data?.buildId) {
          currentBuildIdRef.current = data.buildId;
        }
      })
      .catch(() => {});

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const navWithStandalone = navigator as Navigator & { standalone?: boolean };
    const syncStandaloneState = () => {
      setIsInstalled(
        isStandaloneDisplay(standaloneQuery.matches, navWithStandalone.standalone)
      );
    };
    syncStandaloneState();

    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
      if (
        shouldAutoCheckForUpdate(
          lastUpdateCheckRef.current,
          Date.now(),
          true,
          AUTO_UPDATE_THROTTLE_MS
        )
      ) {
        void checkForUpdate({ silent: true });
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      refreshSyncState();
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      if (
        shouldAutoCheckForUpdate(
          lastUpdateCheckRef.current,
          Date.now(),
          navigator.onLine,
          AUTO_UPDATE_THROTTLE_MS
        )
      ) {
        void checkForUpdate({ silent: true });
      }
      void runNotificationEvaluation();
      if (navigator.onLine && getPendingSyncCount() > 0) {
        void syncNow();
      }
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallGuideOpen(false);
    };

    const handleStorageUpdate = () => {
      refreshSyncState();
      void runNotificationEvaluation();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('dashboard_storage_update', handleStorageUpdate);
    window.addEventListener('unikl_sync_state_change', refreshSyncState);
    standaloneQuery.addEventListener('change', syncStandaloneState);

    let cleanupSwListener: (() => void) | undefined;

    if ('serviceWorker' in navigator) {
      const handleControllerChange = () => {
        if (reloadOnControllerChangeRef.current) {
          reloadOnControllerChangeRef.current = false;
          window.location.reload();
        }
      };

      navigator.serviceWorker.addEventListener(
        'controllerchange',
        handleControllerChange
      );

      navigator.serviceWorker.ready
        .then(() => {
          setSwReady(true);
        })
        .catch(() => {});

      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          registrationRef.current = reg;

          if (reg.waiting && navigator.serviceWorker.controller) {
            setWaitingWorker(reg.waiting);
            setUpdateAvailable(true);
          }

          const handleUpdateFound = () => {
            const installing = reg.installing;
            if (!installing) return;

            installing.addEventListener('statechange', () => {
              if (
                installing.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                setWaitingWorker(installing);
                setUpdateAvailable(true);
                setDismissedUpdateBanner(false);
              }
            });
          };

          reg.addEventListener('updatefound', handleUpdateFound);
          cleanupSwListener = () => {
            reg.removeEventListener('updatefound', handleUpdateFound);
          };

          if (navigator.onLine) {
            void checkForUpdate({ silent: true });
          }
        })
        .catch((err) => {
          console.warn('Service Worker registration failed:', err);
        });

      const updateIntervalId = window.setInterval(() => {
        if (
          shouldAutoCheckForUpdate(
            lastUpdateCheckRef.current,
            Date.now(),
            navigator.onLine,
            AUTO_UPDATE_THROTTLE_MS
          )
        ) {
          void checkForUpdate({ silent: true });
        }
      }, AUTO_UPDATE_INTERVAL_MS);

      const notifIntervalId = window.setInterval(() => {
        void runNotificationEvaluation();
      }, NOTIFICATION_TICK_MS);

      void runNotificationEvaluation();

      return () => {
        window.clearInterval(updateIntervalId);
        window.clearInterval(notifIntervalId);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('focus', handleVisibilityOrFocus);
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        window.removeEventListener(
          'beforeinstallprompt',
          handleBeforeInstallPrompt
        );
        window.removeEventListener('appinstalled', handleAppInstalled);
        window.removeEventListener('dashboard_storage_update', handleStorageUpdate);
        window.removeEventListener('unikl_sync_state_change', refreshSyncState);
        standaloneQuery.removeEventListener('change', syncStandaloneState);
        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          handleControllerChange
        );
        if (cleanupSwListener) cleanupSwListener();
      };
    }

    const notifIntervalId = window.setInterval(() => {
      void runNotificationEvaluation();
    }, NOTIFICATION_TICK_MS);
    void runNotificationEvaluation();

    return () => {
      window.clearInterval(notifIntervalId);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('dashboard_storage_update', handleStorageUpdate);
      window.removeEventListener('unikl_sync_state_change', refreshSyncState);
      standaloneQuery.removeEventListener('change', syncStandaloneState);
    };
  }, [checkForUpdate, refreshSyncState, runNotificationEvaluation, syncNow]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleUnlock = () => {
      unlockNotificationSound();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwPushMessage = (event: MessageEvent) => {
      if (
        event.data &&
        event.data.type === 'UNIKL_PUSH_RECEIVED' &&
        event.data.tag !== 'pomodoro-ringing'
      ) {
        const latestPrefs = storage.get<NotificationPreferences>(
          STORAGE_KEYS.NOTIFICATION_PREFS,
          DEFAULT_NOTIFICATION_PREFS
        );
        if (shouldPlayNotificationSound(latestPrefs)) {
          void playNotificationSound();
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwPushMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwPushMessage);
    };
  }, []);

  useEffect(() => {
    if (user?.id && isOnline && pendingSyncCount > 0) {
      void syncNow();
    }
  }, [user?.id, isOnline, pendingSyncCount, syncNow]);

  useEffect(() => {
    if (!installGuideOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInstallGuideOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [installGuideOpen]);

  const triggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }

    setInstallGuideOpen(true);
  };

  const applyUpdate = () => {
    const reg = registrationRef.current;
    const applied = applyServiceWorkerUpdate(
      waitingWorker ? { waiting: waitingWorker } : reg
    );
    if (applied) {
      reloadOnControllerChangeRef.current = true;
      return;
    }
    window.location.reload();
  };

  const requestNotificationPermission = async (): Promise<BrowserNotificationPermission> => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      setPushStatus('unsupported');
      return 'unsupported';
    }
    const result = await Notification.requestPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      void runNotificationEvaluation();
      void ensurePushSubscription(notificationPrefs);
    } else if (result === 'denied') {
      setPushStatus('permission-denied');
    }
    return result;
  };

  const ensurePushSubscription = useCallback(
    async (prefsOverride?: NotificationPreferences): Promise<boolean> => {
      if (typeof window === 'undefined') return false;

      const currentPermission: BrowserNotificationPermission =
        typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
      setNotificationPermission(currentPermission);

      const detectedPlatform = detectInstallPlatform(
        navigator.userAgent,
        navigator.maxTouchPoints || 0
      );
      const standalone = isStandaloneDisplay(
        window.matchMedia('(display-mode: standalone)').matches,
        (navigator as Navigator & { standalone?: boolean }).standalone
      );
      const capability = canSubscribeToWebPush({
        hasServiceWorker: 'serviceWorker' in navigator,
        hasPushManager: 'PushManager' in window,
        permission: currentPermission,
        isStandalone: standalone,
        platform: detectedPlatform,
      });

      if (capability.reason !== 'ready') {
        setPushStatus(capability.reason);
        setPushError(null);
        return false;
      }

      if (!user?.id) {
        setPushStatus('needs-login');
        setPushError(null);
        return false;
      }

      if (!navigator.onLine) {
        return false;
      }

      setPushStatus('subscribing');
      setPushError(null);

      try {
        const reg =
          registrationRef.current || (await navigator.serviceWorker.ready);
        if (!reg || !reg.pushManager) {
          setPushStatus('unsupported');
          return false;
        }
        registrationRef.current = reg;

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          const publicKey = await fetchVapidPublicKey();
          if (!publicKey) {
            setPushStatus('error');
            setPushError('Could not load Web Push server key.');
            return false;
          }
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }

        const serialized = serializePushSubscription(sub);
        if (!serialized) {
          setPushStatus('error');
          setPushError('Invalid push subscription returned by browser.');
          return false;
        }

        const ok = await upsertPushSubscription(user.id, serialized, {
          platform: detectedPlatform,
          userAgent: navigator.userAgent,
          prefs: prefsOverride || notificationPrefs,
        });
        if (!ok) {
          setPushStatus('error');
          setPushError('Failed to save push subscription to cloud.');
          return false;
        }

        setPushStatus('ready');
        setPushError(null);
        return true;
      } catch (err) {
        setPushStatus('error');
        setPushError(
          err instanceof Error ? err.message : 'Unable to enable background push.'
        );
        return false;
      }
    },
    [user?.id, notificationPrefs]
  );

  useEffect(() => {
    void ensurePushSubscription();
  }, [ensurePushSubscription, swReady, notificationPermission, isOnline]);

  const sendBackgroundPushTest = useCallback(
    async (delaySeconds = 5): Promise<{ ok: boolean; message: string }> => {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await requestNotificationPermission();
      }
      const subscribed = await ensurePushSubscription();
      if (!subscribed) {
        if (!user?.id) {
          return {
            ok: false,
            message: 'Sign in with your UniKL account first to send a lock-screen push test.',
          };
        }
        return {
          ok: false,
          message:
            pushError || 'Enable notifications first (and install app on iPhone Home Screen).',
        };
      }

      const res = await triggerDelayedTestPush(delaySeconds);
      if (res.ok) {
        if (res.scheduled) {
          return {
            ok: true,
            message: `Scheduled! Lock your phone now — high-priority push will fire in ${delaySeconds}s to ${res.subscriptionCount} device${res.subscriptionCount === 1 ? '' : 's'}.`,
          };
        }
        return {
          ok: true,
          message: `Push sent to ${res.sent} device${res.sent === 1 ? '' : 's'}! Check your top notification bar.`,
        };
      }
      return {
        ok: false,
        message: res.error || 'Could not deliver background push.',
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ensurePushSubscription, pushError, user?.id]
  );

  const updateNotificationPrefs = (next: Partial<NotificationPreferences>) => {
    const merged: NotificationPreferences = {
      ...notificationPrefs,
      ...next,
    };
    setNotificationPrefs(merged);
    storage.set(STORAGE_KEYS.NOTIFICATION_PREFS, merged);
    void runNotificationEvaluation();
    void ensurePushSubscription(merged);
  };

  const dismissAlert = (id: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const dismissAllAlerts = () => {
    setActiveAlerts([]);
  };

  const sendTestNotification = async (): Promise<boolean> => {
    unlockNotificationSound();
    const testAlert: AlertItem = {
      id: `test-${Date.now()}`,
      dedupeKey: `test:${Date.now()}`,
      kind: 'class_30m',
      category: 'class',
      title: 'UniKL Hub Notifications Active',
      body: 'You will receive alerts 30m & 10m before classes and 3d / 1d / today before deadlines.',
      route: '/timetable/',
      priority: 'info',
      timestamp: Date.now(),
    };

    setActiveAlerts((prev) => [testAlert, ...prev].slice(0, 6));
    const latestPrefs = storage.get<NotificationPreferences>(
      STORAGE_KEYS.NOTIFICATION_PREFS,
      DEFAULT_NOTIFICATION_PREFS
    );
    const soundAllowed = shouldPlayNotificationSound(latestPrefs);
    const isVisible =
      typeof document !== 'undefined' && document.visibilityState === 'visible';
    if (soundAllowed) {
      void playNotificationSound({ force: true });
    }
    const muteOs = shouldMuteOsNotificationForCustomSound({
      soundEnabled: soundAllowed,
      isDocumentVisible: isVisible,
      isPomodoroRinging: false,
    });

    const notifApi = typeof Notification !== 'undefined' ? Notification : null;
    try {
      return await deliverBrowserNotification(
        testAlert,
        registrationRef.current,
        notifApi,
        { silent: muteOs }
      );
    } catch {
      return false;
    }
  };

  const previewNotificationSound = async (): Promise<boolean> => {
    unlockNotificationSound();
    return playNotificationSound({ force: true });
  };

  const openIosGuide = () => setInstallGuideOpen(true);
  const closeIosGuide = () => setInstallGuideOpen(false);

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        isInstalled,
        platform,
        canPromptInstall: Boolean(deferredPrompt),
        updateAvailable,
        isCheckingUpdate,
        swReady,
        updateStatusMessage,
        notificationPermission,
        notificationPrefs,
        pushStatus,
        pushError,
        activeAlerts,
        pendingSyncCount,
        isSyncing,
        lastSyncedAt,
        syncError,
        triggerInstall,
        applyUpdate,
        checkForUpdate,
        openIosGuide,
        closeIosGuide,
        requestNotificationPermission,
        updateNotificationPrefs,
        ensurePushSubscription,
        sendBackgroundPushTest,
        previewNotificationSound,
        dismissAlert,
        dismissAllAlerts,
        sendTestNotification,
        syncNow,
      }}
    >
      {children}

      {/* Offline & Pending Sync Indicator Pill */}
      {(!isOnline || isSyncing || pendingSyncCount > 0) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(var(--mobile-bottom-nav-height)+0.75rem+var(--safe-bottom))] lg:bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-4 lg:left-[19.5rem] z-40 max-w-[calc(100vw-2rem)] flex items-center gap-2 px-3.5 py-2 rounded-full bg-card/95 backdrop-blur-md border border-amber-500/45 text-fg shadow-lg text-xs font-bold"
        >
          {!isOnline ? (
            <>
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
              <WifiOff size={14} className="text-amber-500 shrink-0" />
              <span className="truncate">
                {pendingSyncCount > 0
                  ? `Offline Mode • ${pendingSyncCount} edit${pendingSyncCount > 1 ? 's' : ''} queued`
                  : 'Offline Mode • Using saved local data'}
              </span>
            </>
          ) : isSyncing ? (
            <>
              <RefreshCw size={14} className="text-accent animate-spin shrink-0" />
              <span className="truncate">Syncing offline changes...</span>
            </>
          ) : (
            <>
              <Cloud size={14} className="text-amber-500 shrink-0" />
              <span className="truncate">
                {pendingSyncCount} offline change{pendingSyncCount > 1 ? 's' : ''} pending
              </span>
              <button
                type="button"
                onClick={() => void syncNow()}
                className="px-2 py-0.5 rounded-full bg-accent text-accent-fg text-[11px] font-black cursor-pointer"
              >
                Sync
              </button>
            </>
          )}
        </div>
      )}

      {/* In-App Class & Assignment Alert Stack */}
      {activeAlerts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed mobile-safe-top-toast lg:top-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96 space-y-2 pointer-events-none"
        >
          {activeAlerts.slice(0, 3).map((alert) => (
            <div
              key={alert.id}
              role="alert"
              className={`pointer-events-auto p-3.5 rounded-2xl bg-card/95 backdrop-blur-md border shadow-2xl flex items-start justify-between gap-3 ${
                alert.priority === 'urgent'
                  ? 'border-amber-500/60'
                  : 'border-accent/45'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-accent/20 text-accent flex items-center justify-center shrink-0 mt-0.5">
                  <Bell size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-fg leading-snug break-words">
                    {alert.title}
                  </p>
                  <p className="text-[11px] text-muted mt-0.5 leading-snug break-words">
                    {alert.body}
                  </p>
                  <Link
                    href={alert.route}
                    onClick={() => dismissAlert(alert.id)}
                    className="inline-block mt-1.5 text-[11px] font-bold text-accent hover:underline"
                  >
                    {alert.category === 'class' ? 'Open Timetable →' : 'View Tasks →'}
                  </Link>
                </div>
              </div>

              <button
                type="button"
                onClick={() => dismissAlert(alert.id)}
                aria-label="Dismiss alert"
                className="p-1 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer shrink-0"
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* App Update Banner */}
      {updateAvailable && !dismissedUpdateBanner && (
        <div
          role="alert"
          className="fixed bottom-[calc(var(--mobile-bottom-nav-height)+0.75rem+var(--safe-bottom))] lg:bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 z-50 w-[calc(100vw-2rem)] sm:w-auto max-w-sm p-3.5 rounded-2xl bg-card border border-accent/50 shadow-2xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-accent/20 text-accent flex items-center justify-center shrink-0">
              <RefreshCw size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-fg truncate">
                New dashboard update available
              </p>
              <p className="text-[11px] text-muted truncate">
                Refresh to load the latest features
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={applyUpdate}
              className="px-3 py-1.5 rounded-xl bg-accent hover:opacity-90 text-accent-fg text-xs font-black transition-opacity cursor-pointer"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setDismissedUpdateBanner(true)}
              aria-label="Dismiss update notification"
              className="p-1.5 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* iOS / Browser Install Guide Modal */}
      {installGuideOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeIosGuide}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            className="w-full max-w-md rounded-3xl bg-card border border-border p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-accent/20 border border-accent/30 text-accent flex items-center justify-center shrink-0">
                  {platform === 'ios' ? (
                    <Smartphone size={20} />
                  ) : (
                    <Download size={20} />
                  )}
                </div>
                <div>
                  <h2
                    id="pwa-install-guide-title"
                    className="text-lg font-black text-fg leading-tight"
                  >
                    Install UniKL Hub App
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    {platform === 'ios'
                      ? 'Add to your iPhone or iPad Home Screen in 2 quick steps'
                      : 'Install for offline timetable, tasks, and CGPA access'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeIosGuide}
                aria-label="Close install guide"
                className="p-1.5 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {platform === 'ios' ? (
              <ol className="space-y-3">
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-bg border border-border">
                  <span className="w-6 h-6 rounded-full bg-accent text-accent-fg text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="text-xs sm:text-sm text-fg leading-relaxed">
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-bold text-accent">
                      <Share size={14} /> Share
                    </span>{' '}
                    button in Safari&apos;s toolbar.
                  </div>
                </li>
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-bg border border-border">
                  <span className="w-6 h-6 rounded-full bg-accent text-accent-fg text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="text-xs sm:text-sm text-fg leading-relaxed">
                    Scroll down and select{' '}
                    <span className="inline-flex items-center gap-1 font-bold text-accent">
                      <PlusSquare size={14} /> Add to Home Screen
                    </span>
                    , then tap <strong>Add</strong>.
                  </div>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3">
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-bg border border-border">
                  <span className="w-6 h-6 rounded-full bg-accent text-accent-fg text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="text-xs sm:text-sm text-fg leading-relaxed">
                    Look for the <strong>Install</strong> icon in your browser&apos;s
                    address bar (or open the browser menu).
                  </div>
                </li>
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-bg border border-border">
                  <span className="w-6 h-6 rounded-full bg-accent text-accent-fg text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="text-xs sm:text-sm text-fg leading-relaxed">
                    Select <strong>Install UniKL Student Dashboard</strong> (or{' '}
                    <strong>Add to Home Screen</strong>) to launch fullscreen
                    offline.
                  </div>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={closeIosGuide}
              className="w-full py-2.5 rounded-2xl bg-accent hover:opacity-90 text-accent-fg text-sm font-black transition-opacity cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}
