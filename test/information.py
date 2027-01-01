"""The information and legal pages (31 dec): how it works, FAQ, contact, delivery, returns, payment and the legal texts.
cookie  no service for statistics or advertising = no cookie box, no cookie button, and the cookie page says so. A service switched on
        (config.js trackers) = the box asks, only about that, remembers the answer, and asks again when the services change.
texter  what the law asks for stands there when the shop is open: telephone, gift cards, the ground for every use of personal data, the
        withdrawal form, where old electronics go, from which day the terms hold. In English too, and every link leads to a page.
chatt   the chat knows about old lamps, screen readers and the payment methods, in Swedish and English.
Run after `python3 tools/build.py`:  AXE=/path/to/axe.min.js python3 test/information.py [cookie|texter|chatt]"""
import json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
import oppen_butik as O

AXE = os.environ.get("AXE", "")
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


PAGES = ["sa-fungerar-det", "faq", "kontakt", "returer", "frakt", "betalning", "angra", "om", "app", "juridik-villkor", "juridik-integritet", "juridik-cookies",
         "juridik-angerratt", "juridik-garanti", "juridik-produktsakerhet", "juridik-sakerhet", "juridik-tillganglighet", "juridik-foretag"]
MAIN = "document.querySelector('main').innerText"
BOX = "document.getElementById('cookie').classList.contains('show')"
FOOT = "(() => { const b = document.querySelector('footer.site [data-action=cookies]'); return !!b && !b.hidden; })()"


def go(g, r, ms=350):
    g.evaluate("(r) => RQ.go(r)", r)
    g.wait_for_timeout(ms)
    return g.evaluate(MAIN)


def with_cfg(b, base, cfg, mob=True, en=False, consent=None):
    c = b.new_context(viewport={"width": 390, "height": 844} if mob else {"width": 1366, "height": 800}, is_mobile=mob, has_touch=mob, locale="sv-SE", service_workers="block")
    c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort())
    c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',String(Date.now()))}catch(e){}")
    if consent:
        c.add_init_script(f"if (!localStorage.getItem('rumiq-consent')) localStorage.setItem('rumiq-consent', JSON.stringify({json.dumps(consent)}))")
    if cfg:
        c.add_init_script(O.CFG % json.dumps([cfg, {}]))
    g = c.new_page()
    g.errs = []
    g.on("pageerror", lambda e: g.errs.append(str(e)[:160]))
    g.goto(base + "butik/")
    g.wait_for_function(O.READY)
    return c, g


def cookie(b, base):
    for mob in (True, False):
        t = "[cookie " + ("phone]" if mob else "computer]")
        c, g = with_cfg(b, base, None, mob)
        g.wait_for_timeout(1700)
        ok(not g.evaluate(BOX), f"{t} no service on: no box asks")
        ok(not g.evaluate(FOOT), f"{t} and the footer has no button that leads to nothing")
        x = go(g, "juridik-cookies")
        ok("Vi har inga verktyg för statistik eller annonser" in x and "Ändra mina cookieval" not in x and "Tills du själv tar bort det" in x, f"{t} the page says what is saved, and that nothing else is")
        g.evaluate("RQ.go('')")
        g.wait_for_timeout(500)
        g.evaluate("scrollTo(0, innerHeight * 1.5)")
        g.wait_for_timeout(700)
        ok(not g.evaluate(BOX), f"{t} nor on the start page, scrolled")
        ok(not g.errs, f"{t} no script errors: {g.errs}")
        c.close()
        c, g = with_cfg(b, base, {"trackers": {"stats": ["Google Analytics"], "marketing": []}}, mob)
        g.wait_for_function(BOX, timeout=5000)
        g.click("#ckMore")
        ok(g.is_visible("#ckStats") and not g.is_visible("#ckMkt"), f"{t} statistics on: the box asks about statistics alone")
        g.click("#ckAll")
        got = g.evaluate("JSON.parse(localStorage.getItem('rumiq-consent'))")
        ok(got["stats"] is True and got["mkt"] is False and got["for"] == "Google Analytics" and not g.evaluate(BOX), f"{t} yes is kept, for that service: {got}")
        g.reload()
        g.wait_for_function(O.READY)
        g.wait_for_timeout(1700)
        ok(not g.evaluate(BOX) and g.evaluate(FOOT), f"{t} answered once is enough, and the footer has the button")
        x = go(g, "juridik-cookies")
        ok("Google Analytics" in x and "Ändra mina cookieval" in x and "inga verktyg" not in x, f"{t} the cookie page names the service")
        g.click("main [data-action=cookies]")
        ok(g.evaluate(BOX) and g.is_checked("#ckStats") if g.is_visible("#ckStats") else g.evaluate(BOX), f"{t} the choice can be changed")
        g.click("#ckNeed")
        ok(g.evaluate("JSON.parse(localStorage.getItem('rumiq-consent')).stats") is False, f"{t} and taken back")
        x = go(g, "juridik-integritet")
        ok("Google Analytics:" in x, f"{t} the privacy policy names the service")
        c.close()
    # a new service was switched on since the customer answered
    c, g = with_cfg(b, base, {"trackers": {"stats": ["Google Analytics"], "marketing": ["Meta"]}}, True, consent={"stats": True, "mkt": False, "for": "Google Analytics"})
    g.wait_for_function(BOX, timeout=5000)
    g.click("#ckMore")
    ok(g.is_visible("#ckMkt"), "[cookie] a new service: the box asks again")
    c.close()


