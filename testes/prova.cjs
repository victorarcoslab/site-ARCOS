/* Percorre a escolha da prova e a tela da prova escolhida nas quatro larguras.
   Uso: node publicar.cjs && node testes/prova.cjs [pasta-das-capturas] */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert')
const {chromium}=require('playwright')
const {raiz}=require('../ferramentas/catalogo.cjs')
const publico=path.join(raiz,'public'),capturas=process.argv[2]
const tipos={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webp':'image/webp'}
const servidor=http.createServer((q,r)=>{
 const f=path.join(publico,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'))
 if(!f.startsWith(publico+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.writeHead(404).end()
 r.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f))
})
let passou=0
const ok=(v,nome)=>{assert.ok(v,nome);passou++}
;(async()=>{
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+servidor.address().port,nav=await chromium.launch()
 const nova=async w=>{
  const ctx=await nav.newContext({viewport:{width:w,height:w<700?800:900},deviceScaleFactor:2,hasTouch:w<700}),pg=await ctx.newPage()
  pg.setDefaultTimeout(8000);pg.erros=[];pg.on('pageerror',e=>pg.erros.push(e.message))
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
  pg.abre=async h=>{await pg.goto('about:blank');await pg.goto(base+'/'+h);await pg.waitForFunction(()=>typeof booting!=='undefined'&&!booting)}
  pg.titulo=t=>pg.waitForFunction(t=>!el('prova').hidden&&document.querySelector('#provaCorpo h1')?.textContent===t,t)
  pg.entrada=t=>pg.waitForFunction(t=>[...document.querySelectorAll('#dgCorpo h1,#pgCorpo h1')].some(h=>h.offsetParent&&h.textContent===t),t)
  pg.hash=()=>pg.evaluate(()=>location.hash)
  pg.foto=async n=>{
   ok(await pg.evaluate(()=>[...document.querySelectorAll(':is(#prova,#dgCorpo,#pgCorpo) :is(h1,h2,b,p,small,label,button,summary)')].filter(x=>x.offsetParent).every(x=>{
    let f=x;while(f&&getComputedStyle(f).backgroundColor==='rgba(0, 0, 0, 0)')f=f.parentElement
    const l=c=>{const [r,g,b]=c.match(/[\d.]+/g).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
    const [a,b]=[l(getComputedStyle(x).color),l(getComputedStyle(f||document.body).backgroundColor)].sort((p,q)=>q-p)
    return (a+.05)/(b+.05)>=4.5
   })),w+' contraste: '+n)
   ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),w+' sem rolagem horizontal: '+n)
   if(capturas){fs.mkdirSync(capturas,{recursive:true});await pg.screenshot({path:path.join(capturas,n+'-'+w+'.png')})}
  }
  return pg
 }
 const pergunta='Em qual prova você quer passar?'
 const percurso=async w=>{
  const pg=await nova(w)
  await pg.abre('');await pg.titulo(pergunta);ok(await pg.hash()==='#escolher-prova','primeira tela');await pg.foto('escolha')
  ok(await pg.evaluate(()=>arcosProva.ler()===null),'nada escolhido ainda')
  // Busca sem acento, por órgão e por cargo.
  await pg.fill('#pvTermo','enfermeiro');ok(await pg.evaluate(()=>[...document.querySelectorAll('#pvLista [data-prova]')].every(x=>/enfermeiro/.test(x.dataset.prova)))&&await pg.locator('#pvLista [data-prova]').count()>1,'busca por cargo');await pg.foto('busca')
  await pg.fill('#pvTermo','xyzw');ok((await pg.textContent('#pvAchou')).startsWith('Nenhuma'),'busca vazia')
  await pg.fill('#pvTermo','');await pg.click('#pvTodos');ok(await pg.locator('#pvTodos').count()===0,'mostra todos os órgãos')
  // Vestibular: pergunta o curso e abre a tela da prova.
  await pg.click('[data-prova=fuvest]');await pg.titulo('FUVEST (USP): qual curso?');await pg.foto('curso')
  await pg.click('#pvOutro button');ok((await pg.textContent('#pvErro')).includes('Escreva o curso'),'exige o nome do curso')
  await pg.evaluate(()=>addEventListener('arcos-prova',e=>window.avisou=e.detail.codigo))
  await pg.click('[data-curso=medicina]')
  // Entrada: rotina, teste de nível e plano, nessa ordem.
  await pg.entrada('Quando você pode estudar?');await pg.click('#dgForm button.primary');ok((await pg.textContent('#dgErro')).includes('horário'),'exige um horário');await pg.foto('rotina')
  await pg.check('[name=horarios][value=noite]');await pg.click('#dgForm button.primary');ok((await pg.textContent('#dgErro')).includes('horas'),'exige as horas por dia')
  await pg.check('[name=minutos][value="120"]');await pg.check('[name=dias][value="5"]');await pg.click('#dgForm button.primary')
  await pg.entrada('FUVEST (USP)');ok((await pg.textContent('#pgCorpo')).includes('teste de nível'),'oferece o teste de nível');await pg.foto('nivel')
  ok(await pg.evaluate(()=>{const d=dgLer();return d.minutos===120&&d.dias===5&&d.horarios.join()==='noite'&&d.basico}),'rotina salva')
  await pg.evaluate(()=>{diagnostico()});await pg.entrada('Medicina');ok((await pg.textContent('#dgCorpo')).includes('à noite, das 18h às 22h'),'plano mostra os horários');await pg.foto('plano')
  await pg.click('#dgMais');await pg.entrada('Onde você tem mais dificuldade?')
  await pg.evaluate(()=>pgAbrir());await pg.click('#pgDepois');await pg.titulo('FUVEST (USP)');await pg.foto('minha-prova')
  ok(await pg.evaluate(()=>avisou)==='fuvest-medicina','avisa a mudança')
  assert.deepEqual(await pg.evaluate(()=>arcosProva.ler()),{id:'fuvest',codigo:'fuvest-medicina',tipo:'vestibular',nome:'FUVEST (USP)',objetivo:'medicina',curso:'',alvos:['FUVEST (USP)']})
  await pg.click('#pvIr');await pg.waitForSelector('#vTopics .qOpcao')
  ok(await pg.evaluate(()=>vSession.items.length===10&&vSession.items.every(q=>vHasText(q)&&/FUVEST/.test(q.paper.instituicao))),'rodada só com a prova escolhida')
  if(capturas)await pg.foto('questao')
  ok(await pg.isHidden('#vModes')&&await pg.locator('#areaMenu a[aria-current=page]').textContent()==='Minha prova','continua dentro da prova escolhida')
  await pg.check('.qOpcao input >> nth=0');await pg.click('.qEnviar');await pg.waitForSelector('#vContinue:not([hidden])')
  const feita=await pg.evaluate(()=>vSession.items[0].id)
  // Recarregar volta para a prova, sem perguntar de novo.
  await pg.abre('');await pg.titulo('FUVEST (USP)');ok((await pg.textContent('.pvConta')).startsWith('1 de '),'conta a respondida')
  await pg.click('#pvIr');await pg.waitForSelector('#vTopics .qOpcao');ok(await pg.evaluate(f=>vSession.items.every(q=>q.id!==f),feita),'segue pelas que faltam')
  await pg.evaluate(()=>{vSession.at=vSession.items.length-1;vSession.graded=true;vNext()});await pg.click('#vTopics >> text=Continuar questões');await pg.waitForSelector('#vTopics .qOpcao');ok(await pg.evaluate(()=>vSession.at===0),'nova rodada')
  await pg.click('#vTopics >> text=← Minha prova');await pg.titulo('FUVEST (USP)')
  await pg.click('#pvMaterias [data-i="0"]');await pg.waitForSelector('#vTopics .qOpcao')
  await pg.abre('');await pg.click('#pvCadernos [data-i="0"]');await pg.waitForSelector('#vTopics .qOpcao');ok(await pg.evaluate(()=>new Set(vSession.items.map(q=>q.index)).size===1&&vSession.items.length>10),'caderno inteiro')
  // Áreas continuam acessíveis.
  await pg.click('#areaMenu a[href="#medicina"]');await pg.waitForFunction(()=>!el('vest').hidden&&!el('vest').dataset.prova&&location.hash==='#medicina');ok(await pg.isVisible('#vModes'),'área de vestibular completa')
  await pg.click('#areaMenu a[href="#concursos"]');await pg.waitForFunction(()=>!el('welcome').hidden);await pg.abre(await pg.hash());ok(await pg.isVisible('#welcome'),'concursos sobrevive ao recarregar')
  await pg.click('header >> text=Início');await pg.titulo('FUVEST (USP)')
  // Concurso do catálogo.
  await pg.click('#pvTrocar');await pg.titulo(pergunta);await pg.fill('#pvTermo','tj-sp');await pg.click('[data-prova=caderno-tj-sp-escrevente-tecnico-judiciario]');await pg.entrada('TJ-SP · Escrevente Técnico Judiciário');ok(true,'outra prova não repete a rotina');await pg.click('#pgDepois');await pg.titulo('TJ-SP · Escrevente Técnico Judiciário');await pg.foto('concurso')
  await pg.click('#pvIr');await pg.waitForSelector('#study .qOpcao');ok(await pg.evaluate(()=>exam[4].length>50&&exam[4].every(hasText)),'treino do concurso')
  await pg.check('#study .qOpcao input >> nth=0');await pg.click('#study .qEnviar');await pg.click('#goBack');await pg.titulo('TJ-SP · Escrevente Técnico Judiciário');ok((await pg.textContent('.pvConta')).startsWith('1 de '),'conta a de concurso')
  // Edital acompanhado pelo site.
  await pg.click('#pvTrocar');await pg.click('[data-prova=concurso-2]');await pg.entrada('CDHU · Arquiteto I');await pg.click('#pgDepois');await pg.click('#pvIr');await pg.waitForFunction(()=>!el('study').hidden&&track===2);await pg.click('#goBack');await pg.titulo('CDHU · Arquiteto I')
  // Volta para a tela que pediu a escolha.
  await pg.evaluate(()=>{profileStore.setItem(dgChave,'null');arcosProva.mudar('diagnostico')});await pg.titulo(pergunta);await pg.click('[data-prova=puc-campinas]');await pg.waitForFunction(()=>!el('diagnostico').hidden)
  ok(await pg.evaluate(()=>arcosProva.ler().codigo)==='puc-campinas-medicina','prova só de Medicina não pergunta o curso')
  // Diagnóstico parte da prova escolhida e a mantém.
  await pg.click('#dgIr');await pg.waitForSelector('[name=alvos]');ok(await pg.isChecked('[name=alvos][value="PUC-Campinas"]'),'diagnóstico já traz a prova')
  await pg.uncheck('[name=alvos][value="PUC-Campinas"]');await pg.check('[name=alvos][value=Unicamp]');await pg.click('#dgForm button.primary');await pg.waitForSelector('[name=minutos]')
  ok(await pg.evaluate(()=>arcosProva.ler().codigo)==='unicamp-medicina','trocar no diagnóstico troca a escolha')
  await pg.evaluate(()=>arcosProva.definir('concurso-4'));ok(await pg.evaluate(()=>dgLer().objetivo==='concurso'&&dgLer().alvos[0]==='4'),'trocar a escolha troca o diagnóstico')
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 const dados=async()=>{
  const pg=await nova(390);await pg.abre('')
  const r=await pg.evaluate(()=>{
   const l=arcosProva.lista(),q=l.map(p=>arcosProva.questoes(p.id))
   return {n:l.length,ids:new Set(l.map(p=>p.id)).size,todas:q.every((x,i)=>x.length===l[i].questoes&&x.length>0),texto:q.flat().every(x=>ArcosQuestao.tem(x.lote,x.n)||x.tema==='ing'),semRepetir:q.every(x=>new Set(x.map(y=>y.id)).size===x.length),vest:l.filter(p=>p.tipo==='vestibular').map(p=>[p.id,p.questoes]),invalida:arcosProva.definir('nao-existe'),nulo:arcosProva.ler()}
  })
  console.log(r.n+' provas para escolher. Vestibulares:',JSON.stringify(r.vest))
  ok(r.ids===r.n,'códigos únicos');ok(r.todas,'toda prova tem questão');ok(r.texto,'só questão com texto conferido');ok(r.semRepetir,'sem repetição na prova');ok(r.invalida===false&&r.nulo===null,'código desconhecido não grava')
  await pg.evaluate(()=>localStorage.setItem('arcosProva','{"versao":1,"id":"sumiu","objetivo":"medicina"}'));await pg.abre('');await pg.titulo(pergunta);ok(true,'prova que saiu do catálogo volta à escolha')
  await pg.evaluate(()=>{provaDefinir('enem',{objetivo:'outro',curso:'<b>Direito</b>'});minhaProva()});ok(await pg.locator('.pvTopo p b').count()===0,'texto digitado não vira código')
  // Visitante que cria a conta mantém a prova, e ela passa a ser gravada no perfil da conta.
  ok(await pg.evaluate(()=>{account={id:'teste',user:'teste',values:{}};try{inicio();return el('provaCorpo').querySelector('h1').textContent==='ENEM'&&JSON.parse(profileStore.getItem('arcosProva')).curso==='<b>Direito</b>'}finally{account=null}}),'escolha do visitante segue para a conta')
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 await Promise.all([...[360,390,768,1440].map(percurso),dados()])
 await nav.close();servidor.close();console.log(passou+' verificações da escolha da prova OK')
})().catch(e=>{console.error(e);process.exit(1)})
