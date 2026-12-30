"""The start page (30 dec): the words over the picture can be read on every phone, no lone word in a heading, the parts in a good
order, every door leads somewhere, and nothing about tableware when there is none.   python3 test/startsidan.py [lasbar] [form] [dorrar]
ROOT=/another/checkout runs it against that one."""
import http.server, io, os, re, socketserver, sys, threading
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(os.environ.get("ROOT") or Path(__file__).resolve().parent.parent)
PARTS = sys.argv[1:] or ["lasbar", "form", "dorrar"]
bad, n = [], 0


def ok(c, t):
    global n
    n += 1
    if not c:
        bad.append(t)
        print("FAIL", t)


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class T(socketserver.ThreadingTCPServer):
    daemon_threads = True
    def handle_error(self, *a): pass


srv = T(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
U = f"http://127.0.0.1:{srv.server_address[1]}/"
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"
READY = "window.RQ && window.RQ_EARLY && !RQ_EARLY.on"


def lum(c):
    c = np.asarray(c, float) / 255
    return np.where(c <= .03928, c / 12.92, ((c + .055) / 1.055) ** 2.4) @ np.array([.2126, .7152, .0722])


def page(b, w, h, extra="", **k):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 900, has_touch=w < 900, locale="sv-SE", service_workers="block", **k)
    c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
    c.add_init_script(INIT + extra)
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)))
    p.goto(U, wait_until="load")
    p.wait_for_function(READY)
    return p


with sync_playwright() as pw:
    b = pw.chromium.launch()
    if "lasbar" in PARTS:
        for w, h in ((320, 568), (360, 640), (360, 780), (390, 844), (430, 932), (820, 1180)):
            for light in ("", "kvall"):
                p = page(b, w, h, f"localStorage.setItem('rumiq-ljus','{light}');" if light else "")
                p.wait_for_timeout(1500)
                ok(p.evaluate("document.documentElement.getAttribute('data-light')") == (light or "dag"), f"{w}: {light or 'dag'} is on")
                q = p.evaluate("""() => { const o = []; for (const [n, s] of [["h1", ".band.settle h1"], ["text", ".band.settle .sub"]]) { const e = document.querySelector(s), r = document.createRange(); r.selectNodeContents(e);
                  for (const x of r.getClientRects()) if (x.width > 8) o.push([n, x.x, x.y, x.width, x.height, getComputedStyle(e).color]); } return o; }""")
                p.add_style_tag(content=".band.settle *{color:transparent!important;background:none!important;border-color:transparent!important}")
                p.wait_for_timeout(120)
                im = np.asarray(Image.open(io.BytesIO(p.screenshot())).convert("RGB"))
                worst = {}
                for k, x, y, ww, hh, col in q:
                    fg = lum([float(v) for v in re.findall(r"[\d.]+", col)[:3]])
                    a = lum(im[int(y + hh * .2):int(y + hh * .85), int(x):int(x + ww)].reshape(-1, 3))
                    bg = np.percentile(a, 95 if fg > .4 else 5)
                    worst[k] = min(worst.get(k, 99), (max(fg, bg) + .05) / (min(fg, bg) + .05))
                ok(worst["h1"] >= 3 and worst["text"] >= 4.5, f"{w}x{h} {light or 'dag'}: the words over the picture can be read (heading {worst['h1']:.1f}, text {worst['text']:.1f})")
                p.context.close()

    if "form" in PARTS:
        LONE = """() => [...document.querySelectorAll("main h2, main .display")].filter((e) => e.offsetParent && e.getClientRects().length).map((e) => { const w = document.createTreeWalker(e, 4), rows = {}; let t;
          while ((t = w.nextNode())) { const re = /\\S+/g; let m; while ((m = re.exec(t.data))) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); const y = Math.round(r.getBoundingClientRect().top / 8); rows[y] = (rows[y] || 0) + 1; } }
          const k = Object.keys(rows).map(Number).sort((a, b) => a - b); return k.length > 1 && rows[k[k.length - 1]] === 1 && rows[k[0]] > 2 ? e.textContent.trim() : ""; }).filter(Boolean)"""
        for w, h, en in ((360, 780, 0), (820, 1180, 0), (1366, 860, 0), (1366, 860, 1), (1920, 1080, 0)):
            p = page(b, w, h, "localStorage.setItem('rumiq-lang',JSON.stringify('en'));" if en else "", reduced_motion="reduce")
            p.wait_for_timeout(500)
            ok(p.evaluate("document.documentElement.lang") == ("en" if en else "sv"), f"{w}: the page is in {'English' if en else 'Swedish'}")
            lone = p.evaluate(LONE)
            ok(not lone, f"{w} {'en' if en else 'sv'}: no heading ends in one lone word {lone}")
            ok(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{w}: nothing sticks out at the side")
            if w > 640:
                ys = p.evaluate("[...document.querySelectorAll('.wk-it')].map((e) => Math.round(e.getBoundingClientRect().top))")
                ok(len(ys) > 1 and len(set(ys)) == 1, f"{w}: the week's things stand in one row {ys}")
                ids = p.evaluate("[...document.querySelectorAll('#veckans-rum, #skapa-hem, .hduk')].map((e) => e.id || 'duk')")
                ok(ids == ["veckans-rum", "skapa-hem", "duk"], f"{w}: Veckans rum and Dukningen do not stand next to each other {ids}")
            if w == 820:
                ok(p.evaluate("(() => { const r = document.querySelector('.hrooms-in'); return r.scrollWidth <= r.clientWidth + 1; })()"), "820: all rooms fit in the row")
            p.context.close()

    if "dorrar" in PARTS:
        p = page(b, 390, 844)
        links = p.evaluate("""() => [...new Set([...document.querySelectorAll("main a[href], footer a[href], header a[href]")].map((a) => a.href))].filter((h) => h.startsWith(location.origin)).map((h) => { const u = new URL(h), id = decodeURIComponent(u.hash.slice(1)) || u.pathname.replace(/^\\/+|\\/+$/g, ""); return [id, !id || RQ.isRoute(id) || !!document.getElementById(id)]; })""")
        dead = [x for x, good in links if not good]
        ok(len(links) > 40 and not dead, f"every link on the page leads somewhere ({len(links)}): {dead}")
        p.click(".band.settle [data-room-setup]")
        p.wait_for_function("document.querySelector('.sheet.open') || /mitt-rum/.test(location.pathname + location.hash)", timeout=9000)
        ok(True, "Börja med ditt rum opens the room")
        ok(not p.errs, f"no errors: {p.errs}")
        p.context.close()
        p = page(b, 1366, 860)
        html = p.evaluate("() => { const all = [...RQ.PRODUCTS], drop = () => RQ.PRODUCTS.splice(0, RQ.PRODUCTS.length, ...all.filter((x) => x.cat !== 'kok-matplats')) && RQ.LOOKS.splice(0, RQ.LOOKS.length, ...RQ.LOOKS.filter((l) => l.items.every((h) => RQ.byHandle(h)))); /* as data.js does when the range is read */ const a = RQ.views.home().html; drop(); return [a, RQ.views.home().html]; }")
        ok("hduk" in html[0] and "utvalt" in html[1] and "hduk" not in html[1], "no tableware in the shop: the part about Dukning is not there")
        ok(not p.errs, f"no errors: {p.errs}")
        p.context.close()
    b.close()

print(f"startsidan: {n - len(bad)}/{n} ok")
sys.exit(1 if bad else 0)
