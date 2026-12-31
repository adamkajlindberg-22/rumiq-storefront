-- RumIQ: databasen pa AI-servern som den ser ut den 31 december 2026, efter abonnemang_slut och skydd.
-- En kopia, sa att den gar att bygga upp igen, och det test/databas.py provar forslagen i migrations/ mot.
-- Inga kunduppgifter och inga nycklar. Hamta en ny kopia nar nagot har korts pa servern.

create table public.plans (id text primary key, name text not null, price_sek integer not null, monthly_images integer not null, daily_cap integer not null,
  free_play boolean not null default false, stripe_price_id text, unlimited boolean not null default false, create_images integer);
create table public.app_settings (key text primary key, value jsonb not null);
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text, phone text, address jsonb not null default '{}'::jsonb,
  marketing boolean not null default false, locale text not null default 'sv', saved jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), ai_consent_at timestamptz);
create table public.subscriptions (user_id uuid primary key references auth.users(id) on delete cascade, stripe_customer_id text unique, stripe_subscription_id text unique,
  plan_id text references public.plans(id), status text, started_at timestamptz, current_period_start timestamptz, current_period_end timestamptz, latest_payment_intent text,
  updated_at timestamptz not null default now(), latest_amount_paid integer, withdraw_refund_ore integer, withdraw_used integer, ends_at timestamptz);
create table public.generations (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, idem_key text not null,
  mode text not null check (mode in ('place', 'edit', 'create')), status text not null default 'running' check (status in ('running', 'done', 'failed')),
  scene jsonb not null default '[]'::jsonb, edit jsonb, parent_id uuid references public.generations(id) on delete set null, room_path text, guide_path text, result_path text, hd_path text,
  model text, cost_usd numeric not null default 0, error text, quality_refunded boolean not null default false, quality_reason text, created_at timestamptz not null default now(), unique (user_id, idem_key));
create table public.credit_ledger (id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('free_monthly', 'plan_grant', 'purchase_bonus', 'admin', 'generation', 'refund', 'quality_refund', 'withdrawal')),
  delta integer not null, remaining integer, grant_id bigint references public.credit_ledger(id) on delete set null, generation_id uuid references public.generations(id) on delete set null,
  ref text, expires_at timestamptz, created_at timestamptz not null default now());
