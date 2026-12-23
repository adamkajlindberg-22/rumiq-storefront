-- Skapa fritt (founder 23 dec). PROPOSAL, not run until the founder says so. Adds a third kind of picture, "create".
-- plans.create_images: how many of the period's pictures may be made in Skapa fritt. null = all of them.
-- Safe to run while the site is live: "place" and "edit" work exactly as before, and the old page never asks for "create".
begin;

alter table public.generations drop constraint if exists generations_mode_check;
alter table public.generations add constraint generations_mode_check check (mode = any (array['place', 'edit', 'create']));

alter table public.plans add column if not exists create_images integer;
update public.plans set create_images = 3 where id = 'free';

-- how many Skapa fritt pictures are left this month; null = no separate limit
create or replace function public.ai__create_left(p_user uuid) returns integer
language sql stable security definer set search_path to 'public', 'pg_temp' as $function$
  select case when p.create_images is null then null else greatest(0, p.create_images - (
    select count(*)::int from public.generations g where g.user_id = p_user and g.mode = 'create' and g.status <> 'failed'
      and not g.quality_refunded and g.created_at >= (select m_start from public.ai__month_bounds()))) end
  from public.ai__plan(p_user) p
$function$;
revoke all on function public.ai__create_left(uuid) from public, anon, authenticated;

create or replace function public.ai_reserve(p_user uuid, p_idem text, p_mode text, p_scene jsonb, p_edit jsonb, p_cost numeric)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare pl public.plans; g record; gen record; newid uuid; day_used int; b record; spent numeric; n int;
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
  select count(*) into day_used from public.generations
    where user_id = p_user and status <> 'failed'
      and created_at >= (date_trunc('day', now() at time zone 'Europe/Stockholm') at time zone 'Europe/Stockholm');
  if day_used >= pl.daily_cap then raise exception 'daily_cap'; end if;
  select * into b from public.ai__month_bounds();
  select coalesce(sum(cost_usd), 0) into spent from public.generations where status <> 'failed' and created_at >= b.m_start;
  if spent + coalesce(p_cost, 0) > (public.ai__setting('monthly_cap_usd'))::numeric then raise exception 'global_cap'; end if;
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
    'quality_left', case when pl.unlimited then 0 else greatest(0, (public.ai__setting('quality_refunds_per_month'))::int - q_used) end,
    'withdraw_until', case when pl.id <> 'free' and s.started_at is not null then s.started_at + interval '14 days' end
  );
end $function$;

commit;
