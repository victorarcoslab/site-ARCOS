/* Impede publicar questão incompleta, sem conferência, sem permissão ou com gabarito diferente do catálogo. */
const fs=require('node:fs'),path=require('node:path')
const {catalogo,raiz}=require('./catalogo.cjs')
const TIPOS=new Set(['p','titulo','fonte','verso','formula','figura','tabela'])
const ESTILOS=new Set(['b','i','u','sub','sup'])
function validar(pasta=path.join(raiz,'questoes'),cat=catalogo()){
 const erros=[],prontas={}
 const trecho=(t,onde)=>{
  const partes=Array.isArray(t)?t:[t]
  if(!partes.length||!partes.every(x=>typeof x==='string'||x&&typeof x.t==='string'&&ESTILOS.has(x.estilo)))erros.push(onde+': texto inválido')
  else if(/\uFFFD/.test(partes.map(x=>x.t??x).join('')))erros.push(onde+': símbolo ilegível')
 }
 const blocos=(lista,onde)=>{
  if(!Array.isArray(lista)||!lista.length)return erros.push(onde+': sem conteúdo')
  for(const b of lista){
   if(!TIPOS.has(b.tipo)){erros.push(onde+': bloco desconhecido');continue}
   if(b.tipo==='figura'){
    if(!/^\/questoes\/img\/[\w-]+\.(?:webp|png|jpg|svg)$/.test(b.src)||!fs.existsSync(path.join(pasta,'img',path.basename(b.src))))erros.push(onde+': figura ausente')
    if(!b.alt?.trim())erros.push(onde+': figura sem texto alternativo')
   }else if(b.tipo==='tabela'){
    if(!Array.isArray(b.linhas)||!b.linhas.length)erros.push(onde+': tabela vazia')
    else for(const l of [...(b.cabecalho?[b.cabecalho]:[]),...b.linhas])l.forEach(c=>trecho(c,onde))
   }else{trecho(b.texto,onde);if(![].concat(b.texto||'').map(x=>x.t??x).join('').trim())erros.push(onde+': bloco vazio')}
  }
 }
 for(const arquivo of fs.readdirSync(pasta).filter(f=>f.endsWith('.json')&&f!=='indice.json').sort()){
  const id=arquivo.slice(0,-5),dados=JSON.parse(fs.readFileSync(path.join(pasta,arquivo),'utf8')),ref=cat.lotes[id]
  if(!ref){erros.push(arquivo+': lote fora do catálogo');continue}
  const vistas=new Set();prontas[id]=[]
  for(const q of dados.questoes){
   const chave=q.n+(q.variante?'-'+q.variante:''),onde=id+'-'+chave,oficial=ref.questoes[chave]
   if(vistas.has(chave))erros.push(onde+': repetida')
   vistas.add(chave)
   if(!oficial){erros.push(onde+': fora do catálogo ou anulada');continue}
   if(q.id!==onde)erros.push(onde+': id diferente do histórico')
   if(!q.canonico)erros.push(onde+': sem id canônico')
   if(q.status!=='conferida'||!/^\d{4}-\d\d-\d\d$/.test(q.revisao?.em||'')||!q.revisao?.fonte)erros.push(onde+': sem conferência registrada')
   if(q.direitos?.exibir!==true||!q.direitos?.base)erros.push(onde+': sem permissão de exibição registrada')
   if(q.resposta!==oficial.resposta)erros.push(onde+': gabarito diferente do catálogo')
   if(q.opcoes?.map(o=>o.id).join('')!==ref.letras)erros.push(onde+': alternativas incompletas')
   else if(ref.letras!=='CE')q.opcoes.forEach(o=>blocos(o.conteudo,onde+' '+o.id))
   blocos(q.enunciado,onde)
   for(const a of q.apoio||[])blocos(dados.apoios?.[a],onde+' apoio '+a)
   if(q.comentarios&&(Object.keys(q.comentarios).sort().join('')!==[...ref.letras].sort().join('')||!q.origemComentarios))erros.push(onde+': comentários incompletos ou sem origem')
   prontas[id].push(chave)
  }
 }
 /* A classificação (assunto e dificuldade estimada) só pode falar de questões que existem. */
 const guias=path.join(raiz,'classificacao')
 if(fs.existsSync(guias))for(const arquivo of fs.readdirSync(guias).filter(f=>f.endsWith('.json'))){
  const id=arquivo.slice(0,-5),ids=new Set((prontas[id]||[]).map(k=>id+'-'+k))
  for(const [q,c] of Object.entries(JSON.parse(fs.readFileSync(path.join(guias,arquivo),'utf8')))){
   if(!ids.has(q))erros.push(q+': classificada, mas não está no banco')
   if(!c.tema||!c.assunto?.trim()||!['Fácil','Média','Difícil'].includes(c.dificuldade))erros.push(q+': classificação incompleta')
  }
 }
 return {erros,prontas,cat}
}
module.exports={validar}
if(require.main===module){
 const {erros,prontas}=validar()
 if(erros.length){console.error(erros.join('\n'));process.exit(1)}
 fs.writeFileSync(path.join(raiz,'questoes/indice.json'),JSON.stringify({versao:1,lotes:prontas})+'\n')
 console.log(Object.values(prontas).flat().length+' questões válidas. Índice atualizado.')
}
