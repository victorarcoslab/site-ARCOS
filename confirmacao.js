import {handleAuthCallback,recoverPassword,logout,login} from '@netlify/identity'
const el=id=>document.getElementById(id), button=el('verify')
const hash=new URLSearchParams(location.hash.slice(1))
const confirm=hash.get('confirmation_token'), recovery=hash.get('recovery_token')
function stale(){
 history.replaceState(null,'',location.pathname)
 el('headline').textContent='Este link não vale mais'
 el('hint').textContent='O link já foi usado, venceu ou está incompleto. Se você concluiu o cadastro, é só entrar. Se não, peça outro link.'
 el('again').hidden=false;button.hidden=true
}
if(!confirm&&!recovery||[...hash.keys()].some(k=>!['confirmation_token','recovery_token','type'].includes(k))||!!confirm===!!recovery)stale()
else{
 button.disabled=false
 if(recovery)el('hint').textContent='Se foi você que pediu este link, toque no botão. Depois é só escolher sua senha.'
}
let authorized=false, resume=null
button.onclick=async()=>{
 button.disabled=true
 try{
  if(!authorized){
   if(recovery){
    history.replaceState(null,'',location.pathname)
    const opaque=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('')
    const password=opaque+'Ab2!'
    const verified=await recoverPassword(recovery,password)
    if(verified?.email&&verified?.id){
     resume=async()=>{
      const session=await login(verified.email,password)
      if(session?.id!==verified.id)throw Error()
     }
    }
   }else{
    const result=await handleAuthCallback()
    if(!result?.user)throw Error()
    history.replaceState(null,'',location.pathname)
   }
   authorized=true
  }
  el('headline').textContent='E-mail confirmado'
  el('hint').textContent='Preparando o acesso ao Arcos Lab…'
  const proof=()=>fetch('/api/conta',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-Arcos':'1'},body:JSON.stringify({action:'proof'}),signal:AbortSignal.timeout(20000)})
  let r=await proof()
  if(r.status===401&&resume){
   await resume()
   resume=null
   r=await proof()
  }
  const data=await r.json()
  if(r.status===401||r.status===403){resume=null;return stale()}
  if(!r.ok||!data.ticket||!/^[A-Za-z0-9_-]{43}$/.test(data.ticket)){
   if(r.status===409){
    el('hint').textContent='Este e-mail já tem uma conta. Entre com ele e sua senha.'
    el('again').href='https://arcoslab.com/?acesso=1#entrar';el('again').textContent='Entrar';el('again').hidden=false;button.hidden=true
    await logout().catch(()=>{});return
   }
   throw Error()
  }
  resume=null
  await Promise.race([logout().catch(()=>{}),new Promise(r=>setTimeout(r,3000))])
  location.replace('https://arcoslab.com/?acesso=1#'+(data.reset?'senha=':'ativar=')+data.ticket)
 }catch{
  if(!authorized){
   el('headline').textContent='Não foi possível confirmar o e-mail'
   el('hint').textContent='Abra o e-mail mais recente. Se o link já foi usado, peça outro. Se a conexão caiu, tente novamente pelo e-mail.'
   button.hidden=true;el('again').hidden=false
   history.replaceState(null,'',location.pathname)
   return
  }
  el('hint').textContent='Não foi possível concluir a comunicação. Tente novamente ou peça outro link.'
  el('again').hidden=false;button.disabled=false;button.textContent='Tentar novamente'
 }
}
