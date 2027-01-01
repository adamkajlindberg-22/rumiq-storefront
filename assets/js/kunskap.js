/* RumIQ:s kunskapsbank för chatten (Fråga RumIQ och stylisten, grundaren 18 dec: "som i Skål & Co och Tufsa").
   Två delar: sajten själv (verktyg, abonnemang, frakt, konto) och inredning (material, skötsel, ljus, färg, mått).
   Allt om sajten läses ur RQ_CONFIG, så siffrorna aldrig skrivs för hand. RQ.kbAnswer(text) ger den bästa träffen
   eller null. Svaren är regler och fakta, inte en AI-tjänst; när en riktig AI-chatt kopplas in (studio-server.md)
   blir det här både dess fakta och dess reserv. */
(function () {
  const RQ = window.RQ;
  const C = () => window.RQ_CONFIG || {};
  /* the welcome offer, in the words that are true today; "" when there is none to promise (config.js RQ_OFFER) */
  const signUp = () => { const o = window.RQ_OFFER(); return o ? `Skriver du upp dig för vårt mejl får du ${o}.` : ""; };
  const ST = () => ({ freeImages: 10, plusImages: 50, plusPrice: 99, proPrice: 499, dailyPro: 100, ...(C().studio || {}) });
  const D = () => ({ minDays: 2, maxDays: 5, openPurchaseDays: 30, withdrawalDays: 14, ...(C().delivery || {}) });
  const pct = (x) => Math.round(x * 100) + " %";
  const perPic = (price, n) => (price / n).toLocaleString("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr";

  /* sajten: k = nycklar (ordets början), need = grupper där minst en nyckel i varje grupp måste finnas, a = svaret, go = sidan */
  /* products whose own texts say a thing (dimmable, blackout …), and their names in a row */
  const withWord = (re) => RQ.PRODUCTS.filter((p) => re.test(RQ.shop.searchText(p) + " " + (p.use || []).join(" ").toLowerCase())).slice(0, 3);
  const names = (l) => { const n = l.map((p) => p.name); return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " och " + n[n.length - 1]; };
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
    { id: "mala", sure: ["måla väggen", "måla om väggen", "prova väggfärg", "prova färg på väggen", "se färgen på väggen", "se väggen i en annan färg", "ny färg på väggen", "paint the wall", "wall colour in my room", "try a wall colour"], k: ["väggfärg i bild", "prova kulör", "se färgen hemma", "fondvägg i bild"],
      a: () => ["I Måla väggen ser du en ny färg på väggen direkt. Lägg in ett foto eller ta ett exempelrum, välj bland 24 färger eller din egen, och håll ner knappen för att se rummet som det var.", "Det är gratis, utan konto, och fotot stannar i din webbläsare. När du är nöjd kan du ställa in saker i det nymålade rummet. Skärmar visar färg olika, så ta hem ett prov innan du målar."],
      go: ["mala-vaggen", "Öppna Måla väggen"] },
    { id: "tavelvaggen", sure: ["verktyget tavelväggen", "planera tavelväggen", "planera en tavelvägg", "planera tavlorna", "mått för spikarna", "var ska spikarna sitta", "var ska spiken sitta", "mina bilder i ram", "egna bilder i ram", "egna foton i ram", "egna foton på väggen", "se tavlan på väggen", "gallery wall planner", "plan a gallery wall", "my photos in frames"], k: ["fotovägg", "bilder i ram", "planera tavlor", "familjebilder", "spikarna"],
      a: () => ["I Tavelväggen ser du dina egna bilder, eller våra affischer, i ram på väggen i rätt storlek. Välj soffan, en tom vägg eller ett eget foto, fyll i ett mått och välj en av åtta upphängningar.", "Du får mått för varje spik: hur långt från mitten och hur högt upp. Det är gratis, utan konto, och bilderna stannar i din webbläsare."],
      go: ["tavelvaggen", "Öppna Tavelväggen"] },
    { id: "matthjalpen", sure: ["måtthjälpen", "hjälp med mått", "räkna ut storlek", "size guide", "size helper"], k: ["rätt storlek", "rätt mått", "måttguide"],
      a: () => ["I Måtthjälpen fyller du i måtten på soffan, bordet, sängen eller fönstret. Då ser du rätt storlek på matta, gardiner, tavla eller duk i en ritning, och vilka av våra saker som passar."],
      go: ["matthjalpen", "Öppna Måtthjälpen"] },
    { id: "abonnemang", re: [/ (ingår|får jag|innehåller).* (pro|plus) /, / (pro|plus) .*(ingår|innehåller|kostar) /, / skillnad.* (pro|plus) /], k: ["abonnemang", "studio plus", "studio pro", "prenumer", "månadskostnad", "subscription", "plus eller pro", "plus och pro", "pro och plus"],
      a: () => { const s = ST(); return [`Gratis: ${s.freeImages} AI-bilder i månaden med konto. Studio Plus: ${s.plusPrice} kr i månaden för ${s.plusImages} bilder, ungefär ${perPic(s.plusPrice, s.plusImages)} per bild, och du kan prova väggfärg, golv, ljus och stil. Studio Pro: ${s.proPrice} kr i månaden utan månadsgräns, upp till ${s.dailyPro} bilder per dygn.`, "Plus passar när du inreder ett rum i taget, Pro när du gör om hela hemmet eller jobbar med inredning. Ingen bindningstid, och du har 14 dagars ångerrätt."]; },
      go: ["studio-plus", "Jämför abonnemangen"] },
    { id: "saga-upp", re: [/ (how|can) .*(cancel|end) .*(plan|subscription|plus|pro)/, / how do i cancel /, / säger jag upp /, / (säga|sägs?) upp /, / (avsluta|avslutar|avbryta|avbryter)( jag)? (mitt |min )?(abonnemang|prenumeration|studio|plus|pro)/, / bindningstid/], need: [["säga", "säg", "säger", "sägs", "avsluta", "avbryt", "cancel", "uppsägning", "sluta"], ["abonnemang", "plus", "pro", "prenumer", "subscription", "uppsägning"]], k: ["säga upp", "säger", "säga", "sägs", "avsluta", "avbryt", "uppsägning", "abonnemang", "upp", "cancel subscription"],
      a: () => ["Du säger upp under Min profil, med ett klick. Abonnemanget gäller perioden ut, och bilderna du har gjort finns kvar. Det finns ingen bindningstid."],
      go: ["mitt-hem", "Min profil"] },
    { id: "svep", re: [/ (vet inte|ingen aning) .*(vill ha|gillar|stil|börja)/], sure: ["vilken stil har jag", "vad har jag för stil", "vad är min stil", "hitta min stil"], k: ["svep", "swipe", "hitta min stil", "vilken stil har jag", "min stil", "stilprofil", "stiltest"],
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
    { id: "profil", re: [/ (log|sign) in /, / (loggar jag in|logga in|inloggning|skapar jag( ett)? konto|skapa( ett)? konto|registrera)/, / min profil /], k: ["min profil", "mitt konto", "skapa konto", "logga in", "inloggning", "registrera", "account", "sign in", "glömt lösenord"],
      a: () => ["Du loggar in med Google eller med e-post och lösenord. Under Min profil samlas allt: dina rum och bilder, det du sparat, din stil, abonnemanget, beställningar och dina uppgifter.", "Kontot är gratis och behövs för AI-bilder, för Svep tillsammans och för att ha dina rum på alla dina enheter."],
      go: ["mitt-hem", "Min profil"] },
    { id: "ta-bort-konto", k: ["ta bort", "tar bort", "radera", "konto", "mitt konto", "uppgifter", "gdpr", "delete account", "bort"],
      need: [["bort", "radera", "delete", "gdpr", "avsluta"], ["konto", "uppgifter", "account", "data", "gdpr"]],
      a: () => ["Under Min profil, Inställningar, finns Ta bort konto och sparad data. Det går inte att ångra, och allt du sparat försvinner."],
      go: ["mitt-hem", "Min profil"] },
    { id: "foto-integritet", re: [/ (ser|kan) (andra|någon|ni) (se )?(mina|mitt) /, / (my|the) (photo|photos|pictures) .*(safe|stored|private|saved)/, / (sparar|sparas|raderas|raderar|delar|säljer) .*(foto|bild)/, / (foto|foton|fotona|bild|bilder|bilderna) .*(sparas|raderas|privat|säkra|säkert)/, / händer med (mitt|mina|min) (foto|foton|bild|bilder)/], k: ["mitt foto", "fotot", "fotot av", "händer med", "bilden av mitt rum", "integritet", "sparas bilden", "vem ser", "privat", "privacy"],
      need: [["foto", "bild", "integritet", "privat", "privacy", "data"], ["sparas", "ser", "skickas", "händer", "integritet", "privat", "privacy", "säkert", "raderas"]],
      a: () => ["Fotot stannar i din webbläsare medan du ställer in produkterna. Först när du själv godkänner en AI-bild skickas fotot till vår server, och där raderas det efter 30 dagar. Sparar du AI-bilden finns bilden före kvar bredvid den, privat i ditt konto, tills du tar bort den. Ingen annan ser dina rum."],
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
    { id: "oppettider", re: [/ (har ni|när har ni|är ni) (öppet|öppna)( |$)(?!köp)/], sure: ["öppna på helgen", "öppettider"], k: ["öppettider", "helgen", "opening hours"],
      a: () => [`Sajten är öppen dygnet runt. Kundservice når du på ${(C().company || {}).email || "support@rumiq.se"}, och vi svarar så snart vi kan.`, "RumIQ finns bara på nätet, så det finns ingen fysisk butik att besöka."],
      go: ["kontakt", "Kontakt"] },
    { id: "fri-frakt", k: ["fri frakt", "gratis frakt", "fraktfritt", "free shipping"],
      a: () => [C().freeShippingFrom ? `Handlar du för ${C().freeShippingFrom} kr eller mer är frakten till ombud och paketskåp fri. Varukorgen visar hur mycket som är kvar.` : "Fraktkostnaden ser du i kassan innan du betalar."],
      go: ["frakt", "Frakt & leverans"] },
    { id: "exempel", k: ["exempelprodukt", "märkta exempel", "går det att köpa", "kan man köpa", "är butiken öppen", "när öppnar", "förhandsversion", "testläge"],
      need: [["exempelprodukt", "köpa", "öppen", "öppnar", "förhandsversion", "testläge"], ["produkt", "butik", "köpa", "öppnar", "öppen", "förhandsversion", "testläge", "exempelprodukt"]],
      a: () => [window.RQ_WHEN("RumIQ öppnar snart. Produkter märkta Exempel visar hur butiken kommer att se ut, men går inte att köpa än, och kassan är i testläge. Skriv upp dig på nyhetsbrevet, så hör vi av oss när butiken öppnar.", "Ja, butiken är öppen dygnet runt. Lägg det du vill ha i varukorgen och betala i Shopifys säkra kassa.")],
      go: window.RQ_WHEN(["om", "Om RumIQ"], ["butik", "Se alla produkter"]) },
    { id: "kontakt", k: ["kontakta", "mejla", "e-post till er", "telefonnummer", "prata med en människa", "support", "kundtjänst"],
      a: () => [`Skriv till ${(C().company || {}).email || "support@rumiq.se"} så svarar vi så snart vi kan. Har du en beställning, skicka med ordernumret.`],
      go: ["kontakt", "Kontakt"] },
    { id: "nyhetsbrev", k: ["nyhetsbrev", "newsletter", "prenumerera på", "få mejl"],
      a: () => ["Nyhetsbrevet hittar du längst ner på varje sida. " + window.RQ_WHEN("Där får du nyheter, inspiration och besked när butiken öppnar.", "Där får du nyheter och inspiration ibland.") + " Du kan avsluta när du vill."] },
    { id: "3d", k: ["3d", "vrida på", "snurra", "från alla håll"],
      a: () => [Object.keys(RQ.MODELS || {}).length ? "På produktsidan kan du öppna 3D och vrida produkten åt alla håll, när det finns en 3D-modell för den. Vill du se den i ditt rum, tryck på Prova i Mitt rum." : "Vi visar inte produkterna i 3D just nu. Vill du se hur en sak passar hemma, tryck på Prova i Mitt rum på produktsidan. Då ställs den in i ett exempelrum eller i en bild av ditt eget rum."] },
    { id: "om", k: ["vem är rumiq", "om rumiq", "vilka är ni", "svenskt företag", "var finns ni", "about rumiq"],
      a: () => ["RumIQ är en skandinavisk webbutik för hemmet. Ett noga utvalt sortiment, inspiration för varje rum och verktyg som låter dig se produkterna hemma hos dig innan du köper."],
      go: ["om", "Om RumIQ"] },
    { id: "kvalitet", k: ["kvalitet", "håller det", "hållbara produkter", "var tillverkas", "tillverkade", "ursprung", "made in"],
      need: [["kvalitet", "håller", "hållbar", "tillverk", "ursprung", "made"], ["produkt", "era", "ni", "sakerna", "varorna", "rumiq", "kvalitet"]],
      a: () => ["Vi väljer färre saker som ska hålla länge: naturliga material som linne, ull, ek, stengods och mässing. Var en produkt är tillverkad och vad den är gjord av står på produktsidan när produkten är verifierad."],
      go: ["om", "Om RumIQ"] },
    /* frågor som kunder ställer om sajten (genomgången 24 dec): hela frågan känns igen, så att ett enda ord i den inte styr svaret */
    { id: "bilder-antal", re: [/ (prova|testa) (det )?gratis /, / how many (ai )?(pictures|images)/, / (hur många|antal) .*(ai-bild|bild|bilder|försök).*(får|har|kan|ingår|gratis|kvar|månad)/, / (bilder|försök) .*(kvar|gratis) /, / är (ai-bilderna|bilderna|det) gratis /, / kostar (en|det att (göra|skapa) en) (ai-)?bild/], k: [],
      a: () => { const s = ST(); return [`Med ett gratis konto får du ${s.freeImages} AI-bilder i månaden, och ${s.createFree || 3} av dem kan du göra i Skapa fritt. Studio Plus ger ${s.plusImages} bilder i månaden och Studio Pro har ingen månadsgräns.`, "Hur många du har kvar ser du i Min profil och där du skapar bilden. Att ställa ut saker i Mitt rum utan AI är alltid gratis."]; },
      go: ["studio-plus", "Jämför abonnemangen"] },
    { id: "bild-fel", re: [/ (bild|bilden|bilder|bilderna) .*(konstig|konstiga|fel|dålig|dåliga|inte bra|ful|misslyck|suddig)/, / (konstig|dålig|misslyckad|suddig) (ai-)?bild/], k: [],
      a: () => ["Ett försök som inte ger någon bild räknas inte. Har bilden blivit fel finns en knapp under den som ger dig försöket tillbaka, några gånger i månaden.", "Bäst blir det med ett foto i dagsljus där hela rummet syns, och en ändring i taget. Skriv gärna färg och material, till exempel \"måla väggarna salviagröna\"."] },
    { id: "bild-ladda-ner", re: [/ (ladda ner|spara ner|spara|skriva ut|dela|skicka) .*(bild|bilden|bilder|bilderna|resultatet)( |$)/, / (bilden|bilderna) .*(ladda ner|dela|skicka)/], k: [],
      a: () => ["Ja. Under varje bild finns knappar för att ladda ner och dela. Bilderna är märkta som gjorda med AI, och i Skapa fritt kan du också ladda ner före och efter i samma bild."],
      go: ["skapa", "Öppna Skapa fritt"] },
    { id: "bilder-slut", re: [/ (bilder|bilderna|försöken) .*(tar|tagit) slut/, / (köpa|få) (fler|extra) (ai-)?bilder/], k: [],
      a: () => { const s = ST(); return [`Du får nya bilder när en ny månad börjar. Vill du fortsätta direkt ger Studio Plus ${s.plusImages} bilder i månaden för ${s.plusPrice} kr. Mitt rum utan AI fungerar alltid, hur mycket du vill.`]; },
      go: ["studio-plus", "Jämför abonnemangen"] },
    { id: "byta-plan", re: [/ (byta|byter|uppgradera|uppgraderar|gå över) .*(plus|pro|abonnemang)/], k: [],
      a: () => ["Du byter under Min profil, i fliken Abonnemang. Allt du har gjort och sparat finns kvar när du byter."],
      go: ["mitt-hem", "Min profil"] },
    { id: "plus-vart", re: [/ (värt|lönar) .*(plus|pro|abonnemang|pengarna)/, / (plus|pro) .*(värt|lönar) /], k: [],
      a: () => { const s = ST(); return [`Börja gratis med ${s.freeImages} bilder i månaden och känn efter. Plus passar när du inreder ett rum i taget och vill jämföra flera färger och stilar. Pro passar när du gör om hela hemmet eller arbetar med inredning.`, "Det finns ingen bindningstid, så du kan ha det en månad och sedan säga upp."]; },
      go: ["studio-plus", "Jämför abonnemangen"] },
    { id: "forsenad", re: [/ (paket|paketet|leverans|leveransen|beställning|beställningen) .*(försena|sen |inte kommit|dröjer|borta|försvunn)/], k: ["försenad", "försenat"],
      a: () => ["Kontrollera först spårningen med ordernumret och din e-post. Står paketet still eller har datumet passerat skriver du till oss med ordernumret, så tar vi det med fraktbolaget åt dig."],
      go: ["spara-order", "Spåra min beställning"] },
    { id: "fel-vara", re: [/ (fel|trasig|skadad|sprucken|defekt) (vara|varan|produkt|storlek|färg|sak)/, / (varan|paketet|den|lampan|vasen|mattan) (är|var|kom|har gått) (trasig|sönder|skadad|sprucken|defekt)/, / (saknas|fattas) .*(paket|beställning|leverans)/], k: ["trasig", "sönder", "skadad"],
      a: () => ["Vad tråkigt. Skriv till oss med ordernumret och gärna en bild, så löser vi det. Du har rätt att reklamera fel i tre år."],
      go: ["kontakt", "Kontakta oss"] },
    { id: "elavfall", re: [/ (återvinn|återvinning|elavfall|elskrot|sopsortera)/, / (slänga|slänger|kasta|kastar|lämna in|lämnar in|bli av med) .*(lampa|lampor|glödlampa|batteri|elektronik|elpryl|laddare)/], k: ["elavfall", "återvinning"],
      a: () => ["Lampor, elprylar och batterier lämnar du på återvinningscentralen, inte i hushållssoporna. Köper du en ny elprodukt av oss får du lämna in en gammal av samma slag utan kostnad. Skriv till oss, så berättar vi var."],
      go: ["juridik-produktsakerhet", "Produktsäkerhet"] },
    { id: "tillganglighet", re: [/ (skärmläsare|synskadad|synnedsättning|blind|voiceover|talkback|tillgänglighetsanpass|wcag|screen reader)/, / (hemsidan|sajten|sidan) .*(tillgänglig|tangentbord)/], k: ["skärmläsare", "wcag"],
      a: () => ["Butiken går att använda med tangentbord och skärmläsare, tål att du förstorar texten och finns i ljust och mörkt läge. Fastnar du någonstans skriver du till oss, så hjälper vi dig."],
      go: ["juridik-tillganglighet", "Tillgänglighet"] },
    { id: "foretag", re: [/ (er|eran) adress /, / (organisationsnummer|orgnummer|org nr|företagsnamn|vilket företag)/], k: ["organisationsnummer"],
      a: () => ["Företagsnamn, organisationsnummer, adress och telefon står under Företagsinformation. Mejla gärna oss om du undrar något."],
      go: ["juridik-foretag", "Företagsinformation"] },
    { id: "inslaget", re: [/ (inslag|slå in|slår ni in|presentinslag|presentpapper|presentförpack|paketinslag)/], k: ["inslagen", "presentinslagning"],
      a: () => ["Presentinslagning har vi inte just nu. Vill du ge bort något utan att välja själv kan du ge ett presentkort med en egen hälsning."],
      go: ["presentkort", "Se presentkortet"] },
    { id: "hjalp", re: [/ vad heter du /, /^ (hej )?hej hej $/, /^ (hjälp|help|hjälp mig|support) $/], k: [],
      a: () => ["Självklart. Fråga mig om inredning, material, ljus, färg och mått, eller om något på RumIQ. Gäller det en beställning går det snabbast att skriva till kundservice."],
      go: ["kontakt", "Kundservice"] },
    { id: "utanfor", re: [/ (vädret|regn|klockan|matchen|lag vinner|skämt|politik|val(et)? 20|aktier|bitcoin|börsen|läxa|recept på) /], k: [],
      a: () => ["Det vet jag inte. Jag kan hem och inredning: material, ljus, färg, mått och allt som finns på RumIQ."] },
    { id: "bild-tid", re: [/ (hur lång tid|hur länge|hur snabbt) .*(bild|bilden|skapa)/], k: [],
      a: () => ["Det brukar ta 15 till 40 sekunder. Ha sidan öppen så länge."] },
    { id: "losenord", re: [/ (glömt|byta|byter|ändra|ändrar|återställ\S*|nytt) .*lösenord/, / lösenord\S* (fungerar|funkar) inte /], k: ["lösenord", "lösenordet", "password"],
      a: () => ["Välj Logga in med e-post och tryck på Glömt lösenordet?. Då får du ett mejl med en länk där du väljer ett nytt. Loggar du in med Google byter du lösenordet hos Google."],
      go: ["logga-in", "Till inloggningen"] },
    { id: "uppgifter", re: [/ (ändra|ändrar|byta|byter|uppdatera|uppdaterar) .*(adress|adressen|e-post|e-posten|mejl|mejladress|namn|telefon|telefonnummer|uppgifter)/], k: [],
      a: () => ["Adress, namn och telefon ändrar du under Min profil, i fliken Konto. Gäller det en beställning som redan är lagd skriver du till oss med ordernumret, så hjälper vi dig om den inte har skickats."],
      go: ["mitt-hem", "Min profil"] },
    { id: "mina-ordrar", re: [/ (var|hur) .*(ser|hittar) .*(beställning|beställningar|order|ordrar|köp|kvitto|kvittot)/, / (mina beställningar|mina ordrar|orderhistorik|kvitto|kvittot) /], k: [],
      a: () => [RQ.shop.live && RQ.shop.live() ? "Kvittot kommer i orderbekräftelsen via e-post. Alla dina beställningar når du från Spåra min beställning: logga in med e-postadressen du handlade med, så får du en kod i mejlen." : "Är du inloggad ser du dina beställningar under Min profil, i fliken Beställningar. Kvittot kommer i orderbekräftelsen via e-post. Som gäst följer du paketet med ordernumret och din e-post."],
      go: ["spara-order", "Spåra min beställning"] },
    { id: "avbestalla", re: [/ (avbeställ\S*|makulera\S*|avbryt\S* (min |en )?(beställning|order|köp))/, / (ändra|ändrar|byta|byter|lägga till) .*(beställning|beställningen|order|ordern) /, / (beställde|beställt|köpte|köpt) fel (storlek|färg|vara|sak|antal) /, / ångra(r)? .*(beställning|beställningen|order)/], k: ["avbeställa"],
      a: () => [`Skriv till oss med ordernumret innan beställningen har skickats, så ändrar eller avbryter vi den om det går. Har den redan skickats kan du använda Ångra avtalet här. Du har ${D().openPurchaseDays} dagars öppet köp.`],
      go: ["angra", "Ångra avtalet här"] },
    { id: "byta-vara", re: [/ byta .*(vara|färg|storlek|köpt|köpte|produkt)( |$)/, / byter .*(vara|varan)/], k: [],
      a: () => [`Ångra köpet av den vara du har och beställ den du vill ha i stället. Du har ${D().openPurchaseDays} dagars öppet köp från att du tog emot varan.`],
      go: ["returer", "Returer & återbetalning"] },
    { id: "frakt-pris", re: [/ (kostar|kostnad|pris) .*(hemleverans|frakt|frakten|leverans|ombud|paketskåp)/, / (hemleverans|ombud|paketskåp) /], k: ["hemleverans"],
      a: () => { const f = { pickup: 49, home: 89, ...(C().shipping || {}) }, free = C().freeShippingFrom || 799; return [`Hämta hos ombud eller i paketskåp kostar ${f.pickup} kr och hemleverans ${f.home} kr. Handlar du för ${free} kr eller mer är frakten till ombud och paketskåp fri.`, "Du ser alltid summan innan du betalar."]; },
      go: ["frakt", "Frakt & leverans"] },
    { id: "sakert", re: [/ (säkert|tryggt|lita på|bluff|seriös|seriösa|pålitlig|pålitliga|scam|legit) /], k: [],
      a: () => [`Betalningen sker i Shopifys kassa, och vi ser eller sparar aldrig dina kortuppgifter. Du har ${D().openPurchaseDays} dagars öppet köp och rätt att reklamera fel i tre år.`, window.RQ_WHEN("Vi säger också vad som är exempel och vad som är gjort med AI, så att du vet vad du ser.", "Vi säger också vad som är gjort med AI, så att du vet vad du ser.")],
      go: ["juridik-sakerhet", "Så skyddar vi dig"] },
    { id: "presentkort-in", re: [/ (lös\S*|använd\S*|skriv\S*|fyll\S*|betala\S*) .*presentkort/, / presentkort\S* .*(fungerar inte|funkar inte|kassan|kod|koden|saldo|kvar|gäller)/], k: ["redeem gift card"],
      a: () => ["Koden på presentkortet skriver du i kassan, i rutan för rabattkod och presentkort. Det gäller i ett år på allt i butiken. Räcker det till mer än ett köp ligger resten kvar till nästa gång, och kostar det du valt mer betalar du mellanskillnaden på vanligt sätt."],
      go: ["presentkort", "Se presentkortet"] },
    { id: "presentkort", re: [/ presentkort/], k: ["presentkort", "presentkortet", "gift card"],
      a: () => ["Presentkortet gäller i ett år och går att använda på allt i butiken, flera gånger. Du väljer belopp, skriver en egen hälsning och skickar det med e-post direkt eller på ett datum du väljer.",
        RQ.shop.giftCards && RQ.shop.giftCards().length ? "" : window.RQ_WHEN("Det går att köpa när butiken öppnar. På sidan kan du få ett mejl när det är dags.", "Det går inte att köpa riktigt än. På sidan kan du få ett mejl när det är dags.")].filter(Boolean),
      go: ["presentkort", "Se presentkortet"] },
    { id: "rabatt-forsta", re: [/ (10 %|10%|tio procent|välkomstrabatt|rabatt på första|rabattkod)/], k: [],
      a: () => [signUp(), "En hel look ger 10 %, och det gör minst tre saker från Svep som du köper tillsammans."].filter(Boolean),
      go: ["looks", "Se våra looks"] },
    { id: "mobler", re: [/ (har|säljer|finns) (ni |det )?(några )?möbler /, / vad säljer ni /, / vad har ni (för|i) (sortiment|butiken)/], k: [],
      a: () => [RQ.furniture && RQ.furniture().length ? "Vi säljer inredning: belysning, textil, förvaring, dukning, väggkonst och detaljer, och några mindre möbler." : "Vi säljer inredning: belysning, textil, förvaring, dukning, väggkonst och detaljer. Möbler som soffor, bord och sängar har vi inte.", "Vill du ändå se hur en ny soffa eller ett nytt kök skulle se ut hemma kan du prova det i en bild i Skapa fritt."],
      go: ["butik", "Se allt i butiken"] },
    { id: "var-stil", re: [/ (vad|vilken|vilka) .*(ni|er|rumiq\S*) .*stil(ar|en)?( |$)/, / (vad|vilken) .*stil(ar)? .*(har|säljer) (ni|rumiq)/], k: [],
      a: () => ["Lugnt, naturligt och gjort för att hålla. Allt vi väljer hör till en av fyra stilar: skandinavisk, minimalistisk, klassisk eller mjuk.", "Vet du inte vilken som är din? Svep hittar den på en minut."],
      go: ["svep", "Hitta min stil"] },
    { id: "komma-hem", re: [/ (komma|kommer|kom) hem .*(inreda|hjälp|hos|till)/, / (hembesök|inredningsarkitekt|inredare|boka en stylist|personlig hjälp) /], k: [],
      a: () => ["Vi gör inte hembesök. Men du kan få hjälp direkt här: fråga mig om rummet, låt Svep hitta din stil och se sakerna på ett foto av ditt eget rum i Mitt rum."],
      go: ["studio", "Se alla verktyg"] },
    { id: "mork-lage", re: [/ (mörkt läge|mörkt tema|dark mode|nattläge|ljust läge|ljust tema)/, / (ändra|byta|byter|ändrar) .*(tema|ljuset på sidan)/], k: ["dark mode"],
      a: () => ["Tryck på lampan högst upp på datorn. På mobilen öppnar du menyn och väljer Ljus. Valet sparas till nästa gång."] },
    { id: "sprak", re: [/ (byta|byter|ändra|ändrar|välja) .*språk/, / (på engelska|in english|engelska|english) /], k: ["språk", "language"],
      a: () => ["Tryck på EN högst upp på datorn, eller English högst upp i menyn på mobilen. Tillbaka till svenska kommer du på samma ställe."] },
    { id: "konto-kravs", re: [/ (måste|behöver|krävs) .*konto/, / utan (ett )?konto /], k: [],
      a: () => ["Nej. Du kan handla som gäst, prova saker i Mitt rum med ditt eget foto, svepa och spara både rum och favoriter utan konto.", "Ett gratis konto behövs för AI-bilder, och för att det du sparar ska finnas både på mobilen och datorn."],
      go: ["logga-in", "Skapa ett gratis konto"] },
    { id: "lagga-in-foto", re: [/ (lägger|lägga|laddar|ladda|tar|ta) .*(in|upp) .*(foto|bild|bilder)( |$)/, / (ta|tar) (ett|en) bra (foto|bild)/], k: [],
      a: () => ["Öppna Mitt rum och välj Lägg in ditt rum. På mobilen kan du ta en bild direkt eller välja en du redan har. På datorn kan du också dra dit den.", "Ställ dig i dörröppningen, ta bilden i dagsljus och håll mobilen på bredden, så kommer hela rummet med."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "se-hemma", re: [/ can i see .*(at home|in my room)/, / (kan jag|går det att|hur) (se|ser|prova|provar|testa) .*(hemma|mitt rum|hos mig|vårt rum|hem)( |$)/], k: [],
      a: () => ["Ja, i Mitt rum. Lägg in ett foto av rummet eller välj ett exempelrum, så ställer du ut sakerna i bilden och ser hur de passar innan du köper. Det är gratis och kräver inget konto."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "returfrakt", re: [/ (retur\S*|skick\S* tillbaka|lämn\S* tillbaka) .*(kost\S*|betal\S*|gratis|avgift\S*|pris|fraktfri\S*)/, / (kost\S*|betal\S*|gratis|avgift\S*) .*(retur\S*|skick\S* tillbaka|lämn\S* tillbaka)/], k: [],
      a: () => { const d = D(), v = d.returnVia || []; return [d.returnCost || "Vem som betalar returfrakten bekräftas innan vi öppnar, och står sedan på sidan Returer. Är varan fel eller trasig betalar du aldrig för returen.", v.length ? `Du lämnar paketet ${v.join(" eller ")}. ${d.returnText || ""}`.trim() : ""].filter(Boolean); },
      go: ["returer", "Returer & återbetalning"] },
    { id: "leverans-vart", re: [/ (skicka\S*|leverer\S*|leverans\S*|frakt\S*) .*(åland|norge|danmark|finland|island|tyskland|europa|eu|utomlands|utlandet|annat land|andra länder|gotland|öland|norrland|kiruna|hela (sverige|landet))( |$)/], k: [],
      a: () => [D().deliveryArea || `Skriv din adress i kassan, så ser du om vi levererar dit innan du betalar. Gäller det Åland eller ett annat land, skriv till ${(C().company || {}).email || "support@rumiq.se"} först, så svarar vi.`],
      go: ["frakt", "Frakt & leverans"] },
    { id: "garanti", re: [/ (garanti\S*|reklam(era|erar|ation|ationsrätt)\S*)( |$)/], k: ["garanti", "reklamation"],
      a: () => ["Du har rätt att reklamera fel i tre år från köpet. Det gäller fel som fanns när du fick varan, inte vanligt slitage.", "Skriv till oss med ordernumret och en bild, så löser vi det."],
      go: ["juridik-garanti", "Reklamation & garanti"] },
    { id: "faktura", re: [/ (faktura\S*|delbetal\S*|avbetal\S*|betala senare|dela upp betalningen|räntefri\S*)( |$)/], k: [],
      a: () => { const p = C().payments || []; return [p.includes("Klarna") ? "Ja, med Klarna. I kassan väljer du om du vill betala direkt, senare eller dela upp det." : p.length ? "Nej, inte just nu. " + RQ.paySay : RQ.paySay]; },
      go: ["betalning", "Betalning"] },
    { id: "angra-kop", re: [/ (ångra\S*|avbryt\S*|häv\S*) .*(köp\S*|beställning\S*|order\S*|avtal\S*|sak|saker|vara|varan|varor)( |$)/, / (ångerrätt\S*|ångerknapp\S*)( |$)/], k: [],
      a: () => ["Öppna Ångra avtalet här, skriv ordernumret och bekräfta. Du behöver inte logga in och inte säga varför, och du kan ångra allt eller bara några av sakerna.", RQ.shop.returnsLine()].filter(Boolean),
      go: ["angra", "Ångra avtalet här"] },
    { id: "betalsatt", re: [/ (betalsätt\S*|betalningssätt\S*|betalningsmetod\S*)( |$)/, / (vilka|vilket) kort (tar|funkar|fungerar|går|kan)( |$)/, / (american express|amex|visakort|visa kort|med visa|mastercard|apple pay|google pay|paypal|delbetal\S*|avbetal\S*|räntefri\S*)( |$)/], k: [],
      a: () => [RQ.paySay, "Betalningen sker i Shopifys kassa, och vi ser eller sparar aldrig dina kortuppgifter."],
      go: ["betalning", "Betalning"] },
    { id: "halsning", re: [/ (skriva|skicka\S*|lägga|få|ha) .*(hälsning|gåvokort)( |$)/, / (skicka|skickar|skickas) .*(direkt till|som present|som gåva|till någon annan)/, / (pris|priset|priser|kvitto) .*(syns|ser|följesedel\S*|mottagar\S*)/], k: [],
      a: () => ["Ja. I kassan kryssar du i att det är en present. Då följer en hälsning med på ett kort, och följesedeln visar inga priser."],
      go: ["hitta-ratt-present", "Hitta rätt present"] },
    { id: "foretagskop", re: [/ (företag|företaget|kontoret|restaurang\S*|café|hotell) .*(handla|köpa|beställa|faktura|offert|rabatt)/, / (handla|köpa|beställa) .*(företag|företaget|till kontoret|restaurang\S*|faktura)( |$)/, / (större antal|stora mängder|offert|återförsäljare) /], k: [],
      a: () => [`RumIQ är i första hand till för hemmet, och alla priser är med moms. Vill du köpa till ett företag eller behöver många av samma sak, skriv till ${(C().company || {}).email || "support@rumiq.se"} och berätta vad du behöver.`],
      go: ["kontakt", "Kontakta oss"] },
    { id: "spara-vara", re: [/ (sparar|spara) .*(vara|varan|varor|produkt|produkten|produkter|saker|sak|favoriter)( |$)/, / (önskelista\S*|mina favoriter|mina sparade)( |$)/], k: ["önskelista", "favoriter"],
      a: () => ["Tryck på hjärtat på produkten. Allt du sparat ligger samlat under hjärtat högst upp, och det behövs inget konto.", "Är du inloggad följer det sparade med till dina andra enheter."],
      go: ["favoriter", "Mina favoriter"] },
    { id: "spara-rum", re: [/ (sparar|spara|sparas|sparat) .*(rum|rummet|inredning|inredningen|förslaget) /, / (save|saved|saving) .*(room|rooms) /], k: [],
      a: () => ["Ställ in sakerna i Mitt rum och tryck på Spara rummet under listan. Ändrar du något efteråt följer det sparade rummet med av sig självt.", "Utan konto finns rummet i den webbläsare du använder. Med ett konto finns det i din profil, på alla dina enheter."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "dela-med", re: [/ (dela|delar|skicka|visa) .*(varukorg\S*|önskelist\S*|favoriter\S*|mitt rum|rummet|moodboard\S*|look\S*) .*(med|till|för) /, / (dela|delar)( jag| man| vi| ni)? (min |mitt |mina |ett |en |hela |länken till )?(varukorg\S*|önskelist\S*|favoriter|rum|rummet|moodboard\S*|look|looken)( |$)/], k: [],
      a: () => ["Varukorgen går inte att dela, men ett rum gör det. Ställ in sakerna i Mitt rum och tryck på Visa någon, så får du en bild med före och efter att skicka. I ditt sparade rum finns också en länk där den andre kan svara vad hen tycker, utan konto."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "dela-konto", re: [/ (samma|gemensamt|dela|delar) .*konto( |$)/, / konto .*(tillsammans|två personer|båda)/], k: [],
      a: () => ["Ett konto är gjort för en person, men du kan vara inloggad på flera enheter och se samma rum, bilder och sparade saker överallt.", "Vill ni välja ihop passar Svep tillsammans. Var och en sveper på sin telefon, och sedan ser ni vad ni båda gillar."],
      go: ["svep-ihop", "Svep tillsammans"] },
    { id: "barnsaker", re: [/ (har|säljer|finns) .*(barnsaker|leksaker|leksak|spjälsäng\S*|barnmöbl\S*|babysak\S*|saker (till|för) barn)( |$)/], k: [], cats: ["forvaring-organisering"],
      a: () => ["Leksaker och barnmöbler har vi inte. Till barnrummet passar förvaring som går att ställa på golvet, så att barnet själv når och kan städa undan."], go: null },
    { id: "olika", re: [/ (annorlunda|skillnad|skiljer|bättre|fördel\S*|speciella|unikt|unika) .*(ikea|jysk|mio|ellos|andra butiker|andra sidor|konkurrent\S*|amazon|temu)( |$)/, / (vad gör|varför) .*(er|ni|rumiq) .*(annorlunda|unika|speciella|bättre)( |$)/, / varför (ska|skulle|bör) (jag|man) (handla|köpa) .*(er|rumiq)( |$)/], k: [],
      a: () => ["Här ser du sakerna i ditt eget rum innan du köper, på ditt eget foto och i rätt storlek. Du kan också prova en ny väggfärg, räkna ut rätt mått och hitta din stil, utan att det kostar något.", `Sortimentet är litet och utvalt, så att det mesta går att kombinera. Blir det ändå fel har du ${D().openPurchaseDays} dagars öppet köp.`],
      go: ["mitt-rum", "Prova i Mitt rum"] },
    { id: "mobilen", re: [/ (funkar|fungerar|använda|använder|går) .*(på|i) (min |din |en )?(mobil|mobilen|telefon|telefonen|surfplatta|surfplattan|ipad|ipaden|iphone|android)( |$)/], k: [],
      a: () => ["Ja, allt fungerar på mobil, surfplatta och dator. Du kan också lägga RumIQ på hemskärmen, så öppnas butiken som en app.", "Är du inloggad finns dina rum och sparade saker på alla dina enheter."],
      go: ["app", "RumIQ som app"] },
    { id: "inte-hemma", re: [/ inte (är |vara )?hemma( |$)/, / (paketet|leveransen|budet) .*(utanför dörren|hos grannen|på posten)( |$)/], k: [],
      a: () => ["Är du sällan hemma väljer du ombud eller paketskåp i kassan, så hämtar du paketet när det passar dig.", "Har du valt hemleverans kan du skriva till oss med ordernumret, så hjälper vi dig med vad som går att ändra."],
      go: ["frakt", "Frakt & leverans"] },
    { id: "orderbekraftelse", re: [/ (orderbekräftelse\S*|bekräftelse\S*|bekräftelsemejl\S*)( |$)/, / (inte|inget|aldrig) .*mejl (från er|om min)/], k: [],
      a: () => ["Orderbekräftelsen kommer med e-post när köpet är klart. Titta i skräpposten först.", `Finns den inte där kan det ha blivit fel i adressen. Skriv till ${(C().company || {}).email || "support@rumiq.se"} med ditt namn och när du handlade, så letar vi upp beställningen. Är du inloggad ser du den också under Min profil.`],
      go: ["kontakt", "Kontakta oss"] },
    { id: "rea", re: [/ (black friday|black week|cyber monday|mellandagsrea\S*|rean|kampanj\S*)( |$)/], k: [],
      a: () => [RQ.saleSay(), signUp(), "En hel look ger alltid 10 %."].filter(Boolean),
      go: ["erbjudanden", "Se erbjudanden"] },
    { id: "tygprov", re: [/ (tygprov\S*|färgprov\S*|provbit\S*|varuprov\S*)( |$)/], k: [],
      a: () => ["Tygprover har vi inte just nu. Material och skötsel står på varje produktsida, och i Mitt rum ser du färgen mot dina egna väggar.", `Blir det ändå fel har du ${D().openPurchaseDays} dagars öppet köp.`],
      go: ["mitt-rum", "Prova i Mitt rum"] },
    { id: "kundklubb", re: [/ (kundklubb\S*|medlem|medlemskap\S*|bonuspoäng|poäng)( |$)/], k: [],
      a: () => ["Någon kundklubb har vi inte. Ett konto är gratis och sparar dina rum, bilder och beställningar.", signUp()].filter(Boolean),
      go: ["skapa-konto", "Skapa konto"] },
    { id: "suddig-bild", re: [/ (\S*bild\S*|foto\S*) .*(suddig\S*|oskarp\S*|dålig\S*|konstig\S*|ful|fult|fel)( |$)/, / (suddig\S*|oskarp\S*|konstig\S*) .*(bild\S*|foto\S*)( |$)/], k: [],
      a: () => ["Bilden blir aldrig skarpare än fotot du lägger in. Ta det i dagsljus, håll telefonen stilla och rakt, och få med både golv och vägg.", "Blev något konstigt kan du göra ett nytt försök. Välj gärna färre saker och ge dem gott om plats. En ny bild räknas som en av månadens, men försök som inte ger något resultat räknas aldrig."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "hejda", re: [/^ (hejdå|hej då|adjö|vi hörs|ha det bra|ha det|bye|goodbye) $/], k: [], a: () => ["Hej då, och välkommen tillbaka!"], go: null },
    /* what the range can do, read from the products themselves, so it stays true when the real ones are in */
    { id: "dimbar", loose: true, re: [/ (dimbar|dimbara|dimbart|dimra|dimras)( |$)/], k: [], cats: ["belysning-atmosfar"],
      a: () => { const l = withWord(/dimbar|dimra|dimmer|ljusstyrk/); return [l.length ? `Av våra lampor går ${names(l)} att dimra.` : "Det står på produktsidan om lampan har egen dimmer.", "Har lampan en lös ljuskälla räcker det att välja en dimbar LED-lampa och en dimmer som är gjord för LED."]; }, go: null },
    { id: "morklaggande", re: [/ (har ni|finns det|säljer ni|har du) .*(mörklägg\S*|rullgardin\S*|persienn\S*)/], k: [],
      a: () => { const l = withWord(/mörklägg|rullgardin/); return l.length ? [`Ja, ${names(l)}.`] : ["Mörkläggande gardiner och rullgardiner har vi inte just nu.", "Vill du ha det helt mörkt fungerar det bra att hänga en enkel mörkläggande rullgardin närmast fönstret och en vacker gardin utanför. Då syns bara den vackra."]; }, go: null },
    { id: "vad-kan-jag", re: [/ vad kan (jag|man) göra (här|på)/, / (hur|vad) (fungerar|funkar|gör) (rumiq|sidan|sajten|det här)/, / vad är rumiq /, / var (börjar jag|ska jag börja)( |$)/], k: [],
      a: () => ["Hitta din stil på en minut i Svep. Se våra saker på ett foto av ditt eget rum i Mitt rum. Gör om rummet, huset eller trädgården i en bild i Skapa fritt. Och fråga mig om allt som har med hemmet att göra."],
      go: ["studio", "Se alla verktyg"] },
  ];

  /* inredning: fylls på av RQ.KB_INREDNING längre ner */
  const norm = (s) => " " + String(s || "").toLowerCase().replace(/[‐-―]/g, "-").replace(/[.,!?;:()"'´`’]/g, " ").replace(/\s+/g, " ").trim() + " ";
  /* 2: the key is the word or its start; 1: only inside a joined word ("kudde" in "huvudkudde"); 0: not there */
  /* whole questions, as customers put them, and the advice that answers them (runda 28 dec: a third of the ordinary questions went to
     the wrong advice because the words differed). Not used when something is to be bought ("har ni", "säljer ni"). */
  const ASKED = {
    "hyresratt-utan-borr": [/ (utan|slippa) .*(spik\S*|borr\S*|hål|skruv\S*)( |$)/],
    "gardin-langd": [/ hur (lång|långa) .*gardin/, / (ska|får|bör) gardin\S* .*(nå|gå|släpa|golvet)/],
    "mixa-metaller": [/ (blanda|mixa|kombinera|matcha) .*(guld|silver|mässing|krom|koppar|metall\S*) .*(guld|silver|mässing|krom|koppar|svart\S*|stål)( |$)/, / (blanda|passar|mixa) .*(svart|guld|silver|krom|mässing) (och|med) (mässing|silver|guld|krom|koppar|svart)( |$)/],
    "matcha-tra": [/ (blanda|blandar|mixa|kombinera|matcha) .*(trä|träslag|träsorter|ek|björk|valnöt|teak)( |$)/],
    "linne-tvatt": [/ (lin|linne\S*|linet) .*(torktumla\S*|tvättmaskin\S*|stryk\S*|krymp\S*)/, / (tvätta\S*|stryk\S*|torktumla\S*) .*(lin|linne\S*)( |$)/],
    "linne-flack": [/ (rödvin|vin|fläck\S*|kaffe|fett|sås) .*(linneduk\S*|duken|linne|servett\S*)( |$)/],
    "fargtemperatur": [/ varmvit\S* .*kallvit/, / kallvit\S* .*varmvit/],
    "farg-sma-rum": [/ (mörk|mörkt|mörka) .*(litet|liten|små|lilla) .*(rum|rummet|hall|badrum|toalett)( |$)/, / måla .*(litet|små|lilla) (rum|hall|badrum)/],
    "akustik": [/ (ekar|eko|ekot|akustik\S*|bullrig\S*|ljudisoler\S*|ljuddämp\S*)( |$)/],
    "oppen-planlosning": [/ (dela|delar|avdela|avdelar) (jag |man |vi )?(av|upp) .*rum/, / (dela|delar) .*rum\S* .*(av|upp) /, / rumsavdelare/],
    "halkskydd": [/ (halkskydd\S*|halkmatta) /, / matta\S* .*(glider|halkar|kasar|flyttar sig)( |$)/],
    "prydnadskuddar": [/ (storlek|mått|antal|många|stora) .*kudd\S* .*(soffa\S*|sängen)( |$)/],
    "skarbrada-olja": [/ (olja|oljar|oljas|sköter|sköta|spruck\S*|torr) .*skärbräd/, / skärbräd\S* .*(olja|torr|spruck\S*)/],
    "dukning-fest": [/ duka\S* .*(till|för) (åtta|nio|tio|elva|tolv|många|1\d|2\d)( |$)/],
    "ljuspunkter-antal": [/ hur många (lampor|ljuspunkter|ljuskällor)( |$)/],
    "tavelvagg": [/ (mellanrum|avstånd|luft|långt) .*mellan .*(tavlor\S*|tavlorna|ramar\S*|bilderna)/, / (tavelvägg|gallerivägg)/, / (flera|många|gruppera) tavlor .*(häng\S*|vägg\S*)/],
    "litet-hem": [/ (bor|lägenhet\S*|etta\S*|lya|hem) .*(1\d|2\d|3\d|4[0-5]) ?(kvm|kvadrat\S*|m2)( |$)/, / (1\d|2\d|3\d|4[0-5]) ?(kvm|kvadrat\S*) .*(tips|inred\S*|lägenhet\S*|etta\S*)/],
    "hanga-tavla-teknik": [/ (tavla\S*|hänga|skruva|plugg\S*|borra) .*(gips\S*|betong\S*|tegel\S*)( |$)/, / (gips\S*|betong\S*) .*(tavla\S*|hänga|skruv\S*|plugg\S*|borra)( |$)/],
    "vaxter-ljus": [/ växt\S* .*(mörk\S*|skugg\S*|norr|utan ljus)( |$)/],
    "duk-lopare": [/ hur (stor|lång) .*(duk|duken|löpare|löparen)( |$)/, / (duk|löpare) (till|för) .*bord .*\d/],
    "borja-inreda": [/ (var|hur) .*(börja|börjar) .*inred/],
    "hall": [/ (var|hur) .*(skor|skorna|jackor|jackorna)( |$)/],
    "fel-vara": [/ (sprucken|sprucket|trasig\S*|sönder|krossad\S*|repad\S*|skadad\S*|kantstött\S*) .*(kom|fick|paket\S*|leverans\S*|levererad\S*)( |$)/, / (fick|kom|levererad\S*|beställd\S*|beställt|köpte) .*(sprucken|sprucket|trasig\S*|sönder|krossad\S*|repad\S*|skadad\S*|kantstött\S*)( |$)/, / (vasen|lampan|mattan|kudden|ljuset|tallriken|skålen|korgen|pläden|krukan|tavlan) .*(var|är) (trasig\S*|sönder|sprucken|repad|skadad|kantstött)( |$)/],
    "leveranstid": [/ hur (snabbt|fort|länge) .*(får|kommer|levereras|leverans\S*|tar det innan)( |$)/, / när (skickas|kommer|levereras) (min|mitt|mina|varan|varorna) (beställning|vara|varor|order)( |$)/, / (få|får|hinner|hinna|kommer|levereras|hemma) .*(till|före|innan) (jul|julafton|nyår|påsk|midsommar|helgen|måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag|imorgon|födelsedag\S*)( |$)/, / leverans .*(före|innan|till) (jul|julafton|helgen)( |$)/],
    "sakert": [/ (sidan|sajten|butiken|köpet|ni) .*(säker|säkra|trygg|trygga|äkta|riktiga)( |$)/, / (säkert|tryggt|vågar) .*(handla|betala|köpa)( |$)/],
    "lagga-in-foto": [/ (hur|vad) .*(blir|gör) .*(bilden|fotot|bilderna) .*(bra|bättre|snygg|snyggare|fin|finare)( |$)/, / vil(ken|ka) (bild|foto|bilder) (ska|passar|funkar|är bäst)( |$)/, / (tar|ta) .*bra (foto|foton|bild|bilder)( |$)/, / hur (fotar|fotograferar) (jag|man)( |$)/],
    "mala": [/ (måla|målar|byta|byter|ändra|ändrar) .*(vägg\S*|färg\S*) .*(bild|bilden|foto|fotot|bilder)( |$)/],
    "vad-kan-jag": [/ (kommer|komma) (jag |man |vi )?igång( |$)/],
    "stylisten": [/ (vem|vad|vilka) (har )?(gjort|gjorde|byggt|skapat) (dig|chatten)( |$)/],
    "oppet-kop": [/ öppet köp /, / (inte ha|inte behålla) (varan|den|kvar|det)( |$)/, / ångrar? (mitt|ett|köpet|mig)( |$)/],
    "glansgrad": [/ (matt|blank|halvblank|glans\S*) .*(färg|väggfärg|vägg\S*)( |$)/, / (färg|väggfärg) .*(matt|blank|glans\S*)( |$)/],
    "gardin-bredd": [/ (hur mycket|hur brett|hur breda) .*gardin/, / gardin\S* .*(bredd|breda|rynk\S*|veckade)( |$)/],
    "belysning-mork-hall": [/ hall(en)? .*(ljusare|mörk\S*)( |$)/, / (mörk\S*|ljusare) .*hall(en)?( |$)/],
    "jul": [/ (advent\S*|julpynt\S*|pynta .*jul|jul i|luciatåg\S*|julstjärn\S*)( |$)/],
    "utebelysning": [/ (uteplats\S*|altan\S*|terrass\S*|trädgård\S*) .*(kväll\S*|belys\S*|ljus|lampor|mysig\S*)( |$)/],
    "husdjur": [/ (hund\S*|katt\S*) .*(tyg|material|klädsel|soffa)( |$)/, / (tyg|material|klädsel|soffa) .*(hund\S*|katt\S*)( |$)/],
    "trender-tidlost": [/ (trend\S*|på modet|inne just nu|modernt just nu|omodern\S*)( |$)/],
    "matbord-storlek": [/ hur (stort|stor|långt) (ska|bör|måste|kan|är|behöver) .*(köksbord\S*|matbord\S*|bordet)( vara)?( |$)/],
    "massing-putsa": [/ (mässing\S*) .*(fläck\S*|mörk\S*|svart\S*|grön\S*|matt|putsa\S*|rengör\S*)( |$)/, / (putsa\S*|rengör\S*) .*mässing/],
    "dolja-tv": [/ (dölj\S*|gömm\S*) .*(tv|tvn|teve\S*)( |$)/],
    "takhojd": [/ lågt i tak( |$)/],
    "stil-ombonat": [/ högt i tak( |$)/],
    "konto-kravs": [/ varför .*(logga in|konto)( |$)/],
    "hallbarhet": [/ (hållbar\S*|miljövänlig\S*|ekologisk\S*) (inred\S*|hem|val)/]
  };
  const BUYING = / (har ni|finns det|säljer ni|letar efter|jag söker|billig\S*|visa mig|under \d+) /;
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
    if (e.re && e.re.some((r) => r.test(t))) return 24; /* a whole question we know: goes before single words */
    if (ASKED[e.id] && (e.site || !BUYING.test(t)) && ASKED[e.id].some((r) => r.test(t))) return 25;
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
  /* "Prova på ditt foto": frågor om färg, golv, fasad och trädgård går vidare till Skapa fritt med texten ifylld.
     Kunden nämner en färg och något att måla: då blir det kundens egen idé. Annars en idé som hör till svaret. */
  const SEE = { "fasad-farg": "Måla fasaden i en varm, bruten vit", "altan-tra": "Bygg en altan i trä med inbyggda bänkar", "tradgard-lattskott": "Gör en lättskött trädgård med prydnadsgräs och grus", insyn: "Sätt upp ett insynsskydd i ribbat trä", "entre-ute": "Gör entrén välkomnande med krukor, belysning och en ny ytterdörr", balkong: "Lägg trall på balkongen och ställ in två stolar",
    "vaggfarg-vaderstreck": "Måla väggarna i en varm beige", "farg-sma-rum": "Måla väggar och tak i samma ljusa färg", fondvagg: "Måla fondväggen i en dov grön", "vit-farg": "Måla väggarna i en varm vit", "farg-60-30-10": "Måla väggarna i en varm salviagrön", gardinupphangning: "Häng golvlånga linnegardiner strax under taket", tavelvagg: "Gör en tavelvägg ovanför soffan", "mork-lagenhet": "Gör rummet ljusare med ljusa väggar och varma lampor", "vardagsrum-moblering": "Möblera om rummet så att det känns större och lugnare", "sovrum-inreda": "Gör sovrummet lugnt med linne och dämpade färger", "gratt-underton": "Måla väggarna i en varm grå", ek: "Byt golvet till ljus ek i fiskbensmönster", "ljust-golv": "Måla väggarna i en dämpad salviagrön", lister: "Måla väggar och lister i samma varma färg", pallkrage: "Bygg upphöjda odlingslådor i trä", homestaging: "Töm rummet på småsaker och måla väggarna i en varm, ljus ton" };
  const COL = [["svart", "svart", "svarta"], ["vit", "vit", "vita"], ["gul", "gul", "gula"], ["röd", "falurröd", "röda"], ["falurö", "falurröd", "röda"], ["grön", "grön", "gröna"], ["blå", "blå", "blå"], ["grå", "grå", "grå"], ["beige", "beige", "beige"], ["rosa", "rosa", "rosa"], ["brun", "brun", "bruna"], ["salvia", "salviagrön", "salviagröna"], ["terrakotta", "terrakottafärgad", "terrakottafärgade"]];
  const THINGS = / (soff|matta|mattan|kudd|lampa|lampan|lampor|gardin|pläd|vas|tavl|något|någon|köpa|säljer|har ni )/;
  RQ.seePrompt = (text, id) => {
    const t = norm(text), c = COL.filter((x) => t.includes(" " + x[0])).pop();
    const en = / can i see my (house|garden|kitchen|room|facade)(?: in (\w+))?/.exec(t); if (en) return en[2] ? `Paint the ${en[1]} ${en[2]}` : "";
    if (/ utan möbler /.test(t)) return "Töm rummet på alla möbler";
    if (/ mörk\S* (golv|trägolv)/.test(t)) return "Byt golvet till mörkt trä";
    if (/ ljus\S* (golv|trägolv)/.test(t)) return "Byt golvet till ljus ek";
    if (c && / tak(et)? /.test(t)) return `Lägg ett ${({ svart: "svart", röd: "rött", grå: "grått" })[c[0]] || "nytt"} tak på huset`;
    const obj = / (fasad|huset|hus |villa|stuga)/.test(t) ? ["fasaden", 1] : / (kökslucko|köket|kök |luckorna)/.test(t) ? ["köksluckorna", 2] : / (vägg|sovrum|vardagsrum|hallen|rummet|badrummet)/.test(t) ? ["väggarna", 2] : null;
    if (c && obj && !THINGS.test(t)) return `Måla ${obj[0]} ${c[obj[1]]}`;
    return SEE[id] || (/ måla .*(rum|rummet|sovrum|sovrummet|vardagsrum|vardagsrummet|hall|hallen|kök|köket|väggar|väggarna|väggen) /.test(t) && !THINGS.test(t) ? "Måla väggarna i en varm salviagrön" : "");
  };
  /* "Kan jag se hur huset ser ut i svart?", "bygga om min altan": den som vill se det får veta att det går, i stället för råd om något annat */
  const BIG = / (huset|hus|fasad|fasaden|villan|stugan|taket|altan|altanen|trädgård|trädgården|tomten|tomt|uteplats|uteplatsen|balkong|balkongen|köket|kök|köksluckor|köksluckorna|badrummet|sovrummet|vardagsrummet|rummet|hallen|väggarna|väggen|vägg|golvet|entré|entrén)( |$)/;
  const LOOK = / (se|ser|visa|skulle|rita) /, HOWOUT = / (ut|bild|bilden|blir|med|utan|i svart|i vitt|i grönt|i blått|i gult|i rött|i grått|i beige) /;
  const REDO = / (måla om|måla|bygga|bygga om|göra om|renovera|riva|rita|anlägga) /, WANT = / (kan|vill|ska|skulle|hjälp|hjälpa|drömmer|går det) /;
  RQ.wantsToSee = (text) => { const t = norm(text); if (/ can i see my (house|garden|kitchen|room|facade)/.test(t)) return true;
    return BIG.test(t) && !THINGS.test(t) && !/ (kostar|kostnad|bygglov|vilken|vilket|vilka|hur mycket|hemma|hur gör) /.test(t) && ((LOOK.test(t) && HOWOUT.test(t) && / (hur|kan|vill|visa|skulle|rita) /.test(t)) || (REDO.test(t) && WANT.test(t))); };
  RQ.KB = SITE.map((e) => ({ ...e, site: true }));
  RQ.kbAdd = (list) => { (list || []).forEach((e) => { if (e && e.id && Array.isArray(e.k) && !RQ.KB.some((x) => x.id === e.id)) RQ.KB.push(e); }); };
  /* the best entry for a question: { e, score, strong, text, go, cats } or null. strong: two keys, or the topic's two ideas together */
  /* the advice on interiors in English (inredning-en.json, same ids): fetched the first time somebody writes in English */
  let enP = null, enIx = null;
  /* the match in English: every word of the question is weighed against each piece of advice (its question, its keys, a little its text).
     A rare word ("limescale") says more than a common one ("living"), and share = how much of the question the advice covers. */
  const STOP = new Set("the a an and or do does did you your i im my me we our is are was be been what which who whom how have has had for with to of on in at it its can could should would will shall may there this that these those from as so if than then when where why get got gets make makes need want please just not no dont doesnt isnt s t m re ve much many best good right kind type".split(" "));
  const SAME = { __proto__: null, lamp: "light", lighting: "light", lamps: "light", carpet: "rug", colour: "color", colours: "color", colors: "color", couch: "sofa", settee: "sofa", drapes: "curtain", flat: "apartment", cosier: "cosy", cozy: "cosy", cozier: "cosy", larger: "big", bigger: "big", large: "big", decorating: "decorate", picture: "picture", art: "picture", painting: "picture", poster: "picture", gray: "grey", facade: "facade", balcony: "balcony", kids: "child", children: "child", childs: "child", cleaning: "clean", wash: "wash", washing: "wash", dishwasher: "dishwasher", present: "gift", darker: "dark", tidy: "organise", organize: "organise", stains: "stain", spill: "stain", terrace: "patio", decking: "deck", hallway: "hall", entryway: "hall" };
  const stem = (w) => { if (SAME[w]) return SAME[w]; const b = w.length > 4 ? w.replace(/(ings|ing|ies|es|ed|s)$/, (m) => (m === "ies" ? "y" : "")) : w.length > 3 ? w.replace(/s$/, "") : w; return SAME[b] || b.replace(/e$/, ""); };
  const enWords = (s) => String(s || "").toLowerCase().replace(/[’']/g, "").replace(/(\d+)-(\d+)-(\d+)/g, "$1$2$3").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w)).map(stem);
  const enIndex = () => { if (enIx) return enIx; const df = Object.create(null), docs = Object.keys(RQ.KB_EN).map((id) => { const e = RQ.KB_EN[id], w = Object.create(null); enWords(e.a.join(" ")).forEach((x) => { w[x] = Math.max(w[x] || 0, 0.35); }); enWords(e.k.join(" ")).forEach((x) => { w[x] = Math.max(w[x] || 0, 0.8); }); enWords(e.q).forEach((x) => { w[x] = 1; }); Object.keys(w).forEach((x) => { df[x] = (df[x] || 0) + (w[x] > 0.5 ? 1 : 0.4); }); return { id, w, n: new Set(enWords(e.q)).size, ph: e.k.filter((k) => k.includes(" ")).map((k) => enWords(k)).filter((k) => k.length > 1) }; }); return (enIx = { df, docs, N: docs.length }); };
  const enBest = (text) => { const { df, docs, N } = enIndex(), q = [...new Set(enWords(text))]; if (!q.length) return null; const wt = q.map((x) => Math.log(1 + N / (df[x] || 0.5))), all = wt.reduce((a, b) => a + b, 0), hits = [];
    docs.forEach((d) => { let s = 0, strong = 0; q.forEach((x, i) => { const h = d.w[x] || 0; s += h * wt[i]; if (h > 0.5) strong++; }); if (!strong) return; const ph = d.ph.reduce((m, k) => (k.every((x) => q.includes(x)) ? Math.max(m, k.length) : m), 0), share = Math.min(1, s / all + (ph ? 0.2 : 0)); hits.push({ id: d.id, r: s - 0.12 * Math.max(0, d.n - strong) + ph * 1.4, share }); });
    hits.sort((a, b) => b.r - a.r); return hits[0] && hits[0].share >= 0.5 ? { ...hits[0], more: hits.slice(1).filter((h) => h.r > hits[0].r * 0.35).slice(0, 2).map((h) => RQ.KB_EN[h.id].q) } : null; };
  RQ.kbEn = () => enP || (enP = fetch("assets/js/inredning-en.json?v=" + (String(window.RQ_TOOLS_SRC || "").split("v=")[1] || "1")).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => { RQ.KB_EN = d; }).catch((e) => { enP = null; throw e; }));
  /* the closest questions in the bank, for a question no rule or key word recognises: every word is weighed by how rare it is and matched on
     its stem and inside joined words ("lädersoffa" and "läder"). share = how much of the question the advice covers. */
  const SV_STOP = new Set("jag du ni vi man en ett den det de som och eller att är var har hade kan ska skulle vill måste bör får till för på i av med om vid mot från in ut upp ner så nu när hur vad vilken vilket vilka vem varför vart inte bara också mer mest lite mycket min mitt mina din ditt dina vår vårt våra er ert era mig dig oss sig sin sitt sina något någon några nån nåt här där dem dom denna detta bra bäst rätt gör göra gjort blir bli vara varit finns ha ta tar då än ju väl kanske hos under över efter innan utan mellan passar behöver behöva tänka tänk tips hjälp hjälpa gärna snälla ge vet veta".split(" "));
  const svStem = (w) => { const f = fold(w); return f.length < 5 ? f : f.replace(/(arnas|ernas|ornas|arna|erna|orna|ande|ende|aste|ast|are|ade|het|ar|er|or|en|et|na|ad|at|as|a|e|n|t|s)$/, (m) => (f.length - m.length >= 3 ? "" : m)); };
  const svWords = (s) => norm(s).trim().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !SV_STOP.has(w)).map(svStem);
  let svIx = null;
  const svIndex = () => { if (svIx && svIx.n === RQ.KB.length) return svIx; const inv = new Map(), docs = RQ.KB.map((e, i) => { const w = Object.create(null), put = (l, v) => l.forEach((x) => { w[x] = Math.max(w[x] || 0, v); }), a = typeof e.a === "function" ? "" : e.a.join(" "); put(svWords(a), 0.3); put(svWords((e.k || []).join(" ")), 0.8); put(svWords(e.q || SITE_Q[e.id] || ""), 1); Object.keys(w).forEach((x) => { if (!inv.has(x)) inv.set(x, []); inv.get(x).push([i, w[x]]); }); return e; }); return (svIx = { n: RQ.KB.length, inv, docs }); };
  const SITE_Q = { "mitt-rum": "Hur fungerar Mitt rum?", skapa: "Vad kan jag göra i Skapa fritt?", mala: "Hur provar jag en ny väggfärg?", tavelvaggen: "Hur planerar jag tavlorna på väggen?", matthjalpen: "Hur räknar jag ut rätt storlek?", abonnemang: "Vad kostar Studio Plus?", svep: "Hur hittar jag min stil i Svep?", looks: "Vad är en look?", rabatt: "Hur får jag rabatt?", profil: "Hur loggar jag in?", "oppet-kop": "Hur länge har jag öppet köp?", leveranstid: "Hur lång är leveranstiden?", "frakt-pris": "Vad kostar frakten?", returfrakt: "Vad kostar det att returnera?", garanti: "Hur reklamerar jag en vara?", "bilder-antal": "Hur många AI-bilder får jag?", presentkort: "Hur länge gäller presentkortet?", "spara-vara": "Hur sparar jag en vara?", kontakt: "Hur når jag kundservice?", "spara-paket": "Var är mitt paket?" };
  RQ.kbNear = (text) => { const ws = [...new Set(svWords(text))]; if (!ws.length) return []; const { inv, docs, n } = svIndex(), sc = new Map(); let all = 0;
    ws.forEach((q) => { if (q.length >= 5 && !inv.has(q) && RQ.shop._near && ![...inv.keys()].some((x) => x.length >= 4 && (x.startsWith(q) || q.startsWith(x) || x.endsWith(q) || q.endsWith(x)))) { const v = RQ.shop._near(q, [...inv.keys()].filter((x) => x.length >= 4)); if (v) q = v; } const best = new Map(); inv.forEach((l, x) => { const m = x === q ? 1 : q.length >= 4 && x.length >= 4 ? (x.startsWith(q) || q.startsWith(x) ? 0.8 : x.endsWith(q) || q.endsWith(x) ? 0.7 : 0) : 0; if (m) l.forEach(([i, v]) => { if (m * v > (best.get(i) || 0)) best.set(i, m * v); }); });
      let df = 0; best.forEach((v) => { df += v > 0.5 ? 1 : 0.3; }); const wt = Math.log(1 + n / (df || 0.4)); all += wt; best.forEach((v, i) => { const s = sc.get(i) || [0, 0]; s[0] += v * wt; if (v > 0.5) s[1]++; sc.set(i, s); }); });
    return [...sc].map(([i, s]) => ({ e: docs[i], id: docs[i].id, q: docs[i].q || SITE_Q[docs[i].id] || "", share: s[0] / all, strong: s[1] })).filter((x) => x.strong).sort((a, b) => b.share - a.share).slice(0, 8); };
  /* one of the bank's own questions, word for word (the ones the chat offers to press): always its own answer */
  const same = (s) => norm(s).trim();
  RQ.kbOwn = (text) => { const t = same(text), en = RQ.KB_EN && RQ.isEnglish && RQ.isEnglish(text) ? RQ.KB_EN : null, id = en && Object.keys(en).find((x) => en[x].q && same(en[x].q) === t), e = id ? RQ.KB.find((x) => x.id === id) : RQ.KB.find((x) => x.q && same(x.q) === t);
    return e ? { e, score: 100, strong: true, sure: true, text: id ? en[id].a : typeof e.a === "function" ? e.a() : e.a, go: e.go ? { route: e.go[0], label: e.go[1] } : null, cats: e.cats || [], en: !!id, more: [] } : null; };
  RQ.kbAnswer = (text) => {
    const t = norm(text), words = t.trim().split(" "), en = RQ.KB_EN && RQ.isEnglish && RQ.isEnglish(text) ? RQ.KB_EN : null;
    let best = null;
    RQ.KB.forEach((e) => { if (en && !e.site) return; const s = scoreOf(e, t, words); if (s && (!best || s > best.score)) best = { e, score: s }; });
    if (en && !(best && best.score >= 20)) { const m = enBest(text), e = m && RQ.KB.find((x) => x.id === m.id); if (e) best = { e, score: 1 + m.share * 5, en: true, more: m.more }; }
    if (!best) return null;
    const e = best.e, a = best.en ? en[e.id].a : typeof e.a === "function" ? e.a() : e.a;
    return { e, score: best.score, strong: best.score >= 3, sure: best.score >= 20, text: a, go: e.go ? { route: e.go[0], label: e.go[1] } : null, cats: e.cats || [], en: !!best.en, more: best.more || [] };
  };
  /* The same answers about RumIQ, asked in English: a whole question is recognised, the most particular first. The words themselves are translated
     like everything else on the site (the entries above are the only source) */
  const EN_SITE = [
    ["avbestalla", / (cancel|change) (my|an|the) order /], ["saga-upp", / (cancel|end|stop) .*(plan|subscription|membership|plus|pro) /], ["byta-plan", / (switch|change|upgrade|downgrade) .*(plan|plus|pro|subscription) /], ["plus-vart", / (worth|which plan) /],
    ["presentkort-in", / (use|redeem|enter) .*gift ?card/], ["presentkort", / gift ?cards? /], ["inslaget", / (gift ?wrap\S*|wrapped|wrapping) /], ["halsning", / (gift message|greeting|straight to|directly to) /],
    ["bilder-slut", / (more|extra|out of) (ai )?(pictures|images) /], ["bilder-antal", / how many (free |ai )*(pictures|images) /], ["bild-fel", / (picture|image)s? .*(wrong|bad|strange|weird|blurry|failed)/], ["bild-tid", / how long .*(picture|image) /], ["bild-ladda-ner", / (download|save|share|print) .*(picture|image)s? /],
    ["foto-integritet", / (my|the) (photo|photos) .*(safe|stored|private|saved|deleted|shared|kept) /], ["foto-integritet", / (see|store|share|keep) my (photo|photos|room|pictures) /], ["foto-integritet", / privacy /],
    ["ta-bort-konto", / (delete|remove|close) my (account|data|profile) /], ["losenord", / password /], ["konto-kravs", / (need|require|without) .*account /], ["uppgifter", / (change|update) my (address|name|email|phone|details) /], ["dela-konto", / (share|same) .*account /], ["profil", / (log|sign) ?in | (create|make|open) an? (free )?account | my profile /],
    ["svep-ihop", / swipe .*(together|with)| (together|partner) .*swipe /], ["svep", / swipe | (find|what is|which is) my style /], ["var-stil", / (what|which) styles? (do you|does rumiq) /],
    ["skapa", / create freely /], ["mala", / paint the wall (work|tool|do) | (what is|how does|about|use) (the )?paint the wall /], ["tavelvaggen", / (plan|planner|tool) .*gallery wall | gallery wall (planner|tool|work) | the gallery wall /], ["matthjalpen", / size (guide|helper|help) /], ["looks", / what (is|are) (a |an |the )?looks? /],
    ["lagga-in-foto", / (upload|add|take) (a |my )?(good )?(photo|picture)( of my room)? /], ["mitt-rum", / (what is|how does|how do i use|about) my room /], ["se-hemma", / (see|try|test|look) .*(in my (own )?(room|home|house)|at home) /],
    ["ai-bild", / (what is|how does|make|create|get) an? ai (picture|image) /], ["abonnemang", / studio (plus|pro) | (plus|pro) (and|or) (plus|pro) | subscriptions? | memberships? /],
    ["app", / (an|the|your) app | (install|download) .*(app|rumiq) /], ["forsenad", / (parcel|package|order|delivery) .*(late|delayed|missing|not arrived|hasn t|never came)/], ["spara-paket", / (where is|track|follow|where s) my (parcel|package|order|delivery) | tracking /], ["mina-ordrar", / (my orders|order history|receipt) /],
    ["fel-vara", / (arrived|is|was|came|a) (broken|damaged|cracked|faulty) | wrong (item|product|size|colour|color) /], ["garanti", / (warranty|guarantee|complaint|complain) /], ["byta-vara", / (exchange|swap) /], ["returfrakt", / (return|returning|returns) .*(cost|free|pay|price)| (cost|free|pay) .*return/], ["fri-frakt", / free (shipping|delivery) /],
    ["oppettider", / (opening hours|are you open|when are you open) /], ["foretag", / (registration number|company details|vat number) /], ["om", / (who (owns|runs|is behind|are you)|who is rumiq|about rumiq) /], ["kontakt", / (contact|talk to|speak to|speak with|email|call|phone|reach) .*(you|person|human|someone|somebody|support|service) | customer service /],
    ["nyhetsbrev", / newsletter /], ["dela-med", / share .*(my |the )?(room|list|cart|look|moodboard) /], ["spara-vara", / (save|favourite|favorite) (a|an|the|my|some)? ?(product|products|item|items|thing|things) | wish ?list | (my|see) favou?rites /], ["mobler", / (sell|have) (any )?furniture | what do you sell /], ["mork-lage", / (dark|light|night) (mode|theme) /], ["sprak", / (language|in swedish|to swedish) /],
    ["elavfall", / (recycl\S*|e-?waste|electronic waste|(throw|chuck|dispose|get rid) .*(lamps?|bulbs?|batter(y|ies)|electronics?|chargers?)) /], ["tillganglighet", / (screen ?readers?|voiceover|talkback|accessib\S*|wcag|keyboard|visually impaired|blind (person|user|people)) /],
    ["faktura", / (invoice|instal?ments?|pay later) /], ["foretagskop", / (wholesale|bulk|for (my|our) (company|business|office|restaurant|hotel)) /], ["exempel", / (can i buy|is the shop open|when do you open|are the products real) /], ["stylisten", / (what can (you|i) (do|ask|help)|how does (this|the) chat work) /], ["olika", / (different|better) .*(ikea|other (shops|stores)) | why (should i )?(buy|shop) .*(here|from you) /], ["komma-hem", / (come to (my|our) home|home visit|interior designer) /], ["3d", / 3d /], ["kvalitet", / (is|are) .*good quality | where .*(made|manufactured|produced) /], ["utanfor", / (weather|football|stock market|bitcoin|tell me a joke) /],
  ];
  RQ.kbSiteEn = (text) => { const t = norm(text), x = EN_SITE.find(([, r]) => r.test(t)), e = x && SITE.find((s) => s.id === x[0]); if (!e) return null;
    return { e, text: typeof e.a === "function" ? e.a() : e.a, go: e.go ? { route: e.go[0], label: e.go[1] } : null }; };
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
