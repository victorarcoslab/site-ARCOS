/* E-mail diário sem rede: o banco e o Resend são simulados. Nenhum e-mail sai daqui. */
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {montar} from '../supabase/functions/emails-diarios/mensagem.js'
import {criar} from '../supabase/functions/emails-diarios/envio.js'
import {criar as criarSaida} from '../supabase/functions/sair-dos-emails/saida.js'
import {candidatas,perfil} from '../supabase/functions/emails-diarios/escolha.js'
const raiz=new URL('..',import.meta.url),listas=JSON.parse(readFileSync(new URL('emails-listas.json',raiz)))
const codigo='0b8f7a52-1c1e-4d8e-9a51-3f0f6f0f2a11'
const arquivo=lote=>JSON.parse(readFileSync(new URL('questoes/'+lote+'.json',raiz)))

/* Toda questão da lista existe no site, conferida e sem figura. */
const ids=new Set()
for(const [lote,[nome,...grupos]] of Object.entries(listas.lotes)){
 const qs=new Map(arquivo(lote).questoes.map(q=>[q.id,q]));assert(nome&&grupos.length===2)
 for(const n of grupos.flat()){
  const q=qs.get(lote+'-'+n);assert(!ids.has(lote+'-'+n));ids.add(lote+'-'+n)
  assert(q?.status==='conferida'&&q.opcoes.some(o=>o.id===q.resposta)&&q.enunciado.every(b=>b.tipo==='p'),'Mudou no site: '+lote+'-'+n+'. Rode ferramentas/emails-questoes.cjs')
 }
}
/* Cada prova começa pelas próprias questões; sem elas, pelas da mesma área. */
const primeiros=(lista,n=10)=>candidatas(listas,lista).slice(0,n).map(id=>listas.lotes[id.slice(0,id.lastIndexOf('-'))][0])
for(const k of [...Object.keys(listas.provas),'geral','medicina','administracao','concurso','caderno-que-nao-existe','outra']){
 const c=candidatas(listas,k);assert(c.length>=150&&new Set(c).size===c.length&&c.every(id=>ids.has(id)),k+' '+c.length)
}
assert(primeiros('concurso-2',40).every(n=>/arquitet.*Vunesp/i.test(n)),'CDHU: provas de arquiteto da mesma banca')
assert(primeiros('concurso-0',100).every(n=>/arquitet/i.test(n)))
for(const [k,r] of [['fuvest',/^FUVEST/],['insper',/^Insper/],['fgv',/^FGV/],['einstein',/Einstein/],['enem',/^ENEM/],['geral',/^ENEM/],['unicamp',/^Unicamp/]])assert(primeiros(k).every(n=>r.test(n)),k+' '+primeiros(k))
assert(primeiros('caderno-tj-pi-arquiteto').every(n=>/TJ-PI/.test(n)));assert(perfil(listas,'caderno-que-nao-existe').familia==='concurso')

