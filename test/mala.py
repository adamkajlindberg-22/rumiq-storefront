#!/usr/bin/env python3
"""Måla väggen (grundaren 27 dec): färgen på väggen, eget foto, penseln, spara, dela och vidare till Mitt rum.
Läsningen av bilden sker i webbläsaren. Testet kontrollerar också att inget foto skickas någonstans.
Kör efter bygget:  AXE=... python3 test/mala.py"""
import http.server, io, os, re, socketserver, sys, threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
AXE = Path(os.environ.get("AXE", "/home/claude/axe/node_modules/axe-core/axe.min.js"))
fails, n = [], [0]


def ok(cond, name):
    n[0] += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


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
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"
READY = """() => { const s = document.querySelector('#maStage'), w = document.querySelector('#maWait'); return s && w.hidden && !s.classList.contains('scan') && [...s.querySelectorAll('canvas:not(.ma-pen)')].some((c) => c.width > 300 && c.style.opacity === '1' && !c.getAnimations().length); }"""
sent = []


def ctx_for(b, w, h, mobile, init="", lang="sv-SE"):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, locale=lang, service_workers="block", accept_downloads=True)
    c.add_init_script(INIT + init)

    def out(r):
        if r.request.method != "GET":
            sent.append(r.request.url)
        r.abort()
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), out)
    return c


def page(c):
    pg = c.new_page()
    pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)[:200]))
    return pg


def pix(pg, x, y, r=6):
    """The colour in the shown picture, at x, y in % of it."""
    im = Image.open(io.BytesIO(pg.locator("#maStage").screenshot())).convert("RGB")
    cx, cy = im.width * x / 100, im.height * y / 100
    return im.crop((int(cx - r), int(cy - r), int(cx + r), int(cy + r))).resize((1, 1), Image.BOX).getpixel((0, 0))


def far(a, b):
    return max(abs(p - q) for p, q in zip(a, b))


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


OWN = str(ROOT / "assets/img/rum/sovrum-1600.webp")

