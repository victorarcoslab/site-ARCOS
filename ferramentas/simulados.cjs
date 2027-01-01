/* Sorteia os simulados de sábado e grava em simulado/semanas.json.
   Uso: node ferramentas/simulados.cjs [semanas] [--refazer=prova,prova]   (padrão: 26 sábados à frente)
   Sábado já gravado nunca muda: todos os alunos da mesma prova recebem as mesmas questões.
   --refazer sorteia de novo só os sábados que ainda não chegaram, só das provas citadas: serve para corrigir erro de composição.
   Só entram questões reais com texto conferido. Questão usada só volta quando as outras do grupo já saíram. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm')
const {catalogo,raiz}=require('./catalogo.cjs')
const ARQUIVO=path.join(raiz,'simulado','semanas.json'),DIA=86400000
const MATERIAS=[['Biologia','bio gen eco saude'],['Química','qui'],['Física','fis ele'],['Matemática','mat geom prob dados fin'],['Linguagens','ling'],['Literatura','lit'],['Língua estrangeira','ing'],['História','his'],['Geografia','geo'],['Filosofia e sociologia','soc']]
const FGV=[['Matemática','mat geom prob dados fin'],['Português','ling lit'],['Inglês','ing'],['Ciências Humanas','his geo soc hum']]
const ENEM=['Linguagens','Ciências Humanas','Ciências da Natureza','Matemática']
/* Item 7.1 do edital: 15 de português, 10 de matemática, 5 de raciocínio lógico, 10 de administração pública e 30 específicas. */
const CDHU=require('./cdhu.json'),PESOS_CDHU={'Português':15,'Matemática':10,'Lógica':5,'Administração pública':10,'Conhecimentos específicos':30}
const BASE_CDHU={'Português':'Português','Matemática':'Matemática','Raciocínio lógico':'Lógica','Lógica':'Lógica'}
/* extras: questões de outras provas, escolhidas à mão, por grupo. areas: matérias aproveitadas dos cadernos de cdhu.json, e o grupo de cada uma. minutos: ritmo da prova oficial, [minutos, questões]. grupos: [nome, peso]; sem peso, vale o tamanho do acervo. */
const PROVAS={
 fuvest:{nome:'FUVEST (USP)',banca:/^FUVEST/,n:30,ritmo:[300,80],materias:MATERIAS},
 unicamp:{nome:'Unicamp',banca:/^Unicamp/,n:30,ritmo:[300,72],materias:MATERIAS},
 enem:{nome:'ENEM',banca:/^ENEM/,n:40,ritmo:[630,180],enem:true,pesos:Object.fromEntries(ENEM.map(g=>[g,1]))},
 fgv:{nome:'FGV São Paulo',banca:/^FGV.*Paulo/,n:30,ritmo:[210,60],materias:FGV,pesos:{'Matemática':1,'Português':1,'Inglês':1,'Ciências Humanas':1}},
 insper:{nome:'Insper',banca:/^Insper/,n:30,minutos:105,materias:MATERIAS,pesos:{'Matemática':1,'Linguagens':1}}, // 25 e 25 no caderno; do banco, três provas só têm a parte de matemática
 einstein:{nome:'Einstein',banca:/^Einstein/,n:30,minutos:105,materias:MATERIAS},
 'puc-campinas':{nome:'PUC-Campinas',banca:/^PUC-Campinas/,n:20,minutos:70,materias:MATERIAS},
 'concurso-0':{nome:'Câmara de SP · Arquitetura',trilha:0,n:30,ritmo:[300,100],pesos:{'Português':30,'Raciocínio lógico e matemático':20,'Conhecimentos específicos':50}},
 'concurso-2':{nome:'CDHU · Arquiteto I',trilha:2,n:30,ritmo:[240,70],pesos:PESOS_CDHU,extras:{'Administração pública':CDHU.administracao},areas:{...BASE_CDHU,'Arquitetura e urbanismo':'Conhecimentos específicos'}},
 'concurso-3':{nome:'CDHU · Analista de Planejamento',trilha:3,n:30,ritmo:[240,70],pesos:PESOS_CDHU,extras:{'Administração pública':CDHU.administracao,'Conhecimentos específicos':CDHU.planejamento},areas:BASE_CDHU},
 'concurso-4':{nome:'IFSP · Segurança do Trabalho',trilha:4,n:20,ritmo:[240,50]}
}
const plano=q=>JSON.stringify([q.enunciado,q.opcoes]).normalize('NFD').replace(/"(?:tipo|estilo|src|alt|id)":"[^"]*"/g,'').replace(/[^a-z0-9]+/gi,'').toLowerCase()

