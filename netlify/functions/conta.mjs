import {getDatabase} from '@netlify/database'
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const hash=x=>createHash('sha256').update(x).digest('hex')
const derive=promisify(scrypt)
const token=()=>randomBytes(32).toString('base64url')
const cookie='__Host-arcos_estudo'
const userQuery='SELECT a.id,a.usuario,a.versao,a.dados FROM arcos_alunos a JOIN arcos_sessoes s ON s.aluno=a.id WHERE s.chave=$1 AND s.expira>now()'
const authError='Confira o usuário e a senha ou use o código de recuperação.'
const unauthorized='A sessão mudou ou expirou. Entre novamente.'
async function secret(pass,salt=token()){
 const buf=await derive(pass.normalize('NFC'),salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})
 return salt+':'+buf.toString('hex')
}
function same(a,b){
 const x=Buffer.from(a),y=Buffer.from(b)
 return x.length===y.length&&timingSafeEqual(x,y)
}
function send(status,value,session){
 const headers={'Cache-Control':'private, no-store, max-age=0','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Vary':'Cookie'}
 if(session!==undefined)headers['Set-Cookie']=cookie+'='+session+'; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age='+(session?2592000:0)
 return new Response(JSON.stringify(typeof value==='string'?{error:value}:value),{status,headers})
}
function profile(row){return {id:row.id,user:row.usuario,version:row.versao,values:row.dados}}
async function throttle(db,bucket,max){
 const {rows}=await db.query("INSERT INTO arcos_tentativas(alvo,vence,n) VALUES ($1,now()+interval '10 minutes',1) ON CONFLICT(alvo) DO UPDATE SET n=CASE WHEN arcos_tentativas.vence<now() THEN 1 ELSE arcos_tentativas.n+1 END, vence=CASE WHEN arcos_tentativas.vence<now() THEN now()+interval '10 minutes' ELSE arcos_tentativas.vence END RETURNING n",[hash(bucket)])
 return rows[0].n>max
}
async function access(db,input,ip,previous){
 const {action,password,code}=input,user=String(input.user||'').trim().toLowerCase()
 if(!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(user))return send(400,'Use de 3 a 32 letras sem acento, números, ponto, hífen ou sublinhado. Comece por letra ou número.')
 if(typeof password!=='string'||password.length<12||password.length>128||!password.trim())return send(400,'Use uma senha de 12 a 128 caracteres.')
 if(await throttle(db,'ip:'+ip,40)||await throttle(db,'nome:'+user,12))return send(429,'Aguarde dez minutos antes de tentar novamente.')
 const recovery=randomBytes(18).toString('hex')
 let row
 if(action==='register'){
  const seq=await secret(password)
  const res=await db.query('INSERT INTO arcos_alunos(usuario,senha,resgate) VALUES($1,$2,$3) ON CONFLICT(usuario) DO NOTHING RETURNING id,usuario,dados,versao',[user,seq,hash(recovery)])
  row=res.rows[0]
  if(!row)return send(409,'Esse usuário já foi escolhido. Tente outro nome ou entre na sua conta.')
 }else if(action==='reset'){
  if(typeof code!=='string'||!/^[a-f0-9]{36}$/i.test(code))return send(400,'Confira o código de recuperação.')
  const newPass=await secret(password)
  const res=await db.query('WITH trocado AS (UPDATE arcos_alunos SET senha=$1,resgate=$2 WHERE usuario=$3 AND resgate=$4 RETURNING id,usuario,versao,dados), sair AS (DELETE FROM arcos_sessoes WHERE aluno IN (SELECT id FROM trocado)) SELECT * FROM trocado',[newPass,hash(recovery),user,hash(code.toLowerCase())])
  row=res.rows[0]
  if(!row)return send(401,'Usuário ou código incorreto.')
 }else{
  const existing=(await db.query('SELECT id,usuario,senha FROM arcos_alunos WHERE usuario=$1',[user])).rows[0]
  const result=await secret(password,existing?.senha.split(':')[0])
  if(!existing||!same(result,existing.senha))return send(401,authError)
  row=(await db.query('SELECT id,usuario,versao,dados FROM arcos_alunos WHERE id=$1 AND senha=$2',[existing.id,existing.senha])).rows[0]
  if(!row)return send(401,authError)
 }
 const session=token()
 await db.query('DELETE FROM arcos_sessoes WHERE chave=$1 OR expira<=now()',[previous])
 await db.query('DELETE FROM arcos_tentativas WHERE alvo=$1 OR vence<=now()',[hash('nome:'+user)])
 await db.query('INSERT INTO arcos_sessoes(chave,aluno) VALUES($1,$2)',[hash(session),row.id])
 return send(200,{...profile(row),recovery:action==='login'?undefined:recovery},session)
}
const fronts=new Set(['https://arcoslab.com','https://www.arcoslab.com'])
export default async function handler(req,ctx){
 const origin=req.headers.get('Origin'),host=new URL(req.url).origin
 const cross=host==='https://arcoslab.netlify.app'&&fronts.has(origin)
 if(!origin||(!cross&&origin!==host))return send(403,'Requisição inválida.')
 const preflight=cross&&req.method==='OPTIONS'
 const response=preflight?new Response(null,{status:204}):await handle(req,ctx)
 if(cross){
  const h=response.headers
  h.set('Access-Control-Allow-Origin',origin)
  h.set('Access-Control-Allow-Credentials','true')
  h.set('Vary','Origin, Cookie')
  if(preflight){
   h.set('Access-Control-Allow-Methods','POST')
   h.set('Access-Control-Allow-Headers','Content-Type, X-Arcos')
   h.set('Access-Control-Max-Age','600')
  }
  const issued=h.get('Set-Cookie')
  if(issued)h.set('Set-Cookie',issued.replace('SameSite=Lax','SameSite=None; Partitioned'))
 }
 return response
}
async function handle(req,ctx){
 try{
  if(req.method!=='POST'||req.headers.get('X-Arcos')!=='1'||req.headers.get('Content-Type')?.split(';')[0]!=='application/json')return send(403,'Requisição inválida.')
  const text=await req.text()
  if(Buffer.byteLength(text)>4000000)return send(413,'Histórico muito grande para uma única sincronização.')
  let input
  try{input=JSON.parse(text)}catch{return send(400,'Pedido inválido.')}
  const action=input?.action
  if(!['register','login','reset','logout','load','save'].includes(action))return send(400,'Ação inválida.')
  const raw=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-arcos_estudo=([A-Za-z0-9_-]{43})(?=;|$)/)?.[1]
  if(!raw&&action==='load')return send(200,{user:null})
  const key=hash(raw||''),db=getDatabase().pool
  if(['login','register','reset'].includes(action))return await access(db,input,ctx.ip||'local',key)
  if(action==='logout'){
   await db.query('DELETE FROM arcos_sessoes WHERE chave=$1',[key])
   return send(200,{user:null},'')
  }
  if(action==='load'){
   const row=(await db.query(userQuery,[key])).rows[0]
   return row?send(200,profile(row)):send(200,{user:null},'')
  }
  const {values,id,version}=input
  if(!Number.isSafeInteger(version)||version<0||typeof id!=='string'||!values||Array.isArray(values)||typeof values!=='object')return send(400,'Dados inválidos.')
  for(const [k,value] of Object.entries(values)){
   if(!/^(?:arcosProvas1-(?:livre|[0-5])|arcosDailyPlan|arcosLastTrack|arcosRetomar)$/.test(k)||typeof value!=='string')return send(400,'Campo inválido.')
   try{const obj=JSON.parse(value)
    if(k.startsWith('arcosProvas1-')&&(!Array.isArray(obj?.log)||!obj.q||!obj.days))return send(400,'Histórico inválido.')
   }catch{return send(400,'Dados incompletos.')}
  }
  const result=await db.query('UPDATE arcos_alunos a SET dados=a.dados || $1::jsonb,versao=versao+1,atualizado=now() FROM arcos_sessoes s WHERE a.id=s.aluno AND s.chave=$2 AND a.id::text=$3 AND s.expira>now() AND a.versao=$4 RETURNING a.versao',[JSON.stringify(values),key,id,version])
  if(result.rowCount)return send(200,{version:result.rows[0].versao})
  const row=(await db.query(userQuery,[key])).rows[0]
  if(!row||row.id!==id)return send(401,unauthorized)
  return send(409,{...profile(row),error:'Há novos resultados em outro dispositivo.'})
 }catch(err){
  console.error('Falha no serviço de progresso',err?.code||err?.name||'indisponível')
  return send(503,'Serviço de contas indisponível. Tente novamente em alguns instantes.')
 }
}
export const config={path:'/api/conta',rateLimit:{action:'rate_limit',windowLimit:100,windowSize:60,aggregateBy:['ip','domain']}}

