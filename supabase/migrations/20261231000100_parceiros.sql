-- Partner coupons and commissions. Apply after 20261230000100_premium.sql.
-- No bank data is kept here: payouts happen outside the site and are only written down.
-- Browsers have no access to these tables or functions. The assinatura Edge Function uses the secret key.
BEGIN;
-- Percentages chosen by Victor on 2026-12-30. Coupons start turned off and cannot be turned on without both.
CREATE TABLE public.parceiros_ajustes (
 unico boolean PRIMARY KEY DEFAULT true CHECK (unico),
 ligado boolean NOT NULL DEFAULT false,
 comissao numeric(5,2) DEFAULT 30 CHECK (comissao BETWEEN 0 AND 80),
 desconto numeric(5,2) DEFAULT 10 CHECK (desconto BETWEEN 0 AND 80),
 carencia_dias integer NOT NULL DEFAULT 30 CHECK (carencia_dias BETWEEN 7 AND 120),
 CHECK (NOT ligado OR comissao IS NOT NULL AND desconto IS NOT NULL)
);
INSERT INTO public.parceiros_ajustes DEFAULT VALUES;

CREATE TABLE public.administradores (aluno uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE);

-- comissao and desconto, when filled, replace the general percentages for this partner.
CREATE TABLE public.parceiros (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 nome text NOT NULL CHECK (char_length(nome) BETWEEN 2 AND 80),
 cupom text NOT NULL UNIQUE CHECK (cupom ~ '^[A-Z0-9]{3,20}$'),
 aluno uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
 comissao numeric(5,2) CHECK (comissao BETWEEN 0 AND 80),
 desconto numeric(5,2) CHECK (desconto BETWEEN 0 AND 80),
 ativo boolean NOT NULL DEFAULT true,
 acesso_gratis boolean NOT NULL DEFAULT false,
 criado_em timestamptz NOT NULL DEFAULT now()
);

