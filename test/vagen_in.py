#!/usr/bin/env python3
"""The way in for the real range: from the shop in Shopify to every page.   python3 test/vagen_in.py [hamta|sidor|rum|bygge]
A made-up Shopify shop (test/_butik.py) with sixteen products that have nothing in common with the examples is fetched with
tools/hamta_produkter.py into a folder of its own. Then the whole site is used with that range and none of the examples:
  hamta   the data: names, texts, variants, measurements, sales, English, the pictures, the looks, what is said to be missing
  sidor   every page on a phone and a computer: no crash, no empty part, no example product left in a text or a picture
  rum     every product in every sample room in Mitt rum, the product page's own pictures, the chat, Svep, search
  bygge   the built file without the examples, and the addresses the pages get
Nothing is written in the project. A part given on the line runs alone."""
import concurrent.futures, http.server, json, os, re, shutil, socketserver, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "test"), str(ROOT / "tools")]
import _butik  # noqa: E402

PARTS = sys.argv[1:] or ["hamta", "sidor", "rum", "bygge"]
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
if {"sidor", "rum"} & set(PARTS):
    def run(job):
        with sync_playwright() as p:
            b = p.chromium.launch()
            job(b)
            b.close()
    jobs = ([lambda b: part_sidor(b, True), lambda b: part_sidor(b, False)] if "sidor" in PARTS else []) + ([part_rum] if "rum" in PARTS else [])
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for f in [pool.submit(run, j) for j in jobs]:
            f.result()
shutil.rmtree(tmp, ignore_errors=True)
print(f"vagen_in: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
