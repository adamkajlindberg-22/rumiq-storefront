"""Security (1 Jan 2027): nothing that comes from outside is ever run as code, and nothing that has been spoilt breaks a page.
1 lank: addresses with code in them, also in the filters (?cat=…), which did run before;
2 las: every kind of page carries the lock (Content-Security-Policy) and none of the site's own code is stopped by it, no code is
  written in an attribute, and foreign code put in the page is stopped;
3 minne: every saved slot filled with rubbish of five kinds, and the pages that read them still open without an error;
4 vara: a made-up shop whose names and texts are full of quotes and tags: shown as they are written, on every page that has them.
Run after `python3 tools/build.py`:  python3 test/sakerhet.py [lank|las|minne|vara]"""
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


X = '<img src=x onerror="window.__x=(window.__x||0)+1">'
Q = "\"'><svg/onload=window.__x=1>"
WATCH = "document.addEventListener('securitypolicyviolation', (e) => { (window.__v = window.__v || []).push(e.violatedDirective + ' ' + e.blockedURI + ' ' + (e.sample || '')); });"


def lank(b):
    from urllib.parse import quote
    p = page(b, WATCH)
    for r in ("butik/?cat=", "butik/?room=", "butik/?tone=", "butik/?price=", "butik/?sort=", "nyheter/?cat=", "produkt-lysa-keramiklampa/?val=", "mitt-rum/?val=", "?q="):
        for bad in (Q, X):
            p.goto(BASE + r + quote(bad))
            p.wait_for_function(READY)
            p.wait_for_timeout(150)
            ok(not p.evaluate("window.__x || 0") and not p.evaluate("(window.__v || []).length") and not p.evaluate("document.querySelectorAll('main svg[onload], main img[src=x]').length"), f"[lank] {r} släpper inte in kod")
    p.goto(BASE + "butik/?cat=belysning-atmosfar,finns-inte&price=300-600")
    p.wait_for_function(READY)
    ok(p.evaluate("document.querySelectorAll('#fActive .f-chip').length") == 2, "[lank] riktiga filter i adressen gäller, okända gör det inte")
    p.errs.clear()
    for pre in ("kategori-", "rum-", "produkt-", "artikel-", "juridik-", "mitt-rum-", "svep-rum-", "svep-ihop-", "delad-", "delad-1.2.3~", "delad-f.r1.vardagsrum.x.1_2~", "delad-s.r1.1+_2-~", "look-", "matthjalpen-", "order-", "studio-kombinera-", "faq-"):
        for bad in (X, quote(X), "%E0%A4%A", "__proto__", "constructor", "a" * 4000):
            go(p, pre + bad, 60)
        ok(p.evaluate("document.querySelector('main').innerText.trim().length") > 40, f"[lank] {pre}… visar en sida")
    ok(not p.evaluate("window.__x || 0") and not p.errs, f"[lank] ingen kod och inga fel {p.errs[:3]}")
    p.context.close()


def las(b):
    pages = [ROOT / "index.html", ROOT / "404.html", *[f for f in ROOT.glob("*/index.html") if f.parent.name not in ("docs", "test")]]
    no = [f.parent.name for f in pages if 'http-equiv="Content-Security-Policy"' not in f.read_text(encoding="utf-8")[:3000]]
    ok(len(pages) > 50 and not no, f"[las] alla {len(pages)} sidor har låset {no[:3]}")
    own = [f.parent.name for f in pages if re.search(r"<[a-z][^<>]* on[a-z]+=", f.read_text(encoding="utf-8"))]
    ok(not own, f"[las] ingen kod i ett attribut på de byggda sidorna {own[:3]}")
    src = [f.name for f in (ROOT / "assets/js").glob("*.js") if "min.js" not in f.name and re.search(r'\son(?:error|load|click|input|change)="', f.read_text(encoding="utf-8"))]
    ok(not src, f"[las] ingen kod i ett attribut i källorna {src}")
    p = page(b, WATCH)
    for r in ("", "butik/", "produkt-lysa-keramiklampa/", "produkt-strand-jutematta/", "look-mjuk-kvall/", "mitt-rum/", "svep/", "skapa/", "tavelvaggen/", "mala-vaggen/", "matthjalpen/", "logga-in/", "kassa/", "artikel-harmoniskt-hem/", "app/", "finns-inte-alls/"):
        p.goto(BASE + r)
        if r != "finns-inte-alls/":
            p.wait_for_function(READY)
        p.wait_for_timeout(300)
        v = p.evaluate("window.__v || []")
        ok(not v, f"[las] /{r} stoppas inte av sitt eget lås {v[:2]}")
    p.goto(BASE)
    p.wait_for_function(READY)
    p.evaluate("""() => { const d = document.createElement('div'); d.innerHTML = '<img src="x" onerror="window.__x=1"><svg onload="window.__x=2"></svg><a id="zz" href="javascript:window.__x=3">a</a>'; document.body.append(d);
      const s = document.createElement('script'); s.textContent = 'window.__x=4'; document.body.append(s); const o = document.createElement('script'); o.src = 'https://example.com/x.js'; document.body.append(o); document.getElementById('zz').click(); }""")
    p.wait_for_timeout(500)
    ok(not p.evaluate("window.__x || 0") and p.evaluate("window.__v.length") >= 4, f"[las] främmande kod stoppas {p.evaluate('window.__v')[:5]}")
    p.context.close()
    # a file that never comes: the page says so, and its button works without code in an attribute
    c = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    c.route(re.compile(r"site\.min\.js"), lambda r: r.abort())
    c.add_init_script(INIT)
    p = c.new_page()
    p.goto(BASE + "butik/")
    p.wait_for_selector("#toast.show button", timeout=5000)
    with p.expect_navigation(timeout=4000):
        p.click("#toast button")
    ok(True, "[las] Ladda om fungerar")
    c.close()


