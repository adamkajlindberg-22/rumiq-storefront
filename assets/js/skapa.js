/* Skapa fritt (grundaren 23 dec): en öppen bildchatt i Studio. Kunden lägger in en bild av rummet, huset, tomten eller
   uteplatsen (eller ingen bild alls), skriver vad som ska göras och får en bild tillbaka. Varje bild går att bygga vidare
   på, jämföra med bilden före, ladda ner och dela. Butikens saker kan läggas in i bilden, och efter varje bild visas
   saker som passar. Frågor besvaras gratis av stylistens motor (RQ.stylistAnswer); bara bilder räknas.
   Bilden görs av edge function "skapa" när RQ_CONFIG.studio.createLive är true. Tills dess skickas ingenting, och
   sidan säger det. Projekten sparas på enheten (IndexedDB "rumiq-skapa"). */
(function () {
  const RQ = window.RQ, S = RQ.shop, V = RQ.views, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc, kr = S.kr, AI = RQ.ai, K = AI.kit, LIM = K.LIM;
  const FREE = LIM.createFree == null ? 3 : LIM.createFree, MAXP = 4, MAXT = 600;
  const OK = "rumiq-skapa-ok", ACTIVE = "rumiq-skapa-active", COUNT = "rumiq-skapa-n";
  const uid = (a) => a + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    rum: svg('<path d="M4 18v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5"/><path d="M6 11V8a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3M4 16h16M6 18v2M18 18v2"/>'),
    hus: svg('<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5M10 20v-6h4v6"/>'),
    tomt: svg('<path d="M12 21v-8"/><path d="M12 13c-4 0-6-2.2-6-5 0-3 3-5 6-5s6 2 6 5c0 2.8-2 5-6 5z"/><path d="M4 21h16"/>'),
    uteplats: svg('<path d="M12 4v16M4 11c0-4 3.5-7 8-7s8 3 8 7z"/><path d="M8 20h8"/>'),
    fritt: svg('<path d="M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z"/><path d="M18.5 16.5v4M16.5 18.5h4"/>'),
    foto: svg('<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    butik: svg('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
    peka: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>'),
    ned: svg('<path d="M12 4v11M8 11l4 4 4-4"/><path d="M5 19h14"/>'),
    om: svg('<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 4v4h-4"/>'),
    upp: svg('<path d="M12 19V6M6 11.5L12 5.5l6 6"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    bort: svg('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>'),
    dela: K.ICON_SHARE,
  };

  /* ------------------------------------------------------------------ platserna och idéerna */
  const PL = {
    rum: { name: "Rum", sub: "Måla om, byt golv, ny stil", ideas: ["Måla väggarna i en varm salviagrön", "Byt golvet till ljus ek i fiskbensmönster", "Gör rummet lugnt och skandinaviskt med linne och trä", "Bygg en platsbyggd bokhylla över hela väggen", "Byt ut köksluckorna mot mörkgröna med mässingshandtag", "Sätt upp en diskret randig tapet"], next: ["Prova samma sak i en ljusare färg", "Lägg till varm belysning", "Lägg till en stor matta och gardiner", "Ställ in några gröna växter"] },
    hus: { name: "Hus och fasad", sub: "Måla fasaden, nytt tak, ny entré", ideas: ["Måla fasaden falurröd med vita knutar", "Måla fasaden svart och byt till träfärgad ytterdörr", "Lägg ett nytt tak med svart plåt", "Bygg en ny entré med tak och breda trappsteg", "Byt till större fönster med svarta bågar", "Bygg en veranda längs hela framsidan"], next: ["Prova en ljusare färg på fasaden", "Lägg till buskar och perenner längs huset", "Sätt upp väggbelysning vid dörren", "Lägg en gång av natursten till dörren"] },
    tomt: { name: "Trädgård och tomt", sub: "Rabatter, gångar, hela tomten", ideas: ["Gör en lättskött trädgård med prydnadsgräs och grus", "Plantera en lavendelrabatt längs gången", "Bygg upphöjda odlingslådor i trä", "Lägg en slingrande gång av natursten", "Bygg ett litet växthus med plats för två stolar", "Plantera en häck som skyddar mot insyn"], next: ["Lägg till trädgårdsbelysning längs gången", "Plantera ett blommande träd", "Lägg till en sittplats i solen", "Byt gräsmattan mot en blomsteräng"] },
    uteplats: { name: "Balkong och altan", sub: "Trall, möbler, tak och grönska", ideas: ["Bygg en altan i trä med inbyggda bänkar", "Bygg en pergola med klätterväxter", "Lägg trall på balkongen och ställ in två stolar", "Gör en mysig hörna med ljusslingor och kuddar", "Sätt upp ett insynsskydd i ribbat trä", "Bygg ett utekök längs väggen"], next: ["Lägg till krukor med olivträd", "Lägg till ljusslingor", "Prova ett mörkare trä", "Lägg till ett matbord för sex personer"] },
    fritt: { name: "Fri idé", sub: "Utan foto, beskriv det du drömmer om", ideas: ["Ett litet orangeri med stengolv och citronträd", "Ett sovrum i jordfärger med stora linnegardiner", "En sommarstuga vid havet med svart träfasad", "Ett platsbyggt kök i ljus ek med stenbänk", "En japansk innergård med mossa och sten", "En läshörna under en trappa"], next: ["Visa det från en annan vinkel", "Gör det ljusare och luftigare", "Lägg till mer grönska", "Prova varmare färger"] },
  };
  const guess = (t) => { t = " " + String(t || "").toLowerCase() + " ";
    return /(altan|balkong|uteplats|terrass|pergola|trall|utekök)/.test(t) ? "uteplats" : /(trädgård|tomt|gräsmatt|rabatt|häck|odling|uppfart|växthus|garden|lawn|driveway)/.test(t) ? "tomt" : /(fasad|huset|villa|ytterdörr|veranda|takpann|entrén|facade|roof|house)/.test(t) ? "hus" : /(vägg|golv|rummet|soff|säng|kök|badrum|sovrum|vardagsrum|hall|tapet|gardin|matta|room|wall|floor)/.test(t) ? "rum" : ""; };

  /* ------------------------------------------------------------------ lagring: ett projekt = samtalet och bilderna */
  const me = () => (S.customer() || {}).email || ""; /* a project belongs to the customer who made it (28 dec) */
  const DB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((ok, bad) => {
      let rq; try { rq = indexedDB.open("rumiq-skapa", 1); } catch (e) { bad(e); return; }
      rq.onupgradeneeded = () => { const db = rq.result; if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects", { keyPath: "id" }); if (!db.objectStoreNames.contains("pics")) db.createObjectStore("pics", { keyPath: "id" }); };
      rq.onsuccess = () => ok(rq.result); rq.onerror = () => bad(rq.error || new Error("db")); rq.onblocked = () => bad(new Error("db"));
    }).catch((e) => { dbp = null; throw e; }));
    const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, bad) => { let t, read; const no = (e) => bad(K.isFull(e) ? new Error("full") : e || new Error("db"));
      try { t = db.transaction(["projects", "pics"], mode); read = fn(t.objectStore("projects"), t.objectStore("pics")); } catch (e) { no(e); return; }
      t.oncomplete = () => ok(read ? read() : undefined); t.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); no(t.error || (e.target && e.target.error)); }; t.onabort = () => no(t.error); }); };
    const all = (st) => { const r = st.getAll(); return () => r.result || []; };
    return {
      async read() { let a, b; await tx("readonly", (P, B) => { a = all(P); b = all(B); }); return { projects: a().filter((x) => !x.who || x.who === me()).sort((x, y) => (x.at < y.at ? 1 : -1)), pics: b() }; },
      put: (proj, pics) => tx("readwrite", (P, B) => { P.put({ ...proj, who: me() || undefined }); pics.forEach((x) => B.put(x)); }),
      async drop(id) { const { pics } = await this.read(); await tx("readwrite", (P, B) => { P.delete(id); pics.filter((x) => x.project === id).forEach((x) => B.delete(x.id)); }); },
      async clear(who) { if (who == null) return tx("readwrite", (P, B) => { P.clear(); B.clear(); });
        let a, b; await tx("readonly", (P, B) => { a = all(P); b = all(B); }); const stay = new Set(a().filter((x) => x.who && x.who !== who).map((x) => x.id));
        return tx("readwrite", (P, B) => { a().forEach((x) => { if (!stay.has(x.id)) P.delete(x.id); }); b().forEach((x) => { if (!stay.has(x.project)) B.delete(x.id); }); }); },
    };
  })();
  document.addEventListener("rq-owner", () => { P = fresh(); att = []; point = null; cards = []; loaded = false; turn++; if (ROOT && ROOT.isConnected) { paint(); sidebar(); } });
  const keepOn = () => S.store.get("rumiq-ai-autosave", true) !== false;
  const fresh = (place) => ({ id: uid("p"), title: "", place: place || "", at: new Date().toISOString(), cur: "", msgs: [], pics: {}, _in: new Set() });
  let P = fresh(), ROOT = null, busy = false, st = null, att = [], point = null, told = false, loaded = false, live = null, turn = 0, cards = [];
  const count = () => { const n = S.store.get(COUNT, 0); return n > 0 ? Math.floor(n) : 0; };
  const setCount = (n) => (n > 0 ? S.store.set(COUNT, n) : S.store.del(COUNT));
  const pub = (x) => { const { url, ...r } = x; return r; };
  const save = async (p = P) => {
    if (!p.msgs.length || !keepOn()) return;
    p.at = new Date().toISOString();
    const add = Object.values(p.pics).filter((x) => !p._in.has(x.id)).map((x) => ({ ...pub(x), project: p.id }));
    try { await DB.put({ id: p.id, title: p.title, place: p.place, at: p.at, cur: p.cur, msgs: p.msgs }, add); add.forEach((x) => p._in.add(x.id)); if (p === P) S.store.set(ACTIVE, p.id); await sidebar(); lift(p); }
    catch (e) { if (!told) { told = true; RQ.toast(e.message === "full" ? "Enheten är full, så projektet sparades inte. Ladda ner bilderna du vill behålla." : "Projektet kunde inte sparas i den här webbläsaren. Ladda ner bilderna du vill behålla."); } }
  };
  /* bilderna i kontot (27 dec): varje AI-bild i ett projekt sparas också där, aldrig orden kunden har skrivit */
  const C = K.cloud, metaOf = (p, x) => { const ai = Object.values(p.pics).filter((q) => q.kind === "ai").sort((a, b) => (a.at < b.at ? -1 : 1)), f = p.pics[x.from]; return { project: p.id, n: ai.indexOf(x) + 1, w: x.w, h: x.h, items: itemsOf(x.items), place: p.place || "", from: x.from || "", before: !!f && f.kind === "photo" }; };
  const lift = async (p) => { if (!C.on() || p._lift) return; p._lift = true; try { for (const x of Object.values(p.pics)) { if (x.kind !== "ai" || !x.gid || x.cloud) continue; let r; try { r = await C.keep(x.gid, metaOf(p, x)); } catch (e) { if (!/^(not_found|bad_request)$/.test(e.message)) break; r = "no"; } if (r) { x.cloud = r; if (r === true) x.who = C.me(); await DB.put({ id: p.id, title: p.title, place: p.place, at: p.at, cur: p.cur, msgs: p.msgs }, [{ ...pub(x), project: p.id }]); } } } catch (e) {} finally { p._lift = false; } };
  const dress = (rec, pics) => { const p = { ...rec, pics: {}, _in: new Set() }; pics.filter((x) => x.project === rec.id).forEach((x) => { p.pics[x.id] = x; p._in.add(x.id); }); if (!p.pics[p.cur]) p.cur = ""; p.msgs = (p.msgs || []).filter((m) => !m.pic || p.pics[m.pic]); return p; };
  const urlOf = (x) => K.blobUrl(x.blob);
  const nameOf = (p) => p.title || (PL[p.place] ? PL[p.place].name : "Nytt projekt");
  const chain = (id) => { const out = []; let x = P.pics[id], n = 0; while (x && n++ < 60) { out.unshift(x); x = P.pics[x.from]; } return out; };

  /* ------------------------------------------------------------------ fråga eller önskan? */
  const isAsk = (t) => {
    t = t.trim().toLowerCase(); const w = t.split(/\s+/);
    if (w.length < 4 && /^(hej|hallå|tjena|hejsan|tack|hi|hello|thanks)(?=$|[\s!.,])/.test(t)) return true;
    if (/(se ut|look) (i|med|om|utan|som|like|with|in)(?=\s)/.test(t) || /^hur (blir|skulle) .*(se ut|bli)/.test(t)) return false;
    if (/^(berätta|förklara|tipsa|ge mig (tips|råd|förslag på hur)|explain|tell me)(?=$|\s)/.test(t)) return true;
    if (/^(kan|kunde|skulle) (du|ni)\s|^(can|could|would) you\s/.test(t)) return /(berätta|förklara|tipsa|tips|råd|rekommendera|explain|recommend)/.test(t);
    if (/^(hur|vad|vilken|vilka|vilket|varför|what|how|which|why)(?=\s)/.test(t)) return true;
    return /\?\s*$/.test(t) && /^(när|var|vem|är|kostar|passar|finns|har|behöver|måste|får|kan|går|ska|bör|when|where|who|is|are|does|do|can|should)(?=\s)/.test(t);
  };

  /* ------------------------------------------------------------------ butikens saker */
  const DULL = new Set(["matt", "matta väggar", "ljus", "ljusa", "ljust", "grön", "färg", "lägg", "ställ", "sätt", "varm", "större"]);
  /* a word at a time, so "en lampa och en pläd" gives one of each before a second lamp */
  const named = (t) => { if (!RQ.parseNeed || t.trim().length < 4) return []; const q = RQ.parseNeed(t), rows = [...new Set(q.named)].filter((w) => !DULL.has(w)).map((w) => RQ.rank({ ...q, named: [w] }).filter((x) => x.why.includes("det du nämnde")).map((x) => x.p)).filter((l) => l.length), out = [];
    for (let i = 0; rows.some((l) => l[i]); i++) rows.forEach((l) => { if (l[i] && !out.includes(l[i])) out.push(l[i]); }); return out; };
  const suits = (t, place, not) => {
    const out = [], add = (l) => l.forEach((p) => { if (out.length < 3 && !out.includes(p) && !not.includes(p.handle)) out.push(p); });
    add(named(t));
    const pool = place && place !== "rum" && place !== "fritt" ? RQ.PRODUCTS.filter((p) => p.rooms.includes("uteliv")) : null;
    if (pool) { add(pool); return out; }
    const q = RQ.parseNeed ? RQ.parseNeed(t) : null; if (q) add(RQ.rank(q).map((x) => x.p));
    const rooms = q && q.rooms.length ? q.rooms : ["vardagsrum", "sovrum"]; add(RQ.PRODUCTS.filter((p) => p.featured && p.rooms.some((r) => rooms.includes(r)))); add(RQ.PRODUCTS.filter((p) => p.rooms.some((r) => rooms.includes(r))));
    return out;
  };
  const priceOf = (it) => { const r = S.variantById(it.h + "::" + (it.v || 0)); return r && r.variant ? r.variant.price : (RQ.byHandle(it.h) || {}).price || 0; };
  const itemsOf = (l) => (l || []).filter((it) => it && RQ.byHandle(it.h));
  const attach = (h) => { if (att.some((x) => x.h === h)) return; if (att.length >= MAXP) { RQ.toast(`Högst ${MAXP} saker från butiken i en bild.`); return; } att.push({ h, v: S.firstOf(h) }); composer(); };

  /* ------------------------------------------------------------------ saldot */
  const left = () => !st || !st.signed_in || st.demo || st.error ? null : st.unlimited || st.create_left == null ? st.balance : Math.min(st.balance, st.create_left);
  const on = () => AI.createOn(), open = () => !!((window.RQ_CONFIG || {}).studio || {}).createLive; /* open: bildskaparen är igång; on: och inloggningen har svarat */
  const costLine = () => { const n = left();
    if (!open()) return "Bildskaparen öppnar snart. Frågor får du svar på redan nu.";
    if (st && st.error && S.customer()) return K.errText(st.error);
    if (n == null) return `Med ett gratis konto får du ${FREE} bilder i månaden här.`;
    if (st.unlimited) return "Studio Pro: ingen månadsgräns för bilder.";
    if (!n && st.balance > 0) return `Månadens gratisbilder i Skapa fritt är slut. I Mitt rum har du ${st.balance} kvar.`;
    return n ? `En bild per försök. ${n} ${n === 1 ? "bild" : "bilder"} kvar${K.paid(st) ? " i Studio Plus" : " den här månaden"}.` : "Inga bilder kvar den här månaden."; };
  const saldo = async (force) => { st = await AI.status(force).catch(() => null); if (ROOT) { composer(); side2(); } return st; };

  /* ------------------------------------------------------------------ sidan */
  const place = (k) => `<button class="sk-pl" type="button" data-sk-place="${k}"><span class="sk-ico">${I[k]}</span><b>${PL[k].name}</b><small>${PL[k].sub}</small></button>`;
  const SAMPLES = [["vardagsrum", "Vardagsrum", "rum"], ["kok", "Kök", "rum"], ["sovrum", "Sovrum", "rum"], ["uteliv", "Balkong", "uteplats"]];
  const start = () => `<div class="sk-start"><h2 class="h2">Vad vill du skapa?</h2>
      ${RQ.how(["Lägg in ett foto", "Skriv vad du vill ändra", "Se före och efter"])}
      <div class="sk-pls">${Object.keys(PL).map(place).join("")}</div>
      <div class="sk-smp"><span>Inget foto till hands? Prova med ett av våra:</span><div>${SAMPLES.map(([f, n]) => `<button type="button" data-sk-sample="${f}"><img src="assets/img/rum/${f}-600.webp" alt="" width="600" height="336" loading="lazy" decoding="async"><b>${n}</b></button>`).join("")}</div></div></div>`;
  const chips = (list, label) => `<div class="sk-ideas"><span>${label}</span><div class="chips">${list.map((t) => `<button class="chip" type="button" data-sk-idea="${esc(t)}">${esc(t)}</button>`).join("")}</div></div>`;
  /* the first idea is your own style from Svep */
  const mine = (k) => { const s = k === "rum" && S.style(), w = s && RQ.styleWish ? RQ.styleWish(s.style) : ""; return w ? [w] : []; };
  const placed = () => { const k = P.place, own = Object.values(P.pics).length > 0;
    return `<div class="sk-msg ai"><p><b>${PL[k].name}.</b> <span>${own ? "Fin bild. Skriv vad du vill göra, eller välj en idé." : k === "fritt" ? "Beskriv det du ser framför dig, så gör jag en bild av det." : "Lägg in ett foto och skriv vad du vill göra, eller börja med en idé."}</span></p>
      ${own || k === "fritt" ? "" : `<div class="sk-acts"><label class="btn sm sk-file">${I.foto}<span>Lägg in ett foto</span><input type="file" accept="image/*,.heic,.heif" data-sk-file></label></div>`}
      ${chips([...mine(k), ...PL[k].ideas].slice(0, 5), "Idéer")}<button class="tlink sk-surp" type="button" data-sk-surprise>Överraska mig</button></div>`; };
  const put = (p) => `<span class="sk-do"><button class="btn ghost sm" type="button" data-sk-put="${p.handle}">Lägg in i bilden</button>${S.isSoldOut(p) ? "" : `<button class="iconbtn sk-buy" type="button" data-add="${S.vid(p.handle)}" aria-label="Lägg till ${esc(p.name)} i varukorgen" title="Lägg i varukorgen">${I.butik}</button>`}</span>`;
  const thing = (it) => { const p = RQ.byHandle(it.h); return `<li><button type="button" class="sk-ti" data-sheet="${p.handle}" aria-label="Snabbtitt på ${esc(p.name)}"><img src="${RQ.cut(p, it.v || 0)}" alt="" loading="lazy"></button><div><b>${esc(p.name)}</b><span>${S.several(p) && !it.any ? `${esc(p.variants[it.v || 0] || "")} · ` : ""}${it.any ? S.priceText(p) : S.isGone(it.h, it.v) ? "Slut just nu" : kr(priceOf(it))}</span></div>`; };
  const prodHtml = (x, m) => { const inn = itemsOf(x.items), fit = suits(x.text || "", P.place, inn.map((i) => i.h));
    return `${inn.length ? `<div class="sk-prods"><h3>Från butiken i bilden</h3><ul>${inn.map((it) => `${thing(it)}${S.isGone(it.h, it.v) ? `<button class="btn ghost sm" type="button" data-sheet="${it.h}">Titta</button>` : `<button class="btn sm" type="button" data-sk-buy="${it.h}::${it.v || 0}">Lägg i varukorgen</button>`}</li>`).join("")}</ul></div>` : ""}
      ${fit.length ? `<div class="sk-prods"><h3>Passar till din bild</h3><ul>${fit.map((p) => `${thing({ h: p.handle, v: S.firstOf(p.handle), any: true })}${put(p)}</li>`).join("")}</ul></div>` : ""}`; };
  const orig = (x) => chain(x.id)[0];
  const cmpOf = (x) => { const o = orig(x), f = P.pics[x.from]; return x._cmp === "prev" && f ? f : o && o !== x ? o : null; };
  const verOf = (x) => { const c = cmpOf(x); return { id: x.id, url: urlOf(x), before: c ? urlOf(c) : "", w: x.w, h: x.h, n: 1, demo: false }; };
  const figure = (x) => { const box = document.createElement("div"); box.innerHTML = K.baHtml(verOf(x), null, 38); const f = box.firstElementChild; $(".after", f).alt = `AI-bild: ${x.text || "ny bild"}`; $(".after", f).setAttribute("translate", "no"); const b = $(".before", f); if (b) b.alt = "Bilden före"; return f; };
  const picMsg = (m, moment) => { const x = P.pics[m.pic], el = document.createElement("div"), f = P.pics[x.from], many = f && f !== orig(x); el.className = "sk-msg ai pic"; el.dataset.pic = x.id;
    el.innerHTML = `<div class="sk-fig"></div>${many ? `<div class="sk-cmp" role="group" aria-label="Jämför med"><span>Jämför med</span><button type="button" class="chip" data-sk-cmp="orig" aria-pressed="true">Första bilden</button><button type="button" class="chip" data-sk-cmp="prev" aria-pressed="false">Förra bilden</button></div>` : ""}
      <p class="sk-say">${x.from ? "Klart. Dra i linjen för att jämföra." : "Så här kan det se ut."} <span>Skriv vad du vill ändra, så fortsätter jag från den här bilden.</span></p>
      <div class="sk-tools"><button class="btn sm" type="button" data-sk-share>${I.dela}<span>Dela</span></button><button class="btn ghost sm" type="button" data-sk-down>${I.ned}<span>Ladda ner</span></button><button class="btn ghost sm" type="button" data-sk-again>${I.om}<span>Ny variant</span></button><button class="tlink" type="button" data-sk-base>Fortsätt från den här</button></div>
      ${prodHtml(x, m)}${x.gid && !x.refunded ? `<button class="tlink sk-bad" type="button" data-sk-bad>Blev bilden fel?</button>` : ""}`;
    const put = (now) => { const fig = figure(x), host = $(".sk-fig", el); host.innerHTML = ""; host.appendChild(fig); const ctl = K.baWire(fig, null); if (now) K.reveal(fig, ctl, 38); };
    put(moment); el._put = put; return el; };
  const textMsg = (m) => { const el = document.createElement("div"); el.className = "sk-msg " + (m.who === "me" ? "me" : "ai");
    if (m.who === "me") { const its = itemsOf(m.items);
      el.innerHTML = m.kind === "photo" ? `<img class="sk-ph" src="${esc(urlOf(P.pics[m.pic]))}" alt="Ditt foto" style="width:${(19 * P.pics[m.pic].w / P.pics[m.pic].h).toFixed(2)}rem" width="${P.pics[m.pic].w}" height="${P.pics[m.pic].h}">` : `${m.text ? `<p translate="no">${esc(m.text)}</p>` : ""}${its.length ? `<div class="sk-mine">${its.map((it) => `<img src="${RQ.cut(RQ.byHandle(it.h))}" alt="${esc(RQ.byHandle(it.h).name)}">`).join("")}</div>` : ""}${m.point ? `<small>På platsen du pekade ut</small>` : ""}`;
      if (m.kind === "photo") el.classList.add("photo"); return el; }
    const picks = (m.picks || []).map((h) => RQ.byHandle(h)).filter(Boolean);
    el.innerHTML = `${m.text.map((t) => `<p>${RQ.bits(t)}</p>`).join("")}${m.go ? `<p><a class="msg-help" href="#${esc(m.go[0])}">${esc(m.go[1])}</a></p>` : ""}${picks.length ? `<div class="sk-prods"><ul>${picks.map((p) => `${thing({ h: p.handle, v: S.firstOf(p.handle), any: true })}${put(p)}</li>`).join("")}</ul></div>` : ""}${m.q ? `<div class="sk-acts"><button class="btn ghost sm" type="button" data-sk-make="${esc(m.q)}">Gör en bild av det</button></div>` : ""}`;
    return el; };
  const node = (m, moment) => { const el = m.kind === "pic" ? picMsg(m, moment) : textMsg(m); el.dataset.m = m.id; return el; };
  const log = () => $("#skLog", ROOT);
  const ideas = () => { const l = $$(".sk-ideas", ROOT).pop(); return l ? l.closest(".sk-msg") || l : null; }; /* the ideas are what comes next: never behind the writing box */
  const toView = (el) => { if (!el || !el.isConnected) return; const r = el.getBoundingClientRect(), comp = $("#skForm", ROOT).offsetHeight, room = innerHeight - comp - 90; window.scrollTo({ top: Math.max(0, scrollY + (r.height > room ? r.top - 84 : r.bottom - (innerHeight - comp - 18))), behavior: K.calm() ? "auto" : "smooth" }); };
  const card = (html, cls) => { drop(); const el = document.createElement("div"); el.className = "sk-msg ai sk-card " + (cls || ""); el.innerHTML = html; log().appendChild(el); live = el; toView(el); return el; };
  const drop = () => { if (live) live.remove(); live = null; };
  const next = () => { const old = $(".sk-next", ROOT); if (old) old.remove(); const last = P.msgs[P.msgs.length - 1]; if (!last || last.kind !== "pic") return; const used = P.msgs.map((m) => m.text), l = PL[P.place || "rum"].next.filter((t) => !used.includes(t)).slice(0, 3); if (!l.length) return; const el = document.createElement("div"); el.className = "sk-next"; el.innerHTML = chips(l, "Fortsätt med"); log().appendChild(el); };
  const say = (m, moment) => { P.msgs.push(m); const intro = $(".sk-start", ROOT); if (intro) intro.remove(); const nx = $(".sk-next", ROOT); if (nx) nx.remove(); drop(); const el = node(m, moment); log().appendChild(el); if (m.kind === "pic") next(); toView(el); head(); save(); return el; };
  const head = () => { const h = $("#skBar", ROOT); h.hidden = !P.msgs.length; h.innerHTML = P.msgs.length ? `<b translate="${P.title ? "no" : "yes"}">${esc(nameOf(P))}</b><button class="tlink" type="button" data-sk-rename>Byt namn</button>` : ""; };
  const paint = () => { const L = log(); L.innerHTML = ""; live = null; head();
    if (!P.msgs.length && !P.place) L.innerHTML = start();
    else { if (P.place && !P.msgs.some((m) => m.kind !== "photo")) L.innerHTML = ""; P.msgs.forEach((m) => L.appendChild(node(m))); if (P.place && !P.msgs.some((m) => m.kind !== "photo")) { const d = document.createElement("div"); d.innerHTML = placed(); live = d.firstElementChild; L.appendChild(live); } next(); }
    const last = P.msgs[P.msgs.length - 1]; if (last && last.who === "me" && last.kind === "text" && !busy) resume(last);
    composer(); };
  const resume = (m) => { const el = card(`<p><b>Din önskan väntar.</b> <span>Bilden är inte gjord än.</span></p><div class="sk-acts"><button class="btn sm" type="button" data-go>Skapa bilden</button></div>`); $("[data-go]", el).addEventListener("click", () => make(m)); };

  /* ------------------------------------------------------------------ skrivfältet */
  const composer = () => { if (!ROOT) return; const x = P.pics[P.cur], pics = Object.values(P.pics).sort((a, b) => (a.at < b.at ? -1 : 1)), f = $("#skFrom", ROOT), ta = $("#skText", ROOT);
    f.hidden = !x; f.innerHTML = x ? `<div class="sk-strip" role="group" aria-label="Bilden du utgår från">${pics.map((q, i) => `<button type="button" data-sk-cur="${q.id}" aria-pressed="${q.id === P.cur}" aria-label="${q.kind === "photo" ? "Ditt foto" : `Bild ${i + 1}`}"><img src="${esc(urlOf(q))}" alt=""></button>`).join("")}</div>
      <button class="sk-peka${point ? " on" : ""}" type="button" data-sk-point>${I.peka}<span>${point ? "Plats utpekad" : "Peka i bilden"}</span></button>${point ? `<button class="iconbtn sk-unp" type="button" data-sk-unpoint aria-label="Ta bort platsen">${I.x}</button>` : ""}` : "";
    const a = $("#skAtt", ROOT); a.hidden = !att.length; a.innerHTML = att.map((it) => { const p = RQ.byHandle(it.h); return `<span class="sk-a"><img src="${RQ.cut(p, it.v || 0)}" alt=""><span>${esc(p.name)}</span>${S.several(p) ? `<select data-sk-v="${it.h}" aria-label="${S.ask(p).label}: ${esc(p.name)}">${p.variants.map((n, i) => `<option value="${i}"${i === (it.v || 0) ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>` : ""}<button type="button" data-sk-off="${it.h}" aria-label="Ta bort ${esc(p.name)}">${I.x}</button></span>`; }).join("");
    $("#skCost", ROOT).textContent = costLine();
    ta.placeholder = x ? "Vad vill du ändra?" : P.place === "fritt" || !P.place ? "Skriv din idé" : "Vad vill du göra?";
    $("[data-sk-new]", ROOT).hidden = !P.msgs.length && !P.place; $(".sk-side", ROOT).classList.toggle("bare", !cards.length && !P.msgs.length && !P.place);
    $("#skSend", ROOT).disabled = busy; $$(".sk-msg.pic[data-pic]", ROOT).forEach((n) => { $("[data-sk-base]", n).hidden = n.dataset.pic === P.cur; }); };
  const TXT = "rumiq-form-skapa"; /* what is written and not sent yet: still there after a look at another page */
  const size = () => { const ta = $("#skText", ROOT); RQ.ss.set(TXT, ta.value); ta.style.height = "auto"; ta.style.height = Math.min(150, ta.scrollHeight + 2) + "px"; };
  const fill = (t) => { const ta = $("#skText", ROOT); ta.value = t; size(); hint(); if (matchMedia("(hover: hover)").matches) ta.focus({ preventScroll: true }); };
  const hint = () => { const h = $("#skHint", ROOT), t = $("#skText", ROOT).value, l = named(t).filter((p) => !att.some((x) => x.h === p.handle)).slice(0, 3); h.hidden = !l.length; h.innerHTML = l.length ? `<span>Finns i butiken:</span>${l.map((p) => `<button type="button" data-sk-put="${p.handle}" aria-label="Lägg in ${esc(p.name)} i bilden"><img src="${RQ.cut(p)}" alt=""><span>${esc(p.name)}</span></button>`).join("")}` : ""; };

  /* ------------------------------------------------------------------ foto in */
  const addPic = (x) => { P.pics[x.id] = x; P.cur = x.id; point = null; return x; };
  const usePhoto = async (src, w, h, sample) => { const r = await K.fitTo(src, w, h, 1600), x = addPic({ id: uid("f"), kind: "photo", blob: r.blob, w: r.w, h: r.h, from: "", text: "", at: new Date().toISOString(), sample: !!sample }); say({ id: uid("m"), who: "me", kind: "photo", pic: x.id }); return x; };
  const takeFile = async (f, after) => {
    if (!f || busy) return; if (!/^image\//.test(f.type) && !/\.(heic|heif)$/i.test(f.name || "")) { RQ.toast("Det där är ingen bild. Välj ett foto, till exempel JPG, PNG eller HEIC."); return; }
    ROOT.classList.add("sk-reading");
    try { const ph = await RQ.room.readPhoto(f); await usePhoto(ph.cv.toDataURL("image/jpeg", 0.92), ph.cv.width, ph.cv.height);
      if (ph.dark || ph.blurry) RQ.toast(ph.blurry ? "Bilden är lite suddig. Ett skarpare foto ger ett bättre resultat." : "Bilden är ganska mörk. Ett ljusare foto ger ett bättre resultat.");
      if (after) after(); else if (!P.msgs.some((m) => m.kind !== "photo")) { if (!P.place) P.place = "rum"; paint(); toView(live || ideas()); } else composer(); }
    catch (e) { RQ.toast("Bilden gick inte att läsa. Prova en JPG eller PNG."); }
    finally { if (ROOT) ROOT.classList.remove("sk-reading"); } };

  /* ------------------------------------------------------------------ skicka */
  const send = (text, force) => {
    if (busy) return; text = String(text || "").replace(/\s+/g, " ").trim().slice(0, MAXT);
    if (!text && !att.length) { $("#skText", ROOT).focus(); return; }
    if (!P.title && text) P.title = text.length > 42 ? text.slice(0, 40).replace(/\s+\S*$/, "") + "…" : text;
    if (!force && !att.length && isAsk(text)) { say({ id: uid("m"), who: "me", kind: "ask", text }); clear(); answer(text); return; }
    if (!P.place) P.place = guess(text);
    const m = { id: uid("m"), who: "me", kind: "text", text, items: att.slice(), point, from: P.cur };
    say(m); clear(); make(m); };
  const clear = () => { att = []; point = null; const ta = $("#skText", ROOT); ta.value = ""; size(); hint(); composer(); };
  const answer = (q) => { const hi = q.split(/\s+/).length < 4 && /^(hej|hallå|tjena|hejsan|tack|hi|hello|thanks)/i.test(q), a = hi ? null : RQ.stylistAnswer(q), no = !a || a.unknown;
    const m = { id: uid("m"), who: "ai", kind: "ans", text: hi ? ["Hej! Lägg in ett foto och skriv vad du vill göra med det, så gör jag en bild. Du kan också fråga mig om färg, material, mått och allt annat som rör hemmet."] : no ? ["Det vet jag inte säkert. Men jag kan visa det i en bild, så ser du hur det skulle bli."] : a.text, picks: no ? [] : (a.picks || []).slice(0, 3).map((p) => p.handle), go: !no && a.help && Array.isArray(a.help) ? a.help : null, q: hi ? "" : q };
    setTimeout(() => { if (ROOT) say(m); }, K.calm() ? 0 : 350); };

  /* stegen före bilden: foto, inloggning, godkännande, saldo. Varje steg är ett kort i samtalet, och knappen går vidare med samma önskan */
  const make = async (m, again) => {
    if (busy) return; const my = ++turn, gone = () => my !== turn || !ROOT;
    if (!P.pics[m.from] && P.place !== "fritt" && !m.nophoto) {
      const el = card(`<p><b>Har du ett foto?</b> <span>Då gör jag ändringen i din egen bild. Annars hittar jag på en plats som passar.</span></p><div class="sk-acts"><label class="btn sm sk-file">${I.foto}<span>Lägg in ett foto</span><input type="file" accept="image/*,.heic,.heif"></label><button class="btn ghost sm" type="button" data-go>Fortsätt utan foto</button></div>`);
      $("input", el).addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; takeFile(f, () => { m.from = P.cur; const i = P.msgs.indexOf(m); if (i > -1) { P.msgs.splice(i, 1); P.msgs.push(m); } paint(); make(m); }); });
      $("[data-go]", el).addEventListener("click", () => { m.nophoto = true; make(m); }); return; }
    card(`<span class="typing" role="img" aria-label="Ett ögonblick"><i></i><i></i><i></i></span>`); await saldo(true); if (gone()) return;
    if (!open() || (!on() && S.customer())) { const err = open() && ((st && st.error) || "network"); const el = card(err ? `<p>${esc(K.errText(err))}</p><div class="sk-acts"><button class="btn sm" type="button" data-go>Försök igen</button></div>` : `<p><b>Bildskaparen öppnar snart.</b> <span>Din idé och ditt foto ligger kvar här, så kan du skapa bilden när den är igång. Ingenting har skickats.</span></p><div class="sk-acts"><a class="btn ghost sm" href="#mitt-rum">Prova sakerna i Mitt rum</a></div>${sugg(m)}`); const g = $("[data-go]", el); if (g) g.addEventListener("click", () => make(m, again)); return; }
    if (!S.customer() || !st || (!st.signed_in && !st.error)) { await save(); card(`<p><b>Skapa ett gratis konto, så gör jag bilden.</b> <span>Du får ${FREE} bilder i månaden här och ${LIM.freeImages} AI-bilder totalt. Din idé ligger kvar när du kommer tillbaka.</span></p><div class="sk-acts"><a class="btn sm" href="#skapa-konto" data-after="skapa">Skapa konto</a><a class="btn ghost sm" href="#logga-in" data-after="skapa">Logga in</a></div>`); return; }
    if (st.error) { const el = card(`<p>${esc(K.errText(st.error))}</p><div class="sk-acts"><button class="btn sm" type="button" data-go>Försök igen</button></div>`); $("[data-go]", el).addEventListener("click", () => make(m, again)); return; }
    if (!st.consent || !S.store.get(OK, "")) { consent(m, again); return; }
    if (left() === 0) { out(); return; }
    run(m, again); };
  const sugg = (m) => { const l = suits(m.text || "", P.place, []); return l.length ? `<div class="sk-prods"><h3>Passar till din idé</h3><ul>${l.map((p) => `${thing({ h: p.handle, v: S.firstOf(p.handle), any: true })}<button class="btn ghost sm" type="button" data-sheet="${p.handle}">Titta</button></li>`).join("")}</ul></div>` : ""; };
  const consent = (m, again) => { const el = card(`<p><b>Så används din bild.</b></p><ul class="ai-list"><li><b>Det här skickas:</b> <span>ditt foto, det du skriver och sakerna du väljer från butiken.</span></li><li><b>Hit:</b> <span>RumIQs server i EU och bildtjänsten som skapar bilden.</span></li><li><b>Så länge:</b> <span>fotot raderas efter 30 dagar. ${C.on() ? "Bilderna du sparar, med bilden före, finns privat i ditt konto tills du tar bort dem." : "Bilderna finns kvar i ditt konto och i din profil på den här enheten tills du tar bort dem."}</span></li><li><b>Tänk på:</b> <span>använd egna foton, och undvik bilder där andra personer syns.</span></li></ul>
      <label class="check ai-check"><input type="checkbox"> <span>Jag godkänner att bilden och texten skickas för att skapa AI-bilder.</span></label><div class="sk-acts"><button class="btn sm" type="button" data-go disabled>Skapa bilden</button><a class="tlink" href="#juridik-integritet">Läs integritetspolicyn</a></div>`, "wide");
    const b = $("[data-go]", el); $("input", el).addEventListener("change", (e) => (b.disabled = !e.target.checked));
    b.addEventListener("click", async () => { b.disabled = true; try { if (!st.consent) await AI.consent(); S.store.set(OK, new Date().toISOString()); make(m, again); } catch (e) { RQ.toast(esc(K.errText(e.message))); b.disabled = false; } }); };
  const out = () => { const free = !K.paid(st), d = st.period_end ? RQ.day(st.period_end) : "";
    if (st.unlimited) { card(`<p><b>Du har nått dagens tak.</b> <span>Studio Pro har ingen månadsgräns, men ett tak på ${st.daily_cap || LIM.dailyPro} bilder per dygn. Prova igen i morgon.</span></p>`); return; }
    card(free ? `<div class="sk-up"><b>Fortsätt skapa med Studio Plus.</b><p>Du har använt månadens gratisbilder i Skapa fritt. Med Studio Plus får du ${LIM.plusImages} bilder i månaden, ${K.perPic(LIM.plusPrice, LIM.plusImages)} per bild.</p><div class="sk-acts"><a class="btn sm" href="#studio-plus">Se Studio Plus · ${LIM.plusPrice} kr/mån</a></div><small>Ingen bindningstid. Säg upp med ett klick.</small>${d ? `<small><span>Nya gratisbilder kommer</span> ${d}.</small>` : ""}${st.balance > 0 ? `<small>Du har ${st.balance} ${st.balance === 1 ? "bild" : "bilder"} kvar i <a href="#mitt-rum">Mitt rum</a>.</small>` : ""}</div>`
      : `<div class="sk-up"><b>Du har använt periodens bilder.</b><p><span>Med Studio Pro finns ingen månadsgräns.</span>${d ? ` <span>Nya bilder kommer</span> ${d}.` : ""}</p><div class="sk-acts"><a class="btn sm" href="#studio-plus">Se Studio Pro · ${LIM.proPrice} kr/mån</a></div></div>`); };

  /* one tip at a time while the picture is made, for the place it is about */
  const TIPS = {
    rum: ["Häng gardinstången 15–20 cm ovanför fönstret, så känns taket högre.", "Tre ljuskällor på olika höjd ger ett mjukare rum än en stark taklampa.", "Låt mattan nå in under soffans framben, så hålls möblerna ihop.", "Upprepa en färg på tre ställen, så ser rummet genomtänkt ut.", "Måla ett provark och flytta runt det under dagen innan du bestämmer färg."],
    hus: ["Titta på fasadfärgen i både sol och skugga innan du bestämmer dig.", "Mörka foder och ljus fasad gör att fönstren ser större ut.", "Lampor på båda sidor om dörren gör entrén välkomnande.", "Fråga kommunen om bygglov innan du byter fasadfärg eller tak."],
    tomt: ["Plantera i grupper om tre eller fem, så ser rabatten naturlig ut.", "Högst längst bak och lägst längst fram, så syns alla växter.", "En gång på minst 120 cm låter två gå bredvid varandra.", "Välj växter efter din odlingszon, så klarar de vintern."],
    uteplats: ["En matta utomhus gör balkongen till ett rum till.", "Häng växter på väggen, så blir golvet fritt.", "Laddbara lampor ger mysigt ljus utan sladdar.", "Kolla med föreningen innan du bygger fast något."],
    fritt: ["Skriv gärna material, färg och känsla, så blir bilden mer som du tänkt.", "Ändra en sak i taget, så ser du vad som gör skillnad.", "Peka i bilden när ändringen bara gäller ett ställe."] };
  const WAIT = ["Jag tittar på bilden…", "Jag ritar om det du bad om…", "Ljus och skuggor faller på plats…", "Snart klart…"];
  const run = async (m, again) => {
    const mine = P, base = P.pics[m.from], items = itemsOf(m.items); m.idem = again || m.idem || uid("s-"); busy = true; composer();
    const tips = TIPS[mine.place] || TIPS.fritt; let ti = Math.floor(Math.random() * tips.length);
    const el = card(`<div class="sk-wait">${base ? `<figure class="ai-fig shimmer" style="--ar:${base.w} / ${base.h}"><img src="${esc(urlOf(base))}" alt=""></figure>` : `<div class="sk-blank shimmer ai-fig"></div>`}<p role="status">${WAIT[0]}</p><small>Det brukar ta 15–40 sekunder.</small><div class="sk-tip"><b>Medan du väntar</b><span data-tip>${tips[ti]}</span></div><button class="btn ghost sm" type="button" data-stop>Avbryt</button></div>`, "pic");
    let i = 0; const tick = setInterval(() => { i = Math.min(WAIT.length - 1, i + 1); const p = $("[role=status]", el); if (p) p.textContent = WAIT[i]; const t = $("[data-tip]", el); if (t) { const n = document.createElement("span"); n.dataset.tip = ""; n.textContent = tips[ti = (ti + 1) % tips.length]; t.replaceWith(n); } }, 7000);
    $("[data-stop]", el).addEventListener("click", () => AI.stop());
    const back = (html, retry) => { if (mine !== P || !ROOT) return; const c = card(html); const g = $("[data-go]", c); if (g) g.addEventListener("click", () => make(m, retry ? m.idem : "")); };
    try {
      const photo = base ? await K.dataUrl(urlOf(base), 1280) : null, past = base ? chain(base.id).filter((x) => x.kind === "ai" && x.text).map((x) => x.text).slice(-4) : [];
      const res = await AI.create({ idem: m.idem, text: m.text, place: mine.place || "fritt", photo, history: past, point: m.point || null, products: items.map((it) => AI.thing(it.h, it.v)) });
      let w = base && base.w, h = base && base.h; if (!base) { const im = await K.load(res.url); w = im.naturalWidth; h = im.naturalHeight; }
      const r = await K.fitTo(res.url, w, h), x = { id: "g" + res.id, gid: res.id, kind: "ai", blob: r.blob, w: r.w, h: r.h, from: base ? base.id : "", text: m.text, items, at: new Date().toISOString(), m: m.id };
      busy = false; m.idem = ""; mine.pics[x.id] = x; mine.cur = x.id; const msg = { id: uid("m"), who: "ai", kind: "pic", pic: x.id };
      if (mine === P && ROOT) { point = null; say(msg, true); } else { mine.msgs.push(msg); save(mine); RQ.toast('Din bild är klar. <a href="#skapa">Visa</a>'); }
      saldo(true);
    } catch (e) {
      busy = false; const c = e.message;
      if (c === "cancelled") back(`<p>Avbrutet. <span>Hann bilden bli klar får du den nästa gång, utan att det dras en till.</span></p><div class="sk-acts"><button class="btn sm" type="button" data-go>Skapa bilden</button></div>`, true);
      else if (c === "no_credits" || c === "create_locked" || c === "daily_cap") { await saldo(true); if (mine === P && ROOT) { if (c === "daily_cap" && !(st && st.unlimited)) back(`<p>${esc(K.errText(c))}</p>`); else out(); } }
      else { m.idem = c === "network" || c === "in_progress" ? m.idem : ""; back(`<p><b>Det gick inte den här gången.</b> <span>${esc(K.errText(c))}</span></p>${c === "free_cap" ? `<div class="sk-acts"><a class="btn sm" href="#studio-plus">Se Studio Plus</a></div>` : /^(not_allowed|paused|global_cap)$/.test(c) ? "" : `<div class="sk-acts"><button class="btn sm" type="button" data-go>Försök igen</button></div>`}`, c === "network" || c === "in_progress"); }
    } finally { clearInterval(tick); busy = false; if (ROOT) composer(); } };

  /* ------------------------------------------------------------------ ladda ner och dela */
  let pair = null;
  const down = async (x) => { const v = verOf(x); try { K.saveFile(await K.labelled(v), `rumiq-skapa-${K.stamp()}.jpg`); pair = v.before ? v : null; RQ.toast(pair ? 'Bilden är nedladdad. <button type="button" class="tlink" data-sk-pair>Ladda ner före och efter</button>' : "Bilden är nedladdad.", 7000); } catch (e) { RQ.toast("Bilden gick inte att ladda ner. Försök igen."); } };
  document.addEventListener("click", async (e) => { if (!e.target.closest("[data-sk-pair]") || !pair) return; const v = pair; pair = null; try { K.saveFile(await K.pairBlob(v), `rumiq-fore-efter-${K.stamp()}.jpg`); RQ.toast("Bilden med före och efter är nedladdad."); } catch (x) { RQ.toast("Bilden gick inte att ladda ner. Försök igen."); } });
  const share = async (x, btn) => { btn.disabled = true; const v = verOf(x);
    try { const blob = await K.pairBlob(v), file = new File([blob], "rumiq-fore-efter.jpg", { type: "image/jpeg" });
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: K.T("Före och efter"), text: K.T("Före och efter, gjort i RumIQ.") }); } catch (e) { if (e && e.name !== "AbortError") throw e; } }
      else { K.saveFile(blob, `rumiq-fore-efter-${K.stamp()}.jpg`); RQ.toast("Bilden är nedladdad, så kan du skicka den till vem du vill."); } }
    catch (e) { RQ.toast("Bilden gick inte att dela just nu. Ladda ner den i stället."); }
    finally { btn.disabled = false; } };

  /* ------------------------------------------------------------------ rutan för att peka och för att välja ur butiken */
  let sheet = null, sheetRet = null, sheetDone = null;
  const openSheet = (title, html, wide) => { if (!sheet) { sheet = document.createElement("div"); sheet.className = "sheet sk-sheet"; sheet.id = "skSheet"; sheet.innerHTML = `<div class="sheet-scrim" data-sk-close></div><div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="skSheetT" tabindex="-1"><button class="iconbtn sheet-x" type="button" data-sk-close aria-label="Stäng">${I.x}</button><h2 id="skSheetT"></h2><div class="sk-sheet-b"></div></div>`; document.body.appendChild(sheet); if (RQ.layers) RQ.layers.watch(sheet);
      sheet.addEventListener("click", (e) => { if (e.target.closest("[data-sk-close]")) closeSheet(); }); document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet.classList.contains("open")) { e.stopPropagation(); closeSheet(); } }, true);
      sheet.addEventListener("keydown", (e) => { if (e.key !== "Tab") return; const f = $$("button, input, a[href], [tabindex='0']", sheet).filter((x) => x.offsetParent && !x.disabled); if (!f.length) return; const a = document.activeElement; if (e.shiftKey && (a === f[0] || !sheet.contains(a))) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }); }
    sheetRet = document.activeElement; $("#skSheetT", sheet).textContent = title; const b = $(".sk-sheet-b", sheet); b.innerHTML = html; $(".sheet-card", sheet).classList.toggle("wide", !!wide); sheet.classList.add("open"); document.documentElement.style.overflow = "hidden"; setTimeout(() => $(".sheet-card", sheet).focus({ preventScroll: true }), 30); return b; };
  const closeSheet = () => { sheet.classList.remove("open"); document.documentElement.style.overflow = ""; if (sheetDone) { const f = sheetDone; sheetDone = null; f(); } if (sheetRet && sheetRet.isConnected) sheetRet.focus({ preventScroll: true }); };
  const pointSheet = () => { const x = P.pics[P.cur]; if (!x) return; let at = point ? { ...point } : null;
    const b = openSheet("Peka ut platsen", `<p class="lead">Tryck där ändringen ska göras.</p><button type="button" class="sk-stage" style="--ar:${x.w} / ${x.h}" aria-label="Bilden. Tryck på platsen, eller flytta punkten med piltangenterna."><img src="${esc(urlOf(x))}" alt="" draggable="false"><i hidden></i></button><div class="sheet-acts"><button class="btn" type="button" data-ok disabled>Klart</button></div>`, true);
    const stage = $(".sk-stage", b), dot = $("i", stage), okb = $("[data-ok]", b), show = () => { dot.hidden = !at; okb.disabled = !at; if (at) { dot.style.left = at.x + "%"; dot.style.top = at.y + "%"; } };
    stage.addEventListener("click", (e) => { if (e.detail === 0) return; const r = stage.getBoundingClientRect(); at = { x: +((e.clientX - r.left) / r.width * 100).toFixed(1), y: +((e.clientY - r.top) / r.height * 100).toFixed(1) }; show(); });
    stage.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key]; if (!d) return; e.preventDefault(); at = at || { x: 50, y: 50 }; at = { x: Math.max(0, Math.min(100, at.x + d[0])), y: Math.max(0, Math.min(100, at.y + d[1])) }; show(); });
    okb.addEventListener("click", () => { point = at; closeSheet(); composer(); }); show(); };
  const shopSheet = () => { const TOP = 36; let cat = "", q = "", top = TOP;
    const b = openSheet("Välj från butiken", `<p class="lead">Välj upp till ${MAXP} saker, så är de med i nästa bild.</p><div class="sk-find"><label class="sr" for="skFind">Sök i butiken</label><input id="skFind" type="search" placeholder="Sök i butiken" autocomplete="off"></div><div class="chips sk-cats"><button class="chip" type="button" data-c="" aria-pressed="true">Allt</button>${RQ.CATEGORIES.filter((c) => RQ.PRODUCTS.some((p) => p.cat === c.id)).map((c) => `<button class="chip" type="button" data-c="${c.id}" aria-pressed="false">${esc(c.name)}</button>`).join("")}</div><div class="sk-grid2" role="group" aria-label="Produkter"></div><div class="sheet-acts sk-stick"><button class="btn" type="button" data-sk-close>Klart</button></div>`, true);
    const list = () => { const n = q.trim().toLowerCase(), hit = n.length > 1 ? new Set([...RQ.PRODUCTS.filter((p) => p.name.toLowerCase().includes(n) || (p.en || "").toLowerCase().includes(n)), ...named(n)]) : null, l = RQ.PRODUCTS.filter((p) => (!cat || p.cat === cat) && (!hit || hit.has(p))), on = (p) => att.some((x) => x.h === p.handle), some = l.slice().sort((x, y) => on(y) - on(x)).slice(0, top); /* what you have chosen first; the rest in portions, a real range is hundreds of things */
      $(".sk-grid2", b).innerHTML = l.length ? some.map((p) => `<button type="button" data-h="${p.handle}" aria-pressed="${att.some((x) => x.h === p.handle)}"><img src="${RQ.cut(p)}" alt="" loading="lazy"><b>${esc(p.name)}</b><span>${S.priceText(p)}</span></button>`).join("") + (l.length > some.length ? `<button class="btn ghost sm sk-more" type="button" data-sk-more>Visa fler (${l.length - some.length} till)</button>` : "") : `<p class="small">Inget i butiken passar in på det. Prova ett annat ord.</p>`; };
    list(); $("#skFind", b).addEventListener("input", (e) => { q = e.target.value; top = TOP; list(); });
    b.onclick = (e) => { const c = e.target.closest("[data-c]"), h = e.target.closest("[data-h]"); if (e.target.closest("[data-sk-more]")) { const at = top; top += TOP; list(); const f = $$(".sk-grid2 [data-h]", b)[at]; if (f && !e.detail) f.focus({ preventScroll: true }); return; } if (c) { cat = c.dataset.c; top = TOP; $$("[data-c]", b).forEach((x) => x.setAttribute("aria-pressed", String(x === c))); list(); } if (h) { const id = h.dataset.h, i = att.findIndex((x) => x.h === id); if (i > -1) att.splice(i, 1); else attach(id); h.setAttribute("aria-pressed", String(att.some((x) => x.h === id))); composer(); } };
    sheetDone = () => { b.onclick = null; composer(); hint(); }; };

  /* ------------------------------------------------------------------ projekten vid sidan */
  const projCard = (p, pics) => { const x = pics.find((q) => q.id === p.cur) || pics.filter((q) => q.project === p.id).pop(); return { id: p.id, title: p.title || (PL[p.place] ? PL[p.place].name : "Nytt projekt"), own: !!p.title, at: p.at, n: pics.filter((q) => q.project === p.id && q.kind === "ai").length, url: x ? K.blobUrl(x.blob) : "" }; };
  const readCards = async () => {
    let projects = [], pics = [], there = [];
    try { ({ projects, pics } = await DB.read()); } catch (e) {}
    if (C.on()) { try { there = (await C.list()).filter((x) => x.kind === "create");
      /* borttaget på en annan enhet: bort även här, när alla projektets bilder är borta ur kontot */
      const off = projects.filter((p) => { const ai = pics.filter((x) => x.project === p.id && x.kind === "ai"); return p.id !== P.id && ai.length && ai.every(C.left); });
      for (const p of off) await DB.drop(p.id); projects = projects.filter((p) => !off.includes(p)); } catch (e) {} }
    cards = projects.map((p) => { const c = projCard(p, pics); c.n += there.filter((x) => x.project === p.id && !pics.some((q) => q.id === x.id)).length; return c; });
    const more = new Map(); there.forEach((x) => { if (projects.some((p) => p.id === x.project) || x.project === P.id) return; if (!more.has(x.project)) more.set(x.project, []); more.get(x.project).push(x); });
    more.forEach((l, id) => { const x = l.reduce((a, b) => (a.at > b.at ? a : b)); cards.push({ id, title: PL[x.where] ? PL[x.where].name : "Skapa fritt", own: false, at: x.at, n: l.length, url: x.url }); });
    cards.sort((a, b) => (a.at < b.at ? 1 : -1)); setCount(cards.length); return cards; };
  /* ett projekt från en annan enhet: bilderna hämtas hit, så att det går att fortsätta från dem */
  const fetchIn = async (id, p) => {
    if (!C.on()) return p;
    const l = (await C.list()).filter((x) => x.kind === "create" && x.project === id && !(p && p.pics[x.id])).sort((a, b) => (a.at < b.at ? -1 : 1)); if (!l.length) return p;
    p = p || { ...fresh(l[0].where), id, at: l[l.length - 1].at };
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error("network"); return r.blob(); };
    for (const x of l) {
      if (x.from && !p.pics[x.from] && x.before) { p.pics[x.from] = { id: x.from, kind: "photo", blob: await get(x.before), w: x.w, h: x.h, from: "", text: "", at: x.at }; if (!p.msgs.length) p.msgs.push({ id: uid("m"), who: "me", kind: "photo", pic: x.from }); }
      p.pics[x.id] = { id: x.id, gid: x.gid, kind: "ai", blob: await get(x.url), w: x.w, h: x.h, from: p.pics[x.from] ? x.from : "", text: "", items: x.items.map((it) => ({ h: it.h, v: it.v || 0 })), at: x.at, cloud: true, who: C.me() };
      p.msgs.push({ id: uid("m"), who: "ai", kind: "pic", pic: x.id }); p.cur = x.id;
    }
    return p; };
  const day = (iso) => { try { return new Date(iso).toLocaleDateString(window.RQ_LANG === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long" }); } catch (e) { return ""; } };
  const pic = (c) => (c.url ? `<img src="${esc(c.url)}" alt="">` : `<span class="sk-noimg">${I.fritt}</span>`);
  const sidebar = async () => { await readCards(); const l = ROOT && $("#skProj", ROOT); if (!l) return; $("#skProjN", ROOT).textContent = String(cards.length); $(".sk-projs", ROOT).hidden = !cards.length;
    l.innerHTML = cards.map((c) => `<li><button type="button" class="sk-open" data-sk-open="${c.id}"${c.id === P.id ? ' aria-current="true"' : ""}>${pic(c)}<span><b translate="${c.own ? "no" : "yes"}">${esc(c.title)}</b><small>${esc(day(c.at))}</small></span></button><button type="button" class="iconbtn" data-sk-del="${c.id}" aria-label="Ta bort projektet">${I.bort}</button></li>`).join(""); };
  const side2 = () => { const n = $("#skUp", ROOT); if (!n) return; const free = !st || !K.paid(st); n.innerHTML = free ? `<b>Vill du skapa mer?</b><p>Studio Plus ger ${LIM.plusImages} bilder i månaden, för rummet, huset och trädgården.</p><a class="link arrow" href="#studio-plus">${LIM.plusPrice} kr i månaden</a>` : ""; n.hidden = !free; };
  const openProj = async (id) => { if (busy) { RQ.toast("Vänta tills bilden är klar."); return; } let got = false; try { const { projects, pics } = await DB.read(), r = projects.find((p) => p.id === id), here = r ? dress(r, pics) : null, n = here ? here.msgs.length : 0; let full = here; try { full = await fetchIn(id, here); } catch (e) { if (!here) throw e; } if (!full) return; got = full.msgs.length > n; P = full; S.store.set(ACTIVE, id); } catch (e) { RQ.toast("Projektet gick inte att hämta. Kontrollera uppkopplingen och försök igen."); return; } att = []; point = null; turn++; if (got) save(P); if (ROOT) { paint(); sidebar(); const last = log().lastElementChild; setTimeout(() => toView(last), 60); } };
  const newProj = (pl) => { if (busy) { RQ.toast("Vänta tills bilden är klar."); return; } P = fresh(pl); S.store.del(ACTIVE); att = []; point = null; turn++; $("#skText", ROOT).value = ""; RQ.ss.del(TXT); paint(); sidebar(); window.scrollTo({ top: 0 }); };

  V.skapa = () => ({
    title: "Skapa fritt · RumIQ",
    description: "Lägg in ett foto av rummet, huset eller trädgården, skriv vad du vill ändra och få en bild tillbaka. Jämför före och efter, spara och dela.",
    html: `<section class="wrap sk">
      <header class="sk-head">${RQ.crumbs([["Hem", "hem"], ["Studio", "studio"], ["Skapa fritt"]])}<h1 class="h1">Skapa fritt</h1><p class="lead">Gör om rummet, huset eller trädgården i en bild.</p></header>
      <div class="sk-lay"><aside class="sk-side" aria-label="Projekt"><button class="btn ghost sm" type="button" data-sk-new>Nytt projekt</button>
          <details class="sk-projs" hidden><summary><span>Mina projekt</span> <span id="skProjN"></span></summary><ul id="skProj"></ul></details><div class="sk-upb" id="skUp" hidden></div></aside>
        <div class="sk-main"><div class="sk-bar" id="skBar" hidden></div><div class="sk-log" id="skLog" role="log" aria-label="Samtalet"></div>
          <form class="sk-comp" id="skForm" novalidate><div class="sk-from" id="skFrom" hidden></div><div class="sk-att" id="skAtt" hidden></div><div class="sk-hint" id="skHint" hidden></div>
            <div class="sk-row"><label class="iconbtn sk-file" title="Lägg in ett foto">${I.foto}<span class="sr">Lägg in ett foto</span><input type="file" accept="image/*,.heic,.heif" data-sk-file></label><button class="iconbtn" type="button" data-sk-shop aria-label="Välj från butiken" title="Välj från butiken">${I.butik}</button><label class="sr" for="skText">Skriv vad du vill skapa</label><textarea id="skText" rows="1" maxlength="${MAXT}" enterkeyhint="send"></textarea><button class="btn sk-send" id="skSend" type="submit" aria-label="Skapa">${I.upp}<span aria-hidden="true">Skapa</span></button></div>
            <p class="sk-cost" id="skCost"></p></form>
          <p class="small sk-fine">AI-bilder är illustrationer. Kontrollera mått, material och bygglov innan du bygger.</p></div></div></section>`,
    mount(root) {
      ROOT = root; const form = $("#skForm", root), ta = $("#skText", root), wide = matchMedia("(min-width: 1000px)"), held = RQ.ss.get(TXT); let ht = 0;
      $(".sk-projs", root).open = wide.matches; paint(); side2(); sidebar(); saldo();
      /* a wish from the chat, the search box or Svep: a new project with the text already written. A picture being made is never left */
      const wish = busy ? "" : RQ.ss.get(RQ.WISH); try { sessionStorage.removeItem(RQ.WISH); } catch (e) {}
      if (wish) { loaded = true; newProj(guess(wish) || "rum"); fill(wish); }
      else if (!loaded) { loaded = true; const id = S.store.get(ACTIVE, ""); if (id && !P.msgs.length) openProj(id); }
      if (!wish && held && !ta.value) { ta.value = held; size(); hint(); }
      form.addEventListener("submit", (e) => { e.preventDefault(); send(ta.value); });
      ta.addEventListener("input", () => { size(); clearTimeout(ht); ht = setTimeout(hint, 220); });
      ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover: hover)").matches) { e.preventDefault(); send(ta.value); } });
      root.addEventListener("change", (e) => { const w = e.target.closest("[data-sk-v]"); if (w) { const it = att.find((x) => x.h === w.dataset.skV); if (it) { it.v = +w.value || 0; const im = $("img", w.parentElement); if (im) im.src = RQ.cut(RQ.byHandle(it.h), it.v); } return; }
        const i = e.target.closest("[data-sk-file]"); if (!i) return; const f = i.files[0]; i.value = ""; takeFile(f); });
      const paste = (e) => { const f = e.clipboardData && [...e.clipboardData.files].find((x) => /^image\//.test(x.type)); if (f) { e.preventDefault(); takeFile(f); } }; document.addEventListener("paste", paste);
      root.addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); root.classList.add("sk-drop"); } }); root.addEventListener("dragleave", (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove("sk-drop"); }); root.addEventListener("drop", (e) => { root.classList.remove("sk-drop"); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); takeFile(f); } });
      root.addEventListener("click", async (e) => {
        const t = (s) => e.target.closest(s); let b;
        if ((b = t("[data-sk-place]"))) { P.place = b.dataset.skPlace; paint(); toView(live || ideas()); return; }
        if ((b = t("[data-sk-sample]"))) { if (busy) return; const s = SAMPLES.find((x) => x[0] === b.dataset.skSample); b.disabled = true; try { const src = `assets/img/rum/${s[0]}-1600.webp`, im = await K.load(src); P.place = s[2]; await usePhoto(src, im.naturalWidth, im.naturalHeight, true); paint(); toView(live || ideas()); } catch (x) { b.disabled = false; RQ.toast("Bilden gick inte att hämta. Kontrollera uppkopplingen och försök igen."); } return; }
        if ((b = t("[data-sk-idea]"))) { fill(b.dataset.skIdea); return; }
        if (t("[data-sk-surprise]")) { const l = PL[P.place].ideas, now = ta.value; fill(l.filter((x) => x !== now)[Math.floor(Math.random() * (l.length - 1))]); return; }
        if (t("[data-sk-shop]")) { shopSheet(); return; } if (t("[data-sk-point]")) { pointSheet(); return; } if (t("[data-sk-unpoint]")) { point = null; composer(); return; }
        if ((b = t("[data-sk-off]"))) { att = att.filter((x) => x.h !== b.dataset.skOff); composer(); hint(); ta.focus({ preventScroll: true }); return; }
        if ((b = t("[data-sk-put]"))) { attach(b.dataset.skPut); hint(); return; }
        if ((b = t("[data-sk-buy]"))) { RQ.addMany([b.dataset.skBuy], b); return; }
        if ((b = t("[data-sk-cur]"))) { P.cur = b.dataset.skCur; point = null; composer(); save(); return; }
        if ((b = t("[data-sk-make]"))) { send(b.dataset.skMake, true); return; }
        if (t("[data-sk-new]")) { newProj(); return; } if ((b = t("[data-sk-open]"))) { if (!wide.matches) $(".sk-projs", root).open = false; openProj(b.dataset.skOpen); return; }
        if ((b = t("[data-sk-del]"))) { if (!b.dataset.sure) { b.dataset.sure = "1"; b.classList.add("sure"); b.textContent = "Ta bort?"; setTimeout(() => { if (b.isConnected) { b.dataset.sure = ""; b.classList.remove("sure"); b.innerHTML = I.bort; } }, 4000); return; } if (busy) { RQ.toast("Vänta tills bilden är klar."); return; } const id = b.dataset.skDel; try { const { pics } = await DB.read(); C.drop([...new Set([...pics.filter((x) => x.project === id && x.cloud === true).map((x) => x.gid), ...C.known().filter((x) => x.kind === "create" && x.project === id).map((x) => x.gid)])]); } catch (x) {} await DB.drop(id).catch(() => {}); if (id === P.id) newProj(); else sidebar(); RQ.toast("Projektet är borttaget."); return; }
        if (t("[data-sk-rename]")) { const bar = $("#skBar", root); bar.innerHTML = `<form class="sk-ren"><label class="sr" for="skName">Projektets namn</label><input id="skName" maxlength="60" value="${esc(P.title)}"><button class="btn sm" type="submit">Spara</button></form>`; const n = $("#skName", bar); n.focus(); n.select(); $("form", bar).addEventListener("submit", (ev) => { ev.preventDefault(); P.title = n.value.trim() || P.title; head(); save(); }); return; }
        const host = t(".sk-msg.pic[data-pic]"); if (!host) return; const x = P.pics[host.dataset.pic];
        if ((b = t("[data-sk-share]"))) share(x, b); else if (t("[data-sk-down]")) down(x);
        else if (t("[data-sk-again]")) { if (busy) return; const m = P.msgs.find((q) => q.id === x.m) || { text: x.text, items: x.items, from: x.from, nophoto: true, id: uid("m") }; m.idem = ""; make({ ...m, nophoto: true }); }
        else if (t("[data-sk-base]")) { P.cur = x.id; point = null; composer(); save(); RQ.toast("Nästa bild utgår från den här."); ta.focus({ preventScroll: true }); }
        else if ((b = t("[data-sk-cmp]"))) { x._cmp = b.dataset.skCmp; $$("[data-sk-cmp]", host).forEach((q) => q.setAttribute("aria-pressed", String(q === b))); host._put(); }
        else if ((b = t("[data-sk-bad]"))) { b.disabled = true; try { const n = await AI.qualityRefund(x.gid, "Skapa fritt: bilden blev fel"); x.refunded = true; P._in.delete(x.id); save(); b.remove(); RQ.toast(`Bilden är tillbaka på ditt saldo. ${n} ${n === 1 ? "ersättning" : "ersättningar"} kvar den här månaden.`); saldo(true); } catch (q) { RQ.toast(esc(K.errText(q.message))); b.disabled = false; } }
      });
      return () => { document.removeEventListener("paste", paste); clearTimeout(ht); if (sheet && sheet.classList.contains("open")) closeSheet(); if (ROOT === root) ROOT = null; };
    },
  });

  /* ------------------------------------------------------------------ profilen */
  RQ.skapa = {
    busy: () => busy,
    count,
    html: () => `<div id="mh-skapa"><div class="sec-row"><div class="sec-head"><h2 class="h3">Skapa fritt</h2></div><a class="btn ghost sm" href="#skapa" data-sk-fresh>Nytt projekt</a></div><p class="small">${C.on() ? "Dina projekt i Skapa fritt. Bilderna finns på alla dina enheter. Samtalet finns bara på enheten där du skrev det." : "Dina projekt i Skapa fritt. De finns bara på den här enheten."}</p><div class="sk-mine2" id="skMine"></div></div>`,
    async mount(root) { const h = $("#skMine", root); if (!h) return; await readCards(); if (!h.isConnected) return;
      const draw = (max) => { h.innerHTML = cards.slice(0, max).map((c) => `<a href="#skapa" data-sk-go="${c.id}">${pic(c)}<b translate="${c.own ? "no" : "yes"}">${esc(c.title)}</b><span>${c.n} ${c.n === 1 ? "bild" : "bilder"}</span></a>`).join("") + (cards.length > max ? `<button class="btn ghost sm" type="button" data-sk-all>Visa alla ${cards.length} projekt</button>` : ""); };
      draw(8); h.addEventListener("click", (e) => { if (e.target.closest("[data-sk-all]")) { draw(cards.length); const a = h.querySelectorAll("a")[8]; if (a) a.focus({ preventScroll: true }); } });
      h.addEventListener("click", (e) => { const a = e.target.closest("[data-sk-go]"); if (a) { const id = a.dataset.skGo; S.store.set(ACTIVE, id); if (ROOT && ROOT.isConnected) { openProj(id); return; } /* the link has already opened the page: the project goes in there */ loaded = false; P = fresh(); } });
      const f = $("[data-sk-fresh]", root); if (f) f.addEventListener("click", () => { S.store.del(ACTIVE); if (ROOT && ROOT.isConnected) { newProj(); return; } P = fresh(); loaded = true; }); },
    clear(who) { P = fresh(); att = []; point = null; cards = []; [OK, ACTIVE, COUNT].forEach((k) => S.store.del(k)); return DB.clear(who).catch(() => {}); },
    isAsk, guess,
  };
})();
