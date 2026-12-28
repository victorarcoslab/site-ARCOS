import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {default:worker}=await import('data:text/javascript;base64,'+readFileSync('public/_worker.js').toString('base64'))
const call=(path,method='GET')=>worker.fetch(new Request('https://site.invalid'+path,{method,headers:{Cookie:'test=1'}}),{ASSETS:{fetch(){return new Response('static')}}})
assert.equal(await (await call('/marcenaria/')).text(),'static')
assert.equal((await call('/cadernos/unknown')).status,404)
assert.equal((await call('/cadernos/test.pdf','POST')).status,405)
globalThis.fetch=async (url,o)=>{assert.equal(o.headers.Cookie,undefined);assert.equal(o.redirect,'manual');return new Response('%PDF-1.7',{headers:{'Content-Type':'application/pdf'}})}
const sample=readFileSync('_redirects','utf8').trim().split(/\s+/)[0]
const ok=await call(sample)
assert.equal(ok.status,200)
assert.equal(await ok.text(),'%PDF-1.7')
globalThis.fetch=async()=>new Response('<html>',{headers:{'Content-Type':'text/html'}})
assert.equal((await call(sample)).status,502)
console.log('PDF checks OK')
const home=readFileSync('public/index.html','utf8')
const {Script}=await import('node:vm')
for(const [,attrs,code] of home.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 if(/\btype\s*=/i.test(attrs))continue
 const src=attrs.match(/src="(\/[^"]+)"/)?.[1]
 new Script(src?readFileSync('public'+src,'utf8'):code,{filename:src||'index.html'})
}
for(const area of ['#medicina','#adm','#concursos'])assert(home.includes(area),area)
assert(home.includes('Arcos Lab · Cloudflare Pages'))
assert(home.includes("const appService=['https://arcoslab.com','https://www.arcoslab.com'].includes(location.origin)?'https://arcoslab.netlify.app':''"),'Confira os domínios autorizados antes de trocar a API')
assert(home.includes('Prévia · Progresso apenas neste navegador'))
const desvios=readFileSync('public/_redirects','utf8').trim().split('\n').filter(Boolean)
assert(desvios.length<=2000&&desvios.every(l=>/^\/questao\/[\w-]+\/? \/questao\/[\w-]+\/ 301$/.test(l)),'O _redirects publicado só leva questões repetidas à página principal')
assert(JSON.parse(readFileSync('public/versao.json')).questoes>0)
console.log('Scripts, áreas de estudo, versão e rotas OK')

await import('./vest.mjs')
await import('./paginas.mjs')
await import('./seo.mjs')
