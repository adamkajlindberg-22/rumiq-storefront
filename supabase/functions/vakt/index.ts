// RumIQ: the watchman. FÖRSLAG 31 dec, inte driftsatt. Mails the founder when something on the server has stopped working: the picture
// service says no, many pictures fail, the month's limit is near, photos are not removed, or a message was never passed on.
// Started twice an hour by the database (supabase/migrations/20261231_vakt.sql) with the same key as ai-cleanup. verify_jwt off.
// Needs RESEND_API_KEY and INBOX_FROM like inkorg, and VAKT_TO or INBOX_TO. See docs/overlamning/studio-server.md 30.
import { admin, env, json, safeEqual } from "./shared.ts";
import { letter, plain, send } from "./brev.ts";

type Alarm = { kind: string; stamp: string; n?: number; of?: number; usd?: number; days?: number };
/* what happened, what it means for the customers and what to do */
export const SAY: Record<string, (a: Alarm) => { title: string; lead: string; facts: [string, string][]; button?: [string, string] }> = {
  saldo: (a) => ({ title: "Bildtjänsten säger nej", lead: "Kunderna kan inte skapa AI-bilder just nu. Oftast är saldot hos fal slut. Ingen kund har förlorat någon bild ur sitt saldo.", facts: [["Misslyckade bilder den senaste timmen", String(a.n)], ["Gör så här", "Fyll på saldot under Billing hos fal. Slå gärna på automatisk påfyllning där."]], button: ["Öppna Billing hos fal", "https://fal.ai/dashboard/billing"] }),
  fel: (a) => ({ title: "Många AI-bilder misslyckas", lead: "Något är fel hos bildtjänsten eller på servern. Kunderna får sina bilder tillbaka i saldot.", facts: [["Misslyckade den senaste timmen", `${a.n} av ${a.of}`], ["Gör så här", "Vänta en stund. Kommer mejlet igen i morgon, be Claude titta i loggarna."]], button: ["Se läget hos fal", "https://status.fal.ai"] }),
  tak: (a) => ({ title: "Månadens tak för AI-bilder är nått", lead: "Nu kan ingen skapa fler bilder den här månaden, inte heller den som betalar för Studio Plus eller Studio Pro.", facts: [["Använt", `${a.usd} av ${a.of} dollar`], ["Gör så här", "Be Claude höja taket (monthly_cap_usd)."]] }),
  tak_snart: (a) => ({ title: "Tre fjärdedelar av månadens AI-bilder är använda", lead: "Allt fungerar. Vill du att alla ska kunna fortsätta hela månaden kan taket höjas i god tid.", facts: [["Använt", `${a.usd} av ${a.of} dollar`], ["Gör så här", "Be Claude höja taket (monthly_cap_usd) om det behövs."]] }),
  gratis: (a) => ({ title: "Månadens gratisbilder är slut", lead: "Kunder utan abonnemang kan inte skapa fler AI-bilder den här månaden. Studio Plus och Studio Pro fungerar som vanligt.", facts: [["Använt", `${a.usd} dollar. Gränsen för gratisbilder är ${a.of}.`], ["Gör så här", "Är det riktiga kunder kan gränsen höjas (free_cap_usd). Är det någon som skapar många konton ska den vara kvar."]] }),
  foton: (a) => ({ title: "Foton har inte raderats i tid", lead: `Vi lovar att kundernas foton raderas efter ${a.days} dagar. Städningen på servern har inte gjort det.`, facts: [["Foton som är för gamla", String(a.n)], ["Gör så här", "Be Claude köra och laga städningen (ai-cleanup)."]] }),
  inkorg: (a) => ({ title: "Meddelanden har inte kommit fram till dig", lead: "Kunder har skrivit till oss eller ångrat ett köp, men mejlet till dig gick inte iväg. Allt finns sparat på servern.", facts: [["Antal", String(a.n)], ["Gör så här", "Läs tabellen inbox i Supabase, och kontrollera avsändaren hos Resend."]] }),
};

Deno.serve(async (req) => {
  const db = admin(), { data: secret } = await db.rpc("ai_cleanup_key");
  if (!secret) return json({ error: "not_configured" }, 503);
  if (!safeEqual(req.headers.get("Authorization") || "", `Bearer ${secret}`)) return json({ error: "forbidden" }, 403);
  const { data, error } = await db.rpc("ai_watch");
  if (error) { console.error("vakt", error.message); return json({ error: "server_error" }, 500); }
  const list = ((data || []) as Alarm[]).filter((a) => SAY[a.kind]), sent: Alarm[] = [];
  for (const a of list) {
    const s = SAY[a.kind](a), end = "Det här mejlet kommer från RumIQ:s egen vakt på servern. Samma sak sägs högst en gång per dygn.";
    if (await send({ to: env("VAKT_TO") || env("INBOX_TO"), subject: `RumIQ: ${s.title}`, text: plain(s.lead, s.facts, end), html: letter("sv", s.title, s.lead, s.facts, end, s.button) }, env("RESEND_API_KEY"), env("INBOX_FROM"))) sent.push(a);
  }
  if (sent.length) await db.rpc("ai_watch_said", { p: sent });
  return json({ alarms: list.map((a) => a.kind), mailed: sent.length }, list.length > sent.length ? 502 : 200);
});
