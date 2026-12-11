// Prototypen räknas inte som besök i sajtens statistik.
(function () {
  var stopp = function (u) { return /besok\.php/.test(String(u && u.url || u)); };
  if (navigator.sendBeacon) { var sb = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function (u, d) { return stopp(u) ? true : sb(u, d); }; }
  if (window.fetch) { var fe = window.fetch.bind(window); window.fetch = function (u, o) { return stopp(u) ? Promise.resolve(new Response('', { status: 204 })) : fe(u, o); }; }
})();
// Prototypen: rakare hörn i Bygg online. Husritarens egna stilmallar har kapslar
// (999px) och stora rundningar (10–28px); här skrivs de om till nya layoutens
// minimala rundning, 6px. Runda ikonknappar (50%) får samma 6px; små prickar ser ändå runda ut.
// Prototypen har <base href="../">. Ritaren skriver sina val i adressen med "?..." och då
// skulle adressen hamna på sajtens rot. Här hålls adressen kvar på prototypens sida.
(function () {
  var sida = location.pathname;
  ['replaceState', 'pushState'].forEach(function (namn) {
    var orig = history[namn].bind(history);
    history[namn] = function (s, t, u) {
      if (typeof u === 'string' && /^[?#]/.test(u)) u = sida + (u[0] === '#' ? location.search : '') + u;
      return orig(s, t, u);
    };
  });
  var lr = location.replace.bind(location);
  try { location.replace = function (u) { if (typeof u === 'string' && /^[?#]/.test(u)) u = sida + u; return lr(u); }; } catch (e) {}
})();
(function () {
  var klara = new WeakSet();
  var fixa = function (v) {
    return v.replace(/(\d+(?:\.\d+)?)(px|%)/g, function (m, n, e) { n = parseFloat(n); return (e === 'px' ? n >= 9 : n >= 20) ? '6px' : m; });
  };
  var egenskaper = ['border-radius', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius'];
  var gaIgenom = function (regler) {
    for (var i = 0; i < regler.length; i++) {
      var r = regler[i];
      if (r.cssRules && !r.style) { gaIgenom(r.cssRules); continue; }
      if (r.cssRules) gaIgenom(r.cssRules);
      if (!r.style) continue;
      if (r.style.getPropertyValue('animation-name') || r.style.getPropertyValue('animation') || /snurr|spinner|laddar|ring/.test(r.selectorText || '')) continue;
      egenskaper.forEach(function (p) {
        var v = r.style.getPropertyValue(p);
        if (v && /px|%/.test(v)) r.style.setProperty(p, fixa(v), r.style.getPropertyPriority(p));
      });
    }
  };
  var kor = function () {
    Array.prototype.forEach.call(document.styleSheets, function (s) {
      if (klara.has(s) || (s.href && /prototyp\/|fonts\.googleapis/.test(s.href))) return;
      try { gaIgenom(s.cssRules); klara.add(s); } catch (e) {}
    });
  };
  document.addEventListener('DOMContentLoaded', kor);
  addEventListener('load', kor);
  var vantar = 0;
  new MutationObserver(function () { if (!vantar) vantar = setTimeout(function () { vantar = 0; kor(); }, 200); }).observe(document.head, { childList: true });
  setTimeout(kor, 1500);
})();
