/* RumIQ service worker: makes the site installable and keeps the last pages readable without a network.
   Network first for pages, so a published change is seen at once. Files with ?v= in the address never change,
   so they are served from the cache when they are there. Other sites (Supabase, Stripe, Google) are never touched.
   Two boxes: what the app needs to open (pages, scripts, styles, fonts) and pictures. The pictures have a limit of their own,
   so a long visit with hundreds of them never throws out the scripts. */
const CACHE = "rumiq-v1", PICS = "rumiq-bilder-v1";
const MAX_PICS = 160, MAX_PAGES = 80;
const isPic = (u) => /\.(webp|avif|jpe?g|png|gif|svg)$/i.test(new URL(u).pathname);

self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("rumiq-") && k !== CACHE && k !== PICS) await caches.delete(k);
    const c = await caches.open(CACHE); /* before 31 dec the pictures lay among the scripts */
    for (const r of await c.keys()) if (isPic(r.url)) await c.delete(r);
    await self.clients.claim();
  })());
});

/* the oldest pictures and the oldest pages go first; the start page always stays, it stands in for the others.
   One round at a time: a page with thirty pictures asks once more when the round is over, not thirty times at once */
const tidying = {}, again = {};
const trim = (pic) => {
  if (tidying[pic]) { again[pic] = true; return tidying[pic]; }
  return (tidying[pic] = (async () => { do { again[pic] = false; await clean(pic); } while (again[pic]); })().finally(() => { tidying[pic] = null; }));
};
const clean = async (pic) => {
  const c = await caches.open(pic ? PICS : CACHE), all = await c.keys();
  const list = pic ? all : all.filter((r) => new URL(r.url).pathname.endsWith("/") && r.url !== self.registration.scope), max = pic ? MAX_PICS : MAX_PAGES;
  for (let i = 0; i < list.length - max; i++) await c.delete(list[i]);
};
/* a new version of a script takes the old one's place */
const older = async (c, req) => {
  const u = new URL(req.url || req, self.registration.scope); if (!u.searchParams.has("v")) return;
  for (const r of await c.keys()) { const o = new URL(r.url); if (o.pathname === u.pathname && o.search !== u.search) await c.delete(r); }
};
const keep = (req, res) => {
  if (!res || !res.ok || res.type !== "basic") return;
  const copy = res.clone(), pic = isPic(req.url);
  caches.open(pic ? PICS : CACHE).then(async (c) => { await c.put(req, copy); if (!pic) await older(c, req); }).then(() => trim(pic)).catch(() => {});
};
const kept = (req, how) => caches.open(isPic(req.url) ? PICS : CACHE).then((c) => c.match(req, how));

/* The very first visit loads before this file is awake, so the page says which files it used (app.js): they are kept too,
   and the start page with them. Then the app opens without a network already after one visit. */
self.addEventListener("message", (e) => {
  const list = e.data && e.data.rumiqKeep; if (!Array.isArray(list)) return;
  e.waitUntil(Promise.all(list.slice(0, 60).map(async (u) => {
    try {
      const url = new URL(u, self.registration.scope); if (url.origin !== self.location.origin) return;
      const c = await caches.open(isPic(url.href) ? PICS : CACHE), page = url.pathname.endsWith("/");
      if (!page && (await c.match(url.href))) return;
      const res = await fetch(url.href); if (res && res.ok && res.type === "basic") { await c.put(url.href, res); await older(c, url.href); }
    } catch (x) {}
  })));
});
/* A page that was never opened, without a network: the start page's document stands in, and the site draws the right page
   from what is kept. Its <base> is written out in full, because the address is one level down. */
const standIn = async (c) => {
  const home = await c.match(self.registration.scope); if (!home) return Response.error();
  const html = (await home.text()).replace(/<base href="[^"]*">/, `<base href="${new URL(self.registration.scope).pathname}">`);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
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
      return (await c.match(req, { ignoreSearch: true })) || standIn(c);
    }));
    return;
  }
  /* without a network a page kept from before the last publishing asks for an older script: the newer one stands in */
  const gone = () => kept(req, { ignoreSearch: true }).then((hit) => hit || Response.error());
  const get = () => fetch(req).then((res) => { keep(req, res); return res; }).catch(gone);
  e.respondWith(url.searchParams.has("v") ? kept(req).then((hit) => hit || get()) : get());
});
