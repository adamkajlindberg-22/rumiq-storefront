"""Kliv in i rummet (djup.js): the look Mjuk kväll opens with its photo as a room with depth."""
import http.server, os, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT.parent), **k)
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), H); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/{ROOT.name}/"
AXE = os.environ.get("AXE"); n = 0; fails = []
def ok(c, m):
    global n
    n += 1
    if not c: fails.append(m); print("  FAIL", m)
GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
def new(b, w, h, touch=False, extra="", **k):
    c = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, locale="sv-SE", **k)
    c.add_init_script("try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now())}catch(e){}" + extra)
    p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e))); return c, p, errs
def go(p, r="look-mjuk-kvall/", wait=900):
    p.goto(BASE + r, wait_until="load"); p.wait_for_timeout(wait); p.evaluate("(document.getElementById('ckNeed') || { click() {} }).click()"); p.wait_for_timeout(300)
ON = "document.querySelector('.ld-stage') && document.querySelector('.ld-stage').classList.contains('on')"
SCROLL = "(q) => { const s = document.querySelector('#ld'); scrollTo(0, (s.offsetHeight - s.querySelector('.ld-stick').offsetHeight) * q); }"
FREE = """() => { const bad = []; for (const b of document.querySelectorAll('#ldAct .btn')) { const r = b.getBoundingClientRect(); for (const [x, y] of [[r.left + 8, r.top + 8], [r.right - 8, r.bottom - 8], [r.left + r.width / 2, r.top + r.height / 2]]) { const e = document.elementFromPoint(x, y); if (!e || !b.contains(e)) bad.push(b.textContent + ' ' + (e && e.className)); } } return bad; }"""
with sync_playwright() as pw:
    b = pw.chromium.launch(args=GL)
    for w, h, touch in ((1440, 900, False), (390, 844, True), (375, 667, True), (320, 568, True), (820, 1180, True), (844, 390, True)):
        t = f"[{w}x{h}]"; c, p, errs = new(b, w, h, touch); go(p)
        try: p.wait_for_function(ON, timeout=15000)
        except Exception: pass
        ok(p.evaluate(ON), f"{t} the room opens over the photo")
        ok(p.evaluate("document.querySelectorAll('h1').length") == 1 and p.evaluate("document.querySelector('.ld h1').textContent") == "Mjuk kväll", f"{t} one h1, the look's name")
        ok(p.evaluate(FREE) == [], f"{t} Handla looken and Se sakerna are free on the first screen: {p.evaluate(FREE)}")
        ok(p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{t} nothing sticks out sideways")
        ok(p.evaluate("[...document.querySelectorAll('.ld-stage .hs')].length") == 4, f"{t} a dot for each of the four things")
        way = set() # on the way in every thing passes with its dot in sight
        for q in (.3, .36, .5, .75, 1): p.evaluate(SCROLL, q); p.wait_for_timeout(1100); way |= set(p.evaluate("document.querySelector('.ld-stage').classList.contains('dots') ? [...document.querySelectorAll('.ld-stage .hs:not([hidden])')].map((h) => h.dataset.hs) : []"))
        ok(len(way) == 4 or h < 400, f"{t} all four things show their dot on the way in: {sorted(way)}")
        s = p.evaluate("[document.querySelector('.ld-copy').classList.contains('off'), document.querySelector('.ld-stage').classList.contains('dots'), [...document.querySelectorAll('.ld-stage .hs')].filter((h) => !h.hidden).length]")
        ok(s[0] and s[1] and s[2] >= (4 if w == 1440 else 1), f"{t} inside the room: the words are gone and the dots are there: {s}")
        if w in (1440, 390):
            p.evaluate("[...document.querySelectorAll('.ld-stage .hs')].find((h) => h.dataset.hs === 'lin-kuddfodral').click()"); p.wait_for_timeout(700)
            ok("Lin kuddfodral" in p.evaluate("(document.querySelector('.sheet.open') || { innerText: '' }).innerText"), f"{t} a dot opens the quick look"); p.keyboard.press("Escape"); p.wait_for_timeout(500)
            p.evaluate(SCROLL, 0); p.wait_for_timeout(1800); ok(not p.evaluate("document.querySelector('.ld-copy').classList.contains('off')"), f"{t} back at the top the words are back")
            p.evaluate("document.querySelector('#ldAct .btn').click()"); p.wait_for_timeout(900)
            ok("Visa varukorgen" in p.evaluate("document.querySelector('#ldAct').innerText"), f"{t} bought: the button says Visa varukorgen"); p.keyboard.press("Escape"); p.wait_for_timeout(500)
            p.evaluate("document.querySelector('[data-ld-list]').click()"); p.wait_for_timeout(1800)
            r = p.evaluate("document.querySelector('.lp-grid').getBoundingClientRect().top"); ok(0 < r < h * .4, f"{t} Se sakerna goes to the things: {r}")
            if AXE:
                p.evaluate(SCROLL, 0); p.wait_for_timeout(1500); p.evaluate(open(AXE).read()); v = p.evaluate("axe.run('#view', { resultTypes: ['violations'] }).then((r) => r.violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => x.id + ' ' + x.nodes[0].target))"); ok(v == [], f"{t} axe: {v}")
            p.evaluate("location.hash = '#looks'"); p.wait_for_timeout(900); ok(p.evaluate("!document.querySelector('.ld-cv')"), f"{t} leaving the page takes the room down")
        ok(errs == [], f"{t} no script errors: {errs}"); c.close()
    # less motion, and saving data: the look page with its still picture, dots in sight, no extra scroll
    for name, extra, k in (("less motion", "", {"reduced_motion": "reduce"}), ("saving data", "Object.defineProperty(navigator,'connection',{value:{saveData:true}});", {})):
        c, p, errs = new(b, 390, 844, True, extra, **k); got = []; p.on("request", lambda r: got.append(r.url)); go(p, wait=1500)
        ok(p.evaluate("!document.querySelector('.ld') && document.querySelectorAll('.lp-stage .hs:not([hidden])').length === 4"), f"[{name}] the still picture with its four dots"); ok(not any("/img/djup/" in u for u in got), f"[{name}] the layers are not fetched"); ok(errs == [], f"[{name}] no script errors: {errs}"); c.close()
    # no 3D, or a layer that does not arrive: the photo, the words and the dots stand still
    for name, extra, block in (("no WebGL", "HTMLCanvasElement.prototype.getContext=((o)=>function(t,...a){return /webgl/.test(t)?null:o.call(this,t,...a)})(HTMLCanvasElement.prototype.getContext);", None), ("a missing layer", "", "**/img/djup/**/soffa.webp")):
        c, p, errs = new(b, 1440, 900, False, extra)
        if block: p.route(block, lambda r: r.abort())
        go(p, wait=2500); s = p.evaluate("(() => { const l = document.querySelector('#ld'), st = l.querySelector('.ld-stick'); return [l.classList.contains('still'), l.offsetHeight === st.offsetHeight, getComputedStyle(l.querySelector('.hs')).opacity, !l.querySelector('canvas')]; })()")
        ok(s == [True, True, "1", True], f"[{name}] the photo stands still with its dots, no extra scroll: {s}"); ok(errs == [], f"[{name}] no script errors: {errs}"); c.close()
    # a clock that is set back (the computer woke, a slow tab) must not throw the camera out of the room
    c, p, errs = new(b, 1440, 900); go(p); p.wait_for_function(ON, timeout=15000)
    p.evaluate("(() => { const r = window.requestAnimationFrame; let n = 0; window.requestAnimationFrame = (f) => r((t) => f(++n % 3 ? t : t - 5000)); })()"); p.evaluate(SCROLL, 1); p.wait_for_timeout(2500)
    r = p.evaluate("[...document.querySelectorAll('.ld-stage .hs')].map((h) => parseFloat(h.style.left))"); ok(len(r) == 4 and all(0 < x < 1440 for x in r), f"[clock set back] the camera stays in the room: {r}"); c.close()
    # the page as it is served already has the room's layout, so nothing jumps when the script draws it
    c = b.new_context(viewport={"width": 1440, "height": 900}, java_script_enabled=False); p = c.new_page(); p.goto(BASE + "look-mjuk-kvall/"); r = p.locator(".ld-stick").bounding_box()
    ok(r and r["width"] == 1440 and r["height"] > 800 and p.locator(".ld h1").inner_text() == "Mjuk kväll" and p.locator("#ldAct .btn").count() == 2, f"[served page] the room fills the screen before any script has run: {r}"); c.close()
    # the other looks are as before, and the English page has its words
    c, p, errs = new(b, 1440, 900); go(p, "look-sov-gott/"); ok(p.evaluate("!document.querySelector('.ld') && !!document.querySelector('.lp-stage .hs')"), "the other looks keep their page")
    c.close(); c, p, errs = new(b, 1440, 900, False, "localStorage.setItem('rumiq-lang', JSON.stringify('en'));"); go(p, wait=2500); tx = p.evaluate("document.querySelector('#view').innerText")
    ok("Scroll and step into the room" in tx and "See the things" in tx and "Se sakerna" not in tx, "[en] the scene speaks English"); c.close(); b.close()
srv.shutdown(); print(f"{n - len(fails)} of {n} checks passed"); sys.exit(1 if fails else 0)