def texter(b, base):
    c, g = O.page(b, base, True, True, False)
    x = {r: go(g, r, 250) for r in PAGES}
    ok("dag som kväll" not in x["sa-fungerar-det"], "[texter] nothing promises an evening mode in the room")
    for t in ("Skapa fritt", "Måla väggen", "Tavelväggen", "Måtthjälpen"):
        ok(t in x["sa-fungerar-det"], f"[texter] Så fungerar RumIQ knows {t}")
    for r in ("kontakt", "juridik-villkor", "juridik-foretag", "juridik-tillganglighet"):
        ok("08-000 00 00" in x[r], f"[texter] the telephone number stands on {r}")
    go(g, "kontakt")
    ok(g.evaluate("document.querySelector('main a[href^=\"tel:\"]')?.getAttribute('href')") == "tel:080000000", "[texter] and can be pressed to call")
    v = x["juridik-villkor"]
    ok("8. Presentkort" in v and "gäller i ett år" in v and "10. Tvister" in v and "Box 174" in v and "18 år" in v, "[texter] the terms: gift cards, age, and where to turn")
    ok(re.findall(r"^(\d+)\. ", v, re.M) == [str(i) for i in range(1, 12)], f"[texter] the terms are numbered without a gap: {re.findall(r'^(\d+)[.] ', v, re.M)}")
    i = x["juridik-integritet"]
    ok(i.count("Rättslig grund:") >= 6 and "imy.se" in i, f"[texter] every use of personal data has its ground: {i.count('Rättslig grund:')}")
    go(g, "juridik-integritet")
    gap = g.evaluate("Math.max(...[...document.querySelectorAll('.prose .ground')].map((e) => e.offsetHeight / parseFloat(getComputedStyle(e).lineHeight)))")
    ok(gap < 3.2, f"[texter] and no hole around it: {gap:.1f} lines")
    ok("kort, Klarna och Swish" in x["betalning"], "[texter] Betalning names the payment methods")
    ok("Allt skickas från lager inom EU" in x["frakt"] and "Målet är att allt" not in x["frakt"], "[texter] open: where it ships from is said as a fact")
    p = x["juridik-produktsakerhet"]
    ok("återvinningscentralen" in p and "lämna in en gammal" in p and "inga återkallade produkter" in p, "[texter] old electronics and recalls")
    ok("prövas" not in v and "Utkast" not in v, "[texter] reviewed: not a draft")
    go(g, "juridik-angerratt")
    ok(not g.is_visible(".blankett ul"), "[texter] the withdrawal form is folded away")
    g.click(".blankett summary")
    ok(g.is_visible(".blankett ul") and "RumIQ AB, Storgatan 1" in g.inner_text(".blankett"), "[texter] one press opens it, with the shop's address")
    ok(g.evaluate("[...document.querySelectorAll('footer.site a')].some((a) => /juridik-tillganglighet/.test(a.href))"), "[texter] the footer leads to Tillgänglighet")
    go(g, "faq")
    g.fill("#faqQ", "retur")
    g.wait_for_timeout(200)
    hit = g.evaluate("[...document.querySelectorAll('.faq-group:not([hidden]) details:not([hidden]) summary')].map((x) => x.textContent)")
    ok(len(hit) >= 4 and "Hur ångrar jag ett köp?" in hit, f"[texter] searching for retur shows the whole group: {hit}")
    # every link on these pages leads to a page
    links = set()
    for r in PAGES:
        go(g, r, 120)
        links |= set(g.evaluate("[...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href')).filter((h) => !/^(https?:|mailto:|tel:|#view)/.test(h)).map((h) => h.replace(/^#/, '').replace(/\\/$/, ''))"))
    dead = []
    for r in sorted(links):
        go(g, r.split("?")[0] if r != "./" else "", 90)
        if g.evaluate("/finns inte/i.test(document.querySelector('main h1')?.textContent || '')"):
            dead.append(r)
    ok(len(links) > 25 and not dead, f"[texter] {len(links)} links, dead: {dead}")
    if AXE:
        g.evaluate(open(AXE).read())
        for r in ("juridik-tillganglighet", "juridik-cookies", "juridik-angerratt", "juridik-integritet", "kontakt"):
            go(g, r)
            bad = g.evaluate("axe.run(document.querySelector('main'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].target))")
            ok(not bad, f"[texter] {r}: axe {bad}")
    ok(not g.errs, f"[texter] no script errors: {g.errs}")
    c.close()
    c, g = O.page(b, base, False, True, True)
    sw = re.compile(r"[åäöÅÄÖ]|\b(och|att|är|inte|din|ditt|med|för|som|av|till|eller|grund|adress|nummer)\b|registreringsnummer|Returadress|org\.nr")
    for r in PAGES:
        go(g, r)
        g.evaluate("document.querySelectorAll('main details').forEach((d) => (d.open = true))")
        left = g.evaluate("""() => { const o = [], w = document.createTreeWalker(document.querySelector('main'), 4); while (w.nextNode()) { const e = w.currentNode.parentElement, t = w.currentNode.nodeValue.trim(); if (t && !e.closest('[translate=no]')) o.push(t); } return o; }""")
        left = [t[:80] for t in left if sw.search(t)]
        ok(not left, f"[texter en] {r}: {left}")
    ok("Reg. no." in g.evaluate("document.getElementById('coInfo').innerText"), "[texter en] the footer's company line")
    c.close()
    # the day the terms start to hold
    c, g = with_cfg(b, base, {**O.OPEN, "legalReviewed": "2027-01-15"})
    ok("Gäller från 15 januari 2027" in go(g, "juridik-villkor"), "[texter] the terms say from which day they hold")
    c.close()
    # nothing filled in: the pages say so, calmly
    c, g = O.page(b, base, True, False, False)
    x = go(g, "juridik-foretag")
    ok("Telefon: fylls i innan försäljningen börjar" in x, "[texter] closed: the telephone is filled in before the opening")
    ok("Telefon" not in go(g, "kontakt"), "[texter] closed: no empty telephone on Kontakt")
    c.close()
    import redo
    d = redo.read()
    ok(any("telefonnummer" in s for s in redo.check(d)[0]), "[texter] the shop cannot open without a telephone number")


