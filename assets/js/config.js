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
  /* domain: butiken.myshopify.com. token: the public Storefront key (Shopify: Headless), made to be seen in a browser. Never an Admin key.
     account: the address of the customers' own order pages in Shopify (Settings, Customer accounts), where they sign in with a code from their e-mail.
     codes.svep: the discount code for a Svep-paket. Each look has its own code, LOOK-<name>. tools/kolla_kassan.py tries them all. */
  shopify: { domain: "", token: "", version: "2026-10", account: "", codes: { svep: "SVEP" } },
  /* messages from the forms (Kontakt, Ångra avtalet, ideas, votes) to RumIQ's inbox on the server. live: true once the edge function
     "inkorg" is deployed (docs/overlamning/studio-server.md 25). false = the page writes the message as an e-mail that the customer sends. */
  inbox: { live: false, fn: "inkorg" },
  delivery: { fromCountry: "Lager i EU", minDays: 2, maxDays: 5, cutoffHour: 14, openPurchaseDays: 30, withdrawalDays: 14, returnText: "Returen skickas till en adress i Sverige.", returnVia: ["hos ett ombud", "i ett paketskåp"] },
  company: { name: "", orgnr: "", vat: "", address: "", returnAddress: "", phone: "", email: "support@rumiq.se" }, /* the one place: the footer, Kontakt, the terms, Företagsinformation and the product feed read it */
  /* THE SWITCH FOR OPENING DAY (29 dec). false = the products are examples and nothing is charged: the pages say so. true = the shop
     sells: every such text goes away on all pages at once, and tools/build.py lets search engines in. Code asks with RQ_WHEN(before, after).
     The build refuses true until tools/redo.py finds nothing missing (Shopify, company, legal texts, delivery). */
  open: false,
  legalReviewed: false, /* the day the reviewed terms start to hold, "2027-01-15", once a lawyer has read them: the line "Utkast" goes away and the pages say "Gäller från …" (true = the same, without the day) */
  /* services for statistics and advertising that are switched on, by name: { stats: ["Google Analytics"], marketing: ["Meta"] }.
     Empty = nothing to ask about: no cookie box, and the cookie page says so. A new name makes the box ask everyone again. */
  trackers: { stats: [], marketing: [] },
  /* recalled products, shown under Produktsäkerhet: [{ name: "Lampa X", text: "Sluta använda den. Skriv till oss, så får du pengarna tillbaka." }] */
  recalls: [],
  /* offer: before the opening. offerOpen: afterwards, and only while the newsletter is live, since the code is sent by it */
  waitlist: { table: "waitlist", offer: "10 % på första köpet när vi öppnar", offerOpen: "10 % på första köpet" },
  /* founder 19 dec: sign-ups go to Shopify with the customer's yes. live: true once the edge function "newsletter" is deployed
     and SHOPIFY_STORE and SHOPIFY_ADMIN_TOKEN are in Supabase (docs/overlamning/studio-server.md 19). false = the waitlist table only. */
  newsletter: { live: false, fn: "newsletter" },
  /* reviews: the numbers come with the products from the review app in Shopify. true only when the app is set to take reviews from
     buyers alone: the page then says so, and the law asks for it (docs/overlamning/produkter.md). false = no stars are shown. */
  reviewsVerified: false,
  /* Nyheter comes into the menus by itself when some things are newer than two months and others older; true shows it before that */
  showNews: false,
  lookDiscount: 0.1,
  svepBundle: { min: 3, rate: 0.1 }, // founder 27 nov: 10 % from three things; adjusted in Shopify when it is connected
  freeShippingFrom: 799,
  shipping: { pickup: 49, home: 89 }, // kr to pickup point/parcel locker and to the door (examples until the carrier is chosen)
  payments: [], // e.g. ["Kort", "Klarna", "Swish", "Apple Pay", "Google Pay"] once they are switched on in Shopify
  // AI room pictures (Mitt rum). The founder's limits; the server enforces the same numbers in the plans table.
  // serverLibrary: the customer's saved AI pictures are also kept in the account and shown on every device (edge function
  // "ai-library", studio-server.md 23). false = on this device only, and the page says so.
  studio: { freeImages: 10, plusImages: 50, plusPrice: 99, proPrice: 499, dailyFree: 10, dailyPlus: 30, dailyPro: 100, purchaseBonus: 10, serverLibrary: true, aiLive: true, chatLive: false, createFree: 3, createLive: true }, /* aiLive: the real AI pictures are on (founder 7 dec, with the fal key on the server). false = nothing is sent and the page shows a marked preview instead */
};
window.RQ_WHEN = (before, after) => (window.RQ_CONFIG.open === true ? after : before);
/* what a sign-up gives, in the words that are true today; "" = promise nothing */
window.RQ_OFFER = () => { const C = window.RQ_CONFIG, w = C.waitlist || {}; return C.open === true ? ((C.newsletter || {}).live ? w.offerOpen || "" : "") : w.offer || ""; };
/* the founder's own try-out of the real AI before it is switched on for everyone (founder 7 dec): open the site once with
   ?ai-test=1 and this browser makes real AI pictures (signed in, counted and paid as usual); ?ai-test=0 turns it off again */
try { const m = /[?&]ai-test=([01])/.exec(location.search); if (m) { if (m[1] === "1") localStorage.setItem("rumiq-ai-test", "1"); else localStorage.removeItem("rumiq-ai-test"); }
  if (localStorage.getItem("rumiq-ai-test") === "1") window.RQ_CONFIG.studio.aiLive = true; } catch (e) { /* no storage: the AI stays as the line above says */ }
