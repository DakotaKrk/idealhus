// Menyn som på sommarnojen.se:
// - Genomskinlig med vit text över toppbilden, ljus när man rullar eller öppnar en meny.
// - Varje rubrik öppnar en panel som glider ner (höjden animeras) och byter höjd
//   mjukt när man går mellan rubrikerna. Innehållet tonas över.
// - Bilden i panelen byts när man håller över en länk.
// - Mobil: menyknappen fäller ut en panel med samma höjdanimering.
(function () {
  var header = document.querySelector('.site-header');
  if (!header) return;
  var nav = header.querySelector('.main-nav');
  var vp = header.querySelector('.mm-viewport');
  if (!nav || !vp) return;
  var triggers = Array.prototype.slice.call(header.querySelectorAll('.mm-trigger'));
  var panels = {};
  Array.prototype.forEach.call(header.querySelectorAll('.mm-panel'), function (p) {
    panels[p.getAttribute('data-panel')] = p;
  });
  var hover = window.matchMedia('(hover: hover) and (pointer: fine)');
  var oppen = null;
  var oppnaTimer, stangTimer, rensTimer;

  // Ljus meny när man har rullat förbi toppen.
  // Ingen toppbild, eller husbild utan mörk toning på mobil: menyn är ljus från början.
  var smal = window.matchMedia('(max-width: 760px)');
  // Öppnas sidan med ett avsnitt i adressen (#modellerna) hoppar webbläsaren dit först när bilderna
  // laddat. Menyn är då ljus direkt, utan övergång, så att inget syns igenom den under tiden.
  var malHopp = false;
  try { var mal = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); malHopp = !!(mal && !mal.closest('.hero')); } catch (e) {}
  if (malHopp) { header.style.transition = 'none'; header.classList.add('is-solid'); window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { header.style.transition = ''; }); }); }
  function rullning(e) {
    if (e && e.type === 'scroll' && window.scrollY > 40) malHopp = false;
    var hero = document.querySelector('.hero');
    var ljusHero = hero && smal.matches && hero.querySelector('img[src*="/hus/"]') && hero.classList.contains('hero--sida');
    header.classList.toggle('is-solid', window.scrollY > 40 || malHopp || !hero || !!ljusHero);
  }
  window.addEventListener('scroll', function (e) { if (malHopp && window.scrollY <= 40 && document.readyState === 'complete') malHopp = false; rullning(e); }, { passive: true });
  // Hopp till ett avsnitt (#modellerna o.d.) sker utan rullningshändelse ibland: kolla igen då,
  // annars står menyn genomskinlig ovanpå sidan och det som ligger under syns igenom loggan.
  ['load', 'pageshow', 'hashchange', 'resize'].forEach(function (t) { window.addEventListener(t, rullning); });
  window.requestAnimationFrame(rullning);
  rullning();

  // Panelen börjar där menyraden börjar och slutar vid sidans högra kant.
  function placera() {
    var h = header.getBoundingClientRect();
    var n = nav.getBoundingClientRect();
    vp.style.left = Math.round(n.left - h.left - 16) + 'px';
  }

  function oppna(id) {
    window.clearTimeout(stangTimer);
    window.clearTimeout(rensTimer);
    if (oppen === id) return;
    placera();
    var ny = panels[id];
    Object.keys(panels).forEach(function (k) {
      panels[k].classList.toggle('is-active', k === id);
    });
    triggers.forEach(function (t) {
      t.setAttribute('aria-expanded', String(t.getAttribute('data-panel') === id));
    });
    header.classList.add('is-open');
    vp.setAttribute('aria-hidden', 'false');
    vp.style.height = ny.offsetHeight + 'px';
    oppen = id;
  }

  function stang() {
    window.clearTimeout(oppnaTimer);
    if (!oppen) return;
    oppen = null;
    vp.style.height = '0px';
    vp.setAttribute('aria-hidden', 'true');
    header.classList.remove('is-open');
    triggers.forEach(function (t) { t.setAttribute('aria-expanded', 'false'); });
    // Innehållet ligger kvar medan panelen glider upp, så stängningen blir en mjuk rörelse.
    window.clearTimeout(rensTimer);
    rensTimer = window.setTimeout(function () {
      if (!oppen) Object.keys(panels).forEach(function (k) { panels[k].classList.remove('is-active'); });
    }, 520);
  }

  triggers.forEach(function (t) {
    var id = t.getAttribute('data-panel');
    var oppnadVid = 0;
    t.addEventListener('click', function () {
      // Har musen just öppnat panelen ska klicket inte stänga den igen.
      if (oppen === id && !(hover.matches && Date.now() - oppnadVid < 700)) stang(); else oppna(id);
    });
    t.addEventListener('pointerenter', function () {
      if (!hover.matches) return;
      window.clearTimeout(oppnaTimer);
      window.clearTimeout(stangTimer);
      // Liten fördröjning första gången så menyn inte fladdrar upp när
      // musen bara passerar; direkt när en panel redan är öppen.
      oppnaTimer = window.setTimeout(function () { if (oppen !== id) oppnadVid = Date.now(); oppna(id); }, oppen ? 90 : 140);
    });
    t.addEventListener('pointerleave', function () { window.clearTimeout(oppnaTimer); });
  });

  // Vanliga länkar i menyraden stänger panelen när man går dit.
  Array.prototype.forEach.call(nav.querySelectorAll('a.main-nav__link'), function (a) {
    a.addEventListener('pointerenter', function () {
      if (!hover.matches || !oppen) return;
      stangTimer = window.setTimeout(stang, 120);
    });
  });

  header.addEventListener('pointerleave', function () {
    if (!hover.matches) return;
    stangTimer = window.setTimeout(stang, 260);
  });
  header.addEventListener('pointerenter', function () { window.clearTimeout(stangTimer); });
  // Musen inne i panelen: inga väntande byten eller stängningar.
  vp.addEventListener('pointerenter', function () { window.clearTimeout(stangTimer); window.clearTimeout(oppnaTimer); });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !oppen) return;
    var t = header.querySelector('.mm-trigger[data-panel="' + oppen + '"]');
    stang();
    if (t) t.focus();
  });
  document.addEventListener('click', function (e) {
    if (oppen && !header.contains(e.target)) stang();
  });
  window.addEventListener('resize', function () {
    if (oppen) { placera(); vp.style.height = panels[oppen].offsetHeight + 'px'; }
  });

  // Bilden byts mot länkens bild med en mjuk övertoning.
  Object.keys(panels).forEach(function (k) {
    var p = panels[k];
    var ram = p.querySelector('.mm-panel__ram');
    var bas = ram && ram.querySelector('img');
    var text = p.querySelector('figcaption');
    if (!ram || !bas || !text) return;
    var basSrc = bas.getAttribute('src');
    var basText = text.textContent;
    var bytTimer;

    var mal = basSrc;

    // Visar bilden för src. Bilder som redan laddats återanvänds, och bara den
    // senast pekade bilden tonas in, även om man drar musen snabbt över listan.
    function visa(src, t) {
      text.textContent = t;
      mal = src;
      var bild = null;
      Array.prototype.forEach.call(ram.querySelectorAll('img'), function (i) {
        if (i.getAttribute('src') === src) bild = i;
      });
      if (!bild) {
        bild = document.createElement('img');
        bild.alt = '';
        bild.src = src;
        ram.appendChild(bild);
      }
      var fram = function () {
        if (mal !== src) return;
        void bild.offsetWidth;
        Array.prototype.forEach.call(ram.querySelectorAll('img'), function (i) {
          i.classList.toggle('is-visible', i === bild);
        });
      };
      if (bild.complete && bild.naturalWidth) fram();
      else bild.addEventListener('load', fram, { once: true });
    }

    bas.classList.add('is-visible');
    Array.prototype.forEach.call(p.querySelectorAll('[data-bild]'), function (a) {
      a.addEventListener('pointerenter', function () {
        window.clearTimeout(bytTimer);
        visa(a.getAttribute('data-bild'), a.getAttribute('data-text'));
        p.classList.add('is-hovering');
      });
      a.addEventListener('focus', function () { visa(a.getAttribute('data-bild'), a.getAttribute('data-text')); });
    });
    p.querySelector('ul').addEventListener('pointerleave', function () {
      p.classList.remove('is-hovering');
      bytTimer = window.setTimeout(function () { visa(basSrc, basText); }, 400);
    });
    // Förladda bilderna när panelen visas första gången.
    p.addEventListener('transitionstart', function forladda() {
      Array.prototype.forEach.call(p.querySelectorAll('[data-bild]'), function (a) {
        var i = new Image(); i.src = a.getAttribute('data-bild');
      });
      p.removeEventListener('transitionstart', forladda);
    });
  });

  // Mobil: menyknappen fäller ut panelen.
  var knapp = header.querySelector('.menu-button');
  var mobil = document.getElementById('mobile-nav');
  if (!knapp || !mobil) return;
  var mobilInre = mobil.querySelector('.mobile-nav__inner') || mobil;
  mobilInre.inert = true;
  function mobilSatt(oppna) {
    mobilInre.inert = !oppna;
    knapp.setAttribute('aria-expanded', String(oppna));
    knapp.setAttribute('aria-label', oppna ? 'Stäng meny' : 'Öppna meny');
    knapp.classList.toggle('menu-button--open', oppna);
    header.classList.toggle('is-mobile-open', oppna);
    document.documentElement.style.overflow = oppna ? 'hidden' : '';
  }
  knapp.addEventListener('click', function () {
    mobilSatt(knapp.getAttribute('aria-expanded') !== 'true');
  });
  mobil.addEventListener('click', function (e) {
    if (e.target.closest('a')) mobilSatt(false);
  });
  // Stäng mobilmenyn med Escape och när skärmen blir bred (t.ex. surfplattan vrids).
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && knapp.getAttribute('aria-expanded') === 'true') { mobilSatt(false); knapp.focus(); }
  });
  var mobilBredd = window.matchMedia('(max-width: 1040px)');
  var ommatt = function () { if (!mobilBredd.matches && knapp.getAttribute('aria-expanded') === 'true') mobilSatt(false); rullning(); };
  if (mobilBredd.addEventListener) mobilBredd.addEventListener('change', ommatt);
  if (smal.addEventListener) smal.addEventListener('change', rullning);
})();
