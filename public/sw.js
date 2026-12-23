const CACHE_PREFIX = 'unikl-pwa-';
const CACHE_VERSION = 'v1';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${CACHE_VERSION}`;

const CORE_ROUTES = [
  '/',
  '/timetable/',
  '/attendance/',
  '/tasks/',
  '/calendar/',
  '/finance/',
  '/news/',
  '/pomodoro/',
  '/results/',
  '/achievements/',
  '/settings/',
];

const SECONDARY_ASSETS = [
  '/index.txt',
  '/timetable/index.txt',
  '/attendance/index.txt',
  '/tasks/index.txt',
  '/calendar/index.txt',
  '/finance/index.txt',
  '/news/index.txt',
  '/pomodoro/index.txt',
  '/results/index.txt',
  '/achievements/index.txt',
  '/settings/index.txt',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-icon.png',
  '/favicon.ico',
  '/unikl-logo-clean.png',
  '/unikl-official-logo-badge.png',
  '/sounds/unikl-notification.wav',
  '/pdf.worker.min.js',
];

function normalizeNavigationRoute(pathname) {
  const raw = (pathname || '').split('#')[0].split('?')[0].trim();
  const collapsed = raw.replace(/\/{2,}/g, '/');

  if (!collapsed || collapsed === '/') {
    return '/';
  }

  const withLeadingSlash = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

function classifySwCacheStrategy(urlString, method, mode, appOrigin) {
  if ((method || '').toUpperCase() !== 'GET') {
    return 'bypass';
  }

  let parsedUrl;
  let parsedOrigin;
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

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(CORE_ROUTES);
      await Promise.allSettled(SECONDARY_ASSETS.map((asset) => cache.add(asset)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith(CACHE_PREFIX) &&
              key !== SHELL_CACHE &&
              key !== RUNTIME_CACHE
          )
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const strategy = classifySwCacheStrategy(
    event.request.url,
    event.request.method,
    event.request.mode,
    self.location.origin
  );

  if (strategy === 'bypass') {
    return;
  }

  const parsedUrl = new URL(event.request.url);
  if (parsedUrl.pathname.endsWith('/index.txt')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.ok) {
            await cache.put(parsedUrl.pathname, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedRsc =
            (await cache.match(parsedUrl.pathname, { ignoreSearch: true })) ||
            (await caches.match(parsedUrl.pathname, { ignoreSearch: true }));
          if (cachedRsc) {
            return cachedRsc;
          }
          return new Response('', { status: 503, statusText: 'Offline' });
        }
      })()
    );
    return;
  }

  if (strategy === 'network-first-page') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const normalizedRoute = normalizeNavigationRoute(parsedUrl.pathname);
        const cachedRoute =
          (await cache.match(normalizedRoute)) ||
          (await caches.match(normalizedRoute)) ||
          (await cache.match('/')) ||
          (await caches.match('/'));

        const controller =
          typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId =
          cachedRoute && controller
            ? setTimeout(() => controller.abort(), 2500)
            : null;

        try {
          const networkResponse = await fetch(
            event.request,
            controller ? { signal: controller.signal } : undefined
          );
          if (timeoutId !== null) clearTimeout(timeoutId);
          if (networkResponse && networkResponse.ok) {
            await cache.put(normalizedRoute, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          if (timeoutId !== null) clearTimeout(timeoutId);
          if (cachedRoute) {
            return cachedRoute;
          }

          return new Response('Offline — please reconnect to load this page.', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })()
    );
    return;
  }

  if (strategy === 'cache-first-immutable') {
    event.respondWith(
      (async () => {
        const cached = await caches.match(event.request);
        if (cached) {
          return cached;
        }

        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.ok) {
          const runtimeCache = await caches.open(RUNTIME_CACHE);
          await runtimeCache.put(event.request, networkResponse.clone());
        }
        return networkResponse;
      })()
    );
    return;
  }

  // stale-while-revalidate
  event.respondWith(
    (async () => {
      const runtimeCache = await caches.open(RUNTIME_CACHE);
      const cached =
        (await runtimeCache.match(event.request)) ||
        (await caches.match(event.request));

      const networkPromise = fetch(event.request)
        .then(async (networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            await runtimeCache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const networkResponse = await networkPromise;
      if (networkResponse) {
        return networkResponse;
      }

      return new Response('', {
        status: 504,
        statusText: 'Gateway Timeout',
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action || '';
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      if (action === 'pause') {
        if (windowClients.length > 0) {
          for (const client of windowClients) {
            client.postMessage({ type: 'POMODORO_ACTION', action: 'pause' });
          }
          return;
        }
        if (self.clients.openWindow) {
          await self.clients.openWindow('/pomodoro/?action=pause');
        }
        return;
      }

      const normalizedTarget = normalizeNavigationRoute(targetUrl);

      for (const client of windowClients) {
        if ('focus' in client) {
          await client.focus();
          try {
            const clientRoute = normalizeNavigationRoute(new URL(client.url).pathname);
            if ('navigate' in client && targetUrl && clientRoute !== normalizedTarget) {
              await client.navigate(targetUrl);
            }
          } catch {
            if ('navigate' in client && targetUrl) {
              await client.navigate(targetUrl);
            }
          }
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let payload = {};
      if (event.data) {
        try {
          payload = event.data.json();
        } catch {
          try {
            payload = { body: event.data.text() };
          } catch {
            payload = {};
          }
        }
      }

      const title =
        payload && typeof payload.title === 'string' && payload.title.trim()
          ? payload.title.trim()
          : 'UniKL Hub';
      const body =
        payload && typeof payload.body === 'string'
          ? payload.body
          : 'You have an upcoming UniKL Hub reminder.';
      const route =
        payload && typeof payload.route === 'string' && payload.route.trim()
          ? payload.route.trim()
          : '/';
      const tag =
        payload && typeof payload.tag === 'string' && payload.tag.trim()
          ? payload.tag.trim()
          : 'unikl-push';

      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const visibleClients = windowClients.filter(
        (client) => client.visibilityState === 'visible'
      );
      const isPomodoroRinging = tag === 'pomodoro-ringing';
      const isTestPush = tag.startsWith('unikl-test-');
      const muteOsForForegroundChime =
        visibleClients.length > 0 && !isPomodoroRinging && !isTestPush;

      if (muteOsForForegroundChime) {
        for (const client of visibleClients) {
          client.postMessage({ type: 'UNIKL_PUSH_RECEIVED', tag, route });
        }
      }

      const baseOptions = {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag,
        silent: Boolean((payload && payload.silent) || muteOsForForegroundChime),
        renotify: !payload || payload.renotify !== false,
        requireInteraction: Boolean(payload && payload.requireInteraction),
        vibrate:
          payload && Array.isArray(payload.vibrate) && payload.vibrate.length > 0
            ? payload.vibrate
            : [200, 100, 200],
        data: { url: route },
      };

      if (payload && Array.isArray(payload.actions) && payload.actions.length > 0) {
        try {
          await self.registration.showNotification(title, {
            ...baseOptions,
            actions: payload.actions,
          });
          return;
        } catch {
          // iOS Safari / older browsers throw when `actions` is unsupported
        }
      }

      await self.registration.showNotification(title, baseOptions);
    })()
  );
});
