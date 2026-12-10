/* Terasshusen i 3D – husets kort och verktygen kring det (2026-12-10).
   Ett kort i frostat glas (iOS-material) står bredvid valt hus och följer det när kameran glider: det
   förskjuts lite efter kameran (parallax) och lutar svagt mot pekaren. På smala skärmar är det ett blad
   nedtill som sveps åt sidan för nästa hus. I översikten står i stället en nål över varje hus med dess
   status (tillgänglighetsöversikten); en nål eller ett hus väljs med klick, pilarna eller svep.

   Uppgifterna: pris och status från hus3d.js (PRIS, STATUS – som sajten visar dem), rum, boarea och plan
   från sajten och ritningarna; ytorna för uteplats och takterrasser är uppmätta i ritningarna (radhus-data.js)
   och märks som ungefärliga. Ingen månadsavgift finns i underlaget, så den visas inte.

   Verktygen: Solstudie (dagens ljus och skuggor över huset, reglaget spelas upp), Utsikt (från takterrassen),
   Jämför (två hus sida vid sida i bilden och i kortet), Dela (länk ?hus=N som öppnar visaren med huset i fokus).

   API: skapaKort(A) -> { visa(), syns(), ram(kamera, W, H, dt), esc(), stot(steg), jamforMed(n) } */

