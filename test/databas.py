#!/usr/bin/env python3
"""The AI server's database, built up here from supabase/skema.sql in a small Postgres that runs in Node (PGlite), with the proposals
in supabase/migrations/ on top. Who may read and write what, the free pictures' own limit, the watchman, accounts and subscriptions.
Nothing is sent anywhere.   export PGLITE=/path/to/node_modules/@electric-sql/pglite  (npm i @electric-sql/pglite)
python3 test/databas.py [old]    old = without the proposals of 31 dec (then the new checks fail)"""
import os, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LITE = os.environ.get("PGLITE") or str(ROOT / "node_modules/@electric-sql/pglite")
if not Path(LITE).exists():
    print("PGLITE saknas: npm i @electric-sql/pglite och export PGLITE=.../node_modules/@electric-sql/pglite")
    sys.exit(2)
OLD = "old" in sys.argv[1:]
# what Supabase has from the start
BASE = """
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema vault; create schema cron; create schema net;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());
create table storage.buckets (id text primary key, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
insert into storage.buckets (id) values ('rooms'), ('results');
create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job values (a, b, c) on conflict (jobname) do update set schedule = b, command = c; select 1::bigint $$;
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
"""
CODE = r"""
import { readFileSync } from "node:fs";
const { PGlite } = await import(process.argv[2] + "/dist/index.js"), files = JSON.parse(readFileSync(process.argv[3], "utf8")), OLD = process.argv[4] === "old";
process.on("uncaughtException", (e) => { console.log("  FAIL stopped: " + e.message + " " + (e.query || "").slice(0, 200)); process.exit(1); });
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log("  FAIL " + t); } };
const db = new PGlite();
for (const [name, sql] of files) { try { await db.exec(sql); } catch (e) { console.log("  FAIL " + name + ": " + e.message); process.exit(1); } }
const q = async (s, p) => (await db.query(s, p)).rows, one = async (s, p) => (await q(s, p))[0];
const err = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };
const as = async (role, uid, f) => { await db.exec(`set test.uid = '${uid || ""}'; set role ${role}`); try { return await f(); } finally { await db.exec("reset role; set test.uid = ''"); } };
const user = async (consent = true) => { const { id } = await one("insert into auth.users (email) values ('x') returning id"); if (consent) await q("update public.profiles set ai_consent_at = now() where id = $1", [id]); return id; };
let k = 0; const make = (u, mode = "place", cost = 0.05) => one("select public.ai_reserve($1, $2, $3, $4, null, $5) as r", [u, "k" + ++k, mode, JSON.stringify([{ h: "a" }]), cost]).then((x) => x.r);
const plus = (u, plan = "plus") => q(`insert into public.subscriptions (user_id, plan_id, status, started_at, current_period_start, current_period_end, stripe_customer_id, stripe_subscription_id) values ($1, $2, 'active', now(), now(), now() + interval '30 days', $3, $4)`, [u, plan, "c" + u, "s" + u]);

/* ---- what is there today */
const a = await user(), b = await user();
ok(await err(() => make(a)) === "", "a new customer makes a picture");
ok((await one("select public.ai__balance($1) as n", [a])).n === 9, "and has nine left");
const g = (await make(a)).id; await q("select public.ai_fail($1, 'x')", [g]);
ok((await one("select public.ai__balance($1) as n", [a])).n === 9, "a picture that failed is given back");
for (let i = 0; i < 9; i++) await make(a);
ok(/daily_cap|no_credits/.test(await err(() => make(a))), "ten a month, not eleven");
ok(await err(async () => make(await user(false))) === "no_consent", "no picture without a yes to sending the photo");
ok(await err(() => make(b, "edit")) === "free_play_locked", "free placement belongs to the plans");
await make(b, "create"); await make(b, "create"); await make(b, "create"); ok(await err(() => make(b, "create")) === "create_locked", "three of the ten in Skapa fritt");
for (const t of ["generations", "credit_ledger", "subscriptions", "profiles"]) ok((await as("authenticated", b, () => q(`select * from public.${t}`))).every((r) => (r.user_id || r.id) === b), `a customer sees only their own rows in ${t}`);
ok(/denied|policy/.test(await err(() => as("authenticated", b, () => q("insert into public.credit_ledger (user_id, reason, delta, remaining) values ($1, 'admin', 99, 99)", [b])))), "nobody gives themselves pictures");
ok(/denied|policy/.test(await err(() => as("authenticated", b, () => q("insert into public.subscriptions (user_id, plan_id, status) values ($1, 'pro', 'active')", [b])))), "nor a subscription");
ok(/denied/.test(await err(() => as("authenticated", b, () => make(b)))), "nor goes past the server");
ok(/denied/.test(await err(() => as("anon", "", () => q("select * from public.waitlist")))), "nobody reads the waiting list");
ok(await err(() => as("anon", "", () => q("insert into public.waitlist (email, list) values ('kund@example.com', 'nyheter')"))) === "", "but anybody can sign up");
ok(/policy/.test(await err(() => as("anon", "", () => q("insert into public.waitlist (email, consent) values ('kund2@example.com', false)")))), "not without a yes");

/* ---- the proposals of 31 dec */
const c = await user(); await plus(c); await q("select public.ai_grant_plan($1, 'in1', 50, now() + interval '30 days')", [c]);
const spend = (usd, u = c) => q("insert into public.generations (user_id, idem_key, mode, status, cost_usd, created_at) values ($1, 'x' || gen_random_uuid(), 'place', 'done', $2, now() - interval '1 minute')", [u, usd]);
await spend(100);
const free = await user();
ok(await err(() => make(free)) === "free_cap", "the free pictures have a limit of their own");
ok(await err(() => make(c)) === "", "and the one who pays goes on");
await q("delete from public.generations where cost_usd = 100"); ok(await err(() => make(free)) === "", "below the limit a free picture is made again");
await q("update public.app_settings set value = '14' where key = 'free_images_per_day'");
ok(await err(() => make(free)) === "free_cap", "a rush of free accounts stops for the day");
ok(await err(() => make(c)) === "", "but not those who pay");
await q("update public.app_settings set value = '200' where key = 'free_images_per_day'");
await spend(195); ok(await err(() => make(c)) === "global_cap", "the whole month's limit holds for everybody"); await q("delete from public.generations where cost_usd = 195");
ok(/denied/.test(await err(() => as("anon", "", () => db.exec("truncate public.plans cascade")))), "a visitor has no right to empty a table");
ok(/denied/.test(await err(() => as("authenticated", b, () => q("select * from public.app_settings")))), "nor to look at the settings");
ok((await as("anon", "", () => q("select * from public.plans"))).length === 3, "the plans can still be read");
ok(await err(() => as("authenticated", b, () => q("update public.profiles set full_name = 'Bo' where id = $1", [b]))) === "", "a customer still changes their own profile");
ok(/profiles_size/.test(await err(() => as("authenticated", b, () => q("update public.profiles set saved = jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 20000) i)) where id = $1", [b])))), "but does not fill the database with it");
await q("insert into public.waitlist (email, list) select 'k' || i || '@example.com', 'nyheter' from generate_series(1, 520) i").catch(() => {});
await q("insert into public.waitlist (email, list) select 'm' || i || '@example.com', 'nyheter' from generate_series(1, 495) i").catch(() => {});
ok(await err(async () => { for (let i = 0; i < 8; i++) await as("anon", "", () => q("insert into public.waitlist (email, list) values ($1, 'nyheter')", ["n" + i + "@example.com"])); }) === "busy", "a flood of sign-ups stops");
const bk = await one("select file_size_limit as s, allowed_mime_types as m from storage.buckets where id = 'rooms'"); ok(Number(bk.s) === 20971520 && bk.m.length === 3, "the rooms take pictures only");

/* the watchman */
const watch = async () => (await one("select public.ai_watch() as w")).w, kinds = async () => (await watch()).map((x) => x.kind).sort().join();
if (!OLD) {
  await q("delete from public.generations");
  ok(await kinds() === "", "nothing wrong: nothing is said");
  const f = await user(), x = (await make(f)).id; await q("select public.ai_fail($1, $2)", [x, 'provider 403: {"detail":"User is locked. Reason: Exhausted balance."}']);
  ok(await kinds() === "saldo", "the picture service says no: the founder is told");
  await q("select public.ai_watch_said($1)", [JSON.stringify(await watch())]); ok(await kinds() === "", "once a day");
  await q("update public.app_settings set value = '{\"saldo\":\"2026-01-01\"}' where key = 'vakt'"); ok(await kinds() === "saldo", "and again the next day if it goes on");
  await q("delete from public.generations"); await plus(f); await q("select public.ai_grant_plan($1, 'in2', 50, now() + interval '30 days')", [f]);
  for (let i = 0; i < 3; i++) await q("select public.ai_fail($1, 'timed out')", [(await make(f)).id]); ok(await kinds() === "fel", "many fail: said");
  for (let i = 0; i < 4; i++) await q("select public.ai_finish($1, 'a', 'b', 'c', 'm', 0.05)", [(await make(f)).id]); ok(await kinds() === "", "three of seven: not said");
  await spend(145, f); ok(await kinds() === "gratis,tak_snart", "three quarters of the month's limit"); await spend(45, f); ok(await kinds() === "gratis,tak", "and when it is reached");
  await q("delete from public.generations"); await q("insert into storage.objects (bucket_id, name, created_at) values ('rooms', $1, now() - interval '31 days')", [f + "/a.jpg"]); ok(await kinds() === "", "a photo of 31 days: tonight's cleaning takes it");
  await q("update storage.objects set created_at = now() - interval '33 days'"); ok(await kinds() === "foton", "one of 33 days: the cleaning has not worked"); await q("delete from storage.objects");
  await q("insert into public.inbox (kind, email, created_at) values ('angra', 'kund@example.com', now() - interval '1 hour')"); ok(await kinds() === "inkorg", "a withdrawal that was never mailed on"); await q("update public.inbox set mailed_at = now()"); ok(await kinds() === "", "mailed: quiet");
  ok(/denied/.test(await err(() => as("authenticated", b, watch))), "customers can't ask the watchman");
  ok((await q("select jobname from cron.job")).some((j) => j.jobname === "vakt"), "it is started by the clock");
}

/* accounts and subscriptions */
await q("update public.subscriptions set ends_at = null where user_id = $1", [c]).catch(() => {});
ok(await err(() => as("authenticated", c, () => q("select public.delete_my_account()"))) === "subscription_running", "an account with a plan that renews is not removed");
await q("update public.subscriptions set ends_at = now() + interval '9 days' where user_id = $1", [c]).catch(() => {});
const st = await as("authenticated", c, () => one("select public.ai_status() as s")); ok(st.s.plan === "plus" && !!st.s.ends_at, "a cancelled plan runs on, with its last day");
ok(await err(() => as("authenticated", c, () => q("select public.delete_my_account()"))) === "", "and then the account can go");
ok(!(await q("select 1 from public.generations where user_id = $1", [c])).length && !(await q("select 1 from public.profiles where id = $1", [c])).length, "with everything that was in it");
/* a withdrawal: price less what was used */
const w = await user(); await plus(w); await q("update public.subscriptions set latest_amount_paid = 9900, latest_payment_intent = 'pi' where user_id = $1", [w]); await q("select public.ai_grant_plan($1, 'in3', 50, now() + interval '30 days')", [w]);
for (let i = 0; i < 10; i++) await q("select public.ai_finish($1, 'a', 'b', 'c', 'm', 0.05)", [(await make(w)).id]);
const quote = (await one("select public.ai_withdraw_quote($1) as r", [w])).r; ok(quote.eligible && quote.used === 10 && quote.refund_ore === 7900, "ten of fifty used: 79 of 99 kr back " + JSON.stringify(quote));
await q("select public.ai_withdraw_begin($1)", [w]); await make(w).catch(() => {}); ok((await one("select public.ai_withdraw_begin($1) as r", [w])).r.refund_ore === 7900, "the sum is fixed while it is being paid back");
await q("select public.ai_withdraw_apply($1, 'w1')", [w]); ok((await one("select public.ai__plan($1) as p", [w])).p.id === "free" || /^\(?free/.test((await one("select public.ai__plan($1)::text as p", [w])).p), "and the plan is over");
console.log(`databas: ${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
"""
NEW = ["20261230_inkorg.sql", "20261230_lager.sql", "20261231_abonnemang_slut.sql", "20261231_skydd.sql", "20261231_vakt.sql"]
files = [["(grunden)", BASE], ["skema.sql", (ROOT / "supabase/skema.sql").read_text(encoding="utf-8")]]
files += [] if OLD else [[f, (ROOT / "supabase/migrations" / f).read_text(encoding="utf-8")] for f in NEW]
with tempfile.TemporaryDirectory() as t:
    import json
    Path(t, "f.json").write_text(json.dumps(files), encoding="utf-8")
    Path(t, "prov.mjs").write_text(CODE, encoding="utf-8")
    r = subprocess.run(["node", "--no-warnings", str(Path(t, "prov.mjs")), LITE, str(Path(t, "f.json")), "old" if OLD else "new"], capture_output=True, text=True, timeout=300)
print((r.stdout + r.stderr).strip()[-5000:])
sys.exit(r.returncode)
