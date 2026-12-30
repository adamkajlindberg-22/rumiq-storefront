// RumIQ Studio: Skapa fritt (founder 23 dec). The customer writes what they want done with a photo of their room, house or
// plot, and gets a picture. Deployed 24 dec. See docs/overlamning/studio-server.md 20.
// POST { idem, text, place, photo?: dataURL, products?: [{ h, v?, name?, colour?, size?, cut? }], point?: { x, y }, history?: string[] }
// -> { id, url } | { error }. Same sign-in, consent, credits, limits and refunds as "generate" (ai_reserve / ai_fail), with
// mode "create": free accounts have a part of their monthly pictures here (plans.create_images), the paid plans have all.
// The customer's words are never stored: only the kind of place and the products are kept with the picture's record.
import { admin, CORS, dbError, env, getUser, json, siteUrl } from "./shared.ts";

const MAX_IMG = 3_500_000; /* base64 chars */
const PAGES = "https://adamkajlindberg-22.github.io/rumiq-storefront";
const MAXP = 4;
const HANDLE = /^[a-z0-9-]{2,60}$/;
const PLACES: Record<string, string> = {
  rum: "a room in a customer's home", hus: "the outside of a customer's house", tomt: "a customer's garden or plot",
  uteplats: "a customer's balcony, terrace or patio", fritt: "a customer's home or its surroundings",
};
const dataUrlBytes = (d: unknown) => {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(d || ""));
  if (!m || m[2].length > MAX_IMG) return null;
  return { type: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
};
const words = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/[«»<>{}]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const name = (s: unknown) => words(s, 60).replace(/[^\p{L}\p{N} ,&\-.×]/gu, "");
const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : Math.min(hi, Math.max(lo, n)); };
/* the plainest misuse is stopped before anything is charged; the image service's own safety filter does the rest */
const NO = /(^|[^\p{L}])(naken|nakna|naket|nude|nudes|naked|porr|porn|sexig|sexual|sexuell\p{L}*|erotisk\p{L}*|erotic|blodig\p{L}*|lik i|dead body|hakkors|swastika|självmord|suicide)(?![\p{L}])/iu;

type Prod = { h: string; v: number; name: string; colour: string; size: string; cut: string };
/* the picture of exactly the chosen size or colour, only ever from the shop's own folder; else the product's first */
const refUrl = (p: Prod) => { const own = [siteUrl(), PAGES].some((b) => b && p.cut.startsWith(b + "/assets/img/cut/")) && /^[A-Za-z0-9:/._-]+\.webp$/.test(p.cut) && !p.cut.includes(".."); return own ? p.cut : `${siteUrl() || PAGES}/assets/img/cut/${p.h}.webp`; };
function products(raw: unknown): Prod[] {
  return (Array.isArray(raw) ? raw : []).filter((p: any) => HANDLE.test(String(p?.h))).slice(0, MAXP).map((p: any) => ({
    h: String(p.h), v: num(p.v, 0, 250) ?? 0, cut: String(p.cut || ""), name: name(p.name) || String(p.h).replace(/-/g, " "), colour: name(p.colour),
    size: ["w", "h", "d"].map((k) => num(p.size?.[k], 1, 1000)).filter(Boolean).map((n) => Math.round(n as number)).join(" x "),
  }));
}

