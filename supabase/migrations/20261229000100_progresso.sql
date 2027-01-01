-- Study progress of accounts held by Supabase Auth. Passwords and addresses stay in the auth schema.
-- Students read their own row. Every write goes through salvar_progresso, which checks the version and the fields.
BEGIN;
CREATE TABLE public.progresso (
 aluno uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 dados jsonb NOT NULL DEFAULT '{}'::jsonb,
 versao integer NOT NULL DEFAULT 0,
 atualizado timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.progresso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.progresso FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.progresso TO authenticated;
CREATE POLICY progresso_do_aluno ON public.progresso FOR SELECT TO authenticated USING (aluno = (SELECT auth.uid()));

CREATE FUNCTION public.salvar_progresso(p_versao integer, p_valores jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 quem uuid := auth.uid();
 campo text;
 valor jsonb;
 conteudo jsonb;
 atual public.progresso;
BEGIN
 IF quem IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = quem AND u.email_confirmed_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Sessão inválida.' USING ERRCODE = '28000';
 END IF;
 IF p_versao IS NULL OR p_versao < 0 OR p_valores IS NULL OR jsonb_typeof(p_valores) <> 'object' THEN
  RAISE EXCEPTION 'Dados inválidos.' USING ERRCODE = '22023';
 END IF;
 FOR campo, valor IN SELECT * FROM jsonb_each(p_valores) LOOP
  IF campo !~ '^(arcosProvas1-(livre|[0-5])|arcosDailyPlan|arcosLastTrack|arcosRetomar)$' OR jsonb_typeof(valor) <> 'string' THEN
   RAISE EXCEPTION 'Campo inválido.' USING ERRCODE = '22023';
  END IF;
  BEGIN
   conteudo := (valor #>> '{}')::jsonb;
  EXCEPTION WHEN invalid_text_representation OR untranslatable_character THEN
   RAISE EXCEPTION 'Dados incompletos.' USING ERRCODE = '22023';
  END;
  IF campo LIKE 'arcosProvas1-%' AND (jsonb_typeof(conteudo -> 'log') IS DISTINCT FROM 'array'
   OR jsonb_typeof(conteudo -> 'q') IS DISTINCT FROM 'object' OR jsonb_typeof(conteudo -> 'days') IS DISTINCT FROM 'object') THEN
   RAISE EXCEPTION 'Histórico inválido.' USING ERRCODE = '22023';
  END IF;
 END LOOP;

 INSERT INTO public.progresso (aluno) VALUES (quem) ON CONFLICT DO NOTHING;
 SELECT * INTO atual FROM public.progresso WHERE aluno = quem FOR UPDATE;
 IF atual.versao <> p_versao THEN
  RETURN jsonb_build_object('conflito', true, 'versao', atual.versao, 'dados', atual.dados);
 END IF;
 IF octet_length((atual.dados || p_valores)::text) > 2000000 THEN
  RAISE EXCEPTION 'Histórico muito grande para sincronizar.' USING ERRCODE = '54000';
 END IF;
 UPDATE public.progresso SET dados = dados || p_valores, versao = versao + 1, atualizado = now() WHERE aluno = quem;
 RETURN jsonb_build_object('versao', p_versao + 1);
END $$;
REVOKE ALL ON FUNCTION public.salvar_progresso(integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_progresso(integer, jsonb) TO authenticated;
COMMIT;
