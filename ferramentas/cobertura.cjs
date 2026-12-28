/* Conta o acervo inteiro. Uso: node ferramentas/cobertura.cjs [pasta-do-banco-editorial] */
const fs=require('node:fs'),path=require('node:path')
const {validar}=require('./validar.cjs')
const {raiz}=require('./catalogo.cjs')
const {erros,prontas,cat}=validar()
if(erros.length)throw Error(erros.join('\n'))
const {lotes,notas,semMapa}=cat,destino=path.join(raiz,'relatorios')
const lista=Object.entries(lotes).map(([id,l])=>{
 const chaves=Object.keys(l.questoes),feitas=new Set(prontas[id]||[])
 return {id,modalidade:l.modalidade,areas:l.areas||['concursos'],titulo:l.titulo,banca:l.banca,fonte:new URL(l.prova).host,prova:l.prova,total:chaves.length,prontas:feitas.size,anuladas:l.anuladas||[],
  semPagina:chaves.filter(k=>!l.questoes[k].pagina).length,comNotas:chaves.filter(k=>notas[id+'-'+k]).length,pendentes:chaves.filter(k=>!feitas.has(k))}
})
/* Cruza o banco editorial pelo caderno e número, incluindo as versões equivalentes. */
let banco=null
const pasta=process.argv[2]
if(pasta){
 const normal=u=>u.split('#')[0],porProva=new Map(Object.entries(lotes).map(([id,l])=>[normal(l.prova),id]))
 banco={indexadas:0,pendencias:0,comTexto:0,ligadas:[],fora:[]}
 for(const area of fs.readdirSync(pasta)){
  const dir=path.join(pasta,area),ind=JSON.parse(fs.readFileSync(path.join(dir,'indice.json'),'utf8'))
  const itens=ind.lotes.flatMap(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))),vistos=new Set()
  banco.indexadas+=ind.ids.length;banco.pendencias+=ind.pendencias.length
  for(const q of itens){
   if(!ind.ids.includes(q.id)||vistos.has(q.id))continue
   vistos.add(q.id);if(q.enunciado&&q.alternativas)banco.comTexto++
   const alvos=[q,...(q.equivalencias||[])].map(x=>{const id=porProva.get(normal(x.prova));return id&&lotes[id].questoes[x.numero]?id+'-'+x.numero:null}).filter(Boolean)
   if(alvos.length)banco.ligadas.push({banco:q.id,catalogo:alvos});else banco.fora.push(q.id)
  }
  for(const id of ind.ids)if(!vistos.has(id))banco.fora.push(id+' (sem registro no lote)')
 }
}
const soma=(l,k)=>l.reduce((s,x)=>s+x[k],0),fmt=n=>n.toLocaleString('pt-BR')
const conc=lista.filter(l=>l.modalidade==='concurso'),vest=lista.filter(l=>l.modalidade==='vestibular')
const linha=(nome,l)=>`| ${nome} | ${l.length} | ${fmt(soma(l,'total'))} | ${fmt(soma(l,'prontas'))} | ${fmt(soma(l,'total')-soma(l,'prontas'))} |`
/* Motivos gravados por ferramentas/transcrever/exporta.py. Só valem para o que segue pendente. */
const arqMotivos=path.join(destino,'pendencias.json'),motivos=fs.existsSync(arqMotivos)?JSON.parse(fs.readFileSync(arqMotivos,'utf8')):{}
const GRUPOS=[
 ['Caderno sem acesso automático (FUVEST, dois da Quadrix)',/^caderno-inacessivel/],
 ['Alternativas não identificadas, em geral porque as letras são imagens',/^(?:sem-alternativas|alternativa|estilo-|marca-no-texto|enunciado)/],
 ['Dúvida sobre qual texto de apoio pertence à questão, ou texto de apoio com trecho incerto',/^(?:entre-sem|cita-|apoio|sem-texto|sobra|seguinte|recuo|numero-solto|ajuste|inicio|PALPITE)/],
 ['Fórmula, símbolo ou linha que não saiu fiel ao original',/^(?:formula|texto-perdido|linhas|simbolo|vao|traco|hifen|leitura)/],
 ['Figura cortada, ilegível ou misturada às alternativas',/^(?:fig|grafico|texto-ao-lado)/],
 ['Versão em espanhol do vestibular',/^versao/],
 ['Questão não localizada no caderno',/^nao-localizada/]]
