// Service Worker: hält die App offline verfügbar.
// __BUILD__ wird beim Deploy durch den Commit-Hash ersetzt (siehe .github/workflows/pages.yml).
// Jeder neue Deploy erzeugt so einen neuen Cache, und die App bietet "Neu laden" an.
const CACHE = "pt-drill-__BUILD__";
const ASSETS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "fonts/fonts.css",
  "fonts/barlow-400.woff2",
  "fonts/barlow-600.woff2",
  "fonts/barlow-700.woff2",
  "fonts/barlow-condensed-600.woff2",
  "fonts/barlow-condensed-700.woff2",
  "fonts/saira-stencil-one-400.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png"
];

// cache: "reload" umgeht den HTTP-Cache (GitHub Pages: 10 min). Sonst landet nach einem Deploy die alte Seite im neuen Cache.
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("pt-drill-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", e => {
  if (e.data === "skipWaiting") self.skipWaiting();
});

// Cache first: die App startet sofort und ohne Netz.
// Navigationen fallen auf index.html zurück.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).catch(() => req.mode === "navigate" ? caches.match("index.html") : Response.error());
    })
  );
});

// Tipp auf die Fasten-Mitteilung öffnet die Fastenseite
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL("./#fasten", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async l => {
    if (!l[0]) return self.clients.openWindow(url);
    await l[0].focus();
    l[0].postMessage("fasten");
  }));
});
