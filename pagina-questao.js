/* Página própria da questão: o aluno responde e vê o gabarito e a explicação de cada alternativa. */
(function(){
'use strict'
const artigo=document.querySelector('.qNativa'),form=artigo.querySelector('.qForm'),resultado=artigo.querySelector('.qResultado'),certa=artigo.dataset.resposta
/* Selecionar um trecho com o mouse não marca a alternativa. */
form.addEventListener('click',e=>{const r=e.target.closest('label'),s=getSelection();if(r&&e.target.type!=='radio'&&!s.isCollapsed&&s.containsNode(r,true))e.preventDefault()})
form.addEventListener('change',()=>{form.querySelector('.falta').textContent=''})
form.addEventListener('submit',e=>{
 e.preventDefault()
 const letra=form.querySelector('input:checked')?.value
 if(!letra){form.querySelector('.falta').textContent='Escolha uma alternativa para responder.';return}
 form.querySelector('fieldset').disabled=true;form.querySelector('.qEnviar').remove()
 for(const cartao of form.querySelectorAll('.qOpcao')){
  const l=cartao.dataset.letra,boa=l===certa,minha=l===letra
  cartao.classList.toggle('certa',boa);cartao.classList.toggle('errada',minha&&!boa)
  if(!boa&&!minha)continue
  const selo=document.createElement('p');selo.className='qSelo'
  selo.textContent=boa&&minha?'✓ Sua resposta · Gabarito da banca':boa?'✓ Gabarito da banca':'✕ Sua resposta'
  cartao.querySelector('label').after(selo)
 }
 artigo.classList.add('respondida');resultado.hidden=false
 resultado.querySelector('h2').textContent=letra===certa?'Você acertou':'Não foi desta vez'
 form.before(resultado);resultado.focus({preventScroll:true})
 resultado.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})
})
})()
