import {signup,verifyRequestOrigin,getSettings,admin,getUser,requestPasswordRecovery} from '@netlify/identity'
import {randomInt as captchaInt, randomFillSync as captchaNoise} from 'node:crypto'
import {deflateSync as captchaDeflate, crc32 as captchaCrc} from 'node:zlib'

// Draw the digits as raster strokes. Only the rendered image is sent to the browser.
const captchaGlyphs=[
 [],
 [[3,13,16,1,16,49],[3,49,29,49]],
 [[1,11,4,5,10,1,21,1,27,5,30,11,29,18,24,25,2,48,30,48]],
 [[2,7,8,2,21,1,28,6,29,13,27,19,22,23,12,24],[21,23,28,28,30,34,28,42,22,48,10,49,3,45,1,41]],
 [[25,48,25,1,22,1,0,32,32,32]],
 [[29,1,5,1,3,23,12,19,21,20,28,25,30,33,28,42,21,48,10,49,3,45,1,41]],
 [[26,1,17,3,10,9,4,18,1,28,2,39,6,46,14,49,22,48,28,43,30,35,28,28,22,23,13,22,6,25,2,30]],
 [[1,1,31,1,11,49],[7,24,29,24]],
 [[15,24,6,19,3,13,4,6,10,1,21,1,27,6,28,13,25,19,15,24,5,29,1,36,3,43,9,48,21,49,28,44,30,36,26,29,15,24]]
]
function captchaChunk(label,bytes){
 const block=Buffer.alloc(bytes.length+12)
 block.writeUInt32BE(bytes.length,0)
 block.write(label,4,'ascii')
 bytes.copy(block,8)
 block.writeUInt32BE(captchaCrc(block.subarray(4,-4)),block.length-4)
 return block
}
function captchaPng(answer){
 const width=360,height=92,step=width+1
 const surface=Buffer.alloc(height*step)
 const dot=(x,y,r,color)=>{
  const left=Math.max(0,Math.floor(x-r)),right=Math.min(width-1,Math.ceil(x+r))
  const top=Math.max(0,Math.floor(y-r)),bottom=Math.min(height-1,Math.ceil(y+r))
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
   if((i-x)**2+(j-y)**2<=r*r)surface[j*step+i+1]=color
  }
 }
 const curve=(count,thickness,shade)=>{
  for(let i=0;i<count;i++){
   const y=captchaInt(8,84),a=captchaInt(5,18),frequency=captchaInt(22,70),phase=captchaInt(20)
   for(let x=0;x<width;x++)dot(x,y+a*Math.sin(x/frequency+phase),thickness,shade)
  }
 }
 curve(9,1.1,1)
 for(let i=0;i<270;i++)dot(captchaInt(width),captchaInt(height),captchaInt(8,21)/10,captchaInt(1,4))
 for(let k=0;k<answer.length;k++){
  const dx=40+56*k+captchaInt(-3,4),dy=46+captchaInt(-7,8)
  const slant=captchaInt(-19,20)/100,tilt=captchaInt(-23,24)/100
  const sx=captchaInt(88,111)/100,sy=captchaInt(97,121)/100
  const phase=captchaInt(14),shade=captchaInt(4,7),thickness=captchaInt(34,45)/10
  for(const points of captchaGlyphs[+answer[k]]){
   for(let i=2;i<points.length;i+=2){
    const x0=points[i-2],y0=points[i-1],x1=points[i],y1=points[i+1]
    const n=Math.ceil(Math.hypot(x1-x0,y1-y0)*1.8)
    for(let j=0;j<=n;j++){
     const x=(x0+(x1-x0)*j/n-16)*sx,y=(y0+(y1-y0)*j/n-25)*sy
     dot(dx+x+y*slant+1.7*Math.sin(y/10+phase),dy+y+x*tilt+1.2*Math.cos(x/9+phase),thickness,shade)
    }
   }
  }
 }
 curve(2,0.9,3)
 const header=Buffer.alloc(13)
 header.writeUInt32BE(width,0)
 header.writeUInt32BE(height,4)
 header[8]=8
 header[9]=3
 const palette=Buffer.from('eff7eddae9dfb9d8cc80a89b144336163c53204d42','hex')
 const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),captchaChunk('IHDR',header),
  captchaChunk('PLTE',palette),captchaChunk('IDAT',captchaDeflate(surface)),captchaChunk('IEND',Buffer.alloc(0))])
 return 'data:image/png;base64,'+png.toString('base64')
}

