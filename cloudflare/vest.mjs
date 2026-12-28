// Exercise the exact parser embedded in the published document with layout fixtures.
import assert from 'node:assert/strict'
import fs from 'node:fs'
const html=fs.readFileSync('public/index.html','utf8')
const engine=html.slice(html.indexOf('function cleanQuestionText('),html.indexOf('const vDocs='))
const {vestLines,vestSplit,cleanQuestionText}=Function(engine+';return {vestLines,vestSplit,cleanQuestionText}')()
const w=(str,x,y)=>({str,width:str.length*4,height:10,transform:[10,0,0,10,x,840-y]})
const left=['{08}','Comando de teste','(A) uma','continuação','(B) duas','(C) três']
const right=['(D) quatro','(E) cinco','{09}','Outra questão']
const lines=vestLines([...left.map((s,i)=>w(s,35,70+i*15)),...right.map((s,i)=>w(s,315,70+i*15))],600,840,4,0)
const q=vestSplit(lines,8,5,4)
assert.deepEqual(q.blocks.map(b=>b.text),['uma continuação','duas','três','quatro','cinco'])
assert.equal(q.prompt[0].s,'Comando de teste')
const four=vestLines(['QUESTÃO 01','Texto','a) alfa','b) beta','c) gama','d) delta','QUESTÃO 02'].map((s,i)=>w(s,40,60+i*18)),600,840,5,4)
assert.equal(vestSplit(four,1,4,5).blocks[3].text,'delta')
const enem=vestLines(['Quest ão 91','A pergunta','A linha 1','B linha 2','C linha 3','D linha 4','E linha 5','Questão 92'].map((s,i)=>w(s,40,60+i*18)),600,840,2,7)
assert.equal(vestSplit(enem,91,5,2).blocks.length,5)
assert(!vestSplit(enem,99,5,2))
assert(html.includes("copy.innerHTML=vTextLines(data.prompt)"))
assert(!html.includes('Ver PDF aqui'))
assert(html.includes('b.dataset.choice===answer')&&html.includes('vBookStart('))
console.log('Questões nativas OK: colunas, continuação, quatro e cinco alternativas, idioma e limites')

const jump=html.slice(html.indexOf('function vJump('),html.indexOf('// Coordinates in PDF points.'))
const session={l:{id:'provas'},items:[1,2,3,4,5,6,7,8,9,10],at:0,graded:false}
Function('vSession','vQuestion',jump+';vJump(7)')(session,()=>{})
assert.deepEqual(session.items,[8,9,10,1,2,3,4,5,6,7])

for(const tail of [' #####','#####',' # # # # #','']){
 const fixture=vestLines(['{12}','Comando','(A) A','(B) B','(C) C','(D) D','(E) C# e #tema.'+tail,'#####','Outro conteúdo','{13}'].map((s,i)=>w(s,35,70+i*15)),600,840,5,0)
 assert.equal(vestSplit(fixture,12,5,5).blocks[4].text,'C# e #tema.')
}
assert.equal(vestSplit(four.map(r=>r.s==='d) delta'?{...r,s:'d) delta #####'}:r),1,4,5).blocks[3].text,'delta')
console.log('Separadores de fim de questão OK')

for(const hash of ['#####','###','＃＃＃','# # # # #','#\u200b#\u200b#']){
 for(const size of [4,5]){
  const choices=Array.from('ABCDE'.slice(0,size),letter=>'('+letter+') Opção '+letter+hash)
  const lines=vestLines(['{08}',hash+' Comando '+hash,hash,...choices,hash,'{09}'].map((s,i)=>w(s,35,70+i*15)),600,840,4,0)
  const item=vestSplit(lines,8,size,4)
  assert.equal(item.prompt[0].s,'Comando')
  assert.deepEqual(item.blocks.map(b=>b.text),Array.from('ABCDE'.slice(0,size),letter=>'Opção '+letter))
 }
}
assert.equal(cleanQuestionText('C# e #tema. #####'),'C# e #tema.')
console.log('Limpeza de enunciados e de todas as alternativas OK')

assert(html.includes('return cleanQuestionText(text)'))

const model=html.slice(html.indexOf('function combineVest('),html.indexOf('let betaClock='))
const merge=html.slice(html.indexOf('function mergeHistory('),html.indexOf('function mergeCloud('))
const {combineVest,mergeHistory}=Function(model+merge+';return {combineVest,mergeHistory}')()
const e1={area:'medicina',time:123,id:'0-8',lang:'respostas',pick:'D',ok:1}
const e2={...e1,time:124,area:'administracao',ok:0,pick:'B'}
const input={events:[e1],goals:{medicina:{time:99,n:25}}}
const other={events:[e2,e1],goals:{medicina:{time:88,n:10}}}
const db1={q:{},log:[{i:'test',time:1,v:0,choice:'B'}],days:{},vest:input}
const db2={q:{},log:[],days:{},vest:other}
const merged=JSON.parse(mergeHistory(JSON.stringify(db1),JSON.stringify(db2)))
assert.deepEqual(merged.vest.events,[e1,e2])
assert.equal(merged.vest.goals.medicina.n,25)
assert.equal(merged.q.test.a,1)
assert.equal(combineVest(merged.vest,merged.vest).events.length,2)
assert.equal(combineVest({events:[{...e1,id:'<script>'}]}).events.length,0)
console.log('Histórico de três áreas, metas, duplicatas e conflitos OK')

const notes=JSON.parse(html.split('const vEditorial=')[1].split('\n')[0])
const catalog=JSON.parse(html.split('const examLists=')[1].split('\n')[0]).medicina
for(const [id,[letter,,rows]] of Object.entries(notes)){
 const [i,n]=id.split('-').map(Number)
 assert.equal(catalog[i].respostas[n-(catalog[i].inicio||1)],letter)
 assert.equal(rows.length,5)
 assert(rows.every(s=>typeof s==='string'&&s.trim().length>15))
}
console.log(Object.keys(notes).length+' questões de vestibular com comentários validados contra o gabarito')
