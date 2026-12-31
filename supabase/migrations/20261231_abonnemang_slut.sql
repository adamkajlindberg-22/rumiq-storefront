-- Kort pa servern 31 dec 2026. Uppsagda abonnemang och borttagna konton. Se docs/overlamning/studio-server.md, avsnitt 28.
-- 1. Dagen da ett uppsagt abonnemang tar slut. null = det fornyas.
alter table public.subscriptions add column if not exists ends_at timestamptz;

-- 2. ai_status skickar med den dagen. I ovrigt som forut.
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

-- 3. Kontot kan inte tas bort sa lange ett abonnemang fornyas: Stripe skulle fortsatta att debitera kortet.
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
