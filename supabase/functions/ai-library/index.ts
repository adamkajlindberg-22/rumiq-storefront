// RumIQ Studio: the customer's own AI pictures, kept in the account and shown on every device. See docs/overlamning/studio-server.md 23.
// POST { action: "list" }                 -> { items: [{ id, at, kind, url, before_url, scene, w, h, project, n, ... }], ids }, newest first
// POST { action: "keep", id, meta }       -> { ok: true }   the customer saved this picture: remembered, with a copy of its before picture
// POST { action: "delete", ids: [id] }    -> { ok: true }   the picture, its before picture and the photo that was sent are removed
// POST { action: "clear" }                -> { ok: true }   the same for all of them
// Only pictures the customer has saved are listed. What is remembered lies in generations.edit.lib (no change to the database):
// which project and room it belongs to, its number and its things. Never the words the customer wrote in Skapa fritt.
import { admin, CORS, getUser, json } from "./shared.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, KEY = /^[A-Za-z0-9_-]{1,60}$/, WORD = /^[a-z0-9-]{2,30}$/, HANDLE = /^[a-z0-9-]{2,80}$/;
const LIMIT = 200, HOUR = 3600;
const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : Math.min(hi, Math.max(lo, n)); };
const key = (v: unknown) => (KEY.test(String(v ?? "")) ? String(v) : null), word = (v: unknown) => (WORD.test(String(v ?? "")) ? String(v) : null);
const text = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]+/g, " ").trim().slice(0, n);

function clean(m: any) {
  const items = (Array.isArray(m?.items) ? m.items : []).filter((p: any) => HANDLE.test(String(p?.h))).slice(0, 7).map((p: any) => {
    const o: Record<string, unknown> = { h: String(p.h), v: num(p.v, 0, 250) ?? 0 };
    for (const k of ["x", "y", "w"]) { const n = num(p[k], -50, 200); if (n != null) o[k] = n; }
    if (p.flip === true) o.flip = true;
    return o;
  });
  return { project: key(m?.project), n: num(m?.n, 1, 999) ?? 1, w: num(m?.w, 1, 8000), h: num(m?.h, 1, 8000), items, room_id: key(m?.room_id), type: word(m?.type), map: word(m?.map),
    sample: m?.sample === true, place: word(m?.place), pins: m?.pins === true, from: key(m?.from), name: text(m?.name, 30) || null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const user = await getUser(req);
  if (!user) return json({ error: "not_signed_in" }, 401);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const db = admin(), mine = () => db.from("generations").select("id, mode, created_at, scene, edit, result_path, room_path, guide_path").eq("user_id", user.id);

  if (b?.action === "list") {
    const { data, error } = await mine().eq("status", "done").not("result_path", "is", null).not("edit->lib", "is", null).order("created_at", { ascending: false }).limit(LIMIT);
    if (error) return json({ error: "server_error" }, 500);
    const rows = data || [], paths = rows.flatMap((r: any) => [r.result_path, r.edit.lib.before]).filter(Boolean);
    const { data: signed, error: sErr } = paths.length ? await db.storage.from("results").createSignedUrls(paths, HOUR) : { data: [], error: null };
    if (sErr) return json({ error: "server_error" }, 500);
    const url = new Map((signed || []).filter((s: any) => s.signedUrl).map((s: any) => [s.path, s.signedUrl]));
    const items = rows.map((r: any) => { const { before, items: scene, ...l } = r.edit.lib;
      return { ...l, id: r.id, at: r.created_at, kind: r.mode === "create" ? "create" : "room", scene: scene || [], project: l.project || r.id, url: url.get(r.result_path) || null, before_url: url.get(before) || null };
    }).filter((x: any) => x.url);
    /* ids: all that is kept, also one whose address could not be made just now. Null when the list was cut short, so nothing is taken for removed */
    return json({ items, ids: rows.length === LIMIT ? null : rows.map((r: any) => r.id) });
  }

  if (b?.action === "keep") {
    if (!UUID.test(String(b.id))) return json({ error: "bad_request" }, 400);
    const { data: g, error } = await mine().eq("id", b.id).eq("status", "done").maybeSingle();
    if (error) return json({ error: "server_error" }, 500);
    if (!g || !g.result_path) return json({ error: "not_found" }, 404);
    const old = g.edit?.lib || null, lib: Record<string, unknown> = { ...clean(b.meta), before: old?.before || null };
    /* the photo that was sent is removed after 30 days, so the before picture is kept as a copy of its own */
    if (!lib.before && g.room_path && b.meta?.before !== false) {
      const to = `${user.id}/${g.id}-before.${String(g.room_path).split(".").pop()}`;
      const { error: cErr } = await db.storage.from("rooms").copy(g.room_path, to, { destinationBucket: "results" });
      if (!cErr || /exists|duplicate/i.test(cErr.message || "")) lib.before = to;
    }
    const { error: uErr } = await db.from("generations").update({ edit: { ...(g.edit || {}), lib } }).eq("id", g.id).eq("user_id", user.id);
    return uErr ? json({ error: "server_error" }, 500) : json({ ok: true });
  }

  if (b?.action === "delete" || b?.action === "clear") {
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((x: string) => UUID.test(x)).slice(0, LIMIT);
    if (b.action === "delete" && !ids.length) return json({ error: "bad_request" }, 400);
    let q = mine().eq("status", "done").not("result_path", "is", null);
    if (b.action === "delete") q = q.in("id", ids);
    const { data: rows, error } = await q.limit(1000);
    if (error) return json({ error: "server_error" }, 500);
    const res = (rows || []).flatMap((r: any) => [r.result_path, r.edit?.lib?.before]).filter(Boolean), sent = (rows || []).flatMap((r: any) => [r.room_path, r.guide_path]).filter(Boolean);
    for (const [bucket, paths] of [["results", res], ["rooms", sent]] as [string, string[]][])
      for (let i = 0; i < paths.length; i += 100) { const { error: e } = await db.storage.from(bucket).remove(paths.slice(i, i + 100)); if (e) return json({ error: "server_error" }, 500); }
    /* the row stays: it is the receipt for the picture that was used */
    for (const r of rows || []) { const { lib: _l, ...edit } = r.edit || {}; const { error: e } = await db.from("generations").update({ result_path: null, room_path: null, guide_path: null, edit: Object.keys(edit).length ? edit : null }).eq("id", r.id).eq("user_id", user.id); if (e) return json({ error: "server_error" }, 500); }
    return json({ ok: true });
  }
  return json({ error: "bad_request" }, 400);
});
