#!/usr/bin/env python3
"""One sign-in (founder 3 dec: "kunderna ska endast behöva logga in hos oss, på sin profil, för att börja redigera").
A customer signs in on the site with Firebase; the AI side (credits, AI pictures, Studio Plus, deleting the account)
gets its own session on the AI server through the function firebase-login, without a second sign-in.
The Firebase SDK and the AI server are replaced by small mocks. Run after `python3 tools/build.py`:
   python3 test/v15_14_eninloggning.py"""
import base64, functools, http.server, json, re, socketserver, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = str(Path(__file__).resolve().parent.parent); MOCK = str(Path(__file__).resolve().parent / "fbmock") + "/"


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class S(socketserver.ThreadingTCPServer):
    daemon_threads = True


srv = S(("127.0.0.1", 0), functools.partial(H, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
B = f"http://127.0.0.1:{srv.server_address[1]}/"
SB = "https://viiqzkuwmhnnhtlcwlpi.supabase.co"
src = open(ROOT + "/assets/js/config.js").read()
cfg = re.sub(r'firebase: \{[^}]*\}', lambda m: 'firebase: { apiKey: "AIzaFAKE", authDomain: "rumiq-test.firebaseapp.com", projectId: "rumiq-test", appId: "1:1:web:1", databaseURL: "https://rumiq-test.firebasedatabase.app", apple: true }', src, count=1)
assert "AIzaFAKE" in cfg and "aiLive: true" in cfg and SB in cfg
fbauth = open(MOCK + "firebase-auth.js").read().replace('getIdToken: async () => "tok"', 'getIdToken: async () => "fbtok:u_" + email.replace(/\\W/g, "")')
assert "fbtok:" in fbauth

calls = []
state = {"login": 200}


def b64(d):
    return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")


def jwt(payload):
    return b64({"alg": "HS256", "typ": "JWT"}) + "." + b64(payload) + ".c2ln"


def claims(auth):
    try:
        p = auth.split(" ", 1)[1].split(".")[1]
        return json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))
    except Exception:
        return {}


def serve(route):
    rq = route.request; u = rq.url
    if "gstatic.com/firebasejs/" in u:
        name = u.split("/")[-1]
        body = fbauth if name == "firebase-auth.js" else open(MOCK + name).read()
        return route.fulfill(status=200, content_type="text/javascript", headers={"access-control-allow-origin": "*"}, body=body)
    if u.split("?")[0].endswith("assets/js/config.js"):
        return route.fulfill(status=200, content_type="text/javascript", body=cfg)
    if u.startswith(SB):
        path = u[len(SB):].split("?")[0]; auth = rq.headers.get("authorization", "")
        cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if rq.method == "OPTIONS":
            return route.fulfill(status=200, headers=cors, body="")
        calls.append((path, auth, rq.post_data or ""))
        if path == "/functions/v1/firebase-login":
            if state["login"] != 200:
                return route.fulfill(status=state["login"], headers=cors, content_type="application/json", body='{"error":"not_signed_in"}')
            tok = json.loads(rq.post_data or "{}").get("id_token", "")
            uid = tok.split(":", 1)[1] if tok.startswith("fbtok:") else ""
            at = jwt({"sub": "sb-" + uid, "fuid": uid, "exp": int(time.time()) + 3600, "role": "authenticated", "aud": "authenticated"})
            return route.fulfill(status=200, headers=cors, content_type="application/json", body=json.dumps({"access_token": at, "refresh_token": "r-" + uid, "expires_at": int(time.time()) + 3600}))
        if path == "/auth/v1/user":
            c = claims(auth)
            return route.fulfill(status=200, headers=cors, content_type="application/json", body=json.dumps({"id": c.get("sub"), "aud": "authenticated", "role": "authenticated", "email": "fb-x@konto.rumiq.invalid", "app_metadata": {"provider": "firebase", "firebase_uid": c.get("fuid")}, "user_metadata": {}, "created_at": "2026-12-03T00:00:00Z"}))
        if path == "/auth/v1/logout":
            return route.fulfill(status=204, headers=cors, body="")
        if path == "/rest/v1/rpc/ai_status":
            return route.fulfill(status=200, headers=cors, content_type="application/json", body=json.dumps({"signed_in": True, "consent": True, "plan": "free", "plan_name": "Gratis", "balance": 4, "daily_used": 1, "daily_cap": 5, "quality_left": 3}))
        if path == "/rest/v1/rpc/delete_my_account":
            return route.fulfill(status=200, headers=cors, content_type="application/json", body="true")
        if path == "/functions/v1/stripe-checkout":
            return route.fulfill(status=200, headers=cors, content_type="application/json", body=json.dumps({"url": B + "#studio-plus-tack"}))
        return route.fulfill(status=404, headers=cors, body="{}")
    if not u.startswith("http://127.0.0.1"):
        return route.abort()
    return route.continue_()


n, fails = 0, []


def ok(c, name):
    global n
    n += 1
    if not c:
        fails.append(name); print("  FAIL", name)


