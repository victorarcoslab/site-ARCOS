/* Gera um rascunho a partir de um PDF já baixado. Não escreve em questoes/ e não publica nada.
   Uso: node ferramentas/extrair.mjs <lote> <caderno.pdf> <saida.json>
   Antes, instale o leitor fora do projeto e indique a pasta: PDFJS=/caminho/node_modules/pdfjs-dist */
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
const require=createRequire(import.meta.url)
const {catalogo}=require('./catalogo.cjs'),{extrair,lerPagina}=require('../extrator.js')
const [lote,pdf,saida]=process.argv.slice(2),ref=catalogo().lotes[lote]
if(!ref||!pdf||!saida)throw Error('Uso: node ferramentas/extrair.mjs <lote> <caderno.pdf> <saida.json>')
const lib=await import(pathToFileURL(path.join(process.env.PDFJS||'node_modules/pdfjs-dist','legacy/build/pdf.mjs')))
const doc=await lib.getDocument({data:new Uint8Array(fs.readFileSync(pdf)),isEvalSupported:false}).promise,paginas=[]
for(let p=1;p<=doc.numPages;p++)paginas.push(await lerPagina(await doc.getPage(p),lib.OPS))
/* A variante em espanhol repete a numeração. Passa por outra extração, só com as páginas dela. */
const pedidos=v=>Object.entries(ref.questoes).filter(([k])=>k.endsWith('-es')===v).map(([k,q])=>({n:parseInt(k),pagina:q.pagina}))
const questoes=[]
for(const es of [false,true])for(const r of extrair(paginas,{letras:ref.letras,numeros:pedidos(es)})){
 const chave=r.n+(es?'-es':''),q=ref.questoes[chave]
 if(paginas[(r.pagina||q.pagina||1)-1]?.imagens)r.avisos.push('A página tem imagem. Confira se faz parte da questão.')
 if(q.apoio)r.avisos.push('O catálogo indica texto de apoio na página '+q.apoio+'.')
 questoes.push({id:lote+'-'+chave,n:r.n,...(es?{variante:'es'}:{}),status:'rascunho',resposta:q.resposta,pagina:r.pagina||q.pagina,avisos:r.avisos,
  enunciado:r.enunciado.map(texto=>({tipo:'p',texto})),opcoes:r.opcoes.map(o=>({id:o.id,conteudo:o.texto?[{tipo:'p',texto:o.texto}]:[]}))})
}
fs.writeFileSync(saida,JSON.stringify({lote,prova:ref.prova,apoios:{},questoes},null,1)+'\n')
console.log(ref.titulo+': '+questoes.filter(q=>!q.avisos.length).length+' sem aviso, '+questoes.filter(q=>q.avisos.length).length+' com aviso, de '+questoes.length+'.')
