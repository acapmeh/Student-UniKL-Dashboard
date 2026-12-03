'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  Download,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import {
  detectInstallPlatform,
  InstallPlatform,
  isStandaloneDisplay,
} from '@/lib/pwaHelper';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PwaContextType {
  isOnline: boolean;
  isInstalled: boolean;
  platform: InstallPlatform;
  canPromptInstall: boolean;
  updateAvailable: boolean;
  isCheckingUpdate: boolean;
  swReady: boolean;
  updateStatusMessage: string | null;
  triggerInstall: () => Promise<void>;
  applyUpdate: () => void;
  checkForUpdate: () => Promise<void>;
  openIosGuide: () => void;
  closeIosGuide: () => void;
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
  triggerInstall: async () => {},
  applyUpdate: () => {},
  checkForUpdate: async () => {},
  openIosGuide: () => {},
  closeIosGuide: () => {},
});

export const usePwa = () => useContext(PwaContext);

export function PwaProvider({ children }: { children: React.ReactNode }) {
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

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadOnControllerChangeRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);
    setPlatform(
      detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints || 0)
    );

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const navWithStandalone = navigator as Navigator & { standalone?: boolean };
    const syncStandaloneState = () => {
      setIsInstalled(
        isStandaloneDisplay(standaloneQuery.matches, navWithStandalone.standalone)
      );
    };
    syncStandaloneState();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallGuideOpen(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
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
        .register('/sw.js', { scope: '/' })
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
        })
        .catch((err) => {
          console.warn('Service Worker registration failed:', err);
        });

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener(
          'beforeinstallprompt',
          handleBeforeInstallPrompt
        );
        window.removeEventListener('appinstalled', handleAppInstalled);
        standaloneQuery.removeEventListener('change', syncStandaloneState);
        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          handleControllerChange
        );
        if (cleanupSwListener) cleanupSwListener();
      };
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneQuery.removeEventListener('change', syncStandaloneState);
    };
  }, []);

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
    const worker = waitingWorker || registrationRef.current?.waiting || null;
    if (!worker) return;
    reloadOnControllerChangeRef.current = true;
    worker.postMessage({ type: 'SKIP_WAITING' });
  };

  const checkForUpdate = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setUpdateStatusMessage('Offline — reconnect to check for updates.');
      return;
    }

    if (!('serviceWorker' in navigator)) {
      setUpdateStatusMessage('Service Worker is not supported in this browser.');
      return;
    }

    setIsCheckingUpdate(true);
    setUpdateStatusMessage(null);
    try {
      const reg =
        registrationRef.current ||
        (await navigator.serviceWorker.getRegistration('/'));
      if (!reg) {
        setUpdateStatusMessage('Offline cache is still initializing.');
        return;
      }

      registrationRef.current = reg;
      await reg.update();

      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(reg.waiting);
        setUpdateAvailable(true);
        setDismissedUpdateBanner(false);
        setUpdateStatusMessage('New version ready — tap Refresh to update.');
      } else {
        setUpdateStatusMessage('Dashboard is up to date.');
      }
    } catch {
      setUpdateStatusMessage('Unable to check for updates right now.');
    } finally {
      setIsCheckingUpdate(false);
    }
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
        triggerInstall,
        applyUpdate,
        checkForUpdate,
        openIosGuide,
        closeIosGuide,
      }}
    >
      {children}

      {/* Offline Indicator Pill */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 lg:left-[19.5rem] z-40 max-w-[calc(100vw-2rem)] flex items-center gap-2 px-3.5 py-2 rounded-full bg-card/95 backdrop-blur-md border border-amber-500/45 text-fg shadow-lg text-xs font-bold"
        >
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
          <WifiOff size={14} className="text-amber-500 shrink-0" />
          <span className="truncate">Offline Mode • Using saved local data</span>
        </div>
      )}

      {/* App Update Banner */}
      {updateAvailable && !dismissedUpdateBanner && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-auto max-w-sm p-3.5 rounded-2xl bg-card border border-accent/50 shadow-2xl flex items-center justify-between gap-3"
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
