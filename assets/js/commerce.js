/* Commerce and customer layer.
   Every page talks to the store through RQ.shop only: the range (data.js, or katalog.js from Shopify), the cart, the discounts,
   the orders and what the customer has saved in this browser. shopify.js adds what needs Shopify itself: today's price and stock
   and the step to the checkout (S.live). Without it the checkout makes test orders: nothing is paid and nothing is sent. */
(function () {
  const RQ = (window.RQ = window.RQ || {});
  /* The one reader for everything kept in this browser. What comes back always has the shape of the default:
     a list stays a list (empty rows dropped), a record stays a record, text stays text. Anything else, a
     half-written value or an old format, gives the default, so a bad value can never stop a page.
     any = true takes whatever is stored (for values that may be text or a record). */
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const listeners = new Set();
  const emit = (what) => listeners.forEach((f) => { try { f(what); } catch (e) { console.error(e); } });
  const store = {
    get(k, d, any) {
      let v; try { v = JSON.parse(store.mem.has(k) ? store.mem.get(k) : localStorage.getItem(k)); } catch (e) { return d; }
      if (v == null) return d;
      if (any) return v;
      if (Array.isArray(d)) return Array.isArray(v) ? v.filter((x) => x != null) : d;
      /* what the default holds (a list, an object) is there in what comes back too, also when a part of it has been lost or spoilt */
      if (isObj(d) && isObj(v)) Object.keys(d).forEach((x) => { const a = d[x], b = v[x]; if (Array.isArray(a) ? !Array.isArray(b) : isObj(a) ? !isObj(b) : typeof a === "number" && typeof b !== "number") v[x] = a; else if (Array.isArray(a)) v[x] = b.filter((y) => y != null); });
      if (d == null || isObj(d)) return isObj(v) ? v : d;
      return typeof v === typeof d ? v : d;
    },
    // false = it did not fit (the browser's storage is full or closed); the page is told through "full".
    // lost = the key that did not fit, until a later try with the same key does (Mitt rum saves a smaller photo)
    // What did not fit is held in this page (mem), so the room, the hearts and the tools go on working until it is closed (29 dec).
    lost: null, mem: new Map(),
    set(k, v) {
      const s = JSON.stringify(v);
      try { localStorage.setItem(k, s); store.mem.delete(k); if (store.lost === k) store.lost = null; return true; }
      catch (e) { if (s !== undefined) store.mem.set(k, s); if (e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22)) { store.lost = k; emit("full"); } return false; }
    },
    del(k) { store.mem.delete(k); try { localStorage.removeItem(k); } catch (e) {} },
  };
  const rows = (k, test) => store.get(k, []).filter(test);
  const words = (k) => rows(k, (x) => typeof x === "string");
  const qn = (q) => Math.max(1, Math.min(99, Math.floor(+q) || 1)); // a quantity is a whole number from 1 to 99
  const NF = new Intl.NumberFormat("sv-SE");

  RQ.ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }, del(k) { try { sessionStorage.removeItem(k); } catch (e) {} } };
  /* A form the customer leaves half filled (to read the terms, the delivery page) is as it was when they come back. Kept in this tab
     only, never passwords, card numbers or a ticked "I accept"; gone when it is sent, at sign-out and when the tab closes (29 dec). */
  const FORM = "rumiq-form-";
  RQ.keepForm = (f, key, skip = []) => {
    const k = FORM + key, own = (el) => el.name && !skip.includes(el.name) && !/^(password|file|hidden|submit|button)$/.test(el.type), all = () => [...f.elements].filter(own);
    /* a choice without a value of its own is its words, which change with the language: it is remembered by its place in the list */
    const byPlace = (el) => el.tagName === "SELECT" && !!el.options[0] && !el.options[0].hasAttribute("value");
    let was = null; try { was = JSON.parse(RQ.ss.get(k) || "null"); } catch (e) {}
    if (isObj(was)) all().forEach((el) => { const v = was[el.name]; if (typeof v !== "string") return;
      if (el.type === "radio" || el.type === "checkbox") { const on = v === el.value; if (el.checked !== on && (on || el.type === "checkbox")) { el.checked = on; el.dispatchEvent(new Event("change", { bubbles: true })); } }
      else if (byPlace(el)) { const i = +v; if (v && el.options[i] && el.selectedIndex !== i) { el.selectedIndex = i; el.dispatchEvent(new Event("input", { bubbles: true })); } }
      else if (v && el.value !== v) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } });
    const save = () => { const o = {}; all().forEach((el) => { if (el.type === "radio" || el.type === "checkbox") { if (el.checked) o[el.name] = el.value; else if (el.type === "checkbox") o[el.name] = ""; } else o[el.name] = byPlace(el) ? String(el.selectedIndex) : el.value; }); RQ.ss.set(k, JSON.stringify(o)); };
    ["input", "change"].forEach((t) => f.addEventListener(t, save));
    return () => { ["input", "change"].forEach((t) => f.removeEventListener(t, save)); RQ.ss.del(k); };
  };
  RQ.dropForms = () => { try { Object.keys(sessionStorage).filter((x) => x.startsWith(FORM)).forEach((x) => sessionStorage.removeItem(x)); } catch (e) {} };
  const S = (RQ.shop = {
    PROVIDER: "demo",
    store, emit,
    live: () => false, accountUrl: () => "", /* shopify.js */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    kr: (n) => NF.format(Math.round(n)) + " kr",

    /* ---------------- catalogue */
    /* Real products (Shopify): p.variants stays the list of names; p.vinfo, when there is one, holds each variant's own
       price, earlier price (was, low30), article number and soldOut, in the same order; p.option names what the
       variants are (Färg, Storlek); p.soldOut = the whole product is out. Every field is optional. */
    variantsOf(p) {
      const names = p.variants && p.variants.length ? p.variants : ["Standard"], info = p.vinfo || [];
      return names.map((title, i) => { const x = info[i] || {};
        return { id: `${p.handle}::${i}`, title, price: +x.price > 0 ? +x.price : p.price, was: +x.was || (+x.price > 0 ? 0 : +p.was || 0), low30: +x.low30 || (+x.price > 0 ? 0 : +p.low30 || 0), sku: x.sku || "", soldOut: !!(p.soldOut || x.soldOut), gid: x.id || "", pic: x.pic || "" }; });
    },
    /* this very size or colour is out ("handle::1", or the handle and the number apart) */
    isGone: (h, v) => { const r = S.variantById(String(h).includes("::") ? h : `${h}::${v || 0}`); return !r || !r.variant || !!r.variant.soldOut; },
    /* which one a tool starts with when nobody has chosen: the first that can be bought */
    firstOf: (h) => +S.vid(h).split("::")[1] || 0,
    isSoldOut: (p) => !!p && S.variantsOf(p).every((v) => v.soldOut),
    /* the first size or colour that has a lowered price and can be bought (-1: nothing is on sale) */
    saleAt: (p) => S.variantsOf(p).findIndex((v) => v.was > v.price && !v.soldOut), onSale: (p) => S.saleAt(p) > -1,
    /* what came within two months, once the shop itself is older than that. Before that everything is new, and nothing is singled out */
    fresh: () => { const age = (p) => Date.now() - Date.parse(p.born || ""), ps = RQ.PRODUCTS.filter((p) => age(p) >= 0), l = ps.filter((p) => age(p) < 60 * 864e5); return l.length >= 3 && l.length < ps.length ? l : []; },
    /* the variant a button without a choice adds: the first one that is not sold out */
    vid: (h) => { const p = RQ.byHandle(h), i = p ? S.variantsOf(p).findIndex((v) => !v.soldOut) : 0; return `${h}::${Math.max(0, i)}`; },
    /* several things at once ("handle" or "handle::1"): one of each that can be bought now, and what those cost together */
    buyable: (items) => { const seen = new Set(); return items.map((x) => (String(x).includes("::") ? String(x) : S.vid(x))).filter((id) => { const h = id.split("::")[0]; if (seen.has(h) || !RQ.byHandle(h) || S.isGone(id)) return false; seen.add(h); return true; }); },
    sumOf: (items) => S.buyable(items).reduce((s, id) => s + S.variantById(id).variant.price, 0),
    /* the lowest price among the variants one can buy, and whether they differ ("från 1 490 kr") */
    /* a thing whose sizes cost different amounts says so wherever its price is shown */
    priceText(p) { const r = p.vinfo ? S.priceRange(p) : null; return r ? `${r.varies ? "Från " : ""}${S.kr(r.min)}` : S.kr(p.price); },
    priceRange(p) { const vs = S.variantsOf(p), ok = vs.filter((v) => !v.soldOut), ps = (ok.length ? ok : vs).map((v) => v.price); return { min: Math.min(...ps), max: Math.max(...ps), varies: new Set(vs.map((v) => v.price)).size > 1 }; },
    /* what the variants of a thing are: colours, sizes or something else (p.option from Shopify; without a name they are colours), and the
       words a question about them uses. Whole sentences, so that each one can be translated */
    kind: (p) => { const o = String((p && p.option) || "Färg").trim().toLowerCase(); return /^(färg|kulör|colou?r)$/.test(o) ? "farg" : /^(storlek|mått|size)$/.test(o) ? "storlek" : "val"; },
    ASK: {
      farg: { label: "Färg", q: "Vilken färg vill du ha?", lead: "Välj den färg du vill köpa.", first: "Välj en färg först.", one: "Den finns i flera färger. Välj den du vill ha.", many: "De finns i flera färger. Välj den du vill ha på var och en.", info: "Den finns i flera färger, och du väljer färg på produktsidan.", other: "Prova en annan färg", pick: "Välj en färg." },
      storlek: { label: "Storlek", q: "Vilken storlek vill du ha?", lead: "Välj den storlek du vill köpa.", first: "Välj en storlek först.", one: "Den finns i flera storlekar. Välj den du vill ha.", many: "De finns i flera storlekar. Välj den du vill ha på var och en.", info: "Den finns i flera storlekar, och du väljer storlek på produktsidan.", other: "Prova en annan storlek", pick: "Välj en storlek." },
      val: { label: "Variant", q: "Vilken vill du ha?", lead: "Välj den du vill köpa.", first: "Välj en variant först.", one: "Den finns i flera varianter. Välj den du vill ha.", many: "De finns i flera varianter. Välj den du vill ha på var och en.", info: "Den finns i flera varianter, och du väljer på produktsidan.", other: "Prova en annan variant", pick: "Välj en variant." },
    },
    ask(ps) { const k = [...new Set([].concat(ps).map((p) => S.kind(p)))]; return S.ASK[k.length === 1 ? k[0] : "val"]; },
    several: (p) => !!p && (p.variants || []).length > 1,
    /* the colour of a variant's dot; "" when the variants are not colours */
    dot: (p, i) => { const k = S.kind(p), t = (p && p.tone) || []; return p && p.variants && k !== "storlek" && (k === "farg" || t.length >= p.variants.length) ? t[i] || t[0] || "" : ""; },
    /* a variant in the address: ?val=200-x-300 (the feed writes the same names, tools/build.py) */
    slug: (s) => S.fold(s).replace(/×/g, "x").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
    variantFrom(p, name) { const i = S.several(p) && name ? p.variants.findIndex((v) => S.slug(v) === name) : -1; return i < 0 ? null : i; },
    /* every size a thing comes in, with its own measurements: [{ v, z, out }]. v is null when there is no size to choose */
    sizesOf(p) { const own = S.several(p) && S.kind(p) === "storlek" && (p.vinfo || []).some((x) => x.size); return (own ? S.variantsOf(p).map((x, i) => ({ v: i, z: (p.vinfo[i] || {}).size, out: x.soldOut })) : [{ v: null, z: p.size, out: S.isSoldOut(p) }]).filter((x) => x.z && x.z.w > 0); },
    /* a size with measurements of its own */
    sizeOf: (p, i) => (((p && p.vinfo) || [])[+i || 0] || {}).size || (p && p.size) || null,
    /* measurements in words: width × height, and for what lies flat (a rug, a cloth) the short side first, as in the names ("160 × 230") */
    mt: (z) => (z.h ? `${z.w} × ${z.d ? z.d + " × " : ""}${z.h} cm` : z.d ? `${Math.min(z.w, z.d)} × ${Math.max(z.w, z.d)} cm` : `${z.w} cm`),
    /* the same, and what the numbers are: { t: "38 × 40 cm", of: "bredd × höjd" }. A round thing has a diameter */
    round: (p, z) => !!(z && z.w && (z.h || z.d) === z.w && !(z.h && z.d) && /rund|tallrik|assiett|tablett|klocka/i.test((p && p.name) || "")),
    measure(p, z) { return S.round(p, z) ? { t: `${z.w} cm`, of: "diameter" } : { t: S.mt(z), of: z.h && z.d ? "bredd × djup × höjd" : z.h ? "bredd × höjd" : z.d ? "bredd × längd" : "bredd" }; },
    variantById(id) {
      const [h, i] = String(id).split("::");
      const p = RQ.byHandle(h);
      if (!p) return null;
      return { product: p, variant: S.variantsOf(p)[Number(i) || 0] };
    },
    norm: (s) => String(s || "").toLocaleLowerCase("sv").normalize("NFC"),
    searchText(p) {
      const cat = RQ.catById(p.cat);
      const rooms = p.rooms.map((r) => (RQ.roomById(r) || {}).name).join(" ");
      const tr = window.RQ_t || (() => ""); // English words too, when the site is in English
      return S.norm(`${p.name} ${p.en || ""} ${cat ? cat.name : ""} ${p.short} ${p.story} ${p.material} ${rooms} ${(p.variants || []).map(String).join(" ")} ${p.styles.join(" ")} ${tr(p.short) || ""} ${cat ? tr(cat.name) || "" : ""} ${tr(p.material) || ""}`);
    },
    /* ---------------- search (v15)
       Swedish as people type it: with or without å ä ö, plural or definite ("lampor", "kuddarna"), the last part of a
       compound ("matta" finds "jutematta"), everyday words for the same thing ("poster", "filt") and one typing
       slip ("lmpa"). A hit in the name weighs most, then category and room, then material, then the texts. */
    fold: (s) => S.norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
    /* a list that is looked up with the customer's own words starts with __proto__: null, else "constructor" is found in it and the search stops */
    _syn: { __proto__: null, kudde: ["kuddfodral"], prydnadskudde: ["kuddfodral"], soffkudde: ["kuddfodral"], poster: ["affisch"], tavla: ["affisch"], bild: ["affisch"], konst: ["affisch"], print: ["affisch"], vaggdekor: ["affisch"],
      filt: ["plad"], sangklader: ["paslakanset"], lakan: ["paslakanset"], paslakan: ["paslakanset"], orngott: ["paslakanset"], tacke: ["paslakanset"], baddset: ["paslakanset"],
      stearinljus: ["ljusstake"], kandelaber: ["ljusstake"], blomkruka: ["kruka"], badlakan: ["handduk"], frotte: ["handduk"], box: ["forvaringslada"], lada: ["forvaringslada"],
      belysning: ["lampa"], nattlampa: ["lampa"], sanglampa: ["lampa"], fonsterlampa: ["lampa"], lykta: ["lampa", "doftljus"], tval: ["tvalpump"], skrivbord: ["skrivbordsorganisator"],
      gava: ["present"], julklapp: ["present"], gift: ["present"], rug: ["matta"], lamp: ["lampa"], candle: ["doftljus", "ljusstake"], cushion: ["kuddfodral"], pillow: ["kuddfodral"], blanket: ["plad"], throw: ["plad"], curtain: ["gardin"], towel: ["handduk"], basket: ["korg"], vase: ["vas"], pot: ["kruka"],
      tavelram: ["affisch"], ram: ["affisch"], ljuslykta: ["ljusstake", "doftljus"], varmeljus: ["ljusstake", "doftljus"], kopphandduk: ["handduk"], disktrasa: ["handduk"], overkast: ["plad"], sangoverkast: ["plad"], doft: ["doftljus"], burkar: ["burk"], servis: ["tallrik", "skal"], porslin: ["tallrik", "skal"], assiett: ["tallrik"], bordsduk: ["duk"], lopare: ["duk"], servetter: ["servett"], fat: ["tallrik", "serveringsfat"],
      /* colours as people say them, and the names ours go by */
      linne: ["lin"], lin: ["linne"], ylle: ["ull"], beige: ["havre", "sand", "natur"], brun: ["ek", "natur"], gron: ["salvia", "oliv"], gra: ["grafit", "askgra"], svart: ["grafit"], orange: ["terrakotta"], rost: ["terrakotta"], guld: ["massing"], silver: ["stal", "rostfritt"], tra: ["ek"] },
    /* words that carry nothing to search for ("lampa till fönstret"): left out when something else is written */
    _small: new Set("till i pa av en ett den det de med utan for och eller om min mitt mina var vart ett nagot nagon nagra som att vill ha har jag vi ni ny nya snygg snygga fin fina the a an for to of in on with and".split(" ")),
    _sing(w) { // the dictionary forms a plural or definite word can come from
      const o = [w], add = (x) => { if (x.length >= 3 && !o.includes(x)) o.push(x); };
      if (w.length > 4) {
        if (/(arna|erna|orna)$/.test(w)) { const b = w.slice(0, -4); add(b); add(b + "a"); add(b + "e"); }
        if (/or$/.test(w)) add(w.slice(0, -2) + "a");
        if (/ar$/.test(w)) { add(w.slice(0, -2)); add(w.slice(0, -2) + "e"); }
        if (/er$/.test(w)) add(w.slice(0, -2));
        { const m = w.match(/^(.*[^aeiouyåäö])l(?:ar|er|arna|erna|n)$/); if (m) add(m[1] + "el"); } /* speglar, möbler, nycklarna: the e comes back */
        if (/eln$/.test(w)) add(w.slice(0, -1));
        if (/(en|et)$/.test(w)) add(w.slice(0, -2));
        if (/[aeiouy]n$/.test(w)) add(w.slice(0, -1));
        if (/[^s]s$/.test(w)) add(w.slice(0, -1));
      }
      return o;
    },
    _words: (s) => S.fold(s).replace(/(\d)\s*[x×*]\s*(?=\d)/g, "$1 ").split(/[^a-z0-9]+/).filter(Boolean), /* 200x300 and 200 × 300 are the same two words */
    _index() {
      if (S._ix) return S._ix;
      const tr = window.RQ_t || (() => ""), tok = (s) => { const o = new Set(); S._words(s).forEach((w) => S._sing(w).forEach((x) => o.add(x))); return [...o]; };
      // words a slip of the finger is corrected to: the things we sell, by their everyday names
      const vocab = new Set(["lampa", "bordslampa", "matta", "handduk", "gardin", "korg", "burk", "kruka", "doftljus", "ljusstake", "kuddfodral", "kudde", "plad", "affisch", "tavla", "poster", "paslakan", "lakan", "skarbrada", "forvaring", "belysning", "keramik", "massing", "linne", "tallrik", "tallrikar", "skalar", "servett", "servetter", "bestick", "jutematta", "gardiner", "lampor", "mattor", "kuddar", "handdukar", "krukor", "ljusstakar", "doftljus", "present"]);
      const rows = RQ.PRODUCTS.map((p) => {
        const cat = RQ.catById(p.cat), rooms = p.rooms.map((r) => (RQ.roomById(r) || {}).name || "").join(" ");
        const f = [[10, tok(p.name)], [6, tok(`${p.en || ""}`)], [5, tok(`${cat ? cat.name + " " + (cat.en || "") + " " + (tr(cat.name) || "") : ""} ${rooms}`)],
          [4, tok(`${p.material} ${(p.variants || []).map(String).join(" ")} ${p.size ? [p.size.w, p.size.h, p.size.d].filter(Boolean).join(" ") : ""} ${p.styles.map((s) => (RQ.STYLES && RQ.STYLES[s] ? RQ.STYLES[s].name : s)).join(" ")} ${tr(p.material) || ""}`)],
          [3, tok(`${p.short} ${tr(p.short) || ""}`)], [1.2, tok(`${p.story} ${(p.use || []).join(" ")}`)]];
        f[0][1].concat(f[2][1]).forEach((w) => { if (w.length >= 4) vocab.add(w); });
        return { p, f };
      });
      return (S._ix = { rows, vocab: [...vocab] });
    },
    // how well one typed word fits one product: 0 = not at all
    _fit(row, forms) {
      let best = 0;
      for (const [weight, toks] of row.f) { if (weight <= best) break;
        for (const [form, q, stemOnly] of forms) for (const t of toks) {
          const m = stemOnly ? (t.length > form.length && t.startsWith(form) ? 0.7 : 0) : t === form ? 1 : t.startsWith(form) ? 0.85 : form.length >= 4 && t.endsWith(form) ? 0.8 : 0;
          if (m && weight * m * q > best) best = weight * m * q;
        } }
      return best;
    },
    _forms(w) { // [form, quality, onlyAsFirstPartOfALongerWord]
      const out = [], seen = new Set(), add = (f, q, stem) => { if (f && !seen.has(f + (stem ? "*" : ""))) { seen.add(f + (stem ? "*" : "")); out.push([f, q, !!stem]); } };
      const base = S._sing(w); base.forEach((f, i) => add(f, i ? 0.95 : 1));
      base.forEach((f) => (S._syn[f] || []).forEach((x) => add(x, 0.9)));
      base.forEach((f) => { if (f.length >= 5 && /[ae]$/.test(f)) add(f.slice(0, -1), 1, true); }); // "kudde" is "kudd" in "kuddfodral"
      return out;
    },
    _near(w, vocab) { // the closest known word, one slip away (two for long words)
      const max = w.length >= 8 ? 2 : 1; let best = null, bd = max + 1;
      for (const v of vocab) { if (Math.abs(v.length - w.length) > max) continue;
        const a = w, b = v, m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j), pp = null;
        for (let i = 1; i <= m; i++) { const cur = [i];
          for (let j = 1; j <= n; j++) { let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, pp[j - 2] + 1); cur.push(d); }
          pp = prev; prev = cur; }
        const d = prev[n]; if (d < bd || (d === bd && best && v.length < best.length)) { bd = d; best = v; } }
      return bd <= max ? best : null;
    },
    /* -> { list, fixed, short }: products best first; fixed = the query we searched for instead when the typed one
       had a slip in it ("lampa" for "lmpa"); short = fewer than two letters, nothing searched */
    search(query) {
      const all = S._words(query), big = all.filter((w) => !S._small.has(w)), words = big.length ? big : all;
      if (words.join("").length < 2) return { list: [], fixed: "", short: true };
      const ix = S._index(); let top0 = 0;
      const run = (ws) => { const forms = ws.map((w) => S._forms(w));
        const every = ix.rows.map((row, k) => [row.p, forms.map((f) => S._fit(row, f)), k]), hits = every.filter((h) => h[1].every(Boolean));
        // every word must fit about as well as it does in the best product (of all of them: "ek lampa" is not a poster that mentions a lamp): a word that is in a name does not also
        // bring in every product whose long text happens to mention it
        const floor = forms.map((_, i) => { const top = Math.max(0, ...every.map((h) => h[1][i])); return top >= 8 ? top * 0.3 : top >= 3 ? top * 0.45 : top * 0.3; });
        const sum = (a) => a.reduce((s, x) => s + x, 0);
        const l = hits.filter((h) => h[1].every((s, i) => s >= floor[i])).sort((a, b) => sum(b[1]) - sum(a[1]) || a[2] - b[2]); top0 = l.length ? sum(l[0][1]) / ws.length : 0; return l.map((h) => h[0]); };
      let list = run(words);
      /* weak: the word is only mentioned in a long text ("på hyllan"), it is not what the thing is */
      const over = (ws, n) => ws.filter((w) => ix.rows.some((row) => S._fit(row, S._forms(w)) >= n));
      const partOf = (ws, n) => { const keep = over(ws, n), l = keep.length && keep.length < ws.length ? run(keep) : []; return l.length ? { list: l, fixed: "", short: false, part: keep.map((w) => query.trim().split(/\s+/).find((x) => S.fold(x) === w) || w).join(" ") } : null; };
      if (list.length) { const weak = top0 < 3.4; return (weak && partOf(words, 7)) || { list, fixed: "", short: false, weak }; } /* "rund matta": the rug, not the placemat whose text says both words */
      // nothing: was one of the words mistyped?
      let changed = false;
      const fixed = words.map((w) => { if (w.length < 4 || ix.rows.some((row) => S._fit(row, S._forms(w)))) return w; const n = S._near(w, ix.vocab); if (n) { changed = true; return n; } return w; });
      if (changed) { list = run(fixed); if (list.length) { // show the word as it is written in the shop (with å ä ö)
        const nice = fixed.map((w, i) => { if (w === words[i]) return query.trim().split(/\s+/)[i] || w; for (const row of ix.rows) for (const x of `${row.p.name} ${(RQ.catById(row.p.cat) || {}).name || ""}`.split(/[^\p{L}\d]+/u)) if (S._sing(S.fold(x)).includes(w)) return S._sing(S.fold(x))[0] === w ? x.toLocaleLowerCase("sv") : w; return w; }).join(" ");
        return { list, fixed: nice, short: false }; } }
      /* "lampa till fönstret": the words that are things we have, when the others are nowhere */
      const pt = partOf(fixed, 7) || partOf(fixed, 4); if (pt) return pt;
      return { list: [], fixed: "", short: false };
    },
    list({ cat = null, room = null, col = null, sort = "rel", query = "", max = Infinity, maxPrice = null, handles = null } = {}) {
      let list = RQ.PRODUCTS.filter((p) => (!cat || p.cat === cat) && (!room || p.rooms.includes(room)) && (!col || p.collections.includes(col)) && (!maxPrice || p.price <= maxPrice) && (!handles || handles.includes(p.handle)));
      // free text goes through S.search: word forms, compounds, synonyms, one slip of the finger, best hits first
      if (query.trim()) { const hit = S.search(query).list, keep = new Set(list); list = hit.filter((p) => keep.has(p)); }
      if (list.some((p) => p.soldOut || p.vinfo)) { const out = list.filter((p) => S.isSoldOut(p)); if (out.length) list = list.filter((p) => !out.includes(p)).concat(out); } /* sold out last; a price sort below still sorts all */
      if (sort === "asc") list = [...list].sort((a, b) => a.price - b.price);
      if (sort === "desc") list = [...list].sort((a, b) => b.price - a.price);
      if (sort === "new") list = [...list].sort((a, b) => b.added - a.added);
      if (sort === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name, "sv"));
      if (sort === "pop") list = [...list].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
      return list.slice(0, max);
    },

    /* ---------------- cart */
    _cart: rows("rumiq-cart", (x) => isObj(x) && typeof x.v === "string" && +x.q > 0).map((x) => ({ v: x.v, q: qn(x.q) })),
    // rows whose product or colour is no longer in the range are skipped, here and in the count
    cartLines() {
      return S._cart.map((x) => { const r = S.variantById(x.v); return r && r.variant ? { id: x.v, quantity: x.q, product: r.product, variant: r.variant, lineTotal: r.variant.price * x.q } : null; }).filter(Boolean);
    },
    cartCount: () => S.cartLines().reduce((s, l) => s + l.quantity, 0),
    cartSubtotal: () => S.cartLines().reduce((s, l) => s + l.lineTotal, 0),
    /* A complete look in the cart is 10 % cheaper (RQ_CONFIG.lookDiscount). One unit of each product
       counts towards one look at most; the largest discounts are taken first. extra: handles to count as one more each (what a button would add) */
    /* a thing's price in the cart: the size that lies there, else the one about to be added (add: "handle::1"), else the first that can be bought */
    unit(h, add = []) { const l = S._cart.map((x) => (String(x.v).split("::")[0] === h ? S.variantById(x.v) : null)).find((r) => r && r.variant); if (l) return l.variant.price;
      const r = RQ.byHandle(h) && S.variantById(add.find((x) => String(x).startsWith(h + "::")) || S.vid(h)); return r && r.variant ? r.variant.price : 0; },
    deadOffers: new Set(), /* offers Shopify has said no to (shopify.js): not promised again on this visit */
    lookDiscounts(extra = []) {
      const rate = +((window.RQ_CONFIG || {}).lookDiscount || 0); if (!rate || !RQ.LOOKS) return [];
      const left = {}; S.cartLines().forEach((l) => { left[l.product.handle] = (left[l.product.handle] || 0) + l.quantity; }); extra.forEach((x) => { const h = String(x).split("::")[0]; left[h] = (left[h] || 0) + 1; });
      const price = (h) => S.unit(h, extra);
      const cands = RQ.LOOKS.filter((L) => !S.deadOffers.has(L.id)).map((L) => ({ look: L, amount: Math.round(L.items.reduce((s, h) => s + price(h), 0) * rate) })).sort((a, b) => b.amount - a.amount);
      const out = [];
      for (const c of cands) { while (c.look.items.every((h) => left[h] > 0)) { c.look.items.forEach((h) => left[h]--); out.push(c); } }
      return out;
    },
    /* Svep-paket and Gruppris (RQ_CONFIG.svepBundle): a set bought from a Svep result. Each set is kept with its things;
       it counts while every one of them is in the cart, after the looks have taken theirs. Entries look like a look's
       (look.items, amount) so the cart and the checkout show them the same way; look.label is the row's words. */
    _bundles: rows("rumiq-bundles", (x) => isObj(x) && Array.isArray(x.items) && typeof x.id === "string").slice(0, 12),
    bundleRule: () => { const b = (window.RQ_CONFIG || {}).svepBundle; return b && +b.rate > 0 ? { min: Math.max(2, +b.min || 3), rate: +b.rate } : null; },
    addBundle(items, label) {
      const rule = S.bundleRule(), hs = S.buyable(items).map((id) => id.split("::")[0]); if (!rule || hs.length < rule.min) return null; /* a sold-out thing can never lie in the cart, so it is no part of the set */
      const id = hs.slice().sort().join(","); S._bundles = [{ id, items: hs, label: label || "Svep-paket" }, ...S._bundles.filter((b) => b.id !== id)].slice(0, 12);
      store.set("rumiq-bundles", S._bundles); emit("cart"); return id; },
    bundleSave: (items) => { const rule = S.bundleRule(); return rule && S.buyable(items).length >= rule.min ? Math.round(S.sumOf(items) * rule.rate) : 0; },
    /* looks and Svep sets share the cart's things: the largest discount is taken first, whichever kind it is (7 dec: a set that
       happened to hold a whole look lost its own, larger, discount to the look) */
    allDiscounts(extra = []) {
      const rule = S.bundleRule(); if (!rule || !S._bundles.length) return S.lookDiscounts(extra);
      const rate = +((window.RQ_CONFIG || {}).lookDiscount || 0), price = (h) => S.unit(h, extra), sum = (hs) => hs.reduce((t, h) => t + price(h), 0);
      const left = {}; S.cartLines().forEach((l) => { left[l.product.handle] = (left[l.product.handle] || 0) + l.quantity; }); extra.forEach((x) => { const h = String(x).split("::")[0]; left[h] = (left[h] || 0) + 1; });
      const cands = (rate && RQ.LOOKS ? RQ.LOOKS.filter((L) => !S.deadOffers.has(L.id)).map((L) => ({ look: L, amount: Math.round(sum(L.items) * rate), many: true })) : [])
        .concat(S._bundles.filter((b) => !S.deadOffers.has("b:" + b.id) && b.items.length >= rule.min && b.items.every((h) => RQ.byHandle(h))).map((b) => ({ look: { id: "b:" + b.id, name: b.label, label: b.label, items: b.items }, amount: Math.round(sum(b.items) * rule.rate) })))
        .sort((a, b) => b.amount - a.amount);
      const out = [];
      for (const c of cands) { while (c.look.items.every((h) => left[h] > 0)) { c.look.items.forEach((h) => left[h]--); out.push({ look: c.look, amount: c.amount }); if (!c.many) break; } }
      return out; },
    cartDiscount: (extra) => S.allDiscounts(extra).reduce((s, d) => s + d.amount, 0),
    cartTotalBeforeShipping: () => S.cartSubtotal() - S.cartDiscount(),
    addToCart(variantId, qty = 1) {
      const hit = S.variantById(variantId); if (!hit || !hit.variant || hit.variant.soldOut) return false; /* sold out: nothing is added */
      qty = qn(qty);
      { const v = S.variantById(variantId); RQ.track && RQ.track("add_to_cart", { item_id: v && v.product ? v.product.handle : variantId, quantity: qty }); }
      const it = S._cart.find((x) => x.v === variantId);
      if (it) it.q = Math.min(99, it.q + qty); else S._cart.push({ v: variantId, q: qty });
      const kept = store.set("rumiq-cart", S._cart); emit("cart"); return kept;
    },
    setVariant(from, to) {
      const row = S._cart.find((x) => x.v === from), hit = S.variantById(to); if (!row || from === to || !hit || !hit.variant || hit.variant.soldOut) return false;
      const twin = S._cart.find((x) => x.v === to); if (twin) { twin.q = Math.min(99, twin.q + row.q); S._cart = S._cart.filter((x) => x !== row); } else row.v = to;
      store.set("rumiq-cart", S._cart); emit("cart"); return true; },
    setQty(variantId, qty) {
      qty = Math.floor(+qty) || 0;
      S._cart = qty <= 0 ? S._cart.filter((x) => x.v !== variantId) : S._cart.map((x) => (x.v === variantId ? { ...x, q: Math.min(99, qty) } : x));
      if (qty <= 0 && S._bundles.length) { const left = new Set(S._cart.map((x) => String(x.v).split("::")[0])), keep = S._bundles.filter((b) => b.items.every((x) => left.has(x))); if (keep.length !== S._bundles.length) { S._bundles = keep; store.set("rumiq-bundles", keep); } } /* a Svep-paket ends when a thing of it leaves the cart (review) */
      store.set("rumiq-cart", S._cart); emit("cart");
    },
    clearCart() { S._cart = []; S._bundles = []; store.set("rumiq-cart", S._cart); store.set("rumiq-bundles", []); emit("cart"); },

    /* Shipping options are examples until suppliers are confirmed. */
    SHIPPING: ((sh, d) => [ // delivery time read from config.js, a goal until the supplier has confirmed it
      { id: "ombud", title: "Hämta hos ombud", eta: d, price: sh.pickup || 49, free: true },
      { id: "skap", title: "Paketskåp", eta: d, price: sh.pickup || 49, free: true, note: "Hämta när det passar dig" },
      { id: "hem", title: "Hemleverans", eta: d, price: sh.home || 89 },
    ])((window.RQ_CONFIG || {}).shipping || {}, ((d) => (d.minDays ? `${d.minDays}–${d.maxDays} arbetsdagar` : ""))((window.RQ_CONFIG || {}).delivery || {})),
    // free to pickup point and parcel locker from RQ_CONFIG.freeShippingFrom (order value after look discounts)
    freeShipping() { const from = (window.RQ_CONFIG || {}).freeShippingFrom; return !!from && S.cartTotalBeforeShipping() >= from; },
    shippingCost(id) { const o = S.SHIPPING.find((s) => s.id === id) || S.SHIPPING[0]; return o.free && S.freeShipping() ? 0 : o.price; },
    vatIncluded: (total) => total - total / 1.25,
    /* The one sentence about returns, with its numbers from RQ_CONFIG.delivery: use it wherever the return window is told. */
    returnsLine() { const d = (window.RQ_CONFIG && window.RQ_CONFIG.delivery) || {}; return `${d.openPurchaseDays || 30} dagars öppet köp från att du tog emot varan. Lagen ger alltid ${d.withdrawalDays || 14} dagars ångerrätt.`; },

    /* ---------------- orders (test orders, kept in this browser) */
    orders: () => rows("rumiq-orders", (o) => isObj(o) && typeof o.number === "string" && isObj(o.contact) && Array.isArray(o.lines)),
    lineKey: (l) => `${l.handle}::${l.variant || "Standard"}`,
    /* what of an order can still be withdrawn: withdrawnLines names the lines that are (null = all of them; older orders kept handles only) */
    orderLeft: (o) => (!o.withdrawnAt ? o.lines : !Array.isArray(o.withdrawnLines) ? [] : o.lines.filter((l) => !o.withdrawnLines.includes(S.lineKey(l)) && !o.withdrawnLines.includes(l.handle))),
    placeTestOrder({ contact, address, shippingId, gift }) {
      const lines = S.cartLines();
      if (!lines.length) return null;
      const subtotal = S.cartSubtotal(), discount = S.cartDiscount();
      const ship = S.shippingCost(shippingId);
      const order = {
        number: "TEST-" + String(1001 + S.orders().length),
        createdAt: new Date().toISOString(), contact, address, shippingId, gift: gift || null,
        lines: lines.map((l) => ({ handle: l.product.handle, title: l.product.name, variant: l.variant.title, quantity: l.quantity, price: l.variant.price })),
        subtotal, discount, shipping: ship, total: subtotal - discount + ship, status: "test", withdrawn: false,
      };
      store.set("rumiq-orders", [order, ...S.orders()]);
      S.clearCart(); emit("orders");
      return order;
    },
    findOrder(number, email) {
      const n = String(number || "").trim().toUpperCase();
      return S.orders().find((o) => o.number === n && (!email || S.norm(o.contact.email) === S.norm(email.trim()))) || null;
    },
    withdrawOrder(number, keys) {
      const list = S.orders().map((o) => { if (o.number !== number) return o;
        const n = { ...o, withdrawnLines: keys ? [...(Array.isArray(o.withdrawnLines) ? o.withdrawnLines : []), ...keys] : null, withdrawnAt: new Date().toISOString() };
        return { ...n, withdrawn: !S.orderLeft(n).length }; });
      store.set("rumiq-orders", list); emit("orders");
      return list.find((o) => o.number === number) || null;
    },

    /* ---------------- wishlist and compare */
    _wish: words("rumiq-wish"),
    wishlist: () => S._wish.map(RQ.byHandle).filter(Boolean),
    isWished: (h) => S._wish.includes(h),
    toggleWish(h) { const off = S._wish.includes(h); S._wish = off ? S._wish.filter((x) => x !== h) : [h, ...S._wish]; store.set("rumiq-wish", S._wish); if (off && RQ.wishSrc) RQ.wishSrc.set(h, ""); emit("wish"); return S._wish.includes(h); }, /* a removed favourite forgets Svep and Älskar (review) */
    /* Named lists, for example one per room ("Spara i ett rum"). The favourites above are the default list. */
    lists: () => rows("rumiq-lists", (l) => isObj(l) && l.id && Array.isArray(l.handles)),
    createList(name) { const l = { id: "l" + Date.now(), name: String(name).slice(0, 40), handles: [], at: new Date().toISOString() }; store.set("rumiq-lists", [...S.lists(), l]); emit("lists"); return l; },
    renameList(id, name) { store.set("rumiq-lists", S.lists().map((l) => (l.id === id ? { ...l, name: String(name).slice(0, 40) } : l))); emit("lists"); },
    deleteList(id) { store.set("rumiq-lists", S.lists().filter((l) => l.id !== id)); emit("lists"); },
    toggleInList(id, h) { let on = false; store.set("rumiq-lists", S.lists().map((l) => { if (l.id !== id) return l; on = !l.handles.includes(h); return { ...l, handles: on ? [h, ...l.handles] : l.handles.filter((x) => x !== h) }; })); emit("lists"); return on; },
    listsWith: (h) => S.lists().filter((l) => l.handles.includes(h)),
    _seen: words("rumiq-seen"),
    markSeen(h) { RQ.track && RQ.track("view_item", { item_id: h }); S._seen = [h, ...S._seen.filter((x) => x !== h)].slice(0, 8); store.set("rumiq-seen", S._seen); },
    recentlySeen: (except) => S._seen.filter((h) => h !== except).map(RQ.byHandle).filter(Boolean),

    /* ---------------- customer (demo sign-in: nothing leaves this browser) */
    customer: () => { const c = store.get("rumiq-customer", null); return c && typeof c.email === "string" ? c : null; },
    signIn(email, name, provider) { const prev = S.customer(); store.set("rumiq-customer", { ...(prev && prev.email === email ? prev : {}), email, name: name || (prev && prev.email === email ? prev.name : "") || "", provider: provider || "email", since: (prev && prev.email === email && prev.since) || new Date().toISOString() }); emit("customer"); },
    setProfile(patch) { const c = S.customer(); if (!c) return; store.set("rumiq-customer", { ...c, ...patch }); emit("customer"); },
    signOut() { RQ.dropForms(); store.set("rumiq-customer", null); emit("customer"); },

    /* ---------------- Mitt rum: style, room projects, saved articles */
    style: () => { const s = store.get("rumiq-style", null); return s && RQ.STYLES[s.style] ? s : null; },
    saveStyle(s) { store.set("rumiq-style", { ...s, at: new Date().toISOString() }); emit("style"); },
    projects: () => rows("rumiq-projects", (p) => isObj(p) && p.id),
    saveProject(p) {
      const list = [{ id: "p" + Date.now(), at: new Date().toISOString(), note: "", ...p }, ...S.projects()].slice(0, 12);
      if (!store.set("rumiq-projects", list)) { store.mem.delete("rumiq-projects"); return false; } /* "saved" is only said when it is */
      emit("projects"); return true;
    },
    updateProject(id, patch) { store.set("rumiq-projects", S.projects().map((p) => (p.id === id ? { ...p, ...patch } : p))); emit("projects"); },
    deleteProject(id) { store.set("rumiq-projects", S.projects().filter((p) => p.id !== id)); emit("projects"); },
    savedArticles: () => words("rumiq-articles"),
    toggleArticle(slug) { const a = S.savedArticles(); const n = a.includes(slug) ? a.filter((x) => x !== slug) : [slug, ...a]; store.set("rumiq-articles", n); emit("articles"); return n.includes(slug); },
    looks: () => rows("rumiq-looks", (l) => isObj(l) && l.id && Array.isArray(l.handles)),
    saveLook(handles, name) { const l = [{ id: "l" + Date.now(), name, handles, at: new Date().toISOString() }, ...S.looks()].slice(0, 20); store.set("rumiq-looks", l); emit("looks"); },
    deleteLook(id) { store.set("rumiq-looks", S.looks().filter((l) => l.id !== id)); emit("looks"); },

    /* ---------------- ideas (Dela en idé) */
    ideas: () => rows("rumiq-ideas", (i) => isObj(i) && i.id),
    addIdea(title, text) { const i = [{ id: "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title, text, votes: 1, mine: true, at: new Date().toISOString() }, ...S.ideas()]; store.set("rumiq-ideas", i); emit("ideas"); },

    /* ---------------- settings */
    consent: () => store.get("rumiq-consent", null),
    /* Analytics hook. Pushes events to window.dataLayer only after the visitor accepted statistics cookies.
       Google Tag Manager (GA4, Meta, Pinterest) reads dataLayer once it is added; nothing is sent before that. */
    track(ev, data) { const c = S.consent(); if (!c || !c.stats) return; (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: ev }, data || {})); },
    setConsent(c) { store.set("rumiq-consent", { ...c, at: new Date().toISOString() }); emit("consent"); },
    lang: () => store.get("rumiq-lang", "sv"),
    setLang(l) { store.set("rumiq-lang", l); emit("lang"); },
    /* "Rensa allt": everything the shop has kept in this browser goes, also the room photo and the things in it.
       Only the cookie choice, the language and the light stay, they are settings and not customer data. */
    clearAll(mineOnly) { /* mineOnly: what another customer has put aside on this computer stays (auth.js) */
      const keep = mineOnly ? /^rumiq-(consent|lang|ljus|aside)$/ : /^rumiq-(consent|lang|ljus)$/;
      [() => localStorage, () => sessionStorage].forEach((get) => { try { const st = get(); Object.keys(st).filter((k) => /^rumiq-/.test(k) && !keep.test(k)).forEach((k) => st.removeItem(k)); } catch (e) {} });
      store.mem.clear(); S._cart = []; S._wish = []; S._seen = [];
      if (RQ.room && RQ.room.clear) { try { RQ.room.clear(); } catch (e) {} }
      emit("all");
    },
  });
  RQ.track = (ev, data) => S.track(ev, data);

  /* Two tabs open: the cart and the saved things are the same in both. What one tab writes, the others read at once ("storage"),
     and a tab that has slept (a phone, Back) reads again when it is shown. S.remote is true meanwhile: the change came from another
     tab, which has already sent it to the account. Without this the last tab to write threw away what the other had added. */
  const cartRows = () => rows("rumiq-cart", (x) => isObj(x) && typeof x.v === "string" && +x.q > 0).map((x) => ({ v: x.v, q: qn(x.q) }));
  const setRows = () => rows("rumiq-bundles", (x) => isObj(x) && Array.isArray(x.items) && typeof x.id === "string").slice(0, 12);
  const NAMES = { "rumiq-customer": "customer", "rumiq-lists": "lists", "rumiq-style": "style", "rumiq-articles": "articles", "rumiq-looks": "looks", "rumiq-orders": "orders", "rumiq-projects": "projects" };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  S.syncTabs = (key) => {
    const said = new Set(), all = key == null;
    if (store.lost) return; /* the storage is full: what this tab holds is newer than what is kept */
    if (all || key === "rumiq-cart") { const c = cartRows(); if (!same(c, S._cart)) { S._cart = c; said.add("cart"); } }
    if (all || key === "rumiq-bundles") { const b = setRows(); if (!same(b, S._bundles)) { S._bundles = b; said.add("cart"); } }
    if (all || key === "rumiq-wish") { const w = words("rumiq-wish"); if (!same(w, S._wish)) { S._wish = w; said.add("wish"); } }
    if (all || key === "rumiq-seen") S._seen = words("rumiq-seen");
    if (!all && NAMES[key]) said.add(NAMES[key]);
    S.remote = true; try { said.forEach(emit); } finally { S.remote = false; }
  };
  /* storage closed (some private windows): the cart lives only in this tab, so there is nothing to read */
  const works = () => { try { localStorage.setItem("rumiq-tabs", "1"); return true; } catch (e) { return false; } };
  window.addEventListener("storage", (e) => { if (e.key === null || /^rumiq-/.test(e.key)) S.syncTabs(e.key); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && works()) S.syncTabs(null); });
  window.addEventListener("pageshow", (e) => { if (e.persisted && works()) S.syncTabs(null); });
})();
