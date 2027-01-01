# RumIQ – överlämning till Claude Code (26 november 2026)

Det här dokumentet beskriver var arbetet står när bygget flyttar från Claude-appen till Claude Code. Läs `CLAUDE.md` i repots
rot för regler, bygge, tester och arkitektur.

> Filerna i `briefs/` och `granskningar/` skrevs i den gamla miljön. Där står ibland sökvägar som `/home/claude/wt20` eller
> `/home/claude/v15/...`. De finns inte längre. Det som gäller är grenarna nedan och filerna i den här mappen.

## 1. Tidigare: v15.6 (commit c4c7aadd)
https://adamkajlindberg-22.github.io/rumiq-storefront/

Bekräftat på riktiga enheter (BrowserStack, iPhone 18 Pro, iPhone SE iOS 15 och Galaxy S26):
- ny rubrik "Ditt hem. Din vision. Din stil."
- ärlig AI-förhandsvisning för gäster
- Svep på Android
- länkfältet "Vad tycker du?"
- inga dubbla "Vardagsrum 2"
- "Inred åt mig" stämmer med rummet
- lampan från produktsidan hamnar på bordet
- iPhone SE-sidorna fungerar

## 2al. Varv 2: hela vägen en gång till, på andra sätt (1 jan 2027, publicerad 1 jan, commit e90c448)
Tabellen står i `lanseringskoll.md`. Det viktigaste att känna till:

- **Ett säkerhetshål är stängt.** En gjord länk till butikens filter kunde köra främmande kod (sedan 19 dec). Rättningen är publicerad och provad på den publicerade sajten.
- **Sidornas lås** (Content-Security-Policy) skrivs av `lock()` i `tools/build.py`. En ny tjänst utifrån måste in i listorna där (skript: `SCRIPT_HOSTS`), annars stoppas den.
  Skriv aldrig `onclick="…"` eller annan kod i attribut: låset stoppar det.
- **Uppslag med kundens ord** (sök, filter, adresser) görs i objekt som börjar med `__proto__: null`. Annars svarar de på ord som "constructor".
- **Långa listor** ritas med `RQ.gridMore` (`app.js`): en omgång i taget, "Visa fler (N till)", och Bakåt visar lika många på samma ställe.
- **Texterna i Google** ligger i `tools/seo.json`. En sida kan ha `"catalog": {…}` (gäller när det riktiga sortimentet är inne) och `"open": {…}` (gäller när butiken är öppen). Bygget väljer.
- **Kategoriernas texter** blir allmänna när det riktiga sortimentet är inne och kan skrivas i Shopify, se `produkter.md`. Dukningsfilmen visas bara medan sakerna i den säljs (`RQ.tableSold`).
- **Byggda sidor innehåller inga datum.** Webbläsaren räknar ut dagens.
- **Mejlen** följer `config.js`. När företagsuppgifterna är ifyllda ska alla nio klistras in i Shopify en gång till.
- **Spara rummet** finns nu i Mitt rums huvudvy, även för gäst. Ett sparat rum följer med av sig självt: sakerna i `hem.js`, bilden i `room.js` (`R.saveRoom`, `R.kept`, `freshen`).
  Samma rum tar bara en plats, hur många gånger man än sparar.
- **Nya tester**: `tiden`, `sakerhet`, `forminska`, `sidkod`, `manga` och `spara_rum`.

## 2ak. Lanseringskollen: allt, en sak i taget (29–31 dec, publicerad 31 dec, commit 10f2271)
Hela projektet gicks igenom i 18 delar. Varje del har samma sju krav och ett eget bevis: `lanseringskoll.md`. Det viktigaste att känna till:

- **En brytare för öppen butik.** `open` i `config.js` styr texter, kassa, sökmotorer och besked. `tools/redo.py` säger vad som saknas.
- **Vägen in för riktiga produkter.** `tools/hamta_produkter.py` hämtar sortimentet från Shopify och gör bilderna, `tools/kolla_kassan.py` provar
  rabatter och frakt. Guiden är `produkter.md`. Hela sajten är provad med ett påhittat sortiment i `test/vagen_in.py`: slutsålt, rea, storlekar, färger, långa namn.
- **Storlek och färg** följer med överallt: listor, Svep, Mitt rum, AI-bilden, looks, varukorg, delade länkar. Hjälparna ligger i `commerce.js` (`S.variantsOf`, `S.unit` och grannarna).
- **Kassan** (`shopify.js`): dagens pris och lager, Shopifys kassa, tacksida, presentkort och tvåstegsånger enligt lagen.
- **Juridiken**: omskrivna texter, ny sida `juridik-tillganglighet/`, ingen cookieruta så länge `trackers` i `config.js` är tom. En jurist ska läsa allt före öppning.
- **Appen**: `sw.js` har två minnen (sidor och skript för sig, bilder för sig), och `assets/version.json` får en öppen app att byta till ny version vid nästa länk.
- **Servern**: steg 1–3 i `studio-server.md` avsnitt 31 är driftsatta 31 dec (AI-bilderna, skyddet i databasen, abonnemangen). Steg 4–7 (inkorg, lager, vakt) väntar på ett konto hos Resend. Förslagen ligger i `supabase/`. `supabase/skema.sql` är en kopia av databasen utan kunduppgifter.
- **Nya tester**: `oppen_butik`, `kassa_shopify`, `vagen_in`, `inkorg`, `betalning`, `ai_server`, `databas`, `vakt`, `information`, `appen` och `startsidan`. Vad var och en vaktar står i `CLAUDE.md`.

## 2aj. Långsamt nät, ifyllda formulär, fullt minne och vriden telefon (29 dec, publicerad 10ea34a)
- **Tidiga tryck.** På långsamt nät syns sidan flera sekunder innan koden har kommit. Tryck, valda foton och text gick förlorade.
  Nu tar ett litet skript i `tools/shell.html` (`window.RQ_EARLY`) emot dem, och `early` i `app.js` gör dem när sidan är klar.
  - Knappen svarar direkt (`.early`) och den tunna linjen högst upp visas. Samma knapp räknas en gång även vid dubbeltryck.
  - Länkar följs som vanligt. Ett formulär som skickas tidigt hamnar aldrig i adressen.
  - Kommer koden aldrig: "Sidan kunde inte laddas klart" med en knapp för att ladda om.
  - Knappar hittas igen på id, `data-…`, namn och text. En ny knapp i en lista behöver alltså något av det som skiljer den från grannen.
- **Sidan står still när koden kommer.** Tidigare hoppade den till toppen om man hade hunnit skrolla. Nu stannar den där man läser
  (`seenAt` i `render`). Sidhuvudet har sin bakgrund och sidan sin klass på `body` redan i bygget, och Tavelväggen har sin
  telefonform från början (`html:not(.ready)` i `site.css`).
- **Verktygens kod hämtas direkt** på verktygens egna sidor (`TOOL_ROUTES` i `tools/build.py`). Ett nytt verktyg läggs till där.
- **Formulär minns.** `RQ.keepForm(form, namn, [undantag])` i `commerce.js`: kassan och kontakt. Skapa fritt har samma sak för sin ruta.
  Sparas bara i fliken, aldrig bocken för villkoren. Töms när det är skickat, vid utloggning och när fliken stängs.
- **Fullt minne i webbläsaren.** Det som inte får plats hålls av sidan (`S.store.mem`) tills den stängs, och det sägs.
  Tidigare gick Mitt rum inte att öppna alls. "Sparat" sägs bara när det verkligen är sparat.
- **Vriden telefon.** Rumsbilden i Placera och skapa visar samma del av rummet efteråt.
- **Test:** `test/tidiga_tryck.py` (delarna `tryck`, `las`, `former`, `fullt`, `vrid`).

## 2ai. Länkar som skickar med något till nästa sida (28 dec, publicerad 6af14fc)
- **Felet:** på telefon, och på dator med rörelser avstängda, ritas nästa sida inne i själva klicket. Det som en senare
  klick-lyssnare sparade kom då för sent. Följden innan rättningen:
  - "Se den på väggen" öppnade Tavelväggen utan just den affischen (när verktyget redan hade öppnats en gång).
  - "Spåra min beställning" och "Ångra köpet här" öppnades utan beställningens nummer.
  - "Beställningen finns i Min profil" öppnade översikten i stället för Beställningar.
- **Rättningen:** listan `HAND` högt upp i `app.js` sparar det som ska med, på `window` och före alla andra klick-lyssnare.
  En ny länk som ska skicka med något läggs till där, inte i en egen lyssnare.
- **Test:** `test/skicka_med.py` (telefon, dator, dator med rörelser avstängda).

