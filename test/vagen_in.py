#!/usr/bin/env python3
"""The way in for the real range: from the shop in Shopify to every page.   python3 test/vagen_in.py [hamta|sidor|rum|varianter|bygge]
A made-up Shopify shop (test/_butik.py) with sixteen products that have nothing in common with the examples is fetched with
tools/hamta_produkter.py into a folder of its own. Then the whole site is used with that range and none of the examples:
  hamta   the data: names, texts, variants, measurements, sales, English, the pictures, the looks, what is said to be missing
  sidor   every page on a phone and a computer: no crash, no empty part, no example product left in a text or a picture
  rum     every product in every sample room in Mitt rum, the product page's own pictures, the chat, Svep, search
  varianter  a thing in several colours or sizes: the right words, picture, price, measurements and address, from the filter and the
          search to the cart, and one row for each in the feed and the structured data
  bygge   the built file without the examples, and the addresses the pages get
Nothing is written in the project. A part given on the line runs alone."""
import concurrent.futures, http.server, json, os, re, shutil, socketserver, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "test"), str(ROOT / "tools")]
import _butik  # noqa: E402

PARTS = sys.argv[1:] or ["hamta", "sidor", "rum", "varianter", "bygge"]
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


tmp = Path(tempfile.mkdtemp(prefix="rumiq-in-"))
shop = _butik.Shop()


def fetch(*more):
    env = {**os.environ, "RUMIQ_MODELL": "av"}  # the same pictures on every computer, with or without the model
    r = subprocess.run([sys.executable, str(ROOT / "tools/hamta_produkter.py"), "--adress", shop.url, "--till", str(tmp), *more], capture_output=True, text=True, env=env)
    return r.returncode, r.stdout + r.stderr


def catalog():
    return json.loads(re.search(r"window\.RQ_CATALOG = (\{.*\});", (tmp / "assets/js/katalog.js").read_text(encoding="utf-8"), re.S).group(1))


code, said = fetch()
ok(code == 0, f"[hamta] the importer runs: {said[-300:]}")
K = catalog()
P = {p["handle"]: p for p in K["products"]}


