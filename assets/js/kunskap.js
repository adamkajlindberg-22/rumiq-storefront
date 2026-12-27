/* RumIQ:s kunskapsbank för chatten (Fråga RumIQ och stylisten, grundaren 18 dec: "som i Skål & Co och Tufsa").
   Två delar: sajten själv (verktyg, abonnemang, frakt, konto) och inredning (material, skötsel, ljus, färg, mått).
   Allt om sajten läses ur RQ_CONFIG, så siffrorna aldrig skrivs för hand. RQ.kbAnswer(text) ger den bästa träffen
   eller null. Svaren är regler och fakta, inte en AI-tjänst; när en riktig AI-chatt kopplas in (studio-server.md)
   blir det här både dess fakta och dess reserv. */
(function () {
  const RQ = window.RQ;
  const C = () => window.RQ_CONFIG || {};
  const ST = () => ({ freeImages: 10, plusImages: 50, plusPrice: 99, proPrice: 499, dailyPro: 100, ...(C().studio || {}) });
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
    { id: "mala", sure: ["måla väggen", "måla om väggen", "prova väggfärg", "prova färg på väggen", "se färgen på väggen", "se väggen i en annan färg", "ny färg på väggen", "paint the wall", "wall colour in my room", "try a wall colour"], k: ["väggfärg i bild", "prova kulör", "se färgen hemma", "fondvägg i bild"],
      a: () => ["I Måla väggen ser du en ny färg på väggen direkt. Lägg in ett foto eller ta ett exempelrum, välj bland 24 färger eller din egen, och håll ner knappen för att se rummet som det var.", "Det är gratis, utan konto, och fotot stannar i din webbläsare. När du är nöjd kan du ställa in saker i det nymålade rummet. Skärmar visar färg olika, så ta hem ett prov innan du målar."],
      go: ["mala-vaggen", "Öppna Måla väggen"] },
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
      a: () => ["Du loggar in med Google eller med e-post och lösenord. Under Min profil samlas allt: dina rum och bilder, det du sparat, din stil, abonnemanget, beställningar och dina uppgifter.", "Kontot är gratis och behövs för AI-bilder, för att spara rum och för Svep tillsammans."],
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
    { id: "foretag", re: [/ (er|eran) adress /, / (organisationsnummer|orgnummer|org nr|företagsnamn|vilket företag)/], k: ["organisationsnummer"],
      a: () => ["Företagsnamn, organisationsnummer, adress och telefon står under Företagsinformation. Mejla gärna oss om du undrar något."],
      go: ["juridik-foretag", "Företagsinformation"] },
    { id: "inslaget", re: [/ (inslag|slå in|slår ni in|presentinslag|presentpapper)/], k: ["inslagen", "presentinslagning"],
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
      a: () => ["Är du inloggad ser du dina beställningar under Min profil, i fliken Beställningar. Kvittot kommer i orderbekräftelsen via e-post. Som gäst följer du paketet med ordernumret och din e-post."],
      go: ["spara-order", "Spåra min beställning"] },
    { id: "avbestalla", re: [/ (avbeställ\S*|makulera\S*|avbryt\S* (min |en )?(beställning|order|köp))/, / (ändra|ändrar|lägga till) .*(beställning|beställningen|order|ordern) /, / ångra(r)? .*(beställning|beställningen|order)/], k: ["avbeställa"],
      a: () => [`Skriv till oss med ordernumret innan beställningen har skickats, så ändrar eller avbryter vi den om det går. Har den redan skickats kan du använda Ångra avtalet här. Du har ${D().openPurchaseDays} dagars öppet köp.`],
      go: ["angra", "Ångra avtalet här"] },
    { id: "byta-vara", re: [/ byta .*(vara|färg|storlek|köpt|köpte|produkt)( |$)/, / byter .*(vara|varan)/], k: [],
      a: () => [`Ångra köpet av den vara du har och beställ den du vill ha i stället. Du har ${D().openPurchaseDays} dagars öppet köp från att du tog emot varan.`],
      go: ["returer", "Returer & återbetalning"] },
    { id: "frakt-pris", re: [/ (kostar|kostnad|pris) .*(hemleverans|frakt|frakten|leverans|ombud|paketskåp)/, / (hemleverans|ombud|paketskåp) /], k: ["hemleverans"],
      a: () => { const f = { pickup: 49, home: 89, ...(C().shipping || {}) }, free = C().freeShippingFrom || 799; return [`Hämta hos ombud eller i paketskåp kostar ${f.pickup} kr och hemleverans ${f.home} kr. Handlar du för ${free} kr eller mer är frakten till ombud och paketskåp fri.`, "Du ser alltid summan innan du betalar."]; },
      go: ["frakt", "Frakt & leverans"] },
    { id: "sakert", re: [/ (säkert|tryggt|lita på|bluff|seriös|seriösa|pålitlig|pålitliga|scam|legit) /], k: [],
      a: () => [`Betalningen sker i Shopifys kassa, och vi ser eller sparar aldrig dina kortuppgifter. Du har ${D().openPurchaseDays} dagars öppet köp och rätt att reklamera fel i tre år.`, "Vi säger också vad som är exempel och vad som är gjort med AI, så att du vet vad du ser."],
      go: ["juridik-sakerhet", "Så skyddar vi dig"] },
    { id: "presentkort", re: [/ presentkort/], k: ["presentkort", "presentkortet", "gift card"],
      a: () => ["Presentkortet gäller i ett år och går att använda på allt i butiken, flera gånger. Du väljer belopp, skriver en egen hälsning och skickar det med e-post direkt eller på ett datum du väljer.", "Det går att köpa när butiken öppnar. På sidan kan du få ett mejl när det är dags."],
      go: ["presentkort", "Se presentkortet"] },
    { id: "rabatt-forsta", re: [/ (10 %|10%|tio procent|välkomstrabatt|rabatt på första|rabattkod)/], k: [],
      a: () => ["Skriv upp dig för vårt mejl på startsidan, så får du 10 % på första köpet när vi öppnar. En hel look ger också 10 %, och det gör minst tre saker från Svep som du köper tillsammans."],
      go: ["looks", "Se våra looks"] },
    { id: "mobler", re: [/ (har|säljer|finns) (ni |det )?(några )?möbler /, / vad säljer ni /, / vad har ni (för|i) (sortiment|butiken)/], k: [],
      a: () => ["Vi säljer inredning: belysning, textil, förvaring, dukning, väggkonst och detaljer. Möbler som soffor, bord och sängar har vi inte.", "Vill du ändå se hur en ny soffa eller ett nytt kök skulle se ut hemma kan du prova det i en bild i Skapa fritt."],
      go: ["butik", "Se allt i butiken"] },
    { id: "komma-hem", re: [/ (komma|kommer|kom) hem .*(inreda|hjälp|hos|till)/, / (hembesök|inredningsarkitekt|inredare|boka en stylist|personlig hjälp) /], k: [],
      a: () => ["Vi gör inte hembesök. Men du kan få hjälp direkt här: fråga mig om rummet, låt Svep hitta din stil och se sakerna på ett foto av ditt eget rum i Mitt rum."],
      go: ["studio", "Se alla verktyg"] },
    { id: "mork-lage", re: [/ (mörkt läge|mörkt tema|dark mode|nattläge|ljust läge|ljust tema)/, / (ändra|byta|byter|ändrar) .*(tema|ljuset på sidan)/], k: ["dark mode"],
      a: () => ["Tryck på lampan högst upp på datorn. På mobilen öppnar du menyn och väljer Ljus. Valet sparas till nästa gång."] },
    { id: "sprak", re: [/ (byta|byter|ändra|ändrar|välja) .*språk/, / (på engelska|in english|engelska|english) /], k: ["språk", "language"],
      a: () => ["Tryck på EN högst upp på datorn, eller English högst upp i menyn på mobilen. Tillbaka till svenska kommer du på samma ställe."] },
    { id: "konto-kravs", re: [/ (måste|behöver|krävs) .*konto/, / utan (ett )?konto /], k: [],
      a: () => ["Nej. Du kan handla som gäst, prova saker i Mitt rum med ditt eget foto, svepa och spara favoriter utan konto.", "Ett gratis konto behövs för AI-bilder, och för att det du sparar ska finnas både på mobilen och datorn."],
      go: ["logga-in", "Skapa ett gratis konto"] },
    { id: "lagga-in-foto", re: [/ (lägger|lägga|laddar|ladda|tar|ta) .*(in|upp) .*(foto|bild|bilder)( |$)/, / (ta|tar) (ett|en) bra (foto|bild)/], k: [],
      a: () => ["Öppna Mitt rum och välj Lägg in ditt rum. På mobilen kan du ta en bild direkt eller välja en du redan har. På datorn kan du också dra dit den.", "Ställ dig i dörröppningen, ta bilden i dagsljus och håll mobilen på bredden, så kommer hela rummet med."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "se-hemma", re: [/ can i see .*(at home|in my room)/, / (kan jag|går det att|hur) (se|ser|prova|provar|testa) .*(hemma|mitt rum|hos mig|vårt rum|hem)( |$)/], k: [],
      a: () => ["Ja, i Mitt rum. Lägg in ett foto av rummet eller välj ett exempelrum, så ställer du ut sakerna i bilden och ser hur de passar innan du köper. Det är gratis och kräver inget konto."],
      go: ["mitt-rum", "Öppna Mitt rum"] },
    { id: "vad-kan-jag", re: [/ vad kan (jag|man) göra (här|på)/, / (hur|vad) (fungerar|funkar|gör) (rumiq|sidan|sajten|det här)/, / vad är rumiq /, / var (börjar|ska) jag( börja)?( |$)/], k: [],
      a: () => ["Hitta din stil på en minut i Svep. Se våra saker på ett foto av ditt eget rum i Mitt rum. Gör om rummet, huset eller trädgården i en bild i Skapa fritt. Och fråga mig om allt som har med hemmet att göra."],
      go: ["studio", "Se alla verktyg"] },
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
    if (e.re && e.re.some((r) => r.test(t))) return 24; /* a whole question we know: goes before single words */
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
  const SAME = { lamp: "light", lighting: "light", lamps: "light", carpet: "rug", colour: "color", colours: "color", colors: "color", couch: "sofa", settee: "sofa", drapes: "curtain", flat: "apartment", cosier: "cosy", cozy: "cosy", cozier: "cosy", larger: "big", bigger: "big", large: "big", decorating: "decorate", picture: "picture", art: "picture", painting: "picture", poster: "picture", gray: "grey", facade: "facade", balcony: "balcony", kids: "child", children: "child", childs: "child", cleaning: "clean", wash: "wash", washing: "wash", dishwasher: "dishwasher", present: "gift", darker: "dark", tidy: "organise", organize: "organise", stains: "stain", spill: "stain", terrace: "patio", decking: "deck", hallway: "hall", entryway: "hall" };
  const stem = (w) => { if (SAME[w]) return SAME[w]; const b = w.length > 4 ? w.replace(/(ings|ing|ies|es|ed|s)$/, (m) => (m === "ies" ? "y" : "")) : w.length > 3 ? w.replace(/s$/, "") : w; return SAME[b] || b.replace(/e$/, ""); };
  const enWords = (s) => String(s || "").toLowerCase().replace(/[’']/g, "").replace(/(\d+)-(\d+)-(\d+)/g, "$1$2$3").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w)).map(stem);
  const enIndex = () => { if (enIx) return enIx; const df = {}, docs = Object.keys(RQ.KB_EN).map((id) => { const e = RQ.KB_EN[id], w = {}; enWords(e.a.join(" ")).forEach((x) => { w[x] = Math.max(w[x] || 0, 0.35); }); enWords(e.k.join(" ")).forEach((x) => { w[x] = Math.max(w[x] || 0, 0.8); }); enWords(e.q).forEach((x) => { w[x] = 1; }); Object.keys(w).forEach((x) => { df[x] = (df[x] || 0) + (w[x] > 0.5 ? 1 : 0.4); }); return { id, w, n: new Set(enWords(e.q)).size, ph: e.k.filter((k) => k.includes(" ")).map((k) => enWords(k)).filter((k) => k.length > 1) }; }); return (enIx = { df, docs, N: docs.length }); };
  const enBest = (text) => { const { df, docs, N } = enIndex(), q = [...new Set(enWords(text))]; if (!q.length) return null; const wt = q.map((x) => Math.log(1 + N / (df[x] || 0.5))), all = wt.reduce((a, b) => a + b, 0), hits = [];
    docs.forEach((d) => { let s = 0, strong = 0; q.forEach((x, i) => { const h = d.w[x] || 0; s += h * wt[i]; if (h > 0.5) strong++; }); if (!strong) return; const ph = d.ph.reduce((m, k) => (k.every((x) => q.includes(x)) ? Math.max(m, k.length) : m), 0), share = Math.min(1, s / all + (ph ? 0.2 : 0)); hits.push({ id: d.id, r: s - 0.12 * Math.max(0, d.n - strong) + ph * 1.4, share }); });
    hits.sort((a, b) => b.r - a.r); return hits[0] && hits[0].share >= 0.5 ? { ...hits[0], more: hits.slice(1).filter((h) => h.r > hits[0].r * 0.35).slice(0, 2).map((h) => RQ.KB_EN[h.id].q) } : null; };
  RQ.kbEn = () => enP || (enP = fetch("assets/js/inredning-en.json?v=" + (String(window.RQ_TOOLS_SRC || "").split("v=")[1] || "1")).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => { RQ.KB_EN = d; }).catch((e) => { enP = null; throw e; }));
  RQ.kbAnswer = (text) => {
    const t = norm(text), words = t.trim().split(" "), en = RQ.KB_EN && RQ.isEnglish && RQ.isEnglish(text) ? RQ.KB_EN : null;
    let best = null;
    RQ.KB.forEach((e) => { if (en && !e.site) return; const s = scoreOf(e, t, words); if (s && (!best || s > best.score)) best = { e, score: s }; });
    if (en && !(best && best.score >= 20)) { const m = enBest(text), e = m && RQ.KB.find((x) => x.id === m.id); if (e) best = { e, score: 1 + m.share * 5, en: true, more: m.more }; }
    if (!best) return null;
    const e = best.e, a = best.en ? en[e.id].a : typeof e.a === "function" ? e.a() : e.a;
    return { e, score: best.score, strong: best.score >= 3, sure: best.score >= 20, text: a, go: e.go ? { route: e.go[0], label: e.go[1] } : null, cats: e.cats || [], en: !!best.en, more: best.more || [] };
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
