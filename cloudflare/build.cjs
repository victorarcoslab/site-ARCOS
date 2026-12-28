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
const bank = read('public/'+html.match(/src="\/(acervo-[a-f0-9]+\.js)"/)[1])
const books = JSON.parse(bank.slice(bank.indexOf('{'),bank.lastIndexOf('}')+1)).books
for (const book of books) assert(catalog['/cadernos/'+book.id+'.pdf'], 'Caderno ausente: '+book.id)
const pathUtil = require('node:path')
const routes = ["marcenaria","cc-arq-office","dicadavizinha","naokius","paraguay-house","presidente-prudente-house","ugc","white-house-apartment","marcenaria/studio"]
for (const dir of routes) {
  const page = read('public/'+dir+'/index.html')
  for(const [,ref] of page.matchAll(/(?:src|href|poster)=["']([^"']+)["']/gi)){
    const url = new URL(ref,'https://site.invalid/'+dir+'/')
    if(url.origin !== 'https://site.invalid') continue
    const target = pathUtil.join('public', decodeURIComponent(url.pathname), url.pathname.endsWith('/')?'index.html':'')
    assert(fs.statSync(target).isFile(), 'Recurso ausente: '+target)
  }
}
for(const name of fs.readdirSync('public',{recursive:true})){
 const meta = fs.statSync(pathUtil.join('public',name))
 if(meta.isFile())assert(meta.size<=25*1024*1024,'Arquivo acima do limite do Pages: '+name)
}
console.log('Rotas verificadas',routes)
out('_redirects','https://www.arcoslab.com/* https://arcoslab.com/:splat 301\n')
if(fs.existsSync('public/CNAME')) fs.unlinkSync('public/CNAME')
out('_routes.json',JSON.stringify({version:1,include:['/cadernos/*'],exclude:[]}))
out('_worker.js','const catalog = '+JSON.stringify(catalog)+'\n'+read('cloudflare/pdf.mjs'))
out('_headers',`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'
https://:project.pages.dev/*
  X-Robots-Tag: noindex
`)
// Keep authentication on its original host during the front-end staging phase.
// The preview has no access to live accounts. The final cutover requires a separate API release.
const start = html.indexOf(' if(appService){',html.indexOf('async function fetchBook('))
const end = html.indexOf(' for(const url of (appService?',start)
assert(start>0 && end>start)
const page = (html.slice(0,start)+html.slice(end)).replace("appService?[b.url]:['/cadernos/'+b.id+'.pdf',b.url]", "['/cadernos/'+b.id+'.pdf',b.url]")
assert(page.includes("for(const url of (['/cadernos/"))
out('index.html',page.replace('<title>','<meta name="generator" content="Arcos Lab · Cloudflare Pages"><title>'))
console.log(books.length+' cadernos validados')
