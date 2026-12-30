/* Aba pessoal: prova escolhida, horas do dia e da semana, assuntos mais estudados e assuntos a reforçar.
   O tempo conta sozinho enquanto há questão ou lição na tela. Fica em profileStore, chave arcosTempo:
   {versao:1,ap:{aparelho:{dia:segundos}}}. Cada aparelho só soma na própria linha, então juntar duas cópias não conta em dobro. */
const apChave='arcosTempo',apPausa=5*60000
/* Telas em que o tempo conta. Outras telas de questão entram com o atributo data-estudo. */
const apTelas='#quiz,#vTopics .vNative,#vTopics .vLicao,#reviewBody .lessonArticle,[data-estudo]'
let apToque=Date.now(),apVez=Date.now(),apSaldo=0,apAparelho=''

function apLer(){
 try{const v=JSON.parse(profileStore.getItem(apChave));return v?.versao===1&&v.ap&&typeof v.ap==='object'?v:{versao:1,ap:{}}}catch{return {versao:1,ap:{}}}
}
/* Une duas cópias do registro: o maior valor de cada dia em cada aparelho. */
function apUnir(a,b){
 const out={versao:1,ap:{}}
 for(const t of [a,b]){
  let v;try{v=JSON.parse(t)}catch{}
  for(const [id,dias] of Object.entries(v?.ap||{}))for(const [d,s] of Object.entries(dias||{})){
   if(!/^[a-z0-9]{1,24}$/.test(id)||!/^\d{5}$/.test(d)||!Number.isSafeInteger(s)||s<0||s>86400)continue
   const linha=out.ap[id]??={};linha[d]=Math.max(linha[d]||0,s)
  }
 }
 return JSON.stringify(out)
}
function apGravar(){
 const s=Math.floor(apSaldo)
 if(s<1)return
 try{
  apAparelho||=profileStore.getItem('arcosAparelho')||''
  if(!apAparelho){apAparelho=Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join('');profileStore.setItem('arcosAparelho',apAparelho)}
  const t=apLer(),linha=t.ap[apAparelho]??={},d=day()
  linha[d]=Math.min(86400,(linha[d]||0)+s)
  for(const k of Object.keys(linha))if(Number(k)<d-400)delete linha[k]
  profileStore.setItem(apChave,JSON.stringify(t));apSaldo-=s
 }catch{}
}
function apEstudando(){return !document.hidden&&Date.now()-apToque<apPausa&&[...document.querySelectorAll(apTelas)].some(x=>x.getClientRects().length)}
function apTique(){
 const agora=Date.now(),passou=agora-apVez
 apVez=agora
 // Intervalo longo indica aparelho suspenso: não é estudo.
 if(!booting&&passou>0&&passou<15000&&apEstudando())apSaldo+=passou/1000
 if(apSaldo>=60)apGravar()
}
for(const e of ['pointerdown','pointermove','keydown','scroll','touchstart'])addEventListener(e,()=>{apToque=Date.now()},{passive:true,capture:true})
setInterval(apTique,5000)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  const passou=Date.now()-apVez
  if(!booting&&passou<15000&&Date.now()-apToque<apPausa&&[...document.querySelectorAll(apTelas)].some(x=>x.getClientRects().length))apSaldo+=Math.max(0,passou)/1000
  apVez=Date.now();if(!booting)apGravar()
 }else apVez=apToque=Date.now()
})
addEventListener('pagehide',()=>{if(!booting)apGravar()})

/* Minutos medidos no site em um dia, somando os aparelhos. */
function apMinutosSite(d,t=apLer()){return Math.floor(Object.values(t.ap).reduce((s,l)=>s+(Number(l?.[d])||0),0)/60)}
/* Todos os históricos de concurso, inclusive o treino livre. */
function apHistoricos(){return [readSaved('livre'),...titles.map((_,k)=>readSaved(k))]}
/* Minutos por dia: tempo no site mais o que o aluno registrou de estudo fora dele. */
function apMinutos(dias){
 const t=apLer(),hist=apHistoricos()
 return dias.map(d=>apMinutosSite(d,t)+hist.reduce((s,h)=>s+(h.days?.[d]||[]).filter(Boolean).length*60+(h.study?.sessions||[]).reduce((n,l)=>n+(l.day===d?Number(l.minutes)||0:0),0),0))
}
/* Semana de segunda a domingo. O dia 0 caiu em uma quinta. */
function apSegunda(d=day()){return d-(d+3)%7}

