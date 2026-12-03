#!/usr/bin/env python3
"""The film at the top of the home page, founder 3 dec: a room that is furnished as you scroll. Six rests (the empty
room, the curtains, the rug, the lamp and the vase, the textiles, the prints at dusk), a sharp still at each rest and a
card that names what came into the room (real products, linked). A desktop scrubs the film; a phone plays forward to the
next rest and jumps back. Reduced motion gets the finished room as a still. Run after `python3 tools/build.py`:
   python3 test/v15_13_toppfilm.py"""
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


def new(b, mobile, motion="no-preference"):
    kw = dict(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}, reduced_motion=motion)
    if mobile:
        kw.update(is_mobile=True, has_touch=True, user_agent=UA, device_scale_factor=3)
    ctx = b.new_context(**kw)
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    ctx.add_init_script("localStorage.setItem('rumiq-consent', JSON.stringify({ stats: true, at: '2026-12-03' }));")
    pg = ctx.new_page()
    errs, reqs = [], []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("request", lambda r: reqs.append(r.url.split("/")[-1].split("?")[0]))
    return ctx, pg, errs, reqs


def at(pg, p, ms):
    pg.evaluate(f"scrollTo(0, {p} * (document.getElementById('hero').offsetHeight - innerHeight))")
    pg.wait_for_timeout(ms)


STATE = """(() => { const v = document.getElementById('heroVideo'), add = document.getElementById('heroAdd'), r = [...document.querySelectorAll('.stage .rest.on')];
  return { t: v.currentTime, ready: v.classList.contains('ready'), paused: v.paused, src: v.src, add: add.classList.contains('on') ? [...add.querySelectorAll('a')].map((a) => a.getAttribute('href').split('#').pop().split('/')[0]) : [],
    rest: r.length ? r[0].getAttribute('src') : '', band: getComputedStyle(document.querySelector('.stage .bands')).opacity, first: getComputedStyle(document.querySelector('.stage .first')).opacity,
    filmm: document.documentElement.classList.contains('filmm'), stat: document.documentElement.classList.contains('static') }; })()"""

