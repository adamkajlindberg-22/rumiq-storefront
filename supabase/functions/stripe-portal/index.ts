// RumIQ Studio Plus: open Stripe's customer portal (change card, see receipts, cancel). POST -> { url }
import { admin, CORS, env, getUser, json, siteUrl, stripe } from "./shared.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const user = await getUser(req);
  if (!user) return json({ error: "not_signed_in" }, 401);
  if (!env("STRIPE_SECRET_KEY")) return json({ error: "not_configured" }, 503);
  const { data: sub } = await admin().from("subscriptions").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (!sub?.stripe_customer_id) return json({ error: "no_subscription" }, 404);
  try {
    const site = siteUrl() || new URL(req.headers.get("origin") || "https://rumiq.se").origin;
    const s = await stripe("POST", "billing_portal/sessions", { customer: sub.stripe_customer_id, return_url: `${site}/#konto` });
    return json({ url: s.url });
  } catch (e) { console.error(e); return json({ error: "stripe_failed" }, 502); }
});