/* Cada questão de vestibular entra em um só assunto, o mais específico. */
const apOrdem='gen eco saude ele geom prob dados fin lit ing his geo soc bio qui fis mat ling hum'.split(' ')
function apTemas(){
 const mapa=new Map()
 for(const [lote,temas] of vCatalog)for(const id of apOrdem)for(const faixa of (temas[id]||'').split(' ')){
  if(!faixa)continue
  const [a,b=a]=faixa.split('-').map(Number)
  for(let n=a;n<=b;n++)if(!mapa.has(lote+'-'+n))mapa.set(lote+'-'+n,id)
 }
 return mapa
}
/* Por assunto: respostas dadas e, em cada questão, o último resultado. */
function apAssuntos(){
 const grupos=new Map(),temas=apTemas(),nomes=Object.fromEntries(vNotes.map(n=>[n[0],n[1]]))
 const soma=(chave,dados,questao,certo,time)=>{
  if(!grupos.has(chave))grupos.set(chave,{...dados,n:0,ultimas:new Map()})
  const g=grupos.get(chave),antes=g.ultimas.get(questao)
  g.n++
  if(!antes||antes.time<=time)g.ultimas.set(questao,{certo,time})
 }
 for(const e of vState().events){
  const id=temas.get(e.id)
  if(id)soma('v:'+id,{nome:nomes[id],tipo:'vest',id},e.id+e.lang,!!e.ok,e.time)
 }
 for(const h of apHistoricos())for(const r of h.log||[]){
  const area=bank[r.i]?.area
  if(area)soma('c:'+area,{nome:area,tipo:'concurso',id:area},r.i,!r.v,r.time)
 }
 return [...grupos.values()].map(g=>{
  const feitas=g.ultimas.size,certas=[...g.ultimas.values()].filter(x=>x.certo).length
  return {...g,feitas,certas,taxa:certas/feitas}
 })
}
function apProva(){
 let v=null
 try{v=window.arcosProva?.ler?.()||null}catch{}
 v||=dgLer()
 if(!v?.objetivo)return null
 const concurso=v.objetivo==='concurso',alvos=v.alvos||[],cargo=concurso?alvos.find(x=>/^\d+$/.test(x)):null
 return {objetivo:v.objetivo,tipo:concurso?'concurso':'vest',
  nome:concurso?titles[cargo]||v.nome||'Concurso público':v.objetivo==='outro'?v.curso||'Outro curso':examAreas[v.objetivo],
  provas:concurso?'':alvos.filter(x=>x!=='nao_sei').join(', ')}
}
/* Abaixo de 70% com ao menos 5 questões. Depois, o que o diagnóstico já apontou. */
function apReforcar(assuntos,prova){
 const lista=assuntos.filter(a=>(!prova||a.tipo===prova.tipo)&&a.feitas>=5&&a.taxa<.7).sort((a,b)=>a.taxa-b.taxa||b.feitas-a.feitas).slice(0,4)
  .map(a=>({nome:a.nome,motivo:'Você acertou '+a.certas+' das '+a.feitas+' questões que fez.',treinar:()=>apTreinar(a,prova)}))
 dg=dgLer()
 if(dg?.fim&&(!prova||prova.objetivo===dg.objetivo)&&lista.length<3){
  const tops=dgPrioridades(),plano=dgPlano()
  for(const t of tops)if(lista.length<3&&!lista.some(x=>x.nome===t.nome))lista.push({nome:t.nome,motivo:dgFrase(t.motivos),treinar:()=>dgTreino([t],plano)})
 }
 return lista
}
function apTreinar(a,prova){
 if(a.tipo==='concurso'){
  const hist=apHistoricos(),grau=i=>{const r=hist.map(h=>h.q?.[i]).filter(Boolean).sort((x,y)=>(y.last||0)-(x.last||0))[0];return r?r.streak===0?0:2:1}
  const doTema=all.filter(i=>bank[i].area===a.id),comTexto=doTema.filter(hasText)
  const ids=dgOrdem(comTexto.length?comTexto:doTema,grau).slice(0,20)
  if(ids.length)start(6,ids)
  return
 }
 showExams(examAreas[prova?.objetivo]?prova.objetivo:'medicina');vStart(a.id)
}

