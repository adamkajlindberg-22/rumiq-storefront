/* RumIQ: Måla väggen (27 dec). A new colour on the wall, at once, in a photo of your own room or in a sample room. The wall is found by
   syn.js on the device itself: nothing is sent, nothing costs anything. The light and the shadows on the wall stay as they are. */
(() => {
  const RQ = window.RQ, V = RQ.views, S = RQ.shop, esc = RQ.esc, $ = RQ.$, $$ = RQ.$$;
  const KEY = "rumiq-mala", clamp = (v, a, b) => Math.max(a, Math.min(b, v)), T = (t) => (window.RQ_LANG === "en" && window.RQ_t && window.RQ_t(t)) || t;
  /* the colours: a name of our own, and one line on what it does and what it likes */
  const C = [
    ["Varmvit", "#F2EDE3", "Mjukare än vitt. Gör rummet ljust utan att bli kallt."], ["Kalk", "#E6E1D6", "Dämpad och matt. Låter möblerna ta plats."], ["Pärlgrå", "#D3D2CD", "Sval och lugn. Fin mot vitt snickeri."], ["Havre", "#E2D5BE", "Varm och ljus. Passar till ek och linne."],
    ["Sand", "#D0BFA3", "Ombonad utan att bli mörk. Trivs med jute och trä."], ["Lera", "#B89A7D", "Jordnära och varm. Fin bakom en ljus soffa."], ["Kakao", "#8A6F5B", "Djup och mjuk. Gör stora rum mer ombonade."], ["Mullvad", "#8B8177", "Neutral med tyngd. Lyfter fram konst på väggen."],
    ["Pistage", "#C8D0AE", "Frisk och ljus. Bra i kök och hall."], ["Salvia", "#A9B49A", "Lugn och grön. Passar till ek, linne och mässing."], ["Oliv", "#7F835B", "Varm grön med karaktär. Fin med terrakotta."], ["Mossa", "#56604A", "Djup och lugn. Som skogen in i rummet."], ["Skog", "#33443A", "Mörk och elegant. Vacker med mässing och valnöt."],
    ["Dimblå", "#BAC7CC", "Luftig och sval. Gör små rum lättare."], ["Duvblå", "#8CA1AB", "Stillsam blå. Bra i sovrummet."], ["Petrol", "#2F5A5F", "Tät och modern. Fin med ljust trä."], ["Midnatt", "#2C3B4C", "Mörk som kvällen. Ger djup bakom ljusa möbler."],
    ["Puder", "#E2C5B7", "Varm och mild. Ger fint ljus på kvällen."], ["Aprikos", "#DFAF88", "Glad och solig. Passar i kök och matplats."], ["Ockra", "#C3953F", "Varm gul med tyngd. Prova på en enda vägg."], ["Terrakotta", "#B5694B", "Medelhavet hemma. Fin med linne och kruka."], ["Vinröd", "#6A3035", "Mörk och varm. Gör matplatsen festlig."],
    ["Kol", "#3A3C3E", "Nästan svart. Låter allt framför lysa."], ["Kalkgrå", "#A7A49C", "Mellangrå och matt. Lätt att möblera till."],
  ];
  const ROOMS = [["vardagsrum", "vardagsrum-tomt"], ["sovrum", "sovrum-tomt"], ["kok", "kok"], ["hall", "hall"], ["badrum", "badrum"], ["hemmakontor", "hemmakontor"]];
  const I = {
    foto: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>', oga: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    pensel: '<svg viewBox="0 0 24 24"><path d="M14.5 4.5l5 5L11 18l-5-5zM6 13l-2.5 7.5L11 18"/></svg>', ner: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
  };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => "#" + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("").toUpperCase();
  const shade = (h, n) => { const c = rgb(h), k = Math.abs(n) / 10 * 0.42; return hex(c.map((v) => v + ((n > 0 ? 255 : 0) - v) * k)); };
  const isHex = (h) => /^#[0-9a-f]{6}$/i.test(h || "");
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const loadIm = (src) => new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error("img")); im.src = src; });

  /* ---- which of our things sit well with a wall in this colour: calm, natural tones always do; a strong tone does when it is the
     wall's neighbour or its opposite on the colour wheel, and something must stand out in lightness. At most one of each kind */
  const hsl = (h) => { const [r, g, b] = rgb(h).map((v) => v / 255), a = Math.max(r, g, b), i = Math.min(r, g, b), d = a - i, l = (a + i) / 2; return { l, s: d ? d / (1 - Math.abs(2 * l - 1) || 1) : 0, c: d, h: !d ? 0 : a === r ? ((g - b) / d + 6) % 6 * 60 : a === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60 }; };
  const goesWith = (h, room, vs, n = 4) => { const w = hsl(h), one = (tones) => { let s = 0; tones.forEach((t) => { if (!isHex(t)) return; const q = hsl(t), dh = Math.min(Math.abs(q.h - w.h), 360 - Math.abs(q.h - w.h)); s += (q.c < 0.16 ? 1 : dh < 40 ? 1.1 : dh > 145 && dh < 215 ? 1 : 0.2) + Math.min(1, Math.abs(q.l - w.l) * 2.2); }); return s / Math.max(1, tones.length); };
    /* only what can be bought now, and of a thing in several colours the colour that suits the wall best */
    const list = RQ.PRODUCTS.filter((p) => (p.tone || []).length && !S.isSoldOut(p)).map((p) => { const cols = S.several(p) && S.kind(p) === "farg" ? S.variantsOf(p).map((x, v) => ({ v, t: S.dot(p, v), out: x.soldOut })).filter((x) => x.t && !x.out).map((x) => ({ v: x.v, s: one([x.t]) })).sort((a, b) => b.s - a.s) : [], b = cols[0] || { v: null, s: one(p.tone.slice(0, 2)) }; vs.set(p, b.v);
      return { p, s: b.s + (room && p.rooms.includes(room) ? 0.8 : 0) }; }).sort((a, b) => b.s - a.s), out = [], cats = {};
    list.forEach(({ p }) => { if (out.length < n && !cats[p.cat]) { cats[p.cat] = 1; out.push(p); } }); list.forEach(({ p }) => { if (out.length < n && !out.includes(p) && cats[p.cat] < 2) { cats[p.cat]++; out.push(p); } }); return out; };

  /* what the page works with. pic: the picture (own or sample); eye: what syn.js saw; marks: the customer's own strokes */
  let st = null;
  const saved = () => { const s = S.store.get(KEY, null) || {}; return { c: C.some((x) => x[0] === s.c) ? s.c : isHex(s.own) ? "" : "Salvia", own: isHex(s.own) ? s.own.toUpperCase() : "", n: clamp(+s.n || 0, -10, 10), room: ROOMS.some((r) => r[0] === s.room) ? s.room : "vardagsrum" }; };
  const keep = () => S.store.set(KEY, { c: st.c, own: st.own, n: st.n, room: st.room || "vardagsrum" });
  const base = () => (st.c ? C.find((x) => x[0] === st.c)[1] : st.own), now = () => shade(base(), st.n), nameOf = () => (st.c ? T(st.c) : T("Egen färg"));

  V.paint = () => {
    const me = RQ.room && RQ.room.get(), mine = me && !me.sample, theirs = me && me.sample && ROOMS.some((r) => r[0] === me.map) ? me.map : ""; /* the sample room that stands in Mitt rum is the one you paint */
    return {
      title: "Måla väggen · RumIQ",
      description: "Se en ny väggfärg direkt i ditt eget rum. Lägg in ett foto, välj bland 24 färger eller din egen, och jämför före och efter. Gratis och utan konto.",
      html: `<section class="wrap ma"><header class="sk-head ma-head">${RQ.crumbs([["Hem", "hem"], ["Studio", "studio"], ["Måla väggen"]])}<h1 class="h1">Måla väggen</h1><p class="lead">Se en ny färg på väggen direkt, i ditt eget rum.</p></header>
        <div class="ma-lay"><div class="ma-l">
          <figure class="ma-stage" id="maStage" aria-label="Rummet med den nya väggfärgen"><img id="maFore" alt="Rummet som det ser ut nu"><canvas id="maA" aria-hidden="true"></canvas><canvas id="maB" aria-hidden="true"></canvas><canvas id="maPen" class="ma-pen" aria-hidden="true"></canvas>
            <button type="button" class="rm-hold ma-hold" id="maHold" aria-pressed="false">${I.oga}<span>Håll för före</span></button><p class="ma-wait" id="maWait" role="status" hidden><span class="spin"></span><span id="maWaitT">Hittar väggen</span></p></figure>
          <div class="ma-fix" id="maFixBar" hidden><p class="small">Dra med fingret där färgen är fel.</p><div class="ma-fixr"><button type="button" class="chip" data-ma-pen="1" aria-pressed="true">Måla här</button><button type="button" class="chip" data-ma-pen="2" aria-pressed="false">Inte här</button><button type="button" class="tlink" id="maUndo" hidden>Ångra</button><button type="button" class="btn sm" id="maFixDone">Klar</button></div></div>
          <p class="ma-err" id="maErr" role="alert" hidden></p>
          <div class="ma-rooms" id="maRooms" role="group" aria-label="Välj rum"><label class="ma-own">${I.foto}<span>Ditt foto</span><input type="file" class="sr" accept="image/*,.heic,.heif" id="maFile"></label>${mine ? `<button type="button" data-ma-room="mitt" aria-pressed="false"><img src="${RQ.room.url()}" alt=""><span>Ditt rum</span></button>` : ""}${ROOMS.map(([id, f]) => { const r = RQ.SAMPLE_ROOMS.find((x) => x.id === id); return `<button type="button" data-ma-room="${id}" aria-pressed="false"><img src="assets/img/rum/${f}-600.webp" alt="" width="600" height="335" loading="lazy"><span>${esc(r ? r.name : id)}</span></button>`; }).join("")}</div>
        </div>
        <div class="ma-r"><div class="ma-now"><i class="ma-dot" id="maDot"></i><div><b id="maName"></b><span id="maTx"></span></div></div>
          <div class="ma-sw" id="maSw" role="group" aria-label="Färger">${C.map(([n, h]) => `<button type="button" data-ma-c="${n}" style="--c:${h}" aria-pressed="false" aria-label="${n}" title="${n}"></button>`).join("")}<label class="ma-any" title="Egen färg"><span class="sr">Egen färg</span><input type="color" id="maAny" value="#A9B49A"></label></div>
          <label class="ma-n"><span>Ljusare</span><input type="range" id="maN" min="-10" max="10" step="1" aria-label="Ljusare eller mörkare"><span>Mörkare</span></label>
          <button type="button" class="btn ma-use" id="maUse">Ställ in saker i rummet</button><button type="button" class="tlink ma-back" id="maBack" hidden>Ta tillbaka väggen som den var</button>
          <div class="ma-two"><button type="button" class="btn ghost sm" id="maSave">${I.ner}<span>Ladda ner</span></button><button type="button" class="btn ghost sm" id="maShare"><span>Dela</span></button><button type="button" class="btn ghost sm" id="maFix">${I.pensel}<span>Rätta kanten</span></button></div>
          <p class="small ma-fine">Kulör att visa i färgbutiken: <b id="maHex" translate="no"></b>. Skärmar visar färg olika, så ta hem ett prov innan du målar. Ditt foto stannar i din webbläsare.</p></div></div></section>
        <section class="sec tight ma-goes"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2" id="maGoesH"></h2><p>Saker ur sortimentet i toner som trivs med färgen.</p></div></div><div id="maGoes"></div>
          <p class="ma-more">Vill du byta golv, tapet eller mer? <a class="link arrow" href="#skapa">Gör om hela rummet i Skapa fritt</a></p></div></section>`,
      mount(root) {
        const s0 = saved(), q = (x) => $(x, root), stage = q("#maStage"), A = q("#maA"), B = q("#maB"), fore = q("#maFore"), pen = q("#maPen"), wait = q("#maWait"); let turn = 0, cuts = 0, line = null, live = true, top = null, raf = 0, wipe = null, goesT = 0;
        st = { ...s0, pic: null, eye: null, mask: null, fin: null, marks: [], W: 0, H: 0, fixing: false, who: 1, own: s0.own };
        const say = (t) => { wait.hidden = !t; if (t) q("#maWaitT").textContent = t; };
        const err = (t) => { const e = q("#maErr"); e.innerHTML = t || ""; e.hidden = !t; };
        /* ---- draw: the picture under, the painted one on top; a new colour rolls over the old one from left to right */
        const draw = (roll) => { if (!st.fin) return; const f = st.fin, h = now(), up = top === A ? B : A; if (up.width !== f.iw || up.height !== f.ih) { up.width = f.iw; up.height = f.ih; }
          const cx = up.getContext("2d"), d = cx.createImageData(f.iw, f.ih); d.data.set(f.src.data); RQ.syn.mala(f, h, d.data); cx.putImageData(d, 0, 0);
          if (wipe) { wipe.cancel(); wipe = null; } up.style.zIndex = 2; if (top) top.style.zIndex = 1; up.style.opacity = 1; const old = top; top = up;
          if (roll && !calm() && up.animate) { wipe = up.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 620, easing: "cubic-bezier(.45,.05,.25,1)" }); wipe.onfinish = () => { wipe = null; if (old && old !== top) old.style.opacity = 0; }; } else if (old) old.style.opacity = 0; };
        const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(false); }); };
        const size = () => Math.round(Math.min(st.pic.w, Math.max(560, Math.min(1280, (stage.clientWidth || 800) * Math.min(2, window.devicePixelRatio || 1)))));
        /* ---- the words and the marks round the colour */
        const words = () => { const h = now(), c = C.find((x) => x[0] === st.c); q("#maDot").style.background = h; q("#maName").textContent = c ? c[0] : "Egen färg"; q("#maTx").textContent = c ? c[2] : "Din egen kulör."; q("#maHex").textContent = h; q("#maN").value = -st.n; if (st.own) q("#maAny").value = st.own.toLowerCase(); q(".ma-any").classList.toggle("on", !st.c); q(".ma-any").style.setProperty("--c", st.own || "transparent");
          $$("[data-ma-c]", root).forEach((b) => b.setAttribute("aria-pressed", b.dataset.maC === st.c)); $$("[data-ma-room]", root).forEach((b) => b.setAttribute("aria-pressed", b.dataset.maRoom === st.at)); q("#maFix").hidden = !st.eye; q("#maBack").hidden = !(st.at === "mitt" && (RQ.room.get() || {}).farg && st.org);
          clearTimeout(goesT); goesT = setTimeout(goes, 260); };
        const goes = () => { if (!live) return; const c = C.find((x) => x[0] === st.c); q("#maGoesH").innerHTML = c ? `Passar till <span>${c[0]}</span>` : "Passar till din färg"; const key = now() + (st.type || ""); if (goes.k === key) return; goes.k = key; const vs = new Map(); q("#maGoes").innerHTML = RQ.grid(goesWith(now(), st.type, vs), "", false, null, null, (p) => vs.get(p)); if (RQ.markImages) RQ.markImages(root); };
        /* ---- a picture comes in */
        const show = (im, w, h) => { fore.src = (im.getAttribute && im.getAttribute("src")) || im.src || im.toDataURL("image/jpeg", 0.9); /* the address as written: the page is built on another address than it is shown on */ stage.style.setProperty("--ar", (w / h).toFixed(4)); stage.style.aspectRatio = `${w} / ${h}`; A.style.opacity = B.style.opacity = 0; top = null; st.fin = null; };
        const ready = (roll) => { st.fin = RQ.syn.fin(st.pic.im, st.mask, size(), Math.round(size() * st.pic.h / st.pic.w)); draw(roll); };
        const tools = () => RQ.loadTools().then(() => { if (!RQ.syn) throw new Error("syn"); });
        const sample = async (id) => { const t = ++turn, r = ROOMS.find((x) => x[0] === id) || ROOMS[0]; endFix(); err(""); st.at = st.room = st.type = r[0]; st.marks = []; st.eye = null; st.karta = null; words(); keep();
          say("Hämtar rummet"); try { const [im, m] = await Promise.all([loadIm(`assets/img/rum/${r[1]}-1600.webp`), loadIm(`assets/syn/vagg-${r[0]}.webp`), tools()]); if (t !== turn || !live) return;
            st.pic = { im, w: im.naturalWidth, h: im.naturalHeight, sample: r[0] }; st.mask = RQ.syn.maskOf(m); show(im, st.pic.w, st.pic.h); say(""); ready(true); } catch (e) { if (t === turn && live) { say(""); err("Rummet gick inte att hämta. Kontrollera uppkopplingen och försök igen."); } } };
        const own = async (im, w, h, at) => { const t = ++turn; endFix(); err(""); st.at = at; st.marks = []; st.eye = null; st.karta = null; st.mask = null; st.pic = { im, w, h }; const me = RQ.room.get(); st.type = at === "mitt" && me ? me.type : null; words(); show(im, w, h); say("Hittar väggen"); stage.classList.add("scan");
          const fail = (x) => { stage.classList.remove("scan"); say(""); err(x); };
          try { await tools(); if (!RQ.syn.can()) return fail("Din webbläsare kan inte läsa av bilden. Uppdatera den, eller prova ett exempelrum."); let first = null;
            const o = await RQ.syn.readWall(im, async (a) => { if (t !== turn || !live) return; first = a; st.karta = RQ.syn.karta(a, w, h) || null; if (a.part[RQ.syn.G.vagg] < 0.04) return; const m = await RQ.syn.vagg(im, a); if (t !== turn || !live) return; st.eye = a; st.mask = m; stage.classList.remove("scan"); say(""); ready(true); words(); });
            if (t !== turn || !live) return; if (!o) return fail("Bilden gick inte att läsa av just nu. Kontrollera uppkopplingen och försök igen.");
            if (o.part[RQ.syn.G.vagg] < 0.04) return fail(`Vi hittar ingen tydlig vägg i bilden. Ta en bild där mer av väggen syns, eller <a href="#skapa" data-sk-todo="Måla väggen i en ny färg">skriv vad du vill ändra i Skapa fritt</a>.`);
            if (o !== first && !st.marks.length && !st.fixing) { const m = await RQ.syn.vagg(im, o); if (t !== turn || !live || st.marks.length || st.fixing) return; st.eye = o; st.mask = m; ready(false); } stage.classList.remove("scan"); say(""); } catch (e) { if (t === turn && live) fail("Bilden gick inte att läsa av just nu. Kontrollera uppkopplingen och försök igen."); } };
        const mitt = async () => { const me = RQ.room.get(), f = S.store.get("rumiq-room-fore", null), src = f && me && f.at === me.at && /^data:image\//.test(f.img || "") ? f.img : RQ.room.url(); try { const im = await loadIm(src); if (!live) return; st.org = src !== RQ.room.url(); if (me.farg && isHex(me.farg.hex)) { const c = C.find((x) => x[0] === me.farg.c); st.c = c ? c[0] : ""; st.own = c ? st.own : me.farg.hex.toUpperCase(); st.n = clamp(+me.farg.n || 0, -10, 10); } own(im, im.naturalWidth, im.naturalHeight, "mitt"); } catch (e) { sample(st.room); } };
        /* ---- the brush: a stroke says "wall" or "not wall", and the edge finds its place again round it */
        const penDraw = (list) => { const w = stage.clientWidth, h = stage.clientHeight; if (pen.width !== w || pen.height !== h) { pen.width = w; pen.height = h; } const cx = pen.getContext("2d"); cx.clearRect(0, 0, w, h); cx.lineCap = cx.lineJoin = "round"; list.forEach(([who, r, ...p]) => { cx.strokeStyle = who === 1 ? now() : "rgba(255,255,255,.75)"; cx.globalAlpha = 0.75; cx.lineWidth = r * 2 * w / 100; cx.beginPath(); p.forEach(([x, y], i) => cx[i ? "lineTo" : "moveTo"](x * w / 100, y * h / 100)); if (p.length === 1) cx.lineTo(p[0][0] * w / 100 + 0.1, p[0][1] * h / 100); cx.stroke(); }); };
        const recut = async () => { const t = turn, n = ++cuts; q("#maUndo").hidden = !st.marks.length; const m = await RQ.syn.vagg(st.pic.im, st.eye, 720, st.marks); if (t !== turn || n !== cuts || !live) return; st.mask = m; ready(false); if (!line) penDraw([]); };
        const endFix = () => { st.fixing = false; stage.classList.remove("fixing"); q("#maFixBar").hidden = true; q("#maFix").setAttribute("aria-pressed", "false"); penDraw([]); };
        const at = (e) => { const r = stage.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width * 100, 0, 100), clamp((e.clientY - r.top) / r.height * 100, 0, 100)]; };
        pen.addEventListener("pointerdown", (e) => { if (!st.fixing || !st.eye || !st.mask) return; e.preventDefault(); try { pen.setPointerCapture(e.pointerId); } catch (x) {} line = [st.who, clamp(15 / stage.clientWidth * 100, 1.2, 4.2), at(e)]; penDraw([line]); });
        pen.addEventListener("pointermove", (e) => { if (!line) return; const p = at(e), l = line[line.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 0.4) return; line.push(p); penDraw([line]); });
        const lift = () => { if (!line) return; st.marks.push(line); line = null; recut(); }; pen.addEventListener("pointerup", lift); pen.addEventListener("pointercancel", lift);
        /* ---- the finished picture in full size, for saving, sharing and Mitt rum */
        const full = () => { const w = Math.min(1600, st.pic.w), h = Math.round(w * st.pic.h / st.pic.w), f = RQ.syn.fin(st.pic.im, st.mask, w, h), cv = document.createElement("canvas"); cv.width = w; cv.height = h; const cx = cv.getContext("2d"), d = cx.createImageData(w, h); d.data.set(f.src.data); RQ.syn.mala(f, now(), d.data); cx.putImageData(d, 0, 0); return cv; };
        const before = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(st.pic.im, 0, 0, w, h); return c; };
        const blob = (cv) => new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error("blob"))), "image/jpeg", 0.92));
        const pair = () => { const a = full(), W = a.width, H = a.height, K = RQ.ai.kit, stack = W >= H, gap = Math.round(Math.max(W, H) * 0.012), cv = document.createElement("canvas"); cv.width = stack ? W : W * 2 + gap; cv.height = stack ? H * 2 + gap : H; const cx = cv.getContext("2d"), ox = stack ? 0 : W + gap, oy = stack ? H + gap : 0, fs = Math.max(13, Math.round(Math.max(W, H) * 0.02));
          cx.fillStyle = "#F7F7F4"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(before(W, H), 0, 0); cx.drawImage(a, ox, oy); K.pill(cx, "Före", fs, fs, fs); K.pill(cx, `${nameOf()} · RumIQ`, ox + fs, oy + fs, fs); return cv; };
        const fname = (x) => `rumiq-${x}-${(st.c || "egen-farg").toLowerCase().replace(/å|ä/g, "a").replace(/ö/g, "o")}.jpg`;
        q("#maSave").addEventListener("click", async () => { if (!st.fin) return; try { const cv = full(), fs = Math.max(13, Math.round(Math.max(cv.width, cv.height) * 0.017)); RQ.ai.kit.pill(cv.getContext("2d"), `RumIQ · ${nameOf()}`, fs, cv.height - fs * 3, fs); RQ.ai.kit.saveFile(await blob(cv), fname("vagg")); RQ.toast("Bilden är nedladdad."); } catch (e) { RQ.toast("Bilden gick inte att ladda ner. Försök igen."); } });
        q("#maShare").addEventListener("click", async (e) => { if (!st.fin) return; const b = e.currentTarget; b.disabled = true; try { const bl = await blob(pair()), f = new File([bl], fname("fore-efter"), { type: "image/jpeg" }); if (navigator.canShare && navigator.share && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: T("Före och efter"), text: T("Så här blir väggen med ny färg.") }); } catch (x) { if (x && x.name !== "AbortError") throw x; } } else { RQ.ai.kit.saveFile(bl, fname("fore-efter")); RQ.toast("Bilden med före och efter är nedladdad. Skicka den till vem du vill."); } } catch (x) { RQ.toast("Bilden gick inte att dela just nu. Ladda ner den i stället."); } finally { b.disabled = false; } });
        /* into Mitt rum: your own room keeps everything that stands in it and only changes colour; another picture becomes the room */
        q("#maUse").addEventListener("click", async (e) => { if (!st.fin) return; const b = e.currentTarget, me = RQ.room.get(), same = st.at === "mitt" || !!(me && me.sample && st.pic.sample && me.map === st.pic.sample), swap = !same && me && !me.sample; if (swap && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Byt ut rummet i Mitt rum?"; setTimeout(() => { if (b.isConnected && b.dataset.sure) { delete b.dataset.sure; b.textContent = "Ställ in saker i rummet"; } }, 6000); return; }
          b.disabled = true; const farg = { c: st.c, hex: st.c ? C.find((x) => x[0] === st.c)[1] : st.own, n: st.n }, cv = full(), org = before(cv.width, cv.height).toDataURL("image/jpeg", 0.8);
          try { const ok = same ? await RQ.room.repaint(cv, farg, st.pic.sample ? null : org) : await RQ.room.saveImage(cv, st.pic.sample ? { sample: true, map: st.pic.sample, type: st.pic.sample, name: (RQ.SAMPLE_ROOMS.find((x) => x.id === st.pic.sample) || {}).name, farg } : { type: null, karta: st.karta, farg, fore: org }); if (ok) RQ.go("mitt-rum"); else { RQ.toast("Bilden gick inte att spara. Försök igen."); b.disabled = false; } } catch (x) { RQ.toast("Bilden gick inte att spara. Försök igen."); b.disabled = false; } });
        q("#maBack").addEventListener("click", async () => { const w = Math.min(1600, st.pic.w); if (await RQ.room.repaint(before(w, Math.round(w * st.pic.h / st.pic.w)), null, null)) RQ.go("mitt-rum"); });
        /* ---- choices */
        root.addEventListener("click", (e) => { const t = (x) => e.target.closest(x); let b;
          if ((b = t("[data-ma-c]"))) { st.c = b.dataset.maC; st.n = 0; words(); keep(); draw(true); return; }
          if ((b = t("[data-ma-room]"))) { if (b.dataset.maRoom === st.at) return; if (b.dataset.maRoom === "mitt") mitt(); else sample(b.dataset.maRoom); return; }
          if ((b = t("[data-ma-pen]"))) { st.who = +b.dataset.maPen; $$("[data-ma-pen]", root).forEach((x) => x.setAttribute("aria-pressed", x === b)); return; }
          if (t("#maFix")) { if (st.fixing) return endFix(); if (!st.fin || !st.eye) return; st.fixing = true; stage.classList.add("fixing"); q("#maFixBar").hidden = false; q("#maUndo").hidden = !st.marks.length; q("#maFix").setAttribute("aria-pressed", "true"); const r = stage.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 70) stage.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }); return; }
          if (t("#maFixDone")) return endFix(); if (t("#maUndo")) { st.marks.pop(); recut(); } });
        q("#maN").addEventListener("input", (e) => { st.n = -e.target.value; q("#maDot").style.background = now(); q("#maHex").textContent = now(); soon(); }); q("#maN").addEventListener("change", () => { words(); keep(); });
        q("#maAny").addEventListener("input", (e) => { st.own = e.target.value.toUpperCase(); st.c = ""; st.n = 0; words(); soon(); }); q("#maAny").addEventListener("change", keep);
        q("#maFile").addEventListener("click", () => { RQ.loadTools().then(() => RQ.syn && RQ.syn.warm()).catch(() => {}); });
        q("#maFile").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; err(""); say("Läser in bilden"); try { const ph = await RQ.room.readPhoto(f), k = Math.min(1, 1600 / Math.max(ph.cv.width, ph.cv.height)), c = document.createElement("canvas"); c.width = Math.round(ph.cv.width * k); c.height = Math.round(ph.cv.height * k); c.getContext("2d").drawImage(ph.cv, 0, 0, c.width, c.height); own(c, c.width, c.height, "foto"); } catch (x) { say(""); err("Bilden gick inte att läsa. Prova en JPG eller PNG."); } });
        const hold = q("#maHold"), peek = (on) => { stage.classList.toggle("peek", on); hold.classList.toggle("on", on); hold.setAttribute("aria-pressed", on); };
        hold.addEventListener("pointerdown", (e) => { e.preventDefault(); peek(true); }); ["pointerup", "pointerleave", "pointercancel"].forEach((n) => hold.addEventListener(n, () => peek(false))); hold.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); peek(true); } }); hold.addEventListener("keyup", () => peek(false)); hold.addEventListener("contextmenu", (e) => e.preventDefault());
        let rt = 0; const onSize = () => { clearTimeout(rt); rt = setTimeout(() => { if (live && st.fin && Math.abs(size() - st.fin.iw) > 160) ready(false); }, 250); }; addEventListener("resize", onSize);
        if (theirs) st.room = theirs; words(); if (mine) mitt(); else sample(st.room);
        return () => { live = false; turn++; removeEventListener("resize", onSize); clearTimeout(goesT); cancelAnimationFrame(raf); };
      },
    };
  };
  RQ.paint = { colours: C.map(([n, h]) => ({ n, h })), goesWith };
})();
