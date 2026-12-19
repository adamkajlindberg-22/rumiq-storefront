# Riktiga produkter: vad varje produkt behöver

Exempelprodukterna i `assets/js/data.js` byts mot de riktiga från Shopify. Den här sidan säger vad varje produkt
behöver för att allt på sajten ska fungera: butiken, produktsidan, Mitt rum, Svep, stylisten och kassan.

## Kontrollerat 19 december
- **Katalogtestet** (`test/v16_katalog.py`) lägger till 120 påhittade produkter i webbläsaren och går igenom butiken,
  produktsidorna, sök, sortering, varukorg och kassa, Svep, Mitt rum och Fråga RumIQ på telefon och dator. Det
  provar sådant en riktig katalog har:
  - mycket långa namn och tecken som & < > "
  - 9 kr och 49 990 kr, och rea
  - tolv varianter, och varianter med egna priser
  - slutsålda varianter och produkter
  - produkter utan mått, texter, stil, rum, färgton eller bilder
  - en varukorg med 50 saker
- **Nytt för riktiga produkter:**
  - **Varianter med egna priser.** Till exempel en matta i tre storlekar. Kortet visar "Från 1 490 kr", och produktsidan, köpraden och varukorgen följer valet.
  - **Vad varianterna heter.** "Storlek" i stället för "Färg".
  - **Slutsålt.** Kortet visar "Slut just nu" och köpknappen är avstängd. En slutsåld storlek går inte att välja, en slutsåld produkt hamnar sist i butiken och visas inte i Svep, och varukorgen tar inte emot den.
- **`python3 tools/kolla_produkter.py`** kollar hela sortimentet och säger på svenska vad som är fel och vad som
  saknas. Kör den före varje publicering med nya produkter. Fel stoppar, saknade uppgifter varnar.

## Vad varje produkt behöver i Shopify

| Uppgift | Var i Shopify | Behövs för |
|---|---|---|
| Namn, beskrivning | Titel och beskrivning | Allt. Första stycket blir den korta texten, resten blir berättelsen, och en punktlista blir "Så använder du den". |
| Pris och tidigare pris | Pris och "Jämförelsepris" | Kortet och kassan. Rea visas med lägsta priset de senaste 30 dagarna, som lagen kräver. |
| Varianter | Alternativ (t.ex. Storlek eller Färg) med eget pris | Varianter med egna priser fungerar. |
| Lager | Lagerstatus, eller "Sälj inte när slut i lager" | "Slut just nu" |
| Kategori | Taggen `kategori:belysning-atmosfar` (en av de åtta) | Butikens kategorier |
| Rum | Taggar `rum:vardagsrum`, `rum:sovrum` … | Rumssidor, Mitt rum, Svep per rum |
| Stil | Taggar `stil:skandinavisk`, `stil:minimalistisk`, `stil:klassisk`, `stil:mjuk` | Svep, stylisten, "Passar ihop" |
| Skötsel | Tagg `skotsel:lin` (t.ex. lin, ull, bomull, ek, keramik, jute) | Skötselråd på produktsidan |
| Material | Metafält `rumiq.material` | Produktsidan och sök |
| Mått | Metafält `rumiq.width_cm`, `height_cm`, `depth_cm` | Rätt storlek i Mitt rum. Utan mått ritas saken ungefärligt och Mitt rum säger det. |
| Tillverkare och säkerhet | Metafält `rumiq.maker`, `rumiq.eu_responsible`, `rumiq.safety` | Krav enligt EU:s regler (GPSR) innan försäljning |
| Bilder | Produktbilderna, den första i miljö och gärna en på vit botten | Se nedan |

Gärna också: taggen `utvald` för "Våra favoriter", `present:van`, `present:familj` eller `present:vard` för
presentguiden, och `behov:forvaring` eller `behov:ljus` för Hitta rätt.

## Bilder
Varje produkt får de här bilderna. Importen gör dem av leverantörens bilder.
- **Huvudbilden** i tre storlekar (600, 900 och 1400 px, stående 4:5).
- **En detaljbild** (600 och 1200 px, kvadrat).
- **En frilagd bild** utan bakgrund. Den används när saken ställs in i Mitt rum. En bild på vit botten går att frilägga automatiskt, men den bör ses över.
- **Lampor:** gärna en bild tänd och en släckt.

## Vägen in (förslag, byggs när produkterna finns i Shopify)
1. **En importfil** läser produkterna från Shopify med en läsnyckel. Det är Shopifys Storefront-nyckel, som bara kan läsa det som ändå syns i butiken. Importen:
   - skriver produktdatan
   - hämtar och förminskar bilderna
   - frilägger bilder på vit botten
   - tar fram färgtonen ur bilden
2. **`tools/kolla_produkter.py`** visar vad som saknas. Du fyller i det i Shopify och kör importen igen.
3. **Innehåll som i dag hör till exempelprodukterna görs om med riktiga produkter.** Det gäller looks, exempelrummen i Mitt rum, filmen på förstasidan, Svep-teman och mejlens förhandsbilder.
4. **Fullt bygge, alla tester och publicering.** Lagerstatus och pris kan sedan hämtas direkt från Shopify när sidan
   visas, så att "Slut just nu" alltid stämmer utan ny publicering.

Det som behövs från dig: produkterna i Shopify med taggarna och metafälten ovan, och en Storefront-nyckel. En
Storefront-nyckel är gjord för att synas i webbläsaren och är inte hemlig på samma sätt som andra nycklar, men lägg
ändå in den själv.
