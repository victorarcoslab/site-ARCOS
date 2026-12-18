(function(){
  var C = window.ARCOS || {};
  var form = document.getElementById('form');
  var passos = [].slice.call(document.querySelectorAll('.passo'));
  var etapas = [].slice.call(document.querySelectorAll('#etapas li'));
  var btnAv = document.getElementById('avancar');
  var btnVo = document.getElementById('voltar');
  var aviso = document.getElementById('aviso');
  var CHAVE = 'arcoslab-briefing-v1';
  var atual = 0, maxAtingido = 0;
  var arquivos = {};            // id do upload -> [{file, legenda}]
  var MAX_IMG = 20 * 1024 * 1024, MAX_VID = 300 * 1024 * 1024;
  var brl = function(n){ return 'R$ ' + Math.round(n).toLocaleString('pt-BR'); };

  /* ---------- uploads ---------- */
  var seqUp = 0;
  function montarUpload(el){
    var id = el.dataset.upload;
    var rep = el.closest('.rep');
    if (rep) id += '_' + (rep.dataset.id);
    el.dataset.uid = id;
    arquivos[id] = arquivos[id] || [];
    var max = +el.dataset.max || 1, min = +el.dataset.min || 0;
    var accept = el.dataset.accept || 'image/*';
    var ehVideo = accept.indexOf('video') === 0;
    var w = document.createElement('div');
    w.innerHTML =
      '<label class="zona"><b>' + (ehVideo ? 'Enviar vídeo' : (max > 1 ? 'Enviar arquivos' : 'Enviar foto')) + '</b>' +
      '<small>' + (ehVideo ? 'Toque para escolher ou arraste aqui · até 300 MB' : 'Toque para escolher ou arraste aqui · ' + (min ? 'mín. ' + min + ', ' : '') + 'máx. ' + max) + '</small>' +
      '<input type="file" accept="' + accept + '"' + (max > 1 ? ' multiple' : '') + '></label>' +
      '<div class="miniaturas"></div><p class="contador"></p>';
    var ref = el.querySelector('.ajuda') || el.querySelector('.q');
    if (ref) ref.after(w); else el.prepend(w);
    var input = w.querySelector('input'), zona = w.querySelector('.zona');
    input.addEventListener('change', function(){ adicionar(el, input.files); input.value = ''; });
    ['dragenter','dragover'].forEach(function(t){ zona.addEventListener(t, function(e){ e.preventDefault(); zona.classList.add('sobre'); }); });
    ['dragleave','drop'].forEach(function(t){ zona.addEventListener(t, function(e){ e.preventDefault(); zona.classList.remove('sobre'); }); });
    zona.addEventListener('drop', function(e){ adicionar(el, e.dataTransfer.files); });
    desenhar(el);
  }
  function adicionar(el, files){
    var id = el.dataset.uid, lista = arquivos[id], max = +el.dataset.max || 1, msg = '';
    [].slice.call(files).forEach(function(f){
      var lim = f.type.indexOf('video') === 0 ? MAX_VID : MAX_IMG;
      if (f.size > lim) { msg = '“' + f.name + '” é grande demais.'; return; }
      if (max === 1) lista.length = 0;
      if (lista.length >= max) { msg = 'Máximo de ' + max + ' arquivo' + (max > 1 ? 's' : '') + '.'; return; }
      lista.push({file: f, legenda: ''});
    });
    desenhar(el, msg);
    limparErro(el.closest('.campo'));
  }
  function desenhar(el, msg){
    var id = el.dataset.uid, lista = arquivos[id], box = el.querySelector('.miniaturas');
    box.innerHTML = '';
    lista.forEach(function(item, i){
      var d = document.createElement('div'); d.className = 'mini';
      var ehImg = item.file.type.indexOf('image') === 0;
      if (ehImg && !item.url) item.url = URL.createObjectURL(item.file);
      d.innerHTML = '<div class="img"' + (ehImg ? ' style="background-image:url(' + item.url + ')"' : '') + '>' + (ehImg ? '' : item.file.name) + '</div>' +
        '<button type="button" aria-label="Remover">×</button>';
      if (el.dataset.legenda) {
        var inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = el.dataset.legenda; inp.value = item.legenda;
        inp.addEventListener('input', function(){ item.legenda = inp.value; inp.classList.remove('invalido'); });
        d.appendChild(inp);
      }
      d.querySelector('button').addEventListener('click', function(){ lista.splice(i, 1); desenhar(el); });
      box.appendChild(d);
    });
    var max = +el.dataset.max || 1, min = +el.dataset.min || 0;
    el.querySelector('.contador').textContent = (msg ? msg + ' ' : '') + (lista.length ? lista.length + ' de ' + max + (min ? ' (mínimo ' + min + ')' : '') : '');
  }

  /* ---------- blocos repetíveis ---------- */
  var seqRep = 0;
  function addRep(nome, silencioso){
    var cont = document.querySelector('[data-rep="' + nome + '"]');
    var tpl = document.getElementById('tpl-' + nome);
    var bloco = tpl.content.firstElementChild.cloneNode(true);
    bloco.dataset.id = ++seqRep;
    cont.appendChild(bloco);
    bloco.querySelector('.remover').addEventListener('click', function(){
      var min = +cont.dataset.min || 0;
      if (cont.children.length <= Math.max(min, 1)) return;
      bloco.remove(); numerar(cont); salvar();
    });
    bloco.querySelectorAll('[data-upload]').forEach(montarUpload);
    numerar(cont);
    if (!silencioso) { var f = bloco.querySelector('input,select'); if (f) f.focus(); }
    return bloco;
  }
  function numerar(cont){
    [].slice.call(cont.children).forEach(function(b, i){
      var l = b.querySelector('[data-letra]'); if (l) l.textContent = String.fromCharCode(65 + i);
      var n = b.querySelector('[data-num]'); if (n) n.textContent = i + 1;
    });
  }
  document.querySelectorAll('[data-add]').forEach(function(b){ b.addEventListener('click', function(){ addRep(b.dataset.add); salvar(); }); });

  /* ---------- condicionais ---------- */
  function condicoes(){
    document.querySelectorAll('.cond[data-se]').forEach(function(c){
      var p = c.dataset.se.split('='), nome = p[0], vals = p[1].split('|');
      var on = [].slice.call(form.querySelectorAll('[name="' + nome + '"]:checked')).some(function(i){ return vals.indexOf(i.value) > -1; });
      c.hidden = !on;
    });
  }

  /* ---------- máscaras ---------- */
  form.addEventListener('input', function(e){
    var t = e.target;
    if (t.hasAttribute('data-moeda')) {
      var d = t.value.replace(/\D/g, '').slice(0, 9);
      t.value = d ? (+d).toLocaleString('pt-BR') : '';
    }
    if (t.hasAttribute('data-tel')) {
      var n = t.value.replace(/\D/g, '').slice(0, 11), s = n;
      if (n.length > 2) s = '(' + n.slice(0,2) + ') ' + n.slice(2);
      if (n.length > 7) s = '(' + n.slice(0,2) + ') ' + n.slice(2, n.length - 4) + '-' + n.slice(n.length - 4);
      t.value = s;
    }
    if (t.name === 'eletronicos' && t.value === 'Nenhum' && t.checked) form.querySelectorAll('[name=eletronicos]').forEach(function(x){ if (x !== t) x.checked = false; });
    if (t.name === 'eletronicos' && t.value !== 'Nenhum' && t.checked) form.querySelector('[name=eletronicos][value=Nenhum]').checked = false;
    if (t.name === 'moveis_ficam' && t.value === 'Sim') { var c = document.querySelector('[data-rep=movel]'); if (!c.children.length) addRep('movel', true); }
    condicoes(); preco(); limparErro(t.closest('.campo')); salvar();
  });

  /* ---------- preço ---------- */
  function calcular(){
    var area = parseFloat(String(form.area_m2.value).replace(',', '.')) || 0;
    var base = C.lancamentoAtivo ? C.precoLancamento : C.precoBase;
    var exc = Math.max(0, Math.ceil(area - C.m2Incluidos));
    return {area: area, base: base, exc: exc, valorExc: exc * C.precoM2Excedente, total: base + exc * C.precoM2Excedente};
  }
  function preco(){
    var p = calcular(), el = document.getElementById('preco-vivo');
    if (!p.area) { el.innerHTML = ''; return; }
    el.innerHTML = 'Valor da consultoria: <b>' + brl(p.total) + '</b>' +
      (p.exc ? ' (' + brl(p.base) + ' até ' + C.m2Incluidos + ' m² + ' + p.exc + ' m² excedentes × ' + brl(C.precoM2Excedente) + ')' : '') +
      (C.lancamentoAtivo ? '. Condição de lançamento aplicada.' : '.');
  }

  /* ---------- validação ---------- */
  function oculto(el){ return !!el.closest('.cond[hidden]'); }
  function limparErro(campo){ if (campo) campo.classList.remove('erro'); }
  function numMoeda(v){ return +String(v).replace(/\D/g, '') || 0; }
  function validaCampo(campo){
    var ok = true;
    campo.querySelectorAll('[required]').forEach(function(el){
      if (oculto(el)) return;
      if (el.type === 'radio') { if (!form.querySelector('[name="' + el.name + '"]:checked')) ok = false; return; }
      if (el.type === 'checkbox') { if (!el.checked) ok = false; return; }
      var v = el.value.trim();
      var bom = v !== '' && el.checkValidity();
      if (el.hasAttribute('data-tel')) bom = v.replace(/\D/g, '').length >= 10;
      if (el.hasAttribute('data-moeda')) bom = numMoeda(v) > 0;
      el.classList.toggle('invalido', !bom && el.closest('.rep'));
      if (!bom) ok = false;
    });
    if (campo.dataset.minCheck && !form.querySelector('[name="' + campo.dataset.minCheck + '"]:checked')) ok = false;
    var ups = [].slice.call(campo.querySelectorAll('[data-upload]'));
    if (campo.matches('[data-upload]')) ups.unshift(campo);
    ups.forEach(function(up){
      if (oculto(up)) return;
      var l = arquivos[up.dataset.uid] || [], min = +up.dataset.min || 0, max = +up.dataset.max || 1;
      if (l.length < min || l.length > max) ok = false;
      if (up.dataset.legenda) up.querySelectorAll('.mini input').forEach(function(i){ if (!i.value.trim()) { i.classList.add('invalido'); ok = false; } });
    });
    campo.querySelectorAll('[data-rep]').forEach(function(r){ if (!oculto(r) && r.children.length < (+r.dataset.min || 0)) ok = false; });
    if (campo.querySelector('#orc2') && numMoeda(form.orcamento_teto.value) < numMoeda(form.orcamento_ideal.value)) ok = false;
    campo.classList.toggle('erro', !ok);
    return ok;
  }
  function validaPasso(i){
    var erros = 0, primeiro = null;
    passos[i].querySelectorAll('.campo').forEach(function(c){ if (!validaCampo(c)) { erros++; primeiro = primeiro || c; } });
    if (erros) {
      aviso.textContent = erros === 1 ? 'Falta 1 resposta nesta etapa. Ela está marcada acima.' : 'Faltam ' + erros + ' respostas nesta etapa. Elas estão marcadas acima.';
      aviso.classList.add('ver');
      primeiro.scrollIntoView({behavior: 'smooth', block: 'center'});
    } else aviso.classList.remove('ver');
    return !erros;
  }

  /* ---------- navegação ---------- */
  function ir(i){
    atual = i; maxAtingido = Math.max(maxAtingido, i);
    passos.forEach(function(p, k){ p.classList.toggle('ativo', k === i); });
    etapas.forEach(function(e, k){ e.classList.toggle('atual', k === i); e.classList.toggle('feita', k < maxAtingido || (k <= maxAtingido && k !== i)); });
    document.getElementById('barra').style.width = (i / (passos.length - 1) * 100) + '%';
    btnVo.style.visibility = i ? 'visible' : 'hidden';
    btnAv.innerHTML = i === passos.length - 1 ? 'Ir para o pagamento <span class="seta">→</span>' : 'Continuar <span class="seta">→</span>';
    aviso.classList.remove('ver');
    if (i === passos.length - 1) revisao();
    window.scrollTo({top: form.offsetTop - 90, behavior: 'smooth'});
  }
  btnAv.addEventListener('click', function(){
    if (!validaPasso(atual)) return;
    if (atual < passos.length - 1) ir(atual + 1); else enviar();
  });
  btnVo.addEventListener('click', function(){ if (atual) ir(atual - 1); });
  etapas.forEach(function(e, k){ e.addEventListener('click', function(){
    if (k > maxAtingido || k === atual) return;
    if (k > atual) { for (var j = atual; j < k; j++) if (!validaPasso(j)) { ir(j); return; } }
    ir(k);
  }); });

  /* ---------- revisão ---------- */
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function valoresCampo(c){
    var out = [];
    c.querySelectorAll('input,select,textarea').forEach(function(el){
      if (oculto(el) || el.type === 'file' || el.closest('.mini')) return;
      if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
      if (el.closest('.rep')) return;
      var v = el.type === 'checkbox' && el.value === 'sim' ? 'sim' : el.value.trim();
      if (v) out.push(v);
    });
    c.querySelectorAll('[data-rep]').forEach(function(r){
      if (oculto(r)) return;
      [].slice.call(r.children).forEach(function(b){
        var t = b.querySelector('.rep-tit').textContent.trim(), vs = [];
        b.querySelectorAll('input:not([type=file]),select').forEach(function(x){ if (!x.closest('.mini') && x.value) vs.push(x.value + (x.closest('.unid') ? ' ' + x.closest('.unid').dataset.u : '')); });
        out.push(t + ': ' + vs.join(' · '));
      });
    });
    var ups = [].slice.call(c.querySelectorAll('[data-upload]'));
    if (c.matches('[data-upload]')) ups.unshift(c);
    ups.forEach(function(up){
      if (oculto(up)) return;
      var n = (arquivos[up.dataset.uid] || []).length;
      if (n && !up.closest('.rep')) out.push(n + ' arquivo' + (n > 1 ? 's' : ''));
    });
    return out.join('\n');
  }
  function revisao(){
    var p = calcular();
    document.getElementById('resumo-preco').innerHTML =
      '<p class="rotulo">Consultoria arcos lab · ' + esc(form.querySelector('[name=comodo]:checked') ? form.querySelector('[name=comodo]:checked').value : '') + '</p>' +
      '<p class="total">' + brl(p.total) + '</p><ul>' +
      '<li><span>Ambiente até ' + C.m2Incluidos + ' m²' + (C.lancamentoAtivo ? ' (condição de lançamento)' : '') + '</span><span>' + brl(p.base) + '</span></li>' +
      (p.exc ? '<li><span>' + p.exc + ' m² excedentes × ' + brl(C.precoM2Excedente) + '</span><span>' + brl(p.valorExc) + '</span></li>' : '') +
      '<li><span>Pagamento</span><span>100% na contratação</span></li></ul>';
    var h = '';
    passos.slice(0, -1).forEach(function(ps, i){
      h += '<h3>' + esc(etapas[i].textContent.replace(/^\d+/, '').replace('✓', '').trim()) + '</h3><dl>';
      ps.querySelectorAll('.campo').forEach(function(c){
        var t = c.querySelector('label:not(.check):not(.sub-label), .q'), tit = t ? t.textContent : '';
        if (!tit) tit = [].map.call(c.querySelectorAll('.sub-label'), function(x){ return x.textContent; }).join(' / ');
        if (c.querySelector('.check')) tit = 'Medidas conferidas';
        var v = valoresCampo(c);
        if (v) h += '<dt>' + esc(tit.replace(/se tiver/, '').trim()) + '</dt><dd>' + esc(v) + '</dd>';
      });
      h += '</dl>';
    });
    document.getElementById('revisao').innerHTML = h;
  }

  /* ---------- salvar no aparelho ---------- */
  var tSalvo;
  function salvar(){
    try {
      var d = {v: {}, rep: {}, passo: maxAtingido};
      form.querySelectorAll('input,select,textarea').forEach(function(el){
        if (!el.name || el.type === 'file') return;
        d.v[el.name] = d.v[el.name] || [];
        if (el.type === 'radio' || el.type === 'checkbox') { if (el.checked) d.v[el.name].push(el.value); }
        else d.v[el.name].push(el.value);
      });
      document.querySelectorAll('[data-rep]').forEach(function(r){ d.rep[r.dataset.rep] = r.children.length; });
      localStorage.setItem(CHAVE, JSON.stringify(d));
      clearTimeout(tSalvo);
      document.getElementById('salvo').textContent = 'Respostas salvas neste aparelho';
      tSalvo = setTimeout(function(){ document.getElementById('salvo').textContent = ''; }, 2200);
    } catch (e) {}
  }
  function restaurar(){
    var d; try { d = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) {}
    var padrao = {parede: 4, abertura: 1, movel: 0};
    Object.keys(padrao).forEach(function(n){
      var q = d && d.rep && d.rep[n] != null ? d.rep[n] : padrao[n];
      for (var i = 0; i < q; i++) addRep(n, true);
    });
    if (!d) return;
    Object.keys(d.v).forEach(function(nome){
      var els = form.querySelectorAll('[name="' + nome + '"]'), vals = d.v[nome];
      els.forEach(function(el, i){
        if (el.type === 'radio' || el.type === 'checkbox') el.checked = vals.indexOf(el.value) > -1;
        else if (vals[i] != null) el.value = vals[i];
      });
    });
    maxAtingido = Math.min(d.passo || 0, passos.length - 2);
  }

  /* ---------- envio ---------- */
  function janela(tit, txt){
    document.getElementById('janela-tit').textContent = tit;
    document.getElementById('janela-txt').textContent = txt;
    document.getElementById('janela').classList.add('ver');
  }
  document.getElementById('janela-ok').addEventListener('click', function(){ document.getElementById('janela').classList.remove('ver'); });

  function enviar(){
    var fd = new FormData();
    form.querySelectorAll('input,select,textarea').forEach(function(el){
      if (!el.name || el.type === 'file' || oculto(el)) return;
      if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
      fd.append(el.name, el.value);
    });
    Object.keys(arquivos).forEach(function(id){
      arquivos[id].forEach(function(it){ fd.append(id + '[]', it.file, it.file.name); if (it.legenda) fd.append(id + '_legenda[]', it.legenda); });
    });
    var p = calcular();
    fd.append('valor_total', p.total); fd.append('valor_base', p.base); fd.append('m2_excedentes', p.exc);
    fd.append('condicao_lancamento', C.lancamentoAtivo ? 'sim' : 'não');

    if (!C.endpointBriefing) {
      janela('Briefing completo.', 'Este site ainda está em modo de prévia: as respostas foram conferidas, mas nada foi enviado e nenhum pagamento foi aberto. Quando o pagamento estiver ligado, este botão leva direto para o checkout.');
      return;
    }
    btnAv.disabled = true; btnAv.textContent = 'Enviando…';
    fetch(C.endpointBriefing, {method: 'POST', body: fd})
      .then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(j){
        localStorage.removeItem(CHAVE);
        if (j.checkout_url) location.href = j.checkout_url;
        else janela('Briefing recebido.', 'Você vai receber um e-mail com os próximos passos.');
      })
      .catch(function(){ janela('Não foi possível enviar.', 'Verifique a sua conexão e tente de novo. Suas respostas continuam salvas neste aparelho, mas fotos e vídeo podem precisar ser escolhidos novamente.'); })
      .then(function(){ btnAv.disabled = false; btnAv.innerHTML = 'Ir para o pagamento <span class="seta">→</span>'; });
  }

  /* ---------- início ---------- */
  document.querySelectorAll('[data-contrato]').forEach(function(a){
    if (C.urlContrato) a.href = C.urlContrato;
    else { var sp = document.createElement('span'); sp.textContent = a.textContent; a.replaceWith(sp); }
  });
  document.querySelectorAll('.passo [data-upload]').forEach(function(el){ if (!el.closest('template') && !el.closest('.rep')) montarUpload(el); });
  restaurar(); condicoes(); preco(); ir(maxAtingido);
  window.scrollTo(0, 0);
})();
