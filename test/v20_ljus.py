#!/usr/bin/env python3
"""23 Dec: day or evening in Placera och skapa (the lamps light the photo itself), before/after that a finger can take hold of
anywhere, and the fixes from the second full check. Run after `python3 tools/build.py`:  python3 test/v20_ljus.py"""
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


srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"


def new(b, w, h, m, calm=True):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=m, has_touch=m, locale="sv-SE", **({"reduced_motion": "reduce"} if calm else {}))
    c.route(re.compile(r"^https?://(?!127)"), lambda r: r.abort()); c.add_init_script(INIT); pg = c.new_page(); pg.set_default_timeout(9000); er = []; pg.on("pageerror", lambda e: er.append(str(e)[:200])); return c, pg, er


def swipe(pg, x0, y0, x1, y1, steps=8):
    cdp = pg.context.new_cdp_session(pg); cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y0}]})
    for i in range(1, steps + 1):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x0 + (x1 - x0) * i / steps, "y": y0 + (y1 - y0) * i / steps}]}); pg.wait_for_timeout(16)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); cdp.detach(); pg.wait_for_timeout(150)


OPEN = "([r, l]) => RQ.room.openWith({ room: r, items: l.map((h) => ({ h })) })"
MASK = "(() => { const s = getComputedStyle(document.querySelector('#plStage .rm-lit')); return s.maskImage || s.webkitMaskImage; })()"
VAL = "+document.querySelector('.bav .ba-range').value"

