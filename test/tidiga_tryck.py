"""Hard conditions (29 dec): a slow line, a form left half filled, a full browser and a turned phone.
tryck   the page is seen seconds before its code has come: what is pressed, picked or written meanwhile is done when it is ready
        (the script in tools/shell.html and `early` in app.js). Once each, also after a double tap; links go on as usual; no address
        with an e-mail in it; the pressed button answers at once and the thin line goes away; the page that never gets its code says so.
las     the customer reads on while the code is on its way: the page stays where it is (it used to jump to the top), the header has its
        background from the first moment and the picture wall has its phone shape, so nothing moves.
former  the checkout, the contact form and the box in Skapa fritt are as they were left (this tab only, never the ticked terms),
        and empty after an order, a sent text or a sign-out.
fullt   the browser's memory is full: the room, the hearts and your own photo work until the page is closed, and it is said.
vrid    the room picture shows the same part of the room after the phone has been turned and turned back.
Run after `python3 tools/build.py`:  python3 test/tidiga_tryck.py [tryck|las|former|fullt|vrid]"""
import http.server, re, socketserver, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0
WAIT = {"site.min.js": 0, "site-tools.min.js": 0}


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        for k, s in WAIT.items():
            if s and k in self.path:
                time.sleep(s)
        super().do_GET()


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: Handler(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
B = f"http://127.0.0.1:{srv.server_address[1]}/"
PHOTO = str(ROOT / "assets/img/rum/sovrum-1600.webp")
BASE = """try { localStorage.setItem('rumiq-consent', JSON.stringify({need: true})); sessionStorage.setItem('rumiq-splash-at', String(Date.now())); } catch (e) {}"""
READY = "window.RQ && window.RQ_EARLY && !RQ_EARLY.on"
DONE = "!document.documentElement.classList.contains('loading-tools') && !document.querySelector('.early')"


def page(b, w=390, h=844, mob=True, extra="", lang="sv"):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob, service_workers="block", locale="sv-SE")
    c.add_init_script(BASE + extra + (";try{localStorage.setItem('rumiq-lang','\"en\"')}catch(e){}" if lang == "en" else ""))
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    g = c.new_page()
    g.errs = []
    g.on("pageerror", lambda e: g.errs.append(str(e)[:160]))
    return c, g


def early(g, path, sel):
    """the page is painted, its code has not come"""
    g.goto(B + path, wait_until="commit")
    g.wait_for_selector(sel, state="attached")
    g.wait_for_function("performance.getEntriesByName('first-contentful-paint').length > 0")
    g.wait_for_timeout(200)


def tap(g, sel, times=1):
    xy = g.evaluate("""s => { const r = [...document.querySelectorAll(s)].find((x) => x.offsetParent || getComputedStyle(x).position === 'fixed'); r.scrollIntoView({block: 'center', behavior: 'instant'});
      const q = r.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }""", sel)
    for _ in range(times):
        g.touchscreen.tap(*xy)
        g.wait_for_timeout(90)
    g.wait_for_timeout(120)


def ready(g, ms=700):
    g.wait_for_function(READY, timeout=20000)
    g.wait_for_timeout(ms)


