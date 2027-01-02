/* Texto do e-mail diário. Tudo o que vem do aluno ou das questões é escapado. */
export const SITE='https://arcoslab.com'
const AREAS={
 enem:['do ENEM',''],
 medicina:['de vestibulares','#medicina'],
 administracao:['de vestibulares','#adm'],
 arquitetura:['de concursos para arquiteto','#concursos'],
 civil:['de concursos de engenharia civil','#concursos'],
 eletrica:['de concursos de engenharia elétrica','#concursos'],
 seguranca:['de concursos de segurança do trabalho','#concursos'],
 saude:['de concursos de enfermagem','#concursos'],
 administrativo:['de concursos da área administrativa','#concursos'],
 concurso:['de concursos públicos','#concursos']
}
const ESTILOS={b:'strong',i:'em',u:'u',sub:'sub',sup:'sup'}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
const html=t=>[].concat(t).map(x=>typeof x==='string'?esc(x):ESTILOS[x.estilo]?`<${ESTILOS[x.estilo]}>${esc(x.t)}</${ESTILOS[x.estilo]}>`:esc(x.t)).join('')
const texto=t=>[].concat(t).map(x=>typeof x==='string'?x:(x.estilo==='sup'?'^':x.estilo==='sub'?'_':'')+x.t).join('')
/* O nome é digitado pelo aluno: só entra se parecer um nome, para não virar link nem propaganda de terceiros. */
export const primeiroNome=nome=>{
 const p=String(nome??'').trim().split(/\s+/)[0]
 return /^[\p{L}][\p{L}'’-]{1,19}$/u.test(p)?p:''
}

/* anterior: questão do último e-mail recebido, ou null no primeiro. sair: endereço da página de saída da lista. */
export function montar({nome,numero,perfil,questao,anterior,total,sair,oferta}){
 const [qual,ancora]=AREAS[perfil.enem?'enem':perfil.familia],ola=primeiroNome(nome),primeiro=numero===1
 const pagina=SITE+'/questao/'+questao.id+'/',treino=SITE+'/'+ancora,quantas=Number(total).toLocaleString('pt-BR')
 const assunto=primeiro?'Sua primeira questão do dia':`Questão do dia: ${questao.prova}`
 const saudacao=(ola?`Olá, ${ola}.`:'Olá.')+(primeiro
  ?` A partir de hoje, você recebe por e-mail uma questão real ${qual}. Resolva antes de abrir o gabarito.`
  :' Aqui está a questão de hoje. Resolva antes de abrir o gabarito.')
 const ontem=anterior?`Gabarito da questão anterior (${anterior.prova}): letra ${anterior.resposta}.`:''
 const convite=`O Arcos Lab tem ${quantas} questões de provas reais em texto, com gabarito.`
 const motivo='Você recebe este e-mail porque aceitou receber atualizações no cadastro do Arcos Lab.'
 const p='margin:0 0 14px'
 const corpo=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(assunto)}</title></head>
<body style="margin:0;background:#f5f1e8"><div style="font:16px/1.6 system-ui,Arial,sans-serif;color:#143e36;background:#fff;max-width:560px;margin:0 auto;padding:28px 24px">
<p style="font:bold 20px Georgia,serif;margin:0 0 20px">Arcos Lab</p>
<p style="${p}">${esc(saudacao)}</p>
${ontem?`<p style="${p}">${esc(ontem)} <a href="${SITE}/questao/${anterior.id}/" style="color:#143e36">Rever a questão</a></p>`:''}
<h1 style="font:24px/1.3 Georgia,serif;margin:24px 0 12px">${esc(questao.prova)}</h1>
${questao.enunciado.map(t=>`<p style="${p}">${html(t)}</p>`).join('\n')}
${questao.opcoes.map(([l,t])=>`<p style="margin:0 0 10px;padding-left:28px;text-indent:-28px"><strong style="display:inline-block;width:28px;text-indent:0">${l}</strong>${html(t)}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${pagina}" style="display:inline-block;background:#143e36;color:#fff;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:bold">Responder e ver o gabarito</a></p>
<p style="${p}">${esc(convite)} <a href="${treino}" style="color:#143e36">Continuar treinando</a></p>
${oferta?`<p style="${p};padding:16px;background:#f5f1e8;border-radius:12px">${esc(oferta.texto)} <a href="${esc(oferta.url)}" style="color:#143e36;font-weight:bold">Conhecer o Premium</a></p>`:''}
<p style="font-size:13px;color:#52665f;border-top:1px solid #dcd8cd;margin:28px 0 0;padding-top:16px">${motivo} <a href="${esc(sair)}" style="color:#52665f">Sair da lista</a></p>
</div></body></html>`
 const plano=[saudacao,ontem,questao.prova,questao.enunciado.map(texto).join('\n'),questao.opcoes.map(([l,t])=>l+') '+texto(t)).join('\n'),
  'Responder e ver o gabarito: '+pagina,convite+' '+treino,oferta?oferta.texto+' '+oferta.url:'',motivo+'\nSair da lista: '+sair].filter(Boolean).join('\n\n')
 return {assunto,html:corpo,texto:plano}
}
