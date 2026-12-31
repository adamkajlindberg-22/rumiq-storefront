# Lanseringslistan (30 december)

Allt som ska hända från i dag till att RumIQ säljer på riktigt, i ordning. **Du** = grundaren. **Claude** = görs i Claude Code när du säger till.
Vad som är genomgånget på sajten, del för del, står i `lanseringskoll.md`. `python3 tools/redo.py` säger när som helst vad som stoppar öppningen.

## 1. Före allt annat: bolaget och sortimentet
- [ ] **Du:** Företaget registrerat: namn, organisationsnummer, adress och telefon.
- [ ] **Claude:** Fyller i `company` i `assets/js/config.js` (namn, organisationsnummer, momsnummer, adress, returadress) och raden `bolag` överst i mejlen.
- [ ] **Du:** 80–150 produkter i Shopify. Främst lampor, textil, tavlor, förvaring och småmöbler, och mindre dukning och kök.
  - Leverantörens egna produktbilder.
  - Mått som metafält (`rumiq.width_cm`, `height_cm`, `depth_cm`).
  - Uppgifterna om produktsäkerhet (`rumiq.maker`, `rumiq.eu_responsible`, `rumiq.safety`). Lampor ska vara CE-märkta.
- [ ] **Du:** Provbeställ från leverantören och kontrollera att varan ser ut som bilden och att paketet är neutralt.
- [ ] **Du:** Taggar, metafält, minst fyra looks och en publik Storefront-nyckel enligt `produkter.md`.
- [ ] **Claude:** Fyller i `shopify` i `config.js` och kör `tools/hamta_produkter.py`. Produkter, bilder, looks och engelska kommer då på plats av sig själva. Tittar igenom startsidans film, exempelrummen och artiklarna mot de riktiga sakerna. Tar nya bilder av appen med `tools/appbilder.py`.

## 2. Betalning och frakt
- [ ] **Du:** Slå på betalsätten i Shopify (kort, Klarna, Swish, Apple Pay, Google Pay).
- [ ] **Claude:** Fyller i `payments` i `config.js`, så att raden med betalsätt syns.
- [ ] **Du:** Välj fraktbolag och priser. Bestäm gränsen för fri frakt (i dag 799 kr), returadressen och ombuden.
- [ ] **Du:** Bekräfta leverantörernas leveransregler och lagerplats, vart vi levererar och vem som betalar returfrakten.
- [ ] **Claude:** Uppdaterar `shipping`, `freeShippingFrom` och `delivery` (även `returnCost` och `deliveryArea`, med engelska) i `config.js`.
- [ ] **Du:** Rabattkoder: en per look och `SVEP`, och presentkortet som produkt (`produkter.md` avsnitt 4).
- [ ] **Claude:** Kör `tools/kolla_kassan.py`, som provar rabatterna och frakten i Shopifys kassa.
- [ ] **Du:** Gör ett riktigt köp och en retur från början till slut.

## 3. Mejl (se `mejl.md`)
- [ ] **Du:** Klistra in de åtta aviseringarna i Shopify, ladda upp loggan och välj färgen `#2C4A3E`.
- [ ] **Du:** Använd en avsändaradress på egen domän, verifiera domänen och skicka testmejl.
- [ ] **Du:** Skapa rabattkoden `VALKOMMEN10` och lägg in utskicken i Shopify Messaging.
- [ ] **Du:** Slå på e-postmarknadsföring i kassan (tom från början).
- [ ] **Du säger ja, Claude driftsätter:** inkorgen för Kontakt och Ångra avtalet (`studio-server.md` avsnitt 25). Lagen kräver att en ånger tas emot direkt och bekräftas, så butiken går inte att öppna utan den. Du behöver ett konto hos Resend, som skickar mejlen.
- [ ] **Du säger ja, Claude driftsätter:** mejlet när en slutsåld vara är tillbaka (avsnitt 26).
- [ ] **Du säger ja, Claude driftsätter:** skyddet för de betalande kunderna och vakten som mejlar dig när något slutar fungera (avsnitt 29 och 30). Allt som väntar står i ordning i avsnitt 31.
- [ ] **Du:** Stäng av "Allow new users to sign up" i Supabase (Authentication, Sign In / Providers). Kunderna loggar in via sajten och märker inget.
- [ ] **Valfritt:** nyhetsbrevet direkt till Shopify (avsnitt 19).

