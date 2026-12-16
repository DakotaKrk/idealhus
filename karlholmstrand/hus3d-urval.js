/* Urvalet: vad som ritas i var och ett av de tre passen (duken, skuggkartan, vattnets spegelbild).
   Varje pass får bara det som det kan visa, och i den detalj det kan visa:
     duken     det som kameran ser; inifrån bara det som syns genom husets öppningar mot gatan och vattnet
     skuggan   det som ligger i skuggrutan; grannhusens lister, båtar på håll och stadens småsaker kastar ingen synlig skugga
     spegeln   det som kan speglas i vattnet, i grövre nivåer (bilden är mjuk av vågorna)
   Klumparnas bitar (radhus-klump.js) och de tunga fasta näten i omgivningen får en indexbuffert med en sträcka per
   pass; den skrivs om bara när urvalet ändras. Ett näts grövre nivå svetsar hörn som ligger närmare varandra än en
   bildpunkt (bara indexen ändras, hörnen är desamma), så bytet syns inte.

     const u = skapaUrval(THREE, v, RD);  u.ram();  innan spegeln och duken ritas
     u.pass = 2 medan spegeln ritas, annars 1                                                        */

const TAN21 = Math.tan(21 * Math.PI / 180);
// nät i omgivningen som får nivåer och rutor (fasta) eller nivåer och färre exemplar (instansade)
const TUNGA = /^(karta-(mark|kantsten|kvarter|gatudetalj|smadelar|villabilar|hus)|nara-hus|strand-(segelbat|motorbat|snipa|master|boj|sjomarke|phsten|bryggor|stenar|ting|beslag)|ph-)/;
const GLESA = /^karta-(smadelar|villabilar)/;                 // instanser utanför bild tas bort
const UTAN_SKUGGA = /^(nara-hus-detalj|karta-(kvarter|smadelar|villabilar|gatudetalj|kantsten)|strand-(master|boj|sjomarke|ting|beslag)|ph-ocean)/;
const BATSKUGGA = /^strand-(segelbat|motorbat|snipa)/;        // vattnet tar inte emot skuggor: båtens egen syns bara nära
const UTAN_SPEGEL2 = /^(nara-hus-detalj|karta-(kvarter-detalj|kantsten|gatudetalj|smadelar|villabilar)|strand-(master|beslag|ting)|inne-|skymmare|ute-husnummer)/;

