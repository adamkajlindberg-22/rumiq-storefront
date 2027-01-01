#!/usr/bin/env python3
"""After the purchase and the empty states (26 dec).
1 the order shows its things in pictures; from it you see them in your room, buy them again (same colour and number) or withdraw;
2 a part of an order can be withdrawn and the rest later; orders kept in the older form still read right;
3 the thank-you page gives a next step and things that go with the order;
4 the profile: first and last name, one empty state in Sparat, the saved things on the overview;
5 a new moodboard can start with what you saved; no hits and an empty shared list lead on;
6 your own photo: a thing for a table is added with one tap;
7 all of it in English.
Run after `python3 tools/build.py`:  python3 test/helhet.py"""
import http.server, re, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: Handler(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));%s}catch(e){}"


ORDER = """()=>{RQ.shop.addToCart('lysa-keramiklampa::0',1);RQ.shop.addToCart('lin-kuddfodral::1',2);RQ.shop.addToCart('vaffelhandduk-bomull::0',3);
  RQ.shop.placeTestOrder({contact:{email:'anna@example.se'},address:{first:'Anna',last:'Berg',street:'Storgatan 1',zip:'111 22',city:'Stockholm'},shippingId:'ombud',gift:{note:'Grattis!'}})}"""


def page(b, w, h, m, extra=""):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=m, has_touch=m, locale="sv-SE")
    c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
    c.add_init_script(INIT % extra)
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)[:160]))
    return c, p


def go(p, path):
    p.goto(BASE + path)
    p.wait_for_function("document.querySelector('#view').children.length > 0 && !!window.RQ")
    p.wait_for_timeout(700)


def find(p):
    # a fault is told under the field it is about, in the same way in every form (1 jan 2027)
    p.fill("#wdForm [name=num]", ""); p.fill("#wdForm [name=email]", ""); p.locator("#wdForm button").click(); p.wait_for_timeout(200)
    ok(p.evaluate("[...document.querySelectorAll('#wdForm .ferr:not([hidden])')].map(e => e.previousElementSibling.name)") == ["num", "email"] and p.evaluate("document.activeElement.name") == "num", "ångra: both empty fields say what is missing, and the first has the focus")
    p.fill("#wdForm [name=num]", "TEST-1001")
    ok(p.evaluate("document.querySelectorAll('#wdForm .ferr:not([hidden])').length") == 1, "ångra: the message goes as soon as you write")
    p.fill("#wdForm [name=email]", "anna@example.se")
    p.locator("#wdForm button").click()
    p.wait_for_timeout(300)


def tab(p, k):
    p.evaluate("(k) => document.querySelector(`[data-mh-tab=\"${k}\"]`).click()", k)
    p.wait_for_timeout(300)


