/* Klumpar: statisk geometri i ETT nät per material, med egna bitar (ett hus, ett rum, en stol) som var och en har
   en eller flera detaljnivåer. Alla nivåers hörn ligger i hörnbufferten; indexbufferten innehåller bara det som
   ska ritas just nu. Ett byte (annat avstånd, dolt hus, dolt rum) skriver om indexen – aldrig ett extra ritanrop.

     const vakt = klumpVakt(THREE, grupp);                       // nivåvalet följer kameran som ritar gruppen
     const k = vakt.klump(material, { namn, attr: ['color', 'yta'] });
     k.lagg(geometri, { nyckel, hus, farg, yta, celler })          // celler: rutnät (m) för de grövre nivåerna
     k.laggNivaer([g0, g1, g2], { … , m4 })                        // färdiga nivåer, ev. med en placering
     k.bygg() → Mesh                                              // eller stegvis: yield* k.byggSteg()
     bit.flytta(Matrix4)  bit.dold = true; k.nytt = true; vakt.byt()

   En grövre nivå tas först när dess rutnät är mindre än en bildpunkt, så bytet syns inte. */

const S21 = Math.tan(21 * Math.PI / 180);            // avstånden gäller visarens brännvidd (42°)
export const CELLER = [0.02, 0.045, 0.09], GRANSER = [24, 52, 104];

const till = (v) => (v + 1 > 0 ? v : 0);
// svetsar hörn i samma ruta (per normalriktning): små radier, fasningar och spalter försvinner, formen står kvar
export function forenkla(d, cell) {
  const n = d.p.length / 3, pid = new Int32Array(n), P = [], A = [], M = new Map(), s = 1 / cell;
  for (let i = 0; i < n; i++) {
    const x = d.p[i * 3], y = d.p[i * 3 + 1], z = d.p[i * 3 + 2];
    const k = (Math.round(x * s) + 1e5) * 4e10 + (Math.round(y * s) + 1e5) * 2e5 + Math.round(z * s) + 1e5;
    let q = M.get(k); if (q === undefined) { q = A.length; M.set(k, q); P.push(0, 0, 0); A.push(0); }
    P[q * 3] += x; P[q * 3 + 1] += y; P[q * 3 + 2] += z; A[q]++; pid[i] = q;
  }
  for (let q = 0; q < A.length; q++) { P[q * 3] /= A[q]; P[q * 3 + 1] /= A[q]; P[q * 3 + 2] /= A[q]; }
  const V = new Map(), vid = new Int32Array(n).fill(-1), kalla = [], N = [], ix = [], sedd = new Set();
  const horn = (i) => {
    if (vid[i] >= 0) return vid[i];
    const a = d.n[i * 3], b = d.n[i * 3 + 1], c = d.n[i * 3 + 2], ax = Math.abs(a), ay = Math.abs(b), az = Math.abs(c);
    const r = ax >= ay && ax >= az ? (a > 0 ? 0 : 1) : ay >= az ? (b > 0 ? 2 : 3) : (c > 0 ? 4 : 5);
    const f = d.c ? (d.c[i * 4] >> 5) * 64 + (d.c[i * 4 + 1] >> 5) * 8 + (d.c[i * 4 + 2] >> 5) : 0;
    const k = (pid[i] * 512 + f) * 8 + r; let v = V.get(k);
    if (v === undefined) { v = kalla.length; V.set(k, v); kalla.push(i); N.push(0, 0, 0); }
    N[v * 3] += a; N[v * 3 + 1] += b; N[v * 3 + 2] += c; vid[i] = v; return v;
  };
  const nP = A.length;
  for (let t = 0; t < d.ix.length; t += 3) {
    const a = d.ix[t], b = d.ix[t + 1], c = d.ix[t + 2], pa = pid[a], pb = pid[b], pc = pid[c];
    if (pa === pb || pb === pc || pa === pc) continue;
    const lo = Math.min(pa, pb, pc), hi = Math.max(pa, pb, pc), mi = pa + pb + pc - lo - hi, jamn = (pa < pb) + (pb < pc) + (pc < pa) === 2 ? 1 : 0;
    const key = ((lo * nP + mi) * nP + hi) * 2 + jamn; if (sedd.has(key)) continue; sedd.add(key);
    ix.push(horn(a), horn(b), horn(c));
  }
  const m = kalla.length, ut = { p: new Float32Array(m * 3), n: new Int8Array(m * 3), ix };
  if (d.c) ut.c = new Uint8Array(m * 4); if (d.y) ut.y = new Uint8Array(m * 4); if (d.u) ut.u = new Float32Array(m * 2);
  for (let v = 0; v < m; v++) {
    const i = kalla[v], q = pid[i], l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1;
    for (let j = 0; j < 3; j++) { ut.p[v * 3 + j] = P[q * 3 + j]; ut.n[v * 3 + j] = Math.round(N[v * 3 + j] / l * 127); }
    if (d.c) for (let j = 0; j < 4; j++) ut.c[v * 4 + j] = d.c[i * 4 + j];
    if (d.y) for (let j = 0; j < 4; j++) ut.y[v * 4 + j] = d.y[i * 4 + j];
    if (d.u) { ut.u[v * 2] = d.u[i * 2]; ut.u[v * 2 + 1] = d.u[i * 2 + 1]; }
  }
  return ut;
}

