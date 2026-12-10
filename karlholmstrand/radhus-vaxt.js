/* radhus-vaxt.js – träd, buskar, häckar, gräs och blommor kring Terasshusen (Karlholm Strand), lugnt och verklighetstroget.

   GENERERAD FIL: byggs av scratchpad-verktyget vaxt/bygg.mjs. Trädens och buskarnas kod är kopior ur Bygg online
   (idealhus/husritare-miljo.js: barktextur, lövatlas med fotograferade gran- och tallkvistar, förgrenade träd med
   lövkort – björk, tall, gran, ek och lönn – samt impostorbakningen från 8 håll). Kopiorna står i en markerad del
   nedan; placeringen kring raden, materialen och byggkön är skrivna för den här sajten.

   API:
     import { byggVaxt } from './radhus-vaxt.js';
     const vaxt = byggVaxt(THREE, { renderer, scen, kamera, radhus, karta });
     scene.add(vaxt.grupp);     // tom först: fylls stegvis i lediga stunder (bitar om ~6 ms), närmast först
     vaxt.uppdatera(tSek)       // varje bildruta: tiden i sekunder (vinden i hörnskuggaren; inget räknas per träd i JS)
     vaxt.natt(sken)            // 0 = dag … 1 = natt
     vaxt.klar                  // Promise: allt utplacerat, kompilerat (compileAsync) och texturerna uppladdade
     vaxt.framsteg              // 0..1
     vaxt.kredit                // krediteringstexter
   Valfritt: radhus = byggRadhusUte(...) (nivåerna), karta = { modell, vattenBild } (annars hämtas foto/karta-modell.json
   och foto/karta-vatten.png), markY = kartmarkens höjd (standard: kajen − 0,05 som radhus-miljo).

   NIVÅER: träd inom ~50 m från radens mitt är fulla 3D-träd (bark + lövkort, ~1,5–6 k trianglar), 50–120 m glesade
   3D-träd (40–65 % av korten, större), 120 m och bort impostorkort bakade ur samma träd (8 vinklar, ett
   ritanrop); bortom ~300 m tonas korten mjukt mot kartans kronfärg (tradFarg) och blir mjukare, som kartan.
   Granarna inom 90 m från udden (det lilla huset ytterst, radhus-miljos kafé) är alltid 3D (granUArtG: grenvåningar
   med hängande barrklumpar), även bortom 120 m: kameran åker dit och impostorkorten lästes som platta kartonger.
   Placeringen följer kartans träd (foto/karta-modell.json trad, kartans plats för raden), glesad nära raden till
   ~45–55 % i naturliga klungor; inga träd framför radens vattensida, på kajen, i vattnet eller i drönarvyns blick.
   Ritanrop: bark, löv, impostorer + 7 instansade växtnät (buskar, gräs, blommor) = 10.

   LICENSER (kopierade filer):
     tex/grankvist.webp, tex/tallkvist.webp   Poly Haven fir_tree_01 / pine_tree_01 (kvistar), CC0
     3d/ph/ph-shrub_02/03/04.glb               Poly Haven shrub_02, shrub_03, shrub_04, CC0
     tex/vaxt-lovfoto.webp, tex/vaxt-barkfoto.webp  ambientCG LeafSet016, LeafSet027, Bark012, Bark011 (CC0), byggda med
                                               verktyg/vaxt/foto.py (eklöv och omfärgade lönnlöv som kvistar; grånad bark)
     3d/ph/ph-grass_medium_01-lod.glb, ph-celandine_01-lod.glb, ph-periwinkle_plant-lod.glb (redan i 3d/ph) Poly Haven, CC0
   Träden, barken och lövatlasen är procedurella (Bygg online). vaxt-paket.bin används inte (licensen tillåter inte
   att innehållet plockas ut; Poly Haven-gräset ersätter det).
   Koordinater: som radhus-ute.js (x längs raden 0 … 9·B, z = 0 gatufasaden, z = D vattenfasaden, y uppåt). */
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/addons/libs/meshopt_decoder.module.js';
import { B as BREDD, D as DJUP, ANTAL, PLAN, UTE } from './radhus-data.js';
import { tradFarg } from './karta-stil.js';

const BAS = new URL('./', import.meta.url).href;
const DIR3 = BAS + '3d/', TEXDIR = BAS + 'tex/', FOTO = BAS + 'foto/';

export const KREDIT_VAXT = [
  'Buskar, gräs och blommor: Poly Haven (CC0)',
  'Gran- och tallkvistar: Poly Haven fir_tree_01 / pine_tree_01 (CC0)',
  'Björkar nära: "Five Birch Trees Pack" av LOLIPOP (Fab, CC BY 4.0)',
  'Ek- och lönnlöv: ambientCG LeafSet016 och LeafSet027 (CC0, ambientcg.com)',
  'Ek- och lönnbark: ambientCG Bark012 och Bark011 (CC0, ambientcg.com)',
];

