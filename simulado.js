/* Simulado de sábado: as mesmas questões para todos da mesma prova, feito a qualquer hora do dia.
   As questões vêm de simulado/semanas.json (ferramentas/simulados.cjs) e os cortes oficiais, de simulado/cortes.json.
   Respostas em profileStore, chave arcosSimulado. O ranking não faz parte do site: ver ranking/LEIAME.md. */
const smChave='arcosSimulado',smDia=86400000
/* Provas com simulado. A FAU-USP e a SP Obras não têm prova objetiva. */
const smProvas=['fuvest','unicamp','enem','fgv','insper','einstein','puc-campinas','concurso-0','concurso-2','concurso-3','concurso-4']
let smDados=null,smCortes=null,smRelogio=0,smPos=0,smVez=0,smTela=''

const smHoje=(t=Date.now())=>Math.floor((t-10800000)/smDia)
const smIso=d=>new Date(d*smDia).toISOString().slice(0,10)
const smSabado=(d=smHoje())=>smIso(d+(6-(d+4)%7+7)%7)
const smData=s=>new Date(s+'T12:00:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',day:'numeric',month:'long'})
const smEhHoje=s=>s===smIso(smHoje())
function smProva(){
 const p=window.arcosProva?.ler(),id=p?.codigo?.replace(/-(?:medicina|administracao|outro)$/,'')
 return p?{...p,simulado:smProvas.includes(id)?id:null}:null
}
function smLer(){
 try{const v=JSON.parse(profileStore.getItem(smChave));if(v?.versao===1&&v.feitos)return {cursos:{},...v}}catch{}
 return {versao:1,feitos:{},cursos:{}}
}
function smGravar(v){try{profileStore.setItem(smChave,JSON.stringify(v));return true}catch{return false}}
/* Junta os simulados de dois aparelhos: prova entregue vale sobre a aberta, e as respostas da aberta se somam. */
function smUnir(a,b){
 const ler=t=>{try{const v=JSON.parse(t);if(v?.versao===1&&v.feitos)return v}catch{}return null}
 const x=ler(a),y=ler(b)
 if(!x||!y)return x?a:b
 const feitos={...x.feitos}
 for(const [k,f] of Object.entries(y.feitos)){
  const e=feitos[k]
  if(!e)feitos[k]=f
  else if(e.fim||f.fim)feitos[k]=!f.fim||e.fim&&e.fim<=f.fim?e:f
  else feitos[k]={...e,...f,inicio:Math.min(e.inicio,f.inicio),resp:{...e.resp,...f.resp}}
 }
 return JSON.stringify({...x,...y,feitos,cursos:{...x.cursos,...y.cursos}})
}
async function smCarregar(){
 const ler=async nome=>{const r=await fetch('/simulado/'+nome+'.json',{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();return r.json()}
 if(!smDados||!smCortes)[smDados,smCortes]=await Promise.all([ler('semanas'),ler('cortes')])
}
/* Questão com o gabarito oficial do catálogo. */
function smQuestao(id,grupo){
 const [,lote,num]=id.match(/^(.+)-(\d+)$/),n=Number(num)
 if(bank[id])return {id,grupo,n,lote,resposta:bank[id].answer,origem:label(bank[id])}
 const linha=vCatalog.find(x=>String(x[0])===lote),paper=linha?.[4]||examLists.medicina[lote]
 return {id,grupo,n,lote:'v'+lote,vest:true,resposta:paper?.respostas?.[n-(paper.inicio||1)],origem:paper?paper.instituicao+' '+paper.ano+' · '+paper.etapa+' · Questão '+n:'',
  area:Object.keys(examAreas).find(a=>examLists[a].some(p=>p===paper||p.prova===paper?.prova))||'medicina'}
}
/* Questão retirada ou anulada depois do sorteio sai da conta, para todos. */
function smItens(semana,prova){
 return (smDados.semanas[semana]?.[prova]||[]).flatMap(([g,ids])=>ids.map(i=>smQuestao(i,g))).filter(q=>/^[A-E]$/.test(q.resposta||'')&&ArcosQuestao.tem(q.lote,q.n))
}
const smNota=(itens,resp)=>itens.filter(q=>resp[q.id]===q.resposta).length
const smFim=(f,prova)=>f.inicio+smDados.provas[prova].minutos*60000

/* Telas */
async function simulado(){
 const vez=++smVez
 clearInterval(smRelogio)
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 route('simulado');document.title='Arcos Lab · Simulado de sábado'
 const p=smProva(),corpo=el('smCorpo')
 smTela='painel'
 if(!p?.simulado){
  corpo.innerHTML='<section class="smTopo"><b class="tag">SIMULADO DE SÁBADO</b><h1 tabindex="-1">'+(p?.codigo?'Esta prova ainda não tem simulado':'Qual prova você vai fazer?')+'</h1><p>'+(p?.codigo?'Ainda não há questões suficientes de '+esc(p.nome)+' para um simulado toda semana. Você pode continuar treinando as que já estão no site.':'O simulado muda conforme a prova. Escolha a sua para ver a data e as regras.')+'</p><div class="smAcoes"><button class="bright" id="smEscolher">'+(p?.codigo?'Escolher outra prova':'Escolher a prova')+' →</button></div></section>'
  el('smEscolher').onclick=()=>arcosProva.mudar('simulado')
  return smFoco()
 }
 corpo.innerHTML='<p role="status">Carregando o simulado…</p>'
 try{await smCarregar();if(!ArcosQuestao.total())throw Error()}
 catch{
  if(vez!==smVez||el('simulado').hidden)return
  corpo.innerHTML='<p role="alert">Não foi possível carregar o simulado. Confira a conexão.</p><button class="smTentar">Tentar de novo</button>'
  corpo.querySelector('button').onclick=()=>location.reload();return
 }
 if(vez!==smVez||el('simulado').hidden)return
 smPainel(p)
}
const smFoco=()=>{window.scrollTo(0,0);el('smCorpo').querySelector('h1')?.focus({preventScroll:true})}
function smPainel(p){
 clearInterval(smRelogio);smTela='painel'
 const id=p.simulado,info=smDados.provas[id],proximo=smSabado(),estado=smLer()
 // Um simulado que ficou aberto e passou do tempo é entregue com o que foi marcado.
 for(const [k,f] of Object.entries(estado.feitos)){
  const [s,q]=k.split('|')
  if(!f.fim&&smDados.semanas[s]?.[q]&&Date.now()>=smFim(f,q))smEntregar(s,q)
 }
 const feitos=smLer().feitos,doDia=smEhHoje(proximo),atual=feitos[proximo+'|'+id],semanas=Object.keys(smDados.semanas).sort()
 const aberto=semanas.find(s=>feitos[s+'|'+id]&&!feitos[s+'|'+id].fim)
 const tem=!!smDados.semanas[proximo]?.[id]
 const prontos=semanas.filter(s=>feitos[s+'|'+id]?.fim).reverse(),perdidos=semanas.filter(s=>s<smIso(smHoje())&&!feitos[s+'|'+id]).slice(-4).reverse()
 const regras='<ul class="smRegras"><li><b>'+info.questoes+' questões reais</b> de provas anteriores, as mesmas para todos que escolheram esta prova.</li><li><b>'+duration(info.minutos)+'</b> de prova'+(info.oficial?', no ritmo da prova oficial ('+duration(info.oficial[0])+' para '+info.oficial[1]+' questões)':'')+'. O relógio continua se você fechar a página.</li><li><b>Uma tentativa.</b> Você pode mudar as respostas até entregar, e a correção aparece no fim.</li></ul>'
 el('smCorpo').innerHTML='<section class="smTopo"><b class="tag">SIMULADO DE SÁBADO</b><h1 tabindex="-1">'+(aberto?'Seu simulado está em andamento':!tem?'Ainda não há data marcada':doDia?(atual?.fim?'Simulado de hoje entregue':'O simulado é hoje'):'Próximo: sábado, '+smData(proximo))+'</h1><p>'+esc(info.nome)+(aberto?' · sábado, '+smData(aberto):tem&&doDia&&!atual?' · comece a qualquer hora, até 23h59 de Brasília':tem&&!doDia?' · a qualquer hora do dia, no horário de Brasília':'')+'</p><div class="smAcoes">'+
 (aberto?'<button class="bright" id="smIr">Continuar →</button>':doDia&&tem?(atual?.fim?'<button class="bright" data-ver="'+proximo+'">Ver meu resultado →</button>':'<button class="bright" id="smIr">Começar agora →</button>'):'<button class="bright" onclick="inicio()">Treinar questões →</button>')+
 '<button id="smTrocar">Trocar de prova</button></div></section>'+(atual?.fim?'':'<div class="smCartao">'+regras+'</div>')+
 (prontos.length?'<h2>Seus resultados</h2><div class="smLista">'+prontos.map(s=>{const f=feitos[s+'|'+id];return '<button data-ver="'+s+'"><span><b>'+smData(s)+'</b><small>'+(f.treino?'Feito depois do sábado':'Feito no sábado')+'</small></span><b>'+f.acertos+' de '+f.total+'</b></button>'}).join('')+'</div>':'')+
 (perdidos.length&&!aberto?'<h2>Sábados que você não fez</h2><p class="smLeve">Você ainda pode fazer, com o mesmo tempo. O resultado fica marcado como feito depois do sábado.</p><div class="smLista">'+perdidos.map(s=>'<button data-fazer="'+s+'"><span><b>'+smData(s)+'</b><small>'+info.questoes+' questões</small></span><span aria-hidden="true">→</span></button>').join('')+'</div>':'')+'<p id="smErro" role="alert"></p>'
 el('smTrocar').onclick=()=>arcosProva.mudar('simulado')
 if(el('smIr'))el('smIr').onclick=()=>aberto?smAbrir(aberto,id):smComecar(proximo,id)
 for(const b of el('smCorpo').querySelectorAll('[data-ver]'))b.onclick=()=>smResultado(b.dataset.ver,id)
 for(const b of el('smCorpo').querySelectorAll('[data-fazer]'))b.onclick=()=>smComecar(b.dataset.fazer,id)
 smFoco()
}
function smComecar(semana,id){
 const estado=smLer(),k=semana+'|'+id,agora=Date.now()
 // A página pode ter ficado aberta depois da meia-noite.
 if(!estado.feitos[k]){
  estado.feitos[k]={inicio:agora,resp:{},codigo:smProva().codigo,...(smEhHoje(semana)?{}:{treino:true})}
  if(!smGravar(estado)){el('smErro').textContent='Este navegador não deixou salvar as respostas. Libere o armazenamento do site para fazer o simulado.';return}
  window.ArcosRanking?.iniciar?.(semana,id)
 }
 smAbrir(semana,id)
}
function smAbrir(semana,id){
 const f=smLer().feitos[semana+'|'+id],itens=smItens(semana,id)
 if(f.fim)return smResultado(semana,id)
 const branco=itens.findIndex(q=>!f.resp[q.id])
 smPos=Math.max(0,branco)
 smQuestaoTela(semana,id,itens)
}
function smQuestaoTela(semana,id,itens){
 clearInterval(smRelogio);smTela='questao'
 const vez=++smVez,k=semana+'|'+id,q=itens[smPos],total=itens.length,f=smLer().feitos[k],fim=smFim(f,id)
 el('smCorpo').innerHTML='<div class="smBarra"><span role="timer" id="smTempo"></span><span id="smFeitas"></span><button id="smEntrega">Entregar</button></div>'+
 '<article class="smCartao" data-estudo><small>'+esc(q.grupo)+'</small><h1 tabindex="-1">Questão '+(smPos+1)+' de '+total+'</h1><div id="smQ" aria-busy="true"><p role="status">Carregando a questão…</p></div>'+
 '<div class="smPassos"><button id="smAnt"'+(smPos?'':' disabled')+'>← Anterior</button><button id="smLimpa" class="textlink">Deixar em branco</button><button id="smProx" class="primary">'+(smPos+1<total?'Próxima →':'Revisar e entregar')+'</button></div></article>'+
 '<nav class="smMapa" aria-label="Questões do simulado">'+itens.map((_,i)=>'<button data-i="'+i+'">'+(i+1)+'</button>').join('')+'</nav>'+
 '<dialog id="smFinal" aria-labelledby="smFinalT"><h2 id="smFinalT">Entregar o simulado?</h2><p id="smFinalP"></p><div class="smAcoes"><button id="smVoltar">Continuar respondendo</button><button id="smSim" class="primary">Entregar</button></div></dialog>'
 const marcas=()=>{
  const r=smLer().feitos[k].resp,n=itens.filter(x=>r[x.id]).length
  el('smFeitas').textContent=n+' de '+total+' respondidas'
  for(const b of el('smCorpo').querySelectorAll('[data-i]')){
   const i=Number(b.dataset.i),feita=!!r[itens[i].id]
   b.className=feita?'feita':'';b.toggleAttribute('aria-current',i===smPos);b.setAttribute('aria-label','Questão '+(i+1)+(feita?', respondida':', em branco'))
  }
  el('smLimpa').disabled=!r[q.id]
 }
 const marca=letra=>{
  if(Date.now()>=fim)return
  const e=smLer(),r=e.feitos[k].resp
  if(letra)r[q.id]=letra;else delete r[q.id]
  if(!smGravar(e))el('smFeitas').textContent='Resposta não salva neste navegador'
  else marcas()
 }
 const vai=i=>{smPos=i;smQuestaoTela(semana,id,itens)}
 const pergunta=()=>{
  const n=itens.filter(x=>!smLer().feitos[k].resp[x.id]).length
  el('smFinalP').textContent=n?(n===1?'Falta 1 questão em branco.':'Faltam '+n+' questões em branco.')+' Depois de entregar, não dá para mudar.':'Você respondeu todas. Depois de entregar, não dá para mudar.'
  el('smFinal').showModal()
 }
 const entrega=()=>{clearInterval(smRelogio);smEntregar(semana,id);smResultado(semana,id)}
 el('smEntrega').onclick=pergunta;el('smVoltar').onclick=()=>el('smFinal').close();el('smSim').onclick=()=>{el('smFinal').close();entrega()}
 el('smAnt').onclick=()=>vai(smPos-1);el('smProx').onclick=()=>smPos+1<total?vai(smPos+1):pergunta()
 for(const b of el('smCorpo').querySelectorAll('[data-i]'))b.onclick=()=>vai(Number(b.dataset.i))
 const tique=()=>{
  if(vez!==smVez||el('simulado').hidden)return clearInterval(smRelogio)
  const s=Math.ceil((fim-Date.now())/1000)
  if(s<=0)return entrega()
  el('smTempo').textContent=(s>=3600?Math.floor(s/3600)+':':'')+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
  el('smTempo').classList.toggle('pouco',s<=300)
 }
 smRelogio=setInterval(tique,500);tique()
 if(vez!==smVez||smTela!=='questao')return
 marcas();smFoco()
 const monta=()=>ArcosQuestao.buscar(q.lote,q.n).then(d=>{
  if(vez!==smVez)return
  const alvo=el('smQ');alvo.removeAttribute('aria-busy')
  ArcosQuestao.montar(alvo,{...d,n:smPos+1},{nome:a=>bank[q.id]?answerName(bank[q.id],a):a,responder:marca})
  alvo.querySelector('.qEnviar').remove()
  const form=alvo.querySelector('form'),r=smLer().feitos[k].resp[q.id]
  if(r)form.querySelector('input[value="'+r+'"]').checked=true
  form.onsubmit=e=>e.preventDefault()
  form.onchange=e=>marca(e.target.value)
  el('smLimpa').onclick=()=>{for(const x of form.querySelectorAll('input'))x.checked=false;marca('')}
 }).catch(()=>{
  if(vez!==smVez)return
  el('smQ').innerHTML='<p role="alert">Não foi possível carregar esta questão. Confira a conexão.</p><button>Tentar de novo</button>'
  el('smQ').querySelector('button').onclick=()=>{el('smQ').innerHTML='<p role="status">Carregando a questão…</p>';monta()}
 })
 monta()
}
/* Corrige, guarda o resultado e leva as respostas para o histórico comum do site. */
function smEntregar(semana,id){
 const estado=smLer(),f=estado.feitos[semana+'|'+id]
 if(!f||f.fim)return
 const itens=smItens(semana,id)
 f.fim=Math.min(Date.now(),smFim(f,id));f.total=itens.length;f.acertos=smNota(itens,f.resp)
 const ref=smReferencia(id,estado,f.codigo)
 if(ref)f.corte=ref
 if(!smGravar(estado))return
 const feitas=itens.filter(q=>f.resp[q.id]),hora=i=>f.fim-feitas.length+i
 try{
  const vest=feitas.map((q,i)=>({q,i})).filter(x=>x.q.vest)
  if(vest.length)vWrite({events:vest.map(({q,i})=>({area:q.area,id:q.id,time:hora(i),lang:'respostas',pick:f.resp[q.id],ok:Number(f.resp[q.id]===q.resposta)}))})
  if(vest.length<feitas.length){
   const livre=readSaved('livre')
   feitas.forEach((q,i)=>{
    if(q.vest)return
    const v=Number(f.resp[q.id]!==q.resposta),s=livre.q[q.id]??={n:0,a:0,streak:0}
    livre.log.push({i:q.id,v,time:hora(i),choice:f.resp[q.id]})
    s.n++;s.last=hora(i);if(v)s.streak=0;else{s.a++;s.streak++}
    s.due=day()+[1,3,7,14][Math.min(3,s.streak)]
   })
   profileStore.setItem('arcosProvas1-livre',JSON.stringify(livre))
  }
 }catch{}
 window.ArcosRanking?.entregar?.(semana,id,f.resp)
}

/* Comparação com a nota de corte */
const smPrecisa=(corte,de,total)=>Math.ceil(corte/de*total-1e-9)
function smCurso(id,estado,codigo){
 const c=smCortes[id]
 if(c?.tipo!=='cursos')return null
 const p=smProva(),objetivo=codigo?.match(/-(medicina|administracao|outro)$/)?.[1],escrito=objetivo==='outro'&&p?.codigo===codigo?clean(p.curso||''):''
 const cod=estado.cursos[codigo]||c.padrao[objetivo]||(escrito&&c.cursos.find(x=>clean(x[1]).split(/ integral$| noturno$/)[0]===escrito)?.[0])
 return c.cursos.find(x=>x[0]===cod)||null
}
/* Linha principal de corte, guardada junto do resultado para a aba pessoal. */
function smReferencia(id,estado,codigo){
 const c=smCortes[id],curso=smCurso(id,estado,codigo)
 if(curso&&curso[2][0]!=null)return {nome:curso[1]+' · '+c.modalidades[0],corte:curso[2][0],de:c.de,ano:c.ano}
 return c?.tipo==='linhas'?{nome:c.linhas[0][0],corte:c.linhas[0][1],de:c.de,ano:c.ano}:null
}
const smFonte=c=>c.fonte?'<p class="smLeve">Fonte: '+outLink(c.orgao,c.fonte)+'</p>':''
function smTabela(c,linhas,acertos,total){
 const rotulo=esc(c.cabecas?.[1]||'Corte oficial')
 return '<table class="smTab"><thead><tr><th>'+esc(c.cabecas?.[0]||'Quem concorre')+'</th><th>'+rotulo+'</th><th>Neste simulado</th><th>Você</th></tr></thead><tbody>'+linhas.map(([nome,corte])=>{
  if(corte==null)return '<tr><th scope="row">'+esc(nome)+'</th><td colspan="3">Sem corte divulgado</td></tr>'
  const n=smPrecisa(corte,c.de,total),d=acertos-n
  return '<tr><th scope="row">'+esc(nome)+'</th><td data-t="'+rotulo+'">'+corte+' de '+c.de+'</td><td data-t="Neste simulado">'+n+' de '+total+'</td><td data-t="Você" class="'+(d<0?'falta':'passa')+'">'+(d<0?(d===-1?'Faltou 1':'Faltaram '+-d):d?d+' acima':'No corte')+'</td></tr>'
 }).join('')+'</tbody></table>'
}
function smEnem(c,itens,resp){
 const linhas=Object.entries(c.areas).map(([area,tab])=>{
  const xs=itens.filter(q=>q.grupo===area)
  if(!xs.length)return null
  const h=smNota(xs,resp)
  return {area,h,n:xs.length,nota:tab[Math.round(10*h/xs.length)]}
 }).filter(Boolean),media=i=>Math.round(linhas.reduce((s,l)=>s+l.nota[i],0)/linhas.length)
 return {linhas,media:[0,1,2].map(media)}
}
function smComparar(id,f,itens){
 const c=smCortes[id],estado=smLer()
 if(!c)return '<p>Ainda não reunimos a nota de corte oficial desta prova.</p>'
 if(c.tipo==='sem')return '<p>'+esc(c.nota)+'</p>'
 if(c.tipo==='grupos'){
  const nomes=[...new Set(itens.map(q=>q.grupo))]
  return '<h3>'+esc(c.titulo)+'</h3><table class="smTab"><thead><tr><th>Prova</th><th>Mínimo do edital</th><th>Neste simulado</th><th>Você</th></tr></thead><tbody>'+nomes.map(g=>{
   const xs=itens.filter(q=>q.grupo===g),h=smNota(xs,f.resp),n=smPrecisa(c.minimo,1,xs.length)
   return '<tr><th scope="row">'+esc(g)+'</th><td data-t="Mínimo do edital">'+Math.round(c.minimo*100)+'%</td><td data-t="Neste simulado">'+n+' de '+xs.length+'</td><td data-t="Você" class="'+(h<n?'falta':'passa')+'">'+h+' de '+xs.length+'</td></tr>'
  }).join('')+'</tbody></table><p class="smLeve">'+esc(c.nota)+'</p>'+smFonte(c)
 }
 if(c.tipo==='enem'){
  const e=smEnem(c,itens,f.resp)
  return '<h3>Nota estimada: '+e.media[1]+'</h3><p>É a média das quatro áreas objetivas, sem a redação. Para quem acertou essa proporção, a nota costuma ficar entre '+e.media[0]+' e '+e.media[2]+'.</p>'+
  '<table class="smTab"><thead><tr><th>Área</th><th>Acertos</th><th>Nota estimada</th><th>Faixa provável</th></tr></thead><tbody>'+e.linhas.map(l=>'<tr><th scope="row">'+esc(l.area)+'</th><td data-t="Acertos">'+l.h+' de '+l.n+'</td><td data-t="Nota estimada">'+l.nota[1]+'</td><td data-t="Faixa provável">'+l.nota[0]+' a '+l.nota[2]+'</td></tr>').join('')+'</tbody></table>'+
  (c.cortes.length?'<h3>Notas de corte do Sisu '+c.anoSisu+'</h3><p>Ampla concorrência, chamada regular.</p><table class="smTab"><thead><tr><th>Curso</th><th>Corte oficial</th><th>Sua estimativa</th><th>Diferença</th></tr></thead><tbody>'+c.cortes.filter(x=>!x[3]||!/-(?:medicina|administracao)$/.test(f.codigo)||f.codigo.endsWith(x[3])).map(([nome,corte])=>{const d=Math.round(e.media[1]-corte);return '<tr><th scope="row">'+esc(nome)+'</th><td data-t="Corte oficial">'+corte.toLocaleString('pt-BR')+'</td><td data-t="Sua estimativa">'+e.media[1]+'</td><td data-t="Diferença" class="'+(d<0?'falta':'passa')+'">'+(d<0?'Faltam '+-d:d+' acima')+'</td></tr>'}).join('')+'</tbody></table>'+smFonte({orgao:c.orgaoSisu,fonte:c.fonteSisu}):'<p>A nota de corte do Sisu varia por curso, universidade e tipo de vaga, e ainda não está nesta tela. '+outLink('Consultar no MEC','https://acessounico.mec.gov.br/sisu')+'</p>')+
  '<p class="smLeve">O Enem usa a TRI: a nota depende de quais questões você acertou, não só de quantas. Por isso isto é uma estimativa, calculada com os resultados de todos os participantes do Enem '+c.ano+'. A nota do Sisu também inclui a redação e os pesos de cada curso.</p>'+smFonte({orgao:'Inep, microdados do Enem '+c.ano,fonte:c.fonte})
 }
 let topo='<h3>'+esc(c.titulo)+'</h3>',linhas=c.linhas
 if(c.tipo==='cursos'){
  const curso=smCurso(id,estado,f.codigo)
  topo+='<label class="smSel">Curso<select id="smCursoSel">'+(curso?'':'<option value="">Escolha o curso</option>')+c.cursos.map(x=>'<option value="'+x[0]+'"'+(x===curso?' selected':'')+'>'+esc(x[1]+(id==='fuvest'?' (carreira '+x[0]+')':''))+'</option>').join('')+'</select></label>'
  if(!curso)return topo+smFonte(c)
  linhas=c.modalidades.map((m,i)=>[m,curso[2][i]])
 }
 return topo+smTabela(c,linhas,f.acertos,f.total)+'<p class="smLeve">'+esc(c.nota)+' A conta usa a mesma proporção de acertos. Com '+f.total+' questões, 2 ou 3 acertos de diferença podem ser acaso: acompanhe por alguns sábados.</p>'+smFonte(c)
}
function smResultado(semana,id){
 clearInterval(smRelogio);smVez++;smTela='resultado'
 const f=smLer().feitos[semana+'|'+id],itens=smItens(semana,id),grupos=[...new Set(itens.map(q=>q.grupo))],branco=itens.filter(q=>!f.resp[q.id]).length
 el('smCorpo').innerHTML='<button class="textlink" id="smPainelIr">← Simulado de sábado</button><section class="smTopo"><b class="tag">'+esc(smDados.provas[id].nome.toUpperCase())+' · '+smData(semana).toUpperCase()+'</b><h1 tabindex="-1">'+f.acertos+' de '+f.total+' acertos</h1><p>'+Math.round(100*f.acertos/f.total)+'%'+(branco?' · '+branco+' em branco':'')+' · '+duration(Math.max(1,Math.round((f.fim-f.inicio)/60000)))+(f.treino?' · feito depois do sábado':'')+'</p></section>'+
 '<section class="smCartao" id="smCorte"></section><div id="smRanking"></div>'+
 '<section class="smCartao"><h2>Por matéria</h2>'+grupos.map(g=>{const xs=itens.filter(q=>q.grupo===g),h=smNota(xs,f.resp);return '<div class="smMateria"><span>'+esc(g)+'</span><progress max="'+xs.length+'" value="'+h+'" aria-label="'+esc(g)+'"></progress><b>'+h+' de '+xs.length+'</b></div>'}).join('')+'</section>'+
 '<h2>Correção</h2><div class="smLista">'+itens.map((q,i)=>{const r=f.resp[q.id];return '<button data-q="'+i+'"><span><b>Questão '+(i+1)+' · '+esc(q.grupo)+'</b><small>'+esc(q.origem)+'</small></span><b class="'+(r===q.resposta?'passa':'falta')+'">'+(r===q.resposta?'Acertou':r?'Errou':'Em branco')+'</b></button>'}).join('')+'</div>'
 const corte=()=>{
  el('smCorte').innerHTML='<h2>Nota de corte</h2>'+smComparar(id,f,itens)
  if(el('smCursoSel'))el('smCursoSel').onchange=e=>{const s=smLer(),x=s.feitos[semana+'|'+id];s.cursos[f.codigo]=e.target.value;x.corte=f.corte=smReferencia(id,s,f.codigo)||undefined;smGravar(s);corte();el('smCursoSel').focus()}
 }
 corte()
 el('smPainelIr').onclick=()=>simulado()
 for(const b of el('smCorpo').querySelectorAll('[data-q]'))b.onclick=()=>smCorrecao(semana,id,itens,Number(b.dataset.q))
 window.ArcosRanking?.mostrar?.(el('smRanking'),semana,id,f.codigo)
 smFoco()
}
function smCorrecao(semana,id,itens,i){
 const vez=++smVez,q=itens[i],f=smLer().feitos[semana+'|'+id],r=f.resp[q.id]
 smTela='correcao'
 el('smCorpo').innerHTML='<button class="textlink" id="smRes">← Meu resultado</button><article class="smCartao" data-estudo><small>'+esc(q.grupo)+' · '+esc(q.origem)+'</small><h1 tabindex="-1">Questão '+(i+1)+' de '+itens.length+'</h1><p class="'+(r===q.resposta?'passa':'falta')+'"><b>'+(r===q.resposta?'Você acertou.':r?'Você marcou '+r+'. A resposta é '+q.resposta+'.':'Você deixou em branco. A resposta é '+q.resposta+'.')+'</b></p><div id="smQ"><p role="status">Carregando a questão…</p></div><div class="smPassos"><button id="smAnt"'+(i?'':' disabled')+'>← Anterior</button><button id="smProx" class="primary"'+(i+1<itens.length?'':' disabled')+'>Próxima →</button></div></article>'
 el('smRes').onclick=()=>smResultado(semana,id)
 el('smAnt').onclick=()=>smCorrecao(semana,id,itens,i-1);el('smProx').onclick=()=>smCorrecao(semana,id,itens,i+1)
 ArcosQuestao.buscar(q.lote,q.n).then(d=>{
  if(vez!==smVez)return
  const nota=!d.comentarios&&hasNote(q.id)?notesById[q.id]:null,com=d.comentarios||(nota?Object.fromEntries(d.opcoes.map((o,k)=>[o.id,nota[k]])):null)
  const cartao=ArcosQuestao.montar(el('smQ'),{...d,n:i+1},{nome:a=>bank[q.id]?answerName(bank[q.id],a):a,responder(){}})
  if(r)el('smQ').querySelector('input[value="'+r+'"]').checked=true
  cartao.corrigir(r,q.resposta,com,d.comentarios?d.origemComentarios:'Comentários de estudo elaborados com IA. A letra do gabarito vem da banca.')
 }).catch(()=>{if(vez===smVez)el('smQ').innerHTML='<p role="alert">Não foi possível carregar esta questão. Confira a conexão.</p>'})
 smFoco()
}
/* Cartão da tela "Minha prova". */
function smFaixa(){
 const p=smProva()
 if(!p?.simulado)return ''
 const s=smSabado(),f=smLer().feitos[s+'|'+p.simulado],hoje=smEhHoje(s)
 return '<button class="smFaixa" onclick="simulado()"><span><b>'+(hoje?(f?.fim?'Simulado de hoje entregue':f?'Continuar o simulado de hoje':'O simulado de sábado é hoje'):'Simulado de sábado, '+smData(s))+'</b><small>'+(f?.fim?f.acertos+' de '+f.total+' acertos':'As mesmas questões para todos, com comparação à nota de corte quando ela é divulgada')+'</small></span><span aria-hidden="true">→</span></button>'
}
/* Cartão de Minha área: o próximo simulado e o último resultado. */
function smCartaoPessoal(){
 const faixa=smFaixa(),u=ArcosSimulado.ultimo()
 return faixa&&'<article class="dgCartao"><h2>Simulado de sábado</h2>'+(u?'<p>No simulado de '+smData(u.semana)+', você acertou <b>'+u.acertos+' de '+u.total+'</b>.'+(u.corte?' Na mesma proporção, a referência de '+u.corte.ano+' ('+esc(u.corte.nome)+') pede '+smPrecisa(u.corte.corte,u.corte.de,u.total)+'.':'')+'</p>':'')+faixa+'</article>'
}
window.ArcosSimulado={
 abrir:()=>simulado(),
 /* Último simulado entregue da prova escolhida: {semana, prova, codigo, acertos, total, treino, corte} ou null. */
 ultimo(){
  const id=smProva()?.simulado,[k,f]=Object.entries(smLer().feitos).filter(([k,f])=>f.fim&&k.endsWith('|'+id)).sort((a,b)=>a[0]<b[0]?1:-1)[0]||[]
  return f?{semana:k.split('|')[0],prova:id,codigo:f.codigo,acertos:f.acertos,total:f.total,treino:!!f.treino,corte:f.corte||null}:null
 }
}
