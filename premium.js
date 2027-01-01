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
 estado:()=>current(),
 pedir:(acao,dados)=>ask(acao,dados),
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

async function ask(acao,dados){
 if(!window.arcosNuvem)throw Error('A assinatura não está disponível nesta versão.')
 return arcosNuvem.call('premium',{...dados,acao})
}
function keep(next){
 // An equal answer must not erase a message or a coupon being typed.
 const same=JSON.stringify(next)===JSON.stringify(state)
 state=next
 dispatchEvent(new Event('arcospremium'))
 if(dialog?.open&&!same)draw()
}
// A partner link (/?cupom=NOME) is remembered for 30 days. The price always comes from the server.
const KEY='arcosCupom'
let coupon=null
const sent=new URL(location.href).searchParams.get('cupom')
if(sent!==null){
 try{if(/^[a-z0-9]{3,20}$/i.test(sent))localStorage.setItem(KEY,JSON.stringify({cupom:sent.toUpperCase(),dia:Date.now()}))}catch{}
 const clean=new URL(location.href)
 clean.searchParams.delete('cupom')
 history.replaceState(history.state,'',clean.pathname+clean.search+clean.hash)
}
function remembered(){
 try{
  const saved=JSON.parse(localStorage.getItem(KEY))
  if(saved&&Date.now()-saved.dia<30*864e5)return saved.cupom
  localStorage.removeItem(KEY)
 }catch{}
 return ''
}
function forget(){coupon=null;try{localStorage.removeItem(KEY)}catch{}}
async function apply(code){
 const id=student()?.id
 coupon=null
 let problem=''
 try{const answer=await ask('cupom',{cupom:code});if(student()?.id===id)coupon={...answer,id}}
 catch(error){problem=error.message;if(error.status===409)forget()}
 draw()
 note(problem)
}
const applied=()=>coupon&&coupon.id===student()?.id?coupon:null
// Opening the screen while the page is still asking must not start a second round, which would undo what the student just did.
let asking=null
function refresh(){
 const id=student()?.id
 if(asking?.id!==id){
  const round=asking={id,done:look().finally(()=>{if(asking===round)asking=null})}
 }
 return asking.done
}
async function look(){
 try{
  keep(await ask('estado'))
  const s=current()
  if(dialog?.open&&s?.cupons&&s.ligado&&!s.premium&&s.situacao==='nenhuma'&&!applied()&&remembered())await apply(remembered())
 }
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
#premiumSheet form{display:flex;gap:8px;align-items:end;margin:14px 0 0}
#premiumSheet form label{display:block;border:0;padding:0;flex:1;font-size:14px;font-weight:600}
#premiumSheet form input{display:block;width:100%;height:48px;margin-top:4px;padding:10px;border:1px solid #bfcfc5;border-radius:9px;font:inherit;font-size:16px;text-transform:uppercase}
#premiumSheet .dbody form button{width:auto;margin:0;padding:0 18px}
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
  parts.push(...offer(),...remembered()?[text(`Entre para usar o cupom ${remembered()}.`)]:[],action('Entrar ou criar conta',()=>{dialog.close();accountDialog()},'primary'))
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
  parts.push(node('h2',{textContent:'Falta o pagamento'}),text(`${money(s.valor)} por mês${s.cupom?', com o cupom '+s.cupom:''}.`),text('O Pix e o cartão costumam ser confirmados em instantes. O boleto pode levar até 3 dias úteis.'),
   pay('Abrir a página de pagamento'),action('Escolher outra forma de pagamento',()=>go('recomecar')),action('Desistir da assinatura',()=>go('cancelar'),'quiet'))
 }else if(s.situacao==='cortesia'){
  parts.push(node('h2',{textContent:'Seu acesso é cortesia'}),text('Você tem o Premium de graça, como parceiro do Arcos Lab.'))
 }else{
  if(s.situacao==='cancelada')parts.push(node('h2',{textContent:'Assinatura cancelada'}),text(`Não haverá novas cobranças. Seu acesso vai até ${day(s.ate)}.`))
  else parts.push(...offer(s.valor,applied()))
  if(s.ligado&&!s.premium){
   if(s.cupons&&s.situacao==='nenhuma')parts.push(couponBox())
   parts.push(pay('Assinar'))
  }
  else if(!s.ligado)parts.push(text('A assinatura ainda não está disponível.'))
 }
 body.replaceChildren(...parts)
}
function couponBox(){
 if(applied())return action('Tirar o cupom '+applied().cupom,()=>{forget();draw()},'quiet')
 const input=node('input',{name:'cupom',maxLength:20,autocomplete:'off',autocapitalize:'characters',spellcheck:false})
 const form=node('form',{},node('label',{},'Tem um cupom?',input),node('button',{textContent:'Aplicar',className:'second'}))
 form.onsubmit=event=>{event.preventDefault();if(input.value.trim()){form.lastChild.disabled=true;note('Conferindo o cupom…');apply(input.value)}}
 return form
}
function offer(value=39.9,discount){
 return [node('p',{className:'price'},money(discount?.valor??value),node('small',{textContent:' por mês'})),
  ...discount?[text(`Cupom ${discount.cupom} aplicado. O preço normal é ${money(discount.cheio)}, e o desconto vale enquanto a assinatura continuar.`)]:[],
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
  const answer=await ask(acao,acao==='assinar'&&applied()?{cupom:applied().cupom}:undefined)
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
