import { detectInstallPlatform, type InstallPlatform } from './pwaHelper.js';

export { detectInstallPlatform, type InstallPlatform };

export const VLE_DEFAULT_WEB_URL = 'https://vle.unikl.edu.my/';
export const VLE_ANDROID_PACKAGE = 'com.openlms.uniklvle';
export const VLE_APP_SCHEME = 'moodlemobile';
export const VLE_IOS_FALLBACK_DELAY_MS = 1600;

const UNIKL_VLE_HOSTNAME = 'vle.unikl.edu.my';

export type VleLaunchMode = 'android-intent' | 'ios-scheme' | 'web';

export interface VleLaunchPlan {
  mode: VleLaunchMode;
  href: string;
  fallbackUrl: string;
  targetBlank: boolean;
}

function parseHttpUrl(rawUrl?: string | null): URL | null {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function normalizeParsedVleUrl(parsed: URL): URL {
  const normalized = new URL(parsed.toString());
  normalized.protocol = 'https:';
  normalized.username = '';
  normalized.password = '';
  return normalized;
}

/**
 * Returns `true` only when trimmed `rawUrl` parses as `http:` or `https:`
 * with hostname `vle.unikl.edu.my` (case-insensitive).
 */
export function isUniKlVleUrl(rawUrl?: string | null): boolean {
  const parsed = parseHttpUrl(rawUrl);
  return parsed !== null && parsed.hostname.toLowerCase() === UNIKL_VLE_HOSTNAME;
}

/**
 * Normalizes a UniKL VLE URL by upgrading `http:` to `https:` and stripping credentials.
 * Falls back to `VLE_DEFAULT_WEB_URL` for invalid, unsafe, or non-VLE URLs.
 */
export function normalizeVleTargetUrl(rawUrl?: string | null): string {
  const parsed = parseHttpUrl(rawUrl);
  if (!parsed || parsed.hostname.toLowerCase() !== UNIKL_VLE_HOSTNAME) {
    return VLE_DEFAULT_WEB_URL;
  }

  return normalizeParsedVleUrl(parsed).toString();
}

/**
 * Builds a platform-aware launch plan for UniKL VLE URLs while keeping
 * non-VLE or unsafe URLs on safe web links.
 */
export function buildVleLaunchPlan(
  rawUrl: string | undefined | null,
  platform: InstallPlatform
): VleLaunchPlan {
  const parsed = parseHttpUrl(rawUrl);
  if (!parsed || parsed.hostname.toLowerCase() !== UNIKL_VLE_HOSTNAME) {
    const safeUrl = parsed ? parsed.toString() : VLE_DEFAULT_WEB_URL;
    return {
      mode: 'web',
      href: safeUrl,
      fallbackUrl: safeUrl,
      targetBlank: true,
    };
  }

  const normalizedParsed = normalizeParsedVleUrl(parsed);
  const fallbackUrl = normalizedParsed.toString();

  if (platform === 'android') {
    const intentHref =
      `intent://${normalizedParsed.host}${normalizedParsed.pathname}${normalizedParsed.search}${normalizedParsed.hash}` +
      `#Intent;scheme=${VLE_APP_SCHEME};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;` +
      `package=${VLE_ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;

    return {
      mode: 'android-intent',
      href: intentHref,
      fallbackUrl,
      targetBlank: false,
    };
  }

  if (platform === 'ios') {
    return {
      mode: 'ios-scheme',
      href: `${VLE_APP_SCHEME}://${fallbackUrl}`,
      fallbackUrl,
      targetBlank: false,
    };
  }

  return {
    mode: 'web',
    href: fallbackUrl,
    fallbackUrl,
    targetBlank: true,
  };
}

/**
 * Detects the current browser platform on the client, defaulting to `'desktop'` during SSR.
 */
export function detectClientVlePlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') {
    return 'desktop';
  }

  return detectInstallPlatform(
    navigator.userAgent ?? '',
    navigator.maxTouchPoints ?? 0
  );
}

/**
 * Attempts to open the UniKL VLE iOS app via custom scheme and falls back to the
 * web URL if the page remains visible after `delayMs`. Returns a cleanup callback.
 */
export function launchIosVleWithFallback(
  appUrl: string,
  fallbackUrl: string,
  delayMs = VLE_IOS_FALLBACK_DELAY_MS
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let settled = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const cleanup = (): void => {
    if (settled) {
      return;
    }
    settled = true;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pagehide', cleanup);
    window.removeEventListener('blur', cleanup);
  };

  const handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      cleanup();
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', cleanup);
  window.addEventListener('blur', cleanup);

  timerId = setTimeout(() => {
    if (settled) {
      return;
    }
    const stillVisible = document.visibilityState !== 'hidden';
    cleanup();
    if (stillVisible) {
      window.location.assign(fallbackUrl);
    }
  }, delayMs);

  window.location.href = appUrl;

  return cleanup;
}
