#!/usr/bin/env python3
"""Tavelväggen (28 dec): egna bilder och våra affischer i ram på väggen, i skala, med mått för varje spik.
Kör efter bygget:  AXE=... python3 test/tavla.py"""
import http.server, io, json, os, re, socketserver, sys, threading
from pathlib import Path
from PIL import Image, ImageDraw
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
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, locale=lang, service_workers="block", accept_downloads=True, reduced_motion="reduce")
    c.add_init_script(INIT + init)

    def out(r):
        if r.request.method != "GET":
            sent.append(r.request.url)
        r.abort()
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), out)
    return c


def open_page(c):
    pg = c.new_page()
    pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)[:200]))
    pg.goto(BASE + "tavelvaggen/")
    pg.wait_for_selector("[data-tv-f]", timeout=15000)
    pg.wait_for_function("document.querySelector('#tvBg').naturalWidth > 0")
    pg.wait_for_timeout(250)
    return pg


def pic(w, h, colour):
    im = Image.new("RGB", (w, h), colour)
    ImageDraw.Draw(im).ellipse((w * .3, h * .3, w * .7, h * .7), fill=(250, 250, 250))
    f = io.BytesIO()
    im.save(f, "JPEG", quality=88)
    return f.getvalue()


def shot(name, *a):
    return {"name": name, "mimeType": "image/jpeg", "buffer": pic(*a)}


# the frames as they are drawn, in centimetres from the middle of the sofa and up from its top
GEO = """() => { const s = document.querySelector('#tvScene').getBoundingClientRect(), l = document.querySelector('#tvLine'), L = +l.style.left.replace('%',''), W = +l.style.width.replace('%',''), T = +l.style.top.replace('%',''), cm = +document.querySelector('#tvW').value, k = s.width * W / 100 / cm, mid = s.left + s.width * (L + W / 2) / 100, y0 = s.top + s.height * T / 100;
  return [...document.querySelectorAll('[data-tv-f]')].map(b => { const r = b.getBoundingClientRect(); return { i: +b.dataset.tvF, x: (r.left - mid) / k, y: (y0 - r.bottom) / k, w: r.width / k, h: r.height / k, name: b.getAttribute('aria-label'), src: b.querySelector('img').getAttribute('src').slice(0, 60) }; }).sort((a, b) => a.i - b.i); }"""


def near(a, b, e=0.6):
    return abs(a - b) <= e


def clash(fs):
    return [(a["i"], b["i"]) for a in fs for b in fs if a["i"] < b["i"] and a["x"] < b["x"] + b["w"] - .3 and b["x"] < a["x"] + a["w"] - .3 and a["y"] < b["y"] + b["h"] - .3 and b["y"] < a["y"] + a["h"] - .3]


