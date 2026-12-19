#!/usr/bin/env python3
"""Kontroll av den PUBLICERADE sajten, som en kund (grundaren 19 dec: "som att projektet är lanserat och har kunder").
Läser adressen från SITE i tools/build.py (eller argumentet --site URL). Ändrar ingenting: inga köp skickas,
inga adresser skrivs upp, inga konton skapas.

1. Alla adresser i sitemap.xml svarar 200, en påhittad adress ger 404-sidan.
2. Varje sida på telefon: inga skriptfel, inga trasiga bilder eller filer från sajten, inget bredare än skärmen, en rubrik.
3. Kundresor på telefon och dator: sök, produkt, varukorg, kassan, Mitt rum med exempelrum, Svep, Fråga RumIQ,
   inloggningssidan, servern (Supabase) och appen (service worker).
Kör:  python3 tools/live_check.py            (cirka 6 minuter)
      python3 tools/live_check.py --quick    (bara kundresorna)"""
import re, sys, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
m = re.search(r'^SITE = "([^"]+)"', (ROOT / "tools/build.py").read_text(encoding="utf-8"), re.M)
SITE = (sys.argv[sys.argv.index("--site") + 1] if "--site" in sys.argv else m.group(1)).rstrip("/") + "/"
HOST = re.sub(r"^https?://([^/]+).*$", r"\1", SITE)
QUICK = "--quick" in sys.argv
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name)


def get(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "RumIQ-kontroll"}), timeout=20) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:
        return 0, str(e).encode()


# ---------- 1. addresses ----------
st, xml = get(SITE + "sitemap.xml")
ok(st == 200, f"sitemap.xml answers ({st})")
urls = re.findall(r"<loc>([^<]+)</loc>", xml.decode("utf-8", "ignore"))
ok(len(urls) > 90, f"the sitemap lists the pages ({len(urls)})")
bad = []
for u in urls:
    s, _ = get(u)
    if s != 200:
        bad.append((s, u))
ok(not bad, f"every page in the sitemap answers 200 {bad[:5]}")
s, body = get(SITE + "finns-inte-xyz/")
ok(s == 404 and "Sidan finns inte" in body.decode("utf-8", "ignore"), f"an unknown address gives the 404 page ({s})")
for f in ("robots.txt", "manifest.webmanifest", "sw.js", "feed/products.xml", "assets/brand/mejl/rumiq-logo.png"):
    s, _ = get(SITE + f)
    ok(s == 200, f"{f} answers ({s})")
print(f"1. {len(urls)} addresses checked")


def ctx_for(b, mobile):
    kw = dict(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900})
    if mobile:
        kw.update(is_mobile=True, has_touch=True, user_agent=UA)
    c = b.new_context(**kw)
    c.add_init_script("localStorage.setItem('rumiq-consent', JSON.stringify({ stats: false, at: '2026-12-19' }));")
    return c


def page(c):
    pg = c.new_page()
    pg.errs, pg.bad = [], []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)[:160]))
    pg.on("response", lambda r: r.status >= 400 and HOST in r.url and pg.bad.append(f"{r.status} {r.url[len(SITE) - 1:]}"))
    return pg


