(function(){
  var C = window.ARCOS || {};
  var topo = document.getElementById('topo');
  if (topo) {
    var f = function(){ topo.classList.toggle('rolou', window.scrollY > 8); };
    window.addEventListener('scroll', f, {passive:true}); f();
  }
  document.querySelectorAll('[data-whatsapp]').forEach(function(a){
    if (C.whatsapp) a.href = 'https://wa.me/' + C.whatsapp; else a.style.display = 'none';
  });
  if (!C.lancamentoAtivo) document.querySelectorAll('[data-lancamento]').forEach(function(e){ e.remove(); });
  document.querySelectorAll('[data-ano]').forEach(function(e){ e.textContent = new Date().getFullYear(); });
  var els = document.querySelectorAll('.surge');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); } });
    }, {rootMargin:'0px 0px -6% 0px'});
    els.forEach(function(e){ io.observe(e); });
  } else els.forEach(function(e){ e.classList.add('visivel'); });
})();