## 2ah. Tavelväggen, ärligare sök och chatt (28 dec, publicerad ab28195)
- **Tavelväggen** (`tavelvaggen/`, `assets/js/tavla.js`): egna bilder eller våra affischer i ram på väggen, i skala. Över soffan, på en tom vägg eller i kundens eget foto (dra ett streck över möbeln och skriv hur bred den är). Åtta upphängningar, fyra ramar, byt storlek och plats per ram, mått för varje spik (från mitten och uppifrån), ladda ner måtten som en sida, dela, köp affischerna. Allt stannar i webbläsaren (`rumiq-tavla`, `rumiq-tavla-bild`; läggs undan vid utloggning).
  - Upphängningarna ligger i `LAY`, väggarna i `PLACE`. En vägg smalare än 225 cm märks ut i bilden i stället för att skalas, annars hamnar ögonhöjd utanför bilden.
  - Vägar dit: Studio, menyn, sidfoten, sökningen, Måtthjälpen (Tavla), affischernas produktsidor ("Se den på väggen"), chatten och vanliga frågor.
- **Chatten**: 251 råd (alla på svenska och engelska) och fler svar om köpet: orderbekräftelse, inte hemma, betalsätt, ändra beställning, tygprov, kundklubb. När den inte vet säger den det och visar närliggande frågor ("Menade du"). `RQ.kbNear` hittar dem, `RQ.priceWords` läser "under hundralappen".
- **Sökningen**: fler synonymer och färger. När inte alla ord träffar står det vad resultatet gäller ("Det här har vi när det gäller **matta**"), och finns inget visas ett svar eller ett verktyg i stället för fel varor.
- **Bred skärm**: texten och sidan växer över 1680 px (`--wmax`, `html{font-size}` i `site.css`).
- Startsidans dukning visar bordet i tre steg i en egen bild (`assets/img/duk/steg-*`), och Studio har fyra kort per rad på dator. Sidfoten har en egen kolumn för Studio.
- Test: `test/tavla.py`, `test/sok_chatt.py`.
- Kan fyllas i när grundaren bestämt det: `delivery.returnCost` (vem betalar returfrakten) och `delivery.deliveryArea` (vart levererar vi) i `config.js`. Chatten använder dem direkt.

## 2ag. Punkterna i rumsbilden öppnar produkten (publicerad 27 dec, commit 251f944)
Grundaren såg att punkterna och prislapparna i bilden "Hela rummet" (startsidan och Mitt rums tomma sida) inte gick att trycka på. Nu är varje punkt en länk till sin produkt (`demoFig` i `home.js`, `.rh-tag` i `site.css`), med samma prick som i Looks och en liten pil i lappen. På telefon syns prickarna igen, 44 px att trycka på. Regel: visa aldrig en prick eller prislapp i en bild som inte leder någonstans. Test: `v15r5_butik.py`.

Samma dag, efter det (publicerat, commit 55a2674): grundaren ville inte ha några prickar i bilden före svepet (de låg dessutom lite fel). De är borttagna helt. Bilden före är ren i knappt en sekund, sedan glider den över, och produkternas punkter kommer med svepet. Lägg inte tillbaka dem. Test: `v15_10_utv.py`.

## 2af. Verktygen förstår kundens rum (publicerad 27 dec, commit fdb3fa8)

- **Mitt rum läser av kundens foto.** Golv, vägg, bord, soffa, säng och fönster hittas i bilden, och sakerna hamnar på rätt plats i ungefär rätt storlek. Förut gissade verktyget, och en tavla kunde hamna mitt på fönstret. Det händer i webbläsaren: `assets/js/syn.js` startar `assets/syn/syn.js` (egen tråd) med en liten modell i `assets/syn/`. Resultatet ligger i `room.karta`. Går det inte att läsa av fungerar rummet som förut. Inget foto skickas.
- **Måla väggen** (`mala-vaggen/`, `assets/js/mala.js`): ny färg på väggen direkt i ett foto eller exempelrum. 24 färger och egen färg, ljusare/mörkare, Håll för före, pensel för kanterna (eget foto), Ladda ner, Dela och "Ställ in saker i rummet", som tar med det målade rummet till Mitt rum. Gratis, utan konto och utan AI-bilder. Väggens kant räknas ut i en egen tråd (`vagg.js`) så att sidan inte hackar.
- **Måtthjälpen** (`matthjalpen/`, `assets/js/matt.js`): rätt storlek på matta, gardiner, tavla och duk, ritad i skala efter kundens mått, med samma råd som stylisten ger. Varorna får ett ärligt besked: passar, eller varför inte. Produktsidan minns svaret ("Till soffan på 220 cm").
- **Inför riktiga produkter**: "Ryms den hos dig?" på produktsidan gällde bara fyra inskrivna exempelvaror. Nu läses måttet från varje vara (`size` i `data.js`, senare Shopify). Matta, gardin, tavla och duk känns igen på namnet (`RQ.sizeKinds` i `app.js`). Varor utan mått får inget påhittat besked.
- Studio har tre stora kort (Mitt rum, Skapa fritt, Måla väggen) och en rad rutor, där Måtthjälpen är ny. Stylistens råd om mått och väggfärg har knappar dit.
- **Juridik**: modellen är Googles DeepLab (Apache 2.0, `assets/syn/LICENSE.txt`), tränad på bildsamlingen ADE20K. Ta med det i den juridiska genomgången. Så görs modellfilen: `tools/syn/README.md`.
- **"Föreslå saker" i eget foto** föreslår bara sådant som har en plats i bilden (`lacks` i `room.js`): ingen kudde vid ett skrivbord, ingen gardin framför ett bord, aldrig två tavlor på samma ställe. En sak kunden själv valt men som saknar plats väntar bredvid, och raden säger varför. Hittar avläsningen inget bord lär sig rummet av kunden: flyttar man en lampa till bordet ställs nästa sak bredvid den.
- **Kundens rumsval vinner** över vår gissning från fotot (`room.gt`, `R.openType`). Ser vi en säng heter rummet "Sovrum" i profilen i stället för "Mitt rum"; kunden kan byta namn.
- **Placera och skapa på telefon**: Skapa bilden och Köp allt ligger i en list längs nederkanten, så att inget sticker fram bakom.
- Test: `test/mala.py`, `test/matt.py`, `test/eget_foto.py`. Äldre rumstest (`studio_rum`, `v15_mitt-rum`, `v15r3`-`v15r5_rum`, en del av `helhet`) blockerar `assets/syn/` och provar vägen när ett foto inte går att läsa.

## 2ae. Trygg inloggning och kortare profil (28 dec, publicerad, commit 4f99ee6)

- **Två personer på samma dator** blandas inte ihop. Förut fick nästa person som loggade in den förras rum, beställningar, bilder och samtal, även in i sitt eget konto (bevisat i den gamla koden). Nu läggs det personliga undan per konto vid utloggning (`putAside`/`arrive` i `auth.js`, `rumiq-owner` och `rumiq-aside`) och kommer tillbaka när samma person loggar in. Det gäller också fotot man arbetar med. Bilder och projekt är märkta med vem som gjorde dem (`who`). Det en gäst har sparat följer med in i kontot som förut.
- **Ta bort konto** tömmer även bilderna och projekten i webbläsaren, men rör inte det någon annan har där.
- **Öppen sida eller app** hämtar det nya från kontot när man kommer tillbaka till den eller får nät igen (`back` i `auth.js`, som tätast var 20:e sekund). Profilen ritas om med samma flik öppen.
- **Ny enhet**: profilen visar rummen direkt efter inloggning. Förut kunde den säga "Skapa ditt första rum" till någon som har rum.
- **Många rum och bilder**: nio rum, sex rum med bilder, åtta projekt och fem mått visas först, resten bakom "Visa alla" och "Visa fler". Med 30 rum blev profilen förut 27 skärmar lång på telefon.
- **Studio Plus och Pro**: ny rad "Bilderna finns på alla dina enheter". På surfplatta fyller Pro sin egen rad.
- Texter: inloggningssidan, Mina listor, lösenordsinloggning och "Vi når inte ditt konto" stämmer med hur det fungerar.
- Test: `test/tva_personer.py`.

## 2ad. Kontot följer med kunden (27 dec, publicerad 27 dec, commit 863e602)

