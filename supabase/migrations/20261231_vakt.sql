-- FÖRSLAG 31 dec, inte kört. Vakten: ett mejl till dig när något på servern har slutat fungera. Se docs/overlamning/studio-server.md, avsnitt 30.
-- Kör efter 20261231_skydd.sql och när funktionen vakt är driftsatt (verify_jwt av).

-- Det som behöver sägas nu och inte redan är sagt. Samma sak sägs högst en gång per dygn (taken en gång per månad).
create or replace function public.ai_watch() returns jsonb
language plpgsql security definer set search_path to 'public', 'storage', 'pg_temp' as $function$
declare b record; r record; a jsonb := '[]'::jsonb; said jsonb := coalesce(public.ai__setting('vakt'), '{}'::jsonb); n int; days int;
  d text := to_char(now() at time zone 'Europe/Stockholm', 'YYYY-MM-DD'); m text := to_char(now() at time zone 'Europe/Stockholm', 'YYYY-MM');
begin
  select * into b from public.ai__month_bounds();
  /* 1. bildtjänsten säger nej: saldot är slut, eller nyckeln fungerar inte */
  select count(*) as n, max(created_at) as at into r from public.generations where status = 'failed' and created_at > now() - interval '1 hour'
    and error ~* '(exhausted|balance|locked|provider 40[123])';
  if r.n > 0 then a := a || jsonb_build_object('kind', 'saldo', 'stamp', d, 'n', r.n); end if;
  /* 2. många bilder misslyckas av andra skäl */
  select count(*) filter (where status = 'failed') as bad, count(*) as n into r from public.generations where created_at > now() - interval '1 hour' and status <> 'running'
    and coalesce(error, '') !~* '(exhausted|balance|locked|provider 40[123])';
  if r.bad >= 3 and r.bad * 2 > r.n then a := a || jsonb_build_object('kind', 'fel', 'stamp', d, 'n', r.bad, 'of', r.n); end if;
  /* 3. månadens tak */
  select coalesce(sum(cost_usd), 0) as usd into r from public.generations where status <> 'failed' and created_at >= b.m_start;
  if r.usd >= (public.ai__setting('monthly_cap_usd'))::numeric * 0.98 then
    a := a || jsonb_build_object('kind', 'tak', 'stamp', m, 'usd', round(r.usd), 'of', public.ai__setting('monthly_cap_usd'));
  elsif r.usd >= (public.ai__setting('monthly_cap_usd'))::numeric * 0.75 then
    a := a || jsonb_build_object('kind', 'tak_snart', 'stamp', m, 'usd', round(r.usd), 'of', public.ai__setting('monthly_cap_usd'));
  end if;
  if public.ai__setting('free_cap_usd') is not null and r.usd >= (public.ai__setting('free_cap_usd'))::numeric then
    a := a || jsonb_build_object('kind', 'gratis', 'stamp', m, 'usd', round(r.usd), 'of', public.ai__setting('free_cap_usd'));
  end if;
  /* 4. foton som skulle ha raderats finns kvar (löftet i integritetspolicyn) */
  days := coalesce((public.ai__setting('room_retention_days'))::int, 30);
  select count(*) into n from storage.objects where bucket_id = 'rooms' and created_at < now() - make_interval(days => days + 2);
  if n > 0 then a := a || jsonb_build_object('kind', 'foton', 'stamp', d, 'n', n, 'days', days); end if;
  /* 5. meddelanden och ångrade köp som inte har mejlats vidare (när inkorgen finns) */
  if to_regclass('public.inbox') is not null then
    execute 'select count(*) from public.inbox where mailed_at is null and handled_at is null and created_at between now() - interval ''7 days'' and now() - interval ''30 minutes''' into n;
    if n > 0 then a := a || jsonb_build_object('kind', 'inkorg', 'stamp', d, 'n', n); end if;
  end if;
  return coalesce((select jsonb_agg(x) from jsonb_array_elements(a) x where said ->> (x ->> 'kind') is distinct from x ->> 'stamp'), '[]'::jsonb);
end $function$;

-- Kallas när mejlet har gått iväg, så att ett misslyckat mejl försöks igen.
create or replace function public.ai_watch_said(p jsonb) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  insert into public.app_settings (key, value)
    values ('vakt', coalesce((select jsonb_object_agg(x ->> 'kind', x ->> 'stamp') from jsonb_array_elements(p) x), '{}'::jsonb))
    on conflict (key) do update set value = public.app_settings.value || excluded.value;
end $function$;
revoke execute on function public.ai_watch(), public.ai_watch_said(jsonb) from public, anon, authenticated;

select cron.schedule('vakt', '7,37 * * * *', $job$
  select net.http_post(url := 'https://viiqzkuwmhnnhtlcwlpi.supabase.co/functions/v1/vakt',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || public.ai_cleanup_key()),
    body := '{}'::jsonb, timeout_milliseconds := 20000);
$job$);
