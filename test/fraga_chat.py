#!/usr/bin/env python3
"""Fråga RumIQ (founder 18 dec: "vår AI-stylist ska fungera som en unik ai chatt som inte bara svarar på stylistfrågor
utan även information om hemsidan, verktygen, funktionerna, abonnemang, allt som har med inredning ... att göra").
1 the button is on the shop's pages and out of the way where the page has its own tool at the bottom (checkout, Mitt rum,
  Svep, the stylist's own page); on a phone it sits above the bottom menu and above the buy bar, never on top of them;
2 the panel is a dialog: the focus goes to the field, Tab stays inside, Esc closes and gives the focus back;
3 the knowledge bank answers about the site (prices read from config.js, cancelling, deleting the account, delivery,
  the photo) and about interiors (rugs, light), with a link to the right page; a product link closes the panel;
4 the honest line: answers come from RumIQ's own knowledge bank while the AI is off;
5 with chatLive on (server mocked in the page) the AI's answer is shown with its products and link, the line says it is
  an AI, and when the server fails the knowledge bank answers;
6 English: the button and the questions to start with.
Run after `python3 tools/build.py`:  python3 test/fraga_chat.py"""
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

    # ---------------------------------------------------------------- 1, 2: phone
    ctx = ctx_for(b, 390, 844, True); pg = new_page(ctx)
    go(pg, "butik/"); pg.evaluate("scrollBy(0, 700)"); pg.wait_for_timeout(500); pg.evaluate("scrollBy(0, -80)"); pg.wait_for_timeout(150); pg.evaluate("scrollBy(0, -80)"); pg.wait_for_timeout(800) # it steps away while you scroll down (24 dec) and comes back when you scroll up
    btn = pg.evaluate(BTN); dock = pg.evaluate("document.getElementById('dock').getBoundingClientRect().top")
    ok(btn and btn["on"] and btn["bottom"] <= dock - 4 and btn["right"] <= 390, f"[tel] the button sits above the bottom menu: {btn} dock {dock}")
    ok(pg.evaluate("document.getElementById('askBtn').getAttribute('aria-label') || document.getElementById('askBtn').innerText").strip() == "Fråga RumIQ", "[tel] the button is named Fråga RumIQ")
    go(pg, "produkt-lysa-keramiklampa/"); pg.evaluate("scrollBy(0, 1200)"); pg.wait_for_timeout(800); pg.evaluate("scrollBy(0, -80)"); pg.wait_for_timeout(150); pg.evaluate("scrollBy(0, -80)"); pg.wait_for_timeout(800)
    btn = pg.evaluate(BTN); bar = pg.evaluate("(() => { const e = document.querySelector('.buybar.show'); return e ? e.getBoundingClientRect().top : null; })()")
    ok(btn and btn["on"] and bar and btn["bottom"] <= bar - 4, f"[tel] on a product page it sits above the buy bar: {btn} bar {bar}")
    for path in ("kassa/", "mitt-rum/", "svep/", "logga-in/"):
        go(pg, path, 700)
        btn = pg.evaluate(BTN)
        ok(btn is None or not btn["on"], f"[tel] no button on {path}")
    go(pg, "", 900)
    btn = pg.evaluate(BTN)
    ok(btn is None or not btn["on"], "[tel] not over the start film")
    go(pg, "butik/")
    pg.click("#askBtn"); pg.wait_for_function("() => document.getElementById('askIn')", timeout=8000); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.activeElement && document.activeElement.id") == "askIn", "[tel] the focus goes to the field")
    ok(pg.evaluate("document.querySelector('#ask .ask-in').getAttribute('role')") == "dialog" and pg.evaluate("document.querySelector('#ask .ask-in').getAttribute('aria-modal')") == "true", "[tel] the panel is a modal dialog")
    box = pg.evaluate("(() => { const r = document.querySelector('#ask .ask-in').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; })()")
    ok(box[0] <= 1 and box[1] >= 389 and box[2] > 60 and abs(box[3] - 844) < 2, f"[tel] a sheet from the bottom: {box}")
    for _ in range(14):
        pg.keyboard.press("Tab")
    ok(pg.evaluate("document.getElementById('ask').contains(document.activeElement)"), "[tel] Tab stays in the panel")
    txt = pg.evaluate("document.querySelector('#ask .msg.ai').innerText")
    ok("inte med en AI-tjänst än" in txt, "[tel] the honest line: the knowledge bank, not an AI service")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    ok(not pg.evaluate("document.getElementById('ask').classList.contains('open')") and pg.evaluate("document.activeElement.id") == "askBtn", "[tel] Esc closes and the focus is back on the button")
    ok(not pg.errs, f"[tel] no script errors: {pg.errs[:2]}")
    ctx.close()

    # ---------------------------------------------------------------- 3, 4: the answers (desktop)
    ctx = ctx_for(b, 1440, 900, False); pg = new_page(ctx)
    go(pg, "butik/")
    btn = pg.evaluate(BTN)
    ok(btn and btn["on"] and btn["right"] <= 1440 and btn["bottom"] <= 900, f"[dator] the button is in the corner: {btn}")
    pg.click("#askBtn"); pg.wait_for_function("() => document.getElementById('askIn')", timeout=8000); pg.wait_for_timeout(400)
    box = pg.evaluate("(() => { const r = document.querySelector('#ask .ask-in').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; })()")
    ok(box[1] >= 1439 and box[0] > 900 and box[2] <= 1 and box[3] >= 899, f"[dator] a drawer on the right: {box}")
    price = pg.evaluate("RQ_CONFIG.studio.plusPrice")
    a = ask(pg, "Vad kostar Studio Plus?")
    ok(f"{price} kr" in a and "Studio Pro" in a, f"[dator] Studio Plus: the price from config.js: {a[:120]}")
    a = ask(pg, "Hur säger jag upp mitt abonnemang?")
    ok("säger upp" in a.lower() and "bindningstid" in a, f"[dator] cancelling: {a[:120]}")
    a = ask(pg, "Hur tar jag bort mitt konto?")
    ok("konto" in a.lower() and ("ta bort" in a.lower() or "radera" in a.lower()), f"[dator] deleting the account: {a[:120]}")
    a = ask(pg, "Vad händer med fotot av mitt rum?")
    ok("fotot" in a.lower() and "webbläsare" in a, f"[dator] the photo: {a[:120]}")
    a = ask(pg, "Hur lång tid tar leveransen?")
    ok("arbetsdagar" in a, f"[dator] delivery: {a[:120]}")
    a = ask(pg, "Hur stor matta ska jag ha i vardagsrummet?")
    ok("matta" in a.lower() and ("soffa" in a.lower() or "ben" in a.lower()), f"[dator] interiors, rug size: {a[:160]}")
    a = ask(pg, "Vilken färgtemperatur passar i sovrummet?")
    ok("K" in a and ("2 700" in a or "2700" in a or "varm" in a.lower()), f"[dator] interiors, colour temperature: {a[:160]}")
    html = pg.evaluate(LASTHTML)
    more = pg.evaluate("[...document.querySelectorAll('#ask .msg.ai')].pop().querySelectorAll('.follow.more [data-try]').length")
    ok(more == 2, f"[dator] an answer from the knowledge bank offers two questions to ask next: {more}")
    n0 = pg.evaluate("document.querySelectorAll('#ask .msg.me').length")
    pg.click("#ask .msg.ai:last-child .follow.more [data-try] >> nth=0"); pg.wait_for_timeout(1300)
    ok(pg.evaluate("document.querySelectorAll('#ask .msg.me').length") == n0 + 1 and len(pg.evaluate(LAST)) > 80, "[dator] a question to ask next is asked with one click")
    a = ask(pg, "Kan jag ladda ner appen?")
    ok("hemskärmen" in a, f"[dator] the app: {a[:120]}")
    link = pg.evaluate("(() => { const m = [...document.querySelectorAll('#ask .msg.ai')]; const a = m[m.length - 1].querySelector('a.msg-help'); return a ? a.getAttribute('href') : ''; })()")
    ok(bool(link), f"[dator] an answer has a link to the right page: {link}")
    ask(pg, "Jag behöver mjukare ljus vid läsfåtöljen")
    prod = pg.evaluate("(() => { const m = [...document.querySelectorAll('#ask .msg.ai .mini a')]; return m.length ? m[0].getAttribute('href') : ''; })()")
    ok(prod and "produkt-" in prod, f"[dator] products are shown when they fit: {prod}")
    if prod:
        pg.click("#ask .msg.ai .mini a >> nth=-1"); pg.wait_for_timeout(1200)
        ok(not pg.evaluate("document.getElementById('ask').classList.contains('open')") and pg.evaluate("RQ.currentRoute()").startswith("produkt-"), "[dator] a product link closes the panel and opens the product")
        # on the product page, "den" is that product
        h = pg.evaluate("RQ.currentRoute()").replace("produkt-", "")
        pg.click("#askBtn"); pg.wait_for_timeout(700)
        a = ask(pg, "Vad är den gjord av?")
        mat = pg.evaluate("(h) => RQ.byHandle(h).material", h)
        ok(mat and mat in a, f"[dator] on a product page 'den' is that product: {a[:120]} / {mat}")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    # the conversation is kept in the tab, and on the next page
    go(pg, "looks/")
    pg.click("#askBtn"); pg.wait_for_function("() => document.getElementById('askIn')", timeout=8000); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.querySelectorAll('#ask .msg.me').length") >= 8, "[dator] the conversation is still there on the next page")
    pg.click("[data-ask-clear]"); pg.click("[data-ask-clear]"); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.querySelectorAll('#ask .msg.me').length") == 0 and pg.evaluate("document.activeElement.id") == "askIn", "[dator] Rensa samtalet empties it")
    # the whole knowledge bank about interiors: each topic's own question finds that topic (or a close one)
    res = pg.evaluate("""() => RQ.KB_INREDNING.map((e) => { const a = RQ.stylistAnswer(e.q); return [e.id, a.kb || '', a.text.join(' ').length]; })""")
    hits = [r for r in res if r[0] == r[1]]
    ok(len(res) >= 150 and len(hits) >= 0.9 * len(res), f"[kb] {len(hits)}/{len(res)} questions about interiors find their own topic: {[r for r in res if r[0] != r[1]][:6]}")
    ok(all(r[2] > 80 for r in res), "[kb] every answer about interiors has real text")
    bad = pg.evaluate("""() => RQ.KB.filter((e) => /\\b(demo|den riktiga sajten)\\b/i.test([].concat(typeof e.a === 'function' ? e.a() : e.a).join(' '))).map((e) => e.id)""")
    ok(not bad, f"[kb] no answer calls anything a demo: {bad}")
    ok(pg.evaluate("RQ.chatKb().products.length") == pg.evaluate("RQ.PRODUCTS.length") and len(pg.evaluate("RQ.chatKb().advice")) >= 150, "[kb] what the real AI may know: every product and the advice")
    ok(not pg.errs, f"[dator] no script errors: {pg.errs[:2]}")

    # ---------------------------------------------------------------- 5: the real AI (server mocked)
    go(pg, "butik/")
    pg.evaluate("""() => { RQ_CONFIG.studio.chatLive = true; const real = window.fetch; window.__chat = [];
      window.fetch = async (url, init) => { url = String(url); if (!url.includes('/functions/v1/stylist-chat')) return real(url, init);
        const body = JSON.parse(init.body || '{}'); __chat.push(body);
        if (window.__down) return new Response('{"error":"busy"}', { status: 503 });
        return new Response(JSON.stringify({ text: ['Linne andas och blir mjukare för varje tvätt.', 'Tvätta på 40 grader.'], picks: ['dagsljus-linnegardin-2-pack', 'finns-inte'], go: { route: 'skotselrad', label: 'Skötselråd' } }), { status: 200, headers: { 'content-type': 'application/json' } }); }; }""")
    pg.click("#askBtn"); pg.wait_for_function("() => document.getElementById('askIn')", timeout=8000); pg.wait_for_timeout(400)
    ok("Svaren skrivs av en AI" in pg.evaluate("document.querySelector('#ask .msg.ai').innerText"), "[ai] the line says the answers come from an AI")
    a = ask(pg, "Hur sköter jag linne?")
    sent = pg.evaluate("window.__chat[window.__chat.length - 1]")
    ok("Linne andas" in a and "Tvätta på 40 grader." in a, f"[ai] the AI's answer is shown: {a[:120]}")
    ok(sent and sent["messages"][-1] == {"role": "user", "content": "Hur sköter jag linne?"} and sent.get("page") == "butik", f"[ai] the question and the page are sent: {sent}")
    ok(pg.evaluate("document.querySelectorAll('#ask .msg.ai:last-child .mini a').length") == 1, "[ai] only products that exist are shown")
    ok(pg.evaluate("(() => { const m = [...document.querySelectorAll('#ask .msg.ai')]; const a = m[m.length - 1].querySelector('a.msg-help'); return a ? a.innerText : ''; })()") == "Skötselråd", "[ai] the AI's link is shown")
    a = ask(pg, "Och bomull?")
    sent = pg.evaluate("window.__chat[window.__chat.length - 1]")
    ok(len(sent["messages"]) == 3 and sent["messages"][1]["role"] == "assistant", f"[ai] the conversation so far goes with the question: {[m['role'] for m in sent['messages']]}")
    pg.evaluate("window.__down = true")
    a = ask(pg, "Vad kostar Studio Plus?")
    ok(f"{price} kr" in a, f"[ai] when the server fails, the knowledge bank answers: {a[:100]}")
    ok(not pg.errs, f"[ai] no script errors: {pg.errs[:2]}")
    ctx.close()

    # ---------------------------------------------------------------- 6: English
    ctx = ctx_for(b, 1440, 900, False, "try { localStorage.setItem('rumiq-lang', JSON.stringify('en')); } catch (e) {}"); pg = new_page(ctx)
    go(pg, "produkt-lysa-keramiklampa/", 1500)
    ok("Ask RumIQ" in pg.evaluate("document.getElementById('askBtn').innerText"), "[en] the button is in English")
    pg.click("#askBtn"); pg.wait_for_function("() => document.getElementById('askIn')", timeout=8000); pg.wait_for_timeout(1200)
    txt = pg.evaluate("document.getElementById('ask').innerText")
    ok("What is" in txt and "made of?" in txt and "How big a rug do I need?" in txt and "Ask RumIQ" in txt, f"[en] the panel and its questions are in English: {txt[:200]}")
    ok(not re.search(r"[åäöÅÄÖ]", txt.replace("RumIQs", "")), f"[en] no Swedish left in the panel: {txt[:200]}")
    ok(not pg.errs, f"[en] no script errors: {pg.errs[:2]}")
    ctx.close()
    b.close()

print(f"{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
