/* E-mail diário sem rede: o banco e o Resend são simulados. Nenhum e-mail sai daqui. */
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {montar} from '../supabase/functions/emails-diarios/mensagem.js'
import {criar} from '../supabase/functions/emails-diarios/envio.js'
import {criar as criarSaida} from '../supabase/functions/sair-dos-emails/saida.js'
const raiz=new URL('..',import.meta.url),questoes=JSON.parse(readFileSync(new URL('supabase/functions/emails-diarios/questoes.json',raiz)))
const codigo='0b8f7a52-1c1e-4d8e-9a51-3f0f6f0f2a11'

/* As questões do e-mail continuam iguais às do site. */
const ids=new Set()
for(const [lista,qs] of Object.entries(questoes.listas))for(const q of qs){
 assert(!ids.has(q.id),'Repetida: '+q.id);ids.add(q.id)
 const [lote]=q.id.split('-'),site=JSON.parse(readFileSync(new URL('questoes/'+lote+'.json',raiz))).questoes.find(x=>x.id===q.id)
 assert(site&&site.status==='conferida'&&site.resposta===q.resposta,'Gabarito mudou no site: '+q.id+'. Rode ferramentas/emails-questoes.cjs')
 assert.deepEqual(q.enunciado,site.enunciado.map(b=>b.texto),lista+' '+q.id)
 assert.deepEqual(q.opcoes.map(o=>o[0]),site.opcoes.map(o=>o.id))
}

const [q1,q2]=questoes.listas.medicina,base={nome:'Ana Souza',numero:2,lista:'medicina',questao:q2,anterior:q1,total:questoes.total,sair:'https://arcoslab.com/sair-dos-emails.html#'+codigo}
let m=montar(base)
for(const t of [m.html,m.texto]){assert(t.includes('Olá, Ana.'));assert(t.includes(base.sair));assert(t.includes('/questao/'+q2.id+'/'));assert(t.includes('letra '+q1.resposta));assert(!/Premium|undefined|null|\[object/.test(t))}
assert(!montar({...base,numero:1,anterior:null}).html.includes('letra '+q2.resposta),'O e-mail não entrega o gabarito do dia')
for(const nome of ['<b>x</b>','http://golpe.example','',null,'Ganhe R$ 100'])assert(!/<b>x|golpe|R\$ 100/.test(montar({...base,nome}).html.split('</h1>')[0]))
m=montar({...base,oferta:{texto:'Conheça <o> Premium.',url:'https://arcoslab.com/#premium'}});assert(m.html.includes('Conheça &lt;o&gt; Premium.'))

/* Envio */
const env={SUPABASE_URL:'https://x.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'srv',RESEND_API_KEY:'re',EMAIL_REMETENTE:'Arcos Lab <teste@example.com>'},certo='s'.repeat(40)
const aluno=(n,extra={})=>({aluno:'a'+n,dia:'2026-12-29',email:`a${n}@example.com`,nome:'Bia',lista:'geral',posicao:0,numero:1,anterior:null,codigo,...extra})
async function rodada({fila=[],ligado=true,resend=()=>200,envio=env,segredo=certo,method='POST'}){
 const cartas=[],marcas=[],chamadas=[]
 const buscar=async(url,o)=>{
  chamadas.push(url);const corpo=JSON.parse(o.body)
  if(url.endsWith('/reservar_emails_diarios'))return Response.json({ligado,fila,oferta:null})
  if(url.endsWith('/conferir_segredo_dos_emails'))return Response.json(corpo.p_segredo===certo)
  if(url.endsWith('/marcar_email_diario')){marcas.push([corpo.p_aluno,corpo.p_estado]);return new Response(null,{status:204})}
  assert.equal(url,'https://api.resend.com/emails');cartas.push({...corpo,chave:o.headers['Idempotency-Key']})
  const s=resend(cartas.length);if(s===0)throw Error('rede');return Response.json({},{status:s})
 }
 const erro=console.error;console.error=()=>{}
 const r=await criar({env:envio,questoes,buscar,intervalo:0})(new Request('https://f.invalid/',{method,headers:{'x-envio-segredo':segredo}}))
 console.error=erro
 return {status:r.status,dados:await r.json(),cartas,marcas,chamadas}
}
let r=await rodada({segredo:'x'.repeat(40),fila:[aluno(1)]});assert.equal(r.status,401);assert.equal(r.chamadas.length,1)
r=await rodada({segredo:''});assert.equal(r.status,401);assert.equal(r.chamadas.length,0)
assert.equal((await rodada({method:'GET'})).status,405)
r=await rodada({envio:{...env,EMAIL_REMETENTE:''}});assert.equal(r.status,503);assert.equal(r.chamadas.length,1)
r=await rodada({ligado:false,fila:[aluno(1)]});assert.equal(r.cartas.length,0)
r=await rodada({fila:[aluno(1),aluno(2,{lista:'medicina',posicao:3,numero:4,anterior:q1.id})]})
assert.equal(r.dados.enviados,2);assert.deepEqual(r.marcas,[['a1','enviado'],['a2','enviado']])
assert.deepEqual(r.cartas.map(c=>c.to),[['a1@example.com'],['a2@example.com']]);assert.notEqual(r.cartas[0].chave,r.cartas[1].chave)
assert(r.cartas[1].html.includes('letra '+q1.resposta))
for(const c of r.cartas){assert.equal(c.headers['List-Unsubscribe'],`<https://x.supabase.co/functions/v1/sair-dos-emails?c=${codigo}>`);assert.equal(c.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click')}
r=await rodada({fila:[1,2,3].map(n=>aluno(n)),resend:n=>n===2?429:200})
assert.equal(r.cartas.length,2,'Para ao bater no limite');assert.deepEqual(r.marcas,[['a1','enviado'],['a2','falhou'],['a3','falhou']])
r=await rodada({fila:[1,2,3].map(n=>aluno(n)),resend:n=>[500,0,422][n-1]})
assert.deepEqual(r.marcas,[['a3','falhou']],'Resposta incerta fica reservada');assert.equal(r.dados.pendentes,2)

/* Saída da lista */
let pedidos=[]
const saida=status=>criarSaida({env,buscar:async(u,o)=>{pedidos.push(JSON.parse(o.body).p_codigo);return new Response(null,{status})}})
const url='https://f.invalid/sair?c='+codigo,erro=console.error;console.error=()=>{}
assert.equal((await saida(204)(new Request(url))).headers.get('Location'),'https://arcoslab.com/sair-dos-emails.html#'+codigo)
assert.equal(pedidos.length,0,'Abrir o link não tira ninguém da lista')
assert.equal((await saida(204)(new Request(url,{method:'POST',body:'List-Unsubscribe=One-Click'}))).status,200);assert.deepEqual(pedidos,[codigo])
assert.equal((await saida(204)(new Request('https://f.invalid/sair?c=1',{method:'POST'}))).status,400)
assert.equal((await saida(500)(new Request(url,{method:'POST'}))).status,503)
console.error=erro

const i=process.argv.indexOf('--previa')
if(i>0){
 writeFileSync(process.argv[i+1]+'/primeiro.html',montar({...base,numero:1,lista:'geral',questao:questoes.listas.geral[1],anterior:null}).html)
 writeFileSync(process.argv[i+1]+'/dia-seguinte.html',montar({...base,numero:2,lista:'geral',questao:questoes.listas.geral[4],anterior:questoes.listas.geral[1]}).html)
}
console.log('E-mail diário OK: '+ids.size+' questões, nenhum envio real')
