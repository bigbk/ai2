const CACHE_NAME = "linksai-v2-shell-v70";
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
  "./js/pdf-viewer.js",
  "./js/photos-retail.js",
  "./js/photos-wholesale.js",
  "./js/sticker-presets.js",
  "./js/timer.js",
  "./js/v2-app.js",
  "./js/vehicle-search.js",
  "./js/vin-decoder.js",
  "./js/vin-scanner.js",
  "./js/particles.js",
  "./assets/header-banner.webp",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png"
];

function fetchWithTimeout(request, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { cache: "no-cache", signal: controller.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept cross-origin requests (backend API, NHTSA, Google Fonts, CDNs)
  if (url.origin !== self.location.origin) return;

  // Network-first with timeout and query-tolerant cache fallback so deep links work offline
  event.respondWith(
    fetchWithTimeout(req)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          const cacheKey = url.search ? new Request(url.origin + url.pathname) : req;
          caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const exact = await caches.match(req);
        if (exact) return exact;
        const stripped = await caches.match(url.origin + url.pathname, { ignoreSearch: true });
        if (stripped) return stripped;
        if (req.mode === "navigate") {
          const root = await caches.match("./index.html");
          if (root) return root;
        }
        return new Response("Offline — cached resource unavailable.", {
          status: 503,
          statusText: "Service Unavailable",
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      })
  );
});
