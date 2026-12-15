/* Ahmed – chattbubbla för Husverket-prototypen.
   Svarar bara med frågor och svar som redan står på sajten (husverket/ahmed.json, byggs av _bygg-undersidor.py).
   Hittar han inget säkert svar hänvisar han till kontaktsidan i stället för att gissa. */
(function () {
  if (window.__ahmed) return; window.__ahmed = 1;
  var BAS = 'prototyp-ny/husverket/';
  var FORSLAG = ['Behöver jag bygglov?', 'Vad kostar ett attefallshus?', 'Hur lång tid tar det?', 'Vad ingår i priset?'];
  var STOPP = ('och att det som en på är av för med till den har de inte om ett vi jag du man kan ska får vad hur var vilken vilka vilket '
    + 'när finns mitt min mina ni er era ert hus huset husen sig så eller men från ha behöver behövs måste vill skulle gör göra').split(' ');
  var data = null, laddar = null;

  var css = ''
    + '.ah-knapp{position:fixed;right:20px;bottom:20px;z-index:90;display:flex;align-items:center;gap:10px;padding:6px 18px 6px 6px;border:0;border-radius:999px;background:#3d2c21;color:#fff;font:500 15px/1 var(--text,system-ui);box-shadow:0 10px 30px rgba(61,44,33,.28);cursor:pointer;transition:transform .16s ease-out,box-shadow .2s ease}'
    + '.ah-knapp{transition:transform .16s ease-out,box-shadow .2s ease,opacity .4s cubic-bezier(.23,1,.32,1),translate .4s cubic-bezier(.23,1,.32,1),visibility 0s}.ah-knapp.ah-vantar{opacity:0;translate:0 12px;visibility:hidden;pointer-events:none;transition:none}.ah-logga{display:block;translate:0 -1px}'
    + '.ah-knapp:hover{box-shadow:0 14px 36px rgba(61,44,33,.34)}.ah-knapp:active{transform:scale(.97)}'
    + '.ah-knapp:focus-visible,.ah-panel :focus-visible{outline:2px solid #a4552f;outline-offset:2px}'
    + '.ah-ava{flex:none;width:40px;height:40px;border-radius:50%;background:#a4552f;color:#fff;display:grid;place-items:center;font:500 17px/1 var(--rubrik,var(--text,system-ui));position:relative}'
    + '.ah-ava::after{content:"";position:absolute;right:0;bottom:1px;width:10px;height:10px;border-radius:50%;background:#7fb685;box-shadow:0 0 0 2px #3d2c21}'
    + '.ah-panel .ah-ava::after{box-shadow:0 0 0 2px #fcf6ee}'
    + '.ah-panel{position:fixed;right:20px;bottom:20px;z-index:91;width:380px;max-width:calc(100vw - 40px);height:min(600px,calc(100svh - 40px));display:flex;flex-direction:column;background:#fcf6ee;color:#3d2c21;border-radius:18px;box-shadow:0 24px 60px rgba(61,44,33,.28);overflow:hidden;font:400 15px/1.5 var(--text,system-ui);transform-origin:bottom right;transition:opacity .2s cubic-bezier(.23,1,.32,1),transform .2s cubic-bezier(.23,1,.32,1)}'
    + '.ah-panel[hidden]{display:flex;visibility:hidden;opacity:0;transform:scale(.96) translateY(8px);pointer-events:none}'
    + '.ah-topp{display:flex;align-items:center;gap:12px;padding:14px 14px 14px 18px;background:#f7efe4;border-bottom:1px solid #e4d6c4}'
    + '.ah-namn{font:500 17px/1.2 var(--rubrik,var(--text,system-ui))}.ah-under{font-size:12.5px;color:#6b5242}'
    + '.ah-stang{margin-left:auto;width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:#3d2c21;cursor:pointer;display:grid;place-items:center}.ah-stang:hover{background:#efe2d1}'
    + '.ah-logg{flex:1;overflow-y:auto;padding:18px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}'
    + '.ah-msg{max-width:88%;padding:10px 14px;border-radius:16px;word-wrap:break-word}'
    + '.ah-msg a{color:#a4552f;text-decoration:underline;text-underline-offset:2px}'
    + '.ah-fran{align-self:flex-start;background:#fff;border:1px solid #ecdfcf;border-bottom-left-radius:5px}'
    + '.ah-till{align-self:flex-end;background:#3d2c21;color:#fff;border-bottom-right-radius:5px}'
    + '.ah-kalla{display:block;margin-top:8px;font-size:13px}'
    + '.ah-chips{display:flex;flex-wrap:wrap;gap:6px;align-self:flex-start;max-width:100%}'
    + '.ah-chip{border:1px solid #d9c3a8;background:transparent;color:#3d2c21;border-radius:999px;padding:7px 12px;font:inherit;font-size:13.5px;cursor:pointer;text-align:left;transition:background .15s ease}.ah-chip:hover{background:#efe2d1}'
    + '.ah-skriver{align-self:flex-start;display:flex;gap:4px;padding:14px 16px}.ah-skriver i{width:6px;height:6px;border-radius:50%;background:#b0895c;animation:ah-p 1s infinite ease-in-out}.ah-skriver i:nth-child(2){animation-delay:.15s}.ah-skriver i:nth-child(3){animation-delay:.3s}'
    + '@keyframes ah-p{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}'
    + '.ah-form{display:flex;gap:8px;padding:12px;border-top:1px solid #e4d6c4;background:#fcf6ee}'
    + '.ah-form input{flex:1;min-width:0;border:1px solid #d9c3a8;border-radius:999px;padding:11px 16px;font:inherit;font-size:16px;background:#fff;color:#3d2c21}'
    + '.ah-form input:focus{outline:none;border-color:#a4552f}'
    + '.ah-skicka{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:#a4552f;color:#fff;cursor:pointer;display:grid;place-items:center;transition:transform .16s ease-out}.ah-skicka:active{transform:scale(.95)}'
    + '.ah-not{padding:0 14px 10px;font-size:11.5px;color:#8a7262;text-align:center;background:#fcf6ee}'
    + '.ah-bort{position:fixed;right:12px;bottom:58px;z-index:90;width:24px;height:24px;padding:0;border:1px solid #e4d6c4;border-radius:50%;background:#fffaf3;color:#3d2c21;cursor:pointer;display:grid;place-items:center;box-shadow:0 2px 8px rgba(61,44,33,.2);transition:opacity .4s cubic-bezier(.23,1,.32,1),transform .16s ease-out}'
    + '.ah-bort::before{content:"";position:absolute;inset:-10px}.ah-bort:hover{background:#efe2d1}.ah-bort:active{transform:scale(.92)}.ah-bort:focus-visible{outline:2px solid #a4552f;outline-offset:2px}'
    + '.ah-knapp.ah-vantar+.ah-bort{opacity:0;visibility:hidden}body.ah-oppen .ah-bort,body:has(.lada.oppen) .ah-bort{display:none}'
    + '@media (max-width:560px){.ah-bort{right:6px;bottom:52px}}'
    + '@media (min-width:981px){body:has(.hv-panel) .ah-knapp{right:auto;left:76px}body:has(.hv-panel) .ah-bort{right:auto;left:68px}}'
    + 'body.ah-oppen .ah-knapp{opacity:0;pointer-events:none}'
    + 'body:has(.lada.oppen) .ah-knapp{display:none}'
    + '@media (max-width:560px){.ah-knapp{right:14px;bottom:14px;padding-right:6px}.ah-knapp .ah-text{display:none}'
    + '.ah-panel{right:0;bottom:0;width:100%;max-width:none;height:min(86svh,640px);border-radius:18px 18px 0 0;transform-origin:bottom center}}'
    + '@media (prefers-reduced-motion:reduce){.ah-panel,.ah-knapp{transition:none}.ah-skriver i{animation:none}}';

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function bygg() {
    var st = el('style'); st.textContent = css; document.head.appendChild(st);

    var knapp = el('button', 'ah-knapp'); knapp.type = 'button';
    knapp.setAttribute('aria-label', 'Fråga oss, öppna chatten'); knapp.setAttribute('aria-expanded', 'false');
    knapp.innerHTML = '<span class="ah-ava" aria-hidden="true"><svg class="ah-logga" viewBox="0 0 260 252" width="22" height="21" fill="currentColor" aria-hidden="true"><path d="M0 112 145 0l115 103v26L145 27 0 138z"/><path d="M30 100h30v152H30zM95 80h30v142h135v30H95zM170 138h22v22h-22zM198 138h22v22h-22zM170 166h22v22h-22zM198 166h22v22h-22z"/></svg></span><span class="ah-text">Fråga oss</span>';

    var panel = el('section', 'ah-panel'); panel.hidden = true;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Chatt med Legohus');
    panel.innerHTML = '<div class="ah-topp"><span class="ah-ava" aria-hidden="true"><svg class="ah-logga" viewBox="0 0 260 252" width="22" height="21" fill="currentColor" aria-hidden="true"><path d="M0 112 145 0l115 103v26L145 27 0 138z"/><path d="M30 100h30v152H30zM95 80h30v142h135v30H95zM170 138h22v22h-22zM198 138h22v22h-22zM170 166h22v22h-22zM198 166h22v22h-22z"/></svg></span><div><div class="ah-namn">Legohus</div><div class="ah-under">Svarar utifrån våra guider</div></div>'
      + '<button type="button" class="ah-stang" aria-label="Stäng chatten"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="1.6" fill="none"><path d="M1 1l12 12M13 1 1 13"/></svg></button></div>'
      + '<div class="ah-logg" aria-live="polite"></div>'
      + '<form class="ah-form"><input type="text" name="q" placeholder="Skriv din fråga …" autocomplete="off" aria-label="Din fråga" maxlength="200">'
      + '<button class="ah-skicka" type="submit" aria-label="Skicka"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form>'
      + '<div class="ah-not">Automatiska svar från sajtens texter. Inget sparas.</div>';

    // Knappen kommer fram 20 sekunder efter att besökaren kom in på sajten (räknas en gång per besök, inte per sida)
    var kvar = 0;
    try { var t0 = +sessionStorage.getItem('ah-start'); if (!t0) { t0 = Date.now(); sessionStorage.setItem('ah-start', t0); } kvar = 20000 - (Date.now() - t0); } catch (e) { kvar = 20000; }
    if (kvar > 0) { knapp.classList.add('ah-vantar'); setTimeout(function () { knapp.classList.remove('ah-vantar'); }, kvar); }
    // Krysset tar bort knappen för resten av besöket
    var borta = false; try { borta = sessionStorage.getItem('ah-bort') === '1'; } catch (e) {}
    if (borta) return;
    var bort = el('button', 'ah-bort'); bort.type = 'button'; bort.setAttribute('aria-label', 'Ta bort Fråga oss-knappen');
    bort.innerHTML = '<svg width="9" height="9" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M1 1l12 12M13 1 1 13"/></svg>';
    bort.addEventListener('click', function () { try { sessionStorage.setItem('ah-bort', '1'); } catch (e) {} knapp.remove(); bort.remove(); });
    document.body.appendChild(knapp); document.body.appendChild(bort); document.body.appendChild(panel);
    var logg = panel.querySelector('.ah-logg'), form = panel.querySelector('form'), inp = form.q, halsad = false;

    function rulla() { logg.scrollTop = logg.scrollHeight; }
    function fran(htmlText, kalla) {
      var m = el('div', 'ah-msg ah-fran'); m.innerHTML = htmlText;
      if (kalla) { var a = el('a', 'ah-kalla', 'Läs mer: ' + kalla.t); a.href = kalla.s; m.appendChild(a); }
      logg.appendChild(m); rulla(); return m;
    }
    function till(t) { logg.appendChild(el('div', 'ah-msg ah-till', t)); rulla(); }
    function chips(lista) {
      if (!lista.length) return;
      var c = el('div', 'ah-chips');
      lista.forEach(function (q) { var b = el('button', 'ah-chip', q); b.type = 'button'; b.onclick = function () { c.remove(); fraga(q); }; c.appendChild(b); });
      logg.appendChild(c); rulla();
    }

    function oppna() {
      panel.hidden = false; document.body.classList.add('ah-oppen'); knapp.setAttribute('aria-expanded', 'true');
      if (!halsad) {
        halsad = true;
        fran('Hej! Fråga oss om husen, priser, bygglov eller hur bygget går till, så svarar vi med det som står i våra guider.');
        chips(FORSLAG); ladda();
      }
      setTimeout(function () { inp.focus({ preventScroll: true }); }, 60);
    }
    function stang() { panel.hidden = true; document.body.classList.remove('ah-oppen'); knapp.setAttribute('aria-expanded', 'false'); knapp.focus({ preventScroll: true }); }

    knapp.addEventListener('click', oppna);
    panel.querySelector('.ah-stang').addEventListener('click', stang);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) stang(); });
    form.addEventListener('submit', function (e) { e.preventDefault(); var q = inp.value.trim(); if (!q) return; inp.value = ''; fraga(q); });

    function fraga(q) {
      till(q);
      var sk = el('div', 'ah-msg ah-fran ah-skriver'); sk.innerHTML = '<i></i><i></i><i></i>'; logg.appendChild(sk); rulla();
      ladda().then(function () {
        setTimeout(function () { sk.remove(); svara(q); }, 450);
      });
    }

    function svara(q) {
      if (!data || !data.length) { fran('Vi kommer inte åt svaren just nu. <a href="' + BAS + 'kontakt.html">Kontakta oss</a> så hjälper vi dig.'); return; }
      if (/^\s*(hej|hejsan|tjena|hallå|god (morgon|dag|kväll))\W*$/i.test(q)) { fran('Hej! Vad vill du veta om husen?'); chips(FORSLAG); return; }
      if (/^\s*(tack|tusen tack|tack så mycket)\W*$/i.test(q)) { fran('Varsågod! Hör av dig om du undrar något mer.'); return; }
      var nq = q.toLowerCase().replace(/[^a-zåäöé0-9 ]/g, '').trim();
      var exakt = data.filter(function (d) { return d.q.toLowerCase().replace(/[^a-zåäöé0-9 ]/g, '').trim() === nq; })[0];
      var t = ord(q), res = [];
      data.forEach(function (d) {
        var p = 0;
        t.forEach(function (w) { if (d._q.indexOf(w) >= 0) p += 3.4; else if (d._q.some(function (x) { return lik(w, x); })) p += 2.6; else if (d._a.some(function (x) { return lik(w, x); })) p += 0.6; });
        if (p > 0) res.push({ d: d, p: p / Math.sqrt(Math.max(3, d._q.length)) });
      });
      res.sort(function (a, b) { return b.p - a.p; });
      var bast = exakt ? { d: exakt, p: 99 } : res[0];
      if (!bast || bast.p < 1.3) {
        fran('Det kan vi inte svara säkert på. Ställ frågan till oss på <a href="' + BAS + 'kontakt.html">kontaktsidan</a> eller <a href="' + BAS + 'offert.html">begär en offert</a>, så svarar en av oss.');
        chips(FORSLAG.filter(function (x) { return x !== q; }).slice(0, 3)); return;
      }
      fran(bast.d.a, bast.d.s.indexOf('som-husverket') < 0 ? bast.d : null);
      var fler = res.slice(1).filter(function (r) { return r.p > bast.p * 0.55 && r.d.q !== bast.d.q; }).slice(0, 2).map(function (r) { return r.d.q; });
      chips(fler);
    }

    function lik(a, b) { if (a === b) return true; var k = a.length < b.length ? a : b, l = k === a ? b : a; return k.length >= 4 && l.indexOf(k) === 0 && l.length - k.length <= 3; }
  }

  function ord(s) {
    return (s.toLowerCase().replace(/<[^>]+>/g, ' ').replace(/kvadratmeter|kvm|m²/g, ' kvm ').match(/[a-zåäöé0-9]+/g) || [])
      .filter(function (w) { return w.length > 1 && STOPP.indexOf(w) < 0; });
  }

  function ladda() {
    if (laddar) return laddar;
    laddar = fetch(BAS + 'ahmed.json').then(function (r) { return r.json(); }).then(function (d) {
      data = d.map(function (x) {
        x._q = ord(x.q); x._a = ord(x.a);
        x.t = (x.t || '').replace(/^\([^)]*\)\s*/, '');
        x.a = x.a.replace(/href="(?!https?:|prototyp-ny\/|#|mailto:|tel:)/g, 'href="' + BAS);
        return x;
      });
    }).catch(function () { data = []; });
    return laddar;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bygg); else bygg();
})();
