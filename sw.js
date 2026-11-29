var define_PRECACHE_default = ["./", "assets/anton-latin-400-normal-Byf51wtH.woff2", "assets/anton-latin-ext-400-normal-SyiqE2Jt.woff2", "assets/anton-vietnamese-400-normal-CkBxLiRJ.woff2", "assets/archivo-narrow-latin-400-italic-CSo3fVcJ.woff2", "assets/archivo-narrow-latin-400-normal-BON_owyT.woff2", "assets/archivo-narrow-latin-700-normal-DtADLsoy.woff2", "assets/archivo-narrow-latin-ext-400-italic-C4CDOQin.woff2", "assets/archivo-narrow-latin-ext-400-normal-BzcuidUP.woff2", "assets/archivo-narrow-latin-ext-700-normal-DCLoHMFv.woff2", "assets/archivo-narrow-vietnamese-400-italic-BRmRbTq2.woff2", "assets/archivo-narrow-vietnamese-400-normal-uH49xrTy.woff2", "assets/archivo-narrow-vietnamese-700-normal-VsvP8OcS.woff2", "assets/index-CO7QbE14.css", "assets/index-Ci1M3dMd.js", "icon.svg", "manifest.webmanifest"];
const sw = self;
const PREFIX = `playculator:${sw.registration.scope}:`;
const CACHE = `${PREFIX}${"d0be2c7f6c3a"}`;
sw.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(define_PRECACHE_default)).then(() => sw.skipWaiting())
  );
});
sw.addEventListener("activate", (event) => {
  const obsolete = (k) => k.startsWith(PREFIX) && k !== CACHE || /^playculator-v\d+$/.test(k);
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter(obsolete).map((k) => caches.delete(k)))).then(() => sw.clients.claim())
  );
});
sw.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== sw.location.origin) return;
  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
      }
      return response;
    }).catch(
      () => caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true })).then((hit) => hit ?? Response.error())
    )
  );
});
