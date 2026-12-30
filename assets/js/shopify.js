/* The live shop: talks to Shopify from the browser with the public Storefront token (RQ_CONFIG.shopify).
   Three things, and nothing else of the site needs to know about Shopify:
     1. today's price and stock for what is shown (the range itself is fetched by tools/hamta_produkter.py)
     2. the step to Shopify's checkout, with the things, the discounts, the present and the customer's e-mail
     3. what happens when the customer comes back: Shopify removes a cart when it has been paid, so a cart that is gone is an order
   Without a range from Shopify, a shop address and a token nothing here is asked, and the test checkout is used instead.
   The questions below are validated against Storefront API 2026-10. */
(function () {
  const RQ = window.RQ, S = RQ.shop, store = S.store;
  const C = () => window.RQ_CONFIG || {}, cfg = () => C().shopify || {};
  const ready = () => !!(RQ.CATALOG && cfg().domain && cfg().token);
  S.live = () => ready() && C().open === true;
  S.accountUrl = () => (ready() && /^https:\/\//.test(cfg().account || "") ? cfg().account : "");

  const Q = {
    lage: "query Lage($ids: [ID!]!, $land: CountryCode) @inContext(country: $land) { nodes(ids: $ids) { ... on ProductVariant { id availableForSale price { amount } } } }",
    kassa: "mutation Kassa($input: CartInput!, $land: CountryCode, $sprak: LanguageCode) @inContext(country: $land, language: $sprak) { cartCreate(input: $input) { cart { id checkoutUrl discountCodes { code applicable } lines(first: 100) { nodes { quantity cost { totalAmount { amount } } merchandise { ... on ProductVariant { id availableForSale price { amount } } } } } } userErrors { code field message } warnings { code message target } } }",
    vagn: "query Vagn($id: ID!) { cart(id: $id) { id } }",
  };
  const ask = async (query, variables, ms) => {
    const ctl = window.AbortController ? new AbortController() : null, t = setTimeout(() => ctl && ctl.abort(), ms || 9000);
    try {
      const r = await fetch(`https://${cfg().domain}/api/${cfg().version || "2026-10"}/graphql.json`, { method: "POST", cache: "no-store", signal: ctl ? ctl.signal : undefined,
        headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": cfg().token }, body: JSON.stringify({ query, variables }) });
      if (!r.ok) throw new Error("http " + r.status);
      const j = await r.json(); if (j.errors && j.errors.length) throw new Error(j.errors[0].message || "graphql");
      return j.data || {};
    } finally { clearTimeout(t); }
  };

  /* ---------------- 1. price and stock */
  const rowsOf = (hs) => { const out = []; (hs || RQ.PRODUCTS).forEach((p) => (p.vinfo || []).forEach((v) => { if (v.id) out.push({ p, v }); })); return out; };
  /* a new price takes the old "Rea" away: the lowest price of the 30 days before is only known by the importer */
  const setPrice = (p, v, price) => { if (!(price > 0) || price === v.price) return false; v.price = price; delete v.was; delete v.low30; return true; };
  const settle = (p) => { const r = S.priceRange(p), one = (p.vinfo || [])[0] || {}; p.price = r.min; if (r.varies || !one.was) { delete p.was; delete p.low30; } p.soldOut = false; };
  const say = (hit) => { if (!hit.size) return; hit.forEach(settle); S.changed = [...hit].map((p) => p.handle); S.emit("range"); };
  let last = 0, busy = null;
  S.refreshRange = (force) => {
    if (!ready() || (!force && Date.now() - last < 3e5)) return Promise.resolve(false);
    if (busy) return busy;
    const rows = rowsOf(), parts = []; for (let i = 0; i < rows.length; i += 200) parts.push(rows.slice(i, i + 200));
    busy = Promise.all(parts.map((l) => ask(Q.lage, { ids: l.map((x) => x.v.id), land: "SE" }).then((d) => [l, d.nodes || []])))
      .then((all) => { last = Date.now(); const hit = new Set();
        all.forEach(([l, nodes]) => l.forEach(({ p, v }, i) => { const n = nodes[i], out = !(n && n.id && n.availableForSale); /* gone from the shop = cannot be bought */
          if (out !== !!v.soldOut) { v.soldOut = out; hit.add(p); }
          if (n && n.price && setPrice(p, v, +n.price.amount)) hit.add(p); }));
        say(hit); return true; }, () => false)
      .then((r) => { busy = null; return r; });
    return busy;
  };

  /* ---------------- 2. to the checkout */
  /* the discounts of the site are codes in Shopify, sent along when the cart has earned them: one per look
     (LOOK-<name>) and one for a Svep-paket. tools/kolla_kassan.py tries them all. */
  const codeOf = (look) => (String(look.id).startsWith("b:") ? (cfg().codes || {}).svep || "SVEP" : "LOOK-" + String(look.id).toUpperCase());
  const KEY = "rumiq-checkout";
  const nameOf = (l) => l.product.name + (l.variant.title !== "Standard" ? `, ${l.variant.title}` : "");
  /* resolves to { state: "go", url } | { state: "changed", said: [sentences] } | { state: "error" } */
  S.toCheckout = async (gift) => {
    const lines = S.cartLines(), ours = S.cartTotalBeforeShipping(), found = S.allDiscounts(), said = [];
    if (!lines.length) return { state: "changed", said: [] };
    const lost = lines.filter((l) => !l.variant.gid || l.variant.soldOut);
    if (lost.length) { lost.forEach((l) => { said.push(`${nameOf(l)} är slut och togs bort.`); S.setQty(l.id, 0); }); return { state: "changed", said }; }
    const who = S.customer() || {}, note = gift && gift.note ? gift.note : "";
    const input = { lines: lines.map((l) => ({ merchandiseId: l.variant.gid, quantity: l.quantity })), discountCodes: [...new Set(found.map((d) => codeOf(d.look)))],
      buyerIdentity: { countryCode: "SE", ...(who.email ? { email: who.email } : {}) } };
    if (gift) { input.attributes = [{ key: "Present", value: "Ja, inga priser på följesedeln" }]; if (note) { input.attributes.push({ key: "Hälsning", value: note }); input.note = `PRESENT. Hälsning: ${note}`; } else input.note = "PRESENT"; }
    let d; try { d = (await ask(Q.kassa, { input, land: "SE", sprak: window.RQ_LANG === "en" ? "EN" : "SV" }, 15000)).cartCreate || {}; } catch (e) { return { state: "error" }; }
    const cart = d.cart; if (!cart || !cart.checkoutUrl) { await S.refreshRange(true); return { state: "error" }; }
    /* what Shopify put in the cart, against what the customer saw: fewer things, another price or a discount that did not hold is
       told here, before the payment and not after it */
    const by = {}; ((cart.lines || {}).nodes || []).forEach((n) => { const id = (n.merchandise || {}).id; if (id) by[id] = { q: (by[id] ? by[id].q : 0) + n.quantity, m: n.merchandise, sum: (by[id] ? by[id].sum : 0) + +n.cost.totalAmount.amount }; });
    const hit = new Set();
    lines.forEach((l) => { const g = by[l.variant.gid], q = g ? g.q : 0, v = (l.product.vinfo || []).find((x) => x.id === l.variant.gid) || {};
      if (!q) { v.soldOut = true; hit.add(l.product); said.push(`${nameOf(l)} är slut och togs bort.`); S.setQty(l.id, 0); return; }
      if (q < l.quantity) { said.push(`Det finns bara ${q} st kvar av ${nameOf(l)}, så antalet är ändrat.`); S.setQty(l.id, q); }
      if (setPrice(l.product, v, +g.m.price.amount)) { hit.add(l.product); said.push(`${nameOf(l)} kostar nu ${S.kr(+g.m.price.amount)}.`); } });
    const bad = (cart.discountCodes || []).filter((c) => !c.applicable).map((c) => c.code.toUpperCase());
    const dead = found.filter((x) => bad.includes(codeOf(x.look).toUpperCase()));
    if (dead.length) { dead.forEach((x) => { S.deadOffers.add(x.look.id); said.push(x.look.label ? "Rabatten på paketet går inte att använda just nu." : `Rabatten på looken ${x.look.name} går inte att använda just nu.`); }); S.emit("cart"); }
    say(hit);
    if (said.length) return { state: "changed", said };
    const sum = Object.keys(by).reduce((s, k) => s + by[k].sum, 0);
    if (sum > ours + 1) return { state: "changed", said: [`Priset i kassan är ${S.kr(sum)}. Det skiljer sig från summan här, så titta igenom innan du går vidare.`], url: cart.checkoutUrl };
    store.set(KEY, { id: cart.id, at: Date.now(), gift: gift || null, email: who.email || "", subtotal: S.cartSubtotal(), discount: S.cartSubtotal() - Math.min(ours, sum),
      lines: lines.map((l) => ({ v: l.id, handle: l.product.handle, title: l.product.name, variant: l.variant.title, quantity: l.quantity, price: l.variant.price })) });
    return { state: "go", url: cart.checkoutUrl };
  };

  /* the gift card is bought by itself: its own cart, straight to the payment. `to`: { email, name, note, date }, Shopify then mails the
     card to that person (at once or on the day); without it the card comes to the buyer in the order confirmation */
  S.giftCards = () => (S.live() && Array.isArray(RQ.CATALOG.giftCard) ? RQ.CATALOG.giftCard : []);
  S.buyGiftCard = async (card, to) => {
    const who = S.customer() || {}, attributes = to && to.email ? [["__shopify_send_gift_card_to_recipient", "true"], ["Recipient email", to.email], ["Recipient name", to.name], ["Message", to.note], ["Send on", to.date], ["__shopify_offset", to.date ? String(new Date().getTimezoneOffset()) : ""]].filter((x) => x[1]).map(([key, value]) => ({ key, value })) : [];
    let d; try { d = (await ask(Q.kassa, { input: { lines: [{ merchandiseId: card.id, quantity: 1, attributes }], buyerIdentity: { countryCode: "SE", ...(who.email ? { email: who.email } : {}) } }, land: "SE", sprak: window.RQ_LANG === "en" ? "EN" : "SV" }, 15000)).cartCreate || {}; } catch (e) { return { state: "error" }; }
    const cart = d.cart, sum = cart ? ((cart.lines || {}).nodes || []).reduce((s, n) => s + +n.cost.totalAmount.amount, 0) : 0;
    if (!cart || !cart.checkoutUrl || Math.abs(sum - card.price) > 1) return { state: "error" };
    store.set(KEY, { id: cart.id, at: Date.now(), gift: null, email: who.email || "", subtotal: card.price, discount: 0, card: { name: (to && to.name) || "", date: (to && to.date) || "" }, lines: [{ v: "", handle: "", title: "Presentkort", variant: "Standard", quantity: 1, price: card.price }] });
    return { state: "go", url: cart.checkoutUrl };
  };

  /* ---------------- 3. back again */
  const stamp = (t) => { const d = new Date(t), two = (n) => String(n).padStart(2, "0"); return `W${String(d.getFullYear()).slice(2)}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`; };
  let looking = null;
  S.pendingCheckout = () => (ready() ? store.get(KEY, null) : null);
  /* resolves to the order when one has been paid since last time, otherwise null */
  S.checkBack = () => {
    const k = S.pendingCheckout(); if (!k || !k.id || !Array.isArray(k.lines)) return Promise.resolve(null);
    if (Date.now() - k.at > 20 * 864e5) { store.del(KEY); return Promise.resolve(null); } /* unpaid carts are removed after 30 days: too old to tell */
    if (looking) return looking;
    looking = ask(Q.vagn, { id: k.id }).then((d) => {
      if (!d || !("cart" in d) || d.cart) return null;
      const still = store.get(KEY, null); if (!still || still.id !== k.id) return null; /* another tab has already taken care of it */
      store.del(KEY);
      const o = { number: stamp(k.at), createdAt: new Date(k.at).toISOString(), contact: { email: k.email || "" }, address: null, shippingId: "", gift: k.gift || null,
        lines: k.lines.map(({ v, ...l }) => l), subtotal: k.subtotal, discount: k.discount, shipping: null, total: k.subtotal - k.discount, status: "placed", ...(k.card ? { card: k.card } : {}) };
      store.set("rumiq-orders", [o, ...S.orders()]);
      k.lines.forEach((l) => { const now = S._cart.find((x) => x.v === l.v); if (now) S.setQty(l.v, now.q - l.quantity); }); /* what was put in the cart after that stays */
      S.emit("orders"); RQ.track && RQ.track("purchase", { value: o.total, currency: "SEK", items: o.lines.map((l) => ({ item_id: l.handle, quantity: l.quantity })) });
      return o;
    }).catch(() => null).then((o) => { looking = null; return o; });
    return looking;
  };

  const start = () => { if (!ready()) return; S.refreshRange(); S.checkBack().then((o) => { if (o && RQ.orderBack) RQ.orderBack(o); }); };
  S.startLive = () => { if (!ready()) return; (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(start, { timeout: 2500 });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") start(); });
    window.addEventListener("pageshow", (e) => { if (e.persisted) start(); }); };
})();
