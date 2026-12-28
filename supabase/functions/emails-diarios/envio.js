import {montar,area,SITE} from './mensagem.js'
const LISTAS=['geral','medicina','administracao','concurso']
const pausa=ms=>new Promise(r=>setTimeout(r,ms))
const responde=(status,dados)=>Response.json(dados,{status})
async function iguais(a,b){
 const [x,y]=await Promise.all([a,b].map(async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))))
 let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i]
 return d===0
}

/* env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, EMAIL_REMETENTE, ENVIO_SEGREDO. */
export function criar({env,questoes,buscar=fetch,intervalo=600}){
 const {listas,total}=questoes,porId=new Map(LISTAS.flatMap(l=>listas[l]).map(q=>[q.id,q]))
 const banco=async(funcao,dados)=>{
  const r=await buscar(env.SUPABASE_URL+'/rest/v1/rpc/'+funcao,{method:'POST',body:JSON.stringify(dados),signal:AbortSignal.timeout(15000),
   headers:{'Content-Type':'application/json',apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY}})
  if(!r.ok)throw Error('Banco: '+funcao+' '+r.status)
  const t=await r.text();return t?JSON.parse(t):null
 }
 return async pedido=>{
  if(pedido.method!=='POST')return responde(405,{erro:'Use POST.'})
  if(!env.ENVIO_SEGREDO||!await iguais(pedido.headers.get('x-envio-segredo')||'',env.ENVIO_SEGREDO))return responde(401,{erro:'Não autorizado.'})
  /* Sem as chaves, para antes de reservar: a reserva gasta a vez do aluno no dia. */
  if(!env.RESEND_API_KEY||!env.EMAIL_REMETENTE)return responde(503,{erro:'Falta configurar o envio.'})
  const tamanho=Math.min(...LISTAS.map(l=>listas[l].length))
  const {ligado,oferta,fila}=await banco('reservar_emails_diarios',{p_tamanho:tamanho})
  if(!ligado)return responde(200,{ligado:false,enviados:0})
  const conta={ligado:true,enviados:0,falhas:0,pendentes:0}
  const marcar=(e,estado,detalhe)=>banco('marcar_email_diario',{p_aluno:e.aluno,p_dia:e.dia,p_estado:estado,p_detalhe:detalhe??null})
  let parou=''
  for(const [i,e] of fila.entries()){
   if(parou){await marcar(e,'falhou',parou);conta.falhas++;continue}
   if(i)await pausa(intervalo)
   const lista=area(e.lista),questao=listas[lista][e.posicao]
   const sair=SITE+'/sair-dos-emails.html#'+e.codigo,umClique=env.SUPABASE_URL+'/functions/v1/sair-dos-emails?c='+e.codigo
   const m=montar({nome:e.nome,numero:e.numero,lista,questao,anterior:porId.get(e.anterior)||null,total,sair,oferta})
   try{
    const r=await buscar('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(15000),
     headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.RESEND_API_KEY,'Idempotency-Key':'diario-'+e.dia+'-'+e.aluno},
     body:JSON.stringify({from:env.EMAIL_REMETENTE,to:[e.email],subject:m.assunto,html:m.html,text:m.texto,
      headers:{'List-Unsubscribe':'<'+umClique+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}})})
    if(r.ok){
     await marcar(e,'enviado',questao.id);conta.enviados++
    }else if(r.status>=500)conta.pendentes++ /* Pode ter saído: fica reservado e a próxima rodada repete com a mesma chave. */
    else{
     await marcar(e,'falhou','Resend '+r.status);conta.falhas++
     if([401,403,429].includes(r.status))parou='Interrompido: Resend '+r.status
    }
   }catch{conta.pendentes++}
  }
  if(conta.falhas||conta.pendentes)console.error('emails-diarios',JSON.stringify({...conta,parou}))
  return responde(200,conta)
 }
}