def minne(b):
    keys = sorted(set(re.findall(r'"(rumiq-[a-z0-9-]+)"', " ".join(f.read_text(encoding="utf-8") for f in (ROOT / "assets/js").glob("*.js") if "min.js" not in f.name))) - {"rumiq-consent", "rumiq-lang", "rumiq-form-"})
    ok(len(keys) > 60, f"[minne] facken hittas: {len(keys)}")
    ob = {k: X for k in ("id", "h", "handle", "name", "title", "text", "room", "img", "src", "style", "variant", "number", "email", "status", "msg", "type")}
    for name, v in {"tomt": "{}", "nästlat": '{"items":null,"list":[null],"rooms":{},"styles":5,"a":null}', "lista": "[null,{}]", "kod i objekt": json.dumps(dict(ob, items=[ob], lines=[ob], list=[ob], tone=X, price="1e9")), "kod i lista": json.dumps([dict(ob, items=[ob], lines=[ob], createdAt="igår")] * 2), "inte läsbart": "{{{"}.items():
        p = page(b, "if(!sessionStorage.getItem('__f')){for(const k of %s){try{localStorage.setItem(k,%s);if(k!=='rumiq-splash-at')sessionStorage.setItem(k,%s)}catch(e){}}sessionStorage.setItem('__f','1')}" % (json.dumps(keys), json.dumps(v), json.dumps(v)))
        for r in ("hem", "butik", "produkt-lysa-keramiklampa", "upptack", "svep", "svep-rum-sovrum", "svep-ihop", "mitt-rum", "mitt-hem", "studio", "studio-stylist", "skapa", "tavelvaggen", "mala-vaggen", "matthjalpen", "hitta-ratt", "onskelista", "for-dig", "looks", "varukorg", "kassa", "order-A1", "spara-order", "kontakt", "logga-in"):
            go(p, r, 110)
            if p.evaluate("document.querySelector('main').innerText.trim().length") < 60:
                p.wait_for_timeout(700)
                ok(p.evaluate("document.querySelector('main').innerText.trim().length") >= 60, f"[minne] {name}: {r} är tom")
        ok(not p.errs and not p.evaluate("window.__x || 0"), f"[minne] {name}: inga fel {list(dict.fromkeys(p.errs))[:3]}")
        p.context.close()


def vara(b):
    import tempfile
    import _butik
    more = ' "Ö" & \'Co\' ${1+1} </script>' + X

    class Evil(_butik.Shop):
        def product(self, i, s, en):
            p = super().product(i, s, en)
            p["title"] += more
            p["descriptionHtml"] = "<p>Fin sak" + X.replace("<", "&lt;") + '.</p><p>Två <a href="javascript:window.__x=5">länk</a> <b onclick="window.__x=6">fet</b>.</p><script>window.__x=7</script>' + p["descriptionHtml"]
            for im in p["images"]["nodes"]:
                im["altText"] = (im["altText"] or "bild") + more
            for m in p["metafields"]:
                if m and m["key"] in ("material", "maker", "safety", "care"):
                    m["value"] += more
            return p
    with tempfile.TemporaryDirectory() as t:
        site = _butik.Site(Evil(), ROOT, Path(t))
        rc, out = site.fetch()
        ok(rc == 0, f"[vara] sortimentet hämtas: {out[-200:]}")
        K = site.catalog()
        for lang in ("sv", "en"):
            g = site.page(b, True, lang=lang, opened=True, K=K)
            g.evaluate(WATCH)
            hs = [p["handle"] for p in K["products"]]
            g.evaluate("hs => hs.slice(0, 4).forEach((h) => RQ.shop.addToCart(RQ.shop.vid(h)))", hs)
            bad = []
            for r in ["hem", "butik", "nyheter", "looks", "svep", "mitt-rum", "studio-stylist", "hitta-ratt", "tavelvaggen", "kassa", "varukorg"] + ["produkt-" + h for h in hs] + ["mitt-rum-" + hs[0]]:
                go(g, r, 160)
                if g.evaluate("document.querySelectorAll('main img[src=x], main [onclick], main a[href^=javascript]').length") or re.search(r"&(?:quot|amp|lt|#39);", g.evaluate("document.querySelector('main').innerText")):
                    bad.append(r)
            ok(not bad, f"[vara {lang}] texterna står som de skrevs: {bad[:5]}")
            go(g, "produkt-" + hs[0], 400)
            ok('"Ö" & \'Co\' ${1+1} </script><img' in g.evaluate("document.querySelector('h1').textContent"), f"[vara {lang}] hela namnet syns")
            ok(not g.evaluate("window.__x || 0") and not g.evaluate("window.__v || []") and not g.errs, f"[vara {lang}] ingen kod, inget stoppat, inga fel {g.errs[:2]}")
            g.context.close()


run({"lank": lank, "las": las, "minne": minne, "vara": vara}, "sakerhet")
