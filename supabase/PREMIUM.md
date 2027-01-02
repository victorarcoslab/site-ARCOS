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

## Antes de ligar

1. Victor abre a conta no Asaas, aceita o contrato e cadastra o domínio arcoslab.com nela.
2. Testar primeiro no Sandbox do Asaas: link recorrente com os três meios, renovação, recusa do cartão, cancelamento, estorno e o retorno ao site. Em 01/01/2027 o Sandbox aceitou o link mensal com os três meios, de R$ 39,90 e de R$ 35,91. Sem o domínio cadastrado em Minha Conta > Informações, o Asaas recusa o link que volta ao site; o código então cria o link sem a volta automática.
3. Aplicar `migrations/20261230000100_premium.sql`. Feito em 01/01/2027, com a assinatura desligada.
4. Publicar as duas funções (feito em 01/01/2027; repetir a cada mudança em `_shared/premium.ts`) com a verificação de JWT desligada (`--no-verify-jwt`). Uma confere a sessão no próprio código e a outra confere a senha do aviso.
5. Guardar nos segredos do Supabase, direto no painel: `ASAAS_API_KEY` e, só na conta definitiva, `ASAAS_API_URL` (`https://api.asaas.com/v3`). Sem `ASAAS_API_URL`, o código usa o Sandbox.
6. O webhook não precisa ser criado à mão: a primeira assinatura o cadastra no Asaas, com senha derivada da chave. Ao trocar a chave, abrir uma assinatura de teste logo em seguida, porque só então o webhook recebe a senha nova. A chave precisa das permissões de links de pagamento, cobranças, assinaturas e webhooks, e da leitura dos dados da conta.
7. Decidir os lembretes de vencimento de Pix e boleto. Os do Asaas custam R$ 0,99 por cobrança paga e estão desligados.
8. Atualizar os termos de uso, que hoje dizem que o acesso é gratuito, e a privacidade, com o Asaas.
9. Conferir no servidor o limite do plano gratuito. O controle no navegador orienta, mas não impede quem quiser contornar.

## Teste

`node testes/premium.mjs` usa um PostgreSQL local vazio e um Asaas simulado. Defina `PGHOST`, `PGUSER` e `PGDATABASE`.