/* Questões de cada prova: {id, grupo}. */
function acervo(){
 const cat=catalogo(),html=fs.readFileSync(path.join(raiz,'index.html'),'utf8'),janela={},questoes={}
 for(const [,src] of html.matchAll(/<script src="\/((?:acervo-[a-f0-9]+|provas-[a-z]+)\.js)"/g))vm.runInNewContext(fs.readFileSync(path.join(raiz,src),'utf8'),{window:janela})
 const lote=id=>{
  if(!questoes[id]){
   const arq=path.join(raiz,'questoes',id+'.json')
   questoes[id]=new Map(fs.existsSync(arq)?JSON.parse(fs.readFileSync(arq,'utf8')).questoes.filter(q=>q.status==='conferida').map(q=>[String(q.n)+(q.variante?'-'+q.variante:''),q]):[])
  }
  return questoes[id]
 }
 const listas=JSON.parse(html.match(/^const examLists=(.*)$/m)[1]),temas=JSON.parse(html.match(/^const vCatalog=(.*)$/m)[1])
 const cadernos=[...temas.map(([i,t])=>[i,t,listas.medicina[i]]),...(janela.ArcosProvas||[]).map(p=>[p.lote,p.temas,p])]
 const numeros=faixas=>faixas.split(' ').flatMap(f=>{const [a,z=a]=f.split('-').map(Number);return Array.from({length:z-a+1},(_,i)=>a+i)})
 const saida={}
 for(const [id,p] of Object.entries(PROVAS)){
  const itens=[],vistas=new Set()
  const junta=(l,n,grupo)=>{
   const q=lote(l).get(String(n)),oficial=cat.lotes[l]?.questoes[n]
   // Língua estrangeira com duas versões fica de fora, para a prova ser a mesma para todos.
   if(!q||!oficial||lote(l).has(n+'-es'))return
   const texto=plano(q)
   if(vistas.has(texto))return
   vistas.add(texto);itens.push({id:(l.startsWith('v')&&p.banca?l.slice(1):l)+'-'+n,grupo})
  }
  if(p.banca)for(const [i,porTema,paper] of cadernos){
   if(!p.banca.test(paper.instituicao)||!paper.respostas)continue
   const doTema=new Map()
   for(const [tema,faixas] of Object.entries(porTema))for(const n of numeros(faixas)){if(!doTema.has(n))doTema.set(n,[]);doTema.get(n).push(tema)}
   for(const [n,ts] of [...doTema].sort((a,b)=>a[0]-b[0]))junta('v'+i,n,p.enem?ENEM[Math.floor((n-1)/45)]:p.materias.find(([,t])=>t.split(' ').some(x=>ts.includes(x)))?.[0]||'Ciências humanas')
  }else{
   for(const [grupo,ids] of Object.entries(p.extras||{}))for(const x of ids){
    const [,l,n]=x.match(/^(.+)-(\d+)$/),antes=itens.length
    junta(l,n,grupo)
    if(itens.length===antes)throw Error(id+': '+x+' repetida ou sem texto conferido')
   }
   for(const b of janela.ArcosData.books){
    if(b.letters==='CE')continue // provas de certo ou errado têm outra chance de acerto
    for(const [n,,,t,mascara] of b.rows){
     const area=janela.ArcosData.topics[t].split(' · ')[0]
     if(mascara&(1<<p.trilha))junta(b.id,n,!p.pesos||p.pesos[area]?area:'Conhecimentos específicos')
     else if(p.areas?.[area]&&CDHU.cadernos.includes(b.id))junta(b.id,n,p.areas[area])
    }
   }
  }
  saida[id]=itens
 }
 return saida
}
/* Divide n pelos grupos, sem passar da metade do que cada grupo tem. */
function cotas(grupos,pesos,n){
 const teto=Object.fromEntries(Object.entries(grupos).map(([g,x])=>[g,Math.ceil(x.length/2)])),q=Object.fromEntries(Object.keys(grupos).map(g=>[g,0]))
 for(let i=0;i<n;i++){
  const livre=Object.keys(q).filter(g=>q[g]<teto[g])
  if(!livre.length)break
  const g=livre.reduce((a,b)=>(q[b]+.5)/pesos(b)<(q[a]+.5)/pesos(a)?b:a);q[g]++
 }
 return q
}
const sorte=(...x)=>crypto.createHash('sha256').update(x.join('|')).digest('hex')
/* Primeiro sábado a partir de hoje, no horário de Brasília. */
function proximoSabado(agora=Date.now()){
 const d=Math.floor((agora-10800000)/DIA)
 return d+(6-(d+4)%7+7)%7
}
const iso=d=>new Date(d*DIA).toISOString().slice(0,10)
function gerar(quantas,antes,refazer=[]){
 const bancos=acervo(),dados={versao:1,provas:{},semanas:{...antes?.semanas}},hoje=iso(Math.floor((Date.now()-10800000)/DIA))
 for(const id of refazer){
  if(!PROVAS[id])throw Error('Prova desconhecida: '+id)
  for(const s in dados.semanas)if(s>hoje){const {[id]:_,...resto}=dados.semanas[s];dados.semanas[s]=resto}
 }
 for(const [id,p] of Object.entries(PROVAS)){
  const total=bancos[id].length
  dados.provas[id]={nome:p.nome,questoes:p.n,minutos:p.minutos||Math.round(p.n*p.ritmo[0]/p.ritmo[1]/5)*5,...(p.ritmo?{oficial:p.ritmo}:{}),banco:total}
 }
 const inicio=proximoSabado()
 for(let s=0;s<quantas;s++){
  const semana=iso(inicio+7*s)
  const nova=dados.semanas[semana]||{}
  for(const [id,p] of Object.entries(PROVAS)){
   if(nova[id])continue // prova nova entra nos sábados que faltam, sem mexer nas outras
   const usos=new Map()
   for(const x of Object.values(dados.semanas))for(const [,ids] of x[id]||[])for(const i of ids)usos.set(i,(usos.get(i)||0)+1)
   const grupos={}
   for(const x of bancos[id])(grupos[x.grupo]??=[]).push(x.id)
   const q=cotas(grupos,g=>p.pesos?p.pesos[g]:grupos[g].length,p.n)
   nova[id]=Object.entries(q).filter(([,n])=>n).map(([g,n])=>[g,grupos[g].map(i=>[usos.get(i)||0,sorte(id,semana,i),i]).sort((a,b)=>a[0]-b[0]||(a[1]<b[1]?-1:1)).slice(0,n).map(x=>x[2])])
  }
  dados.semanas[semana]=nova
 }
 return dados
}
function validarSimulados(dados=JSON.parse(fs.readFileSync(ARQUIVO,'utf8'))){
 const cat=catalogo(),erros=[],hoje=iso(Math.floor((Date.now()-10800000)/DIA))
 for(const [semana,provas] of Object.entries(dados.semanas)){
  if(new Date(semana+'T00:00:00Z').getUTCDay()!==6)erros.push(semana+': não é sábado')
  if(semana<hoje)continue
  for(const [id,grupos] of Object.entries(provas)){
   const ids=grupos.flatMap(g=>g[1])
   if(!dados.provas[id])erros.push(semana+' '+id+': prova desconhecida')
   else if(ids.length!==dados.provas[id].questoes)erros.push(semana+' '+id+': '+ids.length+' questões')
   if(new Set(ids).size!==ids.length)erros.push(semana+' '+id+': questão repetida')
   for(const x of ids){const [,l,n]=x.match(/^(.+)-(\d+)$/);if(!cat.lotes[/^\d{1,3}$/.test(l)?'v'+l:l]?.questoes[n])erros.push(semana+' '+id+': '+x+' fora do catálogo')}
  }
 }
 return {erros,restam:Object.keys(dados.semanas).filter(s=>s>=hoje).length}
}
module.exports={gerar,validarSimulados,acervo}
if(require.main===module){
 const antes=fs.existsSync(ARQUIVO)?JSON.parse(fs.readFileSync(ARQUIVO,'utf8')):null
 const dados=gerar(Number(process.argv.slice(2).find(x=>/^\d+$/.test(x)))||26,antes,process.argv.find(x=>x.startsWith('--refazer='))?.slice(10).split(',')),{erros}=validarSimulados(dados)
 if(erros.length)throw Error(erros.join('\n'))
 fs.mkdirSync(path.dirname(ARQUIVO),{recursive:true})
 fs.writeFileSync(ARQUIVO,'{"versao":1,\n"provas":'+JSON.stringify(dados.provas)+',\n"semanas":{\n'+Object.entries(dados.semanas).sort().map(([s,p])=>JSON.stringify(s)+':'+JSON.stringify(p)).join(',\n')+'\n}}\n')
 for(const [id,p] of Object.entries(dados.provas))console.log(id,p.banco+' no banco',p.minutos+' min',Object.values(dados.semanas).at(-1)[id].map(([g,i])=>g+' '+i.length).join(', '))
 console.log(Object.keys(dados.semanas).length+' sábados, até '+Object.keys(dados.semanas).sort().at(-1))
}
