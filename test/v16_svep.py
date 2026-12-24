#!/usr/bin/env python3
"""Svep v16 (founder, 18 dec: "bättre, bredare och mer underhållande"): Dagens runda (a themed round a day),
your style as a persona on the result (also in the share text), days in a row and eight marks with the next one to reach.
Run after `python3 tools/build.py`:
   python3 test/v16_svep.py
Phone 390 (touch) and desktop 1440, Swedish and English."""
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


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
TXT = "(s => (document.querySelector(s) || {}).innerText || '')"
DAYKEY = "(k => { const d = new Date(); const n = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5) - k; return new Date(n * 864e5).toISOString().slice(0, 10); })"


def new(b, mobile, en=False, init=""):
    kw = dict(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900})
    if mobile:
        kw.update(is_mobile=True, has_touch=True, user_agent=UA)
    ctx = b.new_context(**kw)
    ctx.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    s = "localStorage.setItem('rumiq-consent', JSON.stringify({ stats: true, at: '2026-12-18' }));" + init
    if en:
        s += "localStorage.setItem('rumiq-lang', JSON.stringify('en'));"
    ctx.add_init_script(s)
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    return ctx, pg, errs


def finish(pg):
    for _ in range(30):
        if pg.query_selector(".svep-result"):
            break
        d = pg.query_selector("#svDeck .sv-card.duel[aria-hidden='false'] [data-duel-pick]")
        if d:
            d.click()
        elif pg.evaluate("(() => { const y = document.getElementById('svYes'); return !!y && !y.disabled; })()"):
            pg.click("#svYes")
        pg.wait_for_timeout(450)
    pg.wait_for_timeout(900)
    return bool(pg.query_selector(".svep-result"))


