/* Bygg online-plattan: visar den riktiga Bygg online live i 3D (inbäddad) när plattan syns.
   Välj hus i listan så byts huset i 3D:n och knappen öppnar Bygg online med rätt hus.
   Planlösningsbilden ligger kvar under tills 3D:n har laddat, och används om 3D inte går att visa. */
(function () {
  var ADRESS = 'prototyp/bygg-online.html?inbaddad=1&modell=';
  var MOTOR = '20261216g';   // samma version som prototyp/bygg-online.html läser in
  // Allt stannar i prototypen: offert och kontakt från 3D:n går till samma sajts egna sidor
  var SAJT = (location.pathname.match(/prototyp-ny\/(?:som-)?([a-z]+)/) || [])[1] || 'alvsbyhus';
  var EGEN = 'prototyp-ny/' + SAJT + '/bygg-online.html?modell=';
  // Bygg online i sajtens färger och typsnitt (ramen är samma motor på alla sajter)
  var TEMA = {
    alvsbyhus:    { prim: '#2f6a4c', fokus: '#24553c', acc: '#e8b85c', yta: '#f7f6f1', svag: '#eeede5', scen: '#eeede5', text: '#1f3a2d', rub: '"Poppins",sans-serif', f: '"Overpass",system-ui,sans-serif', r: '16px' },
    fiskarheden:  { prim: '#3f6650', fokus: '#2e4a3c', acc: '#b8664a', yta: '#f4efe6', svag: '#e4ece3', scen: '#eef2ec', text: '#2e3832', rub: '"Nunito Sans",system-ui,sans-serif', f: '"Lato",system-ui,sans-serif', r: '6px' },
    husverket:    { prim: '#3d2c21', fokus: '#3d2c21', acc: '#a4552f', yta: '#f7efe4', svag: '#efe2d1', scen: '#f3ebe0', text: '#3d2c21', rub: '"Jost",sans-serif', f: '"DM Sans",system-ui,sans-serif', r: '8px' },
    myresjohus:   { prim: '#00524d', fokus: '#003f3b', acc: '#cdece2', yta: '#ececE7', svag: '#e4e4de', scen: '#e7e7e1', text: '#403d3d', rub: '"Libre Caslon Text",Georgia,serif', f: '"Inter",system-ui,sans-serif', r: '4px' },
    sommarnojen:  { prim: '#7d2304', fokus: '#5c1a03', acc: '#ece2d7', yta: '#fffaf6', svag: '#f4ece3', scen: '#f4ece3', text: '#2b2420', rub: '"Hanken Grotesk",system-ui,sans-serif', f: '"Hanken Grotesk",system-ui,sans-serif', r: '4px' },
    sorselestugan:{ prim: '#008869', fokus: '#006b53', acc: '#7fb800', yta: '#f7f7f7', svag: '#f0f0f0', scen: '#eef2f0', text: '#2a2b2a', rub: '"Montserrat",system-ui,sans-serif', f: '"Montserrat",system-ui,sans-serif', r: '8px' }
  }[SAJT];
  // Allt som 3D:n länkar till går till samma sajts egna sidor, aldrig till den gamla prototypen eller live-sajten
  var EGNA = /^(kontakt|offert|priser|attefallshus|fritidshus|proffs|attefallshus-regler|aga-och-hyra-ut|vad-far-jag-bygga|sa-fungerar-det|om-oss|integritetspolicy|attefallshus-stockholm|vad-kostar-ett-attefallshus|attefallshus-eller-friggebod|bo-i-attefallshus-aret-runt|fritidshus-bygglov|grund-attefallshus|prefab-hus-modulhus|attefallshus-50-kvm|attefallshus-med-bastu|kupa-30|kupa-40|sadel-50|pulpet-70|sadel-90|fabriken|hus)$/;
  function egenAdress(href) {
    var u; try { u = new URL(href, location.href); } catch (e) { return null; }
    if (u.origin !== location.origin) return null;
    if (/\/prototyp-ny\//.test(u.pathname)) return null;
    var namn = (u.pathname.split('/').pop() || '').replace(/\.html$/, '');
    var q = new URLSearchParams(u.search); q.delete('inbaddad'); var qs = q.toString() ? '?' + q.toString() : '';
    if (namn === 'rita-hus' || namn === 'bygg-online') return 'prototyp-ny/' + SAJT + '/bygg-online.html' + qs;
    if (namn === '' || namn === 'index') return 'prototyp-ny/som-' + SAJT + '.html';
    // Begär offert i ritaren bär med sig det ritade huset: det ska till offertsidan, inte till kontaktsidan
    if (namn === 'kontakt' && q.get('modell')) return 'prototyp-ny/' + SAJT + '/offert.html' + qs;
    if (EGNA.test(namn)) return 'prototyp-ny/' + SAJT + '/' + namn + '.html' + qs + u.hash;
    if (namn === 'hus' || namn === 'vara-hus') return 'prototyp-ny/' + SAJT + '/hus.html';
    // sidor som förslaget inte har en egen version av (t.ex. inloggningen): stanna i förslaget, på startsidan
    if (/\.html$/.test(u.pathname) || /\/$/.test(u.pathname)) return 'prototyp-ny/som-' + SAJT + '.html';
    return null;
  }
  function klaIRamen(ram) {
    var d; try { d = ram.contentDocument; } catch (e) { return; }
    if (!d || !d.head) return;
    // Yasmine och Linnéa: taket heter Tak med kupa i modellvalet
    d.querySelectorAll('.kmodell__text small').forEach(function (s) { if (/^Sadeltak, kupa$/.test(s.textContent.trim())) s.textContent = 'Tak med kupa'; });
    if (TEMA && !d.getElementById('sajt-tema')) {
      document.querySelectorAll('link[href*="fonts.googleapis"],link[href*="fonts/"][rel="stylesheet"]').forEach(function (l) { var n = d.createElement('link'); n.rel = 'stylesheet'; n.href = l.href; d.head.appendChild(n); });
      var t = TEMA, st = d.createElement('style'); st.id = 'sajt-tema';
      st.textContent = 'html:root{--i-prim:' + t.prim + '!important;--k-fokus:' + t.fokus + '!important;--k-accent:' + t.acc + '!important;--virke:' + t.acc + ';--k-yta:' + t.yta + '!important;--k-svag:' + t.svag + '!important;--k-scen:' + t.scen + '!important;--k-text:' + t.text + '!important;'
        + '--serif:' + t.rub + '!important;--sans:' + t.f + '!important;--knappfont:' + t.f + '!important;--k-r-s:' + t.r + '!important;--i-r-kort:' + t.r + '!important}'
        + 'html:root body{font-family:' + t.f + '!important;color:' + t.text + '}'
        // infälld panel: stegraden uppe behåller sin bredd (verktyget mäter den annars mot den dolda panelen och får noll)
        + 'html.byggapp.bpanel-dold body.flikar-uppe .btopp__nav,html.byggapp.bpanel-ut body.flikar-uppe .btopp__nav{width:auto!important}'
        // sista steget: en Begär offert räcker, den fasta nere; den extra i sammanfattningen döljs
        + '.ksumma>a.kf__knapp--bred{display:none!important}';
      d.head.appendChild(st);
    }
    if (!d.documentElement.dataset.egnaLankar) {
      d.documentElement.dataset.egnaLankar = '1';
      d.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href]');
        if (!a || a.hasAttribute('data-full') || /^(#|mailto:|tel:|javascript:)/.test(a.getAttribute('href'))) return;
        var ny = egenAdress(a.href); if (!ny) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (a.target === '_blank') window.open(ny, '_blank', 'noopener'); else location.href = ny;
      }, true);
      d.addEventListener('submit', function (e) {
        var f = e.target; var ny = f && f.action && egenAdress(f.action); if (!ny || (f.method || '').toLowerCase() === 'post') return;
        e.preventDefault(); var q = new URLSearchParams(new FormData(f)).toString(); location.href = ny + (q ? (ny.indexOf('?') < 0 ? '?' : '&') + q : '');
      }, true);
      try { var w = ram.contentWindow, oppna = w.open; w.open = function (href, mal, f) { var ny = href && egenAdress(href); return ny ? window.open(ny, mal || '_blank', 'noopener') : oppna.apply(w, arguments); }; } catch (e) {}
    }
    // "Öppna" tar huset med valen till sajtens egen Bygg online-sida, i ett nytt fönster
    var full = d.querySelector('[data-full]');
    if (full && !full.dataset.egen) {
      full.dataset.egen = '1';
      if (/bygg-online\.html$/.test(location.pathname)) { full.hidden = true; full.style.display = 'none'; }
      for (var i = 0; i < full.childNodes.length; i++) if (full.childNodes[i].nodeType === 3) full.childNodes[i].nodeValue = 'Öppna i nytt fönster';
      full.addEventListener('click', function (e) {
        e.preventDefault(); e.stopImmediatePropagation();
        var q = (full.href.split('?')[1] || '');
        window.open('prototyp-ny/' + SAJT + '/bygg-online.html' + (q ? '?' + q : ''), '_blank', 'noopener');
      }, true);
    }
  }
  // Rita ditt hus direkt: sidan är bara ritverktyget, i sajtens färger. Krysset går tillbaka dit man kom ifrån.
  var rita = document.querySelector('iframe[data-rita]');
  if (rita) {
    var tack = document.querySelector('[data-rita-tack]');
    function tillbaka() {
      var r = document.referrer, mal = 'prototyp-ny/som-' + SAJT + '.html';
      try { var u = new URL(r); if (u.origin === location.origin && /\/prototyp-ny\//.test(u.pathname) && !/bygg-online\.html$/.test(u.pathname)) mal = r; } catch (e) {}
      if (tack) tack.classList.remove('borta');
      location.href = mal;
    }
    rita.addEventListener('load', function () {
      var w, dok;
      try { w = rita.contentWindow; dok = rita.contentDocument; if (!dok || w.location.href === 'about:blank') return; } catch (e) { return; }
      if (!/\/prototyp\/bygg-online\.html$/.test(w.location.pathname)) { var ny = /\/rita-hus\.html$/.test(w.location.pathname) ? null : egenAdress(w.location.href); if (ny) location.href = ny; else tillbaka(); return; }
      klaIRamen(rita);
      var x = dok.querySelector('[data-bstang]');
      if (x) { x.removeAttribute('data-bstang'); x.setAttribute('aria-label', 'Stäng Rita ditt hus'); x.addEventListener('click', function (e) { e.preventDefault(); tillbaka(); }); }
      w.addEventListener('pagehide', function () { if (tack) tack.classList.remove('borta'); });
      // täckskivan tonas bort när verktyget har ritat sin första bild
      w.requestAnimationFrame(function () { w.requestAnimationFrame(function () { if (tack) tack.classList.add('borta'); try { rita.focus(); } catch (e) {} }); });
    });
    var q = new URLSearchParams(location.search); q.delete('inbaddad'); if (!q.get('modell')) q.set('modell', 'pulpet-70');
    if (!q.get('intro')) q.set('intro', '0');   // huset står färdigt när verktyget öppnas (motorns eget läge), i stället för att byggas upp bit för bit
    rita.src = 'prototyp/bygg-online.html?' + q.toString();
    addEventListener('pageshow', function (e) { if (e.persisted && tack) tack.classList.add('borta'); });
    return;
  }
  // Ritverktyget hämtas i förväg när man närmar sig en knapp dit, så att det öppnas utan väntan
  var hamtat = false;
  function forhamta(e) {
    var a = e.target.closest && e.target.closest('a[href*="/bygg-online.html"]');
    if (!a || hamtat) return; hamtat = true;
    if (navigator.connection && navigator.connection.saveData) return;
    ['prototyp-ny/' + SAJT + '/bygg-online.html', 'husritare.js?v=' + MOTOR, 'vendor/three/three.module.min.js'].forEach(function (h) {
      var l = document.createElement('link'); l.rel = 'prefetch'; l.href = h; document.head.appendChild(l);
    });
  }
  document.addEventListener('pointerover', forhamta, { passive: true });
  document.addEventListener('touchstart', forhamta, { passive: true });
  document.querySelectorAll('[data-platta]').forEach(function (p) {
    var yta = p.querySelector('.platta-bo__yta'), img = yta.querySelector('img'), knapp = p.querySelector('.platta-bo__knapp');
    var ram = null;
    // På Bygg online-sidan själv skulle knappen bara ladda om samma sida: där visar den 3D:n i helskärm
    if (/bygg-online\.html$/.test(location.pathname) && knapp) {
      var txt = [].filter.call(knapp.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); })[0];
      if (txt) txt.nodeValue = ' Rita ditt hus'; knapp.setAttribute('aria-label', 'Rita ditt hus i helskärm');
      var stil = document.createElement('style');
      stil.textContent = '.platta-bo__yta.platta-stor{position:fixed!important;inset:0!important;z-index:9999!important;width:auto!important;height:auto!important;max-width:none!important;aspect-ratio:auto!important;margin:0!important;border-radius:0!important}'
        + '.platta-bo__yta.platta-stor iframe{top:0!important;width:100%!important;height:100%!important}.platta-bo__yta.platta-stor .platta-bo__knapp{display:none!important}html.platta-las,html.platta-las body{overflow:hidden!important}';
      document.head.appendChild(stil);
      function stor(pa) {
        yta.classList.toggle('platta-stor', pa); document.documentElement.classList.toggle('platta-las', pa);
        if (txt) txt.nodeValue = pa ? ' Stäng' : ' Rita ditt hus';
        knapp.setAttribute('aria-label', pa ? 'Stäng ritverktyget' : 'Rita ditt hus i helskärm');
      }
      // Knappen tar en in i ritverktyget (där man ritar huset), i helskärm på samma sajt
      var inbaddadSrc = null;
      function stang() { stor(false); if (ram && inbaddadSrc) { ram.src = inbaddadSrc; inbaddadSrc = null; } }
      knapp.addEventListener('click', function (e) {
        e.preventDefault();
        if (yta.classList.contains('platta-stor')) { stang(); return; }
        if (!ram) ladda(vald().dataset.modell);
        var q = '';
        try { var f = ram.contentDocument.querySelector('[data-full]'); q = f ? (f.getAttribute('href').split('?')[1] || '') : ''; } catch (x) {}
        if (!q) q = 'modell=' + vald().dataset.modell;
        inbaddadSrc = ram.src;
        if (!ram.dataset.krysset) {
          ram.dataset.krysset = '1';
          // ritverktygets eget kryss (och Esc) stänger helskärmen och visar 3D:n igen
          ram.addEventListener('load', function () {
            try {
              if (yta.classList.contains('platta-stor') && /\/rita-hus\.html$/.test(ram.contentWindow.location.pathname)) { stang(); return; }
              ram.contentDocument.addEventListener('click', function (ev) {
                if (yta.classList.contains('platta-stor') && ev.target.closest && ev.target.closest('.btopp__stang')) { ev.preventDefault(); ev.stopImmediatePropagation(); stang(); }
              }, true);
              ram.contentDocument.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && yta.classList.contains('platta-stor')) stang(); });
            } catch (x) {}
          });
        }
        ram.src = 'prototyp/bygg-online.html?' + q;
        stor(true);
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && yta.classList.contains('platta-stor')) stang(); });
    }
    var qm = new URLSearchParams(location.search).get('modell');
    if (qm && /bygg-online\.html$/.test(location.pathname)) p.querySelectorAll('.platta-bo__lista button').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.modell === qm); });
    function vald() { return p.querySelector('.platta-bo__lista button[aria-pressed="true"]') || p.querySelector('.platta-bo__lista button'); }
    function ladda(modell) {
      yta.classList.add('laddar');
      if (!ram) {
        ram = document.createElement('iframe');
        ram.title = 'Bygg online i 3D';
        ram.setAttribute('allow', 'fullscreen');
        ram.addEventListener('load', function () { klaIRamen(ram); try { var u = ram.contentWindow.location; if (!/\/prototyp\/(bygg-online|rita-hus)\.html$/.test(u.pathname)) { var ny = egenAdress(u.href); if (ny) { location.href = ny; return; } } } catch (e) {} setTimeout(function () { yta.classList.remove('laddar'); yta.classList.add('live'); }, 400); });
        yta.appendChild(ram);
      }
      var extra = '';
      if (/bygg-online\.html$/.test(location.pathname)) { var q0 = new URLSearchParams(location.search); q0.delete('modell'); q0.delete('inbaddad'); extra = q0.toString() ? '&' + q0.toString() : ''; }
      ram.src = ADRESS + modell + extra;
    }
    // ladda 3D:n först när plattan närmar sig skärmen (den är tung)
    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (poster) {
        if (poster.some(function (x) { return x.isIntersecting; })) { obs.disconnect(); ladda(vald().dataset.modell); }
      }, { rootMargin: '200px 0px' });
      obs.observe(yta);
    }
    p.querySelectorAll('.platta-bo__lista button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-pressed') === 'true') return;
        p.querySelectorAll('.platta-bo__lista button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        knapp.href = EGEN + b.dataset.modell;
        img.src = b.dataset.plan; img.alt = 'Planlösning för ' + b.dataset.namn;
        if (ram) ladda(b.dataset.modell);
      });
    });
  });
})();


