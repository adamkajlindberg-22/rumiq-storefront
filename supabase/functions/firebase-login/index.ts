// RumIQ: one sign-in (founder 3 dec: "kunderna ska endast behöva logga in hos oss").
// The customer signs in once, on the site (Firebase: Google, Apple or e-mail). This function turns that sign-in into a
// session on the AI server (Supabase), invisibly, so the AI pictures, the credits and Studio Plus use the same account.
// POST { id_token } (the Firebase ID token) -> { access_token, refresh_token, expires_at } | { error }
// Deploy with verify_jwt false: the caller has no Supabase login yet; the Firebase token is checked here instead.
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
import { createClient } from "npm:@supabase/supabase-js@2";
import { admin, bridgeEmail, CORS, env, json } from "./shared.ts";

/* the Firebase project's public id (config.js auth.firebase.projectId); not a secret */
const PROJECT = env("FIREBASE_PROJECT_ID") || "rumiq-42876";
/* Google's public keys for Firebase ID tokens (cached by jose) */
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const token = String(b?.id_token || "");
  if (!token || token.length > 4096) return json({ error: "not_signed_in" }, 401);

  /* 1. a real, unexpired sign-in from our own Firebase project */
  let claims: Record<string, unknown>;
  try {
    ({ payload: claims } = await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${PROJECT}`, audience: PROJECT, algorithms: ["RS256"] }));
  } catch { return json({ error: "not_signed_in" }, 401); }
  const uid = String(claims.sub || "");
  if (!uid || uid.length > 128) return json({ error: "not_signed_in" }, 401);

  /* 2. the customer's account on the AI server: keyed on the Firebase user id, never on the e-mail (an e-mail can change,
     and an unverified one must never open someone else's account). The real e-mail is kept in app_metadata, which only
     the server can write, for receipts (Stripe). */
  const email = await bridgeEmail(uid);
  const app = { provider: "firebase", firebase_uid: uid, real_email: typeof claims.email === "string" ? claims.email.slice(0, 200) : null };
  const db = admin();
  const { error: cErr } = await db.auth.admin.createUser({ email, email_confirm: true, app_metadata: app });
  if (cErr && !/already|exists|registered/i.test(cErr.message || "")) { console.error("createUser", cErr.message); return json({ error: "server_error" }, 500); }

  /* 3. a session for that account, made here and handed to the site (nothing is e-mailed) */
  const { data: link, error: lErr } = await db.auth.admin.generateLink({ type: "magiclink", email });
  const hash = link?.properties?.hashed_token;
  if (lErr || !hash) { console.error("generateLink", lErr?.message); return json({ error: "server_error" }, 500); }
  const old = link.user?.app_metadata || {};
  if (link.user && (old.firebase_uid !== uid || old.real_email !== app.real_email)) await db.auth.admin.updateUserById(link.user.id, { app_metadata: app });
  const anon = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: v, error: vErr } = await anon.auth.verifyOtp({ type: "magiclink", token_hash: hash });
  if (vErr || !v?.session) { console.error("verifyOtp", vErr?.message); return json({ error: "server_error" }, 500); }
  return json({ access_token: v.session.access_token, refresh_token: v.session.refresh_token, expires_at: v.session.expires_at });
});
