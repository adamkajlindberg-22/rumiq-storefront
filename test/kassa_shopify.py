#!/usr/bin/env python3
"""Buying for real: the way from the cart through Shopify's checkout and back.   python3 test/kassa_shopify.py [lage|kassa|tack|angra|form]
Runs against the made-up shop in test/_butik.py, with the shop open and connected (RQ_CONFIG.open, RQ_CONFIG.shopify):
  lage    today's price and stock replace those of the last fetch, on cards, product page and in the cart
  kassa   the step to the checkout: the right things, discount codes, present and e-mail; what has changed is told before the payment
  tack    an order that has been paid empties the cart, is thanked for and lies in the profile; an unpaid one does nothing
  angra   the withdrawal: no sign-in, two steps, a receipt; and tracking
  kort    a gift card: to somebody (at once, on a day) or to the buyer, paid by itself, the cart is left alone
  koll    tools/kolla_kassan.py finds every difference between Shopify's checkout and what the site promises
  form    Kontakt, ideas and votes: sent to the server when it is there, otherwise written as an e-mail
and that nothing at all is asked of Shopify while the shop is not connected."""
import concurrent.futures, json, re, shutil, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "test"))
import _butik  # noqa: E402

PARTS = sys.argv[1:] or ["lage", "kassa", "tack", "kort", "koll", "angra", "form"]
fails, n = [], [0]


def ok(cond, name):
    n[0] += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


tmp = Path(tempfile.mkdtemp(prefix="rumiq-kassa-"))
first = _butik.Site(_butik.Shop(), ROOT, tmp)
code, said = first.fetch()
ok(code == 0, f"the range is fetched: {said[-300:]}")
K = first.catalog()


def go(g, r, ms=350):
    g.evaluate("(r) => { location.hash = '#' + r; }", r)
    g.wait_for_timeout(ms)


text = lambda g, s="main": g.evaluate("(s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\\u00a0/g, ' ') : ''; }", s)
add = lambda g, *vs: g.evaluate("(vs) => vs.forEach(([v, q]) => RQ.shop.addToCart(v, q))", [list(v) if isinstance(v, tuple) else [v, 1] for v in vs])


def part_lage(b, site):
    t, shop = "[lage]", site.shop
    shop.price["golvlampa-nord"], shop.price["ullmatta-fjord::0"] = 1299, 2790
    shop.out.add("vas-ler")
    g = site.page(b, False, opened=True, K=K)
    g.wait_for_function("RQ.shop.changed && RQ.shop.changed.length", timeout=8000)
    g.wait_for_timeout(200)
    card = lambda h: g.evaluate("(h) => { const c = [...document.querySelectorAll('article.card')].find((x) => x.querySelector('[data-wish]').dataset.wish === h); return { p: c.querySelector('.ct').innerText.replace(/\\u00a0/g, ' '), out: !!c.querySelector('.tag-out:not([hidden])'), add: !!c.querySelector('.qadd:not([hidden])') }; }", h)
    ok("1 299 kr" in card("golvlampa-nord")["p"], f"{t} a card shows today's price: {card('golvlampa-nord')}")
    ok("Från 2 790 kr" in card("ullmatta-fjord")["p"], f"{t} a thing in sizes shows today's lowest: {card('ullmatta-fjord')}")
    v = card("vas-ler")
    ok(v["out"] and not v["add"], f"{t} sold out since the last fetch: marked, and cannot be added: {v}")
    go(g, "produkt-golvlampa-nord")
    ok("1 299 kr" in text(g, ".pinfo"), f"{t} the product page too")
    go(g, "produkt-vas-ler")
    ok("Slut just nu" in text(g, ".pinfo") and g.evaluate("RQ.shop.addToCart('vas-ler::0', 1)") is False, f"{t} the sold out product page says so")
    asked = len(shop.asked)
    go(g, "butik")
    go(g, "looks")
    ok(len(shop.asked) == asked, f"{t} pages do not ask again within five minutes: {len(shop.asked) - asked}")
    h = {k.lower(): v for k, v in shop.asked[-1][0].items()}
    ok(h.get("x-shopify-storefront-access-token") == "offentlig-nyckel", f"{t} the public key goes in the header")
    ok(not g.errs, f"{t} no errors {g.errs}")
    g.context.close()
    # Shopify does not answer: the site goes on with what it has
    shop.fail = 503
    g = site.page(b, True, opened=True, K=K)
    g.wait_for_timeout(1200)
    ok("1 499 kr" in text(g) and not g.errs, f"{t} without an answer the shop shows the prices of the last fetch: {g.errs}")
    shop.fail = None
    g.context.close()
    # in English: the name of a look is said in English in the middle of a sentence too
    g = site.page(b, True, lang="en", opened=True, K=K)
    add(g, *[f"{h}::0" for h in K["looks"][0]["items"]])
    go(g, "kassa", 700)
    s = text(g, "#coSum")
    ok("Whole look Soft corner" in s and "Mjukt" not in s, f"{t} English: {s[-260:]}")
    g.context.close()
    # not connected: nothing is asked
    before = len(shop.asked)
    g = site.page(b, True, K=K)
    g.wait_for_timeout(1500)
    add(g, "mugg-sten::0")
    go(g, "kassa")
    ok(len(shop.asked) == before and g.evaluate("RQ.shop.live()") is False and "Testläge" in text(g), f"{t} before the opening nothing is asked and the test checkout is used")
    g.context.close()


