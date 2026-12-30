/* Gera uma página própria para cada questão em texto, em public/questao/<id>/, e o sitemap-questoes.xml.
   Roda na compilação, a partir de public/. O HTML já sai completo: o buscador e o aluno recebem o mesmo conteúdo. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {catalogo,raiz}=require('./catalogo.cjs')
const SITE='https://arcoslab.com'
const ORIGEM_NOTAS='Comentários de estudo elaborados com IA. A letra do gabarito vem da banca.'
const ESTILOS={b:'strong',i:'em',u:'u',sub:'sub',sup:'sup'}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
const simples=t=>[].concat(t).map(x=>x.t??x).join('')
const EXPOENTE=Object.fromEntries([...'0123456789+-−n'].map((c,i)=>[c,[...'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻ⁿ'][i]]))
/* Título e descrição não aceitam <sup>: 10⁴ não pode virar 104. */
const corrido=t=>[].concat(t).map(x=>x.estilo==='sup'&&[...x.t].every(c=>EXPOENTE[c])?[...x.t].map(c=>EXPOENTE[c]).join(''):x.t??x).join('')
const corta=(s,n)=>{if(s.length<=n)return s;const c=s.slice(0,n-1),i=c.lastIndexOf(' ');return c.slice(0,i>n*.6?i:n-1).replace(/[\s,;:.–-]+$/,'')+'…'}
const plano=lista=>(lista||[]).filter(b=>!['figura','tabela','fonte'].includes(b.tipo)).map(b=>corrido(b.texto)).join(' ').replace(/\s+/g,' ').trim()
const trechos=t=>[].concat(t).map(x=>typeof x==='string'?esc(x):`<${ESTILOS[x.estilo]}>${esc(x.t)}</${ESTILOS[x.estilo]}>`).join('')

function bloco(b,dentro){
 if(b.tipo==='figura'){
  const img=`<img src="${esc(b.src)}" alt="${esc(b.alt)}"${b.largura&&b.altura?` width="${+b.largura}" height="${+b.altura}"`:''} decoding="async">`
  return dentro?`<span class="qFigura">${img}</span>`:`<figure class="qFigura"><a href="${esc(b.src)}">${img}</a>${b.legenda?`<figcaption>${trechos(b.legenda)}</figcaption>`:''}</figure>`
 }
 if(b.tipo==='tabela'){
  const linha=(l,tag)=>'<tr>'+l.map(c=>`<${tag}${tag==='th'?' scope="col"':''}>${trechos(c)}</${tag}>`).join('')+'</tr>'
  return `<div class="qTabela" tabindex="0" role="region" aria-label="Tabela da questão"><table>${b.legenda?`<caption>${esc(b.legenda)}</caption>`:''}${b.cabecalho?`<thead>${linha(b.cabecalho,'th')}</thead>`:''}<tbody>${b.linhas.map(l=>linha(l,'td')).join('')}</tbody></table></div>`
 }
 const tag=dentro?'span':'p',classe={titulo:'qTitulo',fonte:'qFonte',verso:'qVerso',formula:'qFormula'}[b.tipo]||'qTexto'
 return `<${tag} class="${classe}">${trechos(b.texto)}</${tag}>`
}
const blocos=(lista,dentro)=>(lista||[]).map(b=>bloco(b,dentro)).join('')

/* As páginas de prova e de assunto são de outra ferramenta. Sem ela, os links levam à área do site. */
function enderecos(){
 try{return require('./enderecos.cjs')}catch(e){if(e.code==='MODULE_NOT_FOUND')return {};throw e}
}

