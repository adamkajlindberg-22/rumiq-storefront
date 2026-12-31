// RumIQ Studio Plus: withdrawal within 14 days. Cancels at once and refunds the price minus the share used.
// POST { confirm: true } -> { refund_ore }
import { admin, CORS, env, getUser, json, stripe } from "./shared.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const user = await getUser(req);
  if (!user) return json({ error: "not_signed_in" }, 401);
  if (!env("STRIPE_SECRET_KEY")) return json({ error: "not_configured" }, 503);
  let b: any = {}; try { b = await req.json(); } catch { /* empty */ }
  const db = admin();
  if (b.confirm !== true) {
    const { data: q, error } = await db.rpc("ai_withdraw_quote", { p_user: user.id });
    if (error) return json({ error: "server_error" }, 500);
    if (!q?.eligible) return json({ error: "not_eligible" }, 409);
    return json({ quote: q });
  }
  // Freezes the quote and marks the subscription 'withdrawing' under a lock; a retry gets the same quote.
  const { data: q, error } = await db.rpc("ai_withdraw_begin", { p_user: user.id });
  if (error) return json({ error: (error.message || "").trim() === "not_eligible" ? "not_eligible" : "server_error" }, 409);
  try {
    const key = `w-${q.subscription || user.id}`;
    if (q.refund_ore > 0) {
      if (!q.payment_intent) return json({ error: "no_payment_found" }, 409);
      /* the same key stops a second refund for a day at Stripe; after that we look ourselves */
      const before = await stripe("GET", "refunds", { payment_intent: q.payment_intent, limit: 20 });
      if (!(before?.data || []).some((r: any) => r.metadata?.kind === "withdrawal" && !/failed|canceled/.test(r.status || ""))) await stripe("POST", "refunds", { payment_intent: q.payment_intent, amount: q.refund_ore, reason: "requested_by_customer", metadata: { user_id: user.id, kind: "withdrawal", used: q.used } }, key + "-refund");
    }
    /* already over at Stripe (an earlier try got that far): carry on and finish here */
    if (q.subscription) await stripe("DELETE", `subscriptions/${q.subscription}`, { prorate: false }, key + "-cancel").catch((e) => { if (!/^stripe 404/.test(e.message || "")) throw e; });
    await db.rpc("ai_withdraw_apply", { p_user: user.id, p_ref: `w-${q.subscription || user.id}` });
    return json({ refund_ore: q.refund_ore, used: q.used });
  } catch (e) { console.error(e); return json({ error: "stripe_failed" }, 502); }
});
