// Network-first service worker (ADR 004 [offline]). The build defines PRECACHE and
// VERSION from the files it emitted; see vite.config.ts.

declare const PRECACHE: string[]
declare const VERSION: string

const sw = self as unknown as ServiceWorkerGlobalScope

// The live site and each PR preview share one origin and so one CacheStorage.
const PREFIX = `playculator:${sw.registration.scope}:`
const CACHE = `${PREFIX}${VERSION}`

sw.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => sw.skipWaiting()),
  )
})

sw.addEventListener('activate', (event) => {
  const obsolete = (k: string) =>
    (k.startsWith(PREFIX) && k !== CACHE) || /^playculator-v\d+$/.test(k)
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(obsolete).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  )
})

sw.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== sw.location.origin) return
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)))
        }
        return response
      })
      .catch(() =>
        caches
          .open(CACHE)
          .then((c) => c.match(request, { ignoreSearch: true }))
          .then((hit) => hit ?? Response.error()),
      ),
  )
})