with sync_playwright() as p:
    b = p.chromium.launch()
    for mobile in (True, False):
        tag = "phone" if mobile else "desktop"
        ctx, pg, errs = new(b, mobile)
        pg.goto(BASE + "svep/")
        pg.wait_for_selector("#svDeck .sv-card", timeout=15000)
        daily = pg.evaluate(TXT + "('.sv-daychip')" if mobile else TXT + "('.sv-daily')")
        ok(daily.startswith("Dagens runda"), f"{tag}: today's round is offered ({daily[:60]!r})")
        btn = next((x for x in pg.query_selector_all("[data-svday]") if x.is_visible()), None)
        ok(btn is not None, f"{tag}: a visible button starts today's round")
        bx = btn.bounding_box() if btn else None
        ok(bool(bx) and bx["height"] >= 40, f"{tag}: the round button is at least 40 px high")
        ok(bool(bx) and bx["x"] + bx["width"] <= (390 if mobile else 1440), f"{tag}: the round button stays on the screen")
        btn.click()
        pg.wait_for_timeout(1200)
        f = pg.evaluate("JSON.parse(localStorage.getItem('rumiq-svep-filter') || 'null')")
        ok(bool(f) and (f.get("type") or f.get("style") or f.get("max")), f"{tag}: the round sets its filter ({f})")
        if mobile:
            ok(pg.is_visible(".sv-daychip.on[data-svdayoff]"), f"{tag}: the chip says the round is on and can end it")
            ok(not pg.is_visible(".sv-daily"), f"{tag}: no extra row above the card on a phone")
        else:
            ok(pg.query_selector(".sv-daily.on") is not None, f"{tag}: the line says the round is on")
            ok(pg.query_selector(".sv-daily.on [data-svf='clear:']") is not None, f"{tag}: 'Hela butiken' leads back")
        ok(finish(pg), f"{tag}: the round ends on the result")
        per = pg.evaluate(TXT + "('.sv-persona')")
        ok(per.startswith("Du är"), f"{tag}: the result names your style persona ({per[:40]!r})")
        ok(any(x in per for x in ("Ljusjägaren", "Renodlaren", "Den tidlösa", "Myskännaren")), f"{tag}: the persona is one of the four")
        pg.evaluate("document.querySelector('.sp-deep').open = true"); bd = pg.evaluate(TXT + "('.sv-badges')")
        ok("2 av 8" in bd, f"{tag}: two marks after the first daily round ({bd[:60]!r})")
        ok(pg.evaluate("document.querySelectorAll('.sv-badges li.new').length") == 2, f"{tag}: both marks are shown as new")
        ok("Nästa märke:" in bd, f"{tag}: the next mark to reach is named")
        pg.wait_for_timeout(200)
        toast = pg.evaluate(TXT + "('.sv-newb')")
        ok("Första rundan" in toast and "Dagens runda" in toast, f"{tag}: a line tells about the new marks, not a box on top of Köp allt ({toast!r})")
        ok(pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), f"{tag}: nothing spills over the edge on the result")
        pg.reload()
        pg.wait_for_timeout(1500)
        ok(pg.evaluate("document.querySelectorAll('.sv-badges li.new').length") == 0, f"{tag}: a reload does not count the round again")
        ok(pg.evaluate("+(localStorage.getItem('rumiq-svep-rounds') || 0)") == 1, f"{tag}: one round is counted")
        pg.evaluate("sessionStorage.clear()")
        pg.goto(BASE + "svep/")
        pg.wait_for_timeout(1500)
        ok(pg.query_selector(".sv-daychip.done" if mobile else ".sv-daily.done") is not None, f"{tag}: today's round is marked done")
        ok(errs == [], f"{tag}: no page errors {errs}")
        ctx.close()

    # phone: the chip ends the round
    ctx, pg, errs = new(b, True)
    pg.goto(BASE + "svep/")
    pg.wait_for_selector("#svDeck .sv-card", timeout=15000)
    pg.click(".sv-daychip[data-svday]")
    pg.wait_for_timeout(1000)
    pg.click(".sv-daychip[data-svdayoff]")
    pg.wait_for_timeout(1000)
    f = pg.evaluate("JSON.parse(localStorage.getItem('rumiq-svep-filter') || '{}')")
    ok(not (f.get("type") or f.get("style") or f.get("max")), f"phone: the chip ends the round ({f})")
    ok(pg.is_visible(".sv-daychip[data-svday]"), "phone: the chip offers the round again")
    ok(errs == [], f"phone chip: no page errors {errs}")
    ctx.close()

    # days in a row: two earlier days give three today, with the mark and the pill
    ctx, pg, errs = new(b, True)
    pg.goto(BASE + "svep/")
    pg.wait_for_selector("#svDeck .sv-card", timeout=15000)
    pg.evaluate(f"localStorage.setItem('rumiq-svep-days', JSON.stringify([{DAYKEY}(1), {DAYKEY}(2)])); localStorage.setItem('rumiq-svep-rounds', '2')")
    pg.reload()
    pg.wait_for_selector("#svDeck .sv-card", timeout=15000)
    ok(finish(pg), "streak: the round ends")
    pg.evaluate("document.querySelector('.sp-deep').open = true"); bd = pg.evaluate(TXT + "('.sv-badges')")
    ok("3 dagar i rad" in bd, f"streak: three days in a row are shown ({bd[:80]!r})")
    ok("Tre dagar i rad" in pg.evaluate(TXT + "('.sv-badges li.new')") or "Tre dagar i rad" in pg.evaluate("[...document.querySelectorAll('.sv-badges li.new')].map(x => x.innerText).join(' ')"), "streak: the mark 'Tre dagar i rad' is new")
    ok("Dagens runda" not in pg.evaluate("[...document.querySelectorAll('.sv-badges li.new')].map(x => x.innerText).join(' ')"), "streak: a round in the whole shop is not today's round")
    ok(errs == [], f"streak: no page errors {errs}")
    ctx.close()

    # a room's own Svep has no daily line
    ctx, pg, errs = new(b, True)
    pg.goto(BASE + "svep/")
    pg.wait_for_selector("#svDeck .sv-card", timeout=15000)
    rl = pg.query_selector("[data-svroom], .sv-scope a, .sv-scopes a")
    if rl:
        rl.click()
        pg.wait_for_timeout(1200)
        if "/svep/" in pg.url and pg.url.rstrip("/") != (BASE + "svep").rstrip("/"):
            ok(pg.query_selector(".sv-daily") is None, "room: no daily line inside a room's Svep")
    ctx.close()

    # English
    ctx, pg, errs = new(b, False, en=True)
    pg.goto(BASE + "svep/")
    pg.wait_for_selector("#svDeck .sv-card", timeout=15000)
    pg.wait_for_timeout(600)
    ok(pg.evaluate(TXT + "('.sv-daily')").startswith("Today's round:"), f"en: today's round in English ({pg.evaluate(TXT + chr(40) + chr(39) + '.sv-daily' + chr(39) + chr(41))[:50]!r})")
    pg.click("[data-svday]")
    pg.wait_for_timeout(1200)
    ok(finish(pg), "en: the round ends")
    pg.wait_for_timeout(500)
    per = pg.evaluate(TXT + "('.sv-persona')")
    ok(per.startswith("You are"), f"en: the persona in English ({per[:40]!r})")
    pg.evaluate("document.querySelector('.sp-deep').open = true"); bd = pg.evaluate(TXT + "('.sv-badges')")
    ok("Next mark:" in bd or "of 8" in bd, f"en: the marks in English ({bd[:60]!r})")
    sw = re.findall(r"[ÅÄÖåäö]\w+", per + " " + bd)
    ok(not sw, f"en: no Swedish left in persona and marks {sw[:5]}")
    ok(errs == [], f"en: no page errors {errs}")
    ctx.close()
    b.close()

print(f"{n - len(fails)} of {n} checks passed")
sys.exit(1 if fails else 0)
