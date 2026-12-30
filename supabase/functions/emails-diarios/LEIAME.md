# E-mail diário

Uma questão real por dia para quem aceitou receber e-mails e ainda não é Premium. **Nasce desligado**: nada sai enquanto `emails_config.ligado` for falso, faltar um segredo ou não houver agendamento. O primeiro envio depende do sim do Victor.

- **Quem recebe:** e-mail confirmado, `novidades_email.ativo` verdadeiro e `eh_premium` falso, conferidos a cada rodada. No máximo um e-mail por dia para cada aluno.
- **Limite:** 40 por dia (`emails_config.limite_dia`). O Resend gratuito dá 100 por dia para tudo; ficam 30 para resultados da prova diagnóstica e 30 para confirmação de cadastro e senha. Com mais de 40 inscritos, quem recebeu há mais tempo vai primeiro, então nem todos recebem todo dia.
- **Conteúdo:** 60 questões por lista (ENEM, Medicina, FGV e Insper, concursos), escolhidas por `ferramentas/emails-questoes.cjs`. A lista vem do objetivo no diagnóstico do aluno; sem ele, ENEM. Quem termina a lista para de receber. `ferramentas/emails-fora.json` guarda as recusadas na leitura.
- **Sair da lista:** link no fim de todo e-mail e botão do próprio programa de e-mail. Os dois gravam `ativo = false`.
- **Oferta do Premium:** só aparece quando `oferta_texto` e `oferta_url` forem preenchidos. Não preencher antes de a assinatura existir.

## Para ligar

1. As páginas `/questao/<id>/` (PR 9) e `/sair-dos-emails.html` precisam estar no ar: os e-mails levam a elas.
2. Aplicar as migrações do cadastro (`perfil`), da assinatura (`eh_premium`) e `20261229001000_emails_diarios.sql`, nessa ordem.
3. No Resend, domínio arcoslab.com verificado (SPF e DKIM) e rastreamento de cliques desligado.
4. Segredos das funções, colados pelo Victor: `RESEND_API_KEY`, `EMAIL_REMETENTE` (por exemplo `Arcos Lab <endereço confirmado>`) e `ENVIO_SEGREDO` (texto aleatório longo).
5. Publicar `emails-diarios` e `sair-dos-emails` com a verificação de JWT desligada. A primeira confere `ENVIO_SEGREDO`; a segunda precisa ser pública.
6. Com só a conta do Victor inscrita, ligar, chamar a função uma vez e conferir o e-mail e a saída da lista.
7. Rodar `supabase/agendar-emails.sql`.

Testes: `node testes/emails.mjs`. Prévia em HTML: `node testes/emails.mjs --previa <pasta>`.