function gerar(publico=path.join(raiz,'public')){
 const cat=catalogo(),html=fs.readFileSync(path.join(publico,'index.html'),'utf8'),{enderecoProva,enderecoAssunto}=enderecos()
 const dado=nome=>JSON.parse(html.match(new RegExp('^const '+nome+'=(.*)$','m'))[1])
 const temas=Object.fromEntries(dado('vNotes').map(x=>[x[0],x[1]])),editorial=dado('vEditorial')
 const svg=trecho=>decodeURIComponent(html.match(trecho)[1])
 const logo='<img class="labLogo" width="191" height="30" alt="Arcos Lab" src="/questao/logo.svg">',icone='<link rel="icon" type="image/svg+xml" href="/questao/icone.svg">'
 const estiloQuestao=html.split('\n').filter(l=>/^\.q(?:Nativa|Aviso)\b/.test(l)).join('\n')
 if(!estiloQuestao.includes('.qOpcao.certa'))throw Error('Estilo da questão não encontrado em index.html')
 const saida=path.join(publico,'questao')
 fs.rmSync(saida,{recursive:true,force:true});fs.mkdirSync(saida)

 const imagens=new Map(),impressao=src=>{
  if(!imagens.has(src))imagens.set(src,crypto.createHash('sha1').update(fs.readFileSync(path.join(publico,src))).digest('hex'))
  return imagens.get(src)
 }
 const assinatura=lista=>(lista||[]).map(b=>b.tipo==='figura'?impressao(b.src):b.tipo==='tabela'?[...(b.cabecalho||[]),...b.linhas.flat()].map(simples).join(' '):simples(b.texto)).join(' ').toLowerCase().replace(/[^\p{L}\p{N}+−<>=/-]/gu,'')

 const itens=[],provas=[]
 for(const [lote,ref] of Object.entries(cat.lotes)){
  const arquivo=path.join(publico,'questoes',lote+'.json')
  if(!fs.existsSync(arquivo))continue
  const dados=JSON.parse(fs.readFileSync(arquivo,'utf8')),prova=[],guia=path.join(raiz,'classificacao',lote+'.json')
  const classes=fs.existsSync(guia)?JSON.parse(fs.readFileSync(guia,'utf8')):{}
  for(const q of dados.questoes.sort((a,b)=>a.n-b.n||(a.variante||'').localeCompare(b.variante||''))){
   if(q.status!=='conferida'||q.direitos?.exibir!==true)continue
   const oficial=ref.questoes[q.n+(q.variante?'-'+q.variante:'')],apoio=(q.apoio||[]).flatMap(id=>dados.apoios[id]||[]),letras=[...ref.letras]
   let motivos=q.comentarios,origem=q.origemComentarios
   const lista=(l,texto)=>{motivos=Object.fromEntries(letras.map((x,i)=>[x,l[i]]));origem=texto}
   const notas=cat.notas?.[q.id],nota=ref.prova===cat.lotes.v13.prova&&editorial['13-'+q.n]
   if(!motivos&&Array.isArray(notas)&&notas.length===letras.length)lista(notas,ORIGEM_NOTAS)
   if(!motivos&&nota&&nota[0]===q.resposta)lista(nota[2],'Comentário editorial do Arcos Lab')
   const item={q,lote,ref,apoio,motivos,origem,classe:classes[q.id],
    assuntos:oficial.tema?[[oficial.tema,oficial.tema]]:(oficial.temas||[]).filter(t=>temas[t]).slice(0,2).map(t=>[t,temas[t]]),
    igual:[ref.letras,q.resposta,assinatura(apoio),assinatura(q.enunciado),...q.opcoes.map(o=>assinatura(o.conteudo))].join('|')}
   itens.push(item);prova.push(item)
  }
  if(prova.length)provas.push(prova)
 }

 /* A mesma questão em cadernos diferentes tem uma página só. Os outros endereços levam a ela. */
 /* O canônico junta também as que só mudam em marca de lista, número citado no texto de apoio ou recorte da figura. */
 const grupos=new Map(),porCanonico=new Map(),desvios=[]
 for(const i of itens){
  const grupo=grupos.get(i.igual)||porCanonico.get(i.q.canonico)||[]
  if(grupo.length&&grupo[0].q.resposta!==i.q.resposta)throw Error('Repetidas com gabaritos diferentes: '+grupo[0].q.id+' e '+i.q.id)
  grupo.push(i);grupos.set(i.igual,grupo);porCanonico.set(i.q.canonico,grupo)
 }
 for(const grupo of new Set(grupos.values())){
  const principal=grupo[0],comentada=grupo.find(i=>i.motivos)
  if(comentada){principal.motivos=comentada.motivos;principal.origem=comentada.origem}
  principal.repetidas=grupo.slice(1)
  for(const i of grupo){
   i.principal=principal
   if(i!==principal)desvios.push(`/questao/${i.q.id}/ /questao/${principal.q.id}/ 301`,`/questao/${i.q.id} /questao/${principal.q.id}/ 301`)
  }
 }
 const url=i=>'/questao/'+i.principal.q.id+'/'
 const linkProva=i=>enderecoProva?.(i.lote)||'/#'+(i.ref.modalidade==='concurso'?'concursos':i.ref.areas[0]||'medicina')

 for(const prova of provas)prova.forEach((i,k)=>{
  if(i.principal!==i)return
  const {q,ref}=i,nome=l=>ref.letras==='CE'?{C:'Certo',E:'Errado'}[l]:l,edicao=ref.banca+' '+ref.ano,idioma=q.variante==='es'?' (espanhol)':'',endereco=url(i)
  const enunciado=plano(q.enunciado),texto=enunciado.length<45?[enunciado,plano(i.apoio)||plano(q.opcoes.flatMap(o=>o.conteudo||[]))].filter(Boolean).join(' '):enunciado
  const h1='Questão '+q.n+idioma,titulo=corta(texto||h1,62)+' | '+edicao+' Q'+q.n+(q.variante?' '+q.variante:''),descricao=corta(edicao+', questão '+q.n+idioma+'. '+texto,155)
  const opcoes=q.opcoes.map(o=>`<div class="qOpcao" data-letra="${o.id}"><label><input type="radio" name="resposta" value="${o.id}">${o.conteudo?.length?`<span class="qLetra">${o.id}</span><span class="qConteudo">${blocos(o.conteudo,true)}</span>`:`<span class="qConteudo">${nome(o.id)}</span>`}</label>${i.motivos?`<p class="qMotivo"><strong>${o.id===q.resposta?'Por que está certa:':'Por que não é esta:'}</strong> ${esc(i.motivos[o.id])}</p>`:''}</div>`).join('')
  const assuntos=i.assuntos.map(([id,nome])=>{const u=enderecoAssunto?.(id);return u?`<a href="${esc(u)}">${esc(nome)}</a>`:esc(nome)}).join(' · ')
  const c=i.classe,classe=c?`<br>${i.assuntos.some(a=>a[1].endsWith(c.assunto))?'':'Assunto: '+esc(c.assunto)+' · '}Dificuldade estimada: ${c.dificuldade.toLowerCase()}`:''
  const antes=prova[k-1],depois=prova[k+1]
  const trilha=[['Arcos Lab','/'],[ref.titulo,linkProva(i)],[h1,endereco]]
  const dados={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:trilha.map(([name,u],j)=>({'@type':'ListItem',position:j+1,name,item:SITE+u}))}
  const corpo=`<article class="qNativa" data-resposta="${q.resposta}"><h1>${h1}</h1><p class="origem"><a href="${esc(linkProva(i))}">${esc(ref.titulo)}</a>${assuntos?'<br>'+assuntos:''}${classe}</p>${i.apoio.length?`<section class="qApoio"><p class="qRotulo">Texto de apoio</p>${blocos(i.apoio)}</section>`:''}<div class="qEnunciado" id="enunciado">${blocos(q.enunciado)}</div><form class="qForm"><fieldset aria-describedby="enunciado"><legend>Alternativas da questão ${q.n}</legend>${opcoes}</fieldset><button class="primary qEnviar" type="submit">Responder</button><p class="falta" role="alert"></p></form><section class="qResultado" tabindex="-1" hidden><h2></h2><p>Gabarito da banca: <strong>${nome(q.resposta)}</strong>.</p><p><small>${i.motivos?esc(i.origem):'As explicações de cada alternativa desta questão ainda estão em preparação.'}</small></p></section><nav class="passos" aria-label="Outras questões da prova">${antes?`<a href="${url(antes)}">← Questão ${antes.q.n}</a>`:'<span></span>'}${depois?`<a class="botao" href="${url(depois)}">Questão ${depois.q.n} →</a>`:''}</nav>${i.repetidas.length?`<p class="origem">A mesma questão também caiu em: ${i.repetidas.map(r=>`<a href="${esc(linkProva(r))}">${esc(r.ref.titulo)}</a>, questão ${r.q.n}`).join('; ')}.</p>`:''}<p class="origem"><a href="${esc(q.revisao.fonte)}" rel="nofollow noopener">Consultar a prova original</a></p></article>`
  fs.mkdirSync(path.join(saida,q.id))
  fs.writeFileSync(path.join(saida,q.id,'index.html'),`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title><meta name="description" content="${esc(descricao)}"><link rel="canonical" href="${SITE+endereco}"><meta name="theme-color" content="#143E36"><meta property="og:type" content="website"><meta property="og:site_name" content="Arcos Lab"><meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(descricao)}"><meta property="og:url" content="${SITE+endereco}">${icone}<link rel="stylesheet" href="/questao/pagina.css"><script type="application/ld+json">${JSON.stringify(dados).replace(/</g,'\\u003c')}</script><script src="/questao/pagina.js" defer></script><noscript><style>.qNativa .qMotivo,.qResultado[hidden]{display:block!important}.qEnviar{display:none!important}</style></noscript></head><body><header><a href="/" aria-label="Arcos Lab, página inicial">${logo}</a><a class="botao" href="/">Estudar grátis</a></header><main>${corpo}</main><footer><a href="/#concursos">Concursos</a><a href="/#medicina">Medicina</a><a href="/#administracao">Administração</a></footer></body></html>`)
 })
 fs.writeFileSync(path.join(saida,'pagina.css'),fs.readFileSync(path.join(raiz,'pagina-questao.css'),'utf8')+estiloQuestao+'\n')
 fs.writeFileSync(path.join(saida,'logo.svg'),svg(/<img class="labLogo"[^>]*src="data:image\/svg\+xml,([^"]+)"/))
 fs.copyFileSync(path.join(raiz,'seo/favicon.svg'),path.join(saida,'icone.svg'))
 fs.copyFileSync(path.join(raiz,'pagina-questao.js'),path.join(saida,'pagina.js'))
 const unicas=itens.filter(i=>i.principal===i)
 if(unicas.length>50000)throw Error('O mapa das questões passou de 50.000 endereços. Divida em mais de um arquivo.')
 fs.writeFileSync(path.join(publico,'sitemap-questoes.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+unicas.map(i=>`<url><loc>${SITE+url(i)}</loc><lastmod>${i.q.revisao.em}</lastmod></url>`).join('\n')+'\n</urlset>\n')
 return {paginas:unicas.length,comentadas:unicas.filter(i=>i.motivos).length,desvios,endereco:Object.fromEntries(itens.map(i=>[i.q.id,url(i)]))}
}
module.exports={gerar}
