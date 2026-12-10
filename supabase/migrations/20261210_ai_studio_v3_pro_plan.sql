/* RumIQ Studio v3 (founder 10 dec 2026). Applied to the project "RumIQ" on 10 dec as migration ai_studio_v3_pro_plan.
   1. 10 free AI pictures a month (was 5). The day's ceiling follows, so the month's number is the only limit.
   2. A second paid plan, Studio Pro: no monthly count, 499 kr a month. A ceiling per day guards against scripts,
      and is low enough that one account alone can never use up the month's cost ceiling for everyone.
   3. The functions stop assuming that the only paid plan is 'plus'. */

alter table public.plans add column if not exists unlimited boolean not null default false;

update public.plans set monthly_images = 10, daily_cap = 10 where id = 'free';

insert into public.plans (id, name, price_sek, monthly_images, daily_cap, free_play, unlimited)
values ('pro', 'Studio Pro', 499, 0, 100, true, true)
on conflict (id) do update set name = excluded.name, price_sek = excluded.price_sek, monthly_images = excluded.monthly_images,
  daily_cap = excluded.daily_cap, free_play = excluded.free_play, unlimited = excluded.unlimited;

/* this month's free grant was made at the old number: top it up once (ai__lazy_free never touches an existing grant) */
update public.credit_ledger set remaining = remaining + (10 - delta), delta = 10
where reason = 'free_monthly' and delta < 10 and ref = to_char(now() at time zone 'Europe/Stockholm', 'YYYY-MM');

create or replace function public.ai_reserve(p_user uuid, p_idem text, p_mode text, p_scene jsonb, p_edit jsonb, p_cost numeric)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare pl public.plans; g record; gen record; newid uuid; day_used int; b record; spent numeric; n int;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  perform public.ai__reap(p_user);
  select id, status, result_path into gen from public.generations where user_id = p_user and idem_key = p_idem;
  if found then return jsonb_build_object('id', gen.id, 'created', false, 'status', gen.status, 'result_path', gen.result_path); end if;
  if (select ai_consent_at from public.profiles where id = p_user) is null then raise exception 'no_consent'; end if;
  n := jsonb_array_length(coalesce(p_scene, '[]'::jsonb));
  if n = 0 then raise exception 'empty_scene'; end if;
  if n > (public.ai__setting('max_products'))::int then raise exception 'too_many_products'; end if;
  pl := public.ai__plan(p_user);
  if p_mode = 'edit' and not pl.free_play then raise exception 'free_play_locked'; end if;
  select count(*) into day_used from public.generations
    where user_id = p_user and status <> 'failed'
      and created_at >= (date_trunc('day', now() at time zone 'Europe/Stockholm') at time zone 'Europe/Stockholm');
  if day_used >= pl.daily_cap then raise exception 'daily_cap'; end if;
  select * into b from public.ai__month_bounds();
  select coalesce(sum(cost_usd), 0) into spent from public.generations where status <> 'failed' and created_at >= b.m_start;
  if spent + coalesce(p_cost, 0) > (public.ai__setting('monthly_cap_usd'))::numeric then raise exception 'global_cap'; end if;
  if pl.unlimited then
    /* no count to draw from: the picture is recorded; the day's ceiling and the month's cost ceiling above still hold */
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

/* balance: for a plan without a count it is what is left of today, so "0" still means "not now" to every page */
create or replace function public.ai_status()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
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
    'daily_used', day_used, 'daily_cap', pl.daily_cap,
    'period_end', case when pl.id <> 'free' then s.current_period_end else b.m_end end,
    'sub_status', s.status,
    'quality_left', case when pl.unlimited then 0 else greatest(0, (public.ai__setting('quality_refunds_per_month'))::int - q_used) end,
    'withdraw_until', case when pl.id <> 'free' and s.started_at is not null then s.started_at + interval '14 days' end
  );
end $function$;

/* withdrawal within 14 days: the share used is pictures of the month's count, or, for a plan without a count, the
   share of the period that has passed */
create or replace function public.ai_withdraw_quote(p_user uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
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
