#!/usr/bin/env python3
"""Två personer på samma dator (28 dec): när den ena loggar ut syns inget av det personliga, och när den andra loggar in hamnar
inget i fel konto. Loggar den första in igen är allt tillbaka. En öppen app hämtar det som ändrats på en annan enhet, och
"Ta bort konto" tömmer även bilderna. Bygger på den låtsade servern i tva_enheter.py.
Kör efter bygget:  python3 test/tva_personer.py"""
import json, re, sys, time
from pathlib import Path
src = (Path(__file__).resolve().parent / "tva_enheter.py").read_text(encoding="utf-8")
exec(compile(src[:src.index("with sync_playwright() as p:")], "tva_enheter.py", "exec"))

ANNA, BO = "rumiq/u_googleuserexamplecom", "rumiq/u_boexamplecom"
saved = lambda k: json.loads(fbdb[k]["json"])["saved"] if k in fbdb else {}
LOCAL = """async () => { const g = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  return { rooms: ((g('rumiq-home') || {}).rooms || []).map((r) => r.label).sort(), wish: (g('rumiq-wish') || []).slice().sort(), orders: (g('rumiq-orders') || []).map((o) => o.number), chat: g('rumiq-chat-saved'),
    pics: (await RQ.aiLib.pics()).length, projects: RQ.skapa.count() }; }"""
EMPTY = {"rooms": [], "wish": [], "orders": [], "chat": None, "pics": 0, "projects": 0}


def pw(pg, email, new=True):
    pg.evaluate("RQ.auth.start()"); pg.wait_for_function("RQ.auth.mode === 'firebase'", timeout=10000)
    pg.evaluate("([m, e]) => RQ.auth.password(m, e, 'hemligt1', '')", ["up" if new else "in", email]); pg.wait_for_function("RQ.auth.follows()", timeout=10000); pg.wait_for_timeout(1500)


def out(pg):
    pg.evaluate("RQ.auth.signOut()"); pg.wait_for_function("!RQ.shop.customer()", timeout=10000); pg.wait_for_timeout(700)


