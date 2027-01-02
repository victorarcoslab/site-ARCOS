/* Plano gratuito: prova diagnóstica de 10 questões reais e 5 questões por dia, sempre da prova escolhida em prova.js.
   Resultado em profileStore, chave arcosProvaGratis. As respostas também entram no histórico comum, com pd:1. */
const pgConfig={
 questoes:10,
 porDia:5,
 limiteAtivo:false, // Liga o limite diário. Só vale quando arcosPremium.disponivel também for verdadeiro.
 emailAtivo:false   // Liga o envio do resultado. Antes, siga supabase/functions/resultado-diagnostica/LEIAME.md.
}
const pgChave='arcosProvaGratis',pgChaveDia='arcosCincoDoDia'
let pg=null,pgVez=0

/* Assuntos. Nos vestibulares, uma matéria por questão, da mais específica para a mais geral. */
const pgOrdemMaterias=['ing','lit','qui','fis','bio','mat','his','geo','soc','ling']
const pgGerais=/^conhecimentos (espec[ií]ficos|b[aá]sicos)$/i
function pgAssunto(q){
 for(const id of ['port','rac','inf','ger'])if(dgConcurso[id][1].test(q.area))return {id,nome:dgConcurso[id][0]}
 // “Conhecimentos específicos” muda de um cargo para outro, então só soma questões do mesmo caderno.
 if(pgGerais.test(q.area))return {id:clean(q.area)+' '+q.book.id,nome:/espec/i.test(q.area)?'Conhecimentos específicos do cargo':'Conhecimentos básicos'}
 if(/^(TJ-SP|IFSP)$/.test(q.area))return {id:clean(q.area),nome:'Normas internas · '+q.area}
 return {id:clean(q.area),nome:q.area}
}
function pgProva(){const p=window.arcosProva?.ler();return p?.id&&p.codigo?p:null}
const pgConcurso=p=>p.tipo==='concurso'
function pgAreas(p){return Object.hasOwn(examAreas,p.objetivo)?[p.objetivo]:Object.keys(examAreas)}