def part_hamta():
    t = "[hamta]"
    ok(len(P) == len(_butik.SHOP), f"{t} every product, over several pages: {len(P)} of {len(_butik.SHOP)}")
    l, m, k = P["golvlampa-nord"], P["ullmatta-fjord"], P["linnekudde-ask"]
    ok(l["short"].startswith("Golvlampa Nord i ") and "Gjord för vardagen" in l["story"] and len(l["use"]) == 2, f"{t} the description becomes short text, story and advice: {l['short'][:40]} | {l['story'][:40]} | {l['use']}")
    ok(l["cat"] == "belysning-atmosfar" and l["rooms"] == ["vardagsrum", "sovrum"] and l.get("featured") and l["collections"] == ["vardagens-favoriter"], f"{t} tags and collections")
    ok(l["size"] == {"w": 32, "h": 148} and m["size"] == {"w": 230, "d": 160} and l["weight"] == "4,2 kg", f"{t} measurements, also in Shopify's own form: {m['size']} {l.get('weight')}")
    ok(l["vinfo"][0]["id"].startswith("gid://shopify/ProductVariant/") and "variants" not in l and l["maker"].startswith("Hemma AB"), f"{t} one variant, with its Shopify number")
    ok(m["variants"] == ["160 × 230", "200 × 300", "250 × 350"] and [v["price"] for v in m["vinfo"]] == [2490, 3990, 5490] and m["vinfo"][2].get("soldOut") and m["price"] == 2490 and m["option"] == "Storlek", f"{t} sizes with prices of their own: {m['vinfo']}")
    ok(k["vinfo"][1].get("pic") == "b2" and k["vinfo"][0].get("pic") == "cut" and len(k["tone"]) == 2 and k["tone"][0] != k["tone"][1], f"{t} a colour has its own picture and dot: {k['vinfo']} {k['tone']}")
    ok(P["korg-sjogras"].get("soldOut") and P["korg-sjogras"].get("detail"), f"{t} sold out, and a picture named detalj")
    ok(l.get("off") and (tmp / "assets/img/p/golvlampa-nord-off-1400.webp").exists(), f"{t} the lamp switched off")
    ok(l["en"] == "Nord floor lamp" and json.loads((tmp / "tools/i18n-add/katalog.json").read_text())["Havre"] == "Oat", f"{t} English from Shopify")
    ok("was" not in m["vinfo"][1] and "lägsta pris" in said, f"{t} a sale without a known lowest price is not shown, and is pointed out")
    ok(P["serveringsbricka-lon"].get("noCut") and "serveringsbricka-lon: saknar en bild på vit" in said and "kruka-gard: saknar taggen kategori" in said, f"{t} what is missing is said")
    ok([x["price"] for x in K.get("giftCard") or []] == [250, 500, 1000] and not any("presentkort" in p["handle"] for p in K["products"]), f"{t} the gift card has its own place and is not among the things: {K.get('giftCard')}")
    ok([x["id"] for x in K["looks"]] == ["mjukt-horn", "lugnt-badrum"] and K["looks"][0]["pic"] and K["looks"][1]["room"] == "badrum", f"{t} looks from collections: {[x['id'] for x in K['looks']]}")
    from PIL import Image
    for h, p in P.items():
        for w in (600, 900, 1400):
            f = tmp / f"assets/img/p/{h}-{w}.webp"
            ok(f.exists() and Image.open(f).width == w and abs(Image.open(f).height / w - 1.25) < 0.02, f"{t} {h}: the main picture in {w}")
        c = Image.open(tmp / f"assets/img/cut/{h}.webp")
        ok(p.get("noCut") or c.convert("RGBA").getchannel("A").getextrema()[0] == 0, f"{t} {h}: a cut-out without its ground")
    # the next day: a real sale. The lowest price of the 30 days before is worked out from what the importer has seen
    prices = tmp / "tools/katalog/priser.json"
    log = json.loads(prices.read_text())
    gid = P["ullmatta-fjord"]["vinfo"][1]["id"]
    log[gid] = [["2026-01-01", 4990.0]]
    prices.write_text(json.dumps(log))
    before = len(shop.asked)
    code2, said2 = fetch()
    v = {p["handle"]: p for p in catalog()["products"]}["ullmatta-fjord"]["vinfo"][1]
    ok(code2 == 0 and v.get("was") == 4990 and v.get("low30") == 4990, f"{t} a sale with its lowest price: {v}")
    ok("0 nya bildfiler" in said2 or "2 nya" in said2 or "4 nya" in said2, f"{t} pictures that have not changed are not made again: {re.findall(r'Klart.*', said2)} ({len(shop.asked) - before} questions)")
    shop.fail = 403
    code3, said3 = fetch()
    shop.fail = None
    ok(code3 != 0 and "403" in said3 and "Traceback" not in said3, f"{t} a no from Shopify is said in plain words: {said3[-160:]}")


# ------------------------------------------------------------------------------------------- the site with that range
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split("?")[0]
        rel = p.lstrip("/")
        if (tmp / rel).is_file():
            self.directory = str(tmp)
        elif p.endswith("/") and p != "/" and not (ROOT / rel / "index.html").exists():
            self.path = "/404.html"
        try:
            super().do_GET()
        finally:
            self.directory = str(ROOT)


class T(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = T(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
U = f"http://127.0.0.1:{srv.server_address[1]}/"
READY = "window.RQ && window.RQ_EARLY && !RQ_EARLY.on"
OLD = json.loads(subprocess.run(["node", "-e", "global.window = global; require(process.argv[1]); console.log(JSON.stringify(RQ.PRODUCTS.map((p) => p.name)))", str(ROOT / "assets/js/data.js")], capture_output=True, text=True).stdout)


def page(b, phone, lang="sv"):
    c = b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1366, "height": 800}, is_mobile=phone, has_touch=phone, service_workers="block")
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    c.add_init_script("window.RQ_CATALOG = " + json.dumps(K) + ";try { localStorage.setItem('rumiq-consent', JSON.stringify({ need: true })); localStorage.setItem('rumiq-lang', '" + lang + "'); sessionStorage.setItem('rumiq-splash-at', String(Date.now())); } catch (e) {}")
    g = c.new_page()
    g.errs, g.gone = [], []
    g.on("response", lambda r: g.gone.append(r.url.split("/assets/")[-1]) if r.status == 404 and "/assets/" in r.url else None)
    g.on("pageerror", lambda e: g.errs.append(str(e)[:160]))
    g.goto(U + "butik/", wait_until="load")
    g.wait_for_function(READY)
    return g