-- The percentages of the day are kept, so later changes do not touch who already subscribed.
CREATE TABLE public.indicacoes (
 assinatura uuid PRIMARY KEY REFERENCES public.assinaturas(id) ON DELETE CASCADE,
 parceiro uuid NOT NULL REFERENCES public.parceiros(id),
 comissao numeric(5,2) NOT NULL,
 desconto numeric(5,2) NOT NULL,
 criada_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX indicacoes_parceiro ON public.indicacoes(parceiro);

-- One row per paid charge. It has no link to the student, so deleting an account does not erase what the partner earned.
CREATE TABLE public.comissoes (
 pagamento text PRIMARY KEY,
 parceiro uuid NOT NULL REFERENCES public.parceiros(id),
 base numeric(10,2) NOT NULL,
 valor numeric(10,2) NOT NULL,
 pago_em date NOT NULL,
 valida boolean NOT NULL
);
CREATE INDEX comissoes_parceiro ON public.comissoes(parceiro);

CREATE TABLE public.repasses (
 id uuid PRIMARY KEY,
 parceiro uuid NOT NULL REFERENCES public.parceiros(id),
 valor numeric(10,2) NOT NULL CHECK (valor > 0),
 feito_em date NOT NULL,
 nota text NOT NULL DEFAULT '' CHECK (char_length(nota) <= 200),
 registrado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX repasses_parceiro ON public.repasses(parceiro);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['parceiros_ajustes','administradores','parceiros','indicacoes','comissoes','repasses'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
 END LOOP;
END $$;

-- Follows every change of the charge. A refund or chargeback makes the commission invalid, even after a payout.
CREATE FUNCTION public.comissao_acompanhar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE i public.indicacoes;
BEGIN
 SELECT * INTO i FROM public.indicacoes WHERE assinatura = NEW.assinatura;
 IF i.assinatura IS NULL THEN RETURN NULL; END IF;
 IF NEW.estado = 'pago' THEN
  INSERT INTO public.comissoes (pagamento, parceiro, base, valor, pago_em, valida)
  VALUES (NEW.id, i.parceiro, NEW.valor, round(NEW.valor * i.comissao / 100, 2),
   coalesce(NEW.pago_em, (now() AT TIME ZONE 'America/Sao_Paulo')::date), true)
  ON CONFLICT (pagamento) DO UPDATE SET base = excluded.base, valor = excluded.valor, valida = true;
 ELSE
  UPDATE public.comissoes SET valida = false WHERE pagamento = NEW.id;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER comissao_acompanhar AFTER INSERT OR UPDATE ON public.pagamentos
 FOR EACH ROW EXECUTE FUNCTION public.comissao_acompanhar();

-- Refuses with the reason, or returns the coupon with its price.
CREATE FUNCTION public.cupom_conferir(p_aluno uuid, p_cupom text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 ajuste public.parceiros_ajustes;
 p public.parceiros;
 cheio numeric := (SELECT valor FROM public.premium_ajustes);
 abate numeric;
BEGIN
 SELECT * INTO ajuste FROM public.parceiros_ajustes;
 SELECT * INTO p FROM public.parceiros WHERE cupom = upper(btrim(p_cupom)) AND ativo;
 IF NOT ajuste.ligado OR p.id IS NULL THEN
  RAISE EXCEPTION 'Este cupom não existe ou não vale mais.' USING ERRCODE = 'P0001';
 END IF;
 IF p.aluno = p_aluno THEN
  RAISE EXCEPTION 'Você não pode usar o seu próprio cupom.' USING ERRCODE = 'P0001';
 END IF;
 IF EXISTS (SELECT 1 FROM public.pagamentos g JOIN public.assinaturas a ON a.id = g.assinatura
  WHERE a.aluno = p_aluno AND g.estado IN ('pago','devolvido')) THEN
  RAISE EXCEPTION 'O cupom vale só para a primeira assinatura.' USING ERRCODE = 'P0001';
 END IF;
 abate := coalesce(p.desconto, ajuste.desconto);
 -- R$ 5 is the lowest charge Asaas accepts.
 RETURN jsonb_build_object('parceiro', p.id, 'cupom', p.cupom, 'desconto', abate,
  'comissao', coalesce(p.comissao, ajuste.comissao), 'cheio', cheio, 'valor', greatest(5, round(cheio * (100 - abate) / 100, 2)));
END $$;

DROP FUNCTION public.assinatura_abrir(uuid);
-- The discounted price is stored in the subscription, so it lasts while the subscription lasts.
CREATE FUNCTION public.assinatura_abrir(p_aluno uuid, p_cupom text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 ajuste public.premium_ajustes;
 linha public.assinaturas;
 cupom jsonb;
BEGIN
 SELECT * INTO ajuste FROM public.premium_ajustes;
 IF NOT ajuste.ligado THEN
  RAISE EXCEPTION 'A assinatura ainda não está disponível.' USING ERRCODE = 'P0001';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('premium:' || p_aluno::text, 0));
 IF p_cupom IS NOT NULL THEN cupom := public.cupom_conferir(p_aluno, p_cupom); END IF;
 SELECT * INTO linha FROM public.assinaturas WHERE aluno = p_aluno AND encerrada_em IS NULL;
 IF linha.id IS NULL THEN
  IF (SELECT count(*) FROM public.assinaturas WHERE aluno = p_aluno AND criada_em > now() - interval '1 day') >= 5 THEN
   RAISE EXCEPTION 'Muitas tentativas hoje. Tente de novo amanhã.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.assinaturas (aluno, valor) VALUES (p_aluno, coalesce((cupom ->> 'valor')::numeric, ajuste.valor)) RETURNING * INTO linha;
  IF cupom IS NOT NULL THEN
   INSERT INTO public.indicacoes (assinatura, parceiro, comissao, desconto)
   VALUES (linha.id, (cupom ->> 'parceiro')::uuid, (cupom ->> 'comissao')::numeric, (cupom ->> 'desconto')::numeric);
  END IF;
 ELSIF cupom IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.indicacoes
  WHERE assinatura = linha.id AND parceiro = (cupom ->> 'parceiro')::uuid) THEN
  RAISE EXCEPTION 'Já existe um pagamento em aberto sem este cupom. Desista dele para usar o cupom.' USING ERRCODE = 'P0001';
 END IF;
 RETURN jsonb_build_object('id', linha.id, 'valor', linha.valor, 'link', linha.link_url);
END $$;

-- Same rule as before, plus the partners who were given free access.
CREATE OR REPLACE FUNCTION public.eh_premium(p_aluno uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.pagamentos p JOIN public.assinaturas a ON a.id = p.assinatura
  WHERE a.aluno = p_aluno AND p.estado = 'pago' AND p.valor >= a.valor
   AND (now() AT TIME ZONE 'America/Sao_Paulo')::date
    < (p.vencimento + interval '1 month')::date + CASE WHEN a.encerrada_em IS NULL THEN 5 ELSE 0 END
 ) OR EXISTS (SELECT 1 FROM public.parceiros WHERE aluno = p_aluno AND ativo AND acesso_gratis)
$$;

-- Adds the coupon and the partner to the answer of the original function.
ALTER FUNCTION public.assinatura_estado(uuid) RENAME TO assinatura_estado_base;
CREATE FUNCTION public.assinatura_estado(p_aluno uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 base jsonb := public.assinatura_estado_base(p_aluno);
 cortesia boolean := EXISTS (SELECT 1 FROM public.parceiros WHERE aluno = p_aluno AND ativo AND acesso_gratis);
BEGIN
 RETURN base || jsonb_build_object(
  'situacao', CASE WHEN cortesia AND base ->> 'situacao' = 'cancelada' THEN 'cortesia' ELSE base ->> 'situacao' END,
  'cupons', (SELECT ligado FROM public.parceiros_ajustes),
  'cupom', (SELECT p.cupom FROM public.assinaturas a JOIN public.indicacoes i ON i.assinatura = a.id
   JOIN public.parceiros p ON p.id = i.parceiro WHERE a.aluno = p_aluno AND a.encerrada_em IS NULL),
  'parceiro', EXISTS (SELECT 1 FROM public.parceiros WHERE aluno = p_aluno),
  'administra', EXISTS (SELECT 1 FROM public.administradores WHERE aluno = p_aluno)
 );
END $$;

-- Totals only: the partner never sees who subscribed.
CREATE FUNCTION public.parceiro_resumo(p_parceiro uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
 ajuste public.parceiros_ajustes;
 p public.parceiros;
 ganho numeric;
 livre numeric;
 recebido numeric;
BEGIN
 SELECT * INTO ajuste FROM public.parceiros_ajustes;
 SELECT * INTO p FROM public.parceiros WHERE id = p_parceiro;
 SELECT coalesce(sum(valor), 0), coalesce(sum(valor) FILTER (WHERE pago_em + ajuste.carencia_dias <= hoje), 0)
  INTO ganho, livre FROM public.comissoes WHERE parceiro = p.id AND valida;
 SELECT coalesce(sum(valor), 0) INTO recebido FROM public.repasses WHERE parceiro = p.id;
 RETURN jsonb_build_object(
  'id', p.id, 'nome', p.nome, 'cupom', p.cupom, 'ativo', p.ativo, 'carencia', ajuste.carencia_dias,
  'comissao', coalesce(p.comissao, ajuste.comissao), 'desconto', coalesce(p.desconto, ajuste.desconto),
  'assinantes', (SELECT count(*) FROM public.indicacoes i JOIN public.assinaturas a ON a.id = i.assinatura
   WHERE i.parceiro = p.id AND a.encerrada_em IS NULL
    AND EXISTS (SELECT 1 FROM public.pagamentos g WHERE g.assinatura = a.id AND g.estado = 'pago')),
  'ganho', ganho, 'aguardando', ganho - livre, 'recebido', recebido, 'saldo', livre - recebido,
  'meses', coalesce((SELECT jsonb_agg(m ORDER BY m.mes DESC) FROM (
   SELECT to_char(pago_em, 'YYYY-MM') AS mes, count(*) AS pagamentos, sum(valor) AS valor
   FROM public.comissoes WHERE parceiro = p.id AND valida GROUP BY 1 ORDER BY 1 DESC LIMIT 12) m), '[]'),
  'repasses', coalesce((SELECT jsonb_agg(r ORDER BY r.feito_em DESC) FROM (
   SELECT feito_em, valor, nota FROM public.repasses WHERE parceiro = p.id ORDER BY feito_em DESC, registrado_em DESC LIMIT 12) r), '[]')
 );
END $$;

CREATE FUNCTION public.parceiro_painel(p_aluno uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE quem uuid := (SELECT id FROM public.parceiros WHERE aluno = p_aluno);
BEGIN
 IF quem IS NULL THEN RAISE EXCEPTION 'Esta conta não é de parceiro.' USING ERRCODE = 'P0001'; END IF;
 RETURN public.parceiro_resumo(quem);
END $$;

CREATE FUNCTION public.parceiros_exigir_admin(p_admin uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.administradores WHERE aluno = p_admin) THEN
  RAISE EXCEPTION 'Esta conta não administra o site.' USING ERRCODE = 'P0001';
 END IF;
END $$;

CREATE FUNCTION public.parceiros_listar(p_admin uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM public.parceiros_exigir_admin(p_admin);
 RETURN jsonb_build_object(
  'ajustes', (SELECT to_jsonb(a) - 'unico' FROM public.parceiros_ajustes a),
  'preco', (SELECT valor FROM public.premium_ajustes),
  'parceiros', coalesce((SELECT jsonb_agg(public.parceiro_resumo(p.id) || jsonb_build_object(
    'email', u.email, 'comissao_propria', p.comissao, 'desconto_proprio', p.desconto, 'acesso_gratis', p.acesso_gratis) ORDER BY p.nome)
   FROM public.parceiros p LEFT JOIN auth.users u ON u.id = p.aluno), '[]')
 );
END $$;

CREATE FUNCTION public.parceiros_ajustar(p_admin uuid, p_ligado boolean, p_comissao numeric, p_desconto numeric, p_carencia integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM public.parceiros_exigir_admin(p_admin);
 UPDATE public.parceiros_ajustes SET ligado = p_ligado, comissao = p_comissao, desconto = p_desconto, carencia_dias = p_carencia;
EXCEPTION WHEN check_violation OR not_null_violation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'Preencha comissão e desconto de 0 a 80%% e a espera de 7 a 120 dias.' USING ERRCODE = 'P0001';
END $$;

CREATE FUNCTION public.parceiro_salvar(p_admin uuid, p_id uuid, p_nome text, p_cupom text, p_email text,
 p_comissao numeric, p_desconto numeric, p_ativo boolean, p_acesso_gratis boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_cupom text := upper(btrim(p_cupom));
 conta uuid;
BEGIN
 PERFORM public.parceiros_exigir_admin(p_admin);
 IF btrim(coalesce(p_email, '')) <> '' THEN
  SELECT id INTO conta FROM auth.users WHERE lower(email) = lower(btrim(p_email)) AND email_confirmed_at IS NOT NULL;
  IF conta IS NULL THEN
   RAISE EXCEPTION 'Não há conta confirmada com esse e-mail. O parceiro precisa criar a conta antes, ou deixe o e-mail vazio.' USING ERRCODE = 'P0001';
  END IF;
 END IF;
 IF p_id IS NULL THEN
  INSERT INTO public.parceiros (nome, cupom, aluno, comissao, desconto, ativo, acesso_gratis)
  VALUES (btrim(p_nome), v_cupom, conta, p_comissao, p_desconto, p_ativo, p_acesso_gratis);
 ELSE
  IF EXISTS (SELECT 1 FROM public.parceiros p JOIN public.indicacoes i ON i.parceiro = p.id WHERE p.id = p_id AND p.cupom <> v_cupom) THEN
   RAISE EXCEPTION 'Este cupom já foi usado e não pode mudar de nome.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.parceiros SET nome = btrim(p_nome), cupom = v_cupom, aluno = conta, comissao = p_comissao,
   desconto = p_desconto, ativo = p_ativo, acesso_gratis = p_acesso_gratis WHERE id = p_id;
 END IF;
EXCEPTION
 WHEN unique_violation THEN
  RAISE EXCEPTION 'Esse cupom ou essa conta já é de outro parceiro.' USING ERRCODE = 'P0001';
 WHEN check_violation OR not_null_violation OR numeric_value_out_of_range THEN
  RAISE EXCEPTION 'Confira os campos. O cupom tem de 3 a 20 letras ou números, sem acento nem espaço, e as porcentagens vão de 0 a 80.' USING ERRCODE = 'P0001';
END $$;

-- The page sends the id, so a repeated click is written down once.
CREATE FUNCTION public.repasse_registrar(p_admin uuid, p_id uuid, p_parceiro uuid, p_valor numeric, p_feito_em date, p_nota text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM public.parceiros_exigir_admin(p_admin);
 PERFORM 1 FROM public.parceiros WHERE id = p_parceiro FOR UPDATE;
 IF EXISTS (SELECT 1 FROM public.repasses WHERE id = p_id) THEN RETURN; END IF;
 IF p_valor > (public.parceiro_resumo(p_parceiro) ->> 'saldo')::numeric THEN
  RAISE EXCEPTION 'O valor é maior que o saldo liberado.' USING ERRCODE = 'P0001';
 END IF;
 INSERT INTO public.repasses (id, parceiro, valor, feito_em, nota) VALUES (p_id, p_parceiro, p_valor, p_feito_em, coalesce(p_nota, ''));
EXCEPTION WHEN check_violation OR not_null_violation OR foreign_key_violation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'Confira o valor e a data do repasse.' USING ERRCODE = 'P0001';
END $$;

DO $$
DECLARE f regprocedure;
BEGIN
 FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND (p.proname LIKE 'assinatura\_%' OR p.proname LIKE 'parceiro%'
   OR p.proname IN ('eh_premium','cupom_conferir','comissao_acompanhar','repasse_registrar')) LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
 END LOOP;
END $$;
COMMIT;
