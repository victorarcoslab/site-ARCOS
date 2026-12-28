/* Gera as páginas de entrada para buscadores: provas, instituições, concursos e assuntos.
   Só usa dados do catálogo e questões conferidas. Nenhum texto afirma o que o acervo não tem. Ver LEIAME-SEO.md. */
const fs=require('node:fs'),path=require('node:path')
const {SITE,slug,partesConcurso,instituicaoCurta,enderecosDasProvas,enderecoProva,MATERIAS,ASSUNTOS}=require('./enderecos.cjs')
const raiz=path.join(__dirname,'..')
const MINIMO=10 // Página com menos questões do que isso não é criada ou fica fora do Google.
const FRASE='O método mais eficiente para se preparar para a sua prova'
const DE={FUVEST:'da FUVEST',ENEM:'do ENEM',Unicamp:'da Unicamp',FGV:'da FGV',Insper:'do Insper','PUC-Campinas':'da PUC-Campinas',UniCesumar:'da UniCesumar','UniEVANGÉLICA':'da UniEVANGÉLICA',UERJ:'da UERJ'}
const CARGOS=[
 ['arquiteto','Arquiteto',/arquitet/i],
 ['engenheiro-civil','Engenheiro civil',/engenh(?:eiro|aria).*civil/i],
 ['seguranca-do-trabalho','Segurança do trabalho',/segurança do trabalho/i],
 ['assistente-administrativo','Assistente e agente administrativo',/assistente em administração|(?:assistente|agente|auxiliar|oficial|técnico) administrativo/i],
 ['administrador','Administrador',/administrador|administração de empresas|- administração$/i],
 ['tecnologia-da-informacao','Tecnologia da informação',/informática|\bTI\b|sistemas|dados|redes de computadores|segurança da informação/i],
 ['enfermagem','Enfermeiro e técnico em enfermagem',/enferm/i],
 ['medico','Médico',/médic|medicina|dermatolog/i]
]
/* Nomes mais procurados que os rótulos do treino. */
const NOMES={geo:'Geografia',lit:'Literatura',geom:'Geometria',dados:'Estatística',fin:'Matemática financeira',eco:'Ecologia'}
const e=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
const num=n=>n.toLocaleString('pt-BR')
const qtd=(n,um='questão',varios='questões')=>num(n)+' '+(n===1?um:varios)
const lista=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' e '+a.at(-1)
const linear=t=>[].concat(t||'').map(x=>x.t??x).join('')
function resumo(q,max=170){
 const t=q.enunciado.filter(b=>['p','verso','formula'].includes(b.tipo)).map(b=>linear(b.texto)).join(' ').replace(/\s+/g,' ').trim()
 if(t.length<=max)return t
 const c=t.slice(0,max)
 return c.slice(0,Math.max(c.lastIndexOf(' '),max-30)).replace(/[\s,;:.–-]+$/,'')+'…'
}

