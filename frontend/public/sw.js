// Minimal offline shell: the page and hashed build assets are cached after first use.
// API calls and camera models are never cached, so data is always live and private.
// Paths are relative to the registration scope, so the same file works at "/" and
// under a sub-path such as GitHub Pages' "/<repository>/".
const CACHE = "amblyplay-shell-v2";
const BASE = new URL(self.registration.scope).pathname;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([BASE, `${BASE}icon.svg`])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(`${BASE}api/`) || url.pathname.startsWith(`${BASE}models/`)) return;
  if (event.request.mode === "navigate") {
    // Network first for the page so deployments take effect; cached shell offline.
    event.respondWith(fetch(event.request).catch(() => caches.match(BASE)));
    return;
  }
  if (url.pathname.startsWith(`${BASE}assets/`)) {
    event.respondWith(
      caches.match(event.request).then(
        (hit) =>
          hit ||
          fetch(event.request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            return response;
          }),
      ),
    );
  }
});