const HEX = new Map();
export const rgb = (f) => { if (Array.isArray(f)) return f; let v = HEX.get(f); if (!v) { const n = parseInt(String(f).slice(1), 16); HEX.set(f, v = [n >> 16, n >> 8 & 255, n & 255, 255]); } return v; };

// BufferGeometry → enkla fält. farg/yta: konstanter när geometrin inte har egna hörnvärden. m4: placering.
export function falt(g, { farg = null, yta = null, uv = false, m4 = null } = {}) {
  const P = g.attributes.position, n = P.count, N = g.attributes.normal, d = { p: new Float32Array(n * 3), n: new Int8Array(n * 3), ix: null };
  let e = null, f = null; if (m4) { e = m4.elements; const sx = Math.hypot(e[0], e[1], e[2]) || 1, sy = Math.hypot(e[4], e[5], e[6]) || 1, sz = Math.hypot(e[8], e[9], e[10]) || 1; f = [e[0] / sx / sx, e[1] / sx / sx, e[2] / sx / sx, e[4] / sy / sy, e[5] / sy / sy, e[6] / sy / sy, e[8] / sz / sz, e[9] / sz / sz, e[10] / sz / sz]; }
  const pa = P.array, na = N.array, ns = N.normalized ? (na instanceof Int8Array ? 1 / 127 : 1 / 32767) : 1;
  for (let i = 0; i < n; i++) {
    let x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2], a = na[i * 3] * ns, b = na[i * 3 + 1] * ns, c = na[i * 3 + 2] * ns;
    if (e) {
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; x = X; y = Y; z = Z;
      const A = f[0] * a + f[3] * b + f[6] * c, B = f[1] * a + f[4] * b + f[7] * c, C = f[2] * a + f[5] * b + f[8] * c, l = Math.hypot(A, B, C) || 1; a = A / l; b = B / l; c = C / l;
    }
    d.p[i * 3] = x; d.p[i * 3 + 1] = y; d.p[i * 3 + 2] = z; d.n[i * 3] = Math.round(a * 127); d.n[i * 3 + 1] = Math.round(b * 127); d.n[i * 3 + 2] = Math.round(c * 127);
  }
  if (g.index) d.ix = g.index.array; else { d.ix = new Uint32Array(n); for (let i = 0; i < n; i++) d.ix[i] = i; }
  if (farg || g.userData.c) { d.c = new Uint8Array(n * 4); if (g.userData.c) d.c.set(g.userData.c); else { const q = rgb(farg); for (let i = 0; i < n; i++) { d.c[i * 4] = q[0]; d.c[i * 4 + 1] = q[1]; d.c[i * 4 + 2] = q[2]; d.c[i * 4 + 3] = q[3] ?? 255; } } }
  if (yta) { d.y = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) d.y[i * 4 + j] = Math.round(Math.min(1, Math.max(0, yta[j] || 0)) * 255); }
  if (uv) { d.u = new Float32Array(n * 2); if (g.attributes.uv) d.u.set(g.attributes.uv.array); }
  return d;
}
export function slaIhop(L) {
  if (L.length === 1) return L[0];
  let n = 0, m = 0; for (const d of L) { n += d.p.length / 3; m += d.ix.length; }
  const a = L[0], ut = { p: new Float32Array(n * 3), n: new Int8Array(n * 3), ix: new Uint32Array(m) };
  if (a.c) ut.c = new Uint8Array(n * 4); if (a.y) ut.y = new Uint8Array(n * 4); if (a.u) ut.u = new Float32Array(n * 2);
  let o = 0, q = 0;
  for (const d of L) { ut.p.set(d.p, o * 3); ut.n.set(d.n, o * 3); if (a.c) ut.c.set(d.c, o * 4); if (a.y) ut.y.set(d.y, o * 4); if (a.u) ut.u.set(d.u, o * 2); for (let i = 0; i < d.ix.length; i++) ut.ix[q + i] = d.ix[i] + o; o += d.p.length / 3; q += d.ix.length; }
  return ut;
}

