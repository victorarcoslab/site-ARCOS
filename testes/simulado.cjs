/* Percorre o simulado de sábado nas quatro larguras, com o relógio do navegador fixado.
   Uso: node publicar.cjs && node testes/simulado.cjs [pasta-das-capturas] */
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
const dados=JSON.parse(fs.readFileSync(path.join(raiz,'simulado/semanas.json'),'utf8')),semanas=Object.keys(dados.semanas).sort(),[primeira,segunda]=semanas
const as=(dia,hora)=>new Date(dia+'T'+hora+':00-03:00')
;(async()=>{
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+servidor.address().port,nav=await chromium.launch()
 const nova=async(w,quando,prova,opcoes={})=>{
  const ctx=await nav.newContext({viewport:{width:w,height:w<700?800:900},deviceScaleFactor:2,hasTouch:w<700}),pg=await ctx.newPage()
  pg.setDefaultTimeout(15000);pg.erros=[];pg.on('pageerror',e=>pg.erros.push(e.message))
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
  await pg.clock.install({time:quando})
  pg.abre=async h=>{await pg.goto('about:blank');await pg.goto(base+'/'+h);await pg.waitForFunction(()=>typeof booting!=='undefined'&&!booting)}
  pg.titulo=t=>pg.waitForFunction(t=>document.querySelector('#smCorpo h1')?.textContent===t,t)
  pg.estado=()=>pg.evaluate(()=>JSON.parse(localStorage.arcosSimulado))
  pg.foto=async n=>{
   const fracos=await pg.evaluate(()=>[...document.querySelectorAll('#simulado :is(h1,h2,h3,b,p,small,label,button,td,th,span,li)')].filter(x=>x.offsetParent&&!x.disabled&&x.textContent.trim()).filter(x=>{
    let f=x;while(f&&getComputedStyle(f).backgroundColor==='rgba(0, 0, 0, 0)')f=f.parentElement
    const l=c=>{const [r,g,b]=c.match(/[\d.]+/g).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
    const [a,b]=[l(getComputedStyle(x).color),l(getComputedStyle(f||document.body).backgroundColor)].sort((p,q)=>q-p)
    return (a+.05)/(b+.05)<4.5
   }).map(x=>x.tagName+' '+x.textContent.slice(0,40)))
   ok(!fracos.length,w+' contraste em '+n+': '+fracos)
   ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),w+' sem rolagem horizontal: '+n)
   if(capturas){fs.mkdirSync(capturas,{recursive:true});await pg.screenshot({path:path.join(capturas,n+'-'+w+'.png'),fullPage:true})}
  }
  await pg.abre('')
  if(prova)ok(await pg.evaluate(([p,o])=>arcosProva.definir(p,o),[prova,opcoes]),'escolhe '+prova)
  return pg
 }
 const percurso=async w=>{
  const pg=await nova(w,as(primeira,'09:30'),'fuvest',{objetivo:'medicina'})
  await pg.abre('#minha-prova');await pg.click('.smFaixa');await pg.titulo('O simulado é hoje');await pg.foto('hoje')
  ok(await pg.evaluate(()=>location.hash)==='#simulado','endereço próprio')
  await pg.click('#smIr');await pg.titulo('Questão 1 de 30');await pg.waitForSelector('.qOpcao');await pg.foto('questao')
  ok(await pg.locator('#simulado .qEnviar').count()===0&&await pg.locator('[data-estudo] .qNativa').count()===1,'sem correção durante a prova')
  // Marca, muda, apaga e marca de novo.
  await pg.check('.qOpcao input >> nth=0');await pg.check('.qOpcao input >> nth=1')
  ok(Object.values((await pg.estado()).feitos[primeira+'|fuvest'].resp)[0]==='B','guarda a última resposta')
  await pg.click('#smLimpa');ok(Object.keys((await pg.estado()).feitos[primeira+'|fuvest'].resp).length===0,'deixa em branco')
  const certas=await pg.evaluate(s=>smItens(s,'fuvest').map(q=>q.resposta),primeira)
  for(let i=0;i<24;i++){
   await pg.waitForSelector('#smQ .qOpcao');await pg.check('#smQ input[value="'+(i<20?certas[i]:certas[i]==='A'?'B':'A')+'"]');await pg.click('#smProx');await pg.titulo('Questão '+(i+2)+' de 30')
  }
  // Fechar e voltar mantém as respostas, o relógio e a primeira questão em branco.
  await pg.clock.fastForward('40:00');await pg.abre('#simulado');await pg.titulo('Seu simulado está em andamento')
  await pg.click('#smIr');await pg.titulo('Questão 25 de 30');ok(/^1:1[45]:/.test(await pg.textContent('#smTempo')),'relógio continuou: '+await pg.textContent('#smTempo'))
  await pg.click('#smEntrega');ok((await pg.textContent('#smFinalP')).includes('Faltam 6'),'avisa as em branco');await pg.click('#smVoltar');await pg.click('#smEntrega');await pg.click('#smSim')
  await pg.titulo('20 de 30 acertos');await pg.foto('resultado')
  const corte=(await pg.textContent('#smCorte')).replace(/\s+/g,' ')
  // 68 de 80 = 85%; em 30 questões, 25,5, ou seja, 26.
  ok(corte.includes('68 de 80')&&corte.includes('26 de 30')&&corte.includes('Faltaram 6'),'compara com o corte da FUVEST: '+corte.slice(0,400))
  await pg.selectOption('#smCursoSel','502');ok((await pg.textContent('#smCorte')).includes('53 de 80')&&(await pg.textContent('#smCorte')).includes('No corte'),'troca o curso')
  await pg.evaluate(()=>minhaArea());ok((await pg.textContent('#apCorpo')).includes('você acertou 20 de 30'),'resultado em Minha área');await pg.evaluate(s=>{simulado();smResultado(s,'fuvest')},primeira)
  assert.deepEqual(await pg.evaluate(()=>{const {corte,...u}=ArcosSimulado.ultimo();return [u,corte.corte]}),[{semana:primeira,prova:'fuvest',codigo:'fuvest-medicina',acertos:20,total:30,treino:false},53])
  ok(await pg.evaluate(()=>vState().events.length===24&&vState().events.filter(e=>e.ok).length===20),'entra no histórico comum uma vez')
  await pg.click('[data-q="22"]');await pg.waitForSelector('.qOpcao.certa');ok(await pg.locator('.qOpcao.errada').count()===1,'mostra o erro');await pg.foto('correcao')
  // Uma tentativa só.
  await pg.abre('#simulado');await pg.titulo('Simulado de hoje entregue');ok(await pg.locator('#smIr').count()===0,'não refaz');await pg.foto('entregue')
  ok(!await pg.evaluate(()=>/ranking/i.test(document.body.innerText)),'ranking fora do site')
  ok(!pg.erros.length,w+' sem erros: '+pg.erros);await pg.context().close()
 }
 // CDHU, item 7.1 do edital: 15, 10, 5, 10 e 30 de 70 questões, em 30.
 for(const [s,provas] of Object.entries(dados.semanas))for(const id of ['concurso-2','concurso-3'])
  assert.deepEqual(Object.fromEntries(provas[id].map(([g,i])=>[g,i.length])),{'Português':7,'Matemática':4,'Lógica':2,'Administração pública':4,'Conhecimentos específicos':13},s+' '+id)
 // Insper: metade matemática, metade linguagens, como no caderno.
 for(const [s,provas] of Object.entries(dados.semanas))assert.deepEqual(Object.fromEntries(provas.insper.map(([g,i])=>[g,i.length])),{'Matemática':15,'Linguagens':15},s+' insper')
 ok(true,'composição da CDHU e do Insper')
 for(const w of [360,390,768,1366])await percurso(w)

 // O tempo acaba com a página fechada: entrega o que foi marcado.
 {const pg=await nova(390,as(primeira,'23:50'),'enem',{objetivo:'administracao'})
  await pg.abre('#simulado');await pg.click('#smIr');await pg.waitForSelector('.qOpcao')
  const c=await pg.evaluate(s=>smItens(s,'enem').map(q=>[q.id,q.resposta]),primeira)
  await pg.evaluate(([s,c])=>{const e=smLer();e.feitos[s+'|enem'].resp=Object.fromEntries(c);smGravar(e)},[primeira,c.filter((_,i)=>i%10<8)])
  await pg.clock.fastForward('05:00:00');await pg.abre('#simulado');await pg.click('[data-ver="'+primeira+'"]');await pg.titulo('32 de 40 acertos')
  const e=await pg.evaluate(()=>smLer().feitos),f=e[primeira+'|enem'];ok(f.fim-f.inicio===140*60000&&!f.treino,'começou no sábado, vale até o fim do tempo')
  ok((await pg.textContent('#smCorte')).includes('Nota estimada')&&(await pg.textContent('#smCorte')).includes('TRI'),'ENEM só como estimativa');await pg.foto('enem')
  ok(!pg.erros.length,'ENEM sem erros: '+pg.erros);await pg.context().close()}

 // Domingo: o sábado perdido fica como treino e o próximo aparece com data.
 {const pg=await nova(390,as(primeira,'12:00'),'concurso-0');await pg.context().close()
  const domingo=new Date(as(primeira,'12:00').getTime()+86400000),p2=await nova(390,domingo,'concurso-0')
  await p2.abre('#simulado');ok((await p2.textContent('#smCorpo h1')).startsWith('Próximo: sábado'),'mostra o próximo');ok(await p2.locator('#smIr').count()===0,'não abre antes do dia');await p2.foto('domingo')
  await p2.click('[data-fazer="'+primeira+'"]');await p2.waitForSelector('.qOpcao');await p2.check('.qOpcao input >> nth=0');await p2.click('#smEntrega');await p2.click('#smSim')
  await p2.waitForSelector('#smCorte');ok((await p2.textContent('#smCorpo')).includes('feito depois do sábado')&&(await p2.textContent('#smCorte')).includes('59 de 100'),'treino marcado e corte do concurso')
  ok(await p2.evaluate(()=>readSaved('livre').log.length===1),'concurso entra no treino livre');await p2.foto('concurso')
  ok(!p2.erros.length,'concurso sem erros: '+p2.erros);await p2.context().close()}

 // Quem escolhe Medicina no Einstein tem simulado já no primeiro sábado.
 {const pg=await nova(390,as(primeira,'10:00'),'einstein',{objetivo:'medicina'})
  await pg.abre('#simulado');await pg.titulo('O simulado é hoje');await pg.click('#smIr');await pg.titulo('Questão 1 de 30');await pg.context().close()}
 // Todas as provas: monta, entrega em branco e mostra a comparação sem erro. Sem prova, pede para escolher.
 {const pg=await nova(390,as(segunda,'10:00'))
  await pg.abre('#simulado');await pg.titulo('Qual prova você vai fazer?')
  for(const id of Object.keys(dados.provas)){
   await pg.evaluate(p=>arcosProva.definir(p,{objetivo:'outro',curso:'Direito'}),id);await pg.abre('#simulado');await pg.click('#smIr');await pg.waitForSelector('.qOpcao')
   ok(await pg.evaluate(([s,p])=>smItens(s,p).length===smDados.provas[p].questoes,[segunda,id]),'todas as questões têm texto: '+id)
   ok(await pg.evaluate(async([s,p])=>{for(const q of smItens(s,p)){const d=await ArcosQuestao.buscar(q.lote,q.n);if(d.resposta!==q.resposta)return false}return true},[segunda,id]),'gabarito igual ao da questão: '+id)
   await pg.click('#smEntrega');await pg.click('#smSim');await pg.waitForSelector('#smCorte h2');await pg.foto('prova-'+id)
   const minimo={'concurso-2':'11/04/2027','concurso-3':'11/04/2027','concurso-4':'31/01/2027',enem:'Medicina · UFSCar, São Carlos'}[id]
   if(minimo)ok((await pg.textContent('#smCorte')).includes(minimo)&&(id==='enem'||(await pg.textContent('#smCorte')).includes('50 de 100')),'referência oficial: '+id)
  }
  ok(await pg.evaluate(()=>smLer().feitos[Object.keys(smLer().feitos)[0]].acertos===0),'em branco vale zero')
  const cad=await pg.evaluate(()=>arcosProva.lista().find(p=>p.id.startsWith('caderno-')).id);await pg.evaluate(p=>arcosProva.definir(p),cad)
  await pg.abre('#simulado');await pg.titulo('Esta prova ainda não tem simulado');await pg.foto('sem-simulado')
  ok(!pg.erros.length,'provas sem erros: '+pg.erros);await pg.context().close()}
 // Meia-noite de Brasília, não de UTC.
 {const pg=await nova(390,new Date(as(primeira,'00:01').getTime()-120000),'fuvest',{objetivo:'medicina'})
  await pg.abre('#simulado');ok(await pg.locator('#smIr').count()===0,'sexta às 23h59 ainda não abriu')
  await pg.context().close()}
 // Tela do ranking, com resposta simulada só neste teste: fechado não mostra nada; aberto mostra apelido e posição.
 {const pg=await nova(390,as(primeira,'10:00'),'fgv')
  await pg.evaluate(()=>{window.chamadas=[]})
  const liga=()=>pg.evaluate(js=>{window.chamadas=[];window.resposta={aberto:false};window.arcosNuvem={ready:true,call:async(_,{funcao})=>{chamadas.push(funcao);return funcao==='ranking_simulado'?resposta:{vale:true}}};(0,eval)(js)},fs.readFileSync(path.join(raiz,'ranking/ranking.js'),'utf8'))
  await pg.abre('#simulado');await liga();await pg.click('#smIr');await pg.waitForSelector('.qOpcao');await pg.click('#smEntrega');await pg.click('#smSim');await pg.waitForSelector('#smCorte h2')
  await pg.waitForFunction(()=>chamadas.length===3)
  ok(await pg.evaluate(()=>chamadas.join()==='iniciar_simulado,entregar_simulado,ranking_simulado'&&!smRanking.innerHTML),'ranking fechado não aparece')
  await pg.evaluate(s=>{resposta={aberto:true,parcial:true,total:30,eu:13,lista:[{lugar:1,apelido:'<b>teste</b>',eu:false}]};smResultado(s,'fgv')},primeira)
  await pg.waitForSelector('#smRanking h3');ok((await pg.textContent('#smRanking')).includes('Você está em 13º entre 30 alunos')&&await pg.locator('#smRanking th b').count()===0,'ranking aberto, apelido como texto');await pg.foto('ranking-bloqueado')
  ok(!pg.erros.length,'ranking sem erros: '+pg.erros);await pg.context().close()}
 // Nada do ranking é publicado.
 ok(!fs.existsSync(path.join(publico,'ranking'))&&!fs.existsSync(path.join(publico,'ranking.js')),'pasta do ranking fora da publicação')
 await nav.close();servidor.close();console.log(passou+' verificações do simulado OK')
})().catch(e=>{console.error(e);process.exit(1)})
