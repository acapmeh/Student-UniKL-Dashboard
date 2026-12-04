export type InstallPlatform = 'ios' | 'android' | 'desktop';

export type SwCacheStrategy =
  | 'bypass'
  | 'network-first-page'
  | 'cache-first-immutable'
  | 'stale-while-revalidate';

/**
 * Detects the client's platform for tailoring install instructions.
 * Includes iPadOS detection where Safari reports a Macintosh UA with touch points.
 */
export function detectInstallPlatform(
  userAgent: string,
  maxTouchPoints = 0
): InstallPlatform {
  const ua = (userAgent || '').toLowerCase();
  if (!ua) return 'desktop';

  const isIosDevice = /iphone|ipad|ipod/.test(ua);
  const isIpadOsDesktopUa = /macintosh/.test(ua) && maxTouchPoints > 1;
  if (isIosDevice || isIpadOsDesktopUa) {
    return 'ios';
  }

  if (/android/.test(ua)) {
    return 'android';
  }

  return 'desktop';
}

/**
 * Checks whether the web app is currently running inside an installed standalone window.
 */
export function isStandaloneDisplay(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone);
}

/**
 * Normalizes a navigation URL or pathname into a canonical trailing-slash route key
 * compatible with Next.js static export (`trailingSlash: true`).
 */
export function normalizeNavigationRoute(pathname: string): string {
  const raw = (pathname || '').split('#')[0].split('?')[0].trim();
  const collapsed = raw.replace(/\/{2,}/g, '/');

  if (!collapsed || collapsed === '/') {
    return '/';
  }

  const withLeadingSlash = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

/**
 * Classifies a Service Worker fetch request into its caching strategy.
 * Cross-origin requests (including *.supabase.co), non-GET requests, and /sw.js always bypass cache.
 */
export function classifySwCacheStrategy(
  urlString: string,
  method: string,
  mode: string,
  appOrigin: string
): SwCacheStrategy {
  if ((method || '').toUpperCase() !== 'GET') {
    return 'bypass';
  }

  let parsedUrl: URL;
  let parsedOrigin: URL;
  try {
    parsedUrl = new URL(urlString);
    parsedOrigin = new URL(appOrigin);
  } catch {
    return 'bypass';
  }

  if (parsedUrl.origin !== parsedOrigin.origin) {
    return 'bypass';
  }

  if (parsedUrl.pathname === '/sw.js' || parsedUrl.pathname === '/version.json') {
    return 'bypass';
  }

  if (mode === 'navigate') {
    return 'network-first-page';
  }

  if (parsedUrl.pathname.startsWith('/_next/static/')) {
    return 'cache-first-immutable';
  }

  return 'stale-while-revalidate';
}

export interface WaitingWorkerLike {
  postMessage(message: unknown): void;
}

export interface SwRegistrationLike {
  waiting?: WaitingWorkerLike | null;
}

/**
 * Returns true when an automatic SW/version update check should run
 * (device is online and minimum throttle interval has elapsed).
 */
export function shouldAutoCheckForUpdate(
  lastCheckedMs: number,
  nowMs: number,
  isOnline: boolean,
  minIntervalMs = 60_000
): boolean {
  if (!isOnline) {
    return false;
  }
  return nowMs - lastCheckedMs >= minIntervalMs;
}

/**
 * Returns true when both current and fetched build IDs are non-empty and differ.
 */
export function isNewBuildAvailable(
  currentBuildId: string | null | undefined,
  fetchedBuildId: string | null | undefined
): boolean {
  const current = (currentBuildId || '').trim();
  const fetched = (fetchedBuildId || '').trim();
  if (!current || !fetched) {
    return false;
  }
  return current !== fetched;
}

/**
 * Signals a waiting Service Worker to activate immediately via SKIP_WAITING.
 */
export function applyServiceWorkerUpdate(
  registration: SwRegistrationLike | null | undefined
): boolean {
  if (!registration?.waiting) {
    return false;
  }
  registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}
