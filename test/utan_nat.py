#!/usr/bin/env python3
"""Without a network (24 dec): after ONE visit the app still opens, also on pages never opened before, and it says so.
The service worker is only started for real visitors, so the page is told that it is not a test browser.
Run after `python3 tools/build.py`:  python3 test/utan_nat.py"""
import http.server, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def translate_path(self, path):  # the site lives one level down, as on GitHub Pages
        return super().translate_path(path[len("/butiken"):] if path.startswith("/butiken") else "/finns-inte")


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/butiken/"

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="allow")
    c.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false }); localStorage.setItem('rumiq-consent', JSON.stringify({stats:false,marketing:false,at:'2026-01-01'})); sessionStorage.setItem('rumiq-splash','1');")
    p = c.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)[:160]))
    p.goto(BASE + "butik/")  # one visit, and not even to the start page
    KEPT = "caches.open('rumiq-v1').then((c) => c.keys()).then((k) => k.some((r) => /site\\.min\\.js/.test(r.url)) && k.some((r) => /site-tools/.test(r.url)) && k.some((r) => /site\\.min\\.css/.test(r.url)) && k.some((r) => r.url === document.baseURI))"
    for _ in range(40):
        if p.evaluate(KEPT):
            break
        p.wait_for_timeout(400)
    ok(p.evaluate(KEPT), "one visit keeps the start page, the scripts and the styles")
    p.wait_for_timeout(600)
    p.evaluate("RQ.shop.addToCart('lysa-keramiklampa::0')")
    # a long visit: hundreds of pictures are seen, and the app must not throw out its own scripts to make room for them
    p.evaluate("(async () => { for (let i = 0; i < 12; i++) await Promise.all([...Array(25)].map((_, k) => fetch('assets/brand/favicon.png?v=x' + i + '-' + k).then((r) => r.blob()))); })()")
    p.wait_for_timeout(1500)
    ok(p.evaluate(KEPT), "after 300 pictures the start page, the scripts and the styles are still kept")
    many = p.evaluate("(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).filter((r) => /favicon\\.png/.test(r.url)).length; return n; })()")
    ok(50 <= many <= 200, f"the pictures kept have a limit: {many}")
    c.set_offline(True)
    p.evaluate("window.dispatchEvent(new Event('offline'))"); p.wait_for_timeout(300)
    ok("Du är utan nät" in p.evaluate("document.querySelector('#toast').innerText"), "it says that the network is gone")
    for path, h1 in (("butik/", "Alla produkter"), ("", None), ("svep/", None), ("produkt-lysa-keramiklampa/", "Lysa keramiklampa"), ("mitt-rum/", None), ("faq/", "Vanliga frågor")):
        try:
            p.goto(BASE + path); p.wait_for_function("window.RQ && RQ.router && document.querySelector('#view h1')", timeout=8000); p.wait_for_timeout(700)
            got = p.evaluate("document.querySelector('#view h1').innerText.trim()")
        except Exception as e:
            got = "ERROR " + str(e)[:80]
        ok(not got.startswith("ERROR") and (h1 is None or h1.lower() in got.lower()), f"/{path} opens without a network: {got!r}")
        ok(p.evaluate("[...document.styleSheets].length > 0 && getComputedStyle(document.body).fontFamily.includes('Familjen')") if not got.startswith("ERROR") else False, f"/{path} has its looks")
        ok(p.evaluate("location.pathname") == "/butiken/" + path, f"/{path} keeps its address")
    ok(p.evaluate("window.RQ && RQ.shop.cartCount()") == 1, "the cart is still there")
    c.set_offline(False)
    p.goto(BASE + "svep/"); p.wait_for_timeout(600)
    ok(p.evaluate("document.querySelector('base').getAttribute('href')") == "../", "with the network back, the page itself is fetched")
    ok(not errs, f"no page errors: {errs[:3]}")
    b.close()

print(f"{n - len(fails)}/{n} checks passed")
sys.exit(1 if fails else 0)