const ler=id=>{const lote=id.slice(0,id.lastIndexOf('-')),q=arquivo(lote).questoes.find(q=>q.id===id);return {id,prova:listas.lotes[lote][0],enunciado:q.enunciado.map(b=>b.texto),opcoes:q.opcoes.map(o=>[o.id,o.conteudo.flatMap(b=>b.texto)]),resposta:q.resposta}}
const [q1,q2]=candidatas(listas,'concurso-2').map(ler),base={nome:'Ana Souza',numero:2,perfil:perfil(listas,'concurso-2'),questao:q2,anterior:q1,total:listas.total,sair:'https://arcoslab.com/sair-dos-emails.html#'+codigo}
let m=montar(base)
for(const t of [m.html,m.texto]){assert(t.includes('Olá, Ana.'));assert(t.includes(base.sair));assert(t.includes('/questao/'+q2.id+'/'));assert(t.includes('letra '+q1.resposta));assert(!/Premium|undefined|null|\[object/.test(t))}
assert(!montar({...base,numero:1,anterior:null}).html.includes('letra '+q2.resposta),'O e-mail não entrega o gabarito do dia')
for(const nome of ['<b>x</b>','http://golpe.example','',null,'Ganhe R$ 100'])assert(!/<b>x|golpe|R\$ 100/.test(montar({...base,nome}).html.split('</h1>')[0]))
m=montar({...base,oferta:{texto:'Conheça <o> Premium.',url:'https://arcoslab.com/#premium'}});assert(m.html.includes('Conheça &lt;o&gt; Premium.'))

/* Envio */
const env={SUPABASE_URL:'https://x.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'srv',RESEND_API_KEY:'re',EMAIL_REMETENTE:'Arcos Lab <teste@example.com>'},certo='s'.repeat(40)
const aluno=(n,extra={})=>({aluno:'a'+n,dia:'2026-12-29',email:`a${n}@example.com`,nome:'Bia',lista:'concurso-2',vistas:[],numero:1,anterior:null,codigo,...extra})
async function rodada({fila=[],ligado=true,resend=()=>200,envio=env,site=()=>200,lista=()=>200,segredo=certo,method='POST'}){
 const cartas=[],marcas=[],chamadas=[]
 const buscar=async(url,o)=>{
  if(url==='https://arcoslab.com/emails-listas.json'){const s=lista();return s===200?Response.json(listas):new Response('',{status:s})}
  if(url.startsWith('https://arcoslab.com/questoes/')){const s=site(url);return s===200?Response.json(arquivo(url.split('/').pop().slice(0,-5))):new Response('',{status:s})}
  chamadas.push(url);const corpo=JSON.parse(o.body)
  if(url.endsWith('/reservar_emails_diarios'))return Response.json({ligado,fila,oferta:null})
  if(url.endsWith('/conferir_segredo_dos_emails'))return Response.json(corpo.p_segredo===certo)
  if(url.endsWith('/marcar_email_diario')){marcas.push([corpo.p_aluno,corpo.p_estado,...(corpo.p_estado==='enviado'?[corpo.p_detalhe]:[])]);return new Response(null,{status:204})}
  assert.equal(url,'https://api.resend.com/emails');cartas.push({...corpo,chave:o.headers['Idempotency-Key']})
  const s=resend(cartas.length);if(s===0)throw Error('rede');return Response.json({},{status:s})
 }
 const erro=console.error;console.error=()=>{}
 const r=await criar({env:envio,buscar,intervalo:0})(new Request('https://f.invalid/',{method,headers:{'x-envio-segredo':segredo}}))
 console.error=erro
 return {status:r.status,dados:await r.json(),cartas,marcas,chamadas}
}
let r=await rodada({segredo:'x'.repeat(40),fila:[aluno(1)]});assert.equal(r.status,401);assert.equal(r.chamadas.length,1)
r=await rodada({segredo:''});assert.equal(r.status,401);assert.equal(r.chamadas.length,0)
assert.equal((await rodada({method:'GET'})).status,405)
r=await rodada({envio:{...env,EMAIL_REMETENTE:''}});assert.equal(r.status,503);assert.equal(r.chamadas.length,1)
r=await rodada({ligado:false,fila:[aluno(1)]});assert.equal(r.cartas.length,0)
r=await rodada({fila:[aluno(1),aluno(2,{numero:2,vistas:[q1.id],anterior:q1.id})]})
assert.equal(r.dados.enviados,2);assert.deepEqual(r.marcas,[['a1','enviado',q1.id],['a2','enviado',q2.id]])
assert.deepEqual(r.cartas.map(c=>c.to),[['a1@example.com'],['a2@example.com']]);assert.notEqual(r.cartas[0].chave,r.cartas[1].chave)
assert(r.cartas[1].html.includes('letra '+q1.resposta))
for(const c of r.cartas){assert.equal(c.headers['List-Unsubscribe'],`<https://x.supabase.co/functions/v1/sair-dos-emails?c=${codigo}>`);assert.equal(c.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click')}
r=await rodada({fila:[1,2,3].map(n=>aluno(n)),resend:n=>n===2?429:200})
assert.equal(r.cartas.length,2,'Para ao bater no limite');assert.deepEqual(r.marcas,[['a1','enviado',q1.id],['a2','falhou'],['a3','falhou']])
r=await rodada({fila:[1,2,3].map(n=>aluno(n)),resend:n=>[500,0,422][n-1]})
assert.deepEqual(r.marcas,[['a3','falhou']],'Resposta incerta fica reservada');assert.equal(r.dados.pendentes,2)
r=await rodada({fila:[aluno(1)],site:()=>503});assert.equal(r.dados.pendentes,1);assert.equal(r.marcas.length+r.cartas.length,0,'Site fora do ar: tenta na próxima rodada')
r=await rodada({fila:[aluno(1)],lista:()=>404});assert.equal(r.status,503);assert(!r.chamadas.some(u=>u.endsWith('/reservar_emails_diarios')),'Sem a lista, não gasta a vez do aluno')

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
 writeFileSync(process.argv[i+1]+'/primeiro.html',montar({...base,numero:1,questao:q1,anterior:null}).html)
 writeFileSync(process.argv[i+1]+'/dia-seguinte.html',montar(base).html)
}
console.log('E-mail diário OK: '+ids.size+' questões, nenhum envio real')
