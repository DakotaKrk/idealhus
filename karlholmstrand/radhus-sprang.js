/* Sprängvy för ett radhus ("Ta isär huset"), efter Bygg online-husets "Vad ingår?" (husritare-sprang.js
   i idealhus): taket lyfts först, ytterväggarna glider ut längs sina normaler och visar skikten
   (puts – isolering – betong), fönster och dörrar lyfts ut framför sina hål, och sist reser sig
   våningarna med sina bjälklag, så att de möblerade rummen syns staplade som i ett dockskåp.
   De lägenhetsskiljande väggarna och grundplattan står kvar (stommen) och täcker grannarnas snitt.

   Enheten ur raden: radhus-ute.js är hopslagen per material, så enheten skärs bort med
   klipplan på ute-materialen (x0 < x < x1, ovanför terrassdäcket, mellan gatan och markisen).
   I stället visas ett eget skal byggt ur radhus-data.js. Allt hålls i tre nät (puts/betong m.m.,
   metall, glas) där varje hörn vet vilken del det hör till; satT(t) flyttar hörnen, ren funktion av t.

   API: byggSprang(THREE, { renderer, scen, ute, inne, RD }) →
     { grupp, starta(nr), satT(t), stoppa(), steg, etiketter, statistik }
   Koordinater: x längs raden (enhet k i [kB, (k+1)B]), y upp, z från gatan (0) till vattnet (D). */

import * as DATA from './radhus-data.js?v=2';

// ---- tidslinjen (andel av t) ----
const inUt = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const lok = (t, [s, d]) => inUt(Math.min(1, Math.max(0, (t - s) / d)));
const TID = {
  tak: [0.0, 0.3],        // taket lyfts av
  fasadTopp: [0.1, 0.3],  // övre plan
  toppUpp: [0.1, 0.18],   // takvåningens väggar lyfts …
  toppUt: [0.22, 0.2],    // … och glider ut
  fasad0: [0.16, 0.3],    // entréplanets väggar
  skikt: [0.3, 0.22],     // skikten i entréplanets väggar glider isär
  fonster: [0.34, 0.24],  // fönster och dörrar (förskjutna FONSTER_STEG per öppning)
  plan2: [0.54, 0.36],    // takvåningen reser sig först …
  plan1: [0.62, 0.38],    // … sedan övre plan
};
const FONSTER_STEG = 0.012;
// ---- vägar (meter) ----
const UT = 2.2;           // ytterväggarna ut
const UT_VATTEN0 = 1.2;   // entréplanets vattenfasad: kortare väg (planteringarna framför uteplatsen)
const UT_TOPP = 1.2;      // takvåningens indragna väggar: först upp TOPP_UPP, sedan ut (över terrassmöblerna)
const TOPP_UPP = 1.3;
const SKIKT = 0.16;       // avstånd mellan skikten i snittet
const FONSTER_UT = 1.0;   // fönster och dörrar framför sina hål
const FONSTER_UT0 = 0.75; // entréplanets glasparti mot vattnet
const TAK_LYFT = 2.0;     // taket lyfts över takvåningen (och följer sedan med den)
const LYFT = [0, 6.4, 9.0];   // våningarnas lyft: övre plan och takvåningen hamnar över raden

export const STEG = [
  { id: 'hus', namn: 'Huset', t: 0, text: 'Ett av nio radhus: fem rum och 140 m² på tre plan.' },
  { id: 'tak', namn: 'Tak', t: 0.26, text: 'Den låga pulpeten med bandtäckt plåt lyfts av.' },
  { id: 'fasad', namn: 'Fasad', t: 0.5, text: 'Ytterväggarna glider ut och visar skikten: puts, isolering och betong.' },
  { id: 'fonster', namn: 'Fönster & dörrar', t: 0.66, text: 'Glaspartiet mot vattnet, fönstren och dörrarna lyfts ut ur sina hål.' },
  { id: 'vaningar', namn: 'Våningarna', t: 1, text: 'Entréplan, övre plan och takvåning med terrasser, möblerade våning för våning.' },
];

const FARG = {
  puts: '#f1efea', iso: '#e2c77c', betong: '#b4b0a8', platta: '#a7a39b', avjamn: '#d9d3c6', vagg: '#bcb7ae',
  karm: '#2b2e31', bleck: '#3a3d40', krom: '#d9dde0', tak: '#5d6166', racke: '#ecebe7', dack: '#b98f63', lykta: '#fff4dc', stolpe: '#2a2d30',
};

