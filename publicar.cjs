const fs=require('node:fs')
fs.mkdirSync('public',{recursive:true})
for(const name of fs.readdirSync('.')){
 if(/^(?:index\.html|leitor\.html|ativar\.html|CNAME|_redirects|_headers|(?:acervo|resolucoes)-[a-f0-9]+\.js|marcenaria|cc-arq-office|dicadavizinha|gunner-numbers-uploader|naokius|paraguay-house|presidente-prudente-house|ugc|white-house-apartment)$/.test(name))
   fs.cpSync(name,'public/'+name,{recursive:true})
}
const html=fs.readFileSync('public/index.html','utf8')
for(const [,src] of html.matchAll(/<script src="\/([^"]+)"/g))fs.accessSync('public/'+src)


require('esbuild').buildSync({entryPoints:['confirmacao.js'],bundle:true,minify:true,platform:'browser',format:'esm',target:['es2022'],outfile:'public/confirmacao.js'})

