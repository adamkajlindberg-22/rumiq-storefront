#!/usr/bin/env python3
"""Sökningen och chatten svarar ärligt (28 dec), sidan växer på breda skärmar, och dukningens tre steg på startsidan.
Kör efter bygget:  python3 test/sok_chatt.py"""
import http.server, re, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], [0]


def ok(cond, name):
    n[0] += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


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
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"


def ctx(b, w, h, mobile=False, init=""):
    c = b.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, locale="sv-SE", service_workers="block", reduced_motion="reduce")
    c.add_init_script(INIT + init)
    c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
    return c


SEARCH = """async (q) => { const i = document.getElementById('searchInput'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 260)); const s = document.getElementById('searchRes');
  return { say: [...s.querySelectorAll('.s-fix,.s-note,.s-ans,.empty h3')].map(e => e.innerText).join(' | '), tools: [...s.querySelectorAll('.s-tool b')].map(e => e.innerText), goods: [...new Set([...s.querySelectorAll('.grid a[href*=produkt]')].map(e => e.getAttribute('href').replace(/.*produkt-/, '').split('-')[0]))] }; }"""
# the word, products that must come, words in the line above, a tool that is offered
WORDS = [
    ("beige", ["plad"], "", ""), ("tavelram", ["affisch"], "", "Tavelväggen"), ("lampa till fönstret", ["lysa"], "när det gäller lampa", ""), ("rund matta", ["strand"], "när det gäller matta", "Måtthjälpen"),
    ("ek lampa", ["glob"], "Ingen exakt träff", ""), ("måla om", None, "", "Måla väggen"), ("spegel", ["affisch"], "Speglar har vi inte", ""), ("ljuslykta", ["glod"], "", ""), ("röd kudde", ["lin"], "när det gäller kudde", ""),
    ("något för under hundralappen", ["sten"], "högst 100 kr", ""),
]
# the question, the advice it must get
ASK = [
    ("var är mitt paket", "spara-paket"), ("hur sparar jag en vara", "spara-vara"), ("var ska spikarna sitta", "spika-var"), ("hur döljer jag tvn", "dolja-tv"), ("min mässing har blivit fläckig", "massing-putsa"), ("vilka betalsätt har ni", "betalsatt"), ("jag har inte fått någon orderbekräftelse", "orderbekraftelse"), ("vad händer om jag inte är hemma", "inte-hemma"), ("hur snabbt får jag varan", "leveranstid"), ("black friday", "rea"), ("varför är min ai-bild suddig", "suddig-bild"), ("kan jag få ett tygprov", "tygprov"), ("kan jag avbryta min beställning", "avbestalla"), ("vilken matta till grå soffa", "soffa-gra"), ("vad passar till en grön soffa", "soffa-farg"), ("finns ni som app", "app"),
    ("hur planerar jag en tavelvägg", "tavelvagg"), ("kan jag se tavlan på väggen", "tavelvaggen"), ("hej då", "hejda"), ("kan jag använda sidan på mobilen", None),
]

