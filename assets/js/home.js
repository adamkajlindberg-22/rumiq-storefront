/* Home: the offer on the first screen and, behind it, a room that is furnished as you scroll; then the shop front.
   The headline, the text and both buttons are there from the first frame. The film (founder 3 dec) goes
   through six rests: the empty room, then the curtains, the rug, the lamp and the vase, the textiles and
   the basket, and the prints at dusk. At each rest a sharp still (made from a 4K frame) lies over the film
   and a small card names what came into the room. A desktop scrubs the film with the scroll (the shown
   time is lerped toward the target in a rAF loop that rests when it arrives); a phone plays forward to the
   next rest as you scroll there and jumps back when you scroll up (seeking on phones is slow). The film is
   fetched once as a Blob, on the first scroll or when the browser is idle. Reduced motion, Save-Data, slow
   lines and tablets get the finished room as a still. One <picture> picks the first image for each. */
(function () {
  const RQ = window.RQ, S = RQ.shop, V = RQ.views, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc;
  const VIDEO_SRC = "assets/video/film.mp4", VIDEO_SRC_HD = "assets/video/film-hd.mp4", VIDEO_SRC_4K = "assets/video/film-4k.mp4", VIDEO_SRC_M = "assets/video/film-m.mp4";
  /* as sharp as the screen can show (founder 6 dec): 4K for a very dense or big screen on a fast line, 1440p for a dense one, else 1080p.
     DESK lists them from the lightest; a computer that cannot seek the heavy cut fast enough steps down one (see slow below) */
  const DESK = [VIDEO_SRC, VIDEO_SRC_HD, VIDEO_SRC_4K];
  const deskTier = () => { const px = Math.max(innerWidth, innerHeight * 16 / 9) * (devicePixelRatio || 1), c = navigator.connection || {};
    return px > 2900 && !(c.downlink && c.downlink < 8) && !((navigator.deviceMemory || 8) < 8) ? 2 : px > 1950 && !(c.downlink && c.downlink < 5) ? 1 : 0; };
  /* five steps; every frame of the clips is kept (6 dec): every step is 120 frames at 48 a second.
     The scroll spends a little at the top, then each step is 70 % motion and 30 % rest, and the last rest is longer */
  const SEG_D = 2.5, FPS_D = 48, SEG_M = 2.5, STEPS = 5, TOP = 0.05, END = 0.1, PART = (1 - TOP - END) / STEPS, MOVE = 0.7;
  const filmU = (p) => { if (p <= TOP) return 0; if (p >= 1 - END) return STEPS; const q = (p - TOP) / PART, i = Math.floor(q); return Math.min(STEPS, i + Math.min(1, (q - i) / MOVE)); };
  /* what comes into the room at each rest (real products in the shop) */
  const ADDED = [[], ["dagsljus-linnegardin-2-pack"], ["strand-jutematta"], ["lysa-keramiklampa", "sand-keramikvas"], ["plad-ullblandning-havre", "lin-kuddfodral", "flatad-forvaringskorg"], ["affisch-linje-ekram", "affisch-horisont-ekram"]];
  /* the still of rest i, wide enough for the screen (the box is cropped with object-fit cover) */
  const restSrc = (i, phone) => {
    const d = devicePixelRatio || 1;
    if (phone) return `assets/img/film/m${i + 1}-${Math.max(innerWidth, innerHeight * 9 / 16) * d > 620 ? 1080 : 540}.webp`;
    const px = Math.max(innerWidth, innerHeight * 16 / 9) * d;
    return `assets/img/film/r${i + 1}-${px <= 1000 ? 960 : px <= 1950 ? 1920 : px <= 2900 ? 2880 : 3840}.webp`;
  };
  /* the finished room, as the still hero */
  const WIDE_SET = "assets/img/film/r6-960.webp 960w, assets/img/film/r6-1920.webp 1920w, assets/img/film/r6-2880.webp 2880w, assets/img/film/r6-3840.webp 3840w", WIDE_SIZES = "max(100vw, 178vh)";
  const WIDE_SET_M = "assets/img/film/m6-540.webp 540w, assets/img/film/m6-1080.webp 1080w";
  const WIDE_FIRST = "(prefers-reduced-motion: reduce), (pointer: coarse) and (min-width: 821px) and (max-width: 1100px)";
  let videoBlobUrl = null, videoFailed = false;

  const mq = (s) => matchMedia(s).matches;
  const conn = navigator.connection || {};
  /* phones get the film too (founder 3 dec), played step by step; a touch tablet keeps the still */
  const staticHero = () => mq("(prefers-reduced-motion: reduce)") || mq("(pointer: coarse) and (min-width: 821px) and (max-width: 1100px)") || conn.saveData === true || /(^|-)[23]g$/.test(conn.effectiveType || "") || location.protocol === "file:";
  const phoneNow = () => mq("(max-width: 820px)");

  /* a sideways row gets two arrows on a desktop (a mouse wheel does not scroll sideways); phones swipe */
  RQ.rowNav = (id, what) => `<span class="row-nav" data-row-nav="${id}"><button type="button" class="iconbtn" data-dir="-1" aria-label="Föregående ${what}" title="Föregående" disabled><svg viewBox="0 0 24 24"><path d="M14.5 6l-6 6 6 6"/></svg></button><button type="button" class="iconbtn" data-dir="1" aria-label="Nästa ${what}" title="Nästa"><svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg></button></span>`;
  RQ.mountRowNav = (root) => {
    const offs = [];
    $$("[data-row-nav]", root).forEach((nav) => {
      const row = document.getElementById(nav.dataset.rowNav); if (!row) return;
      const [prev, next] = $$("button", nav);
      const paint = () => { prev.disabled = row.scrollLeft < 8; next.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 8; nav.hidden = row.scrollWidth <= row.clientWidth + 8; };
      const go = (e) => { const b = e.target.closest("button"); if (!b) return; const card = row.firstElementChild, step = card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(row).columnGap || 0) : row.clientWidth; row.scrollBy({ left: +b.dataset.dir * Math.max(1, Math.floor(row.clientWidth * 0.8 / step)) * step, behavior: mq("(prefers-reduced-motion: reduce)") ? "auto" : "smooth" }); };
      nav.addEventListener("click", go); row.addEventListener("scroll", paint, { passive: true }); window.addEventListener("resize", paint, { passive: true }); paint();
      offs.push(() => { nav.removeEventListener("click", go); row.removeEventListener("scroll", paint); window.removeEventListener("resize", paint); });
    });
    return () => offs.forEach((f) => f());
  };

  /* Skapa fritt on the start page (24 dec): a wish pressed here is written in the field when the page opens (data-sk-todo) */
  const WISHES = ["Måla fasaden svart", "Bygg en altan i trä med inbyggda bänkar", "Måla väggarna i en varm salviagrön", "Byt golvet till ljus ek i fiskbensmönster", "Gör entrén välkomnande med krukor, belysning och en ny ytterdörr"];
  const skapaHome = () => { const L = (RQ.ai && RQ.ai.kit && RQ.ai.kit.LIM) || {}, free = L.createFree == null ? 3 : L.createFree;
    return `<section class="sec skh" id="skapa-hem" aria-labelledby="skhH"><div class="wrap skh-in">
        <a class="skh-im" href="#skapa" tabindex="-1" aria-hidden="true"><img src="assets/img/rum/uteliv-900.webp" srcset="${RQ.srcset("assets/img/rum/uteliv-1600.webp")}" sizes="(max-width: 900px) 100vw, 50vw" alt="" loading="lazy" decoding="async" width="1600" height="893"><em>Bygg en altan med soffa och olivträd</em></a>
        <div class="skh-tx"><span class="eyebrow">Skapa fritt</span><h2 class="display" id="skhH">Vad drömmer du om?</h2>
          <p class="lead">Lägg in ett foto av rummet, huset eller trädgården och skriv vad du vill ändra. Du ser det före och efter.</p>
          <ul class="skh-w" aria-label="Börja med en idé">${WISHES.map((w) => `<li><a href="#skapa" data-sk-todo="">${esc(w)}</a></li>`).join("")}</ul>
          <div class="ctrl-row"><a class="btn" href="#skapa">Börja skapa</a><span class="small">Med ett gratis konto får du ${free} bilder i månaden här.</span></div></div></div></section>`; };

  V.home = () => {
    const forYou = RQ.taste && RQ.taste.has(), offer = window.RQ_OFFER();
    // for you: what you have not seen yet first, then what you liked; never what you said no to (svep2)
    const featured = forYou ? (RQ.why ? RQ.why.forYou(RQ.PRODUCTS).filter((p) => !RQ.why.rejected(p.handle)) : RQ.taste.sort(RQ.PRODUCTS)).slice(0, 8) : RQ.PRODUCTS.filter((p) => p.featured).slice(0, 8);
    /* a customer who comes back goes on where they stopped, instead of being asked to begin */
    const me = S.customer(), hasRoom = !!(RQ.hem && RQ.hem.rooms().some((r) => !r.done)), saved = forYou || hasRoom || (S.wishlist ? S.wishlist().length : 0) > 0, first = me && me.name ? String(me.name).trim().split(/\s+/)[0] : "";
    const back = me && saved ? { b: first ? `Välkommen tillbaka, ${esc(first)}.` : "Välkommen tillbaka.", t: "Dina rum och det du sparat finns där du lämnade det.", go: '<a class="btn" href="#mitt-hem">Fortsätt där du slutade</a>' } : null;
    return {
      html: `
      <section class="hero" id="hero" aria-label="Välkommen till RumIQ">
        <div class="stage">
          <picture><source media="(prefers-reduced-motion: reduce) and (max-width: 820px)" srcset="${WIDE_SET_M}" sizes="100vw"><source media="(prefers-reduced-motion: reduce), (pointer: coarse) and (min-width: 821px) and (max-width: 1100px)" srcset="${WIDE_SET}" sizes="${WIDE_SIZES}"><source media="(max-width: 820px)" srcset="assets/img/hero-m-start.webp 540w, assets/img/hero-m-start-1080.webp 1080w" sizes="100vw"><img class="still first" src="assets/img/hero-start-1600.webp" srcset="assets/img/hero-start-1600.webp 1600w, assets/img/hero-start-2560.webp 2560w" sizes="100vw" alt="Ett ljust vardagsrum i morgonsol med en linnesoffa och ett sidobord i ek. När du scrollar fylls rummet med gardiner, matta, lampa, textil och tavlor från butiken." width="1600" height="900" fetchpriority="high" decoding="async"></picture>
          <img class="still wide" alt="" aria-hidden="true" width="2400" height="1350" decoding="async" hidden>
          <video id="heroVideo" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video>
          <img class="still rest" alt="" aria-hidden="true" decoding="async"><img class="still rest" alt="" aria-hidden="true" decoding="async">
          <canvas id="dust" aria-hidden="true"></canvas>
          <div class="scrim" aria-hidden="true"></div>
          <div class="bands">
            <div class="band settle"><h1>Ditt hem.<br>Din vision.<br>Din stil.</h1><p class="sub">${back ? `<b>${back.b}</b> <span>${back.t}</span>` : `<b>Se ditt hem innan du köper.</b> Ta en bild av ditt rum, så visar vi sakerna på plats och vad som passar där.`}</p>
              <div class="row">${back ? back.go : `<button class="btn" type="button" data-room-setup="#mitt-rum">Börja med ditt rum</button>`}<a class="btn ghost" href="${forYou ? "#for-dig" : "#butik"}">${forYou ? "Butiken för dig" : "Upptäck butiken"}</a></div></div>
          </div>
          <div class="hero-add" id="heroAdd"></div>
          <div class="cue" id="cue" aria-hidden="true"><span>Scrolla</span><i></i></div>
        </div>
      </section>

      <section class="promise" aria-label="Det här lovar vi"><ul class="wrap"><li><b>Se det hemma först</b> i en bild av ditt eget rum</li><li>${((window.RQ_CONFIG || {}).delivery || {}).openPurchaseDays ? `<b>${window.RQ_CONFIG.delivery.openPurchaseDays} dagars öppet köp</b>, ångra med en knapp` : `<b>14 dagars ångerrätt</b>, ångra med en knapp`}</li><li><b>Säker betalning</b> i Shopifys kassa</li></ul></section>

      <section class="sec" id="utvalt">
        <div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">${forYou ? "Utvalt för dig" : "Våra favoriter just nu"}</h2><p>${forYou ? "Sorterat efter det du sparat i Svep, med skälet under varje sak." : "Saker vi tycker gör skillnad i vardagen. Valda av oss, inte efter försäljning."}</p></div><a class="link" href="${forYou ? "#for-dig" : "#butik"}">${forYou ? "Hela butiken för dig" : "Alla produkter"}</a></div>
          ${RQ.grid(featured, "feat", false, forYou && RQ.why ? RQ.why.shop() : null)}</div>
      </section>

      <section class="sec roomhero dark" id="ditt-rum">
        <div class="wrap"><p class="say" id="say"><span>Se lampan på ditt bord. Mattan på ditt golv. Tavlan på din vägg. Innan du köper.</span></p></div>
        <div class="wrap rh">
          <div class="rh-copy">
            <span class="eyebrow rh-promise">Mitt rum</span>
            <h2 class="display">Prova produkterna i ditt rum.</h2>
            <p class="lead">Ta en bild av ditt rum, eller börja i ett exempelrum. Peka ut var sakerna ska stå och se bilden med dem på plats. Sedan handlar du allt med en knapp.</p>
            <ol class="rh-steps"><li><b>Välj rum</b><span>Ta en bild med telefonen, eller börja i ett exempelrum.</span></li><li><b>Peka ut</b><span>Välj upp till fem saker och visa var de ska stå.</span></li><li><b>Skapa bilden</b><span>Se rummet med sakerna på plats och handla allt med en knapp.</span></li></ol>
            <div class="ctrl-row" style="margin-top:2rem"><a class="btn" href="#mitt-rum">Prova i Mitt rum</a><button class="btn ghost" type="button" data-room-setup="#mitt-rum">Lägg in ditt rum</button></div>
            <p class="small" style="margin-top:1rem">Bilden sparas bara i din webbläsare. Den skickas till oss först om du själv väljer att skapa en AI-bild.</p>
          </div>
          ${demoFig()}
        </div>
      </section>

      <section class="hrooms" aria-label="Handla efter rum"><div class="wrap hrooms-in">
        ${RQ.roomsNow().map((r) => `<a class="hroom" href="#rum-${r.id}"><span class="hroom-im"><img src="assets/img/rum/${r.id}-600.webp" srcset="${RQ.srcset(`assets/img/rum/${r.id}-600.webp`)}" sizes="(max-width: 640px) 94vw, 31rem" alt="" loading="lazy" decoding="async" width="600" height="750"></span><span>${esc(r.name)}</span></a>`).join("")}
        <a class="hroom all" href="#butik"><span class="hroom-im"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg></span><span>Alla produkter</span></a>
      </div></section>

      ${RQ.LOOKS.length ? `<section class="sec looks-sec" id="looks-hem">
        <div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">Looks</h2><p>${RQ.looksSay("Tre till fem saker som hör ihop. Ett tryck, så ligger allt i varukorgen.", "Saker som hör ihop. Ett tryck, så ligger allt i varukorgen.")}</p></div><span class="sec-end">${RQ.rowNav("homeLooks", "looks")}<a class="link" href="#looks">Alla looks</a></span></div>
          <div class="looks-row" id="homeLooks">${/* a phone (16 dec): Veckans rum is the first card here instead of a part of its own further down, so the page is shorter; the stylesheet shows it on a phone only */ weekLook() ? RQ.lookCard(weekLook()).replace('<article class="lc">', '<article class="lc lc-wk">').replace(/<span class="lc-tag">[^<]*<\/span>/, '<span class="lc-tag">Veckans rum</span>') : ""}${RQ.looksNow().filter((x) => x !== weekLook()).map(RQ.lookCard).join("")}</div></div>
      </section>` : ""}

      ${RQ.svepHome ? RQ.svepHome.html() : ""}

      ${weekly()}

      ${skapaHome()}

      ${RQ.PRODUCTS.some((p) => p.cat === "kok-matplats") ? `<section class="hduk" aria-label="Nytt: Dukning"><a class="hduk-in" href="#kategori-kok-matplats">
        <picture><source media="(max-width: 820px)" srcset="assets/img/duk/steg-m-540.webp 540w, assets/img/duk/steg-m-1080.webp 1080w" sizes="100vw"><img src="assets/img/duk/steg-1920.webp" srcset="assets/img/duk/steg-960.webp 960w, assets/img/duk/steg-1920.webp 1920w, assets/img/duk/steg-2880.webp 2880w" sizes="100vw" alt="Samma bord i tre steg: tabletter och löpare, sedan tallrikar och bestick, sist maten" loading="lazy" decoding="async" width="1920" height="823"></picture>
        <span class="hduk-card"><span class="eyebrow">Nytt</span><span class="hduk-h">Duka bordet, steg för steg.</span><span class="hduk-p">Tallrikar i stengods, bestick, linne och jute som hör ihop. Se bordet bli dukat när du scrollar.</span><span class="btn sm">Se dukningen</span></span>
      </a></section>` : ""}

      ${RQ.whyHtml()}

      <section class="sec cta-band" id="bli-forst">
                <div class="wrap"><div><h2>${window.RQ_WHEN("Bli först när vi öppnar.", offer ? `Få ${esc(offer)}.` : "Nyheter i din mejl.")}</h2><p class="lead">${window.RQ_WHEN(`${offer ? `Skriv upp dig så får du ${esc(offer)}.` : "Skriv upp dig så mejlar vi när vi öppnar."} Till dess kan du prova Mitt rum gratis och se produkterna i ditt eget rum.`, offer ? "Skriv upp dig för nyhetsbrevet, så mejlar vi din rabattkod." : "Skriv upp dig för nyhetsbrevet, så får du nya produkter och stylingtips ibland.")}</p></div>
          <div class="signup" id="formBox"><form id="signup" novalidate><label for="email">Din e-post</label><div class="field"><input id="email" name="email" type="email" autocomplete="email" placeholder="namn@exempel.se" required><button class="btn" type="submit">Skriv upp mig</button></div><p class="status" id="formErr" role="alert"></p><p class="fine">${window.RQ_WHEN("Vi mejlar när vi öppnar och ibland med stylingtips.", "Vi mejlar nyheter och stylingtips ibland.")} Vi delar aldrig din adress, och du kan avregistrera dig när du vill.</p></form>
            <div class="ok" role="status" aria-live="polite"><h3>Tack. Du står på listan.</h3><p id="okText">${window.RQ_WHEN(offer ? "Vi hör av oss med din rabattkod när RumIQ öppnar." : "Vi hör av oss när RumIQ öppnar.", offer ? "Din rabattkod kommer med e-post." : "Vi hör av oss när det finns något nytt.")}</p><a class="btn ghost sm" href="#mitt-rum">${window.RQ_WHEN("Prova Mitt rum under tiden", "Prova Mitt rum")}</a></div></div></div>
      </section>`,
      mount: mountHome,
    };
  };

  /* the "whole shop in your room" demo: the customer's own room and scene if they have one, otherwise a sample */
  function demoFig(o) { // o.bare: without the card's button (Mitt rum's empty page keeps you in Studio)
    /* founder 7 dec: the same show picture for everyone, signed in or not, whatever stands in your own room; your own room is in Mitt rum */
    /* sample: a real photo pair (same room before and after), with small product tags in the "after" half. Before is on the
       left and after on the right, so the pair is shown mirrored: the things stand on the right (x below is in the mirrored photo).
       Each tag is a link to its product (founder 27 dec: a dot that cannot be pressed only confuses) */
    const SAMPLE = [{ h: "lysa-keramiklampa", x: 86, y: 47, l: 1 }, { h: "plad-ullblandning-havre", x: 44, y: 57 }, { h: "flatad-forvaringskorg", x: 75, y: 74, l: 1 }];
    const items = SAMPLE.filter((it) => RQ.byHandle(it.h)); /* a tag only on what the shop sells */
    const total = items.reduce((s, it) => s + RQ.byHandle(it.h).price, 0);
    const set = (k) => RQ.srcset(`assets/img/rum/sovrum-${k}-900.webp`);
    const sizes = "(max-width: 900px) 100vw, 60vw";
    const stage = `<div class="rh-stage rh-photo" style="aspect-ratio:1344 / 752"><img class="rh-bg rh-flip" src="assets/img/rum/sovrum-fore-900.webp" srcset="${set("fore")}" sizes="${sizes}" alt="Ett ljust sovrum innan, med tomt nattduksbord och bar säng" loading="lazy" decoding="async" width="1344" height="752"><div class="ba-after"><img class="rh-bg rh-flip" src="assets/img/rum/sovrum-efter-900.webp" srcset="${set("efter")}" sizes="${sizes}" alt="Samma sovrum med Lysa keramiklampa, Pläd ullblandning havre och Flätad förvaringskorg" loading="lazy" decoding="async" width="1344" height="752">${items.map((it) => { const p = RQ.byHandle(it.h); return `<a class="rh-tag${it.l ? " l" : ""}" href="#produkt-${it.h}" style="left:${it.x}%;top:${it.y}%"><i aria-hidden="true"></i><span><b>${RQ.esc(p.name)}</b> ${S.priceText(p)}</span></a>`; }).join("")}</div>`;
    // the line starts left of the things, so every one of them shows "after" at first
    const start = 31;
    return `<figure class="rh-fig bav" style="--ba:${start}%">${stage}
      <span class="ba-tag ba-before" aria-hidden="true">Före</span><span class="ba-tag ba-now" aria-hidden="true">Med RumIQ</span><span class="ba-line" aria-hidden="true"><i></i></span>
      <input class="ba-range" type="range" min="0" max="100" value="${start}" aria-label="Jämför rummet före och efter. Dra åt vänster för att visa fler produkter."></div>
      <figcaption class="rh-card">${!items.length ? `<span><b>Samma rum, före och efter</b><span>Några få saker gör skillnad.</span></span>${o && o.bare ? "" : `<a class="btn sm" href="#mitt-rum">Prova i ditt rum</a>`}</figcaption></figure>` : `<span><b>Hela rummet</b><span>${items.length} ${items.length === 1 ? "produkt" : "produkter"} · ${S.kr(total).replace(/ (?=kr$)/, "\u00a0")}</span></span>${o && o.bare ? "" : `<button class="btn sm" type="button" data-rh-try="${items.map((it) => it.h).join(",")}">Prova det här rummet</button>`}</figcaption></figure>`}`;
  }

  /* Why RumIQ: four reasons to trust a new shop, every figure read from RQ_CONFIG */
  RQ.whyHtml = () => {
    const C = window.RQ_CONFIG || {}, d = C.delivery || {}, mail = (C.company || {}).email || "support@rumiq.se";
    const ico = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
    const items = [
      [ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), "Ärligt, hela vägen", window.RQ_WHEN("Vi säger vad som är exempel och vad som är gjort med AI, och du ser hela summan innan du betalar.", "Vi säger vad som är gjort med AI, hittar inte på omdömen och visar hela summan innan du betalar.")], /* v15.8: "Se det hemma först" was said three times on the page */
      [ico('<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/>'), d.minDays ? `Målet: hemma om ${d.minDays}–${d.maxDays} arbetsdagar` : "Leverans till ombud, paketskåp eller hem", `${d.fromCountry || "Lager i EU"}. Du ser beräknat datum innan du beställer och väljer ombud, paketskåp eller hem.`],
      [ico('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>'), d.openPurchaseDays ? `${d.openPurchaseDays} dagars öppet köp` : "14 dagars ångerrätt", `Ångra med en knapp på sajten. ${d.returnText || ""}`.trim()],
      [ico('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'), "Du är med och väljer", "Färre, bättre saker. Rösta fram nästa produkt i Önska, så vet vi vad vi ska ta in."],
    ];
    return `<section class="sec why" id="varfor" aria-labelledby="whyH"><div class="wrap">
        <div class="sec-head"><h2 class="h2" id="whyH">Därför RumIQ</h2><p>En ny butik ska vara lätt att lita på. Det här kan du räkna med.</p></div>
        <ul class="why-grid">${items.map(([i, b, t]) => `<li>${i}<b>${b}</b><span>${t}</span></li>`).join("")}</ul>
        <p class="why-foot">Frågor? Skriv till <a href="mailto:${mail}">${mail}</a>, eller läs mer <a href="#om">om oss</a> och <a href="#sa-fungerar-det">hur det fungerar</a>.</p>
      </div></section>`;
  };

  RQ.demoFig = demoFig;

  // Where waiting-list sign-ups go. Empty = preview mode: the thank-you shows but nothing is saved.
  // Before launch, paste the Formspree form URL here (https://formspree.io/f/xxxxxxx).
  RQ.FORM_ENDPOINT = (window.RQ_CONFIG && window.RQ_CONFIG.formEndpoint) || "";

  /* evaluation 27 nov, "Ett skäl att komma tillbaka": Veckans rum, one of the looks each ISO week, in its own sample room */
  const isoWeek = (d = new Date()) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7); };
  /* the week's look is one that can be bought whole, when there is one */
  const weekLook = () => { const all = RQ.LOOKS || [], ok = RQ.lookWhole ? all.filter(RQ.lookWhole) : all, L = ok.length ? ok : all; return L[isoWeek() % L.length] || null; };
  const weekly = () => { const l = weekLook(); if (!l) return ""; const w = isoWeek(), ps = l.items.map((h) => RQ.byHandle(h)).filter(Boolean); if (!ps.length) return "";
    const rate = !RQ.lookWhole || RQ.lookWhole(l) ? +((window.RQ_CONFIG || {}).lookDiscount || 0) : 0, sum = S.sumOf(l.items);
    return `<section class="sec wk" id="veckans-rum" aria-labelledby="wkH"><div class="wrap wk-in">
        <a class="wk-im" href="#look-${l.id}" tabindex="-1" aria-hidden="true"><img src="${RQ.lookPic(l)}" srcset="${RQ.srcset(RQ.lookPic(l))}" sizes="(max-width: 900px) 100vw, 50vw" alt="" loading="lazy" decoding="async" width="1600" height="893"></a>
        <div class="wk-tx"><span class="eyebrow">Veckans rum${window.RQ_BUILD ? "" : ` · vecka ${w}`}</span><h2 class="h2" id="wkH">${esc(l.name)}</h2><p class="lead">${esc(l.lead)}</p>
          <div class="wk-items" style="--n:${Math.min(5, ps.length)}">${ps.map((p) => `<a href="#produkt-${p.handle}" class="wk-it"><img src="${RQ.cut(p)}" alt="" loading="lazy"><span>${esc(p.name)}</span></a>`).join("")}</div>
          <p class="small"><span>${ps.length} saker · ${S.kr(sum)}</span>${rate ? ` · <span>hela looken ${Math.round(rate * 100)} % lägre</span>` : ""}</p>
          <div class="ctrl-row"><button class="btn" type="button" data-rh-try="${ps.map((p) => p.handle).join(",")}" data-rh-room="${l.room}">${RQ.roomIco}<span>Prova rummet</span></button><a class="btn ghost" href="#look-${l.id}">Se looken</a></div>
          <p class="small wk-next">Ett nytt rum varje måndag.</p></div></div></section>`; };

  /* used by both scroll films (here and duk.js): true while the film plays forward toward the time the scroll points at.
     A long way ahead it first jumps closer; near the goal, or when the scroll goes back, it stops and the caller seeks */
  RQ.filmRun = (v, goal, stopped) => {
    const ahead = goal - v.currentTime, on = !!v._run;
    if (ahead > (on ? 0.03 : 0.09) && !v._noRun) {
      if (ahead > 3 && !v.seeking) { v.currentTime = goal - 1.6; return true; }
      const want = Math.max(0.5, Math.min(6, ahead / 0.13)), now = v.playbackRate; if (Math.abs(want - now) > now * 0.12) v.playbackRate = want;
      if (!on || v.paused) { v._run = true; const pl = v.play(); if (pl && pl.catch) pl.catch((e) => { if (e && e.name === "AbortError") return; v._run = false; v._noRun = true; v.playbackRate = 1; }); } /* a browser that will not play it: seeks, as before */
      return true; }
    if (on) { v._run = false; v.pause(); v.playbackRate = 1; if (stopped) stopped(); }
    return false; };

  function mountHome(root) {
    const off = [];
    const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); off.push(() => t.removeEventListener(ev, fn, o)); };
    const hero = $("#hero", root), video = $("#heroVideo", root), first = $(".stage .first", root), wide = $(".stage .wide", root), cue = $("#cue", root);
    const rests = $$(".stage .rest", root), add = $("#heroAdd", root), band = $(".stage .bands", root), scrim = $(".stage .scrim", root);
    let isStatic = staticHero(); const html = document.documentElement;
    let phone = !isStatic && phoneNow();
    html.classList.toggle("static", isStatic); html.classList.toggle("filmm", phone);
    let duration = 0, ready = false, shown = 0, running = false, SEG = phone ? SEG_M : SEG_D, tier = deskTier(), lastT = 0, seekAt = 0, seekN = 0, seekSum = 0, stepping = false, cueHidden = false, alive = true, asked = false, top = 0, span = 1, restAt = -1, addAt = -1, bandOp = 1;
    /* the finished room is fetched only when it will be seen: as the still hero */
    const showWide = (over) => { if (!wide.getAttribute("src")) { const n = phoneNow(); wide.sizes = n ? "100vw" : WIDE_SIZES; wide.srcset = n ? WIDE_SET_M : WIDE_SET; wide.src = n ? "assets/img/film/m6-540.webp" : "assets/img/film/r6-1920.webp"; } if (over) wide.classList.add("over"); };
    /* rest i: the sharp still over the film (two images, so one fades into the next); rest 0 is the first picture itself */
    const restShow = (i) => {
      if (i === 0) first.style.opacity = 1;
      if (i === restAt) return; restAt = i;
      const [a, b] = rests[0].classList.contains("on") ? [rests[1], rests[0]] : [rests[0], rests[1]];
      if (i === 0) { a.classList.remove("on"); b.classList.remove("on"); return; }
      const src = restSrc(i, phone);
      const done = () => { if (restAt !== i || !alive) return; a.classList.add("on"); b.classList.remove("on"); first.style.opacity = 0; };
      if (a.getAttribute("src") === src && a.complete) done(); else { a.onload = done; a.src = src; }
      if (i < STEPS) { const nx = new Image(); nx.src = restSrc(i + 1, phone); } };
    const restHide = () => { if (restAt === -1) return; restAt = -1; rests.forEach((r) => r.classList.remove("on")); if (ready) first.style.opacity = 0; };
    /* the card that names what came into the room */
    const addShow = (i) => {
      if (i === addAt) return; addAt = i;
      const list = (ADDED[i] || []).map((h) => RQ.byHandle(h)).filter(Boolean);
      if (!list.length) { add.classList.remove("on"); return; }
      add.innerHTML = `<small>Nytt i rummet</small>${list.map((p) => `<a href="#produkt-${p.handle}">${esc(p.name)}</a>`).join("")}`;
      add.classList.add("on"); };
    /* a phone: the words lie over the lower half, so they make way for the room as soon as it starts to fill */
    const bandFade = (p) => { const o = phone ? Math.max(0, Math.min(1, 1 - (p - 0.02) / 0.06)) : 1; if (o === bandOp) return; bandOp = o;
      band.style.opacity = o; band.style.visibility = o ? "" : "hidden"; scrim.style.opacity = phone ? 0.35 + 0.65 * o : ""; };
    const goStatic = () => { isStatic = true; phone = false; html.classList.add("static"); html.classList.remove("filmm"); restHide(); first.style.opacity = 1; add.classList.remove("on"); band.style.opacity = band.style.visibility = scrim.style.opacity = ""; if (!mq(WIDE_FIRST)) showWide(true); };
    /* where the hero starts and how far it scrolls, measured once and after a resize (not every frame) */
    const measure = () => { sy = scrollY; top = hero.getBoundingClientRect().top + sy; span = Math.max(1, hero.offsetHeight - innerHeight); };
    let sy = scrollY; /* read when the page scrolls, not in every frame: asking for it makes the browser lay the page out at once */
    const prog = () => Math.min(1, Math.max(0, (sy - top) / span));
    const tick = () => {
      if (!alive || isStatic) { running = false; return; }
      const p = prog(), u = filmU(p);
      if (!cueHidden && p > 0.03) { cue.style.opacity = 0; cueHidden = true; }
      bandFade(p); if (!phone || !ready) addShow(Math.min(STEPS, Math.floor(u + 0.5)));
      if (phone) {
        /* a phone plays forward to the next rest once you are a little way into a step, and jumps back when you scroll up */
        const goal = Math.min(STEPS, Math.floor(u + 0.6));
        if (!ready) { restShow(goal); running = false; return; }
        const end = Math.min(duration - 0.05, goal * SEG), cur = video.currentTime;
        addShow(Math.min(goal, Math.floor(cur / SEG + 0.35))); /* the sign names a thing when it has come into the picture, not before */
        if (cur < end - 0.04) {
          restHide(); video.playbackRate = end - cur > SEG * 1.2 ? 2.5 : 1.3;
          if (video.paused && !video.seeking) { const pl = video.play(); if (pl && pl.catch) pl.catch(() => { video.currentTime = end; }); }
          requestAnimationFrame(tick); return; }
        if (cur > end + 0.04) { restHide(); if (!video.paused) video.pause(); if (!video.seeking) video.currentTime = end; requestAnimationFrame(tick); return; }
        if (!video.paused) video.pause();
        restShow(goal); running = false; return;
      }
      const rest = Math.abs(u - Math.round(u)) < 1e-6 ? Math.round(u) : -1;
      if (!ready) { restShow(Math.round(u)); running = false; return; }
      const target = Math.min(duration - 0.04, u * SEG);
      /* the shown time glides toward the scroll at the same pace on a 60 and a 120 Hz screen, and each seek asks for the middle of a frame */
      const now = performance.now(), dt = Math.min(64, lastT ? now - lastT : 16); lastT = now;
      /* forward the film plays, as fast as the scroll asks for: the browser draws every picture it can, where a seek for each one starts over from the last key picture */
      const run = RQ.filmRun(video, target, () => { shown = video.currentTime; });
      if (run) { restHide(); shown = Math.min(video.currentTime, target); requestAnimationFrame(tick); return; }
      shown += (target - shown) * (1 - Math.exp(-dt / 105)); if (Math.abs(target - shown) < 0.004) shown = target;
      if (shown !== target) restHide();
      const want = Math.min(duration - 0.01, (Math.round(shown * FPS_D) + 0.5) / FPS_D);
      if (!video.seeking && Math.abs(video.currentTime - want) > 0.004) { seekAt = now; video.currentTime = want; }
      if (shown === target && !video.seeking) { if (rest >= 0) restShow(rest); running = false; lastT = 0; return; }
      requestAnimationFrame(tick);
    };
    const wake = () => { if (!running && !isStatic && alive) { running = true; requestAnimationFrame(tick); } };

    const attach = async (url) => {
      video.src = url;
      await new Promise((ok, bad) => { video.addEventListener("loadeddata", ok, { once: true }); video.addEventListener("error", bad, { once: true }); video.load(); });
      duration = video.duration || SEG * STEPS; const u = filmU(prog()); seekN = seekSum = seekAt = 0;
      shown = Math.min(duration - 0.05, (phone ? Math.min(STEPS, Math.floor(u + 0.6)) : u) * SEG); video.currentTime = shown;
      await new Promise((ok) => video.addEventListener("seeked", ok, { once: true }));
      if (!alive || isStatic) return;
      ready = true; video.classList.add("ready"); restAt = -2; wake();
    };
    const load = async () => {
      if (videoBlobUrl && videoBlobUrl.phone === phone) { if (!phone && videoBlobUrl.tier != null) tier = videoBlobUrl.tier; return attach(videoBlobUrl.url).catch(() => {}); }
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 45000);
      try {
        const res = await fetch(phone ? VIDEO_SRC_M : DESK[tier], { signal: ctrl.signal }); if (!res.ok) throw new Error("video " + res.status);
        const blob = await res.blob();
        clearTimeout(t); videoBlobUrl = { url: URL.createObjectURL(blob), phone, tier };
        if (alive && !isStatic) await attach(videoBlobUrl.url);
      } catch (e) { clearTimeout(t); videoFailed = true; } /* no film: the sharp stills of each rest take its place as you scroll, nothing jumps */
    };
    /* slow: a heavy cut that this computer seeks too slowly (the mean of 16 seeks over 60 ms) is changed for the next lighter one, once per step */
    on(video, "seeked", () => { if (phone || !seekAt || stepping || tier === 0) return; seekSum += performance.now() - seekAt; seekAt = 0;
      if (++seekN < 16) return; const mean = seekSum / seekN; seekN = seekSum = 0; if (mean < 60) return;
      stepping = true; tier--;
      fetch(DESK[tier]).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => { if (!alive || isStatic) return; const old = videoBlobUrl; videoBlobUrl = { url: URL.createObjectURL(b), phone: false, tier }; return attach(videoBlobUrl.url).then(() => { if (old) URL.revokeObjectURL(old.url); }); }).catch(() => {}).then(() => { stepping = false; }); });
    /* the film is 7-30 MB: it waits for the first sign of scrolling or for the browser to be idle after load */
    const ask = () => { if (asked || isStatic || !alive || videoFailed) return; asked = true; load(); };

    // dust and motes, whisper level
    const dust = (canvas, opts) => {
      if (!canvas || mq("(prefers-reduced-motion: reduce)")) return;
      const cx = canvas.getContext("2d"); let w, h, motes = [], vis = true, raf = 0;
      const size = () => { const d = Math.min(2, devicePixelRatio || 1); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; cx.setTransform(d, 0, 0, d, 0, 0);
        motes = Array.from({ length: opts.count }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.4 + Math.random() * 1.3, vx: (Math.random() - 0.3) * 0.12, vy: -0.03 - Math.random() * 0.1, t: Math.random() * 6.28 })); };
      // the motes drift for the first five seconds on screen and then rest where they are (moving things stop by themselves, WCAG 2.2.2)
      let moved = 0, last = 0;
      const draw = (now) => { if (!alive) return; if (last && now) moved += Math.min(100, now - last); last = now || 0; if (moved > 5000) { raf = 0; return; } cx.clearRect(0, 0, w, h); for (const m of motes) { m.x += m.vx; m.y += m.vy; m.t += 0.01; if (m.y < -4) m.y = h + 4; if (m.x > w + 4) m.x = -4; if (m.x < -4) m.x = w + 4;
          const a = opts.alpha(m.x / w, m.y / h) * (0.55 + 0.45 * Math.sin(m.t)); if (a <= 0.01) continue; cx.beginPath(); cx.arc(m.x, m.y, m.r, 0, 6.283); cx.fillStyle = `rgba(${opts.rgb},${a})`; cx.fill(); }
        raf = vis ? requestAnimationFrame(draw) : 0; if (!vis) last = 0; };
      size(); on(window, "resize", size, { passive: true });
      const ob = new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis && !raf && moved <= 5000) raf = requestAnimationFrame(draw); }); ob.observe(canvas); off.push(() => ob.disconnect());
    };


    if (RQ.svepHome) off.push(RQ.svepHome.mount(root));
    /* review N9: the sample card opens these very things in the bedroom, not the whole shop */
    const tryRoom = (e) => { const t = e.target.closest("[data-rh-try]"); if (!t || !RQ.room.place) return; RQ.room.place({ room: t.dataset.rhRoom || "sovrum", items: t.dataset.rhTry.split(",").map((h) => ({ h })) }); };
    root.addEventListener("click", tryRoom); off.push(() => root.removeEventListener("click", tryRoom));
    off.push(RQ.mountRowNav(root));

    // waiting list
    const form = $("#signup", root), err = $("#formErr", root), btn = form.querySelector("button");
    on(form, "submit", async (e) => {
      e.preventDefault(); const v = form.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { err.textContent = "Skriv en e-postadress, till exempel namn@exempel.se."; form.email.focus(); return; }
      err.textContent = "";
      btn.disabled = true; btn.textContent = "Skickar…";
      const res = await RQ.subscribe({ email: v, lista: window.RQ_WHEN("Väntelista", "Nyhetsbrev") });
      if (res === "error") { btn.disabled = false; btn.textContent = "Skriv upp mig"; err.textContent = "Det gick inte att skicka just nu. Försök igen om en stund."; return; }
      // nothing is connected to receive the address: say that, not "Tack. Du står på listan."
      if (res === "preview") { const h = $("#formBox .ok h3", root); if (h) h.textContent = "Förhandsversion"; $("#okText", root).textContent = "Adressen sparas inte ännu. Skriv gärna upp dig igen när butiken har öppnat."; }
      $("#formBox", root).classList.add("sent");
    });

    const onScroll = () => { sy = scrollY; ask(); wake(); RQ.navCheck(); };
    on(window, "scroll", onScroll, { passive: true });
    on(window, "wheel", ask, { passive: true }); on(window, "keydown", ask);
    /* a window dragged from a desktop to a phone width (or back) gets the still hero: the film was made for the other shape */
    on(window, "resize", () => { if (!isStatic && (staticHero() || phoneNow() !== phone)) goStatic(); measure(); wake(); RQ.navCheck(); }, { passive: true });
    if (isStatic) { if (!mq(WIDE_FIRST)) showWide(true); }
    else {
      measure(); if (!phone) dust($("#dust", root), { count: 60, rgb: "255,244,222", alpha: (x, y) => Math.max(0, 1 - Math.abs(x - (0.7 - y * 0.35)) * 3.2) * 0.55 }); wake();
      if (videoBlobUrl || scrollY > 0) ask();
      else { const idle = () => (window.requestIdleCallback ? requestIdleCallback(ask, { timeout: 4000 }) : setTimeout(ask, 2000)); if (document.readyState === "complete") idle(); else on(window, "load", idle); }
    }

    /* the big line fills in and the three steps light up as the page is scrolled (founder 6 dec). Without this, or with
       reduced motion, the line is simply white and every step is lit */
    const say = $("#say", root), steps = $$(".rh-steps li", root);
    if (say && !mq("(prefers-reduced-motion: reduce)")) {
      let sRaf = 0, sP = -1, sN = -1; say.classList.add("live"); if (steps.length) steps[0].parentNode.classList.add("live");
      const clamp = (x) => Math.max(0, Math.min(1, x));
      const sPaint = () => { sRaf = 0; if (!alive) return; const vh = window.innerHeight, r = say.getBoundingClientRect();
        const p = Math.round(clamp((vh * 0.92 - r.top) / (vh * 0.42 + r.height / 2)) * 200) / 200; if (p !== sP) { sP = p; say.style.setProperty("--p", p); }
        if (steps.length) { const q = steps[0].parentNode.getBoundingClientRect(), n = Math.ceil(clamp((vh * 0.86 - q.top) / (vh * 0.42)) * steps.length); if (n !== sN) { sN = n; steps.forEach((li, i) => li.classList.toggle("on", i < n)); } } };
      const sAsk = () => { if (!sRaf) sRaf = requestAnimationFrame(sPaint); };
      on(window, "scroll", sAsk, { passive: true }); on(window, "resize", sAsk, { passive: true }); sPaint();
    }

    return () => { alive = false; off.forEach((f) => f()); html.classList.remove("static", "filmm"); };
  }
})();