with sync_playwright() as p:
    b = p.chromium.launch()

    # ------------------------------------------------------------ desktop: the film follows the scroll
    ctx, pg, errs, reqs = new(b, False)
    pg.goto(BASE, wait_until="load"); pg.wait_for_timeout(4500)
    s = pg.evaluate(STATE)
    ok(not s["stat"] and not s["filmm"] and s["ready"] and s["src"].startswith("blob:"), f"[desk] the film is fetched once and ready: {s}")
    ok("film.mp4" in reqs and "film-m.mp4" not in reqs and not any(x.startswith("hero") and x.endswith(".mp4") for x in reqs), f"[desk] the desktop cut only: {[x for x in reqs if x.endswith('.mp4')]}")
    ok(s["add"] == [] and float(s["first"]) > 0.9, f"[desk] the empty room first, no card: {s}")
    at(pg, 0.37, 2600)
    s = pg.evaluate(STATE)
    ok(abs(s["t"] - 5.2) < 0.08, f"[desk] at the second rest the film shows the room with the rug: {s['t']}")
    ok(s["add"] == ["produkt-strand-jutematta"], f"[desk] the card names the rug and links to it: {s['add']}")
    ok(re.search(r"film/r3-(1920|2880)\.webp$", s["rest"] or ""), f"[desk] a sharp still lies over the film at the rest: {s['rest']}")
    ok(float(s["band"]) > 0.99, "[desk] the headline stays beside the room")
    at(pg, 0.30, 120)
    ok(pg.evaluate("document.querySelectorAll('.stage .rest.on').length") == 0, "[desk] the still goes as soon as the film moves")
    pg.wait_for_timeout(1500)
    at(pg, 1, 3200)
    s = pg.evaluate(STATE)
    ok(s["t"] > 12.8 and s["add"] == ["produkt-affisch-linje-ekram", "produkt-affisch-horisont-ekram"], f"[desk] the last rest: dusk and the two prints: {s['t']} {s['add']}")
    names = pg.evaluate("[...document.querySelectorAll('#heroAdd a')].map((a) => a.textContent)")
    ok(names and all("Affisch" in x for x in names), f"[desk] the card shows the product names: {names}")
    hero = pg.evaluate("document.getElementById('hero').offsetHeight / innerHeight")
    ok(2.9 < hero < 3.1, f"[desk] two screens of scroll furnish the room: {hero}")
    pg.click("#heroAdd a >> nth=0"); pg.wait_for_timeout(1200)
    ok("produkt-affisch-linje-ekram" in pg.url or pg.evaluate("location.hash") == "produkt-affisch-linje-ekram", f"[desk] the card leads to the product: {pg.url}")
    ok(not errs, f"[desk] no script error: {errs[:2]}")
    ctx.close()

    # ------------------------------------------------------------ phone: plays to the next rest, jumps back
    ctx, pg, errs, reqs = new(b, True)
    pg.goto(BASE, wait_until="load"); pg.wait_for_timeout(4500)
    s = pg.evaluate(STATE)
    ok(s["filmm"] and not s["stat"] and s["ready"], f"[phone] a phone gets the standing cut of the film: {s}")
    ok("film-m.mp4" in reqs and "film.mp4" not in reqs and "hero-start-1600.webp" not in reqs, f"[phone] its own film and first picture only: {[x for x in reqs if re.search(r'mp4|hero', x)]}")
    ok(float(s["band"]) > 0.99, "[phone] the headline and the buttons on the first screen")
    at(pg, 0.2, 500)
    s = pg.evaluate(STATE)
    ok(0 < s["t"] < 2.6 and not s["paused"], f"[phone] a little scroll plays the step forward: {s['t']} paused={s['paused']}")
    ok(float(s["band"]) < 0.05, f"[phone] the words make way for the room: {s['band']}")
    pg.wait_for_timeout(2600)
    s = pg.evaluate(STATE)
    ok(abs(s["t"] - 2.6) < 0.06 and s["paused"] and s["add"] == ["produkt-dagsljus-linnegardin-2-pack"], f"[phone] it rests at the curtains, with their card: {s}")
    ok(re.search(r"film/m2-1080\.webp$", s["rest"] or ""), f"[phone] the sharp standing still at the rest: {s['rest']}")
    at(pg, 0.71, 4500)
    s = pg.evaluate(STATE)
    ok(abs(s["t"] - 10.4) < 0.06 and len(s["add"]) == 3, f"[phone] a long scroll plays on (faster) to the textiles: {s['t']} {s['add']}")
    at(pg, 0, 1200)
    s = pg.evaluate(STATE)
    ok(s["t"] < 0.05 and float(s["band"]) > 0.99 and s["add"] == [], f"[phone] back at the top: the empty room and the headline: {s}")
    ok(not errs, f"[phone] no script error: {errs[:2]}")
    ctx.close()

    # ------------------------------------------------------------ reduced motion: the finished room as a still
    for mob in (False, True):
        t = "[calm phone]" if mob else "[calm desk]"
        ctx, pg, errs, reqs = new(b, mob, "reduce")
        pg.goto(BASE, wait_until="load"); pg.wait_for_timeout(2500)
        s = pg.evaluate(STATE)
        ok(s["stat"] and not s["ready"] and not any(x.endswith(".mp4") for x in reqs), f"{t} no film: {s}")
        shown = pg.evaluate("[...document.querySelectorAll('.stage img.still')].filter((i) => getComputedStyle(i).display !== 'none' && i.offsetWidth && (i.currentSrc || i.src)).map((i) => (i.currentSrc || i.src).split('/').pop())")
        want = "m6-" if mob else "r6-"
        ok(any(x.startswith(want) for x in shown), f"{t} the finished room is the picture: {shown}")
        ok(not errs, f"{t} no script error: {errs[:2]}")
        ctx.close()

    b.close()

print(f"{n - len(fails)}/{n} checks passed")
sys.exit(1 if fails else 0)
