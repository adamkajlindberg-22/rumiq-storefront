# Inloggning med Firebase (som Skål & Co)

Grundaren 28 november: Google-inloggningen ska gå via Firebase, precis som på Skål & Co.
Koden är klar (`assets/js/auth.js`, läget `"firebase"`). Den används så fort Firebase-uppgifterna är ifyllda
i `assets/js/config.js`. Fram till dess används Supabase som tidigare, så inget slutar fungera.

## Så slår du på det (cirka 10 minuter)

1. **Skapa projektet.** Gå till console.firebase.google.com och välj *Lägg till projekt*, till exempel "rumiq".
   Använd ett eget projekt för RumIQ, inte Skål & Co:s, så att kunderna hålls isär.
2. **Lägg till en webbapp.** Välj *Projektinställningar*, *Dina appar* och webbikonen `</>`.
   Där visas `firebaseConfig`.
3. **Slå på Google.** Välj *Authentication*, *Sign-in method* och *Google*, och sedan *Aktivera*.
   Slå på *E-post/lösenord* också om du vill ha det som alternativ.
   Apple kräver ett Apple Developer-konto. Slå på det senare och skriv då `apple: true` i config.js.
4. **Tillåt adressen.** Under *Authentication*, *Settings*, *Authorized domains*, lägg till
   `adamkajlindberg-22.github.io` och senare `rumiq.se`.
5. **Skapa databasen.** Välj *Realtime Database*, *Skapa databas*, plats `europe-west1` (Belgien), läge *låst*.
   Klistra sedan in reglerna nedan under *Regler*.
6. **Fyll i config.js.** Fyll i `auth.firebase` med fem värden från `firebaseConfig`:
   `apiKey`, `authDomain`, `projectId`, `appId` och `databaseURL`. De är offentliga, precis som på
   Skål & Co, och skyddas av reglerna och de tillåtna adresserna.

## Databasregler (Realtime Database)

Varje kund når bara sin egen post, `rumiq/{uid}`:

```json
{
  "rules": {
    "rumiq": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    }
  }
}
```

## Vad som sparas på kontot

Samma som tidigare i Supabase, som en JSON-post per kund (`{ json, ts }`):
- namn, telefon, adress och nyhetsbrev
- favoriter, listor, stil och Svep-smak
- looks, artiklar, rum (Mitt hem) och beställningar

När man loggar in slås det som finns i webbläsaren ihop med det som finns på kontot.

## Hur inloggningen fungerar

- **Google:** öppnas i ett popup-fönster. Blockerar telefonen popup-fönster går det via Googles sida och tillbaka.
  Efter inloggningen kommer kunden tillbaka till sidan hen var på, och det hen höll på med (till exempel ett hjärta)
  är gjort.
- **E-post:** med lösenord, minst 6 tecken. Det finns "Glömt lösenordet?", och Firebase skickar en bekräftelselänk
  när ett konto skapas.
- **Radera konto:** posten i databasen och kontot tas bort.

## AI-bilderna (när servern slås på)

AI-servern i `studio-server.md` kontrollerade tidigare Supabase-inloggningen. Med Firebase skickar sajten
Firebase-inloggningens id-token (`RQ.auth.token()`). Servern ska då antingen kontrollera den med Firebase Admin,
eller ha Firebase som tredjepartsinloggning i Supabase (Authentication, Third-party auth, Firebase).
Det är ett serverbeslut för grundaren. Inget är ändrat på servern.
