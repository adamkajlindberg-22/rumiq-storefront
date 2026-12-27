/* Account, checkout (test mode), order tracking and withdrawal.
   Demo layer: sign-in, orders and withdrawals are kept in this browser only.
   In production, checkout opens Shopify's hosted checkout and accounts are Shopify customer accounts. */
(function () {
  const RQ = window.RQ, S = RQ.shop, V = RQ.views, $ = RQ.$, $$ = RQ.$$, esc = RQ.esc, kr = S.kr;
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
  const date = (iso) => new Date(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });

  /* what is left of the order after a withdrawal decides its state: all of it, a part of it or nothing */
  const left = (o) => S.orderLeft(o), allGone = (o) => !left(o).length, stateOf = (o) => (allGone(o) ? "ÅNGRAD" : o.withdrawnAt ? "DELVIS ÅNGRAD" : "TESTORDER");
  const lineRows = (o) => { const l0 = left(o); return `<ul class="rc-lines">${o.lines.map((l) => { const p = RQ.byHandle(l.handle), gone = !l0.includes(l); return `<li${gone ? ' class="gone"' : ""}>${p ? `<img src="${RQ.img(p, 600)}" alt="" width="48" height="60" loading="lazy" decoding="async">` : "<span></span>"}<span><b>${p ? `<a href="#produkt-${p.handle}">${esc(l.title)}</a>` : esc(l.title)}</b><small><span>${l.quantity} st</span>${l.variant !== "Standard" ? ` · <span>${esc(l.variant)}</span>` : ""}${gone ? " · <span>Ångrad</span>" : ""}</small></span><span class="lp">${kr(l.price * l.quantity)}</span></li>`; }).join("")}</ul>`; };
  /* founder 26 dec: the order is shown with its things in pictures, and from it you see them in your room or buy them again */
  const orderCard = (o, here) => { const live = o.lines.some((l) => RQ.byHandle(l.handle));
    return `<div class="order"><header><div><b>${esc(o.number)}</b><div class="small">${date(o.createdAt)}</div></div><span class="st">${stateOf(o)}</span></header>
    ${lineRows(o)}
    <div class="order-sum"><span>Totalt</span><b>${kr(o.total)}</b></div>${o.gift ? `<p class="small gift-line">${o.gift.note ? `<span>Present.</span> <span>Hälsning:</span> ”${esc(o.gift.note)}”` : "Present, utan priser på följesedeln"}</p>` : ""}
    <div class="ctrl-row">${here === true ? "" : `<a class="btn sm" href="#spara-order" data-track="${o.number}">Spåra min beställning</a>`}${live ? `<button class="btn ghost sm" type="button" data-order-room="${esc(o.number)}">${o.lines.length === 1 ? "Se den i ditt rum" : "Se dem i ditt rum"}</button><button class="btn ghost sm" type="button" data-order-again="${esc(o.number)}">Köp igen</button>` : ""}${allGone(o) ? "" : `<a class="btn ghost sm" href="#angra" data-wd="${o.number}">Ångra köp</a>`}</div></div>`; };
  /* the colour that was bought: "handle::i"; one that is gone or sold out is left out */
  const againIds = (o) => o.lines.map((l) => { const p = RQ.byHandle(l.handle); if (!p) return null; const vs = S.variantsOf(p), i = Math.max(0, vs.findIndex((v) => v.title === l.variant)); return vs[i] && !vs[i].soldOut ? { id: `${l.handle}::${i}`, q: l.quantity } : null; }).filter(Boolean);
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-order-again],[data-order-room]"); if (!b || b.classList.contains("done")) return;
    const o = S.findOrder(b.dataset.orderAgain || b.dataset.orderRoom); if (!o) return;
    if (b.dataset.orderRoom) { const its = o.lines.map((l) => { const p = RQ.byHandle(l.handle); return p ? { h: l.handle, v: Math.max(0, (p.variants || []).findIndex((v) => (v.name || v.title || v) === l.variant)) } : null; }).filter(Boolean); /* the room most of them belong in */ const n = {}; its.forEach((it) => (RQ.byHandle(it.h).rooms || []).forEach((r) => { n[r] = (n[r] || 0) + 1; })); const room = Object.keys(n).sort((x, y) => n[y] - n[x])[0] || "vardagsrum";
      if (its.length) RQ.hem.openInRoom({ room, items: its, title: "Från din beställning" }); return; }
    const ids = againIds(o); if (!ids.length) { RQ.toast("De här sakerna finns inte just nu."); return; }
    ids.forEach((x) => S.addToCart(x.id, x.q)); b.classList.add("done"); setTimeout(() => b.classList.remove("done"), 1600);
    RQ.toast(`<span>${ids.length === 1 ? "Den" : ids.length === o.lines.length ? "Allt" : "Det som finns"} ligger i varukorgen igen.</span> <a href="#" data-open-cart>Visa</a>`); });

  /* ---------------- Konto: sign in, create account, account pages */
  const BENEFITS = `<div class="auth-aside"><span class="eyebrow">Med ett gratis konto kan du</span>
    <ul class="rules" style="margin-top:1.2rem"><li>Skapa AI-bilder av ditt eget rum och spara dem</li><li>Ha det du sparat med dig på mobilen och datorn</li><li>Spara dina looks, din stil och dina samtal med stylisten</li><li>Följa och ångra beställningar med ett klick</li><li>Gå snabbare genom kassan nästa gång</li></ul>
    <p class="small" style="margin-top:1.6rem">Du kan alltid handla som gäst. Kassan kräver inget konto.</p></div>`;
  const demoNote = () => (RQ.auth.mode === "demo" ? `<p class="note" style="margin:0 0 1.2rem">Förhandsversion: inloggningen är inte kopplad än. Knapparna skapar ett testkonto som bara finns i den här webbläsaren. Inga uppgifter skickas till Google eller oss.</p>` : "");

  /* The login page (founder 28 nov, after Skål & Co's "Mitt glasskåp"): one place for Mitt rum, signing in with Google first.
     tab: "in" (logga-in, or a page that needs an account), "logga" (konto), "skapa" (skapa-konto opens the e-mail form).
     why: what sent you here (mitt-hem, room, group, stylist, look), said in one line; afterwards you are back where you were. */
  const WHY = {
    "mitt-hem": "Din profil finns när du är inloggad. Det tar några sekunder.",
    room: "Logga in för att spara rummet. Sedan är du tillbaka här.",
    group: "Logga in för att skicka korten till dem du bor med. Sedan är du tillbaka här.",
    stylist: "Logga in för att fråga stylisten. Samtalet sparas i din profil.",
    look: "Logga in för att spara looken. Sedan är du tillbaka här.",
    style: "Logga in för att spara din stil och det du gillade.",
  };
  const PERKS = [
    ["Dina rum", "Varje rum som ett eget projekt, med budget, det som saknas och en bock när det är klart."],
    ["Bilderna", "Alla bilder från Mitt rum, före och efter, och de du har delat."],
    ["Det du gillar", "Allt du sparat, från Svep och med hjärtat. Det du älskar ligger överst."],
    ["Din stil", "Svep lär sig vad du gillar, och butiken sorteras efter dig."],
    ["Tillsammans", "Skicka korten till dem du bor med och se vad ni gillar tillsammans."],
    ["Dina köp", "Beställningar, leveranser och ångerrätt på ett ställe."],
  ];
  const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
  function authView(tab, why) {
    const signup = tab === "skapa";
    why = why || RQ.ss.get("rumiq-login-why") || "";
    // the auth server did not answer: say so, and do not offer a form that cannot work
    const down = RQ.auth.mode === "down";
    const whyText = WHY[why] || "";
    const ask = why === "stylist" ? `<p class="lg-ask">Vill du bara ställa en fråga? <button class="tlink" type="button" data-ask-open>Fråga utan konto</button></p>` : "";
    const arch = (id, alt) => `<span class="lg-arch"><img src="assets/img/rum/${id}-600.webp" srcset="assets/img/rum/${id}-600.webp 600w, assets/img/rum/${id}-900.webp 900w" sizes="(max-width: 900px) 30vw, 14rem" alt="${alt}" loading="lazy" decoding="async"></span>`;
    return {
      title: (signup ? "Skapa konto" : "Logga in") + " · RumIQ",
      html: `<section class="wrap lg" aria-labelledby="lgH">
          <div class="lg-hero">
            <div class="lg-tx">
              ${why === "stylist" ? `<span class="eyebrow">Studio</span>
              <h1 class="lg-h" id="lgH">Fråga stylisten. <em>Få förslag för ditt hem.</em></h1>
              <p class="lead">Beskriv rummet eller det du letar efter, så föreslår stylisten saker som passar. Logga in först, så sparas samtalet i din profil och du kan fortsätta där du slutade.</p>` : `<span class="eyebrow">Mitt rum</span>
              <h1 class="lg-h" id="lgH">Ditt hem, sparat. <em>Alltid med dig.</em></h1>
              <p class="lead">Logga in så får du din egen sida med dina rum, bilder och favoriter, och en butik som lär sig din stil. Allt följer med mellan mobilen och datorn.</p>`}
              ${whyText && why !== "stylist" ? `<p class="lg-why" role="status">${whyText}</p>` : ""}
              ${down ? `<div class="auth-down" role="status"><h2 class="h3">Inloggningen går inte att nå just nu</h2><p>Det beror inte på dig. Försök igen om en stund. Du kan handla som gäst under tiden, och det du har sparat i den här webbläsaren ligger kvar.</p><div class="ctrl-row"><button class="btn" type="button" id="authRetry">Försök igen</button><a class="btn ghost" href="#butik">Till butiken</a></div></div>` : ""}
              ${down ? ask : "" /* the chat works even when the sign-in does not answer */}
              <div id="authMain"${down ? " hidden" : ""}>
                ${demoNote()}
                <div class="lg-sso">${RQ.socialButtons(signup ? "Skapa konto" : "Fortsätt")}<button class="btn ghost lg-mail" type="button" data-auth-email aria-expanded="${signup}" aria-controls="authEmail">${signup ? "Skapa konto med e-post" : "Logga in med e-post"}</button></div>
                ${down ? "" : ask}
                <p class="small lg-new">Ny här? Kontot skapas när du fortsätter. Gratis, och bara du ser det du sparar. Genom att fortsätta godkänner du <a href="#juridik-villkor">villkoren</a> och har läst <a href="#juridik-integritet">integritetspolicyn</a>.</p>
                <div class="lg-mailbox" id="authEmail"${signup ? "" : " hidden"}>
                  <div class="seg" role="tablist"><a role="tab" href="#logga-in" aria-selected="${!signup}">Logga in</a><a role="tab" href="#skapa-konto" aria-selected="${signup}">Skapa konto</a></div>
                  ${RQ.auth.usesPassword() ? `<form id="pwForm" novalidate>
                    ${signup ? `<label>Förnamn<input name="name" autocomplete="given-name"></label>` : ""}
                    <label>E-post<input type="email" name="email" autocomplete="email" required></label>
                    <label>Lösenord${signup ? ", minst 6 tecken" : ""}<input type="password" name="pass" autocomplete="${signup ? "new-password" : "current-password"}" minlength="6" required></label>
                    ${signup ? `<label class="check"><input type="checkbox" name="terms"> <span>Jag har läst <a href="#juridik-integritet">integritetspolicyn</a> och godkänner <a href="#juridik-villkor">villkoren</a>.</span></label><label class="check"><input type="checkbox" name="news"> <span>Ja tack, skicka nyheter och inspiration ibland. Du kan avregistrera dig när du vill.</span></label>` : ""}
                    <button class="btn block" type="submit">${signup ? "Skapa konto" : "Logga in"}</button>
                    ${signup ? "" : `<button class="link" type="button" id="pwReset" style="border:0;background:none;justify-self:start">Glömt lösenordet?</button>`}
                    <p class="status" id="pwStatus" role="alert"></p>
                  </form>` : `<form id="codeForm" novalidate>
                    ${signup ? `<label>Förnamn<input name="name" autocomplete="given-name"></label>` : ""}
                    <label>E-post<input type="email" name="email" autocomplete="email" required></label>
                    ${signup ? `<label class="check"><input type="checkbox" name="terms"> <span>Jag har läst <a href="#juridik-integritet">integritetspolicyn</a> och godkänner <a href="#juridik-villkor">villkoren</a>.</span></label><label class="check"><input type="checkbox" name="news"> Ja tack, skicka nyheter och inspiration ibland. Du kan avregistrera dig när du vill.</label>` : ""}
                    <button class="btn block" type="submit">${signup ? "Skapa konto med e-post" : "Skicka en inloggningskod"}</button>
                    <p class="small" style="text-align:center">Vi skickar en kod på sex siffror. Inget lösenord behövs.</p>
                    <p class="status" id="codeStatus" role="alert"></p>
                  </form>`}
                </div>
              </div>
              <div id="authStep" hidden></div>
            </div>
            <div class="lg-arches" aria-hidden="true">${arch("vardagsrum", "")}${arch("sovrum", "")}${arch("kok", "")}</div>
          </div>
          <div class="lg-list"><span class="eyebrow">Det här finns i din profil</span><h2 class="h2">Allt som gör hemmet till ditt.</h2>
            <ol>${PERKS.map(([t, d], k) => `<li><span class="lg-n" aria-hidden="true">${ROMAN[k]}</span><h3 class="h3">${t}</h3><p>${d}</p></li>`).join("")}</ol>
            <p class="small lg-guest">Du kan alltid handla som gäst. Kassan kräver inget konto.</p></div>
        </section>`,
      mount(root) {
        const step = $("#authStep", root), main = $("#authMain", root);
        const done = (msg) => { RQ.toast(msg || "Välkommen! Du är inloggad."); RQ.afterLogin(); };
        const em = $("[data-auth-email]", root), panel = $("#authEmail", root);
        if (em) em.addEventListener("click", () => { const open = panel.hidden; panel.hidden = !open; em.setAttribute("aria-expanded", String(open)); if (open) { const f = panel.querySelector("input"); if (f) f.focus(); } });
        const fail = (el, e) => { el.textContent = (e && e.message) || "Något gick fel. Försök igen."; el.classList.add("err"); };
        RQ.auth.start(); // the auth server is asked now, not on every page of the shop; the page redraws itself when it has answered
        const rt = $("#authRetry", root); if (rt) rt.addEventListener("click", async () => { rt.disabled = true; rt.textContent = "Försöker…"; await RQ.auth.retry(); if (document.contains(rt)) RQ.router(); });
        const busy = (f, on) => { const b = f.querySelector("button[type=submit]"); if (b) b.disabled = on; };
        // Social
        $$("[data-sso]", root).forEach((b) => b.addEventListener("click", async () => {
          const p = b.dataset.sso, name = RQ.auth.providerName(p);
          b.disabled = true; try { await RQ.auth.start(); } catch (e) {} b.disabled = false;
          if (RQ.auth.mode === "down") { RQ.router(); return; }
          if (RQ.auth.mode === "demo") {
            main.hidden = true; step.hidden = false;
            step.innerHTML = `<div class="sso-demo">${RQ.providerLogo(p)}<h2 class="h3">Fortsätt med ${name}</h2><p>När inloggningen är kopplad öppnas ${name}s egen inloggning, och du kommer tillbaka hit inloggad. I förhandsversionen skapar vi ett testkonto i stället.</p>
              <form id="ssoDemo" novalidate style="display:grid;gap:1rem;margin-top:1.2rem"><label>E-post för testkontot<input type="email" name="email" autocomplete="email" required></label><button class="btn block" type="submit">Skapa testkonto</button><button class="link" type="button" id="back" style="border:0;background:none;justify-self:start;min-height:2.75rem">Tillbaka</button><p class="status" id="ssoStatus" role="alert"></p></form></div>`;
            $("#back", step).addEventListener("click", () => { step.hidden = true; main.hidden = false; });
            $("#ssoDemo", step).addEventListener("submit", async (e) => { e.preventDefault(); const em = e.currentTarget.email.value.trim(); if (!emailOk(em)) return fail($("#ssoStatus", step), { message: "Skriv en giltig e-postadress." }); await RQ.auth.social(p, em); done(`Inloggad med ${name} (testkonto).`); });
            setTimeout(() => step.querySelector("input").focus(), 50);
            return;
          }
          try { b.disabled = true; const r = await RQ.auth.social(p); if (r && r.ok) return done(`Välkommen! Du är inloggad med ${name}.`); } catch (e) { b.disabled = false; fail($("#codeStatus", root) || $("#pwStatus", root) || $(".lg-new", root), e); }
        }));
        // Firebase: e-mail and password
        const pw = $("#pwForm", root);
        if (pw) {
          pw.addEventListener("submit", async (e) => { e.preventDefault(); const st = $("#pwStatus", root); st.classList.remove("err"); st.textContent = "";
            const email = pw.email.value.trim(), pass = pw.pass.value;
            if (!emailOk(email)) { RQ.badField(pw.email, st, ""); return fail(st, { message: "Skriv en giltig e-postadress." }); }
            if (pass.length < 6) { RQ.badField(pw.pass, st, ""); return fail(st, { message: "Lösenordet behöver minst 6 tecken." }); }
            if (signup && !pw.terms.checked) { RQ.badField(pw.terms, st, ""); return fail(st, { message: "Bekräfta integritetspolicyn och villkoren först." }); }
            busy(pw, true);
            try { await RQ.auth.password(signup ? "up" : "in", email, pass, signup ? pw.name.value.trim() : "");
              if (signup && pw.news && pw.news.checked) { S.setProfile({ marketing: true }); if (RQ.newsConsent) RQ.newsConsent(true, email); }
              done(signup ? "Ditt konto är skapat. Vi har skickat en länk för att bekräfta e-posten." : "Välkommen tillbaka!"); }
            catch (er) { busy(pw, false); fail(st, er); } });
          const rs = $("#pwReset", root); if (rs) rs.addEventListener("click", async () => { const st = $("#pwStatus", root), email = pw.email.value.trim(); if (!emailOk(email)) { st.textContent = "Skriv din e-post först, så skickar vi en länk."; st.classList.add("err"); pw.email.focus(); return; }
            try { await RQ.auth.resetPassword(email); st.classList.remove("err"); st.textContent = "Vi har skickat en länk för att välja ett nytt lösenord."; } catch (er) { fail(st, er); } });
        }
        // Email code
        if ($("#codeForm", root)) $("#codeForm", root).addEventListener("submit", async (e) => {
          e.preventDefault(); const f = e.currentTarget, st = $("#codeStatus", root); st.classList.remove("err");
          const email = f.email.value.trim();
          if (!emailOk(email)) { RQ.badField(f.email, st, ""); return fail(st, { message: "Skriv en giltig e-postadress." }); }
          if (signup && !f.terms.checked) { RQ.badField(f.terms, st, ""); return fail(st, { message: "Bekräfta integritetspolicyn och villkoren först." }); }
          if (f.querySelector("button[type=submit]").disabled) return; // one code per press
          busy(f, true); st.textContent = "";
          try {
            const r = await RQ.auth.sendCode(email, signup ? f.name.value.trim() : "", signup && f.news.checked);
            busy(f, false);
            main.hidden = true; step.hidden = false;
            step.innerHTML = `<h2 class="h3">Skriv in koden</h2><p style="margin:.5rem 0 1.2rem;color:var(--ink2)">Vi har skickat en kod på sex siffror till <b>${esc(email)}</b>.</p>
              ${r.demoCode ? `<p class="example-note"><span>●</span><span><b>Förhandsversion.</b> Inget mejl skickas. Din testkod är <b style="font-family:var(--mono);letter-spacing:.1em">${r.demoCode}</b>.</span></p>` : ""}
              <form id="verify" novalidate style="margin-top:1.2rem"><div class="otp">${[0, 1, 2, 3, 4, 5].map((i) => `<input inputmode="numeric" maxlength="1" aria-label="Siffra ${i + 1}" ${i === 0 ? 'autocomplete="one-time-code"' : ""}>`).join("")}</div>
              <button class="btn block" type="submit">Logga in</button><div class="ctrl-row" style="justify-content:space-between"><button class="link" type="button" id="resend" style="border:0;background:none">Skicka en ny kod</button><button class="link" type="button" id="back" style="border:0;background:none">Byt e-post</button></div><p class="status" id="vStatus" role="alert"></p></form>`;
            const boxes = $$(".otp input", step);
            boxes.forEach((bx, i) => {
              bx.addEventListener("input", () => { bx.value = bx.value.replace(/\D/g, "").slice(-1); if (bx.value && boxes[i + 1]) boxes[i + 1].focus(); if (boxes.every((x) => x.value)) $("#verify", step).requestSubmit(); });
              bx.addEventListener("keydown", (ev) => { if (ev.key === "Backspace" && !bx.value && boxes[i - 1]) boxes[i - 1].focus(); });
              bx.addEventListener("paste", (ev) => { const d = (ev.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6); if (d.length) { ev.preventDefault(); d.split("").forEach((c, j) => boxes[j] && (boxes[j].value = c)); (boxes[d.length] || boxes[5]).focus(); if (d.length === 6) $("#verify", step).requestSubmit(); } });
            });
            boxes[0].focus();
            $("#verify", step).addEventListener("submit", async (ev) => { ev.preventDefault(); const code = boxes.map((x) => x.value).join(""); if (code.length < 6) return fail($("#vStatus", step), { message: "Skriv alla sex siffror." }); try { await RQ.auth.verifyCode(email, code); done(signup ? "Ditt konto är skapat. Välkommen!" : null); } catch (er) { fail($("#vStatus", step), er); boxes.forEach((x) => (x.value = "")); boxes[0].focus(); } });
            $("#resend", step).addEventListener("click", () => { f.requestSubmit(); });
            $("#back", step).addEventListener("click", () => { step.hidden = true; main.hidden = false; });
          } catch (er) { busy(f, false); fail(st, er); }
        });
      },
    };
  }
  V.signup = () => (S.customer() ? V.account() : authView("skapa"));
  /* the phone menu follows the sign-in (review 3 dec): signed in it says Min profil and Logga ut, not Logga in and Skapa konto */
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".seg[role=\"tablist\"] a[role=\"tab\"]")) RQ.stayPut = true; }, true);
  const acctLinks = () => { const a = document.querySelector('#mnav [data-acct="in"]'), b = document.querySelector('#mnav [data-acct="up"]'), inn = !!S.customer(); if (!a || !b) return;
    a.textContent = inn ? "Min profil" : "Logga in"; a.setAttribute("href", inn ? "mitt-hem/" : "konto/"); b.textContent = inn ? "Logga ut" : "Skapa konto"; b.setAttribute("href", inn ? "konto/" : "skapa-konto/"); if (inn) b.setAttribute("data-acct-out", ""); else b.removeAttribute("data-acct-out"); };
  document.addEventListener("click", (e) => {
    if (e.target.closest("#burger")) { acctLinks(); return; }
    const out = e.target.closest("[data-acct-out]"); if (!out) return;
    e.preventDefault(); e.stopPropagation(); Promise.resolve(RQ.auth.signOut()).then(() => { acctLinks(); if (RQ.closeAll) RQ.closeAll(); RQ.toast("Du är utloggad."); RQ.router(); });
  }, true);
  /* logga-in: the page itself; signed in already, it goes on to where you were going (or Mitt rum) */
  V.login = (why) => { if (S.customer()) { setTimeout(() => RQ.afterLogin(), 0); return { title: "Min profil · RumIQ", html: '<section class="wrap" style="min-height:40vh"></section>' }; } return authView("in", why); };
  /* after signing in you are back where you were */
  RQ.afterLogin = () => {
    const back = RQ.ss.get("rumiq-after-login") || "#mitt-hem";
    RQ.ss.set("rumiq-after-login", ""); RQ.ss.set("rumiq-login-why", "");
    const target = back.replace(/^#/, "");
    if (RQ.currentRoute && RQ.currentRoute() === target) RQ.router(); else RQ.go(target || "mitt-hem", true); /* the sign-in page leaves the history: Back goes to where you were before it */
  };

  /* a jump menu that follows the page: the part you are reading is marked (class on, aria-current), on phones it is
     scrolled into view sideways. Used by Mitt konto and Sparat. Returns a clean-up function. */
  RQ.jumpSpy = (nav, root) => {
    if (!nav) return () => {};
    const links = $$("a[href^='#']", nav).map((a) => [a, document.getElementById(a.getAttribute("href").slice(1))]).filter((x) => x[1]);
    let raf = 0, cur = null, lock = 0;
    const mark = (a) => {
      if (a === cur) return; cur = a;
      links.forEach(([x]) => { x.classList.toggle("on", x === a); if (x === a) x.setAttribute("aria-current", "true"); else x.removeAttribute("aria-current"); });
      if (a && nav.scrollWidth > nav.clientWidth + 2) { const l = a.offsetLeft - nav.offsetLeft, r = l + a.offsetWidth; if (l < nav.scrollLeft || r > nav.scrollLeft + nav.clientWidth) nav.scrollTo({ left: Math.max(0, l - 24), behavior: "smooth" }); }
    };
    const check = () => { raf = 0; if (Date.now() < lock) return; const line = innerHeight * 0.3; let on = links[0];
      links.forEach((x) => { if (x[1].getBoundingClientRect().top <= line) on = x; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) on = links[links.length - 1]; // the last part can never reach the line
      mark(on && on[0]); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
    nav.addEventListener("click", (e) => { const a = e.target.closest("a[href^='#']"); if (!a) return; const t = document.getElementById(a.getAttribute("href").slice(1)); if (!t) return;
      e.preventDefault(); lock = Date.now() + 900; mark(a); t.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); });
    addEventListener("scroll", onScroll, { passive: true }); check();
    return () => removeEventListener("scroll", onScroll);
  };

  /* founder 17 dec: one page for the customer. Mitt konto lives inside Min profil (address mitt-hem): after the rooms and
     what you saved come your subscription, orders, details and settings. #konto signed in leads there; signed out it is
     the sign-in page, as before (links with data-after still bring you back to where you were). */
  RQ.accountParts = () => {
    const c = S.customer(); if (!c) return [];
    const orders = S.orders();
    const prov = c.provider && c.provider !== "email" && c.provider !== "password" ? RQ.auth.providerName(c.provider) : null;
    const addr = c.address || {};
    return [
      ["abo", true, `<a href="#mh-abo">Abonnemang</a>`, `<section id="mh-abo" class="mh-acc-part"><div class="sec-row"><div class="sec-head"><h2 class="h3">Ditt abonnemang</h2></div><a class="link arrow" href="#studio-plus">Jämför abonnemangen</a></div><div data-ai-account><p class="small">Laddar…</p></div></section>`],
      ["order", true, `<a href="#mh-order">Beställningar (${orders.length})</a>`, `<section id="mh-order" class="mh-acc-part"><div class="sec-head"><h2 class="h3">Beställningar</h2></div>${orders.length ? orders.map(orderCard).join("") : `<div class="mh-next"><span class="mh-next-im"><img src="assets/img/look/lugn-hall-900.webp" alt="" decoding="async"></span><div class="mh-next-tx"><h3 class="h2">Inga beställningar än</h3><p>När du beställer hamnar ordern här, med leverans och ångerrätt.</p><div class="ctrl-row"><a class="btn" href="#butik">Till butiken</a><a class="btn ghost" href="#looks">Se alla looks</a></div></div></div>`}</section>`],
      ["uppg", true, `<a href="#mh-uppg">Uppgifter och adress</a>`, `<section id="mh-uppg" class="mh-acc-part"><div class="sec-head"><h2 class="h3">Uppgifter och adress</h2></div><p class="small mh-acc-why">${prov ? `<span class="provider">${RQ.providerLogo(c.provider)} Inloggad med ${prov}</span> · ` : ""}${esc(c.email)}</p>
              <form id="profForm" class="form-grid panel" novalidate><label>Förnamn<input name="first" value="${esc(String(c.name || "").trim().split(/\s+/)[0] || "")}" autocomplete="given-name"></label><label>Efternamn<input name="last" value="${esc(String(c.name || "").trim().split(/\s+/).slice(1).join(" "))}" autocomplete="family-name"></label><label class="full">E-post<input value="${esc(c.email)}" disabled></label>
                <label class="full">Gatuadress<input name="street" value="${esc(addr.street || "")}" autocomplete="street-address"></label><label>Postnummer<input name="zip" value="${esc(addr.zip || "")}" inputmode="numeric" autocomplete="postal-code"></label><label>Ort<input name="city" value="${esc(addr.city || "")}" autocomplete="address-level2"></label>
                <label class="full">Telefon (valfritt)<input name="phone" type="tel" value="${esc(c.phone || "")}" autocomplete="tel"></label>
                <button class="btn" type="submit">Spara</button><p class="status full" id="profStatus"></p></form></section>`],
      ["inst", true, `<a href="#mh-inst">Inställningar</a>`, `<section id="mh-inst" class="mh-acc-part"><div class="sec-head"><h2 class="h3">Inställningar</h2></div><div class="panel" style="display:grid;gap:1rem">
              <label class="switch"><input type="checkbox" id="mkt" ${c.marketing ? "checked" : ""}><span></span>Nyheter och inspiration via e-post</label>
              <p class="small">Inloggning: ${prov ? `${prov}` : RQ.auth.usesPassword() ? "e-post med lösenord" : "e-post med kod"}. ${RQ.auth.mode === "demo" ? "Kontot finns bara i den här webbläsaren i förhandsversionen." : ""}</p>
              <div class="ctrl-row"><button class="btn ghost sm" type="button" id="out">Logga ut</button><button class="btn ghost sm" type="button" id="wipe">Ta bort konto och sparad data</button></div><p class="status" id="wipeStatus"></p></div></section>`],
    ];
  };
  RQ.accountMount = (root) => {
    if (!$("#out", root)) return;
    $("#out", root).addEventListener("click", async (e) => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; b.textContent = "Loggar ut…"; await RQ.auth.signOut(); RQ.toast("Du är utloggad."); RQ.go("hem"); });
    let armed = false;
    $("#wipe", root).addEventListener("click", async (e) => {
      if (!armed) { armed = true; e.currentTarget.textContent = "Tryck igen för att ta bort allt"; $("#wipeStatus", root).textContent = "Det går inte att ångra."; return; }
      const who = (S.customer() || {}).email || null; try { await RQ.auth.deleteAccount(); } catch (er) { $("#wipeStatus", root).textContent = "Kontot kunde inte tas bort just nu. Försök igen eller kontakta oss."; return; }
      S.clearAll(!!who); if (RQ.aiLib) RQ.aiLib.clear(who); if (RQ.skapa) RQ.skapa.clear(who); RQ.toast("Kontot och all sparad data är borttagna."); location.hash = "#hem";
    });
    /* the yes or no is kept on the account, and with the newsletter server also in Shopify (founder 19 dec) */
    $("#mkt", root).addEventListener("change", async (e) => { const box = e.target, on = box.checked, c = S.customer() || {}; S.setProfile({ marketing: on });
      const res = RQ.newsConsent ? await RQ.newsConsent(on, c.email) : "preview";
      if (res === "error") { box.checked = !on; S.setProfile({ marketing: !on }); RQ.toast("Det gick inte att spara just nu. Försök igen om en stund."); return; }
      RQ.toast(on ? "Du får nyheter via e-post." : "Du får inga nyhetsmejl."); });
    $("#profForm", root).addEventListener("submit", (e) => { e.preventDefault(); const f = e.currentTarget; const zip = f.zip.value.trim();
      if (zip && !/^\d{3}\s?\d{2}$/.test(zip)) { $("#profStatus", root).textContent = "Postnumret ska ha fem siffror."; f.zip.focus(); return; }
      const tel = f.phone.value.trim();
      if (tel && !/^\+?[\d\s()-]{6,20}$/.test(tel)) { $("#profStatus", root).textContent = "Skriv telefonnumret med siffror, eller lämna fältet tomt."; f.phone.focus(); return; }
      S.setProfile({ name: `${f.first.value.trim()} ${f.last.value.trim()}`.trim(), phone: f.phone.value.trim(), address: { street: f.street.value.trim(), zip, city: f.city.value.trim() } }); $("#profStatus", root).textContent = "Sparat. Kassan fylls i automatiskt nästa gång."; });
    root.addEventListener("click", (e) => { const t = e.target.closest("[data-track],[data-wd]"); if (t) RQ.ss.set("rumiq-prefill", t.dataset.track || t.dataset.wd); });
  };
  document.addEventListener("click", (e) => { const j = e.target.closest && e.target.closest("[data-hem-jump]"); if (j) RQ.ss.set("rumiq-hem-jump", j.dataset.hemJump); }, true);
  /* #konto: signed out the sign-in page; signed in Min profil, opened at the account part */
  V.account = () => {
    if (!S.customer()) return authView("logga");
    setTimeout(() => { if (!/^(konto|skapa-konto)$/.test(RQ.currentRoute())) return; /* signing in elsewhere sends the customer on (data-after): only an open Konto page moves to Min profil */ RQ.ss.set("rumiq-hem-jump", "mh-abo"); RQ.go("mitt-hem", true); }, 0);
    return { title: "Min profil · RumIQ", html: '<section class="wrap" style="min-height:40vh"><h1 class="h1">Min profil</h1></section>' };
  };

  /* ---------------- Kassa (test mode) */
  const cfgDel = () => (window.RQ_CONFIG || {}).delivery || {};
  // one sentence about the return window, read from the settings (never typed by hand)
  const returnLine = () => (cfgDel().openPurchaseDays ? `${cfgDel().openPurchaseDays} dagars öppet köp från att du tog emot varan. Lagen ger alltid 14 dagars ångerrätt.` : "14 dagars ångerrätt från att du tog emot varan.");
  const shipOf = (id) => S.SHIPPING.find((x) => x.id === id) || S.SHIPPING[0];
  const shipPrice = (n) => (n ? kr(n) : "Fri");
  const digits = (v) => String(v).replace(/\D/g, "");
  // checkout fields: what must be right, and the words shown under the field when it is not
  const CO_RULES = {
    email: (v) => (emailOk(v) ? "" : v ? "Skriv en giltig e-postadress, till exempel namn@exempel.se." : "Skriv din e-postadress."),
    phone: (v) => (!v || (/^\+?[\d\s()-]+$/.test(v) && digits(v).length >= 7 && digits(v).length <= 15) ? "" : "Skriv numret med siffror, till exempel 070 123 45 67."),
    first: (v) => (/\p{L}/u.test(v) ? "" : "Skriv ditt förnamn."),
    last: (v) => (/\p{L}/u.test(v) ? "" : "Skriv ditt efternamn."),
    street: (v) => (/\p{L}{2}/u.test(v) ? "" : "Skriv gatuadressen, till exempel Storgatan 1."),
    zip: (v) => (digits(v).length === 5 && /^[\d\s]+$/.test(v) ? "" : "Fem siffror, till exempel 123 45."),
    city: (v) => (/\p{L}{2}/u.test(v) ? "" : "Skriv orten."),
  };
  V.checkout = () => {
    const lines = S.cartLines();
    if (!lines.length) return { html: `${RQ.head(RQ.crumbs([["Hem", "hem"], ["Kassa"]]), "Kassa", "")}<section class="wrap" style="padding-bottom:5rem">${RQ.emptyCartHtml(true)}</section>` };
    const c = S.customer() || {};
    const nm = String(c.name || "").trim().split(/\s+/), first = nm[0] || "", last = nm.slice(1).join(" ");
    // the summary is drawn from the cart each time, so it always shows what will be ordered
    const summary = () => { const ls = S.cartLines(), n = S.cartCount();
      return `<details class="co-det" open><summary><h2 class="h3">Sammanfattning</h2><span class="co-mini"><span>${n} ${n === 1 ? "vara" : "varor"}</span><b data-co="total"></b></span></summary>
        <div id="coLines">${ls.map((l) => `<div class="line" style="grid-template-columns:3.6rem 1fr auto"><img src="${RQ.img(l.product, 600)}" alt="" width="58" height="72" loading="lazy" decoding="async"><div><h3>${esc(l.product.name)}</h3><div class="v">${l.quantity} st${l.variant.title !== "Standard" ? " · " + esc(l.variant.title) : ""}</div></div><span class="lp">${kr(l.lineTotal)}</span></div>`).join("")}</div>
        <div class="co-sums"><div class="sum"><span>Delsumma</span><span>${kr(S.cartSubtotal())}</span></div>${RQ.discRows(S.allDiscounts())}<div class="sum"><span>Frakt</span><span data-co="ship"></span></div><div class="sum total"><span>Totalt</span><span data-co="total"></span></div><div class="sum small"><span>Varav moms</span><span data-co="vat"></span></div></div></details>`; };
    const fld = (name, label, attrs, cls = "") => `<label${cls ? ` class="${cls}"` : ""}>${label}<input name="${name}" ${attrs}><span class="ferr" id="coe-${name}" hidden></span></label>`;
    return {
      title: "Kassa · RumIQ",
      html: `<header class="page-head wrap" style="padding-bottom:1rem">${RQ.crumbs([["Hem", "hem"], ["Varukorg"], ["Kassa"]]).replace("<li>Varukorg</li>", '<li><button type="button" class="crumb-btn" data-open-cart>Varukorg</button></li>')}<h1 class="h1">Kassa</h1></header>
        <section class="wrap split co-split" style="padding-bottom:5rem;align-items:start">
          <form id="co" novalidate>
            <div class="example-note co-note"><span>●</span><span><b>Testläge.</b> Varukorgen innehåller exempelprodukter. Du kan gå igenom hela kassan, men inget betalas och inget skickas. När butiken öppnar sker betalningen i Shopifys säkra kassa.</span></div>
            <div class="panel"><h2 class="h3">1. Kontakt</h2><div class="form-grid" style="margin-top:1rem">${fld("email", "E-post", `type="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="${esc(c.email || "")}" required`, "full")}${fld("phone", "Telefon (valfritt, för avisering)", `type="tel" autocomplete="tel" value="${esc(c.phone || "")}"`, "full")}</div>${c.email ? "" : `<p class="small" style="margin-top:.8rem">Har du ett konto? <a href="#konto" data-after="kassa">Logga in</a> så fylls uppgifterna i. Annars handlar du som gäst.</p>`}</div>
            <div class="panel"><h2 class="h3">2. Leveransadress</h2><div class="form-grid" style="margin-top:1rem">${fld("first", "Förnamn", `autocomplete="given-name" value="${esc(first)}" required`, "half")}${fld("last", "Efternamn", `autocomplete="family-name" value="${esc(last)}" required`, "half")}${fld("street", "Gatuadress", `autocomplete="street-address" value="${esc((c.address || {}).street || "")}" required`, "full")}${fld("zip", "Postnummer", `autocomplete="postal-code" inputmode="numeric" maxlength="7" value="${esc((c.address || {}).zip || "")}" required`, "half")}${fld("city", "Ort", `autocomplete="address-level2" value="${esc((c.address || {}).city || "")}" required`, "half")}<label class="full">Land<select name="country" autocomplete="country-name"><option>Sverige</option></select></label></div></div>
            <div class="panel"><h2 class="h3" id="coShipH">3. Leveranssätt</h2><div role="radiogroup" aria-labelledby="coShipH" style="display:grid;gap:.6rem;margin-top:1rem">${S.SHIPPING.map((s, i) => `<label class="check ship-opt"><span class="so-l"><input type="radio" name="ship" value="${s.id}" ${i === 0 ? "checked" : ""}> <span><b>${s.title}</b><span class="small">${s.eta ? `Målet är ${s.eta}` : "Leveranstiden visas innan du betalar"}${s.note ? `<br>${s.note}` : ""}</span></span></span><span class="so-p" data-ship-price="${s.id}">${shipPrice(S.shippingCost(s.id))}</span></label>`).join("")}</div><p class="small" style="margin-top:.8rem">Leveranssätt och priser är exempel tills leverantörerna är bekräftade.</p><label class="check" style="margin-top:1.1rem"><input type="checkbox" name="gift" id="coGift"> Det är en present</label><div class="gift-box" id="coGiftBox" hidden><p class="small">Priserna syns inte på följesedeln. Skriv en hälsning, så lägger vi den på ett kort i paketet.</p><label class="full">Hälsning (frivillig)<textarea name="giftNote" rows="3" maxlength="240" placeholder="Grattis på nya hemmet!"></textarea></label></div></div>
            <div class="panel"><h2 class="h3">4. Betalning</h2><p style="margin-top:.6rem;color:var(--ink2)">När butiken öppnar betalar du i Shopifys kassa. Vi ser aldrig dina kortuppgifter. I testläget hoppar vi över betalningen.</p>${RQ.payRow ? RQ.payRow() : ""}
              <label class="check" style="margin-top:1rem"><input type="checkbox" name="terms" required aria-describedby="coe-terms"> <span>Jag godkänner <a href="#juridik-villkor">köpvillkoren</a> och har läst om min <a href="#juridik-angerratt">ångerrätt</a>.</span></label><span class="ferr" id="coe-terms" hidden></span>
              <div class="co-final"><div class="sum"><span>Frakt</span><span data-co="ship"></span></div><div class="sum total"><span>Totalt</span><span data-co="total"></span></div></div>
              <button class="btn block" type="submit" style="margin-top:1.2rem"><span><span>Lägg testorder</span> · <span data-co="total"></span></span></button><p class="status err" id="coStatus" role="alert"></p><p class="small co-help">Behöver du hjälp? <a href="#kontakt">Kontakta oss</a> · <a href="#juridik-integritet">Integritetspolicy</a></p></div>
          </form>
          <aside class="panel co-sum" id="coSum">${summary()}</aside>
        </section>`,
      mount(root) {
        const f = $("#co", root), sum = $("#coSum", root), phone = matchMedia("(max-width:900px)");
        const set = (k, v) => $$(`[data-co=${k}]`, root).forEach((el) => (el.textContent = v));
        const upd = () => { const ship = S.shippingCost(f.ship.value), t = S.cartTotalBeforeShipping() + ship;
          set("ship", shipPrice(ship)); set("total", kr(t)); set("vat", kr(S.vatIncluded(t)));
          $$("[data-ship-price]", f).forEach((el) => (el.textContent = shipPrice(S.shippingCost(el.dataset.shipPrice)))); };
        // on a phone the summary is one line above the form (open it to see the things); beside the form it is always open
        const fold = () => { const d = $(".co-det", sum); d.open = !phone.matches; d.addEventListener("toggle", () => { if (!phone.matches && !d.open) d.open = true; }); };
        $$("[name=ship]", f).forEach((r) => r.addEventListener("change", upd)); fold(); upd();
        f.gift.addEventListener("change", () => { $("#coGiftBox", root).hidden = !f.gift.checked; });
        // the cart can change while the checkout is open (the drawer, another tab): the summary follows it
        let placing = false;
        const off = S.onChange((w) => { if (w !== "cart" || placing) return; if (!S.cartLines().length) return RQ.router(); const was = $(".co-det", sum).open; sum.innerHTML = summary(); fold(); if (phone.matches) $(".co-det", sum).open = was; upd(); });
        // errors: under the field they belong to, all at once, and the first one gets the focus
        const mark = (el, box, msg) => { box.textContent = msg; box.hidden = !msg; if (msg) { el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", box.id); } else { el.removeAttribute("aria-invalid"); if (el.name !== "terms") el.removeAttribute("aria-describedby"); } };
        const check = (name) => { const el = f[name], msg = name === "terms" ? (el.checked ? "" : "Kryssa i rutan för att godkänna köpvillkoren.") : CO_RULES[name](el.value.trim()); mark(el, $("#coe-" + name, f), msg); return !msg; };
        const NAMES = [...Object.keys(CO_RULES), "terms"];
        const said = (n) => (!n ? "" : n === 1 ? "En sak behöver rättas innan du kan beställa." : `${n} saker behöver rättas innan du kan beställa.`);
        // after a try, the count under the button follows every fix (changed only when the number changes, so it is not read out at every key)
        const recount = () => { const st = $("#coStatus", root); if (!st.textContent) return; const t = said($$("[aria-invalid=true]", f).length); if (t !== st.textContent) st.textContent = t; };
        NAMES.forEach((n) => { const el = f[n]; el.addEventListener(n === "terms" ? "change" : "input", () => { if (el.getAttribute("aria-invalid")) { check(n); recount(); } });
          if (n !== "terms") el.addEventListener("blur", () => { if (n === "zip" && digits(el.value).length === 5 && /^[\d\s]+$/.test(el.value)) el.value = digits(el.value).replace(/^(\d{3})(\d{2})$/, "$1 $2"); if (el.value.trim() || el.getAttribute("aria-invalid")) { check(n); recount(); } }); });
        f.addEventListener("submit", (e) => {
          e.preventDefault(); if (placing) return; const st = $("#coStatus", root);
          const bad = NAMES.filter((n) => !check(n));
          if (bad.length) { st.textContent = said(bad.length); const el = f[bad[0]]; (el.closest("label") || el).scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); el.focus({ preventScroll: true }); return; }
          st.textContent = ""; placing = true;
          const zip = digits(f.zip.value).replace(/^(\d{3})(\d{2})$/, "$1 $2");
          const o = S.placeTestOrder({ contact: { email: f.email.value.trim(), phone: f.phone.value.trim() }, address: { first: f.first.value.trim(), last: f.last.value.trim(), street: f.street.value.trim(), zip, city: f.city.value.trim(), country: f.country.value }, shippingId: f.ship.value, gift: f.gift && f.gift.checked ? { note: f.giftNote.value.trim().slice(0, 240) } : null });
          if (o && S.customer() && !(S.customer().address || {}).street) S.setProfile({ address: { street: f.street.value.trim(), zip, city: f.city.value.trim() }, phone: f.phone.value.trim() });
          if (o) location.hash = "#order-" + o.number; else placing = false;
        });
        return off;
      },
    };
  };
  // the receipt on the thank-you page: what was ordered, where it goes, how, and what it cost
  const receipt = (o) => { const a = o.address || {}, sh = shipOf(o.shippingId), eta = RQ.delivery ? RQ.delivery.range(RQ.delivery.cfg(), o.createdAt) : "", net = o.subtotal - (o.discount || 0) + (o.shipping || 0);
    return `<div class="order receipt"><header><div><b>${esc(o.number)}</b><div class="small">${date(o.createdAt)}</div></div><span class="st">${stateOf(o)}</span></header>
      ${lineRows(o)}
      <div class="co-sums"><div class="sum"><span>Delsumma</span><span>${kr(o.subtotal)}</span></div>${o.discount ? `<div class="sum disc"><span>Rabatt på hel look</span><span>−${kr(o.discount)}</span></div>` : ""}<div class="sum"><span>Frakt</span><span>${shipPrice(o.shipping)}</span></div><div class="sum total"><span>Totalt</span><span>${kr(o.total)}</span></div><div class="sum small"><span>Varav moms</span><span>${kr(S.vatIncluded(net))}</span></div></div>
      <dl class="rc-facts">${a.street ? `<div><dt>Levereras till</dt><dd>${esc(a.first || "")} ${esc(a.last || "")}<br>${esc(a.street)}<br>${esc(a.zip || "")} ${esc(a.city || "")}</dd></div>` : ""}<div><dt>Leveranssätt</dt><dd>${esc(sh.title)}${sh.eta ? `<br>Målet är ${esc(sh.eta)}` : ""}${eta ? `<br><span class="small">Beräknat: <span>${eta}</span></span>` : ""}</dd></div>${o.gift ? `<div><dt>Present</dt><dd>${o.gift.note ? `<span>Hälsning:</span> ”${esc(o.gift.note)}”` : "Utan priser på följesedeln"}</dd></div>` : ""}</dl></div>`; };
  /* what goes with the order: other kinds of things for the same rooms and in the same style, one from each kind first */
  const goesWith = (o) => { const got = o.lines.map((l) => RQ.byHandle(l.handle)).filter(Boolean), hs = new Set(got.map((p) => p.handle)), cats = new Set(got.map((p) => p.cat)), any = (a, k) => got.some((p) => (p[k] || []).some((x) => (a[k] || []).includes(x)));
    const l = RQ.PRODUCTS.filter((p) => !hs.has(p.handle) && !S.isSoldOut(p) && any(p, "rooms") && any(p, "styles")).sort((a, b) => cats.has(a.cat) - cats.has(b.cat));
    return l.filter((x, i) => l.findIndex((y) => y.cat === x.cat) === i).concat(l.filter((x, i) => l.findIndex((y) => y.cat === x.cat) !== i)).slice(0, 4); };
  V.orderDone = (num) => {
    const o = S.orders().find((x) => x.number === num); if (!o) return null;
    const more = goesWith(o), live = o.lines.some((l) => RQ.byHandle(l.handle));
    return { title: "Tack för din testorder · RumIQ",
      html: `<header class="page-head wrap"><span class="eyebrow">Testorder ${esc(o.number)}</span><h1 class="h1">Tack! Så här hade det sett ut.</h1><p class="lead">Ingen betalning gjordes och inget skickas. När butiken är öppen får du en orderbekräftelse via e-post till ${esc(o.contact.email)}.</p></header>
        <section class="wrap split" style="padding-bottom:5rem;align-items:start"><div>${receipt(o)}<div class="ctrl-row" style="margin-top:1.2rem"><a class="btn" href="#butik">Fortsätt handla</a><a class="btn ghost" href="#spara-order" data-track="${o.number}">Spåra min beställning</a></div>${allGone(o) ? "" : `<p class="small" style="margin-top:1rem">Ångrat dig? <a href="#angra" data-wd="${o.number}">Ångra köpet här</a>. Du kan prova det med testordern också.</p>`}</div>
          <div><h2 class="h3">Vad händer nu?</h2><ol class="timeline"><li class="done"><div><b>Beställningen tas emot</b><small>Du får en bekräftelse via e-post.</small></div></li><li><div><b>Leverantören packar</b><small>Varor från olika leverantörer kan skickas separat.</small></div></li><li><div><b>Skickad</b><small>Du får spårningsnummer när fraktbolaget har det.</small></div></li><li><div><b>Levererad</b><small>${returnLine()}</small></div></li></ol>
            <div class="od-next"><h2 class="h3">Medan du väntar</h2>${live ? `<button type="button" class="od-go" data-order-room="${esc(o.number)}"><span><b>${o.lines.length === 1 ? "Se den i ditt rum" : "Se dem i ditt rum"}</b><small>Prova var det ska stå innan paketet kommer.</small></span></button>` : ""}${S.customer() ? `<a class="od-go" href="#mitt-hem" data-hem-jump="mh-order"><span><b>Beställningen finns i din profil</b><small>Följ den, köp igen eller ångra där.</small></span></a>` : `<a class="od-go" href="#skapa-konto" data-after="mitt-hem"><span><b>Spara beställningen i en profil</b><small>Ett gratis konto. Då hittar du den igen.</small></span></a>`}</div></div></section>
        ${more.length ? `<section class="wrap od-more"><h2 class="h2">Passar till det du valt</h2>${RQ.grid(more)}</section>` : ""}`,
      mount(root) { RQ.ss.set("rumiq-prefill", o.number); root.addEventListener("click", (e) => { const t = e.target.closest("[data-track],[data-wd]"); if (t) RQ.ss.set("rumiq-prefill", t.dataset.track || t.dataset.wd); }); } };
  };

  /* ---------------- Spåra min beställning */
  V.track = () => RQ.infoPage("spara-order", "Kundservice", "Spåra min beställning", "Ange ordernummer och e-post, så ser du var beställningen är.",
    `<form id="trForm" class="form-grid" novalidate><label>Ordernummer<input name="num" placeholder="Till exempel TEST-1001" autocapitalize="characters" autocomplete="off" spellcheck="false" required></label><label>E-post<input type="email" name="email" autocomplete="email" autocapitalize="off" spellcheck="false" required></label><button class="btn" type="submit">Visa status</button><p class="status full" id="trStatus" role="alert"></p></form><div id="trOut"></div>
     <h2>Så följer du paketet</h2><p>Använd länken till orderstatus i orderbekräftelsen. Spårning från fraktbolaget visas när leverantören eller fraktbolaget skickar den. Varor från olika leverantörer kan komma i separata paket.</p>`,
    (root) => {
      const f = $("#trForm", root), out = $("#trOut", root); const pre = RQ.ss.get("rumiq-prefill"), preO = pre && S.findOrder(pre); if (pre) { f.num.value = pre; if (preO) f.email.value = preO.contact.email; }
      // errors under the field they belong to, in red, as in the checkout; the first one gets the focus
      [f.num, f.email].forEach((el) => el.addEventListener("input", () => { if (el.getAttribute("aria-invalid")) RQ.fieldErr(el, ""); }));
      const show = (e) => {
        if (e) e.preventDefault(); const st = $("#trStatus", root);
        const e1 = f.num.value.trim() ? "" : "Skriv ordernumret, till exempel TEST-1001.", e2 = emailOk(f.email.value) ? "" : "Skriv e-postadressen du använde vid köpet.";
        RQ.fieldErr(f.num, e1); RQ.fieldErr(f.email, e2);
        if (e1 || e2) { st.textContent = ""; out.innerHTML = ""; (e1 ? f.num : f.email).focus(); return; }
        const o = S.findOrder(f.num.value, f.email.value);
        if (!o) { st.textContent = "Vi hittar ingen beställning med de uppgifterna i den här webbläsaren. Kontrollera ordernumret och e-posten."; out.innerHTML = ""; return; }
        st.textContent = "";
        const dc = RQ.delivery ? RQ.delivery.cfg() : {}, eta = RQ.delivery ? RQ.delivery.range(dc, o.createdAt) : "", ship = (S.SHIPPING.find((x) => x.id === o.shippingId) || {}).title || "";
        out.innerHTML = `<div class="tr-res">${orderCard(o, true)}
          ${allGone(o) ? "" : `<div class="tr-eta"><span class="eyebrow">Beräknad leverans</span><b>${eta || "Bekräftas innan vi öppnar"}</b>${ship ? `<small>${esc(ship)}${dc.fromCountry ? ` · ${esc(dc.fromCountry)}` : ""}</small>` : ""}</div>`}
          <ol class="timeline"><li class="done"><div><b>Mottagen</b><small>${date(o.createdAt)}</small></div></li>
          <li class="${allGone(o) ? "done" : ""}"><div><b>${allGone(o) ? "Köpet ångrat" : "Packas"}</b><small>${allGone(o) ? date(o.withdrawnAt) : "Testorder, skickas inte"}</small></div></li>
          ${allGone(o) ? "" : `<li><div><b>Lämnar lagret</b><small>Du får ett mejl när paketet har lämnat lagret</small></div></li>
          <li><div><b>På väg</b><small>Spårningsnummer och fraktbolagets länk visas här</small></div></li>
          <li><div><b>${o.shippingId === "hem" ? "Levererad" : "Redo att hämta"}</b><small>${o.shippingId === "skap" ? "Du får en kod till paketskåpet" : o.shippingId === "ombud" ? "Ta med legitimation till ombudet" : "Fraktbolaget meddelar när det kommer"}</small></div></li>`}</ol></div>`;
      };
      f.addEventListener("submit", show);
      if (preO) show(); // came from the order: its status straight away
    });

  /* ---------------- Ångra avtalet här */
  V.withdraw = () => RQ.infoPage("angra", "Kundservice", "Ångra avtalet här", "Ångra hela eller delar av en beställning. Du behöver inte logga in och inte ange något skäl.",
    `<div id="wdStep1"><form id="wdForm" class="form-grid" novalidate><label>Ordernummer<input name="num" required placeholder="Till exempel TEST-1001" autocapitalize="characters" autocomplete="off" spellcheck="false"></label><label>E-post som användes vid köpet<input type="email" name="email" autocomplete="email" autocapitalize="off" spellcheck="false" required></label><button class="btn" type="submit">Hitta beställningen</button><p class="status full" id="wdStatus" role="alert"></p></form></div>
     <div id="wdStep2"></div>
     <h2>Bra att veta</h2><ul><li>${returnLine()}</li><li>Efter att du ångrat har du 14 dagar på dig att skicka tillbaka varan.</li><li>Vi betalar tillbaka senast 14 dagar efter ditt meddelande, men får vänta tills varan kommit tillbaka.</li><li>Du kan också skriva till support@rumiq.se eller använda Konsumentverkets standardformulär.</li></ul>
     <p class="note">I förhandsversionen hittar formuläret bara testordrar som lagts i den här webbläsaren.</p>`,
    (root) => {
      const f = $("#wdForm", root); const pre = RQ.ss.get("rumiq-prefill"); if (pre) { f.num.value = pre; const o = S.findOrder(pre); if (o) f.email.value = o.contact.email; }
      f.addEventListener("submit", (e) => {
        e.preventDefault(); const st = $("#wdStatus", root);
        if (!f.num.value.trim()) return RQ.badField(f.num, st, "Skriv ordernumret, till exempel TEST-1001.");
        if (!emailOk(f.email.value)) return RQ.badField(f.email, st, "Skriv e-postadressen du använde vid köpet.");
        const o = S.findOrder(f.num.value, f.email.value);
        if (!o) { st.textContent = "Vi hittar ingen beställning med de uppgifterna. Kontrollera ordernumret, eller skriv till support@rumiq.se."; return; }
        if (allGone(o)) { $("#wdStep2", root).innerHTML = ""; st.textContent = `Köpet ångrades redan ${date(o.withdrawnAt)}.`; return; }
        st.textContent = "";
        const can = left(o);
        $("#wdStep2", root).innerHTML = `<div class="panel" style="margin-top:1.6rem"><h3 class="h3">Vilka varor vill du ångra?</h3>${can.length < o.lines.length ? `<p class="small" style="margin-top:.5rem">Det du redan ångrat visas inte.</p>` : ""}<form id="wd2" class="wd-list">${can.map((l) => { const p = RQ.byHandle(l.handle); return `<label class="wd-it"><input type="checkbox" name="l" value="${esc(S.lineKey(l))}" checked>${p ? `<img src="${RQ.img(p, 600)}" alt="" width="48" height="60" loading="lazy" decoding="async">` : "<span></span>"}<span><b>${esc(l.title)}</b><small><span>${l.quantity} st</span>${l.variant !== "Standard" ? ` · <span>${esc(l.variant)}</span>` : ""}</small></span><span class="lp">${kr(l.price * l.quantity)}</span></label>`; }).join("")}<button class="btn" type="submit" style="justify-self:start;margin-top:.8rem">Ångra valda varor</button></form></div>`;
        $("#wd2", root).addEventListener("submit", (ev) => {
          ev.preventDefault(); const hs = $$("[name=l]:checked", ev.currentTarget).map((x) => x.value);
          if (!hs.length) { RQ.toast("Välj minst en vara."); return; }
          const w = S.withdrawOrder(o.number, hs.length === o.lines.length ? null : hs), rest = left(w).length;
          $("#wdStep1", root).hidden = true;
          $("#wdStep2", root).innerHTML = `<div class="result"><span class="eyebrow">Kvitto på ånger</span><h2 style="margin-top:.4rem">${rest ? "De valda varorna är ångrade" : "Ditt köp är ångrat"}</h2><p style="margin-top:.6rem"><span>Order ${esc(w.number)}</span>, <span>${hs.length} av ${o.lines.length} varor</span>, <span>${date(w.withdrawnAt)}</span>. <span>En bekräftelse skickas till</span> ${esc(o.contact.email)} <span>när butiken är öppen.</span> <span>Spara gärna den här sidan.</span></p><p class="small" style="margin-top:.8rem">Returadress och instruktioner kommer i bekräftelsen.</p></div>`;
        });
      });
    });
})();
