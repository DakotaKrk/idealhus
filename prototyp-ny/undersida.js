/* Undersidor: filter på alla hus och förfrågan som skickas utan sidbyte. */
(function () {
  var f = document.querySelector('[data-u-filter]');
  if (f) {
    var q = new URLSearchParams(location.search), nyckel = '', varde = '';
    ['typ', 'tak', 'plan', 'm2'].forEach(function (k) { if (q.get(k)) { nyckel = k; varde = q.get(k); } });
    if (varde === 'pulpettak') varde = 'pulpet';
    if (varde === 'sadeltak') varde = 'sadel';
    var kort = [].slice.call(document.querySelectorAll('.u-kort--hus > a, .iv-kortrad > [data-typ], [data-u-lista] > [data-typ]')), syns = [];
    kort.forEach(function (a) {
      var ok = !nyckel || a.dataset[nyckel] === varde;
      a.hidden = !ok; a.classList.remove('u-bred'); if (ok) syns.push(a);
    });
    if (syns.length === 5 || syns.length === 2 || syns.length === 4) syns.forEach(function (a, i) { if (syns.length !== 5 || i < 2) a.classList.add('u-bred'); });
    document.querySelectorAll('.iv-grupp').forEach(function (g) { g.hidden = !g.querySelector('[data-typ]:not([hidden])'); });
    var akt = nyckel ? nyckel + '=' + (q.get(nyckel)) : '';
    f.querySelectorAll('[data-filter]').forEach(function (a) {
      var m = a.dataset.filter === akt || (nyckel && a.dataset.filter === nyckel + '=' + varde);
      if (m || (!nyckel && a.dataset.filter === '')) a.setAttribute('aria-current', 'page');
    });
    var n = f.querySelector('.u-antal');
    if (n) n.textContent = 'Visar ' + syns.length + (syns.length === 1 ? ' hus' : ' hus');
  }
  document.querySelectorAll('[data-u-form]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var svar = form.querySelector('.u-form__svar'), knapp = form.querySelector('button');
      if (!form.namn.value.trim() || !/^\S+@\S+\.\S+$/.test(form.epost.value.trim())) {
        svar.textContent = 'Fyll i namn och en giltig e-postadress.'; (form.namn.value.trim() ? form.epost : form.namn).focus(); return;
      }
      knapp.disabled = true; svar.textContent = 'Skickar …';
      fetch(form.action, { method: 'POST', body: new FormData(form) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d.ok) throw 0;
          form.reset(); svar.textContent = 'Tack! Vi har fått din förfrågan och hör av oss.';
        })
        .catch(function () { svar.innerHTML = 'Det gick inte att skicka just nu. Mejla oss på <a href="mailto:info@legohusstockholm.se">info@legohusstockholm.se</a>.'; })
        .then(function () { knapp.disabled = false; });
    });
  });
})();

/* Husverket modellsida: tumnaglar byter huvudbild, priset följer valt paket */
(function(){
  var bild = document.querySelector('.hv-huvudbild img');
  document.querySelectorAll('.hv-tumme').forEach(function(t){
    t.addEventListener('click', function(){
      if(!bild) return;
      bild.srcset = t.dataset.srcset; bild.src = t.dataset.bild;
      document.querySelectorAll('.hv-tumme').forEach(function(x){ x.setAttribute('aria-pressed', x === t ? 'true' : 'false'); });
    });
  });
  var pris = document.querySelector('[data-hv-pris]');
  document.querySelectorAll('.hv-val input[data-pris]').forEach(function(r){
    r.addEventListener('change', function(){ if(pris && r.checked) pris.textContent = r.dataset.pris; });
  });
})();
