// Offline support. App files: use the network when online (so updates arrive), fall back to the
// saved copy offline. The rules engine and card data: saved copy first (they are large).
// Card art and fonts: saved the first time they are shown, then reused.
const VERSION = "mf-4";
const CORE = ["./", "./index.html", "./app.js", "./worker.js", "./manifest.webmanifest",
  "./engine/ironsmith.js", "./engine/engine.js", "./engine/compiler.js", "./engine/verifier.js",
  "./engine/engine_bg.wasm.gz", "./data/decks.json", "./data/cards.json", "./data/devtags.json", "./icons/icon-192.png", "./icons/icon-180.png"];
const BIG = /engine_bg\.wasm\.gz$|\/data\/cards\.json$/;
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== "mf-art").map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "cards.scryfall.io" || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open("mf-art").then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  const key = url.pathname.endsWith("/") ? new Request(url.origin + url.pathname) : new Request(url.origin + url.pathname);
  if (BIG.test(url.pathname)) {
    e.respondWith(caches.open(VERSION).then(async (c) => (await c.match(key)) || fetch(req).then((r) => { if (r.ok) c.put(key, r.clone()); return r; })));
    return;
  }
  // no-cache: always ask the server whether the file changed (the browser's own cache can hold
  // GitHub Pages files for 10 minutes, which made updates look like they had not landed)
  e.respondWith(fetch(req, { cache: "no-cache" }).then((r) => { if (r.ok) caches.open(VERSION).then((c) => c.put(key, r.clone())); return r; })
    .catch(() => caches.open(VERSION).then((c) => c.match(key)).then((m) => m || caches.match("./index.html"))));
});
