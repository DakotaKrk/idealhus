/* Upplevelsen – en helautomatisk, filmisk visning av Terasshusen (showcasens ▶, 2026-12-10).
   Kartan → resan ner till raden (hus3d.js resa: platsen byggs upp under flygningen) → EN sammanhängande kamerabana
   från översikten: ner till Hus 5, genom terrassdörren, rum för rum över alla tre våningarna längs gångvägarna
   (inne.nav via rutt(): aldrig genom väggar), ut på takterrassen, upp över räcket och ett långsamt varv runt
   området. Banan är en centripetal Catmull–Rom längs båglängden; tiden styrs av en monoton Hermite (takt) som
   saktar in i varje rum utan att stanna. Dagen går från förmiddag till gyllene kväll (19.30) under visningen.

   Styrning: paus/spela (mjuk inbromsning), nästa kapitel (en kort tonad övergång), Esc/stäng: tillbaka dit man var.
   Reducerad rörelse: stillbilder per rum med tonade övergångar i stället för åkningen.
   Text: bara riktiga uppgifter – ytor ur ritningarna (radhus-data.js RUM) märks ≈.

   API (hus3d.js): skapaFilm(A) -> { spela(opt), paus(pa?), hoppa(), stopp(), spelar() }. Händelsen 'hus3d:film'
   (detail: { lage: 'spelar' | 'paus' | 'slut' }) låter showcasen följa med. */

