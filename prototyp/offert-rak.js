// Prototypen räknas inte som besök i sajtens statistik.
(function () {
  var stopp = function (u) { return /besok\.php/.test(String(u && u.url || u)); };
  if (navigator.sendBeacon) { var sb = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function (u, d) { return stopp(u) ? true : sb(u, d); }; }
  if (window.fetch) { var fe = window.fetch.bind(window); window.fetch = function (u, o) { return stopp(u) ? Promise.resolve(new Response('', { status: 204 })) : fe(u, o); }; }
})();
// Prototypen: rakare hörn på offertsidan (offert.css har 10–28px). Kapslar på knappar får vara kvar.
(function () {
  var kor = function () {
    Array.prototype.forEach.call(document.styleSheets, function (s) {
      if (!s.href || !/\/offert\.css|\/glas\.css/.test(s.href) || /prototyp\//.test(s.href)) return;
      try {
        (function g(r) { for (var i = 0; i < r.length; i++) { var x = r[i]; if (x.cssRules) g(x.cssRules); if (!x.style) continue;
          var v = x.style.getPropertyValue('border-radius');
          if (v && /px/.test(v) && !/999/.test(v)) x.style.setProperty('border-radius', v.replace(/(\d+(?:\.\d+)?)px/g, function (m, n) { return parseFloat(n) >= 9 ? '6px' : m; }), x.style.getPropertyPriority('border-radius'));
        } })(s.cssRules);
      } catch (e) {}
    });
  };
  document.addEventListener('DOMContentLoaded', kor);
})();
