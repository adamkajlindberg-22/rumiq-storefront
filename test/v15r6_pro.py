#!/usr/bin/env python3
"""Studio Pro and ten free pictures (founder 10 dec: "ge 10 gratis bilder i månaden och skapa också ett till abonnemang
som studio plus fast ett konto utan begränsningar på antalet genereringar ... 499kr per månad").
1 config.js holds the numbers; the page Studio Plus shows three plans (Gratis, Studio Plus, Studio Pro) and reads them
  from config; the paid plans come first on a phone; nothing sticks out sideways;
2 each paid plan has its own box: consent first, then the checkout is asked for exactly that plan;
3 a customer with Studio Pro: no count anywhere ("Ingen månadsgräns för bilder"), the day's ceiling said plainly when it
  is reached, the account panel with Hantera abonnemang and the withdrawal counted by time;
4 a customer with Studio Plus still sees a count, and is shown Studio Pro when the period's pictures are used;
5 the page is in English too.
The AI server is mocked in the page. Run after `python3 tools/build.py`:  python3 test/v15r6_pro.py"""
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
SAMPLE = """async (r) => { const im = new Image(); await new Promise((ok) => { im.onload = ok; im.src = 'assets/img/rum/' + r + '-1600.webp'; });
  await RQ.room.saveImage(im, { sample: true, map: r, type: r, name: r }); }"""
FREE = "{ signed_in: true, consent: true, plan: 'free', plan_name: 'Gratis', free_play: false, unlimited: false, balance: 10, daily_used: 0, daily_cap: 10, quality_left: 3, period_end: '2026-12-31T23:00:00Z' }"
PLUS = "{ signed_in: true, consent: true, plan: 'plus', plan_name: 'Studio Plus', free_play: true, unlimited: false, monthly_images: 50, balance: 37, daily_used: 2, daily_cap: 30, quality_left: 3, sub_status: 'active', period_end: '2027-01-06T10:00:00Z', withdraw_until: '2099-01-01T00:00:00Z' }"
PRO = "{ signed_in: true, consent: true, plan: 'pro', plan_name: 'Studio Pro', free_play: true, unlimited: true, monthly_images: 0, balance: 79, daily_used: 21, daily_cap: 100, quality_left: 0, sub_status: 'active', period_end: '2027-01-06T10:00:00Z', withdraw_until: '2099-01-01T00:00:00Z' }"
# the AI server, mocked in the page: the status the test sets, and the functions answered with plain JSON
LIVE = r"""(st) => {
  const A = RQ.auth; RQ_CONFIG.studio.aiLive = true; A.mode = 'supabase'; A.start = async () => {}; A.token = async () => 'tok';
  window.__st = st;
  A.client = () => ({ rpc: async (name) => name === 'ai_status' ? { data: window.__st } : { data: null } });
  A.server = async () => ({ ...A.client(), auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } });
  RQ_CONFIG.auth.preview = false; window.__calls = [];
  const real = window.__realFetch || (window.__realFetch = window.fetch);
  window.fetch = async (url, init) => {
    url = String(url); if (!url.includes('/functions/v1/')) return real(url, init);
    const body = JSON.parse(init.body || '{}'); __calls.push({ fn: url.split('/functions/v1/')[1], body });
    const j = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.endsWith('/stripe-checkout')) return j({ url: location.href.split('#')[0] + '#studio-plus' });
    if (url.endsWith('/ai-withdraw')) return j(body.confirm ? { refund_ore: 44900, used: 0 } : { quote: window.__quote });
    return j({ ok: true });
  };
}"""
PLANS = """[...document.querySelectorAll('.sp-plan')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.classList.contains('pro') ? 'pro' : e.classList.contains('plus') ? 'plus' : 'free')"""
WIDE = "document.documentElement.scrollWidth - document.documentElement.clientWidth"
VIEW = "document.getElementById('view').innerText"
SHEET = "(document.getElementById('aiTitle') ? document.getElementById('aiTitle').parentNode.innerText : '')"


def ctx_for(b, w, h, mobile, init=""):
    kw = dict(viewport={"width": w, "height": h})
    if mobile:
        kw.update(device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=UA)
    ctx = b.new_context(**kw)
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    ctx.add_init_script("try { localStorage.setItem('rumiq-consent', JSON.stringify({ stats: false, at: '2026-12-10' })); } catch (e) {}" + init)
    return ctx


