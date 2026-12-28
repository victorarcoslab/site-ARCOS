/* Lê o catálogo do próprio site (acervo e provas de vestibular) sem duplicar dados. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const raiz=path.join(__dirname,'..')
function catalogo(){
 const html=fs.readFileSync(path.join(raiz,'index.html'),'utf8'),janela={}
 for(const [,src] of html.matchAll(/<script src="\/((?:acervo|resolucoes)-[a-f0-9]+\.js)"/g))vm.runInNewContext(fs.readFileSync(path.join(raiz,src),'utf8'),{window:janela})
 for(const [,src] of html.matchAll(/<script src="\/(provas-[a-z]+\.js)"/g))vm.runInNewContext(fs.readFileSync(path.join(raiz,src),'utf8'),{window:janela})
 const ler=nome=>JSON.parse(html.match(new RegExp('^const '+nome+'=(.*)$','m'))[1])
 const examLists=ler('examLists'),vCatalog=ler('vCatalog'),lotes={}
 for(const b of janela.ArcosData.books){
  const questoes={}
  for(const [n,resposta,pagina,tema,,apoio] of b.rows)questoes[n]={resposta,pagina,tema:janela.ArcosData.topics[tema],apoio:apoio||null}
  lotes[b.id]={modalidade:'concurso',titulo:b.board+' '+b.year+' · '+b.title,banca:b.board,ano:b.year,prova:b.url,gabarito:b.keyUrl,letras:b.letters,questoes}
 }
 for(const p of janela.ArcosProvas||[])vCatalog.push([p.lote,p.temas,p.paginas,p.paginasEspanhol||[],p])
 for(const [indice,temas,paginas,paginasEs,nova] of vCatalog){
  if(lotes['v'+indice])throw Error('Lote repetido: v'+indice)
  const p=nova||examLists.medicina[indice],inicio=p.inicio||1,questoes={},anuladas=[]
  const areas=nova?[...p.areas]:Object.keys(examLists).filter(a=>examLists[a].some(x=>x.prova===p.prova)),mapeadas=new Map()
  for(const [tema,lista] of Object.entries(temas))for(const faixa of lista.split(' ')){const [a,z=a]=faixa.split('-').map(Number);for(let n=a;n<=z;n++)mapeadas.set(n,[...(mapeadas.get(n)||[]),tema])}
  for(let j=0;j<p.respostas.length;j++){
   const n=inicio+j,k=n-(p.inicioEspanhol||(indice<6?11:1))
   if(p.respostas[j]==='X'){anuladas.push(n);continue}
   questoes[n]={resposta:p.respostas[j],pagina:paginas[j]||null,noTreino:mapeadas.has(n),temas:mapeadas.get(n)||[]}
   if(paginasEs.length&&k>=0&&k<paginasEs.length&&p.espanhol[j]!=='X')questoes[n+'-es']={resposta:p.espanhol[j],pagina:paginasEs[k],noTreino:mapeadas.has(n),temas:mapeadas.get(n)||[]}
  }
  const assuntos={}
  for(const [assunto,lista] of Object.entries(temas))for(const faixa of lista.split(' ')){const [a,z=a]=faixa.split('-').map(Number);for(let n=a;n<=z;n++)(assuntos[n]??=[]).push(assunto)}
  lotes['v'+indice]={modalidade:'vestibular',areas,assuntos,instituicao:p.instituicao,etapa:p.etapa,descricao:p.descricao,fonte:p.fonte,indice:Number(indice),nova:!!nova,inicio,respostas:p.respostas,titulo:p.instituicao+' '+p.ano+' · '+p.etapa,banca:p.instituicao,ano:Number(p.ano),prova:p.prova,gabarito:p.gabarito,letras:'ABCDE'.slice(0,p.alternativas||5),questoes,anuladas}
 }
 const vistos=new Set(),semMapa=[]
 for(const [area,lista] of Object.entries(examLists))for(const p of lista)if(!p.respostas&&!vistos.has(p.prova+p.etapa)){vistos.add(p.prova+p.etapa);semMapa.push({area,titulo:p.instituicao+' '+p.ano+' · '+p.etapa,prova:p.prova})}
 const materias=ler('vNotes').map(([id,nome,grupo,resumo])=>({id,nome,grupo,resumo}))
 const posicao={}
 for(const [area,lista] of Object.entries(examLists))lista.concat((janela.ArcosProvas||[]).filter(p=>p.areas.includes(area))).forEach((p,i)=>{posicao[area+' '+p.prova+' '+p.etapa]=i})
 return {lotes,notas:janela.ArcosNotas,semMapa,materias,posicao}
}
module.exports={catalogo,raiz}
