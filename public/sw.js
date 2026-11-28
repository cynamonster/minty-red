// Minty.red Service Worker (Stale-While-Revalidate App Shell Cache)
const CACHE_NAME = 'minty-arcade-v1';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
  '/neon-world-map.svg',
  '/BlankMap-World.svg',
  '/images/og/hub.png',
  '/images/og/ethnos.png',
  '/images/og/orbitdrop.png',
  '/images/og/relic.png',
  '/images/og/bearings.png',
  '/images/og/flagship.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Bypass non-GET, API routes, Stripe, AdSense, Analytics, and CDN requests
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('stripe.com') ||
    url.hostname.includes('googlesyndication.com') ||
    url.hostname.includes('google-analytics.com')
  ) {
    return;
  }

  // Stale-While-Revalidate for app assets
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cachedResponse = await cache.match(event.request);
      const networkFetch = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});
