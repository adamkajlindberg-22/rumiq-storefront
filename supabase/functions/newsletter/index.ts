// RumIQ: newsletter sign-ups to Shopify, with the customer's own yes (founder 19 dec). PREPARED, NOT DEPLOYED.
// The founder decides on deploy and puts SHOPIFY_STORE and SHOPIFY_ADMIN_TOKEN in Supabase. See docs/overlamning/studio-server.md 19.
// POST { email, list?, lang?, style?, action?: "subscribe" | "unsubscribe" } -> { ok: true, shopify: boolean } | { error }
// subscribe: anyone (the footer form, the account box). The address is kept in the waitlist table as before and, when Shopify is
//   connected, the customer is created or updated in Shopify with e-mail marketing SUBSCRIBED (single opt-in) and tags
//   (rumiq-nyhetsbrev, the list, the Svep style), so Shopify Messaging can send to them.
// unsubscribe: only the signed-in customer, for their own address (Min profil > Inställningar). Every Shopify mail also has its own link.
import { CORS, admin, env, getUser, json } from "./shared.ts";

const API = env("SHOPIFY_API_VERSION") || "2026-10";
const PER_HOUR = Number(env("NEWS_PER_HOUR") || 8);
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LISTS = new Set(["Nyhetsbrev", "Väntelista", "Konto", "Presentkort"]);
const STYLES = /^[a-zåäö-]{2,24}$/;

/* best effort in memory, like stylist-chat: a restarted instance forgets; the waitlist table keeps the real record */
const seen = new Map<string, number[]>();
function allowed(ip: string) {
  const now = Date.now(), t = (seen.get(ip) || []).filter((x) => now - x < 3_600_000);
  if (t.length >= PER_HOUR) return false;
  t.push(now); seen.set(ip, t); return true;
}

async function shopify(query: string, variables: Record<string, unknown>) {
  const store = env("SHOPIFY_STORE").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const r = await fetch(`https://${store}/admin/api/${API}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": env("SHOPIFY_ADMIN_TOKEN") },
    body: JSON.stringify({ query, variables }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body.errors) throw new Error("shopify_" + r.status);
  return body.data;
}

const FIND = `query Find($q: String!) { customers(first: 1, query: $q) { nodes { id } } }`;
const CREATE = `mutation Create($input: CustomerInput!) { customerCreate(input: $input) { customer { id } userErrors { field message } } }`;
const CONSENT = `mutation Consent($input: CustomerEmailMarketingConsentUpdateInput!) {
  customerEmailMarketingConsentUpdate(input: $input) { customer { id } userErrors { field message } } }`;
const TAGS = `mutation Tags($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { field message } } }`;

async function toShopify(email: string, on: boolean, tags: string[], lang: string) {
  /* no consentUpdatedAt: Shopify then records the time of this request, which can never be in the future */
  const consent = { marketingState: on ? "SUBSCRIBED" : "UNSUBSCRIBED", marketingOptInLevel: "SINGLE_OPT_IN" };
  const found = await shopify(FIND, { q: `email:"${email.replace(/"/g, "")}"` });
  const id = found?.customers?.nodes?.[0]?.id as string | undefined;
  if (!id) {
    if (!on) return;
    const c = await shopify(CREATE, { input: { email, emailMarketingConsent: consent, tags, locale: lang === "en" ? "en" : "sv" } });
    const err = c?.customerCreate?.userErrors?.[0];
    if (err) throw new Error("shopify_create");
    return;
  }
  const u = await shopify(CONSENT, { input: { customerId: id, emailMarketingConsent: consent } });
  if (u?.customerEmailMarketingConsentUpdate?.userErrors?.[0]) throw new Error("shopify_consent");
  if (on && tags.length) await shopify(TAGS, { id, tags });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  if (!allowed(ip)) return json({ error: "rate_limited" }, 429);

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const action = b.action === "unsubscribe" ? "unsubscribe" : "subscribe";
  const lang = b.lang === "en" ? "en" : "sv";
  const list = LISTS.has(String(b.list)) ? String(b.list) : "Nyhetsbrev";
  const style = typeof b.style === "string" && STYLES.test(b.style) ? b.style : "";

  let email = String(b.email || "").trim().toLowerCase().slice(0, 254);
  if (action === "unsubscribe") {
    /* nobody can take someone else off the list: the address comes from the sign-in, not from the request */
    const user = await getUser(req);
    if (!user || !user.email) return json({ error: "sign_in" }, 401);
    email = user.email.toLowerCase();
  }
  if (!MAIL.test(email)) return json({ error: "email" }, 400);

  if (action === "subscribe") {
    const { error } = await admin().from("waitlist").insert({ email, list, note: style ? "stil:" + style : null, lang, consent: true });
    if (error && error.code !== "23505") return json({ error: "store" }, 500);
  }

  const connected = !!(env("SHOPIFY_STORE") && env("SHOPIFY_ADMIN_TOKEN"));
  if (connected) {
    const tags = ["rumiq-nyhetsbrev", "lista:" + list.toLowerCase(), ...(style ? ["stil:" + style] : [])];
    try { await toShopify(email, action === "subscribe", tags, lang); }
    catch (e) {
      /* the address is already kept in waitlist; the founder can import it to Shopify later, so the customer still gets a yes */
      console.error("newsletter shopify", (e as Error).message);
      return json({ ok: true, shopify: false });
    }
  }
  return json({ ok: true, shopify: connected });
});
