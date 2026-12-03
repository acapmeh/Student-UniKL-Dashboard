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

  if (parsedUrl.pathname === '/sw.js') {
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
