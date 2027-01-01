#!/usr/bin/env python3
"""The app, the menus, the footer and the 404 page (31 dec): an open app takes in a new version by itself, the iPhone app has a
Back button, the phone menu has one place for the tools, the year is right, and every link in the menus leads somewhere.
Without a network: utan_nat.py. The start picture: v16_splash.py.
Run after `python3 tools/build.py`:  python3 test/appen.py"""
import http.server, json, re, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0
VERSION = {"now": None}


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split("?")[0]
        if p == "/assets/version.json" and VERSION["now"]:
            return self.say(200, json.dumps(VERSION["now"]).encode(), "application/json")
        if not (ROOT / p.strip("/")).exists():  # GitHub Pages answers with 404.html
            return self.say(404, re.sub(rb'<base href="[^"]*">', b'<base href="/">', (ROOT / "404.html").read_bytes()), "text/html; charset=utf-8")
        super().do_GET()

    def say(self, code, body, kind):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
CK = "localStorage.setItem('rumiq-consent', JSON.stringify({stats:false,marketing:false,at:'2026-01-01'}));"
READY = "window.RQ && RQ.router && document.querySelector('#view h1')"


def new(b, w, h, phone, init=""):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=phone, has_touch=phone)
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    c.add_init_script("try{" + CK + init + "}catch(e){}")
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)[:160]))
    return p


def go(p, path, ms=700):
    p.goto(BASE + path)
    p.wait_for_function(READY)
    p.wait_for_timeout(ms)


