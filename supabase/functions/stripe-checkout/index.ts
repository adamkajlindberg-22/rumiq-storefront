// RumIQ Studio Plus and Studio Pro: start a Stripe Checkout for the subscription.
// POST { consent: true, plan?: "plus" | "pro" }  (the customer ticked "starta direkt" on the site) -> { url }
import { admin, CORS, env, getUser, json, siteUrl, stripe } from "./shared.ts";

/* The plan's price in Stripe. A plan without one gets it made here, once, from the plan's own name and price
   (found again by its lookup key), so a new plan needs no hand work in Stripe. */
async function priceFor(db: any, plan: any) {
  if (plan.stripe_price_id) return plan.stripe_price_id as string;
  const key = `rumiq_${plan.id}_monthly_${plan.price_sek}`;
  const have = await stripe("GET", "prices", { lookup_keys: [key], active: true, limit: 1 });
  let id = have.data?.[0]?.id as string | undefined;
  if (!id) {
    const p = await stripe("POST", "prices", {
      currency: "sek", unit_amount: plan.price_sek * 100, recurring: { interval: "month" }, tax_behavior: "inclusive",
      lookup_key: key, product_data: { name: plan.name }, metadata: { plan_id: plan.id },
    }, `price-${key}`);
    id = p.id as string;
  }
  await db.from("plans").update({ stripe_price_id: id }).eq("id", plan.id).is("stripe_price_id", null);
  return id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const user = await getUser(req);
  if (!user) return json({ error: "not_signed_in" }, 401);
  if (!env("STRIPE_SECRET_KEY")) return json({ error: "not_configured" }, 503);
  let b: any = {}; try { b = await req.json(); } catch { /* empty body */ }
  if (b.consent !== true) return json({ error: "consent_required" }, 400);
  const db = admin();
  const want = typeof b.plan === "string" && /^[a-z]{2,20}$/.test(b.plan) ? b.plan : "plus";
  const { data: plan } = await db.from("plans").select("*").eq("id", want).maybeSingle();
  if (!plan || !(plan.price_sek > 0)) return json({ error: "not_configured" }, 503);
  const { data: sub } = await db.from("subscriptions").select("*").eq("user_id", user.id).maybeSingle();
  if (sub && ["active", "trialing", "past_due"].includes(sub.status) && sub.current_period_end && new Date(sub.current_period_end) > new Date()) return json({ error: "already_subscribed" }, 409);
  try {
    let customer = sub?.stripe_customer_id;
    if (!customer) {
      const c = await stripe("POST", "customers", { email: user.email, metadata: { user_id: user.id } });
      customer = c.id;
      await db.from("subscriptions").upsert({ user_id: user.id, stripe_customer_id: customer, updated_at: new Date().toISOString() });
    }
    // Never open a second paid subscription: check Stripe itself, not only our table.
    const open = await stripe("GET", "subscriptions", { customer, status: "all", limit: 10 });
    if ((open.data || []).some((x: any) => ["active", "trialing", "past_due", "incomplete", "unpaid"].includes(x.status))) return json({ error: "already_subscribed" }, 409);
    const price = await priceFor(db, plan);
    const site = siteUrl() || new URL(req.headers.get("origin") || "https://rumiq.se").origin;
    const consentAt = new Date().toISOString();
    const s = await stripe("POST", "checkout/sessions", {
      mode: "subscription", customer, client_reference_id: user.id, locale: "sv",
      line_items: [{ price, quantity: 1 }],
      success_url: `${site}/#studio-plus-tack`, cancel_url: `${site}/#studio-plus`,
      allow_promotion_codes: true,
      subscription_data: { metadata: { user_id: user.id, plan_id: plan.id, immediate_start_consent_at: consentAt } },
      metadata: { user_id: user.id, plan_id: plan.id, immediate_start_consent_at: consentAt },
      custom_text: { submit: { message: `${plan.name} startar direkt. Ångrar du dig inom 14 dagar får du tillbaka betalningen minus den del du använt. Du kan säga upp när du vill.` } },
      ...(env("STRIPE_AUTOMATIC_TAX") === "1" ? { automatic_tax: { enabled: true } } : {}),
    });
    return json({ url: s.url });
  } catch (e) { console.error(e); return json({ error: "stripe_failed" }, 502); }
});
