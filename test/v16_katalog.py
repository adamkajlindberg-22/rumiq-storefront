#!/usr/bin/env python3
"""v16 katalog: is the site ready for the real range? Run after `python3 tools/build.py`:  python3 test/v16_katalog.py
The example products are put in before the real ones come from Shopify. This test adds 120 made-up products to them
in the browser, with the odd things a real range has: a very long name, 9 kr and 49 990 kr, a sale, twelve variants,
variants with their own prices, one variant sold out, a whole product sold out, no size, no texts, no style or room,
no colour tone, no pictures, and characters like & < > " '. Then it goes through the shop, the product pages,
search, sorting, the cart and checkout, Svep, Mitt rum and Fråga RumIQ on a phone and a desktop, and checks that
nothing breaks, spills over the edge or shows the wrong price."""
import http.server, importlib.util, re, socketserver, sys, threading
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _signed  # noqa: F401,E402  (Mitt rum and the stylist need an account)

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


spec = importlib.util.spec_from_file_location("build", ROOT / "tools/build.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)
PFX = urlparse(build.SITE).path.rstrip("/")
SYN = re.compile(r"/assets/img/(p|cut|d)/syn-\d+-(.+)$")


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split("?")[0]
        if not p.startswith(PFX + "/"):
            self.send_error(404)
            return
        m = SYN.search(p)
        if m:  # a made-up product shows the pictures of the product it was made from
            p = p[: m.start()] + f"/assets/img/{m.group(1)}/{m.group(2)}"
        rel = p[len(PFX):]
        f = ROOT / rel.lstrip("/")
        if f.is_dir():
            f = f / "index.html"
        if not f.exists():
            body = (ROOT / "404.html").read_bytes()
            self.send_response(404); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(body))); self.end_headers()
            self.wfile.write(body)
            return
        self.path = rel
        return super().do_GET()


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}{PFX}/"
CONSENT = "localStorage.setItem('rumiq-consent', JSON.stringify({stats:false, mkt:false, at:'2026-11-24'}));"

# The made-up range: added to RQ.PRODUCTS the moment data.js sets it. Handles are syn-<n>-<the product it copies>.
SYNTH = r"""(() => {
  const R = (window.RQ = window.RQ || {}); let list;
  const make = (base) => { const out = [];
    for (let i = 0; i < 120; i++) { const t = base[i % base.length], q = JSON.parse(JSON.stringify(t));
      q.handle = 'syn-' + i + '-' + t.handle; q.name = t.name.replace(/\s+\d.*$/, '') + ' nr ' + (i + 1); q.en = q.name; q.featured = false; q.added = i % 40;
      q.collections = []; delete q.sku;
      out.push(q); }
    const at = (i) => out[i];
    at(0).name = 'Handvävd ullmatta med fransar i naturligt oblekt ull från Nya Zeeland, extra stor för vardagsrum och matplats'; at(0).handle = 'syn-0-' + base[0].handle;
    at(1).price = 9; at(1).name = 'Billig sak nr 2';
    at(2).price = 49990; at(2).name = 'Dyr soffa nr 3';
    at(3).was = Math.round(at(3).price * 1.5); at(3).low30 = at(3).was;
    at(4).variants = Array.from({ length: 12 }, (_, k) => 'Variant med ett ganska långt namn ' + (k + 1));
    at(5).size = undefined; at(5).use = []; at(5).story = ''; at(5).short = '';
    at(6).name = 'Kudde "Ränder" & <b>fet</b> \'test\' nr 7';
    at(7).styles = []; at(7).rooms = []; at(7).needs = []; at(7).gift = []; at(7).occ = [];
    at(8).tone = [];
    at(9).care = [];
    at(10).handle = 'syn-10-utan-bilder'; at(10).name = 'Utan bilder nr 11';
    at(11).variants = ['160 × 230', '200 × 300', '250 × 350']; at(11).vinfo = [{ price: 1490 }, { price: 2490, was: 2990, low30: 2990 }, { price: 3490, soldOut: true }]; at(11).option = 'Storlek'; at(11).price = 1490;
    at(12).soldOut = true; at(12).name = 'Slutsåld nr 13';
    return out; };
  Object.defineProperty(R, 'PRODUCTS', { configurable: true, get() { return list; }, set(v) { list = v.concat(make(v)); } });
})();"""