def chatt(b, base):
    for en in (False, True):
        c, g = O.page(b, base, False, True, en)
        g.evaluate("RQ.loadTools()")
        g.wait_for_function("!!RQ.stylistAnswer")
        g.evaluate("RQ.ask.open()")
        g.wait_for_timeout(500)
        def ask(q):
            k = g.evaluate("document.querySelectorAll('#askLog .msg.ai').length")
            g.fill("#askIn", q)
            g.press("#askIn", "Enter")
            g.wait_for_function("(k) => { const m = document.querySelectorAll('#askLog .msg.ai'); return m.length > k && m[m.length - 1].innerText.trim().length > 20; }", arg=k)
            g.wait_for_timeout(400)
            return g.evaluate("[...document.querySelectorAll('#askLog .msg.ai')].pop().innerText")
        if en:
            a = ask("How can I pay?")
            ok("You can pay by card, Klarna and Swish" in a, f"[chatt en] {a[:160]}")
            a = ask("Where do I recycle an old lamp?")
            ok("recycling centre" in a, f"[chatt en] {a[:160]}")
        else:
            a = ask("Hur kan jag betala?")
            ok("Du kan betala med kort, Klarna och Swish" in a, f"[chatt] {a[:160]}")
            a = ask("Var slänger jag en gammal lampa?")
            ok("återvinningscentralen" in a, f"[chatt] {a[:160]}")
            a = ask("Funkar sidan med skärmläsare?")
            ok("skärmläsare" in a and "skriver du till oss" in a, f"[chatt] {a[:160]}")
        ok(not g.errs, f"[chatt] no script errors: {g.errs}")
        c.close()


if __name__ == "__main__":
    want = sys.argv[1:] or ["cookie", "texter", "chatt"]
    srv = O.Server(("127.0.0.1", 0), lambda *a, **k: O.Handler(*a, directory=str(O.ROOT), **k))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in want:
            {"cookie": cookie, "texter": texter, "chatt": chatt}[w](b, base)
        b.close()
    print(f"information {' '.join(want)}: {n - len(fails)}/{n} ok")
    sys.exit(1 if fails else 0)
