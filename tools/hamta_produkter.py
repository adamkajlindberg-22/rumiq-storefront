#!/usr/bin/env python3
"""Hämtar sortimentet från Shopify:   python3 tools/hamta_produkter.py

Läser shopify.domain och shopify.token i assets/js/config.js (Storefront-nyckeln, den som får synas i webbläsaren) och skriver:
  assets/js/katalog.js            produkterna. Bygget lägger dem i sajten i stället för exempelprodukterna.
  assets/img/p, d, cut, look      bilderna i alla storlekar. Den frilagda bilden görs av en bild på vit eller genomskinlig botten.
  tools/i18n-add/katalog.json     de engelska texterna, om butiken har engelska i Shopify
  tools/katalog/priser.json       priserna dag för dag. Lägsta pris de senaste 30 dagarna räknas ut härifrån vid rea.
  tools/katalog/oversikt.jpg      alla frilagda bilder på en karta, att titta igenom
Friläggningen görs av en fri modell (ISNet, Apache 2.0) som körs här på datorn: `pip install onnxruntime`, modellen hämtas första
gången och sparas i ~/.cache/rumiq. Finns den inte görs friläggningen med en enklare regel, och då bara av bilder på vit botten.
Sist körs tools/kolla_produkter.py, som säger vad som saknas.

Vad varje produkt behöver i Shopify (taggar, metafält, bilder) står i docs/overlamning/produkter.md.

  --torr            visa vad som skulle hända, skriv ingenting
  --om-bilderna     gör om alla bilder, också de som inte har ändrats
  --till MAPP       skriv i en annan mapp än projektet (testerna)
  --adress URL      fråga en annan adress än butikens (testerna)
"""
import argparse, collections, concurrent.futures, datetime, hashlib, html, io, json, os, re, subprocess, sys, threading, unicodedata, urllib.error, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
VERSION = "2026-10"
Q_PRODUCTS = """query Sortiment($after: String, $land: CountryCode, $sprak: LanguageCode) @inContext(country: $land, language: $sprak) {
  products(first: 25, after: $after, sortKey: CREATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id handle title descriptionHtml productType vendor tags publishedAt availableForSale isGiftCard
      collections(first: 20) { nodes { handle } }
      options { name optionValues { name swatch { color } } }
      images(first: 10) { nodes { id url altText width height } }
      variants(first: 100) { nodes { id title sku barcode availableForSale weight weightUnit price { amount currencyCode } compareAtPrice { amount } selectedOptions { name value } image { id } } }
      metafields(identifiers: [{namespace: "rumiq", key: "material"}, {namespace: "rumiq", key: "width_cm"}, {namespace: "rumiq", key: "height_cm"}, {namespace: "rumiq", key: "depth_cm"}, {namespace: "rumiq", key: "maker"}, {namespace: "rumiq", key: "eu_responsible"}, {namespace: "rumiq", key: "safety"}, {namespace: "rumiq", key: "low30"}, {namespace: "rumiq", key: "facts"}, {namespace: "rumiq", key: "care"}, {namespace: "reviews", key: "rating"}, {namespace: "reviews", key: "rating_count"}]) { key value }
    }
  }
}"""
Q_LOOKS = """query Looks($after: String, $sprak: LanguageCode) @inContext(language: $sprak) {
  collections(first: 50, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { handle title description image { url width height } metafield(namespace: "rumiq", key: "room") { value } products(first: 8) { nodes { handle } } }
  }
}"""
SITE = """global.window = global; global.location = { search: "" }; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.document = { addEventListener() {}, documentElement: { classList: { add() {} } } };
const fs = require("fs"); for (const f of ["config.js", "data.js"]) (0, eval)(fs.readFileSync(process.argv[1] + "/" + f, "utf8"));
console.log(JSON.stringify({ shopify: RQ_CONFIG.shopify || {}, cats: RQ.CATEGORIES.map((c) => c.id), rooms: RQ.ROOMS.map((r) => [r.id, r.cats]), styles: Object.keys(RQ.STYLES), care: Object.keys(RQ.CARE),
  needs: Object.keys(RQ.NEEDS), gift: Object.keys(RQ.GIFT_FOR), occ: Object.keys(RQ.OCCASIONS), cols: RQ.COLLECTIONS.map((c) => c.id) }));"""
# the colours a variant may be called, for the dot beside its name (Shopify's own swatch goes first)
COLORS = {"offwhite": "#F1EDE6", "vit": "#F2F0EC", "white": "#F2F0EC", "svart": "#2B2A28", "black": "#2B2A28", "havre": "#D8C6A8", "sand": "#D6C2A2", "beige": "#D9CBB3", "natur": "#CDB591", "linne": "#D9CFBE", "ljusgra": "#C6C3BD",
          "morkgra": "#5B5955", "gra": "#9E9890", "grey": "#9E9890", "grafit": "#3A3936", "antracit": "#3F4144", "brun": "#7A5C43", "kastanj": "#6B4431", "ek": "#B88A5A", "valnot": "#6E4D36", "salvia": "#A9B39A", "oliv": "#7C7A52", "gron": "#6F7F62",
          "bla": "#6E8296", "marin": "#2F3E52", "terrakotta": "#B8714A", "rost": "#9C5333", "rod": "#A8483C", "vinrod": "#6B2B31", "rosa": "#D9B3A8", "gul": "#D9B45A", "senap": "#C1963B", "massing": "#B5934F", "guld": "#BFA05A", "silver": "#BDBDBD", "krom": "#C9CBCC", "koppar": "#B5704A", "klar": "#E4E8E8", "transparent": "#E4E8E8"}
LADDER = {"p": (600, 900, 1400), "d": (600, 1200), "look": (600, 900, 1600, 2400)}


def plain(s):
    return "".join(c for c in unicodedata.normalize("NFD", str(s or "").lower()) if not unicodedata.combining(c))


