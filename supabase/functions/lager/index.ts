// RumIQ: mails those who asked to be told when a sold out thing is back. PREPARED, NOT DEPLOYED (docs/overlamning/studio-server.md 26).
// Started every morning by the database (supabase/migrations/20261230_lager.sql) with the key from the vault, like ai-cleanup.
// Needs SHOPIFY_STORE, SHOPIFY_STOREFRONT_TOKEN, RESEND_API_KEY, INBOX_FROM, INBOX_TO and SITE_URL.
import { admin, env, json, safeEqual, siteUrl } from "./shared.ts";
import { send } from "./brev.ts";
import { run, type Thing, type Wish } from "./lager.ts";

const Q = `query Lager($q: String!, $sprak: LanguageCode) @inContext(country: SE, language: $sprak) { products(first: 50, query: $q) { nodes { handle title availableForSale priceRange { minVariantPrice { amount } } } } }`;

async function things(handles: string[], lang: string) {
  const store = env("SHOPIFY_STORE").replace(/^https?:\/\//, "").replace(/\/.*$/, ""), out: Record<string, Thing | null> = {};
  for (let i = 0; i < handles.length; i += 50) {
    const part = handles.slice(i, i + 50);
    const r = await fetch(`https://${store}/api/${env("SHOPIFY_API_VERSION") || "2026-10"}/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": env("SHOPIFY_STOREFRONT_TOKEN") },
      body: JSON.stringify({ query: Q, variables: { q: part.map((h) => `handle:${h}`).join(" OR "), sprak: lang === "en" ? "EN" : "SV" } }), signal: AbortSignal.timeout(15000) });
    const j = await r.json(); if (!r.ok || j.errors) throw new Error("shopify " + r.status);
    for (const n of j.data.products.nodes) if (part.includes(n.handle)) out[n.handle] = { title: n.title, open: n.availableForSale, price: `${Math.round(+n.priceRange.minVariantPrice.amount).toLocaleString(lang === "en" ? "en-GB" : "sv-SE")} kr` };
  }
  return out;
}

Deno.serve(async (req) => {
  const db = admin(), { data: secret } = await db.rpc("ai_cleanup_key");
  if (!secret) return json({ error: "not_configured" }, 503);
  if (!safeEqual(req.headers.get("Authorization") || "", `Bearer ${secret}`)) return json({ error: "forbidden" }, 403);
  if (!env("SHOPIFY_STORE") || !env("SHOPIFY_STOREFRONT_TOKEN") || !env("RESEND_API_KEY") || !siteUrl()) return json({ error: "not_configured" }, 503);
  try {
    return json(await run({
      wishes: async () => { const { data, error } = await db.from("waitlist").select("id, email, list, lang, created_at").like("list", "Produkt: %").order("created_at").limit(1000); if (error) throw new Error("read"); return (data || []) as Wish[]; },
      things, mail: (m) => send(m, env("RESEND_API_KEY"), env("INBOX_FROM")),
      done: async (ids) => { const { error } = await db.from("waitlist").delete().in("id", ids); if (error) throw new Error("remove"); },
      site: siteUrl(), inbox: env("INBOX_TO"), now: () => new Date(),
    }));
  } catch (e) { console.error("lager", (e as Error).message); return json({ error: "server_error" }, 500); }
});
