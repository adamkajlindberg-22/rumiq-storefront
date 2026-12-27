#!/usr/bin/env python3
"""Ett konto på två enheter (27 dec): AI-bilder, rum, favoriter och Skapa fritt följer med. Rum försvinner inte när den andra
enheten loggar in, det som tas bort blir borta på båda, och en bild som inte hann upp skickas nästa gång.
Hela kedjan körs: Firebase-inloggningen, sessionen på AI-servern och ai-library, med en låtsad server.
Kör efter bygget:  python3 test/tva_enheter.py"""
import base64, http.server, json, re, socketserver, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent; MOCK = ROOT / "test/fbmock"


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
SB = "https://viiqzkuwmhnnhtlcwlpi.supabase.co"
cfg = re.sub(r"firebase: \{[^}]*\}", 'firebase: { apiKey: "AIzaFAKE", authDomain: "x.firebaseapp.com", projectId: "x", appId: "1:1:web:1", databaseURL: "https://fbdb.test", apple: false }', (ROOT / "assets/js/config.js").read_text(encoding="utf-8"), count=1)
assert "AIzaFAKE" in cfg and "serverLibrary: true" in cfg
FBDB = """const url = (r) => "https://fbdb.test/" + r.path;
export function getDatabase() { return {}; } export function ref(db, path) { return { path }; }
export async function get(r) { const x = await fetch(url(r)); if (!x.ok) throw new Error("down"); const v = await x.json(); return { exists: () => v != null, val: () => v }; }
export async function set(r, v) { const x = await fetch(url(r), { method: "PUT", body: JSON.stringify(v) }); if (!x.ok) throw new Error("down"); }
export async function remove(r) { await fetch(url(r), { method: "DELETE" }); }"""
cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
fbdb, gens, W = {}, [], {"lib": True, "db": True, "calls": []}
b64 = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
n, fails = 0, []


def ok(c, name):
    global n
    n += 1
    if not c:
        fails.append(name); print("  FAIL", name, flush=True)


def lib(q):
    W["calls"].append(q)
    if q["action"] == "list":
        ks = [g for g in gens if g.get("lib")]
        return {"ids": [g["id"] for g in ks], "items": [{**{k: v for k, v in g["lib"].items() if k != "items"}, "scene": g["lib"].get("items", []), "id": g["id"], "at": g["at"], "kind": g["kind"], "url": B + g["img"], "before_url": B + "assets/img/rum/sovrum-fore-900.webp" if g["lib"].get("before") is not False else None} for g in reversed(ks)]}
    if q["action"] == "keep":
        g = next((g for g in gens if g["id"] == q["id"]), None)
        if not g:
            return None
        g["lib"] = q["meta"]; return {"ok": True}
    if q["action"] == "delete":
        gens[:] = [g for g in gens if g["id"] not in q["ids"]]; return {"ok": True}


