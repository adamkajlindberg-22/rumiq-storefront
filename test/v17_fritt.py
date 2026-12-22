"""Founder 22 dec: the wow comes before the account. Hearts without an account, the page with what a guest has saved, the
house in the header (the room tool for a guest, your page when signed in), and the short Svep result."""
import threading, http.server, socketserver, pathlib, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
n = 0; fails = []
def ok(c, name):
    global n; n += 1
    if not c: fails.append(name); print("FAIL", name)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def log_message(self, *a): pass
class T(socketserver.ThreadingTCPServer):
    daemon_threads = True
    def handle_error(self, *a): pass
srv = T(("127.0.0.1", 0), Q); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
NEXT = """(() => { const b = [...document.querySelectorAll('.svep button')].filter((x) => x.offsetWidth && !x.disabled), f = (re) => b.find((x) => re.test(x.innerText.trim() || x.getAttribute('aria-label') || ''));
  if (document.querySelector('.svep-result')) return false; const x = f(/^Spara$/) || f(/^Nej( tack)?$/); if (x) x.click(); return true; })()"""

with sync_playwright() as p:
    b = p.chromium.launch()
    for W, H, mob in ((390, 844, True), (1440, 900, False)):
        t = f"[{W}]"
        c = b.new_context(viewport={"width": W, "height": H}, is_mobile=mob, has_touch=mob); c.route("**gstatic.com**", lambda r: r.abort())
        c.add_init_script("localStorage.setItem('rumiq-consent', JSON.stringify({ need: true }));")
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        rt = lambda: pg.evaluate("RQ.currentRoute()")
        # hearts
        pg.goto(BASE + "butik/"); pg.wait_for_timeout(1000)
        pg.click("#accLink"); pg.wait_for_timeout(900)
        ok(rt() == "mitt-rum" and pg.evaluate("document.getElementById('accLink').getAttribute('aria-current')") == "page", f"{t} the house opens the room tool for a guest, and is marked there")
        g = pg.evaluate("(document.querySelector('.rm-guest') || {}).innerText || ''")
        ok("Har du ett konto?" in g and "Logga in" in g and "sparat" not in g, f"{t} the way to an account is said there: {g!r}")
        first = pg.evaluate("document.querySelector('.rm-start .btn').textContent.trim()")
        ok(first == "Lägg in ditt rum", f"{t} your own room is the first way in: {first}")
        pg.goto(BASE + "butik/"); pg.wait_for_timeout(1000)
        for i in range(2): pg.evaluate(f"document.querySelectorAll('main .card [data-wish]')[{i}].click()")
        pg.wait_for_timeout(300)
        ok(rt() == "butik" and pg.evaluate("RQ.shop._wish.length") == 2 and pg.evaluate("document.querySelector('main .card [data-wish]').getAttribute('aria-pressed')") == "true", f"{t} a heart saves at once, without an account")
        ok(pg.evaluate("document.querySelector('#accLink .badge').textContent") == "2", f"{t} the number shows on the house")
        pg.click("#toast a"); pg.wait_for_timeout(800)
        ok(rt() == "onskelista" and pg.evaluate("document.querySelector('h1').textContent") == "Sparat" and pg.evaluate("document.querySelectorAll('main .card').length") >= 2, f"{t} the message leads to what you have saved")
        ok(pg.evaluate("document.querySelector('.sv-login a').dataset.after") == "onskelista", f"{t} a calm line offers the account, and brings you back")
        pg.evaluate("document.querySelector('main .card [data-wish]').click()"); pg.wait_for_timeout(200)
        ok(pg.evaluate("document.getElementById('toast').innerText") == "Inte längre sparad", f"{t} taking it away is said in plain words")
        pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(900)
        ok("Du har sparat 1 sak" in pg.evaluate("document.querySelector('.rm-guest').innerText"), f"{t} Mitt rum shows the way to the saved thing")
        # signed in
        pg.evaluate("RQ.shop.signIn('anna@example.com', 'Anna', 'email')"); pg.wait_for_timeout(200)
        ok(pg.evaluate("document.getElementById('accLink').getAttribute('href')") == "mitt-hem/", f"{t} signed in, the house opens your page")
        pg.click("#accLink"); pg.wait_for_timeout(900)
        ok(rt() == "mitt-hem" and pg.evaluate("RQ.shop._wish.length") == 1, f"{t} and what the guest saved is there")
        pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(800)
        ok(not pg.evaluate("!!document.querySelector('.rm-guest')"), f"{t} signed in, the guest line is gone")
        pg.evaluate("RQ.shop.signOut()"); pg.wait_for_timeout(150)
        ok(pg.evaluate("document.getElementById('accLink').getAttribute('href')") == "mitt-rum/", f"{t} signed out, the house opens the room tool again")
        # the short Svep result
        pg.goto(BASE + "svep/"); pg.wait_for_timeout(1200)
        for _ in range(30):
            if not pg.evaluate(NEXT): break
            pg.wait_for_timeout(430)
        pg.wait_for_timeout(900)
        r = pg.evaluate("""(() => { const s = document.querySelector('.svep-result'); if (!s) return null; const y = (q) => { const e = s.querySelector(q); return e && e.offsetParent ? e.getBoundingClientRect().top : -1; }, d = s.querySelector('.sp-deep');
          return { h: s.offsetHeight / innerHeight, order: [y('.sv-persona'), y('.hem-prop'), y('.sp-saved'), y('.sp-deep'), y('.sv-login')], open: d.open, inside: ['.sp-mix', '.sp-kinds', '.sv-badges'].every((q) => d.querySelector(q)) }; })()""")
        ok(r and r["h"] < 2.5, f"{t} the Svep result is shorter than two and a half screens: {r and round(r['h'], 2)}")
        ok(r and r["order"] == sorted(r["order"]) and r["order"][0] > 0, f"{t} the style, the room, what you saved, then the rest: {r}")
        ok(r and not r["open"] and r["inside"], f"{t} the details wait behind 'Mer om din stil'")
        pg.click(".sp-deep > summary"); pg.wait_for_timeout(200)
        ok(pg.evaluate("document.querySelector('.sv-badges').getBoundingClientRect().height") > 40 and pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), f"{t} and open with a tap, inside the screen")
        ok(not errs, f"{t} no script errors: {errs[:2]}")
        c.close()
    b.close()
print(f"{n - len(fails)} of {n} checks passed")
sys.exit(1 if fails else 0)
