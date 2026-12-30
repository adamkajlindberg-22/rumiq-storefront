#!/usr/bin/env python3
"""Räknar kassan lika som sajten?   python3 tools/kolla_kassan.py

Gör varukorgar i den riktiga Shopify-butiken och jämför med det sajten lovar. Inget köps, och korgarna försvinner av sig själva:
  - varje look: koden LOOK-<namn> finns och ger lika mycket rabatt som `lookDiscount`
  - Svep-paketet: koden i shopify.codes.svep ger lika mycket som `svepBundle.rate`
  - en ensam vara får ingen rabatt med en look-kod
  - frakten: priserna i `shipping` och gränsen `freeShippingFrom` är desamma i Shopify
Kör det efter tools/hamta_produkter.py, varje gång en look, en rabatt eller frakten har ändrats.

  --adress URL   fråga en annan adress än butikens (testerna)
  --till MAPP    läs sortimentet i en annan mapp än projektet (testerna)
"""
import argparse, json, subprocess, sys, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
READ = """global.window = global; global.location = { search: "" }; global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.document = { addEventListener() {}, documentElement: { classList: { add() {} } } };
const fs = require("fs"); for (const f of [process.argv[1] + "/config.js", process.argv[2], process.argv[1] + "/data.js"]) (0, eval)(fs.readFileSync(f, "utf8"));
const C = window.RQ_CONFIG;
console.log(JSON.stringify({ shopify: C.shopify || {}, look: C.lookDiscount || 0, svep: C.svepBundle, free: C.freeShippingFrom, ship: C.shipping || {}, source: RQ.CATALOG_SOURCE || "", looks: RQ.LOOKS,
  products: RQ.PRODUCTS.map((p) => ({ handle: p.handle, name: p.name, v: (p.vinfo || []).find((v) => v.id && !v.soldOut) || null })) }));"""
