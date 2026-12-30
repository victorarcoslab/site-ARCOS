# Ranking semanal (bloqueado)

Nada desta pasta vai para o site: `publicar.cjs` não a copia, e `testes/simulado.cjs` confere isso. O SQL não foi aplicado no Supabase.

Regras do Victor, de 28/12/2026: o ranking de cada prova só abre com 30 alunos reais nela, mostra só o apelido e nunca tem aluno fictício.

## O que já está pronto

- `ranking.sql`: tabelas fechadas e três funções. O servidor conta o tempo, corrige e descarta as respostas. Dois interruptores nascem desligados, `gravar` e `mostrar`, e o banco recusa um mínimo menor que 30.
- `carga.cjs`: leva os simulados e gabaritos de `simulado/semanas.json` para o banco.
- `ranking.js`: a tela, chamada por `simulado.js` quando o arquivo está na página.
- `teste.sh`: testa tudo num Postgres descartável. As contas de teste só existem nele.

O mínimo conta pessoas diferentes, com e-mail confirmado e apelido, que entregaram ao menos um simulado daquela prova no sábado. O ranking é por prova, não por curso: Medicina e Administração da FUVEST fazem o mesmo simulado.

## Para abrir, com a autorização do Victor

1. O login novo (Supabase, com `perfis`) precisa estar no ar.
2. Veja quantos alunos escolheram cada prova: `SELECT (dados->>'arcosProva')::jsonb->>'codigo', count(*) FROM public.progresso GROUP BY 1;`
3. Aplique `ranking.sql` e o resultado de `node ranking/carga.cjs`. Repita a carga sempre que novos sábados forem sorteados.
4. Em `nuvem.js`, acrescente a ação `async simulado({funcao,corpo}){return rest('rpc/'+funcao,{body:corpo})}`.
5. Mova `ranking.js` para a raiz, inclua em `publicar.cjs` e em `index.html`, e ajuste `testes/simulado.cjs`. Troque no mesmo commit o texto de privacidade: o total de acertos do simulado passa a ir para a conta.
6. `UPDATE arcos_ranking.ajustes SET gravar = true;` começa a contar os alunos. `SET mostrar = true` libera a tela, e cada prova abre sozinha ao chegar a 30.

O gabarito está no próprio site, então o ranking depende da honestidade de cada um. O servidor só garante o sábado, o tempo e uma entrega por conta.