def dator(b):
    c = ctx_for(b, 1440, 900, False)
    pg = open_page(c)
    ok(pg.inner_text("h1") == "Tavelväggen", "Sidan heter Tavelväggen")
    fs = pg.evaluate(GEO)
    ok(len(fs) == 5 and "Affisch" in fs[2]["name"], f"Fem ramar från start, med vår affisch i mitten ({len(fs)})")
    ok(near(fs[2]["w"], 50) and near(fs[2]["h"], 70), f"Affischen är 50 × 70 cm i skala ({fs[2]['w']:.1f} × {fs[2]['h']:.1f})")
    ok(near(min(f["y"] for f in fs), 22), f"Underkanten hänger 22 cm över soffan ({min(f['y'] for f in fs):.1f})")
    lo, hi = min(f["x"] for f in fs), max(f["x"] + f["w"] for f in fs)
    ok(near(lo, -hi), f"Tavlorna hänger mitt över soffan ({lo:.1f} / {hi:.1f})")
    # every arrangement, on both walls and with a small and a large sofa: right number, no frames in each other, nothing outside
    want = {"en": 1, "par": 2, "tre": 3, "stor": 3, "fyra": 4, "fem": 5, "sex": 6, "sju": 7}
    bad = []
    for place in ("soffa", "vagg"):
        pg.click(f"[data-tv-place='{place}']")
        for cm in ("160", "220", "320"):
            pg.fill("#tvW", cm)
            pg.keyboard.press("Tab")
            for lay, num in want.items():
                pg.click(f"[data-tv-lay='{lay}']")
                pg.wait_for_timeout(30)
                f2 = pg.evaluate(GEO)
                out = pg.evaluate("() => { const s = document.querySelector('#tvStage').getBoundingClientRect(); return [...document.querySelectorAll('[data-tv-f]')].filter(b => { const r = b.getBoundingClientRect(); return r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1; }).length; }")
                wide = max(f["x"] + f["w"] for f in f2) - min(f["x"] for f in f2)
                if len(f2) != num or clash(f2) or out or wide > int(cm) + 1:
                    bad.append((place, cm, lay, len(f2), clash(f2), out, round(wide)))
                if lay in ("par", "tre", "fyra", "sex") and len({(round(f["w"]), round(f["h"])) for f in f2}) != 1:
                    bad.append((place, cm, lay, "ojämna ramar"))
    ok(not bad, f"Alla upphängningar är jämna och får plats ({bad[:4]})")
    # the nails: the table says the same as the drawing
    pg.click("[data-tv-place='soffa']")
    pg.fill("#tvW", "220")
    pg.keyboard.press("Tab")
    pg.click("[data-tv-lay='fem']")
    pg.click("#tvHangB")
    rows = pg.evaluate("[...document.querySelectorAll('#tvHang tbody tr')].map(r => [...r.children].map(x => x.innerText.trim()))")
    fs = pg.evaluate(GEO)
    wrong = []
    for f, (_, side, up) in zip(fs, rows):
        mid, top = f["x"] + f["w"] / 2, f["y"] + f["h"] - 3
        v = 0 if side == "I mitten" else float(side.split()[0].replace(",", ".")) * (-1 if "vänster" in side else 1)
        if not near(v, mid, .8) or not near(float(up.split()[0].replace(",", ".")), top, .8):
            wrong.append((f["i"], side, up, round(mid, 1), round(top, 1)))
    ok(len(rows) == 5 and not wrong, f"Måtten för spikarna stämmer med bilden ({wrong})")
    pg.fill("#tvHak", "8")
    pg.keyboard.press("Tab")
    first = pg.inner_text("#tvHang tbody tr td:last-child")
    ok(float(first.split()[0].replace(",", ".")) == float(rows[0][2].split()[0].replace(",", ".")) - 5, "Avståndet till upphängningen räknas in")
    with pg.expect_download() as d:
        pg.click("#tvPlan")
    im = Image.open(d.value.path())
    ok(im.width == 1240 and im.height > 1500, f"Måtten går att ladda ner som en sida ({im.size})")
    with pg.expect_download() as d:
        pg.click("#tvSave")
    im = Image.open(d.value.path()).convert("RGB")
    ok(im.width == 1800 and len(im.resize((40, 30)).getcolors(1200) or []) > 100, f"Bilden går att ladda ner ({im.size})")
    # the customer's own pictures: lying ones into lying frames, and everything stays after a reload
    pg.set_input_files("#tvPics", [shot("a.jpg", 900, 600, (180, 60, 60)), shot("b.jpg", 600, 900, (60, 90, 180)), shot("c.jpg", 900, 600, (60, 150, 90))])
    pg.wait_for_function("[...document.querySelectorAll('[data-tv-f] img')].filter(i => i.src.startsWith('data:image/jpeg')).length === 3", timeout=15000)
    fs = pg.evaluate(GEO)
    own = [f for f in fs if f["name"].endswith("egen bild")]
    ok(len(own) == 3 and sum(f["w"] > f["h"] for f in own) == 2 and "Affisch" in fs[2]["name"], "Liggande bilder hamnar i liggande ramar och affischen hänger kvar")
    pg.reload()
    pg.wait_for_selector("[data-tv-f]")
    pg.wait_for_timeout(300)
    ok(sum("egen bild" in f["name"] for f in pg.evaluate(GEO)) == 3, "Bilderna finns kvar när sidan laddas om")
    # one frame: size, turn, swap, take away
    pg.click("[data-tv-f='0']")
    ok(pg.is_visible("#tvEdit") and "Ram 1" in pg.inner_text("#tvEdit"), "Ett tryck på en ram öppnar dess val")
    pg.click("[data-tv-size='c']")
    f0 = pg.evaluate(GEO)[0]
    ok(near(f0["w"], 40) and near(f0["h"], 50) and not clash(pg.evaluate(GEO)), "Ramen byter storlek och de andra flyttar sig")
    pg.click("[data-tv-do='vand']")
    f0 = pg.evaluate(GEO)[0]
    ok(near(f0["w"], 50) and near(f0["h"], 40), "Ramen går att lägga ner")
    a, z = [f["src"] + f["name"].split(", ")[-1] for f in pg.evaluate(GEO)][0::3][:2]
    before = [f["name"].split(", ")[-1] for f in pg.evaluate(GEO)]
    pg.click("[data-tv-do='byt']")
    pg.click("[data-tv-f='4']")
    after = [f["name"].split(", ")[-1] for f in pg.evaluate(GEO)]
    ok(after[0] == before[4] and after[4] == before[0], f"Två bilder byter plats ({before} → {after})")
    pg.keyboard.press("Escape")
    ok(not pg.is_visible("#tvEdit"), "Escape stänger valen")
    # dragging with the mouse
    b0, b1 = pg.locator("[data-tv-f='1']").bounding_box(), pg.locator("[data-tv-f='3']").bounding_box()
    before = [f["name"].split(", ")[-1] for f in pg.evaluate(GEO)]
    imgs = pg.evaluate("[...document.querySelectorAll('[data-tv-f] img')].map(i => i.src.length)")
    pg.mouse.move(b0["x"] + b0["width"] / 2, b0["y"] + b0["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(b1["x"] + b1["width"] / 2, b1["y"] + b1["height"] / 2, steps=8)
    pg.mouse.up()
    pg.wait_for_timeout(100)
    now = pg.evaluate("[...document.querySelectorAll('[data-tv-f] img')].map(i => i.src.length)")
    ok(now[1] == imgs[3] and now[3] == imgs[1], "En ram som dras till en annan byter plats med den")
    # our prints: up on the wall and into the cart
    ok(pg.is_visible("#tvBuy") and "549" in pg.inner_text("#tvBuy"), "Affischen på väggen går att köpa")
    pg.locator("[data-tv-put]:not([disabled])").first.click()
    pg.wait_for_timeout(150)
    ok("de 2 affischerna" in pg.inner_text("#tvBuy") and "1" in pg.inner_text("#tvBuy"), f"Två affischer, ett pris ({pg.inner_text('#tvBuy')})")
    pg.click("#tvBuy")
    pg.wait_for_timeout(300)
    ok(pg.evaluate("RQ.shop.cartLines().length") == 2, "Båda affischerna ligger i varukorgen")
    ok(not pg.errs, f"Inga fel i sidan ({pg.errs[:2]})")
    # a print's own page leads here, with that print on the wall
    pg.evaluate("localStorage.removeItem('rumiq-tavla'); localStorage.removeItem('rumiq-tavla-bild'); localStorage.removeItem('rumiq-matt')")
    pg.goto(BASE + "produkt-affisch-horisont-ekram/")
    pg.click(".hf-ask")
    pg.wait_for_selector("[data-tv-f]")
    pg.wait_for_timeout(300)
    ok(any("Horisont" in f["name"] for f in pg.evaluate(GEO)), "Från affischens sida hänger just den på väggen")
    # the tools are loaded now: a product page opened without a reload still works (28 dec: the tool wrote over the product page's gallery)
    pg.evaluate("location.hash = '#produkt-lysa-keramiklampa'")
    pg.wait_for_function("(document.querySelector('main h1') || {}).innerText && !!document.querySelector('.buy, .pdp, [data-add]')", timeout=9000)
    ok("Lysa" in pg.inner_text("main h1") and not pg.errs, f"Produktsidan fungerar efter verktyget ({pg.inner_text('main h1')}, {pg.errs[:1]})")
    pg.goto(BASE + "matthjalpen-tavla/")
    ok(pg.is_visible("#mtMore a[href*='tavelvaggen']"), "Måtthjälpen leder vidare till Tavelväggen")
    pg.goto(BASE + "studio/")
    ok(pg.is_visible("main a[href*='tavelvaggen']"), "Tavelväggen finns i Studio")
    pg.wait_for_function("!!RQ.kbAnswer", timeout=9000)
    for q in ("hur planerar jag en tavelvägg", "var ska spikarna sitta", "kan jag se mina bilder i ram"):
        go = pg.evaluate("(q) => { const a = RQ.stylistAnswer(q); return JSON.stringify([a.help ? a.help.route : null, a.kb || null]); }", q)
        ok("tavelv" in go, f"Chatten leder till Tavelväggen: {q} ({go})")
    c.close()


def telefon(b):
    for w, h in ((390, 844), (320, 568)):
        c = ctx_for(b, w, h, True)
        pg = open_page(c)
        ok(pg.evaluate("document.documentElement.scrollWidth") <= w, f"Inget sticker ut på {w}")
        r = pg.locator("#tvStage").bounding_box()
        ok(r["y"] + r["height"] < h + (40 if w == 390 else 120), f"Hela väggen syns utan att skrolla på {w}")
        pg.tap("[data-tv-f='3']")
        pg.wait_for_timeout(150)
        small = pg.evaluate("[...document.querySelectorAll('#tvEdit button, #tvEdit label, .tv-lays button, .tv-rams button, .tv-r .btn')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 40).map(x => x.innerText)")
        ok(not small, f"Knapparna är stora nog på {w} ({small[:4]})")
        ok(pg.evaluate("document.documentElement.scrollWidth") <= w, f"Inget sticker ut med valen öppna på {w}")
        c.close()
    # from a print's page on a phone, also when the tool has been open before (28 dec: the page opened before the print was noted)
    c = ctx_for(b, 390, 844, True)
    pg = open_page(c)
    for nr in (1, 2):
        pg.evaluate("localStorage.removeItem('rumiq-tavla'); localStorage.removeItem('rumiq-tavla-bild'); location.hash = '#produkt-affisch-horisont-ekram'")
        pg.wait_for_selector(".hf-ask", timeout=9000)
        pg.wait_for_timeout(500)
        pg.tap(".hf-ask")
        pg.wait_for_selector("[data-tv-f]")
        pg.wait_for_timeout(500)
        ok(any("Horisont" in f["name"] for f in pg.evaluate(GEO)), f"Telefon: affischen hänger på väggen, gång {nr}")
    c.close()
    # a photo of your own wall: the line is moved to the furniture, and the frames follow in scale
    c = ctx_for(b, 390, 844, True)
    pg = open_page(c)
    im = Image.new("RGB", (900, 1200), (214, 208, 198))
    ImageDraw.Draw(im).rectangle((200, 800, 700, 1000), fill=(120, 96, 70))
    f = io.BytesIO()
    im.save(f, "JPEG", quality=90)
    pg.set_input_files("#tvFoto", {"name": "vagg.jpg", "mimeType": "image/jpeg", "buffer": f.getvalue()})
    pg.wait_for_selector("#tvFit:not([hidden])", timeout=15000)
    s = pg.locator("#tvScene").bounding_box()
    for k, x in ((0, 200 / 900), (1, 700 / 900)):
        box = pg.locator(f"[data-tv-h='{k}']").bounding_box()
        pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        pg.mouse.down()
        pg.mouse.move(s["x"] + s["width"] * x, s["y"] + s["height"] * 800 / 1200, steps=6)
        pg.mouse.up()
    pg.locator("[data-tv-h='1']").focus()
    x1 = pg.evaluate("document.querySelector('#tvLine').style.width")
    pg.keyboard.press("ArrowRight")
    ok(pg.evaluate("document.querySelector('#tvLine').style.width") != x1, "Strecket går att flytta med tangenterna")
    pg.keyboard.press("ArrowLeft")
    pg.tap("#tvFitOk")
    pg.fill("#tvW", "160")
    pg.evaluate("document.activeElement.blur()")
    pg.wait_for_timeout(200)
    fs = pg.evaluate(GEO)
    ok(near(min(f["y"] for f in fs), 22, 1.5) and not clash(fs) and max(f["x"] + f["w"] for f in fs) <= 82, f"Tavlorna hänger i skala över möbeln i det egna fotot ({[(round(f['x']), round(f['y'])) for f in fs]})")
    pg.reload()
    pg.wait_for_selector("[data-tv-f]")
    pg.wait_for_timeout(300)
    ok(pg.get_attribute("[data-tv-place='foto']", "aria-pressed") == "true" and pg.input_value("#tvW") == "160", "Fotot och måttet finns kvar")
    ok(not pg.errs, f"Inga fel på telefonen ({pg.errs[:2]})")
    c.close()


def lika(b):
    """accessibility in both themes, English, and nothing sent"""
    for light in ("", "localStorage.setItem('rumiq-ljus','kvall');"):
        c = ctx_for(b, 1280, 900, False, light)
        pg = open_page(c)
        pg.click("[data-tv-f='1']")
        pg.click("#tvHangB")
        pg.wait_for_timeout(200)
        pg.add_script_tag(path=str(AXE))
        v = pg.evaluate("async () => (await axe.run('main', { runOnly: ['wcag2a','wcag2aa','wcag21aa'] })).violations.map(v => v.id + ' ' + v.nodes.slice(0, 3).map(n => n.target).join(' '))")
        ok(not v, f"Tillgängligt {'mörkt' if light else 'ljust'} ({v[:3]})")
        c.close()
    c = ctx_for(b, 1280, 900, False, "localStorage.setItem('rumiq-lang', JSON.stringify('en'));", "en-GB")
    pg = open_page(c)
    pg.wait_for_function("document.documentElement.lang === 'en'", timeout=9000)
    pg.click("[data-tv-f='1']")
    pg.click("#tvHangB")
    pg.wait_for_timeout(500)
    left = pg.evaluate("""() => { const out = new Set(), w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const t = w.currentNode.textContent.trim(); if (/[åäö]/i.test(t) && w.currentNode.parentElement.offsetParent) out.add(t.slice(0, 70)); }
      document.querySelectorAll('main [aria-label], main [title], main img[alt]').forEach(e => ['aria-label', 'title', 'alt'].forEach(a => { const t = e.getAttribute(a) || ''; if (/[åäö]/i.test(t)) out.add(a + ': ' + t.slice(0, 70)); })); return [...out]; }""")
    ok(not left, f"Ingen svenska kvar på engelska ({left[:8]})")
    ok("Paint" not in pg.inner_text("h1") and pg.inner_text("h1") != "Tavelväggen", f"Rubriken är på engelska ({pg.inner_text('h1')})")
    c.close()
    src = (ROOT / "assets/js/auth.js").read_text(encoding="utf-8")
    ok('"rumiq-tavla"' in src and '"rumiq-tavla-bild"' in src, "Bilderna läggs undan vid utloggning")
    ok(not [u for u in sent if "supabase" in u or "fal" in u], f"Inget skickas ({sent[:2]})")


with sync_playwright() as p:
    only = sys.argv[1:]
    b = p.chromium.launch()
    for f in (dator, telefon, lika):
        if not only or f.__name__ in only:
            f(b)
    b.close()
print(f"tavla: {n[0] - len(fails)}/{n[0]} ok")
sys.exit(1 if fails else 0)
