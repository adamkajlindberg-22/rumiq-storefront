"""Firebase sign-in on RumIQ with the Firebase SDK replaced by a small mock (gstatic is not reachable here)."""
import re, http.server, socketserver, threading, functools, os, json
from playwright.sync_api import sync_playwright
from pathlib import Path
ROOT = str(Path(__file__).resolve().parent.parent); MOCK = str(Path(__file__).resolve().parent / "fbmock") + "/"
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class S(socketserver.ThreadingTCPServer): daemon_threads = True
srv = S(("127.0.0.1", 0), functools.partial(H, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
B = f"http://127.0.0.1:{srv.server_address[1]}/"
cfg = re.sub(r'firebase: \{[^}]*\}', lambda m: 'firebase: { apiKey: "AIzaFAKE", authDomain: "rumiq-test.firebaseapp.com", projectId: "rumiq-test", appId: "1:1:web:1", databaseURL: "https://rumiq-test.firebasedatabase.app", apple: true }', open(ROOT + "/assets/js/config.js").read(), count=1)
assert "AIzaFAKE" in cfg
def serve(route):
    u = route.request.url
    if "gstatic.com/firebasejs/" in u:
        return route.fulfill(status=200, content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=open(MOCK + u.split("/")[-1]).read())
    if u.split("?")[0].endswith("assets/js/config.js"):
        return route.fulfill(status=200, content_type="text/javascript", body=cfg)
    if not u.startswith("http://127.0.0.1"):
        return route.abort()
    return route.continue_()
ok_n, fails = 0, []
def ok(c, n):
    global ok_n
    ok_n += 1
    if not c: fails.append(n); print("  FAIL", n)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={"width": 1440, "height": 900}); c.route(re.compile(".*"), serve)
    c.add_init_script("localStorage.setItem('rumiq-consent', JSON.stringify({ stats: true, at: '2026-11-28' }));")
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B + "produkt-lysa-keramiklampa/"); pg.wait_for_timeout(1200)
    pg.click(".pinfo [data-wish], .pactions [data-wish]"); pg.wait_for_timeout(500)
    ok(pg.evaluate("[RQ.currentRoute(), RQ.shop.isWished('lysa-keramiklampa'), !!RQ.shop.customer()]") == ["produkt-lysa-keramiklampa", True, False], "a heart saves without an account, and you stay where you were (founder 22 dec)")
    pg.evaluate("RQ.needLogin('room')"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("RQ.currentRoute()") == "logga-in" and pg.evaluate("RQ.auth.mode") == "firebase", f"what needs an account opens the login page, in Firebase mode: {pg.evaluate('[RQ.currentRoute(), RQ.auth.mode]')}")
    ok(pg.evaluate("[...document.querySelectorAll('.lg-sso [data-sso]')].map(b => b.dataset.sso)") == ["google"], "a Google button, and no Apple button (founder 7 dec)")
    ok(not pg.evaluate("!!document.querySelector('.lg .note')"), "no preview note in Firebase mode")
    pg.click("[data-sso=google]"); pg.wait_for_timeout(1500)
    st = pg.evaluate("[RQ.currentRoute(), RQ.shop.isWished('lysa-keramiklampa'), (RQ.shop.customer()||{}).email, (RQ.shop.customer()||{}).provider, window.__fbCalls]")
    ok(st[0] == "produkt-lysa-keramiklampa" and st[1] and st[2] == "google.user@example.com" and st[3] == "google" and st[4] == ["popup:google.com"], f"Google pop-up signs in, back to the product, the guest's heart kept: {st}")
    pg.wait_for_timeout(1600)
    db = pg.evaluate("window.__fbDb")
    rec = db.get("rumiq/u_googleuserexamplecom")
    ok(rec and "lysa-keramiklampa" in json.loads(rec["json"])["saved"]["wish"], f"the heart is saved on the account (rumiq/uid): {str(rec)[:120]}")
    # Mitt hem opens for a signed-in customer
    pg.click(".tools .homepill"); pg.wait_for_timeout(1200)
    ok(pg.evaluate("RQ.currentRoute()") == "mitt-hem" and not pg.evaluate("!!document.querySelector('.lg-hero')"), "Mitt hem opens when signed in")
    # sign out, then e-mail and password
    pg.evaluate("RQ.auth.signOut()"); pg.wait_for_timeout(600)
    ok(not pg.evaluate("!!RQ.shop.customer()"), "signed out")
    pg.goto(B + "skapa-konto/"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("!!document.querySelector('#pwForm') && !document.querySelector('#codeForm')"), "Firebase: e-mail with a password (not a code)")
    pg.fill("#pwForm input[name=name]", "Anna"); pg.fill("#pwForm input[name=email]", "anna@example.com"); pg.fill("#pwForm input[name=pass]", "hemligt1"); pg.check("#pwForm input[name=terms]")
    pg.click("#pwForm button[type=submit]"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("(RQ.shop.customer()||{}).email") == "anna@example.com" and pg.evaluate("RQ.currentRoute()") == "mitt-hem", f"creating an account signs in and opens Mitt hem: {pg.evaluate('[RQ.currentRoute(), (RQ.shop.customer()||{}).email]')}")
    pg.evaluate("RQ.auth.signOut()"); pg.wait_for_timeout(500)
    pg.goto(B + "logga-in/"); pg.wait_for_timeout(1200)
    pg.click("[data-auth-email]"); pg.fill("#pwForm input[name=email]", "anna@example.com"); pg.fill("#pwForm input[name=pass]", "fel-lösen")
    pg.click("#pwForm button[type=submit]"); pg.wait_for_timeout(900)
    ok(pg.evaluate("document.getElementById('pwStatus').textContent") == "Fel e-post eller lösenord.", f"a wrong password says so: {pg.evaluate('document.getElementById(\"pwStatus\").textContent')}")
    pg.click("#pwReset"); pg.wait_for_timeout(500)
    ok(pg.evaluate("window.__fbReset") == "anna@example.com", "Glömt lösenordet sends a link")
    # pop-ups blocked: a redirect instead
    pg.evaluate("window.__fbPopup = 'blocked'"); pg.click("[data-sso=google]"); pg.wait_for_timeout(800)
    ok("redirect:google.com" in (pg.evaluate("window.__fbCalls") or []), "pop-ups blocked: Google's page instead")
    ok(not errs, f"no page errors: {errs[:3]}")
    b.close()
print(f"{ok_n - len(fails)}/{ok_n} ok")
import sys
sys.exit(1 if fails else 0)
