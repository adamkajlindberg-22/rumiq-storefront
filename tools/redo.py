#!/usr/bin/env python3
"""Är butiken redo att öppna?   python3 tools/redo.py

Läser assets/js/config.js och sortimentet och säger på svenska vad som måste göras innan `open` får bli true.
"Stoppar" måste vara klart: tools/build.py vägrar bygga en öppen butik annars. "Bör göras" stoppar inte.
Det som inte syns i koden (Stripe, fal, mejl, domän) står i docs/overlamning/lansering.md."""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
READ = """
global.window = global; global.location = { search: "" }; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.document = { addEventListener() {}, documentElement: { classList: { add() {} } } };
const fs = require("fs"); for (const f of ["config.js", "katalog.js", "data.js"].filter((f) => fs.existsSync(process.argv[1] + "/" + f))) (0, eval)(fs.readFileSync(process.argv[1] + "/" + f, "utf8"));
const C = window.RQ_CONFIG, P = (window.RQ && window.RQ.PRODUCTS) || [];
console.log(JSON.stringify({ C, source: (window.RQ || {}).CATALOG_SOURCE || "", n: P.length, noid: P.filter((p) => !(p.vinfo && p.vinfo.length && p.vinfo.every((v) => v && v.id))).map((p) => p.name),
  nosafe: P.filter((p) => !(p.maker || (p.safety && p.safety.maker))).map((p) => p.name), lamps: P.filter((p) => p.cat === "belysning-atmosfar" && /lampa|lykta|pendel|plafond/i.test(p.name) && !(p.facts || []).some((f) => /sockel|ljuskälla|\\bled\\b/i.test(f.join(" ")))).map((p) => p.name), rated: P.filter((p) => p.rating).length, looks: ((window.RQ || {}).LOOKS || []).length, card: !!((window.RQ || {}).CATALOG || {}).giftCard,
  empty: ((window.RQ || {}).CATEGORIES || []).filter((c) => !P.some((p) => p.cat === c.id)).map((c) => c.name) }));
"""


def read():
    r = subprocess.run(["node", "-e", READ, str(ROOT / "assets/js")], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit("Kunde inte läsa config.js och data.js:\n" + r.stderr[-800:])
    return json.loads(r.stdout)


def english(text):
    """Is there an English text for this line? Numbers are {0}, {1} in the dictionary."""
    n = iter(range(9))
    key = re.sub(r"\d+(?:[ \u00a0]\d{3})*", lambda m: "{%d}" % next(n), text)
    return any(key in t or text in t for t in (json.loads(f.read_text(encoding="utf-8")) for f in (ROOT / "tools/i18n-add").glob("*.json")))


def check(d=None):
    """(stoppar, bör göras)"""
    d = d or read()
    c, stop, soft = d["C"], [], []
    shop, co, dl = c.get("shopify") or {}, c.get("company") or {}, c.get("delivery") or {}
    few = lambda names: ", ".join(names[:3]) + (f" och {len(names) - 3} till" if len(names) > 3 else "")
    if not (shop.get("domain") and shop.get("token")):
        stop.append("Shopify är inte kopplat: fyll i shopify.domain och shopify.token i config.js.")
    if d["source"] != "shopify":
        stop.append("Sortimentet är fortfarande exempelprodukterna: kör tools/hamta_produkter.py.")
    elif d["noid"]:
        stop.append(f"{len(d['noid'])} produkter saknar kopplingen till Shopify och kan inte köpas: {few(d['noid'])}.")
    if d["source"] == "shopify" and d["nosafe"]:
        stop.append(f"{len(d['nosafe'])} produkter saknar tillverkare (EU:s krav på produktsäkerhet): {few(d['nosafe'])}.")
    for key, what in (("name", "företagsnamn"), ("orgnr", "organisationsnummer"), ("vat", "momsregistreringsnummer"), ("address", "adress"), ("returnAddress", "returadress"), ("phone", "telefonnummer"), ("email", "e-post")):
        if not co.get(key):
            stop.append(f"Företagsuppgiften {what} saknas (company i config.js).")
    if not c.get("legalReviewed"):
        stop.append("Villkor och policyer är märkta Utkast: sätt legalReviewed till dagen de börjar gälla (\"2027-01-15\") när en jurist har läst dem.")
    if not dl.get("returnCost"):
        stop.append("Vem som betalar returfrakten är inte bestämt (delivery.returnCost).")
    if not dl.get("deliveryArea"):
        stop.append("Vart ni levererar är inte bestämt (delivery.deliveryArea).")
    if not (c.get("inbox") or {}).get("live"):
        stop.append("Ångra avtalet tar inte emot något på servern än. Lagen kräver att ångran tas emot direkt och bekräftas: driftsätt inkorg (studio-server.md 25) och sätt inbox.live till true.")
    om = ROOT / "docs/overlamning/mejl/shopify/orderbekraftelse.liquid"
    if co.get("name") and om.is_file() and co["name"].replace("'", "’") not in om.read_text(encoding="utf-8"):
        soft.append("Mejlen har inte företagsuppgifterna: kör tools/mejl/build_mejl.py och klistra in mejlen i Shopify igen (docs/overlamning/mejl.md).")
    if not shop.get("account"):
        soft.append("Spåra min beställning saknar knappen till kundens beställningar: fyll i shopify.account med adressen till kundkontona i Shopify.")
    if dl.get("fromCountry"):
        soft.append(f"Sajten säger att varorna skickas från {dl['fromCountry']} (delivery.fromCountry), utan tull. Kontrollera att det stämmer för alla leverantörer.")
    if d["source"] == "shopify":
        if d["looks"] < 4:
            soft.append(f"Bara {d['looks']} looks. Sidan Looks och startsidan blir tunna: gör minst fyra samlingar som heter look-… i Shopify.")
        if d["empty"]:
            soft.append(f"Tomma kategorier (döljs på sajten): {few(d['empty'])}.")
        if d.get("lamps"):
            soft.append(f"{len(d['lamps'])} lampor saknar uppgift om sockel och ljuskälla (rumiq.facts): {few(d['lamps'])}.")
        if d.get("rated") and not c.get("reviewsVerified"):
            soft.append(f"{d['rated']} produkter har omdömen som inte visas än: sätt reviewsVerified till true när bara köpare kan lämna dem.")
        if not d["card"]:
            soft.append("Inget presentkort i Shopify: sidan Presentkort samlar bara e-post.")
        soft.append("Startsidans film, bilderna i Studio och artiklarna visar exempelsakerna. Titta igenom dem mot det riktiga sortimentet.")
        soft.append("Kör tools/kolla_kassan.py: den provar rabatterna och frakten i Shopifys kassa.")
    for key in ("returnCost", "deliveryArea"):
        if dl.get(key) and not english(dl[key]):
            soft.append(f"Texten i delivery.{key} saknar engelska: lägg den i tools/i18n-add/.")
    if not c.get("payments"):
        soft.append("Betalsätten syns inte i kassan: fyll i payments när de är påslagna i Shopify.")
    if not (c.get("newsletter") or {}).get("live"):
        soft.append("Nyhetsbrevet går inte till Shopify än, så sajten lovar ingen rabatt för nya kunder.")
    return stop, soft


if __name__ == "__main__":
    stop, soft = check()
    print("Butiken är redo att öppna." if not stop else f"Inte redo att öppna än. {len(stop)} saker stoppar:")
    for x in stop:
        print("  ✗", x)
    if soft:
        print("Bör göras:")
    for x in soft:
        print("  ·", x)
    sys.exit(1 if stop else 0)
