/* Radhusens exteriör (Widerlöv Hus 1–9): fasader med riktiga hål, smyg, karm, bleck och glas,
   indragen takvåning med glasräcken och låg pulpet, terrasser, skärmar, markiser, planteringar,
   lyktstolpar, trappor, kaj med träkant, två motorbåtar, gata, gräs och träd.
   Alla mått från radhus-data.js. Vatten, himmel och ljus kommer från visaren (hus3d.js).

   NIVÅER (tolkning, se rapporten): terrassdäcket ligger i golvhöjd y = PLAN[0].golv (0,15) så att
   glaspartiet går ner till däcket; UTE.terrass.hojd (0,45) är däckets höjd över kajen, som därför
   ligger i y = 0,15 − 0,45 = −0,30. Gatan och gräset vid gavlarna ligger i y = 0.

   DÖRRAR: skjutdorr(nr, t) och entredorr(nr, t), nr 1..9, t 0..1 (linjärt, ingen easing), flyttar
   bladets bit i husens klumpar (radhus-klump.js), inga egna ritanrop. skjutdorr är altandörren mot vattnet
   (namnet står kvar för visarens skull): den går 95° UTÅT (+z) med gångjärn på större x och står då parkerad
   bredvid uteplatsen. Entrédörren går 95° inåt (+z), gångjärn på större x.
   dorrar[k] = { skjut, entre }: { mitt (världen, golvhöjd 0,15, i bladets plan), normal (ut ur huset),
   bredd (fri öppning när helt öppen), hojd }. Visaren anropar dolj(nr, false) innan dörren öppnas. */

import { mergeVertices } from './lib/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { texMaterial } from './radhus-material.js';
import { klumpVakt, ytMaterial, fotoMaterial, falt, nivaer, placera, slaIhop, srgb8 } from './radhus-klump.js?v=1';
import { B, D, T, ANTAL, PLAN, Z3A, Z3B, TAK, RACKE, OPPNINGAR, UTE, MOBLERING } from './radhus-data.js?v=2';

export const DACK_Y = PLAN[0].golv;                  // terrassdäckets ovansida
export const KAJ_Y = DACK_Y - UTE.terrass.hojd;      // kajens ovansida (−0,30)

// ---------- brus och canvastexturer ----------
function brus(fro) {
  let a = fro >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// kvällsljuset inifrån varierar per hem och våning (en del bärnsten, en del varmvitt, en del dämpat): nätets
// läge (radens koordinater) ger hem och våning; bara materialets eget ljus ändras
function hemVariation(m, nyckel, rum = false) {
  const f0 = m.onBeforeCompile, b = B;
  m.onBeforeCompile = (sh, r) => {
    if (f0) f0(sh, r);
    sh.vertexShader = 'varying vec3 vHemL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHemL = position;');
    sh.fragmentShader = 'varying vec3 vHemL;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float h = fract( sin( floor( vHemL.x / ${b.toFixed(3)} ) * 17.13 + floor( vHemL.y / 2.9 ) * 5.71 ) * 43758.5453 );
        ${rum ? `// rummet bakom fönstret: dämpat bärnstensljus med en ljuspöl kring lampan (olika plats i varje rum), mörkare golv och hörn
        vec3 c = vec3( floor( vHemL.x / ${(b / 2).toFixed(3)} ), floor( vHemL.y / 2.9 ), step( 6.2, vHemL.z ) );
        float h2 = fract( sin( dot( c, vec3( 41.7, 23.3, 9.1 ) ) ) * 24634.6345 ), h3 = fract( h2 * 17.31 );
        vec2 q = vEmissiveMapUv, d = ( q - vec2( 0.2 + 0.6 * h2, 0.5 + 0.2 * h3 ) ) * vec2( 1.35, 1.0 );
        float pol = exp( - dot( d, d ) * 11.0 ), hel = exp( - dot( d, d ) * 2.2 );
        float niva = h < 0.12 ? 0.3 : mix( 0.6, 1.15, h );
        totalEmissiveRadiance *= niva * ( vec3( 1.0, 0.60, 0.30 ) * ( 0.10 + 0.34 * hel ) * smoothstep( -0.15, 0.45, q.y ) + vec3( 1.0, 0.80, 0.58 ) * 1.15 * pol ); }`
      : `float veck = abs( normalize( vNormal ).z );
        totalEmissiveRadiance *= ( 0.5 + 0.5 * veck * veck ) * mix( vec3( 0.42, 0.31, 0.2 ), vec3( 1.05, 0.9, 0.72 ), h ); }`}`);
  };
  m.customProgramCacheKey = () => nyckel;
}
function duk(n = 512) { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; }

/* Två sätt att bygga, samma resultat:
     byggRadhusUte(THREE, { renderer })               allt i ett svep (som förut)
     await byggRadhusUteLugnt(THREE, { renderer })    i korta steg med andrum emellan (inget steg låser sidan) */
export function byggRadhusUte(THREE, o) { const it = uteSteg(THREE, o); for (;;) { const s = it.next(); if (s.done) return s.value; } }
export async function byggRadhusUteLugnt(THREE, o = {}) {
  const it = uteSteg(THREE, o), andas = () => new Promise(r => { if (globalThis.scheduler && scheduler.yield) scheduler.yield().then(r); else setTimeout(r, 0); });
  let t0 = performance.now();
  for (;;) { const s = it.next(); if (s.done) return s.value; if (performance.now() - t0 > (o.budget || 12)) { await andas(); t0 = performance.now(); } }
}
export { uteSteg as uteStegProv };
function* uteSteg(THREE, { renderer } = {}) {
  const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const tex = (c, srgb = true) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };

  // brädor: antal brädor per ruta; lodrata = true ger lodräta fogar (bräderna står)
  function traTextur({ antal = 8, lodrata = false, fro = 11, fog = 0.5, kontrast = 1 } = {}) {
    const N = 512, [c, g] = duk(N), r = brus(fro), s = N / antal;
    for (let i = 0; i < antal; i++) {
      const l = 205 + (r() - 0.5) * 50 * kontrast;
      g.fillStyle = `rgb(${l},${l * 0.97},${l * 0.94})`;
      if (lodrata) g.fillRect(i * s, 0, s, N); else g.fillRect(0, i * s, N, s);
      // ådring
      for (let k = 0; k < 40; k++) {
        const p = i * s + r() * s, v = r() > 0.5 ? 0 : 255, a = 0.03 + r() * 0.06 * kontrast;
        g.strokeStyle = `rgba(${v},${v * 0.9},${v * 0.8},${a})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath();
        for (let q = 0; q <= N; q += 32) { const w = Math.sin(q * 0.01 + k) * 1.5; if (lodrata) g.lineTo(p + w, q); else g.lineTo(q, p + w); }
        g.stroke();
      }
      // skarvar i längsled
      if (!lodrata) { const sk = r() * N; g.fillStyle = `rgba(40,25,10,${0.35 * fog})`; g.fillRect(sk, i * s, 2, s); }
    }
    g.fillStyle = `rgba(35,22,10,${0.75 * fog})`;
    for (let i = 0; i < antal; i++) { if (lodrata) g.fillRect(i * s, 0, 3, N); else g.fillRect(0, i * s, N, 3); }
    return tex(c);
  }
  // det mörka "rummet" bakom glaset (skymmer tills riktig inredning finns): golv, väggar och tak
  function rumTextur() {
    const [c, g] = duk(128);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#3a3836'); gr.addColorStop(0.18, '#6d6862'); gr.addColorStop(0.7, '#57524c'); gr.addColorStop(0.78, '#3d3833'); gr.addColorStop(1, '#2c2825');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }

  const F = UTE.farger;
  const STD = (o) => new THREE.MeshStandardMaterial(o);
  // Beskrivningar i stället för material: Y = slät yta (färg, ojämnhet, metall, eget ljus) i hörnen på EN gemensam
  // material, FO = foto med egen ton, kontrast och normalstyrka. lag: vilket nät ytan hamnar i.
  let nr_ = 0;
  const Y = (color, roughness, metalness = 0, ljus = 0, lag = 'hus', mark = 0) => ({ uuid: 'y' + nr_++, lag, farg: color, yta: [roughness, metalness, ljus, mark] });
  const FO = (lag, ton, meter, k, nor, roughness, metalness = 0, sk = 1) => ({ uuid: 'f' + nr_++, lag, farg: ton, yta: [roughness, metalness, k, nor / 2], meter, sk });
  yield; const skarmTex = traTextur({ antal: 4, fro: 13, fog: 0, kontrast: 1.4 }); yield;
  const mat = {
    // fototexturer (tex/, delade instanser via radhus-material.js); uv i meter
    puts: FO('puts', F.puts, 2.2, 0.22, 0.5, 0.95),
    takKant: Y(F.tak, 0.45, 0.35),
    tak: FO('tak', F.tak, 6, 0.35, 1.3, 0.5, 0.3),
    skarmtak: Y('#70757a', 0.5, 0.25),                      // skärmtakens släta plåt med ståndfalsar (ingen prickig fototextur på små ytor)
    // gavlarnas rundade takände: ljusare grå plåt som i renderingarna (bild05/06)
    takBage: FO('tak', '#9aa1a7', 6, 0.3, 0.8, 0.5, 0.25),
    takBageKant: Y('#8a9197', 0.42, 0.35),
    karm: Y(F.fonsterkarm, 0.45, 0.4),
    bleck: Y('#3a3d40', 0.4, 0.55),
    dorr: Y('#34373b', 0.55, 0.15),
    markisKant: Y('#b08a58', 0.5, 0.25),
    markisUnder: Y('#25272a', 0.6, 0.2),
    skarm: STD({ color: '#7c4128', map: skarmTex, roughness: 0.72 }),
    dack: FO('tramark', '#dcaa72', 1.6, 0.55, 0.7, 0.8),
    takdack: FO('takdack', '#e0b07a', 1.6, 0.55, 0.7, 0.8),
    kajTra: FO('tramark', '#b98446', 1.4, 0.6, 0.8, 0.8),
    ribba: FO('tramark', '#d3a05a', 1.4, 0.5, 0.5, 0.75),
    trapp: FO('sten', '#dedbd3', 2, 0.2, 0.3, 0.85),
    promenad: FO('tramark', '#c99a5e', 1.1, 0.75, 0.9, 0.85),
    sten: FO('sten', '#d3cfc6', 2, 0.4, 0.6, 0.9),
    // gatusidan: lugna storformatshällar (Bygg online granithall, 0,6 m plattor) på förgårdarna och bilplatserna
    gata: FO('gata', '#cfccc6', 3, 0.35, 0.7, 0.88),
    kantsten: FO('gata', '#b9b8b4', 1.2, 0.25, 0.5, 0.8),
    betong: FO('puts', '#c3beb4', 2.2, 0.15, 0.4, 0.95, 0, 2.5),
    kruka: FO('puts', '#b6b1a7', 2.2, 0.15, 0.4, 0.9, 0, 2.5),
    krukKant: Y('#c8c3b9', 0.7),
    marktack: Y('#39431f', 1),
    sockel: Y('#87837c', 0.95),
    hack: FO('hack', '#41602f', 0.8, 0.55, 1, 0.95),
    gras: FO('gras', '#43592b', 3, 0.45, 0.5, 1),           // som radhus-miljos gräs
    stolpe: Y('#2a2d30', 0.5, 0.5),
    lykta: STD({ color: '#fff4dc', emissive: '#ffbf6b', emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.9 }),
    mobel: Y('#3b3e42', 0.7, 0, 0, 'gatusak'),
    racke: Y('#ecebe7', 0.35, 0.6),
    skrov: Y('#f5f5f2', 0.3), rand: Y('#1f3b4b', 0.35), batDack: Y('#b98f5c', 0.7, 0, 0, undefined, 1), dyna: Y('#d8ccb6', 0.9), motor: Y('#2b2d30', 0.4, 0.3),
    krom: Y('#d9dde0', 0.2, 1),
  };
  yield;
  // varldUv: uv räknas från världskoordinater (meter per ruta), så att brädor och fogar får rätt skala
  // fönsterglaset speglar himlen när man står ute och är nästan klart när man står inne i huset
  const glas = new THREE.MeshPhysicalMaterial({ color: '#8fb3bd', metalness: 0.55, roughness: 0.03, transparent: true, opacity: 0.46, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 1.5, ior: 1.5 });
  glas.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 kp = cameraPosition;
    bool inne = kp.x > 0.0 && kp.x < ${(ANTAL * B).toFixed(1)} && ( kp.y < 5.95 ? ( kp.z > 0.2 && kp.z < ${(D - 0.2).toFixed(1)} ) : ( kp.y < 8.6 && kp.z > ${(Z3A + 0.2).toFixed(1)} && kp.z < ${(Z3B - 0.2).toFixed(1)} ) );
    if ( inne ) diffuseColor.a *= 0.24; }
