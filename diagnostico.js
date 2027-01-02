/* Diagnóstico do aluno: perguntas curtas sobre objetivo, rotina e notas, que viram um plano e um treino com questões do banco.
   Respostas em profileStore, chave arcosDiagnostico. A cota fica separada, em window.arcosCotas ou na chave arcosCotas. */
const dgChave='arcosDiagnostico'
const dgMaterias={
 bio:['Biologia','natureza','bio gen eco saude'],qui:['Química','natureza','qui'],fis:['Física','natureza','fis ele'],
 mat:['Matemática','matematica','mat geom prob dados fin'],ling:['Português e interpretação','linguagens','ling'],
 lit:['Literatura','linguagens','lit'],ing:['Língua estrangeira','linguagens','ing'],
 his:['História','humanas','his'],geo:['Geografia','humanas','geo'],soc:['Filosofia e sociologia','humanas','soc']
}
const dgConcurso={
 port:['Português',/^(portugu|reda[cç][aã]o oficial)/i],rac:['Raciocínio lógico e matemática',/^(racioc[ií]nio|l[oó]gica|matem[aá]tica)/i],
 dir:['Direito e legislação',/direito|legisla|constitui|constitucional|processo (civil|penal)|licita[cç]/i],
 adm:['Administração pública',/administra[cç][aã]o|gest[aã]o p[uú]blica|gest[aã]o governamental/i],
 inf:['Informática',/inform[aá]tica|tecnologias? d/i],
 arq:['Arquitetura e urbanismo',/arquitet|urban|acessib|conforto|patrim[oô]nio|habita[cç]|estatuto da cidade|desenho t[eé]cnico|mobilidade|planejamento/i],
 obr:['Obras e engenharia',/obras|estruturas|edifica|instala[cç]|geotec|infraestrutura|engenharia|or[cç]amento de/i],
 ger:['Conhecimentos gerais',/conhecimentos (gerais|b[aá]sicos)|atualidades|realidade brasileira/i]
}
/* Médias nacionais do Enem 2024 divulgadas pelo Inep. As áreas têm escalas diferentes, por isso cada nota é comparada com a média da própria área. */
const dgEnem={linguagens:['Linguagens',528],humanas:['Humanas',517],natureza:['Natureza',495],matematica:['Matemática',529]}
const dgHoras=[[30,'30 min'],[60,'1 hora'],[120,'2 horas'],[180,'3 horas'],[240,'4 horas'],[300,'5 horas'],[360,'6 horas ou mais']]
const dgHorarios=[['cedo','Antes das 8h'],['manha','De manhã, das 8h às 12h'],['tarde','À tarde, das 12h às 18h'],['noite','À noite, das 18h às 22h'],['madrugada','Depois das 22h'],['varia','Varia a cada dia']]
const dgHabitos={
 ritmo:['Como é sua rotina de estudo hoje?',[['todo','Estudo quase todo dia'],['alguns','Estudo alguns dias, sem ordem fixa'],['vespera','Deixo para perto da prova'],['parado','Estou começando ou voltando agora']]],
 partida:['Como você prefere começar um assunto?',[['teoria','Lendo ou vendo a teoria'],['questoes','Indo direto para as questões']]],
 erro:['O que você faz quando erra uma questão?',[['le','Leio a correção e tento entender'],['letra','Vejo a letra certa e sigo'],['pula','Fico desanimado e paro']]],
 foco:['Por quanto tempo você se concentra sem pausa?',[['25','Cerca de 25 minutos'],['50','Cerca de 50 minutos'],['90','Uma hora e meia ou mais']]],
 prova:['O que mais acontece com você na prova?',[['tempo','Falta tempo'],['branco','Fico nervoso ou me dá um branco'],['distracao','Erro por distração'],['ok','Costumo terminar tranquilo'],['nunca','Ainda não fiz uma prova assim']]]
}
const dgTravas=[['horario','Pouco tempo livre'],['celular','Celular e distrações'],['comecar','Não sei por onde começar'],['esqueco','Esqueço o que estudei'],['cansaco','Cansaço'],['ansiedade','Ansiedade']]
const dgOpcoesCota=[['escola_publica','Escola pública'],['baixa_renda','Baixa renda'],['pretos_pardos','Pessoa preta ou parda'],['indigenas','Pessoa indígena'],['quilombolas','Pessoa quilombola'],['pcd','Pessoa com deficiência'],['nenhuma','Não participo de cotas']]
/* dgCotas: lista informada, [] se não participa ou preferiu não responder, null se nunca respondeu. */
let dg=null,dgPasso=0,dgListas=null,dgCotas=null,dgVez=0
window.arcosDiagnostico={abrir:()=>diagnostico()}

function dgLer(){
 try{const v=JSON.parse(profileStore.getItem(dgChave));return v?.versao===1&&typeof v==='object'?provaNoDiagnostico(v):null}catch{return null}
}
function dgGravar(){
 try{profileStore.setItem(dgChave,JSON.stringify(dg));return true}catch{return false}
}
async function dgLerCotas(){
 try{
  const v=window.arcosCotas?await arcosCotas.ler():JSON.parse(profileStore.getItem('arcosCotas'))
  dgCotas=Array.isArray(v)?v.filter(c=>dgOpcoesCota.some(([id])=>id===c)):null
 }catch{dgCotas=null}
}
async function dgGravarCotas(lista){
 if(window.arcosCotas)await arcosCotas.salvar(lista)
 else profileStore.setItem('arcosCotas',JSON.stringify(lista))
 dgCotas=lista
}
function dgEscola(nome){return /^FGV.*Paulo/.test(nome)?'FGV São Paulo':/^FGV/.test(nome)?'FGV Rio de Janeiro':/^FUVEST/.test(nome)?'FUVEST (USP)':nome}
function dgTempo(min){const h=Math.floor(min/60),m=min%60;return (h?h+' h':'')+(h&&m?' ':'')+(m||!h?m+' min':'')}

