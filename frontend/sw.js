const CACHE_NAME = "linksai-v2-shell-v102";
const APP_SHELL = [
  "./",
  "./index.html",
  "./index-legacy.html",
  "./redesign.html",
  "./auction-scanner.html",
  "./pdf-viewer.html",
  "./photos.html",
  "./photos-wholesale.html",
  "./manifest.webmanifest",
  "./auction-scanner.webmanifest",
  "./updates.json",
  "./css/theme.css",
  "./data/links.json",
  "./data/links-legacy.json",
  "./js/api.js",
  "./js/auction-scanner.js",
  "./js/config.js",
  "./js/pdf-viewer.js",
  "./js/photos-retail.js",
  "./js/photos-wholesale.js",
  "./js/redesign-redirect.js",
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

const MEDIA_ASSET_RE = /\.(?:webp|png|jpg|jpeg|svg|woff2?)$/i;

function fetchWithTimeout(request, timeoutMs = 2200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { cache: "no-cache", signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function cacheFallback(req, url) {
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
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          APP_SHELL.map((u) => {
            const req = MEDIA_ASSET_RE.test(u)
              ? new Request(u)
              : new Request(u, { cache: "reload" });
            return fetch(req).then((resp) => {
              if (!resp || !resp.ok) throw new Error(`Install fetch failed: ${u}`);
              return cache.put(u, resp);
            });
          }),
        ),
      )
      .then(() => self.skipWaiting()),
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

  const cacheKey = url.search ? new Request(url.origin + url.pathname) : req;

  // Stale-while-revalidate for media/fonts; network-first (2.2s timeout) for HTML/JS/CSS/JSON to prevent module skew on deploys
  if (MEDIA_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.match(cacheKey, { ignoreSearch: true }).then((cached) => {
        const netPromise = fetchWithTimeout(req, 4000)
          .then((resp) => {
            if (resp && resp.status === 200) {
              const clone = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, clone)).catch(() => {});
            }
            return resp;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(netPromise);
          return cached;
        }
        return netPromise.then((resp) => (resp && resp.ok ? resp : cacheFallback(req, url)));
      })
    );
    return;
  }

  // Network-first (2.2s timeout) for HTML/JSON/manifests, falling back to cache on network error or 5xx
  event.respondWith(
    fetchWithTimeout(req, 2200)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, clone)).catch(() => {});
          return resp;
        }
        if (resp && resp.status >= 500) {
          return cacheFallback(req, url);
        }
        return resp;
      })
      .catch(() => cacheFallback(req, url))
  );
});
