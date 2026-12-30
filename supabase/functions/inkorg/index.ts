// RumIQ: the inbox (founder 29 dec: everything ready for real customers). PREPARED, NOT DEPLOYED.
// The founder decides on deploy. Needs supabase/migrations/20261230_inkorg.sql, and for e-mail RESEND_API_KEY, INBOX_TO and INBOX_FROM
// in Supabase. See docs/overlamning/studio-server.md 25. verify_jwt off: withdrawals must be possible without signing in.
// POST { kind, lang, ... } -> { ok: true, mailed: boolean } | { error }
import { CORS, admin, env, json } from "./shared.ts";
import { handle, type Deps } from "./inkorg.ts";

const PER_HOUR = Number(env("INBOX_PER_HOUR") || 20);
const MAX_BODY = 20_000;

/* best effort in memory, like newsletter: a restarted instance forgets. The day's total is counted in the database */
const seen = new Map<string, number[]>();
function allowed(ip: string) {
  const now = Date.now(), t = (seen.get(ip) || []).filter((x) => now - x < 3_600_000);
  if (t.length >= PER_HOUR) return false;
  t.push(now); seen.set(ip, t);
  if (seen.size > 5000) seen.delete(seen.keys().next().value as string);
  return true;
}

const deps: Deps = {
  keep: async (row) => { const { data, error } = await admin().from("inbox").insert(row).select("id").single(); if (error) throw new Error("store"); return String(data.id); },
  vote: async (voter, votes) => { const { error } = await admin().from("votes").upsert({ voter, votes, updated_at: new Date().toISOString() }); if (error) throw new Error("store"); },
  today: async () => { const { count } = await admin().from("inbox").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 864e5).toISOString()); return count || 0; },
  mark: async (id) => { await admin().from("inbox").update({ mailed_at: new Date().toISOString() }).eq("id", id); },
  mail: async (m) => {
    const key = env("RESEND_API_KEY"), from = env("INBOX_FROM");
    if (!key || !from || !m.to) return false;
    try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [m.to], reply_to: m.replyTo || undefined, subject: m.subject, text: m.text, html: m.html }), signal: AbortSignal.timeout(8000) });
      if (!r.ok) console.error("inkorg mail", r.status);
      return r.ok;
    } catch (e) { console.error("inkorg mail", (e as Error).name); return false; }
  },
  inbox: env("INBOX_TO"),
  now: () => new Date(),
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "too_long" }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400); }
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  if (!allowed(ip)) return json({ error: "rate_limited" }, 429);
  try { const r = await handle(body, deps); return json(r.body, r.status); }
  catch (e) { console.error("inkorg", (e as Error).message); return json({ error: "server_error" }, 500); }
});
