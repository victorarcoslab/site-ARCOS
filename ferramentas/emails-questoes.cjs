/* Monta supabase/functions/emails-diarios/questoes.json: as questões que cabem inteiras em um e-mail.
   Só entram questões conferidas, sem figura, tabela nem texto de apoio, e nenhuma aparece em duas listas.
   A ordem é fixa: cada aluno recebe a posição seguinte. Depois do primeiro envio, só acrescente ao final. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {catalogo,raiz}=require('./catalogo.cjs')
const POR_LISTA=60
const DEPENDE=/figura|gr[aá]fico|tabela|imagem|quadro|charge|tirinha|cartum|esquema|ilustra|texto|trecho|excerto|poema|a seguir|seguinte|abaixo|acima|sublinhad|destacad|negrito|lacuna|_{3}|coluna|linha \d/i
/* Conhecimento que muda com o tempo fica fora do e-mail: vai sem data de validade. */
const CONCURSO=/^(portugu|l[ií]ngua portuguesa|racioc[ií]nio|l[oó]gica|matem[aá]tica)/i
const puro=t=>[].concat(t).map(x=>x.t??x).join('')
const cat=catalogo(),candidatas=[],fora=new Set(fs.existsSync(path.join(__dirname,'emails-fora.json'))?JSON.parse(fs.readFileSync(path.join(__dirname,'emails-fora.json'),'utf8')):[])
for(const [lote,ref] of Object.entries(cat.lotes)){
 const arquivo=path.join(raiz,'questoes',lote+'.json')
 if(!fs.existsSync(arquivo))continue
 for(const q of JSON.parse(fs.readFileSync(arquivo,'utf8')).questoes){
  if(q.status!=='conferida'||q.direitos?.exibir!==true||q.variante||q.apoio?.length||fora.has(q.id))continue
  const oficial=ref.questoes[q.n]
  if(!oficial||oficial.resposta!==q.resposta||!q.opcoes.some(o=>o.id===q.resposta))continue
  if([...q.enunciado,...q.opcoes.flatMap(o=>o.conteudo)].some(b=>b.tipo!=='p'))continue
  const enunciado=q.enunciado.map(b=>b.texto),opcoes=q.opcoes.map(o=>[o.id,o.conteudo.flatMap(b=>b.texto)])
  const texto=enunciado.map(puro).join(' ')
  if(texto.length<90||texto.length>480||opcoes.some(([,t])=>puro(t).length>130||!puro(t).trim())||DEPENDE.test(texto))continue
  if(/[\uE000-\uF8FF\uFFFD]/.test(texto+opcoes.map(o=>puro(o[1])).join('')))continue
  /* Marcas de recorte ou de quebra de linha que passaram na conferência. */
  if(/;;|\[.\]|\w_\w|\p{Lu}-\p{Lu}{2}/u.test(texto+' '+opcoes.map(o=>puro(o[1])).join(' ')))continue
  if(/\b(the|which|according)\b/i.test(texto))continue
  if(ref.modalidade==='concurso'&&!CONCURSO.test(oficial.tema||''))continue
  if(opcoes.some(o=>/[;,]$/.test(puro(o[1]).trim())))continue
  const lista=ref.modalidade==='concurso'?'concurso':ref.banca==='ENEM'?'geral':ref.areas.includes('administracao')?'administracao':'medicina'
  candidatas.push({lista,banca:ref.banca,ordem:crypto.createHash('sha1').update(q.id).digest('hex'),q:{id:q.id,prova:ref.banca+' '+ref.ano,enunciado,opcoes,resposta:q.resposta},texto})
 }
}
candidatas.sort((a,b)=>a.ordem<b.ordem?-1:1)
const listas={geral:[],medicina:[],administracao:[],concurso:[]},vistas=new Set()
const entra=(lista,c)=>{
 const marca=c.texto.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 if(listas[lista].length>=POR_LISTA||vistas.has(marca))return
 vistas.add(marca);listas[lista].push(c.q)
}
for(const nome of ['medicina','administracao','concurso','geral'])for(const c of candidatas)if(c.lista===nome)entra(nome,c)
const total=Object.values(JSON.parse(fs.readFileSync(path.join(raiz,'questoes/indice.json'),'utf8')).lotes).reduce((n,l)=>n+l.length,0)
const linhas=Object.entries(listas).map(([k,l])=>JSON.stringify(k)+':[\n'+l.map(q=>JSON.stringify(q)).join(',\n')+'\n]')
fs.writeFileSync(path.join(raiz,'supabase/functions/emails-diarios/questoes.json'),`{"total":${total},"listas":{\n${linhas.join(',\n')}\n}}\n`)
console.log(total,Object.fromEntries(Object.entries(listas).map(([k,l])=>[k,l.length])))
