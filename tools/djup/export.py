"""Beskär lagren från fyll.py till sin egen yta och skriver dem, med avstånden, till assets/img/djup/<look>/.
Kör: python3 tools/djup/export.py <look> [mapp med lagren, annars /tmp/djup/]"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
look = sys.argv[1]; D = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/djup"); UT = Path(__file__).resolve().parents[2] / "assets/img/djup" / look; UT.mkdir(parents=True, exist_ok=True)
z = json.loads((D / "z.json").read_text()); nx, ny = z["nx"], z["ny"]
ORD = ["vagg", "soffa", "bord", "lampa", "ljus"]; STEG = {"vagg": 32, "soffa": 21, "bord": 10.6}; ut = {"lager": []}
for n in ORD:
    im = Image.open(D / f"{n}.png"); W, H = im.size; k = W / 1800; bh = H / k; px = 6  # bilden täcker -100..1700 i sidled, mått i 1600-skala
    a = np.asarray(im.convert("RGBA"))[..., 3]; ys, xs = np.nonzero(a > 2); x0, y0, x1, y1 = (max(0, xs.min() - px), max(0, ys.min() - px), min(W, xs.max() + px), min(H, ys.max() + px)) if n != "vagg" else (0, 0, W, H)
    im.crop((x0, y0, x1, y1)).convert("RGB" if n == "vagg" else "RGBA").save(UT / f"{n}.webp", quality=88, method=6)
    r = [x0 / k - 100, y0 / k - 100, x1 / k - 100, y1 / k - 100]; g = np.array(z["z"][n]).reshape(ny + 1, nx + 1)
    if n in STEG: c, d = max(2, round((r[2] - r[0]) / STEG[n])), max(2, round((r[3] - r[1]) / STEG[n]))
    else: c = d = 1
    X, Y = np.meshgrid(np.linspace(r[0], r[2], c + 1), np.linspace(r[1], r[3], d + 1)); v = map_coordinates(g, [(Y + 100) / bh * ny, (X + 100) / 1800 * nx], order=1, mode="nearest")
    ut["lager"].append({"n": n, "r": [round(float(t), 1) for t in r], "c": c, "d": d, "z": [round(float(t) * 1000) for t in v.ravel()]}); print(n, im.size, (x1 - x0, y1 - y0), (UT / f"{n}.webp").stat().st_size // 1024, "kB", (c + 1) * (d + 1), "punkter")
(UT / "djup.json").write_text(json.dumps(ut, separators=(",", ":"))); print("djup.json", (UT / "djup.json").stat().st_size // 1024, "kB")
