// Modellväljaren på startsidan: filtrera på typ, tak och plan, sortera på storlek, pris eller sovrum.
// Husen står som vanlig HTML (syns utan skript och för Google); skriptet döljer och ordnar bara om dem.
// Nya modeller läggs till som ännu ett <li class="mhus"> med samma data-fält – inget annat behöver ändras.
(function () {
  var rot = document.querySelector('[data-modellval]');
  if (!rot) return;
  var lista = rot.querySelector('[data-mv-lista]');
  var alla = Array.prototype.slice.call(lista.querySelectorAll('.mhus:not([data-alltid])'));
  var eget = lista.querySelector('[data-alltid]');
  var antal = rot.querySelector('[data-mv-antal]');
  var tom = rot.querySelector('[data-mv-tom]');
  var sortera = rot.querySelector('[data-sortera]');
  var val = { typ: 'alla', tak: 'alla', plan: 'alla' };

  function tal(el, f) { var v = parseFloat(el.getAttribute('data-' + f)); return isNaN(v) ? Infinity : v; }

  function visa() {
    var s = sortera.value, synliga = 0;
    var ordnade = alla.slice().sort(function (a, b) {
      if (s === 'storlek-ned') return tal(b, 'storlek') - tal(a, 'storlek');
      if (s === 'pris-upp') return tal(a, 'pris') - tal(b, 'pris') || tal(a, 'storlek') - tal(b, 'storlek');
      if (s === 'sovrum-ned') return tal(b, 'sovrum') - tal(a, 'sovrum') || tal(a, 'storlek') - tal(b, 'storlek');
      return tal(a, 'storlek') - tal(b, 'storlek');
    });
    ordnade.forEach(function (el) {
      var ok = Object.keys(val).every(function (k) { return val[k] === 'alla' || el.getAttribute('data-' + k) === val[k]; });
      el.hidden = !ok;
      if (ok) synliga++;
      lista.appendChild(el);
    });
    if (eget) lista.appendChild(eget);
    antal.textContent = synliga === 1 ? '1 hus' : synliga + ' hus';
    tom.hidden = synliga > 0;
  }

  rot.addEventListener('click', function (e) {
    var b = e.target.closest('[data-filter]');
    if (b) {
      var f = b.getAttribute('data-filter');
      val[f] = b.getAttribute('data-varde');
      rot.querySelectorAll('[data-filter="' + f + '"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      visa();
      return;
    }
    if (e.target.closest('[data-mv-nollstall]')) {
      Object.keys(val).forEach(function (k) { val[k] = 'alla'; });
      rot.querySelectorAll('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-varde') === 'alla')); });
      visa();
    }
  });
  sortera.addEventListener('change', visa);
  // Från startsidans kategorikort: hus.html?typ=attefall förväljer typen
  var fran = new URLSearchParams(location.search);
  Object.keys(val).forEach(function (k) {
    var v = fran.get(k), b = v && rot.querySelector('[data-filter="' + k + '"][data-varde="' + v + '"]');
    if (b) { val[k] = v; rot.querySelectorAll('[data-filter="' + k + '"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
  });
  visa();
})();
