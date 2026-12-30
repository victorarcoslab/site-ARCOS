/* Ranking semanal do simulado de sábado. FORA DO SITE: não está em publicar.cjs nem em index.html. Ver LEIAME.md.
   simulado.js chama estes três pontos quando este arquivo existe na página. Sem conta conectada, nada acontece. */
window.ArcosRanking=(()=>{
 const chama=(funcao,corpo)=>window.arcosNuvem?.ready?arcosNuvem.call('simulado',{funcao,corpo}):Promise.reject(Error())
 const pedidos={}
 return {
  iniciar(semana,prova){pedidos[semana+'|'+prova]=chama('iniciar_simulado',{p_semana:semana,p_prova:prova}).catch(()=>{})},
  entregar(semana,prova,respostas){
   const k=semana+'|'+prova
   pedidos[k]=Promise.resolve(pedidos[k]).then(()=>chama('entregar_simulado',{p_semana:semana,p_prova:prova,p_respostas:respostas})).catch(()=>{})
  },
  async mostrar(alvo,semana,prova){
   await pedidos[semana+'|'+prova]
   const r=await chama('ranking_simulado',{p_semana:semana,p_prova:prova}).catch(()=>null)
   if(!r?.aberto||!r.eu||!alvo.isConnected)return
   alvo.innerHTML='<section class="smCartao"><h2>Ranking da semana</h2><h3>Você está em '+r.eu+'º entre '+r.total+(r.total===1?' aluno':' alunos')+'</h3>'+(r.parcial?'<p>Ainda pode mudar: outras pessoas podem estar fazendo o simulado de hoje.</p>':'')+
   '<table class="smTab"><thead><tr><th>Apelido</th><th>Posição</th></tr></thead><tbody>'+r.lista.map(x=>'<tr><th scope="row">'+esc(x.apelido)+(x.eu?' (você)':'')+'</th><td data-t="Posição">'+x.lugar+'º</td></tr>').join('')+'</tbody></table>'+
   '<p class="smLeve">Os 10 primeiros, por número de acertos. Empate divide a posição. Só conta o simulado feito no sábado, dentro do tempo.</p></section>'
  }
 }
})()
