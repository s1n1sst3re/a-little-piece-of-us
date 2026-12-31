const CACHE_PREFIX = 'little-piece-';
const CACHE = `${CACHE_PREFIX}v127`;
const CORE = ['./', './index.html', './manifest.webmanifest', './favicon.svg'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  // Range responses are partial media files and should remain browser-managed.
  if (request.headers.has('range')) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const url = new URL(request.url);
    const isNavigation = request.mode === 'navigate';
    const normalizedURL = new URL(url.href);
    normalizedURL.search = '';
    normalizedURL.hash = '';
    const normalizedRequest = new Request(normalizedURL.href, { method: 'GET' });

    const exactMatch = await cache.match(request);
    const appShellMatch = isNavigation ? await cache.match(normalizedRequest) : undefined;
    // Always check the network for HTML so deployed fixes reach returning readers.
    if (!isNavigation && (exactMatch || appShellMatch)) return exactMatch || appShellMatch;

    try {
      const response = await fetch(request);
      if (response.ok && response.type !== 'opaque') {
        await cache.put(isNavigation ? normalizedRequest : request, response.clone());
      }
      return response;
    } catch (error) {
      if (isNavigation) {
        if (exactMatch || appShellMatch) return exactMatch || appShellMatch;
        const offlineShell = await cache.match(new URL('./', self.registration.scope).href);
        if (offlineShell) return offlineShell;
      }
      return new Response('Offline', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
