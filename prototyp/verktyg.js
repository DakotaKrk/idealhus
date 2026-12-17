// Verktygen på prototypens undersidor: måttväljaren, uthyrningskalkylen och tomtkollen.
// Siffrorna och uträkningarna är desamma som på de riktiga sidorna.
(function () {
  'use strict';
  var kr = function (x) { return Math.round(x).toLocaleString('sv-SE') + ' kr'; };

  // Måtten: inom eller utanför detaljplan
  var matt = document.querySelector('[data-matt]');
  if (matt) {
    var knappar = matt.querySelectorAll('[data-plan]');
    Array.prototype.forEach.call(knappar, function (k) {
      k.addEventListener('click', function () {
        var plan = k.getAttribute('data-plan');
        Array.prototype.forEach.call(knappar, function (b) {
          var vald = b === k;
          b.classList.toggle('is-vald', vald);
          b.setAttribute('aria-pressed', String(vald));
        });
        Array.prototype.forEach.call(matt.querySelectorAll('[data-inom]'), function (s) {
          s.textContent = s.getAttribute('data-' + plan);
        });
      });
    });
  }

  // Reglagens fyllnad
  function fyll(i) {
    i.style.setProperty('--andel', ((i.value - i.min) / (i.max - i.min) * 100).toFixed(1) + '%');
  }

  // Uthyrningskalkylen
  var kalkyl = document.querySelector('[data-kalkyl]');
  if (kalkyl) {
    var falt = ['kostnad', 'insats', 'ranta', 'drift', 'hyra', 'veckor', 'avgift'];
    var el = {};
    falt.forEach(function (f) { el[f] = kalkyl.querySelector('[data-k="' + f + '"]'); });
    var r$ = function (n) { return kalkyl.querySelector('[data-r="' + n + '"]'); };

    var rakna = function (veckor) {
      var v = {};
      falt.forEach(function (f) { v[f] = Number(el[f].value); });
      if (veckor !== undefined) v.veckor = veckor;
      var lan = v.kostnad * (1 - v.insats / 100);
      var ranta = lan * v.ranta / 100;
      var brutto = v.hyra * v.veckor;
      var avgift = brutto * v.avgift / 100;
      var skatt = Math.max(0, brutto - 40000 - brutto * 0.2) * 0.3;
      var netto = brutto - avgift - skatt;
      return { lan: lan, ranta: ranta, drift: v.drift, brutto: brutto, avgift: avgift, skatt: skatt, netto: netto, kostnad: ranta + v.drift };
    };

    var rita = function () {
      falt.forEach(function (f) {
        var i = el[f], v = Number(i.value), e = i.getAttribute('data-enhet');
        kalkyl.querySelector('[data-ut="' + f + '"]').textContent =
          e === 'kr' ? kr(v) : e === '%' ? String(v).replace('.', ',') + ' %' : v + ' v';
        fyll(i);
      });
      var r = rakna();
      r$('tacker').textContent = Math.round(r.kostnad > 0 ? r.netto / r.kostnad * 100 : 0) + ' %';
      var kvar = (r.kostnad - r.netto) / 12;
      r$('kvar-etikett').textContent = kvar >= 0 ? 'Kvar att betala' : 'Överskott';
      r$('kvar').textContent = kr(Math.abs(kvar));
      var jamnt = '> 52';
      for (var w = 0; w <= 52; w++) { if (rakna(w).netto >= r.kostnad) { jamnt = String(w); break; } }
      r$('jamnt').textContent = jamnt;

      var skala = Math.max(r.kostnad, r.netto, 1);
      var bredd = function (n, v) { kalkyl.querySelector('[data-s="' + n + '"]').style.width = (Math.max(0, v) / skala * 100).toFixed(2) + '%'; };
      bredd('ranta', r.ranta); bredd('drift', r.drift); bredd('hyra', r.netto);
      r$('kostnad').textContent = kr(r.kostnad);
      r$('netto').textContent = kr(r.netto);

      var rader = [
        ['Lån', kr(r.lan)], ['Ränta', '− ' + kr(r.ranta)], ['Drift', '− ' + kr(r.drift)],
        ['Hyra före avgifter', '+ ' + kr(r.brutto)], ['Avgifter', '− ' + kr(r.avgift)],
        ['Skatt enligt schablon', '− ' + kr(r.skatt)],
        [(r.netto - r.kostnad) >= 0 ? 'Överskott per år' : 'Kvar att betala per år', kr(Math.abs(r.netto - r.kostnad))]
      ];
      r$('tabell').innerHTML = rader.map(function (x) { return '<tr><th scope="row">' + x[0] + '</th><td>' + x[1] + '</td></tr>'; }).join('');
    };
    falt.forEach(function (f) { el[f].addEventListener('input', rita); });
    rita();
  }

  // Tomtkollen: fem frågor, samma mått som guiden om reglerna
  var kollen = document.querySelector('[data-kollen]');
  if (kollen) {
    var form = kollen.querySelector('form');
    var s$ = function (n) { return kollen.querySelector('[data-r="' + n + '"]'); };
    var svara = function () {
      var d = new FormData(form);
      var plan = d.get('plan'), bef = Number(d.get('befintligt')), grans = d.get('grans'), bo = d.get('bo'), vatten = d.get('vatten');
      var inom = plan !== 'utanfor';
      var per = inom ? 30 : 50, pott = inom ? 45 : 65, hojd = inom ? '4,0 m' : '4,5 m';
      var yta = Math.max(0, Math.min(per, pott - bef));
      var reglage = form.querySelector('[name="befintligt"]');
      kollen.querySelector('[data-ut="befintligt"]').textContent = bef + ' m²';
      fyll(reglage);

      s$('plan').textContent = plan === 'utanfor' ? 'Utanför detaljplan' : plan === 'vetej' ? 'Vet inte – vi räknar med det strängare' : 'Inom detaljplan';
      s$('yta').textContent = yta + ' m²';
      s$('hojd').textContent = hojd;

      var p = [];
      if (yta === 0) p.push(['nej', 'Potten på ' + pott + ' m² är redan använd. Ett nytt hus kräver bygglov.']);
      else if (grans !== 'nara') p.push(['ja', 'Inget bygglov och ingen anmälan för själva byggnaden, upp till ' + yta + ' m².']);
      if (grans === 'nara') p.push(['nej', 'Närmare än 4,5 m från gränsen utan medgivande kräver bygglov.']);
      if (grans === 'medgivande') p.push(['ja', 'Närmare gränsen går bra med grannens skriftliga medgivande.']);
      if (bo === 'ja') p.push(['obs', 'Kök, badrum eller eldstad: installationerna anmäls till kommunen. Underlaget tar vi fram.']);
      else p.push(['ja', 'Utan vatten, avlopp och eldstad behövs ingen anmälan alls.']);
      if (vatten === 'ja') p.push(['obs', 'Inom strandskydd krävs strandskyddsdispens, även för en lovbefriad byggnad.']);
      if (vatten === 'vetej') p.push(['obs', 'Kolla strandskyddet: inom 100 m från stranden krävs dispens.']);
      if (plan === 'vetej') p.push(['obs', 'Kolla detaljplanen i kommunens karta eller hos bygglovsenheten.']);
      s$('punkter').innerHTML = p.map(function (x) { return '<li class="is-' + x[0] + '">' + x[1] + '</li>'; }).join('');

      var hus = [['Yasmine', 30], ['Linnéa', 40], ['Isabelle', 50]].filter(function (h) { return h[1] <= yta; });
      s$('hus').textContent = grans === 'nara'
        ? 'Så nära gränsen utan grannens medgivande krävs bygglov, oavsett vilket hus du väljer.'
        : hus.length
        ? 'Ryms utan bygglov: ' + hus.map(function (h) { return h[0] + ' (' + h[1] + ' m²)'; }).join(', ') + '. Alla fem husen finns också som attefallshus på 30 m².'
        : 'Inget av våra hus ryms utan bygglov med de här svaren. Med bygglov kan det bli större.';
    };
    form.addEventListener('input', svara);
    svara();
  }
})();
