#!/usr/bin/env python3
"""Mejl och nyhetsbrev (founder 19 dec: "snygga och fina mejl ... lyxigt och enkelt").
1. tools/mejl/build_mejl.py writes nine Shopify notifications and three mailings that parse as Liquid and render.
2. The footer form keeps the address as before (waitlist), and with RQ_CONFIG.newsletter.live it goes to the newsletter
   server instead, with the list, the language and the Svep style. The consent line sits under the form, also in English.
3. Creating an account with e-mail and password has an empty newsletter box.
Run after `python3 tools/build.py`:
   python3 test/v16_mejl.py"""
import http.server, json, re, socketserver, subprocess, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


# ---------- 1. the mails ----------
r = subprocess.run([sys.executable, str(ROOT / "tools/mejl/build_mejl.py")], capture_output=True, text=True)
ok(r.returncode == 0, f"the mail builder runs ({r.stderr[-300:]})")
M = ROOT / "docs/overlamning/mejl"
notes = sorted((M / "shopify").glob("*.liquid"))
mails = sorted((M / "utskick").glob("*.liquid"))
ok(len(notes) == 9, f"nine Shopify notifications ({len(notes)})")
ok(len(mails) == 3, f"three mailings ({len(mails)})")
from liquid import Environment
env = Environment()
for f in notes + mails:
    src = f.read_text()
    try:
        env.parse(src)
        parsed = True
    except Exception as e:
        parsed = False
        print("   ", f.name, e)
    ok(parsed, f"{f.name}: parses as Liquid")
    ok("[[" not in src and "demo" not in src.lower(), f"{f.name}: no placeholder and no 'demo'")
    ok("assign site = 'https://" in src, f"{f.name}: the site address is one line at the top")
for f in notes:
    src = f.read_text()
    ok("shop.email_logo_url" in src and "rumiq-logo.png" in src, f"{f.name}: logo from Shopify, else the PNG")
    ok("assign bolag = '" in src and "{% if bolag != blank %}" in src, f"{f.name}: the company line, shown when filled in")
subj_all = json.loads((M / "amnesrader.json").read_text())
ob = (M / "forhandsvisning/orderbekraftelse.html").read_text()
ok("Tack, Anna." in ob and "3\u00a0579 kr" in ob and "Varav moms" in ob, "order confirmation preview: name, total and VAT")
ok("{{" not in ob and "{%" not in ob, "order confirmation preview: all Liquid rendered")
ok("Fri frakt" in ob and "Storgatan 12" in ob, "order confirmation preview: shipping and address")
lb = (M / "forhandsvisning/leveransbekraftelse.html").read_text()
ok("Följ paketet" in lb and "postnord" in lb.lower(), "shipping preview: tracking button")
ok("14 dagars ångerrätt" in ob and "svara på det här mejlet" in ob and "reklamera i tre år" in ob and "kvitto" in ob, "order confirmation: the right to withdraw and to complain is written in the mail itself")
ok(all("samma kort" not in f.read_text() and "ditt kort" not in f.read_text() and "inom en vardag" not in f.read_text() for f in notes), "no mail says the money goes back to a card (it can be Swish or Klarna) or promises an answer in a day")

# 1 b. orders that are not like the example: only a gift card, a customer without a name, code in the texts, no message
sys.path.insert(0, str(ROOT / "tools/mejl"))
import copy
import build_mejl as B
benv, src_of = B.preview_env(), {x["name"]: x["src"] for x in B.N}


def mail(name, **ch):
    d = copy.deepcopy(B.sample())
    d.update(ch)
    return benv.parse(src_of[name]).render(d)