def part_kassa(b, site, phone):
    t, shop = f"[kassa {'phone' if phone else 'computer'}]", site.shop
    g = site.page(b, phone, opened=True, K=K)
    look = K["looks"][0]["items"]
    add(g, *[f"{h}::0" for h in look], ("mugg-sten::0", 2))
    go(g, "kassa", 700)
    s = text(g)
    total = g.evaluate("RQ.shop.cartTotalBeforeShipping()")
    want = sum((499 if False else next(p for p in K["products"] if p["handle"] == h)["vinfo"][0]["price"]) for h in look)
    ok("Till betalningen" in s and "Testläge" not in s and "testorder" not in s.lower() and not g.evaluate("!!document.querySelector('main [name=street]')"), f"{t} one short page: no address, no test words")
    ok(abs(g.evaluate("RQ.shop.cartDiscount()") - round(want * 0.1)) <= 1, f"{t} the look's ten per cent is counted")
    ok("Fri till ombud och paketskåp" in s, f"{t} the freight is told")
    if not phone:
        tops = g.evaluate("[...document.querySelectorAll('.co-split > *')].map((e) => Math.round(e.getBoundingClientRect().top))")
        ok(tops[0] == tops[1], f"{t} the two boxes start on the same line: {tops}")
    over = g.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    ok(over <= 1, f"{t} nothing sticks out: {over}")
    g.check("#coGift")
    g.fill("[name=giftNote]", "Grattis på nya hemmet! ”Kram”")
    g.click("#coLive button[type=submit]")
    g.wait_for_url(re.compile(r"/checkouts/\d+$"), timeout=8000)
    i = shop.carts[-1]
    got = sorted((l["merchandiseId"].rsplit("/", 1)[1], l["quantity"]) for l in i["lines"])
    ids = {p["handle"]: p["vinfo"][0]["id"].rsplit("/", 1)[1] for p in K["products"]}
    ok(got == sorted([(ids[h], 1) for h in look] + [(ids["mugg-sten"], 2)]), f"{t} exactly the things in the cart: {got}")
    ok(i["discountCodes"] == ["LOOK-MJUKT-HORN"], f"{t} the look's code goes along: {i['discountCodes']}")
    ok(i["note"].startswith("PRESENT") and "Kram" in i["note"] and {"key": "Present", "value": "Ja, inga priser på följesedeln"} in i["attributes"], f"{t} the present and its words: {i.get('note')}")
    ok(i["buyerIdentity"] == {"countryCode": "SE"}, f"{t} a guest's details are not sent: {i['buyerIdentity']}")
    # Back from Shopify without paying: everything is there and the button can be pressed again
    g.go_back()
    g.wait_for_function(site.READY)
    g.wait_for_timeout(900)
    ok(g.evaluate("RQ.shop.cartCount()") == len(look) + 2 and g.evaluate("!document.querySelector('#coLive button[type=submit]').disabled"), f"{t} back without paying: the cart is untouched")
    # a signed-in customer's e-mail follows
    g.evaluate("RQ.shop.signIn('kund@exempel.se', 'Kim Kund')")
    # things change between the choice and the payment
    shop.out.add("plad-dis")
    shop.left["mugg-sten"] = 1
    shop.price["golvlampa-nord"] = 1699
    carts = len(shop.carts)
    g.evaluate("RQ.shop.refreshRange = () => Promise.resolve(false)")  # the page has not had time to ask again
    g.click("#coLive button[type=submit]")
    g.wait_for_function("document.querySelector('#coSaid').innerText.length > 20", timeout=8000)
    m = text(g, "#coSaid")
    ok(len(shop.carts) == carts + 1 and "/checkouts/" not in g.url, f"{t} the customer stays when something has changed")
    ok("Pläd Dis" in m and "slut" in m and "bara 1 st kvar av Mugg Sten" in m and "kostar nu 1 699 kr" in m, f"{t} and is told what: {m[:300]}")
    ok(shop.carts[-1]["buyerIdentity"].get("email") == "kund@exempel.se", f"{t} the signed-in customer's e-mail goes along")
    ok("1 699 kr" in text(g, "#coSum") and "Pläd" not in text(g, "#coSum") and "Hela looken" not in text(g, "#coSum"), f"{t} the sum follows: the look is no longer whole")
    g.click("#coLive button[type=submit]")
    g.wait_for_url(re.compile(r"/checkouts/\d+$"), timeout=8000)
    ok(shop.carts[-1]["discountCodes"] == [], f"{t} pressed again it goes on, without the discount")
    g.go_back()
    g.wait_for_function(site.READY)
    g.wait_for_timeout(500)
    # a code that Shopify does not know: the discount is not promised
    shop.out.clear(), shop.left.clear(), shop.price.clear()
    shop.codes.pop("LOOK-MJUKT-HORN", None)
    g.evaluate("(hs) => { RQ.shop.clearCart(); RQ.shop.refreshRange(true); }", look)
    g.wait_for_timeout(500)
    add(g, *[f"{h}::0" for h in look])
    go(g, "kassa", 500)
    before = g.evaluate("RQ.shop.cartTotalBeforeShipping()")
    g.click("#coLive button[type=submit]")
    g.wait_for_function("document.querySelector('#coSaid').innerText.length > 20", timeout=8000)
    ok("Rabatten på looken Mjukt hörn går inte att använda" in text(g, "#coSaid") and g.evaluate("RQ.shop.cartTotalBeforeShipping()") > before, f"{t} a discount Shopify says no to is taken away and told: {text(g, '#coSaid')[:200]}")
    # no answer
    shop.fail = 500
    g.click("#coLive button[type=submit]")
    g.wait_for_function("/svarar inte just nu/.test(document.querySelector('#coSaid').innerText)", timeout=8000)
    ok(g.evaluate("RQ.shop.cartCount()") == len(look), f"{t} no answer from the checkout: said, and nothing is lost")
    shop.fail = None
    ok(not g.errs, f"{t} no errors {g.errs}")
    g.context.close()


