const fs=require('node:fs')
fs.mkdirSync('public',{recursive:true})
const {erros,prontas,cat}=require('./ferramentas/validar.cjs').validar()
const simulados=require('./ferramentas/simulados.cjs').validarSimulados()
if(simulados.erros.length)throw Error('Simulados inválidos:\n'+simulados.erros.join('\n'))
if(simulados.restam<5)console.warn('Faltam sábados no simulado: rode node ferramentas/simulados.cjs')
if(erros.length)throw Error('Questões inválidas:\n'+erros.join('\n'))
fs.rmSync('public/questoes',{recursive:true,force:true})
for(const name of fs.readdirSync('.')){
 if(/^(?:index\.html|leitor\.html|ativar\.html|sair-dos-emails\.html|CNAME|_redirects|_headers|questao\.js|premium\.js|parceiros\.js|diagnostico\.js|gratis\.js|prova\.js|simulado\.js|simulado|pessoal\.js|provas-[a-z]+\.js|extrator\.js|questoes|(?:acervo|resolucoes)-[a-f0-9]+\.js|marcenaria|cc-arq-office|dicadavizinha|gunner-numbers-uploader|naokius|paraguay-house|presidente-prudente-house|ugc|white-house-apartment)$/.test(name))
   fs.cpSync(name,'public/'+name,{recursive:true})
}
const explicacoes=require('./ferramentas/comentarios.cjs').juntar('public/questoes',cat)
if(explicacoes.erros.length)throw Error('Explicações inválidas:\n'+explicacoes.erros.join('\n'))
fs.writeFileSync('public/questoes/indice.json',JSON.stringify({versao:1,lotes:prontas}))
// Public settings of the account service. Never put a secret key here: this file reaches the browser.
const cloud={
 url:process.env.ARCOS_NUVEM_URL??'https://hkssyakotthdpwzldkyf.supabase.co',
 key:process.env.ARCOS_NUVEM_CHAVE??'sb_publishable_cluZ0bqYryIc5vRTPClYHw_XxTP9zcd',
 captcha:process.env.ARCOS_TURNSTILE??'0x4AAAAAAHJ4Om8cWh_FXx8f'
}
if(cloud.url.startsWith('https:')&&!cloud.captcha)throw Error('Falta a chave de site do Turnstile. O cadastro não vai ao ar sem a verificação contra robôs.')
if(/^sb_secret_/.test(cloud.key)||cloud.key.split('.').length===3&&JSON.parse(Buffer.from(cloud.key.split('.')[1],'base64url')).role!=='anon')throw Error('ARCOS_NUVEM_CHAVE precisa ser a chave pública do Supabase.')
if(cloud.url&&!/^https:\/\/[a-z0-9]+\.supabase\.co$|^http:\/\/localhost:\d+$/.test(cloud.url))throw Error('ARCOS_NUVEM_URL inválida.')
require('esbuild').buildSync({entryPoints:['nuvem.js'],bundle:true,minify:true,platform:'browser',format:'iife',target:['es2022'],outfile:'public/nuvem.js',
 define:{ARCOS_NUVEM_URL:JSON.stringify(cloud.url),ARCOS_NUVEM_CHAVE:JSON.stringify(cloud.key),ARCOS_TURNSTILE:JSON.stringify(cloud.captcha)}})

const html=fs.readFileSync('public/index.html','utf8')
for(const [,src] of html.matchAll(/<script src="\/([^"]+)"/g))fs.accessSync('public/'+src)


require('esbuild').buildSync({entryPoints:['confirmacao.js'],bundle:true,minify:true,platform:'browser',format:'esm',target:['es2022'],outfile:'public/confirmacao.js'})
