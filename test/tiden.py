"""Time (1 Jan 2027): what the site says on other days than today.
1 the target dates count working days: weekends, New Year, Easter, Christmas and an order after 14.00 are skipped, and the year in the
  footer follows; the built pages hold no dates at all, so a page built weeks ago never promises a day that has passed;
2 an order offers what still can be done: Spåra and Ångra köp while it is young, a way to say that something is wrong for three years;
3 that way opens the contact form with what it is about filled in, in both languages, and the choice of what happened goes with it.
Run after `python3 tools/build.py`:  python3 test/tiden.py [datum|order]"""
import http.server, json, re, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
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
INIT = "try{sessionStorage.setItem('rumiq-splash-at',String(Date.now()));localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){};"
READY = "window.RQ && window.RQ_EARLY && !RQ_EARLY.on"


def page(b, init="", lang="sv", at=None, path="", w=390, h=844):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, locale="sv-SE", timezone_id="Europe/Stockholm", service_workers="block")
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    c.add_init_script(INIT + (f"try{{localStorage.setItem('rumiq-lang','\"{lang}\"')}}catch(e){{}};" if lang != "sv" else "") + init)
    p = c.new_page()
    p.errs = []
    p.on("pageerror", lambda e: p.errs.append(str(e)[:200]))
    p.on("console", lambda m: p.errs.append(m.text[:200]) if m.type == "error" and "ERR_" not in m.text and "Failed to load" not in m.text else None)
    p.on("dialog", lambda d: d.dismiss())
    if at:
        p.clock.install(time=at)
    p.goto(BASE + path)
    p.wait_for_function(READY)
    return p


def go(p, r, ms=350):
    p.evaluate("r => { location.hash = '#' + r; }", r)
    p.wait_for_timeout(ms)


def run(jobs, name):
    want = [a for a in sys.argv[1:] if a in jobs] or list(jobs)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for k in want:
            try:
                jobs[k](b)
            except Exception as e:
                ok(False, f"[{k}] avbröts: {str(e)[:200]}")
        b.close()
    print(f"{name}: {n - len(fails)}/{n} ok")
    sys.exit(1 if fails else 0)


DAYS = {"2026-12-31T23:59:30": "tors 7 jan. – tis 12 jan.", "2027-03-26T09:00:00": "tors 1 apr. – tis 6 apr.", "2027-06-24T15:00:00": "ons 30 juni – mån 5 juli",
        "2027-12-20T15:00:00": "tors 23 dec. – ons 29 dec.", "2027-12-24T09:00:00": "ons 29 dec. – tis 4 jan.", "2028-01-06T09:00:00": "tis 11 jan. – fre 14 jan.", "2028-02-29T09:00:00": "tors 2 mars – tis 7 mars"}
DATE = re.compile(r"(?:mån|tis|ons|tors|fre|lör|sön)(?:dag)? \d{1,2} (?:jan|feb|mars|apr|maj|juni|juli|aug|sep|okt|nov|dec)|[Vv]ecka \d")
ORDERS = """try{const d=(n)=>new Date(Date.now()-n*864e5).toISOString(),O=(number,age,l)=>({number,status:'placed',createdAt:d(age),contact:{email:'kund@example.se'},address:{},shippingId:'ombud',
  lines:l.map((h)=>({handle:h,title:h==='lysa-keramiklampa'?'Lysa keramiklampa':'Strand jutematta',variant:'Standard',quantity:1,price:100})),subtotal:100,total:100});
  if(!localStorage.getItem('rumiq-orders'))localStorage.setItem('rumiq-orders',JSON.stringify([O('A1',0.1,['lysa-keramiklampa']),O('A2',20,['lysa-keramiklampa','strand-jutematta']),O('A3',200,['lysa-keramiklampa']),O('A4',1500,['lysa-keramiklampa'])]))}catch(e){}"""


