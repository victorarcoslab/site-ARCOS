/* Escreve o SQL que leva os simulados e gabaritos para o banco do ranking. Não é publicado nem executado pela montagem.
   Uso: node ranking/carga.cjs > carga.sql
   Semana que já começou não muda, para não corrigir duas pessoas com gabaritos diferentes. */
const fs=require('node:fs'),path=require('node:path')
const {catalogo,raiz}=require('../ferramentas/catalogo.cjs')
const dados=JSON.parse(fs.readFileSync(path.join(raiz,'simulado','semanas.json'),'utf8')),lotes=catalogo().lotes
const texto=v=>"'"+String(v).replace(/'/g,"''")+"'"
const linhas=Object.entries(dados.semanas).flatMap(([semana,provas])=>Object.entries(provas).map(([prova,grupos])=>{
 const gabarito=Object.fromEntries(grupos.flatMap(([,ids])=>ids).map(id=>{
  const [,lote,n]=id.match(/^(.+)-(\d+)$/),q=(lotes[lote]||lotes['v'+lote])?.questoes[n],letra=q?.resposta
  if(!/^[A-E]$/.test(letra||''))throw Error('Sem gabarito: '+semana+' '+prova+' '+id)
  return [id,letra]
 }))
 return '('+[texto(semana),texto(prova),dados.provas[prova].minutos,texto(JSON.stringify(gabarito))].join(',')+')'
}))
console.log("INSERT INTO arcos_ranking.simulados (semana,prova,minutos,gabarito) VALUES\n"+linhas.join(',\n')+"\nON CONFLICT (semana,prova) DO UPDATE SET minutos=excluded.minutos,gabarito=excluded.gabarito\nWHERE arcos_ranking.simulados.semana>(now() AT TIME ZONE 'America/Sao_Paulo')::date;")
