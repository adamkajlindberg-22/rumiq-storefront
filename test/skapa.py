#!/usr/bin/env python3
"""Skapa fritt (grundaren 23 dec): den öppna bildchatten i Studio. Servern är låtsad: anropen till "skapa" fångas i sidan.
Kör efter bygget:  AXE=... python3 test/skapa.py"""
import http.server, os, re, socketserver, sys, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
AXE = Path(os.environ.get("AXE", "/home/claude/axe/node_modules/axe-core/axe.min.js"))
fails, n = [], [0]


def ok(cond, name):
    n[0] += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
B = f"http://127.0.0.1:{srv.server_address[1]}/"
PHOTO = str(ROOT / "assets/img/rum/sovrum-fore-900.webp")

LIVE = r"""(o) => { const A = RQ.auth, C = RQ_CONFIG.studio; C.aiLive = true; C.createLive = true; RQ_CONFIG.auth.preview = false; A.mode = 'supabase'; A.start = async () => {};
  window.__st = Object.assign({ signed_in: true, consent: true, plan: 'free', free_play: false, unlimited: false, balance: 9, create_left: 3, daily_used: 0, daily_cap: 10, quality_left: 3, period_end: '2027-01-01T00:00:00Z' }, o.st || {});
  window.__rpc = []; A.client = () => ({ rpc: async (n, a) => { __rpc.push(n); if (n === 'ai_give_consent') __st.consent = true; return n === 'ai_status' ? { data: { ...__st } } : { data: 2 }; } });
  A.server = async () => ({ ...A.client(), auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } });
  if (o.user !== false) RQ.shop.signIn('kund@example.se', 'Kund', 'email'); if (o.ok) RQ.shop.store.set('rumiq-skapa-ok', 'x');
  window.__calls = []; const real = window.__real || (window.__real = window.fetch);
  window.fetch = async (u, i) => { u = String(u); if (!u.includes('/functions/v1/')) return real(u, i); const b = JSON.parse(i.body); __calls.push({ u, b });
    if (u.endsWith('/ai-library')) return new Response(JSON.stringify(b.action === 'list' ? { items: [], ids: null } : { ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }); /* what is kept in the account is tested in tva_enheter.py */
    await new Promise((ok, no) => { const t = setTimeout(ok, window.__wait || 150); i.signal.addEventListener('abort', () => { clearTimeout(t); no(new DOMException('x', 'AbortError')); }); });
    if (window.__err) return new Response(JSON.stringify({ error: window.__err }), { status: 400 });
    __st.create_left = __st.create_left == null ? null : __st.create_left - 1; __st.balance--; return new Response(JSON.stringify({ id: 'x' + __calls.length + Date.now(), url: document.baseURI.replace(/[#?].*$/, '').replace(/[^/]*$/, '') + 'assets/img/rum/sovrum-efter-900.webp' }), { status: 200 }); }; }"""


def page(b, w, h, mobile=False, init="", live=None):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, locale="sv-SE", accept_downloads=True, reduced_motion="reduce")
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    c.route(re.compile(r"/assets/js/config\.js"), lambda r: (lambda s: r.fulfill(response=s, body=s.text().replace("createLive: true", "createLive: false", 1)))(r.fetch()))
    c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));" + init + "}catch(e){}")
    pg = c.new_page(); pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "ERR_FAILED" not in m.text and "400" not in m.text and pg.errs.append(m.text))
    pg.goto(B + "#skapa"); pg.wait_for_selector(".sk-pl", timeout=15000); pg.wait_for_timeout(250)
    if live is not None:
        pg.evaluate(LIVE, live)
    return c, pg


def photo(pg):
    pg.set_input_files(".sk-comp [data-sk-file]", PHOTO); pg.wait_for_selector(".sk-msg.photo img"); pg.wait_for_timeout(250)


def write(pg, text):
    pg.fill("#skText", text); pg.click("#skSend")


def made(pg, count):
    pg.wait_for_function("(k) => document.querySelectorAll('.sk-msg.pic[data-pic]').length === k", arg=count, timeout=9000); pg.wait_for_timeout(200)


