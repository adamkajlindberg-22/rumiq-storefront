#!/usr/bin/env python3
"""Slutgranskningen 21 december: looksidan visar lookens egen bild, artiklarna leder till Mitt rum, chattknappen ligger
aldrig på köpknappen, chattens svar leder till sidor som finns, inga interna listor för kunder, stegen i brödsmulorna.
Run after `python3 tools/build.py`:
   python3 test/v16_gransk.py"""
import re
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
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
TXT = "(s => (document.querySelector(s) || {}).innerText || '')"
DAYKEY = "(k => { const d = new Date(); const n = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5) - k; return new Date(n * 864e5).toISOString().slice(0, 10); })"


def new(b, mobile, en=False):
    c = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}, **(dict(is_mobile=True, has_touch=True, user_agent=UA) if mobile else {}))
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1|localhost)"), lambda r: r.abort())  # the test never reaches the real servers
    c.add_init_script("localStorage.setItem('rumiq-consent', JSON.stringify({ need: true }));" + ("localStorage.setItem('rumiq-lang', '\"en\"');" if en else ""))
    pg = c.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    return c, pg


with sync_playwright() as p:
    b = p.chromium.launch()
    for mobile in (True, False):
        t = "[390]" if mobile else "[1440]"
        c, pg = new(b, mobile)
        go = lambda r, w=700: (pg.goto(BASE + r, wait_until="load"), pg.wait_for_timeout(w))
        # the chat never lies on the buy button of a phone, and comes when it has scrolled away
        go("produkt-lysa-keramiklampa/", 900)
        over = """(() => { const a = document.getElementById('askBtn'), k = document.getElementById('add').getBoundingClientRect(), r = a.getBoundingClientRect();
          return getComputedStyle(a).visibility !== 'hidden' && r.width > 0 && r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top; })()"""
        ok(not pg.evaluate(over), f"{t} the chat button is not on Lägg i varukorgen")
        pg.evaluate("scrollTo(0, 2200)"); pg.wait_for_timeout(700); pg.evaluate("scrollBy(0, -90)"); pg.wait_for_timeout(150); pg.evaluate("scrollBy(0, -90)"); pg.wait_for_timeout(700) # it steps away on the way down and is back on the way up (24 dec)
        ok(pg.evaluate("(() => { const a = document.getElementById('askBtn'), r = a.getBoundingClientRect(); return getComputedStyle(a).visibility === 'visible' && r.width > 0; })()"), f"{t} the chat button is there further down")
        over2 = over.replace("getElementById('add')", "querySelector('#lpBuy .btn.ghost, #lpBuy .btn:last-child')")
        for y in (0, 150, 300):
            go("produkt-lysa-keramiklampa/", 500); pg.evaluate(f"scrollTo(0, {y})"); pg.wait_for_timeout(500); ok(not pg.evaluate(over), f"{t} nor {y}px down")
            go("look-mjuk-kvall/", 500); pg.evaluate(f"scrollTo(0, {y})"); pg.wait_for_timeout(500); ok(not pg.evaluate(over2), f"{t} a look, {y}px down: not on its buttons")
        # an article leads to Mitt rum with its things
        go("artikel-varmt-vardagsrum/")
        ok("varmt och välkomnande" in pg.evaluate(TXT + "('.crumbs')"), f"{t} the article's name is the last step of the path")
        want = pg.evaluate("document.querySelector('.art-try [data-room-all]').dataset.roomAll.split(',')")
        ok(len(want) >= 2, f"{t} the article has things to try: {want}")
        pg.click(".art-try [data-room-all]"); pg.wait_for_timeout(1500)
        ok("mitt-rum" in pg.url or pg.evaluate("!!document.querySelector('.sheet, .rm-stage, .pl-stage')"), f"{t} the button opens Mitt rum: {pg.url}")
        # an old vote for something no longer on the list does not use up a vote
        go("onska/"); pg.evaluate("localStorage.setItem('rumiq-votes', JSON.stringify(['linneduk', 'skal', 'krokar']))"); pg.reload(); pg.wait_for_timeout(700)
        ok("2 av 3" in pg.evaluate(TXT + "('#voteLeft')") and pg.evaluate("document.querySelectorAll('[data-vote]').length") == 6, f"{t} Önska: {pg.evaluate(TXT + chr(40) + chr(39) + '#voteLeft' + chr(39) + chr(41))}")
        # customers do not see our own to-do list, and no label is said twice
        go("frakt/"); ok("Att bekräfta" not in pg.evaluate(TXT + "('#view')"), f"{t} Frakt: no internal list")
        go("juridik-foretag/"); tx = pg.evaluate(TXT + "('#view')")
        ok("momsnummer:" not in tx and "Momsregistreringsnummer: fylls i" in tx, f"{t} Företagsinformation says each label once")
        # the tools belong to Studio
        for r in ("svep/", "hitta-ratt/", "mitt-rum/", "studio-plus/"):
            go(r, 500); ok(pg.evaluate("[...document.querySelectorAll('.crumbs li')].map((x) => x.textContent.trim())")[1] == "Studio", f"{t} {r} stands under Studio in the path")
        # the empty cart has no empty foot, and its last button is whole
        go("butik/", 500); pg.evaluate("RQ.openCart ? RQ.openCart() : document.querySelector('[data-open-cart]').click()"); pg.wait_for_timeout(700)
        ok(pg.evaluate("getComputedStyle(document.querySelector('#cart footer')).display") == "none", f"{t} the empty cart has no empty foot")
        go("skapa-konto/", 1500); ok(pg.evaluate(TXT + "('[data-auth-email]')") == "Skapa konto med e-post", f"{t} Skapa konto: both buttons create an account")
        ok(not pg.errs, f"{t} no script errors: {pg.errs[:2]}")
        c.close()
    # every way further the chat gives leads to a page that exists, and the advice about Mitt rum is true
    c, pg = new(b, False); pg.goto(BASE + "studio-stylist/", wait_until="load"); pg.wait_for_timeout(600); pg.evaluate("RQ.loadTools()"); pg.wait_for_timeout(900)
    for r in sorted(set(pg.evaluate("RQ.KB.filter((e) => e.go).map((e) => e.go[0])"))):
        c2, p2 = new(b, False); p2.goto(BASE, wait_until="load"); p2.evaluate(f"location.hash = '#{r}'"); p2.wait_for_timeout(450)
        h = p2.evaluate(TXT + "('#view h1')"); ok(h and "finns inte" not in h, f"[chat] the answer's link #{r} opens a page: {h[:40]}"); c2.close()
    for q, kb in (("Vilken matta passar i ett litet vardagsrum?", "matta-vardagsrum"), ("Vilken stil har jag?", "svep"), ("Var är mitt paket?", "spara-paket"), ("Är ni öppna på helgen?", "oppettider"), ("Vad är skillnaden på lin och bomull?", "linne-eller-bomull"),
                  ("Hur många ljuspunkter behöver ett vardagsrum?", "ljuspunkter-antal"), ("Vilken temperatur på glödlampan i sovrummet?", "fargtemperatur-sovrum"), ("Är doftljusen säkra för katter?", "ljus-husdjur"), ("Vilka växter passar i badrummet?", "vaxter-badrum"), ("Hur dukar jag för sex personer?", "duka-antal"), ("Hur får jag bort fläckar på linne?", "linne-flack")):
        got = pg.evaluate("(q) => RQ.stylistAnswer(q).kb || ''", q); ok(got == kb, f"[chat] {q} -> {kb}: {got!r}")
    mr = pg.evaluate("RQ.kbAnswer('Hur fungerar Mitt rum?').text.join(' ')"); ok("du behöver inget konto" in mr and "Konto behövs först när du vill skapa en AI-bild" in mr, "[chat] Mitt rum: your own photo is free without an account, only the AI picture needs one")
    c.close()
    # English
    c, pg = new(b, False, en=True)
    for r, w in (("looks/", "Three to five things"), ("app/", "Open the menu with three dots"), ("artikel-varmt-vardagsrum/", "See the things in your home"), ("juridik-foretag/", "to be filled in")):
        pg.goto(BASE + r, wait_until="load"); pg.wait_for_timeout(900); ok(w in pg.evaluate(TXT + "('#view')"), f"[en] {r} says {w!r}")
    c.close(); b.close()

print(f"{n - len(fails)}/{n} ok" + (f", {len(fails)} FAIL" if fails else ""))
sys.exit(1 if fails else 0)
