// Shared helpers for RumIQ Studio Edge Functions. Copied next to each function at deploy time as ./shared.ts.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": Deno.env.get("SITE_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

export const env = (k: string) => Deno.env.get(k) || "";
export const siteUrl = () => (env("SITE_URL") || "").replace(/\/$/, "");

export const admin = (): SupabaseClient =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

/** The signed-in customer, from the request's bearer token. */
export async function getUser(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const c = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data, error } = await c.auth.getUser();
  if (error || !data.user) return null;
  /* signed in on the site with Firebase (firebase-login): the account's own e-mail is an internal address; receipts go
     to the customer's real one, kept by the server in app_metadata */
  const u = data.user;
  return u.email && u.email.endsWith("@" + BRIDGE_DOMAIN) ? { ...u, email: (u.app_metadata?.real_email as string) || undefined } : u;
}

/* one sign-in (founder 3 dec): a customer who signs in with Firebase gets an account on this server with an internal
   address made from the Firebase user id. Never shown to anyone, never e-mailed. */
export const BRIDGE_DOMAIN = "konto.rumiq.invalid";
export async function bridgeEmail(uid: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("rumiq-firebase:" + uid)));
  return "fb-" + [...h].slice(0, 20).map((x) => x.toString(16).padStart(2, "0")).join("") + "@" + BRIDGE_DOMAIN;
}

/** Postgres raises plain codes (no_credits, daily_cap ...); turn them into HTTP answers. */
export function dbError(message: string) {
  const code = (message || "").trim();
  const map: Record<string, number> = { no_consent: 403, free_play_locked: 403, create_locked: 403, daily_cap: 429, free_cap: 429, no_credits: 402, global_cap: 503, too_many_products: 400, empty_scene: 400, not_found: 404, already_refunded: 409, quality_limit: 429 };
  return json({ error: map[code] ? code : "server_error" }, map[code] || 500);
}

/** Minimal Stripe REST client (form-encoded, nested keys). */
export async function stripe(method: string, path: string, params?: Record<string, unknown>, idempotencyKey?: string) {
  const key = env("STRIPE_SECRET_KEY");
  if (!key) throw new Error("not_configured");
  const body = new URLSearchParams();
  const add = (k: string, v: unknown) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x, i) => add(`${k}[${i}]`, x));
    else if (typeof v === "object") Object.entries(v as Record<string, unknown>).forEach(([kk, vv]) => add(`${k}[${kk}]`, vv));
    else body.append(k, String(v));
  };
  Object.entries(params || {}).forEach(([k, v]) => add(k, v));
  const isGet = method === "GET";
  const url = `https://api.stripe.com/v1/${path}${isGet && params ? "?" + body.toString() : ""}`;
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) }, body: isGet ? undefined : body });
  const data = await r.json();
  if (!r.ok) throw new Error(`stripe ${r.status}: ${data?.error?.message || "error"}`);
  return data;
}

/** Period start/end live on the subscription (older API) or on its items (newer API). */
export function subPeriod(sub: any) {
  const it = sub?.items?.data?.[0] || {};
  const s = sub.current_period_start ?? it.current_period_start, e = sub.current_period_end ?? it.current_period_end;
  return { start: s ? new Date(s * 1000).toISOString() : null, end: e ? new Date(e * 1000).toISOString() : null };
}

/** Stripe webhook signature (v1 = HMAC-SHA256 of "t.payload"), 5 minute tolerance, constant-time compare. */
export async function verifyStripeSignature(raw: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = parts.t, v1s = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !v1s.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`)));
  const hex = [...sig].map((x) => x.toString(16).padStart(2, "0")).join("");
  return v1s.some((v) => v.length === hex.length && [...v].reduce((d, c, i) => d | (c.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}

/** Constant-time string compare (secrets). */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
