/* Qual questão vai para cada aluno. Primeiro as da prova que ele escolheu, depois as da mesma área, e só então as comuns a todos. */
/* Uma de cada prova por vez, para a mesma não se repetir em dias seguidos. */
const alternar=(lotes,ids,i)=>{
 const r=[],maior=Math.max(0,...ids.map(l=>lotes[l][i].length))
 for(let n=0;n<maior;n++)for(const l of ids)if(lotes[l][i][n]!=null)r.push(l+'-'+lotes[l][i][n])
 return r
}
/* lista: a prova escolhida (arcosProva) ou, sem ela, o objetivo do diagnóstico. */
export function perfil({provas},lista){
 const id={geral:'enem'}[lista]||lista
 if(Object.hasOwn(provas,id))return {lotes:provas[id].lotes,familia:provas[id].familia,enem:id==='enem'}
 if(['medicina','administracao'].includes(id))return {lotes:[],familia:id}
 if(/^(concurso|caderno-)/.test(id))return {lotes:[],familia:'concurso'}
 return {lotes:provas.enem.lotes,familia:'medicina',enem:true}
}
export function candidatas(listas,lista){
 const {lotes,familias}=listas,p=perfil(listas,lista),vestibular=['medicina','administracao'].includes(p.familia)
 return [...new Set([...alternar(lotes,p.lotes,1),...(p.familia==='concurso'?[]:alternar(lotes,familias[p.familia],1)),
  ...(vestibular?[]:[...alternar(lotes,p.lotes,2),...alternar(lotes,familias.concurso,2)])])]
}
