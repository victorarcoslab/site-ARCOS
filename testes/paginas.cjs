/* Abre as páginas próprias das questões nas quatro larguras, responde e confere gabarito e explicações.
   Uso: npm run build && node testes/paginas.cjs [pasta-das-capturas]. Precisa de Playwright com Chromium. */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert')
const {chromium}=require('playwright')
const publico=path.join(__dirname,'../public'),capturas=process.argv[2]
const tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'}
const servidor=http.createServer((q,r)=>{
 const f=path.join(publico,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'))
 if(!f.startsWith(publico+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404).end();return}
 r.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f))
})
/* Texto, texto de apoio, figura, fórmula, certo ou errado, espanhol e uma sem explicação. */
const amostra=['v7-124','v133-7','v18-106','v104-8','v64-28','v102-4-es','b695c85abcce-78','9e4461a475bf-20','91ef6cf5b7fa-1','v13-137','v151-46','v58-1']
;(async()=>{
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+servidor.address().port,nav=await chromium.launch();let passou=0
 const tabelas=fs.readdirSync(path.join(publico,'questao')).filter(d=>/^\w+-\d/.test(d)&&fs.readFileSync(path.join(publico,'questao',d,'index.html'),'utf8').includes('class="qTabela"')).slice(0,6)
 for(const largura of [360,390,768,1440]){
  const pg=await nav.newPage({viewport:{width:largura,height:largura<700?800:900},deviceScaleFactor:capturas?2:1}),falhas=[]
  pg.on('pageerror',e=>falhas.push(e.message));pg.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))falhas.push(r.status()+' '+r.url())})
  for(const id of [...amostra,...tabelas]){
   await pg.goto(base+'/questao/'+id+'/')
   const certa=await pg.locator('.qNativa').getAttribute('data-resposta'),letras=await pg.locator('.qOpcao').evaluateAll(l=>l.map(x=>x.dataset.letra))
   const larguraOk=()=>pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)
   assert(await larguraOk(),id+' rola para o lado em '+largura)
   assert.equal(await pg.locator('.qMotivo:visible,.qResultado:visible').count(),0,id+': gabarito à mostra antes da resposta')
   await pg.click('.qEnviar');assert.match(await pg.textContent('.falta'),/Escolha/)
   const escolha=letras.find(l=>l!==certa)
   if(largura===390)await pg.locator('input[value="'+escolha+'"]').focus(),await pg.keyboard.press('Space')
   else await pg.click('.qOpcao[data-letra="'+escolha+'"] label')
   if(capturas&&(largura===390||largura===1440)&&id==='v7-124')await pg.screenshot({path:path.join(capturas,'antes-'+largura+'.png'),fullPage:true})
   await pg.click('.qEnviar')
   assert(await pg.locator('.qOpcao[data-letra="'+certa+'"].certa').isVisible())
   assert(await pg.locator('.qOpcao[data-letra="'+escolha+'"].errada').isVisible())
   assert.equal(await pg.textContent('.qResultado h2'),'Não foi desta vez')
   const motivos=await pg.locator('.qMotivo').count();assert(motivos===0||await pg.locator('.qMotivo:visible').count()===letras.length)
   assert.equal(motivos>0,!tabelas.includes(id)&&id!=='v58-1'||motivos>0,id+': explicação ausente')
   assert(await larguraOk(),id+' rola para o lado depois da resposta em '+largura)
   if(capturas&&(largura===390||largura===1440)&&['v7-124','v104-8','b695c85abcce-78','v58-1'].includes(id))await pg.screenshot({path:path.join(capturas,id+'-'+largura+'.png'),fullPage:true})
   passou++
  }
  assert.deepEqual(falhas,[]);await pg.close()
 }
 const semJs=await(await nav.newContext({javaScriptEnabled:false})).newPage()
 await semJs.goto(base+'/questao/v7-124/');assert.equal(await semJs.locator('.qMotivo:visible').count(),5);assert(await semJs.locator('.qResultado').isVisible())
 console.log(passou+' respostas conferidas em 4 larguras, e a página abre sem JavaScript')
 await nav.close();servidor.close()
})().catch(e=>{console.error(e);process.exit(1)})
