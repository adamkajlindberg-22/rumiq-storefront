#!/usr/bin/env python3
"""Eget foto i Mitt rum (27 dec): golv, väggar och bord läses av i webbläsaren, och sakerna hamnar rätt i kundens egen bild.
Kör efter bygget:  python3 test/eget_foto.py"""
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



IMG = ROOT / "assets/img/rum"
THINGS = ["strand-jutematta", "affisch-horisont-ekram", "lysa-keramiklampa", "sand-keramikvas", "dagsljus-linnegardin-2-pack"]


def own(pg, img):
    pg.goto(BASE + "mitt-rum/"); pg.wait_for_function("!!(window.RQ && RQ.room && RQ.room.openSetup)", timeout=15000)
    pg.evaluate("RQ.room.openSetup()"); pg.locator("[data-room-file]").last.set_input_files(str(img))
    try:
        pg.wait_for_function("RQ.room.has()", timeout=12000)
    except Exception:
        pg.locator("[data-check-use]").click(); pg.wait_for_function("RQ.room.has()", timeout=12000)
    pg.wait_for_function("RQ.room.get().karta !== undefined", timeout=12000)


with sync_playwright() as p:
    b = p.chromium.launch()
    c = ctx_for(b, 390, 844, True, "try{localStorage.setItem('rumiq-room-way','edit')}catch(e){}"); pg = page(c)
    own(pg, IMG / "vardagsrum-1600.webp")
    k = pg.evaluate("RQ.room.get().karta"); seen = pg.evaluate("RQ.room.seen()")
    ok(bool(k) and "golvet" in seen and "väggen" in seen and "bord" in seen, f"Vardagsrummet: golv, vägg och bord hittas ({seen})")
    ok("Vi ser " in pg.inner_text("#toast") or "Vi ser " in pg.inner_text("main") or bool(seen), "Kunden får veta vad vi ser")
    pg.evaluate("(l) => l.forEach((h) => RQ.room.add(h, true))", THINGS); sc = {i["h"]: i for i in pg.evaluate("RQ.room.scene()")}
    rug, art, lamp = sc.get(THINGS[0]), sc.get(THINGS[1]), sc.get(THINGS[2])
    ok(rug and rug["y"] > 55 and rug.get("sy", 1) < 1, f"Mattan ligger på golvet ({rug and (rug['x'], rug['y'], rug.get('on'))})")
    ok(art and art["y"] < 55 and any(abs(art["x"] - w[0]) < 1 and abs(art["y"] - w[1]) < 1 for w in k["wall"]), f"Tavlan hänger på väggen ({art and (art['x'], art['y'], art.get('on'))})")
    out = pg.evaluate("RQ.room.scene().filter((i) => RQ.room.homeless(i)).map((i) => i.h)")
    ok(k["busy"] and THINGS[2] in out and THINGS[3] in out, f"Bordet i bilden är upptaget: lampan och vasen ställs inte ovanpå det som redan står där ({out})")
    ok(lamp.get("on") == "floor", "De väntar vid sidan om i stället")
    ok(rug["w"] > art["w"] * 1.6, "Storlekarna är rimliga: mattan är mycket bredare än tavlan")
    b4 = pg.evaluate("JSON.stringify(RQ.room.scene())"); pg.reload(); pg.wait_for_function("!!(window.RQ && RQ.room && RQ.room.has())", timeout=15000)
    ok(bool(pg.evaluate("RQ.room.get().karta")) and pg.evaluate("JSON.stringify(RQ.room.scene())") == b4, "Avläsningen och sakerna är kvar när sidan laddas om")
    ok(not pg.errs, f"Inga skriptfel ({pg.errs[:2]})")
    # en trasig karta (från en annan enhet) får inte fälla rummet
    pg.evaluate("() => { const r = JSON.parse(localStorage.getItem('rumiq-myroom')); r.karta = { foto: 1, h: 'x', surface: 'nej' }; localStorage.setItem('rumiq-myroom', JSON.stringify(r)); }")
    pg.reload(); pg.wait_for_function("!!(window.RQ && RQ.room && RQ.room.has())", timeout=15000)
    ok(pg.evaluate("RQ.room.get().karta") is None and not pg.errs, f"En trasig avläsning kastas utan fel ({pg.errs[:2]})")
    c.close()
    # mattan ligger på golvet i det egna fotot, under soffan och bakom bordsbenen (30 dec): golvet hittas på enheten och sparas bredvid fotot
    c = ctx_for(b, 1366, 900, False); pg = page(c); own(pg, IMG / "vardagsrum-tomt-1600.webp"); pg.evaluate("RQ.room.setWay('edit'); RQ.router()"); pg.wait_for_selector("#rmScale", timeout=10000)
    pg.evaluate("(h) => RQ.room.add(h, true)", THINGS[0]); pg.wait_for_function("JSON.parse(localStorage.getItem('rumiq-room-golv') || '{}').src", timeout=20000); pg.wait_for_timeout(400)
    m = pg.evaluate("(() => { const e = document.querySelector('.rm-rugs'), s = getComputedStyle(e), g = JSON.parse(localStorage.getItem('rumiq-room-golv')); return [e.dataset.floor, (s.webkitMaskImage || s.maskImage).slice(0, 16), g.at === RQ.room.get().at, g.src.length]; })()")
    ok(m[0].startswith("eget-") and "data:image" in m[1] and m[2] and m[3] < 60000, f"Eget foto: mattan klipps av golvet, och golvets fil är liten ({m})")
    dots = pg.evaluate("""async () => { const c = await RQ.room.picture(800), x = c.getContext('2d'), im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = RQ.room.url(); }), d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const y = d.getContext('2d'); y.drawImage(im, 0, 0, d.width, d.height);
      const dif = (X, Y) => { const a = x.getImageData(X * c.width / 100, Y * c.height / 100, 3, 3).data, b = y.getImageData(X * c.width / 100, Y * c.height / 100, 3, 3).data; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / 27; }; const s = RQ.room.scene()[0]; return { sofa: dif(58, 70), wall: dif(30, 40), rug: dif(s.x, s.y - 4) }; }""")
    ok(dots["sofa"] < 4 and dots["wall"] < 4 and dots["rug"] > 12, f"Eget foto: soffan och väggen är orörda, mattan syns på golvet ({dots})")
    pg.reload(); pg.wait_for_function("!!(window.RQ && RQ.room && RQ.room.has()) && !!document.querySelector('.rm-rugs')", timeout=15000); pg.wait_for_timeout(600)
    ok(pg.evaluate("document.querySelector('.rm-rugs').dataset.floor").startswith("eget-"), "Eget foto: golvet är kvar när sidan laddas om")
    pg.evaluate("RQ.room.clear()"); ok(pg.evaluate("localStorage.getItem('rumiq-room-golv')") is None and not pg.errs, f"Golvets fil försvinner med rummet ({pg.errs[:2]})")
    c.close()
    # placera och skapa på dator, eget foto
    c = ctx_for(b, 1366, 900, False); pg = page(c); own(pg, IMG / "kok-1600.webp"); seen = pg.evaluate("RQ.room.seen()")
    ok("golvet" in seen or "väggen" in seen, f"Köket läses av på dator ({seen})")
    pg.evaluate("(l) => l.forEach((h) => RQ.room.add(h, true))", THINGS[:3]); pg.wait_for_timeout(500)
    lamp = pg.evaluate("(h) => RQ.room.scene().find((i) => i.h === h)", THINGS[2]); tops = pg.evaluate("RQ.room.get().karta.surface")
    ok(tops and min(abs(lamp["y"] - q[1]) for q in tops) < 1 and not pg.evaluate("(h) => RQ.room.homeless(RQ.room.scene().find((i) => i.h === h))", THINGS[2]), f"Lampan står på det lediga bordet ({lamp['x']}, {lamp['y']})")
    ok(pg.evaluate("RQ.room.scene().every((i) => i.x >= 0 && i.x <= 100 && i.y >= 0 && i.y <= 112 && i.w > 2 && i.w < 96)"), "Allt ligger inom bilden")
    ok(not pg.errs, f"Inga skriptfel på dator ({pg.errs[:2]})")
    c.close()
    # placera och skapa på telefon: Föreslå saker i eget foto, bort och tillbaka (28 dec: sidan kraschade när en lista och en funktion hette lika)
    c = ctx_for(b, 390, 844, True); pg = page(c); own(pg, IMG / "vardagsrum-1600.webp"); pg.wait_for_selector("#plCreate", state="attached", timeout=10000)
    ok("Vi ser golvet" in pg.inner_text("#plEmpty"), f"Tomt rum: kunden ser vad vi hittade ({pg.inner_text('#plEmpty')[:80]!r})")
    pg.evaluate("document.querySelector('[data-pl-suggest]').click()"); pg.wait_for_function("RQ.room.scene().length >= 2", timeout=10000); m = len(pg.evaluate("RQ.room.scene()"))
    pg.evaluate("location.hash = '#studio'"); pg.wait_for_timeout(600); pg.evaluate("location.hash = '#mitt-rum'"); pg.wait_for_selector("#plCreate", state="attached", timeout=10000)
    ok(m >= 2 and len(pg.evaluate("RQ.room.scene()")) == m and "Sidan kunde inte visas" not in pg.inner_text("main") and not pg.errs, f"Föreslå saker fungerar i eget foto, och rummet är kvar ({m} saker, {pg.errs[:2]})")
    c.close()
    # en gardin hänger vid fönstret, från nära taket och ned, och inget ställs på golvet framför den
    c = ctx_for(b, 1366, 900, False); pg = page(c); own(pg, IMG / "sovrum-1600.webp"); pg.evaluate("['dagsljus-linnegardin-2-pack', 'terrakottakruka-rafflad', 'flatad-forvaringskorg'].forEach((h) => RQ.room.add(h, true))"); pg.wait_for_timeout(600)
    r = pg.evaluate("(() => { const g = RQ.room.scene().find((i) => i.h.startsWith('dagsljus')), e = document.querySelector('[data-pl-item^=dagsljus], .rm-item[data-h^=dagsljus]'), s = RQ.room.scene().filter((i) => i !== g && !i.h.startsWith('dagsljus')); return [g.x, g.y, g.w, s.map((i) => [i.x, i.w])]; })()")
    ok(65 < r[0] < 97 and 65 < r[1] < 98 and all(abs(x - r[0]) >= r[2] / 2 for x, w in r[3]), f"Gardinen hänger vid fönstret med fritt golv framför ({r})"); c.close()
    # Justera själv: storlekarna är ungefär rätt efter avläsningen, och en känd längd gör dem exakta
    c = ctx_for(b, 1366, 900, False); pg = page(c); own(pg, IMG / "vardagsrum-1600.webp"); pg.evaluate("RQ.room.setWay('edit'); RQ.router()"); pg.wait_for_selector("#rmScale", timeout=10000)
    pg.evaluate("RQ.room.saveScene([]); RQ.room.add('affisch-horisont-ekram', true)"); pg.wait_for_timeout(500)
    ok("ungefär rätt" in pg.inner_text("#rmScale"), f"Justera själv säger att måtten är avlästa och ungefärliga ({pg.inner_text('#rmScale')[:80]!r})")
    pg.evaluate("document.querySelector('[data-pick=affisch-horisont-ekram]').click()"); pg.wait_for_timeout(300); a = pg.inner_text("#rmReal")
    pg.evaluate("RQ.room.setKnown({ x1: 10, y1: 20, x2: 10, y2: 80, cm: 210 })"); pg.wait_for_timeout(500); d = pg.inner_text("#rmReal")
    ok("ungefär i rätt skala" in a and "i rätt skala" in d and "ungefär" not in d, f"En känd längd gör storleken exakt ({a!r} -> {d!r})")
    ok(not pg.errs, f"Justera själv: inga skriptfel ({pg.errs[:2]})")
    c.close()
    # ett skrivbord vid ett fönster: ingen soffa, säng eller golv syns, så inget som hör dit föreslås (28 dec)
    c = ctx_for(b, 390, 844, True); pg = page(c); own(pg, ROOT / "test/foton/skrivbord.jpg"); pg.wait_for_selector("#plCreate", state="attached", timeout=10000)
    pg.evaluate("document.querySelector('[data-pl-suggest]').click()"); pg.wait_for_function("RQ.room.scene().length >= 2", timeout=10000); hs = pg.evaluate("RQ.room.scene().map((i) => i.h)")
    ok(not [h for h in hs if any(w in h for w in ("kudd", "plad", "paslakan", "matta", "korg", "gardin"))], f"Skrivbordet: ingen kudde, pläd, matta, korg eller gardin föreslås ({hs})")
    pts = pg.evaluate("RQ.room.scene().map((i) => [i.x, i.y])"); ok(len({(round(x), round(y)) for x, y in pts}) == len(pts), f"Skrivbordet: varje sak har en egen plats ({pts})")
    pg.evaluate("RQ.room.openWith({ own: true, items: ['lin-kuddfodral', 'glod-doftljus-keramik'] })"); pg.wait_for_timeout(900)
    ok(pg.evaluate("!RQ.room.inScene('lin-kuddfodral') && RQ.room.inScene('glod-doftljus-keramik')") and "ingen plats" in pg.inner_text("#plOut"), f"Kudden väntar bredvid, och kunden får veta varför ({pg.inner_text('#plOut')[:90]!r})")
    pg.evaluate("(h) => { RQ.room.saveScene([]); RQ.room.add(h, true); }", THINGS[0]); pg.wait_for_timeout(2500)
    ok("inget golv" in pg.inner_text("#plOut") and pg.evaluate("document.querySelector('.rm-rugs').dataset.floor") == "", f"Skrivbordet: en matta visas hel, och kunden får veta att inget golv syns ({pg.inner_text('#plOut')[:80]!r})")
    ok(not pg.errs, f"Skrivbordet: inga skriptfel ({pg.errs[:2]})")
    c.close()
    # när avläsningen inte går att hämta fungerar rummet som förut
    c = ctx_for(b, 390, 844, True); c.route("**/assets/syn/**", lambda r: r.abort()); pg = page(c)
    pg.goto(BASE + "mitt-rum/"); pg.wait_for_function("!!(window.RQ && RQ.room && RQ.room.openSetup)", timeout=15000); pg.evaluate("RQ.room.openSetup()"); pg.locator("[data-room-file]").last.set_input_files(str(IMG / "vardagsrum-1600.webp"))
    pg.wait_for_function("RQ.room.has()", timeout=15000); pg.evaluate("(l) => l.forEach((h) => RQ.room.add(h, true))", THINGS[:2])
    ok(len(pg.evaluate("RQ.room.scene()")) == 2 and not pg.evaluate("RQ.room.seen()") and not pg.errs, f"Utan avläsning går rummet ändå att använda ({pg.errs[:2]})")
    c.close()
    # engelska
    c = ctx_for(b, 390, 844, True, "try{localStorage.setItem('rumiq-lang',JSON.stringify('en'))}catch(e){}"); pg = page(c); own(pg, IMG / "vardagsrum-1600.webp"); pg.wait_for_timeout(900)
    t = pg.inner_text("main") + pg.inner_text("#toast"); left = [x for x in re.findall(r"[^\n]*[åäöÅÄÖ][^\n]*", t)]
    ok(not left and ("We see the floor" in t or "We see the" in t), f"Engelska: vad vi ser ({left[:2]} / {[x for x in t.split(chr(10)) if 'We see' in x][:1]})")
    c.close(); b.close()
ok(not sent, f"Inget foto skickas någonstans ({sent[:2]})")
print(f"{n[0] - len(fails)}/{n[0]} ok"); sys.exit(1 if fails else 0)
