// RumIQ Studio: turn the customer's Mitt rum arrangement into an AI photo.
// Version 3 (founder 3 dec): Placera och skapa sends numbered points only ("pins"). For each point the AI decides
// itself how the product is placed (standing, lying flat, folded, draped, hung), from what it is, its real size
// against the room's scale and what is at that point in the photo. See docs/overlamning/studio-server.md 12 and 12.6.
// POST { idem, mode: "place"|"edit", scene: [{h, x, y, w, flip}], edit?, room: dataURL, guide: dataURL, pins?, room_info? }
// -> { id, url } | { error }. Credits and limits are enforced in Postgres (ai_reserve); failures refund (ai_fail).
// Without pins (older clients, Mitt rum editor) it behaves exactly as version 2: room + guide + cut-outs.
import { admin, CORS, dbError, env, getUser, json, siteUrl } from "./shared.ts";

const EDITS: Record<string, Record<string, string>> = {
  wall: { vit: "paint the walls a warm white", salvia: "paint the walls a soft sage green", sand: "paint the walls a light sand beige", gra: "paint the walls a calm light grey", terrakotta: "paint the walls a muted terracotta", natt: "paint the walls a deep navy blue" },
  floor: { ljusek: "make the floor light oak planks", morkek: "make the floor dark smoked oak planks", kalksten: "make the floor pale limestone tiles", betong: "make the floor smooth grey concrete" },
  light: { morgon: "soft low morning sunlight from the window", dag: "bright even daylight", kvall: "warm evening light with the lamps switched on" },
  style: { skandinavisk: "a calm Scandinavian style", mjuk: "a soft, cosy style with layered textiles", minimalistisk: "a minimalist style with fewer objects", klassisk: "a classic, timeless style" },
};
/* base64 chars per image */
const MAX_IMG = 3_500_000;
/* the shop's own address: cut-outs are only ever fetched from here, never from an address the browser chooses */
const PAGES = "https://adamkajlindberg-22.github.io/rumiq-storefront";
const site = () => siteUrl() || PAGES;
const clean = (s: unknown, n = 60) => String(s ?? "").replace(/[×✕]/g, "x").replace(/[^\p{L}\p{N} ,&\-.]/gu, "").slice(0, n);
const dataUrlBytes = (d: string) => {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(d || "");
  if (!m || m[2].length > MAX_IMG) return null;
  return { type: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
};

function prompt(mode: string, scene: any[], edit: Record<string, string> | null, withRefs: boolean) {
  /* names and colours are cleaned (clean): letters, digits and a few marks, never a sentence of the browser's own making */
  const products = scene.map((p, i) => `${i + 1}) ${p.name}${p.colour ? ` in ${p.colour}` : ""}${p.size ? `, real size ${cmText(p.size)}` : ""}`).join("; ");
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

/* ---------------------------------------------------------------- Placera och skapa: numbered points (12.2, 12.6) */
const SURF = new Set(["golv", "bord", "vagg", "sang", "soffa"]);
const KINDS = new Set(["surface", "floor", "cushion", "throw", "bedding", "wall", "rug", "window"]);
const HANDLE = /^[a-z0-9-]{2,60}$/, HEX = /^#[0-9a-f]{6}$/i;
const num = (v: unknown, lo: number, hi: number) => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
/* the product's own room picture from the site (pin.cut), else its cut-out */
const refUrl = (p: any) => {
  const c = String(p.cut || "");
  const own = [site(), PAGES].some((b) => c.startsWith(b + "/assets/img/cut/")) && /^[A-Za-z0-9:/._-]+\.webp$/.test(c) && !c.includes("..");
  return own ? c : `${site()}/assets/img/cut/${p.h}.webp`;
};
/* measurements in cm, or null */
const cmOf = (z: any) => { const s = z && typeof z === "object" ? Object.fromEntries(["w", "h", "d"].map((k) => [k, num(z[k], 1, 1000)]).filter(([, v]) => v != null)) : {}; return Object.keys(s).length ? s : null; };
function parsePins(raw: unknown) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const pins = raw.slice(0, 5).map((p: any) => {
    if (!p || !HANDLE.test(String(p.h)) || !SURF.has(p.surface)) return null;
    const x = num(p.x, 0, 100), y = num(p.y, 0, 100); if (x == null || y == null) return null;
    return { h: String(p.h), v: num(p.v, 0, 250) ?? 0, x, y, surface: p.surface as string, size: cmOf(p.size),
      scale: { cmPerPct: num(p.scale?.cmPerPct, 0.1, 100), sure: p.scale?.sure === true }, w: num(p.w, 0.5, 100),
      name: clean(p.name, 60) || String(p.h).replace(/-/g, " "), tone: HEX.test(String(p.tone)) ? String(p.tone) : null, colour: clean(p.colour, 30),
      kind: KINDS.has(p.kind) ? p.kind as string : null, surfaceSure: p.surfaceSure !== false, over: p.over === true, cut: String(p.cut || "") };
  });
  return pins.every(Boolean) ? pins as any[] : null;
}
const MAPS = new Set(["vardagsrum", "sovrum", "kok", "hall", "badrum", "hemmakontor"]);
function parseInfo(raw: any) {
  const r = raw && typeof raw === "object" ? raw : {};
  const known = r.known && typeof r.known === "object" ? { cm: num(r.known.cm, 1, 2000) } : null;
  return { type: /^[a-z]{2,20}$/.test(String(r.type)) ? String(r.type) : null, sample: r.sample === true, map: MAPS.has(String(r.map)) ? String(r.map) : null, known: known && known.cm ? known : null };
}

/* sample rooms: named things the place text can refer to (from room.js MAPS; x/y in % of the photo) */
const ANCHORS: Record<string, { name: string; x: number; y: number; surface: string }[]> = {
  vardagsrum: [{ name: "the oak side table", x: 78, y: 68, surface: "bord" }, { name: "the sofa", x: 62, y: 66, surface: "soffa" },
    { name: "the round mirror", x: 62, y: 38, surface: "vagg" }, { name: "the window with linen curtains", x: 93, y: 60, surface: "vagg" }],
  sovrum: [{ name: "the bedside table", x: 14, y: 70, surface: "bord" }, { name: "the bed", x: 50, y: 70, surface: "sang" }],
  kok: [{ name: "the kitchen worktop", x: 60, y: 62, surface: "bord" }],
  hall: [{ name: "the bench", x: 49, y: 68, surface: "bord" }, { name: "the chest of drawers", x: 10, y: 60, surface: "bord" }],
  badrum: [{ name: "the vanity beside the basin", x: 38, y: 59, surface: "bord" }, { name: "the shelf", x: 48, y: 33, surface: "bord" }],
  hemmakontor: [{ name: "the desk", x: 66, y: 63, surface: "bord" }],
};
const KNOWN_SIZES: Record<string, string> = {
  vardagsrum: "the sofa is about 200 cm wide and the side table about 55 cm high", sovrum: "the bed is 160 cm wide",
  kok: "the worktop is 90 cm high", hall: "the bench is about 110 cm wide", badrum: "the basin is about 60 cm wide", hemmakontor: "the desk is about 75 cm high",
};
const ROOM_EN: Record<string, string> = { vardagsrum: "living room", sovrum: "bedroom", kok: "kitchen", hall: "hallway", badrum: "bathroom", hemmakontor: "home office", uteliv: "balcony" };
const SURF_EN: Record<string, string> = { golv: "the floor", bord: "a table or other surface", vagg: "the wall", sang: "the bed", soffa: "the sofa" };
const cmText = (s: any) => s ? [s.w, s.h, s.d].filter(Boolean).map((n: number) => Math.round(n)).join(" x ") + " cm" : "";
const side = (x: number) => (x < 33 ? "on the left" : x > 66 ? "on the right" : "in the middle");
/* what the point is at: where it is, and the thing or surface there (written as "probably" when it is only a guess) */
function at(p: any, map: string | null) {
  const d = (q: { x: number; y: number }) => Math.hypot(q.x - p.x, q.y - p.y);
  const a = (map && ANCHORS[map] || []).filter((q) => q.surface === p.surface && d(q) < 22).sort((q, r) => d(q) - d(r))[0];
  const on = p.surface === "vagg" ? `on the wall${a ? " near " + a.name : ""}` : `on ${a ? a.name : SURF_EN[p.surface] || "the floor"}`;
  const pos = `about ${Math.round(p.x)} % from the left and ${Math.round(100 - p.y)} % up from the bottom of the picture, ${side(p.x)}`;
  return `point ${pos}, ${p.surfaceSure && map ? "" : "probably "}${on}`;
}
/* the AI's own default for each kind of thing; it may choose otherwise when the photo calls for it */
const USUAL: Record<string, string> = {
  surface: "usually standing on its base",
  floor: "usually standing on the floor on its base",
  cushion: "usually leaning upright against a backrest, or lying flat",
  throw: "usually draped loosely over an edge or folded neatly",
  bedding: "usually made up neatly on the bed, or folded at its foot",
  wall: "usually hung on the wall at about eye height",
  rug: "always lying flat on the floor, usually with its long side parallel to the back wall",
  window: "hanging at the window from ceiling to floor",
};
function placePrompt(pins: any[], info: any) {
  const map = info?.sample && info.map && ANCHORS[info.map] ? info.map : null, type = ROOM_EN[info?.type] || "room";
  const scale = map ? KNOWN_SIZES[map] : info?.known?.cm ? `a length the customer measured is ${Math.round(info.known.cm)} cm` : "use ordinary furniture sizes (a door is about 200 cm high, a table about 75 cm)";
  const lines = pins.map((p, i) => `${i + 1}) Image ${i + 2}, ${p.name}${p.colour ? ` in ${p.colour}` : ""}${p.size ? `, real size ${cmText(p.size)}` : ""}${p.scale?.sure ? "" : " (approximate size)"}: ${at(p, map)}${p.over ? "; an object already stands at this point: remove it and put this product in its place" : ""}${p.kind && USUAL[p.kind] ? `; ${USUAL[p.kind]}` : ""}.`);
  return [
    `Edit the FIRST image (a photo of a ${type}). Keep the rest of the room exactly as it is: same camera angle, framing, walls, window, floor, furniture, decor and the same light.`,
    "Put these products into the room, copied faithfully from the reference images (same shape, colour, material, texture and proportions). The customer marked a numbered point for each one:",
    ...lines,
    /* founder 7 dec: a point on something that is already in the photo means "this instead of that" */
    "The customer may put a point anywhere. If an object or a product of the same sort already is at a marked point (a lamp where a lamp goes, a rug where a rug goes, a picture where a picture goes, a vase, a plant, a cushion, a throw, a basket), first remove that object completely and rebuild what was behind and under it (the wall, the floor, the table top) so that no trace, outline or shadow of it is left; then put the new product there. Never show the old object and the new product side by side, and never stack the new one on top of the old one. Large furniture that the product is meant to stand or lie on (a table, a sofa, a bed, a shelf, the floor) stays.",
    "For each numbered point: decide yourself how the product is best placed there (standing on its base, lying flat, folded, draped over an edge or hung on the wall), from what the product is, its real size against the room's scale and what is at that point in the photo. Keep the size true to the given measurements.",
    /* founder 7 dec: the picture is made from the points alone; the model works out everything else */
    "Work out for each product, from the photo itself: which way it should face (turned to follow the room's perspective and the furniture it stands by, its front towards the room or the camera), at what height it belongs (a pendant from the ceiling, a picture at eye height, a table lamp on the table top), and whether it is unfolded, folded, draped, rolled out, standing or lying. A rug lies in the floor's perspective and goes under the furniture legs that stand on it; a throw follows the shape of what it lies on; a cushion sinks slightly into the sofa or bed.",
    "The products must look as if they were photographed in this room at the same moment: the same direction, colour and softness of light as in the photo, the same white balance, the same sharpness, grain and depth of field, and the same calm feeling. Lamps that are added are lit only if the other lamps in the photo are lit.",
    "Each product keeps its real physical form: textiles drape and fold softly with gravity, rigid objects stand on their base, nothing floats or bends unnaturally.",
    `Scale everything correctly relative to the room: ${scale}.`,
    "Realistic contact shadows and light that matches the room. Photorealistic interior photograph, no text, no labels, no people. Apart from the products and what they replace, nothing else is changed.",
  ].join("\n");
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
  /* v: which size or colour; cut: the picture of exactly that one (refUrl takes it only from the shop's own folder) */
  const scene = Array.isArray(b.scene) ? b.scene.filter((p: any) => /^[a-z0-9-]{2,80}$/.test(p?.h || "")).slice(0, 7).map((p: any) => ({ h: String(p.h), v: num(p.v, 0, 250) ?? 0, x: +p.x || 0, y: +p.y || 0, w: +p.w || 0, flip: !!p.flip,
    name: clean(p.name, 60) || String(p.h).replace(/-/g, " "), colour: clean(p.colour, 30), size: cmOf(p.size), cut: String(p.cut || "") })) : [];
  const edit = mode === "edit" && b.edit && typeof b.edit === "object"
    ? Object.fromEntries(Object.entries(b.edit).filter(([k, v]) => EDITS[k]?.[String(v)]).map(([k, v]) => [k, String(v)])) : null;
  const room = dataUrlBytes(b.room), guide = dataUrlBytes(b.guide);
  if (!idem || !room || !guide) return json({ error: "bad_request" }, 400);
  /* pins sent but not valid: refuse before any credit is taken, rather than guess */
  const pins = mode === "place" && b.pins != null ? parsePins(b.pins) : null;
  if (mode === "place" && b.pins != null && !pins) return json({ error: "bad_request" }, 400);
  const info = pins ? parseInfo(b.room_info) : null;

  const db = admin();
  const { data: settings } = await db.from("app_settings").select("key,value");
  const S = Object.fromEntries((settings || []).map((r: any) => [r.key, r.value]));
  const model = String(S.fal_model || "fal-ai/nano-banana-2/edit"), est = Number(S.est_cost_usd || 0.05);

  // ai_reserve is atomic: a repeated or parallel request with the same key gets created=false
  // and never reaches the image service a second time.
  const { data: res, error: rErr } = await db.rpc("ai_reserve", { p_user: user.id, p_idem: idem, p_mode: mode, p_scene: scene.map((p: any) => ({ h: p.h, v: p.v, x: p.x, y: p.y, w: p.w, flip: p.flip })), p_edit: edit, p_cost: est });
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
    /* with pins: the room photo and one reference picture per point, in point order (the guide is not sent: the model
       follows the words and the true sizes better than a pasted layout). Without pins: as version 2. */
    const refs = !pins && siteUrl() ? scene.map(refUrl) : [];
    const falBody = pins
      ? { prompt: placePrompt(pins, info), image_urls: [await sign(roomPath), ...pins.map(refUrl)], num_images: 1, output_format: "jpeg" }
      : { prompt: prompt(mode, scene, edit, refs.length > 0), image_urls: [await sign(roomPath), await sign(guidePath), ...refs], num_images: 1, output_format: "jpeg" };

    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 120_000);
    const r = await fetch(`https://fal.run/${model}`, {
      method: "POST", signal: ctrl.signal,
      headers: { Authorization: `Key ${FAL}`, "Content-Type": "application/json" },
      body: JSON.stringify(falBody),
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
    /* timed out and already refunded */
    if (!done) return json({ error: "provider_failed" }, 502);
    const { data: s } = await db.storage.from("results").createSignedUrl(resultPath, 7 * 86400);
    return json({ id: gen, url: s?.signedUrl });
  } catch (e) {
    /* the picture service itself says no (its balance is out, its key is refused): trying again cannot help, so the site says it is paused */
    const m = String((e as Error)?.message || e), paused = /^provider (401|402|403):/.test(m);
    await db.rpc("ai_fail", { p_gen: gen, p_error: m });
    return json({ error: paused ? "paused" : "provider_failed" }, paused ? 503 : 502);
  }
});
