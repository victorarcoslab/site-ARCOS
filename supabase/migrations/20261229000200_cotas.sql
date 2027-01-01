-- Optional quota answers. They can reveal race, disability or income, so they stay out of the progress row and of the sign-in token.
-- No row means the student did not answer. Clearing the answers deletes the row.
BEGIN;
CREATE TABLE public.cotas_aluno (
 aluno uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 cotas text[] NOT NULL CHECK (cardinality(cotas) BETWEEN 1 AND 6
  AND cotas <@ ARRAY['escola_publica','baixa_renda','pretos_pardos','indigenas','quilombolas','pcd']),
 autorizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cotas_aluno ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cotas_aluno FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.cotas_aluno TO authenticated;
CREATE POLICY cotas_do_aluno ON public.cotas_aluno FOR SELECT TO authenticated USING (aluno = (SELECT auth.uid()));

CREATE FUNCTION public.guardar_cotas(p_cotas text[], p_autorizo boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 quem uuid := auth.uid();
 escolhas text[];
BEGIN
 IF quem IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = quem AND u.email_confirmed_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Sessão inválida.' USING ERRCODE = '28000';
 END IF;
 SELECT coalesce(array_agg(DISTINCT c ORDER BY c), '{}') INTO escolhas FROM unnest(p_cotas) c;
 IF cardinality(escolhas) = 0 THEN
  DELETE FROM public.cotas_aluno WHERE aluno = quem;
  RETURN '{"cotas":[]}'::jsonb;
 END IF;
 IF p_autorizo IS NOT TRUE THEN
  RAISE EXCEPTION 'Falta a sua autorização para guardar as cotas.' USING ERRCODE = '22023';
 END IF;
 INSERT INTO public.cotas_aluno (aluno, cotas) VALUES (quem, escolhas)
 ON CONFLICT (aluno) DO UPDATE SET cotas = excluded.cotas, autorizado_em = now();
 RETURN jsonb_build_object('cotas', escolhas);
END $$;
REVOKE ALL ON FUNCTION public.guardar_cotas(text[], boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_cotas(text[], boolean) TO authenticated;
COMMIT;