def go(g, r, ms=300):
    g.evaluate("(r) => { location.hash = '#' + r; }", r or "hem")
    g.wait_for_timeout(ms)


LOOK = """(old) => { const m = document.querySelector('main'), t = m.innerText; return { h: ((m.querySelector('h1') || {}).textContent || '').trim(), odd: (t.match(/undefined|NaN|\\[object|\\bnull\\b/g) || []).length, down: /Något gick snett|kunde inte visas/.test(t), len: t.length,
  old: old.filter((x) => t.includes(x)).slice(0, 3), dead: [...m.querySelectorAll('a[href*="produkt-"], a[href*="look-"]')].map((a) => a.getAttribute('href').replace(/^#|\\/$/g, '')).filter((r) => /^produkt-/.test(r) ? !RQ.byHandle(r.slice(8)) : /^look-/.test(r) ? !RQ.LOOKS.some((l) => 'look-' + l.id === r) : false).slice(0, 3),
  over: document.documentElement.scrollWidth - document.documentElement.clientWidth, empty: [...m.querySelectorAll('section')].filter((s) => s.offsetParent && s.querySelector('h2') && s.innerText.trim().length < 60 && !s.querySelector('img,svg,button,a,canvas')).length }; }"""


def part_sidor(b, phone):
    t = f"[sidor {'phone' if phone else 'computer'}]"
    rs = [r for r in ["", *(ROOT / "routes.txt").read_text().split()] if not re.match(r"(produkt-|look-|mitt-rum-)", r)]
    rs += [f"produkt-{h}" for h in P] + ["look-mjukt-horn", "look-lugnt-badrum", "mitt-rum-golvlampa-nord", "mitt-rum-ullmatta-fjord", "frakt", "angra"]
    g = page(b, phone)
    ok(g.evaluate("RQ.PRODUCTS.length") == len(P) and g.evaluate("RQ.byHandle('lysa-keramiklampa')") is None, f"{t} only the new range is there")
    for r in dict.fromkeys(rs):
        g.errs.clear(), g.gone.clear()
        go(g, r)
        v = g.evaluate(LOOK, OLD)
        gone = [x for x in g.gone if re.match(r"img/(p|cut|d|look)/", x)]
        ok(not g.errs and not v["odd"] and not v["down"] and v["len"] > (190 if r in ("kassa", "delad", "tack") else 230) and not v["old"] and not v["dead"] and v["over"] <= 1 and not v["empty"] and not gone,
           f"{t} /{r}: {v['h'][:40]!r}, {v['len']} characters, errors {g.errs[:1]}, odd {v['odd']}, old names {v['old']}, dead links {v['dead']}, over {v['over']}, empty {v['empty']}, missing files {gone[:2]}")
    g.context.close()


