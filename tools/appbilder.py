#!/usr/bin/env python3
"""Pictures of the app that Android and Chrome show when somebody installs RumIQ (the manifest's "screenshots").
Run again when the range has changed, after a full build:  python3 tools/appbilder.py   and then a build once more.
Writes assets/brand/app/<name>.webp."""
import http.server, io, re, socketserver, sys, threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/brand/app"
# name, address, phone, what to do first
SHOTS = [("hem", "", True, None), ("mitt-rum", "mitt-rum/", True, "room"), ("svep", "svep/", True, "svep"), ("looks", "looks/", True, None), ("hem-bred", "", False, None)]


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **k: H(*a, directory=str(ROOT), **k))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for name, path, phone, first in SHOTS:
            c = b.new_context(viewport={"width": 390, "height": 780} if phone else {"width": 1280, "height": 800}, device_scale_factor=2 if phone else 1.5, is_mobile=phone, has_touch=phone, reduced_motion="reduce")
            c.route(re.compile(r"^https?://(?!127\.0\.0\.1)"), lambda r: r.abort())
            c.add_init_script("try{localStorage.setItem('rumiq-consent', JSON.stringify({stats:false,marketing:false,at:'2026-01-01'}))}catch(e){}")
            p = c.new_page()
            p.goto(base + path)
            p.wait_for_function("window.RQ && RQ.router && document.querySelector('#view h1')")
            p.wait_for_timeout(1500)
            if first:
                STEPS[first](p)
            p.add_style_tag(content=".ask-btn,#toast{display:none!important}")
            p.wait_for_timeout(700)
            im = Image.open(io.BytesIO(p.screenshot())).convert("RGB")
            im.save(OUT / f"{name}.webp", quality=84, method=6)
            print(name, im.size, (OUT / f"{name}.webp").stat().st_size // 1024, "kB")
            c.close()
        b.close()


def room(p):
    """a living room with one of the suggestions in it"""
    p.click("[data-room-sample-now]")
    p.wait_for_timeout(1500)
    p.get_by_role("button", name="Föreslå saker").first.click()
    p.wait_for_timeout(4000)


def svep(p):
    p.evaluate("(() => { const x = document.querySelector('[data-sv-start], .sv-start button, #svGo'); if (x) x.click(); })()")
    p.wait_for_timeout(1800)


STEPS = {"room": room, "svep": svep}
if __name__ == "__main__":
    sys.exit(main())