- [ ] **Du:** Fyll i telefonnumret (`company.phone`). Lagen om distansavtal kräver att det syns före köpet, och bygget vägrar öppna butiken utan det.
- [ ] **Du:** Producentansvaret. Säljer ni lampor, laddbara saker eller batterier behöver ni vara med i en godkänd insamling (till exempel El-Kretsen eller Recipo) om ni för in varorna i Sverige, och kunden ska få lämna in en gammal sak av samma slag när den köper en ny. Fråga också om förpackningarna. Bestäm var kunden lämnar in, så skriver Claude det på sidan Produktsäkerhet.
- [ ] **Om ni slår på statistik eller annonser:** skriv namnen i `trackers` i `config.js`. Då kommer cookierutan fram och frågar kunden. I dag är listan tom, och då visas ingen ruta.

## 4. Studio Plus och Studio Pro (se `studio-server.md` avsnitt 17)
- [ ] **Du:** Lägg in `STRIPE_SECRET_KEY` och `STRIPE_WEBHOOK_SECRET` i Supabase och skapa webhooken i Stripe.
- [ ] **Du:** Slå på byte mellan abonnemang i kundportalen och kvitton i Stripe.
- [ ] **Du:** Provköp båda i testläge och sedan på riktigt.
- [ ] **Du:** Fyll på saldot hos fal (Billing). I dag svarar bildtjänsten att saldot är slut, så ingen bild kan göras.
- [ ] **Du:** Gör den första riktiga AI-bilden i Mitt rum och titta på resultatet.

## 5. Egen domän (till exempel rumiq.se)
Gör hela steget på en gång, samma dag.
- [ ] **Du:** Köp domänen och peka den mot GitHub Pages (fyra A-poster och en CNAME för www, enligt GitHubs guide). Slå på "Enforce HTTPS" under repots Settings > Pages.
- [ ] **Claude:** Byter `SITE` överst i `tools/build.py`. Det är det enda stället i koden. Bygget skriver då filen `CNAME`, och 404-sidan, mejlen, sajtkartan och produktflödet följer med. Sedan körs mejlbyggaren igen, så att raden `site` i mejlen blir rätt.
- [ ] **Du:** Lägg till den nya adressen där inloggning och betalning skickar tillbaka kunden:
  - Firebase: Authentication > Settings > Authorized domains.
  - Supabase: Authentication > URL Configuration (Site URL och Redirect URLs).
  - Supabase-hemligheterna `SITE_URL` och `SITE_ORIGIN` (Stripe och AI-bilderna använder dem).
  - Google Cloud: inloggningen med Google, under tillåtna adresser.
- [ ] **Du:** Klistra in aviseringarna i Shopify igen om raden `site` har ändrats.

## 6. Lanseringsdagen
- [ ] **Claude:** Sätter `legalReviewed` till dagen villkoren börjar gälla när en jurist har läst dem, och `open: true` i `config.js`. Det är den enda brytaren: kassan, texterna och sökmotorerna följer med. Bygget vägrar om `tools/redo.py` hittar något som stoppar.
- Sidan Nyheter kommer in i menyn av sig själv när butiken är äldre än två månader och minst tre varor är nyare än så. Erbjudanden kommer in när något har nedsatt pris.
- [ ] **Claude:** Kör ett fullt bygge och alla tester, och publicerar efter ditt ja.
- [ ] **Du:** Lägg till sajten i Google Search Console och skicka in `sitemap.xml`. Lägg in produktflödet `feed/products.xml` i Google Merchant Center om du vill synas under Shopping.
- [ ] **Du:** Prova på din egen telefon: köp, Mitt rum, Svep, inloggning och nyhetsbrev.

## 7. Första veckorna
- [ ] **Du:** Välj en tjänst för statistik med samtycke, så kopplar Claude in den bakom cookievalet. Du ser då vilka verktyg som leder till köp.
- [ ] **Du:** Slå på omdömen när de första köpen är levererade (produkter.md, "Omdömen") och lägg ett ansikte på Om oss.
- [ ] **Du:** Pinterest-konto, och dela rumsbilder med RumIQ-namnet.
- [ ] **Vänta med:** app i App Store, mer på engelska och nya verktyg tills butiken säljer.
