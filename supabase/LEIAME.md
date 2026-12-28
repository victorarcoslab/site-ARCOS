# Contas no Supabase

`nuvem.js` faz cadastro, entrada, troca de senha e sincronização direto no Supabase. As três configurações públicas ficam em `publicar.cjs`: endereço do projeto, chave pública e chave de site do Turnstile. As variáveis `ARCOS_NUVEM_URL`, `ARCOS_NUVEM_CHAVE` e `ARCOS_TURNSTILE` trocam esses valores na montagem.

A montagem recusa chave secreta e para se faltar o Turnstile. Com `ARCOS_NUVEM_URL` vazia, o site abre como visitante e avisa que as contas não estão disponíveis.

## No projeto do Supabase

1. As três migrações `migrations/20261229*.sql` já foram aplicadas no projeto Arcos Lab em 28/12/2026. A migração `20261228000100_arcos_private.sql` era do servidor antigo e não é usada aqui.
2. Authentication: e-mail com confirmação, senha de no mínimo 12 caracteres, entrada anônima desligada.
3. Site URL `https://arcoslab.com/`. Em Redirect URLs, incluir a prévia com a barra final.
4. SMTP próprio. Sem ele, o Supabase só envia para a equipe do projeto. Desligar o rastreamento de cliques no provedor.
5. Modelos de e-mail: `emails/confirmar.html` em Confirm signup e `emails/senha.html` em Reset password. O assunto está na primeira linha de cada arquivo.
6. CAPTCHA: Turnstile, com a chave secreta só no painel. Não abrir o cadastro sem isso.

## Antes de publicar

Testar com e-mail real na prévia: cadastro, link, entrada em dois aparelhos, troca de senha. Projetos gratuitos pausam após uma semana sem uso.

## Cotas

As respostas são opcionais e podem revelar raça, deficiência ou renda. Ficam só em `cotas_aluno`, com a data da autorização. Não copie esses dados para o histórico, o token de acesso, registros ou relatórios que identifiquem o aluno.

## Tabelas do aluno

Todas usam `aluno uuid`, que é `auth.users.id`, e somem quando a conta é excluída. O aluno lê só a própria linha e grava só pelas funções.

- `perfis`: `usuario` e `apelido`. Gravação: `guardar_perfil(p_usuario, p_apelido, p_novidades)`. Só o apelido pode aparecer para outros alunos.
- `novidades_email`: aceite de e-mails de marketing. Enviar só com `ativo` verdadeiro. Sem linha, não aceitou. Para sair da lista: `ativo = false, cancelado_em = now()`.
- `progresso`: histórico de estudo. Gravação: `salvar_progresso(p_versao, p_valores)`.
- `cotas_aluno`: respostas opcionais e sensíveis. Gravação: `guardar_cotas(p_cotas, p_autorizo)`.

O nome completo fica em `auth.users.raw_user_meta_data->>'nome'`.

## Ao juntar com o diagnóstico (PR 8)

- O texto do diagnóstico em “Ajuda e privacidade” diz que as respostas ficam no navegador. No mesmo commit em que `arcosDiagnostico` passar a sincronizar, trocar por um texto que diga que elas vão para a conta, incluindo horas de estudo, curso e notas de provas anteriores.
- As horas de estudo (`arcosTempo`, PR 11) já são aceitas na sincronização. Ao juntar com o PR 11, manter as linhas de `apUnir(a,b)` em `mergeCloud` e `importGuest` e, no mesmo commit, trocar o parágrafo de privacidade de Minha área, que diz que as horas ficam no navegador.
- A prova escolhida (`arcosProva`, PR 13) também já é aceita. Ao juntar com o PR 13, trocar no mesmo commit o texto de privacidade que diz que ela fica só no navegador. Com `prova.js` presente, o fim do cadastro abre a escolha da prova; sem ele, abre o diagnóstico.
- Testar a volta de “Minhas cotas” para `#diagnostico` com o código real.
- A ação `premium` de `nuvem.js` serve ao PR 14 e não é chamada enquanto a assinatura estiver desligada. Com ela ligada, uma conta com assinatura aberta só pode ser excluída depois do cancelamento da assinatura.
- A ação `resultado` serve ao PR 15 (prova diagnóstica) e também está sem uso até o envio ser ligado. Os passos estão em `functions/resultado-diagnostica/LEIAME.md`, naquele PR.
