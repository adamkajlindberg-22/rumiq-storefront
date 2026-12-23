-- Raderar kundernas rumsfoton efter 30 dagar, varje natt (körd 24 dec efter grundarens ja).
-- Funktionen ai-cleanup har funnits sedan november, men inget har startat den. Går att köra två gånger.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- nyckeln görs här och lämnar aldrig databasen och funktionen
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'ai_cleanup') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'ai_cleanup', 'startar ai-cleanup varje natt');
  end if;
end $$;

create or replace function public.ai_cleanup_key() returns text
language sql stable security definer set search_path to 'pg_temp'
as $$ select decrypted_secret from vault.decrypted_secrets where name = 'ai_cleanup' $$;
revoke all on function public.ai_cleanup_key() from public, anon, authenticated;
grant execute on function public.ai_cleanup_key() to service_role;

-- 02.17 UTC; samma namn ersätter det gamla jobbet
select cron.schedule('ai-cleanup', '17 2 * * *', $job$
  select net.http_post(
    url := 'https://viiqzkuwmhnnhtlcwlpi.supabase.co/functions/v1/ai-cleanup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || public.ai_cleanup_key()),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$job$);
