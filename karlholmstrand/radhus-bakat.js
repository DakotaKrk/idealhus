/* Den bakade omgivningen (verktyg/baka): miljön, växterna och stranden som färdiga nät i stället för att byggas
   procedurellt i sidan. forladda() startar hämtningen i en arbetare (radhus-bakat-arbetare.js) så tidigt som
   möjligt; bygg() skapar grupperna igen – samma namn, lager, flaggor, geometri, instanser, material (med
   modulernas egna shadertillsatser som färdig text och delade uniformer) och texturer – i korta bitar.
   Varje del får ett litet API som visaren använder som modulernas: grupp, klar, natt(sken), uppdatera(t),
   kredit, ersattKarta(). Natten och tiden spelas upp från bakningens inspelningar (linjärt mellan dag och natt;
   båtarnas banor över 20 minuter). Är bakningen inaktuell (en källa ändrad) eller saknas: null, och visaren
   bygger procedurellt som förut. */

let LADDNING = null;
export function forladda(bas = new URL('./bakat/', import.meta.url).href) {
  if (LADDNING) return LADDNING;
  LADDNING = new Promise((ok) => {
    let w;
    try { w = new Worker(new URL('./radhus-bakat-arbetare.js?v=2', import.meta.url), { type: 'module' }); } catch (e) { ok(null); return; }
    const t0 = performance.now();
    w.onmessage = (e) => {
      w.terminate();
      const d = e.data;
      if (d.fel || d.inaktuell) { if (d.inaktuell) console.info('radhus-bakat: inaktuell bakning (' + d.inaktuell.join(', ') + '), bygger procedurellt'); else if (!/ingen bakning/.test(d.fel)) console.warn('radhus-bakat:', d.fel); ok(null); return; }
      d.tider.klar = performance.now() - t0;
      ok(d);
    };
    w.onerror = () => { w.terminate(); ok(null); };
    w.postMessage({ bas, rot: new URL('./', import.meta.url).href });
  });
  return LADDNING;
}

const vila = () => new Promise((r) => (typeof MessageChannel === 'function' ? (() => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); })() : setTimeout(r, 0)));

