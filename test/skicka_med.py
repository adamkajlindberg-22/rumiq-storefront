"""What a link hands over to the next page arrives there (28 dec). On phones, and with reduced motion, the next page is drawn inside
the same click, so what a later listener noted came too late: the wall opened without the print, "Spåra min beställning" without
the number. Every case below presses the real link, on a phone, on a computer and on a computer with reduced motion:
1 a print's page opens Tavelväggen with that print on the wall, also when the tool has been open before;
2 "Spåra min beställning" and "Ångra köpet här" open with the number of the order they stand on, not with the latest one;
3 "Beställningen finns i Min profil" opens the tab Beställningar;
4 an answer link to a room opens that room in Min profil;
5 a wish for Skapa fritt stands in the box there;
6 what was handed over is used once: the next visit is a clean one.
Run after `python3 tools/build.py`:  python3 test/skicka_med.py [telefon|dator|lugn]"""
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
INIT = """try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));
if(!localStorage.getItem('rumiq-customer'))localStorage.setItem('rumiq-customer',JSON.stringify({email:'anna@example.se',name:'Anna Ek'}))}catch(e){}"""
ORDERS = """()=>['lysa-keramiklampa::0','lin-kuddfodral::1'].map(k=>{RQ.shop.addToCart(k,1);
  RQ.shop.placeTestOrder({contact:{email:'anna@example.se'},address:{first:'Anna',last:'Ek',street:'Storgatan 1',zip:'111 22',city:'Stockholm'},shippingId:'ombud'});return RQ.shop.orders()[0].number})"""
WALL = "[...document.querySelectorAll('[data-tv-f]')].map(x=>x.getAttribute('aria-label')).join(' | ')"


def run(b, name, w, h, m, calm):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=m, has_touch=m, locale="sv-SE", reduced_motion="reduce" if calm else "no-preference")
    c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
    c.add_init_script(INIT)
    p = c.new_page()
    errs = []
    p.on("pageerror", lambda e: errs.append(str(e)[:160]))
    p.goto(BASE + "butik/")
    p.wait_for_function("document.querySelector('#view').children.length > 0 && !!window.RQ")
    p.wait_for_timeout(700)

    def go(route, sel):
        p.evaluate("(r) => { location.hash = '#' + r; }", route)
        p.wait_for_selector(sel, timeout=12000)
        p.wait_for_timeout(500)

    def press(sel):
        el = p.locator(sel).first
        el.scroll_into_view_if_needed()
        el.tap() if m else el.click()

    def link(html):
        p.evaluate("""(h) => { const d = document.createElement('p'); d.id = 'prov'; d.style.cssText = 'position:relative;z-index:5;background:#fff;padding:12px'; d.innerHTML = h; document.querySelector('#view').prepend(d); }""", html)

    # 1 the print goes up on the wall, twice in a row
    for nr, (handle, word) in enumerate((("affisch-horisont-ekram", "Horisont"), ("affisch-linje-ekram", "Linje"), ("affisch-horisont-ekram", "Horisont")), 1):
        p.evaluate("['rumiq-tavla','rumiq-tavla-bild'].forEach((k) => localStorage.removeItem(k))")
        go("produkt-" + handle, ".hf-ask")
        press(".hf-ask")
        p.wait_for_selector("[data-tv-f]", timeout=12000)
        p.wait_for_timeout(700)
        ok(word in p.evaluate(WALL), f"{name} time {nr}: the print {word} hangs on the wall")
    ok(not p.evaluate("sessionStorage.getItem('rumiq-tavla-ta')"), f"{name} the print was taken once: nothing is left over")

    # 2 the order the link stands on
    first, last = p.evaluate(ORDERS)
    ok(first != last, f"{name} two orders: {first}, {last}")
    go("mitt-hem", "[data-mh-tab=order]")
    for sel, form in ((f'a[data-track="{first}"]', "#trForm"), (f'a[data-wd="{first}"]', "#wdForm")):
        p.evaluate("sessionStorage.removeItem('rumiq-prefill')")
        go("mitt-hem", "[data-mh-tab=order]")
        press("[data-mh-tab=order]")
        p.wait_for_timeout(300)
        press(sel)
        p.wait_for_selector(form, timeout=9000)
        p.wait_for_timeout(500)
        got = p.evaluate("(f) => [document.querySelector(f).num.value, document.querySelector(f).email.value]", form)
        ok(got == [first, "anna@example.se"], f"{name} {form} opens with the order you pressed: {got}")

    # 3 the thank-you page leads to the tab with the orders
    go("order-" + last, "a[data-hem-jump]")
    press("a[data-hem-jump]")
    p.wait_for_selector("[data-mh-tab=order]", timeout=9000)
    p.wait_for_timeout(700)
    tab = p.evaluate("(document.querySelector('[data-mh-tab][aria-selected=true]') || {dataset: {}}).dataset.mhTab")
    ok(tab == "order", f"{name} Min profil opens at Beställningar: {tab}")

    # 4 a link to one room (Svep tillsammans and an answer link carry it)
    ids = p.evaluate("['Hallen','Sovrummet'].map((l, i) => RQ.hem.create({label: l, type: i ? 'sovrum' : 'hall'}).id)")
    go("butik", ".card")
    link('<a href="#mitt-hem" data-hem-open="%s">Öppna rummet</a>' % ids[0])
    press("#prov a")
    p.wait_for_selector("[data-mh-tab]", timeout=9000)
    p.wait_for_timeout(900)
    ok(p.evaluate("[...document.querySelectorAll('.open')].some((x) => /Hallen/.test(x.innerText || '') || [...x.querySelectorAll('input')].some((i) => i.value === 'Hallen'))"), f"{name} the room Hallen is open")
    p.keyboard.press("Escape")
    p.wait_for_timeout(500)
    ok(not p.evaluate("sessionStorage.getItem('rumiq-hem-open') || sessionStorage.getItem('rumiq-hem-jump')"), f"{name} the profile keeps nothing for the next visit")

    # 5 a wish for Skapa fritt
    want = "Måla väggen i en ny färg"
    go("butik", ".card")
    link('<a href="#skapa" data-sk-todo="%s">Skapa fritt</a>' % want)
    press("#prov a")
    p.wait_for_selector("main textarea", timeout=9000)
    p.wait_for_timeout(500)
    ok(p.evaluate("[...document.querySelectorAll('main textarea')].map((t) => t.value)") .count(want) == 1, f"{name} the wish stands in the box: {want}")
    ok(not errs, f"{name} no errors: {errs[:2]}")
    c.close()


ALL = {"telefon": (390, 844, True, False), "dator": (1366, 820, False, False), "lugn": (1366, 820, False, True)}
want = [a for a in sys.argv[1:] if a in ALL] or list(ALL)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for k in want:
        run(b, k, *ALL[k])
    b.close()
print(f"skicka_med: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