with sync_playwright() as pw:
    b = pw.chromium.launch()

    # an app that has been open since before the last publishing
    for w, h, phone in ((390, 844, True), (1366, 768, False)):
        tag = f"[{w}]"
        p = new(b, w, h, phone)
        go(p, "butik/")
        real = json.loads((ROOT / "assets/version.json").read_text())
        ok(p.evaluate("(v) => { const m = RQ.version.mine(); return Object.keys(v).every((n) => m.includes(n + '?v=' + v[n])); }", real), f"{tag} version.json says the files the page has")
        VERSION["now"] = real
        p.evaluate("window.__same = 1; RQ.version.at = 0; RQ.version.look()")
        p.wait_for_timeout(300)
        p.evaluate("document.querySelector('footer a[href=\"faq/\"]').click()"); p.wait_for_timeout(700)
        ok(p.evaluate("[window.__same, RQ.currentRoute()]") == [1, "faq"], f"{tag} the same version: the next page is drawn as always")
        VERSION["now"] = {**real, "site.min.js": "00000000"}
        p.evaluate("RQ.shop.addToCart('lysa-keramiklampa::0'); RQ.version.look()"); p.wait_for_timeout(300)
        ok(p.evaluate("RQ.version.old") is False, f"{tag} it does not ask again within half an hour")
        p.evaluate("RQ.version.at = 0; document.dispatchEvent(new Event('visibilitychange'))"); p.wait_for_timeout(400)
        ok(p.evaluate("[RQ.version.old, window.__same, RQ.currentRoute()]") == [True, 1, "faq"], f"{tag} back in the app after a new publishing: it knows, and leaves the page you read alone")
        p.evaluate("document.querySelector('footer a[href=\"looks/\"]').click()"); p.wait_for_timeout(300); p.wait_for_function(READY); p.wait_for_timeout(500)
        ok(p.evaluate("[window.__same || 0, RQ.currentRoute(), RQ.shop.cartCount()]") == [0, "looks", 1], f"{tag} the next link fetches the new version, and the cart is still there: {p.evaluate('[window.__same || 0, RQ.currentRoute(), RQ.shop.cartCount()]')}")
        p.evaluate("window.__same = 2"); p.evaluate("document.querySelector('footer a[href=\"faq/\"]').click()"); p.wait_for_timeout(700)
        ok(p.evaluate("window.__same") == 2, f"{tag} only once, not on every link")
        p.go_back(); p.wait_for_timeout(500)
        ok(p.evaluate("RQ.currentRoute()") == "looks", f"{tag} Back works as before")
        if phone:  # the menu's links take the menu's place in the history
            p.evaluate("RQ.version.at = 0; RQ.version.look()"); p.wait_for_timeout(300)
            p.click("#burger"); p.wait_for_timeout(400); p.evaluate("window.__same = 3")
            p.locator("#mnav a[href='svep/']").click(); p.wait_for_timeout(400); p.wait_for_function(READY); p.wait_for_timeout(500)
            ok(p.evaluate("[window.__same || 0, RQ.currentRoute()]") == [0, "svep"], f"{tag} the same from the menu")
            p.go_back(); p.wait_for_timeout(700); p.wait_for_function(READY)
            ok(p.evaluate("RQ.currentRoute()") == "looks" and not p.evaluate("document.getElementById('mnav').classList.contains('open')"), f"{tag} and Back goes to the page before, without the menu")
        VERSION["now"] = None
        ok(not p.errs, f"{tag} no script errors: {p.errs[:2]}")
        p.context.close()

    # the app on an iPhone: Back beside the logo
    for w in (320, 375, 430, 820):
        tag = f"[iPhone {w}]"
        p = new(b, w, 760, True, "Object.defineProperty(navigator,'standalone',{get:()=>true});sessionStorage.setItem('rumiq-splash','1');")
        go(p, "")
        ok(p.evaluate("document.querySelector('.app-back').getBoundingClientRect().width") == 0, f"{tag} none on the start page")
        p.evaluate("RQ.go('butik')"); p.wait_for_timeout(600); p.evaluate("RQ.go('produkt-lysa-keramiklampa')"); p.wait_for_timeout(600)
        m = p.evaluate("(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), a = r('.app-back'), kids = [...document.querySelectorAll('#nav .app-lead > *, #nav .tools > *')].map((x) => x.getBoundingClientRect()).filter((x) => x.width).sort((x, y) => x.left - y.left); return [a.width, a.height, kids.every((x, i) => !i || x.left >= kids[i - 1].right - 1), kids[kids.length - 1].right <= innerWidth, document.documentElement.scrollWidth <= innerWidth]; })()")
        ok(m[0] >= 34 and m[1] >= 38 and all(m[2:]), f"{tag} there on a product, nothing overlaps or falls outside: {m}")
        p.click(".app-back"); p.wait_for_timeout(700)
        ok(p.evaluate("RQ.currentRoute()") == "butik", f"{tag} it goes to the page before")
        ok(p.get_attribute(".app-back", "aria-label") == "Tillbaka", f"{tag} it has a name")
        p.context.close()
    p = new(b, 390, 844, True, "Object.defineProperty(navigator,'standalone',{get:()=>true});sessionStorage.setItem('rumiq-splash','1');")
    go(p, "faq/"); p.evaluate("history.length"); p.evaluate("history.back = () => {}"); p.click(".app-back"); p.wait_for_timeout(1000)
    ok(p.evaluate("RQ.currentRoute()") in ("hem", ""), "with nothing to go back to it opens the start page")
    p.context.close()
    p = new(b, 390, 844, True); go(p, "faq/")
    ok(p.evaluate("!document.querySelector('.app-back')"), "in the browser there is none (the browser has its own)")
    p.context.close()

    # the row at the bottom marks the same place as the menu at the top: two lists of their own drifted apart (1 jan 2027)
    p = new(b, 390, 844, True); bad = []
    for r, want in (("hitta-ratt", "studio"), ("mala-vaggen", "studio"), ("matthjalpen", "studio"), ("studio", "studio"), ("rum-sovrum", "butik"), ("for-dig", "butik"), ("nyheter", "butik"), ("looks", "looks"), ("svep", "svep"), ("", "hem"), ("faq", None)):
        go(p, r + "/" if r else "")
        got = p.evaluate("(() => { const a = document.querySelector('#dock a[aria-current]'); return a ? a.dataset.dock : null; })()")
        if got != want: bad.append((r, got, want))
    ok(not bad, f"[nedre menyn] every page marks its place: {bad}")
    p.context.close()

    # the phone menu
    p = new(b, 390, 844, True)
    go(p, "butik/"); p.click("#burger"); p.wait_for_timeout(500)
    g = p.evaluate("(() => { const o = {}; let h = ''; [...document.querySelectorAll('#mnav > *')].forEach((e) => { if (e.matches('.nav-h')) { h = e.textContent; o[h] = []; } else if (h) (e.matches('a') ? [e] : [...e.querySelectorAll('a')]).forEach((a) => o[h].push(a.textContent.trim())); }); return o; })()")
    ok(list(g) == ["Butik", "Studio", "Upptäck", "Konto och hjälp"], f"[meny] four groups: {list(g)}")
    foot = p.evaluate("[...document.querySelectorAll('footer.site .cols a[href]')].map((a) => a.getAttribute('href'))")
    ok(set(g["Studio"]) == {"Alla verktyg", "Mitt rum", "Skapa fritt", "Måla väggen", "Tavelväggen", "Måtthjälpen", "Svep", "Hitta rätt", "Studio Plus"}, f"[meny] every tool under Studio: {g['Studio']}")
    ok(p.evaluate("(() => { const m = document.getElementById('mnav'); return m.scrollHeight / innerHeight; })()") < 1.75, "[meny] no longer than a screen and three quarters")
    low = p.evaluate("[...document.querySelectorAll('#mnav a:not(.nav-logo), #mnav button')].filter((a) => a.getBoundingClientRect().width && a.getBoundingClientRect().height < 44).map((a) => a.textContent)")
    ok(not low, f"[meny] every row can be hit: {low}")
    links = p.evaluate("[...new Set([...document.querySelectorAll('#mnav a[href], footer.site a[href], #megaShop a[href], #nav a[href]')].map((a) => a.href))]")
    dead = [u for u in links if u.startswith(BASE) and not (ROOT / u[len(BASE):].split("?")[0].split("#")[0] / "index.html").exists()]
    ok(len(links) > 40 and not dead, f"[meny] every link in the menus and the footer has a page: {dead}")
    ok(p.evaluate("document.querySelector('#yr').textContent") == str(p.evaluate("new Date().getFullYear()")), "[sidfot] the year is this year")
    p.context.close()
    p = new(b, 390, 844, True, "{const D=Date;window.Date=class extends D{constructor(...a){super(...(a.length?a:[D.UTC(2028,4,5)]))}static now(){return D.UTC(2028,4,5)}}}")
    go(p, "faq/")
    ok(p.evaluate("document.querySelector('#yr').textContent") == "2028", "[sidfot] and changes by itself")
    p.context.close()

    # signed in: Min profil once, and Logga ut
    p = new(b, 390, 844, True, "if (!sessionStorage.getItem('__in')) { sessionStorage.setItem('__in', '1'); localStorage.setItem('rumiq-customer', JSON.stringify({ email: 'test@example.com', name: 'Test', provider: 'demo-local', since: '2026-11-28T00:00:00Z' })); }")
    go(p, "faq/"); p.click("#burger"); p.wait_for_timeout(500)
    SEEN = "[...document.querySelectorAll('#mnav a')].filter((a) => a.getBoundingClientRect().width).map((a) => a.textContent.trim())"
    m = p.evaluate(SEEN)
    ok(m.count("Min profil") == 1 and "Logga ut" in m and "Logga in" not in m and "Skapa konto" not in m, f"[meny] signed in: {m[-10:]}")
    p.locator("#mnav a", has_text="Logga ut").click(); p.wait_for_timeout(900)
    p.click("#burger"); p.wait_for_timeout(500); m = p.evaluate(SEEN)
    ok("Logga in" in m and "Skapa konto" in m and "Logga ut" not in m, f"[meny] and signed out again: {m[-10:]}")
    ok(not p.errs, f"[meny] no script errors: {p.errs[:2]}")
    p.context.close()

    # the 404 page
    for w, h, phone, cols in ((390, 844, True, 2), (820, 1100, True, 4), (1024, 768, True, 4), (1440, 900, False, 4)):
        p = new(b, w, h, phone)
        res = p.goto(BASE + "produkt-lysa-lampa/"); p.wait_for_function(READY); p.wait_for_timeout(700)
        ok(res.status == 404 and p.inner_text("#view h1") == "Den här sidan finns inte" and p.input_value("#nfQ") == "lysa lampa", f"[404 {w}] it says so and has the words of the address in the search")
        rows = p.evaluate("(() => { const t = {}; [...document.querySelectorAll('.nf-pop .card')].forEach((c) => { const y = Math.round(c.getBoundingClientRect().top / 20); t[y] = (t[y] || 0) + 1; }); return Object.values(t); })()")
        ok(set(rows) == {cols}, f"[404 {w}] full rows of products: {rows}")
        apart = p.evaluate("[...document.querySelectorAll('.nf-pop .card')].every((c) => { const k = c.getBoundingClientRect(), l = [...c.querySelectorAll('.ph button')].map((x) => x.getBoundingClientRect()).filter((x) => x.width); return l.every((x, i) => x.left >= k.left && x.right <= k.right && l.every((y, j) => i === j || x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top)); })")
        ok(apart, f"[404 {w}] the buttons on the cards have room beside each other")
        p.press("#nfQ", "Enter"); p.wait_for_timeout(900)
        ok(p.evaluate("document.querySelectorAll('#search.open .card').length") > 0, f"[404 {w}] the search finds the lamp")
        ok(not p.errs, f"[404 {w}] no script errors: {p.errs[:2]}")
        p.context.close()
    b.close()

man = json.loads((ROOT / "manifest.webmanifest").read_text())
ok(all((ROOT / i["src"]).exists() for i in man["icons"]) and all((ROOT / s["url"] / "index.html").exists() for s in man["shortcuts"]), "[app] every icon and shortcut in the manifest exists")
from PIL import Image  # noqa: E402
size = {x["src"]: x["sizes"] for x in man.get("screenshots", [])}
ok(len([1 for x in man.get("screenshots", []) if x["form_factor"] == "narrow"]) >= 3 and all("%dx%d" % Image.open(ROOT / s).size == z for s, z in size.items()), f"[app] pictures for the install window, with the right sizes: {size}")
print(f"{n - len(fails)}/{n} checks passed")
sys.exit(1 if fails else 0)