g = mail("orderbekraftelse", requires_shipping=False, shipping_address=None, shipping_method=None, customer=None, billing_address=None)
ok("Presentkortet kommer i ett eget mejl" in g and "spårning" not in g and "Fri frakt" not in g and "Levereras till" not in g and "Tack." in g, "an order with only a gift card: nothing about a parcel, and no comma without a name")
x = mail("orderbekraftelse", customer={"first_name": "<script>alert(1)</script>"})
ok("<script>" not in x and "&lt;script&gt;" in x, "code in a customer's name is shown as text")
pk = mail("presentkort")
ok("En present till dig, Maja." in pk and "Anna har gett dig" in pk and "Grattis till nya hemmet!" in pk and "RQ7K 4M2P 9XTB 6HWD" in pk and "31 december 2027" in pk, "the gift card: to whom, from whom, the words, the code and the day in Swedish")
eg = copy.deepcopy(B.sample()["gift_card"])
eg.update(recipient=None, message=None, expires_on=None)
pe = mail("presentkort", gift_card=eg)
ok("Här är ditt presentkort" in pe and "Den gäller till och med" not in pe and "har gett dig" not in pe, "the gift card to the buyer: no recipient, no day")
ok(benv.parse(next(s["amne"] for s in subj_all if "presentkort" in s["fil"])).render(B.sample()) == "Du har fått ett presentkort på 500 kr", "the gift card's subject line")
ok(B.DAYS == "2–5 arbetsdagar" and B.DAYS in (M / "shopify/leveransbekraftelse.liquid").read_text(), "the delivery days come from config.js")
vk = (M / "forhandsvisning/utskick-valkommen.html").read_text()
ok("VALKOMMEN10" in vk and "Mitt rum" in vk and "Svep" in vk, "welcome mail: code and the three tools")
subj = json.loads((M / "amnesrader.json").read_text())
ok(len(subj) == 12 and all(x.get("amne") for x in subj), "a subject line for every mail")
for img in ("rumiq-logo.png", "rum-hero.jpg", "sovrum.jpg", "kok.jpg"):
    ok((ROOT / "assets/brand/mejl" / img).is_file(), f"mail picture {img} (PNG/JPG, mail programs do not show webp)")


# ---------- 2-3. the site ----------
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"


def new(b, mobile=False, en=False, init=""):
    kw = dict(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900})
    if mobile:
        kw.update(is_mobile=True, has_touch=True, user_agent=UA)
    ctx = b.new_context(**kw)
    sent = []
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())

    def catch(route, req):
        if req.method == "OPTIONS":
            route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST"})
            return
        sent.append((req.url, json.loads(req.post_data or "{}")))
        route.fulfill(status=201 if "/rest/v1/" in req.url else 200, body="{}" if "/rest/" not in req.url else "",
                      headers={"access-control-allow-origin": "*", "content-type": "application/json"})
    ctx.route(re.compile(r"supabase\.co/(rest/v1/waitlist|functions/v1/newsletter)"), catch)
    s = "localStorage.setItem('rumiq-consent', JSON.stringify({ stats: true, at: '2026-12-19' }));" + init
    if en:
        s += "localStorage.setItem('rumiq-lang', JSON.stringify('en'));"
    ctx.add_init_script(s)
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    return ctx, pg, errs, sent


def subscribe(pg, email):
    pg.fill("#newsEmail", email)
    pg.click("#newsForm button[type=submit]")
    pg.wait_for_timeout(900)
    return pg.evaluate("(document.getElementById('newsStatus') || {}).textContent || ''")


TASTE = "localStorage.setItem('rumiq-taste', JSON.stringify({ styles: { skandinavisk: 5, minimalistisk: 2 }, cats: {}, tone: null, likes: 3, n: 5, seen: {} }));"

