# Lanseringslistan (19 december)

Allt som ska hända från i dag till att RumIQ säljer på riktigt, i ordning. **Du** = grundaren. **Claude** = görs i Claude Code när du säger till.
Sajten själv är klar: funktioner, verktyg, utseende, texter, regler och mejl är granskade och testade. Det som återstår är att koppla in de riktiga delarna.

## 1. Före allt annat: bolaget och sortimentet
- [ ] **Du:** Företaget registrerat: namn, organisationsnummer, adress och telefon.
- [ ] **Claude:** Fyller i `company` i `assets/js/config.js` (sidfoten, villkoren och kvittot) och raden `bolag` överst i mejlen.
- [ ] **Du:** 80–150 produkter i Shopify. Främst lampor, textil, tavlor, förvaring och småmöbler, och mindre dukning och kök.
  - Leverantörens egna produktbilder.
  - Mått som metafields (`rumiq.width_cm`, `height_cm`, `depth_cm`, `surface`, `pack_count`).
  - Uppgifterna om produktsäkerhet (`rumiq.maker`, `rumiq.eu_responsible`, `rumiq.safety`). Lampor ska vara CE-märkta.
- [ ] **Du:** Provbeställ från leverantören och kontrollera att varan ser ut som bilden och att paketet är neutralt.
- [ ] **Du:** Taggar och metafält enligt `produkter.md`, och en Storefront-nyckel.
- [ ] **Claude:** Kopplar Shopify till sajten i stället för exempelprodukterna (`assets/js/data.js`). Kör `tools/kolla_produkter.py` och gör om looks, exempelrum, film och Svep-teman med riktiga produkter.

## 2. Betalning och frakt
- [ ] **Du:** Slå på betalsätten i Shopify (kort, Klarna, Swish, Apple Pay, Google Pay).
- [ ] **Claude:** Fyller i `payments` i `config.js`, så att raden med betalsätt syns.
- [ ] **Du:** Välj fraktbolag och priser. Bestäm gränsen för fri frakt (i dag 799 kr), returadressen och ombuden.
- [ ] **Du:** Bekräfta leverantörernas leveransregler och lagerplats, och vilka länder vi säljer till. (Stod tidigare på sidan Frakt & leverans, där kunder såg det.)
- [ ] **Claude:** Uppdaterar `shipping`, `freeShippingFrom` och `delivery` i `config.js`.
- [ ] **Du:** Gör ett riktigt köp och en retur från början till slut.

## 3. Mejl (se `mejl.md`)
- [ ] **Du:** Klistra in de åtta aviseringarna i Shopify, ladda upp loggan och välj färgen `#2C4A3E`.
- [ ] **Du:** Använd en avsändaradress på egen domän, verifiera domänen och skicka testmejl.
- [ ] **Du:** Skapa rabattkoden `VALKOMMEN10` och lägg in utskicken i Shopify Messaging.
- [ ] **Du:** Slå på e-postmarknadsföring i kassan (tom från början).
- [ ] **Valfritt:** nyhetsbrevet direkt till Shopify (`studio-server.md` avsnitt 19).

## 4. Studio Plus och Studio Pro (se `studio-server.md` avsnitt 17)
- [ ] **Du:** Lägg in `STRIPE_SECRET_KEY` och `STRIPE_WEBHOOK_SECRET` i Supabase och skapa webhooken i Stripe.
- [ ] **Du:** Slå på byte mellan abonnemang i kundportalen och kvitton i Stripe.
- [ ] **Du:** Provköp båda i testläge och sedan på riktigt.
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
- [ ] **Claude:** Sätter `LAUNCH = True` i `tools/build.py`. Då får sökmotorerna läsa sajten; i dag säger varje sida `noindex`.
- [ ] **Claude:** Sätter `showNews: true` när det finns riktiga nyheter. Raden "Utkast. Texten kontrolleras ..." överst i villkoren och policyerna tas bort när en jurist har läst dem.
- [ ] **Claude:** Kör ett fullt bygge och alla tester, och publicerar efter ditt ja.
- [ ] **Du:** Lägg till sajten i Google Search Console och skicka in `sitemap.xml`. Lägg in produktflödet `feed/products.xml` i Google Merchant Center om du vill synas under Shopping.
- [ ] **Du:** Prova på din egen telefon: köp, Mitt rum, Svep, inloggning och nyhetsbrev.

## 7. Första veckorna
- [ ] **Du:** Välj en tjänst för statistik med samtycke, så kopplar Claude in den bakom cookievalet. Du ser då vilka verktyg som leder till köp.
- [ ] **Du:** Samla omdömen från de första köpen (till exempel Trustpilot) och lägg ett ansikte på Om oss.
- [ ] **Du:** Pinterest-konto, och dela rumsbilder med RumIQ-namnet.
- [ ] **Vänta med:** app i App Store, mer på engelska och nya verktyg tills butiken säljer.
