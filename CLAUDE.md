# RumIQ – instruktioner för Claude Code

RumIQ är en svensk webbutik för heminredning (dropshipping): belysning, textil, förvaring och mer. Grundaren bestämmer
inriktningen. Löftet är **"Se ditt hem innan du köper."** och förstasidans rubrik är "Ditt hem. Din vision. Din stil.".
Målet är 10/10 på dator och på alla telefonstorlekar. En app ska byggas på samma grund senare.

Läs `docs/overlamning/README.md` först. Där står var arbetet står, vad som återstår och var allt finns.

## Arbetssätt
- **Svara alltid grundaren på svenska.** Kort och enkelt, utan teknisk jargong när det går.
- All synlig text på sajten är på svenska: kort, varm och tydlig. Engelska läggs i `tools/i18n-add/*.json`.
  Redigera **aldrig** `assets/js/i18n-en.js` för hand, eftersom den byggs.
- Butiken visar bara riktiga produkter. Produktkort och produktsidor visar alltid själva produkten (exempeldata nu,
  Shopify senare). Rumsverktygen hör hemma i **Studio** och nås från produktsidan via "Prova i Mitt rum".
- Ärlighet: skriv aldrig att något är en "demo" eller "den riktiga sajten". När AI:n är av visas en märkt
  "Förhandsvisning" och ingenting skickas.
- Fråga grundaren innan beslut som inte går att ångra eller som kostar pengar.

## Hårda regler
- **Klistra aldrig in nycklar eller hemligheter** i chatt, kod eller commits. Grundaren lägger själv in nycklar för
  Supabase, Stripe och fal.
- **Deploya inte edge functions och ändra inte databasen** utan att grundaren bestämt det. Serverarbete skrivs som förslag i
  `docs/overlamning/studio-server.md`.
- Ange priset i krediter innan Higgsfield används (bilder/film). Ladda upp bilder via `media_import_url` med
  GitHub Pages-adresser.
- **Skriv aldrig en `//`-kommentar mitt på en kodrad.** Mycket kod står på en rad, och då sväljer kommentaren koden efter
  den. Det har hänt flera gånger. Använd `/* ... */`. En hook i `.claude/settings.json` kör `python3 tools/check_comments.py` efter varje ändring
  och säger till om den hittar en sådan rad.
- Safari 15 (iPhone SE och äldre iPhones) måste fungera:
  - ingen regex-lookbehind `(?<=` / `(?<!`
  - en vanlig färg före `color-mix()`
  - procentfallback före containerenheter (`cqw`)
  - fokusringar med box-shadow
  - globala variabler läses som `window.X`
- Sidorna har ett lås mot främmande kod (`lock()` i `tools/build.py`): ingen kod i attribut (`onclick="…"`), och en ny extern tjänst läggs till i listorna där.
- Slå aldrig upp kundens ord i ett vanligt objekt: börja det med `__proto__: null`. Långa listor ritas med `RQ.gridMore`.

## Bygga
Källor: `assets/js/*.js` (inte `*.min.js`), `assets/css/site.css` och `tools/shell.html`.

    python3 tools/build.py          # fullt bygge: minifierar, förrenderar ~140 sidor + 404, sitemap, feed
    python3 tools/build.py --fast   # bara skript/stil/engelska under arbetet

Kör alltid ett fullt bygge före publicering. Bygget kräver Node med esbuild (`npx esbuild`) och Python med Playwright och Chromium.