const HUS = 5;
export function skapaFilm(A) {
  const { v, THREE, RD, lugn } = A;
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const GOLV = RD.PLAN.map((p) => p.golv), OGA = A.OGA;
  const del = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const mj = (a, b, x) => { const t = del(x, a, b); return t * t * (3 - 2 * t); };
  const yta = (plan, namn, i = 0) => { const r = RD.RUM.filter((q) => q.plan === plan && q.namn === namn)[i]; return r ? (r.u1 - r.u0) * (r.z1 - r.z0) : 0; };
  const m2 = (x) => `≈ ${Math.round(x)} m²`;
  // rummen i visningens ordning (radhus-inne MAL-id) och deras texter
  const RUMMEN = [
    ['vardagsrum', 'Vardagsrum', () => `${m2(yta(0, 'Vardagsrum'))} · glasparti mot terrassen och fjärden`, 'Entréplan'],
    ['kok', 'Kök och matplats', () => `${m2(yta(0, 'Kök') + yta(0, 'Matplats'))} · öppet mot vardagsrummet`, 'Entréplan'],
    ['plan2', 'Övre plan', () => 'Hallen mellan sovrummen, trappan i mitten', 'Övre plan'],
    ['sovrum', 'Sovrum', () => `${m2(yta(1, 'Sovrum', 0))} · mot gatan, med garderob`, 'Övre plan'],
    ['bad1', 'Badrum', () => `${m2(yta(1, 'Bad'))} · dusch och tvättrum intill`, 'Övre plan'],
    ['sovrum3', 'Sovrum', () => `${m2(yta(1, 'Sovrum', 2))} · mot vattnet`, 'Övre plan'],
    ['takvaning', 'Allrum', () => `${m2(yta(2, 'Allrum'))} · takvåningen under det låga taket`, 'Takvåningen'],
    ['terrass', 'Takterrass', () => `${m2(RD.B * (RD.D - RD.Z3B))} · kvällssol över kajen och fjärden`, 'Takvåningen'],
  ];

  /* ---------- overlayen: band, vinjett, skärpedjup, text, kapitelrad och knappar ---------- */
  const el = document.createElement('div');
  el.className = 'ksfilm'; el.hidden = true;
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Upplevelsen – visning av Terasshusen');
  el.innerHTML = `
    <div class="ksfilm__band ksfilm__band--topp" aria-hidden="true"></div><div class="ksfilm__band ksfilm__band--botten" aria-hidden="true"></div>
    <div class="ksfilm__vinjett" aria-hidden="true"></div><div class="ksfilm__djup" aria-hidden="true"></div>
    <div class="ksfilm__text" aria-live="polite"><span class="ksfilm__kap"></span><h3 class="ksfilm__rubrik"></h3><p class="ksfilm__under"></p></div>
    <div class="ksfilm__styr">
      <button type="button" class="ksfilm__knapp" data-f="paus" aria-label="Pausa"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="p" d="M9 6v12M15 6v12"/><path class="s" d="M8.5 6.2v11.6L18 12z"/></svg></button>
      <div class="ksfilm__kapitel" role="list"></div>
      <button type="button" class="ksfilm__knapp" data-f="hoppa" aria-label="Nästa kapitel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6.5v11l8-5.5zM17.5 6v12"/></svg></button>
      <button type="button" class="ksfilm__knapp" data-f="ut" aria-label="Avsluta visningen (Esc)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>
    </div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    if (b.dataset.f === 'paus') paus(); else if (b.dataset.f === 'hoppa') hoppa(); else stopp();
  });

  const KAP = ['Karlholm Strand', 'Terasshusen', `Hus ${HUS}`, 'Entréplan', 'Övre plan', 'Takvåningen', 'Området'];
  let F = null;   // pågående visning
  function kapitelRad(langd) {
    const tot = langd.reduce((a, b) => a + b, 0);
    $('.ksfilm__kapitel').innerHTML = KAP.map((k, i) => `<div class="ksfilm__del" role="listitem" style="flex-grow:${(langd[i] / tot).toFixed(4)}"><span>${k}</span><i><b></b></i></div>`).join('');
  }
  function satKapitel(i, k) {
    if (!F) return;
    F.kap = i;
    el.querySelectorAll('.ksfilm__del').forEach((d, j) => {
      d.classList.toggle('nu', j === i); d.classList.toggle('klar', j < i);
      d.querySelector('b').style.transform = `scaleX(${j < i ? 1 : j === i ? Math.min(1, Math.max(0, k)).toFixed(4) : 0})`;
    });
  }
  let textId = 0, textNy = null;
  function text(kap, rubrik, under) {
    const nyckel = rubrik === null ? null : kap + '|' + rubrik + '|' + under;
    if (nyckel === textNy) return;   // samma skylt är redan på väg in (eller ute): inget nytt
    textNy = nyckel;
    const id = ++textId, t = $('.ksfilm__text');
    if (rubrik === null) {   // mellan rummen: ingen skylt (den följer aldrig med in i nästa rum)
      t.classList.remove('syns'); setTimeout(() => { if (id === textId) $('.ksfilm__rubrik').textContent = $('.ksfilm__under').textContent = ''; }, 650); return;
    }
    if ($('.ksfilm__rubrik').textContent === rubrik && $('.ksfilm__under').textContent === under && t.classList.contains('syns')) return;
    t.classList.remove('syns');
    setTimeout(() => { if (id !== textId) return; $('.ksfilm__kap').textContent = kap; $('.ksfilm__rubrik').textContent = rubrik; $('.ksfilm__under').textContent = under; t.classList.add('syns'); }, lugn ? 0 : 420);
  }
  const hand = (lage) => dispatchEvent(new CustomEvent('hus3d:film', { detail: { lage } }));

  /* ---------- tiden på dygnet: förmiddag → eftermiddag → gyllene kväll 19:30 ---------- */
  const tidInp = v.rot.querySelector('.hus3d__tid input');
  let tidForra = -1;
  function satTid(min) {
    const m = Math.round(min);
    if (Math.abs(m - tidForra) < 1) return;
    tidForra = m; tidInp.value = String(m); tidInp.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /* ---------- väntan som går att pausa ---------- */
  const vila = (ms) => new Promise((r) => {
    let kvar = lugn ? Math.min(ms, 2400) : ms, forra = performance.now();
    const f = () => { if (!F || F.slut) { r(); return; } const nu = performance.now(); if (!F.paus) kvar -= nu - forra; forra = nu; if (kvar <= 0 || F.hopp) { F.hopp = false; r(); } else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  const tills = (vill, max) => new Promise((r) => { const t0 = performance.now(); const f = () => (vill() || performance.now() - t0 > max || !F || F.slut ? r() : requestAnimationFrame(f)); f(); });

  /* ---------- banan från översikten till slutet ---------- */
  function byggBana() {
    const k = v.kamera, e = v.ute.enheter[HUS - 1], x0 = e.x0, mx = (e.x0 + e.x1) / 2;
    const I = v.inneMod, vy = I.vyer;
    const P0 = k.position.clone(), r0 = v.styr.target.clone().sub(P0).normalize();
    const { mitt, n } = A.dorrInfo(v, 'terrass');
    const D = mitt.clone(); D.y = GOLV[0] + OGA;
    const A1 = D.clone().addScaledVector(n, 3.2), A2 = D.clone().addScaledVector(n, 2.0), A3 = D.clone().addScaledVector(n, .9), A4 = D.clone().addScaledVector(n, -.7);
    const pkt = [P0];
    // ner mot huset: en mjuk böj, höjden tas sist (ingen rak linje)
    { const m = P0.clone().lerp(A1, .55); m.x = A1.x + (P0.x - A1.x) * .35; m.y = A1.y + (P0.y - A1.y) * .42 + 1; pkt.push(m); }
    pkt.push(A1, A2, A3, D, A4);
    const stopp = [{ id: 'dorr', p: D, f: 0, dorr: true }];
    let plan = 0, fran = A.lokal(v, A4);
    for (const [id, rub, under, kap] of RUMMEN) {
      const q = vy[id]; if (!q) continue;
      const pl = q.plan ?? 0, till = { x: q.pos.x, z: q.pos.z, y: q.pos.y ?? GOLV[pl] + OGA };
      const R = A.rutt(plan, fran, pl, till);
      if (!R) continue;   // når inte dit (en stängd dörr): rummet hoppas över hellre än att gå genom något
      R.slice(1, -1).forEach((x) => pkt.push(V3(x.x + x0, x.y, x.z)));
      const p = V3(till.x + x0, till.y, till.z); pkt.push(p);
      stopp.push({ id, p, plan: pl, trapp: R.some((x) => x.trapp), rub, under: under(), kap, mal: V3(q.mal.x + x0, q.mal.y, q.mal.z) });
      plan = pl; fran = till;
    }
    // ut över räcket: från takterrassen upp och ut över kajen
    const sista = pkt[pkt.length - 1].clone();
    const U1 = V3(sista.x + .25, sista.y + .45, Math.max(sista.z + 1.4, RD.Z3B + 1.9));
    const U2 = V3(sista.x + 1.2, RD.TAK.nock + 1.2, RD.D + 2.2);
    const U3 = V3(sista.x + 5, RD.TAK.nock + 6, RD.D + 13);
    pkt.push(U1, U2, U3);
    // varvet runt området: centrum mitt på raden, radien efter skärmen
    const C = V3(RD.B * RD.ANTAL / 2, 0, RD.D / 2 + 4), hog = v.kamera.aspect < 1;
    const R = hog ? 96 : 74, a0 = Math.atan2(U3.x - C.x, U3.z - C.z), N = 28;
    const ring = [];
    for (let i = 1; i <= N; i++) {
      const a = a0 + (i / N) * Math.PI * 2, r = THREE.MathUtils.lerp(Math.hypot(U3.x - C.x, U3.z - C.z) + 12, R, Math.min(1, i / 5));
      ring.push(V3(C.x + Math.sin(a) * r, THREE.MathUtils.lerp(U3.y + 6, hog ? 34 : 27, Math.min(1, i / 6)), C.z + Math.cos(a) * r));
    }
    pkt.push(...ring);
    const B = A.bana(pkt);
    // takten: tider för knutarna; i rummen glider kameran långsamt vidare (±0,18 m på 2,6 s) i stället för att stanna
    const fA1 = B.fVid(A1), fA2 = B.fVid(A2), fD = B.fVid(D), fU1 = B.fVid(U1), fU3 = B.fVid(U3);
    const Lut = fA1 * B.L;
    const K = [[0, 0]];
    let t = Math.min(7.5, Math.max(4.8, 2 + Lut * .075));
    K.push([t, fA1]);
    const tA2 = t + 1.25, tD = tA2 + .9; K.push([tA2, fA2], [tD, fD]);
    stopp[0].fram = tA2; stopp[0].lamna = tD; stopp[0].f = fD;
    t = tD; let fForra = fD;
    const dlt = .18 / B.L;
    for (let i = 1; i < stopp.length; i++) {
      const s = stopp[i], f = B.fVid(s.p), L = Math.max(.1, (f - fForra) * B.L);
      const resa = Math.max(1.6, .5 + L / (s.trapp ? .55 : .85));
      const dw = s.id === 'terrass' ? 3.4 : 2.6;
      s.f = f; s.fram = t + resa; s.lamna = s.fram + dw;
      K.push([s.fram, Math.max(fForra + 1e-4, f - dlt)], [s.lamna, Math.min(fU1 - 1e-4, f + dlt)]);
      s.rikt = s.mal.clone().sub(s.p).normalize();
      t = s.lamna; fForra = f + dlt;
    }
    const tU3 = t + Math.max(5, (fU3 - fForra) * B.L / 4.2);
    K.push([tU3, fU3]);
    const tSlut = tU3 + (lugn ? 4 : 30);
    K.push([tSlut, 1]);
    return { B, tk: A.takt(K), T: tSlut, stopp, P0, r0, D, n, fD, fA1, fU1, fU3, tA2, tD, tU3, C, mx, x0, hus: V3(mx, 3.6, RD.D) };
  }

  /* ---------- åkningen: en ren funktion av t ---------- */
  function filmAnim(Bn) {
    const { B, tk, T, stopp, r0, C, hus } = Bn;
    const pos = V3(), fram = V3(), r = V3(), r1 = V3(), r2 = V3(), UPP = V3(0, 1, 0);
    let fov = v.kamera.fov, tForra = 0, inneK = 0, lampa = {}, rHar = false;
    const rS = V3();
    const fu = A.fovUte(v), fi = A.fovInne(v);
    const tidAv = (t) => {
      const ti = stopp.length ? stopp[stopp.length - 1].fram : Bn.tU3;
      if (t < ti) return 600 + (1050 - 600) * (t / ti);                 // 10:00 → 17:30 genom huset
      if (t < Bn.tU3) return 1050 + (1125 - 1050) * del(t, ti, Bn.tU3);   // eftermiddagssol på terrassen
      return 1125 + (1170 - 1125) * mj(Bn.tU3, T - 4, t);                 // gyllene kväll (19:30) under varvet
    };
    const inneAr = (p) => {
      const e = v.ute.enheter[HUS - 1];
      if (p.x < e.x0 + .1 || p.x > e.x1 - .1 || p.z < .15 || p.z > RD.D - .15 || p.y > RD.TAK.nock) return false;
      if (p.y > GOLV[2] && (p.z > RD.Z3B || p.z < RD.Z3A)) return false;   // takterrasserna är ute
      return true;
    };
    const lampaPa = (rum) => {
      const I = v.inneMod; if (!I || lampa[rum]) return; lampa[rum] = true;
      const L = (I.interaktiva || []).find((x) => x.sort === 'lampa' && x.rum === rum && !x.pa);
      if (L) { I.vaxla(L); F.lampor.push(L); }
    };
    const Af = {
      typ: 'film', T, rikt: 1, ui: true, tau: .45, egenLugn: true,
      eval(t) {
        if (F && !F.slut) F.at = t;
        const dt = t >= tForra ? t - tForra : 1; tForra = t;
        if (lugn) { stillbild(t); return; }
        const f = tk(t);
        B.punkt(f, pos);
        // blicken: ute mot huset, inne längs vägen (2 m fram) och mot rummet nära stoppen, sist mot områdets mitt
        B.punkt(Math.min(1, f + 2 / B.L), fram); fram.sub(pos);
        if (fram.lengthSq() < 1e-6) fram.set(0, 0, -1);
        fram.y *= .5; fram.normalize(); fram.y -= .07; fram.normalize();
        r1.copy(hus).sub(pos).normalize();
        riktMellan(r0, r1, mj(0, 2.4, t), r);                                  // från översiktens blick mot huset
        riktMellan(r, r2.copy(Bn.D).addScaledVector(Bn.n, -6).sub(pos).normalize(), mj(Bn.tA2 - 2.4, Bn.tA2, t), r);   // genom dörren
        riktMellan(r, fram, mj(Bn.tD - .2, Bn.tD + .9, t), r);                 // inne: längs vägen
        let i = 1; while (i < stopp.length && stopp[i].fram <= t) i++;
        const fore = i > 1 ? stopp[i - 1] : null, nasta = i < stopp.length ? stopp[i] : null;
        if (fore && fore.rikt) riktMellan(r, fore.rikt, t < fore.lamna ? 1 : 1 - mj(fore.lamna, fore.lamna + 1.4, t), r);
        if (nasta && nasta.rikt) riktMellan(r, nasta.rikt, mj(nasta.fram - 1.6, nasta.fram, t), r);
        if (fore && t < fore.lamna) r.applyAxisAngle(UPP, .1 * Math.sin(Math.PI * del(t, fore.fram, fore.lamna)));
        // ut över räcket och varvet: blicken vänds mot områdets mitt (lite framför, så att varvet "leder")
        const tTerr = stopp.length ? stopp[stopp.length - 1].lamna : Bn.tD;
        r1.copy(C).setY(2).sub(pos).normalize();
        riktMellan(r, r1, mj(tTerr + .4, Bn.tU3, t), r);
        // synfältet: vidare inne, mjukt
        const inne = inneAr(pos);
        inneK += ((inne ? 1 : 0) - inneK) * (1 - Math.exp(-Math.min(.1, dt) / .5));
        fov = fu + (fi - fu) * inneK;
        // blicken följer målriktningen med en mjuk tröghet (τ 0,3 s): inga snabba vridningar vid stoppen och
        // aldrig ett omslag när två riktningar står nästan mot varandra; hopp i tiden (kapitel, provning) sätts direkt
        if (rHar && dt > 0 && dt < .25) { rS.lerp(r, 1 - Math.exp(-dt / .3)); if (rS.lengthSq() < 1e-4) rS.copy(r); rS.normalize(); }
        else if (!rHar || dt !== 0) rS.copy(r);
        rHar = true;
        A.satKamera(v, pos, rS, fov, inne);
        if (!inne) v.styr.target.copy(pos).addScaledVector(rS, 12);
        v.inneLage = inne;
        // dörren öppnas när kameran närmar sig och stängs bakom
        A.satDorr(v, 'terrass', Math.min(A.inUtSin(del(t, Bn.tA2 - 1.3, Bn.tA2 - .1)), 1 - A.inUtSin(del(t, Bn.tD + 1.1, Bn.tD + 2.1))));
        // våningen (för planknapparna) och lite liv: lampan i köket och vardagsrummet
        const y = pos.y - OGA, p = y > (GOLV[1] + GOLV[2]) / 2 ? 2 : y > (GOLV[0] + GOLV[1]) / 2 ? 1 : 0;
        if (p !== v.plan) v.plan = p;
        if (nasta && nasta.id === 'kok' && t > nasta.fram - 1.2) lampaPa('Kök');
        if (fore && fore.id === 'vardagsrum' && t > fore.fram + .6) lampaPa('Vardagsrum');
        // inne syns när kameran närmar sig dörren; när varvet börjat göms det igen
        if (t > 1 && t < Bn.tU3 + 2) { if (!v.inneMod.grupp.visible) A.visaInne(v); }
        else if (t >= Bn.tU3 + 2 && v.inneMod.grupp.visible) A.doljInne(v);
        satTid(tidAv(t));
        // texterna och kapitlen
        filmText(t, fore, nasta, Bn);
        // skärpedjupet och vinjetten tätnar mot slutet
        el.style.setProperty('--djup', mj(T - 14, T - 3, t).toFixed(3));
      },
      slut() { avsluta(true); },
    };
    function riktMellan(a, b, k, ut) { return A.riktMellan(a, b, k, ut); }
    // reducerad rörelse: en stillbild per rum, tonade övergångar
    const bilder = [Bn.tA2 - 1.5, ...stopp.slice(1).map((s) => (s.fram + s.lamna) / 2), Bn.tU3 + 6, T - .01];
    let bildNu = -1;
    function stillbild(t) {
      const i = Math.min(bilder.length - 1, Math.floor(t / 3.8));
      if (i === bildNu) return; bildNu = i;
      A.dippa(v);
      setTimeout(() => {
        const tt = bilder[i], f = tk(tt);
        B.punkt(f, pos);
        let s = stopp.find((q) => q.fram <= tt && tt <= q.lamna);
        r.copy(s && s.rikt ? s.rikt : r1.copy(i === 0 ? hus : C).sub(pos).normalize());
        const inne = inneAr(pos);
        if (inne && !v.inneMod.grupp.visible) A.visaInne(v);
        A.satKamera(v, pos, r, inne ? fi : fu, inne); if (!inne) v.styr.target.copy(pos).addScaledVector(r, 12);
        v.inneLage = inne;
        satTid(tidAv(tt));
        filmText(tt, s || null, null, Bn);
      }, 230);
    }
    if (lugn) Af.T = bilder.length * 3.8;
    return Af;
  }
  function filmText(t, fore, nasta, Bn) {
    const st = Bn.stopp;
    let kap = 2, k = t / Math.max(.1, Bn.tD + 1);
    // skylten hör till rummet kameran är i: den tonas in strax före stoppet (texten väntar 0,42 s) och ut
    // när kameran lämnar det – på vägen mellan två rum syns ingen skylt
    const iRum = (q) => q && t >= q.fram - .9 && t <= q.lamna + .1;
    const s = iRum(nasta) ? nasta : iRum(fore) ? fore : null;
    if (t > Bn.tD + .5) {
      const nu = s || nasta || st[st.length - 1];
      kap = nu && nu.kap === 'Övre plan' ? 4 : nu && nu.kap === 'Takvåningen' ? 5 : 3;
      const forsta = st.findIndex((q) => q.kap === KAP[kap]), sista = st.length - 1 - [...st].reverse().findIndex((q) => q.kap === KAP[kap]);
      const t0 = forsta > 0 ? st[forsta - 1].lamna : Bn.tD, t1 = st[sista] ? st[sista].lamna : Bn.tU3;
      k = (t - t0) / Math.max(.1, t1 - t0);
    }
    const tTerr = st.length ? st[st.length - 1].lamna : Bn.tD;
    if (t > tTerr + .6) { kap = 6; k = (t - tTerr) / Math.max(.1, F.anim.T - tTerr); }
    satKapitel(kap, k);
    if (kap === 2) text(KAP[2], `Hus ${HUS}`, `5 rum · 140 m² · 3 plan · ${A.kr(A.PRIS[HUS - 1])}`);
    else if (kap === 6) text('Karlholm Strand', 'Terasshusen vid kajen', t > F.anim.T - 9 ? 'Nio radhus i första raden mot fjärden · Intresseanmälan är öppen' : 'Nio radhus i första raden mot fjärden, nära marinan');
    else if (s) text(s.kap, s.rub, s.under);
    else text(null, null, null);
  }

  /* ---------- visningen ---------- */
  async function spela({ kartan = true } = {}) {
    if (F) { paus(); return; }
    F = { paus: false, hopp: false, slut: false, kap: 0, lampor: [], fore: null };
    // var man var: för Esc tillbaka dit
    const oppen = !!v.oppen;
    F.fore = { oppen, lage: v.lage, nr: v.nr, tid: +tidInp.value, inne: v.inne,
      pos: v.kamera.position.clone(), mal: v.styr.target.clone(), fov: v.kamera.fov };
    el.hidden = false; requestAnimationFrame(() => el.classList.add('pa'));
    document.documentElement.classList.add('ksfilm-pa');
    kapitelRad([2.6, 3.6, 9, 14, 20, 12, 30]);
    satKapitel(0, 0); hand('spelar');
    v.bradska = true;   // interiören och dess program före allt annat
    // 1. kartan (om den finns och visaren inte redan är öppen)
    const harKarta = kartan && !oppen && typeof window.__kartaOppnaRadhus === 'function' && document.documentElement.classList.contains('tre-d');
    if (harKarta) {
      text('Kapitel 1', 'Karlholm Strand', 'Ett framtidsprojekt vid Nordupplands kust');
      satTid(450);
      const t0 = performance.now();
      const p = (async () => { await vila(2600); })();
      const kl = setInterval(() => satKapitel(0, (performance.now() - t0) / 2600), 100);
      await p; clearInterval(kl);
      if (!F || F.slut) return;
      // 2. resan: platsen byggs upp under flygningen
      satKapitel(1, 0);
      text('Kapitel 2', 'Terasshusen', 'Nio radhus vid kajen byggs upp');
      const t1 = performance.now(), kl2 = setInterval(() => satKapitel(1, (performance.now() - t1) / 5600), 100);
      await window.__kartaOppnaRadhus(HUS);
      clearInterval(kl2);
    } else {
      satKapitel(1, 0);
      text('Kapitel 2', 'Terasshusen', 'Nio radhus i första raden mot fjärden');
      if (!v.oppen) await A.oppna(HUS);
      else await A.tillHus(v, HUS, { over: true });
    }
    if (!F || F.slut) return;
    // interiören måste finnas för banan; annars väntar översikten (sällsynt: bara om man startar direkt efter laddningen)
    if (!v.inneMod) { text('Kapitel 2', 'Terasshusen', 'Interiören byggs…'); await tills(() => v.inneMod, 30000); }
    await tills(() => !v.flygning && !v.anim, 6000);
    if (!F || F.slut || !v.inneMod) { if (F && !F.slut) stopp(); return; }
    v.bradska = false;
    // 3. EN bana från översikten genom huset och runt området
    v.nr = HUS; v.lage = 'film'; v.jamfor = 0;
    A.styrInne(v, true);   // OrbitControls släpper avståndet (inne: 1 cm framför ögat)
    const Bn = byggBana();
    F.bana = Bn;
    const Af = filmAnim(Bn);
    F.anim = Af;
    kapitelRad([2.6, 3.6, Bn.tD + 1, ...['Entréplan', 'Övre plan', 'Takvåningen'].map((k) => { const s = Bn.stopp.filter((q) => q.kap === k); return s.length ? s[s.length - 1].lamna - (Bn.stopp[Bn.stopp.indexOf(s[0]) - 1] || { lamna: Bn.tD }).lamna : 1; }), Af.T - (Bn.stopp.length ? Bn.stopp[Bn.stopp.length - 1].lamna : Bn.tD)]);
    satKapitel(2, 0);
    A.flyger(v, true);
    await A.spela(v, Af);
  }
  function avsluta(klart) {
    if (!F || F.slut) return;
    F.slut = true;
    const f = F;
    A.satDorr(v, 'terrass', 0);
    // lamporna tillbaka till dygnets eget läge
    f.lampor.forEach((L) => { L.anv = null; });
    if (v.lampor && v.lampor.tand) v.lampor.tand(v.natt || 0);
    v.inneLage = false; if (v.inneMod) A.doljInne(v);
    A.styrInne(v, false); A.flyger(v, false);
    el.classList.remove('pa', 'paus'); document.documentElement.classList.remove('ksfilm-pa');
    setTimeout(() => { if (!F || F === f) el.hidden = true; }, 600);
    $('.ksfilm__text').classList.remove('syns'); textNy = null; textId++;
    F = null;
    hand('slut');
    if (klart) {
      // slutet: översikten över raden i kvällsljus, kameran står kvar där varvet slutade
      v.lage = 'rad'; v.radLjus = true; v.nr = HUS;
      v.styr.target.copy(f.bana ? f.bana.C.clone().setY(2) : v.styr.target);
      v.iFramVy = false;
      A.visaHusInfo(v);
    }
  }
  function paus(pa) {
    if (!F) return;
    F.paus = pa === undefined ? !F.paus : !!pa;
    if (v.anim && v.anim === F.anim) v.anim.rikt = F.paus ? 0 : 1;
    v.filmPaus = F.paus;
    el.classList.toggle('paus', F.paus);
    $('[data-f="paus"]').setAttribute('aria-label', F.paus ? 'Spela' : 'Pausa');
    hand(F.paus ? 'paus' : 'spelar');
  }
  // nästa kapitel: under kartan och resan går visningen vidare direkt; i banan en tonad övergång till nästa kapitel
  function hoppa() {
    if (!F) return;
    if (!F.anim) { F.hopp = true; return; }
    const Bn = F.bana, A_ = F.anim, st = Bn.stopp, t = A_.t;
    const kapStart = ['Entréplan', 'Övre plan', 'Takvåningen'].map((k) => { const s = st.find((q) => q.kap === k); return s ? s.fram - 2.2 : null; }).filter((x) => x !== null && x > t + .5);
    const tTerr = st.length ? st[st.length - 1].lamna : Bn.tD;
    const mal = kapStart.length ? kapStart[0] : t < tTerr ? tTerr + .7 : A_.T - 6;
    if (mal <= t) return;
    A.dippa(v);
    setTimeout(() => { if (F && F.anim === A_ && v.anim === A_) A_.t = mal; }, lugn ? 0 : 230);
  }
  // Esc / stäng: tillbaka dit man var innan visningen
  async function stopp() {
    if (!F) return;
    const f = F, fore = f.fore;
    if (v.anim && v.anim === f.anim) { const An = v.anim; v.anim = null; v.styr.enabled = true; An.klar(false); }
    avsluta(false);
    satTid(fore.tid);
    if (!fore.oppen) {
      if (v.oppen) A.stang(v);
      return;
    }
    A.dippa(v);
    v.flygning = null;
    v.kamera.position.copy(fore.pos); v.styr.target.copy(fore.mal); v.kamera.fov = fore.fov; v.kamera.updateProjectionMatrix();
    v.lage = fore.lage === 'film' ? 'rad' : fore.lage || 'rad'; v.nr = fore.nr;
    A.visaHusInfo(v);
  }
  return { spela, paus, hoppa, stopp, spelar: () => !!F, pausad: () => !!(F && F.paus) };
}
