/* Explicações por alternativa, guardadas em comentarios/<lote>.json, fora dos lotes de questões.
   Assim, transcrever de novo um caderno não apaga as explicações. Formato em ferramentas/LEIAME.md. */
const fs=require('node:fs'),path=require('node:path'),{raiz}=require('./catalogo.cjs')
const ORIGEM='Explicações de estudo elaboradas com IA. A letra do gabarito vem da banca.'
/* Acrescenta as explicações aos lotes de `pasta` e devolve os erros encontrados. */
function juntar(pasta,cat,origem=path.join(raiz,'comentarios')){
 const erros=[];let total=0
 if(!fs.existsSync(origem))return {erros,total}
 for(const arquivo of fs.readdirSync(origem).filter(f=>f.endsWith('.json')).sort()){
  const lote=arquivo.slice(0,-5),ref=cat.lotes[lote],alvo=path.join(pasta,arquivo)
  if(!ref||!fs.existsSync(alvo)){erros.push('comentarios/'+arquivo+': lote sem questões');continue}
  const dados=JSON.parse(fs.readFileSync(alvo,'utf8')),porId=new Map(dados.questoes.map(q=>[q.id,q]))
  for(const [id,c] of Object.entries(JSON.parse(fs.readFileSync(path.join(origem,arquivo),'utf8')))){
   const q=porId.get(id),letras=[...ref.letras],textos=letras.map(l=>c.motivos?.[l])
   if(!q){erros.push(id+': explicação de questão que não está no site');continue}
   if(c.resposta!==q.resposta)erros.push(id+': explicação escrita para outro gabarito')
   if(Object.keys(c.motivos||{}).length!==letras.length||!textos.every(t=>typeof t==='string'&&t.trim().length>15))erros.push(id+': falta explicação em alguma alternativa')
   else if(new Set(textos).size!==letras.length)erros.push(id+': explicações repetidas')
   if(!/^\d{4}-\d\d-\d\d$/.test(c.em||''))erros.push(id+': explicação sem data')
   q.comentarios=c.motivos;q.origemComentarios=ORIGEM;total++
  }
  fs.writeFileSync(alvo,JSON.stringify(dados))
 }
 return {erros,total}
}
module.exports={juntar}
