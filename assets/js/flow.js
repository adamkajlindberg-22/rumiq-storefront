/* RumIQ v5 "Ett levande hem": the flowing layer.
   Product sheet (opens over where you are), shoppable rooms with hotspots, the home walk
   through the rooms, Svep + taste profile, Looks, Leveranskoll, "Säg till när den finns",
   Rösta, Upptäck, colour and mood search, fly-to-cart. Loaded after room.js, before home.js. */
(function () {
  const RQ = window.RQ, S = RQ.shop, V = RQ.views, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc, kr = S.kr;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wide = () => matchMedia("(min-width: 900px)").matches;
  const ls = S.store; // the shop's one typed reader (commerce.js)
  const ICO = {
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/></svg>',
  };
  RQ.ICO5 = ICO;
  const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const toneDist = (p, rgb) => Math.min(...p.tone.map((t) => dist(hex2rgb(t), rgb)));
  const formEndpoint = () => RQ.FORM_ENDPOINT || (window.RQ_CONFIG && window.RQ_CONFIG.formEndpoint) || "";
  // resolves "sent", "preview" (no endpoint configured: nothing leaves the browser) or "error"
  // sign-ups go to a form service if one is set, otherwise to RumIQ's own Supabase table (insert-only for visitors)
  const toSupabase = (body) => {
    const c = (window.RQ_CONFIG || {}), a = c.auth || {}, t = (c.waitlist || {}).table;
    if (!a.supabaseUrl || !a.supabaseAnonKey || !t) return Promise.resolve("preview");
    const row = { email: String(body.email || "").toLowerCase().slice(0, 254), list: String(body.lista || "väntelista").slice(0, 120), note: body.roster ? String(body.roster).slice(0, 500) : null, lang: window.RQ_LANG === "en" ? "en" : "sv", consent: true };
    return fetch(`${a.supabaseUrl}/rest/v1/${t}`, { method: "POST", headers: { apikey: a.supabaseAnonKey, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) })
      .then((r) => (r.ok || r.status === 409 ? "sent" : "error"), () => "error");
  };
  // one request at a time per form: the button rests while it runs, so two taps are one sign-up
  RQ.once = (f, run) => { const b = f.querySelector("button[type=submit]"); if (!b || b.disabled) return Promise.resolve(); b.disabled = true; f.setAttribute("aria-busy", "true"); const end = () => { b.disabled = false; f.removeAttribute("aria-busy"); }; return Promise.resolve().then(run).then(end, end); };
  /* newsletter to Shopify (founder 19 dec): with RQ_CONFIG.newsletter.live the server keeps the address and marks the customer
     in Shopify as subscribed, tagged with the list and the Svep style. The signed-in customer's own token goes along, so they can
     also say no again from Min profil. */
  const newsCfg = () => ((window.RQ_CONFIG || {}).newsletter || {});
  const svepStyle = () => { try { return (RQ.taste && RQ.taste.has() && RQ.taste.top()[0]) || ""; } catch (e) { return ""; } };
  const serverToken = async () => { try { const c = RQ.auth && RQ.auth.server ? await RQ.auth.server() : null; return c ? ((await c.auth.getSession()).data.session || {}).access_token || null : null; } catch (e) { return null; } };
  const toServer = async (body, action) => {
    const a = (window.RQ_CONFIG || {}).auth || {}, tok = action === "unsubscribe" ? await serverToken() : null;
    if (action === "unsubscribe" && !tok) return "error";
    return fetch(`${a.supabaseUrl}/functions/v1/${newsCfg().fn || "newsletter"}`, { method: "POST", headers: { apikey: a.supabaseAnonKey, Authorization: "Bearer " + (tok || a.supabaseAnonKey), "Content-Type": "application/json" },
      body: JSON.stringify({ email: String(body.email || "").toLowerCase().slice(0, 254), list: body.lista || "Nyhetsbrev", lang: window.RQ_LANG === "en" ? "en" : "sv", style: svepStyle(), action: action || "subscribe" }) })
      .then((r) => (r.ok ? "sent" : "error"), () => "error");
  };
  RQ.newsLive = () => !!(newsCfg().live && ((window.RQ_CONFIG || {}).auth || {}).supabaseUrl);
  /* Min profil > Inställningar: yes or no to news by e-mail for the signed-in customer. Without the server the choice is kept on the
     account (profiles.marketing) and nothing else happens. */
  RQ.newsConsent = (on, email) => (RQ.newsLive() ? toServer({ email, lista: "Konto" }, on ? "subscribe" : "unsubscribe") : Promise.resolve("preview"));
  const post = (body) => { if (RQ.newsLive() && /^(Nyhetsbrev|Väntelista|Konto)$/.test(body.lista || "")) return toServer(body, "subscribe"); const u = formEndpoint(); if (!u) return toSupabase(body); return fetch(u, { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => (r.ok ? "sent" : "error"), () => "error"); };
  RQ.subscribe = (body) => post(body).then((res) => { if (res === "sent" && RQ.track) RQ.track("sign_up", { list: body.lista || "" }); return res; });
  /* a message to RumIQ (Kontakt, Ångra avtalet, ideas, votes). With RQ_CONFIG.inbox.live the server keeps it and answers with a
     receipt; before that, or when the server does not answer, the page writes the e-mail and the customer sends it.
     resolves to { state: "sent", mailed } | { state: "mail" } | { state: "error" } */
  const inbox = () => (window.RQ_CONFIG || {}).inbox || {};
  RQ.inboxLive = () => !!(inbox().live && ((window.RQ_CONFIG || {}).auth || {}).supabaseUrl);
  RQ.send = async (kind, data) => {
    if (!RQ.inboxLive()) return { state: "mail" };
    const a = window.RQ_CONFIG.auth, ctl = window.AbortController ? new AbortController() : null, t = setTimeout(() => ctl && ctl.abort(), 12000);
    try { const r = await fetch(`${a.supabaseUrl}/functions/v1/${inbox().fn || "inkorg"}`, { method: "POST", signal: ctl ? ctl.signal : undefined, headers: { apikey: a.supabaseAnonKey, Authorization: "Bearer " + a.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ kind, lang: window.RQ_LANG === "en" ? "en" : "sv", ...data }) });
      const j = await r.json().catch(() => ({})); return r.ok && j.ok ? { state: "sent", mailed: !!j.mailed } : { state: "error" };
    } catch (e) { return { state: "error" }; } finally { clearTimeout(t); }
  };
  RQ.mailDraft = (subject, body) => { const to = (RQ.COMPANY || {}).email || "support@rumiq.se";
    return `<div class="maildraft"><p>Vi har skrivit mejlet åt dig. Öppna det och tryck på skicka.</p><div class="ctrl-row"><a class="btn sm" href="mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Öppna mejlet</a><button class="btn ghost sm" type="button" data-copy-text>Kopiera texten</button></div><p class="small"><span>Till:</span> <a href="mailto:${to}">${to}</a></p><pre class="md-text" translate="no">${esc(body)}</pre></div>`; };
  document.addEventListener("click", async (e) => { const b = e.target.closest && e.target.closest("[data-copy-text]"); if (!b) return; const t = $(".md-text", b.closest(".maildraft"));
    try { await navigator.clipboard.writeText(t.textContent); b.textContent = "Kopierat"; setTimeout(() => (b.textContent = "Kopiera texten"), 1800); } catch (er) { const s = getSelection(), r = document.createRange(); r.selectNodeContents(t); s.removeAllRanges(); s.addRange(r); RQ.toast("Texten är markerad. Kopiera den härifrån."); } });
  const PREVIEW_NOTE = "Förhandsversion: adressen sparas inte än. När butiken öppnar fungerar det här på riktigt.";
  const afterPost = (f, res, okText) => {
    const ok = $(".nt-ok", f), err = $(".nt-err", f);
    if (res === "error") { err.textContent = "Det gick inte att skicka just nu. Försök igen om en stund."; return false; }
    ok.textContent = res === "preview" ? PREVIEW_NOTE : okText; f.classList.add("sent"); return true;
  };
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  /* ------------------------------------------------------------------ fly to cart */
  const cartTarget = () => [...$$(".tools [data-open-cart]")].find((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && getComputedStyle(b).visibility !== "hidden" && r.bottom > 0 && r.top < innerHeight; });
  // a saved product flies to the heart (Mitt rum in the header)
  const wishTarget = () => [...$$(".tools .wishlink")].find((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && getComputedStyle(b).visibility !== "hidden" && r.bottom > 0 && r.top < innerHeight; });
  RQ.flyWish = (btn) => { const src = flySource(btn); if (src) RQ.fly(src, null, wishTarget()); };
  RQ.fly = (from, src, to) => {
    if (reduced() || !from || !from.getBoundingClientRect) return;
    const t = to || cartTarget(); if (!t) return;
    const a = from.getBoundingClientRect(), b = t.getBoundingClientRect(); if (!a.width) return;
    const size = Math.min(140, Math.max(48, a.width));
    const im = document.createElement("img");
    im.src = src || from.currentSrc || from.src; im.alt = ""; im.className = "flyer";
    Object.assign(im.style, { left: a.left + a.width / 2 - size / 2 + "px", top: a.top + a.height / 2 - size / 2 + "px", width: size + "px", height: size + "px" });
    document.body.appendChild(im);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const anim = im.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.35 - 60}px) scale(.62)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.16)`, opacity: 0.25 },
    ], { duration: 720, easing: "cubic-bezier(.45,.05,.25,1)" });
    anim.onfinish = () => { im.remove(); t.animate([{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" }); };
  };
  const flySource = (btn) => {
    if (!btn || !btn.closest) return null;
    const host = btn.closest(".card, .sheet-in, .lc, .sv-card, .lp-item");
    if (host) return $("img", host);
    if (btn.closest(".pinfo, .buybar")) return $(".pg-item img") || $(".buybar img");
    return null;
  };
  const baseConfirm = RQ.confirmAdd;
  RQ.confirmAdd = (btn, name) => { baseConfirm(btn, name); RQ.fly(flySource(btn)); };
  /* several things into the cart at once (a list, a round of Svep, a look, the AI picture, Passar ihop). What already lies in the cart
     stays as it is (never a second one unasked), a colour given as "handle::i" comes along, a product with several colours and none
     given asks first (as Mitt rum and a card's + do), and the toast says what really happened */
  const addMany = (entries, btn, label, said) => {
    if (btn && btn.classList && btn.classList.contains("done")) return 0; // the same button again within a moment: a double tap, not a second order
    if (btn && btn.hasAttribute && btn.hasAttribute("data-open-cart")) return 0; // everything lies there already: the button opens the cart (addAllBtn)
    const have = new Set(S.cartLines().map((l) => l.product.handle)), seen = new Set(); let skip = 0;
    const todo = entries.map(String).filter((e) => { const h = e.split("::")[0]; if (seen.has(e) || (!e.includes("::") && seen.has(h)) || !RQ.byHandle(h)) return false; seen.add(e); seen.add(h); if (have.has(h)) { skip++; return false; } return true; });
    if (!todo.length) { RQ.toast('<span>Allt ligger redan i varukorgen.</span> <a href="#" data-open-cart>Visa</a>'); return 0; }
    const ask = todo.filter((e) => !e.includes("::") && (RQ.byHandle(e).variants || []).length > 1);
    if (ask.length && RQ.room && RQ.room.openVariants) { RQ.room.openVariants(ask, (pick) => putMany(todo.map((e) => (e.includes("::") ? e : e + "::" + (pick[e] || 0))), btn, label, said, skip), S.ask(ask.map(RQ.byHandle))[ask.length === 1 ? "one" : "many"]); return 0; }
    return putMany(todo.map((e) => (e.includes("::") ? e : S.vid(e))), btn, label, said, skip);
  };
  /* "Slut just nu: Ullmatta Fjord 250 × 350." */
  RQ.goneSaid = (ids) => (ids.length ? `<span>Slut just nu:</span> ${ids.map((id) => { const r = S.variantById(id); return r && r.product ? `<span>${esc(r.product.name)}</span>${S.several(r.product) ? ` <span>${esc(r.variant.title)}</span>` : ""}` : ""; }).filter(Boolean).join(", ")}.` : "");
  const putMany = (ids, btn, label, said, skip) => {
    const out = ids.filter((id) => S.isGone(id)), gone = RQ.goneSaid(out), n = ids.length - out.length; ids.filter((id) => !out.includes(id)).forEach((id) => S.addToCart(id, 1));
    if (!n) { RQ.toast(gone); return 0; }
    const lead = label ? `<span>${esc(label)}</span>: ` : ""; if (gone && said) said = `${said} ${gone}`; else if (gone) skip = skip || 0;
    RQ.toast(`${said || `<span>${lead}<span>${skip ? `${n} ${n === 1 ? "ny" : "nya"} i varukorgen.` : `${n} ${n === 1 ? "produkt" : "produkter"} ligger i varukorgen.`}</span>${skip ? ` <span>${skip} låg redan där.</span>` : ""}${gone && !said ? ` ${gone}` : ""}</span>`} <a href="#" data-open-cart>Visa</a>`);
    if (btn && btn.classList) { btn.classList.add("done"); clearTimeout(btn._t); btn._t = setTimeout(() => btn.classList.remove("done"), 1600); }
    return n;
  };
  RQ.addMany = addMany;
  /* the chat's answer about sales: what is lowered now, else where it will be */
  RQ.saleSay = () => { const n = RQ.PRODUCTS.filter(S.onSale).length; return n ? `Just nu har ${n} ${n === 1 ? "sak" : "saker"} nedsatt pris.` : "Kampanjer och erbjudanden samlar vi på en egen sida när de finns."; };
  /* a list the customer saved or was sent: what it costs is what can be bought of it now ("från" when a size decides the price) */
  RQ.listNow = (hs) => { const ps = hs.map(RQ.byHandle).filter(Boolean), left = ps.filter((p) => !S.isSoldOut(p)), gone = ps.length - left.length, sum = S.sumOf(left.map((p) => p.handle)), vary = left.some((p) => p.vinfo && S.priceRange(p).varies);
    return { n: ps.length, left: left.length, gone, sum, vary, price: left.length ? `<span>${vary ? "Från " : ""}${kr(sum)}</span>` : "", out: gone ? `<span>${gone} slut just nu</span>` : "", label: gone ? "Handla det som finns" : "Lägg alla i varukorgen" }; };
  /* an add-all button with nothing left to add shows the cart instead ("I varukorgen · Visa"), with the same check addMany makes,
     and follows the cart while it is on the page. handles and label are functions, read each time */
  RQ.allInCart = (hs) => { const have = new Set(S.cartLines().map((l) => l.product.handle)); return hs.length > 0 && hs.every((h) => have.has(String(h).split("::")[0])); };
  RQ.addAllBtn = (btn, handles, label) => {
    if (!btn) return () => {};
    const paint = () => {
      if (!btn.isConnected) return;
      if (btn.classList.contains("done")) { clearTimeout(btn._ap); btn._ap = setTimeout(paint, 1900); return; } // "Tillagd" first, then the new state
      const all = RQ.allInCart(handles()), text = all ? "I varukorgen · Visa" : label();
      btn.toggleAttribute("data-open-cart", all); btn.classList.toggle("ghost", all);
      if (btn.dataset.label) btn.dataset.label = text; // what confirmAdd puts back after "Tillagd"
      if (btn._apText !== text) { btn._apText = text; btn.textContent = text; }
    };
    const off = S.onChange((w) => { if (!btn.isConnected) return off(); if (w === "cart" || w === "all") setTimeout(paint); });
    paint();
    return paint;
  };

  /* ------------------------------------------------------------------ Leveranskoll */
  const PENDING = `<span class="pending">${window.RQ_WHEN("Bekräftas innan vi öppnar", "Visas i kassan")}</span>`;
  /* no parcel is delivered on a Swedish holiday: the fixed days, the days that follow Easter, and Christmas, New Year's and Midsummer Eve */
  const easter = (y) => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1, 12); };
  const FIXED = ["1-1", "1-6", "5-1", "6-6", "12-24", "12-25", "12-26", "12-31"];
  const closed = (x) => {
    const wd = x.getDay(), m = x.getMonth() + 1, d = x.getDate(); if (wd === 0 || wd === 6 || FIXED.includes(`${m}-${d}`)) return true;
    if (m === 6 && wd === 5 && d >= 19 && d <= 25) return true;
    const diff = Math.round((new Date(x.getFullYear(), x.getMonth(), d, 12) - easter(x.getFullYear())) / 864e5); return diff === -2 || diff === 1 || diff === 39;
  };
  RQ.delivery = {
    closed,
    cfg(p) { const c = (window.RQ_CONFIG && window.RQ_CONFIG.delivery) || {}; return Object.assign({}, c, (p && p.ship) || {}); },
    range(c, from) {
      if (!c.minDays || !c.maxDays) return "";
      if (window.RQ_BUILD) return `${c.minDays}–${c.maxDays} arbetsdagar`; /* the prerendered page may be read weeks after it was built: no dates in it, the browser puts today's there */
      // business days: orders placed after the cut-off hour, at weekends or on a holiday start counting on the next working day
      const add = (n) => { const x = from ? new Date(from) : new Date(); if (x.getHours() >= (c.cutoffHour || 14)) x.setDate(x.getDate() + 1); while (closed(x)) x.setDate(x.getDate() + 1);
        let left = n; while (left > 0) { x.setDate(x.getDate() + 1); if (!closed(x)) left--; } return x; };
      const f = (d) => add(d).toLocaleDateString(window.RQ_LANG === "en" ? "en-GB" : "sv-SE", { weekday: "short", day: "numeric", month: "short" });
      return `${f(c.minDays)} – ${f(c.maxDays)}`;
    },
    /* said in the chat: the dates for an order placed today */
    today() { const r = this.range(this.cfg()); return r ? `Beställer du i dag är målet att paketet är framme ${r.replace(/\.$/, "")}.` : ""; },
    /* the last day to order for the target to be home before Christmas Eve (from 1 Nov, never after that day) */
    xmas(c, now = new Date()) {
      if (!c.maxDays || now.getMonth() < 10 || window.RQ_BUILD) return null; const eve = new Date(now.getFullYear(), 11, 23, 23, 59);
      const end = (d) => { const x = new Date(d); x.setHours(10, 0, 0, 0); while (closed(x)) x.setDate(x.getDate() + 1); let left = c.maxDays; while (left > 0) { x.setDate(x.getDate() + 1); if (!closed(x)) left--; } return x; };
      let last = null; for (let i = now.getHours() >= (c.cutoffHour || 14) ? 1 : 0; i < 62; i++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 10); if (end(d) <= eve) last = d; else if (last) break; } /* after the cut-off hour today no longer counts (review) */
      return last && last.getFullYear() === now.getFullYear() ? last : null;
    },
    html(p, plain) { /* plain: the product page, where the Frakt och retur tab says the rest */
      const c = this.cfg(p), r = this.range(c);
      return `<div class="lk${plain ? " lk-plain" : ""}" role="group" aria-label="Leveranskoll"><p class="lk-h">Leveranskoll</p>
        <ol><li class="on"><i></i><b>Beställ</b><span>I dag</span></li><li class="${c.fromCountry ? "on" : ""}"><i></i><b>Skickas från</b><span>${c.fromCountry ? esc(c.fromCountry) : PENDING}</span></li><li class="${r ? "on" : ""}"><i></i><b>Målet: framme hos dig</b><span>${r || PENDING}</span></li></ol>
        ${(() => { const d = this.xmas(c); return d ? `<p class="lk-x"><span>Hemma före jul om du beställer senast</span> ${RQ.day(d, { weekday: "long", day: "numeric", month: "long" })}.</p>` : ""; })()}
        <p class="lk-note">${window.RQ_WHEN("Tiderna är vårt mål och bekräftas med leverantören innan vi öppnar.", "Tiderna är vårt mål. Du får ett mejl när paketet är på väg.")}</p>
        <p class="lk-g">Som present: inga priser på följesedeln och en hälsning på ett kort. Du väljer det i kassan.</p>
        ${plain ? "" : `<p class="lk-f">${c.openPurchaseDays ? `${c.openPurchaseDays} dagars öppet köp.` : "14 dagars ångerrätt."} ${c.returnText ? esc(c.returnText) : "Hur returen går till står här när den är bekräftad."}${(window.RQ_CONFIG || {}).freeShippingFrom ? ` Fri frakt till ombud och paketskåp från ${kr(window.RQ_CONFIG.freeShippingFrom)}.` : ""}</p>`}</div>`;
    },
  };

  /* ------------------------------------------------------------------ Säg till när den finns */
  RQ.notify = {
    has(k) { return ls.get("rumiq-notify", []).includes(k); },
    /* what is kept with the address: the thing, and which colour or size ("ullmatta-fjord/200-x-300") when it has several */
    key(p, vi) { const v = vi != null && S.several(p) ? S.variantsOf(p)[vi] : null; return p.handle + (v ? "/" + S.slug(v.title) : ""); },
    html(p, vi, open) {
      const k = this.key(p, vi), done = this.has(k), id = "nt-" + k.replace(/[^a-z0-9-]/g, "-") + (open ? "-o" : ""), c = S.customer && S.customer();
      return `<form class="notify${done ? " sent" : ""}" data-notify="${k}" novalidate>
        ${open ? "" : `<button type="button" class="tlink nt-open">Säg till när den finns</button>`}
        <div class="nt-f"${open ? "" : " hidden"}><label class="sr" for="${id}">Din e-post</label><input id="${id}" type="email" autocomplete="email" placeholder="Din e-post" value="${esc((c && c.email) || "")}"><button class="btn sm" type="submit">Säg till</button></div>
        <p class="nt-err" role="alert"></p><p class="nt-ok" role="status">Klart. Vi mejlar när den går att köpa. Inget annat.</p></form>`;
    },
  };
  document.addEventListener("click", (e) => {
    const o = e.target.closest(".nt-open"); if (!o) return;
    const f = o.closest("form"); if (!f) return; $(".nt-f", f).hidden = false; o.hidden = true; $("input", f).focus();
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest("form[data-notify]"); if (!f) return;
    e.preventDefault();
    const v = $("input", f).value.trim(), err = $(".nt-err", f);
    if (!emailOk(v)) { err.textContent = "Skriv en e-postadress, till exempel namn@exempel.se."; return; }
    err.textContent = "";
    const h = f.dataset.notify;
    RQ.once(f, () => post({ email: v, lista: "Produkt: " + h }).then((res) => {
      if (!afterPost(f, res, "Klart. Vi mejlar när den går att köpa. Inget annat.")) return;
      const list = ls.get("rumiq-notify", []); if (res === "sent" && !list.includes(h)) ls.set("rumiq-notify", [...list, h]); const b2 = $("#add2"); if (res === "sent" && b2 && f.closest("#outNote")) { b2.disabled = true; b2.textContent = "Slut just nu"; }
    }));
  });

  /* ------------------------------------------------------------------ product sheet */
  const sheetEl = document.createElement("div");
  sheetEl.className = "sheet"; sheetEl.id = "sheet";
  sheetEl.setAttribute("aria-hidden", "true"); sheetEl.inert = true;
  sheetEl.innerHTML = `<div class="sheet-scrim" data-sheet-close></div><div class="sheet-in" role="dialog" aria-modal="true" aria-labelledby="shTitle" tabindex="-1"><div class="sheet-grab" aria-hidden="true"><span></span></div><button class="iconbtn sheet-x" type="button" data-sheet-close aria-label="Stäng">${ICO.x}</button><div class="sheet-body"></div></div>`;
  document.body.appendChild(sheetEl);
  const sIn = $(".sheet-in", sheetEl), sBody = $(".sheet-body", sheetEl);
  let sOpen = false, sReturn = null;

  /* ask: opened from a card's + on a product with several colours, so the colour is asked for (as Mitt rum does), not picked for you */
  const sheetPic = (p, i) => { const g = i == null ? null : RQ.varPic(p, i), sz = 'sizes="(min-width:900px) 30rem, 100vw"';
    return g ? `<img class="${g.cut ? "cutph" : ""}" src="${g.thumb}"${g.set ? ` srcset="${g.set}" ${sz}` : ""} alt="${esc(p.name)}, ${esc(p.variants[i])}">` : `<img src="${RQ.img(p, 900)}" srcset="${RQ.img(p, 600)} 600w, ${RQ.img(p, 900)} 900w" ${sz} alt="${esc(p.name)}">`; };
  /* one set of pictures and another colour chosen: say which colour the picture shows */
  const sheetNote = (p, i) => (i > 0 && S.kind(p) === "farg" && !RQ.varPic(p, i) ? `<span>Bilden visar färgen</span> <b>${esc(p.variants[0])}</b>.` : "");
  const sheetHtml = (p, ask, at) => {
    const cat = RQ.catById(p.cat), vs = S.several(p) ? S.variantsOf(p) : [], A = S.ask(p), now = ask || !vs.length ? null : at != null && vs[at] ? +at : +S.vid(p.handle).split("::")[1];
    return `<figure class="sh-img">${sheetPic(p, now > 0 ? now : null)}</figure>
      <div class="sh-tx">
        <span class="eyebrow"><span>${esc(cat ? cat.name : "")}</span></span>
        <h2 id="shTitle">${esc(p.name)}</h2>
        <p class="sh-price">${now != null && p.vinfo ? kr(vs[now].price) : S.priceText(p)}</p>
        <p class="sh-short">${esc(p.short)}</p>
        ${vs.length ? `${ask ? `<p class="sh-ask" id="shAsk">${A.q}</p>` : ""}<div class="sh-v" role="radiogroup" aria-label="${ask ? A.q : A.label}">${vs.map((v, i) => `<button type="button" class="chip" role="radio" aria-checked="${i === now}" data-shv="${i}"${v.soldOut ? " disabled" : ""}>${S.dot(p, i) ? `<i style="background:${esc(S.dot(p, i))}"></i>` : ""}<span>${esc(v.title)}</span>${v.soldOut ? " <small>slut</small>" : ""}</button>`).join("")}</div><p class="small sh-note" id="shNote"${sheetNote(p, now) ? "" : " hidden"}>${sheetNote(p, now)}</p>` : ""}
        <div class="sh-act">
          ${S.isSoldOut(p) ? '<button class="btn" type="button" disabled>Slut just nu</button>' : `<button class="btn" type="button" id="shAdd" data-add="${ask ? p.handle + "::" : now != null ? vs[now].id : S.vid(p.handle)}">Lägg i varukorgen</button>`}
          <button class="iconbtn sh-fav" type="button" data-wish="${p.handle}" aria-pressed="${S.isWished(p.handle)}" aria-label="Spara ${esc(p.name)}">${ICO.heart}</button>
        </div>
        <a class="btn ghost block sh-room" href="${RQ.roomHref(p, now != null && vs.length > 1 ? now : null)}">${RQ.roomIco}<span>Prova i Mitt rum</span></a>
        ${RQ.delivery.html(p)}
        <a class="sh-more" id="shMore" href="${RQ.pHref(p, now > 0 ? now : null)}">Se hela produkten ${ICO.arrow}</a>
      </div>`;
  };
  const focusables = () => $$("a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex='-1'])", sIn).filter((el) => !el.closest("[hidden]") && el.offsetParent !== null);

  RQ.sheet = {
    isOpen: () => sOpen,
    open(handle, opts = {}) {
      const p = RQ.byHandle(handle); if (!p) return;
      RQ.closeAll && RQ.closeAll();
      sBody.innerHTML = sheetHtml(p, opts.ask && S.several(p), opts.at); sBody.scrollTop = 0; sIn.scrollTop = 0;
      sReturn = opts.from || document.activeElement;
      if (!sOpen) { try { history.pushState({ rqSheet: 1 }, "", location.href); } catch (e) {} }
      sOpen = true;
      sheetEl.inert = false; sheetEl.classList.add("open"); sheetEl.setAttribute("aria-hidden", "false"); sIn.style.transform = ""; sIn.style.transition = "";
      document.documentElement.classList.add("sheet-lock");
      setTimeout(() => sIn.focus({ preventScroll: true }), 30);
    },
    hide() {
      if (!sOpen) return; sOpen = false;
      sheetEl.classList.remove("open"); sheetEl.setAttribute("aria-hidden", "true"); sheetEl.inert = true;
      sIn.style.transition = ""; sIn.style.transform = "";
      document.documentElement.classList.remove("sheet-lock");
      if (sReturn && sReturn.focus && document.contains(sReturn)) sReturn.focus({ preventScroll: true });
    },
    close(nav) {
      const had = history.state && history.state.rqSheet;
      this.hide();
      if (nav) { if (had) { history.replaceState(null, "", nav); RQ.router(); } else if (nav[0] !== "#") { history.pushState(null, "", nav); RQ.router(); } else location.hash = nav; }
      else if (had) history.back();
    },
  };
  window.addEventListener("popstate", () => { if (sOpen) RQ.sheet.hide(); });
  window.addEventListener("hashchange", () => { if (sOpen) RQ.sheet.hide(); });
  sheetEl.addEventListener("click", (e) => {
    if (e.target.closest("[data-sheet-close]")) { RQ.sheet.close(); return; }
    const v = e.target.closest("[data-shv]");
    if (v) { $$("[data-shv]", sheetEl).forEach((x) => x.setAttribute("aria-checked", x === v)); const add = $("#shAdd", sheetEl), h = add.dataset.add.split("::")[0], p = RQ.byHandle(h), i = +v.dataset.shv; add.dataset.add = h + "::" + i;
      const q = $("#shAsk", sheetEl); if (q) { q.classList.remove("need"); q.textContent = S.ask(p).q; }
      /* the picture, the price and the way to the whole product follow the choice */
      if (RQ.varPic(p, i) || $(".sh-img .cutph", sheetEl)) $(".sh-img", sheetEl).innerHTML = sheetPic(p, i);
      if (p.vinfo) $(".sh-price", sheetEl).textContent = kr(S.variantsOf(p)[i].price);
      const nt = $("#shNote", sheetEl); nt.innerHTML = sheetNote(p, i); nt.hidden = !nt.innerHTML; $("#shMore", sheetEl).setAttribute("href", RQ.pHref(p, i)); $(".sh-room", sheetEl).setAttribute("href", RQ.roomHref(p, i)); return; }
    const ad = e.target.closest("#shAdd");
    if (ad && /::$/.test(ad.dataset.add)) { e.stopPropagation(); const q = $("#shAsk", sheetEl); if (q) { q.textContent = S.ask(RQ.byHandle(ad.dataset.add.split("::")[0])).first; q.classList.add("need"); } const c = $("[data-shv]:not([disabled])", sheetEl); if (c) c.focus(); return; }
    const a = e.target.closest("a[href^='#'],#shMore,.sh-room");
    if (a && a.getAttribute("href").length > 1 && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); RQ.sheet.close(a.getAttribute("href")); return; }
    if (e.target.closest("[data-room-btn]") && !(RQ.room && RQ.room.has())) RQ.sheet.close();
  });
  document.addEventListener("keydown", (e) => {
    if (!sOpen) return;
    if (e.key === "Escape") { e.stopPropagation(); RQ.sheet.close(); return; }
    if (e.key === "Tab") {
      const f = focusables(); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sIn)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);
  // drag the sheet down to close (phones)
  (() => {
    let y0 = 0, dy = 0, t0 = 0, drag = false;
    sIn.addEventListener("pointerdown", (e) => {
      if (wide() || e.pointerType === "mouse" || !e.target.closest(".sheet-grab") || sIn.scrollTop > 0) return;
      drag = true; y0 = e.clientY; dy = 0; t0 = performance.now(); sIn.style.transition = "none";
    });
    window.addEventListener("pointermove", (e) => { if (!drag) return; dy = Math.max(0, e.clientY - y0); sIn.style.transform = `translateY(${dy}px)`; }, { passive: true });
    const end = () => {
      if (!drag) return; drag = false; sIn.style.transition = "";
      const v = dy / Math.max(1, performance.now() - t0);
      if (dy > 120 || v > 0.7) RQ.sheet.close(); else sIn.style.transform = "";
    };
    window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
  })();
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-sheet], [data-hs]"); if (!t) return;
    e.preventDefault(); RQ.sheet.open(t.dataset.sheet || t.dataset.hs, { from: t });
  });

  /* ------------------------------------------------------------------ shoppable rooms */
  const IW = 1600, IH = 893;
  /* Living room pictures: the photo leans away from the pointer and the dots lean towards it, with a soft
     light that follows, so the room reads as a space with depth. On touch screens the photo drifts with
     scrolling instead. Nothing moves with "reduce motion". */
  function depth(stages) {
    if (reduced() || !stages.length) return () => {};
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches, offs = [];
    stages.forEach((st) => {
      if (st.classList.contains("ld-stage")) return;
      st.classList.add("deep");
      if (fine) {
        let raf = 0, tx = 0, ty = 0;
        const paint = () => { raf = 0; st.style.setProperty("--px", tx.toFixed(3)); st.style.setProperty("--py", ty.toFixed(3)); };
        const move = (e) => { const r = st.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width) * 2 - 1; ty = ((e.clientY - r.top) / r.height) * 2 - 1; if (!raf) raf = requestAnimationFrame(paint); };
        const leave = () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(paint); };
        st.addEventListener("pointermove", move); st.addEventListener("pointerleave", leave);
        offs.push(() => { st.removeEventListener("pointermove", move); st.removeEventListener("pointerleave", leave); });
      }
    });
    // touch screens: no scroll-driven parallax. Repainting a blended light layer on every scroll frame made phones stutter.
    return () => offs.forEach((f) => f());
  }
  RQ.hotspots = {
    dots(id, opts = {}) { const r = opts.pic ? { spots: [] } : RQ.HOTSPOTS[id] || { spots: [] };
      return r.spots.filter(([h]) => !opts.only || opts.only.includes(h)).concat(opts.spots || []).map(([h, x, y, own, top, bot, w]) => { const p = RQ.byHandle(h), like = own ? "" : " · Liknande i butiken"; return `<button class="hs" type="button" data-hs="${h}" data-x="${x}" data-y="${y}"${top != null ? ` data-top="${top}" data-bot="${bot}" data-w="${w}"` : ""} aria-label="${esc(p.name)}, ${S.priceText(p)}.${own ? "" : " Liknande i butiken."}"><i aria-hidden="true"></i><span class="hs-l" aria-hidden="true"><b>${esc(p.name)}</b><em>${S.priceText(p)}${like}</em></span></button>`; }).join(""); },
    render(id, opts = {}) {
      const r = opts.pic ? { pos: "50% 50%", spots: [] } : RQ.HOTSPOTS[id], room = RQ.roomById(id); if (!r) return "";
      const src = opts.pic || `assets/img/rum/${id}-1600.webp`, set = opts.pic || `assets/img/rum/${id}-900.webp`;
      // opts.layer/opts.spots: products placed in the photo by the room engine (the look pages); their dots are the product itself, not a look-alike
      const spots = this.dots(id, opts);
      return `<div class="hs-stage${opts.cls ? " " + opts.cls : ""}" data-room="${id}"${opts.focus ? ` data-focus="${opts.focus.map((v) => v.toFixed(1)).join(",")}"` : ""} style="--pos:${r.pos}"><div class="hs-drift"><img class="hs-img" src="${src}" srcset="${RQ.srcset(set)}" sizes="${opts.sizes ? opts.sizes : opts.pic ? "(min-width:1000px) 54vw, 100vw" : "(min-width:900px) 64vw, 180vw"}" alt="${esc(opts.alt || (room ? room.name : ""))}, illustration" ${opts.eager ? "" : 'loading="lazy"'} decoding="async">${opts.layer || ""}<div class="hs-layer">${spots}</div></div></div>`;
    },
    caption: () => `<p class="hs-cap">Bilderna är illustrationer. Prickarna visar liknande produkter i butiken.</p>`,
    handles(id) { return [...new Set((RQ.HOTSPOTS[id] || { spots: [] }).spots.map((s) => s[0]))]; },
    total(id) { return S.sumOf(this.handles(id)); }, /* what the button puts in the cart: nothing that is sold out */
    gone(id) { return this.handles(id).map((h) => S.vid(h)).filter((x) => S.isGone(x)); },
    layout(stage) {
      if (stage.classList.contains("ld-stage")) return; /* the room you step into places its own dots (djup.js) */
      const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
      const pos = (getComputedStyle(stage).getPropertyValue("--pos") || "50% 50%").trim().split(/\s+/).map((v) => parseFloat(v) / 100);
      let s = Math.max(W / IW, H / IH), dw = IW * s, dh = IH * s, ox = (W - dw) * pos[0], oy = (H - dh) * pos[1];
      // data-focus (x1,y1,x2,y2 in % of the photo): the picture comes closer to that part, so a look's things are the picture
      const f = stage.dataset.focus && stage.dataset.focus.split(",").map(Number), img = $(".hs-img", stage), layer = $(".rc-layer", stage);
      if (f && f.length === 4 && img) {
        // closer, but the 1 600 px photo is never drawn wider than about 1 150 px: on a large screen it stays about as sharp as Mitt rum
        const z = Math.max(1, Math.min(1.8, 1150 / dw, 0.8 * W / Math.max(1, (f[2] - f[0]) / 100 * dw), 0.8 * H / Math.max(1, (f[3] - f[1]) / 100 * dh)));
        s *= z; dw = IW * s; dh = IH * s;
        ox = Math.max(W - dw, Math.min(0, W / 2 - (f[0] + f[2]) / 200 * dw)); oy = Math.max(H - dh, Math.min(0, H / 2 - (f[1] + f[3]) / 200 * dh));
        const geo = `inset:auto;left:${ox}px;top:${oy}px;width:${dw}px;height:${dh}px`; img.style.cssText = geo + ";max-width:none;max-height:none;object-fit:fill"; if (layer) layer.style.cssText = geo;
        if (layer) $(".rc-box", stage).style.cssText = ""; }
      else { const box = $(".rc-box", stage); if (box) box.style.cssText = `left:${ox}px;top:${oy}px;width:${dw}px;height:${dh}px`; } // placed products follow the photo's crop
      /* the picture is drawn a little larger than its frame (.deep, --zoom): the dots follow it, so each one stays on its thing */
      const z1 = stage.classList.contains("deep") ? parseFloat(getComputedStyle(stage).getPropertyValue("--zoom")) || 1 : 1;
      if (z1 !== 1) { const cx = stage.dataset.focus ? ox + dw / 2 : W / 2, cy = stage.dataset.focus ? oy + dh / 2 : H / 2; ox = cx + (ox - cx) * z1; oy = cy + (oy - cy) * z1; dw *= z1; dh *= z1; }
      const pts = $$(".hs", stage).map((b) => { const x = ox + (+b.dataset.x / 100) * dw, y = oy + (+b.dataset.y / 100) * dh, t = b.dataset.top != null ? oy + (+b.dataset.top / 100) * dh : null;
        if (t == null) return { b, x, y }; const bt = oy + (+b.dataset.bot / 100) * dh;
        // a thing too small to carry a dot gets it on its top edge; a tall thing cut by the frame gets it on the part you see
        const hw = (+b.dataset.w / 200) * dw, fit = (v, lo, hi, a, z) => Math.min(Math.max(v, Math.min(z - 12, a), lo + 12), Math.max(lo + 12, hi)); // in frame, on the thing
        return { b, x: fit(x, x - hw, W - 26, 26, x + hw), y: bt - t < 46 ? t - 6 : fit(y, t, H - 26, 26, bt), tall: bt - t }; });
      // dots closer than a finger (44 px) are pushed apart, a little each, so every one can be tapped
      for (let k = 0; k < 8; k++) for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], c = pts[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy); if (d >= 44) continue;
        const ux = d > 0.5 ? dx / d : 0, uy = d > 0.5 ? dy / d : 1, m = 44 - d + 1, q = a.tall && c.tall ? a.tall / (a.tall + c.tall) : 0.5, s = a.tall < 46 && c.tall >= 46 ? 0 : c.tall < 46 && a.tall >= 46 ? 1 : q; /* beside a small thing the larger one's dot gives way: it has room on its own thing */ a.x -= ux * m * s; a.y -= uy * m * s; c.x += ux * m * (1 - s); c.y += uy * m * (1 - s); }
      pts.forEach(({ b, x, y }) => {
        const vis = x > 18 && x < W - 18 && y > 18 && y < H - 18;
        b.style.left = x + "px"; b.style.top = y + "px"; b.hidden = !vis;
        b.classList.toggle("flip", x > W * 0.6); b.classList.toggle("up", y > H * 0.72);
      });
    },
    mount(root) {
      const stages = $$(".hs-stage", root); if (!stages.length) return () => {};
      const ro = "ResizeObserver" in window ? new ResizeObserver((es) => es.forEach((e) => this.layout(e.target))) : null;
      const offDepth = depth(stages); /* first: the dots are laid on the picture as it is drawn */
      stages.forEach((st) => { this.layout(st); ro && ro.observe(st); const im = $("img", st); if (im && !im.complete) im.addEventListener("load", () => this.layout(st), { once: true }); });
      return () => { ro && ro.disconnect(); offDepth(); };
    },
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-shop-room]"); if (!b) return;
    const id = b.dataset.shopRoom, hs = RQ.hotspots.handles(id), room = RQ.roomById(id);
    if (!addMissing(hs, b, room ? room.name : "Rummet").length) return;
    const stage = b.closest("section, .jr-room") && $(`.hs-stage[data-room="${id}"]`, b.closest("section, .jr-room"));
    if (stage) $$(".hs:not([hidden])", stage).forEach((s, i) => setTimeout(() => RQ.fly(s, RQ.cut(RQ.byHandle(s.dataset.hs))), i * 110));
  });

  /* "Gå genom hemmet": one sticky stage, rooms cross-fade with scroll */
  RQ.journey = {
    html() {
      const ids = RQ.JOURNEY.filter((id) => RQ.hotspots.total(id) > 0), n = ids.length; if (n < 2) return ""; /* a room whose picture shows nothing we sell is not walked through */
      return `<section class="journey" id="hemmet" style="--n:${n}" aria-label="Gå genom hemmet">
        <div class="wrap jr-head"><h2 class="display">Gå genom hemmet.</h2><p class="lead">${n === 5 ? "Fem rum" : `${n} rum`}, en sak i taget. Tryck på en prick för att se vad som finns i rummet, och handla direkt.</p></div>
        <div class="jr-stick">
          ${ids.map((id, i) => { const r = RQ.roomById(id), t = RQ.hotspots.total(id), c = RQ.hotspots.handles(id).length; return `<article class="jr-room${i === 0 ? " on" : ""}" data-i="${i}" ${i ? "inert" : ""} aria-label="${esc(r.name)}">
            <div class="jr-copy"><span class="eyebrow">${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")} · <span>${esc(r.name)}</span></span><h3>${esc(r.lead)}</h3><p class="jr-tip">${esc(r.tips[0])}</p>
              <div class="jr-row"><button class="btn" type="button" data-shop-room="${id}">Handla rummet · ${kr(t)}</button><a class="link" href="#rum-${id}">${c} ${c === 1 ? "sak" : "saker"} · mer för rummet</a></div><p class="hs-cap jr-cap">Bilderna är illustrationer. Prickarna visar liknande produkter i butiken.</p></div>
            <div class="jr-img">${RQ.hotspots.render(id, { eager: i === 0 })}</div></article>`; }).join("")}
          <nav class="jr-dots" aria-label="Rum">${ids.map((id, i) => `<button type="button" data-jr="${i}" aria-current="${i === 0}"><span>${esc(RQ.roomById(id).name)}</span></button>`).join("")}</nav>
        </div>
      </section><div class="wrap jr-cap-after">${RQ.hotspots.caption()}</div>`;
    },
    mount(root) {
      const sec = $(".journey", root); if (!sec) return () => {};
      const rooms = $$(".jr-room", sec), dots = $$("[data-jr]", sec), stick = $(".jr-stick", sec), n = rooms.length;
      const offHs = RQ.hotspots.mount(sec);
      if (reduced()) { sec.classList.add("flat"); rooms.forEach((r) => { r.classList.add("on"); r.removeAttribute("inert"); }); return offHs; }
      let cur = 0;
      const head = $(".jr-head", sec);
      // the sticky stage's own offsetTop moves while it is stuck, so measure from the section
      // measured once and again on resize, never while scrolling (reading layout in a scroll handler forces a reflow)
      let T0 = 0, PER = 1;
      const measure = () => { T0 = sec.getBoundingClientRect().top + scrollY + head.offsetHeight; PER = Math.max(1, (sec.offsetHeight - head.offsetHeight - stick.offsetHeight) / n); };
      const top0 = () => T0, per = () => PER;
      const set = (i) => {
        if (i === cur) return; cur = i;
        rooms.forEach((r, k) => { const on = k === i; r.classList.toggle("on", on); r.toggleAttribute("inert", !on); if (on) RQ.hotspots.layout($(".hs-stage", r)); });
        dots.forEach((d, k) => d.setAttribute("aria-current", k === i));
      };
      let jrRaf = 0;
      const update = () => { jrRaf = 0; const y = scrollY - T0; set(Math.max(0, Math.min(n - 1, Math.floor((y + PER * 0.35) / PER)))); };
      const onScroll = () => { if (!jrRaf) jrRaf = requestAnimationFrame(update); };
      const onResize = () => { measure(); onScroll(); };
      const go = (e) => { const d = e.target.closest("[data-jr]"); if (!d) return; scrollTo({ top: top0() + +d.dataset.jr * per() + 2, behavior: "smooth" }); };
      sec.addEventListener("click", go);
      addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onResize, { passive: true });
      measure(); update();
      // content above can grow when pictures load: measure again whenever the page changes height
      const ro = "ResizeObserver" in window ? new ResizeObserver(onResize) : null; if (ro) ro.observe(document.getElementById("view") || document.body);
      return () => { offHs(); if (ro) ro.disconnect(); removeEventListener("scroll", onScroll); removeEventListener("resize", onResize); sec.removeEventListener("click", go); };
    },
  };

  /* ------------------------------------------------------------------ taste profile */
  RQ.taste = {
    get() { const t = ls.get("rumiq-taste", { styles: {}, cats: {}, tone: null, likes: 0, n: 0, seen: {} }); if (!Array.isArray(t.tone)) t.tone = null; return t; },
    has() { return this.get().likes > 0; },
    add(h, w) {
      const p = RQ.byHandle(h); if (!p) return; const t = this.get();
      p.styles.forEach((s) => (t.styles[s] = (t.styles[s] || 0) + w));
      t.cats[p.cat] = (t.cats[p.cat] || 0) + w;
      if (w > 0) { const c = hex2rgb(p.tone[0]); t.tone = t.tone ? t.tone.map((v, i) => (v * t.likes + c[i]) / (t.likes + 1)) : c; t.likes++; }
      t.seen[h] = w; t.n++; ls.set("rumiq-taste", t);
      const top = this.top(t)[0];
      if (top) { const old = S.style && S.style(); S.saveStyle({ ...(old || {}), style: top, source: "svep" }); }
      return t;
    },
    // Snabbval (the four quick questions) feeds the same profile, so there is only one style
    boost(style, w) { const t = this.get(); t.styles[style] = (t.styles[style] || 0) + w; t.n++; ls.set("rumiq-taste", t); return t; },
    top(t = this.get()) { return Object.entries(t.styles).filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1]).map((e) => e[0]); },
    score(p, t = this.get()) {
      let s = p.styles.reduce((a, k) => a + (t.styles[k] || 0), 0) + (t.cats[p.cat] || 0) * 0.8;
      if (t.tone) s += (1 - toneDist(p, t.tone) / 441) * 2;
      return s;
    },
    sort(list) { const t = this.get(); return [...list].sort((a, b) => this.score(b, t) - this.score(a, t)); },
    reset() { ls.set("rumiq-taste", { styles: {}, cats: {}, tone: null, likes: 0, n: 0, seen: {} }); },
  };

  V.forDig = () => RQ.shopView({ title: "För dig", lead: RQ.taste.has() ? "Hela butiken, sorterad efter det du sparat i Svep." : "Svep några produkter först, så sorteras butiken efter dig.", sort: RQ.taste.has() ? "dig" : "rel", trail: [["Hem", "hem"], ["Butik", "butik"], ["För dig"]], extraTop: RQ.taste.has() ? "" : `<div class="wrap" style="margin-bottom:2rem"><a class="btn" href="#svep">Börja svepa</a></div>` });

  /* ------------------------------------------------------------------ Looks */
  const lookById = (id) => RQ.LOOKS.find((l) => l.id === id);
  /* a look is its things. Which size or colour of each: the one in the cart, else the one chosen on the look's page, else the first
     that can be bought. The sum, the button and the picture all speak of that one */
  const lookPick = {}, hOf = (id) => String(id).split("::")[0], vOf = (id) => +String(id).split("::")[1] || 0;
  const cartId = (h) => { const c = S.cartLines().find((x) => x.product.handle === h); return c ? c.id : ""; };
  const lookIds = RQ.lookIds = (l) => l.items.map((h) => { const v = (lookPick[l.id] || {})[h]; return cartId(h) || (v != null && !S.isGone(h, v) ? `${h}::${v}` : S.vid(h)); });
  const lookGone = (l) => lookIds(l).filter((id) => S.isGone(id));
  /* every thing in it can be bought: only then is the discount promised, and those looks come first */
  const lookWhole = RQ.lookWhole = (l) => !lookGone(l).length;
  RQ.looksNow = () => [...RQ.LOOKS.filter(lookWhole), ...RQ.LOOKS.filter((l) => !lookWhole(l))];
  /* "Tre till fem saker" is only said when it is true of every look there is */
  RQ.looksSay = (three, any) => (RQ.LOOKS.every((l) => l.items.length > 2 && l.items.length < 6) ? three : any);
  const lookTotal = RQ.lookTotal = (l) => S.sumOf(lookIds(l));
  // price with the whole-look discount, and the saving shown next to it
  const lookRate = () => +((window.RQ_CONFIG || {}).lookDiscount || 0);
  const lookNet = (l) => { const t = lookTotal(l), r = lookWhole(l) ? lookRate() : 0; return Math.round(t - Math.round(t * r)); };
  RQ.lookNet = lookNet;
  const inCart = (h) => S.cartLines().some((l) => l.product.handle === h);
  // what is already in the cart is not added again: a look is one of each
  const addMissing = (items, btn, label, look) => {
    const miss = items.map((x) => (String(x).includes("::") ? x : S.vid(x))).filter((id) => !inCart(hOf(id)));
    if (!miss.length) { RQ.toast(`${esc(label)} <span>ligger redan i varukorgen.</span> <a href="#" data-open-cart>Visa</a>`); return []; }
    // a ready-made look: the whole look is now in the cart, and what it saves (not "1 produkt", which reads as if only one thing were there)
    const off = look ? lookTotal(look) - lookNet(look) : 0;
    const said = look && lookWhole(look) ? `<span><span>${esc(look.name)}</span> <span>ligger i varukorgen.</span>${off ? ` <span>Du sparar</span> ${kr(off)}.` : ""}</span>` : ""; // one outer span: the toast is a flex row
    return addMany(miss, btn, label, said) ? miss.filter((id) => !S.isGone(id)).map(hOf) : []; // a look is one tap
  };
  // a ready-made look whose things these are (a saved look keeps its discount and its name)
  const lookOf = (handles) => RQ.LOOKS.find((l) => l.items.length === handles.length && l.items.every((h) => handles.includes(h)));
  const lookImg = (l, eager) => `<img src="${RQ.lookPic(l)}" srcset="${RQ.srcset(RQ.lookPic(l))}" sizes="(min-width:900px) 22rem, 90vw" alt="" ${eager ? "" : 'loading="lazy"'} decoding="async" width="1600" height="893">`;
  /* what a look's button does now, by what is already in the cart: buy the look, add the rest (the price is what the cart rises by,
     the discount taken into account), or show the cart. The same words on the Looks cards and the look page */
  const lookRise = (miss) => S.sumOf(miss) - (S.cartDiscount(miss) - S.cartDiscount());
  const lookBtn = (l, cls = "") => {
    const gone = lookGone(l), miss = lookIds(l).filter((id) => !gone.includes(id) && !inCart(hOf(id))), some = l.items.some(inCart);
    if (!miss.length && !some) return `<button class="btn ghost${cls}" type="button" disabled data-lookbtn="${l.id}">Slut just nu</button>`;
    if (!miss.length) return `<button class="btn ghost${cls}" type="button" data-open-cart data-lookbtn="${l.id}">Visa varukorgen</button>`;
    return `<button class="btn${cls}" type="button" data-look-add="${l.id}" data-lookbtn="${l.id}">${some ? `Lägg till resten · +${kr(lookRise(miss))}` : gone.length ? `Handla det som finns · ${kr(lookRise(miss))}` : `Handla looken · ${kr(lookRise(miss))}`}</button>`;
  };
  // the cards follow the cart (after a tap, once the button has said its "added" moment)
  let lookT = null;
  const lookRefresh = () => { clearTimeout(lookT); lookT = setTimeout(() => { let wait = false;
    $$(".lc [data-lookrow]").forEach((b) => { if ($(".done", b)) { wait = true; return; } const l = lookById(b.dataset.lookrow), had = b.contains(document.activeElement);
      const t = document.createElement("template"); t.innerHTML = lookRow(l); const nb = t.content.firstChild; if (nb.outerHTML === b.outerHTML) return; b.replaceWith(nb); if (had) $(".btn", nb).focus({ preventScroll: true }); });
    if (wait) lookRefresh(); }, $(".lc .done") ? 1700 : 0); };
  S.onChange((w) => { if (w === "cart" || w === "all") lookRefresh(); });
  // a card's price line and button: the struck price goes with the look's own price; once it is all in the cart, it says so
  const lookRow = (l) => { const cut = lookNet(l) < lookTotal(l), all = l.items.every(inCart), gone = lookGone(l).length;
    return `<div class="lc-row" data-lookrow="${l.id}"><span class="price">${all ? `${l.items.length} saker i varukorgen` : gone ? `${l.items.length - gone} av ${l.items.length} saker finns nu` : `${l.items.length} saker${cut ? ` · <s>${kr(lookTotal(l))}</s>` : ""}`}</span>${lookBtn(l, " sm")}</div>`; };
  RQ.lookCard = (l) => {
    const room = RQ.roomById(l.room);
    return `<article class="lc"><a class="lc-im" href="#look-${l.id}">${lookImg(l)}<span class="lc-tag">${esc(room.name)}</span></a>
      <div class="lc-line">${lookIds(l).map((id) => { const h = hOf(id), p = RQ.byHandle(h), out = S.isGone(id); return `<button type="button" data-sheet="${h}"${out ? ' class="out"' : ""} aria-label="${esc(p.name)}${out ? ", slut just nu" : ""}"><img src="${RQ.cut(p, vOf(id))}" alt="" loading="lazy"></button>`; }).join("")}</div>
      <div class="lc-tx"><h3><a href="#look-${l.id}">${esc(l.name)}</a></h3><p>${esc(l.lead)}</p>
        ${lookRow(l)}</div></article>`;
  };
  /* the look that opens the Looks page: the one you can step into, as large as the page. The others follow as cards */
  const lookLead = () => RQ.LOOKS.find((l) => RQ.djup && RQ.djup.can(l.id) && lookWhole(l)) || RQ.looksNow()[0];
  const lookFeature = (l) => { const deep = !!RQ.djup && RQ.djup.can(l.id);
    return `<article class="lc lf"><a class="lc-im" href="#look-${l.id}" tabindex="-1" aria-hidden="true"><img src="${RQ.lookPic(l, 1600)}" srcset="${RQ.srcset(RQ.lookPic(l))}" sizes="(min-width:1400px) 1320px, (min-width:700px) 94vw, 160vw" alt="" fetchpriority="high" decoding="async" width="1600" height="893"></a>
      <div class="lf-tx"><span class="eyebrow">Look · <span>${esc(RQ.roomById(l.room).name)}</span></span><h2 class="h1"><a href="#look-${l.id}">${esc(l.name)}</a></h2><p class="lead">${esc(l.lead)}</p>
        <div class="lf-act"><a class="btn" href="#look-${l.id}">${deep ? "Kliv in i rummet" : "Se looken"}</a>${lookRow(l)}</div></div></article>`; };
  // the looks you have saved yourself (from Mitt rum or a ready-made one): the same block in Mitt rum and on Looks
  RQ.savedLooksHtml = () => S.looks().map((l) => {
    /* saved with the size or colour it had ("handle::1"); what has sold out since is said, and never summed */
    const ids = (l.handles || []).filter((x) => RQ.byHandle(hOf(x))).map((x) => (String(x).includes("::") ? x : S.vid(x))), gone = ids.filter((id) => S.isGone(id)), ready = !gone.length && lookOf(ids.map(hOf));
    const sum = S.sumOf(ids), net = ready ? sum - Math.round(sum * lookRate()) : sum, can = gone.length < ids.length;
    return `<div class="order mylook"><header><b>${esc(l.name)}</b><span class="price" style="font-family:var(--mono)">${can ? `${net < sum ? `<s>${kr(sum)}</s> ` : ""}${kr(net)}` : ""}</span></header>
      ${ids.length ? `<div class="mylook-line">${ids.map((id) => { const p = RQ.byHandle(hOf(id)); return `<button type="button" data-sheet="${p.handle}"${gone.includes(id) ? ' class="out"' : ""} aria-label="Snabbtitt på ${esc(p.name)}"><img src="${RQ.cut(p, vOf(id))}" alt="" loading="lazy"></button>`; }).join("")}</div>` : `<p class="small">Sakerna i den här looken finns inte längre i butiken.</p>`}${gone.length ? `<p class="small">${RQ.goneSaid(gone)}</p>` : ""}
      <div class="ctrl-row">${can ? `<button class="btn sm" type="button" data-look-buy="${ids.join(",")}" data-look-name="${esc(l.name)}">Lägg i varukorgen</button>` : ""}${ids.length ? `<button class="btn ghost sm" type="button" data-room-all="${ids.join(",")}">Se i Mitt rum</button>` : ""}<button class="chip" type="button" data-dellook="${l.id}">Ta bort</button></div></div>`;
  }).join("");
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-look-add]");
    if (b) { const l = lookById(b.dataset.lookAdd), host = b.closest(".lc, .look-page"); const added = addMissing(lookIds(l), b, l.name, l); if (host && added.length) $$(".lc-line button, .lp-item", host).forEach((el, k) => { if (added.includes(el.dataset.sheet || el.dataset.h)) setTimeout(() => RQ.fly($("img", el)), k * 110); }); return; }
    const mb = e.target.closest("[data-look-buy]"); if (mb) { addMissing(mb.dataset.lookBuy.split(",").filter(Boolean), mb, mb.dataset.lookName || "Looken"); return; }
    const s = e.target.closest("[data-look-save]");
    if (s && !RQ.needLogin("look")) return;
    if (s) { const l = lookById(s.dataset.lookSave); if (!S.looks().some((x) => x.name === l.name)) S.saveLook(lookIds(l).map((id) => (S.several(RQ.byHandle(hOf(id))) ? id : hOf(id))), l.name); s.disabled = true; s.textContent = "Sparad"; RQ.toast(`Looken är sparad. <a href="#mitt-hem">Se din profil</a>`); }
  });
  /* the shop's long list gets a pause: a look, across the whole row, with things from the list in it */
  RQ.lookBreak = (id, n = 0) => { const ok = RQ.LOOKS.filter(lookWhole), l = ok.find((x) => x.id === id) || ok[n]; if (!l) return ""; const net = lookNet(l), sum = lookTotal(l);
    return `<a class="lkb" href="#look-${l.id}"><img src="${RQ.lookPic(l)}" srcset="${RQ.srcset(RQ.lookPic(l))}" sizes="(min-width:900px) 62rem, 100vw" alt="" loading="lazy" decoding="async" width="1600" height="893"><span class="lkb-tx"><small>Look</small><b>${esc(l.name)}</b><span class="lkb-l">${esc(l.lead)}</span><span class="lkb-p">${l.items.length} saker · ${net < sum ? `<s>${kr(sum)}</s> ` : ""}${kr(net)}</span><span class="lkb-go">Se looken</span></span></a>`; };
  V.looks = () => {
    const mine = S.looks(), pct = Math.round(lookRate() * 100), lead = lookLead();
    return {
    title: "Looks · RumIQ",
    html: `${RQ.head(RQ.crumbs([["Hem", "hem"], ["Looks"]]), "Looks", !lead ? "Ställ ihop din egen look i ditt rum, eller börja i ett av våra urval." : `${RQ.looksSay("Tre till fem saker som hör ihop. Lägg hela looken i varukorgen med ett tryck, eller välj det du vill ha.", "Saker som hör ihop. Lägg hela looken i varukorgen med ett tryck, eller välj det du vill ha.")}${pct ? ` <b class="look-off"><span>Hela looken ger</span> ${pct} % <span>rabatt.</span></b>` : ""}`)}
      <section class="wrap" style="padding-bottom:6rem">${lead ? `${lookFeature(lead)}<h2 class="sr">Alla looks</h2>` : ""}<div class="looks-grid stagger" data-watch>${RQ.looksNow().filter((l) => l !== lead).map(RQ.lookCard).join("")}
        <a class="own-look" href="#mitt-rum"><span class="ol-plus" aria-hidden="true">+</span><span><b>Bygg din egen look i ditt rum</b><small>Ställ in det du gillar, se totalpriset och hur väl sakerna går ihop.</small></span></a></div>
        ${mine.length ? `<div class="sec-head" style="margin:4rem 0 1.4rem"><h2 class="h2">Dina sparade looks</h2></div><div class="mylooks">${RQ.savedLooksHtml()}</div>` : ""}
        ${((x) => (x ? `<div class="sec-head" style="margin:4rem 0 1.4rem"><h2 class="h2">Samlat kring en idé</h2><p>Större urval för den som vill bläddra vidare.</p></div>${x}` : ""))(RQ.colCards())}</section>`,
    mount(root) {
      const del = (e) => { const d = e.target.closest("[data-dellook]"); if (d && root.contains(d)) { S.deleteLook(d.dataset.dellook); RQ.router(); } };
      root.addEventListener("click", del); return () => root.removeEventListener("click", del);
    },
  }; };
  // a row of the look: + while the thing is not in the cart, a quiet tick and "I varukorgen" once it is
  const lpAct = (id) => { const h = hOf(id), p = RQ.byHandle(h); return inCart(h) ? `<span class="lp-have"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>I varukorgen</span>`
    : S.isGone(id) ? `<a class="lp-gone" href="#produkt-${h}">Slut just nu</a>` : `<button class="iconbtn qadd" type="button" data-add="${id}" aria-label="Lägg ${esc(p.name)} i varukorgen">${RQ.plus}</button>`; };
  /* a thing in several sizes or colours is chosen here, as in the cart: the row's price, picture and the sum follow */
  const lpRow = (id) => { const { product: p, variant: v } = S.variantById(id), out = S.isGone(id);
    return `<li class="lp-item${out ? " out" : ""}" data-h="${p.handle}"><button type="button" data-sheet="${p.handle}" aria-label="Snabbtitt på ${esc(p.name)}"><img src="${RQ.cut(p, vOf(id))}" alt=""></button><div><b>${esc(p.name)}</b><span>${kr(v.price)}</span>${S.several(p) && !S.isSoldOut(p) ? `<select class="line-v" data-look-v="${id}" aria-label="${S.ask(p).label}, ${esc(p.name)}">${S.variantsOf(p).map((x) => `<option value="${x.id}"${x.id === id ? " selected" : ""}${x.soldOut ? " disabled" : ""}>${esc(x.title)}${x.soldOut ? ", slut" : ""}</option>`).join("")}</select>` : ""}</div>${lpAct(id)}</li>`; };
  V.look = (id) => {
    const l = lookById(id); if (!l) return null; const room = RQ.roomById(l.room);
    const own = (RQ.LOOK_SPOTS || {})[id], bare = own ? null : (RQ.SAMPLE_ROOMS.find((x) => x.id === l.room && /-tomt-/.test(x.img)) || null), /* a room that also exists empty: all of the look is placed in that one */ inPhoto = own ? l.items : bare ? [] : RQ.hotspots.handles(l.room);
    // what the photo does not already show is placed in it by the Mitt rum engine, so the picture shows the whole look
    const comp = !own && RQ.room && RQ.room.compose ? RQ.room.compose(l.room, lookIds(l).filter((id) => !inPhoto.includes(hOf(id)))) : null;
    const inPic = inPhoto.filter((h) => l.items.includes(h)).length + (comp ? comp.spots.length : 0);
    // the part of the photo where the look's things are: the picture comes closer to it
    const near = own ? [] : (bare ? [] : (RQ.HOTSPOTS[l.room] || { spots: [] }).spots.filter(([h]) => l.items.includes(h)).map(([, x, y]) => [x - 7, y - 12, x + 7, y + 6])).concat(comp ? [comp.box] : []);
    const focus = near.length ? [Math.min(...near.map((b) => b[0])), Math.min(...near.map((b) => b[1])), Math.max(...near.map((b) => b[2])), Math.max(...near.map((b) => b[3]))] : null;
    const CAP_DOTS = "Bilden är en illustration. Prickarna visar saker ur looken.", CAP_NONE = "Bilden är en illustration av rummet. Sakerna i looken ser du i listan.";
    // the buy block follows the cart: nothing in it, some of the look in it, all of it in it
    const buy = () => {
      const miss = l.items.filter((h) => !inCart(h)), have = l.items.length - miss.length, off = lookTotal(l) - lookNet(l), saved = S.looks().some((x) => x.name === l.name);
      const save = `<button class="btn ghost" type="button" data-look-save="${l.id}"${saved ? " disabled" : ""}>${saved ? "Sparad" : "Spara looken"}</button>`;
      if (!miss.length) return `<p class="lp-in" role="status"><span>Hela looken ligger i varukorgen.</span>${off ? ` <span>Rabatten är avdragen:</span> ${kr(off)}.` : ""}</p><div class="ctrl-row"><button class="btn" type="button" data-open-cart>Visa varukorgen</button>${save}</div>`;
      if (have) return `<p class="lp-in" role="status">${have} <span>av</span> ${l.items.length} <span>finns i varukorgen.</span>${off ? ` <span>Lägg till resten så sparar du</span> ${kr(off)}.` : ""}</p><div class="ctrl-row">${lookBtn(l)}${save}</div>`;
      return `<div class="ctrl-row">${lookBtn(l)}${save}</div>`;
    };
    const list = `<ul class="lp-list">${lookIds(l).map(lpRow).join("")}</ul>`;
    const sums = () => { const total = lookTotal(l), net = lookNet(l), off = total - net, gone = lookGone(l);
      return `<div class="lp-sum"><span>${gone.length ? "Det som finns nu" : "Hela looken"}${off ? ` <small><span>Du sparar</span> ${kr(off)}</small>` : ""}</span><b>${off ? `<s>${kr(total)}</s> ` : ""}${kr(net)}</b></div>${gone.length ? `<p class="small lp-out">${RQ.goneSaid(gone)}${lookRate() ? " <span>Rabatten gäller hela looken, så den kommer tillbaka när allt finns.</span>" : ""}</p>` : ""}`; };
    const sum = `<div id="lpSum">${sums()}</div>
            <div class="lp-buy" id="lpBuy">${buy()}</div>
            ${RQ.hem ? `<div class="ai-row lp-studio"><button class="btn ghost sm" type="button" data-hem-look="${esc(l.id)}">${RQ.roomIco}<span>Se den i ditt rum</span></button><button class="tlink" type="button" data-board-new data-board-items="${esc(lookIds(l).join(","))}" data-board-name="${esc((window.RQ_LANG === "en" && window.RQ_t && window.RQ_t(l.name)) || l.name)}">Gör en moodboard</button></div>` : ""}
            ${window.RQ_WHEN(`<p class="small" style="margin-top:1rem">Produkterna är exempel tills butiken öppnar.</p>`, "")}`;
    /* a look whose picture has depth opens with the room, full width; its things and the price stand under it */
    const deep = !!own && !!RQ.djup && RQ.djup.can(id);
    const act = () => `${lookIds(l).some((id) => !inCart(hOf(id)) && !S.isGone(id)) || !l.items.some(inCart) ? lookBtn(l) : `<button class="btn" type="button" data-open-cart>Visa varukorgen</button>`}<button class="btn ghost" type="button" data-ld-list>Se sakerna</button>`;
    return {
      title: `${l.name} · RumIQ`,
      html: `${deep ? `${RQ.djup.html(l, room, RQ.hotspots.render(l.room, { eager: true, cls: "lp-stage ld-stage pic", pic: RQ.lookPic(l), sizes: "(min-width:900px) 100vw, 200vw", alt: l.name, spots: own.map(([h, x, y]) => [h, x, y, 1]) }))}
        <section class="wrap look-page ld-under"><p class="hs-cap" id="lpCap">${CAP_DOTS}</p>${RQ.crumbs([["Hem", "hem"], ["Looks", "looks"], [l.name]])}
        <div class="lp-grid"><div class="ld-things"><h2 class="h2">Sakerna i looken</h2>${list}</div><div class="lp-tx">${sum}</div></div></section>` : `<section class="wrap look-page">
        ${RQ.crumbs([["Hem", "hem"], ["Looks", "looks"], [l.name]])}
        <div class="lp-grid">
          <div>${own ? RQ.hotspots.render(l.room, { eager: true, cls: "lp-stage pic", pic: RQ.lookPic(l), alt: l.name, spots: own.map(([h, x, y]) => [h, x, y, 1]) }) : RQ.hotspots.render(l.room, { eager: true, cls: "lp-stage", ...(bare ? { pic: bare.img, sizes: "(min-width:900px) 64vw, 180vw" } : {}), only: l.items, layer: comp && comp.layer, spots: comp && comp.spots, focus })}<p class="hs-cap" id="lpCap">${inPic ? CAP_DOTS : CAP_NONE}</p></div>
          <div class="lp-tx"><span class="eyebrow">Look · <span>${esc(room.name)}</span></span><h1 class="h1">${esc(l.name)}</h1><p class="lead">${esc(l.lead)}</p>
            ${list}
            ${sum}</div>
        </div></section>`}
        ${RQ.LOOKS.length > 1 ? `<section class="sec"><div class="wrap"><div class="sec-head"><h2 class="h2">Fler looks</h2></div><div class="looks-row">${RQ.looksNow().filter((x) => x.id !== id).map(RQ.lookCard).join("")}</div></div></section>` : ""}`,
      mount: (root) => {
        const offHs = RQ.hotspots.mount(root), ldAct = $("#ldAct", root); if (ldAct) ldAct.innerHTML = act();
        const offDeep = deep ? RQ.djup.mount(root) : null;
        // the caption only speaks of dots when one is actually in the cropped picture
        const cap = () => { const c = $("#lpCap", root); if (c && !deep) c.textContent = $$(".lp-stage .hs", root).some((h) => !h.hidden) ? CAP_DOTS : CAP_NONE; };
        cap(); setTimeout(cap, 400); addEventListener("resize", cap);
        // the block is drawn again in place: the page stays where it is (no jump when the pressed button is replaced)
        const rows = () => { const ids = lookIds(l); $$(".lp-item", root).forEach((li, k) => { const t = document.createElement("template"); t.innerHTML = lpRow(ids[k]); const nw = t.content.firstChild, a = li.lastElementChild, b = nw.lastElementChild, s = $(".line-v", li);
          if (a.classList.contains("lp-have") === b.classList.contains("lp-have") && (!s || s.dataset.lookV === ids[k]) && li.classList.contains("out") === nw.classList.contains("out")) return;
          const at = li.contains(document.activeElement) ? (document.activeElement === s ? ".line-v" : "button") : ""; li.replaceWith(nw); if (at) ($(at, nw) || $("button", nw)).focus({ preventScroll: true }); }); };
        /* another size or colour: the one in the cart changes there; otherwise the choice is kept for this look. The picture is drawn again when the things are placed in it */
        const choose = (e) => { const s = e.target.closest("[data-look-v]"); if (!s) return; const h = hOf(s.value), had = cartId(h);
          if (had) S.setVariant(had, s.value); else { (lookPick[id] = lookPick[id] || {})[h] = vOf(s.value); redraw(); }
          const bn = $("[data-board-new]", root); if (bn) bn.dataset.boardItems = lookIds(l).join(",");
          const st = $(".lp-stage", root); if (comp && st) { const c = RQ.room.compose(l.room, lookIds(l).filter((x) => !inPhoto.includes(hOf(x)))); if (c) { $(".rc-layer", st).outerHTML = c.layer; $(".hs-layer", st).innerHTML = RQ.hotspots.dots(l.room, { ...(bare ? { pic: 1 } : {}), only: l.items, spots: c.spots }); RQ.hotspots.layout(st); } } };
        root.addEventListener("change", choose);
        const redraw = () => { const el = $("#lpBuy", root); if (!el) return; $("#lpSum", root).innerHTML = sums(); { const had = el.contains(document.activeElement), y = scrollY; el.innerHTML = buy(); rows(); if (had) { const b = $(".btn", el); b && b.focus({ preventScroll: true }); } if (ldAct) { const f = ldAct.contains(document.activeElement); ldAct.innerHTML = act(); if (f) $(".btn", ldAct).focus({ preventScroll: true }); } if (Math.abs(scrollY - y) > 1) scrollTo(scrollX, y); } };
        const offCart = S.onChange((w) => { if (w === "cart" || w === "all" || w === "looks") redraw(); });
        return () => { offHs && offHs(); offDeep && offDeep(); offCart && offCart(); root.removeEventListener("change", choose); removeEventListener("resize", cap); };
      },
    };
  };

  /* ------------------------------------------------------------------ Rösta */
  const MAXV = 3;
  /* what the shop already sells is nothing to wish for: "Ullmatta havre" goes when the range has a thing called Ullmatta */
  if (RQ.CATALOG) RQ.CANDIDATES.splice(0, 99, ...RQ.CANDIDATES.filter((c) => { const w = c.name.split(" ")[0].toLowerCase(); return !RQ.PRODUCTS.some((p) => p.name.toLowerCase().split(/[ ,]/).includes(w)); }));
  const votes = () => ls.get("rumiq-votes", []).filter((id) => RQ.CANDIDATES.some((c) => c.id === id)); /* a vote for something no longer on the list is free again */
  /* one count per browser: the last three count, sent when the finger has rested */
  let voteT = 0; RQ.sendVotes = () => { if (!RQ.inboxLive()) return; clearTimeout(voteT); voteT = setTimeout(() => { let id = ls.get("rumiq-voter", "", true); if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, "0")).join(""); ls.set("rumiq-voter", id); } RQ.send("rost", { voter: id, votes: votes() }); }, 1500); };
  /* Önska: vote for the next product and share your own ideas, on one page (was Rösta and Dela en idé) */
  // a vote is its own thing, not "saved": a plus that turns into a tick and the word Röstad
  const VOTE_ICO = '<svg class="v-off" viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg><svg class="v-on" viewBox="0 0 24 24"><path d="M5.5 12.5l4 4 9-9.5"/></svg>';
  V.onska = () => ({
    title: "Önska · RumIQ",
    html: `${RQ.head(RQ.crumbs([["Hem", "hem"], ["Önska"]]), "Önska", "Vi har inget eget lager, så vi kan lyssna först. Rösta fram nästa produkt eller föreslå något helt eget.")}
      <section class="wrap onska" style="padding-bottom:3rem"><h2 class="h3" id="rosta">Rösta fram nästa produkt</h2><p class="small" style="margin:.4rem 0 1.2rem">Välj upp till tre saker du vill att vi tar in. Bilderna visar tanken, inte en färdig vara.</p>
        <p class="vote-left" id="voteLeft" aria-live="polite"></p>
        <div class="vote-grid">${RQ.CANDIDATES.map((c) => `<button type="button" class="vote" data-vote="${c.id}" aria-pressed="false">${c.img ? `<img class="vote-img" src="${c.img}" alt="" loading="lazy" width="400" height="400">` : `<span class="sw" style="background:${c.tone}"></span>`}<b>${esc(c.name)}</b><span>${esc(c.line)}</span><i aria-hidden="true">${VOTE_ICO}<em class="v-off">Rösta</em><em class="v-on">Röstad</em></i></button>`).join("")}</div>
        <p class="small" style="margin-top:1.4rem">${RQ.inboxLive() ? "Rösten räknas direkt, och du kan ändra dig när du vill." : "Rösterna kommer in till oss när du skriver din e-post här under."}</p>
        <form class="vote-mail" id="voteMail" novalidate><label for="voteEmail">Vill du veta vad som vann?</label><div class="field"><input id="voteEmail" type="email" autocomplete="email" placeholder="Din e-post"><button class="btn sm" type="submit">Mejla mig</button></div><p class="nt-err" role="alert"></p><p class="nt-ok" role="status">Tack! Vi mejlar när resultatet är klart. Inget annat.</p></form>
      </section>
      <section class="wrap onska" id="ideer" style="padding-bottom:6rem">${ideasHtml()}</section>`,
    mount(root) {
      const left = $("#voteLeft", root);
      const paint = () => { const v = votes(); $$("[data-vote]", root).forEach((b) => { const on = v.includes(b.dataset.vote); b.setAttribute("aria-pressed", on); b.classList.toggle("on", on); }); const n = MAXV - v.length; left.textContent = n ? `Du har ${n} av ${MAXV} röster kvar.` : "Tack. Du har använt dina tre röster. Tryck igen för att ändra."; };
      $(".vote-grid", root).addEventListener("click", (e) => {
        const b = e.target.closest("[data-vote]"); if (!b) return;
        let v = votes(); const id = b.dataset.vote;
        if (v.includes(id)) v = v.filter((x) => x !== id); else if (v.length < MAXV) v = [...v, id]; else { RQ.toast("Du har redan tre röster. Ta bort en först."); return; }
        ls.set("rumiq-votes", v); paint(); RQ.sendVotes();
      });
      $("#voteMail", root).addEventListener("submit", (e) => {
        e.preventDefault(); const f = e.currentTarget, val = $("input", f).value.trim();
        if (!emailOk(val)) return RQ.badField($("input", f), $(".nt-err", f), "Skriv en e-postadress, till exempel namn@exempel.se.");
        $(".nt-err", f).textContent = ""; RQ.once(f, () => post({ email: val, lista: "Rösta", roster: votes().join(", ") }).then((res) => afterPost(f, res, "Tack! Vi mejlar när resultatet är klart. Inget annat.")));
      });
      paint();
      root.addEventListener("submit", (e) => {
        const f = e.target.closest("#ideaForm"); if (!f) return; e.preventDefault();
        if (!RQ.fieldErr(f.title, f.title.value.trim() ? "" : "Skriv en kort rubrik.")) { f.title.addEventListener("input", () => RQ.fieldErr(f.title, ""), { once: true }); f.title.focus(); return; }
        const title = f.title.value.trim(), text = f.text.value.trim();
        RQ.once(f, () => RQ.send("ide", { title, text }).then((r) => { S.addIdea(title, text); $("#ideer", root).innerHTML = ideasHtml();
          if (r.state === "sent") RQ.toast("Tack för idén! Vi har fått den."); else { const box = $("#ideaMail", root); box.innerHTML = RQ.mailDraft("En idé till RumIQ: " + title, `${title}\n\n${text}`.trim()); box.scrollIntoView({ block: "center", behavior: "auto" }); } }));
      });
    },
  });
  const ideasHtml = () => {
    const ideas = S.ideas();
    return `<div class="idea-two"><div class="idea-l"><h2 class="h3">Föreslå något eget</h2><p class="small" style="margin:.4rem 0 1.2rem">En produkt du saknar eller något vi kan göra bättre.</p>
      ${ideas.length ? `<p class="small" style="margin-bottom:.6rem">Dina idéer</p><div class="idea-list">${ideas.map((i) => `<div class="order idea"><div><b>${esc(i.title)}</b><p class="small">${esc(i.text)}</p></div></div>`).join("")}</div>` : ""}
      <div id="ideaMail"></div></div>
      <form id="ideaForm" class="form-grid" novalidate><label class="full">Rubrik<input name="title" maxlength="80" required placeholder="Till exempel: Fler mörka textilier"></label><label class="full">Beskriv gärna lite mer<textarea name="text" rows="3" maxlength="600"></textarea></label><button class="btn" type="submit">Skicka idén</button><p class="status full" id="ideaStatus"></p></form></div>`;
  };
  V.rosta = V.onska;

  /* ------------------------------------------------------------------ Dra solen (moved from home) */
  RQ.sunSection = () => `<section class="sec kalk" id="solen"><div class="wrap sun">
      <div><h2 class="h2">Dra solen.</h2><p style="margin-top:1.1rem;color:var(--muted);font-size:1.08rem;max-width:26rem">Samma rum ser olika ut från morgon till kväll. Därför ska du se saken i ditt eget ljus, inte bara i vårt.</p>
        <div class="sun-time" id="sunTime" aria-live="polite">07:00<small>Morgonljus</small></div>
        <input type="range" id="sunRange" min="0" max="100" value="12" aria-label="Tid på dagen" style="margin-top:1.4rem"></div>
      <figure class="sun-fig"><img src="assets/img/rum-1600.webp" srcset="${RQ.srcset("assets/img/rum-900.webp")}" sizes="(max-width:900px) 100vw, 60vw" alt="Vardagsrummet i olika ljus beroende på tid på dagen." loading="lazy"><div class="light" id="sunLight"></div><div class="tint" id="sunTint"></div><div class="shade" id="sunShade"></div></figure>
    </div></section>`;
  RQ.mountSun = (root) => {
    const range = $("#sunRange", root); if (!range) return;
    const sunTime = $("#sunTime", root), light = $("#sunLight", root), shade = $("#sunShade", root), tint = $("#sunTint", root);
    const lerp = (a, b, t) => a + (b - a) * t;
    const sun = () => { const v = range.value / 100, hour = 6 + v * 15;
      sunTime.firstChild.nodeValue = `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.floor(((hour % 1) * 60) / 15) * 15).padStart(2, "0")}`;
      sunTime.querySelector("small").textContent = hour < 10 ? "Morgonljus" : hour < 15 ? "Dagsljus" : hour < 18.5 ? "Eftermiddag" : "Kvällsljus";
      const x = lerp(85, 10, v), y = lerp(35, 55, Math.abs(v - 0.45) * 2), warm = v < 0.5 ? lerp(0.55, 0.25, v * 2) : lerp(0.25, 0.85, (v - 0.5) * 2);
      light.style.background = `radial-gradient(45% 60% at ${x}% ${y}%, rgba(255,214,150,${warm}), rgba(255,214,150,0) 70%)`;
      shade.style.opacity = v > 0.7 ? ((v - 0.7) / 0.3) * 0.5 : v < 0.08 ? (0.08 - v) * 2.5 : 0;
      tint.style.background = "rgb(210,140,70)"; tint.style.opacity = v > 0.6 ? ((v - 0.6) / 0.4) * 0.22 : 0; };
    range.addEventListener("input", sun); sun();
  };

  /* ------------------------------------------------------------------ teasers used on home and Upptäck */
  /* before/after: the range input is the control (keyboard and screen readers); the line follows it, and a
     gentle sweep on first view shows that it moves */
  /* 3D and AR on the product page. model-viewer (Google, open source) is loaded only when someone asks
     for it; on phones its AR button opens Quick Look (iPhone) or Scene Viewer (Android) without an app. */
  const CUBE = '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>';
  let mvLoad = null;
  RQ.p3d = {
    has: (h) => !!(RQ.MODELS || {})[h],
    card(p, small) { /* small: a quiet button in the product page's row of actions */
      if (!this.has(p.handle)) return "";
      if (small) return `<button type="button" class="p3d-btn" data-3d="${p.handle}">${CUBE}<span>Visa i 3D</span></button>`;
      return `<button type="button" class="roomcta p3d-btn" data-3d="${p.handle}"><span class="rc-img">${CUBE}</span><span><b>Visa i 3D</b><small>Snurra och zooma. På mobilen kan du ställa den i rummet med kameran.</small></span>${RQ.plus}</button>`;
    },
    load() { return mvLoad || (mvLoad = import(new URL("assets/vendor/model-viewer.min.js", document.baseURI).href)); },
    open(h, from) {
      const p = RQ.byHandle(h), m = (RQ.MODELS || {})[h]; if (!p || !m) return;
      const d = document.createElement("dialog"); d.className = "m3d"; d.setAttribute("aria-label", `${p.name} i 3D`);
      d.innerHTML = `<div class="m3d-in"><header><b>${esc(p.name)}</b><button class="iconbtn" type="button" data-m3d-close aria-label="Stäng 3D-visningen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
        <div class="m3d-stage"><p class="m3d-wait">Laddar 3D-modellen…</p></div>
        <div class="m3d-foot"><p class="small">Ungefärlig 3D-modell. Form och färg följer produktbilderna, exakta mått bekräftas innan vi öppnar.</p><p class="small m3d-desk">Öppna sidan i mobilen för att ställa den i ditt rum med kameran.</p></div></div>`;
      document.body.appendChild(d); d.showModal();
      const close = () => { d.close(); };
      d.addEventListener("close", () => { d.remove(); if (from && from.focus) from.focus({ preventScroll: true }); });
      d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-m3d-close]")) close(); });
      const glb = new URL("assets/3d/" + h + ".glb", document.baseURI).href, json = new URL("assets/3d/" + h + ".json", document.baseURI).href;
      // .glb where the host serves it (the live site); the same model as glTF JSON elsewhere
      const src = fetch(glb, { method: "HEAD" }).then((r) => (r.ok ? glb : json), () => json);
      Promise.all([this.load(), src]).then(([, url]) => {
        const stage = $(".m3d-stage", d); if (!stage) return;
        stage.innerHTML = `<model-viewer src="${url}" alt="3D-modell av ${esc(p.name)}" camera-controls touch-action="pan-y" ${reduced() ? "" : "auto-rotate"} auto-rotate-delay="800" rotation-per-second="18deg" shadow-intensity="1" shadow-softness=".9" exposure="1.05" environment-image="neutral" interaction-prompt="none" camera-orbit="${m.wall ? "0deg 85deg 135%" : "30deg 72deg 135%"}" min-camera-orbit="auto auto 80%" max-camera-orbit="auto auto 220%" ar ar-modes="webxr scene-viewer quick-look" ar-placement="${m.wall ? "wall" : "floor"}"><button slot="ar-button" class="btn m3d-ar">${RQ.roomIco}Ställ i ditt rum</button></model-viewer>`;
        const mv = $("model-viewer", stage);
        mv.addEventListener("ar-status", () => {}, { once: true });
        setTimeout(() => { if (mv.canActivateAR) d.classList.add("can-ar"); }, 600);
      }).catch(() => { const w = $(".m3d-wait", d); if (w) w.textContent = "3D-visningen gick inte att ladda. Försök igen om en stund."; });
    },
  };
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-3d]"); if (b) RQ.p3d.open(b.dataset["3d"], b); });
  document.addEventListener("pointerover", (e) => { if (e.target.closest && e.target.closest("[data-3d]")) RQ.p3d.load(); }, { passive: true });

  /* before/after: the finger or the mouse takes hold anywhere in the picture (an iPhone only moves an invisible range by its
     small thumb). The range stays for the keyboard and screen readers and still says "input", so nothing else changes.
     Up and down still scrolls the page (touch-action: pan-y); a tap moves the line there. Answers a function that lets go */
  RQ.baDrag = (box, range) => {
    let id = null, x0 = 0, y0 = 0, on = false; range.style.pointerEvents = "none"; box.classList.add("ba-hold");
    const to = (e) => { const r = box.getBoundingClientRect(), v = String(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))) * 100)); if (v === range.value && box.classList.contains("ba-went")) return; box.classList.add("ba-went"); range.value = v; range.dispatchEvent(new Event("input", { bubbles: true })); };
    const down = (e) => { if (e.button || id !== null || e.target.closest("button,a")) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; on = e.pointerType !== "touch"; if (on) { e.preventDefault(); to(e); } try { box.setPointerCapture(id); } catch (x) { /* an old browser follows without it */ } };
    const move = (e) => { if (e.pointerId !== id) return; if (!on) { const dx = Math.abs(e.clientX - x0); if (dx < 5 || dx < Math.abs(e.clientY - y0)) return; on = true; } to(e); };
    const up = (e) => { if (e.pointerId !== id) return; if (!on && Math.hypot(e.clientX - x0, e.clientY - y0) < 8) to(e); id = null; on = false; };
    const off = (e) => { if (e.pointerId === id) { id = null; on = false; } }, no = (e) => e.preventDefault();
    const ev = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", off], ["dragstart", no]];
    ev.forEach(([n, f]) => box.addEventListener(n, f)); return () => ev.forEach(([n, f]) => box.removeEventListener(n, f));
  };

  RQ.mountBav = (root) => {
    const figs = $$(".bav", root), offs = [];
    figs.forEach((fig) => {
      const r = $(".ba-range", fig); if (!r) return;
      // before on the left, after on the right; a label steps aside while the line passes over it
      const st = $(".rh-stage", fig) || fig, lb = $(".ba-before", fig), la = $(".ba-now", fig), s0 = +r.value;
      const set = (v) => { fig.style.setProperty("--ba", v + "%"); const x = v / 100 * st.clientWidth;
        if (lb) lb.classList.toggle("off", x < lb.offsetLeft + lb.offsetWidth + 10); if (la) la.classList.toggle("off", x > la.offsetLeft - 10);
        // a product's name steps aside too while the line runs through it, so no name is ever shown cut in half
        const s0r = st.getBoundingClientRect(); $$(".rh-tag > span", fig).forEach((t) => { const tr = t.getBoundingClientRect(); if (tr.width) t.classList.toggle("off", x > tr.left - s0r.left - 6 && x < tr.right - s0r.left + 6); }); };
      set(s0);
      const onIn = () => { fig.classList.add("touched"); set(r.value); };
      r.addEventListener("input", onIn); offs.push(() => r.removeEventListener("input", onIn)); offs.push(RQ.baDrag(st, r));
      /* a product reached with the keyboard while it lies behind the line: the line steps back so it is seen */
      const onTag = (e) => { const t = e.target.closest(".rh-tag"); if (!t) return; const q = t.getBoundingClientRect(), s = st.getBoundingClientRect(); if (+r.value / 100 * s.width > q.left - s.left) { fig.classList.add("touched"); r.value = s0; set(s0); } };
      fig.addEventListener("focusin", onTag); offs.push(() => fig.removeEventListener("focusin", onTag));
      /* the picture after lies wholly behind the line at first, and a browser does not fetch a lazy picture it cannot see: it is
         asked for in good time, and the line waits for it, so the room never slides to a picture that is not there yet */
      const im = $(".ba-after img", fig), ready = () => new Promise((ok) => { if (!im || (im.complete && im.naturalWidth)) return ok(); setTimeout(ok, 4000); im.loading = "eager"; (im.decode ? im.decode() : Promise.resolve()).then(ok, ok); });
      if (im && "IntersectionObserver" in window) { const near = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; near.disconnect(); im.loading = "eager"; }, { rootMargin: "900px 0px" }); near.observe(fig); offs.push(() => near.disconnect()); } else if (im) im.loading = "eager";
      if (!reduced() && "IntersectionObserver" in window) {
        /* the sample room on the home page (founder, 27 nov): the room as it is, then the picture slides to the room with the things
           in it; a touch takes over at once. No dots in the picture before (founder, 27 dec): the products' own come with the slide */
        r.value = 100; set(100);
        const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); if (fig.classList.contains("touched")) return;
          const got = ready();
          setTimeout(async () => { await got; if (!fig.isConnected) return; if (fig.classList.contains("touched")) return; let t0 = 0; const ease = (k) => 1 - Math.pow(1 - k, 3);
            const run = (t) => { if (fig.classList.contains("touched")) return; if (!t0) t0 = t; const k = Math.min(1, (t - t0) / 1500), v = Math.round(100 + (s0 - 100) * ease(k)); r.value = v; set(v); if (k < 1) requestAnimationFrame(run); };
            requestAnimationFrame(run); }, 900); }, { threshold: 0.55 });
        io.observe(fig); offs.push(() => io.disconnect());
      }
    });
    return () => offs.forEach((f) => f());
  };
  RQ.voteTeaser = () => `<a class="vtz" href="#onska"><div class="vtz-sw" aria-hidden="true">${RQ.CANDIDATES.slice(0, 5).map((c) => c.img ? `<img src="${c.img}" alt="" loading="lazy">` : `<span style="background:${c.tone}"></span>`).join("")}</div><div><span class="eyebrow">Önska</span><h3>Vad ska vi ta in härnäst?</h3><p>Vi har inget eget lager, så vi kan lyssna först. Välj upp till tre saker.</p></div><span class="link">Rösta nu</span></a>`;
  RQ.toolStrip = () => `<nav class="tools-strip" aria-label="Verktyg"><span>Verktyg</span>
      <a class="chip" href="#mitt-rum">Mitt rum</a><a class="chip" href="#svep">Svep</a><a class="chip" href="#hitta-ratt">Hitta rätt</a><a class="chip" href="#looks">Looks</a><a class="chip" href="#studio">Alla verktyg</a></nav>`;

  /* ------------------------------------------------------------------ Upptäck */
  V.upptack = () => ({
    title: "Upptäck · RumIQ",
    html: `${RQ.head(RQ.crumbs([["Hem", "hem"], ["Upptäck"]]), "Upptäck", RQ.journey.html() ? "Gå in i rummen, svep fram din stil eller ta en färdig look. Allt går att handla där du står." : "Svep fram din stil eller ta en färdig look. Allt går att handla där du står.")}
      <section class="wrap up-top">${RQ.svepTeaser()}</section>
      ${RQ.journey.html()}
      ${RQ.LOOKS.length ? `<section class="sec"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">Looks</h2><p>Saker som hör ihop, med ett tryck.</p></div><a class="link" href="#looks">Alla looks</a></div><div class="looks-row">${RQ.looksNow().map(RQ.lookCard).join("")}</div></div></section>` : ""}
      <section class="wrap">${RQ.voteTeaser()}</section>
      <section class="sec"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">Magasin</h2><p>Korta texter om ljus, material, färg och vardag.</p></div><a class="link" href="#magasin">Alla artiklar</a></div><div class="mag-grid">${RQ.ARTICLES.slice(0, 3).map(RQ.magCard).join("")}</div></div></section>`,
    mount: (root) => RQ.journey.mount(root),
  });

  /* ------------------------------------------------------------------ colour and mood search */
  const MOOD = { __proto__: null,
    lugn: { styles: ["minimalistisk", "skandinavisk"], label: "lugnt" }, lugnt: "lugn", calm: "lugn",
    varm: { styles: ["mjuk", "klassisk"], warm: true, label: "varmt" }, varmt: "varm", warm: "varm", mysig: "varm", mysigt: "varm", ombonat: "varm", cosy: "varm", cozy: "varm",
    mjuk: { styles: ["mjuk"], cats: ["sovrum-komfort", "hem-inredning"], label: "mjukt" }, mjukt: "mjuk", soft: "mjuk",
    ljus: { light: true, cats: ["belysning-atmosfar"], label: "ljust" }, ljust: "ljus", bright: "ljus",
    naturlig: { mats: ["ek", "lin", "ull", "terrakotta", "korg", "keramik"], label: "naturligt" }, naturligt: "naturlig", natural: "naturlig",
    ordning: { needs: ["forvaring"], label: "ordning" }, städat: "ordning", tidy: "ordning",
  };
  const ROOMW = { __proto__: null, hall: "hall", hallen: "hall", hallway: "hall", kök: "kok", köket: "kok", kitchen: "kok", sovrum: "sovrum", sovrummet: "sovrum", bedroom: "sovrum", badrum: "badrum", badrummet: "badrum", bathroom: "badrum", vardagsrum: "vardagsrum", vardagsrummet: "vardagsrum", soffan: "vardagsrum", "living": "vardagsrum", kontor: "hemmakontor", hemmakontor: "hemmakontor", office: "hemmakontor", skrivbordet: "hemmakontor", balkong: "uteliv", balkongen: "uteliv", ute: "uteliv", balcony: "uteliv" };
  const lum = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  RQ.searchState = { tone: null, toneName: "" };
  RQ.flowSearch = (q) => {
    const st = RQ.searchState, words = S.norm(q || "").split(/[^a-zåäö]+/).filter(Boolean);
    const moods = [], rooms = [];
    words.forEach((w) => { let m = MOOD[w]; if (typeof m === "string") m = MOOD[m]; if (m && !moods.includes(m)) moods.push(m); if (ROOMW[w] && !rooms.includes(ROOMW[w])) rooms.push(ROOMW[w]); });
    const plain = q ? S.list({ query: q }) : [];
    if (!st.tone && (plain.length || (!moods.length && !rooms.length))) return null;
    let list = plain.length ? plain : RQ.PRODUCTS.slice();
    if (!plain.length && (moods.length || rooms.length)) {
      const score = (p) => { let s = 0;
        rooms.forEach((r) => { if (p.rooms.includes(r)) s += 3; });
        moods.forEach((m) => { (m.styles || []).forEach((x) => p.styles.includes(x) && (s += 1.2)); (m.cats || []).forEach((c) => p.cat === c && (s += 1.5)); (m.needs || []).forEach((n) => p.needs.includes(n) && (s += 1.5)); (m.mats || []).forEach((c) => p.care.includes(c) && (s += 1)); if (m.warm) { const c = hex2rgb(p.tone[0]); s += (c[0] - c[2]) / 90; } if (m.light) s += lum(hex2rgb(p.tone[0])) / 200; });
        return s; };
      list = list.map((p) => [p, score(p)]).filter((x) => x[1] > 0.9).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    }
    if (st.tone) list = list.map((p) => [p, toneDist(p, st.tone)]).sort((a, b) => a[1] - b[1]).filter((x, k) => x[1] < 95 || k < 4).map((x) => x[0]);
    const terms = [...rooms.map((r) => RQ.roomById(r).name.toLowerCase()), ...moods.map((m) => m.label)];
    if (st.tone) terms.push(st.toneName.toLowerCase());
    /* a room colour is chosen: the card shows the variant that lies closest to it */
    const vOf = (p) => { if (!st.tone || !S.several(p) || !S.dot(p, 0)) return null; const d = S.variantsOf(p).map((v, i) => (v.soldOut ? Infinity : dist(hex2rgb(S.dot(p, i)), st.tone))), i = d.indexOf(Math.min(...d)); return i > 0 ? i : null; };
    return { list, vOf, note: terms.length ? `<span>Tolkat som:</span> ${terms.map((t) => `<span>${esc(t)}</span>`).join(" · ")}. <span>Färg och känsla tolkas med enkla regler.</span>` : "" };
  };
  RQ.toneChips = () => {
    const st = RQ.searchState, R = RQ.room, pal = R && R.has() && R.get().pal ? R.get().pal.slice(0, 5) : [];
    const chip = (hex, name, extra = "") => { const rgb = typeof hex === "string" ? hex2rgb(hex) : hex, on = st.tone && dist(st.tone, rgb) < 1; return `<button type="button" class="chip tone${on ? " on" : ""}" data-tone="${rgb.join(",")}" data-tone-name="${esc(name)}" aria-pressed="${!!on}"${extra}><i style="background:rgb(${rgb.join(",")})"></i>${esc(name)}</button>`; };
    const toRgb = (c) => hex2rgb(c.hex || c);
    return `<div class="tone-row"><p class="eyebrow">Sök på färg</p><div class="chips">${RQ.TONES.map((t) => chip(t.hex, t.name)).join("")}</div>
      ${pal.length ? `<p class="eyebrow" style="margin-top:1rem">Färger från mitt rum</p><div class="chips">${pal.map((c, k, all) => chip(toRgb(c), RQ.toneNames(all.map((x) => x.hex || x))[k], ' data-room-tone')).join("")}</div>` : ""}</div>`;
  };
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tone]");
    if (t) { const rgb = t.dataset.tone.split(",").map(Number), st = RQ.searchState; if (st.tone && dist(st.tone, rgb) < 1) { st.tone = null; st.toneName = ""; } else { st.tone = rgb; st.toneName = t.dataset.toneName; } RQ.doSearch && RQ.doSearch(); return; }
    const r = e.target.closest("[data-tone-room]");
    if (r) { const R = RQ.room; if (R && R.has() && R.get().pal && R.get().pal.length) { const c = R.get().pal[0]; RQ.searchState.tone = hex2rgb(c.hex || c); RQ.searchState.toneName = RQ.toneName(c.hex || c); } setTimeout(() => RQ.doSearch && RQ.doSearch(), 80); }
  }, true);

  /* ------------------------------------------------------------------ header compaction */
  const nav = $("#nav");
  const compact = () => nav && nav.classList.toggle("compact", scrollY > 40);
  addEventListener("scroll", compact, { passive: true }); compact();
})();
