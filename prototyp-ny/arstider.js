/* Årstider – byt hus och årstid, bilden tonar över. Utan skript syns sommarbilden. */
(function () {
  var HUS = {
    yasmine: ['Yasmine', '30 m²', 'Attefallshus i trädgården'],
    linnea: ['Linnéa', '40 m²', 'Fritidshus i skärgården'],
    isabelle: ['Isabelle', '50 m²', 'Stuga vid sjön'],
    lilly: ['Lilly', '70 m²', 'Pulpettak vid skogskanten'],
    victoria: ['Victoria', '90 m²', 'Villa på landet']
  };
  var TID = { var: 'våren', sommar: 'sommaren', host: 'hösten', vinter: 'vintern' };
  document.querySelectorAll('[data-ars]').forEach(function (sek) {
    var scen = sek.querySelector('.ars__scen');
    var hus = sek.dataset.start || 'yasmine', tid = 'sommar', senast = 0;
    function src(w) { return 'images/arstid/' + hus + '-' + tid + '-' + w + '.webp'; }
    function visa() {
      var nr = ++senast;
      var img = new Image();
      img.alt = HUS[hus][0] + ' på ' + TID[tid] + ', illustration';
      img.sizes = '(max-width:1288px) 100vw, 1240px';
      img.srcset = src(800) + ' 800w, ' + src(1600) + ' 1600w';
      img.src = src(1600);
      img.className = 'ars__ny';
      img.decode().catch(function () {}).then(function () {
        if (nr !== senast) return;
        scen.appendChild(img);
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          img.classList.remove('ars__ny');
          setTimeout(function () { if (nr !== senast) return; scen.querySelectorAll('img').forEach(function (x) { if (x !== img) x.remove(); }); }, 650);
        }); });
      });
      sek.querySelector('[data-ars-namn]').textContent = HUS[hus][0] + ', ' + HUS[hus][1];
      sek.querySelector('[data-ars-text]').textContent = HUS[hus][2];
    }
    function knappar(sel, nyckel, satt) {
      sek.querySelectorAll(sel + ' button').forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.getAttribute('aria-pressed') === 'true') return;
          sek.querySelectorAll(sel + ' button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
          satt(b.dataset[nyckel]); visa();
        });
      });
    }
    sek.querySelector('[data-ars-namn]').textContent = HUS[hus][0] + ', ' + HUS[hus][1];
    sek.querySelector('[data-ars-text]').textContent = HUS[hus][2];
    knappar('.ars__hus', 'hus', function (v) { hus = v; });
    knappar('.ars__tid', 'tid', function (v) { tid = v; });
    // förladda övriga årstider för valt hus när sektionen syns
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e, o) {
        if (!e[0].isIntersecting) return; o.disconnect();
        Object.keys(TID).forEach(function (t) { var i = new Image(); i.src = 'images/arstid/' + hus + '-' + t + '-' + (innerWidth < 800 ? 800 : 1600) + '.webp'; });
      }, { rootMargin: '300px' }).observe(sek);
    }
  });
})();
