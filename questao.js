/* Componente único de questão em texto, usado em concursos, vestibulares e provas pessoais.
   Todo o conteúdo entra por textContent. Nenhum HTML vindo dos dados é interpretado. */
(function(){
'use strict'
const BASE='/questoes/'
const IMAGEM=/^\/questoes\/img\/[\w-]+\.(?:webp|png|jpg|svg)$/
const LOTE=/^(?:[0-9a-f]{12}|v\d{1,3})$/
let indice={},repetidas=new Set(),lotes=new Map(),serie=0

function criar(tag,classe,texto){
 const no=document.createElement(tag)
 if(classe)no.className=classe
 if(texto!=null)no.textContent=texto
 return no
}
async function iniciar(){
 try{
  const r=await fetch(BASE+'indice.json',{signal:AbortSignal.timeout(3000)})
  if(!r.ok)throw Error()
  const dados=await r.json()
  repetidas=new Set(dados.repetidas||[])
  indice=Object.fromEntries(Object.entries(dados.lotes||{}).map(([k,v])=>[k,new Set(v.map(String))]))
 }catch{indice={};repetidas=new Set()}
}
const chave=(n,idioma)=>String(n)+(idioma?'-'+idioma:'')
function tem(lote,n,idioma){return !!indice[lote]?.has(chave(n,idioma))}
async function buscar(lote,n,idioma){
 if(!LOTE.test(lote))throw Error('Lote inválido')
 if(!lotes.has(lote)){
  const pedido=fetch(BASE+lote+'.json',{signal:AbortSignal.timeout(15000)}).then(r=>{if(!r.ok)throw Error('Lote indisponível');return r.json()})
  lotes.set(lote,pedido)
  pedido.catch(()=>lotes.delete(lote))
 }
 const dados=await lotes.get(lote)
 const q=dados.questoes.find(q=>q.n===Number(n)&&(q.variante||'')===(idioma||''))
 if(!q||q.status!=='conferida')throw Error('Questão indisponível')
 return {...q,blocosApoio:(q.apoio||[]).flatMap(id=>dados.apoios[id]||[])}
}

function trechos(alvo,texto){
 for(const parte of Array.isArray(texto)?texto:[texto]){
  if(typeof parte==='string'){alvo.append(parte);continue}
  const tag={b:'strong',i:'em',u:'u',sub:'sub',sup:'sup'}[parte.estilo]||'span'
  alvo.append(criar(tag,'',parte.t))
 }
 return alvo
}
function ampliar(bloco){
 const janela=criar('dialog','qZoom'),fechar=criar('button','','Fechar'),area=criar('div','qZoomArea'),img=criar('img')
 janela.setAttribute('aria-label','Figura ampliada')
 fechar.type='button';fechar.onclick=()=>janela.close()
 img.src=bloco.src;img.alt=bloco.alt
 area.tabIndex=0;area.append(img)
 janela.append(fechar,area);janela.onclose=()=>janela.remove()
 document.body.append(janela);janela.showModal()
}
/* dentro=true quando o bloco fica no rótulo de uma alternativa: só elementos de linha e sem botão. */
function bloco(b,dentro){
 if(b.tipo==='figura'){
  if(!IMAGEM.test(b.src))return criar('span','qFalha','Figura indisponível. Consulte o original.')
  const caixa=criar(dentro?'span':'figure','qFigura'),img=criar('img')
  img.src=b.src;img.alt=b.alt;img.decoding='async'
  if(b.largura&&b.altura){img.width=b.largura;img.height=b.altura}
  caixa.append(img)
  if(!dentro){
   const zoom=criar('button','qAmpliar','Ampliar figura');zoom.type='button';zoom.onclick=()=>ampliar(b)
   if(b.legenda)caixa.append(trechos(criar('figcaption'),b.legenda))
   caixa.append(zoom)
  }
  return caixa
 }
 if(b.tipo==='tabela'){
  const caixa=criar('div','qTabela'),t=criar('table')
  caixa.tabIndex=0;caixa.setAttribute('role','region');caixa.setAttribute('aria-label',b.legenda?'Tabela: '+b.legenda:'Tabela da questão')
  if(b.legenda)t.append(criar('caption','',b.legenda))
  const linha=(celulas,tag)=>{const tr=criar('tr');for(const c of celulas){const no=trechos(criar(tag),c);if(tag==='th')no.scope='col';tr.append(no)}return tr}
  if(b.cabecalho){const h=criar('thead');h.append(linha(b.cabecalho,'th'));t.append(h)}
  const corpo=criar('tbody');for(const l of b.linhas)corpo.append(linha(l,'td'))
  t.append(corpo);caixa.append(t);return caixa
 }
 const classe={titulo:'qTitulo',fonte:'qFonte',verso:'qVerso',formula:'qFormula'}[b.tipo]||'qTexto'
 return trechos(criar(dentro?'span':'p',classe),b.texto)
}
const blocos=(alvo,lista,dentro)=>{for(const b of lista||[])alvo.append(bloco(b,dentro));return alvo}
function plano(lista){
 return (lista||[]).map(b=>b.tipo==='figura'?'[Figura: '+b.alt+']':b.tipo==='tabela'?[b.cabecalho||[],...b.linhas].map(l=>l.map(c=>[].concat(c).map(x=>x.t??x).join('')).join(' | ')).join('\n'):[].concat(b.texto).map(x=>x.t??x).join('')).join('\n')
}
function textoPlano(q,nome=x=>x){
 return [plano(q.blocosApoio),plano(q.enunciado),...q.opcoes.map(o=>nome(o.id)+(o.conteudo?.length?') '+plano(o.conteudo):''))].filter(Boolean).join('\n')
}

/* op: {nome(letra), aviso, responder(letra)}. Devolve {corrigir(escolha,resposta,comentarios,origem)}. */
function montar(alvo,q,op){
 const id='q'+(++serie),nome=op.nome||(x=>x),caixa=criar('div','qNativa')
 caixa.setAttribute('role','group');caixa.setAttribute('aria-label','Questão '+q.n)
 if(op.aviso)caixa.append(criar('p','qAviso',op.aviso))
 if(q.blocosApoio?.length){
  const apoio=criar('div','qApoio');apoio.lang=q.idiomaApoio||'pt-BR'
  apoio.append(criar('p','qRotulo','Texto de apoio'));caixa.append(blocos(apoio,q.blocosApoio))
 }
 const form=criar('form','qForm'),grupo=criar('fieldset'),legenda=criar('legend')
 legenda.id=id+'-enunciado'
 caixa.append(blocos(Object.assign(criar('div','qEnunciado'),{id:id+'-texto'}),q.enunciado))
 legenda.textContent='Alternativas da questão '+q.n
 grupo.setAttribute('aria-describedby',id+'-texto');grupo.append(legenda)
 const cartoes=new Map()
 for(const o of q.opcoes){
  const cartao=criar('div','qOpcao'),rotulo=criar('label'),radio=criar('input'),texto=criar('span','qConteudo')
  radio.type='radio';radio.name=id;radio.value=o.id
  rotulo.append(radio,criar('span','qLetra',o.conteudo?.length?nome(o.id):''))
  if(o.conteudo?.length)blocos(texto,o.conteudo,true)
  else{rotulo.children[1].remove();texto.textContent=nome(o.id)}
  rotulo.append(texto);cartao.append(rotulo);grupo.append(cartao);cartoes.set(o.id,cartao)
  /* Selecionar um trecho com o mouse não marca a alternativa. */
  rotulo.addEventListener('click',e=>{const s=getSelection();if(e.target!==radio&&s&&!s.isCollapsed&&s.containsNode(rotulo,true))e.preventDefault()})
 }
 const enviar=criar('button','primary qEnviar','Responder')
 enviar.type='submit';enviar.disabled=true
 form.append(grupo,enviar);caixa.append(form)
 form.onchange=()=>{enviar.disabled=false}
 let respondida=false
 form.onsubmit=e=>{
  e.preventDefault()
  const letra=form.querySelector('input:checked')?.value
  if(respondida||!letra)return
  respondida=true;op.responder(letra)
 }
 alvo.replaceChildren(caixa)
 return {corrigir(escolha,resposta,comentarios,origem){
  respondida=true;grupo.disabled=true;enviar.remove()
  for(const [letra,cartao] of cartoes){
   const certa=letra===resposta,minha=letra===escolha
   cartao.classList.toggle('certa',certa);cartao.classList.toggle('errada',minha&&!certa)
   if(certa||minha)cartao.append(criar('p','qSelo',certa&&minha?'✓ Sua resposta · Gabarito da banca':certa?'✓ Gabarito da banca':'✕ Sua resposta'))
   if(comentarios?.[letra])cartao.append(criar('p','qMotivo',comentarios[letra]))
  }
  if(comentarios&&origem)form.append(criar('small','qOrigem',origem))
 }}
}
window.ArcosQuestao={iniciar,tem,repetida:id=>repetidas.has(id),buscar,montar,textoPlano,contar:lote=>indice[lote]?.size||0,total:()=>Object.values(indice).reduce((s,x)=>s+x.size,0)}
})()
