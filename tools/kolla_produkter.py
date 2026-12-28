#!/usr/bin/env python3
"""Kollar sortimentet innan det publiceras:  python3 tools/kolla_produkter.py

Läser sortimentet: assets/js/katalog.js (de riktiga produkterna från Shopify) om den finns, annars exemplen i assets/js/data.js, och säger på svenska
vad som är fel och vad som saknas. Ändrar ingenting.

FEL (stoppar, exit 1): sådant som får en sida att gå sönder eller visa fel, t.ex. en kategori, ett rum eller en
stil som inte finns, ett pris som saknas, två produkter med samma adress, en bild som saknas.
SAKNAS (varnar): sådant som sajten klarar sig utan men som kunden märker, t.ex. mått (Mitt rum visar då en ungefärlig
storlek) och uppgifterna om tillverkare och säkerhet som EU:s regler (GPSR) kräver innan försäljningen börjar.

Fälten för riktiga produkter, utöver exempelprodukternas: variants (namnen), vinfo (per variant: price, was, low30,
sku, soldOut), option ("Färg", "Storlek" …), soldOut, maker, euRep, safety. Se docs/overlamning/produkter.md."""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "assets/img"

JS = r"""global.window = global; const at = process.argv[1] + '/assets/js/'; if (require('fs').existsSync(at + 'katalog.js')) require(at + 'katalog.js'); require(at + 'data.js');
const R = global.RQ; console.log(JSON.stringify({ real: !!R.CATALOG, products: R.PRODUCTS, cats: R.CATEGORIES.map((c) => c.id), rooms: R.ROOMS.map((r) => r.id),
  styles: Object.keys(R.STYLES || {}), care: Object.keys(R.CARE || {}) }));"""

# the lists that only live in app.js: lamps (a lit and an unlit picture) and products shown without a cut-out
APP = (ROOT / "assets/js/app.js").read_text(encoding="utf-8")


def js_list(name):
    m = re.search(r"const " + name + r" = \[([^\]]*)\]", APP)
    return re.findall(r'"([^"]+)"', m.group(1)) if m else []


def main():
    try:
        out = subprocess.run(["node", "-e", JS, str(ROOT)], capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError) as e:
        sys.exit(f"Kunde inte läsa data.js med node: {getattr(e, 'stderr', '') or e}")
    d = json.loads(out)
    P, cats, rooms, styles, care = d["products"], set(d["cats"]), set(d["rooms"]), set(d["styles"]), set(d["care"])
    lamps = set(js_list("LAMPS"))
    fel, saknas = [], {}

    def miss(what, h):
        saknas.setdefault(what, []).append(h)

    seen = set()
    for p in P:
        h = p.get("handle") or "?"
        say = lambda t: fel.append(f"{h}: {t}")  # noqa: E731
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", h):
            say("adressen (handle) får bara ha a–z, 0–9 och bindestreck")
        if h in seen:
            say("två produkter har samma adress (handle)")
        seen.add(h)
        if not (p.get("name") or "").strip():
            say("namn saknas")
        if not isinstance(p.get("price"), (int, float)) or p["price"] <= 0:
            say(f"priset saknas eller är fel ({p.get('price')!r})")
        if p.get("was") and p["was"] <= p.get("price", 0):
            say("det tidigare priset (was) är inte högre än priset")
        if p.get("cat") not in cats:
            say(f"kategorin {p.get('cat')!r} finns inte (finns: {', '.join(sorted(cats))})")
        for key, allowed, what in (("rooms", rooms, "rummet"), ("styles", styles, "stilen"), ("care", care, "skötselrådet")):
            for x in p.get(key) or []:
                if x not in allowed:
                    say(f"{what} {x!r} finns inte")
        if not p.get("rooms"):
            say("inget rum (rooms): produkten syns då inte i rummen, Mitt rum eller Svep per rum")
        if not p.get("styles"):
            miss("stil (styles): Svep och stylisten kan inte para ihop den", h)
        vs, vi = p.get("variants"), p.get("vinfo")
        if vi is not None and len(vi) != len(vs or ["Standard"]):
            say("vinfo måste ha lika många rader som variants")
        for i, x in enumerate(vi or []):
            if x.get("price") is not None and (not isinstance(x["price"], (int, float)) or x["price"] <= 0):
                say(f"variant {i + 1} har ett felaktigt pris")
        if not p.get("tone"):
            miss("färgton (tone): kortets bakgrund och färgfiltren", h)
        for k, t in (("short", "kort text (short)"), ("story", "berättelse (story)")):
            if not (p.get(k) or "").strip():
                miss(t, h)
        if not p.get("use"):
            miss("tips (use): Så använder du den", h)
        if not (p.get("material") or "").strip():
            miss("material", h)
        if not (p.get("size") or {}).get("w"):
            miss("mått (size): Mitt rum visar då en ungefärlig storlek", h)
        if not p.get("maker"):
            miss("tillverkare (maker), krav enligt GPSR innan försäljning", h)
        if not p.get("safety"):
            miss("säkerhetsinformation (safety), krav enligt GPSR innan försäljning", h)

        need = [f"p/{h}-{s}.webp" for s in (600, 900, 1400)] + [f"cut/{h}.webp"]
        if d["real"]:
            need += [f"p/{h}-b{i}-{s}.webp" for i in range(2, (p.get("pics") or 1) + 1) for s in (600, 1400)]
            if p.get("noCut"):
                say("saknar en bild på vit eller genomskinlig botten: utan den går den inte att prova i Mitt rum")
            if not all(v.get("id") for v in vi or [{}]):
                say("saknar kopplingen till Shopify och går inte att köpa")
        if p.get("off") if d["real"] else h in lamps:
            need += [f"p/{h}-off-{s}.webp" for s in (600, 1400)]
        for f in need:
            if not (IMG / f).exists():
                say(f"bilden assets/img/{f} saknas")
        for s in (600, 1200) if p.get("detail") or not d["real"] else ():
            if not (IMG / f"d/{h}-{s}.webp").exists():
                miss("detaljbild (assets/img/d/): galleriet visar en bild mindre", h)
                break

    print(f"{len(P)} produkter kollade.")
    if fel:
        print(f"\nFEL ({len(fel)}), måste rättas:")
        for f in fel:
            print("  " + f)
    if saknas:
        print("\nSAKNAS (sajten fungerar, men kunden märker det):")
        for what, hs in sorted(saknas.items(), key=lambda x: -len(x[1])):
            names = ", ".join(hs[:4]) + (f" och {len(hs) - 4} till" if len(hs) > 4 else "")
            print(f"  {len(hs):>3} st saknar {what}" + ("" if len(hs) == len(P) else f": {names}"))
    if not fel and not saknas:
        print("Allt finns.")
    return 1 if fel else 0


if __name__ == "__main__":
    sys.exit(main())