export function klumpVakt(THREE, grupp) {
  const klumpar = [], KP = new THREE.Vector3(), FP = new THREE.Vector3(1e9, 0, 0), INV = new THREE.Matrix4();
  let fFov = 0, vantar = false, kraft = true, nyFov = 1;
  // näten frågar i onBeforeRender; bytet görs när bildrutan är ritad (indexen är redan uppladdade för den här)
  function kolla(r, s, cam) {
    if (!cam || !cam.isPerspectiveCamera || vantar) return;
    KP.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(INV.copy(grupp.matrixWorld).invert());
    nyFov = Math.tan(cam.fov * Math.PI / 360) / S21;
    if (!kraft && KP.distanceToSquared(FP) < 0.12 && Math.abs(nyFov - fFov) < 0.02) return;
    vantar = true; queueMicrotask(() => { vantar = false; byt(); });
  }
  function byt(pos = KP, fov = nyFov) {
    FP.copy(pos); fFov = fov; kraft = false;
    for (const k of klumpar) if (k.mesh) k.valj(pos, fov);
  }

  // urval(x, y, z) → null (allt) eller en mask per plan; räknas en gång per bildruta och kamera. Skuggorna får alltid allt.
  const vakt = { urval: null }, UR = { ram: -1, kam: null, allt: true, mask: null, x: 1e9, y: 0, z: 0 };
  function seUrval(r, s, cam) {
    const f = r.info.render.frame; if (UR.ram === f && UR.kam === cam) return; UR.ram = f; UR.kam = cam; UR.allt = true;
    if (!vakt.urval || !cam || !cam.isPerspectiveCamera) return;
    KP.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(INV.copy(grupp.matrixWorld).invert());
    if (UR.mask && Math.abs(KP.x - UR.x) < 0.08 && Math.abs(KP.y - UR.y) < 0.08 && Math.abs(KP.z - UR.z) < 0.08) { UR.allt = false; return; }
    const m = vakt.urval(KP.x, KP.y, KP.z); if (!m) return;
    UR.x = KP.x; UR.y = KP.y; UR.z = KP.z;
    if (UR.mask && m.every((v, i) => v === UR.mask[i])) { UR.allt = false; return; }
    UR.mask = m; queueMicrotask(() => { for (const k of klumpar) if (k.mesh && k.o.urval) k.skriv(); });   // den här bildrutan ritar allt, nästa urvalet
  }
  const iMask = (plan, r) => !UR.mask || !!(UR.mask[plan] >> (r < 0 ? 30 : r) & 1);
  // egna nät (lampor) som följer rummet
  vakt.vakta = (m, plan, r) => {
    m.onBeforeRender = (re, s, cam) => { seUrval(re, s, cam); m.geometry.setDrawRange(0, UR.allt || iMask(plan, r) ? Infinity : -1); };
    m.onBeforeShadow = () => m.geometry.setDrawRange(0, Infinity);
  };

  class Bit {
    constructor(nyckel, hus, granser) { this.nyckel = nyckel; this.hus = hus; this.granser = granser; this.nivaer = []; this.niva = 0; this.dold = false; this.vald = -1; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; }
    // flyttar bitens hörn (dörrblad, bågar): M från utgångsläget
    flytta(M) {
      const k = this.klump, g = k.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, e = M.elements;
      if (!this.bas) this.bas = this.nivaer.map(v => ({ p: P.array.slice(v.v0 * 3, (v.v0 + v.vn) * 3), n: N.array.slice(v.v0 * 3, (v.v0 + v.vn) * 3) }));
      this.nivaer.forEach((v, j) => {
        const b = this.bas[j], o = v.v0 * 3;
        for (let i = 0; i < v.vn * 3; i += 3) {
          const x = b.p[i], y = b.p[i + 1], z = b.p[i + 2], a = b.n[i], c = b.n[i + 1], d = b.n[i + 2];
          P.array[o + i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P.array[o + i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P.array[o + i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          N.array[o + i] = e[0] * a + e[4] * c + e[8] * d; N.array[o + i + 1] = e[1] * a + e[5] * c + e[9] * d; N.array[o + i + 2] = e[2] * a + e[6] * c + e[10] * d;
        }
        P.addUpdateRange(o, v.vn * 3); N.addUpdateRange(o, v.vn * 3);
      });
      P.needsUpdate = N.needsUpdate = true;
    }
  }

  class Klump {
    constructor(material, o) { this.material = material; this.o = { attr: ['color', 'yta'], skugga: true, tarSkugga: true, ordning: 0, celler: CELLER, granser: GRANSER, ...o }; this.per = new Map(); this.bitar = []; this.mesh = null; klumpar.push(this); }
    _post(nyckel, hus, o) { let q = this.per.get(nyckel); if (!q) this.per.set(nyckel, q = { hus, L: [], fardiga: null, celler: o.celler === undefined ? this.o.celler : o.celler, granser: o.granser || this.o.granser }); return q; }
    _opt(o) { const a = this.o.attr; return { farg: a.includes('color') ? o.farg || '#ffffff' : null, yta: a.includes('yta') ? o.yta || [0.8, 0, 0, 0] : null, uv: a.includes('uv'), m4: o.m4 || null }; }
    lagg(g, o = {}) { const q = this._post(o.nyckel ?? 'alla', o.hus ?? -1, o); q.L.push(falt(g, this._opt(o))); return this; }
    laggNivaer(gs, o = {}) { const q = this._post(o.nyckel, o.hus ?? -1, o), op = this._opt(o); if (!q.fardiga) q.fardiga = gs.map(() => []); gs.forEach((g, i) => { if (g) q.fardiga[i].push(falt(g, op)); }); return this; }
    laggFalt(fs, o = {}) { const q = this._post(o.nyckel, o.hus ?? -1, o); if (!q.fardiga) q.fardiga = fs.map(() => []); fs.forEach((f, i) => { if (f && f.ix.length) q.fardiga[i].push(f); }); return this; }
    *byggSteg() {
      const NIV = []; let nv = 0, ni = 0;
      for (const [nyckel, q] of this.per) {
        const b = new Bit(nyckel, q.hus, q.granser); b.klump = this; let niv;
        if (q.fardiga) niv = q.fardiga.map(L => (L.length ? slaIhop(L) : null));
        else { const d0 = slaIhop(q.L); niv = [d0]; if (q.celler) for (const c of q.celler) { const f = forenkla(niv[niv.length - 1], c); niv.push(f); if (d0.ix.length > 6000) yield; } }
        for (const d of niv) { b.nivaer.push({ v0: nv, vn: d ? d.p.length / 3 : 0, i0: ni, n: d ? d.ix.length : 0 }); NIV.push(d); if (d) { nv += d.p.length / 3; ni += d.ix.length; } }
        const p = niv[0].p; for (let i = 0; i < p.length; i++) { const j = i % 3; if (p[i] < b.lo[j]) b.lo[j] = p[i]; if (p[i] > b.hi[j]) b.hi[j] = p[i]; }
        this.bitar.push(b); q.L = q.fardiga = null; yield;
      }
      const P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), a = this.o.attr, C = a.includes('color') ? new Uint8Array(nv * 4) : null, Y = a.includes('yta') ? new Uint8Array(nv * 4) : null, U = a.includes('uv') ? new Float32Array(nv * 2) : null;
      this.alla = new Uint32Array(ni); let v = 0, ii = 0, störst = 0;
      for (const d of NIV) { if (!d) continue; P.set(d.p, v * 3); N.set(d.n, v * 3); if (C) C.set(d.c, v * 4); if (Y) Y.set(d.y, v * 4); if (U) U.set(d.u, v * 2); for (let i = 0; i < d.ix.length; i++) this.alla[ii + i] = d.ix[i] + v; v += d.p.length / 3; ii += d.ix.length; }
      for (const b of this.bitar) störst += Math.max(...b.nivaer.map(q => q.n));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
      if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); if (Y) g.setAttribute('yta', new THREE.BufferAttribute(Y, 4, true)); if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      const ix = new THREE.BufferAttribute(new Uint32Array(störst), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix);
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const b of this.bitar) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], b.lo[j]); hi[j] = Math.max(hi[j], b.hi[j]); }
      const m0 = this.o.marginal || 0; g.boundingBox = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)).expandByScalar(m0); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const m = this.mesh = new THREE.Mesh(g, this.material); m.name = this.o.namn || ''; m.castShadow = this.o.skugga; m.receiveShadow = this.o.tarSkugga; m.renderOrder = this.o.ordning;
      m.onBeforeRender = kolla;
      if (this.o.urval) {
        m.onBeforeRender = (r, s, cam) => { seUrval(r, s, cam); g.setDrawRange(0, (UR.allt ? this.hela : this.syns) || -1); };
        m.onBeforeShadow = () => g.setDrawRange(0, this.hela);
      }
      m.raycast = (rc, ut) => this.straal(rc, ut); m.userData.klump = true; this.per.clear();
      this.skriv(); (this.o.grupp || grupp).add(m); return m;
    }
    bygg() { const it = this.byggSteg(); for (;;) { const s = it.next(); if (s.done) return s.value; } }
    valj(p, fov) {
      let nytt = !!this.nytt;
      for (const b of this.bitar) {
        const dx = till(Math.max(b.lo[0] - p.x, p.x - b.hi[0])), dy = till(Math.max(b.lo[1] - p.y, p.y - b.hi[1])), dz = till(Math.max(b.lo[2] - p.z, p.z - b.hi[2]));
        const d = Math.hypot(Math.max(0, dx), Math.max(0, dy), Math.max(0, dz)) * fov, G = b.granser; let n = 0;
        while (n < b.nivaer.length - 1 && d > G[n] * (b.niva > n ? 0.92 : 1)) n++;
        if (n !== b.niva) { b.niva = n; if (!b.dold) nytt = true; }
      }
      if (nytt) this.skriv();
    }
    bit(nyckel) { return this.bitar.find(b => b.nyckel === nyckel); }
    skriv() {
      this.nytt = false; const g = this.mesh.geometry, A = g.index.array; let n = 0;
      if (this.o.urval) {
        for (const syns of [true, false]) { for (const b of this.bitar) { if (b.dold || (!b.stangd && iMask(this.o.plan, b.hus)) !== syns) continue; const v = b.nivaer[0]; A.set(this.alla.subarray(v.i0, v.i0 + v.n), n); n += v.n; } if (syns) this.syns = n; }
        this.hela = n;
      } else for (const b of this.bitar) { if (b.dold) continue; const v = b.nivaer[b.niva]; if (v.n) { A.set(this.alla.subarray(v.i0, v.i0 + v.n), n); n += v.n; } }
      g.index.clearUpdateRanges(); g.index.addUpdateRange(0, n); g.index.needsUpdate = true; g.setDrawRange(0, n); this.antal = n / 3;
    }
    // strålar mot bitarna i full detalj (miljön prövar fri golvyta så): bara bitar vars låda träffas gås igenom
    straal(rc, ut) {
      const m = this.mesh, I = new THREE.Matrix4().copy(m.matrixWorld).invert(), R = rc.ray.clone().applyMatrix4(I), B = new THREE.Box3(), X = new THREE.Vector3(), a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), P = m.geometry.attributes.position, sida = this.material.side;
      for (const b of this.bitar) {
        if (b.dold) continue; B.min.set(...b.lo); B.max.set(...b.hi); if (!R.intersectBox(B, X)) continue; const v = b.nivaer[0];
        for (let i = v.i0; i < v.i0 + v.n; i += 3) {
          a.fromBufferAttribute(P, this.alla[i]); b2.fromBufferAttribute(P, this.alla[i + 1]); c.fromBufferAttribute(P, this.alla[i + 2]);
          if (!(sida === THREE.BackSide ? R.intersectTriangle(c, b2, a, true, X) : R.intersectTriangle(a, b2, c, sida !== THREE.DoubleSide, X))) continue;
          const w = X.clone().applyMatrix4(m.matrixWorld), l = rc.ray.origin.distanceTo(w); if (l < rc.near || l > rc.far) continue;
          ut.push({ distance: l, point: w, object: m, face: { a: this.alla[i], b: this.alla[i + 1], c: this.alla[i + 2], normal: new THREE.Triangle(a, b2, c).getNormal(new THREE.Vector3()), materialIndex: 0 }, faceIndex: i / 3 });
        }
      }
    }
  }
  return Object.assign(vakt, { klump: (m, o) => new Klump(m, o), klumpar, byt, kolla, rora() { kraft = true; }, skriv() { for (const k of klumpar) if (k.mesh && k.nytt) k.skriv(); } });
}

