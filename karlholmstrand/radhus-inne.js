// Radhusets inredning (Widerlöv, 5 rum, 140 m²): möblerad interiör för en enhet, byggd efter
// planritningarna foto/widerlov/ritning1–3.jpg och måtten i radhus-data.js. Allt ligger i
// enhetens lokala system (u längs x 0..B, z 0 gatan -> D vattnet, y uppåt); visaren flyttar
// gruppen till x = k·B. Ytterskalet (fasader, karmar, glas, tak, terrassgolv) bygger radhus-ute.js;
// här finns insidan: foder med riktiga hål, smyg ut till fasadens yta, fönsterbänkar, gavelväggarnas
// insidor, bjälklag med trapphål, mellanväggar med dörrar, U-trappan och möblerna.
// Bygget följer husritarens inredningsmotor (husritare-inne.js i idealhus): finmaskiga väggar,
// golv och tak med inbakad hörnocklusion i hörnfärgerna, mjuka kontaktskuggor under möblerna
// och allt sammanslaget per material och våning (ett tiotal meshar per våning).
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from './lib/addons/utils/BufferGeometryUtils.js';
import { B, D, T as TV, PLAN, Z3A, Z3B, OPPNINGAR, RUM, MOBLERING, golvruta } from './radhus-data.js?v=2';
import { texMaterial, meterUV } from './radhus-material.js';
import { vattenFilm } from './vattenfilm.js';
import { klumpVakt, ytMaterial, falt, slaIhop, srgb8, AVKODA } from './radhus-klump.js?v=1';

const PI = Math.PI;
const UA = 0.15, UB = B - 0.15;               // lägenhetsskiljande väggarnas insidor
const ZA = TV, ZB = D - TV;                   // fasadernas insidor (plan 0 och 1)
const Z2A = Z3A + TV, Z2B = Z3B - TV;         // takvåningens väggar, insida
const G = PLAN.map(p => p.golv);              // färdigt golv per våning
const TK = PLAN.map(p => p.golv + p.takhojd); // innertak per våning
const OGA = 1.6;                              // ögonhöjd i vyerna

// U-trappan (samma läge på båda planen): vattenloppet går uppåt mot −u, svängda steg vid
// gaveln (u 0,15–1,0), gatuloppet uppåt mot +u och ankomst vid u = 2,3. Mittvägg z 7,1–7,2.
const TR = { u0: UA, u1: 2.3, uC: 1.0, z0: 6.1, z1: 8.2, m0: 7.1, m1: 7.2, n: 16, gang: 0.26 };

let T = null, MAT = null, ACC = null, BAS = null, TON = null, VN = 0, VAGGAR = null, LJUSP = null, FRI = false;
// Gånghinder (som husritarens hind/HINDER): axelparallella rutor i enhetens system per våning,
// { u0, u1, z0, z1, typ: 'vagg' | 'mobel' | 'dorr' | 'trappa', namn }. Navigeringen (nav) bygger på dem.
let HINDER = null, VSEG = null;
function hind(w, d, cx = 0, cz = 0, namn = '', typ = 'mobel') {
  if (!HINDER) return;
  let u0 = 1e9, u1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = V(cx + sx * w / 2, 0, cz + sz * d / 2).applyMatrix4(BAS);
    u0 = Math.min(u0, p.x); u1 = Math.max(u1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
  }
  const r = v => Math.round(v * 1000) / 1000;
  HINDER[Math.min(VN, 2)].push({ u0: r(u0), u1: r(u1), z0: r(z0), z1: r(z1), typ, namn });
}
function hindG(u0, u1, z0, z1, namn = '', typ = 'mobel') {
  if (!HINDER) return;
  HINDER[Math.min(VN, 2)].push({ u0: Math.min(u0, u1), u1: Math.max(u0, u1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), typ, namn });
}

// ---------------------------------------------------------------------------------------------
// Texturer (från husritaren: plankor, ek, kontaktskugga) och material
// ---------------------------------------------------------------------------------------------
const DUK = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
function tex(c) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function plankTextur() {
  const c = DUK(1024), x = c.getContext('2d');
  x.scale(2, 2);
  let s = 91;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rader = 12, hh = 512 / rader;   // texturen täcker 2,4 m -> 20 cm breda brädor
  for (let i = 0; i < rader; i++) {
    const y = i * hh;
    let p = r() * 512;
    const slut = p + 512;
    while (p < slut) {
      const len = Math.min(170 + r() * 260, slut - p);
      const l = 0.9 + r() * 0.16;
      const f = [214, 180, 140].map(v => Math.min(255, Math.round(v * l)));   // ljus, varm ek
      for (const dx of [0, -512]) {
        const px = p + dx;
        x.fillStyle = `rgb(${f[0]},${f[1]},${f[2]})`;
        x.fillRect(px, y, len, hh);
        let s2 = Math.floor(r() * 1e6);
        const r2 = () => (s2 = (s2 * 16807 + 7) % 2147483647) / 2147483647;
        for (let k = 0; k < 8; k++) {
          x.strokeStyle = `rgba(120,86,54,${0.04 + r2() * 0.08})`;
          x.lineWidth = 0.6 + r2();
          const yy = y + 2 + r2() * (hh - 4);
          x.beginPath(); x.moveTo(px, yy);
          x.bezierCurveTo(px + len * 0.3, yy + (r2() - 0.5) * 5, px + len * 0.7, yy + (r2() - 0.5) * 5, px + len, yy + (r2() - 0.5) * 2);
          x.stroke();
        }
        for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(100,70,42,${0.02 + r2() * 0.03})`; x.fillRect(px, y + 1.5 + r2() * (hh - 3), len, 0.5 + r2() * 0.5); }
        for (let k = 0; k < 2; k++) { const gy = y + r2() * hh, gh = 5 + r2() * 12, g = x.createLinearGradient(0, gy - gh, 0, gy + gh), a = (r2() - 0.4) * 0.09;
          g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, a > 0 ? `rgba(255,236,206,${a})` : `rgba(92,60,32,${-a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
          x.save(); x.beginPath(); x.rect(px, y, len, hh); x.clip(); x.fillStyle = g; x.fillRect(px, gy - gh, len, 2 * gh); x.restore(); }
        x.fillStyle = 'rgba(80,54,30,0.35)'; x.fillRect(px, y, 1.4, hh);
      }
      p += len;
    }
    x.fillStyle = 'rgba(80,54,30,0.32)'; x.fillRect(0, y, 512, 1.4);
  }
  return tex(c);
}
function ekTextur() {
  const N = 512, c = DUK(N), x = c.getContext('2d');
  let s = 515; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#f4f1ec'; x.fillRect(0, 0, N, N);
  for (let y = 0; y < N;) { const h = 10 + r() * 40, l = r(); x.fillStyle = l < 0.5 ? `rgba(150,105,62,${0.03 + l * 0.06})` : `rgba(255,250,240,${(l - 0.5) * 0.12})`; x.fillRect(0, y, N, h); y += h; }
  for (let i = 0; i < 260; i++) {
    const y0 = r() * N, a = 0.4 + r() * 1.4, f = 1 + Math.floor(r() * 2), ph = r() * 6, a2 = r() * 0.6, ph2 = r() * 6, al = 0.025 + r() * 0.07;
    x.strokeStyle = `rgba(118,80,46,${al})`; x.lineWidth = 0.4 + r() * 1.1;
    for (const dy of [0, -N, N]) { x.beginPath(); for (let u = 0; u <= N; u += 8) { const t = u / N * 2 * PI, yy = y0 + dy + a * Math.sin(t * f + ph) + a2 * Math.sin(t * 5 + ph2); u ? x.lineTo(u, yy) : x.moveTo(u, yy); } x.stroke(); }
  }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(90,60,35,${0.03 + r() * 0.06})`; x.fillRect(r() * N, r() * N, 3 + r() * 14, 0.8 + r() * 0.6); }
  return tex(c);
}
// Kakel: 4 × 4 plattor på 0,6 m (15 cm), vita med ljusgrå fog
function kakelTextur() {
  const N = 512, c = DUK(N), x = c.getContext('2d'), p = N / 4;
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#cfcac2'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const l = 244 + Math.round((r() - 0.5) * 8);
    x.fillStyle = `rgb(${l},${l - 2},${l - 5})`; x.fillRect(i * p + 3, j * p + 3, p - 6, p - 6);
    const g = x.createLinearGradient(i * p, j * p, i * p + p, j * p + p);
    g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0.04)');
    x.fillStyle = g; x.fillRect(i * p + 3, j * p + 3, p - 6, p - 6);
  }
  return tex(c);
}
// Storformatskakel i porslin (husritarens kakelTextur, k = 2): 2 × 2 plattor 30 × 60 på en 1024 × 2048-duk
// med 2–3 mm mjuk fog. Väggarna läser texturen som 0,6 × 1,2 m (repeat 1/0,6, 1/1,2 i meter-UV).
function kakelStorTextur() {
  const N = 1024, H = 2048, c = DUK(N); c.height = H;
  const x = c.getContext('2d'), P = N / 2, Q = H / 2;
  let s = 333; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) {
    const tx = (i % 2) * P, ty = Math.floor(i / 2) * Q, l = 0.975 + r() * 0.04, w = (r() - 0.5) * 4;
    x.fillStyle = `rgb(${Math.round(241 * l + w)},${Math.round(237 * l)},${Math.round(230 * l - w)})`; x.fillRect(tx, ty, P, Q);
    const g = x.createLinearGradient(tx, ty, tx + P, ty + Q);
    g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(0.5, 'rgba(160,150,138,0.035)'); g.addColorStop(1, 'rgba(255,255,255,0.03)');
    x.fillStyle = g; x.fillRect(tx, ty, P, Q);
  }
  [0, 1].forEach(i => {
    const p = i * P, q = i * Q;
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(p + 2, 0, 1, H); x.fillRect(0, q + 2, N, 1);
    x.fillStyle = '#c3beb6'; x.fillRect(p - 1, 0, 3, H); x.fillRect(0, q - 1, N, 3);
    x.fillRect(N - 1, 0, 1, H); x.fillRect(0, H - 1, N, 1);
  });
  const t = tex(c);
  // fint korn i plattorna ritas senare i bygget (kakelKorn), i korta bitar
  t.userData.korn = { x, P, Q, r, kvar: 4 };
  return t;
}
function* kakelKorn(t) {
  const k = t && t.userData.korn; if (!k || !k.kvar) return;
  const { x, P, Q, r } = k;
  while (k.kvar > 0) {
    const i = 4 - k.kvar, tx = (i % 2) * P, ty = Math.floor(i / 2) * Q;
    x.fillStyle = 'rgb(120,110,100)';
    for (let j = 0; j < 1500; j++) { x.globalAlpha = r() * 0.06; x.fillRect(tx + r() * (P - 6) + 3, ty + r() * (Q - 6) + 3, 1.5, 1.5); }
    x.globalAlpha = 1; k.kvar--;
    yield;
  }
  t.needsUpdate = true;
}
function skuggTextur() {
  const N = 64, c = DUK(N);
  const x = c.getContext('2d'), d = x.createImageData(N, N);
  const ss = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const g = t => ss(t / 0.5) * ss((1 - t) / 0.5);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = g((i + 0.5) / N) * g((j + 0.5) / N), k = (j * N + i) * 4;
    d.data[k] = 26; d.data[k + 1] = 20; d.data[k + 2] = 14; d.data[k + 3] = Math.round(255 * Math.pow(a, 1.4));
  }
  x.putImageData(d, 0, 0);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}

// Fototexturerna (tex/, samma som husritarens motor) och deras skala: meter per textur-ruta.
// golv-ek: ~12,8 brädor per ruta -> 0,18 m breda; klinker: 3 × 3 plattor -> 0,6 m på golvet;
// väggkaklet (ritat, 4 × 4) 15 cm; mosaik: 8 × 8 rutor -> 7,5 cm. UV:erna sätts i meter i bygg (meterUV).
const SKALA = { golv: 2.3, kakel: 0.6, klinker: 1.8, mosaik: 0.6, ek: 0.9, tyg: 0.2, vagg: 2.6 };
// ?foto=0: de gamla, ritade texturerna (för jämförelser)
const FOTO_AV = (() => { try { return /[?&]foto=0(&|$)/.test(location.search); } catch (e) { return false; } })();
const FYLL = { value: null }, KVALL = { value: null };   // KVALL: rummets omgivningsljus, lägre och varmare på kvällen (lamporna bär ljuset)
const satKvall = t => { FYLL.value.set(1, 0.955 - 0.135 * t, 0.89 - 0.29 * t, 0.3 - 0.22 * t); KVALL.value.set(1 - 0.3 * t, 1 - 0.38 * t, 1 - 0.46 * t); };
function lagaMaterial(renderer) {
  if (MAT && MAT.__T === T) return MAT;
  const S = o => new T.MeshStandardMaterial({ vertexColors: true, ...o });
  // färgen ligger i hörnfärgerna (ton × ocklusion); fotot ger ådring, fogar och väv (ton vit = bara detaljen)
  const F = (namn, mk, o) => texMaterial(T, namn, { meter: SKALA[mk], renderer, vertexColors: true, color: 0xffffff, ...o });
  FYLL.value = new T.Vector4(1, 0.955, 0.89, 0.3); KVALL.value = new T.Vector3(1, 1, 1);
  MAT = FOTO_AV ? {
    golv: S({ color: 0xffffff, map: plankTextur(), roughness: 0.62 }),
    vagg: S({ color: 0xffffff, roughness: 0.94 }),
    ek: S({ color: 0xf6ecdf, map: ekTextur(), roughness: 0.55 }),
    tyg: S({ color: 0xffffff, roughness: 0.97, side: T.DoubleSide }),
    kakel: S({ color: 0xffffff, map: kakelTextur(), roughness: 0.32 }),
    klinker: S({ color: 0xffffff, map: kakelTextur(), roughness: 0.4 }),
    mosaik: S({ color: 0xffffff, map: kakelTextur(), roughness: 0.4 }),
  } : {
    golv: F('golv-ek', 'golv', { ton: '#d6b088', k: 0.8, nor: 0.6, roughness: 0.6 }),
    vagg: F('puts', 'vagg', { ton: '#ffffff', k: 0.06, nor: 0.12, roughness: 0.94 }),
    ek: F('lucka-ek', 'ek', { ton: '#ffffff', k: 0.95, nor: 0.6, roughness: 0.55 }),
    tyg: F('tyg-bomull', 'tyg', { ton: '#ffffff', k: 1.9, nor: 1.6, roughness: 0.97, side: T.DoubleSide }),
    // badrummens väggkakel: storformat 30 × 60 som i Bygg online; stänkskyddet i köket behåller 15 cm-plattorna
    kakel: S({ color: 0xffffff, map: kakelStorTextur(), roughness: 0.3 }),
    klinker: F('klinker', 'klinker', { ton: '#ffffff', k: 0.55, nor: 0.9, roughness: 0.62 }),
    mosaik: F('mosaik', 'mosaik', { ton: '#ffffff', k: 0.4, nor: 1.0, roughness: 0.5 }),
  };
  Object.assign(MAT, {
    stank: S({ color: 0xffffff, map: kakelTextur(), roughness: 0.32 }),
    vit: S({ color: 0xffffff, roughness: 0.6 }),
    keramik: S({ color: 0xffffff, roughness: 0.24 }),
    svart: S({ color: 0xffffff, roughness: 0.5, metalness: 0.3 }),
    stal: S({ color: 0xffffff, roughness: 0.32, metalness: 0.85 }),
    blad: S({ color: 0xffffff, roughness: 0.6, side: T.DoubleSide }),
    glas: new T.MeshStandardMaterial({ color: 0xdfe9ea, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide }),
    // lysande delar (glödlampor, opalglas): visaren höjer emissiveIntensity på kvällen
    lampa: new T.MeshStandardMaterial({ color: 0xf7f3ec, emissive: 0xffc58a, emissiveIntensity: 0.6, roughness: 0.6 }),
    // lampskärmar i linne: släckta på dagen, lyser varmt igenom på kvällen
    skarm: S({ color: 0xffffff, emissive: 0xffbd7d, emissiveIntensity: 0, roughness: 0.95, side: T.DoubleSide }),
    // porslin, lack, svart plåt och stål i ett material: ojämnheten och metallen ligger i hörnen (YTA)
    yt: ytMaterial(T, {}),
    skugga: new T.MeshBasicMaterial({ map: skuggTextur(), color: 0xffffff, transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  });
  // de ritade texturerna i meter-UV: plankorna 2,4 m per ruta, kaklet 0,6 m, eken 0,6 m (ådringen längs v)
  const rep = (m, r, rot = 0) => { if (m.map && m.map.isCanvasTexture) { m.map.repeat.set(1 / r, 1 / r); m.map.rotation = rot; } };
  rep(MAT.stank, 0.6);
  if (FOTO_AV) rep(MAT.kakel, 0.6); else MAT.kakel.map.repeat.set(1 / 0.6, 1 / 1.2);
  if (FOTO_AV) { rep(MAT.golv, 2.4); rep(MAT.klinker, 0.6); rep(MAT.mosaik, 0.6); rep(MAT.ek, 0.6, PI / 2); }
  // studsljuset: rummen får vitt dagsljus från väggar, golv och tak (himmelsljusets gröna markfärg gav annars
  // olivgröna tak och grå väggar). Starkast i taket och mot den fasad som är närmast; på kvällen svagt och varmt.
  for (const k of ['golv', 'vagg', 'ek', 'tyg', 'kakel', 'klinker', 'mosaik', 'stank', 'yt', 'blad']) {
    const m = MAT[k], forr = m.onBeforeCompile, nyckel = m.userData.foto ? 'radhus-foto' : k === 'yt' ? 'radhus-yta' : '';
    m.onBeforeCompile = function (sh, rend) {
      forr.call(this, sh, rend); sh.uniforms.uFyll = FYLL; sh.uniforms.uKvall = KVALL;
      sh.vertexShader = 'varying float vFyllZ;\n' + sh.vertexShader.replace('#include <color_vertex>', AVKODA).replace('#include <project_vertex>', '#include <project_vertex>\n vFyllZ = ( modelMatrix * vec4( transformed, 1.0 ) ).z;');
      sh.fragmentShader = 'uniform vec4 uFyll;\nuniform vec3 uKvall;\nvarying float vFyllZ;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 fn = inverseTransformDirection( normal, viewMatrix );
    float mitt = abs( vFyllZ - ${(D / 2).toFixed(2)} ) / ${(D / 2).toFixed(2)};
    float riktn = 1.0 - 0.30 * max( fn.y, 0.0 ) + 0.10 * max( -fn.y, 0.0 ) + 0.10 * fn.z * sign( vFyllZ - ${(D / 2).toFixed(2)} );
    reflectedLight.indirectDiffuse *= uKvall;
    reflectedLight.indirectDiffuse += ${k === 'yt' ? 'material.diffuseColor' : 'diffuseColor.rgb'} * uFyll.rgb * ( uFyll.a * riktn * ( 0.82 + 0.26 * mitt ) + ( 0.3 - uFyll.a ) * 0.42 * smoothstep( 0.35, 1.0, - fn.z ) ); }`);   // kväll: fronterna mot gatan (köksön) får lampornas studs
    };
    m.customProgramCacheKey = () => 'inne-fyll2' + nyckel;
  }
  { const m = MAT.skarm; m.onBeforeCompile = sh => { sh.uniforms.uKvall = KVALL; sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', AVKODA); sh.fragmentShader = 'uniform vec3 uKvall;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= uKvall * uKvall;'); }; m.customProgramCacheKey = () => 'inne-skarm'; }
  MAT.lampa.userData.lampMaterial = true; MAT.skarm.userData.skarmMaterial = true;
  MAT.__T = T;
  return MAT;
}
// grundton per material (vit grund, färgen ligger i hörnfärgerna)
// ojämnhet och metall för delarna i materialet yt (samma värden som de egna materialen hade)
const YTA = { vit: [0.6, 0, 0, 0], keramik: [0.24, 0, 0, 0], svart: [0.5, 0.3, 0, 0], stal: [0.32, 0.85, 0, 0] };
const ATTR = { yt: ['color', 'yta'], blad: ['color'], glas: [], lampa: [], skarm: ['color'] };   // övriga: färg och uv
const matNamn = mk => (YTA[mk] ? 'yt' : mk);
const GRUND = { stank: '#ffffff', vagg: '#f6efe3', vit: '#efece6', ek: '#ffffff', tyg: '#ddd5c8', keramik: '#f4f2ee', kakel: '#ffffff', klinker: '#d8d2c8', mosaik: '#ddd7ce', svart: '#2a2826', stal: '#cfccc6', blad: '#6f8a5a', skarm: '#efe7d9', golv: '#ffffff' };

// ---------------------------------------------------------------------------------------------
// Grundverktyg (som i husritaren): lagg samlar geometri per våning och material, ton = färg
// ---------------------------------------------------------------------------------------------
const V = (x, y, z) => new T.Vector3(x, y, z);
const farg = hex => new T.Color(hex);
function ton(hex, fn) { const f = TON; TON = hex; try { return fn(); } finally { TON = f; } }
function vaning(v, fn) { const f = VN; VN = v; try { return fn(); } finally { VN = f; } }
// geo: en geometri, eller en funktion som gör den (lat: skapas först i sammanslagningen, i korta bitar)
function lagg(mk, geo, m) {
  const tn = TON ?? GRUND[mk] ?? null;
  if (typeof geo === 'function') geo = { lat: geo, m: m || null, ton: tn };
  else { if (m) geo.applyMatrix4(m); geo.userData.ton = tn; }
  // lampans glödande delar hamnar i rummets lampgrupp (tänds och släcks för sig)
  const acc = LAMPA && (mk === 'lampa' || mk === 'skarm') ? LAMPA.acc : ACC[VN];
  let l = acc.get(mk);
  if (!l) acc.set(mk, l = []);
  if (INRE >= 0) { if (geo.lat) geo.inre = INRE; else geo.userData.inre = INRE; }
  l.push(geo);
}
function mx(x, y, z, ry = 0, rx = 0, rz = 0) {
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
  return BAS.clone().multiply(new T.Matrix4().compose(V(x, y, z), q, V(1, 1, 1)));
}
function box(mk, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { lagg(mk, new T.BoxGeometry(w, h, d), mx(x, y, z, ry, rx, rz)); }
// låda mellan gränser (i nuvarande ram)
function boxG(mk, x0, x1, y0, y1, z0, z1) { box(mk, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); }
function rbx(mk, w, h, d, x, y, z, r = 0.03, ry = 0, rx = 0, seg = 2, rz = 0) {
  const rr = Math.max(0.001, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  if (rr <= 0.014) seg = 1;   // små radier: en fasning med mjuk normal räcker
  lagg(mk, () => new RoundedBoxGeometry(w, h, d, seg, rr), mx(x, y, z, ry, rx, rz));
}
function cyl(mk, rt, rb, h, x, y, z, seg = 16, oppen = false, rx = 0, rz = 0) { lagg(mk, new T.CylinderGeometry(rt, rb, h, seg, 1, oppen), mx(x, y, z, 0, rx, rz)); }
function svarv(mk, prof, x, y, z, seg = 18) { lagg(mk, new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), seg), mx(x, y, z)); }
// möbel i eget system: (x, y, z) på golvet, vriden ry runt y; lokalt +z = framsidan
function med(x, y, z, ry, fn) {
  const g = BAS;
  BAS = g.clone().multiply(new T.Matrix4().makeTranslation(x, y, z)).multiply(new T.Matrix4().makeRotationY(ry));
  try { fn(); } finally { BAS = g; }
}
// riktningen som framsidan (+z lokalt) får med vridningen ry
const RY = { pu: PI / 2, mu: -PI / 2, pz: 0, mz: PI };
// trianglar med given normal (vänds rätt automatiskt)
function tris(mk, pts, n) { const g = trisGeo(pts, n); if (g) lagg(mk, g, BAS); }
function trisGeo(pts, n) {
  const pos = [], nor = [];
  for (let i = 0; i < pts.length; i += 3) {
    let [p, q, r] = [pts[i], pts[i + 1], pts[i + 2]];
    const k = V(0, 0, 0).subVectors(q, p).cross(V(0, 0, 0).subVectors(r, p));
    if (k.lengthSq() < 1e-14) continue;
    if (k.dot(n) < 0) { const t = q; q = r; r = t; }
    [p, q, r].forEach(v => { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); });
  }
  if (!pos.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return g;
}
function quad(mk, a, b, c, d, n) { tris(mk, [a, b, c, a, c, d], n); }
// prisma: polygon [[x, z], ...] (moturs eller medurs) från yb till yt
function prisma(mk, pts, yb, yt) {
  const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
  const g = new T.ExtrudeGeometry(s, { depth: yt - yb, bevelEnabled: false });
  g.rotateX(PI / 2); g.translate(0, yt, 0);
  lagg(mk, g, BAS);
}

// Brytlinjer för finmaskiga ytor: tätt vid kanter (där ocklusionen sitter), glest i mitten.
function bryt(lo, hi, kanter = [], steg = 0.42, fina = [0.06, 0.16, 0.34]) {
  const maste = [lo, hi, ...kanter.filter(k => k > lo + 0.005 && k < hi - 0.005)];
  const ut = [...new Set(maste.map(v => Math.round(v * 1e4) / 1e4))];
  const valfria = [];
  [lo, hi, ...kanter].forEach(k => fina.forEach(f => valfria.push(k - f, k + f)));
  for (let x = lo + steg; x < hi - steg * 0.4; x += steg) valfria.push(x);
  valfria.forEach(v => { if (v > lo && v < hi && ut.every(u => Math.abs(u - v) > 0.035)) ut.push(v); });
  return ut.sort((a, b) => a - b);
}
// Finmaskig plan yta: P(s, v) ger punkten, hal = [{s0, s1, v0, v1}] lämnas tomma.
function yta(mk, P, n, s0, s1, v0, v1, hal = []) { lagg(mk, () => ytaGeo(P, n, s0, s1, v0, v1, hal), BAS.clone()); }
function ytaGeo(P, n, s0, s1, v0, v1, hal) {
  const ss = bryt(s0, s1, hal.flatMap(h => [h.s0, h.s1]));
  const vs = bryt(v0, v1, hal.flatMap(h => [h.v0, h.v1]));
  const pts = [];
  for (let i = 0; i < ss.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
    const sm = (ss[i] + ss[i + 1]) / 2, vm = (vs[j] + vs[j + 1]) / 2;
    if (hal.some(h => sm > h.s0 && sm < h.s1 && vm > h.v0 && vm < h.v1)) continue;
    const a = P(ss[i], vs[j]), b = P(ss[i + 1], vs[j]), c = P(ss[i + 1], vs[j + 1]), d = P(ss[i], vs[j + 1]);
    pts.push(a, b, c, a, c, d);
  }
  return trisGeo(pts, n);
}

// ---------------------------------------------------------------------------------------------
// Mjuka former (från husritaren): kuddar och stoppade dynor
// ---------------------------------------------------------------------------------------------
function mjuk(g) {
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-5); g.dispose();
  m.computeVertexNormals();
  return m;
}
function skiftTon(hex, f) { return '#' + new T.Color(hex ?? '#cfc6b6').multiplyScalar(f).getHexString(); }
function ljusTon(hex, t) { return '#' + new T.Color(hex ?? '#cfc6b6').lerp(new T.Color('#f4ede2'), t).getHexString(); }
function kuddeRund(mk, w, h, d, x, y, z, o = {}) { lagg(mk, () => kuddeGeo(w, h, d, o), mx(x, y, z, o.ry ?? 0, o.rx ?? 0, o.rz ?? 0)); }
function kuddeGeo(w, h, d, o) {
  const g = new T.BoxGeometry(w, h, d, o.nx ?? 8, 2, o.nz ?? 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i) / (w / 2), Y = p.getY(i) / (h / 2), Z = p.getZ(i) / (d / 2);
    const fyll = Math.sqrt(Math.max(0, (1 - X * X) * (1 - Z * Z)));
    const f = 0.24 + 0.76 * fyll;
    const k = (1 - 0.13 * X * X * Z * Z) * (1 + 0.025 * (1 - Y * Y));
    const yy = Y > 0 ? Y * (h / 2) * f : Y * (h / 2) * 0.3 * (1 - 0.15 * fyll);
    p.setXYZ(i, p.getX(i) * k, yy, p.getZ(i) * k);
  }
  return mjuk(g);
}
// Stoppad dyna/stomme: rundad låda med svällande sidor, valfri insjunken sittyta och lätta veck.
function dyna(mk, w, h, d, x, y, z, o = {}) { lagg(mk, () => dynaGeo(w, h, d, o), mx(x, y, z, o.ry ?? 0, o.rx ?? 0, o.rz ?? 0)); }
function dynaGeo(w, h, d, o) {
  const r = Math.max(0.004, Math.min(o.r ?? 0.04, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
  const del = (m, n) => n ?? (m < 0.05 ? 2 : Math.max(4, Math.min(10, Math.round(m / 0.1)))), nx = del(w, o.nx), ny = del(h, o.ny), nz = del(d, o.nz);
  const g = new T.BoxGeometry(1, 1, 1, nx, ny, nz), p = g.attributes.position, skr = new Float32Array(p.count);
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, tat = a => Math.sign(a) * (1 - (1 - Math.abs(a)) ** 2);
  const P = V(0, 0, 0), I = V(0, 0, 0), Dd = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    P.set(tat(p.getX(i) * 2) * w / 2, tat(p.getY(i) * 2) * h / 2, tat(p.getZ(i) * 2) * d / 2);
    I.set(Math.max(-hx, Math.min(hx, P.x)), Math.max(-hy, Math.min(hy, P.y)), Math.max(-hz, Math.min(hz, P.z)));
    Dd.subVectors(P, I); const L = Dd.length() || 1; Dd.divideScalar(L);
    const bx = 1 - (I.x / Math.max(hx, 1e-4)) ** 2, by = 1 - (I.y / Math.max(hy, 1e-4)) ** 2, bz = 1 - (I.z / Math.max(hz, 1e-4)) ** 2;
    const vk = bx * bz * (Math.sin(I.x * 23 + I.z * 9) * 0.6 + Math.sin(I.z * 31 - I.x * 13) * 0.4);
    const topp = (o.puff ?? 0.01) * bx * bz - (o.sjunk ?? 0) * (bx * bz) ** 2 + (o.veck ?? 0) * vk;
    const ux = Dd.x * (o.sida ?? 0.004) * by * bz, uy = Dd.y * (Dd.y > 0 ? topp : (o.botten ?? 0) * bx * bz), uz = Dd.z * (Dd.z > 0 ? (o.fram ?? 0.006) : (o.bak ?? 0.004)) * bx * by;
    p.setXYZ(i, I.x + Dd.x * r + ux, I.y + Dd.y * r + uy, I.z + Dd.z * r + uz);
    const c = 1 - Math.max(Math.abs(Dd.x), Math.abs(Dd.y), Math.abs(Dd.z));
    skr[i] = 1 - 0.3 * c - (Dd.y > 0 && o.veck ? 0.05 * Math.max(0, -vk) : 0);
  }
  g.setAttribute('skr', new T.Float32BufferAttribute(skr, 1));
  return mjuk(g);
}
// mjuk kontaktskugga under en möbel (9-delad ruta)
function skugga(x, z, w, d, ry = 0, m = 0.18, alfa = 0.55, y = 0.016) {
  const xs = [-w / 2 - m, -w / 2, w / 2, w / 2 + m], zs = [-d / 2 - m, -d / 2, d / 2, d / 2 + m], tu = [0, 0.5, 0.5, 1];
  const pos = [], uv = [], ix = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { pos.push(xs[i], 0, zs[j]); uv.push(tu[i], tu[j]); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i; ix.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(new Array(16).fill(0).flatMap(() => [0, 1, 0]), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.userData.alfa = alfa;
  lagg('skugga', g, mx(x, y, z, ry));
}

// ---------------------------------------------------------------------------------------------
// Väggar: mellanvägg som segment A -> B (u, z) med tjocklek t, dörröppningar och dörrblad
// ---------------------------------------------------------------------------------------------
// hal: [{ a, b, h, dorr: { gang: 'a'|'b', mot: [u, z] } }] – a, b längs väggen räknat från A
function vagg(v, A, Bp, t, oppn = [], o = {}) {
  const y0 = o.y0 ?? G[v], y1 = o.y1 ?? TK[v];
  const dx = Bp[0] - A[0], dz = Bp[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, px = -uz, pz = ux;
  const P = (s, y, q) => V(A[0] + ux * s + px * q, y, A[1] + uz * s + pz * q);
  const hal = oppn.map(h => ({ s0: h.a, s1: h.b, v0: y0 - 1, v1: y0 + h.h }));
  VAGGAR[v].push({ ax: A[0], az: A[1], ux, uz, L, t2: t / 2, y0, y1, hal: oppn.map(h => [h.a, h.b, y0 - 1, y0 + h.h]) });
  if (VSEG && o.nav !== false) VSEG[v].push({ a: [A[0], A[1]], b: [Bp[0], Bp[1]], t, hal: oppn.filter(h => h.h > 1.8).map(h => [h.a, h.b]), namn: o.namn || 'vägg' });
  for (const sd of [1, -1]) {
    const n = V(px * sd, 0, pz * sd);
    yta('vagg', (s, y) => P(s, y, sd * t / 2), n, 0, L, y0, y1, hal);
    if (o.list !== false) {
      // golvlist längs väggen, avbruten vid öppningarna
      const kant = [0, ...oppn.flatMap(h => [h.a - 0.07, h.b + 0.07]), L];
      for (let i = 0; i < kant.length; i += 2) {
        const s0 = Math.max(0, kant[i]), s1 = Math.min(L, kant[i + 1]);
        if (s1 - s0 < 0.02) continue;
        const c = P((s0 + s1) / 2, y0 + 0.035, sd * (t / 2 + 0.006));
        ton('#f4f2ed', () => lagg('vit', new T.BoxGeometry(s1 - s0, 0.07, 0.012), new T.Matrix4().compose(c, new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(-uz, ux)), V(1, 1, 1))));
      }
    }
  }
  // ändar och överkant (syns i genomskärningen)
  for (const s of [0, L]) quad('vagg', P(s, y0, -t / 2), P(s, y0, t / 2), P(s, y1, t / 2), P(s, y1, -t / 2), V(ux * (s ? 1 : -1), 0, uz * (s ? 1 : -1)));
  quad('vagg', P(0, y1, -t / 2), P(L, y1, -t / 2), P(L, y1, t / 2), P(0, y1, t / 2), V(0, 1, 0));
  for (const h of oppn) {
    const yh = y0 + h.h;
    // smyg i öppningen och överstycke
    quad('vagg', P(h.a, y0, -t / 2), P(h.a, y0, t / 2), P(h.a, yh, t / 2), P(h.a, yh, -t / 2), V(ux, 0, uz));
    quad('vagg', P(h.b, y0, -t / 2), P(h.b, y0, t / 2), P(h.b, yh, t / 2), P(h.b, yh, -t / 2), V(-ux, 0, -uz));
    quad('vagg', P(h.a, yh, -t / 2), P(h.b, yh, -t / 2), P(h.b, yh, t / 2), P(h.a, yh, t / 2), V(0, -1, 0));
    // foder (dörrkarmens list) på båda sidor
    const rot = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(-uz, ux));
    ton('#f6f4ef', () => {
      for (const sd of [1, -1]) {
        for (const s of [h.a - 0.03, h.b + 0.03]) lagg('vit', new T.BoxGeometry(0.06, h.h + 0.06, 0.012), new T.Matrix4().compose(P(s, y0 + (h.h + 0.06) / 2, sd * (t / 2 + 0.006)), rot, V(1, 1, 1)));
        lagg('vit', new T.BoxGeometry(h.b - h.a + 0.12, 0.06, 0.012), new T.Matrix4().compose(P((h.a + h.b) / 2, yh + 0.03, sd * (t / 2 + 0.006)), rot, V(1, 1, 1)));
      }
    });
    if (h.dorr) dorrBlad(P, ux, uz, px, pz, t, h, y0);
  }
}
// Dörrblad: ritat stängt i öppningen, gångjärn vid öppningens ena kant; öppnas 90° in i rummet
// (mot punkten mot) och står öppet från början. Rörlig del (klick öppnar och stänger).
function dorrBlad(P, ux, uz, px, pz, t, h, y0) {
  const d = h.dorr, w = h.b - h.a - 0.06, hh = h.h - 0.015;
  const c0 = P((h.a + h.b) / 2, y0, 0), sd = ((d.mot[0] - c0.x) * px + (d.mot[1] - c0.z) * pz) > 0 ? 1 : -1;
  const sh = d.gang === 'a' ? h.a + 0.03 : h.b - 0.03, dir = d.gang === 'a' ? 1 : -1;
  const H = P(sh, y0, sd * (t / 2));
  // öppen 90° (bladet vinkelrätt mot väggen, som i Bygg online); sneda väggar 135°, så att bladet ligger an mot grannväggen
  const th = (d.vinkel ?? 90) * PI / 180;
  const dc = V(ux * dir, 0, uz * dir), nr = V(px * sd, 0, pz * sd);
  // stängt: bladet i öppningen, 2,2 cm in från väggytan; vridningen kring gångjärnet ger det öppna läget
  const cen = H.clone().addScaledVector(dc, w / 2).addScaledVector(nr, -0.022);
  const ry = Math.atan2(-dc.z, dc.x);
  rorlig('Dörr', 'dorr', new T.Matrix4().makeTranslation(H.x, y0, H.z), 'y', vridTecken(dc.x, dc.z, nr.x, nr.z) * th, 1, () => {
    const gb = BAS; BAS = new T.Matrix4().compose(V(cen.x, y0, cen.z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1));
    try {
      ton('#f7f5f0', () => rbx('vit', w, hh, 0.04, 0, 0.005 + hh / 2, 0, 0.006, 0, 0, 1));
      // handtag på båda sidor nära den fria kanten
      for (const s of [1, -1]) ton('#2b2a28', () => { cyl('svart', 0.009, 0.009, 0.05, w / 2 - 0.07, 1.02, s * 0.045, 10, false, PI / 2); box('svart', 0.13, 0.016, 0.016, w / 2 - 0.12, 1.02, s * 0.07); });
    } finally { BAS = gb; }
  });
  if (!IA) for (let i = 0, n = Math.ceil(w / 0.08); i <= n; i++) { const dd = dc.clone().multiplyScalar(Math.cos(th)).add(nr.clone().multiplyScalar(Math.sin(th))), q = H.clone().addScaledVector(dd, w * i / n); hindG(q.x - 0.035, q.x + 0.035, q.z - 0.035, q.z + 0.035, 'dörrblad', 'dorr'); }
}
// rektangel (u0, u1, z0, z1) som vägg längs sin längsta sida; öppningar i absoluta u eller z
function vaggR(v, u0, u1, z0, z1, oppn = [], o = {}) {
  if (u1 - u0 >= z1 - z0) { const zc = (z0 + z1) / 2; vagg(v, [u0, zc], [u1, zc], z1 - z0, oppn.map(h => ({ ...h, a: h.a - u0, b: h.b - u0 })), o); }
  else { const uc = (u0 + u1) / 2; vagg(v, [uc, z0], [uc, z1], u1 - u0, oppn.map(h => ({ ...h, a: h.a - z0, b: h.b - z0 })), o); }
}

// ---------------------------------------------------------------------------------------------
// Fasadernas insida: foder med hål efter OPPNINGAR, smyg ut till fasadens yta, fönsterbänk
// ---------------------------------------------------------------------------------------------
// zf: insidans z, zu: fasadens yttre yta, sd: +1 om rummet ligger åt +z
function fasadFoder(v, zf, zu, sd, lista) {
  const y0 = G[v], y1 = TK[v], e = 0.003, zi = zf + sd * 0.004;
  const n = V(0, 0, sd);
  const hal = [];
  for (const o of lista) {
    if (o.typ === 'rund') { hal.push({ s0: o.u, s1: o.u + o.b, v0: y0 + o.sill, v1: y0 + o.sill + o.b }); continue; }
    hal.push({ s0: o.u + e, s1: o.u + o.b - e, v0: o.sill > 0 ? y0 + o.sill + e : y0 - 1, v1: y0 + o.sill + o.h - e });   // kant i kant med smygen, ingen springa
  }
  yta('vagg', (s, y) => V(s, y, zi), n, UA, UB, y0, y1, hal);
  VAGGAR[v].push({ ax: UA, az: zf, ux: 1, uz: 0, L: UB - UA, t2: 0, y0, y1, hal: hal.map(h => [h.s0 - UA, h.s1 - UA, h.v0, h.v1]) });
  for (const o of lista) {
    const ya = y0 + o.sill, yb = ya + (o.typ === 'rund' ? o.b : o.h);
    if (o.typ === 'rund') {
      const cx = o.u + o.b / 2, cy = (ya + yb) / 2, r = o.b / 2;
      // fyrkanten runt hålet minus cirkeln
      const sh = new T.Shape([new T.Vector2(o.u, ya), new T.Vector2(o.u + o.b, ya), new T.Vector2(o.u + o.b, yb), new T.Vector2(o.u, yb)]);
      const hp = new T.Path(); hp.absarc(cx, cy, r - e, 0, 2 * PI, false); sh.holes.push(hp);
      const sg = new T.ShapeGeometry(sh, 32), pa = sg.attributes.position, ix = sg.index.array, pts = [];
      for (let i = 0; i < ix.length; i++) pts.push(V(pa.getX(ix[i]), pa.getY(ix[i]), zi));
      tris('vagg', pts, n);
      // rund smyg (normalen mot mitten)
      const N = 40, rr = r - e;
      for (let k = 0; k < N; k++) {
        const a0 = k / N * 2 * PI, a1 = (k + 1) / N * 2 * PI, am = (a0 + a1) / 2;
        const q = (a, z) => V(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z);
        quad('vagg', q(a0, zi), q(a1, zi), q(a1, zu), q(a0, zu), V(-Math.cos(am), -Math.sin(am), 0));
      }
      if (FRI) { const gl = new T.CircleGeometry(r, 40); lagg('glas', gl, new T.Matrix4().makeTranslation(cx, cy, zu + sd * 0.1)); }
      continue;
    }
    const a = o.u + e, b = o.u + o.b - e, yt = yb - e, yl = o.sill > 0 ? ya + e : ya;
    quad('vagg', V(a, yl, zi), V(a, yt, zi), V(a, yt, zu), V(a, yl, zu), V(1, 0, 0));
    quad('vagg', V(b, yl, zi), V(b, yt, zi), V(b, yt, zu), V(b, yl, zu), V(-1, 0, 0));
    quad('vagg', V(a, yt, zi), V(b, yt, zi), V(b, yt, zu), V(a, yt, zu), V(0, -1, 0));
    if (o.sill > 0) {
      quad('vagg', V(a, yl, zi), V(b, yl, zi), V(b, yl, zu), V(a, yl, zu), V(0, 1, 0));
      // fönsterbänk i ljus sten: från karmen (mitt i väggen) till 3 cm ut i rummet
      const zk = zu + sd * TV * 0.45, zr = zf + sd * 0.035;
      ton('#ece9e3', () => boxG('keramik', o.u - 0.02, o.u + o.b + 0.02, ya - 0.004, ya + 0.022, Math.min(zk, zr), Math.max(zk, zr)));
    } else if (FRI) {
      // tröskel i ek för dörrar och skjutpartier (bara fristående, karmen ger annars tröskeln)
    }
    if (FRI) lagg('glas', new T.PlaneGeometry(o.b, yb - ya), new T.Matrix4().makeTranslation(o.u + o.b / 2, (ya + yb) / 2, zu + sd * 0.1));
  }
}
// gavelvägg (lägenhetsskiljande) insida i u = uc, rummet åt sd
function gavelFoder(v, uc, sd, z0, z1) {
  yta('vagg', (s, y) => V(uc + sd * 0.004, y, s), V(sd, 0, 0), z0, z1, G[v], TK[v]);
  VAGGAR[v].push({ ax: uc, az: z0, ux: 0, uz: 1, L: z1 - z0, t2: 0, y0: G[v], y1: TK[v], hal: [] });
  // golvlist
  ton('#f4f2ed', () => boxG('vit', uc + sd * 0.004, uc + sd * 0.016, G[v], G[v] + 0.07, z0, z1));
}
function fasadList(v, zf, sd, lista) {
  const kant = [UA, ...lista.filter(o => o.sill === 0).flatMap(o => [o.u, o.u + o.b]), UB];
  for (let i = 0; i < kant.length; i += 2) if (kant[i + 1] - kant[i] > 0.02) ton('#f4f2ed', () => boxG('vit', kant[i], kant[i + 1], G[v], G[v] + 0.07, zf + sd * 0.004, zf + sd * 0.016));
}

// ---------------------------------------------------------------------------------------------
// Golv, tak och bjälklagets kanter vid trapphålet
// ---------------------------------------------------------------------------------------------
const HAL = { s0: TR.u0 - 0.01, s1: TR.u1, v0: TR.z0, v1: TR.z1 };
function golv(v, z0, z1, hal = []) { yta('golv', (u, z) => V(u, G[v] + 0.001, z), V(0, 1, 0), UA, UB, z0, z1, hal); }
function tak(v, z0, z1, hal = []) { yta('vagg', (u, z) => V(u, TK[v], z), V(0, -1, 0), UA, UB, z0, z1, hal); }
function halKant(yb, yt) {
  const { u1, z0, z1 } = TR;
  quad('vagg', V(UA, yb, z0), V(u1, yb, z0), V(u1, yt, z0), V(UA, yt, z0), V(0, 0, 1));
  quad('vagg', V(UA, yb, z1), V(u1, yb, z1), V(u1, yt, z1), V(UA, yt, z1), V(0, 0, -1));
  quad('vagg', V(u1, yb, z0), V(u1, yb, z1), V(u1, yt, z1), V(u1, yt, z0), V(-1, 0, 0));
  quad('vagg', V(UA + 0.004, yb, z0), V(UA + 0.004, yb, z1), V(UA + 0.004, yt, z1), V(UA + 0.004, yt, z0), V(1, 0, 0));   // gaveln mellan våningarna
}

// ---------------------------------------------------------------------------------------------
// U-trappan: vitt steg med ekplan, svängda steg runt mittväggens ände
// ---------------------------------------------------------------------------------------------
function trappsteg(y0, y1, massiv) {
  const h = (y1 - y0) / TR.n, { u0, u1, uC, z0, z1, m0, m1, gang } = TR, C = [uC, (m0 + m1) / 2];
  const steg = [];
  for (let i = 1; i <= 5; i++) steg.push([[u1 - i * gang, m1], [u1 - (i - 1) * gang, m1], [u1 - (i - 1) * gang, z1], [u1 - i * gang, z1]]);
  // svängda steg: 5 × 36° runt C, från +z (vattensidan) över −u till −z
  const ray = a => {
    const c = Math.cos(a), s = Math.sin(a); let t = Infinity;
    if (c < -1e-6) t = Math.min(t, (u0 - C[0]) / c);
    if (s > 1e-6) t = Math.min(t, (z1 - C[1]) / s);
    if (s < -1e-6) t = Math.min(t, (z0 - C[1]) / s);
    return [C[0] + c * t, C[1] + s * t];
  };
  const horn = [[u0, z1, Math.atan2(z1 - C[1], u0 - C[0])], [u0, z0, Math.atan2(z0 - C[1], u0 - C[0]) + 2 * PI]];
  for (let k = 0; k < 5; k++) {
    const a0 = PI / 2 + k * PI / 5, a1 = a0 + PI / 5;
    const p = [C, ray(a0)];
    horn.forEach(hh => { if (hh[2] > a0 + 1e-4 && hh[2] < a1 - 1e-4) p.push([hh[0], hh[1]]); });
    p.push(ray(a1));
    steg.push(p);
  }
  for (let i = 0; i < 5; i++) steg.push([[uC + i * gang, z0], [uC + (i + 1) * gang, z0], [uC + (i + 1) * gang, m0], [uC + i * gang, m0]]);
  steg.forEach((p, i) => {
    const top = y0 + (i + 1) * h;
    ton('#f3f1ec', () => prisma('vit', p, massiv ? y0 : top - h - 0.17, top - 0.035));
    ton('#e2c49c', () => prisma('ek', p, top - 0.035, top));
  });
  // ledstång i ek på väggsidorna (z1-väggen längs vattenloppet, z0-väggen längs gatuloppet)
  ton('#caa47a', () => {
    const del = (a, b) => { const L = a.distanceTo(b), c = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a).normalize();
      lagg('ek', new T.CylinderGeometry(0.021, 0.021, L, 10), new T.Matrix4().compose(c, new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(1, 1, 1))); };
    // delen ovanför nästa golv hör till nästa våning (syns inte i genomskärningen)
    const lang = (a, b) => {
      const yN = G[VN + 1], lo = a.y < b.y ? a : b, hi = a.y < b.y ? b : a;
      if (yN === undefined || hi.y <= yN) return del(a, b);
      const m = lo.clone().lerp(hi, (yN - lo.y) / (hi.y - lo.y));
      del(lo, m); vaning(VN + 1, () => del(m, hi));
    };
    lang(V(u1 + 0.1, y0 + 0.9, z1 - 0.06), V(uC, y0 + 5 * h + 0.9, z1 - 0.06));
    lang(V(uC, y0 + 11 * h + 0.9, z0 + 0.06), V(u1 + 0.05, y0 + 16 * h + 0.9, z0 + 0.06));
    // ledstång på mittväggen
    lang(V(u1, y0 + 0.9, m1 + 0.06), V(uC, y0 + 5 * h + 0.9, m1 + 0.06));
    lang(V(uC, y0 + 11 * h + 0.9, m0 - 0.06), V(u1, y0 + 16 * h + 0.9, m0 - 0.06));
  });
}
// mittväggen mellan trapploppen (u 1,0–2,3), en bit per våning
function mittvagg(yb, yt) {
  const { uC, u1, m0, m1 } = TR;
  ton('#f3f1ec', () => boxG('vagg', uC, u1, yb, yt, m0, m1));
}
// räcke: vita spjälor och ledare i ek från P0 till P1 (golvnivå y)
function racke(y, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ry = Math.atan2(-uz, ux);
  const gb = BAS; BAS = new T.Matrix4().compose(V(a[0], y, a[1]), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1));
  ton('#f4f2ed', () => {
    for (const s of [0.03, L - 0.03]) box('vit', 0.05, 1.0, 0.05, s, 0.5, 0);
    const n = Math.max(2, Math.round(L / 0.11));
    for (let i = 1; i < n; i++) box('vit', 0.02, 0.9, 0.02, L * i / n, 0.5, 0);
    box('vit', L, 0.04, 0.03, L / 2, 0.08, 0);
  });
  ton('#d8b48a', () => rbx('ek', L + 0.04, 0.045, 0.07, L / 2, 1.0, 0, 0.012, 0, 0, 1));
  BAS = gb;
}