const contagem=Object.fromEntries(GRUPOS.map(g=>[g[0],0]));let semMotivo=0
for(const l of lista)for(const k of l.pendentes){const m=motivos[l.id]?.[k],g=m&&GRUPOS.find(g=>g[1].test(m));if(g)contagem[g[0]]++;else semMotivo++}
const iguais=new Map();for(const id of Object.keys(prontas))for(const q of JSON.parse(fs.readFileSync(path.join(raiz,'questoes',id+'.json'),'utf8')).questoes)iguais.set(q.canonico,(iguais.get(q.canonico)||0)+1)
const grupos={};for(const l of conc)(grupos[l.fonte]??=[]).push(l)
const md=['# Cobertura das questões em texto','',
'Gerado por `node ferramentas/cobertura.cjs`. Pronta significa enunciado, alternativas e recursos conferidos com o original, exibidos sem PDF. O total conta registros do catálogo. Entre as prontas há '+fmt(iguais.size)+' questões diferentes; as demais se repetem em outro caderno.','',
'| Modalidade | Cadernos | Questões | Prontas | Pendentes |','|---|---:|---:|---:|---:|',
linha('Concursos',conc),linha('Vestibulares',vest),linha('**Total**',lista),'',
'As áreas de vestibular compartilham cadernos. Não some as linhas abaixo.','',
'| Área | Cadernos | Questões | Prontas | Pendentes |','|---|---:|---:|---:|---:|',
linha('Medicina',vest.filter(l=>l.areas.includes('medicina'))),linha('Administração',vest.filter(l=>l.areas.includes('administracao'))),'',
'## Concursos por fonte do caderno','','| Fonte | Cadernos | Questões | Prontas | Pendentes |','|---|---:|---:|---:|---:|',
...Object.entries(grupos).sort((a,b)=>soma(b[1],'total')-soma(a[1],'total')).map(([k,l])=>linha(k,l)),'',
'## Vestibulares por caderno','','As versões em inglês e espanhol contam separadamente.','','| Caderno | Questões | Prontas | Pendentes | Anuladas | Sem página |','|---|---:|---:|---:|---|---:|',
...vest.map(l=>`| ${l.titulo} | ${l.total} | ${l.prontas} | ${l.total-l.prontas} | ${l.anuladas.join(', ')||'—'} | ${l.semPagina} |`),'',
'## Por que falta','','| Motivo | Questões |','|---|---:|',
...Object.entries(contagem).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`| ${k} | ${fmt(n)} |`),...(semMotivo?[`| Sem motivo registrado | ${fmt(semMotivo)} |`]:[]),'',
'## Outras pendências','',
`- ${fmt(soma(conc,'comNotas'))} questões de concurso já têm comentário por alternativa. Comentário não substitui o enunciado.`,
`- ${semMapa.length} materiais de vestibular têm só link, sem questões mapeadas: ${semMapa.map(x=>x.titulo).join('; ')}.`,
...(banco?[`- Banco editorial: ${banco.indexadas} registros e ${banco.pendencias} pendências. Com enunciado e alternativas: ${banco.comTexto}. Correspondem a questões do catálogo: ${banco.ligadas.length}. Fora do catálogo: ${banco.fora.length}.`]:[]),
'- A lista por ID está em `cobertura.json` e o motivo de cada pendência em `pendencias.json`.',''].join('\n')
fs.mkdirSync(destino,{recursive:true})
fs.writeFileSync(path.join(destino,'cobertura.md'),md)
fs.writeFileSync(path.join(destino,'cobertura.json'),JSON.stringify({lotes:lista,semMapa,banco})+'\n')
console.log(md)
