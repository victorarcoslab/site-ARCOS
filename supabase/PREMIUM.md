# Assinatura Premium

Preparada e desligada. Nada aparece no site enquanto `LIGADO` for `false` em `premium.js` e `premium_ajustes.ligado` for `false` no banco.

O aluno paga em uma página do Asaas, que aceita cartão, Pix e boleto. Cartão, CPF e endereço ficam no Asaas. O banco guarda só identificadores, datas, valores e o endereço da cobrança.

## Como funciona

1. `functions/assinatura` confere a sessão e cria um link de pagamento mensal, de uso único, para o aluno.
2. O Asaas avisa `functions/asaas-webhook` a cada mudança. O aviso só diz o que consultar: a situação vem sempre da API do Asaas.
3. `public.eh_premium(p_aluno)` responde se o aluno é Premium. Só o servidor pode chamá-la.

Cada cobrança paga vale um mês a partir do vencimento. Com a assinatura aberta há 5 dias de tolerância. Cancelar para as cobranças e mantém o acesso já pago. Estorno ou contestação tira o acesso daquela cobrança.

Uma conta com assinatura aberta não pode ser excluída, para não deixar um cartão sendo cobrado.

## Ligação com as contas

`premium.js` usa `arcosNuvem.call('premium', { acao })`. O login novo já traz esta ação no `nuvem.js`:

```js
 async premium({acao}){
  session=check(await client.getSession()).session
  if(!session)throw problem('Sua sessão terminou. Entre novamente.',401)
  const answer=await fetch(base+'/functions/v1/assinatura',{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(60000),
   headers:{apikey:apiKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({acao})})
  const data=await answer.json().catch(()=>null)
  if(!answer.ok||!data)throw problem(data?.erro||'Serviço de pagamento indisponível.',answer.status)
  return data
 },
```

`window.arcosPremium` tem `disponivel`, `ativo()`, `abrir()` e `atualizar()`. O evento `arcospremium` avisa quando a situação muda.

## Parceiros, cupons e comissão

A migração `20261231000100_parceiros.sql` vem depois da `20261230000100_premium.sql`. Os cupons têm um interruptor próprio, `parceiros_ajustes.ligado`, que começa desligado. A comissão é de 30% e o desconto de 10%, e os dois podem mudar no painel.

- O parceiro divulga `https://arcoslab.com/?cupom=NOME`, ou o aluno digita o cupom na tela do Premium. O navegador lembra o cupom do link por 30 dias.
- O desconto vale enquanto a assinatura continuar. O cupom serve só para quem nunca pagou, e o parceiro não usa o próprio.
- Cada mensalidade paga gera comissão sobre o valor que o aluno pagou, sem descontar a taxa do Asaas. Fica a porcentagem do dia da assinatura: mudanças valem para as próximas.
- A comissão é liberada depois da espera (30 dias, ajustável). Estorno ou contestação anula a comissão. Se ela já foi repassada, o saldo fica negativo e desconta das próximas.
- O site não paga ninguém. O administrador faz o Pix no banco e anota em "Registrar pagamento". Chave Pix e dados bancários não são guardados.
- O parceiro vê totais, sem nome nem e-mail de aluno.
- O acesso gratuito do parceiro é uma opção por parceiro e entra em `eh_premium`.

O administrador é escolhido uma vez, no editor SQL do Supabase, depois de criar a conta dele no site:

```sql
INSERT INTO public.administradores SELECT id FROM auth.users WHERE email = 'E-MAIL-DA-CONTA' AND email_confirmed_at IS NOT NULL;
```

Os botões "Parceiros e cupons" e "Meus ganhos de parceiro" aparecem na janela da conta. A ação `premium` do `nuvem.js` precisa repassar todos os campos, como no PR 17.

## Antes de ligar

1. Victor abre a conta no Asaas, aceita o contrato e cadastra o domínio arcoslab.com nela.
2. Testar primeiro no Sandbox do Asaas: link recorrente com os três meios, renovação, recusa do cartão, cancelamento, estorno e o retorno ao site. A documentação lista `UNDEFINED` e `RECURRENT`, mas não mostra os dois juntos.
3. Aplicar `migrations/20261230000100_premium.sql`.
4. Publicar as duas funções com a verificação de JWT desligada (`--no-verify-jwt`). Uma confere a sessão no próprio código e a outra confere a senha do aviso.
5. Guardar nos segredos do Supabase, direto no painel: `ASAAS_API_KEY` e, só na conta definitiva, `ASAAS_API_URL` (`https://api.asaas.com/v3`). Sem `ASAAS_API_URL`, o código usa o Sandbox.
6. O webhook não precisa ser criado à mão: a primeira assinatura o cadastra no Asaas, com senha derivada da chave. Ao trocar a chave, abrir uma assinatura de teste logo em seguida, porque só então o webhook recebe a senha nova. A chave precisa das permissões de links de pagamento, cobranças, assinaturas e webhooks, e da leitura dos dados da conta.
7. Decidir os lembretes de vencimento de Pix e boleto. Os do Asaas custam R$ 0,99 por cobrança paga e estão desligados.
8. Combinar por escrito com cada parceiro a comissão, a espera e o fim da parceria, e conferir com um contador os impostos do repasse. Citar na privacidade o cupom guardado no navegador e a ligação entre assinatura e parceiro.
9. Atualizar os termos de uso, que hoje dizem que o acesso é gratuito, e a privacidade, com o Asaas.
10. Conferir no servidor o limite do plano gratuito. O controle no navegador orienta, mas não impede quem quiser contornar.

## Teste

`node testes/premium.mjs` usa um PostgreSQL local vazio e um Asaas simulado. Defina `PGHOST`, `PGUSER` e `PGDATABASE`.