def part_rum(b):
    t = "[rum]"
    g = page(b, False)
    go(g, "mitt-rum", 700)
    got = g.evaluate("""async () => { await RQ.loadTools(); const out = []; for (const s of RQ.SAMPLE_ROOMS) for (const p of RQ.PRODUCTS) { if (p.noCut || p.soldOut) continue; let c = null; try { c = RQ.room.compose(s.id, [p.handle]); } catch (e) { out.push([s.id, p.handle, 'fel ' + e.message]); continue; }
        const at = c && c.spots && c.spots[0]; if (!at) { out.push([s.id, p.handle, 'ingen plats']); continue; } out.push([s.id, p.handle, 'ok', RQ.room._kind(p), Math.round(+at.w || 0)]); } return out; }""")
    bad = [x for x in got if x[2].startswith("fel")]
    ok(not bad, f"{t} no product stops a sample room: {bad[:4]}")
    kinds = {x[1]: x[3] for x in got if x[2] == "ok"}
    want = {"golvlampa-nord": "floor", "vaggspegel-rund-60-cm": "wall", "ullmatta-fjord": "rug", "linnekudde-ask": "cushion", "plad-dis": "throw", "vas-ler": "surface", "affisch-skog-50x70": "wall", "gardin-sol-2-pack": "window", "sangklader-moln": "bedding", "taklampa-mane": "wall", "mugg-sten": "surface", "kruka-gard": "floor"}
    ok(all(kinds.get(h) == k for h, k in want.items()), f"{t} everything goes where such a thing goes: {[(h, kinds.get(h), k) for h, k in want.items() if kinds.get(h) != k]}")
    placed = {h: sum(1 for x in got if x[1] == h and x[2] == "ok") for h in want}
    ok(all(v >= 1 for v in placed.values()), f"{t} everything fits in at least one of the rooms: {placed}")
    # the product page: the supplier's other pictures, and a colour that shows its own
    go(g, "produkt-linnekudde-ask", 500)
    pics = g.evaluate("[...document.querySelectorAll('#pgGrid img')].map((i) => i.currentSrc || i.src).map((s) => s.split('/').pop())")
    ok(any("linnekudde-ask-b2-" in x for x in pics), f"{t} the other pictures are in the gallery: {pics}")
    go(g, "produkt-golvlampa-nord", 500)
    ok(g.evaluate("!!document.querySelector('#lightSw')"), f"{t} a lamp with a picture switched off has the switch")
    facts = g.evaluate("document.querySelector('main').textContent")
    ok("4,2 kg" in facts and "Hemma AB" in facts and "148" in facts, f"{t} weight, maker and measurements are on the page")
    # an article, the chat and search speak of the new things
    go(g, "artikel-" + g.evaluate("RQ.ARTICLES[0].slug"), 500)
    ok(g.evaluate("document.querySelectorAll('main .card').length") >= 2, f"{t} an article shows things from the range")
    a = g.evaluate("(() => { const r = RQ.stylistAnswer('Har ni speglar?'); return { t: r.text.join(' '), p: (r.picks || []).map((p) => p.handle) }; })()")
    ok("vaggspegel-rund-60-cm" in a["p"] and "inte just nu" not in a["t"], f"{t} the chat knows that mirrors are sold now: {a}")
    a = g.evaluate("(() => { const r = RQ.stylistAnswer('Har ni soffbord?'); return { t: r.text.join(' '), p: (r.picks || []).map((p) => p.handle) }; })()")
    ok("Soffbord har vi inte" in a["t"] and a["p"], f"{t} and shows things that suit a coffee table: {a}")
    ok(not g.errs, f"{t} no errors: {g.errs[:2]}")
    g.context.close()


CARDS = "(q) => [...document.querySelectorAll(q + ' .card')].map((c) => ({ h: c.querySelector('h3').textContent, pic: c.querySelector('.ph img').getAttribute('src').split('/').pop(), to: c.querySelector('h3 a').getAttribute('href'), price: (c.querySelector('.pprice,.price') || {}).textContent.replace(/\\u00a0/g, ' '), sub: c.querySelector('.sub').textContent, on: c.querySelectorAll('.swatches .on').length }))"


def page_data(build):
    """The products as the build reads them from the page."""
    with sync_playwright() as p:
        b = p.chromium.launch()
        g = page(b, False)
        d = g.evaluate(build.DATA)
        b.close()
    return {x["handle"]: x for x in d["products"]}