export async function bygg(THREE, D, { vatten = null, budget = 8 } = {}) {
  const { json, bitar } = D, t0 = performance.now();
  let tb = performance.now();
  const kanske = async () => { if (performance.now() - tb > budget) { await vila(); tb = performance.now(); } };
  const arr = (d) => { const T = globalThis[d.typ]; return new T(bitar[d.b]); };

  // ---------- texturer ----------
  const bild = (blob) => new Promise((ok, fel) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = fel; i.src = u; });
  const urlBild = (url) => new Promise((ok, fel) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = fel; i.src = new URL(url, location.href).href; });
  const bitmap = async (r) => {
    if (r.blobUrl) return createImageBitmap(await (await fetch(new URL(r.blobUrl, location.href).href)).blob(), ...(r.a || []));
    if (r.blob !== undefined) return createImageBitmap(new Blob([bitar[r.blob]], { type: r.mime || '' }), ...(r.a || []));
    if (r.fran) return createImageBitmap(await bitmap(r.fran), ...(r.a || []));
    if (r.url) return createImageBitmap(await urlBild(r.url), ...(r.a || []));
    if (r.png !== undefined) return createImageBitmap(new Blob([bitar[r.png]], { type: 'image/png' }), ...(r.a || []));
    return null;
  };
  const TEX = await Promise.all(json.tex.map(async (d) => {
    let t;
    try {
      if (d.data && d.data.webp) {
        // datatexturen som förlustfri webp (samma bytes; raderna i minnesordning, ingen vändning, ingen förmultiplicering)
        t = new THREE.Texture(await createImageBitmap(new Blob([bitar[d.data.b]], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' }));
        d.p.flipY = false; d.p.premultiplyAlpha = false;
      } else if (d.data) {
        const T = globalThis[d.data.typ], a = new T(bitar[d.data.b]);
        t = d.slag === '3d' ? new THREE.Data3DTexture(a, d.data.w, d.data.h, d.data.dj) : d.slag === 'array' ? new THREE.DataArrayTexture(a, d.data.w, d.data.h, d.data.dj) : new THREE.DataTexture(a, d.data.w, d.data.h);
      } else if (d.url) t = new THREE.Texture(await urlBild(d.url));
      else if (d.bild) t = new THREE.Texture(await bild(new Blob([bitar[d.bild.b]])));
      else if (d.duk) t = new THREE.Texture(await bild(new Blob([bitar[d.duk.b]], { type: 'image/png' })));
      else if (d.bitmap) t = new THREE.Texture(await bitmap(d.bitmap));
      else t = new THREE.Texture();
    } catch (e) { console.warn('radhus-bakat: textur', d.p && d.p.name, e); t = new THREE.Texture(); }
    const p = d.p;
    for (const k in p) if (!['offset', 'repeat', 'center', 'matrix'].includes(k) && p[k] !== undefined) t[k] = p[k];
    t.offset.fromArray(p.offset); t.repeat.fromArray(p.repeat); t.center.fromArray(p.center); t.matrix.fromArray(p.matrix);
    t.userData = d.ud || {};
    if (!d.tom) t.needsUpdate = true;
    return t;
  }));

  // ---------- värden och uniformer ----------
  const varde = (x) => {
    if (x === null || typeof x !== 'object') return x;
    if ('tex' in x) return TEX[x.tex];
    if (x.c) return new THREE.Color(x.c[0], x.c[1], x.c[2]);
    if (x.v2) return new THREE.Vector2().fromArray(x.v2);
    if (x.v3) return new THREE.Vector3().fromArray(x.v3);
    if (x.v4) return new THREE.Vector4().fromArray(x.v4);
    if (x.q) return new THREE.Quaternion().fromArray(x.q);
    if (x.m3) return new THREE.Matrix3().fromArray(x.m3);
    if (x.m4) return new THREE.Matrix4().fromArray(x.m4);
    if (x.pl) return new THREE.Plane(new THREE.Vector3(x.pl[0], x.pl[1], x.pl[2]), x.pl[3]);
    if (x.e) return new THREE.Euler(x.e[0], x.e[1], x.e[2], x.e[3]);
    if (x.ta) return arr(x.ta);
    if (x.a) return x.a.map(varde);
    if (x.o) { const o = {}; for (const k in x.o) o[k] = varde(x.o[k]); return o; }
    return null;
  };
  const UNI = json.uni.map((u) => ({ value: varde(u.v) }));

  // ---------- material ----------
  const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
  const satt = (m, k, x) => {
    const v = varde(x), mal = m[k];
    if (v && mal && typeof mal === 'object' && !v.isTexture && mal.copy && v.constructor === mal.constructor) mal.copy(v);
    else m[k] = v;
  };
  const MAT = [];
  for (const d of json.mat) {
    let m;
    if (d.typ === 'ShaderMaterial' || d.typ === 'RawShaderMaterial') {
      const uni = {}; for (const k in d.uni) uni[k] = UNI[d.uni[k]];
      m = new THREE[d.typ]({ vertexShader: d.vs, fragmentShader: d.fs, uniforms: uni, defines: d.def || {} });
      if (d.ext) Object.assign(m.extensions, d.ext);
      if (d.glsl) m.glslVersion = d.glsl;
    } else m = new (THREE[d.typ] || THREE.MeshStandardMaterial)();
    for (const k in d.p) { try { satt(m, k, d.p[k]); } catch (e) { /* skrivskyddad */ } }
    if (d.def && !m.isShaderMaterial) m.defines = { ...d.def };
    m.userData = d.ud || {};
    const K = d.krok;
    if (K) {
      const uni = Object.entries(K.uni || {}).map(([k, i]) => [k, UNI[i]]), def = K.def;
      m.onBeforeCompile = (sh) => {
        if (K.vs) sh.vertexShader = K.vs;
        if (K.fs) sh.fragmentShader = K.fs;
        for (const [k, u] of uni) sh.uniforms[k] = u;
        if (def && Object.keys(def).length) sh.defines = Object.assign(sh.defines || {}, def);
      };
      // nyckeln: aldrig krokens text (den är densamma för alla bakade material)
      const nyckel = (d.nyckel || '') + '|b' + hash((K.vs || '') + '\n' + (K.fs || '') + Object.keys(K.uni || {}).join(','));
      m.customProgramCacheKey = () => nyckel;
    } else if (d.nyckel) m.customProgramCacheKey = () => d.nyckel;
    m.needsUpdate = true;
    MAT.push(m);
  }
  await kanske();

  // ---------- geometri ----------
  const GEO = [];
  for (const d of json.geo) {
    const g = d.typ === 'InstancedBufferGeometry' ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.name = d.namn || '';
    for (const k in d.a) {
      const a = d.a[k], ta = arr(a.d);
      const at = a.inst ? new THREE.InstancedBufferAttribute(ta, a.s, a.norm, a.inst) : new THREE.BufferAttribute(ta, a.s, a.norm);
      if (a.dyn) at.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, at);
    }
    if (d.i) g.setIndex(new THREE.BufferAttribute(arr(d.i), 1));
    if (d.gr) d.gr.forEach(([s, c, i]) => g.addGroup(s, c, i));
    if (d.dr) g.setDrawRange(d.dr[0], d.dr[1] < 0 ? Infinity : d.dr[1]);
    if (d.bs) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.bs[0], d.bs[1], d.bs[2]), d.bs[3]);
    if (d.bb) g.boundingBox = new THREE.Box3(new THREE.Vector3(d.bb[0], d.bb[1], d.bb[2]), new THREE.Vector3(d.bb[3], d.bb[4], d.bb[5]));
    if (d.ic !== undefined) g.instanceCount = d.ic < 0 ? Infinity : d.ic;
    GEO.push(g);
    await kanske();
  }

  // ---------- objekt ----------
  const OBJ = [];
  for (const d of json.obj) {
    let o;
    const mt = d.mt === undefined ? null : Array.isArray(d.mt) ? d.mt.map((i) => MAT[i]) : MAT[d.mt];
    if (d.im) {   // (InstancedMesh heter Mesh i type)
      o = new THREE.InstancedMesh(GEO[d.g], mt, d.max);
      o.instanceMatrix.array.set(arr(d.im)); o.count = d.ant;
      if (d.ic) o.instanceColor = new THREE.InstancedBufferAttribute(arr(d.ic), 3);
      // gränserna från bakningen (annars räknas de över alla instanser i första bilden)
      if (d.ibs) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.ibs[0], d.ibs[1], d.ibs[2]), d.ibs[3]);
      if (d.ibb) o.boundingBox = new THREE.Box3(new THREE.Vector3(d.ibb[0], d.ibb[1], d.ibb[2]), new THREE.Vector3(d.ibb[3], d.ibb[4], d.ibb[5]));
    } else if (d.t === 'Mesh') o = new THREE.Mesh(GEO[d.g], mt);
    else if (d.t === 'Points') o = new THREE.Points(GEO[d.g], mt);
    else if (d.t === 'LineSegments') o = new THREE.LineSegments(GEO[d.g], mt);
    else if (d.t === 'Line') o = new THREE.Line(GEO[d.g], mt);
    else if (d.t === 'LineLoop') o = new THREE.LineLoop(GEO[d.g], mt);
    else if (d.t === 'Sprite') o = new THREE.Sprite(mt);
    else if (d.t === 'Group') o = new THREE.Group();
    else o = new THREE.Object3D();
    o.name = d.n; o.position.fromArray(d.p); o.quaternion.fromArray(d.q); o.scale.fromArray(d.s);
    o.visible = !!d.vis; o.layers.mask = d.l; o.castShadow = !!d.cs; o.receiveShadow = !!d.rs; o.frustumCulled = !!d.fc; o.renderOrder = d.ro || 0;
    o.matrixAutoUpdate = !!d.mau; if (d.m) { o.matrix.fromArray(d.m); o.matrixWorldNeedsUpdate = true; }
    o.userData = d.ud || {};
    if (d.cdm !== undefined) o.customDepthMaterial = MAT[d.cdm];
    if (d.cdi !== undefined) o.customDistanceMaterial = MAT[d.cdi];
    if (d.f >= 0) OBJ[d.f].add(o);
    OBJ.push(o);
    if (OBJ.length % 40 === 0) await kanske();
  }

  // ---------- vattnets djupkarta (stranden ger den) ----------
  if (json.vattnet && vatten && vatten.satDjup) { try { vatten.satDjup(TEX[json.vattnet.djup], new THREE.Matrix3().fromArray(json.vattnet.M)); } catch (e) { console.warn('radhus-bakat: djupkartan', e); } }

  // ---------- API per del ----------
  const lerp = (a, b, s) => a + (b - a) * s;
  const lerpV = (A, B, s, ut) => {
    if (typeof A === 'number') return lerp(A, B, s);
    if (A && A.c) { ut.setRGB(lerp(A.c[0], B.c[0], s), lerp(A.c[1], B.c[1], s), lerp(A.c[2], B.c[2], s), THREE.LinearSRGBColorSpace); return ut; }
    for (const k of ['v2', 'v3', 'v4']) if (A && A[k]) { ut.fromArray(A[k].map((x, i) => lerp(x, B[k][i], s))); return ut; }
    if (A && A.ta && ut && ut.length !== undefined) { const a = arr(A.ta), b = arr(B.ta); for (let i = 0; i < ut.length; i++) ut[i] = lerp(a[i], b[i], s); return ut; }
    return s < 0.5 ? varde(A) : varde(B);
  };
  const api = {};
  for (const [namn, rot] of Object.entries(json.moduler)) {
    const grupp = OBJ[rot];
    const N = json.natt[namn], T = json.tid[namn] || [], S = json.spar[namn];
    // de rörliga objekten (i samma ordning som bakningens traverse)
    let rorliga = null, spar = null;
    if (S) { const alla = []; grupp.traverse((o) => alla.push(o)); rorliga = S.idx.map((i) => alla[i]); spar = arr(S.data); }
    const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
    const a = {
      grupp, kredit: json.kredit[namn] || [], bakad: true, framsteg: 1,
      natt(sken) {
        if (!N) return; const s = Math.min(1, Math.max(0, +sken || 0));
        for (const [i, A, B] of N.u) { const u = UNI[i], ut = lerpV(A, B, s, u.value); if (ut !== u.value) u.value = ut; }
        for (const [i, k, A, B] of N.m) { const m = MAT[i]; if (!m) continue; if (Array.isArray(A)) { m[k].setRGB(lerp(A[0], B[0], s), lerp(A[1], B[1], s), lerp(A[2], B[2], s), THREE.LinearSRGBColorSpace); } else if (typeof A === 'number') m[k] = lerp(A, B, s); }
      },
      uppdatera(t) {
        for (const [i, a0, b] of T) UNI[i].value = a0 + b * t;
        if (rorliga) {
          const n = S.N, x = ((t % n) + n) % n, s0 = Math.floor(x), s1 = (s0 + 1) % n, f = x - s0;
          rorliga.forEach((o, k) => {
            const j0 = (k * n + s0) * 7, j1 = (k * n + s1) * 7;
            o.position.set(lerp(spar[j0], spar[j1], f), lerp(spar[j0 + 1], spar[j1 + 1], f), lerp(spar[j0 + 2], spar[j1 + 2], f));
            q0.fromArray(spar, j0 + 3); q1.fromArray(spar, j1 + 3); o.quaternion.slerpQuaternions(q0, q1, f);
            if (!o.matrixAutoUpdate) o.updateMatrix();
          });
        }
      },
      ersattKarta() { /* gjort vid bakningen */ },
    };
    a.klar = Promise.resolve(a);
    api[namn] = a;
  }
  return { ...api, tid: performance.now() - t0, texturer: TEX, material: MAT };
}
