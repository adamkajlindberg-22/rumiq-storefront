/* RumIQ site settings. Fill these in before launch; nothing else in the code needs to change.

   AUTH
   provider: "demo"     = accounts live only in this browser (preview).
             "supabase" = real accounts with Supabase Auth. Needs url + anonKey below, and each
                          social provider switched on in the Supabase dashboard
                          (Authentication > Providers) with its own client id and secret:
                          Google (Google Cloud console), Apple (Apple Developer account),
                          Microsoft (Azure "azure"), Facebook (Meta for Developers).
                          If the auth server cannot be reached (for example in the claude.ai preview,
                          which blocks other sites), the site falls back to demo mode by itself.
   "firebase" = real accounts with Firebase Authentication, like Skål & Co (founder 28 nov). Fill in firebase
                below from the Firebase console (Project settings, Your apps, Web app): apiKey, authDomain,
                projectId, appId and databaseURL (Realtime Database, europe-west1). These are public values.
                Switch on Google (and Apple, then apple: true) under Authentication > Sign-in method, add the
                site's address under Authentication > Settings > Authorized domains, and set the database rules
                in docs/overlamning/firebase.md. Until firebase is filled in, the Supabase values below are used.
   social: which buttons to show, in this order. On the live site a button only shows once that
           provider is switched on in Supabase.
   redirect: where the provider sends people back after signing in (your live address).

   DELIVERY (Leveranskoll on every product)
   fromCountry: where orders ship from, e.g. "Lager i EU". minDays/maxDays: delivery time in business days
   (weekends skipped; orders after cutoffHour count from the next weekday). openPurchaseDays: days of open
   purchase shown instead of the legal 14-day withdrawal line. withdrawalDays: the right of withdrawal the law gives
   (14). Pages read both numbers from here (RQ.shop.returnsLine()), nobody types them by hand. The values below are RumIQ's TARGET from the
   business plan; confirm them with the chosen supplier before launch.
   returnText: one sentence on how returns work. Empty = the page says "Bekräftas innan vi öppnar".
   returnVia: where a return can be handed in, shown on the returns page (target: pickup point and parcel locker;
              confirm with the carrier). Empty = not shown.
   A product can override these later with its own "ship" field.

   OFFERS
   lookDiscount: share off when every product in a ready-made look is in the cart (0.10 = 10 %). 0 = off.
                 The same discount must exist in Shopify (automatic discount) before launch.
   svepBundle: Svep-paket and Gruppris. What you saved in one Svep round (or what a Svep tillsammans group liked) and
               buy together, from `min` things, costs `rate` less (0.10 = 10 %). null = off. Like lookDiscount it must
               also exist in Shopify (an automatic discount) before launch.
   freeShippingFrom: order value in kr from which shipping is free, shown as a meter in the cart.
                     null = no meter (do not promise free shipping before it is decided).

   COMPANY: shown in the footer. Empty fields = the footer says the details are published before launch.

   payments: the payment methods switched on in Shopify, shown as a row on product pages and in the
             checkout. Empty = no row (do not show methods that are not live).

   FORMS
   formEndpoint: Formspree (or similar) URL for the waiting list, newsletter and contact form.
                 Empty = preview mode, nothing is sent and the page says so. */
window.RQ_CONFIG = {
  auth: {
    provider: "firebase",
    firebase: { apiKey: "AIzaSyAjgql9V5FmvR4XnNrOaikY5L8MZV7e1to", authDomain: "rumiq-42876.firebaseapp.com", projectId: "rumiq-42876", appId: "1:1095318893056:web:56e9ec872e7185dc07dee5", databaseURL: "https://rumiq-42876-default-rtdb.europe-west1.firebasedatabase.app", apple: false }, // founder fills in (public web config)
    supabaseUrl: "https://viiqzkuwmhnnhtlcwlpi.supabase.co",
    supabaseAnonKey: "sb_publishable_Wq2AVOAvXSXt9-U90ytpMA_n9Tri6Td", // public key, safe in the browser

    social: ["google"],
    redirect: "",
  },
  formEndpoint: "",
  delivery: { fromCountry: "Lager i EU", minDays: 2, maxDays: 5, cutoffHour: 14, openPurchaseDays: 30, withdrawalDays: 14, returnText: "Returen skickas till en adress i Sverige.", returnVia: ["hos ett ombud", "i ett paketskåp"] },
  company: { name: "", orgnr: "", address: "", phone: "", email: "support@rumiq.se" },
  waitlist: { table: "waitlist", offer: "10 % på första köpet när vi öppnar" },
  /* founder 19 dec: sign-ups go to Shopify with the customer's yes. live: true once the edge function "newsletter" is deployed
     and SHOPIFY_STORE and SHOPIFY_ADMIN_TOKEN are in Supabase (docs/overlamning/studio-server.md 19). false = the waitlist table only. */
  newsletter: { live: false, fn: "newsletter" },
  showNews: false, // true once there are real new arrivals; until then Nyheter is hidden from the menus
  lookDiscount: 0.1,
  svepBundle: { min: 3, rate: 0.1 }, // founder 27 nov: 10 % from three things; adjusted in Shopify when it is connected
  freeShippingFrom: 799,
  shipping: { pickup: 49, home: 89 }, // kr to pickup point/parcel locker and to the door (examples until the carrier is chosen)
  payments: [], // e.g. ["Kort", "Klarna", "Swish", "Apple Pay", "Google Pay"] once they are switched on in Shopify
  // AI room pictures (Mitt rum). The founder's limits; the server enforces the same numbers in the plans table.
  // serverLibrary: true once the edge function "ai-library" is deployed (see studio-server.md): "Mina rumsbilder" then
  // comes from the private results bucket. Until then the pictures are kept on this device only, and the page says so.
  studio: { freeImages: 10, plusImages: 100, plusPrice: 99, proPrice: 499, dailyFree: 10, dailyPlus: 30, dailyPro: 100, purchaseBonus: 10, serverLibrary: false, aiLive: true, chatLive: false, createFree: 3, createLive: false }, /* aiLive: the real AI pictures are on (founder 7 dec, with the fal key on the server). false = nothing is sent and the page shows a marked preview instead */
};
/* the founder's own try-out of the real AI before it is switched on for everyone (founder 7 dec): open the site once with
   ?ai-test=1 and this browser makes real AI pictures (signed in, counted and paid as usual); ?ai-test=0 turns it off again */
try { const m = /[?&]ai-test=([01])/.exec(location.search); if (m) { if (m[1] === "1") localStorage.setItem("rumiq-ai-test", "1"); else localStorage.removeItem("rumiq-ai-test"); }
  if (localStorage.getItem("rumiq-ai-test") === "1") window.RQ_CONFIG.studio.aiLive = true; } catch (e) { /* no storage: the AI stays as the line above says */ }
