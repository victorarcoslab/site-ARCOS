// Partner screens: what an influencer earned, and the register used by the administrator.
// Nothing appears while the subscription is turned off in premium.js. The server decides who sees each screen.
(()=>{
const premium=window.arcosPremium
if(!premium?.disponivel)return
const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const percent=n=>n==null?'a definir':Number(n).toLocaleString('pt-BR')+'%'
const plain=n=>n==null?'':String(n).replace('.',',')
const day=iso=>iso.split('-').reverse().join('/')
const today=()=>new Date().toLocaleDateString('sv',{timeZone:'America/Sao_Paulo'})
// This file runs before the main script of the page, so it cannot use el() while loading.
const el=id=>document.getElementById(id)
let dialog,working=false

function node(tag,props={},...children){
 const item=Object.assign(document.createElement(tag),props)
 item.append(...children)
 return item
}
const text=(value,className='')=>node('p',{textContent:value,className})
const button=(label,run,className='second')=>node('button',{type:'button',textContent:label,className,onclick:run})
function note(value){dialog.querySelector('[role=status]').textContent=value}

function show(title,...parts){
 if(!dialog){
  document.head.append(node('style',{textContent:`
#partnerSheet{width:min(720px,95vw)}
#partnerSheet .sums{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:14px 0}
#partnerSheet .sums div{background:#f5f9f5;border-radius:12px;padding:12px 14px;font-size:13px;color:var(--mute)}
#partnerSheet .sums strong{display:block;font-size:22px;color:var(--ink);font-variant-numeric:tabular-nums}
#partnerSheet table{width:100%;border-collapse:collapse;font-size:14px}
#partnerSheet :is(th,td){text-align:left;padding:9px 6px;border-bottom:1px solid #e5ece5;overflow-wrap:anywhere}
#partnerSheet :is(th,td):last-child{text-align:right;font-variant-numeric:tabular-nums}
#partnerSheet .share{overflow-wrap:anywhere;font-weight:600}
#partnerSheet form{display:grid;align-items:end;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:12px 0 20px}
#partnerSheet label{display:block;border:0;padding:0;font-size:14px;font-weight:600}
#partnerSheet label.check{display:flex;gap:9px;align-items:center;min-height:44px}
#partnerSheet input:not([type=checkbox]){display:block;width:100%;height:46px;margin-top:4px;padding:10px;border:1px solid #bfcfc5;border-radius:9px;font:inherit;font-size:16px;background:#fff;color:var(--ink)}
#partnerSheet input[type=checkbox]{width:20px;height:20px}
#partnerSheet .dbody button{min-height:46px;margin:0;border-radius:12px;font-size:15px;text-align:center}
#partnerSheet .row button{width:auto;padding:0 18px}
#partnerSheet .row{justify-content:flex-start;display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
#partnerSheet article{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:12px 0}
#partnerSheet article h3{margin:0 0 4px}
#partnerSheet [role=status]{font-size:14px;color:#88560b;min-height:1.4em}`}))
  dialog=node('dialog',{id:'partnerSheet'},
   node('div',{className:'dhead'},node('strong',{id:'partnerTitle'}),node('button',{type:'button',textContent:'×',ariaLabel:'Fechar',onclick:()=>dialog.close()})),
   node('div',{className:'dbody'},node('p',{role:'status'}),node('div')))
  dialog.setAttribute('aria-labelledby','partnerTitle')
  document.body.append(dialog)
 }
 dialog.querySelector('#partnerTitle').textContent=title
 dialog.querySelector('.dbody>div').replaceChildren(...parts)
 note('')
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
async function load(title,acao,draw){
 el('authDialog').close()
 show(title,text('Carregando…'))
 const id=account?.id
 try{
  const data=await premium.pedir(acao)
  if(account?.id===id)draw(data)
 }catch(error){show(title,text(error.message))}
}
async function send(acao,data,done){
 if(working)return
 working=true
 note('Salvando…')
 try{admin(await premium.pedir(acao,data));note(done)}
 catch(error){note(error.message);dialog.scrollTop=0}
 finally{working=false}
}

const sums=p=>node('div',{className:'sums'},...[['Assinantes ativos',p.assinantes],['Liberado para receber',money(p.saldo)],['Em espera',money(p.aguardando)],['Já recebido',money(p.recebido)]]
 .map(([label,value])=>node('div',{},node('strong',{textContent:value}),label)))
const table=(heads,rows)=>node('table',{},node('thead',{},node('tr',{},...heads.map(h=>node('th',{textContent:h})))),
 node('tbody',{},...rows.map(r=>node('tr',{},...r.map(c=>node('td',{textContent:c}))))))
const linkOf=p=>'https://arcoslab.com/?cupom='+p.cupom
function share(p){
 return [text(linkOf(p),'share'),node('div',{className:'row'},button('Copiar link',async()=>{
  try{await navigator.clipboard.writeText(linkOf(p));note('Link copiado.')}catch{note('Não foi possível copiar. Selecione o link acima.')}
 }))]
}
function history(p){
 return [
  node('h3',{textContent:'Comissão por mês'}),
  p.meses.length?table(['Mês','Mensalidades pagas','Comissão'],p.meses.map(m=>[m.mes.split('-').reverse().join('/'),m.pagamentos,money(m.valor)])):text('Ainda não há mensalidades pagas com este cupom.'),
  ...p.repasses.length?[node('h3',{textContent:'Pagamentos feitos a você'}),table(['Data','Observação','Valor'],p.repasses.map(r=>[day(r.feito_em),r.nota,money(r.valor)]))]:[]
 ]
}
function mine(p){
 show('Painel do parceiro',node('h2',{textContent:'Cupom '+p.cupom}),
  ...p.ativo?[text(`Quem assina com o seu cupom paga ${percent(p.desconto)} a menos. Você recebe ${percent(p.comissao)} de cada mensalidade paga enquanto a pessoa continuar assinando.`),...share(p)]
   :[text('Este cupom não aceita novos assinantes. Você continua recebendo pelos que já assinam com ele.')],
  sums(p),text(`Cada comissão é liberada ${p.carencia} dias depois do pagamento. Mensalidade devolvida ao aluno não gera comissão.`),
  ...history(p))
}

// Fields: [name, label, value, type, extra properties]
function form(fields,label,run){
 const inputs=fields.map(([name,title,value,type='text',extra])=>{
  const check=type==='checkbox',input=node('input',{name,type,...check?{checked:!!value}:{value:value??''},...extra})
  return node('label',{className:check?'check':''},...check?[input,title]:[title,input])
 })
 const item=node('form',{},...inputs,node('button',{textContent:label,className:'primary'}))
 item.onsubmit=event=>{
  event.preventDefault()
  run(Object.fromEntries(Array.from(item.elements).filter(i=>i.name).map(i=>[i.name,i.type==='checkbox'?i.checked:i.value])))
 }
 return item
}
const number={inputMode:'decimal'}
function edit(list,p={ativo:true}){
 show(p.id?'Editar parceiro':'Novo parceiro',
  form([
   ['nome','Nome do parceiro',p.nome,'text',{required:true,maxLength:80}],
   ['cupom','Cupom (letras e números)',p.cupom,'text',{required:true,maxLength:20,pattern:'[A-Za-z0-9]{3,20}'}],
   ['email','E-mail da conta dele no site (opcional)',p.email,'email'],
   ['comissao','Comissão só dele, em % (vazio = geral)',plain(p.comissao_propria),'text',number],
   ['desconto','Desconto só dele, em % (vazio = geral)',plain(p.desconto_proprio),'text',number],
   ['ativo','Cupom aceita novos assinantes',p.ativo,'checkbox'],
   ['acesso_gratis','Dar o Premium de graça a ele',p.acesso_gratis,'checkbox']
  ],'Salvar',data=>send('parceiro_salvar',{...data,id:p.id},'Parceiro salvo.')),
  text('O e-mail liga o painel de ganhos à conta do parceiro. Mudanças de porcentagem valem para as próximas assinaturas.'),
  button('Voltar',()=>admin(list)))
}
function payout(list,p){
 const id=crypto.randomUUID()
 show('Registrar pagamento',node('h2',{textContent:p.nome}),text(`Saldo liberado: ${money(p.saldo)}. O site só anota: faça o Pix no seu banco antes.`),
  form([['valor','Valor pago, em R$',plain(p.saldo),'text',{...number,required:true}],['feito_em','Data',today(),'date',{required:true,max:today()}],['nota','Observação (o parceiro vê)','Pix','text',{maxLength:200}]],
   'Registrar',data=>send('repasse',{...data,id,parceiro:p.id},'Pagamento registrado.')),
  button('Voltar',()=>admin(list)))
}
function admin(list){
 const a=list.ajustes
 const net=a.comissao==null||a.desconto==null?null:Math.max(5,Math.round(list.preco*(100-a.desconto))/100)
 show('Parceiros e cupons',
  node('h3',{textContent:'Regras gerais'}),
  form([
   ['comissao','Comissão do parceiro, em %',plain(a.comissao),'text',number],
   ['desconto','Desconto do aluno, em %',plain(a.desconto),'text',number],
   ['carencia','Espera para liberar, em dias',a.carencia_dias,'text',{inputMode:'numeric',required:true}],
   ['ligado','Aceitar cupons no site',a.ligado,'checkbox']
  ],'Salvar regras',data=>send('parceiros_ajustar',data,'Regras salvas.')),
  text(net==null?'Escolha a comissão e o desconto para poder aceitar cupons.':`Com cupom, o aluno paga ${money(net)} por mês e o parceiro recebe ${money(net*a.comissao/100)}. Sobram ${money(net-net*a.comissao/100)}, antes da taxa do Asaas e dos impostos.`),
  node('div',{className:'row'},button('Novo parceiro',()=>edit(list),'primary')),
  ...list.parceiros.length?list.parceiros.map(p=>node('article',{},
   node('h3',{textContent:p.nome+(p.ativo?'':' (parado)')}),
   text(`Cupom ${p.cupom}. Comissão ${percent(p.comissao)}, desconto ${percent(p.desconto)}.${p.email?'':' Sem conta ligada.'}`),
   sums(p),node('div',{className:'row'},button('Editar',()=>edit(list,p)),
    ...p.saldo>0?[button('Registrar pagamento',()=>payout(list,p))]:[],
    button('Copiar link',async()=>{try{await navigator.clipboard.writeText(linkOf(p));note('Link de '+p.nome+' copiado.')}catch{note(linkOf(p))}dialog.scrollTop=0})))):[text('Nenhum parceiro cadastrado.')])
}

const buttons=[
 ['parceiro',button('Meus ganhos de parceiro',()=>load('Painel do parceiro','parceiro',mine))],
 ['administra',button('Parceiros e cupons',()=>load('Parceiros e cupons','parceiros',admin))]
]
function place(){
 const state=premium.estado()
 for(const [field,item] of buttons){
  if(!item.isConnected)el('exitAccount')?.before(item)
  item.hidden=!state?.[field]
 }
}
addEventListener('arcospremium',place)
// Another account may have entered since the last answer, so look again when the account window opens.
new MutationObserver(place).observe(el('authDialog'),{attributes:true,attributeFilter:['open']})
if(premium.estado())place()
})()
