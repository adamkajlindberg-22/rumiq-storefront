/* Dukning (founder 7 dec): on top of "Dukning & kök" a table is laid as you scroll, seen from straight above. Four rests: the
   bare oak table, the runner and the placemats, the plates with cutlery and napkins, and the serving in evening light. Every
   thing on the table is a product in the shop, and a small card names what came on at each rest. A computer scrubs the film
   with the scroll; a phone plays forward to the next rest and fades back when you scroll up (seeking is slow there). Reduced
   motion, Save-Data and slow lines get the four pictures fading into each other. The sharp still lies over the film at rest.
   16 dec (founder: smoother and sharper): the film is 48 frames a second (the phone cut is full 1080 wide); on a computer the
   shown time follows the scroll with a time-based glide, a new seek waits for the last one, the motion eases in and out of
   each rest, and the four sharp stills dissolve into the film by distance instead of snapping on and off. */
(function () {
  const RQ = window.RQ, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc;
  const SEG = 3, STEPS = 3, TOP = 0.04, END = 0.08, PART = (1 - TOP - END) / STEPS, MOVE = 0.7;
  const ADDED = [[], ["lin-bordslopare", "jute-tablett"], ["sten-mattallrik", "sten-djup-tallrik", "linje-bestick", "lin-servett"], ["sten-serveringsfat", "sten-serveringsskal", "salladsbestick-ek", "sten-skal"]];
  const NAMES = ["Bordet", "Löpare och tabletter", "Tallrikar och bestick", "Serveringen"];
  const ALTS = ["Ett tomt ekbord sett uppifrån", "Bordet med en löpare i lin och sex tabletter i jute", "Bordet dukat för sex med tallrikar, bestick och servetter", "Det dukade bordet med fat, skål och tända ljus på kvällen"];
  const mq = (s) => matchMedia(s).matches;
  const isPhone = () => mq("(max-width: 820px) and (orientation: portrait)");
  const still = (i, phone) => { const d = window.devicePixelRatio || 1;
    if (phone) return `assets/img/duk/m${i + 1}-${innerWidth * d > 620 ? 1080 : 540}.webp`;
    const px = Math.max(innerWidth, innerHeight * 16 / 9) * d; return `assets/img/duk/r${i + 1}-${px <= 1000 ? 960 : px <= 1950 ? 1920 : px <= 2900 ? 2880 : 3840}.webp`; };
  const ease = (f) => 0.5 - Math.cos(Math.PI * f) / 2;
  const filmU = (p) => { if (p <= TOP) return 0; if (p >= 1 - END) return STEPS; const q = (p - TOP) / PART, i = Math.floor(q); return Math.min(STEPS, i + ease(Math.min(1, (q - i) / MOVE))); };

  const html = () => { const phone = isPhone();
    return `<section class="dk" id="dk" aria-label="Bordet dukas, steg för steg"><div class="dk-stage" id="dkStage">
      <img class="dk-img on" id="dkA" src="${still(0, phone)}" alt="${ALTS[0]}" width="${phone ? 1080 : 1920}" height="${phone ? 1920 : 1080}" decoding="async" fetchpriority="high">
      <img class="dk-img" id="dkB" alt="" width="${phone ? 1080 : 1920}" height="${phone ? 1920 : 1080}" decoding="async">
      <video class="dk-v" id="dkV" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video>
      <div class="dk-copy on" id="dkCopy"><p class="eyebrow">Dukning</p><p class="dk-h">Duka bordet, steg för steg.</p><p class="dk-sub">Scrolla och se bordet bli dukat med saker som hör ihop.</p><button class="btn sm" type="button" id="dkSkip">Se produkterna</button></div>
      <div class="hero-add" id="dkAdd"></div>
      <ol class="dk-steps" id="dkSteps" aria-hidden="true">${NAMES.map((n, i) => `<li${i ? "" : ' class="on"'}>${n}</li>`).join("")}</ol>
    </div></section>`; };

  const mount = (root) => {
    const sec = $("#dk", root); if (!sec) return () => {};
    const stage = $("#dkStage", sec), v = $("#dkV", sec), add = $("#dkAdd", sec), copy = $("#dkCopy", sec), steps = $$("#dkSteps li", sec);
    const conn = navigator.connection || {};
    const plain = mq("(prefers-reduced-motion: reduce)") || conn.saveData === true || /(^|-)[23]g$/.test(conn.effectiveType || "") || location.protocol === "file:";
    const phone = isPhone();
    let top = $("#dkA", sec), cur = 0, shown = 0, ready = false, blobUrl = null, raf = 0, shownT = 0, playTo = -1, gone = false, asked = false;
    const card = (i) => { const list = ADDED[i].map((h) => RQ.byHandle(h)).filter(Boolean);
      add.innerHTML = list.length ? `<small>Nytt på bordet</small>${list.map((p) => `<a href="#produkt-${p.handle}">${esc(p.name)}</a>`).join("")}` : "";
      if (RQ.toPathLinks) RQ.toPathLinks(add);
      add.classList.toggle("on", list.length > 0); copy.classList.toggle("on", i === 0); steps.forEach((li, k) => li.classList.toggle("on", k === i)); };
    /* rest i: its sharp still fades in over whatever is shown (two images, so one fades into the next) */
    const show = (i) => { if (i === shown && top.classList.contains("on")) { cur = i; card(i); return; } shown = i; const nx = top.id === "dkA" ? $("#dkB", sec) : $("#dkA", sec), old = top; cur = i; top = nx;
      nx.alt = ALTS[i]; nx.removeAttribute("aria-hidden"); old.alt = ""; old.setAttribute("aria-hidden", "true"); nx.src = still(i, phone);
      const go = () => { if (top !== nx) return; nx.classList.add("on"); old.classList.remove("on"); }; if (nx.decode) nx.decode().then(go, go); else go(); card(i); };
    const prog = () => { const r = sec.getBoundingClientRect(), room = r.height - stage.offsetHeight, t = parseFloat(getComputedStyle(stage).top) || 0; return room > 0 ? Math.max(0, Math.min(1, (t - r.top) / room)) : 0; };
    const load = () => { if (asked || plain) return; asked = true;
      fetch(phone ? "assets/video/duk-m.mp4" : "assets/video/duk.mp4").then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => { if (gone) return; blobUrl = URL.createObjectURL(b); v.src = blobUrl;
        v.addEventListener("loadeddata", () => { ready = true; if (!phone) { shownT = filmU(prog()) * SEG; makeRests(); } tick(); }, { once: true }); v.load(); }).catch(() => {}); };
    /* computer: the film follows the scroll. The shown time glides toward the scroll's (a time constant, so the same feel at
       60 and 120 Hz), a seek is sent only when the last one is done, and each rest's sharp still fades by how far the film is
       from it, so film and still dissolve into each other. The four stills are made once the film is in. */
    let rests = null, lastTs = 0;
    const FADE = 0.14, TAU = 0.11;
    const makeRests = () => { if (rests) return; rests = [0, 1, 2, 3].map((k) => { const im = new Image(); im.className = "dk-img dk-rest"; im.alt = ""; im.setAttribute("aria-hidden", "true"); im.decoding = "async"; im.src = still(k, false); stage.insertBefore(im, v.nextSibling); return im; });
      stage.classList.add("scrub"); };
    const paintRests = (u) => { if (!rests) return; rests.forEach((im, k) => { const o = Math.max(0, 1 - Math.abs(u - k) / FADE); im.style.opacity = o > 0.995 ? "1" : o.toFixed(3); }); };
    const scrub = (ts) => { raf = 0; if (gone) return; const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 1 / 60; lastTs = ts;
      const u = filmU(prog()), want = u * SEG, d = want - shownT;
      if (RQ.filmRun(v, Math.min(want, (v.duration || STEPS * SEG) - 0.03), () => { shownT = v.currentTime; })) shownT = Math.min(v.currentTime, want);
      else if (Math.abs(d) > 0.002) shownT = Math.abs(d) < 0.004 ? want : shownT + d * (1 - Math.exp(-dt / TAU));
      if (!v._run && !v.seeking) { const t = Math.min(shownT, (v.duration || STEPS * SEG) - 0.02); if (Math.abs(v.currentTime - t) > 0.008) { try { v.currentTime = t; } catch (e) { /* not seekable yet */ } } }
      const su = shownT / SEG; paintRests(su); const near = Math.round(su);
      if (near !== cur) { cur = near; card(near); const a = $("#dkA", sec), b = $("#dkB", sec); [a, b].forEach((x) => x.classList.remove("on")); a.alt = ALTS[near]; }
      if (v._run || Math.abs(want - shownT) > 0.002 || v.seeking) raf = requestAnimationFrame(scrub); else lastTs = 0; };
    /* phone: forward one rest = that part of the film plays; anything else = the still fades in */
    const stopAt = () => { if (playTo < 0) return; if (v.currentTime >= playTo * SEG - 0.06 || v.ended) { v.pause(); const i = playTo; playTo = -1; cur = -1; show(i); stage.classList.remove("mov"); } };
    const step = () => { const i = Math.floor(filmU(prog()) + 0.4); if (i === (playTo >= 0 ? playTo : cur)) return;
      if (ready && playTo < 0 && i === cur + 1) { playTo = i; card(i); try { v.currentTime = cur * SEG; } catch (e) {} const p = v.play(); stage.classList.add("mov"); if (p && p.catch) p.catch(() => { playTo = -1; stage.classList.remove("mov"); cur = -1; show(i); }); }
      else { if (playTo >= 0) { v.pause(); playTo = -1; stage.classList.remove("mov"); } cur = -1; show(i); } };
    const tick = () => { if (gone) return; if (plain || !ready) { const i = Math.floor(filmU(prog()) + 0.4); if (i !== cur) show(i); return; } if (phone) step(); else if (!raf) { lastTs = 0; raf = requestAnimationFrame(scrub); } };
    const onScroll = () => { load(); tick(); };
    v.addEventListener("timeupdate", stopAt); v.addEventListener("ended", stopAt);
    addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", tick);
    const idle = setTimeout(load, 1800);
    const skip = () => { const t = sec.nextElementSibling; if (t) t.scrollIntoView({ behavior: mq("(prefers-reduced-motion: reduce)") ? "auto" : "smooth", block: "start" }); };
    $("#dkSkip", sec).addEventListener("click", skip);
    card(0); tick();
    return () => { gone = true; clearTimeout(idle); cancelAnimationFrame(raf); removeEventListener("scroll", onScroll); removeEventListener("resize", tick); try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {} if (blobUrl) URL.revokeObjectURL(blobUrl); if (rests) rests.forEach((im) => im.remove()); };
  };
  RQ.dukFilm = { html, mount, cat: "kok-matplats" };
})();
