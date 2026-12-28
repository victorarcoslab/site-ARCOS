// Lógica da função, em JavaScript comum para rodar também no teste com Node.
const ORIGENS=/^https:\/\/(?:(?:www\.)?arcoslab\.com|preparacao\.arcoslab\.pages\.dev)$/
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const num=n=>n.toLocaleString('pt-BR')
// Nome de prova ou de assunto do catálogo: uma linha, sem endereço que vire link no e-mail.
const nome=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\u0000-\u001f<>]|https?:|www\.|\/\//i.test(v)
const inteiro=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max

export function validar(d){
 if(!d||typeof d!=='object'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(d.id)||!nome(d.prova,140))return null
 if(!Array.isArray(d.assuntos)||!d.assuntos.length||d.assuntos.length>10)return null
 const assuntos=[]
 for(const a of d.assuntos){
  if(!a||!nome(a.nome,140)||!inteiro(a.total,1,10)||!inteiro(a.certas,0,a.total)||!inteiro(a.base,0,100000))return null
  assuntos.push({nome:a.nome.trim(),certas:a.certas,total:a.total,base:a.base})
 }
 const total=assuntos.reduce((s,a)=>s+a.total,0)
 return total>10?null:{id:d.id,prova:d.prova.trim(),assuntos,total,acertos:assuntos.reduce((s,a)=>s+a.certas,0)}
}

export function montar(r,premium=false){
 const foco=r.assuntos.filter(a=>a.certas<a.total).sort((a,b)=>a.certas/a.total-b.certas/b.total||b.total-a.total),bons=r.assuntos.filter(a=>a.certas===a.total)
 const base=a=>a.base?`Nossa base tem ${num(a.base)} ${a.base===1?'questão':'questões'} sobre este assunto.`:''
 const placar=a=>`${a.certas} de ${a.total} ${a.total===1?'certa':'certas'}`
 const lista=(titulo,itens)=>itens.length?`<h2 style="font:400 22px Georgia,serif;margin:28px 0 6px">${titulo}</h2>`+itens.map(a=>`<p style="margin:0;padding:12px 0;border-top:1px solid #d6ded6"><b>${esc(a.nome)}</b><br><span style="color:#516962;font-size:14px">${placar(a)}. ${base(a)}</span></p>`).join(''):''
 const chamada=premium?'Treine sem limite com o Premium':'Treinar meus pontos fracos'
 const nota='Dez questões dão uma primeira pista, não uma previsão de nota ou de aprovação.'
 const motivo='Você recebeu este e-mail porque fez a prova diagnóstica com a sua conta do Arcos Lab.'
 return {
  subject:`Seu resultado: ${r.acertos} de ${r.total} na prova diagnóstica`,
  html:`<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f5f4ee;color:#153e36;font:16px/1.5 Arial,sans-serif"><div style="max-width:560px;margin:auto;padding:24px 16px"><div style="background:#153e36;color:#f5f4ee;border-radius:16px;padding:26px 24px"><p style="margin:0;font-size:14px">Arcos Lab · Prova diagnóstica</p><h1 style="font:400 32px/1.15 Georgia,serif;margin:10px 0">Você acertou ${r.acertos} de ${r.total}</h1><p style="margin:0">${esc(r.prova)}</p></div><div style="background:#ffffff;border-radius:16px;padding:4px 24px 26px;margin-top:14px">${lista('Assuntos para focar',foco)}${lista('Assuntos em que você foi bem',bons)}<p style="margin:26px 0 0"><a href="https://arcoslab.com/#prova-gratis" style="display:inline-block;background:#d6f49a;color:#153e36;font-weight:bold;text-decoration:none;border-radius:24px;padding:13px 22px">${chamada}</a></p></div><p style="color:#516962;font-size:13px">${nota}</p><p style="color:#516962;font-size:13px">${motivo}</p></div></body></html>`,
  text:[`Você acertou ${r.acertos} de ${r.total}`,r.prova,'',...(foco.length?['Assuntos para focar',...foco.map(a=>`- ${a.nome}: ${placar(a)}. ${base(a)}`),'']:[]),...(bons.length?['Assuntos em que você foi bem',...bons.map(a=>`- ${a.nome}: ${placar(a)}. ${base(a)}`),'']:[]),`${chamada}: https://arcoslab.com/#prova-gratis`,'',nota,motivo].join('\n')
 }
}

