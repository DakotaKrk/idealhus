/* pris-verktyg.js - prototypens prissida: "Storlek och lov" och
   "Offert · utkast". Kopierat ordagrant ur ../premium.js (storleks-
   skalan och kostnadskartan) med de hjälpfunktioner de behöver.
   premium.js laddas inte här, eftersom den även lägger på rörelser
   som inte hör till prototypens design. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var lugn = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  (function () {
    var reglage = $('#onskad-yta');
    if (!reglage) return;
    var skala = reglage.closest('.prisskala');
    var linjal = $('.prisskala__linjal', skala);
    var ut = $('[data-yta-ut]', skala);
    var bubbla = $('[data-yta-bubbla]', skala);
    var svar = $('[data-yta-svar]', skala);
    var lov = $('[data-yta-lov]', skala);
    var modeller = $$('.prisskala__modell', skala);
    var hak = $$('.prisskala__hak', skala);
    var chips = $$('.prisskala__chip', skala);
    var zoner = $$('.zon', skala);
    var kortP = $$('.pkort', skala);
    var golvText = $('[data-yta-golv]', skala);
    var bilar = $('[data-yta-bilar]', skala);
    var iso = $('[data-yta-iso]', skala);
    var tips = $('.prisskala__tips', skala);
    var min = Number(reglage.min), max = Number(reglage.max);
    var forraZon = '', forraY = null;

    var PERSON = 'M20 3a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM12 22H28A6 6 0 0 1 34 28V62A3 3 0 0 1 28 62V36H27V115' +
      'A3.25 3.25 0 0 1 20.5 115V70H19.5V115A3.25 3.25 0 0 1 13 115V36H12V62A3 3 0 0 1 6 62V28A6 6 0 0 1 12 22Z';
    // Isometrin: x längs golvets långsida, y på djupet, z uppåt (meter).
    var S = 20, C = 0.8660254;
    function P(x, y, z) { return [(x - y) * C * S, (x + y) * 0.5 * S - z * S]; }
    function pts(lista) {
      return lista.map(function (p) { var q = P(p[0], p[1], p[2]); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
    }
    function poly(lista, klass) { return '<polygon class="' + klass + '" points="' + pts(lista) + '"/>'; }
    function lin(a, b, klass) {
      var p = P(a[0], a[1], a[2]), q = P(b[0], b[1], b[2]);
      return '<line class="' + klass + '" x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) +
        '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '"/>';
    }
    // En låda: topp och de två sidor som syns (mot +x och +y).
    function lada(x, y, z, w, d, h, klass) {
      return poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], klass + ' iso-sida-x') +
        poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], klass + ' iso-sida-y') +
        poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], klass + ' iso-topp');
    }
    // Golvytan som ett litet rum i genomskärning: golv med en ruta per
    // kvadratmeter, två glasväggar bakom, en säng, en köksbänk och en
    // soffa i verklig storlek, bilen på sin bilplats och en person.
    // viewBox räknas en gång så att största ytan får plats - skalan är
    // densamma för alla storlekar, bara huset växer.
    // En bil i isometri, längs y med fronten mot +y: kaross, kupé med
    // vindruta och sidorutor, hjul, lampor och backspegel.
    function bil(cx, cy) {
      var Lb = 4.4, Bb = 1.8, z0 = 0.28, zk = 0.86, zt = 1.46;
      function hjul(y) {
        var punkter = [], navet = [];
        for (var t = 0; t < 24; t++) {
          var a = t / 24 * Math.PI * 2;
          punkter.push([cx + Bb + 0.01, y + Math.cos(a) * 0.36, 0.36 + Math.sin(a) * 0.36]);
          navet.push([cx + Bb + 0.02, y + Math.cos(a) * 0.18, 0.36 + Math.sin(a) * 0.18]);
        }
        return poly(punkter, 'iso-hjul') + poly(navet, 'iso-nav');
      }
      var s = poly([[cx - 0.15, cy - 0.1, 0], [cx + Bb + 0.35, cy - 0.1, 0], [cx + Bb + 0.35, cy + Lb + 0.2, 0], [cx - 0.15, cy + Lb + 0.2, 0]], 'iso-bilskugga');
      // Karossen.
      s += lada(cx, cy, z0, Bb, Lb, zk - z0, 'iso-kaross');
      // Motorhuv och baklucka sluttar lite.
      s += poly([[cx, cy + 3.35, zk], [cx + Bb, cy + 3.35, zk], [cx + Bb, cy + Lb, zk - 0.08], [cx, cy + Lb, zk - 0.08]], 'iso-kaross iso-huv');
      // Kupén: tak, vindruta, sidoruta.
      var k0 = cx + 0.14, k1 = cx + Bb - 0.14;
      s += poly([[k1, cy + 0.55, zk], [k1, cy + 3.35, zk], [k1 - 0.04, cy + 2.8, zt], [k1 - 0.04, cy + 1.05, zt]], 'iso-kupe-sida');
      s += poly([[k1 + 0.005, cy + 0.85, zk + 0.08], [k1 + 0.005, cy + 3.05, zk + 0.08], [k1 - 0.03, cy + 2.7, zt - 0.08], [k1 - 0.03, cy + 1.15, zt - 0.08]], 'iso-ruta');
      s += lin([k1 + 0.006, cy + 2.0, zk + 0.06], [k1 - 0.02, cy + 2.0, zt - 0.06], 'iso-stolpe');
      s += poly([[k0, cy + 3.35, zk], [k1, cy + 3.35, zk], [k1 - 0.04, cy + 2.8, zt], [k0 + 0.04, cy + 2.8, zt]], 'iso-vindruta');
      s += poly([[k0 + 0.04, cy + 1.05, zt], [k1 - 0.04, cy + 1.05, zt], [k1 - 0.04, cy + 2.8, zt], [k0 + 0.04, cy + 2.8, zt]], 'iso-biltak');
      // Hjulen på den synliga sidan.
      s += hjul(cy + 0.95) + hjul(cy + 3.5);
      // Dörrlinjen och handtaget.
      s += lin([cx + Bb + 0.005, cy + 2.0, z0 + 0.08], [cx + Bb + 0.005, cy + 2.0, zk - 0.02], 'iso-dorrlinje');
      s += lin([cx + Bb + 0.005, cy + 2.3, zk - 0.16], [cx + Bb + 0.005, cy + 2.55, zk - 0.16], 'iso-handtag');
      // Fronten: strålkastare och grill.
      s += poly([[cx + 0.15, cy + Lb + 0.005, zk - 0.3], [cx + 0.55, cy + Lb + 0.005, zk - 0.3], [cx + 0.55, cy + Lb + 0.005, zk - 0.17], [cx + 0.15, cy + Lb + 0.005, zk - 0.17]], 'iso-lampa');
      s += poly([[cx + 1.25, cy + Lb + 0.005, zk - 0.3], [cx + 1.65, cy + Lb + 0.005, zk - 0.3], [cx + 1.65, cy + Lb + 0.005, zk - 0.17], [cx + 1.25, cy + Lb + 0.005, zk - 0.17]], 'iso-lampa');
      s += poly([[cx + 0.65, cy + Lb + 0.005, z0 + 0.1], [cx + 1.15, cy + Lb + 0.005, z0 + 0.1], [cx + 1.15, cy + Lb + 0.005, zk - 0.32], [cx + 0.65, cy + Lb + 0.005, zk - 0.32]], 'iso-grill');
      // Backspegeln.
      s += lada(cx + Bb, cy + 3.05, zk + 0.02, 0.16, 0.1, 0.12, 'iso-spegel');
      return s;
    }
    function rita3d(A, etikett) {
      if (!iso) return;
      var W = Math.sqrt(A * 1.6), D = A / W, h = 0.22, vh = 2.4;
      var x0 = -W / 2, y0 = -D / 2, x1 = W / 2, y1 = D / 2;
      var s = poly([[x0 + 0.5, y0 + 0.5, 0], [x1 + 0.9, y0 + 0.5, 0], [x1 + 0.9, y1 + 0.9, 0], [x0 + 0.5, y1 + 0.9, 0]], 'iso-skugga');
      s += lada(x0, y0, 0, W, D, h, 'iso-golv');
      for (var i = 1; i < W; i++) s += lin([x0 + i, y0, h], [x0 + i, y1, h], 'iso-rut');
      for (var j = 1; j < D; j++) s += lin([x0, y0 + j, h], [x1, y0 + j, h], 'iso-rut');
      // Glasväggarna bakom, med ett fönster.
      var t = h + vh;
      s += poly([[x0, y0, h], [x1, y0, h], [x1, y0, t], [x0, y0, t]], 'iso-vagg iso-vagg--bak');
      s += poly([[x0, y0, h], [x0, y1, h], [x0, y1, t], [x0, y0, t]], 'iso-vagg iso-vagg--sida');
      var fx = x0 + W * 0.42;
      s += poly([[fx, y0, h + 0.9], [fx + 1.4, y0, h + 0.9], [fx + 1.4, y0, h + 2.0], [fx, y0, h + 2.0]], 'iso-fonster');
      s += lin([fx + 0.7, y0, h + 0.9], [fx + 0.7, y0, h + 2.0], 'iso-fonsterpost');
      s += lin([x0, y1, t], [x0, y0, t], 'iso-vaggkant') + lin([x0, y0, t], [x1, y0, t], 'iso-vaggkant') +
        lin([x0, y0, h], [x0, y0, t], 'iso-vaggkant') + lin([x1, y0, h], [x1, y0, t], 'iso-vaggkant') +
        lin([x0, y1, h], [x0, y1, t], 'iso-vaggkant');
      // Möblerna i verklig storlek.
      // Sängen (1,6 x 2,0 m) längs bakväggen, huvudänden mot vänsterväggen.
      var bx0 = x0 + 0.3, by0 = y0 + 0.3;
      s += lada(bx0, by0, h, 2.0, 1.6, 0.28, 'iso-sangram');
      s += lada(bx0 + 0.05, by0 + 0.05, h + 0.28, 1.9, 1.5, 0.18, 'iso-sang');
      s += lada(bx0 + 0.1, by0 + 0.15, h + 0.46, 0.38, 0.55, 0.1, 'iso-kudde') +
        lada(bx0 + 0.1, by0 + 0.85, h + 0.46, 0.38, 0.55, 0.1, 'iso-kudde');
      s += lada(bx0 + 0.95, by0 + 0.05, h + 0.46, 1.0, 1.5, 0.04, 'iso-filt');
      // Köksbänken längs bakväggen till höger.
      var kx = x1 - 2.6;
      s += lada(kx, y0 + 0.05, h, 2.3, 0.6, 0.9, 'iso-bank');
      s += lada(kx - 0.02, y0 + 0.03, h + 0.9, 2.34, 0.64, 0.05, 'iso-bankskiva');
      // Soffan (1,8 m) mot vänsterväggen framför sängen, när den får plats.
      var sy0 = by0 + 1.6 + 0.25;
      if (y1 - 0.3 - sy0 >= 1.8) {
        var sx = x0 + 0.25, sy = y1 - 0.3 - 1.8;
        s += lada(sx, sy, h, 0.9, 1.8, 0.42, 'iso-soffa');
        s += lada(sx, sy, h + 0.42, 0.28, 1.8, 0.4, 'iso-soffa');
        s += lada(sx + 0.32, sy + 0.1, h + 0.42, 0.5, 0.75, 0.08, 'iso-dyna') +
          lada(sx + 0.32, sy + 0.95, h + 0.42, 0.5, 0.75, 0.08, 'iso-dyna');
      }
      // Mattan och bordet mitt i rummet, växten i hörnet vid fönstret.
      s += poly([[-0.35, -0.1, h + 0.01], [1.95, -0.1, h + 0.01], [1.95, 1.6, h + 0.01], [-0.35, 1.6, h + 0.01]], 'iso-matta');
      s += poly([[-0.2, 0.05, h + 0.012], [1.8, 0.05, h + 0.012], [1.8, 1.45, h + 0.012], [-0.2, 1.45, h + 0.012]], 'iso-mattkant');
      s += lada(0.84, 0.54, h, 0.12, 0.12, 0.7, 'iso-bordben');
      s += lada(0.4, 0.1, h + 0.7, 1.0, 1.0, 0.06, 'iso-bord');
      s += lada(0.0, 0.35, h, 0.45, 0.45, 0.42, 'iso-stol') + lada(0.0, 0.35, h + 0.42, 0.08, 0.45, 0.45, 'iso-stol');
      s += lada(1.5, 0.35, h, 0.45, 0.45, 0.42, 'iso-stol') + lada(1.87, 0.35, h + 0.42, 0.08, 0.45, 0.45, 'iso-stol');
      var vx = Math.min(fx + 1.75, x1 - 3.0), vy = y0 + 0.2;
      if (vx > bx0 + 2.2) {
        s += lada(vx, vy, h, 0.36, 0.36, 0.38, 'iso-kruka');
        var v = P(vx + 0.18, vy + 0.18, h + 0.38);
        s += '<path class="iso-blad" d="M' + v[0].toFixed(1) + ' ' + v[1].toFixed(1) +
          'c-10-6-14-16-9-26c6 8 8 16 9 26zm0 0c4-10 12-16 22-16c-4 9-11 14-22 16zm0 0c-2-12 2-22 10-28c2 11-2 20-10 28z"/>';
      }
      // Bilplatsen till höger om golvet, bilen i mitten av den.
      var px = x1 + 1.2, py = y0 - 5.2;
      s += poly([[px, py, 0], [px + 2.5, py, 0], [px + 2.5, py + 5, 0], [px, py + 5, 0]], 'iso-plats');
      s += bil(px + 0.35, py + 0.3);
      // Personen (1,8 m) framför golvets främre långsida.
      var fot = P(x0 + W * 0.3, y1 + 1.7, 0), k = 1.8 * S / 115.25;
      s += '<ellipse class="iso-fotskugga" cx="' + fot[0].toFixed(1) + '" cy="' + fot[1].toFixed(1) + '" rx="9" ry="3.5"/>';
      s += '<path class="iso-person" transform="translate(' + (fot[0] - 20 * k).toFixed(1) + ',' +
        (fot[1] - 118.25 * k).toFixed(1) + ') scale(' + k.toFixed(4) + ')" d="' + PERSON + '"/>';
      // Ytan som en bricka över golvets främre del.
      var c = P(x1, y1, 0), bredd = etikett.length * 7.6 + 26;
      c = [c[0], c[1] + 30];
      s += '<g class="iso-etikett" transform="translate(' + c[0].toFixed(1) + ',' + c[1].toFixed(1) + ')">' +
        '<rect x="' + (-bredd / 2).toFixed(1) + '" y="-14" width="' + bredd.toFixed(1) + '" height="28" rx="14"/>' +
        '<text y="4.5" text-anchor="middle">' + etikett + '</text></g>';
      iso.innerHTML = s;
    }
    // Ramen runt största och minsta ytan, en gång.
    (function () {
      if (!iso) return;
      var mx = Infinity, Mx = -Infinity, my = Infinity, My = -Infinity;
      [min, max].forEach(function (A) {
        var W = Math.sqrt(A * 1.6), D = A / W, x0 = -W / 2, y0 = -D / 2, x1 = W / 2, y1 = D / 2;
        [[x0, y0, 2.62], [x0, y1, 0], [x1, y1, 0], [x1, y0, 2.62], [x1 + 3.7, y0 - 5.2, 0], [x1 + 3.7, y0 - 0.2, 0], [x1 + 1.2, y0 - 0.2, 0], [x1 + 1.2, y0 - 5.2, 1.3],
          [x0 + W * 0.3, y1 + 1.7, 1.9], [x0 + W * 0.3, y1 + 1.7, 0], [x1 + 1.6, y1 + 1.6, 0]].forEach(function (q) {
          var p = P(q[0], q[1], q[2]);
          mx = Math.min(mx, p[0]); Mx = Math.max(Mx, p[0]); my = Math.min(my, p[1]); My = Math.max(My, p[1]);
        });
      });
      iso.setAttribute('viewBox', (mx - 16).toFixed(0) + ' ' + (my - 16).toFixed(0) + ' ' +
        (Mx - mx + 32).toFixed(0) + ' ' + (My - my + 32).toFixed(0));
    })();
    var visad = Number(reglage.value), mal = visad, isoRaf = null;
    function tweena() {
      isoRaf = null;
      visad += (mal - visad) * 0.22;
      if (Math.abs(mal - visad) < 0.02) visad = mal;
      rita3d(visad, mal + ' m²');
      if (visad !== mal) isoRaf = requestAnimationFrame(tweena);
    }

    function rita() {
      var y = Number(reglage.value);
      linjal.style.setProperty('--a', ((y - min) / (max - min)).toFixed(4));
      ut.textContent = y;
      bubbla.textContent = y + ' m²';
      golvText.textContent = y + ' m²';
      bilar.textContent = (Math.round(y / 12.5 * 10) / 10).toString().replace('.', ',');
      if (forraY !== null && forraY !== y && !lugn) {
        ut.classList.remove('rulla');
        void ut.offsetWidth;
        ut.classList.add('rulla');
      }
      forraY = y;

      var bast = Infinity;
      modeller.forEach(function (m) { bast = Math.min(bast, Math.abs(Number(m.getAttribute('data-yta')) - y)); });
      function nara(el) { return Math.abs(Number(el.getAttribute('data-yta')) - y) === bast; }
      modeller.forEach(function (m) { m.classList.toggle('aktiv', nara(m)); });
      hak.forEach(function (m) { m.classList.toggle('aktiv', nara(m)); });
      chips.forEach(function (c) { c.hidden = !nara(c); });
      // Pris: lägsta paketpriset (Prefab stomme) för närmaste hus, eller På förfrågan.
      var prisRad = $('[data-yta-pris]', skala), naraChip = chips.filter(nara)[0];
      if (prisRad && naraChip && naraChip.getAttribute('data-pris')) prisRad.textContent = naraChip.getAttribute('data-pris');

      var zon = y <= 30 ? 'a' : y <= 50 ? 'b' : 'c';
      zoner.forEach(function (z) { z.classList.toggle('aktiv', z.classList.contains('zon--' + zon)); });
      if (zon !== forraZon) {
        forraZon = zon;
        lov.setAttribute('data-zon', zon);
        lov.textContent = zon === 'a' ? 'Inget bygglov inom måtten'
          : zon === 'b' ? 'Lovfritt som komplementbostadshus utanför detaljplan, annars bygglov'
          : 'Bygglov';
      }
      svar.textContent = zon === 'a'
        ? 'Vid ' + y + ' m² passar ett attefallshus. Inom detaljplan får det vara 30 m² utan bygglov.'
        : zon === 'b'
          ? 'Inom detaljplan kräver våra fritidshus på 40 och 50 m² bygglov. Som komplementbostadshus utanför detaljplan kan ett hus upp till 50 m² vara lovfritt.'
          : 'Vid ' + y + ' m² krävs bygglov.';

      // Gränsmätaren och zonen på svarskortet.
      var gransfyll = $('[data-yta-gransfyll]', skala);
      if (gransfyll) gransfyll.style.transform = 'scaleX(' + (y / max).toFixed(4) + ')';
      var svarKort = $('.prisskala__svar', skala);
      if (svarKort) svarKort.setAttribute('data-zon', zon);
      var bubblaRuta = bubbla.parentNode;
      if (!lugn && bubblaRuta) {
        bubblaRuta.classList.remove('puls');
        void bubblaRuta.offsetWidth;
        bubblaRuta.classList.add('puls');
      }

      var passar = kortP.filter(function (k) {
        return y >= Number(k.getAttribute('data-min')) && y <= Number(k.getAttribute('data-max'));
      });
      if (!passar.length) {
        var avst = Infinity, narmast = null;
        kortP.forEach(function (k) {
          var lo = Number(k.getAttribute('data-min')), hi = Number(k.getAttribute('data-max'));
          var a = y < lo ? lo - y : y - hi;
          if (a < avst) { avst = a; narmast = k; }
        });
        passar = [narmast];
      }
      var bara = !kortP.some(function (k) {
        return y >= Number(k.getAttribute('data-min')) && y <= Number(k.getAttribute('data-max'));
      });
      kortP.forEach(function (k) {
        k.classList.toggle('pkort--passar', passar.indexOf(k) > -1);
        var etikett = $('.pkort__passar', k);
        if (etikett) etikett.textContent = bara ? 'Närmast i storlek' : 'Passar storleken';
      });

      mal = y;
      if (lugn) { visad = y; rita3d(y, y + ' m²'); } else if (!isoRaf) isoRaf = requestAnimationFrame(tweena);
    }
    function rort() { if (tips) tips.classList.add('prisskala__tips--borta'); }
    reglage.addEventListener('input', function () { rort(); rita(); });
    modeller.forEach(function (m) {
      m.addEventListener('click', function () {
        reglage.value = m.getAttribute('data-yta');
        rort();
        rita();
      });
    });
    rita3d(visad, visad + ' m²');
    rita();
  })();

  /* --- Prissidan: kostnadskartan ------------------------------- */
  (function () {
    var form = $('#kostnadskarta');
    if (!form) return;
    var ETIKETT = { stor: 'Stor post', medel: 'Räkna med', liten: 'Troligen liten', kolla: 'Kolla först', val: 'Ditt val' };
    function vald(n) { var el = $('input[name="' + n + '"]:checked', form); return el ? el.value : ''; }
    function satt(post, status, text) {
      var li = $('[data-post="' + post + '"]');
      if (!li) return;
      var fore = li.getAttribute('data-niva');
      var svarEl = $('[data-svar]', li);
      var foreText = svarEl.textContent;
      li.setAttribute('data-niva', status);
      $('[data-status]', li).textContent = ETIKETT[status];
      svarEl.textContent = text;
      // Raden som ändras (status eller förklaring) får ett guldsvep och
      // etiketten poppar (design.css 18).
      if (fore && (fore !== status || foreText !== text) && !lugn) {
        li.classList.remove('orad--ny');
        void li.offsetWidth;
        li.classList.add('orad--ny');
      }
    }
    function rita() {
      var va = vald('va'), lut = vald('lutning'), infart = vald('infart'), vatten = vald('vatten');
      satt('grund', lut === 'sluttar' ? 'stor' : 'medel', lut === 'sluttar'
        ? 'Sluttning eller berg: plintar eller mer schakt, och grunden blir en större post.'
        : 'Plan mark: ofta en enklare platta eller plintar.');
      if (va === 'ja') satt('va', 'liten', 'Framdraget finns – kvar är anslutningen till huset och avgifterna.');
      else if (va === 'nej') satt('va', 'stor', 'Ingen framdragning: ledningarna ska dras till tomten, ofta en av de större posterna.');
      else satt('va', 'kolla', 'Fråga kommunen eller föreningen var närmaste anslutningspunkt finns.');
      if (infart === 'nej') satt('mark', 'stor', 'Infart eller plats för kranbil behöver ordnas innan leverans.');
      else if (lut === 'sluttar') satt('mark', 'medel', 'Fri väg, men sluttningen kan kräva schakt.');
      else satt('mark', 'liten', 'Fri väg och plan mark: ofta lite markarbete.');
      satt('avgift', 'medel', vatten === 'ja'
        ? 'Nära vatten söks strandskyddsdispens, utöver anmälan eller bygglov.'
        : 'Avgiften för anmälan eller bygglov, enligt kommunens taxa.');
      satt('tillval', 'val', 'Bara det du själv väljer till.');
      var poster = $$('[data-post]');
      var stora = poster.filter(function (p) { return p.getAttribute('data-niva') === 'stor'; }).length;
      var sma = poster.filter(function (p) { return p.getAttribute('data-niva') === 'liten'; }).length;
      var ORD = ['inga', 'en', 'två', 'tre', 'fyra', 'fem'];
      var stort = function (n) { var o = ORD[n] || String(n); return o.charAt(0).toUpperCase() + o.slice(1); };
      $('[data-karta-summa]').textContent = (stora ? stort(stora) + (stora === 1 ? ' stor post' : ' stora poster') : 'Inga stora poster') +
        ' att räkna med' + (sma ? ' – ' + (ORD[sma] || sma) + ' blir troligen ' + (sma === 1 ? 'liten' : 'små') : '') + '.';
    }
    form.addEventListener('change', rita);
    rita();
  })();
})();