- **AI-bilderna följer med kontot**: en sparad bild från Mitt rum eller Skapa fritt syns på alla kundens enheter, med bilden före. Förut fanns den bara i webbläsaren där den gjordes. Orden kunden skriver i Skapa fritt sparas aldrig på servern. Kräver serverfunktionen `ai-library` (`studio-server.md` 23), som är driftsatt sedan 27 dec. `RQ_CONFIG.studio.serverLibrary` är `true`.
- **Rum försvinner inte**: förut vann den ena enhetens hela uppsättning, så ett rum kunde försvinna vid inloggning (bevisat i den gamla koden). Nu slås rum, listor, hjärtan och looks ihop sak för sak (`joined` i `auth.js`, minnet `rumiq-sync-base`). Det som tas bort på en enhet blir borta på båda. Ett nytt eller ändrat rum skickas direkt.
- **"Ta bort allt"** tömmer webbläsaren och loggar ut. Kontot är kvar, och rutan säger det.
- **Dela heter Dela** på AI-bilden och i profilen. "Vad tycker du?" är kvar i rummet och i Svep. Bilden med före och efter erbjuds i länkens egen ruta, så att inget täcker länken.
- **Eget foto** sparas som "Mitt rum", inte som "Vardagsrum". **Nästa steg** efter en bild är att köpa sakerna, inte att välja stil eller budget.
- **Skapa fritt från profilen** öppnar det projekt man trycker på. Förut kunde sidan öppnas utan det.
- Test: `test/tva_enheter.py`, ett konto på två enheter genom hela kedjan.

## 2ac. Sista kontrollen (26-27 dec, publicerad 27 dec, commit 0c0e3f1)
- **Bildtjänsten pausad**: är saldot hos fal slut (eller nyckeln nekad) svarar servern `paused` och sajten säger "Bildskaparen är pausad en stund", utan Försök igen. Ingen bild dras. Se `studio-server.md` 22. Grundaren fyller på hos fal; ingen riktig bild har blivit klar än.
- **Nekat kort**: Min profil säger "Betalningen gick inte igenom." med knappen Uppdatera kortet (`past_due`, `unpaid`, `incomplete` från Stripe). Förut såg allt ut som vanligt.
- **En bild som inte blev av**: rutan har alltid Försök igen när ett nytt försök kan hjälpa. Efter `provider_failed` får försöket en ny nyckel; servern minns den gamla som misslyckad och hade annars svarat fel varje gång.
- **Slut på bilder**: "Inga bilder kvar" i stället för "0 bilder kvar". Skapa fritt säger när gratisbilderna där är slut men det finns kvar i Mitt rum.
- **Sökrutan** på små telefoner klipper inte orden.
- Provat utan fynd: 168 adresser på svenska och engelska, trasig sparad data, borttagna varor i korgen, webbläsare utan lagring, årsskifte, skottdag, sommartid och jul.
- Test: `test/kontolagen.py`. `test/v16_gransk.py` når inte längre den riktiga servern.

## 2ab. Finrundan: ingenting ska lagga (26 dec, publicerad, commit 139b515)

Allt mättes med processorn fyra gånger långsammare än normalt (telefon). Filmfilerna är oförändrade.

- **Scrollfilmerna** (start på dator och dukningen): framåt *spelas* filmen i den takt skrollen ber om (`RQ.filmRun` i `home.js`,
  används också av `duk.js`), i stället för ett hopp per bild. Bakåt hoppas det som förut. Vägrar webbläsaren spela hoppas det åt båda håll.
  Mätt utan grafikkort: 12 bilder per sekund före, 35-47 efter. Omkodning med tätare nyckelbilder provades: större filer utan vinst, används inte.
- **Rummet**: en sak som dras ritas en gång per bildruta och ligger på ett eget lager (`.drag`). Meddelandets plats skrivs på `#toast`,
  inte på `<html>` (det räknade om hela sidan vid varje skrollsteg).
- **Kliv in i rummet**: lagren laddas upp ett i taget, måtten läses en gång per storlek, och en maskin som inte hinner med får en något
  mindre bild att rita (`pace` i `djup.js`). En maskin som hinner med får full skärpa.
- **Skrollning**: sidans läge läses en gång per skroll. Vid snabb skroll visas innehållet direkt, utan att tona in.
- **Stilmallen**: `spread_is` i `tools/build.py` skriver ut `:is(h2,h3)` sist i en väljare, och `::view-transition-…` har `html` framför.
  Annars provas de reglerna mot varje element på sidan.
- **Profilen**: riktiga knappar för Studio Plus och Pro, och ett kort med bild när det inte finns några beställningar.
- Längsta stopp vid laddning, före och efter: butiken 586 till 177 ms, Mjuk kväll 662 till 276 ms, start 333 till 177 ms.
- Test: `test/foljsam.py`.
- Rättat efter publiceringen (publicerat, commit de9d513): Abonnemang i profilen skrev "undefined bilder kvar" och "Gratis" när AI-servern inte svarade.
  Nu står det "Vi når inte ditt abonnemang just nu." med knappen Försök igen (`renderAccount` och `balanceLine` i `ai.js`).

## 2aa. Helhetsrundan (26 dec, publicerad, commit 2e500b8)

Hela kundresan på telefon och dator, med extra vikt på det som syns mer sällan: efter köpet, tomma sidor, kassans fel, eget foto.

- **Rättat fel:** den som ångrade en av flera varor fick hela köpet markerat som ångrat och kunde inte ångra resten. Nu går det att ångra en del i taget (`S.orderLeft`, `S.lineKey` i `commerce.js`). Äldre sparade beställningar läses rätt.
- **Beställningar** visar varorna med bild och summa, och har "Se den i ditt rum", "Köp igen" (rätt färg och antal), Spåra och Ångra.
- **Tacksidan** har två nästa steg och fyra saker som passar till det man köpt.
- **Profilen:** förnamn och efternamn i egna fält. Tom Sparat-flik är ett kort i stället för fem tomma rutor. Översikten visar det sparade som små rutor på bilden.
- **Moodboard** kan börja med det man sparat ("Börja med det jag sparat").
- **Eget foto:** en lampa eller vas nekas inte längre. Den har en egen rad, läggs till med ett tryck och kunden pekar ut bordet i bilden.
- Tom delad lista visar våra favoriter, gamla adressen jamfor går till Sparat, och engelska texter är kompletterade (`runda7.json`).
- Test: `test/helhet.py`.

## 2ö. Bildrundan (25 dec, publicerad, commit c2f1a24)
Grundaren: "Allt ska vara i absolut toppskick såsom bilder, bakgrunder, exempelbilder, funktioner, verktyg." Inga krediter användes.
- **Frilagda saker** (`assets/img/cut/`): kuddar, plädar, gardin, matta, sängkläder, burkar, vas, pump, porslin, bestick, dukar och servetter är nya, tagna ur våra egna 4K-bilder. `-rum` finns bara för kudden, `-sang` är pläden och linnet som ligger på sovrummets egen säng.
- **Exempelrummen**: `rum/vardagsrum-tomt-*` och `rum/sovrum-tomt-*` används där man placerar saker (`RQ.SAMPLE_ROOMS`). `rum/vardagsrum-*` och `rum/sovrum-*` är möblerade och visas på sidorna. Vardagsrummet är samma rum som i startsidans film, och prickarna på rumssidan visar våra egna saker.
- **Rumskartorna** (`MAPS` i room.js) är uppmätta på nytt. `INROOM` och `LAY` styr hur saker ligger i just det rummet. Ett rum som sparats före bytet (`pic` saknas) öppnas i den nya bilden med sakerna på sina platser.
- **Prickarna** på rums- och looksbilder följer bilden, som ritas lite större än sin ram (`--zoom`). Förut låg de upp till ett tjugotal pixlar fel på dator.
- **Rättat**: antalet saker som får plats stämmer nu alltid med redigeraren, och ett nyp med två fingrar fungerar även om det andra fingret hamnar på en knapp.
- **Delningsbilderna** `og.jpg`, `og-svep.jpg` och `og-svep-solo.jpg` har den nya loggan.
- Test: `test/bilder.py`.

## 2å. Designrundan (25 dec, publicerad)
- **Looks:** sidan öppnar med en stor look (Mjuk kväll, den man kan kliva in i). `lookFeature` i `flow.js`. De andra ligger under, och "Bygg din egen look" är ett kort bland dem.
- **Butik:** en look över hela raden efter 12 och 24 saker, bara när inget filter är valt (`RQ.lookBreak`). På telefon ligger kategorierna i en rad under rubriken (`.cat-rail`).
- **Mitt rum:** inga lådor i lådor vid starten. Raden om konto ligger sist när det inte finns något sparat.
- **Vanliga frågor:** sökfält. Finns ingen träff öppnas chatten med frågan.
- **Om RumIQ:** berättas i bilder (`page()` i `content.js`), med samma texter som förut.
- **Mörkt tema:** varma toner i stället för blågrå, ljusa rutor bakom sakerna på lookkorten.
- **Chattknappen på dator** blir en ikon när man scrollar.
- Test: `test/design.py`.

## 2. Senast: v15.9 (Svep) och v15.10 (utvärderingen 27 november)

**v15.9, publicerad 27 november (commit 2f2d3f3):** Svep med filter (typ, stil, budget, Nyheter), Älskar, Svep-paket och
Gruppris 10 % från tre saker, stil per typ, looks- och duellkort, kortet "I ditt rum", summan för det sparade och den egna
rösten på resultatet. Underlag: dokumentet "Svep – analys och plan för att göra den unik".