def part_tack(b, site):
    t, shop = "[tack]", site.shop
    g = site.page(b, True, opened=True, K=K, config="v.shopify.account = 'https://konto.exempel.se/orders';")
    add(g, ("mugg-sten::0", 2), "vas-ler::0")
    go(g, "kassa", 500)
    g.click("#coLive button[type=submit]")
    g.wait_for_url(re.compile(r"/checkouts/\d+$"), timeout=8000)
    cid = f"gid://shopify/Cart/{len(shop.carts)}?key=1"
    # not paid: the shop is as it was
    g.goto(site.url + "butik/")
    g.wait_for_function(site.READY)
    g.wait_for_timeout(1500)
    ok(g.evaluate("RQ.shop.cartCount()") == 3 and g.evaluate("RQ.shop.orders().length") == 0, f"{t} not paid: the cart is left alone")
    # something more is put in the cart, then the first order is paid in the other window
    add(g, "korg-sjogras::0", "handduk-vag::0")
    shop.paid.add(cid)
    g.goto(site.url + "butik/")
    g.wait_for_function("window.RQ && RQ.shop && RQ.shop.orders().length === 1", timeout=8000)
    g.wait_for_timeout(400)
    ok(g.evaluate("RQ.shop.cartLines().map((l) => l.product.handle)") == ["handduk-vag"], f"{t} paid: what was ordered leaves the cart, what came after stays: {g.evaluate('RQ.shop.cartLines().map((l) => l.product.handle)')}")
    ok("Tack för din beställning" in text(g, "#toast"), f"{t} a word of thanks where you are: {text(g, '#toast')}")
    num = g.evaluate("RQ.shop.orders()[0].number")
    go(g, "order-" + num, 500)
    s = text(g)
    ok("Tack för din beställning!" in s and "test" not in s.lower() and "Mugg Sten" in s and "2 st" in s and "ordernumret" in s.lower(), f"{t} the thank-you page: {s[:200]}")
    ok("undefined" not in s and "NaN" not in s and "null" not in s, f"{t} without holes")
    # the address Shopify's thank-you page leads back to
    add(g, "mugg-sten::0")
    go(g, "kassa", 500)
    g.click("#coLive button[type=submit]")
    g.wait_for_url(re.compile(r"/checkouts/\d+$"), timeout=8000)
    shop.paid.add(f"gid://shopify/Cart/{len(shop.carts)}?key=1")
    g.goto(site.url + "tack/")
    g.wait_for_function("window.RQ && RQ.shop && /^order-/.test(RQ.currentRoute() || '')", timeout=9000)
    ok(g.evaluate("RQ.shop.orders().length") == 2, f"{t} /tack/ leads to the order")
    go(g, "tack", 600)
    # tracking
    go(g, "spara-order", 400)
    s = text(g)
    ok("Öppna mina beställningar" in s and g.evaluate("document.querySelector('.tr-live a').href") == "https://konto.exempel.se/orders" and "Mugg Sten" in s and "testordrar" not in s and "TEST-" not in g.evaluate("document.querySelector('main').innerHTML"), f"{t} tracking leads to the customer's pages at Shopify, and shows what was bought here")
    ok(not g.errs, f"{t} no errors {g.errs}")
    g.context.close()


