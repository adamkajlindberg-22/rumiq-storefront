#!/usr/bin/env python3
"""Alla kontolägen (sista kontrollen, 26 dec): vad kunden ser om abonnemang och bilder när kortet har nekats, bilderna är slut,
abonnemanget är uppsagt, servern inte svarar, och när en bild inte blev av. Servern är låtsad.
Kör efter bygget:  python3 test/kontolagen.py"""
import http.server, re, socketserver, sys, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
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

FREE = dict(plan="free", balance=10, create_left=3)
PLUS = dict(plan="plus", plan_name="Studio Plus", balance=12, sub_status="active", free_play=True)
PRO = dict(plan="pro", plan_name="Studio Pro", balance=0, unlimited=True, sub_status="active", free_play=True, daily_cap=100)
BAD = r"undefined|\bNaN\b|\[object|Invalid Date|Infinity|\{\d\}"
# name: (the server's answer, in the plan box, not in the plan box, in Skapa fritt)
STATES = {
    "gratis slut": ({**FREE, "balance": 0, "create_left": 0}, ["Inga bilder kvar den här månaden", "Nya bilder", "Välj Studio Plus"], ["\n0 bilder", "gick inte igenom"], "Inga bilder kvar"),
    "bara Mitt rum kvar": ({**FREE, "balance": 6, "create_left": 0}, ["6 bilder kvar"], ["gick inte igenom"], "I Mitt rum har du 6 kvar"),
    "plus": (PLUS, ["12 bilder kvar i Studio Plus", "Förnyas", "Hantera abonnemang"], ["gick inte igenom", "Uppdatera kortet"], "12 bilder kvar"),
    "plus slut": ({**PLUS, "balance": 0}, ["Inga bilder kvar i Studio Plus", "Förnyas"], ["\n0 bilder"], "Inga bilder kvar"),
    "kortet nekat": ({**PLUS, "sub_status": "past_due"}, ["Betalningen gick inte igenom.", "Uppdatera kortet", "12 bilder kvar"], ["Förnyas", "Hantera abonnemang"], "12 bilder kvar"),
    "nekat och slut": ({**FREE, "sub_status": "unpaid"}, ["Betalningen gick inte igenom."], ["Välj Studio Plus"], ""),
    "uppsagt": ({**PLUS, "sub_status": "canceled"}, ["Gäller till"], ["Förnyas", "gick inte igenom"], ""),
    "uppsagt i Stripe": ({**PLUS, "ends_at": "2027-01-14T00:00:00Z"}, ["Gäller till 14 januari 2027", "Du har sagt upp abonnemanget", "Hantera abonnemang"], ["Förnyas", "gick inte igenom"], ""),
    "pro": (PRO, ["Ingen månadsgräns"], ["bilder kvar"], ""),
    "servern svarar inte": (None, ["Vi når inte ditt abonnemang just nu.", "Försök igen"], ["Gratis"], ""),
}
LIVE = r"""(o) => { const A = RQ.auth, C = RQ_CONFIG.studio; C.aiLive = true; C.createLive = true; RQ_CONFIG.auth.preview = false; A.mode = 'supabase'; A.start = async () => {}; A.token = async () => 'tok';
  const st = o && Object.assign({ signed_in: true, consent: true, free_play: false, unlimited: false, daily_used: 0, daily_cap: 10, quality_left: 3, period_end: '2027-01-14T00:00:00Z' }, o);
  A.client = () => ({ rpc: async (n) => n === 'ai_status' ? (o ? { data: { ...st } } : { error: { message: 'network' } }) : { data: null } });
  A.server = async () => ({ ...A.client(), auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } });
  window.__calls = []; const real = window.fetch;
  window.fetch = async (u, i) => { if (!String(u).includes('/functions/v1/')) return real(u, i); __calls.push({ u: String(u), b: JSON.parse((i && i.body) || '{}') }); return new Response(JSON.stringify({ error: window.__err || 'server_error' }), { status: 400 }); };
  RQ.shop.signIn('kund@example.se', 'Anna Berg', 'email'); }"""


def page(b, live, init="", w=390, h=844):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, locale="sv-SE", reduced_motion="reduce")
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));" + init + "}catch(e){}")
    pg = c.new_page(); pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.goto(B + "faq/"); pg.wait_for_function("!!(window.RQ && RQ.auth && RQ.shop && RQ.shop.signIn)", timeout=15000); pg.wait_for_timeout(300)
    pg.evaluate(LIVE, live)
    return c, pg