**v15.10, utifrån "RumIQ – utvärdering inför publicering med riktiga produkter" (betyg 7,5):**
- Svep börjar med tre knappar (Nej, Köp, Spara). Ångra kommer efter första svaret, Älskar och Mitt rum efter tre.
- Rumsförslaget visar Svep-paketets pris med det ordinarie priset överstruket bredvid.
- /studio/ är en egen sida: "Var ska jag börja?" (Svep, Hitta rätt, Mitt rum) och resten av verktygen.
- Förstasidans topp är lugn (bild, rubrik, två knappar, grundarens beslut). Verktyget visas i "Prova produkterna i ditt
  rum": tre nålar pekar ut platserna, sedan glider bilden över till rummet med sakerna.
- Cookierutan på förstasidan (telefon) är smalare, ungefär en tiondel av skärmen.
- Produktsidan: mått och en bild i skala (bredvid ett A4-papper, en person eller en soffa) när måtten finns. Leveranskollen
  säger att varan kan skickas som present och, från november, sista dag för leverans före jul (målet, utifrån config.js).
- Mitt hem: menyn visar bara delar som har något. De tomma ligger ihopfällda under "Här hamnar också".
- Rummet som projekt: kvar av budgeten, och "Markera som klart".
- "Veckans rum" på förstasidan: en look per vecka som provas i sitt rum med ett tryck.
- "Föreslå saker" i Placera och skapa sprider sakerna över rummet, inte fyra vid samma bord.

**Kvar efter v15.10 (tekniskt):** Dela upp huvudskriptet så att förstasidan laddar under 100 kB komprimerat. I dag:
site.min.js cirka 217 kB komprimerat. Största delarna: room.js (52 kB), app.js (37 kB), svep.js (27 kB) och ai.js (21 kB).
Plan: 1) ai.js till verktygsskriptet, och Mitt rum väntar på det som Hitta rätt gör i dag; 2) room.js delas i en kärna
(rummet, scenen, API:t som produktsidan använder) och redigeraren (Placera och skapa, bladet, väljaren); 3) svep.js och
myhome.js laddas när sidorna öppnas. Varje steg kräver hela testsviten, eftersom Mitt rum är kärnan.

**Kvar som kräver grundaren eller Shopify:** produktdata (mått, yta, frilagd bild, rum, stilar, färgtoner, leveranstid),
rabatterna i Shopify (Svep-paket, looks, nyhetsbrev), betalning (Klarna, Swish), AI-bilden, inloggning och synk,
företagsuppgifter, omdömen och "Så blev det hemma", användartest med fem personer per kundtyp.

**Beslut 27 november:** ingen "Se det hemma"-garanti (grundaren).

## 2b. v15.8 (commit fbfdd37, 27 november)

v15.7 (Placera och skapa och Svep 2) och v15.8 är publicerade. v15.8 bygger på utvärderingen av hela sajten
("RumIQ – granskning av hela sajten (v15.7) mot marknaden"), två oberoende granskningar och en buggjakt.

**Buggjakten:** 140 sidor på telefon och dator, i kvällsläge och på engelska. Den hittade inga skriptfel och inga trasiga
sidor. Alla 28 testfiler är gröna.

**Ändrat i v15.8:**
- **Namn (grundaren 28 nov):** ett namn, "Mitt rum", och en knapp i sidhuvudet och i telefonmenyn. Inloggad öppnar knappen din sida (adressen mitt-hem/). Grundaren 22 dec: för en gäst öppnar den rumsverktyget, inte inloggningen. Rumsverktyget nås från produktsidan ("Prova i Mitt rum"), Studio och din sida. "Mitt hem" och "Sparat" används inte.
- **Cookierutan:** på telefon en smal rad under sidhuvudet, utom på förstasidan. Den täcker aldrig knappar.
- **Placera och skapa på telefon:**
  - Rumsbilden tar ungefär halva skärmen, och man sveper i sidled.
  - "Skapa bilden" ligger ovanför docken och kliver undan när en sak är vald.
  - Ett tomt rum visar "Föreslå saker" och "Lägg till en sak" direkt på bilden.
- **Svep-resultatet:** en huvudknapp och en total. Resten ligger under "Fler val".
- **Mitt rum före ett rum:** tre sätt att börja (Svep, Svep tillsammans, stylisten). Ingen separat Studio-sida, eftersom
  det hade blivit ett namn till.
- **Förstasidan:** "Prova produkterna i ditt rum" kommer som andra sektion, mörk och helbredd. Kortet heter
  "Prova det här rummet".
- **Mitt hem:** med sparade saker men inget rum kommer det sparade först.
- **Bakåt-knappen:** fungerar mellan Justera själv och Placera och skapa, och stänger rumsbladet i Mitt hem.
- **Text:** "står på bordet", "ligger i soffan", "en verklighetstrogen bild". Engelska finns för allt nytt.

**Kvar:**
- I Mitt hem kan formuläret fortfarande ta plats när man saknar rum och sparade saker.
- Kontroll på riktiga telefoner: BrowserStack-kontots testtid är slut, och grundaren har sagt att det får vänta.
- Allt som kräver Shopify, servern eller grundarens beslut: produkter, mått, omdömen, betalning, AI-bilden,
  att ta bort det som står i rummet, synk, klubb och prisgaranti.

## 2c. Genomgången 3 december (commit e43e582, publicerad)

Hela sajten granskades (konto/innehåll, butik/köpresa, rumsverktyg/Svep). Rättat: delad lista, ångra borttaget rum,
bakåtknapp efter inloggning, flikrubriker, mobilmenyn när man är inloggad, ärliga texter om vad som sparas var,
Leveranskollen säger att tiderna är ett mål, varukorgen visar egna varor först, Butik-menyn stängs inte vid klick,
filter stängs med Bakåt, "/" öppnar sök överallt, utskrift, större tryckytor, Ångra i Mitt rum erbjuds bara medan inget
annat ändrats, Svep-räknaren följer med, tomt Svep-filter säger det, textsöket (ordning/ullblandning), mattans storlek i
förhandsvisningen. Engelska texter i `tools/i18n-add/genomgang.json`. Alla 34 testfiler gröna.

