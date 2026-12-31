const fs=require('node:fs')
fs.mkdirSync('public',{recursive:true})
const {erros,prontas,cat}=require('./ferramentas/validar.cjs').validar()
const simulados=require('./ferramentas/simulados.cjs').validarSimulados()
if(simulados.erros.length)throw Error('Simulados inválidos:\n'+simulados.erros.join('\n'))
if(simulados.restam<5)console.warn('Faltam sábados no simulado: rode node ferramentas/simulados.cjs')
if(erros.length)throw Error('Questões inválidas:\n'+erros.join('\n'))
fs.rmSync('public/questoes',{recursive:true,force:true})
for(const name of fs.readdirSync('.')){
 if(/^(?:index\.html|leitor\.html|ativar\.html|sair-dos-emails\.html|CNAME|_redirects|_headers|questao\.js|diagnostico\.js|gratis\.js|prova\.js|simulado\.js|simulado|pessoal\.js|provas-[a-z]+\.js|extrator\.js|questoes|(?:acervo|resolucoes)-[a-f0-9]+\.js|marcenaria|cc-arq-office|dicadavizinha|gunner-numbers-uploader|naokius|paraguay-house|presidente-prudente-house|ugc|white-house-apartment)$/.test(name))
   fs.cpSync(name,'public/'+name,{recursive:true})
}
const explicacoes=require('./ferramentas/comentarios.cjs').juntar('public/questoes',cat)
if(explicacoes.erros.length)throw Error('Explicações inválidas:\n'+explicacoes.erros.join('\n'))
fs.writeFileSync('public/questoes/indice.json',JSON.stringify({versao:1,lotes:prontas}))
const html=fs.readFileSync('public/index.html','utf8')
for(const [,src] of html.matchAll(/<script src="\/([^"]+)"/g))fs.accessSync('public/'+src)


require('esbuild').buildSync({entryPoints:['confirmacao.js'],bundle:true,minify:true,platform:'browser',format:'esm',target:['es2022'],outfile:'public/confirmacao.js'})