/* Questões com texto conferido, por matéria, na área de vestibular indicada. */
function dgVest(area){
 const antes=examArea;examArea=area
 try{
  const idx=Object.fromEntries(vIndex().map(l=>[l.id,l.items])),out={}
  for(const [id,[, ,temas]] of Object.entries(dgMaterias)){
   const mapa=new Map()
   for(const t of temas.split(' '))for(const q of idx[t]||[])if(vHasText(q))mapa.set(q.id,q)
   out[id]=[...mapa.values()]
  }
  return out
 }finally{examArea=antes}
}
function dgAreas(){return dg.objetivo==='outro'?['medicina','administracao']:[dg.objetivo]}
function dgEscolas(){
 const n=new Map()
 for(const a of dgAreas())for(const p of Object.values(dgVest(a)))for(const q of p){
  const e=dgEscola(q.paper.instituicao);if(!n.has(e))n.set(e,new Set());n.get(e).add(q.id)
 }
 const lista=[...n].sort((a,b)=>b[1].size-a[1].size).map(([e,s])=>[e,s.size])
 for(const x of dg.alvos)if(x!=='nao_sei'&&!n.has(x)){const p=provaLista().find(p=>p.alvo===x);if(p)lista.unshift([x,p.itens.length])}
 return lista
}
function dgCargos(){
 const lista=titles.map((t,i)=>[String(i),t]).filter(([i])=>exams[i]?.[4].filter(hasText).length)
 for(const x of dg.alvos){const p=provaAchar(x);if(p)lista.unshift([x,p.nome])}
 return lista
}
/* Cargo do diagnóstico: um dos editais do site ou uma prova do catálogo escolhida na entrada. */
function dgCargoAlvo(){
 for(const x of dg.alvos){
  if(/^\d$/.test(x))return {nome:titles[x],ids:exams[x][4],trilha:x}
  const p=provaAchar(x)
  if(p)return {nome:p.nome,ids:p.itens.map(q=>q.id)}
 }
 return null
}
function dgIdsConcurso(){return (dgCargoAlvo()?.ids||all).filter(hasText)}
function dgMateriasAtuais(){
 return dg.objetivo==='concurso'?Object.entries(dgConcurso).map(([id,[nome]])=>[id,nome]):Object.entries(dgMaterias).map(([id,[nome]])=>[id,nome])
}

