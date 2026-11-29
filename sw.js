// Network-first service worker: always fresh when online, works offline at the game table.
// One cache per scope: the live site and PR previews (/pr-preview/pr-N/) share an origin
// and must not delete each other's caches.
const PREFIX = `playculator:${self.registration.scope}:`;
const CACHE = `${PREFIX}v3`;
const CORE = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/scoring.js',
  'js/keypad.js',
  'games/index.json',
  'games/faraway.json',
  'icon.svg',
  'manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // CacheStorage is shared by all apps on the origin (e.g. other *.github.io project sites),
      // so only remove this app's old caches.
      .then((keys) =>
        Promise.all(
          keys
            // Old caches of this scope, plus caches of the first version ("playculator-v1").
            .filter((k) => (k.startsWith(PREFIX) && k !== CACHE) || /^playculator-v\d+$/.test(k))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
        }
        return response;
      })
      // Only look in this version's cache, so obsolete caches can never serve stale files.
      .catch(() => caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true }))),
  );
});
