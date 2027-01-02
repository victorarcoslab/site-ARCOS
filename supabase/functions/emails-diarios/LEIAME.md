# E-mail diário

Uma questão real por dia para quem aceitou receber e-mails e ainda não é Premium. **Nasce desligado**: nada sai enquanto `emails_config.ligado` for falso, faltar um segredo ou ninguém chamar a função. Com `em_teste` verdadeiro, que é o padrão, só `so_para` recebe. O primeiro envio depende do sim do Victor.

- **Quem recebe:** e-mail confirmado, `novidades_email.ativo` verdadeiro e `eh_premium` falso, conferidos a cada rodada. No máximo um e-mail por dia para cada aluno.
- **Limite:** 40 por dia (`emails_config.limite_dia`). O Resend gratuito dá 100 por dia para tudo; ficam 30 para resultados da prova diagnóstica e 30 para confirmação de cadastro e senha. Com mais de 40 inscritos, quem recebeu há mais tempo vai primeiro, então nem todos recebem todo dia.
- **Conteúdo:** uma questão da prova escolhida pelo aluno (`arcosProva`); quando acabam, as da mesma área (arquitetura, engenharia, enfermagem, Medicina...); por último, as comuns a todos os concursos. Sem prova escolhida, vale o objetivo do diagnóstico; sem os dois, ENEM. Nenhuma se repete para o mesmo aluno. `ferramentas/emails-fora.json` guarda as recusadas na leitura.
- **Lista:** `ferramentas/emails-questoes.cjs` monta `emails-listas.json`, publicado com o site; rode de novo quando entrarem provas. O envio lê a lista e as questões em arcoslab.com. Sem a lista no ar, ele para antes de gastar a vez do aluno.
- **Sair da lista:** link no fim de todo e-mail e botão do próprio programa de e-mail. Os dois gravam `ativo = false`.
- **Oferta do Premium:** só aparece quando `oferta_texto` e `oferta_url` forem preenchidos. Não preencher antes de a assinatura existir.

## Para ligar

1. Aplicar `20261229001000_emails_diarios.sql` e `20270102020000_emails_pela_prova.sql`. O cadastro, `eh_premium`, as páginas das questões e a de saída já estão no ar.
2. Victor cola em Edge Functions > Secrets a chave `RESEND_API_KEY`, criada no Resend só com permissão de envio. O remetente, `Arcos Lab <victor@arcoslab.com>`, confirmado por ele, já está em `index.ts`.
3. Publicar `emails-diarios` e `sair-dos-emails` com a verificação de JWT desligada. A primeira confere um segredo aleatório guardado no banco; a segunda precisa ser pública.
4. Teste só com a conta do Victor: parte 1 de `supabase/agendar-emails.sql`. Conferir o e-mail, os links e a saída da lista.
5. Com o sim dele para os alunos, parte 2 do mesmo arquivo.

Testes: `node testes/emails.mjs`. Prévia em HTML: `node testes/emails.mjs --previa <pasta>`.

Em 01/01/2027, 22h39 de São Paulo, a migração, a parte 1 de `agendar-emails.sql` e as duas funções foram instaladas, e 1 e-mail de teste saiu. A segunda migração veio depois dele, porque a questão não era da área escolhida.