/* Banco da prova: [{id,q,area,grupo,nome}], só com texto conferido e uma vez cada questão. */
function pgBanco(p,lingua='respostas'){
 const ids=new Set(arcosProva.questoes().map(q=>q.id)),out=[]
 if(pgConcurso(p)){
  for(const id of ids)if(bank[id]&&hasText(id)&&!ArcosQuestao.repetida(id)){const a=pgAssunto(bank[id]);out.push({id,q:bank[id],grupo:a.id,nome:a.nome})}
  return out
 }
 vLang=lingua
 const vistos=new Set()
 for(const area of pgAreas(p)){
  const banco=dgVest(area)
  for(const m of pgOrdemMaterias)for(const q of banco[m])if(ids.has(q.id)&&!vistos.has(q.id)){vistos.add(q.id);out.push({id:q.id,q,area,grupo:m,nome:dgMaterias[m][0]})}
 }
 return out
}
/* Quantas questões completas o site tem sobre cada assunto, somando todas as provas do mesmo tipo ou só as de `ids`. */
function pgTotais(p,ids){
 const n={},serve=id=>!ids||ids.has(id)
 if(pgConcurso(p)){for(const id of all)if(serve(id)&&hasText(id)&&!ArcosQuestao.repetida(id)){const g=pgAssunto(bank[id]).id;n[g]=(n[g]||0)+1}return n}
 const bancos=Object.keys(examAreas).map(dgVest)
 for(const m of pgOrdemMaterias)n[m]=new Set(bancos.flatMap(b=>b[m].filter(q=>serve(q.id)&&!ArcosQuestao.repetida('v'+q.id)).map(q=>q.id))).size
 return n
}
function pgEmbaralhar(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
/* 0 nunca respondida, 1 errada na última vez, 2 certa. */
function pgGraus(p){
 if(pgConcurso(p)){const h=readSaved('livre').q||{};return i=>h[i.id]?h[i.id].streak===0?1:2:0}
 const u=new Map();for(const e of vState().events)u.set(e.id,e.ok)
 return i=>u.has(i.id)?u.get(i.id)?2:1:0
}
function pgFilas(itens,grau){
 const f=new Map()
 for(const i of pgEmbaralhar(itens.slice())){if(!f.has(i.grupo))f.set(i.grupo,[]);f.get(i.grupo).push(i)}
 for(const l of f.values())l.sort((a,b)=>grau(a)-grau(b))
 return f
}
/* Uma questão de cada assunto e o restante na proporção em que os assuntos aparecem na prova. */
function pgSortear(itens,total,grau){
 const filas=[...pgFilas(itens,grau).values()].sort((a,b)=>b.length-a.length).slice(0,total).map(f=>({f,n:1}))
 for(let k=filas.length;k<total;k++){
  const x=filas.filter(x=>x.n<x.f.length).sort((a,b)=>b.f.length/(b.n+1)-a.f.length/(a.n+1))[0]
  if(!x)break
  x.n++
 }
 return filas.flatMap(({f,n})=>f.slice(0,n))
}

/* Dados salvos */
function pgLerJson(k){try{return JSON.parse(profileStore.getItem(k))}catch{return null}}
function pgLer(){const v=pgLerJson(pgChave);return v?.versao===1&&Array.isArray(v.itens)&&v.itens.length?v:null}
/* Junta a prova diagnóstica de dois aparelhos: a iniciada por último vale; na mesma prova, a entregue vale e as respostas da aberta se somam. */
function pgUnir(a,b){
 const ler=t=>{try{const v=JSON.parse(t);if(v?.versao===1&&Array.isArray(v.itens))return v}catch{}return null}
 const x=ler(a),y=ler(b)
 if(!x||!y)return x?a:b
 if(x.id!==y.id)return x.inicio>y.inicio?a:b
 if(x.fim||y.fim)return y.fim?b:a
 const ja=new Map(x.itens.map(i=>[i.id,i]))
 return JSON.stringify({...x,...y,itens:y.itens.map(i=>({...ja.get(i.id),...i}))})
}
function pgGravar(){try{profileStore.setItem(pgChave,JSON.stringify(pg));return true}catch{return false}}
function pgAcertos(d){return d.itens.filter(i=>i.ok).length}
function pgGrupos(d){
 const m=new Map()
 for(const i of d.itens){const g=m.get(i.grupo)||{id:i.grupo,nome:i.nome,certas:0,total:0};g.total++;g.certas+=i.ok;m.set(i.grupo,g)}
 return [...m.values()]
}
function pgFoco(d){return pgGrupos(d).filter(g=>g.certas<g.total).sort((a,b)=>a.certas/a.total-b.certas/b.total||b.total-a.total)}
function pgGabarito(i){return pgConcurso(pg)?i.q.answer:i.q.paper[i.q.language?pg.lingua:'respostas'][i.q.j]}
function pgRegistrar(i,letra,ok){
 const time=Date.now()
 if(!pgConcurso(pg))return vWrite({events:[{area:i.area,id:i.id,time,lang:i.q.language?pg.lingua:'respostas',pick:letra,ok,pd:1}]})
 const root=readSaved('livre'),s=root.q[i.id]??={n:0,a:0,streak:0}
 root.log.push({i:i.id,v:1-ok,time,choice:letra,pd:1})
 s.n++;s.last=time;if(ok){s.a++;s.streak++}else s.streak=0
 s.due=day()+[1,3,7,14][Math.min(3,s.streak)]
 profileStore.setItem('arcosProvas1-livre',JSON.stringify(root))
 if(key==='arcosProvas1-livre')db=root
}

/* Limite diário. A prova diagnóstica não conta, nem as provas que a pessoa importou. */
function pgHoje(contar=()=>true){
 const hoje=day(),n=e=>!e.pd&&betaDay(e.time)===hoje
 return vState().events.filter(e=>n(e)&&contar(e.id)).length+['livre',0,1,2,3,4,5].reduce((s,k)=>s+readSaved(k).log.filter(e=>n(e)&&contar(e.i)).length,0)
}
function pgLimita(){const p=window.arcosPremium;return pgConfig.limiteAtivo&&p?.disponivel===true&&!p.ativo()}
function pgRestantes(){return pgLimita()?Math.max(0,pgConfig.porDia-pgHoje()):Infinity}
function pgBloqueado(){return pgRestantes()===0}
function pgAviso(alvo){
 alvo.innerHTML='<article class="pgCartao pgAviso"><h2>Você já fez suas '+pgConfig.porDia+' questões de hoje</h2><p>Amanhã tem mais '+pgConfig.porDia+'. Para continuar agora, conheça o Premium.</p><div class="pgAcoes"><button type="button" onclick="inicio()">Voltar ao início</button><button type="button" class="primary" onclick="arcosPremium.abrir()">Conhecer o Premium</button></div></article>'
}

/* Cinco questões do dia: três dos assuntos em que a pessoa errou na prova diagnóstica e duas dos demais. */
function pgDia(p,salvar=false){
 const salvo=pgLerJson(pgChaveDia),d=pgLer(),lingua=d?.codigo===p.codigo?d.lingua:dgLer()?.lingua||'respostas',tudo=pgBanco(p,lingua),porId=new Map(tudo.map(i=>[i.id,i]))
 let ids=salvo?.dia===day()&&salvo.codigo===p.codigo?salvo.ids.filter(id=>porId.has(id)):[]
 if(!ids.length){
  // Fora as que a pessoa acabou de ver: na prova diagnóstica ou em qualquer treino de hoje.
  const vistas=new Set(d?.codigo===p.codigo?d.itens.map(i=>i.id):[]);pgHoje(id=>vistas.add(id))
  const novas=tudo.filter(i=>!vistas.has(i.id)),banco=novas.length>=pgConfig.porDia?novas:tudo
  const foco=new Set(d?.fim&&d.codigo===p.codigo?pgFoco(d).map(g=>g.id):[]),grau=pgGraus(p)
  const a=[...pgFilas(banco.filter(i=>foco.has(i.grupo)),grau).values()],b=pgEmbaralhar([...pgFilas(banco.filter(i=>!foco.has(i.grupo)),grau).values()])
  const tres=dgAlternar(a,i=>i.id,b.length?3:pgConfig.porDia),resto=dgAlternar(b,i=>i.id,pgConfig.porDia-tres.length)
  // Assunto único ou com poucas questões: completa com o que houver na prova.
  const usados=new Set([...tres,...resto].map(i=>i.id)),extra=pgEmbaralhar(banco.filter(i=>!usados.has(i.id))).sort((x,y)=>grau(x)-grau(y))
  ids=[...tres,...resto,...extra].slice(0,pgConfig.porDia).map(i=>i.id)
  // Só fixa a seleção quando a pessoa começa, para aproveitar o resultado da prova diagnóstica.
  if(salvar)try{profileStore.setItem(pgChaveDia,JSON.stringify({dia:day(),codigo:p.codigo,ids}))}catch{}
 }
 const faltam=ids.filter(id=>!pgHoje(x=>x===id))
 return {itens:ids.map(id=>porId.get(id)),faltam:faltam.map(id=>porId.get(id)),lingua}
}
function pgAbrirHoje(){
 const p=pgProva()
 if(!p)return pgAbrir()
 const d=pgDia(p,true)
 if(!d.faltam.length)return pgAbrir()
 pgTreinar(p,d.faltam,'Suas '+pgConfig.porDia+' questões de hoje',d.lingua)
}
function pgTreinar(p,itens,titulo,lingua){
 if(!itens.length)return
 if(pgConcurso(p)){start(6,itens.map(i=>i.id));el('where').textContent=titulo+' · '+p.nome;return}
 // Mesma tela de treino de “Minha prova”, com as questões já escolhidas.
 vLang=lingua
 showExams(itens[0].area)
 el('vest').dataset.prova=p.codigo;el('vestTitle').textContent=p.nome;el('vestLead').textContent=''
 if(location.protocol!=='file:')history.replaceState(null,'',location.pathname+location.search+'#minha-prova')
 document.title='Arcos Lab · '+p.nome
 vSession={l:{id:'minha-prova',title:titulo},items:itens.map(i=>({...i.q,area:i.area})),at:0,hits:0,graded:false}
 vQuestion()
}
function pgTreinarAssuntos(p,grupos){
 const banco=pgBanco(p,pg.lingua),grau=pgGraus(p),filas=pgFilas(banco.filter(i=>grupos.includes(i.grupo)),grau)
 pgTreinar(p,dgAlternar(grupos.map(g=>filas.get(g)||[]),i=>i.id,20),grupos.length===1?banco.find(i=>i.grupo===grupos[0])?.nome||'Treino':'Assuntos para focar',pg.lingua)
}

/* Telas */
function pgAbrir(){
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 route('gratis');pgVez++
 document.title='Arcos Lab · Prova diagnóstica'
 const p=pgProva();pg=pgLer()
 if(!p)return pg?.fim?pgResultado():pgInicio(null)
 if(pg?.codigo!==p.codigo)return pgInicio(p)
 return pg.fim?pgResultado():pgInicio(p,pg)
}
function pgTela(html){
 el('pgCorpo').innerHTML=html
 window.scrollTo(0,0);el('pgCorpo').querySelector('h1')?.focus({preventScroll:true})
}
/* A prova escolhida tem questões suficientes e ainda não tem teste de nível feito. */
function pgOferecer(){
 const p=pgProva(),d=pgLer()
 return !!p&&!(d?.fim&&d.codigo===p.codigo)&&pgBanco(p,dgLer()?.lingua||'respostas').length>=pgConfig.questoes
}
function pgEscolher(){arcosProva.mudar('prova-gratis')}
function pgInicio(p,andamento){
 const banco=p?pgBanco(p,andamento?.lingua||dgLer()?.lingua||'respostas'):[],feitas=andamento?andamento.itens.filter(i=>'r' in i).length:0
 const poucas=p&&banco.length<pgConfig.questoes,idiomas=!andamento&&banco.some(i=>i.q.language)
 pgTela('<article class="pgCartao"><b class="tag">PROVA DIAGNÓSTICA GRATUITA</b><h1 tabindex="-1">'+(p?esc(p.nome):'Veja como você está hoje')+'</h1>'+
 (!p?'<p>Escolha a prova ou o concurso em que você quer passar e responda 10 questões reais. No fim, você vê quantas acertou e em quais assuntos precisa focar.</p><div class="pgAcoes"><button class="primary" id="pgMudar">Escolher minha prova</button></div>':
 poucas?'<p>Ainda não temos '+pgConfig.questoes+' questões completas desta prova. Escolha outra para fazer o diagnóstico.</p><div class="pgAcoes"><button class="primary" id="pgMudar">Escolher outra prova</button></div>':
 '<p><b>Este é o seu teste de nível.</b> São 10 questões reais, já aplicadas, dos assuntos que mais aparecem nesta prova. Você vê a correção só no fim, com os assuntos que já domina e os que precisa estudar mais.</p><p class="pgNota">Não há limite de tempo. Dá para parar e continuar depois'+(account?', em qualquer aparelho.':' neste navegador.')+'</p>'+
 (idiomas?'<fieldset class="pgIdioma"><legend>Língua estrangeira</legend>'+[['respostas','Inglês'],['espanhol','Espanhol']].map(([v,t])=>'<label><input type="radio" name="pgLingua" value="'+v+'" '+(v===(dgLer()?.lingua||'respostas')?'checked':'')+'><span>'+t+'</span></label>').join('')+'</fieldset>':'')+
 '<div class="pgAcoes"><button id="pgMudar">Mudar de prova</button><button class="primary" id="pgIr">'+(andamento?'Continuar da questão '+(feitas+1):'Começar')+'</button></div><button class="textlink" id="pgDepois">'+(andamento?'Continuar depois':'Fazer depois')+'</button>')+'</article>'+
 (p&&!poucas?pgCartaoDia(p):'')+
 (!andamento&&pg?.fim?'<button class="textlink" id="pgAntigo">Ver meu resultado de '+esc(pg.prova)+'</button>':''))
 el('pgMudar').onclick=pgEscolher
 if(el('pgDepois'))el('pgDepois').onclick=()=>inicio()
 if(el('pgAntigo'))el('pgAntigo').onclick=()=>pgResultado()
 if(el('pgIr'))el('pgIr').onclick=()=>andamento?pgQuestao():pgComecar(p,document.querySelector('[name=pgLingua]:checked')?.value||'respostas')
 pgLigarDia()
}
function pgComecar(p,lingua){
 const antes=pgLer(),itens=pgSortear(pgBanco(p,lingua),pgConfig.questoes,pgGraus(p))
 pg={versao:1,id:crypto.randomUUID(),codigo:p.codigo,tipo:p.tipo,objetivo:p.objetivo,prova:p.nome,lingua,inicio:Date.now(),fim:0,itens:itens.map(i=>({id:i.id,grupo:i.grupo,nome:i.nome})),
  ...(antes?.fim&&antes.codigo===p.codigo?{anterior:{acertos:pgAcertos(antes),total:antes.itens.length,fim:antes.fim}}:{})}
 pgGravar();pgQuestao()
}
/* Reencontra a questão no catálogo atual. */
function pgResolver(item){
 if(pgConcurso(pg))return bank[item.id]?{...item,q:bank[item.id]}:null
 vLang=pg.lingua
 for(const area of pgAreas(pg))for(const lista of Object.values(dgVest(area))){const q=lista.find(q=>q.id===item.id);if(q)return {...item,q,area}}
 return null
}
function pgBuscar(i){return pgConcurso(pg)?ArcosQuestao.buscar(i.q.book.id,i.q.n):ArcosQuestao.buscar('v'+i.q.index,i.q.n,i.q.language&&pg.lingua==='espanhol'?'es':'')}
function pgOrigem(i){const p=i.q.paper;return p?p.instituicao+' '+p.ano+' · '+p.etapa+' · Questão '+i.q.n:label(i.q)}
function pgNome(i){return a=>pgConcurso(pg)?answerName(i.q,a):a}
function pgQuestao(){
 const vez=++pgVez,k=pg.itens.findIndex(i=>!('r' in i))
 if(k<0)return pgFinalizar()
 const i=pgResolver(pg.itens[k]),total=pg.itens.length
 // A questão saiu do catálogo depois do sorteio: a prova segue sem ela.
 if(!i){pg.itens.splice(k,1);pgGravar();return pg.itens.length?pgQuestao():pgAbrir()}
 pgTela('<article class="pgCartao"><div class="spread"><small>Questão '+(k+1)+' de '+total+'</small><button type="button" class="textlink" id="pgParar">Parar e continuar depois</button></div><progress max="'+total+'" value="'+k+'" aria-label="Andamento da prova"></progress><h1 class="pgOculto" tabindex="-1">Questão '+(k+1)+' de '+total+'</h1><p class="pgNota">'+esc(pgOrigem(i))+'</p><div id="pgQuestao" data-estudo aria-busy="true"><p role="status">Carregando a questão…</p></div><button type="button" class="textlink" id="pgNaoSei" hidden>Não sei esta</button></article>')
 el('pgParar').onclick=()=>inicio()
 let respondida=false
 const responder=letra=>{
  if(respondida||vez!==pgVez)return
  respondida=true
  const ok=Number(!!letra&&letra===pgGabarito(i))
  Object.assign(pg.itens[k],{r:letra,ok})
  // O histórico guarda só o que foi marcado.
  let salvo=pgGravar()
  if(letra)try{pgRegistrar(i,letra,ok)}catch{salvo=false}
  pg.semSalvar=!salvo
  pgQuestao()
 }
 pgBuscar(i).then(dados=>{
  if(vez!==pgVez||el('gratis').hidden)return
  ArcosQuestao.montar(el('pgQuestao'),dados,{nome:pgNome(i),responder})
  el('pgQuestao').removeAttribute('aria-busy');el('pgNaoSei').hidden=false
  el('pgNaoSei').onclick=()=>responder('')
 }).catch(()=>{
  if(vez!==pgVez||el('gratis').hidden)return
  el('pgQuestao').removeAttribute('aria-busy')
  el('pgQuestao').innerHTML='<p role="alert">Não foi possível carregar esta questão. Confira sua conexão.</p><button type="button" class="primary">Tentar de novo</button>'
  el('pgQuestao').querySelector('button').onclick=pgQuestao
 })
}
function pgFinalizar(){pg.fim=Date.now();pgGravar();pgResultado();pgEnviar()}
function pgCartaoDia(p){
 const d=pgDia(p),n=d.itens.length,feitas=n-d.faltam.length
 return '<article class="pgCartao pgDia"><div><h2>Suas '+n+' questões de hoje</h2><p>'+(feitas===n?'Tudo feito por hoje. Amanhã tem mais.':feitas?feitas+' de '+n+' feitas.':'Uma seleção nova por dia, com correção na hora.')+'</p></div>'+(feitas<n?'<button type="button" id="pgHoje">'+(feitas?'Continuar':'Responder')+'</button>':'')+'</article>'
}
function pgLigarDia(){if(el('pgHoje'))el('pgHoje').onclick=pgAbrirHoje}
function pgResultado(){
 const p={codigo:pg.codigo,tipo:pg.tipo,objetivo:pg.objetivo,nome:pg.prova},total=pg.itens.length,acertos=pgAcertos(pg),grupos=pgGrupos(pg),foco=pgFoco(pg),bons=grupos.filter(g=>g.certas===g.total)
 const atual=pgProva()?.codigo===pg.codigo,totais=pgTotais(p),daProva=atual?pgTotais(p,new Set(arcosProva.questoes().map(q=>q.id))):{}
 const premium=window.arcosPremium?.disponivel===true&&!arcosPremium.ativo()
 const quantas=g=>{const n=totais[g.id]||0,m=daProva[g.id]||0;return !n?'':'Nossa base tem '+num(n)+(n===1?' questão':' questões')+' sobre este assunto'+(m&&m<n?', '+num(m)+' desta prova':'')+'.'}
 const linha=(g,treina)=>'<div class="pgLinha"><div><b>'+esc(g.nome)+'</b><small>'+g.certas+' de '+g.total+(g.total===1?' certa':' certas')+'. '+quantas(g)+'</small></div>'+(treina&&atual&&daProva[g.id]?'<button type="button" data-treinar="'+esc(g.id)+'" aria-label="Treinar '+esc(g.nome)+'">Treinar</button>':'')+'</div>'
 pgTela('<section class="pgTopo"><b class="tag">PROVA DIAGNÓSTICA</b><h1 tabindex="-1">Você acertou '+acertos+' de '+total+'</h1><p>'+esc(pg.prova)+' · '+new Date(pg.fim).toLocaleDateString('pt-BR')+(pg.anterior?' · Na anterior, '+pg.anterior.acertos+' de '+pg.anterior.total:'')+'</p><p id="pgEmail" role="status"></p></section>'+
 (pg.semSalvar?'<p class="pgAlerta" role="alert">Este navegador não deixou salvar suas respostas. O resultado some ao fechar a página.</p>':'')+
 (atual&&dgLer()?.fim?'<article class="pgCartao pgDia"><div><h2>Seu plano de estudo está pronto</h2><p>Ele usa seus horários, seu tempo por dia e este resultado.</p></div><button type="button" class="primary" id="pgPlano" onclick="diagnostico()">Ver meu plano</button></article>':'')+
 (foco.length?'<article class="pgCartao"><h2>Assuntos para focar</h2>'+foco.map(g=>linha(g,true)).join('')+'</article>':'')+
 (bons.length?'<article class="pgCartao"><h2>'+(foco.length?'Assuntos em que você foi bem':'Você acertou todos os assuntos')+'</h2>'+bons.map(g=>linha(g)).join('')+'</article>':'')+
 '<p class="pgNota">Dez questões dão uma primeira pista, não uma previsão de nota ou de aprovação.</p>'+
 '<article class="pgCartao pgChamada">'+(premium?'<h2>Treine tudo o que falta com o Premium</h2><p>Todas as questões da sua prova, sem o limite de '+pgConfig.porDia+' por dia.</p><div class="pgAcoes"><button type="button" class="bright" id="pgPremium">Conhecer o Premium</button></div>':
 '<h2>Continue de onde você errou</h2><p>Por enquanto, todas as questões do Arcos Lab estão abertas e são gratuitas.</p><div class="pgAcoes"><button type="button" class="bright" id="pgTreinar">'+(!atual?'Ver minha prova atual':foco.length?'Treinar meus pontos fracos':'Treinar mais questões')+'</button></div>')+'</article>'+
 (atual?pgCartaoDia(p):'')+
 '<article class="pgCartao"><h2>Correção</h2>'+pg.itens.map((i,k)=>'<details class="pgCorrecao" data-k="'+k+'"><summary><span>'+(k+1)+'. '+esc(i.nome)+'</span><b class="'+(i.ok?'certa':'errada')+'">'+(i.ok?'Acertou':i.r?'Errou':'Não respondeu')+'</b></summary><div></div></details>').join('')+'</article>'+
 (dgLer()?.fim?'':'<article class="pgCartao pgDia"><div><h2>Monte seu plano de estudo</h2><p>Conte sua rotina e suas notas e receba um plano para a semana.</p></div><button type="button" onclick="diagnostico()">Montar plano</button></article>')+
 '<div class="pgAcoes"><button type="button" id="pgMudar">Mudar de prova</button>'+(atual?'<button type="button" id="pgOutra">Fazer outra prova diagnóstica</button>':'')+'</div>')
 for(const b of el('pgCorpo').querySelectorAll('[data-treinar]'))b.onclick=()=>pgTreinarAssuntos(p,[b.dataset.treinar])
 if(el('pgPremium'))el('pgPremium').onclick=()=>arcosPremium.abrir()
 if(el('pgTreinar'))el('pgTreinar').onclick=()=>!atual?pgAbrir():pgTreinarAssuntos(p,(foco.length?foco:grupos).map(g=>g.id))
 if(el('pgOutra'))el('pgOutra').onclick=()=>pgComecar(p,pg.lingua)
 el('pgMudar').onclick=pgEscolher
 for(const d of el('pgCorpo').querySelectorAll('.pgCorrecao'))d.ontoggle=()=>{if(d.open)pgCorrigir(d)}
 pgLigarDia();pgMostrarEmail()
}
function pgCorrigir(d){
 const alvo=d.querySelector('div'),i=pgResolver(pg.itens[d.dataset.k])
 if(alvo.childElementCount)return
 if(!i){alvo.innerHTML='<p>Esta questão não está mais no banco.</p>';return}
 alvo.innerHTML='<p role="status">Carregando a questão…</p>'
 pgBuscar(i).then(q=>{
  const cartao=ArcosQuestao.montar(alvo,q,{nome:pgNome(i),responder(){}}),gab=pgGabarito(i),notas=hasNote(i.id)?notesById[i.id]:null
  for(const r of alvo.querySelectorAll('input'))r.checked=r.value===i.r
  const motivos=q.comentarios||(notas?Object.fromEntries(Array.from(i.q.book.letters,(l,k)=>[l,notas[k]])):i.q.paper?vestNotes(i.q,gab):null)
  cartao.corrigir(i.r,gab,motivos,q.comentarios?q.origemComentarios:notas?'Comentários de estudo elaborados com IA. A letra do gabarito vem da banca.':'Comentário editorial do Arcos Lab')
  alvo.insertAdjacentHTML('afterbegin','<p class="pgNota">'+esc(pgOrigem(i))+' · '+outLink('Conferir gabarito',i.q.paper?i.q.paper.gabarito:i.q.book.keyUrl)+'</p>')
 }).catch(()=>{alvo.innerHTML='';alvo.append('Não foi possível carregar. Feche e abra de novo.')
  d.addEventListener('toggle',()=>{alvo.textContent=''},{once:true})})
}

/* Resultado por e-mail. Só para quem entrou na conta: vai para o e-mail confirmado dela. */
function pgMostrarEmail(){
 const e=el('pgEmail')
 if(!e||!pgConfig.emailAtivo)return
 if(!account){e.innerHTML='<button type="button" class="textlink">Entre na sua conta para receber o resultado por e-mail</button>';e.firstChild.onclick=()=>accountDialog('login');return}
 if(pg.email==='enviado'){e.textContent='Enviamos uma cópia para o e-mail da sua conta.';return}
 e.innerHTML='<button type="button" class="textlink">Receber este resultado por e-mail</button>';e.firstChild.onclick=pgEnviar
}
async function pgEnviar(){
 if(!pgConfig.emailAtivo||!account||pg.email==='enviado')return
 const d=pg,totais=pgTotais(d),aviso=t=>{if(pg===d&&el('pgEmail'))el('pgEmail').textContent=t}
 aviso('Enviando para o seu e-mail…')
 try{
  await accountCall('resultado',{id:d.id,prova:d.prova,assuntos:pgGrupos(d).map(g=>({nome:g.nome,certas:g.certas,total:g.total,base:totais[g.id]||0}))})
  d.email='enviado';if(pg===d){pgGravar();pgMostrarEmail()}
 }catch(e){if(pg===d&&el('pgEmail')){pgMostrarEmail();el('pgEmail').prepend((e.message||'Não foi possível enviar agora.')+' ')}}
}

/* Faixa das telas de entrada e de “Minha prova” */
function pgFaixa(visivel){el('pgFaixa').hidden=!visivel;if(visivel)el('pgFaixa').innerHTML=pgFaixaTexto()}
function pgFaixaTexto(){
 const p=pgProva(),d=pgLer(),mesma=p&&d?.codigo===p.codigo
 const [t,s]=mesma&&d.fim?['Suas '+pgConfig.porDia+' questões de hoje',p.nome+' · Na prova diagnóstica, você acertou '+pgAcertos(d)+' de '+d.itens.length+'.']:mesma?['Continue sua prova diagnóstica',p.nome+' · '+d.itens.filter(i=>'r' in i).length+' de '+d.itens.length+' respondidas.']:['Faça uma prova diagnóstica gratuita',(p?p.nome+' · 10 questões reais':'10 questões reais da prova que você escolher')+', com resultado por assunto.']
 return '<span><b>'+esc(t)+'</b><small>'+esc(s)+'</small></span><span aria-hidden="true">→</span>'
}
/* Prova já feita: a faixa leva direto às questões do dia. */
function pgFaixaIr(){const p=pgProva(),d=pgLer();if(p&&d?.fim&&d.codigo===p.codigo)pgAbrirHoje();else pgAbrir()}
window.arcosGratis={
 abrir:pgAbrir,hoje:pgAbrirHoje,restantes:pgRestantes,
 resultado(){const d=pgLer();return d?.fim?{codigo:d.codigo,acertos:pgAcertos(d),total:d.itens.length,em:d.fim}:null}
}
