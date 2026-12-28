import fs from 'node:fs'
import * as pdf from 'pdfjs-dist/legacy/build/pdf.mjs'
const papers=JSON.parse(fs.readFileSync('index.html','utf8').split('const examLists=')[1].split('\n')[0]).medicina
const tasks=papers.map(async(p,i)=>{
 if(!p.respostas)return
 try{
 const r=await fetch(i===0?'https://www.fuvest.br/arquivos/vestibular/fuvest2027-fase1-V1.pdf':p.prova,{signal:AbortSignal.timeout(28000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 const data=new Uint8Array(await r.arrayBuffer())
 console.log('ORIGEM',i,r.headers.get('content-type'),data.length,Array.from(data.slice(0,6)).join('-'))
 const d=await pdf.getDocument({data,isEvalSupported:false,verbosity:0}).promise
 const page=await d.getPage([4,4,4,4,3,3,6,4][i]||4), v=page.getViewport({scale:1}),items=(await page.getTextContent()).items.filter(x=>x.str.trim())
 const parts=items.filter((x,j)=>j<6||/^(?:QUEST[AÃ]O|[0-9]{1,3}$|\(?[A-E]\)?$|\([A-E]\))/i.test(x.str.trim())).map(x=>[x.str.trim().slice(0,10),Math.round(x.transform[4]),Math.round(v.height-x.transform[5]),Math.round(x.height)].join(':'))
 console.log('FOLHA',i,d.numPages,Math.round(v.width),Math.round(v.height),parts.slice(0,25).join('|'))
 await d.destroy()
 }catch(e){console.log('FOLHA',i,e.message.slice(0,80))}
})
await Promise.all(tasks)