OVER = "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
# a card or text box whose words stick out of it
SPILL = """() => [...document.querySelectorAll('#view .card, #view .pinfo h1, #view .priceline')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2).map((e) => (e.className || e.tagName) + ': ' + e.textContent.trim().slice(0, 40)).slice(0, 5)"""


def context(b, W, Hh, mobile):
    ctx = b.new_context(viewport={"width": W, "height": Hh}, has_touch=mobile, is_mobile=mobile)
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    ctx.add_init_script(CONSENT + "localStorage.removeItem('rumiq-cart');")
    ctx.add_init_script(SYNTH)
    return ctx


def page(ctx):
    pg = ctx.new_page()
    pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    return pg


def go(pg, hash_):
    pg.evaluate(f"location.hash = '{hash_}'")
    pg.wait_for_timeout(450)


with sync_playwright() as p:
    b = p.chromium.launch()
    for W, Hh, mobile in ((390, 844, True), (1280, 800, False)):
        tag = f"[{W}]"
        ctx = context(b, W, Hh, mobile)
        pg = page(ctx)
        pg.goto(BASE + "butik/", wait_until="load"); pg.wait_for_timeout(600)
        total = pg.evaluate("RQ.PRODUCTS.length")
        hs = pg.evaluate("RQ.PRODUCTS.filter((p) => p.handle.startsWith('syn-')).map((p) => p.handle)")
        ok(total >= 150 and len(hs) == 120, f"{tag} the made-up range is in: {total} products, {len(hs)} made up")

        # 1. the shop with every product
        pg.evaluate("(async () => { for (let i = 0; i < 30; i++) { const m = [...document.querySelectorAll('#view button')].find((b) => /Visa fler|Visa alla/.test(b.textContent) && b.offsetParent); if (!m) break; m.click(); await new Promise((r) => setTimeout(r, 120)); } })()")
        pg.wait_for_timeout(1500)
        cards = pg.evaluate("document.querySelectorAll('#view .card').length")
        ok(cards >= 60, f"{tag} the shop shows the range: {cards} cards")
        ok(pg.evaluate(OVER) <= 1, f"{tag} the shop does not spill sideways: {pg.evaluate(OVER)}")
        ok(not pg.evaluate(SPILL), f"{tag} no card spills: {pg.evaluate(SPILL)}")
        noprice = pg.evaluate("[...document.querySelectorAll('#view .card')].filter((c) => !/\\d kr/.test(c.textContent)).length")
        ok(noprice == 0, f"{tag} every card has a price: {noprice} without")
        bad = pg.evaluate("[...document.querySelectorAll('#view .card')].filter((c) => /undefined|NaN|null|\\[object/.test(c.textContent)).length")
        ok(bad == 0, f"{tag} no card says undefined/NaN: {bad}")
        ok(not pg.errs, f"{tag} the shop has no script errors: {pg.errs[:2]}")

        # 2. sorting by price puts 9 kr first and 49 990 kr last
        lo = pg.evaluate("RQ.shop.list({ sort: 'asc' })[0].price"); hi = pg.evaluate("RQ.shop.list({ sort: 'desc' })[0].price")
        ok(lo == 9 and hi == 49990, f"{tag} sorting by price: lowest {lo}, highest {hi}")

        # 3. every odd product page
        for i in list(range(13)) + [40, 77, 119]:
            h = hs[i] if i != 10 else "syn-10-utan-bilder"
            pg.errs.clear()
            go(pg, "produkt-" + h)
            st = pg.evaluate("""() => ({ h1: (document.querySelector('#view h1') || {}).textContent || '', price: (document.querySelector('#view .priceline') || {}).textContent || '',
              parts: (RQ.partErrors || []).slice(), bad: /undefined|NaN|\\[object/.test(document.querySelector('#view').innerText) })""")
            ok(st["h1"].strip() != "", f"{tag} {h}: has a heading")
            ok(re.search(r"\d kr", st["price"]), f"{tag} {h}: has a price ({st['price'][:40]!r})")
            ok(not st["bad"], f"{tag} {h}: no undefined/NaN on the page")
            ok(not pg.errs and not st["parts"], f"{tag} {h}: no errors {pg.errs[:2]} {st['parts'][:2]}")
            ok(pg.evaluate(OVER) <= 1, f"{tag} {h}: does not spill sideways ({pg.evaluate(OVER)})")
            pg.evaluate("RQ.partErrors && (RQ.partErrors.length = 0)")
        # the long name, the dear one and the cheap one show as written
        go(pg, "produkt-" + hs[2])
        ok("49 990 kr" in pg.evaluate("document.querySelector('#view .priceline').textContent").replace("\u00a0", " "), f"{tag} 49 990 kr is shown with a space")
        go(pg, "produkt-" + hs[6])
        ok(pg.evaluate("document.querySelector('#view h1').textContent").startswith('Kudde "Ränder" & <b>'), f"{tag} the name with & < > is shown as text, not as code")
        ok(pg.evaluate("!document.querySelector('#view h1 b')"), f"{tag} no tag sneaks in from a name")
        go(pg, "produkt-" + hs[3])
        ok(pg.evaluate("!!document.querySelector('#view .pprice.sale') && /Tidigare lägsta pris/.test(document.querySelector('#view .priceline').textContent)"), f"{tag} a sale shows the 30-day lowest price")

        # 4. variants with their own prices, one sold out; a sold-out product
        go(pg, "produkt-" + hs[11])
        v = pg.evaluate("""() => { const p = document.querySelector('#view .priceline').textContent, lbl = (document.querySelector('#view .opt .lbl') || {}).textContent || '',
          bs = [...document.querySelectorAll('#view .swatch-row [data-v]')]; return { p, lbl, n: bs.length, dis: bs.map((b) => b.classList.contains('slut') && /slut/.test(b.textContent)) }; }""")
        ok(v["lbl"].startswith("Storlek"), f"{tag} size variants are called Storlek, not Färg: {v['lbl']!r}")
        ok("1 490 kr" in v["p"].replace("\u00a0", " "), f"{tag} the first size's price is shown: {v['p'][:40]!r}")
        ok(v["n"] == 3 and v["dis"] == [False, False, True], f"{tag} the sold-out size is marked: {v['dis']}")
        pg.click("#view .swatch-row [data-v$='::2']"); pg.wait_for_timeout(150)
        ok(pg.evaluate("document.querySelector('#add').disabled && !!document.querySelector('#outNote:not([hidden]) form[data-notify$=\"/250-x-350\"], #outNote:not([hidden]) form[data-notify*=\"/\"]')"), f"{tag} it can be looked at and asked for, not bought")
        pg.click("#view .swatch-row [data-v$='::1']"); pg.wait_for_timeout(200)
        p2 = pg.evaluate("document.querySelector('#view .priceline').textContent").replace("\u00a0", " ")
        ok("2 490 kr" in p2 and "Tidigare lägsta pris" in p2, f"{tag} picking 200 × 300 shows its own price and sale: {p2[:60]!r}")
        sn = pg.evaluate("(document.querySelector('#view .ship-note') || {}).textContent || ''").replace("\u00a0", " ")
        ok("1 490" not in sn and ("2 490 kr" in sn or "Frakt" in sn), f"{tag} the shipping line follows the size: {sn!r}")
        ok(pg.evaluate("document.querySelector('#bbPrice').textContent").replace("\u00a0", " ") == "2 490 kr", f"{tag} the buy bar shows the size's price")
        pg.evaluate("RQ.shop.clearCart()"); pg.click("#add"); pg.wait_for_timeout(250)
        line = pg.evaluate("RQ.shop.cartLines().map((l) => [l.variant.title, l.lineTotal])")
        ok(line == [["200 × 300", 2490]], f"{tag} the cart gets the picked size at its price: {line}")
        go(pg, "produkt-" + hs[12])
        so = pg.evaluate("""() => { const a = document.querySelector('#add'); return { dis: !!a && a.disabled, txt: a ? a.textContent.trim() : '', note: document.querySelector('#view .pinfo').textContent }; }""")
        ok(so["dis"] and "Slut" in so["txt"], f"{tag} a sold-out product cannot be added: {so['txt']!r}")
        ok(pg.evaluate(f"RQ.shop.addToCart('{hs[12]}::0') === false"), f"{tag} the cart refuses a sold-out product")
        ok(pg.evaluate("!!document.querySelector('#view .out-note form[data-notify]') && document.querySelectorAll('#view form[data-notify]').length === 1"), f"{tag} a sold-out product offers Säg till när den finns, once")
        ok(pg.evaluate("!document.querySelector('#view .pinfo .lk, #view .pinfo [class*=leverans]') || !/Beställ/.test(document.querySelector('#view .pinfo').innerText)"), f"{tag} a sold-out product does not promise a delivery date")
        go(pg, "butik")
        card = pg.evaluate(f"(() => {{ const c = document.querySelector('#view .card a[href*=\"{hs[12]}\"]'); return c ? c.closest('.card').textContent : ''; }})()")
        ok(card == "" or "Slut" in card, f"{tag} a sold-out card says so: {card[:60]!r}")
        card = pg.evaluate(f"(() => {{ const c = document.querySelector('#view .card a[href*=\"{hs[11]}\"]'); return c ? c.closest('.card').textContent : ''; }})()").replace("\u00a0", " ")
        ok(card == "" or "Från 1 490 kr" in card, f"{tag} a card whose sizes cost different says från: {card[-40:]!r}")
        ok(pg.evaluate(f"!RQ.shop.list().slice(0, -3).some((p) => p.handle === '{hs[12]}')"), f"{tag} a sold-out product comes last in the shop")
        pg.evaluate("RQ.shop.clearCart()")

        # 5. a big cart and the checkout total
        pg.evaluate(f"{hs!r}.slice(13, 38).forEach((h) => RQ.shop.addToCart(h + '::0', 2))")
        sub = pg.evaluate("RQ.shop.cartSubtotal()"); want = pg.evaluate(f"{hs!r}.slice(13, 38).reduce((s, h) => s + RQ.byHandle(h).price * 2, 0)")
        ok(sub == want and pg.evaluate("RQ.shop.cartCount()") == 50, f"{tag} 25 products × 2 in the cart: {sub} vs {want}")
        pg.errs.clear(); go(pg, "varukorg")
        ok(not pg.errs and pg.evaluate(OVER) <= 1, f"{tag} the big cart page: errors {pg.errs[:2]}, spill {pg.evaluate(OVER)}")
        go(pg, "kassa")
        txt = pg.evaluate("document.querySelector('#view').innerText").replace("\u00a0", " ")
        tot = pg.evaluate("RQ.shop.kr(RQ.shop.cartTotalBeforeShipping())").replace("\u00a0", " ")
        ok(tot in txt, f"{tag} the checkout shows the total {tot}")
        ok(not pg.errs and pg.evaluate(OVER) <= 1, f"{tag} the checkout: errors {pg.errs[:2]}")
        pg.evaluate("RQ.shop.clearCart()")

        # 6. search finds a made-up product by a word in its long name, and copes with odd characters
        res = pg.evaluate("RQ.shop.search('ullmatta fransar').list.map((p) => p.handle)")
        ok(hs[0] in res[:3], f"{tag} search finds the long-named rug: {res[:3]}")
        ok(pg.evaluate("Array.isArray(RQ.shop.search('<b> & \"').list)"), f"{tag} search copes with odd characters")

        # 7. Svep, Mitt rum and Fråga RumIQ with the whole range
        pg.errs.clear(); go(pg, "svep"); pg.wait_for_timeout(500)
        for _ in range(25):
            pg.evaluate("(() => { const b = document.querySelector('#svYes, #svNo'); b && b.click(); })()"); pg.wait_for_timeout(60)
        ok(not pg.errs, f"{tag} Svep through 25 cards: {pg.errs[:2]}")
        for h in (hs[5], hs[7], "syn-10-utan-bilder", hs[11]):
            pg.errs.clear(); go(pg, "mitt-rum-" + h); pg.wait_for_timeout(500)
            pg.evaluate("(() => { const b = document.querySelector('[data-room-sample-now]'); b && b.click(); })()"); pg.wait_for_timeout(700)
            ok(not pg.errs, f"{tag} Mitt rum with {h}: {pg.errs[:2]}")
        pg.errs.clear(); go(pg, "produkt-" + hs[5])
        if pg.evaluate("!!document.querySelector('#askBtn')"):
            pg.evaluate("scrollTo(0, document.querySelector('#add').getBoundingClientRect().bottom + scrollY - 200)"); pg.wait_for_timeout(500)  # the chat button waits while the buy button is under it
            pg.evaluate("scrollBy(0, -90)"); pg.wait_for_timeout(150); pg.evaluate("scrollBy(0, -90)"); pg.wait_for_timeout(700)
            pg.click("#askBtn"); pg.wait_for_timeout(300)
            pg.fill("#askIn", "Hur sköter jag den?"); pg.press("#askIn", "Enter"); pg.wait_for_timeout(700)
        ok(not pg.errs, f"{tag} Fråga RumIQ on a product without texts: {pg.errs[:2]}")
        ctx.close()
    b.close()

print(f"\n{n - len(fails)} of {n} checks passed")
sys.exit(1 if fails else 0)
