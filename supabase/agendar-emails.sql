-- Run by hand in the Supabase SQL editor, only after Victor's yes. Not a migration.
-- Part 1, for the test: the secret and the call. Nothing is sent while emails_config.ligado is false.
CREATE EXTENSION IF NOT EXISTS pg_net;
SELECT vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'emails_diarios_segredo');
CREATE FUNCTION public.chamar_emails_diarios() RETURNS bigint
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 SELECT net.http_post(
  url := 'https://hkssyakotthdpwzldkyf.supabase.co/functions/v1/emails-diarios',
  headers := jsonb_build_object('Content-Type', 'application/json',
   'x-envio-segredo', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'emails_diarios_segredo')),
  body := '{}'::jsonb, timeout_milliseconds := 150000);
$$;
REVOKE ALL ON FUNCTION public.chamar_emails_diarios() FROM PUBLIC, anon, authenticated;
-- Test with one student:
--  UPDATE public.emails_config SET so_para = '<auth.users.id>', ligado = true;
--  SELECT public.chamar_emails_diarios();
--  SELECT status_code, content FROM net._http_response ORDER BY id DESC LIMIT 1;
--  UPDATE public.emails_config SET ligado = false;

-- Part 2, for everyone. 11:00 and 11:20 UTC = 8:00 and 8:20 in São Paulo. The second run finishes what the first left open.
--  CREATE EXTENSION IF NOT EXISTS pg_cron;
--  SELECT cron.schedule('emails-diarios', '0,20 11 * * *', 'SELECT public.chamar_emails_diarios()');
--  UPDATE public.emails_config SET em_teste = false, so_para = NULL, ligado = true;
-- Turn off: UPDATE public.emails_config SET ligado = false;
