// Premium plan screen. While LIGADO is false nothing appears, nothing is requested and every question stays open.
// The payment happens on Asaas pages. This file never asks for card, CPF or bank data.
(()=>{
const LIGADO=false
const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const day=iso=>iso.split('-').reverse().join('/')
const methods={CREDIT_CARD:'cartão de crédito',PIX:'Pix',BOLETO:'boleto'}
let state=null,working=false,dialog=null
const student=()=>typeof account!=='undefined'&&account||null
// The answer belongs to the account that asked for it. Another account on the same browser starts from zero.
const current=()=>state&&student()?.id===state.id?state:null

const api=window.arcosPremium={
 disponivel:LIGADO,
 ativo:()=>!!current()?.premium,
 abrir(){
  if(!LIGADO)return
  build()
  draw()
  if(!dialog.open)dialog.showModal()
  if(student())refresh()
 },
 atualizar:()=>LIGADO&&student()?refresh():Promise.resolve()
}
if(!LIGADO)return

async function ask(acao){
 if(!window.arcosNuvem)throw Error('A assinatura não está disponível nesta versão.')
 return arcosNuvem.call('premium',{acao})
}
function keep(next){
 state=next
 dispatchEvent(new Event('arcospremium'))
 if(dialog?.open)draw()
}
async function refresh(){
 try{keep(await ask('estado'))}
 catch(error){if(dialog?.open)note(error.message)}
}
function note(text){dialog.querySelector('[role=status]').textContent=text}

function node(tag,props={},...children){
 const item=Object.assign(document.createElement(tag),props)
 item.append(...children)
 return item
}
function build(){
 if(dialog)return
 document.head.append(node('style',{textContent:`
#premiumSheet{width:min(520px,95vw)}
#premiumSheet .price{font:normal 40px/1 Georgia,serif;margin:4px 0 2px;color:var(--ink)}
#premiumSheet .price small{font:500 15px system-ui;color:var(--mute)}
#premiumSheet ul{margin:16px 0;padding-left:20px;font-size:15px;line-height:1.6}
#premiumSheet .dbody button{display:block;width:100%;min-height:48px;margin:10px 0 0;border-radius:12px;font-size:16px;font-weight:650;text-align:center}
#premiumSheet .dbody .quiet{border:0;background:none;color:var(--mute);font-size:14px;font-weight:500;text-decoration:underline}
#premiumSheet .fine{font-size:13px;color:var(--mute)}
#premiumSheet [role=status]{font-size:14px;color:#88560b;min-height:1.4em}`}))
 dialog=node('dialog',{id:'premiumSheet'},
  node('div',{className:'dhead'},node('strong',{id:'premiumTitle',textContent:'Arcos Lab Premium'}),
   node('button',{type:'button',textContent:'×',ariaLabel:'Fechar',onclick:()=>dialog.close()})),
  node('div',{className:'dbody'},node('div'),node('p',{role:'status'})))
 dialog.setAttribute('aria-labelledby','premiumTitle')
 document.body.append(dialog)
}
const text=value=>node('p',{textContent:value})
const action=(label,run,className='')=>node('button',{type:'button',textContent:label,className,disabled:working,onclick:run})

function draw(){
 const s=current(),body=dialog.querySelector('.dbody>div'),parts=[]
 note('')
 const pay=label=>action(label,()=>go('assinar'),'primary')
 const stop=action('Cancelar assinatura',confirmStop,'quiet')
 if(!student()){
  parts.push(...offer(),action('Entrar ou criar conta',()=>{dialog.close();accountDialog()},'primary'))
 }else if(!s)parts.push(text('Verificando sua assinatura…'))
 else if(s.situacao==='ativa'){
  parts.push(node('h2',{textContent:'Sua assinatura está ativa'}),text(`${money(s.valor)} por mês${methods[s.meio]?', no '+methods[s.meio]:''}. Pago até ${day(s.ate)}.`))
  if(s.cobranca&&s.meio!=='CREDIT_CARD')parts.push(text(`A próxima mensalidade vence em ${day(s.cobranca.vencimento)}.`),pay('Pagar a mensalidade'))
  parts.push(stop)
 }else if(s.situacao==='atrasada'){
  parts.push(node('h2',{textContent:'Mensalidade em aberto'}),text(s.premium?'Seu acesso continua por poucos dias. Pague para não perder o Premium.':'Seu acesso Premium está pausado até o pagamento.'))
  if(s.cobranca)parts.push(pay('Pagar '+money(s.cobranca.valor)))
  parts.push(stop)
 }else if(s.situacao==='aguardando'){
  parts.push(node('h2',{textContent:'Falta o pagamento'}),text('O Pix e o cartão costumam ser confirmados em instantes. O boleto pode levar até 3 dias úteis.'),
   pay('Abrir a página de pagamento'),action('Escolher outra forma de pagamento',()=>go('recomecar')),action('Desistir da assinatura',()=>go('cancelar'),'quiet'))
 }else{
  if(s.situacao==='cancelada')parts.push(node('h2',{textContent:'Assinatura cancelada'}),text(`Não haverá novas cobranças. Seu acesso vai até ${day(s.ate)}.`))
  else parts.push(...offer(s.valor))
  if(s.ligado&&!s.premium)parts.push(pay('Assinar'))
  else if(!s.ligado)parts.push(text('A assinatura ainda não está disponível.'))
 }
 body.replaceChildren(...parts)
}
function offer(value=39.9){
 return [node('p',{className:'price'},money(value),node('small',{textContent:' por mês'})),
  node('ul',{},...['Todas as questões, sem limite por dia','Sua aba pessoal com horas e assuntos','Simulado de sábado da sua prova'].map(t=>node('li',{textContent:t}))),
  node('p',{className:'fine',textContent:'Cartão, Pix ou boleto, na página segura do Asaas. O cartão é cobrado todo mês. No Pix e no boleto, você paga uma cobrança nova por mês. Cancele quando quiser. Nos primeiros 7 dias, você pode desistir e pedir o dinheiro de volta.'})]
}
function confirmStop(){
 const until=current()?.ate
 dialog.querySelector('.dbody>div').replaceChildren(node('h2',{textContent:'Cancelar a assinatura?'}),
  text(until?`As cobranças param agora. O que já foi pago vale até ${day(until)}.`:'As cobranças param agora.'),
  action('Sim, cancelar',()=>go('cancelar'),'primary'),action('Continuar com o Premium',draw))
}
async function go(acao){
 if(working)return
 working=true
 for(const b of dialog.querySelectorAll('.dbody button'))b.disabled=true
 note(acao==='cancelar'?'Cancelando…':'Abrindo a página de pagamento…')
 let problem=''
 try{
  const answer=await ask(acao)
  if(acao==='cancelar')keep(answer)
  else{
   const url=new URL(answer.url)
   if(url.protocol!=='https:'||!/(^|\.)asaas\.com$/.test(url.hostname))throw Error('Endereço de pagamento inválido.')
   location.assign(url)
   return
  }
 }catch(error){problem=error.message||'Não foi possível concluir. Tente de novo.'}
 finally{working=false}
 draw()
 note(problem)
}
// Coming back from the browser history can restore the page with the buttons still disabled.
addEventListener('pageshow',event=>{if(event.persisted&&dialog?.open)api.abrir()})

async function begin(){
 const waitUntil=Date.now()+30000
 while(typeof booting==='undefined'||booting){
  if(Date.now()>waitUntil)return
  await new Promise(done=>setTimeout(done,200))
 }
 el('exitAccount')?.before(node('button',{type:'button',className:'second',textContent:'Meu plano Premium',onclick:()=>{el('authDialog').close();api.abrir()}}))
 const back=new URL(location.href).searchParams.get('premium')==='retorno'
 if(back)history.replaceState(history.state,'',location.pathname+location.hash)
 if(!student())return
 await refresh()
 if(!back)return
 api.abrir()
 // The return address proves nothing. Only the notice from Asaas changes the state, usually within seconds.
 for(const wait of [2,3,5,10,20]){
  if(api.ativo()||!dialog.open)return
  await new Promise(done=>setTimeout(done,wait*1000))
  await refresh()
 }
}
addEventListener('load',begin)
})()
