# RumIQ:s mejl (19 december)

Grundaren 19 dec: "snygga och fina mejl med tillhörande loggor etc, kravet är att det ska kännas lyxigt och enkelt".
Alla mejl har samma utseende som sajten:
- lugn stenfärgad bakgrund och ett papperskort
- loggan överst och en tunn linje under den
- liten grön rubrik, stor rubrik och en mörk knapp
- tunna linjer mellan delarna och Familjen Grotesk där mejlprogrammet klarar det

Inget av det här skickas härifrån. Du klistrar in mejlen i Shopify.

## Filerna
| Mapp | Vad |
|---|---|
| `mejl/shopify/` | Nio aviseringar som Shopify skickar automatiskt |
| `mejl/utskick/` | Tre utskick till Shopify Messaging |
| `mejl/forhandsvisning/` | Varje mejl med exempeldata, öppnas i webbläsaren |
| `mejl/amnesrader.json` | Ämnesraden till varje mejl |
| `assets/brand/mejl/` | Loggan som PNG och rumsbilderna som JPG. Mejlprogram visar inte SVG eller webp |

Allt byggs av `tools/mejl/build_mejl.py`. Ändra texter där och kör `python3 tools/mejl/build_mejl.py` igen, så skrivs filerna om.
Med `--shots` blir det också bilder på dator och telefon.

## 1. Aviseringarna i Shopify (gör en gång)
Shopify: **Inställningar > Aviseringar > Kundaviseringar**. För varje mejl: öppna det, välj **Redigera kod**, ersätt allt med filens innehåll, skriv ämnesraden och spara.

| Shopify kallar den | Fil | Ämnesrad |
|---|---|---|
| Orderbekräftelse | `orderbekraftelse.liquid` | `Tack för din beställning {{ order_name }}` |
| Leveransbekräftelse | `leveransbekraftelse.liquid` | `Din beställning {{ order_name }} är på väg` |
| Leveransuppdatering | `leveransuppdatering.liquid` | `Ny information om din leverans {{ order_name }}` |
| Ute för leverans | `ute-for-leverans.liquid` | `Din beställning kommer i dag` |
| Levererad | `levererad.liquid` | `Din beställning har kommit fram` |
| Order avbruten | `order-avbruten.liquid` | `Din beställning {{ order_name }} är avbruten` |
| Återbetalning av order | `aterbetalning.liquid` | `Vi har betalat tillbaka {{ amount \| money }}` |
| Övergiven kassa | `overgiven-kassa.liquid` | `Din varukorg väntar på dig` |
| Presentkort skapat | `presentkort.liquid` | `{% if gift_card.recipient %}Du har fått ett presentkort{% else %}Ditt presentkort{% endif %} på {{ gift_card.initial_value \| money }}` |

Innan du sparar den första:
1. **Kör `python3 tools/mejl/build_mejl.py`** när `config.js` är ifylld. Företagets namn, organisationsnummer och adress, leveranstiden, öppet köp och vem som betalar returfrakten hämtas därifrån, så att mejlen alltid säger samma sak som sajten. Ändras något av det: kör igen och klistra in mejlen på nytt. `tools/redo.py` säger till om företagsuppgifterna saknas.
2. **Inställningar > Aviseringar > Anpassa e-postmallar:** ladda upp `assets/brand/mejl/rumiq-logo.png` som logga med bredden 132 och välj accentfärgen `#2C4A3E`. Mejlen använder den loggan; utan den används loggan från sajten.
3. **Avsändare:** Inställningar > Aviseringar > Avsändarens e-post. Använd en adress på RumIQ:s egen domän (till exempel `hej@rumiq.se`) och verifiera domänen, annars hamnar mejlen lättare i skräpposten.
4. **Provskicka:** varje avisering har **Skicka testmejl**. Titta på det i telefonen och i Gmail.

Shopifys egna mejl som inte finns här (till exempel kontoinbjudan och returer) får sin färg och logga från punkt 2. RumIQ:s inloggning går via Supabase och Firebase, inte Shopify, så Shopifys kontomejl används inte.

## 2. Utskicken i Shopify Messaging
Shopify Messaging hette förut Shopify Email. Skapa ett mejl, lägg till sektionen **Anpassad Liquid** (Custom Liquid) och klistra in filen.

| Utskick | Fil | Ämnesrad | Förhandstext |
|---|---|---|---|
| Välkommen (automatiskt när någon skriver upp sig) | `valkommen.liquid` | Välkommen till RumIQ | Här är 10 % på ditt första köp. |
| Tack för köpet (automatiskt cirka 14 dagar efter leverans) | `tack-for-kopet.liquid` | Hur trivs den hemma? | Några råd så att den håller länge. |
| Nyheter (en eller två gånger i månaden) | `nyheter.liquid` | Nytt hos RumIQ | Veckans rum och det senaste vi valt ut. |

- **Rabattkoden `VALKOMMEN10`** i välkomstmejlet måste du skapa själv: Rabatter > Skapa rabatt, 10 %, en gång per kund. Sajten lovar "10 % på första köpet när vi öppnar".
- **Nyheter:** byt rubrik, text och bild varje gång. Lägg Shopifys egen produktsektion under blocket, så hämtas bilder och priser från butiken.
- **Automatiska flöden:** Marknadsföring > Automatiseringar. Välj "Välkommen ny prenumerant", "Övergiven varukorg" och "Efter köp", och byt innehållet mot blocken ovan.
- **Avregistrering:** Shopify Messaging lägger själv till länken längst ner. Ta inte bort den.
- **Bilderna** ligger på sajten (`assets/brand/mejl/`). Byter sajten adress måste raden `site` överst i blocket ändras.

## 3. Kvitton för Studio Plus och Studio Pro (Stripe)
Stripe skickar kvittot för abonnemangen.
1. Stripe: **Inställningar > Varumärke**. Ladda upp `assets/brand/mejl/rumiq-logo.png` och ikonen `assets/brand/icon-512.png`, och välj färgen `#2C4A3E`.
2. **Inställningar > Kundmejl:** slå på "Lyckade betalningar" och "Återbetalningar". Välj svenska.
3. Skicka ett testkvitto till dig själv.

## 4. Samtycke och regler
- Nyhetsbrev bara till den som själv sagt ja. Kryssrutan när man skapar konto är tom från början, och sidfoten säger vad man skriver upp sig på.
- Varje utskick har en avregistreringslänk. I Min profil > Inställningar kan man också säga nej.
- Den som har köpt får erbjudanden om liknande produkter bara om hen kunde säga nej när hen köpte. Slå på rutan för e-postmarknadsföring i kassan: **Inställningar > Kassa > Marknadsföringsval**, och låt den vara tom från början.
- Hur adresserna kommer från sajten till Shopify: `studio-server.md` avsnitt 19.
