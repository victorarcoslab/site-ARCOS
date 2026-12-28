// Confere as páginas próprias das questões em public/questao/.
import assert from 'node:assert/strict'
import fs from 'node:fs'
const ids=fs.readdirSync('public/questao',{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name),existe=new Set(ids)
const mapa=[...fs.readFileSync('public/sitemap-questoes.xml','utf8').matchAll(/<loc>https:\/\/arcoslab\.com\/questao\/([\w-]+)\/<\/loc>/g)].map(m=>m[1])
assert.deepEqual([...mapa].sort(),[...ids].sort(),'O mapa e as páginas não batem')
const desvios=new Map(fs.readFileSync('public/_redirects','utf8').trim().split('\n').filter(Boolean).map(l=>l.split(' ')).map(([a,b])=>[a.split('/')[2],b.split('/')[2]]))
for(const [de,para] of desvios)assert(!existe.has(de)&&existe.has(para),'Desvio inválido: '+de)
let publicadas=0,explicadas=0
for(const [lote,chaves] of Object.entries(JSON.parse(fs.readFileSync('public/questoes/indice.json')).lotes)){
 const porId=new Map(JSON.parse(fs.readFileSync('public/questoes/'+lote+'.json')).questoes.map(q=>[q.id,q]))
 for(const chave of chaves){
  const id=lote+'-'+chave;publicadas++
  if(desvios.has(id))continue
  assert(existe.has(id),'Questão sem página: '+id)
  const p=fs.readFileSync('public/questao/'+id+'/index.html','utf8'),q=porId.get(id)
  assert(p.includes('<link rel="canonical" href="https://arcoslab.com/questao/'+id+'/">'),id+': canonical')
  assert(p.includes('data-resposta="'+q.resposta+'"'),id+': gabarito')
  assert.equal((p.match(/class="qOpcao"/g)||[]).length,q.opcoes.length,id+': alternativas')
  const motivos=(p.match(/class="qMotivo"/g)||[]).length
  assert(motivos===0||motivos===q.opcoes.length,id+': explicações incompletas')
  if(motivos)explicadas++
  assert(!/undefined|\[object/.test(p.replace(/<script[\s\S]*?<\/script>/g,'')),id+': conteúdo quebrado')
  for(const [,alvo] of p.matchAll(/href="\/questao\/([\w-]+)\/"/g))assert(existe.has(alvo),id+': link para página ausente '+alvo)
 }
}
console.log(ids.length+' páginas para '+publicadas+' questões, '+explicadas+' com explicação por alternativa')
