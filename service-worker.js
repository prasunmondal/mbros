// Bump CACHE_NAME when the file list changes. Content updates no longer need a bump:
// requests go network-first, so the cache is only an offline fallback.
const CACHE_NAME = "mb-poultry-cache-v16";
const urlsToCache = [
  "./",
  "./index.html",
  "./icons.css",
  "./style.css",
  "./script.js",
  "./pwa-installation.js",
  "./log-worker.js",
  "./delivery-status.js",
  "./lead-form.js",
  "./feedback-form.js",
  "./local-name-storage.js",
  "./lang.js",
  "./language.js",

  "./images/payment-qr.jpeg",
  "./images/icon-192.jpg",
  "./images/icon-512.jpg",
  "./images/mb-icon.png",

  "./fonts/poppins-400-latin.woff2",
  "./fonts/poppins-600-latin.woff2",
  "./fonts/poppins-700-latin.woff2",
  "./fonts/poppins-400-latin-ext.woff2",
  "./fonts/poppins-600-latin-ext.woff2",
  "./fonts/poppins-700-latin-ext.woff2",
  "./fonts/hind-siliguri-400-bengali.woff2",
  "./fonts/hind-siliguri-600-bengali.woff2",
  "./fonts/hind-siliguri-700-bengali.woff2"
];

self.addEventListener("install", event => {
  // cache: "reload" bypasses the HTTP cache so a new version never precaches stale files
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache.map(url => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())   // take over now instead of waiting for all tabs to close
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first for our own files (always fresh, all from the same version);
// fall back to the cache only when offline. Third-party requests (CDNs, tracking) pass through.
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Font files never change (a new font gets a new file name): cache first, no round trip
  if (url.pathname.includes("/fonts/")) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
    return;
  }

  event.respondWith(
    fetch(request, { cache: "no-cache" })
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }))
  );
});