/* enderecoQuestao: objeto id da questão → endereço da página própria, devolvido por paginas-questao.cjs. */
function gerar({saida=path.join(raiz,'public'),enderecoQuestao={}}={}){
 const {lotes,materias,posicao}=require('./catalogo.cjs').catalogo()
 const mapa=enderecosDasProvas(lotes),nomeMateria=Object.fromEntries(materias.map(m=>[m.id,{...m,nome:NOMES[m.id]||m.nome}]))
 const provas=[],paginas=[]
 for(const [id,l] of Object.entries(lotes)){
  const arquivo=path.join(raiz,'questoes',id+'.json')
  if(!fs.existsSync(arquivo))continue
  const vest=l.modalidade==='vestibular'
  const questoes=JSON.parse(fs.readFileSync(arquivo,'utf8')).questoes.filter(q=>q.status==='conferida')
   .map(q=>({id:q.id,n:q.n,variante:q.variante,texto:resumo(q),em:q.revisao.em,temas:vest?l.assuntos[q.n]||[]:[l.questoes[q.n].tema]}))
   .sort((a,b)=>a.n-b.n||(a.variante||'').localeCompare(b.variante||''))
  if(!questoes.length)continue
  const p={id,l,vest,questoes,url:enderecoProva(id,mapa),n:questoes.length,ano:l.ano}
  if(vest){
   p.inst=instituicaoCurta(l);p.nome=p.inst+' '+l.ano+' · '+l.etapa
   p.titulo='Prova '+p.inst+' '+l.ano+' ('+l.etapa.replace(/ · /g,', ')+')'
   const area=l.areas[0];p.app='/#'+area+'-provas-'+posicao[area+' '+l.prova+' '+l.etapa]+'-'+questoes[0].n
  }else{
   Object.assign(p,partesConcurso(l));p.nome=p.cargo+' · '+p.orgao+' '+l.ano
   p.titulo='Prova '+p.cargo+' – '+p.orgao+' '+l.ano+' ('+l.banca+')';p.app='/#prova-'+id
  }
  provas.push(p)
 }
 provas.sort((a,b)=>b.ano-a.ano||a.nome.localeCompare(b.nome,'pt-BR'))
 const vest=provas.filter(p=>p.vest),conc=provas.filter(p=>!p.vest)
 const soma=a=>a.reduce((s,p)=>s+p.n,0)
 const recente=ps=>ps.flatMap(p=>p.questoes.map(q=>q.em)).sort().at(-1)
 const grupos=(ps,chave)=>{const m=new Map();for(const p of ps){const k=chave(p);if(!m.has(k))m.set(k,[]);m.get(k).push(p)}return [...m]}
 const anos=ps=>{const a=[...new Set(ps.map(p=>p.ano))].sort();return a.length===1?String(a[0]):a[0]+(a.at(-1)-a[0]===1?' e ':' a ')+a.at(-1)}
 const deAnos=ps=>{const a=[...new Set(ps.map(p=>p.ano))].sort();return a.length===1?'de '+a[0]:a.at(-1)-a[0]===1?'de '+a[0]+' e '+a[1]:'entre '+a[0]+' e '+a.at(-1)}

 /* Peças */
 const link=(url,texto)=>'<a href="'+e(url)+'">'+e(texto)+'</a>'
 const fora=(url,texto)=>'<a href="'+e(url)+'" rel="noopener noreferrer" target="_blank">'+e(texto)+' ↗</a>'
 const itemQuestao=(q,rotulo)=>{
  const u=enderecoQuestao[q.id],t='<b>'+e(rotulo||'Questão '+q.n)+(q.variante==='es'?' (espanhol)':'')+'</b> '+e(q.texto)
  return '<li>'+(u?'<a href="'+e(u)+'">'+t+'</a>':t)+'</li>'
 }
 const cartoes=itens=>'<ul class="cartoes">'+itens.map(([url,titulo,nota])=>'<li><a href="'+e(url)+'"><b>'+e(titulo)+'</b><span>'+e(nota)+'</span></a></li>').join('')+'</ul>'
 const listaProvas=ps=>cartoes(ps.map(p=>[p.url,p.nome,(p.vest?'':p.l.banca+' · ')+qtd(p.n)]))
 const tabela=(titulos,linhas)=>'<div class="tabela"><table><thead><tr>'+titulos.map(t=>'<th scope="col">'+e(t)+'</th>').join('')+'</tr></thead><tbody>'+linhas.map(l=>'<tr>'+l.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 const existe=new Set()
 const seExiste=(url,texto)=>existe.has(url)?link(url,texto):e(texto)
 const nomeTema=t=>nomeMateria[t]?.nome||t
 const urlTema=t=>{const s=MATERIAS[t]||ASSUNTOS.find(a=>a.regra.test(t))?.slug;return s?'/assuntos/'+s+'/':''}
 function contagem(ps){
  const m=new Map()
  for(const p of ps)for(const q of p.questoes)for(const t of q.temas)m.set(t,(m.get(t)||0)+1)
  return [...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR'))
 }
 function montar({url,titulo,descricao,h1,intro,trilha,corpo,data,indexar=true}){
  const caminho=[['/','Início'],...trilha,[url,h1]]
  const dados={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:caminho.map(([u,n],i)=>({'@type':'ListItem',position:i+1,name:n,item:SITE+u}))}
  const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(titulo)+' | Arcos Lab</title>'+
  '<meta name="description" content="'+e(descricao)+'">'+(indexar?'<link rel="canonical" href="'+SITE+url+'">':'<meta name="robots" content="noindex">')+
  '<meta property="og:type" content="website"><meta property="og:site_name" content="Arcos Lab"><meta property="og:locale" content="pt_BR"><meta property="og:title" content="'+e(titulo)+'"><meta property="og:description" content="'+e(descricao)+'"><meta property="og:url" content="'+SITE+url+'"><meta property="og:image" content="'+SITE+'/compartilhar.png"><meta name="twitter:card" content="summary_large_image">'+
  '<meta name="theme-color" content="#143E36"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.png" sizes="96x96" type="image/png"><link rel="stylesheet" href="/paginas.css">'+
  '<script type="application/ld+json">'+JSON.stringify(dados).replace(/</g,'\\u003c')+'</script></head><body>'+
  '<a class="pular" href="#conteudo">Ir para o conteúdo</a><header><a href="/" class="marca"><img src="/logo.svg" width="191" height="30" alt="Arcos Lab"></a><nav aria-label="Seções"><a href="/vestibulares/">Vestibulares</a><a href="/concursos/">Concursos</a><a href="/assuntos/">Assuntos</a></nav></header>'+
  '<main id="conteudo"><nav class="trilha" aria-label="Você está em"><ol>'+caminho.map(([u,n],i)=>'<li>'+(i===caminho.length-1?'<span aria-current="page">'+e(n)+'</span>':link(u,n))+'</li>').join('')+'</ol></nav>'+
  '<h1>'+e(h1)+'</h1><p class="intro">'+e(intro)+'</p>'+corpo+'</main>'+
  '<footer><p>Questões reais, já aplicadas, com o gabarito da banca. O Arcos Lab é independente das bancas e das instituições.</p><p>Para avisar sobre um erro ou sobre direitos do material, use “Ajuda e privacidade” na <a href="/">página inicial</a>.</p></footer></body></html>\n'
  return {url,html,data,indexar,titulo,descricao}
 }
 const pagina=o=>paginas.push(montar(o))

 /* O conjunto de endereços é decidido antes de escrever, para nenhum link apontar para página inexistente. */
 const comTema=(ps,serve)=>ps.flatMap(p=>p.questoes.filter(q=>serve(q.temas)).map(q=>({p,q})))
 const instituicoes=grupos(vest,p=>p.inst).filter(([,ps])=>soma(ps)>=MINIMO).sort((a,b)=>soma(b[1])-soma(a[1]))
  .map(([nome,ps])=>({nome,de:DE[nome]||'– '+nome,ps,url:'/vestibulares/'+slug(nome)+'/'}))
 for(const i of instituicoes)i.materias=Object.keys(MATERIAS).map(id=>({id,nome:nomeMateria[id].nome,url:i.url+MATERIAS[id]+'/',itens:comTema(i.ps,t=>t.includes(id))}))
  .filter(m=>m.itens.length>=MINIMO).sort((a,b)=>b.itens.length-a.itens.length)
 const grupoConc=(tipo,pares)=>pares.map(([nome,ps])=>({nome,ps,url:'/concursos/'+tipo+'/'+slug(nome)+'/'})).filter(g=>g.ps.length>1&&soma(g.ps)>=30).sort((a,b)=>soma(b.ps)-soma(a.ps)||a.nome.localeCompare(b.nome))
 const bancas=grupoConc('banca',grupos(conc,p=>p.l.banca)),orgaos=grupoConc('orgao',grupos(conc,p=>p.orgao))
 const cargos=CARGOS.map(([s,nome,regra])=>({nome,ps:conc.filter(p=>regra.test(p.cargo)),url:'/concursos/cargo/'+s+'/'})).filter(g=>g.ps.length>1)
 const assuntos=[
  ...Object.entries(MATERIAS).map(([id,s])=>({id,nome:nomeMateria[id].nome,resumo:nomeMateria[id].resumo,url:'/assuntos/'+s+'/',vest:true,itens:comTema(vest,t=>t.includes(id))})),
  ...ASSUNTOS.map(a=>({nome:a.nome,url:'/assuntos/'+a.slug+'/',itens:comTema(conc,t=>ASSUNTOS.find(x=>x.regra.test(t[0]))===a)}))
 ].filter(a=>a.itens.length>=MINIMO)
 for(const g of [...provas,...instituicoes,...instituicoes.flatMap(i=>i.materias),...bancas,...orgaos,...cargos,...assuntos])existe.add(g.url)

 /* Provas */
 for(const p of provas){
  const inst=instituicoes.find(i=>i.nome===p.inst),orgao=orgaos.find(o=>o.nome===p.orgao),banca=bancas.find(b=>b.nome===p.l.banca)
  const temas=contagem([p]),anuladas=p.l.anuladas||[],total=Object.keys(p.l.questoes).filter(k=>!k.includes('-')).length
  const faltam=total-new Set(p.questoes.map(q=>q.n)).size
  const fatos=[['Banca',p.vest?p.l.instituicao:p.l.banca],['Ano',p.ano],p.vest?['Etapa',p.l.etapa]:['Cargo',p.cargo],p.vest?null:['Órgão',p.orgao],p.versao?['Caderno',p.versao]:null,['Questões no site',num(p.n)],anuladas.length?['Anuladas',lista(anuladas.map(String))]:null].filter(Boolean)
  const chaves=Object.entries(p.l.questoes).sort((a,b)=>parseInt(a[0])-parseInt(b[0])||a[0].length-b[0].length)
  const letra=r=>p.l.letras==='CE'?({C:'Certo',E:'Errado'})[r]:r
  const parecidas=(p.vest?inst?.ps||[]:conc.filter(x=>x.orgao===p.orgao||cargos.some(c=>c.ps.includes(p)&&c.ps.includes(x)))).filter(x=>x!==p).slice(0,8)
  pagina({url:p.url,indexar:p.n>=MINIMO,data:recente([p]),titulo:p.titulo+': questões e gabarito',h1:p.titulo,
   descricao:(p.vest?p.inst+' '+p.ano+', '+p.l.etapa.replace(/ · /g,', '):p.cargo+', '+p.orgao+', '+p.ano+', banca '+p.l.banca)+': '+qtd(p.n)+' em texto, gabarito da banca e correção na hora.',
   trilha:p.vest?[['/vestibulares/','Vestibulares'],...(inst?[[inst.url,p.inst]]:[])]:[['/concursos/','Concursos'],...(orgao?[[orgao.url,p.orgao]]:banca?[[banca.url,p.l.banca]]:[])],
   intro:'Resolva '+qtd(p.n)+' desta prova no próprio site e veja a correção pelo gabarito da banca.'+(faltam>0?' '+(faltam===1?'Uma questão ainda está em conferência e não aparece aqui.':num(faltam)+' questões ainda estão em conferência e não aparecem aqui.'):''),
   corpo:'<p class="acoes"><a class="botao" href="'+e(p.app)+'">Resolver esta prova</a>'+fora(p.l.prova,'Caderno original')+(p.l.gabarito&&p.l.gabarito!==p.l.prova?fora(p.l.gabarito,'Gabarito da banca'):'')+'</p>'+
    '<dl class="fatos">'+fatos.map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+(k==='Banca'&&banca&&!p.vest?link(banca.url,v):k==='Órgão'&&orgao?link(orgao.url,v):e(v))+'</dd></div>').join('')+'</dl>'+
    (temas.length>1?'<h2>Assuntos desta prova</h2>'+(p.vest?'<p>Uma questão pode entrar em mais de um assunto.</p>':'')+tabela(['Assunto','Questões'],temas.map(([t,n])=>[seExiste(urlTema(t),nomeTema(t)),num(n)])):'')+
    '<h2>Questões</h2><ol class="questoes">'+p.questoes.map(q=>itemQuestao(q)).join('')+'</ol>'+
    '<h2>Gabarito</h2><details><summary>Ver o gabarito</summary><ul class="gabarito">'+chaves.map(([k,q])=>'<li><b>'+e(k.replace('-es',' (esp.)'))+'</b> '+e(letra(q.resposta))+'</li>').join('')+'</ul></details>'+
    (parecidas.length?'<h2>Outras provas para treinar</h2>'+listaProvas(parecidas):'')})
 }

 /* Vestibulares */
 for(const i of instituicoes){
  const n=soma(i.ps)
  pagina({url:i.url,data:recente(i.ps),titulo:'Questões '+i.de+' com gabarito: provas '+deAnos(i.ps),h1:'Questões '+i.de,
   descricao:qtd(n)+' '+i.de+' em texto, com gabarito, de provas '+deAnos(i.ps)+'. Treine por prova ou por assunto, com correção na hora.',trilha:[['/vestibulares/','Vestibulares']],
   intro:qtd(n)+' reais '+i.de+', de '+qtd(i.ps.length,'caderno','cadernos')+' ('+anos(i.ps)+'), com o gabarito da banca. Escolha uma prova inteira ou treine um assunto por vez.',
   corpo:'<h2>Provas anteriores '+e(i.de)+'</h2>'+listaProvas(i.ps)+
    (i.materias.length?'<h2>Assuntos que mais aparecem</h2><p>Contagem das questões deste acervo. Uma questão pode entrar em mais de um assunto.</p>'+tabela(['Assunto','Questões','Parte do total'],i.materias.map(m=>[link(m.url,m.nome),num(m.itens.length),Math.round(100*m.itens.length/n)+'%'])):'')+
    '<h2>Comece por estas questões</h2><p>As primeiras da prova mais recente.</p><ol class="questoes">'+i.ps[0].questoes.slice(0,15).map(q=>itemQuestao(q)).join('')+'</ol><p>'+link(i.ps[0].url,'Ver todas de '+i.ps[0].nome)+'</p>'})
  for(const m of i.materias){
   const porProva=i.ps.map(p=>[p,m.itens.filter(x=>x.p===p)]).filter(x=>x[1].length)
   const outras=instituicoes.filter(o=>o!==i).map(o=>[o,o.materias.find(x=>x.id===m.id)]).filter(x=>x[1])
   pagina({url:m.url,data:recente(i.ps),titulo:'Questões de '+m.nome+' '+i.de+' com gabarito',h1:'Questões de '+m.nome+' '+i.de,
    descricao:qtd(m.itens.length)+' de '+m.nome+' '+i.de+', de provas '+deAnos(porProva.map(x=>x[0]))+', em texto e com gabarito da banca.',trilha:[['/vestibulares/','Vestibulares'],[i.url,i.nome]],
    intro:qtd(m.itens.length)+' de '+m.nome+' em provas '+i.de+', separadas por ano.',
    corpo:porProva.map(([p,xs])=>'<h2>'+link(p.url,p.nome)+'</h2><ol class="questoes">'+xs.map(x=>itemQuestao(x.q)).join('')+'</ol>').join('')+
     (outras.length?'<h2>'+e(m.nome)+' em outros vestibulares</h2>'+cartoes(outras.map(([o,x])=>[x.url,m.nome+' '+o.de,qtd(x.itens.length)])):'')})
  }
 }
 pagina({url:'/vestibulares/',data:recente(vest),titulo:'Questões de vestibular com gabarito: '+lista(instituicoes.slice(0,4).map(i=>i.nome)),h1:'Questões de vestibular',
  descricao:qtd(soma(vest))+' de vestibulares e do ENEM em texto, com gabarito: '+lista(instituicoes.slice(0,6).map(i=>i.nome))+'. Treine por prova ou por assunto.',trilha:[],
  intro:qtd(soma(vest))+' reais de '+qtd(vest.length,'caderno','cadernos')+' de vestibulares e do ENEM, com o gabarito da banca. Escolha a prova que você vai fazer.',
  corpo:'<h2>Escolha o seu vestibular</h2>'+cartoes(instituicoes.map(i=>[i.url,i.nome,qtd(soma(i.ps))+' · '+anos(i.ps)]))+
   '<h2>Treine por assunto</h2>'+cartoes(assuntos.filter(a=>a.vest).map(a=>[a.url,a.nome,qtd(a.itens.length)]))+'<h2>Provas mais recentes</h2>'+listaProvas(vest.slice(0,12))})

 /* Concursos */
 const grupo=(g,h1,titulo,intro,chamada)=>pagina({url:g.url,data:recente(g.ps),h1,titulo,trilha:[['/concursos/','Concursos']],intro,
  descricao:g.nome+': '+qtd(soma(g.ps))+' de '+qtd(g.ps.length,'prova','provas')+' de concurso ('+anos(g.ps)+'), em texto e com gabarito da banca. '+chamada,
  corpo:'<h2>Provas</h2>'+listaProvas(g.ps)+'<h2>Assuntos que mais aparecem</h2><p>Contagem das questões destas provas, com os nomes usados no catálogo.</p>'+tabela(['Assunto','Questões'],contagem(g.ps).slice(0,20).map(([t,n])=>[seExiste(urlTema(t),t),num(n)]))+
   '<h2>Comece por estas questões</h2><ol class="questoes">'+g.ps.slice(0,5).flatMap(p=>p.questoes.slice(0,3).map(q=>itemQuestao(q,p.orgao+' '+p.ano+', '+p.cargo+', questão '+q.n))).join('')+'</ol>'})
 const provasDe=g=>qtd(g.ps.length,'prova','provas')+' ('+anos(g.ps)+')'
 for(const g of bancas)grupo(g,'Questões da banca '+g.nome,'Questões da banca '+g.nome+' com gabarito',qtd(soma(g.ps))+' reais de concursos organizados por '+g.nome+', de '+provasDe(g)+'.','Treine no estilo da banca do seu edital.')
 for(const g of orgaos)grupo(g,'Concurso '+g.nome+': provas anteriores','Concurso '+g.nome+': provas anteriores com gabarito',qtd(soma(g.ps))+' reais de '+provasDe(g)+'. Escolha o cargo e comece a treinar.','Escolha o cargo e comece a treinar.')
 for(const g of cargos)grupo(g,'Questões de concurso: '+g.nome,'Questões de concurso para '+g.nome+' com gabarito',qtd(soma(g.ps))+' reais de '+provasDe(g)+' de concurso desta área.','Compare bancas e treine por prova.')
 const cartoesGrupo=gs=>cartoes(gs.map(g=>[g.url,g.nome,qtd(g.ps.length,'prova','provas')+' · '+qtd(soma(g.ps))]))
 pagina({url:'/concursos/',data:recente(conc),titulo:'Questões de concurso com gabarito, por banca, órgão e cargo',h1:'Questões de concurso',
  descricao:qtd(soma(conc))+' de concursos em texto, com gabarito, de '+qtd(conc.length,'prova','provas')+' de '+lista(bancas.slice(0,4).map(b=>b.nome))+' e outras bancas. Treine por cargo, órgão ou assunto.',trilha:[],
  intro:qtd(soma(conc))+' reais de '+qtd(conc.length,'prova','provas')+' de concursos públicos, com o gabarito da banca. Procure pelo cargo, pelo órgão ou pela banca do seu edital.',
  corpo:'<h2>Por cargo</h2>'+cartoesGrupo(cargos)+'<h2>Por órgão</h2>'+cartoesGrupo(orgaos)+'<h2>Por banca</h2>'+cartoesGrupo(bancas)+'<h2>Por assunto</h2>'+cartoes(assuntos.filter(a=>!a.vest).map(a=>[a.url,a.nome,qtd(a.itens.length)]))+
   '<h2>Todas as provas</h2><ul class="simples">'+conc.map(p=>'<li>'+link(p.url,p.nome)+' <span>'+e(p.l.banca)+'</span></li>').join('')+'</ul>'})

 /* Assuntos */
 for(const a of assuntos){
  const onde=a.vest?'vestibular':'concurso',porProva=[...new Set(a.itens.map(x=>x.p))].map(p=>[p,a.itens.filter(x=>x.p===p)])
  const inst=a.vest?instituicoes.map(i=>[i,i.materias.find(m=>m.id===a.id)]).filter(x=>x[1]):[]
  pagina({url:a.url,data:recente(porProva.map(x=>x[0])),titulo:'Questões de '+a.nome+' de '+onde+' com gabarito',h1:'Questões de '+a.nome+(a.vest?' para vestibular':' para concurso'),
   descricao:qtd(a.itens.length)+' reais de '+a.nome+' de '+qtd(porProva.length,'prova','provas')+' de '+onde+', em texto e com gabarito da banca.',trilha:[['/assuntos/','Assuntos']],
   intro:(a.resumo?a.resumo+' ':'')+'São '+qtd(a.itens.length)+' reais, de '+qtd(porProva.length,'prova','provas')+'.',
   corpo:(inst.length?'<h2>Escolha o vestibular</h2>'+cartoes(inst.map(([i,m])=>[m.url,a.nome+' '+i.de,qtd(m.itens.length)])):'')+
    '<h2>Questões recentes</h2><ol class="questoes">'+porProva.slice(0,12).flatMap(([p,xs])=>xs.slice(0,4).map(x=>itemQuestao(x.q,(p.vest?p.inst:p.orgao)+' '+p.ano+', questão '+x.q.n))).join('')+'</ol>'+
    '<h2>Provas com este assunto</h2>'+tabela(['Prova','Questões'],porProva.map(([p,xs])=>[link(p.url,p.nome),num(xs.length)]))})
 }
 pagina({url:'/assuntos/',data:recente(provas),titulo:'Questões por assunto para vestibular e concurso, com gabarito',h1:'Questões por assunto',descricao:'Escolha a matéria e treine com questões reais de vestibulares e concursos, em texto e com gabarito da banca.',trilha:[],
  intro:'Escolha a matéria e treine com questões reais, já aplicadas.',
  corpo:'<h2>Vestibulares e ENEM</h2>'+cartoes(assuntos.filter(a=>a.vest).map(a=>[a.url,a.nome,qtd(a.itens.length)]))+'<h2>Concursos</h2>'+cartoes(assuntos.filter(a=>!a.vest).map(a=>[a.url,a.nome,qtd(a.itens.length)]))})

 /* Escrita */
 const vistas=new Set()
 for(const p of paginas){
  if(vistas.has(p.url))throw Error('Página repetida: '+p.url)
  vistas.add(p.url)
  const pasta=path.join(saida,p.url)
  fs.mkdirSync(pasta,{recursive:true});fs.writeFileSync(path.join(pasta,'index.html'),p.html)
 }
 /* Sem 404.html, o Cloudflare Pages responde a qualquer endereço com a página inicial. */
 fs.writeFileSync(path.join(saida,'404.html'),montar({url:'/404',indexar:false,titulo:'Página não encontrada',descricao:'Esta página não existe. Encontre provas e questões de vestibulares e concursos no Arcos Lab.',h1:'Página não encontrada',trilha:[],intro:'O endereço mudou ou foi digitado errado. Encontre a sua prova por aqui.',
  corpo:cartoes([['/','Página inicial',FRASE],['/vestibulares/','Vestibulares',qtd(soma(vest))],['/concursos/','Concursos',qtd(soma(conc))],['/assuntos/','Assuntos','Treine uma matéria por vez']])}).html)
 for(const f of ['favicon.svg','favicon.png','logo.svg','compartilhar.png','paginas.css'])fs.copyFileSync(path.join(raiz,'seo',f),path.join(saida,f))
 const xml=(tag,itens)=>'<?xml version="1.0" encoding="UTF-8"?>\n<'+tag+' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+itens.join('\n')+'\n</'+tag+'>\n'
 const publicas=paginas.filter(p=>p.indexar)
 fs.writeFileSync(path.join(saida,'sitemap-paginas.xml'),xml('urlset',['<url><loc>'+SITE+'/</loc></url>',...publicas.map(p=>'<url><loc>'+SITE+p.url+'</loc><lastmod>'+p.data+'</lastmod></url>')]))
 const mapas=fs.readdirSync(saida).filter(f=>/^sitemap-[\w-]+\.xml$/.test(f)).sort()
 fs.writeFileSync(path.join(saida,'sitemap.xml'),xml('sitemapindex',mapas.map(f=>'<sitemap><loc>'+SITE+'/'+f+'</loc></sitemap>')))
 fs.writeFileSync(path.join(saida,'robots.txt'),'User-agent: *\nDisallow: /cadernos/\n\nSitemap: '+SITE+'/sitemap.xml\n')
 return {paginas,publicas,questoes:soma(provas)}
}
module.exports={gerar,FRASE}
