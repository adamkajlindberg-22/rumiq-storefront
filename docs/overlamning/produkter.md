# Riktiga produkter: från Shopify till sajten

Exempelprodukterna i `assets/js/data.js` byts mot de riktiga genom att hämta dem från Shopify. Du ändrar allt i Shopify, aldrig i koden.
Den här sidan säger vad varje produkt behöver, hur looks, rabatter och presentkort läggs upp, och vilka kommandon som körs.

## 1. En gång: koppla butiken
1. I Shopify: installera kanalen **Headless**, skapa en butik där och kopiera den **publika** Storefront-nyckeln. Den är gjord för att synas i en
   webbläsare. En Admin-nyckel ska aldrig in i koden.
2. Bocka i att produkter, samlingar, metafält, lager och varukorg får läsas med nyckeln. Sätt på "Storefront-åtkomst" på varje metafält nedan.
3. Fyll i `shopify` i `assets/js/config.js`: `domain` (`butiken.myshopify.com`), `token` och `account` (adressen till kundkontona, så att "Spåra min
   beställning" kan öppna kundens beställningar).
4. I kassans inställningar: sätt länken tillbaka från tacksidan till `…/tack/` på sajten.
5. Körs hämtningen från Claude Code behöver miljöns nätverk tillåta `butiken.myshopify.com` och `cdn.shopify.com`.

## 2. Vad varje produkt behöver

| Uppgift | Var i Shopify | Behövs för |
|---|---|---|
| Namn, beskrivning | Titel och beskrivning | Första stycket blir den korta texten, resten berättelsen, och en punktlista blir "Tips". |
| Pris och tidigare pris | Pris och "Jämförpris" | Rea visas bara när lägsta priset de senaste 30 dagarna är känt, som lagen kräver. Det räknas ut av sig självt efter några veckor, eller fylls i som `rumiq.low30`. |
| Varianter | Alternativ (Storlek, Färg) | Egna priser, bilder och lager per variant. Kalla alternativet just **Färg** eller **Storlek**, så säger sajten rätt ord. Skriv storlekar som `160 × 230`: måtten läses ur namnet. Färgprickar kommer från alternativets färgprov. Ge varje färg en egen bild, helst på **vit bakgrund**: då visas rätt färg också i Mitt rum och i AI-bilden. Annars tonas den första färgen om, och det blir bara ungefärligt (hämtningen säger till). |
| Lager | Lagerstatus | "Slut just nu" och "Få ett mejl när den är tillbaka", också för en enskild färg eller storlek |
| Kategori | Tagg `kategori:` | `hem-inredning`, `kok-matplats`, `badrum-valmaende`, `forvaring-organisering`, `belysning-atmosfar`, `tavlor-vaggar`, `sovrum-komfort`, `uteliv` |
| Rum | Tagg `rum:` (gärna flera) | `vardagsrum`, `sovrum`, `kok`, `badrum`, `hall`, `hemmakontor`, `uteliv` |
| Stil | Tagg `stil:` | `skandinavisk`, `minimalistisk`, `klassisk`, `mjuk` (Svep, Hitta rätt, "Passar ihop") |
| Leverantörens skötselråd | Metafält `rumiq.care` (text på flera rader), ett råd per rad: `Tvättas i 30 °C` | Visas på produktsidan och i chatten. Går alltid före våra allmänna råd. **Viktigast för textil.** |
| Allmänna skötselråd | Tagg `skotsel:` (när leverantören inte skrivit några) | `ek`, `glas`, `keramik`, `lin`, `ull`, `bomull`, `filt`, `korg`, `stengods`, `plast`, `massing`, `ljus`, `jute`, `papper`, `stengodsduk`, `stal`, `terrakotta` |
| Material | Metafält `rumiq.material` | Produktsidan och sök |
| Mått i cm | Metafält `rumiq.width_cm`, `rumiq.height_cm`, `rumiq.depth_cm` | Rätt storlek i Mitt rum och Måtthjälpen. Utan mått säger sajten att storleken är ungefärlig. |
| Fler fakta | Metafält `rumiq.facts` (text på flera rader), en uppgift per rad: `Sockel: E27` | Raderna visas bland måtten. **Lampor:** sockel, om ljuskälla ingår, högsta watt och kabelns längd. Ingår en ljuskälla: skriv energiklassen. Säljs en ljuskälla för sig ska EU:s energimärkning synas vid priset, så fråga leverantören. Annars till exempel `Montering: ingen` eller `Tål diskmaskin: ja`. **Affischer och tavlor:** skriv om ramen, `Ram: ingår inte` eller `Ram: ek, ingår`; Tavelväggen och produktsidan säger då rätt. |
| Säkerhet | Metafält `rumiq.maker`, `rumiq.eu_responsible`, `rumiq.safety` | Krav enligt EU:s regler (GPSR). Butiken går inte att öppna utan tillverkare. |

**Bara när det behövs**
- `utvald`: visas bland favoriterna på startsidan.
- `present:…`, `behov:…` och `tillfalle:…`: presentguiden, Hitta rätt och dukningen. Utan `behov:` läses behovet ur kategorin (belysning ger varmare ljus, förvaring ger mer förvaring). Skriver du ett värde som inte finns säger hämtningen vilka som gäller.
- `plats:bord`, `golv`, `vagg`, `tak`, `matta`, `fonster`, `soffa`, `kudde` eller `sang`: var saken ska hamna i Mitt rum, om den hamnar fel av sig själv.
- `kuvert`: tallrikar, bestick, glas och servetter. Kunden får välja hur många hen dukar för.

**Omdömen**
Sajten hittar aldrig på omdömen och visar inga stjärnor förrän de är riktiga. Så här slås de på:
1. Välj en app för omdömen i Shopify som skriver Shopifys egna fält `reviews.rating` och `reviews.rating_count`, och ge dem Storefront-åtkomst.
2. Ställ in appen så att **bara den som har köpt varan** kan lämna omdöme. Lagen kräver att ni kan säga hur det kontrolleras.
3. Sätt `reviewsVerified: true` i `assets/js/config.js`. Då visas snittet och antalet på produktsidan och för Google.

## 3. Bilder
Lägg in leverantörens bilder i så hög upplösning som möjligt, minst 1 200 px. Resten görs vid hämtningen: storlekar, frilagd bild och färgton.
- **Första bilden** gärna i miljö. Den blir huvudbilden.
- **En bild på vit eller genomskinlig botten.** Den friläggs och används i Mitt rum och i AI-bilden.
- Skriv ett ord i bildens **alternativtext** när du vill styra: `detalj` (närbild), `släckt` (lampan släckt), `frilagd` (använd just den här i rummet).
- Titta alltid igenom kartan `tools/katalog/oversikt.jpg` efter en hämtning. Där syns alla frilagda saker.

## 4. Looks, rabatter och presentkort
- **En look** är en samling vars adress börjar på `look-`, till exempel `look-mjukt-horn`. Två till fem saker. Samlingens namn, text och bild används.
  Metafältet `rumiq.room` på samlingen säger vilket rum den hör till. Gör minst fyra.
- **Text överst på en kategori:** gör en samling med adressen `kategori-` och kategorins namn ur tabellen ovan, till exempel `kategori-belysning-atmosfar`,
  och skriv texten som beskrivning. Utan egen text visas en kort allmän rad. Exempelbutikens texter försvinner, för de handlar om exempelvarorna.
- **Dukningsfilmen** (överst i Dukning & kök och på startsidan) visar exempelbutikens porslin. Den försvinner av sig själv när de sakerna inte säljs.
- **Rabatt på hela looken:** en rabattkod per look. Koden heter `LOOK-` och lookens namn med stora bokstäver, alltså `LOOK-MJUKT-HORN`. 10 % på den
  samlingen, med minsta antal lika med antalet saker i looken.
- **Rabatt från Svep:** koden `SVEP`, 10 % från tre saker.
- **Presentkort:** skapa produkten som Shopifys presentkort med beloppen som varianter, och sätt giltigheten till ett år.
  Då byter sidan Presentkort själv från intresselista till köp.
- **Engelska:** lägg in engelska i Shopify (appen Translate & Adapt), så följer texterna med.

## 5. Varje gång sortimentet ändras
```bash
python3 tools/hamta_produkter.py --torr
```
Visar vad som skulle hända. Skriver ingenting.
```bash
python3 tools/hamta_produkter.py
```
Hämtar allt, gör bilderna och säger på svenska vad som saknas per produkt.
```bash
python3 tools/kolla_kassan.py
```
Provar varje look, Svep-rabatten och frakten i Shopifys egen kassa. Inget köps.
```bash
python3 tools/redo.py
```
Säger vad som stoppar öppningen och vad som bör göras.
```bash
python3 tools/build.py
```

Pris och lager hämtas dessutom direkt från Shopify när en kund är på sidan. Ny hämtning behövs alltså bara för nya produkter, bilder och texter.

## 6. Så öppnas butiken
`open: true` i `config.js`. Bygget vägrar så länge `tools/redo.py` hittar något som stoppar. När butiken öppnar ändras på en gång: kassan, tacksidan, spårning, ångra, presentkort, alla
texter som i dag säger "när butiken öppnar", och sökmotorerna släpps in.

## Provat utan riktig butik
`test/vagen_in.py` (hämtning, bygge och alla sidor med ett påhittat sortiment), `test/oppen_butik.py` (öppen butik), `test/kassa_shopify.py` (kassa, tack, presentkort, ånger) och `test/v16_katalog.py`
(120 udda produkter: långa namn, många varianter, slutsålda, utan mått).