with sync_playwright() as p:
    b = p.chromium.launch()

    ctx, pg, errs, sent = new(b, init=TASTE)
    pg.goto(BASE + "butik/")
    pg.wait_for_selector("#newsForm", state="attached", timeout=15000)
    note = pg.evaluate("(document.querySelector('#newsForm .news-note') || {}).innerText || ''")
    ok("Avsluta när du vill" in note and "e-post" in note, f"the consent line under the form ({note!r})")
    href = pg.evaluate("(document.querySelector('#newsForm .news-note a') || {}).getAttribute ? document.querySelector('#newsForm .news-note a').getAttribute('href') : ''")
    ok("juridik-integritet" in (href or ""), f"the line links to the privacy policy ({href!r})")
    st = subscribe(pg, "Anna.Lind@Exempel.se")
    wl = [x for x in sent if "/rest/v1/waitlist" in x[0]]
    ok(len(wl) == 1, f"live off: the address goes to the waitlist as before ({[u for u, _ in sent]})")
    if wl:
        body = wl[0][1]
        ok(body.get("email") == "anna.lind@exempel.se" and body.get("list") == "Nyhetsbrev" and body.get("consent") is True,
           f"live off: e-mail in lower case, the list and the yes ({body})")
    ok(st.startswith("Tack"), f"live off: a thank you under the field ({st!r})")
    ok(not any("/functions/v1/newsletter" in u for u, _ in sent), "live off: the newsletter server is not called")
    ok(pg.evaluate("RQ.newsLive()") is False, "RQ.newsLive() is false while newsletter.live is false")
    ok(pg.evaluate("RQ.newsConsent(true, 'a@b.se')") == "preview", "the account switch keeps the yes on the account only")

    sent.clear()
    pg.evaluate("window.RQ_CONFIG.newsletter.live = true")
    pg.evaluate("document.getElementById('newsStatus') && (document.getElementById('newsStatus').textContent = '')")
    st = subscribe(pg, "per@exempel.se")
    nl = [x for x in sent if "/functions/v1/newsletter" in x[0]]
    ok(len(nl) == 1 and not any("/rest/v1/waitlist" in u for u, _ in sent), f"live on: one call to the newsletter server ({[u for u, _ in sent]})")
    if nl:
        body = nl[0][1]
        ok(body.get("action") == "subscribe" and body.get("list") == "Nyhetsbrev" and body.get("lang") == "sv",
           f"live on: subscribe, the list and the language ({body})")
        ok(body.get("style") == "skandinavisk", f"live on: the Svep style goes along as a tag ({body.get('style')!r})")
    ok(st.startswith("Tack"), f"live on: a thank you under the field ({st!r})")
    ok(pg.evaluate("RQ.newsConsent(false, 'a@b.se')") == "error", "live on: saying no needs a signed-in customer")
    ok(errs == [], f"no page errors {errs}")
    ctx.close()

    ctx, pg, errs, sent = new(b, mobile=True)
    pg.goto(BASE + "butik/")
    pg.wait_for_selector("#newsForm", state="attached", timeout=15000)
    wide = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    ok(wide <= 0, f"phone: nothing wider than the screen ({wide}px)")
    ok(errs == [], f"phone: no page errors {errs}")
    ctx.close()

    ctx, pg, errs, sent = new(b, en=True)
    pg.goto(BASE + "butik/")
    pg.wait_for_selector("#newsForm", state="attached", timeout=15000)
    pg.wait_for_timeout(600)
    note = pg.evaluate("(document.querySelector('#newsForm .news-note') || {}).innerText || ''")
    ok("Unsubscribe any time" in note and "How we handle your email" in note, f"en: the consent line in English ({note!r})")
    ctx.close()

    ctx, pg, errs, sent = new(b)
    pg.goto(BASE + "skapa-konto/")
    pg.wait_for_timeout(2500)
    if pg.query_selector("[data-auth-email]") and not pg.is_visible("#pwForm, #codeForm"):
        pg.click("[data-auth-email]")
        pg.wait_for_timeout(400)
    box = pg.query_selector("#pwForm input[name=news], #codeForm input[name=news]")
    ok(box is not None, "create account: a newsletter box")
    if box:
        ok(not box.is_checked(), "create account: the box is empty from the start")
        lbl = pg.evaluate("(document.querySelector('#pwForm input[name=news], #codeForm input[name=news]').closest('label') || {}).innerText || ''")
        ok("avregistrera" in lbl, f"create account: the box says you can unsubscribe ({lbl!r})")
    ok(errs == [], f"create account: no page errors {errs}")
    ctx.close()

    b.close()

print(f"{n - len(fails)} of {n} checks passed")
sys.exit(1 if fails else 0)