export function skapaUrval(THREE, v, RD) {
  const U = { pass: 1, klar: 0, vakt: 0, skrivna: 0 }, REC = [], SETT = new WeakSet();
  const B3 = THREE.Box3, M4 = new THREE.Matrix4(), PL = Array.from({ length: 6 }, () => [0, 0, 0, 0]), PS = Array.from({ length: 6 }, () => [0, 0, 0, 0]);
  let vattenY = -0.9, inne = null, K = { x: 1e9, y: 0, z: 0 }, pxm = 1172, iso = false, ensam = null, forraLage = '', kajZ = 1e9;

  // ---------- frågan som three.js ställer för varje nät i varje pass ----------
  const skuggFr = v.sol.shadow.getFrustum(), forr = THREE.Frustum.prototype.intersectsObject;
  const passAv = (f) => (f === skuggFr ? 2 : U.pass === 2 ? 4 : 1);
  if (!THREE.Frustum.prototype.__urval) {
    THREE.Frustum.prototype.__urval = true;
    THREE.Frustum.prototype.intersectsObject = function (o) {
      const h = v.urval; if (h) { const q = o.userData.__ur; if (q !== undefined && (q.bort & passAv(this))) return false; }
      return forr.call(this, o);
    };
  }

  // ---------- nivåer som bara ändrar indexen ----------
  // hörn i samma ruta, med samma riktning och färg, pekar på samma (första) hörn; trianglar utan yta försvinner
  function* grovre(g, ix, cell, P) {
    const N = g.attributes.normal, C = g.attributes.color, n = P.length / 3, rep = new Int32Array(n).fill(-1), M = new Map(), s = 1 / cell, ut = [];
    const r = (i) => {
      if (rep[i] >= 0) return rep[i];
      let k = ((Math.round(P[i * 3] * s) + 1e5) * 4e10 + (Math.round(P[i * 3 + 1] * s) + 1e5) * 2e5 + Math.round(P[i * 3 + 2] * s) + 1e5);
      let h = 0;
      if (N) { const a = N.getX(i), b = N.getY(i), c = N.getZ(i), ax = Math.abs(a), ay = Math.abs(b), az = Math.abs(c); h = ax >= ay && ax >= az ? (a > 0 ? 0 : 1) : ay >= az ? (b > 0 ? 2 : 3) : (c > 0 ? 4 : 5); }
      if (C) h += 6 * (Math.round(C.getX(i) * 4) * 25 + Math.round(C.getY(i) * 4) * 5 + Math.round(C.getZ(i) * 4));
      const kk = k + '|' + h; let q = M.get(kk); if (q === undefined) M.set(kk, q = i); return (rep[i] = q);
    };
    for (let t = 0; t < ix.length; t += 3) {
      const a = r(ix[t]), b = r(ix[t + 1]), c = r(ix[t + 2]);
      if (t % 2250 === 2247) yield;
      if (a === b || b === c || a === c) continue;
      // samma plats men olika riktning: också utan yta
      const d = (i, j) => Math.abs(P[i * 3] - P[j * 3]) + Math.abs(P[i * 3 + 1] - P[j * 3 + 1]) + Math.abs(P[i * 3 + 2] - P[j * 3 + 2]);
      if (d(a, b) < cell * .05 || d(b, c) < cell * .05 || d(a, c) < cell * .05) continue;
      ut.push(a, b, c);
    }
    return new Uint32Array(ut);
  }
  function satsIndex(q, plats) {   // en buffert med tre sträckor: duken, skuggan, spegeln
    q.plats = plats; const g = q.mesh.geometry, A = new THREE.BufferAttribute(new Uint32Array(plats * 3), 1); A.setUsage(THREE.DynamicDrawUsage);
    q.ix = A; q.str = [[0, 0], [plats, 0], [plats * 2, 0]]; q.sig = ['', '', '']; g.setIndex(A);
    for (let j = 0; j < 3; j++) { let o = plats * j; for (const b of q.bitar) { const n = b.nivaer[0]; if ((b.b && b.b.dold) || !n.n) continue; A.array.set(q.alla.subarray(n.i0, n.i0 + n.n), o); o += n.n; } q.str[j][1] = o - plats * j; }
  }
  function krokar(q) {
    const m = q.mesh, g = m.geometry, o0 = m.onBeforeRender, harO = Object.prototype.hasOwnProperty.call(m, 'onBeforeRender') && !m.userData.klump;
    const satt = (j) => { const s = q.str[j]; g.setDrawRange(s[0], s[1] || -1); };
    m.onBeforeRender = function (r, s, cam, ...a) { if (harO) o0.call(this, r, s, cam, ...a); satt(U.pass === 2 ? 2 : 0); };
    m.onBeforeShadow = () => satt(1);
  }
  function nyRec(mesh, slag) { const q = { mesh, slag, bort: 0, bitar: [], namn: mesh.name || '' }; mesh.userData.__ur = q; REC.push(q); SETT.add(mesh); return q; }

  // klump (raden): bitarna och nivåerna finns redan
  function taKlump(k) {
    const m = k.mesh, q = nyRec(m, 'klump'); q.k = k; let st = 0; for (const b of k.bitar) st += Math.max(...b.nivaer.map((n) => n.n));
    q.alla = k.alla;
    q.bitar = k.bitar.map((b) => ({ b, lo: b.lo, hi: b.hi, nivaer: b.nivaer, granser: b.granser, niv: [0, 0, 0], hus: b.hus }));
    satsIndex(q, st); krokar(q); q.rad = true; q.smat = /sak|vaxt|volvo/.test(q.namn);
    k.skriv = function () { this.nytt = false; q.sig = ['', '', '']; this.antal = q.str[0][1] / 3; }; k.valj = function () { if (this.nytt) this.skriv(); };
  }
  // fast nät i omgivningen: rutor om 24 m och två grövre nivåer
  function* taFast(m) {
    const g = m.geometry, p = g.attributes.position, n = p.count, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i); if (i % 4500 === 4499) yield; }
    let ix; if (g.index) ix = new Uint32Array(g.index.array); else { ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; }
    const inst = !!m.isInstancedMesh, mark = m.name === 'karta-mark', cs = mark ? [1.2, 5] : inst ? (/^ph-/.test(m.name) ? [.018, .07] : [.035, .12]) : [.05, .2];
    let sk = 1; if (inst) { m.getMatrixAt(0, M4); sk = new THREE.Vector3().setFromMatrixScale(M4).x || 1; }
    const NIV = [ix]; for (const c of cs) { yield; NIV.push(yield* grovre(g, NIV[NIV.length - 1], c / sk, P)); }
    const q = { mesh: m, slag: inst ? 'inst' : 'fast', bort: 0, namn: m.name || '', bitar: [], cell: cs };
    m.updateWorldMatrix(true, false);
    const E = m.matrixWorld.elements, RUTA = mark ? 60 : 24, ant = new Map(), alla = [], V = new THREE.Vector3();
    let off = 0;
    for (let j = 0; j < NIV.length; j++) {
      const I = NIV[j], per = new Map();
      for (let t = 0; t < I.length; t += 3) {
        let k = 0;
        if (!inst) {
          const a = I[t] * 3, x = P[a], y = P[a + 1], z = P[a + 2], X = E[0] * x + E[4] * y + E[8] * z + E[12], Z = E[2] * x + E[6] * y + E[10] * z + E[14];
          k = Math.floor(X / RUTA) * 4096 + Math.floor(Z / RUTA);
        }
        let L = per.get(k); if (!L) per.set(k, L = []); L.push(I[t], I[t + 1], I[t + 2]);
        if (t % 4500 === 4497) yield;
      }
      for (const [k, L] of per) {
        let b = ant.get(k); if (!b) { ant.set(k, b = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], nivaer: NIV.map(() => ({ i0: 0, n: 0 })), niv: [0, 0, 0], hus: -1 }); q.bitar.push(b); }
        b.nivaer[j] = { i0: off, n: L.length }; off += L.length; alla.push(L);
        if (!inst) for (const i of L) { V.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m.matrixWorld); const c = [V.x, V.y, V.z]; for (let e = 0; e < 3; e++) { if (c[e] < b.lo[e]) b.lo[e] = c[e]; if (c[e] > b.hi[e]) b.hi[e] = c[e]; } }
        yield;
      }
      yield;
    }
    q.alla = new Uint32Array(off); { let o = 0; for (const L of alla) { q.alla.set(L, o); o += L.length; } }
    if (inst) { m.computeBoundingSphere(); instLada(q); }
    let st = 0; for (const b of q.bitar) st += Math.max(...b.nivaer.map((x) => x.n));
    yield;
    // instansade nät i flera exemplar av samma geometri: egen geometri för indexen, hörnen delas
    const g2 = new THREE.BufferGeometry(); for (const a in g.attributes) g2.setAttribute(a, g.attributes[a]); g2.boundingBox = g.boundingBox; g2.boundingSphere = g.boundingSphere; g2.userData = g.userData; q.dr0 = g.drawRange;
    if (g.groups.length && Array.isArray(m.material)) return null;
    m.geometry = g2; REC.push(q); m.userData.__ur = q; satsIndex(q, st); krokar(q); return q;
  }
  function instLada(q) {
    const m = q.mesh, g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center, r = g.boundingSphere.radius, V = new THREE.Vector3(), S = new THREE.Vector3();
    const b = q.bitar[0]; if (!b) return; b.lo = [1e9, 1e9, 1e9]; b.hi = [-1e9, -1e9, -1e9]; q.pos = [];
    m.updateWorldMatrix(true, false);
    const tot = q.tot || m.count;
    for (let i = 0; i < tot; i++) {
      M4.fromArray(q.M0 || m.instanceMatrix.array, i * 16).premultiply(m.matrixWorld); V.copy(c).applyMatrix4(M4); const rr = r * S.setFromMatrixScale(M4).x;
      q.pos.push([V.x, V.y, V.z, rr]);
      for (const [e, x] of [[0, V.x], [1, V.y], [2, V.z]]) { if (x - rr < b.lo[e]) b.lo[e] = x - rr; if (x + rr > b.hi[e]) b.hi[e] = x + rr; }
    }
    if (GLESA.test(q.namn) && !q.M0 && Object.values(g.attributes).every((a) => !a.isInstancedBufferAttribute)) { q.tot = tot; q.M0 = m.instanceMatrix.array.slice(0, tot * 16); q.C0 = m.instanceColor ? m.instanceColor.array.slice(0, tot * 3) : null; m.frustumCulled = true; }
  }

  // ---------- kön: ett nät i taget, i bitar på ledig tid ----------
  let ko = [], jobb = null, sok = 0;
  function leta() {
    if (v.ute && v.ute.klumpar && v.ute.klumpar.klumpar) for (const k of v.ute.klumpar.klumpar) if (k.mesh && !SETT.has(k.mesh) && !k.o.urval && k.mesh.geometry.index) taKlump(k);
    if (!v.portKlar && !v.bakat) return;
    for (const G of [v.miljo, v.strand]) {
      const gr = G && G.grupp; if (!gr) continue;
      gr.traverse((o) => {
        if (!o.isMesh || SETT.has(o) || o.userData.__dold || !o.geometry || !o.geometry.attributes.position) return;
        const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
        SETT.add(o);
        if (t < 900 || !TUNGA.test(o.name) || o.material.transparent || o.material.alphaTest > 0 || g.attributes.position.isInterleavedBufferAttribute && false || g.drawRange.count !== Infinity) { const bort = (UTAN_SKUGGA.test(o.name) ? 2 : 0) | (UTAN_SPEGEL2.test(o.name) ? 4 : 0); o.userData.__ur = { bort, bas: bort, mesh: o, namn: o.name, lada: null }; LATTA.push(o.userData.__ur); return; }
        o.userData.__ur = { bort: (UTAN_SKUGGA.test(o.name) ? 2 : 0) | (UTAN_SPEGEL2.test(o.name) ? 4 : 0) }; ko.push(o);   // passen som aldrig visar nätet hoppas över redan nu
      });
    }
  }
  const LATTA = [];
  U.jobba = function (ms = 5) {   // anropas på ledig tid
    const t0 = performance.now(); try {
    while (performance.now() - t0 < ms) {
      if (!jobb) { const o = ko.shift(); if (!o) { U.vantar = 0; return false; } jobb = taFast(o); U.nu = o.name; }
      try { const a = performance.now(), nm = U.nu, s = jobb.next(), b = performance.now() - a; if (b > (U.steg0 || 0)) { U.steg0 = b; U.steg0namn = nm; } if (s.done) jobb = null; } catch (e) { console.warn('urval', e); jobb = null; }
    }
    U.vantar = ko.length + (jobb ? 1 : 0); return true; } finally { const d = performance.now() - t0; U.tid = (U.tid || 0) + d; U.langst = Math.max(U.langst || 0, d); }
  };
  const rulla = () => { const f = (d) => { try { leta(); U.jobba(d && d.timeRemaining && !d.didTimeout ? Math.min(7, Math.max(3, d.timeRemaining() - 1)) : 5); } catch (e) { console.warn('urval', e); } setTimeout(rulla, ko.length || jobb ? 8 : 900); }; if (typeof requestIdleCallback === 'function') requestIdleCallback(f, { timeout: ko.length || jobb ? 60 : 1200 }); else setTimeout(f, 60); };
  rulla();

  // ---------- urvalet ----------
  function plan6(m, P) {   // klipplanen ur projektion × vy
    const e = m.elements;
    for (let i = 0; i < 3; i++) for (const s of [0, 1]) { const p = P[i * 2 + s], t = s ? -1 : 1; p[0] = e[3] + t * e[i]; p[1] = e[7] + t * e[4 + i]; p[2] = e[11] + t * e[8 + i]; p[3] = e[15] + t * e[12 + i]; const l = Math.hypot(p[0], p[1], p[2]) || 1; p[0] /= l; p[1] /= l; p[2] /= l; p[3] /= l; }
  }
  function iRuta(P, x0, y0, z0, x1, y1, z1, marg) {
    for (let i = 0; i < 6; i++) { const p = P[i]; if (p[0] * (p[0] > 0 ? x1 : x0) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z1 : z0) + p[3] < -marg) return false; }
    return true;
  }
  // inifrån (plan 0 och 1): syns lådan genom husets öppna sida mot vattnet eller gatan?
  function genomOppning(lo, hi) {
    if (!inne) return true; const { x0, x1, D } = inne;
    if (lo[0] < x1 - .3 && hi[0] > x0 + .3 && lo[2] < D + 4 && hi[2] > -2) return true;   // det egna huset
    if (hi[2] > D && K.z < D - .05) { const f = (hi[2] - K.z) / (D - K.z); if (hi[0] > K.x + (x0 - K.x) * f && lo[0] < K.x + (x1 - K.x) * f) return true; }
    if (lo[2] < 0 && K.z > .05) { const f = (K.z - lo[2]) / K.z; if (hi[0] > K.x + (x0 - K.x) * f && lo[0] < K.x + (x1 - K.x) * f) return true; }
    if (K.z >= D - .05 || K.z <= .05) return true;
    return false;
  }
  const avst = (lo, hi) => { const dx = Math.max(0, lo[0] - K.x, K.x - hi[0]), dy = Math.max(0, lo[1] - K.y, K.y - hi[1]), dz = Math.max(0, lo[2] - K.z, K.z - hi[2]); return Math.sqrt(dx * dx + dy * dy + dz * dz); };
  // kan lådan speglas i vattnet framför kajen? (strålen mot spegelbilden ska träffa vattnet utanför kajkanten)
  function speglas(lo, hi) {
    const c = K.y - vattenY, h = hi[1] - vattenY; if (h <= 0) return false; if (c <= 0) return true;
    return K.z + (hi[2] - K.z) * c / (c + h) > kajZ || hi[2] > kajZ;
  }
  // instanser: avståndet till den närmaste (båtarna byter platser i bufferten, så den läses varje gång)
  function narmast(q) {
    const m = q.mesh, A = q.M0 || m.instanceMatrix.array, n = q.M0 ? q.tot : m.count; let d2 = 1e12;
    const E = m.matrixWorld.elements, r = q.pos && q.pos.length ? q.pos[0][3] : 0;
    for (let i = 0; i < n; i++) { const j = i * 16 + 12, x = A[j] + E[12] - K.x, y = A[j + 1] + E[13] - K.y, z = A[j + 2] + E[14] - K.z, d = x * x + y * y + z * z; if (d < d2) d2 = d; }
    return Math.max(0, Math.sqrt(d2) - r);
  }
  // huset ensamt: sakerna som står på just det husets uteplats och förgård (grillen, lyktan) följer med
  function iEnsam(q) {
    if (!ensam) return false; if (q.enr === ensam.k) return q.eja; q.enr = ensam.k; q.eja = false;
    const i1 = (x, z) => x > ensam.x0 && x < ensam.x1 && z > -2.6 && z < RD.D + 3.6, m = q.mesh; if (!m || /^(karta|strand|nara|himmel)/.test(m.name)) return false;
    if (m.isInstancedMesh) { const A = q.M0 || m.instanceMatrix.array, n = q.M0 ? q.tot : m.count, w = new THREE.Vector3(); for (let i = 0; i < n && !q.eja; i++) { w.set(A[i * 16 + 12], A[i * 16 + 13], A[i * 16 + 14]).applyMatrix4(m.matrixWorld); q.eja = i1(w.x, w.z); } }
    else { const l = new B3().setFromObject(m); if (!l.isEmpty() && (l.max.x - l.min.x < 4 || /^bebott/.test((m.parent && m.parent.name) || ''))) q.eja = l.max.x - l.min.x >= 4 || i1((l.min.x + l.max.x) / 2, (l.min.z + l.max.z) / 2); }
    return q.eja;
  }
  const VAL = [[], [], []];
  function valj(q) {
    const G = [1, 2, 4], rad = q.rad, inst = q.slag === 'inst', namn = q.namn; let bort = q.bas0 === undefined ? (q.bas0 = (UTAN_SKUGGA.test(namn) ? 2 : 0) | (UTAN_SPEGEL2.test(namn) ? 4 : 0)) : q.bas0;
    const bat = BATSKUGGA.test(namn), detalj = /detalj|smadelar|kantsten/.test(namn), mark = namn === 'karta-mark';
    if (inne && GLESA.test(namn)) { q.bort = 7; return; }
    if (iso && !rad && !iEnsam(q)) { if (q.bort !== 7) q.bort = 7; return; }
    let s0 = '', s1 = '', s2 = ''; const V0 = VAL[0], V1 = VAL[1], V2 = VAL[2]; V0.length = V1.length = V2.length = 0;
    const fovK = U.fovK;
    for (let i = 0; i < q.bitar.length; i++) {
      const b = q.bitar[i], lo = b.lo, hi = b.hi; if (b.b && b.b.dold) continue;
      if (ensam && rad && b.hus < 0 && lo[2] > RD.D + 2.5 && /brygga/.test(namn)) continue;   // kajdäcket: inga lösa bitar framför huset som står ensamt
      if (ensam && rad && b.hus >= 0 && b.hus !== ensam.k && (hi[0] < ensam.x0 - .02 || lo[0] > ensam.x1 + .02)) continue;
      const d = inst ? Math.min(narmast(q), 1e4) : avst(lo, hi), de = d * fovK;
      let n = 0; const N = b.nivaer.length;
      if (b.b) { const G2 = b.granser, f = U.tat * (q.smat && de > 24 ? .62 : 1); while (n < N - 1 && de > G2[Math.min(n, G2.length - 1)] * f * (b.niv[0] > n ? .92 : 1)) n++; }
      else { const C = q.cell; while (n < N - 1 && C[n] * pxm / Math.max(de / U.fovK, .1) / 1 < (b.niv[0] > n ? 1.02 : .95)) n++; }
      b.niv[0] = n;
      const marg = 1.2 + d * .01;
      // duken
      if (!(bort & 1) && iRuta(PL, lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], marg * .4) && genomOppning(lo, hi)) { V0.push(b, n); s0 += i + '.' + n + ' '; }
      // skuggan: samma nivå nära, grövre på håll; inifrån bara det närmaste utanför det egna huset
      if (!(bort & 2) && q.mesh.castShadow && !(bat && d > 26) && !(inne && d > 22) && !(q.smat && d > (inne && !iEget(lo, hi) ? 8 : 70)) && iRuta(PS, lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], .5)) {
        const ns = Math.min(N - 1, inst && d > 40 ? n + 2 : d > 14 || inne && !iEget(lo, hi) ? n + 1 : n); V1.push(b, ns); s1 += i + '.' + ns + ' ';
      }
      // spegeln: lådan speglad i vattenytan ska vara i bild
      if (!(bort & 4) && !(q.smat && d > 45) && q.mesh.layers.mask & 1 && !inne && iRuta(PL, lo[0], 2 * vattenY - hi[1], lo[2], hi[0], 2 * vattenY - lo[1], hi[2], marg) && (!rad || speglas(lo, hi))) {
        const ns = Math.min(N - 1, n + (mark || inst ? 2 : 1)); V2.push(b, ns); s2 += i + '.' + ns + ' ';
      }
    }
    const S = [s0, s1, s2]; let andrad = false;
    for (let j = 0; j < 3; j++) {
      const L = VAL[j]; if (!L.length) { q.str[j][1] = 0; q.sig[j] = ''; bort |= G[j]; continue; }
      if (S[j] === q.sig[j]) { if (!q.str[j][1]) bort |= G[j]; continue; }
      q.sig[j] = S[j]; const A = q.ix.array, s = q.plats * j; let o = s;
      for (let i = 0; i < L.length; i += 2) { const nv = L[i].nivaer[L[i + 1]]; if (nv.n) { A.set(q.alla.subarray(nv.i0, nv.i0 + nv.n), o); o += nv.n; } }
      q.str[j][1] = o - s; if (o === s) bort |= G[j]; else q.ix.addUpdateRange(s, o - s);
      andrad = true; U.skrivna++;
    }
    if (andrad) q.ix.needsUpdate = true;
    q.bort = bort;
    if (inst && q.M0 && !(bort & 1)) glesa(q);
  }
  const iEget = (lo, hi) => !!inne && hi[0] < inne.x1 + .4 && lo[0] > inne.x0 - .4;
  // instanser utanför bild: matriserna packas i början av bufferten
  function glesa(q) {
    const m = q.mesh, A = m.instanceMatrix.array; let n = 0, sum = 0;
    const L = []; for (let i = 0; i < q.tot; i++) { const p = q.pos[i], r = p[3]; if (iRuta(PL, p[0] - r, p[1] - r, p[2] - r, p[0] + r, p[1] + r, p[2] + r, .5 + r) && genomOppning([p[0] - r, p[1] - r, p[2] - r], [p[0] + r, p[1] + r, p[2] + r])) { L.push(i); sum = (sum * 31 + i + 1) | 0; } }
    if (q.gsum === sum && q.gn === L.length) { if (!L.length) q.bort |= 1; return; } q.gsum = sum; q.gn = L.length;
    for (const i of L) { A.set(q.M0.subarray(i * 16, i * 16 + 16), n * 16); if (q.C0) m.instanceColor.array.set(q.C0.subarray(i * 3, i * 3 + 3), n * 3); n++; }
    m.count = n; if (!n) { q.bort |= 1; return; }
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (q.C0) m.instanceColor.needsUpdate = true;
  }
  function latta() {
    for (const q of LATTA) {
      if (iso) { q.bort = iEnsam(q) ? q.bas | 4 : 7; continue; } q.bort = q.bas;
      if (!inne) continue;
      const o = q.mesh; if (!q.lada) { q.lada = new B3().setFromObject(o); if (o.isInstancedMesh) { o.computeBoundingBox && o.computeBoundingBox(); if (o.boundingBox) q.lada.copy(o.boundingBox).applyMatrix4(o.matrixWorld); } }
      const l = q.lada, lo = [l.min.x, l.min.y, l.min.z], hi = [l.max.x, l.max.y, l.max.z];
      if (!l.isEmpty() && !genomOppning(lo, hi)) q.bort |= 1; if (avst(lo, hi) > 22) q.bort |= 2;
    }
  }
  const VP = new THREE.Matrix4(), SISTA = new Float64Array(16); let sSig = '', ver = 0, INNE = null;
  // inredningen: möblerna på andra våningar syns bara i och vid trappan
  function inredning() {
    const I = v.inneMod; if (!I || !I.klumpar || !I.klumpar.klumpar) return;
    if (!INNE) { INNE = []; for (const k of I.klumpar.klumpar) { if (!k.mesh) { INNE = null; return; } const p = /^inne-plan(\d)-(tyg|yt|ek|blad|glas|stank|lampa|skugga)/.exec(k.o.namn), q = { bort: 0, plan: p ? +p[1] : -1 }; k.mesh.userData.__ur = q; INNE.push(q); } }
    const gar = v.inne && v.inneLage && !v.planVy && !v.sprang && !iso && v.ute.enheter, bara = gar ? v.plan : -1, trp = gar && K.z > 5.6 && K.z < 8.9 && K.x - v.ute.enheter[v.nr - 1].x0 < 3.4;
    for (const q of INNE) { const b = bara >= 0 && !trp && q.plan >= 0 && q.plan !== bara ? 3 : 0; if (b !== q.bort) { q.bort = b; v.renderer.shadowMap.needsUpdate = true; } }
  }
  // före ritningen: räkna om när kameran, skuggrutan eller läget ändrats
  U.ram = function () {
    const k = v.kamera; k.updateMatrixWorld();
    VP.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse);
    const C = v.sol.shadow.camera, S = v.sol;
    iso = !!(v.iso && v.iso.k >= 1);
    const eg = v.inneLage && v.inne && v.plan < 2 && !v.planVy && !v.sprang && v.ute.enheter ? v.ute.enheter[v.nr - 1] : null;
    const kp = k.position, iLada = eg && kp.x > eg.x0 && kp.x < eg.x1 && kp.z > 0 && kp.z < RD.D && kp.y < RD.PLAN[2].golv - .1;
    ensam = iso && v.ute.enheter ? { k: v.nr - 1, x0: v.ute.enheter[v.nr - 1].x0, x1: v.ute.enheter[v.nr - 1].x1 } : null;
    inne = iLada ? { x0: eg.x0, x1: eg.x1, D: RD.D } : null;
    const lage = (iso ? 'i' + v.nr : '') + (inne ? 'n' + v.nr : '');
    const sig = lage + '|' + v.plan + (v.planVy ? 'p' : '') + (v.sprang ? 's' : '') + C.right + '|' + S.position.x.toFixed(2) + '|' + S.position.y.toFixed(2) + '|' + S.position.z.toFixed(2) + '|' + REC.length + '|' + LATTA.length;
    const e = VP.elements; let lika = sig === sSig; if (lika) for (let i = 0; i < 16; i++) if (Math.abs(e[i] - SISTA[i]) > 1e-4) { lika = false; break; }
    if (lika && !REC.some((q) => q.mesh.visible && (q.ver !== ver || (q.k && (q.k.nytt || q.sig[0] === '' && !(q.bort & 1)))))) return;
    if (lage !== forraLage) { forraLage = lage; v.renderer.shadowMap.needsUpdate = true; }
    if (!lika) ver++;
    for (let i = 0; i < 16; i++) SISTA[i] = e[i]; sSig = sig;
    K = kp; U.fovK = Math.tan(k.fov * Math.PI / 360) / TAN21; pxm = (v.H || 900) * 1.25 / 2 / TAN21; U.tat = U.tat || 1;
    vattenY = v.vatten.vatten.position.y; plan6(VP, PL);
    C.updateMatrixWorld(); S.updateMatrixWorld(); S.target.updateMatrixWorld(); S.shadow.updateMatrices(S);
    M4.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); plan6(M4, PS);
    for (const q of REC) { if (q.k) q.k.nytt = false; if (q.mesh.visible) { valj(q); q.ver = ver; } }
    latta(); inredning();
  };
  U.rec = REC; U.latta = LATTA; kajZ = RD.UTE.kaj.z1;
  { const f = v.vatten.spegla; v.vatten.spegla = (k, s) => { U.pass = 2; try { f(k, s); } finally { U.pass = 1; } }; }
  return U;
}