def tryck(b):
    WAIT.update({"site.min.js": 1.6, "site-tools.min.js": 0.3})
    c, g = page(b)
    early(g, "produkt-lysa-keramiklampa/", "#add")
    tap(g, "#add", 2)
    ok(g.evaluate("document.querySelector('#add').classList.contains('early') && document.documentElement.classList.contains('loading-tools')"), "[tryck] the button answers at once and the line at the top shows")
    ready(g, 900)
    ok(g.evaluate("RQ.shop.cartCount()") == 1, f"[tryck] two early taps on Lägg i varukorgen put one in the cart: {g.evaluate('RQ.shop.cartCount()')}")
    ok(g.evaluate(DONE), "[tryck] the line and the waiting look are gone")
    ok(not g.errs, f"[tryck] no errors: {g.errs}")
    c.close()

    c, g = page(b)
    early(g, "butik/", "main [data-wish]")
    h = g.evaluate("[...document.querySelectorAll('main [data-wish]')].find((x) => x.offsetParent).dataset.wish")
    tap(g, f'main [data-wish="{h}"]')
    tap(g, "header button[aria-label*='Sök'], header [data-open='search'], header .iconbtn")
    ready(g)
    ok(g.evaluate("h => RQ.shop.isWished(h)", h) and g.evaluate("RQ.shop.wishlist().length") == 1, "[tryck] an early heart is saved, and only that one")
    ok(g.evaluate("!!document.querySelector('.open, dialog[open], [aria-expanded=true]')"), "[tryck] the header's button (search) opens when the code has come")
    c.close()

    for path, sel, after, name in (
        ("mala-vaggen/", "main [data-ma-room=sovrum]", "document.querySelector('main [data-ma-room=sovrum]').getAttribute('aria-pressed') === 'true'", "Måla väggen: Sovrum is chosen"),
        ("tavelvaggen/", "main [data-tv-f='2']", "document.querySelectorAll('dialog[open], .sheet.open, .tv-pick, [data-tv-pick]').length > 0 || document.querySelector(\"main [data-tv-f='2']\").matches('[aria-pressed=true], .on, :focus')", "Tavelväggen: the frame is chosen"),
        ("hitta-ratt/", "main button[data-v=kok]", "document.querySelector('main button[data-v=kok]').getAttribute('aria-pressed') === 'true'", "Hitta rätt: Kök is chosen"),
    ):
        c, g = page(b)
        early(g, path, sel)
        tap(g, sel)
        ready(g, 900)
        ok(g.evaluate(after), f"[tryck] {name}")
        ok(g.evaluate(DONE) and not g.errs, f"[tryck] {path} the line is gone, no errors: {g.errs}")
        c.close()

    for live in (True, False): # Google's window: only while the browser still lets it through, never a press that would be stopped
        c, g = page(b, extra=f"; Object.defineProperty(navigator, 'userActivation', {{ value: {{ isActive: {str(live).lower()} }} }});")
        early(g, "logga-in/", "main [data-sso]")
        g.evaluate("window.SSO = 0; addEventListener('click', (e) => { if (window.RQ && !RQ_EARLY.on && e.target.closest('[data-sso]')) SSO++; }, true)")
        tap(g, "main [data-sso]")
        ready(g)
        ok(g.evaluate("SSO") == (1 if live else 0) and g.evaluate(DONE), f"[tryck] Fortsätt med Google is {'done' if live else 'left for a new press'}: {g.evaluate('SSO')}")
        c.close()

    c, g = page(b)
    early(g, "mala-vaggen/", "#maFile")
    g.set_input_files("#maFile", PHOTO)
    g.wait_for_timeout(150)
    ok(not g.evaluate("window.RQ && RQ.currentRoute && RQ.currentRoute() || ''"), "[tryck] the photo was chosen before the code had come")
    ready(g, 0)
    g.wait_for_function("document.querySelector('main [data-ma-room][aria-pressed=true]') === null || /blob:|data:/.test(document.querySelector('main').innerHTML)", timeout=15000)
    ok(g.evaluate(DONE), "[tryck] an early photo in Måla väggen is taken in")
    c.close()

    c, g = page(b)
    early(g, "kontakt/", "#contactForm")
    g.fill("#contactForm [name=name]", "Anna Ek")
    g.fill("#contactForm [name=email]", "anna@example.se")
    g.focus("#contactForm [name=msg]")
    g.keyboard.type("Hej, var är")
    ready(g)
    g.keyboard.type(" paketet?")
    ok(g.evaluate("[...new FormData(document.querySelector('#contactForm')).values()].join('|')").endswith("|Hej, var är paketet?") and g.evaluate("document.querySelector('#contactForm [name=email]').value") == "anna@example.se", f"[tryck] what was written is there and the writing goes on: {g.evaluate('[...new FormData(document.querySelector(`#contactForm`)).values()].join(`|`)')}")
    c.close()

    c, g = page(b)
    early(g, "kontakt/", "#contactForm")
    for k, v in (("name", "Anna Ek"), ("email", "anna@example.se"), ("msg", "Hej, var är paketet?")):
        g.fill(f"#contactForm [name={k}]", v)
    tap(g, "#contactForm [type=submit]")
    ok("@" not in g.url and "?" not in g.url, "[tryck] a form sent early never puts what is written in the address")
    ready(g)
    g.wait_for_function("document.querySelector('#contactOut').textContent.length > 10", timeout=8000)
    ok("anna" not in g.url and "Ett steg kvar" in g.evaluate("document.querySelector('#contactOut').textContent"), f"[tryck] and the form answers when the code has come: {g.evaluate('document.querySelector(`#contactOut`).textContent')[:120]}")
    c.close()

    c, g = page(b)
    early(g, "butik/", "main a[href*='produkt-']")
    tap(g, "main a[href*='produkt-']")
    g.wait_for_url(re.compile("produkt-"), timeout=12000)
    ok(True, "[tryck] a link is followed at once")
    c.close()

    c, g = page(b, 1366, 820, False)
    early(g, "produkt-lysa-keramiklampa/", "#add")
    g.focus("#add")
    g.keyboard.press("Enter")
    ready(g, 900)
    ok(g.evaluate("RQ.shop.cartCount()") == 1, "[tryck] the keyboard too")
    c.close()

    WAIT.update({"site.min.js": 0, "site-tools.min.js": 0})
    for lang, word in (("sv", "Ladda om"), ("en", "Reload")):
        c, g = page(b, lang=lang)
        g.route(re.compile(r"site\.min\.js"), lambda r: r.abort())
        g.goto(B + "butik/", wait_until="load")
        g.wait_for_timeout(500)
        ok(g.evaluate("document.querySelector('#toast.show button')?.textContent") == word, f"[tryck] {lang}: the page whose code never came says so and can be loaded again: {g.evaluate('(document.querySelector(`#toast`) || {}).textContent')}")
        c.close()
    # an ordinary visit: nothing waits, nothing is left behind
    c, g = page(b)
    g.goto(B + "tavelvaggen/")
    ready(g)
    ok(g.evaluate("RQ_EARLY.on === false && !RQ_EARLY.taps.length") and g.evaluate(DONE), "[tryck] an ordinary visit is an ordinary visit")
    ok(g.evaluate("!!document.querySelector('link[rel=preload][as=script][href*=\"site-tools.min.js?v=\"]') && document.querySelector('link[rel=preload][as=script]').getAttribute('href') === RQ_TOOLS_SRC"), "[tryck] a tool's page fetches the tools' code from the start, the same file")
    c.close()


