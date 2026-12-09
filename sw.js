/* RumIQ service worker: makes the site installable and keeps the last pages readable without a network.
   Network first for pages, so a published change is seen at once. Files with ?v= in the address never change,
   so they are served from the cache when they are there. Other sites (Supabase, Stripe, Google) are never touched. */
const CACHE = "rumiq-v1";
const MAX = 160;

self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("rumiq-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const trim = async () => {
  const c = await caches.open(CACHE), keys = await c.keys();
  for (let i = 0; i < keys.length - MAX; i++) await c.delete(keys[i]);
};
const keep = (req, res) => {
  if (!res || !res.ok || res.type !== "basic") return;
  const copy = res.clone();
  caches.open(CACHE).then((c) => c.put(req, copy)).then(trim).catch(() => {});
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => { keep(req, res); return res; }).catch(async () => {
      const c = await caches.open(CACHE);
      return (await c.match(req, { ignoreSearch: true })) || (await c.match(new URL("./", self.registration.scope).href)) || Response.error();
    }));
    return;
  }
  if (url.searchParams.has("v")) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req)).then((hit) => hit || fetch(req).then((res) => { keep(req, res); return res; })));
    return;
  }
  e.respondWith(fetch(req).then((res) => { keep(req, res); return res; }).catch(() => caches.open(CACHE).then((c) => c.match(req)).then((hit) => hit || Response.error())));
});
