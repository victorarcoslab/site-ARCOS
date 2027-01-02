// Real PostgreSQL, simulated Asaas and Supabase HTTP. Creates and drops its own database.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {assinatura,webhook} from '../supabase/functions/_shared/premium.ts'

const DB='arcos_premium_teste'
const psql=(sql,db=DB)=>execFileSync('psql',['-XqAt','-v','ON_ERROR_STOP=1','-d',db],{input:sql,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim()
psql(`DROP DATABASE IF EXISTS ${DB}`,'postgres');psql(`CREATE DATABASE ${DB}`,'postgres')
psql(`DO $$ BEGIN CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; EXCEPTION WHEN duplicate_object THEN END $$;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon,authenticated,service_role;
CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY)`)
psql(readFileSync('supabase/migrations/20261230000100_premium.sql','utf8'))

const people={ana:'00000000-0000-4000-8000-000000000001',bia:'00000000-0000-4000-8000-000000000002',caio:'00000000-0000-4000-8000-000000000003',davi:'00000000-0000-4000-8000-000000000004'}
for(const id of Object.values(people))psql(`INSERT INTO auth.users VALUES('${id}')`)
const env={SUPABASE_URL:'https://banco.invalid',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_teste"}',ASAAS_API_KEY:'chave-teste'}
const hooks=[]

const links={},subs={},charges={}
let serial=0,asaasDown=false,created=[]
const json=(data,status=200)=>new Response(JSON.stringify(data),{status})
globalThis.fetch=async(url,o={})=>{
 url=new URL(url)
 if(url.pathname==='/auth/v1/user'){
  const id=people[o.headers.Authorization.slice(7)]
  return id?json({id,email_confirmed_at:'2026-12-28'}):json({},401)
 }
 if(url.hostname==='banco.invalid'){
  assert.equal(o.headers.apikey,'sb_secret_teste');assert.equal(o.headers.Authorization,undefined)
  const args=Object.entries(JSON.parse(o.body)).map(([k,v])=>k+'=>'+(v===null?'NULL':`'${String(v).replaceAll("'","''")}'`)).join(',')
  try{return new Response(psql(`SET ROLE service_role; SELECT to_jsonb(public.${url.pathname.split('/').pop()}(${args}))`)||'null')}
  catch(e){return json({code:/ainda não está|Muitas tentativas/.test(e.stderr)?'P0001':'XX000',message:e.stderr.match(/ERROR:\s+(.*)/)?.[1]},400)}
 }
 assert.equal(url.origin+'/v3','https://api-sandbox.asaas.com/v3')
 assert.equal(o.headers.access_token,'chave-teste')
 if(asaasDown)return json({},503)
 const [,,kind,id]=url.pathname.split('/')
 if(kind==='myAccount')return json({email:'conta@asaas.invalid'})
 if(kind==='webhooks'){
  if(o.method==='GET')return json({data:hooks.map(({authToken,...h})=>h)})
  const body=JSON.parse(o.body)
  if(o.method==='POST'){assert.ok(body.email&&body.url);hooks.push({id:'hook'+ ++serial,...body});return json(hooks.at(-1))}
  return json(Object.assign(hooks.find(h=>h.id===id),body))
 }
 if(kind==='paymentLinks'&&o.method==='POST'){
  assert.equal(hooks.length,1)
  const body=JSON.parse(o.body)
  if(body.callback&&!body.callback.successUrl.startsWith('https://arcoslab.com/'))return json({errors:[{code:'invalid_object'}]},400)
  const link={id:'link'+ ++serial,url:'https://sandbox.asaas.com/c/'+serial,deleted:false}
  links[link.id]=link;created.push(body);return json(link)
 }
 const item={paymentLinks:links,subscriptions:subs,payments:charges}[kind]?.[id]
 if(!item)return json({},404)
 if(o.method==='DELETE'){
  item.deleted=true
  if(kind==='subscriptions')for(const c of Object.values(charges))if(c.subscription===id&&c.status==='PENDING')c.deleted=true
 }
 return json(item)
}
const call=async(who,acao,origin='https://arcoslab.com')=>{
 const answer=await assinatura(new Request('https://f.invalid',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+who},body:JSON.stringify({acao})}),env)
 return {status:answer.status,...await answer.json()}
}
const warn=async(body,token=hooks[0].authToken)=>(await webhook(new Request('https://f.invalid',{method:'POST',headers:{'asaas-access-token':token},body:JSON.stringify(body)}),env)).status
const date=days=>psql(`SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date+(${days})`)
const linkOf=who=>psql(`SELECT link_id FROM assinaturas WHERE aluno='${people[who]}' AND encerrada_em IS NULL`)
const premium=who=>psql(`SELECT eh_premium('${people[who]}')`)==='t'
function fill(link,{due=0,status='PENDING',type='PIX',value=39.9,sub}={}){
 sub??='sub_'+ ++serial
 subs[sub]??={id:sub,paymentLink:link,status:'ACTIVE',deleted:false}
 const c={id:'pay_'+ ++serial,paymentLink:link,subscription:sub,status,value,billingType:type,dueDate:date(due),deleted:false,invoiceUrl:'https://sandbox.asaas.com/i/'+serial}
 charges[c.id]=c;return c
}
const tell=c=>warn({event:'X',payment:{id:c.id}})
const error=console.error;console.error=()=>{}

// Switched off, signed out, wrong origin.
assert.equal((await call('ana','assinar')).status,409);assert.equal(created.length,0)
assert.equal((await call('ninguem','estado')).status,401)
assert.equal((await call('ana','estado','https://outro.site')).status,403)
assert.equal((await call('ana','xyz')).status,400)
psql('UPDATE premium_ajustes SET ligado=true')

// Subscribe, pay by Pix, repeated and late notices.
// The first subscription registers the notice. A paused queue or a changed key is repaired in the same webhook.
const {url:hookUrl,authToken}=(await call('davi','assinar'),hooks[0])
assert.equal(hookUrl,'https://banco.invalid/functions/v1/asaas-webhook');assert.match(authToken,/^[0-9a-f]{64}$/)
Object.assign(hooks[0],{interrupted:true});await call('davi','recomecar');assert.equal(hooks[0].interrupted,false)
Object.assign(hooks[0],{name:'Arcos Lab antigo',authToken:'x'});await call('davi','recomecar');assert.equal(hooks[0].authToken,authToken)
await call('davi','cancelar');assert.equal(created.at(-1).callback.successUrl,'https://arcoslab.com/?premium=retorno')
await call('davi','assinar','https://preparacao.arcoslab.pages.dev');assert.equal(created.at(-1).callback,undefined)
await call('davi','cancelar');psql('DELETE FROM assinaturas');created=[]
const [one,two]=await Promise.all([call('ana','assinar'),call('ana','assinar')])
assert.equal(one.url,two.url);assert.equal(Object.values(links).filter(l=>!l.deleted).length,1)
assert.deepEqual([created[0].value,created[0].billingType,created[0].chargeType,created[0].limit],[39.9,'UNDEFINED','RECURRENT',1])
assert.equal((await call('ana','estado')).situacao,'aguardando')
const first=fill(linkOf('ana'))
assert.equal(await tell(first),200);assert.equal(premium('ana'),false)
assert.equal((await call('ana','assinar')).url,first.invoiceUrl)
// A notice that claims a payment does not grant access.
await warn({event:'PAYMENT_RECEIVED',payment:{...first,status:'RECEIVED'}});assert.equal(premium('ana'),false)
first.status='RECEIVED'
assert.equal(await tell(first),200);assert.equal(await tell(first),200)
assert.equal(premium('ana'),true);assert.equal((await call('ana','estado')).situacao,'ativa')
assert.equal((await call('ana','assinar')).status,409);assert.equal((await call('ana','recomecar')).status,409)
assert.equal(psql('SELECT count(*) FROM pagamentos'),'1')

// Token and unknown charges.
assert.equal(await warn({payment:{id:first.id}},'errado'),401)
assert.equal((await webhook(new Request('https://f.invalid',{method:'POST',headers:{'asaas-access-token':''},body:'{}'}),{...env,ASAAS_API_KEY:''})).status,401)
charges.pay_other={id:'pay_other',status:'RECEIVED',value:10,dueDate:date(0)}
assert.equal(await warn({payment:{id:'pay_other'}}),200);assert.equal(await warn({payment:{id:'pay_none'}}),200);assert.equal(await warn({payment:{id:'../x'}}),200)

// Renewal, grace period, overdue.
psql(`UPDATE pagamentos SET vencimento=((now() AT TIME ZONE 'America/Sao_Paulo')::date-interval '1 month')::date-2`)
const next=fill(linkOf('ana'),{due:-2,sub:first.subscription});await tell(next)
let s=await call('ana','estado');assert.equal(s.situacao,'atrasada');assert.equal(s.premium,true);assert.equal(s.cobranca.url,next.invoiceUrl)
psql(`UPDATE pagamentos SET vencimento=vencimento-5 WHERE estado='pago'`)
assert.equal(premium('ana'),false);assert.equal((await call('ana','estado')).situacao,'atrasada')
next.status='CONFIRMED';await tell(next);assert.equal(premium('ana'),true)

// Asaas unavailable: nothing is marked as cancelled. Then the cancellation keeps the paid period.
asaasDown=true
assert.equal((await call('ana','cancelar')).status,502);assert.equal((await call('ana','estado')).situacao,'ativa');assert.equal(await tell(next),500)
asaasDown=false
assert.throws(()=>psql(`DELETE FROM auth.users WHERE id='${people.ana}'`))
s=await call('ana','cancelar');assert.equal(s.situacao,'cancelada');assert.equal(s.premium,true);assert.equal(subs[first.subscription].deleted,true)
assert.equal(await warn({subscription:{id:first.subscription}}),200)
// Chargeback removes the access.
next.status='CHARGEBACK_REQUESTED';await tell(next);assert.equal(premium('ana'),false);assert.equal((await call('ana','estado')).situacao,'nenhuma')
psql(`DELETE FROM auth.users WHERE id='${people.ana}'`)

// Another method: the old bank slip is removed.
await call('bia','assinar');const slip=fill(linkOf('bia'),{type:'BOLETO',due:3});await tell(slip)
const again=await call('bia','recomecar');assert.equal(again.status,200);assert.notEqual(again.url,slip.invoiceUrl);assert.equal(slip.deleted,true)
// Payment that arrives after giving up: access for the month and no further charges.
const link=linkOf('bia');assert.equal((await call('bia','cancelar')).situacao,'nenhuma')
const late=fill(link,{status:'CONFIRMED',type:'CREDIT_CARD'});await tell(late)
assert.equal(premium('bia'),true);assert.equal(subs[late.subscription].deleted,true)

// A lower amount is not enough. A second subscription on the same link is stopped.
await call('caio','assinar');const low=fill(linkOf('caio'),{status:'RECEIVED',value:5});await tell(low);assert.equal(premium('caio'),false)
const extra=fill(linkOf('caio'));await tell(extra);assert.equal(subs[extra.subscription].deleted,true);assert.equal(subs[low.subscription].deleted,false)
// Cancelled on the Asaas panel.
subs[low.subscription].deleted=true;await warn({subscription:{id:low.subscription}});assert.equal(linkOf('caio'),'')

// Daily limit of attempts.
for(let i=0;i<5;i++){assert.equal((await call('davi','assinar')).status,200);await call('davi','cancelar')}
assert.equal((await call('davi','assinar')).status,409)

// The browser roles reach nothing, even with the default Supabase grants.
for(const role of ['anon','authenticated'])for(const sql of [`SELECT eh_premium('${people.bia}')`,`SELECT assinatura_estado('${people.bia}')`,'SELECT * FROM pagamentos','SELECT * FROM assinaturas','UPDATE premium_ajustes SET ligado=true'])
 assert.throws(()=>psql(`SET ROLE ${role}; ${sql}`),/permission denied/,role+' '+sql)
console.error=error
psql(`DROP DATABASE ${DB}`,'postgres')
console.log('Assinatura Premium: pagamentos, atrasos, cancelamentos, estornos e permissões OK')
