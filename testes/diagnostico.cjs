/* Percorre o diagnóstico do aluno nas quatro larguras.
   Uso: node publicar.cjs && node testes/diagnostico.cjs [pasta-das-capturas] */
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
  pg.setDefaultTimeout(20000);pg.erros=[];pg.on('pageerror',e=>pg.erros.push(e.message));pg.on('dialog',d=>d.accept())
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
  pg.w=w;pg.abre=async h=>{await pg.goto('about:blank');await pg.goto(base+'/'+h);await pg.waitForFunction(()=>typeof booting!=='undefined'&&!booting)}
  pg.marca=(n,v)=>pg.check('[name="'+n+'"][value="'+v+'"]')
  pg.segue=()=>pg.click('#dgForm button.primary')
  pg.titulo=t=>pg.waitForFunction(t=>document.querySelector('#dgCorpo h1')?.textContent===t,t)
  pg.foto=async n=>{
   // Texto da mesma cor do cartão fica invisível sem gerar erro.
   ok(await pg.evaluate(()=>[...document.querySelectorAll('.dgCartao :is(h1,h2,b,p,small,legend,label,li,button)')].every(x=>{
    let f=x;while(f&&getComputedStyle(f).backgroundColor==='rgba(0, 0, 0, 0)')f=f.parentElement
    const l=c=>{const [r,g,b]=c.match(/[\d.]+/g).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
    const [a,b]=[l(getComputedStyle(x).color),l(getComputedStyle(f).backgroundColor)].sort((p,q)=>q-p)
    return (a+.05)/(b+.05)>=4.5
   })),w+' contraste: '+n)
   ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),w+' sem rolagem horizontal: '+n)
   if(capturas){fs.mkdirSync(capturas,{recursive:true});await pg.screenshot({path:path.join(capturas,n+'-'+w+'.png'),fullPage:true})}
  }
  return pg
 }
 const percurso=async w=>{
  const pg=await nova(w)
  await pg.abre('#concursos');await pg.foto('faixa');await pg.click('#dgFaixa');await pg.titulo('Vamos montar o seu plano');await pg.foto('inicio')
  await pg.click('#dgIr');await pg.titulo('O que você quer conquistar?')
  await pg.segue();ok((await pg.textContent('#dgErro')).includes('Escolha um objetivo'),'exige objetivo')
  await pg.marca('objetivo','medicina');await pg.foto('objetivo');await pg.segue()
  await pg.titulo('Quais provas você vai fazer?');await pg.marca('alvos','FUVEST (USP)');await pg.marca('alvos','ENEM');await pg.foto('provas');await pg.segue()
  await pg.titulo('Quanto tempo você tem?');await pg.marca('horarios','noite');await pg.marca('minutos','120');await pg.marca('dias','5');await pg.marca('prazo','6');await pg.foto('tempo');await pg.segue()
  await pg.titulo('Onde você tem mais dificuldade?');for(const m of ['fis','qui','mat','bio'])await pg.marca('dificeis',m)
  await pg.segue();ok((await pg.textContent('#dgErro')).includes('no máximo 3'),'limita matérias');await pg.uncheck('[value=bio]');await pg.uncheck('[value=mat]');await pg.foto('materias');await pg.segue()
  await pg.titulo('Como você estuda?')
  // Recarregar no meio mantém a etapa.
  await pg.abre('#diagnostico');await pg.titulo('Como você estuda?')
  await pg.marca('ritmo','vespera');await pg.marca('partida','questoes');await pg.marca('erro','letra');await pg.foto('habitos');await pg.segue()
  await pg.titulo('O que atrapalha você?');await pg.marca('travas','celular');await pg.marca('travas','esqueco');await pg.marca('foco','50');await pg.marca('prova','tempo');await pg.segue()
  await pg.titulo('Você já tem alguma nota?')
  await pg.click('[data-tipo=enem]');const enem=pg.locator('.dgNota').nth(0)
  for(const [k,v] of [['ano','2025'],['linguagens','610,5'],['humanas','640'],['natureza','480'],['matematica','1200'],['redacao','820']])await enem.locator('[data-k='+k+']').fill(v)
  await pg.click('[data-tipo=fuvest]');const fuv=pg.locator('.dgNota').nth(1)
  for(const [k,v] of [['ano','2026'],['acertos','91'],['total','90']])await fuv.locator('[data-k='+k+']').fill(v)
  await pg.segue();ok((await pg.textContent('#dgErro')).includes('1000'),'nota do Enem até 1000');await enem.locator('[data-k=matematica]').fill('590,2')
  await pg.segue();ok((await pg.textContent('#dgErro')).includes('não podem passar'),'acertos até o total');await fuv.locator('[data-k=acertos]').fill('52')
  await pg.foto('notas');await pg.segue()
  await pg.titulo('Você participa de alguma cota?');await pg.marca('cotas','nenhuma');await pg.marca('cotas','escola_publica');ok(!await pg.isChecked('[value=nenhuma]'),'nenhuma é exclusiva');await pg.foto('cota');await pg.segue()
  await pg.titulo('Medicina');await pg.foto('resultado')
  const t=await pg.textContent('#dgCorpo');for(const x of ['Física','Química','Vagas reservadas','610,5','52 de 90 acertos (58%)','2 h por dia, 5 dias'])ok(t.includes(x),'resultado mostra '+x)
  ok(!(await pg.evaluate(()=>localStorage.arcosDiagnostico)).includes('escola_publica'),'cota separada das demais respostas')
  await pg.click('#dgMeta');ok(await pg.evaluate(()=>vState().goals.medicina.n)===20,'meta aplicada')
  await pg.click('#dgTreinar');await pg.waitForSelector('#vTopics .qOpcao')
  ok(await pg.evaluate(()=>vSession.items.length===20&&vSession.items.every(vHasText)&&vSession.items.every(q=>/FUVEST|ENEM/.test(q.paper.instituicao))),'treino usa as provas escolhidas')
  ok(await pg.isHidden('#dgFaixa'),'faixa some durante a questão');await pg.foto('treino')
  await pg.check('.qOpcao input >> nth=0');await pg.click('.qEnviar');ok(await pg.evaluate(()=>vState().events.length)===1,'uma resposta, um registro')
  // Refazer pela tela de cota e apagar.
  await pg.abre('#diagnostico');await pg.titulo('Medicina');await pg.click('#dgCota');await pg.titulo('Você participa de alguma cota?');await pg.click('#dgPular');await pg.titulo('Medicina')
  ok(!(await pg.textContent('#dgCorpo')).includes('Vagas reservadas'),'cota apagada')
  await pg.click('#dgApagar');await pg.titulo('Vamos montar o seu plano')
  ok(await pg.evaluate(()=>!dgLer()&&localStorage.arcosCotas==='null'&&vState().events.length===1),'apaga respostas e mantém o histórico')
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 // Concurso, outro curso, objetivos com resposta mínima e cota guardada na conta.
 const objetivos=async()=>{
 const pg=await nova(390)
 const rapido=async(obj,curso)=>{
  await pg.abre('');await pg.evaluate(()=>localStorage.clear());await pg.abre('#diagnostico');await pg.click('#dgIr');await pg.marca('objetivo',obj)
  if(curso)await pg.fill('#dgCurso',curso);await pg.segue();await pg.waitForSelector('[name=alvos]')
 }
 const resto=async()=>{
  await pg.segue();await pg.marca('horarios','manha');await pg.marca('minutos','30');await pg.marca('dias','1');await pg.segue()
  for(const t of ['Onde você tem mais dificuldade?','Como você estuda?','O que atrapalha você?','Você já tem alguma nota?']){await pg.titulo(t);await pg.segue()}
 }
 await rapido('concurso');await pg.marca('alvos','2');await resto();await pg.titulo('Você participa de alguma cota?');await pg.segue();await pg.titulo('Concurso');await pg.foto('concurso')
 ok(await pg.evaluate(()=>localStorage.getItem('arcosCotas')===null),'cota em branco não grava nada')
 await pg.click('#dgTreinar');await pg.waitForSelector('#study .qOpcao');ok(await pg.evaluate(()=>exam[4].length>=5&&exam[4].every(hasText)),'treino de concurso')
 await rapido('concurso');await resto();await pg.titulo('Você participa de alguma cota?');await pg.click('#dgPular');await pg.titulo('Concurso');await pg.click('[data-top="1"]');await pg.waitForSelector('#study .qOpcao');ok(true,'concurso sem cargo')
 await rapido('outro','<b>Direito</b>');await resto();await pg.titulo('Você participa de alguma cota?');await pg.segue();await pg.titulo('<b>Direito</b>');ok(await pg.locator('#dgCorpo h1 b').count()===0,'texto digitado não vira código')
 for(const i of [0,1,2]){await pg.abre('#diagnostico');await pg.click('[data-top="'+i+'"]');await pg.waitForSelector('#vTopics .qOpcao')}
 await rapido('administracao');await pg.marca('lingua','espanhol')
 await pg.evaluate(()=>{window.arcosCotas={ler:async()=>['pcd'],salvar:async()=>{},mudar(){window.abriu=1}}});await pg.evaluate(()=>diagnostico());await pg.waitForSelector('[name=alvos]')
 await resto();await pg.titulo('Administração');ok((await pg.textContent('#dgCorpo')).includes('Vagas reservadas'),'cota da conta não é perguntada de novo')
 await pg.click('#dgCota');ok(await pg.evaluate(()=>window.abriu===1),'mudar abre a tela da conta')
 assert.deepEqual(pg.erros,[])
 }
 await Promise.all([...[360,390,768,1440].map(percurso),objetivos()])
 await nav.close();servidor.close();console.log(passou+' verificações do diagnóstico OK')
})().catch(e=>{console.error(e);process.exit(1)})
