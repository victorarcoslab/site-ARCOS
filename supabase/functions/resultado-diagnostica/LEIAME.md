# E-mail com o resultado da prova diagnóstica

Pronta e desligada. Envia o resultado só para o e-mail confirmado da conta que fez a prova. O pedido não escolhe o destinatário. Não coloca ninguém na lista de marketing.

## Para ligar

1. Contas no Supabase no ar, com `nuvem.js`. Acrescentar em `actions`:

   ```js
   async resultado(dados){
    session=check(await client.getSession()).session
    if(!session)throw problem('Sua sessão terminou. Entre novamente.',401)
    const r=await fetch(base+'/functions/v1/resultado-diagnostica',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{apikey:apiKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(dados)})
    const d=await r.json().catch(()=>({}))
    if(!r.ok)throw problem(d.error||'Não foi possível enviar agora.',r.status)
    return d
   }
   ```

2. Aplicar `migrations/20261229100000_envios_diagnostica.sql`.
3. Domínio verificado no Resend. Em Edge Functions, Secrets: `RESEND_API_KEY`, `EMAIL_REMETENTE` (como `Arcos Lab <endereço confirmado pelo Victor>`) e `ENVIAR_RESULTADO=sim`. `PREMIUM_DISPONIVEL=sim` troca a chamada do e-mail e só entra quando já for possível assinar.
4. Publicar a função com `verify_jwt = false`. Ela mesma confere a sessão no Supabase Auth.
5. Trocar `emailAtivo` para `true` em `gratis.js` e, no mesmo commit, acrescentar em “Ajuda e privacidade” que o resultado passa pelo Supabase e pelo Resend.
6. Testar com um e-mail próprio antes de abrir para outras pessoas.

Limites: 30 resultados por dia no site e 2 por aluno. A conta gratuita do Resend tem 100 e-mails por dia, divididos com o e-mail diário (40) e as mensagens de cadastro e senha.

Teste sem envio: `node testes/email-diagnostica.mjs /tmp/email.html`.