with sync_playwright() as p:
    b = p.chromium.launch()
    for t, w, h, m in (("390", 390, 844, True), ("1440", 1440, 900, False)):
        c, pg, er = new(b, w, h, m)
        # ---- evening
        pg.goto(BASE + "mitt-rum/"); pg.wait_for_function("!!(window.RQ && RQ.room && RQ.room.openWith)"); pg.wait_for_timeout(400)
        pg.evaluate(OPEN, ["vardagsrum", ["lysa-keramiklampa", "lin-kuddfodral", "affisch-linje-ekram"]]); pg.wait_for_selector("#plLight:not([hidden])")
        ok(pg.evaluate("[...document.querySelectorAll('#plLight button')].map((e) => e.innerText.trim() + e.getAttribute('aria-pressed')).join()") == "Dagtrue,Kvällfalse", f"[{t}] day and evening stand on the picture, day is on")
        r = pg.evaluate("(() => { const s = document.querySelector('#plStage').getBoundingClientRect(), l = document.querySelector('#plLight').getBoundingClientRect(), k = document.querySelector('#plLight button').getBoundingClientRect(); return [l.right <= innerWidth, l.top >= s.top, l.bottom <= s.bottom, k.height]; })()"); ok(all(r[:3]) and r[3] >= (44 if m else 40), f"[{t}] the switch lies inside the picture and is large enough: {r}")
        ok(pg.evaluate("getComputedStyle(document.querySelector('#plStage .rm-lit')).opacity") == "0", f"[{t}] by day the photo is as it is")
        pg.click('[data-light-set="1"]'); pg.wait_for_timeout(200)
        ok(pg.evaluate("getComputedStyle(document.querySelector('#plStage .rm-lit')).opacity") == "1" and "brightness" in pg.evaluate("getComputedStyle(document.querySelector('#plStage .pl-bg')).filter"), f"[{t}] evening: the photo is dimmed and the lit copy shows")
        m0 = pg.evaluate(MASK); ok(m0.count("radial-gradient") == 1, f"[{t}] one lamp, one light: {m0[:80]}")
        lum = pg.evaluate("['lin-kuddfodral', 'affisch-linje-ekram'].map((h) => +document.querySelector(`[data-thing=\"${h}\"]`).style.getPropertyValue('--lum'))"); ok(lum[0] > lum[1] + 0.05, f"[{t}] the cushion beside the lamp is lighter than the print far away: {lum}")
        ok(pg.evaluate("[...document.querySelectorAll('.rm-item.glows')].map((e) => e.dataset.thing).join()") == "lysa-keramiklampa", f"[{t}] only the lamp glows")
        ok("lyser" in pg.inner_text("#plHint"), f"[{t}] the line under the picture says what you see")
        pg.evaluate("RQ.room.movePin('lysa-keramiklampa', 30, 86)"); pg.wait_for_timeout(200); ok(pg.evaluate(MASK) != m0, f"[{t}] the light follows the lamp")
        pg.reload(); pg.wait_for_selector("#plLight:not([hidden])"); ok(pg.evaluate("document.querySelector('#plStage').classList.contains('night')"), f"[{t}] evening stays on when you come back")
        pg.evaluate("RQ.room.remove('lysa-keramiklampa')"); pg.click('[data-light-set="0"]'); pg.click('[data-light-set="1"]'); pg.wait_for_timeout(150)
        ok("släckt" in pg.inner_text("#plHint") and pg.is_visible("#plLamp"), f"[{t}] no lamp: the room is dark and a lamp is one tap away")
        pg.click("#plLamp"); pg.wait_for_timeout(300); ok(pg.evaluate("document.querySelector('[data-g=\"belysning-atmosfar\"]').getAttribute('aria-pressed')") == "true", f"[{t}] the picker opens at the lamps"); pg.evaluate("RQ.room.closePicker()")
        pg.click('[data-light-set="0"]')
        # ---- the picture never slides aside because a rug hangs over the edge
        pg.evaluate(OPEN, ["kok", ["lysa-keramiklampa", "strand-jutematta"]]); pg.wait_for_timeout(700)
        r = pg.evaluate("(() => { const s = document.querySelector('#plStage'), i = document.querySelector('.pl-bg').getBoundingClientRect(), q = s.getBoundingClientRect(); return [s.scrollWidth - Math.round(document.querySelector('#plIn').offsetWidth), i.left - q.left, i.right - q.right]; })()"); ok(r[0] <= 1 and r[1] <= 1 and r[2] >= -1, f"[{t}] the kitchen fills its frame with a rug in it: {r}")
        # ---- an empty room offers the two ways on once
        pg.evaluate("RQ.room.scene().forEach((x) => RQ.room.remove(x.h))"); pg.wait_for_timeout(250)
        ok(pg.evaluate("[...document.querySelectorAll('#pl button')].filter((e) => e.offsetParent && /^(Föreslå saker|Lägg till en sak)$/.test(e.innerText.trim())).length") == 2 and pg.is_hidden("#plLight"), f"[{t}] empty: Föreslå saker and Lägg till en sak once each, no light switch")
        # ---- the editor has the same light
        pg.evaluate("localStorage.setItem('rumiq-room-night', '1')"); pg.evaluate(OPEN, ["sovrum", ["lysa-keramiklampa"]]); pg.wait_for_timeout(500); pg.click("#plEdit"); pg.wait_for_selector("#rmStage.night"); ok("radial-gradient" in pg.evaluate("document.querySelector('#rmStage .rm-lit').style.webkitMaskImage || document.querySelector('#rmStage .rm-lit').style.maskImage"), f"[{t}] Justera själv shows the same light")
        ok(not er, f"[{t}] no script errors: {er}"); c.close()
        # ---- before/after on the home page
        c, pg, er = new(b, w, h, m); pg.goto(BASE); pg.wait_for_selector(".bav .ba-range", state="attached"); pg.evaluate("document.querySelector('.bav').scrollIntoView({ block: 'center', behavior: 'instant' })"); pg.wait_for_timeout(500)
        ok(pg.evaluate("(() => { const i = document.querySelector('.ba-after img'); return i.complete && i.naturalWidth > 0; })()"), f"[{t}] the picture after is there before anyone drags")
        q = pg.evaluate("(() => { const r = document.querySelector('.bav .rh-stage').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()"); y = q[1] + q[3] * 0.2  # far from the handle
        if m:
            y0 = pg.evaluate("scrollY"); swipe(pg, q[0] + q[2] * 0.3, y, q[0] + q[2] * 0.75, y); v = pg.evaluate(VAL); ok(70 <= v <= 80 and pg.evaluate("scrollY") == y0, f"[{t}] a finger takes hold anywhere in the picture: {v}")
            swipe(pg, q[0] + q[2] * 0.5, y + 60, q[0] + q[2] * 0.52, y - 60); ok(pg.evaluate(VAL) == v, f"[{t}] a swipe up scrolls and leaves the line")
        else:
            pg.mouse.move(q[0] + q[2] * 0.3, y); pg.mouse.down(); pg.mouse.move(q[0] + q[2] * 0.75, y, steps=6); pg.mouse.up(); v = pg.evaluate(VAL); ok(70 <= v <= 80, f"[{t}] the mouse drags the line: {v}")
            pg.focus(".bav .ba-range"); pg.keyboard.press("ArrowRight"); ok(pg.evaluate(VAL) == v + 1, f"[{t}] the arrow keys still move it")
        for v in (0, 100):
            r = pg.evaluate("(v) => { const e = document.querySelector('.bav .ba-range'); e.value = v; e.dispatchEvent(new Event('input')); const k = document.querySelector('.ba-line i').getBoundingClientRect(), s = document.querySelector('.bav .rh-stage').getBoundingClientRect(); return [k.left - s.left, s.right - k.right]; }", v); ok(min(r) >= 0, f"[{t}] at {v} the handle is whole: {r}")
        ok(not er, f"[{t}] home: no script errors: {er}"); c.close()
    # with motion: the room waits for the picture after when the line is slow
    c, pg, er = new(b, 390, 844, True, calm=False); hold = []
    c.route(re.compile(r"sovrum-efter"), lambda r: hold.append(r)); pg.goto(BASE); pg.wait_for_selector(".bav .ba-range", state="attached"); pg.evaluate("document.querySelector('.bav').scrollIntoView({ block: 'center', behavior: 'instant' })"); pg.wait_for_timeout(2600)
    ok(pg.evaluate(VAL) == 100 and hold, "[slow] the line waits while the picture after is on its way"); [r.continue_() for r in hold]; pg.wait_for_timeout(2600); ok(pg.evaluate(VAL) == 31, f"[slow] then it slides: {pg.evaluate(VAL)}"); c.close()
    # the chat knows the light, and says it in English too
    c, pg, er = new(b, 1440, 900, False); pg.goto(BASE + "faq/"); pg.wait_for_function("!!(window.RQ && RQ.ask)"); pg.click("button:has-text('Fråga RumIQ')"); pg.wait_for_selector("#askIn"); pg.fill("#askIn", "Hur ser lampan ut på kvällen?"); pg.keyboard.press("Enter")
    pg.wait_for_function("/dag och kväll direkt på bilden/.test(document.querySelector('#ask').innerText)"); ok(True, "the chat answers about the evening light"); c.close()
    b.close()
print(f"{n - len(fails)} of {n} checks passed"); sys.exit(1 if fails else 0)
