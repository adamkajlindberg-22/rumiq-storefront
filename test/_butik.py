"""A made-up Shopify shop for the tests (vagen_in.py, kassa_shopify.py). Not a test of its own.
It answers the site's and the importer's questions the way the Storefront API does (2026-10), with sixteen products that have
nothing in common with the examples: other names, other handles, other sizes. Their pictures are put together from the example
pictures: some on white ground, some in a room, one lamp switched off, one rug from above."""
import http.server, io, json, os, re, socketserver, subprocess, sys, threading
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GID = "gid://shopify/"


def _white(cut, size=1500, share=0.72):
    im = Image.open(ROOT / f"assets/img/cut/{cut}.webp").convert("RGBA")
    k = min(size * share / im.width, size * share / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (255, 255, 255, 255))
    out.alpha_composite(im, ((size - im.width) // 2, (size - im.height) // 2))
    return out.convert("RGB")


def _rug():
    rng = np.random.default_rng(3)
    a = np.full((1500, 1500, 3), 255, np.float32)
    h, w = 1240, 860
    y, x = np.mgrid[0:h, 0:w]
    body = np.stack([np.full((h, w), v, np.float32) for v in (196, 178, 150)], 2) + rng.normal(0, 7, (h, w, 1)) + (((y // 60) % 2) * 9)[..., None]
    a[130:130 + h, 320:320 + w] = body
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def _room(p, w=1600):
    return Image.open(ROOT / f"assets/img/p/{p}-1400.webp").convert("RGB")


PICS = {
    "lampa-rum": lambda: _room("svamp-uppladdningsbar-lampa"), "lampa-vit": lambda: _white("svamp-uppladdningsbar-lampa"), "lampa-av": lambda: _room("svamp-uppladdningsbar-lampa-off"),
    "spegel-vit": lambda: _white("sten-mattallrik"), "matta-vit": _rug, "matta-rum": lambda: _room("strand-jutematta"), "kudde-rum": lambda: _room("lin-kuddfodral"), "kudde-vit": lambda: _white("lin-kuddfodral-rum"),
    "kudde-gron": lambda: Image.fromarray(np.clip(np.asarray(_white("lin-kuddfodral-rum")).astype(np.float32) * [0.8, 0.95, 0.78] + (np.asarray(_white("lin-kuddfodral-rum")).min(2, keepdims=True) > 250) * 60, 0, 255).astype(np.uint8)),
    "plad-rum": lambda: _room("plad-ullblandning-havre"), "plad-vit": lambda: _white("plad-ullblandning-havre"), "vas-vit": lambda: _white("sand-keramikvas"), "tavla-vit": lambda: _white("affisch-linje-ekram"), "tavla-rum": lambda: _room("affisch-linje-ekram"),
    "mugg-vit": lambda: _white("sten-skal"), "gardin-rum": lambda: _room("dagsljus-linnegardin-2-pack"), "gardin-vit": lambda: _white("dagsljus-linnegardin-2-pack", share=0.94), "sang-rum": lambda: _room("vila-paslakanset-linne"), "sang-vit": lambda: _white("vila-paslakanset-linne"),
    "korg-vit": lambda: _white("flatad-forvaringskorg"), "korg-rum": lambda: _room("flatad-forvaringskorg"), "tak-vit": lambda: _white("glob-bordslampa-opalglas"), "ljus-vit": lambda: _white("glod-doftljus-keramik"), "ljus-rum": lambda: _room("glod-doftljus-keramik"),
    "bricka-rum": lambda: _room("skarbrada-ek-med-handtag"), "burk-vit": lambda: _white("forradsburkar-glas-ek-3-pack"), "kruka-vit": lambda: _white("terrakottakruka-rafflad"), "handduk-vit": lambda: _white("vaffelhandduk-bomull"), "handduk-rum": lambda: _room("vaffelhandduk-bomull"),
    "look": lambda: Image.open(ROOT / "assets/img/rum/vardagsrum-1600.webp").convert("RGB"),
}
_done, _lock = {}, threading.Lock()


def pic(name):
    with _lock:
        if name not in _done:
            b = io.BytesIO()
            PICS[name]().save(b, "JPEG", quality=92)
            _done[name] = b.getvalue()
        return _done[name]


# handle, Swedish name, English name, price, tags, pictures (name, alt text), more
SHOP = [
    ("golvlampa-nord", "Golvlampa Nord", "Nord floor lamp", 1499, ["kategori:belysning-atmosfar", "rum:vardagsrum", "rum:sovrum", "stil:minimalistisk", "behov:ljus", "utvald", "present:van"], [("lampa-rum", "Lampan bredvid en fåtölj"), ("lampa-vit", ""), ("lampa-av", "Släckt")], {"w": 32, "h": 148, "material": "Pulverlackat stål", "kg": 4.2, "facts": ("Sockel: E27\nLjuskälla: ingår inte\nKabel: 180 cm, svart", "Socket: E27\nBulb: not included\nCable: 180 cm, black"), "rating": (4.6, 23)}),
    ("vaggspegel-rund-60-cm", "Väggspegel rund 60 cm", "Round wall mirror, 60 cm", 899, ["kategori:tavlor-vaggar", "rum:hall", "rum:badrum", "stil:klassisk"], [("spegel-vit", "")], {"w": 60, "h": 60, "material": "Glas och ek"}),
    ("ullmatta-fjord", "Ullmatta Fjord", "Fjord wool rug", 2490, ["kategori:hem-inredning", "rum:vardagsrum", "rum:sovrum", "stil:skandinavisk", "skotsel:ull"], [("matta-rum", ""), ("matta-vit", "Uppifrån")], {"w": 230, "d": 160, "material": "Ull", "option": "Storlek", "vs": [("160 × 230", 2490, 0, True, None), ("200 × 300", 3990, 4990, True, None), ("250 × 350", 5490, 0, False, None)]}),
    ("linnekudde-ask", "Linnekudde Ask", "Ask linen cushion", 349, ["kategori:hem-inredning", "rum:vardagsrum", "rum:sovrum", "stil:mjuk", "stil:skandinavisk", "skotsel:lin", "utvald", "present:familj"], [("kudde-rum", ""), ("kudde-vit", ""), ("kudde-gron", "")], {"w": 50, "h": 50, "material": "100 % lin", "option": "Färg", "vs": [("Havre", 349, 0, True, "kudde-vit"), ("Salvia", 349, 0, True, "kudde-gron")]}),
    ("plad-dis", "Pläd Dis", "Dis throw", 799, ["kategori:sovrum-komfort", "rum:vardagsrum", "rum:sovrum", "stil:mjuk", "skotsel:ull", "present:van", "tillfalle:tack"], [("plad-rum", ""), ("plad-vit", "")], {"w": 130, "d": 180, "material": "Ull och bomull"}),
    ("vas-ler", "Vas Ler", "Ler vase", 449, ["kategori:hem-inredning", "rum:vardagsrum", "rum:kok", "stil:klassisk", "behov:detaljer", "present:vard", "tillfalle:fodelsedag"], [("vas-vit", "")], {"w": 18, "h": 24, "material": "Keramik"}),
    ("affisch-skog-50x70", "Affisch Skog 50 × 70", "Forest print, 50 × 70", 399, ["kategori:tavlor-vaggar", "rum:vardagsrum", "rum:hemmakontor", "rum:hall", "stil:minimalistisk", "skotsel:papper"], [("tavla-rum", ""), ("tavla-vit", "")], {"w": 50, "h": 70, "material": "Papper och ek"}),
    ("mugg-sten", "Mugg Sten", "Sten mug", 129, ["kategori:kok-matplats", "rum:kok", "stil:skandinavisk", "kuvert"], [("mugg-vit", "")], {"w": 9, "h": 9, "material": "Stengods", "ean": "7340000000017"}),
    ("gardin-sol-2-pack", "Gardin Sol 2-pack", "Sol curtains, 2 pack", 899, ["kategori:hem-inredning", "rum:vardagsrum", "rum:sovrum", "stil:skandinavisk", "skotsel:lin"], [("gardin-rum", ""), ("gardin-vit", "")], {"w": 140, "h": 250, "material": "Lin", "care": ("Tvättas i 30 °C, fintvätt\nStryk på baksidan medan tyget är fuktigt", "Wash at 30 °C, gentle cycle\nIron on the back while damp")}),
    ("sangklader-moln", "Sängkläder Moln", "Moln bed set", 1199, ["kategori:sovrum-komfort", "rum:sovrum", "stil:mjuk", "skotsel:bomull"], [("sang-rum", ""), ("sang-vit", "")], {"w": 150, "d": 210, "material": "Tvättad bomull"}),
    ("korg-sjogras", "Korg Sjögräs", "Seagrass basket", 299, ["kategori:forvaring-organisering", "rum:hall", "rum:badrum", "stil:skandinavisk", "behov:forvaring", "skotsel:korg"], [("korg-rum", ""), ("korg-vit", ""), ("korg-rum", "Detalj av flätningen")], {"w": 38, "h": 40, "material": "Sjögräs", "out": True}),
    ("taklampa-mane", "Taklampa Måne", "Måne ceiling lamp", 1290, ["kategori:belysning-atmosfar", "rum:kok", "rum:hall", "plats:tak", "stil:minimalistisk", "behov:ljus"], [("tak-vit", "")], {"w": 40, "h": 45, "material": "Opalglas"}),
    ("doftljus-kvall", "Doftljus Kväll", "Evening scented candle", 199, ["kategori:belysning-atmosfar", "rum:badrum", "rum:vardagsrum", "stil:mjuk", "present:vard", "tillfalle:jul", "skotsel:ljus"], [("ljus-rum", ""), ("ljus-vit", "")], {"w": 9, "h": 11, "material": "Sojavax"}),
    ("serveringsbricka-lon", "Serveringsbricka Lön", "Lön serving tray", 349, ["kategori:kok-matplats", "rum:kok", "stil:klassisk"], [("bricka-rum", "")], {"w": 45, "d": 30, "material": "Ek"}),  # no picture on white
    ("burkar-ros-3-pack", "Burkar Ros 3-pack", "Ros jars, 3 pack", 329, ["kategori:kok-matplats", "rum:kok", "stil:skandinavisk", "behov:forvaring"], [("burk-vit", "")], {"w": 12, "h": 20, "material": "Glas", "was": 429}),
    ("kruka-gard", "Kruka Gård", "Gård pot", 259, ["rum:uteliv", "stil:klassisk", "fel:tagg"], [("kruka-vit", "")], {"material": "Terrakotta"}),  # no category, no size
    ("handduk-vag", "Handduk Våg", "Våg towel", 179, ["kategori:badrum-valmaende", "rum:badrum", "stil:mjuk", "skotsel:bomull"], [("handduk-rum", ""), ("handduk-vit", "")], {"w": 70, "d": 140, "material": "Bomull"}),
]
LOOKS = [("look-mjukt-horn", "Mjukt hörn", "Soft corner", "Pläden, kudden och ett lågt ljus.", "The throw, the cushion and a low light.", "vardagsrum", ["plad-dis", "linnekudde-ask", "golvlampa-nord", "ullmatta-fjord"], "look"),
         ("look-lugnt-badrum", "Lugnt badrum", "Calm bathroom", "Mjuka handdukar och ett tänt ljus.", "Soft towels and a lit candle.", "", ["handduk-vag", "doftljus-kvall"], None),
         ("look-for-tunn", "För tunn", "Too thin", "Bara en sak.", "One thing only.", "", ["vas-ler"], None)]


class Shop:
    """The shop's state can be changed by a test: shop.price["golvlampa-nord"] = 1299, shop.out.add("vas-ler")."""

    def __init__(self):
        self.price, self.out, self.asked, self.carts, self.fail = {}, set(), [], [], None
        self.codes, self.paid = {"SVEP": (0.1, None, 3), "LOOK-MJUKT-HORN": (0.1, LOOKS[0][6], 4), "LOOK-LUGNT-BADRUM": (0.1, LOOKS[1][6], 2)}, set()  # a code: (rate, the products it covers or None = all, how many are needed)
        self.left, self.ship = {}, [("Ombud eller paketskåp", 49, 799), ("Hem till dörren", 89, 0)]  # left: how many there are of a thing. ship: name, price, free from
        me = self

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, code, body, kind):
                self.send_response(code)
                for k, v in (("Content-Type", kind), ("Content-Length", str(len(body))), ("Access-Control-Allow-Origin", "*"), ("Access-Control-Allow-Headers", "*")):
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(body)

            def do_OPTIONS(self):
                self._send(204, b"", "text/plain")

            def do_GET(self):
                name = self.path.split("?")[0].rsplit("/", 1)[-1].replace(".jpg", "")
                if name in PICS:
                    return self._send(200, pic(name), "image/jpeg")
                self._send(200, "<h1>Shopifys kassa</h1>".encode(), "text/html; charset=utf-8")

            def do_POST(self):
                q = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                me.asked.append((dict(self.headers), q))
                if me.fail:
                    return self._send(me.fail, b"{}", "application/json")
                self._send(200, json.dumps({"data": me.answer(q["query"], q.get("variables") or {})}).encode(), "application/json")

        class T(socketserver.ThreadingTCPServer):
            daemon_threads = True

            def handle_error(self, *a):
                pass
        self.srv = T(("127.0.0.1", 0), H)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.srv.server_address[1]}"
        self.url = self.base + "/api/2026-10/graphql.json"

    # ---- the answers
    def variants(self, i, s, en=False):
        h, name, _, price, _, pics, x = s
        rows = x.get("vs") or [("Default Title", price, x.get("was", 0), not x.get("out"), None)]
        eng = {"Havre": "Oat", "Salvia": "Sage"}
        ids = {p: f"{GID}ProductImage/{i}{k}" for k, (p, _) in enumerate(pics)}
        out = []
        for k, (t, pr, was, ok, im) in enumerate(rows):
            pr = self.price.get(h, pr) if len(rows) == 1 else self.price.get(f"{h}::{k}", pr)
            out.append({"id": f"{GID}ProductVariant/{1000 + i * 10 + k}", "title": eng.get(t, t) if en else t, "sku": f"RQ-{i:02d}-{k}", "barcode": x.get("ean"), "availableForSale": ok and h not in self.out and f"{h}::{k}" not in self.out,
                        "weight": x.get("kg", 0), "weightUnit": "KILOGRAMS", "price": {"amount": f"{pr:.1f}", "currencyCode": "SEK"}, "compareAtPrice": {"amount": f"{was:.1f}"} if was else None,
                        "selectedOptions": [{"name": x.get("option", "Title"), "value": eng.get(t, t) if en else t}], "image": {"id": ids[im]} if im else None})
        return out

    def product(self, i, s, en):
        h, name, eng, price, tags, pics, x = s
        vs = self.variants(i, s, en)
        text = (f"<p>{eng} in {x['material'].lower()}.</p><p>Made for every day, and nice to look at.</p><ul><li>Put it where the light is good.</li></ul>" if en
                else f"<p>{name} i {x['material'].lower()}. Lugn form och ett material som håller.</p><p>Gjord för vardagen och fin att se på.</p><p>Den blir vackrare med åren.</p><ul><li>Ställ den där ljuset är bra.</li><li>Torka av den ibland.</li></ul>")
        mf = {"material": x.get("material"), "width_cm": x.get("w"), "height_cm": x.get("h"), "depth_cm": json.dumps({"value": x["d"] * 10, "unit": "mm"}) if x.get("d") else None, "maker": "Hemma AB, Fabriksgatan 1, Borås", "safety": "Inga särskilda risker vid normal användning.",
              "facts": (x.get("facts") or ("", ""))[1 if en else 0], "care": (x.get("care") or ("", ""))[1 if en else 0], "rating": json.dumps({"scale_min": "1.0", "scale_max": "5.0", "value": str(x["rating"][0])}) if x.get("rating") else None, "rating_count": (x.get("rating") or (0, 0))[1]}
        return {"id": f"{GID}Product/{i}", "handle": h, "title": eng if en else name, "descriptionHtml": text, "productType": "", "vendor": "Hemma", "tags": tags, "publishedAt": "2027-01-02T08:00:00Z", "availableForSale": any(v["availableForSale"] for v in vs),
                "collections": {"nodes": [{"handle": "vardagens-favoriter"}, {"handle": "allt"}]}, "options": [{"name": ("Colour" if x.get("option") == "Färg" else "Size") if en and x.get("option") else x.get("option", "Title"), "optionValues": [{"name": v["title"], "swatch": None} for v in vs]}],
                "images": {"nodes": [{"id": f"{GID}ProductImage/{i}{k}", "url": f"{self.base}/bild/{p}.jpg?v={k}", "altText": alt or None, "width": 1500, "height": 1500} for k, (p, alt) in enumerate(pics)]},
                "variants": {"nodes": vs}, "metafields": [{"key": k, "value": str(v)} if v else None for k, v in mf.items()]}

    def card(self):
        """The gift card, as Shopify lists it among the products."""
        return {"id": f"{GID}Product/99", "handle": "presentkort", "title": "Presentkort", "descriptionHtml": "", "productType": "", "vendor": "RumIQ", "tags": [], "publishedAt": "2027-01-02T08:00:00Z", "availableForSale": True, "isGiftCard": True,
                "collections": {"nodes": []}, "options": [{"name": "Belopp", "optionValues": []}], "images": {"nodes": []}, "metafields": [], "variants": {"nodes": [
                    {"id": f"{GID}ProductVariant/{9900 + k}", "title": f"{a} kr", "sku": "", "barcode": None, "availableForSale": a != 2000, "weight": 0, "weightUnit": "KILOGRAMS", "price": {"amount": f"{a}.0", "currencyCode": "SEK"}, "compareAtPrice": None, "selectedOptions": [], "image": None}
                    for k, a in enumerate((1000, 250, 500, 2000))]}}

    def answer(self, query, v):
        en = v.get("sprak") == "EN"
        if "products(first: 25" in query:
            at, step = int(v.get("after") or 0), 7  # shorter pages than asked for: the importer has to follow the cursor
            part = SHOP[at:at + step]
            return {"products": {"pageInfo": {"hasNextPage": at + step < len(SHOP), "endCursor": str(at + step)}, "nodes": [self.product(at + k, s, en) for k, s in enumerate(part)] + ([] if at else [self.card()])}}
        if "collections(first: 50" in query:
            return {"collections": {"pageInfo": {"hasNextPage": False, "endCursor": None}, "nodes": [{"handle": "allt", "title": "Allt", "description": "", "image": None, "metafield": None, "products": {"nodes": []}},
                {"handle": "kategori-belysning-atmosfar", "title": "Belysning", "description": "Lamps and candles, chosen one by one." if en else "Lampor och ljus, valda ett i taget.", "image": None, "metafield": None, "products": {"nodes": []}},
                {"handle": "kategori-finns-inte", "title": "Fel adress", "description": "Syns ingenstans.", "image": None, "metafield": None, "products": {"nodes": []}}] + [
                {"handle": h, "title": te if en else t, "description": le if en else l, "image": {"url": f"{self.base}/bild/{im}.jpg", "width": 1600, "height": 893} if im else None, "metafield": {"value": room} if room else None, "products": {"nodes": [{"handle": x} for x in hs]}} for h, t, te, l, le, room, hs, im in LOOKS]}}
        every = {x["id"]: x for i, s in enumerate(SHOP) for x in self.variants(i, s)}
        every.update({x["id"]: x for x in self.card()["variants"]["nodes"]})
        if "nodes(ids:" in query:
            return {"nodes": [every.get(x) for x in v["ids"]]}
        if "cart(id:" in query:
            return {"cart": None if v["id"] in self.paid else {"id": v["id"]}}
        if "cartCreate" in query:
            i = v.get("input") or {"lines": v["lines"], "discountCodes": v["codes"]}
            self.carts.append(i)
            bad = [l for l in i["lines"] if l["merchandiseId"] not in every]
            if bad:
                return {"cartCreate": {"cart": None, "userErrors": [{"code": "INVALID", "field": ["input", "lines"], "message": "The merchandise does not exist."}], "warnings": []}}
            handle = {x: SHOP[(n - 1000) // 10][0] if n < 9900 else "presentkort" for x in every for n in [int(x.rsplit("/", 1)[1])]}

            def works(c):  # as in Shopify: enough of the things the code covers
                return c in self.codes and sum(l["quantity"] for l in i["lines"] if self.codes[c][1] is None or handle[l["merchandiseId"]] in self.codes[c][1]) >= self.codes[c][2]

            def line(l):
                m = every[l["merchandiseId"]]
                n = min(l["quantity"], self.left.get(handle[m["id"]], 999))
                rate = max([r for c in i.get("discountCodes") or [] if works(c) for r, only, _ in [self.codes[c]] if only is None or handle[m["id"]] in only] or [0])
                return {"quantity": n, "merchandise": m, "cost": {"totalAmount": {"amount": f'{n * float(m["price"]["amount"]) * (1 - rate):.2f}'}}}
            lines = [line(l) for l in i["lines"] if every[l["merchandiseId"]]["availableForSale"]]
            warn = [{"code": "MERCHANDISE_OUT_OF_STOCK", "message": "Out of stock", "target": l["merchandiseId"]} for l in i["lines"] if not every[l["merchandiseId"]]["availableForSale"]]
            value = sum(float(l["cost"]["totalAmount"]["amount"]) for l in lines)
            ship = [{"handle": str(k), "title": n, "estimatedCost": {"amount": str(0 if free and value >= free else p)}} for k, (n, p, free) in enumerate(self.ship)]
            return {"cartCreate": {"cart": {"id": f"{GID}Cart/{len(self.carts)}?key=1", "checkoutUrl": f"{self.base}/checkouts/{len(self.carts)}", "lines": {"nodes": lines},
                                            "discountCodes": [{"code": c, "applicable": works(c)} for c in i.get("discountCodes") or []], "deliveryGroups": {"nodes": [{"deliveryOptions": ship}]}}, "userErrors": [], "warnings": warn}}
        return {}


class Site:
    """The project served with the range from the made-up shop laid over it. page() opens it as a visitor; Shopify's address is answered by the shop."""
    DOMAIN = "rumiq-prov.myshopify.com"
    READY = "window.RQ && window.RQ_EARLY && !RQ_EARLY.on"

    def __init__(self, shop, root, tmp):
        self.shop, self.root, self.tmp = shop, root, tmp
        me = self

        class H(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                p = self.path.split("?")[0]
                rel = p.lstrip("/")
                self.directory = str(me.tmp if (me.tmp / rel).is_file() else me.root)
                if p.endswith("/") and p != "/" and not (me.root / rel / "index.html").exists():
                    self.path = "/404.html"
                super().do_GET()

        class T(socketserver.ThreadingTCPServer):
            daemon_threads = True

            def handle_error(self, *a):
                pass
        self.srv = T(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(root), **k))
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.srv.server_address[1]}/"

    def fetch(self, *more):
        env = {**os.environ, "RUMIQ_MODELL": "av"}  # the same pictures on every computer, with or without the model
        r = subprocess.run([sys.executable, str(self.root / "tools/hamta_produkter.py"), "--adress", self.shop.url, "--till", str(self.tmp), *more], capture_output=True, text=True, env=env)
        return r.returncode, r.stdout + r.stderr

    def catalog(self):
        return json.loads(re.search(r"window\.RQ_CATALOG = (\{.*\});", (self.tmp / "assets/js/katalog.js").read_text(encoding="utf-8"), re.S).group(1))

    def page(self, b, phone, lang="sv", opened=False, config="", at="butik/", K=None):
        """opened: the shop is open and connected to Shopify. config: more changes, as code on v (RQ_CONFIG)."""
        c = b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1366, "height": 800}, is_mobile=phone, has_touch=phone, service_workers="block")
        c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())

        def shopify(r):
            if self.shop.fail:
                return r.fulfill(status=self.shop.fail, body="{}")
            q = r.request.post_data_json
            self.shop.asked.append((r.request.headers, q))
            r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": self.shop.answer(q["query"], q.get("variables") or {})}))
        c.route(f"https://{self.DOMAIN}/**", shopify)
        on = f"v.open = true; v.legalReviewed = true; v.shopify.domain = '{self.DOMAIN}'; v.shopify.token = 'offentlig-nyckel';" if opened else ""
        c.add_init_script("Object.defineProperty(window, 'RQ_CONFIG', { configurable: true, get() { return this.__c; }, set(v) { " + on + config + " this.__c = v; } });"
                          "window.RQ_CATALOG = " + json.dumps(K or self.catalog()) + ";try { localStorage.setItem('rumiq-consent', JSON.stringify({ need: true })); localStorage.setItem('rumiq-lang', '\"" + lang + "\"'); sessionStorage.setItem('rumiq-splash-at', String(Date.now())); } catch (e) {}")
        g = c.new_page()
        g.errs, g.gone = [], []
        g.on("pageerror", lambda e: g.errs.append(str(e)[:160]))
        g.on("response", lambda r: g.gone.append(r.url.split("/assets/")[-1]) if r.status == 404 and "/assets/" in r.url else None)
        g.goto(self.url + at, wait_until="load")
        g.wait_for_function(self.READY)
        return g
