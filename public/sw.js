// Minty.red Service Worker (Native Navigation + MIME-Safe Asset Cache)
const CACHE_NAME = 'minty-arcade-v3';
const PRECACHE_ASSETS = [
  '/manifest.json',
  '/icon.svg',
  '/neon-world-map.svg',
  '/BlankMap-World.svg',
  '/images/og/hub.png',
  '/images/og/orbitdrop.png',
  '/images/og/relic.png',
  '/images/og/bearings.png',
  '/images/og/flagship.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Bypass non-GET, cross-origin requests (AdSense, Stripe, Analytics, Fonts), and API routes
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Always let the browser handle HTML / SPA navigation requests natively.
  // Intercepting navigations breaks Cloudflare Pages trailing-slash redirects
  // (e.g. /orbitdrop -> /orbitdrop/ causes "Response served by service worker has redirections"
  // blank white screens in Safari/Chrome) and risks serving stale Vite bundle hashes.
  const acceptHeader = event.request.headers.get('accept') || '';
  const isNavigation =
    event.request.mode === 'navigate' ||
    acceptHeader.includes('text/html') ||
    url.pathname === '/' ||
    url.pathname.endsWith('.html');

  if (isNavigation) {
    return;
  }

  // MIME-Safe Stale-While-Revalidate for static JS/CSS/Image assets
  // Never cache redirected responses or HTML fallbacks (e.g., Cloudflare _redirects 200 text/html)
  const isCodeAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.mjs') ||
    url.pathname.endsWith('.css');

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cachedResponse = await cache.match(event.request);
      const networkFetch = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
            const contentType = (networkResponse.headers.get('content-type') || '').toLowerCase();
            if (isCodeAsset && contentType.includes('text/html')) {
              return networkResponse;
            }
            cache.put(event.request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});
