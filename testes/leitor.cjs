/* Testa a questão em texto nas quatro larguras, com amostras de teste que nunca vão para public/.
   Uso: node publicar.cjs && node testes/leitor.cjs [pasta-das-capturas]
   Precisa de Playwright com Chromium. PDFJS indica a pasta do pdfjs-dist 4.10.38, usada no teste de prova pessoal. */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert')
const {chromium}=require('playwright')
const {catalogo,raiz}=require('../ferramentas/catalogo.cjs')
const publico=path.join(raiz,'public'),capturas=process.argv[2],cat=catalogo()
const p=t=>({tipo:'p',texto:t}),aviso='AMOSTRA DE TESTE. Não é questão de prova. '
const longo='Este trecho existe só para medir a leitura na tela, com frases longas e acentuação, sem relação com qualquer exame aplicado.'
const fig='/questoes/img/amostra.svg'
const amostra=(lote,chave,extra={})=>{
 const ref=cat.lotes[lote],o=ref.questoes[chave]
 return {id:lote+'-'+chave,n:parseInt(chave),...(String(chave).endsWith('-es')?{variante:'es'}:{}),status:'conferida',resposta:o.resposta,enunciado:[p(aviso+longo)],
  opcoes:[...ref.letras].map(id=>({id,conteudo:ref.letras==='CE'?[]:[p('Opção '+id+' da amostra. '+longo)]})),...extra}
}
const FGV='91ef6cf5b7fa',CE='34de34c23bea'
const dados={
 [FGV]:{apoios:{t1:[{tipo:'titulo',texto:'Texto de amostra'},p(longo+' '+longo),{tipo:'fonte',texto:'Fonte de amostra'}]},questoes:[
  amostra(FGV,1,{apoio:['t1']}),
  amostra(FGV,2,{enunciado:[p(aviso),{tipo:'tabela',legenda:'Tabela larga de amostra',cabecalho:['Coluna 1','Coluna 2','Coluna 3','Coluna 4','Coluna 5','Coluna 6'],linhas:[['1.000,00','2.000,00','3.000,00','4.000,00','5.000,00','6.000,00']]}]}),
  amostra(FGV,3,{enunciado:[p(aviso+'<img src=x onerror=window.invadiu=1>'),{tipo:'figura',src:fig,alt:'Gráfico de barras de amostra',largura:640,altura:320}]})]},
 [CE]:{apoios:{},questoes:[amostra(CE,51)]},
 v13:{apoios:{},questoes:[amostra('v13',138,{enunciado:[p(aviso),{tipo:'formula',texto:['x',{t:'2',estilo:'sup'},' + H',{t:'2',estilo:'sub'},'O']}],opcoes:[...'ABCDE'].map(id=>({id,conteudo:[{tipo:'figura',src:fig,alt:'Gráfico da opção '+id}]})),comentarios:Object.fromEntries([...'ABCDE'].map(x=>[x,'Motivo de amostra da opção '+x+'.'])),origemComentarios:'Comentário de amostra'})]},
 v6:{apoios:{},questoes:[amostra('v6',1,{enunciado:[p(aviso+'Versão em inglês.')]}),amostra('v6','1-es',{enunciado:[p(aviso+'Versão em espanhol.')]})]}
}
const indice={versao:1,lotes:Object.fromEntries(Object.entries(dados).map(([k,v])=>[k,v.questoes.map(q=>q.n+(q.variante?'-'+q.variante:''))]))}
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#fff"/><path d="M60 270V40M60 270H600" stroke="#143E36" stroke-width="3"/><rect x="110" y="150" width="90" height="120" fill="#A8D6C5"/><rect x="270" y="90" width="90" height="180" fill="#143E36"/><rect x="430" y="190" width="90" height="80" fill="#D7F8A2"/></svg>'
const tipos={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'}
const servidor=http.createServer((q,r)=>{
 const f=path.join(publico,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'))
 if(!f.startsWith(publico+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404).end();return}
 r.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f))
})
let passou=0
const ok=(v,nome)=>{assert.ok(v,nome);passou++}
;(async()=>{
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+servidor.address().port,nav=await chromium.launch()
 const nova=async(largura,comAmostras=true)=>{
  const ctx=await nav.newContext({viewport:{width:largura,height:largura<700?800:900},deviceScaleFactor:2,hasTouch:largura<700}),pg=await ctx.newPage()
  pg.setDefaultTimeout(10000)
  pg.pdfs=[];pg.erros=[]
  pg.on('pageerror',e=>pg.erros.push(e.message))
  await ctx.route('**/*',rota=>{
   const u=new URL(rota.request().url())
   if(/\.pdf$/i.test(u.pathname)||u.pathname.endsWith('leitor.html')||u.pathname.includes('pdf.min'))pg.pdfs.push(u.href)
   if(u.href.includes('/pdf.js/4.10.38/')&&process.env.PDFJS)return rota.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(process.env.PDFJS,'build',path.basename(u.pathname)))})
   if(u.origin!==base&&u.protocol!=='blob:')return rota.abort()
   if(u.pathname==='/questoes/indice.json')return rota.fulfill({json:comAmostras?indice:{versao:1,lotes:{}}})
   if(comAmostras&&u.pathname===fig)return rota.fulfill({contentType:'image/svg+xml',body:svg})
   const lote=u.pathname.match(/^\/questoes\/(\w+)\.json$/)?.[1]
   if(comAmostras&&dados[lote])return rota.fulfill({json:dados[lote]})
   return rota.continue()
  })
  return pg
 }
 const foto=async(pg,nome)=>{if(capturas){fs.mkdirSync(capturas,{recursive:true});await pg.screenshot({path:path.join(capturas,nome+'.png'),fullPage:true})}}
 const semRolagem=async(pg,onde)=>ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sem rolagem horizontal: '+onde)
 const abrir=async(pg,ids)=>{await pg.goto('about:blank');await pg.goto(base+'/#banco');await pg.waitForFunction(()=>typeof el==='function'&&!el('collection').hidden);await pg.evaluate(ids=>start(6,ids),ids)}
 for(const w of [360,390,768,1440]){
  const pg=await nova(w)
  await abrir(pg,[FGV+'-1',FGV+'-2',FGV+'-3'])
  await pg.evaluate(id=>next(id),FGV+'-1');await pg.waitForSelector('.qOpcao')
  ok(await pg.locator('.qOpcao').count()===5&&await pg.locator('.qApoio').isVisible(),'questão textual com apoio '+w)
  ok(!await pg.locator('#reader').isVisible()&&!pg.pdfs.length,'sem PDF no concurso '+w)
  await semRolagem(pg,'textual '+w);await foto(pg,'concurso-antes-de-responder-'+w)
  const certa=cat.lotes[FGV].questoes[1].resposta,outra=certa==='A'?'B':'A'
  await pg.locator('.qOpcao label').nth('ABCDE'.indexOf(outra)).click()
  ok(await pg.evaluate(()=>db.log.length)===0,'marcar não registra antes de confirmar')
  await pg.locator('.qEnviar').dblclick()
  ok(await pg.evaluate(()=>db.log.length)===1,'uma resposta, um registro '+w)
  ok(await pg.locator('.qOpcao.certa input').getAttribute('value')===certa&&await pg.locator('.qOpcao.errada input').getAttribute('value')===outra,'correção segue o gabarito')
  ok(await pg.locator('.qMotivo').count()===5,'motivo em cada alternativa')
  await semRolagem(pg,'corrigida '+w);await foto(pg,'concurso-corrigida-'+w)
  await pg.evaluate(id=>next(id),FGV+'-2');await pg.waitForSelector('.qTabela');await semRolagem(pg,'tabela '+w)
  await pg.evaluate(id=>next(id),FGV+'-3');await pg.waitForSelector('.qFigura img')
  ok(await pg.evaluate(()=>!window.invadiu&&!document.querySelector('.qEnunciado img[src="x"]')),'conteúdo não vira HTML')
  await pg.locator('.qAmpliar').click();ok(await pg.locator('.qZoom').isVisible(),'zoom da figura');await pg.locator('.qZoom button').click()
  await semRolagem(pg,'figura '+w)
  /* Vestibular */
  await pg.goto('about:blank');await pg.goto(base+'/#medicina-provas');await pg.waitForSelector('#vestCards article')
  await pg.evaluate(()=>vBookStart(13,138));await pg.waitForSelector('.qOpcao img')
  ok(!await pg.locator('#vTopics .vBody').count()&&!await pg.locator('#vTopics iframe').count()&&!pg.pdfs.length,'sem PDF no vestibular '+w)
  await semRolagem(pg,'vestibular '+w)
  await pg.locator('.qOpcao input').first().focus();await pg.keyboard.press('Space');await pg.keyboard.press('ArrowDown');await pg.keyboard.press('Enter')
  ok(await pg.locator('.qMotivo').count()===5&&await pg.locator('#vContinue').isVisible(),'resposta só pelo teclado no vestibular')
  await foto(pg,'vestibular-corrigida-'+w)
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 { const pg=await nova(390)
  await abrir(pg,[CE+'-51']);await pg.waitForSelector('.qOpcao')
  assert.deepEqual(await pg.locator('.qConteudo').allTextContents(),['Certo','Errado']);passou++
  await pg.locator('.qOpcao label').first().click();await pg.locator('.qEnviar').click()
  ok((await pg.locator('#feedback').textContent()).includes('Gabarito — '),'certo ou errado')
  await pg.reload();await pg.waitForFunction(()=>typeof el==='function'&&!el('welcome').hidden&&!booting)
  ok(await pg.evaluate(()=>JSON.parse(localStorage.getItem('arcosProvas1-livre')||profileStore.getItem('arcosProvas1-livre')).log.length)===1,'histórico mantido após recarregar')
  ok(await pg.evaluate(()=>{resumeStudy();return bank[current].book.id})===CE,'retomada volta ao mesmo caderno')
  /* Filtro de texto completo e questão pendente */
  await abrir(pg,[FGV+'-1',FGV+'-4']);await pg.evaluate(id=>next(id),FGV+'-4')
  ok(await pg.locator('#nativa .qAviso').isVisible()&&await pg.locator('#reader').isVisible()&&await pg.locator('#answers button').count()===5,'pendente mantém o caderno')
  await pg.locator('#onlyText').check();await pg.waitForSelector('.qOpcao')
  ok(await pg.evaluate(()=>pool().length)===1,'filtro de texto completo')
  /* Idiomas com progresso separado */
  await pg.evaluate(()=>{showExams('medicina-provas');vBookStart(6,1)});await pg.waitForSelector('#vTopics .qOpcao')
  ok((await pg.locator('#vTopics .qEnunciado').textContent()).includes('inglês'),'inglês')
  await pg.getByLabel('Língua estrangeira').selectOption('espanhol');await pg.waitForFunction(()=>document.querySelector('#vTopics .qEnunciado')?.textContent.includes('espanhol'))
  await pg.locator('#vTopics .qOpcao label').first().click();await pg.locator('#vTopics .qEnviar').click()
  assert.deepEqual(await pg.evaluate(()=>Object.keys(vCache)),['6-1-es']);passou++
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 { /* Recursos da versão do Cloudflare com a questão em texto: simulado, metas, histórico, comentários e provas novas. */
  const pg=await nova(390)
  await pg.goto(base+'/#medicina');await pg.waitForFunction(()=>typeof el==='function'&&!el('vest').hidden&&!booting)
  await pg.evaluate(()=>{profileStore.setItem('arcosVestTemas1',JSON.stringify({'13-91':{ok:0}}));vGo('desempenho')})
  ok(await pg.evaluate(()=>vState().legacy['13-91'].ok)===0&&await pg.locator('#bErrors').isEnabled(),'treino antigo entra na revisão de erros')
  await pg.locator('#bCount').fill('7');await pg.locator('#bGoal button').click();ok(await pg.evaluate(()=>vState().goals.medicina.n)===7,'meta salva')
  await pg.evaluate(()=>{const q=vPool().get('13-138');vRound([q],'Simulado',10)});await pg.waitForSelector('#vTopics .qOpcao')
  ok(await pg.locator('.bTimer').isVisible(),'cronômetro com questão em texto')
  await pg.locator('#vTopics .qOpcao label').first().click();await pg.locator('#vTopics .qEnviar').click();await pg.waitForSelector('[data-again]')
  ok(await pg.evaluate(()=>vState().events.length===1&&vState().events[0].id==='13-138'&&vState().events[0].pick==='A'),'simulado registra uma resposta no histórico')
  await pg.evaluate(()=>vGo('desempenho'));ok((await pg.locator('.bLog').first().textContent()).includes('Questão 138'),'resposta aparece no desempenho')
  await pg.reload();await pg.waitForFunction(()=>typeof el==='function'&&!booting)
  ok(await pg.evaluate(()=>vState().events.length===1&&vState().goals.medicina.n===7),'histórico e meta mantidos após recarregar')
  assert.deepEqual(await pg.evaluate(()=>{const q={id:'13-137',paper:examLists.medicina[13]};return Object.keys(vestNotes(q,'B')||{})}),[...'ABCDE']);passou++
  await pg.evaluate(()=>{const p={lote:199,areas:['medicina'],instituicao:'Amostra',ano:'2000',etapa:'Teste',descricao:'Amostra',prova:'https://exemplo.invalid/a.pdf',gabarito:'https://exemplo.invalid/a.pdf',fonte:'https://exemplo.invalid/',inicio:11,respostas:'ABX',espanhol:'BBX',inicioEspanhol:11,temas:{bio:'11-12'},paginas:[2,2,2],paginasEspanhol:[3]};examLists.medicina.push(p);vCatalog.push([199,p.temas,p.paginas,p.paginasEspanhol,p]);vBookStart(examLists.medicina.length-1)})
  assert.deepEqual(await pg.evaluate(()=>vSession.items.map(q=>[q.id,q.language])),[['199-11',true],['199-12',false]]);passou++
  await pg.waitForSelector('.vBody .vFile');ok(await pg.locator('#vTopics .qAviso').count()===1,'prova nova sem texto cai na leitura automática com aviso')
  assert.deepEqual(await pg.evaluate(()=>{const contar=ArcosQuestao.contar,tem=ArcosQuestao.tem;ArcosQuestao.contar=()=>1;ArcosQuestao.tem=(l,n)=>n===12;vBookStart(examLists.medicina.length-1);ArcosQuestao.contar=contar;ArcosQuestao.tem=tem;return vSession.items.map(q=>q.n)}),[12]);passou++ // pendente de prova nova fica fora
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 { /* Sem lotes publicados, tudo continua como antes. */
  const pg=await nova(390,false);await abrir(pg,[FGV+'-1']);await pg.waitForSelector('#answers button')
  await pg.locator('#answers button').first().click();ok(await pg.locator('#explain .option').count()===5,'fluxo antigo preservado')
  await pg.evaluate(()=>{showExams('administracao');vStart('mat')});await pg.waitForSelector('.vBody .vFile')
  ok(await pg.locator('#vTopics .qAviso').isVisible()&&await pg.locator('.vOriginal').isVisible(),'pendente do vestibular avisa e oferece o original')
  assert.deepEqual(pg.erros,[]);await pg.context().close()
 }
 if(process.env.PDFJS){ /* Prova pessoal: PDF de amostra em duas colunas, lido só no navegador. */
  const pg=await nova(390),fonte=await nav.newPage()
  const bloco=n=>'<div style="break-inside:avoid"><p><b>'+n+'.</b> Item de amostra número '+n+' criado para testar a leitura automática das duas colunas.</p>'+[...'ABCDE'].map(l=>'<p>('+l+') resposta '+l+' do item '+n+'</p>').join('')+'</div>'
  await fonte.setContent('<style>body{columns:2;font:12px Arial;margin:0;height:900px;column-fill:auto}p{margin:4px 0}</style>'+[1,2,3,4,5,6,7,8,9].map(bloco).join(''))
  const pdf=[...await fonte.pdf({format:'A4',margin:{top:'60px',bottom:'60px',left:'40px',right:'40px'}})]
  await pg.goto(base+'/#editais');await pg.waitForFunction(()=>typeof el==='function'&&!el('imports').hidden)
  await pg.evaluate(pdf=>{const file=new File([new Uint8Array(pdf)],'a.pdf',{type:'application/pdf'});registerBook({kind:'book',id:'pabc',file,keyFile:file,board:'Amostra',title:'Teste',year:2020,letters:'ABCDE',items:[{n:2,answer:'C',page:1,topic:'Teste · Item',support:null},{n:8,answer:'A',page:1,topic:'Teste · Item',support:null}]});start(6,['pabc-2','pabc-8'])},pdf)
  for(const n of [2,8]){
   await pg.evaluate(id=>next(id),'pabc-'+n);await pg.waitForSelector('.qOpcao',{timeout:15000})
   assert.deepEqual(await pg.locator('.qConteudo').allTextContents(),[...'ABCDE'].map(l=>'resposta '+l+' do item '+n));passou++
   ok(await pg.locator('.qAviso').isVisible(),'aviso de texto não revisado')
  }
  assert.deepEqual(pg.erros,[])
 }else console.log('Prova pessoal não testada: defina PDFJS.')
 await nav.close();servidor.close()
 console.log(passou+' verificações passaram.')
})().catch(e=>{console.error('Falhou após '+passou+' verificações:',e);process.exit(1)})
