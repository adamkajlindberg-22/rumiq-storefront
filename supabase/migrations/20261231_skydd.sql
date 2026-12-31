-- Kört på servern 31 dec 2026. Skydd för de betalande kunderna och för databasen. Se docs/overlamning/studio-server.md, avsnitt 29.
-- Kör först när generate och skapa är driftsatta med den nya shared.ts (de känner igen svaret free_cap).

-- 1. Gratisbilderna får ett eget tak. Har någon skapat hundratals gratiskonton tar gratisbilderna slut, aldrig bilderna för den som betalar.
insert into public.app_settings (key, value) values ('free_cap_usd', '95'), ('free_images_per_day', '200') on conflict (key) do nothing;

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
revoke execute on function public.ai_reserve(uuid, text, text, jsonb, jsonb, numeric) from public, anon, authenticated;
create index if not exists generations_created on public.generations (created_at) where status <> 'failed';

-- 2. Webbläsaren får bara de rättigheter den använder. Reglerna (RLS) stoppar redan resten; det här är ett andra lås.
revoke all on public.app_settings, public.plans, public.subscriptions, public.generations, public.credit_ledger, public.profiles from anon, authenticated;
grant select on public.plans to anon, authenticated;
grant select on public.subscriptions, public.generations, public.credit_ledger to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;

-- 3. Ingen kan fylla databasen genom att skicka in mängder från sajtens öppna formulär eller sin egen profil.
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

-- 4. Bildlådorna tar bara emot bilder, och inga jättefiler.
update storage.buckets set file_size_limit = 20971520, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id in ('rooms', 'results');

-- 5. Snabbare när kontona och bilderna blir många.
create index if not exists credit_ledger_generation on public.credit_ledger (generation_id);
create index if not exists credit_ledger_grant on public.credit_ledger (grant_id);
create index if not exists generations_parent on public.generations (parent_id);