def part_kort(b, site):
    t, shop = "[kort]", site.shop
    attrs = lambda: {a["key"]: a["value"] for a in shop.carts[-1]["lines"][0].get("attributes") or []}
    g = site.page(b, True, opened=True, K=K)
    add(g, "mugg-sten::0")
    go(g, "presentkort", 500)
    ok("250 kr" in text(g, ".gc-amts") and "2 000" not in text(g, ".gc-amts") and "500 kr" in text(g, "#gcAmt"), f"{t} the amounts there are in Shopify: {text(g, '.gc-amts')}")
    ok("öppnar" not in text(g).replace("Öppnar", "") and not g.evaluate("!!document.querySelector('#gcForm')"), f"{t} it can be bought, no waiting list")
    g.click("#gcBuy button[type=submit]")
    ok("Skriv vem" in text(g, "#gcSt"), f"{t} the name is asked for")
    g.fill("#gcBuy [name=name]", "Kim <b>K</b>")
    g.click("#gcBuy button[type=submit]")
    ok("e-postadress" in text(g, "#gcSt"), f"{t} and the e-mail")
    ok(text(g, "#gcHi") == "Till Kim <b>K</b>", f"{t} the name is on the card, as written: {text(g, '#gcHi')}")
    g.fill("#gcBuy [name=email]", "kim@exempel.se"), g.fill("#gcBuy [name=note]", "Grattis!")
    day = g.evaluate("(() => { const d = new Date(Date.now() + 5 * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()")
    g.fill("#gcBuy [name=date]", day)
    g.click("[data-gc] >> nth=2")
    ok("1 000 kr" in text(g, "#gcAmt"), f"{t} another amount shows on the card")
    shop.fail = 500
    g.click("#gcBuy button[type=submit]")
    g.wait_for_function("/svarar inte/.test(document.querySelector('#gcSt').innerText)", timeout=8000)
    shop.fail = None
    g.click("#gcBuy button[type=submit]")
    g.wait_for_url(re.compile(r"/checkouts/\d+$"), timeout=8000)
    a = attrs()
    ok(shop.carts[-1]["lines"][0]["merchandiseId"].endswith("/9900") and a.get("__shopify_send_gift_card_to_recipient") == "true" and a.get("Recipient email") == "kim@exempel.se" and a.get("Recipient name") == "Kim <b>K</b>" and a.get("Message") == "Grattis!" and a.get("Send on") == day and "__shopify_offset" in a, f"{t} Shopify gets what it needs to send it on the day: {a}")
    shop.paid.add(f"gid://shopify/Cart/{len(shop.carts)}?key=1")
    g.goto(site.url + "tack/")
    g.wait_for_function("window.RQ && RQ.shop && /^order-/.test(RQ.currentRoute() || '')", timeout=9000)
    g.wait_for_timeout(400)
    s = text(g)
    ok("Presentkort" in s and "1 000 kr" in s and "undefined" not in s and "i ditt rum" not in s and "Köp igen" not in s and "packar" not in s and "arbetsdagar" not in s and "Presentkortet mejlas" in s and "Till Kim <b>K</b>" in s, f"{t} thanked for: {s[:300]}")
    ok(g.evaluate("RQ.shop.cartCount()") == 1, f"{t} the cart is left alone")
    go(g, "presentkort", 400)
    g.check("#gcBuy [name=who][value=me]")
    ok(not g.is_visible("#gcTo") and text(g, "#gcHi") == "", f"{t} to myself: nothing about a receiver")
    g.click("#gcBuy button[type=submit]")
    g.wait_for_url(re.compile(r"/checkouts/\d+$"), timeout=8000)
    ok(attrs() == {}, f"{t} and nothing is sent to anybody else: {attrs()}")
    ok(not g.errs, f"{t} no errors {g.errs}")
    g.context.close()
    # no gift card in the shop: a waiting list, without a promise that has passed
    g = site.page(b, False, opened=True, K={k: v for k, v in K.items() if k != "giftCard"})
    go(g, "presentkort", 400)
    ok("Presentkorten är inte här riktigt än" in text(g) and g.evaluate("!!document.querySelector('#gcForm')"), f"{t} without a gift card in Shopify: the waiting list")
    g.context.close()


