-- Controle dos e-mails com o resultado da prova diagnóstica. Guarda só quem recebeu e quando, sem o resultado.
-- Só a função resultado-diagnostica usa. Limites: 2 por aluno e 30 no total a cada 24 horas,
-- para sobrar cota do Resend para confirmação de cadastro e troca de senha.
BEGIN;
CREATE TABLE public.envios_diagnostica (
 aluno uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 prova uuid NOT NULL,
 enviado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (aluno, prova)
);
CREATE INDEX envios_diagnostica_data ON public.envios_diagnostica (enviado_em);
ALTER TABLE public.envios_diagnostica ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.envios_diagnostica FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.reservar_envio_diagnostica(p_aluno uuid, p_prova uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('envios_diagnostica'));
 IF EXISTS (SELECT 1 FROM public.envios_diagnostica e WHERE e.aluno = p_aluno AND e.prova = p_prova) THEN RETURN 'repetido'; END IF;
 IF (SELECT count(*) FROM public.envios_diagnostica e WHERE e.enviado_em > now() - interval '24 hours') >= 30
  OR (SELECT count(*) FROM public.envios_diagnostica e WHERE e.aluno = p_aluno AND e.enviado_em > now() - interval '24 hours') >= 2 THEN RETURN 'limite'; END IF;
 INSERT INTO public.envios_diagnostica (aluno, prova) VALUES (p_aluno, p_prova);
 RETURN 'liberado';
END $$;
CREATE FUNCTION public.desfazer_envio_diagnostica(p_aluno uuid, p_prova uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 DELETE FROM public.envios_diagnostica WHERE aluno = p_aluno AND prova = p_prova;
$$;
REVOKE ALL ON FUNCTION public.reservar_envio_diagnostica(uuid, uuid), public.desfazer_envio_diagnostica(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_envio_diagnostica(uuid, uuid), public.desfazer_envio_diagnostica(uuid, uuid) TO service_role;
COMMIT;
