"""The switch for opening day (29 dec): `open` in assets/js/config.js.
sidor   before: the pages say that the products are examples. Open: not one page says it, on phone and computer, and what stands there
        instead is in English too.
bygget  the build follows the switch (search engines, the footer's line) and refuses to open a shop that is not ready (tools/redo.py).
Run after `python3 tools/build.py`:  python3 test/oppen_butik.py [sidor|bygget]"""
import http.server, json, re, socketserver, subprocess, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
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


class Server(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


# what a shop that sells must not say anywhere
BEFORE = re.compile(r"exempelprodukt|testläge|testorder|förhandsversion|går inte att köpa än|(när|innan|tills) (butiken|vi|RumIQ) öppna|öppnar snart|är exempel(?! på)(?!\. Dina bilder)|vad som är exempel|innan försäljningen börjar|\bUtkast\b|i en tidig fas|TEST-1", re.I)
OPEN = {"open": True, "legalReviewed": True, "newsletter": {"live": True, "fn": "newsletter"}, "payments": ["Kort", "Klarna", "Swish"],
        "shopify": {"domain": "rumiq-test.myshopify.com", "token": "test", "version": "2026-10"},
        "company": {"name": "RumIQ AB", "orgnr": "559000-0000", "vat": "SE559000000001", "returnAddress": "Storgatan 1, 111 22 Stockholm", "address": "Storgatan 1, 111 22 Stockholm", "phone": "08-000 00 00", "email": "support@rumiq.se"}}
MORE = {"returnCost": "Du betalar returfrakten själv, 49 kr.", "deliveryArea": "Vi levererar till hela Sverige."}
CFG = """(([o, d]) => { let c; Object.defineProperty(window, 'RQ_CONFIG', { configurable: true, get() { return c; }, set(v) { c = Object.assign(v, o); Object.assign(c.delivery, d); } }); })(%s);"""
BASE = "try{localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));sessionStorage.setItem('rumiq-splash-at',String(Date.now()))}catch(e){}"
READY = "window.RQ && window.RQ_EARLY && !RQ_EARLY.on"
SKIP = re.compile(r"^(order-|rum-|mitt-rum-|svep-rum-|produkt-(?!lysa-keramiklampa|lin-kuddfodral))")
TEXT = """() => { const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { const e = t.parentElement, s = t.nodeValue.trim(); if (!s || !e || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) || e.closest('[translate=no]')) continue; if (e.closest('footer p.ai')) continue; out.push(s); } return out; }"""


def page(b, base, mob, opened, en):
    c = b.new_context(viewport={"width": 390, "height": 844} if mob else {"width": 1366, "height": 800}, is_mobile=mob, has_touch=mob, locale="sv-SE", service_workers="block")
    c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
    c.add_init_script(BASE + ("localStorage.setItem('rumiq-lang',JSON.stringify('en'));" if en else ""))
    if opened:
        c.add_init_script(CFG % json.dumps([OPEN, MORE]))
    g = c.new_page()
    g.errs = []
    g.on("pageerror", lambda e: g.errs.append(str(e)[:160]))
    g.goto(base)
    g.wait_for_function(READY)
    return c, g


def texts(g, routes):
    got = {}
    g.evaluate("RQ.PRODUCTS.forEach((p) => { p.maker = p.maker || 'Hemma AB, Borås'; })")  # the build refuses to open without it
    g.evaluate("RQ.shop.addToCart('lysa-keramiklampa::0')")
    for r in routes:
        g.evaluate("(r) => { location.hash = '#' + r; }", r or "hem")
        g.wait_for_timeout(110)
        got[r] = g.evaluate(TEXT)
    g.evaluate("RQ.openCart && RQ.openCart()")
    g.wait_for_timeout(250)
    got["(varukorgen)"] = g.evaluate(TEXT)
    return got


def sidor(b, base):
    routes = [r for r in (ROOT / "routes.txt").read_text().split("\n") if not SKIP.match(r)] + ["kassa", "angra", "frakt"]
    routes = list(dict.fromkeys(r.strip() for r in routes))
    c, g = page(b, base, True, False, False)
    old = texts(g, routes)
    c.close()
    said = [r for r, t in old.items() if any(BEFORE.search(x) for x in t)]
    ok({"", "butik", "produkt-lysa-keramiklampa", "kassa", "faq", "om"} <= set(said), f"[sidor] before the opening the pages say that the products are examples: {said}")
    for mob in (True, False):
        c, g = page(b, base, mob, True, False)
        new = texts(g, routes)
        for r, t in new.items():
            bad = sorted({x[:90] for x in t if BEFORE.search(x) and "inloggningen är inte kopplad" not in x})  # that line: only on a developer's own machine
            ok(not bad, f"[sidor] open, {'phone' if mob else 'computer'}, /{r}: {bad}")
        ok(not g.errs, f"[sidor] open: no errors {g.errs[:3]}")
        if mob:
            ok("Få 10 % på första köpet." in " ".join(new[""]), "[sidor] open: the start page offers the newsletter")
            asks = g.evaluate("() => ['kan man köpa', 'är butiken öppen', 'finns det rabatt på första köpet', 'är det säkert att handla'].map((q) => { try { return JSON.stringify(RQ.ask ? RQ.ask(q) : RQ.know ? RQ.know(q) : ''); } catch (e) { return ''; } })")
            ok(not any(BEFORE.search(x) for x in asks), f"[sidor] open: the chat says nothing old: {asks}")
        c.close()
    # what is new when the shop is open is in English as well
    sw = re.compile(r"[åäöÅÄÖ]|\b(och|inte|för|när|från|kassan|köpet|mejl|varan)\b")
    c, g = page(b, base, True, False, True)
    e0 = {x for t in texts(g, routes).values() for x in t}
    c.close()
    c, g = page(b, base, True, True, True)
    e1 = {x for t in texts(g, routes).values() for x in t}
    c.close()
    left = sorted(x[:110] for x in e1 - e0 if sw.search(x) and "Storgatan" not in x)
    ok(not left, f"[sidor] open, in English: {len(left)} Swedish texts: {left}")


def bygget():
    import build, redo
    f = ROOT / "index.html"
    html = f.read_text(encoding="utf-8")
    ok(build.LAUNCH is False and 'content="noindex"' in html and html.count('<p class="ai">') == 1 and "går inte att köpa än" in html, "[bygget] closed: noindex, and the footer says that the products are examples")
    d = redo.read()
    stop, _ = redo.check(d)
    ok(any("Shopify är inte kopplat" in x for x in stop) and any("exempelprodukterna" in x for x in stop) and any("organisationsnummer" in x for x in stop), f"[bygget] redo.py says what is missing: {stop}")
    d["C"].update({k: v for k, v in OPEN.items()})
    d["C"]["delivery"].update(MORE)
    d.update(source="shopify", noid=[], nosafe=[], looks=2, empty=["Uteliv"], card=False)
    ok(len(redo.check(d)[0]) == 1 and "inkorg" in redo.check(d)[0][0], f"[bygget] a withdrawal that nobody receives stops: {redo.check(d)[0]}")
    d["C"]["inbox"] = {"live": True}
    soft = redo.check(d)[1]
    ok(any("Bara 2 looks" in x for x in soft) and any("Uteliv" in x for x in soft) and any("presentkort" in x for x in soft) and not any("engelska" in x for x in soft), f"[bygget] and what ought to be done: {soft}")
    d["C"]["delivery"]["returnCost"] = "Returen kostar en slant."
    ok(any("delivery.returnCost saknar engelska" in x for x in redo.check(d)[1]), "[bygget] a line of our own without English is told")
    ok(redo.check(d)[0] == [], f"[bygget] nothing stops a shop where all is filled in: {redo.check(d)[0]}")
    d.update(noid=["Matta"], nosafe=["Lampa", "Matta"])
    ok(len(redo.check(d)[0]) == 2, f"[bygget] a product that cannot be bought, or has no maker, stops: {redo.check(d)[0]}")


ALL = ["sidor", "bygget"]
if __name__ == "__main__":
    want = sys.argv[1:] or ALL
    if "bygget" in want:
        bygget()
    if "sidor" in want:
        srv = Server(("127.0.0.1", 0), lambda *a, **k: Handler(*a, directory=str(ROOT), **k))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            b = p.chromium.launch()
            sidor(b, f"http://127.0.0.1:{srv.server_address[1]}/")
            b.close()
    print(f"oppen_butik: {n - len(fails)}/{n} ok")
    sys.exit(1 if fails else 0)
