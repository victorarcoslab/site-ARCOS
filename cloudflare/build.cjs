// Cloudflare Pages build. Keep the existing Netlify build available for rollback.
const fs = require('node:fs')
const assert = require('node:assert/strict')
require('../publicar.cjs')
const out = (name, data) => fs.writeFileSync('public/'+name, data)
const read = name => fs.readFileSync(name,'utf8')
const catalog = Object.create(null)
for (const line of read('_redirects').trim().split(/\r?\n/)) {
  const [path,src,code,...rest] = line.trim().split(/\s+/)
  assert.match(path,/^\/cadernos\/[a-f0-9]{12}\.pdf$/)
  const url = new URL(src)
  assert(url.protocol === 'https:' && !url.username && !url.password && !url.port)
  assert(code === '200' && !rest.length && !catalog[path])
  catalog[path] = url.href
}
const html = read('public/index.html')
const vestPapers=JSON.parse(html.split('const examLists=')[1].split('\n')[0]).medicina
for(const [i,p] of vestPapers.entries()){
 if(!p.respostas)continue
 const url=new URL(p.prova)
 assert(url.protocol==='https:' && !url.username && !url.password && !url.port && url.pathname.endsWith('.pdf'))
 catalog['/cadernos/vest-'+i+'.pdf']=i===0?[url.href,'https://www.fuvest.br/arquivos/vestibular/fuvest2027-fase1-V1.pdf']:url.href
}
// Provas acrescentadas em provas-*.js usam o número do lote no caminho do caderno.
const addedPapers={}
require('node:vm').runInNewContext(read('public/'+html.match(/src="\/(acervo-[a-f0-9]+\.js)"/)[1]),{window:addedPapers})
for(const [,src] of html.matchAll(/<script src="\/(provas-[a-z]+\.js)"/g))require('node:vm').runInNewContext(read('public/'+src),{window:addedPapers})
for(const p of addedPapers.ArcosProvas||[]){
 const url=new URL(p.prova),path='/cadernos/vest-'+p.lote+'.pdf'
 assert(Number.isInteger(p.lote) && p.lote>13 && !catalog[path],'Lote inválido ou repetido: '+p.lote)
 assert(url.protocol==='https:' && !url.username && !url.password && !url.port)
 if(url.pathname.toLowerCase().endsWith('.pdf'))catalog[path]=url.href
}
// Acervo original e cadernos de provas-concursos.js.
const {books,topics} = addedPapers.ArcosData
for (const book of books) assert(catalog['/cadernos/'+book.id+'.pdf'], 'Caderno ausente: '+book.id)
const seen = new Set()
for (const b of books) {
 assert(b.board && b.year && b.rows.length && b.letters, 'Metadados ausentes: '+b.id)
 for (const [n,answer,page,t] of b.rows) {
  const id=b.id+'-'+n
  assert(!seen.has(id),'Questão repetida: '+id)
  seen.add(id)
  assert(answer && b.letters.includes(answer) && topics[t] && Number(page)>0,'Gabarito, tema ou página inválidos: '+id)
 }
}
console.log(seen.size+' questões com referência de tema, página e gabarito')
const pathUtil = require('node:path')
const routes = ["marcenaria","cc-arq-office","dicadavizinha","gunner-numbers-uploader","naokius","paraguay-house","presidente-prudente-house","ugc","white-house-apartment","marcenaria/studio"]
for (const dir of routes) {
  const page = read('public/'+dir+'/index.html')
  for(const [,ref] of page.matchAll(/(?:src|href|poster)=["']([^"']+)["']/gi)){
    const url = new URL(ref,'https://site.invalid/'+dir+'/')
    if(url.origin !== 'https://site.invalid') continue
    const target = pathUtil.join('public', decodeURIComponent(url.pathname), url.pathname.endsWith('/')?'index.html':'')
    assert(fs.statSync(target).isFile(), 'Recurso ausente: '+target)
  }
}
const paginas=require('../ferramentas/paginas-questao.cjs').gerar()
// Questão igual em dois cadernos conta uma vez só nos totais por assunto.
const indiceQuestoes=JSON.parse(read('public/questoes/indice.json'))
out('questoes/indice.json',JSON.stringify({...indiceQuestoes,repetidas:[...new Set(paginas.desvios.map(l=>l.split('/')[2].trim()))]}))
console.log(paginas.paginas+' páginas de questão, '+paginas.comentadas+' com explicação por alternativa')
let arquivos=0
for(const name of fs.readdirSync('public',{recursive:true})){
 assert(!/(^|[\\/])(?:\.git|\.env(?:\..*)?|node_modules)(?:[\\/]|$)|\.(?:pem|key|sql|sqlite|bak|pfx|dump)$/i.test(name),'Arquivo privado: '+name)
 const meta = fs.lstatSync(pathUtil.join('public',name))
 assert(!meta.isSymbolicLink(),'Link simbólico: '+name)
 if(meta.isFile())arquivos++
 if(meta.isFile())assert(meta.size<=25*1024*1024,'Arquivo acima do limite do Pages: '+name)
}
// O plano gratuito do Pages aceita 20.000 arquivos por site.
assert(arquivos<19500,'Perto do limite de arquivos do Pages: '+arquivos)
console.log(arquivos+' arquivos. Rotas verificadas',routes)
// www is redirected by the zone rule, before Pages.
// As rotas dos PDFs ficam no Worker. Aqui entram só os endereços de questões repetidas.
fs.writeFileSync('public/_redirects',paginas.desvios.join('\n')+'\n')
if(fs.existsSync('public/CNAME')) fs.unlinkSync('public/CNAME')
out('_routes.json',JSON.stringify({version:1,include:['/cadernos/*'],exclude:[]}))
out('_worker.js','const catalog = '+JSON.stringify(catalog)+'\n'+read('cloudflare/pdf.mjs'))
out('_headers',`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'
/versao.json
  Cache-Control: no-store
/leitor
  X-Robots-Tag: noindex
/ativar
  X-Robots-Tag: noindex
https://:project.pages.dev/*
  X-Robots-Tag: noindex
https://:preview.arcoslab.pages.dev/*
  X-Robots-Tag: noindex
`)
// Keep authentication on its original host during the front-end staging phase.
// The preview has no access to live accounts. The final cutover requires a separate API release.
const start = html.indexOf(' if(appService){',html.indexOf('async function fetchBook('))
const end = html.indexOf(' for(const url of (appService?',start)
assert(start>0 && end>start)
const page = (html.slice(0,start)+html.slice(end)).replace("appService?[b.url]:['/cadernos/'+b.id+'.pdf',b.url]", "['/cadernos/'+b.id+'.pdf',b.url]")
.replace("warning?'Sem conexão com a conta · Visitante'", "location.hostname.endsWith('.pages.dev')?'Prévia · Progresso apenas neste navegador':warning?'Sem conexão com a conta · Visitante'")
assert(page.includes("for(const url of (['/cadernos/"))
const rev=process.env.CF_PAGES_COMMIT_SHA || 'local'
assert(/^(?:local|[a-f0-9]{40})$/.test(rev))
const checked=Object.values(JSON.parse(read('public/questoes/indice.json')).lotes).reduce((n,x)=>n+x.length,0)
out('versao.json',JSON.stringify({versao:rev.slice(0,12),questoes:seen.size,emTexto:checked,cadernos:books.length}))
out('index.html',page.replace('<title>','<meta name="generator" content="Arcos Lab · Cloudflare Pages"><title>'))
console.log(books.length+' cadernos validados')
// Páginas de entrada, mapa do site, robots.txt e 404. Ver ferramentas/LEIAME-SEO.md.
const entrada=require('../ferramentas/paginas.cjs').gerar({enderecoQuestao:paginas.endereco})
console.log(entrada.paginas.length+' páginas de entrada, '+entrada.publicas.length+' no mapa do site')
