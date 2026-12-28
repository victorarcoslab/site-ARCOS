/* Endereços públicos das páginas do site. Fonte única para páginas de entrada, páginas de questão e mapa do site.
   enderecos.json guarda os endereços já publicados: mudar o título de uma prova não muda o endereço dela. */
const fs=require('node:fs'),path=require('node:path')
const SITE='https://arcoslab.com'
const FIXOS=path.join(__dirname,'enderecos.json')
const slug=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' e ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')
const curto=(t,max=80)=>{if(t.length<=max)return t;const c=t.slice(0,max+1);return c.slice(0,c.lastIndexOf('-')).replace(/(?:-(?:e|a|o|de|da|do|em|com|para))+$/,'')}
/* Título de caderno de concurso: "Órgão · Cargo · versão". Separa o que a pessoa procura do código do caderno. */
const CODIGO=/^(?:\d{2,3}\b.*|R, tipo.*|(?:Tipo|tipo|versão|Edital|[A-Z]\d{2}\b).*|Manhã|Tarde.*|Tarde, gabarito.*)$/
function partesConcurso(lote){
 const [orgao,...resto]=lote.titulo.replace(lote.banca+' '+lote.ano+' · ','').split(/ [·•] /)
 const cargo=resto.filter(x=>!CODIGO.test(x)).join(' · ')||resto[0]||orgao
 return {orgao,cargo:cargo.replace(/ X$/,''),versao:resto.filter(x=>CODIGO.test(x)).join(', ')}
}
const instituicaoCurta=l=>l.instituicao.split(' · ')[0]
function enderecosDasProvas(lotes){
 const fixos=fs.existsSync(FIXOS)?JSON.parse(fs.readFileSync(FIXOS,'utf8')):{},usados=new Set(Object.values(fixos)),mapa={}
 for(const [id,l] of Object.entries(lotes)){
  if(fixos[id]){mapa[id]=fixos[id];continue}
  const p=l.modalidade==='concurso'?partesConcurso(l):null
  let s=curto(p?slug(p.orgao+' '+p.cargo)+'-'+l.ano:slug(instituicaoCurta(l)+' '+l.ano+' '+l.etapa))
  if(usados.has(s))s+='-'+id.slice(0,6)
  usados.add(s);mapa[id]=s
 }
 return mapa
}
let cache
const mapaPadrao=()=>cache??=enderecosDasProvas(require('./catalogo.cjs').catalogo().lotes)
/* Caminho da página da prova a que pertence o lote (id do caderno ou v + número). */
const enderecoProva=(lote,mapa=mapaPadrao())=>mapa[lote]&&fs.existsSync(path.join(__dirname,'../questoes',lote+'.json'))?'/provas/'+mapa[lote]+'/':null
const MATERIAS={bio:'biologia',gen:'genetica-e-biologia-celular',eco:'ecologia',saude:'saude-e-fisiologia',qui:'quimica',fis:'fisica',ele:'eletricidade-e-magnetismo',mat:'matematica',fin:'matematica-financeira',dados:'estatistica',prob:'probabilidade-e-combinatoria',geom:'geometria',ling:'linguagens',lit:'literatura',ing:'lingua-estrangeira',hum:'ciencias-humanas',his:'historia',geo:'geografia',soc:'filosofia-e-sociologia'}
/* Assuntos de concurso: reúne os nomes que as bancas usam para a mesma matéria. A ordem importa. */
const ASSUNTOS=[
 ['portugues-para-concursos','Português',/^(Português|Redação oficial)/i],
 ['raciocinio-logico-e-matematica','Raciocínio lógico e matemática',/^(Raciocínio lógico|Lógica|Matemática)/i],
 ['informatica-para-concursos','Informática',/^(Informática|Noções de informática)/i],
 ['seguranca-do-trabalho','Segurança do trabalho',/^(Segurança do trabalho|Engenharia de segurança do trabalho|Engenharia (civil|elétrica) e segurança do trabalho|Saúde e segurança do trabalho)/i],
 ['arquitetura-e-urbanismo','Arquitetura e urbanismo',/^(Arquitetura|Urbanismo|Prova de arquiteto|Estatuto da Cidade|Desenho técnico|Patrimônio(?! )|Habitação|Conforto|Acessibilidade)/i],
 ['engenharia-civil','Engenharia civil',/^(Engenharia civil|Estruturas|Obras|Edificações|Geotecnia|Saneamento|Instalações)/i],
 ['engenharia-eletrica','Engenharia elétrica',/^Engenharia elétrica/i],
 ['enfermagem','Enfermagem',/^Enfermagem/i],
 ['medicina-para-concursos','Medicina',/^(Medicina|Fundamentos da medicina|Dermatologia)/i],
 ['administracao-publica','Administração e administração pública',/^(Administração|Fundamentos da administração pública|Noções de administração pública|Gestão pública|Gestão governamental)/i],
 ['direito-para-concursos','Direito',/^(Noções de direito|Direito|Processo (penal|civil)|Constitucional|Constituição)/i],
 ['legislacao','Legislação',/^(Legislação|Ética e legislação|Regimento interno|Licitações)/i],
 ['contabilidade','Contabilidade',/^(Contabilidade|Ciências contábeis|Auditoria)/i],
 ['economia','Economia',/^(Economia|Ciências econômicas)/i],
 ['biblioteconomia','Biblioteconomia e arquivologia',/^(Biblioteconomia|Arquivologia)/i]
].map(([slug,nome,regra])=>({slug,nome,regra}))
/* Assunto de uma questão: id de matéria do vestibular (bio, his…) ou tema do catálogo de concursos. */
function enderecoAssunto(tema){
 const s=MATERIAS[tema]||ASSUNTOS.find(a=>a.regra.test(tema))?.slug
 return s?'/assuntos/'+s+'/':null
}
module.exports={SITE,slug,partesConcurso,instituicaoCurta,enderecosDasProvas,enderecoProva,enderecoAssunto,MATERIAS,ASSUNTOS}
if(require.main===module){
 const m=enderecosDasProvas(require('./catalogo.cjs').catalogo().lotes)
 fs.writeFileSync(FIXOS,JSON.stringify(m,null,1)+'\n')
 console.log(Object.keys(m).length+' endereços gravados')
}
