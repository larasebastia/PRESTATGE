/* Prestatge: service worker.
   - L'app (index, manifest, icones) es desa al dispositiu i funciona sense connexió.
   - Tipus de lletra i portades es desen a mesura que es fan servir.
   - Les cerques de llibres (OpenLibrary, Google Books) sempre van a la xarxa. */
const VERSION = "prestatge-v14";
const SHELL = ["./", "index.html", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png", "icons/favicon-32.png"];
const RUNTIME = VERSION + "-runtime";

self.addEventListener("install", e => {
  // cache:"reload" evita que la caché HTTP del navegador serveixi un index.html antic
  e.waitUntil(
    caches.open(VERSION)
      .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== RUNTIME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function staleWhileRevalidate(req) {
  return caches.open(RUNTIME).then(cache =>
    cache.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Pàgines de l'app: primer la còpia local; si no hi és, xarxa; sense res, l'index.
  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") {
      e.respondWith(
        caches.match("index.html").then(hit => hit || fetch(req)).catch(() => caches.match("index.html"))
      );
      return;
    }
    e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
    return;
  }

  // Tipus de lletra i portades: es desen a mesura que es fan servir.
  // Les peticions CORS (per dibuixar la portada en un canvas) van directes a la xarxa:
  // una còpia "opaca" desada pels <img> faria fallar el canvas.
  if (req.mode === "cors" && url.hostname === "covers.openlibrary.org") return;
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com" ||
      url.hostname === "covers.openlibrary.org") {
    e.respondWith(staleWhileRevalidate(req));
    return;
  }
  // La resta (cerques, lector de fotos...) va directe a la xarxa.
});