with sync_playwright() as p:
    b = p.chromium.launch(); d = device(b, False); login(d)
    # ---- Anna: ett rum, ett hjärta, en beställning, en AI-bild på eget foto, ett projekt och ett samtal
    d.evaluate("location.hash = '#mitt-rum'"); d.wait_for_selector("[data-room-sample-now]"); d.locator("input[type=file]").first.set_input_files(str(ROOT / "assets/img/rum/sovrum-fore-900.webp")); d.wait_for_function("!!RQ.room.get()"); d.wait_for_timeout(700)
    d.evaluate("RQ.room.add('strand-jutematta', true); RQ.shop.toggleWish('lysa-keramiklampa'); localStorage.setItem('rumiq-chat-saved', JSON.stringify([{ q: 'Annas fråga' }]))")
    d.evaluate("localStorage.setItem('rumiq-orders', JSON.stringify([{ number: 'RQ-1001', at: '2026-12-20T10:00:00Z', contact: { email: 'google.user@example.com', name: 'Gun' }, lines: [] }]))")
    d.evaluate("document.dispatchEvent(new CustomEvent('rq-place-create', { cancelable: true }))"); d.wait_for_selector("#aiShare", timeout=20000); d.evaluate("document.querySelector('[data-ai-close]').click()")
    d.evaluate("RQ.shop.store.set('rumiq-skapa-ok', 'x'); location.hash = '#skapa'"); d.wait_for_selector(".sk-pl", timeout=10000); d.locator("[data-sk-file]").first.set_input_files(str(ROOT / "assets/img/rum/sovrum-fore-900.webp")); d.wait_for_timeout(1000)
    d.fill("#skText", "Annas hemliga idé"); d.click("#skSend"); d.wait_for_selector(".sk-msg.pic img.before", timeout=15000); d.wait_for_timeout(2200)
    a = d.evaluate(LOCAL); ok(a["rooms"] == ["Sovrum"] and a["wish"] == ["lysa-keramiklampa"] and a["orders"] == ["RQ-1001"] and a["pics"] == 1 and a["projects"] == 1, f"Anna has her things: {a}")
    out(d); g = d.evaluate(LOCAL)
    ok(g == EMPTY, f"signed out: nothing of Anna's is shown in the browser: {g}")
    d.evaluate("location.hash = '#skapa'"); d.wait_for_timeout(900)
    ok("hemliga" not in d.evaluate("document.body.innerText"), "...not her conversation in Skapa fritt either")
    d.evaluate("location.hash = '#mitt-rum'"); d.wait_for_timeout(900); ok(not d.evaluate("!!RQ.room.get()"), "...and not her room photo")
    # ---- en gäst gillar något, sedan loggar Bo in
    d.evaluate("RQ.shop.toggleWish('jute-tablett')"); gens_anna = list(gens); gens.clear(); pw(d, "bo@example.com"); d.wait_for_timeout(600)
    bo = saved(BO); ok(bo.get("wish") == ["jute-tablett"] and not (bo.get("home") or {}).get("rooms") and not bo.get("orders"), f"Bo's account gets the guest's heart and nothing of Anna's: {json.dumps(bo)[:200]}")
    l = d.evaluate(LOCAL); ok(l["pics"] == 0 and l["projects"] == 0 and l["chat"] is None, f"Bo sees no pictures, projects or conversation: {l}")
    d.evaluate("RQ.hem.create({ label: 'Bos rum', type: 'kok', items: [] })"); d.wait_for_timeout(1600); out(d)
    ok([r["label"] for r in saved(ANNA)["home"]["rooms"]] == ["Sovrum"], "Anna's account is untouched")
    # ---- Anna tillbaka
    gens[:] = gens_anna; login(d); d.wait_for_timeout(900); a2 = d.evaluate(LOCAL)
    ok({k: a2[k] for k in a} == a, f"Anna signs in again and everything is back: {a2}")
    ok(d.evaluate("!!RQ.room.get() && RQ.room.scene().map((i) => i.h).join()") == "strand-jutematta", "...the photo she worked on too, with the rug in it")
    d.evaluate("location.hash = '#skapa'"); d.wait_for_timeout(1500); ok("Annas hemliga idé" in d.evaluate("document.body.innerText"), "her conversation too, on the device where she wrote it")
    # ---- öppen app: något ändras på telefonen, datorn hämtar det när man kommer tillbaka
    d.evaluate("location.hash = '#mitt-hem'"); d.wait_for_selector("#mh-rum", state="attached"); d.wait_for_timeout(800)
    rec = json.loads(fbdb[ANNA]["json"]); rec["saved"]["home"]["rooms"].append({"id": "fran-tel", "label": "Från telefonen", "type": "hall", "items": [], "updated": "2026-12-28T10:00:00Z"}); rec["saved"]["wish"].append("strand-jutematta"); fbdb[ANNA] = {"json": json.dumps(rec), "ts": 1}
    d.evaluate("RQ.auth.lastSync = 0; document.dispatchEvent(new Event('visibilitychange'))"); d.wait_for_timeout(1500)
    ok("Från telefonen" in d.evaluate("document.querySelector('main').textContent") and d.evaluate("RQ.shop.isWished('strand-jutematta')"), "back to the open page: the room and the heart from the phone are there without a reload")
    n0 = fbdb[ANNA]["ts"]; d.evaluate("RQ.auth.lastSync = 0; document.dispatchEvent(new Event('visibilitychange'))"); d.wait_for_timeout(1000)
    ok(fbdb[ANNA]["ts"] == n0, "nothing new: nothing is written")
    ok("e-post med kod" not in d.evaluate("document.body.textContent") and "Inloggning: Google" in d.evaluate("document.body.textContent"), "the settings say how you sign in")
    # ---- samma flik öppen när sidan hämtar nytt
    d.evaluate("document.querySelector('[data-mh-tab=sparat]').click()"); rec = json.loads(fbdb[ANNA]["json"]); rec["saved"]["wish"].append("sand-keramikvas"); fbdb[ANNA] = {"json": json.dumps(rec), "ts": 1}
    d.evaluate("RQ.auth.lastSync = 0; document.dispatchEvent(new Event('visibilitychange'))"); d.wait_for_timeout(1300)
    ok(d.evaluate("document.querySelector('[data-mh-tab][aria-selected=true]').dataset.mhTab") == "sparat" and d.evaluate("RQ.shop.isWished('sand-keramikvas')"), "the page is drawn again with the same tab open")
    # ---- någon annan har något på samma dator: det rörs inte
    d.evaluate("""async () => { const put = (db, st, v) => new Promise((r) => { const q = indexedDB.open(db); q.onsuccess = () => { const t = q.result.transaction(st, 'readwrite'); t.objectStore(st).put(v); t.oncomplete = () => r(); }; });
      await put('rumiq-studio', 'pics', { id: 'cas', project: 'pc', at: '2026-12-01', who: 'cas@example.com', items: [] }); await put('rumiq-skapa', 'projects', { id: 'pc', title: 'Cas', at: '2026-12-01', msgs: [], who: 'cas@example.com' }); }""")
    # ---- ta bort kontot: även bilderna i webbläsaren
    d.evaluate("RQ_CONFIG.studio.aiLive = false; document.getElementById('wipe').click()"); d.wait_for_function("document.getElementById('wipe').textContent.startsWith('Tryck igen')", timeout=10000); d.evaluate("document.getElementById('wipe').click()"); d.wait_for_function("!RQ.shop.customer()", timeout=10000); d.wait_for_timeout(900)
    left = d.evaluate("""async () => { const n = async (db, st) => new Promise((r) => { const q = indexedDB.open(db); q.onsuccess = () => { try { const c = q.result.transaction(st).objectStore(st).count(); c.onsuccess = () => r(c.result); } catch (e) { r(0); } }; q.onerror = () => r(0); });
      return [await n('rumiq-studio', 'pics'), await n('rumiq-skapa', 'projects'), Object.keys(localStorage).filter((k) => /rumiq-(home|wish|orders|aside|owner|chat-saved|sync-base)/.test(k))]; }""")
    aside = d.evaluate("Object.keys(JSON.parse(localStorage.getItem('rumiq-aside') || '{}'))"); left[2] = [k for k in left[2] if k != "rumiq-aside"]
    ok(left == [1, 1, []] and ANNA not in fbdb and aside == ["u_boexamplecom"], f"Ta bort konto leaves nothing of hers in the browser, and does not touch what others have there: {left} {aside}")
    # ---- ny enhet, många rum och bilder: allt syns direkt efter inloggningen, i lagom portioner
    many = [{"id": f"r{i}", "label": f"Rum {i}", "type": "sovrum", "items": [], "updated": f"2026-12-{10 + i % 18}T10:00:00Z"} for i in range(14)]
    fbdb[ANNA] = {"json": json.dumps({"saved": {"home": {"rooms": many, "at": "2026-12-27T10:00:00Z"}}}), "ts": 1}
    gens[:] = [{"id": f"{i:08d}-1111-4111-8111-111111111111", "at": f"2026-12-{1 + i}T10:00:00Z", "kind": "room", "img": "assets/img/rum/sovrum-efter-900.webp", "lib": {"project": f"r{i}", "n": 1, "w": 900, "h": 504, "items": [], "room_id": f"r{i}", "type": "sovrum"}} for i in range(10)]
    f = device(b, True); login(f); f.evaluate("location.hash = '#mitt-hem'"); f.wait_for_selector(".hem-card", state="attached", timeout=8000); f.evaluate("RQ.hemShow(document.getElementById('mh-bilder'))"); f.wait_for_selector("[data-lib-more]", state="attached", timeout=8000); f.wait_for_timeout(400)
    shown = "[...document.querySelectorAll('.hem-card')].filter((c) => !c.hidden).length"; ok([f.evaluate(shown), f.locator(".ai-lcard").count(), f.locator("#hrList > .hr-card").count()] == [9, 6, 5], "a new phone: the rooms are there at once, nine of fourteen, with six pictures and five measurements")
    f.click("[data-mh-all]"); f.click("[data-lib-more]"); f.wait_for_timeout(300); ok(f.evaluate(shown) == 14 and f.locator(".ai-lcard").count() == 10 and not f.locator("[data-lib-more]").count(), "Visa alla rum and Visa fler show the rest")
    ok(not f.errs, f"no script errors with many rooms: {f.errs[:2]}")
    # ---- kontot går inte att nå: ingen säger förhandsversion
    W["db"] = True; e = device(b, True); e.evaluate("RQ.auth.start()"); e.wait_for_function("RQ.auth.mode === 'firebase'"); e.wait_for_timeout(600); e.evaluate("RQ.shop.signIn('google.user@example.com', 'Gun', 'google'); RQ.auth.start = async () => {}; RQ.auth.mode = 'down'; RQ_CONFIG.auth.preview = false; location.hash = '#mitt-hem'"); e.wait_for_timeout(1500)
    t = e.evaluate("document.querySelector('main').textContent"); ok("örhandsversion" not in t and "når inte ditt konto" in t, "no answer from the account: the page says so, and not that it is a preview: " + repr(re.findall(r".{0,90}örhandsversion.{0,60}", t)) + str(e.evaluate("RQ.auth.mode + ' ' + RQ.currentRoute() + ' ' + !!RQ.shop.customer()")))
    ok(not d.errs and not e.errs, f"no script errors: {(d.errs + e.errs)[:3]}")
    b.close()
print(f"{n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
