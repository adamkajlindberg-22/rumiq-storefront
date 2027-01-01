/* RumIQ: Sparat, the customer's home on the site (address mitt-hem), the room sheet and the moodboard.
   One place for everything saved: the rooms first ("Fortsätt där du slutade", big cards with the newest
   after-picture and one next step), then Alla bilder, favourites, style, stylist conversation, looks and
   moodboards, articles. Data: RQ.hem / RQ.vault (hem.js), pictures: RQ.aiLib (ai.js). */
(function () {
  const RQ = window.RQ, S = RQ.shop, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc, kr = S.kr, H = RQ.hem;
  if (!H) return;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const typeName = (t) => (RQ.roomById(t) || {}).name || "Rum";
  const sampleImg = (t) => (RQ.SAMPLE_ROOMS.find((x) => x.id === t) || RQ.SAMPLE_ROOMS[0]).img.replace("-1600", "-900");
  const boards = () => S.store.get("rumiq-boards", []).filter((b) => b && b.id && Array.isArray(b.items));
  const saveBoards = (l) => RQ.vault.set("rumiq-boards", l.slice(0, 30));

  /* ------------------------------------------------------------------ the page */
  const styleChips = (cur, attr) => Object.entries(RQ.STYLES).map(([k, s]) => `<button type="button" class="chip" ${attr}="${k}" aria-pressed="${cur === k}">${esc(s.name)}</button>`).join("");
  const typeOpts = (cur) => ["vardagsrum", "sovrum", "kok", "hall", "badrum", "hemmakontor", "uteliv"].map((t) => `<option value="${t}"${t === cur ? " selected" : ""}>${esc(typeName(t))}</option>`).join("");
  const firstRoom = () => `<div class="hem-first" id="hemFirst"><span class="eyebrow">Börja här</span><h3 class="h3">Skapa ditt första rum</h3>
      <p class="lead">Ge rummet ett namn och välj vilket slags rum det är. Allt du gör sedan, bilder, produkter och listor, hamnar där.</p>
      <form class="hem-first-f" id="hemFirstF" novalidate>
        <label>Rummets namn<input name="label" maxlength="40" placeholder="Till exempel Vardagsrum" autocomplete="off"></label>
        <label>Slags rum<select name="type">${typeOpts("vardagsrum")}</select></label>
        <fieldset class="hem-first-st"><legend>Stil <small>valfritt</small></legend><div class="chips">${styleChips(null, "data-first-style")}</div></fieldset>
        <div class="ai-row"><button class="btn" type="submit" name="go" value="sample">Börja med ett exempelrum</button><button class="btn ghost" type="submit" name="go" value="own">Lägg in ditt rum</button></div>
        <p class="small">${RQ.ai && RQ.ai.promise ? (S.customer() && RQ.ai.live && RQ.ai.live() ? "" : `<span>${RQ.ai.promise(true)}</span>`) : ""}</p></form>
      <figure class="hem-first-fig" aria-hidden="true"><img src="assets/img/rum/vardagsrum-900.webp" alt="" width="900" height="675" loading="lazy"></figure></div>`;
  /* signed out before the browser is emptied: the account keeps what it has, and is not told that everything was removed */
  const outFirst = async () => { if (RQ.auth && RQ.auth.follows && RQ.auth.follows()) { try { await Promise.race([RQ.auth.signOut({ forget: true }), new Promise((r) => setTimeout(r, 5000))]); } catch (e) {} } };
  const benefits = () => S.customer() ? "" : `<ul class="hem-bens" aria-label="Det här får du här">
      <li><b>Före och efter sparas</b><span>Varje AI-bild hamnar i rummet, med bilden före.</span></li>
      <li><b>Lista och budget per rum</b><span>Se vad som är kvar att köpa och vad det kostar.</span></li>
      <li><b>Med dig mellan enheter</b><span>Logga in på telefonen eller datorn, så finns dina rum där.</span></li></ul>`;
  const roomCard = (r, big) => { const its = H.items(r), m = H.money(r);
    return `<article class="hem-card${big ? " big" : ""}" data-room-card="${esc(r.id)}"><button type="button" class="hem-card-im" data-hem-open="${esc(r.id)}" aria-label="Öppna ${esc(H.name(r))}"><img src="${esc(H.picture(r) || sampleImg(r.type))}" alt="" data-room-pic="${esc(r.id)}" loading="lazy">${H.picture(r) ? "" : collage(r)}</button>
      <div class="hem-card-tx"><h3 class="h3"><button type="button" class="hem-card-name" data-hem-open="${esc(r.id)}">${esc(H.name(r))}</button></h3>${r.group ? `<p class="small hem-card-grp">${withWho(r.group)}</p>` : ""}
        <p class="hem-prog" data-room-prog="${esc(r.id)}">${progHtml(r, 0)}</p>
        <p class="small">${its.length ? `${its.length} ${its.length === 1 ? "produkt" : "produkter"} · ${kr(m.total)}${r.budget ? (r.budget >= m.total ? ` · ${kr(r.budget - m.total)} kvar av budgeten` : ` · ${kr(m.total - r.budget)} över budgeten`) : ""}` : typeName(r.type)}</p>
        <div class="hem-card-acts">${r.done ? "" : `<button class="btn${big ? "" : " ghost"} sm" type="button" data-hem-next="${esc(r.id)}">${esc(H.progress(r, 0).next.label)}</button>`}<button class="hem-done" type="button" data-hem-done="${esc(r.id)}" aria-pressed="${!!r.done}">${r.done ? "✓ Rummet är klart" : "Markera som klart"}</button></div></div></article>`; };
  /* a link to a part (#mh-…) opens its tab first, so the jump lands on it */
  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="#mh-"]'); if (!a) return; const t = document.getElementById(a.getAttribute("href").slice(1)); if (t && RQ.hemShow(t)) t.scrollIntoView({ block: "start" }); }, true);
  new MutationObserver(() => { const id = (location.hash || "").slice(1); if (!/^mh-/.test(id)) return; const t = document.getElementById(id), p = t && t.closest("[data-mh-panel][hidden]"); if (p) { RQ.hemShow(t); t.scrollIntoView(); } }).observe(document.getElementById("view") || document.body, { childList: true });
  /* a room marked done: the card says so and stops asking for the next step (evaluation 27 nov, "Rummet som projekt") */
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-hem-done]"); if (!b) return; const id = b.dataset.hemDone, r = H.room(id); if (!r) return;
    H.patch(id, { done: !r.done }); RQ.toast(r.done ? `${H.name(r)} är inte markerat som klart.` : `${H.name(r)} är klart. Snyggt!`); if (RQ.currentRoute && RQ.currentRoute() === "mitt-hem") { RQ.router(); const nb = [...document.querySelectorAll("[data-hem-done]")].find((x) => x.dataset.hemDone === id); if (nb) nb.focus({ preventScroll: true }); } });
  // never an empty room on a card: the products' cut-outs over the sample photo, until the editor can draw the room (R.snapshot)
  const collage = (r) => { const its = H.items(r).slice(0, 4); return its.length ? `<span class="hem-card-col" data-room-col="${esc(r.id)}">${its.map((it) => `<img src="${RQ.cut(RQ.byHandle(it.h), it.v || 0)}" alt="">`).join("")}</span>` : ""; };
  const snap = (r, im) => { const R = RQ.room; if (!R || typeof R.snapshot !== "function" || !im) return; Promise.resolve(R.snapshot(r.id, 900)).then((u) => { if (!u || !im.isConnected || im.closest(".hem-card, .mh-next").classList.contains("has-pic")) return; im.src = u; const c = im.parentNode.querySelector(".hem-card-col"); if (c) c.remove(); im.closest(".hem-card, .mh-next").classList.add("snap"); }).catch(() => {}); };
  const progHtml = (r, pics) => H.progress(r, pics).parts.map(([t, ok]) => `<span class="${ok ? "ok" : ""}">${ok ? "✓ " : ""}<span>${esc(t)}</span></span>`).join("<i aria-hidden=\"true\"> · </i>");
  const chatPart = () => { const h = S.store.get("rumiq-chat-saved", []); const qs = (Array.isArray(h) ? h : []).filter((m) => m && m.who === "me");
    return qs.length ? `<div class="hem-chat"><p><b>${esc(qs[0].text.slice(0, 80))}</b> <span class="small">${qs.length} ${qs.length === 1 ? "fråga" : "frågor"}</span></p><a class="btn ghost sm" href="#studio-stylist">Fortsätt samtalet</a></div>` : ""; };

  /* svep2: rooms made together (Svep tillsammans), the groups you swiped with, and your style over time */
  const nameList = (ns) => ns.map((n) => `<b class="sv-name">${esc(n)}</b>`).reduce((a, x, i, l) => (i === 0 ? x : i === l.length - 1 ? `${a} <span>och</span> ${x}` : `${a}, ${x}`), "");
  const withWho = (gr) => { const ns = (gr.names || []).slice(0, 4), more = Math.max(0, (gr.people || 0) - 1 - ns.length);
    return ns.length ? `<span>Med</span> ${nameList(ns)}${more ? ` <span>och ${more} till</span>` : ""}` : `<span>Med ${Math.max(1, (gr.people || 2) - 1)} till</span>`; };
  const groupsHtml = () => { const gs = RQ.svepGroup ? RQ.svepGroup.all().filter((g) => g.me && g.ppl.length > 1) : []; if (!gs.length) return "";
    return `<div class="hem-groups"><h3 class="h3">Svep tillsammans</h3><ul>${gs.slice(0, 6).map((g) => { const r = g.room && H.room(g.room), ns = g.ppl.filter((p) => p.id !== g.me).map((p) => p.n).filter(Boolean);
      const rest = g.ppl.length - 1 - Math.min(3, ns.length), parts = ["<span>Du</span>", ...ns.slice(0, 3).map((x) => `<b class="sv-name">${esc(x)}</b>`), ...(rest > 0 ? [`<span>${rest} till</span>`] : [])];
      return `<li><span class="hem-grp-ppl">${parts.reduce((a, x, i, l) => (i === 0 ? x : i === l.length - 1 ? `${a} <span>och</span> ${x}` : `${a}, ${x}`), "")}</span>
        <small>${RQ.day(g.at, { day: "numeric", month: "short", year: "numeric" })}${r ? ` · ${esc(H.name(r))}` : ""}</small><a class="link" href="#svep-ihop-${esc(RQ.svepGroup.payload(g))}">Öppna resultatet</a></li>`; }).join("")}</ul></div>`; };
  // the mix after each finished round, newest first; honest about where it is kept
  const overTime = () => { const log = RQ.styleLog ? RQ.styleLog.get() : []; if (log.length < 2) return log.length ? `<p class="small hem-ot-note">Svep en runda till, så ser du hur din stil förändras över tid.</p>` : "";
    const keys = ["skandinavisk", "minimalistisk", "klassisk", "mjuk"], first = log[log.length - 1], last = log[0], top = (e) => (e.mix[0] || [])[0];
    const change = top(first) && top(last) && top(first) !== top(last) ? `Från ${RQ.STYLES[top(first)].name.toLowerCase()} till ${RQ.STYLES[top(last)].name.toLowerCase()}.` : top(last) ? `${RQ.STYLES[top(last)].name} hela vägen.` : "";
    return `<div class="hem-ot"><h3 class="h3">Din stil över tid</h3><p class="small">${esc(change)} <span>${log.length} rundor.</span></p>
      <ol class="hem-ot-list">${log.slice(0, 6).map((e, i) => { const m = Object.fromEntries(e.mix), words = e.mix.slice(0, 2).map(([k, v]) => `${RQ.STYLES[k].name} ${v} %`).join(", ");
        return `<li><span class="small"><b>Runda ${log.length - i}</b> ${RQ.day(e.at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span><span class="hem-ot-bar" role="img" aria-label="${esc(e.mix.map(([k, v]) => `${RQ.STYLES[k].name} ${v} %`).join(", "))}">${keys.filter((k) => m[k]).map((k) => `<i data-st="${k}" style="width:${m[k]}%"></i>`).join("")}</span><span class="small hem-ot-w">${esc(words)}</span></li>`; }).join("")}</ol>
      <p class="hem-ot-key small" aria-hidden="true">${keys.map((k) => `<span><i data-st="${k}"></i>${esc(RQ.STYLES[k].name)}</span>`).join("")}</p>
      <p class="small">${RQ.vault.where() === "account" ? "Följer med ditt konto." : RQ.auth && RQ.auth.follows && RQ.auth.follows() ? "Din stil följer med ditt konto. Rundorna sparas i den här webbläsaren." : "Sparas i den här webbläsaren. När kontot är aktivt följer det med dig."}</p></div>`; };

  /* Favoriter: what you love (Svep's Älskar) first, and a way to see only what came from Svep (v15.9) */
  const favSorted = (wish, f) => { const src = RQ.wishSrc ? RQ.wishSrc.all() : {}; return wish.filter((p) => !f || (f === "love" ? src[p.handle] === "love" : !!src[p.handle])).sort((a, b) => (src[b.handle] === "love") - (src[a.handle] === "love")); };
  const favPart = (wish) => { const src = RQ.wishSrc ? RQ.wishSrc.all() : {}, nSv = wish.filter((p) => src[p.handle]).length, nLove = wish.filter((p) => src[p.handle] === "love").length;
    return `${nSv ? `<div class="chips mh-favf" role="group" aria-label="Visa"><button type="button" class="chip" data-favf="" aria-pressed="true">Alla (${wish.length})</button><button type="button" class="chip" data-favf="svep" aria-pressed="false">Från Svep (${nSv})</button>${nLove ? `<button type="button" class="chip" data-favf="love" aria-pressed="false">Älskar (${nLove})</button>` : ""}</div>` : ""}<div id="mhFavGrid">${RQ.grid(favSorted(wish, ""))}</div>`; };
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-favf]"); if (!b) return; const g = document.getElementById("mhFavGrid"); if (!g) return;
    g.innerHTML = RQ.grid(favSorted(S.wishlist(), b.dataset.favf)); document.querySelectorAll("[data-favf]").forEach((x) => x.setAttribute("aria-pressed", x === b)); if (RQ.watch) RQ.watch(g); if (RQ.markImages) RQ.markImages(g); });
  /* founder 24 dec: the profile was one page of 5 000 px. Now it opens on an overview (one next step, and the tools by what you
     want to do), and everything else is under a tab of its own. The tab is kept in the history entry, so Back returns to it */
  const TI = { oversikt: '<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>', rum: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 15l4.5-4 4 3.5 3-2.5 5.5 4.5"/><circle cx="15.5" cy="9" r="1.5"/>', sparat: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', order: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>', abo: '<path d="M12 3.5l1.8 4.9 4.9 1.8-4.9 1.8L12 16.9l-1.8-4.9-4.9-1.8 4.9-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>', konto: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>' };
  let tab = "oversikt";
  const setTab = (k, keep) => { const t = document.querySelector(`[data-mh-tab="${k}"]`); if (!t) return false; tab = k;
    $$("[data-mh-tab]").forEach((b) => { const on = b === t; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
    $$("[data-mh-panel]").forEach((p) => { p.hidden = p.dataset.mhPanel !== k; });
    if (!keep) { try { history.replaceState({ ...(history.state || {}), hemTab: k }, "", location.href); } catch (e) {} }
    return true; };
  /* a part can be asked for from anywhere (a link, a toast, another tool): its tab opens first */
  RQ.hemShow = (el) => { const p = el && el.closest && el.closest("[data-mh-panel]"); if (p && p.hidden) setTab(p.dataset.mhPanel); return !!p; };
  /* one clear next step: the room you are working on, else what you have found so far, else where to start */
  const nextUp = (rooms, wish, style) => {
    const card = (pic, eye, h, tx, btn, id) => `<div class="mh-next"><span class="mh-next-im"${id ? ` data-mh-pic="${esc(id)}"` : ""}>${pic}</span><div class="mh-next-tx"><span class="mh-eye">${eye}</span><h2 class="h2">${h}</h2><p>${tx}</p>${btn}</div></div>`;
    const im = (src) => `<img src="${esc(src)}" alt="" decoding="async">`, last = rooms.find((x) => !x.done);
    /* a room set up in Mitt rum but not saved yet (often just before signing in): what you were doing comes first (1 jan 2027) */
    const on = RQ.room && RQ.room.get && RQ.room.get(), set = on && !(RQ.room.mine && RQ.room.mine()) ? RQ.room.scene() : [], newer = set.length && (!last || String(on.at || "") > String(last.updated || last.at || "")), r = newer ? null : last;
    if (r) { const n = H.items(r).length; return card(`${im(H.picture(r) || sampleImg(r.type))}${H.picture(r) ? "" : collage(r)}`, "Fortsätt där du slutade", esc(H.name(r)), n ? `<span>${n} ${n === 1 ? "produkt" : "produkter"}${H.money(r).total ? ` · ${kr(H.money(r).total)}` : ""}</span>` : "Rummet är skapat. Nu väljer du vad som ska stå där.", `<div class="ctrl-row"><button class="btn" type="button" data-mh-go="${esc(r.id)}">${esc(H.progress(r, 0).next.label)}</button><button class="btn ghost" type="button" data-mh-part="mh-rum">Alla mina rum</button></div>`, r.id); }
    if (newer) { const t = RQ.roomById(on.type), sum = S.sumOf(set.map((it) => `${it.h}::${it.v || 0}`)), pic = on.sample ? sampleImg(on.type) : /^(data:|blob:|assets\/)/.test(on.img || "") ? on.img : sampleImg(on.type);
      return card(`${im(pic)}<span class="hem-card-col">${set.slice(0, 4).map((it) => `<img src="${RQ.cut(RQ.byHandle(it.h), it.v || 0)}" alt="">`).join("")}</span>`, "Fortsätt där du slutade", t ? esc(t.name) : "Ditt rum", `<span>${set.length} ${set.length === 1 ? "sak" : "saker"} på plats${sum ? `, ${kr(sum)}` : ""}.</span> <span>Spara rummet, så finns det här nästa gång.</span>`, `<div class="ctrl-row"><a class="btn" href="#mitt-rum">Öppna rummet</a>${wish.length ? '<button class="btn ghost" type="button" data-mh-part="mh-fav">Visa det sparade</button>' : ""}</div>`); }
    if (wish.length) return card(`${im(sampleImg("vardagsrum"))}<span class="hem-card-col">${wish.slice(0, 4).map((p) => `<img src="${RQ.cut(p)}" alt="">`).join("")}</span>`, "Nästa steg", "Se det du sparat i ett rum", `<span>${wish.length === 1 ? "Du har sparat 1 sak." : `Du har sparat ${wish.length} saker.`}</span> <span>Se hur det passar hemma innan du köper.</span>`, `<div class="ctrl-row"><a class="btn" href="#mitt-rum">Öppna Mitt rum</a><button class="btn ghost" type="button" data-mh-part="mh-fav">Visa det sparade</button></div>`);
    if (style) return card(`${im(sampleImg("vardagsrum"))}`, "Nästa steg", "Prova din stil i ett rum", `<span>Din stil är ${esc(RQ.STYLES[style.style].name.toLowerCase())}.</span> <span>Börja med ett exempelrum eller ditt eget foto.</span>`, `<div class="ctrl-row"><a class="btn" href="#mitt-rum">Öppna Mitt rum</a></div>`);
    return card(`${im(sampleImg("vardagsrum"))}`, "Börja här", "Hitta din stil på en minut", "Svep tio kort. Sedan får du din stil och förslag på saker som passar.", `<div class="ctrl-row"><a class="btn" href="#svep">Börja svepa</a></div>`); };
  RQ.hemPage = () => {
    const rooms = H.rooms().sort((a, b) => ((b.updated || b.at || "") > (a.updated || a.at || "") ? 1 : -1)), wish = S.wishlist(), looks = S.looks(), bs = boards(), arts = S.savedArticles().map(RQ.articleBySlug).filter(Boolean);
    const st0 = S.style(), style = st0 && RQ.STYLES[st0.style] ? st0 : null, aiN = RQ.aiLib ? RQ.aiLib.count() : 0, skN = RQ.skapa ? RQ.skapa.count() : 0, chat = chatPart();
    const none = (title, text, href, label) => `<div class="mh-none"><p><b>${title}</b> <span>${text}</span></p><a class="link" href="${href}">${label}</a></div>`;
    const parts = [
      ["rum", true, `<a href="#mh-rum">Mina rum (${rooms.length})</a>`, `<div id="mh-rum" class="hem-rooms"><div class="sec-row"><div class="sec-head"><h2 class="h3">Mina rum</h2></div>${rooms.length ? `<button class="btn ghost sm" type="button" id="hemNew">Nytt rum</button>` : ""}</div>
        ${rooms.length ? `<div class="hem-cards">${rooms.slice(0, 3).map((r) => roomCard(r, true)).join("")}</div>${rooms.length > 3 ? `<div class="hem-cards small">${rooms.slice(3).map((r, i) => (i < 6 ? roomCard(r, false) : roomCard(r, false).replace("<article", "<article hidden"))).join("")}</div>${rooms.length > 9 ? `<button class="btn ghost sm mh-all" type="button" data-mh-all>Visa alla ${rooms.length} rum</button>` : ""}` : ""}<div id="hemNewBox" hidden>${firstRoom().replace("Skapa ditt första rum", "Skapa ett nytt rum").replace('<span class="eyebrow">Börja här</span>', "")}</div>` : firstRoom()}
        ${groupsHtml()}${benefits()}${rooms.length && RQ.homeRooms ? RQ.homeRooms.html() : ""}</div>`],
      ["bilder", aiN > 0 || !!(((window.RQ_CONFIG || {}).studio || {}).serverLibrary), RQ.aiLib ? `<a href="#mh-bilder" data-ai-count>Alla bilder (${aiN})</a>` : "", RQ.aiLib ? RQ.aiLib.html() : ""],
      ["skapa", skN > 0, `<a href="#mh-skapa">Skapa fritt (${skN})</a>`, RQ.skapa ? RQ.skapa.html() : ""],
      ["fav", wish.length > 0, `<a href="#mh-fav">Produkter (${wish.length})</a>`, `<div id="mh-fav"><div class="sec-row"><div class="sec-head"><h2 class="h3">Produkter</h2></div>${wish.length ? `<span class="mh-favacts"><button class="btn ghost sm" type="button" data-share-wish><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6h14v-6"/></svg><span>Dela listan</span></button><a class="link" href="#onskelista">Listor per rum</a></span>` : ""}</div>${wish.length ? favPart(wish) + (RQ.moreBtn ? RQ.moreBtn(wish.map((p) => p.handle), "Mer som det du sparat") : "") : ""}${wish.length && RQ.priceWatch ? RQ.priceWatch.html(wish.map((p) => p.handle), "mhw") : ""}${wish.length ? "" : `${none("Inget sparat än.", "Tryck på hjärtat på en produkt, så hamnar den här.", "#butik", "Till butiken")}${RQ.svepNudge ? RQ.svepNudge() : ""}`}</div>`],
      ["stil", !!style, `<a href="#mh-stil">Min stil</a>`, `<div id="mh-stil"><div class="sec-head"><h2 class="h3">Min stil</h2></div>${style ? `<div class="result"><h2>${RQ.STYLES[style.style].name}</h2><p style="margin-top:.5rem">${RQ.STYLES[style.style].text}</p><p class="small"><span>Uppdaterad</span> ${RQ.day(style.at, RQ.DAY_Y)}.</p><div class="ctrl-row"><a class="btn sm" href="#svep">Svep mer</a><a class="btn ghost sm" href="#studio-stil">Fyra snabba val</a></div></div>${overTime()}${H.slot({ type: (rooms[0] || {}).type || "vardagsrum", style: style.style, from: "stil" })}` : none("Ingen stil än.", "Svep tio kort, så får du din stilprofil och ett färdigt rumsförslag.", "#svep", "Svep fram din stil")}</div>`],
      ["chat", !!chat, `<a href="#mh-chat">Stylistsamtal</a>`, `<div id="mh-chat"><div class="sec-head"><h2 class="h3">Stylistsamtal</h2></div>${chat || none("Inget sparat samtal.", S.customer() ? "Fråga stylisten, så sparas samtalet här." : "Logga in och fråga stylisten, så sparas samtalet här.", "#studio-stylist", "Fråga stylisten")}</div>`],
      ["looks", looks.length + bs.length > 0, `<a href="#mh-looks">Looks och moodboards (${looks.length + bs.length})</a>`, `<div id="mh-looks"><div class="sec-row"><div class="sec-head"><h2 class="h3">Sparade looks och moodboards</h2></div><button class="btn ghost sm" type="button" data-board-new>Ny moodboard</button></div>
        ${bs.length ? `<div class="hem-boards">${bs.map((b) => `<button type="button" class="hem-board" data-board-open="${esc(b.id)}"><span class="hem-board-ims">${b.items.slice(0, 4).map((it) => RQ.byHandle(it.h) ? `<img src="${RQ.cut(RQ.byHandle(it.h), it.v || 0)}" alt="">` : "").join("")}</span><b>${esc(b.name || "Moodboard")}</b><span class="small">${b.items.length} saker${b.room && H.room(b.room) ? ` · ${esc(H.name(H.room(b.room)))}` : ""}</span></button>`).join("")}</div>` : ""}
        ${looks.length ? `<div class="mylooks">${RQ.savedLooksHtml()}</div>` : bs.length ? "" : none("Inga looks än.", "Spara en färdig look, eller gör en moodboard av det du gillar.", "#looks", "Se alla looks")}</div>`],
      ["art", arts.length > 0, `<a href="#mh-art">Artiklar (${arts.length})</a>`, `<div id="mh-art"><div class="sec-head"><h2 class="h3">Sparade artiklar</h2></div>${arts.length ? `<div class="mag-grid">${arts.map(RQ.magCard).join("")}</div>` : none("Inga sparade artiklar.", "Spara en artikel i magasinet, så hamnar den här.", "#magasin", "Till magasinet")}</div>`],
    ];
    /* each part in its tab: what holds something first, the empty ones after, each with one line that says how it fills */
    const acc = RQ.accountParts ? RQ.accountParts() : [], of = (id) => (acc.find((x) => x[0] === id) || [])[3] || "";
    const pick = (ids) => { const l = parts.filter((x) => ids.includes(x[0])), on = l.filter((x) => x[0] === "rum" || x[1]), off = l.filter((x) => x[0] !== "rum" && !x[1]);
      return `${on.length > 1 ? `<nav class="mh-sub" aria-label="På fliken">${on.map((x) => x[2]).join("")}</nav>` : ""}${on.map((x) => x[3]).join("\n")}${off.length ? `<div class="mh-empty">${on.length ? `<h2 class="h3">Här hamnar också</h2>` : ""}<div class="mh-quiet-in">${off.map((x) => x[3]).join("")}</div></div>` : ""}`; };
    const nPic = aiN + skN, nSaved = wish.length + looks.length + bs.length + arts.length, nOrd = acc.length ? S.orders().length : 0;
    const keep = RQ.vault.where() === "account" ? "Det du sparar följer med ditt konto. Du kan ta bort allt när du vill." : RQ.auth && RQ.auth.follows && RQ.auth.follows() ? (((window.RQ_CONFIG || {}).studio || {}).serverLibrary ? "Dina rum, AI-bilder, favoriter, listor och din stil följer med ditt konto. Rumsfotot du arbetar med finns bara i den här webbläsaren. Du kan ta bort allt när du vill." : "Dina rum, favoriter, listor och din stil följer med ditt konto. Bilderna finns bara i den här webbläsaren. Du kan ta bort allt när du vill.") : S.customer() && RQ.auth && /^(pending|down)$/.test(RQ.auth.mode) ? (RQ.auth.mode === "down" ? "Vi når inte ditt konto just nu. Det du ändrar sparas i den här webbläsaren och skickas till kontot när det går att nå igen." : "Hämtar det senaste från ditt konto…") : "I förhandsversionen finns allt du sparat bara i den här webbläsaren. Inget skickas till oss. Du kan ta bort allt när du vill.";
    const tabs = [
      ["oversikt", "Översikt", 0, `${nextUp(rooms, wish, style)}
          <div class="mh-do"><h2 class="h3">Vad vill du göra?</h2>${RQ.goals(["rum", "skapa", "mala", "svep", "ratt", "fraga"])}</div>
          ${acc.length ? `<div class="mh-plan"><span class="goal-i" aria-hidden="true"><svg viewBox="0 0 24 24">${TI.abo}</svg></span><div><b>Dina AI-bilder</b><span data-ai-balance>${RQ.ai && RQ.ai.promise ? RQ.ai.promise() : ""}</span></div><button class="btn ghost sm" type="button" data-mh-part="mh-abo">Se ditt abonnemang</button></div>` : ""}
          <p class="small mh-priv">Allt du sparar här är privat.</p>`],
      ["rum", "Rum och bilder", rooms.length + nPic, pick(["rum", "bilder", "skapa"])],
      ["sparat", "Sparat", nSaved, nSaved || style || chat ? pick(["fav", "stil", "chat", "looks", "art"]) : `<div class="mh-next mh-first"><span class="mh-next-im"><img src="assets/img/look/mjuk-kvall-900.webp" alt="" decoding="async"></span><div class="mh-next-tx"><h2 class="h2">Här samlas det du gillar</h2><p>Tryck på hjärtat på en produkt, spara en look eller svep fram din stil. Allt hamnar här.</p><div class="ctrl-row"><a class="btn" href="#butik">Till butiken</a><a class="btn ghost" href="#svep">Svep fram din stil</a></div><p class="mh-also"><a class="link" href="#looks">Se alla looks</a><button class="link" type="button" data-board-new>Ny moodboard</button><a class="link" href="#magasin">Till magasinet</a></p></div>${["mh-fav", "mh-stil", "mh-chat", "mh-looks", "mh-art"].map((id) => `<span id="${id}" hidden></span>`).join("")}</div>`],
      ...(acc.length ? [["order", "Beställningar", nOrd, of("order")], ["abo", "Abonnemang", 0, of("abo")]] : []),
      ["konto", "Konto", 0, `${of("uppg")}${of("inst")}<div class="panel" id="mh-data"><h2 class="h3">Det du har sparat</h2><p class="small" style="margin-top:.5rem">${keep}</p><button class="btn ghost sm" type="button" id="clearAll" style="margin-top:1rem">Rensa allt sparat</button><p class="small" id="clearNote" role="status" style="margin-top:.6rem"></p></div>`],
    ];
    /* drawn again on the same visit: the tab stays. Coming here: the overview, or on Back the tab you left */
    if (!(RQ.currentRoute && RQ.currentRoute() === "mitt-hem")) tab = (history.state && history.state.hemTab) || "oversikt";
    if (!tabs.some((t) => t[0] === tab)) tab = "oversikt";
    return {
      title: "Min profil · RumIQ",
      html: `<header class="page-head wrap mh-head">${RQ.crumbs([["Hem", "hem"], ["Min profil"]])}<span class="eyebrow">Min profil</span><h1 class="h1">${S.customer() && S.customer().name ? `Hej, ${esc(String(S.customer().name).split(" ")[0])}` : "Min profil"}</h1>
          <div class="mh-tabs" role="tablist" aria-label="Min profil" data-n="${tabs.length}">${tabs.map(([k, n, c]) => `<button type="button" role="tab" id="mht-${k}" data-mh-tab="${k}" aria-controls="mhp-${k}" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}"><svg viewBox="0 0 24 24" aria-hidden="true">${TI[k]}</svg><span>${n}</span>${c ? `<em>${c}</em>` : ""}</button>`).join("")}</div></header>
        <section class="wrap mh">${tabs.map(([k, , , h]) => `<div class="mh-panel" role="tabpanel" id="mhp-${k}" data-mh-panel="${k}" aria-labelledby="mht-${k}"${k === tab ? "" : " hidden"}>${h}</div>`).join("")}</section>`,
      mount(root) {
        RQ.homeRooms && RQ.homeRooms.mount(root);
        RQ.aiLib && RQ.aiLib.mount(root);
        RQ.skapa && RQ.skapa.mount(root);
        if (RQ.accountMount) RQ.accountMount(root);
        if (RQ.ai && RQ.ai.hydrate) RQ.ai.hydrate();
        { const bar = $(".mh-tabs", root), list = $$("[data-mh-tab]", bar);
          bar.addEventListener("click", (e) => { const b = e.target.closest("[data-mh-tab]"); if (b) setTab(b.dataset.mhTab); });
          bar.addEventListener("keydown", (e) => { const i = list.indexOf(document.activeElement), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key]; if (i < 0 || n === undefined) return; e.preventDefault(); const b = list[(n + list.length) % list.length]; setTab(b.dataset.mhTab); b.focus(); }); }
        { const j = RQ.ss.get("rumiq-hem-jump"); if (j) { RQ.ss.set("rumiq-hem-jump", ""); if (document.getElementById(j)) { RQ.hemShow(document.getElementById(j)); let moved = false; const mv = () => { moved = true; }; ["wheel", "touchstart", "keydown"].forEach((k) => window.addEventListener(k, mv, { once: true, passive: true })); /* the page can still grow above the part (pictures, the subscription box), so the jump is checked again until the customer moves */ let want = null; [120, 600, 1300].forEach((ms) => setTimeout(() => { const t = document.getElementById(j); /* looked up each time: the page can be drawn again meanwhile */ if (moved || !t) return; if (want === null || Math.abs(t.getBoundingClientRect().top - want) > 40) { t.scrollIntoView({ block: "start" }); want = t.getBoundingClientRect().top; } }, ms)); } } }
        // the newest after-picture on each room card, and its progress with the picture count
        // (again when a picture moves to another room: the card it left shows its own state again)
        const cards = () => RQ.aiLib && RQ.aiLib.pics().then((pics) => { if (!root.isConnected) return; H.rooms().forEach((r) => { const mine = pics.filter((p) => p.roomId === r.id), im = $(`[data-room-pic="${r.id}"]`, root), pr = $(`[data-room-prog="${r.id}"]`, root), nx = $(`[data-hem-next="${r.id}"]`, root);
          if (mine[0] && im) { im.src = mine[0].url; im.closest(".hem-card").classList.add("has-pic");
            { const K = RQ.aiLib.setKey, card = im.closest(".hem-card"), old = K && H.items(r).length && K(mine[0].items) !== K(H.items(r)); let tag = $(".hem-card-old", card); // device4 D5: an older picture says so
              if (old && !tag) { tag = document.createElement("span"); tag.className = "hem-card-old"; tag.textContent = "Bild från tidigare"; im.parentNode.appendChild(tag); } else if (!old && tag) tag.remove(); } const c = im.parentNode.querySelector(".hem-card-col"); if (c) c.remove(); } else if (im) { const card = im.closest(".hem-card"); if (card.classList.contains("has-pic")) { card.classList.remove("has-pic"); im.src = H.picture(r) || sampleImg(r.type); } snap(r, im); } if (pr) pr.innerHTML = progHtml(r, mine.length); if (nx) nx.textContent = H.progress(r, mine.length).next.label; }); });
        cards();
        { const f = $("[data-mh-pic]", root); if (f) { const r = H.room(f.dataset.mhPic); if (r) (RQ.aiLib ? RQ.aiLib.pics(r.id) : Promise.resolve([])).then((l) => { const im = $("img", f); if (!im || !im.isConnected) return; if (l[0]) { im.src = l[0].url; const c = $(".hem-card-col", f); if (c) c.remove(); } else snap(r, im); }); } } /* the overview shows the room as it stands: the newest picture, else the room drawn with its things */
        firstForm(root);
        const nw = $("#hemNew", root); if (nw) nw.addEventListener("click", () => { const b = $("#hemNewBox", root); b.hidden = !b.hidden; if (!b.hidden) $("input", b).focus(); });
        root.addEventListener("click", (e) => {
          const o = e.target.closest("[data-hem-open]"); if (o) { e.preventDefault(); openRoom(o.dataset.hemOpen); return; }
          const al = e.target.closest("[data-mh-all]"); if (al) { const hid = $$(".hem-cards.small > .hem-card[hidden]", root); hid.forEach((c) => (c.hidden = false)); al.hidden = true; const b = hid[0] && $(".hem-card-name", hid[0]); if (b) b.focus({ preventScroll: true }); return; }
          const go = e.target.closest("[data-mh-go]"); if (go) { nextStep(go.dataset.mhGo, go); return; }
          const pt = e.target.closest("[data-mh-part]"); if (pt) { const t = document.getElementById(pt.dataset.mhPart); if (t) { RQ.hemShow(t); const b = $('[data-mh-tab][aria-selected="true"]', root); if (b) b.focus({ preventScroll: true }); scrollTo(0, 0); } return; }
          const n = e.target.closest("[data-hem-next]"); if (n) { nextStep(n.dataset.hemNext, n); return; }
          const dl = e.target.closest("[data-dellook]"); if (dl) { S.deleteLook(dl.dataset.dellook); RQ.router(); return; }
        });
        let armed = false;
        $("#clearAll", root).addEventListener("click", async (e) => {
          if (!armed) { armed = true; e.currentTarget.textContent = "Tryck igen för att ta bort allt"; $("#clearNote", root).textContent = "Det du har sparat, dina listor, rum och mått, din stil, ditt rumsfoto och dina rumsbilder, projekten i Skapa fritt, samtalet med stylisten, varukorgen och " + window.RQ_WHEN("testbeställningarna", "listan över dina beställningar") + " tas bort från den här webbläsaren, och du loggas ut. Det går inte att ångra." + (RQ.auth && RQ.auth.follows && RQ.auth.follows() ? " Det som finns i ditt konto är kvar. Vill du ta bort det också tar du bort kontot." : ""); return; }
          e.currentTarget.disabled = true; const who = (S.customer() || {}).email || null; await outFirst();
          S.clearAll(!!who);
          if (RQ.room && RQ.room.clear) RQ.room.clear();
          if (RQ.aiLib) RQ.aiLib.clear(who);
          if (RQ.skapa) RQ.skapa.clear(who);
          ["rumiq-chat-saved", "rumiq-ai-consent", "rumiq-ai-autosave", "rumiq-ai-proj", "rumiq-boards", "rumiq-room-active", "rumiq-sync-at"].forEach((k) => { try { localStorage.removeItem(k); } catch (er) {} });
          ["rumiq-chat", "rumiq-svep-result", "rumiq-svep-two", "rumiq-svep-carry", "rumiq-guide", "rumiq-gift", "rumiq-ord", "rumiq-list", "rumiq-after-login", "rumiq-login-why", "rumiq-login-todo"].forEach((k) => { try { sessionStorage.removeItem(k); } catch (er) {} });
          RQ.toast("Allt sparat är borttaget."); RQ.go("hem"); scrollTo(0, 0);
        });
        const want = RQ.ss.get("rumiq-hem-open"); if (want) { RQ.ss.set("rumiq-hem-open", ""); if (H.room(want)) setTimeout(() => openRoom(want), 60); }
        let ct = 0; const off = () => document.removeEventListener("rq-hem", again); const again = () => { if (!root.isConnected) return off(); clearTimeout(ct); ct = setTimeout(cards, 150); };
        document.addEventListener("rq-hem", again);
        return () => {};
      },
    };
  };

  // Skapa ditt första rum: name and type first, then a sample room or the own photo (the editor's sign-in gate)
  function firstForm(root) {
    $$(".hem-first-f", root).forEach((f) => {
      /* the picture beside the form follows the kind of room chosen */
      { const img = f.parentElement.querySelector(".hem-first-fig img"), sel = f.elements.type; if (img && sel) sel.addEventListener("change", () => { img.src = "assets/img/rum/" + sel.value + "-900.webp"; }); }
      let style = null;
      f.addEventListener("click", (e) => { const c = e.target.closest("[data-first-style]"); if (!c) return; style = style === c.dataset.firstStyle ? null : c.dataset.firstStyle; $$("[data-first-style]", f).forEach((b) => b.setAttribute("aria-pressed", b.dataset.firstStyle === style)); });
      f.addEventListener("submit", (e) => {
        e.preventDefault(); const go = (e.submitter && e.submitter.value) || "sample", type = f.type.value;
        const items = style ? H.propose({ type, style }).items : [], label = f.label.value.trim() || typeName(type), R = RQ.room;
        // your own photo, and none in this browser yet: the gate and the photo first; the room is made when the photo really comes (device2 A3)
        if (go === "own" && !(R && R.has && R.has() && !R.get().sample)) { H._make = { label, items }; H.openInRoom({ room: type, own: true, items, style }); return; }
        const r = H.create({ label, type, style, items });
        H.openInRoom({ room: r.type, own: go === "own", items: H.items(r), style, project: r.id });
      });
      f.type.addEventListener("change", () => { f.label.placeholder = "Till exempel " + typeName(f.type.value); });
    });
  }
  function nextStep(id, btn) {
    const r = H.room(id); if (!r) return; RQ.aiLib && RQ.aiLib.pics(id).then((pics) => {
      const nx = H.progress(r, pics.length).next;
      if (nx.act === "see") return H.openInRoom({ room: r.type, items: H.items(r), style: H.styleOf(r), budget: r.budget, project: r.id });
      if (nx.act === "buy") return RQ.addMany(H.money(r).toBuy.map((it) => it.h + "::" + (it.v || 0)), btn, H.name(r));
      openRoom(id, nx.act);
    });
  }

  /* ------------------------------------------------------------------ the room sheet: everything about one room */
  const sheet = document.createElement("div");
  sheet.className = "sheet ai-sheet hem-sheet"; sheet.id = "hemSheet"; sheet.setAttribute("aria-hidden", "true"); sheet.inert = true;
  sheet.innerHTML = `<div class="sheet-scrim" data-hem-close></div><div class="sheet-in" role="dialog" aria-modal="true" aria-labelledby="hemTitle" tabindex="-1"><div class="sheet-grab" aria-hidden="true"><span></span></div><button class="iconbtn sheet-x" type="button" data-hem-close aria-label="Stäng">${RQ.ICO5 ? RQ.ICO5.x : "×"}</button><div class="hem-body"></div></div>`;
  document.body.appendChild(sheet); if (RQ.layers && RQ.layers.watch) RQ.layers.watch(sheet);
  const sbody = $(".hem-body", sheet), sbox = $(".sheet-in", sheet);
  let sret = null, sid = null, undoRoom = null;
  const sopen = () => { sret = document.activeElement; RQ.closeAll && RQ.closeAll(); sheet.inert = false; sheet.classList.add("open"); sheet.setAttribute("aria-hidden", "false"); document.documentElement.classList.add("sheet-lock"); setTimeout(() => { const f = document.activeElement; if (!sbox.contains(f)) sbox.focus({ preventScroll: true }); }, 40); };
  const sclose = () => { const was = sid, back = sret && sret.matches && sret.matches("[data-hem-open], [data-hem-next]") ? (sret.matches("[data-hem-next]") ? `[data-hem-next="${was}"]` : `.hem-card-name[data-hem-open="${was}"]`) : null;
    sheet.classList.remove("open"); sheet.setAttribute("aria-hidden", "true"); sheet.inert = true; document.documentElement.classList.remove("sheet-lock"); sid = null; RQ.aiLib && RQ.aiLib.restore(); if (sret && document.contains(sret)) sret.focus({ preventScroll: true });
    if (RQ.currentRoute() !== "mitt-hem") return; const y = scrollY; RQ.router(); // the page is drawn again with what changed; the focus goes back to the same room
    requestAnimationFrame(() => { const t = (tab === "oversikt" && $("[data-mh-go]")) || (back && $(back)) || (was && $(`.hem-card-name[data-hem-open="${was}"]`)) || $("#mh-rum h2"); if (t && RQ.currentRoute() === "mitt-hem" && !sheet.classList.contains("open") && !board.classList.contains("open")) { if (t.tagName === "H2") t.setAttribute("tabindex", "-1"); RQ.hemShow(t); t.focus({ preventScroll: true }); scrollTo(0, y); } }); };
  sheet.addEventListener("click", (e) => { if (e.target.closest("[data-hem-close]")) sclose(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet.classList.contains("open") && !board.classList.contains("open")) { e.stopPropagation(); sclose(); } }, true);
  const listRows = (r) => { const b = H.boughtSet(r), m = H.money(r);
    return H.items(r).length ? `<ul class="hem-list">${H.items(r).map((it) => { const p = RQ.byHandle(it.h), col = p.variants ? p.variants[it.v || 0] : ""; const out = m.gone.includes(it); return `<li${b.has(it.h) ? ' class="done"' : out ? ' class="out"' : ""}><img src="${RQ.cut(p, it.v || 0)}" alt=""><div><b>${esc(p.name)}</b><span>${kr(H.price(it))}${col ? ` · <span>${esc(col)}</span>` : ""}</span>${out ? `<span class="hem-out">Slut just nu <button class="tlink" type="button" data-fb-byt="${p.handle}" aria-label="Byt ${esc(p.name)} mot något annat">Byt</button></span>` : ""}</div><label class="check"><input type="checkbox" data-bought="${p.handle}" ${b.has(it.h) ? "checked" : ""}> Köpt</label></li>`; }).join("")}</ul>
      <div class="hem-money"><span>Totalt <b>${kr(m.total)}</b></span>${m.spent ? `<span>Köpt <b>${kr(m.spent)}</b></span>` : ""}${r.budget ? `<span class="${m.left < 0 ? "over" : ""}">${m.left < 0 ? "Över budget" : "Kvar av budgeten"} <b>${kr(Math.abs(m.left))}</b></span>` : ""}</div>
      ${m.toBuy.length ? `<button class="btn" type="button" id="hemBuyRest">${m.toBuy.length < H.items(r).length ? "Köp det som är kvar" : "Köp allt"} · ${kr(m.toBuy.reduce((s, it) => s + H.price(it), 0))}</button>` : `<p class="small">${m.gone.length ? "Det som är kvar är slut just nu. Byt det, eller vänta tills det är tillbaka." : "Allt i listan är köpt."}</p>`}` : `<p class="small">Inga produkter i rummet än. Se förslaget nedan, eller ställ in saker i Mitt rum.</p>`; };
  // "Saknas i ditt rum": a kind of thing that belongs in this kind of room and that the room has nothing of (RQ.why.gaps)
  const gapsHtml = (r) => { const gs = RQ.why && H.items(r).length ? RQ.why.gaps(r).slice(0, 3) : []; if (!gs.length) return "";
    return `<section class="hem-sec hem-gaps"><h3 class="h3">Saknas i rummet</h3><ul class="hem-list">${gs.map((p) => `<li><img src="${RQ.cut(p, S.firstOf(p.handle))}" alt=""><div><b>${esc(p.name)}</b><span>${esc(RQ.why.of(p, { room: r }))} · ${S.priceText(p)}</span></div><button class="btn ghost sm" type="button" data-gap-add="${p.handle}" aria-label="Lägg till ${esc(p.name)} i rummet">Lägg till</button></li>`).join("")}</ul></section>`; };
  const fbHtml = (r) => { const fb = (r.feedback || []).filter((f) => f && f.answers), inRoom = new Set(H.items(r).map((it) => it.h)); if (!fb.length) return "";
    return `<div class="hem-fb"><h3 class="h3">Vad andra tycker</h3>${fb.map((f) => `<div class="hem-fb-p"><p><b>${esc(f.name || "Någon")}</b> svarade</p><ul>${Object.entries(f.answers).filter(([h]) => RQ.byHandle(h)).map(([h, v]) => { const p = RQ.byHandle(h), o = !v && f.alts && f.alts[h] && RQ.byHandle(f.alts[h]);
      return `<li><img src="${RQ.cut(p)}" alt=""><span><b>${esc(p.name)}</b><small>${v ? "Gillar" : o ? `Föreslår ${esc(o.name)}, ${kr(o.price)}` : "Vill ha något annat"}</small></span>${v || !inRoom.has(h) ? "" : o && !inRoom.has(o.handle) ? `<button class="btn ghost sm" type="button" data-fb-to="${h}|${o.handle}">Byt till den</button>` : `<button class="btn ghost sm" type="button" data-fb-byt="${h}">Byt</button>`}</li>`; }).join("")}</ul></div>`).join("")}</div>`; };
  const restHtml = (r, id) => { const bs = boards().filter((b) => b.room === id), has = H.items(r).length;
    // with a list already, the proposal is "something else" behind one line, so the same things are not shown twice
    const prop = H.slot({ type: r.type, style: H.styleOf(r), budget: r.budget, room: r.id, from: "room", noAsk: true, avoid: has ? H.items(r).map((it) => it.h) : [] });
    return `<section class="hem-sec" id="hemPropSec">${has ? `<details class="hem-more hem-other"><summary>Se ett annat förslag för rummet</summary>${prop}</details>` : prop}</section>
      <section class="hem-sec"><div class="sec-row"><h3 class="h3">Moodboards</h3><button class="btn ghost sm" type="button" data-board-new="${esc(id)}">Ny moodboard</button></div>${bs.length ? `<div class="hem-boards">${bs.map((b) => `<button type="button" class="hem-board" data-board-open="${esc(b.id)}"><span class="hem-board-ims">${b.items.slice(0, 4).map((it) => RQ.byHandle(it.h) ? `<img src="${RQ.cut(RQ.byHandle(it.h), it.v || 0)}" alt="">` : "").join("")}</span><b>${esc(b.name || "Moodboard")}</b></button>`).join("")}</div>` : `<p class="small">Samla saker fritt, utan rum, och prova dem sedan här.</p>`}</section>
      <section class="hem-sec"><h3 class="h3">Om rummet</h3><form class="hem-room-f" id="hemRoomF" novalidate>
        <label>Namn<input name="label" maxlength="40" value="${esc(r.label || "")}"></label>
        <label>Slags rum<select name="type">${typeOpts(r.type)}</select></label>
        <fieldset id="hemStyle"><legend>Stil</legend><div class="chips">${styleChips(r.style, "data-room-style")}</div></fieldset>
        <label>Budget, kr<input name="budget" inputmode="numeric" value="${r.budget || ""}" placeholder="Till exempel 5000"></label>
        <label>Material du gillar<input name="material" maxlength="60" value="${esc(r.material || "")}" placeholder="Ek, lin, keramik"></label>
        <div class="hem-cols-f"><span>Färger i rummet</span><div class="hem-cols" role="img" aria-label="Färgerna i rummet">${[...new Set(H.items(r).map((it) => S.dot(RQ.byHandle(it.h), it.v || 0) || RQ.byHandle(it.h).tone[0]))].slice(0, 6).map((c) => `<i style="background:${esc(c)}"></i>`).join("") || `<small>Kommer från produkterna du väljer.</small>`}</div></div>
        <label class="wide">Anteckningar<textarea name="notes" rows="3" maxlength="500">${esc(r.notes || "")}</textarea></label>
        <p class="small wide">${RQ.homeRooms && RQ.homeRooms.dims(r) ? `Mått: ${esc(RQ.homeRooms.dims(r))}.` : "Måtten lägger du in under Mått för dina rum på sidan."} Allt sparas medan du skriver.</p></form></section>
      <p class="hem-room-foot"><button class="tlink" type="button" id="hemDel">Ta bort rummet</button></p>`; };
  let restT = 0;
  function openRoom(id, focus) {
    const r = H.room(id); if (!r) return; sid = id; H.setActive(id);
    sbody.innerHTML = `<div class="hem-room">
      <div class="hem-room-h">${H.name(r).toLowerCase().startsWith(typeName(r.type).toLowerCase()) ? "" : `<span class="eyebrow">${esc(typeName(r.type))}</span>`}<h2 id="hemTitle" class="ai-h">${esc(H.name(r))}</h2>${r.group ? `<p class="hem-grp">${r.group.words ? `<span>${esc(r.group.words.charAt(0).toLocaleUpperCase("sv") + r.group.words.slice(1))}, er gemensamma stil.</span> ` : ""}${withWho(r.group)}. <a class="link" href="#svep-ihop-${esc(RQ.svepGroup && RQ.svepGroup.get(r.group.id) ? RQ.svepGroup.payload(RQ.svepGroup.get(r.group.id)) : r.group.link)}" data-hem-close>Ert svep</a></p>` : ""}<p class="hem-prog" id="hemProg">${progHtml(r, 0)}</p>
        <div class="ai-row"><button class="btn" type="button" id="hemSee">${RQ.roomIco}<span>Se det i ditt rum</span></button><button class="btn ghost" type="button" id="hemAsk">Vad tycker du?</button></div></div>
      <section class="hem-sec"><h3 class="h3">Bilder</h3><div class="ai-lib-list" id="hemPics" aria-busy="true"></div></section>
      <section class="hem-sec" id="hemListSec"><h3 class="h3">Inköpslista</h3><div id="hemList">${listRows(r)}</div></section>
      <div id="hemGaps">${gapsHtml(r)}</div>
      <div id="hemFb">${fbHtml(r)}</div><div id="hemRest"></div></div>`;
    sopen();
    // the rest (the proposal, moodboards, the form) right after the sheet has opened, so opening stays quick
    cancelAnimationFrame(restT); restT = requestAnimationFrame(() => setTimeout(() => { if (sid !== id) return; const x = H.room(id) || r; $("#hemRest", sbody).outerHTML = restHtml(x, id); wireForm(id);
      if (focus === "style") $("#hemStyle .chip", sbody).focus();
      if (focus === "budget") $("#hemRoomF", sbody).budget.focus();
      if (focus === "propose") { const d = $(".hem-other", sbody); if (d) d.open = true; $("#hemPropSec", sbody).scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" }); }
      RQ.aiLib && RQ.aiLib.mountInto($("#hemPics", sbody), id);
      RQ.aiLib && RQ.aiLib.pics(id).then((p) => { const g = $("#hemProg", sbody); if (g && sid === id) g.innerHTML = progHtml(H.room(id) || r, p.length); }); }, 0));
  }
  function wireForm(id) {
    const f = $("#hemRoomF", sbody); if (!f) return;
    const save = () => { const x = H.room(id); if (!x) return; const n = Math.round(+String(f.budget.value).replace(/\s/g, "")); H.patch(id, { label: H.uniqueName(f.label.value.trim().slice(0, 37) || typeName(f.type.value), id), type: f.type.value, budget: n > 0 ? n : null, material: f.material.value.trim(), notes: f.notes.value.trim() }); $("#hemTitle", sbody).textContent = H.name(H.room(id)); prog(); };
    /* the line under the room name follows what you fill in, without closing the sheet */
    const prog = () => { const g = $("#hemProg", sbody); if (!g || sid !== id) return; const paint = (n) => { const x = H.room(id); if (x && g.isConnected && sid === id) g.innerHTML = progHtml(x, n); }; if (RQ.aiLib) RQ.aiLib.pics(id).then((p) => paint(p.length)).catch(() => paint(0)); else paint(0); };
    f.addEventListener("input", () => { clearTimeout(f._t); f._t = setTimeout(save, 350); });
    f.addEventListener("change", save);
    f.addEventListener("click", (e) => { const c = e.target.closest("[data-room-style]"); if (!c) return; const x = H.room(id), v = x.style === c.dataset.roomStyle ? null : c.dataset.roomStyle; H.patch(id, { style: v }); $$("[data-room-style]", f).forEach((b) => b.setAttribute("aria-pressed", b.dataset.roomStyle === v)); prog(); });
    f.addEventListener("submit", (e) => e.preventDefault());
  }
  sbody.addEventListener("change", (e) => { const c = e.target.closest("[data-bought]"), id = sid; if (!c || !id) return; const x = H.room(id), b = { ...(x.bought || {}) }; if (c.checked) b[c.dataset.bought] = new Date().toISOString(); else delete b[c.dataset.bought]; H.patch(id, { bought: b }); $("#hemList", sbody).innerHTML = listRows(H.room(id)); const again = $(`[data-bought="${c.dataset.bought}"]`, sbody); if (again) again.focus({ preventScroll: true }); });
  sbody.addEventListener("click", (e) => {
    const id = sid; if (!id) return;
    const ga = e.target.closest("[data-gap-add]");
    if (ga) { const x = H.room(id), h = ga.dataset.gapAdd; if (!x || !RQ.byHandle(h)) return; H.patch(id, { items: [...H.items(x), { h, v: S.firstOf(h) }] }); const y = H.room(id); $("#hemList", sbody).innerHTML = listRows(y); $("#hemGaps", sbody).innerHTML = gapsHtml(y);
      RQ.toast(`${esc(RQ.byHandle(h).name)} finns nu i listan för ${esc(H.name(y))}.`); const t = $("#hemListSec h3", sbody); t.tabIndex = -1; t.focus({ preventScroll: true }); return; }
    if (e.target.closest("#hemBuyRest")) { const x = H.room(id); RQ.addMany(H.money(x).toBuy.map((it) => it.h + "::" + (it.v || 0)), e.target.closest("button"), H.name(x)); return; }
    if (e.target.closest("#hemSee")) { const x = H.room(id); if (!H.items(x).length) { const pr = H.propose({ type: x.type, style: x.style, budget: x.budget }); H.patch(id, { items: pr.items }); } const y = H.room(id); sclose(); H.openInRoom({ room: y.type, items: H.items(y), style: y.style, budget: y.budget, project: id }); return; }
    if (e.target.closest("#hemAsk")) { H.askLink(H.room(id), e.target.closest("button")); return; }
    if (e.target.closest("#hemDel")) { const gone = H.remove(id); undoRoom = gone; sclose(); RQ.toast(`${esc(H.name(gone))} är borttaget. <button type="button" class="tlink" data-hem-undo>Ångra</button>`, 7000); return; }
    // an answer: take what was suggested in its place (the same spot in the room), or open Byt at that thing in Mitt rum
    const to = e.target.closest("[data-fb-to]");
    if (to) { const [h, o] = to.dataset.fbTo.split("|"), x = H.room(id); if (!x || !RQ.byHandle(o)) return;
      H.patch(id, { items: H.items(x).map((it) => (it.h === h ? { h: o, v: S.firstOf(o) } : it)), scene: Array.isArray(x.scene) ? x.scene.map((it) => (it && it.h === h ? { ...it, h: o, v: S.firstOf(o) } : it)) : x.scene });
      const y = H.room(id); $("#hemList", sbody).innerHTML = listRows(y); $("#hemFb", sbody).innerHTML = fbHtml(y); RQ.toast(`${esc(RQ.byHandle(o).name)} står nu i ${esc(H.name(y))}. <button type="button" class="tlink" data-fb-see>Se det i rummet</button>`);
      const t = $("#hemFb h3", sbody); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } return; }
    const bt = e.target.closest("[data-fb-byt]");
    if (bt) { const y = H.room(id); sclose(); H.openInRoom({ room: y.type, items: H.items(y), style: y.style, budget: y.budget, project: id, swap: bt.dataset.fbByt }); }
  });
  document.addEventListener("click", (e) => { if (!e.target.closest("[data-fb-see]")) return; const y = H.room(H.activeId()); $("#toast").classList.remove("show"); if (!y) return; if (sheet.classList.contains("open")) sclose(); H.openInRoom({ room: y.type, items: H.items(y), style: y.style, budget: y.budget, project: y.id }); });
  RQ.hem.openRoom = openRoom;
  document.addEventListener("click", (e) => { if (e.target.closest("[data-hem-undo]") && undoRoom) { H.restore(undoRoom); undoRoom = null; $("#toast").classList.remove("show"); RQ.toast("Rummet är tillbaka."); if (RQ.currentRoute() === "mitt-hem") RQ.router(); } });

  /* ------------------------------------------------------------------ moodboard: a free board without a room photo */
  const board = document.createElement("div");
  board.className = "sheet ai-sheet hem-sheet mb-sheet"; board.id = "mbSheet"; board.setAttribute("aria-hidden", "true"); board.inert = true;
  board.innerHTML = `<div class="sheet-scrim" data-mb-close></div><div class="sheet-in" role="dialog" aria-modal="true" aria-labelledby="mbTitle" tabindex="-1"><div class="sheet-grab" aria-hidden="true"><span></span></div><button class="iconbtn sheet-x" type="button" data-mb-close aria-label="Stäng">${RQ.ICO5 ? RQ.ICO5.x : "×"}</button><div class="mb-body"></div></div>`;
  document.body.appendChild(board); if (RQ.layers && RQ.layers.watch) RQ.layers.watch(board);
  const mbody = $(".mb-body", board), mbox = $(".sheet-in", board);
  let justDragged = false, B = null, sel = null, mret = null, addOpen = false, addTab = "fav", addQ = "", addTop = 24, tryOpen = false;
  const mopen = () => { mret = document.activeElement; board.inert = false; board.classList.add("open"); board.setAttribute("aria-hidden", "false"); document.documentElement.classList.add("sheet-lock"); setTimeout(() => { if (!mbox.contains(document.activeElement)) mbox.focus({ preventScroll: true }); }, 40); };
  const mclose = () => { board.classList.remove("open"); board.setAttribute("aria-hidden", "true"); board.inert = true; if (!sheet.classList.contains("open")) document.documentElement.classList.remove("sheet-lock"); if (mret && document.contains(mret)) mret.focus({ preventScroll: true }); if (RQ.currentRoute() === "mitt-hem" && !sheet.classList.contains("open")) RQ.router(); };
  board.addEventListener("click", (e) => { if (e.target.closest("[data-mb-close]")) mclose(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && board.classList.contains("open")) { e.stopPropagation(); mclose(); } }, true);
  // neat start: a loose grid, larger things first
  const autoLayout = (items) => { const n = items.length, cols = n <= 1 ? 1 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), w = Math.min(28, (cols === 1 ? 34 : cols === 2 ? 20 : 16) * (rows > 2 ? 0.8 : 1)); // tall cut-outs stay inside their cell
    return items.map((it, i) => ({ ...it, x: Math.round((100 / cols) * ((i % cols) + 0.5)), y: Math.round((100 / rows) * (Math.floor(i / cols) + 0.5)), w, z: i })); };
  const tones = () => [...new Set(B.items.map((it) => { const p = RQ.byHandle(it.h); return p && (S.dot(p, it.v || 0) || p.tone[0]); }).filter(Boolean))].slice(0, 6);
  /* what is on the board, each in the size or colour it lies there in; the sum is what can be bought now */
  const mbIds = () => B.items.filter((it) => RQ.byHandle(it.h)).map((it) => `${it.h}::${it.v || 0}`);
  const sumHtml = () => { const ids = mbIds(), gone = ids.filter((id) => S.isGone(id)), sum = S.sumOf(ids); return !ids.length ? "" : `<div class="mb-sum"><p><b>${ids.length} ${ids.length === 1 ? "sak" : "saker"}${sum ? ` · ${S.kr(sum)}` : ""}</b>${gone.length ? ` <span class="small">${RQ.goneSaid(gone)}</span>` : ""}</p>${sum ? `<button class="btn ghost sm" type="button" id="mbBuy"></button>` : ""}</div>`; };
  const mbItems = () => B.items.filter((it) => RQ.byHandle(it.h)).map((it, i) => { const p = RQ.byHandle(it.h); return `<button type="button" class="mb-it${sel === i ? " on" : ""}" data-mb-i="${i}" style="left:${it.x}%;top:${it.y}%;width:${it.w}%;z-index:${it.z || 0}" aria-label="${esc(p.name)}" aria-pressed="${sel === i}"><img src="${RQ.cut(p, it.v || 0)}" alt="" draggable="false"></button>`; }).join("");
  const addList = () => { const q = S.norm ? S.norm(addQ) : addQ.toLowerCase(); let ps = addTab === "fav" ? S.wishlist() : addTab === "look" ? [...new Set((RQ.LOOKS || []).flatMap((l) => l.items))].map(RQ.byHandle).filter(Boolean) : RQ.PRODUCTS;
    if (q) ps = ps.filter((p) => (S.searchText ? S.norm(S.searchText(p)) : p.name.toLowerCase()).includes(q));
    const most = ps.length - addTop < 4 ? ps.length : addTop; return ps.length ? ps.slice(0, most).map((p) => `<button type="button" class="mb-add-it" data-mb-add="${p.handle}" aria-label="Lägg till ${esc(p.name)}"${B.items.some((it) => it.h === p.handle) ? ' aria-pressed="true"' : ""}><img src="${RQ.cut(p)}" alt=""><span>${esc(p.name)}</span></button>`).join("") + (ps.length > most ? `<button type="button" class="btn ghost sm mb-more" data-mb-more>Visa fler (${ps.length - most} till)</button>` : "") : `<p class="small">${addTab === "fav" && !q ? "Inget sparat än. Välj Alla för hela sortimentet." : "Inget hittades."}</p>`; };
  const mpaint = (focusSel) => {
    const room = B.room && H.room(B.room), sp = sel != null ? B.items[sel] : null;
    mbody.innerHTML = `<div class="mb-wrap"><div class="mb-head"><span class="eyebrow">Moodboard${room ? ` · ${esc(H.name(room))}` : ""}</span><label class="mb-name"><span class="sr">Namn</span><input id="mbName" maxlength="40" value="${esc(B.name || "")}" placeholder="Min moodboard"></label><h2 id="mbTitle" class="sr">Moodboard</h2></div>
      <div class="mb-board" id="mbBoard">${mbItems()}${B.items.length ? "" : `<div class="mb-empty"><p>Lägg till saker du gillar. Flytta dem, ändra storlek och lägg dem i lager.</p>${S.wishlist().length > 1 ? `<button class="btn sm" type="button" data-mb-do="saved">Börja med det jag sparat</button>` : ""}</div>`}</div>
      <div class="mb-strip" id="mbStrip"${tones().length || B.note ? "" : " hidden"}>${tones().length ? `<div class="mb-tones" role="img" aria-label="Färgerna på tavlan">${tones().map((c) => `<i style="background:${esc(c)}"></i>`).join("")}</div>` : ""}${B.note ? `<p class="mb-note">${esc(B.note)}</p>` : ""}</div>
      <div class="mb-tools" role="toolbar" aria-label="Verktyg">${sp ? `<b class="mb-selname">${esc(RQ.byHandle(sp.h).name)}</b>${((p) => (S.several(p) ? `<select class="line-v" id="mbVar" aria-label="${S.ask(p).label}, ${esc(p.name)}">${S.variantsOf(p).map((x, i) => `<option value="${i}"${i === (sp.v || 0) ? " selected" : ""}>${esc(x.title)}${x.soldOut ? ", slut" : ""}</option>`).join("")}</select>` : ""))(RQ.byHandle(sp.h))}<button class="btn ghost sm" type="button" data-mb-do="smaller" aria-label="Mindre">−</button><button class="btn ghost sm" type="button" data-mb-do="bigger" aria-label="Större">+</button><button class="btn ghost sm" type="button" data-mb-do="front">Fram</button><button class="btn ghost sm" type="button" data-mb-do="back">Bak</button><button class="btn ghost sm" type="button" data-mb-do="remove">Ta bort</button><button class="tlink" type="button" data-mb-do="deselect">Klar</button>`
        : `<button class="btn sm" type="button" data-mb-do="add" aria-expanded="${addOpen}">Lägg till</button>${B.items.length > 1 ? `<button class="btn ghost sm" type="button" data-mb-do="auto">Ordna snyggt</button>` : ""}`}</div>
      ${addOpen && !sp ? `<div class="mb-add"><div class="chips" role="group" aria-label="Varifrån?">${[["fav", "Favoriter"], ["look", "Från looks"], ["all", "Alla"]].map(([k, l]) => `<button type="button" class="chip" data-mb-tab="${k}" aria-pressed="${addTab === k}">${l}</button>`).join("")}</div><label class="mb-q"><span class="sr">Sök</span><input id="mbQ" type="search" value="${esc(addQ)}" placeholder="Sök i sortimentet"></label><div class="mb-add-list">${addList()}</div></div>` : ""}
      ${sumHtml()}<label class="mb-notef">Anteckning<textarea id="mbNote" rows="2" maxlength="200" placeholder="Varför gillar du det här?">${esc(B.note || "")}</textarea></label>
      ${tryOpen && B.items.length ? tryHtml() : ""}<div class="ai-row mb-acts"><button class="btn" type="button" data-mb-do="try" aria-expanded="${tryOpen}" ${B.items.length ? "" : "disabled"}>${RQ.roomIco}<span>Prova i ett rum</span></button><button class="btn ghost" type="button" data-mb-do="save" ${B.items.length ? "" : "disabled"}>Spara som look</button><button class="btn ghost" type="button" data-mb-do="share" ${B.items.length ? "" : "disabled"}>Dela</button></div>
      <p class="small" role="status" id="mbMsg">Sparas medan du arbetar. ${H.PROMISE}</p></div>`;
    wireBoard(); RQ.addAllBtn($("#mbBuy", mbody), () => mbIds().filter((id) => !S.isGone(id)), () => "Lägg allt i varukorgen");
    if (focusSel) { const f = $(focusSel, mbody); if (f) f.focus({ preventScroll: true }); }
  };
  /* "Prova i ett rum" asks which room: one of yours (the board's own first), or a sample room of a kind (the kind most of the
     things are made for is marked); the editor then places the things by its own rules */
  const kindOf = () => { const n = {}; B.items.forEach((it) => { const p = RQ.byHandle(it.h); if (p) n[p.rooms[0]] = (n[p.rooms[0]] || 0) + 1; }); return Object.entries(n).sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || "vardagsrum"; };
  const tryHtml = () => { const mine = H.rooms().sort((a, b) => (a.id === B.room ? -1 : b.id === B.room ? 1 : 0)), k = kindOf();
    return `<div class="mb-try" role="group" aria-labelledby="mbTryH"><p id="mbTryH"><b>Vilket rum vill du prova i?</b></p>
      ${mine.length ? `<div class="chips" role="group" aria-label="Dina rum">${mine.slice(0, 8).map((r) => `<button type="button" class="chip" data-mb-room="${esc(r.id)}">${esc(H.name(r))}</button>`).join("")}</div><p class="small">Eller ett exempelrum:</p>` : ""}
      <div class="chips" role="group" aria-label="Exempelrum">${["vardagsrum", "sovrum", "kok", "hall", "badrum", "hemmakontor"].map((t) => `<button type="button" class="chip${t === k ? " fit" : ""}" data-mb-sample="${t}">${esc(typeName(t))}${t === k ? `<span class="sr"> (passar sakerna bäst)</span>` : ""}</button>`).join("")}</div></div>`; };
  // into the room you chose; a sample room of a kind becomes a room of yours (named after the board), so it has its own tab.
  const tryIn = async (r, type) => { const its = B.items.map((x) => ({ h: x.h, v: x.v || 0 })); tryOpen = false; mclose(); if (sheet.classList.contains("open")) sclose();
    if (!r) { r = H.create({ label: (B.name || "").trim() || typeName(type), type, items: its }); B.room = r.id; persist(); }
    const out = await H.openInRoom({ room: r.type, items: [...H.items(r), ...its.filter((it) => !H.items(r).some((x) => x.h === it.h))], style: r.style, budget: r.budget, project: r.id, title: "Från din moodboard" });
    const R = RQ.room; if (!out || !R || !R.group) return;
    // a saved room keeps its scene; the board's things go in beside it by the editor's surface rules (what has no place is left out, like the editor does)
    const left = new Set(R._leftOut || []), add = its.filter((it) => !R.inScene(it.h) && !left.has(it.h)); if (!add.length) return;
    R.group(() => { add.forEach((it) => R.add(it.h, true, it.v)); const l = R.scene(), off = R.homeless ? l.filter((it) => add.some((a) => a.h === it.h) && R.homeless(it)).map((it) => it.h) : [];
      if (off.length) { R.saveScene(l.filter((it) => !off.includes(it.h))); R._leftOut = [...left, ...off]; } });
  }; // the room's tab says where you are; what the editor leaves out it names itself (room.js)
  const persist = () => { B.at = new Date().toISOString(); const l = boards().filter((b) => b.id !== B.id); saveBoards([B, ...l]); if (B.room) { const r = H.room(B.room); if (r && !(r.boards || []).includes(B.id)) H.patch(B.room, { boards: [...(r.boards || []), B.id] }); } };
  function wireBoard() {
    const bd = $("#mbBoard", mbody);
    $("#mbName", mbody).addEventListener("input", (e) => { B.name = e.target.value.slice(0, 40); persist(); });
    $("#mbNote", mbody).addEventListener("change", (e) => { B.note = e.target.value.trim().slice(0, 200); persist(); const bd2 = $("#mbStrip", mbody); let nt = $(".mb-note", bd2); if (!B.note) { if (nt) nt.remove(); bd2.hidden = !$(".mb-tones", bd2); return; } if (!nt) { nt = document.createElement("p"); nt.className = "mb-note"; bd2.appendChild(nt); } nt.textContent = B.note; bd2.hidden = false; }); // the note under the board (never on top of the things), without drawing the field again
    const mv0 = $("#mbVar", mbody); if (mv0) mv0.addEventListener("change", () => { B.items[sel].v = +mv0.value; persist(); mpaint("#mbVar"); });
    const q = $("#mbQ", mbody); if (q) q.addEventListener("input", () => { addQ = q.value; addTop = 24; $(".mb-add-list", mbody).innerHTML = addList(); });
    // drag: a pointer moves the thing (in % of the board), arrows move the chosen one
    $$(".mb-it", bd).forEach((el) => {
      el.addEventListener("pointerdown", (e) => { const i = +el.dataset.mbI, r = bd.getBoundingClientRect(), it = B.items[i], sx = e.clientX, sy = e.clientY, x0 = it.x, y0 = it.y; let moved = false;
        el.setPointerCapture(e.pointerId);
        const mv = (ev) => { const dx = (ev.clientX - sx) / r.width * 100, dy = (ev.clientY - sy) / r.height * 100; if (Math.abs(dx) + Math.abs(dy) > 1) moved = true; it.x = Math.max(4, Math.min(96, x0 + dx)); it.y = Math.max(4, Math.min(96, y0 + dy)); el.style.left = it.x + "%"; el.style.top = it.y + "%"; };
        const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); if (moved) { justDragged = true; setTimeout(() => (justDragged = false), 50); persist(); sel = i; mpaint(`[data-mb-i="${i}"]`); } };
        el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); });
      el.addEventListener("click", () => { if (justDragged) return; const i = +el.dataset.mbI; sel = sel === i ? null : i; mpaint(`[data-mb-i="${i}"]`); });
      el.addEventListener("keydown", (e) => { const i = +el.dataset.mbI, it = B.items[i], k = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]; if (!k) return; e.preventDefault(); const m = e.shiftKey ? 3 : 1; it.x = Math.max(4, Math.min(96, it.x + k[0] * m)); it.y = Math.max(4, Math.min(96, it.y + k[1] * m)); persist(); sel = i; mpaint(`[data-mb-i="${i}"]`); });
    });
  }
  mbody.addEventListener("click", (e) => {
    const t = e.target.closest("[data-mb-tab]"); if (t) { addTab = t.dataset.mbTab; addTop = 24; mpaint(`[data-mb-tab="${addTab}"]`); return; }
    if (e.target.closest("[data-mb-more]")) { const at = addTop, l = $(".mb-add-list", mbody); addTop += 24; l.innerHTML = addList(); const f = $$("[data-mb-add]", l)[at]; if (f && !e.detail) f.focus({ preventScroll: true }); return; }
    const a = e.target.closest("[data-mb-add]"); if (a) { const h = a.dataset.mbAdd, i = B.items.findIndex((it) => it.h === h);
      if (i > -1) B.items.splice(i, 1); else B.items.push({ h, v: S.firstOf(h), x: 50, y: 50, w: 28, z: B.items.length });
      if (i < 0 && B.items.length <= 6) B.items = autoLayout(B.items); persist(); mpaint(`[data-mb-add="${h}"]`); return; }
    const mr = e.target.closest("[data-mb-room]"); if (mr) { const r = H.room(mr.dataset.mbRoom); if (r) tryIn(r); return; }
    const ms = e.target.closest("[data-mb-sample]"); if (ms) { tryIn(null, ms.dataset.mbSample); return; }
    const by = e.target.closest("#mbBuy"); if (by) { if (!by.hasAttribute("data-open-cart")) RQ.addMany(mbIds().filter((id) => !S.isGone(id)), by, B.name || "Moodboard"); else mclose(); return; }
    const d = e.target.closest("[data-mb-do]"); if (!d) return; const act = d.dataset.mbDo, it = sel != null ? B.items[sel] : null;
    if (act === "add") { addOpen = !addOpen; mpaint('[data-mb-do="add"]'); return; }
    if (act === "saved") { B.items = autoLayout(favSorted(S.wishlist(), "").slice(0, 6).map((p) => ({ h: p.handle, v: S.firstOf(p.handle) }))); addOpen = false; persist(); mpaint('[data-mb-do="auto"]'); return; }
    if (act === "auto") { B.items = autoLayout(B.items); persist(); mpaint('[data-mb-do="auto"]'); return; }
    if (act === "deselect") { const i = sel; sel = null; mpaint(`[data-mb-i="${i}"]`); return; }
    if (it && act === "smaller") { it.w = Math.max(10, it.w - 4); persist(); mpaint('[data-mb-do="smaller"]'); return; }
    if (it && act === "bigger") { it.w = Math.min(70, it.w + 4); persist(); mpaint('[data-mb-do="bigger"]'); return; }
    if (it && act === "front") { it.z = Math.max(...B.items.map((x) => x.z || 0)) + 1; persist(); mpaint('[data-mb-do="front"]'); return; }
    if (it && act === "back") { it.z = Math.min(...B.items.map((x) => x.z || 0)) - 1; persist(); mpaint('[data-mb-do="back"]'); return; }
    if (it && act === "remove") { B.items.splice(sel, 1); sel = null; persist(); mpaint('[data-mb-do="add"]'); return; }
    if (act === "save") { const nm = B.name || "Min moodboard", hs = mbIds().map((id) => (S.several(RQ.byHandle(id.split("::")[0])) ? id : id.split("::")[0])); if (!S.looks().some((l) => l.name === nm && l.handles.join() === hs.join())) S.saveLook(hs, nm); persist(); $("#mbMsg", mbody).innerHTML = `Sparad som look i din profil. <a href="#mitt-hem" data-mb-close>Visa</a>`; return; }
    if (act === "share") { shareBoard(d); return; }
    if (act === "try") { tryOpen = !tryOpen; mpaint(tryOpen ? ".mb-try .chip" : '[data-mb-do="try"]'); if (tryOpen) { const t = $(".mb-try", mbody); if (t) t.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" }); } }
  });
  // one picture of the board (with its colours and note) and a link to the same things
  async function shareBoard(btn) {
    btn.disabled = true;
    try {
      const W = 1200, Hh = 900, cv = document.createElement("canvas"); cv.width = W; cv.height = Hh; const cx = cv.getContext("2d");
      cx.fillStyle = "#F4F2EE"; cx.fillRect(0, 0, W, Hh);
      const ims = await Promise.all(B.items.map((it) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = RQ.cut(RQ.byHandle(it.h), it.v || 0); })));
      B.items.map((it, i) => [it, ims[i]]).sort((a, b) => (a[0].z || 0) - (b[0].z || 0)).forEach(([it, im]) => { if (!im) return; const w = W * it.w / 100, h = w * im.naturalHeight / im.naturalWidth; RQ.draw(cx, im, W * it.x / 100 - w / 2, (Hh - 120) * it.y / 100 - h / 2, w, h); });
      tones().forEach((c, i) => { cx.fillStyle = c; cx.beginPath(); cx.arc(60 + i * 64, Hh - 60, 24, 0, 7); cx.fill(); });
      cx.fillStyle = "#22252A"; cx.font = '600 30px "Familjen Grotesk", system-ui'; cx.fillText((B.name || "Min moodboard").slice(0, 40), 60 + tones().length * 64 + 20, Hh - 70);
      cx.font = '400 22px "Familjen Grotesk", system-ui'; cx.fillText("RumIQ · " + H.PROMISE, 60 + tones().length * 64 + 20, Hh - 38);
      const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.9)), url = new URL("delad/", document.baseURI).href + "#delad-" + RQ.sharedList.enc(B.items.map((x) => x.h), "");
      const file = new File([blob], "rumiq-moodboard.jpg", { type: "image/jpeg" });
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: B.name || "Moodboard", text: `${B.name || "Min moodboard"} på RumIQ: ${url}` }); } catch (e) { if (e && e.name !== "AbortError") throw e; } }
      else { const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = "rumiq-moodboard.jpg"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
        try { await navigator.clipboard.writeText(url); } catch (e) {} $("#mbMsg", mbody).textContent = "Bilden är nedladdad och länken till sakerna är kopierad."; }
    } catch (e) { RQ.toast("Moodboarden gick inte att dela just nu."); }
    finally { if (btn.isConnected) btn.disabled = false; }
  }
  RQ.hem._openBoard = (id, preset = {}) => {
    const old = id && boards().find((b) => b.id === id);
    B = old ? JSON.parse(JSON.stringify(old)) : { id: "mb" + Date.now().toString(36), name: preset.name || "", room: preset.room || null, items: autoLayout((preset.items || []).slice(0, 12).map((x) => { const [h, v] = String(x).split("::"); return { h, v: v != null ? +v || 0 : S.firstOf(h) }; }).filter((x) => RQ.byHandle(x.h))), note: "", at: new Date().toISOString() };
    if (!old && B.items.length) persist();
    sel = null; tryOpen = false; addOpen = !B.items.length; addTab = S.wishlist().length ? "fav" : "all"; addQ = ""; addTop = 24; mpaint(); mopen();
  };
  // leaving for Mitt rum: the sheets step aside without drawing the page again
  document.addEventListener("rq-hem-go", () => { if (board.classList.contains("open")) { board.classList.remove("open"); board.inert = true; board.setAttribute("aria-hidden", "true"); } if (sheet.classList.contains("open")) { sheet.classList.remove("open"); sheet.inert = true; sheet.setAttribute("aria-hidden", "true"); sid = null; RQ.aiLib && RQ.aiLib.restore(); } document.documentElement.classList.remove("sheet-lock"); });
})();