/* Prioridades: dificuldade dita pelo aluno, notas do Enem, erros no próprio site e base do curso. */
function dgUltimoEnem(){return dg.notas.filter(n=>n.tipo==='enem').sort((a,b)=>b.ano-a.ano)[0]}
/* Questões do teste de nível desta prova: id e se acertou. */
function dgNivel(){
 const t=pgLer(),p=pgProva()
 return new Map(t?.fim&&t.codigo===p?.codigo?t.itens.filter(i=>'r' in i).map(i=>[i.id,i.ok]):[])
}
function dgPontosNivel(nivel,ids,motivos){
 const r=ids.filter(i=>nivel.has(i)),erros=r.filter(i=>!nivel.get(i)).length
 if(!erros||erros/r.length<.5)return 0
 motivos.push('você errou '+erros+' de '+r.length+' no teste de nível')
 return 1+erros
}
function dgPrioridades(){
 const linhas=[],nivel=dgNivel()
 if(dg.objetivo==='concurso'){
  const ids=dgIdsConcurso(),hist=readSaved('livre').q||{},cargo=dgCargoAlvo(),proprio=cargo?.trilha?readSaved(cargo.trilha).q||{}:{}
  for(const [id,[nome,re]] of Object.entries(dgConcurso)){
   const itens=ids.filter(i=>re.test(bank[i].area))
   if(!itens.length)continue
   const motivos=[];let pontos=itens.length/ids.length
   if(dg.dificeis.includes(id)){pontos+=3;motivos.push('você marcou como difícil')}
   pontos+=dgPontosNivel(nivel,itens,motivos)
   const feitos=itens.map(i=>proprio[i]||hist[i]).filter(Boolean),erros=feitos.filter(r=>r.streak===0).length
   if(feitos.length>=5&&erros/feitos.length>.4){pontos+=2;motivos.push('você errou '+erros+' das '+feitos.length+' que respondeu aqui')}
   if(!motivos.length)motivos.push(cargo?'cai no treino do cargo escolhido':'tem bastante questão no banco')
   linhas.push({id,nome,pontos,motivos,itens})
  }
 }else{
  const enem=dgUltimoEnem(),dif={}
  if(enem)for(const a of Object.keys(dgEnem))if(enem[a]!=null)dif[a]=enem[a]-dgEnem[a][1]
  const pior=Object.keys(dif).length>1?Object.keys(dif).sort((a,b)=>dif[a]-dif[b])[0]:null
  const base={medicina:['bio','qui'],administracao:['mat','ling']}[dg.objetivo]||[]
  const provas=dgAreas().map(a=>[a,dgVest(a)]),eventos=vState().events
  for(const [id,[nome,grupo]] of Object.entries(dgMaterias)){
   const [area,banco]=provas.length===1?provas[0]:provas.reduce((x,y)=>dgFiltro(y[1][id]).itens.length>dgFiltro(x[1][id]).itens.length?y:x)
   const {itens,geral}=dgFiltro(banco[id])
   if(!itens.length)continue
   const motivos=[];let pontos=itens.length/1000
   if(dg.dificeis.includes(id)){pontos+=3;motivos.push('você marcou como difícil')}
   if(grupo===pior){pontos+=2;motivos.push(dgEnem[grupo][0]+' foi sua área mais fraca no Enem '+enem.ano)}
   else if(dif[grupo]<0){pontos+=1;motivos.push('sua nota de '+dgEnem[grupo][0]+' no Enem ficou abaixo da média nacional')}
   pontos+=dgPontosNivel(nivel,itens.map(q=>q.id),motivos)
   const ids=new Set(itens.map(q=>q.id)),ultimos=new Map()
   for(const e of eventos)if(ids.has(e.id))ultimos.set(e.id,e.ok)
   const erros=[...ultimos.values()].filter(x=>!x).length
   if(ultimos.size>=5&&erros/ultimos.size>.4){pontos+=2;motivos.push('você errou '+erros+' das '+ultimos.size+' que respondeu aqui')}
   if(base.includes(id)){pontos+=1.5;motivos.push('é base do nosso treino de '+examAreas[dg.objetivo])}
   if(!motivos.length)motivos.push('tem bastante questão das suas provas no banco')
   linhas.push({id,nome,pontos,motivos,itens,area,geral})
  }
 }
 return linhas.sort((a,b)=>b.pontos-a.pontos).slice(0,3)
}
function dgFiltro(itens){
 const alvo=itens.filter(q=>dg.alvos.includes(dgEscola(q.paper.instituicao)))
 return alvo.length>=5?{itens:alvo,geral:false}:{itens,geral:dg.alvos.some(x=>x!=='nao_sei')}
}
function dgPlano(){
 const h=dg.habitos,perto=dg.prazo==='3',cedo=dg.prazo==='12'
 let parte=perto?.7:cedo?.5:.6
 if(h.partida==='questoes')parte+=.05
 const questoes=Math.round(dg.minutos*parte/5)*5,teoria=dg.minutos-questoes
 return {questoes,teoria,meta:Math.max(5,Math.min(60,Math.round(questoes/4))),bloco:Math.min(dg.minutos,Number(h.foco)||50)}
}
function dgDicas(){
 const h=dg.habitos,d=[]
 if(h.ritmo==='vespera')d.push(['Comece pequeno, mas sem pular dias','Você costuma deixar para perto da prova. Marque um horário fixo e cumpra ao menos 5 questões nele, mesmo nos dias ruins.'])
 else if(h.ritmo==='alguns'||h.ritmo==='parado')d.push(['Escolha os dias antes da semana começar','Decida hoje quais serão seus '+dg.dias+' dias de estudo. A ordem das matérias já está no plano abaixo.'])
 else if(h.ritmo==='todo')d.push(['Você já tem constância','Use essa rotina para revisar. Reserve um dos seus dias para refazer só as questões que errou.'])
 if(h.erro==='letra')d.push(['Leia o motivo antes de avançar','Ver só a letra certa não mostra por que você errou. Leia o comentário da alternativa que marcou e o da correta.'])
 else if(h.erro==='pula')d.push(['Erro no treino é informação','Errar agora mostra o que estudar. Faça grupos curtos, de 5 questões, e pare depois da correção, não no meio.'])
 if(h.prova==='tempo'||dg.travas.includes('horario'))d.push(['Treine com relógio',dg.objetivo==='concurso'?'Uma vez por semana, separe 10 questões e marque 30 minutos no relógio.':'Uma vez por semana, faça um simulado com cronômetro em Desempenho. Comece com 10 questões em 40 minutos e vá reduzindo.'])
 if(h.prova==='branco'||dg.travas.includes('ansiedade'))d.push(['Deixe a prova mais familiar','Resolver provas anteriores no mesmo horário da prova real ajuda a reduzir a surpresa. Se a ansiedade atrapalha seu dia a dia, converse com alguém de confiança ou com um profissional.'])
 if(h.prova==='distracao')d.push(['Releia o comando antes de marcar','Procure palavras como “exceto”, “incorreta” e “apenas”. Ao errar, anote se foi conteúdo ou leitura.'])
 if(dg.travas.includes('esqueco'))d.push(['Volte ao que você errou','Refaça as erradas um dia depois e de novo na semana seguinte, tentando lembrar antes de consultar.'])
 if(dg.travas.includes('celular'))d.push(['Celular longe no bloco','Se estudar pelo celular, silencie as notificações. Se for pelo computador, deixe o aparelho em outro cômodo.'])
 if(dg.travas.includes('cansaco')||dg.minutos>=300)d.push(['Proteja o descanso','Coloque a matéria mais difícil no horário em que você tem mais energia e pare entre os blocos.'])
 if(dg.travas.includes('comecar'))d.push(['Siga a ordem abaixo','Você não precisa escolher todo dia. Comece pela primeira matéria da lista.'])
 return d.slice(0,4)
}

