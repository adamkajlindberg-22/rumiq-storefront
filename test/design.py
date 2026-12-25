#!/usr/bin/env python3
"""The design round (25 dec).
1 Looks opens with one large look you can step into; the others line up under it, five things or four;
2 the shop: categories in a row on phones, a look across the row in the long list, gone when you filter;
3 Mitt rum: no boxes in boxes, the first way in first;
4 the questions can be searched, and the chat takes over when nothing fits;
5 Om RumIQ is told in pictures;
6 the chat button folds to its icon while you read, and never lies on the big look's buttons;
7 all of it in English.
Run after `python3 tools/build.py`:  python3 test/design.py"""
import http.server, re, socketserver, sys, threading
from pathlib import Path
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
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));%s}catch(e){}"


def page(b, path, w, h, extra="", still=False):
    mob = w < 700
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob, locale="sv-SE", service_workers="block", **({"reduced_motion": "reduce"} if still else {}))
    c.add_init_script(INIT % extra)
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)[:160]))
    p.goto(BASE + path)
    p.wait_for_function("!!(window.RQ && RQ.room && RQ.hem && document.querySelector('#view').children.length)")
    p.wait_for_timeout(500)
    return c, p


WIDE = "document.documentElement.scrollWidth <= innerWidth + 1"
BOX = "(q) => [...document.querySelectorAll(q)].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.right), Math.round(r.bottom + scrollY)]; })"