// ---------------------------------------------------------------------------------------------
// Möbler och saker (lokalt: framsidan mot +z, golvet y = 0)
// ---------------------------------------------------------------------------------------------
function soffa(w, d = 0.9, o = {}) {
  const fg = ljusTon(o.ton ?? '#9a958b', 0.45);
  hind(w, d, 0, 0, 'soffa');
  skugga(0, 0, w, d, 0, 0.2, 0.6);
  ton('#7a5a3c', () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('ek', 0.018, 0.012, 0.1, sx * (w / 2 - 0.1), 0.05, sz * (d / 2 - 0.1), 10); });
  const n = w > 1.95 ? 3 : 2;
  ton(fg, () => {
    dyna('tyg', w, 0.2, d, 0, 0.2, 0, { r: 0.045, puff: 0.004, fram: 0.008, sida: 0.004 });
    for (const s of [-1, 1]) dyna('tyg', 0.17, 0.44, d, s * (w / 2 - 0.085), 0.42, 0, { r: 0.075, puff: 0.012, sida: 0.01, fram: 0.012 });
    dyna('tyg', w - 0.03, 0.5, 0.2, 0, 0.55, -d / 2 + 0.1, { r: 0.07, puff: 0.012, fram: 0.015, bak: 0.006, rx: -0.05 });
    const wi = w - 0.34, cd = d - 0.24;
    for (let i = 0; i < n; i++) {
      const x = -wi / 2 + wi * (i + 0.5) / n, cw = wi / n - 0.01;
      dyna('tyg', cw, 0.15, cd, x, 0.37, 0.09, { r: 0.04, puff: 0.022, sjunk: 0.012, fram: 0.014, sida: 0.006, veck: 0.0025 });
      dyna('tyg', cw - 0.004, 0.46, 0.17, x, 0.66, -d / 2 + 0.29, { r: 0.065, puff: 0.012, fram: 0.035, bak: 0.01, sida: 0.012, veck: 0.002, rx: -0.2 });
    }
  });
  const wi = w - 0.34, xk = wi / 2 - 0.26;
  const luta = (s, x, ry, f) => {
    const t = PI / 2 - 0.26, h = 0.16 * s, dd = 0.44 * s, b = 0.15 * h;
    ton(f, () => kuddeRund('tyg', 0.44 * s, h, dd, x, 0.445 + (dd / 2) * Math.sin(t) - 0.012, -d / 2 + 0.395 + b * Math.sin(t), { rx: t, ry, nx: 10, nz: 10 }));
  };
  luta(1, -xk, 0.14, o.k1 ?? '#c48a68'); luta(1, xk, -0.14, o.k2 ?? '#d9cfbf');
  if (n > 2) luta(0.9, 0, 0, o.k3 ?? '#9aa58c');
  // pläd över armstödet
  ton(ljusTon(o.pled ?? '#cbb89a', 0.2), () => dyna('tyg', 0.24, 0.03, d * 0.55, w / 2 - 0.085, 0.655, 0.05, { r: 0.012, puff: 0.006, veck: 0.003 }));
  ton(ljusTon(o.pled ?? '#cbb89a', 0.1), () => {
    dyna('tyg', 0.022, 0.3, d * 0.55, w / 2 + 0.024, 0.515, 0.05, { r: 0.009, puff: 0.003, veck: 0.002 });
    for (let i = 0; i < 14; i++) box('tyg', 0.006, 0.05, 0.012, w / 2 + 0.024, 0.345, 0.05 + d * 0.53 * (i / 13 - 0.5));
  });
}
function fatolj(o = {}) {
  hind(0.8, 0.8, 0, 0, 'fåtölj');
  skugga(0, 0, 0.8, 0.8, 0, 0.16, 0.5);
  ton('#7a5a3c', () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('ek', 0.018, 0.012, 0.16, sx * 0.3, 0.08, sz * 0.3, 8); });
  ton(ljusTon(o.ton ?? '#b98066', 0.25), () => {
    dyna('tyg', 0.78, 0.2, 0.78, 0, 0.26, 0, { r: 0.06, puff: 0.006, fram: 0.01, sida: 0.006 });
    dyna('tyg', 0.78, 0.55, 0.16, 0, 0.56, -0.31, { r: 0.075, puff: 0.012, fram: 0.022, bak: 0.008, sida: 0.006, veck: 0.002, rx: -0.12 });
    for (const s of [-1, 1]) dyna('tyg', 0.14, 0.3, 0.66, s * 0.32, 0.48, 0.02, { r: 0.065, puff: 0.01, sida: 0.008, fram: 0.012 });
    dyna('tyg', 0.5, 0.13, 0.56, 0, 0.42, 0.06, { r: 0.04, puff: 0.02, sjunk: 0.01, fram: 0.012, sida: 0.005, veck: 0.002 });
  });
}
function stol(o = {}) {
  hind(0.44, 0.44, 0, 0, 'stol');
  skugga(0, 0, 0.44, 0.44, 0, 0.1, 0.32);
  ton(o.ek ?? '#e8d3b4', () => {
    rbx('ek', 0.44, 0.035, 0.43, 0, 0.455, 0, 0.012, 0, 0, 1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lagg('ek', new T.CylinderGeometry(0.016, 0.012, 0.44, 8), mx(sx * 0.18, 0.22, sz * 0.17, 0, sz * 0.05, -sx * 0.05));
    for (const sx of [-1, 1]) cyl('ek', 0.012, 0.012, 0.38, sx * 0.19, 0.66, -0.2, 8);
    rbx('ek', 0.43, 0.1, 0.022, 0, 0.8, -0.205, 0.01, 0, -0.08, 1);
  });
  ton(o.dyna ?? '#d6cab6', () => dyna('tyg', 0.38, 0.032, 0.37, 0, 0.488, 0.01, { r: 0.013, puff: 0.01, nx: 6, ny: 2, nz: 6 }));
}
function bord(w, d, h = 0.74, o = {}) {
  hind(w, d, 0, 0, 'bord');
  skugga(0, 0, w, d, 0, 0.18, 0.28);
  ton(o.ek ?? '#e2c7a2', () => {
    rbx('ek', w, 0.032, d, 0, h - 0.016, 0, 0.01, 0, 0, 2);
    rbx('ek', w - 0.12, 0.06, d - 0.12, 0, h - 0.062, 0, 0.005, 0, 0, 1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lagg('ek', new T.CylinderGeometry(0.024, 0.017, h - 0.032, 10), mx(sx * (w / 2 - 0.08), (h - 0.032) / 2, sz * (d / 2 - 0.08)));
  });
}
function soffbord(r = 0.42, h = 0.4) {
  hind(r * 2, r * 2, 0, 0, 'soffbord');
  skugga(0, 0, r * 2, r * 2, 0, 0.12, 0.35);
  ton('#d9b994', () => { cyl('ek', r, r, 0.035, 0, h - 0.0175, 0, 40); cyl('ek', r * 0.55, r * 0.6, h - 0.035, 0, (h - 0.035) / 2, 0, 28); });
  vas(0.12, h, -0.05, '#e9e2d6', 0.22, true);
  bocker(-0.14, h, 0.08, 0.3, 3, true);
}
function vas(x, y, z, fg = '#d8d0c2', h = 0.2, kvistar = false) {
  ton(fg, () => svarv('keramik', [[0, 0], [0.05, 0], [0.065, h * 0.35], [0.05, h * 0.8], [0.03, h * 0.92], [0.034, h], [0.028, h], [0, h * 0.9]], x, y, z, 20));
  if (kvistar) ton('#7f8f68', () => { for (let i = 0; i < 5; i++) { const a = i * 1.3, l = 0.22 + (i % 3) * 0.06;
    lagg('blad', new T.CylinderGeometry(0.003, 0.004, l, 4), mx(x + Math.cos(a) * 0.04, y + h + l / 2 - 0.05, z + Math.sin(a) * 0.04, 0, Math.sin(a) * 0.25, -Math.cos(a) * 0.25));
    for (let k = 0; k < 4; k++) lagg('blad', new T.SphereGeometry(0.02, 5, 3).scale(1, 0.25, 0.55), mx(x + Math.cos(a) * (0.05 + k * 0.025), y + h + l * (0.35 + k * 0.17), z + Math.sin(a) * (0.05 + k * 0.025), a + k, 0.4)); } });
}
const BOKTON = ['#a24a2e', '#3f4c55', '#d8ccb6', '#7c8794', '#b8735a', '#e9e2d4', '#6a7a6c', '#c9a46a'];
function bocker(x, y, z, ry, n, ligg = false) {
  let yy = y, xx = 0;
  for (let i = 0; i < n; i++) {
    const fg = BOKTON[(i * 3 + Math.round(x * 7 + z * 5)) % BOKTON.length], w = 0.15 + (i % 3) * 0.03, t = 0.025 + (i % 2) * 0.012, d = 0.2 + (i % 2) * 0.03;
    if (ligg) { ton(fg, () => box('vit', d, t, w, x, yy + t / 2, z, ry + i * 0.12)); yy += t; }
    else { const hh = 0.2 + (i % 4) * 0.025; ton(fg, () => med(x, y, z, ry, () => box('vit', t, hh, 0.17, xx, hh / 2, 0))); xx += t + 0.002; }
  }
}
// vävd matta: botten med mörkare kant, ljusare spegel och två vävda ränder vid kortändarna
function matta(x, z, w, d, fg = '#e3dbcd', ry = 0, y = 0) {
  med(x, y, z, ry, () => {
    const lz = d >= w, rand = (o, b, f, h) => ton(f, () => { for (const s of [-1, 1]) box('tyg', lz ? w - 0.16 : b, 0.002, lz ? b : d - 0.16, lz ? 0 : s * (w / 2 - o), h, lz ? s * (d / 2 - o) : 0); });
    ton(skiftTon(fg, 0.84), () => rbx('tyg', w, 0.011, d, 0, 0.006, 0, 0.005, 0, 0, 1));
    ton(fg, () => box('tyg', w - 0.07, 0.003, d - 0.07, 0, 0.0125, 0));
    if (Math.min(w, d) < 0.9) { rand(0.16, 0.05, skiftTon(fg, 0.7), 0.0145); return; }
    rand(0.2, 0.07, skiftTon(fg, 0.68), 0.0145); rand(0.31, 0.02, '#b98a6a', 0.0145);
  });
}
// krukväxt: kruka och en rundad buske av blad (fikus/oliv), s = skala
// ett spetsigt blad, vikt längs mittnerven (sex trianglar)
function bladForm(b, l) {
  const g = new T.BufferGeometry(), v = b * 0.28;
  g.setAttribute('position', new T.Float32BufferAttribute([0, -l, 0, b * 0.72, -l * 0.4, v, b * 0.85, l * 0.15, v, 0, l, -v, -b * 0.85, l * 0.15, v, -b * 0.72, -l * 0.4, v, 0, l * 0.1, 0], 3));
  g.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]); g.computeVertexNormals(); return g;
}
function vaxt(x, y, z, s = 1, fg = '#e9e3d8', typ = 'buske') {
  let sd = Math.round(Math.abs(x * 131 + z * 71 + y * 17)) + 3; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const kr = 0.15 * s, kh = 0.3 * s;
  if (y - G[Math.min(VN, 2)] < 0.05) hind(kr * 2 + 0.06, kr * 2 + 0.06, x, z, 'växt');
  skugga(x, z, kr * 2, kr * 2, 0, 0.1, 0.4, y + 0.004);
  ton(fg, () => svarv('keramik', [[0, 0], [kr * 0.75, 0], [kr * 0.95, kh * 0.5], [kr, kh], [kr * 0.92, kh], [0, kh * 0.9]], x, y, z, 22));
  ton('#4a3a2c', () => cyl('svart', kr * 0.9, kr * 0.9, 0.01, x, y + kh * 0.93, z, 16));
  // små krukväxter (hyllor, handfat): ingen synlig stam, tätare och större blad (annars blev de en borste)
  const liten = s < 0.5, hojd = (typ === 'trad' ? 1.3 : liten ? 0.45 : 0.7) * s;
  if (!liten) ton('#6b5544', () => cyl('ek', 0.012 * s, 0.018 * s, hojd * 0.75, x, y + kh + hojd * 0.37, z, 6));
  const N = typ === 'trad' ? 90 : liten ? 34 : 60, mitt = y + kh + hojd * (typ === 'trad' ? 0.7 : 0.55), R = (typ === 'trad' ? 0.38 : liten ? 0.42 : 0.32) * s;
  const TON = ['#5f7f4c', '#6e8f58', '#557446', '#7c9a62', '#4f6b40'];
  for (let i = 0; i < N; i++) {
    const a = r() * 2 * PI, e = (r() - 0.35) * PI * 0.8, rr = R * (0.45 + 0.55 * r());
    const px = x + Math.cos(a) * Math.cos(e) * rr, py = mitt + Math.sin(e) * rr * (typ === 'trad' ? 1.3 : 0.9), pz = z + Math.sin(a) * Math.cos(e) * rr;
    const bl = 0.05 * Math.max(s, liten ? 0.6 : 0), g = bladForm(bl * (typ === 'trad' ? 1.2 : 0.9), bl * (typ === 'trad' ? 1.9 : 2.4));
    ton(TON[i % TON.length], () => lagg('blad', g, new T.Matrix4().compose(V(px, py, pz), new T.Quaternion().setFromEuler(new T.Euler(r() * 2 - 1 - 0.6, a + PI / 2 + (r() - 0.5), r() - 0.5)), V(1, 1, 1))));
  }
}
// tavla på vägg: lokal ram där väggen ligger i z = 0 och tavlan hänger framför (+z)
const MOTIV = [['#e8e0d2', '#c48a68', '#7f8f78', '#2f3a40'], ['#efe9df', '#a9b39b', '#d9b48a', '#6c7a86'], ['#f1ece4', '#384650', '#cbb89a', '#b9735a']];
function tavla(w, h, motiv = 0, ram = '#d6b88f') {
  const M = MOTIV[motiv % MOTIV.length], W = w - 0.05, H = h - 0.05;
  ton(ram, () => { rbx('ek', w, 0.025, 0.03, 0, h / 2 - 0.0125, 0.015, 0.004); rbx('ek', w, 0.025, 0.03, 0, -h / 2 + 0.0125, 0.015, 0.004);
    rbx('ek', 0.025, h, 0.03, -w / 2 + 0.0125, 0, 0.015, 0.004); rbx('ek', 0.025, h, 0.03, w / 2 - 0.0125, 0, 0.015, 0.004); });
  ton(M[0], () => box('vit', w - 0.05, h - 0.05, 0.01, 0, 0, 0.01));
  if (motiv === 3) {   // havet i kvällsljus: himmel, sol, vatten och en låg ö
    ton('#ecd6bd', () => box('vit', W - 0.12, H - 0.12, 0.002, 0, 0, 0.016));
    ton('#d98f62', () => lagg('vit', new T.CircleGeometry(H * 0.13, 28), mx(w * 0.12, h * 0.1, 0.0175)));
    ton('#6f8d99', () => box('vit', W - 0.12, (H - 0.12) * 0.42, 0.002, 0, -(H - 0.12) * 0.29, 0.0175));
    ton('#4e6570', () => lagg('vit', new T.CircleGeometry(w * 0.2, 24, 0, PI).scale(1, 0.22, 1), mx(-w * 0.16, -(H - 0.12) * 0.08, 0.019)));
    ton('#9db3b8', () => { for (let i = 0; i < 4; i++) box('vit', w * (0.16 - i * 0.02), 0.006, 0.001, w * 0.12, -(H - 0.12) * (0.14 + i * 0.07), 0.0192); });
    return;
  }
  if (motiv === 4 || motiv === 5) {   // pressad växt: en stjälk med blad
    ton('#6d7d5c', () => { box('vit', 0.006, H * 0.62, 0.002, 0, -H * 0.02, 0.016);
      const n = motiv === 4 ? 9 : 7; for (let i = 0; i < n; i++) { const sd = i % 2 ? 1 : -1, t = i / (n - 1), l = H * (0.17 - 0.08 * t); lagg('vit', new T.CircleGeometry(l / 2, 14).scale(1, motiv === 4 ? 0.34 : 0.62, 1), mx(sd * l * 0.46, -H * 0.24 + H * 0.53 * t, 0.0172 + i * 0.0002, 0, 0, sd * 0.55)); } });
    return;
  }
  // abstrakt motiv: mjuka former i dova toner
  ton(M[1], () => lagg('vit', new T.CircleGeometry(Math.min(w, h) * 0.22, 32), mx(-w * 0.1, h * 0.08, 0.0165)));
  ton(M[2], () => box('vit', w * 0.42, h * 0.3, 0.002, w * 0.12, -h * 0.14, 0.016));
  ton(M[3], () => box('vit', w * 0.03, h * 0.55, 0.002, w * 0.2, h * 0.05, 0.0172));
}
function konst(x, y, z, ry, w, h, motiv = 0, ram) { med(x, y, z, ry, () => tavla(w, h, motiv, ram)); }