// A nonverbal alternative. Six audible pulse groups are separated by long pauses.
function captchaWav(answer){
 const rate=8000,groups=[]
 let size=2000
 for(const n of answer){
  for(let i=0;i<+n;i++){
   const len=captchaInt(780,1010)
   groups.push({offset:size,len})
   size+=len+captchaInt(850,1100)
  }
  size+=6800
 }
 const wave=Buffer.alloc(44+size+(size%2))
 wave.write('RIFF',0)
 wave.writeUInt32LE(wave.length-8,4)
 wave.write('WAVEfmt ',8)
 wave.writeUInt32LE(16,16)
 wave.writeUInt16LE(1,20)
 wave.writeUInt16LE(1,22)
 wave.writeUInt32LE(rate,24)
 wave.writeUInt32LE(rate,28)
 wave.writeUInt16LE(1,32)
 wave.writeUInt16LE(8,34)
 wave.write('data',36)
 wave.writeUInt32LE(size,40)
 const pcm=wave.subarray(44,44+size)
 captchaNoise(pcm)
 for(let i=0;i<size;i++)pcm[i]=126+(pcm[i]>>6)
 const freq=2*Math.PI*captchaInt(500,700)/rate
 for(const {offset,len} of groups)for(let i=0;i<len;i++){
  const amplitude=Math.min(1,i/82,(len-i)/96)*79
  pcm[offset+i]+=Math.round(amplitude*Math.sin(i*freq))
 }
 return 'data:audio/wav;base64,'+wave.toString('base64')
}

const captchaKey=(ip,id)=>hash('captcha:'+ip+':'+id)
async function issueCaptcha(db,ip,audio=false){
 if(await throttle(db,'captcha:'+ip,45))return send(429,'Muitos códigos solicitados. Aguarde dez minutos antes de tentar de novo.')
 const id=token(),answer=Array.from({length:6},()=>captchaInt(1,9)).join('')
 const captchaImage=captchaPng(answer),captchaAudio=audio===true?captchaWav(answer):undefined
 await db.query('WITH antigos AS (DELETE FROM arcos_captchas WHERE expira<=now()) INSERT INTO arcos_captchas(chave,resposta) VALUES ($1,$2)',
  [captchaKey(ip,id),hash(id+':'+answer)])
 return send(200,{captchaId:id,captchaImage,captchaAudio})
}
async function checkCaptcha(db,input,ip){
 const id=input?.captchaId
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(id))return false
 const raw=input.captchaAnswer
 const answer=typeof raw==='string'&&raw.length<=16?raw.trim():''
 const digest=/^[1-8]{6}$/.test(answer)?hash(id+':'+answer):''
 // DELETE ... RETURNING consumes the challenge atomically, even on the first wrong answer.
 const result=await db.query('DELETE FROM arcos_captchas WHERE chave=$1 RETURNING (expira>now() AND resposta=$2) AS ok',
  [captchaKey(ip,id),digest])
 return result.rows[0]?.ok===true
}