def las(b):
    WAIT.update({"site.min.js": 1.0, "site-tools.min.js": 0.2})
    spot = "(() => { const e = [...document.querySelectorAll('main h2, main h3, main p, main button')].find((x) => x.offsetParent && x.getBoundingClientRect().top > 120 && x.textContent.trim().length > 3); return [e.textContent.trim().slice(0, 24), Math.round(e.getBoundingClientRect().top), Math.round(scrollY)]; })()"
    for path, mob in (("produkt-lysa-keramiklampa/", True), ("butik/", True), ("tavelvaggen/", True), ("faq/", True), ("kontakt/", True), ("produkt-lysa-keramiklampa/", False), ("tavelvaggen/", False)):
        c, g = page(b, 390 if mob else 1366, 844 if mob else 700, mob)
        early(g, path, "main h1")
        ok("solid" in g.evaluate("document.querySelector('#nav').className"), f"[las] {path} the header has its background before the code")
        g.evaluate("scrollTo({ top: 420, behavior: 'instant' })")
        g.wait_for_timeout(150)
        a = g.evaluate(spot)
        ready(g, 900)
        z = g.evaluate(spot)
        ok(a[2] == 420 and z[2] == 420 and a[0] == z[0] and abs(a[1] - z[1]) < 4, f"[las] {path} {'phone' if mob else 'computer'}: the page stays where it was read: {a} -> {z}")
        c.close()
    c, g = page(b)
    early(g, "", "main h1")
    ok(g.evaluate("document.body.classList.contains('on-home') && !document.querySelector('#nav').classList.contains('solid')"), "[las] the start page's header lies over the film from the start")
    g.evaluate("scrollTo({ top: 900, behavior: 'instant' })")
    g.wait_for_timeout(200)
    ok(g.evaluate("document.querySelector('#nav').classList.contains('solid') || !RQ_EARLY.on"), "[las] and has its background further down")
    ready(g, 900)
    ok(g.evaluate("scrollY") == 900, f"[las] the start page stays too: {g.evaluate('scrollY')}")
    # a new page still opens at its top, a reload where you were
    g.evaluate("location.hash = '#faq'")
    g.wait_for_timeout(900)
    ok(g.evaluate("scrollY") == 0, "[las] the next page opens at its top")
    g.evaluate("scrollTo({ top: 500, behavior: 'instant' })")
    g.wait_for_timeout(200)
    g.reload(wait_until="commit")
    g.wait_for_selector("main h1", state="attached")
    ready(g, 1200)
    ok(abs(g.evaluate("scrollY") - 500) < 4, f"[las] a reload lands where you were: {g.evaluate('scrollY')}")
    ok(not g.errs, f"[las] no errors: {g.errs}")
    c.close()
    WAIT.update({"site.min.js": 0, "site-tools.min.js": 0})


