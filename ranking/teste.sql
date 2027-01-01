-- Rodado por teste.sh. Usa um simulado "hoje" só no banco descartável: a regra do sábado é retirada para poder testar em qualquer dia.
\set QUIET 1
ALTER TABLE arcos_ranking.simulados DROP CONSTRAINT simulados_semana_check;
CREATE FUNCTION hoje() RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date $$;
INSERT INTO arcos_ranking.simulados VALUES (hoje(), 'p', 60, '{"a":"A","b":"B","c":"C"}'), (hoje() - 7, 'p', 60, '{"a":"A"}'), (hoje(), 'outra', 60, '{"a":"A"}') ON CONFLICT DO NOTHING;
CREATE FUNCTION pessoa(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT md5(n::text)::uuid $$;
INSERT INTO auth.users SELECT pessoa(n), now() FROM generate_series(1, 32) n;
INSERT INTO public.perfis SELECT pessoa(n), 'u' || n, 'teste-' || n FROM generate_series(1, 31) n;
CREATE FUNCTION confere(nome text, ok boolean) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', nome; END IF; RAISE NOTICE 'ok: %', nome; END $$;
CREATE FUNCTION sou(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('teste.aluno', pessoa(n)::text, false) $$;
CREATE FUNCTION nega(comando text) RETURNS boolean LANGUAGE plpgsql AS $$ BEGIN EXECUTE comando; RETURN false; EXCEPTION WHEN insufficient_privilege OR invalid_authorization_specification THEN RETURN true; END $$;
CREATE FUNCTION faz(n int, r jsonb, prova text DEFAULT 'p') RETURNS boolean LANGUAGE plpgsql AS $$ BEGIN
 PERFORM sou(n); PERFORM public.iniciar_simulado(hoje(), prova); RETURN (public.entregar_simulado(hoje(), prova, r) ->> 'vale')::boolean; END $$;
\o /dev/null
SELECT confere('carga tem 26 sábados', (SELECT count(DISTINCT semana) = 26 FROM arcos_ranking.simulados WHERE prova = 'fuvest'));
SELECT confere('desligado não grava', NOT faz(1, '{"a":"A"}') AND NOT EXISTS (SELECT 1 FROM arcos_ranking.entregas));
SELECT confere('desligado não mostra', public.ranking_simulado(hoje(), 'p') = '{"aberto":false}');
UPDATE arcos_ranking.ajustes SET gravar = true;
SELECT confere('minimo não desce de 30', (SELECT count(*) = 1 FROM pg_constraint WHERE conrelid = 'arcos_ranking.ajustes'::regclass AND pg_get_constraintdef(oid) LIKE '%minimo >= 30%'));
-- 29 alunos: 1 e 2 empatam com 3 acertos, 3 faz 2, os demais 1.
SELECT confere('29 entregas valem', (SELECT bool_and(faz(n, CASE WHEN n <= 2 THEN '{"a":"A","b":"B","c":"C"}' WHEN n = 3 THEN '{"a":"A","b":"B","c":"D"}' ELSE '{"a":"A","x":"A"}' END::jsonb)) FROM generate_series(1, 29) n));
SELECT confere('segunda entrega não vale', NOT faz(4, '{"a":"A","b":"B","c":"C"}') AND (SELECT acertos = 1 FROM arcos_ranking.entregas WHERE aluno = pessoa(4)));
SELECT confere('sábado passado não vale', (SELECT public.iniciar_simulado(hoje() - 7, 'p') = '{"vale":false}'));
SELECT confere('sem apelido não vale', NOT faz(32, '{"a":"A"}'));
SELECT confere('30 alunos com mostrar desligado', faz(30, '{}') AND public.ranking_simulado(hoje(), 'p') = '{"aberto":false}');
UPDATE arcos_ranking.ajustes SET mostrar = true;
UPDATE auth.users SET email_confirmed_at = NULL WHERE id = pessoa(30);
SELECT sou(3);
SELECT confere('29 com e-mail confirmado: fechado', public.ranking_simulado(hoje(), 'p') = '{"aberto":false}');
UPDATE auth.users SET email_confirmed_at = now() WHERE id = pessoa(30);
SELECT confere('30: aberto, empate divide posição', (SELECT r ->> 'eu' = '3' AND r ->> 'total' = '30' AND r -> 'parcial' = 'true' AND jsonb_array_length(r -> 'lista') = 10
 AND r #>> '{lista,0,lugar}' = '1' AND r #>> '{lista,1,lugar}' = '1' AND r #>> '{lista,2,lugar}' = '3' AND r #>> '{lista,2,eu}' = 'true' FROM public.ranking_simulado(hoje(), 'p') r));
SELECT confere('só sai lugar, apelido e eu', (SELECT array_agg(DISTINCT k ORDER BY k) = ARRAY['apelido','eu','lugar'] FROM jsonb_array_elements(public.ranking_simulado(hoje(), 'p') -> 'lista') l, jsonb_object_keys(l) k));
SELECT confere('outra prova continua fechada', faz(3, '{"a":"A"}', 'outra') AND public.ranking_simulado(hoje(), 'outra') = '{"aberto":false}');
SELECT sou(31);
SELECT confere('quem não entregou não vê a lista', public.ranking_simulado(hoje(), 'p') = '{"aberto":true,"eu":null}');
SELECT public.iniciar_simulado(hoje(), 'p');
UPDATE arcos_ranking.entregas SET inicio = now() - interval '64 minutes' WHERE aluno = pessoa(31);
SELECT confere('fora do tempo não vale', public.entregar_simulado(hoje(), 'p', '{"a":"A"}') = '{"vale":false}');
DELETE FROM auth.users WHERE id = pessoa(1);
SELECT sou(3);
SELECT confere('conta apagada sai e fecha de novo com 29', NOT EXISTS (SELECT 1 FROM arcos_ranking.entregas WHERE aluno = pessoa(1)) AND public.ranking_simulado(hoje(), 'p') = '{"aberto":false}');
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
REVOKE EXECUTE ON FUNCTION public.iniciar_simulado(date, text), public.entregar_simulado(date, text, jsonb), public.ranking_simulado(date, text) FROM anon;
SET ROLE authenticated;
SELECT confere('aluno não lê gabarito', nega('SELECT * FROM arcos_ranking.simulados'));
SELECT confere('aluno não lê entregas', nega('SELECT * FROM arcos_ranking.entregas'));
SELECT confere('aluno não liga o ranking', nega('UPDATE arcos_ranking.ajustes SET mostrar = true'));
SELECT confere('aluno conectado chama a função', public.ranking_simulado(hoje(), 'p') ? 'aberto');
SELECT set_config('teste.aluno', '', false);
SELECT confere('sem conta é recusado', nega('SELECT public.ranking_simulado(hoje(), ''p'')'));
RESET ROLE; SET ROLE anon;
SELECT confere('visitante não chama a função', nega('SELECT public.ranking_simulado(current_date, ''p'')'));
\o
RESET ROLE;
