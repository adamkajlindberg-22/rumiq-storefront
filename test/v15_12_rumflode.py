#!/usr/bin/env python3
"""Mitt rum, founder 29 nov (after Lovable's flow, keeping what RumIQ does better): three ways to begin (your room, the things
first, let us suggest), the shop's categories with counts in the picker, twelve at a time, a colour on the card, "x av 5
valda", the sum of the picture, friendlier photo checks (blurry, washed out, very wide), and versions with a name and a way
back to their choices. Sample rooms stay free, without an account. Run after `python3 tools/build.py`:
   python3 test/v15_12_rumflode.py"""
import http.server, io, re, socketserver, sys, tempfile, threading
from pathlib import Path
from PIL import Image, ImageFilter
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
SIGNED = "if (!localStorage.getItem('rumiq-customer')) localStorage.setItem('rumiq-customer', JSON.stringify({ email: 'test@example.com', name: 'Test', provider: 'demo-local', since: '2026-11-29T00:00:00Z' }));"

# a blurred, a washed-out and a very wide photo of a room (from a sample room), for the photo checks
TMP = Path(tempfile.mkdtemp())
src = Image.open(ROOT / "assets/img/rum/vardagsrum-1600.webp").convert("RGB")
src.filter(ImageFilter.GaussianBlur(9)).save(TMP / "suddig.jpg", quality=88)
Image.eval(src, lambda v: min(255, int(v * 2.2))).save(TMP / "ljus.jpg", quality=88)
src.crop((0, 300, 1600, 893)).resize((1600, 593)).save(TMP / "bred.jpg", quality=88)
src.save(TMP / "skarp.jpg", quality=90)


def new(b, mobile, signed=False):
    kw = dict(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900})
    if mobile:
        kw.update(is_mobile=True, has_touch=True, user_agent=UA)
    ctx = b.new_context(**kw)
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    ctx.add_init_script("localStorage.setItem('rumiq-consent', JSON.stringify({ stats: true, at: '2026-11-29' }));" + (SIGNED if signed else ""))
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e) + " @ " + (e.stack or "")[:300]))
    return ctx, pg, errs


