/**
 * Service Worker for Open Sunsama Push Notifications
 * Handles push events and notification clicks
 */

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
self.addEventListener('install', () => {
  console.log('[SW] Service worker installed');
  // Take control immediately without waiting for reload
  self.skipWaiting();
});

/**
 * Service worker activate event
 */
self.addEventListener('activate', (event) => {
  console.log('[SW] Service worker activated');
  // Take control of all pages immediately
  event.waitUntil(clients.claim());
});
