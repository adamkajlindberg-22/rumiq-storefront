#!/usr/bin/env python3
"""The way in for the real range: from the shop in Shopify to every page.   python3 test/vagen_in.py [hamta|sidor|rum|storlek|ai|svep|varianter|produkt|chatt|matt|looks|profil|bygge]
A made-up Shopify shop (test/_butik.py) with sixteen products that have nothing in common with the examples is fetched with
tools/hamta_produkter.py into a folder of its own. Then the whole site is used with that range and none of the examples:
  hamta   the data: names, texts, variants, measurements, sales, English, the pictures, the looks, what is said to be missing
  sidor   every page on a phone and a computer: no crash, no empty part, no example product left in a text or a picture
  rum     every product in every sample room in Mitt rum, the product page's own pictures, the chat, Svep, search
  storlek the size and the colour the customer chose, in Mitt rum: from the product page into the room, drawn as big as it is, with its own
          picture and price, under the furniture, and dragged by the finger
  varianter  a thing in several colours or sizes: the right words, picture, price, measurements and address, from the filter and the
          search to the cart, and one row for each in the feed and the structured data
  produkt the product page: a size that is sold out can be looked at and asked for, measurements that say what they are, the thing
          itself to scale, facts from Shopify, and reviews only when they are known to come from buyers
  chatt   the chat and Hitta rätt: what is true of the real things (size, price, stock, material, the maker's own care advice), a plain no
          to what is not there, sold-out things said and never summed, and an earlier conversation opened again on a product page
  matt    the size guide, the gallery wall and Måla väggen: every size of a thing is judged, the one that fits is shown and priced, round
          tables, a print in several sizes sold without a frame, and only what is in stock beside a wall colour
  looks   a look in the sizes and colours the customer chose, its sum and discount when something has sold out, saved looks, the moodboard,
          the rooms and collections without a single zero, and the empty cart
  profil  a room in the profile: the sizes that were chosen, what has sold out since, and what is added from the suggestions
  bygge   the built file without the examples, and the addresses the pages get
Nothing is written in the project. A part given on the line runs alone."""
import concurrent.futures, http.server, json, os, re, shutil, socketserver, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "test"), str(ROOT / "tools")]
import _butik  # noqa: E402

PARTS = sys.argv[1:] or ["hamta", "sidor", "rum", "storlek", "ai", "svep", "varianter", "produkt", "chatt", "matt", "looks", "profil", "listor", "bygge"]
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
SAID = said
ok(code == 0, f"[hamta] the importer runs: {said[-300:]}")
K = catalog()
P = {p["handle"]: p for p in K["products"]}


