/* What the inbox does, without the server around it, so that test/inkorg.py can run it with a made-up database and mail.
   Four kinds of messages come from the site (RQ.send in assets/js/flow.js):
     kontakt  { name, email, order?, topic, text }          Kontakt
     angra    { name, email, order, what }                  Ångra avtalet här. The law (since 19 June 2026) wants it received at once and
                                                            acknowledged in a form the customer can keep: the e-mail below
     ide      { title, text? }                              an idea on Önska, no name and no address
     rost     { voter, votes: [ids] }                       at most three votes per browser, changed by voting again
   Everything from outside is measured and cut before it is kept, and written as plain text, never as code, in the e-mails. */

export type Row = { kind: string; lang: string; email: string | null; name: string | null; data: Record<string, string> };
export type Deps = {
  keep: (row: Row) => Promise<string>; /* the row's number; throws when it cannot be kept */
  vote: (voter: string, votes: string[]) => Promise<void>;
  today: () => Promise<number>; /* how many messages were kept the last 24 hours */
  mail: (m: { to: string; replyTo?: string; subject: string; text: string; html: string }) => Promise<boolean>; /* false = no mail service, or it said no */
  mark: (id: string) => Promise<void>; /* the acknowledgement has gone out */
  inbox: string; /* RumIQ's own address */
  now: () => Date;
};

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PER_DAY = 600; /* a wave of rubbish fills a table, not the inbox: above this only withdrawals are taken in */
const line = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim().slice(0, max);
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, "").trim().slice(0, max);
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const when = (d: Date, en: boolean) => new Intl.DateTimeFormat(en ? "en-GB" : "sv-SE", { timeZone: "Europe/Stockholm", dateStyle: "long", timeStyle: "short" }).format(d);

/* the same calm look as RumIQ's other mails (tools/mejl): stone, a paper card, the logo and a thin line */
const LOGO = "https://adamkajlindberg-22.github.io/rumiq-storefront/assets/brand/mejl/rumiq-logo.png";
export function letter(lang: string, title: string, lead: string, facts: [string, string][], end: string) {
  const rows = facts.filter((f) => f[1]).map(([k, v]) => `<tr><td style="padding:10px 0;border-top:1px solid #E2E1DA;font-size:14px;color:#6B6E73">${esc(k)}</td></tr><tr><td style="padding:0 0 10px;font-size:16px;color:#22252A;white-space:pre-wrap">${esc(v)}</td></tr>`).join("");
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head><body style="margin:0;background:#EDEDE8;font-family:'Familjen Grotesk',Helvetica,Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#F7F7F4;border-radius:12px"><tr><td style="padding:32px"><img src="${LOGO}" alt="RumIQ" width="96" style="display:block;border:0"><h1 style="font-size:26px;line-height:1.2;font-weight:600;color:#22252A;margin:28px 0 12px">${esc(title)}</h1><p style="font-size:16px;line-height:1.55;color:#4A4D52;margin:0 0 20px">${esc(lead)}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table><p style="font-size:14px;line-height:1.55;color:#6B6E73;margin:22px 0 0">${esc(end)}</p></td></tr></table></td></tr></table></body></html>`;
}
const plain = (lead: string, facts: [string, string][], end: string) => `${lead}\n\n${facts.filter((f) => f[1]).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${end}\n`;

export async function handle(body: Record<string, unknown>, d: Deps): Promise<{ status: number; body: Record<string, unknown> }> {
  const no = (error: string, status = 400) => ({ status, body: { error } });
  if (!body || typeof body !== "object" || Array.isArray(body)) return no("bad_json");
  const kind = String(body.kind || ""), lang = body.lang === "en" ? "en" : "sv", en = lang === "en";

  if (kind === "rost") {
    const voter = String(body.voter || "");
    if (!/^[0-9a-f]{24}$/.test(voter) || !Array.isArray(body.votes)) return no("vote");
    const votes = [...new Set(body.votes.filter((v): v is string => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v)))].slice(0, 3);
    await d.vote(voter, votes);
    return { status: 200, body: { ok: true, mailed: false } };
  }
  if (!["kontakt", "angra", "ide"].includes(kind)) return no("kind");
  if (kind !== "angra" && (await d.today()) >= PER_DAY) return no("busy", 503);

  if (kind === "ide") {
    const title = line(body.title, 120), more = text(body.text, 1500);
    if (title.length < 2) return no("title");
    await d.keep({ kind, lang, email: null, name: null, data: { title, text: more } });
    return { status: 200, body: { ok: true, mailed: false } };
  }

  const name = line(body.name, 120), email = line(body.email, 254), order = line(body.order, 60);
  if (!name) return no("name");
  if (!MAIL.test(email)) return no("email");

  if (kind === "kontakt") {
    const topic = line(body.topic, 60), msg = text(body.text, 5000);
    if (!msg) return no("text");
    await d.keep({ kind, lang, email, name, data: { order, topic, text: msg } });
    const facts: [string, string][] = [["Från", `${name}, ${email}`], ["Gäller", topic], ["Ordernummer", order], ["Meddelande", msg]];
    /* to RumIQ only. The customer gets no copy: a form that mails any address you type is a way to send rubbish to others */
    await d.mail({ to: d.inbox, replyTo: email, subject: `Kontakt: ${topic || "meddelande"}${order ? " " + order : ""}`, text: plain("Nytt meddelande från sajten.", facts, "Svara på mejlet, så går svaret till kunden."), html: letter("sv", "Nytt meddelande", "Från kontaktsidan.", facts, "Svara på mejlet, så går svaret till kunden.") });
    return { status: 200, body: { ok: true, mailed: false } };
  }

  /* angra: kept first. Whatever happens to the mail, the withdrawal has been received and has a time */
  const what = text(body.what, 1500), at = d.now();
  if (!order) return no("order");
  if (!what) return no("what");
  const id = await d.keep({ kind, lang, email, name, data: { order, what, at: at.toISOString() } });
  const facts: [string, string][] = en
    ? [["Order number", order], ["What you withdraw from", what], ["Name", name], ["Email", email], ["Received", when(at, true)]]
    : [["Ordernummer", order], ["Det du ångrar", what], ["Namn", name], ["E-post", email], ["Mottaget", when(at, false)]];
  const T = en
    ? { s: `We have received your withdrawal ${order}`, t: "We have received your withdrawal", l: "Keep this email as your receipt. We will get in touch with a return address and instructions.", e: "Did you not do this? Reply to this email and nothing more will happen." }
    : { s: `Vi har tagit emot din ångran ${order}`, t: "Vi har tagit emot din ångran", l: "Spara mejlet som kvitto. Vi hör av oss med returadress och instruktioner.", e: "Var det inte du? Svara på mejlet, så händer inget mer." };
  const own: [string, string][] = [["Ordernummer", order], ["Det kunden ångrar", what], ["Kund", `${name}, ${email}`], ["Mottaget", when(at, false)]];
  const [mailed] = await Promise.all([
    d.mail({ to: email, replyTo: d.inbox, subject: T.s, text: plain(T.l, facts, T.e), html: letter(lang, T.t, T.l, facts, T.e) }),
    d.mail({ to: d.inbox, replyTo: email, subject: `Ångrat köp ${order}`, text: plain("En kund har ångrat ett köp.", own, "Pengarna ska vara tillbaka inom 14 dagar från den här tiden."), html: letter("sv", "Ångrat köp", "En kund har ångrat ett köp på sajten.", own, "Pengarna ska vara tillbaka inom 14 dagar från den här tiden.") }),
  ]);
  if (mailed) await d.mark(id);
  return { status: 200, body: { ok: true, mailed } };
}