def serve(route):
    rq = route.request; u = rq.url; J = lambda d, s=200: route.fulfill(status=s, headers=cors, content_type="application/json", body=json.dumps(d))
    if u.startswith(B):
        return route.fulfill(status=200, content_type="text/javascript", body=cfg) if u.split("?")[0].endswith("assets/js/config.js") else route.continue_()
    if "gstatic.com/firebasejs/" in u:
        name = u.split("/")[-1]
        return route.fulfill(status=200, content_type="text/javascript", headers=cors, body=FBDB if "database" in name else (MOCK / name).read_text())
    if rq.method == "OPTIONS":
        return route.fulfill(status=200, headers=cors, body="")
    if u.startswith("https://fbdb.test/"):
        if not W["db"]:
            return J({}, 503)
        k = u[len("https://fbdb.test/"):]
        if rq.method == "PUT":
            fbdb[k] = json.loads(rq.post_data)
        if rq.method == "DELETE":
            fbdb.pop(k, None)
        return J(fbdb.get(k))
    if u.startswith(SB):
        path = u[len(SB):].split("?")[0]
        if path == "/functions/v1/firebase-login":
            at = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": "sb-1", "exp": int(time.time()) + 3600, "role": "authenticated", "aud": "authenticated"}) + ".c2ln"
            return J({"access_token": at, "refresh_token": "r", "expires_at": int(time.time()) + 3600})
        if path == "/auth/v1/user":
            return J({"id": "sb-1", "aud": "authenticated", "role": "authenticated", "email": "fb-x@konto.rumiq.invalid", "app_metadata": {"provider": "firebase", "firebase_uid": "u_googleuserexamplecom"}, "user_metadata": {}, "created_at": "2026-12-01T00:00:00Z"})
        if path == "/rest/v1/rpc/ai_status":
            return J({"signed_in": True, "consent": True, "plan": "plus", "plan_name": "Studio Plus", "balance": 40, "free_play": True, "daily_used": 0, "daily_cap": 30, "quality_left": 3, "period_end": "2027-01-14T00:00:00Z", "sub_status": "active"})
        if path in ("/functions/v1/generate", "/functions/v1/skapa"):
            g = {"id": f"{len(gens) + 1:08d}-1111-4111-8111-111111111111", "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "kind": "create" if path.endswith("skapa") else "room", "img": "assets/img/rum/sovrum-efter-900.webp"}
            gens.append(g); return J({"id": g["id"], "url": B + g["img"]})
        if path == "/functions/v1/ai-library":
            if not W["lib"]:
                return J({"error": "server_error"}, 500)
            r = lib(json.loads(rq.post_data)); return J(r) if r else J({"error": "not_found"}, 404)
        return J({}, 204 if path.endswith("logout") else 404)
    return route.abort()


REC = "rumiq/u_googleuserexamplecom"
acc = lambda: json.loads(fbdb[REC]["json"])["saved"]
names = lambda rooms: sorted(r["label"] for r in rooms)


def device(b, mobile):
    c = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1366, "height": 900}, is_mobile=mobile, has_touch=mobile, locale="sv-SE", reduced_motion="reduce")
    c.route(re.compile(".*"), serve)
    c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}")
    pg = c.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.goto(B + "faq/"); pg.wait_for_function("!!(window.RQ && RQ.auth && RQ.hem && RQ.aiLib && RQ.skapa)", timeout=15000)
    return pg


def login(pg):
    pg.evaluate("RQ.auth.start()"); pg.wait_for_function("RQ.auth.mode === 'firebase'", timeout=10000)
    pg.evaluate("RQ.auth.signIn ? 0 : 0; document.body.insertAdjacentHTML('beforeend','')"); pg.evaluate("location.hash = '#logga-in'"); pg.wait_for_selector("[data-sso=google]", timeout=10000); pg.click("[data-sso=google]")
    pg.wait_for_function("RQ.auth.follows()", timeout=10000); pg.wait_for_timeout(700)


def pics(pg):
    pg.evaluate("location.hash = '#faq'"); pg.wait_for_timeout(250); pg.evaluate("location.hash = '#mitt-hem'"); pg.wait_for_selector("#aiLib", state="attached", timeout=10000)
    pg.wait_for_function("(() => { const h = document.getElementById('aiLib'); return h && !h.hasAttribute('aria-busy'); })()", timeout=10000); pg.wait_for_timeout(200)
    return pg.evaluate("[...document.querySelectorAll('.ai-lcard')].map((c) => c.querySelector('h3').textContent)")


HOME = "JSON.parse(localStorage.getItem('rumiq-home') || '{\"rooms\":[]}').rooms"

