#!/usr/bin/env python3
"""A real range is hundreds of things (1 jan 2027). With 594 products:
1 every list in the shop, the rooms and the collections shows a first portion, says how many there are, and gives more on a tap;
2 Back from a product shows as many as before, at the same place; a filter, a new sorting and a new visit start from the top;
3 the search box, Hitta rätt and the sentence search show the best first, with a way to the rest;
4 the pickers (Skapa fritt, the moodboard, Tavelväggen) never hide things without saying so;
5 keyboard and English.
Run after `python3 tools/build.py --fast`:  python3 test/manga.py"""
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
MANY = """()=>{const b=RQ.PRODUCTS.slice();for(let k=1;k<18;k++)b.forEach((p)=>RQ.PRODUCTS.push({...p,handle:p.handle+'-k'+k,name:p.name+' '+k,price:p.price+k}));return RQ.PRODUCTS.length}"""
START = "try{sessionStorage.setItem('rumiq-splash-at',String(Date.now()));localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));%s}catch(e){}"
CARDS = "document.querySelectorAll('#view .card').length"

with sync_playwright() as pw:
    b = pw.chromium.launch()

    def new(w, h, m, lang=""):
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=m, has_touch=m, locale="sv-SE", service_workers="block")
        c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
        c.add_init_script(START % ("localStorage.setItem('rumiq-lang',JSON.stringify('en'));" if lang else ""))
        g = c.new_page()
        g.set_default_timeout(6000)
        g.errs = []
        g.on("pageerror", lambda e: g.errs.append(str(e)[:160]))
        g.goto(BASE + "om/")
        g.wait_for_timeout(1500)
        g.total = g.evaluate(MANY)
        return g

    def to(g, route, ms=700):
        g.evaluate("r=>{location.hash='#'+r}", route)
        g.wait_for_timeout(ms)

    def say(g):
        return g.evaluate("(document.querySelector('.more p')||{innerText:''}).innerText")

    def part(name, f):
        try:
            f()
        except Exception as e:  # a thing that is not there is a red line, not a stop
            ok(False, f"{name}: {str(e).splitlines()[0][:150]}")

    # 1 and 2 ------------------------------------------------ the shop
    for t, (w, h, m) in {"phone": (390, 844, True), "computer": (1366, 820, False)}.items():
        g = new(w, h, m)

        def lists():
            for r in ("butik", "nyheter", "for-dig", "favoriter", "kategori-kok-matplats", "rum-kok", "rum-vardagsrum", "kollektion-vardagens-favoriter"):
                to(g, r)
                ok(g.evaluate(CARDS) <= 44, f"[{t}] {r}: a first portion, not everything ({g.evaluate(CARDS)} cards)")
                ok(re.search(r"^Du har sett 36 av \d+ produkter\.$", say(g)), f"[{t}] {r}: says how many there are: {say(g)!r}")
                ok(g.evaluate("document.documentElement.scrollHeight/innerHeight") < 16, f"[{t}] {r}: the foot of the page is within reach")
        part(f"[{t}] lists", lists)

        def more():
            to(g, "butik")
            ok(g.inner_text("#count") == f"{g.total} produkter", f"[{t}] the count is the whole list")
            for want in (72, 108):
                g.click("[data-more]")
                g.wait_for_timeout(250)
                ok(g.evaluate(CARDS) == want and f"sett {want} av" in say(g), f"[{t}] one tap: {want} cards")
            ok(g.evaluate("new Set([...document.querySelectorAll('#view .card .ct a')].map(a=>a.getAttribute('href'))).size") == 108, f"[{t}] no product twice")
            g.evaluate("document.querySelectorAll('#view .card')[90].scrollIntoView({block:'center'})")
            g.wait_for_timeout(300)
            y = g.evaluate("scrollY")
            g.evaluate("document.querySelectorAll('#view .card .ct a')[90].click()")
            g.wait_for_timeout(800)
            ok(g.evaluate("!!document.querySelector('.pdp, .p-info, #addBtn, [data-pdp]') || /RumIQ$/.test(document.title)") and not g.url.endswith("butik/"), f"[{t}] the product opens")
            g.go_back()
            g.wait_for_timeout(1500)
            ok(g.evaluate(CARDS) == 108, f"[{t}] Back: as many as before ({g.evaluate(CARDS)})")
            ok(abs(g.evaluate("scrollY") - y) < 30, f"[{t}] Back: the same place ({y} -> {g.evaluate('scrollY')})")
            to(g, "looks")
            to(g, "butik")
            ok(g.evaluate(CARDS) == 36, f"[{t}] a new visit to the shop starts from the top")
            g.click("[data-more]")
            g.wait_for_timeout(200)
            g.select_option("#sort", "asc")
            g.wait_for_timeout(300)
            ok(g.evaluate(CARDS) == 36, f"[{t}] a new sorting starts from the top")
            p = g.evaluate("[...document.querySelectorAll('#view .card .ct a')].map(a=>RQ.byHandle(decodeURIComponent(a.getAttribute('href')).replace(/.*produkt-?\\/?/,'').replace(/\\/.*$/,'').split('?')[0])).filter(Boolean).map(p=>p.price)")
            ok(p == sorted(p), f"[{t}] the cheapest are in the first portion")
        part(f"[{t}] more", more)

        def end():
            to(g, "kategori-tavlor-vaggar")
            ok(g.evaluate(CARDS) == 36 and g.locator("[data-more]").count() == 0 or "sett 36 av" in say(g), f"[{t}] a list of exactly one portion has no button for nothing")
            to(g, "rum-badrum")
            k = 0
            while g.locator("[data-more]").count() and k < 30:
                g.click("[data-more]")
                g.wait_for_timeout(150)
                k += 1
            a = int(re.search(r"\d+", g.inner_text("#count")).group())
            ok(g.evaluate("document.querySelectorAll('#results .card').length") == a and f"sett alla {a} produkter" in g.inner_text(".list-end"), f"[{t}] at the end: all {a} seen, and where to go next")
        part(f"[{t}] end", end)

        # 3 ------------------------------------------------ search and Hitta rätt
        def search():
            g.evaluate("RQ.openSearch()")
            g.fill("#searchInput", "lampa")
            g.wait_for_timeout(900)
            c = "document.querySelectorAll('#search .card').length"
            a = g.evaluate(c)
            ok(0 < a <= 31, f"[{t}] the search box: a first portion ({a})")
            g.click("#search [data-more]")
            g.wait_for_timeout(300)
            ok(g.evaluate(c) > a, f"[{t}] the search box: more on a tap")
            g.keyboard.press("Escape")
            g.wait_for_timeout(300)
        part(f"[{t}] search", search)

        def right():
            to(g, "hitta-ratt")
            g.evaluate("(()=>{for(const [q,v] of [['#gQ1','sovrum'],['#gQ2','ljus']]){const e=document.querySelector(`${q} [data-v='${v}']`);if(e.getAttribute('aria-pressed')!=='true')e.click()}})()")
            g.wait_for_timeout(600)
            a = g.evaluate(CARDS)
            ok(0 < a <= 16, f"[{t}] Hitta rätt: the best first ({a} cards)")
            x = int(re.search(r"\d+", g.inner_text("#gAll")).group())
            g.click("#gAll")
            g.wait_for_timeout(500)
            ok(g.evaluate(CARDS) >= 36 and f"av {x} produkter" in say(g), f"[{t}] Hitta rätt: the rest, in portions ({x})")
            to(g, "hitta-ratt-ord")
            g.fill("#ssIn", "lampa")
            g.press("#ssIn", "Enter")
            g.wait_for_timeout(600)
            a = g.evaluate(CARDS)
            ok(0 < a <= 16, f"[{t}] with your own words: the best first ({a} cards)")
            g.click("#ssAll")
            g.wait_for_timeout(500)
            ok(g.evaluate(CARDS) >= 36 and "av " in say(g), f"[{t}] with your own words: the rest, in portions")
        part(f"[{t}] Hitta rätt", right)

        # 4 ------------------------------------------------ the pickers
        def create():
            to(g, "skapa", 1000)
            g.click("[data-sk-place=rum]")
            g.wait_for_timeout(400)
            g.click("[aria-label='Välj från butiken']")
            g.wait_for_timeout(700)
            q = "document.querySelectorAll('.sk-grid2 [data-h]').length"
            ok(g.evaluate(q) == 36, f"[{t}] Skapa fritt: a first portion ({g.evaluate(q)})")
            ok(g.inner_text("[data-sk-more]") == f"Visa fler ({g.total - 36} till)", f"[{t}] Skapa fritt: says how many more")
            g.click("[data-sk-more]")
            g.wait_for_timeout(300)
            ok(g.evaluate(q) == 72, f"[{t}] Skapa fritt: more on a tap")
            h = g.evaluate("document.querySelectorAll('.sk-grid2 [data-h]')[60].dataset.h")
            g.evaluate("document.querySelectorAll('.sk-grid2 [data-h]')[60].click()")
            g.wait_for_timeout(200)
            g.fill("#skFind", "lampa")
            g.wait_for_timeout(300)
            ok(0 < g.evaluate(q) <= 36, f"[{t}] Skapa fritt: a search starts from the top")
            g.fill("#skFind", "")
            g.wait_for_timeout(300)
            ok(g.evaluate("document.querySelector('.sk-grid2 [data-h]').dataset.h") == h, f"[{t}] Skapa fritt: what you have chosen lies first")
            g.locator("[data-sk-close]").last.click()
            g.wait_for_timeout(400)
        part(f"[{t}] Skapa fritt", create)

        def board():
            to(g, "looks")
            g.evaluate("RQ.hem.openBoard(null, { items: [RQ.PRODUCTS[0].handle] })")
            g.wait_for_timeout(1200)
            if not g.locator("[data-mb-tab=all]").count():
                g.get_by_text("Lägg till", exact=True).locator("visible=true").first.click()
                g.wait_for_timeout(400)
            g.click("[data-mb-tab=all]")
            g.wait_for_timeout(400)
            q = "document.querySelectorAll('[data-mb-add]').length"
            ok(g.evaluate(q) == 24 and g.inner_text("[data-mb-more]") == f"Visa fler ({g.total - 24} till)", f"[{t}] the moodboard says there is more")
            g.click("[data-mb-more]")
            g.wait_for_timeout(300)
            ok(g.evaluate(q) == 48, f"[{t}] the moodboard: more on a tap")
            g.keyboard.press("Escape")
            g.wait_for_timeout(500)
        part(f"[{t}] moodboard", board)

        def wall():
            to(g, "tavelvaggen", 1400)
            q = "document.querySelectorAll('#tvGoods .card').length"
            ok(g.evaluate(q) == 8, f"[{t}] Tavelväggen: eight prints first ({g.evaluate(q)})")
            g.click("#tvGoods [data-more]")
            g.wait_for_timeout(300)
            ok(g.evaluate(q) >= 16, f"[{t}] Tavelväggen: the other prints can be seen")
            ok(g.evaluate("[...document.querySelectorAll('#tvGoods .tv-put')].every(b=>b.innerText.trim())"), f"[{t}] Tavelväggen: every print has its button")
            g.evaluate("document.querySelectorAll('#tvGoods .tv-put')[12].click()")
            g.wait_for_timeout(600)
            ok("Hänger på väggen" in g.evaluate("document.querySelectorAll('#tvGoods .tv-put')[12].innerText"), f"[{t}] Tavelväggen: a print from the second portion goes up on the wall")
        part(f"[{t}] Tavelväggen", wall)
        ok(not g.errs, f"[{t}] no script errors: {g.errs[:3]}")
        g.context.close()

    # 5 ------------------------------------------------ keyboard and English
    g = new(1366, 820, False, "en")

    def keys():
        to(g, "butik", 900)
        ok(say(g) == f"You have seen 36 of {g.total} products." and g.inner_text("[data-more]") == "Show more", f"[en] the row is in English: {say(g)!r}")
        g.focus("[data-more]")
        g.keyboard.press("Enter")
        g.wait_for_timeout(300)
        ok(g.evaluate("[...document.querySelectorAll('#view .card')].indexOf(document.activeElement.closest('.card'))") == 36, "[keyboard] on to the first new card")
        g.focus("[data-more]")
        g.keyboard.press("Enter")
        g.wait_for_timeout(300)
        ok(say(g) == f"You have seen 108 of {g.total} products.", f"[en] the count follows in English: {say(g)!r}")
    part("[en]", keys)
    ok(not g.errs, f"[en] no script errors: {g.errs[:3]}")
    b.close()

print(f"{n - len(fails)}/{n} passed" + ("" if not fails else "  FAILED"))
sys.exit(1 if fails else 0)
