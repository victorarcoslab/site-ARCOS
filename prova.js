/* Prova que o aluno quer passar: escolha, tela da prova e consulta para o resto do site.
   A escolha mora só aqui, em profileStore, chave arcosProva. Diagnóstico, aba pessoal, simulado e prova diagnóstica leem por window.arcosProva. */
const provaChave='arcosProva'
/* A escolha da prova é a primeira tela de quem entra. Com false, o site volta a abrir em Concursos. */
const provaNaEntrada=true
const provaCursos={medicina:'Medicina',administracao:'Administração',outro:'Outro curso',concurso:'Concurso'}
/* Vestibulares que o catálogo só tem na versão de Medicina: não perguntam o curso. */
const provaSoMedicina=['puc-campinas','unicesumar','unievangelica']
const provaRodada=10
let provaCache=null,provaEscolhendo=false

const provaSlug=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')
const provaQtd=n=>num(n)+(n===1?' questão':' questões')
/* Mesma leitura do título usada em ferramentas/enderecos.cjs: "Órgão · Cargo · versão do caderno". */
function provaPartes(b){
 const codigo=/^(?:\d{2,3}\b.*|R, tipo.*|(?:Tipo|tipo|versão|Edital|[A-Z]\d{2}\b).*|Manhã|Tarde.*)$/
 const [orgao,...resto]=b.title.split(/ [·•] /)
 return {orgao,cargo:(resto.filter(x=>!codigo.test(x)).join(' · ')||resto[0]||orgao).replace(/ X$/,'')}
}
/* Provas com questão conferida. Cada uma: {id,tipo,nome,alvo,anos,cadernos:[{nome,ano,itens}],itens}. */
function provaLista(){
 if(provaCache)return provaCache
 const vest=new Map(),conc=new Map(),antes=examArea
 try{
  for(const area of Object.keys(examAreas)){
   examArea=area
   const temas=new Map()
   for(const l of vIndex())for(const q of l.items){if(!temas.has(q.id))temas.set(q.id,{q,ids:[]});temas.get(q.id).ids.push(l.id)}
   for(const {q,ids} of temas.values()){
    if(!vHasText(q))continue
    const nome=dgEscola(q.paper.instituicao),id=provaSlug(nome.replace(/ \(.*| (São Paulo|Rio de Janeiro)$/,''))
    if(!vest.has(id))vest.set(id,{id,tipo:'vestibular',nome,alvo:nome,mapa:new Map()})
    const m=vest.get(id).mapa,velha=m.get(q.id)
    if(velha){velha.areas.push(area);continue}
    const [tema,materia]=Object.entries(dgMaterias).find(([,[, ,t]])=>t.split(' ').some(x=>ids.includes(x)))||[]
    m.set(q.id,{id:q.id,lote:'v'+q.index,n:q.n,tema:tema||'hum',temaNome:materia?.[0]||'Ciências humanas',ano:q.paper.ano,caderno:q.paper.etapa,areas:[area],q})
   }
  }
 }finally{examArea=antes}
 for(const p of vest.values()){p.itens=[...p.mapa.values()];delete p.mapa}
 const item=i=>{const q=bank[i];return {id:i,lote:q.book.id,n:q.n,tema:provaSlug(q.area),temaNome:q.area,ano:String(q.book.year),caderno:provaPartes(q.book).orgao+' · '+q.book.board}}
 const editais=titles.map((nome,i)=>({id:'concurso-'+i,tipo:'concurso',nome,alvo:String(i),trilha:i,itens:(exams[i]?.[4]||[]).filter(hasText).map(item)}))
 for(const b of books){
  if(b.local)continue
  const itens=b.ids.filter(hasText).map(item)
  if(!itens.length)continue
  const {orgao,cargo}=provaPartes(b),id='caderno-'+provaSlug(orgao+' '+cargo)
  if(!conc.has(id))conc.set(id,{id,tipo:'concurso',nome:cargo===orgao?orgao:orgao+' · '+cargo,orgao,cargo,alvo:id,itens:[]})
  conc.get(id).itens.push(...itens)
 }
 const lista=[...[...vest.values()].sort((a,b)=>b.itens.length-a.itens.length),...editais.filter(p=>p.itens.length),...conc.values()]
 for(const p of lista){
  const c=new Map()
  for(const x of p.itens){
   const k=x.lote;x.prova=p.nome
   if(!c.has(k))c.set(k,{nome:x.caderno,ano:x.ano,itens:[]})
   c.get(k).itens.push(x)
  }
  p.cadernos=[...c.values()].sort((a,b)=>b.ano-a.ano)
  for(const x of p.cadernos)x.itens.sort((a,b)=>a.n-b.n)
  p.anos=[...new Set(p.itens.map(x=>x.ano))].sort()
 }
 return provaCache=lista
}
const provaAchar=id=>provaLista().find(p=>p.id===id)||null

/* Escolha guardada. Quem escolheu como visitante e depois entrou na conta continua com a mesma prova. */
function provaGuardada(){
 const abre=t=>{try{const v=JSON.parse(t);return v?.versao===1&&Object.hasOwn(provaCursos,v.objetivo)?v:null}catch{return null}}
 let bruto=null
 try{bruto=profileStore.getItem(provaChave);if(bruto==null&&account)bruto=localStorage.getItem(provaChave)}catch{}
 const v=abre(bruto)
 return v&&provaAchar(v.id)?v:null
}
function provaLer(){
 const v=provaGuardada()
 if(v){
  const p=provaAchar(v.id)
  return {id:p.id,codigo:p.tipo==='vestibular'?p.id+'-'+v.objetivo:p.id,tipo:p.tipo,nome:p.nome,objetivo:v.objetivo,curso:v.curso||'',alvos:[p.alvo]}
 }
 const d=dgLer()
 return d?.objetivo?{id:null,codigo:null,tipo:d.objetivo==='concurso'?'concurso':'vestibular',nome:'',objetivo:d.objetivo,curso:d.curso||'',alvos:d.alvos||[]}:null
}
function provaDefinir(id,{objetivo,curso=''}={}){
 const p=provaAchar(id)
 if(!p)return false
 objetivo=p.tipo==='concurso'?'concurso':['medicina','administracao','outro'].includes(objetivo)?objetivo:'medicina'
 try{profileStore.setItem(provaChave,JSON.stringify({versao:1,id,objetivo,curso:objetivo==='outro'?String(curso).trim().slice(0,80):'',quando:Date.now()}))}catch{return false}
 window.dispatchEvent(new CustomEvent('arcos-prova',{detail:provaLer()}))
 return true
}
function provaLimpar(){
 try{profileStore.setItem(provaChave,'null')}catch{return false}
 window.dispatchEvent(new CustomEvent('arcos-prova',{detail:provaLer()}))
 return true
}
/* O diagnóstico usa a mesma escolha: ao ler, a prova escolhida vale; ao responder objetivo ou provas, a escolha acompanha. */
function provaNoDiagnostico(d){
 const v=d&&provaGuardada()
 if(!v)return d
 const alvo=provaAchar(v.id).alvo
 if(d.objetivo!==v.objetivo){d.dificeis=[];d.alvos=[]}
 d.objetivo=v.objetivo;d.curso=v.curso||''
 if(v.objetivo==='concurso')d.alvos=[alvo]
 else if(!d.alvos.includes(alvo))d.alvos=[alvo,...d.alvos.filter(x=>x!=='nao_sei')]
 return d
}
function provaDoDiagnostico(d,passo){
 const v=provaGuardada(),mesmo=v&&(v.objetivo==='concurso')===(d.objetivo==='concurso'),opcoes={objetivo:d.objetivo,curso:d.curso}
 if(passo===0){
  if(v&&!mesmo)provaLimpar()
  else if(v){
   provaDefinir(v.id,opcoes)
   const alvo=provaAchar(v.id).alvo
   if(!d.alvos.includes(alvo))d.alvos.push(alvo)
  }
 }else if(passo===1){
  const ids=provaLista().filter(p=>(p.tipo==='concurso')===(d.objetivo==='concurso')&&d.alvos.includes(p.alvo)).map(p=>p.id)
  // Com várias provas marcadas e nenhuma escolhida antes, a principal fica para a tela de escolha.
  if(mesmo&&ids.includes(v.id))provaDefinir(v.id,opcoes)
  else if(ids.length===1)provaDefinir(ids[0],opcoes)
  else if(v)provaLimpar()
 }
}
/* mudar('simulado') volta para #simulado depois da escolha. Sem destino, abre a tela da prova. */
window.arcosProva={
 ler:provaLer,definir:provaDefinir,limpar:provaLimpar,mudar:destino=>escolherProva(destino),
 lista:()=>provaLista().map(p=>({id:p.id,tipo:p.tipo,nome:p.nome,questoes:p.itens.length,anos:p.anos})),
 questoes:id=>(provaAchar(id||provaGuardada()?.id)?.itens||[]).map(({id,lote,n,tema,temaNome,prova,ano})=>({id,lote,n,tema,temaNome,prova,ano}))
}

/* Telas */
function inicio(){
 if(!provaNaEntrada)return home()
 const v=provaGuardada()
 // Leva para a conta a prova que a pessoa escolheu como visitante.
 if(v&&account&&profileStore.getItem(provaChave)==null)provaDefinir(v.id,v)
 // Sem prova escolhida, a página inicial mantém o próprio título, que é o que o Google mostra.
 if(v)minhaProva();else{escolherProva();document.title=TITULO}
}
function provaAbrir(escolhendo,titulo){
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 provaEscolhendo=escolhendo
 route('prova')
 document.title='Arcos Lab · '+titulo
 el('dgFaixa').hidden=el('pgFaixa').hidden=true
}
function escolherProva(destino=''){
 provaAbrir(true,'Escolher prova')
 const tem=provaGuardada()
 el('provaCorpo').innerHTML=(tem?'<button class="textlink" id="pvVoltar">← Minha prova</button>':'')+
 '<h1 tabindex="-1">Em qual prova você quer passar?</h1><p class="pvLead">Escolha o vestibular ou concurso e comece pelas questões que já caíram.</p>'+
 '<label class="pvBusca">Buscar prova, órgão ou cargo<input id="pvTermo" type="search" autocomplete="off" placeholder="Ex. FUVEST, TJ-SP, enfermeiro"></label><p id="pvAchou" role="status" class="subtle"></p><div id="pvLista"></div>'+
 '<div class="pvFora"><b>Não encontrou a sua?</b><p>Importe o edital e o site procura questões da mesma banca.</p><div class="pvAcoes"><button onclick="personalHome()">Usar meu edital</button><button onclick="home()">Continuar sem escolher</button></div></div>'
 if(tem)el('pvVoltar').onclick=()=>minhaProva()
 let todos=false
 const mostra=()=>{
  const termos=clean(field('pvTermo')).split(' ').filter(Boolean),lista=provaLista().filter(p=>termos.every(t=>clean(p.nome+(p.id==='fgv'?' gv':'')).includes(t)))
  const vest=lista.filter(p=>p.tipo==='vestibular'),editais=lista.filter(p=>p.trilha!=null),orgaos=new Map()
  for(const p of lista)if(p.orgao)orgaos.set(p.orgao,[...(orgaos.get(p.orgao)||[]),p])
  const grupos=[...orgaos].map(([nome,ps])=>[nome,ps.sort((a,b)=>a.cargo.localeCompare(b.cargo,'pt-BR')),ps.reduce((s,p)=>s+p.itens.length,0)]).sort((a,b)=>b[2]-a[2])
  const visiveis=termos.length||todos?grupos:grupos.slice(0,8)
  const cartao=(p,nome,sub)=>'<button class="pvCartao" data-prova="'+esc(p.id)+'"'+(p.id===tem?.id?' aria-current="true"':'')+'><span><b>'+esc(nome)+'</b><small>'+sub+'</small></span><span aria-hidden="true">→</span></button>'
  const anos=p=>p.anos.length>1?p.anos[0]+' a '+p.anos.at(-1):p.anos[0]
  el('pvLista').innerHTML=(vest.length?'<h2>Vestibulares</h2><div class="pvGrade">'+vest.map(p=>cartao(p,p.nome,provaQtd(p.itens.length)+' · '+anos(p))).join('')+'</div>':'')+
  (editais.length?'<h2>Concursos acompanhados pelo site</h2><div class="pvGrade">'+editais.map(p=>{
   const j=jobs.find(j=>j.practice.some(([k])=>k===p.trilha)),fase=j&&{live:'Inscrições abertas',future:'Inscrições em breve',past:'Inscrições encerradas'}[phase(j)]
   return cartao(p,p.nome,(fase?fase+' · ':'')+provaQtd(p.itens.length)+' de provas anteriores')
  }).join('')+'</div>':'')+
  (grupos.length?'<h2>Provas de concursos anteriores</h2><div class="pvGrade">'+visiveis.map(([nome,ps,n])=>ps.length===1?cartao(ps[0],ps[0].nome,provaQtd(n)+' · '+anos(ps[0])):
   '<details class="pvOrgao"'+(termos.length&&grupos.length<4?' open':'')+'><summary><span><b>'+esc(nome)+'</b><small>'+ps.length+' cargos · '+provaQtd(n)+'</small></span></summary>'+ps.map(p=>cartao(p,p.cargo,provaQtd(p.itens.length)+' · '+anos(p))).join('')+'</details>').join('')+'</div>'+
   (visiveis.length<grupos.length?'<button id="pvTodos">Mostrar os '+grupos.length+' órgãos</button>':''):'')
  el('pvAchou').textContent=!termos.length?'':lista.length?lista.length+(lista.length===1?' prova encontrada':' provas encontradas'):'Nenhuma prova encontrada com esse nome.'
  if(el('pvTodos'))el('pvTodos').onclick=()=>{
   todos=true;mostra()
   const novo=el('pvLista').querySelectorAll('.pvGrade:last-of-type>*')[8]
   ;(novo?.querySelector('summary')||novo)?.focus({preventScroll:true})
  }
 }
 el('pvTermo').oninput=mostra
 el('pvLista').onclick=e=>{const b=e.target.closest('[data-prova]');if(b)provaCurso(b.dataset.prova,destino)}
 mostra()
 el('provaCorpo').querySelector('h1').focus({preventScroll:true})
}
/* Depois da prova e da rotina vem o teste de nível, para quem ainda não o fez nem treinou esta prova. Dá para deixar para depois. */
function provaDepois(){
 const p=provaAchar(provaGuardada()?.id)
 if(p&&provaFeitas(p).size<10&&pgOferecer())pgAbrir()
 else inicio()
}
/* Nos vestibulares, o curso separa a nota de corte e o grupo do simulado. */
function provaCurso(id,destino){
 const p=provaAchar(id),fim=(objetivo,curso)=>{
  if(!provaDefinir(id,{objetivo,curso}))return void(el(el('pvErro')?'pvErro':'pvAchou').textContent='Este navegador não deixou salvar a escolha.')
  if(destino)location.hash=destino
  else if(!dgLer()?.minutos)dgRotina(provaDepois)
  else provaDepois()
 }
 if(p.tipo==='concurso')return fim('concurso')
 if(provaSoMedicina.includes(id))return fim('medicina')
 const antes=provaLer()
 el('provaCorpo').innerHTML='<button class="textlink" id="pvVoltar">← Escolher outra prova</button><h1 tabindex="-1">'+esc(p.nome)+': qual curso?</h1><p class="pvLead">As questões são as mesmas. O curso serve para o seu plano e para a nota de corte.</p><div class="pvGrade">'+
 ['medicina','administracao'].map(c=>'<button class="pvCartao" data-curso="'+c+'"><span><b>'+provaCursos[c]+'</b></span><span aria-hidden="true">→</span></button>').join('')+'</div>'+
 '<form id="pvOutro"><label class="pvBusca">Outro curso<input id="pvCurso" maxlength="80" autocomplete="off" placeholder="Ex. Direito" value="'+esc(antes?.objetivo==='outro'?antes.curso:'')+'"></label><button class="primary">Continuar</button></form><p id="pvErro" role="alert"></p>'
 el('pvVoltar').onclick=()=>escolherProva(destino)
 for(const b of el('provaCorpo').querySelectorAll('[data-curso]'))b.onclick=()=>fim(b.dataset.curso)
 el('pvOutro').onsubmit=e=>{e.preventDefault();const c=field('pvCurso').trim();if(c)fim('outro',c);else{el('pvErro').textContent='Escreva o curso que você quer fazer.';el('pvCurso').focus()}}
 window.scrollTo(0,0);el('provaCorpo').querySelector('h1').focus({preventScroll:true})
}
/* Respostas já dadas, em qualquer treino do site. Valor: 1 acertou, 0 errou. */
function provaFeitas(p){
 const r=new Map()
 if(p.tipo==='vestibular'){
  const s=vState()
  for(const [id,x] of Object.entries(s.legacy))r.set(id,x.ok)
  for(const e of s.events)r.set(e.id,e.ok)
 }else for(const k of ['livre',...(p.trilha!=null?[p.trilha]:[])])for(const [id,x] of Object.entries(readSaved(k).q||{}))r.set(id,x.streak===0?0:1)
 return new Map(p.itens.filter(x=>r.has(x.id)).map(x=>[x.id,r.get(x.id)]))
}
function minhaProva(){
 const v=provaGuardada()
 if(!v)return escolherProva()
 const p=provaAchar(v.id),feitas=provaFeitas(p),certas=[...feitas.values()].filter(Boolean).length,erradas=p.itens.filter(x=>feitas.get(x.id)===0)
 const curso=v.objetivo==='outro'?v.curso:v.objetivo==='concurso'?'':provaCursos[v.objetivo],temas=new Map()
 for(const x of p.itens){if(!temas.has(x.tema))temas.set(x.tema,{nome:x.temaNome,itens:[]});temas.get(x.tema).itens.push(x)}
 const materias=[...temas.values()].sort((a,b)=>b.itens.length-a.itens.length)
 const contas=itens=>provaQtd(itens.length)+' · '+num(itens.filter(x=>feitas.has(x.id)).length)+' feitas'
 provaAbrir(false,p.nome)
 el('provaCorpo').innerHTML='<section class="pvTopo"><b class="tag">MINHA PROVA</b><h1 tabindex="-1">'+esc(p.nome)+'</h1><p>'+(curso?esc(curso)+' · ':'')+provaQtd(p.itens.length)+' de '+p.cadernos.length+(p.cadernos.length===1?' prova anterior':' provas anteriores')+'</p>'+
 '<progress max="'+p.itens.length+'" value="'+feitas.size+'" aria-label="Questões respondidas"></progress><p class="pvConta">'+num(feitas.size)+' de '+num(p.itens.length)+' respondidas'+(feitas.size?' · '+Math.round(100*certas/feitas.size)+'% de acertos':'')+'</p>'+
 '<div class="pvAcoes"><button class="bright" id="pvIr">'+(feitas.size?'Continuar questões':'Começar as questões')+' →</button><button id="pvErros"'+(erradas.length?'':' hidden')+'>Refazer '+(erradas.length===1?'a que errei':'as '+num(erradas.length)+' que errei')+'</button><button id="pvTrocar">Trocar de prova</button></div></section>'+
 '<button id="pvGratis" onclick="pgFaixaIr()">'+pgFaixaTexto()+'</button>'+
 '<button id="pvPlano" onclick="diagnostico()">'+el('dgFaixa').innerHTML+'</button>'+smFaixa()+
 (materias.length>1?'<h2>Por matéria</h2><div class="pvGrade" id="pvMaterias"></div>':'')+
 '<h2>Por prova</h2><div class="pvGrade" id="pvCadernos"></div>'
 el('pvIr').onclick=()=>provaTreinar(p,p.itens)
 el('pvErros').onclick=()=>provaTreinar(p,erradas,'Questões que errei')
 el('pvTrocar').onclick=()=>escolherProva()
 const linhas=(onde,lista,nome,treino)=>{
  if(!el(onde))return
  const mostra=n=>{
   el(onde).innerHTML=lista.slice(0,n).map((c,i)=>'<button class="pvCartao" data-i="'+i+'"><span><b>'+esc(nome(c))+'</b><small>'+contas(c.itens)+'</small></span><span aria-hidden="true">→</span></button>').join('')+(lista.length>n?'<button class="pvMais">Mostrar mais '+(lista.length-n)+'</button>':'')
   for(const b of el(onde).querySelectorAll('[data-i]'))b.onclick=()=>{const c=lista[b.dataset.i];provaTreinar(p,c.itens,nome(c),treino)}
   const mais=el(onde).querySelector('.pvMais');if(mais)mais.onclick=()=>{mostra(Infinity);el(onde).children[n].focus({preventScroll:true})}
  }
  mostra(lista.length>9?8:9)
 }
 linhas('pvMaterias',materias,m=>m.nome)
 linhas('pvCadernos',p.cadernos,c=>c.ano+' · '+c.nome,'caderno')
 el('provaCorpo').querySelector('h1').focus({preventScroll:true})
}
/* Primeiro as que faltam, depois as erradas. No caderno, a rodada é a prova toda; nos outros treinos, 10 questões por vez. */
function provaTreinar(p,itens,titulo='Minha prova',modo=''){
 if(p.tipo==='concurso'){
  const ids=itens.map(x=>x.id)
  if(p.trilha!=null&&itens===p.itens)start(p.trilha);else start(6,ids)
  el('where').textContent=p.nome+(titulo==='Minha prova'?'':' · '+titulo)
  el('goBack').textContent='← Minha prova';el('goBack').onclick=()=>minhaProva()
  return
 }
 const v=provaGuardada(),feitas=provaFeitas(p),grau=x=>!feitas.has(x.id)?0:feitas.get(x.id)?2:1
 const pos=new Map(p.cadernos.flatMap(c=>c.itens).map((x,i)=>[x.id,i]))
 const ordem=[...itens].sort((a,b)=>grau(a)-grau(b)||pos.get(a.id)-pos.get(b.id)),lista=modo==='caderno'?ordem:ordem.slice(0,provaRodada)
 const doItem=x=>x.areas.includes(v?.objetivo)?v.objetivo:x.areas[0]
 examArea=doItem(lista[0]);vRead()
 route('vest')
 el('vest').dataset.area=examArea;el('vest').dataset.prova=p.id;el('vestTitle').textContent=p.nome;el('vestLead').textContent=''
 el('vBooks').hidden=true;el('vTopics').hidden=false
 if(location.protocol!=='file:')history.replaceState(null,'',location.pathname+location.search+'#minha-prova')
 for(const a of el('areaMenu').querySelectorAll('a'))a.toggleAttribute('aria-current',false)
 el('areaMenu').querySelector('[href="#minha-prova"]').setAttribute('aria-current','page')
 document.title='Arcos Lab · '+p.nome
 vSession={l:{id:'minha-prova',title:p.nome+(titulo==='Minha prova'?'':' · '+titulo)},items:lista.map(x=>({...x.q,area:doItem(x)})),at:0,hits:0,graded:false}
 vQuestion()
}
