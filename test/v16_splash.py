#!/usr/bin/env python3
"""v16 splash: the start picture (the R, RumIQ, the promise and a thin bar) in the browser too (founder 19 dec).
Run after `python3 tools/build.py`:  python3 test/v16_splash.py
A visitor sees it when they come to RumIQ, on a phone and on a computer, and then not again on the next page or
for 30 minutes. It is gone within 2.6 s. Search engines, link previews and test robots never see it."""
import http.server, importlib.util, re, socketserver, sys, threading, time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


spec = importlib.util.spec_from_file_location("build", ROOT / "tools/build.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)
PFX = urlparse(build.SITE).path.rstrip("/")


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split("?")[0]
        if not p.startswith(PFX + "/"):
            self.send_error(404)
            return
        self.path = p[len(PFX):] + ("?" + self.path.split("?")[1] if "?" in self.path else "")
        return super().do_GET()


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}{PFX}/"
CONSENT = "localStorage.setItem('rumiq-consent', JSON.stringify({stats:false, mkt:false, at:'2026-11-24'}));"
HUMAN = "Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });"
SEEN = "!!document.getElementById('splash') && getComputedStyle(document.getElementById('splash')).visibility === 'visible'"


def ctx_for(b, W, Hh, mobile, human=True, ua=None):
    kw = dict(viewport={"width": W, "height": Hh}, has_touch=mobile, is_mobile=mobile)
    kw["user_agent"] = ua or ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" if mobile
                              else "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")
    c = b.new_context(**kw)
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    c.add_init_script(CONSENT + (HUMAN if human else ""))
    return c


with sync_playwright() as p:
    b = p.chromium.launch()
    for W, Hh, mobile in ((390, 844, True), (1440, 900, False)):
        tag = f"[{W}]"
        c = ctx_for(b, W, Hh, mobile)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "produkt-lysa-keramiklampa/", wait_until="domcontentloaded")
        ok(pg.evaluate(SEEN), f"{tag} a visitor coming to RumIQ sees the start picture")
        st = pg.evaluate("(() => { const s = document.getElementById('splash'); return s ? { t: s.textContent, img: !!s.querySelector('img'), bar: !!s.querySelector('.sp-bar') } : null; })()")
        ok(st and "RumIQ" in st["t"] and "Se ditt hem innan du köper." in st["t"] and st["img"] and st["bar"], f"{tag} it has the R, RumIQ, the promise and the bar: {st}")
        if not mobile:
            box = pg.evaluate("(() => { const r = document.querySelector('#splash .sp-in').getBoundingClientRect(); return [r.left + r.width / 2, innerWidth / 2]; })()")
            ok(abs(box[0] - box[1]) < 4, f"{tag} centred on a computer: {box}")
        t0 = time.time()
        pg.wait_for_function("!document.getElementById('splash')", timeout=6000)
        took = time.time() - t0
        ok(took < 3.0, f"{tag} gone in time: {took:.1f} s")
        ok(pg.evaluate("getComputedStyle(document.body).visibility === 'visible' && !document.documentElement.classList.contains('splash')"), f"{tag} the page shows afterwards")
        ok(pg.evaluate("document.querySelector('#view h1') && document.querySelector('#view h1').getBoundingClientRect().height > 0"), f"{tag} the product page is there")
        pg.goto(BASE + "butik/", wait_until="domcontentloaded")
        ok(not pg.evaluate("!!document.getElementById('splash')"), f"{tag} not again on the next page")
        pg2 = c.new_page(); pg2.goto(BASE, wait_until="domcontentloaded")
        ok(not pg2.evaluate("!!document.getElementById('splash')"), f"{tag} not again in a new tab within 30 minutes")
        pg2.evaluate("localStorage.setItem('rumiq-splash-at', String(Date.now() - 31 * 60 * 1000)); sessionStorage.clear()")
        pg2.goto(BASE + "studio/", wait_until="domcontentloaded")
        ok(pg2.evaluate(SEEN), f"{tag} again after 30 minutes away")
        ok(not errs, f"{tag} no script errors: {errs[:2]}")
        c.close()
        # evening: dark start picture with the white R
        c = ctx_for(b, W, Hh, mobile); c.add_init_script("localStorage.setItem('rumiq-ljus','kvall');")
        pg = c.new_page(); pg.goto(BASE, wait_until="domcontentloaded")
        ev = pg.evaluate("(() => { const s = document.getElementById('splash'); return s ? [getComputedStyle(s).backgroundColor, s.querySelector('img').getAttribute('src')] : null; })()")
        ok(ev and ev[0] == "rgb(25, 26, 24)" and ev[1].endswith("rumiq-r-vit.svg"), f"{tag} evening: dark with the white R: {ev}")
        c.close()
    # never for robots and search engines
    for name, human, ua in (("a test robot", False, None), ("Googlebot", True, "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"),
                            ("a link preview", True, "facebookexternalhit/1.1")):
        c = ctx_for(b, 390, 844, True, human=human, ua=ua)
        pg = c.new_page(); pg.goto(BASE, wait_until="domcontentloaded")
        ok(not pg.evaluate("!!document.getElementById('splash') || document.documentElement.classList.contains('splash')"), f"{name} never sees the start picture")
        c.close()
    # ?splash shows it anywhere, for checking it by hand
    c = ctx_for(b, 390, 844, True, human=False)
    pg = c.new_page(); pg.goto(BASE + "?splash", wait_until="domcontentloaded")
    ok(pg.evaluate(SEEN), "?splash shows it")
    c.close()
    b.close()

print(f"\n{n - len(fails)} of {n} checks passed")
sys.exit(1 if fails else 0)
