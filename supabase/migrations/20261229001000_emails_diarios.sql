-- Daily e-mail for students who accepted updates and are not Premium. Nothing is sent while emails_config.ligado is false.
-- Needs public.novidades_email (sign-up form) and public.eh_premium(uuid) (subscription). Students cannot reach any of these objects.
BEGIN;
CREATE TABLE public.emails_config (
 unica boolean PRIMARY KEY DEFAULT true CHECK (unica),
 ligado boolean NOT NULL DEFAULT false,
 limite_dia integer NOT NULL DEFAULT 40 CHECK (limite_dia BETWEEN 0 AND 100),
 so_para uuid REFERENCES auth.users(id) ON DELETE SET NULL, -- test run: only this student, and only when they accepted
 em_teste boolean NOT NULL DEFAULT true, -- while true, nobody but so_para receives anything
 oferta_texto text,
 oferta_url text CHECK (oferta_url LIKE 'https://arcoslab.com/%'),
 CHECK ((oferta_texto IS NULL) = (oferta_url IS NULL))
);
INSERT INTO public.emails_config DEFAULT VALUES;

CREATE TABLE public.emails_codigos (
 aluno uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 codigo uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
CREATE TABLE public.emails_diarios (
 aluno uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 dia date NOT NULL,
 lista text NOT NULL,
 posicao integer NOT NULL,
 numero integer NOT NULL,
 anterior text,
 estado text NOT NULL DEFAULT 'reservado' CHECK (estado IN ('reservado','enviado','falhou')),
 questao text,
 detalhe text,
 mudado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (aluno, dia)
);
CREATE INDEX emails_diarios_dia ON public.emails_diarios (dia);
ALTER TABLE public.emails_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emails_codigos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emails_diarios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.emails_config, public.emails_codigos, public.emails_diarios FROM PUBLIC, anon, authenticated;

-- Which list of questions suits the student. The only place to change when the chosen exam gets its own table.
CREATE FUNCTION public.lista_dos_emails(p_aluno uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 prova jsonb;
 objetivo text;
BEGIN
 SELECT (p.dados ->> 'arcosProva')::jsonb, (p.dados ->> 'arcosDiagnostico')::jsonb ->> 'objetivo' INTO prova, objetivo
 FROM public.progresso p WHERE p.aluno = p_aluno;
 objetivo := coalesce(prova ->> 'objetivo', objetivo);
 RETURN CASE
  WHEN objetivo = 'concurso' THEN 'concurso'
  WHEN prova ->> 'id' = 'enem' THEN 'geral'
  WHEN prova ->> 'id' ~ '^(fgv|insper)' OR (prova IS NULL AND objetivo = 'administracao') THEN 'administracao'
  WHEN prova IS NOT NULL OR objetivo = 'medicina' THEN 'medicina'
  ELSE 'geral' END;
EXCEPTION WHEN invalid_text_representation THEN RETURN 'geral';
END $$;

-- Picks who receives today, at most once a day each, those waiting longest first. Also returns rows left without an answer
-- by an earlier run today; the sender repeats them with the same key, so they do not arrive twice.
CREATE FUNCTION public.reservar_emails_diarios(p_tamanho integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 conf public.emails_config;
 hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
 vagas integer;
 fila jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('emails_diarios'));
 SELECT * INTO conf FROM public.emails_config;
 IF conf.ligado IS NOT TRUE THEN RETURN '{"ligado":false,"fila":[]}'::jsonb; END IF;
 SELECT greatest(conf.limite_dia - count(*), 0) INTO vagas FROM public.emails_diarios WHERE dia = hoje;

 WITH aptos AS (
  SELECT u.id, public.lista_dos_emails(u.id) AS lista,
   (SELECT max(d.dia) FROM public.emails_diarios d WHERE d.aluno = u.id AND d.estado = 'enviado') AS ultimo
  FROM auth.users u JOIN public.novidades_email a ON a.aluno = u.id AND a.ativo
  WHERE u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until < now())
   AND NOT public.eh_premium(u.id) AND (NOT conf.em_teste OR u.id = conf.so_para)
   AND NOT EXISTS (SELECT 1 FROM public.emails_diarios d WHERE d.aluno = u.id AND d.dia = hoje)
 ), contados AS (
  SELECT x.*, (SELECT count(*) FROM public.emails_diarios d WHERE d.aluno = x.id AND d.lista = x.lista AND d.estado <> 'falhou') AS posicao,
   (SELECT count(*) FROM public.emails_diarios d WHERE d.aluno = x.id AND d.estado <> 'falhou') + 1 AS numero,
   (SELECT d.questao FROM public.emails_diarios d WHERE d.aluno = x.id AND d.estado = 'enviado' ORDER BY d.dia DESC LIMIT 1) AS anterior
  FROM aptos x
 )
 INSERT INTO public.emails_diarios (aluno, dia, lista, posicao, numero, anterior)
 SELECT id, hoje, lista, posicao, numero, anterior FROM contados
 WHERE posicao < p_tamanho ORDER BY ultimo NULLS FIRST, id LIMIT vagas;

 INSERT INTO public.emails_codigos (aluno) SELECT aluno FROM public.emails_diarios WHERE dia = hoje ON CONFLICT DO NOTHING;

 -- The new rows and the leftovers go through the same checks, so leaving the list or subscribing between runs counts.
 SELECT coalesce(jsonb_agg(jsonb_build_object('aluno', d.aluno, 'dia', d.dia, 'email', u.email, 'nome', u.raw_user_meta_data ->> 'nome',
   'lista', d.lista, 'posicao', d.posicao, 'numero', d.numero, 'anterior', d.anterior, 'codigo', c.codigo) ORDER BY d.aluno), '[]')
 INTO fila
 FROM public.emails_diarios d JOIN auth.users u ON u.id = d.aluno
 JOIN public.novidades_email a ON a.aluno = d.aluno AND a.ativo
 JOIN public.emails_codigos c ON c.aluno = d.aluno
 WHERE d.dia = hoje AND d.estado = 'reservado' AND (d.mudado_em = now() OR d.mudado_em < now() - interval '10 minutes')
  AND NOT public.eh_premium(d.aluno) AND (NOT conf.em_teste OR d.aluno = conf.so_para);
 RETURN jsonb_build_object('ligado', true, 'fila', fila,
  'oferta', CASE WHEN conf.oferta_texto IS NOT NULL THEN jsonb_build_object('texto', conf.oferta_texto, 'url', conf.oferta_url) END);
END $$;

CREATE FUNCTION public.marcar_email_diario(p_aluno uuid, p_dia date, p_estado text, p_detalhe text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 UPDATE public.emails_diarios SET estado = p_estado, mudado_em = now(),
  questao = CASE WHEN p_estado = 'enviado' THEN p_detalhe END, detalhe = CASE WHEN p_estado <> 'enviado' THEN p_detalhe END
 WHERE aluno = p_aluno AND dia = p_dia AND estado = 'reservado';
$$;

-- The schedule and the sender share one random secret, created in the vault by agendar-emails.sql. Nobody has to copy it.
CREATE FUNCTION public.conferir_segredo_dos_emails(p_segredo text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM vault.decrypted_secrets s WHERE s.name = 'emails_diarios_segredo' AND length(s.decrypted_secret) >= 32
  AND sha256(convert_to(s.decrypted_secret, 'UTF8')) = sha256(convert_to(p_segredo, 'UTF8')));
$$;

CREATE FUNCTION public.sair_dos_emails(p_codigo uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 UPDATE public.novidades_email a SET ativo = false, cancelado_em = now()
 FROM public.emails_codigos c WHERE c.codigo = p_codigo AND a.aluno = c.aluno AND a.ativo;
$$;

REVOKE ALL ON FUNCTION public.lista_dos_emails(uuid), public.reservar_emails_diarios(integer),
 public.marcar_email_diario(uuid, date, text, text), public.sair_dos_emails(uuid), public.conferir_segredo_dos_emails(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_emails_diarios(integer),
 public.marcar_email_diario(uuid, date, text, text), public.sair_dos_emails(uuid), public.conferir_segredo_dos_emails(text) TO service_role;
COMMIT;