def datum(b):
    for at, says in DAYS.items():
        p = page(b, at=at, path="produkt-lysa-keramiklampa/")
        got = p.evaluate("document.querySelector('.lk li:last-child span').innerText").replace("\u00a0", " ")
        ok(got == says, f"[datum] {at}: {says}, sidan säger {got!r}")
        ok(at < "2027" or p.evaluate("document.querySelector('#yr').textContent") == at[:4], f"[datum] {at}: årtalet i sidfoten")  # never lower than the year it was built
        ok(not p.errs, f"[datum] {at}: inga fel {p.errs[:2]}")
        p.context.close()
    p = page(b, at="2027-11-20T09:00:00", path="produkt-lysa-keramiklampa/")
    ok("torsdag 16 december" in p.evaluate("(document.querySelector('.lk-x') || {}).innerText || ''"), "[datum] sista dagen före jul räknas ut")
    p.context.close()
    stale = []
    for f in [ROOT / "404.html", *ROOT.glob("*/index.html"), ROOT / "index.html"]:
        if f.parent.name in ("docs", "test"):
            continue
        t = re.sub(r"<[^>]*>", " ", re.sub(r"(?s)<(script|style).*?</\1>", " ", f.read_text(encoding="utf-8")))
        if DATE.search(t):
            stale.append(f"{f.parent.name}: {DATE.search(t).group()}")
    ok(not stale, f"[datum] inga datum i de byggda sidorna: {len(stale)} {stale[:3]}")


def order(b):
    for lang, track, undo, wrong, text in (("sv", "Spåra min beställning", "Ångrat dig?", "Är något fel", "Det gäller beställningen från"), ("en", "Track my order", "Changed your mind", "Is something wrong", "It concerns the order from")):
        p = page(b, ORDERS, lang)
        for nr, t, u, w in (("A1", 1, 1, 0), ("A2", 1, 1, 1), ("A3", 0, 0, 1), ("A4", 0, 0, 0)):
            go(p, "order-" + nr, 450)
            s = p.evaluate("document.querySelector('main').innerText")
            ok((track in s) == bool(t), f"[order {lang}] {nr}: spåra {'finns' if t else 'finns inte'}")
            ok((undo in s) == bool(u), f"[order {lang}] {nr}: ångra {'finns' if u else 'finns inte'}")
            ok((wrong in s) == bool(w), f"[order {lang}] {nr}: säga till om fel {'finns' if w else 'finns inte'}")
        go(p, "order-A2", 450)
        p.locator("main a[data-fault]").first.click()
        p.wait_for_timeout(600)
        m = p.input_value("[name=msg]")
        ok(p.evaluate("RQ.currentRoute()") == "kontakt" and m.startswith(text) and "1 × Lysa keramiklampa" in m and "Strand jutematta" in m, f"[order {lang}] kontakten är ifylld: {m!r}")
        ok(p.input_value("[name=email]") == "kund@example.se" and p.is_visible("#cfFault"), f"[order {lang}] mejlen är ifylld och frågan om vad som hänt syns")
        p.fill("[name=name]", "Anna Ek")
        p.locator("[name=what]").first.check()
        p.locator("#contactForm [type=submit]").click()
        p.wait_for_timeout(600)
        d = p.evaluate("(document.querySelector('.md-text') || {}).textContent || ''")
        ok(d.startswith("Varan kom skadad" if lang == "sv" else "The item arrived damaged") and text in d, f"[order {lang}] det som hänt står först i mejlet: {d[:60]!r}")
        go(p, "order-A3", 450)
        p.locator("main a[data-fault]").first.click()
        p.wait_for_timeout(600)
        m = p.input_value("[name=msg]")
        ok("Strand jutematta" not in m and m.count("1 × ") == 1 and m.count(text) == 1, f"[order {lang}] en annan beställning ersätter den förra: {m!r}")
        p.evaluate("const f = document.querySelector('#contactForm'); f.msg.value += 'foten är sned'; f.msg.dispatchEvent(new Event('input', { bubbles: true }))")
        go(p, "hem")
        go(p, "kontakt", 450)
        ok(p.evaluate("document.querySelector('#contactForm').topic.selectedIndex") == 2 and p.is_visible("#cfFault") and p.input_value("[name=msg]").endswith("foten är sned"), f"[order {lang}] det halvskrivna finns kvar med rätt ämne")
        go(p, "hem")
        p.evaluate("RQ.dropForms()")
        go(p, "kontakt", 450)
        ok(not p.is_visible("#cfFault"), f"[order {lang}] nästa besök på Kontakt är ett vanligt")
        ok(not p.errs, f"[order {lang}] inga fel {p.errs[:2]}")
        p.context.close()


run({"datum": datum, "order": order}, "tiden")
