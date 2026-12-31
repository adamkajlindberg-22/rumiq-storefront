# RumIQ Studio: server proposal for the AI picture (not deployed)

Agent: studio-ai, 2026-11-25. Branch `studio-ai` (worktree /home/claude/wt7/ai).

The repository has no `supabase/functions/` folder, so the proposal and its code are here. **Nothing below has
been deployed and the database has not been changed.** The deployed function `generate` (version 2) and the
database were only read (Supabase tools, project `viiqzkuwmhnnhtlcwlpi`). The founder decides.

## 1. What runs today (read on 2026-11-25)

- `generate` v2 (verify_jwt on): validates idem/mode/scene/edit/room/guide, reads `app_settings` (`fal_model` =
  `fal-ai/nano-banana-2/edit`, `est_cost_usd` 0.05), calls `ai_reserve` (atomic: consent, max 6 products, plan,
  daily cap, monthly USD cap, takes one credit), uploads room + guide to the private `rooms` bucket, calls fal once
  with the room, the guide and the product cut-outs, stores the result as `results/{user}/{gen}.jpg`, `ai_finish`,
  returns `{ id, url }` with a 7-day signed URL. Any failure: `ai_fail` (refunds the credit).
- It does **not** ask for any aspect ratio (fal's default for nano-banana-2 is `aspect_ratio: "auto"`), does no
  quality check, never retries, and does not keep the before picture (`rooms` is cleaned after 30 days by
  `ai-cleanup` / `ai_cleanup_paths`).
- Limits live in `plans` (free: 5/month, daily 5; plus: 99 kr, 100/month, daily 30, free_play) and
  `app_settings` (max_products 6, quality_refunds_per_month 3, monthly_cap_usd 190). `credit_ledger.reason` already
  allows `purchase_bonus`, but no function grants it (see section 5).
- Storage: buckets `rooms` and `results`, both private, no storage RLS policies (only the service role reads them).

## 2. What the client (branch studio-ai) already does, so the server can rely on it

- Sends `size: { w, h }` (the room photo's pixel size) and `v` (colour index) per scene item, and `parent` (the
  generation id of the room's first picture, when there is one).
- Sends `Accept: application/x-ndjson, application/json`. If the answer is `application/x-ndjson`, each line is
  JSON: `{ "stage": "started" }`, `{ "stage": "retry" }` (the client shows "Vi gör ett nytt försök…"), and the last
  line is the normal answer `{ id, url, retried }` or `{ error }`. A plain JSON answer still works (no live step).
- Draws whatever comes back at the room photo's aspect ratio (centre crop, never stretched), so a small mismatch is
  safe; a large one would crop products, which is why the server should ask for the right shape.
- Keeps every picture and its before picture on the device (IndexedDB). With `RQ_CONFIG.studio.serverLibrary =
  true` (config.js) and a real account, "Mina rumsbilder" lists from the function `ai-library` below instead, and
  the consent text says the before picture is kept in the account.

## 3. The change to `generate`

1. **Shape.** Read the room photo's real size from its JPEG/PNG header (fallback: `size` from the client), pick the
   nearest ratio fal supports (`21:9 16:9 3:2 4:3 5:4 1:1 4:5 3:4 2:3 9:16`) and send it as `aspect_ratio`.
   fal documents `aspect_ratio` for nano-banana-2 text-to-image; **confirm on fal's page for
   `fal-ai/nano-banana-2/edit` that the edit endpoint takes the same parameter** before deploying (if not, keep
   `"auto"`: the client crop still guarantees no stretching).
2. **One automatic quality check** (cheap, about 0.3 s, on 128 px thumbnails decoded with `imagescript`):
   - not empty: at least 15 kB, a real JPEG/PNG/WebP, long side at least 640 px;
   - shape: aspect within 12 % of the room photo's;
   - not the input returned unchanged: the result differs from the room photo (mean difference > 2 %);
   - products present: the pixels where the guide differs from the room photo are each product's area; in that area
     the result must be closer to the guide than to the empty room, for at least 80 % of the products;
   - nothing else moved (place mode only): outside the product areas the result stays close to the room photo.
   Thresholds are read from `app_settings` keys `qc_*` when present, with the defaults in the code (no new row is
   needed to deploy).
3. **At most one retry, charged once.** If the check fails, the function says `{stage:"retry"}` and asks fal once
   more with one extra prompt line; the credit taken by `ai_reserve` is not taken again. If the second picture also
   fails, the better of the two (by score) is delivered (the customer still has "Produkten blev fel"). `cost_usd`
   records the real cost (two calls). Each fal call has its own 70 s limit and the retry is skipped when more than
   75 s have passed, so the whole request stays under the edge-function wall-clock limit.
4. **Result and before picture to the private `results` bucket, with the generation row.** The result is stored
   as `results/{user}/{gen}.{W}x{H}.jpg` (size in the name, so the library needs no new column) and the room photo
   is copied to `results/{user}/{gen}-before.jpg`, so it outlives the 30-day cleanup of `rooms`. Both paths belong
   to the row (`result_path`; the before path follows from it). `parent_id` (an existing column) is set to the
   room's first generation when the client sends `parent` and it belongs to the same user: that is how versions
   belong to one room project in the account.
   **Text to change at the same time** (the client already does it when `serverLibrary` is on): consent and privacy
   say "rumsfotot som skickas till bildtjänsten raderas efter 30 dagar. AI-bilderna och bilden före sparas privat
   i ditt konto tills du tar bort dem."

### `supabase/functions/generate/index.ts` (proposed, full file; `shared.ts` unchanged)

```ts
// RumIQ Studio: turn the customer's Mitt rum arrangement into an AI photo.
// POST { idem, mode: "place"|"edit", scene: [{h, v, x, y, w, flip}], edit?, room: dataURL, guide: dataURL,
//        size?: {w, h}, parent?: uuid }
// Answer: { id, url, retried, w, h } | { error }. With "Accept: application/x-ndjson" the answer is streamed as lines:
// {stage:"started"}, {stage:"retry"} (only when the first picture failed the quality check), then the answer.
// Credits and limits are enforced in Postgres (ai_reserve); one credit per request whatever the number of attempts;
// failures refund (ai_fail).
import { admin, CORS, dbError, env, getUser, json, siteUrl } from "./shared.ts";
import { decode, Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const EDITS: Record<string, Record<string, string>> = {
  wall: { vit: "paint the walls a warm white", salvia: "paint the walls a soft sage green", sand: "paint the walls a light sand beige", gra: "paint the walls a calm light grey", terrakotta: "paint the walls a muted terracotta", natt: "paint the walls a deep navy blue" },
  floor: { ljusek: "make the floor light oak planks", morkek: "make the floor dark smoked oak planks", kalksten: "make the floor pale limestone tiles", betong: "make the floor smooth grey concrete" },
  light: { morgon: "soft low morning sunlight from the window", dag: "bright even daylight", kvall: "warm evening light with the lamps switched on" },
  style: { skandinavisk: "a calm Scandinavian style", mjuk: "a soft, cosy style with layered textiles", minimalistisk: "a minimalist style with fewer objects", klassisk: "a classic, timeless style" },
};
const MAX_IMG = 3_500_000; // base64 chars per image
const RATIOS: [string, number][] = [["21:9", 21 / 9], ["16:9", 16 / 9], ["3:2", 3 / 2], ["4:3", 4 / 3], ["5:4", 5 / 4], ["1:1", 1], ["4:5", 4 / 5], ["3:4", 3 / 4], ["2:3", 2 / 3], ["9:16", 9 / 16]];
const clean = (s: unknown, n = 60) => String(s ?? "").replace(/[^\p{L}\p{N} ,&\-.]/gu, "").slice(0, n);
const dataUrlBytes = (d: string) => {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(d || "");
  if (!m || m[2].length > MAX_IMG) return null;
  return { type: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
};

/** Width and height from a JPEG (SOF marker) or PNG (IHDR) header, without decoding the picture. */
function headerSize(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], h: (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23] };
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + len;
  }
  return null;
}
const nearestRatio = (r: number) => RATIOS.reduce((best, x) => (Math.abs(Math.log(x[1] / r)) < Math.abs(Math.log(best[1] / r)) ? x : best))[0];

function prompt(mode: string, scene: any[], edit: Record<string, string> | null, withRefs: boolean, again: boolean) {
  // Names come from the handle (a-z, 0-9, hyphen only), never from free text the browser sends.
  const products = scene.map((p, i) => `${i + 1}) ${String(p.h).replace(/-/g, " ")}`).join("; ");
  const lines = [
    "Image 1 is a photo of a customer's room. Image 2 is the same room with the products pasted in as a rough layout guide.",
    withRefs ? "The following images are the exact products, one per image, in the same order as listed." : "",
    `Products: ${products}.`,
    "Create one photorealistic photo of the room in image 1 with each product placed exactly where and exactly as large as it appears in image 2.",
    "Keep the exact framing, crop and aspect ratio of image 1.",
    "Match the room's light direction, soft contact shadows, reflections and perspective so every product sits naturally on its surface or wall.",
    "Keep each product's shape, colour, material, pattern and proportions identical to how it looks in the guide" + (withRefs ? " and its reference image." : "."),
    "Do not add, remove or move anything else in the room. No people, no text, no logos, no watermarks.",
    again ? "Important: every listed product must be clearly visible at its place in image 2, and the rest of the room must stay exactly as in image 1." : "",
  ];
  if (mode === "edit" && edit) {
    const extra = Object.entries(edit).map(([k, v]) => EDITS[k]?.[v]).filter(Boolean);
    if (extra.length) lines.push(`Also: ${extra.join("; ")}. Keep all products exactly in place.`);
  }
  return lines.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ the quality check */
type QC = { ok: boolean; score: number; why: string[]; w: number; h: number };
const thumb = (im: Image, W: number, H: number) => im.clone().resize(W, H);
const px = (im: Image, x: number, y: number) => { const c = im.getPixelAt(x + 1, y + 1); return [(c >>> 24) & 255, (c >>> 16) & 255, (c >>> 8) & 255]; };
const diff = (a: number[], b: number[]) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 765;

async function check(out: Uint8Array, room: Uint8Array, guide: Uint8Array, roomSize: { w: number; h: number }, scene: any[], mode: string, T: Record<string, number>): Promise<QC> {
  const why: string[] = [];
  const size = headerSize(out) || { w: 0, h: 0 };
  if (out.length < T.min_bytes) why.push("empty");
  if (Math.max(size.w, size.h) < T.min_side) why.push("small");
  const ra = roomSize.w / roomSize.h, oa = size.w && size.h ? size.w / size.h : 0;
  if (!oa || Math.abs(oa / ra - 1) > T.aspect_tol) why.push("shape");
  let score = why.length ? 0 : 0.5;
  try {
    // 128 px on the long side, all three at the room's shape (the result is compared as the client will show it)
    const W = ra >= 1 ? 128 : Math.round(128 * ra), H = ra >= 1 ? Math.round(128 / ra) : 128;
    const [o, r, g] = (await Promise.all([decode(out), decode(room), decode(guide)])).map((im) => thumb(im as Image, W, H));
    let changed = 0, outside = 0, nOut = 0; const mask: boolean[] = new Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const pr = px(r, x, y), pg = px(g, x, y), po = px(o, x, y), i = y * W + x;
      mask[i] = diff(pr, pg) > 0.08; changed += diff(po, pr);
      if (!mask[i]) { outside += diff(po, pr); nOut++; }
    }
    changed /= W * H; outside = nOut ? outside / nOut : 0;
    if (changed < T.min_change) why.push("unchanged");
    if (mode === "place" && outside > T.max_outside) why.push("room_changed");
    // each product: the guide's pasted pixels in its column above its foot; present when the result is nearer the guide there
    let present = 0;
    for (const p of scene) {
      const x0 = Math.max(0, Math.floor(W * (p.x - p.w / 2) / 100)), x1 = Math.min(W - 1, Math.ceil(W * (p.x + p.w / 2) / 100)), y1 = Math.min(H - 1, Math.ceil(H * p.y / 100));
      let dg = 0, dr = 0, k = 0;
      for (let y = 0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (!mask[i]) continue; const po = px(o, x, y); dg += diff(po, px(g, x, y)); dr += diff(po, px(r, x, y)); k++; }
      if (!k || dg < dr) present++; // no pasted pixels found (fully hidden behind another product): not counted against
    }
    const share = scene.length ? present / scene.length : 1;
    if (share < T.min_present) why.push("products_missing");
    score = (why.length ? 0 : 0.5) + 0.4 * share + 0.1 * Math.max(0, 1 - outside / T.max_outside);
  } catch (_e) {
    // a picture we cannot decode is judged on its header alone (never blocks a delivery by itself)
  }
  return { ok: !why.length, score, why, w: size.w, h: size.h };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const user = await getUser(req);
  if (!user) return json({ error: "not_signed_in" }, 401);
  const FAL = env("FAL_KEY");
  if (!FAL) return json({ error: "not_configured" }, 503);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const idem = clean(b.idem, 80), mode = b.mode === "edit" ? "edit" : "place";
  const scene = Array.isArray(b.scene) ? b.scene.filter((p: any) => /^[a-z0-9-]{2,80}$/.test(p?.h || "")).slice(0, 7)
    .map((p: any) => ({ h: p.h, v: Math.max(0, Math.min(20, Math.floor(+p.v || 0))), x: +p.x || 0, y: +p.y || 0, w: +p.w || 0, flip: !!p.flip })) : [];
  const edit = mode === "edit" && b.edit && typeof b.edit === "object"
    ? Object.fromEntries(Object.entries(b.edit).filter(([k, v]) => EDITS[k]?.[String(v)]).map(([k, v]) => [k, String(v)])) : null;
  const room = dataUrlBytes(b.room), guide = dataUrlBytes(b.guide);
  if (!idem || !room || !guide) return json({ error: "bad_request" }, 400);
  const sent = b.size && +b.size.w > 99 && +b.size.h > 99 && +b.size.w < 8000 && +b.size.h < 8000 ? { w: +b.size.w, h: +b.size.h } : null;
  const roomSize = headerSize(room.bytes) || sent;
  if (!roomSize) return json({ error: "bad_request" }, 400);
  const parent = typeof b.parent === "string" && /^[0-9a-f-]{36}$/.test(b.parent) ? b.parent : null;

  const db = admin();
  const { data: settings } = await db.from("app_settings").select("key,value");
  const S = Object.fromEntries((settings || []).map((r: any) => [r.key, r.value]));
  const model = String(S.fal_model || "fal-ai/nano-banana-2/edit"), est = Number(S.est_cost_usd || 0.05);
  const T = { min_bytes: 15000, min_side: 640, aspect_tol: 0.12, min_change: 0.02, max_outside: 0.16, min_present: 0.8, ...(S.qc || {}) } as Record<string, number>;
  const qcOn = S.qc_enabled !== false;

  const { data: res, error: rErr } = await db.rpc("ai_reserve", { p_user: user.id, p_idem: idem, p_mode: mode, p_scene: scene, p_edit: edit, p_cost: est });
  if (rErr) return dbError(rErr.message);
  const gen = res.id as string;
  if (!res.created) {
    if (res.status === "done" && res.result_path) {
      const { data: s } = await db.storage.from("results").createSignedUrl(res.result_path, 7 * 86400);
      return json({ id: gen, url: s?.signedUrl, replay: true });
    }
    return json({ error: res.status === "running" ? "in_progress" : "provider_failed" }, 409);
  }
  if (parent) await db.from("generations").update({ parent_id: parent }).eq("id", gen).eq("user_id", user.id)
    .then(() => db.from("generations").select("id").eq("id", parent).eq("user_id", user.id).maybeSingle())
    .then(({ data }) => { if (!data) return db.from("generations").update({ parent_id: null }).eq("id", gen); });

  // the steps go out as lines when the browser asks for them; otherwise one JSON answer at the end
  const streaming = /application\/x-ndjson/.test(req.headers.get("accept") || "");
  const enc = new TextEncoder();
  let push: (o: unknown) => void = () => {};
  const work = async () => {
    const t0 = Date.now();
    const roomPath = `${user.id}/${gen}-room.${room.type === "png" ? "png" : "jpg"}`, guidePath = `${user.id}/${gen}-guide.${guide.type === "png" ? "png" : "jpg"}`;
    try {
      const up1 = await db.storage.from("rooms").upload(roomPath, room.bytes, { contentType: `image/${room.type}`, upsert: true });
      const up2 = await db.storage.from("rooms").upload(guidePath, guide.bytes, { contentType: `image/${guide.type}`, upsert: true });
      if (up1.error || up2.error) throw new Error("upload");
      const sign = async (p: string) => (await db.storage.from("rooms").createSignedUrl(p, 900)).data?.signedUrl;
      const urls = [await sign(roomPath), await sign(guidePath)];
      const site = siteUrl();
      const refs = site ? scene.map((p: any) => `${site}/assets/img/cut/${p.h}.webp`) : [];
      const ratio = nearestRatio(roomSize.w / roomSize.h);
      const attempt = async (again: boolean) => {
        const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 70_000);
        try {
          const r = await fetch(`https://fal.run/${model}`, {
            method: "POST", signal: ctrl.signal,
            headers: { Authorization: `Key ${FAL}`, "Content-Type": "application/json" },
            body: JSON.stringify({ prompt: prompt(mode, scene, edit, refs.length > 0, again), image_urls: [...urls, ...refs], num_images: 1, output_format: "jpeg", aspect_ratio: ratio }),
          });
          if (!r.ok) throw new Error(`provider ${r.status}: ${(await r.text()).slice(0, 200)}`);
          const out = await r.json();
          const imgUrl = out?.images?.[0]?.url || out?.image?.url;
          if (!imgUrl) throw new Error("provider returned no image");
          return new Uint8Array(await (await fetch(imgUrl)).arrayBuffer());
        } finally { clearTimeout(t); }
      };
      let img = await attempt(false), calls = 1, retried = false;
      if (qcOn) {
        const q1 = await check(img, room.bytes, guide.bytes, roomSize, scene, mode, T);
        if (!q1.ok && Date.now() - t0 < 75_000) {
          push({ stage: "retry" }); retried = true;
          try {
            const img2 = await attempt(true); calls = 2;
            const q2 = await check(img2, room.bytes, guide.bytes, roomSize, scene, mode, T);
            if (q2.ok || q2.score >= q1.score) img = img2; // the better of the two, never a third call
          } catch (_e) { calls = 2; /* the second call failed: the first picture is delivered */ }
        }
      }
      const size = headerSize(img) || roomSize;
      const resultPath = `${user.id}/${gen}.${size.w}x${size.h}.jpg`, beforePath = `${user.id}/${gen}-before.jpg`;
      const up3 = await db.storage.from("results").upload(resultPath, img, { contentType: "image/jpeg", upsert: true });
      if (up3.error) throw new Error("result upload");
      // the before picture is the customer's own photo, kept beside the result (not removed by the 30-day room cleanup)
      await db.storage.from("results").upload(beforePath, room.bytes, { contentType: `image/${room.type}`, upsert: true });
      const { data: done } = await db.rpc("ai_finish", { p_gen: gen, p_room: roomPath, p_guide: guidePath, p_result: resultPath, p_model: model, p_cost: est * calls });
      if (!done) return { error: "provider_failed" }; // timed out and already refunded
      const { data: s } = await db.storage.from("results").createSignedUrl(resultPath, 7 * 86400);
      return { id: gen, url: s?.signedUrl, retried, w: size.w, h: size.h };
    } catch (e) {
      await db.rpc("ai_fail", { p_gen: gen, p_error: String((e as Error)?.message || e) });
      return { error: "provider_failed" };
    }
  };

  if (!streaming) { const out = await work(); return json(out, (out as any).error ? 502 : 200); }
  const body = new ReadableStream({
    async start(c) {
      push = (o) => { try { c.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch (_e) { /* the browser left */ } };
      push({ stage: "started" });
      push(await work());
      c.close();
    },
  });
  return new Response(body, { headers: { ...CORS, "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
});
```

Notes:
- `imagescript` is pure TypeScript (no native code), works in Supabase Edge Functions; if the founder prefers no
  extra import, delete the decode part of `check()` and keep the header checks (empty, size, shape).
- `qc` (object of thresholds) and `qc_enabled` (boolean) are optional `app_settings` rows; without them the defaults
  in the code apply. Tune `min_present` / `max_outside` on the first real pictures.
- The `parent` update uses columns that exist (`parent_id`), no migration.

## 4. New function `ai-library`

Built 27 Dec. See section 23.

## 5. +10 AI pictures per purchase (founder's limit; not granted anywhere today)

`credit_ledger.reason` already allows `purchase_bonus`. A proposed function, to call from the order webhook once
Shopify orders reach Supabase (migration, **not applied**):

```sql
create or replace function public.ai_grant_purchase(p_user uuid, p_order text, p_images int default 10)
returns boolean language plpgsql security definer set search_path = public as $$
declare b record;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  if exists (select 1 from public.credit_ledger where user_id = p_user and reason = 'purchase_bonus' and ref = p_order) then return false; end if;
  select * into b from public.ai__month_bounds();
  insert into public.credit_ledger (user_id, reason, delta, remaining, ref, expires_at)
  values (p_user, 'purchase_bonus', p_images, p_images, p_order, b.m_end + interval '1 month');
  return true;
end $$;
revoke all on function public.ai_grant_purchase(uuid, text, int) from public, anon, authenticated;
```

The client shows nothing about the bonus until it is granted for real (the number is in `RQ_CONFIG.studio.purchaseBonus`).

## 6. To deploy (founder)

1. Confirm `aspect_ratio` on fal's page for `fal-ai/nano-banana-2/edit`.
2. Deploy `generate` (section 3) and `ai-library` (section 4) with `shared.ts` next to each.
3. Set `studio.serverLibrary: true` in `assets/js/config.js` and build; the consent and privacy texts switch to the
   "before picture is kept in your account" wording by themselves.
4. Optional: `app_settings` rows `qc` / `qc_enabled`; the purchase-bonus function when the order webhook exists.

---

# Studio 2 (Mitt hem, the core flow): proposed tables and fields (not deployed)

Agent: studio-ai, branch studio-ai. **Proposal only. Nothing has been deployed and the database has not been changed.**

## 7. One storage layer for Mitt hem: `home_store`

The client (`assets/js/hem.js`, `RQ.vault`) keeps everything in this browser today. With
`RQ_CONFIG.studio.serverSync = true` and a signed-in customer it pushes the same keys to one table and pulls them on
sign-in (newest wins). The keys are `rumiq-home` (room projects incl. measurements, style, budget, items, scene, Köpt,
feedback), `rumiq-wish` (favourites), `rumiq-looks`, `rumiq-boards` (moodboards), `rumiq-chat-saved` (stylist
conversation), `rumiq-style`, `rumiq-room-active`. One key-value table keeps the client and server in step while the
data model still moves; it can later be split into the typed tables in section 8 without changing the client
contract.

```sql
create table public.home_store (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (key in ('rumiq-home','rumiq-wish','rumiq-looks','rumiq-boards','rumiq-chat-saved','rumiq-style','rumiq-room-active')),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key),
  constraint home_store_size check (pg_column_size(value) < 512000)
);
alter table public.home_store alter column user_id set default auth.uid();
alter table public.home_store enable row level security;
create policy home_store_own_select on public.home_store for select to authenticated using (user_id = (select auth.uid()));
create policy home_store_own_insert on public.home_store for insert to authenticated with check (user_id = (select auth.uid()));
create policy home_store_own_update on public.home_store for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy home_store_own_delete on public.home_store for delete to authenticated using (user_id = (select auth.uid()));
```

The client calls `upsert(rows, { onConflict: "user_id,key" })` with `{ key, value, updated_at }` (user_id from the
default). `delete_my_account` already deletes the auth user; the cascade removes these rows.

## 8. Typed tables (when the model has settled)

```sql
-- room projects (Mitt hem rooms)
create table public.room_projects (
  id text primary key,                          -- the client's id ("rm…"), so links and pictures keep pointing at it
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null check (length(label) <= 40),
  room_type text not null,                      -- vardagsrum, sovrum, kok, hall, badrum, hemmakontor, uteliv
  style text, budget_sek int check (budget_sek is null or budget_sek > 0),
  colours text[] default '{}', material text default '', notes text default '' check (length(notes) <= 500),
  measures jsonb default '{}',                  -- floorW, floorD, wallW, windowW (cm)
  items jsonb default '[]',                     -- [{h, v}] chosen products and colour index
  scene jsonb default '[]',                     -- the placed scene in Mitt rum
  bought jsonb default '{}',                    -- handle -> time ticked; shop orders are added on read
  generation_root uuid references public.generations(id) on delete set null,  -- its AI pictures (parent_id chain)
  created_at timestamptz default now(), updated_at timestamptz default now()
);
-- stylist conversations
create table public.stylist_conversations (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  room_id text references public.room_projects(id) on delete set null,
  messages jsonb not null default '[]',         -- [{who, text, q}|{who:'ai', a:{picks,text,tags}}], last 40
  updated_at timestamptz default now()
);
-- wishlist
create table public.wishlist (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  handle text not null, variant int default 0, room_id text references public.room_projects(id) on delete set null,
  created_at timestamptz default now(), primary key (user_id, handle)
);
-- the same four own-row policies as home_store on each table (select/insert/update/delete where user_id = auth.uid())
alter table public.generations add column if not exists room_id text references public.room_projects(id) on delete set null; -- "Flytta till rum"
```

## 9. "Vad tycker du?" with real sync (today: links only)

Today the proposal travels in the link (`#delad-f.<room>.<type>.<style>.<items>~<name>`) and the answer comes back
as a link (`#delad-s.<room>.<pid+/->~<name>`), which lands in the room when the customer opens it. Nothing is stored.
For answers that arrive without a second link:

```sql
create table public.room_feedback (
  id bigint generated always as identity primary key,
  share_token text not null,                    -- random, 22 chars, made by the owner; in the link instead of the room id
  room_id text not null references public.room_projects(id) on delete cascade,
  name text check (length(name) <= 30),
  answers jsonb not null,                       -- {handle: 1 | 0}
  created_at timestamptz default now()
);
create table public.room_shares (token text primary key, room_id text not null references public.room_projects(id) on delete cascade,
  user_id uuid not null default auth.uid(), items jsonb not null, expires_at timestamptz default now() + interval '30 days');
alter table public.room_feedback enable row level security; alter table public.room_shares enable row level security;
-- the owner reads answers to their rooms; anyone with a valid, unexpired token may add one answer (via an RPC that checks the token)
create policy feedback_owner_read on public.room_feedback for select to authenticated
  using (exists (select 1 from public.room_projects r where r.id = room_id and r.user_id = (select auth.uid())));
create policy shares_owner on public.room_shares for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- public.room_feedback_add(p_token text, p_name text, p_answers jsonb) security definer: checks room_shares.token and
-- expires_at, caps 20 answers per token, inserts one row. Granted to anon and authenticated.
```

## 10. Real measurements from Shopify (product metafields)

The client's `size` field (cm) and the editor's true scale read width, height and depth per product. Expected
Shopify product metafields (namespace `rumiq`, type `number_decimal`, unit cm), filled by the founder's import:

| Metafield | Meaning | Client field |
|---|---|---|
| `rumiq.width_cm` | width, front view | `size.w` |
| `rumiq.height_cm` | height | `size.h` |
| `rumiq.depth_cm` | depth | `size.d` |
| `rumiq.surface` (single_line_text: golv, vägg, bord, säng, soffa, fönster) | where it stands | the editor's surface |
| `rumiq.pack_count` (number_integer, optional) | pieces per pack (curtains 2) | `size.n` |

If the founder prefers Shopify's standard product dimensions on the variant instead, map: `variant.weight` is not
used; there is no standard width/height/depth field on products, so metafields are the expected path. Read with the
Storefront API: `product { metafields(identifiers: [{namespace:"rumiq", key:"width_cm"}, …]) { key value } }`.
A product without them keeps today's behaviour: drawn at an approximate size, and the editor says "Storleken är ungefärlig".

Product safety (EU GPSR, required on every product page before sale; added 18 dec). Text metafields, same namespace:

| Metafield | Meaning | Client field |
|---|---|---|
| `rumiq.maker` (single_line_text) | manufacturer: name, postal address, e-mail | `maker` |
| `rumiq.eu_responsible` (single_line_text, when the maker is outside the EU) | responsible person in the EU: name, address, e-mail | `euRep` |
| `rumiq.safety` (multi_line_text) | warnings and safety information in Swedish | `safety` |

Without them the product page shows "Anges innan försäljningen börjar" in those rows.

## 11. Svep tillsammans, live group sessions (svep2, proposal only, nothing deployed)

Today a group lives in its link: `#svep-ihop-g<group>.<cards>.<person>_<person>…` (group id 4 chars, each card's
4-char product number, each person = answers as hex + a 2-char id + an optional name). Each answer link carries
everyone so far; two links from the same group meet in a browser that has seen both (merged by person id). Groups you
are in are kept in `rumiq-groups` (synced through `home_store` with the other keys when the account is live).
For live sessions (everyone sees new answers without a new link, no forks):

```sql
create table public.svep_groups (
  id text primary key check (id ~ '^[0-9a-z]{12}$'),     -- longer than today's 4 chars: the id is the only key to the group
  cards text[] not null check (array_length(cards, 1) between 3 and 30),   -- product handles, in order
  scope text,                                            -- room type or null (whole home)
  created_by uuid default auth.uid(),                    -- null when made without an account
  created_at timestamptz default now(),
  expires_at timestamptz default now() + interval '60 days'
);
create table public.svep_group_answers (
  group_id text not null references public.svep_groups(id) on delete cascade,
  person_id text not null check (person_id ~ '^[0-9a-z]{2,8}$'),
  name text check (length(name) <= 24),
  bits text not null check (bits ~ '^[01]{3,30}$'),      -- 1 = likes, one per card
  user_id uuid default auth.uid(),
  created_at timestamptz default now(),
  primary key (group_id, person_id)
);
create table public.svep_group_rooms (                  -- "Gör ett rum av det": which room each signed-in member made
  group_id text references public.svep_groups(id) on delete cascade, user_id uuid default auth.uid(), room_id text,
  primary key (group_id, user_id)
);
alter table public.svep_groups enable row level security;
alter table public.svep_group_answers enable row level security;
alter table public.svep_group_rooms enable row level security;
-- No table-wide reads for anon: everything goes through two security-definer RPCs that need the group id.
-- svep_group_get(p_id text) returns cards + answers (names, bits) for an unexpired group.
-- svep_group_answer(p_id text, p_person text, p_name text, p_bits text): inserts one row; refuses a 7th person,
--   bits of the wrong length, an expired group; rate limit 20 calls per ip and hour (edge function in front).
grant execute on function public.svep_group_get(text), public.svep_group_answer(text, text, text, text) to anon, authenticated;
create policy rooms_own on public.svep_group_rooms for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Realtime: broadcast on channel 'svep:<group id>' after each insert (from the RPC), so open result pages update live.
```

Client changes when it goes live: `G.fresh()` creates the row (12-char id) and keeps today's URL shape with the long id;
`V.svepIhop` reads `svep_group_get` and subscribes to the channel; the URL answers stay as the fallback (no account,
offline, server down). Counting: `svep_group_start`, `svep_group_created`, `svep_group_opened`, `svep_group_completed`,
`svep_group_share` (method), `svep_group_room`, `more_like`, `style_share` are sent today with `RQ.track` (dataLayer,
only with consent to statistics); the founder sees them in the analytics tool once it is connected.

# Placera och skapa: `generate` with pins (place ai, 2026-11-26; proposal only, nothing deployed)

Branch `s2-ai` (worktree /home/claude/wt12). This extends section 3. The founder deploys; nothing here has been
deployed, and the database is unchanged.

## 12.1 What the client sends now

`mode: "place"` and, from Placera och skapa only, two new fields (older clients send neither, and the function then
behaves exactly as in section 3):

```jsonc
{
  "pins": [                                   // RQ.room.pins(), 1-5, in pin order; product i is image i + 1 (after the room)
    { "h": "glob-bordslampa-opalglas", "v": 0, // product handle and colour index
      "x": 78.2, "y": 68.6,                   // the foot point in % of the photo (y = where it stands)
      "surface": "bord",                      // golv | bord | vagg | sang | soffa
      "size": { "w": 25, "h": 35 },           // cm, or null ("Mått kommer")
      "scale": { "cmPerPct": 3.1, "sure": true }, // cm per 1 % of the photo width at that place; sure:false = estimate
      "w": 8.1,                               // drawn width in % of the photo
      "name": "Glob table lamp, opal glass",  // English name (data.js `en`), cleaned on the server
      "tone": "#EDE6DA", "colour": "Opal" }   // the product colour shown, for the colour check
  ],
  "room_info": { "type": "vardagsrum", "sample": true, "map": "vardagsrum", "known": null }
}
```

The client still sends `room`, `guide` (the honest preview: cut-outs at the pins, true scale) and `scene` as before.
While `RQ_CONFIG.studio.aiLive` is `false` (today), the client sends **nothing**. Everyone, guest or signed in, sees
the honest preview built from the same pins ("Förhandsvisning – så här blir bilden när AI:n är på", "Ingenting har
skickats"). To switch the real picture on, deploy this function with its keys, then set `aiLive: true` in
`assets/js/config.js`.

## 12.2 Validation (add to the request parsing)

```ts
const SURF = new Set(["golv", "bord", "vagg", "sang", "soffa"]);
const HANDLE = /^[a-z0-9-]{2,60}$/, HEX = /^#[0-9a-f]{6}$/i;
const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
function parsePins(raw: unknown) {
  if (!Array.isArray(raw)) return null;
  const pins = raw.slice(0, 5).map((p: any) => {
    if (!p || !HANDLE.test(String(p.h)) || !SURF.has(p.surface)) return null;
    const x = num(p.x, 0, 100), y = num(p.y, 0, 100); if (x == null || y == null) return null;
    const size = p.size && typeof p.size === "object" ? Object.fromEntries(["w", "h", "d"].map((k) => [k, num(p.size[k], 1, 1000)]).filter(([, v]) => v != null)) : null;
    return { h: String(p.h), v: num(p.v, 0, 20) ?? 0, x, y, surface: p.surface as string, size: size && Object.keys(size).length ? size : null,
      scale: { cmPerPct: num(p.scale?.cmPerPct, 0.1, 100), sure: p.scale?.sure === true }, w: num(p.w, 0.5, 100),
      name: clean(p.name, 60) || String(p.h).replace(/-/g, " "), tone: HEX.test(String(p.tone)) ? String(p.tone) : null, colour: clean(p.colour, 30) };
  });
  return pins.every(Boolean) && pins.length ? pins as any[] : null;
}
// in the handler: const pins = mode === "place" ? parsePins(body.pins) : null;
// room_info: type/map must be one of the sample room ids, known = { cm, px } numbers or null.
```

`ai_reserve` keeps its limit of 6 products, and pins are at most 5. The pins go into `generations.scene` (jsonb),
so no migration is needed.

## 12.3 The prompt: the tested template (place-test/prompts.md)

The images are sent as: image 1 = the room photo, images 2..n+1 = the products' cut-outs in pin order. The cut-outs
come from the site, `${siteUrl()}/assets/img/cut/${h}.webp`, never from a URL the browser sends; Shopify product
images take their place later. The guide is **not** sent in place mode. The test showed the model follows the words
and the true sizes better than a pasted layout, and the guide would also add a second "room".

```ts
// sample rooms: named things the place text can refer to (from room.js MAPS; x/y in % of the photo)
const ANCHORS: Record<string, { name: string; x: number; y: number; surface: string }[]> = {
  vardagsrum: [{ name: "the oak side table", x: 78, y: 68, surface: "bord" }, { name: "the sofa", x: 62, y: 66, surface: "soffa" },
    { name: "the round mirror", x: 62, y: 38, surface: "vagg" }, { name: "the window with linen curtains", x: 93, y: 60, surface: "vagg" }],
  sovrum: [{ name: "the bedside table", x: 14, y: 70, surface: "bord" }, { name: "the bed", x: 50, y: 70, surface: "sang" }],
  kok: [{ name: "the kitchen worktop", x: 60, y: 62, surface: "bord" }],
  hall: [{ name: "the bench", x: 49, y: 68, surface: "bord" }, { name: "the chest of drawers", x: 10, y: 60, surface: "bord" }],
  badrum: [{ name: "the vanity beside the basin", x: 38, y: 59, surface: "bord" }, { name: "the shelf", x: 48, y: 33, surface: "bord" }],
  hemmakontor: [{ name: "the desk", x: 66, y: 63, surface: "bord" }],
};
const KNOWN_SIZES: Record<string, string> = { // the "scale everything correctly" line
  vardagsrum: "the sofa is about 200 cm wide and the side table about 55 cm high", sovrum: "the bed is 160 cm wide",
  kok: "the worktop is 90 cm high", hall: "the bench is about 110 cm wide", badrum: "the basin is about 60 cm wide", hemmakontor: "the desk is about 75 cm high",
};
const ROOM_EN: Record<string, string> = { vardagsrum: "living room", sovrum: "bedroom", kok: "kitchen", hall: "hallway", badrum: "bathroom", hemmakontor: "home office", uteliv: "balcony" };
const cmText = (s: any) => s ? [s.w, s.h, s.d].filter(Boolean).map((n: number) => Math.round(n)).join(" x ") + " cm" : "";
const side = (x: number) => (x < 33 ? "on the left" : x > 66 ? "on the right" : "in the middle");
function where(p: any, map: string | null) {
  const a = (map && ANCHORS[map] || []).filter((q) => q.surface === p.surface || p.surface === "golv")
    .sort((q, r) => Math.hypot(q.x - p.x, q.y - p.y) - Math.hypot(r.x - p.x, r.y - p.y))[0];
  const pos = `about ${Math.round(p.x)} % from the left${p.surface === "vagg" ? `, its bottom edge about ${Math.round(100 - p.y)} % up from the bottom of the picture` : ""}`;
  switch (p.surface) {
    case "bord": return `standing on ${a ? a.name : "the table " + side(p.x)} (${pos})`;
    case "soffa": return `draped over ${a ? a.name : "the sofa"}, ${side(p.x)} (${pos})`;
    case "sang": return `lying on ${a ? a.name : "the bed"}, made up neatly (${pos})`;
    case "vagg": return p.h?.includes("gardin") ? `hanging at ${a ? a.name : "the window"} from ceiling to floor (${pos})` : `hanging on the wall${a ? " near " + a.name : ""} at about 150 cm height (${pos})`;
    default: return /matta/.test(p.h) ? `lying flat on the floor ${a ? "in front of " + a.name : side(p.x)}, long side parallel to the back wall (${pos})` : `standing on the floor ${a ? "beside " + a.name : side(p.x)} (${pos})`;
  }
}
function placePrompt(pins: any[], info: any, fix: { i: number; colour: string }[] = []) {
  const map = info?.sample && ANCHORS[info.map] ? info.map : null, type = ROOM_EN[info?.type] || "room";
  const scale = map ? KNOWN_SIZES[map] : info?.known?.cm ? `a length the customer measured is ${Math.round(info.known.cm)} cm` : "use ordinary furniture sizes";
  const lines = pins.map((p, i) => `${i + 1}) Image ${i + 2}, ${p.name}${p.colour ? ` in ${p.colour}` : ""}${p.size ? `, ${cmText(p.size)}` : ""}${p.scale?.sure ? "" : " (approximate size)"}: ${where(p, map)}.`);
  return [
    `Edit the FIRST image (a photo of a ${type}). Keep the room exactly as it is: same camera angle, framing, walls, window, floor, furniture, decor and the same light.`,
    "Only add these products, copied faithfully from the reference images (same shape, colour, material, texture and proportions), each placed where the customer pointed and at its true real-world size:",
    ...lines,
    `Scale everything correctly relative to the room: ${scale}.`,
    "Realistic contact shadows and light that matches the room. Photorealistic interior photograph, no text, no labels, no people, nothing else changed.",
    ...fix.map((f) => `Important: keep the exact colour of image ${f.i + 2} (${f.colour}), not more yellow or saturated.`),
  ].join("\n");
}
```

In `attempt(again)`, for place mode with pins:
`body: { prompt: placePrompt(pins, info, fix), image_urls: [roomUrl, ...pins.map((p) => refUrl(p))], num_images: 1, output_format: "jpeg", aspect_ratio: ratio }`.

**Referensbilden per produkt (tillagt 26 nov):** klienten skickar `pin.cut`, produktens egen rumsbild som absolut adress.
Exempel: `.../assets/img/cut/lin-kuddfodral-rum.webp` är en kudde i Havre, och `plad-ullblandning-havre-rum.webp` är
plädet utan butiksfotots stång. Butikens frilagda bild av kuddfodralet visar två kuddar i två färger. Skickas den till
AI:n ritar den två kuddar.
- `refUrl(p)` = `p.cut` när adressen börjar med sajtens egen adress (GitHub Pages eller den egna domänen), annars `cutUrl(p.h)`.
- Lägg till adressen i valideringen i 12.2, så att bara sajtens egna bilder hämtas.
- När produkterna kommer från Shopify: lägg rumsbilden som en egen bild på produkten, eller som metafältet
  `rumiq.room_image`.

## 12.4 Colour check per product (ΔE), with the one retry

This is added to `check()` for place mode. It is the bedroom test's lesson: the duvet came out more yellow than the
product's sand.

1. For each pin, the product's area in the result: the box `[x - w/2, y - hP] .. [x + w/2, y]` in %, where `hP` comes
   from the size (h/w times the photo's aspect), widened by 15 %. Inside that box, keep only the pixels that changed
   against the room photo (the room's own things are not counted).
2. Reference colour: the mean Lab of the cut-out's opaque pixels (alpha > 200), computed once per product and cached.
   Fall back to the pin's `tone`.
3. `ΔE76 = |Lab_result − Lab_ref|`. A pin fails when `ΔE > qc.color_de` (default **12**; tune on real pictures) or when
   fewer than 8 % of the box's pixels changed (the product is missing).
4. When any pin fails and the time allows (the same 75 s rule), stream `{stage:"retry"}` and call once more with
   `placePrompt(pins, info, failed.map((f) => ({ i: f.i, colour: f.colour || "the colour of its reference image" })))`.
   Deliver the better of the two by score (the sum of ΔE plus a missing penalty). One credit, two calls in `cost_usd`.

```ts
const lab = (r: number, g: number, b: number) => { // sRGB D65 -> CIELAB
  const f = (c: number) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = f(r), G = f(g), B = f(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const t = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
};
const refCache = new Map<string, number[]>();
async function refLab(url: string, tone: string | null) {
  if (refCache.has(url)) return refCache.get(url)!;
  let out: number[] | null = null;
  try { const im = await decode(new Uint8Array(await (await fetch(url)).arrayBuffer())) as Image; const s = im.resize(64, Image.RESIZE_AUTO); let n = 0; const acc = [0, 0, 0];
    for (const [x, y, c] of s.iterateWithColors()) { if ((c & 255) < 200) continue; const L = lab((c >>> 24) & 255, (c >>> 16) & 255, (c >>> 8) & 255); acc[0] += L[0]; acc[1] += L[1]; acc[2] += L[2]; n++; void x; void y; }
    if (n > 20) out = acc.map((v) => v / n);
  } catch (_e) { /* fall back to the tone */ }
  if (!out && tone) out = lab(parseInt(tone.slice(1, 3), 16), parseInt(tone.slice(3, 5), 16), parseInt(tone.slice(5, 7), 16));
  if (out) refCache.set(url, out); return out;
}
async function colourCheck(out: Image, room: Image, pins: any[], aspect: number, T: Record<string, number>) {
  const W = 256, H = Math.round(W / aspect), a = out.clone().resize(W, H), b = room.clone().resize(W, H), res = [];
  for (let i = 0; i < pins.length; i++) {
    const p = pins[i], wP = (p.w || 10) * 1.15, hP = (p.size?.h && p.size?.w ? wP * p.size.h / p.size.w : wP) * aspect * 1.15;
    const x0 = Math.max(0, Math.floor((p.x - wP / 2) / 100 * W)), x1 = Math.min(W - 1, Math.ceil((p.x + wP / 2) / 100 * W));
    const y0 = Math.max(0, Math.floor((p.y - hP) / 100 * H)), y1 = Math.min(H - 1, Math.ceil(p.y / 100 * H));
    let n = 0, all = 0; const acc = [0, 0, 0];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { all++; const c = px(a, x, y), d = px(b, x, y); if (diff(c, d) < 0.06) continue; const L = lab(c[0], c[1], c[2]); acc[0] += L[0]; acc[1] += L[1]; acc[2] += L[2]; n++; }
    const ref = await refLab(`${siteUrl()}/assets/img/cut/${p.h}.webp`, p.tone);
    const present = all > 0 && n / all >= (T.place_min_changed ?? 0.08);
    const de = present && ref ? Math.hypot(acc[0] / n - ref[0], acc[1] / n - ref[1], acc[2] / n - ref[2]) : 99;
    res.push({ i, de: Math.round(de), ok: present && de <= (T.color_de ?? 12), colour: p.colour });
  }
  return { ok: res.every((r) => r.ok), score: -res.reduce((s, r) => s + Math.min(r.de, 60), 0), failed: res.filter((r) => !r.ok) };
}
```

Notes:
- ΔE is measured on the changed pixels in the product's box. Shadows and light are counted too, so 12 is a lenient
  start. Log `de` per pin in `generations.error` (or a jsonb `qc` column later) for the first real pictures, then tune.
- Lamps that are on (glowing glass) read lighter than the cut-out. For `belysning-atmosfar` products only the hue is
  compared (a, b), not L.
- The existing checks (empty, shape, unchanged, nothing else moved) stay. In place mode the "product present" check is
  the per-pin one above, not the guide difference.

## 12.5 To switch it on (founder)

1. Deploy `generate` with sections 3 + 12 (same `shared.ts`). The keys are `FAL_KEY` (as today) and `SITE_URL`
   (for the cut-outs).
2. Make one test picture per sample room and check `qc` in the logs. Change `app_settings.qc.color_de` if needed.
3. Set `RQ_CONFIG.studio.aiLive = true` in `assets/js/config.js` and publish. From then on:
   - Skapa bilden asks for sign-in and consent;
   - each picture costs one AI picture;
   - the texts change by themselves ("5 AI-bilder gratis i månaden med konto").

# 13. AI-stylisten och stilanalys från foton (förslag 2026-11-26, ingenting deployat)

Jämförelsen med Lovable-studion visade två saker som kräver en server. Allt annat i den listan finns redan i sajten:
Placera och skapa med fem saker, Köp allt i bilden, Byt produkt och färg i resultatet, rum per projekt i Mitt hem,
"Vad tycker du?", och kärnflödet Svep → rumsförslag → Se det i ditt rum.

## 12.6 How each product lies or stands, and which way it faces (founder 29 nov, changed 3 dec)

> **3 dec, founder: "Ja, lägg in ändringen på servern".** Version 3 of `generate` is written and checked:
> `supabase/functions/generate/index.ts` (+ `shared.ts`, unchanged). It adds 12.2 (pins validated, cut-outs only
> from the site's own address), 12.3 (the place prompt, guide not sent) and this section (each point: the AI decides
> standing, lying, folded, draped or hung; "probably" when `surfaceSure` is false). Without pins it behaves exactly as
> version 2. Not in it: aspect ratio (3.1), the quality check and retry (3.2–3.3, 12.4) and keeping the before picture
> (3.4, needs the privacy text). The running version 2 is saved in `supabase/functions/_backup/generate-v2/`.
> **Not deployed yet:** the Supabase project was paused (status INACTIVE) on 3 dec, so the deploy was refused.
> Sign-in is Firebase; see "One sign-in" below for how the AI server accepts it.


> **Changed 3 dec (founder):** the customer no longer chooses pose, direction or surface. The view shows only numbered
> points. `pose` and `face` are always `null` and each pin carries `fit: "auto"` and `surfaceSure` (true in a sample room
> with a map, false in the customer's own photo, where `surface` is only a guess from the height of the point). The AI
> decides everything from the product's kind, its real size (`size`, `w`, `scale.cmPerPct`) and where the point is. Use
> the `how()` text below as the AI's own default per kind (a throw draped over a sofa edge, a cushion leaning against the
> back, a rug lying flat with its long side parallel to the back wall, a print hung on the wall at eye height), and add
> this line to `placePrompt`, after the list of products:
> `"For each numbered point: decide yourself how the product is best placed there (standing on its base, lying flat,
> folded, draped over an edge or hung on the wall), from what the product is, its real size against the room's scale and
> what is at that point in the photo. Keep the size true to the given measurements."`
> When `surfaceSure` is false, write the surface as "probably" (for example "probably on the table") so the model looks
> at the photo instead of trusting the guess. The rest of this section is kept as the reference for the defaults.


The founder wants the picture to understand each product: whether it stands, lies, is draped over an edge, and which
way it faces. The site already sends it. Each pin in `pins` has three more fields (`room.js`, `R.pins()`):

- `kind`: what sort of thing it is. One of `surface`, `floor`, `cushion`, `throw`, `bedding`, `wall`, `rug`, `window`.
- `pose`: how it lies or stands, or `null` (the AI chooses, as before).
  - `throw`: `vikt` (folded), `kant` (draped over the edge) or `utbredd` (spread out).
  - `cushion`: `lutad` (leaning against the back) or `liggande` (lying flat).
  - `bedding`: `baddad` (made up) or `vikt` (folded at the foot end).
  - `rug`: `lang` (long side parallel to the back wall) or `kort` (running into the room).
- `face`: which way it faces, or `null`. One of `vanster`, `fram` or `hoger`. It is only sent for things that look
  different from different sides. A round lamp or a vase is not asked.

Proposal for `generate`. It is not deployed; the founder decides.

```ts
const POSE = new Set(["vikt", "kant", "utbredd", "lutad", "liggande", "baddad", "lang", "kort"]), FACE = new Set(["vanster", "fram", "hoger"]);
const KINDS = new Set(["surface", "floor", "cushion", "throw", "bedding", "wall", "rug", "window"]);
// in parsePins, beside the other fields:
//   kind: KINDS.has(p.kind) ? p.kind : null, pose: POSE.has(p.pose) ? p.pose : null, face: FACE.has(p.face) ? p.face : null
function how(p: any) {
  switch (p.pose) {
    case "vikt": return p.kind === "bedding" ? "folded neatly at the foot of the bed" : "folded neatly into a soft rectangle, lying flat";
    case "kant": return "draped loosely over the edge (the armrest or the back), part of it hanging down the side in natural soft folds";
    case "utbredd": return p.surface === "sang" ? "spread out loosely across the bed" : "spread out loosely over the seat";
    case "lutad": return "standing upright, leaning against the backrest";
    case "liggande": return "lying flat";
    case "baddad": return "made up neatly on the bed, the duvet over the mattress and the cases on the pillows";
    case "lang": return "lying flat, its long side parallel to the back wall";
    case "kort": return "lying flat, its long side running from the camera into the room";
    default: return "";
  }
}
const facing = (f: string | null) => f === "vanster" ? "turned so its front points towards the left side of the picture"
  : f === "hoger" ? "turned so its front points towards the right side of the picture" : f === "fram" ? "turned with its front towards the camera" : "";
```

In `where(p, map)` the words for the surface no longer decide the pose when the customer has chosen one:
- `soffa`: `${p.pose ? "on" : "draped over"} ${a ? a.name : "the sofa"}`.
- `sang`: `${p.pose ? "on" : "lying on"} ${a ? a.name : "the bed"}`, and "made up neatly" only without a pose.
- A rug with `lang` or `kort` takes `how(p)` instead of "long side parallel to the back wall".

Then each line in `placePrompt` ends with what was chosen:

```ts
const extra = [how(p), facing(p.face)].filter(Boolean).join(", ");
// `${i + 1}) Image ${i + 2}, ${p.name}...: ${where(p, map)}${extra ? ", " + extra : ""}.`
```

Add one line after the list of products, so that the model keeps each thing's physical form:
`"Each product keeps its real physical form: textiles drape and fold softly with gravity, rigid objects stand on their base, nothing floats or bends unnaturally."`

The colour check in 12.4 is unchanged. Test it with the same rooms as in `place-test` before switching it on: a throw
`kant` on the sofa in the living room, a cushion `lutad`, a rug `kort`, and the chopping board `vanster` and `hoger`.

## 13.1 AI-stylisten (`supabase/functions/stylist`)
- Idag svarar stylisten med fasta regler och sortimentet. Sidan säger det ärligt ("inte med en AI-tjänst än").
- Förslag: en funktion som tar frågan, rummet och stilen och svarar med råd plus högst fyra produkter.
  - Produkterna väljs bara ur katalogen (handles som servern kontrollerar mot Shopify), aldrig påhittade.
- Gränser, räknade på servern per dygn (Europe/Stockholm):
  - gäst: 10 frågor per IP och webbläsar-id;
  - konto: 30 frågor;
  - Studio Plus: 60 frågor.
- Kontots samtal sparas i `stylist_conversations` (avsnitt 8).
- Klienten: `RQ_CONFIG.studio.stylistLive` (false tills grundaren slår på). När den är false visas dagens regelsvar.
- Kostnad: ange modell och pris per 1 000 frågor innan den slås på. Grundaren bestämmer.

## 13.2 Stilanalys från foton (`supabase/functions/analyse`)
- Upp till 3 foton av ett rum. Svaret innehåller:
  - stil (en av `RQ.STYLES`);
  - 3–5 färger som hex;
  - material;
  - tre saker som skulle lyfta rummet, med produkter ur katalogen.
- Kräver konto. Räknas som en AI-bild mot månadens gräns, så att det inte blir en ny gräns att förklara.
- Fotona skickas bara när kunden trycker "Analysera". Inget sparas utan att kunden valt det.
- Svaret sparas som rummets stil i Mitt hem och kan öppnas direkt i Placera och skapa.

## 14. Svep v15.9: röstresultat och Svep-paket (förslag, inget är byggt på servern)

**Röstresultat för "Kommer snart".** I dag sparas varje besökares röst bara i webbläsaren (`rumiq-soon`, `rumiq-votes`).
Resultatsidan i Svep visar därför bara den egna rösten ("Du röstade på …"). För att visa hur alla röstar behövs:

- en tabell `soon_votes (candidate_id text, voter uuid, vote smallint, created_at timestamptz)` med en rad per besökare
  och kandidat (unik på `candidate_id, voter`), `voter` = inloggad användare eller ett anonymt id från webbläsaren;
- en vy eller edge function `soon-results` som returnerar `{ candidate_id, yes, total }` per kandidat, cachad några minuter;
- RLS: alla får läsa summorna, bara ägaren får skriva sin egen rad.
- Klienten: Svep skickar rösten när `RQ_CONFIG.studio.serverSync` är på, och resultatsidan visar "62 % vill ha den" bredvid
  den egna rösten. Ingenting visas förrän servern svarar, så siffror hittas aldrig på.

**Svep-paket och Gruppris (10 % från tre saker).** Rabatten räknas i dag i webbläsaren (`S.allDiscounts`, `rumiq-bundles`).
Innan lansering måste samma regel finnas i Shopify som en automatisk rabatt, annars betalar kunden fullt pris i kassan.
Förslag: en Shopify Function (Discount) som läser ett line-item-attribut `_bundle=<id>` som sajten sätter på varorna i paketet,
och ger `RQ_CONFIG.svepBundle.rate` på de raderna när minst `svepBundle.min` av dem finns i varukorgen.

## 15. One sign-in (founder 3 dec: "kunderna ska endast behöva logga in hos oss, på sin profil, för att börja redigera")

The customer signs in once, on the site, with Firebase (Google, Apple or e-mail). The AI server (Supabase: credits,
AI pictures, Studio Plus) is reached with that same sign-in, invisibly:

1. The site sends the Firebase ID token to the new function `firebase-login` (`supabase/functions/firebase-login/`,
   deploy with **verify_jwt false**: it checks the Firebase token itself against Google's public keys, issuer and
   audience `rumiq-42876`).
2. The function finds or creates the customer's account on the AI server, keyed on the Firebase user id (an internal
   address `fb-<hash>@konto.rumiq.invalid`, never e-mailed; the real e-mail is kept in `app_metadata.real_email`, which
   only the server can write). It makes a session there (admin `generateLink` + `verifyOtp`; nothing is sent) and hands
   it back.
3. The site keeps that session apart (`localStorage` key `rumiq-ai-session`), refreshes it by itself, and ends it when
   the customer signs out. A different customer on the same device gets their own.
4. Everything else is unchanged: `generate`, `stripe-checkout`, `stripe-portal`, `ai-withdraw` and the RPCs
   (`ai_status`, `ai_give_consent`, `ai_quality_refund`, `delete_my_account`) see a normal signed-in user, so the
   database needs **no change**. `shared.ts` gives those functions the real e-mail (Stripe receipts).
5. Radera konto: with the AI on, `delete_my_account` runs on the AI server first, then the Firebase account goes.

Code on the site: `RQ.auth.server()` in `assets/js/auth.js`, used by `assets/js/ai.js`. Test: `test/v15_14_eninloggning.py`.

**Status 3 Dec (founder: "Gör det och publicera sen"):** the Supabase project was woken up (it had been paused) and
- `firebase-login` is deployed (server version 1, verify_jwt false; a GET answers 405 `{"error":"method"}`, so it boots),
- `generate` v3 is deployed (server version 4, verify_jwt true; the previous one is kept in `supabase/functions/_backup/generate-v2/`),
- `stripe-checkout` is redeployed with the new `shared.ts` (server version 4; source in `supabase/functions/stripe-checkout/`).
  `stripe-portal` and `ai-withdraw` use only the account id, not the e-mail, so they were left as they were.
- The site code is published. `aiLive` is still `false`: nothing is sent to fal until the founder decides.

**To switch on (in this order, once the Supabase project is awake):**
1. Deploy `firebase-login` (verify_jwt false) and `generate` v3, each with the new `shared.ts`. (Done 3 Dec.)
2. Redeploy `stripe-checkout` with the new `shared.ts` (real e-mail for receipts). (Done 3 Dec.)
3. Check once: sign in on the site, call `firebase-login`, see the account appear under Authentication > Users. The session is
   made with an e-mail link that is never sent, so Authentication > Providers > Email must stay on (it is by default).
4. Then `aiLive: true` in `assets/js/config.js` (founder's decision; from then on each picture costs fal money).

## 16. Free placement and "this instead of that" (founder 7 dec; deployed as `generate` version 6, checked 8 dec)

**Status 8 Dec:** the deployed `generate` (version 6, verify_jwt true) is the same code as `supabase/functions/generate/`.
`aiLive` is `true` on the site since 7 Dec. Limits in the database: free 5 a month (5 a day), Plus 100 (30 a day), and
`monthly_cap_usd` 190 stops all pictures for the month at that cost. No picture had been made yet on 8 Dec.
Small later fix (not deployed): check that fal's image download answered ok before storing it.

The founder: the point may be put anywhere, and a point on something that is already in the photo means that the AI takes
that thing away and puts the chosen product there.

- Client (`room.js`, live on the site): `R.movePin` no longer snaps, sends a thing to the floor or rules a surface out. Each pin
  now also carries `over` (true when the point is on something the sample room's map knows stands in the photo), and
  `surface` is what is at the point, whatever the product is.
- Server (`supabase/functions/generate/index.ts`, proposal): `parsePins` reads `over`; `placePrompt` no longer says "only add".
  It tells the model to remove an object of the same sort at a marked point, rebuild what was behind it, and then put the
  product there; a pin with `over` says so on its own line. Large furniture the product stands on stays.
- Not tested against the model yet: run the place-test prompts (12.3) with a point on the sovrum lamp and on a rug before
  `aiLive` is switched on. If the model leaves traces, the next step is a mask round (inpaint the object away first, then place).

## 17. Ten free pictures and Studio Pro (founder 10 dec; database and Stripe functions changed 10 dec)

The founder: "ge 10 gratis bilder i månaden och skapa också ett till abonnemang som studio plus fast ett konto utan
begränsningar på antalet genereringar och sätt ett pris på typ 499kr per månad".

**Done on the server 10 Dec (the SQL is kept in `supabase/migrations/20261210_ai_studio_v3_pro_plan.sql`):**
- `plans`: a new column `unlimited`. `free` is now 10 pictures a month and 10 a day (was 5 and 5); this December's free
  grants made at 5 were topped up to 10. A new plan `pro` ("Studio Pro", 499 kr, `unlimited` true, `daily_cap` 100,
  `free_play` true). `plus` is unchanged (99 kr, 100 a period, 30 a day).
- `ai_reserve`: a plan with `unlimited` takes no credit; the picture is only recorded. The day's ceiling and the month's
  cost ceiling (`monthly_cap_usd`, 190) hold for every plan.
- `ai_status`: also returns `unlimited`, `monthly_images` and `price`; `period_end` and `withdraw_until` for every paid
  plan (was only `plus`). For an unlimited plan `balance` is what is left of today's ceiling and `quality_left` is 0.
- `ai_withdraw_quote`: every paid plan can withdraw within 14 days. Plus: the share used is pictures of 100 (as before).
  Pro: the share of the period that has passed.
- Checked in one rolled-back transaction: free 10 then 9; edit locked on free; Pro makes 20 pictures with no ledger rows
  and is stopped at its day's ceiling; Pro three days into a period gets 449 kr back; Plus with 10 of 100 used gets 89 kr.

**Edge functions (source in `supabase/functions/`):**
- `stripe-checkout` version 6: takes `plan` ("plus" by default, so the published site keeps working). A plan without a
  Stripe price gets one made the first time someone buys it (499 kr a month, tax inclusive, lookup key
  `rumiq_pro_monthly_499`) and the id is stored in `plans.stripe_price_id`. The subscription carries `plan_id`.
- `stripe-webhook` version 5 (its source is now in the repo too): the plan is read from the price the subscription pays
  for, else from `plan_id`, else `plus`. A paid invoice grants pictures only for a plan with a count.
- `stripe-portal`, `ai-withdraw`, `generate`: not changed.
- Both functions were run from disk against a mocked Stripe and database (32 checks, among them the signature check).
  They have **not** been run against the real Stripe.

**Found on 10 Dec, and it stops every subscription, Studio Plus too:** `stripe-webhook` answers `not_configured`. That
means `STRIPE_WEBHOOK_SECRET` or `STRIPE_SECRET_KEY` (or both) is missing among the function secrets in Supabase.

**For the founder, before anyone can subscribe:**
1. In Supabase, Edge Functions, Secrets: `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
2. In Stripe, a webhook to `https://viiqzkuwmhnnhtlcwlpi.supabase.co/functions/v1/stripe-webhook` with the events
   `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`.
3. In Stripe's customer portal settings: let customers switch between the two prices (the site says "Byt abonnemang under
   Konto"). Set a change to the cheaper plan to take effect at the end of the period, so the next invoice grants Plus its pictures.
4. Buy each plan once (Stripe's test mode first) and look at the account page afterwards.

**Money, for the founder to decide:**
- A picture costs about 0.05 USD. Studio Pro at 499 kr pays for roughly 700 to 900 pictures a month. Someone who uses the
  whole ceiling every day (3 000 a month) costs about 150 USD.
- `monthly_cap_usd` (190) is for everyone together. One heavy Studio Pro customer can use most of it, and then nobody gets
  pictures until the next month. Raise it when the first Studio Pro customers come; `daily_cap` for `pro` is the other knob.
- The day's ceiling (100) is said on the page and in the terms, and the page does not use the word "obegränsat".

## 18. Fråga RumIQ med riktig AI (förslag 18 dec, inget är deployat)

Grundaren 18 dec: chatten ska svara på allt inom inredning och allt om RumIQ, "som i Skål & Co och Tufsa".
Det som är byggt och publiceras med sajten:

- **Knappen "Fråga RumIQ"** finns på alla sidor utom kassan, Mitt rum, Svep, inloggningen och stylistens egen sida (`assets/js/ask.js`).
- **Samma motor och samma samtal som stylisten** (`RQ.chatMount` i `studio.js`).
- **Kunskapsbanken** (`assets/js/kunskap.js`) svarar utan server och utan kostnad:
  - sajten, verktygen, abonnemangen, frakt, retur och konto (siffrorna läses från `config.js`)
  - inredningsråd
- Texten säger ärligt att svaren kommer från RumIQs egen kunskapsbank, inte från en AI-tjänst.

Förberett, men avstängt:

1. **Serverfunktionen `supabase/functions/stylist-chat`** (kopiera `shared.ts` bredvid som för de andra).
   - Den läser vad AI:n får veta från butikens egen adress, `assets/chat-kb.json`. Filen skrivs av det fulla bygget med fakta, råd, sidor och katalog.
   - Webbläsaren skickar bara samtalet. Ingen kan alltså använda funktionen som en gratis allmän AI.
   - Svaren valideras: bara produkter som finns och bara sidor som finns.
   - Faller tillbaka på en annan modell vid avböjd fråga (`fallbacks: "default"`).
2. **Klienten** frågar servern bara när `RQ_CONFIG.studio.chatLive` är `true` i `config.js`. Är servern av, långsam (25 s) eller trasig svarar kunskapsbanken som i dag. Med AI på står det "Svaren skrivs av en AI. Den kan ta fel ...".

### 18.1 Att slå på (grundaren bestämmer)
1. Skapa en API-nyckel hos Anthropic och lägg den själv som hemlighet `ANTHROPIC_API_KEY` i Supabase (Edge Functions > Secrets). Klistra aldrig in den i chatt eller kod.
2. Deploya `stylist-chat` med `verify_jwt` av, eftersom gäster också får fråga. Kopiera `shared.ts` med.
3. Sätt `chatLive: true` i `assets/js/config.js`, kör ett fullt bygge och publicera.

### 18.2 Kostnad (uppskattning, priser 2026-11)
Modellen är `claude-opus-5-5` med låg tankenivå (`effort: low`), och kunskapen cachas. Den kan bytas med hemligheten `CHAT_MODEL`.

| Modell | Kostnad per fråga |
|---|---|
| `claude-opus-5-5` (förvald) | cirka 0,02–0,03 USD, alltså runt 25 öre |
| `claude-haiku-5-5` | cirka 1 öre, men svaren blir enklare |

Underlaget för uppskattningen:
- Kunskapen är cirka 25 000 token (`chat-kb.json` är cirka 80 kB med 164 inredningsråd och 33 produkter), cachad till 0,20 USD per miljon. Första frågan efter fem minuters tystnad skriver cachen och kostar cirka 0,13 USD.
- Samtalet är cirka 1 000 token.
- Svaret är cirka 800 token, till 20 USD per miljon.

Taken:
- 30 frågor per adress och timme (`CHAT_PER_HOUR`).
- 500 frågor per dygn för hela butiken (`CHAT_PER_DAY`). Med Opus blir det högst cirka 15 USD per dygn.

### 18.3 Inte gjort
- Taken räknas i minnet och nollställs när funktionen startar om. En riktig spärr behöver en tabell i Postgres, och den skrivs först när grundaren säger till.
- Svaren loggas inte. Ska frågorna sparas för att förbättra butiken behövs ett beslut om samtycke och lagringstid.

## 19. Nyhetsbrev till Shopify (förslag 19 dec, inget är deployat)

Grundaren 19 dec: mejl ska kännas lyxiga och enkla, och utskick om nya produkter ska få kunder att komma tillbaka.
Mejlen själva finns i `docs/overlamning/mejl/` (se `docs/overlamning/mejl.md`). Det här avsnittet gäller bara hur adresserna kommer till Shopify.

Byggt och publiceras med sajten:
- Sidfotens formulär, väntelistan och kryssrutan "Ja tack, skicka nyheter ..." när man skapar konto sparar som i dag i tabellen `waitlist` (`consent: true`).
- Under formuläret i sidfoten står "Nyheter och inspiration ibland. Avsluta när du vill." med länk till integritetspolicyn. Policyn säger att utskicken går från e-handelsplattformen och hur man avslutar.
- Min profil > Inställningar har kvar "Nyheter och inspiration via e-post" (`profiles.marketing`).

Förberett, men avstängt:
1. **Serverfunktionen `supabase/functions/newsletter`** (kopiera `shared.ts` bredvid som för de andra).
   - `subscribe`: sparar adressen i `waitlist` och, när Shopify är kopplat, skapar eller uppdaterar kunden i Shopify med e-postmarknadsföring `SUBSCRIBED` (`SINGLE_OPT_IN`) och taggarna `rumiq-nyhetsbrev`, `lista:<lista>` och `stil:<stil>` från Svep.
   - `unsubscribe`: bara den inloggade kunden, för sin egen adress (adressen tas från inloggningen, inte från anropet).
   - Högst 8 anrop i timmen per adress (`NEWS_PER_HOUR`). Går Shopify inte att nå sparas adressen ändå och kunden får sitt tack.
2. **Klienten** skickar till funktionen bara när `RQ_CONFIG.newsletter.live` är `true` i `config.js`. Annars sparas allt som i dag.

### 19.1 Att slå på (grundaren bestämmer)
1. I Shopify: Inställningar > Appar > Utveckla appar. Skapa en egen app med behörigheterna `read_customers` och `write_customers`, installera den och kopiera Admin API-nyckeln.
2. Lägg själv in hemligheterna i Supabase (Edge Functions > Secrets): `SHOPIFY_STORE` (till exempel `rumiq.myshopify.com`) och `SHOPIFY_ADMIN_TOKEN`. Klistra aldrig in nyckeln i chatt eller kod.
3. Deploya `newsletter` med `verify_jwt` av, eftersom gäster också skriver upp sig. Kopiera `shared.ts` med.
4. Sätt `newsletter: { live: true }` i `assets/js/config.js`, kör ett fullt bygge och publicera.
5. Adresser som redan finns i `waitlist`: exportera dem som CSV och importera under Kunder > Importera, med kolumnen "Accepts Email Marketing" = `yes`. Bara rader med `consent = true`.

### 19.2 Kostnad
Ingen extra kostnad för funktionen. Shopify Messaging har ett antal gratis mejl i månaden och tar sedan betalt per mejl; se priset i Shopify innan första stora utskicket.

## 20. Skapa fritt: bildchatten i Studio (påslaget 24 dec)

Grundaren 23 dec: en öppen bildchatt i Studio, där kunden lägger in ett foto av rummet, huset, tomten eller uteplatsen, skriver vad
som ska ändras och får en bild med före och efter. Den ska vara kopplad till sortimentet men också fungera för annat, till exempel
en ny fasadfärg eller trädgård.

Migrationen är körd, `skapa` är deployad och `createLive` är `true` (grundarens ja 24 dec). Med `false` skickas ingenting och sidan säger det.
1. **Databasen: `supabase/migrations/20261223_skapa_fritt.sql`.**
   - Läget `create` tillåts i `generations`.
   - `plans.create_images`: hur många av månadens bilder som får gå till Skapa fritt. Gratis = 3, Plus och Pro = alla (null).
   - `ai_reserve` och `ai_status` känner till läget. Mitt rum fungerar som förut. Filen går att köra två gånger.
2. **Serverfunktionen `supabase/functions/skapa`** (med `shared.ts` bredvid).
   - Tar emot text (högst 600 tecken), plats, foto, högst fyra produkter, en utpekad punkt och de senaste önskningarna.
   - Kundens text sparas aldrig i databasen. Olämpliga önskningar stoppas innan något dras. Går bilden inte att göra lämnas den tillbaka.
   - Produktbilderna hämtas bara från butikens egen adress.
   - Kunden kan bara skicka en bild i taget, och samma nyckel dras aldrig två gånger.

### 20.1 Så slogs det på (punkt 4 återstår)
1. Kör migrationen.
2. Deploya `skapa` med `shared.ts`, `verify_jwt` som för `generate`. Nyckeln till fal finns redan där.
3. Sätt `createLive: true` i `assets/js/config.js`, kör ett fullt bygge och publicera.
4. Gör en riktig bild av ett rum och en av ett hus och titta på resultatet, innan sidan lyfts fram i reklam.

### 20.2 Kostnad (fal, kontrollerat 23 dec)
| Modell | Per bild (1K) | Används av |
|---|---|---|
| `fal-ai/nano-banana-2/edit` | 0,08 USD | Mitt rum till och med 23 dec |
| `google/nano-banana-2.1/edit` | cirka 0,044 USD, plus lite för tänkandet | Skapa fritt (`create_model`) och Mitt rum (`fal_model`) sedan 24 dec |

- Skapa fritt sparar den verkliga kostnaden från svaret, så att månadstaket (`monthly_cap_usd`, 190) räknas rätt.
- **Studio Plus är 50 bilder i månaden sedan 24 dec** (tidigare 100), i `plans.monthly_images` och `plusImages`. En kund som använder
  alla kostar omkring 2,50 USD. Ångerrätten räknas på bilderna: 5 av 50 använda ger 90 procent tillbaka.

### 20.3 Provat och inte provat
- Provat i en egen Postgres: gränserna för gratis, Plus och Pro, återlämnade bilder, och att Mitt rum är oförändrat.
- Provat med låtsad bildtjänst: önskan, foto, produkter, fel, olämpligt och dubbla anrop.
- **Inte provat:** en riktig bild. Ingen har ännu gjorts på servern, varken här eller i Mitt rum.
- Studio Pro har ingen `stripe_price_id` ännu och går därför inte att köpa.

## 21. Foton raderas efter 30 dagar (igång sedan 24 dec)

Sajten lovar att rumsfotot raderas efter 30 dagar. Funktionen `ai-cleanup` fanns, men inget startade den före 24 dec (inga foton var
sparade då). Så här är det löst:

1. Kör `supabase/migrations/20261223_radera_foton.sql`. Den slår på schemaläggningen, gör en nyckel i databasens valv och startar
   raderingen varje natt.
2. Deploya `supabase/functions/ai-cleanup` (med `shared.ts`, `verify_jwt` av). Den läser nyckeln ur valvet i stället för `CRON_SECRET`.
3. Kontrollera: anrop utan nyckel ger 403, och `select * from net._http_response` visar 200 efter första natten.

Provat 24 dec: anrop utan nyckel ger 403, databasens eget anrop ger 200 (`{"removed":0}`, det fanns inget att radera). Jobbet går 02.17 UTC.

## 22. Säg som det är när bildtjänsten ligger nere (driftsatt 27 dec: `generate` version 7, `skapa` version 2)
27 dec kl. 10.48 UTC svarade fal `403 User is locked. Reason: Exhausted balance` på den första riktiga bilden. Kunden fick "Bilden kunde
inte skapas just nu" och rådet att försöka igen, vilket inte kan hjälpa. Sajten känner redan till svaret `paused` (texten i `ERR` i
`ai.js`, ingen Försök igen-knapp). Servern skickar det nu. Databasen ändrades inte.

`generate/index.ts`, i `catch (e)` längst ned:

    const m = String((e as Error)?.message || e), paused = /^provider (401|402|403):/.test(m);
    await db.rpc("ai_fail", { p_gen: gen, p_error: m });
    return json({ error: paused ? "paused" : "provider_failed" }, paused ? 503 : 502);

`skapa/index.ts`, i `catch (e)` längst ned: samma `paused`, efter `not_allowed`.

Felet står i `generations.error`, så det syns vilka försök som stoppades:

    select created_at, mode, error from generations where status = 'failed' order by created_at desc limit 20;

## 23. AI-bilderna i kontot: `ai-library` (driftsatt 27 dec, version 1)

Koden: `supabase/functions/ai-library/` (`index.ts` och samma `shared.ts` som de andra). `verify_jwt` på. Databasen ändras inte: uppgifterna ligger i `generations.edit.lib`.

- `keep`: kunden sparade bilden. Vi minns projekt, rum, nummer och saker, och kopierar rumsfotot till `results/{kund}/{bild}-before.*`, så att bilden före finns kvar när fotot raderas efter 30 dagar. Kundens text tas aldrig emot.
- `list`: kundens sparade bilder, högst 200, med adresser som gäller en timme.
- `delete` och `clear`: tar bort bilden, bilden före och fotot. Raden är kvar som kvitto på att en bild användes.
- Varje fråga gäller bara den inloggades egna rader. Nattjobbet `ai-cleanup` tar bort filerna när kontot tas bort.
- Provad lokalt med låtsad databas: 12 av 12. På servern: 401 utan inloggning, och frågan mot databasen går igenom. Ingen riktig bild har sparats än, eftersom ingen har blivit klar (saldot hos fal).

Ångra: sätt `serverLibrary: false` och publicera, då gäller bara enheten igen.

## 24. Öppen butik: det webbläsaren själv frågar Shopify (byggt 29–30 dec, vilar tills `open: true`)

`assets/js/shopify.js`. Ingen egen server behövs. Allt går med den publika Storefront-nyckeln.
- Dagens pris och lager på kort, produktsida och i varukorgen.
- Steget till kassan: en ny varukorg i Shopify med rabattkoder (`LOOK-…`, `SVEP`), och kunden skickas till Shopifys kassa. Svarar Shopify inte står varukorgen kvar och kunden får veta det.
- Tacksidan `/tack/`: varukorgen är borta i Shopify när köpet är klart, så då töms den på sajten också.
- Presentkort: köps för sig, till sig själv eller till någon annan med hälsning och datum (Shopify skickar kortet).
- Spåra: länk till kundkontot i Shopify (`shopify.account`).

## 25. Inkorgen: `inkorg` (förslag 30 dec, inget är deployat)

Kod: `supabase/functions/inkorg/`. Databas: `supabase/migrations/20261230_inkorg.sql` (tabellerna `inbox` och `votes`, och en rensning som tar bort meddelanden efter 12 månader och ångringar efter 24).
Tar emot **Ångra avtalet**, Kontakt, idéer och röster, och svarar kunden med ett kvitto via e-post. Lagen kräver sedan 19 juni 2026 att en ånger på nätet går att göra i två steg utan
inloggning och bekräftas skriftligt. Utan inkorgen skriver sidan i stället ett färdigt mejl åt kunden, och `tools/redo.py` stoppar öppningen.

Så slås den på, efter grundarens ja:
1. Grundaren skapar ett konto hos Resend, verifierar domänen och lägger själv in `RESEND_API_KEY` i Supabase.
2. Hemligheterna `INBOX_TO` (dit meddelandena ska) och `INBOX_FROM` (`RumIQ <hej@rumiq.se>`). `SITE_ORIGIN` måste vara sajtens adress. `RETURN_ADDRESS` (samma som `company.returnAddress`) gör att kvittot på ångran säger vart varan ska skickas.
3. Kör migrationen, driftsätt med `verify_jwt` **av** (kunden ska kunna ångra utan inloggning).
4. `inbox.live: true` i `config.js`, bygg och prova en ånger och ett meddelande på riktigt.

Provad här med låtsad databas och låtsad e-post: `test/inkorg.py`. Ångra: `inbox.live: false`.

## 26. Tillbaka i lager: `lager` (förslag 30 dec, inget är deployat)

Kod: `supabase/functions/lager/`. Databas: `supabase/migrations/20261230_lager.sql` (ett schemalagt jobb klockan 06.12 UTC, inga nya tabeller).
"Få ett mejl när den är tillbaka" sparas redan i `waitlist` som `Produkt: <adress>`, eller `Produkt: <adress>/<färg eller storlek>` när saken finns i flera. Jobbet frågar Shopify vilka av sakerna som går att köpa igen, mejlar var och en en gång på det språk
kunden läste sajten på, och tar sedan bort adressen. Kommer saken inte tillbaka på ett halvår tas adressen bort ändå. Högst 80 mejl per morgon.

Så slås den på, efter grundarens ja: `SHOPIFY_STORE`, `SHOPIFY_STOREFRONT_TOKEN`, samma Resend-hemligheter som avsnitt 25, `SITE_URL`; driftsätt med `verify_jwt` **av** (jobbet visar sin egen nyckel ur
valvet, som `ai-cleanup`), och kör migrationen. Provad i `test/inkorg.py`, och frågan till Shopify är kontrollerad mot deras schema. Ångra: `select cron.unschedule('lager-mejl');`.

## 28. Uppsagt abonnemang och borttaget konto (driftsatt 31 dec)

Tre fel som syns först när Stripe är påslaget. Därför ska det här in **innan** nycklarna läggs in.

- **Kontot tas bort men abonnemanget fortsätter.** `delete_my_account` tar bort kunden här, men Stripe får aldrig veta det och kortet
  fortsätter att debiteras. Sajten frågar nu servern först och ber kunden säga upp abonnemanget. Servern säger också nej (`subscription_running`).
- **Den som har sagt upp får läsa "Förnyas".** Stripe låter abonnemanget vara `active` tills perioden är slut. Ny kolumn `subscriptions.ends_at`,
  som `ai_status` skickar med. Sajten skriver då "Gäller till" och att inga fler pengar dras.
- **Ett gammalt abonnemang kan skriva över ett nytt.** Stripe skickar ibland besked sent eller en gång till. `stripe-webhook` hoppar nu över
  besked om ett avslutat abonnemang när kunden har ett nytt som gäller.

Databas: `supabase/migrations/20261231_abonnemang_slut.sql` (en ny kolumn och två funktioner, inga rader ändras). Kod: `stripe-webhook/index.ts`.
Ordning: kör migrationen först, driftsätt sedan `stripe-webhook` med `verify_jwt` **av**. Provat med låtsad databas i `test/betalning.py`.
Ångra: driftsätt version 5 av `stripe-webhook`; kolumnen kan ligga kvar.

`SITE_URL` måste vara sajtens hela adress med mapp (`https://adamkajlindberg-22.github.io/rumiq-storefront`, senare den egna domänen).
Annars skickar Stripe tillbaka kunden till en sida som inte finns.

## 29. Skydd för de betalande kunderna och databasen (driftsatt 31 dec)

Servern lästes igenom den 31 december. Grunden är bra: varje kund kan bara läsa sina egna rader, ingen kan ge sig själv bilder eller ett
abonnemang, bilderna ligger i privata lådor och städningen har gått varje natt utan fel. Det här saknas:

- **Gratiskonton kan ta slut på allas bilder.** Alla delar samma månadstak (190 dollar, ungefär 3 800 bilder). Den som skapar många
  gratiskonton kan tömma det, och då stannar även den som betalar. Gratisbilderna får ett eget tak: 95 dollar i månaden och 200 bilder
  per dygn (`free_cap_usd`, `free_images_per_day`). Kunden får då veta det och kan fortsätta med Studio Plus.
- **Ett andra lås på tabellerna.** Webbläsaren har i dag fler rättigheter än den använder. Reglerna stoppar det, men rättigheterna tas bort också.
- **Ingen kan fylla databasen.** Högst 500 anmälningar och 20 000 svep i timmen, och en gräns för hur mycket en profil rymmer.
- **Lådorna tar bara emot bilder**, högst 20 MB.
- **Ett ångrat abonnemang kan betalas tillbaka två gånger.** Om Stripe är nere mitt i och kunden försöker igen efter mer än ett dygn.
  `ai-withdraw` tittar nu först om pengarna redan har gått tillbaka, och blir klar även om abonnemanget redan är avslutat.

Databas: `20261231_skydd.sql`. Kod: `generate`, `skapa` (deras `shared.ts` känner igen `free_cap`) och `ai-withdraw`.
Provat i `test/databas.py` (hela databasen byggs upp från kopian `supabase/skema.sql`) och `test/vakt.py`.
Ångra: höj `free_cap_usd` till samma som `monthly_cap_usd`, och `free_images_per_day` till 100000.

**Du ställer in själv i Supabase** (Authentication, Sign In / Providers): stäng av "Allow new users to sign up". Kunderna loggar in via
sajten, och `firebase-login` skapar kontot åt dem, så ingen riktig kund använder den vägen. I dag kan vem som helst skapa konton där.

När abonnemangen blir många: höj `monthly_cap_usd` i takt med dem. 50 bilder i Studio Plus kostar högst ungefär 2,50 dollar per kund.

## 30. Vakten: ett mejl när något slutar fungera (förslag 31 dec, inget är deployat)

Saldot hos fal var slut i flera dagar utan att någon fick veta det. `vakt` tittar två gånger i timmen och mejlar dig när:
bildtjänsten säger nej, många bilder misslyckas, tre fjärdedelar av månadens tak är använt, taket är nått, gratisbilderna är slut, kunders foton inte har
raderats i tid, eller ett meddelande eller ångrat köp aldrig har mejlats till dig. Samma sak sägs högst en gång per dygn, taken en gång per månad.

Databas: `20261231_vakt.sql`. Kod: `vakt` med `verify_jwt` **av** (den kontrollerar en egen nyckel). Behöver `RESEND_API_KEY` och `INBOX_FROM`
som inkorgen (avsnitt 25), och `INBOX_TO` eller `VAKT_TO`. Stäng av: `select cron.unschedule('vakt');`

## 31. Ordningen för servern: 1–3 klara, 4–7 väntar

**Klart 31 december (grundarens ja):** `generate` 8, `skapa` 3, `ai-library` 2, `ai-withdraw` 5, `stripe-webhook` 6, och databasändringarna
`abonnemang_slut` och `skydd`. Varje uppladdad fil är jämförd tecken för tecken med den testade, och funktionerna i databasen likaså.
Provat på den riktiga databasen med en påhittad kund, där allt rullades tillbaka: anmälan och svep som gäst, saldo, en bild som misslyckas ger
tillbaka sin bild, gratistaket stoppar gratis men inte den som betalar, konto med löpande abonnemang går inte att ta bort, uppsagt visar slutdatum.
Inte provat: en riktig AI-bild (kräver ett konto, och en kostnad hos fal) och ett riktigt köp (Stripe-nycklarna saknas).
Backa: driftsätt den förra versionen ur git (`git show 16a43cd:supabase/functions/generate/index.ts` och så vidare). Kolumnen `ends_at` kan ligga kvar.

| Steg | Vad | Varför i den ordningen |
|---|---|---|
| 1 (klart) | Driftsätt `generate`, `skapa`, `ai-library` (avsnitt 27 och 29) | De känner igen de nya svaren innan databasen börjar ge dem |
| 2 (klart) | Databasen: `20261231_abonnemang_slut.sql`, `20261231_skydd.sql` | |
| 3 (klart) | Driftsätt `stripe-webhook` (`verify_jwt` av) och `ai-withdraw` (`verify_jwt` på) | Före Stripe-nycklarna |
| 4 | **Du:** konto hos Resend, och `RESEND_API_KEY`, `INBOX_FROM`, `INBOX_TO` i Supabase | Behövs för steg 5 |
| 5 | Databasen: `20261230_inkorg.sql`, `20261230_lager.sql`. Driftsätt `inkorg` och `lager` (`verify_jwt` av) | Lagens krav på ånger |
| 6 | Driftsätt `vakt` (`verify_jwt` av) och kör `20261231_vakt.sql` | Sist, den tittar på allt det andra |
| 7 | Kontroll: ett försök med varje funktion, loggarna, och en ny kopia till `supabase/skema.sql` | |

## 27. Rätt storlek och färg i AI-bilden (driftsatt 31 dec)

Sajten skickar nu vilken storlek eller färg kunden valde (`v`), dess namn, färg och mått, och adressen till bilden av just den (`cut`).
Den förra versionen brydde sig bara om det i Placera och skapa (`pins`). I Justera själv och Skapa fritt hämtade den alltid produktens första
bild, så en grön kudde kunde bli beige.

- `generate/index.ts`: `scene` tar emot `v`, `name`, `colour`, `size` och `cut`. Referensbilden är den valda. `v` sparas med bilden.
- `skapa/index.ts`: samma sak för `products`.
- `ai-library/index.ts`: `v` får gå till 250 (förut 20), eftersom en produkt i Shopify kan ha många varianter.
- Bilder hämtas fortfarande bara från butikens egen mapp (`refUrl`). En äldre sida som bara skickar namnet fungerar som förut.
- Databasen ändras inte.

Provat: `python3 test/ai_server.py` (43 av 43, med låtsad databas och bildtjänst). 
Ångra: driftsätt den förra versionen (`generate` 7, `skapa` 2, `ai-library` 1).
