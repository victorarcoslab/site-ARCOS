-- Rode em um Postgres descartável e vazio: psql -v ON_ERROR_STOP=1 -f testes/emails-banco.sql (a partir da raiz).
-- Imita só o que o envio usa do Supabase, do cadastro e da assinatura.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, banned_until timestamptz, raw_user_meta_data jsonb);
CREATE TABLE public.progresso (aluno uuid PRIMARY KEY, dados jsonb);
CREATE TABLE public.novidades_email (aluno uuid PRIMARY KEY, ativo boolean, texto text, aceito_em timestamptz DEFAULT now(), cancelado_em timestamptz);
CREATE TABLE public.premium_teste (aluno uuid);
CREATE FUNCTION public.eh_premium(p_aluno uuid) RETURNS boolean LANGUAGE sql STABLE AS 'SELECT EXISTS (SELECT 1 FROM public.premium_teste WHERE aluno = p_aluno)';
CREATE SCHEMA vault;
CREATE TABLE vault.decrypted_secrets (name text, decrypted_secret text);
INSERT INTO vault.decrypted_secrets VALUES ('emails_diarios_segredo', repeat('s', 40));
\i supabase/migrations/20261229001000_emails_diarios.sql
\i supabase/migrations/20270102020000_emails_pela_prova.sql
CREATE FUNCTION pg_temp.u(n int) RETURNS uuid LANGUAGE sql AS $$SELECT ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid$$;
-- 1 aceitou; 2 não respondeu; 3 recusou; 4 Premium; 5 sem confirmar o e-mail; 6 aceitou, quer Medicina; 7 bloqueado; 8 aceitou, diagnóstico estragado
INSERT INTO auth.users SELECT pg_temp.u(n), 'a' || n || '@example.com', CASE WHEN n <> 5 THEN now() END, CASE WHEN n = 7 THEN now() + interval '1 day' END, '{"nome":"Ana"}' FROM generate_series(1, 8) n;
INSERT INTO novidades_email (aluno, ativo) SELECT pg_temp.u(n), n <> 3 FROM unnest(ARRAY[1,3,4,5,6,7,8]) n;
INSERT INTO premium_teste VALUES (pg_temp.u(4));
INSERT INTO progresso VALUES (pg_temp.u(6), jsonb_build_object('arcosDiagnostico', '{"objetivo":"medicina"}')), (pg_temp.u(8), '{"arcosDiagnostico":"{quebrado"}');
CREATE FUNCTION pg_temp.fila() RETURNS int[] LANGUAGE sql AS $$
 SELECT coalesce(array_agg(right(e ->> 'aluno', 2)::int ORDER BY e ->> 'aluno'), '{}') FROM jsonb_array_elements(public.reservar_emails_diarios(60) -> 'fila') e $$;
DO $$
DECLARE r jsonb; i int; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 ASSERT pg_temp.fila() = '{}' AND NOT EXISTS (SELECT 1 FROM emails_diarios), 'desligado não reserva';
 UPDATE emails_config SET ligado = true;
 ASSERT pg_temp.fila() = '{}', 'em teste, sem ninguém indicado';
 UPDATE emails_config SET so_para = pg_temp.u(2);
 ASSERT pg_temp.fila() = '{}', 'o teste também exige o aceite';
 UPDATE emails_config SET so_para = pg_temp.u(6);
 ASSERT pg_temp.fila() = '{6}', 'em teste, só a pessoa indicada';
 DELETE FROM emails_diarios;
 UPDATE emails_config SET em_teste = false;
 ASSERT pg_temp.fila() = '{1,6,8}', 'só quem aceitou, confirmou e não é Premium';
 ASSERT (SELECT lista FROM emails_diarios WHERE aluno = pg_temp.u(6)) = 'medicina' AND (SELECT lista FROM emails_diarios WHERE aluno = pg_temp.u(8)) = 'geral', 'lista';
 PERFORM marcar_email_diario(pg_temp.u(1), hoje, 'enviado', 'v1-1');
 -- As linhas reservadas há mais de 10 minutos voltam, menos quem saiu ou assinou nesse meio tempo.
 UPDATE emails_diarios SET mudado_em = now() - interval '11 minutes' WHERE estado = 'reservado';
 PERFORM sair_dos_emails((SELECT codigo FROM emails_codigos WHERE aluno = pg_temp.u(6)));
 ASSERT (SELECT NOT ativo AND cancelado_em IS NOT NULL FROM novidades_email WHERE aluno = pg_temp.u(6)), 'saída';
 ASSERT pg_temp.fila() = '{8}', 'repete só o que ficou aberto';
 INSERT INTO premium_teste VALUES (pg_temp.u(8));
 ASSERT pg_temp.fila() = '{}', 'assinou, parou';
 DELETE FROM premium_teste WHERE aluno = pg_temp.u(8);
 -- Dia seguinte: o número avança, as questões já enviadas vão na resposta, gabarito da anterior, uma falha não gasta a questão.
 UPDATE emails_diarios SET dia = dia - 1, estado = CASE WHEN aluno = pg_temp.u(1) THEN estado ELSE 'falhou' END;
 SELECT reservar_emails_diarios(60) -> 'fila' INTO r;
 ASSERT jsonb_array_length(r) = 2 AND r -> 0 @> '{"numero":2,"vistas":["v1-1"],"anterior":"v1-1"}' AND r -> 1 @> '{"numero":1,"vistas":[],"anterior":null}', 'avanço ' || r;
 -- Lista esgotada e limite do dia: quem espera há mais tempo vai primeiro.
 UPDATE emails_diarios SET dia = dia - 10;
 ASSERT jsonb_array_length(reservar_emails_diarios(1) -> 'fila') = 0, 'fim da lista';
 UPDATE emails_config SET limite_dia = 1;
 ASSERT pg_temp.fila() = '{8}', 'limite e ordem';
 UPDATE emails_diarios SET mudado_em = now() - interval '1 minute'; -- now() não anda dentro da transação do teste
 ASSERT pg_temp.fila() = '{}', 'limite vale para o dia todo';
END $$;
DO $$
DECLARE c text[];
BEGIN
 FOREACH c SLICE 1 IN ARRAY ARRAY[['enem','medicina','enem'],['fuvest','outro','fuvest'],['concurso-2','concurso','concurso-2'],['caderno-x','concurso','caderno-x'],['<b>','concurso','geral']] LOOP
  UPDATE progresso SET dados = jsonb_build_object('arcosProva', jsonb_build_object('id', c[1], 'objetivo', c[2])::text) WHERE aluno = pg_temp.u(6);
  ASSERT lista_dos_emails(pg_temp.u(6)) = c[3], c[1];
 END LOOP;
 ASSERT conferir_segredo_dos_emails(repeat('s', 40)) AND NOT conferir_segredo_dos_emails('x') AND conferir_segredo_dos_emails(NULL) IS NOT TRUE, 'segredo';
END $$;
DO $$
DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY['lista_dos_emails(uuid)','reservar_emails_diarios(integer)','marcar_email_diario(uuid,date,text,text)','sair_dos_emails(uuid)','conferir_segredo_dos_emails(text)'] LOOP
  ASSERT NOT has_function_privilege('anon', 'public.' || f, 'EXECUTE') AND NOT has_function_privilege('authenticated', 'public.' || f, 'EXECUTE'), f;
 END LOOP;
 ASSERT NOT has_table_privilege('authenticated', 'emails_codigos', 'SELECT') AND NOT has_table_privilege('anon', 'emails_diarios', 'SELECT'), 'tabelas';
END $$;
\echo 'Banco do e-mail diário OK'
