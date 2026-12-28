// Accounts and progress on Supabase. Bundled by publicar.cjs, which fills in the public project settings.
import {AuthClient} from '@supabase/auth-js'

const base=ARCOS_NUVEM_URL,apiKey=ARCOS_NUVEM_CHAVE
const client=base&&apiKey?new AuthClient({
 url:base+'/auth/v1',headers:{apikey:apiKey},storageKey:'arcos-conta',
 persistSession:true,autoRefreshToken:true,detectSessionInUrl:false
}):null
let session=null
client?.onAuthStateChange((event,next)=>{session=next})

const messages={
 invalid_credentials:'Confira o e-mail e a senha. Se esqueceu a senha, peça um link em “Esqueci a senha”.',
 email_not_confirmed:'Falta confirmar seu e-mail. Abra o link que enviamos ou peça outro.',
 captcha_failed:'A verificação de segurança não foi concluída. Tente de novo.',
 over_email_send_rate_limit:'Já enviamos um link há pouco ou o limite de envios foi atingido. Aguarde alguns minutos.',
 over_request_rate_limit:'Muitas tentativas. Aguarde alguns minutos.',
 otp_expired:'Este link venceu ou já foi usado. Peça outro.',
 same_password:'Escolha uma senha diferente da atual.',
 weak_password:'Escolha uma senha mais difícil de adivinhar, com 12 caracteres ou mais.',
 email_address_invalid:'Confira o e-mail digitado.',
 signup_disabled:'O cadastro está fechado no momento.',
 user_banned:'Esta conta está bloqueada. Escreva para victor@arcoslab.com.'
}
function problem(text,status,code='',data){
 return Object.assign(Error(text),{status,code,data})
}
function check({data,error}){
 if(!error)return data
 if(!error.status||error.name==='AuthRetryableFetchError')throw problem('Serviço de contas indisponível.',0)
 throw problem(messages[error.code]||(error.status===429?messages.over_request_rate_limit:'Não foi possível concluir. Tente novamente.'),error.status,error.code)
}
const landing=()=>location.origin+'/'
const who=user=>{
 const name=String(user.user_metadata?.nome||'').trim()
 return {id:user.id,email:user.email,name,user:(name.split(/\s+/)[0]||user.email.split('@')[0]).slice(0,24)}
}

async function rest(path,{body,keepalive=false}={}){
 // While the page is closing there is no time to renew the session, so use the token already in memory.
 if(!keepalive||!session)session=check(await client.getSession()).session
 if(!session)throw problem('Sua sessão terminou. Entre novamente.',401)
 const text=body&&JSON.stringify(body)
 const answer=await fetch(base+'/rest/v1/'+path,{
  method:text?'POST':'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),
  keepalive:keepalive&&!!text&&text.length<30000,
  headers:{apikey:apiKey,Authorization:'Bearer '+session.access_token,...(text?{'Content-Type':'application/json'}:{})},body:text
 })
 const data=await answer.json().catch(()=>null)
 if(!answer.ok||data===null)throw problem(answer.status===401||data?.code==='28000'?'Sua sessão terminou. Entre novamente.':['22023','54000'].includes(data?.code)?data.message:'Serviço de contas indisponível. Tente novamente em alguns instantes.',data?.code==='28000'?401:answer.status||503,data?.code,{field:data?.details})
 return data
}

async function edge(name,body,wait,failure){
 session=check(await client.getSession()).session
 if(!session)throw problem('Sua sessão terminou. Entre novamente.',401)
 const answer=await fetch(base+'/functions/v1/'+name,{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(wait),
  headers:{apikey:apiKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await answer.json().catch(()=>null)
 if(!answer.ok||!data)throw problem(data?.erro||data?.error||failure,answer.status)
 return data
}

const actions={
 async load(){
  const current=check(await client.getSession()).session
  if(!current)return {user:null}
  const [[row],{profile}]=await Promise.all([rest('progresso?select=dados,versao'),actions.profile()])
  return {...who(current.user),profile,version:row?.versao??0,values:row?.dados??{}}
 },
 async save({id,version,values},keepalive){
  if(session&&session.user.id!==id)throw problem('A sessão mudou. Recarregue a página.',401)
  const result=await rest('rpc/salvar_progresso',{body:{p_versao:version,p_valores:values},keepalive})
  if(result.conflito)throw problem('Há novos resultados em outro dispositivo.',409,'',{id,version:result.versao,values:result.dados})
  return {version:result.versao}
 },
 async login({email,password,captchaToken}){
  return who(check(await client.signInWithPassword({email,password,options:{captchaToken}})).user)
 },
 async register({name,email,password,captchaToken}){
  check(await client.signUp({email,password,options:{captchaToken,data:{nome:name},emailRedirectTo:landing()}}))
  return {sent:true}
 },
 async resend({email,captchaToken}){
  check(await client.resend({type:'signup',email,options:{captchaToken,emailRedirectTo:landing()}}))
  return {sent:true}
 },
 async forgot({email,captchaToken}){
  check(await client.resetPasswordForEmail(email,{captchaToken,redirectTo:landing()}))
  return {sent:true}
 },
 async confirm({ticket}){
  return who(check(await client.verifyOtp({type:'email',token_hash:ticket})).user)
 },
 // The link is spent only when the new password is sent. A refused password can be corrected without another link.
 async newpass({ticket,password}){
  if(recovered!==ticket){
   check(await client.verifyOtp({type:'recovery',token_hash:ticket}))
   recovered=ticket
  }
  const {user}=check(await client.updateUser({password}))
  check(await client.signOut({scope:'others'}))
  return who(user)
 },
 async profile(){
  const [[names],[mail]]=await Promise.all([rest('perfis?select=usuario,apelido'),rest('novidades_email?select=ativo')])
  return {profile:names?{...names,novidades:mail?.ativo===true}:null}
 },
 async saveProfile({usuario,apelido,novidades}){
  return rest('rpc/guardar_perfil',{body:{p_usuario:usuario,p_apelido:apelido,p_novidades:novidades}})
 },
 async quotas(){
  const [row]=await rest('cotas_aluno?select=cotas')
  return {quotas:row?.cotas??[]}
 },
 async saveQuotas({quotas,agreed}){
  return {quotas:(await rest('rpc/guardar_cotas',{body:{p_cotas:quotas,p_autorizo:agreed}})).cotas}
 },
 // Nothing calls these two while the subscription (PR 14) and the result by e-mail (PR 15) are turned off.
 async premium({acao}){
  return edge('assinatura',{acao},60000,'Serviço de pagamento indisponível.')
 },
 async resultado(dados){
  return edge('resultado-diagnostica',dados,20000,'Não foi possível enviar agora.')
 },
 async logout(){
  check(await client.signOut({scope:'local'}))
  return {}
 }
}
let recovered=''
window.arcosNuvem={
 ready:!!client,captchaKey:ARCOS_TURNSTILE,
 async call(action,data={},keepalive=false){
  if(!client)throw problem('As contas não estão disponíveis nesta versão.',503)
  return actions[action](data,keepalive)
 }
}
