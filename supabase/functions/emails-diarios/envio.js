import {montar,SITE} from './mensagem.js'
import {candidatas,perfil} from './escolha.js'
const pausa=ms=>new Promise(r=>setTimeout(r,ms))
const responde=(status,dados)=>Response.json(dados,{status})

/* env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY e EMAIL_REMETENTE. */
export function criar({env,buscar=fetch,intervalo=600}){
 const menor=listas=>Math.min(...Object.keys(listas.provas).concat('medicina','administracao','concurso').map(l=>candidatas(listas,l).length))
 const banco=async(funcao,dados)=>{
  const r=await buscar(env.SUPABASE_URL+'/rest/v1/rpc/'+funcao,{method:'POST',body:JSON.stringify(dados),signal:AbortSignal.timeout(15000),
   headers:{'Content-Type':'application/json',apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY}})
  if(!r.ok)throw Error('Banco: '+funcao+' '+r.status)
  const t=await r.text();return t?JSON.parse(t):null
 }
 /* O texto vem do site, que é a versão corrigida. Sem o arquivo, o aluno fica reservado e a próxima rodada tenta de novo. */
 const leitor=listas=>{
  const lidos=new Map()
  return async id=>{
   const lote=id.slice(0,id.lastIndexOf('-'))
   if(!Object.hasOwn(listas.lotes,lote))return null
   if(!lidos.has(lote)){
    const r=await buscar(SITE+'/questoes/'+lote+'.json',{signal:AbortSignal.timeout(15000)})
    if(!r.ok)throw Error('Site: '+lote+' '+r.status)
    lidos.set(lote,(await r.json()).questoes)
   }
   const q=lidos.get(lote).find(q=>q.id===id)
   if(q?.status!=='conferida'||q.direitos?.exibir!==true||![...q.enunciado,...q.opcoes.flatMap(o=>o.conteudo)].every(b=>b.tipo==='p'))return null
   return {id,prova:listas.lotes[lote][0],enunciado:q.enunciado.map(b=>b.texto),opcoes:q.opcoes.map(o=>[o.id,o.conteudo.flatMap(b=>b.texto)]),resposta:q.resposta}
  }
 }
 return async pedido=>{
  if(pedido.method!=='POST')return responde(405,{erro:'Use POST.'})
  const segredo=pedido.headers.get('x-envio-segredo')||''
  if(segredo.length<32||segredo.length>200||await banco('conferir_segredo_dos_emails',{p_segredo:segredo})!==true)return responde(401,{erro:'Não autorizado.'})
  /* Sem as chaves, para antes de reservar: a reserva gasta a vez do aluno no dia. */
  if(!env.RESEND_API_KEY||!env.EMAIL_REMETENTE)return responde(503,{erro:'Falta configurar o envio.'})
  let listas
  try{
   const r=await buscar(SITE+'/emails-listas.json',{signal:AbortSignal.timeout(15000)})
   if(!r.ok)throw Error('Site: listas '+r.status)
   listas=await r.json()
  }catch(erro){console.error('emails-diarios',erro.message);return responde(503,{erro:'Lista de questões indisponível.'})}
  const {ligado,oferta,fila}=await banco('reservar_emails_diarios',{p_tamanho:menor(listas)})
  if(!ligado)return responde(200,{ligado:false,enviados:0})
  const conta={ligado:true,enviados:0,falhas:0,pendentes:0}
  const marcar=(e,estado,detalhe)=>banco('marcar_email_diario',{p_aluno:e.aluno,p_dia:e.dia,p_estado:estado,p_detalhe:detalhe??null})
  const ler=leitor(listas)
  let parou=''
  for(const [i,e] of fila.entries()){
   if(parou){await marcar(e,'falhou',parou);conta.falhas++;continue}
   if(i)await pausa(intervalo)
   let questao=null,anterior=null
   try{
    const vistas=new Set(e.vistas)
    for(const id of candidatas(listas,e.lista).filter(id=>!vistas.has(id)).slice(0,5))if(questao=await ler(id))break
    anterior=e.anterior?await ler(e.anterior):null
   }catch(erro){console.error('emails-diarios',erro.message);conta.pendentes++;continue}
   if(!questao){await marcar(e,'falhou','Sem questão');conta.falhas++;continue}
   const sair=SITE+'/sair-dos-emails.html#'+e.codigo,umClique=env.SUPABASE_URL+'/functions/v1/sair-dos-emails?c='+e.codigo
   const m=montar({nome:e.nome,numero:e.numero,perfil:perfil(listas,e.lista),questao,anterior,total:listas.total,sair,oferta})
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