with sync_playwright() as p:
    b = p.chromium.launch()
    for mobile in (True, False):
        tag = "390" if mobile else "1440"
        # ---- three ways to begin, sample rooms free without an account
        ctx, pg, errs = new(b, mobile)
        pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(1000)
        heads = pg.evaluate("[...document.querySelectorAll('.rm-start .h3')].map((h) => h.textContent)")
        ok(pg.evaluate("document.querySelector('.rm-empty .rm-q').textContent") == "Hur vill du börja?" and heads == ["Börja med ditt rum", "Börja med sakerna", "Låt oss föreslå"], f"{tag} Mitt rum: three ways to begin: {heads}")
        ok("Exempelrummen är fria, utan konto" in pg.evaluate("document.querySelector('.rm-start').innerText"), f"{tag} the sample rooms are free, and the page says so")
        # ---- the things first: the shop's categories with counts, colours on the card, x av 5 valda, then the room
        pg.click("[data-room-prepick]"); pg.wait_for_timeout(700)
        chips = pg.evaluate("[...document.querySelectorAll('#pickGroups .chip')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim())")
        ok(chips[0] == "Allt 21" and any(c.startswith("Belysning & atmosfär ") for c in chips), f"{tag} the picker: the shop's categories with counts: {chips[:3]}")
        ok(pg.evaluate("document.querySelectorAll('#pickGrid .pg-it').length") == 12 and "9 till" in pg.evaluate("document.getElementById('pickMore').textContent"), f"{tag} twelve at a time, Visa fler says how many more")
        pg.evaluate("document.getElementById('pickMore').click()"); pg.wait_for_timeout(200)
        ok(pg.evaluate("document.querySelectorAll('#pickGrid .pg-it').length") == 21 and not pg.evaluate("!!document.getElementById('pickMore')"), f"{tag} Visa fler shows the rest")
        pg.evaluate("document.querySelector('[data-g=\"belysning-atmosfar\"]').click()"); pg.wait_for_timeout(150)
        ok(pg.evaluate("[...document.querySelectorAll('#pickGrid .pg-b')].every((b) => RQ.byHandle(b.dataset.roomBtn).cat === 'belysning-atmosfar')"), f"{tag} a category shows only its things")
        pg.fill("#pickQ", "kudd"); pg.wait_for_timeout(150)
        ok(pg.evaluate("document.querySelector('[data-g=\"\"]').getAttribute('aria-pressed')") == "true" and pg.evaluate("[...document.querySelectorAll('#pickGrid .pg-b')].some((b) => b.dataset.roomBtn === 'lin-kuddfodral')"), f"{tag} a search looks in every category")
        pg.fill("#pickQ", ""); pg.wait_for_timeout(150)
        ok(pg.evaluate("document.getElementById('pickCount').textContent") == "0 av 5 valda" and pg.evaluate("document.getElementById('pickRoom').disabled"), f"{tag} nothing chosen: 0 av 5, Välj rum waits")
        pg.evaluate("document.querySelector('[data-pick-v=\"1\"][data-h=\"lin-kuddfodral\"]').click()"); pg.wait_for_timeout(150)
        pg.evaluate("document.querySelector('[data-room-btn=\"lysa-keramiklampa\"]').click()"); pg.wait_for_timeout(150)
        ok(pg.evaluate("document.getElementById('pickCount').textContent") == "2 av 5 valda" and pg.evaluate("document.querySelector('[data-pick-v=\"1\"][data-h=\"lin-kuddfodral\"]').getAttribute('aria-pressed')") == "true", f"{tag} a colour on the card chooses the thing in that colour: 2 av 5")
        ok("1 539 kr" in pg.evaluate("document.getElementById('pickSum').textContent").replace("\xa0", " ") and "2 saker" in pg.evaluate("document.getElementById('pickRoom').textContent"), f"{tag} the sum of what is chosen, and Välj rum · 2 saker")
        for h in ("glob-bordslampa-opalglas", "plad-ullblandning-havre", "sand-keramikvas", "svamp-uppladdningsbar-lampa"):
            pg.evaluate(f"document.querySelector('[data-room-btn=\"{h}\"]').click()"); pg.wait_for_timeout(120)
        ok(pg.evaluate("RQ.room.preList().length") == 5 and "fem saker" in pg.evaluate("document.getElementById('toast').textContent").replace("5", "fem"), f"{tag} five at most: the sixth is refused with a word")
        pg.evaluate("document.querySelector('[data-room-btn=\"svamp-uppladdningsbar-lampa\"]').click(); document.querySelector('[data-room-btn=\"sand-keramikvas\"]').click(); document.querySelector('[data-room-btn=\"glob-bordslampa-opalglas\"]').click()"); pg.wait_for_timeout(150)
        pg.evaluate("document.getElementById('pickRoom').click()"); pg.wait_for_timeout(700)
        ok(pg.evaluate("document.querySelector('.roomsheet').classList.contains('open')"), f"{tag} Välj rum opens the room choice")
        pg.evaluate("document.querySelector('.roomsheet.open [data-room-sample]').click()"); pg.wait_for_timeout(2600)
        sc = pg.evaluate("RQ.room.scene().map((x) => [x.h, x.v || 0])")
        ok(pg.evaluate("RQ.currentRoute()") == "mitt-rum" and pg.evaluate("!!document.getElementById('plCreate')") and sorted(sc) == sorted([["lin-kuddfodral", 1], ["lysa-keramiklampa", 0], ["plad-ullblandning-havre", 0]]), f"{tag} the things chosen first stand in the sample room, in their colours: {sc}")
        ok(pg.evaluate("document.getElementById('plCount').textContent") == "3 av 5 valda" and "2 338 kr" in pg.evaluate("document.getElementById('plSum').textContent").replace("\xa0", " "), f"{tag} Placera och skapa: 3 av 5 valda and the sum of the picture")
        ok(not pg.evaluate("RQ.room.preList().length"), f"{tag} the list of things first is used up")
        # a colour changed on the card changes the thing in the room
        pg.evaluate("document.getElementById('plAdd').click()"); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelector('.rmpick.open [data-pick-v=\"0\"][data-h=\"lin-kuddfodral\"]').click()"); pg.wait_for_timeout(250)
        ok(pg.evaluate("(RQ.room.scene().find((x) => x.h === 'lin-kuddfodral') || {}).v || 0") == 0, f"{tag} a colour on the card of a thing in the room changes its colour there")
        pg.evaluate("RQ.room.closePicker()"); pg.wait_for_timeout(200)
        # ---- versions: two pictures, a name, and back to the first one's choices
        pg.evaluate("document.getElementById('plCreate').click()"); pg.wait_for_selector(".ai-sheet.open .ai-result", timeout=15000); pg.wait_for_timeout(500)
        ok(not pg.evaluate("!!document.getElementById('aiName')"), f"{tag} one picture: no version controls yet")
        pg.evaluate("document.querySelector('.ai-sheet.open [data-ai-close]').click()"); pg.wait_for_timeout(400)
        pg.evaluate("RQ.room.saveScene(RQ.room.scene().filter((x) => x.h !== 'plad-ullblandning-havre'))"); pg.wait_for_timeout(500)
        pg.evaluate("document.getElementById('plCreate').click()"); pg.wait_for_selector(".ai-sheet.open .ai-result", timeout=15000); pg.wait_for_timeout(500)
        ok(pg.evaluate("document.querySelectorAll('.ai-sheet.open [data-ver]').length") == 2 and pg.evaluate("!!document.getElementById('aiName')") and pg.evaluate("!!document.getElementById('aiRestore')"), f"{tag} two pictures: Döp om and Gå tillbaka till de här valen")
        pg.evaluate("document.getElementById('aiName').click()"); pg.wait_for_timeout(150)
        pg.fill("#aiNameI", "Utan pläden"); pg.evaluate("document.getElementById('aiNameF').requestSubmit()"); pg.wait_for_timeout(300)
        ok("Utan pläden" in pg.evaluate("document.querySelector('.ai-sheet.open .ai-result').innerText") and "Utan pläden" in pg.evaluate("document.querySelector('.ai-sheet.open [data-ver][aria-pressed=true]').getAttribute('aria-label')"), f"{tag} the version carries its name")
        pg.evaluate("document.querySelector('.ai-sheet.open [data-ver=\"0\"]').click()"); pg.wait_for_timeout(300)
        pg.evaluate("document.getElementById('aiRestore').click()"); pg.wait_for_timeout(900)
        ok(not pg.evaluate("document.querySelector('.ai-sheet').classList.contains('open')") and pg.evaluate("RQ.room.inScene('plad-ullblandning-havre')") and "tillbaka" in pg.evaluate("document.getElementById('toast').textContent"), f"{tag} Gå tillbaka: the first version's things are in the room again")
        ok(not errs, f"{tag} no page errors: {errs[:2]}")
        ctx.close()

        # ---- Låt oss föreslå: a room, then the suggestion by itself
        ctx, pg, errs = new(b, mobile)
        pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(900)
        pg.click("[data-room-suggestgo]"); pg.wait_for_timeout(600)
        pg.evaluate("document.querySelector('.roomsheet.open [data-room-sample]').click()"); pg.wait_for_timeout(3600)
        ok(pg.evaluate("RQ.currentRoute()") == "mitt-rum" and len(pg.evaluate("RQ.room.scene()")) >= 3, f"{tag} Låt oss föreslå: the room gets suggested things by itself: {len(pg.evaluate('RQ.room.scene()'))}")
        ok(not errs, f"{tag} suggest: no page errors: {errs[:2]}")
        ctx.close()

    # ---- photo checks (own photo: signed in)
    ctx, pg, errs = new(b, True, signed=True)
    pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(900)
    for f, want in (("suddig.jpg", "suddig"), ("ljus.jpg", "vita partier"), ("bred.jpg", "väldigt bred"), ("skarp.jpg", None)):
        pg.evaluate("RQ.room.openSetup()"); pg.wait_for_timeout(400)
        pg.set_input_files(".roomsheet.open input[type=file]:not([capture])", str(TMP / f)); pg.wait_for_timeout(1800)
        txt = pg.evaluate("document.querySelector('.roomsheet').innerText")
        checking = pg.evaluate("!!document.querySelector('.roomsheet.open .sheet-check:not([hidden])')")
        if want:
            ok(checking and want in txt and "Använd ändå" in txt, f"photo check: {f} gets a friendly word ({want}) and can still be used")
        else:
            ok(not checking, f"photo check: a sharp, well-lit photo goes straight in")
        pg.evaluate("RQ.room.closeSetup && RQ.room.closeSetup()"); pg.wait_for_timeout(200)
    ok(not errs, f"photo: no page errors: {errs[:2]}")
    ctx.close()

    # ---- how each thing lies or stands, and which way it faces (founder 29 nov): chosen on the pin, sent with it to the AI
    for mobile in (True, False):
        tag = "390" if mobile else "1440"
        ctx, pg, errs = new(b, mobile)
        pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(700)
        pg.evaluate("RQ.room.place({ room: 'vardagsrum', items: [{ h: 'plad-ullblandning-havre' }, { h: 'lin-kuddfodral' }, { h: 'flatad-forvaringskorg' }, { h: 'glob-bordslampa-opalglas' }] })"); pg.wait_for_timeout(2200)
        pg.evaluate("document.querySelector('[data-pick=\"plad-ullblandning-havre\"]').click()"); pg.wait_for_timeout(400)
        poses = pg.evaluate("[...document.querySelectorAll('#plPin [data-pose]')].map((b) => b.textContent)")
        ok(poses == ["AI:n väljer", "Vikt", "Över kanten", "Utbredd"] and pg.evaluate("document.querySelector('#plPin [data-pose=\"\"]').getAttribute('aria-pressed')") == "true", f"{tag} a throw: how it lies, the AI chooses until you do: {poses}")
        ok(not pg.evaluate("!!document.querySelector('#plPin [data-face]')"), f"{tag} a throw is not asked which way it faces")
        pg.evaluate("document.querySelector('#plPin [data-pose=\"kant\"]').click()"); pg.wait_for_timeout(300)
        pin = pg.evaluate("RQ.room.pins().find((x) => x.h === 'plad-ullblandning-havre')")
        ok(pin["pose"] == "kant" and pin["kind"] == "throw" and pin["face"] is None, f"{tag} Över kanten goes with the pin to the AI: {pin.get('pose')}, {pin.get('kind')}")
        ok("över kanten" in pg.evaluate("document.querySelector('[data-pick=\"plad-ullblandning-havre\"]').textContent") and pg.evaluate("document.querySelector('#plPin [data-pose=\"kant\"]').getAttribute('aria-pressed')") == "true", f"{tag} the list and the pin say it")
        ok("Så blir den i AI-bilden" in pg.evaluate("document.getElementById('plPin').innerText"), f"{tag} the pin says it shows in the AI picture (the preview shows the place)")
        pg.evaluate("document.querySelector('[data-pick=\"lin-kuddfodral\"]').click()"); pg.wait_for_timeout(400)
        ok(pg.evaluate("[...document.querySelectorAll('#plPin [data-pose]')].map((b) => b.dataset.pose)") == ["", "lutad", "liggande"], f"{tag} a cushion: leaning or lying")
        pg.evaluate("document.querySelector('[data-pick=\"flatad-forvaringskorg\"]').click()"); pg.wait_for_timeout(400)
        faces = pg.evaluate("[...document.querySelectorAll('#plPin [data-face]')].map((b) => b.textContent)")
        ok(faces == ["AI:n väljer", "Åt vänster", "Rakt fram", "Åt höger"], f"{tag} the basket: which way it faces: {faces}")
        pg.evaluate("document.querySelector('#plPin [data-face=\"hoger\"]').click()"); pg.wait_for_timeout(300)
        ok(pg.evaluate("RQ.room.pins().find((x) => x.h === 'flatad-forvaringskorg').face") == "hoger", f"{tag} Åt höger goes with the pin")
        pg.evaluate("document.querySelector('#plPin [data-face=\"\"]').click()"); pg.wait_for_timeout(300)
        ok(pg.evaluate("RQ.room.pins().find((x) => x.h === 'flatad-forvaringskorg').face") is None, f"{tag} AI:n väljer takes the choice away again")
        pg.evaluate("document.querySelector('[data-pick=\"glob-bordslampa-opalglas\"]').click()"); pg.wait_for_timeout(400)
        ok(not pg.evaluate("!!document.querySelector('#plPin [data-face], #plPin [data-pose]')"), f"{tag} a round lamp is asked neither")
        pg.reload(); pg.wait_for_timeout(1500)
        ok(pg.evaluate("RQ.room.pins().find((x) => x.h === 'plad-ullblandning-havre').pose") == "kant", f"{tag} the choice is kept after a reload")
        ok(not errs, f"{tag} pose: no page errors: {errs[:2]}")
        ctx.close()

    # ---- English
    ctx, pg, errs = new(b, False)
    pg.add_init_script("localStorage.setItem('rumiq-lang', JSON.stringify('en'));")
    pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(1100)
    t = pg.evaluate("document.querySelector('.rm-empty').innerText")
    ok("How would you like to start?" in t and "Start with the things" in t and "Let us suggest" in t, f"en: the three ways to begin in English: {t[:120]!r}")
    pg.click("[data-room-prepick]"); pg.wait_for_timeout(500)
    ok("0 of 5 chosen" in pg.evaluate("document.getElementById('pickCount').textContent") and "Choose things" in pg.evaluate("document.getElementById('pickTitle').textContent"), "en: the picker in English")
    pg.goto(BASE + "mitt-rum/"); pg.wait_for_timeout(600)
    pg.evaluate("RQ.room.place({ room: 'vardagsrum', items: [{ h: 'plad-ullblandning-havre' }] })"); pg.wait_for_timeout(2000)
    pg.evaluate("document.querySelector('[data-pick=\"plad-ullblandning-havre\"]').click()"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('#plPin [data-pose=\"kant\"]').click()"); pg.wait_for_timeout(400)
    t = pg.evaluate("document.getElementById('plPin').innerText") + pg.evaluate("document.querySelector('[data-pick=\"plad-ullblandning-havre\"]').innerText")
    ok("How should it lie?" in t and "Over the edge" in t and "over the edge" in t and "Över" not in t, f"en: how it lies, in English: {t[:160]!r}")
    ctx.close()
    b.close()

print(f"{n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