// lampor: (x, y, z) i enhetens system; punkterna sparas för visarens kvällsljus
function ljusPunkt(x, y, z, typ, styrka = 1) { const p = V(x, y, z).applyMatrix4(BAS); LJUSP.push({ pos: p, typ, styrka, vaning: VN }); if (LAMPA) LAMPA.punkter.push({ pos: p, styrka }); }
function pendel(x, yTak, z, drop = 0.7, typ = 'kupa', r = 0.2) {
  const ylr = yTak - drop;
  lampRum(x, ylr, z, () => pendel0(x, yTak, z, drop, typ, r), [x, ylr - r * 0.55, z, 2 * r + 0.08, r * 1.3 + 0.14, 2 * r + 0.08]);
}
function pendel0(x, yTak, z, drop, typ, r) {
  const yl = yTak - drop;
  ton('#2a2826', () => { cyl('svart', 0.004, 0.004, drop, x, yTak - drop / 2, z, 5); cyl('svart', 0.045, 0.045, 0.02, x, yTak - 0.01, z, 16); });
  if (typ === 'kupa') {
    ton('#efe6d6', () => lagg('skarm', new T.SphereGeometry(r, 28, 10, 0, 2 * PI, 0, PI / 2.1), mx(x, yl - r * 0.75, z)));
    lagg('lampa', new T.SphereGeometry(0.04, 12, 8), mx(x, yl - r * 0.55, z));
  } else if (typ === 'glob') {
    lagg('lampa', new T.SphereGeometry(r, 24, 16), mx(x, yl - r, z));
  } else {   // 'kon': smal linnekon (över köksbänken)
    ton('#e8dfcf', () => lagg('skarm', new T.CylinderGeometry(r * 0.3, r, r * 1.1, 24, 1, true), mx(x, yl - r * 0.55, z)));
    lagg('lampa', new T.SphereGeometry(0.035, 10, 6), mx(x, yl - r * 0.75, z));
  }
  ljusPunkt(x, yl - r * 0.7, z, 'pendel');
}
function plafond(x, yTak, z, r = 0.17) { lampRum(x, yTak - 0.05, z, () => plafond0(x, yTak, z, r), [x, yTak - 0.05, z, 2 * r + 0.08, 0.14, 2 * r + 0.08]); }
function plafond0(x, yTak, z, r) {
  ton('#f4f1ea', () => lagg('lampa', new T.SphereGeometry(r, 24, 8, 0, 2 * PI, PI / 2, PI / 2).scale(1, 0.35, 1), mx(x, yTak - 0.004, z)));
  ljusPunkt(x, yTak - 0.08, z, 'tak', 0.8);
}
function golvlampa(x, y, z) { lampRum(x, y + 1.0, z, () => golvlampa0(x, y, z), [x, y + 0.85, z, 0.42, 1.7, 0.42]); }
function golvlampa0(x, y, z) {
  hind(0.3, 0.3, x, z, 'golvlampa');
  skugga(x, z, 0.3, 0.3, 0, 0.08, 0.35, y + 0.004);
  ton('#d4b48c', () => { cyl('ek', 0.14, 0.15, 0.025, x, y + 0.0125, z, 24); cyl('ek', 0.012, 0.012, 1.35, x, y + 0.7, z, 8); });
  ton('#efe6d6', () => lagg('skarm', new T.CylinderGeometry(0.15, 0.2, 0.3, 28, 1, true), mx(x, y + 1.45, z)));
  lagg('lampa', new T.SphereGeometry(0.04, 10, 6), mx(x, y + 1.42, z));
  ljusPunkt(x, y + 1.42, z, 'golv', 0.7);
}
function bordslampa(x, y, z, s = 1) { lampRum(x, y + 0.2 * s, z, () => bordslampa0(x, y, z, s), [x, y + 0.2 * s, z, 0.32 * s, 0.42 * s, 0.32 * s]); }
function bordslampa0(x, y, z, s) {
  ton('#d9cbb6', () => svarv('keramik', [[0, 0], [0.07 * s, 0], [0.085 * s, 0.08 * s], [0.06 * s, 0.2 * s], [0.015 * s, 0.24 * s], [0, 0.24 * s]], x, y, z, 20));
  ton('#efe6d6', () => lagg('skarm', new T.CylinderGeometry(0.1 * s, 0.14 * s, 0.17 * s, 24, 1, true), mx(x, y + 0.31 * s, z)));
  lagg('lampa', new T.SphereGeometry(0.03 * s, 10, 6), mx(x, y + 0.29 * s, z));
  ljusPunkt(x, y + 0.3 * s, z, 'bord', 0.4);
}
// säng: w bred, l lång; huvudänden mot −z lokalt (gaveln mot väggen), fotänden mot +z
function sang(w, l = 2.05, o = {}) {
  hind(w + 0.14, l + 0.1, 0, -0.03, 'säng');
  skugga(0, 0, w + 0.06, l + 0.06, 0, 0.22, 0.7);
  ton('#7a5a3c', () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('ek', 0.022, 0.02, 0.09, sx * (w / 2 - 0.06), 0.045, sz * (l / 2 - 0.08), 10); });
  ton(ljusTon(o.ram ?? '#c4b9a6', 0.35), () => {
    dyna('tyg', w + 0.06, 0.24, l + 0.02, 0, 0.21, 0, { r: 0.04, puff: 0.003, sida: 0.006, fram: 0.006 });
    dyna('tyg', w + 0.12, 0.1, o.gavel ?? 1.0, 0, (o.gavel ?? 1.0) / 2 + 0.1, -l / 2 - 0.04, { r: 0.04, puff: 0.012, botten: 0.004, rx: PI / 2 });
  });
  const ym = 0.53;
  ton('#efebe4', () => dyna('tyg', w, 0.2, l - 0.03, 0, 0.43, 0.01, { r: 0.05, puff: 0.004, sida: 0.006, fram: 0.006 }));
  // täcke: tjockt och mjukt, hänger ned över sidorna och fotänden
  const tf = o.tacke ?? '#f1e9dc', zt0 = -l / 2 + 0.55, zt1 = l / 2 + 0.03, lt = zt1 - zt0;
  ton(tf, () => {
    dyna('tyg', w + 0.08, 0.07, lt, 0, ym + 0.035, (zt0 + zt1) / 2, { r: 0.03, puff: 0.012, veck: 0.004, sida: 0.006 });
    for (const s of [-1, 1]) dyna('tyg', 0.03, 0.24, lt - 0.02, s * (w / 2 + 0.045), ym - 0.08, (zt0 + zt1) / 2, { r: 0.012, puff: 0.002, sida: 0.004 });
    dyna('tyg', w + 0.08, 0.24, 0.03, 0, ym - 0.08, zt1 + 0.01, { r: 0.012, puff: 0.002 });
  });
  // kuddar mot gaveln och prydnadskuddar
  const np = w > 1.1 ? 2 : 1, kw = Math.min(0.7, w / np - 0.03), zH = -l / 2 + 0.075;
  const vila = (bw, bh, bd, x, zBak, t, ry, fg) => {
    const b = 0.15 * bh, cy = ym + b * Math.cos(t) + bd / 2 * Math.sin(t) - 0.008, cz = zBak + bd / 2 * Math.cos(t) + b * Math.sin(t);
    ton(fg, () => kuddeRund('tyg', bw, bh, bd, x, cy, cz, { rx: t, ry, nx: 10, nz: 8 }));
  };
  for (let i = 0; i < np; i++) vila(kw, 0.17, 0.5, np === 1 ? 0 : (i ? 1 : -1) * (kw / 2 + 0.012), zH, 0.26, 0, '#f2eee8');
  const pk = np === 2 ? [[-0.21, '#dcd1bf', 0.06], [0.21, o.kudde ?? '#a9b39b', -0.06]] : [[0, o.kudde ?? '#a9b39b', 0]];
  pk.forEach(([x, fg, ry]) => vila(0.44, 0.15, 0.44, x, zH + 0.2, 0.95, ry, fg));
  // pläd över fotänden
  ton(ljusTon(o.pled ?? '#b5ab9a', 0.25), () => {
    dyna('tyg', w + 0.1, 0.025, 0.5, 0, ym + 0.085, l / 2 - 0.27, { r: 0.01, puff: 0.004, veck: 0.003 });
    for (const s of [-1, 1]) dyna('tyg', 0.022, 0.2, 0.5, s * (w / 2 + 0.065), ym - 0.02, l / 2 - 0.27, { r: 0.009, puff: 0.002 });
  });
}
function nattbord(sida = 1) {
  hind(0.46, 0.38, 0, 0, 'nattduksbord');
  skugga(0, 0, 0.42, 0.38, 0, 0.1, 0.45);
  ton('#dcbf98', () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lagg('ek', new T.CylinderGeometry(0.014, 0.01, 0.2, 8), mx(sx * 0.18, 0.1, sz * 0.13));
    rbx('ek', 0.42, 0.3, 0.34, 0, 0.35, -0.01, 0.01, 0, 0, 1);
    rbx('ek', 0.46, 0.02, 0.38, 0, 0.51, 0, 0.006, 0, 0, 2);
  });
  ton('#c8a57c', () => rbx('ek', 0.38, 0.11, 0.012, 0, 0.42, 0.163, 0.004, 0, 0, 1));
  ton('#3a2e24', () => lagg('ek', new T.SphereGeometry(0.011, 10, 6), mx(0, 0.42, 0.175)));
  bordslampa(0.1 * sida, 0.52, -0.02);
  bocker(-0.1 * sida, 0.52, 0.05, 0.15, 2, true);
}
// garderob: n luckor, framsidan mot +z, höjd h (till taket)
// garderobens insida (syns när luckorna öppnas): rygg, sidor, golv, tak, mellanväggar, hyllplan,
// klädstång med kläder och skokartonger. Framkanten vid z = d/2 − 0,02 (bakom luckorna).
const KLADTON = ['#e9e3d8', '#3f4c55', '#b8735a', '#d8ccb6', '#7c8794', '#2f3133', '#a9b39b', '#efe9df', '#c9a46a'];
function garderobInsida(w, d, h, grans) {
  const zb = -d / 2, zf = d / 2 - 0.02, y0 = 0.07, y1 = h - 0.01, x0 = -w / 2, x1 = w / 2;
  ton('#e6e1d8', () => {
    boxG('vit', x0, x1, y0, y1, zb, zb + 0.016);
    for (const x of [x0 + 0.009, x1 - 0.009]) boxG('vit', x - 0.009, x + 0.009, y0, y1, zb, zf);
    boxG('vit', x0, x1, y0, y0 + 0.018, zb, zf); boxG('vit', x0, x1, y1 - 0.018, y1, zb, zf);
    grans.forEach(x => boxG('vit', x - 0.009, x + 0.009, y0, y1, zb, zf));
  });
  inuti(() => garderobInnehall(d, h, grans, x0, x1, zb, zf, y0));   // stommen ritas alltid (springorna mellan luckorna), innehållet när den är öppen
}
function garderobInnehall(d, h, grans, x0, x1, zb, zf, y0) {
  const kanter = [x0 + 0.018, ...grans.flatMap(x => [x - 0.009, x + 0.009]), x1 - 0.018];
  for (let k = 0; k < kanter.length; k += 2) {
    const a = kanter[k], b = kanter[k + 1], yh = h - 0.38;
    ton('#efece6', () => boxG('vit', a, b, yh + 0.04, yh + 0.058, zb + 0.016, zf - 0.01));   // hyllplan
    ton('#c9c6c0', () => cyl('stal', 0.012, 0.012, b - a, (a + b) / 2, yh - 0.03, (zb + zf) / 2, 10, false, 0, PI / 2));
    const nk = Math.max(2, Math.floor((b - a - 0.08) / 0.075));
    for (let i = 0; i < nk; i++) {
      const x = a + 0.06 + (b - a - 0.12) * (i + 0.5) / nk, lang = 0.75 + ((i * 7 + k) % 4) * 0.12, fg = KLADTON[(i * 5 + k * 3) % KLADTON.length];
      ton('#2b2a28', () => box('svart', 0.004, 0.06, 0.34, x, yh - 0.06, (zb + zf) / 2));
      ton(fg, () => box('tyg', 0.035, lang, Math.min(0.46, d - 0.16), x, yh - 0.09 - lang / 2, (zb + zf) / 2, 0, 0, (i % 3 - 1) * 0.02));
    }
    for (let i = 0; i < Math.floor((b - a) / 0.34); i++) ton(i % 2 ? '#d8ccb6' : '#b8a48a', () => box('vit', 0.3, 0.12, 0.2, a + 0.17 + i * 0.34, y0 + 0.078, zb + 0.14));
  }
}
function garderob(w, d, h, n, o = {}) { try { garderob0(w, d, h, n, o); } finally { SKAP = -1; } }
function garderob0(w, d, h, n, o) {
  hind(w, d, 0, 0, 'garderob');
  skugga(0, 0, w, d, 0, 0.1, 0.4);
  const fg = o.ton ?? '#eeebe4';
  ton('#3a3733', () => box('vit', w - 0.02, 0.07, d - 0.06, 0, 0.035, -0.03));
  const dw = w / n, grans = [];
  for (let i = 2; i < n; i += 2) grans.push(-w / 2 + dw * i);
  if (IA) garderobInsida(w, d, h, grans);
  else ton(skiftTon(fg, 0.97), () => box('vit', w, h - 0.07, d - 0.03, 0, 0.07 + (h - 0.07) / 2, -0.015));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + dw * (i + 0.5), hs = i % 2 === 0 ? -1 : 1;   // gångjärnet på motsatt sida om handtaget
    const xh = x + hs * (dw / 2 - 0.002);
    rorlig(o.spegel === i ? 'Spegeldörr' : 'Garderobsdörr', 'lucka', mx(xh, 0, d / 2), 'y', vridTecken(-hs * dw, 0, 0, 1) * 1.6, 0, () => {
      ton(fg, () => rbx('vit', dw - 0.004, h - 0.08, 0.02, x, 0.07 + (h - 0.08) / 2 + 0.003, d / 2 - 0.01, 0.003, 0, 0, 1));
      // spegeldörr (hallen): spegelglas med fasad kant på luckan
      if (o.spegel === i) { ton('#dfe5e6', () => rbx('stal', dw - 0.1, h - 0.5, 0.006, x, 0.07 + (h - 0.08) / 2 + 0.06, d / 2 + 0.002, 0.004, 0, 0, 1)); return; }
      const hx = x - hs * (dw / 2 - 0.045);
      // långa stånghandtag i svart (som Bygg onlines garderober)
      ton('#2b2a28', () => { rbx('svart', 0.014, 0.6, 0.014, hx, 1.1, d / 2 + 0.03, 0.006, 0, 0, 1); for (const s of [-1, 1]) cyl('svart', 0.005, 0.005, 0.03, hx, 1.1 + s * 0.26, d / 2 + 0.012, 8, false, PI / 2); });
    });
  }
}
// skjutdörrsgarderob: tre dörrar i ek med smala ramar
function skjutGarderob(w, d, h) { try { skjutGarderob0(w, d, h); } finally { SKAP = -1; } }
function skjutGarderob0(w, d, h) {
  hind(w, d, 0, 0, 'garderob');
  skugga(0, 0, w, d, 0, 0.1, 0.4);
  if (IA) { ton('#3a3733', () => box('vit', w - 0.02, 0.07, d - 0.08, 0, 0.035, -0.04)); garderobInsida(w, d - 0.05, h - 0.04, [-w / 6, w / 6]); }
  else ton('#efece6', () => box('vit', w, h, d - 0.06, 0, h / 2, -0.03));
  const n = 3, dw = w / n + 0.03;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5), z = d / 2 - 0.045 + (i % 2) * 0.03;
    // dörrarna glider i sina spår: de bakre in bakom mittdörren, mittdörren åt höger
    rorlig('Skjutdörr', 'skjut', mx(0, 0, 0), 'x', i === 2 ? -w / 3 : w / 3, 0, () => {
      ton(i === 1 ? '#efece6' : '#e3caa6', () => rbx(i === 1 ? 'vit' : 'ek', dw, h - 0.06, 0.02, x, h / 2, z, 0.004, 0, 0, 1));
      ton('#8b8780', () => box('stal', 0.012, h - 0.08, 0.026, x + dw / 2 - 0.006, h / 2, z));
    });
  }
  ton('#e4e0d8', () => box('vit', w, 0.04, d - 0.02, 0, h - 0.02, 0.01));
}
function hylla(w, h, d, hyllor, o = {}) {
  hind(w, d, 0, 0, 'hylla');
  skugga(0, 0, w, d, 0, 0.1, 0.35);
  ton(o.ton ?? '#dcbf98', () => {
    for (const s of [-1, 1]) box('ek', 0.022, h, d, s * (w / 2 - 0.011), h / 2, 0);
    box('ek', w, 0.022, d, 0, h - 0.011, 0); box('ek', w, 0.022, d, 0, 0.05, 0);
    hyllor.forEach(y => box('ek', w - 0.044, 0.02, d, 0, y, 0));
  });
  // böcker och saker på hyllorna
  [0.061, ...hyllor.map(y => y + 0.01)].forEach((y, i) => {
    if (i % 3 === 2) { vas(-w / 4, y, 0, i % 2 ? '#d8cfc0' : '#a9b39b', 0.16); bocker(w / 6, y, 0, 0.1, 3, true); }
    else bocker(-w / 2 + 0.06 + (i % 2) * 0.1, y, 0, 0, Math.max(3, Math.floor((w - 0.3) / 0.045)), false);
  });
}

