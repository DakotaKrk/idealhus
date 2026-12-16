// Prototypen, dator: toppraden i Bygg online.
// Vänster: logga, husnamn och verktyg. Höger: priset och en ruta med stegmenyn (1 Hus … 9)
// där helskärm och stäng sitter inbyggda sist. "Begär offert" finns bara i sista steget.
(function start(n) {
  var flikar = document.querySelector('.bflikar-ram');
  var topp = document.querySelector('.btopp');
  var hoger = document.querySelector('.btopp__hoger');
  if (!flikar || !topp || !hoger) { if ((n || 0) < 100) setTimeout(function () { start((n || 0) + 1); }, 100); return; }
  var hemma = flikar.parentElement, efter = flikar.nextSibling;
  var pris = hoger.querySelector('.btopp__plats--pris');
  var hel = hoger.querySelector('.btopp__hel'), stang = hoger.querySelector('.btopp__stang');
  var hogerOrdning = Array.prototype.slice.call(hoger.children);
  var nav = document.createElement('div');
  nav.className = 'btopp__nav';
  var streck = document.createElement('span');
  streck.className = 'btopp__navstreck';
  streck.setAttribute('aria-hidden', 'true');
  var dator = matchMedia('(min-width: 761px)');
  var plats = function () {
    if (dator.matches) {
      if (flikar.parentElement === nav) return;
      if (pris) topp.appendChild(pris);
      nav.appendChild(flikar);
      nav.appendChild(streck);
      if (hel) nav.appendChild(hel);
      if (stang) nav.appendChild(stang);
      topp.appendChild(nav);
      document.body.classList.add('flikar-uppe');
    } else if (flikar.parentElement === nav) {
      hemma.insertBefore(flikar, efter && efter.parentElement === hemma ? efter : null);
      hogerOrdning.forEach(function (e) { hoger.appendChild(e); });
      nav.remove();
      document.body.classList.remove('flikar-uppe');
    }
  };
  plats();
  if (dator.addEventListener) dator.addEventListener('change', plats);
})(0);

// "från" före "Pris på förfrågan" blir fel – dölj ordet när paketet saknar pris.
(function () {
  var stada = function () {
    document.querySelectorAll('.kpris__belopp').forEach(function (b) {
      var fraga = /förfrågan/i.test(b.textContent);
      if (b.classList.contains('kpris__belopp--fraga') !== fraga) b.classList.toggle('kpris__belopp--fraga', fraga);
    });
  };
  var vantar = 0;
  new MutationObserver(function () { if (!vantar) vantar = setTimeout(function () { vantar = 0; stada(); }, 50); })
    .observe(document.body, { subtree: true, childList: true, characterData: true });
  stada();
})();

// Stegrutan uppe får exakt samma bredd och kanter som panelens innehåll under.
// Får stegnamnet inte plats visas bara siffrorna (valt steg blir vitt).
(function start(n) {
  var nav = document.querySelector('.btopp__nav');
  var panel = document.querySelector('.bpanel__steg');
  if (!nav || !panel) { if ((n || 0) < 100) setTimeout(function () { start((n || 0) + 1); }, 150); return; }
  var flikar = nav.querySelector('.bflikar');
  var mat = function () {
    if (!nav.isConnected || !nav.offsetParent) return;
    var inne = Array.prototype.find.call(document.querySelectorAll('.bsteg__inne'), function (e) { return e.offsetWidth; });
    var bredd = inne ? inne.offsetWidth : panel.clientWidth - 32;
    var pr = panel.getBoundingClientRect();
    var hoger = Math.round(window.innerWidth - pr.right + (pr.width - bredd) / 2);
    if (nav.style.width === bredd + 'px' && nav.parentElement.style.paddingRight === hoger + 'px') return;
    nav.style.width = bredd + 'px';
    nav.parentElement.style.setProperty('padding-right', hoger + 'px', 'important');
    nav.classList.remove('btopp__nav--kompakt');
    if (flikar && flikar.scrollWidth > flikar.clientWidth + 1) nav.classList.add('btopp__nav--kompakt');
  };
  new ResizeObserver(mat).observe(panel);
  window.addEventListener('resize', mat);
  setInterval(mat, 700);
  document.addEventListener('click', function (e) { if (e.target.closest('.bflik, .bpanel__fall, [data-steg]')) setTimeout(mat, 350); });
  mat();
})(0);

// Mätläge (?mat=1): tidsmärken för när slöjan öppnas, så att hack under kamerans entré kan mätas.
if (/[?&]mat=1/.test(location.search)) (function () {
  var el = document.querySelector('[data-bintro]');
  if (!el) return;
  new MutationObserver(function () {
    if (el.classList.contains('bintro--ut') && !performance.getEntriesByName('slojan').length) performance.mark('slojan');
  }).observe(el, { attributes: true, attributeFilter: ['class'] });
  var l = document.querySelector('.ritare__laddar');
  if (l) new MutationObserver(function () { if (l.classList.contains('klar') && !performance.getEntriesByName('klar').length) performance.mark('klar'); }).observe(l, { attributes: true, attributeFilter: ['class'] });
})();

// Mätläge (?mat=1): tid i WebGL-anropen per bildruta, så att det som hackar i början syns
if (/[?&]mat=1/.test(location.search) && window.WebGL2RenderingContext) (function () {
  var P = WebGL2RenderingContext.prototype, nu = function () { return performance.now(); };
  var ram = {}, logg = window.__glLogg = [];
  ['linkProgram', 'compileShader', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texStorage2D', 'compressedTexImage2D', 'generateMipmap', 'bufferData', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'readPixels', 'clear', 'useProgram', 'uniformMatrix4fv', 'bindFramebuffer', 'blitFramebuffer', 'getUniformLocation', 'getActiveUniform', 'getAttribLocation', 'getError', 'finish', 'flush', 'clientWaitSync', 'fenceSync'].forEach(function (n) {
    var org = P[n]; if (typeof org !== 'function') return;
    P[n] = function () { var t = nu(); try { return org.apply(this, arguments); } finally { var d = nu() - t; var r = ram[n] || (ram[n] = [0, 0]); r[0] += d; r[1]++; } };
  });
  var sist = nu();
  (function f(t) {
    var d = t - sist; sist = t;
    if (d > 40) {
      var top = Object.keys(ram).map(function (k) { return [k, ram[k][0], ram[k][1]]; }).filter(function (x) { return x[1] > 3 || x[0] === 'linkProgram'; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5)
        .map(function (x) { return x[0] + ' ' + Math.round(x[1]) + 'ms×' + x[2]; }).join(', ');
      logg.push(Math.round(t) + ' ruta ' + Math.round(d) + 'ms: ' + top);
    }
    ram = {};
    requestAnimationFrame(f);
  })(nu());
})();
