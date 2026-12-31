#!/usr/bin/env python3
"""The payment function on the server (supabase/functions/stripe-webhook), run here with a made-up database and a made-up Stripe.
python3 test/betalning.py   What the account remembers about a subscription: that it renews, the day it ends when it is cancelled,
and that late news about an old one never writes over the new. Nothing is sent anywhere."""
import subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FAKE = r"""
export const env = () => "k"; export const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s });
export const verifyStripeSignature = async () => globalThis.SIGNED !== false; export const admin = () => globalThis.DB;
export const stripe = async (m, path) => { const id = path.split("/").pop(); if (!globalThis.SUBS[id]) throw new Error("no such " + path); return globalThis.SUBS[id]; };
export function subPeriod(sub) { const it = sub?.items?.data?.[0] || {}, s = sub.current_period_start ?? it.current_period_start, e = sub.current_period_end ?? it.current_period_end; return { start: s ? new Date(s * 1000).toISOString() : null, end: e ? new Date(e * 1000).toISOString() : null }; }
"""
CODE = r"""
let n = 0, bad = 0, H; const ok = (c, t) => { n++; if (!c) { bad++; console.log("  FAIL " + t); } };
globalThis.Deno = { serve: (h) => { H = h; } }; await import(process.argv[2] + "/stripe-webhook/index.ts");
const PLANS = [{ id: "plus", monthly_images: 50, unlimited: false, stripe_price_id: "p1" }, { id: "pro", monthly_images: 0, unlimited: true, stripe_price_id: "p2" }];
let row, grants;
globalThis.DB = { rpc: async (f, a) => { grants.push(a); return {}; }, from: (t) => { const q = {}; const me = { select: () => me, limit: () => me, eq: (k, v) => { q[k] = v; return me; }, or: (s) => { q.or = s; return me; },
  maybeSingle: async () => t === "plans" ? { data: PLANS.find((p) => Object.entries(q).every(([k, v]) => p[k] === v)) || null } : { data: row && (q.or || "").includes(row.stripe_customer_id) ? row : null },
  upsert: async (x) => { row = { ...(row || {}), ...x }; return {}; }, update: (x) => ({ eq: async () => { if (row) Object.assign(row, x); return {}; } }) }; return me; } };
const END = 1800000000, day = new Date(END * 1000).toISOString();
const sub = (id, o = {}) => ({ id, customer: "c1", status: "active", metadata: { user_id: "u1", plan_id: "plus" }, start_date: 1790000000, current_period_start: 1797000000, current_period_end: END, items: { data: [{ price: { id: "p1" } }] }, ...o });
const send = async (type, object) => (await H(new Request("https://x/", { method: "POST", body: JSON.stringify({ type, data: { object } }) }))).status;
const fresh = () => { row = null; grants = []; globalThis.SUBS = {}; globalThis.SIGNED = true; };

fresh(); SUBS.s1 = sub("s1"); ok(await send("checkout.session.completed", { mode: "subscription", subscription: "s1", client_reference_id: "u1" }) === 200 && row.status === "active" && row.plan_id === "plus" && row.ends_at === null, "bought: it renews " + JSON.stringify(row));
await send("invoice.paid", { id: "in1", subscription: "s1", amount_paid: 9900, payment_intent: "pi1" }); ok(grants.length === 1 && grants[0].p_images === 50 && row.latest_amount_paid === 9900, "paid: the month's pictures " + JSON.stringify(grants));
SUBS.s1 = sub("s1", { cancel_at_period_end: true }); await send("customer.subscription.updated", { id: "s1" }); ok(row.status === "active" && row.ends_at === day, "cancelled in the portal: the day it ends " + row.ends_at);
SUBS.s1 = sub("s1", { cancel_at: END - 86400 }); await send("customer.subscription.updated", { id: "s1" }); ok(row.ends_at === new Date((END - 86400) * 1000).toISOString(), "cancelled on a day of its own " + row.ends_at);
SUBS.s1 = sub("s1"); await send("customer.subscription.updated", { id: "s1" }); ok(row.ends_at === null, "changed your mind: it renews again");
/* the old one ended, a new one runs, and Stripe says once more that the old one is over */
SUBS.s1 = sub("s1", { status: "canceled" }); await send("customer.subscription.deleted", { id: "s1" }); ok(row.status === "canceled", "it ended");
SUBS.s2 = sub("s2", { items: { data: [{ price: { id: "p2" } }] }, metadata: { user_id: "u1", plan_id: "pro" } }); await send("checkout.session.completed", { mode: "subscription", subscription: "s2", client_reference_id: "u1" }); ok(row.stripe_subscription_id === "s2" && row.plan_id === "pro", "a new one takes its place");
await send("customer.subscription.deleted", { id: "s1" }); ok(row.stripe_subscription_id === "s2" && row.status === "active" && row.plan_id === "pro", "late news about the old one changes nothing " + JSON.stringify(row));
grants = []; await send("invoice.paid", { id: "in0", subscription: "s1", amount_paid: 9900 }); ok(!grants.length && row.stripe_subscription_id === "s2", "nor does its old receipt");
row.status = "withdrawing"; SUBS.s2 = { ...SUBS.s2, status: "active" }; await send("customer.subscription.updated", { id: "s2" }); ok(row.status === "withdrawing", "a withdrawal in progress is left alone");
globalThis.SIGNED = false; ok(await send("invoice.paid", { id: "in9", subscription: "s2" }) === 400, "a message Stripe did not sign is refused");
console.log(`betalning: ${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
"""
with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    (t / "stripe-webhook").mkdir()
    (t / "stripe-webhook/index.ts").write_text((Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT).joinpath("supabase/functions/stripe-webhook/index.ts").read_text(encoding="utf-8"), encoding="utf-8")
    (t / "stripe-webhook/shared.ts").write_text(FAKE, encoding="utf-8")
    (t / "prov.mjs").write_text(CODE, encoding="utf-8")
    r = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", str(t / "prov.mjs"), str(t)], capture_output=True, text=True, timeout=120)
print((r.stdout + r.stderr).strip()[-4000:])
sys.exit(r.returncode)