/* Telas */
function dgOpcoes(nome,itens,marcados,varios){
 return '<div class="dgOpcoes">'+itens.map(([v,t,extra])=>'<label><input type="'+(varios?'checkbox':'radio')+'" name="'+nome+'" value="'+esc(v)+'" '+(marcados.includes(String(v))?'checked':'')+'><span>'+esc(t)+(extra?'<small>'+esc(extra)+'</small>':'')+'</span></label>').join('')+'</div>'
}
function dgCampo(titulo,corpo,dica=''){return '<fieldset><legend>'+titulo+'</legend>'+(dica?'<p class="dgDica">'+dica+'</p>':'')+corpo+'</fieldset>'}
function dgMarcados(nome){return Array.from(el('dgForm').querySelectorAll('[name="'+nome+'"]:checked'),i=>i.value)}
const dgPassos=[
 {titulo:'O que você quer conquistar?',html:()=>dgCampo('Seu objetivo',dgOpcoes('objetivo',[['medicina','Passar em Medicina'],['administracao','Passar em Administração'],['outro','Passar em outro curso'],['concurso','Passar em um concurso']],[dg.objetivo]))+
  '<label class="dgTexto" id="dgCursoLinha">Qual curso?<input id="dgCurso" maxlength="80" value="'+esc(dg.curso)+'" placeholder="Ex. Direito"></label>',
  pronto(){const mostra=()=>{el('dgCursoLinha').hidden=dgMarcados('objetivo')[0]!=='outro'};el('dgForm').addEventListener('change',mostra);mostra()},
  ler(){
   const o=dgMarcados('objetivo')[0]
   if(!o)return 'Escolha um objetivo para continuar.'
   if(o==='outro'&&!field('dgCurso').trim())return 'Escreva o curso que você quer fazer.'
   if(o!==dg.objetivo){dg.alvos=[];dg.dificeis=[]}
   dg.objetivo=o;dg.curso=o==='outro'?field('dgCurso').trim():''
  }},
 {titulo:()=>dg.objetivo==='concurso'?'Para qual cargo?':'Quais provas você vai fazer?',
  html:()=>dg.objetivo==='concurso'?dgCampo('Cargo',dgOpcoes('alvos',[...dgCargos(),['nao_sei','Outro cargo ou ainda não sei']],dg.alvos)):
   dgCampo('Marque todas as que quiser',dgOpcoes('alvos',[...dgEscolas().map(([e,n])=>[e,e,num(n)+' questões em texto']),['nao_sei','Outra ou ainda não sei']],dg.alvos,true),dg.objetivo==='outro'?'Ainda não temos um treino só para '+esc(dg.curso)+'. Estas provas têm questões úteis para vários cursos.':'')+
   dgCampo('Língua estrangeira',dgOpcoes('lingua',[['respostas','Inglês'],['espanhol','Espanhol']],[dg.lingua])),
  ler(){dg.alvos=dgMarcados('alvos');if(dg.objetivo!=='concurso')dg.lingua=dgMarcados('lingua')[0]||'respostas'}},
 {titulo:'Quanto tempo você tem?',rotina:true,html:()=>dgCampo('Em quais horários você pode estudar?',dgOpcoes('horarios',dgHorarios,dg.horarios||[],true),'Marque todos os que servem.')+
  dgCampo('Quantas horas por dia você pode estudar?',dgOpcoes('minutos',dgHoras,[String(dg.minutos)]))+
  dgCampo('Em quantos dias da semana?',dgOpcoes('dias',[1,2,3,4,5,6,7].map(n=>[n,String(n)]),[String(dg.dias)]))+
  dgCampo('Quando é a sua prova?',dgOpcoes('prazo',[['3','Em até 3 meses'],['6','De 3 a 6 meses'],['12','Daqui a mais de 6 meses'],['nao_sei','Ainda não sei']],[dg.prazo])),
  ler(){
   const h=dgMarcados('horarios'),m=Number(dgMarcados('minutos')[0]),d=Number(dgMarcados('dias')[0])
   if(!h.length)return 'Marque ao menos um horário em que você pode estudar.'
   if(!m)return 'Escolha quantas horas você pode estudar por dia.'
   if(!d)return 'Escolha quantos dias por semana.'
   dg.horarios=h;dg.minutos=m;dg.dias=d;dg.prazo=dgMarcados('prazo')[0]||'nao_sei'
  }},
 {titulo:'Onde você tem mais dificuldade?',html:()=>dgCampo('Marque até 3 matérias',dgOpcoes('dificeis',dgMateriasAtuais(),dg.dificeis,true),'Se não souber, deixe em branco.'),
  ler(){const v=dgMarcados('dificeis');if(v.length>3)return 'Marque no máximo 3 matérias.';dg.dificeis=v}},
 {titulo:'Como você estuda?',html:()=>['ritmo','partida','erro'].map(k=>dgCampo(dgHabitos[k][0],dgOpcoes(k,dgHabitos[k][1],[dg.habitos[k]]))).join(''),
  ler(){for(const k of ['ritmo','partida','erro'])dg.habitos[k]=dgMarcados(k)[0]||''}},
 {titulo:'O que atrapalha você?',html:()=>dgCampo('No dia a dia, marque até 2',dgOpcoes('travas',dgTravas,dg.travas,true))+['foco','prova'].map(k=>dgCampo(dgHabitos[k][0],dgOpcoes(k,dgHabitos[k][1],[dg.habitos[k]]))).join(''),
  ler(){const v=dgMarcados('travas');if(v.length>2)return 'Marque no máximo 2 opções sobre o dia a dia.';dg.travas=v;for(const k of ['foco','prova'])dg.habitos[k]=dgMarcados(k)[0]||''}},
 {titulo:'Você já tem alguma nota?',html:()=>'<p class="dgDica">Cadastre provas que já fez, mesmo como treineiro. Se ainda não fez nenhuma, continue.</p><div id="dgNotas"></div><div class="dgAdd">'+[['enem','Enem'],['fuvest','FUVEST'],['vestibular','Outro vestibular'],['concurso','Concurso']].map(([t,n])=>'<button type="button" data-tipo="'+t+'">+ '+n+'</button>').join('')+'</div>',
  pronto(){
   el('dgNotas').innerHTML=dg.notas.map(dgLinhaNota).join('')
   for(const b of el('dgForm').querySelectorAll('[data-tipo]'))b.onclick=()=>{
    if(el('dgNotas').children.length>=20)return
    el('dgNotas').insertAdjacentHTML('beforeend',dgLinhaNota({tipo:b.dataset.tipo}))
    el('dgNotas').lastElementChild.querySelector('input').focus()
   }
   el('dgNotas').oninput=e=>e.target.removeAttribute('aria-invalid')
   el('dgNotas').onclick=e=>{if(e.target.closest('.dgTirar')){e.target.closest('.dgNota').remove();el('dgForm').querySelector('[data-tipo]').focus()}}
  },
  ler(){
   const limite=new Date().getFullYear()+1,notas=[]
   for(const bloco of el('dgNotas').children){
    const n={tipo:bloco.dataset.nota},falha=(i,t)=>{i.setAttribute('aria-invalid','true');i.focus();return t}
    for(const i of bloco.querySelectorAll('input')){
     i.removeAttribute('aria-invalid')
     const v=i.value.trim().replace(',','.'),k=i.dataset.k
     if(k==='nome'){if(!v)return falha(i,'Escreva o nome da prova.');n.nome=i.value.trim();continue}
     if(!v){if(k==='ano')return falha(i,'Informe o ano da prova.');continue}
     const x=Number(v),max=k==='ano'?limite:k==='acertos'||k==='total'?300:1000
     if(!Number.isFinite(x)||x<(k==='ano'?1998:0)||x>max)return falha(i,k==='ano'?'Confira o ano da prova.':'Confira este número. O máximo aqui é '+max+'.')
     if(['ano','acertos','total'].includes(k)&&!Number.isInteger(x))return falha(i,'Use um número inteiro.')
     n[k]=x
    }
    const campo=k=>bloco.querySelector('[data-k="'+k+'"]')
    if(n.tipo==='enem'){if(![...Object.keys(dgEnem),'redacao'].some(k=>n[k]!=null))return falha(campo('linguagens'),'Informe ao menos uma nota do Enem ou remova a prova.')}
    else{
     if(n.acertos==null&&n.nota==null)return falha(campo('acertos'),'Informe os acertos ou a nota, ou remova a prova.')
     if(n.acertos!=null&&!n.total)return falha(campo('total'),'Informe o total de questões da prova.')
     if(n.total!=null&&n.acertos>n.total)return falha(campo('acertos'),'Os acertos não podem passar do total de questões.')
    }
    notas.push(n)
   }
   dg.notas=notas
  }},
 {titulo:'Você participa de alguma cota?',cota:true,html:()=>{
   const dica='A cota não muda as questões da prova. Ela muda as vagas e a nota de corte que valem para você.'
   if(window.arcosCotas)return '<p class="dgDica">'+dica+'</p><p class="dgAviso">Esta informação é opcional e fica na sua conta, com a sua autorização.</p><div class="dgAdd"><button type="button" id="dgInformar">Informar cota</button></div>'
   return dgCampo('Marque o que vale para você <em>(opcional)</em>',dgOpcoes('cotas',dgOpcoesCota,dgCotas||[],true),dica)+
   '<p class="dgAviso">Esta informação é pessoal e fica só neste navegador. Usamos para lembrar você de conferir as vagas reservadas. Você pode mudar ou apagar quando quiser.</p>'
  },
  pronto(){
   if(window.arcosCotas){el('dgInformar').onclick=()=>arcosCotas.mudar();return}
   el('dgForm').addEventListener('change',e=>{
    if(e.target.name!=='cotas'||!e.target.checked)return
    for(const i of el('dgForm').querySelectorAll('[name=cotas]'))if(i!==e.target&&(e.target.value==='nenhuma'||i.value==='nenhuma'))i.checked=false
   })
  },
  async ler(){
   if(window.arcosCotas)return void await dgLerCotas()
   const v=dgMarcados('cotas')
   if(v.length||dgCotas)try{await dgGravarCotas(v.filter(c=>c!=='nenhuma'))}catch{return 'Não foi possível salvar a cota. Tente de novo ou toque em “Prefiro não responder”.'}
  }}
]
function dgLinhaNota(n){
 const v=k=>n[k]==null?'':esc(String(n[k]).replace('.',k==='nome'?'.':',')),c=(k,t,extra='')=>'<label>'+t+'<input data-k="'+k+'" value="'+v(k)+'" '+(k==='nome'?'maxlength="80"':'inputmode="decimal" maxlength="6"')+' '+extra+'></label>'
 const nome={enem:'Enem',fuvest:'FUVEST',vestibular:'Outro vestibular',concurso:'Concurso'}[n.tipo]
 return '<div class="dgNota" role="group" aria-label="'+nome+'" data-nota="'+n.tipo+'"><div class="spread"><b>'+nome+'</b><button type="button" class="textlink dgTirar">Remover</button></div><div class="dgCampos">'+
  (n.tipo==='vestibular'||n.tipo==='concurso'?c('nome','Nome da prova',n.tipo==='concurso'?'placeholder="Ex. TJ-SP Escrevente"':'placeholder="Ex. Unicamp"'):'')+c('ano','Ano','placeholder="2026"')+
  (n.tipo==='enem'?Object.entries(dgEnem).map(([k,[t]])=>c(k,t)).join('')+c('redacao','Redação'):c('acertos','Acertos')+c('total','Total de questões')+c('nota','Nota final (opcional)'))+'</div></div>'
}
function dgNovo(){return {versao:1,objetivo:'',curso:'',alvos:[],lingua:'respostas',horarios:[],minutos:0,dias:0,prazo:'',dificeis:[],habitos:{},travas:[],notas:[],passo:0,fim:0}}
function dgLista(){return dgPassos.filter(p=>!p.cota||!(window.arcosCotas&&dgCotas))}