def part_koll(b, site):
    """tools/kolla_kassan.py: says yes when the shop counts as the site does, and says what is wrong when it does not."""
    t, shop = "[koll]", site.shop

    def run():
        r = subprocess.run([sys.executable, str(ROOT / "tools/kolla_kassan.py"), "--adress", shop.url, "--till", str(tmp)], capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr
    code, said = run()
    ok(code == 0 and "Kassan räknar lika som sajten." in said and "LOOK-MJUKT-HORN" in said and "Svep-paketet" in said, f"{t} all is well: {said[-500:]}")
    keep = dict(shop.codes)
    for what, change, words in (
            ("a look's code is missing", lambda: shop.codes.pop("LOOK-MJUKT-HORN"), "koden LOOK-MJUKT-HORN finns inte"),
            ("another discount than promised", lambda: shop.codes.update({"SVEP": (0.05, None, 3)}), "Svep-paketet: koden SVEP ger"),
            ("a code that also works on one thing", lambda: shop.codes.update({"LOOK-LUGNT-BADRUM": (0.1, _butik.LOOKS[1][6], 1)}), "rabatt på en ensam sak"),
            ("another freight", lambda: shop.ship.__setitem__(1, ("Hem till dörren", 99, 0)), "Frakten till hem till dörren är 89 kr på sajten"),
            ("no free freight", lambda: shop.ship.__setitem__(0, ("Ombud eller paketskåp", 49, 0)), "lovar fri frakt från 799 kr")):
        ship = list(shop.ship)
        change()
        code, said = run()
        ok(code == 1 and words in said, f"{t} {what}: {code} {said[-400:]}")
        shop.codes, shop.ship = dict(keep), ship


def part_angra(b, site):
    t = "[angra]"
    g = site.page(b, True, opened=True, K=K)
    go(g, "angra", 400)
    s = text(g)
    ok("Ångra avtalet här" in s and "förhandsversion" not in s.lower() and "testord" not in s.lower(), f"{t} the page speaks of real orders")
    g.click("#wdLive button[type=submit]")
    ok(g.evaluate("document.querySelectorAll('#wdLive [aria-invalid=true]').length") == 3, f"{t} name, e-mail and order number are asked for")
    g.fill("[name=name]", "Kim Kund")
    g.fill("[name=email]", "kim@exempel.se")
    g.fill("[name=num]", "#1024")
    g.check("[name=what][value=some]")
    g.click("#wdLive button[type=submit]")
    ok("Skriv vilka varor" in text(g, "#wdStatus"), f"{t} some of the things: which ones")
    g.fill("[name=which]", "1 vas <b>Ler</b>")
    g.click("#wdLive button[type=submit]")
    g.wait_for_selector("#wdYes")
    ok(all(x in text(g, "#wdStep2") for x in ("#1024", "Kim Kund", "kim@exempel.se", "1 vas <b>Ler</b>")), f"{t} the statement is shown before it is confirmed")
    g.click("#wdBack")
    ok(g.evaluate("document.querySelector('[name=num]').value") == "#1024", f"{t} it can be changed")
    g.click("#wdLive button[type=submit]")
    g.click("#wdYes")
    g.wait_for_selector("#wdStep2 .maildraft")
    href = g.evaluate("decodeURIComponent(document.querySelector('.maildraft a.btn').href)")
    ok(href.startswith("mailto:support@rumiq.se") and "ångrar mitt köp" in href and "#1024" in href and "1 vas <b>Ler</b>" in href, f"{t} without the server: an e-mail, ready to send: {href[:120]}")
    ok("Skicka mejlet, så är köpet ångrat" in text(g, "#wdStep2"), f"{t} and it says that it is not done until it is sent")
    with g.expect_download() as d:
        g.click("#wdSave")
    ok("#1024" in Path(d.value.path()).read_text(encoding="utf-8"), f"{t} the receipt can be kept")
    ok(not g.errs, f"{t} no errors {g.errs}")
    g.context.close()
    # with the server
    sent = []
    g = site.page(b, False, opened=True, K=K, config="v.inbox.live = true;")
    g.context.route("**/functions/v1/inkorg", lambda r: (sent.append(r.request.post_data_json), r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body='{"ok":true,"mailed":true}')))
    go(g, "angra", 400)
    g.fill("[name=name]", "Kim Kund"), g.fill("[name=email]", "kim@exempel.se"), g.fill("[name=num]", "#1025")
    g.click("#wdLive button[type=submit]")
    g.click("#wdYes")
    g.wait_for_selector("#wdStep2 .result")
    ok("Vi har tagit emot det" in text(g, "#wdStep2") and "skickad till kim@exempel.se" in text(g, "#wdStep2"), f"{t} with the server: received, and confirmed by e-mail")
    ok(sent and sent[0]["kind"] == "angra" and sent[0]["order"] == "#1025" and sent[0]["what"] == "Hela beställningen", f"{t} what the server gets: {sent}")
    g.context.close()


