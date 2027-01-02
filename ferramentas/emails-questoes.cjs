/* Monta emails-listas.json, publicado com o site e lido pelo envio (supabase/functions/emails-diarios): quais questões servem para o e-mail de cada prova.
   O arquivo guarda só os números; o texto e o gabarito vêm do próprio site na hora do envio.
   Só entram questões conferidas que cabem inteiras em um e-mail: sem figura, tabela nem texto de apoio.
   lotes: {lote: [nome da prova, questões da área, questões comuns a qualquer concurso]}
   provas: {prova escolhida pelo aluno (arcosProva): {lotes, familia}}; familias: {nome: lotes} */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {catalogo,raiz}=require('./catalogo.cjs')
const POR_LOTE=20
const DEPENDE=/figura|gr[aá]fico|tabela|imagem|quadro|charge|tirinha|cartum|esquema|ilustra|texto|trecho|excerto|poema|a seguir|seguinte|abaixo|acima|sublinhad|destacad|negrito|lacuna|_{3}|coluna|linha \d/i
/* Português, lógica e matemática caem em quase todo concurso. */
const COMUM=/^(portugu|l[ií]ngua portuguesa|racioc[ií]nio|l[oó]gica|matem[aá]tica)/i
/* O que muda com o tempo fica fora do e-mail: leis, normas e atualidades vão sem data de validade. */
const TEMA_MUDA=/legisla|direito|constitu|penal|processo|licita|estatuto|TJ-SP|regimento|normas|atualidade|previd|segurid|conhecimentos gerais|conhecimentos regionais|realidade|inform[aá]tica|hist[oó]ria e geografia/i
const TEXTO_MUDA=/\b(leis?|decretos?|resolu[cç][aã]o|resolu[cç][oõ]es|portarias?|instru[cç][aã]o normativa|medida provis[oó]ria|constitui[cç][aã]o|estatuto|c[oó]digo de|NBR|NR|ABNT|ISO|CLT|CONAMA|CONTRAN|CONFEA|APP|legisla[cç][aã]o|atualmente|plano diretor|artigo|art\.)(?!\p{L})|\bn[ºo°] ?\d/iu
const FAMILIAS=[
 ['arquitetura',/arquitet/i],
 ['seguranca',/seguran[cç]a do trabalho/i],
 ['eletrica',/engenh.*el[eé]tric|engenheiro eletricista/i],
 ['civil',/engenh.*civil/i],
 ['saude',/enfermag|enfermeiro/i],
 ['administrativo',/assistente em administra|administrador|agente administrativo|assistente administrativo|auxiliar administrativo|t[eé]cnico.administrativo|legislativo · administra|· administra[cç][aã]o|processos administrativos|analista de gest/i]
]
/* As provas de arquiteto também trazem gestão e assuntos gerais. No e-mail, só entra o que é da área. */
const ARQUITETURA=/arquitet|edif[ií]ci|edifica|constru|urban|paisag|cobertura|telhad|estrutur|concreto|alvenaria|funda[cç]|parede|laje|fachada|ventila|ilumina|ac[uú]stic|t[eé]rmic|acessibilidade|rampa|escada|canteiro|topogr|saneamento|loteamento|\bcidade|habita[cç]|habitabil|BIM\b|AutoCAD|patrim[oô]nio|restaur|revestimento|impermeabil|madeira|hidr[aá]ulic|sanit[aá]ri|solo\b|terreno/i
const puro=t=>[].concat(t).map(x=>x.t??x).join('')
const slug=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')
/* Mesma leitura de provaPartes, dgEscola e provaLista (prova.js e diagnostico.js). testes/emails.mjs compara com a página. */
function cargo(titulo){
 const codigo=/^(?:\d{2,3}\b.*|R, tipo.*|(?:Tipo|tipo|versão|Edital|[A-Z]\d{2}\b).*|Manhã|Tarde.*)$/
 const [orgao,...resto]=titulo.split(/ [·•] /)
 const c=(resto.filter(x=>!codigo.test(x)).join(' · ')||resto[0]||orgao).replace(/ X$/,'')
 return {id:'caderno-'+slug(orgao+' '+c),nome:c===orgao?orgao:orgao+' · '+c}
}
const escola=n=>slug((/^FGV.*Paulo/.test(n)?'FGV São Paulo':/^FGV/.test(n)?'FGV Rio de Janeiro':/^FUVEST/.test(n)?'FUVEST (USP)':n).replace(/ \(.*| (São Paulo|Rio de Janeiro)$/,''))

const cat=catalogo(),fora=new Set(JSON.parse(fs.readFileSync(path.join(__dirname,'emails-fora.json'),'utf8')))
const vistas=new Set(),lotes={},provas={},familias={}
const serve=(q,oficial,concurso,arquiteto)=>{
 if(q.status!=='conferida'||q.direitos?.exibir!==true||q.variante||q.apoio?.length||fora.has(q.id)||q.opcoes.length<4)return
 if(!oficial||oficial.resposta!==q.resposta||!q.opcoes.some(o=>o.id===q.resposta))return
 if([...q.enunciado,...q.opcoes.flatMap(o=>o.conteudo)].some(b=>b.tipo!=='p'))return
 const texto=q.enunciado.map(b=>puro(b.texto)).join(' '),opcoes=q.opcoes.map(o=>puro(o.conteudo.flatMap(b=>b.texto))),tudo=texto+' '+opcoes.join(' ')
 if(texto.length<50||texto.length>600||opcoes.some(t=>t.length>200||!t.trim()||/[;,]$/.test(t.trim()))||DEPENDE.test(texto))return
 /* Marcas de recorte ou de quebra de linha que passaram na conferência. */
 if(/[\uE000-\uF8FF\uFFFD]|;;|\[.\]|\w_\w|\p{Lu}-\p{Lu}{2}/u.test(tudo)||/\b(the|which|according)\b/i.test(texto))return
 const tema=oficial.tema||'',comum=concurso&&COMUM.test(tema)
 if(arquiteto&&!comum&&!ARQUITETURA.test(texto))return
 if(concurso&&!comum&&(TEMA_MUDA.test(tema)||TEXTO_MUDA.test(tudo)))return
 const marca=tudo.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 if(vistas.has(marca))return
 vistas.add(marca);return comum?2:1
}
const ordem=(lote,n)=>crypto.createHash('sha1').update(lote+'-'+n).digest('hex')
for(const [lote,ref] of Object.entries(cat.lotes)){
 const arquivo=path.join(raiz,'questoes',lote+'.json'),concurso=ref.modalidade==='concurso'
 if(!fs.existsSync(arquivo))continue
 const titulo=concurso?ref.titulo.slice((ref.banca+' '+ref.ano+' · ').length):'',c=concurso&&cargo(titulo)
 const linha=[concurso?c.nome+' · '+ref.banca+' '+ref.ano:ref.banca+' '+ref.ano,[],[]]
 for(const q of JSON.parse(fs.readFileSync(arquivo,'utf8')).questoes){
  const onde=serve(q,ref.questoes[q.n],concurso,concurso&&/arquitet/i.test(c.nome))
  if(onde&&q.id===lote+'-'+q.n)linha[onde].push(q.n)
 }
 for(const i of [1,2])linha[i]=linha[i].sort((a,b)=>ordem(lote,a)<ordem(lote,b)?-1:1).slice(0,concurso?POR_LOTE:40)
 const id=concurso?c.id:escola(ref.instituicao),grupos=concurso?[...FAMILIAS.filter(([,r])=>r.test(c.nome)).slice(0,1).map(f=>f[0]),'concurso']:ref.areas
 provas[id]??={lotes:[],familia:concurso?grupos[0]:ref.areas.includes('medicina')?'medicina':'administracao'}
 if(!linha[1].length&&!linha[2].length)continue
 lotes[lote]=linha;provas[id].lotes.push(lote)
 for(const g of new Set(grupos))(familias[g]??=[]).push(lote)
}
/* Concursos que o site acompanha pelo edital (titles, em index.html): a prova nova ainda não existe, então vale a família.
   A CDHU é da Vunesp: as provas de arquiteto dessa banca vêm primeiro. */
const vunesp=familias.arquitetura.filter(l=>cat.lotes[l].banca==='Vunesp')
;['arquitetura','arquitetura','arquitetura','arquitetura','seguranca','arquitetura'].forEach((familia,i)=>{provas['concurso-'+i]={lotes:i===2||i===3?vunesp:[],familia}})
const total=Object.values(JSON.parse(fs.readFileSync(path.join(raiz,'questoes/indice.json'),'utf8')).lotes).reduce((n,l)=>n+l.length,0)
const linhas=o=>'{\n'+Object.entries(o).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n}'
fs.writeFileSync(path.join(raiz,'emails-listas.json'),`{"total":${total},\n"lotes":${linhas(lotes)},\n"provas":${linhas(provas)},\n"familias":${linhas(familias)}}\n`)
const conta=(ls,i)=>ls.reduce((s,l)=>s+lotes[l][i].length,0)
console.log(total,Object.keys(provas).length+' provas',Object.fromEntries(Object.entries(familias).map(([k,v])=>[k,[v.length,conta(v,1),conta(v,2)]])))
if(process.argv[2])for(const [k,p] of Object.entries(provas))if(!k.startsWith('caderno-'))console.log(k,p.familia,conta(p.lotes,1))