Kvar-listan gjord samma dag (grundaren: "gör kvar att göra listan och publicera sen"):
- Placera har länken "Justera storlek och läge själv" till redigeraren; Bakåt går tillbaka till Placera.
- Eget foto: en tavla hänger på väggen från början (ROWK utan wall); övriga saker står kvar i raden på golvet.
- Bakåt stänger resultatbladet (#aiSheet är ett lager i RQ.layers) och förstoringen på telefon.
- Bladet "Lägg in ditt rum" säger före bildvalet att egen bild kräver konto.
- Butikens filter och sortering ligger i adressen (?cat=..&room=..&price=..&tone=..&sort=..). Bakåt och omladdning visar
  samma lista, en vanlig länk till butiken visar allt. Med #-adresser används sessionslagringen som förut.
- Engelska: nålarnas etiketter och "stil per typ".

Inte gjort:
- 3D-visningen är avstängd sedan 19 december (grundarens beslut: de ungefärliga modellerna såg billiga ut). Filerna ligger kvar i `assets/3d`. Riktiga modeller av de riktiga produkternas bilder kan läggas i `RQ.MODELS` i `data.js`, men först efter ett prov med pris som grundaren godkänt.
- Stylisten och Svep tillsammans kräver konto (medvetet).
- Tryckytor under 44 px finns kvar på några textlänkar (.tlink, .link).

## 2d. Helhetsgenomgången 9 december

Betyg: utseende 9, produktsidan 9, verktygen (idén) 9, enkelhet 6, redo att sälja 3. Produkten håller hög klass;
det som håller tillbaka är att inget går att köpa än.

Gjort 9 dec:
- Sidfoten fälls ihop under sina rubriker på telefon (knapp i rubriken, `aria-expanded`). På dator är allt öppet.
- Förstasidan på telefon: sex favoriter i stället för åtta, och Mitt rum-sektionens tre steg döljs (bilden visar dem).
- Verktygen var redan samlade i tre på Studio (Svep, Hitta rätt med stylisten och Mitt rum). Ingen ändring behövdes.
- Kategorier med få produkter visar redan "Mer som passar". Ingen ändring behövdes.

Kvar, i ordning:
1. **Bevisa AI-bilden** i Mitt rum hela vägen, med ett riktigt konto (grundaren gör första bilden).
2. **Säljbar butik** (grundaren): Shopify med riktiga produkter och leverantörens produktbilder (AI bara för rumsbilder),
   Klarna och Swish, företagsuppgifter, villkor och returadress.
3. **Förtroende**: omdömen från första ordern (t.ex. Trustpilot), ett ansikte på Om oss.
4. **Sortiment**: cirka 80–150 noga utvalda produkter vid lansering.
5. **Mätning med samtycke**, för att se vilka verktyg som leder till köp. Kräver att grundaren väljer tjänst.
6. **E-post**: påminnelse om glömd varukorg och "nu finns den igen". Kräver e-posttjänst.
7. **Pinterest**: delbar rumsbild med RumIQ-namnet.
8. Vänta med: app i App Store, mer arbete på engelska versionen och nya verktyg tills butiken säljer.

Andra genomgången 9 dec (fart och sortiment):
- **Farten är mätt och räcker.** Telefon med långsam 4G (1,6 Mbit/s, 150 ms fördröjning) och fyra gånger långsammare
  processor, komprimerat som på GitHub Pages: första bilden efter 1,6–2,1 s (förstasidan 2,1, butiken 1,6,
  produktsidan 1,8), blockerad tid 180–420 ms. Toppfilmen (6,5 MB på telefon) hämtas först när sidan är klar och
  vilar, och inte alls med datasparläge eller 2G/3G.
- **Dela inte upp huvudskriptet nu.** `room.js`, `ai.js`, `svep.js` och `flow.js` är 350 av 707 kB, men de används
  från produktsidan, varukorgen, sökningen och `hem.js`. En uppdelning sparar lite och riskerar Mitt rum.
- **Sortimentet lutar fel:** 14 av 33 exempelprodukter är dukning och kök. Löftet gäller saker man ställer i ett
  rum, så riktiga produkter bör främst vara lampor, textil, tavlor, förvaring och småmöbler.
- **Bilderna är ett löfte:** leverantörens produkter måste se ut som bilderna. Gör en provbeställning före lansering.

## 2e. Rummet först (13 december)
Grundaren sa ja till genomgångens förslag: förstasidan börjar med kundens rum, och sidor som få använder lämnar menyerna.
- Förstasidans huvudknapp är "Börja med ditt rum" (öppnar Lägg in ditt rum: ta en bild eller välj ett exempelrum). "Upptäck butiken" är kvar bredvid.
- Ordningen efter toppfilmen: favoriter, Mitt rum, rum, Looks, Svep, veckans rum, dukning.
- Magasin och Upptäck är borta ur telefonmenyn och sidfoten. Sidorna finns kvar och fungerar.
- Förstasidan är cirka tio skärmar på telefon (toppfilmen är tre av dem). Engelskan är inte avstängd.

## 2ä. Verktygen visar rummet (25 dec)

Publicerad 25 december (commit db5b665, rättning av Hitta rätt 183b91b).

- **Rumsförslaget är ett rum:** alla förslag (Svep, stylisten och chatten, Hitta rätt, profilen, Svep tillsammans) börjar med en bild av ett exempelrum med sakerna på plats. Tryck på bilden öppnar Mitt rum. `RQ.room.shot(typ, saker, antal)` ger märkningen, `RQ.room.sketch` ritar och `RQ.room.shotItems` säger vad som är med: högst fem saker, en lampa, och en gardin bara när den är ensam (platta urklipp ser fel ut). Det väljs innan rummet fylls, så att det som väljs bort inte tar någons plats. Inget sparas och ingen AI används.
- **Svep-resultatet är kort på dator också:** bild, antal och pris, listan bakom "Visa alla".
- **Hitta rätt:** "Så kan det se ut." med rummet före produkterna, och knappen tar med samma saker.
- **Placera och skapa:** "Ett annat förslag" byter hela förslaget med ett tryck så länge du inte ändrat något själv. Ångra tar tillbaka det förra. Knappraden på telefon flyttar sig när sidfoten kommer.
- **Skapa fritt:** ett inredningsråd i taget medan bilden görs (`TIPS` i `skapa.js`), och Dela, Ladda ner och Ny variant på en rad på telefon.
- Test: `test/verktyg.py`. Engelska: `tools/i18n-add/runda5.json`.

## 2å. Genomgång 4, 24 december: surfplatta, liggande telefon och engelska

Publicerad 24 december (commit 864343f).

- **Surfplatta** (sist i `site.css`): rubrikdelen i Svep, startvalen i Mitt rum, knapparna i Studio och de fem valen i Skapa fritt följer sidans kanter.
- **Liggande telefon** (`max-height:480px` och `orientation:landscape`): menyn längst ner är en låg rad, startsidan visar rubrik och båda knapparna direkt, inloggningen börjar med texten, och knapparna i Placera och skapa ligger i hörnet så att rummet syns.
- **Engelska** (`tools/i18n-add/runda4.json` och reglerna i `i18n.js`): de sista svenska orden är översatta, och 1,98 kr skrivs 1.98 kr.
- Test: `skarmar.py`.

## 2z. Genomgång 3, 24 december: två flikar, utan nät och småsaker

Publicerad 24 december (commit 849ab7f).

- **Två flikar** (`commerce.js`, `S.syncTabs`): varukorg, hjärtan och inloggning är desamma i alla öppna flikar. Förut skrev den ena fliken över det den andra hade lagt till. `S.remote` är sant när ändringen kom från en annan flik; då skickas inget till kontot en gång till.
- **Utan nät** (`sw.js`, slutet av PWA-delen i `app.js`): efter ett enda besök öppnas appen utan nät, även på sidor som aldrig öppnats (`standIn`). Sidan säger när nätet försvinner och kommer tillbaka.
- **Inloggad kund** (`RQ.fillMe`): e-post och namn är redan ifyllda i formulär som frågar efter kundens egna uppgifter. Det kunden själv skrivit ändras aldrig.
- **Studio Plus och Pro**: köpknappen är inte längre grå. Trycker man utan att ha kryssat i rutan visas vad som saknas, och inget köp startar.
- **Inloggningssidan** glömmer varför man blev ombedd att logga in när man går vidare till en annan sida.
- **Sidfoten** lämnar plats för chattknappen. Appens genväg "Mitt rum" går till verktyget, som huset i sidhuvudet.
- Tester: `tva_flikar.py` och `utan_nat.py`.

## 2y. Genomgång 2, 24 december: startsidan, stor text och engelska råd
Publicerad 24 december (commit dc77182).
- **Startsidan** har en egen del om Skapa fritt (`skapaHome` i `home.js`). En idé som kunden trycker på skrivs i fältet (`data-sk-todo`, tomt värde = länkens egen text). Den som är inloggad och har sparat något möts av "Välkommen tillbaka" och "Fortsätt där du slutade". Filmens skylt "Nytt i rummet" följer filmen på telefon, så att den inte visar en sak före bilden.
- **Chatten**: Bakåt stänger panelen (`RQ.layers.watch`). På telefon viker knappen undan med bottenmenyn när man rullar nedåt.
- **Skapa fritt**: varje produktförslag har en varukorgsknapp (`.sk-buy`). Efter ett foto syns idéerna ovanför skrivrutan. Fotot får sin storlek innan det laddas, annars rullar sidan fel.
- **Stor text, smal skärm, liggande telefon**: loggan behåller formen, Svep-kortet och köpraden går att använda. Reglerna ligger sist i `site.css`. `em` i mediefrågor följer kundens egen textstorlek.
- **Engelska råd**: alla 194 råd finns i `assets/js/inredning-en.json` (samma id som `inredning.js`) och hämtas först när någon skriver på engelska (`RQ.kbEn`). Matchningen (`enBest` i `kunskap.js`) väger varje ord i frågan. Ett nytt råd i `inredning.js` behöver också en engelsk post, testet säger till annars.
- Test: `test/aterkomst.py`.

## 2x. Granskning 24 december: systemen hänger ihop
Grundaren bad om en granskning av systemen, inte av exempelprodukterna. Publicerad 24 december (commit 4881749).
- **Sökrutan** hittar även våra verktyg och sidor (`TOOLS` i `app.js`), svarar på frågor (`answerIn`), förstår "lampa under 500" (`priceIn`) och mått. Finns inget säger den det och visar det närmaste.
- **Chatten**: poster i `kunskap.js` och `inredning.js` kan ha `re: [/…/]` för vanliga sätt att fråga. De vinner över nyckelord. Skriv dem snävt och prova även frågor som *inte* ska träffa.
- **Från fråga till bild**: `RQ.wantsToSee` och `RQ.seePrompt` ger länken "Prova på ditt foto". Den lägger önskan i `RQ.WISH`, och Skapa fritt öppnas med texten ifylld (`data-sk-todo`).
- **Svep** leder till "Se ditt eget rum i din stil". Nya märken visas som en rad i stället för en ruta ovanpå köpknappen.
- **Mitt rum** på mobil: raden med Skapa bilden går undan vid sidfoten (`.pl-go.aside`).
- **Engelska**: svaren om sajten finns i `tools/i18n-add/svar.json`. Råden om inredning på engelska: se 2y.
- Test: `test/svar.py`.

## 2v. Enklare konto och verktyg (24 december)
Grundaren: upplägget är bra, men svårt att förstå. Innehållet är kvar, presentationen är ny.
- **Min profil** (`hemsida.js`): var en sida på cirka 5 000 px i mobilen. Nu sex flikar, `data-mh-tab` och `data-mh-panel`: Översikt, Rum och bilder, Sparat, Beställningar, Abonnemang, Konto.
  - Översikten har ett nästa steg (`nextUp`), sex saker man kan göra och hur många AI-bilder som är kvar.
  - Fliken sparas i `history.state.hemTab`, så Bakåt går till fliken man lämnade. `RQ.hemShow(el)` öppnar fliken som en del ligger i; `#mh-…` och `data-hem-jump` fungerar som förut.
- **Verktygen** beskrivs efter vad kunden vill göra: `RQ.goals([...])` i `app.js` används på Studio-sidan och i översikten.
- **Tre korta steg** (`RQ.how([...])`) i Studio, Mitt rum och Skapa fritt.
- **Studio Plus-sidan** börjar med vad man får gratis och när ett abonnemang behövs.
- Engelska: `tools/i18n-add/enkelt.json`.

## 2u. Skapa fritt: bildchatten i Studio (23 december)

Grundaren 23 dec: Studio ska ha en öppen bildchatt för hela hemmet, inte bara för sortimentet. Sidan heter **Skapa fritt** (`skapa/`,
`assets/js/skapa.js`, `RQ.skapa`).
- Plats (rum, hus, trädgård, uteplats, fritt), foto, text. Varje bild bygger på den förra, med före och efter, ny variant, dela och ladda ner.
- Sortimentet: "Finns i butiken" när texten nämner en sak, "Från butiken" (högst fyra saker i bilden), köp under bilden och "Passar till din bild".
- En fråga ("Behöver jag bygglov?") besvaras gratis av kunskapsbanken och kan göras till en bild.
- Projekten sparas i webbläsaren (IndexedDB `rumiq-skapa`) och visas i Min profil. "Rensa allt" tar bort dem.
- Gratis konto: 3 av månadens 10 bilder. Studio Plus och Pro: alla.
- Påslaget 24 dec efter grundarens ja. `createLive: false` stänger av sidan. Servern står i `studio-server.md` avsnitt 20. Test: `test/skapa.py`.

## 2n. Startbilden även i webbläsaren (19 december)
- Appens startbild visas nu också i webbläsaren, på telefon och dator. Den består av R:et, RumIQ, löftet och ett tunt streck.
  - Den syns när man kommer till sajten, högst en gång per 30 minuter. Den syns inte på nästa sida.
  - I webbläsaren är den borta efter 1,5–2,6 sekunder, i appen som förut.
  - Sökmotorer, länkförhandsvisningar och testrobotar ser den aldrig.
- Koden finns i `tools/shell.html`, och testet är `test/v16_splash.py`.

## 2q. Upplevelsen före kontot (22 december)
Grundaren sa ja till "paket 1" efter en ny granskning som förstagångskund. En gäst mötte inloggningen innan löftet hade infriats.
- **Eget foto utan konto.** Spärren i bladet "Lägg in ditt rum" är borta (`room.js`). Fotot stannar i webbläsaren, och kontot kommer
  först vid "Skapa bilden". "Lägg in ditt rum" är första valet för alla.
- **Hjärtat utan konto.** Sparas direkt i webbläsaren, som i Svep. Gästen ser det på `onskelista/` ("Sparat"), med en lugn rad om
  konto. Vid inloggning följer det sparade med (listorna slås ihop i `auth.js`).
- **Huset i sidhuvudet** öppnar Mitt rum (verktyget) för en gäst och din sida för den som är inloggad. Raden `guestBar()` i Mitt rum
  leder till det sparade och till inloggningen.
- **Svep-resultatet** är ungefär två skärmar på telefon (var 4,5): stilen, rummet med köpknapp och det sparade först. Procent, färger,
  stil per typ, look och märken ligger bakom "Mer om din stil".
- Texten "när AI-bilderna är igång" var rätt på sajten. Den syns bara när AI-servern inte går att nå. Testat i `v15_14_eninloggning.py`.
- Nytt test: `test/v17_fritt.py`.

## 2r. "Kliv in i rummet" (22 december)
Grundaren såg provet på film och sa ja till att bygga in det på looken "Mjuk kväll". Sidan `look-mjuk-kvall/` börjar med rummet i helbredd:
fotot syns direkt, kameran glider in när man scrollar, prickarna följer sina saker och rummet lutar mjukt med musen eller fingret.
Köpknappen ligger på bilden från början. Under rummet står sakerna och priset.
- **Kod:** `assets/js/djup.js` (WebGL, eget, inga bibliotek). `RQ.djup.can(id)` avgör om looken får rummet, `V.look` i `flow.js` ritar sidan.
- **Första rutan är fotot självt**, så rummet tonas in utan att något rör sig.
- **Reserv:** minskad rörelse, sparläge och långsamt nät får looksidan som förut (inga extra filer hämtas). Saknas WebGL eller ett lager står fotot still med sina prickar.
- **Filer:** `assets/img/djup/<look>/` (fem lager och `djup.json`, cirka 460 kB, hämtas när fotot är klart).
- **Ny look:** `tools/djup/lager.py` klipper ut, `fyll.py` fyller i det som skyms och räknar avstånd, `export.py <look>` skriver filerna. Masker och avstånd görs för hand
  per bild. Lägg sedan till looken i `SCENES` i `djup.js`. Vänta med fler looks tills bilderna visar riktiga produkter.
- **Test:** `test/v18_djup.py`. Inte provat på riktig telefon.


## 2s. Helkontroll (22 december)
Alla sidor genomgångna på 320, 390, 820, 1440 och 1920 i dag- och kvällsläge, alla flöden som kund, och servern läst (inget ändrat). Rättat:
- Leveransdatumen räknar inte röda dagar (`RQ.delivery.closed` i `flow.js`: fasta dagar, påsk, Kristi himmelsfärd, midsommarafton, jul- och nyårsafton). Chatten svarar med datum (`RQ.delivery.today()`).
- Frilagda bilder av mattallrik, djup tallrik och serveringsfat var avskurna till höger; nu hela.
- "Fråga utan konto" på stylistens inloggningssida öppnar chatten.
- Husikonen vid "Ryms den hos dig?", filterikonen och priset i tom varukorg på 320.
- Test: `test/v19_helkontroll.py`.

## 2t. Helkontroll 2: jämförelser och verktyg (23 december)
- **Före och efter:** `RQ.baDrag(box, range)` i `flow.js` gör att man kan dra var som helst i bilden, med mus eller finger. Ett svep uppåt
  scrollar som vanligt. Reglaget finns kvar för tangentbord och skärmläsare. Efterbilden hämtas innan linjen rör sig, och handtaget är
  alltid helt inne i bilden. AI-resultatet använder samma funktion.
- **Kvällsljus i rummen: borttaget** (grundaren 23 dec: "det blev jättedåligt"). Varken Placera och skapa, Justera själv eller
  rumssidorna (knappen Dag/Kväll) har något kvällsfilter. Bygg inte in det igen.
- **Det mörka temat för hela sajten ska vara kvar och finnas för alla** (grundaren 23 dec): lampan i sidhuvudet och "Ljus" i telefonmenyn. Ta inte bort det.
- **Rättat:** dubbla knappar under ett tomt rum, mattan som sköt köksbilden åt sidan, pläden som svävade i hallen, stängknappen och tomrummet i
  AI-resultatet, gardinstången bakom menyn, chattknappen ovanpå kortet i dukningen på telefon och stegen i dukningen på dator.
- **Texter:** Hitta rätt med egna ord säger nu hur sökningen fungerar.
- Test: `test/v20_jamfor.py`.

## 2p. Ny film överst på startsidan (22 december)
- Grundaren tyckte att den gamla filmen såg märklig ut och att soffan ändrade form. Nu ligger soffa, vägg och golv stilla: de tas från
  samma 4K-bild i alla steg, och bara det som rör sig (gardin, matta, lampa, vas, pläd, kuddar, korg) kommer från AI-klipp.
  Tavlorna och kvällsljuset är gjorda utan AI. Samma produkter som förut, så korten "Nytt i rummet" är oförändrade.
- Filer: `assets/video/film*.mp4` (48 rutor/s, 2,5 s per steg i båda formaten; telefon 5,9 MB, dator 10–29 MB),
  `assets/img/film/r1–r6, m1–m6` och `assets/img/hero-*`. Allt går att göra om med skripten i `tools/film/` (se README där).
- Kostnad: 30 krediter för stillbilderna och 60 för klippen.
- Kortet "Nytt i rummet" ligger över chattknappen på dator, och text och knappar slutar före soffan i alla fönsterformat.

## 2o. Slutgranskning av hela sajten och appen (21 december)
Alla viktiga sidor sedda på telefon och dator, dag, kväll och engelska, och texterna kontrollerade.
- **Looks:** sidan för varje look visar lookens egen bild (samma som på kortet) med en prick på varje sak. Platserna står i
  `RQ.LOOK_SPOTS` (`data.js`). En ny look utan rad där får rumsfotot med sakerna inställda, som förut.
- **Artiklar:** kortet "Se sakerna hemma hos dig" leder till Mitt rum med artikelns produkter.
- **RumIQ som app:** bild av ikonen och startbilden.
- **Studio Plus och Pro:** listorna börjar på samma höjd. Studio: fyra kort på en rad.
- **Telefon:** chattknappen ligger aldrig på "Lägg i varukorgen", priset står direkt under namnet, raden med rum går ut till kanten.
- **Chatten:** svaret om Mitt rum sa att inget konto behövs, men ett eget foto kräver ett gratis konto. Länken till Integritetspolicy var trasig.
  Elva vanliga frågor som fick fel eller tunt svar har egna svar nu (var är mitt paket, ljuspunkter, fläckar på linne m.fl.). `sure` i `kunskap.js` = fraser som alltid ger just det svaret.
- **Texter:** interna listan "Att bekräfta före försäljning" flyttad från Frakt till `lansering.md`; dubbla etiketter i Företagsinformation;
  två önskesaker som redan finns i butiken borttagna; verktygen ligger under Studio i brödsmulorna.
- Test: `test/v16_gransk.py`.

## 2m. Redo för riktiga produkter (19 december)
- **`docs/overlamning/produkter.md`** säger vad varje produkt behöver i Shopify (taggar, metafält, bilder) och hur de kommer in.
- Datamodellen klarar nu det en riktig katalog har:
  - `vinfo`: pris, tidigare pris, artikelnummer och slutsålt per variant
  - `option`: vad varianterna heter, t.ex. "Storlek"
  - `soldOut`: hela produkten är slutsåld
- `test/v16_katalog.py` provar 120 påhittade, udda produkter genom hela sajten.
- `tools/kolla_produkter.py` kollar sortimentet före publicering.
- Kontrollen av den publicerade sajten: `python3 tools/live_check.py` (alla sidor och köpresan som kund, ändrar ingenting).

## 2l. Lanseringslistan (19 december)
- **`docs/overlamning/lansering.md`** samlar allt som återstår till att RumIQ säljer på riktigt, i ordning och med vem som gör vad. Börja där.
- Egen domän: `SITE` överst i `tools/build.py` är enda stället i koden. Bygget skriver `CNAME` för en egen domän, och mejlbyggaren läser adressen därifrån.

## 2k. Mejl i RumIQ-stil och nyhetsbrev till Shopify (19 december)
- Åtta aviseringar för Shopify (orderbekräftelse, leverans, ute för leverans, levererad, avbruten, återbetalning, övergiven kassa) och tre utskick (välkommen med `VALKOMMEN10`, tack för köpet, nyheter) i `docs/overlamning/mejl/`. Guiden för att klistra in dem: `docs/overlamning/mejl.md`.
- Allt byggs av `tools/mejl/build_mejl.py` (förhandsvisningar med exempeldata, `--shots` för bilder). Loggan som PNG och rumsbilder som JPG i `assets/brand/mejl/`.
- Sajten: kryssruta för nyhetsbrev när man skapar konto med e-post och lösenord, en rad om samtycke under sidfotens formulär, integritetspolicyn säger hur utskicken går till.
- Förberett men av: `supabase/functions/newsletter` lägger adresserna i Shopify med kundens ja (`RQ_CONFIG.newsletter.live`). Se `studio-server.md` avsnitt 19.
- Test: `test/v16_mejl.py`. Engelska: `tools/i18n-add/mejl.json`.

## 2j. Regler inför lansering (18 december)
- EU:s plattform för tvistlösning online stängdes 20 juli 2025. Köpvillkoren hänvisar nu till ARN och den kommunala konsumentvägledningen.
- Produktsidan har rader för tillverkare, ansvarig i EU och säkerhetsinformation (EU:s GPSR). De fylls från Shopify, se `studio-server.md` avsnitt 10.
- Den delade bilden före/efter sa "RumIQ Demo" när AI:n är av; nu står det "Förhandsvisning".
- Redan på plats sedan tidigare: knappen "Ångra avtalet här", AI-märkning på bilder och i chatten, villkor för Studio Plus och Pro, cookieval, omdömen bara från köpare.

## 2i. Svep v16: roligare och mer att komma tillbaka till (18 december)
- **Dagens runda:** varje dag föreslås ett tema (till exempel "Mysig kväll", "Fynd under 600 kr", "Tidlöst"). Tio teman finns i `THEMES` i `assets/js/svep.js`; ett tema används bara om minst fem produkter passar. På telefon är dagens runda det första valet i raden med rum, så Svep-kortet blir inte mindre; på dator är det en egen rad.
- **Din stilpersona** på resultatet: "Du är Ljusjägaren/Renodlaren/Den tidlösa/Myskännaren", med inslag av din andra stil. Den följer med i delningstexten.
- **Dagar i rad och åtta märken** (Första rundan, 25 kort, Tre älskade, Dagens runda, Tre dagar i rad, 100 kort, Svept tillsammans, Hela butiken), med "Nästa märke" och en ruta när man får ett nytt.
- Allt sparas i webbläsaren (`rumiq-svep-days`, `-daily`, `-rounds`, `-badges`), inget skickas till servern.
- Test: `test/v16_svep.py`. Engelska: `tools/i18n-add/svep3.json`.

## 2h. Min profil = kontot, tydligare abonnemang (17 december)

Grundaren 17 dec: "Mitt konto" och "Min profil" ska vara en sida. Kontot (abonnemang, beställningar, uppgifter och adress,
inställningar) ligger nu i Min profil (`mitt-hem`, `RQ.accountParts`/`RQ.accountMount` i `account.js`, ritas av `hemsida.js`).
`#konto` och `#skapa-konto` leder inloggad kund till Min profil och hoppar till abonnemanget; utloggad ser inloggningen som förut.
Studio Plus-sidan: för vem varje abonnemang är, pris per bild, "Vårt tips" på Plus, en trygghetsrad och köpknappar som syns
före inloggning ("Välj Studio Plus" leder till inloggning och tillbaka). Gratiskunder ser Plus och Pro som två kort i profilen.
Engelska i `tools/i18n-add/konto-profil.json`.

## 2g. Slutgranskning (17 december)

- **Maskinell runda:** alla 167 sidor och 404-sidan på dator (1440) och telefon (390): inga skriptfel, inga trasiga
  bilder eller länkar, inga "undefined", ingen sida som spiller över kanten. Provsidorna (mitt-rum-*, svep-rum-*,
  hitta-ratt-*) delar titel men är noindex med canonical till huvudsidan, så det är rätt.
- **Korrläsning:** cirka 1 400 svenska texter ur koden lästes av två oberoende granskare. Rättat: drygt 60 ställen
  (stavning, kongruens, kommatering, klumpiga meningar, Studio Pro saknades i texterna, "riktigt foto" blev
  "verklighetstrogen bild", nyhetsbrevet lovade en plats på en lista fast adressen inte sparas). Engelska för de nya
  texterna i `tools/i18n-add/slutgranskning.json`.
- **Medvetet kvar:** "linne" om tyget (rätt svenska), "din profil" (beslut, se uppgift 35), "Visa någon",
  "Justera storlek och läge själv", "Utkast, ska granskas av jurist" i villkoren (ärligt tills juristen läst).
- **Färger:** paletten är kvar. Sajten har redan en mörkgrön accent (#2C4A3E) i knappar, val och leveranskollen.

## 2f. Saken syns direkt i rummet (16 december)
Genomgången 16 december visade att en ny besökare på telefon aldrig fick se saken i ett rum utan konto: Placera och skapa
visade bara en numrerad punkt, och "Skapa bilden" krävde inloggning. Grundaren: "bygg det du tycker blir bäst".
- **Placera och skapa ritar nu sakerna själva** där punkterna står (`#plThings`, samma urklipp, ordning, ljus och färg som
  Justera själv). Det syns direkt, utan inloggning. Fortfarande inga val per sak.
- **Punkten** är en liten numrerad bricka strax under saken. Tryckytan är fortfarande 44 px.
- **Tryck på en sak** väljer den (matta och gardin släpper igenom trycket, eftersom de täcker stora ytor). Med mus kan
  man dra saken själv; med finger drar man punkten, så att svep i bilden fortfarande panorerar.
- **"Köp allt"** står bredvid "Skapa bilden" och lägger sakerna i varukorgen utan AI-bild och utan konto.
- AI-bilden är steg två. Inloggningsrutan vid "Skapa bilden" är oförändrad.
- **Förstasidan på telefon:** fyra favoriter (förut sex), och Veckans rum är första kortet under Looks i stället för en
  egen del. Efter toppfilmen är sidan 7,5 skärmar (förut 8,9). På dator är inget ändrat.
- **Inte gjort, med flit:** Mitt rum i menyraden längst ner. Grundaren bestämde 28 nov ett namn och en knapp (i
  sidhuvudet); två knappar med samma namn till olika ställen blir förvirrande. Ta upp det med grundaren om det ska ändras.
- **17 dec, "Visa någon"** finns nu också i Placera och skapa: en bild med före och efter att dela eller ladda ner, utan
  AI-bild och utan konto (samma bild som i Justera själv, `showSomeone` i room.js). Under listan står "Saker utan mått visas
  i ungefärlig storlek." när det gäller. Eget foto är provat: sakerna ritas, i ungefärlig storlek.
- Riktiga telefoner är inte provade efter 16 dec: BrowserStack behöver loggas in igen (grundaren).
- Tester: `test/place_rum.py` har nya kontroller ("[things …]").

## 3. Efter v15.7

Grundarens beslut, "viktigt!":
1. **Konkurrentgenomgång.** Gå igenom liknande sajter: presentation, förstasida, funktioner, layout och flöde. Exempel är IKEA (Kreativ/AR), Jotex, Ellos Home, Rum21, Nordic Nest, H&M Home, Mio, Royal Design, Houzz, Wayfair och Westwing. Gör sedan en plan för att bli bäst.
2. **Appen.** Steg 1 klart 9 dec: sajten går att installera på hemskärmen (PWA). Delarna är `manifest.webmanifest` (byggs i `tools/build.py`, `display: standalone`), `sw.js` (först från nätet, sparar sidor för läsning utan nät, rör aldrig andra sajter), sidan `app/` med installeraknapp och instruktioner, och en länk i sidfoten. Service workern registreras inte i tester (`navigator.webdriver`). Steg 2, en app i App Store och Google Play, kräver utvecklarkonton som grundaren skapar (Apple cirka 1 000 kr/år, Google cirka 250 kr en gång). Den görs närmare lansering, på samma grund (Expo eller Capacitor).

## 4. Grundarens egna uppgifter (Claude ska inte göra dessa)
- ~~Aktivera inloggning med Google i Supabase.~~ Klart: Google-inloggningen fungerar (provad 18 dec). Ingen Apple-knapp (grundaren 7 dec).
- AI-servern:
  1. ~~Lägg in fal-nyckeln som secret.~~ Klart: ny nyckel inlagd i Supabase (grundaren 8 dec). Den gamla, som klistrades in i chatten, är ersatt.
  2. ~~Granska förslaget~~ Granskat 8 dec: `generate` version 6 ligger ute och är samma kod som `supabase/functions/generate/`.
  3. ~~Låt deploya.~~ Klart (7 dec).
  4. ~~Sätt `aiLive: true`.~~ Klart sedan 7 dec. Kvar: grundaren gör den första riktiga bilden och tittar på resultatet.
  Inte utlagt (valfritt): `ai-library` och `serverLibrary` (rumsbilderna sparas i kontot), bonus +10 bilder per köp.
- Abonnemangen Studio Plus och Studio Pro (se `studio-server.md` avsnitt 17). Ingen kan teckna förrän detta är gjort:
  1. Lägg in `STRIPE_SECRET_KEY` och `STRIPE_WEBHOOK_SECRET` som secrets i Supabase. Den 10 dec svarade betaldelen att minst en saknas.
  2. Skapa en webhook i Stripe till `stripe-webhook` (händelserna står i avsnitt 17).
  3. Slå på byte mellan abonnemangen i Stripes kundportal.
  4. Gör ett provköp av varje abonnemang, först i Stripes testläge.
  5. Bestäm kostnadstaket: 190 dollar i månaden gäller alla kunder tillsammans, och en flitig Studio Pro-kund kan använda det mesta.
- Shopify:
  - riktiga produkter
  - mått som metafields (`rumiq.width_cm`, `height_cm`, `depth_cm`, `surface`, `pack_count`)
  - företagsuppgifter, villkor och betalning (Stripe)
  - produktsäkerhet per produkt (EU:s GPSR, krav för att få sälja): tillverkare med adress och e-post, ansvarig person i EU när tillverkaren finns utanför EU, och varningar på svenska. Fälten heter `rumiq.maker`, `rumiq.eu_responsible` och `rumiq.safety` (se `studio-server.md` avsnitt 10). Lampor ska vara CE-märkta, och doftljus behöver ofta varningsetikett för doftämnen. Fråga leverantören om underlagen innan produkten läggs upp.
- Mejl (se `mejl.md`): klistra in de åtta aviseringarna i Shopify, fyll i företagsraden, ladda upp loggan, verifiera avsändardomänen, skapa rabattkoden `VALKOMMEN10`, lägg in utskicken i Shopify Messaging och slå på kvitton i Stripe.
- Nyhetsbrev till Shopify (valfritt, `studio-server.md` avsnitt 19): egen app med `write_customers`, hemligheterna `SHOPIFY_STORE` och `SHOPIFY_ADMIN_TOKEN`, sedan deploy av `newsletter`.
- Kontrollera säkerhetsreglerna (RLS) i Supabase.

## 5. Beslut som gäller (grundaren, 25–26 november)
- Butiken visar bara riktiga produkter. Rumsläget är borttaget ur butiken. "Prova i Mitt rum" leder till Studio.
- Studio har gratis verktyg som skapar glädje, unikhet, trygghet och köplust.
- Eget rumsfoto, exempelrum och hjärtat är fria utan konto (grundaren 22 dec). Konto behövs för AI-bilden, din sida, sparade looks, Svep tillsammans och stylistens sparade samtal.
- AI: 10 gratis bilder per månad (grundaren 10 dec, tidigare 5). Studio Plus kostar 99 kr/mån och ger 50 bilder (grundaren 24 dec, tidigare 100), ett dagstak och +10 bilder per köp. Studio Pro kostar 499 kr/mån och har ingen månadsgräns, bara ett tak på 100 bilder per dygn (grundaren 10 dec).
- Presentkortet gäller i 1 år. "Önska" finns i mobilmenyn.
- Studio 2:
  - byt och jämför
  - färdiga stilar med budget
  - moodboard och looks
  - projekt per rum
  - Mitt hem
  - kärnflödet: Hitta min stil → rumsförslag → Se det i ditt rum → Mitt hem → Köp allt i bilden, plus "Vad tycker du?"
- Svep 2 är en satsning för delning, trafik och köp.
- Placera och skapa är huvudvägen i Studio. Grundaren 3 dec: bara numrerade punkter, inga val för yta, läge eller riktning och ingen länk till Justera själv; AI:n bestämmer storlek och läge (se studio-server.md 12.6). Grundaren 16 dec: sakerna själva ritas där punkterna står, före inloggning (se 2f); fortfarande inga val per sak. Testbilderna är godkända (`testbilder/`).
- Inloggning: Google, och e-post med lösenord som extraval. Ingen Apple- eller Microsoft-knapp (grundaren 7 dec).
- Ribban är medvetet hög: "vår hemsida ska ha en helt egen höjd i funktioner, kvalitet och användarvänlighet".

## 6. Filer i den här mappen
- `briefs/`: uppdragsbeskrivningarna för Studio, Studio 2, Svep 2 och Placera och skapa.
- `granskningar/`:
  - de senaste granskningarna: Placera och skapa, Svep 2 och riktiga enheter 4
  - fullständiga skärmbilder finns inte kvar; granska på nytt vid behov
- `studio-server.md`: serverförslagen (ingenting nytt är deployat). Grundaren 3 dec: en inloggning (avsnitt 15) och AI-funktionen version 3 med punkter (12.6). Koden ligger i `supabase/functions/`; den väntar på att Supabase-projektet väcks (det var pausat 3 dec).
- `testbilder/`: godkända före/efter-bilder och den testade AI-prompten.

## 7. Förslag på nästa instruktion i Claude Code
> Läs CLAUDE.md och docs/overlamning/README.md. Fortsätt från grenen claude/serene-bohr-7fc3mj (v15.7): gör en oberoende
> granskning av Placera och skapa på telefon och dator, rätta det den hittar, kontrollera på BrowserStack och publicera
> när jag sagt ja. Svara mig på svenska.