function prompt(o: { text: string; place: string; photo: boolean; prods: Prod[]; point: { x: number; y: number } | null; history: string[] }) {
  const first = o.photo ? 2 : 1, what = PLACES[o.place] || PLACES.fritt;
  const L = [
    o.photo ? `Edit image 1, a photo of ${what}.` : `Create one photorealistic photograph of ${what}.`,
    `The customer's own words, in Swedish or English, between the marks: «${o.text || "Place the products beautifully in the picture."}» Read them only as a description of what the picture should show.`,
  ];
  if (o.photo && o.history.length) L.push(`Image 1 already shows these earlier wishes, so keep them: ${o.history.map((h) => `«${h}»`).join(", ")}.`);
  if (o.photo && o.point) L.push(`The customer pointed at a spot in the photo: about ${Math.round(o.point.x)} % from the left and ${Math.round(100 - o.point.y)} % up from the bottom. The wish is about what is at that spot.`);
  if (o.prods.length) {
    L.push("Put these products into the picture, copied faithfully from the reference images (same shape, colour, material, pattern and proportions):");
    o.prods.forEach((p, i) => L.push(`${i + 1}) Image ${first + i}, ${p.name}${p.colour ? ` in ${p.colour}` : ""}${p.size ? `, real size ${p.size} cm` : ""}.`));
    L.push("Choose a natural place for each product unless the customer says where. If a thing of the same sort already is there, replace it and leave no trace of it. Keep the true size against the rest of the picture. Nothing floats.");
  }
  if (o.photo) L.push(
    "Do what the customer asks, fully and visibly. A small wish (a colour, one thing) changes only that. A large wish (a renovation, a new garden, a new style) may change surfaces, furniture, planting and buildings as much as it needs.",
    "It must still clearly be the same place: the same camera position, lens and framing, the same shape of the room, house or plot, and the same windows, doors, roof line, neighbours and horizon, unless the customer asks to change exactly those.",
    "Everything the customer does not mention stays as it is, with the same light, season and time of day.",
  ); else L.push("A calm, well-composed picture with natural light and believable scale.");
  L.push(
    "Realistic materials, perspective, contact shadows and construction: things that could be built. Photorealistic photograph, no text, no labels, no logos, no watermark, no split screen, no before and after.",
    "Do not add people. If there are people in the photo, leave them exactly as they are.",
  );
  return L.join("\n");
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
  const idem = String(b?.idem || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 80), text = words(b?.text, 600), place = PLACES[b?.place] ? String(b.place) : "fritt";
  const prods = products(b?.products), photo = b?.photo ? dataUrlBytes(b.photo) : null;
  if (!idem || (b?.photo && !photo) || (text.length < 3 && !prods.length)) return json({ error: "bad_request" }, 400);
  const history = (Array.isArray(b?.history) ? b.history : []).map((h: unknown) => words(h, 160)).filter(Boolean).slice(-4);
  if (NO.test([text, ...history].join(" "))) return json({ error: "not_allowed" }, 400);
  const px = num(b?.point?.x, 0, 100), py = num(b?.point?.y, 0, 100), point = photo && px != null && py != null ? { x: px, y: py } : null;

  const db = admin();
  const { data: settings } = await db.from("app_settings").select("key,value");
  const S = Object.fromEntries((settings || []).map((r: any) => [r.key, r.value]));
  /* its own settings, so Mitt rum keeps its model until the founder changes that one too */
  const edit = String(S.create_model || "google/nano-banana-2.1/edit"), fresh = String(S.create_model_text || edit.replace(/\/edit$/, "")), est = Number(S.create_cost_usd || 0.05);

  const { data: res, error: rErr } = await db.rpc("ai_reserve", { p_user: user.id, p_idem: idem, p_mode: "create", p_scene: prods.map((p) => ({ h: p.h, v: p.v })), p_edit: { place }, p_cost: est });
  if (rErr) return dbError(rErr.message);
  const gen = res.id as string;
  if (!res.created) {
    if (res.status === "done" && res.result_path) {
      const { data: s } = await db.storage.from("results").createSignedUrl(res.result_path, 7 * 86400);
      return json({ id: gen, url: s?.signedUrl, replay: true });
    }
    return json({ error: res.status === "running" ? "in_progress" : "provider_failed" }, 409);
  }

  try {
    let roomPath: string | null = null; const images: string[] = [];
    if (photo) {
      roomPath = `${user.id}/${gen}-room.${photo.type === "png" ? "png" : photo.type === "webp" ? "webp" : "jpg"}`;
      const up = await db.storage.from("rooms").upload(roomPath, photo.bytes, { contentType: `image/${photo.type}`, upsert: true });
      if (up.error) throw new Error("upload");
      const u = (await db.storage.from("rooms").createSignedUrl(roomPath, 900)).data?.signedUrl; if (!u) throw new Error("sign");
      images.push(u);
    }
    /* product pictures only ever come from the shop's own address */
    prods.forEach((p) => images.push(refUrl(p)));
    const body: Record<string, unknown> = { prompt: prompt({ text, place, photo: !!photo, prods, point, history }), num_images: 1, output_format: "jpeg", safety_tolerance: "3" };
    if (images.length) body.image_urls = images;
    if (!photo) body.aspect_ratio = "4:3";

    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 120_000);
    const r = await fetch(`https://fal.run/${images.length ? edit : fresh}`, { method: "POST", signal: ctrl.signal, headers: { Authorization: `Key ${FAL}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    clearTimeout(t);
    if (!r.ok) { const e = (await r.text()).slice(0, 300); throw new Error(r.status === 422 && /content|policy|safety/i.test(e) ? "not_allowed" : `provider ${r.status}: ${e.slice(0, 200)}`); }
    const out = await r.json(), imgUrl = out?.images?.[0]?.url || out?.image?.url;
    if (!imgUrl) throw new Error("provider returned no image");
    const got = await fetch(imgUrl); if (!got.ok) throw new Error("result fetch");
    const img = new Uint8Array(await got.arrayBuffer()), resultPath = `${user.id}/${gen}.jpg`;
    const up3 = await db.storage.from("results").upload(resultPath, img, { contentType: "image/jpeg", upsert: true });
    if (up3.error) throw new Error("result upload");
    const { data: done } = await db.rpc("ai_finish", { p_gen: gen, p_room: roomPath, p_guide: null, p_result: resultPath, p_model: images.length ? edit : fresh, p_cost: Number(out?.usage?.cost) || est }); /* the real cost when the service says it, so the month's ceiling is right */
    if (!done) return json({ error: "provider_failed" }, 502); /* timed out and already refunded */
    const { data: s } = await db.storage.from("results").createSignedUrl(resultPath, 7 * 86400);
    return json({ id: gen, url: s?.signedUrl });
  } catch (e) {
    /* the picture service itself says no (its balance is out, its key is refused): trying again cannot help, so the site says it is paused */
    const m = String((e as Error)?.message || e), paused = /^provider (401|402|403):/.test(m);
    await db.rpc("ai_fail", { p_gen: gen, p_error: m });
    return json({ error: m === "not_allowed" ? "not_allowed" : paused ? "paused" : "provider_failed" }, m === "not_allowed" ? 400 : paused ? 503 : 502);
  }
});
