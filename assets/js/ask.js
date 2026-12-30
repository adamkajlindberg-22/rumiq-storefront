/* Fråga RumIQ (grundaren 18 dec, "som i Skål & Co och Tufsa"): en knapp på varje sida som öppnar chatten i en panel.
   Samma motor och samma samtal som stylisten (RQ.chatMount i studio.js, kunskapsbanken i kunskap.js), hämtas första gången
   panelen öppnas. Öppen för alla, utan konto; inloggad sparas samtalet i kontot, som gäst bara i fliken.
   Knappen viker undan där sidan har ett eget verktyg i botten (kassan, Mitt rum, Svep, stylistens egen sida). */
(function () {
  const RQ = window.RQ, $ = RQ.$, esc = RQ.esc;
  const HIDE = /^(kassa$|mitt-rum|skapa$|mala-vaggen$|tavelvaggen$|matthjalpen|svep|studio-stylist$|logga-in$|skapa-konto$|order-)/;
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18.5V7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v6a2.5 2.5 0 0 1-2.5 2.5H9z"/><path d="M9 9.5h6M9 12.5h3.5"/></svg>';
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "ask-btn"; btn.id = "askBtn"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "ask");
  btn.innerHTML = `${ICON}<span>Fråga RumIQ</span>`;
  const panel = document.createElement("div");
  panel.className = "ask"; panel.id = "ask"; panel.setAttribute("aria-hidden", "true"); panel.inert = true;
  panel.innerHTML = `<div class="ask-scrim" data-ask-close></div><section class="ask-in" role="dialog" aria-modal="true" aria-labelledby="askTitle" tabindex="-1">
    <header class="ask-head"><div><h2 id="askTitle">Fråga RumIQ</h2><p class="small">Inredning, material, ljus och mått, och allt om RumIQ.</p></div><button class="iconbtn ask-x" type="button" data-ask-close aria-label="Stäng">${RQ.I.close}</button></header>
    <div class="ask-body"></div></section>`;
  document.body.appendChild(btn); document.body.appendChild(panel);
  const body = $(".ask-body", panel), inn = $(".ask-in", panel);
  let open = false, back = null, un = null, here = "";

  /* the questions to start with: what this very product can answer, then the most asked */
  const ownQ = () => {
    const m = /^produkt-(.+)$/.exec(here), p = m && RQ.byHandle(m[1]), en = window.RQ_LANG === "en", S = RQ.shop, z = p && S.sizeOf(p, 0), sizes = p && S.several(p) && S.kind(p) === "storlek", own = [];
    if (p && sizes) own.push(en ? "What sizes does it come in?" : "Vilka storlekar finns den i?"); else if (p && S.several(p) && S.kind(p) === "farg") own.push(en ? "Which colours does it come in?" : "Vilka färger finns den i?"); else if (z && z.w) own.push(en ? "How big is it?" : "Hur stor är den?");
    if (p && ((p.care || []).length || (p.careSay || []).length)) own.push(en ? "How do I care for it?" : "Hur sköter jag den?"); if (p && p.material && own.length < 2) own.push(en ? "What is it made of?" : "Vad är den gjord av?");
    return own; };
  const starters = () => { const en = window.RQ_LANG === "en", own = ownQ();
    if (en) return [...own, "What light suits a bedroom?", "How big a rug do I need?", "What does Studio Plus cost?", "How does My room work?"].slice(0, 4); /* questions written in English are answered in English */
    return [...own, "Vilket ljus passar i sovrummet?", "Hur stor matta behöver jag?", "Vad kostar Studio Plus?", "Hur fungerar Mitt rum?"].slice(0, 4);
  };
  /* on a product page, "den", "it" or "mattan" means that product: the question is asked about it by its whole name */
  const about = (t) => { const m = /^produkt-(.+)$/.exec(here), p = m && RQ.byHandle(m[1]); if (!p) return t;
    const n = " " + String(t).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ") + " ", ws = n.trim().split(" ");
    if (n.includes(" " + p.name.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim() + " ")) return t;
    const by = (w) => RQ.namesIt && RQ.namesIt(p, w), the = ws.some((w, i) => w.length >= 4 && ((/(en|an|et|n)$/.test(w) && by(w)) || (/^(the|this|that)$/.test(ws[i - 1] || "") && by(w)))); /* "mattan", "the rug" */
    const pron = / (den|denna|detta|dess|den här|det här|produkten|varan|it|this|its|the product) /.test(n) || / (är|har|finns|kostar|tål|väger|passar|sköter jag|tvättar jag|rengör jag) det /.test(n);
    return the || pron ? t.replace(/[?.!]*\s*$/, "") + " – " + p.name + "?" : t; };
  const draw = () => {
    if (un) { try { un(); } catch (e) {} un = null; }
    const list = starters();
    body.innerHTML = `<div class="chat ask-chat"><div class="log" id="askLog" aria-live="polite"><div class="msg ai">Hej! Fråga om inredning, material, ljus och mått, eller om något på RumIQ. När det passar visar jag produkter. ${RQ.chatOn() ? "Svaren skrivs av en AI. Den kan ta fel, så kontrollera mått och skötsel på produktsidan." : "Jag svarar med RumIQs egen kunskapsbank, inte med en AI-tjänst än."}</div>
        <div class="starters" role="group" aria-label="Frågor att börja med">${list.map((q) => `<button class="chip" type="button" data-try="${esc(q)}">${esc(q)}</button>`).join("")}</div></div>
      <form class="ask-form"><label class="sr" for="askIn">Din fråga</label><input id="askIn" type="text" placeholder="Skriv din fråga" autocomplete="off" enterkeyhint="send" maxlength="400"><button class="btn" type="submit">Fråga</button></form></div>
      <p class="small ask-note"><span data-ask-note></span> <button class="tlink" type="button" data-ask-clear>Rensa samtalet</button></p>`;
    un = RQ.chatMount({ log: $(".log", body), inp: $("#askIn", body), form: $(".ask-form", body), starters: $(".starters", body), list, note: $("[data-ask-note]", body), clear: $("[data-ask-clear]", body), chat: $(".chat", body), fit: false, about: about, here: ownQ(), hereName: ((/^produkt-(.+)$/.exec(here) && RQ.byHandle(here.slice(8))) || {}).name, reset: () => { draw(); $("#askIn", body).focus(); } });
  };
  const send = (q) => { const i = $("#askIn", body), f = $(".ask-form", body); if (!q || !i || !f) return; i.value = q; if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true })); };
  const show = (q) => {
    if (typeof q !== "string") q = "";
    if (open) { send(q); return; } open = true; back = document.activeElement;
    RQ.closeAll && RQ.closeAll();
    panel.inert = false; panel.setAttribute("aria-hidden", "false"); panel.classList.add("open"); btn.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("ask-lock");
    body.innerHTML = body.innerHTML || '<p class="small ask-wait">Ett ögonblick …</p>';
    RQ.loadTools().then(() => { if (!open) return; draw(); const i = $("#askIn", body); if (i) i.focus({ preventScroll: true }); send(q); }, () => { body.innerHTML = '<p class="small">Chatten kunde inte laddas. Försök igen om en stund.</p>'; });
    setTimeout(() => { if (!$("#askIn", body)) inn.focus({ preventScroll: true }); }, 30);
  };
  const hide = () => {
    if (!open) return; open = false;
    panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); panel.inert = true; btn.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("ask-lock");
    if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
  };
  RQ.ask = { open: show, close: hide, isOpen: () => open };
  if (RQ.layers && RQ.layers.watch) RQ.layers.watch(panel); /* Back on the phone closes the chat and the page stays */
  /* on a computer: the words at the top of a page, the icon once you scroll, so it never lies on a price or a picture for long */
  let low = false; addEventListener("scroll", () => { const on = window.scrollY > 240; if (on !== low) { low = on; btn.classList.toggle("mini", on); } }, { passive: true });
  btn.addEventListener("click", () => (open ? hide() : show()));
  panel.addEventListener("click", (e) => {
    if (e.target.closest("[data-ask-close]")) { hide(); return; }
    const a = e.target.closest("a[href]"); if (a && !a.hasAttribute("download")) hide(); /* a link to a page or a product: the page is what you wanted to see */
  });
  document.addEventListener("click", (e) => { const t = e.target.closest && e.target.closest("[data-ask-open]"); if (t) { e.preventDefault(); show(); } });
  document.addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); hide(); return; }
    if (e.key !== "Tab") return; /* the focus stays in the panel while it is open */
    const f = [...panel.querySelectorAll("a[href],button:not([disabled]),input,[tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent !== null);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  /* each page: the button is there, or not; the panel closes when you move on; a new page gives new questions to start with */
  /* a phone: the button never lies on "Lägg i varukorgen". It steps aside while the buy button is on the screen */
  let buyIO = null;
  const watchBuy = () => { if (buyIO) { buyIO.disconnect(); buyIO = null; } btn.classList.remove("aside");
    const add = /^(produkt|look)-/.test(here) && $("#view #add, #view #lpBuy"); if (!add || !("IntersectionObserver" in window)) return;
    buyIO = new IntersectionObserver(([e]) => btn.classList.toggle("aside", e.isIntersecting), { rootMargin: "-75% 0px 0px 0px" }); /* only while the buy button is in the lowest part of the screen, where the chat button is */ buyIO.observe(add); };
  RQ.askMark = (raw) => { const same = here === (raw || ""); here = raw || ""; btn.hidden = HIDE.test(here); setTimeout(watchBuy, 0); document.body.classList.toggle("ask-on", !btn.hidden); if (open && same) return; /* the same page drawn again (the sign-in answered) does not close the chat */ if (open) hide(); if (body.firstChild) { if (un) { try { un(); } catch (e) {} un = null; } body.innerHTML = ""; } };
  try { RQ.askMark(RQ.currentRoute() || ""); } catch (e) { /* the router marks it on the first page */ }
})();
