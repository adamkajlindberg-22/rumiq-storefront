/* RumIQ: Måtthjälpen (27 dec). The right size of a rug, curtains, a print or a tablecloth, drawn to scale from the customer's own measures.
   The advice is the same as the stylist gives (inredning.js: matta-vardagsrum, matta-matbord, matta-sovrum, gardin-bredd, gardin-langd,
   gardinstang, tavla-over-soffa, duk-lopare). The shop's own things are judged honestly: they fit, or it says why not. */
(() => {
  const RQ = window.RQ, V = RQ.views, S = RQ.shop, esc = RQ.esc, $ = RQ.$, $$ = RQ.$$;
  const KEY = "rumiq-matt", clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r5 = (v) => Math.round(v / 5) * 5;
  const size = (p) => (p.size && p.size.w > 0 ? p.size : null);
  const KINDS = RQ.sizeKinds;
  const RUGS = [[230, 160], [300, 200], [340, 240], [400, 300]], long = (z) => [Math.max(z.w, z.d || z.h || 0), Math.min(z.w, z.d || z.h || z.w)];
  const rugFor = (l, b) => RUGS.find((q) => q[0] >= l - 10 && q[1] >= b - 10) || null;

  /* ---- the drawings, in centimetres. fs: the height of a letter in the drawing, so that it is 13 px on the screen whatever the scale */
  const T = (x, y, t, fs, a = "middle", c = "") => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${a}"${c ? ` class="${c}"` : ""}>${t}</text>`;
  const R = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${r}" class="${c}"/>`;
  const dimH = (x0, x1, y, t, fs) => `<path class="d" d="M${x0} ${y}H${x1}M${x0} ${y - fs * 0.4}v${fs * 0.8}M${x1} ${y - fs * 0.4}v${fs * 0.8}"/>${T((x0 + x1) / 2, y - fs * 0.5, t, fs, "middle", "h")}`;
  const dimV = (y0, y1, x, t, fs, right) => `<path class="d" d="M${x} ${y0}V${y1}M${x - fs * 0.4} ${y0}h${fs * 0.8}M${x - fs * 0.4} ${y1}h${fs * 0.8}"/>${T(x + (right ? fs * 0.6 : -fs * 0.6), (y0 + y1) / 2 + fs * 0.35, t, fs, right ? "start" : "end", "h")}`;
  const svg = (x, y, w, h, inner, label) => `<svg viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="${esc(label)}">${inner}</svg>`;
  const rugArt = (x, y, w, h) => { let s = R(x, y, w, h, "m", 2) + R(x + 6, y + 6, w - 12, h - 12, "mi", 1), f = ""; for (let i = 3; i < h; i += 7) f += `M${x} ${y + i}h-5M${x + w} ${y + i}h5`; return s + `<path class="fr" d="${f}"/>`; };
  const sofaTop = (x, y, w) => { const n = w >= 200 ? 3 : 2, a = 18, c = (w - a * 2) / n; let s = R(x, y, w, 90, "f", 10) + R(x, y, w, 24, "f2", 8) + R(x, y, a, 90, "f2", 8) + R(x + w - a, y, a, 90, "f2", 8); for (let i = 0; i < n; i++) s += R(x + a + i * c + 1, y + 25, c - 2, 63, "f3", 7); return s; };
  const chair = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})">${R(-22, -20, 44, 42, "f", 8)}${R(-22, 14, 44, 9, "f2", 4)}</g>`;

  const K = {
    matta: { name: "Matta", ask: "Var ska mattan ligga?", sub: [["soffa", "Vid soffan"], ["bord", "Under matbordet"], ["sang", "Vid sängen"]],
      fields: { soffa: [["s", "Soffans bredd", 120, 340, 220]], bord: [["l", "Bordets längd", 80, 300, 180], ["b", "Bordets bredd", 60, 130, 90]], sang: [["w", "Sängens bredd", 80, 210, 160]] },
      calc(sub, v) { const need = sub === "soffa" ? [v.s + 40, 150] : sub === "bord" ? [v.l + 120, v.b + 120] : [v.w + 100, 150], z = rugFor(need[0], need[1]);
        const why = sub === "soffa" ? "Mattan går ungefär 20 cm utanför soffan på varje sida, och framfötterna står på den." : sub === "bord" ? "60 cm runt om, så att stolarna står kvar på mattan när någon drar ut dem." : "Lagd på tvären under sängens nedre del, så att du kliver ut på något mjukt på båda sidor.";
        return { need, z, big: z ? `${z[1]} × ${z[0]} cm` : `Minst ${r5(need[1])} × ${r5(need[0])} cm`, why }; },
      draw(sub, v, a, fs) { const [L, B] = a.z || a.need.map(r5), m = fs * 1.8, e = fs * 5.8;
        if (sub === "soffa") { const y = 58, w = Math.max(L, v.s); return svg(-w / 2 - m, -fs * 2.6, w + m + e, y + B + fs * 5.2, rugArt(-L / 2, y, L, B) + sofaTop(-v.s / 2, 0, v.s) + dimH(-v.s / 2, v.s / 2, -fs * 0.9, `${v.s} cm`, fs) + dimH(-L / 2, L / 2, y + B + fs * 2.2, `${L} cm`, fs) + dimV(y, y + B, L / 2 + fs * 1.3, `${B} cm`, fs, true), `En soffa på ${v.s} cm med en matta på ${B} × ${L} cm`); }
        if (sub === "bord") { const n = Math.max(1, Math.min(4, Math.floor(v.l / 62))), st = v.l / n; let c = ""; for (let i = 0; i < n; i++) { const x = -v.l / 2 + st * (i + 0.5); c += chair(x, -v.b / 2 - 12, 180) + chair(x, v.b / 2 + 12, 0); } if (v.l >= 160) c += chair(-v.l / 2 - 12, 0, 90) + chair(v.l / 2 + 12, 0, -90);
          return svg(-L / 2 - m, -B / 2 - fs * 1, L + m + e, B + fs * 4.2, rugArt(-L / 2, -B / 2, L, B) + c + R(-v.l / 2, -v.b / 2, v.l, v.b, "t", 5) + T(0, fs * 0.35, `${v.b} × ${v.l} cm`, fs, "middle", "in") + dimH(-L / 2, L / 2, B / 2 + fs * 2.2, `${L} cm`, fs) + dimV(-B / 2, B / 2, L / 2 + fs * 1.3, `${B} cm`, fs, true), `Ett bord på ${v.b} × ${v.l} cm med en matta på ${B} × ${L} cm`); }
        const y = 78, w = v.w, two = w >= 130, pw = two ? (w - 18) / 2 : w - 20; return svg(-L / 2 - m, -fs * 2.6, L + m + e, y + B + fs * 5.2, rugArt(-L / 2, y, L, B) + R(-w / 2 - 4, -8, w + 8, 10, "f2", 3) + R(-w / 2, 0, w, 200, "f", 8) + (two ? R(-w / 2 + 6, 10, pw, 42, "f3", 10) + R(3, 10, pw, 42, "f3", 10) : R(-pw / 2, 10, pw, 42, "f3", 10)) + R(-w / 2, 66, w, 134, "f3", 8) + dimH(-w / 2, w / 2, -fs * 1.1, `${w} cm`, fs) + dimH(-L / 2, L / 2, y + B + fs * 2.2, `${L} cm`, fs) + dimV(y, y + B, L / 2 + fs * 1.3, `${B} cm`, fs, true), `En säng på ${w} cm med en matta på ${B} × ${L} cm`); },
      fit(p, a) { const z = size(p); if (!z) return null; const [l, b] = long(z); return l >= a.need[0] - 10 && b >= a.need[1] - 10 ? (l > a.need[0] + 130 ? [1, "Stor här. Kontrollera att den får plats."] : [2, "Passar."]) : [0, `För liten här. Du behöver ungefär ${a.z ? `${a.z[1]} × ${a.z[0]}` : `${r5(a.need[1])} × ${r5(a.need[0])}`} cm.`]; } },
    gardiner: { name: "Gardiner", fields: { "": [["f", "Fönstrets bredd", 40, 400, 120], ["h", "Från stången till golvet", 150, 330, 240]] },
      calc(sub, v) { const rod = v.f + 40, packs = Math.max(1, Math.ceil((rod * 1.5) / 280 - 0.02)); return { rod, packs, big: `${packs * 2} längder, ${v.h - 1} cm långa`, why: `En stång på ${rod} cm, 20 cm utanför fönstret på varje sida. Med längder på 140 cm får gardinerna fina veck även när de är fördragna.` }; },
      draw(sub, v, a, fs) { const m = fs * 5, W = a.rod + 60, H = v.h, wh = Math.min(140, H - 95), wy = 14, n = 5, cw = clamp(a.rod * 0.17, 20, 60);
        const cur = (x) => { let s = R(x, 0, cw, H - 1, "g", 2), f = ""; for (let i = 1; i < n; i++) f += `M${x + (cw / n) * i} 4V${H - 4}`; return s + `<path class="gf" d="${f}"/>`; };
        return svg(-W / 2 - m, -fs * 2.8, W + m * 2, H + fs * 4.4, `<path class="fl" d="M${-W / 2 - m} ${H}H${W / 2 + m}"/>` + R(-v.f / 2, wy, v.f, wh, "w", 1) + `<path class="wf" d="M0 ${wy}v${wh}M${-v.f / 2} ${wy + wh * 0.4}h${v.f}"/>` + `<path class="rod" d="M${-a.rod / 2 - 4} -3H${a.rod / 2 + 4}"/>` + cur(-a.rod / 2) + cur(a.rod / 2 - cw) + dimH(-a.rod / 2, a.rod / 2, -fs * 1.1, `Stång ${a.rod} cm`, fs) + dimV(0, H, a.rod / 2 + fs * 1.5, `${v.h} cm`, fs, true) + dimH(-v.f / 2, v.f / 2, wy + wh + fs * 2, `${v.f} cm`, fs), `Ett fönster på ${v.f} cm med en gardinstång på ${a.rod} cm och golvlånga gardiner`); },
      fit(p, a, v) { const z = size(p), h = z && (z.h || z.d); if (!h) return null; const by = h - (v.h - 1), n = RQ.packOf(p), need = Math.max(1, Math.ceil((a.rod * 1.5) / (z.w * n) - 0.02)), many = n > 1 ? (need > 1 ? `Du behöver ${need} paket.` : "Ett paket räcker.") : `Du behöver ${Math.max(2, need)} längder.`; return by < 0 ? [0, `${-by} cm för korta för din höjd.`] : [2, `${many} ${by > 2 ? `Lägg upp dem ${by} cm.` : "Längden stämmer."}`]; } },
    tavla: { name: "Tavla", ask: "Vad ska den hänga över?", sub: [["soffa", "En soffa"], ["skank", "En skänk eller byrå"], ["sang", "En säng"]],
      fields: { soffa: [["s", "Soffans bredd", 120, 340, 220]], skank: [["s", "Möbelns bredd", 60, 260, 150]], sang: [["s", "Sängens bredd", 80, 210, 160]] },
      calc(sub, v) { const goal = v.s * 2 / 3, n = clamp(Math.round((goal + 6) / 56), 1, 4); return { goal, n, big: `Ungefär ${r5(goal)} cm bred`, why: `${n === 1 ? "En tavla på 50 × 70 cm räcker" : `${["", "", "Två", "Tre", "Fyra"][n]} tavlor på 50 × 70 cm bredvid varandra, med 6 cm mellan`}. Häng underkanten 20–25 cm ovanför möbeln.` }; },
      draw(sub, v, a, fs) { const m = fs * 4.8, w = v.s, top = sub === "soffa" ? 82 : sub === "sang" ? 100 : 78, H = 235, n = a.n, tw = n * 50 + (n - 1) * 6, py = H - top - 22 - 70, W = Math.max(w, tw); let pics = "", f = "";
        for (let i = 0; i < n; i++) { const x = -tw / 2 + i * 56; pics += R(x, py, 50, 70, "p", 1) + R(x + 6, py + 7, 38, 56, "pi", 0) + (i % 2 ? `<path class="pa" d="M${x + 13} ${py + 46}a12 12 0 0 1 24 0z"/>` : `<circle class="pa" cx="${x + 29}" cy="${py + 26}" r="6"/>`); }
        if (sub === "soffa") { const k = w >= 200 ? 3 : 2, c = (w - 36) / k; f = R(-w / 2, H - 82, w, 66, "f", 10); for (let i = 0; i < k; i++) f += R(-w / 2 + 18 + i * c + 1, H - 76, c - 2, 34, "f3", 7) + R(-w / 2 + 18 + i * c + 1, H - 42, c - 2, 18, "f3", 5); f += R(-w / 2, H - 58, 18, 44, "f2", 6) + R(w / 2 - 18, H - 58, 18, 44, "f2", 6) + R(-w / 2 + 8, H - 14, 5, 14, "t", 0) + R(w / 2 - 13, H - 14, 5, 14, "t", 0); }
        else if (sub === "sang") { const two = w >= 130, pw = two ? (w - 24) / 2 : w - 24; f = R(-w / 2, H - 100, w, 92, "f2", 5) + (two ? R(-w / 2 + 8, H - 80, pw, 34, "f3", 10) + R(4, H - 80, pw, 34, "f3", 10) : R(-pw / 2, H - 80, pw, 34, "f3", 10)) + R(-w / 2, H - 52, w, 40, "f", 6); }
        else { const k = Math.max(2, Math.round(w / 55)), c = w / k; f = R(-w / 2, H - 78, w, 66, "t", 3); for (let i = 1; i < k; i++) f += `<path class="gf" d="M${-w / 2 + i * c} ${H - 74}v58"/>`; f += R(-w / 2 + 6, H - 12, 5, 12, "t", 0) + R(w / 2 - 11, H - 12, 5, 12, "t", 0); }
        return svg(-W / 2 - m, py - fs * 2.6, W + m * 2, H - py + fs * 5.4, `<path class="fl" d="M${-W / 2 - m} ${H}H${W / 2 + m}"/>` + f + pics + dimH(-tw / 2, tw / 2, py - fs * 0.9, `${tw} cm`, fs) + dimH(-w / 2, w / 2, H + fs * 2.2, `${w} cm`, fs) + dimV(py + 70, H - top, tw / 2 + fs * 1.2, "22 cm", fs, true), `${n} ${n === 1 ? "tavla" : "tavlor"} på 50 × 70 cm över en möbel på ${w} cm`); },
      fit(p, a) { const z = size(p); if (!z) return null; const n = clamp(Math.round((a.goal + 6) / (z.w + 6)), 1, 9); return n > 4 ? [0, "Liten här. Välj ett större format."] : [2, n === 1 ? "En räcker." : `Ta ${n} bredvid varandra.`]; } },
    duk: { name: "Duk och löpare", fields: { "": [["l", "Bordets längd", 80, 300, 180], ["b", "Bordets bredd", 60, 130, 90]] },
      calc(sub, v) { return { big: `${v.b + 50} × ${v.l + 50} cm`, why: `25 cm överhäng runt om. En löpare till samma bord är ungefär ${r5(v.b / 3)} cm bred och ${v.l + 40} cm lång.` }; },
      draw(sub, v, a, fs) { const L = v.l + 50, B = v.b + 50, m = fs * 1.8, e = fs * 5.8; return svg(-L / 2 - m, -B / 2 - fs, L + m + e, B + fs * 4.4, R(-L / 2, -B / 2, L, B, "c", 2) + `<path class="cf" d="M${-L / 2} ${-B / 2}L${-v.l / 2} ${-v.b / 2}M${L / 2} ${-B / 2}L${v.l / 2} ${-v.b / 2}M${-L / 2} ${B / 2}L${-v.l / 2} ${v.b / 2}M${L / 2} ${B / 2}L${v.l / 2} ${v.b / 2}"/>` + R(-v.l / 2, -v.b / 2, v.l, v.b, "ct", 1) + T(0, fs * 0.35, `Bordet ${v.b} × ${v.l} cm`, fs, "middle", "in") + dimH(-L / 2, L / 2, B / 2 + fs * 2.2, `${L} cm`, fs) + dimV(-B / 2, B / 2, L / 2 + fs * 1.3, `${B} cm`, fs, true), `Ett bord på ${v.b} × ${v.l} cm med en duk på ${B} × ${L} cm`); },
      fit(p, a, v) { const z = size(p); if (!z) return null; const [l, b] = long(z), run = KINDS.lopare(p), ol = (l - v.l) / 2, ob = (b - v.b) / 2;
        if (run) return ol < -40 ? [1, `Ligger mitt på bordet, ${Math.round(-ol)} cm från var kortsida.`] : ol < 8 ? [2, "Ligger mitt på bordet."] : ol > 45 ? [1, `Hänger ${Math.round(ol)} cm över kortsidorna.`] : [2, `Hänger ${Math.round(ol)} cm över kortsidorna.`];
        return ol < 10 || ob < 10 ? [0, "För liten för ditt bord."] : ol > 45 || ob > 45 ? [1, `Stor för bordet. Hänger ${Math.round(ob)} cm på långsidan och ${Math.round(ol)} cm på kortsidan.`] : [2, `Hänger ${Math.round(ob)} cm på långsidan och ${Math.round(ol)} cm på kortsidan.`]; } },
  };
  const TABS = Object.keys(K), of = (k) => RQ.PRODUCTS.filter((p) => KINDS[k](p) || (k === "duk" && KINDS.lopare(p)));


  V.sizes = (tab) => {
    const mem = S.store.get(KEY, {}) || {}, t0 = TABS.includes(tab) ? tab : TABS.includes(mem.tab) ? mem.tab : "matta";
    return {
      title: "Måtthjälpen · RumIQ",
      description: "Rätt storlek på matta, gardiner, tavla och duk. Fyll i dina mått, se en ritning i skala och vilka av våra saker som passar.",
      html: `<section class="wrap mt"><header class="sk-head ma-head">${RQ.crumbs([["Hem", "hem"], ["Studio", "studio"], ["Måtthjälpen"]])}<h1 class="h1">Måtthjälpen</h1><p class="lead">Fyll i dina mått och se rätt storlek.</p></header>
        <div class="mt-tabs" role="tablist" aria-label="Vad ska du köpa?">${TABS.map((k) => `<button type="button" role="tab" id="mtT-${k}" aria-controls="mtP" data-mt="${k}" aria-selected="false" tabindex="-1">${K[k].name}</button>`).join("")}</div>
        <div class="mt-lay" id="mtP" role="tabpanel"><div class="mt-pic" id="mtPic"></div>
          <div class="mt-r"><div class="mt-sub" id="mtSub"></div><div class="mt-f" id="mtF"></div><div class="mt-ans" id="mtAns" role="status"></div></div></div></section>
        <section class="sec tight"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2" id="mtH"></h2></div></div><div id="mtGoods"></div></div></section>`,
      mount(root) {
        const q = (x) => $(x, root); let k = t0, sub = "", v = {}, gt = 0, live = true, sig = "";
        const load = () => { const all = (mem.v || {})[k] || {}, s = (K[k].sub || [["", ""]]).map((x) => x[0]); sub = s.includes(sub) ? sub : s.includes(all.sub) ? all.sub : s[0]; const m = all["v" + sub] || {}; v = {}; K[k].fields[sub].forEach(([id, , a, b, d]) => { v[id] = clamp(Math.round(+m[id] || d), a, b); }); };
        const keep = () => { mem.tab = k; mem.v = mem.v || {}; mem.v[k] = { ...(mem.v[k] || {}), sub, ["v" + sub]: { ...v } }; S.store.set(KEY, mem); };
        /* kept for the product page: "Till soffan på 220 cm: …" (myhome.js), only after the customer has given a measure of their own */
        const TO = { soffa: "soffan", sang: "sängen", skank: "möbeln" }, whose = () => (k === "gardiner" ? `Till fönstret på ${v.f} cm` : k === "duk" || sub === "bord" ? `Till bordet på ${v.b} × ${v.l} cm` : `${k === "tavla" ? "Över" : "Till"} ${TO[sub]} på ${v.s || v.w} cm`);
        const remember = () => { const a = K[k].calc(sub, v), f = {}; of(k).forEach((p) => { const x = K[k].fit(p, a, v); if (x) f[p.handle] = x; }); mem.out = { ...(mem.out || {}), [k]: { t: whose(), f } }; };
        const draw = () => { const el = q("#mtPic"), a = K[k].calc(sub, v), px = el.clientWidth || 600; let s = K[k].draw(sub, v, a, 10); const vb = /viewBox="([^"]+)"/.exec(s)[1].split(" ").map(Number), hmax = Math.min(560, window.innerHeight * (px < 600 ? 0.38 : 0.62)); let fs = 10; for (let i = 0; i < 3; i++) { const b = i ? /viewBox="([^"]+)"/.exec(s)[1].split(" ").map(Number) : vb, scale = Math.min(px / b[2], hmax / b[3]); fs = +((px < 600 ? 12.5 : 14) / scale).toFixed(2); s = K[k].draw(sub, v, a, fs); }
          el.innerHTML = s; q("#mtAns").innerHTML = `<b>${a.big}</b><span>${a.why}</span>`; clearTimeout(gt); gt = setTimeout(() => goods(a), 220); return a; };
        const goods = (a) => { if (!live) return; const l = of(k).map((p) => ({ p, f: K[k].fit(p, a, v) })).sort((x, y) => (y.f ? y.f[0] : 0.5) - (x.f ? x.f[0] : 0.5)), good = l.filter((x) => x.f && x.f[0] === 2), key = k + l.map((x) => x.p.handle + (x.f || "")).join("|"); if (key === sig) return; sig = key;
          q("#mtH").textContent = good.length ? "Passar hos dig" : l.length ? "Ur sortimentet" : "Inget i sortimentet än";
          q("#mtGoods").innerHTML = (good.length ? "" : `<p class="mt-none">${l.length ? "Vi har ingen i den storleken just nu." : "Vi har inget av det här just nu."} <a class="link arrow" href="#onska">Önska en i rätt storlek</a></p>`) + (l.length ? RQ.grid(l.slice(0, 8).map((x) => x.p)) : "");
          $$("#mtGoods .card", root).forEach((c, i) => { const f = l[i] && l[i].f, n = document.createElement("p"); n.className = "mt-fit" + (f ? ` f${f[0]}` : ""); n.textContent = f ? f[1] : "Måtten kommer. Fråga oss gärna."; c.appendChild(n); }); if (RQ.markImages) RQ.markImages(root); };
        const form = () => { $$("[data-mt]", root).forEach((b) => { const on = b.dataset.mt === k; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; }); q("#mtP").setAttribute("aria-labelledby", "mtT-" + k);
          q("#mtSub").innerHTML = K[k].sub ? `<p class="mt-lab" id="mtAsk">${K[k].ask}</p><div class="chips" role="group" aria-labelledby="mtAsk">${K[k].sub.map(([id, n]) => `<button type="button" class="chip" data-mt-sub="${id}" aria-pressed="${id === sub}">${n}</button>`).join("")}</div>` : "";
          q("#mtF").innerHTML = K[k].fields[sub].map(([id, n, a, b]) => `<div class="mt-row"><label for="mt-${id}">${n}</label><span class="mt-num"><input type="number" inputmode="numeric" id="mt-${id}" data-mt-n="${id}" min="${a}" max="${b}" value="${v[id]}"><i aria-hidden="true">cm</i></span><input type="range" data-mt-r="${id}" min="${a}" max="${b}" step="5" value="${v[id]}" aria-label="${n}" aria-valuetext="${v[id]} cm"></div>`).join(""); draw(); };
        root.addEventListener("click", (e) => { let b; if ((b = e.target.closest("[data-mt]"))) { if (b.dataset.mt === k) return; k = b.dataset.mt; sub = ""; load(); form(); keep(); } else if ((b = e.target.closest("[data-mt-sub]"))) { sub = b.dataset.mtSub; load(); form(); keep(); const n = q(`[data-mt-sub="${sub}"]`); if (n) n.focus({ preventScroll: true }); } });
        q(".mt-tabs").addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); const n = TABS[(TABS.indexOf(k) + d + TABS.length) % TABS.length], b = q(`[data-mt="${n}"]`); b.click(); b.focus(); });
        root.addEventListener("input", (e) => { const r = e.target.closest("[data-mt-r]"), n = e.target.closest("[data-mt-n]"); if (!r && !n) return; const id = r ? r.dataset.mtR : n.dataset.mtN, f = K[k].fields[sub].find((x) => x[0] === id), val = Math.round(+e.target.value); if (!val || (n && (val < f[2] || val > f[3]))) return; v[id] = val; const o = q(r ? `[data-mt-n="${id}"]` : `[data-mt-r="${id}"]`); if (o) o.value = val; const rr = q(`[data-mt-r="${id}"]`); if (rr) rr.setAttribute("aria-valuetext", val + " cm"); draw(); });
        root.addEventListener("change", (e) => { const n = e.target.closest("[data-mt-n]"); if (n) { n.value = v[n.dataset.mtN] = clamp(Math.round(+n.value) || v[n.dataset.mtN], +n.min, +n.max); const o = q(`[data-mt-r="${n.dataset.mtN}"]`); if (o) o.value = n.value; draw(); } if (n || e.target.closest("[data-mt-r]")) { remember(); keep(); } });
        let rt = 0; const onSize = () => { clearTimeout(rt); rt = setTimeout(() => { if (live) draw(); }, 150); }; addEventListener("resize", onSize);
        load(); form();
        return () => { live = false; clearTimeout(gt); removeEventListener("resize", onSize); };
      },
    };
  };
  RQ.sizes = { calc: (k, sub, v) => K[k].calc(sub, v), fit: (k, p, sub, v) => K[k].fit(p, K[k].calc(sub, v), v), kinds: TABS };
})();
