/* RumIQ: where the wall ends, to the point (Måla väggen, 27 dec). Only arithmetic, nothing here touches the page: the same file is the
   picture tools' helper and, as assets/syn/vagg.js, a thread of its own, so the page never stands still while the edge is found. */
((root) => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const S2L = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; S2L[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  /* pieces that hang together, largest first: { n, x0, x1, y0, y1, cells } */
  function pieces(m, w, h, min) { const seen = new Uint8Array(w * h), out = [];
    for (let s = 0; s < w * h; s++) { if (!m[s] || seen[s]) continue; const q = [s]; seen[s] = 1; let a = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
      while (a < q.length) { const i = q[a++], x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && m[j] && !seen[j]) { seen[j] = 1; q.push(j); } }
      if (q.length >= min) out.push({ n: q.length, x0, x1, y0, y1, cells: q }); }
    return out.sort((a, b) => b.n - a.n); }
  function box(s, W, H, r, t, o) { const n = W * H, k = 1 / (2 * r + 1); t = t || new Float32Array(n); o = o || new Float32Array(n);
    for (let y = 0; y < H; y++) { const b = y * W; let q = s[b] * (r + 1); for (let x = 1; x <= r; x++) q += s[b + Math.min(W - 1, x)]; q += 0; let sum = s[b] * r; for (let x = 0; x <= r; x++) sum += s[b + Math.min(W - 1, x)]; for (let x = 0; x < W; x++) { t[b + x] = sum * k; sum += s[b + (x + r + 1 < W ? x + r + 1 : W - 1)] - s[b + (x - r > 0 ? x - r : 0)]; } }
    const c = new Float32Array(W); for (let x = 0; x < W; x++) c[x] = t[x] * r; for (let y = 0; y <= r; y++) { const b = Math.min(H - 1, y) * W; for (let x = 0; x < W; x++) c[x] += t[b + x]; }
    for (let y = 0; y < H; y++) { const b = y * W, u = (y + r + 1 < H ? y + r + 1 : H - 1) * W, v = (y - r > 0 ? y - r : 0) * W; for (let x = 0; x < W; x++) { o[b + x] = c[x] * k; c[x] += t[u + x] - t[v + x]; } }
    return o; }
  /* p follows the edges in the colour picture I = [r, g, b]; returns the line for each place: p ≈ a·I + b */
  function guided(I, p, W, H, r, eps) { const n = W * H, mul = (a, b) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; }, B = (a) => box(a, W, H, r);
    const m = I.map(B), mp = B(p), cp = I.map((c) => B(mul(c, p))), v = [B(mul(I[0], I[0])), B(mul(I[0], I[1])), B(mul(I[0], I[2])), B(mul(I[1], I[1])), B(mul(I[1], I[2])), B(mul(I[2], I[2]))];
    const a = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], b = new Float32Array(n);
    for (let i = 0; i < n; i++) { const r0 = m[0][i], g0 = m[1][i], b0 = m[2][i], q = mp[i], c0 = cp[0][i] - r0 * q, c1 = cp[1][i] - g0 * q, c2 = cp[2][i] - b0 * q;
      const A = v[0][i] - r0 * r0 + eps, D = v[1][i] - r0 * g0, E = v[2][i] - r0 * b0, F = v[3][i] - g0 * g0 + eps, J = v[4][i] - g0 * b0, L = v[5][i] - b0 * b0 + eps;
      const i0 = F * L - J * J, i1 = J * E - D * L, i2 = D * J - F * E, det = A * i0 + D * i1 + E * i2 || 1e-12, i3 = A * L - E * E, i4 = D * E - A * J, i5 = A * F - D * D;
      const x = (i0 * c0 + i1 * c1 + i2 * c2) / det, y = (i1 * c0 + i3 * c1 + i4 * c2) / det, z = (i2 * c0 + i4 * c1 + i5 * c2) / det; a[0][i] = x; a[1][i] = y; a[2][i] = z; b[i] = q - x * r0 - y * g0 - z * b0; }
    return { a: a.map(B), b: B(b) }; }
  const smp = (a, W, H, x, y) => { x = x < 0 ? 0 : x > W - 1.001 ? W - 1.001 : x; y = y < 0 ? 0 : y > H - 1.001 ? H - 1.001 : y; const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * W + x0; return a[i] * (1 - fx) * (1 - fy) + a[i + 1] * fx * (1 - fy) + a[i + W] * (1 - fx) * fy + a[i + W + 1] * fx * fy; };
  /* the best border between two sides (Boykov & Kolmogorov's max-flow on a grid of points). t[i] > 0 pulls the point to the wall, < 0 away
     from it; nb[d][i] is the price of a border between the point and its neighbour d. Returns 1 for wall. The result is one whole, even line
     along the photo's edges, never a frayed one */
  function cut(t, nb, W, H) { const X = W + 2, Y = H + 2, N = X * Y, D = [1, -1, X, -X, X + 1, -X - 1, -X + 1, X - 1], tr = new Float32Array(N), cap = D.map(() => new Float32Array(N)), E = 1e-4;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = (y + 1) * X + x + 1; tr[j] = t[i]; if (x < W - 1) cap[0][j] = cap[1][j + 1] = nb[0][i]; if (y < H - 1) cap[2][j] = cap[3][j + X] = nb[1][i]; if (x < W - 1 && y < H - 1) cap[4][j] = cap[5][j + X + 1] = nb[2][i]; if (x < W - 1 && y > 0) cap[6][j] = cap[7][j - X + 1] = nb[3][i]; }
    const tree = new Uint8Array(N), par = new Int8Array(N).fill(-2), ts = new Int32Array(N), ds = new Int32Array(N), act = new Uint8Array(N); let A = [], B = [], time = 0; const orph = []; /* par: -1 the end itself, -2 none, else the way to the parent */
    const wake = (i) => { if (!act[i]) { act[i] = 1; B.push(i); } };
    for (let i = 0; i < N; i++) if (tr[i] > E || tr[i] < -E) { tree[i] = tr[i] > 0 ? 1 : 2; par[i] = -1; ds[i] = 1; }
    for (let i = 0; i < N; i++) if (tree[i]) { for (let d = 0; d < 8; d++) { const j = i + D[d]; if (j >= 0 && j < N && cap[d][i] > E && tree[j] !== tree[i]) { act[i] = 1; A.push(i); break; } } } /* only the points along the band can meet */
    let ai = 0, cur = -1;
    for (;;) { let i = cur; cur = -1; if (i < 0 || !tree[i]) { for (;;) { if (ai >= A.length) { A = B; B = []; ai = 0; if (!A.length) { i = -1; break; } } i = A[ai++]; act[i] = 0; if (tree[i]) break; } if (i < 0) break; }
      let from = -1, dir = 0; const mine = tree[i];
      for (let d = 0; d < 8; d++) { const j = i + D[d]; if ((mine === 1 ? cap[d][i] : cap[d ^ 1][j]) <= E) continue; if (!tree[j]) { tree[j] = mine; par[j] = d ^ 1; ts[j] = ts[i]; ds[j] = ds[i] + 1; wake(j); } else if (tree[j] !== mine) { from = mine === 1 ? i : j; dir = mine === 1 ? d : d ^ 1; break; } else if (ts[j] <= ts[i] && ds[j] > ds[i]) { par[j] = d ^ 1; ts[j] = ts[i]; ds[j] = ds[i] + 1; } }
      time++; if (from < 0) continue; cur = i;
      /* the narrowest place on the way, then the flow through it */
      const to = from + D[dir]; let f = cap[dir][from], k; for (k = from; par[k] !== -1; k += D[par[k]]) { const c = cap[par[k] ^ 1][k + D[par[k]]]; if (c < f) f = c; } if (tr[k] < f) f = tr[k]; for (k = to; par[k] !== -1; k += D[par[k]]) { const c = cap[par[k]][k]; if (c < f) f = c; } if (-tr[k] < f) f = -tr[k];
      cap[dir][from] -= f; cap[dir ^ 1][to] += f;
      for (k = from; par[k] !== -1;) { const d = par[k], u = k + D[d]; cap[d][k] += f; if ((cap[d ^ 1][u] -= f) <= E) { cap[d ^ 1][u] = 0; par[k] = -2; orph.push(k); } k = u; } tr[k] -= f; if (tr[k] <= E) { tr[k] = 0; par[k] = -2; orph.push(k); }
      for (k = to; par[k] !== -1;) { const d = par[k], u = k + D[d]; cap[d ^ 1][u] += f; if ((cap[d][k] -= f) <= E) { cap[d][k] = 0; par[k] = -2; orph.push(k); } k = u; } tr[k] += f; if (tr[k] >= -E) { tr[k] = 0; par[k] = -2; orph.push(k); }
      while (orph.length) { const o = orph.pop(), m = tree[o]; let best = -2, bd = 1e9;
        for (let d = 0; d < 8; d++) { const j = o + D[d]; if ((m === 1 ? cap[d ^ 1][j] : cap[d][o]) <= E || tree[j] !== m || par[j] === -2) continue; let q = j, c = 0, ok = true;
          for (;;) { if (ts[q] === time) { c += ds[q]; break; } const w = par[q]; c++; if (w === -1) { ts[q] = time; ds[q] = 1; break; } if (w === -2) { ok = false; break; } q += D[w]; }
          if (!ok) continue; if (c < bd) { bd = c; best = d; } for (q = j; ts[q] !== time; q += D[par[q]]) { ts[q] = time; ds[q] = c--; } }
        if (best !== -2) { par[o] = best; ts[o] = time; ds[o] = bd + 1; continue; }
        for (let d = 0; d < 8; d++) { const j = o + D[d]; if (tree[j] !== m) continue; if ((m === 1 ? cap[d ^ 1][j] : cap[d][o]) > E) wake(j); if (par[j] >= 0 && j + D[par[j]] === o) { par[j] = -2; orph.push(j); } } tree[o] = 0; } }
    const out = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = tree[(y + 1) * X + x + 1] === 1 ? 1 : 0; return out; }

  /* a brush stroke on the marks: who = 1 wall, 2 not wall; r and the points in % of the photo's width and height */
  function stroke(hand, W, H, who, r, pts) { const R = Math.max(1, r * W / 100), P = pts.map(([x, y]) => [x * W / 100, y * H / 100]); for (let k = 0; k < Math.max(1, P.length - 1); k++) { const a = P[k], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R)); y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + R)); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R)); x <= Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + R)); x++) { const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L, 0, 1), u = x - a[0] - t * dx, v = y - a[1] - t * dy; if (u * u + v * v <= R * R) hand[y * W + x] = who; } } return hand; }
  const FL = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  function LAB(I, n) { const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n); for (let i = 0; i < n; i++) { const r = S2L[(I[0][i] * 255 + 0.5) | 0], g = S2L[(I[1][i] * 255 + 0.5) | 0], b = S2L[(I[2][i] * 255 + 0.5) | 0], x = FL((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = FL(0.2126 * r + 0.7152 * g + 0.0722 * b), z = FL((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883); L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z); } return [L, A, B]; }
  /* the wall in the photo, 0–1 for every point of a small copy of it (d: its points, RGBA). P: how sure the model is of the wall, w × h.
     marks (optional): the customer's own strokes, [who, r, [x, y], …], 1 = wall, 2 = not wall */
  function vagg(d, W, H, P, w, h, marks) { const n = W * H, hand = marks && marks.length ? new Uint8Array(n) : null; if (hand) marks.forEach(([who, r, ...pts]) => stroke(hand, W, H, who, r, pts));
    const I = [0, 1, 2].map((c) => { const f = new Float32Array(n); for (let i = 0, q = c; i < n; i++, q += 4) f[i] = d[q] / 255; return f; });
    const p = new Float32Array(n); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) p[i] = smp(P, w, h, x / (W - 1) * (w - 1), y / (H - 1) * (h - 1));
    const lab = LAB(I, n), R = Math.round(W / 22), e = Math.max(2, Math.round(W / w * 0.9)), wb = box(p, W, H, e), sure = new Float32Array(n); for (let i = 0; i < n; i++) sure[i] = p[i] > 0.85 && wb[i] > 0.85 ? 1 : 0;
    /* another hue than the wall round it, measured as the balance between the colours: that stays the same in shadow, so a wooden skirting board
       in the shade is still wood and a shaded wall is still wall. Sunlight makes a wall lighter and warmer: that is wall too */
    const bal = [0, 2].map((c) => { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = Math.log((S2L[(I[c][i] * 255 + 0.5) | 0] + 0.006) / (S2L[(I[1][i] * 255 + 0.5) | 0] + 0.006)); return f; }), cnt = box(sure, W, H, R), cn2 = box(sure, W, H, R * 4);
    const mean = [lab[0], ...bal].map((c) => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = c[i] * sure[i]; const u = box(t, W, H, R), v = box(t, W, H, R * 4); let a = 0, b = 1e-6; for (let i = 0; i < n; i++) if (sure[i]) { a += c[i]; b++; } a /= b; for (let i = 0; i < n; i++) u[i] = (u[i] + v[i] * 0.15 + a * 0.004) / (cnt[i] + cn2[i] * 0.15 + 0.004); return u; });
    const hue = new Float32Array(n); for (let i = 0; i < n; i++) { const dl = lab[0][i] - mean[0][i], x = (bal[0][i] - mean[1][i]) / 0.2, y = (bal[1][i] - mean[2][i]) / 0.26, k = dl > 0 && y < 0.3 ? 1 / (1 + dl * 0.16) : dl < -8 ? 0.78 : 1; hue[i] = 6.5 * k * Math.sqrt(x * x + y * y); }
    const t = new Float32Array(n); for (let i = 0; i < n; i++) { const q = clamp(p[i], 0.02, 0.98); t[i] = (Math.log(q / (1 - q)) + clamp((6.5 - hue[i]) * 0.6, -6, 0.5)) * 0.55; if (wb[i] < 0.04) t[i] = -40; if (hand && hand[i]) t[i] = hand[i] === 1 ? 60 : -60; }
    /* the price of a border: low where the photo has an edge, judged against how much it varies just there (a beige sofa on a beige wall has a weak but clear edge) */
    const J = [[1, 0], [0, 1], [1, 1], [1, -1]], diff = J.map(([dx, dy]) => { const f = new Float32Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x + dx, v = y + dy; if (u >= W || v < 0 || v >= H) continue; const i = y * W + x, j = v * W + u, l = lab[0][i] - lab[0][j], a = lab[1][i] - lab[1][j], b = lab[2][i] - lab[2][j]; f[i] = l * l + 1.6 * a * a + 1.6 * b * b; } return f; });
    const near = box(diff[0], W, H, 9), nea2 = box(diff[1], W, H, 9), nb = J.map(([dx, dy], z) => { const f = new Float32Array(n), len = dx && dy ? 0.707 : 1; for (let i = 0; i < n; i++) { const s = 2 * clamp((near[i] + nea2[i]) * 0.5, 0.25, 9) + 0.3; f[i] = len * (0.05 + 5 * Math.exp(-diff[z][i] / s)); } return f; });
    const m = cut(t, nb, W, H); [1, 0].forEach((who) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = m[i] === who ? 1 : 0; pieces(u, W, H, 1).forEach((c) => { if (c.n < n * (who ? 0.004 : 0.0004) && !(hand && c.cells.some((i) => hand[i]))) c.cells.forEach((i) => { m[i] = 1 - who; }); }); }); /* crumbs */
    const q = new Float32Array(n); for (let i = 0; i < n; i++) q[i] = m[i] ? 1 - clamp((hue[i] - 15) / 6, 0, 1) * (lab[0][i] > 30 ? 1 : 0) : 0;
    const g = guided(I, q, W, H, 2, 2e-5); return { W, H, p: q, a: g.a, b: g.b, near: box(q, W, H, 2) }; }
  root.RQ_VAGG = { pieces, S2L, box, smp, stroke, vagg };
  if (typeof document === "undefined") root.onmessage = (e) => { const q = e.data; let r; try { r = vagg(q.d, q.W, q.H, q.P, q.w, q.h, q.marks); } catch (x) { root.postMessage({ id: q.id, error: String(x) }); return; }
    root.postMessage({ id: q.id, r }, [r.p.buffer, r.b.buffer, r.near.buffer, ...r.a.map((x) => x.buffer)]); };
})(self);
