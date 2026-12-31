// RumIQ Studio Plus and Studio Pro: Stripe webhook. Verifies the signature, keeps public.subscriptions in step and
// grants the plan's images once per paid invoice (ai_grant_plan is idempotent on the invoice id).
import { admin, env, json, stripe, subPeriod, verifyStripeSignature } from "./shared.ts";

/* Which plan a Stripe subscription is: by the price it is paying for (also right after a change of plan in Stripe's
   portal), else by what the checkout wrote on it, else Studio Plus (the only plan before 10 dec 2026). */
async function planOf(db: any, sub: any) {
  const cols = "id,monthly_images,unlimited";
  const price = sub?.items?.data?.[0]?.price?.id;
  if (price) { const { data } = await db.from("plans").select(cols).eq("stripe_price_id", price).maybeSingle(); if (data) return data; }
  const want = sub?.metadata?.plan_id;
  if (want && want !== "free") { const { data } = await db.from("plans").select(cols).eq("id", want).maybeSingle(); if (data) return data; }
  const { data } = await db.from("plans").select(cols).eq("id", "plus").maybeSingle();
  return data || { id: "plus", monthly_images: 50, unlimited: false };
}

async function saveSub(db: any, sub: any, userId?: string | null) {
  const { data: row } = await db.from("subscriptions").select("user_id,status,stripe_subscription_id").or(`stripe_subscription_id.eq.${sub.id},stripe_customer_id.eq.${sub.customer}`).limit(1).maybeSingle();
  const uid = userId || sub.metadata?.user_id || row?.user_id;
  if (!uid) return null;
  // News about an older subscription (it ended, and Stripe says so late or again) never writes over the one that runs now.
  const live = (s?: string | null) => ["active", "trialing", "past_due"].includes(s || "");
  if (row?.stripe_subscription_id && row.stripe_subscription_id !== sub.id && live(row.status) && !live(sub.status)) return null;
  const p = subPeriod(sub), plan = await planOf(db, sub);
  // A withdrawal in progress owns the row until Stripe reports the subscription as cancelled.
  if (row?.status === "withdrawing" && sub.status !== "canceled") return { uid, plan };
  await db.from("subscriptions").upsert({
    user_id: uid, stripe_customer_id: sub.customer, stripe_subscription_id: sub.id, plan_id: plan.id, status: sub.status,
    started_at: sub.start_date ? new Date(sub.start_date * 1000).toISOString() : null,
    current_period_start: p.start, current_period_end: p.end,
    // Cancelled in Stripe's portal: it stays "active" until the period is over, and this is the day it ends. null = it renews.
    ends_at: sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString() : sub.cancel_at_period_end ? p.end : null, updated_at: new Date().toISOString(),
  });
  return { uid, plan };
}

Deno.serve(async (req) => {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret || !env("STRIPE_SECRET_KEY")) return json({ error: "not_configured" }, 503);
  const raw = await req.text();
  if (!(await verifyStripeSignature(raw, req.headers.get("stripe-signature") || "", secret))) return json({ error: "bad_signature" }, 400);
  const ev = JSON.parse(raw), o = ev.data?.object || {}, db = admin();
  try {
    if (ev.type === "checkout.session.completed" && o.mode === "subscription" && o.subscription) {
      await saveSub(db, await stripe("GET", `subscriptions/${o.subscription}`), o.client_reference_id);
    } else if (ev.type === "invoice.paid") {
      const subId = o.subscription || o.parent?.subscription_details?.subscription;
      if (subId) {
        const sub = await stripe("GET", `subscriptions/${subId}`);
        const saved = await saveSub(db, sub);
        if (saved) {
          let pi = o.payment_intent || null;
          if (!pi) { try { const ip = await stripe("GET", "invoice_payments", { invoice: o.id, limit: 1 }); pi = ip.data?.[0]?.payment?.payment_intent || null; } catch { /* older API */ } }
          await db.from("subscriptions").update({ latest_payment_intent: pi, latest_amount_paid: o.amount_paid ?? null }).eq("user_id", saved.uid);
          // A plan without a count (Studio Pro) has nothing to grant: the server lets its pictures through as they are made.
          if (!saved.plan.unlimited && saved.plan.monthly_images > 0) await db.rpc("ai_grant_plan", { p_user: saved.uid, p_ref: o.id, p_images: saved.plan.monthly_images, p_expires: subPeriod(sub).end });
        }
      }
    } else if (ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
      // Events can arrive out of order: always store Stripe's current state, not the event payload.
      await saveSub(db, await stripe("GET", `subscriptions/${o.id}`));
    }
    return json({ received: true });
  } catch (e) { console.error(e); return json({ error: "handler_failed" }, 500); }
});
