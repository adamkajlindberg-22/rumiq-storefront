/* RumIQ Studio: tools that help people choose. Everything runs in the browser.
   No photo leaves the device. Where a tool uses rules instead of an AI service, it says so. */
(function () {
  const RQ = window.RQ, S = RQ.shop, V = RQ.views, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc, I = RQ.I, kr = S.kr;
  const crumbs = (last, parent = ["Mitt rum", "mitt-rum"]) => RQ.crumbs([["Hem", "hem"], parent, [last]]);
  const icon = (k) => `<span class="ic">${I[k]}</span>`;
  /* the lowest price one can pay for a thing right now, in numbers and in the middle of a sentence ("från 2 490 kr") */
  const P0 = (p) => (p.vinfo ? S.priceRange(p).min : p.price), cost = (p) => `${p.vinfo && S.priceRange(p).varies ? "från " : ""}${kr(P0(p))}`;
  const live = (l) => l.filter((p) => !S.isSoldOut(p));
  const priceOk = (p, max) => !max || P0(p) <= max;
  const isLampP = (p) => /lampa|lampett|pendel|ljuskrona|armatur/.test(S.norm(p.name)) || RQ.sortOf(p.handle, true) === "lampa";

  /* colour helpers */
  const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; };

  /* answers you choose with a picture: a room photo for the room, a product for what you need */
  const pimg = (h) => { const p = RQ.like(h) || RQ.PRODUCTS[0]; return `assets/img/p/${p.handle}-600.webp`; };
  const NEED_IMG = { forvaring: "flatad-forvaringskorg", ljus: "lysa-keramiklampa", detaljer: "sand-keramikvas", rutiner: "tvalpump-stengods" };
  const FOR_IMG = { van: "svamp-uppladdningsbar-lampa", familj: "forradsburkar-glas-ek-3-pack", vard: "glod-doftljus-keramik" };
  const OCC_IMG = { inflyttning: "terrakottakruka-rafflad", fodelsedag: "sand-keramikvas", jul: "stilla-ljusstake-massing-2-pack", tack: "plad-ullblandning-havre" };
  const picOpts = (q, list, label) => `<div class="imgopts pick" data-q="${q}" data-n="${list.length}" role="group" aria-label="${esc(label)}">${list.map(([v, t, img]) => `<button type="button" data-v="${v}" aria-pressed="false"><img src="${img}"${RQ.srcset(img) ? ` srcset="${RQ.srcset(img)}" sizes="(max-width: 640px) 100vw, 27rem"` : ""} alt="" loading="lazy" width="600" height="750"><span>${esc(t)}</span></button>`).join("")}</div>`;
  const roomOpts = () => picOpts("room", RQ.ROOMS.map((r) => [r.id, r.name.replace("Hemmakontor", "Hemma\u00adkontor"), `assets/img/rum/${r.id}-600.webp`]), "Vilket rum?"); // narrow tiles break "Hemma-kontor", never "Hemmakon-tor"
  // answers and the result are kept for this tab, so looking at a product and going back does not empty the page
  const keep = { get(k) { try { return JSON.parse(RQ.ss.get(k) || "null"); } catch (e) { return null; } }, set(k, v) { RQ.ss.set(k, JSON.stringify(v)); } };
  // after an answer the result is what you see: scrolled to under the header, with focus on its heading
  const showOut = (out) => { const h = out.querySelector("h2, h3, .eyebrow"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } out.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); };
  const toNext = (el) => { if (!el) return; const r = el.getBoundingClientRect(), top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 64; if (r.top < top || r.bottom > innerHeight - 90) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); };
  const press = (root, q, v) => { const g = $(`[data-q="${q}"]`, root); if (g) $$("[data-v]", g).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === v)); };
  const maxOf = (el) => { const n = Math.floor(+String(el.value).replace(",", ".")); return n > 0 ? n : null; };
  const byPrice = (list) => [...list].sort((a, b) => P0(a) - P0(b));
  const cheapest = (list) => (list.length ? Math.min(...list.map(P0)) : 0);
  const toneName = (hex) => { const c = hex2rgb(hex); return RQ.TONES.reduce((b, x) => (dist(hex2rgb(x.hex), c) < dist(hex2rgb(b.hex), c) ? x : b)).name; };

  /* ---------------------------------------------------------------- Hitta rätt
     One helper instead of four: the home guide, the gift guide and "in your own words" share one page
     with tabs; the AI stylist is one tap away. The old addresses open the matching tab. */
  const FR = [["", "Till mitt hem"], ["present", "Som present"], ["ord", "Med egna ord"]];
  V.findRight = (mode = "") => {
    const inner = mode === "present" ? V.giftFinder() : mode === "ord" ? V.studioSearch() : V.studioGuide();
    const body = inner.html.replace(/^\s*<header class="page-head[\s\S]*?<\/header>/, "");
    return {
      title: inner.title,
      html: `<header class="page-head wrap">${RQ.crumbs([["Hem", "hem"], ["Studio", "studio"], ["Hitta rätt"]])}<h1 class="h1">Hitta rätt.</h1><p class="lead">Svara på några frågor eller beskriv med egna ord, så visar vi det som passar.</p>
        <nav class="fr-tabs" aria-label="Hur vill du hitta?">${FR.map(([m, t]) => `<a class="chip" href="#hitta-ratt${m ? "-" + m : ""}"${m === mode ? ' aria-current="true"' : ""}>${t}</a>`).join("")}<a class="fr-ai" href="#studio-stylist">${I.chat || ""}<span>Hellre prata? <b>Fråga stylisten</b></span></a></nav></header>
        ${body}`,
      mount: inner.mount,
    };
  };

  /* ---------------------------------------------------------------- Hitta min stil */
  const STYLE_IMG = { skandinavisk: "assets/img/stil/skandinavisk-600.webp", minimalistisk: "assets/img/stil/minimalistisk-600.webp", klassisk: "assets/img/stil/klassisk-600.webp", mjuk: "assets/img/stil/mjuk-600.webp" };
  const MATERIALS = { ek: ["skandinavisk", "klassisk"], lin: ["skandinavisk", "mjuk"], ull: ["mjuk", "klassisk"], keramik: ["klassisk", "skandinavisk"], glas: ["minimalistisk", "skandinavisk"], terrakotta: ["mjuk", "klassisk"], metall: ["minimalistisk"] };
  const FEEL = { lugnt: ["minimalistisk", "skandinavisk"], varmt: ["mjuk", "klassisk"], luftigt: ["skandinavisk", "minimalistisk"], ombonat: ["mjuk"] };
  RQ.styleResult = (style, room) => {
    const st = RQ.STYLES[style];
    const picks = live(RQ.PRODUCTS).filter((p) => p.styles.includes(style) && (!room || p.rooms.includes(room))).sort((x, y) => (y.styles[0] === style) - (x.styles[0] === style)).slice(0, 8);
    // one swatch per named colour (several shades of white are one "Vit")
    const tones = picks.flatMap((p) => p.tone).filter((t, i, all) => all.findIndex((x) => toneName(x) === toneName(t)) === i).slice(0, 5);
    return `<div class="result reveal"><span class="eyebrow">Din stil</span><h2>${st.name}</h2><p class="lead" style="margin-top:.6rem">${st.text}</p>
      <div class="palette">${tones.map((t) => `<i style="background:${t}"><span>${esc(toneName(t))}</span></i>`).join("")}</div>
      <p class="small">Färgerna kommer från produkterna som passar stilen.</p></div>
      <div class="list-more"><h3 class="h3">Förslag ur sortimentet</h3>${RQ.grid(picks)}</div>`;
  };
  V.studioStyle = () => ({
    title: "Snabbval · Svep · RumIQ",
    html: `<header class="page-head wrap">${crumbs("Snabbval", ["Svep", "svep"])}<h1 class="h1">Fyra snabba val</h1><p class="lead">Ingen tid att svepa? Fyra val ger din stil, en färgpalett och förslag. Svaren hamnar i samma stilprofil som Svep.</p></header>
      <section class="wrap quiz" style="padding-bottom:5rem">
        <div class="q"><h2>1. Vilket rum tänker du på?</h2><div class="chips" data-q="room">${RQ.ROOMS.map((r) => `<button class="chip" type="button" data-v="${r.id}" aria-pressed="false">${esc(r.name)}</button>`).join("")}</div></div>
        <div class="q"><h2>2. Vilken bild känns mest som hemma?</h2><div class="imgopts" data-q="img">${Object.entries(RQ.STYLES).map(([k, s]) => `<button type="button" data-v="${k}" aria-pressed="false"><img src="${STYLE_IMG[k]}" srcset="${RQ.srcset(STYLE_IMG[k])}" sizes="(max-width: 640px) 45vw, 14rem" alt="${esc(s.name)} rum" loading="lazy"><span>${["Ljust och naturligt", "Rent och stilla", "Tidlöst och varmt", "Mjukt och ombonat"][Object.keys(RQ.STYLES).indexOf(k)]}</span></button>`).join("")}</div></div>
        <div class="q"><h2>3. Vilka material tycker du om? Välj gärna flera.</h2><div class="chips" data-q="mat" data-multi="1">${Object.keys(MATERIALS).map((m) => `<button class="chip" type="button" data-v="${m}" aria-pressed="false">${m[0].toUpperCase() + m.slice(1)}</button>`).join("")}</div></div>
        <div class="q"><h2>4. Hur vill du att rummet ska kännas?</h2><div class="chips" data-q="feel">${Object.keys(FEEL).map((f) => `<button class="chip" type="button" data-v="${f}" aria-pressed="false">${f[0].toUpperCase() + f.slice(1)}</button>`).join("")}</div></div>
        <button class="btn" type="button" id="styleGo">Visa min stil</button>
        <div id="styleOut" style="margin-top:2rem"></div>
      </section>`,
    mount(root) {
      const ans = { room: null, img: null, mat: [], feel: null };
      $$("[data-q]", root).forEach((g) => g.addEventListener("click", (e) => {
        const b = e.target.closest("[data-v]"); if (!b) return; const k = g.dataset.q;
        if (g.dataset.multi) { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); ans[k] = $$("[aria-pressed=true]", g).map((x) => x.dataset.v); }
        else { $$("[data-v]", g).forEach((x) => { x.setAttribute("aria-pressed", x === b); x.classList.toggle("dim", x !== b); }); ans[k] = b.dataset.v; }
      }));
      $("#styleGo", root).addEventListener("click", () => {
        if (!ans.img) { RQ.toast("Välj den bild som känns mest som hemma."); return; }
        const score = { skandinavisk: 0, minimalistisk: 0, klassisk: 0, mjuk: 0 };
        score[ans.img] += 3; ans.mat.forEach((m) => MATERIALS[m].forEach((s, i) => (score[s] += i ? 0.5 : 1))); (FEEL[ans.feel] || []).forEach((s, i) => (score[s] += i ? 0.5 : 1.5));
        const style = Object.entries(score).sort((a, b) => b[1] - a[1])[0][0];
        S.saveStyle({ style, room: ans.room, materials: ans.mat, feel: ans.feel, source: "quiz" });
        if (RQ.taste && RQ.taste.boost) RQ.taste.boost(style, 3);
        $("#styleOut", root).innerHTML = RQ.styleResult(style, ans.room) + `<div class="ctrl-row" style="margin-top:1.6rem"><a class="btn" href="#mitt-hem">Din stil är sparad. Se Mitt rum</a><a class="btn ghost" href="#studio-stylist">Fråga stylisten</a></div>`;
        RQ.watch(root); $("#styleOut", root).scrollIntoView({ behavior: "smooth", block: "start" });
      });
    },
  });

  /* ---------------------------------------------------------------- rule-based stylist + smart search */
  const LEX = {
    rooms: { vardagsrum: ["vardagsrum", "soffa", "soffan", "tv", "living", "lounge", "sofa", "couch"], sovrum: ["sovrum", "säng", "sängen", "nattduksbord", "bedroom", "bed", "bedside"], kok: ["kök", "köket", "bänk", "matplats", "middag", "frukost", "kitchen", "dining", "dinner", "breakfast", "worktop"], badrum: ["badrum", "dusch", "handfat", "badrummet", "bathroom", "shower", "sink"], hall: ["hall", "hallen", "entré", "ytterdörr", "hallway", "entrance", "entryway"], hemmakontor: ["kontor", "skrivbord", "jobba", "hemmakontor", "arbetsplats", "office", "desk", "work", "study"], uteliv: ["balkong", "ute", "trädgård", "uteplats", "terrass", "balcony", "outdoor", "outdoors", "garden", "patio", "terrace"] },
    needs: { ljus: ["ljus", "lampa", "lampor", "mörkt", "mörk", "läsa", "läs", "belysning", "kväll", "mysig", "mysigt", "mysigare", "stämning", "flyttar", "flytten", "light", "lamp", "lamps", "lighting", "dark", "reading", "read", "evening", "cosy", "cozy", "atmosphere", "cosier", "cozier", "moving"], forvaring: ["förvaring", "barnrum", "barnrummet", "rörigt", "stökigt", "ordning", "plats", "organisera", "sladdar", "kablar", "liten", "litet", "leksaker", "prylar", "grejer", "flyttar", "flytten", "storage", "messy", "cluttered", "tidy", "organise", "organize", "cables", "small", "toys", "stuff", "moving"], detaljer: ["kalt", "kallt", "kall", "tomt", "tråkigt", "personligt", "personlighet", "detaljer", "inredning", "fint", "färg", "mysig", "mysigt", "mysigare", "varmt", "varmare", "bare", "empty", "boring", "personal", "details", "decor", "colour", "color", "warm", "warmer"], rutiner: ["enklare", "vardagen", "vardagslivet", "morgon", "rutin", "praktiskt", "smidigt", "ladda", "easier", "everyday", "morning", "routine", "practical", "charge", "charging"] },
    cats: { "belysning-atmosfar": ["lampa", "lampor", "ljus", "belysning", "doftljus", "ljusstake", "ljusstakar", "lamp", "lamps", "light", "lighting", "candle", "candles", "candlestick"], "sovrum-komfort": ["pläd", "filt", "ull", "mjuk", "mjukt", "påslakan", "sängkläder", "örngott", "throw", "blanket", "wool", "soft", "bedding", "duvet"], "hem-inredning": ["kudde", "kuddar", "vas", "inredning", "gardin", "gardiner", "matta", "mattor", "cushion", "cushions", "vase", "decor", "curtain", "curtains", "rug"], "kok-matplats": ["burk", "burkar", "bräda", "skärbräda", "kök", "duka", "dukar", "dukning", "dukat", "dukade", "middag", "middagen", "middagsbord", "matbord", "bordet", "fest", "tallrik", "tallrikar", "skål", "skålar", "fat", "bestick", "servett", "servetter", "löpare", "bordslöpare", "duk", "tablett", "tabletter", "porslin", "jar", "jars", "board", "kitchen", "table", "dinner", "plate", "plates", "bowl", "bowls", "cutlery", "napkin", "napkins", "runner", "tablecloth", "placemat", "placemats"], "forvaring-organisering": ["korg", "låda", "förvaring", "basket", "box", "storage"], "badrum-valmaende": ["handduk", "handdukar", "tvål", "badrum", "towel", "towels", "soap", "bathroom"], "tavlor-vaggar": ["tavla", "tavlor", "affisch", "affischer", "poster", "konst", "vägg", "väggen", "ram", "art", "print", "wall", "frame"], uteliv: ["kruka", "växt", "ute", "balkong", "pot", "plant", "plants", "balcony"] },
    styles: { skandinavisk: ["skandinavisk", "nordisk", "ljust", "naturligt", "scandinavian", "nordic", "natural"], minimalistisk: ["minimalistisk", "enkelt", "rent", "avskalat", "lugnt", "minimalist", "minimal", "simple", "clean", "calm", "japandi", "modern", "modernt", "stilrent", "industriell", "industrial"], klassisk: ["klassisk", "tidlös", "classic", "timeless", "lantlig", "lantligt", "rustik", "rustikt", "country", "vintage"], mjuk: ["hygge", "boho", "mysig", "mysigt", "mysigare", "ombonat", "mjukt", "varmt", "varmare", "cosy", "cozy", "cosier", "cozier", "soft", "warm"] },
    colors: { "#A9B39A": ["grön", "salvia", "green", "sage"], "#9E9890": ["grå", "grått", "gråa", "grey", "gray"], "#F2EFE9": ["vit", "vitt", "white"], "#3A3936": ["grafit", "svart", "graphite", "black"], "#B8714A": ["terrakotta", "rost", "terracotta", "rust"], "#D8C6A8": ["beige", "havre", "sand", "oat"], "#B88A5A": ["ek", "trä", "oak", "wood", "wooden"] },
  };
  // every word the rules know, to catch small typos ("lmpa" is read as "lampa")
  const VOCAB = [...new Set(Object.values(LEX).flatMap((m) => Object.values(m).flat()).filter((w) => w.length >= 4 && !w.includes(" ")))];
  const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : 9); return d[a.length][b.length]; };
  const nameWords = (p) => S.norm(p.name).split(/[^a-zåäö]+/).filter((w) => w.length >= 4 || /^(vas|duk|fat|ram|låg)$/.test(w));
  // the English name names it too ("candle", "curtains"), word for word: no loose endings across languages ("handle" is not "candle")
  const enWords = (p) => S.norm(p.en || "").split(/[^a-z]+/).filter((w) => w.length >= 3 && !/^(and|with|table|the)$/.test(w));
  const sameEnd = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
  const sameStart = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
  // "lampa" names "Glob bordslampa", "matta" names "Strand jutematta", "kudde" names "Lin kuddfodral"
  const stem = (w) => { const s = w.replace(/(?:erna|arna|orna|er|ar|or)$/, ""); return s.length >= 4 && s !== w ? s : null; }; // "gardiner" is "gardin"
  /* "kudden" is "kudde" and "påslakanet" is "påslakan": both ways of taking the ending off are tried */
  const bare = (w) => ["en", "et", "n"].filter((e) => w.endsWith(e) && w.length - e.length >= 3).map((e) => w.slice(0, -e.length));
  /* In the real range a name is often "what it is" and a name of its own: Kruka Gård, Doftljus Kväll. The kind is understood in any form; the name
     only as it is written, so that a garden (trädgård) is not the pot Gård */
  const KIND = /lamp|pendel|ljus|stake|lykta|kudd|fodral|pläd|filt|täcke|kast|lakan|kläder|örngott|gott|affisch|tavla|poster|print|ram|korg|låda|lådor|box|förvar|kruk|matt|gardin|handduk|duk|burk|vas|spegel|hylla|krok|häng|galge|pump|tvål|bräd|brick|tallrik|assiett|skål|fat|bestick|servett|tablett|löpare|mugg|kopp|glas|karaff|kanna|klocka|stol|bord|soffa|pall|puff|säng|bänk|fåtölj|skåp|byrå|ställ|organis|kabel|skulptur|figur|doft|set|pack/;
  const givenName = (n) => !!RQ.CATALOG && !KIND.test(n);
  const namesIt = (p, w) => nameWords(p).some((n) => (givenName(n) ? n === w || n + "s" === w : w.length === 3 ? n.endsWith(w) : n.length === 3 ? new RegExp("^" + n + "(?:en|et|er|or|ar|erna|arna|orna)$").test(w) || w.endsWith(n) && w.length > 5 && !/^hand/.test(w) : bare(w).some((b) => n.endsWith(b)) || n.includes(w) || w.includes(n) || (stem(w) && n.includes(stem(w))) || ((sameEnd(n, w) >= 5 || S._sing(w).some((x) => { const k = sameEnd(n, x); return k >= 5 && KIND.test(x.slice(-k)); })) && !/ning(?:en|ar)?$/.test(w)) || (sameStart(n, w) >= 4 && Math.min(n.length, w.length) <= sameStart(n, w) + 2))) || enWords(p).some((n) => n === w || n === w.replace(/(?:es|s)$/, "") || n + "s" === w);
  /* the thing itself, not a relative of it: "golvlampor" is Golvlampa Nord, not a ceiling lamp */
  const exactly = (p, w) => { const f = [...new Set([w, ...bare(w), ...S._sing(w)])].filter((x) => x.length >= 3); return nameWords(p).some((n) => !givenName(n) && f.some((x) => n === x || n.endsWith(x) || S._sing(n).includes(x))); };
  const sharper = (l, ws) => { const e = l.filter((p) => ws.some((w) => exactly(p, w))); return e.length ? e : l; };
  RQ.namesIt = namesIt;
  /* a name of its own that is also an everyday word ("Kväll", "Sten"): it is the product when it is written as a name, or stands with little else */
  const plainWord = /^(kväll|kvällen|morgon|natt|dag|sten|skog|hav|strand|sol|måne|moln|regn|snö|vind|äng|berg|gård|park|stad|sommar|höst|vinter|vår|stilla|lugn|mjuk|rund|natur|jord|sand|ler|våg|ros|dis|lön|ask|björk|eld|glöd|salt|vit|svart|grå|grön|blå)$/;
  /* the English name's two words side by side ("floor lamp"): what was written, else null */
  const pairIn = (p, t) => { const w = S.norm(p.en || "").split(/[^a-z]+/).filter(Boolean); for (let i = 1; i < w.length; i++) if (w[i].length >= 3 && w[i - 1].length >= 3) { const k = `${w[i - 1]} ${w[i]}`; if (t.includes(` ${k} `) || t.includes(` ${k}s `)) return k; } return null; };
  const asName = (w, text) => { if (!RQ.CATALOG || !plainWord.test(w)) return true; const l = String(text).trim().split(/\s+/), i = l.findIndex((x) => S.norm(x).replace(/[^a-zåäöé]/g, "") === w); return l.length <= 3 || (i > 0 && /^[A-ZÅÄÖ]/.test(l[i])); };
  const subseq = (a, b) => { let i = 0; for (const c of b) if (c === a[i]) i++; return i === a.length; }; // a inside b, in order
  const SMALL = new Set(["något", "någon", "några", "till", "från", "under", "över", "inte", "utan", "eller", "också", "bara", "lite", "mycket", "mest", "helst", "gärna", "vill", "skulle", "behöver", "söker", "letar", "efter", "finns", "har", "med", "och", "för", "som", "den", "det", "min", "mitt", "mina", "vår", "vårt", "kronor", "present", "saker", "sak", "rum", "rummet", "hemma", "hem", "bra", "fin", "fint", "snygg", "snyggt", "passar", "högst", "max", "billig", "billigt", "ungefär", "att", "jag", "kan", "ska", "vad", "hur", "var", "nya", "nytt", "stor", "små", "mer", "ett", "två", "tre", "vid", "ute", "inne", "hej", "hallå", "tack", "känns", "blir", "göra", "får", "ser", "litet", "liten", "någonting", "ont", "tid", "mig", "dig", "sig", "oss", "nog", "allt", "alla", "där", "här", "när", "nån", "fler", "dem", "sin", "sitt", "era", "ert", "gör",
    // English words that must stay themselves ("have" is not "havre", "tables" not "cables")
    "have", "has", "you", "your", "the", "and", "for", "with", "what", "which", "how", "does", "something", "anything", "some", "any", "there", "this", "that", "these", "those", "sell", "need", "want", "looking", "good", "best", "nice", "get", "make", "from", "about", "into", "goes", "tips", "would", "should", "could", "can", "will", "much", "many", "more", "less", "give", "between", "difference", "cheap", "cheapest", "help", "ideas", "idea", "room", "rooms", "home", "house", "flat", "apartment", "it's", "i'm", "don't", "dont", "really", "very", "just", "like", "love", "make", "makes", "feel", "feels", "looks", "look", "where", "when", "kids", "children", "child", "dog", "dogs", "cat", "cats", "pet", "pets", "rent", "rented", "renting", "rental", "student", "budget", "mum", "mom", "dad", "friend", "friends", "girlfriend", "boyfriend", "wife", "husband", "partner", "colleague"]);
  const OCC = { inflyttning: ["inflyttning", "flyttar", "housewarming", "moving"], fodelsedag: ["födelsedag", "årsdag", "fyller", "kalas", "birthday"], jul: ["jul", "julklapp", "julklappar", "christmas"], tack: ["tack för", "tacka", "värdinna", "thank", "host"] };
  /* "under hundralappen", "max femhundra": the price in words */
  RQ.priceWords = (s) => String(s || "").replace(/(under|max|högst|för|på|runt|omkring)(\s+(?:en|ett))?\s+(tjugo|trettio|fyrtio|femtio|sextio|sjuttio|åttio|nittio|tvåhundra|trehundra|fyrahundra|femhundra|sexhundra|sjuhundra|åttahundra|niohundra|hundra|tvåtusen|tretusen|femtusen|tusen)(?:\s*lapp\S*|lapp\S*)?(?=[\s.,!?]|$)/gi, (m, a, b, w) => `${a} ${{ tjugo: 20, trettio: 30, fyrtio: 40, femtio: 50, sextio: 60, sjuttio: 70, åttio: 80, nittio: 90, hundra: 100, tvåhundra: 200, trehundra: 300, fyrahundra: 400, femhundra: 500, sexhundra: 600, sjuhundra: 700, åttahundra: 800, niohundra: 900, tusen: 1000, tvåtusen: 2000, tretusen: 3000, femtusen: 5000 }[w.toLowerCase()]} kr`);
  RQ.parseNeed = (text) => {
    text = RQ.priceWords(text);
    const fixed = [];
    const words = S.norm(text).replace(/[.,!?;:()"]/g, " ").split(/\s+/).filter(Boolean).map((w) => {
      if (w.length < 4 || /\d/.test(w) || SMALL.has(w) || VOCAB.includes(w) || VOCAB.some((v) => v.length >= 4 && w.includes(v))) return w;
      if (RQ.PRODUCTS.some((p) => namesIt(p, w)) || NOTSOLD.some((e) => e.w.includes(w)) || KEEP.has(w)) return w;
      // short words only when a letter is missing or two have swapped places ("lmpa"), never one letter for another ("kall" is not "hall")
      const near = VOCAB.map((v) => [v, lev(w, v)]).filter((x) => (w.length >= 8 ? x[1] <= 2 : w.length >= 6 ? x[1] <= 1 : x[1] === 1 && (subseq(w, x[0]) || [...w].sort().join("") === [...x[0]].sort().join("")))).sort((a, b) => a[1] - b[1])[0];
      if (near) { fixed.push([w, near[0]]); return near[0]; }
      return w;
    });
    const t = " " + words.join(" ") + " ";
    const hit = (list) => list.some((w) => (w.length <= 3 ? new RegExp(" " + w + "(?:en|et|ar|er|a|n|s)? ").test(t) : t.includes(" " + w) || (w.length >= 4 && t.includes(w))));
    const pick = (map) => Object.keys(map).filter((k) => hit(map[k]));
    const priceM = t.match(/(?:under|max|högst|mindre än|budget|below|less than|up to)\s*(\d[\d\s]{1,6})/) || t.match(/(\d[\d\s]{1,6})\s*(?:kr|kronor|:-|sek)/);
    const named = words.filter((w) => asName(w, text) && w.length >= 3 && !SMALL.has(w) && !/\d/.test(w) && !/^(ljus|ljuset|ljust|ljusa|light|lights)$/.test(w));
    const occ = Object.keys(OCC).filter((k) => hit(OCC[k]));
    const needs = pick(LEX.needs).filter((k) => k !== "ljus" || hit(LEX.needs.ljus.filter((w) => w !== "ljus")) || / ljus(?:et|en)? /.test(t)); // "ljust golv" is a colour, not a lamp
    // "mjukt till soffan" is soft, not bedding: the bedroom category only when bedding or the bedroom is named
    const cats = pick(LEX.cats).filter((k) => k !== "sovrum-komfort" || hit(LEX.cats[k].filter((w) => !/^(mjuk|mjukt|soft)$/.test(w))) || !pick(LEX.rooms).some((r) => r !== "sovrum"))
      /* "ljus till badrummet": the bathroom is where, light is what. The towels' category only when nothing else is asked for */
      .filter((k, i, l) => k !== "badrum-valmaende" || l.length < 2 || hit(LEX.cats[k].filter((w) => !/^(badrum|bathroom)$/.test(w))));
    return { rooms: pick(LEX.rooms), needs, cats, styles: pick(LEX.styles), colors: pick(LEX.colors), max: priceM ? parseInt(priceM[1].replace(/\s/g, ""), 10) : null, gift: hit(["present", "presenter", "ge bort", "inflyttning", "värdinna", "födelsedag", "årsdag", "julklapp", "julklappar", "syster", "systern", "bror", "brorsan", "mamma", "pappa", "mormor", "farmor", "morfar", "farfar", "svärmor", "svärfar", "kompis", "kollega", "väninna", "sister", "brother", "mum", "mom", "dad", "mother", "father", "grandma", "grandpa", "friend", "colleague", "gift", "gifts", "housewarming", "host", "birthday"]) || /(?:^| )ge (?:min|mitt|mina|till|henne|honom|dem|en|ett) /.test(t) || occ.includes("fodelsedag") || occ.includes("jul"), occ, named, fixed, words };
  };
  RQ.rank = (q, max) => {
    const all = RQ.PRODUCTS.filter((p) => priceOk(p, max || q.max) && (!S.isSoldOut(p) || (q.named || []).some((w) => namesIt(p, w)))).map((p) => { /* sold out: only when it is what you asked about, and last */
      let s = 0; const why = [];
      if ((q.named || []).some((w) => namesIt(p, w))) { s += 6; why.push("det du nämnde"); } // the thing itself beats everything that only suits
      q.rooms.forEach((r) => { if (p.rooms.includes(r)) { s += 3; why.push(r === "uteliv" ? "passar på uteplatsen" : "passar i " + (RQ.roomById(r).the || RQ.roomById(r).name.toLowerCase())); } });
      q.cats.forEach((c) => { if (p.cat === c) { s += 4; why.push(RQ.catById(c).name.toLowerCase()); } });
      q.needs.forEach((n) => { if (p.needs.includes(n)) { s += 2; why.push(RQ.NEEDS[n].toLowerCase()); } });
      q.styles.forEach((st) => { if (p.styles.includes(st)) { s += 1.5; why.push(RQ.STYLES[st].name.toLowerCase() + " stil"); } });
      q.colors.forEach((c) => { if (p.tone.some((t) => dist(hex2rgb(t), hex2rgb(c)) < 60)) { s += 2; why.push("färgen " + toneName(c).toLowerCase()); } }); // which colour, not only "färgen"
      if (q.gift && p.gift.length) { s += 2; why.push("bra present"); }
      if (q.gift && (q.occ || []).some((o) => (p.occ || []).includes(o))) s += 1; // a birthday gift before one that suits any day
      return { p, s, why: [...new Set(why)] };
    }).filter((x) => x.s > 0).sort((a, b) => S.isSoldOut(a.p) - S.isSoldOut(b.p) || b.s - a.s || P0(a.p) - P0(b.p));
    // weak hits (one loose colour match next to something that fits in three ways) are left out
    const top = Math.max(0, ...all.map((x) => x.s));
    return all.filter((x) => x.s >= top * 0.4);
  };

  const ADVICE = {
    ljus: "Börja med ljuset. Släck taklampan på kvällen och arbeta med två eller tre lampor på olika höjd, med varmvitt ljus runt 2 700 K. En lampa med opal- eller textilskärm sprider ljuset mjukt utan att blända.",
    forvaring: "Ge varje sak en fast plats. Korgar och lådor med mjuka material gör att förvaringen kan stå framme utan att det ser rörigt ut, och tio saker i en korg ser ut som en.",
    detaljer: "Lägg till textur i stället för fler saker: en pläd i ull, kuddar i lin och något i keramik. Tre olika ytor i ett rum, något slätt, något vävt och något mjukt, gör det varmare direkt.",
    rutiner: "Gör det du gör varje dag enklare: en fast plats för laddningen, saker du använder ofta inom räckhåll och samma material i det som står framme.",
  };
  const ROOM_ADVICE = { hall: "En låda per person i hallen gör morgonen lugnare. En liten lampa som alltid är tänd gör hallen välkomnande även en mörk vinterkväll.", kok: "Ställ fram det du använder dagligen och ställ undan resten. Samma material på lock och brädor gör bänken lugnare.", badrum: "Häll över tvålen i en pump i stengods och välj två handdukstoner som går ihop, till exempel vit och sand.", hemmakontor: "Dölj grenuttaget och ge telefonen en egen plats. Det tar bort det mesta av röran.", sovrum: "Ett lågt, varmt ljus vid sängen och lådor med lock gör sovrummet lugnt även när det inte är städat.", uteliv: "En sladdlös lampa kan följa med ut på kvällen, och terrakotta passar växter som vill torka upp mellan vattningarna.", vardagsrum: "Flytta in möblerna lite från väggarna, tänd lampor på olika höjd och låt en pläd binda ihop soffan med resten av rummet." };
  // questions about buying, not about decorating: the answer is the shop's own fixed facts (config.js) and the page, never products
  const helpFacts = {
    frakt: (cost) => { const F = RQ.facts || {}, time = F.minDays ? `Målet är ${F.minDays}–${F.maxDays} arbetsdagar. Varje produktsida visar vilka datum paketet beräknas komma.` : "Leveranstiden visas innan du betalar.", price = `Hämta hos ombud eller i paketskåp kostar ${F.pickup} kr och hemleverans ${F.home} kr.${F.freeFrom ? ` Handlar du för ${F.freeFrom} kr eller mer är frakten till ombud och paketskåp fri.` : ""} Du ser fraktkostnaden i kassan innan du betalar.`; const day = RQ.delivery ? RQ.delivery.today() : ""; return cost ? [price, time] : [time, day, price].filter(Boolean); }, // what it costs first when that is the question
    returer: () => [S.returnsLine(), "Hur du gör, steg för steg, står här:"],
    betalning: () => { const m = ((window.RQ_CONFIG || {}).payments || []); return [m.length ? `Du kan betala med ${m.join(", ")}.` : "Vilka betalsätt som finns ser du i kassan innan du betalar.", "Betalningen sker i Shopifys kassa. Vi ser eller sparar aldrig dina fullständiga kortuppgifter."]; },
    spara: () => ["Med ordernumret och din e-post ser du var beställningen är."],
    kontakt: () => ["Det där hjälper kundservice dig bäst med. Skriv till oss så svarar vi så snart vi kan."],
  };
  const HELP = [
    [["retur", "returnera", "ångra", "ångerrätt", "öppet köp", "skicka tillbaka", "pengarna tillbaka", "return", "refund", "send back", "exchange"], "returer", "Returer & återbetalning", "returer"],
    [["frakt", "leverans", "levereras", "leverera", "fraktkostnad", "paketet", "skickar ni", "shipping", "delivery", "deliver"], "frakt", "Frakt & leverans", "frakt"],
    [["betala", "betalning", "betalar", "klarna", "swish", "faktura", "delbetal", "pay", "payment", "invoice"], "betalning", "Betalning", "betalning"],
    [["min beställning", "min order", "spåra", "ordernummer", "track", "my order"], "spara-order", "Spåra min beställning", "spara"],
    [["kundservice", "kundtjänst", "reklamation", "reklamera", "garanti", "trasig", "kontakta", "customer service", "broken", "warranty", "complaint"], "kontakt", "Kontakt", "kontakt"],
  ];
  // work the shop does not do: say so before suggesting things that suit the room
  const CRAFT = ["måla", "målar", "målarfärg", "tapet", "tapetsera", "renovera", "renovering", "kakla", "snickra", "bygga", "elektriker", "paint", "wallpaper", "renovate"];
  /* colours: the shop's tones as families (havre and sand are one), what goes with each, and the words for them */
  const FAMILY = { havre: "beige", sand: "beige" };
  /* a clear red, blue, yellow or pink is not one of our eight tones: it is read off its hue */
  const strong = (hex) => { const [h, s, l] = toHsl(hex2rgb(hex)); if (s < 0.22 || l < 0.18 || l > 0.86) return ""; return h >= 190 && h <= 255 ? "bla" : h > 255 && h <= 320 ? "lila" : (h > 338 || h <= 9) && s > 0.35 ? (l > 0.68 ? "rosa" : "rod") : h >= 44 && h <= 64 && s > 0.6 && l < 0.75 ? "gul" : h >= 165 && h < 190 ? "turkos" : ""; };
  const fam = (hex) => { const x = strong(hex); if (x) return x; const c = hex2rgb(hex), t = RQ.TONES.reduce((b, y) => (dist(hex2rgb(y.hex), c) < dist(hex2rgb(b.hex), c) ? y : b)); return FAMILY[t.id] || t.id; };
  /* the colour in words: the name of a variant ("Ljusgrå", "Havre") or a word in the product's name */
  const wordFam = (s) => { const ws = S.norm(s).split(/[^a-zåäöé]+/).filter(Boolean); return Object.keys(COLOR_WORDS).filter((k) => COLOR_WORDS[k].some((c) => ws.some((w) => w === c || (c.length >= 3 && w.length > c.length && w.endsWith(c) && /^(ljus|mörk|varm|kall|natur|dov|mellan|off)/.test(w))))); };
  /* one variant's own colour: its name first, then its dot */
  const varFam = (p, i) => { const w = wordFam((p.variants || [])[i] || ""); if (w.length) return w; const d = S.dot(p, i); return d ? [fam(d)] : []; };
  const wood = (p) => !RQ.CATALOG || /(^|[^a-zåäö])(ek|trä|bok|björk|valnöt|teak|furu|akacia|bambu|rotting)/.test(S.norm(p.material + " " + p.name));
  const colorsOf = (p) => colorsOf0(p).map((k) => (k === "ek" && !wood(p) ? "brun" : k)); /* a brown thing is "i ek" only when it is made of wood */
  const colorsOf0 = (p) => (S.several(p) && S.kind(p) === "farg" ? [...new Set(p.variants.flatMap((v, i) => varFam(p, i)))] : [...new Set([...p.tone.map(fam), ...wordFam(p.name)])]);
  const COLOR_WORDS = { salvia: ["grön", "gröna", "grönt", "salvia", "green", "sage"], gra: ["grå", "grått", "gråa", "grey", "gray"], vit: ["vit", "vitt", "vita", "white"], grafit: ["grafit", "svart", "svarta", "black", "graphite"], terrakotta: ["terrakotta", "rost", "rostrött", "terracotta", "rust"], beige: ["beige", "havre", "sand", "oat"], ek: ["ek", "trä", "oak", "wood", "wooden"] };
  const COLOR_GOES = {
    gra: ["Grått blir varmare med havre, sand och ek. Vill du ha mer liv är salvia eller terrakotta en fin kontrast.", ["beige", "ek", "salvia", "terrakotta"]],
    salvia: ["Salvia går fint ihop med havre, vitt och ek. Terrakotta ger en varm kontrast.", ["beige", "vit", "ek", "terrakotta"]],
    vit: ["Vitt blir mjukare med havre och sand, och ek eller terrakotta gör det varmt.", ["beige", "ek", "terrakotta"]],
    grafit: ["Svart och grafit lyfts av ljusa naturtoner som havre, vitt och ek.", ["beige", "vit", "ek"]],
    terrakotta: ["Terrakotta passar med salvia, havre och ek. Håll resten lugnt så att färgen får ta plats.", ["salvia", "beige", "ek"]],
    beige: ["Havre och sand är en lugn bas. Ge dem liv med salvia eller terrakotta och lite ek.", ["salvia", "terrakotta", "ek"]],
    ek: ["Ek passar med vitt, havre och salvia. Grafit ger en skarp kontrast.", ["vit", "beige", "salvia", "grafit"]],
  };
  /* "Vårt gröna heter salvia" is said while something we sell is called that */
  const toneSold = (k) => !RQ.CATALOG || RQ.PRODUCTS.some((p) => S.norm(p.name + " " + (p.variants || []).join(" ")).includes(k));
  const COLOR_SAY = { salvia: "Vårt gröna heter salvia.", grafit: "Vårt svarta heter grafit." };
  // colours the shop does not have: said plainly, with the nearest tone when there is one; as the room's base they still get advice
  Object.assign(COLOR_WORDS, { rod: ["röd", "rött", "röda", "red"], bla: ["blå", "blått", "blåa", "blue", "navy"], gul: ["gul", "gult", "gula", "yellow"], rosa: ["rosa", "pink"], lila: ["lila", "purple"], brun: ["brun", "brunt", "bruna", "brown"], orange: ["orange", "orangea"], turkos: ["turkos", "turkost", "turkosa", "turquoise"] });
  Object.assign(COLOR_GOES, {
    rod: ["Rött blir lugnare med havre, vitt och ek.", ["beige", "vit", "ek"]],
    bla: ["Blått går fint med havre, vitt och ek, och terrakotta ger en varm kontrast.", ["beige", "vit", "ek", "terrakotta"]],
    gul: ["Gult blir mjukare med vitt, havre och ek.", ["vit", "beige", "ek"]],
    rosa: ["Rosa passar med havre, vitt och salvia.", ["beige", "vit", "salvia"]],
    lila: ["Lila blir lugnt med vitt, grått och ljust trä.", ["vit", "gra", "ek"]],
    brun: ["Brunt går fint med havre, vitt och salvia.", ["beige", "vit", "salvia"]],
    orange: ["Orange lyfts av vitt, havre och ek.", ["vit", "beige", "ek"]],
    turkos: ["Turkos blir lugnare med vitt, sand och ek.", ["vit", "beige", "ek"]],
  });
  const MISSING = { rod: ["Rött har vi inte i sortimentet just nu, men terrakotta ligger närmast.", ["terrakotta"]], bla: ["Blått har vi inte i sortimentet just nu, men det här går fint till.", ["beige", "ek"]], gul: ["Gult har vi inte i sortimentet just nu, men det här går fint till.", ["beige", "ek"]], rosa: ["Rosa har vi inte i sortimentet just nu, men terrakotta ligger närmast.", ["terrakotta"]],
    lila: ["Lila har vi inte i sortimentet just nu, men det här går fint till.", ["vit", "gra"]], brun: ["Brunt har vi inte i sortimentet just nu, men ek ligger närmast.", ["ek"]], orange: ["Orange har vi inte i sortimentet just nu, men terrakotta ligger närmast.", ["terrakotta"]], turkos: ["Turkost har vi inte i sortimentet just nu, men salvia ligger närmast.", ["salvia"]] };
  /* true until something in the range has the colour */
  const lacks = (k) => !!MISSING[k] && !RQ.PRODUCTS.some((p) => colorsOf(p).includes(k));
  const COLOR_ASK = ["färg", "färger", "färgen", "färgerna", "kulör", "colour", "colours", "color", "colors"];
  // a colour right before something the shop does not sell ("grå soffa", "gröna väggar") is the room's base, not what you want to buy
  const BASE = ["soffa", "soffan", "soffor", "vägg", "väggen", "väggar", "väggarna", "golv", "golvet", "säng", "sängen", "stol", "stolar", "bord", "bordet", "fåtölj", "fåtöljen", "kök", "köket", "kakel", "kaklet", "klinker", "sofa", "tiles", "tile", "tiling", "couch", "wall", "walls", "floor", "bed", "chair", "chairs", "table", "armchair", "kitchen", "cabinets"];
  const LAMP = /^(lampa|lampan|lampor|lamporna|bordslampa|golvlampa|taklampa|nattlampa|läslampa|lamp|lamps|mörkt|mörk|dark)$/; // too dark means a lamp, not a candle
  // also the room's base: "köket känns vitt" (said about the room) and "ekgolv" (one word)
  const SAYS = /^(är|känns|ser|blir|is|feels|looks|are)$/;
  const colorIn = (words) => { const found = []; words.forEach((w, i) => Object.entries(COLOR_WORDS).forEach(([k, list]) => { const glued = list.some((c) => c.length >= 2 && w.startsWith(c) && BASE.includes(w.slice(c.length))); if ((list.includes(w) || glued) && !found.some((f) => f.k === k)) found.push({ k, base: glued || (!/^(i|in|av|of)$/.test(words[i - 1] || "") && (BASE.includes(words[i + 1] || "") || BASE.includes(words[i + 2] || "") || words.slice(Math.max(0, i - 3), i).some((x) => SAYS.test(x)))) }); })); return found; };
  // furniture the shop does not sell, when you ask for it ("jag vill ha en soffa", "har ni soffor"), not when it is what you decorate around
  const FURN = /(?:^| )(?:vill ha|söker|letar efter|har ni|säljer ni|köpa|behöver|want|looking for|do you have|do you sell|buy|need)(?: (?:en|ett|nya?|nytt|a|an|some|new))? (?:soffa|soffor|stol|stolar|bord|säng|sängar|fåtölj|fåtöljer|hylla|hyllor|byrå|möbler|sofa|sofas|couch|chair|chairs|table|tables|bed|beds|armchair|shelf|furniture) /;
  const LISTQ = /^ ?(?:visa|visa mig|show|show me|vilka|vad har ni|what .* do you have|which .* do you have|jag vill (?:köpa|ha)|jag söker|jag letar efter|i want|i am looking for) /;
  const HAVE = /^ ?(?:har ni|finns det|säljer ni|do you have|do you sell|have you got) /;
  // things the shop does not sell. Asked for ("har ni soffbord?", "do you have coffee tables?"): a plain no and what we do have for it.
  // Named as the place ("något till soffbordet"): what suits it, when nothing else in the question says more
  const NOTSOLD = [
    { w: ["soffbord", "soffbordet", "soffborden", "coffee table", "coffee tables"], say: "Soffbord har vi inte. Vi säljer inga möbler, bara inredning och detaljer.", on: "På soffbordet passar till exempel:", h: ["sand-keramikvas", "glod-doftljus-keramik", "stilla-ljusstake-massing-2-pack"] },
    { w: ["soffa", "soffan", "soffor", "sofa", "sofas", "couch", "couches"], say: "Soffor har vi inte. Vi säljer inga möbler, bara inredning och textilier.", on: "Till soffan passar:", h: ["lin-kuddfodral", "plad-ullblandning-havre", "strand-jutematta"] },
    { w: ["matbord", "matbordet", "köksbord", "köksbordet", "bord", "bordet", "dining table", "dining tables", "kitchen table", "table", "tables"], say: "Bord har vi inte. Vi säljer inga möbler, bara det som står på dem.", on: "Till bordet passar:", h: ["stilla-ljusstake-massing-2-pack", "sand-keramikvas", "skarbrada-ek-med-handtag"] },
    { w: ["fåtölj", "fåtöljen", "fåtöljer", "stol", "stolen", "stolar", "armchair", "armchairs", "chair", "chairs"], say: "Stolar och fåtöljer har vi inte. Vi säljer inga möbler.", on: "Till läshörnan passar:", h: ["lysa-keramiklampa", "plad-ullblandning-havre", "lin-kuddfodral"] },
    { w: ["säng", "sängen", "sängar", "madrass", "madrasser", "bed", "beds", "mattress", "mattresses"], say: "Sängar och madrasser har vi inte. Vi säljer inga möbler.", on: "Till sängen har vi:", h: ["vila-paslakanset-linne", "plad-ullblandning-havre", "svamp-uppladdningsbar-lampa"] },
    { w: ["hylla", "hyllan", "hyllor", "bokhylla", "bokhyllor", "byrå", "byrån", "byråer", "garderob", "garderober", "skåp", "shelf", "shelves", "bookcase", "bookcases", "bookshelf", "dresser", "wardrobe", "wardrobes", "cabinet", "cabinets"], say: "Hyllor och skåp har vi inte. Vi säljer inga möbler.", on: "För ordningen har vi:", h: ["flatad-forvaringskorg", "forvaringslada-filt", "forradsburkar-glas-ek-3-pack"] },
    { w: ["tv-bänk", "tv-bänken", "tvbänk", "tv bänk", "skänk", "skänken", "sideboard", "tv-bench", "tv bench", "tv unit", "tv stand", "media unit"], say: "Tv-bänkar och skänkar har vi inte. Vi säljer inga möbler.", on: "Ovanpå och bredvid passar:", h: ["glob-bordslampa-opalglas", "sand-keramikvas", "flatad-forvaringskorg"] },
    { w: ["skrivbord", "skrivbordet", "desk", "desks"], say: "Skrivbord har vi inte. Vi säljer inga möbler.", on: "På skrivbordet passar:", h: ["skrivbordsorganisator-ek", "svamp-uppladdningsbar-lampa", "affisch-linje-ekram"] },
    { w: ["spegel", "speglar", "mirror", "mirrors"], say: "Speglar har vi inte just nu.", on: "För väggen har vi:", h: ["affisch-horisont-ekram", "affisch-linje-ekram"] },
    { w: ["taklampa", "taklampor", "pendel", "pendlar", "pendellampa", "golvlampa", "golvlampor", "ceiling lamp", "ceiling lamps", "ceiling light", "pendant", "floor lamp", "floor lamps"], say: "Tak- och golvlampor har vi inte just nu, bara bordslampor och en sladdlös lampa.", on: "Det här ligger närmast:", h: ["lysa-keramiklampa", "glob-bordslampa-opalglas", "svamp-uppladdningsbar-lampa"] },
    { w: ["växt", "växter", "blommor", "plant", "plants", "flowers"], say: "Växter och blommor säljer vi inte, men krukan och vasen har vi.", on: "", h: ["terrakottakruka-rafflad", "sand-keramikvas"] },
    { w: ["glas", "dricksglas", "vinglas", "vattenglas", "kopp", "koppar", "kaffekoppar", "mugg", "muggar", "karaff", "karaffer", "glasses", "drinking glasses", "wine glasses", "mug", "mugs", "cup", "cups", "carafe"], say: "Glas, koppar och muggar har vi inte. Till dukningen har vi tallrikar och skålar i stengods, bestick och linne.", on: "Till ett dukat bord:", h: ["sten-mattallrik", "linje-bestick", "lin-servett"] },
    { w: ["kastrull", "kastruller", "stekpanna", "stekpannor", "gryta", "grytor", "kniv", "knivar", "pots", "pans", "knives"], say: "Kastruller, pannor och knivar har vi inte. I köket har vi det som får stå framme och det som dukar bordet.", on: "Till köket och bordet:", h: ["skarbrada-ek-med-handtag", "forradsburkar-glas-ek-3-pack", "sten-serveringsfat"] },
    { w: ["leksaker", "toys"], say: "Leksaker säljer vi inte.", on: "Att samla dem i passar:", h: ["flatad-forvaringskorg", "forvaringslada-filt"] },
    { w: ["badrumsmatta", "badrumsmattor", "duschdraperi", "duschdraperier", "bath mat", "shower curtain"], say: "Badrumsmattor och duschdraperier har vi inte.", on: "Till badrummet har vi:", h: ["vaffelhandduk-bomull", "tvalpump-stengods", "flatad-forvaringskorg"] },
    { w: ["ljusslinga", "ljusslingor", "fairy lights", "string lights"], say: "Ljusslingor har vi inte.", on: "För stämningen har vi:", h: ["svamp-uppladdningsbar-lampa", "glod-doftljus-keramik", "stilla-ljusstake-massing-2-pack"] },
  ];
  const ASKFOR = /(?:^| )(?:har ni|finns det|säljer ni|vill ha|söker|letar efter|köpa|behöver|do you have|do you sell|have you got|have you any|any|i want|want|looking for|buy|need) /;
  const PLACE = /^(till|på|vid|i|under|bredvid|för|ovanför|över|runt|kring|framför|on|for|to|by|next|beside|near|in|at|above|around|over|under|behind)$/, FILL = /^(min|mitt|mina|vår|vårt|en|ett|den|det|grå|vit|svart|stora|lilla|nya|gamla|my|our|the|a|an|new|old|grey|gray|white|black|big|small)$/;
  // where a not-sold thing is named: asked for, or the place you decorate
  /* The real range. A thing it does sell leaves the list; "Vi säljer inga möbler" is said only while it is so; what the example range had instead
     is not promised; and the tips are things it has now, never one that is sold out */
  const NO_FURN = / Vi säljer inga möbler[^.]*\./;
  const kindIs = (p, w) => S.norm(p.name).replace(/ (?:i|av|med|till|för) .*$/, "").split(/[^a-zåäö0-9-]+/).some((x) => x === w || x.endsWith(w));
  const sells = (w) => w.length > 3 && RQ.PRODUCTS.some((p) => kindIs(p, w));
  const FURNITURE = ["bord", "soffa", "stol", "fåtölj", "säng", "byrå", "skåp", "bokhylla", "bänk", "pall", "puff", "sideboard", "skänk", "garderob"];
  RQ.furniture = () => live(RQ.PRODUCTS).filter((p) => FURNITURE.some((w) => kindIs(p, w)));
  if (RQ.CATALOG) { const some = RQ.PRODUCTS.some((p) => FURNITURE.some((w) => kindIs(p, w)));
    for (let i = NOTSOLD.length - 1; i >= 0; i--) { const e = NOTSOLD[i]; if (e.w.some(sells)) { NOTSOLD.splice(i, 1); continue; }
      e.say = NO_FURN.test(e.say) ? (some ? e.say.replace(NO_FURN, "") : e.say) : e.say.replace(/, (?:men|bara) .*$/, ".").split(". ")[0].replace(/\.?$/, "."); } }
  const tips = (hs) => (RQ.CATALOG ? RQ.likes(hs) : hs).map(RQ.byHandle).filter((p) => p && !S.isSoldOut(p));
  const notSold = (words, t) => { for (const e of NOTSOLD) for (const w of e.w) { const ph = w.split(" "); const i = words.findIndex((x, k) => ph.every((y, j) => words[k + j] === y)); if (i < 0) continue; let k = i - 1; while (k >= 0 && FILL.test(words[k])) k--; const at = k >= 0 && PLACE.test(words[k]); return { e, at, asked: !at && (ASKFOR.test(" " + words.slice(0, i).join(" ") + " ") || words.every((x, k) => (k >= i && k < i + ph.length) || /^(en|ett|ny|nytt|nya|a|an|new|stor|stort|stora|liten|litet|små|big|small|large)$/.test(x))), i }; } return null; };
  // two products named with a comparing word: one line each, from the product's own description
  const COMPARE = /(?:^| )(?:skillnad|skillnaden|skiljer|jämför|jämföra|eller|vs|versus|bättre|difference|differ|compare|or|better) /;
  const COST = ["kostar", "kosta", "kostnad", "pris", "priset", "gratis", "fri frakt", "cost", "costs", "price", "how much", "free"];
  const SIZE_ASK = ["hur stor", "hur stora", "hur lång", "hur bred", "hur hög", "mått", "måtten", "storlek", "storleken", "how big", "how large", "how long", "how wide", "how tall", "size", "dimensions", "measurements"];
  // questions about the shop itself, answered only with what the site already says
  const STORE = ["fysisk butik", "hämta i butik", "hämta i butiken", "besöka butiken", "besöka er", "butiken ligger", "ligger er butik", "ligger butiken", "ligger ni", "var finns ni", "showroom", "visit the shop", "visit your shop", "visit your store", "physical shop", "physical store", "pick up in store", "collect in store", "har ni en butik", "har ni butik", "har ni någon butik", "do you have a shop", "do you have a store", "a shop in", "a store in", "shop in stockholm", "butik i stockholm", "butik i göteborg", "butik i malmö"];
  const SALE = ["rea", "rean", "rabatt", "rabatter", "rabattkod", "rabattkoder", "erbjudande", "erbjudanden", "kampanj", "sale", "sales", "discount", "discounts", "discount code", "coupon", "promo", "offer", "offers"];
  const COUNT = ["hur många produkter", "hur många saker", "hur stort är sortimentet", "how many products", "how many things"];
  const REAL = ["riktig butik", "seriös", "seriöst", "bluff", "på riktigt", "real shop", "real store", "legit", "a scam", "is this real"];
  const DRAW = ["rita", "ritar", "ritning", "planlösning", "inreda åt mig", "möblera åt mig", "draw", "floor plan", "design my room", "see it in my room", "see them in my room", "visualise", "visualize", "ladda upp", "upload"];
  const POP = ["bästa produkt", "bästa produkten", "rekommenderar du", "best product", "what do you recommend", "populär", "populärt", "populärast", "populäraste", "mest sålda", "säljer mest", "bästsäljare", "bäst säljande", "popular", "most popular", "best seller", "bestseller", "bestsellers", "best-selling", "best selling"];
  const SPEC = ["dimbar", "dimbara", "dimmer", "dimmerbar", "dimmable", "dimmbar", "watt", "sockel", "e27", "e14", "lumen", "batteri", "batteriet", "laddning", "hur länge lyser", "lyser den", "battery", "charge", "vattentät", "waterproof", "ip44", "ip-klass", "kelvin", "sladden", "sladdlängd", "cord", "how long does it last", "effekt", "gu10", "ljuskälla", "glödlampa", "bulb", "socket", "väger", "vikt", "vikten", "weigh", "heavy", "monteras", "montera", "assembly", "diskmaskin", "dishwasher", "mikro", "mikrovågsugn", "microwave", "oeko-tex", "certifierad", "certified"];
  const CHEAP = ["billigast", "billigaste", "lägsta pris", "cheapest", "least expensive", "lowest price"];
  const PETS = ["hund", "hunden", "hundar", "katt", "katten", "katter", "husdjur", "fäller", "valp", "kattunge", "dog", "dogs", "cat", "cats", "pet", "pets", "puppy", "kitten"];
  const RENT = ["hyr", "hyresrätt", "hyresgäst", "hyreslägenhet", "andrahand", "inte borra", "får inte borra", "rent", "renting", "rented", "rental", "tenant", "can't drill", "cannot drill", "no holes"];
  const SMALLSPACE = ["etta", "ettan", "kvadrat", "kvm", "liten lägenhet", "litet hem", "små ytor", "trångt", "känns större", "kännas större", "större ut", "small flat", "small apartment", "studio flat", "tiny", "feel bigger", "feel larger", "look bigger", "small space", "cramped"];
  const KIDS = ["barnrum", "barnrummet", "barnen", "barnens", "barn", "leksaker", "kids", "children", "child", "toys", "nursery"];
  const BUDGET = /(?:^| )(?:jag har|har jag|har bara|bara har|budget|budgeten|budgeten är|have|spend|got)(?: (?:på|of|about|ungefär|runt|max))? \d/;
  const COLOR_YES = { rod: "Ja, den finns i rött.", bla: "Ja, den finns i blått.", gul: "Ja, den finns i gult.", rosa: "Ja, den finns i rosa.", lila: "Ja, den finns i lila.", brun: "Ja, den finns i brunt.", orange: "Ja, den finns i orange.", turkos: "Ja, den finns i turkost.", salvia: "Ja, den finns i salvia, vårt gröna.", vit: "Ja, den finns i vitt.", beige: "Ja, den finns i en ljus beige ton.", gra: "Ja, den finns i grått.", grafit: "Ja, den finns i grafit, vårt svarta.", terrakotta: "Ja, den finns i terrakotta.", ek: "Ja, den finns i ek." };
  const SMALL_SAY = { room: "I ett litet rum gör ljust och luftigt mest: få saker framme, förvaring som samlar småsakerna och gardiner som hänger högt, så ser fönstret större ut.", home: "I ett litet hem gör ljust och luftigt mest: få saker framme, förvaring som samlar småsakerna och gardiner som hänger högt, så ser fönstret större ut.", badrum: "I ett litet badrum: samla småsakerna i en korg och häll över tvålen i en pump, så blir ytorna lugnare och rummet känns större." };
  const GIFT_SAY = "Här är saker som brukar uppskattas.", FITS_SAY = "Det här ur sortimentet passar det du beskriver.";
  const KIDS_SAY = "Låga korgar och lådor som barnen själva når gör det lättare att plocka undan, och det som har en fast plats blir inte liggande.";
  const ROOM_WARM = { kok: "Ge köket värme med trä och keramik: en skärbräda i ek som får stå framme, en vas med en kvist och ljus på bordet." };
  const STYLE_SAY = { japandi: "Japandi blandar skandinaviskt och japanskt: få saker, naturmaterial och lugna toner. Det ligger nära vår minimalistiska stil.", hygge: "Hygge handlar om varmt ljus och mjuka textilier, och det är precis vad vår mjuka stil är gjord av." };
  const WHO = ["vem är du", "vad är du", "är du en ai", "är du en robot", "är du en bot", "är du en människa", "är du riktig", "who are you", "what are you", "are you an ai", "are you a bot", "are you a robot", "are you human", "are you real", "chatgpt"];
  const ABOUT = ["hur gammal", "hur länge har ni", "var finns ni", "var ligger ni", "vilka är ni", "vem står bakom", "vilka står bakom", "om företaget", "where are you based", "where are you from", "who are you guys", "who is behind", "vem äger", "vem driver", "ägare", "grundare", "who owns", "who runs", "owner", "founder", "about you", "how old", "how long have you"];
  const CARD = ["presentkort", "presentkortet", "gift card", "gift cards", "giftcard", "voucher"];
  const DUKA = ["duka", "dukar", "dukat", "dukade", "dukning", "dukningen", "middagsbord", "middagsbordet", "kuvert", "set the table", "table setting", "lay the table"];
  const SCENT = ["luktar", "lukt", "doft", "doftar", "instängt", "smell", "smells", "scent", "scented", "stuffy"];
  const USE_ASK = ["hur hänger", "hur ska jag hänga", "var ska jag hänga", "hur ställer", "var ska jag ställa", "hur använder", "hur ska jag använda", "how do i hang", "how should i hang", "where should i hang", "where should i put", "how do i use", "how should i use"];
  const MAT_ASK = ["material", "materialet", "gjord av", "gjort av", "gjorda av", "tillverkad", "vegan", "vegansk", "veganskt", "made of", "made from"];
  const KEEP = new Set([...STORE, ...SALE, ...REAL, ...DRAW, ...POP, ...SPEC, ...CHEAP, ...PETS, ...RENT, ...SMALLSPACE, ...KIDS, "japandi", "hygge"].filter((w) => !w.includes(" ")));
  const firstName = (p) => S.norm(p.name).split(/[^a-zåäö]+/)[0];
  const GREET = /^ ?(?:hej|hejsan|hallå|tjena|tja|god morgon|god kväll|hi|hello|hey)(?: där| there)? ?$/, THANKS = /^ ?(?:tack|tack så mycket|tusen tack|thanks|thank you)(?: så mycket)? ?$/;
  const ABROAD = ["norge", "norway", "danmark", "denmark", "finland", "utomlands", "abroad", "europa", "europe"];
  // how to look after a material: the care text the product pages use (data.js)
  const CARE_ASK = ["sköta", "sköter", "skötsel", "tvätta", "tvättar", "rengöra", "rengör", "hand om", "care", "wash", "clean"];
  const MATERIAL = { lin: ["lin", "linne", "linen"], ull: ["ull", "ylle", "wool"], ek: ["ek", "trä", "oak", "wood"], keramik: ["keramik", "ceramic", "ceramics"], glas: ["glas", "glass"], bomull: ["bomull", "cotton"], jute: ["jute"], massing: ["mässing", "brass"], terrakotta: ["terrakotta", "terracotta"], stengods: ["stengods", "stoneware"], filt: ["filt", "felt"] };
  const LIVING = ["vardagsrum", "sovrum"]; // rooms where the general advice fits better than the room's own
  /* what a question asks the thing to be ("en matta 200 × 300", "i ull", "rund", "3-pack", "utan doft", "under 1 000 kr"),
     checked against what we have, so that "Ja, det här har vi." is only said when every part of the question is true */
  const MAT_ASKED = { lin: ["lin", "linne", "linen"], ull: ["ull", "ylle", "wool", "woollen", "woolen"], keramik: ["keramik", "ceramic", "ceramics"], glas: ["glas", "glass"], bomull: ["bomull", "cotton"], jute: ["jute"], massing: ["mässing", "brass"], stengods: ["stengods", "stoneware"], filt: ["filt", "felt"], metall: ["metall", "metal"],
    sammet: ["sammet", "velvet"], boucle: ["bouclé", "boucle"], rotting: ["rotting", "rattan"], bambu: ["bambu", "bamboo"], marmor: ["marmor", "marble"], plast: ["plast", "plastic"], lader: ["läder", "skinn", "leather"], silke: ["siden", "silke", "silk"], betong: ["betong", "concrete"], porslin: ["porslin", "porcelain"], sisal: ["sisal"], polyester: ["polyester"], koppar: ["koppar", "copper"], guld: ["guld", "gold"], silver: ["silver"], krom: ["krom", "chrome"], kashmir: ["kashmir", "cashmere"], farskinn: ["fårskinn", "sheepskin"] };
  const MAT_NAME = { lin: "lin", ull: "ull", keramik: "keramik", glas: "glas", bomull: "bomull", jute: "jute", massing: "mässing", stengods: "stengods", filt: "filt", metall: "metall", sammet: "sammet", boucle: "bouclé", rotting: "rotting", bambu: "bambu", marmor: "marmor", plast: "plast", lader: "läder", silke: "siden", betong: "betong", porslin: "porslin", sisal: "sisal", polyester: "polyester", koppar: "koppar", guld: "guld", silver: "silver", krom: "krom", kashmir: "kashmir", farskinn: "fårskinn" };
  const MAT_OF = { lin: /\blin/, ull: /ull/, keramik: /keramik/, glas: /glas/, bomull: /bomull/, jute: /jute/, massing: /mässing/, stengods: /stengods/, filt: /filt/, metall: /metall|mässing/ }; // what the product's own material line says
  const MAT_WORDS = Object.entries(MAT_ASKED).flatMap(([k, l]) => l.map((w) => [w, k])).sort((a, b) => b[0].length - a[0].length);
  const COLOR_NO = { salvia: "grönt", gra: "grått", vit: "vitt", grafit: "svart", terrakotta: "terrakotta", beige: "beige", ek: "ek", rod: "rött", bla: "blått", gul: "gult", rosa: "rosa", lila: "lila", brun: "brunt", orange: "orange", turkos: "turkost" };
  const SIZE_W = /^(stor|stora|stort|större|största|liten|lilla|litet|små|mindre|minsta|big|bigger|large|larger|small|smaller|tiny|huge|xl|mini)$/, SMALL_W = /^(liten|lilla|litet|små|mindre|minsta|small|smaller|tiny|mini)$/;
  const DOUBLE_W = /^(dubbelsäng|dubbelsängen|dubbelsängar|dubbeltäcke|dubbeltäcken|dubbel|double|king|queen|kingsize|tvåmanssäng)$/;
  const SHAPE_W = /^(rund|runda|runt|round|oval|ovala|kvadratisk|kvadratiska|fyrkantig|fyrkantiga|square|rektangulär|rektangulära|rectangular)$/;
  const UNSCENTED = /utan doft|doftfri|doftfritt|doftfria|oparfymerad|unscented|scent-free|scent free|without scent|no scent|fragrance-free|fragrance free|without fragrance/;
  /* every size it comes in, or one variant's: from the product's own measurements, a variant's name and the description. What lies flat has the short side first */
  const DIM = /(\d+)\s*[×x]\s*(\d+)/g;
  const dimsOf = (p, i) => { const out = [], add = (a, b) => { if (a && b && !out.some((d) => (d[0] === a && d[1] === b) || (d[0] === b && d[1] === a))) out.push([+a, +b]); }, read = (s) => [...String(s).matchAll(DIM)].forEach((m) => add(+m[1], +m[2]));
    S.variantsOf(p).forEach((v, k) => { if (i != null && k !== i) return; if (S.several(p)) read(v.title); const z = S.sizeOf(p, k); if (z && z.w) { if (z.d) add(Math.min(z.w, z.d), Math.max(z.w, z.d)); if (z.h) add(z.w, z.h); } });
    if (i == null || !out.length) read(p.name + ". " + p.short); return out; };
  /* a rug, a cloth, a picture: its two measurements are its shape. A vase that is as wide as it is high is not a square */
  const flat = (p) => { const z = S.sizeOf(p, 0); return !!z && !!z.w && ((!!z.d && !z.h) || /^(bild|spegel|matta|duk|gardin)$/.test(RQ.sortOf(p.handle, true))); };
  const packOf = (p) => +((p.name.match(/(\d+)\s*[‑-]\s*pack/) || [])[1] || 1);
  // the words that are the thing itself ("matta" in "en rund matta i ull"), and what the rest asks of it
  const askedOf = (text, colors, lamp, max) => {
    const tt = S.norm(text).replace(/candle ?(?:holders?|sticks?)/g, "candlesticks").replace(/ljushållare/g, "ljusstake");
    const w = tt.replace(/[.,!?;:()"]/g, " ").split(/\s+/).filter(Boolean), asks = [], thing = [];
    const productWord = (x) => x && x.length >= 3 && !SMALL.has(x) && !/\d/.test(x) && RQ.PRODUCTS.some((p) => namesIt(p, x));
    const colorW = new Set(Object.values(COLOR_WORDS).flat());
    w.forEach((x, i) => {
      // a material: "i ull", "made of wool", "wool rugs", or glued on ("ullmatta", "sammetskudde")
      const m = MAT_WORDS.find(([mw]) => x === mw);
      const glued = !m && MAT_WORDS.find(([mw]) => mw.length >= 3 && x.startsWith(mw) && x.length - mw.length >= 3 && productWord(x.slice(mw.length).replace(/^s(?=[^aeiouyåäö])/, "")));
      if (m && (/^(i|av|in|of)$/.test(w[i - 1] || "") || productWord(w[i + 1]))) { asks.push({ mat: m[1] }); return; }
      if (glued) { asks.push({ mat: glued[1] }); thing.push(x.slice(glued[0].length).replace(/^s(?=[^aeiouyåäö])/, "")); return; }
      if (m || colorW.has(x)) return;
      if (DOUBLE_W.test(x)) { asks.push({ double: 1 }); return; }
      if (SHAPE_W.test(x)) { asks.push({ shape: /^(rekt|rect)/.test(x) ? "rekt" : /^(kvad|fyrk|square)/.test(x) ? "kvadrat" : "rund" }); return; }
      if (SIZE_W.test(x) && (productWord(w[i + 1]) || productWord(w[i + 2]))) { asks.push({ size: SMALL_W.test(x) ? "liten" : "stor" }); return; }
      if (productWord(x) && !/^(ljus|ljuset|ljust|ljusa|light|lights|doft|scent)$/.test(x) && !/pack|paket|förpackning|^set|^ingår/.test(x)) thing.push(x); // "pack" is in "3-pack", not a thing
    });
    const two = tt.match(/(\d+(?:[.,]\d+)?)\s*(?:x|×|\*|gånger|by)\s*(\d+(?:[.,]\d+)?)\s*(cm|m|meter|metre|meters|metres)?\b/);
    const toCm = (n, unit, other) => { const v = parseFloat(String(n).replace(",", ".")); return /^m/.test(unit || "") || (v < 10 && other < 10) ? Math.round(v * 100) : Math.round(v); };
    if (two) { const a = parseFloat(two[1].replace(",", ".")), b = parseFloat(two[2].replace(",", ".")); asks.push({ dims: [toCm(a, two[3], b), toCm(b, two[3], a)] }); }
    else { const one = tt.match(/(\d+(?:[.,]\d+)?)\s*(cm|centimeter|m|meter|metre|meters|metres)\b/); if (one) asks.push({ len: toCm(one[1], one[2], 99) }); }
    const pack = tt.match(/(\d+)\s*[-‑]?\s*(?:pack|pak|set)\b|(?:pack|set|förpackning|paket) (?:of|om|med|på) (\d+)/);
    if (pack) asks.push({ pack: +(pack[1] || pack[2]) });
    if (UNSCENTED.test(tt)) asks.push({ unscented: 1 });
    colors.filter((c) => !c.base).forEach((c) => asks.push({ color: c.k }));
    if (max && !lamp) asks.push({ max });
    return { asks, thing: [...new Set(thing)] };
  };
  // true: it is so; false: it is not; null: we cannot say from what the shop knows
  /* i: one size or colour of it; without i, any of them */
  const meets = (p, a, i) => {
    const dims = dimsOf(p, i), txt = S.norm(p.name + " " + p.short), mat = S.norm(p.material);
    if (a.mat) { const re = MAT_OF[a.mat] || new RegExp("(?:^|[^a-zåäö])(?:" + MAT_ASKED[a.mat].join("|") + ")"); return a.mat === "ull" && /blandning/.test(mat) ? null : !mat && RQ.CATALOG ? null : re.test(mat); } // a wool blend is not pure wool
    if (a.dims) return dims.length ? dims.some(([x, y]) => (Math.abs(x - a.dims[0]) <= 2 && Math.abs(y - a.dims[1]) <= 2) || (Math.abs(x - a.dims[1]) <= 2 && Math.abs(y - a.dims[0]) <= 2)) : null;
    if (a.len) return dims.length ? dims.some((d) => d.some((v) => Math.abs(v - a.len) <= 2)) : null;
    if (a.double) return p.cat === "sovrum-komfort" && dims.length ? dims.some(([x, y]) => Math.min(x, y) >= 200) : null;
    if (a.shape) { if (a.shape === "rund" && (/klot|\brund|svampformad|\boval/.test(txt) || S.round(p, S.sizeOf(p, i || 0)))) return true;
      const same = dims.some(([x, y]) => x === y); return !dims.length || !flat(p) ? null : a.shape === "rekt" ? dims.some(([x, y]) => x !== y) : a.shape === "kvadrat" ? same : same ? null : false; }
    if (a.size) return a.size === "liten" && /\bliten\b|\blitet\b|\bsmå\b/.test(txt) ? true : null;
    if (a.pack) return packOf(p) === a.pack;
    if (a.unscented) return /doft/.test(txt) ? false : null;
    if (a.color) return (i != null && S.several(p) && S.kind(p) === "farg" ? varFam(p, i) : colorsOf(p)).includes(a.color);
    if (a.max) return (i != null && p.vinfo ? S.variantsOf(p)[i].price : P0(p)) <= a.max;
    return true;
  };
  /* ---- the facts about one of ours, read from the product itself: sizes, price, stock, colours, care. Nothing is guessed: what the product does
     not say, the chat does not know. Names and numbers sit in pieces of their own (RQ.bits), so that the words around them can be translated */
  const J = "\u2063", row = (l) => l.map((x, i) => (i ? (i === l.length - 1 ? `${J} och ${J}` : `${J}, ${J}`) : "") + x).join("");
  const isDim = (t) => /^\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)*$/.test(t);
  /* the word in the question, and the words a product's facts use for the same thing */
  const SPEC_OF = [[/^dim/, /dimbar|dimmer/], [/^(watt|effekt)/, /watt|effekt|\d ?w\b/], [/^(sockel|e27|e14|gu10|ljuskälla|glödlampa|bulb|socket)/, /sockel|ljuskälla|e27|e14|gu10|glödlampa|\bled\b/], [/^lumen/, /lumen|ljusflöde/], [/^kelvin/, /kelvin|färgtemperatur|ljusfärg/], [/^(batteri|battery|ladd|charg|lyser|last)/, /batteri|laddas|laddning|timmar/], [/^(vattentät|waterproof|ip44|ip-klass|utomhus|outdoor)/, /ip ?\d\d|vattentät|utomhus/], [/^(sladd|cord|cable)/, /sladd|kabel/], [/^(vikt|väger|tung|weigh|heavy)/, /vikt|väger|\d ?kg\b/], [/^(monter|bygga|assembl)/, /monter|levereras|hopfälld/], [/^(diskmaskin|dishwasher|mikro|microwave)/, /diskmaskin|mikro|diska/], [/^(certifi|oeko|ekolog|organic|gots|fsc)/, /oeko|gots|fsc|certifi|ekologisk|svanen/]];
  /* "finns i vitt", not "i vit" */
  const inColor = (s) => String(s).toLowerCase().replace(/(grå|blå)$/, "$1tt").replace(/(vit|röd|grön|brun|gul|lila|svart|orange|beige|rosa)$/, (c) => ({ vit: "vitt", röd: "rött", grön: "grönt", brun: "brunt", gul: "gult" }[c] || c));
  const oneT = (p, v) => (S.kind(p) === "farg" ? inColor(v.title) : S.kind(p) === "storlek" && isDim(v.title) ? v.title + " cm" : v.title);
  const titles = (p, l) => (l.length > 1 && l.every((v) => S.kind(p) === "storlek" && isDim(v.title)) ? row(l.map((v, i) => v.title + (i === l.length - 1 ? " cm" : ""))) : row(l.map((v) => oneT(p, v))));
  const laterSize = () => (RQ.CATALOG ? "Måtten står på produktsidan när vi har dem." : "Exakta mått visas på produktsidan när produkten är verifierad.");
  const mailMe = () => (RQ.notify ? "På produktsidan kan du få ett mejl när den är tillbaka." : "");
  const askUs = { help: { route: "kontakt", label: "Kontakta oss" } };
  const F = {
    /* "Ullmatta Fjord finns i 160 × 230 och 200 × 300 cm. Slut just nu: 250 × 350 cm." */
    has(p) { const vs = S.variantsOf(p), ok = vs.filter((v) => !v.soldOut), gone = vs.filter((v) => v.soldOut); if (!ok.length) return [`${p.name} är slut just nu.`];
      if (!S.several(p)) return [];
      return [`${p.name}${J} finns i ${J}${titles(p, ok)}${J}.`, ...(gone.length ? [`Slut just nu:${J} ${titles(p, gone)}${J}.`] : [])]; },
    /* null when we do not know */
    size(p) { if (S.several(p) && S.kind(p) === "storlek") return F.has(p);
      const z = S.sizeOf(p, S.firstOf(p.handle)); if (z && z.w) { const m = S.measure(p, z); return [`${p.name}${J} mäter ${J}${m.t}${J} (${J}${m.of}${J}).`]; }
      return /\d\s*×\s*\d/.test(p.short) ? [p.short] : null; },
    price(p, i) { const vs = S.variantsOf(p), sold = S.isSoldOut(p);
      if (i != null && S.several(p)) return [`${p.name}${J} i ${J}${oneT(p, vs[i])}${J} kostar ${J}${kr(vs[i].price)}${J}.`, ...(vs[i].soldOut ? ["Just den är slut just nu."] : [])];
      const own = new Set(vs.map((v) => v.price)).size > 1 ? vs.filter((v) => !v.soldOut || sold) : [];
      if (own.length > 1 && own.length <= 6) return [`${p.name}${J} kostar ${J}${row(own.map((v) => `${kr(v.price)}${J} i ${J}${oneT(p, v)}`))}${J}.`, ...(sold ? [`${p.name} är slut just nu.`] : [])];
      return [`${p.name} kostar ${cost(p)}.`, ...(sold ? [`${p.name} är slut just nu.`] : [])]; },
    stock(p) { if (S.isSoldOut(p)) return [`${p.name} är slut just nu.`, mailMe()]; const some = S.variantsOf(p).some((v) => v.soldOut);
      return [some ? "" : window.RQ_WHEN(`${p.name} går att köpa när butiken öppnar.`, `Ja, ${p.name} finns att köpa.`), ...(some || S.several(p) ? F.has(p) : [])]; },
    colors(p) { return S.several(p) && S.kind(p) === "farg" ? F.has(p) : ["Den finns i en färg, den du ser på bilden."]; },
    care(p) { if ((p.careSay || []).length) return p.careSay; const mat = S.norm(p.material), keys = (p.care || []).length || RQ.CATALOG ? p.care || [] : Object.keys(MATERIAL).filter((k) => MATERIAL[k].some((w) => w.length >= 3 && new RegExp("(?:^|[^a-zåäö])" + w).test(mat))).slice(0, 1); return [...new Set(keys.map((k) => RQ.CARE[k]).filter(Boolean))]; }, /* what the maker says, or our advice for the material the shop has named. Never a guess about how something is washed */
    /* what the product's own facts ("Sockel: E27") and texts say about what is asked, else null */
    says(p, words) { const re = SPEC_OF.filter(([w]) => words.some((x) => w.test(x))).map(([, r]) => r); if (!re.length) return null; const hit = (s) => re.some((r) => r.test(S.norm(s)));
      const rows = (p.facts || []).filter(([k, v]) => hit(k + ": " + v)).map(([k, v]) => `${k}${J}: ${J}${v}`); if (rows.length) return rows.slice(0, 3);
      const say = [p.short, p.story, ...(p.use || [])].filter(Boolean).flatMap((x) => x.match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter(hit).slice(0, 2); return say.length ? say : null; },
  };
  /* other things of the same kind that can be bought now, for one that is sold out */
  const alike = (p, n) => { const l = live(RQ.PRODUCTS).filter((x) => x !== p), so = RQ.sortOf(p.handle, true); const same = l.filter((x) => RQ.sortOf(x.handle, true) === so); return (same.length ? same : l.filter((x) => x.cat === p.cat && x.rooms.some((r) => p.rooms.includes(r)))).slice(0, n); };
  // what to say when nothing we have is all you asked for: each part that is not so, plainly, and the thing as it is
  const notSo = (ps, asks) => {
    const many = ps.length > 1, D = many ? "De" : "Den", p = ps[0], out = [];
    const one = (a) => ps.every((x) => meets(x, a) === false), dims = ps.map((x) => dimsOf(x)), single = dims.every((d) => d.length === 1 && d[0].join() === dims[0][0].join()) ? dims[0][0] : null;
    let short = false, sizeInfo = false;
    asks.forEach((a) => {
      if (a.dims && one(a)) { if (single) out.push(`${D} finns bara i ${single[0]} × ${single[1]} cm, inte ${a.dims[0]} × ${a.dims[1]}.`); else { out.push(`${D} har vi inte i ${a.dims[0]} × ${a.dims[1]} cm.`); short = true; } }
      else if (a.len && one(a)) { if (single) out.push(`${D} finns bara i ${single[0]} × ${single[1]} cm.`); else { out.push(`${D} har vi inte i ${a.len} cm.`); short = true; } }
      else if (a.double && one(a)) { out.push("Till dubbelsäng har vi inget just nu."); short = true; }
      else if (a.shape && one(a)) out.push(`${D} finns bara ${many ? "rektangulära" : "rektangulär"}, ${single ? `${single[0]} × ${single[1]} cm.` : "som på bilden."}`);
      else if (a.mat && one(a)) { out.push(`${D} har vi inte i ${MAT_NAME[a.mat]}.`); short = true; }
      else if (a.color && one(a)) { out.push(lacks(a.color) ? MISSING[a.color][0] : `${D} har vi inte i ${COLOR_NO[a.color]}.`); short = true; }
      else if (a.pack && one(a)) out.push(packOf(p) > 1 ? `${D} finns bara som ${packOf(p)}‑pack.` : `${D} säljs en och en, så du väljer antal i varukorgen.`);
      else if (a.unscented && one(a)) { out.push("Utan doft har vi den inte."); short = true; }
      else if (a.max && one(a)) out.push(`Under ${kr(a.max)} har vi ${many ? "dem" : "den"} inte.`, many ? `Billigast är ${byPrice(ps)[0].name}, ${cost(byPrice(ps)[0])}.` : `${p.name} kostar ${cost(p)}.`);
      else if (a.mat === "ull" && ps.some((x) => meets(x, a) === null)) out.push(`${D} vi har är i ullblandning, inte i ren ull.`);
      else if ((a.size || a.shape || a.len || a.dims) && ps.some((x) => meets(x, a) === null)) sizeInfo = sizeInfo || a; // a size we cannot vouch for: where it will be said
    });
    if (sizeInfo) {
      if (single) out.push(`${D} finns bara i ${single[0]} × ${single[1]} cm.`);
      else { const own = !many && !sizeInfo.shape ? F.size(p) : null; if (!many && !out.length && !own) out.push(`Den vi har är ${p.name}.`); out.push(...(sizeInfo.shape ? ["Formen ser du på bilden."] : own || [laterSize()])); }
    }
    /* what it is instead: the size when a size was asked for, what it is made of when a material was */
    if (short && !many) out.push(...((asks.some((a) => a.double || a.dims || a.len) && F.size(p)) || (asks.some((a) => a.mat) && p.material ? [`Material: ${J}${p.material}${J}.`] : null) || (S.several(p) ? F.has(p) : p.short ? [p.short] : [])));
    return out;
  };
  const PRICE_ASK = ["kostar", "kosta", "kostnad", "pris", "priset", "prislapp", "cost", "costs", "price", "how much"];
  const STOCK_ASK = ["i lager", "på lager", "slut", "slutsåld", "slutsålt", "slutsålda", "finns kvar", "är kvar", "går att köpa", "går den att köpa", "tillbaka i lager", "in stock", "out of stock", "sold out", "available", "back in stock", "in store"];
  const CERT = ["vegan", "vegansk", "veganskt", "veganska", "eko", "ekologisk", "ekologiskt", "ekologiska", "certifierad", "certifierat", "certifierade", "svanenmärkt", "svanenmärkta", "gots", "oeko-tex", "giftfri", "giftfria", "organic", "certified"];
  /* "hur stor matta behöver jag?", "vilken storlek ska jag välja?": advice, not a fact about a product */
  const ADVISE = / (behöver|behövs|ska|bör|borde|skall|välja|väljer|passar|rekommenderar|lagom|till soffan|under soffan|need|should|suits?|right|choose|recommend|under the sofa|for my) /;
  /* textiles that go in the machine */
  const washable = () => (RQ.CATALOG ? live(RQ.PRODUCTS).filter((p) => (p.care || []).some((k) => /^(lin|bomull)$/.test(k))) : tips(["lin-kuddfodral", "vila-paslakanset-linne", "vaffelhandduk-bomull"]));
  /* the words after "har ni", up to the first place or reason: "en klocka till hallen" is a clock */
  const wishOf = (raw, rt) => { const at = raw.findIndex((w) => /^(ni|det|du|you|there|got)$/.test(w)); return raw.slice(at + 1).filter((w, i, l) => !l.slice(0, i + 1).some((y) => PLACE.test(y) || /^(som|med|i|med|that|with|which)$/.test(y)) && !(FILL.test(w) || /^(have|sell|någon|något|några|nån|nåt|any|some|also|också|även|fina|snygga|bra|nice|good)$/.test(w))).slice(0, 3).join(" "); };
  /* words for whole departments, which the categories answer */
  const GENERIC = /^(förvaring|belysning|textil|textilier|inredning|detaljer|dekoration|dekorationer|dukning|konst|väggkonst|present|presenter|gåvor|kök|badrum|storage|lighting|textiles|decor|decoration|gifts|saker|produkter|nyheter|products|things|news)/;
  const DEAR = ["dyrast", "dyraste", "dyrare", "högsta pris", "mest exklusiv", "mest exklusiva", "most expensive", "priciest", "highest price", "dearest"];
  const HOWMANY = /(?:^| )(?:hur många|how many|fler än|more than)(?: |$)/;
  const answer0 = (text, max) => {
    const q = RQ.parseNeed(text); if (max) q.max = max;
    const t = " " + q.words.join(" ") + " ";
    const has = (list) => list.some((w) => t.includes(" " + w));
    const none = (say, extra) => ({ q: text, text: say, picks: [], help: null, unknown: false, cheaper: null, ...extra });
    if (GREET.test(t)) return none(["Hej! Berätta vilket rum det gäller och vad du vill förändra, så föreslår jag något."], { hi: true });
    if (THANKS.test(t)) return none(["Varsågod! Säg till om du vill ha fler förslag."], { fact: true });
    const raw = S.norm(text).replace(/[.,!?;:()"]/g, " ").split(/\s+/).filter(Boolean); // as written: "bord" is a table, not a typo for "board"
    const rt = " " + raw.join(" ") + " ", word = (list) => list.some((w) => rt.includes(" " + w + " ")); // whole words only ("rea" is not "realistisk")
    // the shop itself: what the site already says, and the page
    if (word(STORE)) return none(["Vi har ingen fysisk butik just nu. RumIQ finns på nätet.", helpFacts.frakt(true)[0]], { help: { route: "frakt", label: "Frakt & leverans" } });
    if (word(SALE)) return none([+((window.RQ_CONFIG || {}).lookDiscount || 0) ? "Köper du alla saker i en look får du 10 %, och minst tre saker från Svep ger också 10 %. Rabatten dras av sig själv i varukorgen." : "", "Kampanjer och erbjudanden samlar vi på en egen sida när de finns."].filter(Boolean), { help: { route: "looks", label: "Se våra looks" } });
    if (word(COUNT)) return none([`Just nu har vi ${RQ.PRODUCTS.length} produkter, utvalda för hemmets alla rum.`], { help: { route: "butik", label: "Se alla produkter" } });
    if (word(REAL)) return none([window.RQ_WHEN("Det här är en förhandsversion av RumIQ. Kassan är i testläge, så inga riktiga köp görs än.", "Ja, RumIQ är en riktig butik. Du betalar i Shopifys säkra kassa och har öppet köp på allt.")], { help: { route: "om", label: "Om RumIQ" } });
    if (word(WHO)) return none(["Jag är RumIQs stylist och chatt. Jag svarar med RumIQs egen kunskapsbank om inredning och om allt på RumIQ, inte med en AI-tjänst än. Jag är ingen människa, men du når oss på kontaktsidan."]);
    if (word(ABOUT)) return none(["Mer om oss och företaget står på sidan Om RumIQ."], { help: { route: "om", label: "Om RumIQ" } });
    if (word(CARD)) return none([S.giftCards && S.giftCards().length ? "Ja, du kan köpa presentkort. Du väljer belopp, skriver en hälsning och bestämmer om det ska mejlas till mottagaren eller till dig. Det gäller i ett år på allt i butiken." : window.RQ_WHEN("Presentkorten kommer när butiken öppnar. På sidan kan du få ett mejl när de går att köpa.", "Presentkorten är inte här riktigt än. På sidan kan du få ett mejl när de går att köpa.")], { help: { route: "presentkort", label: "Presentkort" } });
    if (word(DRAW)) return none(["Rita kan jag inte, men i Mitt rum laddar du upp ett foto av ditt rum och ställer in produkterna där. Fotot stannar i din webbläsare."], { help: { route: "mitt-rum", label: "Mitt rum" } });
    const help = HELP.find((h) => has(h[0]) || (h[3] === "frakt" && has(ABROAD)));
    // a question about delivery, returns or paying gets only that answer, with the shop's own facts and the page
    if (help) return none([...(help[3] === "frakt" && has(ABROAD) ? ["Vi levererar till adresser i Sverige."] : []), ...helpFacts[help[3]](has(COST))], { help: { route: help[1], label: help[2] } });
    const ns = notSold(raw), nsWords = ns ? ns.e.w.flatMap((w) => w.split(" ")) : [];
    const namedHit = q.named.some((w) => !nsWords.includes(w) && RQ.PRODUCTS.some((p) => namesIt(p, w))); // "golvlampa" is the thing we do not have, not a lamp you named
    // products named one by one ("Glob", "Svamp"): a word that names exactly one product
    const plainText = " " + S.norm(text).replace(/[^a-zåäöéü0-9×]+/g, " ") + " ", whole = RQ.PRODUCTS.filter((p) => plainText.includes(" " + S.norm(p.name).replace(/[^a-zåäöéü0-9×]+/g, " ").trim() + " "));
    /* "the floor lamp", "a linen cushion": two words that stand together in the English name */
    const pairEn = whole.length ? [] : RQ.PRODUCTS.filter((p) => pairIn(p, plainText));
    const one = whole.length ? whole : pairEn.length ? pairEn : [...new Set(raw.filter((w) => w.length >= 4 && !SMALL.has(w) && asName(w, text)).map((w) => { const l = RQ.PRODUCTS.filter((p) => (!RQ.CATALOG && firstName(p) === w) || namesIt(p, w)); return RQ.CATALOG ? sharper(l, [w]) : l; }).filter((l) => l.length === 1).map((l) => l[0]))];
    /* laying a table ("jag ska duka för sex", "vad passar till ett dukat bord?"): one place setting and what it costs, then the serving (7 dec) */
    if (word(DUKA) && (RQ.CATALOG || RQ.byHandle("sten-mattallrik")) && (!ns || /^bord/.test(raw[ns.i])) && !q.named.some((w) => !/^bord/.test(w) && !DUKA.some((d) => d.startsWith(w) || w.startsWith(d)) && RQ.PRODUCTS.some((p) => namesIt(p, w)))) {
      const kindOf = (h, re) => { const own = RQ.byHandle(h); if (own && !S.isSoldOut(own)) return own; return live(RQ.PRODUCTS).find((p) => re.test(S.norm(p.name))); }; /* a plate, cutlery, a napkin and a mat: those of them we have */
      const set = [["sten-mattallrik", /mattallrik|tallrik/], ["linje-bestick", /bestick/], ["lin-servett", /servett/], ["jute-tablett", /tablett/]].map(([h, re]) => kindOf(h, re)).filter((p, k, l) => p && l.indexOf(p) === k), per = set.reduce((n, p) => n + P0(p), 0);
      const nm = rt.match(/ (?:för|for) (\d{1,2}|två|tre|fyra|fem|sex|sju|åtta|nio|tio|tolv|two|three|four|five|six|seven|eight|ten|twelve) /), NUM = { "två": 2, "tre": 3, "fyra": 4, "fem": 5, "sex": 6, "sju": 7, "åtta": 8, "nio": 9, "tio": 10, "tolv": 12, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10, twelve: 12 };
      const n = nm ? +nm[1] || NUM[nm[1]] || 0 : 0;
      const serve = tips(["lin-bordslopare", "sten-serveringsfat", "stilla-ljusstake-massing-2-pack"]).filter((p) => !set.includes(p));
      if (RQ.CATALOG) { const l = [...set, ...serve].slice(0, 6);
        if (l.length) return none([...(set.length > 1 ? [`Till varje person: ${J}${row(set.map((p) => p.name))}${J}, ${J}${kr(per)}${J}.`, ...(n > 1 ? [`För ${n} personer blir det ${kr(per * n)}.`] : [])] : ["Börja med det som alla ser: något högt på mitten, som en vas eller två ljus, och låt resten vara lågt."]), "Det här har vi till bordet:"], { picks: l }); }
      return none([`Ett kuvert är en tallrik i stengods, bestick, en servett i lin och en tablett i jute: ${kr(per)}.` + (n > 1 ? ` För ${n} personer blir det ${kr(per * n)}.` : ""), "Mitt på bordet passar en löpare i lin, ett serveringsfat och två tända ljus. På produktsidan väljer du antal kuvert."], { picks: [...set, ...serve].slice(0, 6) });
    }
    if (one.length >= 2 && COMPARE.test(" " + raw.join(" ") + " ")) {
      const two = one.slice(0, 3);
      return none(["Så skiljer de sig:", ...two.map((p) => (RQ.CATALOG ? [`${p.name} kostar ${cost(p)}.`, p.material ? `${J}${p.material}${J}.` : "", ...(F.size(p) || [])].filter(Boolean).join(" " + J) : `${p.name} kostar ${S.priceText(p)}. ${p.short}`))], { picks: two, fact: !!RQ.CATALOG });
    }
    const solo = one.length === 1 ? one[0] : null, byCat = q.cats.length === 1 ? RQ.PRODUCTS.filter((p) => p.cat === q.cats[0]) : [];
    /* A fact about one of ours, or about the few of a kind we have ("vad kostar ullmattan i 200 × 300?", "finns kudden i grönt?", "hur sköter jag den?"): read from
       the product. "Hur stor matta behöver jag?" asks for advice, and the bank answers that */
    const kin = one.length ? one : sharper(RQ.PRODUCTS.filter((p) => q.named.some((w) => !nsWords.includes(w) && namesIt(p, w))), q.named), few = [...live(kin), ...kin.filter((p) => S.isSoldOut(p))].slice(0, 3);
    const byName = whole.length > 0 || raw.some((w) => RQ.PRODUCTS.some((p) => nameWords(p).includes(w) && (RQ.CATALOG ? givenName(w) : firstName(p) === w))), advice = !byName && ADVISE.test(rt), fact = (l, ps, more) => none([...new Set(l.filter(Boolean))], { picks: ps, fact: true, ...more });
    /* ours, or the kind in general? "mattan", "the rug", a product's own name, a size, a colour, a price or what is in stock is about ours. "Hur tvättar jag gardiner?" is about curtains,
       and when the bank knows the subject it answers */
    const eng0 = RQ.isEnglish(text), theOne = byName || pairEn.length > 0 && / (the|this|that|your) /.test(rt) || raw.some((w, i) => (eng0 ? /^(the|this|that|your)$/.test(raw[i - 1] || "") || /^(the|this|that|your)$/.test(raw[i - 2] || "") : /^(er|era|ert)$/.test(raw[i - 1] || "") || (w.length >= 5 && /(en|an|et|na)$/.test(w) && !nameWords(few[0] || { name: "" }).includes(w))) && few.some((p) => namesIt(p, w)));
    const kbK = few.length && !theOne && RQ.kbAnswer ? RQ.kbAnswer(text) : null, inGeneral = !!(kbK && !kbK.e.site && kbK.score >= 2 && (!eng0 || kbK.en) && !colorIn(q.words).length);
    if (few.length && !advice) {
      const cols = colorIn(q.words).filter((c) => !c.base).map((c) => c.k), dimsAsked = askedOf(text, [], false, null).asks.filter((a) => a.dims), named = (p) => { if (!S.several(p) || S.kind(p) === "farg") return []; const vs = S.variantsOf(p); return vs.map((v, i) => i).filter((i) => { const ws = S.norm(vs[i].title).split(/[^a-zåäö0-9]+/).filter(Boolean); return !isDim(vs[i].title) && ws.length && ws.every((w) => raw.includes(w)); }); };
      /* the one variant the question is about, when it says which: a size, a colour or its name */
      const which = (p) => { if (!S.several(p)) return null; const vs = S.variantsOf(p), k = S.kind(p), l = dimsAsked.length ? vs.map((v, i) => i).filter((i) => dimsAsked.every((a) => meets(p, a, i) === true)) : cols.length && k === "farg" ? vs.map((v, i) => i).filter((i) => cols.every((c) => varFam(p, i).includes(c))) : named(p); return l.length ? l.find((i) => !vs[i].soldOut) ?? l[0] : null; };
      const vsOf = (l) => { const o = {}; l.forEach((p) => { const i = which(p); if (i != null) o[p.handle] = i; }); return Object.keys(o).length ? o : null; };
      if (word(STOCK_ASK) || / (kommer|får ni) .*(tillbaka|åter|in igen) | come back /.test(rt)) return fact(few.flatMap((p) => { const i = which(p); return i == null ? F.stock(p) : S.isGone(p.handle, i) ? [`${p.name}${J} i ${J}${oneT(p, S.variantsOf(p)[i])}${J} är slut just nu.`, ...F.has(p).slice(0, 1), mailMe()] : window.RQ_WHEN(F.has(p), [`Ja, ${p.name}${J} finns i ${J}${oneT(p, S.variantsOf(p)[i])}${J}.`]); }), few, { vs: vsOf(few) });
      if (word(PRICE_ASK)) { if (few.length === 1) return fact(F.price(few[0], which(few[0])), few, { vs: vsOf(few) });
        const l = byPrice(live(kin).length ? live(kin) : kin), lo = l[0], hi = l[l.length - 1]; return fact([`Billigast är ${lo.name}, ${cost(lo)}.`, ...(hi !== lo ? [`Dyrast är ${hi.name}, ${cost(hi)}.`] : [])], l.slice(0, 3)); }
      if (solo && S.several(solo) && (dimsAsked.length || cols.length) && !(cols.length && S.kind(solo) !== "farg" && !dimsAsked.length)) { const i = which(solo), v = i != null && S.variantsOf(solo)[i], vs = v ? { [solo.handle]: i } : null;
        if (v && !v.soldOut && q.max && v.price > q.max) return fact(F.price(solo, i), few, { vs });
        if (v && !v.soldOut) return fact([`${HAVE.test(t) || / (finns|kan|får|does|is|can) /.test(rt) ? "Ja, " : ""}${solo.name}${J} finns i ${J}${oneT(solo, v)}${J} och kostar ${J}${kr(v.price)}${J}.`], few, { vs });
        if (v) return fact([`${solo.name}${J} i ${J}${oneT(solo, v)}${J} är slut just nu.`, ...F.has(solo).slice(0, 1), mailMe()], few, { vs });
        return fact([dimsAsked.length ? "I den storleken har vi den inte." : "Den har vi inte i den färgen.", ...F.has(solo)], few); }
      if (has(SIZE_ASK) && !inGeneral) { const l = few.map((p) => [p, F.size(p)]), known = l.filter((x) => x[1]); return known.length ? fact([...known.flatMap((x) => x[1]), known.length < l.length ? "För övriga står måtten på produktsidan när vi har dem." : ""], few) : fact([RQ.CATALOG ? "Måtten på den har jag inte. Skriv till oss, så tar vi reda på dem." : "Exakta mått visas på produktsidan när produkten är verifierad. Prova den gärna i ett foto av ditt rum i Mitt rum."], few, RQ.CATALOG ? askUs : {}); }
      if (has(COLOR_ASK) && !cols.length && (solo || few.length === 1) && !colorIn(q.words).length) return fact(F.colors(few[0]), [few[0]]);
      if (cols.length && solo && !colorIn(q.words).some((c) => c.base)) return fact(colorsOf(solo).includes(cols[0]) ? [COLOR_YES[cols[0]]] : [...(S.several(solo) && S.kind(solo) === "farg" ? ["Den har vi inte i den färgen."] : []), ...F.colors(solo)], [solo]);
      if (word(CERT) && !word(MAT_ASK) && (!inGeneral || HAVE.test(t))) return fact(few.flatMap((p) => F.says(p, ["certifi"]) || []).length ? few.flatMap((p) => { const s = F.says(p, ["certifi"]); return s ? [`Så här står det om ${p.name}:`, ...s] : []; }) : [RQ.CATALOG ? "Om den är vegansk eller certifierad står det på produktsidan. Står det inget där, skriv till oss." : "Om något är veganskt eller certifierat visas på produktsidan när produkten är verifierad."], few);
      if (!inGeneral && few.length === 1 && q.rooms.length && / (kan (jag|man|vi)|går|passar|funkar|fungerar|can i|does|will|would) /.test(rt) && / (i|på|in) /.test(rt) && !HAVE.test(t) && !word(PETS)) { const p = few[0], r = q.rooms.filter((x) => p.rooms.includes(x)), low = (x) => (RQ.roomById(x) || { name: x }).name.toLowerCase(); if (p.rooms.length) return fact(r.length ? [`Ja, ${p.name}${J} är tänkt för${J} ${row(p.rooms.map(low))}${J}.`] : [`${p.name}${J} är tänkt för${J} ${row(p.rooms.map(low))}${J}.`, "I andra rum går det ofta bra, men tänk på slitage, fukt och att måtten stämmer."], [p]); }
      if (word(MAT_ASK) && !inGeneral) { const l = few.filter((p) => p.material); return l.length ? fact(["Så här står det om materialet:", ...l.map((p) => (l.length > 1 ? `${p.name}${J}: ${J}${p.material}` : p.material)), ...(word(CERT) ? (F.says(l[0], ["certifi"]) || [RQ.CATALOG ? "Om den är vegansk eller certifierad står det på produktsidan. Står det inget där, skriv till oss." : "Om något är veganskt eller certifierat visas på produktsidan när produkten är verifierad."]) : [])], few) : fact(["Vad den är gjord av har jag inte uppgift om. Skriv till oss, så tar vi reda på det."], few, askUs); }
      if (has(CARE_ASK) && !inGeneral && (solo || few.length === 1) && !word(PETS)) { const c = F.care(few[0]); if (c.length) return fact([...c, "Skötselråden för varje produkt står under Material och skötsel på produktsidan."], [few[0]]); if (RQ.CATALOG && theOne) return fact(["Skötselråden för den har jag inte. Skriv till oss, så tar vi reda på dem innan du köper."], [few[0]], askUs); }
    }
    // details the product itself says ("Sockel: E27"); what it does not say, we do not know
    if (word(SPEC) && !advice && !inGeneral && (few.length || q.words.some((w) => LAMP.test(w)))) { const l = few.length ? few : live(RQ.PRODUCTS).filter(isLampP).slice(0, 3), asked = raw.filter((w) => SPEC.some((s) => s.split(" ")[0] === w || w === s)), said = l.map((p) => [p, F.says(p, asked)]).filter((x) => x[1]);
      if (said.length) return fact(said.flatMap(([p, s]) => [`Så här står det om ${p.name}:`, ...s]), said.map((x) => x[0]));
      return fact([RQ.CATALOG ? "Det står inte i uppgifterna vi har om den. Skriv till oss, så tar vi reda på det." : "Det kan jag inte svara säkert på än. Sådana tekniska uppgifter visas på produktsidan när produkten är verifierad."], l, RQ.CATALOG ? askUs : {}); }
    /* "tål ullmattan golvvärme?": what the product says, else we find out. The bank goes first when it knows the subject well */
    if (few.length && / (tål|klarar|funkar|fungerar|håller) /.test(rt.slice(0, 12)) && !q.rooms.length && !has(CARE_ASK) && !inGeneral) { const kb = RQ.kbAnswer && RQ.kbAnswer(text); if (!(kb && kb.score >= 5)) return fact([RQ.CATALOG ? "Det står inte i uppgifterna vi har om den. Skriv till oss, så tar vi reda på det." : "Det kan jag inte svara säkert på än. Sådana tekniska uppgifter visas på produktsidan när produkten är verifierad."], [few[0]], RQ.CATALOG ? askUs : {}); }
    const useP = solo || (byCat.length && byCat.length <= 2 ? byCat[0] : null);
    // hanging pictures when you may not drill: no holes, and the magazine's renting tips
    const rentNow = word(RENT.filter((w) => w !== "rent")) || (word(["rent"]) && RQ.isEnglish(text));
    const art = (useP && useP.cat === "tavlor-vaggar") || raw.some((w) => /^(tavl|affisch|poster|print|picture|frame|konst|art$|artwork)/.test(w));
    if (rentNow && art && (has(USE_ASK) || raw.some((w) => /^(häng|hang|sätta|put)/.test(w)))) return none(["Utan att borra: ställ tavlan på en hylla eller byrå och luta den mot väggen, eller häng den med självhäftande tavelkrokar som går att ta bort. Kolla hur mycket krokarna bär.", "Fler tips för dig som hyr:"], { help: { route: "artikel-hyresvanlig-inredning", label: "Hyresvänlig inredning" }, picks: ["affisch-linje-ekram", "affisch-horisont-ekram"].map(RQ.byHandle).filter((p) => p && priceOk(p, q.max)) });
    if (has(USE_ASK) && useP && (useP.use || []).length) return none(useP.use.slice(0, 2), { picks: solo ? [solo] : byCat });
    // a stuffy smell: air first, then a scented candle
    if (word(SCENT) && !namedHit) { const g = live(RQ.PRODUCTS).find((p) => /doftljus/.test(S.norm(p.name)) && priceOk(p, q.max)); if (g) return none(["Vädra en stund först, sedan gör ett doftljus rummet varmare.", g.short].filter(Boolean), { picks: [g] }); }
    const pets = word(PETS);
    if (pets && namedHit && !has(CARE_ASK)) {
      const ps = (one.length ? one : RQ.PRODUCTS.filter((p) => q.named.some((w) => namesIt(p, w)))).slice(0, 2);
      return none(["Med husdjur hemma är det bra med saker som tål att borstas och torkas av. Så sköter du det här:", ...new Set(ps.flatMap(F.care))], { picks: ps });
    }
    if (word(POP)) { const fav = []; const own = live(RQ.PRODUCTS); [...own.filter((p) => p.featured), ...own].forEach((p) => { if (fav.length < 3 && !fav.some((f) => f.cat === p.cat)) fav.push(p); }); return none([window.RQ_WHEN("Butiken har precis börjat, så jag vet inte än vad som säljer mest. Det här är våra egna favoriter:", "Vad som säljer mest har jag ingen lista över, men det här är våra egna favoriter:")], { picks: fav }); }
    if (has(CARE_ASK)) {
      const mat = Object.keys(MATERIAL).find((k) => MATERIAL[k].some((w) => q.words.includes(w)));
      const own = !mat && RQ.PRODUCTS.filter((p) => q.named.some((w) => namesIt(p, w)));
      const ps = live(mat ? RQ.PRODUCTS.filter((p) => (p.care || []).includes(mat)) : own || []);
      const say = mat ? [RQ.CARE[mat]].filter(Boolean) : ps.length ? F.care(ps[0]) : [];
      return none([...say, "Skötselråden för varje produkt står under Material och skötsel på produktsidan."], { picks: ps.slice(0, 3) });
    }
    const colors = colorIn(q.words), colorAsk = has(COLOR_ASK), furn = !!(ns && ns.asked);
    const within = (hs) => tips(hs).filter((p) => priceOk(p, q.max));
    // something we do not sell, asked for: a plain no, and what we have for it (alone, unless you also named something we do sell)
    if (furn && !namedHit) {
      const ps = within(ns.e.h), near = ps.length ? null : byPrice(tips(ns.e.h))[0];
      return none([ns.e.say, ...(ps.length ? (ns.e.on ? [ns.e.on] : []) : near ? [`Under ${kr(q.max)} har jag inget till det. Det här ligger närmast:`] : [])], { picks: ps.length ? ps : near ? [near] : [], tags: near ? ["Närmast"] : null, no: true });
    }
    // a thing we sell, asked for with a size, material, shape, colour, pack or price: only what is all of that, or a plain no for each part that is not
    const lamp0 = q.words.some((w) => LAMP.test(w) || /^läs/.test(w) || /^read/.test(w));
    const ask = askedOf(text, colors, lamp0, q.max), asking = ASKFOR.test(rt) || raw.length <= 5;
    const ownAll = asking && !furn ? byPrice(pairEn.length ? pairEn : sharper(RQ.PRODUCTS.filter((p) => ask.thing.some((w) => namesIt(p, w))), ask.thing)) : [];
    // how many come in one ("how many candle holders come in a pack?"): what the pack holds
    if (HOWMANY.test(rt) && /(?:^| )(?:pack|paket|förpackning|förpackningen|ingår|set|setet|come in|comes in)(?: |$)/.test(rt)) { const ps = byPrice(RQ.PRODUCTS.filter((p) => askedOf(text, colors, false, null).thing.some((w) => namesIt(p, w)))).slice(0, 2);
      if (ps.length) return none(ps.map((p) => (packOf(p) > 1 ? `I ${p.name} ingår ${packOf(p)} st.` : `${p.name} säljs en och en.`)), { picks: ps }); }
    // how many of a thing we have ("hur många lampor har ni?"): the count and all of them
    if (ownAll.length && HOWMANY.test(rt) && /(?:^| )(?:har ni|finns det|säljer ni|do you have|do you sell|have you got)(?: |$)/.test(rt)) return none([ownAll.length === 1 ? "Just nu har vi en, den här:" : `Just nu har vi ${ownAll.length} sådana:`], { picks: ownAll.slice(0, 4) });
    /* "har ni något i mässing?", "något i glas": by material, from what each thing is made of */
    const mats = !ask.thing.length && ask.asks.length && ask.asks.every((a) => a.mat || a.max) ? ask.asks.filter((a) => a.mat) : [];
    if (mats.length && !q.rooms.length && (HAVE.test(t) || /^ ?(något|nåt|någonting|saker|allt|visa|something|anything|things|show) /.test(rt))) { const l = live(RQ.PRODUCTS).filter((p) => ask.asks.every((a) => meets(p, a) === true)), m = `${J} ${MAT_NAME[mats[0].mat]}`; return none([l.length ? `Det här har vi i${m}${J}.` : `Vi har inget i${m}${J} just nu.`], { picks: byPrice(l).slice(0, 3), fact: true }); }
    let only = null, sure = true, vs = null;
    if (ownAll.length && ask.asks.length && !(advice && ask.asks.every((a) => a.size))) { /* "hur stor matta behöver jag?" is advice */
      /* one size or colour of it must be all of that at once: 200 × 300 and under 3 000 kr */
      const fit = (p, gone) => S.variantsOf(p).findIndex((v, i) => (gone || !v.soldOut) && ask.asks.every((a) => meets(p, a, i) === true)), full = ownAll.filter((p) => fit(p) >= 0), out = full.length ? [] : ownAll.filter((p) => fit(p, true) >= 0);
      const inSize = ask.asks.some((a) => a.dims || a.len), inCol = ask.asks.some((a) => a.color), byV = ask.asks.some((a) => a.max) || (inSize && full.concat(out).some((p) => S.kind(p) === "storlek")) || (inCol && full.concat(out).some((p) => S.kind(p) === "farg")), mark = (l, gone) => { const o = {}; l.forEach((p) => { const i = fit(p, gone); if (S.several(p) && byV && !(i === S.firstOf(p.handle) && !gone)) o[p.handle] = i; }); return Object.keys(o).length ? o : null; };
      if (full.length) { only = full; vs = mark(full);
        if (full.length === 1 && inSize && !inCol && S.kind(full[0]) !== "storlek") { const p = full[0], z = S.sizeOf(p, S.firstOf(p.handle)); return none([`${HAVE.test(t) ? "Ja, " : ""}${p.name}${J}${S.norm(p.name).includes(S.norm(S.measure(p, z).t).replace(/ cm$/, "")) ? "" : ` finns i ${J}${S.measure(p, z).t}${J} och`} kostar ${J}${cost(p)}${J}.`], { picks: [p], fact: true }); }
        if (full.length === 1 && S.several(full[0]) && byV) { const p = full[0], v = S.variantsOf(p)[fit(p)]; return none([`${HAVE.test(t) ? "Ja, " : ""}${p.name}${J} finns i ${J}${oneT(p, v)}${J} och kostar ${J}${kr(v.price)}${J}.`], { picks: [p], vs: { [p.handle]: fit(p) }, fact: true }); } }
      else if (out.length) { const p = out[0], i = fit(p, true); return none([S.several(p) ? `${p.name}${J} i ${J}${oneT(p, S.variantsOf(p)[i])}${J} är slut just nu.` : `${p.name} är slut just nu.`, ...(S.isSoldOut(p) ? [] : F.has(p).slice(0, 1)), mailMe()].filter(Boolean), { picks: [p, ...(S.isSoldOut(p) ? alike(p, 2) : [])], vs: S.several(p) ? { [p.handle]: i } : null, fact: true }); }
      else { const ps = ownAll.slice(0, 3); let say = notSo(ps, ask.asks);
        /* each part is true, but not of the same one: what the size you asked for costs */
        if (!say.length && q.max) { const l = ps.map((p) => [p, S.variantsOf(p).findIndex((v, i) => ask.asks.every((a) => a.max || meets(p, a, i) === true))]).filter((x) => x[1] >= 0); say = l.flatMap(([p, i]) => F.price(p, i)); if (say.length) vs = Object.fromEntries(l.filter(([p]) => S.several(p))); }
        if (say.length) return none(say, { picks: ps, vs, fact: true }); sure = false; }
    }
    const known = q.rooms.length || q.needs.length || q.cats.length || q.styles.length || q.colors.length || colors.length || colorAsk || q.gift || namedHit || furn;
    /* "något till soffan" and nothing more: what goes there, not advice about the room */
    const bareAsk = ns && ns.at && !colors.length && !raw.some((w) => !SMALL.has(w) && !FILL.test(w) && !PLACE.test(w) && !nsWords.includes(w) && !/^(tips|förslag|idéer|passar|nåt|någonting|fint|snyggt|what|goes|suits|with|ideas)$/.test(w));
    if (bareAsk && ns.e.on && within(ns.e.h).length) return none([ns.e.on.replace(/(?: till exempel)?:$/, /passar|har vi|suits/.test(ns.e.on) ? " till exempel det här." : ":")], { picks: within(ns.e.h), fact: true });
    // the place you decorate ("något till soffbordet") when nothing else in the question says what you want
    if (!known && ns && ns.at && /(?:passar|har vi)(?: till exempel)?:$/.test(ns.e.on) && within(ns.e.h).length) return none([ns.e.on.replace(/(?: till exempel)?:$/, " till exempel det här.")], { picks: within(ns.e.h) });
    // renting: what needs no holes in the wall
    const rent = word(RENT.filter((w) => w !== "rent")) || (word(["rent"]) && RQ.isEnglish(text));
    if (rent) return none(["När du hyr gör textilier, lampor och tavlor som lutar mot väggen mest, och inget av det kräver hål. En sladdlös lampa kan stå var som helst."], { help: { route: "artikel-hyresvanlig-inredning", label: "Hyresvänlig inredning" }, picks: within(["affisch-linje-ekram", "plad-ullblandning-havre", "svamp-uppladdningsbar-lampa"]) });
    // the cheapest of what you asked about, or of everything
    if (word(CHEAP)) {
      // the cheapest of the thing you named ("vilken lampa under 300 kr är billigast?"): only that thing, and a plain no when none is that cheap
      const kind0 = byPrice(live(RQ.PRODUCTS).filter((p) => ask.thing.some((w) => namesIt(p, w)))), kin = kind0.filter((p) => priceOk(p, q.max));
      if (kind0.length && !kin.length) return none([lamp0 ? `Under ${kr(q.max)} har vi ingen lampa.` : `Under ${kr(q.max)} har vi ${kind0.length > 1 ? "dem" : "den"} inte.`, `Billigast är ${kind0[0].name}, ${cost(kind0[0])}.`], { picks: kind0.slice(0, 1), tags: ["Billigast"] });
      if (kin.length) return none([`Billigast är ${kin[0].name}, ${cost(kin[0])}.`], { picks: kin.slice(0, 3) });
      const r = known ? RQ.rank(q, q.max) : [], top = r.length ? r[0].s : 0;
      const ps = byPrice(r.length ? r.filter((x) => x.s >= top * 0.7).map((x) => x.p) : live(RQ.PRODUCTS).filter((p) => priceOk(p, q.max))).slice(0, 3);
      if (ps.length) return none([r.length ? `Billigast är ${ps[0].name}, ${cost(ps[0])}.` : "Det billigaste vi har just nu:"], { picks: ps });
    }
    // the most expensive, the same way
    if (word(DEAR)) {
      const r = known ? RQ.rank(q, q.max) : [], top = r.length ? r[0].s : 0;
      const PX = (p) => (p.vinfo ? S.priceRange(p).max : p.price), kindD = live(RQ.PRODUCTS).filter((p) => ask.thing.some((w) => namesIt(p, w)) && priceOk(p, q.max));
      const ps = (kindD.length ? kindD : r.length ? live(r.filter((x) => x.s >= top * 0.7).map((x) => x.p)) : live(RQ.PRODUCTS).filter((p) => priceOk(p, q.max))).sort((a, b) => PX(b) - PX(a)).slice(0, 3);
      if (ps.length) return none([`Dyrast är ${ps[0].name}, ${kr(PX(ps[0]))}.`], { picks: ps, vs: S.several(ps[0]) ? { [ps[0].handle]: S.variantsOf(ps[0]).findIndex((v) => !v.soldOut && v.price === PX(ps[0])) } : null });
    }
    if (pets && !known) return none(["Saker för husdjur har vi inte, bara inredning. Med husdjur hemma håller textilier som går att tvätta och stadiga saker i stengods bäst.", "Det här går att tvätta:"], { picks: washable().filter((p) => priceOk(p, q.max)).slice(0, 3) });
    // only a price ("något för under hundralappen"): what there is for that money, one of each kind first
    if (!known && q.max) { const ps = byPrice(live(RQ.PRODUCTS).filter((p) => priceOk(p, q.max))).reverse(), low = byPrice(live(RQ.PRODUCTS))[0], mix0 = []; ps.forEach((p) => { if (mix0.length < 3 && !mix0.some((x) => x.cat === p.cat)) mix0.push(p); }); ps.forEach((p) => { if (mix0.length < 3 && !mix0.includes(p)) mix0.push(p); });
      return ps.length ? none([`Det här kostar högst ${kr(q.max)}.`], { picks: mix0 }) : low ? none([`Under ${kr(q.max)} har vi inget just nu.`, `Billigast är ${low.name}, ${cost(low)}.`], { picks: [low], tags: ["Billigast"] }) : none([`Under ${kr(q.max)} har vi inget just nu.`]); }
    // not understood: no advice pulled from a hat and no products that only look like an answer
    if (!known) return none(["Det där kan jag inte svara på än. Jag kan hjälpa dig med inredning, material, ljus, färg och mått, och med allt på RumIQ."], { unknown: true, wish: HAVE.test(rt) ? wishOf(raw, rt) : "" });
    const parts = [], craft = has(CRAFT);
    if (craft) parts.push("Hur du gör själva jobbet kan jag inte ge råd om, men jag kan föreslå färger och saker som passar i rummet.");
    if (furn) parts.push(ns.e.say);
    // what the products must be: in the room you named, a lamp when you said lamp, in the colour you asked for
    const base = colors.find((c) => c.base) || (colorAsk && colors[0]);
    const asked = colors.filter((c) => !c.base), gone = asked.filter((c) => lacks(c.k)), ok = asked.filter((c) => !lacks(c.k));
    if (!base) gone.forEach((c) => parts.push(MISSING[c.k][0]));
    const want = base ? COLOR_GOES[base.k][1] : colorAsk && !colors.length ? ["beige", "ek", "salvia"] : [...ok.map((c) => c.k), ...gone.flatMap((c) => MISSING[c.k][1])];
    const lamp = q.words.some((w) => LAMP.test(w) || /^läs/.test(w) || /^read/.test(w)); // reading light is a lamp, not a candle
    const inRoom = (p) => !q.rooms.length || q.rooms.some((r) => p.rooms.includes(r));
    const fitsBy = (o) => (p) => (!o.room || inRoom(p)) && (!o.lamp || !lamp || isLampP(p)) && (!o.color || !want.length || colorsOf(p).some((c) => want.includes(c)));
    const toneOf = (k) => (RQ.TONES.find((x) => (FAMILY[x.id] || x.id) === k) || {}).hex || live(RQ.PRODUCTS).flatMap((p) => p.tone).find((h) => fam(h) === k); /* a blue of our own when the range has one */
    const hexes = (o) => (o.color ? want.map(toneOf).filter(Boolean) : []);
    const match = (mx, o = { room: 1, lamp: 1, color: 1 }) => RQ.rank({ ...q, max: mx, colors: hexes(o), rooms: o.room ? q.rooms : [] }, mx).filter((x) => fitsBy(o)(x.p));
    const fitting = (mx) => match(mx);
    // asked for a thing we only have relatives of ("golvlampa" when there are table lamps): say that first
    const exact = (w) => RQ.PRODUCTS.some((p) => nameWords(p).some((n) => n.includes(w) || (stem(w) && n.endsWith(stem(w))) || S._sing(w).some((x) => x.length >= 5 && n.endsWith(x)) || (sameStart(n, w) >= 4 && sameStart(n, w) >= Math.min(n.length, w.length) - 2)) || enWords(p).some((n) => n === w || n + "s" === w || n === w.replace(/(?:es|s)$/, ""))); // an English name is exact too ("cushion")
    /* "har ni skålar?" when nothing we sell is called that: a plain no first, then what is nearest */
    const noun = HAVE.test(rt) ? wishOf(raw, rt) : "", gone1 = noun && !noun.includes(" ") && noun.length >= 4 && !namedHit && !furn && !colorIn([noun]).length && !GENERIC.test(noun) && !RQ.PRODUCTS.some((p) => namesIt(p, noun)) && !Object.values(LEX.rooms).flat().includes(noun) ? noun : "";
    const miss = !only && !gone1 && q.named.find((w) => w.length >= 7 && !exact(w) && RQ.PRODUCTS.some((p) => namesIt(p, w)));
    if (gone1) parts.push(`Nej, ”${J}${gone1}${J}” hittar jag inte i sortimentet just nu.`, "Det här ligger närmast:");
    if (miss) parts.push(`Just ”${miss}” har vi inte i sortimentet än. Det här ligger närmast.`);
    // one piece of advice at a time, so the answer stays short: colours when you asked about colour, then a gift, then what you asked for or the room
    // reading: the lamp whose own text says it is for where you read
    const readUse = (p) => [...(p.use || []), p.short, p.story].filter(Boolean).flatMap((x) => x.match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).find((u) => /läser|läsa|läslampa/i.test(u));
    const reader = lamp && raw.some((w) => /^(läs|read)/.test(w)) && live(RQ.PRODUCTS).find((p) => isLampP(p) && readUse(p) && priceOk(p, q.max));
    const lampOk = live(RQ.PRODUCTS).some((p) => isLampP(p) && priceOk(p, q.max) && inRoom(p));
    const room0 = q.rooms[0], roomFirst = room0 && ROOM_ADVICE[room0] && !LIVING.includes(room0) && !lamp;
    const n0 = parts.length;
    if (base) parts.push(COLOR_GOES[base.k][0]);
    else if (colorAsk && !colors.length) parts.push("Välj en bas, en varm ton och en kontrast. Till exempel havre som bas, ek för värmen och salvia eller grafit som kontrast.");
    else if (ok.length && !q.needs.length) parts.push((COLOR_SAY[ok[0].k] && !q.words.includes(ok[0].k) && toneSold(ok[0].k) ? COLOR_SAY[ok[0].k] + " " : "") + COLOR_GOES[ok[0].k][0]);
    else if (gone.length || furn || craft || miss || gone1) { /* already said what matters */ }
    else if (reader) parts.push(`Av våra lampor är ${reader.name} bäst att läsa vid.`, readUse(reader));
    else if (word(SMALLSPACE) || (q.words.some((w) => /^(liten|litet|lilla|små|small)$/.test(w)) && word(["större", "bigger", "larger"]))) parts.push(room0 === "badrum" ? SMALL_SAY.badrum : SMALL_SAY.home);
    else if (q.words.some((w) => /^(liten|litet|lilla|små|small|tiny)$/.test(w)) && LIVING.includes(room0)) parts.push(SMALL_SAY.room);
    else if (word(KIDS)) parts.push(KIDS_SAY);
    else if (pets) parts.push("Med husdjur hemma håller textilier som går att tvätta och stadiga saker i stengods bäst.");
    else if (raw.some((w) => STYLE_SAY[w])) parts.push(STYLE_SAY[raw.find((w) => STYLE_SAY[w])]);
    else if (q.gift && word(["värd","värden","värdinna","värdinnan","värdarna","värdparet","middagsbjudning","middagsbjudningen","bjuden","host","hostess","hosts"])) parts.push(RQ.CATALOG ? "Till värden passar något litet som kommer till användning direkt: ljus, något till bordet eller en mjuk textil." : "Till värden passar något som hör till bordet: en servett i lin, en tablett eller en skål i stengods.");
    else if (q.gift) parts.push(GIFT_SAY);
    else if (q.occ.includes("inflyttning")) parts.push("Grattis till flytten! Börja med ljuset och en fast plats för det du använder varje dag, så känns det som hemma fortare.");
    else if (ROOM_WARM[room0] && q.needs.includes("detaljer")) parts.push(ROOM_WARM[room0]);
    else if (roomFirst) parts.push(ROOM_ADVICE[room0]);
    else if (q.needs[0]) parts.push(ADVICE[lampOk || q.needs.length < 2 ? q.needs[0] : q.needs.find((n) => n !== "ljus")]); // lamp advice only when a lamp can be shown
    else if (room0 && ROOM_ADVICE[room0]) parts.push(ROOM_ADVICE[room0]);
    else if (q.styles.length) parts.push(RQ.STYLES[q.styles[0]].text);
    /* soft: only the general advice for a room, a need or a style. firm: something read from the question (colours, reading, a small home, a gift ...) */
    const SOFT = [...Object.values(ROOM_WARM), ...Object.values(ROOM_ADVICE), ...Object.values(ADVICE), ...Object.values(RQ.STYLES).map((x) => x.text), FITS_SAY];
    const colourLed = !!(base || (colorAsk && !colors.length) || (ok.length && !q.needs.length));
    const firm = !!furn || craft || (!colourLed && parts.length > n0 && !SOFT.includes(parts[n0]));
    let ranked = fitting(q.max);
    // the thing you named comes alone ("har ni gardiner?" shows the curtains, not a vase next to them); "ljus" is light, not only candles
    const own0 = ranked.filter((x) => q.named.some((w) => !/^(ljus|light|lights)$/.test(w) && namesIt(x.p, w)) && (!only || only.includes(x.p))), sharp = pairEn.length ? pairEn : sharper(own0.map((x) => x.p), q.named), own = own0.filter((x) => sharp.includes(x.p));
    if (own.length) { ranked = own; if (HAVE.test(t) && sure && parts.length === 1 && SOFT.includes(parts[0])) parts.length = 0; const shopQ = HAVE.test(t) || LISTQ.test(rt) || raw.length <= 3, none0 = shopQ && own.every((x) => S.isSoldOut(x.p)); if (!shopQ && own.some((x) => !S.isSoldOut(x.p))) ranked = own.filter((x) => !S.isSoldOut(x.p));
      if (none0) { if (parts.length === 1 && SOFT.includes(parts[0])) parts.length = 0; const p = own[0].p, l = alike(p, 2); parts.unshift(`${p.name} är slut just nu.`, ...(mailMe() ? [mailMe()] : []), ...(l.length ? ["Det här ligger närmast och går att köpa nu:"] : [])); ranked = [...own.slice(0, 1), ...l.map((x) => ({ p: x, s: own[0].s, why: [] }))]; }
      else if (LISTQ.test(rt) && !advice && !solo && sure && (!parts.length || (parts.length === 1 && SOFT.includes(parts[0])))) parts.splice(0, parts.length, "Det här har vi.");
      else if (HAVE.test(t) && !parts.length && sure) parts.push("Ja, det här har vi."); else if (!parts.length && own.length === 1) parts.push(`Den vi har är ${own[0].p.name}.`, ...(own[0].p.short ? [own[0].p.short] : [])); }
    // a colour you named that is also in the name ("något i ek") comes first
    const inName = (p) => ok.some((c) => COLOR_WORDS[c.k].some((w) => nameWords(p).some((n) => n === w || n.endsWith(w)) || S.norm(p.name).split(/[^a-zåäö]+/).includes(w)));
    ranked = [...ranked.filter((x) => inName(x.p)), ...ranked.filter((x) => !inName(x.p))];
    if (!parts.length) parts.push(FITS_SAY);
    // three of a kind only when that is what you asked for: among equally good answers, one per category first
    const top = ranked.length ? ranked[0].s : 0, mix = [];
    ranked.forEach((x) => { if (mix.length < 3 && x.s >= top * 0.7 && !mix.some((m) => m.p.cat === x.p.cat)) mix.push(x); });
    ranked.forEach((x) => { if (mix.length < 3 && !mix.includes(x)) mix.push(x); });
    if (parts.some((x) => /Börja med ljuset/.test(x)) && !mix.some((m) => RQ.sortOf(m.p.handle) === "lampa")) { /* the advice says lamps: a lamp first (audit 3 dec) */
      const lamp = ranked.find((x) => RQ.sortOf(x.p.handle) === "lampa");
      if (lamp) { mix.unshift(lamp); mix.length = Math.min(mix.length, 3); } }
    const picks = mix.map((x) => x.p);
    // a small home and a child's room: the things that say it best, unless you named something
    const pick = (hs) => { const ps = within(hs); if (ps.length && !q.cats.length && !namedHit && !q.rooms.length) picks.splice(0, picks.length, ...ps); };
    if (parts[0] === SMALL_SAY.home) pick(["flatad-forvaringskorg", "dagsljus-linnegardin-2-pack", "svamp-uppladdningsbar-lampa"]);
    if (parts[0] === KIDS_SAY) pick(["flatad-forvaringskorg", "forvaringslada-filt"]);
    if (reader) { const i = picks.indexOf(reader); if (i) { if (i > 0) picks.splice(i, 1); picks.unshift(reader); picks.length = Math.min(picks.length, 3); } }
    let tags = null;
    // "jag har 1000 kr": a total budget, so the suggestions together stay within it
    if (picks.length > 1 && q.max && BUDGET.test(rt)) {
      const set = []; let sum = 0;
      ranked.filter((x) => !S.isSoldOut(x.p)).forEach((x) => { if (set.length < 3 && sum + P0(x.p) <= q.max && !set.some((p) => p.cat === x.p.cat)) { set.push(x.p); sum += P0(x.p); } });
      if (set.length < 2) { set.length = 0; sum = 0; byPrice(live(ranked.map((x) => x.p))).forEach((p) => { if (set.length < 3 && sum + P0(p) <= q.max && !set.some((x) => x.cat === p.cat)) { set.push(p); sum += P0(p); } }); }
      if (set.length === 1) { picks.splice(0, picks.length, set[0]); parts.push(`Den ryms i din budget på ${kr(q.max)}.`); }
      if (set.length > 1) { picks.splice(0, picks.length, ...set); parts.push(`Tillsammans kostar de ${kr(sum)}, inom din budget på ${kr(q.max)}.`); }
    }
    if (!picks.length && lamp && q.max && live(RQ.PRODUCTS).some(isLampP) && !live(RQ.PRODUCTS).some((p) => isLampP(p) && P0(p) <= q.max)) {
      // no lamp at that price at all: say so, and name the cheapest lamp, and the cheapest in the colours that suit when that is another one
      const low = byPrice(live(RQ.PRODUCTS).filter((p) => isLampP(p) && (!q.rooms.length || inRoom(p))))[0] || byPrice(live(RQ.PRODUCTS).filter(isLampP))[0];
      const col = want.length ? byPrice(fitting(null).map((x) => x.p))[0] : null;
      picks.push(low); tags = ["Billigast"];
      const say = [`Under ${kr(q.max)} har vi ingen lampa. Billigast är ${low.name}, ${cost(low)}.`];
      if (col && col !== low) { picks.push(col); tags.push("Passar färgerna"); say.push(`I färgerna som passar är ${col.name} billigast, ${cost(col)}.`); }
      if (HAVE.test(t)) parts.splice(0, parts.length, ...say); else parts.push(...say); // "har ni …?" is answered first, without advice in front
    }
    if (!picks.length && !lamp && namedHit && q.rooms.length && (HAVE.test(t) || LISTQ.test(rt) || /^(något|en|ett)$/.test(raw[0]))) { /* a rug for the hall, when ours is meant for other rooms: it is shown, and said so */
      const ps = byPrice(live(sharper(RQ.PRODUCTS.filter((p) => q.named.some((w) => namesIt(p, w))), q.named)).filter((p) => priceOk(p, q.max))).slice(0, 3);
      if (ps.length) { picks.push(...ps); parts.splice(0, parts.length, "Vi har ingen som är tänkt just för det rummet, men det här kan gå bra om måtten stämmer."); } }
    if (!picks.length && lamp && q.rooms.length) {
      // a lamp for a room none of ours is made for: the bathroom gets a plain no, other rooms the lamps that can stand there
      const ls = byPrice(live(RQ.PRODUCTS).filter((p) => isLampP(p) && priceOk(p, q.max)));
      if (q.rooms.includes("badrum")) { if (HAVE.test(t)) parts.length = 0; parts.push("Lampor för badrum har vi inte."); const c = live(RQ.PRODUCTS).filter((p) => !isLampP(p) && p.rooms.includes("badrum") && p.cat === "belysning-atmosfar" && priceOk(p, q.max)); if (c.length) { parts.push("För stämningen finns det här:"); picks.push(...c.slice(0, 2)); } }
      else if (ls.length) { parts.push("Ingen av våra lampor är tänkt just för det rummet, men de kan stå där också."); picks.push(...ls.slice(0, 3)); }
    }
    if (!picks.length) [GIFT_SAY, FITS_SAY].forEach((x) => { const i = parts.indexOf(x); if (i > -1) parts.splice(i, 1); }); // "here are…" only when there is something to show
    if (!picks.length && !(lamp && q.rooms.includes("badrum"))) {
      // never a dead end: the nearest thing as a card, and what fits the room within the budget without the colour
      const cheapestOf = (l) => byPrice(live(l.map((x) => x.p)))[0];
      const near = cheapestOf(fitting(null)) || cheapestOf(match(q.max, { lamp: 1, color: 1 })) || cheapestOf(match(null, { lamp: 1, color: 1 })) || (!lamp && cheapestOf(match(null, { room: 1 })));
      const loose = (q.max && want.length && !lamp && match(q.max, { room: 1 }).map((x) => x.p).filter((p) => p !== near).slice(0, near ? 2 : 3)) || [];
      if (near) picks.push(near);
      picks.push(...loose);
      // each card says why it is there: the nearest one, and the ones within your budget in another colour
      if (picks.length) tags = [...(near ? ["Närmast"] : []), ...loose.map(() => `Under ${kr(q.max)}, annan färg`)];
      parts.push(q.max && near && loose.length ? `Under ${kr(q.max)} hittar jag inget som passar helt. Här är det som ligger närmast, och det bästa i andra färger.`
        : q.max && near ? `Under ${kr(q.max)} hittar jag inget som passar helt. Här är det som ligger närmast.`
        : q.max && loose.length ? `Under ${kr(q.max)} hittar jag inget i just den färgen. Här är det bästa i andra färger.`
        : near ? "Just det har vi inte än. Här är det som ligger närmast." : "Jag hittar inget i sortimentet som passar just det.");
    }
    // "Billigare förslag" is only offered when there really is something cheaper that fits
    const low = picks.length && !tags ? Math.min(...picks.map(P0)) : 0;
    const cheaper = low && fitting(low - 1).some((x) => !own.length || own.some((o) => o.p === x.p) || q.named.some((w) => namesIt(x.p, w)));
    const soft = SOFT.includes(parts[0]) || /^Just ”/.test(parts[0] || "");
    return { q: text, text: parts, picks, tags, vs, help: null, unknown: false, general: true, soft, firm, no: !!(furn || gone1 || miss || gone.length || (own.length && S.isSoldOut(own[0].p) && picks[0] === own[0].p) || /^(Lampor för badrum|Vi har ingen som|Just det har vi inte|Under )/.test(parts[0] || "")), cheaper: cheaper ? low - 1 : null }; /* no: it says that we do not have it */
  };
  /* the knowledge bank (kunskap.js, founder 18 dec): a question the rules cannot answer, or a general one the bank knows better
     (materials, light, sizes, care, the shop's own tools and plans), gets the bank's answer. A named product, a price or a
     delivery question keeps the rules' own answer. Products: those of the topic's categories, under your limit. */
  /* Skapa fritt from the chat: the wish is already written when the page opens. see = the text, seeOwn = it was the customer's own wish */
  RQ.stylistAnswer = (text, max) => {
    text = RQ.priceWords(text);
    const a0 = answer1(text, max);
    /* asked for by name and not in the range: said by its name, with the way to wish for it */
    const a = a0.unknown && a0.wish ? { ...a0, text: [`Nej, ”${J}${a0.wish}${J}” hittar jag inte i sortimentet just nu.`, "Önska den gärna, så tar vi med det när vi väljer nya saker."], help: { route: "onska", label: "Önska en produkt" }, unknown: false, no: true, more: [] } : a0;
    if (a.hi || a.fact || !RQ.seePrompt) return a;
    const wish = RQ.wantsToSee(text), see = RQ.seePrompt(text, a.kb);
    if (wish && a.kb !== "skapa" && !/^ ?(hur målar|kan man måla|går det att måla)/.test(S.norm(text)) && !(a.help && a.kb && RQ.KB.some((e) => e.id === a.kb && e.site && e.re))) return { ...a, text: ["Ja, det kan du se i en bild. Lägg in ett foto i Skapa fritt, så gör vi om det du skriver och visar före och efter.", "Bilden är en illustration, så kontrollera mått, material och bygglov innan du bygger."], picks: [], tags: null, help: null, unknown: false, general: false, soft: false, cheaper: null, kb: "skapa", see: see || text.trim().replace(/[?.!]+$/, "").replace(/^(kan jag|kan man|kan ni|jag vill|vi vill|jag ska|vi ska|går det att|skulle jag kunna|hjälp mig att)\s+/i, "").replace(/^./, (c) => c.toUpperCase()), more: [] };
    return see ? { ...a, see } : a;
  };
  /* no guessing: a how-question that only got "Den vi har är ..." or a general line, or no answer at all, goes to the closest advice in the
     bank when that covers most of the question. Otherwise the chat says so and offers the closest questions to press. */
  const HOW = /( hur | varför | får man | kan man | får jag | ska man | bör man | brukar man | när ska | när är | vad gör | vad händer | vad betyder | vad är | vilken sida | var ska | var ställer | går det )/;
  const kbPicks = (e, text, max) => {
    const all = live(RQ.PRODUCTS).filter((p) => priceOk(p, max)), star = (l) => l.sort((x, y) => (y.featured ? 1 : 0) - (x.featured ? 1 : 0)), skip = /^(ljus|ljuse|bord|borde|rum|hem|farg|stil)/;
    if (!(e.cats || []).length) return [];
    const by = (words) => { const f = words.filter((w) => w.length >= 4 && !skip.test(w)).flatMap((w) => S._forms(w).filter((x) => !x[2]).map((x) => x[0])); return f.length ? all.filter((p) => S._words(p.name).some((n) => S._sing(n).some((t) => f.some((w) => t === w || (w.length >= 4 && t.endsWith(w)))))) : []; };
    const asked = by(S._words(text)); if (asked.length) return star(asked).slice(0, 3);
    const rs = RQ.parseNeed(text).rooms || [], light = /lampa|lampor|ljuskäll|kelvin/.test((e.a && e.a.join ? e.a.join(" ") : "").toLowerCase()), isWax = (p) => /ljus|kandelab/i.test(p.name) && !/lampa/i.test(p.name), here = (l) => { const f = rs.length ? l.filter((p) => rs.some((r) => p.rooms.includes(r))) : l; return light && f.length && f.every(isWax) ? [] : f; }; /* a question about the hall or the sofa: only things for that room */
    if (e.p) { const own = e.p.map((w) => star(here(by(S._words(w))))[0]).filter((p, i, l) => p && l.indexOf(p) === i); if (own.length) return own.slice(0, 3); }
    const topic = here(by(S._words((e.k || []).slice(0, 3).join(" ")))); if (topic.length) return star(topic).slice(0, 3);
    return star(here(all.filter((p) => e.cats.includes(p.cat) && (!/ljus|lamp|belys/.test(e.id) || /doftljus|levande/.test(e.id) || isLampP(p))))).slice(0, 3); /* a question about light gets lamps, or nothing */
  };
  const answer1 = (text, max) => {
    let r = answer2(text, max); if (r.hi || r.fact || !RQ.kbNear || RQ.isEnglish(text)) return r;
    if (r.kb) { if (r.kb === "stil-ombonat" || !(r.kbs < 6) || (RQ.KB.find((e) => e.id === r.kb) || {}).site) return r;
      const l = RQ.kbNear(text), own = l.find((x) => x.id === r.kb), sh = own ? own.share : 0; if (sh >= 0.5 || (sh >= 0.4 && !(l[0].share > sh + 0.25))) return r;
      r = { ...r, text: ["Det där har jag inget säkert svar på än, och jag gissar hellre inte."], picks: [], tags: null, help: null, unknown: true, general: false, soft: false, cheaper: null, kb: "", more: [] }; }
    const t = " " + S.norm(text).replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim() + " ", first = (r.text || [])[0] || "";
    const shop = /( har ni | finns det | säljer ni | letar efter | jag söker | billig| dyrast| köpa | köper | visa )/.test(t), named = RQ.PRODUCTS.some((p) => { const w = S.norm(p.name.split(/[ ,]/)[0]); return w.length >= 4 && t.includes(" " + w + " "); });
    const thin = !shop && !named && !r.help && HOW.test(t) && (/^(Den vi har är|Ja, det här har vi|Exakta mått visas)/.test(first) || first === FITS_SAY || r.soft);
    if (!r.unknown && !thin) return r;
    const near = RQ.kbNear(text), n0 = near[0];
    if (n0 && !shop && (n0.share >= 0.72 || (n0.share >= 0.55 && n0.strong >= 2))) { const e = n0.e, picks = e.site ? [] : kbPicks(e, text, max); return { ...r, text: typeof e.a === "function" ? e.a() : e.a, picks, tags: null, help: e.go ? { route: e.go[0], label: e.go[1] } : null, unknown: false, general: false, soft: false, cheaper: null, kb: e.id, more: near.slice(1).filter((x) => x.q && x.share > 0.3).slice(0, 2).map((x) => x.q) }; }
    const more = near.filter((x) => x.q && x.share >= 0.28).slice(0, 3).map((x) => x.q);
    if (r.unknown) return { ...r, more };
    return first.startsWith("Den vi har är") && !r.soft ? { ...r, unknown: true, text: ["Det där har jag inget säkert svar på än, och jag gissar hellre inte."], picks: [], tags: null, cheaper: null, general: false, more } : r;
  };
  /* the bank's words, with the things of ours that go with them and two questions to ask next */
  const told = (a, k, text, max) => {
    const t = " " + S.norm(text).replace(/[^\p{L}\p{N} ]/gu, " ") + " ";
    let picks = k.e.site || a.unknown ? [] : a.picks || [];
    if (!k.e.site && k.cats.length) { const own = picks.filter((p) => k.cats.includes(p.cat)); const fit = kbPicks(k.e, text, max), named1 = fit.filter((p) => own.includes(p)); picks = named1.length ? [...named1, ...fit.filter((p) => !named1.includes(p))] : own.length ? own : fit; }
    if (["fasad-farg", "bygglov"].includes(k.e.id)) picks = []; /* a house wall is not sold here */
    picks = picks.slice(0, 3);
    /* two more questions on the same subject, to ask next: the same topic first ("matta-..."), then the same kind of thing */
    const head = k.e.id.split("-")[0], near = (RQ.KB_INREDNING || []).filter((e) => e.id !== k.e.id && /\?$/.test(e.q || ""));
    /* "hur stor matta behöver jag?": the advice, and the sizes ours comes in */
    const mine = !k.e.site && /^(matta|gardin|duk|tavl|affisch|spegel)/.test(k.e.id) && / (stor|stort|storlek|storleken|lång|långa|big|size|large|long) /.test(t) && picks.length === 1 && S.several(picks[0]) && S.kind(picks[0]) === "storlek" ? F.has(picks[0]) : [];
    const more = k.e.site ? [] : k.en ? k.more : [...near.filter((e) => e.id.split("-")[0] === head), ...near.filter((e) => e.id.split("-")[0] !== head && (e.cats || []).some((c) => k.cats.includes(c)))].slice(0, 2).map((e) => e.q);
    return { ...a, text: [...k.text, ...mine], picks, tags: null, vs: null, help: k.go, unknown: false, general: false, soft: false, kb: k.e.id, kbs: k.score, more, cheaper: picks.length ? a.cheaper : null };
  };
  const answer2 = (text, max) => {
    const a = answer0(text, max);
    const eng = RQ.isEnglish(text);
    const own = RQ.kbOwn && !a.hi && RQ.kbOwn(text); if (own) return { ...told(a, own, text, max), fact: false };
    if (!RQ.kbAnswer || a.hi || a.fact) return a;
    if (a.no && !a.soft && S._words(text).length <= 3) return a; /* "en stol": a thing asked for, not advice about chairs and rugs */
    const site = eng && RQ.kbSiteEn && RQ.kbSiteEn(text); if (site) return { ...a, text: site.text, picks: [], tags: null, vs: null, help: site.go, unknown: false, wish: "", general: false, soft: false, kb: site.e.id, more: [], cheaper: null }; /* about RumIQ itself, asked in English */
    if ((eng && !a.unknown && !(RQ.KB_EN && (a.general || a.soft || !a.help || !/^(frakt|returer)$/.test(a.help.route))))) return a;
    const k = RQ.kbAnswer(text); if (!k) return a;
    /* asked for a thing we do not have, on a subject the bank knows ("har ni julpynt?"): the no first, then the first piece of advice */
    if (a.unknown && a.wish && !k.e.site && (!eng || k.en)) return { ...a, text: [`Nej, ”${J}${a.wish}${J}” hittar jag inte i sortimentet just nu.`, k.text[0]], help: { route: "onska", label: "Önska en produkt" }, unknown: false, wish: "", no: true, kb: k.e.id };
    /* English: the advice comes from its own file. Until that is fetched the answer is an honest "not yet"; a shopping question keeps the rules' answer */
    if (eng && !k.e.site && !k.en) return a;
    if (eng && !a.unknown && (k.e.site || k.score < 4 || / (do you (have|sell|ship|deliver)|show me|looking for|cheapest|buy|under \d+) /.test(" " + S.norm(text).replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ") + " "))) return a;
    const engTake = eng && k.en;
    if (k.sure && !(k.e.loose && RQ.PRODUCTS.some((p) => { const w = S.norm(p.name.split(/[ ,]/)[0]); return w.length >= 4 && S.norm(text).includes(w); }))) return { ...a, text: k.text, picks: kbPicks(k.e, text, max), tags: null, vs: null, help: k.go, unknown: false, general: false, soft: false, kb: k.e.id, more: [], cheaper: null };
    /* a product named by its name ("Lysa", "Glob"): the rules answer from the product itself */
    const t = " " + S.norm(text).replace(/[^\p{L}\p{N} ]/gu, " ") + " ", named = RQ.PRODUCTS.some((p) => { const w = S.norm(p.name.split(/[ ,]/)[0]); return w.length >= 4 && t.includes(" " + w + " "); });
    /* "lampan", "jutemattan", "vasen": one of ours, in the definite form, so a question about it ("hur stor är jutemattan?") is a fact about the product */
    const ours = t.trim().split(" ").some((w) => { const m = w.length >= 5 && w.match(/^(.{3,}?)(en|an|et|n)$/); if (!m) return false;
      return RQ.PRODUCTS.some((p) => S.norm(p.name).split(/[^\p{L}]+/u).some((n) => n.length >= 3 && (n === m[1] || n.endsWith(m[1]) || n === w.slice(0, -1) || n.endsWith(w.slice(0, -1))))); });
    /* "en lampa till hallen": a kind of product is asked for, and the advice is about something else (the hall's hooks) */
    const want = /( ge mig | visa | tips på | förslag på | jag vill ha | jag behöver | jag söker | letar efter )/.test(t);
    const shop = /( har ni | finns det | säljer ni | letar efter | jag söker | billigast| dyrast| köpa | köper | (något|nåt|någonting) (till|på|i|under|för|åt) )/.test(t);
    /* a price, or a colour for a room or a kind of thing ("något grönt till hallen", "vit vas"): a shopping question, and the rules find the
       things and say what is nearest. A colour alone ("vilken vit färg ska jag välja?") is a question for the bank. */
    const need = RQ.parseNeed(text), lacks = /^[A-ZÅÄÖ][a-zåäö]+t har vi inte/.test((a.text || [])[0] || "");
    /* only the room matched ("mitt sovrum är för mörkt"): the rules read what is wrong in it, the bank's room advice is for "hur inreder jag ..." */
    const roomOnly = ["sovrum-inreda", "vardagsrum-moblering", "hall", "badrum-spa", "barnrum", "balkong", "hemmakontor", "kok-styling"].includes(k.e.id) && k.score < 3 && !/( hur | tips | inred| råd | idé| ide | vad ska | vad behöver | ordna| mysig)/.test(t);
    if (!engTake && !a.unknown && roomOnly && (a.picks || []).length) return a;
    if (!engTake && !a.unknown && !k.e.site && (need.max || (((need.colors || []).length || lacks) && ((need.rooms || []).length || (need.cats || []).length)))) return a;
    const asked = want ? need.cats || [] : [], other = k.score < 4 && k.cats.length && asked.length && !asked.some((c) => k.cats.includes(c));
    /* "vilken matta passar i ett litet vardagsrum?": the small room is the setting, the rug is the question */
    const small = (a.text || [])[0] === SMALL_SAY.room && !k.e.site && k.score >= 5 && (need.cats || []).length;
    /* the house and the garden (Skapa fritt): the rules only know the shop's rooms and things, so the bank answers unless something is to be bought */
    const outside = ["fasad-farg", "bygglov", "altan-tra", "tradgard-lattskott", "insyn", "entre-ute"].includes(k.e.id) && !shop && !named;
    const take = small || outside || engTake ? true : k.e.site ? a.unknown || (a.general && k.strong) || (k.strong && !a.help && !(a.picks || []).length)
      : a.unknown || (!shop && !other && (a.soft || (!named && (!ours || k.score >= 5.5) && (a.general ? !a.firm : !a.help) && k.score >= 2)));
    /* the advice on interiors: when the rules had only general advice to give, or something the bank knows well. A shopping question
       ("har ni", "letar efter", "billigast"), something the rules read from the question (reading, a small home, a gift) and a fact
       about one of ours ("hur stor är jutemattan?", "är lampan dimbar?") keep the rules' answer. */
    /* a gift or a holiday: the bank's advice first, then the rules' gifts ("Här är saker som brukar uppskattas.") */
    if (!take && !k.e.site && !shop && !named && k.score >= 2 && (a.text || [])[0] === GIFT_SAY && (a.picks || []).length) return { ...a, text: [...k.text, GIFT_SAY], kb: k.e.id };
    if (!take) return a;
    return told(a, k, text, max);
  };

  // a question written in English gets its answer in English, also on the Swedish site
  const EN_W = new Set(["the", "a", "an", "and", "or", "do", "does", "you", "your", "i'm", "my", "me", "we", "our", "is", "are", "what", "which", "how", "have", "has", "for", "with", "to", "of", "on", "it", "can", "should", "would", "something", "anything", "any", "some", "need", "want", "looking", "goes", "good", "best", "living", "bedroom", "kitchen", "bathroom", "hallway", "gift", "cheap", "between", "difference", "there", "this", "that", "sell", "ship", "return", "much", "cost", "price", "where", "when", "why", "if", "be", "make", "get", "go", "small", "big", "room", "home", "light", "lamp", "hello", "hi", "hey", "thanks", "thank", "please", "kids", "dog", "cat", "rent", "flat", "apartment", "don't", "doesn't", "isn't", "it's"]);
  const SV_W = new Set(["jag", "du", "ni", "vi", "och", "eller", "är", "har", "vad", "hur", "vilken", "vilka", "vilket", "till", "för", "med", "min", "mitt", "mina", "en", "ett", "det", "den", "som", "kan", "ska", "vill", "något", "någon", "passar", "finns", "mellan", "kostar", "rum", "rummet", "att", "på", "av", "inte", "hej", "tack", "mig", "dig", "oss", "sig", "lite", "mycket", "bra", "fin", "när", "var", "varför", "om", "hem", "hemma", "bara", "också", "nu", "så", "sen", "efter", "utan", "lägenhet", "barn", "hund", "katt"]);
  RQ.isEnglish = (text) => { const w = S.norm(text).replace(/[.,!?;:()"]/g, " ").split(/\s+/).filter(Boolean); let en = 0, sv = /[åäö]/.test(S.norm(text)) ? 2 : 0; w.forEach((x) => { if (EN_W.has(x)) en++; if (SV_W.has(x)) sv++; }); return en > sv; };
  const STARTERS = ["Mitt vardagsrum känns kalt, hur gör jag det mysigare?", "Jag behöver mjukare ljus vid läsfåtöljen", "Hur får jag en liten hall att kännas mer ordnad?", "Vad passar i ett litet sovrum?", "En present till en inflyttning under 500 kr"];
  /* the chat itself, for the stylist page and for Fråga RumIQ on every page (ask.js): one engine, one conversation.
     el: { log, inp, form, starters (the element), list (the starter questions), maxP, note, clear, chat, reset } */
  RQ.chatOn = () => !!(window.RQ_CONFIG && window.RQ_CONFIG.studio && window.RQ_CONFIG.studio.chatLive);
  RQ.chatLive = (hist) => {
    const C = (window.RQ_CONFIG && window.RQ_CONFIG.auth) || {};
    if (!C.supabaseUrl || !window.fetch) return Promise.resolve(null);
    const messages = hist.slice(-12).map((m) => (m.who === "me" ? { role: "user", content: m.q || m.text } : { role: "assistant", content: [].concat(m.a.text || []).join("\n").replace(/\u2063/g, "") }));
    const ctrl = window.AbortController ? new AbortController() : null, t = setTimeout(() => ctrl && ctrl.abort(), 25000);
    return fetch(C.supabaseUrl.replace(/\/$/, "") + "/functions/v1/stylist-chat", { method: "POST", signal: ctrl ? ctrl.signal : undefined, headers: { apikey: C.supabaseAnonKey, Authorization: "Bearer " + C.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ messages, page: RQ.currentRoute ? RQ.currentRoute() || "" : "" }) })
      .then((r) => (r.ok ? r.json() : null)).then((d) => (d && Array.isArray(d.text) && d.text.length ? { text: d.text, picks: (d.picks || []).filter((h) => RQ.byHandle(h)), go: d.go && d.go.route ? d.go : null } : null))
      .catch(() => null).then((x) => { clearTimeout(t); return x; });
  };
  RQ.chatMount = (el) => {
      const log = el.log, inp = el.inp, chat = el.chat, starters = el.list || STARTERS;
      // the conversation fills what is left of the screen, so the field you write in is always in view
      const fit = () => chat && chat.style.setProperty("--chat-top", Math.round(chat.getBoundingClientRect().top + scrollY) + "px");
      if (el.fit !== false) { fit(); addEventListener("resize", fit); }
      const signed = !!S.customer();
      const load = () => { if (signed) return S.store.get("rumiq-chat-saved", []); try { return JSON.parse(RQ.ss.get("rumiq-chat") || "[]"); } catch (e) { return []; } };
      const save = (h) => (signed ? S.store.set("rumiq-chat-saved", h.slice(-40)) : RQ.ss.set("rumiq-chat", JSON.stringify(h.slice(-40))));
      let hist = load(); if (!Array.isArray(hist)) hist = [];
      hist = hist.filter((m) => m && (m.who === "me" ? typeof m.text === "string" : m.a && Array.isArray(m.a.picks)));
      const note = el.note; if (note) note.textContent = signed ? "Du är inloggad, så samtalet sparas i ditt konto. Du kan rensa det när du vill." : "Som gäst finns samtalet bara kvar i den här fliken. Logga in för att spara det.";
      let armed = false;
      const clr = el.clear; if (clr) clr.addEventListener("click", () => { if (hist.length && !armed) { armed = true; clr.textContent = "Tryck igen för att rensa samtalet"; return; } hist = []; save(hist); (el.reset || RQ.router)(); });
      const add = (who, html) => { const d = document.createElement("div"); d.className = "msg " + who; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
      const handles = (l) => (l || []).map((x) => (typeof x === "string" ? RQ.byHandle(x) : x)).filter(Boolean);
      const prods = (a) => handles(a.picks);
      /* vs: the size or colour the answer is about, per product: its own page, picture and price */
      const mini = (ps, tags, vs) => (ps.length ? `<div class="mini">${ps.map((p, i) => { const v = vs && vs[p.handle] != null && S.several(p) ? +vs[p.handle] : null, one = v != null && S.variantsOf(p)[v], out = one ? one.soldOut : S.isSoldOut(p); const cls = [tags && tags[i] ? "tagged" : "", one ? "of" : ""].filter(Boolean).join(" "); return `<a href="${RQ.pHref(p, v)}"${cls ? ` class="${cls}"` : ""}><img ${RQ.vImg(p, v)} alt="" loading="lazy" width="600" height="750">${tags && tags[i] ? `<small>${esc(tags[i])}</small>` : ""}<span>${esc(p.name)}</span>${one ? `<i>${esc(one.title)}</i>` : ""}<b>${out ? "Slut just nu" : one ? kr(one.price) : S.priceText(p)}</b></a>`; }).join("")}</div>` : "");
      // after an answer: put the suggestions in your room, or ask for cheaper ones
      const follow = (a) => { const ps = prods(a).filter((p) => !(a.vs && a.vs[p.handle] != null ? S.isGone(p.handle, a.vs[p.handle]) : S.isSoldOut(p))); if (!ps.length) return "";
        return `<div class="follow"><button class="chip" type="button" data-inroom="${ps.map((p) => p.handle + (a.vs && a.vs[p.handle] != null ? "::" + a.vs[p.handle] : "")).join(",")}">Ställ in i Mitt rum</button>${a.cheaper ? `<button class="chip" type="button" data-cheaper="${+a.cheaper}" data-q="${esc(a.q || "")}">Billigare förslag</button>` : ""}</div>`; };
      const SEE_ICO = '<svg viewBox="0 0 24 24"><path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>';
      const answerHtml = (a) => { const text = Array.isArray(a.text) ? a.text : [a.text];
        return `${text.map((p) => `<p>${RQ.bits(p)}</p>`).join("")}${a.help ? `<p><a class="msg-help" href="#${esc(a.help.route)}">${esc(a.help.label)}</a></p>` : ""}${a.see ? `<a class="msg-see" href="#skapa" data-sk-todo="${esc(a.see)}"><span class="msg-see-ic" aria-hidden="true">${SEE_ICO}</span><span><b>Prova på ditt foto</b><small>${esc(a.see)}</small></span></a>` : ""}${(a.unknown && !(a.more || []).length) || a.hi ? `<div class="follow">${starters.slice(0, 2).map((q) => `<button class="chip" type="button" data-try="${esc(q)}">${esc(q)}</button>`).join("")}${a.unknown ? '<a class="chip" href="#kontakt">Kontakta oss</a>' : ""}</div>` : ""}${mini(handles(a.picks), a.tags, a.vs)}${follow(a)}${proposal(a)}${(a.more || []).length ? `<div class="follow more"><span class="more-l">${a.unknown ? "Menade du" : "Fråga vidare"}</span>${a.more.map((q) => `<button class="chip" type="button" data-try="${esc(q)}">${esc(q)}</button>`).join("")}${a.unknown ? '<a class="chip" href="#kontakt">Kontakta oss</a>' : ""}</div>` : ""}`; };
      // a question about a style ends in a ready room proposal (studio2 ai: hem.js)
      const proposal = (a) => { if (!RQ.hem || !a.q) return ""; const q = RQ.parseNeed(a.q); return q.styles && q.styles.length ? RQ.hem.slot({ type: (q.rooms || [])[0] || "vardagsrum", style: q.styles[0], budget: q.max || null, from: "stylist" }) : ""; };
      // an answer to an English question is shown in English (the dictionary is loaded the first time it is needed)
      const toEn = (a) => a.en && window.RQ_LANG !== "en" && window.RQ_toEn;
      const show = (el, a, then) => { const html = answerHtml(a); if (!toEn(a)) { el.innerHTML = html; return then && then(); } const d = document.createElement("div"); d.innerHTML = html; window.RQ_toEn(d).then(() => { el.lang = "en"; el.innerHTML = d.innerHTML; }, () => { el.innerHTML = html; }).then(() => then && then()); };
      hist.forEach((m) => { if (m.who === "me") add("me", esc(m.text)); else show(add("ai", ""), m.a); });
      const st = el.starters;
      /* an earlier conversation: the last question and its answer are what you see, and on a product page what can be asked about it stands after them */
      if (hist.length && st) { if ((el.here || []).length) { st.innerHTML = `<p class="small st-h"><span>Fråga om</span> <span>${esc(el.hereName || "")}</span></p>${el.here.map((q) => `<button class="chip" type="button" data-try="${esc(q)}">${esc(q)}</button>`).join("")}`; log.appendChild(st); } else st.remove(); }
      if (hist.length) { const last = () => { const m = [...log.querySelectorAll(".msg.me")].pop(); if (st && st.isConnected) log.scrollTop = log.scrollHeight; else if (m) log.scrollTop += m.getBoundingClientRect().top - log.getBoundingClientRect().top - 10; }; last(); requestAnimationFrame(last); if (hist.some((m) => m.who === "ai" && toEn(m.a))) window.RQ_toEn(null).then(() => setTimeout(last, 0), () => {}); }
      let busy = false;
      const ask = (text, opt = {}) => {
        if (busy) return; // one question at a time
        if (!text.trim()) { inp.focus(); return; } if (st && st.isConnected) st.remove();
        if (!document.activeElement || document.activeElement === document.body) inp.focus({ preventScroll: true }); // the starter that had the focus is gone: the focus goes to the field, the answer is read from the log
        busy = true; armed = false; if (clr) clr.textContent = "Rensa samtalet";
        const q = opt.q || (el.about ? el.about(text) : text);
        const me = add("me", esc(text)); const typing = add("ai", '<span class="typing"><i></i><i></i><i></i></span>');
        const reply = () => {
        const a = RQ.stylistAnswer(q, opt.max || (el.maxP ? maxOf(el.maxP) : null));
        const stored = { q, text: a.text, picks: a.picks.map((p) => p.handle), tags: a.tags || null, vs: a.vs || null, hi: !!a.hi, help: a.help, unknown: a.unknown, cheaper: a.cheaper, en: RQ.isEnglish(q), more: a.more || [], see: a.see || "" };
        if (toEn(stored)) window.RQ_toEn(opt.q ? me : null).catch(() => {}); // start loading the English words while the dots show ("Billigare förslag" in English too)
        const entry = { who: "ai", a: stored };
        const done = () => { busy = false; if (!typing.isConnected) return; show(typing, entry.a, () => { RQ.toHashLinks && RQ.toHashLinks(typing); log.scrollTop += me.getBoundingClientRect().top - log.getBoundingClientRect().top - 10; }); };
        hist.push({ who: "me", text, q });
        /* the real AI (stylist-chat) when it is switched on; the knowledge bank answers if it is off, slow or fails */
        if (RQ.chatOn() && !opt.max) RQ.chatLive(hist).then((r) => { if (r) entry.a = { ...stored, text: r.text, picks: r.picks, tags: null, vs: null, hi: false, help: r.go, unknown: false, cheaper: null, ai: true }; }).then(done);
        else setTimeout(done, 700);
        hist.push(entry);
        save(hist);
        };
        if (RQ.isEnglish(q) && !RQ.KB_EN && RQ.kbEn) RQ.kbEn().then(reply, reply); else reply();
      };
      el.form.addEventListener("submit", (e) => { e.preventDefault(); if (busy) return; const v = inp.value; inp.value = ""; ask(v); });
      log.addEventListener("click", (e) => {
        const t = e.target.closest("[data-try]"); if (t) { ask(t.dataset.try); return; }
        const c = e.target.closest("[data-cheaper]"); if (c) { ask(`Billigare förslag, högst ${kr(+c.dataset.cheaper)}`, { q: c.dataset.q || "detaljer", max: +c.dataset.cheaper }); return; }
        const r = e.target.closest("[data-inroom]"); if (!r) return;
        const hs = r.dataset.inroom.split(","), R = RQ.room;
        /* only what belongs in this kind of room (QA: a soap pump and kitchen jars stood on the living-room floor); the rest is named */
        const put = () => { const t = (R.get() || {}).type, fit = t ? hs.filter((h) => { const q = RQ.byHandle(h.split("::")[0]); return q && (!q.rooms || q.rooms.includes(t)); }) : hs, rest = hs.length - fit.length;
          if (!fit.length) { RQ.toast(`De här passar bättre i andra rum än ${esc(((RQ.roomById(t) || {}).name || "det här").toLowerCase())}. <a href="#mitt-rum">Byt rum i Mitt rum</a>`); return; }
          const n = fit.filter((id) => { const [h, v] = id.split("::"); return R.add(h, true, v == null ? null : +v); }).length, more = rest ? ` ${rest === 1 ? "En sak passar" : `${rest} saker passar`} bättre i andra rum och är inte med.` : "";
          RQ.toast(n ? `${n} ${n === 1 ? "sak står" : "saker står"} nu i ditt rum.${more} <a href="#mitt-rum">Öppna</a>` : `De står redan i ditt rum.${more} <a href="#mitt-rum">Öppna</a>`); };
        if (R.has()) put(); else R.openSetup(put);
      });
      return () => removeEventListener("resize", fit);
  };

  V.studioStylist = () => {
    const mine = RQ.room && RQ.room.has() && RQ.room.get().type && RQ.roomById(RQ.room.get().type);
    const starters = [...(mine ? [`Vad saknas i mitt ${mine.name.toLowerCase()}?`] : []), ...STARTERS];
    return {
    title: "Stylisten · Hitta rätt · RumIQ",
    html: `<header class="page-head wrap stylist-head">${crumbs("Stylisten", ["Hitta rätt", "hitta-ratt"])}<h1 class="h1">Fråga stylisten</h1><p class="lead">Beskriv ditt rum och vad du vill förändra. Du får praktiska råd och, när det passar, produkter ur sortimentet.</p></header>
      <section class="wrap tool-shell" style="padding-bottom:5rem">
        <div class="chat" id="chat"><div class="log" id="log" aria-live="polite"><div class="msg ai">Hej! Vad vill du förändra hemma? Välj en fråga att börja med, eller skriv en egen. ${RQ.chatOn() ? "Svaren skrivs av en AI. Den kan ta fel, så kontrollera mått och skötsel på produktsidan." : "Jag svarar med RumIQs egen kunskapsbank, inte med en AI-tjänst än."}</div>
            <div class="starters" id="starters" role="group" aria-label="Frågor att börja med">${starters.map((q) => `<button class="chip" type="button" data-try="${esc(q)}">${esc(q)}</button>`).join("")}</div></div>
          <form id="chatForm"><label class="sr" for="chatIn">Din fråga</label><input id="chatIn" type="text" placeholder="Skriv din fråga" autocomplete="off" enterkeyhint="send" maxlength="400"><button class="btn" type="submit">Fråga</button></form></div>
        <aside><div class="panel"><label>Högsta pris per produkt (kr, valfritt)<input type="number" id="maxP" min="1" step="50" inputmode="numeric" placeholder="Inget maxpris"></label></div>
          <p class="note">Råden är inspiration, inte verifierade produktuppgifter.</p><p class="small" id="chatNote" style="margin-top:.8rem"></p><button class="btn ghost sm" type="button" id="chatClear" style="margin-top:.8rem">Rensa samtalet</button></aside>
      </section>`,
    mount(root) {
      return RQ.chatMount({ log: $("#log", root), inp: $("#chatIn", root), form: $("#chatForm", root), starters: $("#starters", root), list: starters, maxP: $("#maxP", root), note: $("#chatNote", root), clear: $("#chatClear", root), chat: $("#chat", root) });
    },
  }; };

  V.studioSearch = () => ({
    title: "Med egna ord · Hitta rätt · RumIQ",
    html: `<header class="page-head wrap">${crumbs("Med egna ord")}<h1 class="h1">Med egna ord</h1><p class="lead">Beskriv i en mening vad du behöver, med egna ord. Rum, färg, stil och maxpris förstår vi.</p></header>
      <section class="wrap" style="padding-bottom:5rem"><form id="ssForm" class="ss-form" novalidate><label for="ssIn">Vad letar du efter?</label><div class="field"><input id="ssIn" autocomplete="off" enterkeyhint="search" placeholder="T.ex. grön kudde under 300 kr"><button class="btn" type="submit">Sök</button></div></form>
        <div class="chips" style="margin-top:1rem">${["Mjukt ljus till sovrummet", "Ordning i hallen under 400 kr", "Något i ek till köket", "Present till en värd"].map((s) => `<button class="chip" type="button" data-ss="${s}">${s}</button>`).join("")}</div>
        <p class="note ss-note">Sökningen läser meningen med våra egna regler och letar bara i vårt sortiment. Ingen AI används.</p>
        <div id="ssOut" style="margin-top:2.4rem"></div></section>`,
    mount(root) {
      const out = $("#ssOut", root), inp = $("#ssIn", root);
      const run = (text, show) => {
        if (!text.trim()) { out.innerHTML = ""; inp.focus(); return; } // nothing asked: nothing to say "not found" about
        keep.set("rumiq-ord", text);
        const q = RQ.parseNeed(text), a = RQ.stylistAnswer(text);
        let r = RQ.rank(q).filter((x) => !S.isSoldOut(x.p));
        /* the sentence is read as in the chat: the thing itself, in the size, material or colour you asked for */
        const ask = askedOf(text, colorIn(q.words), false, q.max), plain = ` ${S.norm(text).replace(/[^a-zåäöé0-9]+/g, " ").trim()} `, pair = RQ.isEnglish(text) || document.documentElement.lang === "en" ? RQ.PRODUCTS.filter((p) => pairIn(p, plain)) : [], kind = pair.length ? pair : ask.thing.length ? sharper(RQ.PRODUCTS.filter((p) => ask.thing.some((w) => namesIt(p, w))), ask.thing) : [];
        const at = (p, asks) => S.variantsOf(p).findIndex((v, i) => !v.soldOut && asks.every((x) => meets(p, x, i) === true)), hitBy = (asks) => kind.filter((p) => !S.isSoldOut(p) && at(p, asks) >= 0), place = (p) => { const k = r.findIndex((x) => x.p === p); return k < 0 ? 99 : k; };
        const hits = hitBy(ask.asks).sort((x, y) => place(x) - place(y) || P0(x) - P0(y)), noMax = q.max && !hits.length ? hitBy(ask.asks.filter((x) => !x.max)) : [];
        const vOf = (asks) => (p) => { const n = at(p, asks); return n > 0 ? n : null; };
        const under = q.max && !hits.length && (kind.length ? noMax.length : !r.length && RQ.rank({ ...q, max: null }).filter((x) => !S.isSoldOut(x.p)).length); /* something fits, but nothing that cheap */
        const nearest = kind.length ? noMax : RQ.rank({ ...q, max: null }).map((x) => x.p).filter((p) => !S.isSoldOut(p));
        /* a straight answer first when there is one: sold out, not in that size, not something we sell */
        const say = !under && !a.unknown && (a.no || (kind.length && (a.fact || !hits.length)) || (!r.length && !hits.length)) ? a.text.slice(0, 3) : null;
        const main = hits.length ? hits : kind.length ? (a.picks.length ? a.picks : kind.filter((p) => !S.isSoldOut(p))) : say ? a.picks : r.slice(0, 8).map((x) => x.p), mainV = hits.length ? vOf(ask.asks) : (p) => (a.vs && a.vs[p.handle] != null ? a.vs[p.handle] : null);
        const free = (p) => !main.includes(p) && !kind.includes(p), near = kind.length || say ? r.map((x) => x.p).filter(free) : [], pairs = (near.length || !say ? near : live(RQ.PRODUCTS).filter((p) => free(p) && q.rooms.some((x) => p.rooms.includes(x)))).slice(0, 4);
        const word1 = (w) => w.charAt(0).toUpperCase() + w.slice(1), chipOf = (x) => (x.dims ? `${x.dims[0]} × ${x.dims[1]} cm` : x.len ? `${x.len} cm` : x.mat ? word1(MAT_NAME[x.mat] || x.mat) : x.shape ? { rund: "Rund", kvadrat: "Kvadratisk", rekt: "Rektangulär" }[x.shape] : x.size ? word1(x.size) : x.double ? "Dubbel" : x.pack ? `${x.pack}-pack` : x.unscented ? "Utan doft" : null);
        const understood = [...(kind.length ? [{ own: word1(pair.length ? pairIn(pair[0], plain) : ask.thing[0]) }] : []), ...q.rooms.map((x) => RQ.roomById(x).name), ...(kind.length ? [] : [...q.cats.map((x) => RQ.catById(x).name), ...q.needs.map((x) => RQ.NEEDS[x])]), ...q.styles.map((x) => RQ.STYLES[x].name), ...ask.asks.map(chipOf).filter(Boolean), ...q.colors.map((h) => [toneName(h), h]), ...(q.max ? ["Högst " + kr(q.max)] : []), ...(q.gift ? ["Present"] : [])];
        const read = q.fixed.length ? `<p class="small ss-read">${q.fixed.map(([x, y]) => `<span>Vi läste</span> ”${esc(x)}” <span>som</span> ”${esc(y)}”.`).join(" ")}</p>` : "";
        // one or two hits under your limit: what else fits, without the limit, as the gift finder offers more
        const inTone = (p) => q.colors.some((h) => colorsOf(p).includes(fam(h))); // the colour you named, itself, first
        const wider = !kind.length && !say && r.length && r.length < 3 && q.max ? nearest.filter((p) => !main.includes(p)).sort((x, y) => inTone(y) - inTone(x)).slice(0, 4 - r.length) : [];
        const whyOf = (p) => { const x = r.find((y) => y.p === p); return x && x.why.length ? `<p class="small" style="margin-top:.3rem">Matchar: ${esc(x.why.slice(0, 3).join(", "))}</p>` : ""; };
        const cards = (l) => `<div class="grid">${l.map((p) => RQ.card(p, "", "", mainV(p)).replace("</article>", `${whyOf(p)}</article>`)).join("")}</div>`;
        const shot = main.filter((p) => !S.isSoldOut(p)).map((p) => ({ h: p.handle, v: mainV(p) ?? S.firstOf(p.handle) })), go = a.help && say ? `<a class="btn ghost sm" href="#${esc(a.help.route)}">${esc(a.help.label)}</a>` : "";
        out.innerHTML = `${understood.length ? `<p class="eyebrow" style="margin-bottom:.8rem">Det här förstod vi</p><ul class="chips ss-got" style="margin-bottom:${read ? ".8rem" : "2rem"}">${understood.map((u) => (u.own ? `<li class="chip" translate="no">${esc(u.own)}</li>` : Array.isArray(u) ? `<li class="chip tone"><i style="background:${u[1]}"></i>${esc(u[0])}</li>` : `<li class="chip">${esc(u)}</li>`)).join("")}</ul>` : ""}${read}
          ${under ? `<p class="eyebrow" style="margin-bottom:1.4rem"><span>Inget under</span> ${kr(q.max)}<span>. Det här ligger närmast i pris:</span></p>${RQ.grid(byPrice(nearest).slice(0, 4), "", false, null, null, vOf(ask.asks.filter((x) => !x.max)))}<div class="ctrl-row" style="justify-content:center;margin-top:2rem"><button class="btn ghost" type="button" id="ssNoMax">Visa utan maxpris</button></div>`
            : main.length || say ? `${say ? `<div class="ss-say">${say.map((x) => `<p>${RQ.bits(x)}</p>`).join("")}${go}</div>` : ""}${main.length ? cards(main) + inRoomShot(q.rooms[0] || mostIn(main), shot) : ""}${pairs.length ? `<div class="list-more"><h3 class="h3">Går fint ihop med</h3>${RQ.grid(pairs)}</div>` : ""}${wider.length ? `<p class="eyebrow" style="margin:2.4rem 0 1.4rem">Utan prisgränsen:</p>${RQ.grid(wider)}` : ""}`
            : `<div class="empty"><h3>Vi hittade inget som matchar</h3><p>Prova att nämna ett rum, en sak eller vad du vill uppnå. Eller fråga stylisten.</p><a class="btn ghost" href="#studio-stylist">Fråga stylisten</a></div>`}`;
        const nm = $("#ssNoMax", out); if (nm) nm.addEventListener("click", () => { const t = text.replace(/(?:under|max|högst|mindre än)\s*\d[\d\s]*(?:kr|kronor|:-)?/i, "").replace(/\d[\d\s]*(?:kr|kronor|:-)/i, "").trim(); inp.value = t; run(t, true); });
        RQ.watch(root); RQ.markImages && RQ.markImages(out);
        if (show) showOut(out);
      };
      $("#ssForm", root).addEventListener("submit", (e) => { e.preventDefault(); run(inp.value, true); });
      $$("[data-ss]", root).forEach((b) => b.addEventListener("click", () => { inp.value = b.dataset.ss; run(b.dataset.ss, true); }));
      const was = keep.get("rumiq-ord"); if (typeof was === "string" && was) { inp.value = was; run(was, false); }
    },
  });

  /* the room where most of the things belong */
  const mostIn = (l) => { const n = {}; l.filter((p) => !S.isSoldOut(p)).forEach((p) => p.rooms.forEach((r) => { n[r] = (n[r] || 0) + 1; })); return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || l[0].rooms[0]; };
  /* what was found, seen in a room of the kind: the picture, how many things are in it and the way into Mitt rum */
  const inRoomShot = (type, list) => { const its = list.map((p) => (p.h ? p : { h: p.handle, v: S.firstOf(p.handle) })).filter((it) => !S.isGone(it.h, it.v)), id = (it) => (it.v ? `${it.h}::${it.v}` : it.h); if (!its.length) return "";
    const fit = RQ.room && RQ.room.shotItems ? RQ.room.shotItems(type, its) : [], all = (fit.length ? fit : its.slice(0, 5)).map(id).join(","), pic = fit.length ? RQ.room.shot(type, fit) : "", sum = S.sumOf(fit.map((it) => `${it.h}::${it.v || 0}`));
    const btn = `<button class="btn" type="button" data-room-all="${all}">Se ${all.includes(",") ? "dem" : "den"} i ditt rum</button>`; if (!pic) return `<div class="ctrl-row hr-room">${btn}</div>`;
    return `<div class="hr-shot">${pic}<div class="hr-shot-t"><h3 class="h3">Så kan det se ut.</h3><p class="small">${fit.length} ${fit.length === 1 ? "sak" : "saker"} på plats, ${kr(sum)}. Prova ${fit.length === 1 ? "den" : "dem"} i ditt eget rum också.</p>${btn}</div></div>`; };

  /* ---------------------------------------------------------------- Hitta ditt hemurval */
  const softWrap = (s) => s.replace("Inredningsdetaljer", "Inrednings\u00addetaljer");
  V.studioGuide = () => ({
    title: "Hitta rätt · RumIQ",
    html: `<header class="page-head wrap">${crumbs("Hitta ditt hemurval")}<h1 class="h1">Hitta ditt hemurval</h1><p class="lead">Vad skulle göra hemmet bättre? Välj ett rum och vad du behöver mest, så visar vi passande produkter ur sortimentet.</p></header>
      <section class="wrap quiz" style="padding-bottom:5rem">
        <div class="q" id="gQ1"><h2><span class="q-n">1</span>Vilket rum?</h2>${roomOpts()}</div>
        <div class="q" id="gQ2"><h2><span class="q-n">2</span>Vad behöver du mest?</h2>${picOpts("need", Object.entries(RQ.NEEDS).map(([k, v]) => [k, softWrap(v), pimg(NEED_IMG[k])]), "Vad behöver du mest?")}</div>
        <div class="q q-max"><label>Högsta pris per produkt (kr, valfritt)<input type="number" id="gmax" min="1" step="50" inputmode="numeric" placeholder="Inget maxpris"></label><button class="btn" type="button" id="gGo">Visa mitt hemurval</button></div>
        <div id="gOut" class="q-out"></div></section>`,
    mount(root) {
      const a = {}, out = $("#gOut", root), gmax = $("#gmax", root);
      const run = (show) => {
        if (!a.room || !a.need) { RQ.toast(a.room ? "Välj också vad du behöver mest." : a.need ? "Välj också ett rum." : "Välj både rum och behov."); const q = $(a.room ? "#gQ2" : "#gQ1", root); if (show && q) q.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        const max = maxOf(gmax), r = RQ.roomById(a.room), rn = r.name.toLowerCase(), nn = RQ.NEEDS[a.need].toLowerCase(), the = r.the || rn, inThe = /^ute/.test(r.id) ? "på uteplatsen" : `i ${the}`;
        keep.set("rumiq-guide", { room: a.room, need: a.need, max });
        const stock = live(RQ.PRODUCTS), goneFit = RQ.PRODUCTS.filter((p) => S.isSoldOut(p) && p.rooms.includes(a.room) && p.needs.includes(a.need)).slice(0, 1), fits = stock.filter((p) => p.rooms.includes(a.room) && p.needs.includes(a.need)), list = fits.filter((p) => priceOk(p, max));
        const inRoom = stock.filter((p) => p.rooms.includes(a.room)), extra = inRoom.filter((p) => !list.includes(p) && priceOk(p, max));
        const head = (text) => `<div class="result"><span class="eyebrow"><span>${esc(r.name)}</span> · <span>${RQ.NEEDS[a.need]}</span></span><h2 style="margin-top:.4rem">Ditt hemurval</h2><p style="margin-top:.6rem">${text}</p></div>`;
        const noMax = `<button class="btn ghost" type="button" id="gNoMax" style="margin-top:1.2rem">Visa utan maxpris</button>`;
        out.innerHTML = list.length
          ? `${head(esc(ADVICE[a.need]))}${inRoomShot(a.room, list)}<div style="margin-top:2rem">${RQ.grid(list)}</div>${extra.length ? `<div class="list-more"><h3 class="h3"><span>Mer för</span> <span>${esc(the)}</span></h3>${RQ.grid(extra.slice(0, 4))}</div>` : ""}`
          // nothing for exactly this: say so, instead of advice about one thing above products for another
          : fits.length ? `${head(`<span>Inget under</span> ${kr(max)} <span>här. Det här ligger närmast i pris:</span>`)}<div style="margin-top:2rem">${RQ.grid(byPrice(fits).slice(0, 4))}</div>${noMax}`
          : goneFit.length && extra.length ? `${head(`<span>${esc(goneFit[0].name)} är slut just nu. Få ett mejl från produktsidan när den är tillbaka.</span> <span>Det här passar också i rummet:</span>`)}<div style="margin-top:2rem">${RQ.grid([...goneFit, ...extra].slice(0, 8))}</div>`
          : extra.length ? `${head(`<span>Vi har inget för just</span> <span>${esc(nn)}</span> <span>${esc(inThe)}</span> <span>än. Det här passar i rummet:</span>`)}<div style="margin-top:2rem">${RQ.grid(extra.slice(0, 8))}</div>`
          : max && inRoom.length ? `${head(`<span>Inget under</span> ${kr(max)} <span>här. Det här ligger närmast i pris:</span>`)}<div style="margin-top:2rem">${RQ.grid(byPrice(inRoom).slice(0, 4))}</div>${noMax}`
          : `${head(`<span>Vi har inget för</span> <span>${esc(the)}</span> <span>än.</span>`)}<a class="btn ghost" href="#butik" style="margin-top:1.2rem">Se allt i butiken</a>`;
        const nm = $("#gNoMax", out); if (nm) nm.addEventListener("click", () => { gmax.value = ""; run(true); });
        RQ.watch(root); RQ.markImages && RQ.markImages(out);
        if (show) showOut(out);
      };
      $$("[data-q]", root).forEach((g) => g.addEventListener("click", (e) => {
        const b = e.target.closest("[data-v]"); if (!b) return; const off = b.getAttribute("aria-pressed") === "true";
        $$("[data-v]", g).forEach((x) => x.setAttribute("aria-pressed", !off && x === b)); a[g.dataset.q] = off ? null : b.dataset.v;
        // one answer leads to the next thing: the second question, then the result
        if (a.room && a.need) run(true); else if (!off && g.dataset.q === "room") toNext($("#gQ2", root));
      }));
      $("#gGo", root).addEventListener("click", () => run(true));
      gmax.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(true); } });
      const was = keep.get("rumiq-guide");
      if (was && RQ.roomById(was.room) && RQ.NEEDS[was.need]) { a.room = was.room; a.need = was.need; press(root, "room", a.room); press(root, "need", a.need); if (was.max) gmax.value = was.max; run(false); }
    },
  });

  /* ---------------------------------------------------------------- Presentguiden */
  V.giftFinder = () => ({
    title: "Som present · Hitta rätt · RumIQ",
    html: `<header class="page-head wrap">${RQ.crumbs([["Hem", "hem"], ["Butik", "butik"], ["Presentguiden"]])}<h1 class="h1">Presentguiden</h1><p class="lead">Svara på tre korta frågor och ange ett maxpris, så visar vi passande saker ur sortimentet.</p></header>
      <section class="wrap quiz" style="padding-bottom:5rem">
        <div class="q" id="gfQ1"><h2><span class="q-n">1</span>Vem är presenten till?</h2>${picOpts("for", Object.entries(RQ.GIFT_FOR).map(([k, v]) => [k, v, pimg(FOR_IMG[k])]), "Vem är presenten till?")}</div>
        <div class="q" id="gfQ2"><h2><span class="q-n">2</span>Vilket tillfälle?</h2>${picOpts("occ", Object.entries(RQ.OCCASIONS).map(([k, v]) => [k, v, pimg(OCC_IMG[k])]), "Tillfället")}</div>
        <div class="q" id="gfQ3"><h2><span class="q-n">3</span>Vilken stil har mottagaren? <small>Hoppa över om du inte vet</small></h2>${picOpts("style", ["skandinavisk", "minimalistisk", "klassisk", "mjuk"].map((k) => [k, RQ.STYLES[k].name, STYLE_IMG[k]]), "Mottagarens stil")}</div>
        <div class="q q-max"><label>Högsta presentpris (kr)<input type="number" id="gfMax" min="1" step="50" inputmode="numeric" placeholder="Till exempel 500"></label><div class="ctrl-row"><button class="btn" type="button" id="gfGo">Hitta en present</button><a class="btn ghost" href="#presentkort">Hellre ett presentkort</a></div></div>
        <div id="gfOut" class="q-out"></div></section>`,
    mount(root) {
      const a = {}, out = $("#gfOut", root), gfMax = $("#gfMax", root);
      const run = (show, all) => {
        if (!a.for && !a.occ) { RQ.toast("Välj vem presenten är till eller tillfället."); if (show) $("#gfQ1", root).scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        const max = maxOf(gfMax);
        keep.set("rumiq-gift", { for: a.for || null, occ: a.occ || null, style: a.style || null, max });
        const score = (p) => (a.for && p.gift.includes(a.for) ? 3 : 0) + (a.occ && p.occ.includes(a.occ) ? 3 : 0) + (a.style && p.styles.includes(a.style) ? 2 : 0) + (p.gift.length ? 1 : 0);
        const stock = live(RQ.PRODUCTS), fits = stock.map((p) => ({ p, s: score(p) })).filter((x) => x.s > 1).sort((x, y) => y.s - x.s), scored = fits.filter((x) => priceOk(x.p, max));
        const n = all ? scored.length : Math.min(8, scored.length); // eight: full rows of four or two (tablets show six, three by three)
        // fewer than three ideas: more of what costs no more than your limit, and the gift card as a way out
        const small = (p) => P0(p) <= (max || 800) && !/^(matta|gardin|lampa|sang)/.test(RQ.sortOf(p.handle, true)); /* a rug, curtains and a lamp are things you choose yourself */
        const more = scored.length < 3 ? stock.filter((p) => (max ? P0(p) <= max : small(p)) && !scored.some((x) => x.p === p)).sort((x, y) => (y.gift.length ? 1 : 0) - (x.gift.length ? 1 : 0) || P0(x) - P0(y)).slice(0, 4 - scored.length) : [];
        out.innerHTML = scored.length
          ? `<p class="eyebrow" style="margin-bottom:1.4rem">${n < scored.length ? `<span>De bästa av</span> ${scored.length} <span>förslag</span>` : `${scored.length} <span>förslag</span>`}${more.length ? ` + ${more.length} <span>${max ? "till i din prisklass" : "till som är fina att ge bort"}</span>` : max ? ` <span>upp till</span> ${kr(max)}` : ""}</p>${more.length ? `<div class="grid">${[...scored.map((x) => RQ.card(x.p)), ...more.map((p) => RQ.card(p).replace("</article>", `<p class="small" style="margin-top:.3rem">${max ? "Också i din prisklass" : "Också fin att ge bort"}</p></article>`))].join("")}</div><div class="ctrl-row" style="justify-content:center;margin-top:2rem"><a class="btn ghost" href="#presentkort">Hellre ett presentkort</a></div>` : RQ.grid(scored.slice(0, n).map((x) => x.p), all ? "" : "feat")}${n < scored.length ? `<div class="ctrl-row" style="justify-content:center;margin-top:2rem"><button class="btn ghost" type="button" id="gfAll">Visa alla ${scored.length}</button></div>` : ""}`
          : more.length ? `<p class="eyebrow" style="margin-bottom:1.4rem"><span>Fint att ge bort för högst</span> ${kr(max)}</p>${RQ.grid(more)}<div class="ctrl-row" style="justify-content:center;margin-top:2rem"><a class="btn ghost" href="#presentkort">Hellre ett presentkort</a></div>`
          : fits.length ? `<p class="eyebrow" style="margin-bottom:1.4rem"><span>Inget under</span> ${kr(max)}<span>. Det här ligger närmast i pris:</span></p>${RQ.grid(byPrice(fits.map((x) => x.p)).slice(0, 4))}<div class="ctrl-row" style="justify-content:center;margin-top:2rem"><button class="btn ghost" type="button" id="gfNoMax">Visa utan maxpris</button></div>`
          : `<div class="empty">${`<h3>Inget passar riktigt</h3><p>Prova ett annat tillfälle, eller ge ett presentkort.</p><a class="btn ghost" href="#presentkort">Till presentkortet</a>`}</div>`;
        const nm = $("#gfNoMax", out); if (nm) nm.addEventListener("click", () => { gfMax.value = ""; run(true); });
        const al = $("#gfAll", out); if (al) al.addEventListener("click", () => run(false, true));
        RQ.watch(root); RQ.markImages && RQ.markImages(out);
        if (show) showOut(out);
      };
      $$("[data-q]", root).forEach((g) => g.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (!b) return; const off = b.getAttribute("aria-pressed") === "true"; $$("[data-v]", g).forEach((x) => x.setAttribute("aria-pressed", !off && x === b)); a[g.dataset.q] = off ? null : b.dataset.v; if (out.firstChild) run(false);
        else if (!off) toNext(g.dataset.q === "for" ? $("#gfQ2", root) : g.dataset.q === "occ" ? $("#gfQ3", root) : $("#gfGo", root)); })); // one answer leads to the next question
      $("#gfGo", root).addEventListener("click", () => run(true));
      gfMax.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(true); } });
      const was = keep.get("rumiq-gift");
      if (was && (was.for || was.occ)) { ["for", "occ", "style"].forEach((k) => { if (was[k]) { a[k] = was[k]; press(root, k, was[k]); } }); gfMax.value = was.max || ""; run(false); }
    },
  });

  /* ---------------------------------------------------------------- Sparat (address mitt-hem): everything you saved, in one place */
  V.myHome = () => {
    if (RQ.hemPage) return RQ.hemPage(); // Sparat as the customer's home: rooms first (hemsida.js)
    const projects = S.projects(), wish = S.wishlist(), looks = S.looks(), arts = S.savedArticles().map(RQ.articleBySlug).filter(Boolean);
    const st0 = S.style(), style = st0 && RQ.STYLES[st0.style] ? st0 : null; // a stored style we do not know is treated as none
    // an empty part is one quiet line with its way in, not a large empty box: a new visitor sees the whole page on two screens
    const none = (title, text, href, label) => `<div class="mh-none"><p><b>${title}</b> <span>${text}</span></p><a class="link" href="${href}">${label}</a></div>`;
    const safeImg = (u) => (/^(data:image\/|assets\/)/.test(String(u || "")) ? esc(u) : ""); // only our own pictures and saved room photos
    // the parts that hold something come first (Mina rumsbilder first of all when it has pictures), the empty ones after, in their usual order
    const aiN = RQ.aiLib ? RQ.aiLib.count() : 0, nRooms = RQ.homeRooms ? RQ.homeRooms.list().length : 0;
    const parts = [
      ["fav", wish.length > 0, `<a href="#mh-fav">Produkter (${wish.length})</a>`, `<div id="mh-fav"><div class="sec-row"><div class="sec-head"><h2 class="h3">Produkter</h2></div>${wish.length ? `<span class="mh-favacts"><button class="btn ghost sm" type="button" data-share-wish><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6h14v-6"/></svg><span>Dela listan</span></button><a class="link" href="#onskelista">Listor per rum</a></span>` : ""}</div>${wish.length ? RQ.grid(wish) : ""}${wish.length && RQ.priceWatch ? RQ.priceWatch.html(wish.map((p) => p.handle), "mhw") : ""}${wish.length ? "" : `${none("Inget sparat än.", "Tryck på hjärtat på en produkt, så hamnar den här.", "#butik", "Till butiken")}${RQ.svepNudge ? RQ.svepNudge() : ""}`}</div>`],
      ["matt", nRooms > 0, `<a href="#mh-matt">Mina rum och mått (${RQ.homeRooms ? RQ.homeRooms.list().length : 0})</a>`, `${RQ.homeRooms ? RQ.homeRooms.html() : ""}`],
      ["stil", !!style, `<a href="#mh-stil">Min stil</a>`, `<div id="mh-stil"><div class="sec-head"><h2 class="h3">Min stil</h2></div>${style ? `<div class="result"><h2>${RQ.STYLES[style.style].name}</h2><p style="margin-top:.5rem">${RQ.STYLES[style.style].text}</p>${RQ.styleProfile && RQ.taste.get().n ? `<div class="sp-mix" style="max-width:30rem;margin-top:1rem">${RQ.styleProfile().mix.map((m) => `<div class="sp-row"><span>${esc(m.name)}</span><span class="sp-bar"><i style="width:${m.pct}%"></i></span><b>${m.pct} %</b></div>`).join("")}</div>` : ""}<p class="small">Uppdaterad ${new Date(style.at).toLocaleDateString("sv-SE")}.</p><div class="ctrl-row"><a class="btn sm" href="#svep">Svep mer</a><a class="btn ghost sm" href="#studio-stil">Fyra snabba val</a></div></div>` : none("Ingen stil än.", "Svep tio kort, så får du din stilprofil.", "#svep", "Svep fram din stil")}</div>`],
      ["bilder", aiN > 0, `${RQ.aiLib ? `<a href="#mh-bilder" data-ai-count>Mina rumsbilder (${aiN})</a>` : ""}`, `${RQ.aiLib ? RQ.aiLib.html() : ""}`],
      ["rum", projects.length > 0, `<a href="#mh-rum">Rumsprojekt (${projects.length})</a>`, `<div id="mh-rum"><div class="sec-row"><div class="sec-head"><h2 class="h3">Rumsprojekt</h2></div>${projects.length > 1 ? `<button class="chip" type="button" id="cmpBtn">Jämför två sida vid sida</button>` : ""}</div><p class="small mh-why">Uppställningar du har sparat med Spara i Mitt rum, så att du kan fortsätta senare. AI-bilderna finns under Mina rumsbilder.</p>
            ${projects.length ? `<div class="cols3" id="projects">${projects.map((p) => `<article class="colcard" style="cursor:default"><div class="im" style="aspect-ratio:4/3"><img src="${safeImg(p.img)}" alt="${esc(p.title)}"></div><div class="tx"><label class="check" style="font-size:.85rem;margin-bottom:.6rem"><input type="checkbox" data-cmp="${esc(p.id)}"> Välj för jämförelse</label><h3 class="h3">${esc(p.title)}</h3><p class="small">${new Date(p.at).toLocaleDateString("sv-SE")}</p>${p.studio ? `<p class="small" data-ai-proj="${esc(p.studio)}" hidden></p>` : ""}<label style="margin-top:.8rem">Anteckning<textarea rows="2" data-note="${esc(p.id)}">${esc(p.note || "")}</textarea></label><div class="ctrl-row"><button class="btn sm" type="button" data-look-buy="${esc((p.handles || []).join(","))}" data-look-name="Rummet">Lägg i varukorgen</button><button class="btn ghost sm" type="button" data-room-all="${esc((p.handles || []).join(","))}">Se i Mitt rum</button><button class="chip" type="button" data-del="${esc(p.id)}">Ta bort</button></div></div></article>`).join("")}</div><div id="cmpOut"></div>` : none("Inga rumsprojekt än.", "Tryck på Spara i Mitt rum, så hamnar rummet här.", "#mitt-rum", "Till Mitt rum")}</div>`],
      ["looks", looks.length > 0, `<a href="#mh-looks">Looks (${looks.length})</a>`, `<div id="mh-looks"><div class="sec-head"><h2 class="h3">Sparade looks</h2></div>${looks.length ? `<div class="mylooks">${RQ.savedLooksHtml()}</div>` : none("Inga looks än.", "Spara en färdig look, eller bygg en egen i Mitt rum.", "#looks", "Se alla looks")}</div>`],
      ["art", arts.length > 0, `<a href="#mh-art">Artiklar (${arts.length})</a>`, `<div id="mh-art"><div class="sec-head"><h2 class="h3">Sparade artiklar</h2></div>${arts.length ? `<div class="mag-grid">${arts.map(RQ.magCard).join("")}</div>` : none("Inga sparade artiklar.", "Spara en artikel i magasinet, så hamnar den här.", "#magasin", "Till magasinet")}</div>`],
    ];
    const order = [...parts.filter((x) => x[0] === "bilder" && x[1]), ...parts.filter((x) => x[0] !== "bilder" && x[1]), ...parts.filter((x) => !x[1])];
    return {
      title: "Mitt rum · RumIQ",
      html: `<header class="page-head wrap">${RQ.crumbs([["Hem", "hem"], ["Mitt rum"]])}<span class="eyebrow">Ditt privata bibliotek</span><h1 class="h1">Mitt rum</h1><p class="lead">Det du har sparat, dina rum och mått, din stil och dina looks, samlat så att du kan fortsätta där du slutade.</p>
          <nav class="jump-nav" aria-label="På sidan">${order.map((x) => x[2]).join("")}</nav></header>
        <section class="wrap mh" style="padding-bottom:5rem;display:grid;gap:3.2rem">
          ${order.map((x) => x[3]).join("\n          ")}
          <div class="panel"><h3 class="h3">Dina uppgifter</h3><p class="small" style="margin-top:.5rem">I förhandsversionen finns allt du sparat bara i den här webbläsaren. Inget skickas till oss. Du kan ta bort allt när du vill.</p><button class="btn ghost sm" type="button" id="clearAll" style="margin-top:1rem">Rensa allt sparat</button><p class="small" id="clearNote" role="status" style="margin-top:.6rem"></p></div>
        </section>`,
      mount(root) {
        RQ.homeRooms && RQ.homeRooms.mount(root);
        RQ.aiLib && RQ.aiLib.mount(root); // Mina rumsbilder (ai.js)
        root.addEventListener("click", (e) => {
          const d = e.target.closest("[data-del]"); if (d) { S.deleteProject(d.dataset.del); RQ.router(); return; }
          const dl = e.target.closest("[data-dellook]"); if (dl) { S.deleteLook(dl.dataset.dellook); RQ.router(); return; }
        });
        $$("[data-note]", root).forEach((t) => t.addEventListener("change", () => S.updateProject(t.dataset.note, { note: t.value })));
        const cb = $("#cmpBtn", root);
        if (cb) cb.addEventListener("click", () => {
          const ids = $$("[data-cmp]:checked", root).map((x) => x.dataset.cmp); const ps = S.projects();
          const pair = (ids.length === 2 ? ids.map((id) => ps.find((p) => p.id === id)) : ps.slice(0, 2)).filter(Boolean);
          $("#cmpOut", root).innerHTML = `<div class="split" style="margin-top:2rem;align-items:start">${pair.map((p) => `<div><img src="${safeImg(p.img)}" alt="" style="border-radius:var(--r);width:100%"><h3 class="h3" style="margin-top:.7rem">${esc(p.title)}</h3><p class="small">${esc(p.note || "Ingen anteckning")}</p></div>`).join("")}</div>`;
          $("#cmpOut", root).scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
        let armed = false;
        $("#clearAll", root).addEventListener("click", (e) => {
          // say exactly what goes before it goes: the same button also empties the cart and signs out
          if (!armed) { armed = true; e.currentTarget.textContent = "Tryck igen för att ta bort allt"; $("#clearNote", root).textContent = "Det du har sparat, dina listor, rum och mått, din stil, ditt rumsfoto och dina rumsbilder, projekten i Skapa fritt, samtalet med stylisten, varukorgen och testbeställningarna tas bort från den här webbläsaren, och du loggas ut. Det går inte att ångra."; return; }
          S.clearAll();
          if (RQ.room && RQ.room.clear) RQ.room.clear(); // the room photo and what stands in it
          if (RQ.aiLib) RQ.aiLib.clear(); // Mina rumsbilder on this device
          if (RQ.skapa) RQ.skapa.clear();
          ["rumiq-chat-saved", "rumiq-ai-consent", "rumiq-ai-autosave", "rumiq-ai-proj"].forEach((k) => { try { localStorage.removeItem(k); } catch (er) {} });
          ["rumiq-chat", "rumiq-svep-result", "rumiq-svep-two", "rumiq-svep-carry", "rumiq-guide", "rumiq-gift", "rumiq-ord", "rumiq-list"].forEach((k) => { try { sessionStorage.removeItem(k); } catch (er) {} });
          RQ.toast("Allt sparat är borttaget."); RQ.router(); scrollTo(0, 0);
        });
        return RQ.jumpSpy($(".jump-nav", root), root);
      },
    };
  };
})();
