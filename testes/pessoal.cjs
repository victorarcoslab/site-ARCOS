/* Aba pessoal: relógio de estudo, semana, assuntos, prova escolhida e larguras de tela.
   Uso: node publicar.cjs && node testes/pessoal.cjs [pasta-das-capturas] */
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
const naAba=pg=>new URL(pg.url()).hash==='#minha-area'
let passou=0
const ok=(v,nome)=>{assert.ok(v,nome);passou++}
;(async()=>{
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+servidor.address().port,nav=await chromium.launch()
 // Quarta-feira, 6 de janeiro de 2027, 12h em São Paulo.
 const agora=new Date('2027-01-06T15:00:00Z')
 const nova=async w=>{
  const ctx=await nav.newContext({viewport:{width:w,height:w<700?800:900},deviceScaleFactor:2,hasTouch:w<700}),pg=await ctx.newPage()
  pg.setDefaultTimeout(20000);pg.erros=[];pg.on('pageerror',e=>pg.erros.push(e.message));pg.on('dialog',d=>d.accept())
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
  await pg.clock.install({time:agora})
  pg.abre=async h=>{await pg.goto('about:blank');await pg.goto(base+'/'+h);await pg.waitForFunction(()=>typeof booting!=='undefined'&&!booting)}
  pg.seg=()=>pg.evaluate(()=>Object.values(apLer().ap).reduce((s,l)=>s+Object.values(l).reduce((a,b)=>a+b,0),0)+apSaldo)
  pg.foto=async n=>{
   ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),w+' sem rolagem horizontal: '+n)
   ok(await pg.evaluate(()=>[...document.querySelectorAll('header .actions button')].every(b=>b.scrollWidth<=b.clientWidth+1)),w+' botões do topo inteiros')
   ok(await pg.evaluate(()=>[...document.querySelectorAll('#pessoal :is(h1,h2,b,p,small,strong,li,span,button)')].every(x=>{
    let f=x;while(f&&getComputedStyle(f).backgroundColor==='rgba(0, 0, 0, 0)')f=f.parentElement
    const l=c=>{const [r,g,b]=c.match(/[\d.]+/g).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
    const [a,b]=[l(getComputedStyle(x).color),l(getComputedStyle(f).backgroundColor)].sort((p,q)=>q-p)
    return (a+.05)/(b+.05)>=4.5
   })),w+' contraste: '+n)
   if(capturas){fs.mkdirSync(capturas,{recursive:true});await pg.screenshot({path:path.join(capturas,n+'-'+w+'.png'),fullPage:true})}
  }
  return pg
 }
 const relogio=async()=>{
  const pg=await nova(390)
  await pg.abre('#minha-area');await pg.clock.runFor(60000);ok(await pg.seg()===0,'a própria aba não conta como estudo')
  ok((await pg.textContent('#apCorpo')).includes('Qual prova você vai fazer?'),'sem prova escolhida')
  await pg.evaluate(()=>{vOnlyText=true;showExams('medicina');vStart('bio')});await pg.waitForSelector('#vTopics .qOpcao')
  const antes=await pg.seg()
  await pg.clock.runFor(120000);let s=await pg.seg()-antes;ok(Math.abs(s-120)<=6,'dois minutos de questão contam dois minutos: '+s)
  ok(await pg.evaluate(()=>!!localStorage.arcosTempo),'grava sozinho')
  await pg.clock.runFor(20*60000);s=await pg.seg()-antes;ok(s>280&&s<=310,'parado, para em cinco minutos: '+s)
  await pg.evaluate(()=>vGrade('A'))
  await pg.evaluate(()=>dispatchEvent(new Event('scroll')));await pg.clock.runFor(60000);ok(await pg.seg()-antes>s+50,'volta a contar com um toque')
  const total=await pg.seg()
  await pg.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))})
  const oculto=await pg.seg();ok(oculto-total<=6,'ao esconder');await pg.clock.runFor(120000);ok(await pg.seg()===oculto,'aba escondida não conta')
  await pg.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
  await pg.clock.fastForward(3600000);ok(await pg.seg()-oculto<=6,'aparelho suspenso não conta')
  await pg.evaluate(()=>minhaArea());ok(/Hoje[67] min/.test(await pg.textContent('.apTempos')),'mostra o tempo de hoje: '+await pg.textContent('.apTempos'))
  // Meu plano usa o mesmo tempo, e concluir um bloco não exige repetir os minutos.
  await pg.evaluate(()=>openPlan(2));ok(/[67] min/.test(await pg.textContent('#dailySummary .bigTime')),'Meu plano soma o tempo do site')
  const ciclo=await pg.evaluate(()=>study.todo.length);await pg.evaluate(()=>logWork(study.todo[0],true));await pg.click('#workForm [type=submit]')
  ok(await pg.evaluate(()=>study.todo.length)===ciclo-1,'conclui bloco sem tempo externo')
  // Duas cópias do mesmo aparelho não somam em dobro. Aparelhos diferentes somam.
  ok(await pg.evaluate(()=>{const a='{"versao":1,"ap":{"a":{"20800":600}}}',b='{"versao":1,"ap":{"a":{"20800":900},"b":{"20800":300}}}',u=JSON.parse(apUnir(a,b));return u.ap.a['20800']===900&&u.ap.b['20800']===300&&apMinutosSite(20800,u)===20}),'união entre aparelhos')
  ok(await pg.evaluate(()=>apUnir(null,'{"versao":1,"ap":{"<b>":{"20800":5},"c":{"20800":-1,"x":3}}}'))==='{"versao":1,"ap":{}}','descarta registro inválido')
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 const cheia=async w=>{
  const pg=await nova(w);await pg.abre('')
  await pg.evaluate(()=>{
   const d=day(),s=apSegunda(d),t=d*86400000+10800000+3600000,por={},temas=apTemas(),pool=(examArea='medicina',vPool())
   if(new Date(s*86400000).getUTCDay()!==1)throw Error('segunda errada')
   for(const q of pool.values())(por[temas.get(q.id)]??=[]).push(q)
   const ev=(id,n,certas)=>por[id].slice(0,n).map((q,i)=>({area:'medicina',id:q.id,time:t+i,lang:'respostas',pick:'A',ok:Number(i<certas)}))
   vWrite({events:[...ev('gen',40,30),...ev('qui',22,8),...ev('fis',15,6),...ev('his',9,9),...ev('geom',4,0),...ev('lit',12,8)]})
   const livre=readSaved('livre'),port=all.filter(i=>bank[i].area==='Português').slice(0,6)
   livre.log=port.map((i,k)=>({i,v:1,time:t+k,choice:'A'}));profileStore.setItem('arcosProvas1-livre',JSON.stringify(livre))
   profileStore.setItem('arcosProvas1-2',JSON.stringify({q:{},log:[],days:{},study:{extra:[],sessions:[{day:s,unit:0,minutes:30,n:0,a:0,memo:''}],todo:[],round:1}}))
   profileStore.setItem('arcosTempo',JSON.stringify({versao:1,ap:{x:{[s-3]:7200,[s]:5400,[s+1]:6000,[d]:4500}}}))
   profileStore.setItem('arcosDiagnostico',JSON.stringify({...dgNovo(),objetivo:'medicina',alvos:['FUVEST (USP)','ENEM'],minutos:120,dias:5,prazo:'6',dificeis:['fis'],fim:1}))
  })
  await pg.click('header button:has-text("Minha área")');await pg.foto('minha-area')
  ok(new URL(pg.url()).hash==='#minha-area','endereço próprio')
  const t=await pg.textContent('#apCorpo')
  for(const x of ['Medicina','FUVEST (USP), ENEM','Hoje1 h 15 min','Nesta semana4 h 55 min','Meta de 10 h','semana passada foram 2 h','40 questões','Você acertou 8 das 22'])ok(t.includes(x),'mostra '+x)
  const foco=await pg.locator('.apPrior b').allTextContents()
  ok(await pg.evaluate(()=>{const l=[...document.querySelectorAll('.apLista i')].map(x=>x.getBoundingClientRect());return l.every(r=>Math.abs(r.left-l[0].left)<1)&&l[0].width>l[1].width}),'barras partem da mesma linha')
  ok(foco[0]==='Química'&&foco[1]==='Física'&&!foco.includes('Português')&&!foco.includes('Geometria e medidas'),'reforço do pior para o melhor, só da prova: '+foco)
  await pg.click('[data-reforco="0"]');await pg.waitForSelector('#vTopics .vNative');ok(await pg.evaluate(()=>vSession.l.id==='qui'),'treina o assunto')
  // Concurso escolhido em outra tela, pelo contrato arcosProva.
  await pg.evaluate(()=>{window.arcosProva={ler:()=>({objetivo:'concurso',alvos:['2'],curso:'',nome:'x'}),mudar(){window.abriu=1}}});await pg.evaluate(()=>minhaArea())
  ok((await pg.textContent('#apCorpo h1')).includes('CDHU'),'usa a escolha da outra tela');ok((await pg.locator('.apPrior b').first().textContent())==='Português','reforço do concurso')
  await pg.click('#apMudar');ok(await pg.evaluate(()=>window.abriu===1),'mudar prova');await pg.click('[data-reforco="0"]');await pg.waitForSelector('#quiz:visible');ok(await pg.evaluate(()=>exam[4].length===20&&exam[4].every(i=>bank[i].area==='Português')),'treino do concurso')
  await pg.abre('#minha-area');ok((await pg.textContent('#apCorpo h1'))==='Medicina','abre direto pelo endereço')
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 const vazia=async()=>{const pg=await nova(360);await pg.abre('#minha-area');await pg.foto('vazia');await pg.click('#apMudar')
  await pg.click('#pvLista [data-prova=enem]');await pg.click('[data-curso=medicina]');await pg.waitForFunction(()=>!document.getElementById('pessoal').hidden)
  ok(naAba(pg),'volta à aba depois da escolha');ok((await pg.textContent('.dgTopo')).includes('ENEM'),'mostra a prova escolhida');assert.deepEqual(pg.erros,[]);await pg.context().close()}
 await Promise.all([relogio(),vazia(),...[360,390,768,1440].map(cheia)])
 await nav.close();servidor.close();console.log(passou+' verificações da aba pessoal OK')
})().catch(e=>{console.error(e);process.exit(1)})