def new_page(ctx):
    pg = ctx.new_page(); pg.set_default_timeout(9000); pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    return pg


def live(pg, status, route="studio-plus"):
    """signed in, the AI server answering with this status, on this page"""
    pg.evaluate("RQ.shop.customer() || RQ.shop.signIn('test@example.com', 'Test', 'email')")
    pg.evaluate("(" + LIVE + ")(" + status + ")")
    pg.evaluate("RQ.ai.status(true)"); pg.evaluate(f"location.hash = '#{route}'"); pg.wait_for_timeout(300)
    pg.evaluate("RQ.router()"); pg.wait_for_timeout(900)  # the page may already be on this route (opened by its own address): draw it again with the new status


with sync_playwright() as p:
    b = p.chromium.launch()

    # ------------------------------------------------------------ 1 the numbers and the page
    cfg = (ROOT / "assets/js/config.js").read_text(encoding="utf-8"); ai = (ROOT / "assets/js/ai.js").read_text(encoding="utf-8")
    ok(re.search(r"studio: \{ freeImages: 10, plusImages: 50, plusPrice: 99, proPrice: 499, dailyFree: 10, dailyPlus: 30, dailyPro: 100,", cfg), "[config] ten free pictures, Studio Pro at 499 kr with a ceiling of 100 a day")
    ok(not re.search(r"PRO_PRICE = 499|PRO_DAILY = 100|499 kr|100 bilder per dygn", ai), "[config] ai.js types no Studio Pro number into its texts")
    for W, Hh, mob in ((390, 844, True), (360, 740, True), (1440, 900, False)):
        tag = f"[page {W}]"
        ctx = ctx_for(b, W, Hh, mob); pg = new_page(ctx)
        pg.goto(BASE + "studio-plus/"); pg.wait_for_timeout(1800)
        txt = pg.evaluate(VIEW)
        ok(pg.evaluate("document.querySelectorAll('.sp-plan').length") == 3, f"{tag} three plans")
        ok("10 AI-bilder i månaden" in txt and "50 AI-bilder i månaden" in txt and "Ingen månadsgräns för AI-bilder" in txt and "Upp till 100 bilder per dygn" in txt, f"{tag} each plan says what it gives")
        ok(re.search(r"99 kr\s*/ månad", txt) and re.search(r"499 kr\s*/ månad", txt), f"{tag} both prices show")
        ok("obegränsat" not in txt.lower(), f"{tag} nothing is called unlimited: the day's ceiling is said beside it")
        order = pg.evaluate(PLANS)
        ok(order == (["plus", "pro", "free"] if mob else ["free", "plus", "pro"]), f"{tag} the paid plans come first on a phone: {order}")
        ok(pg.evaluate(WIDE) <= 0, f"{tag} nothing sticks out sideways: {pg.evaluate(WIDE)}")
        ok(pg.evaluate("[...document.querySelectorAll('.sp-plan')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.width >= 250; })"), f"{tag} every plan card is whole and wide enough to read")
        ok("ingen månadsgräns, upp till 100 bilder per dygn" in pg.evaluate("document.getElementById('view').textContent") and "Med Studio Pro räknas den del av månaden som har gått." in pg.evaluate("document.getElementById('view').textContent"), f"{tag} the questions tell about Studio Pro")
        ok(not pg.errs, f"{tag} no page errors: {pg.errs[:2]}")
        ctx.close()
    # the founder's numbers changed in config.js show on the page and in the terms
    ctx = ctx_for(b, 1440, 900, False, "Object.defineProperty(window, 'RQ_CONFIG', { configurable: true, get() { return this.__c; }, set(v) { if (v && v.studio) { v.studio.proPrice = 599; v.studio.dailyPro = 150; v.studio.freeImages = 12; } this.__c = v; } });")
    pg = new_page(ctx); pg.goto(BASE + "#studio-plus"); pg.wait_for_timeout(1500)
    txt = pg.evaluate(VIEW)
    ok(re.search(r"599 kr\s*/ månad", txt) and "Upp till 150 bilder per dygn" in txt and "12 AI-bilder i månaden" in txt, "[config] the Studio Plus page shows Studio Pro's numbers from config")
    pg.evaluate("location.hash = '#juridik-villkor'"); pg.wait_for_timeout(900)
    txt = pg.evaluate("document.getElementById('view').textContent")
    ok("Studio Pro kostar 599 kr per månad inklusive moms" in txt and "ett tak på 150 bilder per dygn" in txt and "får du 12 AI-bilder per kalendermånad" in txt and "För Studio Pro räknas den använda delen" in txt, "[config] the terms tell Studio Pro's price, ceiling and withdrawal")
    ctx.close()

    # ------------------------------------------------------------ 2 buying: one box per plan, the checkout gets the plan
    for W, Hh, mob in ((390, 844, True), (1440, 900, False)):
        tag = f"[buy {W}]"
        ctx = ctx_for(b, W, Hh, mob); pg = new_page(ctx); pg.goto(BASE); pg.wait_for_timeout(600)
        live(pg, FREE)
        ok(pg.evaluate("!!document.getElementById('spGo') && !!document.getElementById('spGoPro') && !document.getElementById('spOk').checked && !document.getElementById('spOkPro').checked"), f"{tag} both plans have their own consent, not ticked for you")
        pg.click("#spGoPro"); pg.wait_for_timeout(200)
        ok(pg.evaluate("__calls.length === 0 && document.activeElement.id === 'spOkPro' && document.getElementById('spOkPro').getAttribute('aria-invalid') === 'true' && /Kryssa i rutan/.test(document.getElementById('spMsgPro').textContent)"), f"{tag} pressed without the consent: nothing is bought, and it says what is missing")
        ok(pg.evaluate("document.getElementById('spGo').innerText.trim()") == "Teckna Studio Plus" and pg.evaluate("document.getElementById('spGoPro').innerText.trim()") == "Teckna Studio Pro", f"{tag} each button names its plan")
        ok("Starta Studio Pro direkt." in pg.evaluate("document.getElementById('spBuyPro').innerText"), f"{tag} Studio Pro's consent names Studio Pro")
        pg.check("#spOkPro"); pg.wait_for_timeout(100)
        ok(pg.evaluate("!document.getElementById('spOkPro').hasAttribute('aria-invalid') && !/Kryssa/.test(document.getElementById('spMsgPro').textContent) && !document.getElementById('spOk').checked"), f"{tag} the consent for Studio Pro clears its message and leaves Studio Plus alone")
        pg.click("#spGoPro"); pg.wait_for_timeout(500)
        calls = pg.evaluate("__calls")
        ok(len(calls) == 1 and calls[0]["fn"] == "stripe-checkout" and calls[0]["body"] == {"consent": True, "plan": "pro"}, f"{tag} the checkout is asked for Studio Pro: {calls}")
        pg.evaluate("__calls.length = 0"); pg.evaluate("RQ.router()"); pg.wait_for_timeout(900)
        pg.check("#spOk"); pg.click("#spGo"); pg.wait_for_timeout(500)
        calls = pg.evaluate("__calls")
        ok(len(calls) == 1 and calls[0]["body"] == {"consent": True, "plan": "plus"}, f"{tag} the checkout is asked for Studio Plus: {calls}")
        ok(not pg.errs, f"{tag} no page errors: {pg.errs[:2]}")
        ctx.close()

    # ------------------------------------------------------------ 3 a customer with Studio Pro
    for W, Hh, mob in ((390, 844, True), (1440, 900, False)):
        tag = f"[pro {W}]"
        ctx = ctx_for(b, W, Hh, mob); pg = new_page(ctx); pg.goto(BASE); pg.wait_for_timeout(600)
        live(pg, PRO)
        pro, plus = pg.evaluate("document.getElementById('spBuyPro').innerText"), pg.evaluate("document.getElementById('spBuy').innerText")
        ok("Du har Studio Pro. Ingen månadsgräns för bilder." in pro and "Hantera i Min profil" in pro and not pg.evaluate("!!document.getElementById('spGoPro')"), f"{tag} the Pro box says you have it, with no count: {pro!r}")
        ok("Du har Studio Pro. Byt abonnemang under Min profil." in plus and not pg.evaluate("!!document.getElementById('spGo')"), f"{tag} the Plus box cannot be bought on top: {plus!r}")
        live(pg, PRO, "studio-plus-tack")
        ok("Tack! Studio Pro är igång." in pg.evaluate("document.getElementById('spThanks').innerText"), f"{tag} the thank-you names Studio Pro")
        # the account panel
        pg.evaluate("document.getElementById('view').insertAdjacentHTML('beforeend', '<div data-ai-account id=\"tAcc\"></div>'); RQ.ai.hydrate()"); pg.wait_for_timeout(500)
        acc = pg.evaluate("document.getElementById('tAcc').innerText")
        ok("STUDIO PRO" in acc.upper() and "Ingen månadsgräns för bilder" in acc and "Förnyas" in acc and "bilder kvar" not in acc, f"{tag} the account shows Studio Pro without a count: {acc!r}")
        ok(pg.evaluate("!!document.querySelector('#tAcc #aiPortal') && !!document.querySelector('#tAcc #aiWithdraw')"), f"{tag} Hantera abonnemang and Ångra inom 14 dagar are there")
        pg.evaluate("window.__quote = { eligible: true, used: 5, unlimited: true, plan: 'pro', monthly_images: 0, refund_ore: 44900 }"); pg.click("#tAcc #aiWithdraw"); pg.wait_for_timeout(400)
        msg = pg.evaluate("document.getElementById('aiAcctMsg').innerText")
        ok(msg == "Du får tillbaka 449 kr för den tid som är kvar av perioden, och abonnemanget avslutas direkt.", f"{tag} the withdrawal is counted by time, not by pictures: {msg!r}")
        # the AI sheet: no count while there is room today, the day's ceiling when it is reached
        pg.evaluate("location.hash = '#mitt-rum'"); pg.wait_for_timeout(700); pg.evaluate(SAMPLE, "vardagsrum"); pg.wait_for_timeout(300)
        pg.evaluate("RQ.openAI()"); pg.wait_for_timeout(1200)
        sheet = pg.evaluate(SHEET)
        ok("INGEN MÅNADSGRÄNS FÖR BILDER" in sheet.upper() and "Gör bilden verklig." in sheet and "bilder kvar" not in sheet, f"{tag} the AI sheet shows no count for Studio Pro: {sheet[:80]!r}")
        ok(pg.evaluate("document.querySelectorAll('.ai-edits .chip').length") > 0, f"{tag} wall colour, floor, light and style are open to Studio Pro")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        pg.evaluate("__st.balance = 0; __st.daily_used = 100; RQ.ai.status(true)"); pg.wait_for_timeout(200); pg.evaluate("RQ.openAI()"); pg.wait_for_timeout(1000)
        sheet = pg.evaluate(SHEET)
        ok("Du har nått dagens tak." in sheet and "ett tak på 100 bilder per dygn" in sheet and "Stäng" in sheet and "Se Studio" not in sheet, f"{tag} at the day's ceiling the sheet says so, and sells nothing: {sheet!r}")
        ok(pg.evaluate(WIDE) <= 0 and not pg.errs, f"{tag} nothing sticks out, no page errors: {pg.errs[:2]}")
        ctx.close()

    # ------------------------------------------------------------ 4 a customer with Studio Plus
    ctx = ctx_for(b, 390, 844, True); pg = new_page(ctx); pg.goto(BASE); pg.wait_for_timeout(600)
    live(pg, PLUS)
    pro, plus = pg.evaluate("document.getElementById('spBuyPro').innerText"), pg.evaluate("document.getElementById('spBuy').innerText")
    ok("Du har Studio Plus. 37 bilder kvar i Studio Plus." in plus and "Du har Studio Plus. Byt abonnemang under Min profil." in pro, f"[plus] Studio Plus keeps its count, and Studio Pro points to the account: {plus!r} / {pro!r}")
    pg.evaluate("document.getElementById('view').insertAdjacentHTML('beforeend', '<div data-ai-account id=\"tAcc\"></div>'); RQ.ai.hydrate()"); pg.wait_for_timeout(500)
    acc = pg.evaluate("document.getElementById('tAcc').innerText")
    ok("STUDIO PLUS" in acc.upper() and "37 bilder kvar i Studio Plus" in acc and pg.evaluate("!!document.querySelector('#tAcc #aiPortal')"), f"[plus] the account shows Studio Plus and its count: {acc!r}")
    pg.evaluate("window.__quote = { eligible: true, used: 5, unlimited: false, plan: 'plus', monthly_images: 50, refund_ore: 8900 }"); pg.click("#tAcc #aiWithdraw"); pg.wait_for_timeout(400)
    msg = pg.evaluate("document.getElementById('aiAcctMsg').innerText")
    ok(msg == "Du har använt 5 av 50 bilder. Du får tillbaka 89 kr, och abonnemanget avslutas direkt.", f"[plus] the withdrawal is counted by pictures: {msg!r}")
    pg.evaluate("location.hash = '#mitt-rum'"); pg.wait_for_timeout(700); pg.evaluate(SAMPLE, "vardagsrum"); pg.wait_for_timeout(300)
    pg.evaluate("__st.balance = 0; RQ.ai.status(true)"); pg.wait_for_timeout(200); pg.evaluate("RQ.openAI()"); pg.wait_for_timeout(1000)
    sheet = pg.evaluate(SHEET)
    ok("Du har använt periodens bilder." in sheet and "Med Studio Pro finns ingen månadsgräns." in sheet and "Se Studio Pro · 499 kr/mån" in sheet and "Stäng" in sheet, f"[plus] out of the period's pictures: Studio Pro is shown: {sheet!r}")
    ok(not pg.errs, f"[plus] no page errors: {pg.errs[:2]}")
    ctx.close()
    # the free plan, out of pictures: Studio Plus as before
    ctx = ctx_for(b, 390, 844, True); pg = new_page(ctx); pg.goto(BASE); pg.wait_for_timeout(600)
    live(pg, FREE, "mitt-rum"); pg.evaluate(SAMPLE, "vardagsrum"); pg.wait_for_timeout(300)
    pg.evaluate("RQ.openAI()"); pg.wait_for_timeout(1200)
    ok("10 BILDER KVAR DEN HÄR MÅNADEN" in pg.evaluate(SHEET).upper(), f"[free] ten pictures to begin with: {pg.evaluate(SHEET)[:60]!r}")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    pg.evaluate("__st.balance = 0; RQ.ai.status(true)"); pg.wait_for_timeout(200); pg.evaluate("RQ.openAI()"); pg.wait_for_timeout(1000)
    sheet = pg.evaluate(SHEET)
    ok("Du har använt månadens gratisbilder." in sheet and "Se Studio Plus · 99 kr/mån" in sheet and "Studio Pro" not in sheet, f"[free] out of free pictures: Studio Plus as before: {sheet!r}")
    ctx.close()

    # ------------------------------------------------------------ 5 English
    sv = lambda t: [x for x in re.split(r"\n+", t) if re.search(r"[åäöÅÄÖ]", x)]
    ctx = ctx_for(b, 1440, 900, False, "try { localStorage.setItem('rumiq-lang', JSON.stringify('en')); } catch (e) {}"); pg = new_page(ctx)
    pg.goto(BASE + "#studio-plus"); pg.wait_for_timeout(2300)
    txt = pg.evaluate(VIEW); left = sv(txt)
    ok(not left and "No monthly limit on AI images" in txt and "Up to 100 pictures a day" in txt, f"[en] the page with Studio Pro is in English: {left[:4]}")
    live(pg, FREE); pg.wait_for_timeout(600)
    txt = pg.evaluate(VIEW); left = sv(txt)
    ok(not left and "Subscribe to Studio Pro" in txt and "Start Studio Pro now." in txt, f"[en] the buy boxes are in English: {left[:4]}")
    live(pg, PRO); pg.wait_for_timeout(600)
    txt = pg.evaluate(VIEW); left = sv(txt)
    ok(not left and "You have Studio Pro. No monthly limit on pictures." in txt and "You have Studio Pro. Change subscription under My profile." in txt, f"[en] a Studio Pro customer reads English: {left[:4]}")
    pg.evaluate("location.hash = '#juridik-villkor'"); pg.wait_for_timeout(1200)
    txt = pg.evaluate(VIEW)
    ok("Studio Pro costs 499 kr per month including VAT" in txt and "For Studio Pro the part used is instead counted" in txt, "[en] the terms about Studio Pro are in English")
    ctx.close()
    b.close()

print(f"{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