// ---------------------------------------------------------------------------------------------
// Badrum: wc, handfat med spegel, dusch med glas, kakel
// ---------------------------------------------------------------------------------------------
function toalett() {
  hind(0.5, 0.82, 0, 0.17, 'wc');
  skugga(0, 0.08, 0.34, 0.5, 0, 0.12, 0.26);
  ton('#ece8e1', () => rbx('kakel', 0.62, 1.1, 0.2, 0, 0.55, -0.12, 0.01));
  ton('#dcbf98', () => rbx('ek', 0.64, 0.03, 0.22, 0, 1.115, -0.12, 0.008));
  ton('#f6f5f2', () => rbx('vit', 0.25, 0.165, 0.012, 0, 0.98, -0.014, 0.005));
  const sk = new T.LatheGeometry([[0, 0.0], [0.06, 0.0], [0.115, 0.012], [0.15, 0.05], [0.172, 0.11], [0.18, 0.17], [0.178, 0.2], [0.168, 0.212], [0.15, 0.212], [0.13, 0.19], [0.09, 0.12], [0.0, 0.1]].map(q => new T.Vector2(q[0], q[1])), 32);
  const ps = sk.attributes.position;
  for (let i = 0; i < ps.count; i++) { let x = ps.getX(i), z = ps.getZ(i) * 1.42; if (z < 0) x *= 1 - 0.22 * (-z / 0.26); ps.setXYZ(i, x, ps.getY(i), z); }
  sk.computeVertexNormals();
  ton('#f6f5f1', () => { lagg('keramik', sk, mx(0, 0.2, 0.25)); rbx('keramik', 0.22, 0.2, 0.12, 0, 0.32, 0.03, 0.05, 0, 0, 3); });
  const ring = new T.TorusGeometry(0.138, 0.017, 8, 32).rotateX(PI / 2); ring.scale(1.0, 0.42, 1.42);
  ton('#f9f8f5', () => lagg('keramik', ring, mx(0, 0.419, 0.26)));
  const lock = new T.SphereGeometry(0.4, 32, 5, 0, 2 * PI, 0, 0.42); lock.scale(1.0, 0.32, 1.42);
  ton('#fbfaf7', () => lagg('keramik', lock, mx(0, 0.426 - 0.4 * Math.cos(0.42) * 0.32, 0.26)));
  ton('#fbfaf7', () => cyl('tyg', 0.052, 0.052, 0.1, 0.26, 0.62, 0.03, 20, false, 0, PI / 2));
  ton('#2a2826', () => cyl('svart', 0.005, 0.005, 0.13, 0.26, 0.62, 0.03, 8, false, 0, PI / 2));
}
// vägghängt kommodskåp i ek med skålhandfat, rund spegel och vägglampa (väggen i z = 0)
function handfat() {
  hind(0.6, 0.47, 0, 0.235, 'handfat');
  skugga(0, 0.25, 0.6, 0.45, 0, 0.12, 0.25);
  ton('#d8b88e', () => rbx('ek', 0.6, 0.42, 0.45, 0, 0.6, 0.225, 0.01));
  ton('#c29e72', () => box('ek', 0.56, 0.003, 0.01, 0, 0.6, 0.451));
  ton('#f7f6f2', () => { svarv('keramik', [[0, 0], [0.17, 0], [0.2, 0.04], [0.205, 0.12], [0.195, 0.125], [0.17, 0.05], [0, 0.03]], 0, 0.81, 0.24, 32); });
  ton('#c9c6c0', () => { cyl('stal', 0.012, 0.012, 0.2, 0, 1.0, 0.06, 12); cyl('stal', 0.008, 0.008, 0.13, 0, 1.09, 0.12, 8, false, PI / 2); });
  const spak = rorlig('Spak', 'spak', mx(0, 1.104, 0.06), 'x', -0.5, 0, () => ton('#c9c6c0', () => { cyl('stal', 0.013, 0.013, 0.012, 0, 1.106, 0.06, 12); rbx('stal', 0.012, 0.009, 0.09, 0, 1.112, 0.1, 0.003, 0, 0, 1); }));
  const w = vattenStale('kran', 'Kranen vid handfatet', [0, 1.082, 0.184], 0.845, { ring: 0.055, spak });
  traffYta(w, 0, 1.04, 0.12, 0.16, 0.2, 0.22);
  // rund spegel
  ton('#2a2826', () => cyl('svart', 0.31, 0.31, 0.015, 0, 1.55, 0.008, 40, false, PI / 2));
  ton('#dfe6e8', () => cyl('stal', 0.3, 0.3, 0.016, 0, 1.55, 0.01, 40, false, PI / 2));
  // tvålpump och en liten växt på kanten
  ton('#e6dccd', () => cyl('keramik', 0.03, 0.03, 0.15, 0.22, 0.885, 0.1, 14));
  vaxt(-0.22, 0.81, 0.1, 0.35, '#efe9df');
}
// glasad dusch i hörnet: (u0..u1, z0..z1) i enhetens system, hörnet vid (hu, hz)
function dusch(u0, u1, z0, z1, hu, hz, y) {
  const gu = hu === u1 ? u0 : u1, gz = hz === z1 ? z0 : z1;
  hindG(u0, u1, z0, z1, 'dusch');
  // klinkergolv i duschen (något lägre) och duschglas på de öppna sidorna
  ton('#d9d3ca', () => boxG('mosaik', u0, u1, y, y + 0.006, z0, z1));
  const h = 2.0;
  ton('#2a2826', () => boxG('svart', gu - 0.012, gu + 0.012, y, y + h, gz - 0.012, gz + 0.012));
  lagg('glas', new T.PlaneGeometry(Math.abs(hz - gz) - 0.05, h - 0.05), new T.Matrix4().makeRotationY(PI / 2).premultiply(new T.Matrix4().makeTranslation(gu, y + h / 2, (gz + hz) / 2)));
  lagg('glas', new T.PlaneGeometry(Math.abs(hu - gu) * 0.55, h - 0.05), new T.Matrix4().makeTranslation(gu + (hu - gu) * 0.275, y + h / 2, gz));
  ton('#2a2826', () => boxG('svart', gu, gu + (hu - gu) * 0.55, y + h - 0.01, y + h + 0.01, gz - 0.01, gz + 0.01));
  // takdusch och blandare på väggen
  const wu = hu, wz = (z0 + z1) / 2, s = hu === u1 ? -1 : 1;
  ton('#2a2826', () => { cyl('svart', 0.01, 0.01, 1.1, wu + s * 0.04, y + 1.55, wz, 8); cyl('svart', 0.11, 0.11, 0.015, wu + s * 0.2, y + 2.1, wz, 28); box('svart', 0.2, 0.015, 0.015, wu + s * 0.1, y + 2.1, wz); box('svart', 0.06, 0.12, 0.05, wu + s * 0.03, y + 1.0, wz); });
  // blandarens vred (vrids när duschen sätts på), duschen själv och träffytor vid vredet och duschhuvudet
  const spak = rorlig('Spak', 'spak', new T.Matrix4().makeTranslation(wu + s * 0.07, y + 1.0, wz), 'x', 1.1, 0, () => ton('#2a2826', () => {
    cyl('svart', 0.02, 0.02, 0.02, wu + s * 0.07, y + 1.0, wz, 16, false, 0, PI / 2); box('svart', 0.012, 0.012, 0.08, wu + s * 0.082, y + 1.0, wz + 0.035); }));
  const w = vattenStale('dusch', 'Duschen', [wu + s * 0.2, y + 2.09, wz], y + 0.008, { kon: 0.09, spak });
  if (w) { IA.proxy.push({ e: w, m: new T.Matrix4().compose(V(wu + s * 0.06, y + 1.0, wz), new T.Quaternion(), V(0.14, 0.2, 0.16)) }); IA.proxy.push({ e: w, m: new T.Matrix4().compose(V(wu + s * 0.2, y + 2.1, wz), new T.Quaternion(), V(0.28, 0.08, 0.28)) }); }
}
// kakel på väggarna i ett badrum (rummets insida), dörrar = [{sida, a, b, h}]
function kakla(v, u0, u1, z0, z1, hojd, dorrar = []) {
  const y0 = G[v], y1 = y0 + hojd, e = 0.006;
  const sidor = [['z0', V(0, 0, 1), (s, y) => V(s, y, z0 + e), u0, u1], ['z1', V(0, 0, -1), (s, y) => V(s, y, z1 - e), u0, u1],
    ['u0', V(1, 0, 0), (s, y) => V(u0 + e, y, s), z0, z1], ['u1', V(-1, 0, 0), (s, y) => V(u1 - e, y, s), z0, z1]];
  if (hojd > 0) for (const [namn, n, P, s0, s1] of sidor) {
    const hal = dorrar.filter(d => d.sida === namn).map(d => ({ s0: d.a, s1: d.b, v0: y0 - 1, v1: y0 + d.h + 0.01 }));
    ton('#ffffff', () => yta('kakel', P, n, s0, s1, y0 + 0.002, y1, hal));
  }
  ton('#d8d2c8', () => yta('klinker', (u, z) => V(u, y0 + 0.003, z), V(0, 1, 0), u0, u1, z0, z1));
}
function handdukstork(x, y, z, ry) {
  med(x, y, z, ry, () => {
    ton('#2a2826', () => { for (const s of [-1, 1]) box('svart', 0.02, 0.7, 0.02, s * 0.25, 1.15, 0.05); for (let i = 0; i < 5; i++) box('svart', 0.5, 0.015, 0.015, 0, 0.85 + i * 0.15, 0.05); });
    ton('#e9e1d3', () => dyna('tyg', 0.4, 0.45, 0.03, 0, 1.1, 0.07, { r: 0.012, puff: 0.004, veck: 0.004 }));
  });
}

// ---------------------------------------------------------------------------------------------
// Köket (entréplanet): bänk längs u = B − 0,15, högskåp, halvö med bardisk
// ---------------------------------------------------------------------------------------------
const LUCKA = '#e7e2d8', SKIVA = '#efece6';
function koket(v) {
  const y = G[v], ub = UB, d = 0.62, uf = ub - d;   // bänkens framkant u = 4,83
  const z0 = 4.4, z1 = 7.6, spis = 5.2, ho = 6.6;
  skugga(uf + d / 2, (z0 + z1) / 2, d, z1 - z0, 0, 0.12, 0.4, y + 0.004);
  // stomme, sockel, bänkskiva i ljus sten
  ton('#3b3835', () => boxG('vit', uf + 0.06, ub, y, y + 0.1, z0, z1));
  // stommen och skivan med ett riktigt hål för diskhon (u uf+0,11 … ub−0,13, z ho ± 0,27)
  ton('#e9e5de', () => { boxG('vit', uf + 0.02, ub, y + 0.1, y + 0.87, z0, 5.7); boxG('vit', uf + 0.02, ub, y + 0.1, y + 0.87, ho + 0.3, z1); boxG('vit', uf + 0.02, ub, y + 0.1, y + 0.74, ho - 0.3, ho + 0.3); });
  // diskmaskinen (z 5,7–6,3): ihålig med stålinsida, två korgar och tallrikar (syns när luckan fälls ned)
  ton('#b9bbbd', () => { boxG('stal', uf + 0.02, ub, y + 0.1, y + 0.12, 5.7, 6.3); boxG('stal', ub - 0.04, ub, y + 0.12, y + 0.87, 5.7, 6.3); boxG('stal', uf + 0.02, ub, y + 0.85, y + 0.87, 5.7, 6.3);
    for (const z of [5.7, 6.28]) boxG('stal', uf + 0.02, ub, y + 0.12, y + 0.85, z, z + 0.02); });
  ton('#8e9195', () => { for (const yk of [y + 0.2, y + 0.55]) { boxG('stal', uf + 0.06, ub - 0.06, yk, yk + 0.008, 5.74, 6.26); for (const z of [5.74, 6.25]) boxG('stal', uf + 0.06, ub - 0.06, yk, yk + 0.1, z, z + 0.006); } });
  ton('#f3f1ec', () => { for (let i = 0; i < 7; i++) cyl('keramik', 0.1, 0.1, 0.008, uf + 0.3, y + 0.33, 5.8 + i * 0.065, 24, false, PI / 2); for (let i = 0; i < 6; i++) cyl('keramik', 0.035, 0.03, 0.11, uf + 0.12 + (i % 3) * 0.14, y + 0.62, 5.85 + Math.floor(i / 3) * 0.25, 14); });
  ton(SKIVA, () => {
    boxG('keramik', uf - 0.02, ub, y + 0.87, y + 0.9, z0, ho - 0.27); boxG('keramik', uf - 0.02, ub, y + 0.87, y + 0.9, ho + 0.27, z1 + 0.6);
    boxG('keramik', uf - 0.02, uf + 0.11, y + 0.87, y + 0.9, ho - 0.27, ho + 0.27); boxG('keramik', ub - 0.13, ub, y + 0.87, y + 0.9, ho - 0.27, ho + 0.27);
  });
  ton('#bdbbb6', () => cyl('stal', 0.035, 0.035, 0.004, (uf + 0.11 + ub - 0.13) / 2, y + 0.772, ho, 20));
  // luckor och lådor: fronter mot −u
  const front = (za, zb, typ) => {
    const yb = y + 0.11, yt = y + 0.86, H = yt - yb;
    const L = (a, b, c, e) => { ton(LUCKA, () => rbx('vit', 0.02, b - a - 0.004, e - c - 0.004, uf + 0.01, (a + b) / 2, (c + e) / 2, 0.003, 0, 0, 1));
      ton('#2b2a28', () => box('svart', 0.016, 0.012, Math.min(0.3, (e - c) * 0.6), uf - 0.006, b - 0.05, (c + e) / 2)); };
    // låda: fronten och lådan bakom (sidor, bakstycke, botten) glider ut 38 cm
    const lada = (a, b, c, e) => rorlig('Låda', 'lada', new T.Matrix4().makeTranslation(uf, 0, 0), 'x', -0.38, 0, () => {
      L(a, b, c, e);
      const h2 = Math.min(0.2, (b - a) * 0.62), y2 = a + 0.025;
      ton('#f1efea', () => { for (const z of [c + 0.03, e - 0.03]) boxG('vit', uf + 0.02, uf + 0.48, y2, y2 + h2, z - 0.006, z + 0.006); boxG('vit', uf + 0.47, uf + 0.48, y2, y2 + h2, c + 0.03, e - 0.03); boxG('vit', uf + 0.02, uf + 0.48, y2, y2 + 0.012, c + 0.03, e - 0.03); });
    });
    // lucka med gångjärn vid zh; skåpets insida (mörkare skiva och hyllkant) ligger i luckans volym, syns bara när den är öppen
    const lucka = (a, b, c, e, zh) => {
      ton('#d3cdc3', () => boxG('vit', uf + 0.016, uf + 0.019, a + 0.02, b - 0.02, c + 0.02, e - 0.02));
      ton('#ece8e1', () => boxG('vit', uf + 0.004, uf + 0.019, (a + b) / 2 - 0.009, (a + b) / 2 + 0.009, c + 0.02, e - 0.02));
      rorlig('Lucka', 'lucka', new T.Matrix4().makeTranslation(uf, 0, zh), 'y', vridTecken(0, zh === c ? e - c : c - e, -1, 0) * 1.6, 0, () => L(a, b, c, e));
    };
    if (typ === 'lador') { lada(yb, yb + H * 0.27, za, zb); lada(yb + H * 0.27, yb + H * 0.6, za, zb); lada(yb + H * 0.6, yt, za, zb); }
    else if (typ === 'disk') rorlig('Diskmaskin', 'lucka', new T.Matrix4().makeTranslation(uf, yb, (za + zb) / 2), 'z', 1.45, 0, () => { ton(LUCKA, () => rbx('vit', 0.02, H - 0.004, zb - za - 0.004, uf + 0.01, yb + H / 2, (za + zb) / 2, 0.003)); ton('#2b2a28', () => box('svart', 0.016, 0.012, 0.3, uf - 0.006, yt - 0.05, (za + zb) / 2)); });
    else if (typ === 'smal') lucka(yb, yt, za, zb, za);
    else { const m = (za + zb) / 2; lucka(yb, yt, za, m, za); lucka(yb, yt, m, zb, zb); }
  };
  front(z0, 4.9, 'lador'); front(4.9, 5.5, 'lador'); front(5.5, 5.7, 'smal'); front(5.7, 6.3, 'disk'); front(6.3, 6.9, 'dorr'); front(6.9, z1, 'lador');
  // häll (induktion) och diskho med blandare
  ton('#1d1c1b', () => boxG('svart', uf + 0.05, ub - 0.06, y + 0.9, y + 0.906, spis - 0.39, spis + 0.39));
  ton('#5c5955', () => { for (const [a, b] of [[-0.18, -0.15], [0.18, -0.15], [-0.18, 0.18], [0.18, 0.18]]) lagg('svart', new T.RingGeometry(0.075, 0.08, 24).rotateX(-PI / 2), new T.Matrix4().makeTranslation(uf + 0.31 + b * 0.75, y + 0.907, spis + a)); });
  ton('#c9c6c0', () => { boxG('stal', uf + 0.08, ub - 0.1, y + 0.75, y + 0.9015, ho - 0.3, ho - 0.27); boxG('stal', uf + 0.08, ub - 0.1, y + 0.75, y + 0.9015, ho + 0.27, ho + 0.3);
    boxG('stal', uf + 0.08, uf + 0.11, y + 0.75, y + 0.9015, ho - 0.3, ho + 0.3); boxG('stal', ub - 0.13, ub - 0.1, y + 0.75, y + 0.9015, ho - 0.3, ho + 0.3); boxG('stal', uf + 0.08, ub - 0.1, y + 0.75, y + 0.77, ho - 0.3, ho + 0.3); });
  ton('#c9c6c0', () => med(ub - 0.07, y + 0.9, ho, -PI / 2, () => {
    cyl('stal', 0.022, 0.025, 0.05, 0, 0.025, 0, 16);
    const kurva = new T.CatmullRomCurve3([V(0, 0.04, 0), V(0, 0.3, 0), V(0, 0.36, 0.06), V(0, 0.33, 0.2), V(0, 0.25, 0.22)]);
    lagg('stal', new T.TubeGeometry(kurva, 24, 0.012, 8), mx(0, 0, 0));
    // spaken på sidan (lyfts när vattnet sätts på) och vattnet ned i diskhon
    const spak = rorlig('Spak', 'spak', mx(0.022, 0.035, 0), 'z', 0.55, 0, () => { cyl('stal', 0.007, 0.007, 0.02, 0.03, 0.035, 0, 8, false, 0, PI / 2); rbx('stal', 0.075, 0.009, 0.013, 0.075, 0.04, 0, 0.003, 0, 0, 1); });
    const w = vattenStale('kran', 'Kranen i köket', [0, 0.247, 0.222], -0.128, { ring: 0.06, spak });
    traffYta(w, 0, 0.18, 0.1, 0.18, 0.4, 0.32);
  }));
  // stänkskydd i kakel och väggskåp med fläkt
  ton('#ffffff', () => yta('stank', (s, yy) => V(ub - 0.006, yy, s), V(-1, 0, 0), z0, z1, y + 0.9, y + 1.5));
  const ys = y + 1.5, yo = y + 2.4;
  ton('#e9e5de', () => { boxG('vit', ub - 0.35, ub, ys, yo, z0, spis - 0.32); boxG('vit', ub - 0.35, ub, ys, yo, spis + 0.32, 7.0); });
  const ovr = (za, zb) => {
    ton('#d3cdc3', () => boxG('vit', ub - 0.354, ub - 0.351, ys + 0.02, yo - 0.02, za + 0.02, zb - 0.02));
    ton('#ece8e1', () => { for (const yh of [ys + 0.3, ys + 0.6]) boxG('vit', ub - 0.366, ub - 0.351, yh - 0.009, yh + 0.009, za + 0.02, zb - 0.02); });
    rorlig('Överskåp', 'lucka', new T.Matrix4().makeTranslation(ub - 0.37, 0, za), 'y', vridTecken(0, zb - za, -1, 0) * 1.6, 0, () => {
      ton(LUCKA, () => rbx('vit', 0.02, yo - ys - 0.004, zb - za - 0.004, ub - 0.36, (ys + yo) / 2, (za + zb) / 2, 0.003)); ton('#2b2a28', () => box('svart', 0.016, 0.012, 0.2, ub - 0.375, ys + 0.05, (za + zb) / 2)); });
  };
  ovr(z0, spis - 0.32); for (let z = spis + 0.32; z < 6.99; z += 0.42) ovr(z, Math.min(7.0, z + 0.42));
  // köksfläkt i borstat stål (husritarens flakt): kåpa med fettfilter, lampor och knappar, skorsten till taket
  ton('#d4d2cd', () => {
    rbx('stal', 0.5, 0.05, 0.6, ub - 0.25, y + 1.575, spis, 0.004, 0, 0, 1);
    rbx('stal', 0.26, 0.12, 0.3, ub - 0.13, y + 1.66, spis, 0.004, 0, 0, 1);
    rbx('stal', 0.22, TK[v] - y - 1.715, 0.26, ub - 0.11, (y + 1.715 + TK[v]) / 2, spis, 0.003, 0, 0, 1);
  });
  ton('#a9a7a3', () => { box('stal', 0.42, 0.003, 0.52, ub - 0.25, y + 1.549, spis); for (let j = 0; j < 10; j++) box('stal', 0.4, 0.002, 0.004, ub - 0.25, y + 1.5465, spis - 0.225 + j * 0.05); });
  lampRum(ub - 0.44, y + 1.54, spis, () => { for (const s of [-1, 1]) lagg('lampa', new T.CircleGeometry(0.02, 14).rotateX(PI / 2), mx(ub - 0.44, y + 1.548, spis + s * 0.25)); }, [ub - 0.25, y + 1.56, spis, 0.5, 0.06, 0.6]);
  ton('#55575a', () => { for (let j = 0; j < 4; j++) cyl('svart', 0.006, 0.006, 0.003, ub - 0.5, y + 1.575, spis + 0.13 + j * 0.035, 12, false, 0, PI / 2); });
  ton('#d8d3ca', () => { boxG('vit', ub - 0.36, ub, yo, TK[v], z0, spis - 0.32); boxG('vit', ub - 0.36, ub, yo, TK[v], spis + 0.32, 7.0); });   // passbitar upp till taket
  hindG(uf - 0.03, ub, z0, z1, 'köksbänk');
  // öppen ekhylla vid fönstret mot vardagsrummet
  ton('#dcbf98', () => { boxG('ek', ub - 0.28, ub, y + 1.62, y + 1.65, 7.05, z1); });
  vas(ub - 0.14, y + 1.65, 7.3, '#d8cfc0', 0.18); bocker(ub - 0.14, y + 1.65, 7.5, PI / 2, 2, true);
  // halvön: skåp mot köket, bardisk i ek mot vardagsrummet
  const pa = 3.6, pz0 = z1, pz1 = 8.2;
  ton('#3b3835', () => boxG('vit', pa + 0.06, uf, y, y + 0.1, pz0, pz1 - 0.06));
  ton('#e9e5de', () => boxG('vit', pa, uf, y + 0.1, y + 0.87, pz0, pz1));
  for (let u = pa, i = 0; u < uf - 0.01; u += 0.41, i++) {
    const ub2 = Math.min(uf, u + 0.41), hx = i % 2 ? ub2 : u;
    ton('#d3cdc3', () => boxG('vit', u + 0.02, ub2 - 0.02, y + 0.13, y + 0.84, pz0 - 0.004, pz0 - 0.001));
    ton('#ece8e1', () => boxG('vit', u + 0.02, ub2 - 0.02, y + 0.47, y + 0.488, pz0 - 0.016, pz0 - 0.001));
    rorlig('Lucka', 'lucka', new T.Matrix4().makeTranslation(hx, 0, pz0 - 0.02), 'y', vridTecken(i % 2 ? u - ub2 : ub2 - u, 0, 0, -1) * 1.6, 0, () => {
      ton(LUCKA, () => rbx('vit', ub2 - u - 0.004, 0.75, 0.02, (u + ub2) / 2, y + 0.11 + 0.375, pz0 - 0.01, 0.003));
      ton('#2b2a28', () => box('svart', 0.2, 0.012, 0.016, (u + ub2) / 2, y + 0.81, pz0 - 0.026));
    });
  }
  ton(SKIVA, () => boxG('keramik', pa - 0.02, uf - 0.02, y + 0.87, y + 0.9, pz0, pz1 + 0.02));
  ton('#e0c39c', () => rbx('ek', ub - pa + 0.02, 0.04, 0.42, (pa + ub) / 2 - 0.01, y + 0.92, pz1 + 0.08, 0.008));   // bardiskens skiva
  ton('#dcbf98', () => { boxG('ek', pa - 0.02, pa + 0.02, y, y + 0.9, pz1 - 0.05, pz1 + 0.27); });
  // köksredskap: skärbräda, fruktskål, olja och en kruka basilika
  ton('#d9b994', () => rbx('ek', 0.3, 0.02, 0.42, uf + 0.33, y + 0.91, 4.62, 0.01));
  ton('#efe9df', () => svarv('keramik', [[0, 0], [0.06, 0], [0.13, 0.06], [0.14, 0.09], [0.12, 0.08], [0, 0.03]], 4.3, y + 0.9, 7.9, 24));
  ton('#d9a441', () => { for (let i = 0; i < 4; i++) lagg('keramik', new T.SphereGeometry(0.04, 12, 8), mx(4.3 + Math.cos(i * 1.7) * 0.05, y + 0.97 + (i === 3 ? 0.04 : 0), 7.9 + Math.sin(i * 1.7) * 0.05)); });
  ton('#5a6b3e', () => cyl('keramik', 0.03, 0.03, 0.26, ub - 0.1, y + 1.03, 7.2, 12));
  vaxt(ub - 0.16, y + 0.9, 7.42, 0.32, '#c98e6c');
  // pendlar över halvön
  for (const u of [4.05, 4.95]) pendel(u, TK[v], (pz0 + pz1) / 2 + 0.1, 0.75, 'kon', 0.15);
  hindG(pa - 0.03, ub, pz0, pz1 + 0.29, 'halvö med bardisk');
}
// högskåpen M/U, K, F (u 2,3–2,95), fronter mot +u
function hogskap(v) {
  const y = G[v], u0 = 2.3, u1 = 2.95, H = 2.3, uf = u1;
  ton('#3b3835', () => boxG('vit', u0, u1 - 0.06, y, y + 0.1, 4.45, 6.1));
  ton('#e9e5de', () => boxG('vit', u0, u1 - 0.02, y + 0.1, y + H, 4.45, 5.0));
  ton('#d8d3ca', () => boxG('vit', u0, u1 - 0.02, y + H, TK[v], 4.45, 6.1));
  // kyl och frys (z 5,0–6,1): ihåliga med vit insida, glashyllor, varor och frysbackar
  const ui = uf - 0.02;
  ton('#f2f4f4', () => { boxG('vit', u0, u0 + 0.03, y + 0.1, y + H, 5.0, 6.1); boxG('vit', u0, ui, y + 0.1, y + 0.14, 5.0, 6.1); boxG('vit', u0, ui, y + H - 0.03, y + H, 5.0, 6.1);
    for (const [a, b] of [[5.0, 5.025], [5.535, 5.565], [6.075, 6.1]]) boxG('vit', u0, ui, y + 0.1, y + H, a, b); });
  ton('#e9f1f2', () => { for (const yh of [0.55, 0.9, 1.25, 1.6, 1.95]) boxG('glas', u0 + 0.03, ui - 0.03, y + yh, y + yh + 0.008, 5.03, 5.53); });
  ton('#fbfaf6', () => box('vit', 0.06, 0.012, 0.3, u0 + 0.05, y + H - 0.04, 5.27));
  const VAROR = [['#e9e4dc', 0.09, 0.2, 0.07], ['#c6513c', 0.05, 0.14, 0.05], ['#e8c35a', 0.08, 0.06, 0.12], ['#6a8a4e', 0.07, 0.1, 0.07], ['#f3efe6', 0.1, 0.08, 0.14], ['#3f4c55', 0.06, 0.16, 0.06]];
  [0.14, 0.558, 0.908, 1.258].forEach((yh, j) => { for (let i = 0; i < 3; i++) { const [fg, sw, sh, sd] = VAROR[(i + j * 2) % VAROR.length]; ton(fg, () => box('vit', sd, sh, sw, u0 + 0.12 + (i % 2) * 0.17, y + yh + sh / 2, 5.12 + i * 0.14)); } });
  ton('#dfe6ea', () => { for (let j = 0; j < 4; j++) boxG('glas', u0 + 0.04, ui - 0.04, y + 0.16 + j * 0.52, y + 0.6 + j * 0.52, 5.59, 6.05); });
  ton('#cfd8dc', () => { for (let j = 0; j < 4; j++) boxG('vit', ui - 0.06, ui - 0.05, y + 0.16 + j * 0.52, y + 0.6 + j * 0.52, 5.59, 6.05); });
  // lucka med gångjärn vid za (fronten mot +u); typ: tom, kyl (dörrfack med flaskor)
  const L = (a, b, za, zb, handtag = 'upp', namn = 'Lucka') => {
    if (namn === 'Lucka') { ton('#d3cdc3', () => boxG('vit', uf - 0.019, uf - 0.016, a + 0.02, b - 0.02, za + 0.02, zb - 0.02)); ton('#ece8e1', () => boxG('vit', uf - 0.019, uf - 0.004, (a + b) / 2 - 0.009, (a + b) / 2 + 0.009, za + 0.02, zb - 0.02)); }
    rorlig(namn, 'lucka', new T.Matrix4().makeTranslation(uf, 0, za), 'y', vridTecken(0, zb - za, 1, 0) * 1.6, 0, () => {
      ton(LUCKA, () => rbx('vit', 0.02, b - a - 0.004, zb - za - 0.004, uf - 0.01, (a + b) / 2, (za + zb) / 2, 0.003));
      const hz = handtag === 'sida' ? zb - 0.05 : (za + zb) / 2, hy = handtag === 'sida' ? (a + b) / 2 : b - 0.05;
      ton('#2b2a28', () => box('svart', 0.016, handtag === 'sida' ? 0.3 : 0.012, handtag === 'sida' ? 0.012 : 0.25, uf + 0.006, hy, hz));
      if (namn === 'Kyl') {
        // dörrfacken på luckans insida med flaskor och burkar
        ton('#eef2f2', () => { boxG('vit', ui - 0.01, ui, a + 0.03, b - 0.03, za + 0.02, zb - 0.02); for (const yh of [0.45, 0.85, 1.25, 1.65]) { boxG('vit', ui - 0.1, ui, y + yh, y + yh + 0.01, za + 0.04, zb - 0.04); boxG('glas', ui - 0.1, ui - 0.095, y + yh, y + yh + 0.08, za + 0.04, zb - 0.04); } });
        [['#3f6b4a', 0.035, 0.28], ['#e9e4dc', 0.04, 0.22], ['#c6513c', 0.03, 0.18]].forEach(([fg, r2, hb], i) => ton(fg, () => cyl('keramik', r2, r2, hb, ui - 0.05, y + 0.46 + hb / 2, za + 0.12 + i * 0.13, 12)));
        ton('#e8c35a', () => { for (let i = 0; i < 3; i++) cyl('vit', 0.03, 0.03, 0.09, ui - 0.05, y + 0.905, za + 0.1 + i * 0.12, 12); });
      }
    });
  };
  // M/U: ugn och mikro i mitten, luckor över och under
  L(y + 0.11, y + 0.75, 4.45, 5.0); L(y + 1.85, y + H, 4.45, 5.0, 'ned');
  ton('#1f1e1c', () => boxG('svart', uf - 0.03, uf - 0.008, y + 0.75, y + 1.85, 4.46, 4.99));
  // ugn och mikro i grafitglas (husritarens ugnEnhet): lucka med fönster och stålhandtag, panel med vred och display
  med(uf - 0.008, y, 4.725, RY.pu, () => {
    // ugnsluckan fälls ned kring underkanten (y 0,76); bakom den ugnsrummet med två galler
    ton('#9a9a96', () => { for (const yg of [0.88, 1.04]) box('stal', 0.46, 0.006, 0.01, 0, yg, 0.012); });
    rorlig('Ugn', 'lucka', mx(0, 0.76, 0), 'x', 1.45, 0, () => {
      ton('#2a2c2f', () => rbx('keramik', 0.52, 0.48, 0.024, 0, 1.0, 0.012, 0.004, 0, 0, 1));
      ton('#121315', () => box('keramik', 0.38, 0.24, 0.002, 0, 0.98, 0.0245));
      ton('#d4d2cd', () => { cyl('stal', 0.009, 0.009, 0.44, 0, 1.19, 0.055, 16, false, 0, PI / 2); for (const k of [-1, 1]) cyl('stal', 0.006, 0.006, 0.032, k * 0.2, 1.19, 0.04, 10, false, PI / 2); });
    });
    ton('#2a2c2f', () => rbx('keramik', 0.52, 0.11, 0.024, 0, 1.3, 0.012, 0.004, 0, 0, 1));
    ton('#d4d2cd', () => { for (const k of [-1, 1]) cyl('stal', 0.018, 0.019, 0.016, k * 0.18, 1.3, 0.031, 20, false, PI / 2); });
    ton('#22424c', () => box('keramik', 0.1, 0.03, 0.002, 0, 1.3, 0.0245));
    ton('#f0d7a8', () => { for (let j = 0; j < 4; j++) box('vit', 0.008, 0.012, 0.001, -0.025 + j * 0.016, 1.3, 0.026); });
    // mikrons lucka med gångjärn till vänster (hela fronten med knappar svänger ut)
    rorlig('Mikrovågsugn', 'lucka', mx(-0.26, 0, 0.024), 'y', vridTecken(0.52, 0, 0, 1) * 1.6, 0, () => {
      ton('#2a2c2f', () => rbx('keramik', 0.52, 0.42, 0.024, 0, 1.615, 0.012, 0.004, 0, 0, 1));
      ton('#121315', () => box('keramik', 0.3, 0.24, 0.002, -0.07, 1.6, 0.0245));
      ton('#3d3f42', () => { box('keramik', 0.12, 0.34, 0.002, 0.18, 1.615, 0.0245); for (let j = 0; j < 4; j++) cyl('stal', 0.009, 0.009, 0.004, 0.18, 1.5 + j * 0.05, 0.026, 12, false, PI / 2); });
      ton('#7fc4d6', () => box('vit', 0.07, 0.02, 0.001, 0.18, 1.74, 0.0255));
    });
  });
  hindG(u0, u1 + 0.03, 4.45, 6.1, 'högskåp');
  // K: kyl, en hög lucka; F: frys
  L(y + 0.11, y + H, 5.0, 5.55, 'sida', 'Kyl'); L(y + 0.11, y + H, 5.55, 6.1, 'sida', 'Frys');
  skugga((u0 + u1) / 2, 5.27, u1 - u0, 1.65, 0, 0.12, 0.4, y + 0.004);
}

