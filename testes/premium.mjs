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
CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz)`)
for(const file of ['20261230000100_premium','20261231000100_parceiros'])psql(readFileSync(`supabase/migrations/${file}.sql`,'utf8'))

const people={ana:'00000000-0000-4000-8000-000000000001',bia:'00000000-0000-4000-8000-000000000002',caio:'00000000-0000-4000-8000-000000000003',davi:'00000000-0000-4000-8000-000000000004',eva:'00000000-0000-4000-8000-000000000005',influ:'00000000-0000-4000-8000-000000000006',dono:'00000000-0000-4000-8000-000000000007',gil:'00000000-0000-4000-8000-000000000008'}
for(const [name,id] of Object.entries(people))psql(`INSERT INTO auth.users VALUES('${id}','${name}@teste.invalid',now())`)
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
  try{return new Response(psql(`\\set VERBOSITY verbose\nSET ROLE service_role; SELECT to_jsonb(public.${url.pathname.split('/').pop()}(${args}))`)||'null')}
  catch(e){return json({code:e.stderr.match(/ERROR:\s+(\w+):/)?.[1],message:e.stderr.match(/ERROR:\s+\w+: (.*)/)?.[1]},400)}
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
  const body=JSON.parse(o.body),link={id:'link'+ ++serial,url:'https://sandbox.asaas.com/c/'+serial,deleted:false}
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
const call=async(who,acao,origin='https://arcoslab.com',more={})=>{
 const answer=await assinatura(new Request('https://f.invalid',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+who},body:JSON.stringify({acao,...more})}),env)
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

// Partners. Only an administrator registers them, and coupons start off, with 30% and 10%.
const ask=(who,acao,more)=>call(who,acao,undefined,more)
assert.equal((await ask('influ','parceiros')).status,409)
psql(`INSERT INTO administradores VALUES('${people.dono}')`)
assert.equal((await ask('dono','estado')).administra,true);assert.deepEqual((await ask('dono','parceiros')).ajustes,{ligado:false,comissao:30,desconto:10,carencia_dias:30})
const partner={nome:'Influ Teste',cupom:'influ10',email:'INFLU@teste.invalid',ativo:true}
for(const acao of ['parceiros_ajustar','parceiro_salvar'])assert.equal((await ask('influ',acao,{...partner,carencia:30})).status,409)
assert.equal((await ask('dono','parceiro_salvar',{...partner,email:'ninguem@teste.invalid'})).status,409)
assert.equal((await ask('dono','parceiro_salvar',{...partner,cupom:'com espaço'})).status,409)
assert.equal((await ask('dono','parceiro_salvar',{...partner,comissao:'abc'})).status,400)
let list=await ask('dono','parceiro_salvar',partner);assert.equal(list.status,200);const influ=list.parceiros[0];assert.equal(influ.cupom,'INFLU10')
assert.equal((await ask('dono','parceiro_salvar',{...partner,email:''})).status,409)
assert.equal((await ask('eva','cupom',{cupom:'INFLU10'})).status,409)
assert.equal((await ask('dono','parceiros_ajustar',{ligado:true,comissao:'',desconto:'',carencia:30})).status,409)
assert.equal((await ask('dono','parceiros_ajustar',{ligado:true,comissao:'30',desconto:'12,5',carencia:'30'})).status,200)

// The coupon lowers every monthly charge, is not for the partner or for who already paid, and survives a change of method.
assert.equal((await ask('influ','cupom',{cupom:'INFLU10'})).status,409);assert.equal((await ask('bia','cupom',{cupom:'INFLU10'})).status,409)
assert.equal((await ask('eva','assinar',{cupom:'NAOEXISTE'})).status,409);assert.equal(linkOf('eva'),'')
assert.deepEqual(await ask('eva','cupom',{cupom:' influ10 '}),{status:200,cupom:'INFLU10',desconto:12.5,cheio:39.9,valor:34.91})
await ask('eva','assinar');assert.equal((await ask('eva','assinar',{cupom:'INFLU10'})).status,409)
assert.equal((await ask('eva','recomecar',{cupom:'INFLU10'})).status,200);assert.equal(created.at(-1).value,34.91)
assert.equal((await ask('eva','recomecar')).status,200);assert.equal(created.at(-1).value,34.91);assert.equal((await ask('eva','estado')).cupom,'INFLU10')

// Commission on each paid charge, held for 30 days, with the percentage of the day the student subscribed.
const buy=fill(linkOf('eva'),{value:34.91});await tell(buy)
assert.equal((await ask('influ','parceiro')).ganho,0)
buy.status='RECEIVED';buy.clientPaymentDate=date(-40);await tell(buy);await tell(buy);assert.equal(premium('eva'),true)
await ask('dono','parceiros_ajustar',{ligado:true,comissao:10,desconto:0,carencia:30})
const month=fill(linkOf('eva'),{value:34.91,status:'RECEIVED',sub:buy.subscription});month.clientPaymentDate=date(0);await tell(month)
let panel=await ask('influ','parceiro')
assert.deepEqual([panel.assinantes,panel.ganho,panel.aguardando,panel.saldo],[1,20.94,10.47,10.47])
assert.ok(!/eva|teste\.invalid/.test(JSON.stringify(panel)));assert.equal((await ask('eva','parceiro')).status,409)

// Payout: never above the balance, and once per id.
const pay={id:'10000000-0000-4000-8000-000000000001',parceiro:influ.id,valor:'10,47',feito_em:date(0),nota:'Pix'}
assert.equal((await ask('influ','repasse',pay)).status,409);assert.equal((await ask('dono','repasse',{...pay,valor:10.48})).status,409)
assert.equal((await ask('dono','repasse',{...pay,valor:-1})).status,409);assert.equal((await ask('dono','repasse',{...pay,feito_em:'x'})).status,400)
assert.equal((await ask('dono','repasse',pay)).parceiros[0].saldo,0);assert.equal((await ask('dono','repasse',pay)).parceiros[0].recebido,10.47)

// A refund after the payout becomes a negative balance. Deleting the student keeps the partner's record.
buy.status='REFUNDED';await tell(buy);panel=await ask('influ','parceiro');assert.deepEqual([panel.ganho,panel.saldo],[10.47,-10.47])
buy.status='RECEIVED';await tell(buy)
await ask('eva','cancelar');panel=await ask('influ','parceiro');assert.deepEqual([panel.assinantes,panel.ganho],[0,20.94])
psql(`DELETE FROM auth.users WHERE id='${people.eva}'`);assert.equal((await ask('influ','parceiro')).ganho,20.94)

// An inactive partner gets no new students. Free access is a separate choice and ends with the partnership.
const edit={...partner,id:influ.id}
assert.equal((await ask('dono','parceiro_salvar',{...edit,acesso_gratis:true})).status,200)
assert.equal(premium('influ'),true);assert.equal((await ask('influ','estado')).situacao,'cortesia')
await ask('gil','assinar',{cupom:'INFLU10'});assert.equal((await ask('dono','parceiro_salvar',{...edit,cupom:'OUTRO'})).status,409)
await ask('dono','parceiro_salvar',{...edit,ativo:false,acesso_gratis:true});assert.equal(premium('influ'),false)
assert.equal((await ask('gil','recomecar')).status,409);assert.notEqual(linkOf('gil'),'')
assert.equal((await ask('davi','cupom',{cupom:'INFLU10'})).status,409)

// The browser roles reach nothing, even with the default Supabase grants.
for(const role of ['anon','authenticated'])for(const sql of [`SELECT eh_premium('${people.bia}')`,`SELECT assinatura_estado('${people.bia}')`,'SELECT * FROM pagamentos','SELECT * FROM assinaturas','UPDATE premium_ajustes SET ligado=true','SELECT * FROM parceiros','SELECT * FROM comissoes','INSERT INTO administradores VALUES(gen_random_uuid())',`SELECT parceiros_listar('${people.dono}')`,`SELECT parceiro_painel('${people.influ}')`,`SELECT assinatura_abrir('${people.bia}')`])
 assert.throws(()=>psql(`SET ROLE ${role}; ${sql}`),/permission denied/,role+' '+sql)
console.error=error
psql(`DROP DATABASE ${DB}`,'postgres')
console.log('Assinatura Premium: pagamentos, atrasos, cancelamentos, estornos, cupons, comissões e permissões OK')