def box(pg, want):
    pg.evaluate("location.hash = '#mitt-hem'"); pg.wait_for_selector("[data-mh-tab=abo]", timeout=15000); pg.click("[data-mh-tab=abo]")
    try:
        pg.wait_for_function("(t) => (document.querySelector('[data-ai-account]')?.innerText || '').includes(t)", arg=want, timeout=6000)
    except Exception:
        pass
    return pg.evaluate("document.querySelector('[data-ai-account]')?.innerText || ''")


def states(part):
    def go(b):
        for name, (live, yes, no, create) in list(STATES.items())[part::3]:
            c, pg = page(b, live); t = box(pg, yes[0])
            for x in yes:
                ok(x in t, f"[{name}] the plan box says {x!r}: {t[:160]!r}")
            for x in no:
                ok(x not in t, f"[{name}] the plan box does not say {x!r}")
            for r in ("studio-plus", "skapa", "mitt-rum"):
                pg.evaluate("(r) => location.hash = '#' + r", r); pg.wait_for_timeout(700); s = pg.evaluate("document.body.innerText"); m = re.search(BAD, s)
                ok(not m, f"[{name}] {r}: no broken text {m and s[max(0, m.start() - 40):m.end() + 20]!r}")
                if r == "skapa" and create:
                    ok(create in s, f"[{name}] Skapa fritt says {create!r}")
            ok(not pg.errs, f"[{name}] no script errors {pg.errs[:2]}"); c.close()
    return go


def card(b):
    """the way out of a refused card: the button opens the same page as Hantera abonnemang, in English too, and nothing sticks out"""
    c, pg = page(b, {**PLUS, "sub_status": "past_due"}); box(pg, "Betalningen"); pg.click("#aiPortal"); pg.wait_for_timeout(300)
    ok(pg.evaluate("__calls.some((x) => /stripe-portal/.test(x.u))"), "[kort] Uppdatera kortet goes to the payment page")
    ok(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "[kort] nothing sticks out"); c.close()
    c, pg = page(b, {**PLUS, "sub_status": "past_due"}, "localStorage.setItem('rumiq-lang', JSON.stringify('en'));"); t = box(pg, "The payment")
    ok("The payment did not go through." in t and "Update card" in t and "Betalningen" not in t, f"[kort] in English: {t[:200]!r}"); c.close()


def again(b):
    """a picture that failed: Försök igen is there, and the new try has a key of its own (the server remembers a failed one)"""
    for err, same in (("provider_failed", False), ("server_error", True)):
        c, pg = page(b, PLUS); pg.evaluate("location.hash = '#mitt-rum'"); pg.wait_for_selector("[data-room-sample-now]", timeout=15000); pg.click("[data-room-sample-now]"); pg.wait_for_timeout(900)
        pg.evaluate("(e) => { window.__err = e; ['strand-jutematta', 'lysa-keramiklampa'].forEach((x) => RQ.room.add(x, true)); RQ.shop.store.set('rumiq-ai-ok', 'x'); }", err); pg.wait_for_timeout(500)
        pg.evaluate("document.dispatchEvent(new CustomEvent('rq-place-create', { cancelable: true }))"); pg.wait_for_timeout(800)
        if pg.locator(".ai-check input:visible").count():
            pg.check(".ai-check input:visible"); pg.locator("dialog[open] .btn:visible").first.click()
        pg.wait_for_selector("#aiSame", timeout=20000); pg.click("#aiSame"); pg.wait_for_function("__calls.filter((x) => /generate/.test(x.u)).length === 2", timeout=20000)
        k = pg.evaluate("__calls.filter((x) => /generate/.test(x.u)).map((x) => x.b.idem)")
        ok((k[0] == k[1]) is same, f"[{err}] the next try {'keeps' if same else 'changes'} its key: {k}"); ok(not pg.errs, f"[{err}] no script errors {pg.errs[:2]}"); c.close()


def paused(b):
    """the picture service is down (its balance is out): said as it is, and no Försök igen that cannot help"""
    c, pg = page(b, PLUS); pg.evaluate("location.hash = '#mitt-rum'"); pg.wait_for_selector("[data-room-sample-now]", timeout=15000); pg.click("[data-room-sample-now]"); pg.wait_for_timeout(900)
    pg.evaluate("(() => { window.__err = 'paused'; ['strand-jutematta', 'lysa-keramiklampa'].forEach((x) => RQ.room.add(x, true)); RQ.shop.store.set('rumiq-ai-ok', 'x'); })()"); pg.wait_for_timeout(500)
    pg.evaluate("document.dispatchEvent(new CustomEvent('rq-place-create', { cancelable: true }))"); pg.wait_for_selector("#aiBack", timeout=20000); t = pg.inner_text(".ai-pad:visible")
    ok("pausad en stund" in t and "Ingen bild har dragits" in t and pg.locator("#aiSame").count() == 0, f"[paus] {t[:200]!r}"); ok(not pg.errs, f"[paus] no script errors {pg.errs[:2]}"); c.close()


