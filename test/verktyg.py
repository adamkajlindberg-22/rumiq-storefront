#!/usr/bin/env python3
"""The tools show the room (round of 25 dec).
1 every room proposal starts with a picture of a sample room with the things in place, for every kind of room;
2 "Ett annat förslag" and another room draw a new picture, a tap on it opens Mitt rum;
3 Hitta rätt: the picture comes before the products, and its button takes the same things along;
4 Placera och skapa: another suggestion in one tap, Ångra brings the first one back, the bar stays off the foot of the site;
5 Skapa fritt: a tip while the picture is made, the three buttons on one row on a phone;
6 Svep tillsammans: the room you agree on is a room, not five small pictures;
7 all of it in English.
Run after `python3 tools/build.py`:  python3 test/verktyg.py"""
import http.server, re, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
LIVE = re.search(r'LIVE = r"""(.*?)"""', (ROOT / "test/skapa.py").read_text(encoding="utf-8"), re.S).group(1)
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: Handler(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}));%s}catch(e){}"


def page(b, path, w, h, extra="", still=False):
    mob = w < 700
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob, locale="sv-SE", service_workers="block", **({"reduced_motion": "reduce"} if still else {}))
    c.add_init_script(INIT % extra)
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)[:160]))
    p.goto(BASE + path)
    p.wait_for_function("!!(window.RQ && RQ.room && RQ.hem && document.querySelector('#view').children.length)")
    p.wait_for_timeout(500)
    return c, p


SLOT = "(o) => { let d = document.getElementById('x3'); if (!d) { d = document.createElement('div'); d.id = 'x3'; document.querySelector('main').prepend(d); } d.innerHTML = RQ.hem.slot(o); scrollTo(0, 0); }"
ON = "!!document.querySelector('%s .rsk.on .rsk-b[src^=\"data:image/jpeg\"]')"
WIDE = "document.documentElement.scrollWidth <= innerWidth + 1"

