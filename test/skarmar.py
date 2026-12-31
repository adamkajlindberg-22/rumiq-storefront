#!/usr/bin/env python3
"""The screens between phone and computer, and English (third round of 24 dec).
1 tablet: Svep, Mitt rum, Studio and Skapa fritt keep to the page's own edges;
2 a phone lying down: the menu is low, the start page shows both buttons, Placera och skapa shows the room;
3 English: the last Swedish words are gone, and 1,98 is written 1.98;
4 nothing sticks out sideways on any of them.
Run after `python3 tools/build.py`:  python3 test/skarmar.py"""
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
    request_queue_size = 128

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


BOX = "(s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; })"
OVER = "document.documentElement.scrollWidth - document.documentElement.clientWidth"


def boxes(p, s):
    return p.evaluate(BOX, s)


with sync_playwright() as pw:
    b = pw.chromium.launch()

    # ---------------------------------------------------------------- 1 tablet
    for W, HT in ((820, 1180), (700, 1000)):
        c = ctx_for(b, W, HT, True)
        p = new_page(c, "svep/")
        wrap, flt, h1 = boxes(p, ".svep")[0], boxes(p, ".sv-filter")[0], boxes(p, ".sv-head h1")[0]
        ok(abs(wrap[2] - flt[2]) <= 2, f"{W} Svep: the filter ends where the page ends ({flt[2]} of {wrap[2]})")
        ok(h1[3] - h1[1] < 60, f"{W} Svep: the heading is one line ({h1[3] - h1[1]} px)")
        ok(p.evaluate(OVER) <= 0, f"{W} Svep: nothing sticks out")
        p.goto(BASE + "mitt-rum/"); p.wait_for_selector(".rm-empty-in"); p.wait_for_timeout(400)
        a, f = boxes(p, ".rm-empty-in")[0], boxes(p, ".rm-empty .rh-fig")[0]
        ok(abs(a[0] - f[0]) <= 2 and abs(a[2] - f[2]) <= 2, f"{W} Mitt rum: the ways to begin are as wide as the picture ({a[0]}-{a[2]}, {f[0]}-{f[2]})")
        p.goto(BASE + "skapa/"); p.wait_for_selector(".sk-pl"); p.wait_for_timeout(400)
        t, g = boxes(p, ".sk-pl"), boxes(p, ".sk-pls")[0]
        ok(len(t) == 5 and abs(t[2][2] - g[2]) <= 2 and abs(t[4][2] - g[2]) <= 2, f"{W} Skapa fritt: five ways to begin without a hole")
        ok(not p.errs, f"{W} no script errors {p.errs}")
        c.close()
    c = ctx_for(b, 820, 1180, True)
    p = new_page(c, "studio/")
    y = [r[1] for r in boxes(p, ".st-big-tx .btn")]
    ok(len(y) == 3 and abs(y[0] - y[1]) <= 1 and y[2] > y[0] + 100, f"820 Studio: the first two buttons stand on the same line, the third card has a row of its own {y}")
    c.close()

    # ---------------------------------------------------------------- 2 a phone lying down
    for W, HT in ((844, 390), (667, 375)):
        c = ctx_for(b, W, HT, True)
        p = new_page(c)
        r = boxes(p, ".hero .band .row .btn")
        ok(len(r) == 2 and all(x[3] <= HT for x in r), f"{W} the start page shows both buttons {r}")
        ok(p.evaluate(OVER) <= 0, f"{W} the start page does not stick out")
        p.goto(BASE + "butik/"); p.wait_for_selector(".dock a"); p.wait_for_timeout(500)
        d, a = boxes(p, ".dock")[0], boxes(p, ".dock a")
        ok(d[3] - d[1] <= 50 and d[3] <= HT, f"{W} the menu is one low row ({d[3] - d[1]} px)")
        ok(min(x[3] - x[1] for x in a) >= 40 and min(x[2] - x[0] for x in a) >= 44, f"{W} and still easy to hit")
        q = boxes(p, ".ask-btn")[0]
        ok(q[3] <= d[1] or q[0] >= d[2], f"{W} the chat button is clear of the menu")
        p.evaluate("RQ.loadTools && RQ.loadTools()"); p.goto(BASE + "mitt-rum/"); p.wait_for_function("!!(window.RQ && RQ.room && RQ.room.openWith)"); p.wait_for_timeout(400)
        p.evaluate("RQ.room.openWith({ room: 'vardagsrum', items: ['glob-bordslampa-opalglas', 'plad-ullblandning-havre'].map((h) => ({ h, v: 0 })) })"); p.wait_for_selector(".pl-go"); p.wait_for_timeout(700)
        g = boxes(p, ".pl-right>.pl-go")
        ok(bool(g) and g[0][3] - g[0][1] <= 70 and g[0][2] - g[0][0] <= W * .65, f"{W} Placera och skapa: the buttons leave the room in sight {g}")
        p.goto(BASE + "logga-in/"); p.wait_for_selector(".lg-hero"); p.wait_for_timeout(400)
        h = boxes(p, ".lg-hero h1")[0]
        ok(h[1] < HT * .6 and not boxes(p, ".lg-arches"), f"{W} the sign-in starts with its words (y {h[1]})")
        ok(not p.errs, f"{W} no script errors {p.errs}")
        c.close()

    # ---------------------------------------------------------------- 3 English
    c = ctx_for(b, 1366, 860)
    c.add_init_script("localStorage.setItem('rumiq-lang', JSON.stringify('en'))")
    p = new_page(c, "studio/")
    p.wait_for_timeout(500)
    t = p.inner_text("#view")
    ok("After" in t and "Efter" not in t, "Studio: before and after are both in English")
    p.evaluate("RQ.shop.signIn('kund@example.se', 'Anna Berg', 'email')")
    p.goto(BASE + "mitt-hem/"); p.wait_for_timeout(1200)
    ok("Hi Anna" in p.inner_text("#view") and "Hej" not in p.inner_text("#view"), "the profile greets in English")
    p.goto(BASE + "studio-plus/"); p.wait_for_timeout(1000)
    t = p.inner_text("#view")
    ok("1.98" in t and "1,98" not in t, "1,98 is written 1.98")
    for path, gone in (("angra/", "Har du ångrat dig"), ("juridik-villkor/", "Du har rätt att reklamera"), ("looks/", "illustration av"), ("svep/", "Dubbeltryck")):
        p.goto(BASE + path); p.wait_for_timeout(900)
        ok(gone not in p.content().split("<main", 1)[-1], f"{path} has no '{gone}' in English")
    ok(not p.errs, f"English: no script errors {p.errs}")
    c.close()
    # ---- 31 dec: what only a screen reader hears is in English too, the word on the heart button is its name, and the pictures are as sharp as they are large
    c = ctx_for(b, 390, 844, True)
    c.add_init_script("localStorage.setItem('rumiq-lang', JSON.stringify('en'));")
    WORDS = """() => [...document.querySelectorAll('[aria-label],[placeholder],[title],img[alt]')].filter((e) => !e.closest('[translate=no]')).flatMap((e) => ['aria-label', 'placeholder', 'title', 'alt'].map((a) => e.getAttribute(a) || ''))
      .map((t) => t.replace(/Gl\u00f6d/g, '')).filter((t) => /[\u00e5\u00e4\u00f6\u00c5\u00c4\u00d6]|\\b(och|att|inte|som|med|cm i|Storlek|Varukorg)\\b/.test(t)).slice(0, 4)"""
    for path in ("produkt-jute-tablett/", "produkt-sten-assiett/", "look-sov-gott/", "butik/", "mitt-rum/", "svep/"):
        p = new_page(c, path)
        got = p.evaluate(WORDS)
        ok(not got, f"[engelska] {path}: labels are in English: {got}")
        if path == "produkt-sten-assiett/":
            heart = "() => { const h = document.querySelector('.pactions [data-wish]'); return [(h.getAttribute('aria-label') || h.textContent).replace(/\\s+/g, ' ').trim(), h.querySelector('span').textContent.trim()]; }"
            before = p.evaluate(heart)
            p.locator(".pactions [data-wish]").first.click()
            p.wait_for_timeout(500)
            after = p.evaluate(heart)
            ok(before[1] in before[0] and after[1] in after[0] and before[1] != after[1] and "side plate" in after[0], f"[hj\u00e4rtat] what it says is what it is called: {before} {after}")
        p.close()
    c.close()
    for w, h, m in ((820, 1180, True), (1366, 768, False)):
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=m, has_touch=m, device_scale_factor=2 if m else 1, service_workers="block")
        c.add_init_script(CONSENT)
        p = new_page(c, "looks/")
        for path in ("looks", "inspiration"):
            p.evaluate("(r) => { location.hash = '#' + r; }", path)
            p.wait_for_timeout(900)
            for im in p.query_selector_all("div.im img"):
                im.scroll_into_view_if_needed()
                p.wait_for_timeout(120)
            p.wait_for_timeout(900)
            soft = p.evaluate("""async () => { const o = []; for (const i of document.querySelectorAll('div.im img')) { const r = i.getBoundingClientRect(), n = new Image(); n.src = i.currentSrc; await n.decode().catch(() => {});
              const k = Math.max(r.width / n.naturalWidth, r.height / n.naturalHeight) * devicePixelRatio; if (k > 1.5) o.push(i.currentSrc.split('/').pop() + ' x' + k.toFixed(1)); } return o; }""")
            ok(not soft, f"[skarpa bilder {w}] {path}: no cover picture is stretched: {soft}")
        c.close()
    b.close()

print(f"{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