VALS = "[...document.querySelectorAll('#co input:not([type=radio]):not([type=checkbox]), #co textarea')].map((x) => x.name + '=' + x.value).filter((x) => !x.endsWith('=')).join('|')"


def former(b):
    for mob in (True, False):
        k = "telefon" if mob else "dator"
        c, g = page(b, 390 if mob else 1366, 844 if mob else 820, mob)
        go = lambda r, s: (g.evaluate("r => { location.hash = '#' + r }", r), g.wait_for_selector(s, state="attached", timeout=12000), g.wait_for_timeout(500))
        g.goto(B + "produkt-lysa-keramiklampa/")
        ready(g)
        g.evaluate("document.querySelector('#add').click()")
        g.wait_for_timeout(400)
        go("kassa", "#co")
        want = {"email": "anna@example.se", "phone": "0701234567", "first": "Anna", "last": "Ek", "street": "Storgatan 1", "zip": "111 22", "city": "Stockholm"}
        for f, v in want.items():
            g.fill(f"#co [name={f}]", v)
        g.evaluate("(() => { const r = [...document.querySelectorAll('#co [name=ship]')].pop(); r.click(); document.querySelector('#co [name=terms]').checked || document.querySelector('#co [name=terms]').click(); })()")
        g.wait_for_timeout(200)
        ship, tot = g.evaluate("[document.querySelector('#co [name=ship]:checked').value, document.querySelector('main').innerText.match(/Totalt[^0-9]*([0-9  ]+)/)?.[1]]")
        go("juridik-villkor", "main h1")
        g.go_back()
        g.wait_for_selector("#co")
        g.wait_for_timeout(600)
        got = g.evaluate(VALS)
        ok(all(f"{f}={v}" in got for f, v in want.items()), f"[former] {k}: the checkout is as it was left: {got}")
        ok(g.evaluate("[document.querySelector('#co [name=ship]:checked').value, document.querySelector('main').innerText.match(/Totalt[^0-9]*([0-9  ]+)/)?.[1]]") == [ship, tot], f"[former] {k}: the same delivery and the same total")
        ok(not g.evaluate("document.querySelector('#co [name=terms]').checked"), f"[former] {k}: the terms are ticked anew")
        ok("anna@" not in g.evaluate("JSON.stringify(Object.entries(localStorage).filter(([k]) => !/customer/.test(k)))"), f"[former] {k}: only kept in this tab")
        g.evaluate("document.querySelector('#co [name=terms]').click()")
        g.evaluate("document.querySelector('#co').requestSubmit()")
        g.wait_for_function("/order/.test(RQ.currentRoute())", timeout=12000)
        ok(g.evaluate("sessionStorage.getItem('rumiq-form-kassa')") is None, f"[former] {k}: gone once the order is placed")

        go("kontakt", "#contactForm")
        g.fill("#contactForm [name=msg]", "Var är min order?")
        go("faq", "main h1")
        go("kontakt", "#contactForm")
        ok(g.input_value("#contactForm [name=msg]") == "Var är min order?", f"[former] {k}: the message to us is still there")
        go("skapa", "#skText")
        g.fill("#skText", "Måla köket grönt")
        go("studio", "main h1")
        go("skapa", "#skText")
        ok(g.input_value("#skText") == "Måla köket grönt", f"[former] {k}: the wish in Skapa fritt is still there")
        g.fill("#skText", "")
        go("studio", "main h1")
        go("skapa", "#skText")
        ok(g.input_value("#skText") == "", f"[former] {k}: an emptied box stays empty")
        g.fill("#skText", "Något annat")
        g.evaluate("RQ.shop.signOut()")
        ok(g.evaluate("Object.keys(sessionStorage).filter((x) => x.startsWith('rumiq-form-')).length") == 0, f"[former] {k}: nothing is left at sign-out")
        ok(not g.errs, f"[former] {k}: no errors: {g.errs}")
        c.close()


FILL = """() => { for (const len of [200000, 1000, 20]) { const s = 'x'.repeat(len); try { for (let i = 0; ; i++) localStorage.setItem('fyll' + len + i, s); } catch (e) {} } return true; }"""
TOAST = "(document.querySelector('#toast.show') || {}).innerText || ''"


