/* Radhusens exteriör (Widerlöv Hus 1–9): fasader med riktiga hål, smyg, karm, bleck och glas,
   indragen takvåning med glasräcken och låg pulpet, terrasser, skärmar, markiser, planteringar,
   lyktstolpar, trappor, kaj med träkant, två motorbåtar, gata, gräs och träd.
   Alla mått från radhus-data.js. Vatten, himmel och ljus kommer från visaren (hus3d.js).

   NIVÅER (tolkning, se rapporten): terrassdäcket ligger i golvhöjd y = PLAN[0].golv (0,15) så att
   glaspartiet går ner till däcket; UTE.terrass.hojd (0,45) är däckets höjd över kajen, som därför
   ligger i y = 0,15 − 0,45 = −0,30. Gatan och gräset vid gavlarna ligger i y = 0.

   DÖRRAR: skjutdorr(nr, t) och entredorr(nr, t), nr 1..9, t 0..1 (linjärt, ingen easing), sätter bara
   en instansmatris (InstancedMesh per material, en instans per enhet). Skjutbågen (mitten av tre) glider
   åt +x in bakom den högra fasta bågen; entrédörren går 95° inåt (+z), gångjärn på större x.
   dorrar[k] = { skjut, entre }: { mitt (världen, golvhöjd 0,15, i bladets plan), normal (ut ur huset),
   bredd (fri öppning när helt öppen), hojd }. Visaren anropar dolj(nr, false) innan dörren öppnas. */

import { mergeGeometries, mergeVertices } from './lib/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { texMaterial } from './radhus-material.js';
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';
import { B, D, T, ANTAL, PLAN, Z3A, Z3B, TAK, RACKE, OPPNINGAR, UTE } from './radhus-data.js';

export const DACK_Y = PLAN[0].golv;                  // terrassdäckets ovansida
export const KAJ_Y = DACK_Y - UTE.terrass.hojd;      // kajens ovansida (−0,30)

