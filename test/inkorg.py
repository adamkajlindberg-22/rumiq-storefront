#!/usr/bin/env python3
"""The inbox on the server (supabase/functions/inkorg), run here with a made-up database and mail.   python3 test/inkorg.py
What the function does with every kind of message, good and bad. It says nothing about the server itself: that is tried after a deploy."""
import subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CODE = r"""
const { handle, esc } = await import(process.argv[2]);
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
console.log(`inkorg: ${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
"""
with tempfile.TemporaryDirectory() as t:
    f = Path(t) / "prov.mjs"
    f.write_text(CODE, encoding="utf-8")
    r = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", str(f), str(ROOT / "supabase/functions/inkorg/inkorg.ts")], capture_output=True, text=True)
print((r.stdout + r.stderr).strip()[-3000:])
sys.exit(r.returncode)
