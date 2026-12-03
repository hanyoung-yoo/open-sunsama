/**
 * Service worker: push notifications, and an app shell that opens offline.
 *
 * Offline, the app shows the data React Query saved to localStorage; this
 * worker only makes sure the page and its code load without a network.
 * API responses are never cached here (see sw-routes.js).
 */

importScripts('/sw-routes.js');

// Bump to drop every cache an older worker made.
const CACHE_VERSION = 'v1';
const CACHE_PREFIX = 'hc-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${CACHE_VERSION}`;
const ASSET_CACHE = `${CACHE_PREFIX}assets-${CACHE_VERSION}`;
const STATIC_CACHE = `${CACHE_PREFIX}static-${CACHE_VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, ASSET_CACHE, STATIC_CACHE];
// Every /app route is the same SPA page, kept under one key.
const SHELL_KEY = '/app';
// Past this, a slow network loses to the cached shell.
const SHELL_TIMEOUT_MS = 4000;
// Old builds' hashed files pile up; keep the newest this many.
const MAX_ASSETS = 400;
// Servers may send `Vary: Origin`; module scripts carry an Origin header and
// the precache fetch doesn't, so a strict match would always miss.
const MATCH = { ignoreVary: true };

// Default notification options
const DEFAULT_ICON = '/android-chrome-192x192.png';
const DEFAULT_BADGE = '/favicon-32x32.png';

/**
 * Handle incoming push notifications
 */
self.addEventListener('push', (event) => {
  if (!event.data) {
    console.warn('[SW] Push event received but no data');
    return;
  }

  let payload;
  try {
    payload = event.data.json();
  } catch {
    // If not JSON, use text as body
    payload = {
      title: 'HyCalendar',
      body: event.data.text(),
    };
  }

  const {
    title = 'HyCalendar',
    body = '',
    icon = DEFAULT_ICON,
    badge = DEFAULT_BADGE,
    tag,
    data = {},
    actions = [],
    requireInteraction = false,
  } = payload;

  const options = {
    body,
    icon,
    badge,
    tag,
    data,
    actions,
    requireInteraction,
    // Vibration pattern for mobile (vibrate, pause, vibrate)
    vibrate: [200, 100, 200],
    // Show notification even if app is in foreground
    renotify: !!tag,
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

/**
 * Handle notification click events
 */
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = notification.data || {};

  // Close the notification
  notification.close();

  // Open the URL the server put in the payload; fall back to the task, then the app.
  // Notifications carry no action buttons: iPhone PWAs ignore them, so a plain
  // tap must be enough to reach the task and complete or reschedule it.
  const targetUrl = data.url
    ? data.url
    : data.taskId
      ? `/app?task=${data.taskId}`
      : '/app';
  const target = new self.URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            try {
              // navigate() reloads the page onto the target, then focus it.
              const navigated = await client.navigate(target);
              return (navigated || client).focus();
            } catch {
              // Some browsers refuse to navigate an uncontrolled client.
              break;
            }
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(target);
        }
      })
  );
});

/**
 * Handle notification close events (for analytics/cleanup)
 */
self.addEventListener('notificationclose', (event) => {
  const notification = event.notification;
  const data = notification.data || {};

  // Could send analytics about dismissed notifications
  console.log('[SW] Notification closed:', notification.tag, data);
});

/**
 * Service worker install event
 */
self.addEventListener('install', (event) => {
  // Take control immediately without waiting for reload
  self.skipWaiting();
  event.waitUntil(precacheShell());
});

/**
 * Service worker activate event
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && !CURRENT_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      // Take control of all pages immediately
      .then(() => clients.claim())
  );
});

/**
 * The page lists the files it loaded before this worker controlled it
 * (the entry script and styles), so they are cached too.
 */
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'CACHE_ASSETS' || !Array.isArray(data.urls)) return;
  const byRoute = { asset: [], static: [] };
  for (const raw of data.urls) {
    const url = new URL(raw, self.location.origin).href;
    const route = self.swRoute({ url, origin: self.location.origin, mode: 'cors', method: 'GET' });
    if (byRoute[route]) byRoute[route].push(url);
  }
  event.waitUntil(
    Promise.all([cacheAssets(byRoute.asset), cacheUrls(STATIC_CACHE, byRoute.static)])
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const route = self.swRoute({
    url: request.url,
    origin: self.location.origin,
    mode: request.mode,
    method: request.method,
  });
  if (route === 'shell') event.respondWith(shell(request));
  else if (route === 'asset') event.respondWith(cacheFirst(request));
  else if (route === 'static') event.respondWith(staleWhileRevalidate(request, event));
  // 'network': no respondWith, the browser fetches as usual.
});

function isCacheable(response) {
  return response && response.ok && response.type === 'basic';
}

/** Fetch /app and the files its HTML names, so the first offline open works. */
async function precacheShell() {
  try {
    const response = await fetch(SHELL_KEY, { cache: 'no-store' });
    if (!isCacheable(response)) return;
    const html = await response.clone().text();
    const cache = await caches.open(SHELL_CACHE);
    await cache.put(SHELL_KEY, response);
    const urls = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (m) => m[1]);
    await cacheAssets(urls);
  } catch {
    // Offline at install: the shell is cached by the next page load.
  }
}

async function cacheAssets(urls) {
  const cache = await cacheUrls(ASSET_CACHE, urls);
  await pruneAssets(cache);
}

async function cacheUrls(cacheName, urls) {
  const cache = await caches.open(cacheName);
  await Promise.all(
    urls.map(async (url) => {
      try {
        if (await cache.match(url, MATCH)) return;
        const response = await fetch(url);
        if (isCacheable(response)) await cache.put(url, response);
      } catch {
        // Skip it; it is cached when next requested.
      }
    })
  );
  return cache;
}

async function pruneAssets(cache) {
  const keys = await cache.keys();
  const extra = keys.length - MAX_ASSETS;
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
}

/**
 * Network first, so a deploy shows up at once; the last good /app HTML
 * when the network fails or stalls.
 */
async function shell(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(SHELL_KEY, MATCH);
  const network = fetch(request).then((response) => {
    if (isCacheable(response) && (response.headers.get('content-type') || '').includes('text/html')) {
      cache.put(SHELL_KEY, response.clone());
    }
    return response;
  });
  if (!cached) return network;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), SHELL_TIMEOUT_MS));
  try {
    return await Promise.race([network, timeout]);
  } catch {
    return cached;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request, MATCH);
  if (cached) return cached;
  const response = await fetch(request);
  if (isCacheable(response)) {
    await cache.put(request, response.clone());
    pruneAssets(cache);
  }
  return response;
}

async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request, MATCH);
  const network = fetch(request)
    .then((response) => {
      if (isCacheable(response)) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  return network;
}