def fullt(b):
    c, g = page(b)
    go = lambda r, s: (g.evaluate("r => { location.hash = '#' + r }", r), g.wait_for_selector(s, state="attached", timeout=12000), g.wait_for_timeout(600))
    g.goto(B + "butik/")
    ready(g)
    g.evaluate(FILL)
    g.evaluate("document.querySelector('[data-wish=\"lysa-keramiklampa\"], [data-wish]').click()")
    g.wait_for_timeout(400)
    ok("minne är fullt" in g.evaluate(TOAST) and "tills du stänger sidan" in g.evaluate(TOAST), f"[fullt] it is said, and how long it lasts: {g.evaluate(TOAST)}")
    go("looks", "main h1")
    ok(g.evaluate("RQ.shop.wishlist().length") == 1, "[fullt] the heart is there on the next page")
    go("mitt-rum", "main h1")
    ok(g.evaluate("RQ.room.openWith({ room: 'vardagsrum', items: [{ h: 'lysa-keramiklampa' }, { h: 'strand-jutematta' }] })") is not False, "[fullt] an example room opens")
    g.wait_for_selector(".pl-stage, .rm-stage", timeout=12000)
    ok(g.evaluate("RQ.room.scene().length") == 2, f"[fullt] with its things: {g.evaluate('RQ.room.scene().length')}")
    go("butik", "main h1")
    go("mitt-rum", ".pl-stage, .rm-stage")
    ok(g.evaluate("RQ.room.scene().length") == 2, "[fullt] and is still open after a look in the shop")
    ok(g.evaluate("(async () => { const im = new Image(); im.src = 'assets/img/rum/sovrum-1600.webp'; await im.decode(); return RQ.room.saveImage(im, { type: 'sovrum' }); })()") is True and g.evaluate("RQ.room.get().sample") is False, "[fullt] your own photo becomes the room")
    ok(g.evaluate("RQ.shop.saveProject({ title: 'x', img: 'data:,' + 'a'.repeat(4000), handles: [] })") is False and g.evaluate("RQ.shop.projects().length") == 0, "[fullt] what is called saved is saved, or else it is not said")
    g.evaluate("(() => { Object.keys(localStorage).filter((k) => k.startsWith('fyll')).forEach((k) => localStorage.removeItem(k)); document.querySelector('[data-wish]') && 0; RQ.shop.toggleWish ? RQ.shop.toggleWish('glob-bordslampa') : 0; })()")
    ok(g.evaluate("!RQ.shop.store.mem.has('rumiq-wish')"), "[fullt] with room again it is kept as usual")
    g.evaluate("RQ.shop.clearAll()")
    ok(g.evaluate("RQ.shop.store.mem.size") == 0 and g.evaluate("RQ.shop.wishlist().length") == 0, "[fullt] Rensa allt empties what the page held too")
    ok(not g.errs, f"[fullt] no errors: {g.errs}")
    c.close()


def vrid(b):
    c, g = page(b)
    g.goto(B + "mitt-rum/")
    ready(g)
    g.evaluate("RQ.room.openWith({ room: 'vardagsrum', items: ['lysa-keramiklampa', 'strand-jutematta'].map((h) => ({ h })) })")
    g.wait_for_selector(".pl-stage")
    g.wait_for_timeout(1500)
    at = lambda: g.evaluate("(() => { const s = document.querySelector('.pl-stage'); return [Math.round(s.scrollLeft), s.scrollWidth - s.clientWidth]; })()")
    a = at()
    ok(a[1] > 100 and a[0] > 20, f"[vrid] a phone shows the part of the room where the things are: {a}")
    for name, left in (("where it opened", None), ("where it was swiped to", 60)):
        if left is not None:
            g.evaluate("x => { document.querySelector('.pl-stage').scrollLeft = x }", left)
            g.wait_for_timeout(200)
            a = at()
        g.set_viewport_size({"width": 844, "height": 390})
        g.wait_for_timeout(500)
        g.set_viewport_size({"width": 390, "height": 844})
        g.wait_for_timeout(500)
        ok(abs(at()[0] - a[0]) < 6, f"[vrid] turned and turned back, the same part is seen ({name}): {a} -> {at()}")
    ok(not g.errs, f"[vrid] no errors: {g.errs}")
    c.close()


ALL = {"tryck": tryck, "las": las, "former": former, "fullt": fullt, "vrid": vrid}
want = [a for a in sys.argv[1:] if a in ALL] or list(ALL)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for k in want:
        ALL[k](b)
    b.close()
print(f"tidiga_tryck: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