/* ---------- Materialen ----------
   Hörnfärgen ligger i sRGB (8 bitar räcker då även för mörka toner) och räknas om i hörnskuggaren.
   yta = (ojämnhet, metall, eget ljus, klarlack). */
const SRGB = 'mix( pow( color.rgb * 0.9478672986 + 0.0521327014, vec3( 2.4 ) ), color.rgb * 0.0773993808, vec3( lessThanEqual( color.rgb, vec3( 0.04045 ) ) ) )';
export const AVKODA = `vColor = vec4( ${SRGB}, color.a );`;
export function ytMaterial(THREE, { lack = false, ...o } = {}) {
  const m = new (lack ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: '#ffffff', vertexColors: true, roughness: 1, metalness: 1, ...(lack ? { clearcoat: 1, clearcoatRoughness: 0.06 } : {}), ...o });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 yta;\nvarying vec4 vYta;\n' + sh.vertexShader.replace('#include <color_vertex>', `vColor = vec4( ${SRGB}, 1.0 ); vYta = yta;`);
    sh.fragmentShader = 'varying vec4 vYta;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= vYta.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= vYta.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vYta.z * 1.6;');
    if (lack) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= vYta.w;');
  };
  m.customProgramCacheKey = () => 'radhus-yta' + (lack ? '-lack' : '');
  return m;
}
/* Foto med ton, kontrast, normalstyrka, ojämnhet och metall per hörn: yta = (ojämnhet, metall, kontrast, normal/2).
   sned: låg sol som stryker längs gavlarna tonas bort (skuggkartan ger annars bleka ränder där). */
