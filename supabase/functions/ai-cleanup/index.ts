// RumIQ Studio: daily cleanup. Deletes room photos older than the retention period and the pictures of deleted accounts.
// Started every night by the database (supabase/migrations/20261223_radera_foton.sql). The key that proves it is the database
// is made there and kept in the vault, so nobody has to copy it. See docs/overlamning/studio-server.md 21.
import { admin, json, safeEqual } from "./shared.ts";

Deno.serve(async (req) => {
  const db = admin();
  const { data: secret } = await db.rpc("ai_cleanup_key");
  if (!secret) return json({ error: "not_configured" }, 503);
  if (!safeEqual(req.headers.get("Authorization") || "", `Bearer ${secret}`)) return json({ error: "forbidden" }, 403);
  await db.rpc("ai__reap", { p_user: null }); // fail and refund generations stuck for more than 5 minutes
  const { data, error } = await db.rpc("ai_cleanup_paths");
  if (error) return json({ error: "server_error" }, 500);
  let removed = 0, failed = 0;
  for (const bucket of ["rooms", "results"]) {
    const paths = (data || []).filter((r: any) => r.bucket === bucket).map((r: any) => r.name);
    for (let i = 0; i < paths.length; i += 100) {
      const part = paths.slice(i, i + 100), { error: e } = await db.storage.from(bucket).remove(part);
      if (e) failed += part.length; else removed += part.length;
    }
  }
  return json({ removed, failed }, failed ? 500 : 200);
});
