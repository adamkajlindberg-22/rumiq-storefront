#!/usr/bin/env python3
"""The watchman (supabase/functions/vakt) and the withdrawal of a plan (ai-withdraw), run here with a made-up database, mail service and
Stripe. python3 test/vakt.py [folder]   Nothing is sent anywhere. What the database finds is tested in databas.py."""
import subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
FAKE = r"""
export const CORS = {}; export const env = (k) => globalThis.ENV[k] || ""; export const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s });
export const admin = () => globalThis.DB; export const getUser = async () => globalThis.USER; export const safeEqual = (a, b) => a === b;
export const stripe = async (m, path, p, key) => { globalThis.CALLS.push([m, path, p, key]); return globalThis.STRIPE(m, path, p); };
"""
CODE = r"""
let n = 0, bad = 0, H; const ok = (c, t) => { n++; if (!c) { bad++; console.log("  FAIL " + t); } };
globalThis.Deno = { serve: (h) => { H = h; } };
const ask = async (o = {}) => { const r = await H(new Request("https://x/", { method: "POST", headers: { Authorization: o.key || "Bearer hemlig" }, body: JSON.stringify(o.body || {}) })); return [r.status, await r.json()]; };

/* ---- the watchman */
const V = await import(process.argv[2] + "/vakt/index.ts");
let alarms = [], said = [], mails = [], mailOk = true;
globalThis.DB = { rpc: async (f, a) => f === "ai_cleanup_key" ? { data: "hemlig" } : f === "ai_watch" ? { data: alarms } : (said.push(...a.p), {}) };
globalThis.fetch = async (u, o) => { mails.push([u, JSON.parse(o.body), o.headers.Authorization]); return new Response("{}", { status: mailOk ? 200 : 500 }); };
globalThis.ENV = { RESEND_API_KEY: "re", INBOX_FROM: "RumIQ <hej@rumiq.se>", INBOX_TO: "agare@example.com" };
ok((await ask({ key: "Bearer fel" }))[0] === 403 && !mails.length, "nobody else can start it");
ok((await ask())[0] === 200 && !mails.length, "nothing wrong: no mail");
alarms = [{ kind: "saldo", stamp: "2026-12-31", n: 4 }, { kind: "tak_snart", stamp: "2026-12", usd: 150, of: 190 }];
let r = await ask(); ok(r[0] === 200 && r[1].mailed === 2 && said.length === 2 && mails.length === 2, "two things wrong: two mails, and both are noted " + JSON.stringify(r));
ok(mails.every((m) => m[0] === "https://api.resend.com/emails" && m[1].to[0] === "agare@example.com" && m[1].from === "RumIQ <hej@rumiq.se>"), "to the founder");
ok(/Bildtjänsten säger nej/.test(mails[0][1].subject) && /fal\.ai\/dashboard\/billing/.test(mails[0][1].html) && /\b4\b/.test(mails[0][1].text), "it says what is wrong and where to mend it");
ok(/150 av 190 dollar/.test(mails[1][1].text), "with the numbers");
mailOk = false; said = []; r = await ask(); ok(r[0] === 502 && !said.length, "the mail did not go: it is tried again next time");
mailOk = true; mails = []; ENV.VAKT_TO = "annan@example.com"; await ask(); ok(mails[0][1].to[0] === "annan@example.com", "another address when there is one");
const all = { saldo: { n: 1 }, fel: { n: 3, of: 4 }, tak: { usd: 190, of: 190 }, tak_snart: { usd: 150, of: 190 }, gratis: { usd: 95, of: 95 }, foton: { n: 2, days: 30 }, inkorg: { n: 1 } };
ok(Object.keys(V.SAY).sort().join() === Object.keys(all).sort().join() && Object.entries(all).every(([k, a]) => !/undefined|NaN/.test(JSON.stringify(V.SAY[k]({ kind: k, stamp: "", ...a })))), "every kind has its words");
const sql = (await import("node:fs")).readFileSync(process.argv[3], "utf8"); ok([...sql.matchAll(/'kind', '(\w+)'/g)].every((m) => V.SAY[m[1]]), "and the database knows no other kinds");

/* ---- withdrawing from Studio Plus */
await import(process.argv[2] + "/ai-withdraw/index.ts");
globalThis.ENV.STRIPE_SECRET_KEY = "k"; globalThis.USER = { id: "u1" }; let applied = 0, refunds = [], cancelled = false, down = false;
globalThis.DB = { rpc: async (f) => f === "ai_withdraw_begin" ? { data: { eligible: true, used: 10, refund_ore: 7900, payment_intent: "pi1", subscription: "s1" } } : f === "ai_withdraw_quote" ? { data: { eligible: true, refund_ore: 7900 } } : (applied++, {}) };
globalThis.STRIPE = (m, path, p) => { if (m === "GET") return { data: refunds }; if (path === "refunds") { refunds.push({ status: "succeeded", metadata: p.metadata, amount: p.amount }); return {}; }
  if (down) throw new Error("stripe 500: error"); if (cancelled) throw new Error("stripe 404: No such subscription"); cancelled = true; return {}; };
globalThis.CALLS = [];
r = await ask(); ok(r[0] === 200 && r[1].quote.refund_ore === 7900 && !refunds.length, "first the sum is shown, nothing is paid");
down = true; r = await ask({ body: { confirm: true } }); ok(r[0] === 502 && refunds.length === 1 && !applied, "Stripe goes down half way");
down = false; r = await ask({ body: { confirm: true } }); ok(r[0] === 200 && refunds.length === 1 && applied === 1, "the next day it is finished, and the money is paid back once, not twice: " + refunds.length);
r = await ask({ body: { confirm: true } }); ok(r[0] === 200 && refunds.length === 1, "already over at Stripe: still finished");
refunds = [{ status: "succeeded", metadata: {}, amount: 100 }, { status: "failed", metadata: { kind: "withdrawal" } }]; cancelled = false; await ask({ body: { confirm: true } }); ok(refunds.length === 3, "a refund that failed, or one for something else, does not count");
console.log(`vakt: ${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
"""
with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    for f in ("vakt", "ai-withdraw"):
        (t / f).mkdir()
        (t / f / "index.ts").write_text((ROOT / "supabase/functions" / f / "index.ts").read_text(encoding="utf-8"), encoding="utf-8")
        (t / f / "shared.ts").write_text(FAKE, encoding="utf-8")
    (t / "vakt/brev.ts").write_text((ROOT / "supabase/functions/vakt/brev.ts").read_text(encoding="utf-8"), encoding="utf-8")
    (t / "prov.mjs").write_text(CODE, encoding="utf-8")
    r = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", str(t / "prov.mjs"), str(t), str(ROOT / "supabase/migrations/20261231_vakt.sql")], capture_output=True, text=True, timeout=120)
print((r.stdout + r.stderr).strip()[-4000:])
sys.exit(r.returncode)