export function fotoMaterial(THREE, texMaterial, namn, { renderer, id = '', sned = false } = {}) {
  const m = texMaterial(THREE, namn, { meter: 1, renderer, ton: '#ffffff', k: 1, nor: 1, roughness: 1, metalness: 1, vertexColors: true, name: 'klump-' + namn + id });
  if (m.userData.klump) return m; m.userData.klump = true;
  const f0 = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    f0(sh, r);
    sh.vertexShader = 'attribute vec4 yta;\nvarying vec4 vYta;\n' + sh.vertexShader.replace('#include <color_vertex>', `vColor = vec4( ${SRGB}, 1.0 ); vYta = yta;`);
    sh.fragmentShader = 'varying vec4 vYta;\n' + sh.fragmentShader.replace('fKontrast )', 'fKontrast * vYta.z )')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * vYta.w * 2.0;'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= vYta.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= vYta.y;');
    if (sned) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', `#if NUM_DIR_LIGHTS > 0
      { vec3 sl = directionalLights[ 0 ].direction, ln = transpose( normalMatrix ) * nonPerturbedNormal, ls = transpose( normalMatrix ) * sl;
        float bort = abs( ln.x ) > 0.9 ? 1.0 - smoothstep( 0.36, 0.6, dot( nonPerturbedNormal, sl ) ) : 0.0;
        if ( ln.z > 0.9 && ls.z > 0.02 && abs( vLok.z - ${sned.zf.toFixed(3)} ) < 0.1 && vLok.y > ${sned.y0.toFixed(2)} )
          bort = max( bort, smoothstep( -0.22, -0.02, vLok.y + ls.y / ls.z * ${sned.ut.toFixed(3)} - ${sned.ye.toFixed(3)} ) );
        reflectedLight.directDiffuse *= 1.0 - bort; reflectedLight.directSpecular *= 1.0 - bort; }
      #endif
      #include <lights_fragment_maps>`);
  };
  if (sned) {   // takfotens skugga räknas även analytiskt: en mjuk rand utanför skuggkartans trappstegskant
    const f1 = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { f1(sh, r); sh.vertexShader = 'varying vec3 vLok;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLok = position;').replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      { mat4 sm = directionalShadowMatrix[ 0 ];   // gaveln i strykande sol: ingen skuggkarta alls (bara ränder)
        if ( abs( objectNormal.x ) > 0.9 && abs( dot( normalize( vec3( sm[ 0 ][ 2 ], sm[ 1 ][ 2 ], sm[ 2 ][ 2 ] ) ), normalize( mat3( modelMatrix ) * objectNormal ) ) ) < 0.42 ) vDirectionalShadowCoord[ 0 ] = vec4( -3.0, -3.0, 0.5, 1.0 ); }
      #endif`); sh.fragmentShader = 'varying vec3 vLok;\nuniform mat3 normalMatrix;\n' + sh.fragmentShader; };
  }
  m.customProgramCacheKey = () => 'radhus-klumpfoto' + (sned ? '-sned' : '');
  return m;
}