import {getDatabase} from '@netlify/database'
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const hash=x=>createHash('sha256').update(x).digest('hex')
const derive=promisify(scrypt)
const token=()=>randomBytes(32).toString('base64url')
const cookie='__Host-arcos_estudo'
const userQuery='SELECT a.id,a.usuario,a.versao,a.dados FROM arcos_alunos a JOIN arcos_sessoes s ON s.aluno=a.id WHERE s.chave=$1 AND s.expira>now() AND a.confirmado_em IS NOT NULL'
const authError='Confira o usuário ou e-mail e a senha. Se esqueceu a senha, peça um link em “Esqueci a senha”.'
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
// Read by the page to decide which options it may offer.
const recursos=['email']
const badProof='Seu link não é mais válido. Peça outro.'
const boundEmail='Este e-mail já está vinculado. Entre com seu usuário ou e-mail e a senha.'
const unavailable='O envio de confirmações está indisponível agora. Tente de novo em alguns minutos.'
function cleanMail(address){
 if(typeof address!=='string')return ''
 const mail=address.trim().toLowerCase()
 if(mail.length>254||!mail||mail.includes('..'))return ''
 const [left,host,...more]=mail.split('@')
 if(!host||more.length||!left||left.length>64||left.startsWith('.')||left.endsWith('.')||!/^[a-z0-9.!#$%&'*+/=?^_{|}~-]+$/.test(left))return ''
 if(!host.includes('.')||host.split('.').some(x=>!x||x.length>63||!/^[a-z0-9-]+$/.test(x)||x.startsWith('-')||x.endsWith('-')))return ''
 return mail
}
async function readyMail(){
 try{const prefs=await getSettings();return prefs?.autoconfirm===false&&!prefs.disableSignup}
 catch{return false}
}
async function sendMail(db,email,ip){
 const mail=cleanMail(email)
 if(!mail)return send(400,'Informe um endereço de e-mail válido.')
 if(!await readyMail())return send(503,unavailable)
 const key=hash(mail)
 if(await throttle(db,'emitir:'+ip,8)||await throttle(db,'destino:'+key,3))return send(429,'Muitas tentativas. Aguarde até 10 minutos antes de tentar novamente.')
 await db.query("DELETE FROM arcos_pedidos_email p WHERE criado<now()-interval '7 days' AND (identidade IS NULL OR EXISTS (SELECT 1 FROM arcos_alunos a WHERE a.email_hash=p.email_hash) OR EXISTS(SELECT 1 FROM arcos_pedidos_email n WHERE n.email_hash=p.email_hash AND n.identidade IS NOT NULL AND n.criado>p.criado))")
 const previous=(await db.query("SELECT identidade,criado>now()-interval '1 minute' AS recente FROM arcos_pedidos_email WHERE email_hash=$1 AND identidade IS NOT NULL ORDER BY criado DESC LIMIT 1",[key])).rows[0]
 if(previous?.recente)return send(429,'Já houve um pedido recente. Confira o spam ou aguarde 1 minuto a partir do último envio para pedir outro link.')
 const daily=await db.query("SELECT 1 FROM arcos_pedidos_email WHERE email_hash=$1 AND identidade IS NOT NULL AND criado>now()-interval '24 hours' LIMIT 1 OFFSET 2",[key])
 if(daily.rowCount)return send(429,'Já foram registrados três envios nas últimas 24 horas. Aguarde o primeiro completar 24 horas para solicitar outro.')
 // A new Identity user has a random, undisclosed credential. The real account is created only after verification.
 const nonce=token()
 await db.query('INSERT INTO arcos_pedidos_email(tentativa,email_hash) VALUES($1,$2)',[hash(nonce),key])
 try{
  let id,existing
  if(previous?.identidade){
   try{existing=await admin.getUser(previous.identidade)}catch{}
  }
  if(existing?.confirmedAt&&cleanMail(existing.email)===mail){
   if((await db.query('SELECT 1 FROM arcos_alunos WHERE email_hash=$1',[key])).rowCount)return send(200,{sent:true})
   await requestPasswordRecovery(mail)
   id=existing.id
  }else{
   const pending=await signup(mail,token()+'aA3!',{arcos:nonce})
   if(!pending?.id||pending.confirmedAt||(pending.email&&cleanMail(pending.email)!==mail))return send(503,'Não foi possível validar a solicitação de confirmação. Confira sua caixa de entrada antes de repetir.')
   id=pending.id
  }
  // Only remember the provider ID returned by this server after the CAPTCHA passed.
  const linked=await db.query("UPDATE arcos_pedidos_email SET identidade=$1,usado=true WHERE tentativa=$2 AND email_hash=$3 AND NOT usado AND identidade IS NULL AND criado>now()-interval '3 minutes' RETURNING tentativa",[id,hash(nonce),key])
  if(linked.rowCount!==1)return send(503,unavailable)
  return send(200,{sent:true})
 }catch(e){
  if(e?.status===429||/rate limit|too many/i.test(e?.message||''))return send(429,'O serviço de e-mail atingiu o limite de envios. Tente mais tarde.')
  if(/already registered|already been registered|already exists/i.test(e?.message||''))return send(200,{sent:true})
  if(/webhook|validation hook/i.test(e?.message||''))return send(503,'O serviço não conseguiu concluir a validação do cadastro. Tente novamente mais tarde.')
  if(/invalid.*email|email.*invalid/i.test(e?.message||''))return send(400,'Não foi possível enviar o link. Confira se o endereço digitado está correto.')
  const cause=['email','password','validat','signup','blocked','captcha','send','confirm'].find(k=>e?.message?.toLowerCase()?.includes(k))||'outra'
  console.error('Falha de envio',Number(e?.status)||'indisponível',cause)
  if(e?.status===422)return send(503,'O provedor recusou o cadastro. Confira o endereço e tente novamente mais tarde.')
  return send(503,unavailable)
 }
}
// The answer is the same whether or not the address has an account, so this cannot be used to discover who studies here.
async function sendReset(db,email,ip){
 const mail=cleanMail(email)
 if(!mail)return send(400,'Informe um endereço de e-mail válido.')
 const key=hash(mail)
 if(await throttle(db,'emitir:'+ip,8)||await throttle(db,'destino:'+key,3))return send(429,'Muitas tentativas. Aguarde até 10 minutos antes de tentar novamente.')
 const row=(await db.query('SELECT identidade FROM arcos_alunos WHERE email_hash=$1 AND confirmado_em IS NOT NULL',[key])).rows[0]
 if(!row)return send(200,{sent:true})
 const nonce=hash(token())
 const allowed=await db.query("INSERT INTO arcos_pedidos_email(tentativa,email_hash,usado,identidade) SELECT $1,$2::text,true,$3::text WHERE NOT EXISTS(SELECT 1 FROM arcos_pedidos_email WHERE email_hash=$2 AND identidade IS NOT NULL AND criado>now()-interval '1 minute') AND (SELECT count(*) FROM arcos_pedidos_email WHERE email_hash=$2 AND identidade IS NOT NULL AND criado>now()-interval '24 hours')<3 RETURNING tentativa",[nonce,key,row.identidade])
 if(!allowed.rowCount)return send(200,{sent:true})
 try{
  const identity=await admin.getUser(row.identidade)
  if(!identity?.confirmedAt||cleanMail(identity.email)!==mail)throw Error('identidade divergente')
  await requestPasswordRecovery(mail)
  return send(200,{sent:true})
 }catch(e){
  await db.query('DELETE FROM arcos_pedidos_email WHERE tentativa=$1',[nonce])
  console.error('Falha no link de senha',Number(e?.status)||'indisponível')
  return send(503,'O envio do link está indisponível agora. Tente de novo em alguns minutos.')
 }
}
async function proof(db,ip){
 if(await throttle(db,'confirmar:'+ip,18))return send(429,'Aguarde dez minutos antes de tentar novamente.')
 const current=await getUser()
 if(!current?.id)return send(401,badProof)
 const identity=await admin.getUser(current.id)
 const mail=cleanMail(identity?.email)
 if(!identity?.confirmedAt||!mail||current.id!==identity.id)return send(403,badProof)
 const key=hash(mail)
 const owner=(await db.query('SELECT (email_hash=$1 AND identidade=$2 AND confirmado_em IS NOT NULL) AS mesma FROM arcos_alunos WHERE email_hash=$1 OR identidade=$2 ORDER BY 1 LIMIT 1',[key,identity.id])).rows[0]
 if(owner&&!owner.mesma)return send(409,boundEmail)
 const ticket=token()
 await db.query('DELETE FROM arcos_ativacoes WHERE expira<=now()')
 const issued=await db.query("INSERT INTO arcos_ativacoes(chave,email_hash,identidade) SELECT $1,$2::text,$3::text WHERE EXISTS(SELECT 1 FROM arcos_pedidos_email WHERE email_hash=$2 AND identidade=$3 AND usado AND criado>now()-interval '7 days') ON CONFLICT(email_hash) DO UPDATE SET chave=excluded.chave,identidade=excluded.identidade,expira=excluded.expira RETURNING chave",[hash(ticket),key,identity.id])
 return issued.rowCount?send(200,{ticket,reset:!!owner}):send(403,badProof)
}
const badPassword=password=>typeof password!=='string'||password.length<12||password.length>128||!password.trim()
async function enter(db,row,previous,recovery){
 const session=token()
 await db.query('DELETE FROM arcos_sessoes WHERE chave=$1 OR expira<=now()',[previous])
 await db.query('INSERT INTO arcos_sessoes(chave,aluno) VALUES($1,$2)',[hash(session),row.id])
 return send(200,{...profile(row),recovery},session)
}
async function newPassword(db,input,ip,previous){
 const {password,ticket}=input
 if(badPassword(password))return send(400,'Use uma senha de 12 a 128 caracteres.')
 if(typeof ticket!=='string'||!/^[a-zA-Z0-9_-]{43}$/.test(ticket))return send(403,badProof)
 if(await throttle(db,'ip:'+ip,40))return send(429,'Aguarde dez minutos antes de tentar novamente.')
 const recovery=randomBytes(18).toString('hex')
 const res=await db.query('WITH prova AS (DELETE FROM arcos_ativacoes WHERE chave=$1 AND expira>now() RETURNING email_hash,identidade), trocado AS (UPDATE arcos_alunos a SET senha=$2,resgate=$3 FROM prova p WHERE a.email_hash=p.email_hash AND a.identidade=p.identidade AND a.confirmado_em IS NOT NULL RETURNING a.id,a.usuario,a.versao,a.dados), sair AS (DELETE FROM arcos_sessoes WHERE aluno IN (SELECT id FROM trocado)) SELECT * FROM trocado',[hash(ticket),await secret(password),hash(recovery)])
 const row=res.rows[0]
 if(!row)return send(403,badProof)
 await db.query('DELETE FROM arcos_tentativas WHERE alvo=$1',[hash('nome:'+row.usuario)])
 return await enter(db,row,previous,recovery)
}
async function access(db,input,ip,previous){
 const {action,password,code,ticket}=input,user=String(input.user||'').trim().toLowerCase()
 const byMail=action==='login'&&user.includes('@')
 if(byMail&&!cleanMail(user))return send(400,'Confira o endereço de e-mail.')
 if(!byMail&&!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(user))return send(400,'Use de 3 a 32 letras sem acento, números, ponto, hífen ou sublinhado. Comece por letra ou número.')
 if(badPassword(password))return send(400,'Use uma senha de 12 a 128 caracteres.')
 if(await throttle(db,'ip:'+ip,40))return send(429,'Aguarde dez minutos antes de tentar novamente.')
 const emailAccount=byMail?(await db.query('SELECT id,usuario,senha FROM arcos_alunos WHERE email_hash=$1 AND confirmado_em IS NOT NULL',[hash(cleanMail(user))])).rows[0]:null
 const bucket=byMail&&!emailAccount?'login-mail:'+hash(user):'nome:'+(emailAccount?.usuario??user)
 if(await throttle(db,bucket,12))return send(429,'Aguarde dez minutos antes de tentar novamente.')
 const recovery=randomBytes(18).toString('hex')
 const verified=typeof ticket==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(ticket)
 let row
 if(action==='register'){
  if(!verified)return send(403,badProof)
  const seq=await secret(password)
  const res=await db.query('WITH criada AS (INSERT INTO arcos_alunos(usuario,senha,resgate,email_hash,identidade,confirmado_em) SELECT $1,$2,$3,email_hash,identidade,now() FROM arcos_ativacoes WHERE chave=$4 AND expira>now() ON CONFLICT DO NOTHING RETURNING id,usuario,dados,versao,email_hash), consumido AS (DELETE FROM arcos_ativacoes WHERE chave=$4 AND EXISTS(SELECT 1 FROM criada)) SELECT * FROM criada',[user,seq,hash(recovery),hash(ticket)])
  row=res.rows[0]
  if(!row){
   const active=await db.query('SELECT 1 FROM arcos_ativacoes WHERE chave=$1 AND expira>now()',[hash(ticket)])
   return active.rowCount?send(409,'Esse usuário já foi escolhido. Tente outro.'):send(403,badProof)
  }
 }else if(action==='reset'){
  if(typeof code!=='string'||!/^[a-f0-9]{36}$/i.test(code))return send(400,'Confira o código de recuperação.')
  const newPass=await secret(password)
  const res=await db.query('WITH trocado AS (UPDATE arcos_alunos SET senha=$1,resgate=$2 WHERE usuario=$3 AND resgate=$4 AND confirmado_em IS NOT NULL RETURNING id,usuario,versao,dados), sair AS (DELETE FROM arcos_sessoes WHERE aluno IN (SELECT id FROM trocado)) SELECT * FROM trocado',[newPass,hash(recovery),user,hash(code.toLowerCase())])
  row=res.rows[0]
  if(!row)return send(401,'Usuário ou código incorreto.')
 }else{
  const existing=byMail?emailAccount:(await db.query('SELECT id,senha FROM arcos_alunos WHERE usuario=$1 AND confirmado_em IS NOT NULL',[user])).rows[0]
  const result=await secret(password,existing?.senha.split(':')[0])
  if(!existing||!same(result,existing.senha))return send(401,authError)
  row=(await db.query('SELECT id,usuario,versao,dados FROM arcos_alunos WHERE id=$1 AND senha=$2 AND confirmado_em IS NOT NULL',[existing.id,existing.senha])).rows[0]
  if(!row)return send(401,authError)
 }
 await db.query('DELETE FROM arcos_tentativas WHERE alvo=$1 OR vence<=now()',[hash(bucket)])
 return await enter(db,row,previous,action==='login'?undefined:recovery)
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
  if(!['register','login','reset','logout','load','save','captcha','email','proof','forgot','newpass'].includes(action))return send(400,'Ação inválida.')
  const raw=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-arcos_estudo=([A-Za-z0-9_-]{43})(?=;|$)/)?.[1]
  if(!raw&&action==='load')return send(200,{user:null,recursos})
  const key=hash(raw||''),db=getDatabase().pool
  const ip=ctx.ip||'local'
  if(action==='captcha'){
   if(input.purpose==='email'&&!await readyMail())return send(503,unavailable)
   return await issueCaptcha(db,ip,input.audio===true)
  }
  if(['login','register','reset','email','proof','forgot','newpass'].includes(action)){
   const host=new URL(req.url).origin
   try{verifyRequestOrigin(req,{allowedOrigins:host==='https://arcoslab.netlify.app'?[host,...fronts]:[host]})}catch{return send(403,'Origem inválida.')}
   if(action==='proof'){
    if(host!==req.headers.get('Origin'))return send(403,badProof)
    return await proof(db,ip)
   }
   if(!await checkCaptcha(db,input,ip))return send(400,'Código de segurança incorreto ou vencido. Digite o novo código.')
   if(action==='email')return await sendMail(db,input.email,ip)
   if(action==='forgot')return await sendReset(db,input.email,ip)
   if(action==='newpass')return await newPassword(db,input,ip,key)
   return await access(db,input,ip,key)
  }
  if(action==='logout'){
   await db.query('DELETE FROM arcos_sessoes WHERE chave=$1',[key])
   return send(200,{user:null},'')
  }
  if(action==='load'){
   const row=(await db.query(userQuery,[key])).rows[0]
   return row?send(200,{...profile(row),recursos}):send(200,{user:null,recursos},'')
  }
  const {values,id,version}=input
  if(!Number.isSafeInteger(version)||version<0||typeof id!=='string'||!values||Array.isArray(values)||typeof values!=='object')return send(400,'Dados inválidos.')
  for(const [k,value] of Object.entries(values)){
   if(!/^(?:arcosProvas1-(?:livre|[0-5])|arcosDailyPlan|arcosLastTrack|arcosRetomar)$/.test(k)||typeof value!=='string')return send(400,'Campo inválido.')
   try{const obj=JSON.parse(value)
    if(k.startsWith('arcosProvas1-')&&(!Array.isArray(obj?.log)||!obj.q||!obj.days))return send(400,'Histórico inválido.')
   }catch{return send(400,'Dados incompletos.')}
  }
  const result=await db.query('UPDATE arcos_alunos a SET dados=a.dados || $1::jsonb,versao=versao+1,atualizado=now() FROM arcos_sessoes s WHERE a.id=s.aluno AND s.chave=$2 AND a.id::text=$3 AND s.expira>now() AND a.confirmado_em IS NOT NULL AND a.versao=$4 RETURNING a.versao',[JSON.stringify(values),key,id,version])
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

