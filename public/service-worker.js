// public/service-worker.js — PicaFlow PWA Service Worker
// Handles: offline caching, API response caching, push notifications

const CACHE_VERSION = 'picaflow-v1';
const STATIC_CACHE  = `${CACHE_VERSION}-static`;
const IMAGE_CACHE   = `${CACHE_VERSION}-images`;
const API_CACHE     = `${CACHE_VERSION}-api`;

/* ─── Assets to precache on install ─────────────────────────────────────────── */
const PRECACHE_ASSETS = [
  '/',
  '/css/app.css',
  '/js/app.js',
  '/js/pwa.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/manifest.json'
];

/* ─── Install: precache static assets ───────────────────────────────────────── */
self.addEventListener('install', (event) => {
  console.log('[SW] Installing…');
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache => {
      // Use individual adds so one failure doesn't block all
      return Promise.allSettled(
        PRECACHE_ASSETS.map(url => cache.add(url).catch(err =>
          console.warn(`[SW] Failed to precache ${url}:`, err)
        ))
      );
    }).then(() => {
      console.log('[SW] Static assets cached');
      return self.skipWaiting(); // Activate immediately
    })
  );
});

/* ─── Activate: clean old caches ─────────────────────────────────────────────── */
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating…');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith('picaflow-') && !key.startsWith(CACHE_VERSION))
          .map(key => {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          })
      )
    ).then(() => self.clients.claim()) // Take control of all tabs
  );
});

/* ─── Fetch: smart caching strategy ─────────────────────────────────────────── */
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests and browser extensions
  if (event.request.method !== 'GET') return;
  if (!url.protocol.startsWith('http')) return;

  // ── Strategy 1: Picsum images → Cache First with fallback ──
  if (url.hostname === 'picsum.photos') {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async cache => {
        const cached = await cache.match(event.request);
        if (cached) return cached;

        try {
          const response = await fetch(event.request);
          if (response.ok) {
            // Cache images (clone before consuming)
            cache.put(event.request, response.clone());
          }
          return response;
        } catch {
          // Offline fallback: return a placeholder SVG
          return new Response(
            `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
              <rect width="400" height="300" fill="#1a1a2e"/>
              <text x="200" y="155" text-anchor="middle" fill="#4a4868" font-family="sans-serif" font-size="16">
                Image unavailable offline
              </text>
              <text x="200" y="135" text-anchor="middle" font-size="36">📷</text>
            </svg>`,
            { headers: { 'Content-Type': 'image/svg+xml' } }
          );
        }
      })
    );
    return;
  }

  // ── Strategy 2: API calls → Network First, fall back to cache ──
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      caches.open(API_CACHE).then(async cache => {
        try {
          const response = await fetch(event.request);
          if (response.ok) {
            cache.put(event.request, response.clone());
          }
          return response;
        } catch {
          const cached = await cache.match(event.request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ success: false, error: 'Offline', fromCache: false }),
            { headers: { 'Content-Type': 'application/json' }, status: 503 }
          );
        }
      })
    );
    return;
  }

  // ── Strategy 3: Static assets → Cache First, network fallback ──
  if (
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async cache => {
        const cached = await cache.match(event.request);
        if (cached) return cached;

        const response = await fetch(event.request);
        if (response.ok) cache.put(event.request, response.clone());
        return response;
      })
    );
    return;
  }

  // ── Strategy 4: HTML pages → Network First, cache fallback ──
  event.respondWith(
    caches.open(STATIC_CACHE).then(async cache => {
      try {
        const response = await fetch(event.request);
        if (response.ok) cache.put(event.request, response.clone());
        return response;
      } catch {
        const cached = await cache.match(event.request) || await cache.match('/');
        return cached || new Response('Offline', { status: 503 });
      }
    })
  );
});

/* ─── Push notification handler ──────────────────────────────────────────────── */
self.addEventListener('push', (event) => {
  console.log('[SW] Push received');

  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'PicaFlow', body: event.data?.text() || 'New photo available!' };
  }

  const options = {
    body: data.body || 'A new photo is ready for you!',
    icon: data.icon || '/icons/icon-192.png',
    badge: data.badge || '/icons/icon-96.png',
    image: data.image,
    tag: data.tag || 'picaflow-notification',
    renotify: data.renotify !== false,
    data: data.data || { url: '/' },
    actions: [
      { action: 'open', title: 'View Photo' },
      { action: 'dismiss', title: 'Dismiss' }
    ],
    vibrate: [100, 50, 100]
  };

  event.waitUntil(
    self.registration.showNotification(data.title || '📸 New Photo!', options)
  );
});

/* ─── Notification click handler ─────────────────────────────────────────────── */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') return;

  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      // Focus existing window if open
      for (const client of windowClients) {
        if (client.url === targetUrl && 'focus' in client) {
          return client.focus();
        }
      }
      // Otherwise open a new window
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

/* ─── Background sync (future-ready) ─────────────────────────────────────────── */
self.addEventListener('sync', (event) => {
  if (event.tag === 'background-sync') {
    console.log('[SW] Background sync triggered');
  }
});
