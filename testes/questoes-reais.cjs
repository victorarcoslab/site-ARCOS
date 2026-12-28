/* Monta na tela todas as questões publicadas, nas quatro larguras, e procura falha de leitura.
   Uso: node publicar.cjs && node testes/questoes-reais.cjs [pasta-das-capturas [id ...]] */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const {raiz}=require('../ferramentas/catalogo.cjs')
const publico=path.join(raiz,'public'),capturas=process.argv[2],ids=process.argv.slice(3)
const tipos={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webp':'image/webp'}
const servidor=http.createServer((q,r)=>{
 const f=path.join(publico,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'))
 if(!f.startsWith(publico+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.writeHead(404).end()
 r.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f))
})
const lotes=JSON.parse(fs.readFileSync(path.join(publico,'questoes/indice.json'),'utf8')).lotes
;(async()=>{
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+servidor.address().port,nav=await chromium.launch()
 const falhas=(await Promise.all([360,390,768,1440].map(async w=>{
  const ctx=await nav.newContext({viewport:{width:w,height:w<700?800:900},deviceScaleFactor:capturas?2:1,hasTouch:w<700}),pg=await ctx.newPage(),erros=[]
  pg.on('pageerror',e=>erros.push(w+' '+e.message))
  await ctx.route('**/*',rota=>rota.request().url().startsWith(base)?rota.continue():rota.abort())
  await pg.goto(base+'/');await pg.waitForFunction(()=>typeof el==='function'&&!el('welcome').hidden&&!booting)
  await pg.evaluate(()=>{const c=document.createElement('main');c.id='teste';c.style.cssText='position:fixed;inset:0;overflow:auto;background:#fff;z-index:99999;padding:16px';document.body.append(c)})
  let vistas=0
  for(const lote of ids.length?[...new Set(ids.map(x=>x.slice(0,x.lastIndexOf('-'))))]:Object.keys(lotes)){
   const r=await pg.evaluate(async([lote,so])=>{
    const dados=await (await fetch('/questoes/'+lote+'.json')).json(),c=document.getElementById('teste'),ruins=[],imagens=new Set();let n=0
    for(const q of dados.questoes){
     if(so.length&&!so.includes(q.id))continue
     n++
     const card=ArcosQuestao.montar(c,{...q,blocosApoio:(q.apoio||[]).flatMap(a=>dados.apoios[a])},{nome:x=>q.opcoes[0].conteudo.length?x:{C:'Certo',E:'Errado'}[x],responder:()=>{}})
     card.corrigir(q.opcoes[0].id,q.resposta)
     if(c.scrollWidth>c.clientWidth+1)ruins.push(q.id+': passa da largura')
     if([...c.querySelectorAll('.qConteudo')].some(x=>!x.textContent.trim()&&!x.querySelector('img')))ruins.push(q.id+': alternativa vazia')
     if(!c.querySelector('.qOpcao.certa'))ruins.push(q.id+': sem gabarito')
     for(const i of c.querySelectorAll('img'))imagens.add(i.getAttribute('src'))
    }
    for(const src of imagens){const i=new Image();i.src=src;await i.decode().catch(()=>ruins.push(lote+': imagem '+src))}
    return {n,ruins}
   },[lote,ids])
   vistas+=r.n;erros.push(...r.ruins.map(x=>w+' '+x))
  }
  if(capturas){fs.mkdirSync(capturas,{recursive:true})
   for(const id of ids){
    const i=id.lastIndexOf('-');
    await pg.evaluate(async([lote,id])=>{const d=await (await fetch('/questoes/'+lote+'.json')).json(),q=d.questoes.find(x=>x.id===id);ArcosQuestao.montar(document.getElementById('teste'),{...q,blocosApoio:(q.apoio||[]).flatMap(a=>d.apoios[a])},{nome:x=>q.opcoes[0].conteudo.length?x:{C:'Certo',E:'Errado'}[x],responder:()=>{}});document.getElementById('teste').scrollTop=0},[id.slice(0,i),id])
    await pg.waitForTimeout(150);await pg.screenshot({path:path.join(capturas,id+'-'+w+'.png')})
   }}
  console.log(w+' px: '+vistas+' questões montadas, '+erros.length+' falhas');await ctx.close();return erros
 }))).flat()
 await nav.close();servidor.close()
 if(falhas.length){console.error(falhas.slice(0,60).join('\n'));process.exit(1)}
})().catch(e=>{console.error(e);process.exit(1)})
