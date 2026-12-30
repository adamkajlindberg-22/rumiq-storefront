/* Sign-in layer. Pages call RQ.auth only.
   "demo": everything stays in this browser, no email is sent, no provider is contacted. Only when
           config.js says provider "demo", or on a developer's own machine (localhost) when the auth
           server cannot be reached.
   "firebase": real accounts through Firebase Authentication, as on Skål & Co (founder 28 nov): Google in a pop-up
               (a redirect where pop-ups are blocked), Apple when switched on, e-mail with a password. What is saved
               follows the account in Firebase's Realtime Database, one record per customer: rumiq/{uid}.
               Used as soon as config.js has the Firebase web config; until then Supabase (below) as before.
   "supabase": real accounts through Supabase Auth (Google, Apple, Microsoft, Facebook, email code).
   "pending": configured for Supabase, not asked yet (the server is only contacted when it is needed).
   "down": configured for Supabase but the auth server did not answer. Nobody is signed in with a
           made-up account then: the account pages say that sign-in cannot be reached right now.
   Switch in config.js. */
(function () {
  const RQ = window.RQ, S = RQ.shop;
  const CFG = (window.RQ_CONFIG && window.RQ_CONFIG.auth) || { provider: "demo", social: ["google", "apple"] };
  const NAMES = { google: "Google", apple: "Apple", azure: "Microsoft", facebook: "Facebook" };
  let sb = null, pendingCode = null, fb = null;
  /* one sign-in (founder 3 dec): a customer signed in with Firebase also has a session on the AI server, made invisibly by
     the function firebase-login. Kept apart from everything else (its own storage key), signed out with the customer. */
  let sbAi = null, sbAiWait = null;
  const FB = CFG.firebase || {}, FB_VER = "10.14.1";
  const FB_ON = !!(FB.apiKey && FB.authDomain && FB.projectId); /* the web config from the Firebase console: public values, no secret */

  const loadSupabase = () => new Promise((ok, bad) => {
    if (window.supabase) return ok(window.supabase);
    const s = document.createElement("script");
    s.src = "assets/vendor/supabase.js"; // supabase-js 2.119.2, self-hosted
    s.onload = () => ok(window.supabase); s.onerror = () => bad(new Error("Kunde inte ladda inloggningen."));
    document.head.appendChild(s);
  });
  const fromUser = (u) => u && { email: u.email, name: (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || "", provider: (u.app_metadata && u.app_metadata.provider) || "email", since: u.created_at };

  /* Which customer data follows the account between devices. */
  const SAVED_KEYS = { wish: "rumiq-wish", lists: "rumiq-lists", style: "rumiq-style", articles: "rumiq-articles", looks: "rumiq-looks", orders: "rumiq-orders", taste: "rumiq-taste", home: "rumiq-home" };
  /* what did not fit in a full browser is held by the page (S.store.mem): it goes to the account and away at sign-out like the rest */
  const rawLocal = (k) => { try { return S.store.mem.has(k) ? S.store.mem.get(k) : localStorage.getItem(k); } catch (e) { return null; } };
  const readLocal = (k) => { try { return JSON.parse(rawLocal(k)); } catch (e) { return null; } };
  const writeLocal = (k, v) => { const s = JSON.stringify(v); try { localStorage.setItem(k, s); S.store.mem.delete(k); return true; } catch (e) { if (k !== ASIDE) S.store.mem.set(k, s); return false; } };
  /* Two devices, one account (founder 27 dec). What was last the same in both is remembered here (rumiq-sync-base: id -> fingerprint).
     So a thing that is missing on one side is told apart: new on the other side (kept) or removed here or there (gone in both),
     and of two versions of the same room or list the one that was changed wins. Before this, a room could disappear. */
  const BASE = "rumiq-sync-base";
  const print = (x) => { const t = JSON.stringify(x) || ""; let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return t.length + "." + (h >>> 0).toString(36); };
  const idOf = (x) => (x && typeof x === "object" ? (x.id != null ? String(x.id) : print(x)) : String(x));
  const rowsOf = (k, v) => (k === "home" ? (v && Array.isArray(v.rooms) ? v.rooms : []) : Array.isArray(v) ? v : []);
  const stampOf = (x) => String((x && (x.updated || x.at)) || "");
  const baseOf = () => { const b = readLocal(BASE); return b && b.uid === userId && b.ids ? b.ids : {}; };
  const keepBase = (saved) => { const ids = {}; ["wish", "lists", "articles", "looks", "orders", "home"].forEach((k) => { ids[k] = Object.fromEntries(rowsOf(k, saved[k]).map((x) => [idOf(x), print(x)])); }); ids.style = saved.style ? print(saved.style) : ""; writeLocal(BASE, { uid: userId, ids }); };
  const joined = (L, R, base) => {
    const inL = new Map(L.map((x) => [idOf(x), x])), inR = new Map(R.map((x) => [idOf(x), x])), was = (id) => Object.prototype.hasOwnProperty.call(base, id);
    const pick = (id, l, r) => { const pl = print(l), pr = print(r); if (pl === pr || base[id] === pr) return l; if (base[id] === pl) return r; return stampOf(r) > stampOf(l) ? r : l; };
    return [...L.filter((x) => inR.has(idOf(x)) || !was(idOf(x))).map((x) => (inR.has(idOf(x)) ? pick(idOf(x), x, inR.get(idOf(x))) : x)), ...R.filter((x) => !inL.has(idOf(x)) && !was(idOf(x)))];
  };
  /* Two people, one computer (28 dec). What is personal belongs to the account that is signed in (rumiq-owner). At sign-out it is
     put aside under that account (rumiq-aside) and comes back when the same person signs in again. Someone else who signs in
     meanwhile starts with an empty page, plus what they saved as a guest. Before this, the next person got the first one's
     orders, rooms and pictures, in their own account. Pictures and projects are marked with who made them (ai.js, skapa.js). */
  const OWNER = "rumiq-owner", ASIDE = "rumiq-aside";
  const PERSONAL = [...Object.values(SAVED_KEYS), BASE, "rumiq-chat-saved", "rumiq-style-log", "rumiq-boards", "rumiq-projects", "rumiq-groups", "rumiq-ver-names", "rumiq-room-active", "rumiq-ai-n", "rumiq-ai-consent", "rumiq-ai-proj", "rumiq-ai-gone",
    "rumiq-skapa-ok", "rumiq-skapa-n", "rumiq-skapa-active", "rumiq-seen", "rumiq-watch", "rumiq-svep-rounds", "rumiq-svep-days", "rumiq-svep-daily", "rumiq-svep-badges", "rumiq-svep-looks", "rumiq-svep-name", "rumiq-mala", "rumiq-matt", "rumiq-tavla"];
  const SESSION = ["rumiq-chat", "rumiq-svep-result", "rumiq-svep-two", "rumiq-svep-carry", "rumiq-guide", "rumiq-gift", "rumiq-ord", "rumiq-list"];
  const asides = () => { const m = readLocal(ASIDE); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; };
  const drop = (k) => S.store.del(k);
  const ROOM = ["rumiq-myroom", "rumiq-room-fore", "rumiq-room-golv", "rumiq-scene", "rumiq-roomlearn", "rumiq-room-view", "rumiq-room-way", "rumiq-room-landed", "rumiq-tavla-bild"]; /* the photo you are working on, and what stands in it */
  const putAside = (uid, forget) => {
    const take = (list) => { const o = {}; list.forEach((k) => { const v = rawLocal(k); if (v != null) o[k] = v; }); return o; };
    const m = asides(), mine = take(PERSONAL), room = take(ROOM);
    [...PERSONAL, ...ROOM].forEach(drop); RQ.dropForms(); SESSION.forEach((k) => { try { sessionStorage.removeItem(k); } catch (e) {} }); /* taken away first, so that there is room for the copy */
    delete m[uid]; const keep = (o) => writeLocal(ASIDE, Object.keys(o).length ? { ...m, [uid]: o } : m);
    if (forget) keep({}); else if (!keep({ ...mine, ...room }) && !keep(mine)) keep({}); /* no space: the photo goes first; the rest is in the account */
    if (!Object.keys(asides()).length) drop(ASIDE);
    drop(OWNER); if (RQ.room && RQ.room.reload) RQ.room.reload();
    S.syncTabs(null); document.dispatchEvent(new CustomEvent("rq-owner"));
  };
  /* before someone is let in: what another account left behind goes aside, and what this one left comes back */
  const arrive = (uid) => {
    if (!uid) return; const was = readLocal(OWNER); if (was && was !== uid) putAside(was);
    const m = asides(), mine = m[uid];
    if (mine) {
      const busyRoom = readLocal("rumiq-myroom") != null; /* a photo added as a guest just now stays in the tool */
      Object.entries(mine).forEach(([k, raw]) => { if (busyRoom && ROOM.includes(k)) return; const now = readLocal(k), key = Object.keys(SAVED_KEYS).find((x) => SAVED_KEYS[x] === k); let old = null; try { old = JSON.parse(raw); } catch (e) { return; }
        if (now == null) { writeLocal(k, old); return; }
        if (key && key !== "style" && key !== "taste") { const all = joined(rowsOf(key, now), rowsOf(key, old), {}); writeLocal(k, key === "home" ? { ...old, rooms: all } : all); } }); /* what was saved as a guest in between is kept too */
      delete m[uid]; if (Object.keys(m).length) writeLocal(ASIDE, m); else drop(ASIDE);
      if (RQ.room && RQ.room.reload && !busyRoom) RQ.room.reload();
      S.syncTabs(null);
    }
    writeLocal(OWNER, uid);
  };
  let syncing = false, pushTimer = null, userId = null;

  async function pullProfile(user) {
    arrive(user.id); userId = user.id;
    const { data, error } = await sb.from("profiles").select("full_name, phone, address, marketing, saved").eq("id", user.id).maybeSingle();
    if (error) return console.warn(error);
    mergeIn(data);
    pushProfile(true);
  }
  /* what the account holds, merged into this browser: lists are joined, the newer room set and the richer taste win */
  function mergeIn(data) {
    const before = JSON.stringify(savedNow()); syncing = true;
    try {
      const c = S.customer() || {};
      const addr = (data && data.address) || {};
      const localAddr = c.address || {};
      S.setProfile({ name: c.name || (data && data.full_name) || "", phone: c.phone || (data && data.phone) || "", marketing: !!(data && data.marketing), address: localAddr.street ? localAddr : { ...addr } });
      mergeSaved((data && data.saved) || {});
    } finally { syncing = false; }
    if (JSON.stringify(savedNow()) !== before) fresher(); /* the profile may have been drawn before the account answered: then it said "Skapa ditt första rum" to someone with rooms */
  }
  /* false = this browser had no room for it: then nothing is sent up either, so the account never loses what did not fit here */
  function mergeSaved(saved) {
    const base = baseOf(); let fits = true;
    Object.entries(SAVED_KEYS).forEach(([k, lk]) => {
      const remote = saved[k], local = readLocal(lk);
      if (remote == null) return;
      const put = (v) => { if (print(v) !== print(local) && !writeLocal(lk, v)) fits = false; };
      if (k === "style") { if (!local || (base.style && base.style === print(local))) put(remote); return; }
      if (k === "taste") { if (!local || (remote.n || 0) > (local.n || 0)) put(remote); return; }
      const out = joined(rowsOf(k, local), rowsOf(k, remote), (local && base[k]) || {});
      put(k === "home" ? { ...(remote || {}), ...(local || {}), rooms: out, at: stampOf(remote) > stampOf(local) ? remote.at : (local && local.at) || remote.at } : out);
    });
    S.syncTabs(null); /* hearts and lists on the page show what is true now */
    return fits;
  }
  const savedNow = () => { const saved = {}; Object.entries(SAVED_KEYS).forEach(([k, lk]) => { const v = readLocal(lk); if (v != null) saved[k] = k === "orders" ? v.slice(0, 50) : v; }); return saved; };
  /* Firebase: one record per customer, rumiq/{uid}, holding the same as Supabase's profile row (as JSON, like Skål & Co) */
  const fbRef = (uid) => fb && fb.db ? fb.dbm.ref(fb.db, "rumiq/" + uid) : null;
  async function fbPull(uid) {
    const r = fbRef(uid); if (!r) return;
    try { const s = await fb.dbm.get(r); const v = s.exists() ? s.val() : null; const d = v && v.json ? JSON.parse(v.json) : null; if (d) mergeIn(d); }
    catch (e) { console.warn("RumIQ: Din profil kunde inte hämtas från kontot.", e && e.message); }
    pushProfile(true);
  }
  /* what another device has put there since is read and joined first; if it cannot be read, nothing is written over it */
  const recordNow = (c) => ({ full_name: c.name || null, phone: c.phone || null, address: c.address || {}, marketing: !!c.marketing, locale: (readLocal("rumiq-lang") || "sv"), saved: savedNow() });
  async function fbPush() {
    const c = S.customer(), uid = userId, r = uid && fbRef(uid); if (!c || !r) return;
    try {
      const s = await fb.dbm.get(r), v = s.exists() ? s.val() : null, there = v && v.json ? JSON.parse(v.json) : null; A.lastSync = Date.now();
      if (uid !== userId) return; /* signed out while the account answered */
      const before = JSON.stringify(savedNow());
      if (there && !mergeSaved(there.saved || {})) return;
      const d = recordNow(c), json = JSON.stringify(d); if (JSON.stringify(d.saved) !== before) fresher();
      if (!there || json !== v.json) await fb.dbm.set(r, { json, ts: Date.now() });
      if (uid === userId) keepBase(d.saved);
    } catch (e) { console.warn(e && e.message); }
  }
  /* something came from another device: the page that shows it is drawn again, unless you are in the middle of something */
  const fresher = () => {
    document.dispatchEvent(new CustomEvent("rq-hem")); const at = document.activeElement, busy = document.documentElement.classList.contains("sheet-lock") || (at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName));
    if (!busy && RQ.router && /^(mitt-hem|konto|onskelista)$/.test((RQ.currentRoute && RQ.currentRoute()) || "")) { const y = scrollY; RQ.router(); scrollTo(0, y); }
  };
  /* a page or an app that has been open a while: when you come back to it, or the network does, it asks the account what is new */
  const back = () => {
    if (document.visibilityState !== "visible" || !A.configured) return;
    if (A.blocked && navigator.onLine !== false && S.customer()) { A.retry(); return; }
    if (userId && S.customer() && Date.now() - (A.lastSync || 0) > 20000) { A.lastSync = Date.now(); if (RQ.ai && RQ.ai.cloud) RQ.ai.cloud.at = 0; pushProfile(true); }
  };
  document.addEventListener("visibilitychange", back); addEventListener("online", back); addEventListener("pageshow", (e) => { if (e.persisted) back(); });
  function pushProfile(now) {
    if (!((A.mode === "supabase" && sb) || (A.mode === "firebase" && fb)) || !userId || syncing) return Promise.resolve();
    clearTimeout(pushTimer);
    if (now) return doPush();
    pushTimer = setTimeout(doPush, 1200);
    return Promise.resolve();
  }
  let line = Promise.resolve(); /* one at a time, in order */
  const doPush = () => (line = line.then(pushNow).catch((e) => console.warn(e && e.message)));
  async function pushNow() {
    if (!userId) return;
    if (A.mode === "firebase") return fbPush();
    const c = S.customer(); if (!c) return;
    const { data, error: e0 } = await sb.from("profiles").select("saved").eq("id", userId).maybeSingle(); if (e0) return console.warn(e0);
    if (data && data.saved && !mergeSaved(data.saved)) return;
    const saved = savedNow(), { error } = await sb.from("profiles").upsert({ id: userId, full_name: c.name || null, phone: c.phone || null, address: c.address || {}, marketing: !!c.marketing, locale: (readLocal("rumiq-lang") || "sv"), saved });
    if (error) console.warn(error); else keepBase(saved);
  }
  document.addEventListener("rq-home-saved", () => { if (S.customer() && !S.remote) pushProfile(); }); /* a room made or changed goes to the account at once, not at the next heart */

  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), ms))]);
  const USE_FB = FB_ON && CFG.provider !== "supabase", SB_ON = !!CFG.supabaseUrl && !!CFG.supabaseAnonKey && (CFG.provider === "supabase" || CFG.provider === "firebase");
  const CONFIGURED = USE_FB || SB_ON; /* provider "firebase" without its web config yet: Supabase as before */
  const LOCAL = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const DOWN = "Inloggningen går inte att nå just nu. Försök igen om en stund.";
  // every sign-in call waits for the auth server's answer first, and refuses when there is none
  const need = async () => { await A.start(); if (A.mode !== "supabase" && A.mode !== "demo" && A.mode !== "firebase") throw new Error(DOWN); return A.mode; };
  const FB_ERR = { "auth/operation-not-allowed": "Det här sättet att logga in är inte påslaget än. Fortsätt med Google.", "auth/invalid-credential": "Fel e-post eller lösenord.", "auth/wrong-password": "Fel e-post eller lösenord.", "auth/user-not-found": "Det finns inget konto med den e-posten.", "auth/email-already-in-use": "Det finns redan ett konto med den e-posten. Logga in i stället.", "auth/weak-password": "Lösenordet måste ha minst sex tecken.", "auth/invalid-email": "E-postadressen ser inte rätt ut.", "auth/popup-closed-by-user": "Inloggningen avbröts.", "auth/cancelled-popup-request": "Inloggningen avbröts.", "auth/too-many-requests": "För många försök. Vänta en stund och prova igen.", "auth/network-request-failed": "Ingen kontakt. Kontrollera uppkopplingen.", "auth/requires-recent-login": "Logga in igen först, sedan kan du radera kontot.", "auth/unauthorized-domain": "Inloggningen är inte påslagen för den här adressen än." };
  const fbErr = (e) => new Error(FB_ERR[e && e.code] || "Något gick fel. Prova igen.");
  const provOf = (u) => { const p = (u && u.providerData && u.providerData[0] && u.providerData[0].providerId) || "password"; return p === "google.com" ? "google" : p === "apple.com" ? "apple" : "email"; };
  /* a Firebase user signed in (or out): the shop's customer follows, and Mitt rum comes from the account */
  async function fbUser(u) {
    if (u) { if (userId === u.uid && S.customer()) return; userId = u.uid; arrive(u.uid); S.signIn(u.email || "", u.displayName || "", provOf(u)); await fbPull(u.uid); }
    else { userId = null; if (S.customer() && S.customer().provider !== "demo-local") S.signOut(); aiOut(); }
  }
  const aiOut = () => { if (sbAi) sbAi.auth.signOut({ scope: "local" }).catch(() => {}); try { localStorage.removeItem("rumiq-ai-session"); } catch (e) {} };
  /* the AI server's client for the signed-in customer, or null when no one is signed in.
     Supabase sign-in: the same client. Firebase sign-in: the Firebase login is turned into a session there once, then kept
     and refreshed by itself; a different customer on the same device gets a new one. */
  async function aiServer() {
    if (A.mode === "supabase") return sb;
    const u = A.mode === "firebase" && fb && fb.au.currentUser;
    if (!u || !CFG.supabaseUrl) return null;
    if (!sbAi) { const lib = await withTimeout(loadSupabase(), 8000); sbAi = lib.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, storageKey: "rumiq-ai-session", autoRefreshToken: true, detectSessionInUrl: false } }); }
    const { data } = await sbAi.auth.getSession(), s = data && data.session;
    if (s && s.user && s.user.app_metadata && s.user.app_metadata.firebase_uid === u.uid) return sbAi;
    if (sbAiWait) return sbAiWait;
    sbAiWait = (async () => {
      let r;
      try { r = await withTimeout(fetch(CFG.supabaseUrl.replace(/\/$/, "") + "/functions/v1/firebase-login", { method: "POST", headers: { apikey: CFG.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ id_token: await u.getIdToken() }) }), 15000); }
      catch (e) { throw new Error("network"); }
      if (!r.ok) throw new Error(r.status === 401 ? "not_signed_in" : "server_error");
      const t = await r.json(), { error } = await sbAi.auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token });
      if (error) throw new Error("server_error");
      return sbAi;
    })();
    try { return await sbAiWait; } finally { sbAiWait = null; }
  }

  const A = (RQ.auth = {
    configured: CONFIGURED,
    follows: () => !!S.customer() && (A.mode === "firebase" || A.mode === "supabase"), /* rooms, hearts, lists and style are in the account */
    mode: CONFIGURED ? "pending" : "demo", // "supabase" or "firebase" once it answers, "down" when it does not
    usesPassword: () => A.mode === "firebase", /* e-mail with a password (Firebase) or a six-digit code (Supabase, the demo) */
    downText: DOWN,
    live: {},                // social providers switched on in Supabase
    socials: (CFG.social || ["google", "apple"]).filter((p) => NAMES[p]),
    providerName: (p) => NAMES[p] || "e-post",
    redirect: () => CFG.redirect || new URL("konto/", document.baseURI).href,
    ready: null,
    client: () => (A.mode === "supabase" ? sb : null),
    server: () => aiServer(),
    async token() { if (A.mode === "firebase" && fb && fb.au.currentUser) return fb.au.currentUser.getIdToken(); if (A.mode !== "supabase" || !sb) return null; const { data } = await sb.auth.getSession(); return (data.session && data.session.access_token) || null; },

    // anything that needs the real account state (AI pictures, checkout) calls start() and waits
    start() { return A._started || (A._started = A.init()); },
    // ask again after a failed start (the "Försök igen" button on the account page)
    retry() { A._started = null; A.blocked = false; A.mode = CONFIGURED ? "pending" : "demo"; return A.start(); },
    async init() {
      if (!A.configured) return;
      if (USE_FB) return A.initFirebase();
      const onAccount = () => typeof RQ.router === "function" && /^(konto|logga-in|skapa-konto|mitt-hem|onskelista|studio-stylist|svep-ihop$)/.test(RQ.currentRoute ? RQ.currentRoute() || "" : location.hash.slice(1));
      const fromRedirect = /[?&]code=|access_token=/.test(location.search + location.hash);
      try {
        /* The preview (claude.ai) blocks calls to other sites. Then we stay in demo mode. */
        const r = await withTimeout(fetch(CFG.supabaseUrl.replace(/\/$/, "") + "/auth/v1/settings", { headers: { apikey: CFG.supabaseAnonKey } }), 5000);
        if (!r.ok) throw new Error("auth " + r.status);
        const settings = await r.json();
        A.live = settings.external || {};
        const lib = await withTimeout(loadSupabase(), 8000);
        sb = lib.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true } });
        A.mode = "supabase";
        A.socials = A.socials.filter((p) => A.live[p]);
        const { data } = await sb.auth.getSession();
        const u = data.session && data.session.user;
        if (u) { const c = fromUser(u); S.signIn(c.email, c.name, c.provider); await pullProfile(u); if (fromRedirect && RQ.ss && RQ.ss.get("rumiq-after-login") && RQ.afterLogin) { setTimeout(() => RQ.afterLogin(), 0); return; } } /* back from Google: on to where you were */
        else if (S.customer() && S.customer().provider !== "demo-local") S.signOut();
        sb.auth.onAuthStateChange((ev, session) => {
          const su = session && session.user;
          if (su && (ev === "SIGNED_IN" || ev === "USER_UPDATED")) { const c = fromUser(su); S.signIn(c.email, c.name, c.provider); setTimeout(() => pullProfile(su), 0); }
          if (ev === "SIGNED_OUT") { userId = null; if (S.customer()) S.signOut(); }
        });
        S.onChange((what) => { if (["customer", "wish", "lists", "style", "articles", "looks", "orders"].includes(what) && S.customer() && !S.remote) pushProfile(); });
        if (onAccount()) RQ.router();
      } catch (e) {
        // A real shop never signs anyone in with a made-up account. Only a developer's own machine falls back to the demo.
        A.blocked = true; A.mode = LOCAL && !CFG.strict ? "demo" : "down";
        console.info("RumIQ: inloggningsservern svarar inte här.", e && e.message);
        if (onAccount()) RQ.router();
      }
    },
    async initFirebase() {
      const onAccount = () => typeof RQ.router === "function" && /^(konto|logga-in|skapa-konto|mitt-hem|onskelista|studio-stylist|svep-ihop$)/.test(RQ.currentRoute ? RQ.currentRoute() || "" : location.hash.slice(1));
      try {
        const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
        const [app, auth, dbm] = await withTimeout(Promise.all([import(base + "firebase-app.js"), import(base + "firebase-auth.js"), import(base + "firebase-database.js")]), 9000);
        const a = app.initializeApp({ apiKey: FB.apiKey, authDomain: FB.authDomain, projectId: FB.projectId, appId: FB.appId, databaseURL: FB.databaseURL });
        const au = auth.getAuth(a); au.languageCode = (readLocal("rumiq-lang") || "sv");
        fb = { auth, au, dbm, db: FB.databaseURL ? dbm.getDatabase(a) : null };
        A.mode = "firebase"; A.live = { google: true, apple: !!FB.apple };
        A.socials = A.socials.filter((p) => A.live[p]);
        let back = false; try { back = !!(await auth.getRedirectResult(au)); } catch (e) {}
        await new Promise((ok) => { let first = true; auth.onAuthStateChanged(au, async (u) => { await fbUser(u); if (first) { first = false; ok(); } }); });
        S.onChange((what) => { if (["customer", "wish", "lists", "style", "articles", "looks", "orders"].includes(what) && S.customer() && !S.remote) pushProfile(); });
        if (back && S.customer() && RQ.ss && RQ.ss.get("rumiq-after-login") && RQ.afterLogin) { setTimeout(() => RQ.afterLogin(), 0); return; } /* back from Google's page: on to where you were */
        if (onAccount()) RQ.router();
      } catch (e) {
        A.blocked = true; A.mode = LOCAL && !CFG.strict ? "demo" : "down";
        console.info("RumIQ: inloggningen kunde inte laddas här.", e && e.message);
        if (onAccount()) RQ.router();
      }
    },
    /* Firebase: e-mail and password (create, sign in) and a link to choose a new password */
    async password(mode, email, pass, name) {
      await need(); if (A.mode !== "firebase") throw new Error("E-post med lösenord är inte påslaget här.");
      const { auth, au } = fb;
      try {
        if (mode === "up") { const c = await auth.createUserWithEmailAndPassword(au, email, pass); if (name) { await auth.updateProfile(c.user, { displayName: name.slice(0, 40) }); } try { await auth.sendEmailVerification(c.user); } catch (x) {} userId = null; await fbUser(c.user); }
        else { const c = await auth.signInWithEmailAndPassword(au, email, pass); await fbUser(c.user); }
        return { ok: true };
      } catch (e) { throw fbErr(e); }
    },
    async resetPassword(email) { await need(); if (A.mode !== "firebase") return; try { await fb.auth.sendPasswordResetEmail(fb.au, email); } catch (e) { throw fbErr(e); } },
    async deleteAccount() {
      if (A.mode === "supabase" && sb) { const { error } = await sb.rpc("delete_my_account"); if (error) throw error; await sb.auth.signOut(); }
      if (A.mode === "firebase" && fb && fb.au.currentUser && ((window.RQ_CONFIG || {}).studio || {}).aiLive) { const c = await aiServer(); if (c) { const { error } = await c.rpc("delete_my_account"); if (error) throw error; aiOut(); } } /* the AI pictures and credits on the AI server go first, as with a Supabase account */
      const gone = userId, m0 = asides(); if (gone && m0[gone]) { delete m0[gone]; writeLocal(ASIDE, m0); }
      if (A.mode === "firebase" && fb && fb.au.currentUser) { try { const r = fbRef(fb.au.currentUser.uid); clearTimeout(pushTimer); if (r) await fb.dbm.remove(r); await fb.auth.deleteUser(fb.au.currentUser); } catch (e) { throw fbErr(e); } userId = null; }
    },

    /* Social sign-in. Supabase opens the provider's own sign-in page and returns here. */
    async social(provider, demoEmail) {
      if ((await need()) === "firebase") {
        const { auth, au } = fb, p = provider === "apple" ? new auth.OAuthProvider("apple.com") : new auth.GoogleAuthProvider();
        if (provider === "apple") { p.addScope("email"); p.addScope("name"); }
        try { const c = await auth.signInWithPopup(au, p); await fbUser(c.user); return { ok: true }; }
        catch (e) { if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) { await auth.signInWithRedirect(au, p); return { redirected: true }; } throw fbErr(e); }
      }
      if (A.mode === "supabase") {
        if (!A.live[provider]) throw new Error(`Inloggning med ${NAMES[provider]} är inte påslagen än. Använd e-post så länge.`);
        const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: A.redirect() } });
        if (error) throw error; return { redirected: true };
      }
      S.signIn(demoEmail, "", provider); return { ok: true };
    },

    /* Passwordless: a six-digit code by email. */
    async sendCode(email, name, marketing) {
      if ((await need()) === "supabase") {
        const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, data: { ...(name ? { full_name: name } : {}), marketing: !!marketing, locale: (readLocal("rumiq-lang") || "sv") }, emailRedirectTo: A.redirect() } });
        if (error) throw new Error(/rate|seconds/i.test(error.message) ? "Vänta en liten stund innan du ber om en ny kod." : "Vi kunde inte skicka mejlet just nu. Försök igen om en stund.");
        return { sent: true };
      }
      pendingCode = { email, name, marketing, code: String(Math.floor(100000 + Math.random() * 900000)) };
      return { sent: true, demoCode: pendingCode.code };
    },
    async verifyCode(email, code) {
      if ((await need()) === "supabase") {
        const { error } = await sb.auth.verifyOtp({ email, token: code, type: "email" });
        if (error) throw new Error("Koden stämmer inte eller har gått ut. Be om en ny kod.");
        return { ok: true };
      }
      if (!pendingCode || pendingCode.email !== email || pendingCode.code !== code) throw new Error("Koden stämmer inte. Kontrollera siffrorna eller be om en ny kod.");
      S.signIn(email, pendingCode.name, "email"); if (pendingCode.marketing) S.setProfile({ marketing: true }); pendingCode = null; return { ok: true };
    },

    async signOut(o) { try { await withTimeout(pushProfile(true), 3000); } catch (e) { /* no answer: what is new lies aside here and goes up at the next sign-in */ } if (A.mode === "supabase" && sb) await sb.auth.signOut(); if (A.mode === "firebase" && fb) aiOut();
      const uid = userId, real = !!uid && (A.mode === "firebase" || A.mode === "supabase"); userId = null; S.signOut(); if (real) putAside(uid, !!(o && o.forget));
      if (A.mode === "firebase" && fb) await fb.auth.signOut(fb.au); },
  });

  /* Official-style sign-in buttons (brand marks per each provider's button guidelines). */
  const LOGO = {
    google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.5 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.2C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.2 5.6c4.2-3.9 7.1-9.6 7.1-17z"/><path fill="#FBBC05" d="M10.6 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.9-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.2-5.6c-2.2 1.5-5 2.4-8.7 2.4-6.2 0-11.5-4.2-13.4-9.9l-8 6.2C6.6 42.6 14.6 48 24 48z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.7-1-2.7-4.1zM13.9 5c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z"/></svg>',
    azure: '<svg viewBox="0 0 23 23" aria-hidden="true"><path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M12 1h10v10H12z"/><path fill="#00A4EF" d="M1 12h10v10H1z"/><path fill="#FFB900" d="M12 12h10v10H12z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4h-3V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/></svg>',
  };
  RQ.socialButtons = (verb = "Fortsätt") => A.socials.map((p) => `<button type="button" class="sso sso-${p}" data-sso="${p}">${LOGO[p]}<span>${verb} med ${NAMES[p]}</span></button>`).join("");
  RQ.providerLogo = (p) => LOGO[p] || "";

  /* Sign-in starts after the page has loaded, so the 220 kB auth library never competes with the first
     picture. It starts at once when someone is coming back from a sign-in or opens a page that needs it. */
  document.addEventListener("DOMContentLoaded", () => {
    const route = (RQ.currentRoute && RQ.currentRoute()) || location.hash.slice(1);
    const now = /[?&](code|error)=|access_token=/.test(location.search + location.hash) || /^(konto|skapa-konto|logga-in|studio-plus|mitt-hem)/.test(route || "");
    let known = !!S.customer();
    try { known = known || Object.keys(localStorage).some((k) => /^sb-.*-auth-token/.test(k)); } catch (e) {}
    // Someone who has never signed in costs no call to the auth server and no 220 kB library:
    // the account pages, Studio Plus and the AI pictures call RQ.auth.start() themselves when they open.
    A.ready = now ? A.start() : !known ? Promise.resolve() : new Promise((ok) => {
      const go = () => A.start().then(ok, ok);
      const idle = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 300));
      if (document.readyState === "complete") idle(); else addEventListener("load", idle, { once: true });
    });
  });
})();
