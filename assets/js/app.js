/* RumIQ app: shell, router and shop pages. Plain JavaScript, no build step.
   Routes are plain hash names (#butik, #produkt-<handle>) so links work everywhere,
   including the preview, and a page can be bookmarked. */
(function () {
  const RQ = window.RQ, S = RQ.shop;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const kr = S.kr;
  RQ.$ = $; RQ.$$ = $$; RQ.esc = esc;
  /* a date in the language of the page, in an element of its own: the words around it can then be translated whatever the date is */
  RQ.day = (at, o) => { let t = ""; try { const d = new Date(at); if (!isNaN(d)) t = d.toLocaleString(window.RQ_LANG === "en" ? "en-GB" : "sv-SE", o || { day: "numeric", month: "long" }); } catch (e) {} return t ? `<span translate="no">${esc(t)}</span>` : ""; };
  RQ.ld = (o) => JSON.stringify(o).replace(/</g, "\\u003c"); /* data inside a script tag: a name with a tag in it stays a name */
  /* a picture drawn smaller in a canvas. Firefox and Safari leave points out when it goes under half its size, and it turns grainy;
     taken in halves every point counts and it comes out the same in every browser. Same words as drawImage, the canvas first */
  RQ.draw = (cx, im, ...a) => {
    let [sx, sy, sw, sh, dx, dy, dw, dh] = a.length > 4 ? a : [0, 0, im.naturalWidth || im.width, im.naturalHeight || im.height, ...a], s = im;
    for (let i = Math.ceil(Math.log2(Math.max(sw / dw, sh / dh)) - 0.01) - 1; i > 0; i--) {
      const w = Math.min(Math.ceil(sw), Math.round(dw * 2 ** i)), h = Math.min(Math.ceil(sh), Math.round(dh * 2 ** i)); if ((w >= sw && h >= sh) || w * h > 12e6) continue; /* an iPhone's canvas holds 16 million points */
      const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(s, sx, sy, sw, sh, 0, 0, w, h); if (s !== im) s.width = 0; s = c; sx = sy = 0; sw = w; sh = h;
    }
    cx.drawImage(s, sx, sy, sw, sh, dx, dy, dw, dh); if (s !== im) s.width = 0;
  };
  RQ.DAY_Y = { day: "numeric", month: "long", year: "numeric" };

  /* ---------------------------------------------------------------- icons */
  const I = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/></svg>',
    room: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-4 4 3 3-2 6 4"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    palette: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4V5z"/></svg>',
    grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S10 9 12 9c2 0 6-.5 6-1.5S14 5 12 9z"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/></svg>',
    compass: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
    upload: '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4 15v4h16v-4"/></svg>',
  };
  RQ.I = I;

  /* ---------------------------------------------------------------- small UI */
  let toastT;
  // the toast rises at the bottom, just above whatever bar is there (buy bar, the cart's footer), never over the header
  const toastLift = () => {
    const H = innerHeight; let top = H;
    (document.elementsFromPoint ? [...document.elementsFromPoint(innerWidth / 2, H - 6), ...document.elementsFromPoint(innerWidth / 2, H - 30)] : []).forEach((el) => {
      for (let n = el; n && n !== document.body && n.id !== "toast"; n = n.parentElement) {
        const pos = getComputedStyle(n).position; if (pos !== "fixed" && pos !== "sticky") continue;
        const bar = n.id === "cart" ? n.querySelector("footer") : n, r = bar ? bar.getBoundingClientRect() : null;
        if (r && r.height && r.height < H * 0.5 && r.bottom > H - 40) top = Math.min(top, r.top);
        break;
      }
    });
    /* bars that float at the bottom (Skapa bilden in Placera och skapa): the toast goes above them too (QA) */
    document.querySelectorAll("[data-toast-above]").forEach((b) => { if (!b.offsetHeight || getComputedStyle(b).position !== "fixed" || getComputedStyle(b).visibility === "hidden" || (b.id === "cookie" && !b.classList.contains("show"))) return; const r = b.getBoundingClientRect(); if (r.top > H * 0.5) top = Math.min(top, r.top); });
    return Math.max(0, Math.round(H - top));
  };
  /* where the toast goes: above the bars at the bottom, unless that covers what the customer needs next: the control just used
     and the card, form or sheet it sits in, or any form field. Then: the space above an open sheet, just under the header, or (on
     a wide screen) a bottom corner. An open sheet or drawer at the side keeps the toast beside it. Mitt rum places its own (CSS). */
  let toastBy = null, toastByAt = 0;
  const by = (e) => { toastBy = e.target; toastByAt = Date.now(); };
  document.addEventListener("pointerdown", by, true); document.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") by(e); }, true);
  /* After a tap or a click no keyboard ring is drawn, also not on a button the page focuses itself (the menu's close button, the
     cart's button again when the cart closes): Safari on iOS draws one there, round or square (D9, X10). A key that moves the focus
     (Tab, the arrows, Escape, Enter or Space outside a text field) brings the rings back at once. */
  const INPUT = document.documentElement;
  const ptr = () => { INPUT.dataset.input = "pointer"; };
  // a tap or click in any form (also taps a test service fakes): pointer, mouse and touch events, and a click that came from a pointer
  ["pointerdown", "mousedown", "touchstart"].forEach((t) => document.addEventListener(t, ptr, { capture: true, passive: true }));
  /* What a link hands over to the next page (the print for the wall, the order number, the tab or the room in Min profil) is noted here,
     on the window and before every other click handler: on phones, and with reduced motion, the next page is drawn inside the
     same click, so a later listener was too late and the page opened without it (28 dec). */
  const HAND = [["a[data-tv-take]", "tvTake", "rumiq-tavla-ta"], ["[data-hem-jump]", "hemJump", "rumiq-hem-jump"], ["a[data-hem-open]", "hemOpen", "rumiq-hem-open"], ["a[data-track]", "track", "rumiq-prefill"], ["a[data-wd]", "wd", "rumiq-prefill"], ["a[data-fault]", "fault", "rumiq-fel"]];
  window.addEventListener("click", (e) => { const T = e.target; if (!T || !T.closest) return;
    HAND.forEach(([sel, name, key]) => { const a = T.closest(sel); if (a && !(name === "hemOpen" && a.closest(".mh"))) RQ.ss.set(key, a.dataset[name]); }); }, true);
  document.addEventListener("click", (e) => { if (e.detail > 0 || e.pointerType) ptr(); }, true);
  if (matchMedia("(pointer:coarse)").matches) ptr(); // a touch screen starts without rings; a key that moves the focus brings them
  document.addEventListener("keydown", (e) => { const typing = e.target.matches && e.target.matches("input,textarea,select,[contenteditable]");
    if (/^(Tab|Arrow|Escape|Home|End|Page)/.test(e.key) || ((e.key === "Enter" || e.key === " ") && !typing)) delete INPUT.dataset.input; }, true);
  const FIELD = "input:not([type=hidden]),select,textarea,form button";
  const NEED = "a,button,input,select,textarea,label,summary,[role=button],[role=radio],h1,h2,h3,h4,figcaption,.ct,.price,.sh-price";
  const KEEP = ".lk, .lp-buy, .pinfo .priceline, .buy-alt"; // read right after adding (the product page's Leveranskoll and its price with Prova i Mitt rum, a look's buy block with Visa varukorgen): never under the toast
  /* a long sheet keeps its close button in reach while it scrolls (audit 3 dec) */
  document.addEventListener("scroll", (e) => { const el = e.target; if (!el || !el.classList || !(el.classList.contains("sheet-in") || el.classList.contains("sheet-card"))) return;
    const x = [...el.querySelectorAll(".sheet-x")].find((b) => b.parentElement === el || b.parentElement.parentElement === el); if (x) x.style.transform = el.scrollTop > 0 ? `translateY(${el.scrollTop}px)` : ""; }, true);
  const toastPlace = (t) => {
    ["top", "bottom", "left", "right"].forEach((k) => t.style.removeProperty(k));
    if (document.getElementById("rmStage")) return;
    const W = innerWidth, H = innerHeight, tw = t.offsetWidth, th = t.offsetHeight, m = 12;
    const panelEl = $$(".sheet.open .sheet-in, .sheet.open .sheet-card, #cart.open").find((e) => e.getBoundingClientRect().height), panel = panelEl ? panelEl.getBoundingClientRect() : null;
    const side = panel && panel.left > W * 0.3 && panel.top < H * 0.2 ? panel.left : W; // free width left of a side panel
    const trig = toastBy && Date.now() - toastByAt < 4000 && document.contains(toastBy) ? toastBy : null;
    const zone = panelEl || (trig && [".card", ".sh-act", "form", ".look", "li"].map((q) => trig.closest(q)).find((z) => z && z.getBoundingClientRect().height < H * 0.7)) || null;
    const tr = trig && trig.getBoundingClientRect(), band = tr ? [tr.top - 40, tr.bottom + 170] : null; // the control just used and what comes right after it
    if (panelEl && panelEl.id === "cart" && panel.width >= W * 0.95 && !S.cartLines().length) { t.style.top = Math.round(panel.top + 72) + "px"; t.style.bottom = "auto"; return; }
    const nav = $("#nav"), navB = nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
    const cx = (side - tw) / 2, bottomY = H - toastLift() - m - 2 - th;
    const spots = [[cx, bottomY]];
    if (panel && side === W && panel.top > th * 0.6) spots.push([cx, Math.max(6, Math.min((panel.top - th) / 2, panel.top - th - 6))]); // above a sheet from below, over the dimmed page
    if (W >= 1000) spots.push([24, bottomY], [side - tw - 24, bottomY]); // a wide screen (also a tablet on its side, 1024): a bottom corner before the top
    if (!panel) spots.push([cx, navB + m]);
    const hits = ([x, y]) => { let n = 0;
      for (const fx of [0.06, 0.5, 0.94]) for (const fy of [0.15, 0.85]) {
        const py = y + th * fy, el = (document.elementsFromPoint(x + tw * fx, py) || []).find((e) => e !== t && !t.contains(e));
        if (!el || el.closest(".sheet-scrim")) continue;
        const need = el.closest(NEED);
        if ((trig && (el === trig || trig.contains(el))) || el.closest(FIELD) || el.closest(KEEP) || (need && ((zone && zone.contains(el)) || (band && !panelEl && py > band[0] && py < band[1])))) n++; }
      // what must stay readable is kept clear by its whole box, with a little air (a sampled point can miss a corner)
      if (!panelEl) $$(KEEP).forEach((k) => { const r = k.getBoundingClientRect(); if (r.height && x < r.right + 8 && x + tw > r.left - 8 && y < r.bottom + 8 && y + th > r.top - 8) n += 3; });
      return n; };
    let best = spots[0], bn = Infinity;
    for (const sp of spots) { if (sp[1] < 0 || sp[1] + th > H || sp[0] < 0) continue; const n = hits(sp); if (n < bn) { best = sp; bn = n; } if (!n) break; }
    if (best === spots[0] && side === W) return; // the usual place: the stylesheet's own centring and safe-area margin
    t.style.top = Math.round(best[1]) + "px"; t.style.bottom = "auto"; t.style.left = Math.round(best[0]) + "px"; t.style.right = "auto";
  };
  // the toast is a flex row: everything before the trailing link or button becomes ONE text item,
  // so a message built from several spans never falls apart into columns
  const toastText = (t) => {
    const nodes = [...t.childNodes]; let end = nodes.length;
    while (end > 0) { const n = nodes[end - 1]; if (n.nodeType === 3 && !n.textContent.trim()) { end--; continue; } if (n.nodeType === 1 && /^(A|BUTTON)$/.test(n.tagName)) { end--; continue; } break; }
    const text = nodes.slice(0, end); if (text.length < 2) return;
    const box = document.createElement("span"); text.forEach((n) => box.appendChild(n)); t.insertBefore(box, t.firstChild);
  };
  RQ.toast = (html, ms) => {
    const t = $("#toast"); t._at = Date.now(); t.innerHTML = html; toastText(t); t.style.setProperty("--toast-lift", toastLift() + "px"); toastPlace(t); t.classList.add("show");
    // a toast with a link stays 6 s, and waits while the pointer or the focus is on it (2.2.1)
    const wait = ms || (/<a |<button/.test(html) ? 6000 : 3600), hide = () => { if (t.matches(":focus-within") || (matchMedia("(hover: hover)").matches && t.matches(":hover"))) toastT = setTimeout(hide, 1500); else t.classList.remove("show"); }; /* a touch screen keeps no real hover: a tap left there must not hold the toast up (QA) */
    clearTimeout(toastT); toastT = setTimeout(hide, wait);
  };
  /* the row under the name: a dot for each colour, or how many sizes there are; at: the variant the card shows (a colour that was filtered or searched for) */
  const swatches = (p, at) => {
    const n = (p.variants || []).length; if (n < 2) return "";
    const own = at != null ? `<span class="sw-n">${esc(p.variants[at])}</span>` : "", dots = [...new Set(p.variants.map((_, i) => S.dot(p, i)).filter(Boolean))];
    if (S.kind(p) === "storlek") return own || `<span class="sw-n">${n} storlekar</span>`;
    if (dots.length < 2) return own || (S.kind(p) === "farg" ? `<span class="sw-n">${n} färger</span>` : `<span class="sw-n">${n} varianter</span>`);
    const now = at != null ? S.dot(p, at) : "";
    return `<span class="swatches" role="img" aria-label="${n} ${S.kind(p) === "farg" ? "färger" : "varianter"}">${dots.slice(0, 7).map((c) => `<i style="background:${c}"${c === now ? ' class="on"' : ""}></i>`).join("")}</span>${dots.length > 7 && !own ? `<span class="sw-n">+${dots.length - 7}</span>` : ""}${own}`;
  };
  const plus = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  RQ.plus = plus;
  const roomIco = '<svg viewBox="0 0 24 24"><path d="M3.5 20V10l8.5-6 8.5 6v10"/><path d="M9 20v-5.5h6V20"/></svg>';
  RQ.roomIco = roomIco;
  /* first: "eager" or "high" for the cards at the top of a list (the pictures a visitor sees first are fetched at once, "high" with priority) */
  /* does the product belong in the customer's room? (a room of unknown type takes everything; a cutting board never lands on the living-room table) */
  RQ.suits = (p) => { const r = RQ.room && RQ.room.get(), t = r && r.type; return !t || p.rooms.includes(t); };
  // a card is the product, always its own photo (the founder's decision: the room lives in Mitt rum, not on the cards)
  // why (svep2): a short true reason under the name, from RQ.why (svep.js), on lists made for you
  /* v: the variant the card is about (the colour someone filtered or searched for): its own picture, price and address */
  RQ.card = (p, first, why, v) => {
    const at = v != null && v !== "" && S.several(p) && p.variants[+v] && (+v > 0 || S.kind(p) === "storlek") ? +v : null, vv = at != null ? S.variantsOf(p)[at] : null, vg = vv ? RQ.varPic(p, at) : null, to = RQ.pHref(p, at);
    const print = !vg && RQ.isPrint && RQ.isPrint(p);
    const load = first === "high" ? 'fetchpriority="high"' : first === "eager" ? 'loading="eager"' : 'loading="lazy"';
    const photo = vg ? `<img class="fade${vg.cut ? " cutph" : ""}" src="${vg.thumb}"${vg.set ? ` srcset="${vg.set}" sizes="(max-width:640px) 50vw, (max-width:1100px) 33vw, 25vw"` : ""} alt="${esc(p.name)}, ${esc(vv.title)}" ${load} decoding="async" width="600" height="750">` : print ? `<img class="fade cutph" src="${RQ.cut(p)}" alt="${esc(p.name)}" ${first ? 'loading="eager"' : 'loading="lazy"'} decoding="async" width="461" height="600">`
      : `<img class="fade" src="${RQ.img(p, 600)}" srcset="${RQ.img(p, 600)} 600w, ${RQ.img(p, 900)} 900w" sizes="(max-width:640px) 50vw, (max-width:1100px) 33vw, 25vw" alt="${esc(p.name)}" ${first === "high" ? 'fetchpriority="high"' : first === "eager" ? 'loading="eager"' : 'loading="lazy"'} decoding="async" width="600" height="750">`;
    // three tab stops per card, in reading order: heart, Lägg till, the name. Snabbtitt is a mouse shortcut (the product page has it), so it stays out of the tab order.
    // No room button on a card: the card is the product; the way into the Studio is Prova i Mitt rum on the product page and in Snabbtitt
    const ph = `${photo}<img class="hov fade" data-src="${print || vg ? RQ.img(p, 600) : !RQ.CATALOG || p.detail ? `assets/img/d/${p.handle}-600.webp` : p.pics > 1 ? `assets/img/p/${p.handle}-b2-600.webp` : RQ.cut(p)}" alt="" decoding="async" width="600" height="750" data-gone>`;
    return `
    <article class="card" style="--tone:${p.tone[0]}22">
      <a class="ph" href="${to}" tabindex="-1" aria-hidden="true">${ph}${S.isSoldOut(p) ? '<span class="tag-sale tag-out">Slut just nu</span>' : (vv && p.vinfo ? vv.was > vv.price : p.was > p.price) ? '<span class="tag-sale">Rea</span>' : ""}</a>
      <button class="iconbtn fav" type="button" data-wish="${p.handle}" aria-pressed="${S.isWished(p.handle)}" aria-label="Spara ${esc(p.name)}">${I.heart}</button>
      <button class="qv" type="button" data-sheet="${p.handle}" tabindex="-1" aria-label="Snabbtitt på ${esc(p.name)}"><svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg><span>Snabbtitt</span></button>
      ${S.isSoldOut(p) ? "" : `<button class="qadd" type="button" data-add="${at != null ? vv.id : S.vid(p.handle)}"${at != null ? ` data-at="${at}"` : ""} aria-label="Lägg till ${esc(p.name)} i varukorgen">${plus}<span>Lägg till</span></button>`}
      <div class="ct"><h3><a href="${to}">${esc(p.name)}</a></h3>${RQ.priceHtml(p, "card", vv && p.vinfo ? vv : null)}</div>
      <p class="sub">${swatches(p, at)}</p>${why ? `<p class="card-why">${esc(why)}</p>` : ""}
    </article>`;
  };
  /* vOf: which variant each card is about (a colour filter, a search for "grön kudde") */
  RQ.grid = (list, cls = "", top = false, why = null, mix = null, vOf = null) => (list.length ? `<div class="grid ${cls}">${list.map((p, i) => RQ.card(p, top && i < 2 ? "high" : top && i < 4 ? "eager" : "", why ? why(p) : "", vOf ? vOf(p) : null) + ((mix && mix[i + 1]) || "")).join("")}</div>` : `<div class="empty"><h3>Inga produkter här än</h3><p>Sortimentet växer. Titta in igen snart, eller se allt vi har just nu.</p><a class="btn ghost" href="#butik">Alla produkter</a></div>`);
  /* A long list comes in portions: 36 cards first (full rows of two, three and four), more on a tap. A real range is hundreds of things; all of
     them at once made the shop 120 screens long, with 1 200 pictures, and the footer out of reach on a phone (1 jan 2027).
     o.key: the list's name, so Back from a product shows as many as before. o.tail: what follows the last card. o.card: a card of its own. */
  const PAGE = 36, LEFT = 7, MORE = new Map(); let moreId = 0;
  const shownMem = () => { try { const v = JSON.parse(RQ.ss.get("rumiq-more") || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
  const shownSet = (key, n) => { if (!key) return; const m = shownMem(); if (n) m[key] = n; else if (key in m) delete m[key]; else return; RQ.ss.set("rumiq-more", JSON.stringify(m)); };
  const moreCard = (o, p) => (o.card ? o.card(p) : RQ.card(p, "", o.why ? o.why(p) : "", o.vOf ? o.vOf(p) : null));
  const moreSay = (n, all) => `Du har sett ${n} av ${nProd(all)}.`;
  const upTo = (n, all) => (all - n < LEFT ? all : n); /* never a button for two things */
  RQ.gridMore = (list, o = {}) => {
    const all = list.length, step = o.step || PAGE, was = o.key && RQ.returning ? +shownMem()[o.key] || 0 : 0, n = upTo(Math.min(Math.max(step, was), all), all);
    if (o.key && !RQ.returning) shownSet(o.key, 0);
    const some = list.slice(0, n), grid = o.card ? `<div class="grid ${o.cls || ""}">${some.map(o.card).join("")}</div>` : RQ.grid(some, o.cls || "", !!o.top, o.why || null, o.mix || null, o.vOf || null);
    if (n >= all) return grid + (o.tail || "");
    const id = ++moreId; MORE.set(id, { list, n, step, o }); if (MORE.size > 6) MORE.delete(MORE.keys().next().value);
    return `${grid}<div class="more"><p role="status">${moreSay(n, all)}</p><span class="more-bar" aria-hidden="true"><i style="width:${(n / all) * 100}%"></i></span><button class="btn ghost" type="button" data-more="${id}">Visa fler</button></div>`;
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-more]"), m = b && MORE.get(+b.dataset.more), row = m && b.closest(".more"), grid = row && row.previousElementSibling; if (!grid) return;
    const all = m.list.length, from = m.n, at = grid.querySelectorAll(".card").length, box = row.parentElement; m.n = upTo(Math.min(from + m.step, all), all);
    grid.insertAdjacentHTML("beforeend", m.list.slice(from, m.n).map((p) => moreCard(m.o, p)).join("")); shownSet(m.o.key, m.n);
    if (m.n >= all) row.outerHTML = m.o.tail || ""; else { row.querySelector("p").textContent = moreSay(m.n, all); row.querySelector("i").style.width = (m.n / all) * 100 + "%"; }
    if (RQ.markImages) RQ.markImages(box); RQ.watch(box); if (m.o.after) m.o.after();
    if (!e.detail) { const a = grid.querySelectorAll(".card")[at], l = a && a.querySelector(".ct a, a"); if (l) l.focus({ preventScroll: true }); } /* with the keyboard: on to the first new card */
  });
  const crumbs = (items) => `<nav aria-label="Brödsmulor"><ol class="crumbs">${items.map(([t, h], i) => `<li>${h ? `<a href="#${h}">${esc(t)}</a>` : i === items.length - 1 ? `<span aria-current="page">${esc(t)}</span>` : esc(t)}</li>`).join("")}</ol></nav>`;
  RQ.crumbs = crumbs;
  const head = (kicker, title, lead, extra = "") => `<header class="page-head wrap">${kicker}<h1 class="h1">${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}${extra}</header>`;
  RQ.head = head;
  /* Login (founder 28 nov): Mitt rum and what is kept there need an account (it follows you between phone and computer);
     the shop, Svep, Mitt rum with your own photo, hearts and the checkout are open to everyone (founder 22 dec); what a guest
     keeps lies in this browser and follows along when they sign in.
     RQ.needLogin(why): signed in, true; else it remembers where you were, opens the login page, and false. gated(route, why, view): a page that needs an account shows the login page at its own address. */
  RQ.needLogin = (why) => { if (S.customer()) return true; const here = RQ.currentRoute ? RQ.currentRoute() || "" : "";
    RQ.ss.set("rumiq-after-login", "#" + here); RQ.ss.set("rumiq-login-why", why || ""); RQ.go("logga-in"); return false; };
  const gated = (route, why, view) => () => { if (S.customer()) return view(); RQ.ss.set("rumiq-after-login", "#" + route); RQ.ss.set("rumiq-login-why", why); return V.login(why); };
  /* Måtthjälpen (matt.js) helps with these; the product page links there */
  const sizeText = (p) => `${p.name || ""} ${p.en || ""}`.toLowerCase();
  RQ.sizeKinds = {
    matta: (p) => /matta|\brug\b/.test(sizeText(p)) && !/dörrmatta|doormat/.test(sizeText(p)), gardiner: (p) => /gardin|curtain/.test(sizeText(p)),
    tavla: (p) => /affisch|tavla|poster|\bprint\b|canvas/.test(sizeText(p)) && !/hylla|shelf/.test(sizeText(p)), duk: (p) => /\bduk\b|bordsduk|tablecloth/.test(sizeText(p)), lopare: (p) => /löpare|runner/.test(sizeText(p)) && !/matta|\brug\b/.test(sizeText(p)),
  };
  RQ.packOf = (p) => { const m = /(\d+)\s*[‑–-]?\s*pack\b/i.exec(p.name || ""); return m ? Math.max(1, +m[1]) : 1; }; // "2‑pack": two panels in one
  RQ.sizeKind = (p) => { const k = Object.keys(RQ.sizeKinds).find((x) => RQ.sizeKinds[x](p)); return k === "lopare" ? "duk" : k || null; };
  /* evaluation 27 nov, "Mått som man ser": the product drawn to scale beside something everyone knows. Small things beside an
     A4 sheet, tall things beside a person (170 cm), a rug from above beside a three-seat sofa (200 × 90 cm). */
  /* Lanseringskoll 3: the thing itself (its cut-out) when it stands or hangs, otherwise its shape in its own colour, with the
     measurements written on it. RQ.sizeDress puts the cut-out in once it is loaded and has the same proportions as the measurements */
  const FIG = {
    person: '<path d="M22.5 0c5 0 8.6 4.6 8.6 11 0 5-2 9.300-4.700 11.200v3.300c0 2 1.400 2.900 6.600 4.700 6 2 8 5.800 8.400 12.800l1.800 35.500c.2 4-4 4.400-4.500.6L35.900 52l-1.300 36-.5 75c0 5.600-9 6.200-9.100.4L23.400 100h-1.800L20 163.400c-.1 5.800-9.100 5.200-9.100-.4l-.5-75L9.100 52 6.300 79.100c-.5 3.800-4.700 3.400-4.500-.6L3.600 43c.4-7 2.400-10.800 8.400-12.800 5.200-1.800 6.600-2.700 6.600-4.700v-3.300C15.900 20.300 13.900 16 13.900 11c0-6.400 3.600-11 8.600-11z"/>',
    sofa: '<rect width="200" height="90" rx="9"/><path class="szf-l" d="M22 88V24h156v64M22 24L6 4M178 24l16-20M74 24v64M126 24v64"/>',
    a4: '<rect width="21" height="29.7" rx=".5"/><path class="szf-l" d="M4 7h13M4 11h13M4 15h13M4 19h8"/>',
  };
  RQ.sizeFig = (p, vi) => {
    const z = p.size, H = z && (z.h || z.d); if (!z || !z.w || !H) return "";
    const flat = !z.h, W = flat ? Math.max(z.w, z.d) : z.w, h = flat ? Math.min(z.w, z.d) : z.h, big = Math.max(W, h) > 90, round = S.round(p, z), tone = (p.tone || [])[vi || 0] || (p.tone || [])[0] || "#D8C6A8";
    const ref = flat && big ? { w: 200, h: 90, name: "en soffa, 200 × 90 cm", k: "sofa" } : big ? { w: 45, h: 170, name: "en person, 170 cm", k: "person" } : { w: 21, h: 29.7, name: "ett A4-papper", k: "a4" };
    const k = Math.min(170 / Math.max(h, ref.h), 224 / (W + ref.w)), n = (x) => +x.toFixed(1), x0 = 22, top = 4, pw = n(W * k), ph = n(h * k), rw = n(ref.w * k), rh = n(ref.h * k), base = n(top + Math.max(ph, rh)), rx = n(x0 + pw + 24), vw = Math.ceil(rx + rw + 2), vh = Math.ceil(base + 24), y = n(base - ph), cut = !flat && !(p.variants && vi > 0) ? RQ.cut(p) : "";
    const shape = round ? `<ellipse class="szf-p" cx="${n(x0 + pw / 2)}" cy="${n(y + ph / 2)}" rx="${n(pw / 2)}" ry="${n(ph / 2)}" fill="${esc(tone)}"/>` : `<rect class="szf-p" x="${x0}" y="${y}" width="${pw}" height="${ph}" rx="2.5" fill="${esc(tone)}"/>`;
    const says = round ? `${W} cm i diameter` : S.mt(z);
    return `<figure class="szf"${cut ? ` data-cut="${cut}" data-asp="${n(W / h * 100)}"` : ""}><svg viewBox="0 0 ${vw} ${vh}" width="${Math.round(vw * 1.2)}" height="${Math.round(vh * 1.2)}" role="img" aria-label="${esc(p.name)}, ${says}, i samma skala som ${ref.name}">
      ${shape}<image class="szf-i" x="${x0}" y="${y}" width="${pw}" height="${ph}" preserveAspectRatio="xMidYMax meet"/><g class="szf-r" transform="translate(${rx},${n(base - rh)}) scale(${+k.toFixed(4)})">${FIG[ref.k]}</g>
      <path class="szf-m" d="M${x0} ${n(base + 7)}h${pw}M${x0} ${n(base + 4)}v6M${n(x0 + pw)} ${n(base + 4)}v6${round ? "" : `M${x0 - 7} ${y}v${ph}M${x0 - 10} ${y}h6M${x0 - 10} ${base}h6`}"/><text x="${n(x0 + pw / 2)}" y="${n(base + 21)}" text-anchor="middle">${W} cm</text>${round ? "" : `<text transform="translate(${x0 - 12},${n(y + ph / 2)}) rotate(-90)" text-anchor="middle">${h} cm</text>`}</svg>
      <figcaption><span><i class="szf-k" style="background:${esc(tone)}"></i>${esc(p.name)}</span><span><i class="szf-k r"></i>${flat ? "Sett ovanifrån, bredvid" : "Bredvid"} ${ref.name}</span></figcaption></figure>`;
  };
  RQ.sizeDress = (root) => { const f = $(".szf[data-cut]", root); if (!f) return; const im = new Image(); im.onload = () => { const a = im.naturalWidth / im.naturalHeight / (+f.dataset.asp / 100); if (a < 0.72 || a > 1.4) return; $(".szf-i", f).setAttribute("href", f.dataset.cut); f.classList.add("cut"); }; im.src = f.dataset.cut; };

  /* what customers think: only with real numbers from the shop's review app (rumiq/produkter.md), and only once RQ_CONFIG.reviewsVerified says that they come from people who bought it */
  RQ.rating = (p) => { const r = p.rating; return (window.RQ_CONFIG || {}).reviewsVerified && r && r.n > 0 && r.v > 0 && r.v <= 5 ? r : null; };
  const tal = (v) => (+v).toFixed(1).replace(".", window.RQ_LANG === "en" ? "." : ",");
  const stars = (v) => `<span class="stars" style="--v:${Math.round(v / 5 * 1000) / 10}%" aria-hidden="true"><i>★★★★★</i><i>★★★★★</i></span>`;

  /* ---------------------------------------------------------------- views */
  const V = (RQ.views = {});

  /* ---- in-place filters for a product list: category, room, price span and colour family ---- */
  const SPANS = [["0-300", "Under 300 kr", 0, 300], ["300-600", "300–600 kr", 300, 600], ["600-1000", "600–1 000 kr", 600, 1000], ["1000-", "Över 1 000 kr", 1000, Infinity]];
  const FAMS = [["vit", "Vit", "#F2F0EC"], ["beige", "Beige", "#D8C6A8"], ["brun", "Brun", "#B88A5A"], ["terrakotta", "Terrakotta", "#B8714A"], ["gron", "Grön", "#A9B39A"], ["gra", "Grå", "#9E9890"], ["svart", "Svart", "#3A3936"]];
  /* a product's colour families, read from its two tones (hue, saturation, lightness) */
  const famOf = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0, hue = !d ? 0 : ((mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
    if (l < 0.32) return "svart"; if (sat < 0.1) return l > 0.86 ? "vit" : "gra"; if (l > 0.86) return "vit";
    if (hue >= 60 && hue <= 170) return "gron"; if (hue < 26 && sat > 0.3) return "terrakotta"; return l > 0.72 ? "beige" : "brun";
  };
  const famSeen = new Map(), famOnce = (hex) => { if (!famSeen.has(hex)) famSeen.set(hex, famOf(hex)); return famSeen.get(hex); };
  /* a colour that is sold out is not something the thing "comes in" when you look for that colour */
  RQ.colours = (p) => { const vs = S.several(p) && S.dot(p, 0) && p.tone.length >= p.variants.length && !S.isSoldOut(p) ? S.variantsOf(p) : []; return [...new Set((p.tone || []).filter((_, i) => !vs[i] || !vs[i].soldOut).map(famOnce))]; };
  RQ.isTone = (p, fams) => !!(p.tone || [])[0] && fams.includes(famOnce(p.tone[0])); /* its main colour */
  /* the variant to show when these colour families are wanted: null = the thing as it is (its first colour, or the only one) */
  RQ.toneVar = (p, fams) => { if (!S.several(p) || !S.dot(p, 0)) return null; const i = S.variantsOf(p).findIndex((v, k) => !v.soldOut && fams.includes(famOnce(S.dot(p, k)))); return i > 0 ? i : null; };
  /* the variant a search is about: its own name ("havre", "200x300") or a colour as people say it ("grön") */
  const COLW = { gron: "gron", grona: "gron", gront: "gron", green: "gron", vit: "vit", vita: "vit", vitt: "vit", white: "vit", beige: "beige", beiga: "beige", brun: "brun", bruna: "brun", brunt: "brun", brown: "brun", gra: "gra", graa: "gra", gratt: "gra", grey: "gra", gray: "gra", svart: "svart", svarta: "svart", black: "svart", terrakotta: "terrakotta", rost: "terrakotta", orange: "terrakotta", terracotta: "terrakotta" };
  RQ.wordVar = (p, q) => { if (!S.several(p)) return null; const ws = S._words(q), vs = S.variantsOf(p);
    const i = vs.findIndex((v) => { const t = S._words(v.title); return !v.soldOut && t.length && t.every((w) => ws.includes(w)); }); if (i >= 0) return i || null;
    const f = ws.map((w) => COLW[w]).filter(Boolean); return f.length ? RQ.toneVar(p, f) : null; };
  /* a readable name for a colour picked from the customer's room photo (the search's room colour chips); the words differ from the
     shop's own colour chips (Havre, Sand, Ek ...), so the two rows never show one name for two colours */
  RQ.toneName = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0, hue = !d ? 0 : ((mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
    const by = (bands) => bands.find(([min]) => l >= min)[1];
    if (sat < 0.1) return by([[0.84, "Kritvit"], [0.6, "Ljusgrå"], [0.38, "Stengrå"], [0.2, "Mörkgrå"], [0, "Kol"]]);
    if (hue < 25 && sat > 0.3 && l > 0.3 && l < 0.7) return "Tegel";
    if (hue < 50 || hue >= 330) return by([[0.84, "Benvit"], [0.7, "Ljusbeige"], [0.55, "Beige"], [0.42, "Kamel"], [0.3, "Nötbrun"], [0, "Mörkbrun"]]);
    if (hue < 75) return by([[0.6, "Ljus oliv"], [0.3, "Oliv"], [0, "Mörk oliv"]]);
    if (hue < 170) return by([[0.6, "Ljusgrön"], [0.35, "Grön"], [0, "Mossgrön"]]);
    if (hue < 260) return sat < 0.25 ? by([[0.5, "Ljus blågrå"], [0, "Blågrå"]]) : by([[0.6, "Ljusblå"], [0.3, "Blå"], [0, "Marinblå"]]);
    return by([[0.55, "Rosa"], [0, "Plommon"]]);
  };
  RQ.toneNames = (hexes) => { const seen = {}; return hexes.map((h) => { const n = RQ.toneName(h); seen[n] = (seen[n] || 0) + 1; return seen[n] > 1 ? `${n} (${seen[n]})` : n; }); };
  const FKEYS = ["cat", "room", "price", "tone"];
  const fIco = '<svg viewBox="0 0 24 24"><path d="M4 7h16M7 12h10M10 17h4"/></svg>';
  const xIco = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const nProd = (n) => `${n} ${n === 1 ? "produkt" : "produkter"}`;
  RQ.nProd = nProd;

  // Shop listing used by #butik, #kategori-x, #rum-x, #kollektion-x, #nyheter, #favoriter
  function shopView({ title, kicker, lead, cat = null, room = null, col = null, sort = "rel", banner = null, extraTop = "", extraBottom = "", trail, only = null, noSort = false, pick = null }) {
    /* what the visitor chose on this list is kept for the visit, so Back from a product shows the same list */
    const key = "rumiq-shop:" + (cat ? "k-" + cat : room ? "r-" + room : col ? "c-" + col : title);
    let saved = {}; try { const v = RQ.ss.get(key); saved = (typeof v === "string" ? JSON.parse(v) : v) || {}; } catch (e) {}
    /* on a real address the filters live in the address itself (?cat=..&price=..&sort=..): a filtered list can be shared, Back and reload
       show it again, and a plain link to the shop shows everything (review 3 dec) */
    const inUrl = !location.hash;
    if (inUrl) { saved = {}; try { const q = new URLSearchParams(location.search); FKEYS.forEach((k) => { if (q.get(k)) saved[k] = q.get(k).split(",").filter(Boolean).slice(0, 12); }); if (/^[a-z-]{2,12}$/.test(q.get("sort") || "")) saved.sort = q.get("sort"); } catch (e) {} }
    const toUrl = () => { if (!inUrl || location.hash) return; try { const q = []; FKEYS.forEach((k) => { if (st[k].length) q.push(k + "=" + st[k].map(encodeURIComponent).join(",")); }); if (!noSort && st.sort !== sort) q.push("sort=" + encodeURIComponent(st.sort)); const u = location.pathname + (q.length ? "?" + q.join("&") : ""); if (u !== location.pathname + location.search) history.replaceState(history.state, "", u); } catch (e) {} };
    const st = { sort: noSort ? sort : saved.sort || sort };
    /* the address can be written by anyone: only filters the shop itself has are let in, never words from a link (1 Jan 2027) */
    const known = { cat: (id) => RQ.CATEGORIES.some((c) => c.id === id), room: (id) => RQ.ROOMS.some((r) => r.id === id), price: (id) => SPANS.some((x) => x[0] === id), tone: (id) => FAMS.some((x) => x[0] === id) };
    FKEYS.forEach((k) => (st[k] = Array.isArray(saved[k]) ? saved[k].filter(known[k]) : []));
    const base = (srt = "rel") => { const l = S.list({ cat, room, col, sort: srt }); return only ? l.filter(only) : l; };
    const all = base();
    /* one test per filter group; choices inside a group add up (or), groups narrow each other (and) */
    const has = { cat: (p, id) => p.cat === id, room: (p, id) => p.rooms.includes(id), price: (p, id) => SPANS.some(([x, , lo, hi]) => x === id && p.price >= lo && p.price < hi), tone: (p, id) => RQ.colours(p).includes(id) };
    const passBut = (p, skip) => FKEYS.every((k) => k === skip || !st[k].length || st[k].some((id) => has[k](p, id)));
    const pass = (p) => passBut(p, null);
    /* how many products a choice would show, given the other groups' choices (the counts follow the filters) */
    const countOf = (k, id) => all.filter((p) => passBut(p, k) && has[k](p, id)).length;
    const listFor = (srt) => {
      const l = srt === "dig" && RQ.taste ? (RQ.why ? RQ.why.forYou(base()) : RQ.taste.sort(base())) : base(srt); // svep2: new first, then liked, what you said no to last
      const hit = l.filter(pass); if (!st.tone.length || srt !== "rel") return hit;
      /* a colour is chosen: what is that colour (or comes in it) first, then what only has some of it */
      const own = (p) => vOf(p) != null || RQ.isTone(p, st.tone); return hit.filter(own).concat(hit.filter((p) => !own(p)));
    };
    const vOf = (p) => (st.tone.length ? RQ.toneVar(p, st.tone) : pick ? pick(p) : null);
    const nActive = () => FKEYS.reduce((n, k) => n + st[k].length, 0);
    /* the groups a list can be narrowed by: only choices that exist in this list, and not the one the page itself is about */
    const opt = (name, id, label, n, sw) => { const on = st[name].includes(id), c = countOf(name, id); return `<label class="f-opt${sw ? " f-sw" : ""}${!c && !on ? " f-zero" : ""}"><input type="checkbox" name="${name}" value="${id}"${on ? " checked" : ""}>${sw ? `<i style="background:${sw}"></i>` : ""}<span>${esc(label)}</span><span class="count">${c}</span></label>`; };
    const group = (name, legend, rows) => (rows.filter(Boolean).length > 1 ? `<fieldset class="f-group" data-f="${name}"><legend>${legend}</legend><div class="f-opts">${rows.filter(Boolean).join("")}</div></fieldset>` : "");
    const groups = all.length < 4 ? "" : [ /* a list of two or three things needs no filter panel */
      cat ? "" : group("cat", "Kategori", RQ.CATEGORIES.map((c) => { const n = all.filter((p) => p.cat === c.id).length; return n ? opt("cat", c.id, c.name, n) : ""; })),
      room ? "" : group("room", "Rum", RQ.ROOMS.map((r) => { const n = all.filter((p) => p.rooms.includes(r.id)).length; return n ? opt("room", r.id, r.name, n) : ""; })),
      group("price", "Pris", SPANS.map(([id, label, lo, hi]) => { const n = all.filter((p) => p.price >= lo && p.price < hi).length; return n ? opt("price", id, label, n) : ""; })),
      group("tone", "Färg", FAMS.map(([id, label, hex]) => { const n = all.filter((p) => RQ.colours(p).includes(id)).length; return n ? opt("tone", id, label, n, hex) : ""; })),
    ].join("");
    FKEYS.forEach((k) => { if (!groups.includes(`data-f="${k}"`)) st[k] = []; });
    const label = (k, id) => (k === "cat" ? (RQ.catById(id) || {}).name : k === "room" ? (RQ.roomById(id) || {}).name : k === "price" ? (SPANS.find((x) => x[0] === id) || [])[1] : (FAMS.find((x) => x[0] === id) || [])[1]) || id;
    const chips = () => (nActive() ? FKEYS.flatMap((k) => st[k].map((id) => `<button type="button" class="chip f-chip" data-f-off="${k}:${esc(id)}"><span class="sr">Ta bort filtret</span> <span>${esc(label(k, id))}</span>${xIco}</button>`)).join("") + `<button type="button" class="tlink" data-f-clear>Rensa filter</button>` : "");
    /* the end of a list is never a dead end: a quiet closing line, and for short lists a few things that go with them */
    const tail = (list) => {
      if (!all.length) { const now = RQ.PRODUCTS.filter((p) => !S.isSoldOut(p)).slice(0, 3); return `${RQ.grid([])}${now.length ? `<div class="list-more"><h2 class="h3">Det här finns nu</h2>${RQ.grid(now, "three")}</div>` : ""}`; } /* nothing here yet: not the filter's doing */
      if (!list.length) return `<div class="empty"><h3>Inget matchar dina filter</h3><p>Ta bort ett filter, eller rensa alla och börja om.</p><button class="btn ghost" type="button" data-f-clear>Rensa filter</button></div>`;
      const seen = new Set(list.map((p) => p.handle)), rooms = new Set(list.flatMap((p) => p.rooms));
      const cats = new Set(list.map((p) => p.cat)), more = list.length < 4 && !nActive() ? RQ.PRODUCTS.filter((p) => !seen.has(p.handle) && p.rooms.some((r) => rooms.has(r))).sort((a, b) => (cats.has(b.cat) ? 1 : 0) - (cats.has(a.cat) ? 1 : 0)).slice(0, 3) : [];
      return `<div class="list-end"><p>${list.length === all.length && list.length === 1 ? "Det här är det vi har här just nu." : list.length === all.length ? `Du har sett alla ${nProd(list.length)}.` : `Du har sett ${list.length} av ${nProd(all.length)}.`}</p><span class="chips"><a class="chip" href="#looks">Looks</a><a class="chip" href="#hitta-ratt">Hitta rätt</a></span></div>
        ${more.length ? `<div class="list-more"><h2 class="h3">Mer som passar</h2>${RQ.grid(more, "three")}</div>` : ""}`;
    };
    /* everything, unfiltered: a look after 12 and after 24 things (12 fills the rows with two, three and four columns) */
    const pause = (list) => (cat || room || col || only || nActive() || !RQ.lookBreak || list.length < 20 ? null : { 12: RQ.lookBreak("sov-gott", 0), 24: list.length > 26 ? RQ.lookBreak("vardagsmiddag", 1) : "" });
    const results = (list) => (list.length ? RQ.gridMore(list, { key, cls: "three", top: true, why: st.sort === "dig" && RQ.why ? RQ.why.shop() : null, mix: pause(list), vOf, tail: tail(list) }) : tail(list));
    /* phones have no filter column: the categories lie in a row under the heading, one tap away */
    const rail = room || col || only ? "" : `<nav class="wrap cat-rail" aria-label="Kategorier"><div>${[["butik", "Alla"], ...RQ.CATEGORIES.filter((c) => RQ.PRODUCTS.some((p) => p.cat === c.id)).map((c) => ["kategori-" + c.id, c.name])].map(([h, n]) => { const on = cat ? h === "kategori-" + cat : h === "butik"; return `<a class="chip${on ? " on" : ""}" href="#${h}"${on ? ' aria-current="page"' : ""}>${esc(n)}</a>`; }).join("")}</div></nav>`;
    const first = listFor(st.sort);
    return {
      html: `${head(crumbs(trail), esc(title), lead, banner ? `<div class="banner-img reveal"><img src="${banner}" srcset="${RQ.srcset(banner)}" sizes="(min-width: 1400px) 1320px, 94vw" alt="" loading="eager" decoding="async" width="1600" height="893"></div>` : "").replace('class="page-head wrap"', `class="page-head wrap shop-head${cat || room || col || only ? "" : " all"}"`)}
        ${rail}${extraTop}
        <section class="wrap" style="padding-bottom:${extraBottom ? "3rem" : "6rem"}">
          <div class="shop${groups ? "" : " nofilters"}">
            ${groups ? `<aside class="filters" id="filters" aria-label="Filter">
              <div class="f-head"><h2>Filter</h2><button class="iconbtn" type="button" data-f-close aria-label="Stäng filter">${xIco}</button></div>
              <form class="f-body" id="fForm" novalidate>${groups}</form>
              <div class="f-foot"><button type="button" class="tlink" data-f-clear>Rensa</button><button class="btn" type="button" data-f-close id="fShow">Visa ${nProd(first.length)}</button></div>
            </aside><div class="f-scrim" data-f-close></div>` : ""}
            <div>
              <div class="toolbar"${all.length ? "" : " hidden"}>
                <span class="tb-l"><span class="count" id="count" role="status">${nProd(first.length)}</span></span>
                <div class="tb-r">
                  ${groups ? `<button class="chip tb-filter" type="button" id="toggleFilters" aria-expanded="false" aria-controls="filters">${fIco}<span>Filter</span><b id="fN"${nActive() ? "" : " hidden"}>${nActive()}</b></button>` : ""}
                  ${noSort ? "" : `<label class="sr" for="sort">Sortera</label>
                  <select class="select" id="sort"><option value="rel">Relevans</option><option value="pop">Popularitet</option><option value="asc">Pris: lågt till högt</option><option value="desc">Pris: högt till lågt</option><option value="new">Senaste</option>${RQ.taste && RQ.taste.has() ? '<option value="dig">För dig</option>' : ""}</select>`}
                </div>
              </div>
              <div class="f-active" id="fActive"${nActive() ? "" : " hidden"}>${chips()}</div>
              <h2 class="sr">Produkter</h2><div id="results">${results(first)}</div>
              ${window.RQ_WHEN(`<p class="example-line"><b>Exempel.</b> Produkterna visar hur butiken kommer att se ut. De går inte att köpa än, och bilderna är skapade med AI.</p>`, "")}
            </div>
          </div>
        </section>${extraBottom}`,
      mount(root) {
        const cr = $(".cat-rail > div", root), now = cr && $(".on", cr); if (now && now.offsetLeft > cr.clientWidth * 0.6) cr.scrollLeft = now.offsetLeft - 40;
        const sel = $("#sort", root), aside = $("#filters", root), tf = $("#toggleFilters", root), form = $("#fForm", root);
        if (sel) { if (![...sel.options].some((o) => o.value === st.sort)) st.sort = sort; sel.value = st.sort; }
        /* the room switch was just turned on: every card shows its room picture for a moment, so the switch is seen to do something */
        const paint = () => {
          const list = listFor(st.sort), n = nActive(); toUrl();
          $("#results", root).innerHTML = results(list); $("#count", root).textContent = nProd(list.length);
          const fa = $("#fActive", root); fa.innerHTML = chips(); fa.hidden = !n;
          if (aside) { $("#fShow", root).textContent = `Visa ${nProd(list.length)}`; const b = $("#fN", root); b.textContent = n; b.hidden = !n;
            $$("input", form).forEach((i) => { const c = countOf(i.name, i.value), o = i.closest(".f-opt"); $(".count", o).textContent = c; o.classList.toggle("f-zero", !c && !i.checked); }); }
          RQ.ss.set(key, JSON.stringify({ sort: st.sort, cat: st.cat, room: st.room, price: st.price, tone: st.tone }));
          RQ.markImages(root); RQ.watch(root);
        };
        if (sel) sel.addEventListener("change", () => { st.sort = sel.value; paint(); });
        const sync = () => form && $$("input", form).forEach((i) => (i.checked = st[i.name].includes(i.value)));
        const clear = () => { FKEYS.forEach((k) => (st[k] = [])); sync(); paint(); };
        if (form) form.addEventListener("change", (e) => { const i = e.target; if (!i.name || !st[i.name]) return; st[i.name] = $$(`input[name=${i.name}]:checked`, form).map((x) => x.value); paint(); });
        /* phones: the filter is a sheet from the bottom, opened by the Filter button and closed by "Visa N produkter" */
        const open = (on, fromBack) => { if (!aside) return; const was = aside.classList.contains("show"); aside.classList.toggle("show", on); tf.setAttribute("aria-expanded", on); document.documentElement.classList.toggle("f-open", on); if (on) setTimeout(() => $("[data-f-close]", aside).focus({ preventScroll: true }), 60); else tf.focus({ preventScroll: true });
          /* on a phone it lies over the page: a screen reader is told so, and the keyboard stays in it (below) */
          const over = on && getComputedStyle(aside).position === "fixed"; if (over) { aside.setAttribute("role", "dialog"); aside.setAttribute("aria-modal", "true"); } else ["role", "aria-modal"].forEach((k) => aside.removeAttribute(k));
          /* Back on the phone closes the sheet instead of leaving the shop (review 3 dec) */
          try { if (on && !was) history.pushState({ rqFilter: 1 }, "", location.href); else if (!on && was && !fromBack && history.state && history.state.rqFilter) history.back(); } catch (x) {} };
        if (aside) aside.addEventListener("keydown", (e) => { if (e.key !== "Tab" || !aside.hasAttribute("aria-modal")) return;
          const f = $$("button, input, select, summary, a[href]", aside).filter((x) => x.getClientRects().length && !x.disabled), a = document.activeElement; if (!f.length) return;
          if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } });
        const onBack = () => { if (!aside || !aside.isConnected) { window.removeEventListener("popstate", onBack); return; } if (aside.classList.contains("show")) open(false, true); toUrl(); /* the sheet's own step in the history is gone: the filters go on the address that is left */ };
        window.addEventListener("popstate", onBack);
        const onClick = (e) => {
          const t = e.target.closest("#toggleFilters,[data-f-close],[data-f-clear],[data-f-off]"); if (!t) return;
          if (t.id === "toggleFilters") return open(!aside.classList.contains("show"));
          if (t.matches("[data-f-close]")) return open(false);
          if (t.matches("[data-f-clear]")) return clear();
          const [k, id] = t.dataset.fOff.split(":"); st[k] = st[k].filter((x) => x !== id); sync(); paint(); const nx = $("#fActive button", root) || tf || sel; if (nx && matchMedia("(hover:hover)").matches) nx.focus({ preventScroll: true });
        };
        root.addEventListener("click", onClick);
        const onKey = (e) => { if (e.key === "Escape" && aside && aside.classList.contains("show")) { e.stopPropagation(); open(false); } };
        document.addEventListener("keydown", onKey, true);
        return () => { root.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey, true); document.documentElement.classList.remove("f-open"); };
      },
    };
  }

  RQ.shopView = shopView;
  V.butik = () => shopView({ title: "Alla produkter", kicker: "", lead: "Färre, bättre saker för hemmets alla rum.", trail: [["Hem", "hem"], ["Butik"]] });
  V.nyheter = () => shopView({ title: "Nyheter", ...(S.fresh().length ? { lead: "Det som kommit de senaste två månaderna.", only: (p) => S.fresh().includes(p) } : { lead: "Allt i sortimentet är nytt, eftersom butiken är ny. Här visas det senast tillagda först." }), sort: "new", trail: [["Hem", "hem"], ["Butik", "butik"], ["Nyheter"]] });
  V.favoriter = () => shopView({ title: "Våra favoriter", lead: "Det vi själva tycker extra mycket om.", only: (p) => p.featured, noSort: true, trail: [["Hem", "hem"], ["Butik", "butik"], ["Våra favoriter"]] });
  /* a lowered price is shown with the lowest price of the 30 days before it (RQ.priceHtml), here too: the card is about the size or colour that has it */
  V.erbjudanden = () => (RQ.PRODUCTS.some(S.onSale) ? shopView({ title: "Erbjudanden", lead: "Det här har nedsatt pris just nu. Vi visar alltid det lägsta priset de senaste 30 dagarna.", only: S.onSale, pick: S.saleAt, trail: [["Hem", "hem"], ["Butik", "butik"], ["Erbjudanden"]] }) : {
    html: `${head(crumbs([["Hem", "hem"], ["Butik", "butik"], ["Erbjudanden"]]), "Erbjudanden", "Här samlar vi kampanjer och erbjudanden när de finns.")}
      <section class="wrap" style="padding-bottom:6rem"><div class="empty"><h2>Inga erbjudanden just nu</h2><p>Vi sätter hellre rätt pris från början än hittar på rabatter. När det finns ett riktigt erbjudande syns det här, med tydligt vad det gäller och hur länge.</p><a class="btn ghost" href="#butik">Se alla produkter</a></div></section>
      <section class="wrap sec" style="padding-top:0"><div class="sec-row"><h2 class="h2">Våra favoriter</h2><a class="link arrow" href="#favoriter">Se alla</a></div><div class="grid">${S.list().filter((p) => p.featured).slice(0, 4).map((p, i) => RQ.card(p, i < 2 ? "eager" : false)).join("")}</div></section>`,
  });
  V.kategori = (id) => {
    const c = RQ.catById(id); if (!c) return null;
    const v = shopView({ title: c.name, lead: c.lead, cat: id, trail: [["Hem", "hem"], ["Butik", "butik"], [c.name]] }), F = RQ.dukFilm;
    if (!F || F.cat !== id || !RQ.tableSold()) return v;
    /* the table-laying film lies on top of this category; its cleanup runs with the shop's own */
    const m0 = v.mount; v.html = F.html() + v.html;
    v.mount = (root) => { const a = m0 ? m0(root) : null, b = RQ.part ? RQ.part("dukfilm", () => F.mount(root)) : F.mount(root); return () => { if (typeof a === "function") a(); if (typeof b === "function") b(); }; };
    return v;
  };
  V.rumindex = () => ({
    html: `${head(crumbs([["Hem", "hem"], ["Efter rum"]]), "Handla efter rum", "Välj ett rum och se idéer, tips och produkter som passar där.")}
      <section class="wrap" style="padding-bottom:6rem"><div class="tiles wide stagger" data-watch>${RQ.roomsNow().map((r) => `<a class="tile" href="#rum-${r.id}"><img src="assets/img/rum/${r.id}-900.webp" srcset="${RQ.srcset(`assets/img/rum/${r.id}-900.webp`)}" sizes="(max-width:640px) 111vw, 56vw" alt="" loading="lazy" decoding="async" width="1600" height="893"><span>${esc(r.name)}<small>${esc(r.lead)}</small></span></a>`).join("")}<a class="tile t-more" href="#inspiration" style="background:#22252A"><img src="assets/img/rum-900.webp" alt="" loading="lazy" decoding="async" width="900" height="506"><span>Rumsinspiration<small>Idéer för varje rum, samlade på ett ställe.</small></span></a></div></section>`,
  });
  V.rum = (id) => {
    const r = RQ.roomById(id); if (!r) return null;
    const arts = RQ.ARTICLES.filter((a) => a.rooms.includes(id)).slice(0, 3);
    const extra = `<section class="wrap rum-more">
        <div class="split" style="align-items:start">
          <div><span class="eyebrow">Tre tips för ${esc(r.name.toLowerCase())}</span><div class="prose" style="margin-top:1.4rem"><ol class="numbered">${r.tips.map((t) => `<li><p>${esc(t)}</p></li>`).join("")}</ol></div>
            <div class="ctrl-row" style="margin-top:2rem">${r.cats.filter((cid) => RQ.PRODUCTS.some((p) => p.cat === cid)).map((cid) => `<a class="chip" href="#kategori-${cid}">${esc(RQ.catById(cid).name)}</a>`).join("")}<a class="btn sm" href="#mitt-rum">Prova i Mitt rum</a></div></div>
          <div>${arts.length ? `<span class="eyebrow">Idéer för det här rummet</span><div style="display:grid;gap:1rem;margin-top:1.2rem">${arts.map((a) => `<a class="mag" href="#artikel-${a.slug}" style="display:grid;grid-template-columns:7rem 1fr;gap:1rem;align-items:center"><div class="im" style="aspect-ratio:1"><img src="${a.img}" srcset="${RQ.srcset(a.img)}" sizes="22rem" alt="" loading="lazy" decoding="async" width="900" height="900"></div><div><h3 class="h3" style="margin:0">${esc(a.title)}</h3><span class="min">${readMin(a)} min läsning</span></div></a>`).join("")}</div>` : ""}</div>
        </div></section>`;
    /* the picture's dots, when it shows things we sell; otherwise a look for this room, or the picture alone */
    const nd = RQ.hotspots ? RQ.hotspots.handles(id).length : 0, sum = nd ? RQ.hotspots.total(id) : 0, out = nd ? RQ.hotspots.gone(id) : [], lk = !nd && RQ.lookWhole ? RQ.LOOKS.find((l) => l.room === id && RQ.lookWhole(l)) : null;
    const stage = nd ? `<section class="wrap rm-shop">${RQ.hotspots.render(id, { eager: true, cls: "room-stage" })}<div class="rm-shop-bar"><span><b>Allt i bilden</b> <span>${nd} ${nd === 1 ? "sak" : "saker"} · ${S.kr(sum)}</span></span>${sum ? `<button class="btn sm" type="button" data-shop-room="${id}">Handla rummet · ${S.kr(sum)}</button>` : ""}</div>${out.length ? `<p class="small rm-shop-note">${RQ.goneSaid(out)}</p>` : ""}<p class="small rm-shop-note">Bilden är en illustration. Produkterna nedan är utvalda för rummet, inte exakta kopior av det du ser.</p></section>` : lk ? `<section class="wrap rm-shop rm-look">${RQ.lookBreak(lk.id)}</section>` : "";
    const v = shopView({ title: r.name, lead: r.lead, room: id, banner: stage ? null : `assets/img/rum/${id}-1600.webp`, extraTop: stage, extraBottom: extra, trail: [["Hem", "hem"], ["Efter rum", "rum"], [r.name]] });
    const m0 = v.mount; v.mount = (root) => { if (m0) m0(root); return RQ.hotspots ? RQ.hotspots.mount(root) : null; };
    return v;
  };
  V.kollektion = (id) => {
    const c = RQ.colById(id); if (!c) return null;
    return shopView({ title: c.name, lead: `${c.lead} ${c.text}`, col: id, banner: colImg(id, 1600), trail: [["Hem", "hem"], ["Looks", "looks"], [c.name]] });
  };
  /* every collection has a picture of its own (7 dec), on its card and at the top of its page */
  const COL_PIC = { "det-organiserade-hemmet": "assets/img/kol/det-organiserade-hemmet", "skandinaviskt-hemmaliv": "assets/img/rum", "vardagens-favoriter": "assets/img/kol/vardagens-favoriter" };
  const colImg = (id, w) => `${COL_PIC[id] || "assets/img/rum"}-${w >= 1600 ? 1600 : 900}.webp`;
  const colCards = RQ.colCards = () => { const cs = RQ.COLLECTIONS.filter((c) => S.list({ col: c.id }).length); return !cs.length ? "" : `<div class="cols3 stagger" data-watch>${cs.map((c, i) => `<a class="colcard" href="#kollektion-${c.id}"><div class="im"><img src="${colImg(c.id, 900)}" srcset="${RQ.srcset(colImg(c.id, 900))}" sizes="(max-width: 900px) ${i === 2 && cs.length === 3 ? 94 : 60}vw, 40vw" alt="" loading="lazy" decoding="async" width="900" height="506"></div><div class="tx"><span class="eyebrow">${nProd(S.list({ col: c.id }).length)}</span><h3 style="margin-top:.5rem">${esc(c.name)}</h3><p>${esc(c.lead)}</p></div></a>`).join("")}</div>`; };
  RQ.colCards = colCards;

  /* ---------------- product page */
  const LAMPS = RQ.CATALOG ? RQ.PRODUCTS.filter((p) => p.off).map((p) => p.handle) : ["glob-bordslampa-opalglas", "lysa-keramiklampa", "svamp-uppladdningsbar-lampa"]; /* those with a picture where the light is off as well */
  RQ.LAMPS = LAMPS;
  /* a print is shown as the framed print itself (its room photo is mostly other things); soft things and the rug have no cut-out worth showing */
  const PRINT = (p) => p.cat === "tavlor-vaggar";
  const NO_CUT = ["plad-ullblandning-havre", "lin-kuddfodral", "vaffelhandduk-bomull", "dagsljus-linnegardin-2-pack", "vila-paslakanset-linne", "strand-jutematta"];
  RQ.isPrint = PRINT;
  /* the picture that stands for the product in small places (buy bar, lists) */
  RQ.thumb = (p) => (PRINT(p) ? RQ.cut(p) : RQ.img(p, 600));
  RQ.gallery = (p) => {
    const main = { k: "main", src: RQ.img(p, 1400), set: `${RQ.img(p, 600)} 600w, ${RQ.img(p, 900)} 900w, ${RQ.img(p, 1400)} 1400w`, thumb: RQ.img(p, 600), alt: `${p.name}, miljöbild` };
    const cut = { k: "cut", src: RQ.cut(p), thumb: RQ.cut(p), alt: PRINT(p) ? `${p.name}, inramad` : `${p.name}, frilagd`, cut: true };
    const g = PRINT(p) ? [cut, main] : [main];
    if (!RQ.CATALOG || p.detail) g.push({ k: "detail", src: `assets/img/d/${p.handle}-1200.webp`, set: `assets/img/d/${p.handle}-600.webp 600w, assets/img/d/${p.handle}-1200.webp 1200w`, thumb: `assets/img/d/${p.handle}-600.webp`, alt: `${p.name}, detalj` });
    if (LAMPS.includes(p.handle)) g.push({ k: "off", src: `assets/img/p/${p.handle}-off-1400.webp`, set: `assets/img/p/${p.handle}-off-600.webp 600w, assets/img/p/${p.handle}-off-1400.webp 1400w`, thumb: `assets/img/p/${p.handle}-off-600.webp`, alt: `${p.name}, släckt` });
    if (!PRINT(p) && !NO_CUT.includes(p.handle) && !p.noCut) g.push(cut);
    for (let i = 2; i <= (p.pics || 1); i++) { const f = (w) => `assets/img/p/${p.handle}-b${i}-${w}.webp`; g.push({ k: "b" + i, src: f(1400), set: `${f(600)} 600w, ${f(1400)} 1400w`, thumb: f(600), alt: (p.alts || [])[i - 1] || `${p.name}, bild ${i}` }); } /* the supplier's other pictures */
    return g;
  };
  /* the picture that shows a variant, when it has one of its own (from Shopify): one of RQ.gallery's, or null */
  RQ.varPic = (p, i) => { const k = i == null || i === "" ? "" : ((p.vinfo || [])[+i] || {}).pic; return k ? RQ.gallery(p).find((g) => g.k === k) || null : null; };
  /* a small picture of the thing as it was chosen (the cart, the checkout, an order): the attributes of the <img> */
  RQ.vImg = (p, i) => { const g = S.several(p) ? RQ.varPic(p, i) : null; return g ? `src="${g.thumb}"${g.cut ? ' class="cutph"' : ""}` : `src="${RQ.img(p, 600)}"`; };
  const ic = {
    truck: '<svg viewBox="0 0 24 24"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="1.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
    room: '<svg viewBox="0 0 24 24"><path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M5 5h14v15l-7-4-7 4z"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 7.5L12 4l4 3.5"/><path d="M6 11.5v7.5h12v-7.5"/></svg>',
    zoom: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2M11 8.5v5M8.5 11h5"/></svg>',
  };
  RQ.icons2 = ic;
  const listPanel = (p) => {
    const lists = S.lists();
    const suggest = p.rooms.map((r) => RQ.roomById(r).name).filter((n) => !lists.some((l) => l.name === n));
    return `<p class="small" style="margin-bottom:.7rem">Samla produkter per rum eller projekt. Listorna finns i din profil.</p>
      <div style="display:grid;gap:.45rem">${lists.map((l) => `<label class="check"><input type="checkbox" data-list="${l.id}" ${l.handles.includes(p.handle) ? "checked" : ""}> ${esc(l.name)} <span class="small">(${l.handles.length})</span></label>`).join("")}</div>
      ${suggest.length ? `<div class="chips" style="margin-top:.8rem">${suggest.map((n) => `<button type="button" class="chip" data-newlist="${esc(n)}">+ ${esc(n)}</button>`).join("")}</div>` : ""}
      <form id="newList" style="display:flex;gap:.5rem;margin-top:.8rem"><label class="sr" for="nl">Ny lista</label><input id="nl" placeholder="Ny lista, till exempel Sommarstugan" maxlength="40"><button class="btn sm" type="submit">Skapa</button></form>`;
  };
  /* One part of a page that fails (an older browser without something we use, a value kept in the browser that no
     longer fits) is left out or left still; the rest of the page works. The fault is kept in RQ.partErrors for checks. */
  RQ.partErrors = [];
  const part = RQ.part = (name, fn, alt = "") => { try { return fn(); } catch (e) { console.error(name, e); RQ.partErrors.push(name + ": " + ((e && e.message) || e)); return alt; } };
  /* a line among the product's facts: before the opening it says what is still to come, an open shop only shows what it knows */
  const pfact = (label, value, soon) => (value ? `<li><span>${label}</span><span>${esc(value)}</span></li>` : window.RQ_WHEN(`<li><span>${label}</span><span class="pending">${soon}</span></li>`, ""));

  V.produkt = (handle) => {
    const p = RQ.byHandle(handle); if (!p) return null;
    S.markSeen(handle);
    const c = RQ.catById(p.cat);
    /* ?val=salvia: the colour or size someone chose on the way here (a card, the cart, a shared link, an advert) */
    let asked = null; try { asked = S.variantFrom(p, new URLSearchParams(location.search).get("val")); } catch (e) {}
    const vs = S.variantsOf(p), v0 = (asked != null && vs[asked]) || vs.find((v) => !v.soldOut) || vs[0], i0 = vs.indexOf(v0), out = S.isSoldOut(p), gone0 = out || !!v0.soldOut, rate = RQ.rating(p), opt = p.option || "Färg", isCol = S.kind(p) === "farg";
    const z0 = S.sizeOf(p, i0), m0 = z0 && z0.w ? S.measure(p, z0) : null;
    const own = p.careSay || [], care = own.length ? own : p.care.map((k) => RQ.CARE[k]).filter(Boolean); /* the maker's own words first, else our general advice for the material */
    const fits = RQ.PRODUCTS.filter((x) => x.handle !== p.handle && x.cat !== p.cat && !S.isSoldOut(x) && x.rooms.some((r) => p.rooms.includes(r)) && x.styles.some((s) => p.styles.includes(s)));
    const pairs = fits.filter((x, i) => fits.findIndex((y) => y.cat === x.cat) === i).concat(fits.filter((x, i) => fits.findIndex((y) => y.cat === x.cat) !== i)).slice(0, 4); /* one thing from each category first */
    let related = S.list({ cat: p.cat }).filter((x) => x.handle !== p.handle);
    if (related.length < 4) related = related.concat(fits.filter((x) => pairs.indexOf(x) < 0 && related.indexOf(x) < 0)).slice(0, 4); /* a short category is topped up with things for the same room and style */
    if (related.length < (out ? 1 : 3)) related = []; /* sold out: whatever there is that is like it */
    const seen = S.recentlySeen(handle).slice(0, 4);
    const gal = RQ.gallery(p);
    /* came for a colour with a picture of its own: that picture first */
    { const g = asked != null && v0.pic ? gal.findIndex((x) => x.k === v0.pic) : -1; if (g > 0) gal.unshift(gal.splice(g, 1)[0]); }
    const isLamp = LAMPS.includes(p.handle);
    const ld = { "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.short, image: new URL(RQ.img(p, 900), document.baseURI).href, category: c.name, brand: { "@type": "Brand", name: "RumIQ" },
      offers: { "@type": "Offer", priceCurrency: "SEK", price: S.priceRange(p).min, availability: "https://schema.org/" + (out ? "OutOfStock" : window.RQ_WHEN("PreOrder", "InStock")) }, ...(rate ? { aggregateRating: { "@type": "AggregateRating", ratingValue: rate.v, reviewCount: rate.n, bestRating: 5 } } : {}) };
    const look = [p, ...pairs.slice(0, 3)], pairUsed = new Set();
    const shown = gal.filter((g) => g.k !== "off");
    /* the way into Studio, on the first screen next to the price: Mitt rum opens with the product in it (in your room, or
       on the page that lets you pick a sample room or your own photo when you have none yet) */
    const hasRoom = RQ.room && RQ.room.has();
    const pinroom = `<a class="pinroom" href="${RQ.roomHref(p, asked)}">${RQ.roomIco}<span>Prova i Mitt rum</span></a>`;
    return {
      title: `${p.name} · RumIQ`,
      html: `<section class="wrap pcr">${crumbs([["Hem", "hem"], ["Butik", "butik"], [c.name, "kategori-" + c.id], [p.name]])}</section>
        <section class="wrap pdp">
          <div class="pg">
            <div class="pg-grid" id="pgGrid" style="--tone:${p.tone[0]}22">${shown.map((g, i) => `<button type="button" class="pg-item${g.cut ? " cut" : ""}" data-gi="${gal.indexOf(g)}"><img class="fade" src="${g.src}"${g.set ? ` srcset="${g.set}" sizes="(max-width:900px) 100vw, 56vw"` : ""} alt="${esc(g.alt)}" ${i === 0 ? 'style="view-transition-name:pimg" fetchpriority="high"' : 'loading="lazy"'} decoding="async" ${g.cut ? "" : g.k === "detail" ? 'width="1200" height="1200"' : 'width="1400" height="1750"'} data-gone=".pg-item">${i === 0 && LAMPS.includes(p.handle) ? `<img class="pg-off" src="assets/img/p/${p.handle}-off-1400.webp" alt="" aria-hidden="true" decoding="async" data-gone>` : ""}${i === 0 ? window.RQ_WHEN('<span class="tag">Exempel</span>', "") : ""}<span class="zhint">${ic.zoom}Zooma</span></button>${i === 0 && part("film", () => RQ.film(p)) ? `<div class="pg-item pg-film"><video src="${RQ.film(p)}" poster="${RQ.img(p, 900)}" muted playsinline loop autoplay preload="metadata" aria-label="${esc(p.name)} i rörelse"></video><span class="tag">Film</span></div>` : ""}`).join("")}</div>
            ${isLamp ? `<button type="button" class="lightswitch" id="lightSw" aria-pressed="true" hidden><i></i><span>Lampan är tänd</span></button>` : ""}
            <div class="pg-dots" id="pgDots" aria-hidden="true"></div>
          </div>
          <div class="pinfo${gone0 ? " gone" : ""}">
            <a class="eyebrow" href="#kategori-${c.id}">${esc(c.name)}</a>
            <h1>${esc(p.name)}</h1>${rate ? `<button type="button" class="p-rate" id="toRev">${stars(rate.v)}<b>${tal(rate.v)}</b><span>${rate.n} ${rate.n === 1 ? "omdöme" : "omdömen"}</span></button>` : ""}
            <div class="priceline">${RQ.priceHtml(p, "pdp", p.vinfo ? v0 : null)}<span class="vat">inkl. moms</span>${pinroom}</div>${part("ship", () => RQ.shipNote(p, v0.price))}
            <p class="short">${esc(p.short)}</p>
            ${p.variants ? `<div class="opt"><span class="lbl">${esc(opt)}: <b id="vname">${esc(v0.title)}</b></span><div class="swatch-row" role="radiogroup" aria-label="${esc(opt)}">${vs.map((v, i) => `<button type="button" role="radio" aria-checked="${v === v0}" data-v="${v.id}"${v.soldOut ? ' class="slut"' : ""}>${S.dot(p, i) ? `<i class="dotc" style="background:${esc(S.dot(p, i))}"></i>` : ""}${esc(v.title)}${v.soldOut ? " <small>slut</small>" : ""}</button>`).join("")}</div><p class="small vnote" id="vnote"${isCol && i0 > 0 && !v0.pic && asked != null ? "" : " hidden"}><span>Bilderna visar färgen</span> <b>${esc(vs[0].title)}</b>.</p></div>` : ""}
            ${p.cover ? `<div class="opt kuv"><span class="lbl">Duka för: <b id="kuvN">välj antal</b></span><div class="ctrl-row" role="group" aria-label="Antal kuvert">${[2, 4, 6, 8].map((n) => `<button class="chip" type="button" aria-pressed="false" data-kuv="${n}">${n} kuvert</button>`).join("")}</div><p class="small" id="kuvSum" role="status"></p></div>` : ""}
            <div class="buy"><div class="qty"><button type="button" data-q="-1" aria-label="Minska">−</button><input id="qty" type="number" value="1" min="1" max="99" aria-label="Antal" inputmode="numeric"><button type="button" data-q="1" aria-label="Öka">+</button></div><button class="btn" type="button" id="add"${gone0 ? " disabled" : ""}>${gone0 ? "Slut just nu" : "Lägg i varukorgen"}</button></div>
            ${(out || vs.some((v) => v.soldOut)) && RQ.notify ? `<div class="out-note" id="outNote"${gone0 ? "" : " hidden"}><b>Få ett mejl när den är tillbaka</b><div data-nt>${gone0 ? part("notify", () => RQ.notify.html(p, i0, true)) : ""}</div>${related.length ? `<button type="button" class="tlink" id="seeLike">Se liknande</button>` : ""}</div>` : ""}<p class="small qty-note" id="qtyNote" role="status"></p><p class="sr" id="qtySaid" role="status"></p>
            <p class="buy-alt">Vill du handla direkt? <button type="button" class="tlink" id="buyNow">Gå till kassan</button></p>${part("pay", () => RQ.payRow())}
            <a class="roomcta" href="${RQ.roomHref(p, asked)}"><span class="rc-img">${hasRoom ? part("room", () => RQ.room.thumb(), RQ.roomIco) : RQ.roomIco}</span><span><b>Prova i Mitt rum</b><small>${hasRoom ? "Se den hemma hos dig och handla hela rummet på en gång." : "I ett exempelrum eller i en bild av ditt eget rum."}</small></span><svg class="rc-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a>
            <div class="pactions">
              <button type="button" data-wish="${p.handle}" aria-pressed="${S.isWished(p.handle)}">${I.heart}<span>${S.isWished(p.handle) ? "Sparad" : "Spara"}</span> <span class="sr">${esc(p.name)}</span></button>
              <button type="button" id="saveRoomBtn" aria-expanded="false" aria-controls="listPanel">${ic.list}<span>Lägg i lista${part("lists", () => S.listsWith(p.handle).length, 0) ? ` (${S.listsWith(p.handle).length})` : ""}</span></button>
              <button type="button" id="shareBtn">${ic.share}<span>Dela</span></button>${RQ.p3d ? part("3d", () => RQ.p3d.card(p, true)) : ""}
            </div>
            <div class="panel" id="listPanel" hidden style="margin-top:1rem">${part("lists", () => listPanel(p))}</div>
            ${RQ.delivery && !out ? part("delivery", () => RQ.delivery.html(p, true)) : ""}
            <div class="hfbox" id="hfBox">${RQ.homeFit ? part("homefit", () => RQ.homeFit.html(p, S.several(p) ? vs.indexOf(v0) : null)) : ""}</div>
            ${window.RQ_WHEN(`<div class="example-note"><span>●</span><div><p><b>Exempelprodukt.</b> Den går inte att köpa än. Du kan prova varukorgen och kassan, men inget betalas. Bilderna är skapade med AI, så färg och detaljer kan skilja sig.</p>${RQ.notify && !out ? part("notify", () => RQ.notify.html(p)) : ""}</div></div>`, "")}
            <div class="ptabs" data-ptabs>
              <div class="ptab-bar" role="tablist" aria-label="Mer om produkten"><button type="button" role="tab" id="ptb-om" aria-controls="pt-om" aria-selected="true">Om</button><button type="button" role="tab" id="ptb-matt" aria-controls="pt-matt" aria-selected="false" tabindex="-1">Mått och skötsel</button><button type="button" role="tab" id="ptb-frakt" aria-controls="pt-frakt" aria-selected="false" tabindex="-1">Frakt och retur</button></div>
              <div class="ptab" role="tabpanel" id="pt-om" aria-labelledby="ptb-om"><p>${esc(p.story)}</p>${p.use.length ? `<h2>Tips</h2><ul>${p.use.map((u) => `<li>${esc(u)}</li>`).join("")}</ul>` : ""}${RQ.LOOKS && RQ.LOOKS.some((l) => l.items.includes(p.handle)) ? `<div class="p-looks"><span class="eyebrow">Ingår i looks</span><div class="chips">${RQ.LOOKS.filter((l) => l.items.includes(p.handle)).map((l) => `<a class="chip" href="#look-${l.id}">${esc(l.name)}</a>`).join("")}</div></div>` : ""}${rate ? `<div class="p-reviews" id="pRev"><h2>Omdömen</h2><p class="p-rv">${stars(rate.v)}<b>${tal(rate.v)} av 5</b><span>${rate.n} ${rate.n === 1 ? "omdöme" : "omdömen"}</span></p><p class="small">Bara kunder som har köpt produkten kan lämna omdöme.</p></div>` : ""}</div>
              <div class="ptab" role="tabpanel" id="pt-matt" aria-labelledby="ptb-matt" hidden><h2>Passar det hemma?</h2>${m0 ? `<p><b>Mått:</b> <span data-mt>${m0.t}</span> <span data-mtof>(${m0.of})</span></p>${RQ.sizeFig({ ...p, size: z0 }, i0)}<p>Så kan du göra:</p>` : `<p>${window.RQ_WHEN("Exakta mått visas här när produkten är verifierad. Till dess kan du:", "Vi har inte de exakta måtten på den här. Skriv till oss, så tar vi reda på dem. Så kan du göra under tiden:")}</p>`}<ul>${RQ.sizeKind(p) ? `<li>Se rätt storlek för dina mått i <a href="#matthjalpen-${RQ.sizeKind(p)}">Måtthjälpen</a>.</li>` : "<li>Mät platsen hemma: bredd, djup och höjd.</li>"}<li>Prova produkten i ett foto av ditt rum i <a data-rmv href="${RQ.roomHref(p, asked)}">Mitt rum</a>.</li><li>Fråga <a href="#studio-stylist">stylisten</a> om vad som passar ihop.</li></ul><h2>Material och skötsel</h2>${p.material ? `<p><b>Material:</b> ${esc(p.material)}</p>` : ""}${care.map((x, i) => `<p${i || p.material ? ' style="margin-top:.6rem"' : ""}>${esc(x)}</p>`).join("")}<p class="small" style="margin-top:.6rem">${own.length ? "Råden kommer från tillverkaren." : care.length ? "Allmänna råd för materialet. Följ alltid tillverkarens skötselråd när produkten levereras." : "Följ skötselråden som kommer med varan. Undrar du något innan du köper, skriv till oss."}</p><h2>Mått och fakta</h2><ul class="facts" style="margin-top:0;border-top:0">
                <li><span>Artikel</span><span>${esc(p.sku || "RQ-" + (1001 + RQ.PRODUCTS.indexOf(p)))}</span></li>
                ${m0 ? `<li><span>Mått</span><span><span data-mt>${m0.t}</span> <small data-mtof>(${m0.of})</small></span></li>` : pfact("Mått", "", "Bekräftas när produkten är verifierad")}
                ${pfact("Vikt", p.weight, "Bekräftas")}
                ${pfact("Material", p.material, "Bekräftas")}
                ${(p.facts || []).map(([k, v]) => `<li><span>${esc(k)}</span><span>${esc(v)}</span></li>`).join("")}
                ${p.variants ? `<li><span>${isCol ? "Färger" : esc(opt)}</span><span>${esc(p.variants.join(", "))}</span></li>` : ""}
                <li><span>Passar i</span><span>${p.rooms.filter((r) => RQ.roomById(r)).map((r) => `<a href="#rum-${r}">${esc(RQ.roomById(r).name)}</a>`).join(", ")}</span></li>
                <li><span>Stil</span><span>${p.styles.filter((s) => RQ.STYLES[s]).map((s) => RQ.STYLES[s].name).join(", ")}</span></li>
                ${pfact("Tillverkare", p.maker, "Anges innan försäljningen börjar")}
                ${p.euRep ? `<li><span>Ansvarig i EU</span><span>${esc(p.euRep)}</span></li>` : ""}
                ${pfact("Säkerhetsinformation", p.safety, "Anges innan försäljningen börjar")}
                ${(() => { const c = RQ.delivery ? RQ.delivery.cfg(p) : {}, r = RQ.delivery ? RQ.delivery.range(c) : ""; /* the same target as Leveranskoll, said as a target */
                  return `<li><span>Skickas från</span><span${c.fromCountry ? "" : " class=\"pending\""}>${c.fromCountry ? `${esc(c.fromCountry)}${window.RQ_WHEN(" <small>(vårt mål)</small>", "")}` : "Anges innan försäljningen börjar"}</span></li>
                <li><span>Leveranstid</span><span${r ? "" : " class=\"pending\""}>${r ? `${c.minDays}–${c.maxDays} vardagar <small>(vårt mål)</small>` : "Visas när leverantören bekräftat"}</span></li>`; })()}
              </ul></div>
              <div class="ptab" role="tabpanel" id="pt-frakt" aria-labelledby="ptb-frakt" hidden><ul class="pfacts">
              <li>${ic.truck}<span>${(window.RQ_CONFIG || {}).freeShippingFrom ? `Fri frakt till ombud och paketskåp från ${kr(window.RQ_CONFIG.freeShippingFrom)}, annars från 49 kr.` : "Leveranssätt, pris och leveranstid visas i kassan innan du betalar."} <a href="#frakt">Om frakt</a></span></li>
              <li>${ic.undo}<span>${((window.RQ_CONFIG || {}).delivery || {}).openPurchaseDays ? `${window.RQ_CONFIG.delivery.openPurchaseDays} dagars öppet köp. Du ångrar med en knapp och returen går till en adress i Sverige.` : "14 dagars ångerrätt. Du ångrar med en knapp."} <a href="#returer">Om returer</a></span></li>
              <li>${ic.lock}<span>Säker betalning i Shopifys kassa. Vi ser aldrig ditt kort.</span></li>
            </ul><p class="small"><a href="#frakt">Frakt och leverans</a> · <a href="#returer">Returer och återbetalning</a> · <a href="#angra">Ångra avtalet här</a></p></div>
            </div>
          </div>
        </section>

        ${pairs.length && !out ? `<section class="sec tight kalk"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">Passar ihop</h2><p>Bocka ur det du inte vill ha. Du kan ändra antal i varukorgen.</p></div><a class="link" data-rmv href="${RQ.roomHref(p, asked)}">Bygg en look i ditt rum</a></div>
          <div class="look"><div class="look-items">${look.map((x, i) => `<label class="look-item"><input type="checkbox" data-look="${x.handle}" checked><img${RQ.isPrint(x) ? ' class="cutph"' : ""} src="${RQ.thumb(x)}" alt="" loading="lazy" decoding="async" width="600" height="750"><span class="nm">${i === 0 ? "Den här: " : ""}${esc(x.name)}</span><span class="pr">${kr(x.price)}</span>${i && RQ.why && !RQ.why.rejected(x.handle) ? `<span class="why">${esc(RQ.why.of(x, { mine: false, used: pairUsed }) || `Samma stil: ${RQ.STYLES[x.styles.find((st) => p.styles.includes(st))].name}`)}</span>` : ""}</label>`).join("")}</div>
          <div class="look-sum"><div class="sum total"><span>Totalt</span><span id="lookTotal">${kr(look.reduce((s, x) => s + x.price, 0))}</span></div><button class="btn block" type="button" id="lookAdd">Lägg ${look.length} produkter i varukorgen</button></div></div></div></section>` : ""}
        ${related.length ? `<section class="sec tight" id="related"><div class="wrap"><div class="sec-row"><div class="sec-head"><h2 class="h2">Liknande produkter</h2></div><a class="link" href="#kategori-${c.id}">Visa alla</a></div>${RQ.grid(related.slice(0, 4), "", false, RQ.why ? RQ.why.shop() : null)}</div></section>` : ""}
        ${seen.length ? `<section class="sec tight" style="padding-top:0"><div class="wrap"><div class="sec-head"><h2 class="h3">Du har tittat på</h2></div>${RQ.grid(seen)}</div></section>` : ""}
        <div class="buybar" id="buybar"><div class="bb-p"><img ${asked != null && v0.pic ? RQ.vImg(p, i0) : `${PRINT(p) ? 'class="cutph" ' : ""}src="${RQ.thumb(p)}"`} alt="" width="600" height="750" decoding="async"><div class="bb-t"><b>${esc(p.name)}</b><span><span id="bbPrice">${kr(v0.price)}</span><span id="bbVar">${asked != null ? ` · ${esc(v0.title)}` : ""}</span></span></div></div><button class="btn sm" type="button" id="add2">Lägg i varukorgen</button></div>
        <script type="application/ld+json">${RQ.ld(ld)}</script>`,
      mount(root) {
        let variant = v0.id, lookUpd = () => {};
        const now = () => S.variantById(variant).variant, isGone = () => out || !!now().soldOut;
        part("size", () => RQ.sizeDress(root));
        /* each part starts on its own: one that fails leaves the rest of the page working (RQ.part) */
        let io2 = null, offCart = null, lookOff = null, offScroll = null;
        part("gallery", () => {
        const grid = $("#pgGrid", root);
        const items = () => $$(".pg-item:not(.pg-film)", grid);
        const lbList = () => items().map((b) => { const g = gal[+b.dataset.gi]; const im = $("img", b); return { src: im.currentSrc || im.src, thumb: g.thumb, alt: im.alt, cut: !!g.cut }; });
        // open the lightbox on click, loupe on hover (fine pointers only)
        grid.addEventListener("click", (e) => { const b = e.target.closest(".pg-item:not(.pg-film)"); if (!b) return; RQ.lightbox.open(lbList(), items().indexOf(b), p.name); });
        const fine = matchMedia("(hover:hover) and (pointer:fine)").matches && innerWidth > 900;
        if (fine) {
          // the loupe starts only once the pointer really moves on a picture: arriving from a card with the pointer already there must show the whole picture
          let zt = null, at = null;
          grid.addEventListener("mousemove", (e) => { const b = e.target.closest(".pg-item"); if (!b) return; const r = b.getBoundingClientRect(); b.style.setProperty("--zx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%"); b.style.setProperty("--zy", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
            if (!at) at = [e.clientX, e.clientY];
            if (Math.abs(e.clientX - at[0]) + Math.abs(e.clientY - at[1]) < 4 || zt || b.classList.contains("zooming")) return;
            zt = setTimeout(() => { zt = null; b.classList.add("zooming"); }, 380); });
          grid.addEventListener("mouseout", (e) => { const b = e.target.closest(".pg-item"); if (!b || b.contains(e.relatedTarget)) return; clearTimeout(zt); zt = null; b.classList.remove("zooming"); });
        }
        // drop images that do not exist yet (lazy images never fire an error off screen)
        items().slice(1).forEach((b) => { const t = new Image(); t.onerror = () => { b.remove(); paintDots(); }; t.src = $("img", b).getAttribute("src"); });
        // phones: dots follow the carousel
        const dots = $("#pgDots", root), sw = $("#lightSw", root);
        const paintDots = () => { const n = $$(".pg-item", grid).length; if (dots.children.length !== n) dots.innerHTML = Array.from({ length: n }, () => "<i></i>").join(""); const i = Math.round(grid.scrollLeft / Math.max(1, grid.clientWidth)); [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i)); if (sw) sw.classList.toggle("away", i !== 0); };
        grid.addEventListener("scroll", () => requestAnimationFrame(paintDots), { passive: true });
        setTimeout(paintDots, 300); setTimeout(paintDots, 1500);
        // lamps: switch the light on the first image
        if (sw) {
          const off = gal.find((g) => g.k === "off"), main = gal.find((g) => g.k === "main");
          const pre = new Image(); pre.onload = () => (sw.hidden = false); pre.src = off.src;
          sw.addEventListener("click", () => {
            const on = sw.getAttribute("aria-pressed") !== "true";
            sw.setAttribute("aria-pressed", on); $("span", sw).textContent = on ? "Lampan är tänd" : "Lampan är släckt";
            const im = $(".pg-item img", grid); im.style.opacity = 0;
            setTimeout(() => { im.src = on ? main.src : off.src; im.alt = on ? main.alt : off.alt; im.style.opacity = 1; }, 220);
          });
        }
        });
        part("colours", () => {
        /* a colour with a picture of its own (from Shopify): the first picture becomes that one */
        const showPic = (k) => { const g = k && gal.find((x) => x.k === k), im = $(".pg-item img", $("#pgGrid", root)); if (!g || !im) return;
          if (g.set) im.setAttribute("srcset", g.set); else im.removeAttribute("srcset"); im.src = g.src; im.alt = g.alt; im.classList.toggle("cutph", !!g.cut); im.closest(".pg-item").dataset.gi = gal.indexOf(g);
          $("#vnote", root).hidden = true; $("#pgGrid", root).scrollTo({ left: 0, behavior: "auto" }); };
        $$("[data-v]", $(".pinfo", root)).forEach((b) => b.addEventListener("click", () => {
          variant = b.dataset.v; $$("[data-v]", $(".pinfo", root)).forEach((x) => x.setAttribute("aria-checked", x === b));
          const vt = S.variantById(variant).variant.title;
          $("#vname", root).textContent = vt;
          /* the address follows the choice, so that a shared link opens the same colour */
          const vi = +variant.split("::")[1]; if (!location.hash) { try { const q = new URLSearchParams(location.search); q.set("val", S.slug(vt)); history.replaceState(history.state, "", location.pathname + "?" + q); } catch (e) {} }
          $$(".pinroom,.roomcta,[data-rmv]", root).forEach((a) => a.setAttribute("href", RQ.roomHref(p, vi))); /* it comes into the room as it was chosen */
          /* a size has measurements of its own */
          { const z = S.sizeOf(p, vi), f = $(".szf", root); if (z && z.w && p.vinfo) { const m = S.measure(p, z); $$("[data-mt]", root).forEach((x) => (x.textContent = m.t)); $$("[data-mtof]", root).forEach((x) => (x.textContent = `(${m.of})`)); if (f) { f.outerHTML = RQ.sizeFig({ ...p, size: z }, vi); RQ.sizeDress(root); } const hb = $("#hfBox", root); if (hb && RQ.homeFit) hb.innerHTML = part("homefit", () => RQ.homeFit.html(p, vi)); } }
          /* there is one set of photos: say which colour they show, and carry the choice to the buy bar */
          $("#vnote", root).hidden = !isCol || variant === vs[0].id; $("#bbVar", root).textContent = " · " + vt; paintGone(); lookUpd();
          /* a variant with its own price (a bigger size): the price, the sale line and the buy bar follow the choice */
          if (p.vinfo) { const vv = S.variantById(variant).variant, pl = $(".priceline", root), tmp = document.createElement("span"); tmp.innerHTML = RQ.priceHtml(p, "pdp", vv);
            $$(".low30", pl).forEach((x) => x.parentNode.removeChild(x)); $(".pprice", pl).replaceWith(...tmp.childNodes); $("#bbPrice", root).textContent = kr(vv.price);
            const sn = $(".ship-note", root); if (sn) sn.outerHTML = RQ.shipNote(p, vv.price);
            showPic(vv.pic); { const g = RQ.varPic(p, vi), im = $("#buybar img", root); if (g && im) { im.src = g.thumb; im.classList.toggle("cutph", !!g.cut); } } }
        }));
        });
        const q = $("#qty", root), qNote = $("#qtyNote", root), MAXQ = 99;
        /* the field always shows what will be added: whole numbers from 1 to 99, corrected in the field itself */
        const qty = () => { const n = Math.round(+String(q.value).replace(",", ".")); const v = !isFinite(n) || n < 1 ? 1 : Math.min(MAXQ, n); if (String(v) !== q.value) q.value = v; qNote.textContent = n > MAXQ ? `Max ${MAXQ} per produkt.` : ""; return v; };
        q.addEventListener("change", qty);
        $$("[data-q]", root).forEach((b) => b.addEventListener("click", () => { q.value = (Math.round(+q.value) || 1) + +b.dataset.q; $("#qtySaid", root).textContent = `Antal: ${qty()}`; }));
        /* tableware (founder 7 dec): choose how many you lay the table for and the number and the sum follow, so a whole table
           is one choice. Changing the number by hand lets go of the choice */
        if (p.cover) { const kuvSay = () => { const n = qty(), k = n / p.cover, hit = [2, 4, 6, 8].includes(k); $$("[data-kuv]", root).forEach((c) => c.setAttribute("aria-pressed", String(hit && +c.dataset.kuv === k)));
            $("#kuvN", root).textContent = hit ? `${k} kuvert` : "välj antal"; $("#kuvSum", root).textContent = n > 1 ? `${n} st, ${kr(n * now().price)}` : ""; };
          $$("[data-kuv]", root).forEach((c) => c.addEventListener("click", () => { q.value = +c.dataset.kuv * p.cover; kuvSay(); }));
          q.addEventListener("change", kuvSay); $$("[data-q]", root).forEach((b2) => b2.addEventListener("click", kuvSay)); }
        let putDone = false; // set once this page has put the thing in the cart (Gå till kassan must not add it twice)
        const put = () => { putDone = true; const want = qty(), line = S.cartLines().find((l) => l.id === variant), room = MAXQ - (line ? line.quantity : 0), n = Math.min(want, room);
          if (n < 1) { qNote.textContent = `Du har redan ${MAXQ} i varukorgen. Det är max per produkt.`; return 0; }
          S.addToCart(variant, n); q.value = 1; qNote.textContent = n < want ? `Max ${MAXQ} per produkt. Vi lade till ${n}.` : ""; return n; };
        /* the buy bar follows the cart: once this colour lies there, it shows the way to the cart instead of adding a second one unasked */
        const bar2 = $("#add2", root);
        const paintBar = () => { if (bar2.classList.contains("done")) return; const g = isGone(), inC = !g && S.cartLines().some((l) => l.id === variant);
          bar2.disabled = g && (!RQ.notify || RQ.notify.has(RQ.notify.key(p, vs.findIndex((v) => v.id === variant)))); if (g) { bar2.removeAttribute("data-open-cart"); bar2.classList.add("ghost"); bar2.textContent = bar2.disabled ? "Slut just nu" : "Säg till mig"; return; }
          bar2.toggleAttribute("data-open-cart", inC); bar2.classList.toggle("ghost", inC); bar2.textContent = inC ? "I varukorgen · Visa" : "Lägg i varukorgen"; };
        /* a colour or a size that is sold out can still be looked at: no number, no buy button, but a mail when it is back */
        const paintGone = () => { const g = isGone(), b = $("#add", root), nt = $("#outNote", root), vi = vs.findIndex((v) => v.id === variant);
          $(".pinfo", root).classList.toggle("gone", g); b.disabled = g; b.classList.remove("done"); b.textContent = g ? "Slut just nu" : "Lägg i varukorgen"; if (b.dataset.label) b.dataset.label = b.textContent;
          if (nt) { nt.hidden = !g; if (g && nt.dataset.vi !== String(vi)) { nt.dataset.vi = vi; $("[data-nt]", nt).innerHTML = RQ.notify.html(p, vi, true); } } paintBar(); };
        { const l = $("#seeLike", root), r = $("#toRev", root), go = (el) => el && el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          if (l) l.addEventListener("click", () => go($("#related", root))); if (r) r.addEventListener("click", () => { $("#ptb-om", root).click(); go($("#pRev", root)); }); }
        const add = (btn) => { if (isGone()) { const f = $("#outNote input", root); if (f) { f.scrollIntoView({ block: "center", behavior: "auto" }); f.focus({ preventScroll: true }); } return; } if (btn.classList.contains("done") || btn.hasAttribute("data-open-cart")) return; if (put()) { RQ.confirmAdd(btn, p.name); clearTimeout(bar2._pb); bar2._pb = setTimeout(paintBar, 1850); } };
        $("#add", root).addEventListener("click", (e) => add(e.currentTarget)); $("#add2", root).addEventListener("click", (e) => add(e.currentTarget));
        $("#buyNow", root).addEventListener("click", () => { if (isGone()) return; if (!putDone && !S.cartLines().some((l) => l.id === variant)) put(); location.hash = "#kassa"; }); // already added on this page: go, do not add it again
        part("share", () => {
        /* share: the phone's own share sheet where there is one, otherwise the address is copied */
        $("#shareBtn", root).addEventListener("click", async () => {
          const url = location.href.split("#")[0], data = { title: p.name, text: `${p.name} från RumIQ`, url };
          try { if (navigator.share) { await navigator.share(data); return; } await navigator.clipboard.writeText(url); RQ.toast("Länken är kopierad."); }
          catch (e) { if (e && e.name === "AbortError") return; RQ.toast("Det gick inte att dela. Kopiera adressen i adressfältet."); }
        });
        });
        part("lists", () => {
        // save in a room (named lists)
        const panel = $("#listPanel", root), srb = $("#saveRoomBtn", root);
        srb.addEventListener("click", () => { const open = panel.hidden; panel.hidden = !open; srb.setAttribute("aria-expanded", open); });
        const repaint = () => { panel.innerHTML = listPanel(p); const n = S.listsWith(p.handle).length; $("span", srb).textContent = "Lägg i lista" + (n ? ` (${n})` : ""); };
        panel.addEventListener("change", (e) => { const cb = e.target.closest("[data-list]"); if (!cb) return; const on = S.toggleInList(cb.dataset.list, p.handle); RQ.toast(on ? "Sparad i listan." : "Borttagen ur listan."); repaint(); });
        panel.addEventListener("click", (e) => { const b = e.target.closest("[data-newlist]"); if (!b) return; const l = S.createList(b.dataset.newlist); S.toggleInList(l.id, p.handle); RQ.toast(`Sparad i ${esc(l.name)}.`); repaint(); });
        panel.addEventListener("submit", (e) => { e.preventDefault(); const v = $("#nl", root).value.trim(); if (!v) return; const l = S.createList(v); S.toggleInList(l.id, p.handle); RQ.toast(`Sparad i ${esc(l.name)}.`); repaint(); });
        });
        // complete the look
        part("look", () => { const lt = $("#lookTotal", root);
        if (lt) {
          // the button counts only what is not in the cart yet; once all of the chosen lies there, it shows the cart
          // what already lies in the cart is marked as the look rows do, has no box to tick and is not in the sum, which then says what is added
          const prc = (h) => (h === p.handle ? now().price : RQ.byHandle(h).price);
          const upd = lookUpd = () => { const b = $("#lookAdd", root); if (!b || !b.isConnected) return; // the page may have gone meanwhile
            { const me = $(`[data-look="${p.handle}"]`, root), g = isGone(), inC = S.cartLines().some((l) => l.product.handle === p.handle); if (me && !inC) { if (g !== me.disabled) { me.disabled = g; me.checked = !g; } $(".pr", me.closest(".look-item")).textContent = g ? "Slut just nu" : kr(prc(p.handle)); } }
            const have = new Set(S.cartLines().map((l) => l.product.handle)), boxes = $$("[data-look]", root);
            boxes.forEach((x) => { const c = have.has(x.dataset.look), it = x.closest(".look-item"); if (it.classList.contains("in") === c) return; it.classList.toggle("in", c); x.hidden = x.disabled = c; if (c) x.checked = true;
              $(".pr", it).innerHTML = c ? `<span class="lp-have"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>I varukorgen</span>` : kr(prc(x.dataset.look)); });
            const sel = boxes.filter((x) => x.checked && !have.has(x.dataset.look)).map((x) => RQ.byHandle(x.dataset.look)), anyIn = boxes.some((x) => have.has(x.dataset.look)), allIn = boxes.every((x) => have.has(x.dataset.look));
            lt.textContent = kr(sel.reduce((s, x) => s + prc(x.handle), 0)); lt.previousElementSibling.textContent = anyIn ? "Att lägga till" : "Totalt";
            if (b.classList.contains("done")) return;
            const n = sel.length; b.toggleAttribute("data-open-cart", allIn); b.classList.toggle("ghost", allIn);
            b.textContent = allIn ? "Visa varukorgen" : !n ? "Välj minst en produkt" : `Lägg ${n} ${n === 1 ? "produkt" : "produkter"} i varukorgen`; b.disabled = !allIn && !n; };
          root.addEventListener("change", (e) => { if (e.target.matches("[data-look]")) upd(); });
          $("#lookAdd", root).addEventListener("click", (e) => { const b = e.currentTarget; if (b.hasAttribute("data-open-cart")) return; const sel = $$("[data-look]:checked", root).map((x) => (x.dataset.look === p.handle ? variant : x.dataset.look)); RQ.addMany(sel, b); }); // this product in the colour chosen above; nothing already in the cart twice
          upd(); let lookT = null; lookOff = S.onChange((w) => { if (w === "cart") { setTimeout(upd); clearTimeout(lookT); lookT = setTimeout(upd, 1700); } }); // again once the button has said "added"
        }
        });
        part("buybar", () => {
        // sticky buy bar once the buy button scrolls away (desktop); always on phones
        const bar = $("#buybar", root);
        /* on a phone it comes once the customer has started to scroll: on a short screen, at first load it would lie over the name and the price (D9) */
        let lastE = null; const showBar = () => { const e = lastE; if (e) bar.classList.toggle("show", e.intersectionRatio < 0.9 && (e.boundingClientRect.top < 0 || (matchMedia("(max-width:900px)").matches && (scrollY > 40 || (innerHeight >= 700 && e.boundingClientRect.bottom > innerHeight - 4))))); /* a phone where the buy button starts below the first screen: the bar from the start (review); not on a short screen, where it would lie over the name (D9) */ };
        io2 = new IntersectionObserver(([e]) => { lastE = e; showBar(); }, { threshold: [0, 0.9] });
        const onSc = () => { if (scrollY > 40) { removeEventListener("scroll", onSc); showBar(); } }; addEventListener("scroll", onSc, { passive: true }); offScroll = () => removeEventListener("scroll", onSc);
        io2.observe($("#add", root));
        paintBar(); { const nt = $("#outNote", root); if (nt && gone0) nt.dataset.vi = i0; } offCart = S.onChange((w) => { if (w === "cart") setTimeout(paintBar); }); // after the tap that added it has run its course
        });
        return () => { if (io2) io2.disconnect(); if (offCart) offCart(); if (offScroll) offScroll(); clearTimeout(bar2._pb); if (lookOff) lookOff(); };
      },
    };
  };

  /* a guest who has kept something: a calm line about the account, never a stop */
  RQ.keepNudge = (back) => `<div class="sv-login"><div><b>Ta med dig det du sparat.</b><span>Logga in så finns allt i din profil, på mobilen och på datorn.</span></div><a class="btn sm" href="#logga-in" data-after="${back}">Logga in</a></div>`;
  V.onskelista = () => {
    const lists = S.lists();
    let active = RQ.ss.get("rumiq-list") || "fav";
    if (active !== "fav" && !lists.some((l) => l.id === active)) active = "fav";
    const cur = active === "fav" ? { id: "fav", name: "Allt sparat", handles: S._wish } : lists.find((l) => l.id === active);
    const items = cur.handles.map(RQ.byHandle).filter(Boolean);
    const now = RQ.listNow(items.map((p) => p.handle)), inn = !!S.customer(), none = !S._wish.length && !lists.length; /* nothing saved yet: one thing to do, no form for lists */
    return { title: (inn ? "Mina listor" : "Sparat") + " · RumIQ",
      html: `${head(crumbs(inn ? [["Hem", "hem"], ["Min profil", "mitt-hem"], ["Mina listor"]] : [["Hem", "hem"], ["Sparat"]]), inn ? "Mina listor" : "Sparat", inn && RQ.auth && RQ.auth.follows && RQ.auth.follows() ? "Det du har sparat och dina egna listor, till exempel en per rum. Allt följer med ditt konto." : "Det du har sparat och dina egna listor, till exempel en per rum. Allt finns kvar i den här webbläsaren.")}
      <section class="wrap" style="padding-bottom:6rem">${!inn && S._wish.length ? RQ.keepNudge("onskelista") : ""}
        ${none ? `<div class="empty"><h2 class="h3">Inget sparat än.</h2><p>Tryck på hjärtat på en produkt, så hamnar den här.</p><a class="btn ghost" href="#butik">Utforska butiken</a></div>${RQ.svepNudge ? RQ.svepNudge() : ""}` : `<div class="listtabs" role="group" aria-label="Dina listor"><button class="chip" type="button" data-tab="fav" aria-pressed="${active === "fav"}">Allt sparat (${S._wish.length})</button>${lists.map((l) => `<button class="chip" type="button" data-tab="${l.id}" aria-pressed="${active === l.id}">${esc(l.name)} (${l.handles.length})</button>`).join("")}
          <form id="mkList" style="display:flex;gap:.4rem"><label class="sr" for="mkl">Ny lista</label><input id="mkl" placeholder="Ny lista" maxlength="40" style="min-height:var(--field-h-s);padding-block:0;width:11rem"><button class="chip" type="submit">Skapa</button></form></div>
        <div class="listhead"><div><h2 class="h3">${esc(cur.name)}</h2>${items.length ? `<p class="small">${[`<span>${now.n} ${now.n === 1 ? "produkt" : "produkter"}</span>`, now.price, now.out].filter(Boolean).join(" · ")}</p>` : ""}</div>
          <div class="ctrl-row" style="margin:0">${items.length ? `${now.left ? `<button class="btn sm" type="button" id="allCart">${now.label}</button>` : ""}<button class="btn ghost sm" type="button" data-room-all="${items.slice(0, 8).map((p) => p.handle).join(",")}">Se dem i ditt rum</button><button class="btn ghost sm" type="button" id="share">Dela listan</button>` : ""}${active !== "fav" ? `<button class="chip" type="button" id="ren">Byt namn</button><button class="chip" type="button" id="del">Ta bort listan</button>` : ""}</div></div>
        ${items.length ? RQ.grid(items) + (active === "fav" && RQ.priceWatch ? `<div style="margin-top:2rem">${RQ.priceWatch.html(items.map((x) => x.handle))}</div>` : "") : `<div class="empty"><h3>Listan är tom</h3><p>${active === "fav" ? "Tryck på hjärtat på en produkt för att spara den här." : "Öppna en produkt och välj Spara i ett rum."}</p><a class="btn ghost" href="#butik">Utforska butiken</a></div>${active === "fav" && RQ.svepNudge ? RQ.svepNudge() : ""}`}`}
      </section>`,
      mount(root) {
        if (none) return;
        root.addEventListener("click", (e) => { const t = e.target.closest("[data-tab]"); if (t) { RQ.ss.set("rumiq-list", t.dataset.tab); RQ.router(); } });
        $("#mkList", root).addEventListener("submit", (e) => { e.preventDefault(); const v = $("#mkl", root).value.trim(); if (!v) return; const l = S.createList(v); RQ.ss.set("rumiq-list", l.id); RQ.router(); });
        const ac = $("#allCart", root); if (ac) ac.addEventListener("click", () => RQ.addMany(items.map((p) => p.handle), ac, cur.name)); // addMany ignores a double tap
        if (ac && RQ.addAllBtn) RQ.addAllBtn(ac, () => items.filter((p) => !S.isSoldOut(p)).map((p) => p.handle), () => now.label);
        const sh = $("#share", root); if (sh) sh.addEventListener("click", () => RQ.shareWishLink(sh, items.map((p) => p.handle), active === "fav" ? null : cur.name)); /* the same link as in the profile: opens the list with pictures and prices of the day */
        const rn = $("#ren", root); if (rn) rn.addEventListener("click", () => { const h = $(".listhead h2", root); h.innerHTML = `<form id="rnf" style="display:flex;gap:.4rem"><input aria-label="Listans namn" value="${esc(cur.name)}" maxlength="40" style="padding:.5rem .9rem"><button class="chip" type="submit">Spara</button></form>`; $("#rnf", root).addEventListener("submit", (ev) => { ev.preventDefault(); const v = ev.currentTarget.querySelector("input").value.trim(); if (v) S.renameList(cur.id, v); RQ.router(); }); });
        let armed = false; const dl = $("#del", root); if (dl) dl.addEventListener("click", () => { if (!armed) { armed = true; dl.textContent = "Klicka igen för att ta bort"; return; } S.deleteList(cur.id); RQ.ss.set("rumiq-list", "fav"); RQ.router(); });
      } };
  };
  /* ---------------- magazine */
  // reading time counted from the text itself (200 words a minute), so a short text does not claim four minutes
  const readMin = (a) => Math.max(1, Math.round(String(a.body || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length / 200));
  RQ.magCard = (a) => `<a class="mag" href="#artikel-${a.slug}"><div class="im"><img src="${a.img}" srcset="${RQ.srcset(a.img)}" sizes="(max-width: 640px) 92vw, (max-width: 1100px) 46vw, 30vw" alt="" loading="lazy"></div><h3>${esc(a.title)}</h3><p>${esc(a.lead)}</p>${readMin(a) > 1 ? `<span class="min">${readMin(a)} min läsning</span>` : ""}</a>`;
  V.magasin = () => ({ html: `${head(crumbs([["Hem", "hem"], ["Magasin"]]), "Magasin", "Idéer för ditt hem. Korta texter om ljus, material, färg och vardag.")}
      <section class="wrap" style="padding-bottom:6rem"><h2 class="sr">Alla artiklar</h2><div class="mag-grid mag-lead stagger" data-watch>${RQ.ARTICLES.map(RQ.magCard).join("")}</div></section>` });
  V.artikel = (slug) => {
    const a = RQ.articleBySlug(slug); if (!a) return null;
    const saved = S.savedArticles().includes(slug), savedTxt = () => (S.customer() ? "Sparad i din profil" : "Sparad");
    return { title: `${a.title} · RumIQ Magasin`,
      html: `<header class="page-head wrap" style="padding-bottom:0">${crumbs([["Hem", "hem"], ["Magasin", "magasin"], [a.title]])}<h1 class="h1" style="max-width:22ch">${esc(a.title)}</h1><p class="lead">${esc(a.lead)}</p>
        <div class="ctrl-row"><span class="eyebrow" style="align-self:center">${readMin(a) > 1 ? `${readMin(a)} min läsning` : "Kort läsning"}</span><button class="chip" type="button" id="saveArt" aria-pressed="${saved}">${saved ? savedTxt() : "Spara artikeln"}</button></div></header>
        <div class="wrap"><div class="article-hero reveal"><img src="${a.img.replace("-1200", "-1600")}" srcset="${RQ.srcset(a.img)}" sizes="(min-width: 1400px) 1320px, 94vw" data-else="${a.img}" alt=""></div></div>
        <div class="wrap art-body"><article class="prose art-prose">${a.body}</article>
          <aside class="art-try" aria-labelledby="artTryH"><span class="eyebrow">Mitt rum</span><h2 id="artTryH">Se sakerna hemma hos dig</h2><p>Prova det som passar till artikeln i ett exempelrum eller i en bild av ditt eget rum.</p>
            <div class="art-try-im" aria-hidden="true">${a.picks.map(RQ.byHandle).filter(Boolean).slice(0, 4).map((p) => `<img src="${RQ.cut(p)}" alt="" loading="lazy">`).join("")}</div>
            <button class="btn" type="button" data-room-all="${a.picks.filter((h) => RQ.byHandle(h)).slice(0, 4).join(",")}">Prova i Mitt rum</button></aside></div>
        <section class="sec tight kalk"><div class="wrap"><div class="sec-head"><span class="eyebrow">Från artikeln</span><h2 class="h2">Saker som passar</h2></div>${RQ.grid(a.picks.map(RQ.byHandle).filter(Boolean))}</div></section>
        <section class="sec tight"><div class="wrap"><div class="sec-head"><span class="eyebrow">Läs mer</span><h2 class="h2">Fler artiklar</h2></div><div class="mag-grid">${RQ.ARTICLES.filter((x) => x.slug !== slug).slice(0, 3).map(RQ.magCard).join("")}</div></div></section>`,
      mount(root) { $("#saveArt", root).addEventListener("click", (e) => { const on = S.toggleArticle(slug); e.currentTarget.setAttribute("aria-pressed", on); e.currentTarget.textContent = on ? savedTxt() : "Spara artikeln"; }); },
    };
  };
  V.inspiration = () => ({ html: `${head(crumbs([["Hem", "hem"], ["Rumsinspiration"]]), "Rumsinspiration", "Rum att drömma sig bort i, och idéer att ta med hem. Bilderna är illustrationer.")}
      <section class="wrap"><div class="tiles stagger" data-watch>${RQ.roomsNow().map((r, i) => `<a class="tile ${i === 0 ? "big" : ""}" href="#rum-${r.id}"><img src="assets/img/rum/${r.id}-${i === 0 ? 1600 : 900}.webp" srcset="${RQ.srcset(`assets/img/rum/${r.id}-900.webp`)}" sizes="${i === 0 ? "(max-width:640px) 100vw, 60vw" : "(max-width:640px) 111vw, 56vw"}" alt="" loading="${i < 2 ? "eager" : "lazy"}" decoding="async" width="1600" height="893"><span>${esc(r.name)}<small>${esc(r.lead)}</small></span></a>`).join("")}</div></section>
      <section class="sec"><div class="wrap"><div class="sec-row"><div class="sec-head"><span class="eyebrow">Magasin</span><h2 class="h2">Idéer för ditt hem</h2></div><a class="link arrow" href="#magasin">Alla artiklar</a></div><div class="mag-grid">${RQ.ARTICLES.slice(0, 3).map(RQ.magCard).join("")}</div></div></section>
      <section class="sec kalk"><div class="wrap split"><div><span class="eyebrow">Mitt rum</span><h2 class="h2" style="margin-top:.9rem">Prova idéerna i ditt eget rum</h2><p class="lead" style="margin-top:1rem">Lägg till ett foto av ditt rum och prova produkterna där, eller svep fram din stil först.</p><div class="ctrl-row" style="margin-top:1.6rem"><a class="btn" href="#mitt-rum">Se det i ditt rum</a><a class="btn ghost" href="#svep">Svep fram din stil</a></div></div><div class="im"><img src="assets/img/rum/sovrum-efter-900.webp" srcset="${RQ.srcset("assets/img/rum/sovrum-efter-900.webp")}" sizes="(max-width:900px) 160vw, 90vw" style="object-position:8% 50%" alt="" loading="lazy" decoding="async" width="1600" height="893"></div></div></section>` });

  /* ---------------- info + legal */
  const infoNav = (active) => `<ul class="sidenav"><li><h2>Kundservice</h2></li>${[["kontakt", "Kontakt"], ["onska", "Önska en produkt"], ["faq", "Vanliga frågor"], ["spara-order", "Spåra min beställning"], ["frakt", "Frakt & leverans"], ["returer", "Returer & återbetalning"], ["angra", "Ångra avtalet här"], ["betalning", "Betalning"], ["sa-fungerar-det", "Så fungerar RumIQ"], ["om", "Om RumIQ"], ["app", "RumIQ som app"]].map(([h, t]) => `<li><a class="${h === active ? "on" : ""}" href="#${h}"${h === active ? ' aria-current="page"' : ""}>${t}</a></li>`).join("")}
    <li><h2 style="margin-top:1rem">Juridisk information</h2></li>${Object.entries(RQ.LEGAL).map(([k, v]) => `<li><a class="${"juridik-" + k === active ? "on" : ""}" href="#juridik-${k}"${"juridik-" + k === active ? ' aria-current="page"' : ""}>${v.title}</a></li>`).join("")}</ul>`;
  /* a wide screen: the right side of a text page carries the short answers, each a way further */
  const infoAside = (route) => { if (route === "kontakt") return ""; /* the contact page has its own column */ const C = window.RQ_CONFIG || {}, d = C.delivery || {}, sh = C.shipping || {};
    const rows = [["frakt", "Leverans", `${d.minDays}–${d.maxDays} arbetsdagar`], ["frakt", "Frakt", `Från ${sh.pickup}\u00a0kr` + (C.freeShippingFrom ? `, fri till ombud från ${C.freeShippingFrom}\u00a0kr` : "")], d.openPurchaseDays ? ["returer", "Öppet köp", `${d.openPurchaseDays} dagar`] : ["juridik-angerratt", "Ångerrätt", `${d.withdrawalDays} dagar`], ["kontakt", "Hjälp", (C.company || {}).email || "support@rumiq.se"]];
    return `<aside class="info-aside" aria-label="Kort och gott"><h2>Kort och gott</h2><ul>${rows.map(([h, k, v]) => `<li><a href="#${h}"><span>${k}</span><b>${esc(v)}</b></a></li>`).join("")}</ul><a class="lnk" href="#kontakt">Kontakta oss</a></aside>`; };
  RQ.infoPage = (route, kicker, title, lead, body, mount) => ({ title: `${title} · RumIQ`, html: `${head(crumbs([["Hem", "hem"], [title]]), esc(title), lead)}<section class="wrap layout-side${route === "kontakt" ? " two" : ""}" style="padding-bottom:6rem">${infoNav(route)}<div class="prose">${body}</div>${infoAside(route)}</section>`, mount });
  Object.entries(RQ.INFO).forEach(([k, v]) => {
    V[k] = () => (v.page ? { title: `${v.title} · RumIQ`, html: `${head(crumbs([["Hem", "hem"], [v.title]]), esc(v.title), v.lead)}${v.page()}` } : RQ.infoPage(k, v.kicker, v.title, v.lead, v.html(), k === "kontakt" ? mountContact : v.mount || null));
  });
  /* ---------------- the footer on a phone: each list folds under its heading, so the page ends in one screen */
  (() => {
    const cols = $$("footer.site .cols > div:not(.brand)"); if (!cols.length) return;
    const mq = matchMedia("(max-width: 640px)");
    cols.forEach((col, i) => {
      const h = $("h2", col), ul = $("ul", col); if (!h || !ul || $("button", h)) return;
      ul.id = ul.id || "fcol" + i;
      const b = document.createElement("button"); b.type = "button"; b.className = "fold-btn"; b.setAttribute("aria-controls", ul.id);
      b.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'; b.firstChild.textContent = h.textContent; h.textContent = ""; h.appendChild(b);
      b.addEventListener("click", () => { if (b.disabled) return; const on = !col.classList.contains("open"); col.classList.toggle("open", on); b.setAttribute("aria-expanded", on); });
    });
    const set = () => { cols.forEach((col) => { const b = $("h2 button", col); if (!b) return; if (mq.matches) { b.disabled = false; b.setAttribute("aria-expanded", col.classList.contains("open")); } else { b.disabled = true; b.removeAttribute("aria-expanded"); } }); };
    set(); if (mq.addEventListener) mq.addEventListener("change", set); else if (mq.addListener) mq.addListener(set);
  })();
  { const y = $("#yr"), n = new Date().getFullYear(); if (y && n > +y.textContent) y.textContent = n; }
  /* ---------------- the site as an app: installed from the browser, no app store */
  const PWA = (RQ.pwa = { ev: null, standalone: () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; } } });
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); PWA.ev = e; document.documentElement.classList.add("can-install"); const b = $("#appInstall"); if (b) b.hidden = false; });
  addEventListener("appinstalled", () => { PWA.ev = null; document.documentElement.classList.remove("can-install"); RQ.toast && RQ.toast("RumIQ finns nu på din hemskärm."); const b = $("#appInstall"); if (b) b.hidden = true; });
  /* the installed app on an iPhone has no Back button of its own: it gets one beside the logo (a swipe from the edge works too) */
  if (navigator.standalone === true) (() => {
    const logo = $("#nav .nav-logo"), box = document.createElement("div"), b = document.createElement("button"); box.className = "app-lead";
    b.type = "button"; b.className = "iconbtn app-back"; b.setAttribute("aria-label", "Tillbaka"); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>';
    logo.replaceWith(box); box.append(b, logo);
    b.addEventListener("click", () => { const was = location.href; history.back(); setTimeout(() => { if (location.href === was) RQ.go("hem"); }, 450); });
  })();
  /* An app can lie open for days. If RumIQ has been published again meanwhile, the next link loads the page anew instead of
     drawing it with the old code (tools/build.py writes assets/version.json). Asked at most every 30 minutes. */
  const VER = (RQ.version = { at: Date.now(), old: false,
    mine: () => [...document.querySelectorAll('script[src],link[rel=stylesheet]')].map((n) => n.src || n.href).concat(window.RQ_TOOLS_SRC || "").join(" "),
    look() { if (VER.old || Date.now() - VER.at < 18e5 || navigator.onLine === false) return Promise.resolve(); VER.at = Date.now();
      return fetch("assets/version.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).then((j) => { const m = VER.mine(); VER.old = Object.keys(j).some((n) => m.includes(n + "?v=") && !m.includes(n + "?v=" + j[n])); }).catch(() => {}); },
    now: () => VER.old && navigator.onLine !== false && !(RQ.skapa && RQ.skapa.busy && RQ.skapa.busy()) });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") VER.look(); });
  if ("serviceWorker" in navigator && !navigator.webdriver && window.isSecureContext) {
    addEventListener("load", () => { try { navigator.serviceWorker.register("sw.js").catch(() => {});
      /* the files of this first visit, and the start page, are kept as well (sw.js) */
      navigator.serviceWorker.ready.then((reg) => setTimeout(() => { if (!reg.active || navigator.onLine === false || RQ.ss.get("rumiq-kept")) return; RQ.ss.set("rumiq-kept", "1");
        const used = performance.getEntriesByType("resource").map((r) => r.name).filter((u) => u.startsWith(location.origin) && (/[?&]v=/.test(u) || /\.(woff2|json)(\?|$)/.test(u)));
        const tools = window.RQ_TOOLS_SRC ? [new URL(window.RQ_TOOLS_SRC, document.baseURI).href] : [];
        reg.active.postMessage({ rumiqKeep: [document.baseURI, location.href.split("#")[0], ...tools, ...used] }); }, 2500)).catch(() => {}); } catch (e) {} });
  }
  /* the network went away, or came back: said once, in words */
  let gone = false;
  addEventListener("offline", () => { gone = true; RQ.toast("Du är utan nät just nu. Det du har sparat finns kvar.", 5000); });
  addEventListener("online", () => { if (gone) RQ.toast("Nätet är tillbaka."); gone = false; });
  V.app = () => {
    const ua = navigator.userAgent || "", ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const iosSafari = ios && !/CriOS|FxiOS|EdgiOS/.test(ua);
    const body = PWA.standalone() ? `<div class="app-done"><h2>Du använder redan appen</h2><p>Du har öppnat RumIQ från hemskärmen. Allt du sparar finns kvar här och på sajten.</p><a class="btn" href="#butik">Till butiken</a></div>` : `
      <div class="app-show" aria-hidden="true"><div class="app-tel"><img src="assets/brand/rumiq-r.svg" alt="" width="64" height="64"><b>RumIQ</b><span>Se ditt hem innan du köper.</span><i></i></div><div class="app-ico"><img src="assets/brand/icon-192.png" alt="" width="96" height="96"><span>RumIQ</span></div></div>
      <p class="app-lead">Lägg RumIQ på hemskärmen, så öppnas butiken i helskärm med ett tryck, precis som en app. Den tar nästan ingen plats och uppdateras av sig själv.</p>
      <div class="app-cta"><button class="btn" type="button" id="appInstall"${PWA.ev ? "" : " hidden"}>Installera RumIQ</button></div>
      <h2>På iPhone och iPad</h2>
      <ol class="app-steps"><li>${iosSafari ? "Öppna sajten i Safari." : "Öppna sajten i Safari. På nyare iPhone går det också i Chrome."}</li><li>Tryck på dela-knappen, längst ner eller uppe till höger.</li><li>Välj ”Lägg till på hemskärmen” och tryck ”Lägg till”.</li></ol>
      <h2>På Android</h2>
      <ol class="app-steps"><li>Öppna sajten i Chrome.</li><li>Öppna menyn med tre prickar och välj ”Installera app” eller ”Lägg till på startskärmen”. Ibland finns också knappen ”Installera RumIQ” överst på den här sidan.</li></ol>
      <h2>På datorn</h2>
      <p>I Chrome och Edge finns en installera-ikon till höger i adressfältet. Då öppnas RumIQ i ett eget fönster.</p>
      <h2>Bra att veta</h2>
      <ul><li>Appen och sajten är samma sak. Dina favoriter, ditt rum och din varukorg följer med.</li><li>Sidor du har besökt går att läsa även utan nät. För att handla behövs nät.</li><li>Vill du ta bort den gör du som med en vanlig app.</li></ul>`;
    return RQ.infoPage("app", "RumIQ", "RumIQ som app", "Ha butiken ett tryck bort, utan att ladda ner något från App Store eller Google Play.", body, (root) => {
      const b = $("#appInstall", root); if (!b) return;
      b.addEventListener("click", async () => {
        const ev = PWA.ev; if (!ev) { b.hidden = true; return; }
        PWA.ev = null; b.hidden = true;
        try { ev.prompt(); const r = await ev.userChoice; if (r && r.outcome !== "accepted") { PWA.ev = null; RQ.toast && RQ.toast("Du kan installera när du vill, här eller i webbläsarens meny."); } } catch (e) {}
      });
    });
  };
  V.juridik = (k) => { const v = Object.keys(RQ.LEGAL).includes(k) && RQ.LEGAL[k]; if (!v) return null; return RQ.infoPage("juridik-" + k, "Juridisk information", v.title, v.lead, v.html()); };
  // a message under the field it belongs to (the box is made on first use), and the field marked for screen readers
  // a form's one status line tells what is wrong: the field is marked, tied to the message and gets the focus (3.3.1)
  RQ.badField = (el, st, msg) => {
    if (!st.id) st.id = "st-" + Math.random().toString(36).slice(2, 7); if (!st.getAttribute("role")) st.setAttribute("role", "alert");
    st.textContent = msg; el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", st.id); el.focus();
    el.addEventListener(el.type === "checkbox" ? "change" : "input", () => { el.removeAttribute("aria-invalid"); el.removeAttribute("aria-describedby"); }, { once: true });
    return false;
  };
  RQ.fieldErr = (el, msg) => {
    let box = el.parentNode.querySelector(".ferr");
    if (!box) { box = document.createElement("span"); box.className = "ferr"; box.id = "fe-" + (el.id || el.name || "f") + "-" + Math.random().toString(36).slice(2, 7); el.after(box); }
    box.textContent = msg || ""; box.hidden = !msg;
    if (msg) { el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", box.id); } else { el.removeAttribute("aria-invalid"); el.removeAttribute("aria-describedby"); }
    return !msg;
  };
  const MAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function mountContact(root) {
    const f = $("#contactForm", root); if (!f) return;
    const RULES = [["name", (v) => (v ? "" : "Skriv ditt namn.")], ["email", (v) => (MAIL_OK.test(v) ? "" : v ? "Skriv en giltig e-postadress, till exempel namn@exempel.se." : "Skriv din e-postadress.")], ["msg", (v) => (v ? "" : "Skriv ditt meddelande.")]];
    RULES.forEach(([n, rule]) => f[n].addEventListener("input", () => { if (f[n].getAttribute("aria-invalid")) RQ.fieldErr(f[n], rule(f[n].value.trim())); }));
    /* a fault: what has happened is asked for with a few choices. From an order the form comes filled in with what it is about */
    const fault = $("#cfFault", f), isFault = () => f.topic.selectedIndex === 2, turn = () => { fault.hidden = !isFault(); }; f.topic.addEventListener("change", turn);
    const sent = RQ.keepForm(f, "kontakt"), who = (S.customer && S.customer()) || {}; if (who.name && !f.name.value) f.name.value = who.name; if (who.email && !f.email.value) f.email.value = who.email;
    const from = RQ.ss.get("rumiq-fel"); if (from != null) { RQ.ss.del("rumiq-fel"); f.topic.selectedIndex = 2; const o = S.orders().find((x) => x.number === from);
      if (o) { f.order.value = o.status !== "placed" ? o.number : ""; if (o.contact && o.contact.email && !f.email.value) f.email.value = o.contact.email;
        const T = (x) => (window.RQ_t && window.RQ_LANG === "en" ? window.RQ_t(x) : x), day = new Date(o.createdAt).toLocaleDateString(window.RQ_LANG === "en" ? "en-GB" : "sv-SE", RQ.DAY_Y);
        const head = T("Det gäller beställningen från"), ask = T("Det här är fel:"), old = f.msg.value, said = old.startsWith(head) && old.includes(ask) ? old.slice(old.indexOf(ask) + ask.length).trim() : old.trim(); /* what the customer has written stays, also when it turns out to be about another order */
        f.msg.value = `${head} ${day}:\n${S.orderLeft(o).map((l) => `${l.quantity} × ${l.title}${l.variant !== "Standard" ? ", " + l.variant : ""}`).join("\n")}\n\n${ask} ${said}`; } }
    turn();
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const st = $("#contactStatus", root);
      const bad = RULES.filter(([n, rule]) => !RQ.fieldErr(f[n], rule(f[n].value.trim())));
      if (bad.length) { st.textContent = bad.length === 1 ? "En sak behöver rättas innan du kan skicka." : `${bad.length} saker behöver rättas innan du kan skicka.`; st.classList.add("err"); f[bad[0][0]].focus(); return; }
      st.classList.remove("err");
      const v = (n) => f[n].value.trim(), out = $("#contactOut", root), what = isFault() && f.what.value ? (window.RQ_t && window.RQ_LANG === "en" ? window.RQ_t(f.what.value) : f.what.value) + "\n\n" : ""; st.textContent = "";
      RQ.once(f, () => RQ.send("kontakt", { name: v("name"), email: v("email"), order: v("order"), topic: v("topic"), text: what + v("msg") }).then((r) => {
        if (r.state === "sent") { sent(); out.innerHTML = `<div class="result"><h2 class="h3">Tack, vi har fått ditt meddelande</h2><p style="margin-top:.5rem">Svaret kommer till ${esc(v("email"))}.</p></div>`; f.reset(); f.hidden = true; }
        else out.innerHTML = `<div class="result"><h2 class="h3">Ett steg kvar</h2>${r.state === "error" ? `<p style="margin-top:.5rem">Det gick inte att skicka härifrån just nu.</p>` : ""}${RQ.mailDraft(`${v("topic")}${v("order") ? `, order ${v("order")}` : ""}`, `${what}${v("msg")}\n\n${v("name")}\n${v("email")}${v("order") ? `\nOrdernummer: ${v("order")}` : ""}`)}</div>`;
        out.tabIndex = -1; out.focus({ preventScroll: true }); out.scrollIntoView({ block: "center", behavior: "auto" });
      }));
    });
  }

  /* ---------------- 404 */
  // a way forward from a dead link: search (with the words of the broken address filled in), a few places to go and what is popular
  V.notfound = (raw = "") => {
    let guess = "";
    try { guess = decodeURIComponent(String(raw)).replace(/^(produkt|kategori|rum|look|kollektion|artikel|mitt-rum|svep-rum)-/, "").replace(/[-_+]+/g, " ").replace(/[^a-zåäöéü ]/gi, "").trim().slice(0, 40); } catch (e) {}
    if (guess.length < 3) guess = "";
    const go = [["Alla produkter", "butik"], ["Mitt rum", "mitt-rum"], ["Looks", "looks"], ["Hitta rätt", "hitta-ratt"], ["Vanliga frågor", "faq"]];
    return {
      html: `${head(crumbs([["Hem", "hem"], ["Sidan finns inte"]]), "Den här sidan finns inte", "Länken kan vara gammal eller felstavad.")}
        <section class="wrap nf"><form class="nf-search" role="search" id="nfForm"><label class="sr" for="nfQ">Sök i butiken</label><div class="field"><input type="search" id="nfQ" placeholder="Vad letar du efter?" value="${esc(guess)}" autocomplete="off" enterkeyhint="search"><button class="btn" type="submit">Sök</button></div></form>
        <ul class="chips nf-go">${go.map(([t, h]) => `<li><a class="chip" href="#${h}">${t}</a></li>`).join("")}</ul></section>
        <section class="wrap nf-pop"><h2 class="h3">Våra favoriter just nu</h2>${RQ.grid(RQ.PRODUCTS.filter((p) => p.featured).slice(0, 4))}</section>`,
      mount(root) {
        $("#nfForm", root).addEventListener("submit", (e) => { e.preventDefault(); $("#searchInput").value = $("#nfQ", root).value.trim(); RQ.openSearch(); });
      },
    };
  };

  /* ---------------------------------------------------------------- tools on demand
     studio.js (Snabbval, Hitta rätt, Mitt rum, Bygg din egen look, Färger ur ditt rum, the stylist) is its own
     file on the live site. Until it has loaded, its views are stubs that ask the router to fetch it first.
     In the unbundled shell the real views replace the stubs straight away. */
  const TOOL_VIEWS = ["findRight", "giftFinder", "myHome", "studioGuide", "studioSearch", "studioStyle", "studioStylist", "skapa", "paint", "sizes", "gallery"];
  TOOL_VIEWS.forEach((n) => { if (!V[n]) V[n] = Object.assign(() => ({ lazy: true }), { stub: true }); });
  let toolsP = null;
  RQ.loadTools = () => {
    if (toolsP) return toolsP;
    if (!window.RQ_TOOLS_SRC || !V.myHome.stub) return (toolsP = Promise.resolve());
    return (toolsP = new Promise((ok, bad) => { const s = document.createElement("script"); s.src = window.RQ_TOOLS_SRC; s.onload = ok; s.onerror = () => { toolsP = null; bad(); }; document.head.appendChild(s); }));
  };
  // fetch them quietly once the page is idle, so the next tap is instant
  window.addEventListener("load", () => setTimeout(() => (window.requestIdleCallback || setTimeout)(() => RQ.loadTools().catch(() => {})), 2500));
  // "/varukorg" (typed, shared or opened in a new tab): the shop with the cart open on top
  // the address becomes the shop's at once, so closing the cart leaves you in the shop and a reload does not open it again
  /* signed in: a form that asks for your own e-mail (or name) already knows it */
  RQ.fillMe = (root) => { const c = S.customer(); if (!c) return;
    $$("input[type=email][autocomplete=email]", root).forEach((i) => { if (!i.value) i.value = c.email; });
    if (c.name) $$("input[name=name][autocomplete=name]", root).forEach((i) => { if (!i.value) i.value = c.name; }); };
  V.cartLink = () => { const v = V.butik(); return { ...v, mount(root) { const un = v.mount ? v.mount(root) : null, t = setTimeout(() => { if (current === "varukorg") { current = "butik"; try { history.replaceState(history.state, "", pathFor("butik")); } catch (e) {} } RQ.openCart(); }, 80); return () => { clearTimeout(t); if (typeof un === "function") un(); }; } }; };
  /* founder 24 dec ("svårt att förstå"): the tools are presented by what the customer wants to do, in plain words, with the tool's
     name beside it. One list, used by the Studio page and the overview in Min profil. [address, name, what you want, how, icon] */
  const gi = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const GOALS = {
    rum: ["mitt-rum", "Mitt rum", "Se saker hemma hos dig", "Lägg in ett foto av rummet och ställ in saker från butiken.", roomIco],
    skapa: ["skapa", "Skapa fritt", "Gör om rum, hus eller trädgård", "Lägg in ett foto, skriv vad du vill ändra och få en bild.", gi('<path d="M12 3.5l1.8 4.9 4.9 1.8-4.9 1.8L12 16.9l-1.8-4.9-4.9-1.8 4.9-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>')],
    mala: ["mala-vaggen", "Måla väggen", "Se en ny färg på väggen", "Välj en färg och se den direkt, på ett foto eller i ett exempelrum.", gi('<rect x="4" y="4" width="13" height="5" rx="1.5"/><path d="M17 6.5h3v5h-8v3"/><rect x="10.5" y="14.5" width="3" height="6" rx="1"/>')],
    svep: ["svep", "Svep", "Hitta din stil", "Svep tio kort. Det tar en minut.", gi('<rect x="5" y="4" width="10" height="15" rx="2.5" transform="rotate(-8 10 11.5)"/><rect x="9.5" y="5" width="10" height="15" rx="2.5" transform="rotate(8 14.5 12.5)"/>')],
    matt: ["matthjalpen", "Måtthjälpen", "Välj rätt storlek", "Matta, gardiner, tavla eller duk. Fyll i dina mått.", gi('<path d="M4 15.5L15.5 4l4.5 4.5L8.5 20z"/><path d="M7.5 12l2 2M10.5 9l2 2M13.5 6l2 2"/>')],
    tavla: ["tavelvaggen", "Tavelväggen", "Planera tavlorna", "Se dina bilder i ram på väggen och få mått för spikarna.", gi('<rect x="3.5" y="5" width="7" height="10" rx="1"/><rect x="13.5" y="4" width="7" height="6" rx="1"/><rect x="13.5" y="13" width="7" height="7" rx="1"/>')],
    ratt: ["hitta-ratt", "Hitta rätt", "Få förslag på rätt sak", "Välj rum, behov och budget.", I.search],
    fraga: ["studio-stylist", "Stylisten", "Fråga om inredning", "Skriv din fråga och få råd direkt.", I.chat],
    looks: ["looks", "Looks", "Få idéer från färdiga rum", "Allt i bilden hör ihop och går att köpa.", gi('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 15l4.5-4 4 3.5 3-2.5 5.5 4.5"/><circle cx="15.5" cy="9" r="1.5"/>')],
    ihop: ["svep-ihop", "Svep tillsammans", "Bestäm tillsammans", "Skicka korten till dem du bor med och se vad ni alla gillar.", gi('<circle cx="9" cy="8.5" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8M14.5 14.6c.6-.2 1.3-.3 2-.3 2.3 0 4 1.5 4.5 4.2"/>')],
    plus: ["studio-plus", "Studio Plus och Pro", "Skaffa fler AI-bilder", "", I.spark],
  };
  RQ.goals = (keys) => `<ul class="goals">${keys.map((k) => { const [href, name, want, how, ico] = GOALS[k];
    return `<li><a class="goal" href="#${href}"><span class="goal-i" aria-hidden="true">${ico}</span><span class="goal-t"><small>${name}</small><b>${want}</b><span>${k === "plus" ? `Du får ${((window.RQ_CONFIG || {}).studio || {}).freeImages || 10} gratis varje månad. Fler från ${((window.RQ_CONFIG || {}).studio || {}).plusPrice || 99} kr i månaden.` : how}</span></span><svg class="goal-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a></li>`; }).join("")}</ul>`;
  /* three short steps that say how a tool works, the same everywhere */
  RQ.how = (steps) => `<ol class="how" aria-label="Så funkar det">${steps.map((t) => `<li><span>${t}</span></li>`).join("")}</ol>`;
  /* Studio: one page that gathers the tools. The two you use a photo in come first, each with a picture and its three steps */
  V.studio = () => {
    const big = (k, pic, steps, btn) => { const [href, name, want] = GOALS[k];
      return `<a class="st-big" href="#${href}">${pic}<div class="st-big-tx"><small>${name}</small><b>${want}</b>${RQ.how(steps)}<span class="btn">${btn}</span></div></a>`; };
    const im = (f, w) => `<img src="assets/img/rum/${f}-900.webp" srcset="assets/img/rum/${f}-600.webp 600w, assets/img/rum/${f}-900.webp 900w, assets/img/rum/${f}-${w}.webp ${w}w" sizes="(max-width:760px) 92vw, 46vw" alt="" width="900" height="504" decoding="async">`;
    return {
      title: "Studio · RumIQ",
      html: `${RQ.head(RQ.crumbs([["Hem", "hem"], ["Studio"]]), "Studio", "Vad vill du göra? Allt är gratis att prova.")}
        <section class="wrap st"><h2 class="sr">Med ett foto</h2><div class="st-bigs">
            ${big("rum", `<span class="st-pic2 split" aria-hidden="true">${im("sovrum-fore", 1344)}${im("sovrum-efter", 1344)}<i>Före</i><i>Efter</i></span>`, ["Lägg in ett foto", "Välj saker", "Se dem på plats"], "Öppna Mitt rum")}
            ${big("skapa", `<span class="st-pic2" aria-hidden="true">${im("uteliv", 1600)}<em>Bygg en altan med soffa och olivträd</em></span>`, ["Lägg in ett foto", "Skriv vad du vill ändra", "Se före och efter"], "Börja skapa")}
            ${big("mala", `<span class="st-pic2" aria-hidden="true"><img src="assets/img/rum/mala-farger-900.webp" srcset="assets/img/rum/mala-farger-600.webp 600w, assets/img/rum/mala-farger-900.webp 900w" sizes="(max-width:760px) 92vw, 46vw" alt="" width="900" height="503" decoding="async"></span>`, ["Lägg in ett foto", "Välj en färg", "Se väggen direkt"], "Prova en färg")}
          </div>
          <h2 class="h3 st-h">Hitta rätt sak och rätt stil</h2>
          ${RQ.goals(["svep", "ratt", "matt", "tavla", "fraga", "looks", "ihop", "plus"])}</section>`,
    };
  };

  /* ---------------------------------------------------------------- router */
  const ROUTES = [
    [/^(hem)?$/, () => V.home()],
    [/^butik$/, () => V.butik()], [/^nyheter$/, () => V.nyheter()], [/^favoriter$/, () => V.favoriter()], [/^erbjudanden$/, () => V.erbjudanden()],
    [/^kategori-(.+)$/, (m) => V.kategori(m[1])], [/^rum$/, () => V.rumindex()], [/^rum-(.+)$/, (m) => V.rum(m[1])],
    [/^kollektioner$/, () => V.looks()], [/^kollektion-(.+)$/, (m) => V.kollektion(m[1])],
    [/^produkt-(.+)$/, (m) => V.produkt(m[1])], [/^onskelista$/, () => V.onskelista()], [/^jamfor$/, () => { if (!S.customer()) return V.onskelista(); RQ.ss.set("rumiq-hem-jump", "mh-fav"); return V.myHome(); }], // the compare tool is gone: its old address opens Sparat, for a guest too
    [/^magasin$/, () => V.magasin()], [/^artikel-(.+)$/, (m) => V.artikel(m[1])], [/^inspiration$/, () => V.inspiration()],
    [/^juridik-(.+)$/, (m) => V.juridik(m[1])], [/^ideer$/, () => V.onska()],
    [/^(kontakt|faq|frakt|returer|betalning|om|sa-fungerar-det)$/, (m) => V[m[1]]()], [/^app$/, () => V.app()],
    [/^studio$/, () => V.studio()], [/^(?:studio|mitt)-rum(?:-(.+))?$/, (m) => V.myRoom(m[1])], [/^studio-stil$/, () => V.studioStyle()], [/^studio-analys$/, () => V.myRoom()],
    [/^studio-stylist$/, gated("studio-stylist", "stylist", () => V.studioStylist())], [/^studio-sok$/, () => V.findRight("ord")], [/^studio-hemurval$/, () => V.findRight("")], [/^hitta-ratt(?:-(present|ord))?$/, (m) => V.findRight(m[1] || "")], [/^studio-kombinera(?:-(.+))?$/, (m) => V.myRoom(m[1])],
    [/^upptack$/, () => V.upptack()], [/^svep(?:-rum-(.+))?$/, (m) => V.svep(m[1])], [/^svep-ihop(?:-(.+))?$/, (m) => (m[1] ? V.svepIhop(m[1]) : gated("svep-ihop", "group", () => V.svepIhop())())], [/^delad(?:-(.+))?$/, (m) => V.shared(m[1])], [/^presentkort$/, () => V.giftCard()], [/^for-dig$/, () => V.forDig()], [/^looks$/, () => V.looks()], [/^look-(.+)$/, (m) => V.look(m[1])], [/^(?:rosta|onska)$/, () => V.onska()],
    [/^skapa$/, () => V.skapa()], [/^mala-vaggen$/, () => V.paint()], [/^tavelvaggen$/, () => V.gallery()], [/^matthjalpen(?:-(matta|gardiner|tavla|duk))?$/, (m) => V.sizes(m[1])], [/^studio-plus$/, () => V.studioPlus(false)], [/^studio-plus-tack$/, () => V.studioPlus(true)],
    [/^presentguiden$/, () => V.findRight("present")], [/^mitt-hem$/, gated("mitt-hem", "mitt-hem", () => V.myHome())], [/^logga-in$/, () => V.login()],
    [/^varukorg$/, () => V.cartLink()], [/^konto$/, () => V.account()], [/^skapa-konto$/, () => V.signup()], [/^kassa$/, () => V.checkout()], [/^order-(.+)$/, (m) => V.orderDone(m[1])], [/^tack$/, () => V.thanks()], [/^spara-order$/, () => V.track()], [/^angra$/, () => V.withdraw()],
  ];
  let current = null, cleanup = null, firstRun = true, drawn = 0;
  let routing = null; // the route being drawn, until render() has run: popstate and hashchange both report one navigation
  let popNav = false; // the navigation in progress is Back or Forward: return to where the customer was
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dec = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } }; // a stray "%" in an address must never stop the script
  const isHomeRaw = (raw) => /^(hem)?$/.test(raw);

  /* Where the customer was on each page, so Back returns there instead of to the top. */
  try { history.scrollRestoration = "manual"; } catch (e) {}
  const scrolls = new Map();
  let settle = 0;
  const scrollBack = (y) => {
    const id = ++settle; let n = 0;
    const stop = () => { settle++; };
    ["wheel", "touchstart", "keydown", "pointerdown"].forEach((t) => window.addEventListener(t, stop, { once: true, passive: true }));
    // the page may still grow above this point (a toolbar, pictures): hold the place for a second, until the customer moves
    // a second pass: when the page is still shorter than the place (pictures above not laid out yet), keep holding until it is reached
    const step = () => { if (id !== settle) return; if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y); n++; if (n < 14 || (n < 40 && Math.abs(window.scrollY - y) > 1)) setTimeout(step, 70); };
    step();
    if (document.readyState !== "complete") window.addEventListener("load", () => { if (id === settle && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y); }, { once: true });
  };

  // a full page load (Back from another site, Back after a reload, a reload) finds the place again: one place per page, kept for the visit
  const savedScrolls = () => { try { const v = JSON.parse(RQ.ss.get("rumiq-scroll") || "{}"); return v && !Array.isArray(v) && typeof v === "object" ? v : {}; } catch (e) { return {}; } };
  window.addEventListener("pagehide", () => { if (current == null) return; const all = savedScrolls(); scrolls.forEach((y, r) => { all[r] = Math.round(y); }); all[current] = Math.round(window.scrollY);
    const keys = Object.keys(all); keys.slice(0, Math.max(0, keys.length - 30)).forEach((k) => delete all[k]); RQ.ss.set("rumiq-scroll", JSON.stringify(all)); });

  /* One polite voice for route changes: screen readers hear the new page's name, and the keyboard starts at its top. */
  const live = document.createElement("p");
  live.className = "sr"; live.id = "routeLive"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite");
  document.body.appendChild(live);

  /* The page head follows the view: title, description, canonical address and the sharing tags.
     One owner while browsing: when the build has written a head for every page (assets/heads.json, read by
     seo.js as RQ.headBook), that head is used and the values below are only its stand-in, for views the build has
     no head for. Without it (English, an older build) the router writes the head itself: RQ.META[route] =
     { title, description, image } wins when provided; otherwise the view's own title and lead are used.
     Routes that show another page point their canonical address at that page. */
  const CANON = { __proto__: null, "studio-analys": "mitt-rum", "studio-kombinera": "mitt-rum", kollektioner: "looks", ideer: "onska", rosta: "onska", jamfor: "onskelista", presentguiden: "hitta-ratt-present", "studio-sok": "hitta-ratt-ord", "studio-hemurval": "hitta-ratt" };
  const HOME_TITLE = "RumIQ – skandinavisk inredning du ser i ditt eget rum";
  const metaEl = (sel) => document.head.querySelector(sel);
  const HEAD0 = { desc: (metaEl('meta[name="description"]') || {}).content || "", image: (metaEl('meta[property="og:image"]') || {}).content || "" };
  let siteRoot = null; // the public address of the start page, read once from the canonical link the page came with
  const publicRoot = () => {
    if (siteRoot) return siteRoot;
    const c = metaEl('link[rel="canonical"]'); let u;
    try { u = new URL((c && c.getAttribute("href")) || SITE.href, SITE.href); } catch (e) { u = new URL(SITE.href); }
    const m = /^(.*\/)([^/]+)\/$/.exec(u.pathname);
    if (m && isRoute(dec(m[2]))) u.pathname = m[1];
    u.search = ""; u.hash = "";
    return (siteRoot = u.href);
  };
  const setMeta = (sel, attr, val) => { const el = metaEl(sel); if (el && val != null && el.getAttribute(attr) !== val) el.setAttribute(attr, val); };
  function paintHead(raw, view, root, found) {
    const own = () => ownHead(raw, view, root, found);
    /* personal pages: what the tab says depends on whether you are signed in, which the build cannot know */
    const mine = view.title && /^(konto|mitt-hem|logga-in|skapa-konto|onskelista|jamfor)$/.test(raw) ? view.title : "";
    if (RQ.headBook && !view.crashed) RQ.headBook.follow(raw, own, mine); else own();
    if (mine && document.title !== mine) document.title = mine;
  }
  function ownHead(raw, view, root, found) {
    const M = (RQ.META && Object.prototype.hasOwnProperty.call(RQ.META, raw) && RQ.META[raw]) || {};
    const isHome = isHomeRaw(raw), h1 = !view.title && !isHome && root.querySelector("h1");
    const title = M.title || view.title || (isHome ? HOME_TITLE : h1 ? `${h1.textContent.trim().replace(/\s+/g, " ")} · RumIQ` : "RumIQ");
    document.title = title;
    const lead = !isHome && root.querySelector(".lead, .short");
    const text = (M.description || view.description || (lead ? lead.textContent.trim().replace(/\s+/g, " ") : "") || HEAD0.desc);
    const desc = text.length > 158 ? text.slice(0, 155).replace(/\s+\S*$/, "") + "…" : text;
    const to = CANON[raw] || (/^studio-kombinera-/.test(raw) ? "mitt-rum" : raw);
    const url = found && pathable(to) ? new URL(isHomeRaw(to) ? "./" : encodeURI(to) + "/", publicRoot()).href : publicRoot();
    const pm = /^produkt-(.+)$/.exec(raw), prod = pm && RQ.byHandle(pm[1]);
    const image = M.image || view.image || (prod ? new URL(RQ.img(prod, 900), publicRoot()).href : HEAD0.image);
    setMeta('link[rel="canonical"]', "href", url);
    setMeta('meta[name="description"]', "content", desc);
    setMeta('meta[property="og:title"]', "content", title);
    setMeta('meta[property="og:description"]', "content", desc);
    setMeta('meta[property="og:url"]', "content", url);
    setMeta('meta[property="og:image"]', "content", image);
  }

  /* When a page cannot be drawn (a value kept in the browser that no longer fits, or a fault of ours), the
     customer gets a way forward instead of a page whose buttons do nothing. */
  V.crashed = (err) => ({
    title: "Sidan kunde inte visas · RumIQ", crashed: true,
    html: `${head(`<span class="eyebrow">Något gick snett</span>`, "Sidan kunde inte visas", "Prova att ladda om sidan. Hjälper inte det kan du rensa det som är sparat i den här webbläsaren. Då töms varukorgen och det du har sparat.")}
      <section class="wrap" style="padding-bottom:6rem" data-err="${esc(String((err && (err.message || err)) || "").slice(0, 300))}"><div class="ctrl-row"><button class="btn" type="button" id="crashReload">Ladda om sidan</button><button class="btn ghost" type="button" id="crashClear">Rensa sparat och ladda om</button><a class="btn ghost" href="./">Till startsidan</a></div></section>`,
    mount(root) {
      $("#crashReload", root).addEventListener("click", () => location.reload());
      $("#crashClear", root).addEventListener("click", () => { try { S.clearAll(); } catch (e) {} location.reload(); });
    },
  });
  const lookup = (raw) => {
    let view = null;
    for (const [re, fn] of ROUTES) { const m = raw.match(re); if (m) { view = fn(m); break; } }
    // in-page anchors such as #faq-2 fall back to their page
    if (!view && /^faq-\d+$/.test(raw)) view = V.faq();
    return view;
  };
  /* Svep: the card is sized from the screen's height in CSS; a phone browser whose own bars change that height (Chrome on Android, X7)
     can still put the buttons under the screen's lower edge. Measured here, and the card made that much smaller (--sv-fit). */
  const fitDeck = () => { const sv = $("#view .svep"); if (!sv || innerWidth > 900 || scrollY > 4) return;
    const ctrl = $(".sv-ctrl", sv); if (!ctrl || !ctrl.offsetHeight) return;
    // whatever above the card changes height (the pill "Din stil växer fram" appearing, D1) measures again
    if (!sv._fitRO && window.ResizeObserver) { sv._fitRO = new ResizeObserver(() => requestAnimationFrame(fitDeck)); [".sv-head", ".sv-meta", ".sv-wrap"].forEach((q) => { const e = $(q, sv); if (e) sv._fitRO.observe(e); }); }
    const cur = parseFloat(sv.style.getPropertyValue("--sv-fit")) || 0, over = ctrl.getBoundingClientRect().bottom - (innerHeight - 14);
    const next = over > 1 ? cur + over : over < -40 && cur > 0 ? Math.max(0, cur + over + 20) : cur;
    if (Math.abs(next - cur) > 0.5) { sv.style.setProperty("--sv-fit", Math.round(next) + "px"); requestAnimationFrame(fitDeck); } };
  addEventListener("resize", () => requestAnimationFrame(fitDeck)); if (window.visualViewport) visualViewport.addEventListener("resize", () => requestAnimationFrame(fitDeck));
  /* What the customer did before the page was ready (the small script in tools/shell.html keeps it). The first drawing replaces the
     prerendered page with the same page, so everything is found again by what it is: its id, its data, its name and its words.
     take() reads the old page just before it goes, give() does it on the new one: what was written, the photos picked, then the taps. */
  const EARLY = window.RQ_EARLY || { taps: [], files: [], fields: [] };
  const early = { sig(el, full) { const d = Object.keys(el.dataset).sort().map((k) => k + "=" + el.dataset[k]).join("|"); return [el.tagName, el.id, el.name || "", el.type || "", d, el.getAttribute("aria-pressed") || "", full ? (el.getAttribute("aria-label") || "") + "|" + (el.tagName === "SELECT" ? "" : el.textContent.trim().replace(/\s+/g, " ").slice(0, 80)) : ""].join("~"); },
    mark(el, root) { const all = [...root.querySelectorAll(el.tagName)], same = (f) => { const s = early.sig(el, f); return all.filter((x) => early.sig(x, f) === s); }; el.classList.remove("early"); const full = same(true); return { tag: el.tagName, full: early.sig(el, true), i: full.indexOf(el), slim: early.sig(el), one: same(false).length === 1 }; },
    find(m, root) { const all = [...root.querySelectorAll(m.tag)], l = all.filter((x) => early.sig(x, true) === m.full), s = m.one ? all.filter((x) => early.sig(x) === m.slim) : []; return l[m.i] || l[0] || (s.length === 1 ? s[0] : null); },
    take(root) { EARLY.on = false; const here = (x) => x.p === location.pathname && root.contains(x.b), a = document.activeElement;
      const o = { taps: EARLY.taps.filter(here).map((x) => early.mark(x.b, root)), files: EARLY.files.filter(here).map((x) => ({ m: early.mark(x.b, root), l: x.l })), fields: EARLY.fields.filter((f) => root.contains(f) && f.type !== "file").map((f) => ({ m: early.mark(f, root), v: f.value, c: f.checked })) };
      if (a && root.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) { o.focus = early.mark(a, root); try { o.sel = [a.selectionStart, a.selectionEnd]; } catch (e) {} }
      o.any = o.taps.length + o.files.length; EARLY.taps = EARLY.taps.filter((x) => !root.contains(x.b)); return o; },
    put(input, list) { try { const dt = new DataTransfer(); list.forEach((f) => dt.items.add(f)); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); } catch (e) { RQ.toast("Bilden kom inte med. Välj den en gång till."); } },
    give(o, root) { const each = (l, f) => l.forEach((x) => { const el = early.find(x.m || x, root); if (el) { try { f(el, x); } catch (e) { console.error(e); } } });
      each(o.fields, (el, x) => { if (/^(checkbox|radio)$/.test(el.type)) { if (el.checked === x.c) return; el.checked = x.c; } else { if (el.value === x.v) return; el.value = x.v; } ["input", "change"].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true }))); });
      if (o.focus) { const el = early.find(o.focus, root); if (el) { try { el.focus({ preventScroll: true }); if (o.sel && o.sel[0] != null) el.setSelectionRange(o.sel[0], o.sel[1]); } catch (e) {} } }
      each(o.files, (el, x) => early.put(el, x.l)); each(o.taps, early.press);
      if (o.any) document.documentElement.classList.remove("loading-tools"); },
    /* sharing and Google's window are only let through by the browser straight after a real press: too late, and the button just waits for the next one */
    press(el) { const u = navigator.userActivation; if (el.matches("[data-sso], #shareBtn, #maShare, #tvShare") && !(u && u.isActive)) { el.focus({ preventScroll: true }); return; } el.click(); },
    /* the header, the menus and the cookie choice are the same elements all along: their taps are done as soon as the code is here */
    shell() { EARLY.app = true; const root = $("#view"), l = EARLY.taps.filter((x) => !root.contains(x.b)); EARLY.taps = EARLY.taps.filter((x) => root.contains(x.b)); l.forEach((x) => { x.b.classList.remove("early"); if (x.b.isConnected) x.b.click(); }); if (l.length && !EARLY.taps.length && !EARLY.files.length) document.documentElement.classList.remove("loading-tools"); } };
  /* a photo picked in a box that was open while the page became ready: the old field is gone, the new one gets the photo */
  EARLY.late = () => { if (EARLY.on) return; const l = EARLY.files, root = $("#view"); EARLY.files = []; document.documentElement.classList.remove("loading-tools"); l.forEach((x) => { const s = early.sig(x.b), el = [...root.querySelectorAll("input[type=file]")].find((n) => early.sig(n) === s); if (el && x.p === location.pathname) early.put(el, x.l); }); };
  function render(raw) {
    let view = null, found = true;
    /* Back or a reload: a long list shows as many cards as when you left it (RQ.gridMore) */
    RQ.returning = popNav; if (!drawn) { try { RQ.returning = /reload|back_forward/.test(performance.getEntriesByType("navigation")[0].type); } catch (e) {} }
    try { view = lookup(raw); } catch (e) { console.error(e); view = V.crashed(e); }
    if (!view) { view = V.notfound(raw); found = false; }
    if (view.lazy) { // a tool that has not loaded yet: keep what is on screen (the prerendered page), load, then draw
      document.documentElement.classList.add("loading-tools");
      RQ.loadTools().then(() => { document.documentElement.classList.remove("loading-tools"); if (currentRaw() === raw) render(raw); else if (routing === raw) routing = null; }, () => {
        routing = null; document.documentElement.classList.remove("loading-tools");
        // the address goes back to the page that is still on screen; the customer can try again from the message
        if (current != null && currentRaw() === raw) { try { history.replaceState(null, "", pathFor(current)); } catch (e) {} }
        EARLY.retry = () => { EARLY.retry = null; RQ.router(); }; /* the next tap on the page tries again */
        RQ.toast(`Sidan kunde inte laddas. Kontrollera anslutningen. <a href="${esc(hrefFor(raw))}">Försök igen</a>`);
      });
      return;
    }
    if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
    const root = $("#view");
    const isHome = isHomeRaw(raw), moved = current !== raw, first = !drawn++;
    // the first draw replaces the prerendered page with the same pictures: they must not fade out and in again
    root.className = "view" + (isHome ? " home" : "") + (first ? " first" : "");
    if (moved && !first) { void root.offsetWidth; root.classList.add("pgin"); } /* a new page fades in (site.css) */
    document.body.classList.toggle("on-home", isHome);
    document.body.classList.toggle("on-product", /^produkt-/.test(raw));
    document.body.classList.toggle("on-studio", /^(mitt-rum|studio)/.test(raw)); // the cookie choice is a slim strip there (site.css)
    document.body.classList.toggle("on-checkout", /^kassa$/.test(raw));
    if (RQ.dockMark) RQ.dockMark(raw);
    if (RQ.askMark) RQ.askMark(raw);
    /* you left the sign-in page for another page: the reason you were asked (and where to go after) is forgotten, so "Logga in"
       later does not say "Fråga stylisten". The first page of a visit keeps it: Google may have brought you back there. */
    if (moved && !first && !S.customer() && !/^(logga-in|konto|skapa-konto|mitt-hem|jamfor|studio-stylist|svep-ihop)$/.test(raw)) ["rumiq-login-why", "rumiq-after-login"].forEach((k) => { if (RQ.ss.get(k)) RQ.ss.set(k, ""); });
    const did = first ? early.take(root) : null, seenAt = first && !location.hash ? Math.round(window.scrollY) : 0; /* read before the page is drawn anew */
    if (first) document.documentElement.classList.add("ready"); /* site.css: what the prerendered page (drawn on a computer) needs on a phone until now */
    root.innerHTML = view.html; RQ.returning = false;
    toPathLinks(root);
    paintHead(raw, view, root, found && !view.crashed);
    let backTo = moved && popNav ? scrolls.get(raw) || 0 : 0;
    if (first) { // a reload, or Back from another site, lands where the customer was
      try { const nav = performance.getEntriesByType("navigation")[0], was = savedScrolls(); if (nav && /reload|back_forward/.test(nav.type) && was[raw] > 0) backTo = was[raw]; } catch (e) {}
      if (seenAt > 1 && (EARLY.moved || !backTo)) backTo = seenAt; /* read on while the code was on its way: the page stays where it is, it never jumps to the top */
    }
    const stay = RQ.stayPut; RQ.stayPut = false; /* a tab on the same page (Logga in / Skapa konto) keeps its place */
    if (moved) { settle++; if (!backTo && !stay) window.scrollTo(0, 0); }
    popNav = false;
    current = raw; routing = null;
    // #view outlives every page: whatever a page listens for on it is taken away again when the page leaves
    const offs = [], add = root.addEventListener.bind(root);
    root.addEventListener = (t, f, o) => { offs.push(() => root.removeEventListener(t, f, o)); add(t, f, o); };
    let un = null;
    try { un = view.mount ? view.mount(root) : null; RQ.fillMe(root); }
    catch (e) { // the page was written out but could not be started: show the way forward instead of dead buttons
      console.error(e);
      if (!view.crashed) { const c = V.crashed(e); root.innerHTML = c.html; toPathLinks(root); document.title = c.title; try { c.mount(root); } catch (x) {} }
    } finally { delete root.addEventListener; }
    if (RQ.mountBav && root.querySelector(".bav")) { const b = RQ.mountBav(root); offs.push(() => b && b()); }
    cleanup = () => { offs.forEach((f) => { try { f(); } catch (e) {} }); if (typeof un === "function") un(); };
    RQ.watch(root);
    RQ.paintShell();
    RQ.markImages(root);
    $$(".menu a").forEach((a) => a.classList.toggle("active", rawOf(a) === raw));
    // the same "you are here" as the top menu and the breadcrumbs: rooms are in Butik, For dig and Looks (also the old Kollektioner) in Upptäck, the tools in Upptäck
    { const acc = $("#accLink"); if (acc) { if ((S.customer() ? /^(mitt-hem|onskelista|jamfor)$/ : /^(mitt-rum|onskelista)/).test(raw)) acc.setAttribute("aria-current", "page"); else acc.removeAttribute("aria-current"); } }
    const anchor = /^faq-\d+$/.test(raw) && document.getElementById(raw);
    if (anchor) anchor.scrollIntoView();
    if (backTo) scrollBack(backTo); // after the page has started, so its own parts are in place
    RQ.navCheck && RQ.navCheck();
    requestAnimationFrame(fitDeck);
    if (moved && !first) { // a new page: the keyboard and the screen reader start at its top (unless the page chose a field itself)
      if (!root.contains(document.activeElement)) { try { root.focus({ preventScroll: true }); } catch (e) {} }
      // the name the customer sees on the page (its heading), not the longer title written for search engines
      live.textContent = ""; setTimeout(() => { const h1 = root.querySelector("h1"); live.textContent = (h1 ? h1.textContent : document.title.replace(/\s*·\s*RumIQ.*$/, "")).trim().replace(/\s+/g, " "); }, 60);
    }
    if (first) setTimeout(() => root.classList.remove("first"), 1200);
    if (did) early.give(did, root);
  }
  /* Real addresses. Every view has its own path (rumiq.se/produkt-glob-bordslampa-opalglas/) that Google can
     index; the build script writes a prerendered page for each. Every internal link on the page is that real
     path ("butik/"), so search engines and "open in new tab" follow it; a normal click is caught here and the
     view changes without a reload. Templates may still write "#route": those links are turned into paths as
     they enter the page, and "#route" addresses keep working as an alias.
     <base href> in every page points at the site root, so relative paths work from every page. */
  const SITE = new URL(".", document.baseURI);
  const isRoute = (raw) => /^faq-\d+$/.test(raw) || ROUTES.some(([re]) => re.test(raw));
  // routes whose address carries an answer or an anchor stay "#route": they have no page of their own on the server
  const pathable = (raw) => !/^faq-\d+$/.test(raw) && !/^svep-ihop-/.test(raw) && !/^delad-/.test(raw) && !/^studio-kombinera-/.test(raw);
  const hrefFor = (raw) => (isHomeRaw(raw) ? "./" : pathable(raw) ? encodeURI(raw) + "/" : "#" + raw);
  const pathFor = (raw) => new URL(isHomeRaw(raw) ? "./" : encodeURIComponent(raw) + "/", SITE).pathname;
  // "#Butik" and "#butik/" mean "#butik"; the start page has one name, "" ("#hem" is the same page)
  const tidy = (raw) => { raw = raw.replace(/\/+$/, ""); if (!isRoute(raw) && isRoute(raw.toLowerCase())) raw = raw.toLowerCase(); return raw === "hem" ? "" : raw; };
  const rawOfPath = (pathname) => {
    const rp = SITE.pathname; if (!pathname.startsWith(rp)) return null;
    return dec(pathname.slice(rp.length).replace(/index\.html$/, "").replace(/\/+$/, ""));
  };
  const currentRaw = () => {
    const h = dec(location.hash.replace(/^#/, ""));
    if (h && !h.includes("=")) return tidy(h); // "#access_token=…" from a sign-in belongs to the auth client
    const p = rawOfPath(location.pathname);
    return tidy(p == null ? dec(location.pathname.replace(/index\.html$/, "").replace(/\/+$/, "")) : p);
  };
  // the route a link leads to, or null when it leaves the shop (a file, another site, an anchor that is no route)
  const rawOf = (a) => {
    const h = a.getAttribute("href") || "";
    if (h[0] === "#") { const raw = tidy(dec(h.slice(1))); return h.length > 1 && (isHomeRaw(raw) || isRoute(raw)) ? raw : null; }
    let u; try { u = new URL(a.href); } catch (e) { return null; }
    if (u.origin !== SITE.origin || (u.hash && u.hash.length > 1)) return null;
    const raw = rawOfPath(u.pathname); if (raw == null) return null;
    return raw === "" || isRoute(tidy(raw)) ? tidy(raw) : null;
  };
  /* the way to a product, in the colour or size that was chosen (?val=salvia) */
  RQ.roomHref = (p, i) => (i != null && i !== "" && S.several(p) && p.variants[+i] ? `${hrefFor("mitt-rum-" + p.handle)}?val=${S.slug(p.variants[+i])}` : `#mitt-rum-${p.handle}`);
  RQ.pHref = (p, i) => (i != null && i !== "" && S.several(p) && p.variants[+i] ? `${hrefFor("produkt-" + p.handle)}?val=${S.slug(p.variants[+i])}` : `#produkt-${p.handle}`);
  RQ.pathFor = pathFor; RQ.hrefFor = hrefFor; RQ.isRoute = isRoute; RQ.currentRoute = () => current;
  // links written as "#butik" become "butik/" as they enter the page (the quick-view sheet keeps its own, see flow.js)
  const toPathLinks = (root) => {
    if (!root || root.nodeType !== 1) return;
    const list = root.matches && root.matches('a[href^="#"]') ? [root] : [];
    root.querySelectorAll && list.push(...root.querySelectorAll('a[href^="#"]'));
    list.forEach((a) => {
      const h = a.getAttribute("href"); if (h.length < 2 || a.closest("#sheet")) return;
      const raw = tidy(dec(h.slice(1)));
      if ((isHomeRaw(raw) || isRoute(raw)) && pathable(raw)) a.setAttribute("href", hrefFor(raw));
    });
  };
  RQ.toPathLinks = toPathLinks; RQ.toHashLinks = toPathLinks; // the old name is still called by the stylist
  toPathLinks(document.body);
  if ("MutationObserver" in window) new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(toPathLinks))).observe(document.body, { childList: true, subtree: true });
  // go to a route from code: RQ.go("kassa")
  RQ.go = (raw, replace, q = "") => { /* replace: the page you leave (the sign-in page) does not stay in the history; q: "?val=salvia" */
    raw = tidy(String(raw || "").replace(/^#/, ""));
    if (raw === current && !routing && (!q || q === location.search)) return;
    if (!pathable(raw)) { if (replace) { try { location.replace("#" + raw); return; } catch (e) {} } location.hash = "#" + raw; return; }
    try { history[replace || (q && raw === current) ? "replaceState" : "pushState"](null, "", pathFor(raw) + q); } catch (e) { location.hash = "#" + raw; return; }
    RQ.router();
  };
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]"); if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    const h = a.getAttribute("href"); if (h === "#" || h === "") return;
    if (a.closest("#sheet") || a.hasAttribute("data-open-cart")) return; // the quick-view sheet steps its own history entry back first (flow.js); a cart link opens the drawer
    const raw = rawOf(a);
    if (raw != null) {
      e.preventDefault();
      if (a.dataset.after) RQ.ss.set("rumiq-after-login", "#" + a.dataset.after);
      if (h[0] !== "#" && RQ.closeAll) RQ.closeAll(); // "#route" links are closed by the shell's own click handler
      const q = /[?&]val=/.test(h) ? new URL(a.href).search : "";
      if (RQ.version.now() && pathable(raw) && raw !== current) { location.assign(pathFor(raw) + q); return; }
      RQ.go(raw, false, q); return;
    }
    if (h[0] !== "#") return; // a file, a mail address or another site: the browser takes it
    e.preventDefault();
    const id = dec(h.slice(1)), el = document.getElementById(id);
    if (el) { el.scrollIntoView({ block: "start" }); if (el.matches("main,section,[tabindex]")) el.focus({ preventScroll: true }); }
    else location.hash = h;
  }, true);
  const onNav = (e) => {
    const raw = currentRaw();
    if (raw === current) { routing = null; return; }
    if (raw === routing) return;
    popNav = !!e && e.type === "popstate" && !location.hash; // Back or Forward to a page with a real address
    RQ.router();
  };
  window.addEventListener("popstate", onNav);
  const COARSE = matchMedia("(pointer: coarse), (max-width: 900px)").matches;
  RQ.router = () => {
    RQ.version.look();
    const raw = currentRaw(); routing = raw;
    if (current != null && raw !== current) scrolls.set(current, window.scrollY);
    // a toast about the page you leave does not follow you to the next one (one said on the way there, just now, stays)
    if (current != null && raw !== current) { const t = $("#toast"); if (t && t.classList.contains("show") && Date.now() - (t._at || 0) > 700) t.classList.remove("show"); }
    // "#butik" is an alias: the address bar gets the real path (what follows "?" stays, a sign-in answer after "#" is left alone)
    if (location.hash && !location.hash.includes("=") && isRoute(raw) && pathable(raw)) { try { history.replaceState(history.state && history.state.rqSheet ? null : history.state, "", pathFor(raw) + location.search.replace(/([?&])(?:cat|room|price|tone|sort|val)=[^&]*/g, "$1").replace(/[?&]+$/, "").replace(/\?&+/, "?").replace(/&&+/g, "&")); } catch (e) {} } /* a list's filters belong to that list's address only */
    // phones and tablets: no view transition. Taking a picture of the whole page before every change costs more
    // than the fade is worth there; the new view gets a short fade instead.
    if (firstRun || !document.startViewTransition || reduced() || raw === current || COARSE) {
      const swap = !firstRun && raw !== current && !reduced(); firstRun = false; render(raw);
      if (swap) { const v = document.getElementById("view"); if (v.animate) v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" }); }
      return;
    }
    // only the new page keeps the name: a search card that carried it stays in the (closing) search layer and would be a second "pimg"
    const t = document.startViewTransition(() => { $$("[style*=view-transition-name]").forEach((el) => { if (!el.closest("#view")) el.style.viewTransitionName = ""; }); render(raw); });
    t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {});
    t.finished.catch(() => {}).finally(() => $$("[style*=view-transition-name]").forEach((el) => { if (!el.closest(".pg-grid")) el.style.viewTransitionName = ""; }));
  };
  // a tapped product image morphs into the product page
  document.addEventListener("click", (e) => {
    const a = e.target.closest(".card a[href*='produkt-']"); if (!a) return;
    const img = $(".ph img", a.closest(".card")); if (img) img.style.viewTransitionName = "pimg";
  }, true);


  /* images fade in on their tone colour once decoded */
  document.addEventListener("load", (e) => { const t = e.target; if (t.tagName === "IMG" && t.classList.contains("fade")) t.classList.add("ok"); }, true);
  if (matchMedia("(hover:hover)").matches) document.addEventListener("pointerover", (e) => { if (e.pointerType && e.pointerType !== "mouse") return; const c = e.target.closest && e.target.closest(".card"); const im = c && c.querySelector("img.hov[data-src]"); if (im) { im.src = im.dataset.src; im.removeAttribute("data-src"); } }, { passive: true });
  RQ.markImages = (root) => $$("img.fade", root).forEach((im) => { if (im.complete && im.naturalWidth) im.classList.add("ok"); });

  /* ---------------------------------------------------------------- reveal */
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }) : null;
  /* motion (founder 6 dec): what lies below the fold rises into place the first time it is scrolled to. Only what is out of
     sight when the page is drawn is touched, so a prerendered page never blinks; with reduced motion, in print or without
     IntersectionObserver nothing is ever hidden. The classes are taken away again afterwards, so hover works as before */
  const MO_RISE = ".sec-head, .sec-row > .link, .sec-end, .grid > .card, .looks-row > *, .looks-grid > *, .tiles > *, .cols3 > *, .mag-grid > *, .hroom, .rh-copy > *, .rh-fig, .wk-tx > *, .why-grid > *, .why-foot, .cta-band .wrap > *, .say", MO_VEIL = ".wk-im, .banner-img, .article-hero";
  const moDone = (el) => { el.classList.remove("mo", "mo-veil", "mo-in"); el.style.removeProperty("--mo-d"); };
  /* someone who scrolls fast is on the way somewhere: what comes into view then is simply there, nothing is waited for */
  let moY = 0, moT = 0, moFast = 0; addEventListener("scroll", () => { const y = scrollY, t = performance.now(), dt = t - moT; if (dt < 30) return; if (dt < 250 && Math.abs(y - moY) / dt > 2.2) moFast = t; moY = y; moT = t; }, { passive: true });
  const moIo = io ? new IntersectionObserver((es) => { let n = 0; const fast = performance.now() - moFast < 220; es.forEach((e) => { if (!e.isIntersecting) return; const el = e.target.__veil || e.target, d = Math.min(n++, 5) * 50; if (fast) { if (e.target.__veil) { moIo.unobserve(e.target); e.target.__veil = null; } moIo.unobserve(el); moDone(el); return; } if (e.target.__veil) { moIo.unobserve(e.target); e.target.__veil = null; } el.style.setProperty("--mo-d", d + "ms"); el.classList.add("mo-in"); moIo.unobserve(el); setTimeout(moDone, 1700 + d, el); }); }, { rootMargin: "0px 0px -2% 0px", threshold: 0.01 }) : null;
  RQ.motion = (root) => {
    if (!moIo || reduced() || matchMedia("print").matches) return;
    const vh = window.innerHeight, mark = (cls) => (el) => { if (el.classList.contains("mo") || el.classList.contains("mo-veil") || el.closest(".mo, .mo-veil")) return; const r = el.getBoundingClientRect(); if (!r.width || r.top < vh * 0.94 || r.left >= window.innerWidth) return; /* cards further along a sideways row are left alone: they never scroll into view from below */ el.classList.add(cls); /* a veiled picture is clipped away, so a browser never reports it as in view: its parent is watched for it (7 dec) */
      const par = cls === "mo-veil" && el.parentElement; if (par && par.offsetHeight > vh * 8) { el.classList.remove(cls); return; } if (par && !par.__veil) { par.__veil = el; moIo.observe(par); } else moIo.observe(el); };
    $$(MO_VEIL, root).forEach(mark("mo-veil")); $$(MO_RISE, root).forEach(mark("mo"));
  };
  /* small motion: a saved heart pops, an answer you open unfolds (site.css). Only what the customer does, never on load */
  document.addEventListener("click", (e) => { const f = e.target.closest && e.target.closest(".fav"); if (!f) return; f.classList.remove("pop"); requestAnimationFrame(() => { if (f.getAttribute("aria-pressed") === "true") f.classList.add("pop"); }); });
  document.addEventListener("toggle", (e) => { const d = e.target; if (d && d.tagName === "DETAILS") d.classList.toggle("unf", d.open); }, true);
  RQ.watch = (root) => { $$("[data-watch]:not(.in), .reveal:not(.in), .stagger:not(.in)", root).forEach((el) => (io ? io.observe(el) : el.classList.add("in"))); try { RQ.motion(root); } catch (e) {} };

  /* ---------------------------------------------------------------- shell: cart drawer, search, menus */
  RQ.paintShell = () => {
    $$("[data-count=cart]").forEach((b) => { const n = S.cartCount(); if (+b.dataset.n < n) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); } b.textContent = n || ""; b.dataset.n = n; });
    $$("[data-count=cartline]").forEach((b) => { const n = S.cartCount(); b.textContent = n ? `${n} ${n === 1 ? "produkt" : "produkter"}` : ""; });
    $$("[data-count=wish]").forEach((b) => { const n = S._wish.length; b.textContent = n || ""; b.dataset.n = n; });
    const named = (q, base, n, one, many) => $$(q).forEach((el) => el.setAttribute("aria-label", n ? `${base}, ${n} ${n === 1 ? one : many}` : base));
    named(".tools [data-open-cart]", "Varukorg", S.cartCount(), "vara", "varor"); named(".tools .wishlink", "Mitt rum", S._wish.length, "sak", "saker");
    const c = S.customer(); const acc = $("#accLink"); if (acc) { acc.title = c ? "Mitt rum: din profil" : "Mitt rum"; acc.setAttribute("href", c ? "mitt-hem/" : "mitt-rum/"); acc.classList.toggle("in", !!c); } /* founder 22 dec: the house opens the room tool for a guest and your page when you are signed in */
  };
  const drawer = $("#cart"), scrimAll = $("#scrimAll");
  // the control that opened a layer gets the focus back when the layer closes
  let opener = null; const remember = () => { const a = document.activeElement; opener = a && a !== document.body && !a.closest("#cart,#mnav,#search") ? a : opener; };
  drawer.setAttribute("role", "dialog"); drawer.setAttribute("aria-modal", "true"); drawer.tabIndex = -1;
  // the page behind stands still while the cart is open; the focus goes to the drawer itself (no ring on the close button after a tap)
  const openCart = () => { remember(); renderCart(); closeLight(); $("#toast").classList.remove("show"); drawer.classList.add("open", "fresh"); setTimeout(() => drawer.classList.remove("fresh"), 900); scrimAll.classList.add("open"); drawer.setAttribute("aria-hidden", "false"); behind(true); document.documentElement.style.overflow = "hidden"; setTimeout(() => drawer.focus({ preventScroll: true }), 50); };
  // while the cart, the search or the menu is open, the page behind cannot be reached, also not by a screen reader's reading cursor
  const behind = (on) => ["#nav", "#view", "footer.site"].forEach((q) => { const el = $(q); if (el) el.inert = on; });
  RQ.behind = behind;
  const closeAll = () => { behind(false); const was = drawer.classList.contains("open") || $("#search").classList.contains("open") || $("#mnav").classList.contains("open"); if (was && opener && opener.isConnected && document.activeElement && document.activeElement.closest("#cart,#mnav,#search")) { try { opener.focus({ preventScroll: true }); } catch (e) {} } opener = null; if (was) $("#toast").classList.remove("show"); drawer.classList.remove("open"); scrimAll.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); $("#search").classList.remove("open"); $("#mnav").classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false"); closeMega(); closeLight(); document.documentElement.style.overflow = ""; };
  RQ.openCart = openCart; RQ.closeAll = closeAll;
  // keep the keyboard inside whatever layer is open (quick view, search, menu or cart)
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const layer = [".sheet.open", "#search.open", "#mnav.open", "#cart.open"].map((q) => document.querySelector(q)).find(Boolean);
    if (!layer) return;
    const f = $$(FOCUSABLE, layer).filter((el) => el.getClientRects().length);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (!layer.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  });
  // a look that is one thing short of complete: the thing, and what the whole look would save
  const lookNudge = (lines) => {
    const rate = +((window.RQ_CONFIG || {}).lookDiscount || 0); if (!rate || !RQ.LOOKS) return null;
    const left = {}; lines.forEach((l) => { left[l.product.handle] = (left[l.product.handle] || 0) + l.quantity; });
    S.lookDiscounts().forEach((d) => d.look.items.forEach((h) => left[h]--));
    let best = null;
    RQ.LOOKS.filter((L) => !S.deadOffers.has(L.id)).forEach((L) => { const miss = L.items.filter((h) => !(left[h] > 0)); if (miss.length !== 1 || L.items.length < 3) return; const p = RQ.byHandle(miss[0]); if (!p || S.isSoldOut(p)) return;
      const save = Math.round(L.items.reduce((s, h) => s + S.unit(h), 0) * rate); /* the missing thing at the price it is added for */ if (!best || save > best.save) best = { look: L, p, save }; });
    return best;
  };
  // the same look twice is one row ("2 × ...")
  RQ.discRows = (disc) => { const g = new Map(); disc.forEach((d) => { const x = g.get(d.look.id) || { name: d.look.name, label: d.look.label || "", n: 0, amount: 0 }; x.n++; x.amount += d.amount; g.set(d.look.id, x); });
    return [...g.values()].map((x) => `<div class="sum disc"><span>${x.n > 1 ? x.n + " × " : ""}${x.label ? esc(x.label) : `Hela looken ${esc(x.name)}`}</span><span>−${kr(x.amount)}</span></div>`).join(""); };
  function renderCart() {
    const lines = S.cartLines();
    const body = $("#cart .body"), foot = $("#cart footer");
    // the cart is drawn again after every change: remember which control had the focus and give it back
    const a = document.activeElement, had = !!a && a !== drawer && drawer.contains(a) && !a.closest("header");
    const key = !had ? "" : a.dataset.line ? `[data-line="${a.dataset.line}"][data-d="${a.dataset.d}"]` : a.dataset.rm ? `[data-rm="${a.dataset.rm}"]` : a.dataset.lineV ? `[data-line-v="${a.value}"]` : a.dataset.add ? `[data-add="${a.dataset.add}"]` : "";
    const refocus = () => { if (!had) return; let el = key ? $(key, drawer) : null; if (el && el.disabled && a.dataset.line) el = $(`[data-line="${a.dataset.line}"]:not([disabled])`, drawer); (el && !el.disabled ? el : drawer).focus({ preventScroll: true }); };
    if (!lines.length) {
      body.innerHTML = RQ.emptyCartHtml();
      foot.innerHTML = ""; refocus(); return;
    }
    const sub = S.cartSubtotal(), disc = S.allDiscounts(), net = sub - S.cartDiscount(), free = !!(S.freeShipping && S.freeShipping()), ship = S.shippingCost ? S.shippingCost("ombud") : 0, nudge = lookNudge(lines);
    // the things that make up a whole look carry its name, so removing one is not a surprise
    const inLook = {}; disc.forEach((d) => d.look.items.forEach((h) => { if (!inLook[h]) inLook[h] = d.look.name; }));
    const gapBlock = (nudge ? `<div class="gap look-nudge"><p class="eyebrow">Nästan hela looken ${esc(nudge.look.name)}</p><div class="gap-i"><img src="${RQ.cut(nudge.p)}" alt="" width="42" height="42" loading="lazy"><span><b>${esc(nudge.p.name)}</b><small>Lägg till och spara ${kr(nudge.save)}</small></span><button class="btn sm ghost" type="button" data-add="${S.vid(nudge.p.handle)}" aria-label="Lägg ${esc(nudge.p.name)} i varukorgen">Lägg till</button></div></div>` : RQ.fillGapHtml(lines, net)); /* your own things first, the suggestion after them (review 3 dec) */
    body.innerHTML = RQ.freeShipHtml(net) + lines.map((l) => `<div class="line"><a href="${RQ.pHref(l.product, l.id.split("::")[1])}" data-close tabindex="-1" aria-hidden="true"><img ${RQ.vImg(l.product, l.id.split("::")[1])} alt="" width="74" height="92" loading="lazy" decoding="async"></a><div><h3><a href="${RQ.pHref(l.product, l.id.split("::")[1])}" data-close>${esc(l.product.name)}</a></h3>${S.several(l.product) ? `<select class="line-v" data-line-v="${l.id}" aria-label="${S.ask(l.product).label}, ${esc(l.product.name)}">${S.variantsOf(l.product).map((x) => `<option value="${x.id}"${x.id === l.id ? " selected" : ""}${x.soldOut && x.id !== l.id ? " disabled" : ""}>${esc(x.title)}${x.soldOut ? ", slut" : ""}</option>`).join("")}</select>` : l.variant.title !== "Standard" ? `<div class="v">${esc(l.variant.title)}</div>` : ""}${inLook[l.product.handle] ? `<div class="v lk-tag"><span>Ingår i looken</span> <span>${esc(inLook[l.product.handle])}</span></div>` : ""}<div class="qty"><button type="button" data-line="${l.id}" data-d="-1" aria-label="Minska antalet ${esc(l.product.name)}"${l.quantity <= 1 ? " disabled" : ""}>−</button><input value="${l.quantity}" aria-label="Antal ${esc(l.product.name)}" readonly tabindex="-1"><button type="button" data-line="${l.id}" data-d="1" aria-label="Öka antalet ${esc(l.product.name)}"${l.quantity >= 99 ? " disabled" : ""}>+</button></div><button class="rm" type="button" data-rm="${l.id}" aria-label="Ta bort ${esc(l.product.name)}">Ta bort</button></div><span class="lp">${kr(l.lineTotal)}${l.quantity > 1 ? `<small>${kr(l.variant.price)}/st</small>` : ""}</span></div>`).join("") + gapBlock +
      window.RQ_WHEN(`<div class="example-note" style="margin-top:1.2rem"><span>●</span><span><b>Testläge.</b> Varukorgen innehåller exempelprodukter. Du kan prova kassan, men inget betalas och inget skickas.</span></div>`, "");
    // a step with + or −: say the new number and the total (the drawer is drawn again, so its own text is not read)
    if (had && a.dataset.line) { const l = lines.find((x) => x.id === a.dataset.line), said = $("#cartSaid"); if (l && said) said.textContent = `${l.product.name}: ${l.quantity} st. Totalt ${kr(net + ship)}.`; }
    foot.innerHTML = `<div class="sum"><span>Delsumma</span><span>${kr(sub)}</span></div>${RQ.discRows(disc)}<div class="sum small"><span>Frakt till ombud eller paketskåp</span><span>${free ? "Fri" : kr(ship)}</span></div><div class="sum total"><span>Totalt</span><span>${kr(net + ship)}</span></div><div class="sum small"><span>Varav moms (25 %)</span><span>${kr(S.vatIncluded(net + ship))}</span></div><a class="btn block" href="#kassa" data-close>Till kassan</a><button class="btn ghost block cart-room" type="button" data-cart-room>${RQ.roomIco}Se varorna i ditt rum</button>`;
    refocus();
  }
  /* signed in or out in another tab: the profile and the sign-in page show what is true now */
  let inn0 = !!S.customer();
  S.onChange((w) => { if (w !== "customer" && w !== "all") return; const inn = !!S.customer(), other = inn !== inn0; inn0 = inn; if (other && S.remote && /^(konto|mitt-hem|logga-in|skapa-konto|onskelista)$/.test(current || "")) setTimeout(() => RQ.router()); });
  /* a heart pressed in another tab */
  S.onChange((w) => { if (w === "wish" && S.remote) $$("[data-wish]").forEach((b) => { const on = S.isWished(b.dataset.wish), t = $("span", b); b.setAttribute("aria-pressed", String(on)); if (t && /^(Spara|Sparad)$/.test(t.textContent.trim())) t.textContent = on ? "Sparad" : "Spara"; }); });
  /* another size or colour of what lies in the cart: the row stays, the price follows and is read out */
  drawer.addEventListener("change", (e) => { const v = e.target.closest("[data-line-v]"); if (!v) return; const to = v.value, r = S.variantById(to); if (!S.setVariant(v.dataset.lineV, to)) return renderCart();
    const said = $("#cartSaid"); if (said && r) said.innerHTML = `<span>${esc(r.product.name)}</span>, <span>${esc(r.variant.title)}</span>. <span>Totalt ${$("#cart .sum.total span:last-child").textContent}.</span>`; });
  S.onChange((w) => { RQ.paintShell(); if (drawer.classList.contains("open")) renderCart(); });
  /* today's price and stock from Shopify (shopify.js): the cards on the page and the product page follow, the page stays where it is */
  S.onChange((w) => { if (w !== "range") return; const hit = S.changed || [];
    $$("article.card").forEach((c) => { const f = $("[data-wish]", c), h = f && f.dataset.wish, p = hit.includes(h) && RQ.byHandle(h); if (!p) return;
      const t = document.createElement("template"); t.innerHTML = RQ.card(p); const n = t.content.firstElementChild, now = $(".ct .price,.ct .pblock", c), nw = $(".ct .price,.ct .pblock", n); if (now && nw) now.replaceWith(nw);
      const tag = $(".tag-sale", c), nt = $(".tag-sale", n), add = $(".qadd", c), na = $(".qadd", n);
      if (tag) tag.hidden = !nt; if (nt && tag) { tag.className = nt.className; tag.textContent = nt.textContent; } else if (nt) $(".ph", c).appendChild(nt);
      if (add) add.hidden = !na; else if (na) $(".ct", c).before(na); });
    if (hit.some((h) => current === "produkt-" + h)) { const y = scrollY; RQ.stayPut = true; RQ.router(); scrollTo(0, y); } });
  // the browser's storage is full: say that this will not be kept, instead of a cart that is empty after a reload
  let fullAt = 0;
  S.onChange((w) => {
    if (w !== "full" || Date.now() - fullAt < 6000) return; fullAt = Date.now();
    setTimeout(() => { if (!S.store.lost) { fullAt = 0; return; } S.store.lost = null; const t = $("#toast"); if (t.classList.contains("show") && /webbläsarens minne|browser.s memory/i.test(t.textContent)) return; RQ.toast('Webbläsarens minne är fullt. Det här finns kvar tills du stänger sidan. <a href="#mitt-hem">Rensa något</a>'); }, 0);
  });
  // day/evening on a room picture: the same room after sunset, so you see how the lamps change it
  /* the total cost up front: shipping on the product page, so nothing new appears in the checkout */
  RQ.shipNote = (p, price) => { /* price: the chosen variant's, when the variants cost different */
    const free = (window.RQ_CONFIG || {}).freeShippingFrom, ship = (S.SHIPPING || [])[0], pr = price || p.price;
    if (!ship) return "";
    if (free && pr >= free) return `<p class="ship-note"><b>Fri frakt</b> till ombud och paketskåp. Totalt ${S.kr(pr)}.</p>`;
    return `<p class="ship-note">Frakt ${S.kr(ship.price)} till ombud och paketskåp${free ? `, fri frakt från ${S.kr(free)}` : ""}.</p>`;
  };
  RQ.payRow = () => { const m = (window.RQ_CONFIG || {}).payments || []; return m.length ? `<ul class="payrow" aria-label="Betalsätt">${m.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""; };
  // price with the Swedish rule for reductions: when a product is on sale (p.was = earlier price) the lowest price of
  // the last 30 days (p.low30, from Shopify price history) is shown next to the new price (prisinformationslagen 7 a §)
  /* v: one variant (its own price, from p.vinfo); without one, a product whose variants cost different shows "från" the lowest */
  RQ.priceHtml = (p, kind, v) => {
    const cls = kind === "pdp" ? "pprice" : "price", r = !v && p.vinfo ? S.priceRange(p) : null, from = r && r.varies ? "Från " : "";
    const price = v ? v.price : r ? r.min : p.price, was = v ? v.was : r && r.varies ? 0 : p.was, low30 = v ? v.low30 : p.low30;
    if (!was || was <= price) return `<span class="${cls}">${from}${kr(price)}</span>`;
    const low = low30 || was;
    const two = `<span class="${cls} sale">${kr(price)}</span><span class="low30">Tidigare lägsta pris (30 dagar): ${kr(low)}</span>`;
    return kind === "pdp" ? two : `<span class="pblock">${two}</span>`; /* one block in the card's row (audit 3 dec): the name keeps its width */
  };
  // two things that close the gap to free shipping, picked from the rooms already in the cart
  RQ.fillGapHtml = (lines, net) => {
    const from = (window.RQ_CONFIG || {}).freeShippingFrom; if (!from || !lines.length || net >= from) return "";
    const gap = from - net, inCart = new Set(lines.map((l) => l.product.handle)), rooms = new Set(lines.flatMap((l) => l.product.rooms));
    const picks = RQ.PRODUCTS.filter((p) => !inCart.has(p.handle) && !S.isSoldOut(p) && p.price >= gap && p.price <= gap + 400)
      .sort((a, b) => (b.rooms.some((r) => rooms.has(r)) - a.rooms.some((r) => rooms.has(r))) || a.price - b.price).slice(0, 2);
    if (!picks.length) return "";
    return `<div class="gap"><p class="eyebrow">Passar till det du valt</p>${picks.map((p) => `<div class="gap-i"><img src="${RQ.cut(p)}" alt="" loading="lazy"><span><b>${esc(p.name)}</b><small>${S.priceText(p)}</small></span><button class="btn sm ghost" type="button" data-add="${S.vid(p.handle)}" aria-label="Lägg ${esc(p.name)} i varukorgen">Lägg till</button></div>`).join("")}</div>`;
  };
  RQ.freeShipHtml = (net) => {
    const from = (window.RQ_CONFIG || {}).freeShippingFrom; if (!from) return "";
    const left = Math.max(0, from - net), pct = left ? Math.min(97, Math.floor((net / from) * 100)) : 100;
    return `<div class="fsm" role="status"><p>${left ? `<b>${kr(left)}</b> kvar till fri frakt` : "<b>Fri frakt</b> på den här beställningen"}</p><span class="fsm-bar"><i style="width:${pct}%"></i></span></div>`;
  };
  // an empty cart or checkout is never a dead end: two looks and what you looked at last
  RQ.emptyCartHtml = (wide) => {
    const seen = (S.recentlySeen ? S.recentlySeen("") : []).slice(0, wide ? 4 : 2), looks = RQ.lookWhole ? RQ.LOOKS.filter(RQ.lookWhole).slice(0, 2) : [], pct = Math.round(((window.RQ_CONFIG || {}).lookDiscount || 0) * 100);
    return `<div class="empty-cart${wide ? " wide" : ""}">${wide ? "<h2>Varukorgen är tom</h2>" : "<h3>Varukorgen är tom</h3>"}${looks.length ? `<p>Börja med en färdig look.${pct ? ` Hela looken ger ${pct} % rabatt.` : ""}</p>` : "<p>Det du lägger i varukorgen visas här.</p>"}
      <div class="ec-looks"${looks.length ? "" : " hidden"}>${looks.map((l) => `<a class="ec-look" href="#look-${l.id}" data-close><span class="ec-imgs">${l.items.slice(0, 3).map((h) => `<img src="${RQ.cut(RQ.byHandle(h))}" alt="" loading="lazy">`).join("")}</span><span><b>${esc(l.name)}</b><small>${l.items.length} saker${RQ.lookNet ? ` · ${S.kr(RQ.lookNet(l))}` : ""}</small></span></a>`).join("")}</div>
      ${seen.length ? `<p class="eyebrow" style="margin-top:1.6rem">Senast visade</p><div class="ec-seen">${seen.map((p) => `<a href="#produkt-${p.handle}" data-close><img src="${RQ.img(p, 600)}" alt=""><span>${esc(p.name)}</span></a>`).join("")}</div>` : ""}
      ${RQ.svepNudge ? RQ.svepNudge("Vet du inte var du ska börja?", "Svep tio kort, så hittar vi det som passar dig.").replace('class="sv-nudge"', 'class="sv-nudge" data-close') : ""}
      <a class="btn ghost" href="#butik" data-close style="margin-top:1.6rem">Till butiken</a></div>`;
  };

  // search overlay
  const sInput = $("#searchInput"), sRes = $("#searchRes");
  // help pages people look for in the search box (words are matched without å ä ö)
  const HELP = [
    ["frakt", "Frakt & leverans", /^(frakt|leverans|leverera|skicka|hemleverans|ombud|paketskap|shipping|delivery)/],
    ["returer", "Returer & återbetalning", /^(retur|aterbetal|oppet kop|bytesratt|byta|refund)/],
    ["angra", "Ångra avtalet här", /^(angra|anger|avbestall|cancel|withdraw)/],
    ["betalning", "Betalning", /^(betal|klarna|swish|faktura|pay)/],
    ["spara-order", "Spåra min beställning", /^(sparning|paket|order|bestallning|track)/, /^spår/],
    ["kontakt", "Kontakt", /^(kontakt|kundservice|kundtjanst|support|mejl|telefon|contact)/],
    ["faq", "Vanliga frågor", /^(fraga|fragor|faq|hjalp|help)/],
    ["hitta-ratt-present", "Hitta rätt present", /^(present|gava|julklapp|gift)/],
    ["presentkort", "Presentkort", /^(present|gava|julklapp|gift)/],
    ["juridik-garanti", "Reklamation & garanti", /^(reklam|garanti|trasig|skad|warranty)/],
  ];
  /* våra egna sidor och verktyg i sökrutan (genomgången 24 dec): adress, namn, vad man gör där, orden som leder dit */
  const TOOLS = [
    ["mitt-rum", "Mitt rum", "Se sakerna på ett foto av ditt eget rum", /(mitt rum|prova hemma|se hemma|placera|exempelrum|rumsbild|ladda upp|foto)/],
    ["mala-vaggen", "Måla väggen", "Se en ny färg på väggen direkt", /(\bmala|\bvagg|\bfarg|\bkulor|\bpaint|\bwall|\bcolou?r)/],
    ["tavelvaggen", "Tavelväggen", "Se bilderna i ram på väggen, med mått för spikarna", /(\btavl|\btavel|\baffisch|\bposter|\bram\b|\bramar|\bfotovagg|\bgallery|\bprint)/],
    ["matthjalpen", "Måtthjälpen", "Rätt storlek på matta, gardiner, tavla och duk", /(\bmatt|storlek|\bmata|hur stor|centimeter|\bcm\b|gardinlangd|\bsize|measure)/],
    ["skapa", "Skapa fritt", "Gör om rum, hus eller trädgård i en bild", /(skapa|mala om|mala vagg|mala fasad|mala |fasad|\bhus|tradgard|altan|balkong|renover|bygga|golv|ai-bild|tapet|garden|paint)/],
    ["svep", "Svep", "Hitta din stil på en minut", /(svep|min stil|hitta stil|swipe|stiltest)/],
    ["svep-ihop", "Svep tillsammans", "Se vad ni båda gillar", /(tillsammans|sambo|partner|together)/],
    ["studio-stylist", "Fråga stylisten", "Råd om inredning, material och mått", /(stylist|radgiv|inredningshjalp|chatt|\btips)/],
    ["hitta-ratt", "Hitta rätt", "Svara på två frågor och få ett urval", /(hitta ratt|guide|hjalp mig valja)/],
    ["looks", "Looks", "Färdiga rum där allt passar ihop", /(\blook|moodboard|inspiration|ideer|fardiga rum)/],
    ["studio-plus", "Studio Plus och Pro", "Fler AI-bilder varje månad", /(abonnemang|prenumer|studio plus|studio pro|subscription)/],
    ["studio", "Studio", "Alla verktyg på ett ställe", /(verktyg|studio|\btools)/],
    ["mitt-hem", "Min profil", "Det du sparat, beställningar och konto", /(profil|konto|logga in|login|mina sidor|installning|losenord|account|favorit|sparat|sparade)/],
    ["app", "RumIQ som app", "Lägg butiken på hemskärmen", /^(app|appen|hemskarm|installera|download)/],
    ["onska", "Önska", "Rösta fram nästa produkt", /^(onska|onskemal|rosta|wish)/],
    ["erbjudanden", "Erbjudanden", "Kampanjer och rabatter", /^(rea|rabatt|erbjud|kampanj|sale)/],
  ];
  /* "lampa under 500", "max 300 kr", "under 1 000": priset läses ut och resten söks som vanligt */
  const priceIn = (q) => { const m = / (?:under|max|högst|upp till|mindre än|billigare än|below|less than)\s+(\d[\d\s]*)\s*(?:kr|kronor|:-|sek)?(?= |$)/i.exec(" " + q); if (!m) return null; const max = +m[1].replace(/\s/g, ""); return max ? { max, rest: (" " + q).replace(m[0], " ").replace(/\s+/g, " ").trim() } : null; };
  /* en fråga i sökrutan får ett svar, inte noll träffar: chattens kunskap laddas när rutan öppnas */
  const ASKS = /(\?\s*$)|^\s*(hur|vad|vilken|vilket|vilka|var|vart|när|varför|vem|kan|får|är|har|ska|måste|går|how|what|which|where|when|why|can|do|is)\s+\S+/i;
  const answerIn = (q, any) => { if (!RQ.stylistAnswer || q.length < 6) return ""; if (RQ.kbEn && !RQ.KB_EN && RQ.isEnglish(q)) RQ.kbEn().then(() => { if (sInput.value.trim() === q) sInput.dispatchEvent(new Event("input", { bubbles: true })); }, () => {}); const isQ = any || ASKS.test(q), k = RQ.kbAnswer(q); if (!isQ && !(k && k.sure)) return ""; const a = RQ.stylistAnswer(q); if (a.unknown || a.hi || !a.text || !a.text.length) return "";
    return `<section class="s-ans" aria-label="Svar"><p class="eyebrow">Svar</p><p>${RQ.bits(a.text[0])}</p><div class="s-ans-go">${a.help ? `<a class="btn sm" href="#${esc(a.help.route)}" data-close>${esc(a.help.label)}</a>` : a.see ? `<a class="btn sm" href="#skapa" data-sk-todo="${esc(a.see)}" data-close>Prova på ditt foto</a>` : ""}<button class="tlink" type="button" data-ask-q="${esc(q)}">Läs mer i chatten</button></div></section>`; };
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-ask-q]"); if (!b || !RQ.ask) return; e.preventDefault(); const q = b.dataset.askQ; closeAll(); RQ.ask.open(q); });
  /* en önskan som följer med till Skapa fritt: chatten, sökrutan och Svep skriver texten åt dig */
  RQ.WISH = "rumiq-skapa-todo";
  /* a sentence of the chat in its pieces (studio.js: J): names and numbers apart from the words, so that the words can be translated */
  RQ.bits = (s) => { const l = String(s).split("\u2063"); return l.length < 2 ? esc(s) : l.map((x) => (x.trim() ? `<span>${esc(x)}</span>` : x)).join(""); };
  RQ.styleWish = (id) => ({ skandinavisk: "Gör om rummet i skandinavisk stil med ljust trä, linne och mycket ljus", minimalistisk: "Gör om rummet i minimalistisk stil med få saker, rena linjer och lugna ytor", klassisk: "Gör om rummet i klassisk stil med mörkare trä, mässing och tidlösa former", mjuk: "Gör rummet mjukt och ombonat med textil i lager, varma toner och dämpat ljus" })[id] || "";
  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("[data-sk-todo]"); if (!a) return; RQ.ss.set(RQ.WISH, a.dataset.skTodo || a.textContent.trim()); if (RQ.currentRoute() === "skapa") { e.preventDefault(); RQ.router(); } }, true);
  const toolRow = (l, title) => (l.length ? `<div class="s-tools"><p class="eyebrow">${title}</p><div>${l.map((x) => `<a class="s-tool" href="#${x[0]}" data-close><b>${x[1]}</b><span>${x[2]}</span></a>`).join("")}</div></div>` : "");
  const toolsFor = (q) => { const f = S.fold(q), own = (x) => S.fold(x[1]).startsWith(f); return f.length < 2 ? [] : TOOLS.filter((x) => own(x) || x[3].test(f)).sort((a, b) => own(b) - own(a)).slice(0, 3); };
  RQ.nProd = nProd;
  const POPULAR = () => `<p class="eyebrow" style="margin-bottom:1rem">Populärt</p><div class="chips">${["Lampa", "Ek", "Lin", "Förvaring", "Badrum", "Present", "Hall", "Lugnt och varmt", "Mjukt i sovrummet"].map((t) => `<button class="chip" type="button" data-q="${t}">${t}</button>`).join("")}</div>`;
  // the number of hits is read out from one status line that stays (a status drawn anew with the hits is often not read)
  const said = (t) => { const el = $("#searchSaid"); if (el && el.textContent !== t) el.textContent = t; };
  const doSearch = () => {
    const q = sInput.value.trim(), pr = priceIn(q), tones = RQ.toneChips ? RQ.toneChips() : "";
    let ans = answerIn(q); const st0 = RQ.searchState, ext = RQ.flowSearch && !(pr && !(st0 && st0.tone)) && !(ans && ASKS.test(q)) ? RQ.flowSearch(q) : null;
    said(!q && !ext ? "" : ext ? (ext.list.length ? nProd(ext.list.length) : "Inga träffar") : "");
    $("#search").classList.toggle("has-q", !!q);
    if (!q && !ext) { sRes.innerHTML = `${toolRow(TOOLS.slice(0, 3), "Gå direkt till")}${POPULAR()}${tones}`; return; }
    if (ext) { sRes.innerHTML = `${tones}${ext.note ? `<p class="small s-note">${ext.note}</p>` : ""}${ext.list.length ? `<p class="eyebrow" style="margin-bottom:1rem">${nProd(ext.list.length)}</p>${RQ.gridMore(ext.list, { step: 24, vOf: ext.vOf })}` : `<div class="empty"><h3>Inga träffar</h3><p>Prova en annan färg eller ett annat ord.</p></div>`}`; RQ.watch(sRes); pick(); return; }
    const base = pr ? pr.rest : q; let found = pr && !base ? { list: RQ.PRODUCTS.slice() } : S.search(base), sized = "";
    /* a size nobody has ("matta 200x300"): the thing itself, with a line that says so */
    if ((!found.list.length || found.part) && !found.short) { const m = /\d+\s*(?:[x×*]\s*\d+)?\s*(?:cm|mm|m)?/i.exec(base), rest = m && base.replace(m[0], " ").replace(/\s+/g, " ").trim(); if (rest && rest.length > 2) { const f2 = S.search(rest); if (f2.list.length) { found = f2; sized = m[0].trim(); } } }
    /* a thing we do not sell ("spegel", "hylla"): said plainly, with what we have for it, instead of things that only mention the word */
    let no = null; if (!pr && !ans && (found.weak || !found.list.length) && !found.short && RQ.stylistAnswer && q.length > 2 && !ASKS.test(q)) { const a = RQ.stylistAnswer("har ni " + q); if (!a.unknown && !a.kb && /(har|säljer) vi inte/.test((a.text || [])[0] || "")) no = a;
      /* nothing in the range has the word: what the chat would say to it ("present mamma", "svart", "lampskärm") */
      else if (!found.list.length) { const b = RQ.stylistAnswer(q); if (!b.unknown && !b.hi && b.kb) ans = answerIn(q, true); else if (!b.unknown && !b.hi && (b.picks || []).length) no = { text: [b.soft ? "Ingen exakt träff. Det här ligger närmast." : b.text[0]], picks: b.picks }; } }
    if (no) found = { list: (no.picks || []).slice(), fixed: "" };
    const words = S._words(base || q), raw = S.norm(q).split(/\s+/);
    // with the room switch on the cards show "% färgmatch": then the best match comes first (the search order breaks ties)
    const list = pr ? found.list.filter((p) => p.price <= pr.max).sort((a, b) => b.price - a.price) : found.list, near = pr && !list.length ? found.list.slice().sort((a, b) => a.price - b.price).slice(0, 4) : [];
    const tools = pr ? [] : toolsFor(q);
    /* "måla om", "renovera": a tool is the answer, and products that only mention the word are left out */
    if (found.weak && tools.length) list.length = 0;
    if (found.short) { sRes.innerHTML = `<p class="small s-note">Skriv minst två bokstäver.</p>${POPULAR()}`; said("Skriv minst två bokstäver."); return; }
    const arts = RQ.ARTICLES.filter((a) => S.norm(a.title + " " + a.lead).includes(S.norm(q)));
    const cats = RQ.CATEGORIES.filter((c) => S.fold(c.name).includes(S.fold(q)) && RQ.PRODUCTS.some((p) => p.cat === c.id));
    const help = HELP.filter((h) => words.some((w) => h[2].test(w)) || (h[3] && raw.some((w) => h[3].test(w))) || h[2].test(S.fold(q)));
    const links = `${cats.map((c) => `<a class="chip" href="#kategori-${c.id}" data-close>${esc(c.name)}</a>`).join("")}${help.map((h) => `<a class="chip s-help" href="#${h[0]}" data-close>${h[1]}</a>`).join("")}`;
    if (near.length) { said("Inga träffar"); sRes.innerHTML = `<p class="s-fix">Inget under ${kr(pr.max)} just nu. Det här ligger närmast.</p>${RQ.grid(near)}`; RQ.watch(sRes); pick(); return; }
    const nl = tools.length + help.length + cats.length;
    said(ans && ASKS.test(q) ? "Svar" : list.length ? nProd(list.length) : tools.length ? `${nl} ${nl === 1 ? "länk" : "länkar"}` : help.length || cats.length ? `${help.length + cats.length} ${help.length + cats.length === 1 ? "länk" : "länkar"}` : "Inga träffar");
    sRes.innerHTML = `${found.fixed ? `<p class="s-fix">Menade du <b>${esc(found.fixed)}</b>? Här är träffarna för det.</p>` : ""}${no ? `<p class="s-fix">${no.text.map(RQ.bits).join(" ")}</p>` : ""}${found.part ? `<p class="s-fix">Alla ord gav ingen träff. Det här har vi när det gäller <b>${esc(found.part)}</b>.</p>` : ""}${sized ? `<p class="s-fix">Inget med måttet ${esc(sized)} just nu. Det här har vi.</p>` : ""}${ans}${toolRow(tools, "Verktyg och sidor")}${links ? `<div class="chips" style="margin-bottom:1.6rem">${links}</div>` : ""}
      ${list.length ? `<p class="eyebrow" style="margin-bottom:1rem">${nProd(list.length)}</p>${RQ.gridMore(list, { step: 24, vOf: (p) => RQ.wordVar(p, base || q) })}` : nl || ans ? "" : `<div class="empty"><h3>Inga träffar på ”${esc(q)}”</h3><p>Prova ett annat ord, eller beskriv med egna ord vad du behöver.</p><div class="ctrl-row"><button class="btn" type="button" data-ask-q="${esc(q)}">Fråga RumIQ</button><a class="btn ghost" href="#studio-sok" data-close>Beskriv med egna ord</a></div></div>${RQ.svepNudge ? RQ.svepNudge("Hittar du inte rätt ord?", "Svep i stället. Tio kort, så visar vi vad som passar dig.").replace('class="sv-nudge"', 'class="sv-nudge" data-close') : ""}`}
      ${arts.length ? `<p class="eyebrow" style="margin:2.4rem 0 1rem">Från magasinet</p><div class="mag-grid">${arts.slice(0, 3).map(RQ.magCard).join("")}</div>` : ""}`;
    RQ.watch(sRes);
    pick();
  };
  // with a mouse and keyboard, Enter opens the first hit: it is marked so you can see what Enter will open
  const pick = () => { const fine = matchMedia("(hover:hover) and (pointer:fine)").matches; $$(".s-pick", sRes).forEach((e) => e.classList.remove("s-pick")); const f = fine && sInput.value.trim() ? sItems().find((el) => el.matches(".card .ct a")) || sItems().find((el) => el.matches("a.chip")) : null; if (f) (f.closest(".card") || f).classList.add("s-pick"); return f; };
  RQ.doSearch = doSearch;
  let sT; sInput.addEventListener("input", () => { clearTimeout(sT); sT = setTimeout(doSearch, 140); });
  RQ.openSearch = () => { const from = document.activeElement; closeAll(); opener = from && from !== document.body ? from : null; $("#toast").classList.remove("show"); $("#search").classList.add("open"); behind(true); $("#search").scrollTop = 0; document.documentElement.style.overflow = "hidden"; doSearch(); RQ.loadTools().then(() => { if ($("#search").classList.contains("open") && sInput.value.trim()) doSearch(); }, () => {}); const into = (n) => { sInput.focus(); if (document.activeElement === sInput) sInput.select(); else if (n) requestAnimationFrame(() => into(n - 1)); }; setTimeout(() => into(30), 60); }; // the field may still be turning visible (reduced motion): try again on the next frames
  /* Enter, or the keyboard's own Sök key (Android sends it as a form submit, sometimes without a plain Enter keydown):
     with a mouse the marked first hit opens; on a phone the keyboard goes away so the hits show, and a single product opens */
  const searchGo = () => {
    clearTimeout(sT); doSearch(); const first = pick(); if (first) { first.click(); return; }
    const prods = $$(".card .ct a", sRes); if (prods.length === 1 && sInput.value.trim()) { sInput.blur(); prods[0].click(); return; }
    // the focus moves to the top of the hits (still inside the search), which puts the keyboard away
    const head = $(".eyebrow, .empty h3, .chips a", sRes); if (head) { if (!head.matches("a")) head.tabIndex = -1; head.focus({ preventScroll: true }); head.scrollIntoView({ block: "nearest" }); } else sInput.blur();
  };
  const sForm = $("#searchForm"); if (sForm) sForm.addEventListener("submit", (e) => { e.preventDefault(); searchGo(); });
  // keys in the search: Enter puts the keyboard away on a phone and steps into the hits, the arrows walk through them
  const sItems = () => $$("a.chip, button.chip, .card .ct a, .empty a, .mag-grid a", sRes).filter((el) => el.offsetParent);
  $("#search").addEventListener("keydown", (e) => {
    const items = sItems(), i = items.indexOf(document.activeElement), inField = e.target === sInput;
    if ((e.key === "Enter" || e.keyCode === 13) && inField && !e.isComposing) { e.preventDefault(); searchGo(); return; }
    if (e.key === "ArrowDown" && inField && items.length) { e.preventDefault(); ($(".card .ct a", sRes) || items[0]).focus(); return; }
    if (i < 0 || !/^Arrow(Down|Up|Left|Right)$/.test(e.key)) return;
    e.preventDefault(); const n = i + (/Down|Right/.test(e.key) ? 1 : -1);
    if (n < 0) sInput.focus(); else if (items[n]) items[n].focus();
  });

  // mega menus
  const megaBtns = $$("[data-mega]");
  function closeMega() { megaBtns.forEach((b) => b.setAttribute("aria-expanded", "false")); $$(".mega").forEach((m) => m.classList.remove("open")); $("#nav").classList.remove("open"); }
  megaBtns.forEach((b) => {
    const m = document.getElementById(b.dataset.mega);
    let hoverAt = 0; /* opened by the pointer a moment ago: the click that follows keeps it open */
    const open = () => { closeMega(); b.setAttribute("aria-expanded", "true"); m.classList.add("open"); $("#nav").classList.add("open"); };
    b.addEventListener("click", () => { if (b.getAttribute("aria-expanded") === "true" && Date.now() - hoverAt < 1200) return; if (b.getAttribute("aria-expanded") === "true") closeMega(); else open(); });
    b.parentElement.addEventListener("mouseenter", () => { if (!matchMedia("(hover:hover)").matches) return; if (b.getAttribute("aria-expanded") !== "true") hoverAt = Date.now(); open(); });
  });
  $("#nav").addEventListener("mouseleave", () => matchMedia("(hover:hover)").matches && closeMega());
  /* keyboard: Escape closes the panel and returns to its button, tabbing out of the panel closes it */
  megaBtns.forEach((b) => { const li = b.parentElement;
    li.addEventListener("keydown", (e) => { if (e.key === "Escape" && b.getAttribute("aria-expanded") === "true") { e.stopPropagation(); closeMega(); b.focus(); } });
    li.addEventListener("focusout", (e) => { if (b.getAttribute("aria-expanded") === "true" && e.relatedTarget && !li.contains(e.relatedTarget)) closeMega(); });
  });
  /* the menu shows where you are, and every icon in the bar says what it is when the mouse rests on it */
  /* the top menu is Butik, Looks and Studio (founder 10 dec: Upptäck left it, its page is still there); the tools and what they lead to mark Studio */
  const NAV_AT = [[/^(butik|kategori-|produkt-|rum$|rum-|nyheter|favoriter|erbjudanden|kollektion-|presentkort|for-dig)/, 0], [/^(looks$|look-|kollektioner)/, 1], [/^(studio$|studio-(?:stylist|sok|hemurval|stil)$|studio-plus|skapa$|mala-vaggen$|tavelvaggen$|matthjalpen|mitt-rum|svep|hitta-ratt|presentguiden)/, 2]];
  const navMark = () => {
    const r = location.hash.slice(1) || location.pathname.replace(/\/$/, "").split("/").pop() || "", hit = NAV_AT.find(([re]) => re.test(r));
    $$(".menu > li > a, .menu > li > button").forEach((el, i) => { const on = !!hit && hit[1] === i; el.classList.toggle("active", on); if (el.tagName === "A") { if (on) el.setAttribute("aria-current", "page"); else el.removeAttribute("aria-current"); } });
    $$(".tools > a[aria-label], .tools > button[aria-label], #lampBtn").forEach((el) => { const t = el.getAttribute("aria-label"); if (el.title !== t) el.title = t; });
    const rp = $(".roompill"); if (rp && !rp.title) rp.title = "Mitt rum";
    pillName();
  };
  // the Mitt rum link says what its number is ("Mitt rum, 4 saker i rummet"), also where only the picture and the number show
  const pillName = () => { const rp = $(".roompill"), n = rp ? +($(".badge", rp) || {}).textContent || 0 : 0; if (rp) rp.setAttribute("aria-label", n ? `Mitt rum, ${n} ${n === 1 ? "sak" : "saker"} i rummet` : "Mitt rum"); };
  if (window.MutationObserver && $(".roompill .badge")) new MutationObserver(pillName).observe($(".roompill .badge"), { childList: true, characterData: true, subtree: true });
  RQ.navMark = navMark;
  if (window.MutationObserver) new MutationObserver(navMark).observe($("#view"), { childList: true });
  document.addEventListener("DOMContentLoaded", navMark);

  // global clicks
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-wish],[data-add],[data-open-cart],[data-close],[data-open-search],[data-q],[data-rm],[data-undo-rm],[data-line],[data-action],[data-cart-room],#burger,#mnavClose,a[href^='#']");
    if (!t) { if (!e.target.closest(".mega,.nav")) closeMega(); return; }
    if (t.matches("[data-wish]")) { const on = S.toggleWish(t.dataset.wish); t.setAttribute("aria-pressed", on); if (t.classList.contains("chip")) t.textContent = on ? "Sparad" : "Spara"; if (t.closest(".pactions")) $("span", t).textContent = on ? "Sparad" : "Spara"; if (on && RQ.flyWish) RQ.flyWish(t); RQ.toast(S.customer() ? (on ? 'Sparad. <a href="#mitt-hem">Se din profil</a>' : "Borttagen ur din profil") : on ? 'Sparad. <a href="#onskelista">Se det du sparat</a>' : "Inte längre sparad"); return; }
    if (t.matches("[data-add]")) {
      // a card's + on a product with several colours asks which colour (in the quick view), as Mitt rum does, instead of choosing one
      const qp = t.classList.contains("qadd") && RQ.byHandle(t.dataset.add.split("::")[0]);
      if (qp && qp.variants && qp.variants.length > 1 && RQ.sheet) { RQ.sheet.open(qp.handle, { from: t, ask: t.dataset.at == null, at: t.dataset.at }); return; }
      S.addToCart(t.dataset.add, 1); const pr = RQ.byHandle(t.dataset.add.split("::")[0]); RQ.confirmAdd(t, pr ? pr.name : ""); return; }
    if (t.matches("[data-open-cart]")) { e.preventDefault(); if (t.closest("#mnav")) closeAll(); openCart(); return; }
    if (t.matches("[data-open-search]")) { e.preventDefault(); RQ.openSearch(); return; }
    if (t.matches("[data-q]") && t.closest("#searchRes")) { sInput.value = t.dataset.q; doSearch(); return; }
    if (t.matches("[data-rm]")) { // nothing leaves the cart for good by one tap: the toast offers to put it back
      const l = S.cartLines().find((x) => x.id === t.dataset.rm), at = S._cart.findIndex((x) => x.v === t.dataset.rm), off0 = S.cartDiscount();
      S.setQty(t.dataset.rm, 0);
      const lost = off0 - S.cartDiscount(); // a look that is no longer whole loses its discount: say so, Ångra brings both back
      if (l) { undoRm = { v: l.id, q: l.quantity, at }; RQ.toast(`<span><span>${esc(l.product.name)} togs bort.</span>${lost > 0 ? ` <span>Utan den är looken inte hel, så rabatten på</span> ${kr(lost)} <span>försvinner.</span>` : ""}</span> <button type="button" data-undo-rm>Ångra</button>`, lost > 0 ? 9000 : 7000); }
      return; }
    if (t.matches("[data-undo-rm]")) { const u = undoRm; undoRm = null; $("#toast").classList.remove("show");
      if (u && !S._cart.some((x) => x.v === u.v)) { S._cart.splice(Math.min(Math.max(0, u.at), S._cart.length), 0, { v: u.v, q: u.q }); S.setQty(u.v, u.q); const b = $(`[data-rm="${u.v}"]`, drawer); if (b && drawer.classList.contains("open")) b.focus({ preventScroll: true }); }
      return; }
    if (t.matches("[data-line]")) { const l = S.cartLines().find((x) => x.id === t.dataset.line); if (l) S.setQty(l.id, l.quantity + +t.dataset.d); return; }
    if (t.matches("[data-action=cookies]")) { RQ.showCookies(true); return; }
    if (t.id === "burger" && $("#mnav").classList.contains("open")) { closeAll(); return; } // the burger closes what it opened (a tap while the menu slides in)
    if (t.id === "burger") { opener = t; $("#mnav").classList.add("open"); behind(true); t.setAttribute("aria-expanded", "true"); document.documentElement.style.overflow = "hidden"; setTimeout(() => $("#mnavClose").focus(), 60); return; }
    if (t.id === "mnavClose") { closeAll(); return; }
    if (t.matches("a[data-after]")) RQ.ss.set("rumiq-after-login", "#" + t.dataset.after);
    if (t.matches("[data-close]") || t.matches("a[href^='#']")) { closeAll(); }
    if (t.matches("[data-cart-room]")) { const hs = S.cartLines().map((l) => l.product.handle); const go = () => { hs.forEach((h) => RQ.room.add(h, true)); location.hash = "#mitt-rum"; }; closeAll(); if (RQ.room.has()) go(); else RQ.room.openSetup(go); }
  });
  let undoRm = null;
  scrimAll.addEventListener("click", closeAll);

  /* ---------------------------------------------------------------- layers and the Back button
     Menu, search, cart, the picture viewer, the 3D view and the room sheets put ONE entry in the history while any
     of them is open. Back (the button, or the edge swipe on a phone) then closes the layer and the page stays
     where it was. Closing a layer by its own button takes that entry away again. Layers are found by their
     "open" class, so a new layer only needs to be a dialog directly in <body> (or be added to LAYERS). */
  /* ---------------------------------------------------------------- the bottom menu on a phone (founder 8 dec, like Skål & Co)
     Five places, always within reach. It slides away on the way down and comes back on the way up; it waits until the
     home film has been scrolled past, and stays away where the page has its own bar at the bottom (the buy bar, the
     checkout, the room tools, Svep's buttons) and while the cookie choice is open. */
  (() => {
    const dock = $("#dock"); if (!dock) return;
    const OWN = /^(produkt-|kassa$|mitt-rum|studio-|skapa$|svep|logga-in$)/;
    const PLACE = { hem: /^(hem)?$/, svep: /^svep/, butik: NAV_AT[0][0], looks: NAV_AT[1][0], studio: NAV_AT[2][0] }; /* the same list as the menu at the top, with Svep and the start page on their own */
    let here = "", lastY = scrollY, acc = 0, busy = false;
    const cookieOpen = () => { const c = $("#cookie"); return !!(c && c.classList.contains("show")); };
    const tick = () => {
      busy = false;
      const y = scrollY, d = y - lastY; lastY = y;
      const hero = document.body.classList.contains("on-home") && $("#view .hero"), film = !!hero && hero.getBoundingClientRect().bottom > innerHeight * 0.35;
      dock.classList.toggle("off", OWN.test(here) || cookieOpen() || film);
      const end = y + innerHeight >= document.documentElement.scrollHeight - 90;
      acc = (d > 0) === (acc > 0) ? acc + d : d;
      if (acc > 40 && y > 120 && !end) dock.classList.add("away"); else if (acc < -30 || y < 60 || end) dock.classList.remove("away");
    };
    const soon = () => { if (!busy) { busy = true; requestAnimationFrame(tick); } };
    addEventListener("scroll", soon, { passive: true });
    const ck = $("#cookie"); if (ck && window.MutationObserver) new MutationObserver(soon).observe(ck, { attributes: true, attributeFilter: ["class"] });
    RQ.dockMark = (raw) => {
      here = raw || ""; acc = 0; lastY = scrollY; dock.classList.remove("away");
      $$("a", dock).forEach((a) => { const on = !!(PLACE[a.dataset.dock] && PLACE[a.dataset.dock].test(here)); a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
      soon();
    };
    try { RQ.dockMark(currentRaw()); } catch (e) { /* the router marks it on the first page */ }
  })();

  const LAYERS = "#cart, #search, #mnav, .lb, body > [role=dialog]:not(#sheet):not(#cookie)";
  RQ.layers = (() => {
    let watched = [], hold = false, navFrom = null; const layerMo = new MutationObserver(() => sync());
    const dlg = () => $("dialog.m3d[open]");
    const anyOpen = () => watched.some((el) => el.classList.contains("open")) || !!dlg();
    const onTop = () => !!(history.state && history.state.rqLayer);
    // called after any layer opened or closed (class changes arrive here one microtask later)
    const sync = () => {
      if (hold) { hold = false; return; }
      if (anyOpen()) { if (!onTop()) { try { history.pushState({ rqLayer: 1 }, "", location.href); } catch (e) {} } }
      else if (onTop()) history.back();
    };
    const shut = () => { // Back was pressed: close whatever is open, without touching the history again
      closeAll();
      watched.forEach((el) => { if (!el.classList.contains("open")) return;
        if (el.classList.contains("lb")) RQ.lightbox.close();
        else if (el.id === "ask") RQ.ask.close();
        else { const x = el.querySelector("[data-sheet-close], .sheet-x, [data-close], .close, [data-hem-close]:not(.sheet-scrim), [data-mb-close]:not(.sheet-scrim)"); if (x) x.click(); else el.classList.remove("open"); } });
      const d = dlg(); if (d) d.close();
    };
    if (window.navigation && navigation.addEventListener) navigation.addEventListener("currententrychange", (e) => { navFrom = e.from ? e.from.index : null; });
    window.addEventListener("popstate", (e) => {
      if (anyOpen()) { shut(); return; }
      // an entry a layer left behind (the layer was closed by going somewhere else): step over it, the way we were going
      if (e.state && e.state.rqLayer) { const fwd = navFrom != null && navigation.currentEntry && navigation.currentEntry.index > navFrom; hold = false; if (fwd) history.forward(); else history.back(); }
    });
    // a link inside a layer: the new page takes the layer's place in the history (no dead step on the way back)
    window.addEventListener("click", (e) => {
      if (!onTop() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest("a[href]"); if (!a || !a.closest("#cart,#search,#mnav,#ask") || a.hasAttribute("data-open-cart") || (a.target && a.target !== "_self")) return;
      const h = a.getAttribute("href"); let raw = null;
      if (h[0] === "#") raw = h.length > 1 ? decodeURIComponent(h.slice(1)) : null;
      else { try { const u = new URL(a.href), base = new URL(".", document.baseURI); if (u.origin === location.origin && u.pathname.startsWith(base.pathname) && !u.hash) raw = decodeURIComponent(u.pathname.slice(base.pathname.length).replace(/index\.html$/, "").replace(/\/+$/, "")) || "hem"; } catch (x) {} }
      if (raw == null || !RQ.isRoute(raw)) return;
      e.preventDefault(); closeAll();
      const home = (r) => /^(hem)?$/.test(r || "");
      if (raw === RQ.currentRoute() || (home(raw) && home(RQ.currentRoute()))) return; // same page: the layer just closes (sync steps back)
      if (RQ.version.now()) { hold = true; location.replace(RQ.pathFor(raw)); return; }
      hold = true; try { history.replaceState(null, "", RQ.pathFor(raw)); } catch (x) {} RQ.router(); Promise.resolve().then(() => { hold = false; });
    }, true);
    document.addEventListener("DOMContentLoaded", () => {
      if (onTop()) { try { history.replaceState(null, "", location.href); } catch (e) {} } // reloaded with a layer open: the layer is gone
      watched = [...new Set([...$$(LAYERS), ...watched])];
      watched.forEach((el) => layerMo.observe(el, { attributes: true, attributeFilter: ["class"] }));
      if (RQ.p3d && RQ.p3d.open) { const open3d = RQ.p3d.open; RQ.p3d.open = function (...a) { const r = open3d.apply(this, a), d = dlg(); if (d) { sync(); d.addEventListener("close", () => setTimeout(sync, 0)); } return r; }; }
    });
    /* a sheet made later (Mitt rum's room sheet, the moodboard) joins the layers, so Back closes it too (QA) */
    const watch = (el) => { if (!el || watched.includes(el)) return; watched.push(el); layerMo.observe(el, { attributes: true, attributeFilter: ["class"] }); };
    return { sync, anyOpen, watch };
  })();
  // the name that shows on a hotspot under the pointer or the focus can be put away with Escape (1.4.13)
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; const h = document.querySelector(".hs:hover, .hs:focus-visible"); if (!h) return; h.classList.add("hush"); const off = () => h.classList.remove("hush"); h.addEventListener("mouseleave", off, { once: true }); h.addEventListener("blur", off, { once: true }); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAll(); if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("input, textarea, select, [contenteditable], dialog")))) { e.preventDefault(); RQ.openSearch(); } });

  // nav state on scroll
  const nav = $("#nav"); let solid = null;
  const navCheck = () => { const s = !document.body.classList.contains("on-home") || window.scrollY > window.innerHeight * 0.35; if (s !== solid) { solid = s; nav.classList.toggle("solid", s); } };
  window.addEventListener("scroll", navCheck, { passive: true });
  RQ.navCheck = navCheck;

  // cookie banner. On Studio pages a slim strip under the header that makes room for itself, so it never covers a tool;
  // its height is --ck-h, and the room editor is told when it comes and goes (rq-cookie)
  let ckH = -1; const ckSize = () => requestAnimationFrame(() => { const b = $("#cookie"), h = b.classList.contains("show") && (document.body.classList.contains("on-studio") || (matchMedia("(max-width: 700px)").matches && !document.body.classList.contains("on-home"))) ? b.offsetHeight : 0; /* a phone: the strip under the header on every page */ if (h === ckH) return; ckH = h; document.documentElement.style.setProperty("--ck-h", h + "px"); document.dispatchEvent(new CustomEvent("rq-cookie")); });
  addEventListener("resize", () => { if ($("#cookie").classList.contains("show")) ckSize(); });
  new MutationObserver(ckSize).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  RQ.showCookies = (force) => {
    const box = $("#cookie"), T = RQ.trackers || { stats: [], marketing: [], names: "" };
    const c = S.consent();
    if (!T.names) return; /* 31 dec: no service for statistics or advertising is switched on, so there is nothing to ask about */
    if (c && c.for === T.names && !force) return;
    $("#ckStats").closest("label").hidden = !T.stats.length; $("#ckMkt").closest("label").hidden = !T.marketing.length;
    box.classList.add("show"); ckSize();
    $("#ckStats").checked = !!(c && c.stats); $("#ckMkt").checked = !!(c && c.mkt);
  };
  // the choice made, the banner goes and the focus moves on to the page (not left on a hidden button), so the keys work there (Svep's arrows)
  const ckDone = () => { const had = $("#cookie").contains(document.activeElement); $("#cookie").classList.remove("show"); ckSize(); if (had) { const v = $("#view"); if (v) v.focus({ preventScroll: true }); } };
  const ckSet = (stats, mkt) => { const T = RQ.trackers || {}; S.setConsent({ stats: stats && !!(T.stats || []).length, mkt: mkt && !!(T.marketing || []).length, for: T.names || "" }); ckDone(); };
  $("#ckAll").addEventListener("click", () => ckSet(true, true));
  $("#ckNeed").addEventListener("click", () => ckSet(false, false));
  $("#ckSave").addEventListener("click", () => ckSet($("#ckStats").checked, $("#ckMkt").checked));
  if (RQ.trackers && RQ.trackers.names) { const b = $("footer.site [data-action=cookies]"); if (b) b.hidden = false; }
  $("#ckMore").addEventListener("click", (e) => { const o = $("#cookie .opts"); o.hidden = !o.hidden; e.currentTarget.setAttribute("aria-expanded", !o.hidden); });


  // add-to-cart feedback: the button itself confirms, the cart count bumps
  // what was just put in the cart (how many, which colour), so the confirmation can say it
  let lastAdd = null; const add0 = S.addToCart;
  S.addToCart = (v, q = 1) => { lastAdd = { v, q, at: Date.now() }; return add0.call(S, v, q); };
  // a second tap while the button still says "Tillagd" is a slip of the finger, not a second order
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("button.done"); if (b && b._t) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  RQ.confirmAdd = (btn, name) => {
    const la = lastAdd && Date.now() - lastAdd.at < 400 ? lastAdd : null, r = la ? S.variantById(la.v) : null;
    const what = name ? `${la && la.q > 1 ? la.q + " × " : ""}${esc(name)}${r && r.variant && r.variant.title !== "Standard" ? ", " + esc(r.variant.title) : ""}` : "";
    if (btn && btn.classList) {
      const isQ = btn.classList.contains("qadd");
      if (!btn.dataset.label) btn.dataset.label = btn.innerHTML;
      btn.classList.add("done");
      btn.innerHTML = isQ ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>Tillagd</span>' : "Tillagd i varukorgen";
      clearTimeout(btn._t); btn._t = setTimeout(() => { btn._t = null; btn.classList.remove("done"); btn.innerHTML = btn.dataset.label; }, 1800);
    }
    if ($("#cart").classList.contains("open")) return; // in the open cart the new row is the confirmation
    RQ.toast(`${what ? `<span><span>${what}</span> <span>ligger i varukorgen.</span></span>` : "<span>Lagd i varukorgen.</span>"} <a href="#" data-open-cart>Visa</a>`);
  };

  // daylight switch
  const lampBtn = $("#lampBtn"), lightMenu = $("#lightMenu");
  const LIGHT_LABEL = { auto: "Följ dagsljuset", dag: "Dag", kvall: "Kväll" };
  const sunNow = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60, S2 = [[8.7, 15], [7.6, 16.3], [6.3, 17.7], [6.2, 19.9], [4.8, 21], [3.7, 22], [4, 21.9], [5.2, 20.7], [6.6, 19.1], [7.9, 17.4], [7.4, 15.4], [8.6, 14.8]][d.getMonth()]; return h < S2[0] || h >= Math.max(S2[1], 17) ? "kvall" : "dag"; };
  // the site is light by default; only a choice the visitor makes is remembered (key rumiq-ljus)
  const applyLight = (mode, save) => {
    const r = document.documentElement, t = mode === "auto" ? sunNow() : mode;
    r.setAttribute("data-light", t); r.setAttribute("data-light-mode", mode);
    if (save) { try { localStorage.setItem("rumiq-ljus", mode); } catch (e) {} }
    /* the strip behind Safari's bars follows at once (D2): a fresh theme-color tag (Safari does not always read a changed one), and again
       once the page has finished fading to the new colour, so it reads the final colour too */
    const tint = () => { const old = $("meta[name=theme-color]"), m = document.createElement("meta"); m.name = "theme-color"; m.content = t === "kvall" ? "#191A18" : "#EDEDEA"; if (old) old.replaceWith(m); else document.head.appendChild(m); };
    tint(); clearTimeout(applyLight._t); applyLight._t = setTimeout(tint, 900);
    $$("[data-light-set]").forEach((b) => b.setAttribute("aria-checked", b.dataset.lightSet === mode));
    $$("[data-light-label]").forEach((el) => (el.textContent = LIGHT_LABEL[mode]));
  };
  RQ.applyLight = applyLight;
  function closeLight() { if (lightMenu) { lightMenu.classList.remove("open"); lampBtn.setAttribute("aria-expanded", "false"); } }
  if (lampBtn) {
    applyLight(document.documentElement.getAttribute("data-light-mode") || "dag");
    lampBtn.addEventListener("click", (e) => { e.stopPropagation(); const open = !lightMenu.classList.contains("open"); closeMega(); lightMenu.classList.toggle("open", open); lampBtn.setAttribute("aria-expanded", open); if (open) { const into = (n) => { const b = $("[aria-checked=true]", lightMenu); if (!b || !lightMenu.classList.contains("open")) return; b.focus(); if (document.activeElement !== b && n) requestAnimationFrame(() => into(n - 1)); }; setTimeout(() => into(30), 30); } });
    lightMenu.addEventListener("click", (e) => { const b = e.target.closest("[data-light-set]"); if (!b) return; e.stopPropagation(); applyLight(b.dataset.lightSet, true); closeLight(); lampBtn.focus(); });
    document.addEventListener("click", (e) => { if (!e.target.closest(".lampwrap")) closeLight(); });
    // a menu: the arrows walk through the three choices, Escape closes it and the focus goes back to the lamp
    lightMenu.addEventListener("keydown", (e) => {
      const items = $$("[data-light-set]", lightMenu), k = items.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeLight(); lampBtn.focus(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[(k + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus(); }
      else if (e.key === "Home" || e.key === "End") { e.preventDefault(); items[e.key === "Home" ? 0 : items.length - 1].focus(); }
      else if (e.key === "Tab") closeLight();
    });
    $$("[data-light-cycle]").forEach((b) => b.addEventListener("click", () => { const order = ["dag", "kvall", "auto"]; const cur = document.documentElement.getAttribute("data-light-mode") || "dag"; applyLight(order[(order.indexOf(cur) + 1) % 3], true); }));
    setInterval(() => { if (document.documentElement.getAttribute("data-light-mode") === "auto") applyLight("auto"); }, 5 * 60 * 1000);
  }


  /* ---------------------------------------------------------------- lightbox: pinch, double tap, wheel, drag, swipe, keys */
  RQ.lightbox = (() => {
    const el = document.createElement("div");
    el.className = "lb"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Bildvisning"); el.hidden = false;
    el.innerHTML = `<div class="lb-top"><div class="t"><b class="lb-title"></b><span class="lb-count"></span></div><div class="lb-ctrl"><button class="iconbtn" type="button" data-z="-1" aria-label="Zooma ut"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2M8.5 11h5"/></svg></button><button class="iconbtn" type="button" data-z="1" aria-label="Zooma in"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2M11 8.5v5M8.5 11h5"/></svg></button><button class="iconbtn lb-x" type="button" aria-label="Stäng bildvisningen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>
      <div class="lb-stage"><img class="lb-img" alt=""><p class="lb-hint">${matchMedia("(hover:hover) and (pointer:fine)").matches ? "Scrolla eller dubbelklicka för att zooma" : "Dubbeltryck eller nyp för att zooma"}</p></div>
      <button class="lb-nav prev" type="button" aria-label="Föregående bild"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button class="lb-nav next" type="button" aria-label="Nästa bild"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>
      <div class="lb-foot"></div>`;
    document.body.appendChild(el);
    const stage = $(".lb-stage", el), img = $(".lb-img", el), foot = $(".lb-foot", el), count = $(".lb-count", el), title = $(".lb-title", el), hint = $(".lb-hint", el);
    let list = [], i = 0, s = 1, x = 0, y = 0, bw = 0, bh = 0, back = null, swipe = null;
    const pts = new Map(); let pinch = null, lastTap = 0, moved = false;
    const MAX = 4;
    const fit = () => { const W = stage.clientWidth, H = stage.clientHeight; const nw = img.naturalWidth || 1200, nh = img.naturalHeight || 1500; const k = Math.min(W / nw, H / nh, 1.6); bw = nw * k; bh = nh * k; img.style.width = bw + "px"; img.style.height = bh + "px"; };
    const clamp = () => { const W = stage.clientWidth, H = stage.clientHeight; const mx = Math.max(0, (bw * s - W) / 2), my = Math.max(0, (bh * s - H) / 2); x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y)); };
    const paint = (anim) => { img.classList.toggle("anim", !!anim); img.style.transform = `translate(${x - bw * s / 2}px, ${y - bh * s / 2}px) scale(${s})`; const z = s > 1.01; stage.classList.toggle("zoomed", z); el.classList.toggle("zoomed", z); };
    const zoomAt = (ns, cx, cy, anim) => { const r = stage.getBoundingClientRect(); const px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2; ns = Math.min(MAX, Math.max(1, ns)); x = px - (px - x) * (ns / s); y = py - (py - y) * (ns / s); s = ns; if (s === 1) { x = 0; y = 0; } clamp(); paint(anim); };
    const show = (k, dir) => {
      i = (k + list.length) % list.length; const g = list[i]; s = 1; x = 0; y = 0;
      img.classList.toggle("cut", !!g.cut); img.alt = g.alt || "";
      img.style.opacity = 0;
      const done = () => { fit(); paint(false); img.style.transition = "opacity .25s"; img.style.opacity = 1; };
      img.onload = done; img.src = g.src; if (img.complete && img.naturalWidth) done();
      count.textContent = `${i + 1} / ${list.length}`;
      $$("button", foot).forEach((b, n) => b.setAttribute("aria-current", n === i));
    };
    const open = (items, start, name) => {
      list = items; back = document.activeElement; title.textContent = name || "";
      foot.innerHTML = list.length > 1 ? list.map((g, n) => `<button type="button" aria-label="Bild ${n + 1}"><img src="${g.thumb}" alt=""></button>`).join("") : "";
      foot.hidden = list.length < 2; $$(".lb-nav", el).forEach((b) => (b.hidden = list.length < 2));
      el.classList.add("open"); document.documentElement.style.overflow = "hidden";
      hint.style.opacity = 1; setTimeout(() => (hint.style.opacity = 0), 2600);
      show(start || 0); setTimeout(() => $(".lb-x", el).focus(), 50);
    };
    const close = () => { el.classList.remove("open"); document.documentElement.style.overflow = ""; pts.clear(); if (back && back.focus) back.focus({ preventScroll: true }); };
    el.addEventListener("click", (e) => {
      if (e.target.closest(".lb-x")) return close();
      if (e.target.closest(".lb-nav.prev")) return show(i - 1);
      if (e.target.closest(".lb-nav.next")) return show(i + 1);
      const z = e.target.closest("[data-z]"); if (z) { const r = stage.getBoundingClientRect(); zoomAt(+z.dataset.z > 0 ? s * 1.6 : s / 1.6, r.left + r.width / 2, r.top + r.height / 2, true); return; }
      const t = e.target.closest(".lb-foot button"); if (t) show($$("button", foot).indexOf(t));
    });
    stage.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY, false); }, { passive: false });
    stage.addEventListener("pointerdown", (e) => {
      try { stage.setPointerCapture(e.pointerId); } catch (x) {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; swipe = null; }
      else swipe = { x0: e.clientX, y0: e.clientY, x: x, y: y, t: Date.now() };
      if (s > 1) stage.classList.add("drag");
    });
    stage.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt(pinch.s * d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2, false); moved = true; return; }
      if (!swipe) return; const dx = e.clientX - swipe.x0, dy = e.clientY - swipe.y0; if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (s > 1) { x = swipe.x + dx; y = swipe.y + dy; clamp(); paint(false); }
      else { img.style.transform = `translate(${dx - bw / 2}px, ${Math.max(0, dy) - bh / 2}px) scale(${1 - Math.min(.15, Math.max(0, dy) / 1600)})`; el.style.background = `rgba(14,15,14,${0.96 - Math.min(.5, Math.max(0, dy) / 600)})`; }
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); stage.classList.remove("drag");
      if (pinch) { if (pts.size < 2) { pinch = null; const r = [...pts.values()][0]; swipe = r ? { x0: r.x, y0: r.y, x, y, t: Date.now() } : null; } return; }
      if (!swipe) return; const dx = e.clientX - swipe.x0, dy = e.clientY - swipe.y0, dt = Date.now() - swipe.t; swipe = null; el.style.background = "";
      if (s === 1 && moved) { if (dy > 110 && Math.abs(dy) > Math.abs(dx)) return close(); if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) return show(i + (dx < 0 ? 1 : -1)); paint(true); return; }
      if (!moved && dt < 300) { const now = Date.now(); if (now - lastTap < 320) { zoomAt(s > 1.01 ? 1 : 2.5, e.clientX, e.clientY, true); lastTap = 0; } else lastTap = now; }
    };
    stage.addEventListener("pointerup", end); stage.addEventListener("pointercancel", end);
    stage.addEventListener("dblclick", (e) => e.preventDefault());
    document.addEventListener("keydown", (e) => {
      if (!el.classList.contains("open")) return;
      if (e.key === "Escape") { e.stopImmediatePropagation(); close(); }
      else if (e.key === "ArrowRight") show(i + 1);
      else if (e.key === "ArrowLeft") show(i - 1);
      else if (e.key === "+" || e.key === "=") { const r = stage.getBoundingClientRect(); zoomAt(s * 1.5, r.left + r.width / 2, r.top + r.height / 2, true); }
      else if (e.key === "-") { const r = stage.getBoundingClientRect(); zoomAt(s / 1.5, r.left + r.width / 2, r.top + r.height / 2, true); }
      else if (e.key === "0") zoomAt(1, 0, 0, true);
      else if (e.key === "Tab") { const f = $$("button:not([hidden])", el).filter((b) => b.offsetParent); const k = f.indexOf(document.activeElement); if (e.shiftKey && k <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && k === f.length - 1) { e.preventDefault(); f[0].focus(); } }
    }, true);
    window.addEventListener("resize", () => { if (el.classList.contains("open")) { fit(); clamp(); paint(false); } });
    return { open, close };
  })();

  // language: Swedish in the code, English from the phrase dictionary (i18n.js)
  if (window.RQ_LANG === "en") {
    $$("[data-lang-short]").forEach((b) => { b.textContent = "SV"; b.lang = "sv"; b.setAttribute("aria-label", "SV, på svenska"); });
    $$("[data-lang-long]").forEach((b) => { b.textContent = "Svenska"; b.lang = "sv"; });
  }
  $$(".lang").forEach((b) => b.addEventListener("click", () => { S.setLang(window.RQ_LANG === "en" ? "sv" : "en"); location.reload(); }));

  // footer newsletter: RumIQ's sign-up table (or a form service, see config.js)
  // the answer is written under the field (a toast far from the form is easy to miss); nothing is called saved that was not
  $("#newsEmail").setAttribute("autocomplete", "email"); $("#newsEmail").setAttribute("autocapitalize", "off");
  $("#newsForm").addEventListener("submit", async (e) => { e.preventDefault(); const f = e.currentTarget, v = f.email.value.trim(), btn = $("button", f);
    let st = $("#newsStatus", f); if (!st) { st = document.createElement("p"); st.id = "newsStatus"; st.className = "status"; st.setAttribute("role", "status"); f.appendChild(st); }
    const say = (msg, err) => { st.textContent = msg; st.classList.toggle("err", !!err); };
    if (!MAIL_OK.test(v)) { say(v ? "Skriv en giltig e-postadress, till exempel namn@exempel.se." : "Skriv din e-postadress.", true); f.email.setAttribute("aria-invalid", "true"); f.email.setAttribute("aria-describedby", "newsStatus"); f.email.focus(); return; }
    f.email.removeAttribute("aria-invalid"); if (btn.disabled) return; btn.disabled = true; say("");
    const res = await RQ.subscribe({ email: v, lista: "Nyhetsbrev" }); btn.disabled = false;
    say(res === "sent" ? (window.RQ_OFFER() ? `Tack. Du får nyhetsbrevet och ${window.RQ_OFFER()}.` : "Tack. Du får nyhetsbrevet.") : res === "preview" ? "Förhandsversion: adressen sparades inte. Skriv gärna upp dig igen när butiken har öppnat." : "Det gick inte att skicka just nu. Försök igen om en stund.", res === "error"); if (res === "sent") f.reset(); });
  // company details in the footer (RQ_CONFIG.company)
  (() => { const c = (window.RQ_CONFIG || {}).company || {}, el = $("#coInfo"); if (!el) return; const parts = [[c.name], [c.orgnr, "Org.nr"], [c.address], [c.phone]].filter((x) => x[0]).map(([v, k]) => `${k ? `<span>${k}</span> ` : ""}<span translate="no">${esc(v)}</span>`);
    if (parts.length) el.innerHTML = parts.join(" · "); else el.textContent = "Företagsnamn, organisationsnummer, adress och telefon visas här när bolaget är registrerat."; })();

  // product tabs: Om, Mått och skötsel, Frakt och retur (arrow keys move between them)
  const tabTo = (bar, t) => { $$("[role=tab]", bar).forEach((x) => { const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; const pnl = document.getElementById(x.getAttribute("aria-controls")); if (pnl) pnl.hidden = !on; }); };
  document.addEventListener("click", (e) => { const t = e.target.closest("[data-ptabs] [role=tab]"); if (t) tabTo(t.parentNode, t); });
  document.addEventListener("keydown", (e) => { const t = e.target.closest && e.target.closest("[data-ptabs] [role=tab]"); if (!t || !/^(Arrow(Left|Right)|Home|End)$/.test(e.key)) return; const all = $$("[role=tab]", t.parentNode), i = all.indexOf(t), n = e.key === "Home" ? all[0] : e.key === "End" ? all[all.length - 1] : all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length]; tabTo(t.parentNode, n); n.focus(); e.preventDefault(); });

  // pages with nothing to show yet stay out of the menus: Erbjudanden until a product is on sale, Nyheter until some things are newer than the rest (or RQ_CONFIG.showNews)
  const showFlags = () => { const c = window.RQ_CONFIG || {}, h = document.documentElement; h.toggleAttribute("data-no-offers", !RQ.PRODUCTS.some(S.onSale)); h.toggleAttribute("data-no-news", !c.showNews && !S.fresh().length); };
  showFlags(); S.onChange((w) => { if (w === "range") showFlags(); });

  window.addEventListener("hashchange", onNav);
  document.addEventListener("DOMContentLoaded", () => {
    RQ.router(); navCheck(); early.shell(); if (S.startLive) S.startLive();
    /* the first screen of the home page belongs to the offer: on the home page the cookie bar waits until the
       visitor has scrolled past it or gone to another page; everywhere else it shows after a moment */
    if (!document.body.classList.contains("on-home")) { setTimeout(() => RQ.showCookies(false), document.body.classList.contains("on-studio") ? 0 : 1200); return; } // Studio: at once, before you start, not in the middle of it
    let done = false; const go = () => { if (done) return; done = true; window.removeEventListener("scroll", onScroll); left.disconnect(); RQ.showCookies(false); };
    const onScroll = () => { if (window.scrollY > window.innerHeight * 0.6) go(); };
    const left = new MutationObserver(() => { if (!document.body.classList.contains("on-home")) go(); });
    window.addEventListener("scroll", onScroll, { passive: true }); left.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  });
})();