function minhaArea(){
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 apTique();apGravar();route('pessoal');document.title='Arcos Lab · Minha área';apTela()
 el('apCorpo').querySelector('h1').focus({preventScroll:true})
}
addEventListener('arcos-prova',()=>{if(!el('pessoal').hidden)apTela()})
function apTela(){
 const hoje=day(),seg=apSegunda(hoje),dias=Array.from({length:7},(_,i)=>seg+i),min=apMinutos(dias),semana=min.reduce((a,b)=>a+b,0),passada=apMinutos(dias.map(d=>d-7)).reduce((a,b)=>a+b,0)
 const prova=apProva(),assuntos=apAssuntos(),mais=assuntos.slice().sort((a,b)=>b.n-a.n).slice(0,5),reforco=apReforcar(assuntos,prova),d=dgLer()
 const metaDia=d?.fim?d.minutos:0,metaSemana=metaDia*(d?.dias||0),hojeMin=min[hoje-seg],teto=Math.max(60,...min),maior=mais[0]?.n||1
 const nomes=['seg','ter','qua','qui','sex','sáb','dom'],cheios=['segunda','terça','quarta','quinta','sexta','sábado','domingo']
 const tempo=(titulo,valor,meta)=>'<div class="apTempo"><small>'+titulo+'</small><strong>'+dgTempo(valor)+'</strong>'+(meta?'<progress max="'+meta+'" value="'+Math.min(meta,valor)+'" aria-label="'+titulo+' em relação à meta"></progress><small>'+(valor>=meta?'Meta de '+dgTempo(meta)+' cumprida':'Meta de '+dgTempo(meta))+'</small>':'')+'</div>'
 el('apCorpo').innerHTML='<section class="dgTopo"><b class="tag">MINHA ÁREA</b><h1 tabindex="-1">'+esc(prova?prova.nome:'Qual prova você vai fazer?')+'</h1><p>'+(prova?esc(prova.provas||(prova.tipo==='concurso'?'Concurso que você escolheu':'Você ainda não escolheu a prova')):'Escolha a prova ou o concurso para receber as indicações certas.')+'</p><button class="bright" id="apMudar">'+(prova?'Mudar prova':'Escolher prova')+'</button></section>'+
 '<article class="dgCartao"><h2>Seu tempo de estudo</h2><div class="apTempos">'+tempo('Hoje',hojeMin,metaDia)+tempo('Nesta semana',semana,metaSemana)+'</div>'+
 (semana?'<ol class="apBarras">'+min.map((m,i)=>'<li class="'+(dias[i]===hoje?'hoje':'')+'" title="'+cheios[i]+': '+dgTempo(m)+'"><span class="apValor">'+(m?dgTempo(m):'')+'</span><i style="height:'+(m?Math.max(3,Math.round(m/teto*100)):0)+'px"></i><span aria-hidden="true">'+nomes[i]+'</span><span class="apOculto">'+cheios[i]+(dias[i]===hoje?', hoje':'')+(m?'':', sem estudo')+'</span></li>').join('')+'</ol>':'')+
 '<p class="dgDica">'+(passada?'Na semana passada foram '+dgTempo(passada)+'. ':'')+'O tempo conta sozinho enquanto você faz questões ou lê uma lição aqui, e para após 5 minutos sem mexer na tela.</p></article>'+smCartaoPessoal()+
 '<div class="dgDuas"><article class="dgCartao"><h2>O que você mais estudou</h2>'+(mais.length?'<ol class="apLista">'+mais.map(a=>'<li><div class="spread"><b>'+esc(a.nome)+'</b><span>'+num(a.n)+(a.n===1?' questão':' questões')+'</span></div><i style="width:'+Math.max(2,Math.round(a.n/maior*100))+'%"></i></li>').join('')+'</ol><p class="dgDica">Pelo número de questões respondidas desde o começo.</p>':'<p>Responda suas primeiras questões e os assuntos aparecem aqui.</p>')+'</article>'+
 '<article class="dgCartao"><h2>O que você mais precisa estudar</h2>'+(reforco.length?reforco.map((r,i)=>'<div class="dgPrior apPrior"><div><b>'+esc(r.nome)+'</b><small>'+esc(r.motivo)+'</small></div><button data-reforco="'+i+'" aria-label="Treinar '+esc(r.nome)+'">Treinar</button></div>').join(''):'<p>'+(assuntos.some(a=>a.feitas>=5)?'Nenhum assunto está abaixo de 70% de acertos. Continue treinando para manter.':'Depois de 5 questões de um assunto, mostramos aqui onde você mais erra.')+'</p>'+(d?.fim?'':'<button id="apDiag">Fazer meu diagnóstico</button>'))+'</article></div>'+
 '<p class="dgDica">'+(account&&cloudKey(apChave)?'Seu tempo de estudo fica na sua conta.':'As horas ficam salvas neste navegador e não aparecem em outros aparelhos.')+'</p>'
 el('apMudar').onclick=()=>window.arcosProva?.mudar?window.arcosProva.mudar('minha-area'):diagnostico(true)
 if(el('apDiag'))el('apDiag').onclick=()=>diagnostico()
 for(const b of el('apCorpo').querySelectorAll('[data-reforco]'))b.onclick=()=>reforco[b.dataset.reforco].treinar()
}
