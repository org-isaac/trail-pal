/* Trail Pal service worker: caches the app shell for offline use. */

// Increment the version whenever any app shell file changes (see README).
// Activation deletes every older cache whose name starts with CACHE_PREFIX,
// including the unversioned 'trail-pal' cache used by earlier releases.
const CACHE_PREFIX = 'trail-pal';
const CACHE_NAME = `${CACHE_PREFIX}-v3`;

// Everything the app needs to run offline. Large install-time artwork (the
// PWA icons) is deliberately left out: the browser fetches those itself when
// the app is installed, so caching them here would only slow the first visit.
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './calc.js',
  './app.js',
  './pwa.js',
  './manifest.webmanifest',
  './favicon.ico',
  './favicon.png'
];

const OFFLINE_MESSAGE =
  'Trail Pal is unavailable offline. Open the app while connected to the internet first.';

// Cache entries are keyed by origin + path, ignoring any query string, so
// './manifest.webmanifest?v=2' and './?utm_source=x' reuse the entries below
// instead of piling up near-duplicates.
function cacheKeyFor(url) {
  return url.origin + url.pathname;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const appBase = self.registration.scope;

    // cache: 'reload' skips the browser's HTTP cache so a new version never
    // precaches stale copies of its own files.
    await cache.addAll(
      APP_SHELL.map((path) => new Request(new URL(path, appBase).href, { cache: 'reload' }))
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
        .map((name) => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);

  // Only handle same-origin GET requests. Leave external requests untouched.
  if (request.method !== 'GET' || requestUrl.origin !== self.location.origin) {
    return;
  }

  event.respondWith(respondToFetch(event, requestUrl));
});

// Stale-while-revalidate: answer straight from the cache when we have a copy
// (instant, and works with a weak or no signal), and refresh that copy from
// the network in the background. A changed file is therefore picked up on the
// next visit. With nothing cached yet, go to the network.
async function respondToFetch(event, requestUrl) {
  const request = event.request;
  const key = cacheKeyFor(requestUrl);
  const cache = await caches.open(CACHE_NAME);
  const cachedResponse = await cache.match(key);

  async function fetchAndStore() {
    const response = await fetch(request);

    // Store full, same-origin, successful responses only (not partial 206s,
    // redirects or errors). A failed cache write must never turn a good
    // network response into an error, so it is handled separately.
    if (response.status === 200 && response.type === 'basic') {
      event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    }

    return response;
  }

  if (cachedResponse) {
    // Offline or failing background refreshes are expected and harmless.
    event.waitUntil(fetchAndStore().catch(() => {}));
    return cachedResponse;
  }

  try {
    return await fetchAndStore();
  } catch (error) {
    // Offline and nothing cached for this URL: navigations get the app shell.
    if (request.mode === 'navigate') {
      const cachedIndex = await cache.match(new URL('./index.html', self.registration.scope).href);
      if (cachedIndex) {
        return cachedIndex;
      }
    }

    return new Response(OFFLINE_MESSAGE, {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}