def part_hamta():
    t = "[hamta]"
    ok(K.get("categories") == {"belysning-atmosfar": "Lampor och ljus, valda ett i taget."} and "kategori-finns-inte" in SAID, f"{t} the text of a category comes from its collection, and a wrong address is said: {K.get('categories')}")
    ok(len(P) == len(_butik.SHOP), f"{t} every product, over several pages: {len(P)} of {len(_butik.SHOP)}")
    l, m, k = P["golvlampa-nord"], P["ullmatta-fjord"], P["linnekudde-ask"]
    ok(l["short"].startswith("Golvlampa Nord i ") and "Gjord för vardagen" in l["story"] and len(l["use"]) == 2, f"{t} the description becomes short text, story and advice: {l['short'][:40]} | {l['story'][:40]} | {l['use']}")
    ok(l["cat"] == "belysning-atmosfar" and l["rooms"] == ["vardagsrum", "sovrum"] and l.get("featured") and l["collections"] == ["vardagens-favoriter"], f"{t} tags and collections")
    ok(l["size"] == {"w": 32, "h": 148} and m["size"] == {"w": 230, "d": 160} and l["weight"] == "4,2 kg", f"{t} measurements, also in Shopify's own form: {m['size']} {l.get('weight')}")
    ok(l["vinfo"][0]["id"].startswith("gid://shopify/ProductVariant/") and "variants" not in l and l["maker"].startswith("Hemma AB"), f"{t} one variant, with its Shopify number")
    ok(m["variants"] == ["160 × 230", "200 × 300", "250 × 350"] and [v["price"] for v in m["vinfo"]] == [2490, 3990, 5490] and m["vinfo"][2].get("soldOut") and m["price"] == 2490 and m["option"] == "Storlek", f"{t} sizes with prices of their own: {m['vinfo']}")
    ok(k["vinfo"][1].get("cut") == "v1" and not k["vinfo"][0].get("cut") and (tmp / "assets/img/cut/linnekudde-ask-v1.webp").exists(), f"{t} a colour with a picture on white has its own cut-out for the room: {k['vinfo']}")
    ok(k["vinfo"][1].get("pic") == "b2" and k["vinfo"][0].get("pic") == "cut" and len(k["tone"]) == 2 and k["tone"][0] != k["tone"][1], f"{t} a colour has its own picture and dot: {k['vinfo']} {k['tone']}")
    ok(P["korg-sjogras"].get("soldOut") and P["korg-sjogras"].get("detail"), f"{t} sold out, and a picture named detalj")
    ok(l.get("off") and (tmp / "assets/img/p/golvlampa-nord-off-1400.webp").exists(), f"{t} the lamp switched off")
    ok(l["en"] == "Nord floor lamp" and json.loads((tmp / "tools/i18n-add/katalog.json").read_text())["Havre"] == "Oat", f"{t} English from Shopify")
    ok(l.get("facts") == [["Sockel", "E27"], ["Ljuskälla", "Ingår inte"], ["Kabel", "180 cm, svart"]] and json.loads((tmp / "tools/i18n-add/katalog.json").read_text())["Ingår inte"] == "Not included" and "facts" not in m, f"{t} more facts, one on each line, also in English: {l.get('facts')}")
    ok(l.get("rating") == {"v": 4.6, "n": 23} and "rating" not in m, f"{t} the review app's average and number: {l.get('rating')}")
    ok("affisch-skog-50x70: är en affisch eller tavla utan uppgift om ram" in said, f"{t} a print that does not say whether the frame is included is pointed out")
    ok("taklampa-mane: är en lampa utan uppgift om sockel" in said and "golvlampa-nord: är en lampa" not in said, f"{t} a lamp without its socket is pointed out")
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
    c.add_init_script("window.RQ_CATALOG = " + json.dumps(K) + ";try { localStorage.setItem('rumiq-consent', JSON.stringify({ need: true })); localStorage.setItem('rumiq-lang', JSON.stringify('" + lang + "')); sessionStorage.setItem('rumiq-splash-at', String(Date.now())); } catch (e) {}")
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
  old: old.filter((x) => t.includes(x)).slice(0, 3), dead: [...m.querySelectorAll('a[href*="produkt-"], a[href*="look-"]')].map((a) => a.getAttribute('href').replace(/[/]?[?].*$/, '').replace(/^#|\\/$/g, '')).filter((r) => /^produkt-/.test(r) ? !RQ.byHandle(r.slice(8)) : /^look-/.test(r) ? !RQ.LOOKS.some((l) => 'look-' + l.id === r) : false).slice(0, 3),
  zero: (t.match(/(^|[^\\d,.])0[\\u00a0 ](kr|sak|saker|produkt|produkter)\\b/gm) || []).concat(t.includes('Inget matchar dina filter') ? ['filter'] : []),
  over: document.documentElement.scrollWidth - document.documentElement.clientWidth, empty: [...m.querySelectorAll('section')].filter((s) => s.offsetParent && s.querySelector('h2') && s.innerText.trim().length < 60 && !s.querySelector('img,svg,button,a,canvas')).length }; }"""


def part_sidor(b, phone):
    t = f"[sidor {'phone' if phone else 'computer'}]"
    rs = [r for r in ["", *(ROOT / "routes.txt").read_text().split()] if not re.match(r"(produkt-|look-|mitt-rum-)", r)]
    rs += [f"produkt-{h}" for h in P] + ["look-mjukt-horn", "look-lugnt-badrum", "mitt-rum-golvlampa-nord", "mitt-rum-ullmatta-fjord", "frakt", "angra"]
    g = page(b, phone)
    ok(g.evaluate("RQ.PRODUCTS.length") == len(P) and g.evaluate("RQ.byHandle('lysa-keramiklampa')") is None, f"{t} only the new range is there")
    # what the site says itself must be true of the new range too: no text about the example things, no table laid with what is not sold (1 jan 2027)
    for c in g.evaluate("RQ.CATEGORIES.map((c) => c.id)"):
        go(g, "kategori-" + c)
        lead = g.evaluate("(document.querySelector('.page-head .lead') || {}).textContent || ''")
        ok(lead and not re.search(r"(?i)jute|opalglas|ullbland|stengods|våffel|mässing|i Sverige|räffl|\d+ × \d+|ekram|filt\b|flätad|terrakotta|stål|sladdlös|\blin\b|bomull", lead), f"{t} kategori-{c}: the text is true of the real range: {lead!r}")
        ok(not (c == "belysning-atmosfar") or lead == "Lampor och ljus, valda ett i taget.", f"{t} kategori-{c}: your own text from Shopify: {lead!r}")
        ok(g.evaluate("!document.querySelector('#dk')"), f"{t} kategori-{c}: no film with things that are not sold")
    go(g, "", 500)
    ok(g.evaluate("!document.querySelector('.hduk')"), f"{t} the start page does not invite to a table that is not sold")
    for r in dict.fromkeys(rs):
        g.errs.clear(), g.gone.clear()
        go(g, r)
        v = g.evaluate(LOOK, OLD)
        gone = [x for x in g.gone if re.match(r"img/(p|cut|d|look)/", x)]
        ok(not g.errs and not v["odd"] and not v["down"] and v["len"] > (190 if r in ("kassa", "delad", "tack") else 230) and not v["old"] and not v["dead"] and v["over"] <= 1 and not v["empty"] and not (v["zero"] and r != "studio-plus") and not gone,
           f"{t} /{r}: {v['h'][:40]!r}, {v['len']} characters, errors {g.errs[:1]}, odd {v['odd']}, old names {v['old']}, dead links {v['dead']}, over {v['over']}, zeros {v['zero']}, empty {v['empty']}, missing files {gone[:2]}")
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


ROOM = "async ([k, f]) => { const im = new Image(); await new Promise((r) => { im.onload = r; im.src = 'assets/img/rum/' + f + '-1600.webp'; }); await RQ.loadTools(); await RQ.room.saveImage(im, { sample: true, map: k, type: k, name: k }); RQ.room.saveScene([]); }"
SC = "RQ.room.scene().map((i) => ({ h: i.h, v: i.v || 0, x: i.x, y: i.y, w: i.w, sy: i.sy || 1, real: !!i.real }))"
# the floor a rug covers in the picture of the room: what differs from the empty room, in thousandths of the picture
AREA = "async (v) => { const px = async () => { const c = await RQ.room.picture(400), x = c.getContext('2d'); return [c.width, c.height, x.getImageData(0, 0, c.width, c.height).data]; }; RQ.room.saveScene([]); const a = await px(); RQ.room.add('ullmatta-fjord', true, v); const b = await px(); let n = 0, low = 0; for (let i = 0; i < a[2].length; i += 4) if (Math.abs(a[2][i] - b[2][i]) + Math.abs(a[2][i + 1] - b[2][i + 1]) + Math.abs(a[2][i + 2] - b[2][i + 2]) > 24) { n++; if (i / 4 / a[0] < a[1] * 0.5) low++; } return [Math.round(n / a[0] / a[1] * 1000), low]; }"


def part_storlek(b):
    t = "[storlek]"
    for phone in (False, True):
        w = "phone" if phone else "computer"
        g = page(b, phone)
        go(g, "butik", 400)
        g.evaluate(ROOM, ["vardagsrum", "vardagsrum-tomt"])
        # from the product page: the size and the colour that are chosen there
        for h, choice, v in (("ullmatta-fjord", "200-x-300", 1), ("linnekudde-ask", "salvia", 1)):
            g.evaluate("([r, q]) => RQ.go(r, false, q)", ["produkt-" + h, "?val=" + choice])
            g.wait_for_selector(".pinroom, .roomcta a, a[href*='mitt-rum-']", state="attached")
            g.wait_for_timeout(500)
            to = g.evaluate("[...document.querySelectorAll('main a[href*=\"mitt-rum-\"]')].map((a) => a.getAttribute('href')).filter((x) => x.includes('" + h + "'))")
            ok(to and all("val=" + choice in x for x in to), f"{t} {w} {h}: Prova i Mitt rum carries the choice: {to}")
            g.evaluate("([r, q]) => RQ.go(r, false, q)", ["mitt-rum-" + h, "?val=" + choice])
            g.wait_for_function("(h) => RQ.room.inScene(h)", arg=h, timeout=15000)
            g.wait_for_timeout(500)
            it = [i for i in g.evaluate(SC) if i["h"] == h][0]
            ok(it["v"] == v and it["real"] and "val=" not in g.url, f"{t} {w} {h}: the chosen one stands in the room, once: {it} {g.url[-40:]}")
        d = g.evaluate("(() => ({ sum: document.querySelector('#plSum b, #rmBarSum') ? document.querySelector('#plSum b, #rmBarSum').textContent.replace(/\\D/g, '') : '', li: [...document.querySelectorAll('#plList li')].map((l) => l.textContent), cut: [...document.querySelectorAll('.rm-item.k-cushion img')].map((i) => i.getAttribute('src').split('/').pop()), tint: document.querySelectorAll('.rm-item.k-cushion .rm-tint').length }))()")
        ok(d["sum"] == str(3990 + 349), f"{t} {w}: the sum is the chosen size's price: {d['sum']}")
        ok(any("200 × 300" in x for x in d["li"]), f"{t} {w}: the list says which size: {d['li']}")
        ok(d["cut"] == ["linnekudde-ask-v1.webp"] and not d["tint"], f"{t} {w}: the colour has its own cut-out, no colour laid on another: {d['cut']} {d['tint']}")
        # another photo: the choices stay
        g.evaluate("async () => { const im = new Image(); await new Promise((r) => { im.onload = r; im.src = 'assets/img/rum/hall-1600.webp'; }); await RQ.room.saveImage(im, { sample: true, map: 'hall', type: 'hall', name: 'hall' }); }")
        ok({i["h"]: i["v"] for i in g.evaluate(SC)} == {"ullmatta-fjord": 1, "linnekudde-ask": 1}, f"{t} {w}: a new room keeps the size and the colour: {g.evaluate(SC)}")
        ok(not g.errs, f"{t} {w}: no errors: {g.errs[:2]}")
        g.context.close()
    # a size that is sold out can be looked at in the room, but is not in the sum or the cart, and the customer is told
    for lang in ("sv", "en"):
        g = page(b, False, lang)
        go(g, "butik", 400)
        g.evaluate(ROOM, ["vardagsrum", "vardagsrum-tomt"])
        g.evaluate("(() => { RQ.room.add('ullmatta-fjord', true, 2); RQ.room.add('linnekudde-ask', true, 1); RQ.room.add('plad-dis', true); RQ.room.setWay('place'); RQ.go('mitt-rum', false); })()")
        g.wait_for_selector("#plSum b", timeout=15000)
        g.wait_for_timeout(500)
        d = g.evaluate("[document.querySelector('#plSum').textContent, document.querySelector('#plBuyKr').textContent, document.querySelector('#plList li').textContent].map((x) => x.replace(/\\u00a0/g, ' '))")
        ok(all(re.search(r"1[ ,]148 kr", x) for x in d[:2]) and ("slut" in d[0] and "Slut just nu" in d[2] if lang == "sv" else "sold out" in d[0] and "Sold out" in d[2]), f"{t} {lang} Placera: the sold-out size is named and not in the sum: {d}")
        g.evaluate("document.querySelector('#plBuyAll').click()")
        g.wait_for_timeout(500)
        said, cart = g.inner_text("#toast"), g.evaluate("RQ.shop.cartLines().map((l) => l.id)")
        ok(cart == ["linnekudde-ask::1", "plad-dis::0"] and re.search(r"\b2 (produkter|items|products)", said) and "250 × 350" in said and ("Slut just nu:" in said if lang == "sv" else "Sold out" in said), f"{t} {lang} buy all: two things in the cart, and what is sold out by name: {cart} {said!r}")
        g.evaluate("(() => { RQ.shop.clearCart(); RQ.room.setWay('edit'); RQ.router(); })()")
        g.wait_for_selector("#rmList li")
        g.wait_for_timeout(500)
        d = g.evaluate("[document.querySelector('#rmBarSum').textContent, document.querySelector('#rmList').textContent].map((x) => x.replace(/\\u00a0/g, ' '))")
        pic = g.evaluate("document.querySelector('[data-pick=linnekudde-ask] img').getAttribute('src').split('/').pop()")
        ok(re.search(r"1[ ,]148 kr", d[0]) and ("1 slut" in d[0] and "250 × 350 · Slut just nu" in d[1] if lang == "sv" else "1 sold out" in d[0] and "250 × 350 · Sold out" in d[1]) and "b2" in pic, f"{t} {lang} Justera: the list says the size, the colour's own picture and what is sold out: {d} {pic}")
        g.evaluate("document.querySelector('#rmCart').click()")
        g.wait_for_timeout(500)
        said, cart = g.inner_text("#toast"), g.evaluate("RQ.shop.cartLines().map((l) => l.id)")
        ok(cart == ["linnekudde-ask::1", "plad-dis::0"] and "250 × 350" in said, f"{t} {lang} the whole room into the cart: {cart} {said!r}")
        th = [i for i in g.evaluate(SC) if i["h"] == "plad-dis"][0]
        ok(not th["real"] and th["w"] < 30, f"{t} {lang} a throw hangs over the sofa, not as wide as the cloth: {th}")
        ok(not g.errs, f"{t} {lang}: no errors: {g.errs[:2]}")
        g.context.close()
    g = page(b, False)
    go(g, "butik", 400)
    # a bigger rug covers more floor, in every room, and never the wall
    for k, f in (("vardagsrum", "vardagsrum-tomt"), ("sovrum", "sovrum-tomt"), ("kok", "kok"), ("hall", "hall"), ("badrum", "badrum"), ("hemmakontor", "hemmakontor"), ("uteliv", "uteliv")):
        g.evaluate(ROOM, [k, f])
        a = [g.evaluate(AREA, v) for v in (0, 1, 2)]
        ok(a[0][0] > 8 and a[0][0] <= a[1][0] + 1 and a[1][0] <= a[2][0] + 1 and (k in ("kok", "badrum") or a[2][0] > a[0][0] * 1.2), f"{t} {k}: 160 × 230, 200 × 300 and 250 × 350 cover more and more floor: {[x[0] for x in a]}")
        ok(not any(x[1] for x in a), f"{t} {k}: no rug on the wall or over the furniture's upper half: {[x[1] for x in a]}")
    # under the sofa, in the picture on the page as well as in the one that is saved
    g.evaluate(ROOM, ["vardagsrum", "vardagsrum-tomt"])
    g.evaluate("(() => { RQ.room.add('ullmatta-fjord', true, 2); RQ.room.setWay('edit'); RQ.go('mitt-rum', false); })()")
    g.wait_for_selector(".rm-rugs .rm-item.k-rug", timeout=15000)
    g.wait_for_timeout(900)
    ok("golv-vardagsrum" in g.evaluate("getComputedStyle(document.querySelector('.rm-rugs')).webkitMaskImage || getComputedStyle(document.querySelector('.rm-rugs')).maskImage"), f"{t} the rug's layer is cut by the floor")
    # dragged by the mouse: it follows, is not lost on the wall, and other things follow too
    pull = """(h) => { const r = document.querySelector('.rm-item[data-h="' + h + '"]').getBoundingClientRect(), s = document.querySelector('.rm-stage').getBoundingClientRect(); return [(Math.max(r.left, s.left) + Math.min(r.right, s.right)) / 2, Math.min(r.bottom, s.bottom) - Math.min(24, r.height * 0.3), s.width, s.height, s.top]; }"""

    def drag(h, dx, dy):
        x, y, sw, sh, top = g.evaluate(pull, h)
        was = [i for i in g.evaluate(SC) if i["h"] == h][0]
        g.mouse.move(x, y)
        g.mouse.down()
        g.mouse.move(x + dx / 2, y + dy / 2, steps=4)
        g.mouse.move(x + dx, y + dy, steps=6)
        g.wait_for_timeout(120)
        mid = g.evaluate("(h) => { const e = document.querySelector('.rm-item[data-h=\"' + h + '\"]'); return [parseFloat(e.style.left), parseFloat(e.style.top)]; }", h)
        g.mouse.up()
        g.wait_for_timeout(450)
        now = [i for i in g.evaluate(SC) if i["h"] == h][0]
        return was, mid, now, [dx / sw * 100, dy / sh * 100]

    was, mid, now, want = drag("ullmatta-fjord", -60, -14)
    ok(abs(mid[0] - was["x"] - want[0]) < 1 and abs(mid[1] - was["y"] - want[1]) < 1 and abs(now["y"] - mid[1]) < 1 and now["w"] < was["w"], f"{t} the rug follows the hand and is smaller further away: {was} {mid} {now} {want}")
    was, mid, now, want = drag("ullmatta-fjord", 0, -380)
    ok(now == was and "inget golv" in g.inner_text("#toast"), f"{t} let go on the wall it lies where it lay, and says so: {was} {now} {g.inner_text('#toast')!r}")
    g.evaluate("RQ.room.add('vas-ler', true)")
    g.wait_for_timeout(500)
    r0 = g.evaluate("(() => { const i = document.querySelector('.rm-item[data-h=vas-ler] img').getBoundingClientRect(); return i.height / i.width; })()")
    was, mid, now, want = drag("vas-ler", -50, 30)
    ok(abs(mid[0] - was["x"] - want[0]) < 1 and abs(mid[1] - was["y"] - want[1]) < 1, f"{t} a vase follows the hand: {was} {mid} {want}")
    r1 = g.evaluate("(() => { const i = document.querySelector('.rm-item[data-h=vas-ler] img').getBoundingClientRect(); return i.height / i.width; })()")
    ok(abs(r0 - r1) < 0.05, f"{t} and keeps its shape: {r0:.2f} {r1:.2f}")
    # Placera och skapa: the point is free, also on the wall (a hanging for the AI), and the rug is then drawn whole, never lost
    g.evaluate("(() => { RQ.room.setWay('place'); RQ.router(); })()")
    g.wait_for_selector("[data-pin=ullmatta-fjord]", state="attached")
    g.wait_for_timeout(500)
    lay = "document.querySelector('.rm-rugs').dataset.floor"
    a = [g.evaluate(lay)]
    for x, y in ((40, 30), (52, 97)):
        g.evaluate("([x, y]) => RQ.room.movePin('ullmatta-fjord', x, y)", [x, y])
        g.wait_for_timeout(250)
        it = [i for i in g.evaluate(SC) if i["h"] == "ullmatta-fjord"][0]
        a += [g.evaluate(lay), (it["x"], it["y"]) == (x, y)]
    ok(a == ["vardagsrum", "", True, "vardagsrum", True], f"{t} the point goes where you put it: whole on the wall, under the sofa on the floor: {a}")
    # a size changed in Byt: the measurements, the size in the picture and the sum
    g.evaluate("RQ.room.swapWith && RQ.room.swapWith('ullmatta-fjord', 'ullmatta-fjord', 0)")
    ok(not g.errs, f"{t} no errors: {g.errs[:2]}")
    g.context.close()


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
        l = g.evaluate("[...document.querySelectorAll('#cart .line')].map((l) => [l.querySelector('img').getAttribute('src').split('/').pop(), l.querySelector('h3 a').getAttribute('href').split('/').pop(), (l.querySelector('.line-v option:checked') || l.querySelector('.v')).textContent])")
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


def part_produkt(b):
    t = "[produkt]"
    for phone in (True, False):
        w = f"{t} {'phone' if phone else 'computer'}:"
        g = page(b, phone)
        sent = []
        g.route(re.compile(r"/rest/v1/"), lambda r: (sent.append(json.loads(r.request.post_data or "{}")), r.fulfill(status=201, body="", headers={"Access-Control-Allow-Origin": "*"})) if r.request.method == "POST" else r.fulfill(status=200, body="", headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}))
        # a size that is sold out: shown with its own price, cannot be bought, can be asked for
        g.evaluate("RQ.go('produkt-ullmatta-fjord', false, '?val=250-x-350')")
        g.wait_for_timeout(600)
        SEE = "(() => { const v = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, x = (s) => document.querySelector(s).textContent.replace(/\\u00a0/g, ' ').trim(); return { on: x('.swatch-row [aria-checked=true]'), price: x('.pprice'), add: x('#add'), off: document.querySelector('#add').disabled, bar: x('#add2'), qty: v('.qty'), buy: v('#buyNow'), ask: v('#outNote input') }; })()"
        d = g.evaluate(SEE)
        ok(d == {"on": "250 × 350 slut", "price": "5 490 kr", "add": "Slut just nu", "off": True, "bar": "Säg till mig", "qty": False, "buy": False, "ask": True}, f"{w} a sold-out size is shown, not sold, and can be asked for: {d}")
        g.evaluate("document.querySelector('#add2').click()")
        ok(g.evaluate("!!document.activeElement.closest('#outNote')") and g.evaluate("RQ.shop._cart.length") == 0, f"{w} the bar's button leads to the form and puts nothing in the cart")
        ok(g.evaluate("[document.querySelector('[data-look=ullmatta-fjord]')].every((x) => !x || (x.disabled && !x.checked))"), f"{w} nor does it count in the matching set")
        g.fill("#outNote input", "kim@exempel.se")
        g.evaluate("document.querySelector('#outNote button[type=submit]').click()")
        g.wait_for_timeout(500)
        ok([x.get("list") for x in sent] == ["Produkt: ullmatta-fjord/250-x-350"] and g.evaluate("document.querySelector('#outNote form').classList.contains('sent') && document.querySelector('#add2').disabled"), f"{w} the wish is kept for that very size: {sent}")
        g.evaluate("document.querySelectorAll('.swatch-row [data-v]')[1].click()")
        g.wait_for_timeout(150)
        d = g.evaluate(SEE)
        ok(d == {"on": "200 × 300", "price": "3 990 kr", "add": "Lägg i varukorgen", "off": False, "bar": "Lägg i varukorgen", "qty": True, "buy": True, "ask": False}, f"{w} a size there is: everything is back: {d}")
        # a thing that is sold out altogether: no matching set with it, and nothing sold out in the others' sets
        go(g, "produkt-korg-sjogras", 500)
        ok(g.evaluate("!document.querySelector('[data-look]') && !!document.querySelector('#outNote input')"), f"{w} sold out: no set to buy")
        sets = g.evaluate("RQ.PRODUCTS.filter((p) => !RQ.shop.isSoldOut(p)).map((p) => [p.handle, RQ.views.produkt(p.handle).html]).filter((x) => x[1].includes('data-look=\"korg-sjogras\"')).map((x) => x[0])")
        ok(sets == [], f"{w} a sold-out thing is not in anybody's set: {sets}")
        # measurements that say what they are, and the thing itself to scale
        for h, mt, of, cut in (("vas-ler", "18 × 24 cm", "(bredd × höjd)", True), ("handduk-vag", "70 × 140 cm", "(bredd × längd)", False), ("vaggspegel-rund-60-cm", "60 cm", "(diameter)", False), ("golvlampa-nord", "32 × 148 cm", "(bredd × höjd)", False)):
            go(g, "produkt-" + h, 300)
            g.evaluate("document.querySelector('#ptb-matt').click()")
            g.wait_for_timeout(500)
            d = g.evaluate("({ mt: [...document.querySelectorAll('[data-mt]')].map((x) => x.textContent), of: [...document.querySelectorAll('[data-mtof]')].map((x) => x.textContent), cut: document.querySelector('.szf').classList.contains('cut'), bad: /NaN|undefined/.test(document.querySelector('.szf').outerHTML), r: (() => { const s = document.querySelector('.szf svg').getBoundingClientRect(), f = document.querySelector('.szf').getBoundingClientRect(); return s.width <= f.width && s.height < 330; })() })")
            ok(d == {"mt": [mt, mt], "of": [of, of], "cut": cut, "bad": False, "r": True}, f"{w} {h}: measurements in words and a drawing of a sensible size: {d}")
        facts = g.evaluate("[...document.querySelectorAll('#pt-matt li')].map((l) => l.textContent.trim())")
        ok("SockelE27" in facts and "LjuskällaIngår inte" in facts, f"{w} the lamp's socket is among the facts: {facts}")
        go(g, "produkt-kruka-gard", 300)
        ok(g.evaluate("!document.querySelector('.szf') && !document.querySelector('[data-mt]')"), f"{w} no measurements: no drawing and no guess")
        # reviews: nothing at all until they are known to come from buyers; and no promise about them
        go(g, "produkt-golvlampa-nord", 300)
        ok(g.evaluate("!document.querySelector('.stars') && !/omdöme/i.test(document.querySelector('.pinfo').textContent) && !/aggregateRating/.test(document.querySelector('#view').innerHTML)"), f"{w} no stars before the reviews are checked")
        g.evaluate("RQ_CONFIG.reviewsVerified = true; RQ.go('produkt-vas-ler'); setTimeout(() => RQ.go('produkt-golvlampa-nord'), 50)")
        g.wait_for_timeout(600)
        d = g.evaluate("({ top: document.querySelector('#toRev').textContent.replace(/★/g, ''), box: /4,6 av 5/.test(document.querySelector('#pRev').textContent) && /köpt produkten/.test(document.querySelector('#pRev').textContent), ld: JSON.parse(document.querySelector('#view script[type=\"application/ld+json\"]:last-of-type').textContent).aggregateRating || null })")
        ok(d["top"] == "4,623 omdömen" and d["box"] and d["ld"] and d["ld"]["ratingValue"] == 4.6 and d["ld"]["reviewCount"] == 23, f"{w} then the average, the number and where they come from: {d}")
        go(g, "produkt-mugg-sten", 300)
        ok(g.evaluate("!document.querySelector('.stars')"), f"{w} a thing without reviews shows none")
        ok(not g.errs and not g.evaluate("RQ.partErrors.length"), f"{w} no errors: {g.errs[:2]} {g.evaluate('RQ.partErrors.slice(0, 2)')}")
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
    # what Google shows: nothing about the example things, and nothing about a shop that has not opened (1 jan 2027)
    words = re.compile(r"(?i)ekram|ram i ek|jute|i lin\b|\blin,|linne|tvålpump|skärbräd|doftljus|ljusstak|plädar|krukor|bordslampor|burkar|korgar|prickarna")
    texts = {k: " ".join(str(x) for x in v.values()) for k, v in build.seo_texts().items() if not re.match(r"produkt-|artikel-|look-", k)}
    ok(not [k for k, v in texts.items() if words.search(v)], f"{t} the search texts are true of the real range: {[(k, words.search(v).group(0)) for k, v in texts.items() if words.search(v)][:4]}")
    was, build.LAUNCH = build.LAUNCH, True
    late = {k: v.get("description") or "" for k, v in build.seo_texts().items()}
    build.LAUNCH = was
    ok(not [k for k, v in late.items() if re.search(r"när butiken öppnar|precis har börjat|mejlar en kod|inget lösenord", v)], f"{t} an open shop does not say that it will open: {[k for k, v in late.items() if 'öppnar' in v]}")
    ok(all("catalog" not in v and "open" not in v for v in build.seo_texts().values()), f"{t} the two kinds of texts are chosen between, never shown")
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
    ok("kollektion-vardagens-favoriter" in rs and "kollektion-skandinaviskt-hemmaliv" not in rs and "kollektion-det-organiserade-hemmet" not in rs and "rum-uteliv" in rs, f"{t} a collection without things gets no page")
    # a category without a single thing: no page, no line in any menu
    shell = (ROOT / "tools/shell.html").read_text(encoding="utf-8")
    ok(build.menus(shell) == shell and "kategori-uteliv" in rs, f"{t} every category has something: the menus are whole {build.EMPTY}")
    less = dict(K, products=[p for p in K["products"] if p["handle"] != "kruka-gard"])
    build.CATALOG, build.ROUTES = tmp / "mindre.js", None
    build.CATALOG.write_text("window.RQ_CATALOG = " + json.dumps(less, ensure_ascii=False) + ";", encoding="utf-8")
    m = build.menus(shell)
    ok(not {"kategori-uteliv", "rum-uteliv"} & set(build.routes()) and "kategori-uteliv" not in m and "rum-uteliv" not in m and "kategori-badrum-valmaende" in m and "rum-hall" in m, f"{t} an empty category leaves the menus: {build.EMPTY}")


# the picture service, made up in the page: it keeps what it was asked and answers with a picture of the shop's own
AI_LIVE = r"""(o) => { const A = RQ.auth, C = RQ_CONFIG.studio; C.aiLive = true; C.createLive = true; RQ_CONFIG.auth.preview = false; A.mode = 'supabase'; A.start = async () => {}; A.token = async () => 'tok';
  window.__st = Object.assign({ signed_in: true, consent: true, plan: 'free', plan_name: 'Gratis', free_play: false, unlimited: false, balance: 9, create_left: 3, daily_used: 0, daily_cap: 10, quality_left: 3, period_end: '2027-01-01T00:00:00Z' }, o || {});
  A.client = () => ({ rpc: async (n) => n === 'ai_status' ? { data: { ...__st } } : { data: 2 } });
  A.server = async () => ({ ...A.client(), auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } });
  if (!RQ.shop.customer()) RQ.shop.signIn('kund@example.se', 'Kund', 'email'); RQ.shop.store.set('rumiq-skapa-ok', 'x');
  window.__calls = []; const real = window.__real || (window.__real = window.fetch);
  window.fetch = async (u, i) => { u = String(u); if (!u.includes('/functions/v1/')) return real(u, i); const b = JSON.parse(i.body); __calls.push({ u: u.split('/').pop(), b });
    const J = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.endsWith('/ai-library')) return J(b.action === 'list' ? { items: [], ids: null } : { ok: true });
    __st.balance--; return J({ id: 'x' + __calls.length, url: document.baseURI.replace(/[^/]*$/, '') + 'assets/img/rum/vardagsrum-900.webp' }); }; }"""
AI_SENT = """(f) => { const c = __calls.filter((x) => x.u === f).pop(), s = (p) => [p.h, p.v, p.name, p.colour, p.size && [p.size.w, p.size.d || p.size.h].join('x'), (p.cut || '').split('/assets/img/cut/').pop()].join('|'); return c ? { scene: (c.b.scene || c.b.products || []).map(s), pins: (c.b.pins || []).map(s) } : null; }"""
AI_ADD = "(way) => { RQ.room.saveScene([]); RQ.room.add('ullmatta-fjord', true, 1); RQ.room.add('linnekudde-ask', true, 1); RQ.room.add('golvlampa-nord', true); RQ.room.setWay(way); RQ.go('mitt-rum', false); RQ.router(); }"


def part_ai(b):
    """the chosen size and colour all the way through the picture tools"""
    t = "[ai]"
    for lang in ("sv", "en"):
        g = page(b, lang == "sv", lang)
        go(g, "butik", 400)
        g.evaluate(ROOM, ["vardagsrum", "vardagsrum-tomt"])
        g.evaluate(AI_LIVE)
        for way, start in (("place", "#plCreate:not([disabled])"), ("edit", "#rmStage")):
            g.evaluate(AI_ADD, way)
            g.wait_for_selector(start, timeout=15000)
            g.wait_for_timeout(400)
            if way == "place":
                g.evaluate("document.querySelector('#plCreate').click()")
            else:
                g.evaluate("RQ.openAI()")
                g.wait_for_selector("#aiGo")
                g.evaluate("document.querySelector('#aiGo').click()")
            g.wait_for_selector(".ai-result .ai-prods li", timeout=20000)
            g.wait_for_timeout(300)
            d = g.evaluate(AI_SENT, "generate")
            for k in ("scene", "pins") if way == "place" else ("scene",):
                x = d[k]
                ok(len(x) == 3 and x[0].startswith("ullmatta-fjord|1|Fjord wool rug||300x200|ullmatta-fjord") and re.match(r"linnekudde-ask\|1\|Ask linen cushion\|Salvia\|50x50\|linnekudde-ask-v1\.webp$", x[1]) and x[2] == "golvlampa-nord|0|Nord floor lamp||32x148|golvlampa-nord.webp",
                   f"{t} {lang} {way} {k}: the right size, colour and picture are sent, and a size is not called a colour: {x}")
            rows = g.evaluate("[...document.querySelectorAll('.ai-prods li')].map((l) => l.textContent.replace(/\\u00a0/g, ' ') + '|' + l.querySelector('img').getAttribute('src').split('/').pop())")
            ok(re.search(r"3[ ,]990 kr · 200 × 300", rows[0]) and rows[1].endswith("linnekudde-ask-v1.webp") and ("Prova en annan storlek" in rows[0] and "Prova en annan färg" in rows[1] if lang == "sv" else "Try another size" in rows[0] and "Try another colour" in rows[1]), f"{t} {lang} {way}: the finished picture says which one, and lets one try another: {rows}")
            kept = g.evaluate("(__calls.filter((x) => x.b.action === 'keep').pop() || { b: { meta: { items: [] } } }).b.meta.items.map((x) => x.h + x.v).join()")
            ok(kept == "ullmatta-fjord1,linnekudde-ask1,golvlampa-nord0", f"{t} {lang} {way}: the account remembers which one: {kept}")
            if way == "place":
                g.evaluate("document.querySelector('.ai-prods [data-colour]').click()")
                c = g.evaluate("[...document.querySelectorAll('.ai-pick [data-place-to]')].map((x) => x.textContent.trim() + '|' + x.dataset.placeTo)")
                ok(len(c) == 2 and c[0].startswith("160 × 230") and c[1].startswith("250 × 350") and ("slut" in c[1] if lang == "sv" else "sold out" in c[1]), f"{t} {lang}: the other sizes, and which is sold out: {c}")
                g.evaluate("document.querySelector('.ai-pick [data-place-to$=\"|0\"]').click()")
                g.wait_for_function("__calls.filter((x) => x.u === 'generate').length === 2", timeout=15000)
                x = g.evaluate(AI_SENT, "generate")["pins"]
                ok("ullmatta-fjord|0|Fjord wool rug||230x160|" in "".join(sorted(x)) and any("linnekudde-ask|1|" in y for y in x), f"{t} {lang}: another size makes a new picture, the rest stays: {x}")
                g.wait_for_selector(".ai-result .ai-prods li", timeout=20000)
            g.keyboard.press("Escape")
            g.wait_for_timeout(400)
        # out of pictures: every word in the page's own language, whatever the date is
        g.evaluate("__st.balance = 0")
        g.evaluate("RQ.openAI()")
        g.wait_for_function("document.querySelector('#aiTitle') && !document.querySelector('#aiGo')", timeout=8000)
        g.wait_for_timeout(300)
        said = g.evaluate("document.querySelector('#aiTitle').parentElement.innerText")
        ok(("Nya bilder kommer 1 januari." in said) if lang == "sv" else ("on 1 January." in said and not re.search("[åäöÅÄÖ]", said)), f"{t} {lang}: out of pictures: {said!r}")
        g.keyboard.press("Escape")
        # Skapa fritt: the size and the colour are chosen on the thing itself
        g.evaluate("RQ.go('skapa', false)")
        g.wait_for_selector("[data-sk-place=rum]", timeout=15000)
        g.evaluate("__st.balance = 9; RQ.ai.status(true)")
        g.evaluate("document.querySelector('[data-sk-place=rum]').click()")
        g.evaluate("document.querySelector('[data-sk-shop]').click()")
        g.wait_for_selector(".sk-grid2 [data-h=ullmatta-fjord]")
        g.evaluate("['ullmatta-fjord', 'linnekudde-ask', 'golvlampa-nord'].forEach((h) => document.querySelector('.sk-grid2 [data-h=\"' + h + '\"]').click()); document.querySelector('[data-sk-close].btn').click()")
        g.wait_for_timeout(400)
        g.select_option("[data-sk-v=ullmatta-fjord]", "1")
        g.select_option("[data-sk-v=linnekudde-ask]", "1")
        d = g.evaluate("[...document.querySelectorAll('.sk-a')].map((a) => { const s = a.querySelector('span'); return [a.querySelector('img').getAttribute('src').split('/').pop(), s.clientWidth, !!a.querySelector('select'), a.getBoundingClientRect().right <= innerWidth]; })")
        ok(d[1][0] == "linnekudde-ask-v1.webp" and all(x[1] >= 80 and x[3] for x in d) and [x[2] for x in d] == [True, True, False], f"{t} {lang} Skapa fritt: a choice on what has one, room for the name: {d}")
        g.fill("#skText", "Gör rummet ljust och varmt" if lang == "sv" else "Make the room light and warm")
        g.click("#skSend")
        g.wait_for_timeout(500)
        g.evaluate("[...document.querySelectorAll('.sk-msg [data-go], [data-go]')].pop().click()")
        g.wait_for_selector(".sk-msg.pic[data-pic] .sk-prods li", timeout=15000)
        x = g.evaluate(AI_SENT, "skapa")["scene"]
        ok(len(x) == 3 and x[0].startswith("ullmatta-fjord|1|Fjord wool rug||300x200|") and x[1] == "linnekudde-ask|1|Ask linen cushion|Salvia|50x50|linnekudde-ask-v1.webp", f"{t} {lang} Skapa fritt sends the chosen ones: {x}")
        rows = g.evaluate("[...document.querySelectorAll('.sk-msg.pic .sk-prods')][0].innerText.replace(/\\u00a0/g, ' ')")
        ok(re.search(r"200 × 300 · 3[ ,]990 kr", rows), f"{t} {lang} Skapa fritt: the thing under the picture says its size and price: {rows!r}")
        ok(not g.errs, f"{t} {lang}: no errors: {g.errs[:2]}")
        g.context.close()


TOP = "(() => { const c = [...document.querySelectorAll('.sv-card')].pop(); return c ? c.dataset.h : ''; })()"
CARTL = "RQ.shop.cartLines().map((l) => l.id + '*' + l.quantity)"


def part_svep(b):
    """Svep, Svep tillsammans and the vote with things that are sold out, come in sizes or have left the range"""
    for lang in ("sv", "en"):
        t = f"[svep] {lang}"
        g = page(b, lang == "sv", lang)
        if lang == "sv":
            g.set_viewport_size({"width": 360, "height": 640})
        g.evaluate("RQ.byHandle('ullmatta-fjord').vinfo[0].soldOut = true; RQ.byHandle('golvlampa-nord').soldOut = true; window.VOTES = []; RQ.inboxLive = () => true; RQ.send = (k, d) => { VOTES.push([k, d.votes]); return Promise.resolve({ state: 'sent' }); }; 0")
        go(g, "svep", 700)
        seen, looks, said, rug = [], [], [], False
        for _ in range(16):
            h = g.evaluate(TOP)
            if not h:
                break
            seen.append(h)
            if h.startswith("look:"):
                looks.append(h)
            if h == "ullmatta-fjord":
                rug = True
                ok(re.search(r"\b3[\s,]990 kr", g.evaluate("[...document.querySelectorAll('.sv-card')].pop().querySelector('.sv-info span').innerText")), f"{t}: the card shows the price of the sizes that are left")
                g.click(".sv-b.bag")
                g.wait_for_timeout(500)
                ok(g.evaluate(CARTL) == ["ullmatta-fjord::1*1"] and "200 × 300" in g.evaluate("document.querySelector('#toast').innerText"), f"{t}: the size that can be bought goes in the cart, and it is named: {g.evaluate(CARTL)} {g.evaluate('document.querySelector(`#toast`).innerText')!r}")
                g.click(".sv-b.undo")
                g.wait_for_timeout(500)
                ok(g.evaluate(CARTL) == [] and g.evaluate(TOP) == "ullmatta-fjord", f"{t}: Ångra takes that very size out again: {g.evaluate(CARTL)}")
                g.click(".sv-b.yes")
            elif h.startswith("duel:"):
                g.evaluate("[...document.querySelectorAll('.sv-card')].pop().querySelector('[data-duel-pick]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))")
            else:
                g.click(".sv-b.yes")
            g.wait_for_timeout(450)
            said.append(g.evaluate("(document.querySelector('#svSaid') || {}).innerText || ''"))
        ok("golvlampa-nord" not in " ".join(seen) and looks and "look:mjukt-horn" not in looks, f"{t}: nothing sold out in the round, and no whole look with a sold-out thing in it: {seen}")
        if lang == "en":
            left = [x for x in said if re.search(r"Sparad|Nästa|Vilken|Kommer|Hoppade|Tack", x)]
            ok(len([x for x in said if x]) >= 7 and not left, f"{t}: what is read out after each card is in English: {left[:2]}")
        g.wait_for_timeout(1800)
        ok(any(h.startswith("soon:") for h in seen) and g.evaluate("VOTES.length") == 1 and g.evaluate("VOTES[0][0] === 'rost' && VOTES[0][1].length === 1"), f"{t}: a vote in Svep is sent in, once: {g.evaluate('VOTES')}")
        y = g.evaluate("[document.querySelector('.svep-result .h2').getBoundingClientRect().top, document.querySelector('.nav').getBoundingClientRect().bottom, innerHeight]")
        ok(y[1] <= y[0] < y[2] * 0.7, f"{t}: the round ends with your style on the screen, not scrolled past: {[round(v) for v in y]}")
        d = g.evaluate("""(() => { const S = RQ.shop, pr = RQ.hem.propose({ type: 'vardagsrum', style: 'skandinavisk', prefer: ['golvlampa-nord', 'ullmatta-fjord'] }), ids = pr.items.map((it) => it.h + '::' + it.v);
          return [ids, pr.total === ids.reduce((s, id) => s + S.variantById(id).variant.price, 0), ids.some((id) => S.isGone(id))]; })()""")
        ok("ullmatta-fjord::1" in d[0] and d[1] and not d[2], f"{t}: a room proposal holds only what can be bought, in the size that is left, at its price: {d}")
        want = g.evaluate("(() => { const b = document.querySelector('.svep-result [data-hem-buy]'); return +b.textContent.replace(/[^0-9]/g, ''); })()")
        g.evaluate("document.querySelector('.svep-result [data-hem-buy]').click()")
        g.wait_for_timeout(300)
        ok(want > 0 and want == g.evaluate("RQ.shop.cartTotalBeforeShipping()"), f"{t}: Köp allt costs in the cart what the button said: {want} {g.evaluate('RQ.shop.cartTotalBeforeShipping()')}")
        ok(g.evaluate("RQ.shop.bundleSave(['golvlampa-nord', 'linnekudde-ask', 'mugg-sten'])") == 0, f"{t}: no package price is promised on a sold-out thing")
        # the size in the cart can be changed there
        g.evaluate("RQ.shop._cart.slice().forEach((x) => RQ.shop.setQty(x.v, 0)); RQ.shop.addToCart('linnekudde-ask::0', 2); RQ.shop.addToCart('ullmatta-fjord::1', 1); RQ.openCart()")
        g.wait_for_timeout(500)
        g.focus("[data-line-v^='linnekudde-ask']")
        g.select_option("[data-line-v^='linnekudde-ask']", "linnekudde-ask::1")
        g.wait_for_timeout(300)
        v = g.evaluate("[document.activeElement.dataset.lineV || '', document.querySelector('#cart .line img').getAttribute('src').split('/').pop(), [...document.querySelectorAll('[data-line-v^=ullmatta] option')].map((o) => o.disabled), document.querySelector('#cartSaid').innerText || document.querySelector('#cartSaid').textContent]")
        ok(g.evaluate(CARTL) == ["linnekudde-ask::1*2", "ullmatta-fjord::1*1"] and v[0] == "linnekudde-ask::1" and "-b2-" in v[1] and v[2] == [True, False, True] and re.search((r"Totalt" if lang == "sv" else r"Total") + r" 4[\s,]688 kr", v[3]), f"{t}: the colour is changed in the cart, sold-out sizes cannot be chosen: {g.evaluate(CARTL)} {v}")
        g.evaluate("RQ.shop.addToCart('linnekudde-ask::0', 1); RQ.shop.setVariant('linnekudde-ask::0', 'linnekudde-ask::1')")
        ok(g.evaluate(CARTL) == ["linnekudde-ask::1*3", "ullmatta-fjord::1*1"], f"{t}: the same colour twice becomes one row: {g.evaluate(CARTL)}")
        g.evaluate("document.querySelector('#cart .close').click()")
        # a group: one card sold out, one gone from the range
        pl = g.evaluate("""(() => { const G = RQ.svepGroup, g = G.fresh(''); g.hs = ['mugg-sten', 'golvlampa-nord', 'linnekudde-ask', 'ullmatta-fjord', 'vas-ler']; g.ppl = [{ id: 'aa', b: '11110', n: 'Anna' }]; return G.payload(g); })()""")
        gone = re.sub(r"^(g.{4}\.)(.{4})", r"\1zzzz", pl)
        go(g, "svep-ihop-" + gone, 500)
        ok(g.evaluate("!!document.querySelector('[data-gr-new]')"), f"{t}: a link still opens when one of its things has left the range")
        g.evaluate("document.querySelector('[data-gr-new]').click()")
        g.wait_for_timeout(400)
        ok(g.evaluate(TOP) == "golvlampa-nord" and g.evaluate("document.querySelector('.sv-b.bag').disabled && /Slut just nu|Sold out/.test([...document.querySelectorAll('.sv-card')].pop().innerText)"), f"{t}: a sold-out card in a group says so and cannot be bought")
        g.focus("#svDeck")
        g.keyboard.press("ArrowRight")
        g.wait_for_timeout(450)
        for _ in range(3):
            g.click(".sv-b.yes")
            g.wait_for_timeout(450)
        g.wait_for_timeout(400)
        n1 = g.evaluate("+((document.querySelector('[data-gr-cart]') || {}).textContent || '').replace(/[^0-9]/g, '')")
        ok(n1 == 349 + 3990, f"{t}: the group's button sums what can be bought: {n1}")
        g.evaluate("document.querySelector('[data-gr-room]').click()")
        g.wait_for_timeout(500)
        r = g.evaluate("(() => { const H = RQ.hem, r = H.rooms().find((x) => x.group), m = H.money(r); return [H.items(r).map((it) => it.h + '::' + it.v), m.total, m.toBuy.map((x) => x.h), m.gone.map((x) => x.h)]; })()")
        ok("ullmatta-fjord::1" in r[0] and r[1] == 349 + 3990 and "golvlampa-nord" not in r[2] and r[3] == ["golvlampa-nord"], f"{t}: the group's room keeps the size, and what is sold out is not summed: {r}")
        g.evaluate("(() => { const l = JSON.parse(localStorage.getItem('rumiq-groups')); l.unshift({ id: 'zz9z', hs: ['borta-lampa', 'mugg-sten'], ppl: [{ id: 'aa', b: '11', n: 'Anna' }, { id: 'bb', b: '10', n: 'Bo' }], me: 'aa', at: new Date().toISOString() }, { id: 'zz8z', hs: ['borta-lampa'], ppl: [{ id: 'aa', b: '1' }], me: 'aa' }); localStorage.setItem('rumiq-groups', JSON.stringify(l)); })()")
        a = g.evaluate("RQ.svepGroup.all().map((x) => [x.id, x.hs.length, x.ppl.map((p) => p.b)]).filter((x) => /^zz/.test(x[0]))")
        ok(a == [["zz9z", 1, ["1", "0"]]], f"{t}: a kept group lives on without the thing that is gone, answers and all: {a}")
        # a room saved with a chosen size keeps it
        g.evaluate(ROOM, ["vardagsrum", "vardagsrum-tomt"])
        k = g.evaluate("(async () => { const H = RQ.hem, r = H.create({ label: 'Prov', type: 'vardagsrum', items: [] }); H.patch(r.id, { pkey: RQ.ai.projectKey() }); H.setActive(r.id); RQ.room.add('ullmatta-fjord', true, 1); await new Promise((x) => setTimeout(x, 900)); return [RQ.room.scene().map((it) => [it.h, it.v]), H.items(H.room(r.id)).map((it) => [it.h, it.v])]; })()")
        ok(["ullmatta-fjord", 1] in k[0] and k[0] == k[1], f"{t}: the room in the profile keeps the chosen size: {k}")
        g.evaluate("RQ.LOOKS.length = 0")
        go(g, "svep", 400)
        ok(g.evaluate("(() => { const p = RQ.styleProfile(); return p.look === null && RQ.svepGroup.calc({ hs: ['mugg-sten'], ppl: [{ id: 'a', b: '1' }] }).look === null; })()"), f"{t}: a range without a single look works")
        ok(rug or "ullmatta-fjord" in " ".join(seen), f"{t}: the rug came up in the round: {seen}")
        ok(not g.errs, f"{t}: no errors: {g.errs[:2]}")
        g.context.close()



def part_chatt(b):
    T = "x => { const a = RQ.stylistAnswer(x); return [a.text.join(' | ').replace(/\\u2063/g, '').replace(/[\\u00a0\\u202f]/g, ' '), a.picks.map((p) => p.handle + (a.vs && a.vs[p.handle] != null ? '::' + a.vs[p.handle] : ''))]; }"
    OUT = """(sel) => { const o = document.querySelector(sel), x = (e) => (e ? e.innerText : '').replace(/\\s+/g, ' ').trim(), a = [...o.querySelectorAll('article')];
      return { say: x(o.querySelector('.ss-say')), chips: [...o.querySelectorAll('.ss-got .chip')].map(x), text: x(o), cards: a.map((c) => (c.querySelector('a[href*="produkt-"]') || c).getAttribute('href').replace(/^.*produkt-/, '').replace(/[/]?([?].*)?$/, '')),
        first: x(a[0]), shot: x(o.querySelector('.hr-shot-t p')), room: (o.querySelector('[data-room-all]') || { dataset: {} }).dataset.roomAll || '' }; }"""
    for phone in (True, False):
        t = "phone" if phone else "computer"
        g = page(b, phone)
        go(g, "hitta-ratt-ord", 600)
        g.wait_for_selector("#ssIn", timeout=20000)
        g.evaluate("RQ.byHandle('golvlampa-nord').soldOut = true; 0")
        # the chat: what is true of the thing itself
        for q, must, never, picks in (
            ("har ni mattan i 200x300?", ["200 × 300 cm", "3 990 kr"], ["Hallmatta"], ["ullmatta-fjord::1"]),
            ("har ni mattan i 250x350?", ["250 × 350", "slut just nu"], [], ["ullmatta-fjord::2"]),
            ("är golvlampan i lager?", ["Golvlampa Nord är slut just nu", "mejl"], ["finns i lager"], ["golvlampa-nord"]),
            ("vad är kudden gjord av?", ["Lin"], [], ["linnekudde-ask"]),
            ("har ni kudden i rosa?", ["Havre", "Salvia"], ["Ja,"], ["linnekudde-ask"]),
            ("hur tvättar jag gardinerna?", ["Tvättas i 30 °C, fintvätt", "Stryk på baksidan"], [], ["gardin-sol-2-pack"]),
            ("hur sköter jag vasen?", ["Skötselråden för den har jag inte"], ["diskmaskin"], ["vas-ler"]),
            ("är handduken ekologisk?", [], ["Ja"], ["handduk-vag"]),
            ("har ni speglar?", ["Ja, det här har vi"], ["Nej"], ["vaggspegel-rund-60-cm"]),
            ("har ni brickor?", ["Ja, det här har vi"], ["Just", "Nej"], ["serveringsbricka-lon"]),
            ("en stol", ["Stolar och fåtöljer har vi inte"], ["stolsbenen"], []),
            ("golvlampa", ["Golvlampa Nord är slut just nu"], [], ["golvlampa-nord"]),
            ("hur tvättar jag gardiner av lin?", [], ["undefined"], []),
        ):
            a, ps = g.evaluate(T, q)
            ok(all(m.lower() in a.lower() for m in must) and not any(re.search(r"(^|[ |])" + re.escape(x), a) for x in never) and ps[:len(picks)] == picks, f"{t}: the chat, {q!r}: {a[:200]} {ps}")
        # in your own words
        def ask(q):
            g.fill("#ssIn", q); g.press("#ssIn", "Enter"); g.wait_for_timeout(300)
            return g.evaluate(OUT, "#ssOut")
        r = ask("matta 200 x 300")
        ok(r["cards"][0] == "ullmatta-fjord" and "3 990 kr" in r["say"].replace("\u00a0", " ") and "200 × 300 cm" in " ".join(r["chips"]) and r["room"] == "ullmatta-fjord::1", f"{t}: own words, a rug in a size: that size, its price, and that one in the room: {r}")
        r = ask("golvlampa")
        ok(r["cards"][0] == "golvlampa-nord" and "slut just nu" in r["say"] and "golvlampa-nord" not in r["room"] and "0 kr" not in r["shot"].replace("90 kr", ""), f"{t}: own words, sold out: said first, never in the room's sum: {r}")
        r = ask("korg till hallen")
        ok("Korg Sjögräs är slut just nu" in r["say"] and r["shot"] == "", f"{t}: own words, only a sold-out thing: no room with nothing in it: {r}")
        r = ask("en stol")
        ok("Stolar och fåtöljer har vi inte" in r["say"] and "stolsbenen" not in r["text"], f"{t}: own words, a thing we do not sell: a plain no: {r['say']}")
        r = ask("något i glas")
        ok("burkar-ros-3-pack" in r["cards"] and "linnekudde-ask" not in r["cards"], f"{t}: own words, a material: {r['cards']}")
        # to my home
        go(g, "hitta-ratt", 500)
        g.wait_for_selector("#gQ1")
        g.evaluate("(() => { for (const [q, v] of [['#gQ1', 'badrum'], ['#gQ2', 'forvaring']]) { const b = document.querySelector(`${q} [data-v='${v}']`); if (b.getAttribute('aria-pressed') !== 'true') b.click(); } })()")
        g.wait_for_timeout(400)
        r = g.evaluate(OUT, "#gOut")
        ok("Korg Sjögräs är slut just nu" in r["text"] and r["cards"][:1] == ["korg-sjogras"] and len(r["cards"]) >= 3, f"{t}: a room and a need whose only thing is sold out: said, and what else suits the room: {r['text'][:200]}")
        # as a gift: four ideas within the price
        go(g, "hitta-ratt-present", 500)
        g.wait_for_selector("#gfQ1")
        g.evaluate("(() => { const b = document.querySelector('#gfQ1 [data-v]'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); })()")
        g.fill("#gfMax", "300"); g.press("#gfMax", "Enter"); g.wait_for_timeout(400)
        c = g.evaluate("[...document.querySelectorAll('#gfOut article a[href*=\"produkt-\"]')].map((a) => a.getAttribute('href').replace(/^.*produkt-/, '').replace(/[/]?([?].*)?$/, '')).filter((h, i, l) => l.indexOf(h) === i).map((h) => { const p = RQ.byHandle(h); return [h, p.price, RQ.shop.isSoldOut(p)]; })")
        ok(len(c) >= 4 and all(x[1] <= 300 and not x[2] for x in c), f"{t}: gifts for no more than 300 kr: four of them, in stock: {c}")
        # the chat opened again on a product: the last answer, then what can be asked about this thing
        go(g, "produkt-vas-ler", 700)
        g.evaluate("RQ.ask.open('Vilket ljus passar i sovrummet?')"); g.wait_for_selector("#askLog .msg.me", timeout=15000); g.wait_for_timeout(1500)
        g.evaluate("RQ.ask.close()"); g.wait_for_timeout(300)
        go(g, "produkt-gardin-sol-2-pack", 700)
        g.evaluate("RQ.ask.open()"); g.wait_for_selector("#askLog .msg.me", timeout=15000); g.wait_for_timeout(600)
        s = g.evaluate("(() => { const l = document.querySelector('#askLog'), s = l.querySelector('.starters'); return [s ? s.innerText.replace(/\\s+/g, ' ') : null, Math.round(l.scrollHeight - l.clientHeight - l.scrollTop)]; })()")
        ok(s[0] and "Fråga om Gardin Sol 2-pack" in s[0] and "Hur sköter jag den?" in s[0] and s[1] <= 2, f"{t}: the chat opened again on a product: its own questions, in view: {s}")
        if s[0]:
            g.click("#askLog .starters [data-try='Hur sköter jag den?']"); g.wait_for_timeout(1500)
            a = g.evaluate("[...document.querySelectorAll('#askLog .msg.ai')].pop().innerText")
            ok("Tvättas i 30 °C" in a and g.evaluate("!document.querySelector('#askLog .starters')"), f"{t}: and it is answered about that product: {a[:120]}")
        ok(not g.errs, f"{t}: no errors: {g.errs[:2]}")
        g.context.close()


# the forest print as many shops sell it: three sizes, one sold out, no frame
PRINT = "(() => { Object.assign(RQ.byHandle('affisch-skog-50x70'), { option: 'Storlek', variants: ['30 × 40', '50 × 70', '70 × 100'], facts: [['Ram', 'ingår inte']], vinfo: [{ id: 'a', price: 249, size: { w: 30, h: 40 } }, { id: 'b', price: 399, size: { w: 50, h: 70 } }, { id: 'c', price: 599, size: { w: 70, h: 100 }, soldOut: true }] }); })()"
GOODS = "(() => ({ h: document.querySelector('#mtH').innerText, none: (document.querySelector('.mt-none') || {}).innerText || '', big: document.querySelector('#mtAns b').innerText, cards: [...document.querySelectorAll('#mtGoods .card')].map((c) => c.innerText.replace(/\\s+/g, ' ')), to: [...document.querySelectorAll('#mtGoods .card a[href*=\"produkt-\"]')].map((a) => a.getAttribute('href')) }))()"


def part_matt(b):
    for phone in (True, False):
        t = "phone" if phone else "computer"
        g = page(b, phone)

        def put(k, v):
            g.fill(f"#mt-{k}", str(v)); g.dispatch_event(f"#mt-{k}", "change"); g.wait_for_timeout(350)
            r = g.evaluate(GOODS); r["cards"] = [re.sub("[\u00a0\u202f]", " ", x) for x in r["cards"]]
            return r
        go(g, "matthjalpen-matta", 500)
        g.wait_for_selector("#mtPic svg", timeout=20000)
        g.evaluate(PRINT)
        # the rug comes in 160 × 230, 200 × 300 and 250 × 350 (sold out)
        r = put("s", 220)
        ok(r["h"] == "Passar hos dig" and len(r["cards"]) == 1 and "3 990 kr" in r["cards"][0] and "200 × 300" in r["cards"][0] and "Passar." in r["cards"][0] and any("val=200-x-300" in x or "val=200" in x for x in r["to"]), f"{t}: a sofa of 220 cm: the rug in the size that fits, with its price, and the link opens it: {r}")
        r = put("s", 150)
        ok("2 490 kr" in r["cards"][0] and "160 × 230" in r["cards"][0] and "Passar." in r["cards"][0], f"{t}: a smaller sofa: the smaller size: {r['cards']}")
        r = put("s", 340)
        ok("För liten här. Du behöver ungefär 300 × 400 cm." in r["cards"][0] and "Vi har ingen i den storleken just nu." in r["none"], f"{t}: too big for every size: said, and nothing is chosen: {r}")
        r = put("s", 220)
        g.evaluate("(() => { RQ.byHandle('ullmatta-fjord').vinfo[1].soldOut = true; RQ.byHandle('ullmatta-fjord').vinfo[0].soldOut = true; })()")
        r = put("s", 221)
        ok("Slut just nu." in r["cards"][0] and "Rätt storlek är slut just nu." in r["none"] and r["h"] != "Passar hos dig", f"{t}: the right size sold out: said on the card and above it: {r}")
        g.evaluate("(() => { RQ.byHandle('ullmatta-fjord').vinfo[1].soldOut = false; RQ.byHandle('ullmatta-fjord').vinfo[0].soldOut = false; })()")
        put("s", 220)
        # the product page speaks of the size that is chosen
        go(g, "produkt-ullmatta-fjord", 700)
        g.wait_for_selector(".pinfo .hf", timeout=15000)
        a = g.inner_text(".pinfo .hf").replace("\u00a0", " ")
        g.click(".pinfo [data-v='ullmatta-fjord::1']"); g.wait_for_timeout(250)
        c = g.inner_text(".pinfo .hf")
        ok("För liten här. 200 × 300 cm passar bättre." in a and "Passar." in c and "För liten" not in c, f"{t}: the product page: the smallest is too small, the one chosen next fits: {a!r} {c!r}")
        # round tables
        go(g, "matthjalpen-matta", 500)
        g.wait_for_selector("[data-mt-sub=runt]", timeout=15000)
        g.click("[data-mt-sub=runt]"); g.wait_for_timeout(300)
        r = put("o", 110)
        ok(r["big"] == "Rund, 240 cm", f"{t}: a round table of 110 cm: a round rug of 240 cm: {r['big']}")
        r = put("o", 170)
        ok(r["big"] == "Rund, 300 cm" and "För liten här. Du behöver en rund på ungefär 300 cm." in r["cards"][0], f"{t}: a round table of 170 cm: every rug is too small, and it says what is needed: {r}")
        g.click("[data-mt=duk]"); g.click("[data-mt-sub=runt]"); g.wait_for_timeout(300)
        g.fill("#mt-o", "120"); g.dispatch_event("#mt-o", "change"); g.wait_for_timeout(300)
        ok(g.inner_text("#mtAns b") == "Rund, 170 cm" and g.evaluate("RQ.sizes.fit('duk', { name: 'Duk rund', size: { w: 170, d: 170 } }, 'runt', { o: 120 })[1]") == "Hänger 25 cm runt om.", f"{t}: a round table of 120 cm: a round cloth of 170 cm")
        g.click("[data-mt=tavla]"); g.wait_for_timeout(400)
        r = g.evaluate(GOODS)
        ok("50 × 70" in r["cards"][0] and "Ta 3 bredvid varandra." in r["cards"][0], f"{t}: a print in three sizes over the sofa: the size that needs the fewest and is in stock: {r['cards']}")
        # the gallery wall
        go(g, "tavelvaggen", 500)
        g.wait_for_selector("#tvScene .tv-f", timeout=20000); g.wait_for_timeout(500)
        BUY = "(() => { const b = document.querySelector('#tvBuy'), n = document.querySelector('#tvBuyN'); return [b.hidden ? null : b.innerText.replace(/[\\u00a0\\u202f]/g, ' '), n && !n.hidden ? n.innerText : '']; })()"
        ok(g.evaluate(BUY) == ["Köp affischen på väggen · 399 kr", "Ramen du valt ingår inte i priset."], f"{t}: the print on the wall costs what its size costs, and the frame is not in it: {g.evaluate(BUY)}")
        g.evaluate("[...document.querySelectorAll('#tvScene .tv-f')].find((f) => /Affisch Skog/.test(f.getAttribute('aria-label'))).click()"); g.wait_for_timeout(400)
        chips = g.evaluate("[...document.querySelectorAll('[data-tv-psize]')].map((x) => x.innerText.replace(/\\s+/g, ' ').trim())")
        ok(chips == ["30 × 40", "50 × 70", "70 × 100 slut"], f"{t}: the frame offers the sizes the print is sold in: {chips}")
        if chips:
            g.evaluate("document.querySelector('[data-tv-psize=\"0\"]').click()"); g.wait_for_timeout(300)
            ok(g.evaluate(BUY)[0] == "Köp affischen på väggen · 249 kr" and g.evaluate("[...document.querySelectorAll('#tvScene .tv-f')].some((f) => /30 × 40 cm, Affisch Skog/.test(f.getAttribute('aria-label')))"), f"{t}: the smaller size: hung and priced: {g.evaluate(BUY)}")
            g.evaluate("document.querySelector('[data-tv-psize=\"2\"]').click()"); g.wait_for_timeout(300)
            r = g.evaluate(BUY)
            ok(r[0] is None and "Slut just nu" in r[1], f"{t}: the sold-out size can hang there but not be bought: {r}")
            g.evaluate("document.querySelector('[data-tv-psize=\"1\"]').click()"); g.wait_for_timeout(300)
            g.evaluate("document.querySelector('#tvBuy').click()"); g.wait_for_timeout(600)
            ok(g.evaluate("RQ.shop.cartLines().map((l) => l.id)") == ["affisch-skog-50x70::1"], f"{t}: the size on the wall is the one in the cart: {g.evaluate('RQ.shop.cartLines().map((l) => l.id)')}")
            g.evaluate("RQ.shop.cartLines().slice().forEach((l) => RQ.shop.setQty ? RQ.shop.setQty(l.id, 0) : 0)")
        # Måla väggen: what goes with the colour can be bought, in the colour that goes with it
        go(g, "mala-vaggen", 500)
        g.wait_for_selector("#maGoes .card", timeout=20000); g.wait_for_timeout(400)
        g.evaluate("RQ.PRODUCTS.forEach((p) => { if (!['linnekudde-ask', 'vas-ler', 'korg-sjogras'].includes(p.handle)) p.soldOut = true; })")
        g.evaluate("(() => { const l = [...document.querySelectorAll('#maSw [data-ma-c]')]; (l[3] || l[0]).click(); })()"); g.wait_for_timeout(500)
        r = g.evaluate("[...document.querySelectorAll('#maGoes .card a[href*=\"produkt-\"]')].map((a) => a.getAttribute('href')).filter((x, i, l) => l.indexOf(x) === i)")
        ok(r and all(re.search("linnekudde-ask|vas-ler", x) for x in r), f"{t}: Måla väggen shows nothing that is sold out: {r}")
        ok(not g.errs, f"{t}: no errors: {g.errs[:2]}")
        g.context.close()


def part_looks(b, phone):
    t = f"[looks {'phone' if phone else 'computer'}]"
    X = "(s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/[\\u00a0\\u202f\\s]+/g, ' ').trim() : ''; }"
    g = page(b, phone)
    x = lambda s: g.evaluate(X, s)
    cart = lambda: g.evaluate("RQ.shop.cartLines().map((l) => l.id)")
    def open_(r, sel, ms=500):
        g.evaluate("(r) => { RQ.go(r); RQ.router(); }", r)
        g.wait_for_selector(sel, timeout=20000)
        g.wait_for_timeout(ms)
    def tap(sel, ms=400):
        g.evaluate("(s) => document.querySelector(s).click()", sel)
        g.wait_for_timeout(ms)
    g.evaluate("RQ.shop.signIn('kund@example.se', 'Kund', 'email')")
    # the look in the size the customer chose
    open_("look-mjukt-horn", ".lp-list")
    ok("5 137 kr" in x("#lpSum") and "4 623 kr" in x("#lpSum") and "4 623 kr" in x("#lpBuy .btn"), f"{t} the sum of the first sizes: {x('#lpSum')} / {x('#lpBuy .btn')}")
    g.select_option(".lp-item[data-h=ullmatta-fjord] .line-v", "ullmatta-fjord::1")
    g.select_option(".lp-item[data-h=linnekudde-ask] .line-v", "linnekudde-ask::1")
    g.wait_for_timeout(300)
    ok("6 637 kr" in x("#lpSum") and "5 973 kr" in x("#lpBuy .btn") and "3 990 kr" in x(".lp-item[data-h=ullmatta-fjord]"), f"{t} another size changes the row, the sum and the button: {x('#lpSum')} / {x('#lpBuy .btn')}")
    ok(g.evaluate("[...document.querySelectorAll('.lp-item[data-h=linnekudde-ask] img, .rc-layer img')].filter((i) => /linnekudde-ask-v1/.test(i.src)).length") == 2, f"{t} the colour follows into the row and the room picture")
    ok(g.evaluate("document.querySelector('.lp-item[data-h=ullmatta-fjord] option:last-child').disabled"), f"{t} the size that is sold out can't be chosen")
    # something in it sells out: said, not summed, no discount promised
    g.evaluate("RQ.byHandle('golvlampa-nord').soldOut = true; RQ.router()")
    g.wait_for_timeout(700)
    ok("Det som finns nu" in x("#lpSum") and "5 138 kr" in x("#lpSum") and "Golvlampa Nord" in x("#lpSum") and "Du sparar" not in x("#lpSum") and x("#lpBuy .btn") == "Handla det som finns · 5 138 kr", f"{t} a sold-out thing: {x('#lpSum')} / {x('#lpBuy .btn')}")
    ok("Slut just nu" in x(".lp-item[data-h=golvlampa-nord]") and not g.evaluate("!!document.querySelector('.lp-item[data-h=golvlampa-nord] .qadd')"), f"{t} its row says so and has no plus")
    tap("#lpBuy .btn")
    ok(cart() == ["plad-dis::0", "linnekudde-ask::1", "ullmatta-fjord::1"] and g.evaluate("RQ.shop.cartDiscount()") == 0, f"{t} what is left is bought in the chosen sizes: {cart()}")
    open_("looks", ".looks-grid")
    order = g.evaluate("[...document.querySelectorAll('main [data-lookbtn]')].map((e) => e.dataset.lookbtn)")
    ok(order[:1] == ["lugnt-badrum"], f"{t} a look that can be bought whole comes first: {order}")
    # back in stock: the rest at its own price, and the discount
    g.evaluate("RQ.byHandle('golvlampa-nord').soldOut = false; 0")
    open_("look-mjukt-horn", "#lpBuy .btn")
    tap("#lpBuy [data-look-add], #lpBuy .btn")
    ok(len(cart()) == 4 and g.evaluate("RQ.shop.cartDiscount()") == 664, f"{t} the rest makes the look whole: {cart()} {g.evaluate('RQ.shop.cartDiscount()')}")
    # in the cart the select changes what lies there
    g.select_option(".lp-item[data-h=ullmatta-fjord] .line-v", "ullmatta-fjord::0")
    g.wait_for_timeout(300)
    ok("ullmatta-fjord::0" in cart() and "ullmatta-fjord::1" not in cart(), f"{t} the size is changed in the cart too: {cart()}")
    g.select_option(".lp-item[data-h=ullmatta-fjord] .line-v", "ullmatta-fjord::1")
    # saved with its sizes, and an old one without them
    tap("[data-look-save]")
    ok(g.evaluate("RQ.shop.looks()[0].handles.join()") == "plad-dis,linnekudde-ask::1,golvlampa-nord,ullmatta-fjord::1", f"{t} the look is saved in the chosen sizes: {g.evaluate('RQ.shop.looks()[0].handles.join()')}")
    g.evaluate("RQ.shop.clearCart(); RQ.shop.saveLook(['ullmatta-fjord', 'korg-sjogras'], 'Gammal'); 0")
    open_("looks", ".mylook")
    mine = g.evaluate("[...document.querySelectorAll('.mylook')].map((e) => e.innerText.replace(/[\\u00a0\\u202f\\s]+/g, ' ').trim())")
    ok(any("5 973 kr" in m for m in mine) and any("Gammal" in m and "2 490 kr" in m and "Slut just nu" in m for m in mine), f"{t} saved looks are summed in their sizes: {mine}")
    # the moodboard: made from the look, with colours, a sum and a way to buy
    open_("look-mjukt-horn", "[data-board-new]")
    tap("[data-board-new]", 100)
    g.wait_for_selector("#mbBoard .mb-it", timeout=15000)
    g.wait_for_timeout(400)
    ok(g.evaluate("document.querySelectorAll('#mbBoard .mb-it').length") == 4 and "4 saker · 6 637 kr" in x(".mb-sum"), f"{t} the moodboard keeps the sizes: {x('.mb-sum')}")
    g.evaluate("[...document.querySelectorAll('.mb-it')].find((e) => /kudde/i.test(e.getAttribute('aria-label'))).click()")
    g.select_option("#mbVar", "0")
    g.wait_for_timeout(300)
    ok(not g.evaluate("[...document.querySelectorAll('.mb-it img')].some((i) => /ask-v1/.test(i.src))"), f"{t} another colour on the board")
    tap("#mbBuy")
    ok(sorted(cart()) == ["golvlampa-nord::0", "linnekudde-ask::0", "plad-dis::0", "ullmatta-fjord::1"], f"{t} the board is bought as it lies: {cart()}")
    tap("[data-mb-close]")
    # rooms and collections: a look or the picture, never a zero
    open_("rum-vardagsrum", "h1")
    ok(g.evaluate("!!document.querySelector('.rm-look a[href*=\"look-mjukt-horn\"]')") and "Handla rummet" not in x("main"), f"{t} the living room shows its look")
    open_("rum-sovrum", "h1")
    ok("Handla rummet" not in x("main") and g.evaluate("!!document.querySelector('main img[src*=\"rum/sovrum\"]')"), f"{t} a room without a look shows its picture")
    open_("kollektioner", ".colcard")
    ok(g.evaluate("[...document.querySelectorAll('.colcard')].map((e) => e.getAttribute('href').replace(/[/]$/, '').split('kollektion-').pop())") == ["vardagens-favoriter"], f"{t} only the collections with things in them")
    open_("kollektion-skandinaviskt-hemmaliv", ".empty")
    ok("Inga produkter här än" in x("main") and "Det här finns nu" in x("main") and "Inget matchar" not in x("main") and not g.evaluate("[...document.querySelectorAll('.toolbar')].some((e) => e.offsetParent)"), f"{t} an empty collection says so and shows what there is")
    open_("upptack", "h1")
    ok("Gå in i rummen" not in x("main") and not g.evaluate("!!document.querySelector('.journey')"), f"{t} no walk through rooms without things")
    # the empty cart talks about looks only when one can be bought
    g.evaluate("RQ.shop.clearCart(); 0")
    ok("färdig look" in g.evaluate("RQ.emptyCartHtml()"), f"{t} the empty cart suggests a look")
    g.evaluate("['golvlampa-nord', 'handduk-vag'].forEach((h) => { RQ.byHandle(h).soldOut = true; }); 0")
    ok("färdig look" not in g.evaluate("RQ.emptyCartHtml()") and "Det du lägger i varukorgen visas här" in g.evaluate("RQ.emptyCartHtml()"), f"{t} and not when none can")
    ok(not g.errs, f"{t} no errors {g.errs[:2]}")
    g.context.close()


def part_profil(b):
    t = "[profil]"
    X = "(s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/[\\u00a0\\u202f\\s]+/g, ' ').trim() : ''; }"
    for phone in (True, False):
        g = page(b, phone)
        x = lambda s: g.evaluate(X, s)
        g.evaluate("""RQ.shop.signIn('kund@example.se', 'Kund', 'email'); RQ.byHandle('golvlampa-nord').soldOut = true;
          window.__r = RQ.hem.create({ label: 'Prov', type: 'vardagsrum', style: null, items: [{ h: 'ullmatta-fjord', v: 1 }, { h: 'linnekudde-ask', v: 1 }, { h: 'golvlampa-nord', v: 0 }] }).id; RQ.go('mitt-hem')""")
        g.wait_for_selector(".mh-next", timeout=20000)
        ok("3 produkter · 4 339 kr" in x(".mh-next"), f"{t} the overview sums what can be bought: {x('.mh-next')}")
        g.evaluate("RQ.hem.openRoom(__r)")
        g.wait_for_selector("#hemList li", timeout=15000)
        g.wait_for_timeout(500)
        ok("3 990 kr · 200 × 300" in x("#hemList") and "349 kr · Salvia" in x("#hemList") and "Totalt 4 339 kr" in x("#hemList") and "Köp det som är kvar · 4 339 kr" in x("#hemList"), f"{t} the list keeps the sizes and the sum: {x('#hemList')}")
        ok("Slut just nu Byt" in x("#hemList li.out") and "Golvlampa Nord" in x("#hemList li.out"), f"{t} what has sold out is said, with a way out: {x('#hemList li.out')}")
        gaps = g.evaluate("[...document.querySelectorAll('[data-gap-add]')].map((e) => e.dataset.gapAdd)")
        ok(not {"golvlampa-nord", "korg-sjogras"} & set(gaps), f"{t} nothing sold out is suggested: {gaps}")
        g.evaluate("document.querySelector('#hemBuyRest').click()")
        g.wait_for_timeout(400)
        ok(g.evaluate("RQ.shop.cartLines().map((l) => l.id).sort().join()") == "linnekudde-ask::1,ullmatta-fjord::1", f"{t} the button buys those")
        for h in ("ullmatta-fjord", "linnekudde-ask"):
            g.evaluate("(h) => { const c = document.querySelector(`[data-bought=${h}]`); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }", h)
        ok("Det som är kvar är slut just nu" in x("#hemList") and "Allt i listan är köpt" not in x("#hemList"), f"{t} the rest is sold out, not bought: {x('#hemList')}")
        g.evaluate("document.querySelector('#hemList [data-fb-byt]').click()")
        g.wait_for_function("RQ.currentRoute() === 'mitt-rum' || document.querySelector('.pl-in, dialog[open]')", timeout=15000)
        ok(not g.errs, f"{t} no errors {g.errs[:2]}")
        g.context.close()


def part_listor(b):
    """Erbjudanden, Nyheter, saved and shared lists, Önska"""
    t = "[listor]"
    X = "(s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/[\\u00a0\\u202f\\s]+/g, ' ').trim() : ''; }"
    for phone in (True, False):
        g = page(b, phone)
        x = lambda s: g.evaluate(X, s)
        shown = lambda: g.evaluate("[...document.querySelectorAll('main article.card [data-wish]')].map((e) => e.dataset.wish)")
        # nothing on sale: the page says so, and the menus leave it out
        go(g, "erbjudanden")
        ok("Inga erbjudanden just nu" in x("main") and g.evaluate("document.documentElement.hasAttribute('data-no-offers')"), f"{t} nothing on sale: said, and out of the menus")
        # one thing with one price, and one size of a rug
        g.evaluate("""(() => { const a = RQ.byHandle('burkar-ros-3-pack'), r = RQ.byHandle('ullmatta-fjord'); a.was = 429; a.low30 = 399; a.vinfo[0].was = 429; a.vinfo[0].low30 = 399; r.vinfo[1].was = 4990; r.vinfo[1].low30 = 4490;
          RQ.shop.changed = ['burkar-ros-3-pack', 'ullmatta-fjord']; RQ.shop.emit('range'); })()""")
        ok(not g.evaluate("document.documentElement.hasAttribute('data-no-offers')"), f"{t} a lowered price brings Erbjudanden into the menus")
        go(g, "butik")
        go(g, "erbjudanden")
        ok(sorted(shown()[:2]) == ["burkar-ros-3-pack", "ullmatta-fjord"] and "Inga erbjudanden" not in x("main"), f"{t} the page shows what is on sale: {shown()}")
        ok("3 990 kr" in x("main .grid") and "4 490 kr" in x("main .grid") and "399 kr" in x("main .grid"), f"{t} with the size that is lowered, and the lowest price before: {x('main .grid')[:200]}")
        go(g, "hitta-ratt-ord")
        g.wait_for_function("window.RQ && RQ.stylistAnswer", timeout=20000)
        ok("Just nu har 2 saker nedsatt pris." in g.evaluate("RQ.stylistAnswer('Har ni rea?').text.join(' ')"), f"{t} the chat knows it")
        # news: everything is new in a new shop; later only what came within two months
        born = "(o) => RQ.PRODUCTS.forEach((p, i) => { p.born = new Date(Date.now() - (i < 3 ? 5 : o) * 864e5).toISOString().slice(0, 10); })"
        g.evaluate(born, 20)
        go(g, "nyheter")
        ok("eftersom butiken är ny" in g.evaluate("document.querySelector('main').textContent") and len(shown()) >= 12, f"{t} a new shop: everything is new, {len(shown())} things")
        g.evaluate(born, 200)
        go(g, "butik")
        go(g, "nyheter")
        three = g.evaluate("RQ.PRODUCTS.slice(0, 3).map((p) => p.handle)")
        ok(sorted(shown()[:3]) == sorted(three) and "eftersom butiken är ny" not in x("main"), f"{t} an older shop: only the new things {shown()[:4]}")
        # the saved list: what can be bought, and a link instead of a text
        g.evaluate("RQ.byHandle('golvlampa-nord').soldOut = true; ['golvlampa-nord', 'ullmatta-fjord', 'linnekudde-ask'].forEach((h) => RQ.shop.toggleWish(h))")
        go(g, "onskelista")
        ok("3 produkter · Från 2 839 kr · 1 slut just nu" in x(".listhead"), f"{t} the saved list sums what can be bought: {x('.listhead')}")
        ok(x("#allCart") == "Handla det som finns", f"{t} and says so on the button: {x('#allCart')}")
        g.evaluate("window.__c = ''; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => { window.__c = s; } }, configurable: true })")
        g.evaluate("(() => { const l = RQ.shop.createList('Sovrummet'); ['linnekudde-ask', 'golvlampa-nord'].forEach((h) => RQ.shop.toggleInList(l.id, h)); RQ.ss.set('rumiq-list', l.id); RQ.router(); })()")
        g.wait_for_timeout(300)
        g.evaluate("document.querySelector('#share').click()")
        g.wait_for_function("window.__c", timeout=5000)
        link = g.evaluate("window.__c")
        ok("/delad/#delad-" in link and link.endswith("~Sovrummet"), f"{t} a list of one's own is shared as a link with its name: {link}")
        g.evaluate("(r) => RQ.go(r)", link.split("#")[1])
        g.wait_for_timeout(500)
        ok("Sovrummets lista" in x("main h1") and "2 saker · 349 kr · 1 slut just nu" in x("main .lead") and x("#shAll") == "Handla det som finns", f"{t} who opens it sees the same: {x('main header')}")
        g.evaluate("document.querySelector('#shAll').click()")
        g.wait_for_timeout(400)
        if g.evaluate("!!document.querySelector('dialog[open], .sheet.open')"):
            g.evaluate("(document.querySelector('dialog[open] .btn, .sheet.open .btn') || document.body).click()")
            g.wait_for_timeout(400)
        ok(g.evaluate("RQ.shop.cartLines().map((l) => l.product.handle).join()") == "linnekudde-ask", f"{t} and buys what is there: {g.evaluate('RQ.shop.cartLines().map((l) => l.id).join()')}")
        # Önska: nothing the shop already sells
        go(g, "onska")
        ids = g.evaluate("[...document.querySelectorAll('[data-vote]')].map((e) => e.dataset.vote)")
        ok("ullmatta" not in ids and len(ids) >= 3, f"{t} nothing to vote for that the shop already has: {ids}")
        ok(not g.errs, f"{t} no errors {g.errs[:2]}")
        g.context.close()


if "hamta" in PARTS:
    part_hamta()
if "bygge" in PARTS:
    part_bygge()
if {"sidor", "rum", "storlek", "ai", "svep", "varianter", "produkt", "chatt", "matt", "looks", "profil", "listor"} & set(PARTS):
    def run(job):
        with sync_playwright() as p:
            b = p.chromium.launch()
            job(b)
            b.close()
    jobs = ([lambda b: part_sidor(b, True), lambda b: part_sidor(b, False)] if "sidor" in PARTS else []) + ([part_rum] if "rum" in PARTS else []) + ([part_storlek] if "storlek" in PARTS else []) + ([part_ai] if "ai" in PARTS else []) + ([part_chatt] if "chatt" in PARTS else []) + ([part_matt] if "matt" in PARTS else []) + ([lambda b: part_looks(b, True), lambda b: part_looks(b, False)] if "looks" in PARTS else []) + ([part_profil] if "profil" in PARTS else []) + ([part_listor] if "listor" in PARTS else []) + ([part_svep] if "svep" in PARTS else []) + ([part_varianter] if "varianter" in PARTS else []) + ([part_produkt] if "produkt" in PARTS else [])
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for f in [pool.submit(run, j) for j in jobs]:
            f.result()
shutil.rmtree(tmp, ignore_errors=True)
print(f"vagen_in: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
