#!/usr/bin/env python3
"""The picture round (25 dec).
1 every thing you can put in a room has a clean cut-out: see-through round it, sharp enough, its shape the one the room engine counts with;
2 the living room and the bedroom exist both empty (the tools) and furnished (the pages), every width there;
3 the empty rooms are used where you place things, the furnished ones where you look;
4 a room kept from before the new pictures opens in the new one with its things in their places;
5 the dots of a room picture follow the picture: they stay on their things;
6 the share pictures are 1200 x 630 and light.
Run after `python3 tools/build.py`:  python3 test/bilder.py"""
import http.server, json, socketserver, sys, threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: Handler(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));}catch(e){}"
IMG = ROOT / "assets/img"

# ---------------------------------------------------------------- 2 and 6: the files
for room in ("vardagsrum", "sovrum"):
    for w in (600, 900, 1600, 2400, 3200):
        a, b = IMG / f"rum/{room}-{w}.webp", IMG / f"rum/{room}-tomt-{w}.webp"
        ok(a.exists() and b.exists() and Image.open(a).width == w and Image.open(b).width == w, f"[2] {room} {w}: furnished and empty, in the width its name says")
    r = [Image.open(IMG / f"rum/{room}{x}-1600.webp").size for x in ("", "-tomt")]
    ok(r[0][0] / r[0][1] == r[1][0] / r[1][1] or abs(r[0][1] - r[1][1]) <= 1, f"[2] {room}: the two have the same shape: {r}")
for f in ("og", "og-svep", "og-svep-solo"):
    p = IMG / f"{f}.jpg"
    ok(Image.open(p).size == (1200, 630) and p.stat().st_size < 150_000, f"[6] {f}.jpg is 1200 x 630 and under 150 kB: {Image.open(p).size} {p.stat().st_size}")

with sync_playwright() as p:
    b = p.chromium.launch()

    def ctx_for(w, h, mob):
        kw = dict(viewport={"width": w, "height": h})
        if mob:
            kw.update(is_mobile=True, has_touch=True, device_scale_factor=2)
        c = b.new_context(**kw)
        c.add_init_script(INIT)
        c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((BASE, "data:", "blob:")) else r.abort())
        return c

    c = ctx_for(1440, 900, False)
    pg = c.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto(BASE + "mitt-rum/")
    pg.wait_for_function("!!(window.RQ && RQ.room && RQ.hem)")
    pg.wait_for_timeout(600)

    # ---------------------------------------------------------------- 1: the cut-outs
    for h, kind, ratio in pg.evaluate("RQ.PRODUCTS.filter((p) => RQ.room._kind(p)).map((p) => [p.handle, RQ.room._kind(p), RQ.room._ratio(p)])"):
        f = IMG / f"cut/{h}.webp"
        if not f.exists():
            ok(False, f"[1] {h} has a cut-out")
            continue
        im = Image.open(f).convert("RGBA")
        al = im.getchannel("A")
        hist = al.histogram()
        clear = hist[0] / (im.width * im.height)
        corners = [al.getpixel(q) for q in ((0, 0), (im.width - 1, 0))]
        ok(max(im.size) >= 320, f"[1] {h}: large enough to be sharp in the room: {im.size}")
        if kind not in ("wall", "rug", "window"):
            ok(clear > 0.02 and min(corners) < 40, f"[1] {h}: see-through round the thing: {clear:.2f} {corners}")
        if kind in ("throw", "cushion", "surface", "floor"):
            room_f = IMG / f"cut/{h}-rum.webp"
            q = Image.open(room_f).size if room_f.exists() else im.size
            ok(abs(q[1] / q[0] - ratio) / ratio < 0.12, f"[1] {h}: the room engine counts with the picture's own shape: {q[1] / q[0]:.2f} {ratio}")

    # ---------------------------------------------------------------- 3: empty in the tools, furnished on the pages
    smp = dict(pg.evaluate("RQ.SAMPLE_ROOMS.map((r) => [r.id, r.img])"))
    ok("-tomt-" in smp["vardagsrum"] and "-tomt-" in smp["sovrum"], f"[3] you place things in the empty rooms: {smp['vardagsrum']}")
    for rid in ("vardagsrum", "sovrum"):
        pg.goto(BASE + f"rum-{rid}/")
        pg.wait_for_timeout(700)
        src = pg.evaluate("[...document.querySelectorAll('.hs-stage .hs-img')].map((i) => i.currentSrc || i.src)")
        ok(src and all(f"/{rid}-" in s and "tomt" not in s for s in src), f"[3] {rid}: the room's page shows it furnished: {src}")
        ok(pg.evaluate("document.querySelectorAll('.hs-stage .hs').length") >= 3, f"[3] {rid}: the page has things to tap in the picture")

    # ---------------------------------------------------------------- 4: a room from before the new pictures
    pg.goto(BASE + "mitt-rum/")
    pg.wait_for_function("!!(window.RQ && RQ.room)")
    pg.evaluate("RQ.room.openWith({ room: 'vardagsrum', items: ['lysa-keramiklampa', 'lin-kuddfodral'] })")
    pg.wait_for_timeout(1500)
    key = pg.evaluate("Object.keys(localStorage).find((k) => { try { const v = JSON.parse(localStorage[k]); return v && v.sample && v.map === 'vardagsrum' && v.pic; } catch (e) { return false; } })")
    ok(bool(key), f"[4] a sample room is kept with the picture it was drawn for: {key}")
    if key:
        want = pg.evaluate("RQ.room.scene().map((i) => [i.h, i.x, i.y])")
        pg.evaluate("""(k) => { const v = JSON.parse(localStorage[k]); delete v.pic; v.img = String(v.img).replace('-tomt', ''); if (v.src) v.src = String(v.src).replace('-tomt', ''); localStorage[k] = JSON.stringify(v); }""", key)
        pg.reload()
        pg.wait_for_function("!!(window.RQ && RQ.room)")
        pg.wait_for_timeout(1500)
        got = pg.evaluate("RQ.room.scene().map((i) => [i.h, i.x, i.y])")
        ok("tomt" in pg.evaluate("RQ.room.get().img") and got == want, f"[4] it opens in the empty room, things in their places: {got} {want}")

    # ---------------------------------------------------------------- 5: the dots follow the picture
    for w, h, mob in ((1440, 900, False), (390, 844, True)):
        c2 = ctx_for(w, h, mob)
        q = c2.new_page()
        q.goto(BASE + "rum-vardagsrum/")
        q.wait_for_timeout(1600)
        d = q.evaluate("""(() => { const st = document.querySelector('.hs-stage'), im = st.querySelector('.hs-img').getBoundingClientRect(), pos = getComputedStyle(st).getPropertyValue('--pos').trim().split(/\\s+/).map((v) => parseFloat(v) / 100);
          const s = Math.max(im.width / 1600, im.height / 893), dw = 1600 * s, dh = 893 * s, ox = im.left + (im.width - dw) * pos[0], oy = im.top + (im.height - dh) * pos[1];
          return [...st.querySelectorAll('.hs:not([hidden])')].map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.hs, Math.round(r.left + r.width / 2 - ox - b.dataset.x / 100 * dw), Math.round(r.top + r.height / 2 - oy - b.dataset.y / 100 * dh)]; }); })()""")
        ok(d and all(abs(x) <= 4 and abs(y) <= 4 for _, x, y in d), f"[5 {w}] each dot is on its spot in the picture as it is drawn: {d}")
        c2.close()
    ok(not errs, f"no script errors: {errs[:3]}")
    b.close()

print(f"bilder: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