with sync_playwright() as p:
    b = p.chromium.launch(); m = device(b, True); login(m)
    # ---- telefonen: ett eget foto, två saker, en AI-bild
    m.evaluate("location.hash = '#mitt-rum'"); m.wait_for_selector("[data-room-sample-now]"); m.locator("input[type=file]").first.set_input_files(str(ROOT / "assets/img/rum/sovrum-fore-900.webp")); m.wait_for_function("!!RQ.room.get()"); m.wait_for_timeout(700)
    m.evaluate("['strand-jutematta','lysa-keramiklampa'].forEach((x) => RQ.room.add(x, true))"); m.wait_for_timeout(500)
    m.evaluate("document.dispatchEvent(new CustomEvent('rq-place-create', { cancelable: true }))"); m.wait_for_selector("#aiShare", timeout=20000)
    t = m.inner_text(".ai-result")
    ok("på alla dina enheter" in t and "Mitt rum" in t, f"the result says the picture is on all your devices, under Mitt rum: {t[-120:]!r}")
    ok(m.inner_text("#aiShare").strip() == "Dela", "the share button is called Dela")
    ok(gens and gens[0]["lib"]["room_id"] and [i["h"] for i in gens[0]["lib"]["items"]] == ["strand-jutematta", "lysa-keramiklampa"], f"the account got the room and the things: {gens[0].get('lib')}")
    m.click("#aiShare"); m.wait_for_selector(".hem-link [data-ai-offer]", timeout=8000)
    ok(not m.evaluate("document.getElementById('toast').classList.contains('show')"), "no message lies over the link: the picture is offered in the link's own box")
    m.evaluate("document.querySelector('[data-ai-close]').click()"); m.wait_for_timeout(1600)
    ok(names(acc()["home"]["rooms"]) == ["Mitt rum"], f"the room is in the account without waiting for a heart: {names(acc()['home']['rooms'])}")
    ok(m.evaluate("RQ.hem.progress(RQ.hem.rooms()[0], 1).next.act") == "buy", "after the picture the next step is to buy, not to choose a style")

    # ---- datorn: gjorde ett eget rum och ett hjärta som gäst, loggar sedan in
    d = device(b, False)
    d.evaluate("RQ.hem.create({ label: 'Köket', type: 'kok', items: [{ h: 'jute-tablett', v: 0 }] }); RQ.shop.toggleWish ? RQ.shop.toggleWish('lysa-keramiklampa') : 0"); d.wait_for_timeout(200); login(d); d.wait_for_timeout(1600)
    ok(names(d.evaluate(HOME)) == ["Köket", "Mitt rum"] and names(acc()["home"]["rooms"]) == ["Köket", "Mitt rum"], f"signing in on the computer keeps both rooms: {names(d.evaluate(HOME))}")
    ok(pics(d) == ["Mitt rum"], "the phone's picture is on the computer, under its room")
    ok(d.evaluate("[...document.querySelectorAll('.ai-lcard .ai-ba img, .ai-lcard .ai-stage img')].filter((i) => i.getAttribute('src').startsWith('http')).length") >= 2, "with the before picture beside it")
    ok("på alla dina enheter" in d.inner_text("#aiLibNote") if d.is_visible("#aiLibNote") else "på alla dina enheter" in d.evaluate("document.getElementById('aiLibNote').textContent"), "the profile says where the pictures are")
    ok(d.evaluate("(async () => (await RQ.aiLib.pics(RQ.hem.rooms().find((r) => r.label === 'Mitt rum').id)).length)()") == 1, "the room's own card has the picture too")
    ok("Dina rum, AI-bilder, favoriter" in d.evaluate("document.body.textContent"), "the account page says that rooms and pictures follow")

    # ---- ändra, ta bort och byt namn på varsin enhet
    d.evaluate("RQ.hem.patch(RQ.hem.rooms().find((r) => r.label === 'Mitt rum').id, { label: 'Sovrummet' })"); d.wait_for_timeout(1700)
    m.evaluate("RQ.hem.create({ label: 'Hallen', type: 'hall', items: [] })"); m.wait_for_timeout(1700)
    ok(names(acc()["home"]["rooms"]) == ["Hallen", "Köket", "Sovrummet"] == names(m.evaluate(HOME)), f"a new room on the phone does not undo the new name from the computer: {names(acc()['home']['rooms'])}")
    d.evaluate("RQ.hem.remove(RQ.hem.rooms().find((r) => r.label === 'Köket').id)"); d.wait_for_timeout(1700); m.evaluate("RQ.hem.patch(RQ.hem.rooms().find((r) => r.label === 'Hallen').id, { notes: 'x' })"); m.wait_for_timeout(1700)
    ok(names(m.evaluate(HOME)) == ["Hallen", "Sovrummet"] == names(acc()["home"]["rooms"]), f"a room removed on one device stays removed: {names(m.evaluate(HOME))}")
    m.evaluate("RQ.shop.toggleWish('strand-jutematta')"); m.wait_for_timeout(1700); d.evaluate("RQ.shop.toggleWish('lysa-keramiklampa')"); d.wait_for_timeout(1700); m.evaluate("RQ.shop.toggleWish('jute-tablett')"); m.wait_for_timeout(1700)
    ok(sorted(acc()["wish"]) == ["jute-tablett", "strand-jutematta"] == sorted(m.evaluate("RQ.shop._wish")), f"a heart taken away does not come back: {acc()['wish']}")
    # kontot går inte att läsa: ingenting skrivs över
    W["db"] = False; m.evaluate("RQ.hem.create({ label: 'Utan nät', type: 'hall' })"); m.wait_for_timeout(1700); W["db"] = True
    ok("Utan nät" not in names(acc()["home"]["rooms"]) and "Utan nät" in names(m.evaluate(HOME)), "no answer from the account: nothing is written over, the room is kept here")
    m.evaluate("RQ.hem.patch(RQ.hem.rooms().find((r) => r.label === 'Utan nät').id, { notes: 'y' })"); m.wait_for_timeout(1700)
    ok("Utan nät" in names(acc()["home"]["rooms"]), "...and goes up when the account answers again")

    # ---- en bild till medan biblioteket inte svarar: sparas här och skickas upp senare
    W["lib"] = False; m.evaluate("location.hash = '#mitt-rum'"); m.wait_for_timeout(900); m.evaluate("document.dispatchEvent(new CustomEvent('rq-place-create', { cancelable: true }))"); m.wait_for_selector("#aiShare", timeout=20000)
    ok("på den här enheten" in m.inner_text(".ai-result"), "the account does not answer: the page says the picture is on this device")
    m.evaluate("document.querySelector('[data-ai-close]').click()"); W["lib"] = True; pics(m); m.wait_for_timeout(900)
    ok(sum(1 for g in gens if g.get("lib")) == 2 and gens[1]["lib"]["n"] == 2 and gens[1]["lib"]["project"] == gens[0]["lib"]["project"], "the picture is sent up the next time the pictures are shown, as version 2 of the same room")
    d.evaluate("RQ.ai.cloud.at = 0"); ok(pics(d) == ["Sovrummet, version 2"], f"both versions on the computer, under the new name: {pics(d)}")
    # ta bort på datorn, ångra, ta bort igen
    d.evaluate("RQ.hemShow(document.getElementById('mh-bilder'))"); d.click(".ai-lcard [data-lib-del]"); d.wait_for_timeout(300); d.click("#toast [data-ai-undo]"); d.wait_for_timeout(700)
    ok(d.evaluate("document.querySelector('.ai-lcard h3').textContent") == "Sovrummet, version 2" and len(gens) == 2, "Ångra brings the picture back, nothing is sent")
    d.click(".ai-lcard [data-lib-del]"); d.wait_for_timeout(300); d.evaluate("RQ.ai.cloud.flush()"); d.wait_for_timeout(600)
    ok(len(gens) == 1, "Ta bort removes it from the account"); m.evaluate("RQ.ai.cloud.at = 0; RQ.ai.cloud.kept.clear()"); ok(pics(m) == ["Sovrummet"], f"...and from the phone where it was made: {pics(m)}")

    # ---- Skapa fritt
    m.evaluate("RQ.shop.store.set('rumiq-skapa-ok', 'x'); location.hash = '#skapa'"); m.wait_for_selector(".sk-pl", timeout=10000); m.locator("[data-sk-file]").first.set_input_files(str(ROOT / "assets/img/rum/sovrum-fore-900.webp")); m.wait_for_timeout(1200)
    m.fill("#skText", "Måla väggen bakom sängen i en hemlig grön ton"); m.click("#skSend")
    m.wait_for_selector(".sk-msg.pic img.before", timeout=15000)
    m.wait_for_timeout(900); g = gens[-1]; ok(g["kind"] == "create" and g.get("lib") and "hemlig" not in json.dumps(g["lib"]), f"the free picture is in the account, the customer's words are not: {g.get('lib')}")
    d.evaluate("RQ.ai.cloud.at = 0"); pics(d); d.wait_for_timeout(500)
    ok(d.locator("#skMine a").count() == 1 and "Rum" in d.locator("#skMine a").inner_text() if d.is_visible("#skMine a") else d.evaluate("document.querySelectorAll('#skMine a').length") == 1, "the project is in the computer's profile")
    d.evaluate("document.querySelector('#skMine a').click()"); d.wait_for_selector(".sk-msg.pic", timeout=10000); d.wait_for_timeout(500)
    ok(d.evaluate("document.querySelectorAll('.sk-msg.pic img.before').length") == 1, "it opens with before and after")
    d.fill("#skText", "Lägg till en matta"); d.click("#skSend"); d.wait_for_selector(".sk-msg.ai .ai-list", timeout=8000)
    ok("privat i ditt konto" in d.inner_text("#skLog"), "a new device asks once how the picture is used, and says where the pictures are kept")
    d.check(".sk-msg .ai-check input"); d.click(".sk-msg [data-go]"); d.wait_for_function("document.querySelectorAll('.sk-msg.pic').length === 2", timeout=15000); d.wait_for_timeout(900)
    ok(len(gens) == 3 and gens[-1]["lib"]["project"] == g["lib"]["project"] and gens[-1]["lib"]["n"] == 2, f"and can be continued there, in the same project: {gens[-1].get('lib')}")
    m.evaluate("RQ.ai.cloud.at = 0; location.hash = '#mitt-hem'"); m.wait_for_selector("#skMine a", state="attached", timeout=10000); m.wait_for_timeout(600); m.evaluate("document.querySelector('#skMine a').click()"); m.wait_for_function("document.querySelectorAll('.sk-msg.pic').length === 2", timeout=10000)
    ok("hemlig grön" in m.evaluate("document.getElementById('skLog').innerText"), "back on the phone: the new picture is there, and its own conversation is kept")

    # ---- rensa webbläsaren: kontot rörs inte
    d.evaluate("location.hash = '#mitt-hem'"); d.wait_for_selector("#clearAll", state="attached"); d.wait_for_timeout(500); d.evaluate("document.getElementById('clearAll').click()")
    ok("Det som finns i ditt konto är kvar" in d.evaluate("document.getElementById('clearNote').textContent"), "emptying the browser says that the account keeps what it has"); d.evaluate("document.getElementById('clearAll').click()"); d.wait_for_timeout(2500)
    ok(not d.evaluate("!!RQ.shop.customer()") and d.evaluate(HOME) == [] and names(acc()["home"]["rooms"]) == ["Hallen", "Sovrummet", "Utan nät"] and len(gens) == 3, f"...and that is true: {names(acc()['home']['rooms'])}, {len(gens)} pictures")
    login(d); d.wait_for_timeout(600); ok(names(d.evaluate(HOME)) == ["Hallen", "Sovrummet", "Utan nät"] and pics(d) == ["Sovrummet"], "signing in again brings everything back")
    ok(not m.errs and not d.errs, f"no script errors: {(m.errs + d.errs)[:3]}")
    b.close()
print(f"{n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
