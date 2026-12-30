"""Golvets mask för exempelrummen: assets/syn/golv-<rum>.webp. Mattorna i Mitt rum klipps efter den, så att soffan, bordsbenen och korgen
står ovanpå, och där golvet ligger i skugga blir mattan mörkare. Ny rumsbild: kör  python3 tools/syn/golv.py vardagsrum [mapp för provbilder]
och titta på provbilden i full storlek. Blir en kant fel: lägg märken i golv.json ([1 = golv, 2 = inte golv, bredd i %, [x, y], ...])."""
import base64, http.server, io, json, socketserver, sys, threading
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parent.parent.parent
ROOMS = {"vardagsrum": "vardagsrum-tomt", "sovrum": "sovrum-tomt", "kok": "kok", "hall": "hall", "badrum": "badrum", "hemmakontor": "hemmakontor", "uteliv": "uteliv"}
JS = """async ([s, marks]) => { const img = new Image(); img.src = s; await img.decode(); const V = RQ.syn, o = await V.read(img, 60000, true); V.golv(o);
  const m = await V.vagg(img, o, 960, marks), f = V.fin(img, m, img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = f.iw; c.height = f.ih; const x = c.getContext('2d'), e = x.createImageData(f.iw, f.ih);
  for (let i = 0; i < f.al.length; i++) { e.data[i * 4] = e.data[i * 4 + 1] = e.data[i * 4 + 2] = f.al[i]; e.data[i * 4 + 3] = 255; } x.putImageData(e, 0, 0); return c.toDataURL('image/png'); }"""


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def translate_path(self, p):
        return str(R / p.split("?")[0][1:])


def shade(photo, m):
    """How much of the light is missing at each place of the floor: 0 in the open, near 1 under a bed."""
    a = np.asarray(photo.convert("L")).astype(np.float32) * m
    soft = lambda x: np.asarray(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(11))).astype(np.float32)  # noqa: E731
    light = soft(a) / np.maximum(soft(m * 255) / 255, 0.02)
    ref = np.percentile(light[m > 0.9], 62)
    return np.clip(1 - light / ref - 0.1, 0, 0.85)


if __name__ == "__main__":
    want = sys.argv[1].split(",") if len(sys.argv) > 1 else list(ROOMS)
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    marks = json.loads((R / "tools/syn/golv.json").read_text())
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), H)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    U = f"http://127.0.0.1:{srv.server_address[1]}/"
    with sync_playwright() as p:
        b = p.chromium.launch()
        g = b.new_page()
        g.on("pageerror", lambda e: print("FEL", str(e)[:300]))
        g.route("**/start", lambda r: r.fulfill(body="<!doctype html><base href='/'><script>window.RQ={}</script><script src='/assets/js/vagg.js'></script><script src='/assets/js/syn.js'></script>", content_type="text/html"))
        g.goto(U + "start")
        for k in want:
            src = f"assets/img/rum/{ROOMS[k]}-1600.webp"
            m = np.asarray(Image.open(io.BytesIO(base64.b64decode(g.evaluate(JS, [U + src, marks.get(k, [])]).split(",")[1]))).convert("L")).astype(np.float32) / 255
            photo = Image.open(R / src).convert("RGB")
            al = m * (1 - 0.8 * shade(photo, m))
            im = Image.new("RGBA", photo.size, (0, 0, 0, 0))
            im.putalpha(Image.fromarray((al * 255).round().astype(np.uint8)))
            f = R / f"assets/syn/golv-{k}.webp"
            im.save(f, "WEBP", quality=60, alpha_quality=82, method=6)
            print(k, f"{f.stat().st_size // 1024} kB")
            if out:
                z = np.asarray(photo).astype(np.float32)
                q = al[..., None] * 0.6
                Image.fromarray((z * (1 - q) + np.array([230, 40, 200]) * q).astype(np.uint8)).save(out / f"golv-{k}.jpg", quality=90)
        b.close()