// ---------------------------------------------------------------------------------------------
// Övrigt: hallens bänk, kontoret, tvätten, utemöbler
// ---------------------------------------------------------------------------------------------
function skrivbord(w, d) {
  hind(w, d, 0, 0, 'skrivbord');
  skugga(0, 0, w, d, 0, 0.12, 0.3);
  ton('#e0c39c', () => { rbx('ek', w, 0.03, d, 0, 0.735, 0, 0.006); for (const s of [-1, 1]) box('ek', 0.03, 0.72, d - 0.06, s * (w / 2 - 0.05), 0.36, 0); });
  ton('#2a2826', () => { rbx('svart', 0.55, 0.33, 0.02, 0, 1.12, -d / 2 + 0.16, 0.01); box('svart', 0.06, 0.18, 0.03, 0, 0.84, -d / 2 + 0.16); box('svart', 0.22, 0.01, 0.16, 0, 0.755, -d / 2 + 0.17); });
  ton('#3b4752', () => box('vit', 0.52, 0.29, 0.003, 0, 1.12, -d / 2 + 0.172));
  ton('#e7e3dc', () => rbx('vit', 0.42, 0.012, 0.14, 0, 0.756, 0.08, 0.004));
  bordslampa(w / 2 - 0.15, 0.75, -d / 2 + 0.15, 0.85);
  bocker(-w / 2 + 0.18, 0.75, -d / 2 + 0.12, 0.2, 3, true);
}
function kontorsstol() {
  hind(0.5, 0.5, 0, 0, 'kontorsstol');
  skugga(0, 0, 0.55, 0.55, 0, 0.08, 0.3);
  ton('#2a2826', () => { for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; box('svart', 0.28, 0.02, 0.04, Math.cos(a) * 0.14, 0.06, Math.sin(a) * 0.14, -a); } cyl('svart', 0.02, 0.02, 0.38, 0, 0.25, 0, 8); });
  ton('#c9bba6', () => { dyna('tyg', 0.48, 0.08, 0.46, 0, 0.46, 0.02, { r: 0.03, puff: 0.01 }); dyna('tyg', 0.46, 0.5, 0.07, 0, 0.8, -0.22, { r: 0.03, puff: 0.006, rx: -0.12 }); });
}
function barstol() {
  hind(0.38, 0.38, 0, 0, 'barstol');
  skugga(0, 0, 0.38, 0.38, 0, 0.08, 0.3);
  ton('#d6b88f', () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) lagg('ek', new T.CylinderGeometry(0.014, 0.016, 0.66, 8), mx(sx * 0.13, 0.33, sz * 0.13, 0, sz * 0.06, -sx * 0.06));
    for (const s of [-1, 1]) { box('ek', 0.3, 0.018, 0.018, 0, 0.25, s * 0.145); box('ek', 0.018, 0.018, 0.3, s * 0.145, 0.25, 0); }
    rbx('ek', 0.38, 0.035, 0.36, 0, 0.665, 0, 0.012); rbx('ek', 0.36, 0.08, 0.02, 0, 0.82, -0.17, 0.008, 0, -0.1); for (const s of [-1, 1]) cyl('ek', 0.01, 0.01, 0.15, s * 0.15, 0.75, -0.165, 6); });
  ton('#b9a68a', () => dyna('tyg', 0.32, 0.03, 0.31, 0, 0.695, 0.01, { r: 0.012, puff: 0.008, nx: 6, ny: 2, nz: 6 }));
}
function tvattmaskin(x, y, z, ry, tork = false) {
  med(x, y, z, ry, () => {
    hind(0.6, 0.62, 0, 0, tork ? 'torktumlare' : 'tvättmaskin');
    ton('#f3f3f1', () => rbx('vit', 0.6, 0.85, 0.6, 0, 0.425, 0, 0.012));
    // trumman bakom luckan, luckan med gångjärn till vänster
    ton('#2b2d30', () => cyl('svart', 0.15, 0.15, 0.003, 0, 0.45, 0.3025, 28, false, PI / 2));
    rorlig(tork ? 'Torktumlare' : 'Tvättmaskin', 'lucka', mx(-0.2, 0, 0.315), 'y', vridTecken(0.4, 0, 0, 1) * 1.6, 0, () => {
      ton('#c9c6c0', () => cyl('stal', 0.2, 0.2, 0.03, 0, 0.45, 0.3, 32, false, PI / 2));
      ton(tork ? '#e8e6e1' : '#3a3f44', () => cyl('svart', 0.16, 0.16, 0.035, 0, 0.45, 0.305, 32, false, PI / 2));
    });
    ton('#d9d7d2', () => box('vit', 0.56, 0.08, 0.005, 0, 0.78, 0.301));
    ton('#2a2826', () => cyl('svart', 0.025, 0.025, 0.01, 0.15, 0.78, 0.305, 16, false, PI / 2));
  });
}
function ljus(x, y, z) {
  ton('#d9d2c4', () => cyl('glas', 0.04, 0.04, 0.09, x, y + 0.045, z, 14));
  ton('#f3eee4', () => cyl('keramik', 0.026, 0.026, 0.05, x, y + 0.025, z, 12));
  lagg('lampa', new T.SphereGeometry(0.008, 6, 4).scale(1, 2, 1), mx(x, y + 0.065, z));
}
// ---------------------------------------------------------------------------------------------
// Hallen, tv:n och nya småsaker (efter husritarens hallen, hallbank, ytterplagg, sko)
// ---------------------------------------------------------------------------------------------
const SKOTON = ['#3a3633', '#8b5e3c', '#e9e4dc', '#4b5560', '#b98a62', '#2b2a28', '#c9bfb0', '#6d4b35'];
// en sko (lokalt: tån mot +z): sula, ovandel och mjuk tåhätta
function sko(x, y, z, ry, fg) {
  med(x, y, z, ry, () => {
    ton('#2a2826', () => rbx('svart', 0.095, 0.022, 0.27, 0, 0.011, 0, 0.009, 0, 0, 1));
    ton(fg, () => {
      rbx('tyg', 0.086, 0.07, 0.15, 0, 0.057, -0.05, 0.03, 0, 0, 2);
      kuddeRund('tyg', 0.086, 0.06, 0.15, 0, 0.045, 0.055, { nx: 6, nz: 6 });
    });
  });
}
// öppen skohylla i ek med sittdyna (framsidan +z, väggen bakom i z = −d/2)
function skohylla(w = 0.92, d = 0.34) {
  hind(w, d, 0, 0, 'skohylla');
  skugga(0, 0, w, d, 0, 0.1, 0.35);
  ton('#dcbf98', () => {
    for (const s of [-1, 1]) rbx('ek', 0.024, 0.46, d, s * (w / 2 - 0.012), 0.23, 0, 0.004, 0, 0, 1);
    rbx('ek', w, 0.028, d + 0.01, 0, 0.474, 0, 0.006, 0, 0, 2);
    box('ek', w - 0.048, 0.02, d - 0.02, 0, 0.05, 0); box('ek', w - 0.048, 0.02, d - 0.02, 0, 0.25, 0);
  });
  [[-0.26, 0.06, 0], [0.02, 0.06, 3], [0.28, 0.06, 5], [-0.25, 0.26, 2], [0.06, 0.26, 1], [0.3, 0.26, 4]]
    .forEach(([x, yy, i]) => { for (const s of [-1, 1]) sko(x + s * 0.05, yy, 0.01, s * 0.04, SKOTON[i]); });
  ton('#b9a68a', () => dyna('tyg', w - 0.06, 0.05, d - 0.04, 0, 0.513, 0, { r: 0.02, puff: 0.01, nx: 8, ny: 2, nz: 5 }));
}
// ytterplagg på en krok: axlar, kropp och ärmar
function ytterrock(x, fg, L) {
  ton(fg, () => {
    kuddeRund('tyg', 0.4, 0.1, 0.13, x, 1.66, 0.1, { nx: 8, nz: 6 });
    dyna('tyg', 0.42, L, 0.12, x, 1.66 - L / 2, 0.1, { r: 0.04, puff: 0.006, fram: 0.02, sida: 0.006, veck: 0.004 });
    for (const s of [-1, 1]) dyna('tyg', 0.08, L * 0.72, 0.09, x + s * 0.2, 1.6 - L * 0.36, 0.11, { r: 0.035, puff: 0.004, rz: s * 0.05 });
  });
}
// hatthylla med krokar (väggen i z = 0): ekhylla, krokar i svart, två jackor, halsduk, mössa och korg
function hatthylla(w = 0.9) {
  ton('#dcbf98', () => {
    rbx('ek', w, 0.025, 0.26, 0, 1.86, 0.13, 0.005, 0, 0, 2);
    rbx('ek', w, 0.1, 0.022, 0, 1.73, 0.011, 0.005, 0, 0, 1);
    for (const s of [-1, 1]) rbx('ek', 0.02, 0.12, 0.18, s * (w / 2 - 0.06), 1.79, 0.1, 0.004);
  });
  ton('#2a2826', () => [-0.3, -0.1, 0.1, 0.3].forEach(x => { cyl('svart', 0.007, 0.007, 0.07, x, 1.72, 0.055, 10, false, PI / 2 - 0.35); lagg('svart', new T.SphereGeometry(0.012, 10, 6), mx(x, 1.733, 0.088)); }));
  ytterrock(-0.3, '#2f3136', 0.92); ytterrock(0.1, '#a88b6a', 0.72);
  ton('#b56f55', () => dyna('tyg', 0.1, 0.55, 0.03, 0.3, 1.45, 0.07, { r: 0.012, puff: 0.004, veck: 0.004 }));
  ton('#d8cfc0', () => kuddeRund('tyg', 0.2, 0.1, 0.2, -0.22, 1.92, 0.13, {}));
  ton('#c9b08a', () => rbx('tyg', 0.3, 0.15, 0.2, 0.2, 1.948, 0.13, 0.02));
}
function paraply(x, z, y) {
  ton('#2d3440', () => { lagg('svart', new T.ConeGeometry(0.045, 0.62, 10, 1, true), mx(x, y + 0.42, z, 0, 0, 0.06)); cyl('svart', 0.005, 0.005, 0.9, x, y + 0.46, z, 6, false, 0, 0.06); });
  ton('#6b4a33', () => lagg('ek', new T.TorusGeometry(0.035, 0.008, 6, 12, PI), mx(x - 0.06, y + 0.93, z)));
}
// dörrmatta: mörk kant och ljusare ränder
function dorrmatta(x, z, w, d, y) {
  ton('#4a4642', () => rbx('tyg', w, 0.014, d, x, y + 0.008, z, 0.006, 0, 0, 1));
  const n = 11, s = (d - 0.12) / n;
  ton('#8c847a', () => { for (let i = 0; i < 5; i++) box('tyg', w - 0.12, 0.002, s, x, y + 0.0155, z - (d - 0.12) / 2 + (i * 2 + 1.5) * s); });
}
// tv-bänk i ek (framsidan +z) och väggmonterad tv (väggen i z = 0)
function tvBank(w = 1.8, d = 0.42) {
  hind(w, d, 0, 0, 'tv-bänk');
  skugga(0, 0, w, d, 0, 0.12, 0.4);
  ton('#dcbf98', () => { rbx('ek', w, 0.34, d, 0, 0.31, 0, 0.012); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('ek', 0.02, 0.014, 0.14, sx * (w / 2 - 0.08), 0.07, sz * (d / 2 - 0.06), 8); });
  const n = 3, fw = w / n;
  ton('#c9a47a', () => { for (let i = 0; i < n; i++) rbx('ek', fw - 0.012, 0.3, 0.012, -w / 2 + fw * (i + 0.5), 0.31, d / 2 + 0.002, 0.003, 0, 0, 1); });
  ton('#2b2a28', () => { for (let i = 0; i < n; i++) box('svart', 0.16, 0.012, 0.014, -w / 2 + fw * (i + 0.5), 0.43, d / 2 + 0.012); });
  // högtalare, böcker och en vas på bänken
  ton('#2e2f31', () => rbx('svart', 0.8, 0.07, 0.09, 0, 0.515, -0.05, 0.02, 0, 0, 2));
  bocker(-w / 2 + 0.22, 0.48, 0.02, 0.1, 3, true); vas(w / 2 - 0.2, 0.48, 0, '#d8cfc0', 0.24, true);
}
function tv(w = 1.25, h = 0.72) {
  ton('#2a2b2e', () => box('svart', 0.3, 0.2, 0.02, 0, 0, 0.01));
  ton('#1b1c1e', () => rbx('svart', w, h, 0.026, 0, 0, 0.033, 0.004, 0, 0, 1));
  ton('#0b0c0f', () => box('keramik', w - 0.016, h - 0.016, 0.002, 0, 0.002, 0.0465));
  // skärmen (egen mesh, se byggIA) och träffytan
  if (IA) { const e = { i: IA.tv.length, sort: 'tv', typ: 'tv', namn: 'Tv', plan: Math.min(VN, 2), rum: '', m: BAS.clone(), w: w - 0.016, h: h - 0.016, pa: false, t: 0, akt: false };
    const p = V(0, 0, 0).applyMatrix4(BAS); e.rum = rumNamn(e.plan, p.x, p.z); IA.tv.push(e); traffYta(e, 0, 0, 0.04, w, h, 0.07); }
}
// handduk på krok (väggen i z = 0)
function krokHandduk(x, y, z, ry, fg = '#efe9df') {
  med(x, y, z, ry, () => {
    ton('#2a2826', () => cyl('svart', 0.008, 0.008, 0.05, 0, 1.62, 0.025, 10, false, PI / 2));
    ton(fg, () => { dyna('tyg', 0.32, 0.6, 0.035, 0, 1.33, 0.05, { r: 0.014, puff: 0.006, veck: 0.006 }); kuddeRund('tyg', 0.3, 0.05, 0.06, 0, 1.62, 0.05, {}); });
  });
}
// ekhylla på badrumsväggen med ljus, burk och en liten växt (väggen i z = 0)
function badhylla(x, y, z, ry, w = 0.6) {
  med(x, y, z, ry, () => {
    ton('#c99a64', () => rbx('ek', w, 0.03, 0.15, 0, 1.22, 0.075, 0.006, 0, 0, 1));
    ton('#e6dfd3', () => { cyl('keramik', 0.035, 0.035, 0.08, -w / 2 + 0.08, 1.275, 0.07, 16); cyl('keramik', 0.03, 0.03, 0.12, -w / 2 + 0.16, 1.295, 0.08, 14); });
    vaxt(w / 2 - 0.12, 1.235, 0.075, 0.28, '#f3efe8');
  });
}

