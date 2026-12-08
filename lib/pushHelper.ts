export interface SerializedPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushNotificationActionItem {
  action: string;
  title: string;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  route?: string;
  tag?: string;
  requireInteraction?: boolean;
  renotify?: boolean;
  silent?: boolean;
  vibrate?: number[];
  actions?: PushNotificationActionItem[];
}

export interface PushCapabilityInput {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  permission: string;
  isStandalone: boolean;
  platform: string;
}

export type PushCapabilityReason =
  | 'ready'
  | 'unsupported'
  | 'permission-needed'
  | 'permission-denied'
  | 'ios-homescreen-required';

export interface PushCapabilityResult {
  supported: boolean;
  reason: PushCapabilityReason;
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Decodes a URL-safe Base64 string into a Uint8Array usable as PushManager applicationServerKey.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const normalized = (base64String || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (normalized.length % 4)) % 4);
  const padded = normalized + padding;

  if (typeof globalThis.atob === 'function') {
    const raw = globalThis.atob(padded);
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i += 1) {
      out[i] = raw.charCodeAt(i);
    }
    return out;
  }

  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(padded[i]);
    const c2 = BASE64_ALPHABET.indexOf(padded[i + 1]);
    const c3 = padded[i + 2] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 2]);
    const c4 = padded[i + 3] === '=' ? -1 : BASE64_ALPHABET.indexOf(padded[i + 3]);

    if (c1 < 0 || c2 < 0) break;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 15) << 4) | (c3 >> 2));
      if (c4 >= 0) {
        bytes.push(((c3 & 3) << 6) | c4);
      }
    }
  }
  const out = new Uint8Array(new ArrayBuffer(bytes.length));
  out.set(bytes);
  return out;
}

/**
 * Validates and extracts endpoint + P-256 keys from a browser PushSubscription (or serialized JSON).
 */
export function serializePushSubscription(
  sub: unknown
): SerializedPushSubscription | null {
  if (!sub || typeof sub !== 'object') return null;
  const candidate = sub as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
    toJSON?: () => { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  };

  const json = typeof candidate.toJSON === 'function' ? candidate.toJSON() : candidate;
  if (!json || typeof json !== 'object') return null;

  const endpoint = typeof json.endpoint === 'string' ? json.endpoint.trim() : '';
  const p256dh =
    json.keys && typeof json.keys.p256dh === 'string' ? json.keys.p256dh.trim() : '';
  const auth =
    json.keys && typeof json.keys.auth === 'string' ? json.keys.auth.trim() : '';

  if (!endpoint.startsWith('https://') || !p256dh || !auth) {
    return null;
  }

  return { endpoint, p256dh, auth };
}

/**
 * Normalizes a Web Push JSON payload into ServiceWorker `showNotification` arguments.
 */
export function buildPushNotificationDisplayOptions(
  payload: Partial<PushNotificationPayload> | null | undefined
): {
  title: string;
  options: {
    body: string;
    icon: string;
    badge: string;
    tag: string;
    silent: boolean;
    renotify: boolean;
    requireInteraction: boolean;
    vibrate: number[];
    data: { url: string };
    actions?: PushNotificationActionItem[];
  };
} {
  const safe = payload && typeof payload === 'object' ? payload : {};
  const title =
    typeof safe.title === 'string' && safe.title.trim() ? safe.title.trim() : 'UniKL Hub';
  const body = typeof safe.body === 'string' ? safe.body : '';
  const route =
    typeof safe.route === 'string' && safe.route.trim() ? safe.route.trim() : '/';
  const tag =
    typeof safe.tag === 'string' && safe.tag.trim() ? safe.tag.trim() : 'unikl-push';

  const options: {
    body: string;
    icon: string;
    badge: string;
    tag: string;
    silent: boolean;
    renotify: boolean;
    requireInteraction: boolean;
    vibrate: number[];
    data: { url: string };
    actions?: PushNotificationActionItem[];
  } = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag,
    silent: Boolean(safe.silent),
    renotify: safe.renotify !== false,
    requireInteraction: Boolean(safe.requireInteraction),
    vibrate:
      Array.isArray(safe.vibrate) && safe.vibrate.length > 0
        ? safe.vibrate
        : [200, 100, 200],
    data: { url: route },
  };

  if (Array.isArray(safe.actions) && safe.actions.length > 0) {
    options.actions = safe.actions;
  }

  return { title, options };
}

/**
 * Determines whether the current browser/PWA runtime supports Web Push subscription.
 */
export function canSubscribeToWebPush(
  env: PushCapabilityInput
): PushCapabilityResult {
  if (env.platform === 'ios' && !env.isStandalone) {
    return { supported: false, reason: 'ios-homescreen-required' };
  }
  if (!env.hasServiceWorker || !env.hasPushManager) {
    return { supported: false, reason: 'unsupported' };
  }
  if (env.permission === 'denied') {
    return { supported: true, reason: 'permission-denied' };
  }
  if (env.permission !== 'granted') {
    return { supported: true, reason: 'permission-needed' };
  }
  return { supported: true, reason: 'ready' };
}
