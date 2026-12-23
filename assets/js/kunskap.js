/* RumIQ:s kunskapsbank för chatten (Fråga RumIQ och stylisten, grundaren 18 dec: "som i Skål & Co och Tufsa").
   Två delar: sajten själv (verktyg, abonnemang, frakt, konto) och inredning (material, skötsel, ljus, färg, mått).
   Allt om sajten läses ur RQ_CONFIG, så siffrorna aldrig skrivs för hand. RQ.kbAnswer(text) ger den bästa träffen
   eller null. Svaren är regler och fakta, inte en AI-tjänst; när en riktig AI-chatt kopplas in (studio-server.md)
   blir det här både dess fakta och dess reserv. */
(function () {
  const RQ = window.RQ;
  const C = () => window.RQ_CONFIG || {};
  const ST = () => ({ freeImages: 10, plusImages: 100, plusPrice: 99, proPrice: 499, dailyPro: 100, ...(C().studio || {}) });
  const D = () => ({ minDays: 2, maxDays: 5, openPurchaseDays: 30, withdrawalDays: 14, ...(C().delivery || {}) });
  const pct = (x) => Math.round(x * 100) + " %";
  const perPic = (price, n) => (price / n).toLocaleString("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr";

  /* sajten: k = nycklar (ordets början), need = grupper där minst en nyckel i varje grupp måste finnas, a = svaret, go = sidan */
  const SITE = [
    { id: "mitt-rum", k: ["mitt rum", "se i mitt rum", "prova i mitt rum", "ladda upp", "foto av mitt rum", "bild på mitt rum", "se produkten hemma", "se hur det ser ut"],
      a: () => ["I Mitt rum ser du produkterna i ditt eget rum innan du köper. Ta ett foto eller välj ett exempelrum, så står sakerna i bilden direkt, i rätt storlek. Du kan flytta dem och köpa allt med en knapp.", "Det är gratis och du behöver inget konto. Fotot stannar i din webbläsare. Konto behövs först när du vill skapa en AI-bild."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "ai-bild", k: ["ai-bild", "ai bild", "ai-bilder", "verklighetstrogen", "skapa bilden", "riktig bild", "fotorealistisk"],
      a: () => [`En AI-bild gör ditt rum med produkterna till en verklighetstrogen bild med ljus och skuggor. Du pekar ut var sakerna ska stå i Mitt rum och trycker på Skapa bilden. Med ett gratis konto får du ${ST().freeImages} AI-bilder i månaden.`, "Bilden är en illustration, så storlek och färg kan skilja sig lite från den riktiga produkten. Ett försök som misslyckas räknas inte."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "skapa", sure: ["skapa fritt", "måla om huset i bild", "se huset i en annan färg", "bild på mitt hus", "bild av mitt hus", "bild på min trädgård", "bild av min trädgård", "göra om trädgården i en bild"], k: ["skapa fritt", "bildchatt", "generera", "foto av huset", "fasad i bild", "rita om", "före och efter"],
      a: () => [`I Skapa fritt lägger du in ett foto av rummet, huset, trädgården eller altanen och skriver vad du vill ändra. Du får en bild tillbaka, och kan bygga vidare på den, jämföra före och efter, ladda ner och dela.`, `Med ett gratis konto kan ${ST().createFree} av månadens ${ST().freeImages} bilder göras där. Med Studio Plus eller Studio Pro kan du använda alla. Frågor är gratis, bara bilder räknas.`],
      go: ["skapa", "Öppna Skapa fritt"] },
    { id: "abonnemang", k: ["abonnemang", "studio plus", "studio pro", "prenumer", "månadskostnad", "subscription", "plus eller pro", "plus och pro", "pro och plus"],
      a: () => { const s = ST(); return [`Gratis: ${s.freeImages} AI-bilder i månaden med konto. Studio Plus: ${s.plusPrice} kr i månaden för ${s.plusImages} bilder, ungefär ${perPic(s.plusPrice, s.plusImages)} per bild, och du kan prova väggfärg, golv, ljus och stil. Studio Pro: ${s.proPrice} kr i månaden utan månadsgräns, upp till ${s.dailyPro} bilder per dygn.`, "Plus passar när du inreder ett rum i taget, Pro när du gör om hela hemmet eller jobbar med inredning. Ingen bindningstid, och du har 14 dagars ångerrätt."]; },
      go: ["studio-plus", "Jämför abonnemangen"] },
    { id: "saga-upp", need: [["säga", "säg", "säger", "sägs", "avsluta", "avbryt", "cancel", "uppsägning", "sluta"], ["abonnemang", "plus", "pro", "prenumer", "subscription", "uppsägning"]], k: ["säga upp", "säger", "säga", "sägs", "avsluta", "avbryt", "uppsägning", "abonnemang", "upp", "cancel subscription"],
      a: () => ["Du säger upp under Min profil, med ett klick. Abonnemanget gäller perioden ut, och bilderna du har gjort finns kvar. Det finns ingen bindningstid."],
      go: ["mitt-hem", "Min profil"] },
    { id: "svep", sure: ["vilken stil har jag", "vad har jag för stil", "vad är min stil", "hitta min stil"], k: ["svep", "swipe", "hitta min stil", "vilken stil har jag", "min stil", "stilprofil", "stiltest"],
      a: () => ["I Svep ser du ett kort i taget och sveper åt höger på det du gillar. Efter en stund vet vi vilken stil du har, och du får förslag som passar den. Det tar ungefär en minut.", "Bor ni flera? Med Svep tillsammans sveper 2 till 6 personer var för sig, och ni ser vad alla gillade."],
      go: ["svep", "Öppna Svep"] },
    { id: "svep-ihop", k: ["svep tillsammans", "tillsammans", "min partner", "sambo", "vi är oense", "oense", "bestämma tillsammans", "flera personer", "familjen tycker"],
      need: [["tillsammans", "partner", "sambo", "oense", "flera personer", "familjen", "vi tycker", "min fru", "min man", "pojkvän", "flickvän"], ["svep", "välja", "bestämma", "stil", "tycker", "oense", "inred", "gillar"]],
      a: () => ["Svep tillsammans är gjort för det. Du skickar en länk, var och en sveper på sin telefon, och sedan ser ni det ni båda gillar och var ni tycker olika. Det fungerar för 2 till 6 personer."],
      go: ["svep-ihop", "Svep tillsammans"] },
    { id: "hitta-ratt", k: ["hitta rätt", "presentguide", "present till", "vad ska jag köpa", "tips på present", "julklapp", "inflyttningspresent", "värdinnepresent"],
      a: () => ["Hitta rätt ställer några enkla frågor, om rummet, vad du behöver och din budget, och ger förslag ur sortimentet. Där finns också presentguiden för inflyttning, födelsedag, jul eller ett tack."],
      go: ["hitta-ratt", "Öppna Hitta rätt"] },
    { id: "looks", k: ["looks", "färdig look", "färdiga rum", "moodboard", "hela looken", "komplett rum", "rumsförslag"],
      a: () => [`Looks är färdiga rum där sakerna redan passar ihop. Lägger du hela looken i varukorgen får du ${pct(C().lookDiscount || 0.1)} rabatt på den.`],
      go: ["looks", "Se Looks"] },
    { id: "rabatt", k: ["rabatt", "rabattkod", "kampanj", "erbjudande", "billigare om", "mängdrabatt", "discount", "sale"],
      a: () => { const sb = C().svepBundle; return [`Det finns två sätt: köp en hel look och få ${pct(C().lookDiscount || 0.1)} på den, eller spara saker i Svep och köp minst ${sb ? sb.min : 3} av dem tillsammans för ${pct(sb ? sb.rate : 0.1)} lägre pris.`, "Rabatterna räknas av i varukorgen, du behöver ingen kod."]; },
      go: ["looks", "Se Looks"] },
    { id: "stylisten", k: ["stylisten", "vad kan du", "vad kan jag fråga", "hur fungerar chatten", "vem svarar", "fråga rumiq"],
      a: () => ["Jag svarar på frågor om inredning, som material, ljus, färger, mått och skötsel, och om allt på RumIQ: verktygen, abonnemangen, frakt och returer. När det passar visar jag produkter ur sortimentet.", "Svaren kommer ur RumIQs egen kunskapsbank, inte från en AI-tjänst. Är du osäker på något om en viss produkt, kontrollera produktsidan."] },
    { id: "profil", k: ["min profil", "mitt konto", "skapa konto", "logga in", "inloggning", "registrera", "account", "sign in", "glömt lösenord"],
      a: () => ["Du loggar in med Google eller med e-post och lösenord. Under Min profil samlas allt: dina rum och bilder, det du sparat, din stil, abonnemanget, beställningar och dina uppgifter.", "Kontot är gratis och behövs för AI-bilder, för att spara rum och för Svep tillsammans."],
      go: ["mitt-hem", "Min profil"] },
    { id: "ta-bort-konto", k: ["ta bort", "tar bort", "radera", "konto", "mitt konto", "uppgifter", "gdpr", "delete account", "bort"],
      need: [["bort", "radera", "delete", "gdpr", "avsluta"], ["konto", "uppgifter", "account", "data", "gdpr"]],
      a: () => ["Under Min profil, Inställningar, finns Ta bort konto och sparad data. Det går inte att ångra, och allt du sparat försvinner."],
      go: ["mitt-hem", "Min profil"] },
    { id: "foto-integritet", k: ["mitt foto", "fotot", "fotot av", "händer med", "bilden av mitt rum", "integritet", "sparas bilden", "vem ser", "privat", "privacy"],
      need: [["foto", "bild", "integritet", "privat", "privacy", "data"], ["sparas", "ser", "skickas", "händer", "integritet", "privat", "privacy", "säkert", "raderas"]],
      a: () => ["Fotot stannar i din webbläsare medan du ställer in produkterna. Först när du själv godkänner en AI-bild skickas fotot till vår server, och där raderas det efter 30 dagar. Ingen annan ser dina rum."],
      go: ["juridik-integritet", "Integritetspolicy"] },
    { id: "app", k: ["appen", "app store", "google play", "ladda ner", "hemskärm", "installera appen", "download"],
      a: () => ["RumIQ fungerar som en app utan att du laddar ner något. Öppna sajten i telefonens webbläsare och välj Lägg till på hemskärmen, så får du en egen ikon."],
      go: ["app", "RumIQ som app"] },
    { id: "oppet-kop", k: ["öppet köp", "ångerrätt", "ångra köpet", "lämna tillbaka", "byta tillbaka"],
      a: () => [`${D().openPurchaseDays} dagars öppet köp från att du tog emot varan. Lagen ger alltid ${D().withdrawalDays} dagars ångerrätt. ${D().returnText || ""}`.trim()],
      go: ["returer", "Returer & återbetalning"] },
    { id: "leveranstid", k: ["leveranstid", "hur lång tid", "när kommer", "hur snabbt", "levereras när", "delivery time"],
      need: [["lång tid", "leveranstid", "när kommer", "snabbt", "levereras", "delivery"], ["leverans", "kommer", "paket", "levereras", "frakt", "delivery", "beställning"]],
      a: () => { const d = D(); return [`Målet är ${d.minDays}–${d.maxDays} arbetsdagar. Beställer du före klockan ${d.cutoffHour || 14} en vardag räknas dagen med. Varje produktsida visar vilka datum paketet beräknas komma.`, RQ.delivery ? RQ.delivery.today() : ""].filter(Boolean); },
      go: ["frakt", "Frakt & leverans"] },
    { id: "spara-paket", sure: ["var är mitt paket", "var är min beställning", "var är min order", "när kommer mitt paket", "spåra", "paketet har inte kommit", "har inte fått mitt paket"], k: ["spåra", "spårning", "orderstatus", "tracking"],
      a: () => ["Öppna länken i din orderbekräftelse. Där ser du var paketet är, och du får ett mejl när det har skickats.", "Hittar du inte mejlet, titta i skräpposten eller skriv till oss med ordernumret, så hjälper vi dig."],
      go: ["spara-order", "Spåra min beställning"] },
    { id: "oppettider", sure: ["öppna på helgen", "öppettider", "har ni öppet", "är ni öppna", "när har ni öppet"], k: ["öppettider", "helgen", "opening hours"],
      a: () => [`Sajten är öppen dygnet runt. Kundservice når du på ${(C().company || {}).email || "support@rumiq.se"}, och vi svarar så snart vi kan.`, "RumIQ finns bara på nätet, så det finns ingen fysisk butik att besöka."],
      go: ["kontakt", "Kontakt"] },
    { id: "fri-frakt", k: ["fri frakt", "gratis frakt", "fraktfritt", "free shipping"],
      a: () => [C().freeShippingFrom ? `Handlar du för ${C().freeShippingFrom} kr eller mer är frakten till ombud och paketskåp fri. Varukorgen visar hur mycket som är kvar.` : "Fraktkostnaden ser du i kassan innan du betalar."],
      go: ["frakt", "Frakt & leverans"] },
    { id: "exempel", k: ["exempelprodukt", "märkta exempel", "går det att köpa", "kan man köpa", "är butiken öppen", "när öppnar", "förhandsversion", "testläge"],
      need: [["exempelprodukt", "köpa", "öppen", "öppnar", "förhandsversion", "testläge"], ["produkt", "butik", "köpa", "öppnar", "öppen", "förhandsversion", "testläge", "exempelprodukt"]],
      a: () => ["RumIQ öppnar snart. Produkter märkta Exempel visar hur butiken kommer att se ut, men går inte att köpa än, och kassan är i testläge. Skriv upp dig på nyhetsbrevet, så hör vi av oss när butiken öppnar."],
      go: ["om", "Om RumIQ"] },
    { id: "kontakt", k: ["kontakta", "mejla", "e-post till er", "telefonnummer", "prata med en människa", "support", "kundtjänst"],
      a: () => [`Skriv till ${(C().company || {}).email || "support@rumiq.se"} så svarar vi så snart vi kan. Har du en beställning, skicka med ordernumret.`],
      go: ["kontakt", "Kontakt"] },
    { id: "nyhetsbrev", k: ["nyhetsbrev", "newsletter", "prenumerera på", "få mejl"],
      a: () => ["Nyhetsbrevet hittar du längst ner på varje sida. Där får du nyheter, inspiration och besked när butiken öppnar. Du kan avsluta när du vill."] },
    { id: "3d", k: ["3d", "vrida på", "snurra", "från alla håll"],
      a: () => [Object.keys(RQ.MODELS || {}).length ? "På produktsidan kan du öppna 3D och vrida produkten åt alla håll, när det finns en 3D-modell för den. Vill du se den i ditt rum, tryck på Prova i Mitt rum." : "Vi visar inte produkterna i 3D just nu. Vill du se hur en sak passar hemma, tryck på Prova i Mitt rum på produktsidan. Då ställs den in i ett exempelrum eller i en bild av ditt eget rum."] },
    { id: "om", k: ["vem är rumiq", "om rumiq", "vilka är ni", "svenskt företag", "var finns ni", "about rumiq"],
      a: () => ["RumIQ är en skandinavisk webbutik för hemmet. Ett noga utvalt sortiment, inspiration för varje rum och verktyg som låter dig se produkterna hemma hos dig innan du köper."],
      go: ["om", "Om RumIQ"] },
    { id: "kvalitet", k: ["kvalitet", "håller det", "hållbara produkter", "var tillverkas", "tillverkade", "ursprung", "made in"],
      need: [["kvalitet", "håller", "hållbar", "tillverk", "ursprung", "made"], ["produkt", "era", "ni", "sakerna", "varorna", "rumiq", "kvalitet"]],
      a: () => ["Vi väljer färre saker som ska hålla länge: naturliga material som linne, ull, ek, stengods och mässing. Var en produkt är tillverkad och vad den är gjord av står på produktsidan när produkten är verifierad."],
      go: ["om", "Om RumIQ"] },
  ];

  /* inredning: fylls på av RQ.KB_INREDNING längre ner */
  const norm = (s) => " " + String(s || "").toLowerCase().replace(/[‐-―]/g, "-").replace(/[.,!?;:()"'´`’]/g, " ").replace(/\s+/g, " ").trim() + " ";
  /* 2: the key is the word or its start; 1: only inside a joined word ("kudde" in "huvudkudde"); 0: not there */
  /* a room named is the setting, the thing asked about weighs more: "färgtemperatur i sovrummet" is about the light */
  const ROOM = /^(sovrum|vardagsrum|kök|hall|badrum|balkong|barnrum|matplats|hem|rum)/;
  const fold = (w) => w.replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e");
  const hit = (t, words, key) => {
    if (key.includes(" ")) return t.includes(" " + key) ? 2 : 0;
    if (key.length <= 3) return words.includes(key) ? 1 : 0;
    if (words.some((w) => w.startsWith(key))) return 2;
    return key.length >= 5 && words.some((w) => w.includes(key)) ? 1 : 0;
  };
  const scoreOf = (e, t, words) => {
    /* a need is met by a word or the start of one, not by a piece inside another word ("temperatur" in "färgtemperatur") */
    const met = (k) => (k.includes(" ") ? t.includes(" " + k) : k.length <= 3 ? words.includes(k) : words.some((w) => w.startsWith(k)));
    if (e.sure && e.sure.some((k) => t.includes(" " + k))) return 20; /* the customer's own words for exactly this */
    if (e.need && !e.need.every((g) => g.some(met))) return 0;
    /* each word of the question counts once: "sovrum" and "sovrummet" both in "sovrummet" is one hit */
    let s = 0; const used = new Set(), head = e.id.split("-")[0];
    e.k.forEach((k) => { const h = hit(t, words, k); if (!h) return;
      if (!k.includes(" ")) { const w = words.find((x) => x === k || x.startsWith(k) || (k.length >= 5 && x.includes(k))); if (used.has(w)) return; used.add(w); }
      s += h === 2 && (k.includes(" ") || k.length >= 4) && (!ROOM.test(k) || fold(k).startsWith(head)) ? 2 : 1; });
    if (!s) return 0;
    if (head.length >= 4 && words.some((w) => fold(w).startsWith(head))) s += 0.5; /* a tie goes to the topic named: "hallen" asks about the hall, not about storage in general */
    return e.need ? s + 2 : s; /* a topic that needs two things named together is the more precise answer */
  };
  RQ.KB = SITE.map((e) => ({ ...e, site: true }));
  RQ.kbAdd = (list) => { (list || []).forEach((e) => { if (e && e.id && Array.isArray(e.k) && !RQ.KB.some((x) => x.id === e.id)) RQ.KB.push(e); }); };
  /* the best entry for a question: { e, score, strong, text, go, cats } or null. strong: two keys, or the topic's two ideas together */
  RQ.kbAnswer = (text) => {
    const t = norm(text), words = t.trim().split(" ");
    let best = null;
    RQ.KB.forEach((e) => { const s = scoreOf(e, t, words); if (s && (!best || s > best.score)) best = { e, score: s }; });
    if (!best) return null;
    const e = best.e, a = typeof e.a === "function" ? e.a() : e.a;
    return { e, score: best.score, strong: best.score >= 3, sure: best.score >= 20, text: a, go: e.go ? { route: e.go[0], label: e.go[1] } : null, cats: e.cats || [] };
  };
  /* what the chat may say about itself and the shop, for a future AI chat's system prompt (studio-server.md) */
  RQ.kbFacts = () => SITE.map((e) => (typeof e.a === "function" ? e.a() : e.a).join(" ")).join("\n");
  /* what the real AI chat knows (stylist-chat, when it is switched on): written to assets/chat-kb.json by the full build,
     and read by the server from the shop's own address, never sent by the browser */
  RQ.chatKb = () => ({
    built: new Date().toISOString().slice(0, 10),
    facts: RQ.kbFacts(),
    advice: RQ.KB.filter((e) => !e.site).map((e) => ({ id: e.id, a: (typeof e.a === "function" ? e.a() : e.a).join(" ") })),
    products: RQ.PRODUCTS.map((p) => ({ handle: p.handle, name: p.name, price: p.price, cat: p.cat, rooms: p.rooms || [], material: p.material || "", styles: p.styles || [], short: p.short || "" })),
    routes: RQ.KB.filter((e) => e.go).map((e) => ({ route: e.go[0], label: e.go[1] })).filter((r, i, l) => l.findIndex((x) => x.route === r.route) === i),
  });
})();
