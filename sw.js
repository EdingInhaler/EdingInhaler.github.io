const CACHE_NAME = "terfens-static-v65";
const PRECACHE_URLS = [
  "/index.html",
  "/ortsteile.html",
  "/ausfluege.html",
  "/geschichte.html",
  "/galerie.html",
  "/events.html",
  "/ki.html",
  "/gta.html",
  "/guessr.html",
  "/zeitreise.html",
  "/quiz.html",
  "/wort.html",
  "/impressum.html",
  "/datenschutz.html",
  "/404.html",
  "/offline.html",
  "/style.css",
  "/events.css",
  "/ki.css",
  "/gta.css",
  "/guessr.css",
  "/zeitreise.css",
  "/quiz.css",
  "/wort.css",
  "/theme-init.js",
  "/script.js",
  "/share-card.js",
  "/events.js",
  "/ki.js",
  "/gta.js",
  "/guessr.js",
  "/zeitreise.js",
  "/quiz.js",
  "/wort.js",
  "/events/engine.mjs",
  "/events/data/events.json",
  "/ki/engine.mjs",
  "/ki/knowledge.json",
  "/gta/engine.mjs",
  "/gta/renderer3d.mjs",
  "/assets/data/terfens-buildings.json",
  "/assets/data/terfens-roads.json",
  "/zeitreise/engine.mjs",
  "/zeitreise/data/photos.json",
  "/wort/engine.mjs",
  "/assets/vendor/leaflet/leaflet.css",
  "/assets/vendor/leaflet/leaflet.js",
  "/manifest.webmanifest",
  "/assets/fonts/fraunces-latin.woff2",
  "/assets/fonts/plus-jakarta-sans-latin.woff2",
  "/assets/img/icon-192.png",
  "/assets/img/icon-512.png",
  "/assets/img/apple-touch-icon.png"
];

const OFFLINE_IMG_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">' +
  '<rect width="640" height="400" fill="#101311"/>' +
  '<polygon points="140,300 265,135 375,300" fill="#226b44"/>' +
  '<polygon points="275,300 390,165 500,300" fill="#5cd390" opacity="0.9"/>' +
  '<text x="320" y="352" fill="#b5bdb6" font-family="sans-serif" font-size="22" text-anchor="middle">terfens.me (offline)</text>' +
  '</svg>';

const EXTENSIONLESS_PAGES = new Set([
  "/ortsteile",
  "/ausfluege",
  "/geschichte",
  "/galerie",
  "/events",
  "/ki",
  "/gta",
  "/guessr",
  "/zeitreise",
  "/quiz",
  "/wort",
  "/impressum",
  "/datenschutz",
  "/offline",
  "/404"
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) => cache.add(new Request(url, { cache: "reload" })))
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function matchNavigationFallback(req, pathname) {
  const direct = await caches.match(req, { ignoreSearch: true });
  if (direct) return direct;

  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") {
    const idx = await caches.match("/index.html", { ignoreSearch: true });
    if (idx) return idx;
  }
  if (EXTENSIONLESS_PAGES.has(clean)) {
    const htmlMatch = await caches.match(`${clean}.html`, { ignoreSearch: true });
    if (htmlMatch) return htmlMatch;
  }

  return (
    (await caches.match("/offline.html", { ignoreSearch: true })) ||
    (await caches.match("/index.html", { ignoreSearch: true })) ||
    Response.error()
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/admin(?:\.(?:html|js|css))?\/?$/i.test(url.pathname)) return;
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/assets/img/")) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() =>
            new Response(OFFLINE_IMG_SVG, {
              status: 200,
              headers: { "Content-Type": "image/svg+xml; charset=utf-8" }
            })
          );
      })
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(url.href, { cache: "no-cache", credentials: "same-origin" })
        .then((res) => {
          if (res && res.redirected) {
            return Response.redirect(res.url, 302);
          }
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => matchNavigationFallback(req, url.pathname))
    );
    return;
  }

  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req, { ignoreSearch: true });
        return cached || Response.error();
      })
  );
});
