/* Karlholm Strand – showcasen: 3D-upplevelsen i full fokus (2026-12-10).
   Kopierad från hästappens showcase (Desktop/uperformance/ridsport): knappen och lagret från presentation/pres.js
   (showcase(v), data-sc-oppen, Escape, fokus tillbaka) och flikraden från showcase.html (.sc-val: rund glasknapp för
   introt, glaskapsel med symbol över etikett och en glasdroppe som glider och töjs). Här i Karlholms färger.
   Styr bara det som redan finns utåt: window.__kartaFlygTillRadhus / __kartaOppnaRadhus (karta3d.js),
   window.__hus3dOppna / __hus3d() (hus3d.js) och visarens egna knappar. Visarens eget skal döljs med CSS
   (html.ks-sc-pa i stil.css, blocket "showcase") – inga ändringar i hus3d.js eller karta3d.js. */
(() => {
  'use strict';
  const html = document.documentElement;
  const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const karta = document.getElementById('karta'), kartFast = karta && karta.querySelector('.karta__fast');
  const harKarta = () => !!(window.__kartaFlygTillRadhus && kartFast && html.classList.contains('tre-d'));
  const V = () => (window.__hus3d && window.__hus3d()) || null;
  const visarOppen = () => { const v = V(); return !!(v && v.oppen && !v.rot.classList.contains('stanger')); };
  const vanta = (ms) => new Promise((r) => setTimeout(r, lugn ? Math.min(ms, 400) : ms));
  const tills = (vill, max = 9000) => new Promise((r) => { const t0 = performance.now(); const f = () => (vill() || performance.now() - t0 > max ? r() : requestAnimationFrame(f)); f(); });
  const IK = {
    knapp: '<path d="M12 3.5 18.5 7v8L12 18.5 5.5 15V7z"/><path d="M5.5 7 12 10.5 18.5 7M12 10.5v8"/><path d="M2.5 8.5v7M21.5 8.5v7"/>',
    spela: '<path d="M8 5.5v13l10.5-6.5z"/>',
    paus: '<path d="M9 6v12M15 6v12"/>',
    karta: '<path d="M9 4.5 3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5z"/><path d="M9 4.5v13M15 6.5v13"/>',
    rad: '<path d="M2.5 19.5h19"/><path d="M4 19.5v-8l3.5-3 3.5 3v8M11 19.5v-8l3.5-3 3.5 3v8"/><path d="M18 13.5h2v6"/>',
    in: '<path d="M6 20.5V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5v16M4 20.5h16"/><circle cx="14.6" cy="12.3" r=".9" fill="currentColor"/>',
    plan: '<path d="M4 4h16v16H4zM4 11h7M11 4v10M15 11h5M15 11v9"/>',
    mane: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    ny: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    stang: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  const ik = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IK[n]}</svg>`;
  const FLIKAR = [['kartan', 'Kartan', 'karta'], ['rad', 'Terasshusen', 'rad'], ['in', 'Gå in', 'in'], ['plan', 'Planlösning', 'plan']];

  // ---- knapparna på sidan (samma knapp som .upp-sc-knapp i hästappen) ----
  const KNAPP = `${ik('knapp')}<span>Öppna showcase</span><small>3D i fokus</small>`;
  if (kartFast) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ks-sc-knapp'; b.dataset.showcase = 'kartan'; b.innerHTML = KNAPP;
    kartFast.appendChild(b);
  }

  // ---- lagret: bakgrunden under visaren, skalet (topprad, verktyg, flikrad) över den ----
  const rot = document.createElement('div');
  rot.className = 'ks-sc'; rot.hidden = true;
  rot.setAttribute('role', 'dialog'); rot.setAttribute('aria-modal', 'true'); rot.setAttribute('aria-label', 'Showcase – Terasshusen i 3D');
  rot.setAttribute('data-lenis-prevent', '');
  rot.innerHTML = `
    <header class="ks-sc-topp"><span class="ks-sc-marken"><img src="foto/Karlholmstrand-Webb-WHI.png" alt="Karlholm Strand"><i>×</i><span>Terasshusen i 3D</span></span><span class="ks-sc-koncept" data-sc-info>Området i 3D</span></header>
    <div class="ks-sc-verktyg"><a class="ks-sc-ny" href="?showcase=1" target="_blank" rel="noopener">Öppna i ny flik${ik('ny')}</a>
      <button type="button" class="ks-sc-stang" aria-label="Stäng showcasen">${ik('stang')}Stäng</button></div>
    <div class="ks-sc-hus ks-sc-glas" role="group" aria-label="Välj hus"><i class="ks-sc-droppe" aria-hidden="true"></i>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-hus="${n}" aria-pressed="false" aria-label="Hus ${n}">${n}</button>`).join('')}</div>
    <nav class="ks-sc-val" aria-label="Visa i 3D"><button type="button" class="ks-sc-glas ks-sc-intro" data-val="intro" aria-label="Upplevelsen – spela visningen" title="Upplevelsen">${ik('spela')}<svg class="ks-sc-paus" viewBox="0 0 24 24" aria-hidden="true">${IK.paus}</svg></button><div class="ks-sc-glas ks-sc-flikar" role="group" aria-label="Vyer"><i class="ks-sc-droppe" aria-hidden="true"></i>${FLIKAR.map(([v, n, i]) => `<button type="button" data-val="${v}" aria-pressed="false">${ik(i)}<span>${n}</span></button>`).join('')}</div><button type="button" class="ks-sc-glas ks-sc-intro ks-sc-kvall" data-val="kvall" aria-pressed="false" aria-label="Kväll" title="Kväll">${ik('mane')}${ik('sol')}</button></nav>`;
  // bakgrunden ligger under visaren (z 198 < .hus3d 200), skalet över den (z 210): två lager som tonas tillsammans
  const bak = document.createElement('div'); bak.className = 'ks-sc-bak'; bak.hidden = true; bak.setAttribute('aria-hidden', 'true');
  document.body.append(bak, rot);
  const $ = (s) => rot.querySelector(s), $$ = (s) => [...rot.querySelectorAll(s)];
  const info = $('[data-sc-info]');

  // ---- glasdroppen (showcase.html: placera / valj, töjs medan den glider) ----
  function droppGrupp(sel) {
    const knappar = $$(`${sel} button`), droppe = $(`${sel} .ks-sc-droppe`);
    const g = { vald: null };
    g.placera = (glid) => {
      const b = g.vald; if (!b || !b.offsetWidth) return;
      if (!glid) droppe.style.transition = 'none';
      droppe.style.width = b.offsetWidth + 'px';
      droppe.style.setProperty('--x', b.offsetLeft + 'px');
      droppe.setAttribute('data-syns', '');
      if (!glid) { void droppe.offsetWidth; droppe.style.transition = ''; }
    };
    g.valj = (b, glid = true) => {
      if (b === g.vald && droppe.hasAttribute('data-syns')) return;
      const fran = g.vald; g.vald = b;
      knappar.forEach((k) => k.setAttribute('aria-pressed', String(k === b)));
      if (!b) { droppe.removeAttribute('data-syns'); return; }
      if (glid && fran && fran !== b && droppe.hasAttribute('data-syns')) {
        droppe.style.setProperty('--tojning', 1 + Math.min(Math.abs(b.offsetLeft - fran.offsetLeft) / 400, .35));
        setTimeout(() => droppe.style.setProperty('--tojning', 1), 180);
      }
      g.placera(glid && !!fran);
    };
    g.knapp = (v) => knappar.find((k) => (k.dataset.val || k.dataset.hus) === String(v)) || null;
    return g;
  }
  const flikar = droppGrupp('.ks-sc-flikar'), husval = droppGrupp('.ks-sc-hus');
  $$('.ks-sc-glas').forEach((g) => g.addEventListener('pointermove', (e) => { const r = g.getBoundingClientRect(); g.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); }));
  addEventListener('resize', () => { flikar.placera(false); husval.placera(false); });

  // ---- 3D: kartan och visaren ----
  let nr = 5, jobb = 0;   // jobb: ett nytt val tar över ett pågående (introt, en flygning)
  const klickaI = (s) => { const v = V(), b = v && v.rot.querySelector(s); if (b) b.click(); return !!b; };
  // kartan fast i bild: sidan rullas (dold under bakgrunden) dit modellen står rest
  let rullFore = 0;
  function kartaFram(pa) {
    if (!kartFast) return;
    if (pa && !html.classList.contains('ks-sc-karta')) {
      const top = karta.getBoundingClientRect().top + scrollY, h = karta.offsetHeight - innerHeight;
      // sidan är låst (overflow: hidden) medan showcasen är öppen – låset släpps under själva rullningen
      html.classList.remove('ks-sc-las'); scrollTo({ top: top + h * .95, behavior: 'instant' }); html.classList.add('ks-sc-las');
      kartFast.setAttribute('data-lenis-prevent', '');
      html.classList.add('ks-sc-karta');
    } else if (!pa) { html.classList.remove('ks-sc-karta'); kartFast.removeAttribute('data-lenis-prevent'); }
  }
  // gäller valet fortfarande? (ett nytt val eller en stängd showcase avbryter allt som väntar)
  const giltig = (id) => id === jobb && rot.hasAttribute('data-oppen');
  async function oppnaVisaren(n = nr, opt = {}) {
    nr = n; const id = jobb;
    if (!window.__hus3dOppna && window.__lasHus3d) { await window.__lasHus3d().catch(() => {}); if (!giltig(id) || !window.__hus3dOppna) return; }   // laddaren i index.html
    if (visarOppen()) { await window.__hus3dOppna(n, opt); return; }
    if (harKarta() && window.__kartaOppnaRadhus && !opt.inne) { await window.__kartaOppnaRadhus(n); if (giltig(id) && opt.fokus) await window.__hus3dOppna(n, { fokus: true }); }
    else if (harKarta()) {
      const svar = await window.__kartaFlygTillRadhus(n); if (!giltig(id)) return;
      await window.__hus3dOppna(n, { ...opt, fran: svar && svar.kamera });
    } else await window.__hus3dOppna(n, opt);
  }
  // lägen som visaren själv har (planlösning, isärtaget, rundtur) släpps innan den stängs – via visarens verktygs-API
  const slapp = (v) => { try { ['plan', 'sprang', 'tur'].forEach((n) => v.verktyg && v.verktyg.lamna(n, true)); } catch (e) { /* */ } };
  // stäng visaren; fastnar en stängning (en äldre som väntar) tar en ny, snabb stängning över (hus3d.js räknar stangId)
  async function stangVisaren(snabb) {
    const v = V(); if (!v || !v.oppen) return;
    slapp(v);
    if (snabb) { v.fran = null; v.rot.classList.remove('stanger'); }
    klickaI('.hus3d__stang');
    await tills(() => !V().oppen, snabb ? 1500 : 6000);
    if (V().oppen && !snabb) await stangVisaren(true);
  }
  async function tillKartan() {
    if (!harKarta()) return;
    const v = V();
    if (v && v.oppen) await stangVisaren(false);
    const norr = kartFast.querySelector('.kartverktyg [data-v="norr"]'); if (norr) norr.click();
  }
  async function gaIn() {
    const id = jobb;
    if (!visarOppen()) { await oppnaVisaren(nr); }
    await tills(() => V() && V().inneMod, 30000);   // inne byggs fortfarande på en långsam dator
    const v = V(); if (!giltig(id) || !visarOppen() || v.inne) return;
    if (v.planVy || (v.verktyg && v.verktyg.mal === 'plan')) { slapp(v); await tills(() => !V().planVy, 3000); }
    klickaI('.hus3d__in'); await tills(() => V().inne && !V().anim, 12000);
  }
  async function planlosning() {
    const id = jobb;
    if (!visarOppen()) await oppnaVisaren(nr);
    await tills(() => V() && V().inneMod && !V().anim && !V().gaInVantar, 30000);
    const v = V(); if (giltig(id) && visarOppen() && !v.planVy && !(v.verktyg && v.verktyg.mal === 'plan')) klickaI('[data-verktyg="plan"]');
  }
  async function kvall() {
    const id = jobb;
    if (!visarOppen()) await oppnaVisaren(nr);
    if (giltig(id) && visarOppen()) klickaI('[data-verktyg="natt"]');
  }
  async function hus(n) {
    nr = n; const id = jobb;
    if (!visarOppen()) { await oppnaVisaren(n); }
    if (giltig(id) && visarOppen()) klickaI(`.hus3d__husval [data-hus="${n}"]`);
  }

  // ---- Upplevelsen: den filmiska visningen i hus3d-film.js (kartan → resan → huset inifrån → takterrassen → varvet) ----
  const filmSpelar = () => { const v = V(); return !!(v && v.film && v.film.spelar()); };
  async function intro() {
    if (filmSpelar()) { window.__hus3dUpplevelse('paus'); return; }
    if (harKarta()) kartaFram(true);
    if (!window.__hus3dUpplevelse && window.__lasHus3d) await window.__lasHus3d();
    await window.__hus3dUpplevelse('spela');
  }
  addEventListener('hus3d:film', (e) => {
    const l = e.detail && e.detail.lage, b = $('.ks-sc-intro[data-val="intro"]');
    b.classList.toggle('spelar', l === 'spelar');
    b.setAttribute('aria-label', l === 'spelar' ? 'Pausa Upplevelsen' : 'Upplevelsen – spela visningen');
    introGar = l === 'spelar' || l === 'paus';
    if (l === 'slut') setTimeout(() => synka(), 50);
  });

  // ---- flikarna följer det som händer i 3D (även när man trycker i själva vyn) ----
  let introGar = false, malFlik = null, malT = 0;
  function synka(glid = true) {
    const v = V(), oppen = visarOppen();
    rot.toggleAttribute('data-visare', oppen);
    rot.toggleAttribute('data-inne', !!(oppen && (v.inne || v.planVy)));
    const natt = !!(v && v.rot.querySelector('[data-verktyg="natt"][aria-pressed="true"]'));
    const kv = $('.ks-sc-kvall'); kv.setAttribute('aria-pressed', String(natt)); kv.setAttribute('aria-label', natt ? 'Dag' : 'Kväll'); kv.title = natt ? 'Dag' : 'Kväll';
    if (oppen && v.nr) nr = v.nr;
    const fakta = window.__hus3dHus && window.__hus3dHus(nr);
    info.textContent = oppen ? `Hus ${nr}${fakta ? ' · ' + fakta.prisText : ''}` : 'Området i 3D';
    husval.valj(oppen ? husval.knapp(nr) : null, glid);
    if (introGar) return;
    let lage = !oppen ? (harKarta() ? 'kartan' : null) : v.planVy ? 'plan' : (v.inne || (v.anim && v.anim.typ === 'in')) ? 'in' : 'rad';
    // en vald flik som 3D:n inte nått än (en flygning, inne som byggs) står kvar tills den nåtts
    if (malFlik && lage !== malFlik && performance.now() - malT < 30000) lage = malFlik; else malFlik = null;
    flikar.valj(lage ? flikar.knapp(lage) : null, glid);
  }
  let synkT = 0;

  async function valj(val, b) {
    const id = ++jobb;
    if (val === 'intro') { malFlik = null; flikar.valj(null); await intro(); return; }
    // ett annat val mitt i Upplevelsen: visningen slutar först
    if (filmSpelar()) { await window.__hus3dUpplevelse('stopp'); await vanta(80); }
    introGar = false;
    if (val !== 'kvall') { if (!b) b = flikar.knapp(val); if (b) flikar.valj(b); malFlik = val; malT = performance.now(); }
    if (val === 'kartan') await tillKartan();
    else if (val === 'rad') await oppnaVisaren(nr);
    else if (val === 'in') await gaIn();
    else if (val === 'plan') await planlosning();
    else if (val === 'kvall') await kvall();
  }
  rot.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('ks-sc-stang')) { showcase(false); return; }
    if (b.dataset.hus) { if (filmSpelar()) window.__hus3dUpplevelse('stopp'); ++jobb; introGar = false; malFlik = 'rad'; malT = performance.now(); husval.valj(b); hus(+b.dataset.hus); return; }
    if (b.dataset.val) valj(b.dataset.val, b);
  });
  // piltangenterna flyttar mellan flikarna (showcase.html)
  $$('.ks-sc-flikar, .ks-sc-hus').forEach((grupp) => grupp.addEventListener('keydown', (e) => {
    const l = [...grupp.querySelectorAll('button')], i = l.indexOf(document.activeElement);
    if (i < 0 || !/Arrow(Left|Right)/.test(e.key)) return;
    e.preventDefault(); const n = l[(i + (e.key === 'ArrowRight' ? 1 : -1) + l.length) % l.length]; n.focus(); n.click();
  }));

  // ---- öppna och stänga (pres.js showcase(v)) ----
  let scFokus = null, oppnad = 0;
  function showcase(pa, start = 'kartan') {
    if (pa) {
      if (rot.hasAttribute('data-oppen')) return;
      scFokus = document.activeElement; rullFore = scrollY; oppnad = performance.now();
      rot.hidden = bak.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => { rot.setAttribute('data-oppen', ''); bak.setAttribute('data-oppen', ''); }));
      html.setAttribute('data-sc-oppen', ''); html.classList.add('ks-sc-pa', 'ks-sc-las');
      $('.ks-sc-stang').focus({ preventScroll: true });
      const id = ++jobb;
      // när bakgrunden täcker sidan: kartan fram (rullad dit modellen står rest), eller visaren direkt
      setTimeout(async () => {
        if (id !== jobb || !rot.hasAttribute('data-oppen')) return;
        if (harKarta()) kartaFram(true);
        if (start === 'kartan' && harKarta()) { if (visarOppen()) await tillKartan(); }
        else valj(start === 'in' ? 'in' : 'rad');
        synka(false);
      }, lugn ? 0 : 420);
      clearInterval(synkT); synkT = setInterval(() => synka(), 400);
      requestAnimationFrame(() => synka(false));
    } else {
      if (rot.hidden || !rot.hasAttribute('data-oppen')) return;
      if (filmSpelar()) window.__hus3dUpplevelse('stopp');
      ++jobb; introGar = false; clearInterval(synkT);
      // i omvänd ordning: 3D:n tonas bort under bakgrunden, sidan rullas tillbaka dit man var, sedan tonas bakgrunden bort
      const v = V();
      if (v && v.oppen) stangVisaren(true);
      else if (document.querySelector('.hus3d.oppen')) {
        // visaren byggs fortfarande (öppnad i showcasen på en långsam dator): den hålls dold och stängs när den är klar
        html.classList.add('ks-sc-gom');
        tills(() => V() && V().oppen, 60000).then(() => stangVisaren(true)).then(() => setTimeout(() => html.classList.remove('ks-sc-gom'), 600));
      }
      html.classList.add('ks-sc-ut');
      setTimeout(() => {
        kartaFram(false);
        html.classList.remove('ks-sc-las'); scrollTo({ top: rullFore, behavior: 'instant' });
        rot.removeAttribute('data-oppen'); bak.removeAttribute('data-oppen'); html.removeAttribute('data-sc-oppen');
        setTimeout(() => { rot.hidden = bak.hidden = true; html.classList.remove('ks-sc-pa', 'ks-sc-ut'); flikar.valj(null, false); husval.valj(null, false); }, lugn ? 0 : 420);
        scFokus?.focus?.({ preventScroll: true });
      }, lugn || !(v && v.oppen) && !html.classList.contains('ks-sc-karta') ? 0 : 540);
    }
  }
  // Escape stänger showcasen (före visarens egen Escape – annars går den bara ut ur huset)
  addEventListener('keydown', (e) => {
    if (!html.hasAttribute('data-sc-oppen')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (filmSpelar()) window.__hus3dUpplevelse('stopp'); else showcase(false); }
  }, true);
  // knapparna på sidan: allt med data-showcase öppnar (värdet = startvyn)
  document.addEventListener('click', (e) => {
    const k = e.target.closest('[data-showcase]'); if (!k || rot.contains(k)) return;
    e.preventDefault(); showcase(true, k.dataset.showcase || 'kartan');
  });
  if (/[?&]showcase=1/.test(location.search)) addEventListener('load', () => setTimeout(() => showcase(true, 'kartan'), 600), { once: true });
  window.__showcase = (pa = true, start) => showcase(pa, start);
})();