def say(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------------------------------------- Shopify
class Shop:
    def __init__(self, url, token):
        self.url, self.token = url, token

    def ask(self, query, variables):
        req = urllib.request.Request(self.url, json.dumps({"query": query, "variables": variables}).encode(), {"Content-Type": "application/json", "Accept": "application/json", "X-Shopify-Storefront-Access-Token": self.token})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                got = json.loads(r.read())
        except urllib.error.HTTPError as e:
            sys.exit({401: "Shopify känner inte igen nyckeln (401). Kontrollera shopify.token i config.js.", 403: "Shopify eller nätverket säger nej (403). Kontrollera att nyckeln har läsrätt för produkter, och att adressen är tillåten i miljön.", 404: "Butiken finns inte på den adressen (404). shopify.domain ska se ut som butiken.myshopify.com."}.get(e.code, f"Shopify svarade {e.code}."))
        except (urllib.error.URLError, OSError) as e:
            sys.exit(f"Kom inte fram till Shopify: {getattr(e, 'reason', e)}. Körs det här i en molnmiljö måste butikens adress och cdn.shopify.com vara tillåtna.")
        if got.get("errors"):
            sys.exit("Shopify kunde inte svara: " + "; ".join(str(x.get("message")) for x in got["errors"][:3]))
        return got["data"]

    def pages(self, query, field, variables):
        out, after = [], None
        while True:
            d = self.ask(query, {**variables, "after": after})[field]
            out += d["nodes"]
            if not d["pageInfo"]["hasNextPage"]:
                return out
            after = d["pageInfo"]["endCursor"]


def fetch(url, wide=2000):
    """A picture from Shopify's picture server, no wider than we need."""
    if "cdn.shopify.com" in url:
        url += ("&" if "?" in url else "?") + f"width={wide}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "rumiq-import"}), timeout=90) as r:
        return Image.open(io.BytesIO(r.read()))


# ---------------------------------------------------------------------------------------------- texts
def split_text(h):
    """The description: the first paragraph is the short text, the rest the story, a list "Så använder du den"."""
    h = re.sub(r"<(script|style)\b.*?</\1>", "", h or "", flags=re.S | re.I)
    use = [clean(x) for x in re.findall(r"<li\b[^>]*>(.*?)</li>", h, re.S | re.I)]
    h = re.sub(r"<(ul|ol)\b.*?</\1>", "", h, flags=re.S | re.I)
    h = re.sub(r"<h\d\b.*?</h\d>", "", h, flags=re.S | re.I)
    ps = [clean(x) for x in re.split(r"</p>|</div>|<br\s*/?>\s*<br\s*/?>|\n\s*\n", h, flags=re.I)]
    ps = [x for x in ps if x]
    if len(ps) == 1 and len(ps[0]) > 170:  # one long paragraph: its first sentences are the short text
        parts = re.split(r"(?<=[.!?])\s+", ps[0])
        short = parts.pop(0)
        while parts and len(short) + len(parts[0]) < 130:
            short += " " + parts.pop(0)
        ps = [short, " ".join(parts)]
    return (ps[0] if ps else ""), " ".join(x for x in ps[1:] if x), [x for x in use if x]


def clean(x):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).replace(" .", ".").replace(" ,", ",").strip()


def number(v):
    """A metafield with a measurement: 40, "40,5" or Shopify's own {"value": 40, "unit": "cm"}."""
    if v in (None, ""):
        return None
    try:
        d = json.loads(v)
        if isinstance(d, dict):
            return round(float(d["value"]) * {"mm": 0.1, "cm": 1, "m": 100, "MILLIMETERS": 0.1, "CENTIMETERS": 1, "METERS": 100}.get(d.get("unit"), 1), 1)
    except (ValueError, KeyError, TypeError):
        pass
    m = re.search(r"\d+(?:[.,]\d+)?", str(v))
    return float(m.group().replace(",", ".")) if m else None


def tidy(n):
    return int(n) if n is not None and float(n) == int(n) else n


def tags_of(tags):
    """kategori:x, rum:x … -> {"kategori": ["x"], …}; words without a colon are flags."""
    out = collections.defaultdict(list)
    for t in tags or []:
        k, _, v = plain(t).partition(":")
        out[k.strip()].append(v.strip()) if v else out["flagga"].append(k.strip())
    return out


# ---------------------------------------------------------------------------------------------- pictures
def flat(im):
    """The picture upright, in RGB, and its own transparency if it has any."""
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        a = np.asarray(im)[..., 3]
        if (a < 250).mean() > 0.02:
            return im, True
    return im.convert("RGB"), False


MODEL_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"
MODEL_SHA = "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a"


class Model:
    """The model that finds the thing in a picture. mask() gives how much of each pixel is thing, 0 to 1, or None without a model."""
    one, lock, tried = None, threading.Lock(), False

    @classmethod
    def ready(cls):
        with cls.lock:
            if cls.tried:
                return cls.one
            cls.tried = True
            if os.environ.get("RUMIQ_MODELL") == "av":
                return None
            try:
                import onnxruntime as ort
            except ImportError:
                say("  Friläggningsmodellen är inte installerad (pip install onnxruntime): använder den enklare regeln.")
                return None
            f = Path(os.environ.get("RUMIQ_MODELL") or Path.home() / ".cache/rumiq/isnet.onnx")
            if not f.exists():
                say("  Hämtar friläggningsmodellen (180 MB, en gång) …")
                try:
                    with urllib.request.urlopen(MODEL_URL, timeout=300) as r:
                        b = r.read()
                except (urllib.error.URLError, OSError) as e:
                    say(f"  Den gick inte att hämta ({e}): använder den enklare regeln.")
                    return None
                if hashlib.sha256(b).hexdigest() != MODEL_SHA:
                    say("  Modellen är inte den vi känner till och används inte: använder den enklare regeln.")
                    return None
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(b)
            o = ort.SessionOptions()
            o.intra_op_num_threads = max(1, (os.cpu_count() or 2) // 2)
            cls.one = ort.InferenceSession(str(f), o, providers=["CPUExecutionProvider"])
            return cls.one

    @classmethod
    def mask(cls, im):
        s = cls.ready()
        if not s:
            return None
        a = np.asarray(im.convert("RGB").resize((1024, 1024), Image.LANCZOS)).astype(np.float32)
        a = a / max(float(a.max()), 1.0) - 0.5
        with cls.lock:
            o = s.run(None, {s.get_inputs()[0].name: a.transpose(2, 0, 1)[None]})[0][0, 0]
        o = (o - o.min()) / max(float(o.max() - o.min()), 1e-6)
        return np.asarray(Image.fromarray((o * 255).astype(np.uint8)).resize(im.size, Image.LANCZOS)).astype(np.float32) / 255


def sure(m):
    """Has the model found one thing? Nearly nothing half seen, and the thing is not cut off by the picture's sides."""
    body, half = (m > 0.8).mean(), ((m > 0.15) & (m < 0.8)).mean()
    rim = [(x > 0.5).mean() for x in (m[0], m[-1], m[:, 0], m[:, -1])]
    if not (0.02 < body < 0.8 and half < 0.12 * body and sum(x > 0.03 for x in rim) == 0):
        return False
    small = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((160, 160), Image.BOX)) > 127
    y, x = np.unravel_index(np.argmax(np.asarray(Image.fromarray((small * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)))), small.shape)
    seen, todo = np.zeros_like(small), [(y, x)]
    while todo:  # one thing, not two
        y, x = todo.pop()
        if 0 <= y < 160 and 0 <= x < 160 and small[y, x] and not seen[y, x]:
            seen[y, x] = True
            todo += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    return seen.sum() > 0.96 * small.sum()