def paths():
    return [c[0] for c in calls]


with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1440, "height": 900}); ctx.route(re.compile(".*"), serve)
    ctx.add_init_script("localStorage.setItem('rumiq-consent', JSON.stringify({ stats: true, at: '2026-12-03' }));")
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B + "logga-in/"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("RQ.auth.mode") == "firebase", "the site signs in with Firebase")
    ok(pg.evaluate("RQ.ai.promise()") == "10 AI-bilder gratis i månaden med konto", f"a guest on the real sign-in is not told that the AI pictures come later: {pg.evaluate('RQ.ai.promise()')}")
    pg.click("[data-sso=google]"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("(RQ.shop.customer()||{}).email") == "google.user@example.com", "signed in once, with Google, on the site")
    ok(not [c for c in calls if c[0].startswith("/auth/v1/token") or c[0].startswith("/auth/v1/authorize")], "no second sign-in page on the AI server")

    # the AI side: credits come from the AI server with the bridged session
    st = pg.evaluate("RQ.ai.status(true).then((s) => ({ balance: s.balance, error: s.error || null, demo: !!s.demo }))")
    ok(st == {"balance": 4, "error": None, "demo": False}, f"AI-bilder: the real balance from the AI server, no extra sign-in: {st}")
    login = [c for c in calls if c[0] == "/functions/v1/firebase-login"]
    ok(len(login) == 1 and json.loads(login[0][2])["id_token"] == "fbtok:u_googleuserexamplecom" and not login[0][1], f"the Firebase login is handed to firebase-login once: {login[:1]}")
    rpc = [c for c in calls if c[0] == "/rest/v1/rpc/ai_status"]
    ok(rpc and claims(rpc[-1][1]).get("fuid") == "u_googleuserexamplecom", "the AI server is asked with the customer's own session")
    pg.evaluate("RQ.ai.status(true)"); pg.wait_for_timeout(300)
    ok(len([c for c in calls if c[0] == "/functions/v1/firebase-login"]) == 1, "the session is kept: no new hand-over for the next call")
    ok(pg.evaluate("Object.keys(localStorage).includes('rumiq-ai-session')"), "kept apart from everything else on the device")

    # Studio Plus: the same session
    pg.evaluate("RQ.ai.checkout()"); pg.wait_for_timeout(800)
    co = [c for c in calls if c[0] == "/functions/v1/stripe-checkout"]
    ok(co and claims(co[-1][1]).get("fuid") == "u_googleuserexamplecom", "Studio Plus is bought on the same account")

    # sign out, another customer on the same device: a session of their own
    pg.goto(B + "logga-in/"); pg.wait_for_timeout(1200)
    pg.evaluate("RQ.auth.signOut()"); pg.wait_for_timeout(600)
    ok(not pg.evaluate("Object.keys(localStorage).some((k) => k.startsWith('rumiq-ai-session') && localStorage.getItem(k) && localStorage.getItem(k) !== 'null')"), "signing out also ends the AI session")
    pg.goto(B + "skapa-konto/"); pg.wait_for_timeout(1500)
    pg.fill("#pwForm input[name=name]", "Anna"); pg.fill("#pwForm input[name=email]", "anna@example.com"); pg.fill("#pwForm input[name=pass]", "hemligt1"); pg.check("#pwForm input[name=terms]")
    pg.click("#pwForm button[type=submit]"); pg.wait_for_timeout(1500)
    st = pg.evaluate("RQ.ai.status(true).then((s) => s.balance)")
    login = [c for c in calls if c[0] == "/functions/v1/firebase-login"]
    ok(st == 4 and len(login) == 2 and json.loads(login[-1][2])["id_token"] == "fbtok:u_annaexamplecom", f"a new customer gets their own AI session: {[json.loads(c[2])['id_token'] for c in login]}")

    # deleting the account removes the AI pictures and credits too
    pg.evaluate("RQ.auth.deleteAccount()"); pg.wait_for_timeout(800)
    dl = [c for c in calls if c[0] == "/rest/v1/rpc/delete_my_account"]
    ok(dl and claims(dl[-1][1]).get("fuid") == "u_annaexamplecom" and pg.evaluate("window.__fbDeleted === true"), "Radera konto: the AI data on the AI server first, then the account")

    # the AI server refuses: an honest error, never the free preview pretending to be the real thing
    state["login"] = 500
    pg.goto(B + "logga-in/"); pg.wait_for_timeout(1200); pg.click("[data-sso=google]"); pg.wait_for_timeout(1200)
    st = pg.evaluate("RQ.ai.status(true).then((s) => ({ ...s, error: s.error || null, demo: !!s.demo, who: (RQ.shop.customer() || {}).email || null }))")
    ok(st["error"] and not st["demo"], f"a server that does not answer is said to be exactly that: {st}")
    ok(not errs, f"no page errors: {errs[:3]}")
    b.close()

print(f"{n - len(fails)}/{n} checks passed")
sys.exit(1 if fails else 0)