// ---- små hjälpare (ur husritare-miljo.js) ----
function slump(fro) {
  let a = fro >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mjuk = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function duk(n, m = n, las = false) { const c = document.createElement('canvas'); c.width = n; c.height = m; return [c, c.getContext('2d', las ? { willReadFrequently: true } : undefined)]; }
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const perp = n => Math.abs(n[1]) < 0.9 ? norm(cross(n, [0, 1, 0])) : norm(cross(n, [1, 0, 0]));
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hsl = (h, s, l, a = 1) => `hsla(${h | 0},${s | 0}%,${l | 0}%,${a})`;
const ETT = [1, 1, 1];
// platsbundet slumptal och mjukt värdebrus (klungor, arter)
const h2 = (i, j, k = 0) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function brus(x, z, skala, k) {
  const u = x / skala, v = z / skala, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h2(i, j, k), b = h2(i + 1, j, k), c = h2(i, j + 1, k), d = h2(i + 1, j + 1, k);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function byggVaxt(THREE, { renderer = null, scen = null, kamera = null, radhus = null, karta = null, markY = null } = {}) {
  const grupp = new THREE.Group(); grupp.name = 'radhus-vaxt';
  const spara = o => o;
  const MSAA = (() => { try { const a = renderer.getContext().getContextAttributes(); return !!(a && a.antialias); } catch (e) { return false; } })();
  const ANISO = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const VU = {
    uTid: { value: 0 }, uVind: { value: new THREE.Vector2(0.94, 0.33).multiplyScalar(0.7) },
    uSSS: { value: new THREE.Color(0.12, 0.15, 0.07) }, uNatt: { value: 0 }, uSol: { value: new THREE.Vector3(-0.4, 0.6, 0.7).normalize() },
  };
  const LJUS = { value: new THREE.Color(0.05, 0.055, 0.05) }, LJUS_DAG = LJUS.value.clone(), LJUS_NATT = new THREE.Color(0.012, 0.016, 0.03);
  const STAT = { start: performance.now(), bitar: 0, maxBit: 0, over50: 0, langa: [], etikett: '', steg: {}, trad: {}, vaxter: {} };
  grupp.userData.stat = STAT;

  // ======== kopior ur Bygg online (idealhus/husritare-miljo.js) ========
  // ---- kopia: husritare-miljo.js rad 169–217 ----
  function textur(c, meter, farg = true) {
    const t = spara(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / meter, 1 / meter);
    if (farg) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = ANISO;
    return t;
  }
  // atlas (2 × 2 rutor) som DataTexture: genomskinliga texlar får rutans medelfärg, så att
  // mipnivåerna inte får mörka kanter. flipY = false: v = 0 är dukens överkant.
  function atlas(c, kol = 2, rad = 2, fore = null) {
    const n = c.width, m = c.height, d = c.getContext('2d').getImageData(0, 0, n, m).data, hx = n / kol, hy = m / rad;
    for (let k = 0; k < kol * rad; k++) {
      const x0 = (k % kol) * hx, y0 = Math.floor(k / kol) * hy; let R = 0, G = 0, B = 0, A = 0;
      for (let y = y0; y < y0 + hy; y += 2) for (let x = x0; x < x0 + hx; x += 2) { const i = (y * n + x) * 4; if (d[i + 3] > 160) { R += d[i]; G += d[i + 1]; B += d[i + 2]; A++; } }
      if (!A) continue; R /= A; G /= A; B /= A;
      for (let y = y0; y < y0 + hy; y++) for (let x = x0; x < x0 + hx; x++) { const i = (y * n + x) * 4; const al = d[i + 3]; if (al < 210) { const k = al < 40 ? 0 : (al - 40) / 170; d[i] = R + (d[i] - R) * k; d[i + 1] = G + (d[i + 1] - G) * k; d[i + 2] = B + (d[i + 2] - B) * k; } }
    }
    if (fore) { fore.image.data.set(new Uint8Array(d.buffer)); fore.needsUpdate = true; return fore; }   // ny bild i samma textur
    const t = spara(new THREE.DataTexture(new Uint8Array(d.buffer), n, m, THREE.RGBAFormat));
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = ANISO; t.needsUpdate = true;
    return t;
  }
  function ruta(g, k, fn) {
    g.save(); g.translate((k % 2) * 512, (k >> 1) * 512);
    g.beginPath(); g.rect(6, 6, 500, 500); g.clip();
    fn(); g.restore();
  }
  // ett blad: bas i (x, y), riktning ang, ena halvan ljusare/mörkare (bladet vrids mot ljuset)
  function blad(g, x, y, ang, len, bred, farg, halva, spets = 0.5, nerv = 0.3) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const k1 = len * (0.5 + spets * 0.25);
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.22, -bred, k1, -bred * 0.75, len, 0);
    g.bezierCurveTo(k1, bred * 0.75, len * 0.22, bred, 0, 0);
    g.fillStyle = farg; g.fill();
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.22, -bred, k1, -bred * 0.75, len, 0); g.closePath();
    g.fillStyle = halva; g.fill();
    if (nerv > 0) { g.strokeStyle = `rgba(225,235,180,${nerv})`; g.lineWidth = Math.max(0.6, bred * 0.1); g.beginPath(); g.moveTo(len * 0.04, 0); g.lineTo(len * 0.9, 0); g.stroke(); }
    g.restore();
  }
  const TX = {};
  // kvistfotona till lövatlasen (laddas en gång; klar = båda avkodade)
  const KVISTBILD = { klar: false, bilder: null, p: null };
  const kvistBilder = () => KVISTBILD.p || (KVISTBILD.p = Promise.all([TEXDIR + 'grankvist.webp', TEXDIR + 'tallkvist.webp'].map(u => {
    const b = new Image(); b.crossOrigin = 'anonymous'; b.src = u; return b.decode().then(() => b);
  })).then(B => { KVISTBILD.bilder = B; KVISTBILD.klar = true; return true; }, e => { console.warn('kvistbilder', e); return false; }));
  const tx = namn => TX[namn] || (TX[namn] = GEN[namn]());
  const FJ = {}, bakaAtlas = () => null;   // (lövatlasens ombakning när kvistfotona kommer sent: här väntar bygget på fotona i stället)
  const GEN = {
  // ---- kopia: husritare-miljo.js rad 377–516 ----
    bark() {
      const n = 512, [c, g] = duk(n), r = slump(41), W3 = n / 3;
      const vy = (y, h, fn) => { fn(y); if (y + h > n) fn(y - n); if (y < h) fn(y + n); };
      // björk
      g.fillStyle = '#ebe8e1'; g.fillRect(0, 0, W3, n);
      for (let i = 0; i < 700; i++) { const x = r() * W3, y = r() * n, h = 10 + r() * 50; g.fillStyle = r() > 0.5 ? 'rgba(120,112,104,.09)' : 'rgba(255,255,255,.35)'; vy(y, h, yy => g.fillRect(x, yy, 1 + r() * 2.5, h)); }
      for (let i = 0; i < 300; i++) { const x = r() * (W3 - 20), y = r() * n, w = 5 + r() * 24, h = 1.2 + r() * 2.4; g.fillStyle = `rgba(${26 + r() * 20 | 0},${22 + r() * 16 | 0},${20 + r() * 14 | 0},${0.55 + r() * 0.35})`; vy(y, h, yy => g.fillRect(x, yy, w, h)); }
      for (let i = 0; i < 16; i++) {
        const x = r() * W3, y = r() * n, rx = 8 + r() * 18, ry = 3 + r() * 6;
        vy(y, ry * 2, yy => { g.fillStyle = 'rgba(34,28,26,.6)'; g.beginPath(); g.ellipse(x, yy, rx, ry, (r() - 0.5) * 0.3, 0, 6.283); g.fill(); });
      }
      for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(40,34,30,.5)'; g.fillRect(r() * W3, r() * n, 1.2, 1.2); }
      // tall
      // (dov gråbrun med svagt rostorange plattor: de rena rostfärgerna här gav knallröda tallstammar i ridån)
      g.fillStyle = '#38302a'; g.fillRect(W3, 0, W3, n);
      for (let i = 0; i < 340; i++) {
        const x = W3 + r() * W3, y = r() * n, w = 16 + r() * 34, h = 12 + r() * 30, v = r();
        vy(y, h, yy => {
          g.fillStyle = `rgb(${112 + v * 40 | 0},${88 + v * 30 | 0},${70 + v * 22 | 0})`; g.beginPath(); g.ellipse(x, yy, w / 2, h / 2, (r() - 0.5) * 0.25, 0, 6.283); g.fill();
          g.fillStyle = 'rgba(255,220,180,.14)'; g.beginPath(); g.ellipse(x - w * 0.1, yy - h * 0.15, w * 0.32, h * 0.22, 0, 0, 6.283); g.fill();
        });
      }
      // gran / lövträd
      g.fillStyle = '#5b4d40'; g.fillRect(2 * W3, 0, n - 2 * W3, n);
      for (let i = 0; i < 2600; i++) {
        const x = 2 * W3 + r() * W3, y = r() * n, v = r();
        vy(y, 8, yy => { g.fillStyle = `rgba(${70 + v * 70 | 0},${60 + v * 56 | 0},${50 + v * 46 | 0},.55)`; g.beginPath(); g.ellipse(x, yy, 2 + r() * 5, 1.5 + r() * 4, 0, 0, 6.283); g.fill(); });
      }
      for (let i = 0; i < 60; i++) { const x = 2 * W3 + r() * W3, y = r() * n, h = 20 + r() * 70; g.fillStyle = 'rgba(30,24,20,.45)'; vy(y, h, yy => g.fillRect(x, yy, 1.5 + r() * 1.5, h)); }
      return textur(c, 1);
    },
    // lövatlas: 0 björkskott (hängande), 1 lövkluster, 2 granskott (bas uppe, spets nere), 3 tallruska
    *lovAtlasG() {
      const [c, g] = duk(1024, 1024, true), r = slump(501);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const halva = () => r() > 0.5 ? `rgba(255,255,215,${0.1 + r() * 0.1})` : `rgba(10,22,0,${0.1 + r() * 0.12})`;
      ruta(g, 0, () => {
        const blads = [];
        const kvist = (x0, y0, len, sway, tj, bladen) => {
          const P = [];
          for (let i = 0; i <= 20; i++) { const t = i / 20; P.push([x0 + sway * t * t + Math.sin(t * 3 + x0) * 5, y0 + len * t]); }
          g.strokeStyle = '#4d3b2e';
          for (let i = 0; i < 20; i++) { g.lineWidth = tj * (1 - i / 26); g.beginPath(); g.moveTo(P[i][0], P[i][1]); g.lineTo(P[i + 1][0], P[i + 1][1]); g.stroke(); }
          if (!bladen) return;
          let sida = 1;
          for (let d = 8 + r() * 6; d < len; d += 9 + r() * 6) {
            const t = d / len, i = Math.min(19, t * 20 | 0), p = P[i];
            sida = -sida;
            const l = 15 + r() * 10;
            blads.push([p[0], p[1], Math.PI / 2 + sida * (0.45 + r() * 0.6), l, l * 0.42]);
            if (r() < 0.06) kvist(p[0], p[1], 50 + r() * 70, sida * (30 + r() * 30), 1.2, true);
          }
        };
        for (let k = 0; k < 11; k++) kvist(30 + k * 41 + r() * 22, 6 + r() * 46, 330 + r() * 160, (r() - 0.5) * 110, 2.2, true);
        blads.sort(() => r() - 0.5).forEach(b => blad(g, b[0], b[1], b[2], b[3], b[4], hsl(70 + r() * 22, 38 + r() * 20, 26 + r() * 18), halva(), 0.85, 0.25));
      });
      yield; ruta(g, 1, () => {
        // lövklunga: kvistar som grenar sig från basen och löv i små grupper längs dem (glipor mellan grupperna och
        // en flikig kant, ingen rund skiva); inre löv mörka och blågröna, yttre ljusa och gulgröna i solen
        const r1 = slump(1501), K = [];
        const kvist = (x0, y0, a, l, tj, niva) => {
          const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l, xm = (x0 + x1) / 2 + Math.cos(a + 1.57) * l * 0.08, ym = (y0 + y1) / 2 + Math.sin(a + 1.57) * l * 0.08;
          g.strokeStyle = '#4a3b2c'; g.lineWidth = tj; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(xm, ym, x1, y1); g.stroke();
          for (let t = 0.3; t <= 1.001; t += 0.14) { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (Math.hypot(x - 256, y - 270) < 215) K.push([x, y, a, niva, t]); }   // inom rutan (ingen rak kant)
          if (niva < 2) for (let k = 0; k < 2 + (r1() * 2 | 0); k++) { const t = 0.35 + r1() * 0.5; kvist(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, a + (r1() < 0.5 ? -1 : 1) * (0.45 + r1() * 0.4), l * (0.4 + r1() * 0.15), tj * 0.6, niva + 1); }
        };
        for (let k = 0; k < 5; k++) kvist(256 + (r1() - 0.5) * 20, 470, -Math.PI / 2 + (k - 2) * 0.36 + (r1() - 0.5) * 0.2, 165 + r1() * 40, 5, 0);
        const L = [];
        K.forEach(([x, y, a, niva, t]) => {
          const n = niva === 2 ? 5 : 3;
          for (let i = 0; i < n; i++) {
            const la = a + (r1() - 0.5) * 2.4, l = 19 + r1() * 15, d = Math.min(1, Math.hypot(x - 256, y - 280) / 230);
            L.push([x + (r1() - 0.5) * 18, y + (r1() - 0.5) * 18, la, l, l * (0.46 + r1() * 0.12), d * 0.7 + t * 0.3 + (r1() - 0.5) * 0.3]);
          }
        });
        L.sort((p, q) => p[5] - q[5]);
        L.forEach(b => { const ut = Math.max(0, Math.min(1, b[5])); blad(g, b[0], b[1], b[2], b[3], b[4], hsl(100 - ut * 12 + r1() * 8, 26 + ut * 14 + r1() * 12, 18 + ut * 20 + r1() * 7), halva(), 0.55, 0.3); });
      });
      yield; if (!KVISTBILD.klar) ruta(g, 2, () => {
        const axel = t => [256 + Math.sin(t * 2.4) * 14, 10 + t * 492];
        const bredd = t => 205 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.92)), 0.6) * (1 - 0.45 * t);
        const hink = [[], [], [], [], [], []];
        const farg = ['#122720', '#183026', '#1f3a2e', '#274536', '#2d4c3a', '#34563f'];   // dämpade spetsar (inga ljusa kanter som läses som blad)
        const barr = (x, y, a, l, ny) => hink[ny ? 4 + (r() * 2 | 0) : (r() * 4 | 0)].push([x, y, x + Math.cos(a) * l, y + Math.sin(a) * l]);
        for (let t = 0.02; t < 0.97; t += 0.035) for (const s of [-1, 1]) {
          const [x0, y0] = axel(t + (s > 0 ? 0.017 : 0)), vinkel = Math.PI / 2 - s * 0.95, len = bredd(t) / Math.sin(0.95) * (0.8 + r() * 0.3);
          const dx = Math.cos(vinkel), dy = Math.sin(vinkel);
          g.strokeStyle = '#3a2c20'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + dx * len, y0 + dy * len); g.stroke();
          for (let d = 0; d < len; d += 2.6) {
            const x = x0 + dx * d, y = y0 + dy * d, ny = d > len * 0.72, l = 6 + r() * 5;
            barr(x, y, vinkel + 0.95 + r() * 0.3, l, ny); barr(x, y, vinkel - 0.95 - r() * 0.3, l, ny);
          }
        }
        for (let t = 0; t < 1; t += 0.006) { const [x, y] = axel(t); barr(x, y, Math.PI / 2 + 0.8, 8, false); barr(x, y, Math.PI / 2 - 0.8, 8, false); }
        g.lineWidth = 1.7;
        hink.forEach((h, i) => { g.strokeStyle = farg[i]; g.beginPath(); h.forEach(s => { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }); g.stroke(); });
      });
      yield; if (!KVISTBILD.klar) ruta(g, 3, () => {
        g.strokeStyle = '#5a3e2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 500); g.quadraticCurveTo(240, 330, 262, 150); g.stroke();
        const farg = ['#33463a', '#3e5343', '#4a5f4b', '#586d55', '#687c61'];
        const tofsar = [];
        for (let i = 0; i < 12; i++) { const a = r() * 6.283, d = 175 * Math.sqrt(r()); tofsar.push([256 + Math.cos(a) * d, 250 + Math.sin(a) * d * 0.9, r()]); }
        tofsar.sort((a, b) => a[2] - b[2]).forEach(([x, y, v]) => {
          g.strokeStyle = '#5a3e2a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(256, 330); g.lineTo(x, y); g.stroke();
          const bas = Math.atan2(y - 300, x - 256), hink = [[], [], [], [], []];
          for (let k = 0; k < 80; k++) {
            const a = bas + (r() - 0.5) * 3.2, l = 34 + r() * 36, b = (r() - 0.5) * 12;
            hink[Math.min(4, (v * 2 + r() * 3) | 0)].push([x, y, x + Math.cos(a) * l * 0.5 - Math.sin(a) * b, y + Math.sin(a) * l * 0.5 + Math.cos(a) * b, x + Math.cos(a) * l, y + Math.sin(a) * l]);
          }
          g.lineWidth = 1.6;
          hink.forEach((h, i) => { g.strokeStyle = farg[i]; g.beginPath(); h.forEach(s => { g.moveTo(s[0], s[1]); g.quadraticCurveTo(s[2], s[3], s[4], s[5]); }); g.stroke(); });
        });
      });
      // fotograferade kvistar (Poly Haven fir_tree_01 / pine_tree_01 twig, CC0; images/tex/grankvist.webp och tallkvist.webp):
      // granskottet och tallruskan ersätts av riktiga kvistar när bilderna finns. Finns de inte än byggs atlasen med de
      // ritade kvistarna, och när bilderna kommit ritas rutorna om, texturen byts och miljöernas impostorer bakas om.
      const fotoKvist = g => {
        const [gran, tall] = KVISTBILD.bilder;
        const rita = (k, bild, sx, sy, vand, f) => {
          // tonas på en egen duk (multiplicera, sedan alfan tillbaka ur fotot): fotots olivgröna toner mot atlasens
          const [o, og] = duk(512);
          og.drawImage(bild, sx, sy, 512, 512, 0, 0, 512, 512);
          og.globalCompositeOperation = 'multiply'; og.fillStyle = `rgb(${f.map(v => Math.round(v * 255)).join(',')})`; og.fillRect(0, 0, 512, 512);
          og.globalCompositeOperation = 'destination-in'; og.drawImage(bild, sx, sy, 512, 512, 0, 0, 512, 512);
          const ox = (k % 2) * 512, oy = (k >> 1) * 512;
          g.save(); g.clearRect(ox, oy, 512, 512); g.beginPath(); g.rect(ox + 6, oy + 6, 500, 500); g.clip();
          g.translate(ox, oy + (vand ? 512 : 0)); g.scale(1, vand ? -1 : 1); g.drawImage(o, 0, 0); g.restore();
        };
        rita(2, gran, 0, 512, true, [0.42, 0.72, 0.9]);   // granskott (mörkt blågrönt): rutan nere till vänster (gren med sidoskott), basen uppe
        rita(3, tall, 512, 0, false, [0.82, 1.0, 1.0]);   // tallruska: kransen (rutan uppe till höger), basen nere
      };
      if (KVISTBILD.klar) { yield; fotoKvist(g); yield; return yield* atlasG(c); }
      const t = atlas(c);
      kvistBilder().then(ok => {
        if (!ok || TX.lovAtlas !== t) return;
        const [c2, g2] = duk(1024, 1024, true); g2.drawImage(c, 0, 0); fotoKvist(g2); atlas(c2, 2, 2, t);   // ny duk (en läsning per duk)
        for (const k in FJ) { const A = FJ[k] && FJ[k].atlas; if (A && A.arter) bakaAtlas(A.arter, A); }
      });
      return t;
    },
  };
  // ---- kopia: husritare-miljo.js rad 1325–1453 ----
  const del = () => ({ P: [], N: [], U: [], F: [], W: [], S: [], I: [] });
  function hp(D, x, y, z, nx, ny, nz, u, v, f, w = 0, s = 0) {
    D.P.push(x, y, z); D.N.push(nx, ny, nz); D.U.push(u, v); D.F.push(f[0], f[1], f[2]); D.W.push(w); D.S.push(s);
    return D.P.length / 3 - 1;
  }
  // barkremsor i atlasen (u)
  const UB = [0.012, 0.32], UT = [0.346, 0.654], UG = [0.68, 0.988];
  // rör längs en polylinje [[x, y, z, radie], ...] med parallellförflyttade ringar
  function ror(D, pts, sid, uv, vLang, farg, s = 0) {
    const bas = D.P.length / 3, i0 = D.I.length; let len = 0, b1 = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
      const t = norm([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      if (!b1) b1 = perp(t); else { const d = dot(b1, t); b1 = norm([b1[0] - t[0] * d, b1[1] - t[1] * d, b1[2] - t[2] * d]); }
      const b2 = cross(t, b1);
      if (i) len += Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
      const f = farg(p[1], i / (pts.length - 1));
      for (let j = 0; j <= sid; j++) {
        const a = j / sid * 6.283, ca = Math.cos(a), sa = Math.sin(a);
        const nx = b1[0] * ca + b2[0] * sa, ny = b1[1] * ca + b2[1] * sa, nz = b1[2] * ca + b2[2] * sa;
        hp(D, p[0] + nx * p[3], p[1] + ny * p[3], p[2] + nz * p[3], nx, ny, nz, uv[0] + (uv[1] - uv[0]) * j / sid, len / vLang, f, 0, s);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sid; j++) {
      const a = bas + i * (sid + 1) + j, b = a + 1, c = a + sid + 1, d = c + 1;
      D.I.push(a, b, c, b, d, c);
    }
    (D.R || (D.R = [])).push([i0, D.I.length, sid]);
  }
  // kort (remsa): rader [{ p, h (halv bredd-vektor), v, f, w, s }], k = atlasruta, n = normal eller n(p)
  function kort(D, rader, k, n) {
    const col = k % 2, row = k >> 1, m = 0.007, U = u => col * 0.5 + m + u * (0.5 - 2 * m), V = v => row * 0.5 + m + v * (0.5 - 2 * m);
    const bas = D.P.length / 3;
    for (const R of rader) {
      const nn = typeof n === 'function' ? n(R.p) : n;
      for (const u of [0, 1]) {
        const sg = u ? 1 : -1;
        hp(D, R.p[0] + sg * R.h[0], R.p[1] + sg * R.h[1], R.p[2] + sg * R.h[2], nn[0], nn[1], nn[2], U(u), V(R.v), R.f, R.w || 0, R.s || 0);
      }
    }
    const P = D.P, N = D.N;
    for (let i = 0; i < rader.length - 1; i++) {
      const a = bas + i * 2, b = a + 1, c = a + 2, d = a + 3;
      const e1 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
      const e2 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
      if (dot(cross(e1, e2), [N[a * 3], N[a * 3 + 1], N[a * 3 + 2]]) >= 0) D.I.push(a, c, b, b, c, d); else D.I.push(a, b, c, b, d, c);
    }
  }
  // lövkluster: ett kort vinkelrätt mot n0 (vridet slumpvis), ibland ett korsat kort till
  function kluster(D, r, p, st, n0, kors, cell, fc, nf, sno = 0, w = 0.03) {
    const a = perp(n0), b = cross(n0, a), v = r() * 6.283, ca = Math.cos(v), sa = Math.sin(v);
    const ax = [a[0] * ca + b[0] * sa, a[1] * ca + b[1] * sa, a[2] * ca + b[2] * sa], bx = cross(n0, ax);
    const fb = [fc[0] * 0.78, fc[1] * 0.8, fc[2] * 0.78];   // kortets bas mörkare (djup i kronan)
    const plan = (u, q, s) => kort(D, [-0.5, 0.5].map(t => ({ p: [p[0] + q[0] * st * t, p[1] + q[1] * st * t, p[2] + q[2] * st * t], h: [u[0] * st / 2, u[1] * st / 2, u[2] * st / 2], v: t + 0.5, f: t < 0 ? fb : fc, w, s })), cell, nf);
    plan(ax, bx, sno);
    if (r() < kors) plan(n0, bx, sno * 0.35);
  }

  // Lövträd: 'lov' (lönn/ek), 'frukt' (äppelträd), 'mellan' (enklare), 'fjarr' (bara krona).
  // Stam som delar sig i grovgrenar och kvistar, lövkluster vid kvistarna, några inne i kronan.
  function lovVar(fro, typ) {
    const r = slump(fro), B = del(), Lv = del();
    const frukt = typ === 'frukt', fj = typ === 'fjarr', enkel = typ === 'mellan' || fj;
    const H = frukt ? 5 : 10, gaffel = H * (frukt ? 0.3 : 0.36), rs = frukt ? 0.12 : 0.27;
    const cc = [0, gaffel + (H - gaffel) * 0.5, 0], cR = frukt ? 2.3 : 3.6, cY = (H - gaffel) * 0.55;
    const nKr = p => norm([(p[0] - cc[0]) / cR * 0.8, (p[1] - cc[1]) / cY * 0.8 + 0.3, (p[2] - cc[2]) / cR * 0.8]);
    const ljus = p => 0.54 + 0.42 * Math.min(1.1, Math.hypot((p[0] - cc[0]) / cR, (p[1] - cc[1]) / cY, (p[2] - cc[2]) / cR)) + 0.1 * mjuk(cc[1], H, p[1]);
    // fler och mindre lövkluster (stora kort lästes som klumpar i kronan)
    const st0 = frukt ? 1.0 : enkel ? (fj ? 3.4 : 2.4) : 0.95;
    const klunga = (p, mork = 1) => {
      const n0 = norm([(p[0] - cc[0]) / cR + (r() - 0.5) * 0.9, (p[1] - cc[1]) / cY * 0.7 + 0.35 + (r() - 0.5) * 0.6, (p[2] - cc[2]) / cR + (r() - 0.5) * 0.9]);
      const f = ljus(p) * (0.88 + r() * 0.24) * mork;
      kluster(Lv, r, p, st0 * (0.8 + r() * 0.4), n0, enkel ? 1 : 0.5, 1, [f, f, f], nKr, 0, 0.03);
    };
    const spetsar = [];
    if (!fj) {
      const kx = (r() - 0.5) * 0.3, kz = (r() - 0.5) * 0.3;
      // rotbas: stammen vidgas mjukt mot marken (stod som en rak påle) och är mörkare, lite grönare nertill
      const rotbas = t => 1 + 0.85 * Math.pow(1 - Math.min(1, t / 0.22), 2.2);
      ror(B, [0, 0.06, 0.2, 0.45, 0.72, 1].map(t => [kx * Math.sin(t * 3), gaffel * 1.12 * t - (t ? 0 : 0.1), kz * Math.sin(t * 3), rs * (1 - 0.35 * t) * rotbas(t)]), frukt ? 6 : 7, UG, 1.3,
        y => { const k = mjuk(0, gaffel * 0.3, y); return [0.62 + 0.38 * k, 0.68 + 0.32 * k, 0.58 + 0.42 * k]; });
      const nL = (frukt ? 4 : 5) + (r() * 2 | 0);
      for (let k = 0; k < nL; k++) {
        const az = k / nL * 6.283 + r() * 0.8, el = (frukt ? 28 + r() * 18 : 42 + r() * 20) * Math.PI / 180, Lb = (frukt ? 2.1 : 3.7) * (0.75 + 0.4 * r());
        const s0 = [kx, gaffel * (0.85 + 0.3 * r()), kz], dir = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], sank = (frukt ? 0.3 : 0.15) * Lb;
        const lp = t => [s0[0] + dir[0] * Lb * t, s0[1] + dir[1] * Lb * t - sank * t * t, s0[2] + dir[2] * Lb * t];
        ror(B, [0, 0.33, 0.66, 1].map(t => [...lp(t), rs * 0.55 * (1 - 0.8 * t)]), enkel ? 4 : 5, UG, 1.3, () => ETT);
        spetsar.push(lp(1), lp(0.65));
        const nS = enkel ? 2 : 4;
        for (let j = 0; j < nS; j++) {
          const p0 = lp(0.35 + j * 0.6 / nS + r() * 0.08), a2 = az + (r() - 0.5) * 2, e2 = el * 0.6 + (r() - 0.3) * 0.7, L2 = Lb * (0.4 + 0.25 * r());
          const d2 = [Math.cos(a2) * Math.cos(e2), Math.sin(e2), Math.sin(a2) * Math.cos(e2)];
          const sp = t => [p0[0] + d2[0] * L2 * t, p0[1] + d2[1] * L2 * t - L2 * 0.12 * t * t, p0[2] + d2[2] * L2 * t];
          ror(B, [0, 0.5, 1].map(t => [...sp(t), rs * 0.2 * (1 - 0.8 * t)]), 3, UG, 1.3, () => ETT);
          spetsar.push(sp(1), sp(0.55));
        }
      }
      spetsar.forEach(p => {
        klunga(p);
        const extra = enkel ? 0 : (frukt ? 3 : 6) + (r() * 3 | 0), sp = frukt ? 0.9 : 1.9;
        for (let e = 0; e < extra; e++) klunga([p[0] + (r() - 0.5) * sp, p[1] + (r() - 0.35) * sp * 0.75, p[2] + (r() - 0.5) * sp]);
      });
      // inre kluster: mörkare (skugga inne i kronan)
      for (let i = 0; i < (enkel ? 4 : frukt ? 22 : 34); i++) { const a = r() * 6.283, d = r() * 0.65; klunga([cc[0] + Math.cos(a) * cR * d, cc[1] + (r() - 0.5) * cY, cc[2] + Math.sin(a) * cR * d], 0.74); }
    } else {
      ror(B, [[0, -0.1, 0, rs], [0, gaffel * 1.6, 0, rs * 0.5]], 4, UG, 1.3, () => ETT);
      for (let i = 0; i < 12; i++) {
        const a = r() * 6.283, e = (r() * 1.4 - 0.35), d = 0.7 + 0.3 * r();
        klunga([cc[0] + Math.cos(a) * Math.cos(e) * cR * d, cc[1] + Math.sin(e) * cY * d, cc[2] + Math.sin(a) * Math.cos(e) * cR * d]);
      }
    }
    return { bark: B, lov: Lv, H, spetsar, cc, cR, cY };   // spetsar: grenarnas toppar (lövklungorna i villaområdet)
  }

  // Buske: några korta stjälkar och ett tätt skal av lövkort. Höjd ~1,1 m.
  function buskVar(fro) {
    const r = slump(fro), B = del(), Lv = del(), H = 1.1;
    for (let i = 0; i < 4; i++) { const a = r() * 6.283; ror(B, [[0, -0.05, 0, 0.03], [Math.cos(a) * 0.25, 0.4, Math.sin(a) * 0.25, 0.02], [Math.cos(a) * 0.45, 0.75, Math.sin(a) * 0.45, 0.01]], 3, UG, 1, () => ETT); }
    const nf = p => norm([p[0], p[1] - 0.2, p[2]]);
    // oregelbunden siluett: två–tre utskjutande partier och en sida som är lägre (ingen slät halvkula)
    const f1 = r() * 6.283, f2 = r() * 6.283;
    for (let i = 0; i < 32; i++) {
      const a = r() * 6.283, e = r() * 1.3, inne = i > 26;
      const d = (0.75 + 0.25 * r()) * (0.8 + 0.26 * Math.sin(a * 2 + f1) + 0.12 * Math.sin(a * 3 + f2)), dh = 0.86 + 0.2 * Math.sin(a + f2);
      const p = [Math.cos(a) * Math.cos(e) * 0.8 * (inne ? 0.4 : d), 0.15 + Math.sin(e) * 0.85 * (inne ? 0.5 : d * dh), Math.sin(a) * Math.cos(e) * 0.8 * (inne ? 0.4 : d)];
      const f = (0.5 + 0.47 * (p[1] / H)) * (inne ? 0.62 : 1) * (0.84 + r() * 0.3);
      kluster(Lv, r, p, 0.62 + r() * 0.3, norm([p[0] + (r() - 0.5) * 0.6, p[1] + 0.3, p[2] + (r() - 0.5) * 0.6]), 0.3, 1, [f, f, f], nf, 0, 0.02);
    }
    return { bark: B, lov: Lv, H };
  }
  // ---- kopia: husritare-miljo.js rad 1517–1532 ----
  const samling = () => ({ P: [], N: [], U: [], F: [], V: [], S: [], I: [] });
  // ford: lampans tändfördröjning, läggs på glödande delar (aSno ≥ 1)
  function lagg(Sm, D, x, y, z, s, ry, H, vk, tint = ETT, ford = 0) {
    const c = Math.cos(ry), sn = Math.sin(ry), bas = Sm.P.length / 3, n = D.P.length / 3;
    for (let i = 0; i < n; i++) {
      const lx = D.P[i * 3], ly = D.P[i * 3 + 1], lz = D.P[i * 3 + 2], nx = D.N[i * 3], nz = D.N[i * 3 + 2];
      Sm.P.push(x + (c * lx + sn * lz) * s, y + ly * s, z + (-sn * lx + c * lz) * s);
      Sm.N.push(c * nx + sn * nz, D.N[i * 3 + 1], -sn * nx + c * nz);
      Sm.U.push(D.U[i * 2], D.U[i * 2 + 1]);
      Sm.F.push(D.F[i * 3] * tint[0], D.F[i * 3 + 1] * tint[1], D.F[i * 3 + 2] * tint[2]);
      const hy = Math.max(0, ly / H);
      Sm.V.push(x, z, vk * H * s * hy * hy, D.W[i] * s);
      Sm.S.push(ford && D.S[i] > 0.5 ? D.S[i] + ford : D.S[i]);
    }
    for (const k of D.I) Sm.I.push(bas + k);
  }
  // ---- kopia: husritare-miljo.js rad 1542–1568 ----
  function vegMesh(namn, delar, material, kast, tar) {
    const L = (Array.isArray(delar) ? delar : [delar]).filter(d => d && d.I.length);
    if (!L.length) return null;
    let nv = 0, ni = 0;
    L.forEach(d => { nv += d.P.length / 3; ni += d.I.length; });
    const A = { P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), U: new Float32Array(nv * 2), F: new Float32Array(nv * 3), V: new Float32Array(nv * 4), S: new Float32Array(nv) };
    const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), K = { P: 3, N: 3, U: 2, F: 3, V: 4, S: 1 };
    let ov = 0, oi = 0;
    for (const d of L) {
      for (const k in K) A[k].set(d[k], ov * K[k]);
      for (let j = 0; j < d.I.length; j++) I[oi + j] = d.I[j] + ov;
      ov += d.P.length / 3; oi += d.I.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(A.P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(A.N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(A.U, 2));
    g.setAttribute('color', new THREE.BufferAttribute(A.F, 3));
    g.setAttribute('aVind', new THREE.BufferAttribute(A.V, 4));
    g.setAttribute('aSno', new THREE.BufferAttribute(A.S, 1));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.name = namn; m.castShadow = kast; m.receiveShadow = tar; m.matrixAutoUpdate = false; m.userData.egen = true;
    if (material.userData.djup) m.customDepthMaterial = material.userData.djup;
    return m;
  }
  // ---- kopia: husritare-miljo.js rad 2244–2385 ----
  const ARTER = {};
  const art = namn => ARTER[namn] || (ARTER[namn] = GENART[namn]());
  const sprej = (D, p, dir, h, ls, f0, f1, s, w, cell, nf) => kort(D, [
    { p, h, v: 0, f: f0, w: 0, s },
    { p: [p[0] + dir[0] * ls, p[1] + dir[1] * ls, p[2] + dir[2] * ls], h, v: 1, f: f1, w, s },
  ], cell, nf);
  // Gran: tät, mörk blågrön kon av hängande grenvåningar; varje gren bär barrskott på båda sidor
  function* granArtG(fro, sno) {
    const r = slump(fro), B = del(), Lv = del(), H = 18, R0 = 0.235 * H;
    const stam = t => [Math.sin(t * 5 + fro) * 0.06 * t, t * H, Math.cos(t * 4 + fro) * 0.05 * t];
    ror(B, [-0.012, 0.15, 0.35, 0.55, 0.75, 0.9, 1].map(t => [...stam(t), 0.27 * Math.pow(1 - Math.max(0, t), 1.1) + 0.012]), 7, UG, 1.4, y => y < 1.5 ? [0.5, 0.47, 0.44] : [0.26, 0.24, 0.22]);   // inne i kronan: mörk stam (ljus bark lyste igenom glipor som prickar)
    const nf = p => norm([p[0] / R0, 0.45 + 0.3 * (p[1] / H), p[2] / R0]);
    for (let t = 0.07; t < 0.985; t += 0.022 + r() * 0.008) {
      yield;
      const [sx0, y0, sz0] = stam(t), Rt = R0 * Math.pow(1 - t, 0.92) * (0.82 + 0.36 * r()) + 0.25, nb = t > 0.88 ? 4 : 5 + (r() * 3 | 0);
      for (let b = 0; b < nb; b++) {
        const az = (b + r() * 0.7) / nb * 6.283 + t * 9.1, ca = Math.cos(az), sa = Math.sin(az), L = Rt * (0.8 + 0.3 * r());
        const snoGren = sno && r() < 0.5;          // snön ligger i våningar: hela grenar, inte prickar överallt
        const P = u => [sx0 + ca * L * u, y0 - L * (0.2 + 0.08 * t) * Math.sin(u * Math.PI * 0.85) + L * 0.02 * u, sz0 + sa * L * u];
        ror(B, [0, 0.5, 1].map(u => [...P(u), (0.055 * (1 - t) + 0.012) * (1 - 0.75 * u)]), 3, UG, 1, () => [0.13, 0.115, 0.1]);   // grenar i skugga under barren: mörka, annars ljusa prickar genom gliporna
        const steg = 0.24 / Math.max(0.6, L);
        for (let u = 0.15; u <= 1.001; u += steg * (0.85 + 0.3 * r())) {
          const p = P(Math.min(1, u)), q = P(Math.min(1, u + 0.05)), dx = q[0] - p[0], dz = q[2] - p[2], dl = Math.hypot(dx, dz) || 1, ut = [dx / dl, dz / dl];
          // tre skott per nod: ett åt varje sida och ett som hänger rakt ner (gardiner under grenen)
          for (const sd of (u > 0.95 ? [0] : [-1, 1, 2])) {
            const vin = sd === 2 ? (r() - 0.5) * 0.6 : sd * (0.75 + r() * 0.35), cv = Math.cos(vin), sv = Math.sin(vin), ned = sd === 2 ? 0.25 : 1;
            const dir = norm([(ut[0] * cv - ut[1] * sv) * ned, -0.32 - r() * 0.25 + (sd ? 0 : 0.2) - (sd === 2 ? 0.9 : 0), (ut[0] * sv + ut[1] * cv) * ned]);
            const ls = (0.32 + 0.36 * (1 - u * 0.4)) * Math.min(1, 0.5 + L / 3) * (0.8 + 0.4 * r()) * (sd === 2 ? 0.8 : 1), bw = ls * 0.4;
            const roll = (r() - 0.5) * 1.3, hz = norm(cross(dir, [0, 1, 0])), hv = cross(hz, dir), cr = Math.cos(roll), sr = Math.sin(roll);
            const hn = [hz[0] * cr + hv[0] * sr, hz[1] * cr + hv[1] * sr, hz[2] * cr + hv[2] * sr], h = [hn[0] * bw, hn[1] * bw, hn[2] * bw];
            const q2 = Math.hypot(p[0], p[2]) / (Rt + 0.3), ao = (0.36 + 0.64 * mjuk(0.05, 0.95, q2)) * (0.8 + 0.3 * t) * (0.9 + 0.2 * r());
            // snö på hela skott som vänder ovansidan upp (sammanhängande fläckar), inte på hängande skott
            const s = snoGren && sd !== 2 && u > 0.25 && Math.abs(cross(hn, dir)[1]) > 0.5 && r() < 0.8 ? 0.85 : 0;
            sprej(Lv, p, dir, h, ls, [ao * 0.78, ao * 0.8, ao * 0.8], [ao * 1.05, ao * 1.05, ao * 1.05], s, 0.008, 2, nf);
          }
        }
      }
    }
    for (let k = 0; k < 4; k++) {                 // spetsig topp: korta skott rakt upp
      const a = k * 1.571 + r() * 0.4, h = [Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16], p = [stam(1)[0], H + 0.35, stam(1)[2]];
      sprej(Lv, p, [0, -1, 0], h, 1.1, [0.9, 0.9, 0.9], [0.8, 0.8, 0.8], sno ? 0.4 : 0, 0.01, 2, nf);
    }
    return { bark: B, lov: Lv, H };
  }
  // Tall: hög stam, gråbrun nertill och orangebrun upptill, platt oregelbunden krona av barrtofsar
  function tallArt(fro, sno) {
    const r = slump(fro), B = del(), Lv = del(), H = 20, R = 0.22 * H, cc = [0, 0.8 * H, 0];
    // krokig stam (skärgårdstall): två svängar, och kronan i flera oregelbundna våningar från halva höjden
    // (rotpunkten ligger vid t < 0: negativ bas i pow gav NaN och tallarna försvann)
    const stam = t => { const b = Math.pow(Math.max(0, t), 1.5); return [Math.sin(fro) * 1.5 * b + Math.sin(t * 8.3 + fro * 2) * 0.28 * t, t * H, Math.cos(fro * 1.3) * 1.1 * b + Math.cos(t * 7.1 + fro) * 0.22 * t]; };   // tydlig böj och ett par knyckar
    // barken: gråbrun skorpbark nertill, dov rostorange spegelbark upptill (förr ×1,3 i rött: knallröda stammar)
    const farg = y => { const t = y / H; return lerp3([0.6, 0.6, 0.6], [0.62, 0.6, 0.62], mjuk(0.35, 0.65, t)); };   // (barktexturens tallremsa är redan rödbrun: ingen extra röd ton)
    // avsmalning: bred rotfot, smalnar snabbt nertill och sedan jämnt upp mot toppen
    ror(B, [-0.01, 0.05, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 0.97].map(t => [...stam(t), 0.36 * Math.pow(1 - t, 1.25) * (1 + 0.5 * Math.pow(1 - Math.min(1, t / 0.08), 2)) + 0.025]), 7, UT, 1.6, farg);
    const nf = p => norm([(p[0] - cc[0]) / R, (p[1] - cc[1]) / (0.2 * H) * 0.5 + 0.55, (p[2] - cc[2]) / R]);
    // Kronan som i husritare-sjo.js (holmtallen): en sammanhängande, flack paraplymassa av överlappande barrklumpar
    // runt kronans mitt, korta grova grenar som slutar inne i klumparna – inga runda moln på långa kala grenar
    if (!sno) {
      const kb = 0.42, top = stam(0.97), CCm = stam(0.75), KRx = 0.21 * H, KRy = 0.21 * H;
      const nfK = p => norm([(p[0] - CCm[0]) / KRx, (p[1] - CCm[1]) / KRy * 0.8 + 0.35, (p[2] - CCm[2]) / KRx]);
      for (let k = 0, nk = 26; k < nk; k++) {
        const fi = k * 2.399 + r() * 0.7, uy = Math.max(-0.55, Math.min(0.9, -0.5 + 1.4 * (k + r()) / nk)), rh = Math.sqrt(1 - uy * uy), rad = 0.4 + r() * 0.6;
        const c = [CCm[0] + Math.cos(fi) * rh * rad * KRx, CCm[1] + uy * rad * KRy, CCm[2] + Math.sin(fi) * rh * rad * KRx], st = KRx * (0.3 + r() * 0.12);
        const t = Math.max(kb, Math.min(0.96, (c[1] - st * 0.6) / H)), bp = stam(t), e = lerp3(bp, c, 0.72);
        ror(B, [[...bp, 0.12 * (1.1 - t)], [...e, 0.03]], 4, UT, 1, y => farg(y).map(v => v * 0.45));
        // klumpen: 12 korsade kort i blandade riktningar; mörk inuti och undertill, ljus ytterst och i toppen
        for (let q = 0; q < 12; q++) {
          const a = r() * 6.283, cy = r() * 1.7 - 0.75, rr = 0.35 + 0.65 * Math.sqrt(r()), ch = Math.sqrt(Math.max(0, 1 - cy * cy));
          const p = [c[0] + Math.cos(a) * ch * rr * st, c[1] + cy * rr * st * 0.6, c[2] + Math.sin(a) * ch * rr * st];
          const ut = Math.hypot((p[0] - CCm[0]) / KRx, (p[1] - CCm[1]) / KRy, (p[2] - CCm[2]) / KRx), ao = (0.32 + 0.68 * mjuk(0.2, 1, ut)) * (0.6 + 0.4 * mjuk(-0.8, 0.8, (p[1] - c[1]) / st)) * (0.9 + 0.2 * r());
          const n0 = norm([Math.cos(a) * 0.6 + (r() - 0.5) * 0.8, 0.5 + cy * 0.4 + r() * 0.4, Math.sin(a) * 0.6 + (r() - 0.5) * 0.8]);
          kluster(Lv, r, p, st * (0.5 + 0.3 * r()), n0, 0.7, 3, [ao * 0.9, ao, ao * 0.95], nfK, 0, 0.012);
        }
      }
      return { bark: B, lov: Lv, H };
    }
    const klump = (p, st) => {
      const q = Math.hypot(p[0], p[2]) / R, ao = (0.45 + 0.55 * mjuk(0.1, 1, q)) * (0.8 + 0.25 * mjuk(0.6 * H, H, p[1])) * (0.9 + 0.2 * r());
      // tofsarna i volym: varje klump får både liggande och stående korsade kort (k ≥ 4: stående, normal nästan vågrät),
      // så att kronan aldrig visar tunna skivor från sidan (syntes i impostorbilderna som utklippta platta kort)
      for (let k = 0; k < 6; k++) {
        const pk = [p[0] + (r() - 0.5) * st * 0.75, p[1] + (r() - 0.5) * st * 0.3, p[2] + (r() - 0.5) * st * 0.75];
        const nk0 = k < 4 ? norm([(r() - 0.5) * 1.8, 0.7, (r() - 0.5) * 1.8]) : norm([Math.cos(k * 1.9 + r()), 0.15, Math.sin(k * 1.9 + r())]);
        kluster(Lv, r, pk, st * (0.75 + 0.4 * r()), nk0, 1, 3, [ao, ao, ao], nf, sno && r() < 0.6 ? 0.85 : 0, 0.012);
      }
    };
    const nG = 15 + (r() * 5 | 0);
    for (let g = 0; g < nG; g++) {
      const t = 0.48 + 0.48 * (g + r() * 0.8) / nG, s0 = stam(t), az = g * 2.4 + r() * 1.2, el = 0.12 + r() * 0.45, L = (1.4 + 3.8 * (1 - (t - 0.48) / 0.48)) * (0.65 + 0.6 * r());
      const d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
      const P = u => [s0[0] + d[0] * L * u, s0[1] + d[1] * L * u - 0.15 * L * u * u, s0[2] + d[2] * L * u];
      ror(B, [0, 0.5, 1].map(u => [...P(u), 0.09 * (1 - 0.7 * u) * (1.2 - t) + 0.01]), 4, UT, 1, y => farg(y).map(v => v * 0.5));
      klump(P(1), 2.0);
      const nk = 2 + (r() * 3 | 0);
      for (let k = 0; k < nk; k++) {
        const p = P(0.45 + r() * 0.5), a2 = az + (r() - 0.5) * 2.2, L2 = 0.6 + r() * 1.4;
        const p2 = [p[0] + Math.cos(a2) * L2, p[1] + 0.2 + r() * 0.6, p[2] + Math.sin(a2) * L2];
        ror(B, [[...p, 0.04], [...p2, 0.015]], 3, UT, 1, y => farg(y).map(v => v * 0.4));
        klump(p2, 1.4);
      }
    }
    klump(stam(0.98), 1.5);
    return { bark: B, lov: Lv, H };
  }
  // Björk: vit näver med lenticeller (barktexturen) och mörk sprickig bas, 2–3 ledare, grenar som
  // bågnar nedåt med hängande fina kvistar; luftig gulgrön krona. kal = vinter: samma kvistar som ett
  // lila-brunt kvistdis.
  function bjorkArt(fro, kal) {
    const r = slump(fro), B = del(), Lv = del(), H = 15, lut = (r() - 0.5) * 0.6, yF = H * (0.33 + r() * 0.07);
    const cc = [lut, 0.66 * H, 0], R = 0.27 * H, Ry = 0.32 * H;
    const stamF = y => { const k = mjuk(0.5, 2.6, y); return [0.32 + 0.68 * k, 0.29 + 0.68 * k, 0.28 + 0.66 * k]; };
    const nf = p => norm([(p[0] - cc[0]) / R, (p[1] - cc[1]) / Ry * 0.7 + 0.3, (p[2] - cc[2]) / R]);
    ror(B, [-0.02, 0.25, 0.5, 0.75, 1].map(t => [lut * t * t, t * yF, 0, 0.2 - 0.09 * t]), 7, UB, 1.2, stamF);
    const ledare = [], nL = 2 + (r() < 0.45 ? 1 : 0);
    for (let k = 0; k < nL; k++) {
      const e = [lut * 1.3 + (k - (nL - 1) / 2) * 1.2 + (r() - 0.5) * 0.6, H * (0.9 + r() * 0.1), (r() - 0.5) * 1.2];
      const pts = [0, 0.25, 0.5, 0.75, 1].map(t => [lut + (e[0] - lut) * t + Math.sin(t * 3 + k) * 0.25, yF + (e[1] - yF) * t, e[2] * t, (0.1 - k * 0.015) * (1 - 0.75 * t) + 0.012]);
      ror(B, pts, 5, UB, 1.2, stamF); ledare.push(pts);
    }
    const tint = kal ? [0.5, 0.37, 0.39] : [0.92, 0.97, 0.82];
    const kvist = (p, ut, u) => {
      // smala, hängande skott (breda kort lästes som ljusgröna block nära kameran)
      const hl = (0.8 + r() * 1.3) * (0.6 + 0.5 * u), bw = 0.23 + r() * 0.14, q = Math.hypot((p[0] - cc[0]) / R, (p[1] - cc[1]) / Ry, (p[2] - cc[2]) / R);
      const ao = (0.4 + 0.6 * mjuk(0.15, 1, q)) * (0.85 + 0.3 * r()), sv = [(r() - 0.5) * 0.3 + ut[0] * 0.2, -hl, (r() - 0.5) * 0.3 + ut[2] * 0.2];
      const dl = Math.hypot(...sv), dir = [sv[0] / dl, sv[1] / dl, sv[2] / dl];
      for (const vr of [0, 1.571]) {
        const a = Math.atan2(ut[2], ut[0]) + 1.571 + vr + (r() - 0.5) * 0.5, h = [Math.cos(a) * bw, 0, Math.sin(a) * bw];
        const f0 = [tint[0] * ao * 0.8, tint[1] * ao * 0.8, tint[2] * ao * 0.8], f1 = [tint[0] * ao, tint[1] * ao, tint[2] * ao];
        sprej(Lv, p, dir, h, dl, f0, f1, kal ? 0.12 : 0, 0.03, 0, nf);
      }
    };
    const grenar = [];
    ledare.forEach(pts => { for (let i = 1; i < pts.length; i++) for (let k = 0; k < 6; k++) if (r() < 0.8) { const t = r(), a = pts[i - 1], b = pts[i]; grenar.push(lerp3(a, b, t)); } });
    for (let y = yF * 0.62; y < yF; y += 0.45) grenar.push([lut * (y / yF) ** 2, y, 0]);
    grenar.forEach(p0 => {
      const az = r() * 6.283, el = 0.7 + r() * 0.45, f = (p0[1] - yF) / (H - yF), L = (1.9 + r() * 2.5) * (1 - 0.45 * Math.max(0, f));
      const dh = [Math.cos(az), 0, Math.sin(az)];
      const P = u => [p0[0] + dh[0] * L * u * Math.cos(el) * 1.25, p0[1] + L * Math.sin(el) * u - L * 0.75 * u * u, p0[2] + dh[2] * L * u * Math.cos(el) * 1.25];
      ror(B, [0, 0.5, 1].map(u => [...P(u), 0.045 * (1 - 0.8 * u) + 0.006]), 3, UB, 1, () => [0.5, 0.45, 0.43]);
      for (let u = 0.25; u <= 1.001; u += 0.09 + r() * 0.05) kvist(P(Math.min(1, u)), dh, u);
    });
    return { bark: B, lov: Lv, H };
  }
  // ---- kopia: husritare-miljo.js rad 2400–2437 ----
  function bakMat(map, alfa, U) {
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, uMode: U.uMode, uSno: U.uSno },
      // förmultiplicerad alfa: kanter och mipnivåer blandas aldrig med bakgrundens färg eller normal
      // (det gav salt-och-peppar och ljusa kanter); vid samplingen delas med α
      side: THREE.DoubleSide, transparent: alfa, blending: alfa ? THREE.CustomBlending : THREE.NoBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 color;
        attribute float aSno;
        varying vec2 vUv; varying vec3 vN; varying vec3 vC; varying float vS; varying vec3 vP;
        void main() {
          vUv = uv; vC = color; vS = aSno; vN = normalize( normalMatrix * normal );
          vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vP = mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D map; uniform float uMode; uniform float uSno;
        varying vec2 vUv; varying vec3 vN; varying vec3 vC; varying float vS; varying vec3 vP;
        void main() {
          ${alfa ? `vec2 dd = fwidth( vUv ) * 1024.0;
          vec4 t = textureLod( map, vUv, clamp( log2( max( max( dd.x, dd.y ), 1e-4 ) ), 0.0, 3.0 ) );
          t.a *= 1.0 + max( log2( max( max( dd.x, dd.y ), 1e-4 ) ), 0.0 ) * 0.55;
          if ( t.a < 0.22 ) discard;
          float al = smoothstep( 0.22, 0.7, t.a );` : 'vec4 t = texture2D( map, vUv ); float al = 1.0;'}
          if ( uMode > 0.5 ) { gl_FragColor = vec4( ( normalize( vN ) * 0.5 + 0.5 ) * al, al ); return; }
          vec3 c = t.rgb * vC;
          if ( uSno > 0.0 && vS > 0.0 ) {
            vec3 fn = normalize( cross( dFdx( vP ), dFdy( vP ) ) );
            vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
            // snö bara på tydliga ovansidor, i fläckar (grov brusruta per kort), undersidorna förblir mörka
            float nz = fract( sin( dot( floor( vUv * 16.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
            // hela kortets synliga ovansida blir vit (en fläck per skott); undersidan förblir grön
            float sn = uSno * step( 0.5, vS ) * smoothstep( -0.05, 0.3, dot( fn, up ) );
            c = mix( c, vec3( 0.86, 0.9, 0.95 ) * ( 0.9 + 0.1 * nz ), sn );
          }
          gl_FragColor = vec4( c * al, al );
        }`,
    });
  }
  // atlasen: 8 vinklar × en rad per art (FW × FH per bild)
  const FW = 192, FH = 384, IMP_B = 8 * FW; let IMP_H = FH;
  // ---- kopia: husritare-miljo.js rad 2442–2519 ----
  function* bakaAtlasG(arter, mal = null) {
    const t0 = performance.now();
    // Varje bild bakas i dubbel upplösning till en liten ruta (med djupbuffert) och krymps sedan in i
    // atlasen med linjärt filter = 2 × 2 kantutjämning. Förr bakades rakt i atlasen utan utjämning:
    // barrkortens trappstegskanter förstorades till pixliga, randiga granar nära kameran.
    const SS = 2;
    const ny = srgb => {
      const rt = new THREE.WebGLRenderTarget(FW * SS, FH * SS, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
      if (srgb) rt.texture.colorSpace = THREE.SRGBColorSpace;
      return rt;
    };
    // atlasen: utan djup, med mipnivåer (de räknas en gång när allt är inkopierat)
    const slutmal = srgb => {
      const ut = new THREE.WebGLRenderTarget(IMP_B, IMP_H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      if (srgb) ut.texture.colorSpace = THREE.SRGBColorSpace;
      ut.texture.anisotropy = ANISO;
      return ut;
    };
    const rtF = ny(true), rtN = ny(false), utF = mal ? mal.rtF : slutmal(true), utN = mal ? mal.rtN : slutmal(false), U = { uMode: { value: 0 }, uSno: { value: 0 } };
    const kopMat = new THREE.ShaderMaterial({
      uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D( t, vUv ); }',
    });
    const kopNat = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), kopMat); kopNat.frustumCulled = false;
    const kopScen = new THREE.Scene(); kopScen.add(kopNat);
    const scen = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
    const mB = bakMat(tx('bark'), false, U), mL = bakMat(tx('lovAtlas'), true, U), box = [], noll = new THREE.Color(0, 0, 0);
    let mBF = null, mLF = null;
    const fore = { rt: renderer.getRenderTarget(), c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), auto: renderer.autoClear };
    renderer.autoClear = false;
    // atlasmålen skapas och töms (med mipnivåer påslagna, så att de finns), sedan kopieras rutorna in en i taget
    [utF, utN].forEach(ut => { renderer.setRenderTarget(ut); renderer.setClearColor(noll, 0); renderer.clear(true, false, false); ut.texture.generateMipmaps = false; ut.scissorTest = true; });
    const lamna = () => { renderer.setRenderTarget(fore.rt); renderer.setClearColor(fore.c, fore.a); renderer.autoClear = fore.auto; };
    for (let rad = 0; rad < arter.length; rad++) {
      const namn = arter[rad];
      lamna(); yield; renderer.autoClear = false;
      const A = fotoVar(art(namn), namn), sb = samling(), sl = samling(), fo = !!A.foto;
      lagg(sb, A.bark, 0, 0, 0, 1, 0, A.H, 0); lagg(sl, A.lov, 0, 0, 0, 1, 0, A.H, 0);
      let wx = 0, top = 0;
      [sb, sl].forEach(S => { for (let i = 0; i < S.P.length; i += 3) { wx = Math.max(wx, Math.hypot(S.P[i], S.P[i + 2])); top = Math.max(top, S.P[i + 1]); } });
      const Wb = Math.max(2 * wx * 1.12, top * 1.12 / 2), Hb = 2 * Wb, y0 = -0.05 * top;
      box.push(new THREE.Vector4(Wb / top, Hb / top, y0 / top, 0));
      const nat = [vegMesh('b', sb, fo ? (mBF || (mBF = bakMat(FLOV.bark, false, U))) : mB, false, false), vegMesh('l', sl, fo ? (mLF || (mLF = bakMat(FLOV.lov, true, U))) : mL, false, false)].filter(Boolean);
      nat.forEach(m => scen.add(m));
      if (rad === 0 && renderer.compileAsync) { lamna(); yield renderer.compileAsync(scen, cam).catch(() => 0); renderer.autoClear = false; }
      cam.left = -Wb / 2; cam.right = Wb / 2; cam.bottom = y0; cam.top = y0 + Hb; cam.updateProjectionMatrix();
      U.uSno.value = namn === 'bjorkKal' ? 0.6 : /Sno$/.test(namn) ? 1 : 0;
      for (let k = 0; k < 8; k++) {
        if (k) { lamna(); yield; renderer.autoClear = false; }
        const a = k / 8 * Math.PI * 2;
        cam.position.set(Math.sin(a) * 80, 0, Math.cos(a) * 80); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
        for (const [rt, ut, mode] of [[rtF, utF, 0], [rtN, utN, 1]]) {
          U.uMode.value = mode;
          renderer.setRenderTarget(rt); renderer.setClearColor(noll, 0); renderer.clear(true, true, false);
          renderer.render(scen, cam);
          ut.viewport.set(k * FW, rad * FH, FW, FH); ut.scissor.set(k * FW, rad * FH, FW, FH);
          kopMat.uniforms.t.value = rt.texture;
          renderer.setRenderTarget(ut); renderer.render(kopScen, cam);
        }
      }
      nat.forEach(m => { scen.remove(m); m.geometry.dispose(); });
    }
    lamna(); yield; renderer.autoClear = false;
    // mipnivåerna räknas en gång: en tom ritning mot målet räcker (three räknar dem efter varje ritning
    // när generateMipmaps är på – under inkopieringen var det avstängt, annars 128 omräkningar)
    kopNat.visible = false;
    [utF, utN].forEach(ut => {
      ut.scissorTest = false; ut.viewport.set(0, 0, IMP_B, IMP_H); ut.scissor.set(0, 0, IMP_B, IMP_H); ut.texture.generateMipmaps = true;
      renderer.setRenderTarget(ut); renderer.render(kopScen, cam);
    });
    renderer.setRenderTarget(fore.rt); renderer.setClearColor(fore.c, fore.a); renderer.autoClear = fore.auto;
    rtF.dispose(); rtN.dispose(); kopNat.geometry.dispose(); kopMat.dispose();
    mB.dispose(); mL.dispose(); if (mBF) mBF.dispose(); if (mLF) mLF.dispose();
    const ms = Math.round(performance.now() - t0);
    if (mal) { mal.box.splice(0, mal.box.length, ...box); mal.ms = ms; return mal; }
    return { rtF: utF, rtN: utN, box, ms, arter };
  }

  // ======== slut på kopiorna ========

  const korG = g => { let st; while (!(st = g.next()).done); return st.value; };
  // atlas() som generator: en ruta per steg (samma kantblödning som Bygg onlines atlas)
  function* atlasG(c, kol = 2, rad = 2) {
    const n = c.width, m = c.height, d = c.getContext('2d').getImageData(0, 0, n, m).data, hx = n / kol, hy = m / rad;
    yield;
    for (let k = 0; k < kol * rad; k++) {
      const x0 = (k % kol) * hx, y0 = Math.floor(k / kol) * hy; let R = 0, G = 0, B = 0, A = 0;
      for (let y = y0; y < y0 + hy; y += 2) for (let x = x0; x < x0 + hx; x += 2) { const i = (y * n + x) * 4; if (d[i + 3] > 160) { R += d[i]; G += d[i + 1]; B += d[i + 2]; A++; } }
      if (!A) continue; R /= A; G /= A; B /= A;
      for (let y = y0; y < y0 + hy; y++) for (let x = x0; x < x0 + hx; x++) { const i = (y * n + x) * 4; const al = d[i + 3]; if (al < 210) { const q = al < 40 ? 0 : (al - 40) / 170; d[i] = R + (d[i] - R) * q; d[i + 1] = G + (d[i + 1] - G) * q; d[i + 2] = B + (d[i + 2] - B) * q; } }
      yield;
    }
    const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, m, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = ANISO; t.needsUpdate = true;
    return t;
  }

  // lövatlasen färdigbakad (tex/vaxt-lovatlas-rgb.png + -a.png, ritade med Bygg onlines kod och kvistfotona):
  // färg och alfa i var sin fil, så att kantblödningen i de genomskinliga texlarna finns kvar (ingen förmultiplicering)
  function* bakadAtlasG() {
    if (FORCE_RITA) return null;
    const v = '?v=1';
    // helst en RGBA-fil som ImageBitmap: avkodningen sker utanför huvudtråden och färgen under alfa 0 finns kvar
    if (typeof createImageBitmap === 'function') {
      const bm = yield fetch(TEXDIR + 'vaxt-lovatlas.png' + v).then(r => (r.ok ? r.blob() : Promise.reject(r.status)))
        .then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' })).catch(() => null);
      if (bm) {
        const t = new THREE.Texture(bm);
        t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO; t.needsUpdate = true;
        return t;
      }
    }
    let bilder = yield Promise.all([laddaBild(TEXDIR + 'vaxt-lovatlas-rgb.png' + v), laddaBild(TEXDIR + 'vaxt-lovatlas-a.png' + v)]).catch(() => null);
    if (!bilder) return null;
    const [rgb, alf] = bilder, n = rgb.width, m = rgb.height;
    const [c1, g1] = duk(n, m, true), [c2, g2] = duk(n, m, true);
    g1.drawImage(rgb, 0, 0); yield; g2.drawImage(alf, 0, 0); yield;
    const ut = new Uint8Array(n * m * 4);
    for (let y0 = 0; y0 < m; y0 += 64) {
      const a = g1.getImageData(0, y0, n, 64).data, b = g2.getImageData(0, y0, n, 64).data, o = y0 * n * 4;
      for (let i = 0; i < a.length; i += 4) { ut[o + i] = a[i]; ut[o + i + 1] = a[i + 1]; ut[o + i + 2] = a[i + 2]; ut[o + i + 3] = b[i]; }
      yield;
    }
    const t = new THREE.DataTexture(ut, n, m, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = ANISO; t.needsUpdate = true;
    return t;
  }
  // ---- fotolöv och fotobark för ek och lönn (tex/vaxt-lovfoto.webp, tex/vaxt-barkfoto.webp; ambientCG, CC0) ----
  // Lövatlasen: vänster halva ekkvist, höger halva lönnkvist (samma upplägg som Bygg onlines lövklunga i ruta 1, så
  // att bara kortens uv flyttas: u −0,5 för eken, v × 2). Barkatlasen: vänster ek, höger lönn (uv ur barkremsan UG).
  // Saknas filerna står träden kvar med de ritade löven och barken.
  const FLOV = { ok: false, lov: null, bark: null };   // (inte FOTO: det är kartmappen)
  const FOTOART = { ek: 0, lonn: 1 };
  const fotoTex = (fil, upprepa) => fetch(TEXDIR + fil + '?v=1').then(r => (r.ok ? r.blob() : Promise.reject(r.status)))
    .then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' }))
    .then(bm => {
      const t = new THREE.Texture(bm);
      t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      if (upprepa) t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true; return t;
    }).catch(e => { console.warn('radhus-vaxt: ' + fil, e); return null; });
  function* fotoG() {
    if (typeof createImageBitmap !== 'function') return;
    const [l, b] = yield Promise.all([fotoTex('vaxt-lovfoto.webp', false), fotoTex('vaxt-barkfoto.webp', true)]);
    if (l && b) Object.assign(FLOV, { ok: true, lov: l, bark: b });
  }
  const FOTOVAR = new Map();
  const fotoVar = (A, namn) => {
    if (!FLOV.ok || !(namn in FOTOART)) return A;
    let v = FOTOVAR.get(A); if (v) return v;
    const k = FOTOART[namn], L = A.lov, Bk = A.bark;
    const lu = L.U.slice(), bu = Bk.U.slice();
    for (let i = 0; i < lu.length; i += 2) { lu[i] = lu[i] - 0.5 + k * 0.5; lu[i + 1] = lu[i + 1] * 2; }
    for (let i = 0; i < bu.length; i += 2) bu[i] = k * 0.5 + 0.006 + (bu[i] - UG[0]) / (UG[1] - UG[0]) * 0.488;
    v = { bark: { ...Bk, U: bu }, lov: { ...L, U: lu }, H: A.H, foto: true };
    FOTOVAR.set(A, v); return v;
  };
  const FORCE_RITA = (() => { try { return /[?&]ritaatlas/.test(location.search); } catch (e) { return false; } })();

  // ---- arterna (svenska kustträd) ----
  const GENART = {
    bjork: () => bjorkArt(911, false), bjork2: () => bjorkArt(947, false),
    tall: () => tallArt(733, false), gran: () => korG(granUArtG(711)),
    ek: () => lovVar(121, 'lov'), lonn: () => lovVar(167, 'lov'),
    frukt: () => lovVar(193, 'frukt'),   // trädgårdsträd (äppel/plommon) på villatomterna
  };
  const ARTLISTA = ['bjork', 'bjork2', 'tall', 'gran', 'ek', 'lonn', 'frukt'];
  // korten långt bort (bortom ~115 m): tall och gran som täta koner (en hög tall med kronan bara i toppen
  // läses som en palm på långt håll); bakas bara till impostoratlasen
  GENART.tallF = () => korG(konG(art('tall'), { bas: 0.3, rk: 0.3, k: 1.55, fro: 31 }));
  GENART.granF = () => korG(konG(art('gran'), { bas: 0.05, rk: 0.29, k: 1.4, fro: 37 }));
  const IMPLISTA = [...ARTLISTA, 'tallF', 'granF'];
  const IMPART = a => (a === 'tall' || a === 'gran' ? a + 'F' : a);
  const KRONA = { bjork: 0.27, bjork2: 0.27, tall: 0.22, gran: 0.235, ek: 0.36, lonn: 0.36, frukt: 0.46 };   // kronans radie / höjd
  const HOJD = { bjork: [9.5, 16], bjork2: [9.5, 16], tall: [11, 16.5], gran: [10, 17], ek: [8.5, 14], lonn: [8.5, 13], frukt: [3.8, 6] };
  // (dämpade, naturliga gröna: ek och lönn var för mättade, granen nästan svart)
  const LOVTINT = { bjork: [1, 1, 0.97], bjork2: [0.97, 1, 0.94], tall: [1.04, 1.04, 1], gran: [1.28, 1.3, 1.16], ek: [0.96, 1.0, 0.88], lonn: [1.02, 1.05, 0.92], frukt: [0.94, 1.0, 0.84] };
  const BARKTINT = { ek: [0.52, 0.5, 0.48], lonn: [0.6, 0.59, 0.57], frukt: [0.56, 0.53, 0.5] };   // gråbrun, inte rödbrun
  const BARKTINT_F = { ek: [0.9, 0.9, 0.9], lonn: [0.68, 0.68, 0.68] };   // (fotobarken: färgen sitter i fotot)
  const LOVTINT_F = { ek: [1.04, 1.04, 1.0], lonn: [1.0, 1.03, 0.96] };   // (fotolöven: per art, i stället för LOVTINT)
  const VK = { bjork: 0.009, bjork2: 0.009, tall: 0.005, gran: 0.004, ek: 0.006, lonn: 0.007, frukt: 0.01, buske: 0.03, hack: 0.012 };

  // glesad variant (50–120 m): en andel f av lövkorten, förstorade så att kronan täcker lika mycket; bara grova rör i barken
  const GLES = {};
  // (låga andelar gav få, kraftigt förstorade kort: taggiga granar och palmlika björkar och tallar)
  const GLESF = { tall: 0.65, gran: 0.55, bjork: 0.65, bjork2: 0.65, ek: 0.4, lonn: 0.4, frukt: 0.5 };
  const gles = namn => GLES[namn] || (GLES[namn] = glesa(art(namn), GLESF[namn] || 0.3, 4242 + namn.length * 7));
  function glesa(A, f, fro) {
    const r = slump(fro), L = A.lov, Lu = del(), nk = L.P.length / 12;
    if (L.I.length !== nk * 6) return A;
    const k = Math.min(1.75, 1 / Math.sqrt(f));
    for (let c = 0; c < nk; c++) {
      if (r() > f) continue;
      const v0 = c * 4; let cx = 0, cy = 0, cz = 0;
      for (let q = 0; q < 4; q++) { cx += L.P[(v0 + q) * 3] / 4; cy += L.P[(v0 + q) * 3 + 1] / 4; cz += L.P[(v0 + q) * 3 + 2] / 4; }
      const bas = Lu.P.length / 3;
      for (let q = 0; q < 4; q++) {
        const i = v0 + q;
        hp(Lu, cx + (L.P[i * 3] - cx) * k, cy + (L.P[i * 3 + 1] - cy) * k, cz + (L.P[i * 3 + 2] - cz) * k, L.N[i * 3], L.N[i * 3 + 1], L.N[i * 3 + 2], L.U[i * 2], L.U[i * 2 + 1], [L.F[i * 3], L.F[i * 3 + 1], L.F[i * 3 + 2]], L.W[i], L.S[i]);
      }
      for (let j = 0; j < 6; j++) Lu.I.push(L.I[c * 6 + j] - v0 + bas);
    }
    const Bk = A.bark, Bu = del(), map = new Map();
    for (const [i0, i1, sid] of (Bk.R || [])) {
      if (sid < 5) continue;
      for (let j = i0; j < i1; j++) {
        const v = Bk.I[j]; let n = map.get(v);
        if (n === undefined) { n = hp(Bu, Bk.P[v * 3], Bk.P[v * 3 + 1], Bk.P[v * 3 + 2], Bk.N[v * 3], Bk.N[v * 3 + 1], Bk.N[v * 3 + 2], Bk.U[v * 2], Bk.U[v * 2 + 1], [Bk.F[v * 3], Bk.F[v * 3 + 1], Bk.F[v * 3 + 2]], Bk.W[v], Bk.S[v]); map.set(v, n); }
        Bu.I.push(n);
      }
    }
    return { bark: Bu.I.length ? Bu : A.bark, lov: Lu, H: A.H };
  }

  // kon: lövkorten flyttas in i en kon (kronbas bas·H, radie rk·H vid basen), förstoras k gånger och läggs två gånger
  // (andra gången vriden ~50°), så att siluetten blir sluten och tät
  function* konG(A, o) {
    const r = slump(o.fro), L = A.lov, U = del(), nk = L.P.length / 12, H = A.H;
    if (L.I.length !== nk * 6) return A;
    const C = new Float32Array(nk * 3); let y0 = 1e9, y1 = -1e9, dmax = 1e-3;
    for (let c = 0; c < nk; c++) {
      let cx = 0, cy = 0, cz = 0;
      for (let q = 0; q < 4; q++) { const i = (c * 4 + q) * 3; cx += L.P[i] / 4; cy += L.P[i + 1] / 4; cz += L.P[i + 2] / 4; }
      C[c * 3] = cx; C[c * 3 + 1] = cy; C[c * 3 + 2] = cz;
      y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); dmax = Math.max(dmax, Math.hypot(cx, cz));
    }
    let tt = performance.now();
    for (const vr of [0, 0.9]) {
      for (let c = 0; c < nk; c++) {
        if (!(c & 255) && performance.now() - tt > 5) { yield; tt = performance.now(); }
        const cx = C[c * 3], cy = C[c * 3 + 1], cz = C[c * 3 + 2];
        const t = Math.min(1, Math.max(0, (cy - y0) / Math.max(y1 - y0, 1e-3) + (vr ? (r() - 0.5) * 0.06 : 0)));
        const ny = H * (o.bas + t * (0.97 - o.bas)), kr = H * (o.rk * Math.pow(1 - t, 0.9) + 0.035);
        const dd = Math.hypot(cx, cz), rho = Math.pow(Math.min(1, dd / dmax * 1.2), 0.6);
        const a = Math.atan2(cz, cx) + vr + (vr ? (r() - 0.5) * 0.4 : 0), ca = Math.cos(vr), sa = Math.sin(vr);
        const nx0 = Math.cos(a) * rho * kr, nz0 = Math.sin(a) * rho * kr, bas = U.P.length / 3;
        for (let q = 0; q < 4; q++) {
          const i = c * 4 + q, ox = (L.P[i * 3] - cx) * o.k, oy = (L.P[i * 3 + 1] - cy) * o.k, oz = (L.P[i * 3 + 2] - cz) * o.k;
          const nx = L.N[i * 3], nz = L.N[i * 3 + 2];
          hp(U, nx0 + ox * ca - oz * sa, ny + oy, nz0 + ox * sa + oz * ca, nx * ca - nz * sa, L.N[i * 3 + 1], nx * sa + nz * ca, L.U[i * 2], L.U[i * 2 + 1], [L.F[i * 3], L.F[i * 3 + 1], L.F[i * 3 + 2]], L.W[i], L.S[i]);
        }
        for (let j = 0; j < 6; j++) U.I.push(L.I[c * 6 + j] - c * 4 + bas);
      }
    }
    return { bark: A.bark, lov: U, H };
  }

  // ---- granen i 3D (2026-12): grenvåningar (kransar) av hängande grenar med barrklumpar, ingen platt kon ----
  // Varje gren: ett mörkt rör som går ut, sjunker och lyfter spetsen lite (vanlig gran); längs den sitter klumpar
  // av tre kvistkort: två som ett tak åt sidorna (nedåtlutade) och en gardin som hänger rakt ner under grenen.
  // Självskuggning i hörnfärgen: mörkt vid stammen och under grenarna, ljusare ytterst och upptill (barrens
  // ytterskikt tar ljuset). Normalerna pekar ut från konen, så att ljuset läses som en rund kropp.
  // Bara fyrhörningskort (2 rader): konG och bakningen kan använda modellen som de andra arterna.
  function* granUArtG(fro) {
    const r = slump(fro), B = del(), Lv = del(), H = 18, R0 = 0.235 * H;
    const stam = t => [Math.sin(t * 5 + fro) * 0.05 * t, t * H, Math.cos(t * 4 + fro) * 0.04 * t];
    ror(B, [-0.012, 0.15, 0.35, 0.55, 0.75, 0.9, 1].map(t => [...stam(t), 0.26 * Math.pow(1 - Math.max(0, t), 1.1) + 0.012]), 7, UG, 1.4, y => y < 1.2 ? [0.46, 0.43, 0.4] : [0.2, 0.185, 0.17]);
    const nf = p => norm([p[0] / R0, 0.38 + 0.32 * (p[1] / H), p[2] / R0]);
    // färg: q = andel ut mot våningens kant (0 stammen … 1 ytterst), t = höjdandel, ned = undersida
    const ton = (q, t, ned) => { const a = (0.3 + 0.7 * mjuk(0.05, 1.0, q)) * (0.8 + 0.32 * t) * (1 - 0.3 * ned) * (0.92 + 0.16 * r()); return [a * 0.94, a, a * 1.0]; };
    let vaning = 0;
    for (let t = 0.05; t < 0.975; t += 0.036 + r() * 0.01, vaning++) {
      yield;
      const [sx0, y0, sz0] = stam(t), Rt = R0 * Math.pow(1 - t, 0.95) * (0.86 + 0.28 * r()) + 0.3;
      const nb = t > 0.86 ? 4 : t > 0.6 ? 6 : 7 + (r() < 0.5 ? 1 : 0), vrid = vaning * 2.39996;
      for (let b = 0; b < nb; b++) {
        const az = (b + (r() - 0.5) * 0.5) / nb * 6.283 + vrid, ca = Math.cos(az), sa = Math.sin(az), L = Rt * (0.82 + 0.3 * r());
        const sank = L * (0.2 + 0.12 * (1 - t)), lyft = L * 0.1;
        const P = u => [sx0 + ca * L * u, y0 + 0.08 * L * u - sank * Math.sin(u * Math.PI * 0.8) + lyft * u * u, sz0 + sa * L * u];
        ror(B, [0, 0.4, 0.8].map(u => [...P(u), (0.045 * (1 - t) + 0.01) * (1 - 0.8 * u)]), 3, UG, 1, () => [0.11, 0.1, 0.09]);   // (slutar innan spetsen: inga kala pinnar utanför barren)
        const skala = Math.min(1, 0.45 + L / 3.2);   // korta grenar upptill: mindre klumpar
        for (let u = 0.16; u <= 1.001; u += (0.17 + 0.05 * r()) / Math.max(0.7, L / 2.2)) {
          const uu = Math.min(1, u), p = P(uu), q = P(Math.min(1, uu + 0.05)), dx = q[0] - p[0], dz = q[2] - p[2], dl = Math.hypot(dx, dz) || 1, ut = [dx / dl, dz / dl];
          const qq = Math.hypot(p[0] - sx0, p[2] - sz0) / (Rt + 0.2);
          // taket: två skott åt sidorna, nedåtlutade (inre klumpar mindre och mörkare)
          for (const sd of [-1, 1]) {
            const vin = sd * (0.7 + r() * 0.45), cv = Math.cos(vin), sv = Math.sin(vin);
            const dir = norm([ut[0] * cv - ut[1] * sv, -0.38 - r() * 0.3, ut[0] * sv + ut[1] * cv]);
            const ls = (0.62 + 0.55 * qq) * skala * (0.85 + 0.3 * r()), bw = ls * 0.46;
            const roll = (r() - 0.5) * 0.9, hz = norm(cross(dir, [0, 1, 0])), hv = cross(hz, dir), cr = Math.cos(roll), sr = Math.sin(roll);
            const h = [(hz[0] * cr + hv[0] * sr) * bw, (hz[1] * cr + hv[1] * sr) * bw, (hz[2] * cr + hv[2] * sr) * bw];
            sprej(Lv, p, dir, h, ls, ton(qq * 0.8, t, 0.3), ton(Math.min(1.1, qq + 0.25), t, 0), 0, 0.008, 2, nf);
          }
          // ovansidan: ett skott som ligger på grenen, utåt och lite nedåt (täcker grenen och stammen uppifrån och från sidan)
          if (r() < 0.7) {
            const dir = norm([ut[0], -0.2 - r() * 0.2, ut[1]]), ls = (0.5 + 0.5 * qq) * skala * (0.85 + 0.3 * r()), bw = ls * 0.5;
            sprej(Lv, [p[0], p[1] + 0.04, p[2]], dir, [-ut[1] * bw, 0, ut[0] * bw], ls, ton(qq * 0.9, t, 0), ton(Math.min(1.1, qq + 0.3), t, 0), 0, 0.008, 2, nf);
          }
          // gardinen: hänger ner under grenen, bredden längs grenen (sidvy: lager av hängande skott)
          if (uu > 0.3 && r() < 0.85) {
            const hang = (0.45 + 0.55 * qq) * skala * (0.8 + 0.4 * r()), ut3 = [ut[0], 0, ut[1]], bw = hang * 0.48;
            const dir = norm([ut[0] * 0.18 + (r() - 0.5) * 0.2, -1, ut[1] * 0.18 + (r() - 0.5) * 0.2]);
            sprej(Lv, [p[0], p[1] + 0.05, p[2]], dir, [ut3[0] * bw, 0, ut3[2] * bw], hang, ton(qq * 0.85, t, 0.2), ton(qq * 0.9, t, 0.9), 0, 0.01, 2, nf);
          }
        }
        // spetsen: ett skott rakt ut, lite uppåt (ljusast)
        const pe = P(1), de = norm([ca, 0.12, sa]), we = 0.24 * skala;
        sprej(Lv, pe, de, [-sa * we, 0, ca * we], 0.6 * skala, ton(1, t, 0), ton(1.1, t, 0), 0, 0.01, 2, nf);
      }
    }
    for (let k = 0; k < 4; k++) {   // spetsig topp: korta skott rakt upp
      const a = k * 1.571 + r() * 0.4, h = [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], p = [stam(1)[0], H + 0.35, stam(1)[2]];
      sprej(Lv, p, [0, -1, 0], h, 1.1, [0.86, 0.9, 0.9], [0.76, 0.8, 0.8], 0, 0.01, 2, nf);
    }
    return { bark: B, lov: Lv, H };
  }

  // häck: en klippt låda av lövkluster (lokalt längs x, foten i y = 0)
  function hackDel(L, h, b, fro) {
    const r = slump(fro), D = del(), n = Math.round(L * (2 * h + b) * 9);
    const nf = p => norm([0, 0.35 + p[1] / h * 0.4, p[2] / (b / 2)]);
    for (let i = 0; i < n; i++) {
      const s = r(), x = (r() - 0.5) * (L - 0.2);
      let p, n0;
      if (s < 0.22) { p = [x, h - 0.06 - r() * 0.08, (r() - 0.5) * (b - 0.15)]; n0 = [(r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5]; }
      else if (s < 0.97) { const sd = r() < 0.5 ? -1 : 1; p = [x, 0.08 + r() * (h - 0.15), sd * (b / 2 - 0.05 - r() * 0.08)]; n0 = [(r() - 0.5) * 0.5, (r() - 0.3) * 0.6, sd]; }
      else { const sd = r() < 0.5 ? -1 : 1; p = [sd * (L / 2 - 0.08), 0.08 + r() * (h - 0.15), (r() - 0.5) * (b - 0.1)]; n0 = [sd, (r() - 0.3) * 0.6, (r() - 0.5) * 0.5]; }
      const f = (0.5 + 0.5 * mjuk(0, h, p[1])) * (0.86 + r() * 0.26);
      kluster(D, r, p, 0.42 + r() * 0.2, norm(n0), 0.35, 1, [f, f, f], nf, 0, 0.012);
    }
    return { bark: del(), lov: D, H: h };
  }
  const BUSKE = {};
  const buske = i => BUSKE[i] || (BUSKE[i] = buskVar(71 + i * 5));
  const BUSKTON = [[0.72, 0.84, 0.66], [0.52, 0.66, 0.5], [0.62, 0.76, 0.66], [0.8, 0.9, 0.62], [0.66, 0.74, 0.56]];

  // ---- material: vind i hörnskuggaren (aVind: fot x, z, stamböjning, fladder) ----
  const VIND_V = 'uniform float uTid;\nuniform vec2 uVind;\nattribute vec4 aVind;\n';
  const VIND = `#include <begin_vertex>
    {
      float fas = aVind.x * 0.07 + aVind.y * 0.05;
      float by = sin( uTid * 0.23 + fas * 0.8 ) * sin( uTid * 0.137 + fas * 0.5 + 1.3 );
      float g = 0.55 + 0.45 * by;
      float sv = aVind.z * ( g * 1.1 + 0.25 * sin( uTid * 1.35 + fas * 3.0 ) + 0.12 * sin( uTid * 2.9 + fas * 5.0 ) );
      transformed.xz += uVind * sv;
      transformed.y -= abs( sv ) * 0.1;
      if ( aVind.w > 0.0 ) {
        float fl = aVind.w * ( 0.45 + 0.8 * g );
        vec3 q = position * 1.7;
        transformed += fl * vec3( sin( uTid * 6.1 + q.x + q.y * 1.3 ), 0.5 * sin( uTid * 7.3 + q.z * 1.1 + q.y ), cos( uTid * 5.3 + q.y * 1.2 + q.z ) );
      }
    }`;
  const FRAG_U = 'uniform float uNatt;\nuniform vec3 uSSS;\nuniform vec3 uSol;\nuniform vec3 miljoLjus;\n';
  const MIP_MAP = `
    #ifdef USE_MAP
      { vec2 dd0 = fwidth( vMapUv ) * vec2( textureSize( map, 0 ) );
        float lw = log2( max( max( dd0.x, dd0.y ), 1e-4 ) ), lod0 = clamp( lw, 0.0, 3.0 );
        vec4 tl = textureLod( map, vMapUv, lod0 );
        tl.a = mix( tl.a, textureLod( map, vMapUv, clamp( lw, 0.0, 6.0 ) ).a, smoothstep( 2.5, 4.0, lw ) );
        tl.a *= 1.0 + max( lw, 0.0 ) * 0.55;
        diffuseColor *= tl; }
    #endif`;
  const LJUS_SLUT = (sss) => `#include <lights_fragment_end>
    reflectedLight.indirectDiffuse += diffuseColor.rgb * miljoLjus;
    ${sss ? `{ vec3 sv = normalize( ( viewMatrix * vec4( uSol, 0.0 ) ).xyz );
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uSSS * ( 0.25 + 1.4 * pow( max( dot( normalize( -vViewPosition ), sv ), 0.0 ), 4.0 ) ) * ( 1.0 - uNatt ); }` : ''}`;
  const NATT_F = '#include <color_fragment>\n    diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.2, 0.24, 0.32 ) ), uNatt * 0.7 );';
  // lövens färg: en femtedel mot gråskalan (kvistfotona och vertexfärgerna blev för mättade i ACES-tonen)
  const LOV_DAMP = '\n    diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), diffuseColor.rgb, 0.8 );';
  function vindMat(m, nyckel, { sss = false, mip = false, damp = false } = {}) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind, uNatt: VU.uNatt, uSSS: VU.uSSS, uSol: VU.uSol, miljoLjus: LJUS });
      s.vertexShader = VIND_V + s.vertexShader.replace('#include <begin_vertex>', VIND);
      if (m.isMeshDepthMaterial) return;
      let f = FRAG_U + s.fragmentShader;
      if (mip) f = f.replace('#include <map_fragment>', MIP_MAP);
      s.fragmentShader = f.replace('#include <color_fragment>', NATT_F + (damp ? LOV_DAMP : '')).replace('#include <lights_fragment_end>', LJUS_SLUT(sss));
    };
    m.customProgramCacheKey = () => 'radhus-vaxt-' + nyckel;
    return m;
  }
  const MATS = {};
  const matLov = () => MATS.lov || (MATS.lov = (() => {
    const m = vindMat(new THREE.MeshLambertMaterial({ map: tx('lovAtlas'), vertexColors: true, alphaTest: 0.42, alphaToCoverage: MSAA, side: THREE.DoubleSide }), 'lov', { sss: true, mip: true, damp: true });
    m.userData.djup = vindMat(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tx('lovAtlas'), alphaTest: 0.5, side: THREE.DoubleSide }), 'lov-djup');
    return m;
  })());
  const matLovF = () => MATS.lovF || (MATS.lovF = (() => {
    const m = vindMat(new THREE.MeshLambertMaterial({ map: FLOV.lov, vertexColors: true, alphaTest: 0.42, alphaToCoverage: MSAA, side: THREE.DoubleSide }), 'lov', { sss: true, mip: true, damp: true });
    m.userData.djup = vindMat(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: FLOV.lov, alphaTest: 0.5, side: THREE.DoubleSide }), 'lov-djup');
    return m;
  })());
  const matBarkF = () => MATS.barkF || (MATS.barkF = (() => {
    const m = vindMat(new THREE.MeshLambertMaterial({ map: FLOV.bark, vertexColors: true }), 'bark', { damp: true });
    m.userData.djup = matBark().userData.djup;
    return m;
  })());
  const matBark = () => MATS.bark || (MATS.bark = (() => {
    const m = vindMat(new THREE.MeshLambertMaterial({ map: tx('bark'), vertexColors: true }), 'bark', { damp: true });
    m.userData.djup = vindMat(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'bark-djup');
    return m;
  })());

  // ---- impostorerna (Bygg onlines kortskuggare, utan glänta och husfade; plus kartans kronfärg på avstånd) ----
  function impMaterial(A, N) {
    const U = { uImpN: { value: A.rtN.texture }, uBox: { value: A.box } };
    const IMP_V = `uniform float uTid;
      uniform vec2 uVind;
      uniform vec4 uBox[${N}];
      attribute float aKol;
      attribute vec4 aMap;
      varying vec2 vImpUv; varying vec3 vR; varying vec3 vF; varying float vK0; varying float vK1; varying float vKf; varying float vRad; varying vec3 vImpP; varying vec4 vMap;
    `;
    const BEGIN = djup => `
      vec3 ip = vec3( instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2] );
      float isx = length( instanceMatrix[0].xyz ), isy = length( instanceMatrix[1].xyz );
      float iry = atan( -instanceMatrix[0].z, instanceMatrix[0].x );
      vec4 bx = uBox[ int( aKol + 0.5 ) ];
      vec2 tc = cameraPosition.xz - ip.xz; float tl = length( tc );
      vec2 fh = tl > 1e-3 ? tc / tl : vec2( 0.0, 1.0 );
      vF = vec3( fh.x, 0.0, fh.y ); vR = vec3( fh.y, 0.0, -fh.x );
      float fr = fract( ( atan( fh.x, fh.y ) - iry ) / 6.2831853 ) * 8.0;
      vK0 = floor( fr ); vKf = fr - vK0; vK1 = mod( vK0 + 1.0, 8.0 ); vRad = aKol;
      float bredd = isx * bx.x, hn = clamp( position.y * bx.y, 0.0, 1.2 );
      vec3 transformed = ip + vR * position.x * bredd + vec3( 0.0, isy * ( bx.z + position.y * bx.y ), 0.0 );
      ${djup ? 'transformed -= vF * bredd * 0.55;' : ''}
      float by = 0.6 + 0.4 * sin( uTid * 0.23 + ip.x * 0.05 ) * sin( uTid * 0.137 + ip.z * 0.05 + 1.3 );
      transformed.xz += uVind * hn * hn * isy * ( 0.012 * by + 0.003 * sin( uTid * 1.1 + ip.x * 0.3 + ip.z * 0.2 ) );
      vImpUv = vec2( position.x + 0.5, position.y ); vImpP = transformed; vMap = aMap;`;
    const PROJ = 'vec4 mvPosition = viewMatrix * vec4( transformed, 1.0 );\n      gl_Position = projectionMatrix * mvPosition;';
    const MAP = `
      vec2 ics = vec2( 0.125, ${(1 / N).toFixed(6)} );
      vec2 iu0 = ( vec2( vK0, vRad ) + clamp( vImpUv, 0.004, 0.996 ) ) * ics, iu1 = ( vec2( vK1, vRad ) + clamp( vImpUv, 0.004, 0.996 ) ) * ics;
      float ibias = vMap.w * 2.2;
      float kf = smoothstep( 0.1, 0.9, vKf );
      vec4 tI = mix( texture2D( map, iu0, ibias ), texture2D( map, iu1, ibias ), kf );
      if ( tI.a < 0.1 ) discard;
      // förmultiplicerad: delas med α. Där α är låg (glesa kanttexlar: enstaka ljusa grenar, stammar, barrspetsar)
      // blandas färgen mot en grövre mipnivå (kronans medelfärg, färgen utblödd i kanten), och ingen kanttexel får
      // bli ljusare än kronan omkring den: ingen ljus rand runt siluetten
      vec4 tG = mix( texture2D( map, iu0, ibias + 2.5 ), texture2D( map, iu1, ibias + 2.5 ), kf );
      vec3 kc = tG.rgb / max( tG.a, 0.04 );
      tI.rgb = mix( kc, tI.rgb / max( tI.a, 0.08 ), smoothstep( 0.2, 0.75, tI.a ) );
      tI.rgb = min( tI.rgb, kc * 1.3 + 0.01 ) * mix( 0.85, 1.0, smoothstep( 0.15, 0.6, tI.a ) );
      { vec2 dd = fwidth( iu0 ) * ${IMP_B.toFixed(1)}; tI.a *= 1.0 + max( log2( max( max( dd.x, dd.y ), 1e-4 ) ), 0.0 ) * 0.2; }
      diffuseColor *= tI;`;
    const VARY = 'varying vec2 vImpUv; varying vec3 vR; varying vec3 vF; varying float vK0; varying float vK1; varying float vKf; varying float vRad; varying vec3 vImpP; varying vec4 vMap;\n';
    const m = new THREE.MeshLambertMaterial({ map: A.rtF.texture, alphaTest: 0.45, alphaToCoverage: MSAA, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uTid: VU.uTid, uVind: VU.uVind, uNatt: VU.uNatt, miljoLjus: LJUS, uSSS: VU.uSSS, uSol: VU.uSol });
      s.vertexShader = IMP_V + s.vertexShader
        .replace('#include <begin_vertex>', BEGIN(false))
        .replace('#include <project_vertex>', PROJ)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4( transformed, 1.0 );');
      s.fragmentShader = 'uniform sampler2D uImpN;\n' + FRAG_U + VARY + s.fragmentShader
        .replace('#include <map_fragment>', MAP)
        // kanten: tröskeln 0,5 skärpt till ungefär en bildpunkt (fwidth), så att mipnivåernas suddiga α inte blir en
        // bred halvgenomskinlig (ljus mot himlen) rand; med MSAA som täckning (alpha to coverage), utan som ett fast
        // dithermönster (inga trappsteg i siluetten)
        .replace('#include <alphatest_fragment>', `{
      float ka = clamp( ( diffuseColor.a - 0.5 ) / max( fwidth( diffuseColor.a ) * 1.2, 0.05 ) + 0.5, 0.0, 1.0 );
      #ifdef ALPHA_TO_COVERAGE
        diffuseColor.a = ka; if ( ka < 0.02 ) discard;
      #else
        float dz = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        if ( ka < dz * 0.9 + 0.05 ) discard; diffuseColor.a = 1.0;
      #endif
    }
    diffuseColor.a = mix( diffuseColor.a, 1.0, smoothstep( 0.2, 0.6, uNatt ) );`)
        .replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb *= mix( 0.86, 1.12, smoothstep( 0.3, 0.95, vImpUv.y ) );
    diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), diffuseColor.rgb, 0.8 );   // som lövens LOV_DAMP
    diffuseColor.rgb = mix( diffuseColor.rgb, vMap.rgb * mix( 0.8, 1.15, vImpUv.y ), vMap.w );   // långt bort: kartans kronfärg
    { float lu = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );   // luftperspektiv: långt bort mattare och ljusare (inga svarta kort i diset)
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( lu ) * 0.98 + vec3( 0.01, 0.015, 0.025 ), clamp( vMap.w * 0.3 + smoothstep( 150.0, 450.0, length( vImpP - cameraPosition ) ) * 0.15, 0.0, 0.35 ) ); }
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.6, 0.68, 0.92 ), uNatt * 0.75 );
    diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.2, 0.24, 0.32 ) ), uNatt * 0.7 );`)
        .replace('#include <normal_fragment_begin>', `
    float faceDirection = 1.0;
    vec4 inp = mix( texture2D( uImpN, iu0, ibias ), texture2D( uImpN, iu1, ibias ), smoothstep( 0.1, 0.9, vKf ) );
    vec3 inb = mix( vec3( 0.0, 0.45, 0.3 ), inp.xyz / max( inp.w, 0.02 ) * 2.0 - 1.0, smoothstep( 0.05, 0.25, inp.w ) );
    inb = mix( inb, vec3( 0.0, 0.75, 0.66 ), vMap.w * 0.6 );   // mjukare ljus långt bort
    vec3 inW = normalize( inb.x * vR + inb.y * vec3( 0.0, 1.0, 0.0 ) + inb.z * vF );
    inW = normalize( mix( inW, vec3( 0.0, 1.0, 0.0 ), uNatt * 0.6 ) );
    vec3 normal = normalize( ( viewMatrix * vec4( inW, 0.0 ) ).xyz );
    vec3 nonPerturbedNormal = normal;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    reflectedLight.indirectDiffuse += diffuseColor.rgb * miljoLjus;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uSSS * ( 0.25 + 1.4 * pow( max( dot( normalize( vImpP - cameraPosition ), uSol ), 0.0 ), 4.0 ) ) * ( 1.0 - vMap.w ) * ( 1.0 - uNatt );`);
    };
    m.customProgramCacheKey = () => 'radhus-vaxt-imp' + N;
    const dj = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: A.rtF.texture, alphaTest: 0.5, side: THREE.DoubleSide });
    dj.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uTid: VU.uTid, uVind: VU.uVind });
      s.vertexShader = IMP_V + s.vertexShader.replace('#include <begin_vertex>', BEGIN(true)).replace('#include <project_vertex>', PROJ);
      s.fragmentShader = VARY + s.fragmentShader.replace('#include <map_fragment>', MAP.replace(/ibias/g, '0.0').replace('float 0.0 = vMap.w * 2.2;', ''));
    };
    dj.customProgramCacheKey = () => 'radhus-vaxt-imp-djup' + N;
    return { m, dj };
  }

  // ---- Fab-björkarna (3d/fab-bjorkar.glb, "Five Birch Trees Pack" av LOLIPOP, CC BY 4.0, förenklad i Bygg online) ----
  // Materialet är en kopia av idealhus/husritare-fab.js (bark/lov): vinden räknas i världen ur instansens fot.
  let FAB_P = null;
  const fabBjorkar = () => FAB_P || (FAB_P = new GLTFLoader().loadAsync(DIR3 + 'fab-bjorkar.glb').then(g => {
    const ut = {};
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const geo = o.geometry; geo.computeBoundingBox();
      const map = o.material && o.material.map;
      if (map) { map.anisotropy = ANISO; map.colorSpace = THREE.SRGBColorSpace; }
      ut[o.name] = { geo, map, H: geo.boundingBox.max.y, alfa: !!(o.material && o.material.alphaTest > 0) };
    });
    return ut;
  }).catch(e => { console.warn('radhus-vaxt: fab-bjorkar', e); return null; }));
  const FABMAT = {};
  function fabMat(typ, del) {
    const nyckel = typ + '|' + del.map.uuid;
    if (FABMAT[nyckel]) return FABMAT[nyckel];
    const H = Math.max(del.H, 0.01).toFixed(3);
    const VFAB = `#include <begin_vertex>
      {
        vec4 bas = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
        mat3 im = mat3( instanceMatrix ); float s2 = max( dot( im[ 0 ], im[ 0 ] ), 1e-4 );
        float h = clamp( position.y / ${H}, 0.0, 1.0 );
        float fas = bas.x * 0.07 + bas.z * 0.05;
        float by = sin( uTid * 0.23 + fas * 0.8 ) * sin( uTid * 0.137 + fas * 0.5 + 1.3 ), g = 0.55 + 0.45 * by;
        float sv = h * h * 0.18 * ( g * 1.1 + 0.25 * sin( uTid * 1.35 + fas * 3.0 ) + 0.12 * sin( uTid * 2.9 + fas * 5.0 ) );
        vec3 w = vec3( uVind.x, 0.0, uVind.y ) * sv;
        ${typ === 'lov' ? 'vec3 q = position * 1.7; w += h * 0.05 * ( 0.45 + 0.8 * g ) * length( uVind ) * vec3( sin( uTid * 6.1 + q.x + q.y * 1.3 ), 0.5 * sin( uTid * 7.3 + q.z * 1.1 + q.y ), cos( uTid * 5.3 + q.y * 1.2 + q.z ) );' : ''}
        transformed += transpose( im ) * w / s2;
      }`;
    const patch = (s, djup) => {
      Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind, miljoLjus: LJUS, uSSS: VU.uSSS, uNatt: VU.uNatt, uSol: VU.uSol });
      s.vertexShader = 'uniform float uTid;\nuniform vec2 uVind;\n' + s.vertexShader.replace('#include <begin_vertex>', VFAB);
      if (djup) return;
      s.fragmentShader = FRAG_U + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (typ === 'lov' ? ' diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), diffuseColor.rgb, 0.6 ) * vec3( 0.72, 0.78, 0.58 );\n' : '') + ' diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.2, 0.24, 0.32 ) ), uNatt * 0.7 );')
        .replace('#include <lights_fragment_end>', LJUS_SLUT(typ === 'lov'));
    };
    const m = new THREE.MeshLambertMaterial({ map: del.map, side: THREE.DoubleSide, alphaTest: del.alfa ? 0.42 : 0, alphaToCoverage: !!(del.alfa && MSAA) });
    m.onBeforeCompile = s => patch(s, false);
    m.customProgramCacheKey = () => 'radhus-vaxt-fab-' + typ;
    const dj = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: del.alfa ? del.map : null, alphaTest: del.alfa ? 0.5 : 0, side: THREE.DoubleSide });
    dj.onBeforeCompile = s => patch(s, true);
    dj.customProgramCacheKey = () => 'radhus-vaxt-fab-djup-' + typ;
    m.userData.djup = dj;
    return (FABMAT[nyckel] = m);
  }

  // ---- Poly Haven-växter: instansade nät (ett ritanrop per modell), vind ur instansens fot och höjdandelen aH ----
  const PH = {};
  const phLoader = (() => { let L = null; return () => L || (L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)); })();
  // fil → { nodnamn: { geo, map } } (kvantiserade attribut till float, nodens matris inbakad)
  function phFil(fil) {
    return PH[fil] || (PH[fil] = phLoader().loadAsync(DIR3 + 'ph/' + fil).then(g => {
      g.scene.updateMatrixWorld(true);
      const ut = {};
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        const src = o.geometry, n = src.attributes.position.count, geo = new THREE.BufferGeometry();
        for (const namn of ['position', 'normal', 'uv']) {
          const a = src.attributes[namn]; if (!a) continue;
          const s = a.itemSize, arr = new Float32Array(n * s);
          for (let i = 0; i < n; i++) { arr[i * s] = a.getX(i); arr[i * s + 1] = a.getY(i); if (s > 2) arr[i * s + 2] = a.getZ(i); }
          geo.setAttribute(namn, new THREE.BufferAttribute(arr, s));
        }
        geo.setIndex(src.index ? Array.from(src.index.array) : null);
        geo.applyMatrix4(o.matrixWorld);
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const map = o.material && o.material.map;
        if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = ANISO; }
        ut[o.name] = { geo, map, alfa: !!(o.material && (o.material.alphaTest > 0 || o.material.transparent)) };
      });
      return ut;
    }).catch(e => { console.warn('radhus-vaxt: ' + fil, e); return null; }));
  }
  // foten på y = 0, mitten i x/z = 0, höjden 1; uppåt dragna normaler (mjukt ljus över tuvan); aH = höjdandel
  function phNormera(geo, upp) {
    const g = geo.clone(); g.computeBoundingBox();
    const bb = g.boundingBox, k = 1 / Math.max(bb.max.y - bb.min.y, bb.max.x - bb.min.x, bb.max.z - bb.min.z, 1e-3);
    g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.scale(k, k, k);
    const p = g.attributes.position, nr = g.attributes.normal, n = p.count, hh = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      hh[i] = Math.max(0, p.getY(i));
      const nx = nr.getX(i) * (1 - upp), ny = nr.getY(i) * (1 - upp) + upp * 1.6, nz = nr.getZ(i) * (1 - upp), l = Math.hypot(nx, ny, nz) || 1;
      nr.setXYZ(i, nx / l, ny / l, nz / l);
    }
    g.setAttribute('aH', new THREE.BufferAttribute(hh, 1));
    g.computeBoundingSphere();
    return g;
  }
  function phMat(map, nyckel, sving) {
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, alphaToCoverage: MSAA, side: THREE.DoubleSide });
    const patch = (s, djup) => {
      Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind, uNatt: VU.uNatt, uSSS: VU.uSSS, uSol: VU.uSol, miljoLjus: LJUS });
      s.vertexShader = 'uniform float uTid;\nuniform vec2 uVind;\nattribute float aH;\nvarying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vH = aH;
          float h = aH * aH;
          vec4 bas = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
          float fas = bas.x * 0.31 + bas.z * 0.23;
          float by = 0.55 + 0.45 * sin( uTid * 0.23 + fas * 0.8 ) * sin( uTid * 0.137 + fas * 0.5 + 1.3 );
          transformed.xz += ( uVind * ( ${sving.toFixed(3)} * by + 0.3 * ${sving.toFixed(3)} * sin( uTid * 1.6 + fas * 3.0 + position.x * 9.0 ) ) + 0.2 * ${sving.toFixed(3)} * vec2( sin( uTid * 2.3 + position.z * 11.0 + fas ), cos( uTid * 1.9 + position.x * 13.0 ) ) ) * h;
        }`);
      if (djup) return;
      s.fragmentShader = FRAG_U + 'varying float vH;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 dd = max( abs( dFdx( vMapUv ) ), abs( dFdy( vMapUv ) ) ) * 1024.0; diffuseColor.a *= 1.0 + 0.35 * log2( max( max( dd.x, dd.y ), 1.0 ) ); }`)
        .replace('#include <color_fragment>', NATT_F + '\n    diffuseColor.rgb *= 0.66 + 0.34 * smoothstep( 0.0, 0.55, vH );')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n    reflectedLight.indirectDiffuse += diffuseColor.rgb * ( miljoLjus + uSSS * 0.6 * vH * ( 1.0 - uNatt ) );');
    };
    m.onBeforeCompile = s => patch(s, false);
    m.customProgramCacheKey = () => 'radhus-vaxt-ph-' + nyckel;
    const dj = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
    dj.onBeforeCompile = s => patch(s, true);
    dj.customProgramCacheKey = () => 'radhus-vaxt-ph-djup-' + nyckel;
    m.userData.djup = dj;
    return m;
  }

  // ======== mått, nivåer och kartan ========
  const W = ANTAL * BREDD, D = DJUP, ZK1 = UTE.kaj.z1, ZG0 = UTE.gata.z0;
  const nv = (radhus && radhus.nivaer) || {};
  const DACK = nv.dack ?? PLAN[0].golv, KAJ = nv.kaj ?? DACK - UTE.terrass.hojd;
  const MARK_Y = markY ?? KAJ - 0.05;
  const MITT = [W / 2, D / 2], avst = (x, z) => Math.hypot(x - MITT[0], z - MITT[1]);
  const iUte = (x, z, m = 0) => x > -26 - m && x < W + 26 + m && z > ZG0 - 24 - m && z < ZK1 + 2 + m;   // radhus-utes egen mark
  const framfor = (x, z) => x > -32 && x < W + 32 && z > D - 0.5 && z < ZK1 + 90;                       // radens vattensida, kajen och vattnet framför
  // drönarvyn (hus3d.js: kameran i (mitt + 70, 55, D + 120) mot (mitt, 2, D)): inget träd i blicken mot raden
  const HERO = [W / 2 + 70, 55, D + 120], MAL = [[0, 1, D], [W / 2, 4, D], [W, 1, D], [W / 2, 9.5, D / 2], [0, 9, 0], [W, 9, 0]];
  const iBlicken = (x, z, y0, H, R) => MAL.some(m => {
    for (let t = 0.04; t < 0.99; t += 0.01) {
      const px = HERO[0] + (m[0] - HERO[0]) * t, py = HERO[1] + (m[1] - HERO[1]) * t, pz = HERO[2] + (m[2] - HERO[2]) * t;
      if (py < y0 + H + 1 && Math.hypot(px - x, pz - z) < R + 1.5) return true;
    }
    return false;
  });

  function kartPlats(modell) {
    const RH = modell.radhus, m = modell.meterPerEnhet || modell.meterPerBp || (RH && RH.meterPerBp) || 1;
    let O, ex, ez;
    if (RH && RH.mitt && RH.xRikt && RH.zRikt) {
      ex = RH.xRikt; ez = RH.zRikt;
      O = [RH.mitt[0] - (ex[0] * W / 2 + ez[0] * D / 2) / m, RH.mitt[1] - (ex[1] * W / 2 + ez[1] * D / 2) / m];
    } else if (typeof window !== 'undefined' && window.__radhusPlats && window.__radhusPlats.origo) {
      const P = window.__radhusPlats, Bv = 1.78, Hv = Bv * modell.h / modell.b, r = P.riktning;
      O = [(P.origo[0] / Bv + 0.5) * modell.b, (P.origo[1] / Hv + 0.5) * modell.h];
      ex = [Math.cos(r), -Math.sin(r)]; ez = [Math.sin(r), Math.cos(r)];
    } else return null;
    const n = Math.hypot(ex[0], ex[1]), nz = Math.hypot(ez[0], ez[1]); ex = [ex[0] / n, ex[1] / n]; ez = [ez[0] / nz, ez[1] / nz];
    const lok = (px, py) => { const dx = px - O[0], dy = py - O[1]; return [(dx * ex[0] + dy * ex[1]) * m, (dx * ez[0] + dy * ez[1]) * m]; };
    const det = ex[0] * ez[1] - ex[1] * ez[0];
    const karta = (x, z) => { const a = x / m, b2 = z / m; return [O[0] + (a * ez[1] - b2 * ex[1]) / det, O[1] + (b2 * ex[0] - a * ez[0]) / det]; };
    const vrid = Math.atan2(-ex[1], ex[0]);
    return { m, lok, karta, vrid };
  }
  const laddaBild = src => new Promise((ok, fel) => { const i = new Image(); i.decoding = 'async'; i.onload = () => (i.decode ? i.decode().catch(() => 0) : Promise.resolve()).then(() => ok(i)); i.onerror = fel; i.src = src; });
  const DATA = { modell: null, vatten: null };
  const DATA_P = (async () => {
    const ver = '?v=' + Math.floor(Date.now() / 3.6e6);
    const modell = karta && karta.modell ? karta.modell : karta && karta.trad ? karta : await fetch(FOTO + 'karta-modell.json' + ver).then(r => r.json());
    const vb = karta && karta.vattenBild ? karta.vattenBild : await laddaBild(FOTO + 'karta-vatten.png' + ver);
    DATA.modell = modell; DATA.vattenBild = vb;
    DATA.vagar = await fetch(FOTO + 'karta-vagar.json' + ver).then(r => (r.ok ? r.json() : null)).catch(() => null);   // kartans vägnät (som radhus-miljo)
    // kartbilden (gator och plattor) – bara för buskarna nära husen; utan den står de som förr
    // (avkodas som ImageBitmap utanför huvudtråden; en <img> avkodades om synkront vid drawImage, >1 s)
    DATA.basBild = karta && karta.basBild ? karta.basBild : typeof createImageBitmap === 'function'
      ? await fetch(FOTO + 'karta-bas.jpg' + ver).then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(b => createImageBitmap(b)).catch(() => null) : null;
  })().catch(e => { console.warn('radhus-vaxt: kartans data saknas', e); });

  // ======== planen: vilka träd och växter som står var ========
  const PLANEN = { trad: [], buskar: [], hackar: [], ph: { s02: [], s03: [], s04: [], gras: [], gras2: [], sval: [], vinter: [] } };
  function* planera() {
    if (!DATA.modell) yield DATA_P;
    const modell = DATA.modell; if (!modell) return;
    const PL = kartPlats(modell);
    if (!PL) { console.warn('radhus-vaxt: kartan saknar radens plats'); return; }
    // vattenmasken (255 = vatten) och en grov strandsträcka (ringprov)
    let vatten = () => false;
    if (DATA.vattenBild) {
      const vb = DATA.vattenBild, [c, x] = duk(vb.width, vb.height, true); x.drawImage(vb, 0, 0);
      yield;
      const w = c.width, h = c.height, d = new Uint8ClampedArray(w * h * 4);
      for (let y0 = 0; y0 < h; y0 += 160) { const hh = Math.min(160, h - y0); d.set(x.getImageData(0, y0, w, hh).data, y0 * w * 4); yield; }
      vatten = (lx, lz) => { const [px, py] = PL.karta(lx, lz), i = Math.round(px / modell.b * (w - 1)), j = Math.round(py / modell.h * (h - 1)); if (i < 0 || j < 0 || i >= w || j >= h) return true; return d[(j * w + i) * 4] > 127; };
    }
    // gator och plattor ur kartbilden, med samma klassning som radhus-miljo (kartKlass): grått stråk
    // (mättnad < 26, ljushet 60–212) utanför hus- och kvartersfotavtrycken = gata/trottoar. Bara en ruta runt raden läses.
    let gata = () => false;
    if (DATA.basBild) {
      const R = 190 / PL.m, [cx, cy] = PL.karta(W / 2, D / 2), x0 = Math.max(0, Math.floor(cx - R)), y0 = Math.max(0, Math.floor(cy - R));
      const n = Math.ceil(2 * R), bb = DATA.basBild, sk = bb.width / modell.b;
      const [, g1] = duk(n, n, true), [, g2] = duk(n, n, true);
      const utsnitt = typeof createImageBitmap === 'function' ? yield createImageBitmap(bb, x0 * sk, y0 * sk, n * sk, n * sk, { resizeWidth: n, resizeHeight: n, resizeQuality: 'medium' }).catch(() => null) : null;
      if (utsnitt) g1.drawImage(utsnitt, 0, 0); else g1.drawImage(bb, x0 * sk, y0 * sk, n * sk, n * sk, 0, 0, n, n);
      yield;
      g2.fillStyle = '#fff'; g2.strokeStyle = '#fff'; g2.lineWidth = 4; g2.lineJoin = 'round'; g2.translate(-x0, -y0);
      for (const [hx, hy, l, b, v] of modell.hus || []) { g2.save(); g2.translate(hx, hy); g2.rotate(v * Math.PI / 180); g2.fillRect(-l / 2 - 1.5, -b / 2 - 1.5, l + 3, b + 3); g2.restore(); }
      for (const bl of modell.block || []) { if ((bl.typ || 'kvarter') === 'mark') continue; g2.beginPath(); for (let k = 0; k < bl.p.length; k += 2) g2[k ? 'lineTo' : 'moveTo'](bl.p[k], bl.p[k + 1]); g2.closePath(); g2.fill(); g2.stroke(); }
      const px = g1.getImageData(0, 0, n, n).data; yield;
      const fot = g2.getImageData(0, 0, n, n).data; yield;
      const gra = (lx, lz) => {
        const [kx, ky] = PL.karta(lx, lz), i = Math.floor(kx - x0), j = Math.floor(ky - y0);
        if (i < 0 || j < 0 || i >= n || j >= n) return false;
        const q = (j * n + i) * 4; if (fot[q + 3] > 80) return false;
        const r = px[q], g = px[q + 1], b = px[q + 2], l = 0.3 * r + 0.59 * g + 0.11 * b, sat = Math.max(r, g, b) - Math.min(r, g, b);
        return sat < 26 && l >= 60 && l <= 212;
      };
      // mitten och fyra punkter 1,3 m ut: buskens krona ska inte nå ut över gatan
      gata = (x, z) => gra(x, z) || gra(x + 1.3, z) || gra(x - 1.3, z) || gra(x, z + 1.3) || gra(x, z - 1.3);
    }
    // vägnätet (foto/karta-vagar.json, samma gator som radhus-miljo ritar): körbana + 2,5 m trottoar, ytorna med kantremsa,
    // ritat som mask i kartans enheter; ersätter bildens grå stråk när det finns
    // vägnätet (foto/karta-vagar.json, samma gator som radhus-miljo ritar) som exakt avstånd i meter till asfaltens kant
    // (kantstenen): varje gata för sig, mjukt förenade med 5 m radie i korsningarna (som radhus-miljo), vändplanerna
    // (7 m radie), radens egen körbana; ytorna (parkering/kaj) med jämnt-udda och kantavstånd. Trädstammar hålls
    // TROTT + 1 m från kantstenen (1 m utanför trottoaren), buskar och gräs utanför trottoaren.
    const TROTT = 2.5, STAM = TROTT + 1.0, PLANTA = TROTT + 0.25, KR = 5, CELL = 16;
    let vagAvst = () => 1e3, ytaAvst = () => 1e3;   // ytaAvst < 0: inne i en yta
    if (DATA.vagar) {
      const V = DATA.vagar, VG = [];
      const lok = (a, b) => PL.lok(a, b);
      for (const v of V.vagar) { const q = []; for (let k = 0; k < v.p.length; k += 2) q.push(lok(v.p[k], v.p[k + 1])); VG.push({ hw: v.b / 2, q }); }
      for (let k = 0; k + 1 < (V.vand || []).length; k += 2) { const c = lok(V.vand[k], V.vand[k + 1]); VG.push({ hw: 7, q: [c, [c[0] + 0.01, c[1]]] }); }
      VG.push({ hw: 4.7 / 2, q: [[-2, -8.3], [W + 2, -8.3]] });   // radens körbana (radhus-ute)
      const nat = new Map(), nyck = (i, j) => i * 100003 + j;
      VG.forEach((v, n) => {
        for (let k = 0; k + 1 < v.q.length; k++) {
          const [ax, az] = v.q[k], [bx, bz] = v.q[k + 1], m = v.hw + KR + STAM + 2;
          for (let i = Math.floor((Math.min(ax, bx) - m) / CELL); i <= Math.floor((Math.max(ax, bx) + m) / CELL); i++)
            for (let j = Math.floor((Math.min(az, bz) - m) / CELL); j <= Math.floor((Math.max(az, bz) + m) / CELL); j++) {
              const key = nyck(i, j); let L0 = nat.get(key); if (!L0) nat.set(key, L0 = []); L0.push([n, ax, az, bx, bz]);
            }
        }
      });
      const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, LL = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / LL)); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
      vagAvst = (x, z) => {
        const L0 = nat.get(nyck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!L0) return 1e3;
        const per = new Map();
        for (const [n, ax, az, bx, bz] of L0) { const d = segD(x, z, ax, az, bx, bz) - VG[n].hw, o = per.get(n); if (o === undefined || d < o) per.set(n, d); }
        let C = 1e3;
        for (const d of per.values()) { const hh = Math.max(KR - Math.abs(C - d), 0) / KR; C = Math.min(C, d) - hh * hh * KR * 0.25; }
        return C;
      };
      const YT = (V.ytor || []).map(r => { const q = []; for (let k = 0; k < r.length; k += 2) q.push(lok(r[k], r[k + 1])); return q; });
      ytaAvst = (x, z) => {
        let inne = false, d = 1e3;
        for (const q of YT) for (let k = 0, n = q.length; k < n; k++) {
          const [ax, az] = q[k], [bx, bz] = q[(k + 1) % n];
          if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) inne = !inne;
          d = Math.min(d, segD(x, z, ax, az, bx, bz));
        }
        return inne ? -d : d;
      };
      yield;
    }
    // stammen fri från gator och ytor; annars flyttas den upp till 4 m (närmaste fria punkt), eller strycks (null)
    // båthallarnas inhägnade grusgårdar (radhus-miljo bygger dem: grus framför hallens längsta sida, portarna, 18 m ut
    // och 3 m förbi hörnen, staket runt; 3 m grus runt övriga sidor). Samma härledning som radhus-miljos KB.hallGardar,
    // ur kartans hallblock (längsta kanten, normalen bort från mitten), i meter. Ingen stam på gården, i hallen eller
    // i gruset runt den. Hallens portsida kan flyttas bakåt i radhus-miljo: gården räknas därför 16 m in i hallen också.
    const HALLG = [];
    for (const bl of modell.block || []) {
      if (bl.typ !== 'hall' || !bl.p || bl.p.length < 6) continue;
      const P = []; for (let k = 0; k + 1 < bl.p.length; k += 2) P.push(PL.lok(bl.p[k], bl.p[k + 1]));
      const cx = P.reduce((s2, p) => s2 + p[0], 0) / P.length, cz = P.reduce((s2, p) => s2 + p[1], 0) / P.length;
      let bi = 0, bL = 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length], Lk = Math.hypot(q[0] - p[0], q[1] - p[1]); if (Lk > bL) { bL = Lk; bi = k; } });
      const a = P[bi], b = P[(bi + 1) % P.length], tx = (b[0] - a[0]) / bL, tz = (b[1] - a[1]) / bL; let nx = -tz, nz = tx;
      if ((a[0] + b[0]) / 2 * nx + (a[1] + b[1]) / 2 * nz < cx * nx + cz * nz) { nx = -nx; nz = -nz; }
      HALLG.push({ P, a, tx, tz, nx, nz, L: bL });
    }
    const inPoly = (P, x, z) => { let c = false; for (let k = 0, j = P.length - 1; k < P.length; j = k++) if ((P[k][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[k][0]) * (z - P[k][1]) / (P[j][1] - P[k][1]) + P[k][0]) c = !c; return c; };
    const polyAvst = (P, x, z) => { let m = 1e9; for (let k = 0, j = P.length - 1; k < P.length; j = k++) { const [ax, az] = P[j], [bx, bz] = P[k], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return m; };
    const iGard = (x, z, m = 1.5) => HALLG.some(g => {
      const o = (x - g.a[0]) * g.tx + (z - g.a[1]) * g.tz, d = (x - g.a[0]) * g.nx + (z - g.a[1]) * g.nz;
      if (o > -3 - m && o < g.L + 3 + m && d > -16 && d < 18 + m) return true;   // gården framför portarna
      return inPoly(g.P, x, z) || polyAvst(g.P, x, z) < 3 + m;                   // hallen och gruset runt den
    });
    STAT.hallGardar = HALLG.map(g => [g.a[0] + g.tx * g.L / 2 + g.nx * 9, g.a[1] + g.tz * g.L / 2 + g.nz * 9, g.nx, g.nz].map(v => +v.toFixed(1)));
    const stamOk = (x, z) => vagAvst(x, z) >= STAM && ytaAvst(x, z) >= 1.5 && !iGard(x, z);
    const flyttStam = (x, z) => {
      if (stamOk(x, z)) return [x, z];
      for (const dd of [1, 2, 3, 4]) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, px = x + Math.cos(a) * dd, pz = z + Math.sin(a) * dd; if (stamOk(px, pz)) return [px, pz]; }
      return null;
    };
    STAT.vag = { stammar: 0, flyttade: 0, strukna: 0, vaxter: 0 };
    gata = (x, z) => vagAvst(x, z) < PLANTA || ytaAvst(x, z) < 0.5 || iGard(x, z, 0.5);
    const strand = (x, z) => { for (const rr of [3, 6, 10, 16, 25]) for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; if (vatten(x + Math.cos(a) * rr, z + Math.sin(a) * rr)) return rr; } return 40; };
    yield;
    // kartans urval som karta3d.js (innanför plattans runda kant)
    const RADIE = 0.085, S = 1.78 / modell.b, rad = RADIE / S;
    const inom = (px, py, marg) => { const hx = modell.b / 2 - rad, hy = modell.h / 2 - rad, qx = Math.abs(px - modell.b / 2) - hx, qy = Math.abs(py - modell.h / 2) - hy; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad < -marg; };
    // kronfärgernas medel nära raden: kartans färg relativt medlet blir lövens ton (samma ljusa/mörka träd som kartan)
    const REF = new THREE.Color(0, 0, 0); let nRef = 0;
    const T = modell.trad;
    let tt = performance.now();
    for (let i = 0; i < T.length; i++) {
      const [x, z] = PL.lok(T[i][0], T[i][1]); if (avst(x, z) < 300) { REF.add(tradFarg(THREE, T[i], i)); nRef++; }
      if (performance.now() - tt > 5) { yield; tt = performance.now(); }
    }
    if (nRef) REF.multiplyScalar(1 / nRef); else REF.setRGB(0.05, 0.08, 0.03);
    // bara ljusheten följer kartan (kanalvis gav knallgröna träd); tonen varierar lite per träd (gulare / blåare)
    const luma = c => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, lRef = Math.max(1e-4, luma(REF));
    const tonAv = (farg, a, r, r2 = 0.5) => { const l = Math.min(1.2, Math.max(0.8, 1 + (luma(farg) / lRef - 1) * 0.5)) * (0.94 + r * 0.12), gul = (r2 - 0.5) * 0.08; return [l * LOVTINT[a][0] * (1 + gul), l * LOVTINT[a][1], l * LOVTINT[a][2] * (1 - gul * 1.5)]; };
    const valjArt = (x, z, kust, i, d) => {
      const v = brus(x, z, 38, 5) * 0.65 + h2(i, 77) * 0.35;
      const W8 = d > 300 ? [['bjork', 0.1], ['bjork2', 0.08], ['tall', 0.06], ['gran', 0.2], ['ek', 0.28], ['lonn', 0.28]]
        : kust ? [['bjork', 0.28], ['bjork2', 0.22], ['tall', 0.12], ['gran', 0.12], ['ek', 0.13], ['lonn', 0.13]]
        : [['bjork', 0.2], ['bjork2', 0.14], ['tall', 0.08], ['gran', 0.18], ['ek', 0.2], ['lonn', 0.2]];
      let q = v; for (const [a, w] of W8) { q -= w; if (q <= 0) return a; } return W8[W8.length - 1][0];
    };
    // udden: det lilla huset ytterst på udden (som radhus-miljos paviljong/kafé: ≤ 60 m², flest håll med vatten
    // 22 m bort, minst 3 av 8). Granarna runt den ritas i 3D även bortom 120 m (kameran åker dit; impostorkort lästes
    // som platta kartongträd på nära håll)
    let UDDE = null;
    {
      let bn = 0, bd = 1e9;
      for (const hu of modell.hus || []) {
        const [x, z] = PL.lok(hu[0], hu[1]), d = avst(x, z);
        if (d > 340 || hu[2] * hu[3] * PL.m * PL.m > 60 || iUte(x, z, 4) || framfor(x, z) || vatten(x, z)) continue;
        let n = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (vatten(x + Math.cos(a) * 22, z + Math.sin(a) * 22)) n++; }
        if (n >= 3 && (n > bn || (n === bn && d < bd))) { UDDE = [x, z]; bn = n; bd = d; }
      }
      STAT.udde = UDDE && UDDE.map(v => +v.toFixed(1));
    }
    const UDDE_R = 90;
    const L = PLANEN.trad;
    let k0 = 0;
    for (let i = 0; i < T.length; i++) {
      if (performance.now() - tt > 5) { yield; tt = performance.now(); }
      const tr = T[i], [px, py, r0] = tr;
      if (!inom(px, py, r0 * 0.8 + 2)) continue;
      let [x, z] = PL.lok(px, py);
      if (iUte(x, z, 1) || framfor(x, z)) continue;
      if (!stamOk(x, z)) { STAT.vag.stammar++; const ny = flyttStam(x, z); if (!ny) { STAT.vag.strukna++; continue; } STAT.vag.flyttade++; [x, z] = ny; }
      const d = avst(x, z);
      let p = 1;
      let sd = 40;
      if (d < 330) {
        sd = strand(x, z);
        if (vatten(x, z) || sd <= 3) continue;
        // glesning nära raden: ~45–55 % i klungor (mjukt brus), luckor ut mot vattnet
        const klunga = 0.3 + 1.4 * mjuk(0.25, 0.75, brus(x, z, 28, 11));
        p = (d < 150 ? 0.5 : 0.5 + 0.35 * mjuk(150, 320, d)) * klunga;
        if (sd <= 6) p *= 0.15; else if (sd <= 10) p *= 0.45; else if (sd <= 16) p *= 0.75;
      }
      if (h2(i, 31) > p) continue;
      const farg = tradFarg(THREE, tr, i), a = valjArt(x, z, sd < 25, i, d), rr = r0 * PL.m * 1.18;
      const [h0, h1] = HOJD[a], H = Math.min(h1, Math.max(h0, rr / KRONA[a] * (0.8 + h2(i, 41) * 0.3)));
      const R = H * KRONA[a];
      if (d < 330 && iBlicken(x, z, MARK_Y, H, R)) continue;
      L.push({ x, z, y: MARK_Y - 0.08, art: a, H, R, ry: h2(i, 51) * 6.283, d, farg, ton: tonAv(farg, a, h2(i, 61), h2(i, 63)), i, udde: !!UDDE && Math.hypot(x - UDDE[0], z - UDDE[1]) < UDDE_R });
      if (performance.now() - tt > 5) { yield; tt = performance.now(); }
    }
    // radens egna träd på radhus-utes mark (gavlarna och bortom gatan), färre och riktiga
    const EGNA = [
      [-9.5, -3, 'bjork', 13.5], [-13.5, 4.5, 'bjork2', 12], [-18, -6, 'lonn', 11.5], [-21, 6.5, 'ek', 10],
      [W + 9.5, -2, 'bjork2', 13], [W + 14, 5, 'lonn', 11], [W + 18.5, -5, 'bjork', 14.5], [W + 21, 7.5, 'bjork', 14],
      [5, -21, 'lonn', 11.5], [26, -21.5, 'lonn', 12], [46, -20.8, 'ek', 11], [-12, -22, 'bjork', 13], [63, -22, 'ek', 11.5],   // bortom radens gata (radhus-miljo, z −10 … −19)
    ];
    const gron = new THREE.Color().setHSL(0.26, 0.4, 0.28);
    EGNA.forEach(e => { if (stamOk(e[0], e[1])) return; STAT.vag.stammar++; const ny = flyttStam(e[0], e[1]); if (ny) { STAT.vag.flyttade++; e[0] = ny[0]; e[1] = ny[1]; } else { STAT.vag.strukna++; e[4] = 1; } });
    EGNA.filter(([x, z, a, H, bort]) => !bort && !iBlicken(x, z, 0, H, H * KRONA[a])).forEach(([x, z, a, H], k) => L.push({ x, z, y: z < -12 ? -0.28 : -0.06, art: a, H, R: H * KRONA[a], ry: h2(k, 91) * 6.283, d: 0, farg: gron, ton: LOVTINT[a].map(v => v * (0.96 + h2(k, 93) * 0.08)), i: 900000 + k, egen: true }));
    // villatomterna: 1–2 trädgårdsträd per villa (60–220 m² fotavtryck) inom 250 m, på tomtens baksida (längst från
    // gatan, så att de inte står på infarten), 3,5 m från alla husväggar, fria från gator och andra träd
    {
      const HUS = (modell.hus || []).map(hu => { const [cx, cy, l0, b0, v0] = hu, [x, z] = PL.lok(cx, cy), rot = -(v0 || 0) * Math.PI / 180 - PL.vrid; return { x, z, c: Math.cos(rot), s: Math.sin(rot), l: l0 * PL.m / 2, b: b0 * PL.m / 2, yta: l0 * b0 * PL.m * PL.m }; });
      const husAvst = (px, pz) => { let m = 1e3; for (const H of HUS) { if (Math.abs(H.x - px) > 60 || Math.abs(H.z - pz) > 60) continue; const dx = px - H.x, dz = pz - H.z, u = H.c * dx - H.s * dz, v = H.s * dx + H.c * dz; m = Math.min(m, Math.hypot(Math.max(Math.abs(u) - H.l, 0), Math.max(Math.abs(v) - H.b, 0))); } return m; };
      let nv = 0, nt = 0;
      HUS.forEach((H, i) => {
        const d = avst(H.x, H.z);
        if (H.yta < 60 || H.yta > 220 || d > 250 || iUte(H.x, H.z, 4) || framfor(H.x, H.z)) return;
        nv++;
        const P2 = (u, v) => [H.x + H.c * u + H.s * v, H.z - H.s * u + H.c * v];
        const kand = [];
        for (const [u, v] of [[0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1], [1, 0.3], [1, -0.3], [-1, 0.3], [-1, -0.3]]) {
          const [px, pz] = Math.abs(u) === 1 ? P2(u * (H.l + 4.2), v * H.b) : P2(u * H.l, v * (H.b + 4.2));
          if (!stamOk(px, pz) || vatten(px, pz) || iUte(px, pz, 2) || framfor(px, pz) || husAvst(px, pz) < 3.5) continue;
          if (L.some(t => Math.hypot(t.x - px, t.z - pz) < Math.max(4, t.R * 0.8))) continue;
          kand.push([px, pz, vagAvst(px, pz)]);
        }
        kand.sort((a, b2) => b2[2] - a[2]);
        const n = 1 + (h2(i, 301) < 0.45 ? 1 : 0);
        for (const [px, pz] of kand) {
          if (L.filter(t => t.frukt === i).some(t => Math.hypot(t.x - px, t.z - pz) < 4.5)) continue;
          if (L.filter(t => t.frukt === i).length >= n) break;
          const H2 = HOJD.frukt[0] + h2(i, 303 + nt) * (HOJD.frukt[1] - HOJD.frukt[0]), ton = LOVTINT.frukt.map(q => q * (0.92 + h2(i, 305 + nt) * 0.16));
          L.push({ x: px, z: pz, y: MARK_Y - 0.08, art: 'frukt', H: H2, R: H2 * KRONA.frukt, ry: h2(i, 307 + nt) * 6.283, d: avst(px, pz), farg: new THREE.Color().setHSL(0.27, 0.35, 0.3), ton, i: 800000 + i * 4 + nt, frukt: i });
          nt++;
        }
        if (!(i % 20)) tt = performance.now();
      });
      STAT.trad.villor = nv; STAT.trad.tradgard = nt;
    }
    yield;
    STAT.trad.kartan = T.length; STAT.trad.valda = L.length;
    yield;

    // ---- buskar, häckar, gräs och blommor (glest, lugnt) ----
    const B = PLANEN.buskar, HK = PLANEN.hackar, PP = PLANEN.ph, r = slump(2024);
    const LN = L.filter(t => t.d < 260 || t.egen);
    let paGata = 0;
    const fri = (x, z, mm = 0) => !framfor(x, z) && !vatten(x, z) && (!gata(x, z) || (paGata++, false)) && LN.every(t => Math.hypot(t.x - x, t.z - z) > 0.9 + mm);
    const tuva = (x, z, y, typ = 'gras') => { if (!fri(x, z)) return; PP[typ].push({ x, y, z, s: typ === 'gras' ? 0.45 + r() * 0.3 : 0.55 + r() * 0.35, ry: r() * 6.283 }); };
    const blommor = (x, z, y, typ, n) => { for (let k = 0; k < n; k++) { const a = r() * 6.283, dd = r() * 0.9; const px = x + Math.cos(a) * dd, pz = z + Math.sin(a) * dd; if (fri(px, pz)) PP[typ].push({ x: px, y, z: pz, s: typ === 'sval' ? 0.22 + r() * 0.1 : 0.18 + r() * 0.08, ry: r() * 6.283 }); } };
    // gavlarnas tomtgräns: en klippt häck och några buskar framför den, lite gräs vid foten, en blomgrupp i hörnet
    for (const [x, s] of [[-24.5, -1], [W + 24.5, 1]]) {
      HK.push({ x0: x, z0: -9, x1: x, z1: 8.5, h: 1.15, b: 0.8, y: 0 });
      [-7, -1, 5.5].forEach(z => PP.s03.push({ x: x - s * (1.6 + r() * 0.6), y: 0, z, s: 0.95 + r() * 0.35, ry: r() * 6.283 }));
      PP.s03.push({ x: x - s * 2.2, y: 0, z: 1.8, s: 1.25, ry: r() * 6 });
      for (let z = -8; z < 8; z += 2.2 + r() * 1.5) tuva(x - s * (0.8 + r() * 0.3), z, 0);
      blommor(x - s * 1.3, 7.6, 0.01, 'sval', 5); blommor(x - s * 1.4, -8.2, 0.01, 'vinter', 2);
    }
    // vid radens egna träd: en buske här och där och en tuva vid foten
    L.filter(t => t.egen).forEach((t, k) => {
      if (k % 2 === 0) tuva(t.x + 0.7, t.z - 0.4, 0);
    });
    PP.s02.push({ x: -16, y: 0, z: -1, s: 1.5, ry: 1.2 });
    PP.s04.push({ x: W + 16, y: 0, z: 0, s: 1.3, ry: 2.4 });
    PP.s03.push({ x: -11, y: 0, z: -9, s: 1.2, ry: 0.4 }, { x: W + 12, y: 0, z: -8.5, s: 1.1, ry: 2.4 });
    PP.s03.push({ x: 15, y: -0.02, z: -13.5, s: 1.1, ry: 2 }, { x: 37, y: -0.02, z: -13.2, s: 1.0, ry: 5 });
    blommor(16.2, -13.2, 0, 'sval', 4); blommor(36, -12.6, 0, 'vinter', 2);
    yield;
    // kartans husträdgårdar nära raden: några buskar vid hörnen och då och då en häck längs långsidan
    let nh = 0;
    yield;
    (modell.hus || []).forEach((hu, i) => {
      const [cx, cy, l0, b0, v0] = hu, [x, z] = PL.lok(cx, cy), d = avst(x, z);
      if (d > 160 || iUte(x, z, 4) || framfor(x, z) || h2(i, 7) > 0.5) return;
      const rot = -(v0 || 0) * Math.PI / 180 - PL.vrid, c = Math.cos(rot), s = Math.sin(rot), l = l0 * PL.m / 2, b = b0 * PL.m / 2;
      const P2 = (u, v) => [x + c * u + s * v, z - s * u + c * v];
      const hrn = [[l + 1.6, b + 1.4], [-l - 1.6, b + 1.2], [l + 1.4, -b - 1.6], [-l - 1.2, -b - 1.5]];
      for (let k = 0; k < 2; k++) { const [px, pz] = P2(...hrn[(i + k * 2) % 4]); if (fri(px, pz, 0.6)) B.push({ x: px, z: pz, y: MARK_Y, s: 1.0 + r() * 0.6, typ: (i + k) % 5 }); }
      if (h2(i, 9) < 0.35) {
        const sd = h2(i, 13) < 0.5 ? 1 : -1, [ax, az] = P2(-l * 0.8, sd * (b + 3.2)), [bx, bz] = P2(l * 0.8, sd * (b + 3.2));
        if (fri(ax, az) && fri(bx, bz) && fri((ax + bx) / 2, (az + bz) / 2)) HK.push({ x0: ax, z0: az, x1: bx, z1: bz, h: 1.0 + h2(i, 17) * 0.4, b: 0.75, y: MARK_Y });
      }
      nh++;
    });
    // undervegetation vid kartträden nära raden (en buske vid var femte, en tuva vid var fjärde)
    yield;
    L.forEach((t, k) => {
      if (t.egen || t.d > 140) return;
      if (h2(t.i, 21) < 0.2) { const a = h2(t.i, 22) * 6.283, dd = t.R * (0.6 + h2(t.i, 23) * 0.5), px = t.x + Math.cos(a) * dd, pz = t.z + Math.sin(a) * dd; if (fri(px, pz, 0.5)) B.push({ x: px, z: pz, y: MARK_Y, s: 0.9 + h2(t.i, 24) * 0.7, typ: k % 5 }); }
      if (t.d < 90 && h2(t.i, 25) < 0.25) tuva(t.x + 0.8, t.z + 0.5, MARK_Y);
    });
    {
      const bra = (x, z) => !gata(x, z);
      for (const k in PP) { const f = PP[k].filter(q => bra(q.x, q.z)); STAT.vag.vaxter += PP[k].length - f.length; PP[k] = f; }
      const fb = B.filter(q => bra(q.x, q.z)); STAT.vag.vaxter += B.length - fb.length; B.length = 0; B.push(...fb);
      const fh = HK.filter(q => { for (let t = 0; t <= 1.001; t += 0.1) if (!bra(q.x0 + (q.x1 - q.x0) * t, q.z0 + (q.z1 - q.z0) * t)) return false; return true; });
      STAT.vag.vaxter += HK.length - fh.length; HK.length = 0; HK.push(...fh);
      PLANEN.vagAvst = vagAvst; PLANEN.ytaAvst = ytaAvst;
    }
    STAT.vaxter = { pagata: paGata, buskar: B.length, hackar: HK.length, hus: nh, ...Object.fromEntries(Object.entries(PP).map(([k, v]) => [k, v.length])) };
    yield;
  }

  // ======== bygget ========
  const SCEN = () => { if (scen) return scen; let s = grupp; while (s.parent) s = s.parent; return s.isScene ? s : null; };
  const KLARA = [];   // nät som väntar på kompilering
  function* tradG() {
    yield kvistBilder();
    STAT.etikett = 'bark'; tx('bark'); yield;
    STAT.etikett = 'foto'; yield* fotoG();
    STAT.etikett = 'lovatlas'; if (!TX.lovAtlas) TX.lovAtlas = (yield* bakadAtlasG()) || (yield* GEN.lovAtlasG()); yield;
    const L = PLANEN.trad; if (!L.length) return;
    // arterna i 3D (ett i taget: ~10–40 ms styck)
    STAT.art = {};
    STAT.etikett = 'art-gran'; ARTER.gran = yield* granUArtG(711);
    for (const a of ARTLISTA) {
      STAT.etikett = 'art-' + a; const ta = performance.now(); const A0 = art(a); const tb = performance.now(); yield;
      STAT.etikett = 'gles-' + a; gles(a);
      STAT.art[a] = { ms: Math.round(tb - ta), full: (A0.bark.I.length + A0.lov.I.length) / 3, gles: (gles(a).bark.I.length + gles(a).lov.I.length) / 3 };
      yield;
    }
    STAT.etikett = 'bakning';
    // impostoratlasen (en vinkel per steg)
    STAT.etikett = 'kon-tall'; ARTER.tallF = yield* konG(art('tall'), { bas: 0.3, rk: 0.3, k: 1.55, fro: 31 }); yield;
    STAT.etikett = 'kon-gran'; ARTER.granF = yield* konG(art('gran'), { bas: 0.05, rk: 0.29, k: 1.4, fro: 37 }); yield;
    STAT.etikett = 'bakning';
    IMP_H = IMPLISTA.length * FH;
    const A = yield* bakaAtlasG(IMPLISTA);
    STAT.atlasMs = A.ms;
    // nivåerna
    STAT.etikett = 'lagg';
    const R_FULL = 40, R_GLES = 115;
    const fabB = [], sb = samling(), slV = samling(), slO = samling(), sl = x => (x < W / 2 ? slV : slO), imp = [], sbF = samling(), slF = samling();
    let n = 0, t0 = performance.now(); const antal = { full: 0, gles: 0, imp: 0 };
    for (const t of L) {
      const niva = t.egen || t.d <= R_FULL ? 'full' : t.d <= R_GLES || (t.udde && t.art === 'gran' && t.d < 260) ? 'gles' : 'imp';
      if (t.udde && t.art === 'gran') antal.udde = (antal.udde || 0) + 1;
      antal[niva]++;
      if (niva === 'imp') { imp.push(t); continue; }
      if (niva === 'full' && (t.art === 'bjork' || t.art === 'bjork2')) { fabB.push(t); continue; }   // nära björkar: Fab-björkarna
      const Ar = fotoVar(niva === 'full' || (t.udde && t.art === 'gran') ? art(t.art) : gles(t.art), t.art), s = t.H / Ar.H, vk = VK[t.art];
      if (Ar.foto) {   // ek och lönn med fotolöv och fotobark (egna nät)
        const tf = LOVTINT_F[t.art], ton = t.ton.map((q, c) => q / LOVTINT[t.art][c] * tf[c]);
        lagg(sbF, Ar.bark, t.x, t.y, t.z, s, t.ry, Ar.H, vk, BARKTINT_F[t.art]);
        lagg(slF, Ar.lov, t.x, t.y, t.z, s, t.ry, Ar.H, vk, ton);
      } else {
        lagg(sb, Ar.bark, t.x, t.y, t.z, s, t.ry, Ar.H, vk, BARKTINT[t.art] || ETT);
        lagg(sl(t.x), Ar.lov, t.x, t.y, t.z, s, t.ry, Ar.H, vk, t.ton);
      }
      if (performance.now() - t0 > 5) { yield; t0 = performance.now(); }
      n++;
    }
    STAT.trad.nivaer = antal;
    // buskar och häckar i samma nät som löven (samma material)
    for (const b of PLANEN.buskar) {
      const v = buske(b.typ % 3), ton = BUSKTON[b.typ % BUSKTON.length], hs = 0.95 + h2(Math.round(b.x * 7), Math.round(b.z * 7)) * 0.1;
      lagg(sl(b.x), v.lov, b.x, b.y - 0.04, b.z, b.s, h2(Math.round(b.x * 3), Math.round(b.z * 3)) * 6.283, v.H, VK.buske, ton.map(q => q * hs));
      if (performance.now() - t0 > 5) { yield; t0 = performance.now(); }
    }
    for (let k = 0; k < PLANEN.hackar.length; k++) {
      const hk = PLANEN.hackar[k];
      const Lh = Math.hypot(hk.x1 - hk.x0, hk.z1 - hk.z0), dl = hackDel(Lh, hk.h, hk.b, 555 + k * 13);
      lagg(sl(hk.x0), dl.lov, (hk.x0 + hk.x1) / 2, hk.y - 0.03, (hk.z0 + hk.z1) / 2, 1, -Math.atan2(hk.z1 - hk.z0, hk.x1 - hk.x0), hk.h, VK.hack, [0.66, 0.8, 0.58]);
      yield;
    }
    yield;
    STAT.etikett = 'natet';
    const bark = vegMesh('vaxt-bark', sb, matBark(), true, true); yield;
    const lov = vegMesh('vaxt-lov-v', slV, matLov(), true, true); yield;
    const lov2 = vegMesh('vaxt-lov-o', slO, matLov(), true, true); yield;
    const barkF = FLOV.ok ? vegMesh('vaxt-bark-foto', sbF, matBarkF(), true, true) : null; yield;
    const lovF = FLOV.ok ? vegMesh('vaxt-lov-foto', slF, matLovF(), true, true) : null; yield;
    STAT.trad.trianglar3D = [bark, lov, lov2, barkF, lovF].reduce((s, o) => s + (o ? o.geometry.index.count / 3 : 0), 0);
    // impostorerna: ett kort per träd; bortom ~260 m tonas de mot kartans kronfärg (mjukare)
    let im = null;
    if (imp.length) {
      const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
      g.setAttribute('aKol', new THREE.InstancedBufferAttribute(new Float32Array(imp.map(t => IMPLISTA.indexOf(IMPART(t.art)))), 1));
      const am = new Float32Array(imp.length * 4);
      imp.forEach((t, k) => { am[k * 4] = t.farg.r * 1.1; am[k * 4 + 1] = t.farg.g * 1.1; am[k * 4 + 2] = t.farg.b * 1.1; am[k * 4 + 3] = mjuk(240, 520, t.d) * 0.8; });
      g.setAttribute('aMap', new THREE.InstancedBufferAttribute(am, 4));
      const M = impMaterial(A, IMPLISTA.length);
      im = new THREE.InstancedMesh(g, M.m, imp.length); im.name = 'vaxt-impostorer';
      const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Cc = new THREE.Color();
      imp.forEach((t, k) => {
        const barr = t.art === 'tall' || t.art === 'gran';
        const bred = t.H * (0.92 + h2(t.i, 71) * 0.16) * (1 + (barr ? 0.18 : 0.4) * mjuk(220, 420, t.d));   // långt bort bredare kronor (täthet som kartans)
        im.setMatrixAt(k, M4.compose(V.set(t.x, t.y, t.z), Q.setFromAxisAngle(UP, t.ry), Sv.set(bred, t.H, bred)));
        im.setColorAt(k, Cc.setRGB(t.ton[0], t.ton[1], t.ton[2]));
      });
      im.customDepthMaterial = M.dj; im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false; im.matrixAutoUpdate = false;
      yield;
    }
    // Fab-björkarna (instansade: bark och löv för två sorter)
    STAT.etikett = 'fab';
    const fab = fabB.length ? yield fabBjorkar() : null;
    if (fab) {
      const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Cc = new THREE.Color();
      for (const [sort, art2, H0] of [['bjork1', 'bjork', 10.78], ['bjork2', 'bjork2', 11.66]]) {
        const L2 = fabB.filter(t => t.art === art2); if (!L2.length) continue;
        for (const delN of ['bark', 'lov']) {
          const d = fab[sort + '-' + delN]; if (!d) continue;
          // löven två gånger (andra gången vriden ~110° och lite mindre): modellens lägsta LOD var för gles och tunn
          const lov = delN === 'lov', n2 = lov ? 2 : 1;
          const m = new THREE.InstancedMesh(d.geo, fabMat(delN, d), L2.length * n2); m.name = 'vaxt-fab-' + sort + '-' + delN;
          L2.forEach((t, k) => {
            const s2 = t.H / H0;
            for (let j = 0; j < n2; j++) {
              const sj = s2 * (j ? 0.9 : 1), ton = j ? t.ton.map(q => q * 0.96) : t.ton;
              m.setMatrixAt(k * n2 + j, M4.compose(V.set(t.x, t.y + (j ? t.H * 0.04 : 0), t.z), Q.setFromAxisAngle(UP, t.ry + j * 1.9), Sv.set(sj, sj, sj)));
              if (lov) m.setColorAt(k * n2 + j, Cc.setRGB(...ton));
            }
          });
          m.customDepthMaterial = fabMat(delN, d).userData.djup; m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.computeBoundingSphere();
          STAT.trad.trianglarFab = (STAT.trad.trianglarFab || 0) + d.geo.index.count / 3 * L2.length * n2;
          KLARA.push(m);
        }
      }
      STAT.trad.fabBjorkar = fabB.length;
    } else if (fabB.length) {   // (filen saknas: de procedurella björkarna i stället)
      const sb2 = samling(), sl2 = samling();
      fabB.forEach(t => { const Ar = art(t.art), s2 = t.H / Ar.H; lagg(sb2, Ar.bark, t.x, t.y, t.z, s2, t.ry, Ar.H, VK[t.art]); lagg(sl2, Ar.lov, t.x, t.y, t.z, s2, t.ry, Ar.H, VK[t.art], t.ton); });
      KLARA.push(...[vegMesh('vaxt-bark-b', sb2, matBark(), true, true), vegMesh('vaxt-lov-b', sl2, matLov(), true, true)].filter(Boolean));
    }
    [bark, lov, lov2, barkF, lovF, im].forEach(o => { if (o) { o.matrixAutoUpdate = false; o.updateMatrix(); KLARA.push(o); } });
  }
  function* vaxterG() {
    const P = PLANEN.ph;
    const VAL = [
      ['s02', 'ph-shrub_02.glb', null, 0.25, true, 0.035], ['s03', 'ph-shrub_03.glb', null, 0.25, true, 0.035], ['s04', 'ph-shrub_04.glb', null, 0.25, true, 0.035],
      ['gras', 'ph-grass_medium_01-lod.glb', 'tall_a', 0.75, false, 0.09], ['gras2', 'ph-grass_medium_01-lod.glb', 'mid_b', 0.75, false, 0.07],
      ['sval', 'ph-celandine_01-lod.glb', 'e', 0.6, false, 0.05], ['vinter', 'ph-periwinkle_plant-lod.glb', '06', 0.6, false, 0.04],
    ];
    // hälften av grästuvorna blir den lägre, tätare tuvan
    P.gras2 = P.gras.filter((_, k) => k % 2); P.gras = P.gras.filter((_, k) => !(k % 2));
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), Cc = new THREE.Color();
    for (const [typ, fil, nod, upp, skugga, sving] of VAL) {
      const lista = P[typ]; if (!lista.length) continue;
      const F = yield phFil(fil);
      const del0 = F && (nod ? F[nod] : Object.values(F)[0]); if (!del0) continue;
      yield;
      STAT.etikett = 'ph-' + typ;
      const geo = phNormera(del0.geo, upp), mat = phMat(del0.map, typ, sving);
      const HG = { s02: 1.6, s03: 1.3, s04: 1.5, gras: 0.6, gras2: 0.45, sval: 0.3, vinter: 0.28 }[typ];   // största måttet (m)
      const im = new THREE.InstancedMesh(geo, mat, lista.length); im.name = 'vaxt-' + typ;
      lista.forEach((p, k) => {
        const h = HG * p.s * (0.9 + h2(k, 3) * 0.2);
        im.setMatrixAt(k, M4.compose(V.set(p.x, p.y - 0.02, p.z), Q.setFromEuler(E.set((h2(k, 5) - 0.5) * 0.12, p.ry, (h2(k, 6) - 0.5) * 0.12)), Sv.set(h, h, h)));
        const l = 0.9 + h2(k, 8) * 0.2; im.setColorAt(k, Cc.setRGB(l * (0.97 + h2(k, 9) * 0.06), l, l * (0.94 + h2(k, 10) * 0.08)));
      });
      im.customDepthMaterial = mat.userData.djup; im.castShadow = skugga; im.receiveShadow = true; im.matrixAutoUpdate = false; im.computeBoundingSphere();
      STAT.vaxter['tri-' + typ] = geo.index.count / 3 * lista.length;
      KLARA.push(im);
      yield;
    }
  }
  // nya nät: kompileras och texturerna laddas upp innan de syns (inga länkningar mitt i en bild)
  function* visa() {
    if (!KLARA.length) return;
    const ny = new THREE.Group(); KLARA.forEach(o => ny.add(o));
    const s = SCEN();
    STAT.etikett = 'kompilera';
    if (renderer && renderer.compileAsync) {
      const kam = kamera || (() => { const k = new THREE.PerspectiveCamera(); k.position.set(W / 2, 40, D + 80); k.updateMatrixWorld(); return k; })();
      yield renderer.compileAsync(ny, kam, s).catch(e => console.warn('radhus-vaxt: kompilering', e));
    }
    if (renderer && renderer.initTexture) {
      const tex = new Set();
      ny.traverse(o => { if (o.material) [o.material, o.customDepthMaterial].forEach(m => m && m.map && tex.add(m.map)); });
      STAT.etikett = 'texturer';
      for (const t of tex) { if (!t.isRenderTargetTexture) { renderer.initTexture(t); yield; } }
      STAT.etikett = 'visa';
    }
    [...KLARA].forEach(o => grupp.add(o)); KLARA.length = 0;
  }
  const KO = [['planera', planera], ['trad', tradG], ['visa-trad', visa], ['vaxter', vaxterG], ['visa-vaxter', visa]];
  let framsteg = 0;
  const klar = new Promise(ok => {
    let k = 0, gen = null, namn = '';
    const steg = () => {
      const t0 = performance.now();
      try {
        while (performance.now() - t0 < 6) {
          if (!gen) {
            if (k >= KO.length) { framsteg = 1; STAT.slut = performance.now(); STAT.tid = Math.round(STAT.slut - STAT.start); ok(api); return; }
            [namn, gen] = [KO[k][0], KO[k][1]()]; STAT.steg[namn] = performance.now();
          }
          const b0 = performance.now(), { value, done } = gen.next(), bit = performance.now() - b0;
          STAT.bitar++; if (bit > STAT.maxBit) { STAT.maxBit = Math.round(bit); STAT.maxSteg = namn + '/' + STAT.etikett; } if (bit > 50) { STAT.over50++; STAT.langa.push(namn + '/' + STAT.etikett + ' ' + Math.round(bit)); }
          if (done) { STAT.steg[namn] = Math.round(performance.now() - STAT.steg[namn]); gen = null; k++; framsteg = k / KO.length; continue; }
          if (value && typeof value.then === 'function') {
            value.then(v => { vanta(v); }, e => { console.warn('radhus-vaxt', namn, e); gen = null; k++; vanta(); });
            return;
          }
        }
      } catch (e) { console.warn('radhus-vaxt', namn, e); gen = null; k++; }
      vanta();
    };
    // ett löfte som gav ett värde lämnas tillbaka till generatorn (yield phFil(...) ger filen)
    let svar;
    const vanta = (v) => { svar = v; const f = () => { if (gen && svar !== undefined) { const s = svar; svar = undefined; try { const { value, done } = gen.next(s); if (done) { STAT.steg[namn] = Math.round(performance.now() - STAT.steg[namn]); gen = null; k++; framsteg = k / KO.length; } else if (value && typeof value.then === 'function') { value.then(vv => vanta(vv), e => { console.warn('radhus-vaxt', namn, e); gen = null; k++; vanta(); }); return; } } catch (e) { console.warn('radhus-vaxt', namn, e); gen = null; k++; } } steg(); };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(f, { timeout: 150 }); else setTimeout(f, 16); };
    // första biten först när huset hunnit visas (två bildrutor)
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(() => vanta())); else vanta();
  });

  // ---- per bildruta ----
  let solLjus = null, solN = 0;
  const SV = new THREE.Vector3();
  function uppdatera(t) {
    VU.uTid.value = t;
    if ((solN++ & 31) === 0) {
      const s = SCEN();
      if (s && (!solLjus || !solLjus.parent)) { solLjus = null; s.traverse(o => { if (!solLjus && o.isDirectionalLight) solLjus = o; }); }
      if (solLjus) { SV.copy(solLjus.position).sub(solLjus.target.position); if (SV.lengthSq() > 1e-6) VU.uSol.value.copy(SV.normalize()); }
    }
  }
  function natt(sken) {
    const s = Math.min(1, Math.max(0, +sken || 0));
    VU.uNatt.value = s; LJUS.value.copy(LJUS_DAG).lerp(LJUS_NATT, s);
  }
  const api = {
    grupp, uppdatera, natt, klar: null, kredit: KREDIT_VAXT,
    get framsteg() { return framsteg; },
    // för provsidan: mät gruppens egen del (ritanrop, trianglar)
    stat: STAT, plan: PLANEN,
    lovAtlas: () => TX.lovAtlas,
    vagAvst: (x, z) => (PLANEN.vagAvst ? PLANEN.vagAvst(x, z) : null), ytaAvst: (x, z) => (PLANEN.ytaAvst ? PLANEN.ytaAvst(x, z) : null),   // (granskning: meter till asfaltens kant)   // (verktyget som bakar tex/vaxt-lovatlas-*.png)
  };
  api.klar = klar;
  return api;
}