with sync_playwright() as p:
    b = p.chromium.launch()

    # ---------- 2. every page on a phone ----------
    if not QUICK:
        c = ctx_for(b, True)
        pg = page(c)
        problems = []
        for u in urls:
            pg.errs.clear(); pg.bad.clear()
            try:
                pg.goto(u, wait_until="load", timeout=30000)
            except Exception as e:
                problems.append(f"{u}: did not load ({str(e)[:60]})"); continue
            pg.wait_for_timeout(700)
            pg.evaluate("(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); })()")
            pg.wait_for_timeout(900)
            r = pg.evaluate("""(() => ({
              wide: document.documentElement.scrollWidth - innerWidth,
              h1: (document.querySelector('main h1, h1') || {}).textContent || '',
              broken: [...document.images].filter((i) => i.complete && i.currentSrc && !i.naturalWidth && getComputedStyle(i).display !== 'none' && i.offsetParent)
                .map((i) => i.currentSrc.split('/').slice(-2).join('/')).slice(0, 3),
              undef: /undefined|NaN|\\[object Object\\]/.test(document.querySelector('main') ? document.querySelector('main').innerText : '') }))()""")
            path = u[len(SITE) - 1:]
            if pg.errs: problems.append(f"{path}: script error {pg.errs[0]}")
            if pg.bad: problems.append(f"{path}: {pg.bad[:2]}")
            if r["wide"] > 1: problems.append(f"{path}: {r['wide']}px wider than the screen")
            if not r["h1"].strip(): problems.append(f"{path}: no heading")
            if r["broken"]: problems.append(f"{path}: broken pictures {r['broken']}")
            if r["undef"]: problems.append(f"{path}: undefined/NaN in the text")
        ok(not problems, f"every page on a phone works ({len(problems)} problems)")
        for x in problems[:25]:
            print("   ", x)
        c.close()
        print(f"2. {len(urls)} pages opened on a phone")

    # ---------- 3. journeys ----------
    for mobile in (True, False):
        tag = "telefon" if mobile else "dator"
        c = ctx_for(b, mobile)
        pg = page(c)
        tap = (lambda sel: pg.locator(sel).first.tap()) if mobile else (lambda sel: pg.locator(sel).first.click())

        pg.goto(SITE, wait_until="load"); pg.wait_for_timeout(1500)
        ok("Ditt hem" in pg.evaluate("document.querySelector('h1').textContent"), f"{tag}: the front page heading")
        ver = pg.evaluate("[...document.scripts].map((s) => s.src).find((s) => /site\\.min\\.js/.test(s)) || ''")
        ok("?v=" in ver, f"{tag}: the page loads the built script ({ver[-24:]})")

        # search
        pg.goto(SITE + "butik/", wait_until="load"); pg.wait_for_timeout(1200)
        n_cards = pg.evaluate("document.querySelectorAll('main .card').length")
        ok(n_cards >= 20, f"{tag}: the shop lists the products ({n_cards})")
        pg.evaluate("[...document.querySelectorAll('[data-open-search]')].find((b) => b.offsetParent).click()"); pg.wait_for_timeout(500)
        pg.fill("#searchInput", "lampa"); pg.wait_for_timeout(600)
        hits = pg.evaluate("document.querySelectorAll('#searchRes .card').length")
        ok(hits >= 1, f"{tag}: searching 'lampa' finds something ({hits})")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)

        # product, cart, checkout
        pg.goto(SITE + "produkt-lysa-keramiklampa/", wait_until="load"); pg.wait_for_timeout(1500)
        ok("Lysa" in pg.evaluate("document.querySelector('h1').textContent"), f"{tag}: the product page")
        price = pg.evaluate("(document.querySelector('.pd-price, .price') || {}).textContent || ''")
        ok("kr" in price, f"{tag}: the product page shows a price ({price.strip()[:20]})")
        pg.evaluate("RQ.shop.clearCart(); RQ.shop.addToCart('lysa-keramiklampa::0', 1); RQ.shop.addToCart('strand-jutematta::0', 1)")
        pg.wait_for_timeout(300)
        cnt = pg.evaluate("RQ.shop.cartCount()")
        ok(cnt == 2, f"{tag}: two things in the cart ({cnt})")
        pg.evaluate("location.hash = '#kassa'"); pg.wait_for_timeout(1200)
        tot = pg.evaluate("(document.querySelector('#coSum .sum.total') || {}).textContent || ''")
        ok("2 780" in tot.replace("\u00a0", " ") or "2780" in tot, f"{tag}: the checkout shows the total ({tot.strip()[:40]})")
        ok(pg.evaluate("!!document.querySelector('#co button[type=submit]')"), f"{tag}: the checkout has its order button")
        pg.evaluate("RQ.shop.clearCart()")

        # Mitt rum from the product page, sample room
        pg.goto(SITE + "produkt-glob-bordslampa-opalglas/", wait_until="load"); pg.wait_for_timeout(1500)
        try:
            pg.wait_for_selector(".roomcta", state="attached", timeout=15000)
            pg.evaluate("document.querySelector('.roomcta').click()"); pg.wait_for_timeout(1500)
            pg.evaluate("[...document.querySelectorAll('[data-room-sample-now]')].find((b) => b.offsetParent).click()"); pg.wait_for_timeout(3000)
            inroom = pg.evaluate("RQ.room.inScene('glob-bordslampa-opalglas')")
            drawn = pg.evaluate("[...document.querySelectorAll('#plThings img')].some((i) => i.complete && i.naturalWidth > 0)")
        except Exception as e:
            inroom, drawn = False, False
            print("   ", tag, "Mitt rum:", str(e)[:100])
        ok(inroom and drawn, f"{tag}: Prova i Mitt rum puts the lamp in the sample room, drawn")

        # Svep
        pg.goto(SITE + "svep/", wait_until="load")
        try:
            pg.wait_for_selector("#svDeck .sv-card", timeout=15000)
            for _ in range(4):
                pg.evaluate("(() => { const y = document.getElementById('svYes'); if (y && !y.disabled) y.click(); })()"); pg.wait_for_timeout(500)
            seen = pg.evaluate("(JSON.parse(localStorage.getItem('rumiq-taste') || '{}').n) || 0")
        except Exception as e:
            seen = 0
        ok(seen >= 3, f"{tag}: Svep counts the cards ({seen})")

        # Fråga RumIQ
        pg.goto(SITE + "butik/", wait_until="load"); pg.wait_for_timeout(1200)
        try:
            pg.click("#askBtn"); pg.wait_for_function("() => document.getElementById('askIn')", timeout=8000); pg.wait_for_timeout(400)
            pg.fill("#askIn", "Hur stor matta behöver jag under soffan?"); pg.keyboard.press("Enter"); pg.wait_for_timeout(2500)
            ans = pg.evaluate("(document.querySelector('#ask .msg.ai:last-child') || {}).innerText || ''")
        except Exception as e:
            ans = ""
        ok(len(ans) > 60, f"{tag}: Fråga RumIQ answers ({ans[:50]!r})")

        # sign-in page (the Google button itself is drawn by Firebase)
        pg.goto(SITE + "logga-in/", wait_until="load"); pg.wait_for_timeout(2000)
        ok(pg.evaluate("!!document.querySelector('[data-social], .lg-sso button, .lg-sso a')"), f"{tag}: the sign-in page has its buttons")

        ok(not pg.errs, f"{tag}: no script errors on the journey {pg.errs[:2]}")
        ok(not pg.bad, f"{tag}: no missing files on the journey {pg.bad[:3]}")
        c.close()

    # server and app
    c = ctx_for(b, True); pg = page(c)
    pg.goto(SITE, wait_until="load"); pg.wait_for_timeout(2500)
    # the app registers its service worker only outside automated browsers (app.js), so check the files a phone installs from
    man = pg.evaluate("fetch('manifest.webmanifest').then((r) => r.json()).then((j) => [j.name, j.display, (j.icons || []).length]).catch((e) => String(e))")
    ok(isinstance(man, list) and man[1] == "standalone" and man[2] >= 2, f"the app can be installed: manifest {man}")
    srv = pg.evaluate("""(async () => { const a = RQ_CONFIG.auth; try { const r = await fetch(a.supabaseUrl + '/rest/v1/rpc/ai_status', { method: 'POST',
        headers: { apikey: a.supabaseAnonKey, Authorization: 'Bearer ' + a.supabaseAnonKey, 'Content-Type': 'application/json' }, body: '{}' });
        return r.status + ' ' + (await r.text()).slice(0, 60); } catch (e) { return 'error ' + e; } })()""")
    # a guest may not ask the AI server anything: it answers, and says no (401). A signed-in customer gets their status.
    ok(srv.startswith("401") and "42501" in srv, f"the AI server answers and refuses guests ({srv[:40]})")
    c.close()
    b.close()

print(f"{n - len(fails)} of {n} checks passed")
sys.exit(1 if fails else 0)