with sync_playwright() as p:
    b = p.chromium.launch()
    c = ctx(b, 1280, 900)
    g = c.new_page()
    errs = []
    g.on("pageerror", lambda e: errs.append(str(e)[:200]))
    g.goto(BASE + "butik/")
    g.wait_for_timeout(400)
    g.evaluate("RQ.openSearch()")
    g.wait_for_function("!!RQ.stylistAnswer && !!RQ.kbNear", timeout=15000)
    for q, want, say, tool in WORDS:
        r = g.evaluate(SEARCH, q)
        ok(not r["goods"] if want is None else all(w in r["goods"] for w in want), f"Sök «{q}» visar rätt saker ({r['goods']})")
        ok(say in r["say"], f"Sök «{q}» säger som det är ({r['say'][:90]})")
        ok(not tool or tool in r["tools"], f"Sök «{q}» visar verktyget ({r['tools']})")
    for q, kb in ASK:
        a = g.evaluate("(q) => { const a = RQ.stylistAnswer(q); return { kb: a.kb || '', no: !!a.unknown, t: (a.text || []).join(' ') }; }", q)
        ok(not a["no"] and (kb is None or a["kb"] == kb), f"Chatten: «{q}» ({a['kb']}, {a['t'][:60]})")
    # what it does not know, it says, with questions close by to press
    a = g.evaluate("RQ.stylistAnswer('hur lång tid tar det att lära sig flyga helikopter')")
    ok(a["unknown"], "Chatten gissar inte")
    a = g.evaluate("RQ.stylistAnswer('hur får jag bort kalk från kranen i badrummet på landet')")
    ok(a["text"] and len(" ".join(a["text"])) > 20, "Ett svar eller ett ärligt nej")
    ok(g.evaluate("RQ.priceWords('något för max femhundra')").endswith("max 500 kr"), "Pris i ord räknas om till kronor")
    ok(g.evaluate("RQ.KB.length") > 240 and g.evaluate("RQ.KB.every(e => e.site || !e.go || !!e.go[1])"), "Kunskapsbanken är hel")
    en = g.evaluate("async () => { const r = await fetch('assets/js/inredning-en.json'), j = await r.json(); return RQ.KB.filter(e => !e.site && !(j[e.id] || (j.kb || {})[e.id])).map(e => e.id).slice(0, 5); }")
    ok(not en, f"Alla råd finns på engelska ({en})")
    ok(not errs, f"Inga fel ({errs[:2]})")
    c.close()
    # a wide screen: the text and the page grow, nothing sticks out
    sizes = []
    for w, h in ((1440, 900), (2560, 1300)):
        c = ctx(b, w, h)
        g = c.new_page()
        for path in ("", "butik/", "studio/", "tavelvaggen/"):
            g.goto(BASE + path)
            g.wait_for_timeout(250)
            ok(g.evaluate("document.documentElement.scrollWidth") <= w, f"Inget sticker ut på {w}: {path or 'start'}")
        g.goto(BASE + "butik/")
        sizes.append(g.evaluate("[parseFloat(getComputedStyle(document.documentElement).fontSize), document.querySelector('main .wrap').getBoundingClientRect().width]"))
        c.close()
    ok(sizes[0][0] == 16 and 18 < sizes[1][0] <= 22.1 and sizes[1][1] > sizes[0][1] * 1.15, f"Sidan växer på en bred skärm ({sizes})")
    # the table in three steps, its own picture on a phone
    for w, h, m, part in ((1440, 900, False, "steg-"), (390, 844, True, "steg-m-")):
        c = ctx(b, w, h, m)
        g = c.new_page()
        g.goto(BASE)
        g.wait_for_selector(".hduk img", state="attached")
        g.locator(".hduk").scroll_into_view_if_needed()
        g.wait_for_function("document.querySelector('.hduk img').naturalWidth > 0", timeout=9000)
        src = g.evaluate("document.querySelector('.hduk img').currentSrc")
        ok(part in src and (m or "steg-m-" not in src), f"Dukningens bild på {w} ({src.split('/')[-1]})")
        c.close()
    # the footer: the tools in one column, about as long as the others
    c = ctx(b, 1440, 900)
    g = c.new_page()
    g.goto(BASE + "faq/")
    cols = g.evaluate("[...document.querySelectorAll('footer.site .cols > div:not(.brand)')].map(d => [d.querySelector('h2').innerText, [...d.querySelectorAll('li')].filter(l => l.offsetParent).length])")
    ok([x[0] for x in cols] == ["Butik", "Studio", "Kundservice", "Juridisk information"] and max(x[1] for x in cols) - min(x[1] for x in cols) <= 3, f"Sidfotens kolumner är jämna ({cols})")
    c.close()
    b.close()
print(f"sok_chatt: {n[0] - len(fails)}/{n[0]} ok")
sys.exit(1 if fails else 0)
