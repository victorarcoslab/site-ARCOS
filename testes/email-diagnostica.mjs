/* Testa a função do e-mail com serviços simulados. Nada é enviado. Uso: node testes/email-diagnostica.mjs [arquivo.html] */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {montar,responder,validar} from '../supabase/functions/resultado-diagnostica/responder.mjs'
const bom={id:'0b0c8a52-5a0e-4f0e-9d0e-2f8d7f4f8a11',prova:'FUVEST (USP)',assuntos:[{nome:'Química',certas:0,total:2,base:1204},{nome:'Biologia',certas:3,total:3,base:900},{nome:'História',certas:2,total:5,base:1}]}
const r=validar(bom);assert.equal(r.acertos,5);assert.equal(r.total,10)
for(const ruim of [null,{},{...bom,id:'x'},{...bom,prova:'veja https://golpe.example'},{...bom,prova:'a\nb'},{...bom,assuntos:[]},{...bom,assuntos:[{...bom.assuntos[0],certas:3}]},{...bom,assuntos:[{...bom.assuntos[0],nome:'<b>x</b>'}]},{...bom,assuntos:[...bom.assuntos,...bom.assuntos]}])assert.equal(validar(ruim),null)
const m=montar(r)
assert(m.html.includes('1.204 questões')&&m.html.includes('tem 1 questão sobre')&&m.text.includes('Química: 0 de 2 certas'))
assert(!/premium|39,90/i.test(m.html+m.text),'sem venda enquanto o Premium não existe')
assert(m.html.indexOf('Química')<m.html.indexOf('História'),'o assunto mais fraco vem primeiro')
assert(montar(r,true).html.includes('Premium'))
if(process.argv[2])fs.writeFileSync(process.argv[2],m.html)

const segredos={ENVIAR_RESULTADO:'sim',RESEND_API_KEY:'re_teste',EMAIL_REMETENTE:'Arcos Lab <teste@site.invalid>',SUPABASE_URL:'https://p.site.invalid',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_teste"}'}
const chamar=async({env={},corpo=bom,cab={authorization:'Bearer abc'},conta={id:'u1',email:'aluno@site.invalid',email_confirmed_at:'2026-12-28'},statusConta=200,reserva='liberado',resend=200,metodo='POST'}={})=>{
 const vistos=[],valores={...segredos,...env}
 const buscar=async(url,o={})=>{
  vistos.push([url,o])
  if(url.endsWith('/auth/v1/user'))return Response.json(conta,{status:statusConta})
  if(url.includes('/rpc/reservar'))return Response.json(reserva)
  if(url.includes('/rpc/desfazer'))return new Response(null,{status:204})
  if(url==='https://api.resend.com/emails')return Response.json({},{status:resend})
  throw Error('Endereço inesperado '+url)
 }
 const resposta=await responder(new Request('https://f.site.invalid',{method:metodo,headers:{origin:'https://arcoslab.com',...cab},...(metodo==='POST'?{body:JSON.stringify(corpo)}:{})}),n=>valores[n]??'',buscar)
 return {status:resposta.status,cab:resposta.headers,vistos,envios:vistos.filter(([u])=>u.includes('resend.com'))}
}
const erro=console.error;console.error=()=>{}
let x=await chamar();assert.equal(x.status,200);assert.equal(x.envios.length,1)
const enviado=JSON.parse(x.envios[0][1].body);assert.deepEqual(enviado.to,['aluno@site.invalid'])
assert(!x.vistos.some(([u,o])=>u.includes('resend.com')&&JSON.stringify(o).includes('sb_secret')),'chave do banco não sai do Supabase')
x=await chamar({corpo:{...bom,to:'outro@site.invalid',email:'outro@site.invalid'}});assert.deepEqual(JSON.parse(x.envios[0][1].body).to,['aluno@site.invalid'],'destino vem da conta')
for(const [caso,status] of [[{env:{ENVIAR_RESULTADO:''}},503],[{env:{RESEND_API_KEY:''}},503],[{env:{EMAIL_REMETENTE:''}},503],[{cab:{}},401],[{statusConta:401},401],[{conta:{id:'u1',email:'a@site.invalid'}},401],[{corpo:{}},400],[{reserva:'limite'},429],[{reserva:'repetido'},200],[{metodo:'OPTIONS'},204],[{metodo:'GET'},405]]){
 x=await chamar(caso);assert.equal(x.status,status,JSON.stringify(caso));assert.equal(x.envios.length,0,JSON.stringify(caso))
}
x=await chamar({resend:500});assert.equal(x.status,502);assert(x.vistos.some(([u])=>u.includes('desfazer')),'falha devolve a vaga do dia')
x=await chamar();assert.equal(x.cab.get('access-control-allow-origin'),'https://arcoslab.com')
x=await chamar({cab:{authorization:'Bearer abc',origin:'https://outro.invalid'}});assert.equal(x.cab.get('access-control-allow-origin'),null)
console.error=erro;console.log('E-mail do resultado OK, nada enviado')
