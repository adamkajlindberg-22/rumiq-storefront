// RumIQ: mails those who asked to be told when a sold out thing is back. PREPARED, NOT DEPLOYED (docs/overlamning/studio-server.md 26).
// Started every morning by the database (supabase/migrations/20261230_lager.sql) with the key from the vault, like ai-cleanup.
// Needs SHOPIFY_STORE, SHOPIFY_STOREFRONT_TOKEN, RESEND_API_KEY, INBOX_FROM, INBOX_TO and SITE_URL.
import { admin, env, json, safeEqual, siteUrl } from "./shared.ts";
import { send } from "./brev.ts";
import { run, slug, type Thing, type Wish } from "./lager.ts";

const Q = `query Lager($q: String!, $sprak: LanguageCode) @inContext(country: SE, language: $sprak) { products(first: 25, query: $q) { nodes { handle title availableForSale priceRange { minVariantPrice { amount } } variants(first: 100) { nodes { id title availableForSale price { amount } } } } } }`;
type Node = { handle: string; title: string; availableForSale: boolean; priceRange: { minVariantPrice: { amount: string } }; variants: { nodes: { id: string; title: string; availableForSale: boolean; price: { amount: string } }[] } };

async function things(handles: string[], lang: string) {
  const store = env("SHOPIFY_STORE").replace(/^https?:\/\//, "").replace(/\/.*$/, ""), out: Record<string, Thing | null> = {};
  const kr = (x: string) => `${Math.round(+x).toLocaleString(lang === "en" ? "en-GB" : "sv-SE")} kr`;
  const ask = async (part: string[], sprak: string): Promise<Node[]> => {
    const r = await fetch(`https://${store}/api/${env("SHOPIFY_API_VERSION") || "2026-10"}/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": env("SHOPIFY_STOREFRONT_TOKEN") },
      body: JSON.stringify({ query: Q, variables: { q: part.map((h) => `handle:${h}`).join(" OR "), sprak } }), signal: AbortSignal.timeout(15000) });
    const j = await r.json(); if (!r.ok || j.errors) throw new Error("shopify " + r.status);
    return (j.data.products.nodes as Node[]).filter((n) => part.includes(n.handle));
  };
  for (let i = 0; i < handles.length; i += 25) {
    /* the site names the variants after their Swedish titles; the mail is written with the customer's */
    const part = handles.slice(i, i + 25), sv = await ask(part, "SV"), own = lang === "en" ? await ask(part, "EN") : sv;
    for (const n of sv) {
      const mine = own.find((x) => x.handle === n.handle) || n, named = new Map(mine.variants.nodes.map((v) => [v.id, v.title]));
      out[n.handle] = { title: mine.title, open: n.availableForSale, price: kr(n.priceRange.minVariantPrice.amount),
        variants: n.variants.nodes.length > 1 ? Object.fromEntries(n.variants.nodes.map((v) => [slug(v.title), { title: named.get(v.id) || v.title, open: v.availableForSale, price: kr(v.price.amount) }])) : {} };
    }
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
