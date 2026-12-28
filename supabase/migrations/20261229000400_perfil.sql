-- Names chosen after the address is confirmed, and the consent for daily marketing messages.
-- Only the apelido may be shown to other students, through a function that returns nothing else about them.
BEGIN;
CREATE TABLE public.perfis (
 aluno uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 usuario text NOT NULL UNIQUE CHECK (usuario ~ '^[a-z0-9][a-z0-9._-]{2,31}$'),
 apelido text NOT NULL CHECK (char_length(apelido) BETWEEN 3 AND 20),
 criado timestamptz NOT NULL DEFAULT now(),
 atualizado timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX perfis_apelido ON public.perfis (lower(apelido));

-- No row means the student never accepted. Send only while ativo is true.
CREATE TABLE public.novidades_email (
 aluno uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 ativo boolean NOT NULL,
 texto text NOT NULL,
 aceito_em timestamptz NOT NULL DEFAULT now(),
 cancelado_em timestamptz
);
ALTER TABLE public.perfis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.novidades_email ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.perfis, public.novidades_email FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.perfis, public.novidades_email TO authenticated;
CREATE POLICY perfil_do_aluno ON public.perfis FOR SELECT TO authenticated USING (aluno = (SELECT auth.uid()));
CREATE POLICY novidades_do_aluno ON public.novidades_email FOR SELECT TO authenticated USING (aluno = (SELECT auth.uid()));

CREATE FUNCTION public.guardar_perfil(p_usuario text, p_apelido text, p_novidades boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 quem uuid := auth.uid();
 v_usuario text := lower(btrim(p_usuario));
 v_apelido text := regexp_replace(btrim(p_apelido), '\s+', ' ', 'g');
 indice text;
BEGIN
 IF quem IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = quem AND u.email_confirmed_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Sessão inválida.' USING ERRCODE = '28000';
 END IF;
 IF v_usuario IS NULL OR v_usuario !~ '^[a-z0-9][a-z0-9._-]{2,31}$' THEN
  RAISE EXCEPTION 'Confira o nome de usuário.' USING ERRCODE = '22023', DETAIL = 'usuario';
 END IF;
 IF v_apelido IS NULL OR v_apelido !~ '^[[:alnum:]À-ÖØ-öø-ÿ][[:alnum:]À-ÖØ-öø-ÿ ._-]{2,19}$' THEN
  RAISE EXCEPTION 'Confira o apelido.' USING ERRCODE = '22023', DETAIL = 'apelido';
 END IF;
 -- Names that could pass for the site itself.
 IF v_usuario ~ '^(admin|suporte|equipe)|arcos.?lab' THEN
  RAISE EXCEPTION 'Esse nome de usuário é reservado. Tente outro.' USING ERRCODE = '22023', DETAIL = 'usuario';
 END IF;
 IF lower(v_apelido) ~ '^(admin|suporte|equipe)|arcos.?lab' THEN
  RAISE EXCEPTION 'Esse apelido é reservado. Tente outro.' USING ERRCODE = '22023', DETAIL = 'apelido';
 END IF;
 BEGIN
  INSERT INTO public.perfis (aluno, usuario, apelido) VALUES (quem, v_usuario, v_apelido)
  ON CONFLICT (aluno) DO UPDATE SET usuario = excluded.usuario, apelido = excluded.apelido, atualizado = now();
 EXCEPTION WHEN unique_violation THEN
  GET STACKED DIAGNOSTICS indice = CONSTRAINT_NAME;
  IF indice = 'perfis_apelido' THEN
   RAISE EXCEPTION 'Esse apelido já foi escolhido. Tente outro.' USING ERRCODE = '22023', DETAIL = 'apelido';
  END IF;
  RAISE EXCEPTION 'Esse nome de usuário já foi escolhido. Tente outro.' USING ERRCODE = '22023', DETAIL = 'usuario';
 END;
 IF p_novidades THEN
  INSERT INTO public.novidades_email (aluno, ativo, texto) VALUES (quem, true, 'Um e-mail por dia com dicas, questões e ofertas do Arcos Lab.')
  ON CONFLICT (aluno) DO UPDATE SET ativo = true, texto = excluded.texto, aceito_em = now(), cancelado_em = NULL
  WHERE NOT public.novidades_email.ativo;
 ELSE
  UPDATE public.novidades_email SET ativo = false, cancelado_em = now() WHERE aluno = quem AND ativo;
 END IF;
 RETURN jsonb_build_object('usuario', v_usuario, 'apelido', v_apelido, 'novidades', coalesce(p_novidades, false));
END $$;
REVOKE ALL ON FUNCTION public.guardar_perfil(text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guardar_perfil(text, text, boolean) TO authenticated;
COMMIT;
