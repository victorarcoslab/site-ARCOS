/* Extrai questões do texto de um PDF. O resultado é um rascunho: precisa de conferência antes de entrar no catálogo.
   Funciona no navegador (provas pessoais) e no Node (ferramentas/extrair.mjs).
   Página: {largura, altura, itens:[{s,x,y,w,h}]}, com y contado a partir do topo. */
(function(raiz){
'use strict'
const ehNumero=/^(?:quest[aã]o\s*(?:n[ºo°.]*\s*)?)?0*(\d{1,3})\s*(?:[.):–-]\s*|(?=\s)|$)/i
function colunas(p){
 const meio=p.largura/2,uteis=p.itens.filter(i=>i.s.trim().length>2)
 const cruzam=uteis.filter(i=>i.x<meio-12&&i.x+i.w>meio+12).length
 const direita=uteis.filter(i=>i.x>=meio-12&&i.x<p.largura*.65).length
 return direita>=6&&direita>cruzam*2?2:1
}
function linhas(p,pagina){
 const n=colunas(p),meio=p.largura/2,saida=[]
 for(let c=0;c<n;c++){
  const itens=p.itens.filter(i=>i.s.trim()&&i.y>p.altura*.04&&i.y<p.altura*.955&&(n===1||(i.x>=meio-12?1:0)===c)).sort((a,b)=>a.y-b.y||a.x-b.x)
  const grupos=[]
  for(const i of itens){
   const g=grupos.at(-1)
   if(g&&Math.abs(g.y-i.y)<Math.max(2.5,(i.h||10)*.35))g.itens.push(i)
   else grupos.push({y:i.y,itens:[i]})
  }
  for(const g of grupos){
   g.itens.sort((a,b)=>a.x-b.x)
   let texto='',fim=null
   for(const i of g.itens){
    if(fim!==null&&i.x-fim>1.2&&!texto.endsWith(' ')&&!i.s.startsWith(' '))texto+=' '
    texto+=i.s;fim=i.x+i.w
   }
   saida.push({texto:texto.replace(/\s+/g,' ').trim(),x:g.itens[0].x,y:g.y,h:Math.max(...g.itens.map(i=>i.h||10)),pagina,coluna:c})
  }
 }
 return saida
}
/* Cabeçalhos e rodapés repetidos em várias páginas não pertencem às questões. */
function semRepetidas(todas,paginas){
 if(paginas<4)return todas
 const base=l=>l.texto.replace(/\d+/g,'#'),vezes=new Map()
 for(const l of todas){const k=base(l);if(!vezes.has(k))vezes.set(k,new Set());vezes.get(k).add(l.pagina)}
 return todas.filter(l=>l.texto.length<4||/^\(?[A-E]\)?/.test(l.texto)||ehNumero.test(l.texto)&&!/#.*[a-z]{4}/i.test(base(l))||vezes.get(base(l)).size<Math.max(3,paginas*.5))
}
function paragrafos(lista){
 const saida=[];let ant=null
 for(const l of lista){
  if(!l.texto)continue
  const novo=!ant||l.pagina===ant.pagina&&l.coluna===ant.coluna&&l.y-ant.y>ant.h*1.85
  if(novo)saida.push(l.texto)
  else{
   const p=saida.at(-1)
   /* O hífen de quebra é ambíguo ("bem-estar"). Fica no texto e gera aviso. */
   saida[saida.length-1]=/[a-zà-ú]-$/i.test(p)&&/^[a-zà-ú]/.test(l.texto)?p+l.texto:p+' '+l.texto
  }
  ant=l
 }
 return saida
}
function extrair(paginas,{letras,numeros}){
 const todas=semRepetidas(paginas.flatMap((p,i)=>linhas(p,i+1)),paginas.length)
 const pedidos=[...numeros].sort((a,b)=>a.n-b.n),inicios=new Map()
 let desde=0
 for(const {n,pagina} of pedidos){
  const candidatos=[]
  for(let i=desde;i<todas.length;i++){
   const l=todas[i],m=l.texto.match(ehNumero)
   if(!m||Number(m[1])!==n||pagina&&l.pagina!==pagina)continue
   const p=paginas[l.pagina-1],margem=l.coluna?p.largura/2:0
   if(l.x-margem>p.largura*.16)continue
   candidatos.push([i,(/^quest/i.test(l.texto)?4:0)+(m[0].trim()===l.texto?2:0)+(/[.)]/.test(m[0])?1:0)])
  }
  if(!candidatos.length)continue
  const [i]=candidatos.reduce((a,b)=>b[1]>a[1]?b:a)
  inicios.set(n,i);desde=i+1
 }
 return pedidos.map(({n})=>{
  const avisos=[],ini=inicios.get(n)
  if(ini===undefined)return {n,ok:false,avisos:['Número não localizado na página indicada.'],enunciado:[],opcoes:[]}
  let fim=inicios.get(n+1)
  if(fim===undefined){
   /* Sem a questão seguinte, para no próximo número maior ou no fim da página. */
   fim=[...inicios].filter(([k])=>k>n).map(([,i])=>i).sort((a,b)=>a-b)[0]
   if(fim!==undefined||letras!=='CE')avisos.push('A questão seguinte não foi localizada. Confira o fim do texto.')
   const pag=todas[ini].pagina;let limite=ini+1
   while(limite<todas.length&&todas[limite].pagina<=pag)limite++
   fim=Math.min(fim??limite,limite)
  }
  const corpo=todas.slice(ini,fim).map((l,k)=>k?l:{...l,texto:l.texto.replace(ehNumero,'').trim()})
  let enunciado,opcoes
  if(letras==='CE'){enunciado=paragrafos(corpo);opcoes=[{id:'C',texto:''},{id:'E',texto:''}]}
  else{
   const marcas=[];let k=0
   for(const letra of letras){
    const re=new RegExp('^(?:\\('+letra+'\\)|'+letra+'\\s*[).–-]|'+letra+'(?=\\s|$))\\s*'),achadas=[]
    for(let j=k;j<corpo.length;j++)if(re.test(corpo[j].texto))achadas.push(j)
    if(!achadas.length)break
    marcas.push([letra,achadas[0],re]);k=achadas[0]+1
   }
   if(marcas.length!==letras.length){avisos.push('Nem todas as alternativas foram localizadas.');enunciado=paragrafos(corpo);opcoes=[]}
   else{
    enunciado=paragrafos(corpo.slice(0,marcas[0][1]))
    opcoes=marcas.map(([id,i,re],j)=>({id,texto:paragrafos(corpo.slice(i,marcas[j+1]?.[1]).map((l,z)=>z?l:{...l,texto:l.texto.replace(re,'')})).join(' ')}))
    if(opcoes.some(o=>!o.texto))avisos.push('Há alternativa sem texto. Pode ser figura ou fórmula.')
    if(opcoes.at(-1).texto.length>4*Math.max(80,...opcoes.slice(0,-1).map(o=>o.texto.length)))avisos.push('A última alternativa está longa demais. Pode conter o texto de outra questão.')
   }
  }
  const total=enunciado.join(' ')+' '+opcoes.map(o=>o.texto).join(' ')
  if(enunciado.join('').length<12)avisos.push('Enunciado vazio ou curto demais.')
  if(/[\uFFFD\uE000-\uF8FF]/.test(total))avisos.push('Há símbolos que o PDF não traduz para texto.')
  if(/\b(?:figura|gr[aá]fico|imagem|charge|tirinha|mapa|esquema|croqui|planta|quadro|tabela)\b/i.test(total))avisos.push('O texto cita figura, gráfico ou tabela.')
  if(/\b(?:texto|leia|considere)\b[^.]{0,60}\b(?:seguir|anterior|acima|quest[õo]es|itens)\b|\btexto\s+(?:[IVX]+|\d+)\b|\bno texto\b|\bdo texto\b/i.test(enunciado.join(' ')))avisos.push('Pode depender de um texto de apoio.')
  if(/[a-zà-ú]-[a-zà-ú]/i.test(total))avisos.push('Há hífens que podem ser quebra de linha.')
  return {n,ok:!avisos.length,avisos,pagina:todas[ini].pagina,enunciado,opcoes}
 })
}
/* Converte a página do PDF.js. Marca as páginas com imagem para impedir que uma figura some sem aviso. */
async function lerPagina(pagina,OPS){
 const v=pagina.getViewport({scale:1}),conteudo=await pagina.getTextContent(),ops=await pagina.getOperatorList()
 const imagens=new Set([OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.paintImageMaskXObject])
 return {largura:v.width,altura:v.height,imagens:ops.fnArray.filter(f=>imagens.has(f)).length,
  itens:conteudo.items.filter(i=>i.str).map(i=>{const [x,y]=v.convertToViewportPoint(i.transform[4],i.transform[5]);return {s:i.str,x,y,w:i.width,h:i.height}})}
}
const api={extrair,linhas,lerPagina}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else raiz.ArcosExtrator=api
})(typeof window==='undefined'?globalThis:window)