PROV = """mutation Prov($lines: [CartLineInput!], $codes: [String!]) { cartCreate(input: { lines: $lines, discountCodes: $codes, buyerIdentity: { countryCode: SE }, delivery: { addresses: [{ selected: true, address: { deliveryAddress: { countryCode: SE, city: "Stockholm", zip: "111 22", address1: "Storgatan 1", firstName: "Prov", lastName: "Prov" } } }] } }) { cart { id checkoutUrl discountCodes { code applicable } lines(first: 100) { nodes { quantity cost { totalAmount { amount } } merchandise { ... on ProductVariant { id price { amount } } } } } deliveryGroups(first: 5, withCarrierRates: true) { nodes { deliveryOptions { handle title estimatedCost { amount } } } } } userErrors { code field message } warnings { code message target } } }"""
kr = lambda n: f"{round(n):,} kr".replace(",", " ")  # noqa: E731


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--adress")
    ap.add_argument("--till", default=str(ROOT))
    a = ap.parse_args()
    cat = Path(a.till) / "assets/js/katalog.js"
    if not cat.exists():
        sys.exit("Det finns inget sortiment från Shopify än. Kör tools/hamta_produkter.py först.")
    d = json.loads(subprocess.run(["node", "-e", READ, str(ROOT / "assets/js"), str(cat)], capture_output=True, text=True, check=True).stdout)
    shop = d["shopify"]
    if not a.adress and not (shop.get("domain") and shop.get("token")):
        sys.exit("Fyll i shopify.domain och shopify.token i assets/js/config.js först.")
    url = a.adress or f"https://{shop['domain']}/api/{shop.get('version') or '2026-10'}/graphql.json"
    wrong, said = [], []

    def cart(vs, codes=()):
        lines = [{"merchandiseId": v["id"], "quantity": 1} for v in vs]
        q = urllib.request.Request(url, json.dumps({"query": PROV, "variables": {"lines": lines, "codes": list(codes)}}).encode(), {"Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": shop.get("token") or "test"})
        try:
            r = json.loads(urllib.request.urlopen(q, timeout=30).read())
        except (urllib.error.URLError, ValueError) as e:
            sys.exit(f"Shopify svarade inte: {e}")
        if r.get("errors"):
            sys.exit("Shopify förstod inte frågan: " + json.dumps(r["errors"], ensure_ascii=False)[:400])
        c = r["data"]["cartCreate"]
        if not c.get("cart"):
            sys.exit("Shopify gjorde ingen varukorg: " + json.dumps(c.get("userErrors"), ensure_ascii=False)[:400])
        n = c["cart"]["lines"]["nodes"]
        full = sum(x["quantity"] * float(x["merchandise"]["price"]["amount"]) for x in n)
        opts = [(o["title"], float(o["estimatedCost"]["amount"])) for g in c["cart"]["deliveryGroups"]["nodes"] for o in g["deliveryOptions"]]
        return {"full": full, "pay": sum(float(x["cost"]["totalAmount"]["amount"]) for x in n), "n": len(n), "ok": {x["code"].upper(): x["applicable"] for x in c["cart"]["discountCodes"]}, "opts": opts}

    by = {p["handle"]: p for p in d["products"]}
    can = sorted((p for p in d["products"] if p["v"]), key=lambda p: p["v"]["price"])

    def tryout(what, code, vs, rate):
        c = cart(vs, [code])
        want = c["full"] * rate
        got = c["full"] - c["pay"]
        if c["n"] < len(vs):
            wrong.append(f"{what}: någon av sakerna är slut i Shopify, så rabatten gick inte att prova.")
        elif not c["ok"].get(code.upper()):
            wrong.append(f"{what}: koden {code} finns inte i Shopify eller gäller inte för de här sakerna. Kunden lovas {round(rate * 100)} %.")
        elif abs(got - want) > max(2, len(vs)):
            wrong.append(f"{what}: koden {code} ger {kr(got)}, men sajten lovar {kr(want)} ({round(rate * 100)} % av {kr(c['full'])}).")
        else:
            said.append(f"{what}: {code} ger {kr(got)} av {kr(c['full'])}")

    if d["look"]:
        for l in d["looks"]:
            vs = [by[h]["v"] for h in l["items"] if h in by]
            code = "LOOK-" + l["id"].upper()
            if not all(vs):
                said.append(f"Looken {l['name']}: en sak är slut, så den provades inte")
                continue
            tryout(f"Looken {l['name']}", code, vs, d["look"])
            alone = cart(vs[:1], [code])
            if alone["full"] - alone["pay"] > 1:
                wrong.append(f"Looken {l['name']}: koden {code} ger rabatt på en ensam sak också. Kräv minst {len(vs)} varor ur looken i Shopify.")
    if d["svep"]:
        n = d["svep"]["min"]
        if len(can) >= n:
            tryout("Svep-paketet", (shop.get("codes") or {}).get("svep") or "SVEP", [p["v"] for p in can[:n]], d["svep"]["rate"])

    pick, home, free = d["ship"].get("pickup"), d["ship"].get("home"), d["free"]
    small = next(([p["v"]] for p in can if not free or p["v"]["price"] < free), None)
    big = next(([p["v"]] for p in can if free and p["v"]["price"] >= free), None)
    show = lambda o: ", ".join(f"{t} {kr(x)}" for t, x in o) or "inga alls"  # noqa: E731
    if small:
        o = cart(small)["opts"]
        for x, what in ((pick, "ombud och paketskåp"), (home, "hem till dörren")):
            if x is not None and not any(abs(v - x) < 1 for _, v in o):
                wrong.append(f"Frakten till {what} är {kr(x)} på sajten, men Shopify har: {show(o)}.")
        said.append(f"Frakt på {kr(small[0]['price'])}: {show(o)}")
    if big:
        o = cart(big)["opts"]
        if not any(v == 0 for _, v in o):
            wrong.append(f"Sajten lovar fri frakt från {kr(free)}, men Shopify har för {kr(big[0]['price'])}: {show(o)}.")
        said.append(f"Frakt på {kr(big[0]['price'])}: {show(o)}")

    for x in said:
        print("  ·", x)
    print("Kassan räknar lika som sajten." if not wrong else f"{len(wrong)} saker skiljer sig:")
    for x in wrong:
        print("  ✗", x)
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main()