with sync_playwright() as p:
    b = p.chromium.launch()

    # ---- a guest on a phone: a sample room is there at once, a tap paints it
    c = ctx_for(b, 390, 844, True)
    pg = page(c)
    pg.goto(BASE + "mala-vaggen/")
    pg.wait_for_function(READY, timeout=30000)
    ok(pg.inner_text("h1") == "Måla väggen", "sidan har sin rubrik")
    ok(pg.locator("[data-ma-c]").count() == 24, "24 färger att välja på")
    ok(pg.get_attribute("[data-ma-room='vardagsrum']", "aria-pressed") == "true", "vardagsrummet är valt från början")
    ok(pg.locator("#maFix").is_hidden(), "exempelrummen är redan rätt: ingen pensel där")
    pg.tap("[data-ma-c='Midnatt']")
    pg.wait_for_function(READY)
    pg.wait_for_timeout(150)
    ok(pg.inner_text("#maName") == "Midnatt" and pg.inner_text("#maHex") == "#2C3B4C", "färgens namn och kulör visas")
    w, f, s = pix(pg, 25, 45), pix(pg, 25, 88), pix(pg, 55, 66)
    ok(far(w, rgb("#2C3B4C")) < 34, f"väggen har den valda färgen {w}")
    ok(f[0] > 120 and f[0] > f[2] + 15, f"golvet är kvar som det var {f}")
    ok(s[0] > 110, f"soffan är kvar som den var {s}")
    pg.evaluate("() => { const h = document.querySelector('#maHold'); h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }")
    ok(pix(pg, 25, 45)[0] > 130, "Håll för före visar väggen som den var")
    pg.evaluate("() => document.querySelector('#maHold').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))")
    ok(far(pix(pg, 25, 45), w) < 6, "och släpper man kommer färgen tillbaka")
    pg.evaluate("() => { const r = document.querySelector('#maN'); r.value = 10; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }")
    pg.wait_for_timeout(200)
    ok(sum(pix(pg, 25, 45)) < sum(w) and pg.inner_text("#maHex") != "#2C3B4C", "reglaget åt höger gör färgen mörkare")
    pg.evaluate("() => { const r = document.querySelector('#maAny'); r.value = '#aa3377'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }")
    pg.wait_for_timeout(200)
    q = pix(pg, 25, 45)
    ok(pg.inner_text("#maName") == "Egen färg" and q[0] > q[1] + 40, f"en egen färg går att välja {q}")
    ok(pg.evaluate("() => document.documentElement.scrollWidth <= innerWidth"), "inget sticker ut på telefonen")
    pg.wait_for_function("() => document.querySelectorAll('#maGoes .card').length === 4", timeout=5000)
    ok(len(set(pg.evaluate("() => [...document.querySelectorAll('#maGoes .card a[href*=produkt-]')].map((a) => a.getAttribute('href'))"))) == 4, "fyra olika saker som passar till färgen")
    # every sample room paints
    for r in ["sovrum", "kok", "hall", "badrum", "hemmakontor"]:
        pg.evaluate(f"() => document.querySelector(\"[data-ma-room='{r}']\").click()")
        pg.wait_for_function(f"() => document.querySelector(\"[data-ma-room='{r}']\").getAttribute('aria-pressed') === 'true'")
        pg.wait_for_function(READY, timeout=15000)
        ok(pg.locator("#maErr").is_hidden(), f"{r} går att måla")
    pg.reload()
    pg.wait_for_function(READY, timeout=30000)
    ok(pg.inner_text("#maName") == "Egen färg" and pg.get_attribute("[data-ma-room='hemmakontor']", "aria-pressed") == "true", "färgen och rummet är kvar när man kommer tillbaka")
    # into Mitt rum, painted, with the sample's own places
    pg.tap("#maUse")
    pg.wait_for_function("() => location.pathname.endsWith('/mitt-rum/') && RQ.room.get()", timeout=8000)
    rm = pg.evaluate("() => { const r = RQ.room.get(); return { map: r.map, s: r.sample, d: r.img.slice(0, 11), f: r.farg && r.farg.hex, n: r.name }; }")
    ok(rm == {"map": "hemmakontor", "s": True, "d": "data:image/j", "f": "#AA3377", "n": "Hemmakontor"} or (rm["map"] == "hemmakontor" and rm["s"] and rm["f"] == "#AA3377"), f"det nymålade rummet står i Mitt rum {rm}")
    ok(not pg.errs, f"inga skriptfel på telefonen {pg.errs}")
    c.close()

    # ---- own photo on a computer: found, corrected with the brush, saved, shared, furnished, painted again and taken back
    c = ctx_for(b, 1366, 900, False)
    pg = page(c)
    pg.goto(BASE + "mala-vaggen/")
    pg.wait_for_function(READY, timeout=30000)
    pg.set_input_files("#maFile", OWN)
    pg.wait_for_function("() => document.querySelector('#maStage').classList.contains('scan')", timeout=8000)
    ok(pg.inner_text("#maWaitT") == "Hittar väggen", "medan väggen hittas säger sidan det")
    pg.wait_for_function(READY, timeout=40000)
    pg.wait_for_function("() => !document.querySelector('#maFix').hidden", timeout=5000)
    pg.click("[data-ma-c='Skog']")
    pg.wait_for_timeout(2600)
    pg.wait_for_function(READY, timeout=40000)
    a = pix(pg, 55, 20)
    ok(far(a, rgb("#33443A")) < 40, f"väggen i det egna fotot är målad {a}")
    # the brush: a spot of the wall is taken away, and comes back with Ångra
    pg.click("#maFix")
    ok(pg.locator("#maFixBar").is_visible(), "Rätta kanten öppnar penseln")
    pg.click("[data-ma-pen='2']")
    pg.evaluate("scrollTo(0, 0)")
    bx = pg.locator("#maStage").bounding_box()
    pg.mouse.move(bx["x"] + bx["width"] * .5, bx["y"] + bx["height"] * .2)
    pg.mouse.down()
    for k in range(1, 7):
        pg.mouse.move(bx["x"] + bx["width"] * (.5 + k * .017), bx["y"] + bx["height"] * .2)
    pg.mouse.up()
    pg.wait_for_function("() => !document.querySelector('#maUndo').hidden", timeout=8000)
    pg.wait_for_timeout(1500)
    ok(pix(pg, 55, 20, 3)[0] > a[0] + 60, "Inte här tar bort färgen där man drar")
    pg.click("#maUndo")
    pg.wait_for_timeout(1500)
    ok(far(pix(pg, 55, 20, 3), a) < 25, "Ångra ger tillbaka den")
    pg.click("#maFixDone")
    ok(pg.locator("#maFixBar").is_hidden(), "Klar stänger penseln")
    with pg.expect_download(timeout=10000) as d:
        pg.click("#maSave")
    im = Image.open(d.value.path())
    ok(d.value.suggested_filename == "rumiq-vagg-skog.jpg" and im.width == 1600, f"bilden går att ladda ner i full storlek {d.value.suggested_filename} {im.size}")
    with pg.expect_download(timeout=10000) as d:
        pg.click("#maShare")
    im2 = Image.open(d.value.path())
    ok(im2.height > im.height * 1.9, f"Dela ger före och efter i en bild {im2.size}")
    pg.click("#maUse")
    pg.wait_for_function("() => location.pathname.endsWith('/mitt-rum/') && RQ.room.get()", timeout=10000)
    rm = pg.evaluate("() => { const r = RQ.room.get(); return { s: r.sample, k: !!(r.karta && r.karta.foto), t: r.type, f: r.farg.c }; }")
    ok(rm == {"s": False, "k": True, "t": "sovrum", "f": "Skog"}, f"det egna fotot är rummet, med golv, vägg och säng avläst {rm}")
    ok(pg.evaluate("() => !!JSON.parse(localStorage.getItem('rumiq-room-fore'))"), "fotot före finns kvar bredvid")
    pg.evaluate("() => { RQ.room.add('lysa-keramiklampa', true); RQ.room.add('affisch-horisont-ekram', true); }")
    sc = pg.evaluate("() => JSON.stringify(RQ.room.scene())")
    at = pg.evaluate("() => RQ.room.get().at")
    # another colour on the same room: the things stay where they are, the colour is painted on the real wall
    pg.goto(BASE + "mala-vaggen/")
    pg.wait_for_function("() => { const b = document.querySelector(\"[data-ma-room='mitt']\"); return b && b.getAttribute('aria-pressed') === 'true'; }", timeout=20000)
    pg.wait_for_function(READY, timeout=40000)
    ok(pg.inner_text("#maName") == "Skog", "sidan minns vilken färg rummet har")
    ok(pg.locator("#maBack").is_visible(), "det går att ta tillbaka väggen som den var")
    pg.click("[data-ma-c='Varmvit']")
    pg.wait_for_timeout(2600)
    pg.wait_for_function(READY, timeout=40000)
    v = pix(pg, 55, 20)
    ok(min(v) > 165, f"ljus färg ovanpå en mörk: väggen blir ljus på riktigt {v}")
    pg.click("#maUse")
    pg.wait_for_function("() => location.pathname.endsWith('/mitt-rum/') && RQ.room.get().farg.c === 'Varmvit'", timeout=10000)
    ok(pg.evaluate("() => JSON.stringify(RQ.room.scene())") == sc and pg.evaluate("() => RQ.room.get().at") == at, "sakerna i rummet står kvar, och det är samma rum")
    pg.goto(BASE + "mala-vaggen/")
    pg.wait_for_function(READY, timeout=40000)
    pg.click("#maBack")
    pg.wait_for_function("() => location.pathname.endsWith('/mitt-rum/') && !RQ.room.get().farg", timeout=10000)
    ok(pg.evaluate("() => !localStorage.getItem('rumiq-room-fore') && RQ.room.scene().length === 2"), "väggen är som den var, sakerna står kvar")
    # a sample room over your own: asked first
    pg.goto(BASE + "mala-vaggen/")
    pg.wait_for_function(READY, timeout=40000)
    pg.click("[data-ma-room='kok']")
    pg.wait_for_timeout(300)
    pg.wait_for_function(READY, timeout=20000)
    pg.click("#maUse")
    ok(pg.inner_text("#maUse") == "Byt ut rummet i Mitt rum?" and pg.evaluate("() => !RQ.room.get().sample"), "ditt eget rum byts aldrig ut utan en fråga")
    # a picture without a wall says so and points on
    im = Image.new("RGB", (900, 600))
    im.putdata([((x * 7 + y * 3) % 90, 90 + (x * y) % 120, (x * 5) % 60) for y in range(600) for x in range(900)])
    buf = io.BytesIO()
    im.save(buf, "JPEG")
    pg.set_input_files("#maFile", {"name": "gras.jpg", "mimeType": "image/jpeg", "buffer": buf.getvalue()})
    pg.wait_for_function("() => !document.querySelector('#maErr').hidden || document.querySelector('#maWait').hidden", timeout=40000)
    pg.wait_for_timeout(400)
    ok("Skapa fritt" in pg.inner_text("#maErr"), "en bild utan vägg får ett tydligt svar")
    pg.set_input_files("#maFile", {"name": "x.jpg", "mimeType": "image/jpeg", "buffer": b"inte en bild"})
    pg.wait_for_function("() => /gick inte att läsa/.test(document.querySelector('#maErr').textContent)", timeout=15000)
    ok(True, "en trasig fil får ett svar")
    if AXE.exists():
        pg.goto(BASE + "mala-vaggen/")
        pg.wait_for_function(READY, timeout=40000)
        pg.wait_for_timeout(700)
        pg.add_script_tag(path=str(AXE))
        bad = pg.evaluate("async () => (await axe.run('#view', { resultTypes: ['violations'] })).violations.map((v) => v.id + ' ' + v.nodes[0].target)")
        ok(not bad, f"tillgängligt för alla {bad}")
    ok(not pg.errs, f"inga skriptfel på datorn {pg.errs}")
    c.close()

    # ---- a browser that cannot read pictures: the sample rooms work, the own photo gets a plain answer
    c = ctx_for(b, 390, 844, True, "delete window.Worker;")
    pg = page(c)
    pg.goto(BASE + "mala-vaggen/")
    pg.wait_for_function(READY, timeout=30000)
    pg.set_input_files("#maFile", OWN)
    pg.wait_for_function("() => /exempelrum/.test(document.querySelector('#maErr').textContent)", timeout=15000)
    ok(not pg.errs, f"en äldre webbläsare får exempelrummen och ett tydligt svar {pg.errs}")
    c.close()
    b.close()

ok(not sent, f"inget skickas någonstans {sent[:3]}")
print(f"mala: {n[0] - len(fails)}/{n[0]} ok")
sys.exit(1 if fails else 0)
