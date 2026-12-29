/* Tira o aluno da lista. Atende o botão "cancelar inscrição" do programa de e-mail (RFC 8058) e a página sair-dos-emails.html.
   Só POST muda alguma coisa: filtros de segurança abrem os links dos e-mails com GET. */
const SITE='https://arcoslab.com',CODIGO=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST','Cache-Control':'no-store'}
export function criar({env,buscar=fetch}){
 return async pedido=>{
  const codigo=new URL(pedido.url).searchParams.get('c')||''
  if(pedido.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
  if(pedido.method==='GET')return new Response(null,{status:302,headers:{Location:SITE+'/sair-dos-emails.html'+(CODIGO.test(codigo)?'#'+codigo:''),'Cache-Control':'no-store'}})
  if(pedido.method!=='POST')return Response.json({erro:'Use POST.'},{status:405,headers:cors})
  if(!CODIGO.test(codigo))return Response.json({erro:'Link incompleto.'},{status:400,headers:cors})
  try{
   const r=await buscar(env.SUPABASE_URL+'/rest/v1/rpc/sair_dos_emails',{method:'POST',body:JSON.stringify({p_codigo:codigo}),signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json',apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY}})
   if(!r.ok)throw Error('Banco '+r.status)
   /* Um código que não existe mais (conta apagada) também já não recebe nada. */
   return Response.json({saiu:true},{headers:cors})
  }catch(e){
   console.error('sair-dos-emails',e.message)
   return Response.json({erro:'Tente de novo.'},{status:503,headers:cors})
  }
 }
}
