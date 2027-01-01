#!/usr/bin/env python3
"""The review of 24 dec, second round (founder: "ga igenom hela sidan och appen igen och forbattra allt").
1 Back closes the chat and the page stays; a link in the chat leads on and Back returns to the page;
2 the chat button steps away with the menu while you scroll down on a phone;
3 the logo keeps its shape, and Svep and the buy bar stay usable, with large text, on a narrow screen and on a phone on its side;
4 the start page shows Skapa fritt, and a wish pressed there is written in the field;
5 a customer who comes back is greeted by name and goes on where they stopped;
6 interior advice in English: fetched when somebody writes in English, right answer, English follow-up questions.
Run after `python3 tools/build.py`:  python3 test/aterkomst.py"""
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
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
BTN = "(() => { const b = document.getElementById('askBtn'); if (!b) return null; const r = b.getBoundingClientRect(); return { on: !b.hidden && getComputedStyle(b).display !== 'none', top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()"
LAST = "(() => { const m = [...document.querySelectorAll('#ask .msg.ai')]; return m.length ? m[m.length - 1].innerText : ''; })()"
LASTHTML = "(() => { const m = [...document.querySelectorAll('#ask .msg.ai')]; return m.length ? m[m.length - 1].innerHTML : ''; })()"


def ctx_for(b, w, h, mobile, init=""):
    kw = dict(viewport={"width": w, "height": h})
    if mobile:
        kw.update(device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
    ctx = b.new_context(**kw)
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    ctx.add_init_script("try { localStorage.setItem('rumiq-consent', JSON.stringify({ stats: false, at: '2026-12-18' })); if (!sessionStorage.getItem('t-init')) { sessionStorage.clear(); sessionStorage.setItem('t-init', '1'); } } catch (e) {}" + init)
    return ctx


def new_page(ctx):
    pg = ctx.new_page()
    pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    return pg


def go(pg, path, wait=900):
    pg.goto(BASE + path)
    pg.wait_for_timeout(wait)


def ask(pg, q):
    pg.fill("#askIn", q)
    pg.press("#askIn", "Enter")
    pg.wait_for_function("() => !document.querySelector('#ask .typing')", timeout=15000)
    pg.wait_for_timeout(250)
    return pg.evaluate(LAST)


def text_size(ctx, pg, px):
    ctx.new_cdp_session(pg).send("Page.setFontSizes", {"fontSizes": {"standard": px, "fixed": px}})


LOGO = "(() => { const i = [...document.querySelectorAll('.nav .nav-logo img')].find((x) => x.offsetWidth), r = i.getBoundingClientRect(); return r.width / r.height; })()"
OVER = "document.documentElement.scrollWidth - innerWidth"

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------------------------------------------------------------- 1, 2: the chat on a phone
    ctx = ctx_for(b, 390, 844, True); pg = new_page(ctx); go(pg, "butik/")
    pg.click("#askBtn"); pg.wait_for_function("() => RQ.ask.isOpen()"); pg.wait_for_timeout(600)
    pg.go_back(); pg.wait_for_timeout(600)
    ok(not pg.evaluate("RQ.ask.isOpen()") and pg.evaluate("RQ.currentRoute()") == "butik", "[chatt] Back closes the chat and the shop stays")
    pg.evaluate("RQ.ask.open('Vad kostar frakten?')"); pg.wait_for_selector("#ask .msg-help", timeout=9000); pg.wait_for_timeout(400)
    pg.click("#ask .msg-help"); pg.wait_for_function("() => RQ.currentRoute() === 'frakt'", timeout=6000)
    ok(not pg.evaluate("RQ.ask.isOpen()"), "[chatt] a link in the answer closes the chat and opens the page")
    pg.go_back(); pg.wait_for_timeout(800)
    ok(pg.evaluate("RQ.currentRoute()") == "butik", "[chatt] Back from there is the page you came from, once")
    pg.evaluate("scrollTo(0, 0)"); pg.wait_for_timeout(500)
    for y in range(100, 1300, 120):
        pg.evaluate("(y) => scrollTo({ top: y, behavior: 'instant' })", y); pg.wait_for_timeout(40)
    pg.wait_for_timeout(700)
    vis = "(() => { const s = getComputedStyle(document.getElementById('askBtn')); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.5; })()"
    ok(not pg.evaluate(vis), "[chatt] the button steps away while you scroll down")
    for y in range(1240, 1000, -60):
        pg.evaluate("(y) => scrollTo({ top: y, behavior: 'instant' })", y); pg.wait_for_timeout(40)
    pg.wait_for_timeout(700)
    ok(pg.evaluate(vis), "[chatt] it is back as soon as you scroll up")

    # ---------------------------------------------------------------- 4: Skapa fritt on the start page
    go(pg, "", 1200)
    ok(pg.evaluate("!!document.querySelector('#skapa-hem .btn[href]')"), "[start] Skapa fritt has a part of its own")
    ok(pg.evaluate("document.querySelector('#skapa-hem').offsetHeight") < 720, "[start] it is compact on a phone")
    wish = pg.evaluate("document.querySelector('#skapa-hem .skh-w a').textContent")
    pg.evaluate("document.querySelector('#skapa-hem .skh-w a').click()"); pg.wait_for_selector("#skText", timeout=9000); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.querySelector('#skText').value") == wish, f"[start] the idea pressed is written in Skapa fritt: {wish}")

    # ---------------------------------------------------------------- 5: back again
    go(pg, "", 900)
    ok("Se ditt hem innan du köper" in pg.evaluate("document.querySelector('.hero .sub').innerText"), "[start] a new guest reads the promise")
    pg.evaluate("RQ.shop.signIn('kund@example.se', 'Anna Berg', 'email'); RQ.PRODUCTS.slice(0, 2).forEach((q) => RQ.shop.toggleWish(q.handle))"); go(pg, "", 1200)
    t = pg.evaluate("document.querySelector('.hero .band').innerText")
    ok("Välkommen tillbaka, Anna." in t and "Fortsätt där du slutade" in t and "Ditt hem." in t, f"[start] a customer who comes back is greeted and goes on: {t[:120]!r}")
    # a room that was set up before signing in is the next step in the profile, not "Hitta din stil" (1 jan 2027)
    go(pg, "mitt-rum/", 900)
    pg.get_by_text("Prova med ett exempelrum").locator("visible=true").first.click(); pg.wait_for_timeout(1200)
    pg.get_by_text("Föreslå saker").locator("visible=true").first.click(); pg.wait_for_timeout(1500)
    put = pg.evaluate("RQ.room.scene().length")
    go(pg, "mitt-hem/", 1500)
    nx = pg.inner_text(".mh-next")
    ok("Fortsätt där du slutade" in nx and "Vardagsrum" in nx and f"{put} saker på plats" in nx and "Hitta din stil" not in nx, f"[profil] the started room is the next step: {nx[:160]!r}")
    pg.click(".mh-next a.btn"); pg.wait_for_timeout(1300)
    ok(pg.evaluate("RQ.currentRoute()") == "mitt-rum" and pg.evaluate("document.querySelectorAll('.pl-li').length") == put, f"[profil] and it opens with everything in place ({put})")
    pg.evaluate("localStorage.setItem('rumiq-lang', JSON.stringify('en'))"); go(pg, "mitt-hem/", 1500)
    nx = pg.inner_text(".mh-next")
    ok(f"{put} things in place" in nx and "Save the room" in nx and "Spara" not in nx, f"[profil] in English too: {nx[:160]!r}")
    pg.evaluate("localStorage.setItem('rumiq-lang', JSON.stringify('sv'))")
    pg.evaluate("RQ.shop.signIn('kund@example.se', '<img src=x onerror=window.__x=1> B', 'email')"); go(pg, "", 1000)
    ok(not pg.evaluate("window.__x") and not pg.evaluate("document.querySelector('.hero .sub img')"), "[start] a name is only ever text")
    ok(not pg.errs, f"[telefon] no script errors: {pg.errs[:2]}")
    ctx.close()

    # ---------------------------------------------------------------- 3: large text, narrow, on its side
    for name, w, h, px in (("stor text", 390, 844, 24), ("smal", 280, 653, 16), ("se", 320, 568, 16), ("liggande", 844, 390, 16)):
        ctx = ctx_for(b, w, h, True); pg = new_page(ctx); text_size(ctx, pg, px)
        for r in ("svep/", "skapa/", "produkt-lysa-keramiklampa/"):
            go(pg, r, 800)
            ok(abs(pg.evaluate(LOGO) - 195 / 84) < 0.06, f"[{name}] {r} the logo keeps its shape: {pg.evaluate(LOGO):.2f}")
            ok(pg.evaluate(OVER) <= 1, f"[{name}] {r} nothing sticks out sideways: {pg.evaluate(OVER)}")
            if r == "svep/":
                d = pg.evaluate("(() => { const r = document.querySelector('.sv-deck').getBoundingClientRect(); return [r.width, r.bottom, r.height]; })()")
                ok(d[0] >= 145, f"[{name}] the Svep card is large enough: {d}")
                if name == "liggande":
                    ok(d[1] <= h + 1, f"[{name}] the whole Svep card is on the screen: {d}")
            if r == "skapa/" and name == "liggande":
                ok(pg.evaluate("getComputedStyle(document.querySelector('.sk-comp')).position") == "static", "[liggande] the writing box does not cover the screen")
        ctx.close()

    # ---------------------------------------------------------------- 6: English advice
    ctx = ctx_for(b, 1280, 800, False); pg = new_page(ctx); go(pg, "butik/", 900)
    ok(not pg.evaluate("!!RQ.KB_EN"), "[en] the English advice is not fetched until it is needed")
    pg.evaluate("RQ.ask.open()"); pg.wait_for_selector("#askIn", timeout=9000); pg.wait_for_timeout(400)
    for q, need in (("How high should I hang curtains?", "above the window"), ("How do I get red wine out of a rug?", "dab"), ("What light temperature is best for a bedroom?", "2700"), ("How do I remove limescale in the shower?", "citric acid")):
        t = ask(pg, q)
        ok(need in t.lower() and not re.search("[åäöÅÄÖ]", t.split("\n")[0]), f"[en] {q} -> {t[:140]!r}")
    ok("kan jag inte svara på än" in pg.evaluate("RQ.stylistAnswer('What is the capital of France?').text[0]"), "[en] what we do not know gets an honest not yet")
    r = pg.evaluate("Object.entries(RQ.KB_EN).filter(([id, e]) => { const a = RQ.stylistAnswer(e.q); return a.kb !== id; }).map(([id]) => id)")
    ok(len(r) <= 4, f"[en] the typical questions find their own advice: {r}")
    ok(pg.evaluate("Object.keys(RQ.KB_EN).length === RQ.KB_INREDNING.length && RQ.KB_INREDNING.every((e) => RQ.KB_EN[e.id] && RQ.KB_EN[e.id].a.length === e.a.length)"), "[en] every piece of advice has its English")
    ok(pg.evaluate("RQ.stylistAnswer('Hur högt ska gardinerna hänga?').text[0]").find("the ") < 0, "[en] a Swedish question still gets Swedish")
    ok(not pg.errs, f"[en] no script errors: {pg.errs[:2]}")
    ctx.close(); b.close()

print(f"{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