## Testa
Playwright-tester i `test/*.py` (cirka 27 filer). De startar en egen lokal server.

    export AXE=/path/to/axe-core/axe.min.js   # npm i axe-core; behövs för tillgänglighetskontrollerna
    ls test/*.py | grep -v "_edit_way\|_signed" | xargs -P 3 -I{} python3 {}

- Kör om en fil som fallerar **ensam** innan du felsöker. Tidskänsliga kontroller kan svaja under last.
- `test/_edit_way.py` är en hjälpfil, inget test.
- Viktigaste filerna per område:
  - Studio och Mitt rum: `studio_rum.py`, `studio2_rum.py`, `place_rum.py`
  - AI-sidan: `studio_ai.py`, `studio2_ai.py`, `place_ai.py`
  - Svep: `svep2.py`
  - Telefoner: `device1.py`
  - Sök, chatt och vägen till Skapa fritt: `svar.py`, `fraga_chat.py`, `skapa.py`
  - Startsidans läsbarhet, rubriker, ordning och länkar: `startsidan.py`
  - Startsidan, återkommande kund, stor text och engelska råd: `aterkomst.py`
  - Två flikar, ifyllda uppgifter och sidfoten: `tva_flikar.py`. Utan nät: `utan_nat.py`
  - Ett konto på två enheter (AI-bilder, rum, hjärtan, Skapa fritt): `tva_enheter.py`
  - Två personer på samma dator, öppen sida som hämtar nytt, många rum och bilder: `tva_personer.py`
  - Surfplatta, liggande telefon och engelska ord: `skarmar.py`
  - Rumsbilden i förslagen, "Ett annat förslag" och tipsen i Skapa fritt: `verktyg.py`
  - Looks-sidan, rummen i butikens lista, Mitt rums start, sök bland frågorna, Om RumIQ och chattknappen: `design.py`
  - Frilagda saker, tomma och möblerade exempelrum, prickarna i bilderna och delningsbilderna: `bilder.py`
  - Efter köpet (beställningar, köp igen, ångra en del), tomma lägen, moodboardens start och bordssaker i eget foto: `helhet.py`
  - Hela köpresan: `v15_dator-kopresa.py`, `v15_mobil-kopresa.py`
  - SEO: `v15_seo-fart.py`
  - Öppen butik och Shopify: `oppen_butik.py` (brytaren `open`), `kassa_shopify.py` (kassa, tack, presentkort, ånger), `vagen_in.py` (hämta sortimentet, bygga, alla sidor med riktiga produkter, storlek och färg i Mitt rum, Svep och varukorgen, färger och storlekar, produktsidan, chatten och Hitta rätt), `betalning.py` (serverns besked från Stripe: nytt, förnyat, uppsagt och avslutat abonnemang), `inkorg.py` (serverns inkorg och mejlet när en vara är tillbaka), `ai_server.py` (serverns AI-bilder: rätt färg, vad som sparas och dras)
  - Serverns databas med förslagen (behöver `PGLITE`, npm i @electric-sql/pglite): `databas.py`. Vakten som mejlar och ångrat abonnemang: `vakt.py`
  - Informationssidorna och de juridiska texterna, cookierutan (bara när `trackers` i `config.js` har något namn): `information.py`
  - Appen (ny version i en öppen app, tillbaka på iPhone, bilderna vid installation), telefonmenyn, sidfotens årtal och 404: `appen.py`
  - Kontolägen (nekat kort, slut på bilder, uppsagt, servern svarar inte): `kontolagen.py`
  - Följsamhet: scrollfilmerna, dragning i rummet, Kliv in i rummet och snabb skroll: `foljsam.py`
  - Spara rummet i Mitt rum, och det sparade rummet som följer med: `spara_rum.py`
  - Eget foto i Mitt rum: `eget_foto.py`. Måla väggen: `mala.py`. Måtthjälpen och storleken på produktsidan: `matt.py`. Tavelväggen: `tavla.py`. Sök, chattens svar och bred skärm: `sok_chatt.py`. Det en länk skickar med till nästa sida: `skicka_med.py`
  - Tryck och skroll innan koden har kommit, formulär som minns, fullt minne och vriden telefon: `tidiga_tryck.py`
  - Nyår, datum och kund som kommer tillbaka sent: `tiden.py`. Främmande kod i länkar, fält och sparat innehåll: `sakerhet.py`. Bildernas skärpa i alla webbläsare: `forminska.py`. Varje byggd sidas kod och uppgifter: `sidkod.py`. Hundratals produkter i alla listor och väljare: `manga.py`
- Riktiga enheter testas med BrowserStack (MCP, produkten "devicecontrol"). Fungerande enheter:
  - "iPhone 18 Pro" (iOS 27)
  - "iPhone SE 2022" (iOS 15)
  - "Samsung Galaxy S26" (Android 16)
  - macOS "Golden Gate" med Safari 27

  På iOS är tryck syntetiska, och `navigator.share` fryser webbvyn, så delningsknappar testas på Android.

## Publicera
Sajten publiceras från `main` via GitHub Pages: https://adamkajlindberg-22.github.io/rumiq-storefront/
1. Arbeta på en egen gren och slå ihop med `main`.
2. Kör ett fullt bygge och testerna, och committa byggfilerna med (`git add -A`).
3. Gör `git fetch` och därefter `git merge origin/main` innan du pushar till `main`.
4. Kontrollera den publicerade sajten, gärna på BrowserStack.

Committa aldrig hemligheter. Ta bort skräp som `gc.log` och skärmbildsmappar innan commit.

## Arkitektur i korthet
- `assets/js/app.js`: router, sidor och gemensamt. `RQ.part()` kapslar varje del av produktsidan så att ett fel inte fäller sidan.
- `assets/js/room.js`: rummotorn (Mitt rum).
  - Rumskartor med yt-, upptaget- och kantpunkter per exempelrum.
  - Mattor ligger i ett eget lager (`.rm-rugs`) som klipps av golvet: `assets/syn/golv-<rum>.webp` (`tools/syn/golv.py`), och för eget foto `rumiq-room-golv` i webbläsaren. Storlek och färg (`v`) följer med överallt: använd `itemOf(it)`, inte `RQ.byHandle(it.h)`.
  - API:er: `RQ.room.openWith`, `fits`, `pins`, `place`, `movePin`, `pinOrder`, `preview`, `way`/`setWay`.
  - Händelsen `rq-place-create`.
- `assets/js/ai.js`: AI-bilder.
  - `RQ_CONFIG.studio.aiLive` är `false` tills servern finns; då visas en ärlig förhandsvisning.
  - Lyssnar på `rq-place-create`.
- `assets/js/hem.js` / `hemsida.js` / `myhome.js`: din sida "Mitt rum" (adressen mitt-hem/, kräver inloggning), rum per projekt, moodboard. Grundaren 28 nov: ett namn, "Mitt rum", och en knapp i sidhuvudet; "Mitt hem" används inte längre. Grundaren 22 dec: knappen öppnar rumsverktyget för en gäst och din sida för den som är inloggad; eget foto och hjärtat kräver inget konto.
  - Grundaren 24 dec: profilen är en översikt med ett nästa steg och flikar (`data-mh-tab`): Rum och bilder, Sparat, Beställningar, Abonnemang, Konto. Länka till en del med `#mh-…` eller `data-hem-jump`; `RQ.hemShow(el)` öppnar rätt flik. Bygg inte tillbaka till en lång sida.
  - Verktygen presenteras efter vad kunden vill göra (`RQ.goals` i app.js) och med tre korta steg (`RQ.how`).
  - `RQ.vault` för lagring; synk bakom `RQ_CONFIG.studio.serverSync`.
- `assets/js/syn.js` + `assets/syn/`: läser av kundens foto i webbläsaren (golv, vägg, bord …) i en egen tråd. `vagg.js` räknar ut väggens kant; `assets/syn/vagg.js` byggs av den, redigera den aldrig för hand. Modellen görs med `tools/syn/`.
- `assets/js/mala.js`: Måla väggen (`mala-vaggen/`). `assets/js/matt.js`: Måtthjälpen (`matthjalpen/`). `assets/js/tavla.js`: Tavelväggen (`tavelvaggen/`). Inget foto lämnar webbläsaren.
- `assets/js/djup.js`: "Kliv in i rummet", looken Mjuk kväll som ett rum med djup (WebGL). Lager i `assets/img/djup/`, gjorda med `tools/djup/`.
- `assets/js/svep.js`: Svep (hitta min stil, även tillsammans 2–6 personer).
- `assets/js/studio.js`: Studio-verktygen.
- `assets/js/skapa.js`: Skapa fritt, bildchatten i Studio (grundaren 23 dec). `RQ_CONFIG.studio.createLive` är `true` sedan 24 dec; `false` stänger av den och då skickas ingenting.
- `assets/js/auth.js` / `account.js`: inloggning. Google (`social: ["google"]` i `config.js`) samt e-post med lösenord som extraval; ingen Apple-knapp (grundaren 7 dec).
- `assets/js/config.js`: priser, frakt, gränser.
  - studio-block: 10 gratis AI-bilder per månad (grundaren 10 dec).
  - Studio Plus: 99 kr/mån för 50 bilder och +10 per köp (grundaren 24 dec, tidigare 100).
  - Studio Pro: 499 kr/mån, ingen månadsgräns, tak på 100 bilder per dygn (grundaren 10 dec).
- `assets/js/data.js`: exempelprodukter. Finns `assets/js/katalog.js` (skrivs av `tools/hamta_produkter.py`) gäller den i stället.
- `assets/js/shopify.js`: dagens pris och lager, steget till Shopifys kassa, tacksidan och presentkorten. Vilar tills `open: true`.
- `open` i `config.js` är den enda brytaren för "butiken är öppen". Texter som ändras då skrivs med `RQ_WHEN(före, efter)`-hjälpen. `tools/redo.py` säger vad som stoppar,
  `tools/kolla_kassan.py` provar rabatter och frakt i Shopify. Guiden: `docs/overlamning/produkter.md`.
