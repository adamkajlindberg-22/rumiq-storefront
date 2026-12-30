/* RumIQ: Tavelväggen (28 dec). Your own pictures, or our prints, in frames on the wall, in the right size: over the sofa, on a bare wall
   or in a photo of your own room. The frames are drawn to scale from one measure the customer knows, and the tool says where every nail
   goes. Nothing is sent and nothing costs anything: the pictures stay in the browser. */
(() => {
  const RQ = window.RQ, V = RQ.views, S = RQ.shop, esc = RQ.esc, $ = RQ.$, $$ = RQ.$$;
  const KEY = "rumiq-tavla", PIC = "rumiq-tavla-bild", clamp = (v, a, b) => Math.max(a, Math.min(b, v)), T = (t) => (window.RQ_LANG === "en" && window.RQ_t && window.RQ_t(t)) || t;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const loadIm = (src) => new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error("img")); im.src = src; });

  /* ---- sizes in centimetres. "b" stands, "bl" lies down; a print from the shop brings its own size, "50x70" */
  const SIZE = { a: [21, 30], b: [30, 40], c: [40, 50], d: [50, 70], e: [70, 100] };
  const dim = (t) => { const m = /^(\d+)x(\d+)$/.exec(t); if (m) return [+m[1], +m[2]]; const s = SIZE[t[0]] || SIZE.b; return t[1] === "l" ? [s[1], s[0]] : s; };
  const same = (a, b) => (a[0] === b[0] && a[1] === b[1]);
  const token = (w, h) => { const k = Object.keys(SIZE).find((x) => same(SIZE[x], [w, h]) || same(SIZE[x], [h, w])); return k ? k + (w > h ? "l" : "") : `${w}x${h}`; };
  const cmText = (t) => dim(t).join(" × ") + " cm";
  /* the arrangements: columns from left to right, each with its frames from the top. Several sizes of each: the one that fits the width */
  const LAY = [
    ["en", "En", [[["c"]], [["d"]], [["e"]], [["el"]]]],
    ["par", "Två", [[["b"], ["b"]], [["c"], ["c"]], [["d"], ["d"]], [["e"], ["e"]]]],
    ["tre", "Tre på rad", [[["a"], ["a"], ["a"]], [["b"], ["b"], ["b"]], [["c"], ["c"], ["c"]], [["d"], ["d"], ["d"]], [["e"], ["e"], ["e"]]]],
    ["stor", "En stor, två små", [[["c"], ["al", "al"]], [["d"], ["bl", "bl"]], [["e"], ["dl", "dl"]]]],
    ["fyra", "Fyra i rutor", [[["a", "a"], ["a", "a"]], [["b", "b"], ["b", "b"]], [["c", "c"], ["c", "c"]], [["d", "d"], ["d", "d"]]]],
    ["fem", "Salong, fem", [[["a", "al"], ["c"], ["al", "a"]], [["b", "bl"], ["d"], ["bl", "b"]], [["c", "cl"], ["e"], ["cl", "c"]]]],
    ["sex", "Sex i rutor", [[["a", "a"], ["a", "a"], ["a", "a"]], [["b", "b"], ["b", "b"], ["b", "b"]], [["c", "c"], ["c", "c"], ["c", "c"]], [["d", "d"], ["d", "d"], ["d", "d"]]]],
    ["sju", "Salong, sju", [[["a", "al"], ["c"], ["al", "a"], ["a", "al"]], [["a", "b"], ["d"], ["bl", "b"], ["b", "a"]], [["b", "c"], ["e"], ["cl", "c"], ["c", "b"]]]],
  ];
  const layOf = (id) => LAY.find((l) => l[0] === id) || LAY[5];
  const widthOf = (cols, gap) => cols.reduce((s, c) => s + Math.max(...c.map((t) => dim(t)[0])), 0) + gap * (cols.length - 1), heightOf = (c, gap) => c.reduce((s, t) => s + dim(t)[1], 0) + gap * (c.length - 1);
  const gapOf = (cols) => (cols.some((c) => c.some((t) => dim(t)[0] * dim(t)[1] < 700)) ? 5 : 6);

  /* ---- the walls. x0–x1: what the customer's measure is in the picture, y: the line the frames hang over (per cent of the picture).
     wide and tall: the part of the picture that is shown on a computer and on a phone */
  const PLACE = {
    soffa: { name: "Över soffan", ask: "Soffans bredd", over: "soffans ovankant", mid: "soffan", im: "vardagsrum-tomt", x0: 36, x1: 76.6, y: 50, a: 120, b: 340, d: 220, share: 2 / 3, wide: [20, 0, 92.6, 88], tall: [31, 3, 81.6, 90] },
    vagg: { name: "På en tom vägg", ask: "Väggens bredd", over: "golvet", mid: "väggen", floor: 150, least: 225, im: "hemmakontor", x0: 1.5, x1: 50, y: 91, a: 160, b: 340, d: 250, share: 0.6, wide: [0, 4, 72, 96], tall: [0, 5, 52, 96] },
    foto: { name: "Ditt foto", ask: "Hur brett är strecket på riktigt?", over: "strecket", mid: "strecket", x0: 30, x1: 70, y: 55, a: 40, b: 500, d: 200, share: 2 / 3 },
  };
  const FRAME = [["ek", "Ek", "#C49A69"], ["svart", "Svart", "#2B2A28"], ["vit", "Vit", "#F4F1EA"], ["massing", "Mässing", "#B8954F"]];
  const OVER = 22, SHADE = "rgba(52,40,26,.42)";

  /* ---- example motifs, drawn here, so that the frames are never empty. They are not for sale and say so */
  const M = (d) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="500" height="700" viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice">${d}</svg>`)}`;
  const MOTIF = [
    M('<path fill="#EFE7DA" d="M0 0h100v140H0z"/><circle cx="62" cy="54" r="14" fill="#C9764F"/><path d="M0 84q26-16 52-3t48-7v66H0z" fill="#A9B49A"/><path d="M0 98q30-11 58 0t42-5v47H0z" fill="#6F7D66"/>'),
    M('<path fill="#F3EDE2" d="M0 0h100v140H0z"/><path d="M50 108C47 84 47 66 53 40M49 84c-11-3-17-11-18-21 11 1 18 9 18 21zM50 70c10-3 16-10 17-20-11 1-17 9-17 20zM51 56c-9-3-13-9-14-17 9 1 14 8 14 17z" fill="#8E9A7E" stroke="#5F6B52" stroke-width="1.2" stroke-linejoin="round"/>'),
    M('<path fill="#E4D6BF" d="M0 0h100v140H0z"/><path d="M22 104V74a28 28 0 0 1 56 0v30z" fill="#B5694B"/><path d="M33 104V76a17 17 0 0 1 34 0v28z" fill="#E4D6BF"/><path d="M42 104V79a8 8 0 0 1 16 0v25z" fill="#2F3A34"/>'),
    M('<path fill="#F1EBDF" d="M0 0h100v140H0z"/><g fill="none" stroke="#2B2C2A" stroke-width="1.6" stroke-linecap="round"><path d="M24 58c14-16 24 14 38 0s12-16 16-10M22 70c14-16 26 14 40 0s14-14 18-8M22 82c14-16 26 14 40 0s14-14 18-8"/></g>'),
    M('<path fill="#D9C4A3" d="M0 0h100v140H0z"/><circle cx="41" cy="64" r="21" fill="#F1EBDF"/><circle cx="60" cy="78" r="21" fill="#7A8791" fill-opacity=".86"/>'),
    M('<path fill="#F4EEE4" d="M0 0h100v140H0z"/><path d="M39 78h22l4 9c4 10-1 21-15 21s-19-11-15-21z" fill="#B99A76"/><path d="M50 78V46M50 60c-7-2-11-7-12-14M50 54c6-2 10-7 11-13" fill="none" stroke="#4C5A46" stroke-width="1.5" stroke-linecap="round"/><circle cx="38" cy="45" r="3.4" fill="#C9764F"/><circle cx="61" cy="40" r="3.4" fill="#C9764F"/><circle cx="50" cy="44" r="3.4" fill="#C9764F"/>'),
    M('<path fill="#33443A" d="M0 0h100v140H0z"/><path d="M50 38a24 24 0 1 0 17 41 19 19 0 1 1-17-41z" fill="#E7D9B8"/>'),
  ];

  /* our prints: what can be bought first. One in several sizes hangs in the size that was chosen ({ t: "p", h, v }) */
  const prints = () => RQ.PRODUCTS.filter((p) => RQ.sizeKinds.tavla(p) && S.sizesOf(p).some((x) => x.z.h || x.z.d)).sort((a, b) => S.isSoldOut(a) - S.isSoldOut(b));
  const zOf = (o) => { const p = RQ.byHandle(o.h), z = p && S.sizeOf(p, o.v); return z && z.w > 0 && (z.h || z.d) ? z : null; }, tokOf = (o) => { const z = zOf(o); return token(z.w, z.h || z.d); };
  const idOf = (o) => (o.v != null ? `${o.h}::${o.v}` : S.vid(o.h));
  /* the size of it that is nearest to the frames given, among those that can be bought */
  const nearV = (p, slots) => { const l = S.sizesOf(p).filter((x) => x.v != null), ok = l.filter((x) => !x.out), far = (z) => Math.min(...slots.map(([w, h]) => Math.abs(w - z.w) + Math.abs(h - (z.h || z.d)))); const b = (ok.length ? ok : l).sort((x, y) => far(x.z) - far(y.z))[0]; return b ? b.v : S.several(p) ? S.firstOf(p.handle) : null; };
  /* "säljs utan ram": then it hangs in the frame you choose. A print with a frame of its own is shown as it is */
  const noFrame = (p) => /utan ram|oramad|ram(?:en)?:? (?:ingår (?:ej|inte)|medföljer (?:ej|inte)|nej)|unframed|without (?:a )?frame|frame not included/i.test([p.name, p.en, p.short, p.story, p.material, ...(p.facts || []).map((x) => x.join(": "))].join(" ")), bareP = (o) => !!o && o.t === "p" && noFrame(RQ.byHandle(o.h));

  let st = null;
  /* what is remembered: the choices in one place, the pictures (heavy, private) in another; at sign-out both are put aside (auth.js) */
  const recall = () => {
    const s = S.store.get(KEY, null) || {}, b = S.store.get(PIC, null) || {}, num = (k) => clamp(Math.round(+(s.w || {})[k] || PLACE[k].d), PLACE[k].a, PLACE[k].b), okPic = (p) => p && ((p.t === "egen" && /^data:image\//.test(p.src || "")) || (p.t === "p" && zOf(p)));
    const pool = (Array.isArray(b.pool) ? b.pool : []).map((p) => (okPic(p) ? p : null)), foto = b.foto && /^data:image\//.test(b.foto.src || "") ? b.foto : null, first = prints()[0];
    const o = { place: PLACE[s.place] && (s.place !== "foto" || foto) ? s.place : "soffa", w: { soffa: num("soffa"), vagg: num("vagg"), foto: num("foto") }, lay: layOf(s.lay)[0], ram: FRAME.some((f) => f[0] === s.ram) ? s.ram : "ek", mat: s.mat !== false, hak: clamp(Math.round(+s.hak >= 0 ? +s.hak : 3), 0, 30), ov: s.ov && typeof s.ov === "object" ? s.ov : {}, at: Array.isArray(s.at) ? s.at.map((x) => (pool[x] ? x : null)) : null, pool, foto };
    if (!o.at) { o.at = []; if (first) { o.pool = [{ t: "p", h: first.handle, v: nearV(first, [SIZE.d]) }]; o.at[2] = 0; } } return o;
  };
  let full = false;
  const keep = (pics) => {
    S.store.set(KEY, { place: st.place, w: st.w, lay: st.lay, ram: st.ram, mat: st.mat, hak: st.hak, ov: st.ov, at: st.at });
    if (pics && S.store.set(PIC, { pool: st.pool, foto: st.foto }) === false && !full) { full = true; RQ.toast("Bilderna får inte plats i webbläsarens minne. De finns kvar tills du stänger sidan."); }
  };

  /* ---- where everything hangs, in centimetres: x from the middle, y upwards from the line */
  /* the sizes of one arrangement, the best first: about two thirds of the sofa, never wider than it or up through the ceiling. A print
     that hangs there brings its size, so the arrangement that already has a frame like it comes first and the others stay even */
  const sizes = (id, want) => { const P = PLACE[st.place], w = st.w[st.place], room = P.floor ? Math.min(195, 2 * (roof() - P.floor)) : head(); return layOf(id)[2].map((c) => { const g = gapOf(c), W = widthOf(c, g), H = Math.max(...c.map((x) => heightOf(x, g))), fits = W <= w && H <= room; return { c, W, H, fits, has: !!want && c.some((x) => x.includes(want)), s: Math.abs(W - w * P.share) + (W > w ? 60 : 0) + (H > room ? 40 + H - room : 0) }; }).sort((a, b) => a.s - (a.has ? 300 : 0) - b.s + (b.has ? 300 : 0)); };
  const wanted = () => { const n = layOf(st.lay)[2][0].reduce((s, c) => s + c.length, 0); for (let i = 0; i < n; i++) { const p = picAt(i); if (p && p.t === "p") return tokOf(p); } return ""; };
  const cols = () => {
    let n = 0; return sizes(st.lay, wanted())[0].c.map((col) => col.map((t) => { const i = n++, p = picAt(i); return p && p.t === "p" ? tokOf(p) : st.ov[i] || t; }));
  };
  const picAt = (i) => (st.at[i] != null && st.pool[st.at[i]]) || null;
  const ref = () => (st.place === "foto" && st.foto ? st.foto.ref : PLACE[st.place]), ratio = () => (st.place === "foto" && st.foto ? st.foto.w / st.foto.h : 1600 / 893);
  const perCm = () => (ref().x1 - ref().x0) / Math.max(st.w[st.place], PLACE[st.place].least || 0); /* per cent of the picture's width for one centimetre. A bare wall narrower than the one in the picture is marked out in it instead, or eye level would end up above the picture */
  const head = () => ref().y / (perCm() * ratio()) - OVER - 5; /* how much wall there is above the sofa in the picture */
  const roof = () => (ref().y - 7) / (perCm() * ratio()); /* how high up from the floor the picture reaches */
  const plan = () => {
    const c = cols(), g = gapOf(c), W = widthOf(c, g), Hs = c.map((x) => heightOf(x, g)), H = Math.max(...Hs), P = PLACE[st.place], low = P.floor ? Math.max(20, P.floor - H / 2) : OVER, out = []; let x = -W / 2, i = 0;
    c.forEach((col, k) => { const cw = Math.max(...col.map((t) => dim(t)[0])), side = k - (c.length - 1) / 2; let y = low + H - (H - Hs[k]) / 2;
      col.forEach((t) => { const [w, h] = dim(t), fx = side < -0.1 ? x + cw - w : side > 0.1 ? x : x + (cw - w) / 2; out.push({ i: i++, t, w, h, x: fx, top: y }); y -= h + g; }); x += cw + g; });
    return { f: out, W, H, low, top: low + H, g };
  };
  const spot = (f) => { const r = ref(), k = perCm(), mid = (r.x0 + r.x1) / 2; return { x: mid + f.x * k, y: r.y - f.top * k * ratio(), w: f.w * k, h: f.h * k * ratio() }; };
  /* the customer's pictures into a new arrangement: prints where their size already is, the rest where they stand or lie the same way */
  const deal = () => {
    const chosen = []; st.at.forEach((x) => { if (x != null && st.pool[x] && !chosen.includes(x)) chosen.push(x); }); st.pool.forEach((p, k) => { if (p && !chosen.includes(k)) chosen.push(k); });
    st.at = []; st.ov = {}; const pr = chosen.filter((k) => st.pool[k].t === "p"), size = pr.length ? tokOf(st.pool[pr[0]]) : "", home = size && sizes(st.lay, size).find((x) => x.has && x.fits); /* a print waits outside an arrangement that has no frame of its size */
    if (home) { let i = 0; home.c.forEach((c) => c.forEach((t) => { if (st.at.length <= i && !st.at.some((x) => x != null) && t === size) st.at[i] = pr[0]; i++; })); }
    const slots = plan().f, free = new Set(slots.map((f) => f.i)), put = (k, i) => { st.at[i] = k; free.delete(i); };
    st.at = []; pr.forEach((k) => { const t = tokOf(st.pool[k]), f = home && slots.find((x) => free.has(x.i) && x.t === t); if (f && !(st.lay === "en" && chosen[0] !== k)) put(k, f.i); });
    chosen.filter((k) => st.pool[k].t === "egen").forEach((k) => { if (!free.size) return; const lies = st.pool[k].r > 1, l = slots.filter((f) => free.has(f.i)); put(k, (l.find((f) => (f.w > f.h) === lies) || l[0]).i); });
  };

  const I = {
    foto: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>', ner: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
    matt: '<svg viewBox="0 0 24 24"><path d="M4 15.5L15.5 4l4.5 4.5L8.5 20z"/><path d="M7.5 12l2 2M10.5 9l2 2M13.5 6l2 2"/></svg>', byt: '<svg viewBox="0 0 24 24"><path d="M4 9h14l-4-4M20 15H6l4 4"/></svg>', vand: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M8 5h6a3 3 0 0 1 3 3"/></svg>',
  };
  const mini = (id) => { const c = layOf(id)[2][Math.min(1, layOf(id)[2].length - 1)], g = 7, W = widthOf(c, g), Hs = c.map((x) => heightOf(x, g)), H = Math.max(...Hs), k = Math.max(W, H * 1.3); let x = (k - W) / 2, s = ""; c.forEach((col, n) => { const cw = Math.max(...col.map((t) => dim(t)[0])), side = n - (c.length - 1) / 2; let y = (k / 1.3 - Hs[n]) / 2; col.forEach((t) => { const [w, h] = dim(t); s += `<rect x="${side < -0.1 ? x + cw - w : side > 0.1 ? x : x + (cw - w) / 2}" y="${y}" width="${w}" height="${h}" rx="2"/>`; y += h + g; }); x += cw + g; }); return `<svg viewBox="0 0 ${k} ${k / 1.3}" aria-hidden="true">${s}</svg>`; };

  V.gallery = () => ({
    title: "Tavelväggen · RumIQ",
    description: "Planera tavelväggen. Se dina egna bilder i ram över soffan i rätt storlek, välj upphängning och få exakta mått för spikarna. Gratis och utan konto.",
    html: `<section class="wrap ma tv"><header class="sk-head ma-head">${RQ.crumbs([["Hem", "hem"], ["Studio", "studio"], ["Tavelväggen"]])}<h1 class="h1">Tavelväggen</h1><p class="lead">Se dina bilder i ram på väggen och få mått för varje spik.</p></header>
      <div class="ma-lay"><div class="ma-l">
        <div class="tv-stage" id="tvStage" role="group" aria-label="Väggen med tavlorna"><div class="tv-scene" id="tvScene"><img id="tvBg" alt=""><i class="tv-edge" id="tvEdge" aria-hidden="true" hidden></i><i class="tv-mid" id="tvMid" aria-hidden="true"></i><div class="tv-line" id="tvLine" hidden><button type="button" class="tv-h" data-tv-h="0" aria-label="Streckets vänstra ände. Flytta med piltangenterna."></button><button type="button" class="tv-h" data-tv-h="1" aria-label="Streckets högra ände. Flytta med piltangenterna."></button></div></div></div>
        <div class="tv-edit" id="tvFit" hidden><p><b>Dra strecket till möbelns ovankant,</b> från kant till kant. Skriv sedan hur bred den är.</p><button type="button" class="btn sm" id="tvFitOk">Klar</button></div>
        <div class="tv-edit" id="tvEdit" role="group" aria-labelledby="tvEditN" hidden></div>
        <p class="ma-err" id="tvErr" role="alert" hidden></p>
        <div class="ma-rooms" id="tvRooms" role="group" aria-label="Var ska tavlorna hänga?"><label class="ma-own">${I.foto}<span>Ditt foto</span><input type="file" class="sr" accept="image/*,.heic,.heif" id="tvFoto"></label><button type="button" data-tv-place="foto" aria-pressed="false" hidden><img alt=""><span>Din vägg</span></button>${["soffa", "vagg"].map((k) => `<button type="button" data-tv-place="${k}" aria-pressed="false"><img src="assets/img/rum/${PLACE[k].im}-600.webp" alt="" width="600" height="335" loading="lazy"><span>${PLACE[k].name}</span></button>`).join("")}</div>
      </div>
      <div class="ma-r tv-r">
        <div class="mt-row"><label for="tvW" id="tvAsk"></label><span class="mt-num"><input type="number" inputmode="numeric" id="tvW"><i aria-hidden="true">cm</i></span><input type="range" id="tvWr" step="5"></div>
        <div><p class="mt-lab" id="tvLayL">Upphängning</p><div class="tv-lays" role="group" aria-labelledby="tvLayL">${LAY.map(([id, n]) => `<button type="button" data-tv-lay="${id}" aria-pressed="false" aria-label="${n}" title="${n}">${mini(id)}</button>`).join("")}</div></div>
        <div><p class="mt-lab" id="tvRamL">Ram</p><div class="tv-rams" role="group" aria-labelledby="tvRamL">${FRAME.map(([id, n, c]) => `<button type="button" class="chip" data-tv-ram="${id}" aria-pressed="false"><i style="background:${c}"></i>${n}</button>`).join("")}<button type="button" class="chip" id="tvMat" aria-pressed="false">Vit kant runt bilden</button></div></div>
        <label class="btn tv-add">${I.foto}<span>Lägg in egna bilder</span><input type="file" class="sr" accept="image/*,.heic,.heif" multiple id="tvPics"></label>
        <button type="button" class="btn ghost" id="tvHangB" aria-expanded="false" aria-controls="tvHang">${I.matt}<span>Visa mått för spikarna</span></button>
        <div class="tv-hang" id="tvHang" hidden></div>
        <div class="ma-two"><button type="button" class="btn ghost sm" id="tvSave">${I.ner}<span>Ladda ner</span></button><button type="button" class="btn ghost sm" id="tvShare"><span>Dela</span></button></div>
        <p class="small ma-fine">Tryck på en ram för att byta bild, storlek eller plats. Motiven som hänger där från början är exempel. Dina bilder stannar i din webbläsare.</p></div></div></section>
      <section class="sec tight"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">Affischer till väggen</h2><p>Ur sortimentet. Sätt upp dem här ovanför och se hur de blir.</p></div></div><div id="tvGoods"></div><p class="tv-buyr"><button type="button" class="btn" id="tvBuy" hidden></button></p><p class="small tv-buyn" id="tvBuyN" hidden></p></div></section>`,
    mount(root) {
      const q = (x) => $(x, root), stage = q("#tvStage"), scene = q("#tvScene"), bg = q("#tvBg"), edit = q("#tvEdit"), line = q("#tvLine"); let live = true, sel = -1, swap = false, fitting = false, hang = false, turn = 0, paintBuy = null; st = recall();
      const err = (t) => { const e = q("#tvErr"); e.textContent = t || ""; e.hidden = !t; };
      const nameAt = (i) => { const p = picAt(i); return !p ? "exempelmotiv" : p.t === "p" ? RQ.byHandle(p.h).name : "egen bild"; };
      const srcAt = (i) => { const p = picAt(i); return !p ? MOTIF[i % MOTIF.length] : p.t === "p" ? RQ.cut(RQ.byHandle(p.h), p.v) : p.src; };
      const part = () => { if (st.place === "foto") return [0, 0, 100, 100]; const P = PLACE[st.place]; return stage.parentNode.clientWidth < 620 ? P.tall : P.wide; };

      /* ---- the wall and the frames */
      const wall = () => {
        const P = PLACE[st.place], r = part(), w = r[2] - r[0], h = r[3] - r[1], ar = (w * ratio()) / h, src = st.place === "foto" ? st.foto.src : `assets/img/rum/${P.im}-1600.webp`;
        stage.style.aspectRatio = String(ar.toFixed(4)); stage.style.setProperty("--ar", ar.toFixed(4));
        scene.style.width = 100 / w * 100 + "%"; scene.style.height = 100 / h * 100 + "%"; scene.style.left = -r[0] / w * 100 + "%"; scene.style.top = -r[1] / h * 100 + "%";
        if (bg.getAttribute("src") !== src) { if (st.place === "foto") { bg.removeAttribute("srcset"); bg.removeAttribute("sizes"); } else { bg.sizes = "(max-width:760px) 190vw, 90vw"; bg.srcset = [900, 1600, 2400].map((x) => `assets/img/rum/${P.im}-${x}.webp ${x}w`).join(", "); } bg.src = src; }
        bg.alt = st.place === "foto" ? "Ditt foto" : st.place === "vagg" ? "En tom vägg bredvid ett skrivbord" : "En soffa med en tom vägg ovanför";
      };
      const hangUp = () => {
        const pl = plan(), n = pl.f.length, col = FRAME.find((f) => f[0] === st.ram)[2]; scene.style.setProperty("--cm", (scene.clientWidth * perCm() / 100).toFixed(3) + "px"); scene.style.setProperty("--ram", col); scene.dataset.ram = st.ram; if (sel >= n) sel = -1;
        pl.f.forEach((f) => { let b = scene.querySelector(`[data-tv-f="${f.i}"]`); const s = spot(f), src = srcAt(f.i), p = picAt(f.i);
          if (!b) { b = document.createElement("button"); b.type = "button"; b.className = "tv-f new"; b.dataset.tvF = f.i; b.innerHTML = '<span class="tv-m"><img alt="" draggable="false"></span><i class="tv-n" aria-hidden="true"></i>'; scene.insertBefore(b, line); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.remove("new"))); }
          b.style.left = s.x + "%"; b.style.top = s.y + "%"; b.style.width = s.w + "%"; b.style.height = s.h + "%"; b.style.setProperty("--m", (Math.min(f.w, f.h) * 0.11).toFixed(2)); b.classList.toggle("ours", !!p && p.t === "p" && !bareP(p)); b.classList.toggle("bare", !st.mat || bareP(p)); b.classList.toggle("on", f.i === sel);
          const im = $("img", b); if (im.getAttribute("src") !== src) im.src = src; $(".tv-n", b).textContent = f.i + 1; $(".tv-n", b).style.top = st.hak / f.h * 100 + "%"; b.setAttribute("aria-label", `Ram ${f.i + 1}, ${cmText(f.t)}, ${nameAt(f.i)}`); b.setAttribute("aria-pressed", f.i === sel); });
        $$("[data-tv-f]", scene).forEach((b) => { if (+b.dataset.tvF >= n) b.remove(); });
        const r = ref(), k = perCm() * ratio(); q("#tvMid").style.left = (r.x0 + r.x1) / 2 + "%"; q("#tvMid").style.top = r.y - pl.top * k - 2 + "%"; q("#tvMid").style.height = pl.top * k + 2 + "%"; const wide = st.w[st.place] * perCm(), from = (r.x0 + r.x1 - wide) / 2, edge = q("#tvEdge"); line.style.left = from + "%"; line.style.width = wide + "%"; line.style.top = r.y + "%"; edge.hidden = !(PLACE[st.place].least > st.w[st.place]); edge.style.left = from + "%"; edge.style.width = wide + "%"; edge.style.height = r.y + "%";
        const tall = PLACE[st.place].floor ? pl.top > roof() + 4 : spot({ x: 0, top: pl.top, w: 1, h: 1 }).y < 1, broad = pl.W > st.w[st.place];
        err(tall ? "Det blir trångt upp mot taket. Välj mindre ramar eller en annan upphängning." : broad ? `Tavlorna blir ${pl.W} cm breda, bredare än ${PLACE[st.place].mid}. Prova en annan upphängning.` : ""); nails(pl); return pl;
      };
      /* ---- the measures: from the middle, and up from the line, which is how it is measured with a tape */
      const nailOf = (f) => ({ side: f.x + f.w / 2, up: f.top - st.hak }), num = (v) => String(Math.round(v * 2) / 2).replace(".", ","), sideText = (v) => (Math.abs(v) < 0.25 ? "I mitten" : `${num(Math.abs(v))} cm ${v < 0 ? "vänster" : "höger"}`);
      const nails = (pl) => { stage.classList.toggle("hanging", hang); const P = PLACE[st.place], el = q("#tvHang"); el.hidden = !hang; q("#tvHangB").setAttribute("aria-expanded", hang); $("span", q("#tvHangB")).textContent = hang ? "Dölj måtten" : "Visa mått för spikarna"; if (!hang) return;
        const html = `<ol class="tv-steps"><li>Märk ut mitten av ${P.mid} på väggen med en bit tejp.</li><li>Mät åt sidan från tejpen och uppåt från ${P.over}.</li></ol><table><thead><tr><th scope="col">Ram</th><th scope="col">Åt sidan</th><th scope="col">Uppåt</th></tr></thead><tbody>${pl.f.map((f) => { const n = nailOf(f); return `<tr><th scope="row"><b>${f.i + 1}</b> <span>${dim(f.t).join(" × ")}</span></th><td>${sideText(n.side)}</td><td>${num(n.up)} cm</td></tr>`; }).join("")}</tbody></table>`;
        let b = $("#tvHangT", el); if (!b) { el.innerHTML = `<div id="tvHangT"></div><div class="mt-row"><label for="tvHak">Från ramens överkant till upphängningen</label><span class="mt-num"><input type="number" inputmode="numeric" id="tvHak" min="0" max="30" value="${st.hak}"><i aria-hidden="true">cm</i></span></div><p class="small">Mät på baksidan av din ram. Osäker? Klipp ut papper i samma storlek och tejpa upp dem först.</p><button type="button" class="btn ghost sm" id="tvPlan">${I.ner}<span>Ladda ner måtten</span></button>`; b = $("#tvHangT", el); } if (b.innerHTML !== html) b.innerHTML = html; };

      /* ---- one frame: its picture, its size and its place */
      const editor = () => {
        const f = sel >= 0 && plan().f[sel]; edit.hidden = !f || fitting; stage.classList.toggle("swapping", swap); if (!f) return; const p = picAt(sel), key = f.t[0], fixed = p && p.t === "p", ours = prints().slice(0, 6), many = fixed ? S.sizesOf(RQ.byHandle(p.h)).filter((x) => x.v != null) : [], one = plan().f.length === 1;
        edit.innerHTML = swap ? `<p id="tvEditN"><b>Tryck på ramen den ska byta plats med.</b></p><button type="button" class="btn sm ghost" data-tv-do="noswap">Avbryt</button>` : `<div class="tv-eh"><p id="tvEditN"><b>Ram ${sel + 1}</b> <span>${cmText(f.t)}</span></p><button type="button" class="btn sm" data-tv-do="klar">Klar</button></div>
          <div class="tv-er"><label class="chip">${I.foto}<span>Egen bild</span><input type="file" class="sr" accept="image/*,.heic,.heif" id="tvOne"></label>${ours.map((x) => `<button type="button" class="chip tv-pr" data-tv-print="${x.handle}" aria-pressed="${!!(p && p.h === x.handle)}"><img src="${RQ.cut(x)}" alt=""><span>${esc(x.name.replace(/^Affisch\s+/i, "").replace(/\s+med ekram.*$|,.*$/i, ""))}</span></button>`).join("")}</div>
          <div class="tv-er" role="group" aria-label="Storlek">${many.length > 1 ? many.map((x) => `<button type="button" class="chip${x.out ? " slut" : ""}" data-tv-psize="${x.v}" aria-pressed="${x.v === p.v}">${x.z.w} × ${x.z.h || x.z.d}${x.out ? " <small>slut</small>" : ""}</button>`).join("") : fixed ? '<p class="small">Affischen har sin egen storlek.</p>' : Object.keys(SIZE).map((k) => `<button type="button" class="chip" data-tv-size="${k}" aria-pressed="${k === key}">${SIZE[k].join(" × ")}</button>`).join("")}</div>
          <div class="tv-er">${fixed ? "" : `<button type="button" class="chip" data-tv-do="vand">${I.vand}<span>${f.w > f.h ? "Ställ upp" : "Lägg ner"}</span></button>`}${one ? "" : `<button type="button" class="chip" data-tv-do="byt">${I.byt}<span>Byt plats</span></button>`}${p ? '<button type="button" class="chip" data-tv-do="ta">Ta bort bilden</button>' : ""}</div>`;
      };
      const pick = (i) => { sel = i; swap = false; hangUp(); editor(); if (i >= 0) { const r = edit.getBoundingClientRect(), low = innerHeight - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0); if (r.bottom > low) scrollBy({ top: Math.min(r.bottom - low + 12, stage.getBoundingClientRect().top - 70), behavior: calm() ? "auto" : "smooth" }); } };
      const setPic = (i, p) => { const old = st.at[i]; if (old != null && p !== st.pool[old]) st.pool[old] = null; if (p) { st.pool.push(p); st.at[i] = st.pool.length - 1; if (p.t === "p") delete st.ov[i]; } else st.at[i] = null; tidy(); keep(true); };
      const tidy = () => { const map = {}, pool = []; st.pool.forEach((p, k) => { if (p) { map[k] = pool.length; pool.push(p); } }); st.at = Array.from(st.at, (k) => (k != null && map[k] != null ? map[k] : null)); st.pool = pool; };
      const change = (i, j) => { const slots = plan().f, a = slots[i].t, b = slots[j].t, x = st.at[i]; st.at[i] = st.at[j] == null ? null : st.at[j]; st.at[j] = x == null ? null : x; const own = (n) => { const p = picAt(n); return p && p.t === "p"; }; if (own(i) || own(j)) { st.ov[i] = b; st.ov[j] = a; if (own(i)) delete st.ov[i]; if (own(j)) delete st.ov[j]; } keep(true); };
      const all = () => { wall(); hangUp(); editor(); marks(); buy(); };
      const marks = () => { const P = PLACE[st.place], w = q("#tvW"), r = q("#tvWr"); q("#tvAsk").textContent = P.ask; [w, r].forEach((x) => { x.min = P.a; x.max = P.b; x.value = st.w[st.place]; }); r.setAttribute("aria-label", P.ask); r.setAttribute("aria-valuetext", st.w[st.place] + " cm");
        $$("[data-tv-lay]", root).forEach((b) => b.setAttribute("aria-pressed", b.dataset.tvLay === st.lay)); $$("[data-tv-ram]", root).forEach((b) => b.setAttribute("aria-pressed", b.dataset.tvRam === st.ram)); q("#tvMat").setAttribute("aria-pressed", st.mat);
        const own = q('[data-tv-place="foto"]'); own.hidden = !st.foto; if (st.foto) $("img", own).src = st.foto.src; $$("[data-tv-place]", root).forEach((b) => b.setAttribute("aria-pressed", b.dataset.tvPlace === st.place)); };

      /* ---- our prints: put them up, and into the cart */
      const up = () => { const n = plan().f.length, l = []; for (let i = 0; i < n; i++) { const p = picAt(i); if (p && p.t === "p" && !l.includes(idOf(p))) l.push(idOf(p)); } return l; }, upOk = () => up().filter((id) => !S.isGone(id));
      const buy = () => { const ids = up(), hs = ids.map((x) => x.split("::")[0]), ok = upOk(), b = q("#tvBuy"), note = q("#tvBuyN"), gone = ids.filter((x) => S.isGone(x)), loose = ok.some((x) => noFrame(RQ.byHandle(x.split("::")[0]))); b.hidden = !ok.length; if (ok.length && !paintBuy) paintBuy = RQ.addAllBtn(b, upOk, () => `${upOk().length === 1 ? "Köp affischen på väggen" : `Köp de ${upOk().length} affischerna på väggen`} · ${S.kr(S.sumOf(upOk()))}`); else if (ok.length) paintBuy();
        note.innerHTML = [gone.length ? RQ.goneSaid(gone) : "", loose ? `<span>Ramen du valt ingår inte i priset.</span>` : ""].filter(Boolean).join(" "); note.hidden = !note.innerHTML;
        $$("#tvGoods .card", root).forEach((c, k) => { const p = goods[k], x = $(".tv-put", c); if (!p || !x) return; const on = hs.includes(p.handle); x.textContent = on ? "Hänger på väggen" : "Sätt upp på väggen"; x.disabled = on; }); };
      const goods = prints(); q("#tvGoods").innerHTML = goods.length ? RQ.grid(goods.slice(0, 8)) : '<p class="mt-none">Vi har inga affischer just nu. <a class="link arrow" href="#onska">Önska en</a></p>';
      $$("#tvGoods .card", root).forEach((c, k) => { if (!goods[k]) return; const b = document.createElement("button"); b.type = "button"; b.className = "btn ghost sm tv-put"; b.dataset.tvPut = goods[k].handle; c.appendChild(b); }); if (RQ.markImages) RQ.markImages(root);
      const best = (h, v) => { const d = dim(tokOf({ h, v })), l = plan().f.slice(), ours = (f) => { const p = picAt(f.i); return p ? (p.t === "p" ? 2 : 1) : 0; }; return l.sort((a, b) => ours(a) - ours(b) || Math.abs(a.w - d[0]) + Math.abs(a.h - d[1]) - Math.abs(b.w - d[0]) - Math.abs(b.h - d[1]))[0].i; };

      /* ---- pictures in */
      const shrink = (cv, long, qual) => { const k = Math.min(1, long / Math.max(cv.width, cv.height)), c = document.createElement("canvas"); c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k); c.getContext("2d").drawImage(cv, 0, 0, c.width, c.height); return { src: c.toDataURL("image/jpeg", qual), w: c.width, h: c.height }; };
      const readOne = async (f) => { const ph = await RQ.room.readPhoto(f), o = shrink(ph.cv, 760, 0.84); return { t: "egen", src: o.src, r: +(o.w / o.h).toFixed(3) }; };
      const BAD = "Bilden gick inte att läsa. Prova en JPG eller PNG.";
      const busy = (on) => stage.classList.toggle("busy", on);
      q("#tvPics").addEventListener("change", async (e) => { const fs = Array.from(e.target.files || []).slice(0, 12); e.target.value = ""; if (!fs.length) return; busy(true); let bad = 0, n = 0; const got = [];
        for (const f of fs) { try { got.push(await readOne(f)); } catch (x) { bad++; } if (!live) return; }
        busy(false); const slots = plan().f, free = slots.filter((f) => !picAt(f.i)).map((f) => f.i).concat(slots.filter((f) => (picAt(f.i) || {}).t === "egen").map((f) => f.i)); let left = free.slice();
        got.forEach((p) => { if (!left.length) return; const lies = p.r > 1, i = left.find((x) => (slots[x].w > slots[x].h) === lies && !picAt(x)); const to = i != null ? i : left[0]; left = left.filter((x) => x !== to); setPic(to, p); n++; });
        sel = -1; all(); if (bad) RQ.toast(bad === fs.length ? BAD : "Någon av bilderna gick inte att läsa."); else if (got.length > n) RQ.toast(`${n} av ${got.length} bilder fick plats. Välj en upphängning med fler ramar.`); });
      const oneIn = async (f) => { if (!f || sel < 0) return; const i = sel; busy(true); try { const p = await readOne(f); if (!live) return; setPic(i, p); const t = plan().f[i]; if (t && (t.w > t.h) !== (p.r > 1) && Math.abs(p.r - 1) > 0.15) turnIt(i); all(); } catch (x) { RQ.toast(BAD); } busy(false); };
      const turnIt = (i) => { const t = plan().f[i].t; st.ov[i] = /x/.test(t) ? t.split("x").reverse().join("x") : t[1] === "l" ? t[0] : t[0] + "l"; };
      q("#tvFoto").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; busy(true); err(""); const t = ++turn; try { const ph = await RQ.room.readPhoto(f), o = shrink(ph.cv, 1500, 0.82); if (!live || t !== turn) return; const P = PLACE.foto; st.foto = { ...o, ref: { x0: P.x0, x1: P.x1, y: P.y } }; st.place = "foto"; fitting = true; sel = -1; keep(true); all(); fit(true); } catch (x) { err(BAD); } busy(false); });

      /* ---- the line in your own photo */
      const fit = (on) => { fitting = on && st.place === "foto"; line.hidden = !fitting; q("#tvFit").hidden = !fitting; stage.classList.toggle("fitting", fitting); editor(); };
      let drag = null; const slide = (n, x, y) => { const r = st.foto.ref; if (n === 0) r.x0 = clamp(x, 0, r.x1 - 8); else r.x1 = clamp(x, r.x0 + 8, 100); r.y = clamp(y, 12, 98); hangUp(); };
      line.addEventListener("pointerdown", (e) => { const h = e.target.closest("[data-tv-h]"); if (!h) return; e.preventDefault(); drag = +h.dataset.tvH; try { h.setPointerCapture(e.pointerId); } catch (x) {} });
      line.addEventListener("pointermove", (e) => { if (drag == null) return; const r = scene.getBoundingClientRect(); slide(drag, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); });
      ["pointerup", "pointercancel"].forEach((n) => line.addEventListener(n, () => { if (drag != null) { drag = null; keep(true); } }));
      line.addEventListener("keydown", (e) => { const h = e.target.closest("[data-tv-h]"), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!h || !d) return; e.preventDefault(); const n = +h.dataset.tvH, r = st.foto.ref; slide(n, (n ? r.x1 : r.x0) + d[0], r.y + d[1]); keep(true); });
      q("#tvFitOk").addEventListener("click", () => { fit(false); q("#tvW").focus({ preventScroll: true }); });

      /* ---- a mouse can also drag one frame onto another */
      let grab = null; scene.addEventListener("pointerdown", (e) => { const b = e.target.closest("[data-tv-f]"); if (!b || e.pointerType !== "mouse" || e.button || fitting) return; grab = { b, x: e.clientX, y: e.clientY, on: false }; });
      const move = (e) => { if (!grab) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y; if (!grab.on && Math.hypot(dx, dy) < 7) return; grab.on = true; grab.b.classList.add("drag"); grab.b.style.transform = `translate(${dx}px,${dy}px)`; const o = over(e); $$("[data-tv-f]", scene).forEach((x) => x.classList.toggle("drop", x === o)); };
      const over = (e) => document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest && x.closest("[data-tv-f]")).find((x) => x && x !== grab.b && scene.contains(x)) || null;
      let dropped = 0; const drop = (e) => { if (!grab) return; const g = grab, o = g.on ? over(e) : null; grab = null; g.b.classList.remove("drag"); g.b.style.transform = ""; $$(".drop", scene).forEach((x) => x.classList.remove("drop")); if (!g.on) return; dropped = Date.now(); if (o) { change(+g.b.dataset.tvF, +o.dataset.tvF); sel = -1; all(); } };
      addEventListener("pointermove", move); addEventListener("pointerup", drop);

      /* ---- the finished picture, and the sheet with the measures */
      const tone = { ek: ["#D0A878", "#B58A58"], svart: ["#34322F", "#22211F"], vit: ["#FAF8F3", "#E6E1D7"], massing: ["#CBA968", "#A5823F"] };
      const cover = (cx, im, x, y, w, h) => { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k; cx.drawImage(im, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h); };
      const picture = async (W) => {
        const r = part(), k = W / (r[2] - r[0]), H = Math.round((r[3] - r[1]) * k / ratio()), cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d"), back = await loadIm(st.place === "foto" ? st.foto.src : `assets/img/rum/${PLACE[st.place].im}-2400.webp`), pw = 100 * k, ph = pw / ratio(); cx.imageSmoothingQuality = "high"; cx.drawImage(back, -r[0] * k, -r[1] * k / ratio(), pw, ph);
        const cm = perCm() * k; for (const f of plan().f) { const s = spot(f), x = (s.x - r[0]) * k, y = (s.y - r[1]) * k / ratio(), w = f.w * cm, h = f.h * cm, p = picAt(f.i), im = await loadIm(srcAt(f.i));
          cx.save(); cx.shadowColor = SHADE; cx.shadowBlur = 3.4 * cm; cx.shadowOffsetX = -1 * cm; cx.shadowOffsetY = 1.6 * cm; const g = cx.createLinearGradient(x, y, x + w, y + h), c = tone[st.ram]; g.addColorStop(0, c[0]); g.addColorStop(1, c[1]); cx.fillStyle = g; cx.fillRect(x, y, w, h); cx.restore();
          if (p && p.t === "p" && !bareP(p)) { cx.drawImage(im, x, y, w, h); continue; } const e = 1.5 * cm, m = st.mat && !bareP(p) ? Math.min(f.w, f.h) * 0.11 * cm : 0; cx.fillStyle = "#FAF7F0"; cx.fillRect(x + e, y + e, w - e * 2, h - e * 2); cover(cx, im, x + e + m, y + e + m, w - (e + m) * 2, h - (e + m) * 2); }
        return cv; };
      const sheet = async () => {
        const pl = plan(), P = PLACE[st.place], W = 1240, pad = 90, pic = await picture(W - pad * 2), rows = pl.f.length, k = Math.min((W - pad * 2) / Math.max(pl.W, st.w[st.place] * 0.7), 560 / pl.top), dh = pl.top * k, H = Math.round(pad + 120 + pic.height + 70 + dh + 150 + rows * 54 + 150), cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d"), F = (s, b) => { cx.font = `${b ? 600 : 400} ${s}px "Familjen Grotesk", system-ui, sans-serif`; }, mid = W / 2; let y = pad;
        cx.fillStyle = "#F7F7F4"; cx.fillRect(0, 0, W, H); cx.fillStyle = "#22252A"; F(50, 1); cx.fillText(T("Så hänger du upp tavlorna"), pad, y + 40); F(24); cx.fillStyle = "#5E615F"; cx.fillText(`${T(P.ask === PLACE.foto.ask ? "Möbelns bredd" : P.ask)} ${st.w[st.place]} cm · RumIQ`, pad, y + 82); y += 120; cx.drawImage(pic, pad, y); y += pic.height + 70;
        const base = y + dh; cx.strokeStyle = "#8E857A"; cx.lineWidth = 2; cx.setLineDash([9, 9]); cx.beginPath(); cx.moveTo(mid, y - 24); cx.lineTo(mid, base); cx.stroke(); cx.setLineDash([]); cx.strokeStyle = "#A27B4E"; cx.lineWidth = 5; cx.beginPath(); cx.moveTo(mid - st.w[st.place] * k / 2 < pad ? pad : mid - st.w[st.place] * k / 2, base); cx.lineTo(Math.min(W - pad, mid + st.w[st.place] * k / 2), base); cx.stroke();
        cx.textAlign = "center"; pl.f.forEach((f) => { const n = nailOf(f), x = mid + f.x * k, t = base - f.top * k; cx.fillStyle = "#FFFFFF"; cx.strokeStyle = "#22252A"; cx.lineWidth = 2; cx.fillRect(x, t, f.w * k, f.h * k); cx.strokeRect(x, t, f.w * k, f.h * k); cx.fillStyle = "#2C4A3E"; cx.beginPath(); cx.arc(mid + n.side * k, base - n.up * k, 7, 0, 7); cx.fill(); cx.fillStyle = "#22252A"; F(Math.min(40, f.h * k * 0.34), 1); cx.fillText(String(f.i + 1), x + f.w * k / 2, t + f.h * k * 0.66); }); cx.textAlign = "left";
        F(22); cx.fillStyle = "#5E615F"; cx.fillText(T(P.floor ? "Golvet" : "Möbelns ovankant"), Math.max(pad, mid - st.w[st.place] * k / 2), base + 34); y = base + 100; const X = [pad, pad + 330, pad + 700]; cx.fillStyle = "#5E615F"; F(23, 1); ["Ram", "Åt sidan från mitten", P.floor ? "Upp från golvet" : "Upp från ovankanten"].forEach((t, i) => cx.fillText(T(t), X[i], y)); y += 18;
        pl.f.forEach((f) => { const n = nailOf(f); cx.strokeStyle = "#D9D7D0"; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(pad, y); cx.lineTo(W - pad, y); cx.stroke(); cx.fillStyle = "#22252A"; F(27, 1); cx.fillText(String(f.i + 1), X[0], y + 36); F(27); cx.fillText(cmText(f.t), X[0] + 46, y + 36); cx.fillText(Math.abs(n.side) < 0.25 ? T("I mitten") : `${num(Math.abs(n.side))} cm ${T(n.side < 0 ? "vänster" : "höger")}`, X[1], y + 36); cx.fillText(`${num(n.up)} cm`, X[2], y + 36); y += 54; });
        F(22); cx.fillStyle = "#5E615F"; cx.fillText(T("Punkten är spikens plats, {n} cm under ramens överkant.").replace("{n}", st.hak), pad, y + 50); return cv; };
      const blob = (cv) => new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error("blob"))), "image/jpeg", 0.92));
      const save = async (make, name, btn) => { btn.disabled = true; try { RQ.ai.kit.saveFile(await blob(await make()), name); RQ.toast("Bilden är nedladdad."); } catch (e) { RQ.toast("Bilden gick inte att ladda ner. Försök igen."); } finally { btn.disabled = false; } };
      const share = async (b) => { b.disabled = true; try { const f = new File([await blob(await picture(1600))], "rumiq-tavelvagg.jpg", { type: "image/jpeg" }); if (navigator.canShare && navigator.share && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: T("Tavelväggen"), text: T("Så här tänker jag hänga tavlorna.") }); } catch (x) { if (x && x.name !== "AbortError") throw x; } } else { RQ.ai.kit.saveFile(f, "rumiq-tavelvagg.jpg"); RQ.toast("Bilden är nedladdad. Skicka den till vem du vill."); } } catch (x) { RQ.toast("Bilden gick inte att dela just nu. Ladda ner den i stället."); } finally { b.disabled = false; } };

      /* ---- choices */
      root.addEventListener("click", (e) => { const t = (x) => e.target.closest(x); let b;
        if ((b = t("[data-tv-f]"))) { if (fitting || Date.now() - dropped < 300) return; const i = +b.dataset.tvF; if (swap && sel >= 0) { if (i !== sel) { change(sel, i); sel = i; } swap = false; all(); return; } return pick(i === sel ? -1 : i); }
        if ((b = t("[data-tv-lay]"))) { st.lay = b.dataset.tvLay; sel = -1; swap = false; deal(); keep(); return all(); }
        if ((b = t("[data-tv-ram]"))) { st.ram = b.dataset.tvRam; keep(); hangUp(); return marks(); }
        if (t("#tvMat")) { st.mat = !st.mat; keep(); hangUp(); return marks(); }
        if ((b = t("[data-tv-place]"))) { const same = b.dataset.tvPlace === st.place; st.place = b.dataset.tvPlace; sel = -1; if (!same) { deal(); keep(); } all(); return fit(same && st.place === "foto" && !fitting); }
        if ((b = t("[data-tv-size]"))) { const f = plan().f[sel]; st.ov[sel] = b.dataset.tvSize + (f.w > f.h ? "l" : ""); keep(); hangUp(); editor(); const n = $(`[data-tv-size="${b.dataset.tvSize}"]`, edit); if (n) n.focus({ preventScroll: true }); return; }
        if ((b = t("[data-tv-print]"))) { const f = plan().f[sel], h = b.dataset.tvPrint; setPic(sel, { t: "p", h, v: nearV(RQ.byHandle(h), [[f.w, f.h]]) }); return all(); }
        if ((b = t("[data-tv-psize]"))) { const v = +b.dataset.tvPsize; setPic(sel, { t: "p", h: picAt(sel).h, v }); all(); const n = $(`[data-tv-psize="${v}"]`, edit); if (n) n.focus({ preventScroll: true }); return; }
        if ((b = t("[data-tv-put]"))) { const h = b.dataset.tvPut, v = nearV(RQ.byHandle(h), plan().f.map((f) => [f.w, f.h])); setPic(best(h, v), { t: "p", h, v }); sel = -1; all(); const r = stage.getBoundingClientRect(); if (r.top < 60) scrollTo({ top: scrollY + r.top - 90, behavior: calm() ? "auto" : "smooth" }); return; }
        if ((b = t("[data-tv-do]"))) { const d = b.dataset.tvDo; if (d === "klar") { const i = sel; pick(-1); const f = $(`[data-tv-f="${i}"]`, scene); if (f) f.focus({ preventScroll: true }); return; } if (d === "byt") swap = true; if (d === "noswap") swap = false; if (d === "vand") { turnIt(sel); keep(); } if (d === "ta") setPic(sel, null); hangUp(); editor(); return buy(); }
        if (t("#tvHangB")) { hang = !hang; hangUp(); if (hang && !calm()) q("#tvHang").scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
        if ((b = t("#tvPlan"))) return save(sheet, "rumiq-tavelvagg-matt.jpg", b); if ((b = t("#tvSave"))) return save(() => picture(1800), "rumiq-tavelvagg.jpg", b); if ((b = t("#tvShare"))) return share(b);
        if ((b = t("#tvBuy"))) { if (!b.hasAttribute("data-open-cart")) RQ.addMany(upOk(), b, "Tavelväggen"); } });
      root.addEventListener("change", (e) => { if (e.target.id === "tvOne") { const f = e.target.files[0]; e.target.value = ""; oneIn(f); } if (e.target.id === "tvW" || e.target.id === "tvWr") { width(clamp(Math.round(+e.target.value) || st.w[st.place], PLACE[st.place].a, PLACE[st.place].b)); marks(); keep(); } if (e.target.id === "tvHak") { st.hak = clamp(Math.round(+e.target.value) || 0, 0, 30); e.target.value = st.hak; hangUp(); keep(); } });
      const width = (v) => { const was = plan().f.map((f) => f.t).join(); st.w[st.place] = v; const now = plan().f.map((f) => f.t).join(); hangUp(); if (was !== now) editor(); };
      root.addEventListener("input", (e) => { const P = PLACE[st.place]; if (e.target.id === "tvHak") { const v = Math.round(+e.target.value); if (v >= 0 && v <= 30 && e.target.value !== "") { st.hak = v; hangUp(); } return; } if (e.target.id !== "tvW" && e.target.id !== "tvWr") return; const v = Math.round(+e.target.value); if (!v || v < P.a || v > P.b) return; width(v); const o = q(e.target.id === "tvW" ? "#tvWr" : "#tvW"); o.value = v; q("#tvWr").setAttribute("aria-valuetext", v + " cm"); });
      root.addEventListener("keydown", (e) => { if (e.key === "Escape" && sel >= 0) { e.stopPropagation(); if (swap) { swap = false; editor(); } else pick(-1); } });
      let rt = 0; const onSize = () => { clearTimeout(rt); rt = setTimeout(() => { if (live) { wall(); hangUp(); } }, 120); }; addEventListener("resize", onSize);
      const take = RQ.ss.get("rumiq-tavla-ta", ""); if (take) { RQ.ss.set("rumiq-tavla-ta", ""); const h = take.split("::")[0], v = take.includes("::") ? +take.split("::")[1] : S.several(RQ.byHandle(h) || {}) ? S.firstOf(h) : null, o = { t: "p", h, v }; if (goods.some((p) => p.handle === h) && zOf(o) && !up().includes(idOf(o))) setPic(best(h, v), o); } /* from a print's own page: that print is on the wall */
      all();
      return () => { live = false; removeEventListener("resize", onSize); removeEventListener("pointermove", move); removeEventListener("pointerup", drop); };
    },
  });
  RQ.tavla = { dim, token, layouts: LAY.map((l) => l[0]) };
})();