/* Entrada do aluno: só a rotina, para o teste de nível vir logo. O plano já sai com isso e as outras perguntas ficam para depois. */
function dgRotina(seguir){
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 route('diagnostico');dgVez++
 document.title='Arcos Lab · Sua rotina'
 dg=dgLer()||provaNoDiagnostico(dgNovo())
 const p=dgPassos.find(x=>x.rotina)
 el('dgCorpo').innerHTML='<article class="dgCartao"><b class="tag">SUA ROTINA</b><h1 tabindex="-1">Quando você pode estudar?</h1><p class="dgDica">Com estas respostas e um teste de nível de 10 questões, montamos o seu plano de estudo.</p><form id="dgForm" novalidate>'+p.html()+'<p role="alert" class="dgErro" id="dgErro"></p><div class="dgAcoes"><button type="button" id="dgDepois">Responder depois</button><button class="primary">Continuar</button></div></form></article>'
 el('dgForm').addEventListener('input',()=>{el('dgErro').textContent=''})
 el('dgForm').onsubmit=e=>{
  e.preventDefault()
  const erro=p.ler()
  if(erro){el('dgErro').textContent=erro;return}
  dg.fim=Date.now();dg.basico=true
  if(!dgGravar()){el('dgErro').textContent='Este navegador não deixou salvar suas respostas.';return}
  seguir()
 }
 el('dgDepois').onclick=()=>seguir()
 window.scrollTo(0,0);el('dgCorpo').querySelector('h1').focus({preventScroll:true})
}
async function diagnostico(refazer=false){
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 route('diagnostico')
 const vez=++dgVez
 await dgLerCotas()
 if(vez!==dgVez||el('diagnostico').hidden)return
 dg=dgLer()
 document.title='Arcos Lab · Meu diagnóstico'
 if(dg?.fim&&!refazer)return dgResultado()
 if(!dg)return dgInicio()
 dgAbrir(refazer?0:Math.min(dg.passo||0,dgLista().length-1))
}
function dgInicio(){
 let visitante=null
 if(account)try{visitante=JSON.parse(localStorage.getItem(dgChave))}catch{}
 el('dgCorpo').innerHTML='<article class="dgCartao"><b class="tag">MEU DIAGNÓSTICO</b><h1 tabindex="-1">Vamos montar o seu plano</h1><p>Conte seu objetivo, seu tempo, seu jeito de estudar e as notas que já tem. No fim, você recebe por onde começar e um treino com questões reais.</p><p class="dgDica">São '+dgLista().length+' etapas curtas. Dá para parar e continuar depois. Não é uma avaliação psicológica.</p><div class="dgAcoes"><button class="primary" id="dgIr">Começar</button>'+(visitante?.versao===1?'<button id="dgTrazer">Usar o que respondi neste navegador sem conta</button>':'')+'</div></article>'
 // Quem já escolheu a prova começa direto na etapa seguinte à do objetivo.
 el('dgIr').onclick=()=>{dg=provaNoDiagnostico(dgNovo());dgAbrir(dg.objetivo?1:0)}
 if(el('dgTrazer'))el('dgTrazer').onclick=()=>{dg=visitante;dgGravar();diagnostico()}
}
function dgAbrir(i){
 dgListas=dgLista();dgPasso=i
 const p=dgListas[i],n=dgListas.length,fim=i===n-1
 el('dgCorpo').innerHTML='<article class="dgCartao"><div class="spread"><small>Etapa '+(i+1)+' de '+n+'</small>'+(dg.fim?'<button type="button" class="textlink" id="dgSair">Voltar ao meu plano</button>':'')+'</div><progress max="'+n+'" value="'+(i+1)+'" aria-label="Andamento do diagnóstico"></progress><h1 tabindex="-1">'+esc(typeof p.titulo==='function'?p.titulo():p.titulo)+'</h1><form id="dgForm" novalidate>'+p.html()+'<p role="alert" class="dgErro" id="dgErro"></p><div class="dgAcoes">'+(i?'<button type="button" id="dgVoltar">Voltar</button>':'')+(p.cota?'<button type="button" id="dgPular">Prefiro não responder</button>':'')+'<button class="primary">'+(fim?'Ver meu plano':'Continuar')+'</button></div></form></article>'
 p.pronto?.()
 el('dgForm').addEventListener('input',()=>{el('dgErro').textContent=''})
 el('dgForm').onsubmit=async e=>{
  e.preventDefault()
  const erro=await p.ler()
  if(erro){el('dgErro').textContent=erro;return}
  dgSeguir()
 }
 if(i)el('dgVoltar').onclick=()=>dgAbrir(i-1)
 if(p.cota)el('dgPular').onclick=async()=>{try{await dgGravarCotas([])}catch{}dgSeguir()}
 if(el('dgSair'))el('dgSair').onclick=()=>diagnostico()
 window.scrollTo(0,0);el('dgCorpo').querySelector('h1').focus({preventScroll:true})
}
function dgSeguir(){
 const fim=dgPasso===dgListas.length-1
 dg.passo=fim?0:dgPasso+1
 provaDoDiagnostico(dg,dgPasso)
 if(fim){dg.fim=Date.now();delete dg.basico}
 const salvo=dgGravar()
 if(fim)dgResultado(salvo);else dgAbrir(dgPasso+1)
}
function dgResultado(salvo=true){
 if(dg.objetivo!=='concurso')vLang=dg.lingua
 const tops=dgPrioridades(),plano=dgPlano(),dicas=dgDicas(),cotas=dgCotas||[],concurso=dg.objetivo==='concurso'
 const meta={medicina:'Medicina',administracao:'Administração',outro:dg.curso,concurso:'Concurso'}[dg.objetivo]
 const cargo=concurso&&dgCargoAlvo(),alvos=concurso?(cargo?cargo.nome:''):dg.alvos.filter(x=>x!=='nao_sei').join(', ')
 const semana=tops.length?Array.from({length:dg.dias},(_,i)=>dg.dias>=4&&i===dg.dias-1?'Refazer as questões erradas da semana':tops[i%tops.length].nome):[]
 const notas=dg.notas.slice().sort((a,b)=>b.ano-a.ano),enem=dgUltimoEnem(),n1=x=>x.toLocaleString('pt-BR',{maximumFractionDigits:1})
 el('dgCorpo').innerHTML='<section class="dgTopo"><b class="tag">MEU DIAGNÓSTICO</b><h1 tabindex="-1">'+esc(meta)+'</h1><p>'+(alvos?esc(alvos)+' · ':'')+dgTempo(dg.minutos)+' por dia, '+dg.dias+(dg.dias===1?' dia':' dias')+' por semana</p>'+(tops.length?'<button class="bright" id="dgTreinar">Começar meu treino →</button>':'')+'</section>'+
 (salvo?'':'<p class="dgAviso" role="alert">Este navegador não deixou salvar suas respostas. O plano some ao fechar a página.</p>')+
 '<article class="dgCartao"><h2>Comece por aqui</h2>'+(tops.map((t,i)=>'<div class="dgPrior"><span class="dgNum">'+(i+1)+'</span><div><b>'+esc(t.nome)+'</b><small>'+esc(dgFrase(t.motivos))+(t.geral?' Como há poucas questões das provas que você marcou, o treino inclui outras.':'')+'</small></div><button data-top="'+i+'" aria-label="Treinar '+esc(t.nome)+'">Treinar</button></div>').join('')||'<p>Ainda não há questões em texto para este objetivo.</p>')+'</article>'+
 (dg.basico?'<article class="dgCartao"><h2>Deixe o plano mais preciso</h2><p>Conte suas dificuldades, seu jeito de estudar e as notas que já tem.</p><div class="dgAcoes"><button id="dgMais">Responder mais perguntas</button></div></article>':'')+
 '<div class="dgDuas"><article class="dgCartao"><h2>Seu dia de estudo</h2><ul><li><b>'+dgTempo(plano.questoes)+'</b> de questões e correção</li>'+(plano.teoria?'<li><b>'+dgTempo(plano.teoria)+'</b> de teoria e revisão</li>':'')+'<li>'+(dg.horarios?.length?'Seus horários: <b>'+esc(dgHorarios.filter(([h])=>dg.horarios.includes(h)).map(([,t])=>t[0].toLowerCase()+t.slice(1)).join('; '))+'</b></li><li>':'')+(plano.bloco<dg.minutos?'Blocos de <b>'+dgTempo(plano.bloco)+'</b>, com pausa entre eles':'Um bloco só, sem interrupção')+'</li><li>Meta de cerca de <b>'+plano.meta+' questões</b> por dia</li></ul><p class="dgDica">Estimativa com 4 minutos por questão, contando a correção. Ajuste conforme seu ritmo.</p><button id="dgMeta">Usar esta meta no site</button><p role="status" id="dgMetaAviso" class="dgDica"></p></article>'+
 '<article class="dgCartao"><h2>Sua semana</h2><ol class="dgSemana">'+semana.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol></article></div>'+
 (dicas.length?'<article class="dgCartao"><h2>Pelo seu jeito de estudar</h2><div class="dgDicas">'+dicas.map(([t,x])=>'<div><b>'+esc(t)+'</b><p>'+esc(x)+'</p></div>').join('')+'</div></article>':'')+
 (notas.length?'<article class="dgCartao"><h2>Suas notas</h2>'+notas.map(n=>'<div class="dgLinha"><b>'+esc(({enem:'Enem',fuvest:'FUVEST'}[n.tipo]||n.nome)+' '+n.ano)+'</b><span>'+(n.tipo==='enem'?[...Object.entries(dgEnem).map(([k,[t]])=>[k,t]),['redacao','Redação']].filter(([k])=>n[k]!=null).map(([k,t])=>t+' '+n1(n[k])).join(' · '):[n.acertos!=null?n.acertos+' de '+n.total+' acertos ('+Math.round(100*n.acertos/n.total)+'%)':'',n.nota!=null?'nota '+n1(n.nota):''].filter(Boolean).join(' · '))+'</span></div>').join('')+(enem?'<p class="dgDica">Para achar sua área mais fraca, comparamos cada nota com a média nacional do Enem 2024: '+Object.values(dgEnem).map(([t,m])=>t+' '+m).join(', ')+'.</p>':'')+'</article>':'')+
 (cotas.length?'<article class="dgCartao"><h2>Vagas reservadas</h2><p>Você informou que participa de cotas. As questões são as mesmas, mas a nota de corte pode ser outra. Confira no edital '+(concurso?'do concurso':'de cada vestibular')+' quais modalidades existem, os documentos pedidos e o prazo, e compare sua nota com o corte da sua modalidade.</p></article>':'')+
 '<div class="dgAcoes dgFim"><button id="dgMudar">Mudar minhas respostas</button>'+'<button id="dgCota">'+(cotas.length?'Mudar ou apagar a cota':'Informar cota')+'</button>'+'<button class="textlink" id="dgApagar">Apagar meu diagnóstico</button></div><p class="dgDica">'+(account&&cloudKey(dgChave)?'Suas respostas ficam na sua conta.':'Suas respostas ficam neste navegador.')+' O plano é uma sugestão de estudo, não uma previsão de aprovação nem uma avaliação psicológica.</p>'
 if(tops.length)el('dgTreinar').onclick=()=>dgTreino(tops,plano)
 for(const b of el('dgCorpo').querySelectorAll('[data-top]'))b.onclick=()=>dgTreino([tops[b.dataset.top]],plano)
 el('dgMeta').onclick=()=>{
  try{
   if(concurso){
    goals={goal:dg.minutos,reserve:0,minutes:plano.bloco}
    profileStore.setItem('arcosDailyPlan',JSON.stringify(goals))
   }else for(const a of dgAreas())vWrite({goals:{[a]:{n:plano.meta,time:Date.now()}}})
   el('dgMetaAviso').textContent=concurso?'Pronto. “Meu plano” agora usa '+dgTempo(dg.minutos)+' por dia.':'Pronto. Sua meta diária agora é de '+plano.meta+' questões e aparece em Desempenho.'
  }catch{el('dgMetaAviso').textContent='Não foi possível salvar a meta neste navegador.'}
 }
 el('dgMudar').onclick=()=>diagnostico(true)
 if(el('dgMais'))el('dgMais').onclick=()=>dgAbrir(dgPassos.findIndex(x=>x.rotina)+1)
 el('dgCota').onclick=()=>window.arcosCotas?arcosCotas.mudar():dgAbrir(dgLista().length-1)
 el('dgApagar').onclick=async()=>{
  if(!confirm('Apagar suas respostas, as notas cadastradas e a cota informada? Seu histórico de questões continua salvo.'))return
  try{profileStore.setItem(dgChave,'null');await dgGravarCotas(null)}catch{alert('Não foi possível apagar tudo. Tente de novo.');return}
  dg=null;dgInicio()
 }
 window.scrollTo(0,0);el('dgCorpo').querySelector('h1').focus({preventScroll:true})
}
function dgFrase(m){const t=m.length>1?m.slice(0,-1).join(', ')+' e '+m.at(-1):m[0];return t[0].toUpperCase()+t.slice(1)+'.'}
/* Alterna as matérias, com as ainda não respondidas primeiro e as erradas em seguida. */
function dgTreino(tops,plano){
 const total=Math.max(5,Math.min(20,plano.meta))
 if(dg.objetivo==='concurso'){
  const hist=readSaved('livre').q||{},ids=dgAlternar(tops.map(t=>dgOrdem(t.itens,i=>hist[i]?hist[i].streak===0?1:2:0)),i=>i,total)
  if(ids.length)start(6,ids)
  return
 }
 const area=tops[0].area
 vLang=dg.lingua;showExams(area);vRead()
 const itens=dgAlternar(tops.filter(t=>t.area===area).map(t=>dgOrdem(t.itens,q=>{const r=vCache[vKey(q)];return r?r.ok?2:1:0})),q=>q.id,total)
 vRound(itens,'Treino do meu diagnóstico')
}
function dgOrdem(itens,grau){return itens.map(q=>[grau(q),Math.random(),q]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2])}
function dgAlternar(filas,id,total){
 const out=[],visto=new Set()
 for(let i=0;out.length<total&&filas.some(f=>i<f.length);i++)for(const f of filas)if(i<f.length&&out.length<total&&!visto.has(id(f[i]))){visto.add(id(f[i]));out.push(f[i])}
 return out
}
/* Faixa que leva ao diagnóstico nas telas de entrada. */
function dgFaixa(visivel){
 const faixa=el('dgFaixa');faixa.hidden=!visivel
 if(!visivel)return
 const d=dgLer(),nome=d?.fim&&({medicina:'Medicina',administracao:'Administração',outro:d.curso,concurso:'Concurso'}[d.objetivo])
 faixa.innerHTML='<span><b>'+(d?.fim?'Meu diagnóstico':d?'Continue seu diagnóstico':'Descubra por onde começar')+'</b><small>'+(d?.fim?esc(nome)+' · '+dgTempo(d.minutos)+' por dia. Veja seu plano e treine.':d?'Suas respostas até aqui estão salvas.':'Conte seu objetivo, sua rotina e suas notas para receber um plano.')+'</small></span><span aria-hidden="true">→</span>'
}
