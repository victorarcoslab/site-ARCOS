-- Premium subscription. Cards, CPF and addresses stay at Asaas: here there are only identifiers, dates and amounts.
-- Browsers have no access to these tables or functions. The Edge Functions use the secret key.
BEGIN;
CREATE TABLE public.premium_ajustes (
 unico boolean PRIMARY KEY DEFAULT true CHECK (unico),
 ligado boolean NOT NULL DEFAULT false,
 valor numeric(8,2) NOT NULL DEFAULT 39.90 CHECK (valor >= 5)
);
INSERT INTO public.premium_ajustes DEFAULT VALUES;

-- One row per attempt to subscribe. A student has at most one open row.
CREATE TABLE public.assinaturas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 aluno uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 valor numeric(8,2) NOT NULL,
 link_id text UNIQUE,
 link_url text,
 asaas_id text UNIQUE,
 criada_em timestamptz NOT NULL DEFAULT now(),
 encerrada_em timestamptz
);
CREATE UNIQUE INDEX assinaturas_uma_aberta ON public.assinaturas(aluno) WHERE encerrada_em IS NULL;
CREATE INDEX assinaturas_aluno ON public.assinaturas(aluno);

CREATE TABLE public.pagamentos (
 id text PRIMARY KEY,
 assinatura uuid NOT NULL REFERENCES public.assinaturas(id) ON DELETE CASCADE,
 estado text NOT NULL CHECK (estado IN ('pendente','pago','devolvido','removido')),
 valor numeric(10,2) NOT NULL,
 meio text,
 vencimento date NOT NULL,
 pago_em date,
 url text,
 atualizado timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pagamentos_assinatura ON public.pagamentos(assinatura);

ALTER TABLE public.premium_ajustes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assinaturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagamentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.premium_ajustes, public.assinaturas, public.pagamentos FROM PUBLIC, anon, authenticated;

-- Deleting an account must not leave a card being charged at Asaas.
CREATE FUNCTION public.assinatura_impede_exclusao() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 IF OLD.encerrada_em IS NULL AND OLD.link_id IS NOT NULL THEN
  RAISE EXCEPTION 'Cancele a assinatura Premium antes de excluir a conta.' USING ERRCODE = '23503';
 END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER assinatura_impede_exclusao BEFORE DELETE ON public.assinaturas
 FOR EACH ROW EXECUTE FUNCTION public.assinatura_impede_exclusao();

-- Each paid charge is worth one month from its due date. An open subscription has 5 extra days for the bank slip or a new card attempt.
CREATE FUNCTION public.eh_premium(p_aluno uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.pagamentos p JOIN public.assinaturas a ON a.id = p.assinatura
  WHERE a.aluno = p_aluno AND p.estado = 'pago' AND p.valor >= a.valor
   AND (now() AT TIME ZONE 'America/Sao_Paulo')::date
    < (p.vencimento + interval '1 month')::date + CASE WHEN a.encerrada_em IS NULL THEN 5 ELSE 0 END
 )
$$;

CREATE FUNCTION public.assinatura_estado(p_aluno uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
 premium boolean := public.eh_premium(p_aluno);
 ajuste public.premium_ajustes;
 aberta public.assinaturas;
 ultimo record;
 cobranca record;
BEGIN
 SELECT * INTO ajuste FROM public.premium_ajustes;
 SELECT * INTO aberta FROM public.assinaturas WHERE aluno = p_aluno AND encerrada_em IS NULL;
 SELECT p.vencimento, p.meio INTO ultimo FROM public.pagamentos p JOIN public.assinaturas a ON a.id = p.assinatura
  WHERE a.aluno = p_aluno AND p.estado = 'pago' ORDER BY p.vencimento DESC LIMIT 1;
 SELECT p.url, p.vencimento, p.valor, p.meio INTO cobranca FROM public.pagamentos p
  WHERE p.assinatura = aberta.id AND p.estado = 'pendente' AND p.vencimento <= hoje + 7 ORDER BY p.vencimento LIMIT 1;
 RETURN jsonb_build_object(
  'ligado', ajuste.ligado,
  'valor', coalesce(aberta.valor, ajuste.valor),
  'premium', premium,
  'situacao', CASE
   WHEN aberta.id IS NULL THEN CASE WHEN premium THEN 'cancelada' ELSE 'nenhuma' END
   WHEN NOT EXISTS (SELECT 1 FROM public.pagamentos p WHERE p.assinatura = aberta.id AND p.estado = 'pago') THEN 'aguardando'
   WHEN NOT premium OR cobranca.vencimento < hoje THEN 'atrasada'
   ELSE 'ativa' END,
  'ate', (ultimo.vencimento + interval '1 month')::date,
  'meio', ultimo.meio,
  'cobranca', CASE WHEN cobranca.url IS NOT NULL THEN
   jsonb_build_object('url', cobranca.url, 'vencimento', cobranca.vencimento, 'valor', cobranca.valor, 'meio', cobranca.meio) END
 );
END $$;

-- Returns the open attempt, or creates one. Two clicks at once get the same row.
CREATE FUNCTION public.assinatura_abrir(p_aluno uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 ajuste public.premium_ajustes;
 linha public.assinaturas;
BEGIN
 SELECT * INTO ajuste FROM public.premium_ajustes;
 IF NOT ajuste.ligado THEN
  RAISE EXCEPTION 'A assinatura ainda não está disponível.' USING ERRCODE = 'P0001';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('premium:' || p_aluno::text, 0));
 SELECT * INTO linha FROM public.assinaturas WHERE aluno = p_aluno AND encerrada_em IS NULL;
 IF linha.id IS NULL THEN
  IF (SELECT count(*) FROM public.assinaturas WHERE aluno = p_aluno AND criada_em > now() - interval '1 day') >= 5 THEN
   RAISE EXCEPTION 'Muitas tentativas hoje. Tente de novo amanhã.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.assinaturas (aluno, valor) VALUES (p_aluno, ajuste.valor) RETURNING * INTO linha;
 END IF;
 RETURN jsonb_build_object('id', linha.id, 'valor', linha.valor, 'link', linha.link_url);
END $$;

-- Keeps the first link. The caller deletes its own link when another one was stored before.
CREATE FUNCTION public.assinatura_guardar_link(p_id uuid, p_link text, p_url text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE linha public.assinaturas;
BEGIN
 UPDATE public.assinaturas SET link_id = p_link, link_url = p_url WHERE id = p_id AND link_id IS NULL AND encerrada_em IS NULL;
 SELECT * INTO linha FROM public.assinaturas WHERE id = p_id AND encerrada_em IS NULL;
 RETURN jsonb_build_object('link_id', linha.link_id, 'link', linha.link_url);
END $$;

CREATE FUNCTION public.assinatura_aberta(p_aluno uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT jsonb_build_object('id', id, 'link_id', link_id, 'asaas_id', asaas_id)
 FROM public.assinaturas WHERE aluno = p_aluno AND encerrada_em IS NULL
$$;

-- Finds the attempt behind a charge and ties the first Asaas subscription to it. NULL: the charge is not from this site.
CREATE FUNCTION public.assinatura_vincular(p_link text, p_asaas text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE linha public.assinaturas;
BEGIN
 SELECT * INTO linha FROM public.assinaturas WHERE link_id = p_link OR asaas_id = p_asaas
  ORDER BY (asaas_id = p_asaas) DESC NULLS LAST LIMIT 1 FOR UPDATE;
 IF linha.id IS NULL THEN RETURN NULL; END IF;
 IF linha.asaas_id IS NULL AND p_asaas IS NOT NULL THEN
  UPDATE public.assinaturas SET asaas_id = p_asaas WHERE id = linha.id RETURNING * INTO linha;
 END IF;
 RETURN jsonb_build_object('id', linha.id, 'asaas_id', linha.asaas_id, 'encerrada', linha.encerrada_em IS NOT NULL);
END $$;

CREATE FUNCTION public.pagamento_guardar(p_assinatura uuid, p_id text, p_estado text, p_valor numeric, p_meio text,
 p_vencimento date, p_pago_em date, p_url text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 INSERT INTO public.pagamentos (id, assinatura, estado, valor, meio, vencimento, pago_em, url)
 VALUES (p_id, p_assinatura, p_estado, p_valor, p_meio, p_vencimento, p_pago_em, p_url)
 ON CONFLICT (id) DO UPDATE SET estado = excluded.estado, valor = excluded.valor, meio = excluded.meio,
  vencimento = excluded.vencimento, pago_em = excluded.pago_em, url = excluded.url, atualizado = now()
$$;

CREATE FUNCTION public.assinatura_encerrar(p_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 UPDATE public.assinaturas SET encerrada_em = now() WHERE id = p_id AND encerrada_em IS NULL
$$;

DO $$
DECLARE f regprocedure;
BEGIN
 FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND (p.proname LIKE 'assinatura\_%' OR p.proname IN ('eh_premium','pagamento_guardar')) LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
 END LOOP;
END $$;
COMMIT;
