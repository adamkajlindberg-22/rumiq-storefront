#!/usr/bin/env python3
"""Two tabs open, and the small things from the second round of 24 dec.
1 the cart, the hearts and the sign-in are the same in two tabs; adding in both keeps both;
2 a signed-in customer's own e-mail is filled in where it is asked for, and never over what was written;
3 the reason for signing in is forgotten when you leave the sign-in page;
4 the chat button never lies on the links at the foot of the page.
Run after `python3 tools/build.py`:  python3 test/tva_flikar.py"""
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


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
CONSENT = "localStorage.setItem('rumiq-consent', JSON.stringify({stats:false,marketing:false,at:'2026-01-01'})); try { sessionStorage.setItem('rumiq-splash','1'); } catch (e) {}"


def ctx_for(b, w, h, mobile=False):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, service_workers="block")
    c.add_init_script(CONSENT)
    c.route("**/*", lambda r: r.continue_() if r.request.url.startswith((BASE, "data:", "blob:")) else r.abort())
    return c


def new_page(c, path=""):
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)[:160]))
    p.goto(BASE + path)
    p.wait_for_function("window.RQ && RQ.router && RQ.shop && document.querySelector('#view').children.length")
    p.wait_for_timeout(500)
    return p


with sync_playwright() as pw:
    b = pw.chromium.launch()

    # ---------------------------------------------------------------- 1 two tabs
    c = ctx_for(b, 1366, 860)
    one, two = new_page(c, "produkt-lysa-keramiklampa/"), new_page(c, "butik/")
    one.click("#add"); two.wait_for_timeout(500)
    ok(two.evaluate("RQ.shop.cartCount()") == 1, "the other tab has the thing just added")
    ok(two.evaluate("document.querySelector('.tools [data-count=cart]').textContent") == "1", "and its number shows it")
    two.evaluate("RQ.shop.addToCart('sand-keramikvas::0')"); one.wait_for_timeout(500)
    ok(one.evaluate("RQ.shop.cartCount()") == 2 and two.evaluate("RQ.shop.cartCount()") == 2, "adding in both tabs keeps both things")
    ok(one.evaluate("JSON.parse(localStorage.getItem('rumiq-cart')).length") == 2, "and both are kept in the browser")
    one.evaluate("RQ.shop.setQty('sand-keramikvas::0', 0)"); two.wait_for_timeout(500)
    ok(two.evaluate("RQ.shop.cartCount()") == 1, "a thing taken away is away in both")
    heart = "document.querySelector('#view [data-wish=\"lysa-keramiklampa\"]').getAttribute('aria-pressed')"
    one.evaluate("RQ.shop.toggleWish('lysa-keramiklampa')"); two.wait_for_timeout(500)
    ok(two.evaluate(heart) == "true" and two.evaluate("RQ.shop.isWished('lysa-keramiklampa')"), "a heart pressed in one tab is red in the other")
    two.evaluate("RQ.shop.toggleWish('sand-keramikvas')"); one.wait_for_timeout(400)
    ok(one.evaluate("RQ.shop.wishlist().length") == 2, "hearts from both tabs are kept")
    one.evaluate("RQ.shop.signIn('kund@example.se','Anna Berg','email')"); two.goto(BASE + "mitt-hem/"); two.wait_for_timeout(700)
    ok("Hej, Anna" in two.evaluate("document.querySelector('#view h1').innerText"), "the profile is open in the other tab")
    one.evaluate("RQ.shop.signOut()"); two.wait_for_timeout(900)
    ok("Hej, Anna" not in two.evaluate("document.querySelector('#view h1').innerText"), "signed out in one tab: the profile closes in the other")
    # a tab that slept: the change came while it did not listen
    one.evaluate("window.addEventListener('storage', (e) => e.stopImmediatePropagation(), true)")
    one.evaluate("localStorage.setItem('rumiq-cart', JSON.stringify([{ v: 'lysa-keramiklampa::0', q: 3 }]))")
    one.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); one.wait_for_timeout(200)
    ok(one.evaluate("RQ.shop.cartCount()") == 3, "a tab shown again reads the cart again")
    ok(not one.errs and not two.errs, f"no page errors: {one.errs[:2]} {two.errs[:2]}")
    c.close()

    # ---------------------------------------------------------------- 2 your own e-mail is already there
    c = ctx_for(b, 390, 844, True)
    p = new_page(c, "kontakt/")
    ok(p.evaluate("document.querySelector('#contactForm [name=email]').value") == "", "a guest writes the e-mail")
    p.evaluate("RQ.shop.signIn('kund@example.se','Anna Berg','email')")
    for path, sel in (("kontakt/", "#contactForm [name=email]"), ("onska/", "#voteEmail"), ("presentkort/", "#gcEmail"), ("spara-order/", "#trForm [name=email]")):
        p.goto(BASE + path); p.wait_for_timeout(700)
        ok(p.evaluate("(s) => { const e = document.querySelector(s); return e ? e.value : null; }", sel) == "kund@example.se", f"{path} has the customer's e-mail")
    p.goto(BASE + "kontakt/"); p.wait_for_timeout(600)
    ok(p.evaluate("document.querySelector('#contactForm [name=name]').value") == "Anna Berg", "and the name")
    p.evaluate("(() => { const e = document.querySelector('#contactForm [name=email]'); e.value = 'annan@example.se'; RQ.fillMe(document); })()")
    ok(p.evaluate("document.querySelector('#contactForm [name=email]').value") == "annan@example.se", "what the customer wrote is never changed")

    # ---------------------------------------------------------------- 3 the reason for signing in
    p.evaluate("RQ.shop.signOut()")
    p.goto(BASE + "studio-stylist/"); p.wait_for_timeout(700)
    ok("Fråga stylisten" in p.evaluate("document.querySelector('#view h1').innerText"), "the stylist asks you to sign in")
    p.evaluate("RQ.go('butik')"); p.wait_for_timeout(700)
    p.evaluate("RQ.go('logga-in')"); p.wait_for_timeout(700)
    ok("Fråga stylisten" not in p.evaluate("document.querySelector('#view h1').innerText"), "later, the sign-in page is the ordinary one")
    p.evaluate("RQ.go('butik')"); p.wait_for_timeout(500)
    p.evaluate("RQ.needLogin('room')"); p.wait_for_timeout(700)
    ok(p.evaluate("sessionStorage.getItem('rumiq-after-login')") == "#butik" and "spara rummet" in p.evaluate("document.querySelector('.lg-why').innerText"), "asked again, it says why and remembers where you were")
    ok(not p.errs, f"no page errors: {p.errs[:2]}")
    c.close()

    # ---------------------------------------------------------------- 4 the foot of the page
    HIT = """() => { const b = document.querySelector('.ask-btn'), r = b.getBoundingClientRect(), s = getComputedStyle(b); if (b.hidden || s.visibility === 'hidden' || s.display === 'none') return [];
      return [...document.querySelectorAll('footer.site .bottom a, footer.site .bottom button')].filter((x) => { const q = x.getBoundingClientRect(); return q.width && q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom; }).map((x) => x.textContent.trim()); }"""
    for w, h, m in ((1366, 860, False), (1024, 768, False), (390, 844, True), (320, 568, True)):
        c = ctx_for(b, w, h, m); p = new_page(c, "faq/")
        for lang in ("sv", "en"):
            p.evaluate("(l) => localStorage.setItem('rumiq-lang', JSON.stringify(l))", lang); p.goto(BASE + "faq/"); p.wait_for_timeout(900)
            p.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); p.wait_for_timeout(500)
            p.evaluate("window.scrollBy(0, -12)"); p.wait_for_timeout(500)
            hit = p.evaluate(HIT)
            ok(not hit, f"[{w} {lang}] the chat button lies on {hit}")
            ok(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), f"[{w} {lang}] nothing sticks out sideways")
        c.close()
    b.close()

print(f"{n - len(fails)}/{n} checks passed")
sys.exit(1 if fails else 0)
