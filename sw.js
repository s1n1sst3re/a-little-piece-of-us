// Release the shell as a unit. Keep navigation URLs and media ranges out of storage.
const CACHE = 'little-piece-v128';
const scope = self.registration.scope;
const local = path => new URL(path, scope).href;
const shell = local('./index.html');
const core = [
  shell, local('manifest.webmanifest'), local('favicon.svg'),
  ...['site', 'archive', 'book', 'winter'].map(name => local('styles/' + name + '.css')),
  ...['album', 'book', 'photos', 'frames', 'dialogs', 'media'].map(name => local('scripts/' + name + '.js')),
  ...['binding', 'fir', 'mark', 'sprig', 'stationery', 'valley'].map(name => local('assets/art/' + name + '.svg')),
  ...['album-192', 'album-512', 'apple-touch-icon'].map(name => local('assets/icons/' + name + '.png')),
  ...['caveat-cyrillic-600-normal', 'caveat-latin-600-normal', 'cormorant-garamond-cyrillic-600-normal',
    'cormorant-garamond-latin-600-normal', 'cormorant-garamond-latin-600-italic']
    .map(name => local('assets/fonts/' + name + '.woff2'))
];

// Optional prints do not block installation if a single preview is unavailable.
const cover = [
  'optimized/17june2026%203-480.webp', 'optimized/26december2026-480.webp',
  'optimized/26december2026-960.webp', '26december2026.jpg'
].map(name => local('assets/photos/' + name));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(core.map(url => new Request(url, { cache: 'reload' })));
    await Promise.allSettled(cover.map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Older versions used the same origin-wide CacheStorage as other Pages projects.
    for (const name of await caches.keys()) {
      if (!/^little-piece-v\d+$/.test(name) || name === CACHE) continue;
      const previous = await caches.open(name);
      const keys = await previous.keys();
      if (keys.length && keys.every(request => request.url.startsWith(scope))) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function respond(request, navigation) {
  const key = navigation ? shell : request.url;
  const cache = await caches.open(CACHE).catch(() => null);
  const cached = await cache?.match(key).catch(() => null);
  if (!navigation && cached) return cached;
  try {
    const response = navigation ? await fetch(shell, { cache: 'no-cache' }) : await fetch(request);
    if (response.status === 200 && response.type === 'basic' && !response.redirected && cache) {
      // Storage pressure must never turn a valid network response into an offline error.
      await cache.put(key, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return cached || new Response('Нет соединения', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope) || request.headers.has('range')) return;
  const url = new URL(request.url);
  const navigation = request.mode === 'navigate';
  if (navigation) {
    if (![scope, shell].includes(url.origin + url.pathname)) return;
  } else {
    // No indiscriminate copy of full-resolution originals, recordings or third-party resources.
    if (url.search || (!core.includes(url.href) && !cover.includes(url.href) &&
        !url.href.startsWith(local('assets/photos/optimized/')))) return;
  }
  event.respondWith(respond(request, navigation));
});
