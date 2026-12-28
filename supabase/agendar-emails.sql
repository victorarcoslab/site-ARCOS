-- Run by hand in the Supabase SQL editor on the day Victor authorizes the first send. Not a migration.
-- Replace the text between < > and do not save the filled-in file. The secret is the same as ENVIO_SEGREDO in the functions.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
SELECT vault.create_secret('<ENVIO_SEGREDO>', 'emails_diarios_segredo');
-- 11:00 and 11:20 UTC = 8:00 and 8:20 in São Paulo. The second run only finishes what the first left open and new sign-ups.
SELECT cron.schedule('emails-diarios', '0,20 11 * * *', $$
 SELECT net.http_post(
  url := 'https://hkssyakotthdpwzldkyf.supabase.co/functions/v1/emails-diarios',
  headers := jsonb_build_object('Content-Type', 'application/json',
   'x-envio-segredo', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'emails_diarios_segredo')),
  body := '{}'::jsonb, timeout_milliseconds := 150000);
$$);
-- Turn on:  UPDATE public.emails_config SET ligado = true;
-- Turn off: UPDATE public.emails_config SET ligado = false;
