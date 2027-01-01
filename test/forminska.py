"""Pictures made smaller (1 Jan 2027). Chrome makes a big picture smaller well in one step; Safari and Firefox skip points when it is more
than halved, which made the customer's photo and the pictures to save grainy there, and read the photo differently. So a picture is never
more than halved in one step: RQ.draw takes the steps. Here every drawImage is watched while the tools are used.
Run after `python3 tools/build.py`:  python3 test/forminska.py"""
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


WATCH = """(() => { const C = CanvasRenderingContext2D.prototype, d = C.drawImage; window.__d = [];
  C.drawImage = function (im, ...a) { let [sx, sy, sw, sh, dx, dy, dw, dh] = a.length > 4 ? a : [0, 0, im.naturalWidth || im.videoWidth || im.width, im.naturalHeight || im.videoHeight || im.height, ...a]; if (dw == null) { dw = sw; dh = sh; }
    const m = this.getTransform ? this.getTransform() : { a: 1, b: 0, c: 0, d: 1 }, kx = Math.hypot(m.a, m.b), ky = Math.hypot(m.c, m.d);
    window.__d.push([Math.max(sw / (Math.abs(dw) * kx), sh / (Math.abs(dh) * ky)), Math.round(sw) + "x" + Math.round(sh) + " till " + Math.round(Math.abs(dw) * kx) + "x" + Math.round(Math.abs(dh) * ky)]); return d.call(this, im, ...a); }; })();"""


def big(p, where, least=1):
    got = p.evaluate("window.__d.splice(0)")
    over = [x[1] for x in got if x[0] > 2.1]
    ok(len(got) >= least, f"[{where}] det ritades: {len(got)}")
    ok(not over, f"[{where}] ingen bild mer än halveras i ett steg: {over[:4]}")


PHOTO = """async (u) => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 4032; c.height = 2268; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 4032, 2268); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }"""


def foto(b):
    import base64
    p = page(b, WATCH, path="mitt-rum/", w=1366, h=800)
    raw = base64.b64decode(p.evaluate(PHOTO, "assets/img/rum/vardagsrum-1600.webp"))  # as big as from a phone
    p.evaluate("window.__d = []; RQ.room.openSetup()")
    p.locator("[data-room-file]").last.set_input_files({"name": "IMG_2041.jpg", "mimeType": "image/jpeg", "buffer": raw})
    p.wait_for_timeout(5000)
    if p.evaluate("!RQ.room.has()"):  # the question about the kind of room, or a friendly word first
        for s in ("[data-type=vardagsrum]", "[data-room-type=vardagsrum]", "[data-room-use]"):
            if p.locator(s).count():
                p.locator(s).first.click()
                p.wait_for_timeout(900)
    big(p, "eget foto", 3)
    ok(p.evaluate("RQ.room.has()"), "[eget foto] fotot blev ett rum")
    p.evaluate("['lysa-keramiklampa','strand-jutematta','lin-kuddfodral'].forEach((h) => RQ.room.add(h, true))")
    for name, code in (("bilden att dela", "RQ.room.preview(1200)"), ("en liten bild", "RQ.room.picture(600)")):
        p.evaluate("window.__d = []")
        ok(p.evaluate(f"{code}.then((x) => !!x)"), f"[{name}] bilden görs")
        big(p, name, 3)
    ok(not p.errs, f"[eget foto] inga fel {p.errs[:2]}")
    p.context.close()


def ritning(b):
    p = page(b, WATCH)
    r = p.evaluate("""() => { const s = document.createElement('canvas'); s.width = 1600; s.height = 1200; const x = s.getContext('2d'), im = x.createImageData(1600, 1200);
      for (let i = 0; i < im.data.length; i += 4) { const k = i / 4, v = ((k % 1600) + Math.floor(k / 1600)) % 2 ? 255 : 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0);
      const c = document.createElement('canvas'); c.width = 100; c.height = 75; const cx = c.getContext('2d'); RQ.draw(cx, s, 0, 0, 100, 75); const d = cx.getImageData(0, 0, 100, 75).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
      cx.clearRect(0, 0, 100, 75); RQ.draw(cx, s, 800, 600, 800, 600, 10, 10, 50, 37); const e = cx.getImageData(5, 5, 1, 1).data[3], g = cx.getImageData(30, 30, 1, 1).data; return { lo, hi, out: e, mid: g[0], a: g[3] }; }""")
    ok(r["lo"] > 110 and r["hi"] < 145, f"[ritning] ett schackrutigt mönster blir jämngrått: {r}")
    ok(r["out"] == 0 and r["a"] == 255 and 110 < r["mid"] < 145, f"[ritning] en del av en bild hamnar där den ska: {r}")
    big(p, "RQ.draw")
    p.context.close()


def kallor(b):
    """Where a picture is drawn without RQ.draw it is drawn in its own size. A new place is added here only when that holds."""
    same = {"app.js": 2, "ai.js": 2, "mala.js": 2, "room.js": 6, "tavla.js": 1}
    for f in sorted((ROOT / "assets/js").glob("*.js")):
        if "min.js" not in f.name:
            k = len(re.findall(r"\.drawImage\(", f.read_text(encoding="utf-8")))
            ok(k <= same.get(f.name, 0), f"[kallor] {f.name}: {k} ritar utan RQ.draw, högst {same.get(f.name, 0)} i egen storlek")


run({"foto": foto, "ritning": ritning, "kallor": kallor}, "forminska")