def part_form(b, site):
    t = "[form]"
    for live in (False, True):
        sent = []
        g = site.page(b, not live, opened=True, K=K, config="v.inbox.live = true;" if live else "")
        g.context.route("**/functions/v1/inkorg", lambda r: (sent.append(r.request.post_data_json), r.fulfill(status=200, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body='{"ok":true}')))
        go(g, "kontakt", 400)
        g.fill("#contactForm [name=name]", "Kim"), g.fill("#contactForm [name=email]", "kim@exempel.se"), g.fill("#contactForm [name=msg]", "Hej! Passar mattan i en hall?")
        g.click("#contactForm button[type=submit]")
        g.wait_for_function("document.querySelector('#contactOut').innerText.length > 20")
        s = text(g, "#contactOut")
        if live:
            ok("vi har fått ditt meddelande" in s and sent and sent[0]["kind"] == "kontakt" and "hall" in sent[0]["text"], f"{t} Kontakt reaches the server: {s[:80]}")
        else:
            ok("Öppna mejlet" in s and "Passar mattan" in s and not sent, f"{t} Kontakt is written as an e-mail: {s[:80]}")
        go(g, "onska", 400)
        s = text(g)
        ok("förhandsversion" not in s.lower() and "när butiken öppnar" not in s, f"{t} Önska speaks of an open shop")
        if g.evaluate("!!document.querySelector('[data-vote]')"):
            g.click("[data-vote] >> nth=0"), g.click("[data-vote] >> nth=1")
            g.wait_for_timeout(1900)
            votes = [x for x in sent if x["kind"] == "rost"]
            ok(len(votes) == (1 if live else 0) and (not live or len(votes[0]["votes"]) == 2 and len(votes[0]["voter"]) == 24), f"{t} votes are sent once, when the finger has rested: {votes}")
        g.fill("#ideaForm [name=title]", "Fler <i>mörka</i> textilier")
        g.click("#ideaForm button[type=submit]")
        g.wait_for_timeout(500)
        ok(("vi har fått den" in text(g, "#toast").lower()) if live else ("Öppna mejlet" in text(g, "#ideaMail")), f"{t} an idea reaches RumIQ, or is written as an e-mail")
        ok("Fler <i>mörka</i> textilier" in text(g, "#ideer"), f"{t} your idea is shown to you as you wrote it")
        ok(not g.errs, f"{t} no errors {g.errs}")
        g.context.close()


JOBS = {"lage": [part_lage], "kassa": [lambda b, s: part_kassa(b, s, True), lambda b, s: part_kassa(b, s, False)], "tack": [part_tack], "koll": [part_koll], "kort": [part_kort], "angra": [part_angra], "form": [part_form]}


def run(job):
    with sync_playwright() as p:
        b = p.chromium.launch()
        try:
            job(b, _butik.Site(_butik.Shop(), ROOT, tmp))
        except Exception as e:  # one part that stops does not hide the others
            ok(False, f"stopped: {type(e).__name__}: {str(e)[:400]}")
        b.close()


with concurrent.futures.ThreadPoolExecutor(3) as pool:
    for f in [pool.submit(run, j) for k in PARTS for j in JOBS[k]]:
        f.result()
shutil.rmtree(tmp, ignore_errors=True)
print(f"kassa_shopify: {n[0] - len(fails)}/{n[0]} ok")
sys.exit(1 if fails else 0)