// ---------------------------------------------------------------------------------------------
// Våningarna (generatorer: yield mellan delarna, så att bygget kan gå i korta bitar på tomgång)
// ---------------------------------------------------------------------------------------------
// vardagsrummets glasparti ('sk' med fonster och dorr) är två hål: fönstret med bröstning och altandörren
const GO = (v, lista) => lista.filter(o => o.plan === v).flatMap(o => o.typ === 'sk' && o.dorr ? [{ ...o, ...o.fonster, typ: 'f' }, { ...o, ...o.dorr, typ: 'dg' }] : [o]);
// vägg bara för navigeringen (takvåningens fasader, byggs av ytterskalet)
function navVagg(v, A, Bp, t, hal = []) { if (VSEG) VSEG[v].push({ a: A, b: Bp, t, hal, namn: 'fasad' }); }
function* entreplan() {
  const v = 0, y = G[v]; VN = 0;
  golv(v, ZA, ZB); yield;
  fasadFoder(v, ZA, 0, 1, GO(v, OPPNINGAR.gata)); fasadList(v, ZA, 1, GO(v, OPPNINGAR.gata)); yield;
  fasadFoder(v, ZB, D, -1, GO(v, OPPNINGAR.vatten)); fasadList(v, ZB, -1, GO(v, OPPNINGAR.vatten)); yield;
  gavelFoder(v, UA, 1, ZA, ZB); gavelFoder(v, UB, -1, ZA, ZB); yield;
  // mellanväggar: hallens skärmvägg, badet, trappan
  vaggR(v, 2.55, 2.65, ZA, 1.35);
  vaggR(v, UA, 2.3, 3.65, 3.75, [{ a: 1.0, b: 1.85, h: 2.1, dorr: { gang: 'b', mot: [1.4, 5] } }]);
  vaggR(v, 2.15, 2.3, 3.75, 6.0);
  vaggR(v, UA, 2.3, 6.0, 6.1);
  vaggR(v, 2.3, 2.4, 6.0, 7.1);
  vaggR(v, UA, 2.4, 8.2, 8.4); yield;
  // trappan till övre plan (massiv till golvet) och mittväggen
  trappsteg(G[0], G[1], true);
  mittvagg(y, G[1]);
  VAGGAR[v].push({ ax: TR.uC, az: 7.15, ux: 1, uz: 0, L: TR.u1 - TR.uC, t2: 0.05, y0: y, y1: G[1], hal: [] });
  hindG(UA, TR.u1, TR.z0, TR.z1, 'trappa', 'trappa'); yield;

  // Hall: garderober (mittluckan med spegel), skohylla och hatthylla vid skärmväggen, dörrmatta, löpare
  med(UA + 0.3, y, (0.5 + 3.6) / 2, RY.pu, () => garderob(3.1, 0.6, PLAN[0].takhojd, 5, { spegel: 2 }));
  med(2.55 - 0.17, y, 0.82, RY.mu, () => skohylla(0.92, 0.34));
  med(2.55 - 0.004, y, 0.82, RY.mu, () => hatthylla(0.9));
  paraply(2.48, 1.42, y);
  dorrmatta(1.35, 0.66, 0.9, 0.56, y);
  matta(1.45, 2.4, 0.8, 2.0, '#cbbfae', 0, y);
  plafond(1.45, TK[v], 1.2); pendel(1.45, TK[v], 2.9, 0.6, 'glob', 0.13); yield;
  // Bad: kakel, wc vid gaveln, handfat, dusch i hörnet, handduk, hylla
  kakla(v, UA, 2.15, 3.75, 6.0, 2.1, [{ sida: 'z0', a: 1.0, b: 1.85, h: 2.1 }]); yield;
  med(UA + 0.226, y, 5.0, RY.pu, () => toalett());
  med(UA + 0.006, y, 4.3, RY.pu, () => handfat());
  dusch(1.25, 2.15, 5.15, 6.0, 2.15, 6.0, y);
  handdukstork(2.15 - 0.006, y, 4.35, RY.mu);
  krokHandduk(UA + 0.5, y, 3.75 + 0.006, RY.pz, '#e7ddd0');
  badhylla(0.75, y, 6.0 - 0.006, RY.mz, 0.6);
  plafond(1.15, TK[v], 4.9, 0.14); yield;
  // Kök: bänk, högskåp, halvö med barstolar
  koket(v); yield; hogskap(v);
  for (const u of [4.0, 4.6, 5.2]) med(u, y, 8.62, PI, () => barstol()); yield;
  // Matplats: ekbord för sex, stolar, pendel, växt och konst
  med(3.95, y, 2.35, 0, () => {
    bord(0.95, 1.9);
    for (const sz of [-0.6, 0, 0.6]) { med(-0.62, 0, sz, RY.pu, () => stol()); med(0.62, 0, sz, RY.mu, () => stol()); }
    ton('#dcd2c2', () => rbx('tyg', 0.35, 0.004, 1.5, 0, 0.758, 0, 0.002));
    vas(0, 0.76, 0.15, '#e7e0d3', 0.24, true); ljus(0.05, 0.76, -0.25); ljus(-0.05, 0.76, -0.45);
  });
  matta(3.95, 2.35, 2.3, 3.0, '#d6c8b1', 0, y);
  pendel(3.95, TK[v], 2.35, 0.95, 'kupa', 0.24);
  vaxt(5.15, y, 0.65, 1.15, '#e9e3d8', 'trad');
  konst(UB - 0.004, y + 1.55, 2.4, RY.mu, 0.9, 1.15, 1); yield;
  // Vardagsrum: soffan mot gaveln och tv:n mitt emot (som i husritarens allrum), soffbord, matta,
  // fåtölj under fönstret, golvlampa, växter, gardiner. Gången kök → altandörren (u 3,1–4,9) hålls fri.
  med(UA + 0.46, y, 10.05, RY.pu, () => soffa(2.3, 0.92, { ton: '#a39d92', k1: '#c48a68', k2: '#d9cfbf', k3: '#9aa58c' }));
  matta(2.05, 10.05, 2.3, 2.7, '#d2c3aa', 0, y);
  med(1.95, y, 10.05, 0, () => soffbord(0.42, 0.4));
  med(2.55, y, 11.55, Math.atan2(1.95 - 2.55, 10.05 - 11.55), () => fatolj({ ton: '#b98066' }));
  golvlampa(0.45, y, 8.72);
  med(UB - 0.21, y, 10.05, RY.mu, () => tvBank(1.8, 0.42));
  med(UB - 0.004, y + 1.32, 10.05, RY.mu, () => tv(1.25, 0.72));
  konst(UA + 0.004, y + 1.55, 10.05, RY.pu, 1.2, 0.85, 0);
  vaxt(0.5, y, 11.7, 1.25, '#ece6db', 'trad'); vaxt(5.15, y, 11.75, 0.8, '#c98e6c');
  pendel(1.95, TK[v], 10.05, 0.8, 'kupa', 0.28);
  gardiner(v, ZB, -1, 0.5, 1.05); gardiner(v, ZB, -1, 4.42, 4.98);
}
// linnegardin bredvid ett glasparti: u0..u1, mjuka veck
function gardiner(v, zf, sd, u0, u1, ned = 0.01) {
  const y0 = G[v] + ned, y1 = TK[v] - 0.04, z = zf + sd * 0.1, N = Math.round((u1 - u0) / 0.04);
  const g = new T.PlaneGeometry(u1 - u0, y1 - y0, N, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) - u0) / (u1 - u0) * PI * (N / 4)) * 0.035);
  g.computeVertexNormals();
  ton('#e2d6c2', () => lagg('tyg', g, new T.Matrix4().makeTranslation((u0 + u1) / 2, (y0 + y1) / 2, z)));
  ton('#2a2826', () => boxG('svart', Math.min(u0, u1) - 0.05, Math.max(u0, u1) + 0.05, y1 + 0.005, y1 + 0.02, z - 0.008, z + 0.008));
}
// sovrummens gardiner: en smal längd på var sida om fönstren (mot vattnet slutar de ovanför sänggaveln)
function sovGardiner(lista, zf, sd, min, ned) {
  for (const o of GO(1, lista)) if (o.typ === 'f') for (const [a, b] of [[o.u - 0.3, o.u - 0.02], [o.u + o.b + 0.02, o.u + o.b + 0.3]]) {
    const u0 = Math.max(a, min, UA + 0.02), u1 = Math.min(b, UB - 0.02);
    if (u1 - u0 < 0.16 || (sd < 0 && u0 < 2.87 && u1 > 2.73)) continue;
    gardiner(1, zf, sd, u0, u1, ned);
  }
}
function* ovrePlan() {
  const v = 1, y = G[v]; VN = 1;
  // bjälklaget under: entréplanets tak och hålkanten
  tak(0, ZA, ZB, [HAL]); halKant(TK[0], G[1]); yield;
  golv(v, ZA, ZB, [HAL]); yield;
  fasadFoder(v, ZA, 0, 1, GO(v, OPPNINGAR.gata)); fasadList(v, ZA, 1, []); yield;
  fasadFoder(v, ZB, D, -1, GO(v, OPPNINGAR.vatten)); fasadList(v, ZB, -1, []); yield;
  gavelFoder(v, UA, 1, ZA, ZB); gavelFoder(v, UB, -1, ZA, ZB); yield;
  // väggar enligt ritning 2
  vaggR(v, UA, UB, 3.9, 4.0, [{ a: 2.5, b: 3.4, h: 2.1, dorr: { gang: 'a', mot: [2.9, 2.0] } }]);
  vaggR(v, 2.35, 2.45, 4.0, 6.1, [{ a: 4.5, b: 5.5, h: 2.1 }]);
  vaggR(v, UA, 2.45, 6.0, 6.1);
  vaggR(v, 3.4, 3.5, 4.0, 8.35, [{ a: 5.0, b: 5.85, h: 2.1, dorr: { gang: 'b', mot: [4.5, 5.0] } }, { a: 7.1, b: 7.95, h: 2.1, dorr: { gang: 'b', mot: [4.5, 7.2] } }]);
  vaggR(v, 3.5, UB, 6.1, 6.2);
  vaggR(v, 3.45, UB, 8.3, 8.4);
  vaggR(v, UA, 2.0, 8.2, 8.4); yield;
  // sneda väggar mot de två sovrummen mot vattnet (ritningens spets) med dörrar
  const L = Math.hypot(0.8, 0.8);
  vagg(v, [2.0, 8.35], [2.8, 9.15], 0.1, [{ a: 0.07, b: L - 0.07, h: 2.1, dorr: { gang: 'a', mot: [1.5, 10], vinkel: 135 } }]);
  vagg(v, [2.8, 9.15], [3.6, 8.35], 0.1, [{ a: 0.07, b: L - 0.07, h: 2.1, dorr: { gang: 'b', mot: [4.2, 10], vinkel: 135 } }]);
  vaggR(v, 2.75, 2.85, 9.15, ZB); yield;
  trappsteg(G[1], G[2], false);
  mittvagg(G[1], G[2]);
  VAGGAR[v].push({ ax: TR.uC, az: 7.15, ux: 1, uz: 0, L: TR.u1 - TR.uC, t2: 0.05, y0: y, y1: G[2], hal: [] });
  hindG(UA, TR.u1, TR.z0, TR.z1, 'trappa', 'trappa'); yield;

  // Sovrum mot gatan: skjutdörrsgarderob, dubbelsäng med huvudänden mot gaveln
  med(UA + 0.3, y, (ZA + 3.9) / 2, RY.pu, () => skjutGarderob(3.6, 0.6, PLAN[1].takhojd));
  med(UB - 1.1, y, 2.05, RY.mu, () => sang(1.6, 2.0, { tacke: '#efe7da', kudde: '#a9b39b', pled: '#c4a484' }));
  med(UB - 0.22, y, 0.95, RY.mu, () => nattbord(-1)); med(UB - 0.22, y, 3.15, RY.mu, () => nattbord(1));
  matta(UB - 1.3, 2.05, 2.0, 2.6, '#d9cab4', 0, y);
  sovGardiner(OPPNINGAR.gata, ZA, 1, UA + 0.66, 0.01);
  konst(UB - 0.004, y + 1.5, 2.05, RY.mu, 1.1, 0.75, 3);
  med(1.45, y, 3.15, Math.atan2(1.55, -1.65), () => fatolj({ ton: '#a9b39b' }));
  golvlampa(0.98, y, 3.6);
  pendel(3.1, TK[v], 2.05, 0.5, 'kupa', 0.22); yield;
  // Kilk (arbetsrum): skrivbord mot gaveln, kontorsstol, hylla
  med(UA + 0.33, y, 5.0, RY.pu, () => skrivbord(1.3, 0.62));
  med(1.05, y, 4.95, RY.mu + 0.3, () => kontorsstol());
  med(1.25, y, 4.0 + 0.17, 0, () => hylla(1.4, 1.9, 0.32, [0.42, 0.8, 1.18, 1.56]));
  matta(1.25, 5.05, 1.4, 1.2, '#d9cfbf', 0, y);
  plafond(1.3, TK[v], 5.0, 0.14); yield;
  // Bad: dusch mot gatan, wc och handfat längs gaveln, handdukstork vid dörren
  kakla(v, 3.5, UB, 4.0, 6.1, 2.1, [{ sida: 'u0', a: 5.0, b: 5.85, h: 2.1 }]); yield;
  dusch(4.55, UB, 4.0, 4.85, UB, 4.0, y);
  med(UB - 0.226, y, 5.2, RY.mu, () => toalett());
  med(UB - 0.006, y, 5.75, RY.mu, () => handfat());
  handdukstork(3.95, y, 4.0 + 0.006, RY.pz);
  plafond(4.5, TK[v], 5.1, 0.14); yield;
  // Tvätt: tvättmaskin och torktumlare under en bänkskiva, skåp ovanför, korg
  tvattmaskin(4.2, y, 6.2 + 0.31, 0); tvattmaskin(4.82, y, 6.2 + 0.31, 0, true);
  ton('#e0c39c', () => boxG('ek', 3.5, UB, y + 0.86, y + 0.89, 6.2, 6.85));
  hindG(3.5, UB, 6.2, 6.85, 'tvättbänk');
  ton('#e9e5de', () => boxG('vit', 3.5, UB, y + 1.5, y + 2.2, 6.2, 6.55));
  for (let u = 3.5; u < UB - 0.01; u += 0.65) ton(LUCKA, () => rbx('vit', 0.645, 0.69, 0.02, u + 0.325, y + 1.85, 6.56, 0.003));
  kakla(v, 3.5, UB, 6.2, 8.3, 0.0, []);
  ton('#cdb99c', () => { svarv('tyg', [[0, 0], [0.18, 0], [0.21, 0.35], [0.2, 0.35], [0, 0.02]], 5.05, y, 7.7, 20); });
  hind(0.42, 0.42, 5.05, 7.7, 'tvättkorg');
  krokHandduk(UB - 0.006, y, 7.55, RY.mu, '#dfe3e2');
  plafond(4.5, TK[v], 7.3, 0.14); yield;
  // Sovrum mot vattnet, vänster: säng med huvudänden under fönstret, garderob
  med(1.45, y, ZB - 1.1, PI, () => sang(1.4, 2.0, { tacke: '#ece4d6', kudde: '#c9957a', pled: '#9aa58c', gavel: 0.8 }));
  med(0.42, y, ZB - 0.22, PI, () => nattbord(1)); med(2.47, y, ZB - 0.22, PI, () => nattbord(-1));
  med(UA + 0.3, y, 9.2, RY.pu, () => skjutGarderob(1.2, 0.6, PLAN[1].takhojd));
  matta(1.45, 10.0, 1.6, 1.4, '#c9bda6', 0, y);
  konst(UA + 0.004, y + 1.5, 10.55, RY.pu, 0.42, 0.56, 4); sovGardiner(OPPNINGAR.vatten, ZB, -1, UA, 0.96);
  pendel(1.45, TK[v], 10.4, 0.5, 'kupa', 0.2); yield;
  // Sovrum mot vattnet, höger
  med(4.15, y, ZB - 1.1, PI, () => sang(1.6, 2.0, { tacke: '#f0e8dc', kudde: '#8797a6', pled: '#cbb89a', gavel: 0.8 }));
  med(3.1, y, ZB - 0.22, PI, () => nattbord(1)); med(5.2, y, ZB - 0.22, PI, () => nattbord(-1));
  med(UB - 0.3, y, 9.2, RY.mu, () => skjutGarderob(1.2, 0.6, PLAN[1].takhojd));
  matta(4.15, 9.85, 1.9, 1.3, '#cdbfa9', 0, y);
  konst(UB - 0.004, y + 1.5, 10.55, RY.mu, 0.42, 0.56, 5);
  pendel(4.15, TK[v], 10.4, 0.5, 'kupa', 0.2);
  vaxt(3.12, y, 9.75, 0.7, '#ece6db'); yield;
  // Hallen på övre plan: plafonder och en löpare
  plafond(2.92, TK[v], 5.0); plafond(2.92, TK[v], 7.6);
  matta(2.93, 5.6, 0.75, 2.2, '#d9cfbf', 0, y);
  konst(3.396, y + 1.5, 6.6, RY.mu, 0.5, 0.65, 4);
}
function* takvaning() {
  const v = 2, y = G[v]; VN = 2;
  tak(1, ZA, ZB, [HAL]); halKant(TK[1], G[2]); yield;
  golv(v, Z2A, Z2B, [HAL]); yield;
  fasadFoder(v, Z2A, Z3A, 1, GO(v, OPPNINGAR.gata)); fasadList(v, Z2A, 1, GO(v, OPPNINGAR.gata)); yield;
  fasadFoder(v, Z2B, Z3B, -1, GO(v, OPPNINGAR.vatten)); fasadList(v, Z2B, -1, GO(v, OPPNINGAR.vatten)); yield;
  gavelFoder(v, UA, 1, Z2A, Z2B); gavelFoder(v, UB, -1, Z2A, Z2B);
  // fasaderna för navigeringen, med terrassdörrarna som luckor
  for (const [zc, lista] of [[(Z3A + Z2A) / 2, OPPNINGAR.gata], [(Z2B + Z3B) / 2, OPPNINGAR.vatten]]) {
    const d = GO(v, lista).filter(o => o.typ === 'dg' || o.typ === 'd' || o.typ === 'sk').map(o => [o.u - UA, o.u + o.b - UA]);
    navVagg(v, [UA, zc], [UB, zc], TV, d);
  }
  // räcken runt trapphålet och mittväggen som skydd mellan loppen
  racke(y, [UA + 0.02, TR.z0 - 0.03], [TR.u1 + 0.03, TR.z0 - 0.03]);
  racke(y, [TR.u1 + 0.03, TR.m1], [TR.u1 + 0.03, TR.z1 - 0.01]);
  ton('#f3f1ec', () => boxG('vagg', TR.uC, TR.u1, y, y + 1.0, TR.m0, TR.m1));
  ton('#d8b48a', () => rbx('ek', TR.u1 - TR.uC + 0.04, 0.04, 0.14, (TR.uC + TR.u1) / 2, y + 1.02, (TR.m0 + TR.m1) / 2, 0.01));
  VAGGAR[v].push({ ax: TR.uC, az: 7.15, ux: 1, uz: 0, L: TR.u1 - TR.uC, t2: 0.05, y0: y, y1: y + 1.0, hal: [] });
  hindG(UA, TR.u1 + 0.06, TR.z0 - 0.06, TR.z1, 'trapphål med räcke', 'trappa'); yield;

  // Allrum: soffan mot gaveln (u = B − 0,15) och tv:n mitt emot vid den andra gaveln, soffbord och
  // matta; en fåtölj vid räcket och en vid vattnet. Gångarna trappan → terrassdörrarna hålls fria.
  med(UB - 0.46, y, 4.95, RY.mu, () => soffa(2.3, 0.92, { ton: '#b6ad9f', k1: '#8797a6', k2: '#e3d9c8', k3: '#c48a68' }));
  matta(3.55, 4.95, 2.3, 2.6, '#cfbfa5', 0, y);
  med(3.8, y, 4.95, 0, () => soffbord(0.38, 0.4));   // gången trappan → gatuterrassen går på fåtöljens sida, 0,7 m
  med(UA + 0.21, y, 4.75, RY.pu, () => tvBank(1.6, 0.42));
  med(UA + 0.004, y + 1.3, 4.75, RY.pu, () => tv(1.25, 0.72));
  med(2.1, y, 5.35, Math.atan2(3.8 - 2.1, 4.95 - 5.35), () => fatolj({ ton: '#c7b9a3' }));
  med(4.5, y, 7.15, PI + 0.55, () => fatolj({ ton: '#a65a3a' }));   // gången till terrassdörren (u 2,8–3,86) hålls fri
  golvlampa(UB - 0.25, y, 6.35);
  vaxt(2.46, y, Z2A + 0.36, 1.1, '#e9e3d8', 'trad');
  vaxt(UB - 0.3, y, Z2B - 0.3, 0.8, '#c98e6c');
  konst(UB - 0.004, y + 1.6, 4.95, RY.mu, 1.4, 0.9, 3);
  pendel(3.8, TK[v], 4.95, 0.55, 'kupa', 0.3); plafond(1.3, TK[v], 7.4); yield;
  // Terrassernas golv och möbler är ytterskalets (MOBLERING i radhus-data.js, olika för varje hus); gånghindren
  // för det hus man är i läggs in av terrassHinder nedan.
  yield;
  // innertaket över takvåningen (eget lager: tas bort i genomskärningen)
  VN = 3; tak(2, Z2A, Z2B); VN = 2;
}

// fristående prov: glas i öppningarna och enkla terrassgolv (annars ytterskalets sak)
function fristaende() {
  vaning(2, () => {
    ton('#cfb08e', () => { boxG('ek', UA, UB, G[2] - 0.04, G[2] - 0.002, 0.05, Z3A); boxG('ek', UA, UB, G[2] - 0.04, G[2] - 0.002, Z3B, D - 0.05); });
  });
}