with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name, w, h, m in (("phone", 390, 844, True), ("small", 320, 640, True), ("computer", 1440, 900, False)):
        c, p = page(b, w, h, m)
        go(p, "butik/")
        p.evaluate(ORDER)
        p.evaluate("location.hash='#order-TEST-1001'")
        p.wait_for_selector(".receipt")
        p.wait_for_timeout(500)
        ok(p.evaluate("document.querySelectorAll('.receipt .rc-lines img').length") == 3, f"{name} the receipt shows the three things in pictures")
        ok(p.locator(".od-go").count() == 2, f"{name} two next steps while you wait")
        ok("skapa-konto" in p.locator("a.od-go").get_attribute("href"), f"{name} a guest can keep the order in a profile")
        more = p.evaluate("[...document.querySelectorAll('.od-more .grid > *')].length")
        ok(more == 4, f"{name} four things that go with the order: {more}")
        ok(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{name} the thank-you page fits the screen")
        # a part, then the rest
        go(p, "angra/")
        find(p)
        ok(p.locator("#wd2 [name=l]").count() == 3 and p.locator("#wd2 img").count() == 3, f"{name} all three can be withdrawn, with pictures")
        ok(p.evaluate("Math.min(...[...document.querySelectorAll('.wd-it')].map((e) => e.offsetHeight))") >= 44, f"{name} each row is easy to tap")
        p.locator("#wd2 [name=l]").nth(0).uncheck()
        p.locator("#wd2 [name=l]").nth(2).uncheck()
        p.locator("#wd2 button").click()
        p.wait_for_timeout(300)
        ok("De valda varorna" in p.locator("#wdStep2").inner_text(), f"{name} the receipt says it was a part")
        o = p.evaluate("RQ.shop.orders()[0]")
        ok(o["withdrawn"] is False and o["withdrawnLines"] == ["lin-kuddfodral::Salvia"], f"{name} only the cushion is withdrawn: {o['withdrawnLines']}")
        # the profile
        p.evaluate("RQ.shop.signIn('anna@example.se','Anna Berg Lund','email')")
        go(p, "mitt-hem/")
        tab(p, "sparat")
        ok(p.locator(".mh-first").count() == 1 and p.locator("[data-mh-panel=sparat] .mh-none").count() == 0, f"{name} Sparat has one empty state, not five")
        tab(p, "order")
        ok("DELVIS" in p.locator(".order .st").inner_text(), f"{name} the order says it is partly withdrawn")
        ok(p.locator(".order .gone").count() == 1, f"{name} the withdrawn thing is marked")
        gap = p.evaluate("document.querySelector('.order .rc-lines').getBoundingClientRect().top - document.querySelector('.order header').getBoundingClientRect().bottom")
        hh = p.evaluate("document.querySelector('.order header').offsetHeight")
        ok(gap < 20 and hh < 70, f"{name} no hole under the order number ({gap:.0f}, {hh})")
        p.locator("[data-order-again]").click()
        p.wait_for_timeout(300)
        cart = p.evaluate("RQ.shop._cart.map((x) => [x.v, x.q])")
        ok(cart == [["lysa-keramiklampa::0", 1], ["lin-kuddfodral::1", 2], ["vaffelhandduk-bomull::0", 3]], f"{name} the same things, colours and numbers again: {cart}")
        tab(p, "konto")
        ok(p.evaluate("[...document.querySelectorAll('#profForm [name=first],#profForm [name=last]')].map((e) => e.value)") == ["Anna", "Berg Lund"], f"{name} first and last name in their own fields")
        p.fill("#profForm [name=last]", "Ek")
        p.locator("#profForm button[type=submit]").click()
        ok(p.evaluate("RQ.shop.customer().name") == "Anna Ek", f"{name} the name is saved whole")
        # the overview and the moodboard
        p.evaluate("['lysa-keramiklampa','plad-ullblandning-havre','sand-keramikvas'].forEach((h) => RQ.shop.toggleWish(h))")
        go(p, "mitt-hem/")
        tab(p, "oversikt")
        tiles = p.evaluate("[...document.querySelectorAll('.mh-next .hem-card-col img')].map((e) => [e.offsetWidth, e.offsetHeight])")
        ok(len(tiles) == 3 and all(abs(x - y) <= 1 and x <= 90 for x, y in tiles), f"{name} what you saved lies in small tiles on the picture: {tiles}")
        tab(p, "sparat")
        p.locator("[data-board-new]").first.click()
        p.wait_for_timeout(500)
        p.locator("[data-mb-do=saved]").click()
        p.wait_for_timeout(400)
        ok(p.locator(".mb-it").count() == 3 and p.locator(".mb-empty").count() == 0, f"{name} the board starts with what you saved")
        p.keyboard.press("Escape")
        # the room
        go(p, "mitt-hem/")
        tab(p, "order")
        p.locator("[data-order-room]").click()
        p.wait_for_function("RQ.currentRoute() === 'mitt-rum' && RQ.room.scene().length > 0", timeout=15000)
        ok("lin-kuddfodral.1" in p.evaluate("RQ.room.scene().map((i) => i.h + '.' + (i.v || 0))"), f"{name} the order opens in the room, in the colour you bought")
        # the rest of the order
        go(p, "angra/")
        find(p)
        ok(p.locator("#wd2 [name=l]").count() == 2, f"{name} the rest can still be withdrawn")
        p.locator("#wd2 button").click()
        p.wait_for_timeout(300)
        ok(p.evaluate("RQ.shop.orders()[0].withdrawn") is True and "Ditt köp är ångrat" in p.locator("#wdStep2").inner_text(), f"{name} now the whole order is withdrawn")
        go(p, "angra/")
        find(p)
        ok("redan" in p.locator("#wdStatus").inner_text(), f"{name} nothing is left to withdraw, and it says so")
        # empty places that lead on
        go(p, "delad/")
        ok(p.locator(".nf-pop .grid > *").count() == 4, f"{name} an empty shared list shows our favourites")
        go(p, "butik/")
        p.keyboard.press("/")
        p.wait_for_timeout(300)
        p.keyboard.type("qwzx")
        p.wait_for_selector("#search .empty")
        off = p.evaluate("(() => { const e = document.querySelector('#search .empty'), r = e.getBoundingClientRect(), k = [...e.querySelectorAll('.btn')].map((x) => x.getBoundingClientRect()); return Math.abs((Math.min(...k.map((x) => x.left)) + Math.max(...k.map((x) => x.right))) / 2 - (r.left + r.right) / 2) })()")
        ok(off < 3, f"{name} no hits: the buttons stand in the middle ({off:.0f})")
        ok(not p.errs, f"{name} no script errors: {p.errs[:2]}")
        c.close()

    # an order kept by the version before this one: withdrawnLines held handles, and withdrawn was true for a part too
    c, p = page(b, 390, 844, True)
    go(p, "butik/")
    p.evaluate(ORDER)
    p.evaluate("()=>{const l=JSON.parse(localStorage.getItem('rumiq-orders'));l[0].withdrawn=true;l[0].withdrawnAt=new Date().toISOString();l[0].withdrawnLines=['lysa-keramiklampa'];localStorage.setItem('rumiq-orders',JSON.stringify(l))}")
    go(p, "angra/")
    find(p)
    ok(p.locator("#wd2 [name=l]").count() == 2, "older order: the two that were not withdrawn are left")
    p.evaluate("()=>{const l=JSON.parse(localStorage.getItem('rumiq-orders'));l[0].withdrawnLines=null;localStorage.setItem('rumiq-orders',JSON.stringify(l))}")
    go(p, "angra/")
    find(p)
    ok(p.locator("#wd2").count() == 0 and "redan" in p.locator("#wdStatus").inner_text(), "older order: all of it withdrawn stays so")
    c.close()

    # your own photo that cannot be read (the reader does not load): a thing for a table is added with one tap, and you point at the table
    c, p = page(b, 390, 844, True)
    c.route("**/assets/syn/**", lambda r: r.abort())
    go(p, "mitt-rum/")
    p.evaluate("new Promise((ok) => { const i = new Image(); i.onload = () => RQ.room.saveImage(i, { name: 'Mitt rum', type: 'vardagsrum' }).then(ok); i.src = 'assets/img/film/r1-1920.webp' })")
    p.evaluate("RQ.room.openWith({ own: true, items: ['lysa-keramiklampa', 'strand-jutematta', 'affisch-linje-ekram', 'plad-ullblandning-havre', 'flatad-forvaringskorg'] })")
    p.wait_for_selector("#plTable")
    ok("bordsyta" not in p.locator("#plOut").inner_text() and p.locator(".pl-out-r").count() == 2, "own photo: the lamp and what waits each have a row, and nothing is refused")
    p.locator("#plTable").click()
    p.wait_for_timeout(700)
    ok(p.evaluate("RQ.room.inScene('lysa-keramiklampa') && !!document.querySelector('[data-pin=lysa-keramiklampa].on')"), "own photo: the lamp is in and chosen")
    ok("bordet" in p.locator("#plHint").inner_text(), "own photo: the hint asks you to tap the table")
    at = p.evaluate("(() => { const r = document.querySelector('#plStage').getBoundingClientRect(); return [r.left + r.width * 0.8, r.top + r.height * 0.6] })()")
    was = p.evaluate("(() => { const i = RQ.room.scene().find((x) => x.h === 'lysa-keramiklampa'); return [i.x, i.y] })()")
    p.touchscreen.tap(*at)
    p.wait_for_timeout(400)
    now = p.evaluate("(() => { const i = RQ.room.scene().find((x) => x.h === 'lysa-keramiklampa'); return [i.x, i.y] })()")
    ok(was != now, f"own photo: a tap puts the lamp there {was} {now}")
    ok(not p.errs, f"own photo: no script errors: {p.errs[:2]}")
    c.close()

    # English
    c, p = page(b, 1280, 900, False, "localStorage.setItem('rumiq-lang',JSON.stringify('en'));")
    go(p, "butik/")
    p.evaluate(ORDER)
    left = []
    read = "(s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/Grattis!|Storgatan 1/g, '')).filter((t) => /[åäö]/i.test(t))"
    p.evaluate("location.hash='#order-TEST-1001'")
    p.wait_for_selector(".receipt")
    p.wait_for_timeout(900)
    left += p.evaluate(read, ".receipt, .od-next, .od-more h2")
    go(p, "angra/")
    find(p)
    p.locator("#wd2 [name=l]").first.uncheck()
    p.locator("#wd2 button").click()
    p.wait_for_timeout(500)
    left += p.evaluate(read, "#wdStep2")
    p.evaluate("RQ.shop.signIn('anna@example.se','Anna Berg','email')")
    go(p, "mitt-hem/")
    tab(p, "sparat")
    left += p.evaluate(read, ".mh-first")
    tab(p, "order")
    left += p.evaluate(read, ".order")
    ok(not left, f"en: no Swedish left: {left[:2]}")
    ok("PARTLY" in p.locator(".order .st").inner_text(), "en: the state of the order is translated")
    c.close()
    b.close()

print(f"helhet: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
