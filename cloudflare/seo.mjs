/* Confere o que o Google recebe: endereços, títulos, descrições, links internos e mapa do site. */
import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs'
import {createRequire} from 'node:module'
const {enderecoAssunto,enderecoProva}=createRequire(import.meta.url)('../ferramentas/enderecos.cjs')
const {catalogo}=createRequire(import.meta.url)('../ferramentas/catalogo.cjs')
const SITE='https://arcoslab.com',ler=f=>readFileSync('public/'+f,'utf8')
const arquivo=url=>'public'+url+(url.endsWith('/')?'index.html':'')
const paginas=[]
const andar=dir=>{for(const f of readdirSync('public/'+dir)){const c=dir+'/'+f;if(statSync('public/'+c).isDirectory())andar(c);else if(f==='index.html')paginas.push('/'+dir+'/')}}
for(const dir of ['provas','vestibulares','concursos','assuntos'])andar(dir)
const titulos=new Map(),mapa=new Set([...ler('sitemap-paginas.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1].replace(SITE,'')))
for(const url of [...paginas,'/404.html']){
 const html=readFileSync(arquivo(url),'utf8'),titulo=html.match(/<title>([^<]+)<\/title>/)?.[1]
 assert(titulo&&!titulos.has(titulo),'Título ausente ou repetido: '+url+' '+titulos.get(titulo));titulos.set(titulo,url)
 assert(/<meta name="description" content="[^"]{40,}"/.test(html),'Descrição ausente: '+url)
 assert.equal(html.match(/<h1>/g)?.length,1,'H1: '+url)
 assert(!/undefined|\bNaN\b|\[object/.test(html.replace(/<li>[\s\S]*?<\/li>/g,'')),'Dado ausente: '+url)
 const fechada=html.includes('content="noindex"')
 assert.equal(html.includes('rel="canonical" href="'+SITE+url+'"'),!fechada,'Canonical: '+url)
 if(url!=='/404.html')assert.equal(mapa.has(url),!fechada,'Mapa do site: '+url)
 JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
 for(const [,ref] of html.matchAll(/(?:href|src)="(\/[^"#]*)[^"]*"/g))assert(existsSync(arquivo(ref)),'Link quebrado em '+url+': '+ref)
}
for(const url of mapa)assert(existsSync(arquivo(url)),'Endereço do mapa sem página: '+url)
for(const [id,l] of Object.entries(catalogo().lotes)){
 const p=enderecoProva(id)
 if(p&&existsSync('questoes/'+id+'.json'))assert(existsSync(arquivo(p)),'Prova sem página: '+p)
 for(const q of Object.values(l.questoes)){const a=q.tema&&enderecoAssunto(q.tema);if(a)assert(existsSync(arquivo(a)),'Assunto sem página: '+a)}
}
const inicio=ler('index.html')
assert(inicio.includes('<link rel="canonical" href="'+SITE+'/">')&&inicio.includes('<title>Arcos Lab: o método mais eficiente'))
assert(/<head>[\s\S]*<meta name="google-site-verification"[\s\S]*<\/head><body>/.test(inicio),'O Google só aceita o código dentro de <head> escrito no arquivo')
assert(inicio.includes('<meta name="google-site-verification" content="'),'Falta o código do Search Console na página inicial')
for(const [,ref] of inicio.slice(inicio.indexOf('id="siteLinks"')).split('</nav>')[0].matchAll(/href="([^"]+)"/g))assert(existsSync(arquivo(ref)),'Link da página inicial: '+ref)
assert(ler('robots.txt').includes('Sitemap: '+SITE+'/sitemap.xml'))
assert(ler('sitemap.xml').includes('/sitemap-paginas.xml'))
const total=readdirSync('public',{recursive:true}).filter(f=>statSync('public/'+f).isFile()).length
assert(total<=20000,'Acima do limite de 20.000 arquivos do Cloudflare Pages: '+total)
console.log(paginas.length+' páginas de entrada, títulos, links internos e mapa do site OK · '+total+' arquivos')