export function byggSprang(THREE, { renderer, scen, ute, inne, RD = DATA } = {}) {
  const { B, D, T, PLAN, Z3A, Z3B, TAK, RACKE, OPPNINGAR, UTE } = RD;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const UPP = V(0, 1, 0);
  const G = PLAN.map(p => p.golv), TK = PLAN.map(p => p.golv + p.takhojd);
  const DT = G[2], VT = DT + 0.2, V3 = DT - 0.15;
  const ZI = T - 0.012;                       // väggens insida (lite bakom inredningens foder)
  const TJ = 0.22, ZT0 = Z3A - TAK.utsprang, ZT1 = Z3B + TAK.utsprang;
  const lut = (TAK.nock - TAK.fot) / (ZT1 - ZT0), vinkel = Math.atan(lut);
  const takOver = z => TAK.nock - (z - ZT0) * lut;
  const takUnder = z => takOver(z) - TJ / Math.cos(vinkel);
  const KARM = 0.06, KDJ = 0.07, KN = -0.11;
  const TR = { u0: 0.15, u1: 2.3, z0: 6.1, z1: 8.2 };   // trapphålet (som i radhus-inne.js)

  const grupp = new THREE.Group(); grupp.name = 'radhus-sprang'; grupp.visible = false; grupp.matrixAutoUpdate = false;
  const enhet = new THREE.Group(); enhet.name = 'sprang-enhet'; grupp.add(enhet);
  if (scen) scen.add(grupp);

  const mat = {
    skal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }),
    metall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.4 }),
    glas: new THREE.MeshPhysicalMaterial({ color: '#a6cfd4', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.6, specularIntensity: 1, ior: 1.5 }),
  };

  // ---------------------------------------------------------------------------------------------
  // Delarna: varje del har en förflyttning som funktion av t
  // ---------------------------------------------------------------------------------------------
  let delar, hinkar, nat = [], etiketter = [], fasStart = [];
  const lyft = (v, t) => (v === 0 ? 0 : LYFT[v] * lok(t, v === 1 ? TID.plan1 : TID.plan2));
  function del(namn, f) { delar.push({ namn, f, v: V(0, 0, 0) }); return delar.length - 1; }

  function lagg(hink, geo, d, farg) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count, c = new THREE.Color(farg), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    hinkar[hink].push({ pos: g.attributes.position.array, nor: g.attributes.normal.array, col, d });
    g.dispose();
  }
  const ROT = new THREE.Matrix4(), EUL = new THREE.Euler();
  function lada(hink, d, farg, w, h, dd, x, y, z, M = null, rot = null) {
    const g = new THREE.BoxGeometry(w, h, dd);
    if (rot) g.applyMatrix4(ROT.makeRotationFromEuler(EUL.set(rot[0] || 0, rot[1] || 0, rot[2] || 0)));
    g.translate(x, y, z);
    if (M) g.applyMatrix4(M);
    lagg(hink, g, d, farg);
  }
  const blk = (hink, d, farg, x0, y0, z0, x1, y1, z1) => lada(hink, d, farg, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

  // vägg i xy-planet (u = x) med hål, utdragen i z mellan za och zb
  function vaggSkikt(d, farg, kontur, hal, za, zb) {
    const s = new THREE.Shape(kontur.map(p => new THREE.Vector2(p[0], p[1])));
    hal.forEach(o => {
      const p = new THREE.Path();
      if (o.typ === 'rund') p.absarc(o.x0 + o.b / 2, o.y0 + o.b / 2, o.b / 2, 0, Math.PI * 2, true);
      else { p.moveTo(o.x0, o.y0); p.lineTo(o.x0, o.y0 + o.h); p.lineTo(o.x0 + o.b, o.y0 + o.h); p.lineTo(o.x0 + o.b, o.y0); p.lineTo(o.x0, o.y0); }
      s.holes.push(p);
    });
    const g = new THREE.ExtrudeGeometry(s, { depth: zb - za, bevelEnabled: false, curveSegments: 36 });
    g.translate(0, 0, za);
    lagg('skal', g, d, farg);
  }
  // platta i xz-planet (polygon [x, z]) mellan y0 och y1
  function platta(d, farg, poly, y0, y1) {
    const s = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
    g.rotateX(Math.PI / 2); g.translate(0, y1, 0);      // (x, s, w) → (x, y1 − w, s)
    lagg('skal', g, d, farg);
  }

  // fönster eller dörr i fasaden med basen M (u åt höger sett utifrån, n ut), som i radhus-ute.js
  function oppning(M, o, d) {
    const { u0, v0, b, typ } = o, h = typ === 'rund' ? b : o.h, cu = u0 + b / 2, cv = v0 + h / 2;
    const L = (hink, farg, w, hh, dd, u, v, n) => lada(hink, d, farg, w, hh, dd, u, v, n, M);
    if (typ === 'rund') {
      const r = b / 2, ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
      const inre = new THREE.Path(); inre.absarc(0, 0, r - KARM - 0.01, 0, Math.PI * 2, true); ring.holes.push(inre);
      const rg = new THREE.ExtrudeGeometry(ring, { depth: KDJ, bevelEnabled: false, curveSegments: 40 });
      rg.translate(cu, cv, KN - KDJ / 2); rg.applyMatrix4(M); lagg('metall', rg, d, FARG.karm);
      const gl = new THREE.CircleGeometry(r - KARM, 40); gl.translate(cu, cv, KN); gl.applyMatrix4(M); lagg('glas', gl, d, '#ffffff');
      return;
    }
    if (typ === 'sk' && o.fonster && o.dorr && !o.__del) {
      // glaspartiet mot terrassen: tvådelat fönster på bröstning, mörk bred post och en altandörr (radhus-data)
      const fo = o.fonster, dr = o.dorr, off = u0 - o.u, fu = fo.u + off, du = dr.u + off;
      oppning(M, { ...fo, u0: fu, v0: v0 + fo.sill, typ: 'f', __del: 1 }, d);
      L('metall', FARG.karm, fo.b, fo.sill, KDJ, fu + fo.b / 2, v0 + fo.sill / 2, KN);   // bröstningen
      const p0 = fu + fo.b, p1 = du; if (p1 - p0 > 0.01) L('metall', FARG.karm, p1 - p0, h, KDJ, (p0 + p1) / 2, cv, KN);   // posten
      oppning(M, { u0: du, v0, b: dr.b, h, sill: 0, typ: 'dg', __del: 1 }, d);
      return;
    }
    L('metall', FARG.karm, b, KARM, KDJ, cu, v0 + h - KARM / 2, KN);
    L('metall', FARG.karm, KARM, h, KDJ, u0 + KARM / 2, cv, KN);
    L('metall', FARG.karm, KARM, h, KDJ, u0 + b - KARM / 2, cv, KN);
    L('metall', FARG.karm, b, typ === 'd' || typ === 'dg' || typ === 'sk' ? 0.04 : KARM, KDJ + 0.02, cu, v0 + 0.02, KN);
    if (o.sill > 0.02) {   // fönsterbleck med droppkant
      L('metall', FARG.bleck, b + 0.06, 0.025, 0.2, cu, v0, KN + 0.07);
      L('metall', FARG.bleck, b + 0.06, 0.05, 0.012, cu, v0 - 0.025, 0.065);
    }
    const ib = b - 2 * KARM, ih = h - 2 * KARM;
    if (typ === 'd') {
      const gb = 0.16, gx = u0 + KARM + 0.18 + gb / 2;
      const xa = u0 + KARM, xb = gx - gb / 2, xc = gx + gb / 2, xd = u0 + b - KARM;
      const bl = (w, x) => L('metall', FARG.karm, w, ih + KARM - 0.04, 0.05, x, v0 + 0.04 + (ih + KARM - 0.04) / 2, KN - 0.01);
      bl(xb - xa, (xa + xb) / 2); bl(xd - xc, (xc + xd) / 2);
      L('metall', FARG.karm, gb, 0.25, 0.05, gx, v0 + 0.165, KN - 0.01);
      L('metall', FARG.karm, gb, 0.25, 0.05, gx, v0 + h - KARM - 0.125, KN - 0.01);
      L('glas', '#ffffff', gb, ih - 0.46, 0.008, gx, cv + 0.02, KN - 0.01);
      L('metall', FARG.krom, 0.03, 0.9, 0.03, u0 + b - KARM - 0.12, v0 + 1.05, KN + 0.035);
      return;
    }
    const rutor = typ === 'sk' ? Math.max(2, Math.round(b / 1.1)) : (b > 1.3 ? 2 : 1);
    for (let i = 1; i < rutor; i++) L('metall', FARG.karm, 0.07, ih, KDJ, u0 + KARM + ib * i / rutor, cv, KN);
    if (typ === 'dg') L('metall', FARG.krom, 0.025, 0.45, 0.025, u0 + b - KARM - 0.1, v0 + 1.05, KN + 0.045);
    L('glas', '#ffffff', ib, ih, 0.008, cu, cv, KN);
  }

  function racke(d, x0, z0, x1, z1, y0) {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, top = DT + RACKE, r = [0, ry, 0];
    lada('glas', d, '#ffffff', len - 0.02, top - y0 - 0.06, 0.012, cx, (y0 + top - 0.04) / 2, cz, null, r);
    lada('metall', d, FARG.racke, len, 0.035, 0.06, cx, top - 0.0175, cz, null, r);
    lada('metall', d, FARG.bleck, len, 0.05, 0.05, cx, y0 + 0.025, cz, null, r);
    for (let i = 1; i <= 4; i++) lada('metall', d, FARG.racke, len - 0.04, 0.012, 0.02, cx, y0 + (top - y0) * i / 5.2, cz, null, r);
  }

  // ---------------------------------------------------------------------------------------------
  // Bygget (i enhetens lokala system: x 0..B)
  // ---------------------------------------------------------------------------------------------
  function bygg(x0Varld, k = 1) {
    const ANT = RD.ANTAL || 9, gavel = k === 0 ? -1 : k === ANT - 1 ? 1 : 0;   // −1: Hus 1 (gavel i x = 0), +1: sista huset
    delar = []; hinkar = { skal: [], metall: [], glas: [] }; etiketter.length = 0;
    const STILL = del('stomme', (t, v) => v.set(0, 0, 0));
    const P1 = del('plan1', (t, v) => v.set(0, lyft(1, t), 0));
    const P2 = del('plan2', (t, v) => v.set(0, lyft(2, t), 0));
    const TAKD = del('tak', (t, v) => v.set(0, TAK_LYFT * lok(t, TID.tak) + lyft(2, t), 0));

    // fasaddelarna: sida (+1 vatten, −1 gata), band (0 entréplan, 1 övre plan), skikt k (0 betong, 1 isolering, 2 puts)
    const bandDel = (n, band, k) => del('fasad', (t, v) => {
      const ut = (band === 0 && n > 0 ? UT_VATTEN0 : UT) * lok(t, band === 0 ? TID.fasad0 : TID.fasadTopp) + (band === 0 ? SKIKT * k * lok(t, TID.skikt) : 0);
      v.set(0, lyft(band, t), n * ut);
    });
    const toppDel = n => del('topp', (t, v) => v.set(0, lyft(2, t) + TOPP_UPP * lok(t, TID.toppUpp), n * UT_TOPP * lok(t, TID.toppUt)));
    let nFonster = 0;
    const fonsterDel = (vagg, n, ut = FONSTER_UT) => {
      const i = nFonster++, w = delar[vagg];
      const r = typeof n === 'number' ? V(0, 0, n) : n;
      return del('fonster', (t, v) => { w.f(t, v); v.addScaledVector(r, ut * lok(t, [TID.fonster[0] + i * FONSTER_STEG, TID.fonster[1]])); });
    };

    // skikten utifrån: puts 20 mm, isolering 130 mm, betong resten (illustrativt)
    const skikt = (n, zYta) => {
      const s = [[ZI, 0.15, FARG.betong], [0.15, 0.02, FARG.iso], [0.02, 0, FARG.puts]];   // [inre, yttre] djup från ytan
      return s.map(([a, b2, f]) => (n > 0 ? [zYta - a, zYta - b2, f] : [zYta + b2, zYta + a, f]));
    };
    const halFor = (lista, plan) => lista.filter(o => o.plan === plan).map(o => ({ ...o, x0: o.u, y0: G[o.plan] + o.sill }));

    const sidor = [
      { n: 1, z: D, lista: OPPNINGAR.vatten, M: new THREE.Matrix4().makeBasis(V(1, 0, 0), UPP, V(0, 0, 1)).setPosition(0, 0, D), u: o => o.u },
      { n: -1, z: 0, lista: OPPNINGAR.gata, M: new THREE.Matrix4().makeBasis(V(-1, 0, 0), UPP, V(0, 0, -1)).setPosition(B, 0, 0), u: o => B - (o.u + o.b) },
    ];
    const putsDel = {};
    sidor.forEach(S => {
      const band = [[0, G[1]], [G[1], VT]];
      band.forEach(([y0, y1], bi) => {
        const hal = halFor(S.lista, bi);
        const lager = skikt(S.n, S.z);
        const dd = lager.map((_, k) => bandDel(S.n, bi, k));
        lager.forEach(([za, zb, f], k) => vaggSkikt(dd[k], f, [[0, y0], [B, y0], [B, y1], [0, y1]], hal, za, zb));
        if (bi === 0) putsDel[S.n] = dd[2];
        hal.forEach(o => oppning(S.M, { ...o, u0: S.u(o), v0: o.y0 }, fonsterDel(dd[0], S.n, bi === 0 && S.n > 0 ? FONSTER_UT0 : FONSTER_UT)));
        if (bi === 1) {   // bröstningen mot takterrassen: plåtavtäckning och glasräcke
          const zc = S.n > 0 ? D - T / 2 : T / 2;
          blk('metall', dd[0], FARG.bleck, 0, VT, S.n > 0 ? D - T : -0.03, B, VT + 0.03, S.n > 0 ? D + 0.03 : T);
          racke(dd[0], 0.05, zc, B - 0.05, zc, VT + 0.03);
        }
      });
      // takvåningens indragna vägg
      const zt = S.n > 0 ? Z3B : Z3A, yt = takUnder(zt) + 0.04, dt = toppDel(S.n);
      const hal = halFor(S.lista, 2);
      skikt(S.n, zt).forEach(([za, zb, f]) => vaggSkikt(dt, f, [[0, V3], [B, V3], [B, yt], [0, yt]], hal, za, zb));
      const Mt = S.M.clone().setPosition(S.n > 0 ? 0 : B, 0, zt);
      hal.forEach(o => oppning(Mt, { ...o, u0: S.u(o), v0: o.y0 }, fonsterDel(dt, S.n)));
    });

    // gaveln på radens ändhus: puts – isolering – betong med gavelfönstren, bröstning och räcke mot takterrasserna
    if (gavel) {
      const dg = del('gavel', (t, v) => v.set(gavel * UT * lok(t, TID.fasadTopp), 0, 0)), xu = gavel < 0 ? -0.002 : B + 0.002;
      const kontur = [[0.002, 0], [D - 0.002, 0], [D - 0.002, DT], [Z3B, DT], [Z3B, takUnder(Z3B) + 0.04], [Z3A, takUnder(Z3A) + 0.04], [Z3A, DT], [0.002, DT]];
      const hal = ((gavel < 0 && OPPNINGAR.gavel1) || OPPNINGAR.gavel).map(o => ({ ...o, x0: o.u, y0: G[o.plan] + o.sill }));   // Hus 1: gavel1
      [[ZI, 0.15, FARG.betong], [0.15, 0.02, FARG.iso], [0.02, 0, FARG.puts]].forEach(([a, b2, f]) => {
        const xa = gavel < 0 ? xu + b2 : xu - a, xb = gavel < 0 ? xu + a : xu - b2;
        const sh = new THREE.Shape(kontur.map(p => new THREE.Vector2(p[0], p[1])));
        hal.forEach(o => { const pa = new THREE.Path(); if (o.typ === 'rund') pa.absarc(o.x0 + o.b / 2, o.y0 + o.b / 2, o.b / 2, 0, Math.PI * 2, true); else { pa.moveTo(o.x0, o.y0); pa.lineTo(o.x0, o.y0 + o.h); pa.lineTo(o.x0 + o.b, o.y0 + o.h); pa.lineTo(o.x0 + o.b, o.y0); pa.lineTo(o.x0, o.y0); } sh.holes.push(pa); });
        const g = new THREE.ExtrudeGeometry(sh, { depth: xb - xa, bevelEnabled: false, curveSegments: 36 });
        g.rotateY(-Math.PI / 2); g.translate(xb, 0, 0);   // (s, y, w) → (−w, y, s)
        lagg('skal', g, dg, f);
      });
      const Mg = gavel < 0 ? new THREE.Matrix4().makeBasis(V(0, 0, 1), UPP, V(-1, 0, 0)).setPosition(xu, 0, 0) : new THREE.Matrix4().makeBasis(V(0, 0, -1), UPP, V(1, 0, 0)).setPosition(xu, 0, D);
      hal.forEach(o => oppning(Mg, { ...o, u0: gavel < 0 ? o.u : D - (o.u + o.b), v0: o.y0 }, fonsterDel(dg, V(gavel, 0, 0))));
      const x0b = gavel < 0 ? xu : B - T, x1b = gavel < 0 ? T : xu, xr = gavel < 0 ? T / 2 : B - T / 2;
      [[T, Z3A, T + 0.02, Z3A - 0.05], [Z3B, D - T, Z3B + 0.05, D - T - 0.02]].forEach(([za, zb, ra, rb]) => {
        blk('skal', dg, FARG.puts, x0b, DT, za, x1b, VT, zb);
        blk('metall', dg, FARG.bleck, x0b - 0.03 * (gavel < 0), VT, za, x1b + 0.03 * (gavel > 0), VT + 0.03, zb);
        racke(dg, xr, ra, xr, rb, VT + 0.03);
      });
    }

    // markisen över glaspartiet och entréns lykta och husnummer följer putsen
    {
      const sk = OPPNINGAR.vatten.find(o => o.typ === 'sk'), M = UTE.markis, cx = sk.u + sk.b / 2, d = putsDel[1];
      lada('metall', d, FARG.karm, M.b, 0.07, M.djup, cx, M.y, D + M.djup / 2, null, [-0.05, 0, 0]);
      lada('metall', d, FARG.bleck, M.b, 0.02, 0.05, cx, M.y + 0.05, D + 0.025);
      [-1, 1].forEach(s => {
        const a = V(cx + s * (M.b / 2 - 0.15), M.y + 0.55, D), b2 = V(cx + s * (M.b / 2 - 0.15), M.y + 0.02, D + M.djup - 0.05);
        const dv = b2.clone().sub(a), g = new THREE.CylinderGeometry(0.01, 0.01, dv.length(), 6);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPP, dv.clone().normalize())); g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2);
        lagg('metall', g, d, FARG.krom);
      });
      const dorr = OPPNINGAR.gata.find(o => o.typ === 'd'), dc = dorr.u + dorr.b / 2, lx = dc + dorr.b / 2 + 0.3, dg = putsDel[-1];
      blk('metall', dg, FARG.stolpe, lx - 0.07, 2.05, -0.1, lx + 0.07, 2.35, 0);
      blk('skal', dg, FARG.lykta, lx - 0.05, 2.09, -0.11, lx + 0.05, 2.31, -0.09);
      blk('metall', dg, FARG.karm, dc - dorr.b / 2 - 0.45, 1.55, -0.012, dc - dorr.b / 2 - 0.2, 1.8, 0);
    }

    // stommen: lägenhetsskiljande väggar (står kvar och täcker grannarnas snitt) och grundplattan
    {
      const e = 0.004, z0 = 0.01, z1 = D - 0.01, zi0 = ZI - e, zi1 = D - ZI + e;
      const prof = [[z0, 0], [z1, 0], [z1, VT - e], [zi1, VT - e], [zi1, DT - e], [Z3B - 0.01, DT - e], [Z3B - 0.01, takUnder(Z3B) - 0.005],
        [Z3A + 0.01, takUnder(Z3A) - 0.005], [Z3A + 0.01, DT - e], [zi0, DT - e], [zi0, VT - e], [z0, VT - e]];
      const tj = 0.135;
      [0, B - tj].filter((x, i) => gavel !== (i ? 1 : -1)).forEach(x => {   // ändhusen: gaveln är ytterväggen där (annars står en hel vägg i vägen för gavelfönstren)
        const g = new THREE.ExtrudeGeometry(new THREE.Shape(prof.map(p => new THREE.Vector2(p[0], p[1]))), { depth: tj, bevelEnabled: false });
        g.rotateY(-Math.PI / 2); g.translate(x + tj, 0, 0);   // (s, y, w) → (−w, y, s)
        lagg('skal', g, STILL, FARG.vagg);
      });
      // tunna takbitar i gränserna: täcker grannarnas takskiva när taket lyfts
      const len = (ZT1 - ZT0) / Math.cos(vinkel), mid = (ZT0 + ZT1) / 2, yMid = (takOver(mid) + takUnder(mid)) / 2;
      [0.01, B - 0.01].forEach(x => lada('metall', STILL, FARG.tak, 0.02, TJ - 0.012, len - 0.01, x, yMid, mid, null, [vinkel, 0, 0]));
      blk('skal', STILL, FARG.platta, 0.003, -0.3, 0.003, B - 0.003, G[0] - 0.012, D - 0.003);
    }

    // bjälklagen (följer våningen ovanför) med trapphål; takterrassernas däck och sidoräcken
    const BX0 = 0.135, BX1 = B - 0.135, BZ0 = ZI, BZ1 = D - ZI;
    const medHal = [[BX0, BZ0], [BX1, BZ0], [BX1, BZ1], [BX0, BZ1], [BX0, TR.z1], [TR.u1, TR.z1], [TR.u1, TR.z0], [BX0, TR.z0]];
    platta(P1, FARG.platta, medHal, TK[0] + 0.012, G[1] - 0.07);
    platta(P1, FARG.avjamn, medHal, G[1] - 0.07, G[1] - 0.012);
    platta(P2, FARG.platta, medHal, TK[1] + 0.012, DT - 0.1);
    platta(P2, FARG.avjamn, [[BX0, Z3A], [BX1, Z3A], [BX1, Z3B], [BX0, Z3B], [BX0, TR.z1], [TR.u1, TR.z1], [TR.u1, TR.z0], [BX0, TR.z0]].map(p => [p[0], Math.min(Math.max(p[1], Z3A), Z3B)]), DT - 0.1, DT - 0.012);
    blk('skal', P2, FARG.dack, 0, DT - 0.1, ZI + 0.002, B, DT, Z3A - 0.002);
    blk('skal', P2, FARG.dack, 0, DT - 0.1, Z3B + 0.002, B, DT, D - ZI - 0.002);
    [0.03, B - 0.03].filter((x, i) => !(gavel < 0 && i === 0) && !(gavel > 0 && i === 1)).forEach(x => { racke(P2, x, T + 0.02, x, Z3A - 0.05, DT); racke(P2, x, Z3B + 0.05, x, D - T - 0.02, DT); });

    // taket: låg pulpet med falsar, vattenbräda, hängränna (falsarna i samma takt som raden)
    {
      const len = (ZT1 - ZT0) / Math.cos(vinkel), mid = (ZT0 + ZT1) / 2, yMid = (takOver(mid) + takUnder(mid)) / 2, r = [vinkel, 0, 0];
      const TX0 = gavel < 0 ? -TAK.utsprang * 0.7 : 0, TX1 = gavel > 0 ? B + TAK.utsprang * 0.7 : B;
      lada('metall', TAKD, FARG.tak, TX1 - TX0, TJ, len, (TX0 + TX1) / 2, yMid, mid, null, r);
      if (gavel) lada('metall', TAKD, FARG.tak, 0.025, TJ + 0.04, len, gavel < 0 ? TX0 - 0.01 : TX1 + 0.015, yMid - 0.02, mid, null, r);
      const yR = takOver(mid) + 0.02 * Math.cos(vinkel);
      const fas = (((0.005 - x0Varld) % 0.5) + 0.5) % 0.5;
      for (let x = fas - 0.5; x < TX1; x += 0.5) if (x > TX0 + 0.02 && x < TX1 - 0.02) lada('metall', TAKD, FARG.tak, 0.03, 0.04, len, x, yR, mid, null, r);
      const yF = takOver(ZT1), yN = takOver(ZT0);
      blk('metall', TAKD, FARG.tak, TX0, yF - TJ - 0.03, ZT1, TX1, yF + 0.01, ZT1 + 0.025);
      blk('metall', TAKD, FARG.tak, TX0, yN - TJ - 0.03, ZT0 - 0.025, TX1, yN + 0.01, ZT0);
      const ranna = new THREE.CylinderGeometry(0.07, 0.07, TX1 - TX0, 12, 1, false, 0, Math.PI);
      ranna.rotateZ(Math.PI / 2); ranna.rotateX(-Math.PI / 2); ranna.translate((TX0 + TX1) / 2, yF - TJ + 0.02, ZT1 + 0.1);
      lagg('metall', ranna, TAKD, FARG.tak);
    }

    // ---- etiketterna (punkt i enhetens system + den del den följer) ----
    const sk = OPPNINGAR.vatten.find(o => o.typ === 'sk');
    const E = (text, lp, d, fran, steg, n = UPP) => etiketter.push({ text, punkt: V(0, 0, 0), normal: n.clone(), fran, steg, lok: lp, del: d });
    const VAT = V(0, 0, 1);
    E('Tak · bandtäckt plåt', V(B * 0.72, takOver((ZT0 + ZT1) / 2) + 0.05, (ZT0 + ZT1) / 2), TAKD, 0.14, 'tak');
    E('Puts · isolering · betong', V(B, G[1] - 0.02, D - 0.09), putsDel[1] - 1, 0.36, 'fasad', V(1, 0, 1).normalize());
    E('Fönster & dörrar', V(sk.u + sk.b * 0.75, G[0] + sk.h * 0.62, D + KN), delar.findIndex(x => x.namn === 'fonster'), 0.52, 'fonster', VAT);
    E('Lägenhetsskiljande vägg', gavel > 0 ? V(0.14, 4.4, D - 2.4) : V(B - 0.07, takUnder((Z3A + Z3B) / 2) - 0.01, (Z3A + Z3B) / 2), STILL, 0.72, 'vaningar');
    E(PLAN[2].namn + ' med terrasser', V(B * 0.5, DT + 1.2, (Z3B + D) / 2 + 0.6), P2, 0.76, 'vaningar');
    E(PLAN[1].namn, V(0.6, G[1] + 1.25, D - ZI - 0.3), P1, 0.82, 'vaningar', VAT);
    E(PLAN[0].namn, V(0.6, G[0] + 1.25, D - ZI - 0.3), STILL, 0.86, 'vaningar', VAT);

    // ---- slå ihop till tre nät ----
    nat.forEach(N => { enhet.remove(N.mesh); N.mesh.geometry.dispose(); });
    nat = Object.keys(hinkar).map(k => {
      const lista = hinkar[k]; let n = 0;
      lista.forEach(b => { n += b.pos.length / 3; });
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), dl = new Uint16Array(n);
      let o = 0;
      lista.forEach(b => { pos.set(b.pos, o * 3); nor.set(b.nor, o * 3); col.set(b.col, o * 3); dl.fill(b.d, o, o + b.pos.length / 3); o += b.pos.length / 3; });
      const geo = new THREE.BufferGeometry();
      const pa = new THREE.BufferAttribute(pos, 3); pa.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', pa); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat[k]);
      mesh.name = 'sprang-' + k; mesh.frustumCulled = false;
      mesh.castShadow = k !== 'glas'; mesh.receiveShadow = k !== 'glas';
      if (k === 'glas') mesh.renderOrder = 2;
      enhet.add(mesh);
      return { mesh, orig: pos.slice(), dl };
    });
    hinkar = null;
  }

  // ---------------------------------------------------------------------------------------------
  // Klippningen av raden (ute) och inredningens våningar
  // ---------------------------------------------------------------------------------------------
  const sparat = { mat: new Map(), lokal: false, inne: null, inneSyns: true };
  function klipp(x0, x1) {
    const ug = ute.grupp; ug.updateMatrixWorld(true);
    const Mw = ug.matrixWorld;
    const pl = (nx, ny, nz, c) => new THREE.Plane(V(nx, ny, nz), c).applyMatrix4(Mw);
    const bas = () => [pl(-1, 0, 0, x0), pl(1, 0, 0, -x1), pl(0, -1, 0, G[0] + 0.005), pl(0, 0, -1, -0.5)];
    const vanlig = [...bas(), pl(0, 0, 1, -(D + 1.35))];   // med markisen
    const mobler = [...bas(), pl(0, 0, 1, -(D + 2.25))];   // uteplatsens bord och stolar (fasaden glider ut dit)
    // material med något i uteplatsens möbelzon (bord och stolar) får det längre snittet; planteringarna står kvar
    const zon = new THREE.Box3(V(x0 + 0.3, 0.2, D + 0.3), V(x1 - 0.3, 1.0, D + 1.9)), p = V(0, 0, 0), inv = Mw.clone().invert(), M = new THREE.Matrix4();
    const mobelMat = new Set();
    ug.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position) return;
      const a = o.geometry.attributes.position, ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.every(x => mobelMat.has(x))) return;
      M.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(M); if (zon.containsPoint(p)) { ms.forEach(x => mobelMat.add(x)); break; } }
    });
    ug.traverse(o => {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        if (!sparat.mat.has(m)) sparat.mat.set(m, { cp: m.clippingPlanes, ci: m.clipIntersection, cs: m.clipShadows });
        m.clippingPlanes = mobelMat.has(m) ? mobler : vanlig; m.clipIntersection = true; m.clipShadows = true;
      });
    });
  }
  function avklipp() {
    sparat.mat.forEach((s, m) => { m.clippingPlanes = s.cp; m.clipIntersection = s.ci; m.clipShadows = s.cs; });
    sparat.mat.clear();
  }

  let aktiv = null, tNu = 0;
  const VW = V(0, 0, 0);
  function satT(t) {
    tNu = t = Math.min(1, Math.max(0, +t || 0));
    if (!aktiv) return;
    delar.forEach(d => d.f(t, d.v));
    nat.forEach(N => {
      const a = N.mesh.geometry.attributes.position, arr = a.array, o = N.orig, dl = N.dl;
      for (let i = 0, n = dl.length; i < n; i++) {
        const v = delar[dl[i]].v, j = i * 3;
        arr[j] = o[j] + v.x; arr[j + 1] = o[j + 1] + v.y; arr[j + 2] = o[j + 2] + v.z;
      }
      a.needsUpdate = true;
    });
    if (inne && sparat.inne) {
      inne.vaningar.forEach((v, i) => { v.grupp.position.y = sparat.inne[i] + lyft(i, t); });
      if (inne.yttak && sparat.inne[3] !== undefined) inne.yttak.position.y = sparat.inne[3] + lyft(2, t);
    }
    grupp.updateMatrixWorld(true);
    etiketter.forEach(e => { VW.copy(e.lok).add(delar[e.del].v); e.punkt.copy(VW).applyMatrix4(enhet.matrixWorld); });
    // (normal: åt vilket håll etiketten vetter, i världen; visaren kan dölja etiketter på husets baksida)
  }

  function starta(nr) {
    if (aktiv) stoppa();
    const k = Math.max(1, Math.min(RD.ANTAL || 9, nr | 0)) - 1, x0 = k * B, x1 = x0 + B;
    bygg(x0, k);
    if (ute) {
      if (!grupp.parent) (scen || ute.grupp.parent).add(grupp);
      ute.grupp.updateMatrixWorld(true); grupp.parent.updateMatrixWorld(true);
      grupp.matrix.copy(grupp.parent.matrixWorld).invert().multiply(ute.grupp.matrixWorld);
      if (renderer) { sparat.lokal = renderer.localClippingEnabled; renderer.localClippingEnabled = true; }
      klipp(x0 - (k === 0 ? 0.6 : 0), x1 + (k === (RD.ANTAL || 9) - 1 ? 0.6 : 0));
    }
    enhet.position.set(x0, 0, 0); enhet.updateMatrix();
    grupp.visible = true;
    if (inne) {
      sparat.inne = inne.vaningar.map(v => v.grupp.position.y);
      if (inne.yttak) sparat.inne[3] = inne.yttak.position.y;
      sparat.inneSyns = inne.grupp.visible; inne.grupp.visible = true;
    }
    aktiv = { nr: k + 1, x0, x1 };
    satT(tNu);
    return aktiv;
  }

  function stoppa() {
    if (!aktiv) return;
    satT(0);
    if (ute) { avklipp(); if (renderer) renderer.localClippingEnabled = sparat.lokal; }
    if (inne && sparat.inne) {
      inne.vaningar.forEach((v, i) => { v.grupp.position.y = sparat.inne[i]; });
      if (inne.yttak && sparat.inne[3] !== undefined) inne.yttak.position.y = sparat.inne[3];
      inne.grupp.visible = sparat.inneSyns; sparat.inne = null;
    }
    grupp.visible = false; aktiv = null; tNu = 0;
  }

  const statistik = () => {
    let tri = 0; nat.forEach(N => { tri += N.mesh.geometry.attributes.position.count / 3; });
    return { nat: nat.length, trianglar: tri, delar: delar ? delar.length : 0 };
  };
  return { grupp, starta, satT, stoppa, steg: STEG, etiketter, statistik, lyft: (v, t) => lyft(v, t), get t() { return tNu; }, get nr() { return aktiv && aktiv.nr; } };
}