def part_varianter(b):
    t = "[varianter]"
    m, k = P["ullmatta-fjord"], P["linnekudde-ask"]
    ok([v.get("size") for v in m["vinfo"]] == [{"w": 230, "d": 160}, {"w": 300, "d": 200}, {"w": 350, "d": 250}], f"{t} every size has measurements of its own, read from its name: {[v.get('size') for v in m['vinfo']]}")
    for phone in (True, False):
        w = f"{t} {'phone' if phone else 'computer'}:"
        g = page(b, phone)
        # the colour filter: the green one, not the picture of the oat one
        g.goto(U + "butik/?tone=gron", wait_until="load")
        g.wait_for_function(READY)
        g.wait_for_timeout(300)
        c = g.evaluate(CARDS, "#results")
        ok([x["h"] for x in c] == ["Linnekudde Ask"] and c[0]["pic"] == "linnekudde-ask-b2-600.webp" and c[0]["to"].endswith("?val=salvia") and c[0]["sub"] == "Salvia" and c[0]["on"] == 1, f"{w} filtered on green, the card is the green cushion: {c}")
        # its + opens the quick view with that colour chosen, and the whole product opens in it
        g.evaluate("document.querySelector('#results .qadd').click()")
        g.wait_for_timeout(300)
        s = g.evaluate("({ add: document.querySelector('#shAdd').dataset.add, pic: document.querySelector('.sh-img img').getAttribute('src').split('/').pop(), on: document.querySelector('[data-shv][aria-checked=true]').textContent, ask: !!document.querySelector('#shAsk') })")
        ok(s == {"add": "linnekudde-ask::1", "pic": "linnekudde-ask-b2-600.webp", "on": "Salvia", "ask": False}, f"{w} the quick view has it chosen: {s}")
        g.evaluate("document.querySelector('#shMore').click()")
        g.wait_for_timeout(600)
        PDP = "({ url: location.search, on: document.querySelector('.swatch-row [aria-checked=true]').textContent, first: document.querySelector('.pg-item img').getAttribute('src').split('/').pop(), bar: document.querySelector('#buybar img').getAttribute('src').split('/').pop(), can: document.querySelector('link[rel=canonical]').href, note: !document.querySelector('#vnote').hidden })"
        d = g.evaluate(PDP)
        ok(d["url"] == "?val=salvia" and d["on"] == "Salvia" and d["first"] == "linnekudde-ask-b2-1400.webp" and d["bar"] == "linnekudde-ask-b2-600.webp" and "?" not in d["can"] and not d["note"], f"{w} the product page starts in that colour: {d}")
        g.evaluate("document.querySelector('#add').click()")
        g.evaluate("document.querySelectorAll('.swatch-row [data-v]')[0].click()")
        g.wait_for_timeout(150)
        d = g.evaluate(PDP)
        ok(d["url"] == "?val=havre" and d["on"] == "Havre" and d["first"] != "linnekudde-ask-b2-1400.webp", f"{w} another colour: address and picture follow: {d}")
        # a size: price, measurements and address; and it is called a size, not a colour
        g.evaluate("RQ.go('produkt-ullmatta-fjord', false, '?val=200-x-300')")
        g.wait_for_timeout(500)
        d = g.evaluate("({ on: document.querySelector('.swatch-row [aria-checked=true]').textContent, dots: document.querySelectorAll('.swatch-row .dotc').length, price: document.querySelector('.pprice').textContent.replace(/\\u00a0/g, ' '), mt: document.querySelector('[data-mt]').textContent, fig: document.querySelector('.szf svg').getAttribute('aria-label') })")
        ok(d["on"] == "200 × 300" and d["price"] == "3 990 kr" and d["mt"] == "200 × 300 cm" and not d["dots"] and "300" in d["fig"], f"{w} the rug opens in the size of the address: {d}")
        g.evaluate("document.querySelectorAll('.swatch-row [data-v]')[0].click()")
        ok(g.evaluate("document.querySelector('[data-mt]').textContent") == "160 × 230 cm" and "230" in g.evaluate("document.querySelector('.szf svg').getAttribute('aria-label')"), f"{w} another size changes the measurements and the figure")
        g.evaluate("document.querySelectorAll('.swatch-row [data-v]')[1].click(); document.querySelector('#add').click()")
        g.wait_for_timeout(300)
        # the cart shows what was chosen, and leads back to it
        g.evaluate("document.querySelector('[data-open-cart]').click()")
        g.wait_for_timeout(300)
        l = g.evaluate("[...document.querySelectorAll('#cart .line')].map((l) => [l.querySelector('img').getAttribute('src').split('/').pop(), l.querySelector('h3 a').getAttribute('href').split('/').pop(), l.querySelector('.v').textContent])")
        ok(l == [["linnekudde-ask-b2-600.webp", "?val=salvia", "Salvia"], ["ullmatta-fjord-600.webp", "?val=200-x-300", "200 × 300"]], f"{w} the cart shows the colour and the size that were chosen: {l}")
        # the search
        g.evaluate("RQ.closeAll(); RQ.openSearch()")
        for q, want in (("grön kudde", ("Linnekudde Ask", "?val=salvia", "349 kr", "Salvia")), ("matta 200x300", ("Ullmatta Fjord", "?val=200-x-300", "3 990 kr", "200 × 300")), ("matta", ("Ullmatta Fjord", "", "Från 2 490 kr", "3 storlekar"))):
            g.fill("#searchInput", q)
            g.wait_for_timeout(350)
            c = [(x["h"], x["to"].split("/")[-1], x["price"], x["sub"]) for x in g.evaluate(CARDS, "#searchRes")]
            ok(c[:1] == [want], f"{w} a search for {q!r} leads to that one: {c[:2]}")
        g.evaluate("RQ.closeAll()")
        # a thing in sizes is asked about by size, here and in the question before several things are put in the cart
        go(g, "kategori-hem-inredning", 400)
        g.evaluate("[...document.querySelectorAll('.card')].find((c) => /Fjord/.test(c.textContent)).querySelector('.qadd').click()")
        g.wait_for_timeout(300)
        s = g.evaluate("({ q: document.querySelector('#shAsk').textContent, dots: document.querySelectorAll('.sh-v i').length, off: [...document.querySelectorAll('[data-shv]')].map((x) => x.disabled) })")
        g.evaluate("document.querySelector('#shAdd').click()")
        s["first"] = g.evaluate("document.querySelector('#shAsk').textContent")
        g.evaluate("document.querySelectorAll('[data-shv]')[1].click()")
        s["price"] = g.evaluate("document.querySelector('.sh-price').textContent").replace("\u00a0", " ")
        ok(s == {"q": "Vilken storlek vill du ha?", "dots": 0, "off": [False, False, True], "first": "Välj en storlek först.", "price": "3 990 kr"}, f"{w} the quick view asks for a size, says which is sold out and shows its price: {s}")
        g.evaluate("RQ.sheet.hide()")
        g.evaluate("async () => { await RQ.loadTools(); RQ.shop._cart.length = 0; RQ.addMany(['ullmatta-fjord', 'linnekudde-ask'], null); }")
        g.wait_for_timeout(300)
        v = g.evaluate("({ q: document.querySelector('#varTitle').textContent, lead: document.querySelector('#varList').parentElement.querySelector('.lead').textContent, off: document.querySelectorAll('#varList [data-v]:disabled').length })")
        ok(v == {"q": "Vilken vill du ha?", "lead": "De finns i flera varianter. Välj den du vill ha på var och en.", "off": 1}, f"{w} several things at once, one in sizes and one in colours: {v}")
        ok(not g.errs, f"{w} no errors: {g.errs[:2]}")
        g.context.close()
    # a colour that is sold out is not offered to someone who looks for that colour
    g = page(b, True)
    r = g.evaluate("(() => { const p = RQ.byHandle('linnekudde-ask'), was = RQ.colours(p); p.vinfo[1].soldOut = true; const now = RQ.colours(p); p.vinfo[1].soldOut = false; return [was, now]; })()")
    ok("gron" in r[0] and "gron" not in r[1], f"{t} green is sold out: the cushion is not among the green things: {r}")
    g.context.close()