// ---------------------------------------------------------------------------------------------
// Hörnocklusion och sammanslagning per våning och material
// ---------------------------------------------------------------------------------------------
const ocS = (a, d, k, r, w) => (w <= 0.01 || d < -0.03 ? a : a * (1 - k * w * Math.exp(-(d > 0 ? d : 0) / r)));
const viktS = c => (c > 0.25 ? 1 : Math.max(0, 1 + c * 1.35));
function lagaAO() {
  const C = [0, 1, 2].map(v => ({ g: G[v], tk: TK[v], W: VAGGAR[v] }));
  return (x, y, z, nx, ny, nz) => {
    const c = C[y < TK[0] + 0.15 ? 0 : y < TK[1] + 0.2 ? 1 : 2];
    let a = 1;
    a = ocS(a, y - c.g, 0.5, 0.2, viktS(-ny));
    a = ocS(a, c.tk - y, 0.42, 0.42, viktS(ny));
    for (const w of c.W) {
      const rx = x - w.ax, rz = z - w.az, s = rx * w.ux + rz * w.uz;
      if (s < -0.04 || s > w.L + 0.04) continue;
      const q = -rx * w.uz + rz * w.ux, d = Math.abs(q) - w.t2;
      if (d > 1.2 || d < -0.03) continue;
      if (y < w.y0 - 0.04 || y > w.y1 + 0.04) continue;
      let ihal = false;
      for (const h of w.hal) if (s > h[0] + 0.02 && s < h[1] - 0.02 && y > h[2] && y < h[3]) { ihal = true; break; }
      if (ihal) continue;
      const nq = -nx * w.uz + nz * w.ux;
      a = ocS(a, d, 0.4, 0.34, viktS(-(q > 0 ? 1 : -1) * nq));
    }
    return Math.max(0.34, a);
  };
}
const UTAN_SKUGGA = ['glas', 'lampa', 'skugga'];
// en geometri färdig för sammanslagningen: meter-UV, hörnfärger (ton × ocklusion)
function forbered(mk, g, ao) {
  if (g.lat) { const q = g.lat(); if (!q) return null; if (g.m) q.applyMatrix4(g.m); q.userData.ton = g.ton; g = q; }
  const tn = g.userData.ton, alfa = g.userData.alfa;
  let k = g.index ? g.toNonIndexed() : g;
  if (k !== g) g.dispose();
  const skr = k.attributes.skr ? k.attributes.skr.array.slice() : null;
  Object.keys(k.attributes).forEach(n => { if (n !== 'position' && n !== 'normal' && n !== 'uv') k.deleteAttribute(n); });
  if (!k.attributes.normal) k.computeVertexNormals();
  const n = k.attributes.position.count;
  if (!k.attributes.uv) k.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(n * 2), 2));
  const p = k.attributes.position.array, nr = k.attributes.normal.array, u = k.attributes.uv;
  // texturkoordinater i meter (materialets repeat ger skalan, SKALA): boxprojektion efter ytans
  // riktning; plankorna längs z; ek längs delens längsta riktning med egen fas per del
  if (mk === 'golv') meterUV(k, { byt: true });
  if (mk === 'kakel' || mk === 'stank' || mk === 'klinker' || mk === 'mosaik' || mk === 'tyg' || mk === 'vagg') meterUV(k);
  if (mk === 'ek') { k.computeBoundingBox(); const bb = k.boundingBox, ex = bb.max.x - bb.min.x, ey = bb.max.y - bb.min.y, ez = bb.max.z - bb.min.z;
    const L = ey > ex * 1.15 && ey > ez * 1.15 ? 1 : ez > ex ? 2 : 0, fo = (((bb.min.x * 7.31 + bb.min.z * 3.17 + bb.min.y * 1.93) % 1 + 1) % 1) * SKALA.ek;
    for (let i = 0; i < n; i++) { const X = p[i * 3], Y = p[i * 3 + 1], Z = p[i * 3 + 2], ax = Math.abs(nr[i * 3]), ay = Math.abs(nr[i * 3 + 1]), az = Math.abs(nr[i * 3 + 2]);
      let a, b;
      if (ay >= ax && ay >= az) { if (L === 2) { a = Z; b = X; } else { a = X; b = Z; } }
      else if (ax >= az) { if (L === 1) { a = Y; b = Z; } else { a = Z; b = Y; } }
      else if (L === 1) { a = Y; b = X; } else { a = X; b = Y; }
      u.setXY(i, b + fo, a); } }
  if (mk === 'skugga') {
    const c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; c[i * 4 + 3] = alfa ?? 0.5; }
    k.setAttribute('color', new T.Float32BufferAttribute(c, 4));
  } else {
    const bas = tn ? farg(tn) : null, c = new Float32Array(n * 3), ljus = mk === 'glas' || mk === 'lampa';
    const del = mk === 'blad' ? 0.55 : 1;
    for (let i = 0; i < n; i++) {
      let f = ljus ? 1 : ao(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], nr[i * 3], nr[i * 3 + 1], nr[i * 3 + 2]);
      f = 1 - (1 - f) * del;
      if (skr) f *= skr[i];
      c[i * 3] = (bas ? bas.r : 1) * f; c[i * 3 + 1] = (bas ? bas.g : 1) * f; c[i * 3 + 2] = (bas ? bas.b : 1) * f;
    }
    k.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  }
  k.clearGroups();
  return k;
}
// en färdig geometri → enkla fält med färgen i sRGB (8 bitar)
function faltAv(mk, k) {
  const c = k.attributes.color, n = k.attributes.position.count, w = c.itemSize, A = c.array, q = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) q[i * 4 + j] = srgb8(A[i * w + j]); q[i * 4 + 3] = w === 4 ? Math.round(A[i * 4 + 3] * 255) : 255; }
  k.userData.c = q;
  const at = ATTR[matNamn(mk)] || ['color', 'uv'], f = falt(k, { yta: at.includes('yta') ? YTA[mk] : null, uv: at.includes('uv') });
  if (!at.includes('color')) delete f.c;
  return f;
}
// fält → BufferGeometry (de rörliga delarnas och lampornas egna nät)
function geoAv(f, inv = null) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(f.p.slice(), 3)); g.setAttribute('normal', new T.BufferAttribute(f.n.slice(), 3, true));
  if (f.c) g.setAttribute('color', new T.BufferAttribute(f.c, 4, true)); if (f.y) g.setAttribute('yta', new T.BufferAttribute(f.y, 4, true)); if (f.u) g.setAttribute('uv', new T.BufferAttribute(f.u, 2));
  if (inv) g.applyMatrix4(inv);
  g.computeBoundingSphere(); return g;
}
// vilket rum en bit hör till (-1 = stommen: väggar mellan rum, trappan, det som går genom flera rum)
function rumFor(v, f) {
  if (v > 2) return -1;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < f.p.length; i += 3) { const x = f.p[i], z = f.p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const r = rumAv(v, (x0 + x1) / 2, (z0 + z1) / 2); if (r < 0) return -1;
  const R = RUM[r]; return x0 > R.u0 - 0.3 && x1 < R.u1 + 0.3 && z0 > R.z0 - 0.3 && z1 < R.z1 + 0.3 ? r : -1;
}
// våningens nät: ett per material (en klump), med en bit per rum och en för stommen (generator: yield mellan delarna)
function vaningsKlump(K, mk, v, grupp) {
  const m = matNamn(mk), id = v + '-' + m; let k = K.per.get(id);
  if (!k) K.per.set(id, k = K.vakt.klump(MAT[m], { namn: (v < 3 ? 'inne-plan' + v : 'inne-yttak') + '-' + m, grupp, attr: ATTR[m] || ['color', 'uv'], celler: null, urval: true, plan: Math.min(v, 2),
    skugga: !UTAN_SKUGGA.includes(m), tarSkugga: !UTAN_SKUGGA.includes(m), ordning: m === 'glas' ? 3 : m === 'skugga' ? 1 : 0 }));
  return k;
}
function* bygg(acc, ao, K, v, grupp) {
  for (const [mk, lista] of acc) {
    const k = vaningsKlump(K, mk, v, grupp); let tb = performance.now();
    for (const post of lista) {
      const inre = post.lat ? post.inre : post.userData.inre, g = forbered(mk, post, ao);
      if (g) { const f = faltAv(mk, g), r = rumFor(v, f); k.laggFalt([f], { nyckel: inre >= 0 ? 'inre' + inre : 'rum' + r, hus: r }); g.dispose(); }
      if (performance.now() - tb > 4) { yield; tb = performance.now(); }
    }
    lista.length = 0; yield;
  }
}
// en rörlig del eller ett rums lampor: egna små nät. per(namn, fält) får fälten i husets system
function* byggDel(acc, ao, grupp, namn, stat, matFor, inv, per = null) {
  const M = new Map();
  for (const [mk, lista] of acc) { const m = matNamn(mk); let L = M.get(m); if (!L) M.set(m, L = []); for (const post of lista) { const g = forbered(mk, post, ao); if (g) { L.push(faltAv(mk, g)); g.dispose(); } } lista.length = 0; }
  for (const [mk, L] of M) {
    if (!L.length) continue;
    const f = slaIhop(L); if (per) per(mk, f); else stat.trianglar += f.ix.length / 3;
    const m = new T.Mesh(geoAv(f, inv), matFor(mk));
    m.name = namn + '-' + mk; m.castShadow = m.receiveShadow = !UTAN_SKUGGA.includes(mk);
    if (mk === 'glas') m.renderOrder = 3;
    m.matrixAutoUpdate = false; m.updateMatrix(); grupp.add(m);
    if (L.length > 8) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Det man kan klicka på (som Bygg onlines oppningsbar, egenLampa och stegIa): dörrar, luckor, lådor
// och vitvaror vrids kring sina gångjärn, lamporna tänds per rum, tv:n och kranarna slås på. Allt
// byggs färdigt i bygget (egna små meshar, materialkopior med samma program, inga nya ljus); ett
// klick sätter bara ett mål och uppdatera(dt) för delen dit.
// ---------------------------------------------------------------------------------------------
let IA = null, LAMPA = null;
// skåpens insidor: ritas bara när någon av skåpets luckor är öppen
let INRE = -1, INRE_ID = 0, SKAP = -1;
const inuti = fn => { SKAP = INRE = INRE_ID++; try { fn(); } finally { INRE = -1; } };
const OPP_TID = 0.45, LAMP_TID = 0.25, TV_TID = 0.3, VATTEN_TID = 0.3;
const RUMSNAMN = { Kilk: 'Arbetsrum' };
// vridningens tecken kring y så att den fria kanten (vx, vz från gångjärnet) svänger åt (nx, nz)
const vridTecken = (vx, vz, nx, nz) => ((vz * nx - vx * nz) > 0 ? 1 : -1);
function rumAv(v, x, z) { return RUM.findIndex(r => r.plan === v && r.namn !== 'Trappa' && x > r.u0 && x < r.u1 && z > r.z0 && z < r.z1); }
function rumNamn(v, x, z) { const i = rumAv(v, x, z); return i < 0 ? (v === 2 ? 'Terrass' : 'Hall') : (RUMSNAMN[RUM[i].namn] || RUM[i].namn); }
// Rörlig del: allt som läggs i fn (husets system, stängt läge) blir en egen del. led: gångjärnets
// eller lådans ram (husets system); axel i ledens ram; max: vinkel (rad) eller väg (m); start 0/1.
function rorlig(namn, typ, led, axel, max, start, fn) {
  if (!IA) { fn(); return null; }
  const spar = ACC[VN], acc = new Map();
  ACC[VN] = acc;
  try { fn(); } finally { ACC[VN] = spar; }
  const p = V(0, 0, 0).applyMatrix4(led), v = Math.min(VN, 2);
  const d = { i: IA.delar.length, sort: 'del', typ, namn, plan: v, rum: rumNamn(v, p.x, p.z), led: led.clone(), axel, max, t: start, mal: start, fran: start, k: -1,
    acc, hov: 0, hovMal: 0, mats: [], meshar: [], lador: [[], []], obj: null, styr: null, akt: false, skap: SKAP };
  IA.delar.push(d);
  return d;
}
// lampor i ett rum: glödande delar (lampa, skärm) samlas per rum och tänds tillsammans
function lampRum(x, y, z, fn, proxy) {
  if (!IA) { fn(); return; }
  const p = V(x, y, z).applyMatrix4(BAS), v = Math.min(VN, 2), ri = rumAv(v, p.x, p.z), nyckel = v + '|' + ri, rum = rumNamn(v, p.x, p.z);
  let L = IA.lampor.get(nyckel);
  if (!L) {
    L = { i: IA.lampor.size, sort: 'lampa', typ: 'lampa', namn: 'Lampor ' + rum.toLowerCase(), plan: v, rum, acc: new Map(), punkter: [], pa: false, anv: null, t: 0, hov: 0, hovMal: 0, mats: null, meshar: [], akt: false };
    IA.lampor.set(nyckel, L);
  }
  if (proxy) IA.proxy.push({ e: L, m: mx(proxy[0], proxy[1], proxy[2]).multiply(new T.Matrix4().makeScale(proxy[3], proxy[4], proxy[5])) });
  const f = LAMPA; LAMPA = L;
  try { fn(); } finally { LAMPA = f; }
}
// träffyta (osynlig låda) i nuvarande ram: mitt och storlek
function traffYta(e, cx, cy, cz, sx, sy, sz) { if (IA) IA.proxy.push({ e, m: mx(cx, cy, cz).multiply(new T.Matrix4().makeScale(sx, sy, sz)) }); }
// kran eller dusch: utlopp och botten i nuvarande ram
function vattenStale(typ, namn, utlopp, botten, o = {}) {
  if (!IA) return null;
  const u = V(...utlopp).applyMatrix4(BAS), v = Math.min(VN, 2);
  const w = { i: IA.vatten.length, sort: 'vatten', typ, namn, plan: v, rum: rumNamn(v, u.x, u.z), ut: u, botten: V(utlopp[0], botten, utlopp[2]).applyMatrix4(BAS).y,
    ring: o.ring ?? 0.05, kon: o.kon ?? 0, spak: o.spak || null, pa: false, t: 0, meshar: [], mats: [], akt: false };
  if (w.spak) w.spak.styr = w;
  IA.vatten.push(w);
  return w;
}
// materialkopia med samma program (klippning och shadertillägg följer med): ingen omkompilering
function klona(m) {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey;
  c.userData = Object.assign({}, m.userData, { e0: m.emissive ? m.emissive.clone() : null });
  return c;
}
// vattnets ränder: en ritad textur (lodräta strimmor med avbrott) som rullar nedåt
function vattenTextur() {
  const W = 64, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = 'rgba(255,255,255,0.28)'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const px = r() * W, bw = 1 + r() * 2.5, y0 = r() * H, l = 20 + r() * 90, a = 0.25 + r() * 0.6;
    const g = x.createLinearGradient(0, y0, 0, y0 + l);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    for (const dy of [0, -H]) x.fillRect(px, y0 + dy, bw, l);
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1, 2.5); t.colorSpace = T.SRGBColorSpace;
  return t;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const inUt = x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const utC = x => 1 - (1 - x) ** 3;
const delT = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
// delen i vila: bitarna i våningens klump ställs i delens läge och det egna nätet göms; annars tvärtom
function vila(d, pa) {
  if (!d.bitar || !d.bitar.length || typeof d.bitar[0].flytta !== 'function') return;
  if (pa) { d.obj.updateMatrix(); const M = d.led.clone().multiply(d.obj.matrix).multiply(d.led.clone().invert()); if (d.vilat !== d.t) { d.bitar.forEach(b => b.flytta(M)); d.vilat = d.t; } }
  d.obj.visible = !pa;
  if (d.skap >= 0 && d.inre) { const gomt = d.syskon.every(q => q.t === 0 && q.k < 0); d.inre.forEach(b => { if (!!b.stangd !== gomt) { b.stangd = gomt; b.klump.skriv(); } }); }   // uppifrån (planen) och isär syns insidan ändå
  d.bitar.forEach(b => { if (b.dold !== !pa) { b.dold = !pa; b.klump.skriv(); } });
}
// Vad som kan synas inifrån huset: strålar i planet från ögat (och fyra punkter runt om, så att ett rum finns där
// innan det hinner synas) genom dörröppningarna. Våningen ovanför och nedanför syns bara genom trapphålet.
// Ger null utanför huset (allt ritas), annars en mask per våning: bit r = rummet, bit 30 = stommen.
function rumUrval(ut) {
  const R = [0, 1, 2].map(v => RUM.map((r, i) => ({ ...r, i })).filter(r => r.plan === v)), STOM = 1 << 30;
  const W = ut.nav.plan.map(p => p.vaggar.map(s => { const ex = s.b[0] - s.a[0], ez = s.b[1] - s.a[1]; return { ax: s.a[0], az: s.a[1], ex, ez, L: Math.hypot(ex, ez), luckor: s.luckor }; }));
  const N = 240, DX = [], DZ = []; for (let i = 0; i < N; i++) { DX.push(Math.cos(i / N * 2 * PI)); DZ.push(Math.sin(i / N * 2 * PI)); }
  function fran(v, x, z) {
    let mask = STOM, trappa = false;
    for (let i = 0; i < N; i++) {
      const dx = DX[i], dz = DZ[i]; let tm = 20;
      for (const s of W[v]) {
        const den = dx * s.ez - dz * s.ex; if (Math.abs(den) < 1e-9) continue;
        const qx = s.ax - x, qz = s.az - z, t = (qx * s.ez - qz * s.ex) / den, u = (qx * dz - qz * dx) / den;
        if (t < 0.02 || t > tm || u < 0 || u > 1) continue;
        const m = u * s.L; let hal = false; for (const h of s.luckor) if (m > h[0] - 0.05 && m < h[1] + 0.05) { hal = true; break; }
        if (!hal) tm = t;
      }
      for (const r of R[v]) {
        if (mask >> r.i & 1 && (r.namn !== 'Trappa' || trappa)) continue;
        const a0 = (r.u0 - x) / (dx || 1e-9), a1 = (r.u1 - x) / (dx || 1e-9), b0 = (r.z0 - z) / (dz || 1e-9), b1 = (r.z1 - z) / (dz || 1e-9);
        const t0 = Math.max(0, Math.min(a0, a1), Math.min(b0, b1)), t1 = Math.min(tm, Math.max(a0, a1), Math.max(b0, b1));
        if (t1 > t0) { mask |= 1 << r.i; if (r.namn === 'Trappa') trappa = true; }
      }
    }
    return [mask, trappa];
  }
  const hal = [0, 1, 2].map(v => { let m = 0; for (const x of [0.4, 1.2, 2.2]) for (const z of [6.3, 7.15, 8.0]) m |= fran(v, x, z)[0]; return m; });
  return (x, y, z) => {
    if (x < 0 || x > B || z < 0 || z > D || y < 0.2 || y > TK[2] + 0.3) return null;
    const p = y < G[1] + 0.9 ? 0 : y < G[2] + 0.9 ? 1 : 2;
    if (p === 2 && (z < Z3A || z > Z3B)) return null;   // ute på terrassen
    let m = 0, tr = false;
    for (const [ox, oz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) { const q = fran(p, x + ox, z + oz); m |= q[0]; tr = tr || q[1]; }
    const iTr = x < 2.75 && z > 6.0 && z < 8.35;   // i trappan ser man genom båda hålen: taket två våningar upp (det hör till våningen ovanför) och golvet två ned
    return [0, 1, 2].map(v => (v === p ? m : tr && Math.abs(v - p) === 1 ? hal[v] | (v > p ? STOM : 0) : v === p + 1 ? STOM : iTr ? hal[v] | STOM : 0));   // innertaket hör till våningen ovanför
  };
}
function satsDel(d) {
  const o = d.obj;
  if (d.typ === 'lada' || d.typ === 'skjut') { o.position.set(0, 0, 0); o.position[d.axel] = d.max * d.t; }
  else { o.rotation.set(0, 0, 0); o.rotation[d.axel] = d.max * d.t; }
}
// gånghinder för delen i läget t (0 stängd, 1 öppen): lådor och raka lägen som en ruta, sneda blad
// som en kedja små rutor; delar högre upp än 1 m (överskåp) hindrar inte
function delLador(d, t) {
  if (d.typ === 'spak' || !d.meshar.length) return [];
  const t0 = d.t; d.t = t; satsDel(d); d.obj.updateMatrix(); d.t = t0;
  const M = d.led.clone().multiply(d.obj.matrix);
  satsDel(d); d.obj.updateMatrix();
  // hörnen i världen (högst ~240 punkter): lägsta höjd, ytterkanter och bladets längsta sträcka
  const P = [], q = V(0, 0, 0);
  d.meshar.forEach(m => { const a = m.geometry.attributes.position, steg = Math.max(1, Math.floor(a.count / 120)); for (let k = 0; k < a.count; k += steg) { q.fromBufferAttribute(a, k).applyMatrix4(M); P.push([q.x, q.y, q.z]); } });
  let ymin = Infinity; P.forEach(p => { ymin = Math.min(ymin, p[1]); });
  if (ymin > G[d.plan] + 1.0) return [];   // överskåp och sådant man går under
  const r = v => Math.round(v * 1000) / 1000, bas = { typ: 'dorr', namn: d.namn, del: d.i };
  let A = P[0], Bq = P[0], bd = -1;
  for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) { const dd = (P[a][0] - P[b][0]) ** 2 + (P[a][2] - P[b][2]) ** 2; if (dd > bd) { bd = dd; A = P[a]; Bq = P[b]; } }
  const L = Math.sqrt(bd), dx = (Bq[0] - A[0]) / (L || 1), dz = (Bq[2] - A[2]) / (L || 1);
  if (d.typ === 'lada' || d.typ === 'skjut' || Math.abs(dx) < 0.03 || Math.abs(dz) < 0.03) {
    let u0 = Infinity, u1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    P.forEach(p => { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); });
    return [{ u0: r(u0), u1: r(u1), z0: r(z0), z1: r(z1), ...bas }];
  }
  // snett blad: en kedja små rutor längs den längsta sträckan
  const h = 0.035, n = Math.max(1, Math.ceil(L / 0.06)), ut = [];
  for (let k = 0; k <= n; k++) { const x = A[0] + (Bq[0] - A[0]) * k / n, z = A[2] + (Bq[2] - A[2]) * k / n; ut.push({ u0: r(x - h), u1: r(x + h), z0: r(z - h), z1: r(z + h), ...bas }); }
  return ut;
}
// bygger delarna, lamporna, tv-skärmarna och vattnet (generator), efter våningarna men före navigeringen
function* byggIA(ut, ao, stat, K) {
  const inv = new T.Matrix4();
  for (const d of IA.delar) {
    const fast = new T.Group(), obj = new T.Group();
    d.led.decompose(fast.position, fast.quaternion, fast.scale);
    fast.name = 'led-' + d.namn; obj.name = d.namn; fast.add(obj);
    inv.copy(d.led).invert();
    // i vila ritas delen i våningens klump; det egna nätet syns bara när den rör sig eller pekas på
    d.bitar = []; const eget = [];
    yield* byggDel(d.acc, ao, obj, d.namn, stat, mk => { const m = klona(MAT[mk]); d.mats.push(m); return m; }, inv, (mk, f) => eget.push([mk, f]));
    obj.children.forEach(m => { d.meshar.push(m); m.userData.ia = d.styr || d; });
    d.obj = obj; satsDel(d);
    // rummet efter delens mitt (ledens läge kan ligga utanför, t.ex. lådornas)
    { const bb = new T.Box3(); obj.children.forEach(m => { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox); }); if (!bb.isEmpty()) { const c = bb.getCenter(V(0, 0, 0)).applyMatrix4(d.led); d.rum = rumNamn(d.plan, c.x, c.z); d.rumNr = d.typ === 'dorr' ? -1 : rumAv(d.plan, c.x, c.z); } }
    for (const [mk, f] of eget) { const k = vaningsKlump(K, mk, d.plan, ut.vaningar[d.plan].grupp), nyckel = 'del' + d.i; k.laggFalt([f], { nyckel, hus: d.rumNr ?? -1 }); d.bitar.push([k, nyckel]); }
    obj.visible = false;
    ut.vaningar[d.plan].grupp.add(fast);
    d.lador = [delLador(d, 0), delLador(d, 1)];
    HINDER[d.plan].push(...d.lador[d.mal > 0.5 ? 1 : 0]);
    yield;
  }
  for (const [nyckelL, L] of IA.lampor) {
    const g = new T.Group(); g.name = 'lampor-' + L.namn;
    L.mats = { lampa: klona(MAT.lampa), skarm: klona(MAT.skarm) }; const rnr = +nyckelL.split('|')[1];
    yield* byggDel(L.acc, ao, g, g.name, stat, mk => L.mats[mk] || MAT[mk], null);
    g.children.forEach(m => { L.meshar.push(m); m.userData.ia = L; K.vakt.vakta(m, L.plan, rnr); });
    ut.vaningar[L.plan].grupp.add(g);
  }
  // tv-skärmarna: en delad filmtextur (vattenfilmen), svart när tv:n är av; ritas bara när den är på
  if (IA.tv.length) {
    const film = vattenFilm(T);
    IA.film = film;
    // tills filmen har en bild: en lugn ritad havsbild (bytet av karta kompilerar inte om, define map finns redan)
    const c = document.createElement('canvas'); c.width = 256; c.height = 144;
    { const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 144);
      g.addColorStop(0, '#f1d7b8'); g.addColorStop(0.48, '#9cc2d6'); g.addColorStop(0.5, '#5f8fa8'); g.addColorStop(1, '#2d5468');
      x.fillStyle = g; x.fillRect(0, 0, 256, 144);
      const s = x.createRadialGradient(170, 66, 2, 170, 66, 40); s.addColorStop(0, 'rgba(255,240,210,0.95)'); s.addColorStop(1, 'rgba(255,240,210,0)');
      x.fillStyle = s; x.fillRect(0, 0, 256, 144);
      x.fillStyle = 'rgba(255,255,255,0.25)'; for (let i = 0; i < 40; i++) x.fillRect(120 + Math.sin(i * 3.1) * 60, 74 + i * 1.6, 10 + (i % 5) * 4, 1); }
    const bild = new T.CanvasTexture(c); bild.colorSpace = T.SRGBColorSpace;
    IA.tvBild = bild;
    for (const tv of IA.tv) {
      const mat = new T.MeshBasicMaterial({ color: 0x000000, map: bild });
      const sk = new T.Mesh(new T.PlaneGeometry(tv.w, tv.h), mat);
      tv.m.clone().multiply(new T.Matrix4().makeTranslation(0, 0.002, 0.049)).decompose(sk.position, sk.quaternion, sk.scale);
      sk.name = 'tv-skarm'; sk.userData.ia = tv;
      tv.skarm = sk; tv.mats = [mat]; tv.meshar = [sk];
      tv.ljusPos = V(0, 0, 0.6).applyMatrix4(tv.m);
      ut.vaningar[tv.plan].grupp.add(sk);
    }
  }
  yield;
  // vattnet: stråle och ring (kranar), strimmor och dimma (duschar); en delad rullande textur
  if (IA.vatten.length) {
    const vt = vattenTextur(); IA.vtex = vt;
    for (const w of IA.vatten) {
      const g = new T.Group(); g.name = 'vatten-' + w.namn;
      const mat = new T.MeshBasicMaterial({ color: 0xe4f1f8, map: vt, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
      w.mats.push(mat);
      const L = w.ut.y - w.botten;
      if (w.typ === 'kran') {
        const st = new T.Mesh(new T.CylinderGeometry(0.0055, 0.004, L, 10, 1, true), mat);
        st.position.set(w.ut.x, (w.ut.y + w.botten) / 2, w.ut.z);
        const ring = new T.Mesh(new T.RingGeometry(0.006, w.ring, 24).rotateX(-PI / 2), mat);
        ring.position.set(w.ut.x, w.botten + 0.002, w.ut.z);
        w.ringMesh = ring; g.add(st, ring);
      } else {
        // duschen: tunna strimmor i en kon från duschhuvudet till golvet, två korsade ytor per strimma
        const pos = [], uv = []; let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 90; i++) {
          const a = r() * 2 * PI, rr = Math.sqrt(r()), x0 = Math.cos(a) * rr * 0.085, z0 = Math.sin(a) * rr * 0.085, x1 = x0 * (1 + w.kon / 0.085), z1 = z0 * (1 + w.kon / 0.085), b = 0.0035, v0 = r() * 3;
          for (const [px, pz] of [[b, 0], [0, b]]) {
            const P = [[x0 - px, 0, z0 - pz], [x0 + px, 0, z0 + pz], [x1 + px, -L, z1 + pz], [x1 - px, -L, z1 - pz]];
            [0, 1, 2, 0, 2, 3].forEach(k => { pos.push(P[k][0], P[k][1], P[k][2]); uv.push(k === 1 || k === 2 ? 0.6 : 0.4, v0 + (k >= 2 ? L * 1.6 : 0)); });
          }
        }
        const gs = new T.BufferGeometry();
        gs.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gs.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        const st = new T.Mesh(gs, mat); st.position.copy(w.ut);
        const dim = new T.MeshBasicMaterial({ color: 0xf4f8fa, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
        w.mats.push(dim);
        const ds = new T.Mesh(new T.CylinderGeometry(w.kon + 0.04, w.kon + 0.07, L, 24, 1, true), dim);
        ds.position.set(w.ut.x, (w.ut.y + w.botten) / 2, w.ut.z);
        g.add(st, ds);
      }
      g.children.forEach(m => { m.renderOrder = 4; m.userData.ia = w; w.meshar.push(m); });
      ut.vaningar[w.plan].grupp.add(g);
    }
  }
  // träffytorna: osynliga lådor (inget ritanrop), bara för pekaren
  const pg = new T.BoxGeometry(1, 1, 1), pm = new T.MeshBasicMaterial({ visible: false });
  for (const p of IA.proxy) {
    const m = new T.Mesh(pg, pm); p.m.decompose(m.position, m.quaternion, m.scale);
    m.name = 'traff-' + p.e.namn; m.userData.ia = p.e; (p.e.traffYtor || (p.e.traffYtor = [])).push(m);
    ut.vaningar[p.e.plan].grupp.add(m);
  }
}
// Gränssnittet mot visaren (se rapporten): peka, hovra, vaxla, uppdatera, lampor.tand, ljus
function lagaIA(ut, ia) {
  const lista = [];
  ia.delar.forEach(d => { if (d.typ !== 'spak') lista.push(d); });
  ia.lampor.forEach(L => lista.push(L));
  ia.tv.forEach(t => lista.push(t)); ia.vatten.forEach(w => lista.push(w));
  // vattnet själv (stråle, dimma) och tv-skärmen träffas inte: bara delarna, lamporna och träffytorna
  lista.forEach((e, i) => { e.id = e.sort + '-' + i; e.traff = [...(e.sort === 'vatten' || e.sort === 'tv' ? [] : e.meshar || []), ...(e.traffYtor || [])]; });
  ia.vatten.forEach(w => { if (w.spak) w.traff.push(...w.spak.meshar); });
  const traffbara = lista.flatMap(e => e.traff);
  // ljuspoolen: fyra punktljus som alltid finns (ingen omkompilering), flyttas till de närmaste tända lamporna och tv:arna
  const ljus = new T.Group(); ljus.name = 'inne-ljus';
  const POOL = [0, 1, 2, 3].map(() => { const l = new T.PointLight(0xffc890, 0, 6, 2); l.castShadow = false; ljus.add(l); return l; });
  const VARM = new T.Color(0xffc68c), KALL = new T.Color(0x9cc8ee), VIT = new T.Color(0xffffff), TVF = new T.Color(0x8fc3d6), TONING = new T.Color(0xfff0dc);
  const kand = [];
  ia.lampor.forEach(L => L.punkter.forEach(p => kand.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, plan: L.plan, kalla: L, I: 2.6 * p.styrka, farg: VARM, tv: false })));
  ia.tv.forEach(t => kand.push({ x: t.ljusPos.x, y: t.ljusPos.y, z: t.ljusPos.z, plan: t.plan, kalla: t, I: 1.4, farg: KALL, tv: true }));
  const bi = [-1, -1, -1, -1], bd = [0, 0, 0, 0], KV = V(0, 0, 0), PV = V(0, 0, 0), HV = V(0, 0, 0), synliga = [];
  let NATT = 0, hovrad = null, forsta = true, filmPa = false, bytt = false;
  const AKT = [];
  const aktivera = e => { if (!e.akt) { e.akt = true; AKT.push(e); if (e.sort === 'del') vila(e, false); } };
  const somna = e => { if (e.sort === 'del' && e.hov === 0 && e.hovMal === 0) vila(e, true); };
  const vSynlig = p => ut.grupp.visible && ut.vaningar[p].grupp.visible;
  function satsLampa(L) {
    const e = L.t * L.t * (3 - 2 * L.t);
    L.mats.lampa.emissiveIntensity = 0.06 + e * (1.0 + 1.5 * NATT) + L.hov * 0.3;
    L.mats.skarm.emissiveIntensity = e * (0.2 + 0.4 * NATT) + L.hov * 0.08;
  }
  function satsTv(tv) {
    const e = tv.t, sk = tv.skarm;
    sk.visible = e > 0.002;
    // som ett gammalt bildrör: en ljus linje växer ut och öppnar sig till bilden (och tvärtom)
    sk.scale.set(Math.max(0.02, smooth(0, 0.35, e)), 0.012 + 0.988 * smooth(0.3, 0.85, e), 1);
    const w = 1 - smooth(0.35, 0.95, e), k = Math.min(1, e * 3);
    tv.mats[0].color.copy(TVF).lerp(VIT, w).multiplyScalar(k * (1 + w * 0.6));
  }
  function satsVatten(w) {
    const e = w.t * w.t * (3 - 2 * w.t);
    w.meshar.forEach(m => { m.visible = e > 0.002; });
    w.mats[0].opacity = 0.72 * e;
    if (w.mats[1]) w.mats[1].opacity = 0.07 * e;
    if (w.ringMesh) { const s = 0.4 + 0.6 * e; w.ringMesh.scale.set(s, 1, s); }
    if (w.spak) { w.spak.t = e; satsDel(w.spak); vila(w.spak, true); }
  }
  function satsHov(d) {
    const a = d.hov * 0.13;
    d.mats.forEach(m => { if (m.emissive && m.userData.e0) m.emissive.setRGB(m.userData.e0.r + TONING.r * a, m.userData.e0.g + TONING.g * a, m.userData.e0.b + TONING.b * a); });
  }
  // ett steg för en sak; sant så länge den rör sig
  function steg(e, dt) {
    let ror = false;
    if (e.sort === 'del') {
      if (e.k >= 0) {
        e.k = Math.min(1, e.k + dt / OPP_TID);
        let f;
        if (e.typ === 'lada' || e.typ === 'skjut') f = utC(e.k);   // lådor och skjutdörrar glider
        else {
          f = inUt(e.k);
          // dörrar: en liten översväng som sätter sig (som Bygg online)
          if (e.typ === 'dorr') { const b = 0.045 * Math.sin(PI * delT(e.k, 0.55, 1)); f += e.mal > e.fran ? b : -0.6 * b; }
        }
        e.t = e.fran + (e.mal - e.fran) * f;
        if (e.k >= 1) { e.t = e.mal; e.k = -1; }
        satsDel(e); ror = ror || e.k >= 0;
      }
      if (e.hov !== e.hovMal) { e.hov = e.hovMal > e.hov ? Math.min(e.hovMal, e.hov + dt / 0.14) : Math.max(e.hovMal, e.hov - dt / 0.2); satsHov(e); ror = true; }
    } else if (e.sort === 'lampa') {
      const m = e.pa ? 1 : 0;
      if (e.t !== m) { e.t = m > e.t ? Math.min(1, e.t + dt / LAMP_TID) : Math.max(0, e.t - dt / LAMP_TID); ror = true; }
      if (e.hov !== e.hovMal) { e.hov = e.hovMal > e.hov ? Math.min(e.hovMal, e.hov + dt / 0.14) : Math.max(e.hovMal, e.hov - dt / 0.2); ror = true; }
      satsLampa(e);
    } else {
      const m = e.pa ? 1 : 0, tid = e.sort === 'tv' ? TV_TID : VATTEN_TID;
      if (e.t !== m) { e.t = m > e.t ? Math.min(1, e.t + dt / tid) : Math.max(0, e.t - dt / tid); ror = true; }
      if (e.sort === 'tv') satsTv(e); else satsVatten(e);
    }
    return ror;
  }
  // väggarna mellan kameran och träffen (dörröppningarna är fria): annars pekar man genom väggen
  function skymd(p, a, b) {
    if (a.y < G[p] - 0.05 || a.y > TK[p] + 0.05) return false;
    for (const s of ut.nav.plan[p].vaggar) {
      const ex = s.b[0] - s.a[0], ez = s.b[1] - s.a[1], dx = b.x - a.x, dz = b.z - a.z, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const qx = s.a[0] - a.x, qz = s.a[1] - a.z, t = (qx * ez - qz * ex) / den, u = (qx * dz - qz * dx) / den;
      if (t <= 0.001 || t >= 0.999 || u < 0 || u > 1) continue;
      const m = u * Math.hypot(ex, ez);
      if (!s.luckor.some(([h0, h1]) => m > h0 && m < h1)) return true;
    }
    return false;
  }
  const api = {
    interaktiva: lista, traffbara, ljus,
    // peka(raycaster, maxAvstand): saken under pekaren (bara synliga våningar, inte genom väggar) eller null
    peka(ray, max = 6) {
      if (!ut.grupp.visible) return null;
      synliga.length = 0;
      for (const m of traffbara) if (vSynlig(m.userData.ia.plan)) synliga.push(m);
      const far = ray.far; ray.far = max;
      const hit = ray.intersectObjects(synliga, false)[0]; ray.far = far;
      if (!hit) return null;
      const e = hit.object.userData.ia;
      KV.copy(ray.ray.origin); ut.grupp.worldToLocal(KV); HV.copy(hit.point); ut.grupp.worldToLocal(HV);
      return skymd(e.plan, KV, HV) ? null : e;
    },
    // hovra(sak | null): luckor och dörrar tonas ljust (Bygg onlines toning), lampor glöder lite
    hovra(e) {
      if (e === hovrad) return;
      if (hovrad && hovrad.hovMal !== undefined) { hovrad.hovMal = 0; aktivera(hovrad); }
      hovrad = e || null;
      if (hovrad && hovrad.hovMal !== undefined) { hovrad.hovMal = 1; aktivera(hovrad); }
    },
    // vaxla(sak, var?): öppnar/stänger, tänder/släcker. var = { plan, x, z } (den gående): en dörr stängs
    // inte på den som står i öppningen. Ger true om något hände.
    vaxla(e, var_ = null) {
      if (!e) return false;
      if (e.sort === 'del') {
        const till = e.mal > 0.5 ? 0 : 1, R = ut.nav.RADIE;
        if (var_ && var_.plan === e.plan && e.lador[till].some(q => var_.x > q.u0 - R && var_.x < q.u1 + R && var_.z > q.z0 - R && var_.z < q.z1 + R)) return false;
        e.fran = e.t; e.mal = till; e.k = 0;
        const P = ut.nav.plan[e.plan].lador;
        for (let i = P.length - 1; i >= 0; i--) if (P[i].del === e.i) P.splice(i, 1);
        P.push(...e.lador[till]);
        ut.nav.andrat(e.plan);
      } else if (e.sort === 'lampa') { e.anv = !e.pa; e.pa = e.anv; }
      else e.pa = !e.pa;
      aktivera(e);
      return true;
    },
    // uppdatera(dt, kamera): ett steg i renderloopen; sant så länge något rör sig (eller filmen spelar)
    uppdatera(dt, kam) {
      dt = Math.min(Math.max(dt || 0, 0), 0.1);
      if (forsta) { forsta = false; ia.tv.forEach(satsTv); ia.vatten.forEach(satsVatten); ia.lampor.forEach(satsLampa); }
      let ror = false;
      for (let i = AKT.length - 1; i >= 0; i--) {
        const e = AKT[i];
        if (steg(e, dt)) ror = true;
        else { e.akt = false; AKT[i] = AKT[AKT.length - 1]; AKT.pop(); somna(e); }
      }
      let vatten = false;
      for (const w of ia.vatten) if (w.t > 0 && vSynlig(w.plan)) vatten = true;
      if (vatten && ia.vtex) { ia.vtex.offset.y += dt * 1.4; ror = true; }
      let film = false;
      for (const t of ia.tv) if (t.t > 0 && vSynlig(t.plan)) film = true;
      if (ia.film && film !== filmPa) { filmPa = film; if (film) ia.film.spela(); else ia.film.pausa(); }
      if (filmPa && ia.film.redo.value && !bytt) { bytt = true; ia.tv.forEach(t => { t.mats[0].map = ia.film.tex; }); }
      // ljuspoolen till de närmaste tända källorna på synliga våningar
      bi.fill(-1);
      if (kam && ut.grupp.visible) {
        KV.copy(kam.position); ut.grupp.worldToLocal(KV);
        for (let i = 0; i < kand.length; i++) {
          const c = kand[i];
          if (c.kalla.t < 0.01 || !vSynlig(c.plan)) continue;
          const d2 = (c.x - KV.x) ** 2 + ((c.y - KV.y) * 2) ** 2 + (c.z - KV.z) ** 2;
          for (let j = 0; j < 4; j++) {
            if (bi[j] < 0 || d2 < bd[j]) { for (let q = 3; q > j; q--) { bi[q] = bi[q - 1]; bd[q] = bd[q - 1]; } bi[j] = i; bd[j] = d2; break; }
          }
        }
      }
      ut.grupp.updateMatrixWorld();
      for (let j = 0; j < 4; j++) {
        const l = POOL[j];
        if (bi[j] < 0) { l.intensity = 0; continue; }
        const c = kand[bi[j]], s = c.kalla.t * c.kalla.t * (3 - 2 * c.kalla.t);
        PV.set(c.x, c.y, c.z).applyMatrix4(ut.grupp.matrixWorld);
        l.position.copy(PV); l.color.copy(c.farg);
        l.intensity = c.I * s * (c.tv ? 1 : 0.35 + 0.65 * NATT);
      }
      return ror || film;
    },
  };
  // kvällslogiken (visaren): natten sätter standardläget, egna klick går före
  ut.lampor.tand = (t = 1) => {
    NATT = t;
    MAT.lampa.emissiveIntensity = 0.6 + 1.9 * t; MAT.skarm.emissiveIntensity = 0.55 * t; satKvall(t);
    ia.lampor.forEach(L => { const pa = L.anv ?? t > 0.4; if (pa !== L.pa) { L.pa = pa; aktivera(L); } else satsLampa(L); });
  };
  ut.lampor.rum = [...ia.lampor.values()];
  ia.lampor.forEach(L => { L.pa = false; satsLampa(L); });
  Object.assign(ut, api);
}