const STATUS_TEXT = { ledig: 'Till salu', bokad: 'Bokad', sald: 'Såld' };
const IK = {
  in: '<path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10"/>',
  plan: '<path d="M4 4h16v16H4zM4 11h7M11 4v10M15 11h5M15 11v9"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  utsikt: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  jamfor: '<path d="M8 4v16M16 4v16M4 8l4-4 4 4M12 16l4 4 4-4"/>',
  dela: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>',
  vanster: '<path d="M14.5 6 8.5 12l6 6"/>',
  hoger: '<path d="M9.5 6l6 6-6 6"/>',
  stang: '<path d="M6 6l12 12M18 6 6 18"/>',
  pil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const ik = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IK[n]}</svg>`;

export function skapaKort(A) {
  const { v, THREE, RD, PRIS, STATUS, lugn, kr } = A;
  const rot = v.rot;
  // ytor ur ritningarna (radhus-data.js): uteplatsen framför vardagsrummet, takterrasserna på båda sidor om allrummet
  const UTEPLATS = RD.B * (RD.UTE.terrass.z1 - RD.UTE.terrass.z0);
  const TAKTERRASS = RD.B * RD.Z3A + RD.B * (RD.D - RD.Z3B);
  const m2 = (x) => '≈ ' + Math.round(x) + ' m²';
  const gavel = (n) => n === 1 || n === RD.ANTAL;
  const lyft = (n) => [
    'Första raden mot fjärden, nära marinan',
    'Egen brygga',
    gavel(n) ? 'Gavelhus med fönster åt tre håll' : 'Uteplats och två takterrasser',
  ];

  /* ---------- kortet ---------- */
  const el = document.createElement('aside');
  el.className = 'hus3d__info';
  el.setAttribute('aria-label', 'Husets uppgifter');
  el.innerHTML = `
    <div class="hi__glas">
      <div class="hi__inne">
        <span class="hi__handtag" aria-hidden="true"></span>
        <header class="hi__topp">
          <h3 class="hi__nr">Hus <b>1</b></h3>
          <span class="hi__status" data-status="bokad"><i aria-hidden="true"></i><span>Bokad</span></span>
        </header>
        <p class="hi__pris"></p>
        <dl class="hi__fakta">
          <div><dt>Rum</dt><dd>5</dd></div>
          <div><dt>Boarea</dt><dd>140 m²</dd></div>
          <div><dt>Plan</dt><dd>3</dd></div>
          <div><dt>Uteplats*</dt><dd class="hi__ute"></dd></div>
          <div><dt>Takterrasser*</dt><dd class="hi__tak"></dd></div>
        </dl>
        <ul class="hi__lyft"></ul>
        <div class="hi__knappar">
          <button type="button" class="hi__knapp" data-g="in">${ik('in')}<span>Gå in</span></button>
          <button type="button" class="hi__knapp" data-g="plan">${ik('plan')}<span>Planlösning</span></button>
          <button type="button" class="hi__knapp hi__knapp--cta" data-g="intresse"><span>Intresseanmälan</span>${ik('pil')}</button>
        </div>
        <div class="hi__verktyg" role="group" aria-label="Verktyg">
          <button type="button" data-g="sol" aria-pressed="false" title="Solstudie: ljus och skugga över dagen">${ik('sol')}<span>Sol</span></button>
          <button type="button" data-g="utsikt" title="Utsikten från takterrassen">${ik('utsikt')}<span>Utsikt</span></button>
          <button type="button" data-g="jamfor" title="Jämför med ett annat hus">${ik('jamfor')}<span>Jämför</span></button>
          <button type="button" data-g="dela" title="Dela en länk till huset">${ik('dela')}<span>Dela</span></button>
        </div>
        <nav class="hi__bladdra" aria-label="Bläddra mellan husen">
          <button type="button" data-g="forra" aria-label="Föregående hus">${ik('vanster')}</button>
          <span class="hi__plats" aria-live="polite">1 av 9</span>
          <button type="button" data-g="nasta" aria-label="Nästa hus">${ik('hoger')}</button>
        </nav>
        <p class="hi__not">* Ungefärliga ytor, uppmätta i ritningarna.</p>
      </div>
      <div class="hi__jamfor" hidden>
        <header class="hi__topp"><h3 class="hi__jrubrik">Jämför</h3><button type="button" class="hi__x" data-g="klar" aria-label="Avsluta jämförelsen">${ik('stang')}</button></header>
        <p class="hi__jval-text">Välj ett hus att jämföra med</p>
        <div class="hi__jval" role="group" aria-label="Jämför med"></div>
        <table class="hi__tabell" hidden><thead><tr><th></th><th class="hi__ja"></th><th class="hi__jb"></th></tr></thead><tbody></tbody></table>
        <p class="hi__not">Ytor uppmätta i ritningarna, ungefärliga.</p>
      </div>
      <div class="hi__utsikt" hidden>
        <span class="hi__utsikt-text">Utsikten från takterrassen, <b></b></span>
        <button type="button" class="hi__knapp" data-g="tillbaka">${ik('vanster')}<span>Tillbaka</span></button>
      </div>
    </div>`;
  rot.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const glas = $('.hi__glas'), inne = $('.hi__inne'), jamf = $('.hi__jamfor'), uts = $('.hi__utsikt');
  $('.hi__ute').textContent = m2(UTEPLATS); $('.hi__tak').textContent = m2(TAKTERRASS);
  $('.hi__jval').innerHTML = Array.from({ length: RD.ANTAL }, (_, i) => `<button type="button" data-j="${i + 1}" aria-label="Hus ${i + 1}">${i + 1}</button>`).join('');

  /* ---------- nålarna i översikten: husets nummer och status ---------- */
  const nalar = document.createElement('div');
  nalar.className = 'hus3d__nalar';
  nalar.setAttribute('role', 'group'); nalar.setAttribute('aria-label', 'Husen och deras status');
  nalar.innerHTML = Array.from({ length: RD.ANTAL }, (_, i) => `<button type="button" class="hus3d__nal" data-nal="${i + 1}" data-status="${STATUS[i]}" style="--i:${i}" aria-label="Hus ${i + 1}, ${STATUS_TEXT[STATUS[i]] || STATUS[i]}"><b>${i + 1}</b><i aria-hidden="true"></i></button>`).join('')
    + `<div class="hus3d__legend glas" aria-hidden="true">${[...new Set(STATUS)].map((s) => `<span data-status="${s}"><i></i>${STATUS_TEXT[s] || s} ${STATUS.filter((x) => x === s).length} av ${RD.ANTAL}</span>`).join('')}</div>`;
  rot.appendChild(nalar);
  const nalEl = [...nalar.querySelectorAll('.hus3d__nal')];
  nalar.addEventListener('click', (e) => { const b = e.target.closest('[data-nal]'); if (b) A.tillHus(v, +b.dataset.nal); });
  nalar.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-nal]'); v.hovNr = b ? +b.dataset.nal : 0; });
  nalar.addEventListener('pointerout', () => { v.hovNr = 0; });

  /* ---------- innehållet ---------- */
  let visatNr = 0, byte = 0;
  function fyll(n) {
    const i = n - 1, st = STATUS[i];
    $('.hi__nr b').textContent = n;
    const s = $('.hi__status'); s.dataset.status = st; s.querySelector('span').textContent = STATUS_TEXT[st] || st;
    $('.hi__pris').textContent = kr(PRIS[i]);
    $('.hi__lyft').innerHTML = lyft(n).map((t) => `<li>${t}</li>`).join('');
    $('.hi__plats').textContent = `${n} av ${RD.ANTAL}`;
    $('[data-g="forra"]').disabled = n <= 1; $('[data-g="nasta"]').disabled = n >= RD.ANTAL;
    uts.querySelector('b').textContent = 'Hus ' + n;
  }
  function fyllJamfor() {
    const a = v.nr, b = v.jamfor;
    $('.hi__jrubrik').textContent = b ? `Hus ${a} och Hus ${b}` : `Jämför Hus ${a}`;
    jamf.querySelectorAll('[data-j]').forEach((k) => { const n = +k.dataset.j; k.disabled = n === a; k.setAttribute('aria-pressed', String(n === b)); });
    $('.hi__jval-text').textContent = b ? 'Byt hus att jämföra med' : 'Välj ett hus att jämföra med';
    const tab = $('.hi__tabell'); tab.hidden = !b;
    if (!b) return;
    $('.hi__ja').textContent = 'Hus ' + a; $('.hi__jb').textContent = 'Hus ' + b;
    const lage = (n) => (gavel(n) ? 'Gavel' : 'Mitt i raden');
    const rad = [
      ['Pris', kr(PRIS[a - 1]), kr(PRIS[b - 1])],
      ['Status', STATUS_TEXT[STATUS[a - 1]], STATUS_TEXT[STATUS[b - 1]]],
      ['Läge', lage(a), lage(b)],
      ['Rum', '5', '5'], ['Boarea', '140 m²', '140 m²'], ['Plan', '3', '3'],
      ['Uteplats', m2(UTEPLATS), m2(UTEPLATS)], ['Takterrasser', m2(TAKTERRASS), m2(TAKTERRASS)],
    ];
    if (PRIS[a - 1] !== PRIS[b - 1]) rad.push(['Skillnad', '', (PRIS[b - 1] > PRIS[a - 1] ? '+' : '−') + kr(Math.abs(PRIS[b - 1] - PRIS[a - 1]))]);
    tab.querySelector('tbody').innerHTML = rad.map(([k, x, y]) => `<tr${x !== y && k !== 'Skillnad' ? ' class="olika"' : ''}><th scope="row">${k}</th><td>${x}</td><td>${y}</td></tr>`).join('');
  }
  // vilket innehåll kortet visar: huset, jämförelsen eller utsiktens lilla rad
  function satLage() {
    const l = v.lage;
    inne.hidden = l === 'jamfor' || l === 'utsikt';
    jamf.hidden = l !== 'jamfor';
    uts.hidden = l !== 'utsikt';
    el.dataset.lage = l || '';
    if (l === 'jamfor') fyllJamfor();
    matHojd();
  }
  // byte av hus: innehållet tonas kort (siffrorna byts i mitten), kortet glider med huset
  function visa() {
    const n = v.nr;
    if (n !== visatNr) {
      if (!visatNr || lugn || !el.classList.contains('syns')) { fyll(n); visatNr = n; }
      else {
        const id = ++byte, rikt = n > visatNr ? 1 : -1; visatNr = n;
        el.style.setProperty('--rikt', rikt);
        el.classList.add('byter');
        setTimeout(() => { if (id !== byte) return; fyll(n); el.classList.remove('byter'); el.classList.add('in'); setTimeout(() => el.classList.remove('in'), 30); }, 150);
      }
    }
    satLage();
    synkaSol();
  }

  /* ---------- synlighet och läge på skärmen ---------- */
  let syns = false, hojd = 260, bredd = 340, pos = null, mal = { x: 0, y: 0 }, lut = { x: 0, y: 0, mx: 0, my: 0 }, ark = false;
  function matHojd() { requestAnimationFrame(() => { hojd = glas.offsetHeight || hojd; bredd = glas.offsetWidth || bredd; }); }
  const P = new THREE.Vector3(), Q = new THREE.Vector3();
  function ram(k, W, H, dt) {
    const l = v.lage;
    const fritt = v.oppen && !v.inne && !v.inneLage && !v.planVy && !v.sprang && !v.tur && !(v.anim) && !rot.classList.contains('ren') && !rot.classList.contains('stanger');
    const ska = fritt && (l === 'hus' || l === 'jamfor' || l === 'utsikt');
    const smal = W < 760;
    if (smal !== ark) { ark = smal; el.classList.toggle('ark', ark); pos = null; matHojd(); }
    if (ska !== syns) {
      syns = ska; el.classList.toggle('syns', ska); rot.classList.toggle('kort-pa', ska && l !== 'utsikt');
      if (ska) { pos = null; matHojd(); } else stoppaSol(true);
    }
    rot.classList.toggle('kort-utsikt', ska && l === 'utsikt');
    // nålarna: i översikten när kameran står (eller nästan), inte inne eller i verktygen
    const nalPa = fritt && l === 'rad' && !v.flyger && !v.flygning;
    if (nalPa !== nalar.classList.contains('syns')) nalar.classList.toggle('syns', nalPa);
    if (nalPa) {
      for (let i = 0; i < nalEl.length; i++) {
        P.set((i + .5) * RD.B, RD.TAK.nock + 1.3, RD.D * .55).project(k);
        nalEl[i].style.transform = `translate3d(${((P.x * .5 + .5) * W).toFixed(1)}px, ${((-P.y * .5 + .5) * H).toFixed(1)}px, 0) translate(-50%, -100%)`;
        nalEl[i].classList.toggle('hov', v.hovNr === i + 1);
      }
    }
    if (!syns || ark) { if (!ark) el.style.transform = ''; return; }
    // kortets ankare: husets kant mot kortet, mitt på fasaden (jämförelsen: det högra huset)
    const e = v.ute.enheter[v.nr - 1], e2 = l === 'jamfor' && v.jamfor ? v.ute.enheter[v.jamfor - 1] : e;
    const x1 = Math.max(e.x1, e2.x1), x0 = Math.min(e.x0, e2.x0);
    P.set(x1 + .3, 4.6, RD.D + .4).project(k); Q.set(x0 - .3, 4.6, RD.D + .4).project(k);
    const ax = (P.x * .5 + .5) * W, ay = (-P.y * .5 + .5) * H, bx = (Q.x * .5 + .5) * W;
    const hoger = 84, topp = 96, nere = 150;
    let x = ax + 36, y = ay - hojd / 2;
    // utsikten: en rad i mitten på samma övre linje som hörnen (samma kant som rutan och Stäng)
    if (l === 'utsikt') { x = (W - bredd) / 2; y = (W < 760 ? 12 : 20) + (parseFloat(getComputedStyle(rot).getPropertyValue('--g3-saker')) || 0); }
    else {
      if (x + bredd > W - hoger) x = Math.max(16, Math.min(W - hoger - bredd, bx - 36 - bredd));
      y = Math.max(topp, Math.min(H - nere - hojd, y));
    }
    mal.x = x; mal.y = y;
    if (!pos) pos = { x, y };
    // parallax: kortet följer huset med en liten eftersläpning
    const kk = 1 - Math.exp(-dt / (lugn ? .01 : .16));
    pos.x += (mal.x - pos.x) * kk; pos.y += (mal.y - pos.y) * kk;
    // lutningen mot pekaren (inte vid reducerad rörelse)
    const kl = 1 - Math.exp(-dt / .22);
    lut.x += (lut.mx - lut.x) * kl; lut.y += (lut.my - lut.y) * kl;
    el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`;
    glas.style.setProperty('--rx', (lut.y * -4).toFixed(2) + 'deg');
    glas.style.setProperty('--ry', (lut.x * 5).toFixed(2) + 'deg');
    glas.style.setProperty('--px', (lut.x * -3).toFixed(1) + 'px');
    glas.style.setProperty('--py', (lut.y * -2).toFixed(1) + 'px');
  }
  if (!lugn) {
    rot.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !syns || ark) return;
      const r = glas.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const over = e.clientX > r.left - 40 && e.clientX < r.right + 40 && e.clientY > r.top - 40 && e.clientY < r.bottom + 40;
      const s = over ? 1 : .35;
      lut.mx = Math.max(-1, Math.min(1, (e.clientX - cx) / (r.width / 2 + 200))) * s;
      lut.my = Math.max(-1, Math.min(1, (e.clientY - cy) / (r.height / 2 + 200))) * s;
    }, { passive: true });
    rot.addEventListener('pointerleave', () => { lut.mx = lut.my = 0; });
  }
  addEventListener('resize', () => { pos = null; matHojd(); });

  /* ---------- svep åt sidan på kortet / bladet = nästa eller förra huset ---------- */
  let svep = null;
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; svep = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  el.addEventListener('pointerup', (e) => {
    const s = svep; svep = null; if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4 && performance.now() - s.t < 700) A.bladdra(v, dx < 0 ? 1 : -1);
  });
  el.addEventListener('pointercancel', () => { svep = null; });
  // en knuff i kanten (sista huset): kortet gungar lite åt det hållet
  function stot(steg) { if (lugn) return; el.style.setProperty('--stot', steg); el.classList.remove('stot'); void el.offsetWidth; el.classList.add('stot'); }

  /* ---------- Solstudien: reglaget spelas upp 07–21:30, ljuset och skuggorna följer ---------- */
  const tid = rot.querySelector('.hus3d__tid input');
  let sol = null;
  function synkaSol() { const b = $('[data-g="sol"]'); b.setAttribute('aria-pressed', String(!!sol)); b.classList.toggle('pa', !!sol); }
  function satTidV(min) { tid.value = String(Math.round(min / 5) * 5); tid.dispatchEvent(new Event('input', { bubbles: true })); }
  function startaSol() {
    if (sol) { stoppaSol(); return; }
    const fore = +tid.value, a = 420, b = 1290, T = lugn ? 0 : 9000, t0 = performance.now();
    sol = { fore, id: 0 };
    rot.classList.add('solstudie');
    A.toast(v, 'Solstudie: ljus och skugga från 07 till 21.30 (illustrativ solbana)');
    if (lugn) {   // reducerad rörelse: fyra stillbilder i stället för en uppspelning
      const steg = [480, 720, 960, 1200]; let i = 0;
      const f = () => { if (!sol) return; if (i >= steg.length) { stoppaSol(); return; } satTidV(steg[i++]); sol.id = setTimeout(f, 1400); };
      f();
    } else {
      const f = (nu) => {
        if (!sol) return;
        const k = Math.min(1, (nu - t0) / T), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        satTidV(a + (b - a) * e);
        if (k < 1) sol.id = requestAnimationFrame(f); else setTimeout(() => stoppaSol(), 900);
      };
      sol.id = requestAnimationFrame(f);
    }
    synkaSol();
  }
  function stoppaSol(tyst) {
    if (!sol) return;
    const s = sol; sol = null; cancelAnimationFrame(s.id); clearTimeout(s.id);
    rot.classList.remove('solstudie');
    // tillbaka till tiden man hade, mjukt
    const fran = +tid.value, t0 = performance.now(), T = tyst || lugn ? 0 : 900;
    const f = (nu) => { const k = T ? Math.min(1, (nu - t0) / T) : 1; satTidV(fran + (s.fore - fran) * (k * k * (3 - 2 * k))); if (k < 1 && !sol) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    synkaSol();
  }

  /* ---------- Dela och intresseanmälan ---------- */
  async function dela() {
    const url = `${location.origin}${location.pathname}?hus=${v.nr}`;
    const titel = `Terasshusen, Hus ${v.nr} – Karlholm Strand`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: titel, url }); return; }
      await navigator.clipboard.writeText(url);
      A.toast(v, `Länken till Hus ${v.nr} är kopierad`);
    } catch (e) { A.toast(v, url); }
  }
  function intresse() {
    const n = v.nr, text = `Intresseanmälan: Terasshusen, Hus ${n} (${kr(PRIS[n - 1])}).`;
    A.stang(v);
    setTimeout(() => {
      const kontakt = document.getElementById('kontakt'); if (!kontakt) return;
      const b = kontakt.querySelector('[data-grupp="amne"] [data-v="Bostad"]');
      const medd = kontakt.querySelector('textarea[name="medd"]');
      if (medd && !medd.value) medd.value = text;
      kontakt.scrollIntoView({ behavior: lugn ? 'auto' : 'smooth', block: 'start' });
      if (b && !b.classList.contains('vald') && b.getAttribute('aria-pressed') !== 'true') setTimeout(() => b.click(), lugn ? 0 : 700);
    }, lugn ? 50 : 620);
  }

  /* ---------- knapparna ---------- */
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.j) { jamforMed(+b.dataset.j); return; }
    const g = b.dataset.g;
    if (g === 'in') { stoppaSol(true); A.gaIn(v, v.via); }
    else if (g === 'plan') { stoppaSol(true); A.visaPlan(v); }
    else if (g === 'intresse') intresse();
    else if (g === 'sol') startaSol();
    else if (g === 'utsikt') { stoppaSol(true); A.tillHus(v, v.nr, { utsikt: true }); }
    else if (g === 'tillbaka') A.tillHus(v, v.nr);
    else if (g === 'jamfor') { stoppaSol(true); v.jamfor = 0; v.lage = 'jamfor'; visa(); requestAnimationFrame(() => { const f = jamf.querySelector('[data-j]:not([disabled])'); f && f.focus({ preventScroll: true }); }); }
    else if (g === 'klar') { v.jamfor = 0; A.tillHus(v, v.nr); }
    else if (g === 'dela') dela();
    else if (g === 'forra') A.bladdra(v, -1);
    else if (g === 'nasta') A.bladdra(v, 1);
  });
  function jamforMed(n) {
    if (n === v.nr) return;
    v.jamfor = n; v.lage = 'jamfor';
    A.tillHus(v, v.nr);
  }
  function esc() {
    if (sol) { stoppaSol(); return true; }
    if (v.lage === 'jamfor' || v.lage === 'utsikt') { v.jamfor = 0; A.tillHus(v, v.nr); return true; }
    return false;
  }

  return { visa, ram, esc, stot, jamforMed, syns: () => syns && v.lage !== 'utsikt', el };
}
