-- The daily question follows the exam the student chose: lista is now that exam's id, and the sender skips questions already sent.
BEGIN;
ALTER TABLE public.emails_diarios DROP COLUMN posicao;

CREATE OR REPLACE FUNCTION public.lista_dos_emails(p_aluno uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 prova text;
 objetivo text;
BEGIN
 SELECT (p.dados ->> 'arcosProva')::jsonb ->> 'id', (p.dados ->> 'arcosDiagnostico')::jsonb ->> 'objetivo' INTO prova, objetivo
 FROM public.progresso p WHERE p.aluno = p_aluno;
 RETURN CASE WHEN prova ~ '^[a-z0-9-]{1,200}$' THEN prova WHEN objetivo IN ('medicina', 'administracao', 'concurso') THEN objetivo ELSE 'geral' END;
EXCEPTION WHEN invalid_text_representation THEN RETURN 'geral';
END $$;

-- p_tamanho: how many questions the shortest list has. Below it, there is always one the student has not received.
CREATE OR REPLACE FUNCTION public.reservar_emails_diarios(p_tamanho integer) RETURNS jsonb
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
  SELECT u.id,
   (SELECT max(d.dia) FROM public.emails_diarios d WHERE d.aluno = u.id AND d.estado = 'enviado') AS ultimo,
   (SELECT count(*) FROM public.emails_diarios d WHERE d.aluno = u.id AND d.estado <> 'falhou') + 1 AS numero,
   (SELECT d.questao FROM public.emails_diarios d WHERE d.aluno = u.id AND d.estado = 'enviado' ORDER BY d.dia DESC LIMIT 1) AS anterior
  FROM auth.users u JOIN public.novidades_email a ON a.aluno = u.id AND a.ativo
  WHERE u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until < now())
   AND NOT public.eh_premium(u.id) AND (NOT conf.em_teste OR u.id = conf.so_para)
   AND NOT EXISTS (SELECT 1 FROM public.emails_diarios d WHERE d.aluno = u.id AND d.dia = hoje)
 )
 INSERT INTO public.emails_diarios (aluno, dia, lista, numero, anterior)
 SELECT id, hoje, public.lista_dos_emails(id), numero, anterior FROM aptos
 WHERE numero <= p_tamanho ORDER BY ultimo NULLS FIRST, id LIMIT vagas;

 INSERT INTO public.emails_codigos (aluno) SELECT aluno FROM public.emails_diarios WHERE dia = hoje ON CONFLICT DO NOTHING;

 -- The new rows and the leftovers go through the same checks, so leaving the list or subscribing between runs counts.
 SELECT coalesce(jsonb_agg(jsonb_build_object('aluno', d.aluno, 'dia', d.dia, 'email', u.email, 'nome', u.raw_user_meta_data ->> 'nome',
   'lista', d.lista, 'numero', d.numero, 'anterior', d.anterior, 'codigo', c.codigo,
   'vistas', (SELECT coalesce(jsonb_agg(v.questao), '[]') FROM public.emails_diarios v WHERE v.aluno = d.aluno AND v.questao IS NOT NULL)) ORDER BY d.aluno), '[]')
 INTO fila
 FROM public.emails_diarios d JOIN auth.users u ON u.id = d.aluno
 JOIN public.novidades_email a ON a.aluno = d.aluno AND a.ativo
 JOIN public.emails_codigos c ON c.aluno = d.aluno
 WHERE d.dia = hoje AND d.estado = 'reservado' AND (d.mudado_em = now() OR d.mudado_em < now() - interval '10 minutes')
  AND NOT public.eh_premium(d.aluno) AND (NOT conf.em_teste OR d.aluno = conf.so_para);
 RETURN jsonb_build_object('ligado', true, 'fila', fila,
  'oferta', CASE WHEN conf.oferta_texto IS NOT NULL THEN jsonb_build_object('texto', conf.oferta_texto, 'url', conf.oferta_url) END);
END $$;
COMMIT;
