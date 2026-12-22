// Squares service worker
// Change APP_VERSION on every release so phones drop the old cache and load the new build.
const APP_VERSION = "e72ffcdf2a143c48";
const CACHE_NAME = "pick-a-square-play:shell:" + APP_VERSION;

// Only files this app actually uses. Missing optional files are skipped instead of
// breaking the install (cache.addAll fails completely if any one file is missing).
const APP_SHELL = [
  "./",
  "./index.html",
  "./shared.html",
  "./manifest.webmanifest",
  "./app-logo.png",
  "./app-icon.png",
  "./app-splash.webp",
  "./app-backdrop.webp",
  "./venue-football.webp",
  "./picker-football.webp",
  "./venue-hockey.webp",
  "./picker-hockey.webp",
  "./venue-soccer.webp",
  "./picker-soccer.webp",
  "./venue-basketball.webp",
  "./picker-basketball.webp",
  "./venue-baseball.webp",
  "./picker-baseball.webp",
  "./handwritten-digits-v1.json",
  "./fonts/Handwriting-Regular.ttf",
  "./fonts/Handwriting-Bold.ttf"
];

const SHELL_PATHS=new Set(APP_SHELL.map(path=>new URL(path,self.location.href).pathname));

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(
        APP_SHELL.map(path =>
          fetch(path, { cache: "no-store" })
            .then(res => { if (res.ok) return cache.put(path, res); })
            .catch(() => {})
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("pick-a-square-play:shell:") && key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Board requests stay network-only.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || !SHELL_PATHS.has(url.pathname)) return;

  // Pages (index.html, shared.html, with or without ?board=…): network first, so the newest
  // build always loads when online; fall back to the cached copy of THAT page when offline.
  if (request.mode === "navigate") {
    const path = url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname;
    const cacheKey = new URL(path, self.location.origin).href; // query string removed
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(cacheKey, copy));
          }
          return response;
        })
        .catch(() =>
          caches.open(CACHE_NAME).then(cache => cache.match(cacheKey))
            .then(hit => hit || caches.open(CACHE_NAME).then(cache => cache.match("./index.html")))
        )
    );
    return;
  }

  // Logo, manifest, sw-cached files: cache first, then network (and keep a copy).
  const assetKey=new URL(url.pathname,self.location.origin).href;
  event.respondWith(
    caches.open(CACHE_NAME).then(cache => cache.match(assetKey)).then(cached => cached || fetch(request).then(response => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(assetKey, copy));
      }
      return response;
    }))
  );
});

