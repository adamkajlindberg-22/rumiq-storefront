#!/usr/bin/env python3
"""Spara rummet i Mitt rum (1 jan 2027): knappen finns där man ställer ut saker, ett sparat rum följer med av sig självt (saker och
bild), samma rum tar aldrig fler än en plats, och profilen säger sanningen om det som är sparat och det som inte är det.

Kör: python3 test/spara_rum.py"""
import functools
import http.server
import re
import socketserver
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
n = bad = 0


def ok(cond, name):
    global n, bad
    n += 1
    if not cond:
        bad += 1
        print("  FAIL", name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


socketserver.ThreadingTCPServer.allow_reuse_address = True
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
INIT = "try{sessionStorage.setItem('rumiq-splash-at',String(Date.now()));localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"
ROOMS = "RQ.hem.rooms().length"
PIC = "(() => { const r = RQ.hem.rooms()[0]; return r ? RQ.hem.picture(r) || '' : ''; })()"


def go(g, r, ms=1100):
    g.goto(BASE + r)
    g.wait_for_function("window.RQ && window.RQ_EARLY && !RQ_EARLY.on")
    g.wait_for_timeout(ms)


def furnish(g):
    go(g, "mitt-rum/")
    g.get_by_text("Prova med ett exempelrum").locator("visible=true").first.click()
    g.wait_for_timeout(1100)
    g.get_by_text("Föreslå saker").locator("visible=true").first.click()
    g.wait_for_timeout(1400)


def toast(g):
    return g.evaluate("document.getElementById('toast').innerText").replace("\n", " ")


def save(g):
    g.click("#plSave")
    g.wait_for_function("document.querySelector('#plSave').classList.contains('on')", timeout=8000)
    g.wait_for_timeout(200)


with sync_playwright() as p:
    b = p.chromium.launch()
    for phone in (True, False):
        tag = "telefon" if phone else "dator"
        ctx = b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1366, "height": 820}, has_touch=phone, is_mobile=phone, locale="sv-SE", service_workers="block", reduced_motion="reduce")
        ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
        ctx.add_init_script(INIT)
        g = ctx.new_page()
        g.set_default_timeout(9000)
        errs = []
        g.on("pageerror", lambda e: errs.append(str(e)[:160]))

        # ------------------------------------------------ a guest: saved here, and told where it is
        furnish(g)
        r = g.evaluate("(() => { const e = document.getElementById('plSave'), r = e.getBoundingClientRect(); return [e.hidden, Math.round(r.height), e.innerText.trim()]; })()")
        ok(r[0] is False and r[1] >= 44 and r[2] == "Spara rummet", f"[{tag}] Spara rummet is there as soon as something stands in the room: {r}")
        save(g)
        t = toast(g)
        ok("sparat i webbläsaren" in t and "Logga in" in t, f"[{tag}] a guest is told where the room is: {t!r}")
        ok(g.evaluate(ROOMS) == 1 and g.evaluate(PIC).startswith("data:image/jpeg"), f"[{tag}] the room is saved with its picture")
        ok(g.inner_text("#plSave").strip() == "Rummet är sparat", f"[{tag}] the button says that it is done: {g.inner_text('#plSave')!r}")

        # ------------------------------------------------ signed in: the same room, never two
        g.evaluate("RQ.shop.signIn('anna@example.se', 'Anna', 'email')")
        go(g, "mitt-hem/", 1400)
        nx = g.inner_text(".mh-next")
        ok(g.evaluate(ROOMS) == 1 and "Fortsätt där du slutade" in nx and "Spara rummet" not in nx and "Vardagsrum" in nx, f"[{tag}] the guest's room is in the profile, and is not asked to be saved again: {nx[:120]!r}")
        go(g, "mitt-rum/")
        ok(g.inner_text("#plSave").strip() == "Rummet är sparat", f"[{tag}] after a reload it still says saved")

        # ------------------------------------------------ it follows along by itself: things and picture
        was, had = g.evaluate(PIC), g.evaluate("RQ.hem.items(RQ.hem.rooms()[0]).length")
        g.evaluate("RQ.room.remove(RQ.room.scene()[0].h)")
        g.wait_for_timeout(2600)
        ok(g.evaluate("RQ.hem.items(RQ.hem.rooms()[0]).length") == had - 1, f"[{tag}] the saved room has the things that stand there now")
        now = g.evaluate(PIC)
        ok(now.startswith("data:image/jpeg") and now != was, f"[{tag}] and the picture in the profile is the room as it is now")
        # the new picture takes a moment to make: never while a dot is being dragged
        g.evaluate("document.getElementById('plStage').scrollIntoView({ block: 'center' })")
        g.wait_for_timeout(300)
        r = g.evaluate("(() => { const s = document.getElementById('plStage').getBoundingClientRect(), b = [...document.querySelectorAll('#plMarks [data-pin]')].map((e) => e.getBoundingClientRect()).find((r) => r.left > Math.max(0, s.left) + 30 && r.right < Math.min(innerWidth, s.right) - 60); return [b.left + b.width / 2, b.top + b.height / 2]; })()")
        for hold in (0, 2300):
            g.mouse.move(*r)
            g.mouse.down()
            g.mouse.move(r[0] + 14, r[1], steps=3)
            g.wait_for_timeout(hold)
            if hold:
                ok(g.evaluate(PIC) == now, f"[{tag}] nothing is redrawn in the middle of a drag")
            g.mouse.up()
            r[0] += 14
        g.wait_for_timeout(2400)
        ok(g.evaluate(PIC) != now, f"[{tag}] the picture is renewed when you have let go")
        now = g.evaluate(PIC)
        g.evaluate("RQ.room.remove(RQ.room.scene()[0].h)")
        g.wait_for_timeout(600)
        g.evaluate("location.hash = '#om'")
        g.wait_for_timeout(1500)
        ok(g.evaluate(PIC) != now and g.evaluate("RQ.hem.items(RQ.hem.rooms()[0]).length") == had - 2, f"[{tag}] also when you leave right after the change")

        # ------------------------------------------------ the other view saves into the same place
        g.evaluate("RQ.room.setWay('edit'); location.hash = '#mitt-rum'")
        g.wait_for_timeout(1300)
        g.evaluate("document.getElementById('rmSave').click()")
        g.wait_for_timeout(1300)
        ok(g.evaluate(ROOMS) == 1 and g.evaluate("RQ.shop.projects().length") == 1, f"[{tag}] saved again: still one room and one picture ({g.evaluate('RQ.shop.projects().length')})")
        g.evaluate("RQ.room.setWay('place')")

        # ------------------------------------------------ done: the profile does not ask for it again
        g.evaluate("RQ.hem.patch(RQ.hem.rooms()[0].id, { done: true })")
        go(g, "mitt-hem/", 1300)
        nx = g.inner_text(".mh-next")
        ok("Spara rummet" not in nx, f"[{tag}] a finished room is not called unsaved: {nx[:120]!r}")
        ok(not errs, f"[{tag}] no script errors: {errs[:2]}")
        ctx.close()
    b.close()
print(f"spara_rum: {n - bad}/{n} ok")
sys.exit(1 if bad else 0)
