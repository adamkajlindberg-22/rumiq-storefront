// RumIQ Studio: turn the customer's Mitt rum arrangement into an AI photo.
// POST { idem, mode: "place"|"edit", scene: [{h, name, x, y, w, flip}], edit?: {wall, floor, light, style}, room: dataURL, guide: dataURL }
// -> { id, url } | { error }. Credits and limits are enforced in Postgres (ai_reserve); failures refund (ai_fail).
import { admin, CORS, dbError, env, getUser, json, siteUrl } from "./shared.ts";

const EDITS: Record<string, Record<string, string>> = {
  wall: { vit: "paint the walls a warm white", salvia: "paint the walls a soft sage green", sand: "paint the walls a light sand beige", gra: "paint the walls a calm light grey", terrakotta: "paint the walls a muted terracotta", natt: "paint the walls a deep navy blue" },
  floor: { ljusek: "make the floor light oak planks", morkek: "make the floor dark smoked oak planks", kalksten: "make the floor pale limestone tiles", betong: "make the floor smooth grey concrete" },
  light: { morgon: "soft low morning sunlight from the window", dag: "bright even daylight", kvall: "warm evening light with the lamps switched on" },
  style: { skandinavisk: "a calm Scandinavian style", mjuk: "a soft, cosy style with layered textiles", minimalistisk: "a minimalist style with fewer objects", klassisk: "a classic, timeless style" },
};
const MAX_IMG = 3_500_000; // base64 chars per image
const clean = (s: unknown, n = 60) => String(s ?? "").replace(/[^\p{L}\p{N} ,&\-.]/gu, "").slice(0, n);
const dataUrlBytes = (d: string) => {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(d || "");
  if (!m || m[2].length > MAX_IMG) return null;
  return { type: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
};

function prompt(mode: string, scene: any[], edit: Record<string, string> | null, withRefs: boolean) {
  // Names come from the handle (a-z, 0-9, hyphen only), never from free text the browser sends.
  const products = scene.map((p, i) => `${i + 1}) ${String(p.h).replace(/-/g, " ")}`).join("; ");
  const lines = [
    "Image 1 is a photo of a customer's room. Image 2 is the same room with the products pasted in as a rough layout guide.",
    withRefs ? "The following images are the exact products, one per image, in the same order as listed." : "",
    `Products: ${products}.`,
    "Create one photorealistic photo of the room in image 1 with each product placed exactly where and exactly as large as it appears in image 2.",
    "Match the room's light direction, soft contact shadows, reflections and perspective so every product sits naturally on its surface or wall.",
    "Keep each product's shape, colour, material, pattern and proportions identical to how it looks in the guide" + (withRefs ? " and its reference image." : "."),
    "Do not add, remove or move anything else in the room. No people, no text, no logos, no watermarks.",
  ];
  if (mode === "edit" && edit) {
    const extra = Object.entries(edit).map(([k, v]) => EDITS[k]?.[v]).filter(Boolean);
    if (extra.length) lines.push(`Also: ${extra.join("; ")}. Keep all products exactly in place.`);
  }
  return lines.filter(Boolean).join(" ");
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
  const scene = Array.isArray(b.scene) ? b.scene.filter((p: any) => /^[a-z0-9-]{2,80}$/.test(p?.h || "")).slice(0, 7) : [];
  const edit = mode === "edit" && b.edit && typeof b.edit === "object"
    ? Object.fromEntries(Object.entries(b.edit).filter(([k, v]) => EDITS[k]?.[String(v)]).map(([k, v]) => [k, String(v)])) : null;
  const room = dataUrlBytes(b.room), guide = dataUrlBytes(b.guide);
  if (!idem || !room || !guide) return json({ error: "bad_request" }, 400);

  const db = admin();
  const { data: settings } = await db.from("app_settings").select("key,value");
  const S = Object.fromEntries((settings || []).map((r: any) => [r.key, r.value]));
  const model = String(S.fal_model || "fal-ai/nano-banana-2/edit"), est = Number(S.est_cost_usd || 0.05);

  // ai_reserve is atomic: a repeated or parallel request with the same key gets created=false
  // and never reaches the image service a second time.
  const { data: res, error: rErr } = await db.rpc("ai_reserve", { p_user: user.id, p_idem: idem, p_mode: mode, p_scene: scene.map((p: any) => ({ h: p.h, x: +p.x || 0, y: +p.y || 0, w: +p.w || 0, flip: !!p.flip })), p_edit: edit, p_cost: est });
  if (rErr) return dbError(rErr.message);
  const gen = res.id as string;
  if (!res.created) {
    if (res.status === "done" && res.result_path) {
      const { data: s } = await db.storage.from("results").createSignedUrl(res.result_path, 7 * 86400);
      return json({ id: gen, url: s?.signedUrl, replay: true });
    }
    return json({ error: res.status === "running" ? "in_progress" : "provider_failed" }, 409);
  }

  const roomPath = `${user.id}/${gen}-room.${room.type === "png" ? "png" : "jpg"}`, guidePath = `${user.id}/${gen}-guide.${guide.type === "png" ? "png" : "jpg"}`;
  try {
    const up1 = await db.storage.from("rooms").upload(roomPath, room.bytes, { contentType: `image/${room.type}`, upsert: true });
    const up2 = await db.storage.from("rooms").upload(guidePath, guide.bytes, { contentType: `image/${guide.type}`, upsert: true });
    if (up1.error || up2.error) throw new Error("upload");
    const sign = async (p: string) => (await db.storage.from("rooms").createSignedUrl(p, 900)).data?.signedUrl;
    const urls = [await sign(roomPath), await sign(guidePath)];
    const site = siteUrl();
    const refs = site ? scene.map((p: any) => `${site}/assets/img/cut/${p.h}.webp`) : [];

    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 120_000);
    const r = await fetch(`https://fal.run/${model}`, {
      method: "POST", signal: ctrl.signal,
      headers: { Authorization: `Key ${FAL}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: prompt(mode, scene, edit, refs.length > 0), image_urls: [...urls, ...refs], num_images: 1, output_format: "jpeg" }),
    });
    clearTimeout(t);
    if (!r.ok) throw new Error(`provider ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const out = await r.json();
    const imgUrl = out?.images?.[0]?.url || out?.image?.url;
    if (!imgUrl) throw new Error("provider returned no image");
    const img = new Uint8Array(await (await fetch(imgUrl)).arrayBuffer());
    const resultPath = `${user.id}/${gen}.jpg`;
    const up3 = await db.storage.from("results").upload(resultPath, img, { contentType: "image/jpeg", upsert: true });
    if (up3.error) throw new Error("result upload");
    const { data: done } = await db.rpc("ai_finish", { p_gen: gen, p_room: roomPath, p_guide: guidePath, p_result: resultPath, p_model: model, p_cost: est });
    if (!done) return json({ error: "provider_failed" }, 502); // timed out and already refunded
    const { data: s } = await db.storage.from("results").createSignedUrl(resultPath, 7 * 86400);
    return json({ id: gen, url: s?.signedUrl });
  } catch (e) {
    await db.rpc("ai_fail", { p_gen: gen, p_error: String((e as Error)?.message || e) });
    return json({ error: "provider_failed" }, 502);
  }
});
