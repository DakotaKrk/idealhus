// Prototypen: enkelt val av typ, hus och storlek i Bygg online.
// Överst en liten växel: Attefallshus (30 m²) eller Fritidshus (40–90 m²). Sedan husen.
// Under det valda huset fälls storlekarna ut. Taket följer huset.
// 3D visar husets ritade storlek; en annan storlek anpassas i offerten ("Pris i offerten").
// Valen följer med i adressen (?typ=, ?storlek=) och i förfrågan.
(function start(forsok) {
  if (!document.querySelector('.kmodeller input[name="modell"]')) { if ((forsok || 0) < 100) setTimeout(function () { start((forsok || 0) + 1); }, 100); return; }

  var RITAD = { 'sadel-30': 30, 'sadel-40': 40, 'sadel-50': 50, 'pulpet-70': 70, 'sadel-90': 90 };
  var FRITID = [40, 50, 60, 70, 80, 90];
  var lista = document.querySelector('.kmodeller');
  var q = new URLSearchParams(location.search);
  var valdModell = function () {
    var i = lista.querySelector('input[name="modell"]:checked');
    return i ? i.value : 'sadel-40';
  };
  var storlek = parseInt(q.get('storlek'), 10) || null;
  var typ = q.get('typ') === 'attefall' || q.get('typ') === 'fritid' ? q.get('typ')
    : (storlek === 30 || (!storlek && /^(sadel|kupa)-30$/.test(q.get('modell') || valdModell()))) ? 'attefall' : 'fritid';
  var aktuell = function () {
    if (typ === 'attefall') return 30;
    var s = storlek || RITAD[valdModell()];
    return FRITID.indexOf(s) >= 0 ? s : 40;
  };

  // Växeln
  var vaxel = document.createElement('div');
  vaxel.className = 'ktyp';
  vaxel.setAttribute('role', 'radiogroup');
  vaxel.setAttribute('aria-label', 'Vad vill du bygga?');
  vaxel.innerHTML =
    '<button type="button" role="radio" data-typ="attefall">Attefallshus <small>30 m²</small></button>' +
    '<button type="button" role="radio" data-typ="fritid">Fritidshus <small>40–90 m²</small></button>';
  lista.insertAdjacentElement('beforebegin', vaxel);

  // Fälltet under valt hus
  var fallt = document.createElement('div');
  fallt.className = 'kfallt';
  fallt.innerHTML = '<div class="kfallt__inre"><div class="kfallt__val" role="radiogroup" aria-label="Storlek"></div><p class="kfallt__not" aria-live="polite"></p></div>';
  var valRad = fallt.querySelector('.kfallt__val'), not = fallt.querySelector('.kfallt__not');

  // När ritaren byggt panelen: växeln överst, före husets faktaruta (som döljs i det här steget).
  var placera = function (n) {
    var fakta = document.querySelector('.bsteg__inne > .kf__huvud');
    if (fakta && fakta.parentElement.contains(lista)) {
      fakta.insertAdjacentElement('beforebegin', vaxel);
      fakta.closest('.bsteg').classList.add('bsteg--enkel');
    } else if (n < 50) setTimeout(function () { placera(n + 1); }, 100);
  };
  placera(0);

  var lankar = function () {
    var s = aktuell(), annan = s !== RITAD[valdModell()];
    document.querySelectorAll('a[href*="kontakt.html"], a[href*="offert.html"]').forEach(function (a) {
      var u;
      try { u = new URL(a.href); } catch (e) { return; }
      u.searchParams.set('typ', typ);
      u.searchParams.set('storlek', String(s));
      var r = u.searchParams.get('ritat');
      if (r) {
        r = r.replace(/\s*Typ: [^.]*\./, '').replace(/\s*Storlek: [^.]*\./, '');
        r += ' Typ: ' + (typ === 'attefall' ? 'Attefallshus' : 'Fritidshus') + '.';
        if (annan) r += ' Storlek: ' + s + ' m² · planlösningen anpassas.';
        u.searchParams.set('ritat', r);
      }
      if (a.href !== u.href) a.href = u.href;
    });
  };

  var visa = function (animera) {
    var m = valdModell(), rit = RITAD[m], s = aktuell(), annan = s !== rit;
    vaxel.querySelectorAll('[data-typ]').forEach(function (b) {
      var p = b.getAttribute('data-typ') === typ;
      b.setAttribute('aria-checked', String(p));
      b.tabIndex = p ? 0 : -1;
    });
    var storlekar = typ === 'attefall' ? [30] : FRITID;
    valRad.className = 'kfallt__val' + (typ === 'attefall' ? ' kfallt__val--en' : '');
    // Samma knappar uppdateras på plats (förut byggdes raden om vid varje klick: markeringen hoppade utan
    // övergång och fokus tappades ett ögonblick). Bara när typen byts behövs nya knappar.
    var nyckel = storlekar.join(',');
    if (valRad.getAttribute('data-nyckel') !== nyckel) {
      valRad.setAttribute('data-nyckel', nyckel);
      valRad.innerHTML = storlekar.map(function (v) { return '<button type="button" role="radio" data-storlek="' + v + '">' + v + '</button>'; }).join('');
    }
    valRad.querySelectorAll('[data-storlek]').forEach(function (b) {
      var v = +b.getAttribute('data-storlek'), p = v === s;
      if (b.getAttribute('aria-checked') !== String(p)) b.setAttribute('aria-checked', String(p));
      b.tabIndex = p ? 0 : -1;
      b.setAttribute('aria-label', v + ' m²' + (v === rit ? ', som i 3D' : ''));
    });
    var text = typ === 'attefall'
      ? (annan ? '3D visar ' + rit + ' m². Vi anpassar huset till 30 m², utan bygglov.' : '30 m², utan bygglov. Det du ser i 3D är huset du får.')
      : (annan ? '3D visar ' + rit + ' m². Planlösning och pris för ' + s + ' m² tar vi fram på begäran.' : 'Det du ser i 3D är huset du får.');
    if (not.textContent !== text) not.textContent = text;
    var rad = lista.querySelector('input[name="modell"]:checked');
    rad = rad && rad.closest('.kmodell');
    if (rad && rad.nextElementSibling !== fallt) {
      rad.insertAdjacentElement('afterend', fallt);
      if (animera) {
        fallt.classList.remove('kfallt--in'); void fallt.offsetWidth; fallt.classList.add('kfallt--in');
        // Visa hela fälltet utan att kunden behöver scrolla
        setTimeout(function () { fallt.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, 340);
      }
    }
    lista.classList.add('kmodeller--fallt');
    document.body.classList.toggle('storlek-annan', annan);
    var u = new URL(location.href);
    u.searchParams.set('typ', typ);
    if (annan) u.searchParams.set('storlek', String(s)); else u.searchParams.delete('storlek');
    if (u.href !== location.href) history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    lankar();
  };

  vaxel.addEventListener('click', function (e) {
    var b = e.target.closest('[data-typ]');
    if (!b) return;
    typ = b.getAttribute('data-typ');
    storlek = null;
    visa();
  });
  fallt.addEventListener('click', function (e) {
    var b = e.target.closest('[data-storlek]');
    if (!b) return;
    if (b.getAttribute('aria-checked') === 'true') return;
    storlek = +b.getAttribute('data-storlek');
    visa();
  });
  [vaxel, fallt].forEach(function (grupp) {
    grupp.addEventListener('keydown', function (e) {
      if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
      var alla = Array.prototype.slice.call(grupp.querySelectorAll('[role="radio"]'));
      var i = alla.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var n = alla[(i + (/Right|Down/.test(e.key) ? 1 : alla.length - 1)) % alla.length];
      n.click(); n.focus();
    });
  });
  // Huset kan bytas på flera sätt (klick i listan, i 3D, via adressen). Fälltet följer alltid det valda huset.
  var forra = valdModell();
  var synka = function () {
    var m = valdModell();
    if (m === forra) return;
    if (storlek === RITAD[forra]) storlek = null;
    forra = m;
    visa(true);

  };
  lista.addEventListener('change', synka);
  lista.addEventListener('click', function () { setTimeout(synka, 0); });
  new MutationObserver(synka).observe(lista, { subtree: true, attributes: true, attributeFilter: ['class', 'checked'] });
  setInterval(synka, 600);
  // Ritaren skriver om adressen när hus, steg eller paket byts – typ och storlek ska alltid följa med.
  var ersatt = history.replaceState;
  history.replaceState = function (st, t, url) {
    if (url != null) {
      try {
        var u = new URL(url, location.href);
        if (u.pathname === location.pathname) {
          var s = aktuell();
          u.searchParams.set('typ', typ);
          if (s !== RITAD[valdModell()]) u.searchParams.set('storlek', String(s)); else u.searchParams.delete('storlek');
          url = u.pathname + u.search + u.hash;
        }
      } catch (e) {}
    }
    return ersatt.call(history, st, t, url);
  };
  var vantar = 0;
  new MutationObserver(function () {
    if (!vantar) vantar = setTimeout(function () { vantar = 0; lankar(); }, 60);
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['href'] });

  visa();
})(0);
