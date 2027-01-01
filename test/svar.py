#!/usr/bin/env python3
"""The search, the chat, Svep and Skapa fritt work together (founder 24 dec: "uppdatera ... det som inte haller mattet").
1 search: the tools and pages are found by name, a question gets an answer, "under 500" and a size are understood;
2 chat: everyday questions get their own answer, a wish to see something leads to Skapa fritt with the words filled in,
  advice and shopping questions do not, and an unknown question gets an honest "not yet";
3 English: the answers about the site are in English;
4 Mitt rum on a phone: the bar with Skapa bilden steps aside at the foot of the site.
Run after `python3 tools/build.py`:  python3 test/svar.py"""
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
        print("  FAIL", name)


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
BTN = "(() => { const b = document.getElementById('askBtn'); if (!b) return null; const r = b.getBoundingClientRect(); return { on: !b.hidden && getComputedStyle(b).display !== 'none', top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()"
LAST = "(() => { const m = [...document.querySelectorAll('#ask .msg.ai')]; return m.length ? m[m.length - 1].innerText : ''; })()"
LASTHTML = "(() => { const m = [...document.querySelectorAll('#ask .msg.ai')]; return m.length ? m[m.length - 1].innerHTML : ''; })()"


def ctx_for(b, w, h, mobile, init=""):
    kw = dict(viewport={"width": w, "height": h})
    if mobile:
        kw.update(device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
    ctx = b.new_context(**kw)
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    ctx.add_init_script("try { localStorage.setItem('rumiq-consent', JSON.stringify({ stats: false, at: '2026-12-18' })); if (!sessionStorage.getItem('t-init')) { sessionStorage.clear(); sessionStorage.setItem('t-init', '1'); } } catch (e) {}" + init)
    return ctx


def new_page(ctx):
    pg = ctx.new_page()
    pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    return pg


def go(pg, path, wait=900):
    pg.goto(BASE + path)
    pg.wait_for_timeout(wait)


def ask(pg, q):
    pg.fill("#askIn", q)
    pg.press("#askIn", "Enter")
    pg.wait_for_function("() => !document.querySelector('#ask .typing')", timeout=30000)
    pg.wait_for_timeout(200)
    return pg.evaluate(LAST)


with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------------------------------------------------------------- 0: the sentence search reads words as they are written
    ctx = ctx_for(b, 1280, 900, False); pg = new_page(ctx); go(pg, "hitta-ratt-ord/")
    read = lambda s: pg.evaluate("(s) => { const q = RQ.parseNeed(s); return [q.fixed.map((f) => f.join('>')), q.rooms, q.styles, q.words]; }", s)
    odd = {w: read(w)[0] for w in "varm varma ombonad enkel naturlig personliga lugn soprum inramning städning lördagen granit plast flyttbar taburett wedding wireless relaxing stunning sturdy bathrobe winner seasonal".split()}
    ok(not any(odd.values()), f"[ord] words that are spelt right are not corrected: { {k: v for k, v in odd.items() if v} }")
    ok(read("varm lampa")[2] == read("varmt ljus")[2] and read("varm lampa")[2], f"[ord] another ending means the same: {read('varm lampa')[2]}")
    ok(not read("en hylla till soprummet")[1], f"[ord] the bin room is no bedroom: {read('en hylla till soprummet')[1]}")
    slip = {w: read(w)[0] for w in ("lmpa", "belysnig", "trädgrd", "köksbrod", "städninng")}
    ok(slip["lmpa"] and slip["belysnig"] and slip["trädgrd"], f"[ord] a real slip is still understood: {slip}")
    ok(read("lampa till badrumet")[1] == ["badrum"] and read("lampa till sovrumet")[1] == ["sovrum"], "[ord] a room with a letter missing is still the room")
    ok(not pg.errs, f"[ord] no script errors: {pg.errs[:2]}"); ctx.close()
    # ---------------------------------------------------------------- 1: search
    ctx = ctx_for(b, 390, 844, True); pg = new_page(ctx); go(pg, "butik/")

    def find(q):
        pg.evaluate("RQ.openSearch()"); pg.fill("#searchInput", q); pg.wait_for_timeout(900)
        return pg.evaluate("document.getElementById('searchInput').closest('[role=dialog],.search,#search,dialog,body').innerText")
    pg.evaluate("RQ.openSearch()"); pg.wait_for_timeout(700)
    ok(pg.evaluate("[...document.querySelectorAll('.s-tools .s-tool')].length") == 3, "[sok] the empty search box offers three tools")
    for q, name in (("skapa fritt", "Skapa fritt"), ("svep", "Svep"), ("abonnemang", "Studio Plus och Pro"), ("mitt rum", "Mitt rum")):
        find(q); got = pg.evaluate("[...document.querySelectorAll('.s-tools .s-tool')].map((e) => e.innerText)")
        ok(any(name in g for g in got), f"[sok] {q!r} finds {name}: {got}")
    find("hur säger jag upp abonnemanget?"); a = pg.evaluate("(document.querySelector('.s-ans') || {}).innerText || ''")
    ok("Min profil" in a, f"[sok] a question gets an answer: {a[:120]}")
    # a word every object in the browser answers to: the whole search stopped on "constructor" (1 jan 2027)
    for q in ("constructor", "toString", "en valueOf till köket", "__proto__"):
        find(q)
    ok(not pg.errs, f"[sok] no word can stop the search: {pg.errs[:2]}"); pg.errs.clear()
    ok("Lysa" in find("lampa"), "[sok] and it finds things afterwards")
    odd = []
    for w in ("constructor", "valueOf"):
        pg.evaluate("(w) => { location.hash = '#' + w; }", w); pg.wait_for_timeout(500); odd.append(pg.title())
    ok(all(x == "Den här sidan finns inte · RumIQ" for x in odd), f"[sok] and the tab has a name on such an address: {odd}"); go(pg, "butik/")
    ok("Inget under 50 kr" in find("lampa under 50"), "[sok] a price limit without hits says so")
    ok("Inget med måttet 900x900" in find("matta 900x900"), "[sok] a size we do not have says so")
    ok(not pg.errs, f"[sok] no script errors: {pg.errs[:2]}")

    # ---------------------------------------------------------------- 2: chat
    go(pg, "butik/"); pg.evaluate("RQ.loadTools()"); pg.wait_for_function("() => window.RQ.stylistAnswer && RQ.KB", timeout=8000)
    OWN = [("Mitt paket är försenat", "forsenad"), ("Jag fick fel vara", "fel-vara"), ("Hur byter jag från Plus till Pro?", "byta-plan"), ("Vad händer när bilderna tar slut?", "bilder-slut"),
           ("Vilket organisationsnummer har ni?", "foretag"), ("Kan man måla på tapet?", "mala-tapet"), ("Hur får jag bort kalk i duschen?", "kalk"), ("Hur belyser jag en tavla?", "tavelbelysning"),
           ("Kan jag ha matta i köket?", "matta-kok"), ("How do I cancel?", "saga-upp"), ("Vad kostar frakten?", "frakt-pris"),
           ("Hur sparar jag mitt rum?", "spara-rum"), ("Kan jag spara rummet utan konto?", "konto-kravs"), ("How do I save my room?", "spara-rum"), ("Hur delar jag mitt rum med min sambo?", "dela-med"), ("Sparas bilden på mitt rum?", "foto-integritet")]
    for q, want in OWN:
        got = pg.evaluate("(q) => { const k = RQ.kbAnswer(q); return k && k.e.id; }", q)
        ok(got == want, f"[chatt] {q!r} -> {want}: {got}")
    for q, want in (("Kan jag se hur huset ser ut i svart?", "Måla fasaden svart"), ("Jag vill se huset med svart tak", "Lägg ett svart tak på huset"), ("Kan jag se mitt kök i grönt?", "Måla köksluckorna gröna")):
        r = pg.evaluate("(q) => { const a = RQ.stylistAnswer(q); return { see: a.see, kb: a.kb }; }", q)
        ok(r["see"] == want and r["kb"] == "skapa", f"[chatt] {q!r} leads to Skapa fritt with {want!r}: {r}")
    for q in ("Vi ska byta gardiner i köket", "Behöver jag bygglov för altan?", "Jag vill ha en ny lampa till hallen", "Något grönt till vardagsrummet", "Badrummet ser tråkigt ut"):
        ok(not pg.evaluate("(q) => RQ.wantsToSee(q)", q), f"[chatt] {q!r} is not a wish for a picture")
    ok("kan jag inte svara på än" in str(pg.evaluate("JSON.stringify(RQ.stylistAnswer('asdf qwerty'))")), "[chatt] an unknown question gets an honest not yet")
    pg.evaluate("RQ.ask.open('Kan jag se hur huset ser ut i svart?')"); pg.wait_for_selector("#ask [data-sk-todo]", timeout=8000); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('#ask [data-sk-todo]').click()"); pg.wait_for_selector(".sk-in textarea, #skIn, .sk textarea", timeout=8000); pg.wait_for_timeout(600)
    ok(pg.evaluate("[...document.querySelectorAll('textarea')].some((t) => t.value === 'Måla fasaden svart')"), "[chatt] Prova på ditt foto opens Skapa fritt with the wish written")
    ok(not pg.errs, f"[chatt] no script errors: {pg.errs[:2]}")

    # ---------------------------------------------------------------- 4: Mitt rum, the bar and the foot of the site
    go(pg, "mitt-rum/", 1500); pg.evaluate("RQ.room.place && RQ.room.openWith && RQ.room.openWith(['lysa-keramiklampa'])"); pg.wait_for_timeout(1500)
    if pg.evaluate("!!document.querySelector('.pl-right>.pl-go')"):
        ok(not pg.evaluate("document.querySelector('.pl-go').classList.contains('aside')"), "[rum] the bar is there while you work")
        pg.evaluate("scrollTo(0, document.body.scrollHeight)"); pg.wait_for_timeout(700)
        ok(pg.evaluate("document.querySelector('.pl-go').classList.contains('aside')"), "[rum] the bar steps aside at the foot of the site")
        pg.evaluate("scrollTo(0, 0)"); pg.wait_for_timeout(700)
        ok(not pg.evaluate("document.querySelector('.pl-go').classList.contains('aside')"), "[rum] the bar comes back")
    else:
        ok(False, "[rum] the tool opened with its bar")
    ctx.close()

    # ---------------------------------------------------------------- 3: English
    ctx = ctx_for(b, 1280, 800, False, "try { localStorage.setItem('rumiq-lang', JSON.stringify('en')); } catch (e) {}"); pg = new_page(ctx); go(pg, "butik/", 1500)
    pg.evaluate("RQ.ask.open('What is Studio Plus?')"); pg.wait_for_function("() => document.querySelectorAll('#ask .msg.ai').length > 1 && !document.querySelector('#ask .typing')", timeout=9000); pg.wait_for_timeout(700)
    txt = pg.evaluate(LAST)
    ok("pictures" in txt and "bilder" not in txt, f"[en] the answer about Studio Plus is in English: {txt[:160]}")
    pg.evaluate("RQ.openSearch()"); pg.fill("#searchInput", "constructor"); pg.wait_for_timeout(900)
    ok(not pg.errs, f"[en] no script errors, not even for a word every object answers to: {pg.errs[:2]}")
    ctx.close(); b.close()

print(f"{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
