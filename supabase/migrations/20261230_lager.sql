-- FÖRSLAG, inte kört. Mejlar varje morgon dem som bett om ett mejl när en slutsåld vara är tillbaka (studio-server.md 26).
-- Använder samma nyckel ur valvet som ai-cleanup (20261223_radera_foton.sql).
select cron.schedule('lager-mejl', '12 6 * * *', $job$
  select net.http_post(
    url := 'https://viiqzkuwmhnnhtlcwlpi.supabase.co/functions/v1/lager',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || public.ai_cleanup_key()),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$job$);
