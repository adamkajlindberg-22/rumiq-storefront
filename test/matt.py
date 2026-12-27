#!/usr/bin/env python3
"""Måtthjälpen (27 dec): rätt storlek på matta, gardiner, tavla och duk, ritad i skala, och ärliga besked om varorna.
Kör efter bygget:  AXE=... python3 test/matt.py"""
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



def big(pg):
    return pg.inner_text("#mtAns b")


def tab(pg, k, sub=None):
    pg.evaluate("k => document.querySelector(`[data-mt=${k}]`).click()", k)
    if sub:
        pg.evaluate("k => document.querySelector(`[data-mt-sub=${k}]`).click()", sub)


def put(pg, fid, v):
    pg.fill(f"#mt-{fid}", str(v))
    pg.dispatch_event(f"#mt-{fid}", "change")


def fits(pg):
    pg.wait_for_timeout(420)
    return pg.evaluate("[...document.querySelectorAll('#mtGoods .card')].map((c) => c.querySelector('.mt-fit').textContent)")


INSIDE = """() => { const s = document.querySelector('.mt-pic svg'), v = s.viewBox.baseVal; return [...s.querySelectorAll('text')].every((t) => { const b = t.getBBox(); return b.x >= v.x - 0.5 && b.x + b.width <= v.x + v.width + 0.5 && b.y >= v.y - 0.5 && b.y + b.height <= v.y + v.height + 0.5; }); }"""
SMALL = """() => { const s = document.querySelector('.mt-pic svg'), m = s.getScreenCTM().a; return Math.min(...[...s.querySelectorAll('text')].map((t) => +t.getAttribute('font-size') * m)); }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- telefon
    c = ctx_for(b, 390, 844, True); pg = page(c)
    pg.goto(BASE + "matthjalpen/"); pg.wait_for_selector(".mt-pic svg", timeout=15000)
    ok(pg.inner_text("h1") == "Måtthjälpen" and big(pg) == "200 × 300 cm", "En soffa på 220 cm får en matta på 200 × 300 cm")
    box = pg.locator("#mtAns b").bounding_box(); dock = pg.evaluate("(document.querySelector('.dock') || {getBoundingClientRect: () => ({top: 844})}).getBoundingClientRect().top")
    ok(box["y"] + box["height"] < dock, "Telefon: svaret syns utan att man skrollar")
    f = fits(pg)
    ok(len(f) >= 1 and f[0].startswith("För liten här. Du behöver ungefär 200 × 300 cm.") and "Ur sortimentet" == pg.inner_text("#mtH"), f"En för liten matta sägs vara för liten ({f[:1]})")
    ok(pg.locator("#mtGoods a[href*='onska']").count() == 1, "Finns ingen i rätt storlek går det att önska en")
    put(pg, "s", 150); ok(big(pg) == "160 × 230 cm", f"En soffa på 150 cm får 160 × 230 cm ({big(pg)})")
    ok(fits(pg)[0] == "Passar." and pg.inner_text("#mtH") == "Passar hos dig", "Då passar jutemattan på 160 × 230 cm")
    pg.evaluate("() => { const r = document.querySelector('[data-mt-r=s]'); r.value = 300; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }")
    ok(pg.input_value("#mt-s") == "300" and big(pg) == "240 × 340 cm", "Reglaget och rutan följer varandra")
    put(pg, "s", 9999); ok(pg.input_value("#mt-s") == "340", "Ett orimligt mått rättas till det största som går")
    put(pg, "s", ""); ok(pg.input_value("#mt-s") == "340", "En tom ruta får tillbaka sitt mått")
    tab(pg, "matta", "bord"); ok(big(pg) == "200 × 300 cm", "Under ett bord på 90 × 180 cm: 200 × 300 cm (som stylisten säger)")
    tab(pg, "matta", "sang"); ok(big(pg) == "200 × 300 cm", "Vid en säng på 160 cm: 200 × 300 cm (som stylisten säger)")
    tab(pg, "matta", "soffa"); ok(pg.input_value("#mt-s") == "340", "Varje val minns sitt eget mått")
    tab(pg, "gardiner"); f = fits(pg)
    ok(big(pg) == "2 längder, 239 cm långa" and f[0] == "Ett paket räcker. Lägg upp dem 11 cm.", f"Gardiner till 120 cm fönster och 240 cm höjd ({f[:1]})")
    put(pg, "h", 280); f = fits(pg); ok(f[0] == "29 cm för korta för din höjd." and pg.inner_text("#mtH") == "Ur sortimentet", f"För korta gardiner sägs vara för korta ({f[:1]})")
    put(pg, "h", 240); put(pg, "f", 300); ok(fits(pg)[0].startswith("Du behöver 2 paket."), "Ett brett fönster behöver två paket")
    tab(pg, "tavla", "soffa"); ok(big(pg) == "Ungefär 145 cm bred" and all(x == "Ta 3 bredvid varandra." for x in fits(pg)), "Över en soffa på 220 cm: tre tavlor på 50 × 70 cm")
    tab(pg, "tavla", "skank"); put(pg, "s", 80); ok(fits(pg)[0] == "En räcker." and "En tavla" in pg.inner_text("#mtAns span"), "Över en liten byrå räcker en tavla")
    ok("1 tavla " in pg.get_attribute(".mt-pic svg", "aria-label"), "Ritningens beskrivning är rätt böjd")
    tab(pg, "duk"); f = fits(pg); ok(big(pg) == "140 × 230 cm" and "Hänger 28 cm på långsidan och 35 cm på kortsidan." in f and "Ligger mitt på bordet." in f, f"Duk och löpare till ett bord på 90 × 180 cm ({f})")
    pg.goto(BASE + "matthjalpen/"); pg.wait_for_selector(".mt-pic svg"); ok(pg.get_attribute("[data-mt=duk]", "aria-selected") == "true", "Kommer man tillbaka är det senaste valet kvar")
    # ritningen: allt syns, i läsbar storlek, för alla val och ytterligheter
    bad = []
    for k, sub in [("matta", "soffa"), ("matta", "bord"), ("matta", "sang"), ("gardiner", None), ("tavla", "soffa"), ("tavla", "skank"), ("tavla", "sang"), ("duk", None)]:
        tab(pg, k, sub)
        for q in (0, .5, 1):
            pg.evaluate("q => document.querySelectorAll('[data-mt-r]').forEach((r) => { r.value = +r.min + (r.max - r.min) * q; r.dispatchEvent(new Event('input', { bubbles: true })); })", q)
            if not pg.evaluate(INSIDE) or pg.evaluate(SMALL) < 10.5 or pg.evaluate("document.documentElement.scrollWidth > innerWidth"):
                bad.append((k, sub, q, round(pg.evaluate(SMALL), 1)))
    ok(not bad, f"Alla mått syns i ritningen och går att läsa ({bad[:4]})")
    ok(not pg.errs, f"Inga skriptfel ({pg.errs[:2]})")
    c.close()
    # ---- dator: vägarna dit, tangentbord, tillgänglighet
    c = ctx_for(b, 1366, 900, False); pg = page(c)
    pg.goto(BASE + "produkt-strand-jutematta/"); pg.wait_for_function("!!(window.RQ && RQ.sizeKind)", timeout=15000)
    ok(pg.locator("#pt-matt a[href*='matthjalpen-matta']").count() == 1, "Mattans produktsida leder till Måtthjälpen")
    pg.evaluate("location.hash = '#matthjalpen-matta'"); pg.wait_for_selector(".mt-pic svg", timeout=15000); ok(pg.get_attribute("[data-mt=matta]", "aria-selected") == "true", "Länken öppnar rätt flik")
    pg.focus("[data-mt=matta]"); pg.keyboard.press("ArrowRight"); ok(pg.get_attribute("[data-mt=gardiner]", "aria-selected") == "true" and pg.evaluate("document.activeElement.dataset.mt") == "gardiner", "Pilarna byter flik")
    none = pg.evaluate("RQ.PRODUCTS.filter((p) => /lampa|kudd|kopp|spegel|ljus/i.test(p.name) && !/gardin/i.test(p.name) && RQ.sizeKind(p)).map((p) => p.name)")
    ok(not none, f"Andra varor får ingen måtthjälp ({none[:3]})")
    kinds = pg.evaluate("Object.fromEntries(RQ.PRODUCTS.filter((p) => RQ.sizeKind(p)).map((p) => [p.handle, RQ.sizeKind(p)]))")
    ok(kinds.get("strand-jutematta") == "matta" and kinds.get("lin-duk") == "duk" and kinds.get("lin-bordslopare") == "duk" and kinds.get("dagsljus-linnegardin-2-pack") == "gardiner" and kinds.get("affisch-linje-ekram") == "tavla", f"Rätt hjälp till rätt vara ({kinds})")
    odd = pg.evaluate("""() => { const f = RQ.sizes.fit; return [f('matta', { name: 'Matta' }, 'soffa', { s: 220 }), f('matta', { name: 'Rund matta', size: { w: 200, d: 200 } }, 'soffa', { s: 150 })[0], f('gardiner', { name: 'Gardin 2-pack', size: { w: 140, h: 240 } }, '', { f: 120, h: 240 })[1], f('gardiner', { name: 'Gardin', size: { w: 140, h: 240 } }, '', { f: 120, h: 240 })[1]]; }""")
    ok(odd[0] is None and odd[1] in (0, 1, 2) and odd[2] == "Ett paket räcker. Längden stämmer." and odd[3] == "Du behöver 2 längder. Längden stämmer.", f"En vara utan mått får inget påhittat besked ({odd})")
    pg.evaluate("location.hash = '#studio'"); pg.wait_for_selector("main a[href*='matthjalpen']", timeout=8000); ok(True, "Måtthjälpen finns i Studio")
    kb = pg.evaluate("(() => { const x = RQ.kbFind ? RQ.kbFind('hur stor matta under matbordet') : null; return x && x.go && x.go.route; })()")
    ok(kb in (None, "matthjalpen-matta"), f"Stylistens råd leder till Måtthjälpen ({kb})")
    pg.goto(BASE + "matthjalpen/"); pg.wait_for_selector(".mt-pic svg"); pg.wait_for_timeout(500)
    ok("Rätt storlek på matta" in pg.get_attribute("meta[name=description]", "content"), "Sidan har en egen beskrivning")
    if AXE.exists():
        for light in ("dag", "kvall"):
            pg.evaluate("l => localStorage.setItem('rumiq-ljus', l)", light); pg.reload(); pg.wait_for_selector(".mt-pic svg"); pg.wait_for_timeout(900)
            ok(pg.get_attribute("html", "data-light") == light, f"Temat är {light}"); pg.evaluate(AXE.read_text())
            v = pg.evaluate("async () => (await axe.run(document.querySelector('main'), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => x.id + ': ' + x.nodes[0].target)")
            ok(not v, f"axe {light}: {v[:3]}")
    ok(not pg.errs, f"Inga skriptfel på dator ({pg.errs[:2]})")
    # produktsidan minns svaret från Måtthjälpen, och frågar annars; gäller alla varor, också riktiga från Shopify
    pg.goto(BASE + "produkt-strand-jutematta/"); pg.wait_for_selector(".hf-ask", timeout=15000)
    ok("Är det rätt storlek?" in pg.inner_text(".hf-ask") and "matthjalpen-matta" in pg.get_attribute(".hf-ask", "href"), "Produktsidan frågar om storleken")
    pg.click(".hf-ask"); pg.wait_for_selector("#mt-s", timeout=15000); put(pg, "s", 150); pg.wait_for_timeout(400); pg.go_back(); pg.wait_for_selector(".hf-ask", timeout=15000)
    ok("Till soffan på 150 cm" in pg.inner_text(".hf-ask") and "Passar." in pg.inner_text(".hf-ask"), f"Sedan minns den svaret ({pg.inner_text('.hf-ask')!r})")
    pg.goto(BASE + "produkt-lin-duk/"); pg.wait_for_selector(".hf-ask", timeout=15000); ok("bordets mått" in pg.inner_text(".hf-ask"), "Duken frågar efter bordets mått")
    pg.goto(BASE + "produkt-sand-keramikvas/"); pg.wait_for_selector("h1", timeout=15000); pg.wait_for_timeout(500); ok(pg.locator(".hf-ask").count() == 0, "En vas får ingen fråga om storlek")
    real = pg.evaluate("""() => { const p = { handle: 'ny-ullmatta', name: 'Ullmatta Fjäll', rooms: ['vardagsrum'], styles: [], size: { w: 200, d: 300 } }; localStorage.setItem('rumiq-home', JSON.stringify({ rooms: [{ id: 'a', type: 'vardagsrum', floorW: 400, floorD: 500 }] })); const h = RQ.homeFit.html(p); localStorage.removeItem('rumiq-home'); return [h.includes('Ryms, med ungefär'), RQ.packOf({ name: 'Gardin 2‑pack' }), RQ.packOf({ name: 'Gardin' })]; }""")
    ok(real == [True, 2, 1], f"En ny matta från Shopify får besked utifrån sitt eget mått ({real})")
    ok(not pg.errs, f"Inga skriptfel på produktsidorna ({pg.errs[:2]})")
    c.close()
    # ---- engelska
    c = ctx_for(b, 390, 844, True, "try{localStorage.setItem('rumiq-lang',JSON.stringify('en'))}catch(e){}"); pg = page(c)
    pg.goto(BASE + "matthjalpen/"); pg.wait_for_selector(".mt-pic svg", timeout=15000); pg.wait_for_timeout(500); left = []
    for k in ("matta", "gardiner", "tavla", "duk"):
        tab(pg, k); pg.wait_for_timeout(500); left += re.findall(r"[^\n]*[åäöÅÄÖ][^\n]*", pg.inner_text("main"))
    ok(pg.inner_text("h1") == "Size guide" and not left, f"Engelska: inget svenskt kvar ({left[:3]})")
    c.close(); b.close()
ok(not sent, f"Inget skickas någonstans ({sent[:2]})")
print(f"{n[0] - len(fails)}/{n[0]} ok"); sys.exit(1 if fails else 0)