// ---------------------------------------------------------------------------------------------
// Navigeringen: gånghinder, fria ytor, vägar och rumsmål (husritarens hind/HINDER, rutt och rumPunkter)
// ---------------------------------------------------------------------------------------------
// U-trappan för gåendet (samma som hus3d.js TRAPPA): från foten (vattenloppet, u 2,3) runt vändplanet vid
// gaveln till ankomsten (gatuloppet, u 2,3); h = andelen av höjden mellan våningarna.
function trappBana() {
  const P = [{ x: 2.75, z: 7.65 }, { x: TR.u1, z: 7.7 }];
  for (let i = 0; i <= 10; i++) { const a = PI / 2 + PI * i / 10; P.push({ x: TR.uC + Math.cos(a) * 0.55, z: (TR.m0 + TR.m1) / 2 + Math.sin(a) * 0.55 }); }
  P.push({ x: TR.u1, z: 6.6 }, { x: 2.75, z: 6.6 });
  const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const a = s[1], b = s[P.length - 2];
  return P.map((p, i) => ({ x: p.x, z: p.z, h: Math.min(1, Math.max(0, (s[i] - a) / (b - a))) }));
}
// en väggsträcka (A → B, tjocklek t, luckor [s0, s1] längs väggen) som rutor; sneda väggar som en kedja små rutor
function vaggLador(s) {
  const [ax, az] = s.a, [bx, bz] = s.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, t2 = s.t / 2;
  const hela = []; let s0 = 0;
  [...s.hal].sort((p, q) => p[0] - q[0]).forEach(([a, b]) => { if (a > s0 + 0.005) hela.push([s0, a]); s0 = Math.max(s0, b); });
  if (L > s0 + 0.005) hela.push([s0, L]);
  const ut = [], r = v => Math.round(v * 1000) / 1000;
  const rak = Math.abs(ux) < 1e-6 || Math.abs(uz) < 1e-6;
  for (const [p, q] of hela) {
    if (rak) {
      const x0 = ax + ux * p, z0 = az + uz * p, x1 = ax + ux * q, z1 = az + uz * q;
      ut.push({ u0: r(Math.min(x0, x1) - Math.abs(uz) * t2), u1: r(Math.max(x0, x1) + Math.abs(uz) * t2), z0: r(Math.min(z0, z1) - Math.abs(ux) * t2), z1: r(Math.max(z0, z1) + Math.abs(ux) * t2), typ: 'vagg', namn: s.namn });
    } else {
      const n = Math.max(1, Math.ceil((q - p) / 0.06));
      for (let i = 0; i <= n; i++) { const m = p + (q - p) * i / n, x = ax + ux * m, z = az + uz * m, h = t2 + 0.01;
        ut.push({ u0: r(x - h), u1: r(x + h), z0: r(z - h), z1: r(z + h), typ: 'vagg', namn: s.namn }); }
    }
  }
  return ut;
}
function lagaNav() {
  const RADIE = 0.2, C = 0.05;
  const plan = [0, 1, 2].map(v => {
    const lador = [...VSEG[v].flatMap(vaggLador), ...HINDER[v]];
    const yta = v < 2 ? [UA, UB, ZA, ZB] : [UA, UB, 0.2, D - 0.2];
    return { namn: PLAN[v].namn, golv: G[v], yta, lador, vaggar: VSEG[v].map(s => ({ a: s.a.slice(), b: s.b.slice(), t: s.t, luckor: s.hal.map(h => h.slice()) })) };
  });
  const iLada = (R, x, z, r) => x > R.u0 - r && x < R.u1 + r && z > R.z0 - r && z < R.z1 + r;
  function fri(p, x, z, r = RADIE) {
    const P = plan[p]; if (!P) return false;
    const [a, b, c, d] = P.yta;
    if (x < a + r || x > b - r || z < c + r || z > d - r) return false;
    for (const R of P.lador) if (iLada(R, x, z, r)) return false;
    // takvåningen: bara allrummet och terrasserna (ingen gång genom fasaden utom i dörrarna, se lador)
    return true;
  }
  // Liang–Barsky: skär sträckan a → b rutan R uppblåst med r?
  function skar(ax, az, bx, bz, R, r) {
    let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
    const pp = [-dx, dx, -dz, dz], q = [ax - (R.u0 - r), (R.u1 + r) - ax, az - (R.z0 - r), (R.z1 + r) - az];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(pp[i]) < 1e-9) { if (q[i] < 0) return false; continue; }
      const t = q[i] / pp[i];
      if (pp[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
    return true;
  }
  function siktFri(p, a, b, r = RADIE) {
    const P = plan[p]; if (!P) return false;
    const [u0, u1, z0, z1] = P.yta;
    for (const q of [a, b]) if (q.x < u0 + r - 1e-6 || q.x > u1 - r + 1e-6 || q.z < z0 + r - 1e-6 || q.z > z1 - r + 1e-6) return false;
    return !P.lador.some(R => skar(a.x, a.z, b.x, b.z, R, r));
  }
  // rutnät (5 cm) per våning och radie: 1 = fritt
  const NAT = new Map();
  function nat(p, r) {
    const k = p + '|' + r.toFixed(3);
    if (NAT.has(k)) return NAT.get(k);
    const P = plan[p], [a, b, c, d] = P.yta, W = Math.ceil((b - a) / C), H = Math.ceil((d - c) / C), g = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = a + (i + 0.5) * C, z = c + (j + 0.5) * C; g[j * W + i] = x > a + r && x < b - r && z > c + r && z < d - r ? 1 : 0; }
    for (const R of P.lador) {
      const i0 = Math.max(0, Math.floor((R.u0 - r - a) / C)), i1 = Math.min(W - 1, Math.ceil((R.u1 + r - a) / C));
      const j0 = Math.max(0, Math.floor((R.z0 - r - c) / C)), j1 = Math.min(H - 1, Math.ceil((R.z1 + r - c) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = a + (i + 0.5) * C, z = c + (j + 0.5) * C; if (iLada(R, x, z, r)) g[j * W + i] = 0; }
    }
    // bara det som nås från trappan räknas som fritt (fickor mellan säng och vägg o.d. är inte mål):
    // flödesfyllning från trappfoten (entréplanet) eller ankomsten (de övre våningarna)
    const fro = p === 0 ? { x: 2.75, z: 7.65 } : { x: 2.75, z: 6.6 };
    let s0 = -1;
    { const i0 = Math.min(W - 1, Math.max(0, Math.floor((fro.x - a) / C))), j0 = Math.min(H - 1, Math.max(0, Math.floor((fro.z - c) / C)));
      for (let R = 0; R < 40 && s0 < 0; R++) for (let j = j0 - R; j <= j0 + R && s0 < 0; j++) for (let i = i0 - R; i <= i0 + R; i++) {
        if (i < 0 || j < 0 || i >= W || j >= H || (Math.abs(i - i0) !== R && Math.abs(j - j0) !== R)) continue;
        if (g[j * W + i]) { s0 = j * W + i; break; }
      } }
    if (s0 >= 0) {
      const nar = new Uint8Array(W * H), ko = new Int32Array(W * H); let h0 = 0, h1 = 0;
      nar[s0] = 1; ko[h1++] = s0;
      while (h0 < h1) {
        const q = ko[h0++], i = q % W, j = (q - i) / W;
        if (i > 0 && g[q - 1] && !nar[q - 1]) { nar[q - 1] = 1; ko[h1++] = q - 1; }
        if (i < W - 1 && g[q + 1] && !nar[q + 1]) { nar[q + 1] = 1; ko[h1++] = q + 1; }
        if (j > 0 && g[q - W] && !nar[q - W]) { nar[q - W] = 1; ko[h1++] = q - W; }
        if (j < H - 1 && g[q + W] && !nar[q + W]) { nar[q + W] = 1; ko[h1++] = q + W; }
      }
      for (let q = 0; q < W * H; q++) g[q] = g[q] && nar[q] ? 1 : 0;
    }
    const n = { g, W, H, a, c }; NAT.set(k, n); return n;
  }
  const cell = (n, x, z) => [Math.min(n.W - 1, Math.max(0, Math.floor((x - n.a) / C))), Math.min(n.H - 1, Math.max(0, Math.floor((z - n.c) / C)))];
  const mitt = (n, i, j) => ({ x: n.a + (i + 0.5) * C, z: n.c + (j + 0.5) * C });
  // närmaste fria punkt (bredden först i rutnätet), t.ex. när man klickar på en möbel
  function narmastFri(p, x, z, r = RADIE) {
    if (!plan[p]) return null;
    const n = nat(p, r), [i0, j0] = cell(n, x, z);
    if (fri(p, x, z, r) && n.g[j0 * n.W + i0]) return { x, z };
    let bast = null, bd = Infinity;
    for (let R = 1; R < 60 && !bast; R++) {
      for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
        if (i < 0 || j < 0 || i >= n.W || j >= n.H || (Math.abs(i - i0) !== R && Math.abs(j - j0) !== R) || !n.g[j * n.W + i]) continue;
        const q = mitt(n, i, j), dd = Math.hypot(q.x - x, q.z - z);
        if (dd < bd) { bd = dd; bast = q; }
      }
    }
    return bast;
  }
  // kortaste vägen a → b på en våning (A* i rutnätet, sedan utsträckt med siktlinjer). Ger
  // mellanpunkterna (tom lista om det går rakt), eller null om det inte finns någon väg.
  function vag(p, a, b, r = RADIE) {
    if (!plan[p]) return null;
    if (siktFri(p, a, b, r)) return [];
    const n = nat(p, r), A = narmastFri(p, a.x, a.z, r), Bq = narmastFri(p, b.x, b.z, r);
    if (!A || !Bq) return null;
    // målet måste gå att nå (en stängd dörr eller en ficka bakom möbler): annars ingen väg; visaren
    // tar själv narmastFri(målet) först när man klickar på en möbel
    if (Math.hypot(Bq.x - b.x, Bq.z - b.z) > 0.15) return null;
    const [ai, aj] = cell(n, A.x, A.z), [bi, bj] = cell(n, Bq.x, Bq.z), W = n.W, N = W * n.H;
    const gk = new Float32Array(N).fill(Infinity), fore = new Int32Array(N).fill(-1), stang = new Uint8Array(N);
    const hp = [], push = (k, f) => { hp.push([f, k]); let i = hp.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (hp[q][0] <= hp[i][0]) break; [hp[q], hp[i]] = [hp[i], hp[q]]; i = q; } };
    const pop = () => { const t = hp[0], l = hp.pop(); if (hp.length) { hp[0] = l; let i = 0; for (;;) { const a2 = 2 * i + 1, b2 = a2 + 1; let m = i; if (a2 < hp.length && hp[a2][0] < hp[m][0]) m = a2; if (b2 < hp.length && hp[b2][0] < hp[m][0]) m = b2; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; i = m; } } return t; };
    const hh = (i, j) => { const dx = Math.abs(i - bi), dz = Math.abs(j - bj); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); };
    const s0 = aj * W + ai, mal = bj * W + bi;
    gk[s0] = 0; push(s0, hh(ai, aj));
    const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    while (hp.length) {
      const [, k] = pop(); if (stang[k]) continue; stang[k] = 1;
      if (k === mal) break;
      const i = k % W, j = (k - i) / W;
      for (const [di, dj, w] of D8) {
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= n.H) continue;
        const nk = nj * W + ni; if (!n.g[nk] || stang[nk]) continue;
        if (di && dj && (!n.g[j * W + ni] || !n.g[nj * W + i])) continue;
        const g2 = gk[k] + w; if (g2 < gk[nk]) { gk[nk] = g2; fore[nk] = k; push(nk, g2 + hh(ni, nj)); }
      }
    }
    if (!stang[mal]) return null;
    const rad = []; for (let k = mal; k >= 0; k = fore[k]) { const i = k % W; rad.unshift(mitt(n, i, (k - i) / W)); if (k === s0) break; }
    // utsträckning: från varje punkt så långt fram som sikten är fri (lite smalare radie än rutnätet)
    const pts = [a, ...rad, b], ut = [];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !siktFri(p, pts[i], pts[j], r * 0.92)) j--;
      if (j < pts.length - 1) ut.push({ x: Math.round(pts[j].x * 1000) / 1000, z: Math.round(pts[j].z * 1000) / 1000 });
      i = j;
    }
    return ut;
  }
  function rumVid(p, x, z) {
    return RUM.find(R => R.plan === p && x > R.u0 && x < R.u1 && z > R.z0 && z < R.z1) || null;
  }
  // andrat(p): en dörr eller lucka har öppnats/stängts (plan[p].lador är ändrad): rutnäten görs om, version räknas upp
  function andrat(p) { for (const k of [...NAT.keys()]) if (k.startsWith(p + '|')) NAT.delete(k); nav.version++; }
  const nav = { RADIE, plan, version: 0, trappa: { fot: { x: 2.75, z: 7.65 }, ank: { x: 2.75, z: 6.6 }, bana: trappBana() }, fri, siktFri, vag, narmastFri, rumVid, andrat };
  return nav;
}

// Rumsmålen för klick-och-gå och rumsknapparna: ståplats (lokalt u, z) och blickpunkt (u, y över golvet, z).
// Platserna är provade fria med radien 0,2 (nav.fri) och syns i inne2-bilderna.
const MAL = [
  { id: 'entre', namn: 'Entré', plan: 0, rum: 'Hall', pos: [1.6, 3.15], blick: [1.35, 1.15, 0.3] },
  { id: 'bad0', namn: 'Badrum', plan: 0, rum: 'Bad', pos: [1.25, 4.3], blick: [0.55, 0.95, 5.35] },
  { id: 'matplats', namn: 'Matplats', plan: 0, rum: 'Matplats', pos: [2.75, 3.75], blick: [4.3, 0.85, 1.5] },
  { id: 'kok', namn: 'Kök', plan: 0, rum: 'Kök', pos: [3.85, 5.35], blick: [5.3, 1.05, 6.2] },
  { id: 'vardagsrum', namn: 'Vardagsrum', plan: 0, rum: 'Vardagsrum', pos: [4.55, 9.3], blick: [0.6, 0.95, 10.75] },
  { id: 'plan2', namn: 'Hallen uppe', plan: 1, rum: 'Hall', pos: [2.95, 4.5], blick: [2.85, 1.2, 9.6] },
  { id: 'sovrum', namn: 'Sovrum', plan: 1, rum: 'Sovrum', pos: [3.1, 3.3], blick: [4.7, 0.75, 1.7] },
  { id: 'kontor', namn: 'Arbetsrum', plan: 1, rum: 'Kilk', pos: [1.9, 5.35], blick: [0.5, 1.0, 4.8] },
  { id: 'bad1', namn: 'Badrum uppe', plan: 1, rum: 'Bad', pos: [4.0, 5.3], blick: [5.25, 0.95, 4.5] },
  { id: 'tvatt', namn: 'Tvätt', plan: 1, rum: 'Tvätt', pos: [4.3, 7.4], blick: [4.55, 0.7, 6.3] },
  { id: 'sovrum2', namn: 'Sovrum vänster', plan: 1, rum: 'Sovrum', pos: [1.5, 9.35], blick: [1.4, 0.7, 11.6] },
  { id: 'sovrum3', namn: 'Sovrum höger', plan: 1, rum: 'Sovrum', pos: [4.05, 9.3], blick: [4.2, 0.7, 11.6] },
  { id: 'takvaning', namn: 'Allrum', plan: 2, rum: 'Allrum', pos: [3.0, 4.25], blick: [3.6, 1.05, 8.6] },
  { id: 'terrass', namn: 'Takterrass', plan: 2, rum: 'Terrass', pos: [3.35, 9.25], blick: [2.2, 0.5, 12.2] },
  { id: 'terrassGata', namn: 'Terrass mot gatan', plan: 2, rum: 'Terrass', pos: [3.4, 2.6], blick: [1.8, 0.6, 0.5] },
];

// ---------------------------------------------------------------------------------------------
// Ingången
// ---------------------------------------------------------------------------------------------
// byggRadhusInne(THREE, { renderer, fristaende, idle })
//   idle: false (standard) bygger allt direkt; true bygger i korta bitar på tomgång (requestIdleCallback,
//   högst ~12 ms per bit) och fyller grupperna när det är klart. Båda ger samma objekt; `klar` är ett
//   Promise som löses med objektet när meshar och navigering finns (direkt löst i det synkrona läget).
let PAGAR = null;
// bitarnas längd i tomgångsbygget (bara de över 12 ms), för proven
export const PROF = [];
export function byggRadhusInne(THREE, { renderer, fristaende: fri = false, idle = false } = {}) {
  T = THREE; FRI = fri;
  lagaMaterial(renderer);
  if (renderer && FOTO_AV) { const an = renderer.capabilities.getMaxAnisotropy(); [MAT.golv, MAT.ek, MAT.kakel].forEach(m => { if (m.map) m.map.anisotropy = Math.min(8, an); }); }
  const grupp = new T.Group(); grupp.name = 'radhus-inne';
  const vaningar = PLAN.map((p, v) => { const g = new T.Group(); g.name = 'inne-plan' + v; grupp.add(g); return { namn: p.namn, golv: p.golv, grupp: g }; });
  const yttak = new T.Group(); yttak.name = 'inne-yttak'; grupp.add(yttak);
  vaningar[2].tak = yttak;   // takvåningens innertak hör till takvåningen men ligger i ett eget lager
  const LJ = [];
  const P = (x, v, z) => V(x, G[v] + OGA, z);
  // vyerna (världskoordinater i enhetens lokala system; visaren flyttar gruppen): de gamla namnen finns kvar
  const vyer = {};
  for (const m of MAL) vyer[m.id] = { pos: P(m.pos[0], m.plan, m.pos[1]), mal: V(m.blick[0], G[m.plan] + m.blick[1], m.blick[2]), plan: m.plan, namn: m.namn, rum: m.rum };
  const rum = MAL.map(m => ({ id: m.id, namn: m.namn, plan: m.plan, rum: m.rum, mitt: V(m.pos[0], G[m.plan] + 1.2, m.pos[1]), pos: { x: m.pos[0], z: m.pos[1] }, blick: V(m.blick[0], G[m.plan] + m.blick[1], m.blick[2]) }));
  const lampor = {
    glod: MAT.lampa, skarmar: MAT.skarm, punkter: LJ,
    tand(t = 1) { MAT.lampa.emissiveIntensity = 0.6 + 1.9 * t; MAT.skarm.emissiveIntensity = 0.55 * t; satKvall(t); },
  };
  const ut = { grupp, vaningar, vyer, rum, lampor, yttak, nav: null, klar: null, fardig: false,
    // fylls i när bygget är klart (lagaIA); tills dess gör de ingenting
    interaktiva: [], traffbara: [], ljus: new T.Group(), peka: () => null, hovra() {}, vaxla: () => false, uppdatera: () => false };
  if (!idle && PAGAR) throw new Error('radhus-inne: ett bygge på tomgång pågår redan');
  const steg = byggSteg(ut, LJ);
  if (!idle) { while (!steg.next().done); ut.klar = Promise.resolve(ut); return ut; }
  ut.klar = korIdle(steg).then(() => ut);
  return ut;
}
// takterrassens och gatuterrassens möbler skiljer sig mellan husen: när visaren flyttar inredningen till ett annat hus
// byts gånghindren på plan 2 till det husets (samma lista som ytterskalet ritar efter)
function terrassHinder(ut) {
  let hus = -1; const forr = ut.uppdatera;
  const satt = () => {
    const k = Math.min(MOBLERING.length - 1, Math.max(0, Math.round(ut.grupp.position.x / B))); if (k === hus) return; hus = k;
    const p = ut.nav.plan[2], m = MOBLERING[k];
    p.lador = [...p.lador.filter(l => !l.terrass), ...[...m.tak, ...m.gata].map(golvruta).filter(Boolean).map(l => ({ ...l, terrass: true }))];
    ut.nav.andrat(2);
  };
  satt(); ut.uppdatera = (...a) => { satt(); return forr(...a); };
}
function* byggSteg(ut, LJ) {
  // en byggnad i taget (modulens tillstånd delas)
  while (PAGAR) yield;
  PAGAR = ut;
  try {
    const t0 = performance.now();
    ACC = [new Map(), new Map(), new Map(), new Map()];
    BAS = new T.Matrix4(); TON = null; VN = 0; INRE = SKAP = -1;
    VAGGAR = [[], [], []]; LJUSP = LJ; HINDER = [[], [], []]; VSEG = [[], [], []];
    IA = { delar: [], lampor: new Map(), tv: [], vatten: [], proxy: [] };
    yield* kakelKorn(MAT.kakel.map);
    yield* entreplan(); yield* ovrePlan(); yield* takvaning();
    if (FRI) fristaende();
    const ao = lagaAO();
    const stat = { trianglar: 0, anrop: 0 };
    const K = { per: new Map(), vakt: klumpVakt(T, ut.grupp) };
    for (let v = 0; v < 4; v++) { yield* bygg(ACC[v], ao, K, v, v < 3 ? ut.vaningar[v].grupp : ut.yttak); yield; }
    yield* byggIA(ut, ao, stat, K);
    for (const k of K.vakt.klumpar) { yield* k.byggSteg(); stat.trianglar += k.alla.length / 3; yield; }
    IA.delar.forEach(d => { d.bitar = d.bitar.map(([k, n]) => k.bit(n)); if (d.skap >= 0) { d.syskon = IA.delar.filter(q => q.skap === d.skap); d.inre = K.vakt.klumpar.map(k => k.bit('inre' + d.skap)).filter(Boolean); } });
    IA.delar.forEach(d => vila(d, true));
    ut.nav = lagaNav();
    ut.klumpar = K.vakt; K.vakt.urval = rumUrval(ut);
    lagaIA(ut, IA);
    terrassHinder(ut);
    ut.grupp.traverse(o => { if (o.isMesh) stat.anrop++; });
    stat.trianglar = Math.round(stat.trianglar); stat.hinder = ut.nav.plan.map(p => p.lador.length); stat.byggtid = Math.round(performance.now() - t0);
    ut.grupp.userData.statistik = stat;
    ut.fardig = true;
  } finally {
    ACC = null; VAGGAR = null; HINDER = null; VSEG = null; PAGAR = null; IA = null; LAMPA = null;
  }
}
// kör en generator i korta bitar på tomgång (inga långa uppgifter över ~15 ms)
function korIdle(gen) {
  return new Promise((ok, fel) => {
    const ric = typeof requestIdleCallback === 'function' ? (f) => requestIdleCallback(f, { timeout: 120 }) : (f) => setTimeout(() => f(null), 1);
    const steg = (d) => {
      const t0 = performance.now(), ram = Math.max(5, Math.min(12, d && !d.didTimeout ? d.timeRemaining() : 8));
      try {
        while (performance.now() - t0 < ram) {
          const t1 = performance.now(), r = gen.next(), dt = performance.now() - t1;
          if (dt > 12) PROF.push({ ms: Math.round(dt), vn: VN, n: PROF.n });
          PROF.n = (PROF.n || 0) + 1;
          if (r.done) { ok(); return; }
        }
      } catch (e) { fel(e); return; }
      ric(steg);
    };
    ric(steg);
  });
}