create table public.waitlist (id bigint generated always as identity primary key, email text not null check (length(email) between 6 and 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  list text not null default 'väntelista' check (length(list) <= 120), note text check (note is null or length(note) <= 500), lang text check (lang is null or lang in ('sv', 'en')),
  consent boolean not null default true, created_at timestamptz not null default now(), unique (email, list));
create table public.swipe_events (id bigint generated always as identity primary key, created_at timestamptz not null default now(), item text not null check (char_length(item) between 1 and 80),
  choice text not null check (choice in ('save', 'cart', 'skip')), ctx text not null default 'svep' check (char_length(ctx) <= 40), sid text check (char_length(sid) <= 16));

create unique index credit_ledger_once on public.credit_ledger (user_id, reason, ref) where ref is not null;
create index credit_ledger_open on public.credit_ledger (user_id) where remaining > 0;
create index generations_user_created on public.generations (user_id, created_at desc);
create index swipe_events_item_idx on public.swipe_events (item);
create index swipe_events_created_idx on public.swipe_events (created_at);

insert into public.plans (id, name, price_sek, monthly_images, daily_cap, free_play, unlimited, create_images) values
  ('free', 'Gratis', 0, 10, 10, false, false, 3), ('plus', 'Studio Plus', 99, 50, 30, true, false, null), ('pro', 'Studio Pro', 499, 0, 100, true, true, null);
insert into public.app_settings (key, value) values ('est_cost_usd', '0.05'), ('monthly_cap_usd', '190'), ('prompt_version', '1'), ('room_retention_days', '30'),
  ('quality_refunds_per_month', '3'), ('max_products', '6'), ('free_cap_usd', '95'), ('free_images_per_day', '200'), ('fal_model', '"google/nano-banana-2.1/edit"');

CREATE OR REPLACE FUNCTION public.ai__month_bounds(OUT m_start timestamp with time zone, OUT m_end timestamp with time zone)
 RETURNS record
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select (date_trunc('month', now() at time zone 'Europe/Stockholm') at time zone 'Europe/Stockholm'),
         ((date_trunc('month', now() at time zone 'Europe/Stockholm') + interval '1 month') at time zone 'Europe/Stockholm')
$function$;

CREATE OR REPLACE FUNCTION public.ai__setting(k text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select value from public.app_settings where key = k $function$;

CREATE OR REPLACE FUNCTION public.ai__plan(p_user uuid)
 RETURNS plans
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select p.* from public.plans p
  where p.id = coalesce((
    select s.plan_id from public.subscriptions s
    where s.user_id = p_user and s.status in ('active', 'trialing', 'past_due') and s.current_period_end > now()
  ), 'free')
$function$;

CREATE OR REPLACE FUNCTION public.ai__balance(p_user uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(sum(remaining), 0)::int from public.credit_ledger
  where user_id = p_user and remaining > 0 and (expires_at is null or expires_at > now())
$function$;

CREATE OR REPLACE FUNCTION public.ai__create_left(p_user uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select case when p.create_images is null then null else greatest(0, p.create_images - (
    select count(*)::int from public.generations g where g.user_id = p_user and g.mode = 'create' and g.status <> 'failed'
      and not g.quality_refunded and g.created_at >= (select m_start from public.ai__month_bounds()))) end
  from public.ai__plan(p_user) p
$function$;

CREATE OR REPLACE FUNCTION public.ai__lazy_free(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare b record; pl public.plans;
begin
  pl := public.ai__plan(p_user);
  if pl.id <> 'free' then return; end if;
  select * into b from public.ai__month_bounds();
  insert into public.credit_ledger (user_id, reason, delta, remaining, ref, expires_at)
  values (p_user, 'free_monthly', pl.monthly_images, pl.monthly_images, to_char(b.m_start at time zone 'Europe/Stockholm', 'YYYY-MM'), b.m_end)
  on conflict do nothing;
end $function$;

CREATE OR REPLACE FUNCTION public.ai__reap(p_user uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare g record; n int := 0;
begin
  for g in select id from public.generations
    where status = 'running' and created_at < now() - interval '5 minutes' and (p_user is null or user_id = p_user)
  loop perform public.ai_fail(g.id, 'timed out'); n := n + 1; end loop;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.ai__refund(p_gen uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare d record; g record; b record;
begin
  select * into d from public.credit_ledger where generation_id = p_gen and reason = 'generation' limit 1;
  if not found then return; end if;
  select * into g from public.credit_ledger where id = d.grant_id for update;
  if found and (g.expires_at is null or g.expires_at > now()) then
    update public.credit_ledger set remaining = remaining + 1 where id = g.id;
    insert into public.credit_ledger (user_id, reason, delta, grant_id, generation_id) values (d.user_id, p_reason, 1, g.id, p_gen);
  else
    select * into b from public.ai__month_bounds();
    insert into public.credit_ledger (user_id, reason, delta, remaining, generation_id, expires_at) values (d.user_id, p_reason, 1, 1, p_gen, b.m_end);
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.ai_cleanup_key()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_temp'
AS $function$ select decrypted_secret from vault.decrypted_secrets where name = 'ai_cleanup' $function$;

CREATE OR REPLACE FUNCTION public.ai_cleanup_paths()
 RETURNS TABLE(bucket text, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'storage', 'pg_temp'
AS $function$
  select o.bucket_id::text, o.name from storage.objects o
  where o.bucket_id = 'rooms'
    and o.created_at < now() - make_interval(days => coalesce((select (value)::int from public.app_settings where key = 'room_retention_days'), 30))
  union all
  select o.bucket_id::text, o.name from storage.objects o
  where o.bucket_id in ('rooms', 'results')
    and not exists (select 1 from auth.users u where u.id::text = (storage.foldername(o.name))[1])
$function$;

CREATE OR REPLACE FUNCTION public.ai_fail(p_gen uuid, p_error text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare g record;
begin
  select * into g from public.generations where id = p_gen for update;
  if not found or g.status <> 'running' then return; end if;
  update public.generations set status = 'failed', error = left(coalesce(p_error, ''), 500), cost_usd = 0 where id = p_gen;
  perform public.ai__refund(p_gen, 'refund');
end $function$;

CREATE OR REPLACE FUNCTION public.ai_finish(p_gen uuid, p_room text, p_guide text, p_result text, p_model text, p_cost numeric)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare n int;
begin
  update public.generations set status = 'done', room_path = p_room, guide_path = p_guide, result_path = p_result, model = p_model, cost_usd = coalesce(p_cost, cost_usd)
  where id = p_gen and status = 'running';
  get diagnostics n = row_count;
  return n > 0;
end $function$;

CREATE OR REPLACE FUNCTION public.ai_give_consent()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare u uuid := auth.uid(); t timestamptz := now();
begin
  if u is null then raise exception 'not_signed_in'; end if;
  insert into public.profiles (id, ai_consent_at) values (u, t)
  on conflict (id) do update set ai_consent_at = t, updated_at = now();
  return t;
end $function$;

CREATE OR REPLACE FUNCTION public.ai_grant_plan(p_user uuid, p_ref text, p_images integer, p_expires timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare n int;
begin
  insert into public.credit_ledger (user_id, reason, delta, remaining, ref, expires_at)
  values (p_user, 'plan_grant', p_images, p_images, p_ref, p_expires) on conflict do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $function$;

CREATE OR REPLACE FUNCTION public.ai_quality_refund(p_gen uuid, p_reason text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare u uuid := auth.uid(); g record; b record; used int; maxq int := (public.ai__setting('quality_refunds_per_month'))::int;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  select * into g from public.generations where id = p_gen and user_id = u for update;
  if not found or g.status <> 'done' then raise exception 'not_found'; end if;
  if g.quality_refunded then raise exception 'already_refunded'; end if;
  select * into b from public.ai__month_bounds();
  select count(*) into used from public.generations where user_id = u and quality_refunded and created_at >= b.m_start;
  if used >= maxq then raise exception 'quality_limit'; end if;
  update public.generations set quality_refunded = true, quality_reason = left(coalesce(p_reason, ''), 200) where id = p_gen;
  perform public.ai__refund(p_gen, 'quality_refund');
  return maxq - used - 1;
end $function$;

create or replace function public.ai_reserve(p_user uuid, p_idem text, p_mode text, p_scene jsonb, p_edit jsonb, p_cost numeric) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare pl public.plans; g record; gen record; newid uuid; day_used int; day_start timestamptz; b record; spent numeric; n int;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  perform public.ai__reap(p_user);
  select id, status, result_path into gen from public.generations where user_id = p_user and idem_key = p_idem;
  if found then return jsonb_build_object('id', gen.id, 'created', false, 'status', gen.status, 'result_path', gen.result_path); end if;
  if (select ai_consent_at from public.profiles where id = p_user) is null then raise exception 'no_consent'; end if;
  n := jsonb_array_length(coalesce(p_scene, '[]'::jsonb));
  if n = 0 and p_mode <> 'create' then raise exception 'empty_scene'; end if;
  if n > (public.ai__setting('max_products'))::int then raise exception 'too_many_products'; end if;
  pl := public.ai__plan(p_user);
  if p_mode = 'edit' and not pl.free_play then raise exception 'free_play_locked'; end if;
  if p_mode = 'create' and public.ai__create_left(p_user) = 0 then raise exception 'create_locked'; end if;
  day_start := date_trunc('day', now() at time zone 'Europe/Stockholm') at time zone 'Europe/Stockholm';
  select count(*) into day_used from public.generations where user_id = p_user and status <> 'failed' and created_at >= day_start;
  if day_used >= pl.daily_cap then raise exception 'daily_cap'; end if;
  select * into b from public.ai__month_bounds();
  select coalesce(sum(cost_usd), 0) into spent from public.generations where status <> 'failed' and created_at >= b.m_start;
  if spent + coalesce(p_cost, 0) > (public.ai__setting('monthly_cap_usd'))::numeric then raise exception 'global_cap'; end if;
  if pl.id = 'free' then
    if spent + coalesce(p_cost, 0) > (public.ai__setting('free_cap_usd'))::numeric then raise exception 'free_cap'; end if;
    if (select count(*) from public.generations x where x.status <> 'failed' and x.created_at >= day_start
        and not exists (select 1 from public.subscriptions s where s.user_id = x.user_id and s.status in ('active', 'trialing', 'past_due') and s.current_period_end > now()))
       >= (public.ai__setting('free_images_per_day'))::int then raise exception 'free_cap'; end if;
  end if;
  if pl.unlimited then
    insert into public.generations (user_id, idem_key, mode, scene, edit, cost_usd)
      values (p_user, p_idem, p_mode, p_scene, p_edit, coalesce(p_cost, 0)) returning id into newid;
    return jsonb_build_object('id', newid, 'created', true, 'status', 'running');
  end if;
  perform public.ai__lazy_free(p_user);
  select * into g from public.credit_ledger
    where user_id = p_user and remaining > 0 and (expires_at is null or expires_at > now())
    order by expires_at nulls last, id limit 1 for update;
  if not found then raise exception 'no_credits'; end if;
  insert into public.generations (user_id, idem_key, mode, scene, edit, cost_usd)
    values (p_user, p_idem, p_mode, p_scene, p_edit, coalesce(p_cost, 0)) returning id into newid;
  update public.credit_ledger set remaining = remaining - 1 where id = g.id;
  insert into public.credit_ledger (user_id, reason, delta, grant_id, generation_id) values (p_user, 'generation', -1, g.id, newid);
  return jsonb_build_object('id', newid, 'created', true, 'status', 'running');
end $function$;

create or replace function public.ai_status() returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare u uuid := auth.uid(); pl public.plans; s record; b record; day_used int; q_used int;
begin
  if u is null then return jsonb_build_object('signed_in', false); end if;
  perform public.ai__lazy_free(u);
  pl := public.ai__plan(u);
  select * into s from public.subscriptions where user_id = u;
  select * into b from public.ai__month_bounds();
  select count(*) into day_used from public.generations
    where user_id = u and status <> 'failed'
      and created_at >= (date_trunc('day', now() at time zone 'Europe/Stockholm') at time zone 'Europe/Stockholm');
  select count(*) into q_used from public.generations where user_id = u and quality_refunded and created_at >= b.m_start;
  return jsonb_build_object(
    'signed_in', true,
    'consent', (select ai_consent_at from public.profiles where id = u) is not null,
    'plan', pl.id, 'plan_name', pl.name, 'free_play', pl.free_play, 'unlimited', pl.unlimited,
    'monthly_images', pl.monthly_images, 'price', pl.price_sek,
    'balance', case when pl.unlimited then greatest(0, pl.daily_cap - day_used) else public.ai__balance(u) end,
    'create_left', public.ai__create_left(u),
    'daily_used', day_used, 'daily_cap', pl.daily_cap,
    'period_end', case when pl.id <> 'free' then s.current_period_end else b.m_end end,
    'sub_status', s.status,
    'ends_at', case when pl.id <> 'free' then s.ends_at end,
    'quality_left', case when pl.unlimited then 0 else greatest(0, (public.ai__setting('quality_refunds_per_month'))::int - q_used) end,
    'withdraw_until', case when pl.id <> 'free' and s.started_at is not null then s.started_at + interval '14 days' end
  );
end $function$;

CREATE OR REPLACE FUNCTION public.ai_withdraw_apply(p_user uuid, p_ref text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare left_n int;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  select coalesce(sum(remaining), 0) into left_n from public.credit_ledger
    where user_id = p_user and reason = 'plan_grant' and remaining > 0 and (expires_at is null or expires_at > now());
  update public.credit_ledger set remaining = 0 where user_id = p_user and reason = 'plan_grant' and remaining > 0;
  insert into public.credit_ledger (user_id, reason, delta, ref) values (p_user, 'withdrawal', -left_n, p_ref) on conflict do nothing;
  update public.subscriptions set status = 'canceled', current_period_end = now(), updated_at = now() where user_id = p_user;
end $function$;

CREATE OR REPLACE FUNCTION public.ai_withdraw_begin(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s record; q jsonb;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  select * into s from public.subscriptions where user_id = p_user for update;
  if not found then raise exception 'not_eligible'; end if;
  if s.status = 'withdrawing' then
    return jsonb_build_object('eligible', true, 'used', s.withdraw_used, 'refund_ore', s.withdraw_refund_ore, 'payment_intent', s.latest_payment_intent, 'subscription', s.stripe_subscription_id);
  end if;
  q := public.ai_withdraw_quote(p_user);
  if not (q->>'eligible')::boolean then raise exception 'not_eligible'; end if;
  update public.subscriptions set status = 'withdrawing', withdraw_refund_ore = (q->>'refund_ore')::int, withdraw_used = (q->>'used')::int, updated_at = now() where user_id = p_user;
  return q;
end $function$;

CREATE OR REPLACE FUNCTION public.ai_withdraw_quote(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s record; pl public.plans; used int; elig boolean; base int; frac numeric;
begin
  select * into s from public.subscriptions where user_id = p_user;
  pl := public.ai__plan(p_user);
  elig := found and pl.id <> 'free' and s.started_at is not null and now() <= s.started_at + interval '14 days';
  select count(*) into used from public.generations
    where user_id = p_user and status = 'done' and not quality_refunded and created_at >= coalesce(s.current_period_start, now());
  if pl.unlimited then
    frac := least(1, greatest(0, extract(epoch from (now() - s.current_period_start))
      / nullif(extract(epoch from (s.current_period_end - s.current_period_start)), 0)));
    base := floor(pl.price_sek * (1 - coalesce(frac, 1)))::int * 100;
  else
    base := floor(pl.price_sek * greatest(0, 1 - used::numeric / greatest(pl.monthly_images, 1)))::int * 100;
  end if;
  return jsonb_build_object('eligible', coalesce(elig, false), 'used', used,
    'plan', pl.id, 'plan_name', pl.name, 'unlimited', pl.unlimited, 'monthly_images', pl.monthly_images,
    'refund_ore', case when elig then least(base, coalesce(s.latest_amount_paid, pl.price_sek * 100)) else 0 end,
    'payment_intent', s.latest_payment_intent, 'subscription', s.stripe_subscription_id);
end $function$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path to '' as $function$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.subscriptions s where s.user_id = auth.uid() and s.stripe_subscription_id is not null and s.ends_at is null
             and s.status in ('active', 'trialing', 'past_due', 'unpaid', 'incomplete')) then
    raise exception 'subscription_running';
  end if;
  delete from auth.users where id = auth.uid();
end; $function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, full_name, marketing, locale)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    coalesce((new.raw_user_meta_data->>'marketing')::boolean, false),
    coalesce(new.raw_user_meta_data->>'locale', 'sv')
  )
  on conflict (id) do nothing;
  return new;
end; $function$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin new.updated_at = now(); return new; end; $function$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.plans enable row level security; alter table public.app_settings enable row level security; alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security; alter table public.generations enable row level security; alter table public.credit_ledger enable row level security;
alter table public.waitlist enable row level security; alter table public.swipe_events enable row level security;
create policy plans_read on public.plans for select to anon, authenticated using (true);
create policy subs_own on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy gens_own on public.generations for select to authenticated using (user_id = (select auth.uid()));
create policy ledger_own on public.credit_ledger for select to authenticated using (user_id = (select auth.uid()));
create policy "Customers read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Customers create own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "Customers update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "Customers delete own profile" on public.profiles for delete to authenticated using ((select auth.uid()) = id);
create policy "visitors can sign up" on public.waitlist for insert to anon, authenticated with check (consent = true);
create policy "visitors can add swipe counts" on public.swipe_events for insert to anon, authenticated with check (true);

grant select on public.plans to anon, authenticated;
grant select on public.subscriptions, public.generations, public.credit_ledger to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant insert (email, list, note, lang, consent) on public.waitlist to anon, authenticated;
grant insert (item, choice, ctx, sid) on public.swipe_events to anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.ai_status(), public.ai_give_consent(), public.ai_quality_refund(uuid, text), public.delete_my_account() to authenticated;

-- Sparrar, storlekar och index (20261231_skydd.sql)
create index if not exists generations_created on public.generations (created_at) where status <> 'failed';
-- Ingen kan fylla databasen genom att skicka in mängder från sajtens öppna formulär eller sin egen profil.
create or replace function public.brake() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare n bigint;
begin
  execute format('select count(*) from public.%I where created_at > now() - interval ''1 hour''', tg_table_name) into n;
  if n >= tg_argv[0]::bigint then raise exception 'busy'; end if;
  return new;
end $function$;
revoke execute on function public.brake() from public, anon, authenticated;
create index if not exists waitlist_created on public.waitlist (created_at);
drop trigger if exists waitlist_brake on public.waitlist;
create trigger waitlist_brake before insert on public.waitlist for each row execute function public.brake(500);
drop trigger if exists swipe_brake on public.swipe_events;
create trigger swipe_brake before insert on public.swipe_events for each row execute function public.brake(20000);
alter table public.profiles drop constraint if exists profiles_size;
alter table public.profiles add constraint profiles_size check (pg_column_size(saved) <= 200000 and pg_column_size(address) <= 4000 and char_length(coalesce(full_name, '')) <= 200 and char_length(coalesce(phone, '')) <= 40);

-- Bildlådorna tar bara emot bilder, och inga jättefiler.
update storage.buckets set file_size_limit = 20971520, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id in ('rooms', 'results');

-- Snabbare när kontona och bilderna blir många.
create index if not exists credit_ledger_generation on public.credit_ledger (generation_id);
create index if not exists credit_ledger_grant on public.credit_ledger (grant_id);
create index if not exists generations_parent on public.generations (parent_id);
