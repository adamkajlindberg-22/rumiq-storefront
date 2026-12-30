/* RumIQ ser rummet: känner igen golv, väggar, bord, soffa och säng i kundens foto, på kundens egen enhet. Ingenting skickas.
   Modellen (DeepLab v3+ med MobileNet v2, tränad på ADE20K av Google, Apache 2.0) ligger i assets/syn/ och hämtas först när
   den behövs (under 3 MB, sedan ligger den i webbläsaren). Den går i en egen tråd, så sidan hackar inte.
   RQ.syn.read(bild)   → { w, h, g, p }  vad varje ruta i bilden är (grupperna i G nedan) och hur säkert
   RQ.syn.karta(läst, bredd, höjd) → samma sorts karta som exempelrummen har i room.js (MAPS), eller null
   RQ.syn.vagg(bild, läst) → väggens mask för Måla väggen
   Finns ingen hjälp att få (gammal webbläsare, inget nät) svarar read null, och då gäller det gamla sättet. */
(function () {
  const RQ = window.RQ;
  const G = { annat: 0, vagg: 1, golv: 2, tak: 3, fonster: 4, gardin: 5, dorr: 6, sang: 7, soffa: 8, bord: 9, stol: 10, kudde: 11, tavla: 12, sak: 13, skap: 14, matta: 15 };
  const K = 16, OF = { 1: 1, 4: 2, 6: 3, 9: 4, 64: 4, 19: 5, 15: 6, 59: 6, 8: 7, 24: 8, 31: 8, 70: 8, 98: 8, 16: 9, 34: 9, 65: 9, 71: 9, 74: 9, 46: 9, 20: 10, 32: 10, 76: 10, 111: 10, 40: 11, 58: 11, 23: 12, 28: 12, 101: 12, 145: 12, 90: 12,
    18: 13, 37: 13, 42: 13, 67: 13, 68: 13, 75: 13, 83: 13, 99: 13, 113: 13, 126: 13, 136: 13, 138: 13, 143: 13, 144: 13, 93: 13, 148: 13, 149: 13, 48: 13, 82: 13, 116: 13, 112: 13, 121: 13, 133: 13, 125: 13, 142: 13, 11: 14, 25: 14, 36: 14, 45: 14, 51: 14, 63: 14, 100: 14, 130: 14, 50: 14, 72: 14, 119: 14, 29: 15 };
  const VG = window.RQ_VAGG, { pieces, S2L, smp } = VG;
  const GROUPS = new Uint8Array(151); Object.keys(OF).forEach((k) => { GROUPS[k] = OF[k]; });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 10) / 10, med = (l) => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const BASE = () => new URL("assets/syn/", (document.baseURI || location.href).split("#")[0]).href;
  const VER = "SYN_VERSION"; /* the build writes the files' own number here, so that a new one is never mixed up with an old one kept by the browser */
  let worker = null, wait = {}, id = 0, dead = false;
  const can = () => !dead && typeof Worker === "function" && typeof WebAssembly === "object";
  function boot() { if (worker || !can()) return worker;
    try { worker = new Worker(BASE() + "syn.js?v=" + VER); } catch (e) { dead = true; return null; }
    worker.onmessage = (e) => { const f = wait[e.data.id]; if (f) { delete wait[e.data.id]; f(e.data); } };
    worker.onerror = () => { const all = Object.values(wait); wait = {}; try { worker.terminate(); } catch (e) {} worker = null; all.forEach((f) => f({ error: "worker" })); };
    return worker; }

  /* the picture at a size the model likes (about 83 000 points, whatever the shape), read in the other thread */
  async function read(img, ms = 20000, fine, turn) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!iw || !ih || !boot()) return null;
    const A = fine ? 577 * 325 : 385 * 217, k8 = (n) => 8 * Math.round((n - 1) / 8) + 1, w = clamp(k8(Math.sqrt(A * iw / ih)), 129, 801), h = clamp(k8(Math.sqrt(A * ih / iw)), 129, 801);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.imageSmoothingQuality = "high"; if (turn) { cx.translate(w, 0); cx.scale(-1, 1); } cx.drawImage(img, 0, 0, w, h);
    let d; try { d = cx.getImageData(0, 0, w, h).data; } catch (e) { return null; }
    const rgb = new Float32Array(w * h * 3); for (let p = 0, q = 0; p < d.length; p += 4) { rgb[q++] = d[p]; rgb[q++] = d[p + 1]; rgb[q++] = d[p + 2]; }
    const my = ++id, out = await new Promise((ok) => { const t = setTimeout(() => { delete wait[my]; ok({ error: "slow" }); }, ms); wait[my] = (m) => { clearTimeout(t); ok(m); };
      try { worker.postMessage({ id: my, base: BASE(), rgb, h, w, k: K, groups: GROUPS }, [rgb.buffer]); } catch (e) { clearTimeout(t); delete wait[my]; ok({ error: "post" }); } });
    if (out.error) return null;
    const n = out.h * out.w, g = new Uint8Array(n), part = new Float32Array(K); for (let i = 0; i < n; i++) { let b = 0, v = -1; for (let c = 0; c < K; c++) if (out.p[i * K + c] > v) { v = out.p[i * K + c]; b = c; } g[i] = b; part[b] += 1 / n; }
    return { w: out.w, h: out.h, g, p: out.p, part, ms: out.ms };
  }

  /* for the wall tool: two close looks at the photo, one of them mirrored, laid together. Sees thin and shaded things better than one */
  async function readWall(img, step) { const a = await read(img, 30000, true); if (!a) return null; if (step) await step(a); const b = await read(img, 30000, true, true); if (!b) return a;
    const { w, h } = b, wall = new Float32Array(w * h), A = new Float32Array(a.w * a.h); for (let i = 0; i < A.length; i++) A[i] = a.p[i * K + G.vagg];
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) wall[i] = 0.5 * smp(A, a.w, a.h, x / (w - 1) * (a.w - 1), y / (h - 1) * (a.h - 1)) + 0.5 * b.p[(y * w + w - 1 - x) * K + G.vagg];
    return { w, h, wall, part: a.part, ms: a.ms + b.ms }; }


  /* the room's map, in the same words as the hand-drawn ones in room.js: x and y in % of the photo, s = % of its width per metre there */
  function karta(o, W, H) {
    if (!o) return null; const { w, h, g, part } = o, n = w * h, a = W / H, X = (x) => (x + 0.5) / w * 100, Y = (y) => (y + 0.5) / h * 100, px = 100 / w, py = 100 / h, at = (x, y) => g[y * w + x];
    if (part[G.vagg] + part[G.golv] + part[G.matta] < 0.12) return null; /* not a picture of a room */
    const is = (...k) => { const s = new Set(k), m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = s.has(g[i]) ? 1 : 0; return m; };
    const min = Math.max(6, n * 0.004), floor = is(G.golv, G.matta);
    /* where the wall meets the floor, column by column (behind the furniture it is the line between the columns that show it) */
    const wb = new Array(w).fill(null); for (let x = 0; x < w; x++) for (let y = h - 2; y > h * 0.3; y--) if (at(x, y) === G.vagg && floor[(y + 1) * w + x]) { let c = 0; for (let k = 1; k <= 3 && y + k < h; k++) c += floor[(y + k) * w + x]; if (c >= Math.min(3, h - 1 - y)) { wb[x] = Y(y) + py / 2; break; } }
    const known = wb.map((v, x) => (v == null ? null : [x, v])).filter(Boolean), wbAt = (x) => { if (!known.length) return null; let l = null, r = null; for (const k of known) { if (k[0] <= x) l = k; if (k[0] >= x) { r = k; break; } } return l && r ? (r[0] === l[0] ? l[1] : l[1] + (r[1] - l[1]) * (x - l[0]) / (r[0] - l[0])) : (l || r)[1]; };
    /* furniture */
    const big = (m, k = 2) => pieces(m, w, h, min * k), sofas = big(is(G.soffa, G.kudde)).filter((c) => c.cells.some((i) => g[i] === G.soffa)), beds = big(is(G.sang, G.kudde)).filter((c) => c.cells.filter((i) => g[i] === G.sang).length > min * 2 && c.n > n * 0.03),
      tables = big(is(G.bord), 0.8), chests = big(is(G.skap), 0.8), doors = big(is(G.dorr)), things = pieces(is(G.sak), w, h, 3);
    /* how high the camera is held (e, metres) and where the horizon is (hz, %): a thing of known height that stands on the floor
       gives one equation, height · (foot − hz) = e · (foot − top). Two unknowns, pulled towards what is usual */
    const eq = []; const add = (top, foot, m, wt) => { if (foot - top > 6 && foot < 99) eq.push([m, foot - top, m * foot, wt]); };
    sofas.slice(0, 2).forEach((c) => { if (c.y1 < h - 2 && c.x1 - c.x0 > w * 0.12) add(Y(c.y0) - py / 2, Y(c.y1) + py / 2, 0.82, 1); });
    beds.slice(0, 1).forEach((c) => { if (c.y1 < h - 2) add(Y(c.y0), Y(c.y1), 0.95, 0.35); });
    tables.slice(0, 2).forEach((c) => { if (c.y1 < h - 2 && c.n > min * 1.5) add(Y(c.y0), Y(c.y1), 0.66, 0.3); });
    doors.slice(0, 1).forEach((c) => { if (c.y1 < h - 2 && c.y0 > 1 && (c.y1 - c.y0) / h > 0.3) add(Y(c.y0), Y(c.y1), 2.05, 1); });
    { const d = []; for (let x = 0; x < w; x++) { if (wb[x] == null) continue; let y = Math.round(wb[x] / py) - 1; while (y >= 0 && at(x, y) !== G.tak) y--; if (y >= 0) { const top = Y(y) + py / 2; d.push([wb[x] - top, top, wb[x]]); } }
      if (d.length > w * 0.06) { const m = d.sort((p, q) => p[0] - q[0])[d.length >> 1]; add(m[1], m[2], 2.5, 1.4); } }
    let hz = 46, e = 1.25; { /* min Σ wt(m·hz + e·d − m·foot)² + priors */ const wh = 0.02, we = 260; let a11 = wh, a12 = 0, a22 = we, b1 = wh * 46, b2 = we * 1.25; eq.forEach(([m, d, t, wt]) => { a11 += wt * m * m; a12 += wt * m * d; a22 += wt * d * d; b1 += wt * m * t; b2 += wt * d * t; });
      const D = a11 * a22 - a12 * a12; if (Math.abs(D) > 1e-6) { hz = (b1 * a22 - b2 * a12) / D; e = (a11 * b2 - a12 * b1) / D; } const lo = known.length ? med(known.map((k) => k[1])) : 100; hz = clamp(hz, 26, Math.min(60, lo - 7)); e = clamp(e, 0.6, 1.75); }
    const kk = 1 / (e * a), S = (y) => Math.max(4, kk * (y - hz)), F = 78.5 * Math.max(1, H / W);
    /* tops to stand on: where the upper edge of a table, a counter or a low chest runs level */
    const edge = [], surface = [], busy = [];
    [...tables, ...chests].forEach((c) => { const top = new Array(w).fill(null), hid = new Array(w).fill(false), m = new Set(c.cells); for (let x = c.x0; x <= c.x1; x++) for (let y = c.y0; y <= c.y1; y++) if (m.has(y * w + x)) { top[x] = y; hid[x] = y > 0 && at(x, y - 1) === G.sak; break; } /* hid: something stands on it there, so the edge itself is not seen */
      let best = null; for (let x = c.x0; x <= c.x1; x++) { if (top[x] == null || hid[x]) continue; let lo = top[x], hi = top[x], e2 = x, end = x; const ys = [top[x]];
        while (e2 < c.x1 && top[e2 + 1] != null) { e2++; if (hid[e2]) continue; if (Math.max(hi, top[e2]) - Math.min(lo, top[e2]) > 2) break; lo = Math.min(lo, top[e2]); hi = Math.max(hi, top[e2]); end = e2; ys.push(top[e2]); }
        if (ys.length >= 3 && (!best || end - x > best.b - best.a)) best = { a: x, b: end, y: med(ys) }; }
      if (!best) return; { const run = best.b - best.a + 1, over = (y, ks) => { let c = 0; for (let x = best.a; x <= best.b; x++) c += ks.includes(at(x, y)) ? 1 : 0; return c / run; };
        for (let k = 0; k < 3 && best.y > 1 && chests.includes(c) && run > w * 0.28 && over(best.y - 1, [G.bord, G.sak]) > 0.62; k++) best.y--;
        if (best.y > 0 && over(best.y - 1, [G.bord, G.skap, G.golv, G.matta]) > 0.4) return; }
      const yy = Y(best.y) - py / 2, low = chests.includes(c), foot = Math.min(Y(c.y1) + py / 2, 100), x0 = X(best.a) - px / 2, x1 = X(best.b) + px / 2;
      if (x1 - x0 < 5 || yy < (low ? hz - 3 : 30) || yy > 92 || foot - yy < 5) return; if (best.y > 0 && low) { let up = 0; for (let x = best.a; x <= best.b; x++) up += [G.vagg, G.sak, G.tavla, G.fonster, G.gardin].includes(at(x, best.y - 1)) ? 1 : 0; if (up < (best.b - best.a) * 0.6) return; }
      let under = 0, uk = 0; for (let x = c.x0; x <= c.x1; x++) if (c.y1 < h - 1 && m.has(c.y1 * w + x)) { uk++; under += floor[(c.y1 + 1) * w + x]; } const cut = c.y1 >= h - 2 || (uk && under / uk < 0.34), tall = low && x1 - x0 > 30 ? 0.88 : cut && !low ? 0.72 : 0.55;
      const s = clamp(cut ? Math.max((yy - hz) / (Math.max(0.42, e - tall) * a), S(foot) * 0.9) : S(foot), 7, 90), y = r1(yy + clamp(s * a * 0.045, 0.6, 3)); if (edge.some((q) => Math.abs(q[2] - y) < 3 && q[0] < x1 && q[1] > x0)) return;
      const mid = things.filter((t) => { const f = Y(t.y1), l = X(t.x0), r = X(t.x1); return l < x1 && r > x0 && f > yy - 5 && f < yy + 9; }).map((t) => [r1(X(t.x0) - px / 2), r1(X(t.x1) + px / 2), y, r1(Y(t.y0) - py / 2)]);
      edge.push([r1(x0), r1(x1), y]); busy.push(...mid); const c0 = (x0 + x1) / 2, L = x1 - x0; [0.5, 0.22, 0.78].forEach((f) => surface.push([r1(x0 + L * f), y, r1(s), L * s, c0])); });
    /* the largest table first; its middle, then its sides */
    surface.sort((p, q) => q[3] - p[3]); const surf = surface.map((q) => q.slice(0, 3)).slice(0, 7);
    /* bare wall for a print: about 1.5 m up, above the sofa or the bed when there is one, never over a window or another picture */
    const I = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) I[(y + 1) * (w + 1) + x + 1] = (g[y * w + x] === G.vagg ? 1 : 0) + I[y * (w + 1) + x + 1] + I[(y + 1) * (w + 1) + x] - I[y * (w + 1) + x];
    const share = (x0, y0, x1, y1) => { x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1)); const t = (x1 - x0) * (y1 - y0); return t > 0 ? (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / t : 0; };
    const seat = sofas[0] || beds[0], over = seat ? (X(seat.x0) + X(seat.x1)) / 2 : null, cand = [], deep = Math.max(...[sofas[0], beds[0]].filter(Boolean).map((c) => Y(c.y1)), 0), base = (x) => { const b = wbAt(x); return b == null ? (deep ? deep - 3 : hz + 26) : b; };
    [[1, 0.985, 0.22, 0.12], [0.62, 0.97, 0.06, 0.04]].forEach(([z, need, ux, uy]) => { if (cand.length) return; /* a full-size print first; a crowded wall takes a smaller one */
    for (let x = 1; x < w - 1; x++) { const b = base(x), s = S(b), pw = 0.53 * s * z, ph = 0.7 * s * a * z, mid = b - 1.5 * s * a; for (let y = 2; y < h; y++) { const cy = Y(y); if (cy < ph / 2 + 1 || cy > b - 0.75 * s * a || b - cy > 1.85 * s * a) continue; /* never up by the ceiling */ const cx = X(x); if (cx < pw / 2 + 2 || cx > 98 - pw / 2) continue;
        const mx = Math.max(1, pw * ux), my = Math.max(1, ph * uy); if (share((cx - pw / 2 - mx) / px, (cy - ph / 2 - my) / py, (cx + pw / 2 + mx) / px, (cy + ph / 2 + my) / py) < need) continue;
        cand.push([cx, cy, s * z, ph, -Math.abs(cy - mid) / (s * a) * 1.2 - Math.abs(cx - (over == null ? 50 : over)) / 100 * 1.6]); } } });
    cand.sort((p, q) => q[4] - p[4]); const wall = []; cand.forEach(([cx, cy, s, ph]) => { if (wall.length < 4 && !wall.some((q) => Math.abs(q[0] - cx) < 0.53 * s + 4)) wall.push([r1(cx), r1(cy + ph / 2), r1(s)]); });
    if (!wall.length) pieces(is(G.tavla), w, h, 4).slice(0, 2).forEach((c) => { const x = (c.x0 + c.x1) / 2, s = S(base(x | 0)); wall.push([r1(X(x)), r1(Math.min(96, Y(c.y1) + py / 2)), r1(Math.min(s, (X(c.x1) - X(c.x0) + px) / 0.53))]); }); /* no bare wall at all: where a picture hangs already, in its size */
    /* free floor for a basket or a pot: beside the furniture, near the wall, with nothing in front of it */
    const J = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) J[(y + 1) * (w + 1) + x + 1] = floor[y * w + x] + J[y * (w + 1) + x + 1] + J[(y + 1) * (w + 1) + x] - J[y * (w + 1) + x];
    const free = (x0, y0, x1, y1) => { x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1)); const t = (x1 - x0) * (y1 - y0); return t > 0 ? (J[y1 * (w + 1) + x1] - J[y0 * (w + 1) + x1] - J[y1 * (w + 1) + x0] + J[y0 * (w + 1) + x0]) / t : 0; };
    const fur = [...sofas, ...beds, ...tables, ...chests].map((c) => [X(c.x0), X(c.x1), Y(c.y0), Y(c.y1)]), fc = [];
    for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) { const cx = X(x), cy = Y(y), s = S(cy), fw = 0.42 * s, fd = 0.3 * s * a * 0.35; if (cy < hz + 6 || cx < fw / 2 + 1 || cx > 99 - fw / 2) continue; if (free((cx - fw / 2) / px, (cy - fd) / py, (cx + fw / 2) / px, cy / py + 0.5) < 0.97) continue;
      const hide = fur.reduce((t, [a0, a1, b0, b1]) => t + (cx + fw / 2 > a0 && cx - fw / 2 < a1 && cy > b0 && cy - 0.45 * s * a < b1 ? Math.min(cx + fw / 2 - a0, a1 - cx + fw / 2, fw) / fw : 0), 0), b = base(x), roof = at(clamp(Math.round(cx / px), 0, w - 1), clamp(Math.round((cy - 0.5 * s * a) / py), 0, h - 1)), shut = roof === G.bord || roof === G.soffa || roof === G.sang || roof === G.stol ? 0.8 : 0;
      fc.push([cx, cy, -shut - hide * 3 - Math.abs(cy - b - 6) / 30 - (cy > 97 ? 0.6 : 0) - (seat ? Math.min(Math.abs(cx - X(seat.x0)), Math.abs(cx - X(seat.x1))) / 70 : Math.abs(Math.abs(cx - 50) - 28) / 60)]); }
    fc.sort((p, q) => q[2] - p[2]); const flo = []; fc.forEach(([x, y]) => { if (flo.length < 5 && !flo.some((q) => Math.abs(q[0] - x) < 11)) flo.push([r1(x), r1(y)]); });
    /* the rug: its far edge just under the sofa (or in the middle of the open floor), true size towards the camera */
    const rug = []; { let fx = 0, fn = 0, top = 100, bot = 0; for (let i = 0; i < n; i++) if (floor[i]) { fx += X(i % w); fn++; const y = Y((i / w) | 0); if (y < top) top = y; if (y > bot) bot = y; }
      if (fn > n * 0.03) { const mid = sofas[0] || beds[0] || tables.find((c) => Y(c.y1) > top), cx = clamp(mid ? (X(mid.x0) + X(mid.x1)) / 2 * 0.75 + fx / fn * 0.25 : fx / fn, 22, 78), back = clamp(mid && Y(mid.y1) < 92 ? Y(mid.y1) - 1 : top + (bot - top) * 0.3, hz + 8, 92), zb = F / S(back), zf = Math.max(zb - 1.6, F / S(99)), front = clamp(hz + F / zf / kk, back + 4, 99), s = S(front), wd = Math.min(2.3 * s, 86);
        const row = clamp(Math.round((back + front) / 2 / py), 0, h - 1); let f0 = w, f1 = -1; for (let x = 0; x < w; x++) if (floor[row * w + x]) { if (x < f0) f0 = x; f1 = x; }
        const l = X(f0) - 6, rr = X(f1) + 6, cc = rr - l > wd ? clamp(cx, l + wd / 2, rr - wd / 2) : (l + rr) / 2; if (f1 > f0 && free((cc - wd / 2) / px, back / py, (cc + wd / 2) / px, front / py) > 0.3) rug.push([r1(cc), r1(front), r1(wd), +clamp((front - back) / (wd * 0.37 * a), 0.18, 1).toFixed(3)]); } }
    /* cushions against the back, a throw over the edge, the linen on the bed */
    const soft = (c, bed) => { const x0 = X(c.x0), L = X(c.x1) - x0, t = Y(c.y0), d = Y(c.y1) - t, s = r1(S(Math.min(Y(c.y1), 99)) * (bed ? 0.92 : 0.95)); return { x: (f) => r1(x0 + L * f), y: (f) => r1(t + d * f), s }; };
    let cushion = [], thr = [], bedding = []; const so = sofas[0], be = beds[0];
    if (so) { const q = soft(so); cushion = [[q.x(0.31), q.y(0.5), q.s], [q.x(0.7), q.y(0.5), q.s]]; thr = [[q.x(0.24), q.y(0.96), q.s], [q.x(0.8), q.y(0.96), q.s]]; bedding = [[q.x(0.5), q.y(0.6), q.s]]; }
    if (be) { const q = soft(be, true), pil = pieces(is(G.kudde), w, h, 4).filter((c) => c.x0 >= be.x0 - 2 && c.x1 <= be.x1 + 2)[0], px0 = pil ? X((pil.x0 + pil.x1) / 2) : q.x(0.3), py0 = pil ? Y(pil.y1) : q.y(0.42), head = px0 < (X(be.x0) + X(be.x1)) / 2 ? 1 : -1;
      if (!so) { cushion = [[r1(px0 + head * q.s * 0.18), r1(py0 + 1), q.s], [r1(px0 - head * q.s * 0.2), r1(py0 + 1), q.s]]; thr = [[q.x(head > 0 ? 0.74 : 0.26), q.y(0.86), q.s], [q.x(0.5), q.y(0.86), q.s]]; } bedding = [[q.x(head > 0 ? 0.58 : 0.42), q.y(0.56), q.s]]; }
    /* a curtain: where one hangs already, else beside the window, from just above it down to the floor */
    const win = [], cur = big(is(G.gardin), 1.2), wi = big(is(G.fonster), 1.2)[0], hang = (x, t, b) => { const wd = (b - t) / (7.03 * a); win.push([r1(clamp(x, wd / 2, 100 - wd / 2)), r1(b), r1(clamp(wd, 3, 40)), 1]); };
    if (cur.length) { const c = cur.find((q) => q.x1 - q.x0 < w * 0.3) || cur[0]; hang((X(c.x0) + X(c.x1)) / 2, Y(c.y0) - py / 2, Math.max(Y(c.y1) + py / 2, Math.min(99, base((c.x0 + c.x1) >> 1)))); }
    else if (wi) { const l = X(wi.x0), r = X(wi.x1), t = Math.max(0, Y(wi.y0) - 4), right = r < 50 || (l < 100 - r); hang(right ? r + 2 : l - 2, t, Math.min(99, base(right ? wi.x1 : wi.x0))); }
    else hang(94, 6, Math.min(96, base(w - 3)));
    /* where the light comes from */
    let sun = 0; [G.fonster, G.gardin].forEach((k) => { for (let i = 0; i < n; i++) if (g[i] === k) sun += X(i % w) - 50; });
    return { h: r1(hz), k: +kk.toFixed(4), sun: sun < 0 ? -1 : 1, surface: surf, busy: busy.slice(0, 8), edge, cushion, throw: thr, bedding, wall, floor: flo, rug, window: win, vs: r1(S(base(w >> 1))), foto: 1,
      ser: [["golv", part[G.golv] + part[G.matta] > 0.03], ["vagg", part[G.vagg] > 0.06], ["bord", surf.length > 0], ["soffa", !!so], ["sang", !!be && !(so && so.n > be.n)], ["fonster", !!wi || cur.length > 0]].filter((q) => q[1]).map((q) => q[0]) };
  }

  /* ---------------------------------------------------------------- the wall as a mask, for Måla väggen
     The model says roughly where the wall is; the photo's own colours say exactly where it ends (vagg.js, in a thread of its own) */
  const pix = (img, W, H) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, W, H); return x.getImageData(0, 0, W, H); };
  let edge = null, eWait = {}, eDead = false;
  function vagg(img, o, WW = 720, marks) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, WW / Math.max(iw, ih)), W = Math.max(8, Math.round(iw * k)), H = Math.max(8, Math.round(ih * k)), d = pix(img, W, H).data;
    let P = o.wall; if (!P) { P = o.wall = new Float32Array(o.w * o.h); for (let i = 0; i < P.length; i++) P[i] = o.p[i * K + G.vagg]; }
    const here = () => VG.vagg(d, W, H, P, o.w, o.h, marks);
    if (!edge && !eDead && typeof Worker === "function") try { edge = new Worker(BASE() + "vagg.js?v=" + VER); edge.onmessage = (e) => { const f = eWait[e.data.id]; if (f) { delete eWait[e.data.id]; f(e.data.r); } }; edge.onerror = () => { const all = Object.values(eWait); eWait = {}; eDead = true; edge = null; all.forEach((f) => f(null)); }; } catch (e) { eDead = true; }
    if (!edge) return Promise.resolve().then(here);
    const my = ++id; return new Promise((ok) => { eWait[my] = ok; edge.postMessage({ id: my, d, W, H, P, w: o.w, h: o.h, marks }); }).then((r) => r || here()); }
  /* the mask at the size it is shown, one byte a point, and the light on the wall as it is now (ref: a sunlit-to-shaded middle, per colour) */
  function fin(img, m, iw, ih) { if (m.klar) return finKlar(img, m, iw, ih); const src = pix(img, iw, ih), d = src.data, { W, H, p, near } = m, g = m, al = new Uint8Array(iw * ih), hist = [0, 1, 2].map(() => new Uint32Array(256)); let sum = 0;
    for (let y = 0, i = 0; y < ih; y++) { const v = (y + 0.5) * H / ih - 0.5; for (let x = 0; x < iw; x++, i++) { const u = (x + 0.5) * W / iw - 0.5, q = smp(p, W, H, u, v), z0 = smp(near, W, H, u, v); if (z0 < 0.01) continue; let a = q;
        if (z0 < 0.99) { const k = i * 4; a = smp(g.a[0], W, H, u, v) * d[k] / 255 + smp(g.a[1], W, H, u, v) * d[k + 1] / 255 + smp(g.a[2], W, H, u, v) * d[k + 2] / 255 + smp(g.b, W, H, u, v); a = clamp((a - 0.14) / 0.72, 0, 1); }
        const z = (a * 255 + 0.5) | 0; al[i] = z; if (z > 240) { const k = i * 4; hist[0][d[k]]++; hist[1][d[k + 1]]++; hist[2][d[k + 2]]++; sum++; } } }
    return { src, al, ref: refOf(hist, sum), iw, ih, share: sum / (iw * ih) }; }
  function refOf(hist, sum) { const ref = hist.map((h) => { let c = 0; for (let v = 0; v < 256; v++) { c += h[v]; if (c >= sum * 0.6) return Math.max(0.05, S2L[v]); } return 0.6; }), grey = Math.cbrt(ref[0] * ref[1] * ref[2]); ref.forEach((v, i) => { ref[i] = Math.pow(v, 0.62) * Math.pow(grey, 0.38); }); /* the wall was a warm white under a warm light: part of that warmth is the light's, and stays */
    return ref; }
  /* a sample room: its wall is drawn once and for all and checked by eye (assets/syn/vagg-…, made by tools/syn) */
  const maskOf = (pic) => ({ klar: pic });
  function finKlar(img, m, iw, ih) { const src = pix(img, iw, ih), d = src.data, q = pix(m.klar, iw, ih).data, al = new Uint8Array(iw * ih), hist = [0, 1, 2].map(() => new Uint32Array(256)); let sum = 0;
    for (let i = 0, k = 0; i < al.length; i++, k += 4) { const z = q[k]; al[i] = z < 5 ? 0 : z > 250 ? 255 : z; if (z > 240) { hist[0][d[k]]++; hist[1][d[k + 1]]++; hist[2][d[k + 2]]++; sum++; } }
    return { src, al, ref: refOf(hist, sum), iw, ih, share: sum / (iw * ih) }; }
  /* paint: the new colour under the same light. Every point keeps its own share of light and shadow, colour by colour */
  function mala(f, hex, out) { const T = [1, 3, 5].map((j) => S2L[parseInt(hex.slice(j, j + 2), 16)]), d = f.src.data, al = f.al, lut = T.map((t, q) => { const u = new Uint8Array(256); for (let v = 0; v < 256; v++) { let z = t * S2L[v] / f.ref[q]; z = z > 0.8 ? 0.8 + (z - 0.8) / (1 + (z - 0.8) * 2.2) : z; z = Math.min(1, z); u[v] = Math.round(255 * (z <= 0.0031308 ? z * 12.92 : 1.055 * Math.pow(z, 1 / 2.4) - 0.055)); } return u; });
    for (let i = 0, k = 0; i < al.length; i++, k += 4) { const a = al[i]; if (!a) continue; if (a === 255) { out[k] = lut[0][d[k]]; out[k + 1] = lut[1][d[k + 1]]; out[k + 2] = lut[2][d[k + 2]]; } else { const b = a / 255; out[k] = d[k] + (lut[0][d[k]] - d[k]) * b; out[k + 1] = d[k + 1] + (lut[1][d[k + 1]] - d[k + 1]) * b; out[k + 2] = d[k + 2] + (lut[2][d[k + 2]] - d[k + 2]) * b; } } }
  /* the same edge finder for the floor (Mitt rum: a rug lies under the sofa, not over it): the floor and what already lies on it */
  const golv = (o) => { const P = o.wall = new Float32Array(o.w * o.h); for (let i = 0; i < P.length; i++) P[i] = o.p[i * K + G.golv] + o.p[i * K + G.matta]; return o; };
  /* the customer's own photo: where the floor is (alpha) and how dark it lies, as a small picture of its own. null: no floor to speak of.
     The same reckoning as tools/syn/golv.py does for the sample rooms (30 dec) */
  async function golvbild(img) { const o = await read(img, 20000, true); if (!o) return null; const m = await vagg(img, golv(o), 720); if (!m) return null;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, 640 / Math.max(iw, ih)), W = Math.max(8, Math.round(iw * k)), H = Math.max(8, Math.round(ih * k)), f = fin(img, m, W, H); if (f.share < 0.03) return null;
    const S = 10, gw = Math.ceil(W / S), gh = Math.ceil(H / S), n = gw * gh, a = new Float32Array(n), b = new Float32Array(n), d = f.src.data, al = f.al;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const z = al[i]; if (z < 128) continue; const j = ((y / S) | 0) * gw + ((x / S) | 0), q = i * 4; a[j] += 0.299 * d[q] + 0.587 * d[q + 1] + 0.114 * d[q + 2]; b[j]++; }
    const L = new Float32Array(n), all = []; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, c = 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const p = x + v, q = y + u; if (p >= 0 && p < gw && q >= 0 && q < gh) { s += a[q * gw + p]; c += b[q * gw + p]; } } L[y * gw + x] = c ? s / c : -1; if (b[y * gw + x] > S * S * 0.6) all.push(s / c); }
    if (!all.length) return null; all.sort((p, q) => p - q); const ref = Math.max(1, all[Math.floor(all.length * 0.62)]), dim = L.map((v) => (v < 0 ? 0 : clamp(1 - v / ref - 0.1, 0, 0.85)));
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d"), e = cx.createImageData(W, H);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (al[i]) e.data[i * 4 + 3] = Math.round(al[i] * (1 - 0.8 * smp(dim, gw, gh, (x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5)) / 8) * 8; /* in steps: half the file */
    cx.putImageData(e, 0, 0); return cv.toDataURL("image/webp", 0.8); }
  RQ.syn = { golvbild, golv, readWall, vagg, fin, maskOf, mala, G, K, can, read, karta, warm: () => { boot(); } };
})();
