const CACHE_NAME = "linksai-v2-shell-v40";
const APP_SHELL = [
  "./",
  "./index.html",
  "./auction-scanner.html",
  "./pdf-viewer.html",
  "./styleguide.html",
  "./photos.html",
  "./photos-wholesale.html",
  "./manifest.webmanifest",
  "./auction-scanner.webmanifest",
  "./updates.json",
  "./css/theme.css",
  "./data/links.json",
  "./js/api.js",
  "./js/auction-scanner.js",
  "./js/config.js",
  "./js/main.js",
  "./js/pdf-viewer.js",
  "./js/sticker-presets.js",
  "./js/timer.js",
  "./js/v2-app.js",
  "./js/vehicle-search.js",
  "./js/vin-decoder.js",
  "./js/vin-scanner.js",
  "./js/particles.js",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept cross-origin requests (backend API, NHTSA, Google Fonts, CDNs)
  if (url.origin !== self.location.origin) return;

  // Network-first for same-origin shell so deployments apply immediately when online
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(() => caches.match(req))
  );
});