#include <opaque_fragment>`); };
  glas.customProgramCacheKey = () => 'radhus-fonsterglas';
  const rackeGlas = new THREE.MeshPhysicalMaterial({ color: '#6fcfca', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 1.2 });
  const batGlas = STD({ color: '#1d2a30', roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.75 });
  const rumKarta = rumTextur();
  // rummet bakom glaset: en låda som bara syns inifrån (BackSide), så att man ser djup genom fönstren (som Bygg online)
  const rum = STD({ color: '#f2e8dc', map: rumKarta, emissive: '#ffcf96', emissiveMap: rumKarta, emissiveIntensity: 0, roughness: 0.95, side: THREE.BackSide, envMapIntensity: 0.45 });
  rum.userData.natt = 13;   // kvällens rumsljus bakom fönstren (kartan är mörk: 11 ger ett varmt, inte bländande sken)
  hemVariation(rum, 'radhus-rum2', true);

  yield;
  // ---------- hinkar: allt statiskt slås ihop per material ----------
  const hinkar = new Map();
  let lagNyckel = '';   // båtarna får egna hinkar (hus3d.js låter dem komma fram med stranden)
  function lagg(geo, material, nyckel = '') {
    nyckel = nyckel || lagNyckel;
    const k = material.uuid + '|' + nyckel;
    if (!hinkar.has(k)) hinkar.set(k, { material, nyckel, geos: [] });
    hinkar.get(k).geos.push(geo);
    return geo;
  }
  const M0 = new THREE.Matrix4();
  // låda i världskoordinater (eller i en lokal matris)
  function lada(material, w, h, d, x, y, z, mtx = null, rot = null, nyckel = '') {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0, rot[3] || 'XYZ')));
    g.translate(x, y, z);
    if (mtx) g.applyMatrix4(mtx);
    return lagg(g, material, nyckel);
  }
  // låda mellan min och max (världskoordinater)
  const blk = (material, x0, y0, z0, x1, y1, z1, nyckel) => lada(material, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, null, null, nyckel);
  function geom(g, material, mtx, nyckel) { if (mtx) g.applyMatrix4(mtx); return lagg(g, material, nyckel); }
  function vand(g) {   // vänder ytan (för smygen i runda hål: insidan av en cylinder)
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    const n = g.attributes.normal.array; for (let i = 0; i < n.length; i++) n[i] = -n[i];
    return g;
  }
  function varldUv(g, s) {
    const p = g.attributes.position.array, n = g.attributes.normal.array, uv = new Float32Array(p.length / 3 * 2);
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      const ax = Math.abs(n[i]), ay = Math.abs(n[i + 1]), az = Math.abs(n[i + 2]);
      if (ay >= ax && ay >= az) { uv[j] = p[i] / s; uv[j + 1] = p[i + 2] / s; }
      else if (ax >= az) { uv[j] = p[i + 2] / s; uv[j + 1] = p[i + 1] / s; }
      else { uv[j] = p[i] / s; uv[j + 1] = p[i + 1] / s; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  const grupp = new THREE.Group(); grupp.name = 'radhus-ute';
  const POLER = [];   // kvällens ljuspölar på marken: [x, y, z, radie, styrka]
  const UPP = new THREE.Vector3(0, 1, 0);
  const W = ANTAL * B;
  const KARM = 0.06, KDJ = 0.07, KN = -0.11;   // karmens bredd, djup och läge i smygen (lokalt n)

  // ---------- fasader ----------
  // kontur och hål i väggens lokala plan (u åt höger sett utifrån, v = y). n pekar ut.
  function* fasad(origo, uAx, nAx, kontur, hal, vagg = mat.puts) {
    const mtx = new THREE.Matrix4().makeBasis(uAx, UPP, nAx).setPosition(origo);
    const form = new THREE.Shape(kontur.map(p => new THREE.Vector2(p[0], p[1])));
    hal.forEach(o => {
      const p = new THREE.Path();
      if (o.typ === 'rund') p.absarc(o.u0 + o.b / 2, o.v0 + o.b / 2, o.b / 2, 0, Math.PI * 2, true);
      else { p.moveTo(o.u0, o.v0); p.lineTo(o.u0, o.v0 + o.h); p.lineTo(o.u0 + o.b, o.v0 + o.h); p.lineTo(o.u0 + o.b, o.v0); p.lineTo(o.u0, o.v0); }
      form.holes.push(p);
    });
    yield; geom(new THREE.ShapeGeometry(form, 40), vagg, mtx); yield;
    for (let i = 0; i < hal.length; i++) { oppning(mtx, hal[i]); if (i % 3 === 2) yield; }
  }

  // öppningsbara bågar och dörrar: klickytor och tillstånd (fylls av oppning, ritas som egna bitar i klumparna längre ner)
  const OPPBARA = [], GARDINER = [];
  const PROXY_GEO = new THREE.BoxGeometry(1, 1, 1), PROXY_MAT = new THREE.MeshBasicMaterial({ visible: false });
  function oppning(M, o) {
    const { u0, v0, b, typ } = o, h = typ === 'rund' ? b : o.h, cu = u0 + b / 2, cv = v0 + h / 2;
    const L = (m, w, hh, d, u, v, n) => lada(m, w, hh, d, u, v, n, M);
    // skymmande "rum" bakom öppningen, per enhet (döljs när inredningen visas). Bakom entrédörren
    // ligger det djupare, så att bladet kan svänga in utan att gå igenom det.
    if (!o.utanRum) lada(rum, b + 0.3, h + 0.3, 1.4, cu, cv, -(T + 0.7), M, null, 'e' + o.enhet);
    if (typ === 'f' && !o.gavel) GARDINER.push({ M: M.clone(), o });
    if (typ === 'sk') return glasparti(M, o, L);
    if (typ === 'd') { smyg(L, o, h); return entre(o); }

    if (typ === 'rund') {
      const r = b / 2;
      const cyl = vand(new THREE.CylinderGeometry(r, r, T, 48, 1, true)); cyl.rotateX(Math.PI / 2); cyl.translate(cu, cv, -T / 2);
      geom(cyl, mat.puts, M);
      const ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
      const inre = new THREE.Path(); inre.absarc(0, 0, r - KARM - 0.01, 0, Math.PI * 2, true); ring.holes.push(inre);
      const rg = new THREE.ExtrudeGeometry(ring, { depth: KDJ, bevelEnabled: false, curveSegments: 48 });
      rg.translate(cu, cv, KN - KDJ / 2); geom(rg, mat.karm, M);
      const gl = new THREE.CircleGeometry(r - KARM, 48); gl.translate(cu, cv, KN); geom(gl, glas, M);
      return;
    }
    smyg(L, o, h);
    // karm: smal aluminiumprofil med en mörk skugglinje (anslag) mot bågen
    const dorr = typ === 'dg';
    L(mat.karm, b, KARM, KDJ, cu, v0 + h - KARM / 2, KN);
    L(mat.karm, KARM, h, KDJ, u0 + KARM / 2, cv, KN);
    L(mat.karm, KARM, h, KDJ, u0 + b - KARM / 2, cv, KN);
    if (dorr) L(mat.bleck, b, 0.03, KDJ + 0.06, cu, v0 + 0.015, KN + 0.02);   // tröskel
    else L(mat.karm, b, KARM, KDJ, cu, v0 + KARM / 2, KN);
    // karmens täckprofil: ett tunnare yttre skikt som sticker fram 1 cm (profilsteg), skuggspalt mot smygen
    {
      const KT = 0.022, zt = KN + KDJ / 2 + 0.005;
      L(mat.karm, b, KT, 0.01, cu, v0 + h - KT / 2, zt);
      L(mat.karm, KT, h, 0.01, u0 + KT / 2, cv, zt);
      L(mat.karm, KT, h, 0.01, u0 + b - KT / 2, cv, zt);
      if (!dorr) L(mat.karm, b, KT, 0.01, cu, v0 + KT / 2, zt);
    }
    if (o.sill > 0.02) {   // fönsterbleck (som Bygg online): lutar 9° utåt, sticker 4 cm ut, droppkant och uppvikta gavlar
      const BD = -KN + 0.04, BZ = KN + BD / 2, fall = 0.16;
      lada(mat.bleck, b + 0.04, 0.012, BD, cu, v0 - 0.008 - BD * Math.sin(fall) / 2, BZ, M, [fall, 0, 0]);
      L(mat.bleck, b + 0.04, 0.035, 0.008, cu, v0 - 0.012 - BD * Math.sin(fall) - 0.017, KN + BD - 0.004);   // droppkant
      [u0 - 0.014, u0 + b + 0.014].forEach(u => L(mat.bleck, 0.008, 0.035, BD, u, v0 + 0.006 - BD * Math.sin(fall) / 2, BZ));   // gavlar
    }
    // bågar: en per ruta, ett steg bakom karmens framkant; glaset med glaslist
    const rutor = b > 1.3 ? 2 : 1, yb0 = dorr ? v0 + 0.03 : v0 + KARM, yb1 = v0 + h - KARM;
    const pw = (b - 2 * KARM) / rutor, SB = 0.045, zb = KN - 0.012;
    // Bågarna är öppningsbara (som Bygg online): varje båge blir en egen bit i klumparna (karm, glas, krom),
    // ritade kring ett gångjärn. Vänster båge på vänster gångjärn, den högra (om två) på höger; inåtgående.
    const hela = [];
    for (let i = 0; i < rutor; i++) {
      const a = u0 + KARM + pw * i, c = a + pw, pc = (a + c) / 2, nedre = dorr ? 0.1 : SB * 1.2;
      const hoger = rutor > 1 && i === rutor - 1, hu = hoger ? c : a, hz = zb - 0.025;
      const bas = M.clone().multiply(new THREE.Matrix4().makeTranslation(hu, 0, hz));
      const bitar = [];
      const B2 = (m, w, hh, d, u, v, n, sid = '') => bitar.push({ m, sid, L: new THREE.Matrix4().compose(new THREE.Vector3(u - hu, v, n - hz), new THREE.Quaternion(), new THREE.Vector3(w, hh, d)) });
      B2('karm', pw, SB, 0.05, pc, yb1 - SB / 2, zb, 'yYzZ');
      B2('karm', pw, nedre, 0.05, pc, yb0 + nedre / 2, zb, 'yYzZ');
      B2('karm', SB, yb1 - yb0, 0.05, a + SB / 2, (yb0 + yb1) / 2, zb, 'xXzZ');
      B2('karm', SB, yb1 - yb0, 0.05, c - SB / 2, (yb0 + yb1) / 2, zb, 'xXzZ');
      const g0 = yb0 + nedre, g1 = yb1 - SB, GL = 0.014;
      B2('karm', pw - 2 * SB, GL, 0.012, pc, g1 - GL / 2, zb + 0.014, 'yZ');
      B2('karm', pw - 2 * SB, GL, 0.012, pc, g0 + GL / 2, zb + 0.014, 'YZ');
      B2('karm', GL, g1 - g0, 0.012, a + SB + GL / 2, (g0 + g1) / 2, zb + 0.014, 'XZ');
      B2('karm', GL, g1 - g0, 0.012, c - SB - GL / 2, (g0 + g1) / 2, zb + 0.014, 'xZ');
      B2('glas', pw - 2 * SB, g1 - g0, 0.008, pc, (g0 + g1) / 2, zb, 'zZ');
      if (dorr) {   // glasdörrens trycke (låssidan, ute och inne)
        const hx = c - 0.07;
        B2('krom', 0.03, 0.16, 0.008, hx, v0 + 1.05, zb + 0.029);
        B2('krom', 0.018, 0.018, 0.05, hx, v0 + 1.08, zb + 0.055);
        B2('krom', 0.13, 0.018, 0.018, hx - 0.055, v0 + 1.08, zb + 0.075);
        B2('krom', 0.13, 0.018, 0.018, hx - 0.055, v0 + 1.08, zb - 0.06);
      } else {      // fönsterhandtag på insidan, låssidan
        const hx = hoger ? a + SB / 2 : c - SB / 2;
        B2('krom', 0.02, 0.13, 0.02, hx, (yb0 + yb1) / 2 - 0.05, zb - 0.04);
      }
      hela.push({ bas, bitar, tecken: hoger ? -1 : 1, max: dorr ? 1.45 : 1.2 });
    }
    if (rutor > 1) L(mat.karm, 0.03, yb1 - yb0, KDJ, u0 + b / 2, (yb0 + yb1) / 2, KN + 0.005);   // mittpost
    // klickyta (osynlig låda över öppningen) och posten i listan
    const px = new THREE.Mesh(PROXY_GEO, PROXY_MAT); px.visible = false; px.matrixAutoUpdate = false;
    px.matrix.copy(M).multiply(new THREE.Matrix4().compose(new THREE.Vector3(cu, cv, KN), new THREE.Quaternion(), new THREE.Vector3(b, h, 0.2)));
    const id = OPPBARA.length;
    px.name = 'ute-oppna-' + (dorr ? 'glasdorr' : 'fonster') + '-' + (o.enhet + 1) + '-' + id;
    px.userData.ute = { typ: dorr ? 'glasdorr' : 'fonster', nr: o.enhet + 1, id };
    OPPBARA.push({ typ: dorr ? 'glasdorr' : 'fonster', nr: o.enhet + 1, proxy: px, hela, id0: id, t: 0, mal: 0, fran: 0, k: -1 });
  }
  // en lådas sidor: bara de som syns (x/X = −x/+x, y/Y, z/Z); BoxGeometry har sex index per sida i ordningen +x −x +y −y +z −z
  function sidor(g, vilka) { const a = g.index.array, ut = []; for (const s of vilka) { const i = 'XxYyZz'.indexOf(s) * 6; ut.push(...a.slice(i, i + 6)); } g.setIndex(ut); return g; }
  function smyg(L, o, h) {   // smyg (fyra sidor, putsade): bara ytorna mot öppningen
    const { u0, v0, b } = o, cu = u0 + b / 2, cv = v0 + h / 2;
    sidor(L(mat.puts, b, 0.02, T, cu, v0 + h - 0.01, -T / 2), 'yZ');
    sidor(L(mat.puts, 0.02, h, T, u0 + 0.01, cv, -T / 2), 'XZ');
    sidor(L(mat.puts, 0.02, h, T, u0 + b - 0.01, cv, -T / 2), 'xZ');
    if (o.sill > 0.02) sidor(L(mat.puts, b, 0.02, T, cu, v0 + 0.01, -T / 2), 'YZ');
  }

  yield;
  // ---------- rörliga delar: skjutpartiets skjutbåge och entrédörrens blad ----------
  // Byggs en gång (för Hus 1) och läggs som en bit per enhet i klumparna.
  const rorliga = { skjut: new Map(), dorr: new Map() };
  const rlagg = (grp, geo, m) => { if (!grp.has(m)) grp.set(m, []); grp.get(m).push(geo); return geo; };
  const rblk = (grp, m, x0, y0, z0, x1, y1, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return rlagg(grp, g, m); };
  const rcyl = (grp, m, r, a, b2, seg = 10) => {   // cylinder mellan två punkter
    const d = b2.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPP, d.normalize()));
    g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2); return rlagg(grp, g, m);
  };
  const statiskt = { add: (m, g) => lagg(g, m) };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // En båge (ram + glas + glaslist) i x-led mellan xl och xr, y0..y1, mittplan zc (vattenfasaden, ut = +z).
  // ut(m, geo) tar emot delarna (statisk hink eller rörlig grupp).
  function bage(ut, xl, xr, y0, y1, zc, sv = 0.06, sh = 0.06, nedre = 0.09, ovre = 0.06) {
    const B2 = (m, x0, yy0, z0, x1, yy1, z1) => { const g = new THREE.BoxGeometry(x1 - x0, yy1 - yy0, z1 - z0); g.translate((x0 + x1) / 2, (yy0 + yy1) / 2, (z0 + z1) / 2); ut(m, g); };
    const d = 0.025;
    B2(mat.karm, xl, y1 - ovre, zc - d, xr, y1, zc + d);
    B2(mat.karm, xl, y0, zc - d, xr, y0 + nedre, zc + d);
    B2(mat.karm, xl, y0 + nedre, zc - d, xl + sv, y1 - ovre, zc + d);
    B2(mat.karm, xr - sh, y0 + nedre, zc - d, xr, y1 - ovre, zc + d);
    // glaslist på båda sidor, ett steg bakom bågens yta
    const gx0 = xl + sv, gx1 = xr - sh, gy0 = y0 + nedre, gy1 = y1 - ovre, GL = 0.016;
    for (const s of [1, -1]) {
      const z0 = zc + s * 0.006, z1 = zc + s * 0.019;
      B2(mat.karm, gx0, gy1 - GL, Math.min(z0, z1), gx1, gy1, Math.max(z0, z1));
      B2(mat.karm, gx0, gy0, Math.min(z0, z1), gx1, gy0 + GL, Math.max(z0, z1));
      B2(mat.karm, gx0, gy0 + GL, Math.min(z0, z1), gx0 + GL, gy1 - GL, Math.max(z0, z1));
      B2(mat.karm, gx1 - GL, gy0 + GL, Math.min(z0, z1), gx1, gy1 - GL, Math.max(z0, z1));
    }
    B2(glas, gx0, gy0, zc - 0.004, gx1, gy1, zc + 0.004);
  }

  // Glaspartiet mot vattnet (ritning 1 och bild09): tvådelat fönster med bröstning, bred mörk post och en altandörr
  // som öppnas utåt, gångjärn på större x. SK.mitt och SK.fri beskriver den fria dörröppningen.
  const SK = { z: D - 0.11, d: 0.05 };
  function glasparti(M, o, L) {
    const { fonster: f, dorr: dd } = o, y0 = o.v0, y1 = o.v0 + o.h, k = o.enhet, xo = o.u0 - o.u;
    const fx0 = xo + f.u, fx1 = fx0 + f.b, dx0 = xo + dd.u, dx1 = dx0 + dd.b, bry = y0 + f.sill;
    // bröstningen under fönstret (putsad, i fasadens liv) och den mörka posten mellan fönster och dörr
    blk(mat.puts, fx0, y0, D - T, fx1, bry, D);
    blk(mat.karm, fx1, y0, D - 0.2, dx0, y1, D - 0.03);
    // dörrsidans smyg (fönstrets egen smyg ritas av oppning)
    L(mat.puts, dx1 - fx1, 0.02, T, (fx1 + dx1) / 2, y1 - 0.01, -T / 2); L(mat.puts, 0.02, o.h, T, dx1 - 0.01, (y0 + y1) / 2, -T / 2);
    oppning(M, { typ: 'f', plan: 0, enhet: k, u0: fx0, v0: bry, b: f.b, h: y1 - bry, sill: f.sill, utanRum: true });
    const KB = 0.06, z0 = D - 0.17, z1 = D - 0.05;
    blk(mat.karm, dx0, y1 - KB, z0, dx1, y1, z1); blk(mat.karm, dx0, y0, z0, dx0 + KB, y1 - KB, z1); blk(mat.karm, dx1 - KB, y0, z0, dx1, y1 - KB, z1);
    blk(mat.bleck, dx0, y0 - 0.03, D - T, dx1, y0 + 0.014, D + 0.03);   // tröskel ute–inne
    if (k === 0) {
      // bladet i gångjärnets koordinater: x = 0 vid gångjärnet, bladet åt −x, z = 0 i bladets utsida (öppnas mot +z)
      const G = rorliga.skjut, ut = (m, g) => rlagg(G, g, m), lw = dd.b - 2 * KB - 0.008, b0 = y0 + 0.02, b1 = y1 - KB - 0.004;
      bage(ut, -lw, 0, b0, b1, -SK.d / 2, 0.075, 0.075, 0.12, 0.075);
      const hx = -lw + 0.04, hy = y0 + 1.05;
      for (const s of [-1, 1]) {
        const zf = s < 0 ? -SK.d : 0;
        rblk(G, mat.krom, hx - 0.014, hy - 0.11, Math.min(zf, zf + s * 0.007), hx + 0.014, hy + 0.08, Math.max(zf, zf + s * 0.007));
        rcyl(G, mat.krom, 0.009, V(hx, hy, zf), V(hx, hy, zf + s * 0.05)); rcyl(G, mat.krom, 0.009, V(hx, hy, zf + s * 0.05), V(hx + 0.12, hy, zf + s * 0.05));
      }
      [b0 + 0.25, b1 - 0.25].forEach(y => rcyl(G, mat.krom, 0.01, V(0.004, y - 0.05, 0.004), V(0.004, y + 0.05, 0.004), 8));
      SK.lw = lw; SK.gx = dx1 - KB - 0.004; SK.mitt = (dx0 + dx1) / 2; SK.fri = lw;
    }
  }

  // Entrédörr mot gatan (världskoordinater: fasaden i z = 0, ut = −z, väggen till z = T).
  // Bladet hänger på gångjärn på höger sida sett utifrån (större x) och går inåt.
  const EN = { z: 0.152, d: 0.06 };
  function entre(o) {
    const xa = W - (o.u0 + o.b), xb = W - o.u0, y0 = o.v0, y1 = o.v0 + o.h, k = o.enhet;
    const KB = 0.07, kz0 = 0.06, kz1 = 0.2;
    blk(mat.karm, xa, y1 - KB, kz0, xb, y1, kz1);
    blk(mat.karm, xa, y0, kz0, xa + KB, y1 - KB, kz1);
    blk(mat.karm, xb - KB, y0, kz0, xb, y1 - KB, kz1);
    // anslag (insida) som bladet stänger mot
    blk(mat.karm, xa + KB, y1 - KB - 0.015, EN.z, xb - KB, y1 - KB, EN.z + 0.025);
    blk(mat.karm, xa + KB, y0 + 0.02, EN.z, xa + KB + 0.015, y1 - KB, EN.z + 0.025);
    blk(mat.bleck, xa - 0.01, y0 - 0.03, -0.06, xb + 0.01, y0 + 0.018, T);    // tröskel
    blk(mat.krom, xa + KB, y0 + 0.018, -0.02, xb - KB, y0 + 0.022, 0.03);     // tröskelskena
    if (k === 0) {
      // bladet i pivåns koordinater: gångjärnslinjen i x = 0, z = 0 (bladets insida); bladet åt −x, ut = −z
      const G = rorliga.dorr, lw = (xb - KB - 0.004) - (xa + KB + 0.004), d = EN.d;
      const bY0 = y0 + 0.022, bY1 = y1 - KB - 0.004, bh = bY1 - bY0;
      const R = (m, a0, b0, a1, b1, z0 = -d, z1 = 0) => rblk(G, m, a0, b0, z0, a1, b1, z1);
      // smal glasruta nära gångjärnssidan, i ett riktigt hål
      const gx1 = -0.17, gx0 = gx1 - 0.15, gy0 = bY0 + 0.28, gy1 = bY1 - 0.28;
      R(mat.dorr, -lw, bY0, gx0, bY1); R(mat.dorr, gx1, bY0, 0, bY1);
      R(mat.dorr, gx0, bY0, gx1, gy0); R(mat.dorr, gx0, gy1, gx1, bY1);
      R(glas, gx0, gy0, gx1, gy1, -d / 2 - 0.004, -d / 2 + 0.004);
      for (const [z0, z1] of [[-d - 0.008, -d + 0.004], [-0.004, 0.008]]) {   // glaslister ute och inne
        R(mat.karm, gx0 - 0.02, gy0 - 0.02, gx1 + 0.02, gy0, z0, z1); R(mat.karm, gx0 - 0.02, gy1, gx1 + 0.02, gy1 + 0.02, z0, z1);
        R(mat.karm, gx0 - 0.02, gy0, gx0, gy1, z0, z1); R(mat.karm, gx1, gy0, gx1 + 0.02, gy1, z0, z1);
      }
      // fräsade spår (liggande) på bladets utsida mellan glasrutan och låskanten
      [0.25, 0.5, 0.75].forEach(f => { const y = bY0 + bh * f; R(mat.bleck, -lw + 0.1, y - 0.004, gx0 - 0.08, y + 0.004, -d - 0.002, -d + 0.003); });
      // trycke ute och inne, rosetter och låscylinder
      const hx = -lw + 0.075, hy = y0 + 1.05;
      for (const s of [-1, 1]) {
        const zf = s < 0 ? -d : 0;
        rcyl(G, mat.krom, 0.026, V(hx, hy, zf), V(hx, hy, zf + s * 0.01), 16);
        rcyl(G, mat.krom, 0.009, V(hx, hy, zf + s * 0.01), V(hx, hy, zf + s * 0.06));
        rcyl(G, mat.krom, 0.009, V(hx, hy, zf + s * 0.06), V(hx + 0.13, hy, zf + s * 0.06));
        rcyl(G, mat.krom, 0.017, V(hx, hy - 0.11, zf), V(hx, hy - 0.11, zf + s * 0.014), 14);
      }
      // gångjärn (syns inifrån)
      [bY0 + 0.25, bY0 + bh / 2, bY1 - 0.25].forEach(y => rcyl(G, mat.krom, 0.011, V(0.004, y - 0.06, 0.006), V(0.004, y + 0.06, 0.006), 10));
      EN.lw = lw; EN.gx = xb - KB - 0.004; EN.xa = xa;
    }
  }

  // öppningar → lokala hål
  const halVatten = [], halVattenTop = [], halGata = [], halGataTop = [];
  for (let k = 0; k < ANTAL; k++) {
    const x0 = k * B;
    OPPNINGAR.vatten.forEach(o => {
      const h = { ...o, enhet: k, u0: x0 + o.u, v0: PLAN[o.plan].golv + o.sill };
      (o.plan < 2 ? halVatten : halVattenTop).push(h);
    });
    OPPNINGAR.gata.forEach(o => {
      const h = { ...o, enhet: k, u0: W - (x0 + o.u + o.b), v0: PLAN[o.plan].golv + o.sill };
      (o.plan < 2 ? halGata : halGataTop).push(h);
    });
  }
  yield;
  // takets geometri
  const TJ = 0.22;                                   // takskivans tjocklek
  const ZT0 = Z3A - TAK.utsprang, ZT1 = Z3B + TAK.utsprang;
  const lut = (TAK.nock - TAK.fot) / (ZT1 - ZT0), vinkel = Math.atan(lut);
  const takOver = z => TAK.nock - (z - ZT0) * lut;   // takets ovansida
  const takUnder = z => takOver(z) - TJ / Math.cos(vinkel);
  const VT = PLAN[2].golv + 0.2;                     // fasadens krön (bröstningen över terrassgolvet)
  const DT = PLAN[2].golv;                           // takterrassens golv
  const V3 = DT - 0.15;                              // takvåningens väggar börjar under däcket

  // vattenfasad och gatufasad (plan 0–1)
  yield* fasad(new THREE.Vector3(0, 0, D), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), [[0, 0], [W, 0], [W, DT], [0, DT]], halVatten);
  yield;
  yield* fasad(new THREE.Vector3(W, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), [[0, 0], [W, 0], [W, DT], [0, DT]], halGata);
  yield;
  // takvåningens väggar
  yield* fasad(new THREE.Vector3(0, 0, Z3B), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), [[0, V3], [W, V3], [W, takUnder(Z3B) + 0.04], [0, takUnder(Z3B) + 0.04]], halVattenTop);
  yield;
  yield* fasad(new THREE.Vector3(W, 0, Z3A), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), [[0, V3], [W, V3], [W, takUnder(Z3A) + 0.04], [0, takUnder(Z3A) + 0.04]], halGataTop);
  // gavlarna ligger i skugga eller släpljus: lite varmare och ljusare ton, så att de ser ut som samma puts som långsidorna
  const putsGavel = { ...mat.puts, uuid: 'fg', farg: '#d2c6b4' };
  // gavlar: lokalt u längs z från gatan (Hus 1) resp. från vattnet (Hus 9)
  const gavelKontur = (fr) => {   // fr(z) → lokalt u
    const p = [[0, 0], [D, 0], [D, DT], [Z3B, DT], [Z3B, takUnder(Z3B) + 0.04], [Z3A, takUnder(Z3A) + 0.04], [Z3A, DT], [0, DT]];
    const q = p.map(([z, y]) => [fr(z), y]);
    return fr(D) < fr(0) ? q.reverse() : q;
  };
  const gavelHal = (k, fr, lista) => lista.map(o => {
    const a = fr(o.u), b2 = fr(o.u + o.b);
    return { ...o, gavel: true, enhet: k, u0: Math.min(a, b2), v0: PLAN[o.plan].golv + o.sill };
  });
  yield;
  yield* fasad(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), gavelKontur(z => z), gavelHal(0, z => z, OPPNINGAR.gavel1 || []), putsGavel);
  yield;
  yield* fasad(new THREE.Vector3(W, 0, D), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), gavelKontur(z => D - z), gavelHal(ANTAL - 1, z => D - z, OPPNINGAR.gavel), { ...putsGavel, uuid: 'fg9', farg: '#c8bfb2' });

  yield;
  // bröstning runt takterrasserna, med plåtavtäckning
  const brost = (x0, z0, x1, z1) => {
    blk(mat.puts, x0, DT, z0, x1, VT, z1);
    blk(mat.bleck, x0 - (x0 === 0 ? 0.03 : 0), VT, z0 - (z0 === 0 ? 0.03 : 0), x1 + (x1 === W ? 0.03 : 0), VT + 0.03, z1 + (z1 === D ? 0.03 : 0));
  };
  brost(0, 0, W, T); brost(0, D - T, W, D);
  brost(0, T, T, Z3A); brost(W - T, T, W, Z3A); brost(0, Z3B, T, D - T); brost(W - T, Z3B, W, D - T);
  // takterrassernas trädäck
  yield; blk(mat.takdack, T, DT - 0.1, T, W - T, DT, Z3A - 0.002);
  yield; blk(mat.takdack, T, DT - 0.1, Z3B + 0.002, W - T, DT, D - T);

  yield;
  // ---------- tak: låg pulpet med falsad plåt, rundad över gavlarna (som i bild05/06) ----------
  // Takskivan slutar i x = KX0 / KX1; därifrån böjer en kvartscirkel (radie RK) ner över gaveln:
  // utsprånget blir RK − 0,2 = 0,4 m utanför gavelns liv och böjen når RK under takets ovansida.
  const RK = 0.6, KX0 = 0.2, KX1 = W - 0.2;
  {
    const len = (ZT1 - ZT0) / Math.cos(vinkel);
    const mid = (ZT0 + ZT1) / 2, yMid = (takOver(mid) + takUnder(mid)) / 2, TJv = TJ / Math.cos(vinkel);
    yield; lada(mat.tak, KX1 - KX0, TJ, len, (KX0 + KX1) / 2, yMid, mid, null, [vinkel, 0, 0]);
    // vattenbräda och hängränna vid takfoten, nockbräda mot gatan (underkant = takskivans underkant)
    const yF = takOver(ZT1), yN = takOver(ZT0);
    yield; blk(mat.takKant, KX0, yF - TJv, ZT1, KX1, yF + 0.01, ZT1 + 0.025);
    yield; blk(mat.takKant, KX0, yN - TJv, ZT0 - 0.025, KX1, yN + 0.01, ZT0);
    const RX0 = KX0 - RK + 0.06, RX1 = KX1 + RK - 0.06;
    const ranna = new THREE.CylinderGeometry(0.07, 0.07, RX1 - RX0, 12, 1, false, 0, Math.PI);
    ranna.rotateZ(Math.PI / 2); ranna.rotateX(-Math.PI / 2); ranna.translate((RX0 + RX1) / 2, yF - TJ + 0.02, ZT1 + 0.1);
    yield; lagg(ranna, mat.takKant);
    // nockplåt över takets höga kant mot gatan (vikt över kanten och ner över nockbrädan) och
    // fotplåt med droppnäsa vid takfoten mot vattnet (som Bygg onlines vindskivor och takfotsplåt)
    yield; blk(mat.takKant, KX0, yN - 0.005, ZT0 - 0.045, KX1, yN + 0.02, ZT0 + 0.16);
    yield; blk(mat.takKant, KX0, yN - 0.09, ZT0 - 0.045, KX1, yN + 0.02, ZT0 - 0.028);
    yield; blk(mat.takKant, KX0, yF - 0.03, ZT1 - 0.12, KX1, yF + 0.012, ZT1 + 0.035);
    yield; blk(mat.takKant, KX0, yF - TJv - 0.04, ZT1 + 0.025, KX1, yF - 0.02, ZT1 + 0.04);

    // böjen: svept kvartscirkel längs takfallet, egna uv i meter längs bågen (falsarna fortsätter runt)
    const N = 14, zA = ZT0 - 0.025, zB = ZT1 + 0.025, Ri = RK - TJv;
    const yt = z => takOver(Math.min(ZT1, Math.max(ZT0, z)));
    function bojd(s) {   // s = −1: Hus 1 (böjen åt −x), +1: Hus 9
      const xE = s < 0 ? KX0 : KX1;
      const P = (r, a, z) => [xE + s * r * Math.sin(a), yt(z) - RK + r * Math.cos(a), z];
      const yta = { pos: [], nor: [], uv: [] }, kant = { pos: [], nor: [], uv: [] };
      // triangel med lindning efter önskad normal n
      const tri = (o, A, B2, C, n, uvs) => {
        const e1 = [B2[0] - A[0], B2[1] - A[1], B2[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        let v = [A, B2, C], u = uvs || [[0, 0], [0, 0], [0, 0]], nn = n;
        if (g[0] * n[0][0] + g[1] * n[0][1] + g[2] * n[0][2] < 0) { v = [A, C, B2]; u = [u[0], u[2], u[1]]; nn = [n[0], n[2], n[1]]; }
        v.forEach((p, i) => { o.pos.push(...p); o.nor.push(...nn[i]); o.uv.push(...u[i]); });
      };
      const quad = (o, a, b2, c, d, n, uv) => { tri(o, a, b2, c, [n[0], n[1], n[2]], uv && [uv[0], uv[1], uv[2]]); tri(o, a, c, d, [n[0], n[2], n[3]], uv && [uv[0], uv[2], uv[3]]); };
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI / 2, a1 = ((i + 1) / N) * Math.PI / 2;
        const nU = a => [s * Math.sin(a), Math.cos(a), 0], nI = a => [-s * Math.sin(a), -Math.cos(a), 0];
        // utsida (falsad plåt) och undersida
        quad(yta, P(RK, a0, zA), P(RK, a1, zA), P(RK, a1, zB), P(RK, a0, zB), [nU(a0), nU(a1), nU(a1), nU(a0)],
          [[xE + s * RK * a0, zA], [xE + s * RK * a1, zA], [xE + s * RK * a1, zB], [xE + s * RK * a0, zB]]);
        quad(yta, P(Ri, a0, zA), P(Ri, a1, zA), P(Ri, a1, zB), P(Ri, a0, zB), [nI(a0), nI(a1), nI(a1), nI(a0)],
          [[xE + s * Ri * a0, zA], [xE + s * Ri * a1, zA], [xE + s * Ri * a1, zB], [xE + s * Ri * a0, zB]]);
        // ändarna (bröstplåt mot vattnet resp. gatan) i mörk plåt, som vattenbrädan
        quad(kant, P(Ri, a0, zB), P(Ri, a1, zB), P(RK, a1, zB), P(RK, a0, zB), [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]]);
        quad(kant, P(Ri, a0, zA), P(Ri, a1, zA), P(RK, a1, zA), P(RK, a0, zA), [[0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]]);
      }
      // böjens nederkant: en smal mörk droppkant (lodrät ände av kvartscirkeln)
      const a = Math.PI / 2, nd = [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]];
      quad(kant, P(Ri, a, zA), P(RK, a, zA), P(RK, a, zB), P(Ri, a, zB), nd);
      const ut = (o, m) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
        g.userData.egenUv = true; lagg(g, m);
      };
      ut(yta, mat.takBage); ut(kant, mat.takBageKant);
    }
    bojd(-1); bojd(1);
  }

  yield;
  // ---------- stuprör: från hängrännan ner längs takvåningens vattenvägg till terrassen ----------
  {
    const yG = takOver(ZT1) - TJ - 0.06, zG = ZT1 + 0.1, zV = Z3B + 0.065, R = 0.045;
    const ror = (a, b2, r = R, m = mat.takKant) => {
      const d = b2.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 9);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPP, d.normalize())); g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2); lagg(g, m);
    };
    yield; for (let k = 0; k < ANTAL; k++) {
      const x = k * B + 0.42, V3v = (y, z) => new THREE.Vector3(x, y, z);
      ror(V3v(yG + 0.06, zG), V3v(yG - 0.12, zG));                  // utkastare
      ror(V3v(yG - 0.12, zG), V3v(yG - 0.42, zV));                  // böj in mot väggen
      ror(V3v(yG - 0.42, zV), V3v(DT + 0.16, zV));                  // lodrätt
      ror(V3v(DT + 0.16, zV), V3v(DT + 0.03, zV + 0.14));           // utkastare mot däcket
      [DT + 0.5, (DT + yG) / 2].forEach(y => { ror(V3v(y - 0.02, zV), V3v(y + 0.02, zV), R + 0.008); lada(mat.takKant, 0.02, 0.03, 0.06, x, y, Z3B + 0.03); });
    }
  }

  yield;
  // ---------- terrassernas avvattning: spygatt genom bröstningen, rännkupa och stuprör ner till marken ----------
  // på gatusidan och vattensidan, vid lägenhetsgränsen (inte där skärmar, häckar eller bilplatser står)
  {
    const R = 0.045;
    const ror = (a, b2, r = R) => {
      const d = b2.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 9);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPP, d.normalize())); g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2); lagg(g, mat.takKant);
    };
    yield; for (let k = 0; k < ANTAL; k++) for (const [zv, s] of [[-0.07, -1], [D + 0.07, 1]]) {
      const x = k * B + (s < 0 ? 5.38 : 0.3), zf = s < 0 ? 0 : D, yTop = DT - 0.05;
      blk(mat.takKant, x - 0.06, DT + 0.02, zf + s * -0.02, x + 0.06, DT + 0.08, zf + s * 0.09);              // spygatt
      blk(mat.takKant, x - 0.1, yTop - 0.22, zf + s * 0.005, x + 0.1, yTop, zf + s * 0.15);                  // rännkupa
      ror(new THREE.Vector3(x, yTop - 0.22, zv), new THREE.Vector3(x, 0.22, zv));
      ror(new THREE.Vector3(x, 0.22, zv), new THREE.Vector3(x, 0.06, zv + s * 0.14));                        // utkastare
      for (const y of [1.2, 3.0, 4.6]) blk(mat.takKant, x - 0.055, y - 0.015, zf + s * 0.002, x + 0.055, y + 0.015, zf + s * 0.12);   // svep
    }
  }

  yield;
  // ---------- glasräcken på takterrasserna ----------
  function racke(x0, z0, x1, z1, y0) {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const top = DT + RACKE;
    lada(rackeGlas, len - 0.02, top - y0 - 0.06, 0.012, cx, (y0 + top - 0.04) / 2, cz, null, [0, ry, 0]);
    lada(mat.racke, len, 0.035, 0.06, cx, top - 0.0175, cz, null, [0, ry, 0]);          // överliggare
    lada(mat.bleck, len, 0.05, 0.05, cx, y0 + 0.025, cz, null, [0, ry, 0]);              // glasprofil nertill
    // tunna liggande linjer i glaset, som i renderingarna
    for (let i = 1; i <= 4; i++) lada(mat.racke, len - 0.04, 0.012, 0.02, cx, y0 + (top - y0) * i / 5.2, cz, null, [0, ry, 0]);
  }
  yield; for (let k = 0; k < ANTAL; k++) {
    const a = k * B + 0.05, b2 = (k + 1) * B - 0.05;
    racke(a, T / 2, b2, T / 2, VT + 0.03);
    racke(a, D - T / 2, b2, D - T / 2, VT + 0.03);
  }
  for (let k = 0; k <= ANTAL; k++) {
    const x = k === 0 ? T / 2 : k === ANTAL ? W - T / 2 : k * B, y0 = k === 0 || k === ANTAL ? VT + 0.03 : DT;
    racke(x, T + 0.02, x, Z3A - 0.05, y0);
    racke(x, Z3B + 0.05, x, D - T - 0.02, y0);
  }

  yield;
  // ---------- markiser (tunna skärmtak) över glaspartierna ----------
  const sk = OPPNINGAR.vatten.find(o => o.typ === 'sk');
  // som i ref-terrass: grå skärmtak med falsad plåt (samma som taket), lätt fall utåt,
  // mörk plåtkant runt om och två infällda spotlights under
  const MF = 0.16;   // fallet (rad)
  yield; for (let k = 0; k < ANTAL; k++) {
    const cx = k * B + sk.u + sk.b / 2, M = UTE.markis, L = M.djup / Math.cos(MF);
    const cz = D + M.djup / 2, cy = M.y - Math.tan(MF) * M.djup / 2;
    yield; lada(mat.skarmtak, M.b, 0.07, L, cx, cy, cz, null, [MF, 0, 0]);                              // skivan
    for (let i = 0, n = Math.round(M.b / 0.42); i <= n; i++) sidor(lada(mat.skarmtak, 0.016, 0.028, L - 0.03, cx - M.b / 2 + 0.02 + (M.b - 0.04) * i / n, cy + 0.049, cz, null, [MF, 0, 0]), 'xXY');   // ståndfalsar
    yield; lada(mat.takKant, M.b + 0.03, 0.11, 0.025, cx, cy - Math.tan(MF) * L / 2 - 0.01, D + M.djup + 0.012, null, [0, 0, 0]);   // framkant
    // ljus trä-/mässingsfärgad list överst i framkanten och på sidorna, mörk undersida (bild09)
    yield; lada(mat.markisKant, M.b + 0.05, 0.05, 0.02, cx, cy - Math.tan(MF) * L / 2 + 0.025, D + M.djup + 0.03);
    [-1, 1].forEach(s2 => lada(mat.markisKant, 0.012, 0.05, L, cx + s2 * (M.b / 2 + 0.02), cy + 0.025, cz, null, [MF, 0, 0]));
    yield; lada(mat.markisUnder, M.b - 0.02, 0.012, L - 0.02, cx, cy - 0.044, cz, null, [MF, 0, 0]);
    [-1, 1].forEach(s2 => lada(mat.takKant, 0.015, 0.11, L, cx + s2 * (M.b / 2 + 0.008), cy - 0.01, cz, null, [MF, 0, 0]));   // sidokanter
    yield; blk(mat.takKant, cx - M.b / 2, M.y - 0.04, D, cx + M.b / 2, M.y + 0.08, D + 0.05);           // vägganslutning
    [-1, 1].forEach(s2 => {
      const zz = D + M.djup * 0.5, yy = M.y - Math.tan(MF) * M.djup * 0.5 - 0.04;
      const g = new THREE.CylinderGeometry(0.04, 0.04, 0.012, 14); g.rotateX(MF); g.translate(cx + s2 * M.b * 0.25, yy - 0.014, zz); lagg(g, mat.lykta);
    });
  }

  yield;
  // ---------- markplan vid vattnet (som ref-terrass.webp) ----------
  // däck D..ZDK, ljus plattgång med planteringar ZDK..ZP (däckets nivå), trappor ner till en
  // strandpromenad i trä ZP..ZK1 (kajens nivå) med träkant ner i vattnet.
  const ZK0 = UTE.kaj.z0, ZK1 = UTE.kaj.z1, ZDK = D + 2.6, ZP = D + 4.3;
  const XU0 = -24, XU1 = W + 24;
  yield; blk(mat.betong, 0, KAJ_Y, D, W, DACK_Y - 0.05, ZP);                    // terrassens bas (mur mot promenaden)
  yield; blk(mat.dack, 0, DACK_Y - 0.05, D, W, DACK_Y, ZDK);                    // trädäck
  yield; blk(mat.sten, 0, DACK_Y - 0.05, ZDK, W, DACK_Y, ZP);                   // plattgång
  yield; blk(mat.trapp, -0.02, DACK_Y - 0.06, ZP - 0.06, W + 0.02, DACK_Y + 0.01, ZP + 0.03);   // kantsten
  yield; blk(mat.betong, XU0, KAJ_Y - 1.2, ZP, XU1, KAJ_Y - 0.07, ZK1);          // promenadens stomme
  // strandpromenaden: plankor längs raden (uv vänds så att brädorna löper i x)
  yield; blk(mat.promenad, XU0, KAJ_Y - 0.07, ZP, XU1, KAJ_Y, ZK1).userData.bytUv = true;
  // träkant ner i vattnet, med hammarband
  yield; blk(mat.kajTra, XU0, UTE.kaj.vattenYta - 0.9, ZK1, XU1, KAJ_Y - 0.02, ZK1 + 0.08);
  yield; blk(mat.kajTra, XU0, KAJ_Y - 0.06, ZK1 - 0.02, XU1, KAJ_Y + 0.02, ZK1 + 0.1).userData.bytUv = true;
  // kajens ändar: träkanten går runt hörnet och hela gaveln (ingen bar betong mot stranden), med hammarband överst
  [[XU0 - 0.08, XU0], [XU1, XU1 + 0.08]].forEach(([xa, xb]) => {
    blk(mat.kajTra, xa, UTE.kaj.vattenYta - 0.9, ZP - 0.02, xb, KAJ_Y - 0.02, ZK1 + 0.08);
    blk(mat.kajTra, Math.min(xa, xb) - 0.02, KAJ_Y - 0.06, ZP - 0.04, Math.max(xa, xb) + 0.02, KAJ_Y + 0.02, ZK1 + 0.1);
  });
  // trappor ner till kajen: vid gräns 1, 3, 5, 7 och vid Hus 9:s högra kant
  const trappX = [1, 3, 5, 7].map(k => k * B).concat([W - 1.6]);
  const TB = 3.0;
  trappX.forEach(cx => {
    // fyra låga steg i ljus sten (0,11 m) ner till promenaden, med en liten näsa på varje steg
    for (let i = 0; i < 3; i++) {
      const y = DACK_Y - 0.1125 * (i + 1), z = ZP + 0.36 * (i + 1);
      blk(mat.trapp, cx - TB / 2, KAJ_Y, ZP, cx + TB / 2, y - 0.04, z - 0.02); blk(mat.trapp, cx - TB / 2, y - 0.04, ZP, cx + TB / 2, y, z);
    }
    // vangar
    [-1, 1].forEach(s => blk(mat.trapp, cx + s * (TB / 2 + 0.09) - 0.09, KAJ_Y, ZP, cx + s * (TB / 2 + 0.09) + 0.09, DACK_Y + 0.02, ZP + 1.08));
  });
  // lyktstolpar: var annan gräns (0, 2, 4, 6, 8) och vid radens högra ände
  const lyktX = [0, 2, 4, 6, 8].map(k => k * B + (k === 0 ? 0.35 : 0)).concat([W - 0.35]);
  // planteringar längs stenkanten, mellan trappor, lyktor och skärmar
  const hinder = [];
  trappX.forEach(x => hinder.push([x - TB / 2 - 0.25, x + TB / 2 + 0.25]));
  lyktX.forEach(x => hinder.push([x - 0.3, x + 0.3]));
  for (let k = 0; k <= ANTAL; k++) hinder.push([k * B - 0.1, k * B + 0.1]);
  hinder.sort((a, b2) => a[0] - b2[0]);
  const fria = []; let cur = 0.1;
  hinder.forEach(([a, b2]) => { if (a - cur > 1.0) fria.push([cur, a]); cur = Math.max(cur, b2); });
  if (W - 0.1 - cur > 1.0) fria.push([cur, W - 0.1]);

  yield;
  // ---------- planteringslådorna: gjuten betong, frodigt planterade (växterna instansas längre ner) ----------
  const BADDAR = [];
  function plantering(x0, x1, z0, z1, y0, hk = 0.5) {
    blk(mat.kruka, x0, y0, z0, x1, y0 + hk - 0.05, z1);
    blk(mat.krukKant, x0 - 0.015, y0 + hk - 0.05, z0 - 0.015, x1 + 0.015, y0 + hk, z0 + 0.07);
    blk(mat.krukKant, x0 - 0.015, y0 + hk - 0.05, z1 - 0.07, x1 + 0.015, y0 + hk, z1 + 0.015);
    blk(mat.krukKant, x0 - 0.015, y0 + hk - 0.05, z0 + 0.07, x0 + 0.07, y0 + hk, z1 - 0.07);
    blk(mat.krukKant, x1 - 0.07, y0 + hk - 0.05, z0 + 0.07, x1 + 0.015, y0 + hk, z1 - 0.07);
    blk(mat.marktack, x0 + 0.07, y0 + hk - 0.06, z0 + 0.07, x1 - 0.07, y0 + hk - 0.02, z1 - 0.07);
    BADDAR.push([x0, x1, z0, z1, y0 + hk - 0.03]);
  }
  fria.forEach(([a, b2]) => plantering(a + 0.05, b2 - 0.05, ZDK + 0.1, ZDK + 1.3, DACK_Y, 0.5));

  yield;
  // ---------- lyktstolpar ----------
  function lyktstolpe(x, y, z) {
    POLER.push([x, y, z, 3.2, 1]);
    const C = (rt, rb, h, yy, m, seg = 12) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y + yy + h / 2, z); lagg(g, m); };
    C(0.16, 0.19, 0.12, 0, mat.stolpe); C(0.1, 0.15, 0.45, 0.12, mat.stolpe); C(0.07, 0.1, 0.08, 0.57, mat.stolpe);
    C(0.045, 0.06, 2.6, 0.65, mat.stolpe); C(0.07, 0.07, 0.05, 1.5, mat.stolpe); C(0.08, 0.05, 0.2, 3.25, mat.stolpe);
    C(0.09, 0.09, 0.04, 3.45, mat.stolpe, 6);
    C(0.2, 0.12, 0.48, 3.49, mat.lykta, 6);          // lyktglaset (lyser på natten)
    C(0.11, 0.11, 0.03, 3.48, mat.stolpe, 6);
    // lyktans spröjsar
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI * 2, rm = 0.16;
      const g = new THREE.BoxGeometry(0.018, 0.5, 0.018); g.rotateZ(0); g.translate(Math.cos(a) * rm, 0, -Math.sin(a) * rm);
      // luta utåt
      const m = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), 0.166);
      g.applyMatrix4(m); g.translate(x, y + 3.73, z); lagg(g, mat.stolpe);
    }
    C(0.0, 0.27, 0.2, 3.97, mat.stolpe, 6); C(0.24, 0.24, 0.03, 3.96, mat.stolpe, 6);
    C(0.012, 0.03, 0.16, 4.17, mat.stolpe, 6);
    const kn = new THREE.SphereGeometry(0.035, 8, 6); kn.translate(x, y + 4.36, z); lagg(kn, mat.stolpe);
  }
  lyktX.forEach(x => lyktstolpe(x, DACK_Y, ZP - 0.4));

  yield;
  // ---------- uteplatsernas skärmar: rödbruna LIGGANDE ribbor på var sin sida om stolparna, till vänster om varje
  // uteplats (bild01, 06, 09); ingen skärm vid radens högra ände ----------
  const S = UTE.skarm;
  yield; for (let k = 0; k < ANTAL; k++) {
    const x = k === 0 ? 0.08 : k * B, z0 = D + 0.02, z1 = D + S.djup, y0 = DACK_Y, y1 = DACK_Y + S.h;
    for (const z of [z0 + 0.05, (z0 + z1) / 2, z1 - 0.16]) blk(mat.skarm, x - 0.022, y0, z, x + 0.022, y1 - 0.04, z + 0.06);
    const n = 24, dy = (S.h - 0.06) / n;
    for (let i = 0; i < n; i++) { const s2 = i % 2 ? 1 : -1, y = y0 + 0.05 + i * dy; blk(mat.skarm, x + s2 * 0.036 - 0.014, y, z0 + (i % 2) * 0.03, x + s2 * 0.036 + 0.014, y + 0.082, z1 - (i % 2 ? 0 : 0.05)); }
  }

  yield;
  // ---------- lösa möbler, krukor, cyklar m.m.: ett hörnfärgat nät per sort, instansat över raden ----------
  // Hörnfärgens alfa säger hur mycket av ytan som är textil/lack: den delen får instansens egen färg (som bilarnas lack).
  const SORT = new Map(), UTSATT = new Map();
  {
    let acc = null;
    const in_ = (g, farg, a = 0, m = null) => {
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      if (m) g.applyMatrix4(m);
      if (g.hasAttribute('uv')) g.deleteAttribute('uv');
      g.clearGroups();
      const n = g.attributes.position.count, c = g.userData.c = new Uint8Array(n * 4), h = parseInt(farg.slice(1), 16);
      for (let i = 0; i < n; i++) { c[i * 4] = h >> 16; c[i * 4 + 1] = h >> 8 & 255; c[i * 4 + 2] = h & 255; c[i * 4 + 3] = a * 255; }
      acc.push(g); return g;
    };
    const TR = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
    const L = (f, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, a = 0) => in_(new THREE.BoxGeometry(w, h, d), f, a, TR(x, y, z, rx, ry, rz));
    const Cy = (f, rt, rb, h, x, y, z, seg = 8, rx = 0, rz = 0, a = 0) => in_(new THREE.CylinderGeometry(rt, rb, h, seg), f, a, TR(x, y, z, rx, 0, rz));
    const Ror = (f, r, p, q, seg = 6, a = 0) => {
      const A = new THREE.Vector3(...p), Q = new THREE.Vector3(...q), d = Q.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, r < 0.03);
      return in_(g, f, a, new THREE.Matrix4().compose(A.add(Q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UPP, d.normalize()), new THREE.Vector3(1, 1, 1)));
    };
    // mjuk dyna: en låda vars kanter rundas och vars mitt buktar (alltid textilfärgad)
    const Dyna = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
      let g = new THREE.BoxGeometry(2, 2, 2, 4, 2, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = Math.sqrt(1 - Y * Y * 0.14);
        const rr = (t, q) => t * (1 - 0.06 * q * q), bukt = 1 + 0.12 * (1 - X * X) * (1 - Z * Z) - 0.22 * Math.max(X ** 4, Z ** 4);
        p.setXYZ(i, rr(X, Z) * k * w / 2, Y * bukt * h / 2, rr(Z, X) * k * d / 2);
      }
      g.computeVertexNormals(); return in_(g, '#ffffff', 1, TR(x, y, z, rx, ry, rz));
    };
    const sort = (namn, fn) => { acc = []; fn(); SORT.set(namn, nivaer(slaIhop(acc.map(g => falt(g, { farg: '#ffffff', yta: [0.78, 0, 0, 0] }))))); acc = null; };
    const MORK = '#34373a', TEAK = '#b98a5c', TEAK2 = '#a77a4e', VIT = '#e9e6df';

    yield; sort('matbord', () => {
      L(VIT, 1.8, 0.035, 0.8, 0, 0.7425, 0); L(MORK, 1.64, 0.04, 0.05, 0, 0.7, -0.3); L(MORK, 1.64, 0.04, 0.05, 0, 0.7, 0.3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L(TEAK, 0.05, 0.72, 0.05, sx * 0.8, 0.36, sz * 0.31, 0, 0, sx * 0.05);
      Cy('#dcd6ca', 0.05, 0.035, 0.16, 0.15, 0.84, 0, 10);
      for (let i = 0; i < 5; i++) { const a = i * 1.26, h = 1.06 + (i % 2) * 0.05; Ror('#6f8a52', 0.004, [0.15, 0.88, 0], [0.15 + Math.cos(a) * 0.09, h, Math.sin(a) * 0.09], 3); in_(new THREE.IcosahedronGeometry(0.032, 0), i % 2 ? '#e7d9c6' : '#c98a78', 0, TR(0.15 + Math.cos(a) * 0.095, h + 0.01, Math.sin(a) * 0.095)); }
    });
    yield; sort('stol', () => {   // skalstol i mörkgrått med dyna (bild05, 06, 09)
      const g = new THREE.CylinderGeometry(0.25, 0.215, 0.34, 14, 2, true, Math.PI * 0.56, Math.PI * 0.88), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.17, a = Math.atan2(p.getX(i), -p.getZ(i)); p.setY(i, y * (1 - 0.32 * Math.abs(a) / 1.4) + 0.455); p.setZ(i, p.getZ(i) - y * 0.12); }
      g.computeVertexNormals(); in_(g, '#54585c');
      Cy('#4b4f53', 0.235, 0.2, 0.05, 0, 0.445, 0, 14);
      in_(new THREE.CylinderGeometry(0.19, 0.2, 0.03, 14), '#ffffff', 1, TR(0, 0.485, 0.01));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) Ror('#2b2d30', 0.013, [sx * 0.14, 0.43, sz * 0.13], [sx * 0.2, 0, sz * 0.19], 5);
    });
    yield; sort('cafebord', () => { Cy(VIT, 0.33, 0.33, 0.025, 0, 0.72, 0, 28); Cy(MORK, 0.022, 0.022, 0.69, 0, 0.36, 0, 10); Cy(MORK, 0.2, 0.22, 0.025, 0, 0.0125, 0, 22); Cy('#d9d2c4', 0.04, 0.032, 0.08, 0.1, 0.772, 0.05, 12); });
    const sits = (w, n) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L(TEAK2, 0.05, 0.24, 0.05, sx * (w / 2 - 0.03), 0.12, sz * 0.36);
      L(TEAK, w, 0.06, 0.78, 0, 0.235, 0);
      for (const sx of [-1, 1]) { L(TEAK, 0.06, 0.035, 0.78, sx * (w / 2 - 0.03), 0.56, 0); for (const sz of [-1, 1]) L(TEAK2, 0.05, 0.3, 0.05, sx * (w / 2 - 0.03), 0.4, sz * 0.36); }
      for (let i = 0; i < 4; i++) L(TEAK, w - 0.06, 0.06, 0.02, 0, 0.33 + i * 0.1, -0.385 - i * 0.004);
      const cw = (w - 0.14) / n;
      for (let i = 0; i < n; i++) { const x = -(w - 0.14) / 2 + cw * (i + 0.5); Dyna(cw - 0.01, 0.15, 0.68, x, 0.34, 0.03); Dyna(cw - 0.03, 0.4, 0.16, x, 0.585, -0.255, -0.2); }
    };
    yield; sort('soffa', () => sits(1.8, 2)); sort('fatolj', () => sits(0.78, 1));
    yield; sort('soffbord', () => {
      for (let i = 0; i < 5; i++) L(TEAK, 0.9, 0.025, 0.1, 0, 0.345, -0.22 + i * 0.11);
      for (const sx of [-1, 1]) { L(TEAK2, 0.05, 0.04, 0.5, sx * 0.4, 0.315, 0); for (const sz of [-1, 1]) L(TEAK2, 0.05, 0.3, 0.05, sx * 0.4, 0.15, sz * 0.22); }
      Cy('#ded7c9', 0.12, 0.08, 0.05, 0.15, 0.382, 0.02, 16);
    });
    yield; sort('solsang', () => {   // ryggen mot huset (−z), fötterna mot vattnet
      for (const s of [-1, 1]) { L(TEAK2, 0.04, 0.06, 1.9, s * 0.32, 0.27, 0); for (const z of [-0.8, 0.82]) L(TEAK2, 0.05, 0.26, 0.05, s * 0.3, 0.13, z); L(TEAK2, 0.03, 0.3, 0.03, s * 0.3, 0.4, -0.78); }
      for (let i = 0; i < 12; i++) L(TEAK, 0.6, 0.018, 0.085, 0, 0.3, -0.2 + i * 0.1);
      L(TEAK, 0.6, 0.02, 0.72, 0, 0.47, -0.55, 0.52); Dyna(0.6, 0.09, 1.2, 0, 0.352, 0.34); Dyna(0.6, 0.09, 0.74, 0, 0.525, -0.53, 0.52); Dyna(0.42, 0.1, 0.2, 0, 0.7, -0.74, 0.52);
    });
    yield; sort('parasoll', () => {
      Cy('#8d8980', 0.24, 0.26, 0.07, 0, 0.035, 0, 20); Cy(TEAK, 0.022, 0.022, 2.2, 0, 1.15, 0, 10); Cy(TEAK2, 0.03, 0.03, 0.04, 0, 2.3, 0, 10);
      in_(new THREE.ConeGeometry(1.12, 0.36, 8, 1, true), '#ffffff', 1, TR(0, 2.1, 0)); in_(new THREE.CylinderGeometry(1.12, 1.12, 0.1, 8, 1, true), '#ffffff', 1, TR(0, 1.875, 0));
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; Ror(TEAK2, 0.008, [0, 2.26, 0], [Math.sin(a) * 1.1, 1.925, Math.cos(a) * 1.1], 4); }
    });
    yield; sort('matta', () => { for (let i = 0; i < 12; i++) in_(new THREE.BoxGeometry(2.3 / 12, 0.012, 1.6), '#ece4d4', i % 2 ? 0.55 : 0.32, TR(-1.15 + 2.3 / 12 * (i + 0.5), 0.007, 0)); });
    const Kruka = (f, r, h) => in_(new THREE.LatheGeometry([[0, 0], [r * 0.72, 0], [r * 0.94, h * 0.55], [r, h], [r * 0.88, h], [r * 0.86, h * 0.9], [0, h * 0.9]].map(q => new THREE.Vector2(q[0], q[1])), 18), f);
    const Jord = (r, y) => Cy('#3d3026', r, r, 0.01, 0, y, 0, 14);
    yield; sort('olivtrad', () => { Kruka('#b7b0a4', 0.22, 0.42); Jord(0.185, 0.385); Ror('#7b6a57', 0.022, [0, 0.36, 0], [0.02, 1.0, 0.01], 7); Ror('#7b6a57', 0.012, [0.02, 0.95, 0.01], [0.13, 1.3, 0.06], 5); Ror('#7b6a57', 0.012, [0.02, 0.95, 0.01], [-0.12, 1.3, -0.08], 5); });
    yield; sort('lavendel', () => { Kruka('#a9785c', 0.17, 0.3); Jord(0.14, 0.275); });
    yield; sort('ortlada', () => { for (let i = 0; i < 4; i++) { const y = 0.06 + i * 0.1; for (const s of [-1, 1]) { L(TEAK, 0.95, 0.092, 0.02, 0, y, s * 0.18); L(TEAK, 0.02, 0.092, 0.36, s * 0.465, y, 0); } } L('#3d3026', 0.9, 0.02, 0.34, 0, 0.37, 0); });
    yield; sort('lykta', () => {
      L(MORK, 0.2, 0.02, 0.2, 0, 0.01, 0); L(MORK, 0.2, 0.02, 0.2, 0, 0.36, 0); in_(new THREE.ConeGeometry(0.13, 0.07, 4), MORK, 0, TR(0, 0.405, 0, 0, Math.PI / 4));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) L(MORK, 0.016, 0.34, 0.016, sx * 0.09, 0.185, sz * 0.09);
      Cy('#efe7d6', 0.04, 0.04, 0.16, 0, 0.1, 0, 10); in_(new THREE.TorusGeometry(0.05, 0.005, 4, 14), MORK, 0, TR(0, 0.47, 0));
    });
    yield; sort('pall', () => { Cy(TEAK, 0.2, 0.2, 0.03, 0, 0.43, 0, 22); for (let i = 0; i < 3; i++) { const a = i * 2.094; Ror(TEAK2, 0.014, [Math.sin(a) * 0.1, 0.42, Math.cos(a) * 0.1], [Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17]); } Cy('#d9d2c4', 0.036, 0.03, 0.08, 0.05, 0.485, 0.03, 12); });
    yield; sort('bank', () => { for (let i = 0; i < 4; i++) L(TEAK, 1.25, 0.025, 0.09, 0, 0.44, -0.14 + i * 0.1); for (const s of [-1, 1]) { L(MORK, 0.04, 0.43, 0.04, s * 0.54, 0.215, -0.14); L(MORK, 0.04, 0.43, 0.04, s * 0.54, 0.215, 0.16); L(MORK, 0.04, 0.03, 0.36, s * 0.54, 0.415, 0.01); } });

    // ---- cyklar: framåt är +z ----
    const LA = '#ffffff', STAL = '#b9bcc0';
    const hjul = (z, r) => {
      in_(new THREE.TorusGeometry(r - 0.014, 0.017, 5, 28), '#1d1e20', 0, TR(0, r, z, 0, Math.PI / 2)); in_(new THREE.TorusGeometry(r - 0.036, 0.008, 3, 28), '#c5c8cb', 0, TR(0, r, z, 0, Math.PI / 2));
      Cy(STAL, 0.02, 0.02, 0.1, 0, r, z, 8, 0, Math.PI / 2);
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; Ror('#c5c8cb', 0.0018, [0, r, z], [0, r + Math.cos(a) * (r - 0.04), z + Math.sin(a) * (r - 0.04)], 3); }
    };
    const R0 = 0.35;
    const bakdel = () => {
      hjul(-0.52, R0); const vev = [0, 0.29, -0.08], sad = [0, 0.84, -0.26];
      Ror(LA, 0.017, vev, sad, 8, 1);
      for (const s of [-1, 1]) { Ror(LA, 0.009, [s * 0.045, R0, -0.52], [s * 0.03, 0.29, -0.1], 6, 1); Ror(LA, 0.008, [s * 0.045, R0, -0.52], [s * 0.02, 0.76, -0.24], 6, 1); Ror('#33363a', 0.006, [s * 0.06, R0, -0.52], [s * 0.06, 0.74, -0.62], 4); }
      Ror(STAL, 0.013, sad, [0, 0.95, -0.29], 8); L('#2a2320', 0.15, 0.05, 0.25, 0, 0.975, -0.3); L('#2a2320', 0.06, 0.04, 0.12, 0, 0.972, -0.13);
      Cy('#aeb1b5', 0.09, 0.09, 0.012, 0.05, 0.29, -0.08, 18, 0, Math.PI / 2); Ror('#8f9296', 0.009, [0.07, 0.29, -0.08], [0.09, 0.15, 0.02]); Ror('#8f9296', 0.009, [-0.05, 0.29, -0.08], [-0.09, 0.43, -0.18]);
      L('#222222', 0.09, 0.02, 0.06, 0.13, 0.15, 0.02); L('#222222', 0.09, 0.02, 0.06, -0.13, 0.43, -0.18);
      L('#33363a', 0.14, 0.012, 0.36, 0, 0.745, -0.58);   // pakethållare
      in_(new THREE.TorusGeometry(R0 + 0.025, 0.016, 4, 16, Math.PI * 0.9), LA, 1, TR(0, R0, -0.52, 0, Math.PI / 2, 0));
    };
    yield; sort('cykel', () => {
      bakdel(); hjul(0.56, R0);
      const ht = [0, 0.9, 0.34], hb = [0, 0.72, 0.4];
      Ror(LA, 0.019, hb, ht, 8, 1); Ror(LA, 0.018, [0, 0.29, -0.08], hb, 8, 1); Ror(LA, 0.015, [0, 0.55, -0.165], [0, 0.82, 0.37], 8, 1);
      for (const s of [-1, 1]) Ror(LA, 0.01, [s * 0.05, 0.7, 0.41], [s * 0.05, R0, 0.56], 6, 1);
      in_(new THREE.TorusGeometry(R0 + 0.025, 0.016, 4, 14, Math.PI * 0.6), LA, 1, TR(0, R0, 0.56, 0, Math.PI / 2, 0).multiply(new THREE.Matrix4().makeRotationZ(1.0)));
      Ror(STAL, 0.011, ht, [0, 1.04, 0.31]); Ror(STAL, 0.011, [-0.16, 1.05, 0.33], [0.16, 1.05, 0.33]);
      for (const s of [-1, 1]) { Ror(STAL, 0.011, [s * 0.16, 1.05, 0.33], [s * 0.29, 1.03, 0.16]); Ror('#3a2a20', 0.016, [s * 0.27, 1.033, 0.19], [s * 0.305, 1.027, 0.08]); }
      for (let i = 0; i < 4; i++) { const y = 0.78 + i * 0.06; L(TEAK2, 0.36, 0.035, 0.012, 0, y, 0.45); L(TEAK2, 0.36, 0.035, 0.012, 0, y, 0.7); for (const s of [-1, 1]) L(TEAK2, 0.012, 0.035, 0.26, s * 0.18, y, 0.575); }
      L('#8d6540', 0.35, 0.012, 0.25, 0, 0.765, 0.575);   // korgens botten
      Ror('#8f9296', 0.008, [-0.04, 0.29, -0.12], [-0.17, 0.005, -0.2], 5);
    });
    yield; sort('ladcykel', () => {   // lådcykel av lång modell: trälåda mellan styret och det lilla framhjulet
      bakdel(); hjul(1.45, 0.26);
      Ror(LA, 0.022, [0, 0.29, -0.08], [0, 0.26, 1.12], 8, 1); Ror(LA, 0.018, [0, 0.55, -0.165], [0, 0.72, 0.3], 8, 1); Ror(LA, 0.02, [0, 0.27, 0.22], [0, 0.95, 0.33], 8, 1); Ror(LA, 0.02, [0, 0.26, 1.12], [0, 0.6, 1.3], 8, 1);
      for (const s of [-1, 1]) { Ror(LA, 0.01, [0, 0.6, 1.3], [s * 0.05, 0.26, 1.45], 6, 1); Ror('#3a2a20', 0.016, [s * 0.31, 1.11, 0.22], [s * 0.31, 1.1, 0.1]); L(TEAK, 0.02, 0.4, 0.74, s * 0.3, 0.52, 0.76, 0, 0, -s * 0.1); Ror('#33363a', 0.012, [s * 0.2, 0.3, 0.62], [s * 0.26, 0.01, 0.56], 5); }
      Ror(STAL, 0.012, [0, 0.95, 0.33], [0, 1.1, 0.28]); Ror(STAL, 0.011, [-0.3, 1.11, 0.22], [0.3, 1.11, 0.22]); Ror(STAL, 0.011, [0, 1.1, 0.28], [0, 1.11, 0.22]);
      L(TEAK, 0.6, 0.4, 0.02, 0, 0.52, 0.4, -0.06); L(TEAK, 0.6, 0.34, 0.02, 0, 0.49, 1.12, 0.1); L(TEAK2, 0.56, 0.02, 0.72, 0, 0.33, 0.76); L('#6d6a62', 0.5, 0.06, 0.2, 0, 0.5, 0.55);
    });
    const kajakSkrov = (farg, a, M) => {
      const g = new THREE.SphereGeometry(1, 16, 20); g.rotateX(Math.PI / 2); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i), f = 1 - 0.1 * z * z; p.setXYZ(i, p.getX(i) * 0.29 * f, (y > 0 ? y * 0.12 : y * 0.17) + 0.13 * z ** 4, z * 1.95); }
      g.computeVertexNormals(); in_(g, farg, a, M.clone());
      in_(new THREE.CylinderGeometry(1, 1, 0.02, 20), '#1c1d1f', 0, M.clone().multiply(new THREE.Matrix4().makeScale(0.19, 1, 0.42).setPosition(0, 0.115, -0.1)));
      in_(new THREE.TorusGeometry(1, 0.06, 5, 22), '#2b2d30', 0, M.clone().multiply(new THREE.Matrix4().makeScale(0.2, 0.3, 0.44).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).setPosition(0, 0.12, -0.1)));
    };
    yield; sort('kajakstall', () => {   // två kajaker på ett lågt träställ, den ena över den andra
      for (const z of [-0.95, 0.95]) {
        for (const s of [-1, 1]) { L(TEAK2, 0.06, 1.12, 0.06, s * 0.42, 0.56, z); L(TEAK2, 0.06, 0.05, 0.5, s * 0.42, 0.025, z); }
        for (const y of [0.3, 0.86]) { L(TEAK, 0.9, 0.05, 0.07, 0, y, z); L('#2f3133', 0.5, 0.03, 0.09, 0, y + 0.04, z); }
      }
      for (const s of [-1, 1]) L(TEAK2, 0.035, 0.07, 1.9, s * 0.42, 0.16, 0);
      kajakSkrov('#ffffff', 1, TR(0, 0.52, 0)); kajakSkrov('#e3b04a', 0, TR(0, 1.08, 0.04));
      Ror(TEAK, 0.014, [0.47, 0.06, -0.8], [0.5, 2.0, -0.92], 6); in_(new THREE.BoxGeometry(0.03, 0.42, 0.16), '#e3b04a', 0, TR(0.5, 1.98, -0.92, 0.06));   // paddel mot stället
    });
    yield; sort('batslap', () => {   // liten öppen roddbåt på släpkärra; fören och dragstången åt −z (gatan)
      const ST = '#9ea3a7', N = 18, Q = 7, pos = [], ix = [];
      for (const s of [-1, 1]) {
        L(ST, 0.06, 0.06, 2.5, s * 0.5, 0.42, 0.3); in_(new THREE.TorusGeometry(0.2, 0.075, 8, 22), '#1b1c1e', 0, TR(s * 0.82, 0.275, 0.45, 0, Math.PI / 2)); Cy('#c9cccf', 0.14, 0.14, 0.1, s * 0.82, 0.275, 0.45, 16, 0, Math.PI / 2);
        L('#2a2c2f', 0.2, 0.02, 0.74, s * 0.82, 0.585, 0.45); L('#2a2c2f', 0.2, 0.16, 0.02, s * 0.82, 0.51, 0.83, -0.25); L('#2a2c2f', 0.2, 0.16, 0.02, s * 0.82, 0.51, 0.07, 0.25);
        Ror(ST, 0.028, [s * 0.5, 0.42, -0.95], [0, 0.42, -1.95]); L('#8d1f1a', 0.12, 0.09, 0.03, s * 0.46, 0.43, 1.57);
        for (const z of [-0.6, 1.1]) Ror('#2f3133', 0.03, [s * 0.5, 0.44, z], [s * 0.42, 0.6, z], 6);
      }
      for (const z of [-0.6, 0.35, 1.45]) L(ST, 1.0, 0.05, 0.06, 0, 0.42, z);
      L(ST, 1.5, 0.04, 0.04, 0, 0.275, 0.45); Cy('#55595d', 0.035, 0.035, 0.12, 0, 0.44, -2.0, 10); Ror('#6b6f73', 0.02, [0, 0.42, -1.6], [0, 0.04, -1.6]); Cy('#222222', 0.06, 0.06, 0.04, 0, 0.06, -1.6, 12, 0, Math.PI / 2);
      // skrovet: spant från köl till reling, t 0 (akterspegel, z = 1,75) … 1 (stäv, z = −1,65)
      const bredd = t => 0.66 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.3) / 0.7), 2.3)), 0.62) * (0.84 + 0.16 * Math.min(1, t / 0.3)), rel = t => 0.98 + 0.2 * Math.pow(Math.abs(t - 0.4) / 0.6, 2), kol = t => 0.49 + 0.3 * Math.pow(Math.max(0, (t - 0.72) / 0.28), 2);
      const pkt = (t, u, inn) => { const b = bredd(t) - inn * 0.025, y0 = kol(t) + inn * 0.03, a = Math.abs(u); return [Math.sign(u) * b * Math.sin(a * Math.PI / 2) ** 0.72, y0 + (rel(t) - y0) * (1 - Math.cos(a * Math.PI / 2)) ** 0.9, 1.75 - 3.4 * t]; };
      const yta = (inn, farg, a) => {
        const P = [], I = []; for (let i = 0; i <= N; i++) for (let j = -Q; j <= Q; j++) P.push(...pkt(i / N, j / Q, inn));
        const w = 2 * Q + 1; for (let i = 0; i < N; i++) for (let j = 0; j < w - 1; j++) { const k = i * w + j; I.push(...(inn ? [k, k + 1, k + w, k + 1, k + w + 1, k + w] : [k, k + w, k + 1, k + 1, k + w, k + w + 1])); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); in_(g, farg, a);
      };
      void pos; void ix; yta(0, '#ffffff', 1); yta(1, '#c79a66', 0);
      // akterspegeln, relingen och tofterna
      { const s = new THREE.Shape(); for (let j = -Q; j <= Q; j++) { const [x, y] = pkt(0, j / Q, 0); if (j === -Q) s.moveTo(x, y); else s.lineTo(x, y); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false }); in_(g, TEAK2, 0, TR(0, 0, 1.735)); }
      for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const a = pkt(i / N, s, 0), b = pkt((i + 1) / N, s, 0); Ror(TEAK2, 0.022, a, b, 6); }
      for (const t of [0.14, 0.45, 0.72]) L(TEAK, 1.62 * bredd(t), 0.025, 0.2, 0, 0.83, 1.75 - 3.4 * t);
      for (const s of [-1, 1]) { Ror(TEAK, 0.018, [s * 0.16, 0.9, 1.3], [s * 0.1, 0.93, -0.75], 6); L(TEAK, 0.12, 0.014, 0.4, s * 0.1, 0.935, -0.88); }   // årorna på tofterna
    });
    yield; sort('kajakslap', () => {   // liten släpkärra med en kajak på vagga; dragstången åt −z (gatan)
      const ST = '#9ea3a7';
      for (const s of [-1, 1]) {
        L(ST, 0.06, 0.06, 2.3, s * 0.5, 0.42, 0.35); in_(new THREE.TorusGeometry(0.2, 0.075, 8, 22), '#1b1c1e', 0, TR(s * 0.72, 0.275, 0.45, 0, Math.PI / 2)); Cy('#c9cccf', 0.14, 0.14, 0.1, s * 0.72, 0.275, 0.45, 16, 0, Math.PI / 2);
        L('#2a2c2f', 0.2, 0.02, 0.74, s * 0.72, 0.585, 0.45); L('#2a2c2f', 0.2, 0.16, 0.02, s * 0.72, 0.51, 0.83, -0.25); L('#2a2c2f', 0.2, 0.16, 0.02, s * 0.72, 0.51, 0.07, 0.25);
        Ror(ST, 0.028, [s * 0.5, 0.42, -0.78], [0, 0.42, -1.55]); L('#8d1f1a', 0.12, 0.09, 0.03, s * 0.46, 0.43, 1.53);
      }
      for (const z of [-0.6, 0.35, 1.45]) L(ST, 1.0, 0.05, 0.06, 0, 0.42, z);
      L(ST, 1.3, 0.04, 0.04, 0, 0.275, 0.45); Cy('#55595d', 0.035, 0.035, 0.12, 0, 0.44, -1.6, 10); Ror('#6b6f73', 0.02, [0, 0.42, -1.25], [0, 0.04, -1.25]); Cy('#222222', 0.06, 0.06, 0.04, 0, 0.06, -1.25, 12, 0, Math.PI / 2);
      for (const z of [-0.5, 1.2]) { L('#2f3133', 0.5, 0.05, 0.08, 0, 0.5, z); for (const s of [-1, 1]) L('#2f3133', 0.05, 0.2, 0.08, s * 0.24, 0.59, z, 0, 0, -s * 0.45); }
      kajakSkrov('#ffffff', 1, TR(0, 0.71, 0.3));
      for (const z of [-0.5, 1.2]) in_(new THREE.TorusGeometry(0.285, 0.01, 4, 14, Math.PI), '#d9803a', 0, new THREE.Matrix4().makeScale(1, 0.62, 1).setPosition(0, 0.68, z));
    });
    yield; sort('vedstapel', () => {   // vedstapel under ett litet tak, mot väggen (baksidan +z)
      for (const s of [-1, 1]) for (const z of [-0.18, 0.18]) L(TEAK2, 0.06, 1.0, 0.06, s * 0.72, 0.5, z);
      L(TEAK2, 1.5, 0.06, 0.42, 0, 0.09, 0); L('#3c3f43', 1.62, 0.03, 0.56, 0, 1.02, 0, -0.08);
      const r = brus(31);
      for (let j = 0; j < 8; j++) for (let i = 0; i < 12; i++) {
        const R = 0.048 + r() * 0.01, x = -0.64 + i * 0.112 + (j % 2) * 0.05; if (Math.abs(x) > 0.65) continue;
        const g = new THREE.CylinderGeometry(R, R, 0.36 + r() * 0.04, 6); g.rotateY(r() * 6); g.rotateX(Math.PI / 2); in_(g, r() > 0.5 ? '#6a5644' : '#77614c', 0, TR(x, 0.175 + j * 0.1, (r() - 0.5) * 0.03));
        const c = g.userData.c, n = g.attributes.normal, l = r() * 0.08; for (let q = 0; q < n.count; q++) if (Math.abs(n.getZ(q)) > 0.9) { c[q * 4] = srgb8(0.62 + l); c[q * 4 + 1] = srgb8(0.42 + l); c[q * 4 + 2] = srgb8(0.23 + l); }
      }
    });
  }
  function stall(typ, x, y, z, rot = 0, farg = '#e4dccd', s = 1) { if (!UTSATT.has(typ)) UTSATT.set(typ, []); UTSATT.get(typ).push({ x, y, z, rot, farg, s }); }

  yield;
  // ---------- växter: ritade bladkort (parblad, plymer, lavendel) på böjda remsor, instansade ----------
  const bladMat = yield* (function* () {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }), r = brus(808);
    const blad = (x, y, l, b, a, f) => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(b, -l * 0.45, 0, -l); g.quadraticCurveTo(-b, -l * 0.45, 0, 0); g.fill();
      g.strokeStyle = 'rgba(225,240,190,.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 0.9); g.stroke(); g.restore();
    };
    // 1: parbladigt blad (vänstra halvan), nerifrån och upp
    g.strokeStyle = '#5d7a35'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 510); g.lineTo(128, 60); g.stroke();
    for (let i = 0; i < 11; i++) { const y = 470 - i * 38, l = 118 * Math.sin(Math.PI * Math.min(1, 0.22 + i / 13)) + 18, h = 92 + r() * 22; for (const s of [-1, 1]) blad(128, y + s * 6, l, l * 0.3, s * (1.08 - i * 0.035), `hsl(${h},${40 + r() * 14}%,${21 + r() * 13}%)`); }
    blad(128, 78, 74, 24, 0, 'hsl(96,45%,28%)');
    yield;
    // 2: plym (astilbe), ljus: varje planta får sin egen ton (gräddvit, mjukt rosa, lite rödbrun)
    for (let i = 0; i < 1500; i++) { const t = r(), w = 46 * Math.pow(1 - t, 0.75) * (0.55 + 0.45 * Math.sin(t * 34) ** 2); g.fillStyle = `hsl(${22 + r() * 14},${26 + r() * 16}%,${66 + r() * 24}%)`; const q = 2.4 + r() * 3.6; g.fillRect(320 + (r() - 0.5) * 2 * w, 330 - t * 318, q, q); }
    g.strokeStyle = '#7d5a3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(320, 512); g.lineTo(320, 60); g.stroke();
    yield;
    // 3: lavendel: tunna stjälkar med violetta ax
    for (let i = 0; i < 17; i++) {
      const x0 = 448 + (r() - 0.5) * 34, x1 = 448 + (r() - 0.5) * 110, yt = 30 + r() * 150;
      g.strokeStyle = `hsl(${92 + r() * 20},26%,${40 + r() * 14}%)`; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, 512); g.quadraticCurveTo(x0, 300, x1, yt + 60); g.stroke();
      for (let q = 0; q < 12; q++) { g.fillStyle = `hsl(${262 + r() * 18},${34 + r() * 18}%,${52 + r() * 16}%)`; g.beginPath(); g.ellipse(x1 + (r() - 0.5) * 9, yt + q * 6, 5, 4, 0, 0, 7); g.fill(); }
    }
    for (let i = 0; i < 26; i++) { g.strokeStyle = `hsl(${95 + r() * 15},24%,${38 + r() * 16}%)`; g.lineWidth = 3; g.beginPath(); g.moveTo(448 + (r() - 0.5) * 40, 512); g.lineTo(448 + (r() - 0.5) * 116, 300 + r() * 110); g.stroke(); }
    yield;
    // genomskinliga pixlar får bladens färg (inga mörka kanter i de mindre mipmapparna)
    const d = g.getImageData(0, 0, N, N).data, ut = new Uint8Array(N * N * 4);
    yield;
    for (let y = 0; y < N; y++) { if (y % 128 === 127) yield; for (let x = 0; x < N; x++) {
      const a = (y * N + x) * 4, b2 = ((N - 1 - y) * N + x) * 4, f = x < 256 ? [56, 82, 34] : x < 384 ? [206, 182, 160] : [120, 118, 120], A = d[a + 3];
      for (let q = 0; q < 3; q++) ut[b2 + q] = A > 8 ? d[a + q] : f[q];
      ut[b2 + 3] = A;
    } }
    const t = new THREE.DataTexture(ut, N, N, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
    return STD({ map: t, vertexColors: true, alphaTest: 0.33, side: THREE.DoubleSide, roughness: 0.72 });
  })();
  bladMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor = vec4( pow( color.rgb, vec3( 2.2 ) ), 1.0 );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );');   // båda sidor lika ljusa
  };
  bladMat.customProgramCacheKey = () => 'radhus-blad2';
  const VAXTER = new Map();
  {
    const CELL = { blad: [0.0, 0.5], plym: [0.5, 0.75], lav: [0.75, 1] };
    const bygg = (fn) => {
      const P = [], N = [], U = [], C = [], I = [];
      // en remsa: från (x, y, z) i riktningen a, lutningen lut (0 = rakt upp), längd, bredd, hur mycket spetsen hänger
      const remsa = (cell, x, y, z, a, lut, l, b, hang, seg = 4, vrid = 0) => {
        const [u0, u1] = CELL[cell], ca = Math.cos(a), sa = Math.sin(a), bx = -Math.sin(a + vrid), bz = Math.cos(a + vrid); let px = 0, py = 0; const i0 = P.length / 3;
        for (let i = 0; i <= seg; i++) {
          const t = i / seg, v = lut + hang * t * t; if (i) { px += Math.sin(v) * l / seg; py += Math.cos(v) * l / seg; }
          for (const s of [-1, 1]) {
            P.push(x + ca * px + s * bx * b / 2, y + py, z + sa * px + s * bz * b / 2);
            const nx = ca * 0.45 + s * bx * 0.25, nz = sa * 0.45 + s * bz * 0.25, nl = Math.hypot(nx, 0.9, nz); N.push(nx / nl, 0.9 / nl, nz / nl);
            U.push(s < 0 ? u0 + 0.004 : u1 - 0.004, 0.004 + t * 0.992); const m = 0.42 + 0.58 * Math.min(1, (y + py) / 0.5 + 0.1); const ms = srgb8(m); C.push(ms, ms, ms, 255);
          }
          if (i) { const q = i0 + i * 2; I.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); }
        }
      };
      fn(remsa);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.userData.c = Uint8Array.from(C); g.setIndex(I); return falt(g, { farg: '#ffffff', uv: true });
    };
    // tre nivåer var: alla blad, hälften så många men bredare, och på långt håll några få breda
    const sort = (namn, ...fn) => VAXTER.set(namn, { niv: fn.map(bygg), lista: [] });
    const frond = (R, n, m, br, seg) => { const r = brus(4711); for (let i = 0; i < n; i++) R('blad', 0, 0, 0, i * 6.283 / n + r() * 0.3, 0.5 + r() * 0.25, 0.78 + r() * 0.2, 0.34 * br, 1.0, seg); for (let i = 0; i < m; i++) R('blad', 0, 0.12, 0, i * 6.3 / m + 0.4 + r() * 0.3, 0.12 + r() * 0.14, 0.92 + r() * 0.22, 0.36 * br, 0.75, seg); };
    yield; sort('yvig', R => frond(R, 9, 6, 1, 4), R => frond(R, 6, 4, 1.4, 2), R => frond(R, 4, 2, 1.95, 1));
    const plym = (R, n, br, seg, v2) => { const r = brus(4712); for (let i = 0; i < n; i++) { const a = i * 6.283 / n, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, l = 1.0 + r() * 0.35; for (const v of v2) R('plym', x, 0, z, a, 0.06 + r() * 0.06, l, 0.15 * br, 0.12, seg, v); } };
    yield; sort('plym', R => plym(R, 5, 1, 2, [0, Math.PI / 2]), R => plym(R, 5, 1.15, 1, [0, Math.PI / 2]), R => plym(R, 3, 1.7, 1, [0.6]));
    const lav = (R, n, m, br, seg) => { const r = brus(4713); for (let i = 0; i < n; i++) R('lav', 0, 0, 0, i * 6.283 / n + 0.3, 0.16, 0.5 + r() * 0.1, 0.36 * br, 0.3, seg); for (let i = 0; i < m; i++) R('lav', 0, 0, 0, i * 1.571, 0, 0.56, 0.4 * br, 0.05, seg); };
    yield; sort('lav', R => lav(R, 4, 2, 1, 2), R => lav(R, 2, 2, 1.15, 1), R => lav(R, 0, 2, 1.25, 1));
    // olivträdets krona: många små bladkvistar i en luftig, rundad krona (inte långa palmblad)
    const oliv = (R, n, br) => { const r = brus(4714); for (let i = 0; i < n; i++) { const a = r() * 6.283, e = Math.acos(1 - 1.75 * r()), q = (0.45 + 0.55 * Math.sqrt(r())) * (0.8 + 0.2 * Math.sin(a * 3 + 1)); R('blad', Math.cos(a) * Math.sin(e) * 0.27 * q, 1.3 + Math.cos(e) * 0.25 * q, Math.sin(a) * Math.sin(e) * 0.27 * q, a + (r() - 0.5) * 2.4, 0.3 + r() * 1.5, (0.085 + r() * 0.05) * br, 0.062 * br, 0.3, 1, r() * 3); } };
    yield; sort('oliv', R => oliv(R, 190, 1), R => oliv(R, 80, 1.55), R => oliv(R, 30, 2.5));
  }
  let badd = '';
  function vaxt(typ, x, y, z, s, sy, rot, ton) { VAXTER.get(typ).lista.push({ x, y, z, s, sy, rot, ton, badd: badd || 'k' + Math.round(x * 2) + '|' + Math.round(y) + '|' + Math.round(z) }); }
  {
    const r = brus(2026), PLYM = ['#f6ecd8', '#f1e2cc', '#f4e9dc', '#ecc9bd', '#e8bdb2', '#eed3c6', '#e3b1a4', '#f0dcd0', '#b98270', '#a56c58'], GRON = ['#ffffff', '#e9f2d4', '#d9e8c2', '#f2f0cf', '#cfe0c0'];
    yield; BADDAR.forEach(([x0, x1, z0, z1, y], bi) => { badd = 'b' + bi;
      // låg lavendel i framkant (mot kajen), yvigt parbladigt i två rader bakom, plymer som sticker upp
      const n = Math.max(2, Math.round((x1 - x0 - 0.3) / 0.44));
      for (let rad = 0; rad < 2; rad++) for (let i = 0; i < n; i++) {
        const x = x0 + 0.3 + (x1 - x0 - 0.6) * (i + 0.5 + (rad ? 0.22 : -0.12) + (r() - 0.5) * 0.3) / n, z = z0 + (rad ? 0.78 : 0.36) + (r() - 0.5) * 0.14, s = 0.84 + r() * 0.3;
        vaxt('yvig', x, y, z, s, s * (0.9 + r() * 0.3), r() * 6.28, GRON[(r() * 5) | 0]);
        if (r() > 0.42) vaxt('plym', x + (r() - 0.5) * 0.3, y, z + (r() - 0.5) * 0.2, 0.85 + r() * 0.3, 0.85 + r() * 0.3, r() * 6.28, PLYM[(r() * 10) | 0]);
      }
      for (let x = x0 + 0.22; x < x1 - 0.15; x += 0.34 + r() * 0.12) if (r() > 0.25) vaxt('lav', x, y, z1 - 0.2 + (r() - 0.5) * 0.08, 0.8 + r() * 0.3, 0.7 + r() * 0.35, r() * 6.28, '#ffffff');
    });
  }
  badd = '';
  // möbleringen ur radhus-data.js (samma lista som gånghindren bygger på)
  const GRONT = {
    olivtrad: (x, y, z, i) => vaxt('oliv', x, y, z, 1, 1, i * 1.7, '#e6ecd9'),
    lavendel: (x, y, z, i) => vaxt('lav', x, y + 0.26, z, 0.95, 0.85, i, '#ffffff'),
    ortlada: (x, y, z, i, rot) => [-0.32, -0.11, 0.1, 0.31].forEach((d, q) => vaxt(q % 2 ? 'lav' : 'yvig', x + d * Math.cos(rot), y + 0.36, z - d * Math.sin(rot), q % 2 ? 0.75 : 0.36, q % 2 ? 0.7 : 0.42, i + q, '#f0f4dc')),
  };
  const stallM = (m, k, y) => {
    stall(m.typ, k * B + m.x, y, m.z, m.rot || 0, m.farg);
    if (GRONT[m.typ]) GRONT[m.typ](k * B + m.x, y, m.z, k + m.x, m.rot || 0);
    if (m.typ === 'lykta') { POLER.push([k * B + m.x, y, m.z, 0.9, 0.7]); const g = new THREE.SphereGeometry(0.022, 8, 6); g.scale(1, 1.6, 1); g.translate(k * B + m.x, y + 0.205, m.z); lagg(g, mat.lykta); }
  };
  yield; MOBLERING.forEach((h, k) => { h.uteplats.forEach(m => stallM(m, k, DACK_Y)); h.tak.forEach(m => stallM(m, k, DT)); h.gata.forEach(m => stallM(m, k, DT)); });

  yield;
  // ---------- gatan, gräset och gavelgångarna ----------
  const ZG0 = UTE.gata.z0;
  yield; blk(mat.gata, -2, -0.3, ZG0, W + 2, 0, 0);                            // gatans plattor
  yield; blk(mat.gata, -2, -0.3, -0.0, 0, 0, ZP);                             // gång längs gaveln Hus 1
  yield; blk(mat.gata, W, -0.3, -0.0, W + 2, 0, ZP);                          // gång längs gaveln Hus 9
  // marken runt raden ritar radhus-miljo.js (gräs, asfalt, kantsten); här bara en smal gräsremsa (1,5 m) längs
  // gångarna, i samma ton som miljöns gräs och i nivå med den (ingen upphöjd kant)
  // Miljöns mark ligger 0,35 m lägre (kajen − 0,05), så remsan är en mjuk grässlänt från kantstenen ner till den:
  // ingen stup- eller lådkant runt raden.
  const GR = 1.5, MY = KAJ_Y - 0.05, PX0 = -2.15, PX1 = W + 2.15, PZ0 = ZG0 - 3.15, PZ1 = ZP;
  const kantY = z => (z >= ZG0 - 0.15 ? 0.003 : -0.07);           // kantstenens överkant (förgård/gavelgång resp. körbana)
  const slant = (x0, x1, z0, z1, nx, nz) => {
    const pos = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz;
      const cx = Math.min(PX1, Math.max(PX0, x)), cz = Math.min(PZ1, Math.max(PZ0, z)), d = Math.hypot(x - cx, z - cz);
      const e = kantY(cz), t = Math.min(1, d / GR), y = e + (MY - e) * t * t * (3 - 2 * t);
      pos.push(x, y, z);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b2 = a + 1, c = a + nx + 1, d2 = c + 1; idx.push(a, c, b2, b2, c, d2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((v, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    lagg(g.index ? g.toNonIndexed() : g, mat.gras);
  };
  slant(PX0 - GR, PX0, ZG0, PZ1, 4, 36);         // väster (med hörnet)
  slant(PX1, PX1 + GR, ZG0, PZ1, 4, 36);         // öster
  // (bortom körbanan: ingen grässlänt – miljöns gata, radhus-miljo.js, tar vid i körbanans höjd)
  [[PX0, PX0 - GR], [PX1, PX1 + GR]].forEach(([a, b2]) => {   // slänternas ände mot kajen
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a, 0.003, PZ1, b2, MY, PZ1, a, MY, PZ1], 3));
    g.computeVertexNormals(); if (g.attributes.normal.getZ(0) < 0) g.setAttribute('position', new THREE.Float32BufferAttribute([a, 0.003, PZ1, a, MY, PZ1, b2, MY, PZ1], 3));
    g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2)); lagg(g, mat.betong);
  });
  // kantsten längs gavelgångarnas yttre kant (ingen avbruten kant mot miljöns mark)
  yield; blk(mat.kantsten, PX0, -0.3, ZG0 - 0.15, -2, 0.003, ZP);
  yield; blk(mat.kantsten, W + 2, -0.3, ZG0 - 0.15, PX1, 0.003, ZP);
  // körbanans ändar: kantsten i samma låga höjd
  // (inga tvärgående kantstenar över körbanan i gavlarna: radens asfalt går jäms med miljöns gata)
  // körbanan framför parkeringen ritas av radhus-miljos gata (samma asfalt, linjer och kantsten hela vägen fram till parkeringens kantsten)
  yield; blk(mat.kantsten, -2, -0.3, ZG0 - 0.15, W + 2, 0.003, ZG0);   // kantsten
  // bilplatserna: vita målade linjer (0,1 m) mellan platserna, bilen mitt i rutan (bil x = k·B + 3,55)
  {
    const LINJE = Y('#eceae4', 0.7, 0, 0, 'gatulinje');
    for (let k = 0; k <= ANTAL; k++) { const x = k * B + 3.55 - 1.5 - (k === ANTAL ? 0 : 0); if (x < -1.9 || x > W + 1.9) continue; blk(LINJE, x - 0.05, 0, ZG0 + 0.25, x + 0.05, 0.004, -1.2); }
    yield; for (let k = 0; k < ANTAL; k++) { const x = k * B + 3.55 + 1.5; blk(LINJE, x - 0.05, 0, ZG0 + 0.25, x + 0.05, 0.004, -1.2); }
    // kantstenens fogar: mörka 6 mm fogar var 1,0 m
    const FOG = Y('#6c6b68', 0.9, 0, 0, 'gatulinje');
    for (let x = -1.5; x < W + 2; x += 1.0) blk(FOG, x - 0.004, -0.02, ZG0 - 0.152, x + 0.004, 0.0045, ZG0 + 0.002);
  }
  // entrésteg och vägglykta vid varje entrédörr
  const dorr = OPPNINGAR.gata.find(o => o.typ === 'd');
  // husnummer: en atlas med siffrorna 1–9 (delad textur), varje skylt pekar på sin ruta
  const nummerMat = (() => {
    const c = document.createElement('canvas'); c.width = 9 * 64; c.height = 96; const g = c.getContext('2d');
    g.fillStyle = '#2a2d31'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#e9e6df'; g.font = '600 70px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 9; i++) g.fillText(String(i + 1), i * 64 + 32, 52);
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return STD({ map: t, roughness: 0.4, metalness: 0.3 });
  })();
  const sockel = mat.sockel;
  yield; for (let k = 0; k < ANTAL; k++) {
    const x0 = k * B, cx = x0 + dorr.u + dorr.b / 2, xa = cx - dorr.b / 2, xb = cx + dorr.b / 2;
    // entrésteg i ljus sten med en liten näsa, och dörrmatta
    yield; blk(mat.trapp, cx - 0.85, -0.02, -0.75, cx + 0.85, PLAN[0].golv - 0.005, 0);
    yield; blk(mat.mobel, cx - 0.4, PLAN[0].golv - 0.005, -0.62, cx + 0.4, PLAN[0].golv + 0.006, -0.12);
    // entrétak: tunn skiva med falsad plåt och mörk kant, på två konsoler
    const ty = PLAN[0].golv + dorr.h + 0.32;
    yield; lada(mat.skarmtak, 1.6, 0.06, 0.95, cx, ty, -0.475, null, [-0.06, 0, 0]);
    for (let i = 0; i <= 4; i++) sidor(lada(mat.skarmtak, 0.016, 0.026, 0.93, cx - 0.78 + i * 0.39, ty + 0.043, -0.475, null, [-0.06, 0, 0]), 'xXY');
    yield; blk(mat.takKant, cx - 0.815, ty - 0.08, -0.97, cx + 0.815, ty + 0.03, -0.95);
    [-1, 1].forEach(s2 => blk(mat.takKant, cx + s2 * 0.8 - 0.01, ty - 0.08, -0.95, cx + s2 * 0.8 + 0.01, ty + 0.04, 0));
    yield; blk(mat.takKant, cx - 0.8, ty - 0.05, -0.05, cx + 0.8, ty + 0.06, 0);
    // vägglykta på låssidan (ute ur entrétakets kant)
    const lx = xa - 0.35;
    yield; blk(mat.stolpe, lx - 0.07, 1.75, -0.1, lx + 0.07, 2.05, 0);
    yield; blk(mat.lykta, lx - 0.05, 1.79, -0.11, lx + 0.05, 2.01, -0.09);
    POLER.push([lx, 0, -0.75, 1.5, 0.8]);
    // husnummer (rätt siffra ur atlasen) bredvid dörren på gångjärnssidan
    {
      const g = new THREE.PlaneGeometry(0.16, 0.24); g.rotateY(Math.PI); g.translate(xb + 0.3, 1.75, -0.012);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 9);
      g.userData.egenUv = true; lagg(g, nummerMat);
      blk(mat.krom, xb + 0.21, 1.62, -0.01, xb + 0.39, 1.88, -0.004);
    }
    // brevlåda på väggen, under lyktan
    yield; blk(mat.mobel, lx - 0.17, 0.95, -0.12, lx + 0.17, 1.35, 0);
    yield; blk(mat.krom, lx - 0.12, 1.27, -0.125, lx + 0.12, 1.29, -0.118);
    // sopkärlen står i ett lågt trähus med liggande ribbor och tvådelat lock, mellan dörren och matplatsens fönster
    {
      const sx = xb + 0.5, sw = 1.3, sd = 0.82, sh = 0.94, z1 = -0.03, z0 = z1 - sd;
      blk(mat.markisUnder, sx + 0.03, 0.02, z0 + 0.03, sx + sw - 0.03, sh, z1);
      for (let i = 0; i < 8; i++) { const y = 0.05 + i * 0.112; blk(mat.skarm, sx, y, z0, sx + sw, y + 0.09, z0 + 0.025); [sx, sx + sw - 0.025].forEach(x => blk(mat.skarm, x, y, z0 + 0.025, x + 0.025, y + 0.09, z1)); }
      blk(mat.markisUnder, sx + sw / 2 - 0.004, 0.04, z0 - 0.002, sx + sw / 2 + 0.004, sh, z0);
      [0, 1].forEach(i => { const c = sx + sw / 4 + i * sw / 2; lada(mat.takKant, sw / 2 - 0.008, 0.03, sd + 0.04, c, sh + 0.035, (z0 + z1) / 2 - 0.02, null, [-0.04, 0, 0]); blk(mat.krom, c - 0.07, sh - 0.12, z0 - 0.02, c + 0.07, sh - 0.105, z0); });
    }
    // sockel längs gatufasaden (gjuten betong, lite utanför putsen)
    [[x0, xa - 0.03], [xb + 0.03, x0 + B]].forEach(([a, b2]) => blk(sockel, a, -0.04, -0.02, b2, 0.22, 0));
    // låg häck mellan uteplatserna/bilplatserna på gatusidan (inte vid Hus 1:s gavel, där går gången)
    if (k > 0) {
      const g = new RoundedBoxGeometry(0.36, 0.9, 3.1, 2, 0.12); g.translate(x0 + 0.08, 0.45, -2.95); lagg(g, mat.hack);
    }
  }
  // sockeln på gavlarna
  yield; blk(sockel, -0.02, -0.04, 0, 0, 0.22, D); blk(sockel, W, -0.04, 0, W + 0.02, 0.22, D);

  yield;
  // ---------- båtar ----------
  lagNyckel = 'bat';
  function skrov(L, Wb, H, mtx) {
    const N = 30, prof = [[-1, 1], [-0.985, 0.55], [-0.7, 0.16], [0, 0], [0.7, 0.16], [0.985, 0.55], [1, 1]];
    const bredd = t => t < 0.55 ? 0.93 + 0.07 * t / 0.55 : Math.max(0.012, Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2)));
    const ring = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, hw = Wb / 2 * bredd(t), yd = H * (1 + 0.22 * Math.max(0, (t - 0.4) / 0.6) ** 2), yk = H * 0.8 * Math.max(0, (t - 0.72) / 0.28) ** 1.7;
      ring.push(prof.map(([a, f]) => new THREE.Vector3(t * L - L / 2, yk + (yd - yk) * f, a * hw)));
    }
    const pos = [], ind = [], add = v => (pos.push(v.x, v.y, v.z), pos.length / 3 - 1);
    const id = ring.map(r => r.map(add));
    for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) ind.push(id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j], id[i + 1][j + 1], id[i][j + 1]);
    for (let j = 1; j < 5; j++) ind.push(id[0][0], id[0][j], id[0][j + 1]);       // akterspegel
    ind.push(id[0][0], id[0][5], id[0][6]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind);
    g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    geom(g, mat.skrov, mtx);
    // däck (följer relingen)
    const dp = [], di = [];
    for (let i = 0; i <= N; i++) { const a = ring[i][0], b2 = ring[i][6]; dp.push(a.x, a.y + 0.005, a.z * 0.995, b2.x, b2.y + 0.005, b2.z * 0.995); }
    for (let i = 0; i < N; i++) di.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setIndex(di);
    dg.computeVertexNormals(); dg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(dp.length / 3 * 2), 2));
    geom(dg, mat.batDack, mtx);
    // rand längs relingen
    const rp = [], ri = [];
    for (let i = 0; i <= N; i++) for (const j of [0, 6]) {
      const a = ring[i][j], b2 = ring[i][j === 0 ? 1 : 5];
      const s = 1.012, m = a.clone().lerp(b2, 0.28);
      rp.push(a.x, a.y - 0.03, a.z * s, m.x, m.y, m.z * s);
    }
    for (let i = 0; i < N; i++) for (let s = 0; s < 2; s++) { const o = i * 4 + s * 2, q = o + 4; ri.push(o, q, q + 1, o, q + 1, o + 1); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri);
    rg.computeVertexNormals(); rg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(rp.length / 3 * 2), 2));
    geom(rg, mat.rand, mtx);
    return { ring, H };
  }
  function rundLada(material, w, h, d, x, y, z, mtx, r = 0.08) {
    const g = new RoundedBoxGeometry(w, h, d, 3, r); g.translate(x, y, z); geom(g, material, mtx);
  }
  function relingsror(ring, mtx, i0, H) {   // räcke runt fören
    const pts = [];
    for (let i = ring.length - 1; i >= i0; i--) pts.push(ring[i][0].clone().multiply(new THREE.Vector3(1, 1, 0.92)).add(new THREE.Vector3(0, 0.38, 0)));
    const p2 = [];
    for (let i = i0; i < ring.length; i++) p2.push(ring[i][6].clone().multiply(new THREE.Vector3(1, 1, 0.92)).add(new THREE.Vector3(0, 0.38, 0)));
    const kurva = new THREE.CatmullRomCurve3(pts.concat(p2.slice(1)));
    geom(new THREE.TubeGeometry(kurva, 40, 0.018, 6, false), mat.krom, mtx);
    for (let i = i0; i < ring.length - 2; i += 3) for (const j of [0, 6]) {
      const p = ring[i][j].clone().multiply(new THREE.Vector3(1, 1, 0.92));
      const g = new THREE.CylinderGeometry(0.012, 0.012, 0.38, 6); g.translate(p.x, p.y + 0.19, p.z); geom(g, mat.krom, mtx);
    }
  }
  const batY = UTE.kaj.vattenYta;
  // 1: motorkryssare med hytt, förtöjd längs kajen
  {
    const mtx = new THREE.Matrix4().makeRotationY(0.0).setPosition(2.4 * B, batY - 0.42, ZK1 + 2.0);
    yield; const L = 8.6, Wb = 2.9, H = 1.35, { ring } = skrov(L, Wb, H, mtx);
    yield; rundLada(mat.skrov, 2.6, 0.55, 2.3, -0.4, H + 0.3, 0, mtx, 0.12);        // hyttens underdel
    yield; rundLada(mat.skrov, 2.2, 0.08, 2.2, -0.75, H + 1.12, 0, mtx, 0.03);      // hardtop
    yield; lada(batGlas, 1.9, 0.55, 2.12, -0.7, H + 0.82, 0, mtx);                  // sidorutor
    yield; lada(batGlas, 0.05, 0.78, 2.12, 0.62, H + 0.82, 0, mtx, [0, 0, 0.75]);  // vindruta, lutad
    [-1, 1].forEach(s => lada(mat.skrov, 0.07, 0.78, 0.06, 0.62, H + 0.82, s * 1.08, mtx, [0, 0, 0.75]));  // vindrutans stolpar
    yield; lada(mat.batDack, 1.6, 0.06, Wb * 0.85, -L / 2 - 0.4, 0.35, 0, mtx);     // badbrygga
    yield; rundLada(mat.dyna, 1.2, 0.18, 2.0, -L / 2 + 1.1, H + 0.1, 0, mtx, 0.06); // soffa i sittbrunnen
    yield; relingsror(ring, mtx, 17, H);
    // fendrar mot kajen
    [-2, 0, 2].forEach(x => { const g = new THREE.CapsuleGeometry(0.1, 0.35, 4, 8); g.translate(x, H * 0.7, -Wb / 2 - 0.08); geom(g, mat.rand, mtx); });
  }
  // 2: öppen daycruiser med utombordare, lite snett ut från kajen
  {
    const mtx = new THREE.Matrix4().makeRotationY(0.5).setPosition(4.55 * B, batY - 0.32, ZK1 + 4.2);
    yield; const L = 6.6, Wb = 2.45, H = 1.0, { ring } = skrov(L, Wb, H, mtx);
    yield; rundLada(mat.skrov, 0.9, 0.8, 0.8, 0.3, H + 0.35, -0.3, mtx, 0.1);       // styrpulpet
    yield; lada(batGlas, 0.04, 0.35, 0.9, 0.78, H + 0.9, -0.3, mtx, [0, 0, 0.6]);  // vindskydd
    yield; rundLada(mat.dyna, 1.4, 0.2, 2.0, -L / 2 + 1.0, H + 0.12, 0, mtx, 0.07); // aktersoffa
    yield; rundLada(mat.dyna, 1.3, 0.14, 1.4, L / 2 - 1.45, H + 0.26, 0, mtx, 0.06);// fördyna
    yield; rundLada(mat.dyna, 0.55, 0.45, 0.6, -0.6, H + 0.2, -0.3, mtx, 0.06);     // förarstol
    yield; rundLada(mat.motor, 0.5, 0.75, 0.42, -L / 2 - 0.25, H + 0.1, 0, mtx, 0.1);// utombordare
    yield; lada(mat.motor, 0.14, 0.9, 0.1, -L / 2 - 0.22, H - 0.65, 0, mtx);
    yield; relingsror(ring, mtx, 20, H);
  }

  lagNyckel = '';
  yield;
  // ---------- laddplatsen på gatusidan (som Bygg online, husritare-bil.js): grafitgrå väggbox med ljuslist ----------
  // Bilen står med nosen mot fasaden framför matplatsens fönster; boxen sitter på väggen vid nosen, på laddluckans sida.
  const BILPL = { x: 3.55, nos: -1.45, box: 4.85, boxY: 0.98 };   // ~0,9 m fritt till häcken på laddsidan
  const NEON = Y('#9fd6ff', 0.4, 0, 1, 'gatusak');
  const boxMat = Y('#2c2f33', 0.36, 0.15, 0, 'gatusak'), boxFront = Y('#121315', 0.1, 0, 0, 'gatusak');
  {
    const rr = (w, h, r) => {
      const s2 = new THREE.Shape(), x0 = -w / 2, x1 = w / 2;
      s2.moveTo(x0 + r, 0); s2.lineTo(x1 - r, 0); s2.quadraticCurveTo(x1, 0, x1, r); s2.lineTo(x1, h - r); s2.quadraticCurveTo(x1, h, x1 - r, h);
      s2.lineTo(x0 + r, h); s2.quadraticCurveTo(x0, h, x0, h - r); s2.lineTo(x0, r); s2.quadraticCurveTo(x0, 0, x0 + r, 0); return s2;
    };
    yield; const kropp = new THREE.ExtrudeGeometry(rr(0.2, 0.3, 0.04), { depth: 0.07, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.01, bevelSegments: 2, curveSegments: 4 });
    yield; const front = new THREE.ExtrudeGeometry(rr(0.15, 0.17, 0.025), { depth: 0.004, bevelEnabled: false, curveSegments: 6 }); front.translate(0, 0.09, 0.084);
    yield; const list = new THREE.CapsuleGeometry(0.0065, 0.3 * 0.42, 3, 8); list.translate(0, 0.3 * 0.55, 0.102);
    yield; const ring = new THREE.TorusGeometry(0.026, 0.006, 5, 14); ring.rotateX(Math.PI / 2); ring.translate(0, -0.004, 0.049);
    yield; const grom = new THREE.CylinderGeometry(0.017, 0.02, 0.05, 12); grom.translate(0, -0.025, 0.049);
    yield; for (let k = 0; k < ANTAL; k++) {
      // boxens ram: på väggen (z = 0), framsidan ut mot gatan (−z)
      const m = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(k * B + BILPL.box, BILPL.boxY, -0.035);
      [[kropp, boxMat], [front, boxFront], [list, NEON], [ring, NEON], [grom, mat.mobel]].forEach(([g, mm]) => lagg(g.clone().applyMatrix4(m), mm));
    }
  }

  yield;
  // ---------- gatusidan: alla nio platser är olika (bilarna står i BILAR längre ner) ----------
  const vidGatan = (typ, k, x, z, rot = 0, farg) => { stall(typ, k * B + x, 0, z, rot, farg); if (GRONT[typ]) GRONT[typ](k * B + x, 0, z, k + x, rot); };
  yield; vidGatan('ladcykel', 0, 4.4, -2.75, Math.PI + 0.06, '#46584e'); vidGatan('bank', 0, 4.42, -0.3, Math.PI);
  yield; vidGatan('batslap', 2, 3.4, -3.55, -0.03, '#f1ede4');
  yield; vidGatan('cykel', 3, 2.65, -2.0, 0.1, '#7c8f9a'); vidGatan('cykel', 3, 3.35, -2.1, 0.04, '#a4553f'); vidGatan('olivtrad', 3, 4.6, -0.45);
  yield; vidGatan('kajakslap', 4, 3.6, -3.65, 0.02, '#c9763f');
  stall('vedstapel', 6 * B + 4.56, 0, -0.31, 0, '#ffffff', 0.92); vidGatan('lavendel', 6, 5.0, -1.2);
  yield; vidGatan('cykel', 7, 3.3, -2.1, Math.PI + 0.08, '#8fa58c'); vidGatan('olivtrad', 7, 5.0, -2.2);   // (vid väggen står redan miljöns cykel)
  yield; vidGatan('olivtrad', 2, 5.1, -1.0); vidGatan('lavendel', 5, 5.1, -0.95); vidGatan('lavendel', 8, 5.1, -0.95);
  yield; vidGatan('kajakstall', 5, 3.05, -3.1, 0.03, '#3f7f86'); vidGatan('cykel', 5, 4.45, -2.5, Math.PI - 0.05, '#e2ddd0'); vidGatan('bank', 5, 4.3, -0.3, Math.PI);
  yield; vidGatan('cafebord', 6, 3.35, -2.9); vidGatan('stol', 6, 2.62, -2.82, 1.5, '#d9c9a8'); vidGatan('stol', 6, 4.06, -3.02, -1.65, '#d9c9a8'); vidGatan('olivtrad', 6, 4.75, -2.15);
  yield; vidGatan('ladcykel', 8, 3.9, -2.8, Math.PI - 0.05, '#b05a41'); vidGatan('cykel', 8, 2.85, -2.2, Math.PI + 0.06, '#5f7f8c'); vidGatan('bank', 8, 4.3, -0.3, Math.PI);
  [0, 3, 5, 6].forEach(k => vidGatan(k % 2 ? 'lavendel' : 'olivtrad', k, 0.25, -0.34));
  // sladden hänger upprullad på laddboxen där ingen bil laddar
  [0, 2, 3, 4, 5, 6, 7, 8].forEach(k => { for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(0.125 + i * 0.012, 0.011, 4, 18); g.scale(1, 1.15, 1); g.translate(k * B + 4.85, 0.83 - i * 0.012, -0.05 - i * 0.02); lagg(g, mat.mobel); } });

  yield;
  // ---------- näten: EN klump per material för hela raden (radhus-klump.js). Varje hus, möbel och rabatt är en egen
  // bit med grövre nivåer på håll; dörrar och bågar är bitar vars hörn flyttas när de öppnas ----------
  const vakt = klumpVakt(THREE, grupp), UTAN = { celler: null };
  const ytMat = ytMaterial(THREE, {}), sakMat = ytMaterial(THREE, { side: THREE.DoubleSide });
  const FM = (tex, id = '', sned = false) => fotoMaterial(THREE, texMaterial, tex, { renderer, id, sned });
  const FOTO = ['color', 'yta', 'uv'];
  // båtarnas teakdäck: nåtade ribbor längs båten (yta.w = däck), utan textur och utan eget nät
  const batMat = ytMaterial(THREE, { side: THREE.DoubleSide });
  {
    const f0 = batMat.onBeforeCompile;
    batMat.onBeforeCompile = (sh, r) => {
      f0(sh, r);
      sh.vertexShader = 'varying vec3 vLok;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLok = position;');
      sh.fragmentShader = 'varying vec3 vLok;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if ( vYta.w > 0.5 ) { float v2 = step( ${(3.6 * B).toFixed(2)}, vLok.x ) * 0.5, s = ( vLok.z * cos( v2 ) + vLok.x * sin( v2 ) ) / 0.07, w = fwidth( s ), nat = smoothstep( 0.42 - w, 0.45 + w * 0.5, abs( fract( s ) - 0.5 ) ) * ( 1.0 - smoothstep( 0.35, 0.9, w ) );
          diffuseColor.rgb *= ( 0.93 + 0.14 * fract( sin( floor( s ) * 12.9898 ) * 43758.5453 ) ) * ( 1.0 - 0.6 * nat ); }`);
    };
    batMat.customProgramCacheKey = () => 'radhus-bat';
  }
  // gardinerna lyser inifrån på kvällen: varmt, olika i varje hem och våning (en del bärnsten, en del varmvitt, en del dämpat)
  const gardinMat = ytMaterial(THREE, { emissive: '#ffb064', emissiveIntensity: 0, side: THREE.DoubleSide });
  gardinMat.userData.natt = 1.2;
  hemVariation(gardinMat, 'radhus-gardin2');
  const NAT = {
    hus: vakt.klump(ytMat, { namn: 'ute-hus' }),
    puts: vakt.klump(FM('puts', '', { zf: Z3B, y0: PLAN[2].golv, ut: TAK.utsprang + 0.12, ye: takOver(ZT1) - 0.26 }), { namn: 'ute-fasad', attr: FOTO, celler: null }),
    tak: vakt.klump(FM('tak-plat'), { namn: 'ute-tak', attr: FOTO, celler: null }),
    takdack: vakt.klump(FM('brygga', 'tak'), { namn: 'ute-takdack', attr: FOTO, celler: null }),
    // marken i egna nät och material: visaren låter låga ytor stå kvar när huset visas ensamt
    tramark: vakt.klump(FM('brygga', 'mark'), { namn: 'ute-mark-brygga', attr: FOTO, celler: null }),
    sten: vakt.klump(FM('marksten'), { namn: 'ute-mark-sten', attr: FOTO, celler: null }),
    gata: vakt.klump(FM('granithall'), { namn: 'ute-mark-plattor', attr: FOTO, celler: null, skugga: false }),
    gras: vakt.klump(FM('grasfoto', 'mark'), { namn: 'ute-mark-gras', attr: FOTO, celler: null, skugga: false }),
    hack: vakt.klump(FM('grasfoto', 'hack'), { namn: 'ute-hack', attr: FOTO, celler: null }),
    skarm: vakt.klump(mat.skarm, { namn: 'ute-skarmar', attr: ['uv'] }),
    sak: vakt.klump(sakMat, { namn: 'ute-sak-terrass' }),
    gatusak: vakt.klump(sakMat, { namn: 'ute-sak-gata' }),       // allt löst på gatusidan (visaren gömmer det i planvyn)
    bat: vakt.klump(batMat, { namn: 'ute-bat' }),
    batglas: vakt.klump(batGlas, { namn: 'ute-bat', attr: [], celler: null, skugga: false, tarSkugga: false }),
    vaxt: vakt.klump(bladMat, { namn: 'ute-vaxter', attr: ['color', 'uv'], granser: [20, 62] }),
    lykta: vakt.klump(mat.lykta, { namn: 'ute-lyktglas', attr: [], skugga: false, tarSkugga: false }),
    glas: vakt.klump(glas, { namn: 'ute-glas', attr: [], celler: null, skugga: false, tarSkugga: false, ordning: 2 }),
    racke: vakt.klump(rackeGlas, { namn: 'ute-rackesglas', attr: [], celler: null, skugga: false, tarSkugga: false, ordning: 2 }),
    rum: vakt.klump(rum, { namn: 'skymmare', attr: ['uv'], celler: null, skugga: false }),
    gardin: vakt.klump(gardinMat, { namn: 'ute-gardiner', skugga: false, granser: [40] }),
    nummer: vakt.klump(nummerMat, { namn: 'ute-husnummer', attr: ['uv'], celler: null, skugga: false }),
  };
  NAT.gatulinje = NAT.gatusak;
  const RIKTIGA = new Map([[glas, 'glas'], [rackeGlas, 'racke'], [batGlas, 'batglas'], [rum, 'rum'], [mat.lykta, 'lykta'], [mat.skarm, 'skarm'], [nummerMat, 'nummer']]);
  const husAv = x => Math.min(ANTAL - 1, Math.max(0, Math.floor(x / B + 1e-6)));
  // tunna glasskivor: bara de två stora sidorna
  const skiva = g => { const q = g.parameters; if (!q || q.depth === undefined || !g.index || g.index.count !== 36) return g; const m = Math.min(q.width, q.height, q.depth); return sidor(g, m === q.depth ? 'zZ' : m === q.height ? 'yY' : 'xX'); };
  function tillNat(g, material, nyckel = '', bit = null) {
    let lag = RIKTIGA.get(material) || material.lag;
    if (nyckel === 'bat' && lag !== 'batglas') lag = 'bat';
    if (lag === 'glas' || lag === 'racke') skiva(g);
    if (FOTO_LAG.has(lag) || lag === 'skarm') {
      if (!g.userData.egenUv) varldUv(g, lag === 'skarm' ? 0.6 : material.sk);
      const a = g.attributes.uv.array; if (g.userData.bytUv) for (let i = 0; i < a.length; i += 2) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; }
      if (material.meter) for (let i = 0; i < a.length; i++) a[i] /= material.meter;
    }
    g.computeBoundingBox(); const b = g.boundingBox, lang = b.max.x - b.min.x > 2 * B, k = lang ? -1 : husAv((b.min.x + b.max.x) / 2);
    const o = { farg: material.farg, yta: material.yta, hus: k, nyckel: bit || (nyckel === 'bat' ? 'bat' : lang ? 'lang' : 'h' + k) };
    if (lang) o.celler = null;                                // långa stycken (takfot, linjer) har inget att förenkla
    if (lag === 'rum') o.nyckel = nyckel;
    NAT[lag].lagg(g, o);
  }
  const FOTO_LAG = new Set(['puts', 'tak', 'takdack', 'tramark', 'sten', 'gata', 'gras', 'hack']);
  for (const { material, nyckel, geos } of hinkar.values()) { for (let i = 0; i < geos.length; i++) { tillNat(geos[i], material, nyckel); if (i % 60 === 59) yield; } yield; }
  hinkar.clear();

  // ---------- gardiner och rullgardiner: olika i varje fönster (döljs där inredningen visas) ----------
  {
    const veckG = n => { const g = new THREE.PlaneGeometry(1, 1, n, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 31) * 0.5); g.computeVertexNormals(); return g; };
    const veck = [veckG(22), veckG(11)], rull = sidor(new THREE.BoxGeometry(1, 1, 1), 'yYzZ'), FG = ['#efe8da', '#d9cfbd', '#e6e2da', '#bfc3bd', '#e9dcc7'];
    GARDINER.forEach(({ M, o }, i) => {
      const k = o.enhet, q = (k * 7 + i * 3 + o.plan * 5) % 9, h = o.h, f = FG[(k * 2 + o.plan) % 5], cu = o.u0 + o.b / 2;
      const satt = (g, w, hh, d, u, v) => NAT.gardin.laggNivaer(g, { nyckel: 'g' + k, hus: k, farg: f, yta: [0.95, 0, 0, 0], m4: M.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(u, v, -(T + 0.07)), new THREE.Quaternion(), new THREE.Vector3(w, hh, d))) });
      const sid = w => { satt(veck, w, h + 0.16, 0.035, o.u0 + w / 2 - 0.05, o.v0 + h / 2); satt(veck, w, h + 0.16, 0.035, o.u0 + o.b - w / 2 + 0.05, o.v0 + h / 2); };
      const ned = t => satt([rull, rull], o.b + 0.06, h * t + 0.06, 0.012, cu, o.v0 + h + 0.05 - (h * t + 0.06) / 2);
      if (o.b > 2) { if (k % 3 !== 1) sid(0.26 + (k % 3) * 0.08); }                      // vardagsrummets stora fönster: bara sidolängder
      else if (q < 3) ned([0.22, 0.45, 0.62][q]); else if (q < 6) sid(o.b * [0.2, 0.26, 0.32][q - 3]); else if (q === 6) { ned(0.3); sid(o.b * 0.17); }
    });
  }
  yield;

  yield;
  // ---------- kajens lodräta ribbor (ljus ek) ----------
  {
    const y0 = UTE.kaj.vattenYta - 0.35, y1 = KAJ_Y - 0.06, r = brus(9), lin = [0xd3, 0xa0, 0x5a];
    const ribba = (x, z, s) => {
      const l = Math.sqrt(0.86 + r() * 0.2), farg = [...lin.map(v => Math.min(255, Math.round(v * l))), 255];
      const gs = ['xXZ', 'Z'].map(sid => { const g = sidor(new THREE.BoxGeometry(0.155, y1 - y0, 0.04), sid); if (s) g.rotateY(s * Math.PI / 2); g.translate(x, (y0 + y1) / 2, z); varldUv(g, mat.ribba.meter); return g; });
      NAT.tramark.laggNivaer(gs, { nyckel: 'r' + Math.floor(x / 12), farg, yta: mat.ribba.yta, granser: [55] });
    };
    let n = 0;
    for (let x = XU0 + 0.05; x < XU1; x += 0.2) { ribba(x, ZK1 + 0.1, 0); if (++n % 120 === 0) yield; }
    for (let z = ZP + 0.1; z < ZK1; z += 0.2) { ribba(XU0 - 0.1, z, -1); ribba(XU1 + 0.1, z, 1); }
  }
  yield;
  yield;
  // ---------- de utplacerade sakerna och växterna ----------
  {
    const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Mx = new THREE.Matrix4(); let n = 0;
    const lage1 = e => Mx.compose(p.set(e.x, e.y, e.z), q.setFromAxisAngle(UPP, e.rot), s.set(e.s, e.sy ?? e.s, e.s));
    for (const [typ, lista] of UTSATT) for (const e of lista) {
      lage1(e); NAT[e.z < 0 && e.y < 1 ? 'gatusak' : 'sak'].laggFalt(SORT.get(typ).map(d => placera(d, Mx, e.farg)), { nyckel: 's' + n++, hus: husAv(e.x) });
      if (n % 12 === 0) yield;
    }
    for (const v of VAXTER.values()) for (const e of v.lista) {
      lage1(e); NAT.vaxt.laggFalt(v.niv.map(d => placera(d, Mx, e.ton, true)), { nyckel: e.badd, hus: husAv(e.x) });
      if (++n % 40 === 0) yield;
    }
  }

  yield;
  // ---------- rörliga delar: altandörren och entrédörren (med krans på några) i sitt stängda läge ----------
  const IM = new THREE.Matrix4(), IM2 = new THREE.Matrix4(), IQ = new THREE.Quaternion(), IP = new THREE.Vector3(), IS = new THREE.Vector3(1, 1, 1);
  const DORR_VINKEL = 95 * Math.PI / 180, KRANS = [2, 5, 7];
  const skjutM = (k, t) => new THREE.Matrix4().compose(IP.set(SK.gx + k * B, 0, SK.z + SK.d / 2), IQ.setFromAxisAngle(UPP, DORR_VINKEL * t), IS);
  const entreM = (k, t) => new THREE.Matrix4().compose(IP.set(EN.gx + k * B, 0, EN.z), IQ.setFromAxisAngle(UPP, DORR_VINKEL * t), IS);
  yield; for (let k = 0; k < ANTAL; k++) {
    for (const [grp, M0k, id] of [[rorliga.skjut, skjutM(k, 0), 'skjut'], [rorliga.dorr, entreM(k, 0), 'entre']]) grp.forEach((geos, m) => geos.forEach(g => tillNat(g.clone().applyMatrix4(M0k), m, '', id + k)));
    yield;
  }
  {
    const gs = [], r = brus(55), C = (g, f) => gs.push(falt(g, { farg: f, yta: [0.9, 0, 0, 0] }));
    for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283, g = new THREE.ConeGeometry(0.014, 0.085, 4); g.rotateZ(a + (r() - 0.5) * 1.5); g.rotateX((r() - 0.5) * 0.7); g.translate(Math.cos(a) * 0.125 + (r() - 0.5) * 0.02, Math.sin(a) * 0.125 + (r() - 0.5) * 0.02, -(0.012 + r() * 0.02)); C(g, ['#5f7a45', '#718a55', '#4f6a3e', '#8b9a6c'][i % 4]); }
    for (let i = 0; i < 11; i++) { const a = 3.5 + i * 0.22, g = new THREE.IcosahedronGeometry(0.014 + r() * 0.006, 0); g.translate(Math.cos(a) * 0.125, Math.sin(a) * 0.125, -0.035); C(g, i % 2 ? '#efe4d2' : '#c98a72'); }
    const d = slaIhop(gs);
    KRANS.forEach(k => { const q = NAT.hus._post('entre' + k, k, {}); q.L.push(placera(d, entreM(k, 0).multiply(new THREE.Matrix4().makeTranslation(-EN.lw + 0.33, DACK_Y + 1.5, -EN.d - 0.004)))); });
  }
  // ---------- öppningsbara bågar ----------
  {
    const BM = { karm: mat.karm, glas, krom: mat.krom }; let n = 0;
    for (const op of OPPBARA) {
      op.hela.forEach((hl, h) => hl.bitar.forEach(bt => { const g = new THREE.BoxGeometry(1, 1, 1); if (bt.sid) sidor(g, bt.sid); g.applyMatrix4(IM2.multiplyMatrices(hl.bas, bt.L)); g.parameters = null; tillNat(g, BM[bt.m], '', 'bage' + op.id0 + '-' + h); }));
      if (++n % 8 === 0) yield;
    }
  }
  // laddkablarna vid de bilar som laddar (bilens mått och lucka är kända, se BILAR)
  laddkablar();
  yield;

  // ---------- bygg näten ----------
  const egna = new Set(['gatulinje']);
  for (const [namn, k] of Object.entries(NAT)) {
    if (egna.has(namn) || !k.per.size) continue;
    if (namn === 'sten') k.o.marginal = 0;
    yield* k.byggSteg(); yield;
  }
  // stegen är bara 2 cm högre än däcket: lådan får markens höjd, så att visaren räknar plattorna som mark
  if (NAT.sten.mesh) NAT.sten.mesh.geometry.boundingBox.min.y = Math.max(NAT.sten.mesh.geometry.boundingBox.min.y, -0.24);
  const bit = (nat, nyckel) => NAT[nat].bitar.find(b => b.nyckel === nyckel), hitta = nyckel => ['hus', 'glas'].map(n => bit(n, nyckel)).filter(Boolean);
  const DORRBIT = Array.from({ length: ANTAL }, (_, k) => ({ skjut: hitta('skjut' + k), entre: hitta('entre' + k), skjutInv: skjutM(k, 0).invert(), entreInv: entreM(k, 0).invert() }));
  OPPBARA.forEach(op => op.hela.forEach((hl, h) => { hl.delar = hitta('bage' + op.id0 + '-' + h); hl.inv = hl.bas.clone().invert(); }));

  const lage = { skjut: new Array(ANTAL).fill(0), entre: new Array(ANTAL).fill(0) };
  function skjutdorr(nr, t) {
    const k = nr - 1; if (!(k >= 0 && k < ANTAL)) return;
    t = Math.min(1, Math.max(0, +t || 0)); if (lage.skjut[k] === t) return; lage.skjut[k] = t;
    const M = skjutM(k, t).multiply(DORRBIT[k].skjutInv); DORRBIT[k].skjut.forEach(b => b.flytta(M));
  }
  function entredorr(nr, t) {
    const k = nr - 1; if (!(k >= 0 && k < ANTAL)) return;
    t = Math.min(1, Math.max(0, +t || 0)); if (lage.entre[k] === t) return; lage.entre[k] = t;
    const M = entreM(k, t).multiply(DORRBIT[k].entreInv); DORRBIT[k].entre.forEach(b => b.flytta(M));
  }
  OPPBARA.forEach(op => grupp.add(op.proxy));
  function satsBagar(op) { for (const hl of op.hela) { IM.makeRotationY(hl.tecken * hl.max * op.t).premultiply(hl.bas).multiply(hl.inv); hl.delar.forEach(b => b.flytta(IM)); } }
  // skjutpartiet och entrédörren i samma lista (klickytor över öppningarna)
  yield; for (let k = 0; k < ANTAL; k++) {
    for (const [typ, w, h2, cx, cy, cz] of [
      ['skjut', sk.dorr.b, sk.h, k * B + sk.dorr.u + sk.dorr.b / 2, PLAN[0].golv + sk.h / 2, D - 0.1],
      ['entre', dorr.b, dorr.h, k * B + dorr.u + dorr.b / 2, PLAN[0].golv + dorr.h / 2, 0.1]]) {
      const px = new THREE.Mesh(PROXY_GEO, PROXY_MAT); px.visible = false; px.matrixAutoUpdate = false;
      px.matrix.compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(w, h2, 0.35));
      const id = OPPBARA.length; px.name = 'ute-oppna-' + typ + '-' + (k + 1);
      px.userData.ute = { typ, nr: k + 1, id }; grupp.add(px);
      OPPBARA.push({ typ, nr: k + 1, proxy: px, hela: null, t: 0, mal: 0, fran: 0, k: -1 });
    }
  }
  // rörelsen som i Bygg online (husritare.js stegIa): 0,45 s; bågar och
  // dörrar ease-in-out cubic, dörrarna med en liten översväng som sätter sig
  const OPP_TID = 0.45, inUt = x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const delT = (t, a, b2) => Math.min(1, Math.max(0, (t - a) / (b2 - a)));
  const aktiva = [];
  let paVaxla = null;
  function satsOpp(op) {
    if (op.hela) satsBagar(op);
    else if (op.typ === 'skjut') skjutdorr(op.nr, Math.max(0, op.t));
    else entredorr(op.nr, Math.max(0, op.t));
  }
  function vaxla(obj, oppen) {
    const d = obj && (obj.userData && obj.userData.ute ? obj.userData.ute : obj), op = d && OPPBARA[d.id];
    if (!op) return false;
    const till = oppen === undefined ? (op.mal > 0.5 ? 0 : 1) : (oppen ? 1 : 0);
    if (till === op.mal && op.k < 0) return false;
    op.fran = op.t; op.mal = till; op.k = 0;
    if (!aktiva.includes(op)) aktiva.push(op);
    if (paVaxla) try {
      const dd = op.typ === 'skjut' || op.typ === 'entre' ? dorrar[op.nr - 1][op.typ] : null;
      paVaxla({ typ: op.typ, nr: op.nr, oppen: !!till, passage: dd });
    } catch (e) { console.warn(e); }
    return true;
  }
  function uppdatera(dt) {
    for (let i = aktiva.length - 1; i >= 0; i--) {
      const op = aktiva[i];
      op.k = Math.min(1, op.k + dt / (op.tid || OPP_TID));
      let f = inUt(op.k);
      if (op.typ !== 'fonster') { const b2 = 0.045 * Math.sin(Math.PI * delT(op.k, 0.55, 1)); f += op.mal > op.fran ? b2 : -0.6 * b2; }
      op.t = op.fran + (op.mal - op.fran) * f;
      if (op.k >= 1) { op.t = op.mal; op.k = -1; op.tid = 0; aktiva.splice(i, 1); }
      satsOpp(op);
    }
    return aktiva.length > 0;
  }
  // takterrassernas glasdörrar öppnas av sig själva för den som går eller åker dit (nr 0 = ingen inne) och
  // stängs bakom en; en dörr som klickats upp rörs inte
  const GLASD = OPPBARA.filter(op => op.typ === 'glasdorr').map(op => ({ op, p: new THREE.Vector3().setFromMatrixPosition(op.proxy.matrix), nara: false, egen: false, d: 0 }));
  function gangDorr(nr, pos) {
    for (const g of GLASD) {
      const ratt = g.op.nr === nr && Math.abs(pos.y - 0.6 - g.p.y) < 1.2, d = ratt ? Math.hypot(pos.x - g.p.x, pos.z - g.p.z) : 9, n = g.nara ? d < 2.6 : d < 1.0 || (d < 2.3 && d < g.d - 0.002);   // man närmar sig, inte bara står i rummet
      g.d = d; if (n === g.nara) continue; g.nara = n;
      if (n && g.op.mal < 0.5) { g.egen = true; g.op.tid = 0.95; vaxla(g.op.proxy, true); } else if (!n && g.egen) { g.egen = false; if (g.op.mal > 0.5) { g.op.tid = 0.95; vaxla(g.op.proxy, false); } }
    }
  }
  const interaktiva = OPPBARA.map(op => op.proxy);
  // öppningarnas mitt i golvhöjd, i dörrbladets plan; normal ut ur huset
  const dorrar = [];
  yield; for (let k = 0; k < ANTAL; k++) dorrar.push({
    skjut: { mitt: new THREE.Vector3(k * B + SK.mitt, PLAN[0].golv, SK.z), normal: new THREE.Vector3(0, 0, 1), bredd: SK.fri, hojd: sk.h },
    entre: { mitt: new THREE.Vector3(EN.gx - EN.lw / 2 + k * B, PLAN[0].golv, EN.z - EN.d / 2), normal: new THREE.Vector3(0, 0, -1), bredd: EN.lw, hojd: dorr.h },
  });

  yield;
  // ---------- Volvon (3d/radhus-bil.bin: samma S60 som Bygg online, förenklad i tre nivåer ur 3d/volvo.glb) ----------
  // En enda bil på radens gatusida (de andra platserna har cyklar, båt, kajaker och krukor). Nivån följer avståndet.
  // k = huset, dx/dz/ry = hur bilen faktiskt blev parkerad (ry ≈ π = inbackad), sladd = den laddar
  function bilPlatser() {
    const FRAM = 2.3928;   // modellens nos (m från mitten)
    return [{ k: 1, dx: -0.12, dz: -0.1, ry: 0.012, farg: '#24505a', sladd: true }]
      .map(b => ({ ...b, x: b.k * B + BILPL.x + b.dx, z: BILPL.nos - FRAM + b.dz }));
  }
  function laddkablar() {
    const plast = { farg: '#1b1c1f', yta: [0.5, 0.1, 0, 0] }, kabel = { farg: '#17181a', yta: [0.55, 0, 0, 0] }, box = { farg: '#2c2f33', yta: [0.36, 0.15, 0, 0] }, neon = { farg: '#9fd6ff', yta: [0.4, 0, 1, 0] };
    const port = V(0.8751, 0.86, 1.0), pn = V(0.9423, 0, 0.0282).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), pn), S1 = V(1, 1, 1);
    bilPlatser().filter(pl => pl.sladd).forEach(pl => {
      const add = (g, m) => NAT.gatusak.lagg(g, { ...m, nyckel: 'kabel' + pl.k, hus: pl.k });
      const ram = new THREE.Matrix4().compose(port, q, S1).premultiply(new THREE.Matrix4().makeRotationY(pl.ry).setPosition(pl.x, 0, pl.z));
      const L = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0) => { g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); add(g.applyMatrix4(ram), m); };
      L(new THREE.CircleGeometry(0.05, 16), plast, 0, 0, 0.003);
      L(new THREE.TorusGeometry(0.054, 0.0055, 5, 20), neon, 0, 0, 0.006);
      L(new THREE.BoxGeometry(0.11, 0.1, 0.008), plast, 0.06 + 0.055 * Math.cos(1.75), 0, 0.004 + 0.055 * Math.sin(1.75), 0, -1.75);   // uppfälld lucka
      L(new THREE.CylinderGeometry(0.03, 0.034, 0.09, 12), plast, 0, 0, 0.05, Math.PI / 2);
      L(new THREE.TorusGeometry(0.034, 0.006, 5, 14), box, 0, 0, 0.092);
      L(new THREE.CapsuleGeometry(0.024, 0.11, 3, 8), plast, 0, -0.06, 0.11, -0.75);
      const slut = V(0, -0.115, 0.16).applyMatrix4(ram), rikt = V(0, -0.8, 0.55).normalize().applyQuaternion(q);
      const bx = pl.k * B + BILPL.box, mark = 0.034, px = slut.x + 0.3;
      const pts = [V(bx, BILPL.boxY - 0.05, -0.084), V(bx, 0.6, -0.07), V(bx, 0.14, -0.16), V(bx - 0.03, mark, -0.48), V((bx + px) / 2, mark + 0.004, (slut.z - 0.48) / 2 - 0.1), V(px, mark, slut.z + 0.35),
        slut.clone().addScaledVector(rikt, 0.24).setY(Math.max(mark + 0.1, slut.y - 0.3)), slut.clone().addScaledVector(rikt, 0.07), slut];
      const grov = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const kurva = new THREE.CatmullRomCurve3(grov.getSpacedPoints(44).map(v => { v.y = Math.max(v.y, mark); return v; }), false, 'centripetal');
      add(new THREE.TubeGeometry(kurva, 56, 0.0125, 5, false), kabel);
    });
  }
  byggBilar();
  function byggBilar() {
    const g = new THREE.Group(), plats = bilPlatser(); g.name = 'volvo'; grupp.add(g);
    // kontaktskugga under bilarna
    {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
      const gr = x.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.7, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const m = new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const K = vakt.klump(m, { namn: 'volvo-skugga', attr: ['uv'], celler: null, skugga: false, tarSkugga: false, ordning: 1, grupp: g });
      plats.forEach(p => K.lagg(new THREE.PlaneGeometry(2.3, 5.2).rotateX(-Math.PI / 2).translate(p.x, 0.006, p.z), { hus: p.k })); K.bygg();
    }
    fetch(new URL('./3d/radhus-bil.bin?v=1', import.meta.url).href).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(async buf => {
      const jl = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), b0 = 4 + jl;
      const K = vakt.klump(ytMaterial(THREE, { lack: true, envMapIntensity: 1.1 }), { namn: 'volvo-bil', grupp: g });
      const niv = J.nivaer.map(d => {
        const p = new Int16Array(buf, b0 + d.p, d.n * 3), y2 = new Uint8Array(buf, b0 + d.y, d.n * 2), c = new Uint8Array(buf, b0 + d.c, d.n * 4), y = new Uint8Array(d.n * 4);
        for (let i = 0; i < d.n; i++) { y[i * 4] = y2[i * 2]; y[i * 4 + 1] = y2[i * 2 + 1]; y[i * 4 + 3] = c[i * 4 + 3]; }
        return { p: Float32Array.from(p, v => v * J.skala), n: new Int8Array(buf, b0 + d.nr, d.n * 3), c, y, ix: new Uint16Array(buf, b0 + d.ix, d.i) };
      });
      const M = new THREE.Matrix4();
      for (const p of plats) {
        M.makeRotationY(p.ry).setPosition(p.x, 0, p.z);
        K.laggFalt(niv.map(d => placera(d, M, p.farg)), { nyckel: 'bil' + p.k, hus: p.k, granser: [17, 62] });
        await new Promise(r => setTimeout(r, 0));
      }
      for (const _ of K.byggSteg()) await new Promise(r => setTimeout(r, 0));
      vakt.rora();
    }).catch(e => console.warn('radhus-ute: radhus-bil.bin', e));
  }

  const enheter = [];
  yield; for (let k = 0; k < ANTAL; k++) {
    const x0 = k * B, x1 = x0 + B;
    enheter.push({
      nr: k + 1, x0, x1,
      entre: new THREE.Vector3(x0 + dorr.u + dorr.b / 2, 0, -1.2),
      framfor: new THREE.Vector3(x0 + B / 2, KAJ_Y, ZP + 1.4),
      terrass: new THREE.Vector3(x0 + B / 2, DACK_Y, D + 1.5),
    });
  }
  // ljuspölarna: ett instansat nät med mjuk radiell textur, adderas ovanpå marken (osynligt på dagen)
  let ljusPoler = null;
  if (POLER.length) {
    const [c, g] = duk(64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const pm = new THREE.MeshBasicMaterial({ map: tex(c), color: '#ff9a4c', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: true, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const pg = new THREE.PlaneGeometry(2, 2); pg.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(pg, pm, POLER.length), M = new THREE.Matrix4(), col = new THREE.Color();
    POLER.forEach(([x, y, z, r, k], i) => { M.makeScale(r, 1, r).setPosition(x, y + 0.025, z); im.setMatrixAt(i, M); im.setColorAt(i, col.setScalar(k)); });
    im.name = 'ute-ljuspolar'; im.castShadow = im.receiveShadow = false; im.visible = false; im.frustumCulled = false; im.layers.set(2);
    grupp.add(im); ljusPoler = im;
  }
  return {
    grupp, enheter, ljusPoler, fonsterGlas: glas,
    nattMaterial: [mat.lykta, rum, gardinMat],
    // dolj(nr, pa): pa = false tar bort skymmarna bakom enhetens fönster (inredningen syns), pa = true sätter tillbaka dem
    dolj(nr, pa) {
      const k = nr - 1, d = !pa; let nytt = false;
      for (const K of [NAT.rum, NAT.gardin]) for (const b of K.bitar) if (b.hus === k && b.dold !== d) { b.dold = d; K.nytt = nytt = true; }
      if (nytt) vakt.skriv();
    },
    klumpar: vakt,   // detaljnivåerna (radhus-klump.js)
    nivaer: { dack: DACK_Y, kaj: KAJ_Y, takterrass: DT },
    // skjutdorr(nr, t): altandörren, t 0 stängd .. 1 öppen 95° utåt
    // entredorr(nr, t): t 0 stängd .. 1 öppen 95° inåt. Båda sätter bara en instansmatris.
    skjutdorr, entredorr, dorrar,
    // Klickbara fönster och dörrar (som Bygg online):
    //   interaktiva: osynliga klicklådor (Mesh, visible = false; raycast fungerar ändå) med userData.ute = { typ, nr, id },
    //     typ 'fonster' | 'glasdorr' | 'skjut' | 'entre'
    //   vaxla(obj, oppen?): växlar (eller sätter) det klickade; uppdatera(dt) i ritloopen (true så länge något rör sig)
    //   oppen(nr, typ): är skjutpartiet/entrén öppet (mål)?  paVaxla = fn({ typ, nr, oppen, passage }) anropas vid varje växling
    interaktiva, vaxla, uppdatera, gangDorr,
    oppen(nr, typ) { const op = OPPBARA.find(o => o.nr === nr && o.typ === typ); return !!(op && op.mal > 0.5); },
    set paVaxla(f) { paVaxla = typeof f === 'function' ? f : null; }, get paVaxla() { return paVaxla; },
  };
}