with sync_playwright() as pw:
    b = pw.chromium.launch()
    for w, h in ((320, 640), (390, 844), (820, 1100), (1440, 900)):
        t = f"[{w}]"
        c, p = page(b, "looks/", w, h)
        r = p.evaluate("""() => { const f = document.querySelector('.lf'), im = f.querySelector('img'); return { n: document.querySelectorAll('article.lc').length, all: RQ.LOOKS.length, grid: document.querySelectorAll('.looks-grid .lc').length,
          same: !!document.querySelector('.looks-grid [data-lookrow="' + f.querySelector('[data-lookrow]').dataset.lookrow + '"]'), go: f.querySelector('.lf-act > .btn').innerText, h: f.offsetHeight, over: [...f.querySelectorAll('.btn')].filter((x) => x.scrollWidth > x.clientWidth + 1).length, loaded: im.naturalWidth > 0 }; }""")
        ok(r["n"] == r["all"] and r["grid"] == r["all"] - 1 and not r["same"], f"{t} looks: every look once, one of them large: {r}")
        ok(r["go"] == "Kliv in i rummet" and r["loaded"] and not r["over"] and r["h"] > h * 0.45, f"{t} looks: the large one says what it is, and its words fit: {r}")
        a, q = p.evaluate(BOX, ".lf .btn"), p.evaluate(BOX, "#askBtn")[0]
        ok(not any(x[0] < q[2] and x[2] > q[0] and x[1] < q[3] and x[3] > q[1] for x in a), f"{t} looks: the chat button lies beside the buttons: {a} {q}")
        ok(p.evaluate(WIDE), f"{t} looks: nothing sticks out")
        if w == 1440:
            y = p.evaluate("[...document.querySelectorAll('.looks-grid .lc')].slice(4, 7).map((e) => Math.round(e.querySelector('h3').getBoundingClientRect().top - e.getBoundingClientRect().top))")
            ok(max(y) - min(y) <= 1, f"{t} looks: the names line up, also with five things: {y}")
        p.click(".lf-act > .btn")
        p.wait_for_function("!!document.querySelector('#ld')", timeout=6000)
        ok(not p.errs, f"{t} looks: the button opens the room, no errors: {p.errs[:1]}")

        p.goto(BASE + "butik/")
        p.wait_for_function("document.querySelectorAll('#results .card').length === 33")
        r = p.evaluate("""() => { const g = [...document.querySelector('#results > .grid').children], n = getComputedStyle(document.querySelector('#results > .grid')).gridTemplateColumns.split(' ').length, ra = document.querySelector('.cat-rail');
          return { at: g.map((e, i) => e.classList.contains('lkb') ? i : -1).filter((i) => i >= 0), n, rail: getComputedStyle(ra).display !== 'none', chips: ra.querySelectorAll('a').length, on: ra.querySelector('[aria-current]').innerText, tall: Math.min(...[...ra.querySelectorAll('a')].map((e) => e.offsetHeight)), price: document.querySelector('.lkb-p').innerText }; }""")
        ok(r["at"] == [12, 25] and 12 % r["n"] == 0, f"{t} shop: a look after 12 and 24 things, with no hole before it: {r}")
        ok(r["rail"] == (w <= 900) and r["chips"] == 9 and (w > 900 or r["tall"] >= 44), f"{t} shop: the categories in a row on small screens: {r}")
        ok("3\u00a0318" in r["price"] or "3 318" in r["price"], f"{t} shop: the look's own price: {r['price']}")
        ok(p.evaluate(WIDE), f"{t} shop: nothing sticks out")
        p.evaluate("(() => { const i = document.querySelector('#fForm input[value=belysning-atmosfar]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); })()")
        p.wait_for_timeout(200)
        ok(p.evaluate("!document.querySelector('.lkb') && document.querySelectorAll('#results .card').length === 5"), f"{t} shop: a filtered list has only what you asked for")
        p.goto(BASE + "kategori-uteliv/")
        p.wait_for_function("!!document.querySelector('.cat-rail .on')")
        p.wait_for_timeout(300)
        ok("alla 1" not in p.evaluate("document.querySelector('.list-end').innerText"), f"{t} one thing in a list is not 'alla 1 produkt'")
        if w <= 900:
            x = p.evaluate("(() => { const r = document.querySelector('.cat-rail .on').getBoundingClientRect(); return [r.left, r.right, innerWidth]; })()")
            ok(x[0] >= 0 and x[1] <= x[2] + 1, f"{t} the category you are in is seen in the row: {x}")

        p.goto(BASE + "mitt-rum/")
        p.wait_for_function("!!document.querySelector('.rm-empty-in')")
        r = p.evaluate("() => { const s = (q) => getComputedStyle(document.querySelector(q)), g = document.querySelector('.rm-guest'); return { box: s('.rm-empty').borderTopWidth + s('.rm-empty').paddingLeft + s('.rm-start').paddingLeft, under: g.compareDocumentPosition(document.querySelector('.rm-empty')) === 2, small: Math.min(...[...document.querySelectorAll('.rm-start .btn')].map((e) => e.offsetHeight)) }; }")
        ok(r["box"] == "0px0px0px" and r["under"] and r["small"] >= 44, f"{t} Mitt rum: no box in a box, the account line comes after: {r}")
        ok(p.evaluate(WIDE), f"{t} Mitt rum: nothing sticks out")

        p.goto(BASE + "faq/")
        p.wait_for_function("!!document.querySelector('#faqQ')")
        SEE = "[...document.querySelectorAll('.faq-group details')].filter((e) => e.offsetParent).map((e) => e.querySelector('summary').innerText.trim())"
        total = len(p.evaluate(SEE))
        p.fill("#faqQ", "ånger")
        few = p.evaluate(SEE)
        ok(0 < len(few) < total / 2 and p.evaluate("[...document.querySelectorAll('.faq-group details')].some((d) => d.open)"), f"{t} faq: the search narrows {total} to {few}, and opens the first")
        ok(p.evaluate("[...document.querySelectorAll('.faq-group')].filter((g) => g.offsetParent).every((g) => [...g.querySelectorAll('details')].some((d) => d.offsetParent))"), f"{t} faq: no heading without questions")
        p.fill("#faqQ", "hur stor matta i vardagsrummet")
        ok(not p.evaluate(SEE) and p.evaluate("document.querySelector('#faqNone').offsetHeight") > 40, f"{t} faq: nothing fits, and it says so")
        p.click("#faqAsk")
        p.wait_for_function("RQ.ask.isOpen() && document.querySelectorAll('#askLog .msg').length > 2", timeout=9000)
        ok("matta" in p.evaluate("document.querySelector('#askLog').innerText").lower(), f"{t} faq: the chat gets the question")
        p.keyboard.press("Escape")
        p.wait_for_timeout(400)
        p.fill("#faqQ", "")
        ok(len(p.evaluate(SEE)) == total and not p.evaluate("[...document.querySelectorAll('.faq-group details')].some((d) => d.open)"), f"{t} faq: emptied, every question is back")

        p.goto(BASE + "om/")
        p.wait_for_function("!!document.querySelector('.om')")
        p.evaluate("document.querySelectorAll('.om img').forEach((i) => (i.loading = 'eager'))")
        p.wait_for_function("[...document.querySelectorAll('.om img')].every((i) => i.naturalWidth > 0)", timeout=6000)
        x = p.evaluate(BOX, ".page-head h1, .om-big, .om-three, .om-end")
        ok(p.evaluate("document.querySelectorAll('.om img').length") == 5 and max(abs(e[0] - x[0][0]) for e in x) <= 1 and x[0][0] >= 14, f"{t} om: five pictures, one left edge: {x}")
        ok(p.evaluate(WIDE), f"{t} om: nothing sticks out")
        if w == 1440:
            wide = p.evaluate("document.querySelector('#askBtn').offsetWidth")
            p.evaluate("scrollTo({ top: 700, behavior: 'instant' })")
            p.wait_for_timeout(700)
            fold = p.evaluate("document.querySelector('#askBtn').offsetWidth")
            p.hover("#askBtn")
            p.wait_for_timeout(600)
            ok(fold <= 52 < wide and p.evaluate("document.querySelector('#askBtn').offsetWidth") > 100, f"{t} the chat button folds while you read and opens under the pointer: {wide} {fold}")
        ok(not p.errs, f"{t} no script errors: {p.errs[:2]}")
        c.close()

    c, p = page(b, "looks/", 390, 844, "localStorage.setItem('rumiq-lang', JSON.stringify('en'));")
    ok(p.evaluate("document.querySelector('.lf-act > .btn').innerText") == "Step into the room", "en: looks")
    p.goto(BASE + "faq/")
    p.wait_for_function("!!document.querySelector('#faqQ')")
    p.wait_for_timeout(400)
    ok(p.evaluate("document.querySelector('#faqQ').placeholder") == "Search the questions", "en: the search field")
    p.fill("#faqQ", "refund")
    ok(p.evaluate("[...document.querySelectorAll('.faq-group details')].filter((e) => e.offsetParent).length") > 0, "en: the search reads English")
    for path in ("om/", "butik/"):
        p.goto(BASE + path)
        p.wait_for_function("document.querySelector('#view').children.length > 0")
        p.wait_for_timeout(500)
        left = p.evaluate("[...document.querySelectorAll('.om p, .om h2, .om h3, .om .btn, .cat-rail a, .lkb-tx > *, .list-end p')].map((e) => e.innerText).filter((t) => /[åäö]/i.test(t))")
        ok(not left, f"en: {path} has no Swedish left: {left[:3]}")
    c.close()
    b.close()

print(f"design: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
