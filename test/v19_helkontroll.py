#!/usr/bin/env python3
"""Helkontroll 22 december: delivery dates skip Swedish holidays, the chat answers with dates, the stylist's sign-in page
has a way to ask without an account, cut-out pictures are whole, and the house icon beside "Ryms den hos dig?" is a line drawing."""
import http.server, re, socketserver, threading
from pathlib import Path
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT.parent), **k)
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), H); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/{ROOT.name}/"
n, fails = 0, []
def ok(c, t):
    global n; n += 1
    if not c: fails.append(t); print("  FAIL", t)

# a round thing must not be cut off by the picture's edge
for h in ("sten-mattallrik", "sten-djup-tallrik", "sten-assiett", "sten-skal", "sten-serveringsskal", "sten-serveringsfat"):
    im = Image.open(ROOT / f"assets/img/cut/{h}.webp").convert("RGBA"); a = np.asarray(im)[..., 3] > 200; w = im.width
    x = max(int(np.where(r)[0].max()) for r in a if r.any()); rows = int(a[:, x - 1].sum())
    ok(rows < 0.16 * im.height, f"{h}: the right edge is round, not cut ({rows} of {im.height} rows)")

with sync_playwright() as pw:
    b = pw.chromium.launch()
    for w, h, mob, lang in ((390, 844, True, "sv"), (1440, 900, False, "sv"), (1440, 900, False, "en")):
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob, locale="sv-SE", reduced_motion="reduce"); c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
        c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));localStorage.setItem('rumiq-lang',JSON.stringify('%s'))}catch(e){}" % lang)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); tag = f"[{w} {lang}]"; pg.set_default_timeout(8000)
        pg.goto(BASE + "produkt-strand-jutematta/"); pg.wait_for_selector(".lk")
        if lang == "sv":
            R = lambda y, m, d, hr=10: pg.evaluate(f"RQ.delivery.range({{minDays:2,maxDays:5,cutoffHour:14}}, new Date({y},{m - 1},{d},{hr}))")
            ok(re.search(r"28 dec.* 4 jan", R(2026, 12, 22)), f"{tag} 22 December: Christmas, New Year's Eve and New Year's Day are not counted: {R(2026, 12, 22)}")
            ok(re.search(r"29 dec.* 5 jan", R(2026, 12, 22, 15)), f"{tag} 22 December after the cut-off: {R(2026, 12, 22, 15)}")
            ok(re.search(r"30 mars.* 2 apr", R(2027, 3, 24)) , f"{tag} the week before Easter 2027 (Good Friday 26 March, Easter Monday 29 March): {R(2027, 3, 24)}")
            ok(re.search(r"28 juni.* 1 juli", R(2027, 6, 23)), f"{tag} Midsummer Eve 25 June 2027: {R(2027, 6, 23)}")
            ok(re.search(r"16 sep.* 21 sep", R(2027, 9, 14)), f"{tag} an ordinary week is as before: {R(2027, 9, 14)}")
            closed = pg.evaluate("[[2027,0,1],[2027,0,6],[2027,2,26],[2027,2,29],[2027,4,6],[2028,3,14],[2028,4,25],[2026,11,24],[2026,11,31]].map((d) => RQ.delivery.closed(new Date(d[0],d[1],d[2],12)))"); ok(all(closed), f"{tag} the holidays are known: {closed}")
            ok(not pg.evaluate("[[2027,2,25],[2027,4,7],[2026,11,23],[2027,5,7]].some((d) => RQ.delivery.closed(new Date(d[0],d[1],d[2],12)))"), f"{tag} working days are not taken for holidays")
        ic = pg.evaluate("(() => { const s = document.querySelector('.hf-ic svg'); if (!s) return null; const c = getComputedStyle(s.querySelector('path')); return [c.fill, c.stroke]; })()")
        ok(ic and ic[0] == "none" and ic[1] != "none", f"{tag} the house beside Ryms den hos dig is a line drawing: {ic}")
        pg.goto(BASE + "studio-stylist/"); pg.wait_for_selector(".lg-ask"); pg.locator("[data-ask-open]").first.click(); pg.wait_for_selector("#askIn")
        ok(pg.evaluate("RQ.ask.isOpen()"), f"{tag} the stylist's page opens the chat without an account")
        pg.fill("#askIn", "Hur lång tid tar leveransen?" if lang == "sv" else "What is the delivery time?"); pg.keyboard.press("Enter"); want = "Beställer du i dag är målet att paketet är framme" if lang == "sv" else "Order today and the goal is that the parcel arrives"
        try: pg.wait_for_function("(t) => document.querySelector('#ask').innerText.includes(t)", arg=want); hit = True
        except Exception: hit = False
        ok(hit, f"{tag} the chat gives the dates: {pg.inner_text('#ask')[-400:] if not hit else ''}")
        ok(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{tag} nothing is wider than the screen")
        ok(not errs, f"{tag} no script errors {errs[:2]}"); c.close()
    # the sign-in service does not answer: the page says so, the chat is still one press away, and it stays open when the page is drawn again
    c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, reduced_motion="reduce"); c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
    c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"); pg = c.new_page(); pg.set_default_timeout(8000)
    pg.goto(BASE + "studio-stylist/"); pg.wait_for_selector("[data-ask-open]"); pg.wait_for_function("RQ.auth.mode !== 'pending'"); pg.locator("[data-ask-open]").first.click(); pg.wait_for_selector("#askIn"); pg.fill("#askIn", "Vilken lampa")
    pg.evaluate("(() => { RQ.auth.mode = 'down'; RQ.router(); })()"); pg.wait_for_selector(".auth-down"); pg.wait_for_timeout(300)
    ok(pg.evaluate("RQ.ask.isOpen() && document.querySelector('#askIn').value === 'Vilken lampa'"), "[down] the page drawn again leaves the open chat and what was written")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400); r = pg.evaluate("[...document.querySelectorAll('[data-ask-open]')].map((e) => !!e.offsetParent)"); ok(r == [True], f"[down] Fråga utan konto is there, once: {r}")
    pg.locator("[data-ask-open]").first.click(); pg.wait_for_selector("#askIn"); ok(pg.evaluate("RQ.ask.isOpen()"), "[down] and it opens the chat")
    pg.evaluate("location.hash = '#butik'") if not pg.evaluate("!!RQ.go") else pg.evaluate("RQ.go('butik')"); pg.wait_for_timeout(1200); ok(not pg.evaluate("RQ.ask.isOpen()"), "[down] moving on closes the chat"); c.close()
    # the smallest phone: the filter icon keeps its size, and "kr" stays with its price in the empty cart
    c = b.new_context(viewport={"width": 320, "height": 568}, is_mobile=True, has_touch=True, reduced_motion="reduce"); c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
    c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"); pg = c.new_page(); pg.goto(BASE + "butik/"); pg.wait_for_selector(".tb-filter")
    r = pg.evaluate("[document.querySelector('.tb-filter svg').getBoundingClientRect().width, document.querySelector('.tb-filter').scrollWidth - document.querySelector('.tb-filter').clientWidth, document.documentElement.scrollWidth - innerWidth]"); ok(r[0] > 15 and r[1] <= 1 and r[2] <= 0, f"[320] the filter icon keeps its size: {r}")
    pg.goto(BASE + "kassa/"); pg.wait_for_selector(".ec-look small"); r = pg.evaluate("[...document.querySelectorAll('.ec-look')].map((e) => { const s = e.querySelector('small').getBoundingClientRect(), b = e.getBoundingClientRect(); return [Math.round(s.height), Math.round(b.right - s.right)]; })"); ok(all(x[0] < 26 and x[1] >= 4 for x in r), f"[320] the look's price is on one row inside its box: {r}"); c.close()
    b.close()
print(f"{n - len(fails)} of {n} checks passed"); raise SystemExit(1 if fails else 0)
