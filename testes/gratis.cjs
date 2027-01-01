/* Percorre a prova diagnóstica de 10 questões, as 5 do dia e o limite do plano gratuito.
   Uso: npm run build && node testes/gratis.cjs [pasta-das-capturas] */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert')
const {chromium}=require('playwright')
const {raiz}=require('../ferramentas/catalogo.cjs')
const publico=path.join(raiz,'public'),capturas=process.argv[2]
const tipos={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.css':'text/css'}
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
  pg.setDefaultTimeout(20000);pg.erros=[];pg.on('pageerror',e=>pg.erros.push(e.message));pg.on('dialog',d=>d.accept())
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
  pg.abre=async h=>{await pg.goto('about:blank');await pg.goto(base+'/'+h);await pg.waitForFunction(()=>typeof booting!=='undefined'&&!booting)}
  pg.escolhe=(id,objetivo,curso)=>pg.evaluate(([id,o])=>{if(!arcosProva.definir(id,o))throw Error('Prova ausente: '+id)},[id,{objetivo,curso}])
  pg.titulo=t=>pg.waitForFunction(t=>document.querySelector('#pgCorpo h1')?.textContent===t,t)
  pg.foto=async n=>{
   ok(await pg.evaluate(()=>[...document.querySelectorAll('#gratis :is(h1,h2,b,p,small,legend,button,summary),#pgFaixa :is(b,small)')].filter(x=>x.checkVisibility()&&x.textContent.trim()&&!x.closest('.pgOculto,:disabled')).every(x=>{
    let f=x;while(f&&getComputedStyle(f).backgroundColor==='rgba(0, 0, 0, 0)')f=f.parentElement
    const l=c=>{const [r,g,b]=c.match(/[\d.]+/g).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
    const [a,b]=[l(getComputedStyle(x).color),l(getComputedStyle(f).backgroundColor)].sort((p,q)=>q-p)
    if((a+.05)/(b+.05)<4.5){console.log(x.outerHTML);window.semContraste=x.outerHTML}
    return (a+.05)/(b+.05)>=4.5
   })),w+' contraste: '+n+' '+await pg.evaluate(()=>window.semContraste))
   ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),w+' sem rolagem horizontal: '+n)
   if(capturas){fs.mkdirSync(capturas,{recursive:true});await pg.screenshot({path:path.join(capturas,n+'-'+w+'.png'),fullPage:true})}
  }
  /* Responde certo, errado ou “Não sei”, conforme a letra do plano: c, e ou n. */
  pg.responde=async(k,modo)=>{
   await pg.titulo('Questão '+(k+1)+' de 10');await pg.waitForSelector('#pgQuestao .qOpcao')
   if(modo==='n')return pg.click('#pgNaoSei')
   const gab=await pg.evaluate(k=>pgGabarito(pgResolver(pg.itens[k])),k)
   const letras=await pg.$$eval('#pgQuestao input',x=>x.map(i=>i.value))
   await pg.check('#pgQuestao input[value="'+(modo==='c'?gab:letras.find(l=>l!==gab))+'"]');await pg.click('#pgQuestao .qEnviar')
  }
  pg.faz=async plano=>{for(let k=0;k<10;k++)await pg.responde(k,plano[k])}
  return pg
 }
 const percurso=async w=>{
  const pg=await nova(w)
  // Sem prova escolhida, leva à escolha.
  await pg.abre('#prova-gratis');await pg.titulo('Veja como você está hoje');await pg.foto('sem-prova')
  await pg.click('#pgMudar');await pg.click('[data-prova=fuvest]');await pg.click('[data-curso=medicina]');await pg.titulo('FUVEST (USP)');ok(await pg.evaluate(()=>location.hash==='#prova-gratis'),'volta à prova diagnóstica depois de escolher');await pg.abre('');await pg.foto('minha-prova');await pg.click('#pvGratis');await pg.titulo('FUVEST (USP)');await pg.foto('inicio')
  await pg.click('#pgIr');await pg.responde(0,'c');await pg.responde(1,'e');await pg.foto('questao')
  const sorteio=await pg.evaluate(()=>pg.itens.map(i=>i.id))
  ok(new Set(sorteio).size===10,'dez questões diferentes')
  ok(!(await pg.textContent('#pgCorpo')).includes('Gabarito'),'sem correção durante a prova')
  // Parar e continuar mantém o sorteio e as respostas.
  await pg.responde(2,'n');await pg.titulo('Questão 4 de 10');await pg.click('#pgParar');ok((await pg.textContent('#pvGratis')).includes('3 de 10 respondidas'),'faixa mostra andamento')
  await pg.abre('#prova-gratis');await pg.click('#pgIr')
  for(const [k,m] of [[3,'c'],[4,'c'],[5,'e'],[6,'c'],[7,'c'],[8,'c'],[9,'c']])await pg.responde(k,m)
  await pg.titulo('Você acertou 7 de 10');await pg.foto('resultado')
  ok(await pg.evaluate(s=>JSON.stringify(pg.itens.map(i=>i.id))===JSON.stringify(s),sorteio),'mesmo sorteio até o fim')
  const t=await pg.textContent('#pgCorpo')
  ok(!/premium|39,90/i.test(t)&&t.includes('são gratuitas'),'não vende o que não existe')
  // O total anunciado é o número real de questões completas da matéria.
  const total=await pg.evaluate(()=>{
   const g=pgFoco(pg)[0],ids=new Set()
   for(const a of Object.keys(examAreas)){examArea=a;for(const l of vIndex())if(dgMaterias[g.id][2].split(' ').includes(l.id))for(const q of l.items)if(ArcosQuestao.tem('v'+q.index,q.n))ids.add(q.id)}
   return {nome:g.nome,n:ids.size}
  })
  ok(t.includes('Nossa base tem '+total.n.toLocaleString('pt-BR')+' questões sobre este assunto'),'total real de '+total.nome+': '+total.n)
  ok(await pg.evaluate(()=>vState().events.length===9&&vState().events.every(e=>e.pd===1)),'nove respostas no histórico, a pulada não')
  // Correção
  await pg.click('.pgCorrecao >> nth=1 >> summary');await pg.waitForSelector('.pgCorrecao .certa .qSelo');ok(await pg.locator('.pgCorrecao .errada .qSelo').count()===1,'correção mostra a resposta errada')
  await pg.click('.pgCorrecao >> nth=2 >> summary');await pg.waitForFunction(()=>document.querySelectorAll('.pgCorrecao .qOpcao.certa').length===2);await pg.foto('correcao')
  // Treino do assunto fraco
  await pg.click('[data-treinar]');await pg.waitForSelector('#vTopics .qOpcao');ok(await pg.evaluate(()=>vSession.items.length>0&&vSession.items.every(q=>/FUVEST/.test(q.paper.instituicao))),'treino do assunto, da mesma prova')
  // Cinco do dia
  await pg.abre('#medicina');await pg.foto('faixa');ok((await pg.textContent('#pgFaixa')).includes('Suas 5 questões de hoje'),'faixa das 5 do dia');await pg.click('#pgFaixa');await pg.waitForSelector('#vTopics .qOpcao')
  const dia=await pg.evaluate(()=>vSession.items.map(q=>q.id));ok(dia.length===5&&dia.every(id=>!sorteio.includes(id)),'cinco questões ainda não vistas')
  for(let k=0;k<2;k++){await pg.waitForSelector('#vTopics .qOpcao');await pg.check('#vTopics .qOpcao input >> nth=0');await pg.click('#vTopics .qEnviar');await pg.click('#vContinue')}
  await pg.abre('#prova-gratis');ok((await pg.textContent('.pgDia')).includes('2 de 5 feitas'),'conta as feitas hoje')
  await pg.click('#pgHoje');await pg.waitForSelector('#vTopics .qOpcao');ok(await pg.evaluate(d=>JSON.stringify(vSession.items.map(q=>q.id))===JSON.stringify(d.slice(2)),dia),'mesma seleção o dia todo')
  // Limite: desligado por padrão e, ligado, só para quem não é Premium.
  ok(await pg.evaluate(()=>arcosGratis.restantes()===Infinity),'limite desligado')
  ok(await pg.evaluate(()=>{pgConfig.limiteAtivo=true;return arcosGratis.restantes()===Infinity}),'sem Premium à venda, não limita')
  ok(await pg.evaluate(()=>{window.arcosPremium={disponivel:true,ativo:()=>false,abrir(){window.abriu=1}};return arcosGratis.restantes()===3}),'diagnóstica fora da conta: faltam 3')
  for(let k=0;k<3;k++){await pg.waitForSelector('#vTopics .qOpcao');await pg.check('#vTopics .qOpcao input >> nth=0');await pg.click('#vTopics .qEnviar');if(k<2)await pg.click('#vContinue')}
  await pg.evaluate(()=>{vGo('temas');vStart('bio')});await pg.waitForSelector('#vTopics .pgAviso');ok((await pg.textContent('.pgAviso')).includes('Você já fez suas 5'),'aviso do limite')
  if(capturas)await pg.screenshot({path:path.join(capturas,'limite-'+w+'.png')})
  await pg.evaluate(()=>start(0));await pg.waitForSelector('#nativa .pgAviso');ok(true,'limite nos concursos')
  await pg.click('#nativa .primary');ok(await pg.evaluate(()=>window.abriu===1),'abre o Premium')
  ok(await pg.evaluate(()=>{arcosPremium.ativo=()=>true;return arcosGratis.restantes()===Infinity}),'assinante sem limite')
  await pg.evaluate(()=>{arcosPremium.ativo=()=>false;pgAbrir()});await pg.waitForSelector('#pgPremium');await pg.foto('resultado-premium')
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 const demais=async()=>{
  const pg=await nova(390)
  const zera=async(...c)=>{await pg.abre('');await pg.evaluate(()=>localStorage.clear());await pg.escolhe(...c);await pg.abre('#prova-gratis')}
  for(const c of ['concurso-2','caderno-tj-sp-escrevente-tecnico-judiciario']){
   await zera(c);await pg.click('#pgIr');await pg.faz('ccceeecccn')
   await pg.titulo('Você acertou 6 de 10');await pg.foto('resultado-'+c)
   ok(await pg.evaluate(()=>{const l=readSaved('livre');return l.log.length===9&&l.log.every(e=>e.pd===1)&&Object.values(l.q).filter(x=>x.a===1).length===6}),c+': histórico')
   ok(await pg.evaluate(()=>{const g=pgFoco(pg)[0],n=all.filter(id=>hasText(id)&&!ArcosQuestao.repetida(id)&&pgAssunto(bank[id]).id===g.id).length;return document.querySelector('.pgLinha small').textContent.includes(n.toLocaleString('pt-BR')+(n===1?' questão':' questões'))}),c+': total real')
   await pg.click('.pgCorrecao >> nth=3 >> summary');await pg.waitForSelector('.pgCorrecao .errada .qSelo')
   await pg.click('#pgTreinar');await pg.waitForSelector('#nativa .qOpcao');ok(await pg.evaluate(()=>exam[4].length>0&&exam[4].every(hasText)),c+': treino')
   await pg.check('#nativa .qOpcao input >> nth=0');await pg.click('#nativa .qEnviar');ok(await pg.evaluate(()=>readSaved('livre').log.length===10),c+': treino depois da prova preserva o histórico')
   await pg.evaluate(()=>pgAbrirHoje());await pg.waitForSelector('#nativa .qOpcao');ok(await pg.evaluate(()=>exam[4].length===5),c+': cinco do dia')
  }
  // Repetir a prova compara com a anterior.
  await pg.abre('#prova-gratis');await pg.click('#pgOutra');await pg.faz('cccccccccc');await pg.titulo('Você acertou 10 de 10');ok((await pg.textContent('.pgTopo')).includes('Na anterior, 6 de 10'),'compara com a anterior');await pg.foto('tudo-certo')
  // Mudar de prova mantém o resultado antigo à mão.
  await pg.escolhe('fuvest','medicina');await pg.abre('#prova-gratis');await pg.titulo('FUVEST (USP)');await pg.click('#pgAntigo');await pg.titulo('Você acertou 10 de 10')
  await zera('concurso-2');await pg.evaluate(()=>{const q=arcosProva.questoes;arcosProva.questoes=()=>q().slice(0,9);pgAbrir()});ok((await pg.textContent('#pgCorpo')).includes('Ainda não temos 10'),'prova com poucas questões')
  await zera('fuvest','outro','Direito');await pg.click('#pgIr');await pg.faz('eeeeeeeeee');await pg.titulo('Você acertou 0 de 10');ok(await pg.evaluate(()=>vState().events.length===10),'outro curso')
  await pg.click('#pgTreinar');await pg.waitForSelector('#vTopics .qOpcao')
  // Espanhol no ENEM
  await zera('enem','administracao');await pg.check('[name=pgLingua][value=espanhol]');await pg.foto('idioma');await pg.click('#pgIr');await pg.faz('cccccccccc');await pg.titulo('Você acertou 10 de 10')
  ok(await pg.evaluate(()=>pg.lingua==='espanhol'&&vState().events.every(e=>e.ok===1)),'gabarito do idioma escolhido')
  // E-mail desligado; ligado, só com conta e uma vez.
  ok(await pg.evaluate(()=>document.getElementById('pgEmail').textContent===''),'e-mail desligado não aparece')
  ok(await pg.evaluate(async()=>{
   pgConfig.emailAtivo=true;pgMostrarEmail();const visitante=el('pgEmail').textContent.includes('Entre na sua conta')
   const pedidos=[];accountCall=async(a,d)=>{pedidos.push([a,d]);return {sent:true}}
   account={id:'x',values:{},user:'x'};await pgEnviar();await pgEnviar();account=null
   return visitante&&pedidos.length===1&&pedidos[0][0]==='resultado'&&pedidos[0][1].assuntos.reduce((s,a)=>s+a.total,0)===10&&!JSON.stringify(pedidos).includes('@')
  }),'envio único, sem endereço no pedido')
  assert.deepEqual(pg.erros,[])
  // Falha de rede no meio da prova.
  await zera('fuvest','medicina');await pg.route('**/questoes/v*.json',r=>r.abort());await pg.click('#pgIr');await pg.waitForSelector('#pgQuestao [role=alert]');await pg.unroute('**/questoes/v*.json');await pg.click('#pgQuestao button');await pg.waitForSelector('#pgQuestao .qOpcao');ok(true,'tenta de novo')
 }
 await Promise.all([...[360,390,768,1440].map(percurso),demais()])
 await nav.close();servidor.close();console.log(passou+' verificações da prova diagnóstica OK')
})().catch(e=>{console.error(e);process.exit(1)})