with sync_playwright() as pw:
    b = pw.chromium.launch()

    for w, h in ((390, 844), (1360, 860)):
        t = f"[{w}]"
        # 1 + 2 the proposal card
        c, p = page(b, "butik/", w, h)
        for kind in ("vardagsrum", "sovrum", "kok", "hall", "badrum", "hemmakontor", "uteliv"):
            p.evaluate(SLOT, {"type": kind, "style": "skandinavisk"})
            p.wait_for_function(ON % "#x3", timeout=9000)
            r = p.evaluate("""() => { const c = document.querySelector('#x3 .hem-prop'), f = c.querySelector('.rsk'), b = f.getBoundingClientRect(), hs = f.dataset.rskI.split(',').map((x) => x.split('.')[0]);
              return { kind: f.dataset.rsk, wide: b.width / c.clientWidth, ratio: b.width / b.height, alt: f.querySelector('.rsk-b').alt, cap: f.querySelector('figcaption').innerText, n: hs.length, lamps: hs.filter((x) => /lampa/.test(x)).length,
                own: hs.every((x) => [...c.querySelectorAll('.hem-prop-items li')].some((l) => l.dataset.h === x || (l.querySelector('[data-h]') || {}).dataset?.h === x || l.innerHTML.includes(x))) }; }""")
            ok(r["kind"] == kind and r["wide"] > 0.8 and 1.7 < r["ratio"] < 1.9 and r["alt"] and r["cap"].startswith("Exempelrum"), f"{t} {kind}: the room with the things in place: {r}")
            ok(1 <= r["n"] <= 5 and r["lamps"] <= 1 and r["own"], f"{t} {kind}: only things from the proposal, one lamp at most: {r}")
        p.evaluate(SLOT, {"type": "vardagsrum", "style": "skandinavisk"})
        p.wait_for_function(ON % "#x3")
        a = p.evaluate("document.querySelector('#x3 .rsk').dataset.rskI")
        p.evaluate("document.querySelector('#x3 [data-hem-reroll]').click()")
        p.wait_for_function(ON % "#x3")
        ok(p.evaluate("document.querySelector('#x3 .rsk').dataset.rskI") != a, f"{t} another suggestion draws another room")
        p.evaluate("document.querySelector('#x3 [data-hem-type=sovrum]').click()")
        p.wait_for_function(ON % "#x3")
        ok(p.evaluate("document.querySelector('#x3 .rsk').dataset.rsk") == "sovrum", f"{t} another room type draws that room")
        ok(p.evaluate(WIDE), f"{t} nothing sticks out")
        p.evaluate("document.querySelector('#x3 .rsk').click()")
        p.wait_for_function("RQ.room.scene().length > 0", timeout=9000)
        ok(True, f"{t} a tap on the picture opens Mitt rum with the things")
        ok(not p.errs, f"{t} no script errors: {p.errs[:2]}")
        c.close()

        # 3 Hitta rätt
        c, p = page(b, "hitta-ratt/", w, h)
        p.wait_for_selector("#gQ1", timeout=9000)
        p.click("#gQ1 :text-is('Sovrum')")
        p.click("#gQ2 :text-is('Varmare belysning')")
        p.wait_for_timeout(300)
        p.evaluate("document.querySelector('#gOut').children.length || document.getElementById('gGo').click()")
        p.wait_for_selector("#gOut .hr-shot", timeout=9000)
        p.evaluate("document.querySelector('#gOut .hr-shot').scrollIntoView()")
        p.wait_for_function(ON % "#gOut", timeout=9000)
        r = p.evaluate("""() => { const s = document.querySelector('#gOut .hr-shot'), g = document.querySelector('#gOut .grid'), f = s.querySelector('.rsk'); return { first: s.getBoundingClientRect().top < g.getBoundingClientRect().top,
          pic: f.dataset.rskI.split(',').map((x) => x.split('.')[0]).join(), btn: s.querySelector('[data-room-all]').dataset.roomAll, text: s.querySelector('p').innerText, n: document.querySelectorAll('#gOut [data-room-all]').length }; }""")
        ok(r["first"] and r["n"] == 1, f"{t} Hitta rätt: the room before the products, one way in: {r}")
        ok(r["pic"] == r["btn"] and r["text"].startswith(f"{len(r['pic'].split(','))} sak"), f"{t} Hitta rätt: the button takes along what the picture shows: {r}")
        ok("glod-doftljus-keramik" in r["pic"] and r["pic"].count("lampa") == 1, f"{t} Hitta rätt: one lamp, and what it leaves room for: {r['pic']}")
        one = p.evaluate("""() => { const g = document.getElementById('gmax'); return !!g; }""")
        p.fill("#gmax", "350")
        p.click("#gGo")
        p.wait_for_timeout(600)
        q = p.evaluate("(() => { const s = document.querySelector('#gOut .hr-shot'); return s && [s.querySelector('p').innerText, s.querySelector('[data-room-all]').innerText.trim()]; })()")
        ok(one and q and q[0].startswith("1 sak på plats") and "Prova den i" in q[0] and q[1] == "Se den i ditt rum", f"{t} Hitta rätt: one thing is 'den', not 'dem': {q}")
        ok(p.evaluate(WIDE) and not p.errs, f"{t} Hitta rätt: nothing sticks out, no errors: {p.errs[:2]}")
        c.close()

        # 4 Placera och skapa
        c, p = page(b, "", w, h)
        p.evaluate("RQ.room.place({ room: 'vardagsrum', items: [] })")
        p.wait_for_selector("[data-pl-suggest]", timeout=9000)
        p.wait_for_timeout(900)
        S = "RQ.room.scene().map((x) => x.h).join()"
        ok(p.evaluate("document.getElementById('plAgain').hidden"), f"{t} no 'Ett annat förslag' before there is a suggestion")
        p.click("[data-pl-suggest]")
        p.wait_for_timeout(700)
        seen = [p.evaluate(S)]
        for i in range(2):
            p.click("#plAgain")
            p.wait_for_timeout(600)
            seen.append(p.evaluate(S))
        ok(len(set(seen)) == 3 and all(1 <= len(s.split(",")) <= 5 for s in seen), f"{t} each tap gives another set: {seen}")
        ok(p.evaluate("document.querySelector('#pl, main').innerText.includes('Nytt förslag: ')"), f"{t} and says so, with the sum")
        p.evaluate("RQ.room.undo()")
        p.wait_for_timeout(400)
        ok(p.evaluate(S) == seen[1], f"{t} one step back brings the last set back: {p.evaluate(S)}")
        p.evaluate("RQ.room.redo ? 0 : 0")
        p.evaluate("RQ.room.remove ? RQ.room.remove(RQ.room.scene()[0].h) : 0")
        p.wait_for_timeout(400)
        ok(p.evaluate("document.getElementById('plAgain').hidden"), f"{t} your own change keeps your room: the button steps back")
        if w < 700:
            p.evaluate("document.querySelector('footer.site').scrollIntoView()")
            p.wait_for_timeout(700)
            ok(p.evaluate("document.querySelector('.pl-go').classList.contains('aside')"), f"{t} the bar leaves the foot of the site alone")
            p.evaluate("scrollTo(0, 0)")
            p.wait_for_timeout(700)
            ok(not p.evaluate("document.querySelector('.pl-go').classList.contains('aside')"), f"{t} and is back when you are")
        ok(p.evaluate(WIDE) and not p.errs, f"{t} Placera och skapa: nothing sticks out, no errors: {p.errs[:2]}")
        c.close()

        # 5 Skapa fritt (the server is pretended, as in test/skapa.py)
        c, p = page(b, "#skapa", w, h, still=True)
        p.wait_for_selector(".sk-pl", timeout=15000)
        p.evaluate(LIVE, {"ok": True})
        p.evaluate("window.__wait = 1500")
        p.set_input_files(".sk-comp [data-sk-file]", str(ROOT / "assets/img/rum/sovrum-fore-900.webp"))
        p.wait_for_selector(".sk-msg.photo img")
        p.fill("#skText", "Måla väggen grön")
        p.click("#skSend")
        p.wait_for_selector(".sk-tip", timeout=6000)
        r = p.evaluate("(() => { const a = document.querySelector('.sk-tip'), b = a.getBoundingClientRect(), o = a.closest('.sk-wait').getBoundingClientRect(); return [a.innerText, b.left - o.left, o.right - b.right]; })()")
        ok(r[0].startswith("Medan du väntar") and len(r[0]) > 40 and r[1] >= 8 and r[2] >= 8, f"{t} a tip while you wait, clear of the edges: {r}")
        p.wait_for_selector(".sk-msg.pic[data-pic] .sk-tools", timeout=9000)
        p.wait_for_timeout(300)
        r = p.evaluate("[...document.querySelectorAll('.sk-msg.pic[data-pic] .sk-tools .btn')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), e.scrollWidth <= e.clientWidth + 1]; })")
        ok(len(r) == 3 and len({x[0] for x in r}) == 1 and all(x[1] >= 40 and x[2] for x in r), f"{t} Dela, Ladda ner, Ny variant on one row: {r}")
        ok(p.evaluate(WIDE) and not p.errs, f"{t} Skapa fritt: nothing sticks out, no errors: {p.errs[:2]}")
        c.close()

        # 6 Svep tillsammans
        c, p = page(b, "butik/", w, h)
        hs = p.evaluate("RQ.PRODUCTS.filter((x) => x.rooms.includes('vardagsrum')).slice(0, 6).map((x) => x.handle)")
        p.evaluate("RQ.shop.signIn('kund@example.se', 'Kund', 'email')")
        p.goto("about:blank")
        p.goto(BASE + "svep-ihop/#svep-ihop-111100_111000." + ".".join(hs) + "~Anna_Erik")
        p.wait_for_selector("[data-gr-room]", timeout=9000)
        p.click("[data-gr-room]")
        p.wait_for_selector(".gr-room", timeout=9000)
        p.evaluate("document.querySelector('.gr-room').scrollIntoView()")
        p.wait_for_function(ON % ".gr-room", timeout=9000)
        r = p.evaluate("(() => { const f = document.querySelector('.gr-room .rsk').getBoundingClientRect(), c = document.querySelector('.gr-room').getBoundingClientRect(); return [!!document.querySelector('.gr-room-ims'), f.width / c.width, f.height]; })()")
        ok(not r[0] and r[1] > 0.8 and r[2] > 120, f"{t} the group sees its room, large: {r}")
        ok(p.evaluate(WIDE) and not p.errs, f"{t} the group: nothing sticks out, no errors: {p.errs[:2]}")
        c.close()

    # 7 English
    c, p = page(b, "butik/", 390, 844, "localStorage.setItem('rumiq-lang',JSON.stringify('en'));")
    p.evaluate(SLOT, {"type": "kok", "style": "skandinavisk"})
    p.wait_for_function(ON % "#x3")
    p.wait_for_timeout(500)
    r = p.evaluate("[document.querySelector('#x3 .rsk figcaption').innerText, document.querySelector('#x3 .rsk-b').alt]")
    ok(r[0].startswith("Sample room") and "saker" not in r[0] and r[1] == "The things in place in a sample room", f"[en] the picture: {r}")
    p.evaluate("RQ.room.place({ room: 'vardagsrum', items: [] })")
    p.wait_for_selector("[data-pl-suggest]")
    p.wait_for_timeout(900)
    p.click("[data-pl-suggest]")
    p.wait_for_timeout(600)
    p.click("#plAgain")
    p.wait_for_timeout(700)
    t = p.evaluate("document.querySelector('main').innerText")
    ok("New suggestion: " in t and "Another suggestion" in t and "förslag" not in t, "[en] Placera och skapa")
    tips = re.findall(r'"([^"]+)"', re.search(r"const TIPS = \{(.*?)\};", (ROOT / "assets/js/skapa.js").read_text(encoding="utf-8"), re.S).group(1))
    left = p.evaluate("(l) => { const d = document.createElement('div'); d.id = 'x4'; d.innerHTML = l.map((x) => `<p>${x}</p>`).join(''); document.querySelector('main').prepend(d); return new Promise((ok) => setTimeout(() => ok([...d.children].map((e) => e.textContent).filter((x) => l.includes(x))), 500)); }", tips)
    ok(len(tips) >= 18 and not left, f"[en] every tip: {left[:3]}")
    ok(not p.errs, f"[en] no script errors: {p.errs[:2]}")
    c.close()
    b.close()

print(f"verktyg: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