export async function responder(pedido,env,buscar=fetch){
 const origem=pedido.headers.get('origin')||''
 const cab={'content-type':'application/json','cache-control':'no-store',vary:'Origin',...(ORIGENS.test(origem)?{'access-control-allow-origin':origem,'access-control-allow-headers':'authorization, apikey, content-type','access-control-allow-methods':'POST'}:{})}
 const fim=(status,dados)=>new Response(status===204?null:JSON.stringify(dados),{status,headers:cab})
 if(pedido.method==='OPTIONS')return fim(204)
 if(pedido.method!=='POST')return fim(405,{error:'Método não permitido.'})
 const base=env('SUPABASE_URL'),chaveEnvio=env('RESEND_API_KEY'),de=env('EMAIL_REMETENTE')
 if(env('ENVIAR_RESULTADO')!=='sim'||!chaveEnvio||!de)return fim(503,{error:'O envio por e-mail ainda não está disponível.'})
 const ficha=pedido.headers.get('authorization')||''
 if(!/^Bearer \S+$/.test(ficha))return fim(401,{error:'Entre na sua conta para receber o resultado.'})
 let servico
 try{servico=JSON.parse(env('SUPABASE_SECRET_KEYS')).default}catch{}
 if(!servico)return fim(503,{error:'O envio por e-mail ainda não está disponível.'})
 try{
  const texto=await pedido.text()
  let corpo=null
  if(texto.length<=6000)try{corpo=JSON.parse(texto)}catch{}
  const r=validar(corpo)
  if(!r)return fim(400,{error:'Resultado inválido.'})
  // O endereço vem da conta, nunca do pedido.
  const conta=await buscar(base+'/auth/v1/user',{headers:{apikey:servico,authorization:ficha}})
  if(conta.status>=500)throw Error('auth '+conta.status)
  const aluno=conta.ok?await conta.json():null
  if(!aluno?.id||!aluno.email||!aluno.email_confirmed_at)return fim(401,{error:'Entre na sua conta para receber o resultado.'})
  const rpc=(funcao,dados)=>buscar(base+'/rest/v1/rpc/'+funcao,{method:'POST',headers:{apikey:servico,'content-type':'application/json'},body:JSON.stringify(dados)})
  const reserva=await rpc('reservar_envio_diagnostica',{p_aluno:aluno.id,p_prova:r.id})
  if(!reserva.ok)throw Error('reserva '+reserva.status)
  const situacao=await reserva.json()
  if(situacao==='repetido')return fim(200,{sent:true})
  if(situacao!=='liberado')return fim(429,{error:'O limite de envios de hoje foi atingido. Seu resultado continua aqui na tela.'})
  const envio=await buscar('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+chaveEnvio,'content-type':'application/json','idempotency-key':'diagnostica-'+aluno.id+'-'+r.id},body:JSON.stringify({from:de,to:[aluno.email],...montar(r,env('PREMIUM_DISPONIVEL')==='sim')})})
  if(!envio.ok){
   await rpc('desfazer_envio_diagnostica',{p_aluno:aluno.id,p_prova:r.id})
   throw Error('resend '+envio.status)
  }
  return fim(200,{sent:true})
 }catch(e){
  // Sem e-mail nem conteúdo do resultado no registro.
  console.error('resultado-diagnostica',e.message)
  return fim(502,{error:'Não foi possível enviar agora. Seu resultado continua aqui na tela.'})
 }
}
