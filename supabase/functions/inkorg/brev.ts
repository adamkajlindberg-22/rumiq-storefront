/* RumIQ's letter: how the server's own e-mails look, and how they are sent. The same file lies next to every function that mails
   (inkorg, lager), like shared.ts; test/inkorg.py checks that the copies are the same. Everything put into it is written as plain text. */
export type Mail = { to: string; replyTo?: string; subject: string; text: string; html: string };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
/* the same calm look as RumIQ's other mails (tools/mejl): stone, a paper card, the logo and a thin line */
const LOGO = "https://adamkajlindberg-22.github.io/rumiq-storefront/assets/brand/mejl/rumiq-logo.png";
export function letter(lang: string, title: string, lead: string, facts: [string, string][], end: string, button?: [string, string]) {
  const rows = facts.filter((f) => f[1]).map(([k, v]) => `<tr><td style="padding:10px 0;border-top:1px solid #E2E1DA;font-size:14px;color:#6B6E73">${esc(k)}</td></tr><tr><td style="padding:0 0 10px;font-size:16px;color:#22252A;white-space:pre-wrap">${esc(v)}</td></tr>`).join("");
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head><body style="margin:0;background:#EDEDE8;font-family:'Familjen Grotesk',Helvetica,Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#F7F7F4;border-radius:12px"><tr><td style="padding:32px"><img src="${LOGO}" alt="RumIQ" width="96" style="display:block;border:0"><h1 style="font-size:26px;line-height:1.2;font-weight:600;color:#22252A;margin:28px 0 12px">${esc(title)}</h1><p style="font-size:16px;line-height:1.55;color:#4A4D52;margin:0 0 20px">${esc(lead)}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>${button ? `<p style="margin:24px 0 0"><a href="${esc(button[1])}" style="display:inline-block;background:#22252A;color:#F7F7F4;text-decoration:none;font-size:16px;font-weight:600;padding:14px 26px;border-radius:4px">${esc(button[0])}</a></p>` : ""}<p style="font-size:14px;line-height:1.55;color:#6B6E73;margin:22px 0 0">${esc(end)}</p></td></tr></table></td></tr></table></body></html>`;
}
export const plain = (lead: string, facts: [string, string][], end: string) => `${lead}\n\n${facts.filter((f) => f[1]).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${end}\n`;

/* through Resend (RESEND_API_KEY, and INBOX_FROM as "RumIQ <hej@rumiq.se>"). false = no key, or the service said no */
export async function send(m: Mail, key: string, from: string): Promise<boolean> {
  if (!key || !from || !m.to) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [m.to], reply_to: m.replyTo || undefined, subject: m.subject, text: m.text, html: m.html }), signal: AbortSignal.timeout(8000) });
    if (!r.ok) console.error("mail", r.status);
    return r.ok;
  } catch (e) { console.error("mail", (e as Error).name); return false; }
}