def part_bygge():
    t = "[bygge]"
    import build
    build.CATALOG = tmp / "assets/js/katalog.js"
    js = build.data_js()
    ok("lysa-keramiklampa" not in js.split("PRODUCTS=[")[1][:400] and "Lysa keramiklampa" not in js and "Golvlampa Nord" in js, f"{t} the examples are left out of the built file")
    rs = build.routes()
    ok("produkt-golvlampa-nord" in rs and "mitt-rum-golvlampa-nord" in rs and "look-mjukt-horn" in rs and not any("lysa-keramiklampa" in r or r == "look-mjuk-kvall" for r in rs) and "butik" in rs, f"{t} the addresses follow the range")
    f = tmp / "__prov.js"
    f.write_text("global.window = global;\n" + js + "\nconsole.log(RQ.PRODUCTS.length, RQ.CATALOG_SOURCE, RQ.LOOKS.length);", encoding="utf-8")
    r = subprocess.run(["node", str(f)], capture_output=True, text=True)
    ok(r.stdout.split() == [str(len(P)), "shopify", "2"], f"{t} the built file runs: {r.stdout} {r.stderr[-200:]}")
    # the feed and the structured data: each colour and size with its own price, picture and address
    g = page_data(build)
    f = dict(openDays=30, freeFrom=799, pickup=49, home=89, minDays=4, maxDays=7, deliveryConfirmed=False)
    was, build.LAUNCH = build.LAUNCH, True
    ld = build.ld_product(g["ullmatta-fjord"], {"name": "Hem & inredning"}, f)
    one = build.ld_product(g["vas-ler"], {"name": "Hem & inredning"}, f)
    build.LAUNCH = was
    hv = ld.get("hasVariant", [])
    ok(ld["@type"] == "ProductGroup" and [v["offers"]["price"] for v in hv] == ["2490.00", "3990.00", "5490.00"] and [v["size"] for v in hv] == ["160 × 230", "200 × 300", "250 × 350"] and hv[1]["offers"]["url"].endswith("produkt-ullmatta-fjord/?val=200-x-300") and "OutOfStock" in hv[2]["offers"]["availability"] and "InStock" in hv[1]["offers"]["availability"], f"{t} structured data: one variant for each size: {json.dumps(ld, ensure_ascii=False)[:300]}")
    ok(one["@type"] == "Product" and one["offers"]["price"] == "449.00", f"{t} a thing in one kind stays one product")
    rows = [q for p in g.values() for q in (build.picks_of(p) or [p])]
    ok(len(rows) == len(P) + 3 and [q["pick"]["pic"] for q in rows if q["handle"] == "linnekudde-ask"][1].endswith("linnekudde-ask-b2-1400.webp"), f"{t} the feed has a row for each colour and size: {len(rows)}")
    # a category without a single thing: no page, no line in any menu
    shell = (ROOT / "tools/shell.html").read_text(encoding="utf-8")
    ok(build.menus(shell) == shell and "kategori-uteliv" in rs, f"{t} every category has something: the menus are whole {build.EMPTY}")
    less = dict(K, products=[p for p in K["products"] if p["handle"] != "kruka-gard"])
    build.CATALOG, build.ROUTES = tmp / "mindre.js", None
    build.CATALOG.write_text("window.RQ_CATALOG = " + json.dumps(less, ensure_ascii=False) + ";", encoding="utf-8")
    m = build.menus(shell)
    ok("kategori-uteliv" not in build.routes() and "kategori-uteliv" not in m and "kategori-badrum-valmaende" in m and m.count("<li>") == shell.count("<li>") - 1 and m.count("<a ") == shell.count("<a ") - 2, f"{t} an empty category leaves the menus: {build.EMPTY}")


if "hamta" in PARTS:
    part_hamta()
if "bygge" in PARTS:
    part_bygge()
if {"sidor", "rum", "varianter"} & set(PARTS):
    def run(job):
        with sync_playwright() as p:
            b = p.chromium.launch()
            job(b)
            b.close()
    jobs = ([lambda b: part_sidor(b, True), lambda b: part_sidor(b, False)] if "sidor" in PARTS else []) + ([part_rum] if "rum" in PARTS else []) + ([part_varianter] if "varianter" in PARTS else [])
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for f in [pool.submit(run, j) for j in jobs]:
            f.result()
shutil.rmtree(tmp, ignore_errors=True)
print(f"vagen_in: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
