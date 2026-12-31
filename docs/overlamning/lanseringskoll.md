# Lanseringskoll: en sak i taget

Grundaren 29 dec: allt ska gås igenom en sak i taget tills det är helt klart för riktiga produkter, kunder och lansering.
Varje del nedan tas för sig och bockas av först när **alla** krav är uppfyllda. Bocka aldrig av på känsla: skriv vad som kördes.

## Krav för en bock
1. **Varje knapp, länk och fält** på delen är tryckt eller ifyllt, på telefon och dator, och gör det den säger.
2. **Alla lägen** är sedda: tomt, fullt, laddar, fel, utan nät, gäst, inloggad, lång text, många varor, inga varor.
3. **Utseendet** är granskat på bild: 360, 390, 820, 1366 och 1920 punkter brett, ljust och mörkt, svenska och engelska.
4. **Texten** är läst: rätt svenska, kort, sann, inget löfte som butiken inte håller.
5. **Utvecklingen är klar**: inget halvfärdigt, inget som en kund skulle sakna. Det som inte ger något är borttaget.
6. **Riktiga produkter**: delen klarar produkter utan mått, med långa namn, slutsålda, med rea och med många varianter.
7. **Ett test** vaktar det som rättades, och testet har setts bli rött utan rättningen.

## Delarna
| # | Del | Läge | Rättat och bevis |
|---|---|---|---|
| 0 | En brytare för öppen butik | klar | `open` i `config.js` styr alla texter, kassan och sökmotorerna. `tools/redo.py` stoppar en halvfärdig öppning. `oppen_butik.py` 211/211 (var röd 193/206). |
| 1 | Startsidan | klar | Orden över bilden går att läsa på små telefoner (rubriken hade 1,6–2,3 i kontrast, nu över 3), inga ensamma ord i rubrikerna, Veckans rum på en rad och inte intill Dukningen, alla rum får plats på surfplatta. `startsidan.py` 53/53, rött på gamla versionen. |
| 2 | Butik, kategorier, filter och sök | klar | Filtrerar man på en färg, eller söker "grön kudde" eller "matta 200x300", visas just den färgen eller storleken: egen bild, rätt pris, egen adress (`?val=salvia`) och förvald i snabbtitten, på produktsidan och i korgen. Storlekar kallas storlekar. Det som är av färgen kommer först, slutsålda färger räknas inte. Varje färg och storlek får en egen rad i flödet till Google. Jämna rubriker och större tryckytor på alla sidor. `vagen_in.py varianter` 29/29 (röd på förra versionen), `v15r3_butik.py` 344/344, `sok_chatt.py` 68/68, `v16_katalog.py` 236/236 |
| 3 | Produktsidan | klar | En slutsåld färg eller storlek går att titta på och bevaka för sig; ingen antalsväljare eller köpknapp då, och slutsålda saker följer aldrig med i "Passar ihop", som nu räknar på vald storlek. Måtten säger vad som är bredd, höjd, längd och diameter, och varan själv ritas i skala bredvid en person, en soffa eller ett A4. Plats för fler fakta (sockel, ljuskälla, montering) från Shopify, också på engelska. Löftet om omdömen efter tio dagar är borta: stjärnor visas först när de är riktiga och kommer från köpare (`reviewsVerified`). `vagen_in.py produkt` 35/35 (röd på förra versionen), `vagen_in.py hamta` 89/89, `v16_katalog.py` 238/238, `oppen_butik.py` 211/211, `kassa_shopify.py` 96/96, `inkorg.py` 45/45 |
| 4 | Varukorg, kassa, tack, spåra och ångra | klar | Riktig kassa via Shopify med rabattkoder, tacksida, spårning och lagens tvåstegsånger. Chatten och returssidan säger samma sak. `kassa_shopify.py` 96/96, `inkorg.py` 40/40. Väntar: driftsätta `inkorg` (ja från grundaren). |
| 5 | Mitt rum (exempelrum, eget foto, Placera och skapa) | klar | Vald storlek och färg ritas rätt och följer med överallt. Mattan ligger under möblerna, även i eget foto. En slutsåld storlek kan provas men räknas inte i summan eller korgen, och nämns vid namn. Sett i fem former, sju lägen. `vagen_in.py storlek` grön, röd på gamla versionen. |
| 6 | AI-bilden och Skapa fritt | klar | Vald storlek och färg följer med till bildtjänsten, resultatet, köpet och kontot. I Skapa fritt väljer man färg och storlek direkt på saken. Elva lägen sedda i fem former. Datum följer språket. `vagen_in.py ai` 29/29 och `ai_server.py` 43/43, båda röda på gamla versionen. Väntar: driftsätta `generate`, `skapa` och `ai-library` (ja från grundaren), påfyllning hos fal. |
| 7 | Svep, Svep tillsammans och röstning | klar | Inget slutsålt i rundan, rätt storlek i korgen och den nämns vid namn. Rundan slutar med din stil på skärmen. Grupplänkar lever vidare när en vara försvunnit. Paketpriset räknas bara på det som går att köpa. En röst i Svep kommer in till oss när inkorgen är på. Nytt: storlek och färg kan bytas i varukorgen. Rumsförslag och sparade rum behåller vald storlek. Engelskan klarar flera produktnamn i en mening och varor utan engelskt namn. Rundan och gruppen sedda i fem former. `vagen_in.py svep` 42/42, röd på gamla versionen. |
| 8 | Hitta rätt, stylisten och chatten | klar | Chatten svarar på det som är sant om den riktiga varan: storlek, pris, lager, färg, material och tillverkarens egna skötselråd (nytt fält `rumiq.care`). Den gissar aldrig skötsel eller miljömärkning. Slutsålt sägs, med det som ligger närmast. Med egna ord läser meningen lika bra som chatten och svarar rakt först. Till mitt hem och Som present visar bara det som går att köpa, och fyller på till fyra idéer. Öppnas chatten igen syns sista svaret, och på en produktsida frågor om just den varan. Alla 251 egna frågor hittar rätt svar på svenska och engelska. 400 produkter på en långsam telefon: under 0,2 sekunder. `vagen_in.py chatt` 43/43, röd på gamla versionen. |
| 9 | Måla väggen, Måtthjälpen och Tavelväggen | klar | Måtthjälpen läser varje storlek en vara finns i (sa förut "för liten" om en matta som finns i rätt storlek), visar den som passar med rätt pris och säger när den är slut. Nytt: runda bord, för både matta och duk. Produktsidan svarar för den storlek man valt. Tavelväggen klarar affischer i flera storlekar, räknar bara det som går att köpa och säger när ramen inte ingår. Måla väggen visar bara det som finns i lager, i den färg som passar väggen. Chatten känner igen "speglar" och "brickor". Sett i fem former. `vagen_in.py matt` 33/33, röd på gamla versionen. |
| 10 | Looks, rum, Kliv in i rummet, Kombinera och moodboard | klar | En look med något slutsålt säger det, räknar bara det som går att köpa och ger rabatt när allt finns. Storlek och färg väljs på varje rad, och rumsbilden följer med. En moodboard kan köpas direkt, med rätt färg på varje sak. Rum och kollektioner utan produkter får ingen sida och inget menyval. Kategorier utan varor syns inte. `vagen_in.py looks` röd på gamla versionen. |
| 11 | Inloggning, Min profil och abonnemang | pågår | |
| 12 | Presentkort, presentguide, önskelista, Önska, Nyheter och Upptäck | | |
| 13 | Frågor, kontakt, Om, Så fungerar det, returer och juridik | | |
| 14 | Appen, menyer, sidfot, startbild, utan nät och 404 | | |
| 15 | Vägen in för riktiga produkter: Shopify, varianter, lager, SEO och flöde | klar | `tools/hamta_produkter.py` hämtar allt, `kolla_kassan.py` provar rabatter och frakt, guiden `produkter.md`. `vagen_in.py`: hämtning, bygge, sidor och rum gröna med ett påhittat sortiment. Provas mot den riktiga butiken när den finns. |
| 16 | Servern: säkerhet, gränser, betalning, radering och loggar | | |
| 17 | Tvärs över allt: engelska, tillgänglighet, mörkt läge, äldre iPhone och fart | | |
| 18 | Slutkontroll: fullt bygge, hela testomgången, köpresan från början till slut | | |

## Väntar på grundaren
- Riktiga telefoner: BrowserStack behöver loggas in igen.
- fal behöver fyllas på innan en riktig AI-bild kan göras.
- Stripe-nycklarna behöver läggas in innan ett abonnemang kan köpas.