// Färdiga fält (en möbel, en växt) i sina nivåer → placerade i en klump. ton: möbelns egen färg där hörnfärgens alfa
// säger det (textil, lack); gang: ton gånger hörnfärgen (växter).
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export const srgb8 = (c) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)));
export const nivaer = (d, celler = CELLER) => { const ut = [d]; for (const c of celler) ut.push(forenkla(ut[ut.length - 1], c)); return ut; };
export function placera(d, M, ton = null, gang = false) {
  const e = M.elements, n = d.p.length / 3, ut = { ...d, p: new Float32Array(n * 3), n: new Int8Array(n * 3) };
  for (let i = 0; i < n * 3; i += 3) {
    const x = d.p[i], y = d.p[i + 1], z = d.p[i + 2], a = d.n[i], b = d.n[i + 1], c = d.n[i + 2];
    ut.p[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; ut.p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; ut.p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const A = e[0] * a + e[4] * b + e[8] * c, B = e[1] * a + e[5] * b + e[9] * c, C = e[2] * a + e[6] * b + e[10] * c, l = 127 / (Math.hypot(A, B, C) || 1);
    ut.n[i] = Math.round(A * l); ut.n[i + 1] = Math.round(B * l); ut.n[i + 2] = Math.round(C * l);
  }
  if (ton && d.c) {
    const t = rgb(ton), T = [LIN[t[0]], LIN[t[1]], LIN[t[2]]], cc = ut.c = new Uint8Array(n * 4);
    for (let i = 0; i < n * 4; i += 4) { const a = d.c[i + 3] / 255; for (let j = 0; j < 3; j++) { const c = LIN[d.c[i + j]]; cc[i + j] = gang ? srgb8(c * T[j]) : a === 0 ? d.c[i + j] : srgb8(c + (T[j] - c) * a); } cc[i + 3] = 255; }
  }
  return ut;
}
