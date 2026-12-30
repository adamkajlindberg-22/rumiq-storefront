/* "Mejla mig när den är tillbaka" on a sold out product. The site keeps the wish in `waitlist` as list "Produkt: <handle>",
   or "Produkt: <handle>/<variant>" for one colour or size ("ullmatta-fjord/200-x-300", the same name as in the address ?val=)
   (assets/js/flow.js). This looks at the wishes, asks Shopify which of the things can be bought again and mails those who asked,
   once. The page promises "Inget annat", so the wish is taken away when the mail has gone out, and after half a year without the
   thing coming back. Without the server around it, so that test/inkorg.py can run it. */
import { letter, plain, type Mail } from "./brev.ts";

export type Wish = { id: string; email: string; list: string; lang: string | null; created_at: string };
export type Thing = { title: string; price: string; open: boolean; variants?: Record<string, { title: string; price: string; open: boolean }> }; /* open: can be bought now */
export type Deps = {
  wishes: () => Promise<Wish[]>;
  things: (handles: string[], lang: string) => Promise<Record<string, Thing | null>>; /* throws when Shopify does not answer */
  mail: (m: Mail) => Promise<boolean>;
  done: (ids: string[]) => Promise<void>; /* takes the wishes away */
  site: string; inbox: string; now: () => Date;
};
const HANDLE = /^[a-z0-9][a-z0-9-]{0,99}$/, DAYS = 183, PER_RUN = 80;
const wishOf = (list: string) => { const [h, v, x] = String(list || "").replace(/^Produkt:\s*/, "").trim().split("/"); return HANDLE.test(h) && x === undefined && (v === undefined || HANDLE.test(v)) ? { handle: h, variant: v || "" } : { handle: "", variant: "" }; };
export const handleOf = (list: string) => wishOf(list).handle;
/* the name of a colour or size in the address: the same as shop.slug in assets/js/commerce.js */
export const slug = (s: string) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/×/g, "x").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export async function run(d: Deps) {
  const all = (await d.wishes()).map((w) => ({ ...w, ...wishOf(w.list), lang: w.lang === "en" ? "en" : "sv" }));
  const old = all.filter((w) => !w.handle || d.now().getTime() - new Date(w.created_at).getTime() > DAYS * 864e5);
  const live = all.filter((w) => !old.includes(w));
  const seen = new Set<string>(), gone: string[] = old.map((w) => w.id); let sent = 0, failed = 0;
  for (const lang of ["sv", "en"]) {
    const mine = live.filter((w) => w.lang === lang); if (!mine.length) continue;
    const by = await d.things([...new Set(mine.map((w) => w.handle))], lang);
    for (const w of mine) {
      const whole = by[w.handle], one = whole && w.variant ? (whole.variants || {})[w.variant] : null; /* a size that is no longer made: the thing itself will do */
      const t = one ? { title: `${whole!.title}, ${one.title}`, price: one.price, open: one.open } : whole; if (!t || !t.open) continue;
      const key = w.email.toLowerCase() + " " + w.handle + "/" + w.variant;
      if (seen.has(key)) { gone.push(w.id); continue; } /* the same person asked twice: one mail */
      if (sent + failed >= PER_RUN) break; /* the rest next time */
      const en = lang === "en", url = `${d.site}/produkt-${w.handle}/${one ? "?val=" + w.variant : ""}`;
      const T = en ? { s: `${t.title} is back`, h: `${t.title} is back in stock`, l: "You asked us to tell you. Now it can be ordered again.", b: "See it", e: "This is the only email you get about it. We have removed your address from the list." }
        : { s: `${t.title} är tillbaka`, h: `${t.title} finns igen`, l: "Du bad oss säga till. Nu går den att beställa igen.", b: "Visa den", e: "Det här är det enda mejlet om den. Vi har tagit bort din adress från listan." };
      const facts: [string, string][] = [[en ? "Price" : "Pris", t.price]];
      if (await d.mail({ to: w.email, replyTo: d.inbox, subject: T.s, text: plain(T.l, facts, `${url}\n\n${T.e}`), html: letter(lang, T.h, T.l, facts, T.e, [T.b, url]) })) { sent++; seen.add(key); gone.push(w.id); } else failed++;
    }
  }
  if (gone.length) await d.done(gone);
  return { sent, failed, removed: gone.length, waiting: all.length - gone.length };
}