// ---------- brus och canvastexturer ----------
function brus(fro) {
  let a = fro >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function duk(n = 512) { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; }

export function byggRadhusUte(THREE, { renderer } = {}) {
  const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const tex = (c, srgb = true) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };

  // puts: nästan vit, fint korn och svaga moln
  function putsTextur() {
    const [c, g] = duk(512), r = brus(7);
    g.fillStyle = '#fbfbfa'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) {
      const x = r() * 512, y = r() * 512, rr = 30 + r() * 90, v = r() > 0.5 ? 255 : 215;
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
        gr.addColorStop(0, `rgba(${v},${v},${v - 4},.10)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = gr; g.fillRect(x + dx - rr, y + dy - rr, rr * 2, rr * 2);
      }
    }
    for (let i = 0; i < 26000; i++) { const v = r() > 0.5 ? 205 : 255; g.fillStyle = `rgba(${v},${v},${v},${0.12 + r() * 0.25})`; g.fillRect(r() * 512, r() * 512, 1, 1); }
    return tex(c);
  }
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
  const putsKarta = putsTextur();
  const mat = {
    // fototexturer (tex/, delade instanser via radhus-material.js); uv i meter
    puts: texMaterial(THREE, 'puts', { meter: 2.2, renderer, ton: F.puts, k: 0.18, nor: 0.4, roughness: 0.93 }),
    takKant: STD({ color: F.tak, roughness: 0.45, metalness: 0.35 }),
    tak: texMaterial(THREE, 'tak-plat', { meter: 6, renderer, ton: F.tak, k: 0.35, nor: 1.3, roughness: 0.5, metalness: 0.3 }),
    // gavlarnas rundade takände: ljusare grå plåt som i renderingarna (bild05/06)
    takBage: texMaterial(THREE, 'tak-plat', { meter: 6, renderer, ton: '#9aa1a7', k: 0.3, nor: 0.8, roughness: 0.5, metalness: 0.25 }),
    takBageKant: STD({ color: '#8a9197', roughness: 0.42, metalness: 0.35 }),
    karm: STD({ color: F.fonsterkarm, roughness: 0.45, metalness: 0.4 }),
    bleck: STD({ color: '#3a3d40', roughness: 0.4, metalness: 0.55 }),
    dorr: STD({ color: '#34373b', roughness: 0.55, metalness: 0.15 }),
    markisKant: STD({ color: '#b39468', roughness: 0.45, metalness: 0.45 }),
    skarm: STD({ color: '#9a5530', map: traTextur({ antal: 4, lodrata: true, fro: 13, fog: 0, kontrast: 1.4 }), roughness: 0.75 }),
    dack: texMaterial(THREE, 'brygga', { meter: 1.6, renderer, ton: '#dcaa72', k: 0.55, nor: 0.7, roughness: 0.8 }),
    takdack: texMaterial(THREE, 'brygga', { meter: 1.6, renderer, ton: '#e0b07a', k: 0.55, nor: 0.7, roughness: 0.8 }),
    kajTra: texMaterial(THREE, 'brygga', { meter: 1.4, renderer, ton: '#d9b27a', k: 0.65, nor: 0.8, roughness: 0.8 }),
    trapp: texMaterial(THREE, 'marksten', { meter: 2.0, renderer, ton: '#e9e8e4', k: 0.12, nor: 0.3, roughness: 0.85 }),
    promenad: texMaterial(THREE, 'brygga', { meter: 1.1, renderer, ton: '#b8a283', k: 0.95, nor: 1.0, roughness: 0.85 }),
    sten: texMaterial(THREE, 'marksten', { meter: 2.0, renderer, ton: '#d6d3cd', k: 0.45, nor: 0.6, roughness: 0.9 }),
    // gatusidan: lugna storformatshällar (Bygg online granithall, 0,6 m plattor) på förgårdarna och bilplatserna,
    // körbanan i asfalt (grusfotot mörkt tonat, som Bygg onlines asfaltballast) bakom en kantsten i granit
    gata: texMaterial(THREE, 'granithall', { meter: 3.0, renderer, ton: '#cfccc6', k: 0.35, nor: 0.7, roughness: 0.88 }),
    asfalt: texMaterial(THREE, 'grus', { meter: 2.5, renderer, ton: '#4b4c55', k: 0.5, nor: 0.5, roughness: 0.92 }),
    kantsten: texMaterial(THREE, 'granit', { meter: 1.2, renderer, ton: '#b9b8b4', k: 0.25, nor: 0.5, roughness: 0.8 }),
    betong: STD({ color: '#bdbab4', map: putsKarta, roughness: 0.95 }),
    kruka: STD({ color: '#d9d7d2', map: putsKarta, roughness: 0.9 }),
    krukKant: STD({ color: '#f1f0ec', roughness: 0.7 }),
    marktack: STD({ color: '#4d8a2c', roughness: 1 }),
    jord: STD({ color: '#3b2d22', roughness: 1 }),
    sockel: STD({ color: '#8e8a83', roughness: 0.95, envMapIntensity: 0.6 }),
    karl1: STD({ color: '#2f5a37', roughness: 0.6 }),
    karl2: STD({ color: '#2a2b2d', roughness: 0.6 }),
    hack: texMaterial(THREE, 'grasfoto', { meter: 0.8, renderer, ton: '#41602f', k: 0.55, nor: 1, roughness: 0.95 }),
    gras: texMaterial(THREE, 'grasfoto', { meter: 3, renderer, ton: '#43592b', k: 0.45, nor: 0.5, roughness: 1 }),   // som radhus-miljos gräs
    blad1: STD({ color: '#3f7a2c', roughness: 0.85, side: THREE.DoubleSide }),
    blad2: STD({ color: '#5a9a34', roughness: 0.85, side: THREE.DoubleSide }),
    blad3: STD({ color: '#9c5a3c', roughness: 0.85 }),
    stolpe: STD({ color: '#2a2d30', roughness: 0.5, metalness: 0.5 }),
    lykta: STD({ color: '#fff4dc', emissive: '#ffbf6b', emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.9 }),
    bordsskiva: STD({ color: '#e7e3dc', roughness: 0.5 }),
    mobel: STD({ color: '#3b3e42', roughness: 0.7 }),
    racke: STD({ color: '#ecebe7', roughness: 0.35, metalness: 0.6 }),
    skrov: STD({ color: '#f5f5f2', roughness: 0.3, side: THREE.DoubleSide }),
    rand: STD({ color: '#1f3b4b', roughness: 0.35, side: THREE.DoubleSide }),
    batDack: STD({ color: '#c9a06a', map: traTextur({ antal: 16, fro: 41, fog: 0.9 }), roughness: 0.7, side: THREE.DoubleSide }),
    dyna: STD({ color: '#d8ccb6', roughness: 0.9 }),
    motor: STD({ color: '#2b2d30', roughness: 0.4, metalness: 0.3 }),
    krom: STD({ color: '#d9dde0', roughness: 0.2, metalness: 1 }),
    stam: STD({ color: '#5b4a3a', roughness: 0.95 }),
    krona: STD({ color: '#ffffff', roughness: 0.9 }),
  };
  // varldUv: uv räknas från världskoordinater (meter per ruta), så att brädor och fogar får rätt skala
  // (texMaterial-materialen vill ha uv i meter: skala 1, texturens repeat sköter storleken)
  const UVS = new Map([[mat.puts, 1], [mat.tak, 1], [mat.takBage, 1], [mat.skarm, 0.6], [mat.dack, 1], [mat.takdack, 1], [mat.kajTra, 1],
    [mat.sten, 1], [mat.gata, 1], [mat.asfalt, 1], [mat.kantsten, 1], [mat.hack, 1], [mat.sockel, 2], [mat.trapp, 1], [mat.promenad, 1], [mat.betong, 2.5], [mat.kruka, 2.5], [mat.gras, 1], [mat.batDack, 1.6]]);
  const glas = new THREE.MeshPhysicalMaterial({ color: '#465c58', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.44, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.8, specularIntensity: 1, ior: 1.52, specularIntensity: 1, ior: 1.5 });
  const rackeGlas = new THREE.MeshPhysicalMaterial({ color: '#a9dcb4', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 });
  const batGlas = STD({ color: '#1d2a30', roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.75 });
  const rumKarta = rumTextur();
  // rummet bakom glaset: en låda som bara syns inifrån (BackSide), så att man ser djup genom fönstren (som Bygg online)
  const rum = STD({ color: '#f2e8dc', map: rumKarta, emissive: '#ffcf96', emissiveMap: rumKarta, emissiveIntensity: 0, roughness: 0.95, side: THREE.BackSide, envMapIntensity: 0.45 });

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
  const UPP = new THREE.Vector3(0, 1, 0);
  const W = ANTAL * B;
  const KARM = 0.06, KDJ = 0.07, KN = -0.11;   // karmens bredd, djup och läge i smygen (lokalt n)

  // ---------- fasader ----------
  // kontur och hål i väggens lokala plan (u åt höger sett utifrån, v = y). n pekar ut.
  function fasad(origo, uAx, nAx, kontur, hal) {
    const mtx = new THREE.Matrix4().makeBasis(uAx, UPP, nAx).setPosition(origo);
    const form = new THREE.Shape(kontur.map(p => new THREE.Vector2(p[0], p[1])));
    hal.forEach(o => {
      const p = new THREE.Path();
      if (o.typ === 'rund') p.absarc(o.u0 + o.b / 2, o.v0 + o.b / 2, o.b / 2, 0, Math.PI * 2, true);
      else { p.moveTo(o.u0, o.v0); p.lineTo(o.u0, o.v0 + o.h); p.lineTo(o.u0 + o.b, o.v0 + o.h); p.lineTo(o.u0 + o.b, o.v0); p.lineTo(o.u0, o.v0); }
      form.holes.push(p);
    });
    geom(new THREE.ShapeGeometry(form, 40), mat.puts, mtx);
    hal.forEach(o => oppning(mtx, o));
  }

  // öppningsbara bågar och dörrar: klickytor och tillstånd (fylls av oppning, ritas som InstancedMesh längre ner)
  const OPPBARA = [];
  const PROXY_GEO = new THREE.BoxGeometry(1, 1, 1), PROXY_MAT = new THREE.MeshBasicMaterial({ visible: false });
  function oppning(M, o) {
    const { u0, v0, b, typ } = o, h = typ === 'rund' ? b : o.h, cu = u0 + b / 2, cv = v0 + h / 2;
    const L = (m, w, hh, d, u, v, n) => lada(m, w, hh, d, u, v, n, M);
    // skymmande "rum" bakom öppningen, per enhet (döljs när inredningen visas). Bakom entrédörren
    // ligger det djupare, så att bladet kan svänga in utan att gå igenom det.
    lada(rum, b + 0.3, h + 0.3, 1.4, cu, cv, -(T + 0.7), M, null, 'e' + o.enhet);
    if (typ === 'sk') { smyg(L, o, h); return skjutparti(o); }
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
    // Bågarna är öppningsbara (som Bygg online): varje båge blir lådor i tre InstancedMesh (karm, glas, krom),
    // ritade kring ett gångjärn. Vänster båge på vänster gångjärn, den högra (om två) på höger; inåtgående.
    const hela = [];
    for (let i = 0; i < rutor; i++) {
      const a = u0 + KARM + pw * i, c = a + pw, pc = (a + c) / 2, nedre = dorr ? 0.1 : SB * 1.2;
      const hoger = rutor > 1 && i === rutor - 1, hu = hoger ? c : a, hz = zb - 0.025;
      const bas = M.clone().multiply(new THREE.Matrix4().makeTranslation(hu, 0, hz));
      const bitar = [];
      const B2 = (m, w, hh, d, u, v, n) => bitar.push({ m, L: new THREE.Matrix4().compose(new THREE.Vector3(u - hu, v, n - hz), new THREE.Quaternion(), new THREE.Vector3(w, hh, d)) });
      B2('karm', pw, SB, 0.05, pc, yb1 - SB / 2, zb);
      B2('karm', pw, nedre, 0.05, pc, yb0 + nedre / 2, zb);
      B2('karm', SB, yb1 - yb0, 0.05, a + SB / 2, (yb0 + yb1) / 2, zb);
      B2('karm', SB, yb1 - yb0, 0.05, c - SB / 2, (yb0 + yb1) / 2, zb);
      const g0 = yb0 + nedre, g1 = yb1 - SB, GL = 0.014;
      B2('karm', pw - 2 * SB, GL, 0.012, pc, g1 - GL / 2, zb + 0.014);
      B2('karm', pw - 2 * SB, GL, 0.012, pc, g0 + GL / 2, zb + 0.014);
      B2('karm', GL, g1 - g0, 0.012, a + SB + GL / 2, (g0 + g1) / 2, zb + 0.014);
      B2('karm', GL, g1 - g0, 0.012, c - SB - GL / 2, (g0 + g1) / 2, zb + 0.014);
      B2('glas', pw - 2 * SB, g1 - g0, 0.008, pc, (g0 + g1) / 2, zb);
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
    OPPBARA.push({ typ: dorr ? 'glasdorr' : 'fonster', nr: o.enhet + 1, proxy: px, hela, t: 0, mal: 0, fran: 0, k: -1 });
  }
  function smyg(L, o, h) {   // smyg (fyra sidor, putsade)
    const { u0, v0, b } = o, cu = u0 + b / 2, cv = v0 + h / 2;
    L(mat.puts, b, 0.02, T, cu, v0 + h - 0.01, -T / 2);
    L(mat.puts, 0.02, h, T, u0 + 0.01, cv, -T / 2);
    L(mat.puts, 0.02, h, T, u0 + b - 0.01, cv, -T / 2);
    if (o.sill > 0.02) L(mat.puts, b, 0.02, T, cu, v0 + 0.01, -T / 2);
  }

  // ---------- rörliga delar: skjutpartiets skjutbåge och entrédörrens blad ----------
  // Byggs en gång (för Hus 1) och ritas som InstancedMesh per material, en instans per enhet.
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

  // Lyft-skjutdörr mot vattnet (världskoordinater, fasaden i z = D, ut = +z):
  // vänster fast båge (bred mittpost), skjutbågen i mitten på det inre spåret och höger fast båge.
  // Skjutbågen glider åt höger in bakom den högra fasta bågen.
  const SK = { KB: 0.075, zUt: D - 0.085, zIn: D - 0.15 };
  function skjutparti(o) {
    const { KB, zUt, zIn } = SK, x0 = o.u0, x1 = o.u0 + o.b, y0 = o.v0, y1 = o.v0 + o.h, k = o.enhet;
    const kz0 = D - 0.205, kz1 = D - 0.04;
    // karm: överstycke med spårkanal, sidostycken och låg tröskel
    blk(mat.karm, x0, y1 - KB, kz0, x1, y1, kz1);
    blk(mat.karm, x0, y0, kz0, x0 + KB, y1 - KB, kz1);
    blk(mat.karm, x1 - KB, y0, kz0, x1, y1 - KB, kz1);
    blk(mat.bleck, x0 - 0.01, y0 - 0.03, kz0 - 0.03, x1 + 0.01, y0 + 0.012, D + 0.035);   // tröskel ute–inne
    [zUt, zIn].forEach(z => blk(mat.krom, x0 + KB, y0 + 0.012, z - 0.005, x1 - KB, y0 + 0.028, z + 0.005));   // skenor
    // spårläppar under överstycket (bågarna går upp i kanalen)
    [kz0, zIn - 0.034, zUt + 0.03 - 0.006 + 0.0].forEach(z => blk(mat.karm, x0 + KB, y1 - KB - 0.03, z, x1 - KB, y1 - KB, z + 0.008));
    blk(mat.karm, x0 + KB, y1 - KB - 0.03, zUt + 0.034, x1 - KB, y1 - KB, kz1);
    const xa = x0 + KB, pw = (x1 - KB - xa) / 3, by0 = y0 + 0.028, by1 = y1 - KB - 0.006;
    // fasta bågar på det yttre spåret; den vänstra har en bred stolpe mot skjutbågen (som i renderingarna)
    bage((m, g) => lagg(g, m), xa, xa + pw, by0, by1, zUt, 0.06, 0.1);
    bage((m, g) => lagg(g, m), xa + 2 * pw, x1 - KB, by0, by1, zUt, 0.055, 0.06);
    // skjutbågen: bara en gång, för Hus 1 (instanseras)
    if (k === 0) {
      const G = rorliga.skjut, ut = (m, g) => rlagg(G, g, m);
      const sl = xa + pw - 0.05, sr = xa + 2 * pw + 0.04;
      bage(ut, sl, sr, by0, by1, zIn, 0.055, 0.055);
      // utvändigt: smalt draghandtag i rostfritt (får plats i spalten mot den fasta bågen)
      const hx = sl + 0.1;
      rblk(G, mat.krom, hx - 0.012, y0 + 0.85, zIn + 0.025, hx + 0.012, y0 + 1.35, zIn + 0.036);
      // invändigt: lyft-skjutdörrens spak och ett lodrätt grepp på distanser
      rblk(G, mat.krom, hx - 0.03, y0 + 0.98, zIn - 0.03, hx + 0.03, y0 + 1.16, zIn - 0.025);
      rcyl(G, mat.krom, 0.011, V(hx, y0 + 1.1, zIn - 0.03), V(hx, y0 + 1.1, zIn - 0.07));
      rcyl(G, mat.krom, 0.011, V(hx, y0 + 1.1, zIn - 0.07), V(hx, y0 + 0.86, zIn - 0.07));
      // hjulvagn/bottenprofil syns som en mörk list
      rblk(G, mat.bleck, sl + 0.02, by0 - 0.006, zIn - 0.02, sr - 0.02, by0 + 0.004, zIn + 0.02);
      SK.slag = (x1 - KB - 0.006) - sr;        // hur långt bågen kan glida
      SK.mitt = (xa + pw + (sl + SK.slag)) / 2 - x0;   // fria öppningens mitt (lokalt, från hålets vänsterkant)
      SK.fri = sl + SK.slag - (xa + pw);
      SK.u0 = x0;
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
  fasad(new THREE.Vector3(0, 0, D), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), [[0, 0], [W, 0], [W, DT], [0, DT]], halVatten);
  fasad(new THREE.Vector3(W, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), [[0, 0], [W, 0], [W, DT], [0, DT]], halGata);
  // takvåningens väggar
  fasad(new THREE.Vector3(0, 0, Z3B), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), [[0, V3], [W, V3], [W, takUnder(Z3B) + 0.04], [0, takUnder(Z3B) + 0.04]], halVattenTop);
  fasad(new THREE.Vector3(W, 0, Z3A), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), [[0, V3], [W, V3], [W, takUnder(Z3A) + 0.04], [0, takUnder(Z3A) + 0.04]], halGataTop);
  // gavlar: lokalt u längs z från gatan (Hus 1) resp. från vattnet (Hus 9)
  const gavelKontur = (fr) => {   // fr(z) → lokalt u
    const p = [[0, 0], [D, 0], [D, DT], [Z3B, DT], [Z3B, takUnder(Z3B) + 0.04], [Z3A, takUnder(Z3A) + 0.04], [Z3A, DT], [0, DT]];
    const q = p.map(([z, y]) => [fr(z), y]);
    return fr(D) < fr(0) ? q.reverse() : q;
  };
  const gavelHal = (k, fr) => OPPNINGAR.gavel.map(o => {
    const a = fr(o.u), b2 = fr(o.u + o.b);
    return { ...o, enhet: k, u0: Math.min(a, b2), v0: PLAN[o.plan].golv + o.sill };
  });
  fasad(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), gavelKontur(z => z), gavelHal(0, z => z));
  fasad(new THREE.Vector3(W, 0, D), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), gavelKontur(z => D - z), gavelHal(ANTAL - 1, z => D - z));

  // bröstning runt takterrasserna, med plåtavtäckning
  const brost = (x0, z0, x1, z1) => {
    blk(mat.puts, x0, DT, z0, x1, VT, z1);
    blk(mat.bleck, x0 - (x0 === 0 ? 0.03 : 0), VT, z0 - (z0 === 0 ? 0.03 : 0), x1 + (x1 === W ? 0.03 : 0), VT + 0.03, z1 + (z1 === D ? 0.03 : 0));
  };
  brost(0, 0, W, T); brost(0, D - T, W, D);
  brost(0, T, T, Z3A); brost(W - T, T, W, Z3A); brost(0, Z3B, T, D - T); brost(W - T, Z3B, W, D - T);
  // takterrassernas trädäck
  blk(mat.takdack, T, DT - 0.1, T, W - T, DT, Z3A - 0.002);
  blk(mat.takdack, T, DT - 0.1, Z3B + 0.002, W - T, DT, D - T);

  // ---------- tak: låg pulpet med falsad plåt, rundad över gavlarna (som i bild05/06) ----------
  // Takskivan slutar i x = KX0 / KX1; därifrån böjer en kvartscirkel (radie RK) ner över gaveln:
  // utsprånget blir RK − 0,2 = 0,4 m utanför gavelns liv och böjen når RK under takets ovansida.
  const RK = 0.6, KX0 = 0.2, KX1 = W - 0.2;
  {
    const len = (ZT1 - ZT0) / Math.cos(vinkel);
    const mid = (ZT0 + ZT1) / 2, yMid = (takOver(mid) + takUnder(mid)) / 2, TJv = TJ / Math.cos(vinkel);
    lada(mat.tak, KX1 - KX0, TJ, len, (KX0 + KX1) / 2, yMid, mid, null, [vinkel, 0, 0]);
    // vattenbräda och hängränna vid takfoten, nockbräda mot gatan (underkant = takskivans underkant)
    const yF = takOver(ZT1), yN = takOver(ZT0);
    blk(mat.takKant, KX0, yF - TJv, ZT1, KX1, yF + 0.01, ZT1 + 0.025);
    blk(mat.takKant, KX0, yN - TJv, ZT0 - 0.025, KX1, yN + 0.01, ZT0);
    const RX0 = KX0 - RK + 0.06, RX1 = KX1 + RK - 0.06;
    const ranna = new THREE.CylinderGeometry(0.07, 0.07, RX1 - RX0, 12, 1, false, 0, Math.PI);
    ranna.rotateZ(Math.PI / 2); ranna.rotateX(-Math.PI / 2); ranna.translate((RX0 + RX1) / 2, yF - TJ + 0.02, ZT1 + 0.1);
    lagg(ranna, mat.takKant);
    // nockplåt över takets höga kant mot gatan (vikt över kanten och ner över nockbrädan) och
    // fotplåt med droppnäsa vid takfoten mot vattnet (som Bygg onlines vindskivor och takfotsplåt)
    blk(mat.takKant, KX0, yN - 0.005, ZT0 - 0.045, KX1, yN + 0.02, ZT0 + 0.16);
    blk(mat.takKant, KX0, yN - 0.09, ZT0 - 0.045, KX1, yN + 0.02, ZT0 - 0.028);
    blk(mat.takKant, KX0, yF - 0.03, ZT1 - 0.12, KX1, yF + 0.012, ZT1 + 0.035);
    blk(mat.takKant, KX0, yF - TJv - 0.04, ZT1 + 0.025, KX1, yF - 0.02, ZT1 + 0.04);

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

  // ---------- stuprör: från hängrännan ner längs takvåningens vattenvägg till terrassen ----------
  {
    const yG = takOver(ZT1) - TJ - 0.06, zG = ZT1 + 0.1, zV = Z3B + 0.065, R = 0.045;
    const ror = (a, b2, r = R, m = mat.takKant) => {
      const d = b2.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 12);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPP, d.normalize())); g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2); lagg(g, m);
    };
    for (let k = 0; k < ANTAL; k++) {
      const x = k * B + 0.42, V3v = (y, z) => new THREE.Vector3(x, y, z);
      ror(V3v(yG + 0.06, zG), V3v(yG - 0.12, zG));                  // utkastare
      ror(V3v(yG - 0.12, zG), V3v(yG - 0.42, zV));                  // böj in mot väggen
      ror(V3v(yG - 0.42, zV), V3v(DT + 0.16, zV));                  // lodrätt
      ror(V3v(DT + 0.16, zV), V3v(DT + 0.03, zV + 0.14));           // utkastare mot däcket
      [DT + 0.5, (DT + yG) / 2].forEach(y => { ror(V3v(y - 0.02, zV), V3v(y + 0.02, zV), R + 0.008); lada(mat.takKant, 0.02, 0.03, 0.06, x, y, Z3B + 0.03); });
    }
  }

  // ---------- terrassernas avvattning: spygatt genom bröstningen, rännkupa och stuprör ner till marken ----------
  // på gatusidan och vattensidan, vid lägenhetsgränsen (inte där skärmar, häckar eller bilplatser står)
  {
    const R = 0.045;
    const ror = (a, b2, r = R) => {
      const d = b2.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 12);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPP, d.normalize())); g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2); lagg(g, mat.takKant);
    };
    for (let k = 0; k < ANTAL; k++) for (const [zv, s] of [[-0.07, -1], [D + 0.07, 1]]) {
      const x = k * B + (s < 0 ? 5.38 : 0.3), zf = s < 0 ? 0 : D, yTop = DT - 0.05;
      blk(mat.takKant, x - 0.06, DT + 0.02, zf + s * -0.02, x + 0.06, DT + 0.08, zf + s * 0.09);              // spygatt
      blk(mat.takKant, x - 0.1, yTop - 0.22, zf + s * 0.005, x + 0.1, yTop, zf + s * 0.15);                  // rännkupa
      ror(new THREE.Vector3(x, yTop - 0.22, zv), new THREE.Vector3(x, 0.22, zv));
      ror(new THREE.Vector3(x, 0.22, zv), new THREE.Vector3(x, 0.06, zv + s * 0.14));                        // utkastare
      for (const y of [1.2, 3.0, 4.6]) blk(mat.takKant, x - 0.055, y - 0.015, zf + s * 0.002, x + 0.055, y + 0.015, zf + s * 0.12);   // svep
    }
  }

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
  for (let k = 0; k < ANTAL; k++) {
    const a = k * B + 0.05, b2 = (k + 1) * B - 0.05;
    racke(a, T / 2, b2, T / 2, VT + 0.03);
    racke(a, D - T / 2, b2, D - T / 2, VT + 0.03);
  }
  for (let k = 0; k <= ANTAL; k++) {
    const x = k === 0 ? T / 2 : k === ANTAL ? W - T / 2 : k * B, y0 = k === 0 || k === ANTAL ? VT + 0.03 : DT;
    racke(x, T + 0.02, x, Z3A - 0.05, y0);
    racke(x, Z3B + 0.05, x, D - T - 0.02, y0);
  }

  // ---------- markiser (tunna skärmtak) över glaspartierna ----------
  const sk = OPPNINGAR.vatten.find(o => o.typ === 'sk');
  // som i ref-terrass: grå skärmtak med falsad plåt (samma som taket), lätt fall utåt,
  // mörk plåtkant runt om och två infällda spotlights under
  const MF = 0.16;   // fallet (rad)
  for (let k = 0; k < ANTAL; k++) {
    const cx = k * B + sk.u + sk.b / 2, M = UTE.markis, L = M.djup / Math.cos(MF);
    const cz = D + M.djup / 2, cy = M.y - Math.tan(MF) * M.djup / 2;
    lada(mat.tak, M.b, 0.07, L, cx, cy, cz, null, [MF, 0, 0]);                                   // skivan (falsad ovansida)
    lada(mat.takKant, M.b + 0.03, 0.11, 0.025, cx, cy - Math.tan(MF) * L / 2 - 0.01, D + M.djup + 0.012, null, [0, 0, 0]);   // framkant
    [-1, 1].forEach(s2 => lada(mat.takKant, 0.015, 0.11, L, cx + s2 * (M.b / 2 + 0.008), cy - 0.01, cz, null, [MF, 0, 0]));   // sidokanter
    blk(mat.takKant, cx - M.b / 2, M.y - 0.04, D, cx + M.b / 2, M.y + 0.08, D + 0.05);           // vägganslutning
    [-1, 1].forEach(s2 => {
      const zz = D + M.djup * 0.5, yy = M.y - Math.tan(MF) * M.djup * 0.5 - 0.04;
      const g = new THREE.CylinderGeometry(0.04, 0.04, 0.012, 14); g.rotateX(MF); g.translate(cx + s2 * M.b * 0.25, yy - 0.002, zz); lagg(g, mat.lykta);
    });
  }

  // ---------- markplan vid vattnet (som ref-terrass.webp) ----------
  // däck D..ZDK, ljus plattgång med planteringar ZDK..ZP (däckets nivå), trappor ner till en
  // strandpromenad i trä ZP..ZK1 (kajens nivå) med träkant ner i vattnet.
  const ZK0 = UTE.kaj.z0, ZK1 = UTE.kaj.z1, ZDK = D + 2.6, ZP = D + 4.3;
  const XU0 = -24, XU1 = W + 24;
  blk(mat.betong, 0, KAJ_Y, D, W, DACK_Y - 0.05, ZP);                    // terrassens bas (mur mot promenaden)
  blk(mat.dack, 0, DACK_Y - 0.05, D, W, DACK_Y, ZDK);                    // trädäck
  blk(mat.sten, 0, DACK_Y - 0.05, ZDK, W, DACK_Y, ZP);                   // plattgång
  blk(mat.trapp, -0.02, DACK_Y - 0.06, ZP - 0.06, W + 0.02, DACK_Y + 0.01, ZP + 0.03);   // kantsten
  blk(mat.betong, XU0, KAJ_Y - 1.2, ZP, XU1, KAJ_Y - 0.07, ZK1);          // promenadens stomme
  // strandpromenaden: plankor längs raden (uv vänds så att brädorna löper i x)
  blk(mat.promenad, XU0, KAJ_Y - 0.07, ZP, XU1, KAJ_Y, ZK1).userData.bytUv = true;
  // träkant ner i vattnet, med hammarband
  blk(mat.kajTra, XU0, UTE.kaj.vattenYta - 0.9, ZK1, XU1, KAJ_Y - 0.02, ZK1 + 0.08);
  blk(mat.kajTra, XU0, KAJ_Y - 0.06, ZK1 - 0.02, XU1, KAJ_Y + 0.02, ZK1 + 0.1).userData.bytUv = true;
  // kajens ändar: träkanten går runt hörnet och hela gaveln (ingen bar betong mot stranden), med hammarband överst
  [[XU0 - 0.08, XU0], [XU1, XU1 + 0.08]].forEach(([xa, xb]) => {
    blk(mat.kajTra, xa, UTE.kaj.vattenYta - 0.9, ZP - 0.02, xb, KAJ_Y - 0.02, ZK1 + 0.08);
    blk(mat.kajTra, Math.min(xa, xb) - 0.02, KAJ_Y - 0.06, ZP - 0.04, Math.max(xa, xb) + 0.02, KAJ_Y + 0.02, ZK1 + 0.1);
  });
  // trappor ner till kajen: vid gräns 1, 3, 5, 7 och vid Hus 9:s högra kant
  const trappX = [1, 3, 5, 7].map(k => k * B).concat([W - 1.6]);
  const TB = 3.0;
  trappX.forEach(cx => {
    // tre ljusa steg (0,15 m) ner till promenaden, med en liten näsa på varje steg
    for (let i = 0; i < 2; i++) {
      blk(mat.trapp, cx - TB / 2, KAJ_Y, ZP, cx + TB / 2, DACK_Y - 0.15 * (i + 1), ZP + 0.4 * (i + 1));
    }
    // vangar
    [-1, 1].forEach(s => blk(mat.trapp, cx + s * (TB / 2 + 0.09) - 0.09, KAJ_Y, ZP, cx + s * (TB / 2 + 0.09) + 0.09, DACK_Y + 0.02, ZP + 0.8));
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

  // ---------- växter ----------
  const rnd = brus(101);
  function klump(detalj = 1, fro = 1) {
    let g = new THREE.IcosahedronGeometry(1, detalj); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = mergeVertices(g);
    const p = g.attributes.position, r = brus(fro);
    const fas = [r() * 6, r() * 6, r() * 6];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const s = 1 + 0.16 * Math.sin(x * 3.1 + fas[0]) * Math.sin(y * 2.7 + fas[1]) + 0.1 * Math.sin(z * 4.3 + fas[2]) + (r() - 0.5) * 0.08;
      p.setXYZ(i, x * s, y * s * 0.85, z * s);
    }
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
    return g;
  }
  const klumpar = [1, 2, 3, 4].map(f => klump(2, f));
  function buske(x, y, z, s, material) {
    const g = klumpar[Math.floor(rnd() * 4)].clone();
    g.scale(s * (0.9 + rnd() * 0.3), s * (0.8 + rnd() * 0.5), s * (0.9 + rnd() * 0.3)); g.rotateY(rnd() * 6); g.translate(x, y, z);
    lagg(g, material);
  }
  function blad(x, y, z, hojd, material) {   // högt gräs/blad som spretar
    const g = new THREE.ConeGeometry(0.035, hojd, 4); g.translate(0, hojd / 2, 0);
    g.rotateZ((rnd() - 0.5) * 0.7); g.rotateX((rnd() - 0.5) * 0.7); g.translate(x, y, z); lagg(g, material);
  }
  // ormbunke: böjda, avsmalnande blad (dubbelsidiga) som spretar ut från mitten
  const frondGeo = (() => {
    const L = 1, n = 8, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = 0.11 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.01, y = Math.sin(t * 1.25) * 0.75 * L, z = t * L * 0.75 - t * t * 0.1;
      const yb = y - t * t * 0.35;   // spetsen hänger
      pos.push(-w, yb, z, w, yb, z);
      if (i) { const a = 2 * i - 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    return g;
  })();
  function ormbunke(x, y, z, s, material) {
    const n = 7 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const g = frondGeo.clone(); const sk = s * (0.75 + rnd() * 0.5);
      g.scale(sk, sk * (0.8 + rnd() * 0.5), sk); g.rotateY((i / n) * Math.PI * 2 + rnd() * 0.5); g.translate(x, y, z); lagg(g, material);
    }
  }
  function plantering(x0, x1, z0, z1, y0, hk = 0.5) {
    blk(mat.kruka, x0, y0, z0, x1, y0 + hk - 0.04, z1);
    // ljus kant runt om, lite utstickande
    blk(mat.krukKant, x0 - 0.02, y0 + hk - 0.04, z0 - 0.02, x1 + 0.02, y0 + hk, z0 + 0.08);
    blk(mat.krukKant, x0 - 0.02, y0 + hk - 0.04, z1 - 0.08, x1 + 0.02, y0 + hk, z1 + 0.02);
    blk(mat.krukKant, x0 - 0.02, y0 + hk - 0.04, z0 + 0.08, x0 + 0.08, y0 + hk, z1 - 0.08);
    blk(mat.krukKant, x1 - 0.08, y0 + hk - 0.04, z0 + 0.08, x1 + 0.02, y0 + hk, z1 - 0.08);
    blk(mat.marktack, x0 + 0.08, y0 + hk - 0.06, z0 + 0.08, x1 - 0.08, y0 + hk - 0.02, z1 - 0.08);
    const n = Math.max(2, Math.round((x1 - x0) / 0.36));
    for (let i = 0; i < n; i++) {
      const x = x0 + 0.25 + (x1 - x0 - 0.5) * (i + 0.2 + rnd() * 0.6) / n, z = (z0 + z1) / 2 + (rnd() - 0.5) * (z1 - z0 - 0.45);
      ormbunke(x, y0 + hk - 0.03, z, 0.75 + rnd() * 0.35, rnd() > 0.4 ? mat.blad2 : mat.blad1);
      if (rnd() > 0.55) buske(x + (rnd() - 0.5) * 0.3, y0 + hk + 0.08, z + (rnd() - 0.5) * 0.2, 0.2 + rnd() * 0.08, mat.blad1);
      if (rnd() > 0.6) blad(x + (rnd() - 0.5) * 0.3, y0 + hk, z + (rnd() - 0.5) * 0.2, 0.7 + rnd() * 0.5, rnd() > 0.5 ? mat.blad3 : mat.blad2);
    }
  }
  fria.forEach(([a, b2]) => plantering(a + 0.05, b2 - 0.05, ZDK + 0.1, ZDK + 1.3, DACK_Y, 0.55));

  // ---------- lyktstolpar ----------
  function lyktstolpe(x, y, z) {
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
      const m = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), -0.16);
      g.applyMatrix4(m); g.translate(x, y + 3.73, z); lagg(g, mat.stolpe);
    }
    C(0.0, 0.27, 0.2, 3.97, mat.stolpe, 6); C(0.24, 0.24, 0.03, 3.96, mat.stolpe, 6);
    C(0.012, 0.03, 0.16, 4.17, mat.stolpe, 6);
    const kn = new THREE.SphereGeometry(0.035, 8, 6); kn.translate(x, y + 4.36, z); lagg(kn, mat.stolpe);
  }
  lyktX.forEach(x => lyktstolpe(x, DACK_Y, ZP - 0.4));

  // ---------- trädäckets skärmar: rostbruna lodräta ribbor mellan uteplatserna ----------
  const S = UTE.skarm;
  for (let k = 0; k <= ANTAL; k++) {
    const x = k === 0 ? 0.06 : k === ANTAL ? W - 0.06 : k * B;
    const z0 = D + 0.02, z1 = D + S.djup, y0 = DACK_Y, y1 = DACK_Y + S.h;
    blk(mat.skarm, x - 0.035, y0, z1 - 0.07, x + 0.035, y1, z1);                 // stolpe ytterst
    blk(mat.skarm, x - 0.03, y1 - 0.06, z0, x + 0.03, y1, z1);                   // överliggare
    blk(mat.skarm, x - 0.03, y0 + 0.08, z0, x + 0.03, y0 + 0.14, z1);            // underliggare
    // ribborna står lite vridna (som en jalusi på högkant)
    for (let z = z0 + 0.06; z < z1 - 0.1; z += 0.1) lada(mat.skarm, 0.022, S.h - 0.08, 0.07, x, (y0 + y1 - 0.06) / 2 + 0.02, z + 0.035, null, [0, 0.5, 0]);
  }

  // ---------- trädgårdsmöbler ----------
  function stol(x, y, z, rot) {
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
    lada(mat.mobel, 0.46, 0.06, 0.46, 0, 0.45, 0, m);
    lada(mat.mobel, 0.46, 0.5, 0.05, 0, 0.72, -0.21, m, [-0.12, 0, 0]);
    [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([a, c]) => lada(mat.mobel, 0.035, 0.44, 0.035, a, 0.22, c, m));
  }
  function solstol(x, y, z, rot) {   // solstol/vilstol i ljust trä med dyna, ryggen mot huset
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
    lada(mat.bordsskiva, 0.6, 0.05, 1.25, 0, 0.32, 0.25, m);
    lada(mat.dyna, 0.56, 0.06, 1.2, 0, 0.375, 0.25, m);
    lada(mat.bordsskiva, 0.6, 0.05, 0.75, 0, 0.6, -0.55, m, [0.85, 0, 0]);
    lada(mat.dyna, 0.56, 0.05, 0.7, 0, 0.62, -0.52, m, [0.85, 0, 0]);
    [[-0.27, 0.8], [0.27, 0.8], [-0.27, -0.3], [0.27, -0.3]].forEach(([a, c]) => lada(mat.mobel, 0.04, 0.3, 0.04, a, 0.15, c, m));
  }
  function bord(x, y, z, l, d, stolar) {
    blk(mat.bordsskiva, x - l / 2, y + 0.72, z - d / 2, x + l / 2, y + 0.76, z + d / 2);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, c]) => blk(mat.mobel, x + a * (l / 2 - 0.08) - 0.025, y, z + c * (d / 2 - 0.08) - 0.025, x + a * (l / 2 - 0.08) + 0.025, y + 0.72, z + c * (d / 2 - 0.08) + 0.025));
    const n = Math.max(1, Math.round(l / 0.65));
    for (let i = 0; i < n; i++) {
      const sx = x - l / 2 + l * (i + 0.5) / n;
      stol(sx, y, z - d / 2 - 0.22, 0); stol(sx, y, z + d / 2 + 0.22, Math.PI);
    }
    if (stolar > 0) { stol(x - l / 2 - 0.3, y, z, Math.PI / 2); stol(x + l / 2 + 0.3, y, z, -Math.PI / 2); }
  }
  for (let k = 0; k < ANTAL; k++) {
    bord(k * B + 3.4, DACK_Y, D + 1.3, 1.5, 0.8, 1);
    solstol(k * B + 0.75, DACK_Y, D + 1.25, 0.15);
    bord(k * B + 2.6, DT, (Z3B + D) / 2 + 0.1, 2.0, 0.85, 1);   // långbord på takterrassen mot vattnet
  }

  // ---------- gatan, gräset och gavelgångarna ----------
  const ZG0 = UTE.gata.z0;
  blk(mat.gata, -2, -0.3, ZG0, W + 2, 0, 0);                            // gatans plattor
  blk(mat.gata, -2, -0.3, -0.0, 0, 0, ZP);                             // gång längs gaveln Hus 1
  blk(mat.gata, W, -0.3, -0.0, W + 2, 0, ZP);                          // gång längs gaveln Hus 9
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
  blk(mat.kantsten, PX0, -0.3, ZG0 - 0.15, -2, 0.003, ZP);
  blk(mat.kantsten, W + 2, -0.3, ZG0 - 0.15, PX1, 0.003, ZP);
  // körbanans ändar: kantsten i samma låga höjd
  // (inga tvärgående kantstenar över körbanan i gavlarna: radens asfalt går jäms med miljöns gata)
  // körbanan framför parkeringen ritas av radhus-miljos gata (samma asfalt, linjer och kantsten hela vägen fram till parkeringens kantsten)
  blk(mat.kantsten, -2, -0.3, ZG0 - 0.15, W + 2, 0.003, ZG0);   // kantsten
  // bilplatserna: vita målade linjer (0,1 m) mellan platserna, bilen mitt i rutan (bil x = k·B + 3,55)
  {
    const LINJE = STD({ color: '#eceae4', roughness: 0.7 });
    for (let k = 0; k <= ANTAL; k++) { const x = k * B + 3.55 - 1.5 - (k === ANTAL ? 0 : 0); if (x < -1.9 || x > W + 1.9) continue; blk(LINJE, x - 0.05, 0, ZG0 + 0.25, x + 0.05, 0.004, -1.2); }
    for (let k = 0; k < ANTAL; k++) { const x = k * B + 3.55 + 1.5; blk(LINJE, x - 0.05, 0, ZG0 + 0.25, x + 0.05, 0.004, -1.2); }
    // kantstenens fogar: mörka 6 mm fogar var 1,0 m
    const FOG = STD({ color: '#6c6b68', roughness: 0.9 });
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
  for (let k = 0; k < ANTAL; k++) {
    const x0 = k * B, cx = x0 + dorr.u + dorr.b / 2, xa = cx - dorr.b / 2, xb = cx + dorr.b / 2;
    // entrésteg i ljus sten med en liten näsa, och dörrmatta
    blk(mat.trapp, cx - 0.85, -0.02, -0.75, cx + 0.85, PLAN[0].golv - 0.005, 0);
    blk(mat.mobel, cx - 0.4, PLAN[0].golv - 0.005, -0.62, cx + 0.4, PLAN[0].golv + 0.006, -0.12);
    // entrétak: tunn skiva med falsad plåt och mörk kant, på två konsoler
    const ty = PLAN[0].golv + dorr.h + 0.32;
    lada(mat.tak, 1.6, 0.06, 0.95, cx, ty, -0.475, null, [-0.06, 0, 0]);
    blk(mat.takKant, cx - 0.815, ty - 0.08, -0.97, cx + 0.815, ty + 0.03, -0.95);
    [-1, 1].forEach(s2 => blk(mat.takKant, cx + s2 * 0.8 - 0.01, ty - 0.08, -0.95, cx + s2 * 0.8 + 0.01, ty + 0.04, 0));
    blk(mat.takKant, cx - 0.8, ty - 0.05, -0.05, cx + 0.8, ty + 0.06, 0);
    // vägglykta på låssidan (ute ur entrétakets kant)
    const lx = xa - 0.35;
    blk(mat.stolpe, lx - 0.07, 1.75, -0.1, lx + 0.07, 2.05, 0);
    blk(mat.lykta, lx - 0.05, 1.79, -0.11, lx + 0.05, 2.01, -0.09);
    // husnummer (rätt siffra ur atlasen) bredvid dörren på gångjärnssidan
    {
      const g = new THREE.PlaneGeometry(0.16, 0.24); g.rotateY(Math.PI); g.translate(xb + 0.3, 1.75, -0.012);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 9);
      g.userData.egenUv = true; lagg(g, nummerMat);
      blk(mat.krom, xb + 0.21, 1.62, -0.01, xb + 0.39, 1.88, -0.004);
    }
    // brevlåda på väggen, under lyktan
    blk(mat.mobel, lx - 0.17, 0.95, -0.12, lx + 0.17, 1.35, 0);
    blk(mat.krom, lx - 0.12, 1.27, -0.125, lx + 0.12, 1.29, -0.118);
    // två sopkärl (grönt och svart) i ett enkelt skärmskydd mellan dörren och matplatsens fönster
    const sx = xb + 0.55;
    [[0, mat.karl1], [0.62, mat.karl2]].forEach(([dx, m]) => {
      const x = sx + dx;
      blk(m, x, 0.06, -0.75, x + 0.58, 1.0, -0.1);
      blk(m, x - 0.01, 1.0, -0.78, x + 0.59, 1.05, -0.08);
      const h = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10); h.rotateZ(Math.PI / 2); h.translate(x + 0.08, 0.07, -0.12); lagg(h, mat.mobel);
      const h2 = h.clone(); h2.translate(0.42, 0, 0); lagg(h2, mat.mobel);
    });
    // sockel längs gatufasaden (gjuten betong, lite utanför putsen)
    [[x0, xa - 0.03], [xb + 0.03, x0 + B]].forEach(([a, b2]) => blk(sockel, a, -0.04, -0.02, b2, 0.22, 0));
    // låg häck mellan uteplatserna/bilplatserna på gatusidan (inte vid Hus 1:s gavel, där går gången)
    if (k > 0) {
      const g = new RoundedBoxGeometry(0.36, 0.9, 3.1, 2, 0.12); g.translate(x0 + 0.08, 0.45, -2.95); lagg(g, mat.hack);
    }
  }
  // sockeln på gavlarna
  blk(sockel, -0.02, -0.04, 0, 0, 0.22, D); blk(sockel, W, -0.04, 0, W + 0.02, 0.22, D);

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
    const L = 8.6, Wb = 2.9, H = 1.35, { ring } = skrov(L, Wb, H, mtx);
    rundLada(mat.skrov, 2.6, 0.55, 2.3, -0.4, H + 0.3, 0, mtx, 0.12);        // hyttens underdel
    rundLada(mat.skrov, 2.2, 0.08, 2.2, -0.75, H + 1.12, 0, mtx, 0.03);      // hardtop
    lada(batGlas, 1.9, 0.55, 2.12, -0.7, H + 0.82, 0, mtx);                  // sidorutor
    lada(batGlas, 0.05, 0.78, 2.12, 0.62, H + 0.82, 0, mtx, [0, 0, 0.75]);  // vindruta, lutad
    [-1, 1].forEach(s => lada(mat.skrov, 0.07, 0.78, 0.06, 0.62, H + 0.82, s * 1.08, mtx, [0, 0, 0.75]));  // vindrutans stolpar
    lada(mat.batDack, 1.6, 0.06, Wb * 0.85, -L / 2 - 0.4, 0.35, 0, mtx);     // badbrygga
    rundLada(mat.dyna, 1.2, 0.18, 2.0, -L / 2 + 1.1, H + 0.1, 0, mtx, 0.06); // soffa i sittbrunnen
    relingsror(ring, mtx, 17, H);
    // fendrar mot kajen
    [-2, 0, 2].forEach(x => { const g = new THREE.CapsuleGeometry(0.1, 0.35, 4, 8); g.translate(x, H * 0.7, -Wb / 2 - 0.08); geom(g, mat.rand, mtx); });
  }
  // 2: öppen daycruiser med utombordare, lite snett ut från kajen
  {
    const mtx = new THREE.Matrix4().makeRotationY(0.5).setPosition(4.55 * B, batY - 0.32, ZK1 + 4.2);
    const L = 6.6, Wb = 2.45, H = 1.0, { ring } = skrov(L, Wb, H, mtx);
    rundLada(mat.skrov, 0.9, 0.8, 0.8, 0.3, H + 0.35, -0.3, mtx, 0.1);       // styrpulpet
    lada(batGlas, 0.04, 0.35, 0.9, 0.78, H + 0.9, -0.3, mtx, [0, 0, 0.6]);  // vindskydd
    rundLada(mat.dyna, 1.4, 0.2, 2.0, -L / 2 + 1.0, H + 0.12, 0, mtx, 0.07); // aktersoffa
    rundLada(mat.dyna, 1.3, 0.14, 1.4, L / 2 - 1.45, H + 0.26, 0, mtx, 0.06);// fördyna
    rundLada(mat.dyna, 0.55, 0.45, 0.6, -0.6, H + 0.2, -0.3, mtx, 0.06);     // förarstol
    rundLada(mat.motor, 0.5, 0.75, 0.42, -L / 2 - 0.25, H + 0.1, 0, mtx, 0.1);// utombordare
    lada(mat.motor, 0.14, 0.9, 0.1, -L / 2 - 0.22, H - 0.65, 0, mtx);
    relingsror(ring, mtx, 20, H);
  }

  lagNyckel = '';
  // ---------- träd (instansade, mjuka kronor) ----------
  const tradPos = [
    [-9, -3], [-13, 3], [-9.5, 9.5], [-17, -4], [-14, 13], [-20, 8], [-7.5, 16],
    [W + 9, -2], [W + 13, 5], [W + 9.5, 11], [W + 17, -5], [W + 15, 14], [W + 20, 8], [W + 7.5, 16.2],
    [-4, -21], [16, -21], [27, -22.5], [37, -21], [47, -22.5], [56, -21], [-12, -22.5], [62, -22.5],   // bortom gatan och trottoaren (z ≈ −21)
  ];
  {
    const n = tradPos.length;
    const kronGeo = (() => {
      const gs = [[0, 0.1, 0, 0.7], [0.62, -0.2, 0.25, 0.55], [-0.55, -0.15, -0.3, 0.58], [0.1, 0.55, -0.1, 0.5], [-0.25, -0.3, 0.6, 0.52],
        [0.35, 0.2, -0.6, 0.5], [-0.6, 0.3, 0.35, 0.48], [0.55, 0.35, 0.45, 0.42], [-0.1, -0.5, -0.1, 0.5]].map(([x, y, z, s], i) => {
        const g = klump(2, 50 + i); g.scale(s, s, s); g.translate(x, y, z); return g;
      });
      return mergeGeometries(gs);
    })();
    const stamGeo = new THREE.CylinderGeometry(0.12, 0.2, 1, 8); stamGeo.translate(0, 0.5, 0);
    const kron = new THREE.InstancedMesh(kronGeo, mat.krona, n), stam = new THREE.InstancedMesh(stamGeo, mat.stam, n);
    kron.name = 'ute-trad-krona'; stam.name = 'ute-trad-stam';
    const r = brus(77), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    tradPos.forEach(([x, z], i) => {
      const y0 = z < -20 ? -0.3 : 0;   // gatusidans träd står på den lägre marken
      const h = 2.4 + r() * 1.4, s = 2.2 + r() * 1.0;
      m.compose(new THREE.Vector3(x, y0, z), q, new THREE.Vector3(1 + r() * 0.3, h + s * 0.6 - y0, 1 + r() * 0.3)); stam.setMatrixAt(i, m);
      q.setFromAxisAngle(UPP, r() * 6);
      m.compose(new THREE.Vector3(x, h + s * 0.8, z), q, new THREE.Vector3(s, s * (0.85 + r() * 0.25), s)); kron.setMatrixAt(i, m);
      c.setHSL(0.25 + r() * 0.05, 0.42 + r() * 0.15, 0.2 + r() * 0.07); kron.setColorAt(i, c);
      q.identity();
    });
    [kron, stam].forEach(o => { o.castShadow = true; o.receiveShadow = true; grupp.add(o); });
  }

  // ---------- laddplatsen på gatusidan (som Bygg online, husritare-bil.js): grafitgrå väggbox med ljuslist ----------
  // Bilen står med nosen mot fasaden framför matplatsens fönster; boxen sitter på väggen vid nosen, på laddluckans sida.
  const BILPL = { x: 3.55, nos: -1.45, box: 4.85, boxY: 0.98 };   // ~0,9 m fritt till häcken på laddsidan
  const NEON = STD({ color: '#9fd6ff', emissive: '#9fd6ff', emissiveIntensity: 1.6, roughness: 0.4 });
  const boxMat = STD({ color: '#2c2f33', roughness: 0.36, metalness: 0.15 }), boxFront = STD({ color: '#121315', roughness: 0.1, metalness: 0 });
  {
    const rr = (w, h, r) => {
      const s2 = new THREE.Shape(), x0 = -w / 2, x1 = w / 2;
      s2.moveTo(x0 + r, 0); s2.lineTo(x1 - r, 0); s2.quadraticCurveTo(x1, 0, x1, r); s2.lineTo(x1, h - r); s2.quadraticCurveTo(x1, h, x1 - r, h);
      s2.lineTo(x0 + r, h); s2.quadraticCurveTo(x0, h, x0, h - r); s2.lineTo(x0, r); s2.quadraticCurveTo(x0, 0, x0 + r, 0); return s2;
    };
    const kropp = new THREE.ExtrudeGeometry(rr(0.2, 0.3, 0.04), { depth: 0.07, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.01, bevelSegments: 3, curveSegments: 6 });
    const front = new THREE.ExtrudeGeometry(rr(0.15, 0.17, 0.025), { depth: 0.004, bevelEnabled: false, curveSegments: 6 }); front.translate(0, 0.09, 0.084);
    const list = new THREE.CapsuleGeometry(0.0065, 0.3 * 0.42, 3, 8); list.translate(0, 0.3 * 0.55, 0.102);
    const ring = new THREE.TorusGeometry(0.026, 0.006, 6, 24); ring.rotateX(Math.PI / 2); ring.translate(0, -0.004, 0.049);
    const grom = new THREE.CylinderGeometry(0.017, 0.02, 0.05, 12); grom.translate(0, -0.025, 0.049);
    for (let k = 0; k < ANTAL; k++) {
      // boxens ram: på väggen (z = 0), framsidan ut mot gatan (−z)
      const m = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(k * B + BILPL.box, BILPL.boxY, -0.035);
      [[kropp, boxMat], [front, boxFront], [list, NEON], [ring, NEON], [grom, mat.mobel]].forEach(([g, mm]) => lagg(g.clone().applyMatrix4(m), mm));
    }
  }

  // ---------- slå ihop hinkarna ----------
  const ejSkugga = new Set([glas, rackeGlas, batGlas, rum, mat.lykta, mat.jord]);
  const skymmare = [];
  hinkar.forEach(({ material, nyckel, geos }) => {
    const ut = geos.map(g => {
      let k = g.index ? g.toNonIndexed() : g;
      ['color', 'uv1', 'uv2', 'tangent'].forEach(a => k.hasAttribute(a) && k.deleteAttribute(a));
      if (!k.hasAttribute('uv')) k.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(k.attributes.position.count * 2), 2));
      if (UVS.has(material) && !g.userData.egenUv) varldUv(k, UVS.get(material));
      if (g.userData.bytUv) { const a = k.attributes.uv.array; for (let i = 0; i < a.length; i += 2) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }
      k.clearGroups();
      return k;
    });
    const ihop = mergeGeometries(ut, false);
    if (!ihop) { console.warn('radhus-ute: kunde inte slå ihop', material.name || material.type, nyckel); return; }
    ihop.computeBoundingSphere();
    const m = new THREE.Mesh(ihop, material);
    m.castShadow = !ejSkugga.has(material) && material !== mat.gras && material !== mat.gata && material !== mat.sten && material !== mat.asfalt;
    m.receiveShadow = !ejSkugga.has(material) || material === rum;
    if (material === glas || material === rackeGlas) m.renderOrder = 2;
    if (material === rum) { skymmare[+nyckel.slice(1)] = m; m.name = 'skymmare-' + (+nyckel.slice(1) + 1); }
    const markNamn = new Map([[mat.gras, 'gras'], [mat.gata, 'plattor'], [mat.asfalt, 'asfalt'], [mat.kantsten, 'kantsten'], [mat.sten, 'sten'], [mat.betong, 'betong'], [mat.promenad, 'brygga'], [mat.kajTra, 'kajkant']]);
    if (nyckel === 'bat') m.name = 'ute-bat';
    if (markNamn.has(material)) m.name = 'ute-mark-' + markNamn.get(material) + (nyckel ? '-' + nyckel : '');
    grupp.add(m);
  });

  // ---------- rörliga delar som InstancedMesh (en instans per enhet) ----------
  function instanser(grp) {
    const ut = [];
    grp.forEach((geos, material) => {
      const g = mergeGeometries(geos.map(x => { const k = x.index ? x.toNonIndexed() : x; k.clearGroups(); return k; }), false);
      const im = new THREE.InstancedMesh(g, material, ANTAL);
      im.castShadow = material !== glas; im.receiveShadow = true; im.frustumCulled = false;
      if (material === glas) im.renderOrder = 2;
      grupp.add(im); ut.push(im);
    });
    return ut;
  }
  const skjutIm = instanser(rorliga.skjut), dorrIm = instanser(rorliga.dorr);
  skjutIm.forEach(m => m.name = 'skjutbage'); dorrIm.forEach(m => m.name = 'entredorr');
  const IM = new THREE.Matrix4(), IM2 = new THREE.Matrix4(), IQ = new THREE.Quaternion(), IP = new THREE.Vector3(), IS = new THREE.Vector3(1, 1, 1);
  const lage = { skjut: new Array(ANTAL).fill(-1), entre: new Array(ANTAL).fill(-1) };
  const DORR_VINKEL = 95 * Math.PI / 180;
  function skjutdorr(nr, t) {
    const k = nr - 1; if (!(k >= 0 && k < ANTAL)) return;
    t = Math.min(1, Math.max(0, +t || 0)); if (lage.skjut[k] === t) return; lage.skjut[k] = t;
    IM.makeTranslation(k * B + t * SK.slag, 0, 0);
    skjutIm.forEach(m => { m.setMatrixAt(k, IM); m.instanceMatrix.needsUpdate = true; });
  }
  function entredorr(nr, t) {
    const k = nr - 1; if (!(k >= 0 && k < ANTAL)) return;
    t = Math.min(1, Math.max(0, +t || 0)); if (lage.entre[k] === t) return; lage.entre[k] = t;
    IQ.setFromAxisAngle(UPP, DORR_VINKEL * t); IP.set(EN.gx + k * B, 0, EN.z);
    IM.compose(IP, IQ, IS);
    dorrIm.forEach(m => { m.setMatrixAt(k, IM); m.instanceMatrix.needsUpdate = true; });
  }
  for (let n = 1; n <= ANTAL; n++) { skjutdorr(n, 0); entredorr(n, 0); }

  // ---------- öppningsbara bågar: en enhetslåda per bit, tre InstancedMesh (karm, glas, krom) för alla fönster ----------
  const BAG_MAT = { karm: mat.karm, glas, krom: mat.krom }, BAG_IM = {};
  {
    const n = { karm: 0, glas: 0, krom: 0 };
    OPPBARA.forEach(op => op.hela.forEach(hl => hl.bitar.forEach(bt => { bt.i = n[bt.m]++; })));
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (const k of ['karm', 'glas', 'krom']) {
      const im = new THREE.InstancedMesh(box, BAG_MAT[k], Math.max(1, n[k])); im.count = n[k]; im.name = 'ute-bagar-' + k;
      im.castShadow = k !== 'glas'; im.receiveShadow = true; im.frustumCulled = false; if (k === 'glas') im.renderOrder = 2;
      BAG_IM[k] = im; grupp.add(im);
    }
    OPPBARA.forEach(op => { grupp.add(op.proxy); satsBagar(op); });
  }
  function satsBagar(op) {
    for (let h = 0; h < op.hela.length; h++) {
      const hl = op.hela[h];
      IM.makeRotationY(hl.tecken * hl.max * op.t).premultiply(hl.bas);
      for (let j = 0; j < hl.bitar.length; j++) { const bt = hl.bitar[j]; IM2.multiplyMatrices(IM, bt.L); BAG_IM[bt.m].setMatrixAt(bt.i, IM2); }
    }
    BAG_IM.karm.instanceMatrix.needsUpdate = BAG_IM.glas.instanceMatrix.needsUpdate = BAG_IM.krom.instanceMatrix.needsUpdate = true;
  }
  // skjutpartiet och entrédörren i samma lista (klickytor över öppningarna)
  for (let k = 0; k < ANTAL; k++) {
    for (const [typ, w, h2, cx, cy, cz] of [
      ['skjut', sk.b, sk.h, k * B + sk.u + sk.b / 2, PLAN[0].golv + sk.h / 2, D - 0.1],
      ['entre', dorr.b, dorr.h, k * B + dorr.u + dorr.b / 2, PLAN[0].golv + dorr.h / 2, 0.1]]) {
      const px = new THREE.Mesh(PROXY_GEO, PROXY_MAT); px.visible = false; px.matrixAutoUpdate = false;
      px.matrix.compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(w, h2, 0.35));
      const id = OPPBARA.length; px.name = 'ute-oppna-' + typ + '-' + (k + 1);
      px.userData.ute = { typ, nr: k + 1, id }; grupp.add(px);
      OPPBARA.push({ typ, nr: k + 1, proxy: px, hela: null, t: 0, mal: 0, fran: 0, k: -1 });
    }
  }
  // rörelsen som i Bygg online (husritare.js stegIa): 0,45 s; skjutdörren glider ut (ease-out cubic), bågar och
  // dörrar ease-in-out cubic, dörrarna med en liten översväng som sätter sig
  const OPP_TID = 0.45, utC = x => 1 - (1 - x) ** 3, inUt = x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const delT = (t, a, b2) => Math.min(1, Math.max(0, (t - a) / (b2 - a)));
  const aktiva = [];
  let paVaxla = null;
  function satsOpp(op) {
    if (op.hela) satsBagar(op);
    else if (op.typ === 'skjut') skjutdorr(op.nr, op.t);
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
      op.k = Math.min(1, op.k + dt / OPP_TID);
      let f;
      if (op.typ === 'skjut') f = utC(op.k);
      else {
        f = inUt(op.k);
        if (op.typ !== 'fonster') { const b2 = 0.045 * Math.sin(Math.PI * delT(op.k, 0.55, 1)); f += op.mal > op.fran ? b2 : -0.6 * b2; }
      }
      op.t = op.fran + (op.mal - op.fran) * f;
      if (op.k >= 1) { op.t = op.mal; op.k = -1; aktiva.splice(i, 1); }
      satsOpp(op);
    }
    return aktiva.length > 0;
  }
  const interaktiva = OPPBARA.map(op => op.proxy);
  // öppningarnas mitt i golvhöjd, i dörrbladets plan; normal ut ur huset
  const dorrar = [];
  for (let k = 0; k < ANTAL; k++) dorrar.push({
    skjut: { mitt: new THREE.Vector3(k * B + SK.u0 + SK.mitt, PLAN[0].golv, SK.zIn), normal: new THREE.Vector3(0, 0, 1), bredd: SK.fri, hojd: sk.h },
    entre: { mitt: new THREE.Vector3(EN.gx - EN.lw / 2 + k * B, PLAN[0].golv, EN.z - EN.d / 2), normal: new THREE.Vector3(0, 0, -1), bredd: EN.lw, hojd: dorr.h },
  });

  // ---------- Volvon (samma modell som Bygg online: 3d/volvo.glb, S60 laddhybrid) med laddkabel ----------
  // Nio bilar: en förenklad instansierad modell (3d/bil-lod.bin, ~4,3k trianglar, samma bil) för alla, och den fulla
  // modellen (~136k trianglar, instansierad per material) för bilen närmast kameran inom 11 m (byts i onBeforeRender).
  const bilar = byggBilar();
  function byggBilar() {
    const g = new THREE.Group(); g.name = 'volvo'; grupp.add(g);
    const LACK = '#1c2c44';
    const P = ({ clearcoat, ...o }) => STD(clearcoat ? { ...o, roughness: Math.max(0.06, o.roughness * 0.7) } : o);
    const VM = {
      lack: P({ color: 0x1c2c44, metalness: 0.4, roughness: 0.32, clearcoat: 1 }),
      svart: STD({ color: 0x0b0b0c, roughness: 0.62, metalness: 0 }),
      blank: P({ color: 0x060607, roughness: 0.2, metalness: 0, clearcoat: 0.8 }),
      krom: STD({ color: 0xd6d9de, roughness: 0.14, metalness: 1 }),
      falg: STD({ color: 0xe2e5e9, roughness: 0.38, metalness: 0.65 }),
      skiva: STD({ color: 0x5c5d60, roughness: 0.45, metalness: 0.8 }),
      ok: STD({ color: 0x26272a, roughness: 0.5, metalness: 0.3 }),
      glas: P({ color: 0xe8eef4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false }),
      ruta: P({ color: 0x06080b, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.9, clearcoat: 1 }),
      drl: STD({ color: 0xdfe4ea, roughness: 0.25, metalness: 0.2 }),
      bak: STD({ color: 0x5a0707, roughness: 0.25, metalness: 0 }),
      blink: STD({ color: 0x7a3305, roughness: 0.3, metalness: 0 }),
      inre: STD({ color: 0x141415, roughness: 0.85, metalness: 0 }),
      gummi: STD({ color: 0x111112, roughness: 0.9, metalness: 0 }),
      lyktinre: STD({ color: 0x8c9096, roughness: 0.28, metalness: 0.75 }),
    };
    const plast = STD({ color: 0x1b1c1f, roughness: 0.5, metalness: 0.1 }), kabelMat = STD({ color: 0x17181a, roughness: 0.55, metalness: 0 });
    // kontaktskugga under bilen
    const skuggMat = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const gr = x.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.7, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      return new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    })();
    const plats = [];   // per enhet: bilens mitt (x, z), nos mot fasaden (+z)
    const rotY = 0;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Pv = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), S0 = new THREE.Vector3(0, 0, 0);
    let langdFram = 2.38;
    const satt = (im, i, x, z, s = S1) => { im.setMatrixAt(i, M.compose(Pv.set(x, 0, z), Q.setFromAxisAngle(UPP, rotY), s)); };
    // skuggorna direkt (de beror bara på platsen)
    const sk = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.3, 5.2).rotateX(-Math.PI / 2), skuggMat, ANTAL); sk.renderOrder = 1; sk.name = 'volvo-skugga';
    for (let k = 0; k < ANTAL; k++) plats.push({ x: k * B + BILPL.x, z: BILPL.nos - langdFram });
    plats.forEach((p, k) => { sk.setMatrixAt(k, M.compose(Pv.set(p.x, 0.006, p.z), Q.identity(), S1)); });
    sk.frustumCulled = false; g.add(sk);
    let lod = null; const full = [];
    // ---- förenklade bilen ----
    fetch(new URL('./3d/bil-lod.bin', import.meta.url).href).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(buf => {
      const jl = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), b0 = 4 + jl, d = J.volvo;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf.slice(b0 + d.p, b0 + d.p + d.n * 12)), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf.slice(b0 + d.nr, b0 + d.nr + d.n * 3)), 3, true));
      geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf.slice(b0 + d.c, b0 + d.c + d.n * 4)), 4, true));
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(b0 + d.ix, b0 + d.ix + d.i * 2)), 1));
      const lm = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });
      lm.onBeforeCompile = sh => {
        sh.vertexShader = 'varying float vLack;\nvarying float vLy;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vLack = color.a;\n vLy = position.y;\n vColor = vec4( mix( color.rgb, instanceColor.rgb, color.a ), 1.0 );');
        sh.fragmentShader = 'varying float vLack;\nvarying float vLy;\n' + sh.fragmentShader
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float lL = dot( vColor.rgb, vec3( 0.3333 ) );
          float lRuta = ( 1.0 - vLack ) * ( 1.0 - smoothstep( 0.3, 0.5, lL ) ) * smoothstep( 0.86, 0.98, vLy );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.016, 0.018, 0.021 ), lRuta );
          float lMet = ( 1.0 - vLack ) * ( 1.0 - lRuta ) * smoothstep( 0.22, 0.45, lL );
          roughnessFactor = mix( mix( mix( 0.66, 0.34, lMet ), 0.06, lRuta ), 0.32, vLack );`)
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix( mix( 0.04, 0.75, lMet ), 0.4, vLack ) * ( 1.0 - lRuta );')
          .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= max( vLack, lRuta );');
      };
      lm.customProgramCacheKey = () => 'radhus-bil-lod';
      lod = new THREE.InstancedMesh(glasKupa(geo), lm, ANTAL); lod.name = 'volvo-lod';
      const c = new THREE.Color(LACK);
      plats.forEach((p, k) => { satt(lod, k, p.x, p.z); lod.setColorAt(k, c); });
      lod.castShadow = true; lod.receiveShadow = true; lod.frustumCulled = false;
      lod.onBeforeRender = valj;
      g.add(lod);
    }).catch(e => console.warn('radhus-ute: bil-lod.bin', e));
    // förenklingen saknar glaset: ett slutet mörkt glasskal strax innanför karossen (ur Bygg online, husritare-bil.js)
  function glasKupa(g) {
    const P = g.attributes.position.array, n = P.length / 3, S = 24;
    let z0 = 9, z1 = -9; for (let i = 0; i < n; i++) if (P[i * 3 + 1] > 1.12) { z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); }
    const Z0 = z0 + 0.05, Z1 = z1 - 0.05, h = [], w = [];
    for (let s = 0; s <= S; s++) {
      const z = Z0 + (Z1 - Z0) * s / S; let hm = 0, wm = 0;
      for (let i = 0; i < n; i++) { if (Math.abs(P[i * 3 + 2] - z) > 0.1) continue; hm = Math.max(hm, P[i * 3 + 1]); if (P[i * 3 + 1] > 0.95 && P[i * 3 + 1] < 1.15) wm = Math.max(wm, Math.abs(P[i * 3])); }
      h.push(hm); w.push(Math.max(0.5, wm));
    }
    const jamn = a => a.map((v, i) => (a[Math.max(0, i - 1)] + 2 * v + a[Math.min(a.length - 1, i + 1)]) / 4), H = jamn(h), Wd = jamn(w);
    // förenklingens trasiga rester av rutor och inredning (allt som inte är lack ovanför bröstlinjen, innanför kupén)
    // läggs ner under glaset, så att bara karossen och det nya glaset syns
    const Cl = g.attributes.color.array;
    for (let i = 0; i < n; i++) {
      const y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < 0.95 || z < Z0 - 0.1 || z > Z1 + 0.1 || Cl[i * 4 + 3] > 127) continue;
      const s = Math.max(0, Math.min(S, Math.round((z - Z0) / (Z1 - Z0) * S)));
      if (Math.abs(P[i * 3]) < Wd[s] - 0.05) P[i * 3 + 1] = 0.88;
    }
    const nv = 9, NP = [], NN = [], NC = [], NI = [], b = 0.9;
    for (let s = 0; s <= S; s++) {
      const z = Z0 + (Z1 - Z0) * s / S, top = Math.max(b + 0.04, H[s] - 0.03), wb = Wd[s] - 0.04, wt = Math.min(wb * 0.7, 0.55), r = top - b;
      [[-wb, b], [-wb + 0.03, b + r * 0.45], [-wt - 0.04, b + r * 0.88], [-wt * 0.5, top - 0.004], [0, top], [wt * 0.5, top - 0.004], [wt + 0.04, b + r * 0.88], [wb - 0.03, b + r * 0.45], [wb, b]]
        .forEach(([x, y], k) => { NP.push(x, y, z); NN.push(k < 4 ? -90 : k > 4 ? 90 : 0, 90, 0); NC.push(4, 5, 6, 0); });
    }
    for (let s = 0; s < S; s++) for (let k = 0; k < nv - 1; k++) { const a = n + s * nv + k, b2 = a + nv; NI.push(a, a + 1, b2, a + 1, b2 + 1, b2, a, b2, a + 1, a + 1, b2, b2 + 1); }   // båda sidor (glaset syns inifrån rutorna också)
    for (const [s, fram] of [[0, false], [S, true]]) { const c = n + NP.length / 3; const k0 = n + s * nv; NP.push(0, b + 0.1, Z0 + (Z1 - Z0) * s / S); NN.push(0, 0, fram ? 127 : -127); NC.push(4, 5, 6, 0); for (let k = 0; k < nv - 1; k++) NI.push(c, k0 + k, k0 + k + 1, c, k0 + k + 1, k0 + k); }
    const m = n + NP.length / 3, ut = new THREE.BufferGeometry();
    const pos = new Float32Array(m * 3); pos.set(P); pos.set(NP, n * 3);
    const nor = new Int8Array(m * 3); nor.set(g.attributes.normal.array); nor.set(NN, n * 3);
    const col = new Uint8Array(m * 4); col.set(g.attributes.color.array); col.set(NC, n * 4);
    const I0 = g.index.array, idx = new Uint16Array(I0.length + NI.length); idx.set(I0); idx.set(NI, I0.length);
    ut.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ut.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); ut.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    ut.setIndex(new THREE.BufferAttribute(idx, 1)); ut.computeBoundingSphere();
    return ut;
  }
    // ---- fulla bilen ----
    new GLTFLoader().load(new URL('./3d/volvo.glb', import.meta.url).href, gl => {
      const sc = gl.scene; sc.updateMatrixWorld(true);
      const per = new Map();
      sc.traverse(o => {
        if (!o.isMesh) return;
        const k = o.material.name, gg = o.geometry.clone().applyMatrix4(o.matrixWorld);
        ['uv', 'color', 'tangent'].forEach(a => gg.deleteAttribute(a));
        if (!per.has(k)) per.set(k, []); per.get(k).push(gg.index ? gg.toNonIndexed() : gg);
      });
      const bb = new THREE.Box3(); let lackGeo = null;
      per.forEach((list, k) => {
        const geo = mergeGeometries(list, false); geo.computeBoundingBox(); bb.union(geo.boundingBox);
        if (k === 'lack') lackGeo = geo;
        const im = new THREE.InstancedMesh(geo, VM[k] || VM.ok, 1); im.count = 0; im.name = 'volvo-' + k;
        im.castShadow = k !== 'glas' && k !== 'ruta'; im.receiveShadow = true; im.frustumCulled = false;
        if (k === 'glas' || k === 'ruta') im.renderOrder = 2;
        g.add(im); full.push(im);
      });
      // nosen ska stå BILPL.nos från fasaden: flytta bilarna efter modellens längd
      langdFram = bb.max.z;
      plats.forEach((p, k) => { p.z = BILPL.nos - langdFram; sk.setMatrixAt(k, M.compose(Pv.set(p.x, 0.006, p.z), Q.identity(), S1)); });
      sk.instanceMatrix.needsUpdate = true;
      if (lod) { plats.forEach((p, k) => satt(lod, k, p.x, p.z)); lod.instanceMatrix.needsUpdate = true; }
      // laddluckan: strålar mot lacken på vänstra framskärmen (+x), mellan hjulhuset och framdörren
      const rc = new THREE.Raycaster(), lm = new THREE.Mesh(lackGeo); let hit = null;
      for (const [z, y] of [[1.0, 0.86], [0.95, 0.84], [1.05, 0.86], [0.9, 0.8]]) { rc.set(Pv.set(3, y, z), new THREE.Vector3(-1, 0, 0)); const h = rc.intersectObject(lm); if (h.length) { hit = h[0]; break; } }
      const port = hit ? hit.point.clone() : new THREE.Vector3(0.9, 0.86, 1.0);
      const pn = hit && hit.face ? hit.face.normal.clone() : new THREE.Vector3(1, 0, 0); pn.y = 0; if (pn.x < 0.3) pn.set(1, 0, 0); pn.normalize();
      byggKablar(port, pn);
    }, undefined, e => console.warn('radhus-ute: volvo.glb', e));

    // luckan, kontakten och kabeln (ur boxens botten, ned längs väggen, på marken utmed bilen och upp i kontakten)
    function byggKablar(port, pn) {
      const del = new Map(), add = (gg, m) => { if (!del.has(m)) del.set(m, []); const n = gg.index ? gg.toNonIndexed() : gg; ['uv'].forEach(a => n.hasAttribute(a) && n.deleteAttribute(a)); del.get(m).push(n); };
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), pn);
      plats.forEach(pl => {
        const ram = new THREE.Matrix4().compose(port.clone().add(Pv.set(pl.x, 0, pl.z)), q, S1);
        const L = (gg, m, x = 0, y = 0, z = 0, rx = 0, ry = 0) => { gg.rotateX(rx); gg.rotateY(ry); gg.translate(x, y, z); add(gg.applyMatrix4(ram), m); };
        L(new THREE.CircleGeometry(0.05, 20), plast, 0, 0, 0.003);
        L(new THREE.TorusGeometry(0.054, 0.0055, 6, 28), NEON, 0, 0, 0.006);
        L(new THREE.BoxGeometry(0.11, 0.1, 0.008), plast, 0.06 + 0.055 * Math.cos(1.75), 0, 0.004 + 0.055 * Math.sin(1.75), 0, -1.75);   // uppfälld lucka
        L(new THREE.CylinderGeometry(0.03, 0.034, 0.09, 16), plast, 0, 0, 0.05, Math.PI / 2);
        L(new THREE.TorusGeometry(0.034, 0.006, 6, 18), boxMat, 0, 0, 0.092);
        L(new THREE.CapsuleGeometry(0.024, 0.11, 4, 10), plast, 0, -0.06, 0.11, -0.75);
        const slut = new THREE.Vector3(0, -0.115, 0.16).applyMatrix4(ram), rikt = new THREE.Vector3(0, -0.8, 0.55).normalize().applyQuaternion(q);
        const bx = pl.x - BILPL.x + BILPL.box, ut0 = new THREE.Vector3(bx, BILPL.boxY - 0.05, -0.084), mark = 0.034, px = slut.x + 0.3;
        const pts = [ut0, new THREE.Vector3(bx, 0.6, -0.07), new THREE.Vector3(bx, 0.14, -0.16), new THREE.Vector3(bx - 0.03, mark, -0.48),
          new THREE.Vector3((bx + px) / 2, mark + 0.004, (slut.z - 0.48) / 2 - 0.1), new THREE.Vector3(px, mark, slut.z + 0.35),
          slut.clone().addScaledVector(rikt, 0.24).setY(Math.max(mark + 0.1, slut.y - 0.3)), slut.clone().addScaledVector(rikt, 0.07), slut];
        const grov = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        const kurva = new THREE.CatmullRomCurve3(grov.getSpacedPoints(60).map(v => { v.y = Math.max(v.y, mark); return v; }), false, 'centripetal');
        add(new THREE.TubeGeometry(kurva, 70, 0.0125, 6, false), kabelMat);
      });
      del.forEach((list, m) => { const mm = new THREE.Mesh(mergeGeometries(list, false), m); mm.castShadow = m !== NEON; mm.receiveShadow = true; mm.name = 'laddkabel'; g.add(mm); });
    }
    // bilen inom 11 m från kameran som ligger närmast punkten 5 m framför den visas fullt; resten förenklade (gäller från nästa bildruta)
    const narmast = [], SIKT = new THREE.Vector3();
    function valj(r, s2, cam) {
      if (!cam || !cam.isPerspectiveCamera || !full.length) return;
      narmast.length = 0;
      cam.getWorldDirection(SIKT); SIKT.multiplyScalar(5).add(cam.position);   // en punkt 5 m framför kameran
      plats.forEach((p, k) => { const d = Math.hypot(cam.position.x - p.x, cam.position.y - 0.8, cam.position.z - p.z); if (d < 11) narmast.push([Math.hypot(SIKT.x - p.x, SIKT.z - p.z), k]); });
      narmast.sort((a, b2) => a[0] - b2[0]); narmast.length = Math.min(1, narmast.length);
      const nyckel = narmast.map(n => n[1]).join(',');
      if (nyckel === valj.senast) return; valj.senast = nyckel;
      plats.forEach((p, k) => satt(lod, k, p.x, p.z, narmast.some(n => n[1] === k) ? S0 : S1)); lod.instanceMatrix.needsUpdate = true;
      full.forEach(im => { narmast.forEach(([, k], i) => satt(im, i, plats[k].x, plats[k].z)); im.count = narmast.length; im.instanceMatrix.needsUpdate = true; });
    }
    return { grupp: g, plats };
  }

  const enheter = [];
  for (let k = 0; k < ANTAL; k++) {
    const x0 = k * B, x1 = x0 + B;
    enheter.push({
      nr: k + 1, x0, x1,
      entre: new THREE.Vector3(x0 + dorr.u + dorr.b / 2, 0, -1.2),
      framfor: new THREE.Vector3(x0 + B / 2, KAJ_Y, ZP + 1.4),
      terrass: new THREE.Vector3(x0 + B / 2, DACK_Y, D + 1.5),
    });
  }
  return {
    grupp, enheter,
    nattMaterial: [mat.lykta, rum],
    // dolj(nr, pa): pa = false tar bort skymmarna bakom enhetens fönster (inredningen syns), pa = true sätter tillbaka dem
    dolj(nr, pa) { const m = skymmare[nr - 1]; if (m) m.visible = !!pa; },
    nivaer: { dack: DACK_Y, kaj: KAJ_Y, takterrass: DT },
    // skjutdorr(nr, t): t 0 stängd .. 1 helt öppen (skjutbågen bakom den högra fasta bågen)
    // entredorr(nr, t): t 0 stängd .. 1 öppen 95° inåt. Båda sätter bara en instansmatris.
    skjutdorr, entredorr, dorrar,
    // Klickbara fönster och dörrar (som Bygg online):
    //   interaktiva: osynliga klicklådor (Mesh, visible = false; raycast fungerar ändå) med userData.ute = { typ, nr, id },
    //     typ 'fonster' | 'glasdorr' | 'skjut' | 'entre'
    //   vaxla(obj, oppen?): växlar (eller sätter) det klickade; uppdatera(dt) i ritloopen (true så länge något rör sig)
    //   oppen(nr, typ): är skjutpartiet/entrén öppet (mål)?  paVaxla = fn({ typ, nr, oppen, passage }) anropas vid varje växling
    interaktiva, vaxla, uppdatera,
    oppen(nr, typ) { const op = OPPBARA.find(o => o.nr === nr && o.typ === typ); return !!(op && op.mal > 0.5); },
    set paVaxla(f) { paVaxla = typeof f === 'function' ? f : null; }, get paVaxla() { return paVaxla; },
  };
}