def gratis_slut(b):
    """the free pictures' own limit is reached: nothing was taken, and the way on is Studio Plus, in both tools and in English"""
    for lang, a, z in (("sv", "Gratisbilderna är slut för tillfället", "Se Studio Plus"), ("en", "The free images are used up for now", "See Studio Plus")):
        c, pg = page(b, FREE, f"localStorage.setItem('rumiq-lang', JSON.stringify('{lang}'));"); pg.evaluate("location.hash = '#mitt-rum'"); pg.wait_for_selector("[data-room-sample-now]", timeout=15000); pg.click("[data-room-sample-now]"); pg.wait_for_timeout(900)
        pg.evaluate("(() => { window.__err = 'free_cap'; ['strand-jutematta', 'lysa-keramiklampa'].forEach((x) => RQ.room.add(x, true)); RQ.shop.store.set('rumiq-ai-ok', 'x'); })()"); pg.wait_for_timeout(500)
        pg.evaluate("document.dispatchEvent(new CustomEvent('rq-place-create', { cancelable: true }))"); pg.wait_for_selector("#aiBack", timeout=20000); t = pg.inner_text(".ai-pad:visible")
        ok(a in t and z in t and pg.locator("#aiSame").count() == 0, f"[gratis slut {lang}] {t[:260]!r}")
        pg.locator(".ai-pad a[href*='studio-plus']").click(); pg.wait_for_timeout(700); ok(pg.evaluate("RQ.currentRoute()") == "studio-plus", f"[gratis slut {lang}] the button leads to Studio Plus"); ok(not pg.errs, f"[gratis slut {lang}] no script errors {pg.errs[:2]}"); c.close()


def leave(b):
    """the account can't be deleted under a subscription that goes on being paid for, and never when we do not know"""
    for name, live, want, armed in (("plus", PLUS, "Säg upp det först", False), ("kortet nekat", {**FREE, "sub_status": "past_due"}, "Säg upp det först", False), ("servern svarar inte", None, "inget är borttaget", False),
                                    ("uppsagt", {**PLUS, "ends_at": "2027-01-14T00:00:00Z"}, "Det går inte att ångra", True), ("gratis", FREE, "Det går inte att ångra", True)):
        c, pg = page(b, live); pg.evaluate("RQ.auth.deleteAccount = async () => { window.__gone = 1; }; location.hash = '#mitt-hem'"); pg.wait_for_selector("[data-mh-tab=konto]", timeout=15000); pg.click("[data-mh-tab=konto]")
        pg.click("#wipe"); pg.wait_for_function("(t) => document.querySelector('#wipeStatus').innerText.includes(t)", arg=want, timeout=8000)
        ok(("Tryck igen" in pg.inner_text("#wipe")) is armed, f"[ta bort konto, {name}] {'one more press deletes' if armed else 'the button is not armed'}: {pg.inner_text('#wipe')!r}")
        if not armed:
            pg.click("#wipe"); pg.wait_for_timeout(400)
        ok(not pg.evaluate("!!window.__gone"), f"[ta bort konto, {name}] nothing is deleted yet")
        if name == "plus":
            pg.click("#wipePlan"); pg.wait_for_timeout(300); ok(pg.evaluate("__calls.some((x) => /stripe-portal/.test(x.u))"), "[ta bort konto] the button opens the page where it is cancelled")
        if armed:
            pg.click("#wipe"); pg.wait_for_function("!!window.__gone", timeout=8000); ok(True, f"[ta bort konto, {name}] the second press deletes")
        ok(not pg.errs, f"[ta bort konto, {name}] no script errors {pg.errs[:2]}"); c.close()


def small(b):
    """the search field's words fit a small phone"""
    c, pg = page(b, PLUS, w=320, h=640); pg.evaluate("RQ.openSearch()"); pg.wait_for_timeout(400)
    ok(pg.evaluate("(() => { const i = document.querySelector('#searchInput'), s = getComputedStyle(i), x = document.createElement('canvas').getContext('2d'); x.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; x.letterSpacing = s.letterSpacing; return x.measureText(i.placeholder).width <= i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1; })()"), "[sök] the words fit at 320"); c.close()


def run(f):
    with sync_playwright() as p:
        b = p.chromium.launch()
        try:
            f(b)
        except Exception as e:
            ok(False, f"{getattr(f, '__name__', f)}: {str(e)[:300]}")
        b.close()


with ThreadPoolExecutor(3) as ex:
    list(ex.map(run, [states(0), states(1), states(2), card, again, paused, gratis_slut, small, leave]))
print(f"{n[0] - len(fails)}/{n[0]} ok")
sys.exit(1 if fails else 0)
