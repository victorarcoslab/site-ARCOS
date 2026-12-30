-- Ranking semanal do simulado de sábado. NÃO APLICADO: ver LEIAME.md. Depende de public.perfis (login novo).
-- Nasce desligado: sem "gravar" nada é guardado; sem "mostrar" nenhuma posição sai, mesmo com alunos suficientes.
-- Tabelas sem acesso direto. O aluno só passa pelas três funções, e elas devolvem apelido e posição, nunca o dono.
BEGIN;
CREATE SCHEMA arcos_ranking;
REVOKE ALL ON SCHEMA arcos_ranking FROM PUBLIC, anon, authenticated;

CREATE TABLE arcos_ranking.ajustes (
 unico boolean PRIMARY KEY DEFAULT true CHECK (unico),
 gravar boolean NOT NULL DEFAULT false,
 mostrar boolean NOT NULL DEFAULT false,
 minimo integer NOT NULL DEFAULT 30 CHECK (minimo >= 30)
);
INSERT INTO arcos_ranking.ajustes DEFAULT VALUES;

CREATE TABLE arcos_ranking.simulados (
 semana date NOT NULL CHECK (extract(isodow FROM semana) = 6),
 prova text NOT NULL,
 minutos integer NOT NULL CHECK (minutos > 0),
 gabarito jsonb NOT NULL CHECK (jsonb_typeof(gabarito) = 'object'),
 PRIMARY KEY (semana, prova)
);
-- As respostas são corrigidas e descartadas: fica só o total de acertos.
CREATE TABLE arcos_ranking.entregas (
 aluno uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 semana date NOT NULL,
 prova text NOT NULL,
 inicio timestamptz NOT NULL DEFAULT now(),
 fim timestamptz,
 acertos integer,
 PRIMARY KEY (semana, prova, aluno),
 FOREIGN KEY (semana, prova) REFERENCES arcos_ranking.simulados,
 CHECK ((fim IS NULL) = (acertos IS NULL))
);
CREATE INDEX entregas_aluno ON arcos_ranking.entregas (aluno);
ALTER TABLE arcos_ranking.ajustes ENABLE ROW LEVEL SECURITY;
ALTER TABLE arcos_ranking.simulados ENABLE ROW LEVEL SECURITY;
ALTER TABLE arcos_ranking.entregas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA arcos_ranking FROM PUBLIC, anon, authenticated;

CREATE FUNCTION arcos_ranking.quem() RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Sessão inválida.' USING ERRCODE = '28000';
 END IF;
 RETURN auth.uid();
END $$;
REVOKE ALL ON FUNCTION arcos_ranking.quem() FROM PUBLIC, anon, authenticated;

-- Conta o tempo pelo relógio do servidor. Só vale começar no próprio sábado, no horário de Brasília.
CREATE FUNCTION public.iniciar_simulado(p_semana date, p_prova text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE quem uuid := arcos_ranking.quem();
BEGIN
 IF NOT (SELECT gravar FROM arcos_ranking.ajustes)
  OR p_semana IS DISTINCT FROM (now() AT TIME ZONE 'America/Sao_Paulo')::date
  OR NOT EXISTS (SELECT 1 FROM arcos_ranking.simulados s WHERE s.semana = p_semana AND s.prova = p_prova)
  OR NOT EXISTS (SELECT 1 FROM public.perfis p WHERE p.aluno = quem) THEN
  RETURN '{"vale":false}';
 END IF;
 INSERT INTO arcos_ranking.entregas (aluno, semana, prova) VALUES (quem, p_semana, p_prova) ON CONFLICT DO NOTHING;
 RETURN '{"vale":true}';
END $$;

-- Uma entrega por aluno. Três minutos de folga para a conexão. A correção é feita aqui, não no navegador.
CREATE FUNCTION public.entregar_simulado(p_semana date, p_prova text, p_respostas jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE quem uuid := arcos_ranking.quem();
BEGIN
 IF p_respostas IS NULL OR jsonb_typeof(p_respostas) <> 'object' OR pg_column_size(p_respostas) > 20000 THEN
  RAISE EXCEPTION 'Respostas inválidas.' USING ERRCODE = '22023';
 END IF;
 UPDATE arcos_ranking.entregas e
 SET fim = now(), acertos = (SELECT count(*) FROM jsonb_each_text(s.gabarito) g WHERE p_respostas ->> g.key = g.value)
 FROM arcos_ranking.simulados s, arcos_ranking.ajustes a
 WHERE a.gravar AND e.aluno = quem AND e.semana = p_semana AND e.prova = p_prova AND e.fim IS NULL
  AND s.semana = e.semana AND s.prova = e.prova AND now() <= e.inicio + make_interval(mins => s.minutos + 3);
 RETURN jsonb_build_object('vale', FOUND);
END $$;

-- Fechado enquanto "mostrar" estiver desligado ou a prova não tiver o mínimo de alunos com simulado entregue no sábado.
-- Quem pede precisa ter entregado o mesmo simulado. Empate divide a posição.
CREATE FUNCTION public.ranking_simulado(p_semana date, p_prova text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 quem uuid := arcos_ranking.quem();
 resposta jsonb;
BEGIN
 IF NOT (SELECT a.mostrar AND (
   SELECT count(DISTINCT e.aluno) FROM arcos_ranking.entregas e JOIN public.perfis p USING (aluno)
   JOIN auth.users u ON u.id = e.aluno AND u.email_confirmed_at IS NOT NULL
   WHERE e.prova = p_prova AND e.fim IS NOT NULL) >= a.minimo FROM arcos_ranking.ajustes a) THEN
  RETURN '{"aberto":false}';
 END IF;
 WITH lugares AS (
  SELECT e.aluno, p.apelido, rank() OVER (ORDER BY e.acertos DESC) AS lugar
  FROM arcos_ranking.entregas e JOIN public.perfis p USING (aluno)
  JOIN auth.users u ON u.id = e.aluno AND u.email_confirmed_at IS NOT NULL
  WHERE e.semana = p_semana AND e.prova = p_prova AND e.fim IS NOT NULL
 )
 SELECT jsonb_build_object(
  'aberto', true,
  'parcial', now() < (p_semana + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo' + make_interval(mins => s.minutos + 3),
  'total', (SELECT count(*) FROM lugares),
  'eu', eu.lugar,
  'lista', (SELECT jsonb_agg(jsonb_build_object('lugar', l.lugar, 'apelido', l.apelido, 'eu', l.aluno = quem) ORDER BY l.lugar, lower(l.apelido))
   FROM (SELECT * FROM lugares ORDER BY lugar, lower(apelido) LIMIT 10) l))
 INTO resposta
 FROM lugares eu, arcos_ranking.simulados s
 WHERE eu.aluno = quem AND s.semana = p_semana AND s.prova = p_prova;
 RETURN coalesce(resposta, '{"aberto":true,"eu":null}');
END $$;

REVOKE ALL ON FUNCTION public.iniciar_simulado(date, text), public.entregar_simulado(date, text, jsonb), public.ranking_simulado(date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.iniciar_simulado(date, text), public.entregar_simulado(date, text, jsonb), public.ranking_simulado(date, text) TO authenticated;
COMMIT;
