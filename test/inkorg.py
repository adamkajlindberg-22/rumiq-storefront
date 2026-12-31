#!/usr/bin/env python3
"""The inbox and the back-in-stock mail on the server (supabase/functions/inkorg and lager), run here with a made-up database and mail.   python3 test/inkorg.py
What the function does with every kind of message, good and bad. It says nothing about the server itself: that is tried after a deploy."""
import subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CODE = r"""
const { handle } = await import(process.argv[2] + "/inkorg/inkorg.ts"), { run, handleOf, slug } = await import(process.argv[2] + "/lager/lager.ts");
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log("  FAIL " + t); } };
const make = (o = {}) => { const L = { rows: [], votes: {}, mails: [], marks: [] };
  return [L, { keep: async (r) => { if (o.broken) throw new Error("store"); L.rows.push(r); return String(L.rows.length); }, vote: async (v, x) => { L.votes[v] = x; }, today: async () => o.today || 0,
    mail: async (m) => { L.mails.push(m); return o.mail !== false; }, mark: async (id) => { L.marks.push(id); }, inbox: "support@rumiq.se", now: () => new Date("2027-02-01T09:30:00Z") }]; };
const W = { kind: "angra", lang: "sv", name: "Kim <b>Kund</b>", email: "kim@exempel.se", order: "#1024", what: "Hela beställningen" };

{ const [L, d] = make(), r = await handle(W, d);
  ok(r.status === 200 && r.body.ok && r.body.mailed === true, "a withdrawal is received and acknowledged");
  ok(L.rows.length === 1 && L.rows[0].kind === "angra" && L.rows[0].data.order === "#1024" && L.rows[0].data.at === "2027-02-01T09:30:00.000Z", "it is kept, with its time: " + JSON.stringify(L.rows[0]));
  const c = L.mails.find((m) => m.to === "kim@exempel.se"), o = L.mails.find((m) => m.to === "support@rumiq.se");
  ok(c && /#1024/.test(c.subject) && /Hela beställningen/.test(c.text) && /1 februari 2027/.test(c.text) && /10:30/.test(c.text), "the customer's e-mail says what and when, in Swedish time: " + (c && c.text));
  ok(c.html.includes("Kim &lt;b&gt;Kund&lt;/b&gt;") && !c.html.includes("<b>Kund"), "what the customer wrote is text, never code");
  ok(o && o.replyTo === "kim@exempel.se" && /14 dagar/.test(o.text), "RumIQ gets one of its own, and can answer it");
  ok(L.marks.length === 1, "it is noted that the acknowledgement went out"); }
{ const [L, d] = make(); await handle(W, { ...d, returnTo: "RumIQ, Lagergatan 1, 123 45 Staden" }); const c = L.mails.find((m) => m.to === "kim@exempel.se"); ok(/Lagergatan 1/.test(c.text) && /Lagergatan 1/.test(c.html) && /inom 14 dagar/.test(c.text), "with a return address the receipt says where to send it"); }
{ const [L, d] = make({ mail: false }), r = await handle(W, d); ok(r.body.ok && r.body.mailed === false && L.rows.length === 1 && L.marks.length === 0, "no mail service: still received, and the site is told that no e-mail went out"); }
{ const [L, d] = make({ today: 5000 }), r = await handle(W, d); ok(r.body.ok && L.rows.length === 1, "a withdrawal is taken in however full the day is"); }
{ const [L, d] = make(), r = await handle({ ...W, lang: "en" }, d); ok(/withdrawal/.test(L.mails[0].subject) && /1 February 2027/.test(L.mails[0].text), "in English to somebody who reads the site in English"); }
{ const [, d] = make({ broken: true }); let threw = false; try { await handle(W, d); } catch (e) { threw = true; } ok(threw, "cannot be kept: an error, never a yes"); }
for (const [k, v, e] of [["name", " ", "name"], ["email", "kim", "email"], ["email", "a@b.se\nBcc: x@y.se", "email"], ["order", "", "order"], ["what", "", "what"]]) { const [L, d] = make(), r = await handle({ ...W, [k]: v }, d); ok(r.status === 400 && r.body.error === e && !L.rows.length && !L.mails.length, "angra without a real " + k + ": " + JSON.stringify(r)); }

{ const [L, d] = make(), r = await handle({ kind: "kontakt", name: "Kim", email: "kim@exempel.se", topic: "En produkt\r\nBcc: x@y.se", text: "Hej!\nPassar <script>x</script>?" }, d);
  ok(r.body.ok && L.rows[0].data.text === "Hej!\nPassar <script>x</script>?", "Kontakt is kept as written");
  ok(L.mails.length === 1 && L.mails[0].to === "support@rumiq.se" && L.mails[0].replyTo === "kim@exempel.se", "one e-mail, to RumIQ only");
  ok(!/[\r\n]/.test(L.mails[0].subject) && !L.mails[0].html.includes("<script>"), "nothing can be smuggled into the subject or the letter: " + L.mails[0].subject); }
{ const [L, d] = make({ today: 600 }), r = await handle({ kind: "kontakt", name: "K", email: "k@e.se", text: "x" }, d); ok(r.status === 503 && !L.rows.length, "a wave of rubbish is stopped"); }
{ const [L, d] = make(); await handle({ kind: "kontakt", name: "K".repeat(9999), email: "k@e.se", text: "x".repeat(99999) }, d); ok(L.rows[0].name.length === 120 && L.rows[0].data.text.length === 5000, "long texts are cut"); }

{ const [L, d] = make(), r = await handle({ kind: "ide", title: "Fler mörka textilier", text: "", email: "x@y.se" }, d); ok(r.body.ok && L.rows[0].email === null && !L.mails.length, "an idea is kept without any address"); }
{ const [L, d] = make(), r = await handle({ kind: "ide", title: " " }, d); ok(r.status === 400 && !L.rows.length, "an empty idea is not"); }
{ const [L, d] = make(), v = "0123456789abcdef01234567"; await handle({ kind: "rost", voter: v, votes: ["a", "b", "c", "d", "a"] }, d); ok(L.votes[v].join() === "a,b,c", "three votes at most: " + L.votes[v]); await handle({ kind: "rost", voter: v, votes: ["x"] }, d); ok(L.votes[v].join() === "x" && Object.keys(L.votes).length === 1, "voting again changes the vote");
  const r = await handle({ kind: "rost", voter: "'; drop table", votes: [] }, d); ok(r.status === 400, "a made-up voter is refused");
  await handle({ kind: "rost", voter: v, votes: ["<b>", 5, null, "ok-1"] }, d); ok(L.votes[v].join() === "ok-1", "only names of things count"); }
for (const b of [{}, null, [], { kind: "annat" }, { kind: "__proto__" }]) { const [L, d] = make(), r = await handle(b, d); ok(r.status === 400 && !L.rows.length, "refused: " + JSON.stringify(b)); }
/* back in stock */
const day = (n) => new Date(Date.parse("2027-02-01T06:00:00Z") - n * 864e5).toISOString();
const shop = (o = {}) => { const L = { mails: [], gone: [], asked: [] }; const W = o.w || [];
  return [L, { wishes: async () => W, things: async (hs, l) => { if (o.down) throw new Error("shopify 500"); L.asked.push([l, hs]); return Object.fromEntries(hs.map((h) => [h, h === "borta" ? null : { title: l === "en" ? "Clay vase" : "Vas Ler", price: "449 kr", open: h !== "slut", variants: h === "matta" ? { "160-x-230": { title: "160 × 230", price: "2 490 kr", open: true }, "200-x-300": { title: "200 × 300", price: "3 990 kr", open: !!o.big } } : {} }])); },
    mail: async (m) => { L.mails.push(m); return !(o.no || []).includes(m.to); }, done: async (x) => { L.gone.push(...x); }, site: "https://rumiq.se", inbox: "support@rumiq.se", now: () => new Date("2027-02-01T06:00:00Z") }]; };
const w = (id, email, h, lang = "sv", d = 5) => ({ id, email, list: "Produkt: " + h, lang, created_at: day(d) });
{ const [L, d] = shop({ w: [w("1", "a@e.se", "vas-ler"), w("2", "b@e.se", "slut"), w("3", "A@e.se", "vas-ler"), w("4", "c@e.se", "borta"), w("5", "d@e.com", "vas-ler", "en"), w("6", "f@e.se", "slut", "sv", 200)] }), r = await run(d);
  ok(L.mails.length === 2 && L.mails[0].to === "a@e.se" && /Vas Ler är tillbaka/.test(L.mails[0].subject) && L.mails[0].html.includes('href="https://rumiq.se/produkt-vas-ler/"') && L.mails[0].text.includes("449 kr"), "those whose thing is back are told once, with a link and the price: " + L.mails.map((m) => m.to));
  ok(/Clay vase is back/.test(L.mails[1].subject), "in the language they read the site in");
  ok(L.gone.sort().join() === "1,3,5,6", "the wish is taken away afterwards, and after half a year: " + L.gone);
  ok(r.sent === 2 && r.waiting === 2, "the others go on waiting: " + JSON.stringify(r)); }
{ const [L, d] = shop({ w: [w("1", "a@e.se", "vas-ler")], no: ["a@e.se"] }), r = await run(d); ok(r.failed === 1 && !L.gone.length, "the mail did not go out: the wish stays for next time"); }
{ const [L, d] = shop({ w: [w("1", "a@e.se", "vas-ler")], down: true }); let threw = false; try { await run(d); } catch (e) { threw = true; } ok(threw && !L.gone.length && !L.mails.length, "Shopify does not answer: nothing is sent and nothing is lost"); }
{ const [L, d] = shop({ w: Array.from({ length: 200 }, (_, i) => w(String(i), `k${i}@e.se`, "vas-ler")) }), r = await run(d); ok(L.mails.length === 80 && r.waiting === 120, "at most eighty at a time, the rest tomorrow: " + JSON.stringify(r)); }
for (const big of [false, true]) { const [L, d] = shop({ big, w: [w("1", "a@e.se", "matta/200-x-300"), w("2", "b@e.se", "matta/90-x-90")] }), r = await run(d), m = L.mails.find((x) => x.to === "a@e.se");
  ok(big ? !!m && /Vas Ler, 200 × 300 är tillbaka/.test(m.subject) && m.text.includes("3 990 kr") && m.html.includes('href="https://rumiq.se/produkt-matta/?val=200-x-300"') : !m && r.waiting === 1, "a wish for one size waits for that size, not for the thing (" + big + "): " + (m && m.subject));
  const b = L.mails.find((x) => x.to === "b@e.se"); ok(b && b.html.includes('href="https://rumiq.se/produkt-matta/"'), "a size that is no longer sold: told about the thing"); }
ok(slug("250 × 350") === "250-x-350" && slug("Mörkgrön") === "morkgron" && handleOf("Produkt: a/b/c") === "" && handleOf("Produkt: a/b:*") === "", "the variant's name is the same as in the address");
ok(handleOf("Produkt: vas-ler") === "vas-ler" && handleOf("Produkt: x OR title:*") === "" && handleOf("Nyhetsbrev") === "", "only real addresses of things reach the question to Shopify");
console.log(`inkorg: ${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
"""
if (ROOT / "supabase/functions/vakt/brev.ts").read_text(encoding="utf-8") != (ROOT / "supabase/functions/inkorg/brev.ts").read_text(encoding="utf-8"):
    sys.exit("inkorg/brev.ts och vakt/brev.ts skiljer sig")
for f in ("brev.ts", "shared.ts"):
    a, b = [(ROOT / "supabase/functions" / d / f).read_text(encoding="utf-8") for d in ("inkorg", "lager")]
    if a != b:
        sys.exit(f"inkorg/{f} och lager/{f} skiljer sig")
with tempfile.TemporaryDirectory() as t:
    f = Path(t) / "prov.mjs"
    f.write_text(CODE, encoding="utf-8")
    r = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", str(f), str(ROOT / "supabase/functions")], capture_output=True, text=True)
print((r.stdout + r.stderr).strip()[-3000:])
sys.exit(r.returncode)