/* Hopplänkar (#namn) stannar på sidan: sidorna har en base-tagg som annars skickar dem till startsidan */
document.addEventListener('click', function (e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  var a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a) return;
  var id = decodeURIComponent(a.getAttribute('href').slice(1));
  var mal = id && document.getElementById(id);
  if (!mal) return;
  e.preventDefault();
  var topp = 0;
  document.querySelectorAll('header, .sidhuvud, [class*="topp"]').forEach(function (h) {
    var cs = getComputedStyle(h), r = h.getBoundingClientRect();
    if ((cs.position === 'fixed' || cs.position === 'sticky') && r.top <= 0 && r.bottom > topp && r.height < 200) topp = r.bottom;
  });
  var y = mal.getBoundingClientRect().top + scrollY - topp - 16;
  scrollTo({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  history.replaceState(null, '', location.pathname + location.search + '#' + id);
});

/* Husverket: mejllänkar öppnar mejlprogrammet som vanligt och kopierar dessutom adressen,
   så att den som saknar mejlprogram på datorn ändå kan klistra in den i sin webbmejl */
(function () {
  if (!/prototyp-ny\/(som-)?husverket/.test(location.pathname)) return;
  var ruta, tid;
  function visa(text) {
    if (!ruta) {
      ruta = document.createElement('div'); ruta.setAttribute('role', 'status'); ruta.setAttribute('aria-live', 'polite');
      ruta.style.cssText = 'position:fixed;left:50%;bottom:24px;z-index:9999;max-width:calc(100vw - 32px);padding:12px 18px;border-radius:12px;background:#3d2c21;color:#fffaf3;font:500 15px/1.4 "DM Sans",system-ui,sans-serif;box-shadow:0 10px 30px rgba(61,44,33,.25);opacity:0;transform:translate(-50%,8px);transition:opacity .2s cubic-bezier(.23,1,.32,1),transform .2s cubic-bezier(.23,1,.32,1);pointer-events:none;text-align:center';
      document.body.appendChild(ruta);
    }
    ruta.textContent = text;
    requestAnimationFrame(function () { ruta.style.opacity = '1'; ruta.style.transform = 'translate(-50%,0)'; });
    clearTimeout(tid); tid = setTimeout(function () { ruta.style.opacity = '0'; ruta.style.transform = 'translate(-50%,8px)'; }, 4500);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="mailto:"]'); if (!a) return;
    var adr = decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]);
    if (!adr || !navigator.clipboard || !navigator.clipboard.writeText) return;
    navigator.clipboard.writeText(adr).then(function () { visa('Mejladressen är kopierad: ' + adr); }, function () {});
  });
})();
