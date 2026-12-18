// RumIQ: Fråga RumIQ with a real AI (founder 18 dec, "som i Skål & Co och Tufsa"). PREPARED, NOT DEPLOYED.
// The founder decides on deploy and puts the ANTHROPIC_API_KEY secret in Supabase. See docs/overlamning/studio-server.md 14.
// POST { messages: [{ role: "user"|"assistant", content: string }], page?: string }
// -> { text: string[], picks: string[], go: { route, label } | null } | { error }
// What the AI knows comes from the shop's own address (assets/chat-kb.json, written by the full build), never from the
// browser, so nobody can use this function as a free general-purpose AI. Guests may ask too; limits per address and per day.
import Anthropic from "npm:@anthropic-ai/sdk";
import { CORS, env, json } from "./shared.ts";

const PAGES = "https://adamkajlindberg-22.github.io/rumiq-storefront";
const site = () => (env("SITE_URL") || PAGES).replace(/\/$/, "");
const MODEL = env("CHAT_MODEL") || "claude-opus-5-5";
/* limits: questions per address per hour, and for the whole shop per day (the cost ceiling); tune with secrets */
const PER_HOUR = Number(env("CHAT_PER_HOUR") || 30);
const PER_DAY = Number(env("CHAT_PER_DAY") || 500);
const MAX_TURNS = 12, MAX_CHARS = 600;

/* best effort in memory: one instance can be restarted. The proposal (studio-server.md 14.4) moves this to Postgres. */
const seen = new Map<string, number[]>();
let day = "", today = 0;
function allowed(ip: string) {
  const now = Date.now(), d = new Date().toISOString().slice(0, 10);
  if (d !== day) { day = d; today = 0; }
  if (today >= PER_DAY) return "global_cap";
  const t = (seen.get(ip) || []).filter((x) => now - x < 3_600_000);
  if (t.length >= PER_HOUR) return "rate_limited";
  t.push(now); seen.set(ip, t); today++;
  return "";
}

type Kb = { facts: string; advice: { id: string; a: string }[]; products: { handle: string; name: string; price: number; cat: string; rooms: string[]; material: string; styles: string[]; short: string }[]; routes: { route: string; label: string }[] };
let kb: Kb | null = null, kbAt = 0, system = "";
async function knowledge() {
  if (kb && Date.now() - kbAt < 600_000) return kb;
  const r = await fetch(site() + "/assets/chat-kb.json", { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error("kb_missing");
  kb = await r.json() as Kb; kbAt = Date.now();
  system = [
    "Du är RumIQs chatt, \"Fråga RumIQ\", i en svensk webbutik för heminredning. Butikens löfte: \"Se ditt hem innan du köper.\"",
    "Svara alltid på svenska om kunden inte skriver på engelska; då svarar du på engelska. Var kort, varm och konkret: oftast två till fyra korta stycken. Ingen markdown, inga listor med tecken, inga rubriker.",
    "Du svarar på frågor om inredning i stort (material, komfort, färger, ljus och färgtemperatur, mått och proportioner, mattor, gardiner, förvaring, skötsel, små ytor, vad som passar med vad) och om allt på RumIQ: verktygen, abonnemangen, frakt, retur och konto.",
    "Fakta om RumIQ står nedan. Hitta aldrig på priser, regler, leveranstider eller funktioner som inte står där. Vet du inte, säg det och hänvisa till kontaktsidan.",
    "Produkter: föreslå bara produkter ur katalogen nedan, med deras handle, och bara när de verkligen passar frågan (högst tre). Alla produkter är just nu exempelprodukter: butiken har inte öppnat och de går inte att köpa än.",
    "Du är en AI, inte en människa, och säger det om någon frågar. Ge inga medicinska, juridiska eller elsäkerhetsråd utöver allmänna tips; för el och fast installation: anlita en behörig elektriker.",
    "Svara i JSON enligt schemat: text = styckena, picks = produkternas handle (kan vara tom), go = en av sidorna nedan när en länk hjälper, annars null.",
    "", "FAKTA OM RUMIQ:", kb.facts,
    "", "RUMIQS EGNA INREDNINGSRÅD (använd dem, utveckla gärna):", ...kb.advice.map((x) => "- " + x.a),
    "", "SIDOR (route: namn):", ...kb.routes.map((x) => `${x.route}: ${x.label}`),
    "", "KATALOG (handle | namn | pris kr | kategori | rum | material | stil | kort):",
    ...kb.products.map((p) => [p.handle, p.name, p.price, p.cat, p.rooms.join(","), p.material, p.styles.join(","), p.short].join(" | ")),
  ].join("\n");
  return kb;
}

const SCHEMA = {
  type: "json_schema" as const,
  schema: {
    type: "object", additionalProperties: false, required: ["text", "picks", "go"],
    properties: {
      text: { type: "array", items: { type: "string" } },
      picks: { type: "array", items: { type: "string" } },
      go: { anyOf: [{ type: "null" }, { type: "object", additionalProperties: false, required: ["route", "label"], properties: { route: { type: "string" }, label: { type: "string" } } }] },
    },
  },
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!env("ANTHROPIC_API_KEY")) return json({ error: "not_configured" }, 503);
  let body: { messages?: { role: string; content: string }[]; page?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const msgs = (body.messages || []).filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS).map((m) => ({ role: m.role as "user" | "assistant", content: m.content.slice(0, MAX_CHARS) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "bad_request" }, 400);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "okänd";
  const stop = allowed(ip); if (stop) return json({ error: stop }, 429);
  let k: Kb;
  try { k = await knowledge(); } catch { return json({ error: "kb_missing" }, 503); }
  /* the page the customer is on goes after the frozen knowledge, so the cached part stays the same for everyone */
  const page = String(body.page || "").replace(/[^a-z0-9-]/g, "").slice(0, 80);
  if (page) msgs[msgs.length - 1] = { role: "user", content: `(Kunden står på sidan "${page}".)\n${msgs[msgs.length - 1].content}` };
  const client = new Anthropic();
  try {
    const r = await client.beta.messages.create({
      model: MODEL, max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "low", format: SCHEMA },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: msgs,
    });
    if (r.stop_reason === "refusal") return json({ text: ["Det kan jag tyvärr inte svara på. Fråga gärna om inredning eller om något på RumIQ."], picks: [], go: null });
    const t = r.content.find((b: any) => b.type === "text") as any;
    const out = JSON.parse(t?.text || "{}");
    const handles = new Set(k.products.map((p) => p.handle)), routes = new Set(k.routes.map((x) => x.route));
    return json({
      text: (Array.isArray(out.text) ? out.text : []).map(String).filter(Boolean).slice(0, 6),
      picks: (Array.isArray(out.picks) ? out.picks : []).filter((h: string) => handles.has(h)).slice(0, 3),
      go: out.go && routes.has(out.go.route) ? { route: out.go.route, label: String(out.go.label).slice(0, 60) } : null,
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: "ai_error" }, 502);
    return json({ error: "server_error" }, 500);
  }
});