calls = "__calls.filter((c) => c.u.endsWith('/skapa'))"


def flow(b, w, h, mobile):
    t = f"{w}"
    c, pg = page(b, w, h, mobile, live={})
    ok(pg.locator(".sk-pl").count() == 5 and pg.locator("[data-sk-sample]").count() == 4, f"{t} five places and four of our own photos to begin with")
    ok(pg.evaluate("document.querySelector('#dock').classList.contains('off') && document.querySelector('.ask-b, #askBtn, [data-ask]') ? true : !document.body.classList.contains('ask-on')"), f"{t} the floating chat button stays away")
    pg.click("[data-sk-place=rum]"); ok(pg.locator("[data-sk-idea]").count() == 5, f"{t} ideas for the place")
    pg.click("[data-sk-idea] >> nth=0"); ok(pg.input_value("#skText") == "Måla väggarna i en varm salviagrön", f"{t} an idea is put in the field")
    photo(pg); ok(pg.locator("#skFrom [data-sk-cur]").count() == 1, f"{t} the photo is what the picture starts from")
    pg.fill("#skText", "Ställ en lampa på nattduksbordet och lägg en pläd på sängen"); pg.wait_for_timeout(400)
    hint = pg.locator("#skHint [data-sk-put]").evaluate_all("l => l.map((x) => x.dataset.skPut)")
    ok(any("lampa" in x for x in hint) and any("plad" in x for x in hint), f"{t} what is written is found in the shop, one of each: {hint}")
    pg.click("#skHint [data-sk-put='plad-ullblandning-havre']"); ok(pg.locator("#skAtt .sk-a").count() == 1, f"{t} the thing is attached")
    pg.click("[data-sk-point]"); pg.wait_for_timeout(300); r = pg.locator(".sk-stage").bounding_box(); pg.mouse.click(r["x"] + r["width"] * .25, r["y"] + r["height"] * .6); pg.click("#skSheet [data-ok]")
    ok("utpekad" in pg.inner_text(".sk-peka") or w < 361, f"{t} the place is pointed out")
    pg.click("#skSend"); pg.wait_for_selector(".sk-card input[type=checkbox]")
    ok(pg.evaluate(calls + ".length") == 0 and pg.locator(".sk-card [data-go]").is_disabled(), f"{t} nothing is sent before the customer has agreed")
    pg.check(".sk-card input[type=checkbox]"); pg.click(".sk-card [data-go]"); made(pg, 1)
    q = pg.evaluate(calls + "[0].b")
    ok(q["photo"].startswith("data:image/jpeg;base64,") and q["place"] == "rum" and [p["h"] for p in q["products"]] == ["plad-ullblandning-havre"] and abs(q["point"]["x"] - 25) < 2 and abs(q["point"]["y"] - 60) < 3 and q["history"] == [], f"{t} photo, words, place, product and point go to the server: { {k: v for k, v in q.items() if k != 'photo'} }")
    ok("2 bilder kvar" in pg.inner_text("#skCost"), f"{t} the picture is counted: {pg.inner_text('#skCost')}")
    ok(pg.locator(".sk-msg.pic .ai-ba input[type=range]").count() == 1 and pg.locator(".sk-msg.pic [data-sk-buy='plad-ullblandning-havre::0']").count() == 1 and pg.locator(".sk-msg.pic [data-sk-put]").count() >= 1, f"{t} before and after, the thing to buy and more that suits")
    g = pg.evaluate("[...document.querySelectorAll('.sk-msg.pic .sk-prods li')].map((li) => { const t = li.querySelector('b').getBoundingClientRect(), d = (li.querySelector('.sk-do') || li.lastElementChild).getBoundingClientRect(); return t.right <= d.left + 1 || t.bottom <= d.top + 1; })"); ok(g and all(g), f"{t} a name never runs into its buttons: {g}")
    n0 = pg.evaluate("RQ.shop.cartCount()"); pg.locator(".sk-msg.pic .sk-buy").first.click(); pg.wait_for_timeout(500); ok(pg.evaluate("RQ.shop.cartCount()") != n0, f"{t} a thing under the picture can be bought at once"); pg.keyboard.press("Escape"); pg.evaluate("RQ.shop.clearCart()"); pg.wait_for_timeout(500)
    ok(not pg.locator(".sk-msg.pic [data-sk-base]").is_visible(), f"{t} the newest picture is already the one to continue from")
    pg.click(".sk-msg.pic [data-sk-buy]"); ok(pg.evaluate("RQ.shop.cartLines().length") == 1, f"{t} bought from the picture")
    write(pg, "Måla väggen bakom sängen grön"); made(pg, 2); q = pg.evaluate(calls + "[1].b")
    ok(q["history"] == ["Ställ en lampa på nattduksbordet och lägg en pläd på sängen"] and q["point"] is None and q["products"] == [], f"{t} the second picture builds on the first: {q['history']}")
    ok(pg.locator(".sk-msg.pic").nth(1).locator("[data-sk-cmp]").count() == 2, f"{t} compare with the first photo or the one before")
    pg.locator(".sk-msg.pic").nth(1).locator("[data-sk-cmp=prev]").click(); ok(pg.evaluate("(() => { const p = document.querySelectorAll('.sk-msg.pic'); return p[1].querySelector('.before').src === p[0].querySelector('.after').src; })()"), f"{t} the one before is under the line")
    ok(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{t} nothing sticks out")
    with pg.expect_download() as d:
        pg.locator(".sk-msg.pic").nth(0).locator("[data-sk-down]").click()
    ok(d.value.suggested_filename.startswith("rumiq-skapa-"), f"{t} the picture is downloaded")
    with pg.expect_download() as d:
        pg.click("[data-sk-pair]")
    ok("fore-efter" in d.value.suggested_filename, f"{t} before and after in one picture")
    pg.evaluate("() => { window.__shared = null; Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true }); Object.defineProperty(navigator, 'share', { value: async (x) => { window.__shared = x.files.length; }, configurable: true }); }")
    pg.locator(".sk-msg.pic").nth(1).locator("[data-sk-share]").click(); pg.wait_for_function("window.__shared === 1", timeout=5000); ok(True, "shared")
    pg.locator(".sk-msg.pic").nth(0).locator("[data-sk-base]").click(); write(pg, "Lägg till en matta"); made(pg, 3)
    ok(pg.evaluate(calls + "[2].b.history.length") == 1, f"{t} going back to an earlier picture starts a branch from it")
    cost = pg.inner_text("#skCost"); ok("Månadens gratisbilder i Skapa fritt är slut" in cost and "I Mitt rum har du 6 kvar" in cost, f"{t} the free ones are used: {cost}")
    write(pg, "Lägg till gardiner"); pg.wait_for_selector(".sk-up")
    ok(pg.evaluate(calls + ".length") == 3 and "Studio Plus" in pg.inner_text(".sk-up") and "6 bilder kvar" in pg.inner_text(".sk-up"), f"{t} then Studio Plus is offered, and what is left in Mitt rum: {pg.inner_text('.sk-up')[:200]}")
    pg.evaluate("Object.assign(__st, { plan: 'pro', unlimited: true, create_left: null, balance: 100 })")
    write(pg, "Vilken matta passar i ett litet sovrum?"); pg.wait_for_selector("[data-sk-make]")
    ok(pg.evaluate(calls + ".length") == 3, f"{t} a question is answered without a picture")
    pg.click("[data-sk-make]"); made(pg, 4); ok(pg.evaluate(calls + "[3].b.text") == "Vilken matta passar i ett litet sovrum?", f"{t} and can be made into one")
    pg.locator(".sk-msg.pic").nth(3).locator("[data-sk-again]").click(); made(pg, 5); a, z = pg.evaluate(calls + ".slice(-2).map((c) => c.b)"); ok(a["text"] == z["text"] and a["idem"] != z["idem"], f"{t} a new version of the same wish")
    pg.wait_for_timeout(400); pg.goto(B + "#studio"); pg.wait_for_timeout(300); pg.goto(B + "#skapa"); pg.wait_for_timeout(500); ok(pg.locator(".sk-msg.pic").count() == 5, f"{t} the conversation is there when you come back")
    pg.reload(); pg.wait_for_selector(".sk-msg.pic", timeout=15000); pg.wait_for_timeout(400); ok(pg.locator(".sk-msg.pic").count() == 5, f"{t} and after a reload")
    pg.click("[data-sk-rename]"); pg.fill("#skName", "Sovrummet <b>"); pg.press("#skName", "Enter"); pg.wait_for_timeout(300); ok("Sovrummet <b>" in pg.inner_text("#skBar"), f"{t} renamed, as text")
    pg.click("[data-sk-new]"); pg.wait_for_timeout(300); ok(pg.locator(".sk-pl").count() == 5, f"{t} a new project starts from the beginning")
    if w < 1000:
        pg.click(".sk-projs summary")
    pg.click("[data-sk-open]"); pg.wait_for_timeout(500); ok(pg.locator(".sk-msg.pic").count() == 5, f"{t} the old one opens again")
    pg.goto(B + "#mitt-hem"); pg.wait_for_timeout(900)
    if pg.locator("#mh-skapa").count() == 0:
        pg.evaluate("RQ.shop.signIn('kund@example.se', 'Kund', 'email'); RQ.router()"); pg.wait_for_timeout(900)
    ok(pg.locator("#skMine a").count() == 1 and "Sovrummet" in pg.inner_text("#mh-skapa"), f"{t} the project is in the profile")
    pg.evaluate("document.querySelector('[data-mh-tab=rum]').click()"); pg.click("#skMine a"); pg.wait_for_selector(".sk-msg.pic"); ok(True, "opened from the profile")
    if w < 1000:
        pg.click(".sk-projs summary")
    pg.click("[data-sk-del]"); ok(pg.locator("[data-sk-open]").count() == 1, f"{t} removing asks first"); pg.click("[data-sk-del]"); pg.wait_for_timeout(400); ok(pg.locator("[data-sk-open]").count() == 0 and pg.locator(".sk-pl").count() == 5, f"{t} removed")
    ok(not pg.errs, f"{t} no errors: {pg.errs[:3]}")
    c.close()


def edges(b):
    # the picture maker is off: nothing is sent, and it says so
    c, pg = page(b, 390, 844, True); sent = []; pg.on("request", lambda r: "/functions/" in r.url and sent.append(r.url))
    pg.click("[data-sk-sample=uteliv]"); pg.wait_for_selector(".sk-msg.photo"); pg.wait_for_timeout(300); write(pg, "Bygg en pergola med klätterväxter"); pg.wait_for_selector("text=Ingenting har skickats"); ok(not sent and "demo" not in pg.inner_text(".sk").lower(), "off: nothing is sent, and it says so")
    ok(pg.locator(".sk-card .sk-prods li").count() >= 1, "off: things from the shop that suit the idea"); ok(not pg.errs, f"off: no errors {pg.errs[:2]}"); c.close()
    # a guest: photo question, then an account; the wish waits
    c, pg = page(b, 390, 844, True, live={"user": False})
    write(pg, "Måla fasaden röd med vita knutar"); pg.wait_for_selector("text=Har du ett foto?"); pg.click(".sk-card [data-go]"); pg.wait_for_selector(".sk-card a[data-after=skapa]")
    ok(pg.evaluate(calls + ".length") == 0 and pg.locator(".sk-card a[href*='skapa-konto']").count() == 1, "guest: an account is asked for, not before"); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_selector("text=Din önskan väntar"); ok("Måla fasaden röd" in pg.inner_text("#skLog"), "guest: the wish is still there after signing in elsewhere"); pg.evaluate(LIVE, {"ok": 1}); pg.click(".sk-card [data-go]"); made(pg, 1)
    q = pg.evaluate(calls + "[0].b"); ok(q["photo"] is None and q["place"] == "hus", f"without a photo: a new picture of a house {q['place']}"); ok(pg.locator(".sk-msg.pic input[type=range]").count() == 0, "without a photo: nothing to compare with"); c.close()
    # open, but the sign-in service has not answered: never "opens soon"; a guest is asked for an account, a customer to try again
    c, pg = page(b, 390, 844, True, live={"user": False}); pg.evaluate("() => { RQ.auth.mode = 'down'; RQ_CONFIG.auth.preview = false; }"); pg.click("[data-sk-sample=uteliv]"); pg.wait_for_selector(".sk-msg.photo"); pg.wait_for_timeout(300)
    write(pg, "Bygg en pergola"); pg.wait_for_selector(".sk-card a[data-after=skapa]"); ok("öppnar snart" not in pg.inner_text(".sk") and "Med ett gratis konto" in pg.inner_text("#skCost"), f"down: a guest is asked for an account: {pg.inner_text('#skCost')}")
    pg.evaluate("RQ.shop.signIn('kund@example.se', 'Kund', 'email')"); pg.wait_for_timeout(300); write(pg, "Bygg en bänk"); pg.wait_for_selector("text=Ingen kontakt med servern"); ok("öppnar snart" not in pg.inner_text(".sk") and pg.evaluate(calls + ".length") == 0, "down: a customer is asked to try again, nothing is sent"); c.close()
    # what can go wrong
    c, pg = page(b, 1366, 860, live={"ok": 1}); pg.click("[data-sk-place=tomt]"); photo(pg)
    pg.evaluate("window.__err = 'provider_failed'"); write(pg, "Plantera en häck"); pg.wait_for_selector("text=Det gick inte den här gången"); k = pg.evaluate(calls + "[0].b.idem"); pg.evaluate("window.__err = ''"); pg.click(".sk-card [data-go]"); made(pg, 1); ok(pg.evaluate(calls + "[1].b.idem") != k, "a failed picture gets a new key when it is tried again")
    pg.evaluate("window.__wait = 6000"); write(pg, "Lägg en gång"); pg.wait_for_selector("[data-stop]"); ok(pg.locator("#skSend").is_disabled(), "one picture at a time"); pg.wait_for_timeout(200); pg.click("[data-stop]"); pg.wait_for_selector("text=Avbrutet."); k = pg.evaluate(calls + ".slice(-1)[0].b.idem"); pg.evaluate("window.__wait = 100"); pg.click(".sk-card [data-go]"); made(pg, 2); ok(pg.evaluate(calls + ".slice(-1)[0].b.idem") == k, "stopped: the same key, so it is never charged twice")
    pg.evaluate("window.__err = 'not_allowed'"); write(pg, "något otillåtet här"); pg.wait_for_selector("text=Den bilden kan jag inte göra"); ok(pg.locator(".sk-card [data-go]").count() == 0, "not allowed: said plainly")
    pg.evaluate("window.__err = ''"); pg.locator("[data-sk-bad]").first.click(); pg.wait_for_timeout(300); ok(pg.evaluate("__rpc.includes('ai_quality_refund')"), "a picture that went wrong is given back")
    pg.click("[data-sk-shop]"); pg.wait_for_timeout(300); pg.fill("#skFind", "kruka"); ok(pg.locator("#skSheet [data-h]").count() == 1, "the shop can be searched"); pg.click("#skSheet [data-h]"); pg.fill("#skFind", ""); [pg.locator("#skSheet [data-h][aria-pressed=false]").nth(i).click() for i in (0, 0, 0, 0)]; pg.wait_for_timeout(100); ok(pg.locator("#skAtt .sk-a").count() == 4, "at most four things in a picture"); pg.keyboard.press("Escape"); pg.wait_for_timeout(200); ok(not pg.evaluate("document.querySelector('#skSheet').classList.contains('open')"), "Escape closes the sheet")
    pg.click("[data-sk-point]"); pg.wait_for_timeout(200); pg.focus(".sk-stage"); pg.keyboard.press("ArrowLeft"); ok(pg.locator("#skSheet [data-ok]").is_enabled(), "the place can be pointed out with the keyboard"); pg.go_back(); pg.wait_for_timeout(400); ok(pg.locator(".sk-comp").count() == 1 and not pg.evaluate("document.querySelector('#skSheet').classList.contains('open')"), "Back closes the sheet and the page stays")
    pg.evaluate("RQ.skapa.clear()"); pg.wait_for_timeout(300); ok(pg.evaluate("RQ.skapa.count()") == 0, "cleared"); ok(not pg.errs, f"edges: no errors {pg.errs[:2]}")
    ask = pg.evaluate("""() => [["Hur sköter jag linne?", 1], ["Vilken färg passar på huset?", 1], ["Behöver jag bygglov för en altan?", 1], ["hej", 1], ["Kan du måla huset rött?", 0], ["Hur skulle huset se ut i svart?", 0], ["Måla väggen grön", 0], ["Byt golvet till ek", 0], ["Kan du ge mig tips på färger?", 1], ["What colour suits a hall?", 1], ["Paint the house red", 0]].filter(([t, a]) => RQ.skapa.isAsk(t) !== !!a).map((x) => x[0])"""); ok(ask == [], f"questions and wishes are told apart: {ask}")
    kb = pg.evaluate("""() => [["Behöver jag bygglov för en altan?", "bygglov"], ["Vilken färg passar på huset?", "fasad-farg"], ["Hur får jag en lättskött trädgård?", "tradgard-lattskott"], ["Vad är Skapa fritt?", "skapa"], ["Hur skyddar jag uteplatsen från insyn?", "insyn"], ["Vilket trä ska jag välja till altanen?", "altan-tra"], ["Hur gör jag entrén finare?", "entre-ute"]].map(([t, id]) => [t, id, (RQ.stylistAnswer(t) || {}).kb]).filter((x) => x[1] !== x[2])"""); ok(kb == [], f"house and garden are in the knowledge bank: {kb}")
    c.close()


def looks(b):
    for w, h, m in ((320, 640, True), (390, 844, True), (820, 1180, True), (1366, 860, False)):
        for dark in (0, 1):
            c, pg = page(b, w, h, m, init="localStorage.setItem('rumiq-ljus','kvall');" if dark else "", live={"ok": 1}); t = f"{w}{' mörkt' if dark else ''}"
            def axe(where):
                pg.add_script_tag(path=str(AXE)); v = pg.evaluate("axe.run('#view', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((x) => x.id + ': ' + x.nodes.slice(0, 2).map((y) => y.target.join(' ') + ' ' + (y.any[0] ? y.any[0].message.slice(0, 90) : '')).join(' | ')))"); ok(v == [], f"{t} {where} a11y {v}")
            if w in (390, 1366): axe("start")
            pg.click("[data-sk-place=uteplats]"); photo(pg); write(pg, "Lägg trall och ställ in en kruka"); made(pg, 1)
            ok(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{t} nothing sticks out")
            small = pg.evaluate("[...document.querySelectorAll('.sk button, .sk a.btn, .sk summary')].filter((x) => x.offsetParent && x.getBoundingClientRect().height < 24).map((x) => x.className + x.innerText)"); ok(small == [], f"{t} large enough to tap {small}")
            r = pg.evaluate("(() => { const f = document.querySelector('.sk-comp').getBoundingClientRect(); return [f.top, f.bottom, innerHeight, f.left, f.right, innerWidth]; })()"); ok(r[0] > 0 and r[1] <= r[2] + 1 and r[3] >= 0 and r[4] <= r[5], f"{t} the field is in view {r}")
            if w in (390, 1366): axe("result")
            c.close()


def english(b):
    c, pg = page(b, 390, 844, True, init="localStorage.setItem('rumiq-lang', JSON.stringify('en'));", live={}); seen = set()
    LEFT = r"""() => { const out = [], w = document.createTreeWalker(document.querySelector('#view'), NodeFilter.SHOW_TEXT), sheet = document.querySelector('#skSheet.open'); const look = (root) => { const t = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let x; while ((x = t.nextNode())) { const p = x.parentElement; if (!p || p.closest('[translate=no]')) continue; const v = x.nodeValue.trim(); if (/[åäöÅÄÖ]|\b(och|att|bild|bilden|med|kvar|till)\b/i.test(v)) out.push(v); } root.querySelectorAll('[aria-label],[placeholder],[title]').forEach((e) => { if (e.closest('[translate=no]')) return; ['aria-label', 'placeholder', 'title'].forEach((a) => { const v = e.getAttribute(a) || ''; if (/[åäöÅÄÖ]|\b(och|att|bild|bilden|med|kvar|till)\b/i.test(v)) out.push(a + ': ' + v); }); }); }; look(document.querySelector('#view')); if (sheet) look(sheet); return out; }"""
    def look():
        pg.wait_for_timeout(250); seen.update(pg.evaluate(LEFT))
    look()
    for k in ("rum", "hus", "tomt", "uteplats", "fritt"):
        pg.click(f"[data-sk-place={k}]"); look(); pg.click("[data-sk-new]"); pg.wait_for_timeout(150)
    write(pg, "Paint the wall green"); pg.wait_for_selector(".sk-card .sk-file"); look(); pg.set_input_files(".sk-card input", PHOTO); pg.wait_for_selector(".sk-card input[type=checkbox]"); look(); pg.check(".sk-card input[type=checkbox]"); pg.click(".sk-card [data-go]"); made(pg, 1); look()
    pg.click("[data-sk-point]"); look(); pg.keyboard.press("Escape"); pg.click("[data-sk-shop]"); look(); pg.keyboard.press("Escape"); write(pg, "Add a lamp"); made(pg, 2); look(); pg.evaluate("__st.create_left = 0"); write(pg, "Add a rug"); pg.wait_for_selector(".sk-up"); look()
    write(pg, "hi"); pg.wait_for_timeout(500); look()
    for r in ("studio", "studio-plus", "juridik-villkor", "juridik-integritet"):
        pg.goto(B + "#" + r); pg.wait_for_timeout(500); seen.update(x for x in pg.evaluate(LEFT) if re.search("Skapa fritt|trädgård|fasad", x))
    names = [x for x in seen if re.search(r'\b(in|with) (ceramic|wood)', x)]; seen -= set(names)  # a product's own name (Glöd, Ö ...)
    ok(not seen, f"English: nothing left in Swedish {sorted(seen)[:12]}"); c.close()


def ways(b):
    c, pg = page(b, 390, 844, True)
    for r, sel in (("studio", ".st-big[href*=skapa]"), ("studio-plus", "#view")):
        pg.goto(B + "#" + r); pg.wait_for_timeout(700); ok("Skapa fritt" in pg.inner_text(sel), f"{r} tells of Skapa fritt")
    ok(pg.locator("#mnav a[href*='skapa/'], #mnav a[href='#skapa']").count() >= 1 and pg.locator("footer.site a[href*='skapa/'], footer.site a[href='#skapa']").count() >= 1, "in the menu and the footer")
    pg.goto(B + "#studio"); pg.click(".st-big[href*=skapa]"); pg.wait_for_selector(".sk-pl"); ok("Skapa fritt" in pg.title(), "the title is the page's"); c.close()


def run(job):
    with sync_playwright() as p:
        b = p.chromium.launch()
        try:
            job(b)
        except Exception as e:
            ok(False, f"{getattr(job, '__name__', 'flow')} stopped: {str(e)[:500]}")
        b.close()


with ThreadPoolExecutor(3) as ex:
    list(ex.map(run, [lambda b: flow(b, 390, 844, True), lambda b: flow(b, 1366, 860, False), edges, looks, english, ways]))
print(f"{n[0] - len(fails)}/{n[0]} ok")
sys.exit(1 if fails else 0)