def on_white(im):
    """Is the thing photographed on a plain light ground? Nearly every pixel along the edge is then the same light colour."""
    a = np.asarray(im.convert("RGB").resize((240, 240), Image.LANCZOS)).astype(int)
    e = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    mid = np.median(e, 0)
    return bool(mid.min() > 232 and (np.abs(e - mid).max(1) < 14).mean() > 0.9)


def reached(free):
    """Which of the free squares hang together with the edge of the picture."""
    sh, sw = free.shape
    seen, todo = np.zeros((sh, sw), bool), collections.deque([(y, x) for y in range(sh) for x in (0, sw - 1)] + [(y, x) for x in range(sw) for y in (0, sh - 1)])
    while todo:
        y, x = todo.popleft()
        if 0 <= y < sh and 0 <= x < sw and free[y, x] and not seen[y, x]:
            seen[y, x] = True
            todo.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    return seen


def grown(small, size, k=3):
    return np.asarray(Image.fromarray((small * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(k)).resize(size, Image.NEAREST)) > 127


def cut_out(im, has_alpha, white=True, whole=False):
    """The thing without its ground, cropped to itself. white: photographed on a plain light ground.
    whole: a print or a mirror, where everything inside the frame belongs to it."""
    im = im.copy()
    im.thumbnail((1500, 1500), Image.LANCZOS)
    m = None if has_alpha else Model.mask(im)
    if has_alpha:
        out = im
    elif m is not None:
        a, alpha = np.asarray(im).astype(np.float32), np.clip((m - 0.08) / 0.84, 0, 1)
        if not white and not sure(m):
            return None
        w, h = im.size
        k = max(1, round(max(w, h) / 380))
        to_small = lambda x: np.asarray(Image.fromarray(x.astype(np.float32)).resize((max(8, w // k), max(8, h // k)), Image.BOX))  # noqa: E731
        inside = ~grown(reached(to_small(alpha) < 0.5), (w, h))
        if whole:
            alpha = np.where(inside, 1.0, alpha)
        if white:  # what is clearly not ground belongs to the thing, even where the model hesitated (a dark foot under a bright globe)
            edge = np.concatenate([a[:4].reshape(-1, 3), a[-4:].reshape(-1, 3), a[:, :4].reshape(-1, 3), a[:, -4:].reshape(-1, 3)])
            bg = np.median(edge, 0)
            dist = np.abs(a - bg).max(2)
            alpha = np.where(inside & (dist > 9), 1.0, alpha)
            rule = np.where(grown(reached(to_small(dist) < 11), (w, h)), np.clip((dist - 7) / 26, 0, 1), 1.0)
            tinted = a.max(2) - a.min(2) - (bg.max() - bg.min())  # a shadow is grey, the thing has a colour of its own
            tinted = np.asarray(Image.fromarray(np.clip(tinted, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32)
            alpha = np.maximum(alpha, rule * np.clip((tinted - 13) / 9, 0, 1))
            soft = (alpha > 0.05) & (alpha < 0.98)
            a = np.where(soft[..., None], np.clip((a - (1 - alpha[..., None]) * bg) / np.maximum(alpha[..., None], 0.05), 0, 255), a)
        out = Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8), "RGBA")
    elif not white:
        return None
    else:
        a = np.asarray(im).astype(np.float32)
        h, w = a.shape[:2]
        edge = np.concatenate([a[:4].reshape(-1, 3), a[-4:].reshape(-1, 3), a[:, :4].reshape(-1, 3), a[:, -4:].reshape(-1, 3)])
        bg = np.median(edge, 0)
        dist = np.abs(a - bg).max(2)
        # which of the light pixels hang together with the edge: walked in a small copy, a white cup keeps its inside
        k = max(1, round(max(w, h) / 380))
        tiny = np.asarray(im.resize((max(8, w // k), max(8, h // k)), Image.BOX)).astype(np.float32)
        far = np.abs(tiny - bg).max(2)
        sh, sw = far.shape

        def walk(ok, start):
            seen, todo = np.zeros((sh, sw), bool), collections.deque(start)
            while todo:
                y, x = todo.popleft()
                if 0 <= y < sh and 0 <= x < sw and ok[y, x] and not seen[y, x]:
                    seen[y, x] = True
                    todo.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
            return seen
        seen = walk(far < 11, [(y, x) for y in range(sh) for x in (0, sw - 1)] + [(y, x) for x in range(sw) for y in (0, sh - 1)])
        # the shadow in the photo: grey, quite without texture, hanging together with the ground, low down. It goes too (the room draws
        # its own). White towels have a weave and white china an edge, so they stay; when a lot would go, or it would eat into the
        # thing's own outline, nothing goes
        ys = np.where(~seen)[0]
        if len(ys):
            grey, v = tiny.max(2) - tiny.min(2) - (bg.max() - bg.min()) < 13, tiny.mean(2)
            gy, gx = np.gradient(v)
            low = np.arange(sh)[:, None] > ys.min() + (ys.max() - ys.min()) * 0.45
            lum = im.convert("L")
            weave = np.asarray(lum.filter(ImageFilter.MaxFilter(5))).astype(np.float32) - np.asarray(lum.filter(ImageFilter.MinFilter(5))).astype(np.float32)
            weave = np.asarray(Image.fromarray(weave).resize((sw, sh), Image.BOX))
            soft = grey & (v > 120) & (np.hypot(gy, gx) < 17) & low & (weave < np.maximum(7, np.hypot(gy, gx) * 5 / k + 5))
            more = walk(seen | soft, list(zip(*np.where(seen & low)))[:1] or [(0, 0)]) & ~seen
            if 0 < more.sum() < 0.16 * (~seen).sum():
                seen |= more
                gone = np.asarray(Image.fromarray((more * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).resize((w, h), Image.BILINEAR)).astype(np.float32) / 255
                near_grey = (a.max(2) - a.min(2) < 18) & (a.mean(2) > 105)
                dist = np.where(near_grey, dist * (1 - np.clip(gone * 1.6, 0, 1)), dist)
        near = Image.fromarray((seen * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).resize((w, h), Image.NEAREST)
        out_side = np.asarray(near) > 127
        alpha = np.where(out_side, np.clip((dist - 7) / 26, 0, 1), 1.0)  # soft where the thing meets the ground
        rgb = np.where(alpha[..., None] > 0.02, (a - (1 - alpha[..., None]) * bg) / np.maximum(alpha[..., None], 0.02), a)  # the ground's light taken out of the edge
        out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), "RGBA")
    a = np.asarray(out)[..., 3]
    ys, xs = np.where(a > 40)
    if not len(xs):
        return None
    pad = max(2, round(max(out.size) * 0.006))
    out = out.crop((max(0, xs.min() - pad), max(0, ys.min() - pad), min(out.width, xs.max() + pad + 1), min(out.height, ys.max() + pad + 1)))
    out.thumbnail((1300, 1000), Image.LANCZOS)
    return out


def lay_down(cut):
    """A rug photographed from above, laid on a floor: lower, and narrower at the back."""
    w, h = cut.size
    if h > w:
        cut = cut.rotate(90, expand=True)
        w, h = cut.size
    H, inset = max(40, round(w * 0.36)), 0.13
    big = cut.resize((w, H * 2), Image.LANCZOS)
    rows = np.linspace(0, 1, H)
    src, out = np.asarray(big).astype(np.float32), np.zeros((H, w, 4), np.float32)
    for y, t in enumerate(rows):
        depth = t / (t + (1 - t) * (1 - 2 * inset))  # the back half takes less of the height
        row = src[min(H * 2 - 1, int(depth * (H * 2 - 1)))]
        half = w / 2 * (1 - 2 * inset * (1 - t))
        xs = (np.arange(w) - w / 2) / half * (w / 2) + w / 2
        ok = (xs >= 0) & (xs <= w - 1)
        x0 = np.clip(xs.astype(int), 0, w - 2)
        f = (xs - x0)[:, None]
        out[y] = np.where(ok[:, None], row[x0] * (1 - f) + row[x0 + 1] * f, 0)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def tones(cut, n=2):
    """The thing's own colours, the most of first."""
    a = np.asarray(cut.convert("RGBA").resize((90, 90), Image.LANCZOS)).reshape(-1, 4).astype(np.float32)
    a = a[a[:, 3] > 200][:, :3]
    if len(a) < 20:
        return []
    c = a[np.linspace(0, len(a) - 1, 4).astype(int)]
    for _ in range(12):
        who = ((a[:, None] - c[None]) ** 2).sum(2).argmin(1)
        c = np.stack([a[who == i].mean(0) if (who == i).any() else c[i] for i in range(len(c))])
    out = []
    for i in np.argsort(-np.bincount(who, minlength=len(c))):
        if all(np.abs(c[i] - x).sum() > 60 for x in out):
            out.append(c[i])
    return ["#%02X%02X%02X" % tuple(int(round(v)) for v in x) for x in out[:n]]


def studio(cut, tone):
    """A main picture for a thing that only has pictures on white: standing on a soft ground in its own colour, with a shadow."""
    W, H = 1400, 1750
    base = np.array([int(tone[i:i + 2], 16) for i in (1, 3, 5)], np.float32) if tone else np.array([216, 198, 168], np.float32)
    wall, floor = 0.16 * base + 0.84 * np.array([240, 237, 231]), 0.24 * base + 0.76 * np.array([229, 224, 215])
    y = np.linspace(0, 1, H)[:, None, None]
    t = np.clip((y - 0.66) / 0.1, 0, 1)
    x = np.linspace(-1, 1, W)[None, :, None]
    g = wall * (1 - t) + floor * t - (np.abs(x) ** 2.2) * 9 - ((y - 0.42) ** 2) * 16
    out = Image.fromarray(np.clip(g, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    k = min(W * 0.72 / cut.width, H * 0.62 / cut.height)
    c = cut.resize((max(1, round(cut.width * k)), max(1, round(cut.height * k))), Image.LANCZOS)
    px, py = (W - c.width) // 2, round(H * 0.8) - c.height
    sh = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(sh)
    d.ellipse((px + c.width * 0.04, py + c.height - c.width * 0.05, px + c.width * 0.96, py + c.height + c.width * 0.045), fill=120)
    wide = sh.filter(ImageFilter.GaussianBlur(34))
    out.alpha_composite(Image.merge("RGBA", (*Image.new("RGB", (W, H), (58, 48, 38)).split(), wide)))
    out.alpha_composite(c, (px, py))
    return out.convert("RGB")


def framed(im, w, h, ground=None):
    """Cropped to the shape, or for a thing on white: the whole of it, with the ground carried on."""
    if ground:
        k = min(w * 0.94 / im.width, h * 0.94 / im.height)
        c = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        out = Image.new("RGB", (w, h), ground)
        out.paste(c, ((w - c.width) // 2, (h - c.height) // 2))
        return out
    return ImageOps.fit(im, (w, h), Image.LANCZOS, centering=(0.5, 0.5))


def ladder(im, widths, stem):
    out = {}
    for w in widths:
        b = io.BytesIO()
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(b, "WEBP", quality=84, method=5)
        out[f"{stem}-{w}.webp"] = b.getvalue()
    return out


def pictures(p, raw, raw_variants, take):
    """All the pictures of one product. Gives (facts, {path: bytes}, warnings)."""
    h, files, warn, facts = p["handle"], {}, [], {"pics": 1}
    ims = []
    for i, x in enumerate(raw):
        im, alpha = flat(take(x["url"]))
        alt = plain(x.get("altText"))
        ims.append({"im": im, "alpha": alpha, "white": alpha or on_white(im), "alt": alt, "id": x["id"], "text": (x.get("altText") or "").strip()})
        if max(im.size) < 1000:
            warn.append(f"bild {i + 1} är liten ({im.width} × {im.height}), minst 1 200 px behövs för att den ska vara skarp")
    if not ims:
        return facts, files, ["har ingen bild i Shopify"]
    plain_ones = [x for x in ims if x["white"]]
    source = next((x for x in ims if "frilagd" in x["alt"]), None) or (plain_ones[0] if plain_ones else None)
    whole = p["cat"] == "tavlor-vaggar"
    cut = cut_out(source["im"], source["alpha"], source["white"], whole) if source else None
    if cut is None:  # no picture on a plain ground: the model may still find the thing in one of the others
        for x in ims:
            got = None if x["white"] or "slackt" in x["alt"] or "detalj" in x["alt"] else cut_out(x["im"], False, False, whole)
            if got is not None and min(got.size) > 220:
                cut, source = got, None
                warn.append("är frilagd ur ett rumsfoto: titta på den i oversikt.jpg, och lägg till en bild på vit botten om den inte är ren")
                break
    if cut is None:
        warn.append("saknar en bild på vit eller genomskinlig botten: den behövs i Mitt rum och i AI-bilden")
        facts["noCut"] = True
        cut_file = ImageOps.fit(ims[0]["im"].convert("RGB"), (900, 900), Image.LANCZOS)
    else:
        cut_file = cut
        facts["ratio"] = round(cut.height / cut.width, 3)
    off = next((x for x in ims if "slackt" in x["alt"]), None)
    scenes = [x for x in ims if not x["white"] and x is not off]
    first = scenes[0] if scenes else None
    facts["tone"] = tones(cut if cut is not None else ImageOps.fit(ims[0]["im"].convert("RGB"), (400, 400)))
    main = framed(first["im"], 1400, 1750) if first else studio(cut, (facts["tone"] or [None])[0])
    files.update(ladder(main, LADDER["p"], f"assets/img/p/{h}"))
    where = {}
    if first:
        where[first["id"]] = "main"
    close = next((x for x in ims if "detalj" in x["alt"] and x is not first), None) or (scenes[1] if len(scenes) > 1 else None)
    if close:
        ground = tuple(int(v) for v in np.asarray(close["im"].convert("RGB"))[0, 0]) if close["white"] else None
        files.update(ladder(framed(close["im"].convert("RGB"), 1200, 1200, ground), LADDER["d"], f"assets/img/d/{h}"))
        facts["detail"], where[close["id"]] = True, "detail"
    if off:
        files.update(ladder(framed(off["im"].convert("RGB"), 1400, 1750), (600, 1400), f"assets/img/p/{h}-off"))
        facts["off"], where[off["id"]] = True, "off"
    if source and cut is not None:
        where[source["id"]] = "cut"
    alts = [first["text"] if first else ""]
    for x in ims:
        if x["id"] in where:
            continue
        facts["pics"] += 1
        im = x["im"]
        if x["alpha"]:
            im = Image.alpha_composite(Image.new("RGBA", im.size, (255, 255, 255, 255)), im)
        im = im.convert("RGB")
        ground = tuple(int(v) for v in np.asarray(im)[0, 0]) if x["white"] else None
        files.update(ladder(framed(im, 1400, 1750, ground), (600, 1400), f"assets/img/p/{h}-b{facts['pics']}"))
        where[x["id"]] = f"b{facts['pics']}"
        alts.append(x["text"])
    if any(alts):
        facts["alts"] = alts
    b = io.BytesIO()
    cut_file.save(b, "WEBP", quality=88, method=5)
    files[f"assets/img/cut/{h}.webp"] = b.getvalue()
    if cut is not None and p.get("_rug") and cut.height / cut.width > 0.5 or (cut is not None and p.get("_rug") and cut.height > cut.width):
        lying = lay_down(cut)
        b = io.BytesIO()
        lying.save(b, "WEBP", quality=88, method=5)
        files[f"assets/img/cut/{h}-rum.webp"] = b.getvalue()
        facts["room"], facts["ratio"] = "rum", round(lying.height / lying.width, 3)
    # a variant with a picture of its own: where it is in the gallery, and the colour of its dot
    facts["_where"] = where
    mine = {x["image"]["id"] for x in raw_variants if x.get("image")}
    facts["_tone"], facts["_cuts"] = {}, {}
    for x in ims:  # a colour with a picture of its own stands in the room as itself, not as the first one tinted
        if not x["white"] or x["id"] not in mine or x is source:
            continue
        own = cut_out(x["im"], x["alpha"], True, whole)
        facts["_tone"][x["id"]] = (tones(own if own is not None else x["im"], 1) or [None])[0]
        if own is None or cut is None:
            continue
        key = f"v{len(facts['_cuts']) + 1}"
        shapes = [("", own)]
        if p.get("_rug"):
            shapes.append(("-rum", lay_down(own) if facts.get("room") else own))
        for tail, im in shapes:
            b = io.BytesIO()
            im.save(b, "WEBP", quality=88, method=5)
            files[f"assets/img/cut/{h}-{key}{tail}.webp"] = b.getvalue()
        facts["_cuts"][x["id"]] = [key, round(shapes[-1][1].height / shapes[-1][1].width, 3)]
    if len(raw_variants) > 1 and re.fullmatch(r"(färg|kulör|colou?r)", (raw_variants[0]["selectedOptions"] or [{}])[0].get("name", "").strip().lower()):
        shown = set(facts["_cuts"]) | ({source["id"]} if source else set())
        lacks = [x["title"] for x in raw_variants if not (x.get("image") and x["image"]["id"] in shown)]
        if len(lacks) > (0 if shown & mine else 1):  # without any picture of its own, the first colour is the one in the pictures
            some = lacks if shown & mine else lacks[1:]
            warn.append(f"{'färgen' if len(some) == 1 else 'färgerna'} {', '.join(some[:4])} saknar en egen bild på vit botten: i Mitt rum och i AI-bilden blir färgen ungefärlig")
    return facts, files, warn


# ---------------------------------------------------------------------------------------------- one product
def rows_of(text):
    """rumiq.facts: one fact on each line, "Sockel: E27"."""
    out = [re.sub(r"\s+", " ", x).strip().split(":", 1) for x in str(text or "").splitlines()]
    return [[x.strip()[:1].upper() + x.strip()[1:] for x in a] for a in out if len(a) == 2 and a[0].strip() and a[1].strip()][:12]


def care_of(text):
    """rumiq.care: the maker's own advice, one on each line."""
    out = [re.sub(r"\s+", " ", x).strip(" -•\t") for x in str(text or "").splitlines()]
    return [x[:1].upper() + x[1:] + ("." if re.search(r"[\w)°%]$", x) else "") for x in out if x][:8]


def rating_of(mf):
    """The average and the number of reviews, as the review app writes them (Shopify's own fields reviews.rating and reviews.rating_count), out of five."""
    try:
        r, n = json.loads(mf.get("rating") or "{}"), int(float(mf.get("rating_count") or 0))
        top, v = float(r.get("scale_max") or 5), float(r["value"])
    except (KeyError, TypeError, ValueError):
        return None
    return {"v": tidy(round(v / top * 5, 1)), "n": n} if n > 0 and 0 < v <= top else None


def product(n, en, site, history, today):
    t, mf, warn = tags_of(n["tags"]), {m["key"]: m["value"] for m in n["metafields"] if m}, []
    short, story, use = split_text(n["descriptionHtml"])
    p = {"handle": n["handle"], "id": n["id"], "name": n["title"].strip(), "short": short, "story": story, "use": use}

    def pick(key, allowed, what):
        got = [x for x in t.get(key, []) if x in allowed]
        for x in t.get(key, []):
            if x not in allowed:
                warn.append(f"taggen {key}:{x} finns inte ({what}: {', '.join(allowed)})")
        return got

    cat = pick("kategori", site["cats"], "kategorier")
    p["cat"] = cat[0] if cat else ""
    if not cat:
        warn.append("saknar taggen kategori:…, så kategorin väljs efter namnet")
    rooms = pick("rum", [r for r, _ in site["rooms"]], "rum")
    if not rooms and cat:
        rooms = [r for r, cs in site["rooms"] if cat[0] in cs][:2]
        warn.append(f"saknar taggen rum:…, så den har fått {', '.join(rooms)} efter kategorin")
    p["rooms"] = rooms
    p["styles"], p["care"] = pick("stil", site["styles"], "stilar"), pick("skotsel", site["care"], "skötselråd")
    p["needs"], p["gift"], p["occ"] = pick("behov", site["needs"], "behov"), pick("present", site["gift"], "presenter"), pick("tillfalle", site["occ"], "tillfällen")
    if not p["needs"] and cat:  # Hitta rätt asks for a need: the category says it when no tag does
        lamp = cat[0] == "belysning-atmosfar" and re.search(r"lamp|lykta|plafond|pendel", plain(n["title"]))
        p["needs"] = ["ljus" if lamp else {"forvaring-organisering": "forvaring", "badrum-valmaende": "rutiner"}.get(cat[0], "detaljer")]
    p["collections"] = [c["handle"] for c in n["collections"]["nodes"] if c["handle"] in site["cols"]]
    if "utvald" in t["flagga"]:
        p["featured"] = True
    if "kuvert" in t["flagga"]:
        p["cover"] = 1
    for x in t.get("plats", [])[:1]:
        p["place"] = x
    p["material"] = (mf.get("material") or "").strip()
    w, h, d = (tidy(number(mf.get(k))) for k in ("width_cm", "height_cm", "depth_cm"))
    if w:
        p["size"] = {"w": w, **({"h": h} if h else {}), **({"d": d} if d else {})}
    for key, field in (("maker", "maker"), ("eu_responsible", "euRep"), ("safety", "safety")):
        if (mf.get(key) or "").strip():
            p[field] = re.sub(r"\s+", " ", mf[key]).strip()
    if not w and (h or d):
        warn.append("har höjd eller djup men ingen bredd, så måtten visas inte (fyll i metafältet rumiq.width_cm)")
    if w and not h and not d:
        warn.append("har bara en bredd, så storleken i Mitt rum och måttbilden blir en gissning (fyll i rumiq.height_cm, eller rumiq.depth_cm för något som ligger)")
    facts = rows_of(mf.get("facts"))
    if facts:
        p["facts"] = facts
    care = care_of(mf.get("care"))
    if care:
        p["careSay"] = care
    if not care and not p["care"] and re.search(r"textil|bomull|linne|\blin\b|\bull|sammet|polyester|gardin|matta|pläd|kudd|handduk|lakan|påslakan|sängkläder", (p["material"] + " " + p["name"]).lower()):
        warn.append("är en textil utan skötselråd (skriv leverantörens tvättråd i metafältet rumiq.care, eller sätt taggen skotsel:…)")
    if p["cat"] == "belysning-atmosfar" and re.search(r"lamp|lykta|plafond|pendel", plain(n["title"])) and not any(re.search(r"sockel|ljuskalla|\bled\b", plain(k + " " + v)) for k, v in facts):
        warn.append("är en lampa utan uppgift om sockel och ljuskälla (fyll i metafältet rumiq.facts, till exempel \"Sockel: E27\")")
    words = " ".join([p["name"], short, story, p["material"]] + [f"{k}: {v}" for k, v in facts]).lower()
    if re.search(r"affisch|tavla|poster|canvas", plain(n["title"])) and not re.search(r"\bram|ram\b|ramad|\w+ram\b|kilram|canvas", words):
        warn.append("är en affisch eller tavla utan uppgift om ram (skriv \"Ram: ingår inte\" eller \"Ram: ek, ingår\" i metafältet rumiq.facts)")
    rate = rating_of(mf)
    if rate:
        p["rating"] = rate
    p["_rug"] = bool(re.search(r"matta\b|mattan\b", plain(n["title"]))) and p["cat"] != "badrum-valmaende"

    vs = n["variants"]["nodes"]
    one = len(vs) == 1 and vs[0]["title"] == "Default Title"
    info = []
    for v in vs:
        price, was = float(v["price"]["amount"]), float((v.get("compareAtPrice") or {}).get("amount") or 0)
        if v["price"].get("currencyCode") not in (None, "SEK"):
            warn.append(f"priset är i {v['price']['currencyCode']}, inte i kronor")
        log = history.setdefault(v["id"], [])
        if not log or log[-1][1] != price:
            log.append([today, price])
        x = {"id": v["id"], "price": tidy(price), "sku": v.get("sku") or "", "soldOut": not v["availableForSale"]}
        if v.get("barcode"):
            x["ean"] = v["barcode"]
        if was > price:
            low = lowest_before(log) or tidy(number(mf.get("low30")))
            if low and low > price:
                x["was"], x["low30"] = tidy(was), tidy(low)
            else:
                warn.append("har ett jämförpris men inget känt lägsta pris de senaste 30 dagarna, så rean visas inte (fyll i metafältet rumiq.low30)")
        x["_img"] = (v.get("image") or {}).get("id")
        info.append({k: y for k, y in x.items() if y not in ("", False)} | {"id": x["id"], "price": x["price"]})
    p["vinfo"] = info
    p["price"] = min((x["price"] for x in info if not x.get("soldOut")), default=info[0]["price"])
    if one and info[0].get("was"):
        p["was"], p["low30"] = info[0]["was"], info[0]["low30"]
    if not n["availableForSale"]:
        p["soldOut"] = True
    weights = [v for v in vs if v.get("weight")]
    if weights:
        g = weights[0]["weight"] * {"KILOGRAMS": 1000, "GRAMS": 1, "POUNDS": 453.6, "OUNCES": 28.35}.get(weights[0].get("weightUnit"), 1)
        p["weight"] = (f"{g / 1000:.1f}".rstrip("0").rstrip(".") + " kg" if g >= 1000 else f"{round(g)} g").replace(".", ",")
    swatch = {}
    if not one:
        p["variants"] = [v["title"] for v in vs]
        p["option"] = " och ".join([n["options"][0]["name"]] + [o["name"].lower() for o in n["options"][1:]])
        for o in n["options"]:
            for ov in o["optionValues"]:
                c = (ov.get("swatch") or {}).get("color") or next((COLORS[k] for k in sorted(COLORS, key=len, reverse=True) if re.search(rf"(^|[^a-z]){k}|{k}$", plain(ov["name"]).replace("-", ""))), None)
                if c:
                    swatch[ov["name"]] = c
        variant_sizes(p)
    p["_swatch"] = [next((swatch[o["value"]] for o in v["selectedOptions"] if o["value"] in swatch), None) for v in vs]

    eng = {}
    if en and en["title"].strip() and en["title"].strip() != p["name"]:
        p["en"] = en["title"].strip()
    if en:
        s2, st2, u2 = split_text(en["descriptionHtml"])
        m2 = next((m["value"] for m in en["metafields"] if m and m["key"] == "material"), "")
        f2 = rows_of(next((m["value"] for m in en["metafields"] if m and m["key"] == "facts"), ""))
        pairs = [(a, b) for x, y in zip(facts, f2) for a, b in zip(x, y)] if len(facts) == len(f2) else []
        c2 = care_of(next((m["value"] for m in en["metafields"] if m and m["key"] == "care"), ""))
        pairs += list(zip(care, c2)) if len(care) == len(c2) else []
        for a, b in [(short, s2), (story, st2), (p["material"], m2)] + pairs + list(zip(use, u2)) + ([] if one else list(zip(p["variants"], [v["title"] for v in en["variants"]["nodes"]])) + [(o["name"], q["name"]) for o, q in zip(n["options"], en["options"])]):
            if a and b and a != b:
                eng[a] = b
    return p, eng, warn


def variant_sizes(p):
    """Mattan i 160 x 230 och 200 x 300: varje storlek får egna mått, lästa ur namnet. De styr måttbilden på produktsidan och storleken i Mitt rum."""
    if not re.search(r"storlek|mått|size", p.get("option", ""), re.I):
        return
    base, wall = p.get("size") or {}, p["cat"] == "tavlor-vaggar" or re.search(r"gardin|affisch|tavla|spegel", plain(p["name"]))
    for name, x in zip(p["variants"], p["vinfo"]):
        k = 0.1 if re.search(r"\d\s*mm\b", name) else 100 if re.search(r"\d\s*m\b", name) else 1
        two, lone = re.search(r"(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)", name), re.search(r"(\d+(?:[.,]\d+)?)\s*(?:cm|mm|m)\b", name)
        if two:
            a, b = (tidy(float(v.replace(",", ".")) * k) for v in two.groups())
            if p["_rug"] or (base.get("d") and not base.get("h")):
                wide = base.get("w", 2) >= base.get("d", 1)
                x["size"] = {"w": max(a, b) if wide else min(a, b), "d": min(a, b) if wide else max(a, b)}
            elif base.get("h") or wall:
                if base.get("h") and a != b and (base["w"] > base["h"]) != (a > b) and base["w"] != base["h"]:
                    a, b = b, a
                x["size"] = {"w": a, "h": b}
        elif lone and base.get("h") and base["w"] == base["h"] and not base.get("d"):
            n = tidy(float(lone.group(1).replace(",", ".")) * k)
            x["size"] = {"w": n, "h": n}
    if not base and p["vinfo"][0].get("size"):
        p["size"] = dict(p["vinfo"][0]["size"])


def lowest_before(log):
    """The lowest price in the 30 days before the price it has now began (prisinformationslagen 7 a §)."""
    if len(log) < 2:
        return None
    start = datetime.date.fromisoformat(log[-1][0])
    since, low = start - datetime.timedelta(days=30), None
    for i, (day, price) in enumerate(log[:-1]):
        until = datetime.date.fromisoformat(log[i + 1][0])
        if until > since:
            low = price if low is None else min(low, price)
    return low


def finish(p, facts):
    """The picture's facts laid into the product: tones in the variants' order, each variant's own picture."""
    where, seen, cuts = facts.pop("_where", {}), facts.pop("_tone", {}), facts.pop("_cuts", {})
    own = facts.pop("tone", [])
    dots = [s or seen.get(x.get("_img")) for s, x in zip(p.pop("_swatch"), p["vinfo"])]
    p["tone"] = ([d or (own + ["#D8C6A8"])[0] for d in dots] if any(dots) else own) or ["#D8C6A8"]
    if len(p["tone"]) == 1 and len(own) > 1:
        p["tone"].append(own[1])
    for x in p["vinfo"]:
        i = x.pop("_img", None)
        if len(p["vinfo"]) > 1 and i in where and where[i] != "off":
            x["pic"] = where[i]
        if len(p["vinfo"]) > 1 and i in cuts:
            x["cut"], x["ratio"] = cuts[i]
    p.pop("_rug", None)
    p.update(facts)
    return {k: v for k, v in p.items() if v not in ("", [], None) or k in ("short", "story", "use", "material", "rooms", "styles", "needs", "gift", "occ", "care", "collections", "cat")}


def overview(cuts):
    n, s = min(6, max(1, len(cuts))), 230
    rows = -(-len(cuts) // n)
    out = Image.new("RGB", (n * s, max(1, rows) * (s + 22)), (188, 184, 176))
    d = ImageDraw.Draw(out)
    for i, (h, b) in enumerate(cuts):
        im = Image.open(io.BytesIO(b)).convert("RGBA")
        im.thumbnail((s - 26, s - 26), Image.LANCZOS)
        x, y = (i % n) * s, (i // n) * (s + 22)
        out.paste(im, (x + (s - im.width) // 2, y + (s - im.height) // 2), im)
        d.text((x + 6, y + s), h[:34], fill=(30, 28, 26))
    b = io.BytesIO()
    out.save(b, "JPEG", quality=85)
    return b.getvalue()


# ---------------------------------------------------------------------------------------------- all of it
def main():
    ap = argparse.ArgumentParser(description="Hämtar sortimentet från Shopify")
    ap.add_argument("--torr", action="store_true")
    ap.add_argument("--om-bilderna", action="store_true")
    ap.add_argument("--till", default=str(ROOT))
    ap.add_argument("--adress")
    a = ap.parse_args()
    to = Path(a.till)
    site = json.loads(subprocess.run(["node", "-e", SITE, str(ROOT / "assets/js")], capture_output=True, text=True, check=True).stdout)
    shop = site["shopify"]
    if not a.adress and not (shop.get("domain") and shop.get("token")):
        sys.exit("Fyll i shopify.domain och shopify.token i assets/js/config.js först (Storefront-nyckeln, inte Admin-nyckeln).")
    s = Shop(a.adress or f"https://{shop['domain']}/api/{shop.get('version') or VERSION}/graphql.json", shop.get("token") or "test")

    say("Läser sortimentet …")
    nodes = s.pages(Q_PRODUCTS, "products", {"land": "SE", "sprak": "SV"})
    if not nodes:
        sys.exit("Shopify svarade, men inga produkter är publicerade i den försäljningskanal nyckeln hör till (Headless). Publicera dem där och försök igen.")
    # the gift card is not a thing for a room: it gets its own page (presentkort/), with the amounts it has in Shopify
    card = [{"id": v["id"], "price": round(float(v["price"]["amount"]))} for n in nodes if n.get("isGiftCard") for v in n["variants"]["nodes"] if v["availableForSale"]]
    nodes = [n for n in nodes if not n.get("isGiftCard")]
    english = {n["id"]: n for n in s.pages(Q_PRODUCTS, "products", {"land": "SE", "sprak": "EN"})}
    every = s.pages(Q_LOOKS, "collections", {"sprak": "SV"})
    cols = [c for c in every if c["handle"].startswith("look-")]
    texts = {c["handle"][9:]: c for c in every if c["handle"].startswith("kategori-") and clean(c["description"])}  # the text on top of a category
    cols_en = {c["handle"]: c for c in s.pages(Q_LOOKS, "collections", {"sprak": "EN"})} if cols or texts else {}

    keep = to / "tools/katalog"
    read = lambda name: json.loads((keep / name).read_text(encoding="utf-8")) if (keep / name).exists() else {}  # noqa: E731
    history, known, today = read("priser.json"), {} if a.om_bilderna else read("bilder.json"), datetime.date.today().isoformat()
    products, eng, notes, jobs = [], {}, {}, []
    for i, n in enumerate(nodes):
        p, e, warn = product(n, english.get(n["id"]), site, history, today)
        p["added"] = i + 1
        if n.get("publishedAt"):
            p["born"] = n["publishedAt"][:10]
        eng.update(e)
        notes[p["handle"]] = warn
        products.append(p)
        raw = n["images"]["nodes"]
        jobs.append((p, raw, n["variants"]["nodes"], hashlib.sha1(json.dumps([[x["url"], x.get("altText")] for x in raw] + [p["_rug"], 2] + [(x.get("image") or {}).get("id") for x in n["variants"]["nodes"]]).encode()).hexdigest()[:16]))

    say(f"{len(products)} produkter. Gör bilderna …")
    files, bild = {}, {}

    def one(job):
        p, raw, raw_variants, key = job
        old = known.get(p["handle"])
        if old and old["key"] == key and all((to / f).exists() for f in old["files"]):
            return p, old["facts"], {}, old["warn"], key, old["files"]
        try:
            facts, made, warn = pictures(p, raw, raw_variants, fetch)
        except (OSError, ValueError, urllib.error.URLError) as e:
            return p, None, {}, [f"bilderna kunde inte hämtas ({e})"], key, []
        return p, facts, made, warn, key, sorted(made)

    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for p, facts, made, warn, key, names in pool.map(one, jobs):
            notes[p["handle"]] += warn
            if facts is None:
                sys.exit(f"{p['name']}: {warn[0]}. Inget är skrivet. Försök igen.")
            files.update(made)
            bild[p["handle"]] = {"key": key, "facts": json.loads(json.dumps(facts)), "warn": warn, "files": names}
            products[products.index(p)] = finish(p, dict(facts))

    looks = []
    sold = {p["handle"]: p for p in products}
    for c in cols:
        items = [x["handle"] for x in c["products"]["nodes"] if x["handle"] in sold][:5]
        if len(items) < 2:
            notes.setdefault("looken " + c["title"], []).append("har färre än två saker och visas inte")
            continue
        room = plain((c.get("metafield") or {}).get("value"))
        if room not in dict(site["rooms"]):
            room = collections.Counter(r for h in items for r in sold[h]["rooms"]).most_common(1)[0][0]
        l = {"id": c["handle"][5:], "name": c["title"].strip(), "room": room, "lead": clean(c["description"]), "items": items}
        if c.get("image"):
            im, _ = flat(fetch(c["image"]["url"], 2400))
            files.update(ladder(framed(im.convert("RGB"), 2400, 1340), LADDER["look"], f"assets/img/look/{l['id']}"))
            l["pic"] = 1
        e = cols_en.get(c["handle"])
        if e and e["title"].strip() and e["title"].strip() != l["name"]:
            l["en"] = e["title"].strip()  # so that "Hela looken Mjukt hörn" is said in English too
        for x, y in ((l["name"], (e or {}).get("title")), (l["lead"], clean((e or {}).get("description") or ""))):
            if x and y and x != y:
                eng[x] = y
        looks.append(l)
    leads = {}
    for cid, c in texts.items():
        if cid not in site["cats"]:
            notes.setdefault("samlingen " + c["title"], []).append(f"adressen kategori-{cid} är ingen kategori på sajten, så texten används inte")
            continue
        leads[cid] = clean(c["description"])
        y = clean((cols_en.get(c["handle"]) or {}).get("description") or "")
        if y and y != leads[cid]:
            eng[leads[cid]] = y

    text = "/* Sortimentet från Shopify. Skrivs av tools/hamta_produkter.py, ändra det i Shopify i stället. */\nwindow.RQ_CATALOG = " + json.dumps({"source": "shopify", "at": today, "products": products, "looks": looks, **({"categories": leads} if leads else {}), **({"giftCard": sorted(card, key=lambda x: x["price"])} if card else {})}, ensure_ascii=False, separators=(",", ":")) + ";\n"
    sheet = [(h, files.get(f"assets/img/cut/{h}.webp") or (to / f"assets/img/cut/{h}.webp").read_bytes()) for h in sold]
    for h, p in sold.items():  # and each colour that has a cut-out of its own
        for name, x in zip(p.get("variants") or [], p["vinfo"]):
            if x.get("cut"):
                f = f"assets/img/cut/{h}-{x['cut']}.webp"
                sheet.append((f"{h}, {name}", files.get(f) or (to / f).read_bytes()))
    if a.torr:
        say(f"Torrkörning: {len(products)} produkter, {len(looks)} looks och {len(files)} nya bildfiler skulle skrivas.")
    else:
        out = {"assets/js/katalog.js": text.encode(), "tools/katalog/priser.json": json.dumps(history, indent=0).encode(), "tools/katalog/bilder.json": json.dumps(bild, ensure_ascii=False, separators=(",", ":")).encode(),
               "tools/katalog/oversikt.jpg": overview(sheet), "tools/i18n-add/katalog.json": (json.dumps(eng, ensure_ascii=False, indent=1) + "\n").encode(), **files}
        for f, b in out.items():
            (to / f).parent.mkdir(parents=True, exist_ok=True)
            (to / f).write_bytes(b)
        gone = [f for h, x in read("bilder.json").items() if h not in sold for f in x["files"]] if a.om_bilderna else [f for h, x in known.items() if h not in sold for f in x["files"]]
        for f in gone:  # pictures this tool made for products that are no longer in the shop
            (to / f).unlink(missing_ok=True)
        say(f"Klart: {len(products)} produkter, {len(looks)} looks, {len(files)} nya bildfiler" + (f", {len(gone)} gamla borttagna" if gone else "") + f", {len(eng)} engelska texter.")
        say(f"Titta igenom de frilagda bilderna: {to / 'tools/katalog/oversikt.jpg'}")
    if any(notes.values()):
        say("\nAtt rätta i Shopify:")
        for h, w in notes.items():
            for x in dict.fromkeys(w):
                say(f"  {h}: {x}")
    if not a.torr and to == ROOT:
        say("")
        return subprocess.run([sys.executable, str(ROOT / "tools/kolla_produkter.py")]).returncode
    return 0


if __name__ == "__main__":
    sys.exit(main())
