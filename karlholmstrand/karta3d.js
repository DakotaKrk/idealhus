/* Karlholm Strand – 3D-modell av området, byggd som en arkitektmodell.
   Underlaget är den officiella illustrationen foto/Oversikt-illustration-20-08.jpg: varje hus, kvarter
   och träd i den har tolkats till en egen form (byggnader.py, kopia i _backup/karta-2026-12-09/).
   Terasshusen (de nio radhusen vid kajen söder om marinan) står skalenligt efter radhus-data.js och
   ersätts nära håll av den detaljerade modellen i radhus-ute.js. Solen kastar riktiga skuggor och
   vattnet speglar himlen. Allt reser sig när man rullar, och kan snurras.

   DATAFORMAT (koordinater i illustrationens bildpunkter, 1640 x 920, x österut, y söderut):
     foto/karta-bas.jpg      marken (illustrationen rensad, 3280 x 1840). uv (0,0) = övre vänstra hörnet.
     foto/karta-vatten.png   vattenmask 1640 x 920, 255 = vatten.   foto/karta-djup.png: samma raster, djup.
     foto/karta-modell.json  { b: 1640, h: 920, meterPerBp: 0,767 (kalibrerat på Terasshusen),
       hus:    [[cx, cy, längd, bredd, vinkel°, brf, r, g, b, { tak, vagg, taktyp, nockRiktning, vaningar }]]
               brf = BRF-längorna (ockragula tak); stilen (index 9) är uppmätt i illustrationen av verktyg/karta-stil.py,
       block:  [{ p: [x0, y0, x1, y1, ...], h, tak, vagg, taktyp, nockRiktning, vaningar, typ }]
               typ 'hall' | 'kvarter' | 'symbol' | 'mark' (mark = ingen byggnad i bilden); taket visar illustrationen,
       trad:   [[x, y, kronradie, tall, '#färg']] (bara där bilden visar växtlighet),  batar: [[x, y, vinkel°, längd]],  segel, rutter: [[cx, cy, r]],
       bryggLinjer: [[x0, y0, x1, y1, bredd]],
       radhus: { mitt: [x, y] (bp), xRikt, zRikt (enhetsvektorer i bilden), b: 5,6, d: 12,4, n: 9, meterPerBp, plan } }
     Världen: X(px) = (px / b − .5) · 1,78, Z(py) = (py / h − .5) · 1,78 · h / b; S = 1,78 / b världsenheter per bp,
     SM = S / meterPerBp per meter. Hus, kvarter och hallar byggs av karta-stil.js (delas med radhus-miljo.js) och är
     skalenliga som Terasshusen; lyktor, flaggor och kiosken överdrivs fortfarande ×2 (UPP).
     Flygningen till raden: window.__kartaFlygTillRadhus(nr) -> { kamera: { pos, mal, fov, fart, malFart, t }, plats }
     och window.__kartaOppnaRadhus(nr) lämnar över med window.__hus3dOppna(nr, { fran: kamera }) INNAN kameran stannat:
       fart    [vx, vy, vz] kamerans hastighet i m/s i radens system (samma axlar som pos), ca 9 m/s, riktad mot raden
       malFart siktpunktens hastighet (m/s, radens system), t = performance.now()-tid då kameran stod i pos.
     window.__radhusPlats = { mitt, origo, riktning, skala, matris }: radens lokala system (meter; x längs raden från
     Hus 1:s gatuhörn, y upp, z från gatan mot vattnet, som radhus-data.js) -> världen. matris är hela transformen.
     verktyg/karta-rad.py lägger in radhus-posten; verktyg/karta-plan.py (situationsplanen) används inte längre. */
import * as THREE from './lib/three.module.min.js';
import { vattenFilm } from './vattenfilm.js';
import { sjoVatten } from './havet.js?v=3';
import { skapaHimmel } from './radhus-himmel.js?v=10';
import { skapaKartStil, byggKartHus, byggKartKvarter, tradFarg, svenskaHus } from './karta-stil.js?v=17';
import { byggResa } from './karta-resa.js?v=4';
import { byggVarld } from './karta-varld.js?v=7';

const html = document.documentElement;
const sektion = document.getElementById('karta');
const canvas = document.getElementById('karta3d');
const nalar = [...document.querySelectorAll('#karta .nal')];
const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;

// en tappad förfrågan (nekad anslutning, svajigt mobilnät) får inte stoppa hela kartan: tre omtag med växande paus
const omtag = async (f) => { for (let k = 0; ; k++) { try { return await f(); } catch (e) { if (k > 2) throw e; await new Promise((ok) => setTimeout(ok, 350 * 2 ** k)); } } };
const laddaBild = (src) => omtag(() => new Promise((ok, fel) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fel(new Error('bilden laddades inte: ' + src)); i.src = src; }));
const laddaJson = (src) => omtag(() => fetch(src).then((r) => { if (!r.ok) throw new Error(src + ' ' + r.status); return r.json(); }));

if (sektion && canvas && !html.classList.contains('stilla')) {
  starta().catch((e) => { window.__fel = String(e && e.stack || e); console.warn('3D-kartan kunde inte starta', e); });
}

// bygget delas i korta steg: sidan får andas (rulla, rita) mellan dem
const andas = () => new Promise((ok) => setTimeout(ok, 0));
async function starta() {
  const mobil = innerWidth < 820;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  // utan felkontroll (som visaren; ?debug slår på): getProgramInfoLog vid ett programs första användning väntade in
  // länkningen synkront – med visarens program i drivrutinens kö blev det sekunder mitt i resan
  renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
  // Skärpan: i vila skärmens riktiga bildpunkter (minst 1,5 på dator, högst 2) och aldrig mer än 4K; under rörelse
  // sänks den bara om bildtakten kräver det (skarpa.f) och är tillbaka 0,2 s efter att kameran stannat
  const skarpa = { f: 1, vila: 1, nu: 0, rort: -1e9 };
  const fullSkarpa = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; return Math.min(Math.max(devicePixelRatio || 1, mobil ? 1 : 1.5), 2, Math.sqrt(3840 * 2160 / (w * h))); };
  renderer.setPixelRatio(skarpa.nu = fullSkarpa());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;            // med radie: mjuka, naturliga skuggkanter

  const vagNatP = laddaJson('foto/karta-vagar.json?v=3').catch(() => null);   // gatunätet (verktyg/miljo/vagar.py)
  const [bas, vattenBild, modell, illBild] = await Promise.all([
    laddaBild('foto/karta-bas.jpg?v=97'), laddaBild('foto/karta-vatten.png?v=97'),
    laddaJson('foto/karta-modell.json?v=101'),
    laddaBild('foto/Oversikt-illustration-20-08.jpg'),   // kvarterens och hallarnas tak visar bilden själv
  ]);

  const B = 1.78, H = B * modell.h / modell.b;     // plattans mått i världen
  const S = B / modell.b;                         // världsenheter per meter (modellen är i meter)
  const UPP = 2.0;                                // höjderna överdrivs lite, som i en modell (inte Terasshusen: de är skalenliga)
  const MPB = modell.meterPerBp || 1;             // meter per bildpunkt i illustrationen (0,767, kalibrerat på Terasshusen)
  const SM = S / MPB;                             // världsenheter per riktig meter
  const RADIE = .085, TJOCK = .07;
  const X = (px) => (px / modell.b - .5) * B;
  // Bara det som ryms innanför plattans runda kant (med lite marginal) byggs
  const inom = (px, py, marg) => {
    const rad = RADIE / S, hx = modell.b / 2 - rad, hy = modell.h / 2 - rad;
    const qx = Math.abs(px - modell.b / 2) - hx, qy = Math.abs(py - modell.h / 2) - hy;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad < -marg;
  };
  modell.hus = modell.hus.filter(([cx, cy, w]) => inom(cx, cy, w * .6 + 8));
  // framför Terasshusens kaj (bildpunkter från radens mitt: s längs raden, t ut mot vattnet) ligger bara de båtar som 3D-visaren
  // också har: bildens egna båtar där, och en båt som tolkats som hus, tas bort – annars krockar de i flygningen
  if (modell.radhus) {
    const R = modell.radhus, fram = (x, y, b = 46, n = 8) => { const dx = x - R.mitt[0], dy = y - R.mitt[1], s = dx * R.xRikt[0] + dy * R.xRikt[1], t = dx * R.zRikt[0] + dy * R.zRikt[1]; return Math.abs(s) < b && t > n && t < 46; };
    modell.hus = modell.hus.filter(([x, y]) => !fram(x, y, 90, 5)); modell.batar = (modell.batar || []).filter(([x, y]) => !fram(x, y));
  }
  modell.hus = svenskaHus(modell);   // villor med sadeltak, pannor och målad panel – samma hus som visarens bakgrund
  modell.block = modell.block.filter((bl) => { for (let k = 0; k < bl.p.length; k += 2) if (!inom(bl.p[k], bl.p[k + 1], 8)) return false; return true; });
  // Kvarteren och hallarna i samma vita, benvita och ljusgrå familj som 3D-visaren (paletterna följer verktyg/miljo/lim.js):
  // ljusa fasader, ljusa tak, kvarteren minst två våningar.
  {
    const sl = (i) => { const q = Math.sin(i * 127.1 + 311.7) * 43758.5453; return q - Math.floor(q); };
    const val = (u, L) => { let q = u * L.reduce((a, b) => a + b[1], 0); for (const [v, w] of L) { q -= w; if (q <= 0) return v; } return L[L.length - 1][0]; };
    const KVARTER = [['#efece5', 30], ['#e5e1d8', 24], ['#dad5ca', 18], ['#f5f4f0', 14], ['#cbc1b2', 7], ['#d4d6d3', 7]], HALL = [['#e4e6e6', 45], ['#eceeed', 35], ['#dcdfe0', 20]];
    const KTAK = ['#d8dcde', '#c9cdd0', '#e6e8e9', '#bfc3c6', '#d2d4d5', '#b2b6b9'], HTAK = ['#f2f4f5', '#e6e9ea', '#ffffff'];
    modell.block = modell.block.map((bl, i) => {
      if (bl.typ === 'mark' || bl.typ === 'symbol') return bl;
      const hall = bl.typ === 'hall'; let van = bl.vaningar;
      if (!hall) { let L = 0; for (let k = 0; k + 3 < bl.p.length; k += 2) L = Math.max(L, Math.hypot(bl.p[k + 2] - bl.p[k], bl.p[k + 3] - bl.p[k + 1]) * MPB); van = Math.max(van || 1, L > 30 ? 3 : 2); }
      return { ...bl, vaningar: van, vagg: val(sl(i * 7.3 + 11), hall ? HALL : KVARTER), tak: hall ? HTAK[i % 3] : KTAK[Math.floor(sl(i * 3.7 + 2) * 6)] };
    });
  }
  modell.trad = modell.trad.filter(([px, py, rr]) => inom(px, py, rr * .8 + 2));
  const Z = (py) => (py / modell.h - .5) * H;

  // Kanalens stränder: små trädäck, småbåtar och trädgårdsgrönt där det finns plats, och husen i lite olika toner ur samma familj
  const tradExtra = [];
  {
    const c = document.createElement('canvas'); c.width = modell.b; c.height = modell.h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(vattenBild, 0, 0, modell.b, modell.h);
    const D = x.getImageData(0, 0, modell.b, modell.h).data, vat = (a, b) => D[(Math.round(b) * modell.b + Math.round(a)) * 4] > 128;
    const sl = (i) => { const q = Math.sin(i * 127.1 + 311.7) * 43758.5453; return q - Math.floor(q); };
    const M = [[432, 528], [470, 575], [520, 630], [565, 680], [590, 730], [592, 780]], naraHus = (a, b, marg) => modell.hus.some((h) => { const dx = a - h[0], dy = b - h[1], v = h[4] * Math.PI / 180, l = Math.abs(dx * Math.cos(v) + dy * Math.sin(v)), t = Math.abs(-dx * Math.sin(v) + dy * Math.cos(v)); return l < h[2] / 2 + marg && t < h[3] / 2 + marg; });
    let n = 0;
    for (let k = 0; k + 1 < M.length; k++) {
      const [x0, y0] = M[k], L = Math.hypot(M[k + 1][0] - x0, M[k + 1][1] - y0), ux = (M[k + 1][0] - x0) / L, uy = (M[k + 1][1] - y0) / L;
      const senB = { 1: -5 - sl(k) * 9, '-1': -9 * sl(k + 9) };
      for (let t = 4; t < L; t += 6.5) for (const sida of [-1, 1]) {
        const nx = -uy * sida, ny = ux * sida, px = x0 + ux * t, py = y0 + uy * t; let d = 4; while (d < 34 && vat(px + nx * d, py + ny * d)) d += .5; if (d < 10 || d >= 34) continue;
        const i = ++n, sx = px + nx * d, sy = py + ny * d;   // strandkanten
        for (let q = 0; q < 2; q++) { const o = 3 + sl(i * 3 + q) * 9, w = (sl(i * 5 + q) - .5) * 6, bx = sx + nx * o + ux * w, by = sy + ny * o + uy * w; if (sl(i * 7 + q) < .72 && !naraHus(bx, by, 1.6)) tradExtra.push([bx, by, .9 + sl(i * 11 + q) * 1.1, 0, ['#5a6f35', '#4a6030', '#6b7c3e'][i % 3], 1]); }
        if (t - senB[sida] < 13 + sl(i * 4.1) * 15) continue; senB[sida] = t;
        const lang = 8.5 + sl(i) * 3.5;                       // trädäck: 6–9 m rakt ut från stranden
        modell.bryggLinjer.push([sx + nx * 2.5, sy + ny * 2.5, sx - nx * lang, sy - ny * lang, 2.2 + sl(i + 3) * .8]);
        if (sl(i * 1.9 + 4) < .74) { const s2 = sl(i + 9) < .5 ? 3.6 : -3.6; modell.batar.push([sx - nx * (lang * .62) + ux * s2, sy - ny * (lang * .62) + uy * s2, Math.atan2(ny, nx) * 180 / Math.PI + (sl(i + 6) - .5) * 10, 3.2 + sl(i + 12) * 1.4]); }
      }
    }
    const TAKT = ['#c9cdd0', '#a5a9ab', '#8d9296', '#b5aca0', '#d6d9da', '#979088'], VAGT = ['#f4f2ec', '#e3dccd', '#d2c8b5', '#c2b59f', '#d8dad6', '#b8b5aa', '#e9e3d6'], R = modell.radhus;
    modell.hus.forEach((h, i) => {
      if (!h[9] || !h[9].villa || (R && Math.hypot(h[0] - R.mitt[0], h[1] - R.mitt[1]) < 110)) return;
      let d = 1e9; for (const [a, b2] of M) d = Math.min(d, Math.hypot(h[0] - a, h[1] - b2)); if (d > 105) return;
      h[9] = { ...h[9], tak: TAKT[Math.floor(sl(i * 5.3 + 1) * TAKT.length)], vagg: VAGT[Math.floor(sl(i * 3.1 + 7) * VAGT.length)] };
      h[2] *= .93 + sl(i + 61) * .1; h[3] *= .93 + sl(i + 62) * .1; h[4] += (sl(i + 63) - .5) * 4;
    });
  }

  const scen = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(30, 1, .1, 30);

  await andas(); performance.mark('karta:0');
  /* ---------- Himmel att spegla: kvällsljus ---------- */
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#5b92cc'); gr.addColorStop(.34, '#9fc2e0'); gr.addColorStop(.49, '#eef0ea'); gr.addColorStop(.55, '#b4b9a6'); gr.addColorStop(1, '#5b6450');   // ljus sommarhimmel, ljus mark
    x.fillStyle = gr; x.fillRect(0, 0, 512, 256);
    const sol = x.createRadialGradient(140, 118, 2, 140, 118, 70);
    sol.addColorStop(0, 'rgba(255,236,200,1)'); sol.addColorStop(1, 'rgba(255,236,200,0)');
    x.fillStyle = sol; x.fillRect(0, 0, 512, 256);
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer);
    scen.environment = pm.fromEquirectangular(t).texture;
    pm.dispose(); t.dispose();
  }

  await andas(); performance.mark('karta:1');
  /* ---------- Rundad form för mark, vatten och sockel ---------- */
  const form = new THREE.Shape();
  {
    const w = B / 2, h = H / 2, r = RADIE;
    form.moveTo(-w + r, -h); form.lineTo(w - r, -h); form.quadraticCurveTo(w, -h, w, -h + r);
    form.lineTo(w, h - r); form.quadraticCurveTo(w, h, w - r, h); form.lineTo(-w + r, h);
    form.quadraticCurveTo(-w, h, -w, h - r); form.lineTo(-w, -h + r); form.quadraticCurveTo(-w, -h, -w + r, -h);
  }
  const plattYta = () => {
    const g = new THREE.ShapeGeometry(form, 32);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / B + .5, p.getY(i) / H + .5);
    g.rotateX(-Math.PI / 2);
    return g;
  };
  const aniso = renderer.capabilities.getMaxAnisotropy();

  // Marken
  const basTex = new THREE.Texture(bas); basTex.colorSpace = THREE.SRGBColorSpace; basTex.anisotropy = aniso; basTex.needsUpdate = true;
  const mark = new THREE.Mesh(plattYta(), new THREE.MeshStandardMaterial({ map: basTex, roughness: .95, metalness: 0, envMapIntensity: .35 }));
  // Markslaget som en riktig plats: illustrationen avgör bara VAR det är gräs, skog, sand och hårdgjort – själva ytorna
  // ritas med riktiga material i meterskala. Gatorna kommer ur gatunätet (foto/karta-vagar.json): en klassbild i 0,38 m
  // per bildpunkt med R = körbanan, G = körbana + 2,5 m trottoar (båda svagt mjukade, så kanten blir ett avståndsfält:
  // skarp på alla avstånd, med kantsten precis utanför asfalten) och B = "här är bildens grå inte väg" (längs nätets gator
  // och under husen: bildens suddiga gator och husfläckar blir gräs). Bildens övriga grå ytor (industrigårdar, gator
  // som nätet saknar) blir hårdgjorda med skarp kant.
  const vagNat = await vagNatP;
  // Villagatan i nordost (bågen längs villorna vid udden med stickväg ner mot vattnet, gatan norrut och tvärgatan
  // västerut) saknas i vagar.py:s nät; spårad för hand ur karta-bas.jpg och utjämnad (Catmull-Rom).
  const extraVagar = (() => {
    const mjuk = (q) => {
      const ut = [];
      for (let i = 0; i < q.length - 1; i++) {
        const a = q[Math.max(0, i - 1)], b = q[i], c = q[i + 1], d = q[Math.min(q.length - 1, i + 2)];
        for (let t = 0; t < 1; t += .2) {
          const t2 = t * t, t3 = t2 * t, f = (k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
          ut.push(f(0), f(1));
        }
      }
      ut.push(...q[q.length - 1]); return ut;
    };
    return [
      [[1118, 0], [1138, 60], [1152, 110], [1160, 150], [1173, 200], [1187, 230], [1210, 260], [1240, 285], [1270, 300], [1290, 305], [1320, 300], [1350, 292], [1380, 280], [1410, 265], [1433, 250]],
      [[1290, 305], [1284, 335], [1280, 364]],
      [[988.5, 151.5], [1050, 143], [1100, 136], [1152, 128]],
    ].map((q) => ({ b: 5.5, p: mjuk(q) }));
  })();
  const PRAD = [[534, 133, 640, 45], [548, 149, 650, 64], [553, 155, 655, 70], [567, 171, 663, 91], [480, 181, 512, 154], [499, 208, 540, 174], [278, 545, 350, 488], [300, 560, 366, 505], [247, 27, 290, 9], [240, 318, 292, 278], [244, 190, 276, 152]];   // parkeringsraderna i illustrationen: x0, y0, x1, y1
  const markUni = { uKlass: { value: null }, uGrasT: { value: null }, uPlattT: { value: null }, uStenT: { value: null }, uMark: { value: new THREE.Vector2(modell.b * MPB, modell.h * MPB) } };
  {
    const KS = 2, KW = Math.round(modell.b * KS), KH = Math.round(modell.h * KS);
    const lager = (farg, rita) => {
      const c = document.createElement('canvas'); c.width = KW; c.height = KH;
      const x = c.getContext('2d'); x.scale(KS, KS); x.lineCap = x.lineJoin = 'round'; x.fillStyle = x.strokeStyle = farg; rita(x); return c;
    };
    const nat = { ...(vagNat || { vagar: [], ytor: [] }) };
    nat.vagar = [...(nat.vagar || []), ...extraVagar];
    const prader = (x, extra) => PRAD.forEach(([x0, y0, x1, y1]) => { x.lineWidth = (13 + extra) / MPB; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); });   // asfalt under de parkerade raderna
    const gator = (x, extra) => nat.vagar.forEach((v) => {
      if (v.gang && !extra) return;                                          // gångstråken: plattor utan asfalt och kantsten
      const p = v.p; x.lineWidth = (v.b + (v.gang ? Math.max(0, extra - 5) : extra)) / MPB; x.beginPath();
      for (let k = 0; k < p.length; k += 2) x[k ? 'lineTo' : 'moveTo'](p[k], p[k + 1]);
      x.stroke();
    });
    const ytor = (x, utat) => {
      x.beginPath();
      nat.ytor.forEach((r) => { for (let k = 0; k < r.length; k += 2) x[k ? 'lineTo' : 'moveTo'](r[k], r[k + 1]); x.closePath(); });
      x.fill('evenodd'); if (utat) { x.lineWidth = 2 * utat / MPB; x.stroke(); }
    };
    const R = lager('#f00', (x) => { gator(x, 0); ytor(x, 0); prader(x, 0); });
    const G = lager('#0f0', (x) => { gator(x, 5); ytor(x, 1); prader(x, 2); });
    const Bl = lager('#00f', (x) => {
      gator(x, 24);
      const d = 8 / MPB;
      modell.hus.forEach(([cx, cy, l, b, v, , , , , e]) => { if (e && e.bort) return; x.save(); x.translate(cx, cy); x.rotate(v * Math.PI / 180); x.fillRect(-(l + d) / 2, -(b + d) / 2, l + d, b + d); x.restore(); });
      x.lineWidth = d;
      modell.block.forEach((bl) => { if (bl.typ === 'mark') return; x.beginPath(); for (let k = 0; k < bl.p.length; k += 2) x[k ? 'lineTo' : 'moveTo'](bl.p[k], bl.p[k + 1]); x.closePath(); x.fill(); x.stroke(); });
    });
    const c = document.createElement('canvas'); c.width = KW; c.height = KH;
    const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, KW, KH);
    x.globalCompositeOperation = 'lighter';
    x.filter = 'blur(2px)'; x.drawImage(R, 0, 0); x.drawImage(G, 0, 0);
    x.filter = 'blur(5px)'; x.drawImage(Bl, 0, 0);
    const t = new THREE.CanvasTexture(c); t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter;
    markUni.uKlass.value = t;
    // fototexturer (Legohus, tex/): laddas efteråt; en vit 1 × 1 tills de finns (samma skuggare, ingen omkompilering)
    const vit = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); vit.needsUpdate = true;
    const tl = new THREE.TextureLoader();
    [['uGrasT', 'grasfoto'], ['uPlattT', 'marksten'], ['uStenT', 'sten']].forEach(([u, n]) => {
      markUni[u].value = vit;
      tl.load(`tex/${n}-diff.webp`, (tx) => { tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = aniso; markUni[u].value = tx; renderer.shadowMap.needsUpdate = true; });
    });
  }
  // drivande molnskuggor över marken (mjuka fläckar ur vågtexturens lågfrekventa kanal, glider långsamt med vinden)
  const molnUni = { uMoln: { value: 0 } };
  mark.material.onBeforeCompile = (sh) => {
    sh.uniforms.uTid = vattenUni.uTid; sh.uniforms.uVagM = vattenUni.uVag; sh.uniforms.uMoln = molnUni.uMoln;
    Object.assign(sh.uniforms, markUni, sjoMarkUni);
    sh.fragmentShader = `uniform float uTid, uMoln; uniform sampler2D uVagM; uniform sampler2D uKlass, uGrasT, uPlattT, uStenT, uSandT, uVatM; uniform vec2 uMark;
      float kAa(float v, float e) { float w = max(fwidth(v), 1e-4) * .7; return smoothstep(e - w, e + w, v); }
      ` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 kb = diffuseColor.rgb;                                       // illustrationen (linjär)
        vec3 kS = pow(max(kb, 0.), vec3(1. / 2.2));
        float lS = dot(kS, vec3(.3, .59, .11));
        vec2 m = vMapUv * uMark;                                          // meter
        vec3 K = texture2D(uKlass, vMapUv).rgb;
        float asf = kAa(K.r, .5), pav = kAa(K.g, .5), kant = kAa(K.r, .36) - asf;
        // bildens markslag: gräs, skog (mörkt grönt), sand, resten grått
        float gron = smoothstep(.012, .05, kS.g - max(kS.r, kS.b));
        float sand = smoothstep(.07, .14, kS.r - kS.b) * smoothstep(-.03, .01, kS.r - kS.g) * smoothstep(.4, .5, lS);
        float gra = (1. - gron) * (1. - sand);
        // (sjö) illustrationens gråa fläckar i gräs och på stränder: grått som omges av gräs eller sand (bilden
        // nedskalad ~50 m) och inte ligger vid hus eller gator tar omgivningens markslag
        vec3 kbB = pow(max(textureLod(map, vMapUv, 5.5).rgb, 0.), vec3(1. / 2.2));
        float lB = dot(kbB, vec3(.3, .59, .11));
        float gronB = smoothstep(.006, .04, kbB.g - max(kbB.r, kbB.b));
        float sandB = smoothstep(.05, .12, kbB.r - kbB.b) * smoothstep(-.04, .01, kbB.r - kbB.g) * smoothstep(.36, .46, lB);
        float fri = (1. - smoothstep(.2, .45, K.b)) * (1. - pav) * (1. - asf);
        // stränder: ljust grått-beige nära vattnet (inom ~25 m) är sand; sandfläckar mitt i gräset långt från vattnet blir gräs
        // (ett sammanhängande band längs vattnet där omgivningen är ljus strand, inga lösa fläckar inne på land)
        float naraV = smoothstep(.04, .3, textureLod(uVatM, vMapUv, 3.2).r);
        vec3 kbB2 = pow(max(textureLod(map, vMapUv, 4.5).rgb, 0.), vec3(1. / 2.2));
        float ljusB = smoothstep(.4, .52, dot(kbB2, vec3(.3, .59, .11))) * (1. - smoothstep(.08, .16, max(kbB2.r, max(kbB2.g, kbB2.b)) - min(kbB2.r, min(kbB2.g, kbB2.b))));
        sand = max(sand * mix(1. - smoothstep(.35, .6, gronB) * fri, 1., naraV), fri * ljusB * naraV);
        gra = (1. - gron) * (1. - sand);
        float flackG = gra * fri * smoothstep(.3, .6, gronB);
        float flackS = gra * fri * smoothstep(.3, .55, sandB) * (1. - flackG) * naraV;
        gron = max(gron, flackG); sand = max(sand, flackS); gra = (1. - gron) * (1. - sand);
        lS = mix(lS, max(lS, lB), flackG);
        // gårdarnas kant: markslaget ur en mjukad nivå av bilden (~1,5 m), så kanten blir jämn i stället för pixeltaggig
        vec3 kL = pow(max(textureLod(map, vMapUv, 2.).rgb, 0.), vec3(1. / 2.2));
        float graL = (1. - max(smoothstep(.012, .05, kL.g - max(kL.r, kL.b)), flackG)) * (1. - sand);
        float hard = kAa(graL, .5) * (1. - smoothstep(.25, .6, K.b)) * (1. - pav);
        hard *= smoothstep(52., 78., length((vMapUv - vec2(0.42729, 0.32632)) * vec2(1640.0, 920.0)));   // kring Terasshusen gräs, som i 3D-visaren
        float skog = gron * (1. - smoothstep(.25, .34, mix(lS, lB, .75)));   // ur den mjukade bilden: sammanhängande skogsbotten, inga prickar i ängen
        float pxm = max(fwidth(m.x), fwidth(m.y)), fjarr = smoothstep(.05, .22, pxm);   // meter per bildpunkt; långt bort: ingen upprepad fotostruktur (rutnät)
        mat2 vr = mat2(.866, .5, -.5, .866);                                        // två vridna skalor, så mönstret aldrig upprepas synligt
        float n1 = texture2D(uVagM, m / 260.).b, n2 = texture2D(uVagM, m / 71. + .3).b * .5 + texture2D(uVagM, vr * m / 113. + .6).b * .5;
        float n3 = mix(texture2D(uVagM, m / 9. + .7).b, n2, smoothstep(.04, .16, pxm));
        // gräsmatta: dämpat svenskt gräs, fläckvis torrare och mörkare, fotot i två skalor
        vec3 gf = texture2D(uGrasT, m / 2.6).rgb / vec3(.31, .227, .1), gf2 = texture2D(uGrasT, m / 9.3 + .37).rgb / vec3(.31, .227, .1);
        gf = mix(gf, vec3(1.), fjarr); gf2 = mix(gf2, vec3(1.), fjarr);
        vec3 Gr = mix(vec3(.066, .128, .03), vec3(.098, .155, .045), smoothstep(.35, .85, n1));
        Gr = mix(Gr, vec3(.052, .105, .028), smoothstep(.5, 1., n3) * .26);                 // mörkare, frodigare fläckar
        Gr *= (.88 + .24 * n2) * mix(vec3(1.), mix(gf, gf2, .4), .75);
        // skogsbotten: mossa, ris och barr; bildens skogsmönster ger variation under kronorna
        vec3 Fo = mix(vec3(.034, .066, .022), vec3(.05, .078, .03), smoothstep(.4, .75, n2)) * (.8 + .4 * n3);
        Fo = mix(Fo, kb * vec3(.5, .52, .42), .3) * mix(vec3(1.), gf, .3);
        vec3 c = mix(Gr, Fo, skog);
        // (sjö) sand: ren varm sand (tex/sand-diff, Poly Haven CC0) i två skalor, fuktig och mörkare närmast vattnet
        vec3 sdT = texture2D(uSandT, m / 1.8).rgb / vec3(.231, .176, .109), sdT2 = texture2D(uSandT, m / 6.3 + .41).rgb / vec3(.231, .176, .109);
        vec3 Sa = vec3(.43, .345, .22) * mix(vec3(1.), mix(sdT, sdT2, .35), .5) * (.92 + .16 * n2);
        float vatB = textureLod(uVatM, vMapUv, 2.5).r;
        Sa = mix(Sa, Sa * vec3(.56, .58, .62), smoothstep(.04, .3, vatB));
        // vanlig strand: gräs ända ner och en smal, oregelbunden stenkant i vattenbrynet; sand bara på riktiga badstränder
        // (där bildens ljusa strand är sammanhängande och bred)
        float bad = sand * smoothstep(.34, .5, ljusB) * smoothstep(.2, .5, sandB + ljusB * .6) * step(.86, vMapUv.x);
        c = mix(c, Sa, bad);
        float brynV = textureLod(uVatM, vMapUv, 1.6).r;
        float sten = smoothstep(.015, .16, brynV) * (1. - bad) * (1. - asf) * (1. - pav);
        c = mix(c, mix(vec3(.2, .19, .17), vec3(.33, .32, .295), smoothstep(.35, .7, texture2D(uVagM, m / 5.).b)) * (.85 + .3 * n3), sten * .9);
        // kullens gångar (ljust grus) och klippta slingor, som i illustrationen
        float kulle = step(.418, vMapUv.x) * step(vMapUv.x, .64) * step(.82, vMapUv.y);
        c = mix(c, c * vec3(1.16, 1.2, 1.02), kulle * gron);
        c = mix(c, vec3(.56, .54, .49), kulle * smoothstep(.7, .86, min(kS.r, min(kS.g, kS.b))) * (1. - pav) * (1. - asf));
        vec3 st = mix(texture2D(uStenT, m / 1.7).rgb / vec3(.168, .147, .105), vec3(1.), fjarr);
        vec3 Ah = mix(vec3(.2, .198, .188), vec3(.155, .156, .152), smoothstep(.3, .7, n2)) * mix(vec3(1.), st, .4) * (.9 + .2 * n3);   // gårdar: grå betong och äldre asfalt
        vec3 Pv = texture2D(uPlattT, m / 1.1).rgb / vec3(.136, .112, .086) * vec3(.17, .167, .16);   // trottoarens plattor
        vec3 As = vec3(.07, .072, .077) * mix(vec3(1.), st, .3) * (.88 + .24 * n3);         // asfalt
        c = mix(c, Ah, hard);
        c = mix(c, Pv, pav);
        c = mix(c, vec3(.27, .267, .255), kant);                                            // kantsten i granit
        c = mix(c, As, asf);
        // (sjö) under vattenbrynet (där vattnet är halvgenomskinligt) mörk våt sandbotten, inte illustrationens ljusa strandlinje
        c = mix(c, vec3(.06, .07, .062) * (.85 + .3 * n3), smoothstep(.12, .5, texture2D(uVatM, vMapUv).r) * (1. - asf) * (1. - pav));
        diffuseColor.rgb = c;
      }
      {
        vec2 mq = vMapUv * vec2(1.78, 1.) * .55 + uTid * vec2(.0042, .0017);
        float moln = smoothstep(.56, .8, texture2D(uVagM, mq).b * .65 + texture2D(uVagM, mq * 2.3 + .31).b * .35);
        diffuseColor.rgb *= 1. - .2 * moln * uMoln;
      }`);
  };
  mark.material.customProgramCacheKey = () => 'karta-mark-verklig';
  mark.receiveShadow = true;
  scen.add(mark);

  // Vattnet: vindkrusningar av riktiga vågtåg (räknade exakt, inga brusrutor),
  // himmelsspegling efter betraktningsvinkel, solglitter och ljusare grunt vatten vid stränderna.
  const vmTex = new THREE.Texture(vattenBild); vmTex.needsUpdate = true;
  // (sjö) markens sand och vattenmasken för den fuktiga sanden vid strandkanten
  const sjoMarkUni = { uSandT: { value: new THREE.DataTexture(new Uint8Array([188, 170, 140, 255]), 1, 1) }, uVatM: { value: vmTex } };
  sjoMarkUni.uSandT.value.needsUpdate = true;
  new THREE.TextureLoader().load('tex/sand-diff.webp', (tx) => { tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = aniso; sjoMarkUni.uSandT.value = tx; renderer.shadowMap.needsUpdate = true; });
  const vagTex = (() => {
    const N = 256, data = new Uint8Array(N * N * 4);
    let fro = 1234567; const rnd = () => ((fro = (fro * 16807) % 2147483647) / 2147483647);
    const vagor = [], lag = [];
    while (vagor.length < 30) {
      const kx = Math.round((rnd() * 2 - 1) * 14), ky = Math.round((rnd() * 2 - 1) * 14), kl = Math.hypot(kx, ky);
      if (kl < 2.5 || kl > 14) continue;
      vagor.push([kx, ky, 1 / Math.pow(kl, 1.5), rnd() * 6.2832]);
    }
    while (lag.length < 7) {
      const kx = Math.round((rnd() * 2 - 1) * 3), ky = Math.round((rnd() * 2 - 1) * 3), kl = Math.hypot(kx, ky);
      if (kl < 1 || kl > 3.2) continue;
      lag.push([kx, ky, 1 / kl, rnd() * 6.2832]);
    }
    const gx = new Float32Array(N * N), gy = new Float32Array(N * N), lo = new Float32Array(N * N);
    let max = 0, lmin = 1e9, lmax = -1e9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x;
      let sx = 0, sy = 0, l = 0;
      for (const [kx, ky, a, f] of vagor) { const sn = Math.sin(6.2832 * (kx * u + ky * v) + f) * a; sx -= sn * kx; sy -= sn * ky; }
      for (const [kx, ky, a, f] of lag) l += Math.cos(6.2832 * (kx * u + ky * v) + f) * a;
      gx[i] = sx; gy[i] = sy; lo[i] = l;
      max = Math.max(max, Math.abs(sx), Math.abs(sy)); lmin = Math.min(lmin, l); lmax = Math.max(lmax, l);
    }
    for (let i = 0; i < N * N; i++) {
      data[i * 4] = 127.5 + 127.5 * gx[i] / max; data[i * 4 + 1] = 127.5 + 127.5 * gy[i] / max;
      data[i * 4 + 2] = 255 * (lo[i] - lmin) / (lmax - lmin); data[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
    return t;
  })();
  const vattenUni = {
    uVag: { value: vagTex },
    uMask: { value: vmTex }, uTid: { value: 0 }, uGlans: { value: new THREE.Vector3(-.35, .42, -1).normalize() },
    uStorlek: { value: new THREE.Vector2(B, H) }, uRadie: { value: RADIE }, uNatt: { value: 0 }, uSolFarg: { value: new THREE.Color(1, .9, .74) }, uGyllen: { value: 0 },
    uSpegel: { value: null }, uSpegelM: { value: new THREE.Matrix4() },
    uFilm: { value: null }, uFilmPa: { value: 0 },
    uSjoDjup: { value: null }, uDjupPa: { value: 0 },
  };
  // sjödjupet (verktyg/karta-stil.py, som Bygg onlines "Vid sjön"): grunt vid stränderna, djupt ute på fjärden.
  // Laddas efteråt; utan det ser vattnet ut som förut.
  laddaBild('foto/karta-sjodjup.png?v=1').then((b) => {
    const t = new THREE.Texture(b); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    vattenUni.uSjoDjup.value = t; vattenUni.uDjupPa.value = 1;
    hav.uniforms.uDjup.value = t; hav.uniforms.uDjupPa.value = 1;
  }).catch(() => {});
  const vattenGeo = new THREE.PlaneGeometry(B, H); vattenGeo.rotateX(-Math.PI / 2);
  // ETT hav (havet.js): samma skuggare, vågor, färger, sol och klocka som radhusvisaren, räknat i meter i radens ram
  // (hav.satKarta när raden står på plats) – kartans vatten är samma hav, på samma ställe, som visarens
  const hav = sjoVatten(THREE, { renderer, latt: mobil, karta: { mask: vmTex, storlek: [B, H], radie: RADIE } });
  vattenUni.uSpegelM = hav.uniforms.uSpegelM;
  const vatten = new THREE.Mesh(vattenGeo, hav.material);
  // himlakupolen (radhus-himmel.js): tonas in när kameran flyger ned mot raden, så att himlen och molnen är visarens
  const himmel = skapaHimmel(THREE, { scen });
  himmel.horisont.visible = false; himmel.kupol.visible = false; himmel.uniforms.uAlfa.value = 0;
  { const m = himmel.kupol.material; m.depthWrite = false; m.blending = THREE.CustomBlending;   // ritas först (bland de opaka), tonas med alfa
    m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
  const himRam = new THREE.Matrix3();                // kartans värld -> radens ram: solen och molnen står där de står i visaren
  { const m = himmel.kupol.material; m.uniforms.uRam = { value: himRam }; m.vertexShader = m.vertexShader.replace('varying vec3 vD;', 'varying vec3 vD; uniform mat3 uRam;').replace('vD = position;', 'vD = uRam * position;');
    // filmens låga vyer ser bara himlens nedersta, bleka band: där dras den klarblå himlen och molnen ned mot ett tunt, varmt dis (uLyft);
    // i flygningen till visaren går den tillbaka till visarens egen himmel
    himmel.uniforms.uLyft = m.uniforms.uLyft = { value: 0 };
    m.fragmentShader = m.fragmentShader.replace('uniform float uGlod,', 'uniform float uLyft, uGlod,').replace('vec3 d = normalize(vD);', 'vec3 d = normalize(vD); d = normalize(vec3(d.x, d.y > 0. ? d.y * (1. + 1.9 * uLyft) + .07 * uLyft * smoothstep(0., .05, d.y) : d.y, d.z));')
      .replace('vec3 hor = mix(uHorB, uHorS, pow(mot, 2.2));', 'vec3 hor = mix(uHorB, uHorS, pow(mot, 2.2)) * mix(vec3(1.), vec3(1.3, 1.22, 1.1), uLyft);')
      .replace('vec3 mc = mix(uMoSk, uMoLj, ljus);', 'vec3 mc = mix(uMoSk, uMoLj, max(ljus, .55 * uLyft)) * (1. + .5 * uLyft);'); }
  vatten.position.y = .0006;
  scen.add(vatten);
  const film = vattenFilm(THREE); vattenUni.uFilm.value = film.tex; vattenUni.uFilmPa = film.redo;
  let filmSpelar = false;
  // Spegelkamera (som three.js Reflector): scenen speglas i vattenytan i halv upplösning, sneda klipp tar bort allt under ytan
  // 2 halv upplösning varannan bildruta, 1 en tredjedel var tredje, 0 en fjärdedel var sjätte: den sänks när kartan går trögt
  // men försvinner aldrig. Bilden ligger fast i världen (uSpegelM sparas med den), så glesare omritning syns inte som ryck
  let kvalitet = 2, spegelN = 13;
  const spegelRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
  vattenUni.uSpegel.value = spegelRT.texture; hav.uniforms.uSpegel.value = spegelRT.texture;
  const spegelKam = new THREE.PerspectiveCamera(), spegelRot = new THREE.Matrix4(), spegelVy = new THREE.Vector3(), spegelMal = new THREE.Vector3();
  const spegelPlan = new THREE.Plane(), spegelK = new THREE.Vector4(), spegelQ = new THREE.Vector4(), spegelStorlek = new THREE.Vector2();
  function spegla() {
    const h = vatten.position.y;
    renderer.getDrawingBufferSize(spegelStorlek);
    const f = [.25, .34, mobil ? .4 : .5][kvalitet], w = Math.max(2, Math.round(spegelStorlek.x * f)), hh = Math.max(2, Math.round(spegelStorlek.y * f));
    if (spegelRT.width !== w || spegelRT.height !== hh) spegelRT.setSize(w, hh);
    spegelVy.setFromMatrixPosition(kamera.matrixWorld);
    spegelRot.extractRotation(kamera.matrixWorld);
    spegelMal.set(0, 0, -1).applyMatrix4(spegelRot).add(spegelVy);
    spegelKam.position.set(spegelVy.x, 2 * h - spegelVy.y, spegelVy.z);
    spegelMal.y = 2 * h - spegelMal.y;
    spegelKam.up.set(0, 1, 0).applyMatrix4(spegelRot); spegelKam.up.y *= -1;
    spegelKam.lookAt(spegelMal);
    spegelKam.near = kamera.near; spegelKam.far = kamera.far;
    spegelKam.updateMatrixWorld();
    spegelKam.projectionMatrix.copy(kamera.projectionMatrix);
    vattenUni.uSpegelM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(spegelKam.projectionMatrix).multiply(spegelKam.matrixWorldInverse);
    spegelPlan.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, h, 0)).applyMatrix4(spegelKam.matrixWorldInverse);
    spegelK.set(spegelPlan.normal.x, spegelPlan.normal.y, spegelPlan.normal.z, spegelPlan.constant);
    const P = spegelKam.projectionMatrix.elements;
    spegelQ.set((Math.sign(spegelK.x) + P[8]) / P[0], (Math.sign(spegelK.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    spegelK.multiplyScalar(2 / spegelK.dot(spegelQ));
    P[2] = spegelK.x; P[6] = spegelK.y; P[10] = spegelK.z + 1 - .00005; P[14] = spegelK.w;
    const bort = [vatten, varld && varld.grupp, ...(kvalitet < 2 ? utanSpegel : [])].filter((o) => o && o.visible); bort.forEach((o) => { o.visible = false; });
    const fore = renderer.getRenderTarget();
    renderer.setRenderTarget(spegelRT); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scen, spegelKam);
    renderer.setRenderTarget(fore);
    bort.forEach((o) => { o.visible = true; });
  }
  let varld = null; const utanSpegel = [];           // smått som inte syns i en låg spegling: bilar, trädgårdssaker

  await andas(); performance.mark('karta:2');
  /* ---------- Sockel med guldlist och mjuk skugga ---------- */
  const sockelGeo = new THREE.ExtrudeGeometry(form, { depth: TJOCK, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 6, curveSegments: 32 });
  sockelGeo.rotateX(Math.PI / 2);
  // Kanten som ett arkitektmodellsnitt: tunn grästorv, mörk matjord, sandigt lager och grå berggrund (färg efter höjden)
  const snittMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0, envMapIntensity: .5 });
  snittMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vSnY; varying vec3 vSnP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSnY = position.y; vSnP = position;');
    sh.fragmentShader = 'varying float vSnY; varying vec3 vSnP;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float y = -vSnY, v = sin(vSnP.x * 61. + vSnP.z * 47.) * .0025 + sin(vSnP.x * 173. - vSnP.z * 131.) * .0012;   // mjukt vågiga lagergränser
        vec3 c = vec3(.16, .27, .09);                                                     // grästorv (dämpad, som marken ovanpå)
        c = mix(c, vec3(.27, .2, .14), smoothstep(.0085, .0105, y + v));                   // matjord
        c = mix(c, vec3(.55, .45, .32), smoothstep(.026, .029, y + v * 1.4));               // sand och grus
        c = mix(c, vec3(.38, .37, .36), smoothstep(.05, .054, y + v * 1.8));                // berggrund
        c *= .82;
        diffuseColor.rgb = c;
      }`);
  };
  snittMat.customProgramCacheKey = () => 'karta-snitt';
  const sockel = new THREE.Mesh(sockelGeo, [new THREE.MeshStandardMaterial({ color: 0x4a5634, roughness: .95 }), snittMat]);
  sockel.position.y = -.0128;
  scen.add(sockel);
  const listGeo = new THREE.ExtrudeGeometry(form, { depth: .006, bevelEnabled: false, curveSegments: 32 });
  listGeo.rotateX(Math.PI / 2);
  const list = new THREE.Mesh(listGeo, new THREE.MeshStandardMaterial({ color: 0xc4a46c, roughness: .28, metalness: .9 }));
  list.scale.set(1.013, 1, 1.013); list.position.y = -TJOCK - .006;            // guldlisten som fot under snittet
  scen.add(list);
  {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(22,44,62,.46)'); gr.addColorStop(.45, 'rgba(22,44,62,.22)'); gr.addColorStop(1, 'rgba(22,44,62,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    const sk = new THREE.Mesh(new THREE.PlaneGeometry(B * 1.5, H * 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    sk.rotation.x = -Math.PI / 2; sk.position.set(.07, -TJOCK - .11, .06);   // mjuk fallskugga: plattan svävar som en modell
    scen.add(sk);
  }

  await andas(); performance.mark('karta:3');
  /* ---------- Gemensamt: när en sak reser sig ---------- */
  const slump = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  // vågen går ut från bruket, där filmen börjar, längs kanalen mot marinan och vidare till norra delen
  const fordrojning = (px, py, i) => Math.min(1.1, Math.hypot(px - 230, py - 380) / 1250 * 1.1) + slump(i) * .1;
  const studs = (t) => { if (t <= 0) return 0; if (t >= 1) return 1; const s = 1.7, u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
  const vaxt = (pop, d) => studs((pop - d) / .32);

  await andas(); performance.mark('karta:4');
  /* ---------- Hus, kvarter och hallar: illustrationens färger och takformer (karta-stil.js) ----------
     Varje hus har taket, fasaden, takformen och våningarna som illustrationen visar (verktyg/karta-stil.py).
     Skalenliga i höjd, som Terasshusen bredvid. */
  const stil = skapaKartStil(THREE, { renderer, illustration: illBild });
  stil.mat.bildTak = stil.mat.fargTak;              // taken i palettens ljusa färg (inte bildens gråa pixlar)
  stil.mat.hallVagg.color.set(0xdadddd); stil.mat.fargTak.color.set(0xd2d3d1);
  stil.mat.husTak.envMapIntensity = .12; stil.mat.husTak.roughness = .95; stil.mat.husTak.color.set(0xfff6ea);   // ljusgrå pannor, inte himmelsblå
  const kartRam = { lok: (px, py) => [X(px), Z(py)], m: S, meter: SM, vrid: 0, y0: 0, b: modell.b, h: modell.h };
  const husB = byggKartHus(THREE, stil, modell.hus, kartRam);
  husB.mesher.forEach((m) => scen.add(m));
  const hus = husB.former.map((h, k) => ({ ...h, f: fordrojning(modell.hus[h.i][0], modell.hus[h.i][1], h.i), k }));
  const block = byggKartKvarter(THREE, stil, modell.block, kartRam).map(({ mesh, form, index }) => {
    mesh.scale.y = .001; scen.add(mesh);
    let sx = 0, sy = 0; const p = modell.block[index].p; for (let k = 0; k < p.length; k += 2) { sx += p[k]; sy += p[k + 1]; }
    return { m: mesh, p, f: fordrojning(sx / (p.length / 2), sy / (p.length / 2), index + 999), form, x: X(sx / (p.length / 2)), z: Z(sy / (p.length / 2)) };
  });

  // Hallarnas tak: rader av taklyktor och – på den största hallen – solceller längs sydvästra kanten, som i illustrationen.
  // Läggs som barn till hallens mesh (reser sig med den), ett ritanrop per hall.
  const iYta = (p, x, y) => { let inne = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inne = !inne; return inne; };
  const langsta = (p) => { let L = 0, u = [1, 0]; for (let k = 0; k < p.length; k += 2) { const n = (k + 2) % p.length, dx = p[n] - p[k], dy = p[n + 1] - p[k + 1], l = Math.hypot(dx, dy); if (l > L) { L = l; u = [dx / l, dy / l]; } } return u; };
  const ramYta = (p, u) => { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < p.length; k += 2) { const a = p[k] * u[0] + p[k + 1] * u[1], b = -p[k] * u[1] + p[k + 1] * u[0]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } return [a0, a1, b0, b1]; };
  {
    const takMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .15, envMapIntensity: .9 });
    // solcellsfältet ligger innanför den stora hallens sydvästra takkant (illustrationen): kantens två hörn i bildpunkter
    const SOL = { a: [217, 487], b: [284, 433] }, sL = Math.hypot(SOL.b[0] - SOL.a[0], SOL.b[1] - SOL.a[1]), su = [(SOL.b[0] - SOL.a[0]) / sL, (SOL.b[1] - SOL.a[1]) / sL], sn = [su[1], -su[0]];
    block.filter((b) => b.form.typ === 'hall' || b.form.typ === 'kvarter').forEach((b, bi) => {
      const hall = b.form.typ === 'hall';
      const p = b.p, u = langsta(p), [a0, a1, b0, b1] = ramYta(p, u), delar = [], yT = b.form.hojd, bp = 1 / MPB;
      const sol = hall && iYta(p, 240, 440);
      const ligg = (px, py, ax, w, h, d, farg, lut = 0) => {  // mitt i bildpunkter, riktning ax, mått i meter; bara helt innanför takkanten
        const hw = (w / 2 + 2) * bp, hd = (d / 2 + 2) * bp;
        for (const [sa, sc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) if (!iYta(p, px + ax[0] * sa * hw - ax[1] * sc * hd, py + ax[1] * sa * hw + ax[0] * sc * hd)) return;
        const g = new THREE.BoxGeometry(w * SM, h * SM, d * SM); if (lut) g.rotateX(lut);
        delar.push([g.rotateY(-Math.atan2(ax[1], ax[0])).translate(X(px), yT + (h / 2 + (lut ? .5 : 0)) * SM, Z(py)), farg]);
      };
      const iSol = (x, y) => { const dx = x - SOL.a[0], dy = y - SOL.a[1], a = dx * su[0] + dy * su[1]; return sol && a > -12 && a < sL + 12 && Math.abs(dx * sn[0] + dy * sn[1]) < 56; };
      // takduken: våder med en tunn fog var sjunde meter, och på kvarteren frånluftshuvar och ett litet fläktrum
      for (let c = b0 + 4 * bp, i = 0; c < b1; c += 7 * bp, i++) for (let a = a0 + 4 * bp; a < a1; a += 6 * bp) { const x = a * u[0] - c * u[1], y = a * u[1] + c * u[0]; if (!iSol(x, y)) ligg(x, y, u, 6, .035, .12, hall ? 0xc3c9cd : 0x9aa2a8); }
      if (!hall) for (let c = b0 + 7 * bp, i = 0; c < b1; c += 11 * bp) for (let a = a0 + 8 * bp; a < a1; a += 13 * bp, i++) {
        const q = slump(bi * 31 + i * 7.3), x = (a + (q - .5) * 5 * bp) * u[0] - c * u[1], y = (a + (q - .5) * 5 * bp) * u[1] + c * u[0];
        if (q < .16) { ligg(x, y, u, 4.2, 1.7, 2.6, 0xb9c0c5); ligg(x, y, u, 4.5, 1.78, 2.9, 0x8f989e); } else if (q < .5) { ligg(x, y, u, .9, .8, .9, 0xc9cfd3); ligg(x, y, u, 1.15, .86, 1.15, 0x7f888f); } else if (q < .66) ligg(x, y, u, 1.5, .45, 1.5, 0x8fb0c6);
      }
      if (hall) for (let c = b0 + 9 * bp; c < b1 - 6 * bp; c += 17 * bp) for (let a = a0 + 12 * bp; a < a1 - 8 * bp; a += 21 * bp) {
        const x = a * u[0] - c * u[1], y = a * u[1] + c * u[0]; if (iSol(x, y)) continue;
        ligg(x, y, u, 11, 1.1, 2.6, 0xdfe3e5); ligg(x, y, u, 10.2, 1.5, 1.9, 0x6f93ad);          // sarg och glas
      }
      if (sol) for (let k = 0; k < 5; k++) for (let j = 0; j < 7; j++) {   // fem fält med sju rader
        const a = (7 + k * 17.5) , c = 9 + j * 6, x = SOL.a[0] + su[0] * a + sn[0] * c, y = SOL.a[1] + su[1] * a + sn[1] * c;
        ligg(x, y, su, 11.6, .12, 3.9, 0x14213a, .14);
      }
      if (!delar.length) return;
      const m = new THREE.Mesh(sla(delar), takMat); m.receiveShadow = true; b.m.add(m);
    });
  }
  // Parkerade bilar på områdets parkeringar (instansade, stilla): ytorna ur illustrationen
  const bilData = [];
  let bilar = null;
  {
    const bp = 1 / MPB, satt = (x, y, dx, dy, i) => { if (slump(i * 1.7 + 41) < .12 + .62 * slump(Math.floor(i / 5) * 3.3 + 2) && inom(x, y, 5)) bilData.push([X(x), Z(y), -Math.atan2(dy, dx) + (slump(i + 13) < .5 ? Math.PI : 0), fordrojning(x, y, i + 6000)]); };
    let nr = 0;
    PRAD.forEach(([x0, y0, x1, y1]) => {
      const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
      for (let t = 0; t < L; t += 2.7 * bp) satt(x0 + ux * t, y0 + uy * t, -uy, ux, ++nr);
    });
    // en bil: avsmalnande kaross i två steg, glashytt med tak och stolpar, fyra hjul, strålkastare och bakljus (~200 trianglar)
    const kil = (a, t) => { const q = new THREE.BoxGeometry(1, 1, 1), P = q.attributes.position;   // låda med olika stor botten och topp: [x0, x1, halv bredd, y]
      for (let i = 0; i < P.count; i++) { const r = P.getY(i) > 0 ? t : a; P.setXYZ(i, P.getX(i) > 0 ? r[1] : r[0], r[3], Math.sign(P.getZ(i)) * r[2]); } return q; };
    const bilGeo = (suv) => {
      const h = suv ? .16 : 0, bak = suv ? -2.12 : -1.72, takB = suv ? -1.95 : -1.1, D = [], V = 0xffffff;
      D.push([kil([-2.02, 2.06, .78, .24], [-2.2, 2.22, .88, .6 + h]), V], [kil([-2.2, 2.22, .88, .6 + h], [-2.12, 2.02, .8, .93 + h]), V]);
      D.push([kil([bak, 1.12, .77, .93 + h], [takB, .28, .6, 1.4 + h]), 0x1b242b], [kil([takB - .06, .34, .63, 1.39 + h], [takB + .06, .2, .56, 1.47 + h]), V]);
      for (const x of suv ? [-.5, -1.45] : [-.45]) D.push([kil([x - .06, x + .06, .785, .93 + h], [x - .05, x + .05, .615, 1.4 + h]), V]);
      for (const x of [-1.36, 1.38]) for (const z of [-.78, .78]) D.push([new THREE.CylinderGeometry(.34, .34, .24, 9).rotateX(Math.PI / 2).translate(x, .34, z), 0x15181b], [new THREE.CylinderGeometry(.19, .19, .26, 6).rotateX(Math.PI / 2).translate(x, .34, z), 0xa9afb3]);
      D.push([kil([2.1, 2.235, .8, .62 + h], [2.1, 2.2, .78, .74 + h]), 0xf7fbff], [kil([-2.225, -2.1, .8, .64 + h], [-2.19, -2.1, .78, .78 + h]), 0xc01818]);
      return sla(D);
    };
    const bm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .15, envMapIntensity: .9 });
    const L = [0xf2f3f3, 0xe4e6e7, 0xc4c9cc, 0x9aa1a6, 0x6b7277, 0x33383d, 0x1d2124, 0x2b4a72, 0x5f7f98, 0x7a2a26, 0xb9ae98, 0x4d5d4c];
    bilar = [0, 1].map((suv) => {
      const lista = bilData.filter((b, i) => (slump(i + 5) < .45) === !!suv), m = new THREE.InstancedMesh(bilGeo(suv), bm, Math.max(1, lista.length));
      lista.forEach((b, i) => m.setColorAt(i, new THREE.Color(L[Math.floor(slump(b[0] * 91 + b[1] * 57 + 3) * L.length)])));
      m.userData.lista = lista; m.count = lista.length; m.castShadow = true; m.frustumCulled = false; scen.add(m); utanSpegel.push(m); return m;
    });
  }
  const satBilar = (pop) => {
    const m4 = new THREE.Matrix4(), qb = new THREE.Quaternion(), yb = new THREE.Vector3(0, 1, 0), pb = new THREE.Vector3(), sb = new THREE.Vector3();
    bilar.forEach((m) => {
      m.userData.lista.forEach(([x, z, r, f], i) => { const g = Math.min(1, Math.max(0, vaxt(pop, f))), k = g < .02 ? 0 : SM * 1.06 * g, u = slump(x * 37 + z * 83); m.setMatrixAt(i, m4.compose(pb.set(x, 0, z), qb.setFromAxisAngle(yb, r + (u - .5) * .07), sb.set(k * (.88 + u * .18), k * (.95 + slump(u * 9) * .12), k * (.94 + u * .08)))); });
      m.instanceMatrix.needsUpdate = true;
    });
  };

  await andas(); performance.mark('karta:5');
  /* ---------- Terasshusen: de nio radhusen vid kajen, skalenliga efter radhus-data.js ----------
     Byggs i radens eget system (meter: x längs raden från Hus 1:s hörn, y upp, z från gatan mot vattnet)
     och placeras med en enda transform – samma som den detaljerade 3D-modellen kan använda. */
  const RH = modell.radhus;
  let radhus = null, radhusGlas = null, radhusTraff = null;
  if (RH) {
    const { b: RB, d: RD, n: RN } = RH;
    const [z3a, z3b] = RH.plan.z3, golv2 = RH.plan.golv[2], nock = RH.plan.nock, takfot = RH.plan.fot;
    const delar = [], glas = [];
    const ruta = (lista, x0, x1, y0, y1, z0, z1, farg) => lista.push([new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), farg]);
    // Förenklad kopia av den riktiga modellen (radhus-ute.js, mått ur radhus-data.js via karta-modell.json): samma
    // volymer, öppningar och utemiljö, men lådor i tre ritanrop. Står på samma höjd som den detaljerade modellen
    // (lyft L = 0,32: kajen −0,30 → 0,02, däcket 0,15 → 0,47), så bytet nära håll inte hoppar.
    const L = .32, rack = [];
    const PUTS = 0xf1efea, MORK = 0x2b2e31, GLAS = 0x3d5866, DACK = 0x93653f, SKARM = 0x8a5a33, TAKF = 0x5d6166, FALS = 0x80868b, SKTAK = 0x50555a;
    const fonst = (x0, x1, y0, y1, z, ut, dorr) => {           // fönster/dörr i fasaden z (ut = ±1 utåt): mörk karm + glas
      ruta(delar, x0 - .07, x1 + .07, y0 - .07, y1 + .07, z - ut * .02, z + ut * .025, MORK);
      ruta(glas, x0, x1, y0, y1, Math.min(z, z + ut * .045), Math.max(z, z + ut * .045), dorr ? MORK : GLAS);
    };
    const rund = (cx, cy, z, r, axel) => {                     // runt fönster (karm + glas); axel 'z' i fasaden, 'x' i gaveln
      const karm = new THREE.CylinderGeometry(r + .1, r + .1, .05, 24), g = new THREE.CylinderGeometry(r, r, .07, 24);
      [karm, g].forEach((q) => { if (axel === 'z') q.rotateX(Math.PI / 2); else q.rotateZ(Math.PI / 2); q.translate(axel === 'z' ? cx : z, cy, axel === 'z' ? z : cx); });
      delar.push([karm, MORK]); glas.push([g, GLAS]);
    };
    const lut = Math.atan2(nock - takfot, z3b - z3a), takL = (z3b - z3a) / Math.cos(lut) + 2 * .35;
    const takdel = (x0, x1, y, h, farg) => {                  // låda längs takfallet (pulpet, nocken mot gatan)
      const g = new THREE.BoxGeometry(x1 - x0, h, takL); g.rotateX(lut).translate((x0 + x1) / 2, L + (nock + takfot) / 2 + y, (z3a + z3b) / 2); delar.push([g, farg]);
    };
    for (let k = 0; k < RN; k++) {
      const x0 = k * RB, x1 = x0 + RB, e = .02, G = (u) => x0 + u;
      ruta(delar, x0 + e, x1 - e, L, L + golv2 - .3, 0, RD, PUTS);                           // två våningar, fullt djup
      ruta(delar, x0 + e, x1 - e, L + golv2 - .3, L + golv2, -.08, RD + .08, 0xe2dfd8);        // bjälklagskant = terrassgolv
      ruta(delar, x0 + e, x1 - e, L + golv2, L + takfot, z3a, z3b, PUTS);                     // indragen takvåning
      // läsbarhet på håll: ljusgrå sockel och fogband mellan husen på båda fasaderna (som skiljeväggarna i modellen)
      ruta(delar, x0 + e, x1 - e, L - .3, L + .15, -.03, RD + .03, 0x8f8c86);
      if (k) for (const [za, zb] of [[-.05, .02], [RD - .02, RD + .05]]) ruta(delar, x0 - .08, x0 + .08, L, L + golv2 - .3, za, zb, 0x9d9a93);
      takdel(x0 + e, x1 - e, .1, .16, TAKF);                                                  // pulpettak i plåt …
      for (let fx = x0 + .25; fx < x1 - .1; fx += .45) takdel(fx - .025, fx + .025, .21, .06, FALS);   // … med stående falsar
      // vattensidan: glasparti med skärmtak, sovrumsfönster, glasdörr och runt fönster i takvåningen
      fonst(G(1.1), G(4.3), L + .15, L + 2.5, RD, 1);
      ruta(delar, G(.9), G(4.5), L + 2.7, L + 2.78, RD, RD + 1.2, SKTAK);
      fonst(G(1.0), G(2.05), L + 4.0, L + 5.15, RD, 1); fonst(G(3.45), G(4.5), L + 4.0, L + 5.15, RD, 1);
      fonst(G(2.65), G(3.55), L + golv2, L + golv2 + 2.15, z3b, 1);
      rund(G(1.5), L + golv2 + 1.3, z3b + .01, .75, 'z');
      // gatusidan: entrédörr med skärmtak, fönster, takvåningens fönster och dörr ut till gatuterrassen
      fonst(G(.85), G(1.85), L + .15, L + 2.25, 0, -1, true);
      ruta(delar, G(.55), G(2.15), L + 2.45, L + 2.53, -1.0, 0, SKTAK);
      fonst(G(3.1), G(4.6), L + 1.0, L + 2.3, 0, -1);
      fonst(G(.95), G(2.4), L + 3.95, L + 5.15, 0, -1); fonst(G(3.6), G(4.6), L + 3.95, L + 5.15, 0, -1);
      fonst(G(.95), G(2.35), L + golv2 + .8, L + golv2 + 2.1, z3a, -1); fonst(G(3.6), G(4.5), L + golv2, L + golv2 + 2.1, z3a, -1);
      // glasräcken på båda terrasserna: glas (genomskinligt) med ljus överliggare
      for (const [za, zb] of [[RD - .06, RD - .02], [.02, .06]]) {
        ruta(rack, x0 + .05, x1 - .05, L + golv2, L + golv2 + 1.05, za, zb, 0xcfe3e6);
        ruta(delar, x0 + .03, x1 - .03, L + golv2 + 1.05, L + golv2 + 1.1, za - .02, zb + .02, 0xd9dcdc);
      }
      // uteplatsen: trädäck över kajen, trappsteg, planteringslåda, träskärm av liggande ribbor mot grannen
      ruta(delar, x0 + e, x1 - e, .02, L + .15, RD, RD + 3, DACK);
      ruta(delar, G(2.0), G(3.6), .02, L - .07, RD + 3, RD + 3.45, 0xb58a5e);
      ruta(delar, G(.3), G(1.3), L + .15, L + .6, RD + 2.35, RD + 2.85, 0x6b6e70);
      ruta(delar, G(.35), G(1.25), L + .6, L + .95, RD + 2.4, RD + 2.8, 0x3c5a2c);
      if (k) {
        ruta(delar, x0 - .05, x0 + .05, L + .15, L + 2.45, RD + .15, RD + .23, SKARM);
        ruta(delar, x0 - .05, x0 + .05, L + .15, L + 2.45, RD + 2.67, RD + 2.75, SKARM);
        for (let y = L + .3; y < L + 2.4; y += .12) ruta(delar, x0 - .035, x0 + .035, y, y + .07, RD + .2, RD + 2.7, SKARM);
      }
    }
    // gavelfönster och gavlarnas runda fönster (Hus 1 och 9)
    for (const [gx, ut] of [[0, -1], [RN * RB, 1]]) {
      for (const [u, y0] of [[6, L + .9], [5, L + 3.95]]) { ruta(delar, gx - .03, gx + .03, y0 - .07, y0 + 1.27, u - .07, u + .97, MORK); ruta(glas, gx - .045, gx + .045, y0, y0 + 1.2, u, u + .9, GLAS); }
      rund(5.2, L + golv2 + 1.35, gx + ut * .01, .6, 'x');
    }
    // kajen: träplankor (tvärs, med fogar) och lodrät träkant ner i vattnet; lyktstolpar vid varannan gräns
    ruta(delar, 0, RN * RB, -.6, .02, RD + 3, RD + 7, 0xc29f73);
    for (let x = .3; x < RN * RB; x += .62) ruta(delar, x, x + .025, .02, .024, RD + 3, RD + 7, 0x6d5338);
    ruta(delar, 0, RN * RB, -.9, .03, RD + 6.96, RD + 7.02, 0xc9a46a);
    for (let k = 0; k <= RN; k += 2) {
      ruta(delar, k * RB - .06, k * RB + .06, .02, 3.3, RD + 3.6, RD + 3.72, 0x2a3138);
      ruta(glas, k * RB - .14, k * RB + .14, 3.3, 3.7, RD + 3.52, RD + 3.8, 0xfff1d0);
    }
    const rhMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, envMapIntensity: .5 });
    const glasMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .3, envMapIntensity: 1.2, emissive: 0xffb86a, emissiveIntensity: 0 });
    radhus = new THREE.Group();
    const kropp1 = new THREE.Mesh(sla(delar), rhMat), glas1 = new THREE.Mesh(sla(glas), glasMat);
    const rack1 = new THREE.Mesh(sla(rack), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .32, roughness: .08, metalness: .1, envMapIntensity: 1.2, depthWrite: false }));
    // raden kastar skugga på marken men tar inte emot skugga: skuggkartan (~0,4 m per texel över hela kartan) ger
    // annars rutigt självskuggsbrus från skärmtak, ribbor och räcken
    kropp1.castShadow = true; kropp1.receiveShadow = false; glas1.receiveShadow = false;
    radhus.add(kropp1, glas1, rack1);
    radhusGlas = glasMat;
    radhus.userData.enkel = [kropp1, glas1, rack1];
    // osynlig träffyta för klick och tryck (lite större än husen)
    radhusTraff = new THREE.Mesh(new THREE.BoxGeometry(RN * RB + 4, 12, RD + 10).translate(RN * RB / 2, 6, RD / 2 + 2), new THREE.MeshBasicMaterial({ visible: false }));
    radhus.add(radhusTraff);
    const [xr, zr] = RH.xRikt, [zx, zz] = RH.zRikt;
    const ox = RH.mitt[0] - (xr * RB * RN / 2 + zx * RD / 2) / MPB, oz = RH.mitt[1] - (zr * RB * RN / 2 + zz * RD / 2) / MPB;   // Hus 1:s gatuhörn, i bildpunkter
    radhus.position.set(X(ox), 0, Z(oz));
    radhus.rotation.y = Math.atan2(-zr, xr);
    radhus.scale.setScalar(SM);
    Object.assign(radhus.userData, { origo: [ox, oz], f: fordrojning(RH.mitt[0], RH.mitt[1], 777) });
    scen.add(radhus);
    radhus.updateMatrixWorld(true);
    // havet räknar i radens ram (meter): kartans värld → radens ram
    hav.satKarta(new THREE.Matrix4().compose(radhus.position, radhus.quaternion, new THREE.Vector3(SM, SM, SM)).invert());
    himRam.setFromMatrix4(new THREE.Matrix4().makeRotationY(-radhus.rotation.y));
    // Var den detaljerade modellen ska stå: mitt i raden (världskoordinater), vridning runt y och skala (världsenheter per meter)
    window.__radhusPlats = {
      mitt: [+X(RH.mitt[0]).toFixed(5), +Z(RH.mitt[1]).toFixed(5)],
      origo: [+radhus.position.x.toFixed(5), +radhus.position.z.toFixed(5)],   // lokalt (0, 0, 0): Hus 1:s gatuhörn
      riktning: +radhus.rotation.y.toFixed(5),
      skala: +SM.toFixed(7),
      matris: radhus.matrixWorld.toArray(),                                      // lokalt (meter) -> världen
    };
  }

  // Förvärmning på ledig tid: shaderprogrammen kompileras (parallellt där webbläsaren kan) och texturerna laddas upp
  // till grafikkortet innan något syns – LOD-bytet till den detaljerade raden och kvällsljuset ger då inga hack.
  const ledig = (f) => (window.requestIdleCallback || ((g) => setTimeout(g, 200)))(f, { timeout: 3000 });
  // Allt i små bitar (högst ~6 ms åt gången) så att sidan aldrig stannar: 1) texturerna, en i taget, 2) skuggprogrammen
  // för duken och för spegelbilden, 3) vänta tills drivrutinen länkat klart och hämta programmens listor ett och ett (det är
  // första användningen som annars väntar in hela kön), 4) geometrin laddas upp med en osynlig provbild, några nät i taget.
  const PROV = 9; let bitT = performance.now();
  const bit = async () => { if (performance.now() - bitT > 6) { await andas(); bitT = performance.now(); } };
  async function programHamta(maxMs = 12000) {
    const t0 = performance.now(), gjort = new Set();
    for (;;) {
      let kvar = 0;
      for (const p of renderer.info.programs || []) {
        if (gjort.has(p)) continue;
        let klar = true; try { klar = p.isReady ? p.isReady() : true; } catch (e) { /* ingen parallell länkning */ }
        if (!klar) { kvar++; continue; }
        try { p.getUniforms(); p.getAttributes(); } catch (e) { /* vid första bilden */ } gjort.add(p); await bit();
      }
      if (!kvar || performance.now() - t0 > maxMs) return; await new Promise((ok) => setTimeout(ok, 30)); bitT = performance.now();
    }
  }
  // bilder och ytor som kommit till efter förvärmningen ger nya programvarianter: summan av materialens versioner avslöjar det
  const varmNyckel = (rot) => { let n = 0; rot.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { n += 1 + m.version * 7; for (const q in m) { const v = m[q]; if (v && v.isTexture) n += 13 + v.version * 3; } }); }); return n; };
  function arVarm(rot) {
    const u = rot.userData; if (!u.provritad) return false;
    if (varmNyckel(rot) === u.nyckel) return true;
    u.provritad = false; u.forvarms = null; forvarm(rot); return false;
  }
  async function forvarm(rot) {
    if (rot.userData.forvarms) return rot.userData.forvarms;
    return rot.userData.forvarms = (async () => {
      const tx = new Set(), nat = [], mat = new Map(), nyckel = varmNyckel(rot);
      rot.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine)) return; nat.push(o);
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (!m) return; const k = m.uuid + (o.isInstancedMesh ? 'i' : '') + (o.instanceColor ? 'c' : '') + (o.receiveShadow ? 's' : '') + Object.keys(o.geometry.attributes).sort().map((n) => n + o.geometry.attributes[n].itemSize).join(); /* varianten beror också på nätets attribut */ if (!mat.has(k)) mat.set(k, o); for (const q in m) { const v = m[q]; if (v && v.isTexture) tx.add(v); } }); });
      bitT = performance.now();
      for (const t of tx) { try { if (t.image) renderer.initTexture(t); } catch (e) { /* laddas vid första bilden */ } await bit(); }
      for (const o of new Set(mat.values())) for (const mal of [null, spegelRT]) {
        const fore = renderer.getRenderTarget(), barn = o.children; o.children = [];   // bara nätet självt
        try { renderer.setRenderTarget(mal); renderer.compile(o, kamera, rot === o ? null : scen); } catch (e) { /* byggs vid första bilden */ } finally { o.children = barn; renderer.setRenderTarget(fore); }
        await bit();
      }
      await programHamta();
      const rt = new THREE.WebGLRenderTarget(4, 4), kam = new THREE.PerspectiveCamera(60, 1, .01, 50); kam.position.set(0, 3, .01); kam.lookAt(0, 0, 0); kam.updateMatrixWorld(); kam.layers.set(PROV);
      scen.traverse((o) => { if (o.isLight) o.layers.enable(PROV); });
      for (let n = 0; n < nat.length; n += 4) {
        const del = nat.slice(n, n + 4), syns = [], cull = del.map((o) => o.frustumCulled), fore = renderer.getRenderTarget(), skugga = renderer.shadowMap.needsUpdate;
        del.forEach((o) => { o.layers.enable(PROV); o.frustumCulled = false; for (let f = o; f; f = f.parent) if (!f.visible) { syns.push(f); f.visible = true; } });
        renderer.shadowMap.needsUpdate = false;
        try { renderer.setRenderTarget(rt); renderer.render(scen, kam); } catch (e) { /* vid första bilden */ }
        finally { renderer.setRenderTarget(fore); renderer.shadowMap.needsUpdate = skugga; syns.forEach((f) => { f.visible = false; }); del.forEach((o, k) => { o.layers.disable(PROV); o.frustumCulled = cull[k]; }); }
        await bit();
      }
      rt.dispose(); await programHamta(3000); rot.userData.nyckel = nyckel; rot.userData.provritad = true;
    })();
  }

  // Den riktiga, detaljerade modellen (radhus-ute.js) laddas när kartan väl syns och ersätter
  // platshållaren nära håll. Den delar radens system, så den läggs direkt i samma grupp.
  let radhusUte = null, uteBegard = false;
  const laddaRadhusUte = () => {
    if (uteBegard || !radhus) return; uteBegard = true;
    const kor = () => omtag(() => import('./radhus-ute.js?v=12')).then(async ({ byggRadhusUteLugnt }) => {
      const r = await byggRadhusUteLugnt(THREE, { renderer });
      r.grupp.position.y = .32;                               // modellens kaj ligger på −0,30: lyft den till kartans mark
      r.grupp.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === 'ute-bat') o.position.y += .9 - .32 + .0006 / SM;   // båtarna flyter på kartans vatten (visarens ligger 0,9 m under kajen)
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        if (o.isInstancedMesh || o.geometry.boundingSphere.radius < 4) o.castShadow = false;   // bara de stora volymerna kastar skugga
      });
      radhus.add(r.grupp);
      r.grupp.visible = false;                                // visas först nära (LOD-bytet i ram)
      radhusUte = r;
      window.__radhusUte = r;
      satDygn(tid0);
      renderer.shadowMap.needsUpdate = true;
      forvarm(r.grupp).then(() => setTimeout(() => arVarm(r.grupp), 1500));   // och en gång till för det som laddas sent
    }).catch((e) => console.warn('radhus-ute kunde inte laddas', e));
    (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(kor, { timeout: 2500 });
  };

  await andas(); performance.mark('karta:6');
  /* ---------- Träd ----------
     Naturliga kronor i stället för runda bollar: lövträden är fem ihopvuxna, ojämna klumpar på en stam, barrträden
     fyra trasiga våningar på en stam. Hörnfärgen bär skuggan inuti kronan (mörkare nedtill och inåt, ljusare
     toppar, fläckvis lövklungor); stammen får sin barkfärg i skuggaren (aStam), så instansens färg bara färgar kronan. */
  const tradDel = (g, ao, stam = 0) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
    const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = ao(p.getX(i), p.getY(i), p.getZ(i), i); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aStam', new THREE.BufferAttribute(new Float32Array(n).fill(stam), 1));
    return g;
  };
  const tradSla = (delar) => {
    const ut = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color', 'aStam']) {
      const st = delar[0].attributes[k].itemSize, arr = new Float32Array(delar.reduce((a, g) => a + g.attributes[k].array.length, 0));
      let o = 0; delar.forEach((g) => { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; });
      ut.setAttribute(k, new THREE.BufferAttribute(arr, st));
    }
    ut.computeBoundingSphere(); return ut;
  };
  const ruff = (g, amp, fro) => {   // ojämn yta: varje hörn (samma läge = samma förskjutning) flyttas lite utåt eller inåt
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (slump(Math.round(x * 53 + y * 71 + z * 97) + fro) - .5) * amp;
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals(); return g;
  };
  const stamGeo = (r0, r1, y0, y1) => tradDel(new THREE.CylinderGeometry(r1, r0, y1 - y0, 6, 1, true).translate(0, (y0 + y1) / 2, 0), () => 1, 1);
  // tre lövträdsformer: rund (lind/lönn), smal och hög (björk/asp), bred och flack (ek); x/z/y-skala och stam per form
  const lovGeo = (klump, stam, [sx, sy] = [1, 1]) => {
    const delar = [];
    klump.forEach(([cx, cy, cz, r], k) => {
      const g = ruff(new THREE.IcosahedronGeometry(r, k < 2 ? 1 : 0), k ? .3 : .28, k * 31);   // stora mittklumpen fin, sidoklumparna grova (mjuka normaler döljer kanterna): ~190 trianglar per träd
      const pp = g.attributes.position, nn = g.attributes.normal;   // mjuka normaler ut från klumpens mitt (inga facetter)
      for (let i = 0; i < pp.count; i++) { const l = Math.hypot(pp.getX(i), pp.getY(i), pp.getZ(i)) || 1; nn.setXYZ(i, pp.getX(i) / l, pp.getY(i) / l, pp.getZ(i) / l); }
      g.translate(cx, cy, cz);
      delar.push(tradDel(g, (x, y, z, i) => {
        const upp = THREE.MathUtils.clamp((y + .75) / 1.5, 0, 1), ut = Math.min(1, Math.hypot(x, y * .6, z) / .9);
        return (.42 + .62 * upp) * (.78 + .3 * ut) * (.86 + .26 * slump(Math.round(x * 40 + y * 60 + z * 80) + 7));
      }));
    });
    // lövtofsar kring klumparna: små blad i alla riktningar bryter kronans kant, så den blir mjuk och luftig i stället för en boll
    { const P = [], N3 = [];
      klump.forEach(([cx, cy, cz, r], k) => { for (let i = 0; i < 9; i++) { const s = k * 41 + i * 7.7 + klump.length * 3, y = slump(s) * 1.7 - .7, a = slump(s + 1) * 6.283, q = Math.sqrt(Math.max(0, 1 - y * y)), n = [Math.cos(a) * q, y, Math.sin(a) * q], R0 = r * (.94 + slump(s + 2) * .2), st = r * (.16 + slump(s + 3) * .13), v = slump(s + 4) * 6.283;
        const T1 = new THREE.Vector3(-n[2], .3, n[0]).normalize(), T2 = new THREE.Vector3(...n).cross(T1).normalize(), H3 = [0, 2.1, 4.2].map((o) => [0, 1, 2].map((j) => [cx, cy, cz][j] + n[j] * (R0 + st * .5 * Math.cos(o * 2 + v)) + (T1.getComponent(j) * Math.cos(v + o) + T2.getComponent(j) * Math.sin(v + o)) * st));
        for (const o of [[0, 1, 2], [0, 2, 1]]) o.forEach((j) => { P.push(...H3[j]); N3.push(...n); }); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3));
      delar.push(tradDel(g, (x, y, z, i) => (.5 + .6 * THREE.MathUtils.clamp((y + .75) / 1.5, 0, 1)) * (.86 + .3 * slump(Math.floor(i / 6) + 5)))); }
    delar.push(stamGeo(...stam));
    const g = tradSla(delar);
    if (sx !== 1 || sy !== 1) { g.scale(sx, sy, sx); g.translate(0, (sy - 1) * .8, 0); }   // stammens fot kvar vid y = −0,8
    return g;
  };
  function lovLatt(klump, [sx, sy] = [1, 1]) {
    const g = tradSla(klump.map(([cx, cy, cz, r], k) => {
      const q0 = ruff(new THREE.IcosahedronGeometry(r * 1.06, 0), .22, k * 17), pp = q0.attributes.position, nn = q0.attributes.normal;
      for (let i = 0; i < pp.count; i++) { const l = Math.hypot(pp.getX(i), pp.getY(i), pp.getZ(i)) || 1; nn.setXYZ(i, pp.getX(i) / l, pp.getY(i) / l, pp.getZ(i) / l); }
      return tradDel(q0.translate(cx, cy, cz), (x, y, z) => (.42 + .62 * THREE.MathUtils.clamp((y + .75) / 1.5, 0, 1)) * (.82 + .26 * Math.min(1, Math.hypot(x, y * .6, z) / .9)));
    }));
    if (sx !== 1 || sy !== 1) { g.scale(sx, sy, sx); g.translate(0, (sy - 1) * .8, 0); }
    return g;
  }
  const tradGeos = [
    lovGeo([[0, .08, 0, .66], [.4, -.12, .1, .5], [-.34, -.06, .3, .52], [-.12, -.16, -.42, .5], [.18, .42, -.06, .5]], [.085, .05, -.8, -.45]),
    lovGeo([[0, .02, 0, .52], [.2, .38, .08, .42], [-.18, -.3, .12, .42], [.08, -.28, -.2, .4], [-.06, .66, -.04, .34]], [.06, .035, -.8, -.4], [.78, 1.08]),
    lovGeo([[0, .12, 0, .6], [.5, -.02, .12, .46], [-.48, .02, .22, .46], [.06, -.04, -.52, .46], [-.16, .18, .5, .44], [.26, .32, -.2, .42]], [.11, .07, -.8, -.25], [1.05, .82]),
  ];
  const tradGeo = tradGeos[0];
  // Lätt nivå för översikten och vattnets spegling (kronan är då ett tiotal bildpunkter hög): färre klumpar, ingen stam
  const tradLatt = [
    lovLatt([[0, .02, 0, .8], [.3, -.08, .16, .5], [-.3, 0, -.16, .52]]),
    lovLatt([[0, .05, 0, .55], [.06, .5, 0, .46], [-.05, -.3, .05, .5]], [.78, 1.08]),
    lovLatt([[0, .08, 0, .74], [.4, 0, -.1, .52], [-.4, .02, .12, .54]], [1.05, .82]),
  ];
  const tallForm = (vaningar, sidor, medStam) => {
    const delar = [];
    vaningar.forEach(([r, h, y0], k) => {
      const g = new THREE.ConeGeometry(r, h, sidor, 1, true).translate(0, y0 + h / 2, 0).toNonIndexed();
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {   // trasig kant: grenspetsarna olika långa
        const x = p.getX(i), z = p.getZ(i), y = p.getY(i); if (y > y0 + .01) continue;
        const kk = .78 + slump(Math.round(Math.atan2(z, x) * 9) + k * 17) * .4; p.setXYZ(i, x * kk, y - (kk - .78) * .12, z * kk);
      }
      const nn = g.attributes.normal;   // mjuka normaler: konens lutning, ingen facettering
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rho = Math.hypot(x, z); if (rho < 1e-4) { nn.setXYZ(i, 0, 1, 0); continue; } const v = new THREE.Vector3(x / rho * h, r, z / rho * h).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
      delar.push(tradDel(g, (x, y) => { const upp = THREE.MathUtils.clamp((y + .8) / 1.7, 0, 1), ner = THREE.MathUtils.clamp((y - y0) / h, 0, 1); return (.5 + .55 * upp) * (.62 + .45 * ner); }));
    });
    if (medStam) delar.push(stamGeo(.07, .04, -.8, -.55));
    return tradSla(delar);
  };
  const tallGeo = tallForm([[.86, .62, -.62], [.7, .6, -.3], [.52, .56, .02], [.32, .52, .34], [.14, .42, .62]], 9, true);
  const tallLatt = tallForm([[.84, .8, -.66], [.58, .78, -.12], [.28, .76, .34]], 6, false);
  const paExtraVag = (x, y) => extraVagar.some((v) => { for (let k = 0; k < v.p.length; k += 2) if (Math.hypot(v.p[k] - x, v.p[k + 1] - y) < 4.6 / MPB) return true; return false; });
  const tradAlla = [...modell.trad.slice(0, mobil ? 2300 : modell.trad.length).filter((t) => !(t[0] > 980 && t[1] < 380 && paExtraVag(t[0], t[1]))), ...tradExtra];
  const tradMat = new THREE.MeshStandardMaterial({ roughness: .92, envMapIntensity: .25, vertexColors: true });
  // kronorna vajar lätt i vinden (bara i skuggaren: toppen rör sig mest, varje träd i egen fas, ~0,25 Hz)
  tradMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTid = vattenUni.uTid; sh.uniforms.uVagT = vattenUni.uVag;
    // lövklungor: normalen och tonen störs av vågtexturens mjuka mönster i kronans eget system (ingen hashbrus)
    sh.fragmentShader = 'uniform sampler2D uVagT; varying vec3 vTrL; varying float vTrS;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float klT = texture2D(uVagT, vTrL.xz * 1.7).b * .5 + texture2D(uVagT, vec2(vTrL.x + vTrL.z, vTrL.y * 1.5) * 1.7 + .5).b * .5;
        diffuseColor.rgb *= mix(.72 + .5 * klT, 1., vTrS);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 klQ = vec2(vTrL.x + vTrL.z * .7, vTrL.y * 1.5 + vTrL.z * .5) * 1.1;
        float kb0 = texture2D(uVagT, klQ).b, kbx = texture2D(uVagT, klQ + vec2(.015, 0.)).b, kbz = texture2D(uVagT, klQ + vec2(0., .015)).b;
        normal = normalize(normal + vec3(kb0 - kbx, (kb0 - kbz) * .7, kb0 - kbz) * 9. * (1. - vTrS));   // knottriga lövklungor åt alla håll`);
    sh.vertexShader = 'varying vec3 vTrL; varying float vTrS;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vTrS = aStam;
      #ifdef USE_INSTANCING
        vTrL = position * 2.6 + instanceMatrix[3].xyz * 900.;
      #else
        vTrL = position * 2.6;
      #endif`);
    sh.vertexShader = 'uniform float uTid; attribute float aStam;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float fasT = dot(instanceMatrix[3].xz, vec2(37.1, 51.7));
        float toppT = clamp(position.y * .5 + .5, 0., 1.);
        transformed.x += (sin(uTid * 1.55 + fasT) * .045 + sin(uTid * 2.9 + fasT * 1.7) * .015) * toppT;
        transformed.z += sin(uTid * 1.2 + fasT * .8) * .03 * toppT;
      #endif`).replace('#include <color_vertex>', `#include <color_vertex>
      vColor.rgb = mix(vColor.rgb, vec3(.11, .085, .062), aStam);   // stammen: bark, inte kronans färg`);
  };
  tradMat.customProgramCacheKey = () => 'karta-trad-natur';
  // Datat saknar barrträd: i skogspartier (många grannar inom ~20 m) blir barrträd fläckvis vanliga (granbestånd
  // i vissa rutor, enstaka tallar annars, ~35 % i skogen); övriga lövträd fördelas på tre former.
  const tathet = new Map(), cell = (x, y, c) => Math.floor(x / c) + ',' + Math.floor(y / c);
  tradAlla.forEach(([x, y]) => { const k = cell(x, y, 26); tathet.set(k, (tathet.get(k) || 0) + 1); });
  const tathetVid = (x, y) => { let n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) n += tathet.get(cell(x + a * 26, y + b * 26, 26)) || 0; return n; };
  const arTall = (t, i) => {
    if (t[3]) return true; if (t[5]) return false;
    if (tathetVid(t[0], t[1]) < (mobil ? 6 : 14)) return false;
    const [cx, cy] = [Math.floor(t[0] / 70), Math.floor(t[1] / 70)], bestand = slump(cx * 13.7 + cy * 71.3) < .45;
    return slump(i * 1.37 + 5) < (bestand ? .48 : .09);
  };
  const tallLista = [], lovListor = [[], [], []];
  tradAlla.forEach((t, i) => { if (arTall(t, i)) tallLista.push(t); else { const v = slump(i * 2.13 + 9); lovListor[v < .5 ? 0 : v < .75 ? 1 : 2].push(t); } });
  const lovLista = lovListor[0];
  const lovMesher = tradGeos.map((g, k) => { const m = new THREE.InstancedMesh(g, tradMat, Math.max(1, lovListor[k].length)); m.count = lovListor[k].length; return m; });
  const trad = lovMesher[0];
  const tallar = new THREE.InstancedMesh(tallGeo, tradMat, Math.max(1, tallLista.length));
  tallar.count = tallLista.length;
  // Träden i två nivåer. tradMesher är förlagan (alla träd, lätt form): den ritas bara i vattnets spegling. Duken ritar
  // ett urval: träd utanför bild hoppas över, de som är stora i bild får den fulla formen, resten den lätta.
  const tradMesher = [...lovMesher, tallar], tradHel = [...tradGeos, tallGeo], tradEnkel = [...tradLatt, tallLatt];
  tradMesher.forEach((m, i) => { m.geometry = tradEnkel[i]; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.visible = false; scen.add(m); });
  const tradRit = tradMesher.map((m, k) => [tradEnkel[k], tradHel[k]].map((g) => {
    const n = new THREE.InstancedMesh(g, tradMat, m.instanceMatrix.count); n.count = 0; n.castShadow = n.receiveShadow = true; n.frustumCulled = false;
    n.instanceMatrix.setUsage(THREE.DynamicDrawUsage); n.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); n.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scen.add(n); return n;
  }));
  const tradFr = new THREE.Frustum(), tradPV = new THREE.Matrix4(), tradSen = new Float32Array(17).fill(9), tradKl = new THREE.Sphere();
  function valjTrad(alla, tvinga) {
    tradPV.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse);
    const e = tradPV.elements; let d = tvinga || tradSen[16] !== +alla;
    for (let i = 0; i < 16 && !d; i++) d = Math.abs(e[i] - tradSen[i]) > .004;   // marginalen ryms i klotets extra radie
    if (!d) return;
    tradSen.set(e); tradSen[16] = +alla; tradFr.setFromProjectionMatrix(tradPV);
    const pxPer = kamera.projectionMatrix.elements[5] * (canvas.clientHeight || 900) * .5, K = kamera.position;
    tradMesher.forEach((m, k) => {
      const M = m.instanceMatrix.array, C = m.instanceColor.array, [L, F] = tradRit[k]; let nl = 0, nf = 0;
      for (let i = 0; i < m.count; i++) {
        const o = i * 16, h = M[o + 5]; if (h <= 0) continue;   // inte rest än
        const x = M[o + 12], y = M[o + 13], z = M[o + 14];
        tradKl.center.set(x, y, z); tradKl.radius = h * 1.3 + .012;
        const syns = tradFr.intersectsSphere(tradKl); if (!alla && !syns) continue;
        const full = syns && 1.7 * h * pxPer > (mobil ? 60 : 78) * Math.hypot(x - K.x, y - K.y, z - K.z);   // kronan högre än 30 bildpunkter
        const n = full ? F : L, j = full ? nf++ : nl++, A = n.instanceMatrix.array, B2 = n.instanceColor.array, oj = j * 16;
        for (let q = 0; q < 16; q++) A[oj + q] = M[o + q];
        B2[j * 3] = C[i * 3]; B2[j * 3 + 1] = C[i * 3 + 1]; B2[j * 3 + 2] = C[i * 3 + 2];
      }
      [[L, nl], [F, nf]].forEach(([n, c]) => {
        n.count = c; n.visible = c > 0; if (!c) return;
        n.instanceMatrix.clearUpdateRanges(); n.instanceMatrix.addUpdateRange(0, c * 16); n.instanceMatrix.needsUpdate = true;
        n.instanceColor.clearUpdateRanges(); n.instanceColor.addUpdateRange(0, c * 3); n.instanceColor.needsUpdate = true;
      });
    });
  }
  let tradNya = true;   // resningen har flyttat träd sedan urvalet gjordes
  // naturliga kronfärger: bildens gröna dämpas (mindre mättat, mörkare); lövträden varierar mellan gulgrönt och
  // blågrönt, barrträden ligger nära granens och tallens mörka blågröna
  const hslT = {};
  const naturGron = (c, i, tall) => {
    c.getHSL(hslT, THREE.SRGBColorSpace);   // i sRGB (som en färgväljare), inte i linjärt ljus
    const h = tall ? .3 + slump(i + 91) * .05 : THREE.MathUtils.lerp(THREE.MathUtils.clamp(hslT.h, .2, .32), .23 + slump(i + 91) * .07, .6);
    const s_ = tall ? .24 + slump(i + 92) * .1 : .32 + slump(i + 94) * .14;
    const l = tall ? .15 + slump(i + 93) * .05 : .22 + slump(i + 95) * .08;
    return c.setHSL(h, s_, l, THREE.SRGBColorSpace);
  };
  const tradSats = (lista, mesh, tall, bas) => lista.map((tr, i) => {
    const [px, py, r] = tr, j = i + bas, rot = slump(j * .71 + 3) * 6.283;
    if (!tall) {   // samma lövträd som i den ursprungliga kartan
      mesh.setColorAt(i, naturGron(tradFarg(THREE, tr, j), j, false));   // kronans färg ur illustrationen, dämpad till naturlig ton
      const rr = r * S * 1.18 * (.8 + slump(j + 4) * .4);
      return { mesh, i, rot, x: X(px), z: Z(py), r: rr, rz: rr * (.88 + slump(j + 5) * .24), h: rr * (1.05 + slump(j + 6) * .75), f: fordrojning(px, py, j + 3000) };
    }
    mesh.setColorAt(i, naturGron(tradFarg(THREE, tr, j), j, true));   // barrträden: mörkt blågrönt
    const rr = r * S * .9 * (.75 + slump(j + 8) * .4);
    return { mesh, i, rot, x: X(px), z: Z(py), r: rr, rz: rr * (.85 + slump(j + 9) * .3), h: rr * (2.3 + slump(j + 6) * 1.0), f: fordrojning(px, py, j + 3000) };
  });
  let naraOm = () => false;
  const tradData = [...lovListor.flatMap((l, k) => tradSats(l, lovMesher[k], false, k * 20000)), ...tradSats(tallLista, tallar, true, 70000)];
  // träden närmast Terasshusen sjunker med raden när man flyger dit (3D-visaren låter sina träd växa fram där)
  if (radhus) {
    radhus.updateMatrixWorld(true);
    const c = new THREE.Vector3(RH.b * RH.n / 2, 0, RH.d / 2).applyMatrix4(radhus.matrixWorld), rr = (RH.b * RH.n / 2 + 55) * SM;
    tradData.forEach((t) => { t.nara = Math.hypot(t.x - c.x, t.z - c.z) < rr; });
    // husen och kvarteren runt raden sjunker också: visaren bygger upp sina egna (radhus-miljo) i samma område,
    // så att kartans villor aldrig står kvar en stund och byts mot andra hus vid överlämningen
    naraOm = (x, z) => Math.hypot(x - c.x, z - c.z) < rr;
    hus.forEach((h) => { h.nara = naraOm(X(modell.hus[h.i][0]), Z(modell.hus[h.i][1])); });
    block.forEach((b) => { b.nara = naraOm(b.x, b.z); });
  }

  await andas(); performance.mark('karta:7');
  /* ---------- Bryggor: trädäck strax ovanför vattnet ---------- */
  const rader = (modell.bryggor || []).filter(([y, x0, x1]) => inom((x0 + x1) / 2, y, 2));
  // (sjö) gråvittrade tvärslagna plankor (tex/brygga-diff, Poly Haven CC0) i riktiga meter efter instansens skala,
  // mörkare kantbräda runt däcket och sidor i skugga; stolpar ner i vattnet längs kanterna (bryggStolpar nedan)
  const bryggUni = { uBryT: { value: new THREE.DataTexture(new Uint8Array([16, 15, 13, 255]), 1, 1) } };
  bryggUni.uBryT.value.needsUpdate = true;
  new THREE.TextureLoader().load('tex/brygga-diff.webp', (tx) => { tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = aniso; bryggUni.uBryT.value = tx; });
  const bryggMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .86, envMapIntensity: .4 });
  bryggMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, bryggUni);
    sh.vertexShader = 'varying vec3 vBrP, vBrS; varying float vBrN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vBrS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) / ${SM.toFixed(8)};
      vBrP = position; vBrN = normal.y;`);
    sh.fragmentShader = 'uniform sampler2D uBryT; varying vec3 vBrP, vBrS; varying float vBrN;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 Pm = vBrP * vBrS;                                             // meter, lokalt
        float topp = step(.5, vBrN);
        vec2 uvb = topp > .5 ? Pm.xz / .75 : vec2(Pm.x + Pm.z, Pm.y) / .75;
        vec3 tx = texture2D(uBryT, uvb).rgb / vec3(.061, .058, .049);
        vec3 tra = vec3(.24, .2, .15) * mix(vec3(1.), tx, .8);
        float kantA = min(vBrS.x * .5 - abs(Pm.x), vBrS.z * .5 - abs(Pm.z));
        tra *= topp > .5 ? mix(.66, 1., smoothstep(.14, .24, kantA)) : .5;
        diffuseColor.rgb *= tra;
      }`);
  };
  bryggMat.customProgramCacheKey = () => 'karta-brygga-plank';
  const bryggor = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0),
    bryggMat, Math.max(1, rader.length + (modell.bryggLinjer || []).length));
  bryggor.receiveShadow = false; bryggor.castShadow = false;            // tunna bryggor ger skuggflimmer
  const bryggData = rader.map(([y, x0, x1]) => ({ x: X((x0 + x1 + 1) / 2), z: Z(y + .5), w: (x1 - x0 + 1) * S, d: S * 1.02, rot: 0, f: fordrojning(x0, y, 4000) }));
  // marinans raka bryggor: huvudbrygga och fingrar som riktiga planksträckor
  (modell.bryggLinjer || []).forEach(([x0, y0, x1, y1, bredd], i) => {
    const dx = x1 - x0, dy = y1 - y0;
    bryggData.push({ huvud: i === 0, x: X((x0 + x1) / 2), z: Z((y0 + y1) / 2), w: Math.hypot(dx, dy) * S, d: i === 0 ? 6.5 * SM : bredd * S, rot: -Math.atan2(dy, dx), f: fordrojning((x0 + x1) / 2, (y0 + y1) / 2, 4100 + i) });
  });
  bryggor.count = bryggData.length;
  // huvudbryggan ljus (betong, som i visaren), sidobryggorna ljust gråvittrat trä
  { const ljus = new THREE.Color(2.5, 2.55, 2.6), tra = new THREE.Color(1.75, 1.72, 1.66); bryggData.forEach((b, i) => bryggor.setColorAt(i, b.huvud ? ljus : tra)); }
  scen.add(bryggor);
  // (sjö) stolpar längs bryggkanterna, var 2,4 m, från vattnet upp till däcket (mörkt tjärat trä)
  const stolpPos = [];
  bryggData.forEach((b) => {
    const Lm = b.w / SM, c = Math.cos(b.rot), sn = Math.sin(b.rot), n = Math.max(1, Math.round(Lm / 2.4));
    for (let k = 0; k <= n; k++) for (const sida of [-1, 1]) {
      const lx = (k / n - .5) * (b.w - SM * .3), lz = sida * (b.d / 2 - SM * .05);
      stolpPos.push([b.x + lx * c + lz * sn, b.z - lx * sn + lz * c]);
    }
  });
  const bryggStolpar = new THREE.InstancedMesh(new THREE.CylinderGeometry(.5, .5, 1, 6).translate(0, .5, 0),
    new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: .9, envMapIntensity: .3 }), Math.max(1, stolpPos.length));
  {
    const sm = new THREE.Matrix4(), sr = SM * .34, sy0 = .0002, sy1 = .0011 + .0019 + SM * .12;
    stolpPos.forEach(([x, z], i) => { sm.makeScale(sr, sy1 - sy0, sr).setPosition(x, sy0, z); bryggStolpar.setMatrixAt(i, sm); });
  }
  bryggStolpar.count = stolpPos.length; bryggStolpar.visible = false;
  scen.add(bryggStolpar);
  const satBryggor = (pop) => {
    bryggData.forEach((b, i) => {
      const g = Math.min(1, Math.max(0, vaxt(pop, b.f)));
      q.setFromAxisAngle(upp, b.rot);
      mtx.compose(pos.set(b.x, .0011, b.z), q, g < .02 ? skala.set(0, 0, 0) : skala.set(b.w, .0019 * g, b.d)); bryggor.setMatrixAt(i, mtx);
    });
    bryggor.instanceMatrix.needsUpdate = true;
    lyktStolpe.visible = lyktHuvud.visible = bryggStolpar.visible = pop > .93;
  };
  // Lyktstolpar längs de långa bryggorna, med varmt sken i lyktan
  const lyktPos = [];
  (modell.bryggLinjer || []).forEach(([x0, y0, x1, y1, bredd]) => {   // kajen framför Terasshusen har egna lyktor i radhus-ute.js
    const ly = .003;
    const L = Math.hypot(x1 - x0, y1 - y0); if (L < 50) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
    for (let t = 12, k = 0; t < L - 6; t += 26, k++) {
      const sida = (k % 2 ? 1 : -1) * (bredd / 2 - .4);
      const px = x0 + ux * t - uy * sida, py = y0 + uy * t + ux * sida;
      if (inom(px, py, 4)) lyktPos.push([X(px), Z(py), ly]);
    }
  });
  const lH = 4.2 * S * UPP;
  const lyktStolpe = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .08, 1, 5).translate(0, .5, 0),
    new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: .5, metalness: .6 }), Math.max(1, lyktPos.length));
  const lyktHuvud = new THREE.InstancedMesh(new THREE.SphereGeometry(.5, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc670, emissiveIntensity: 1.6, roughness: .3 }), Math.max(1, lyktPos.length));
  const lm = new THREE.Matrix4();
  lyktPos.forEach(([x, z, ly], i) => {
    lm.makeScale(lH * .42, lH * .82, lH * .42).setPosition(x, ly, z); lyktStolpe.setMatrixAt(i, lm);
    lm.makeScale(lH * .13, lH * .13, lH * .13).setPosition(x, ly + lH * .85, z); lyktHuvud.setMatrixAt(i, lm);
  });
  lyktStolpe.count = lyktHuvud.count = lyktPos.length;
  lyktStolpe.castShadow = true; lyktStolpe.frustumCulled = lyktHuvud.frustumCulled = false;
  scen.add(lyktStolpe, lyktHuvud);

  // Slår ihop en grupps enfärgade, ogenomskinliga delar till ett enda nät med hörnfärger (ett ritanrop i stället för dussintals)
  function baka(grupp) {
    grupp.updateMatrixWorld(true);
    const inv = grupp.matrixWorld.clone().invert(), delar = [], bort = [];
    grupp.traverse((o) => {
      const m = o.material; if (!o.isMesh || Array.isArray(m) || m.map || m.transparent || m.vertexColors || !m.isMeshStandardMaterial || (m.emissiveIntensity && m.emissive.getHex())) return;
      const g = new THREE.BufferGeometry(), k = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      g.setAttribute('position', k.attributes.position.clone()); g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      delar.push([g, m.color]); bort.push(o);
    });
    if (delar.length < 2) return;
    bort.forEach((o) => { [...o.children].forEach((c) => o.parent.attach(c)); o.parent.remove(o); });
    const m = new THREE.Mesh(sla(delar), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, envMapIntensity: .6 }));
    m.castShadow = m.receiveShadow = true; grupp.add(m);
  }

  await andas(); performance.mark('karta:8');
  /* ---------- Båtar: riktiga skrov med spetsig för, däck, hytt och fönsterband ---------- */
  function sla(delar) {
    const pos = [], nor = [], col = [];
    delar.forEach(([g, farg]) => {
      const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals();
      const c = new THREE.Color(farg), P = n.attributes.position, N = n.attributes.normal;
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  const skrovForm = (k) => {
    const f = new THREE.Shape(), w = .17 * k, l = .5 * k;
    f.moveTo(-l, -w * .92); f.quadraticCurveTo(-l, -w, -l * .9, -w); f.lineTo(l * .2, -w);
    f.quadraticCurveTo(l * .82, -w * .85, l, 0); f.quadraticCurveTo(l * .82, w * .85, l * .2, w);
    f.lineTo(-l * .9, w); f.quadraticCurveTo(-l, w, -l, w * .92); f.lineTo(-l, -w * .92);
    return f;
  };
  const platta = (form, djup, y) => { const g = new THREE.ExtrudeGeometry(form, { depth: djup, bevelEnabled: false, curveSegments: 5 }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; };
  const lada = (w, h, d, x, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  function batGeo(lyx) {
    const skrovG = new THREE.ExtrudeGeometry(skrovForm(1), { depth: .1, bevelEnabled: true, bevelThickness: .025, bevelSize: .018, bevelSegments: 1, curveSegments: 6 });
    skrovG.rotateX(-Math.PI / 2); skrovG.translate(0, -.03, 0);
    const delar = [
      [skrovG, 0xfbfbf8],
      [platta(skrovForm(1.012), .016, -.005), 0x1f3550],            // mörk vattenlinje
      [platta(skrovForm(.9), .012, .093), 0xb98a5b],                // teakdäck
      [lada(.36, .07, .24, -.06, .1), 0xf7f7f4],                    // hytt
      [lada(.3, .036, .25, -.04, .13), 0x17232c],                   // fönsterband runt hytten
      [lada(.1, .045, .2, .15, .1), 0x22323d],                      // vindruta
      [lada(.38, .022, .26, -.06, .168), 0xffffff],                 // hyttak
    ];
    if (lyx) delar.push(
      [lada(.2, .05, .2, -.08, .19), 0xf2f2ee],                     // flybridge
      [lada(.16, .022, .205, -.06, .205), 0x17232c],
      [lada(.07, .012, .26, -.53, -.004), 0xc8a576]);                // badbrygga
    return sla(delar);
  }
  const batMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .02, envMapIntensity: .9 });
  const batLista = modell.batar || [];
  const batar = new THREE.InstancedMesh(batGeo(false), batMat, Math.max(1, batLista.length));
  batar.castShadow = false; batar.frustumCulled = false; batar.count = batLista.length;
  const batData = batLista.map(([px, py, vinkel, len], i) => ({ x: X(px), z: Z(py), rot: -vinkel * Math.PI / 180 + (slump(i + 91) - .5) * .12, l: len * S * 2.2, f: fordrojning(px, py, i + 5000) + .05, fas: slump(i + 77) * 6.28 }));
  batData.forEach((b) => { b.nara = naraOm(b.x, b.z); });
  batLista.forEach((_, i) => batar.setColorAt(i, new THREE.Color(slump(i + 3) < .18 ? 0xc9d6e4 : slump(i + 4) < .12 ? 0xe8e0d0 : 0xffffff)));
  scen.add(batar);
  const mastGeo = new THREE.CylinderGeometry(.008, .012, 1.15, 5).translate(.04, .66, 0);
  const segelBatar = batData.map((b, i) => i).filter((i) => slump(i + 71) < .32);
  const master = new THREE.InstancedMesh(mastGeo, new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: .4, metalness: .3 }), Math.max(1, segelBatar.length));
  master.frustumCulled = false; master.count = segelBatar.length; scen.add(master);
  const arSegel = new Map(segelBatar.map((i, n) => [i, n]));

  // Motorbåtar som kör lugnt runt på fjärden, med kölvatten som breder ut sig bakom
  const kolCanvas = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d');
    for (let i = 0; i < 60; i++) {               // två armar i V, tunnare och svagare bakåt
      const t = i / 60, bx = 256 - t * 256, br = 4 + t * 58, a = (1 - t) * .5;
      x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      x.beginPath(); x.ellipse(bx, 64 - br, 5 + t * 6, 2 + t * 2, 0, 0, 6.3); x.fill();
      x.beginPath(); x.ellipse(bx, 64 + br, 5 + t * 6, 2 + t * 2, 0, 0, 6.3); x.fill();
    }
    const g = x.createLinearGradient(256, 0, 120, 0);         // vitt skum precis bakom aktern
    g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(256, 64, 136, 9, 0, 0, 6.3); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const yachtGeo = batGeo(true);
  // Segelbåt: vitt skrov, teakdäck, mast, storsegel och fock som lutar lite i vinden
  function segelbat(L) {
    const g = new THREE.Group();
    const skrov = new THREE.Mesh(batGeo(false), batMat); skrov.scale.setScalar(L); g.add(skrov);
    const vit = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: .6, side: THREE.DoubleSide, envMapIntensity: .6 });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.006, .009, 1.25, 6), new THREE.MeshStandardMaterial({ color: 0xdedede, metalness: .5, roughness: .3 }));
    mast.position.set(.05, .7, 0); mast.scale.setScalar(1); g.add(mast);
    const tri = (a, b, c) => { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); t.computeVertexNormals(); return t; };
    const stor = new THREE.Mesh(tri([.05, .14, 0], [.05, 1.3, 0], [-.42, .16, 0]), vit);
    const fock = new THREE.Mesh(tri([.07, 1.15, 0], [.07, .14, 0], [.5, .12, 0]), vit);
    stor.rotation.y = .35; fock.rotation.y = .25; g.add(stor, fock);
    mast.scale.multiplyScalar(L); mast.position.multiplyScalar(L); stor.scale.setScalar(L); fock.scale.setScalar(L);
    [mast, stor, fock].forEach((m) => { m.castShadow = true; });
    g.userData.segel = true;
    return g;
  }
  const kryssare = [];
  (modell.rutter || []).filter((r) => r[2] >= 35).slice(0, 3).forEach(([cx, cy, r], ri) => {
    const antal = 1;                          // få båtar i rörelse: två motorbåtar och en segelbåt            // samma rutt: samma håll och jämnt avstånd, så de aldrig möts
    for (let j = 0; j < antal; j++) {
      const L = 16 * S * (ri === 0 ? 1.3 : r < 70 ? .9 : 1.05);
      const grupp = new THREE.Group();
      const segla = ri === 1;
      const kropp2 = segla ? segelbat(L * 1.1) : new THREE.Mesh(yachtGeo, batMat); if (!segla) kropp2.scale.setScalar(L); kropp2.castShadow = true;
      const kol = new THREE.Mesh(new THREE.PlaneGeometry(L * 3.2, L * 2.2), new THREE.MeshBasicMaterial({ map: kolCanvas, transparent: true, depthWrite: false, opacity: .34 }));
      kol.rotation.x = -Math.PI / 2; kol.position.set(-L * 2.05, .0002, 0); kol.renderOrder = 2;
      grupp.add(kropp2, kol);
      grupp.visible = false;
      scen.add(grupp);
      const riktning = ri % 2 ? 1 : -1;
      if (segla) { kol.material.opacity = .2; kol.scale.set(.6, .7, 1); kol.position.x = -L * 1.3; }
      kryssare.push({ grupp, kol, segla, cx: X(cx), cz: Z(cy), r: r * S, rz: r * S * .78, fas: j * Math.PI + ri * 1.7, w: riktning * (segla ? .006 : .014) / (r * S), f: fordrojning(cx, cy, ri + 900) + .1, gfas: slump(ri * 7 + j) * 6.28 });
    }
  });
  // Fiskmåsar högt över fjärden: kropp, huvud, gul näbb, grå vingar med svarta spetsar i två leder
  const masVinge = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide, emissive: 0x1a1a1a });
  const masVit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, emissive: 0x2a2a2a });
  const masGra = new THREE.MeshStandardMaterial({ color: 0xb9c2ca, roughness: .6, side: THREE.DoubleSide, emissive: 0x1a1a1a });
  const kroppG = new THREE.SphereGeometry(.5, 12, 8).scale(1, .38, .36);
  const huvudG = new THREE.SphereGeometry(.17, 10, 8);
  const nabbG = new THREE.ConeGeometry(.045, .16, 6).rotateZ(-Math.PI / 2);
  const stjartG = new THREE.ConeGeometry(.14, .3, 4).rotateZ(Math.PI / 2).scale(1, .3, 1);
  const vingForm = (pts) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([a, b]) => sh.lineTo(a, b)); const g = new THREE.ShapeGeometry(sh); g.rotateX(Math.PI / 2); return g; };
  const innerG = vingForm([[.18, 0], [.12, .55], [-.14, .55], [-.2, 0]]);
  const yttreG = vingForm([[.12, 0], [.02, .5], [-.05, .62], [-.14, 0]]);
  const spetsG = vingForm([[.02, .38], [-.05, .62], [-.12, .32]]);
  const masKropp = sla([[kroppG.clone(), 0xffffff], [huvudG.clone().translate(.48, .08, 0), 0xffffff], [nabbG.clone().translate(.7, .06, 0), 0xf2b630], [stjartG.clone().translate(-.6, .02, 0), 0xffffff]]);
  const masYtter = sla([[yttreG.clone(), 0xb9c2ca], [spetsG.clone().translate(0, .001, 0), 0x1c1f22]]);
  const masar = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(masKropp, masVit));
    const vingar = [1, -1].map((sid) => {
      const axel = new THREE.Group(); axel.position.set(.05, .05, .1 * sid); axel.scale.z = sid;
      const inner = new THREE.Mesh(innerG, masGra);
      const led = new THREE.Group(); led.position.z = .53;
      led.add(new THREE.Mesh(masYtter, masVinge));
      axel.add(inner, led); g.add(axel);
      return { axel, led };
    });
    // skalenlig fiskmås: vingbredd 0,6–0,8 m (modellens vingar spänner ~2,5 enheter); minst ~2,5 bildpunkter på skärmen
    g.userData.skala = (.6 + slump(i + 300) * .2) / 2.5 * SM; g.scale.setScalar(g.userData.skala); g.visible = false; scen.add(g);
    // tre små flockar lågt över marinan (6–18 m upp); i en flock samma cirkel och fart, jämnt utspridda – de kan aldrig krocka
    const flock = i % 3, nr = Math.floor(i / 3);
    masar.push({ m: g, vingar, cx: X([760, 690, 860][flock]), cz: Z([470, 540, 420][flock]), r: [45, 32, 38][flock] * SM,
      h: ([10, 7, 15][flock] + nr * 1.5) * SM, fas: flock * 1.3 + nr * 2.094, w: [.32, -.4, .28][flock], egen: slump(i + 350) * 6.28 });
  }
  // Farledsbojar (röd och grön) vid marinans inlopp, och flaggor vid huvudbryggan
  const huvud = (modell.bryggLinjer || []).slice().sort((a, b) => Math.hypot(b[2] - b[0], b[3] - b[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]))[0], ytter = huvud;
  const bojar = [], flaggor = [];
  if (huvud) {
    const [, , x1, y1] = ytter, L1 = Math.hypot(x1 - ytter[0], y1 - ytter[1]), ux1 = (x1 - ytter[0]) / L1, uy1 = (y1 - ytter[1]) / L1;
    const [x0, y0] = huvud, L = Math.hypot(huvud[2] - x0, huvud[3] - y0), ux = (huvud[2] - x0) / L, uy = (huvud[3] - y0) / L;
    [[1, 0xd2412f], [-1, 0x2f8a4a]].forEach(([sid, farg], k) => {
      for (let n = 0; n < 2; n++) {
        const px = x1 + ux1 * (22 + n * 26) - uy1 * sid * 16, py = y1 + uy1 * (22 + n * 26) + ux1 * sid * 16;
        if (!inom(px, py, 6)) continue;
        // riktiga sjömärken: röd stump (cylinder) och grön spira (kon), med flytkropp, toppmärke och reflexband
        const mat = new THREE.MeshStandardMaterial({ color: farg, roughness: .35, emissive: farg, emissiveIntensity: .12 });
        const m = new THREE.Group();
        const flyt = new THREE.Mesh(new THREE.CylinderGeometry(.55, .45, .35, 14).translate(0, .1, 0), mat);
        const kropp4 = new THREE.Mesh(sid > 0 ? new THREE.CylinderGeometry(.28, .32, .9, 12).translate(0, .72, 0) : new THREE.CylinderGeometry(.06, .34, .95, 12).translate(0, .74, 0), mat);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(sid > 0 ? .3 : .22, sid > 0 ? .3 : .24, .08, 12).translate(0, .55, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .2, emissive: 0x444444 }));
        const topp = new THREE.Mesh(sid > 0 ? new THREE.CylinderGeometry(.16, .16, .2, 10).translate(0, 1.32, 0) : new THREE.ConeGeometry(.18, .3, 10).translate(0, 1.38, 0), mat);
        m.add(flyt, kropp4, band, topp); m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        m.scale.setScalar(2.2 * S * UPP); m.position.set(X(px), .001, Z(py)); m.castShadow = true; m.visible = false; scen.add(m);
        bojar.push({ m, fas: k * 2 + n });
      }
    });
    const flaggTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 40; const x = c.getContext('2d');
      x.fillStyle = '#1f6fb2'; x.fillRect(0, 0, 64, 40); x.fillStyle = '#f5c400'; x.fillRect(20, 0, 8, 40); x.fillRect(0, 16, 64, 8);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const stangH = 9 * S * UPP;
    for (let n = -1; n <= 1; n++) {
      const px = x0 - ux * 8 - uy * n * 7, py = y0 - uy * 8 + ux * n * 7;
      if (!inom(px, py, 4)) continue;
      const stang = new THREE.Mesh(new THREE.CylinderGeometry(.012, .016, 1, 6).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, metalness: .4, roughness: .3 }));
      stang.scale.set(stangH, stangH, stangH); stang.position.set(X(px), .004, Z(py)); stang.castShadow = true;
      const geo = new THREE.PlaneGeometry(1, .62, 8, 2).translate(.5, 0, 0);
      const duk = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flaggTex, side: THREE.DoubleSide, roughness: .8 }));
      duk.scale.setScalar(stangH * .42); duk.position.set(X(px), .004 + stangH * .86, Z(py)); duk.castShadow = true;
      stang.visible = duk.visible = false; scen.add(stang, duk);
      flaggor.push({ stang, duk, bas: Float32Array.from(geo.attributes.position.array), fas: n });
    }
  }
  // Båtmacken med kiosk vid marinans huvudbrygga: kiosk med skärmtak och skylt, tankbrygga med pumpar och en båt som tankar
  let kioskGlod = null;
  const macken = new THREE.Group(); macken.visible = false;
  if (huvud) {
    const [x0, y0, x1, y1] = huvud, L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
    const P = (t, sid, d) => [x0 + ux * t - uy * sid * d, y0 + uy * t + ux * sid * d];
    const rot = -Math.atan2(uy, ux), M = S;
    const lada2 = (w, h, d, farg, x, y, z, ext = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: farg, roughness: .6, ...ext })); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };
    // kiosken
    const [kx, ky] = P(-14, -1, 18);
    const kiosk = new THREE.Group(); kiosk.position.set(X(kx), 0, Z(ky)); kiosk.rotation.y = Math.atan2(ux, uy); kiosk.scale.setScalar(1.6);   // luckan mot vattnet
    const kh = 3.2 * M * UPP;
    const hU = M * UPP;
    const tavla = (w, h, rita) => { const c = document.createElement('canvas'); c.width = w; c.height = h; rita(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
    const panel = (x, w, h) => { x.fillStyle = '#f4f0e7'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(110,100,85,.3)'; x.lineWidth = 1.5;
      for (let i = 6; i < w; i += 9) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } x.fillStyle = '#cfc6b5'; x.fillRect(0, h - 9, w, 9); x.fillStyle = '#e4ddcf'; x.fillRect(0, 0, w, 5); };
    const skylt = tavla(256, 64, (x) => { x.fillStyle = '#16344a'; x.fillRect(0, 0, 256, 64); x.strokeStyle = '#c9a86a'; x.lineWidth = 3; x.strokeRect(4, 4, 248, 56);
      x.fillStyle = '#fff'; x.font = '700 30px Manrope, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BÅTMACK · KIOSK', 128, 34); });
    // framsidan: serveringslucka med varmt upplyst inre, disk, dörr med glas och menytavla
    const framTex = tavla(512, 192, (x, w, h) => { panel(x, w, h);
      x.fillStyle = '#2b3640'; x.fillRect(118, 38, 224, 100); x.fillStyle = '#f0c486'; x.fillRect(126, 45, 208, 86);
      x.fillStyle = 'rgba(110,60,25,.55)'; for (let i = 0; i < 3; i++) x.fillRect(130, 60 + i * 22, 200, 4);
      ['#e85d75', '#f7d046', '#5fb0e5', '#7ac36a', '#ff9a3c'].forEach((f, i) => { x.fillStyle = f; for (let j = 0; j < 4; j++) x.fillRect(136 + j * 48 + i * 7, 50 + (i % 3) * 22, 6, 10); });
      x.fillStyle = '#ffffff'; x.fillRect(112, 136, 236, 11); x.fillStyle = '#9b8a70'; x.fillRect(112, 147, 236, 3);
      x.fillStyle = '#2b3640'; x.fillRect(386, 46, 68, 138); x.fillStyle = '#b9d0de'; x.fillRect(394, 54, 52, 76); x.fillStyle = '#c9a86a'; x.fillRect(438, 118, 4, 14);
      x.fillStyle = '#1f2a33'; x.fillRect(26, 50, 66, 88); x.fillStyle = '#fff'; x.font = '700 13px Manrope, sans-serif'; x.fillText('GLASS', 36, 68);
      for (let i = 0; i < 6; i++) x.fillRect(34, 78 + i * 10, 50 - (i % 2) * 14, 3); });
    const framGlod = tavla(512, 192, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd59a'; x.fillRect(126, 45, 208, 86); x.fillStyle = '#7a5a38'; x.fillRect(394, 54, 52, 76); x.fillStyle = '#444'; x.fillRect(26, 50, 66, 88); });
    const sidTex = tavla(256, 192, (x, w, h) => { panel(x, w, h); x.fillStyle = '#2b3640'; x.fillRect(88, 48, 80, 60); x.fillStyle = '#b9d0de'; x.fillRect(94, 54, 68, 48); x.fillStyle = '#2b3640'; x.fillRect(126, 54, 4, 48); });
    const randTex = tavla(128, 32, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#1d4e6e'; x.fillRect(i * 16, 0, 16, h); } });
    const morkMat = new THREE.MeshStandardMaterial({ color: 0x2b3640, roughness: .55 });
    const vaggK = new THREE.MeshStandardMaterial({ map: sidTex, roughness: .8 });
    kioskGlod = new THREE.MeshStandardMaterial({ map: framTex, emissive: 0xffffff, emissiveMap: framGlod, emissiveIntensity: .2, roughness: .7 });
    const kroppK = new THREE.Mesh(new THREE.BoxGeometry(9 * M, kh, 6 * M), [vaggK, vaggK, morkMat, morkMat, kioskGlod, vaggK]);
    kroppK.position.y = kh / 2; kroppK.castShadow = kroppK.receiveShadow = true;
    const sockelK = lada2(9.4 * M, .25 * hU, 6.4 * M, 0x9a948a, 0, 0, 0);
    const takK = lada2(10.8 * M, .32 * hU, 7.8 * M, 0x2b3640, 0, kh, .3 * M, { roughness: .4, metalness: .3 });   // plåttak med utsprång
    const vindskiva = lada2(10.9 * M, .14 * hU, .2 * M, 0xf4f0e7, 0, kh + .04 * hU, 4.2 * M);
    const skyltBak = lada2(8.4 * M, 2.2 * M, .25 * M, 0x16344a, 0, kh + .32 * hU, 2.2 * M);
    const skyltM = new THREE.Mesh(new THREE.PlaneGeometry(8 * M, 2 * M), new THREE.MeshStandardMaterial({ map: skylt, emissive: 0xffffff, emissiveMap: skylt, emissiveIntensity: .35 }));
    skyltM.position.set(0, kh + .32 * hU + 1.1 * M, 2.34 * M);
    // randig markis över luckan
    const markis = new THREE.Mesh(new THREE.PlaneGeometry(4.6 * M, 1.8 * M), new THREE.MeshStandardMaterial({ map: randTex, side: THREE.DoubleSide, roughness: .85 }));
    markis.rotation.x = -Math.PI / 2 + .55; markis.position.set(-.45 * M, kh * .78, 3.75 * M); markis.castShadow = true;
    const kiosk3 = [kroppK, sockelK, takK, vindskiva, skyltBak, skyltM, markis];
    // glasskylt: strut med kula på en stolpe
    const strut = new THREE.Mesh(new THREE.ConeGeometry(.45 * M, 1.3 * M, 14), new THREE.MeshStandardMaterial({ color: 0xd9a860, roughness: .8 }));
    strut.rotation.x = Math.PI; strut.position.set(-5.8 * M, 2.4 * M, 3.8 * M);
    const kula = new THREE.Mesh(new THREE.SphereGeometry(.55 * M, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf08aa8, roughness: .5 }));
    kula.position.set(-5.8 * M, 3.25 * M, 3.8 * M);
    kiosk3.push(strut, kula, lada2(.18 * M, 1.75 * M, .18 * M, 0x2b3640, -5.8 * M, 0, 3.8 * M));
    // uteservering: bord med parasoller och stolar
    const parasollMat = [new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 }), new THREE.MeshStandardMaterial({ color: 0x1d4e6e, roughness: .8 })];
    [[-3, 4.6], [1.4, 5.2], [5.6, 4.5]].forEach(([bx, bz], i) => {
      const topp = new THREE.Mesh(new THREE.CylinderGeometry(.62 * M, .62 * M, .1 * M, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 }));
      topp.position.set(bx * M, .95 * M, bz * M); topp.castShadow = true;
      const par = new THREE.Mesh(new THREE.ConeGeometry(1.5 * M, .55 * M, 8), parasollMat[i % 2]);
      par.position.set(bx * M, 2.7 * M, bz * M); par.castShadow = true;
      kiosk3.push(topp, par, lada2(.1 * M, 2.5 * M, .1 * M, 0xdddddd, bx * M, 0, bz * M));
      [-1, 1].forEach((sd) => kiosk3.push(lada2(.5 * M, .5 * M, .5 * M, 0x8a6a48, (bx + sd * .95) * M, 0, bz * M), lada2(.5 * M, .55 * M, .08 * M, 0x8a6a48, (bx + sd * .95) * M, .5 * M, (bz - .22) * M)));
    });
    // bänk, papperskorg och en lyktstolpe
    kiosk3.push(lada2(2.6 * M, .45 * M, .6 * M, 0x8a6a48, 7.4 * M, 0, 1.2 * M), lada2(.6 * M, .9 * M, .6 * M, 0x3d5a46, -6.6 * M, 0, 2.2 * M));
    kiosk3.push(lada2(.14 * M, 3.4 * M, .14 * M, 0x2b3640, 4.7 * M, 0, 3.4 * M));
    const kLykta = new THREE.Mesh(new THREE.SphereGeometry(.3 * M, 10, 8), lyktHuvud.material); kLykta.position.set(4.7 * M, 3.5 * M, 3.4 * M);
    kiosk3.push(kLykta);
    kiosk.add(...kiosk3);
    if (/narbild/.test(location.search)) { window.__kiosk = kiosk; window.__mack = macken; }
    // tankbryggan i vattnet längs huvudbryggan
    const [bx, by] = P(16, -1, 20);
    const tank = new THREE.Group(); tank.position.set(X(bx), 0, Z(by)); tank.rotation.y = rot; tank.scale.set(1.4, 1.3, 1.4);
    tank.add(lada2(26 * M, .0019, 3.6 * M, 0xcdbb9c, 0, .0011, 0));
    const pz = .003;
    [-6, 4].forEach((px, i) => {
      tank.add(lada2(1.4 * M, .25 * M, 1.1 * M, 0x9a948a, px * M, pz, 0));                                   // fundament
      tank.add(lada2(1.2 * M, 1.8 * hU, .9 * M, 0xc8372d, px * M, pz + .25 * M, 0, { roughness: .35 }));     // pumpen
      tank.add(lada2(1.3 * M, .3 * hU, 1 * M, 0xffffff, px * M, pz + .25 * M + 1.8 * hU, 0, { emissive: 0x333333 }));
      tank.add(lada2(.9 * M, .5 * M, .05 * M, 0x1a2a20, px * M, pz + 1.2 * hU, .47 * M, { emissive: 0x2fbf6a, emissiveIntensity: .6 }));   // display
      const slang = new THREE.Mesh(new THREE.TorusGeometry(.7 * M, .07 * M, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: .6 }));
      slang.position.set((px + (i ? .7 : -.7)) * M, pz + .9 * hU, .5 * M); slang.rotation.z = Math.PI; slang.castShadow = true; tank.add(slang);
    });
    // prisskylt
    const pris = tavla(256, 128, (x) => { x.fillStyle = '#16344a'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#fff'; x.font = '700 26px Manrope, sans-serif';
      x.fillText('BÅTMACK', 18, 34); x.font = '600 22px Manrope, sans-serif'; x.fillText('Bensin 95', 18, 72); x.fillText('Diesel', 18, 106);
      x.fillStyle = '#ffd36a'; x.font = '700 24px Manrope, sans-serif'; x.fillText('19,40', 160, 72); x.fillText('21,10', 160, 106); });
    const prisM = new THREE.Mesh(new THREE.PlaneGeometry(3.4 * M, 1.7 * M), new THREE.MeshStandardMaterial({ map: pris, emissive: 0xffffff, emissiveMap: pris, emissiveIntensity: .3, side: THREE.DoubleSide }));
    prisM.position.set(11 * M, pz + 3.6 * M, 0); prisM.rotation.y = Math.PI / 2; tank.add(prisM, lada2(.16 * M, 2.8 * M, .16 * M, 0x2b3640, 11 * M, pz, 0));
    // pollare, fendrar och livboj
    for (let px = -11; px <= 11; px += 5.5) tank.add(lada2(.35 * M, .45 * M, .35 * M, 0x222222, px * M, pz, 1.5 * M));
    for (let px = -9; px <= 9; px += 3) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.22 * M, .22 * M, .9 * M, 8), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: .5 })); f.position.set(px * M, .0018, 1.95 * M); tank.add(f); }
    const boj = new THREE.Mesh(new THREE.TorusGeometry(.5 * M, .16 * M, 8, 18), new THREE.MeshStandardMaterial({ color: 0xff6a2a, roughness: .5 }));
    boj.position.set(-12 * M, pz + 1.6 * M, -1.3 * M); boj.castShadow = true;
    tank.add(boj, lada2(.15 * M, 2.2 * M, .15 * M, 0xdddddd, -12 * M, pz, -1.55 * M));
    const tankbat = new THREE.Mesh(yachtGeo, batMat); tankbat.scale.setScalar(13 * S); tankbat.position.set(-1 * M, .0012, 4.2 * M); tankbat.castShadow = true;
    const tankbat2 = new THREE.Mesh(batGeo(false), batMat); tankbat2.scale.setScalar(8 * S); tankbat2.position.set(8 * M, .0012, 3.8 * M); tankbat2.rotation.y = Math.PI; tankbat2.castShadow = true;
    tank.add(tankbat, tankbat2);
    macken.add(kiosk, tank); baka(macken);
  }
  scen.add(macken);
  tradMesher.forEach((m) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });

  await andas(); performance.mark('karta:9');
  /* ---------- Ljus: låg kvällssol från väster ---------- */
  const himmelLjus = new THREE.HemisphereLight(0xdfe8f2, 0x3b3226, .55); scen.add(himmelLjus);
  const sol = new THREE.DirectionalLight(0xffd6a6, 3.2);
  sol.position.set(-1.35, 1.05, -.55);
  sol.castShadow = true;
  sol.shadow.mapSize.set(mobil ? 2048 : 4096, mobil ? 2048 : 4096);
  Object.assign(sol.shadow.camera, { left: -1.15, right: 1.15, top: 1.15, bottom: -1.15, near: .1, far: 5 });
  sol.shadow.camera.updateProjectionMatrix();
  sol.shadow.bias = -.0002; sol.shadow.normalBias = .0025; sol.shadow.radius = 1.8; sol.shadow.blurSamples = 12;
  scen.add(sol, sol.target);
  const fyll = new THREE.DirectionalLight(0x9ec3e6, .55); fyll.position.set(1.5, .9, 1.4); scen.add(fyll);
  // kantljus: kall himmel bakifrån som tecknar takkanter och trädkronor mot marken
  const kantLjus = new THREE.DirectionalLight(0xcfe2ff, .7); kantLjus.position.set(.6, .55, 1.6); scen.add(kantLjus);
  // luftperspektiv: diset tätnar mot plattans bortre kant (avståndet följer kameran varje bildruta)
  scen.fog = new THREE.Fog(0xb9c9d6, 3, 9);

  await andas(); performance.mark('karta:10');
  /* ---------- Resningen: uppdateras bara medan något rör sig ---------- */
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), skala = new THREE.Vector3(), upp = new THREE.Vector3(0, 1, 0);
  let senastPop = -1;
  // Sänkningen (resan till Terasshusen): raden och träden närmast den sjunker ner i sitt fotavtryck när man
  // klickat, och 3D-visaren bygger sedan upp dem igen under resans sista del (hus3d.js resa). sank.v 1 = stående.
  const nuT = () => (typeof window.__hus3dKlocka === 'number' ? window.__hus3dKlocka : performance.now());
  const sank = { v: 1, fran: 1, mal: 1, t0: 0, T: 600 };
  let popKlick = 0;   // klicket mot Terasshusen: tiden då allt ska resa sig färdigt (se ram)
  function stegSank(t) {
    if (sank.v === sank.mal) return false;
    const k = lugn ? 1 : Math.min(1, Math.max(0, (t - sank.t0) / sank.T)), e = k * k * (3 - 2 * k);
    sank.v = k >= 1 ? sank.mal : sank.fran + (sank.mal - sank.fran) * e;
    senastPop = -1;   // resningen räknas om med den nya sänkningen
    return true;
  }
  // Alla kvarter och hallar som står kvar hela tiden slås ihop till ett nät per material (40 nät med fyra material var
  // -> fem ritanrop). Byggs en gång, på ledig tid när kartan rest sig; tills dess ritas de var för sig.
  let slagna = null, slarIhop = false, bytt = false;
  function slagnaBlock(stall_ = true) {
    if (slagna) { slagna.visible = stall_; return stall_; }
    if (!slarIhop) {
      slarIhop = true;
      (async () => {   // i smÃ¥ bitar, redan innan fÃ¶rsta bilden: bytet nÃ¤r vÃ¥gen Ã¤r klar kostar dÃ¥ ingenting
        bitT = performance.now();
        const perMat = new Map(), N = ['position', 'normal', 'uv', 'color'];
        const lagg = (mat, geo, fran, antal) => {
          if (!perMat.has(mat)) perMat.set(mat, { position: [], normal: [], uv: [], color: [] });
          const M = perMat.get(mat);
          N.forEach((k) => { const a = geo.attributes[k], n = k === 'uv' ? 2 : 3; if (a) M[k].push(a.array.subarray(fran * n, (fran + antal) * n)); else M[k].push(new Float32Array(antal * n)); });
        };
        for (const b of block.filter((b) => !b.nara)) {
          await bit(); const g = b.m.geometry, n = g.attributes.position.count;
          if (Array.isArray(b.m.material)) g.groups.forEach((r) => lagg(b.m.material[r.materialIndex], g, r.start, Math.min(r.count, n - r.start))); else lagg(b.m.material, g, 0, n);
          b.m.children.forEach((c) => lagg(c.material, c.geometry, 0, c.geometry.attributes.position.count));
        }
        const grupp = new THREE.Group(); grupp.name = 'karta-kvarter-slagna';
        for (const [mat, M] of perMat) {
          await bit(); const g = new THREE.BufferGeometry();
          N.forEach((k) => { let L = 0; M[k].forEach((a) => { L += a.length; }); const ut = new Float32Array(L); let o = 0; M[k].forEach((a) => { ut.set(a, o); o += a.length; }); g.setAttribute(k, new THREE.BufferAttribute(ut, k === 'uv' ? 2 : 3)); });
          const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; grupp.add(m);
        }
        grupp.visible = false; scen.add(grupp); await forvarm(grupp); slagna = grupp; slagna.visible = false;
      })();
    }
    return false;
  }
  slagnaBlock(false);
  function resning(pop) {
    if (Math.abs(pop - senastPop) < .0005 && (bytt || !slagna || pop < 1.53)) return false;
    senastPop = pop; if (slagna) slagna.visible = false;
    hus.forEach((h) => { const g0 = vaxt(pop, h.f) * (h.nara ? sank.v : 1); const g = g0 < .02 ? 0 : g0; if (h.g === g) return; h.g = g; husB.sat(h.k, g); });   // bara hus som rör sig räknas om
    husB.klar();
    const alltStar = pop >= 1.53 && slagnaBlock(); bytt = alltStar;
    block.forEach((b) => { const g = vaxt(pop, b.f) * (b.nara ? sank.v : 1); if (alltStar && !b.nara) { b.m.visible = false; return; } b.m.visible = g > .012; b.m.scale.y = Math.max(.02, g); });
    if (radhus) { const g = vaxt(pop, radhus.userData.f); radhus.userData.g = g; radhus.visible = g * sank.v > .012; radhus.scale.set(SM, SM * Math.max(.02, g * sank.v), SM); }
    tradData.forEach((t) => {
      const g0 = vaxt(pop, t.f + .08) * (t.nara ? sank.v : 1), g = g0 < .02 ? 0 : g0; if (t.g === g) return; t.g = g;
      q.setFromAxisAngle(upp, t.rot);
      mtx.compose(pos.set(t.x, t.h * .8 * g, t.z), q, skala.set(t.r * g, t.h * g, t.rz * g)); t.mesh.setMatrixAt(t.i, mtx);
    });
    tradMesher.forEach((m) => { m.instanceMatrix.needsUpdate = true; }); tradNya = true;
    satBryggor(pop); satBilar(pop);
    q.identity();
    return true;
  }
  const eul = new THREE.Euler();
  function guppa(pop, tid) {
    const satt = (mesh, lista) => {
      lista.forEach((b, i) => {
        const g0 = vaxt(pop, b.f) * (b.nara ? sank.v : 1), g = g0 < .02 ? 0 : g0;
        // lugn gungning: långsam rullning och stampning, lite upp och ner
        eul.set(Math.sin(tid * .9 + b.fas) * .035, b.rot + Math.sin(tid * .15 + b.fas) * .03, Math.sin(tid * .7 + b.fas * 2) * .025);
        q.setFromEuler(eul);
        mtx.compose(pos.set(b.x, .0012 + Math.sin(tid * 1.1 + b.fas) * .00025, b.z), q, skala.set(b.l * g, b.l * g, b.l * g)); mesh.setMatrixAt(i, mtx);
        if (mesh === batar && arSegel.has(i)) master.setMatrixAt(arSegel.get(i), mtx);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh === batar) master.instanceMatrix.needsUpdate = true;
    };
    satt(batar, batData);
    macken.visible = pop >= 1.53;
    bojar.forEach((b) => {
      b.m.visible = pop >= 1.53;
      b.m.position.y = .001 + Math.sin(tid * 1.6 + b.fas) * .0008;
      b.m.rotation.set(Math.sin(tid * 1.2 + b.fas) * .12, 0, Math.cos(tid * 1.0 + b.fas) * .12);
    });
    flaggor.forEach((f) => {
      f.stang.visible = f.duk.visible = pop >= 1.53; if (!f.stang.visible) return;
      const a = f.duk.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) { const x = f.bas[i * 3]; a.setZ(i, Math.sin(x * 7 - tid * 6 + f.fas) * .08 * x); }
      a.needsUpdate = true;
      f.duk.rotation.y = .6 + Math.sin(tid * .4 + f.fas) * .2;
    });
    masar.forEach((f) => {
      f.m.visible = pop >= 1.53 && visa.faglar; if (!f.m.visible) return;
      const v = f.fas + tid * f.w, x = f.cx + Math.cos(v) * f.r, z = f.cz + Math.sin(v) * f.r * .7;
      f.m.position.set(x, f.h + Math.sin(tid * .5 + f.egen) * 1.5 * SM, z);   // stiger och sjunker lätt i vinden
      // skalenlig storlek, men aldrig mindre än ~2,5 bildpunkter (vingbredd) så de syns som små prickar i helvyn
      const perPx = 2 * kamera.position.distanceTo(f.m.position) * Math.tan(kamera.fov * Math.PI / 360) / (canvas.clientHeight || innerHeight);
      f.m.scale.setScalar(Math.max(f.m.userData.skala, perPx * 2.5 / 2.5));
      const fx = -Math.sin(v) * Math.sign(f.w), fz = Math.cos(v) * .7 * Math.sign(f.w);
      f.m.rotation.set(Math.sign(f.w) * .28, Math.atan2(-fz, fx), Math.sin(tid * .5 + f.egen) * .06);   // lutar in i svängen
      // glider mest, flaxar ibland några slag
      const flax = Math.max(0, Math.sin(tid * .45 + f.egen)) ** 3;
      const slag = Math.sin(tid * 8 + f.egen) * .6 * flax + .1;
      f.vingar.forEach(({ axel, led }) => { axel.rotation.x = -slag; led.rotation.x = slag * .7 - .08; });
    });
    kryssare.forEach((k) => {
      const g = vaxt(pop, k.f);
      k.grupp.visible = g > .02 && visa.batar;
      if (!k.grupp.visible) return;
      const v = k.fas + tid * k.w;
      const x = k.cx + Math.cos(v) * k.r, z = k.cz + Math.sin(v) * k.rz;
      const dx = -Math.sin(v) * k.r * Math.sign(k.w), dz = Math.cos(v) * k.rz * Math.sign(k.w);
      k.grupp.position.set(x, .0012 + Math.sin(tid * 1.7 + k.gfas) * .0002, z);
      k.grupp.rotation.set(0, Math.atan2(-dz, dx), k.segla ? -.16 * Math.sign(k.w) + Math.sin(tid * .9 + k.gfas) * .03 : Math.sin(tid * 1.3 + k.gfas) * .02);
      k.grupp.scale.setScalar(Math.max(.02, g));
      k.kol.material.opacity = (k.segla ? .3 : .75) * Math.min(1, g);
    });
  }

  await andas();
  // världen utanför plattan (karta-varld.js): skog, kust, hav och horisont i filmens låga vyer
  {
    const c = document.createElement('canvas'); c.width = modell.b / 4; c.height = modell.h / 4; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(vattenBild, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, mask = (px, py) => d[(Math.min(c.height - 1, Math.max(0, Math.floor(py / 4))) * c.width + Math.min(c.width - 1, Math.max(0, Math.floor(px / 4)))) * 4] / 255;
    varld = byggVarld(THREE, { X, Z, SM, B, H, RADIE, hav, himmel, brus: vagTex, mask, mobil, ram: himRam }); scen.add(varld.grupp); await andas();
  }
  // program, texturer och geometri läggs på grafikkortet i små bitar innan första bilden ritas (högst 6 s, sedan ritas kartan ändå)
  await Promise.race([forvarm(scen), new Promise((ok) => setTimeout(ok, 6000))]);
  performance.mark('karta:11');
  /* ---------- Kamera, rullning och dragning ---------- */
  let azDrag = 0, azFart = 0, tiltDrag = 0, drar = false, senX = 0, senY = 0;
  canvas.addEventListener('pointerdown', (e) => { drar = true; senX = e.clientX; senY = e.clientY; azFart = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drar) return;
    const dx = e.clientX - senX, dy = e.clientY - senY; senX = e.clientX; senY = e.clientY;
    azFart = dx * -.006; azDrag += azFart;
    if (e.pointerType === 'mouse') tiltDrag = Math.max(-.35, Math.min(.22, tiltDrag + dy * .004));
  });
  const slapp = () => { drar = false; };
  canvas.addEventListener('pointerup', slapp); canvas.addEventListener('pointercancel', slapp);
  let musX = 0, musY = 0, musXm = 0, musYm = 0;
  sektion.addEventListener('pointermove', (e) => { musX = e.clientX / innerWidth - .5; musY = e.clientY / innerHeight - .5; });

  /* ---------- Kartverktyg i iOS-stil: zoom, kompass, 2D/3D och smart fokus på punkterna ---------- */
  let zoomMal = 1, zoom = 1, egenZoom = false, tvaDMal = 0, tvaD = 0;
  const fokusMal = new THREE.Vector3(), fokus = new THREE.Vector3();
  const verktyg = document.createElement('div');
  verktyg.className = 'kartverktyg';
  verktyg.innerHTML = `
    <div class="kv-grupp"><button type="button" data-v="in" aria-label="Zooma in">+</button><button type="button" data-v="ut" aria-label="Zooma ut">−</button></div>
    <button type="button" class="kv-ensam kv-kompass" data-v="norr" aria-label="Återställ vyn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l3.2 9H8.8z" fill="#e0614f"/><path d="M12 21l-3.2-9h6.4z" fill="currentColor" opacity=".55"/></svg></button>
    <button type="button" class="kv-ensam kv-text" data-v="2d" aria-label="Växla mellan 2D och 3D">2D</button>
    <button type="button" class="kv-ensam kv-ikon" data-v="lager" aria-label="Välj vad som visas" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5" opacity=".55"/></svg></button>
    <button type="button" class="kv-ensam kv-ikon kv-oga" data-v="ren" aria-label="Ren vy: dölj knappar och punkter" aria-pressed="false"><svg class="o-pa" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><svg class="o-av" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg></button>
    <div class="kv-lager" role="group" aria-label="Visa på kartan">
      <strong>Visa på kartan</strong>
      <label><span>Punkter</span><input type="checkbox" data-l="punkter" checked><i></i></label>
      <label><span>Klockreglaget</span><input type="checkbox" data-l="klocka" checked><i></i></label>
      <label><span>Fåglar</span><input type="checkbox" data-l="faglar" checked><i></i></label>
      <label><span>Båtar i rörelse</span><input type="checkbox" data-l="batar" checked><i></i></label>
      <label><span>Solstrålar</span><input type="checkbox" data-l="stralar" checked><i></i></label>
      <button type="button" class="kv-renknapp" data-v="ren">Ren vy – bara 3D</button>
      <small>Illustration. Placeringarna är ungefärliga.</small>
    </div>`;
  canvas.parentElement.appendChild(verktyg);
  // Lager och ren vy: allt som ligger över modellen kan döljas, och valen sparas till nästa besök
  const visa = { punkter: true, klocka: true, faglar: true, batar: true, stralar: true };
  try { Object.assign(visa, JSON.parse(localStorage.getItem('kh-lager') || '{}')); } catch (e) {}
  const kartSektion = canvas.closest('.karta');
  const lagerRuta = verktyg.querySelector('.kv-lager'), lagerKnapp = verktyg.querySelector('[data-v="lager"]'), ogaKnapp = verktyg.querySelector('.kv-oga');
  const tillampaLager = () => {
    Object.keys(visa).forEach((k) => kartSektion.classList.toggle('dolj-' + k, !visa[k]));
    lagerRuta.querySelectorAll('input').forEach((i) => { i.checked = !!visa[i.dataset.l]; });
    try { localStorage.setItem('kh-lager', JSON.stringify(visa)); } catch (e) {}
  };
  const oppnaLager = (pa) => { lagerRuta.classList.toggle('oppen', pa); lagerKnapp.setAttribute('aria-expanded', String(pa)); };
  const satRen = (pa) => {
    kartSektion.classList.toggle('ren-vy', pa); ogaKnapp.setAttribute('aria-pressed', String(pa));
    ogaKnapp.setAttribute('aria-label', pa ? 'Visa knappar och punkter igen' : 'Ren vy: dölj knappar och punkter');
    oppnaLager(false);
    if (pa) document.querySelectorAll('#karta .nal.oppen').forEach((n) => n.classList.remove('oppen'));
  };
  lagerRuta.addEventListener('change', (e) => { const l = e.target.dataset.l; if (l) { visa[l] = e.target.checked; tillampaLager(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (kartSektion.classList.contains('ren-vy')) satRen(false); oppnaLager(false); } });
  document.addEventListener('pointerdown', (e) => { if (!verktyg.contains(e.target)) oppnaLager(false); });
  tillampaLager();
  // Tiden på dygnet (samma motor som Bygg online): klockan 06–23, solen vandrar öst → syd → väst,
  // gyllene timme med solgata på fjärden, skymning, sedan måne, tända fönster och lyktor
  const dygn = document.createElement('label');
  dygn.className = 'kv-dygn';
  dygn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
    <input type="range" min="360" max="1380" step="5" value="960" aria-label="Tid på dygnet">
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>
    <output class="kv-tid">16:00</output>`;
  canvas.parentElement.appendChild(dygn);
  const himmelLager = document.createElement('div'); himmelLager.className = 'karta__himmel';
  const ljusLager = document.createElement('div'); ljusLager.className = 'karta__ljus'; ljusLager.innerHTML = '<i></i><b></b>';
  canvas.after(ljusLager);
  canvas.parentElement.insertBefore(himmelLager, canvas.parentElement.firstChild);
  const kartSek = canvas.closest('.karta');
  let tidMal = 16, tid0 = 16;
  const dygnIn = dygn.querySelector('input'), tidUt = dygn.querySelector('output');
  const visaTid = (t) => { const h = Math.floor(t), m = Math.round((t - h) * 60 / 5) * 5; tidUt.textContent = String(h).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  dygnIn.addEventListener('input', () => { tidMal = dygnIn.value / 60; visaTid(tidMal); });
  ['pointerdown', 'touchstart', 'wheel'].forEach((h) => dygn.addEventListener(h, (e) => e.stopPropagation(), { passive: true }));
  const mjuk = THREE.MathUtils.smoothstep;
  const ljusNyckel = (el, solF, him, mark, styrka, hemi, exp, env, sky) => ({ sky: sky.split(' ').map((h) => new THREE.Color('#' + h)), el, sol: new THREE.Color(solF), him: new THREE.Color(him), mark: new THREE.Color(mark), styrka, hemi, exp, env });
  const LJUS = [   // solhöjd i grader -> ljus; samma värden som NYCKLAR i radhus-himmel.js
    ljusNyckel(-8, 0xffc89c, 0xc4c8dc, 0x86685a, 1.3, .86, 1.1, .62, '9ebce2 c6d3e4 f1d2c2 f7e2d6'),   // ljus nordisk sommarnatt: varmt, aldrig mörkt
    ljusNyckel(-3, 0xffb684, 0xbcc0da, 0x6e5848, 1.35, .78, 1.08, .64, 'a3bde0 dccfca f9c9a0 f9ddc2'),
    ljusNyckel(0, 0xff9c58, 0xdcc4bc, 0x5a4a3a, 1.6, .64, 1.05, .66, 'a6bcde e2cfc2 fdc992 fbdfbc'),
    ljusNyckel(5, 0xffb46c, 0xf2d6c2, 0x625240, 2.5, .62, 1.04, .8, 'aac6e6 e9dac8 fdd5a4 f9e5cb'),
    ljusNyckel(14, 0xffe2c0, 0xdae2ee, 0x66694c, 3.2, .6, 1.05, .92, 'b2d0ea dbe4ea f5e7d2 f5ede1'),
    ljusNyckel(30, 0xfff4e6, 0xd2e2f4, 0x6b7350, 3.6, .62, 1.05, 1, 'b9d5ea d3e4ef e9f0f2 f3efe6'),
  ];
  const uppV = new THREE.Vector3(0, 1, 0), tmpFarg = new THREE.Color();
  const maneRikt = new THREE.Vector3(), solRikt = new THREE.Vector3();
  let dygnTid = 16;
  function satDygn(tid) {
    dygnTid = tid;
    // samma sol som 3D-visarens himmel (radhus-himmel.js): höjd och bäring räknas från radens vattensida, så att
    // skuggor och ljus är desamma när visaren tar över. Sen kväll: ljus svensk sommarnatt, aldrig svart.
    const dagT = (tid - 4.5) / 15.5;
    const el = dagT > 0 && dagT < 1 ? Math.sin(Math.PI * dagT) * .84 : -Math.min(.14, (dagT >= 1 ? tid - 20 : 4.5 - tid) * .11);
    const fi = (-80 + 140 * Math.min(1.05, Math.max(-.05, dagT))) * Math.PI / 180, eg = el * 180 / Math.PI;
    solRikt.set(Math.sin(fi) * Math.cos(el), Math.max(.05, Math.sin(el)), Math.cos(fi) * Math.cos(el)).normalize();
    const mane = 1 - mjuk(eg, -6, 1);
    solRikt.lerp(maneRikt.set(-.5, .6, .62).normalize(), mane).normalize().applyAxisAngle(uppV, radhus ? radhus.rotation.y : 0);
    let li = 0; while (li < LJUS.length - 2 && eg > LJUS[li + 1].el) li++;
    const La = LJUS[li], Lb = LJUS[li + 1], lt = Math.min(1, Math.max(0, (eg - La.el) / (Lb.el - La.el))), blanda = (k) => La[k] + (Lb[k] - La[k]) * lt;
    const kvall = Math.min(1, Math.max(0, (tid - 18.5) / 2.75)), dag = mjuk(eg, 4, 22);
    sol.color.copy(La.sol).lerp(Lb.sol, lt);
    sol.intensity = blanda('styrka'); sol.position.copy(solRikt).multiplyScalar(1.8);
    himmelLjus.color.copy(La.him).lerp(Lb.him, lt).lerp(tmpFarg.setHex(0xffd2a8), .4 * (1 - dag)); himmelLjus.groundColor.copy(La.mark).lerp(Lb.mark, lt); himmelLjus.intensity = blanda('hemi') + .3 * (1 - dag);   // kvällen lite ljusare i översikten än i visaren
    fyll.intensity = THREE.MathUtils.lerp(.12, .2, dag); kantLjus.intensity = .25;
    scen.environmentIntensity = blanda('env');
    renderer.toneMappingExposure = blanda('exp');
    const sken = mjuk(kvall, .3, .65);
    stil.satKvall(sken);
    molnUni.uMoln.value = dag;   // molnskuggor bara i dagsljus
    if (radhusGlas) radhusGlas.emissiveIntensity = sken * 1.1;
    if (radhusUte) radhusUte.nattMaterial.forEach((m) => { if (m && 'emissiveIntensity' in m) m.emissiveIntensity = sken * Math.min(m.userData.natt ?? 3, 12); });
    if (radhusUte && radhusUte.ljusPoler) { radhusUte.ljusPoler.visible = sken > .01; radhusUte.ljusPoler.material.opacity = .38 * sken; }
    if (kioskGlod) kioskGlod.emissiveIntensity = .2 + sken * 2.2;
    lyktHuvud.material.emissiveIntensity = 1.2 + sken * 5;
    const gyllen = (1 - mjuk(eg, 6, 16)) * mjuk(eg, -7, -2), natt = 1 - mjuk(eg, -8, -4);
    vattenUni.uGlans.value.copy(solRikt);
    vattenUni.uSolFarg.value.copy(sol.color).multiplyScalar(.15 + .85 * mjuk(eg, -2, 2));
    vattenUni.uGyllen.value = gyllen;
    vattenUni.uNatt.value = natt * .6;
    himmel.satt({ vatten: { uni: hav.uniforms } }, tid);   // samma himmel, sol och vattenfärger som visaren (radens ram)
    // himlen bakom plattan: ljus sommardag, gyllene kväll, ljus sommarnatt (blårosa) – färgerna i stil.css (.karta__himmel)
    scen.fog.color.setRGB(.75, .83, .89).lerp(tmpFarg.setRGB(.98, .83, .68), gyllen * .6).lerp(tmpFarg.setRGB(.7, .74, .86), natt);   // sommarnattens dis: ljust blått, aldrig mörkt
    // samma nycklar som visarens himmel, ljusare: guld och persika 19–20:30, ljusblå natt med rosa horisont 21–23
    const sk = La.sky.map((c, i) => '#' + tmpFarg.copy(c).lerp(Lb.sky[i], lt).getHexString());
    [kartSek, document.querySelector('.ks-sc-bak')].forEach((n) => n && sk.forEach((c, i) => n.style.setProperty('--h' + (i + 1), c)));
  }
  satDygn(16);
  const nal_ = verktyg.querySelector('svg'), knapp2d = verktyg.querySelector('[data-v="2d"]');
  if (/narbild/.test(location.search)) { window.__fokus = (v) => { fokusMal.copy(v); }; window.__r = renderer; window.__scen = scen; window.__kamera = kamera; window.__skarpa = skarpa; window.__varld = varld; window.__kval = () => kvalitet; }
  if (/narbild/.test(location.search)) window.__kam = (o = {}) => { if (o.az != null) azDrag = o.az; if (o.tilt != null) tiltDrag = o.tilt; if (o.zoom != null) { zoomMal = o.zoom; egenZoom = true; } if (o.fokus) fokusMal.set(o.fokus[0], 0, o.fokus[1]); azFart = 0; };
  const nollstall = () => { azDrag = 0; azFart = 0; tiltDrag = 0; zoomMal = 1; egenZoom = false; fokusMal.set(0, 0, 0); tvaDMal = 0; knapp2d.textContent = '2D'; document.querySelectorAll('#karta .nal.oppen').forEach((n) => n.classList.remove('oppen')); };
  verktyg.addEventListener('click', (e) => {
    e.stopPropagation();
    const v = e.target.closest('button')?.dataset.v;
    if (v === 'in') { zoomMal = Math.max(/narbild/.test(location.search) ? .1 : .45, zoomMal * .8); egenZoom = true; }
    if (v === 'ut') { zoomMal = Math.min(1.35, zoomMal / .8); egenZoom = true; }
    if (v === 'norr') nollstall();
    if (v === '2d') { tvaDMal = tvaDMal ? 0 : 1; knapp2d.textContent = tvaDMal ? '3D' : '2D'; }
    if (v === 'lager') oppnaLager(!lagerRuta.classList.contains('oppen'));
    if (v === 'ren') satRen(!kartSektion.classList.contains('ren-vy'));
  });
  // smart fokus: kameran flyger till punkten man trycker på
  new MutationObserver(() => {
    const oppen = nalar.find((n) => n.classList.contains('oppen'));
    if (oppen) { const u = +oppen.dataset.u, v = +oppen.dataset.v; fokusMal.set((u - .5) * B * .85, 0, (v - .5) * H * .85); if (!egenZoom) zoomMal = .66; }
    else { fokusMal.set(0, 0, 0); if (!egenZoom) zoomMal = 1; }
  }).observe(document.getElementById('kartnalar') || sektion, { subtree: true, attributes: true, attributeFilter: ['class'] });
  /* ---------- Flygningen till Terasshusen: klick på raden eller punkten -> kameran flyger ner över
     hamnbassängen, sedan tar 3D-visaren över från exakt samma kamera (window.__hus3dOppna(nr, { fran })) ---------- */
  const flyg = { k: 0, fran: 0, mal: 0, t0: 0, tid: 1800, klar: null, posW: new THREE.Vector3(), siktW: new THREE.Vector3(), fov: 30, buge: .1,
    ner: false, lam: 3, slut: .3 };
  // Ner mot raden: kameran rör sig i avståndets logaritm (r(fk) nedan), så farten avtar i takt med att den kommer
  // närmare – som en drönare – och är aldrig noll förrän visaren tagit över. Tiden: Hermite
  // fk(t) = 3t² − 2t³ + slut·(t³ − t²): mjuk start (fk' = 0), slutlutning slut > 0, växer hela vägen.
  // slut väljs så att farten vid överlämningen blir FART_SLUT m/s; visaren (hus3d.js) fortsätter i den farten.
  const FART_SLUT = 9;
  const nerKurva = (t, sl) => 3 * t * t - 2 * t * t * t + sl * (t * t * t - t * t);
  // andel av vägen kvar: r(0) = 1, r(1) = 0, jämnt i log(avstånd)
  const rKvar = (fk) => (Math.exp(-flyg.lam * fk) - Math.exp(-flyg.lam)) / (1 - Math.exp(-flyg.lam));
  const rDerivSlut = () => -flyg.lam * Math.exp(-flyg.lam) / (1 - Math.exp(-flyg.lam));   // dr/dfk vid fk = 1
  let pausad = false, flugit = false;
  const inUt3 = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const radhusM = new THREE.Matrix4(), radhusMi = new THREE.Matrix4(), radhusR = new THREE.Matrix4();
  if (radhus) { radhusM.compose(radhus.position, radhus.quaternion, new THREE.Vector3(SM, SM, SM)); radhusMi.copy(radhusM).invert(); radhusR.makeRotationFromQuaternion(radhus.quaternion).invert(); }
  // vyn i radens eget system (meter): från vattnet, snett ovanför kajen, ungefär som flygvyn men närmare
  function radhusVy(nr) {
    const asp = kamera.aspect || 1.6, mitt = RH.b * RH.n / 2;
    const a = 64 / Math.min(1, Math.max(.42, asp / 1.55));                   // på högkant: längre bort så hela raden ryms
    const xc = THREE.MathUtils.lerp(mitt, (Math.min(RH.n, Math.max(1, nr)) - .5) * RH.b, .3);
    const r3 = (v) => v.map((x) => +x.toFixed(3));
    return { pos: r3([xc - a * .3, a * .4, RH.d + a * .88]), mal: r3([xc, 3.8, RH.d * .45]), fov: 30 };
  }
  const visarRedo = () => { try { return !!(window.__hus3dRedo && window.__hus3dRedo().redo); } catch (e) { return false; } };
  // väntar in visarens sista byggsteg medan kameran glider runt raden (hus3d:redo), dock högst maxMs
  const vantaVisare = (maxMs) => new Promise((ok) => { if (visarRedo()) { ok(); return; } const klar = () => { removeEventListener('hus3d:redo', klar); clearTimeout(tm); ok(); }, tm = setTimeout(klar, maxMs); addEventListener('hus3d:redo', klar); });
  window.__kartaFlygTillRadhus = (nr = 1) => new Promise((klar) => {
    if (!radhus) { klar(null); return; }
    const v = radhusVy(nr);
    flyg.posW.set(...v.pos).applyMatrix4(radhusM); flyg.siktW.set(...v.mal).applyMatrix4(radhusM); flyg.fov = v.fov;
    document.querySelectorAll('#karta .nal.oppen').forEach((n) => n.classList.remove('oppen'));
    const svar = () => klar({ kamera: { ...v, fart: flyg.fart || [0, 0, 0], malFart: flyg.malFart || [0, 0, 0], t: flyg.tSlut || performance.now() }, plats: window.__radhusPlats });
    flyg.fart = flyg.malFart = null; flyg.tSlut = 0;
    if (!aktiv || lugn) { flyg.k = flyg.mal = 1; flyg.t0 = 0; flugit = true; svar(); return; }
    // tiden räknas från nästa bildruta (rAF-tidsstämpeln), så att första steget inte blir ett hopp
    flyg.fran = flyg.k; flyg.mal = 1; flyg.t0 = -3; flyg.tid = (visarRedo() ? 2000 : 3400) * (1 - flyg.fran * .6);   // visaren inte klar än: en längre, lugnare inflygning
     flyg.klar = svar; flyg.ner = true; flugit = true;
    if (flyg.fran < .001) {
      const A = kamera.position, avst = A.distanceTo(flyg.posW), slutAvst = Math.max(1e-4, flyg.posW.distanceTo(flyg.siktW));
      flyg.lam = Math.log(Math.max(2, (avst + slutAvst) / slutAvst));
      // |dp/dfk| vid slutet ≈ |r'(1)| · |A − P| (lyftet ger lika mycket uppåt); farten = |dp/dfk| · slut / tid
      const dpdk = Math.abs(rDerivSlut()) * Math.hypot(avst, 2 * flyg.buge);
      flyg.slut = THREE.MathUtils.clamp(FART_SLUT * SM * (flyg.tid / 1000) / Math.max(1e-6, dpdk), .03, .9);
    }
  });
  const flygTillbaka = () => {
    html.classList.remove('kartresa'); popKlick = 0; rubrikSyns(true);
    if (!flugit) return; flugit = false; flyg.fran = flyg.k; flyg.mal = 0; flyg.t0 = -1; flyg.tid = 1500; flyg.klar = null; flyg.ner = false; flyg.drift = null;
    // raden och träden reser sig igen medan kameran stiger
    sank.fran = sank.v; sank.mal = 1; sank.t0 = nuT() + (lugn ? 0 : 350); sank.T = 900;
  };
  // Efter överlämningen svävar kameran vidare i sin fart (som klingar av, τ 0,9 s) tills visaren täcker kartan;
  // visaren tar kartans kamera just nu (window.__kartaKamera) – samma läge, samma fart, ingen frusen bild.
  const fartW = (fran, till, lyft) => {
    const dkdt = (flyg.ner ? flyg.slut : 0) / (flyg.tid / 1000);
    return new THREE.Vector3().copy(fran).sub(till).setY(fran.y - till.y + 2 * lyft).multiplyScalar(rDerivSlut() * dkdt);
  };
  const tmpK = new THREE.Vector3(), tmpD = new THREE.Vector3();
  const tillRad = (w) => { tmpK.copy(w).applyMatrix4(radhusMi); return [+tmpK.x.toFixed(3), +tmpK.y.toFixed(3), +tmpK.z.toFixed(3)]; };
  const fartRad = (w) => { tmpK.copy(w).applyMatrix4(radhusR).divideScalar(SM); return [+tmpK.x.toFixed(3), +tmpK.y.toFixed(3), +tmpK.z.toFixed(3)]; };
  window.__kartaKamera = () => {
    if (!radhus || !flugit || flyg.k < .999) return null;
    // farten bara om kameran verkligen glider just nu (ritslingan kan vila medan visaren laddar: då står den still)
    const d = flyg.drift && performance.now() - flyg.drift.t < 150 ? flyg.drift : null;
    return { pos: tillRad(flyg.posW), mal: tillRad(flyg.siktW), fov: kamera.fov,
      fart: d ? fartRad(d.p) : [0, 0, 0], malFart: d ? fartRad(d.m) : [0, 0, 0], t: performance.now(),
      // ljuset i sista bilden: visaren tar samma klockslag, och exponeringen glider från kartans
      tid: dygnTid, exp: renderer.toneMappingExposure };
  };
  // Överlämningsfarten: kamerans (och siktpunktens) hastighet i radens system, meter per sekund, i ögonblicket fk = 1.
  const tmpF = new THREE.Vector3();
  // p(fk) = P + (A − P)·r(fk) + upp·2·buge·r(1 − r)  =>  dp/dfk(1) = r'(1)·((A − P) + upp·2·buge)
  const farten = (fran, till, lyft) => {
    const dkdt = (flyg.ner ? flyg.slut : 0) / (flyg.tid / 1000);            // fk per sekund vid slutet
    tmpF.copy(fran).sub(till); tmpF.y += 2 * lyft; tmpF.multiplyScalar(rDerivSlut());
    tmpF.multiplyScalar(dkdt).applyMatrix4(radhusR).divideScalar(SM);          // världen -> radens axlar, meter
    return [+tmpF.x.toFixed(3), +tmpF.y.toFixed(3), +tmpF.z.toFixed(3)];
  };
  let genom = false, vantar = 0;   // 1: framme men visaren är inte redo än (kameran glider vidare i full takt), 2: visaren tar över
  // rubriken över kartan ("Utforska Karlholm Strand") tonas bort under resan och tillbaka vid hemresan
  const rubrikSyns = (ja) => { const el = sektion.querySelector('.karta__text'); if (!el) return; el.style.transition = 'opacity .35s ease'; el.style.opacity = ja ? '' : '0'; };
  async function oppnaRadhus(nr) {
    // klicket: visarens bygge går före allt annat medan kameran flyger, och raden sjunker ner i sitt fotavtryck
    const hus3dKlar = window.__lasHus3d ? window.__lasHus3d().catch(() => {}) : null;   // laddaren i index.html (omtag om nätet svajar)
    if (window.__hus3dForbered) window.__hus3dForbered();
    html.classList.add('kartresa');   // reglagen viker undan under resan
    // allt står färdigt under resan (visaren visar raden och omgivningen färdiga): det som ännu inte rest sig vid
    // rullningen reser sig under resans första sekund, hur långt man än rullat; raden sjunker inte längre
    popKlick = nuT();
    rubrikSyns(false);
    const svar = await window.__kartaFlygTillRadhus(nr);
    if (!window.__hus3dOppna && hus3dKlar) await hus3dKlar; if (!window.__hus3dOppna) flygTillbaka();   // gick visaren inte att hämta: hem igen, laddaren säger till
    // kartan ritar vidare (kameran svävar) tills visaren täcker den: då vilar den (hus3d:tackt)
    if (window.__hus3dOppna && !visarRedo() && !lugn) { vantar = 1; await vantaVisare(9000); if (!flugit) { vantar = 0; return; } vantar = 2; if (svar) svar.kamera = window.__kartaKamera() || svar.kamera; } else vantar = 2;
    if (window.__hus3dOppna) return window.__hus3dOppna(nr, { fran: svar && svar.kamera });
    else {
      const b = document.querySelector(`.proj [data-hus3d="${nr}"]`) || document.querySelector('[data-hus3d]');
      genom = true; b && b.click(); genom = false;
    }
  }
  window.__kartaOppnaRadhus = oppnaRadhus;
  if (/narbild/.test(location.search)) window.__flyg = flyg;
  // punktens knapp "Gå till Terasshusen i 3D": flyg först, öppna sedan (fångas före hus3d.js egen klicklyssnare)
  addEventListener('click', (e) => {
    const k = !genom && e.target.closest && e.target.closest('#kartnalar [data-hus3d]');
    if (!k) return;
    e.preventDefault(); e.stopPropagation();
    oppnaRadhus(Math.min(9, Math.max(1, +k.dataset.hus3d || 1)));
  }, true);
  // visaren öppen: kartan vilar. Stängd: kartan vaknar och kameran flyger tillbaka
  const vakna = () => { if (!pausad && !flugit) return; pausad = false; senT = 0; flygTillbaka(); };
  addEventListener('hus3d:stang', vakna);
  addEventListener('hus3d:tackt', () => { if (html.classList.contains('hus3d-oppen')) pausad = true; });
  new MutationObserver(() => {
    // visaren öppnas utan kartans resa (kortets knappar): kartan vilar när visaren tonats in (hus3d:tackt)
    if (!html.classList.contains('hus3d-oppen') && pausad) vakna();
    else if (!html.classList.contains('hus3d-oppen') && sank.mal < 1) { sank.fran = sank.v; sank.mal = 1; sank.t0 = nuT(); sank.T = 700; }
  }).observe(html, { attributes: true, attributeFilter: ['class'] });
  // klick eller tryck direkt på husen i 3D
  const stralen = new THREE.Raycaster(), pek = new THREE.Vector2();
  let nerX = 0, nerY = 0, nerT = 0;
  const traffNr = (e) => {
    if (!radhusTraff || !radhus.visible) return 0;
    const rr = canvas.getBoundingClientRect();
    pek.set(((e.clientX - rr.left) / rr.width) * 2 - 1, -((e.clientY - rr.top) / rr.height) * 2 + 1);
    stralen.setFromCamera(pek, kamera);
    const t = stralen.intersectObject(radhusTraff, false)[0];
    if (!t) return 0;
    const l = t.point.clone().applyMatrix4(radhusMi);
    return Math.min(RH.n, Math.max(1, Math.floor(l.x / RH.b) + 1));
  };
  if (/narbild/.test(location.search)) window.__traff = traffNr;
  canvas.addEventListener('pointerdown', (e) => { nerX = e.clientX; nerY = e.clientY; nerT = performance.now(); });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - nerX, e.clientY - nerY) > 7 || performance.now() - nerT > 600) return;
    const nr = traffNr(e); if (nr) oppnaRadhus(nr);
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !drar) canvas.style.cursor = traffNr(e) ? 'pointer' : ''; });

  // nyp med två fingrar för att zooma (en finger rullar sidan som vanligt)
  let nypStart = 0, nypZoom = 1;
  canvas.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { nypStart = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); nypZoom = zoomMal; } }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2 || !nypStart) return;
    e.preventDefault();
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    zoomMal = Math.min(1.35, Math.max(.45, nypZoom * nypStart / d)); egenZoom = true;
  }, { passive: false });
  canvas.addEventListener('touchend', (e) => { if (e.touches.length < 2) nypStart = 0; });

  let aktiv = false, kMjuk = 0, innMjuk = 0, utMjuk = 0, nalSyns = false;
  let textBotten = 260;
  const hornen = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, -TJOCK]) hornen.push(new THREE.Vector3(sx * (B / 2 + .012), y, sz * (H / 2 + .012)));
  const kartText = sektion.querySelector('.karta__text');
  if (lugn && kartText) { const i = kartText.querySelector('.ingress'); if (i) i.textContent = 'Dra för att snurra. Tryck på en punkt.'; }   // utan film: texten säger vad som går att göra
  const matText = () => { if (kartText) textBotten = kartText.offsetTop + kartText.offsetHeight + 24; };
  new IntersectionObserver(([p]) => { aktiv = p.isIntersecting; }, { rootMargin: '150px' }).observe(sektion);

  html.classList.add('tre-d');
  function storlek() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    kamera.aspect = w / h; kamera.updateProjectionMatrix();
  }
  storlek(); matText(); document.fonts && document.fonts.ready.then(matText); addEventListener('resize', () => { storlek(); matText(); });

  const nalLager = document.getElementById('kartnalar');
  const nalPunkter = nalar.map((n) => {
    const u = +n.dataset.u, v = +n.dataset.v;
    n.style.left = ''; n.style.top = '';
    nalLager.appendChild(n);
    return { el: n, p: new THREE.Vector3((u - .5) * B, .024, (v - .5) * H) };
  });

  // Nålarnas skyltar får aldrig ligga på varandra: i prioritetsordning (projektets egen nål först) lyfts en
  // skylt som krockar med en redan placerad uppåt på en längre stav; räcker inte 110 px göms den medan krocken varar.
  const nalOrdning = [...nalPunkter].sort((a, b) => (b.el.querySelector('[data-hus3d]') ? 1 : 0) - (a.el.querySelector('[data-hus3d]') ? 1 : 0));
  nalPunkter.forEach((n) => { n.lyft = 0; n.knapp = n.el.querySelector('.nal__knapp'); });
  const matNalar = () => nalPunkter.forEach((n) => { n.w = n.knapp.offsetWidth || 120; n.h = n.knapp.offsetHeight || 40; });
  matNalar(); document.fonts && document.fonts.ready.then(matNalar); addEventListener('resize', matNalar);
  const placerade = [];
  function nalKrockar(visa) {
    placerade.length = 0;
    for (const n of nalOrdning) {
      let mal = 0, dold = false;
      if (visa && n.fram && !n.el.classList.contains('oppen')) {
        const x0 = n.x - n.w / 2 - 6, x1 = n.x + n.w / 2 + 6;
        for (let f = 0; f < 5; f++) {
          const yb = n.y - 14 - mal, yt = yb - n.h - 4;
          const k = placerade.find((q) => x0 < q.x1 && x1 > q.x0 && yt < q.yb && yb > q.yt);
          if (!k) break;
          mal = n.y - 14 - k.yt + 6;
          if (mal > 110) { dold = true; break; }
        }
        if (!dold) placerade.push({ x0, x1, yb: n.y - 14 - mal, yt: n.y - 14 - mal - n.h - 4 });
      }
      n.lyft += (mal - n.lyft) * .18; if (Math.abs(mal - n.lyft) < .3) n.lyft = mal;
      n.el.style.setProperty('--lyft', n.lyft.toFixed(1) + 'px');
      const z = nalPunkter.reduce((k, q) => k + (q.y < n.y ? 1 : 0), 0); if (z !== n.z) { n.z = z; n.el.style.zIndex = z; }   // närmast betraktaren ligger överst: en stav går aldrig över en annan skylt
      n.el.classList.toggle('synlig', visa && n.fram && !dold);
    }
  }

  const tmp = new THREE.Vector3();
  /* ---------- Filmen: rullningen flyger kameran genom området (vägen i karta-resa.js) ---------- */
  const GRUND = { opp: { az: -.3, polar: .98 }, slut: { az: .05, polar: .9 } };
  const hogkantNu = () => kamera.aspect < .95;
  const provKam = new THREE.PerspectiveCamera(30, 1, .1, 30);
  // översiktsvy: plattan läggs mitt i rutan mellan gränserna (andelar av bilden, -1..1) och så stor den ryms
  function oversikt(az, polar, g, ut) {
    provKam.aspect = kamera.aspect; provKam.fov = 30; provKam.updateProjectionMatrix();
    let d = ut.d || 3, x0, x1, y0, y1;
    for (let v = 0; v < 6; v++) {
      provKam.position.set(Math.sin(az) * Math.sin(polar) * d, Math.cos(polar) * d, Math.cos(az) * Math.sin(polar) * d); provKam.lookAt(0, 0, 0); provKam.updateMatrixWorld();
      x0 = y0 = 9; x1 = y1 = -9;
      for (const h of hornen) { tmp.copy(h).project(provKam); x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y); }
      d *= Math.max((x1 - x0) / (2 * g.sid), (y1 - y0) / (g.topp - g.botten));
    }
    ut.d = d; ut.pos = [Math.sin(az) * Math.sin(polar) * d, Math.cos(polar) * d, Math.cos(az) * Math.sin(polar) * d]; ut.sikt = [0, 0, 0]; ut.fov = 30;
    ut.fx = -(x0 + x1) / 2; ut.fy = (g.topp + g.botten) / 2 - (y0 + y1) / 2;
    return ut;
  }
  const grans = (slut) => {
    const ch = canvas.clientHeight || innerHeight, hk = hogkantNu(), topp = 1 - 2 * (slut && !lugn ? 84 : textBotten + (lugn && hk ? 96 : 0)) / ch;
    return slut ? { topp, botten: -1 + 2 * (hk ? 292 : lugn ? 150 : 100) / ch, sid: hk ? .98 : .97 }
      : { topp, botten: -1 + 2 * (hk ? ch * .14 : 30) / ch, sid: hk ? 1.04 : 1.1 };
  };
  const oppVy = {}, slutVy = {}, fri = {}, film_ = { pos: [0, 1, 0], sikt: [0, 0, 0], fov: 30, fx: 0, fy: 0 };
  let resan = null;
  const vandAz = () => (hogkantNu() ? -Math.PI / 2 : 0);
  function byggOm() {
    oversikt(vandAz() + GRUND.opp.az, GRUND.opp.polar, grans(false), oppVy); oversikt(vandAz() + GRUND.slut.az, GRUND.slut.polar, grans(true), slutVy);
    resan = byggResa({ X, Z, SM, hogkant: hogkantNu(), start: oppVy, slut: slutVy });
  }
  byggOm(); document.fonts && document.fonts.ready.then(byggOm); addEventListener('resize', byggOm);
  const FILM_SLUT = .94;                            // filmen är framme här; resten av rullningen hör till utforskandet
  // kapitlens korta texter
  const kapRuta = document.createElement('div'); kapRuta.className = 'karta__kap'; kapRuta.setAttribute('aria-hidden', 'true');
  kapRuta.innerHTML = resan.kap.map((k) => `<div data-k="${k.id}"><b>${k.namn}</b><span>${k.text}</span></div>`).join('');
  canvas.parentElement.appendChild(kapRuta);
  const kapEl = [...kapRuta.children]; let kapNu = -2;
  const satKap = (i) => { if (i === kapNu) return; kapNu = i; kapEl.forEach((n, k) => n.classList.toggle('pa', k === i)); kapRuta.classList.toggle('syns', i >= 0); };
  const vecP = new THREE.Vector3(), vecS = new THREE.Vector3(), senP = new THREE.Vector3(), senS = new THREE.Vector3(), forst = { pa: true };
  let popV = .5, kFart = 0, senT = 0, senG = 0;
  const t0 = performance.now();
  let skuggaKlar = false, skuggaSen = false, vilaN = 0, vagN = 0;
  renderer.shadowMap.autoUpdate = false;
  resning(lugn ? 3 : popV);
  // Bildtakten mäts för sig i rörelse och i vila. I rörelse sänks först skärpan (aldrig under skärmens halva), sedan
  // speglingen; i vila speglingen först och skärpan sist, och aldrig under skärmens egna bildpunkter.
  const filmLage = /film=/.test(location.search);
  const matt = { ror: [], vila: [], hojd: 0, t: 0 };
  const utanSpegling = () => { kvalitet = 0; };
  const mitten = (L) => [...L].sort((a, b) => a - b)[L.length >> 1];
  function kollaFart(t, ror) {
    const dt = t - matt.t; matt.t = t; if (dt <= 0 || dt > 250) return;
    const L = ror ? matt.ror : matt.vila; if (ror !== matt.sen) { matt.sen = ror; matt.hoppa = 5; } if (matt.hoppa-- > 0) return; L.push(dt); if (L.length < (ror ? 24 : 40)) return;
    const m = mitten(L); L.length = 0; const full = fullSkarpa();
    if (ror) {
// hjälpte inte lägre upplösning är det inte grafikkortet som bromsar: tillbaka till full skärpa, och inga fler försök
      if (matt.prov) { if (m > matt.prov.m * .88) { skarpa.f = matt.prov.f; skarpa.last = true; } matt.prov = null; return; }
      if (m > 21) {
        const ny = skarpa.f * full > 1.01 ? 1 / full : m > 30 && kvalitet < 1 ? .8 / full : 0;
        if (kvalitet > 0 && m > 24) { if (kvalitet > 1) kvalitet = 1; else utanSpegling(); }
        else if (ny && ny < skarpa.f - .01 && !skarpa.last) { matt.prov = { m, f: skarpa.f }; skarpa.f = ny; }
      }
      else if (m < 17.2 && skarpa.f < 1 && ++matt.hojd === 8) skarpa.f = 1;   // var det bara en tillfällig belastning? ett nytt försök
    } else if (m > 36) {
      if (kvalitet > 1) kvalitet = 1; else if (kvalitet > 0) utanSpegling();
      else skarpa.vila = Math.max(Math.min(devicePixelRatio || 1, 2) / full, skarpa.vila * .82);
    }
  }
  // byter upplösning bara när den ska ändras (duken ritas om i samma bildruta: inget blink)
  function satSkarpa(t, ror) {
    if (ror) skarpa.rort = t;
    const mal = fullSkarpa() * (t - skarpa.rort < 200 ? Math.min(skarpa.f, 1) : skarpa.vila);
    if (Math.abs(mal - skarpa.nu) < .02) return;
    skarpa.nu = mal; renderer.setPixelRatio(mal);
  }
  function ram(t) {
    requestAnimationFrame(ram);
    if (typeof window.__hus3dKlocka === 'number') t = window.__hus3dKlocka;   // provning: samma frysta klocka som visaren
    if (!aktiv || document.hidden || pausad) { senT = 0; if (filmSpelar) { film.pausa(); filmSpelar = false; } return; }
    if (!filmSpelar) { film.spela(); filmSpelar = true; }
    const dtR = senT ? Math.min(.05, Math.max(.001, (t - senT) / 1000)) : 0; senT = t;
    const r = sektion.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    // kritiskt dämpad fjäder mot rullningens läge: mjuk start och mjukt stopp, oberoende av bildtakten
    if (!dtR) { kMjuk = k; kFart = 0; }
    else { const w = 11, x = kMjuk - k, q = (kFart + w * x) * dtR, d = Math.exp(-w * dtR); kFart = (kFart - w * q) * d; kMjuk = k + (x + q) * d; }
    // Resan in och ut: medan avsnittet rullar in stiger plattan fram ur fjärran (lyfts, fälls och vrids till sin
    // hemmapose); när man rullat förbi glider den mjukt bort. Följer rullningen med dämpning, åt båda hållen.
    const vh = innerHeight;
    const inR = Math.min(1, Math.max(0, 1 - r.top / (vh * 1.15))), utR = Math.min(1, Math.max(0, (vh - r.bottom) / vh));
    const dr = dtR ? 1 - Math.exp(-dtR / .18) : 1; innMjuk += (inR - innMjuk) * dr; utMjuk += (utR - utMjuk) * dr;
    const ia = 1 - innMjuk, ea = ia * ia * (3 - 2 * ia), ub = utMjuk * utMjuk * (3 - 2 * utMjuk);
    musXm += (musX - musXm) * .05; musYm += (musY - musYm) * .05;
    if (!drar) { azFart *= .94; azDrag += azFart; }
    const e = kMjuk;
    // Uppbyggnaden: bruket står redan när plattan skymtar, vågen går vidare medan den rullar in och är framme i norra
    // delen långt innan kameran kommer dit. Den går i egen takt (hinner alltid klart) och det som rest sig står kvar.
    const vag = Math.min(1, .34 + .4 * THREE.MathUtils.smoothstep(inR, .3, .95) + .3 * Math.min(1, e / .07));
    if (popV < 1.75) popV = Math.min(1.75, Math.max(popV, Math.min(vag * 1.75, popV + dtR * 1.15)));
    let pop = lugn ? 3 : popV;
    if (popKlick && !lugn) { const k = Math.min(1, Math.max(0, (t - popKlick) / 900)); pop = popV = Math.max(pop, 1.75 * k * k * (3 - 2 * k)); }
    stegSank(t);
    if (resning(pop)) { if (++vagN % 5 === 1) renderer.shadowMap.needsUpdate = true; skuggaKlar = false; }
    else if (!skuggaKlar) { renderer.shadowMap.needsUpdate = true; skuggaKlar = true; }
    vattenUni.uTid.value = (t - t0) / 1000;
    guppa(pop, (t - t0) / 1000);

    zoom += (zoomMal - zoom) * .08; tvaD += (tvaDMal - tvaD) * .07; fokus.lerp(fokusMal, .06);
    const p = lugn ? 1 : Math.min(1, e / FILM_SLUT), g = lugn ? 1 : THREE.MathUtils.smoothstep(p, .84, .985), framme = p > .955 && utMjuk < .5;   // g: 0 filmen styr, 1 man utforskar själv
    if (framme !== forst.framme) { forst.framme = framme; verktyg.classList.toggle('synlig', framme); dygn.classList.toggle('synlig', framme); }
    if (Math.abs(tidMal - tid0) > .002) { tid0 += (tidMal - tid0) * .1; satDygn(tid0); renderer.shadowMap.needsUpdate = true; }
    // Filmens kamera för det här rullningsläget, plus det man själv gjort (snurrat, zoomat, valt en punkt) i översikten
    if (!drar && g < .5) { const aterg = Math.exp(-dtR / .5); azDrag = Math.atan2(Math.sin(azDrag), Math.cos(azDrag)) * aterg; tiltDrag *= aterg; }   // i filmen fjädrar en vridning tillbaka
    resan.vid(p, film_); vecP.fromArray(film_.pos); vecS.fromArray(film_.sikt);
    const egen = g > 0 && (Math.abs(azDrag) > 1e-4 || Math.abs(tiltDrag) > 1e-4 || Math.abs(zoom - 1) > 1e-4 || tvaD > 1e-4 || fokus.lengthSq() > 1e-8);
    let fx = film_.fx, fy = film_.fy;
    const azSlut = p >= 1 || lugn ? (lugn ? 0 : .16 * Math.min(1, Math.max(0, (e - FILM_SLUT) / (1 - FILM_SLUT)))) : 0;   // sista biten rullning: en långsam sväng, aldrig helt stilla
    if (egen || azSlut) {
      const polar = THREE.MathUtils.clamp(THREE.MathUtils.lerp(GRUND.slut.polar + tiltDrag, .015, tvaD), .015, 1.36), az = vandAz() + GRUND.slut.az + azDrag + azSlut;
      oversikt(az, polar, grans(true), fri);
      const d = fri.d * zoom, z = zoom < .98 ? zoom : 1;
      vecP.x += (fokus.x + Math.sin(az) * Math.sin(polar) * d - slutVy.pos[0]) * g; vecP.y += (Math.cos(polar) * d - slutVy.pos[1]) * g; vecP.z += (fokus.z + Math.cos(az) * Math.sin(polar) * d - slutVy.pos[2]) * g;
      vecS.x += fokus.x * g; vecS.z += fokus.z * g; fx += (fri.fx * z - slutVy.fx) * g; fy += (fri.fy - slutVy.fy) * g;
    }
    // musen (och en dragning mitt i filmen) vrider blicken lite runt siktpunkten; in- och utrullningen backar kameran
    const vrid = musXm * THREE.MathUtils.lerp(.04, .08, g) + THREE.MathUtils.clamp(azDrag, -.4, .4) * (1 - g) + .3 * ea - .2 * ub, bak = 1 + .32 * ea + .25 * ub;
    vecP.sub(vecS); { const c = Math.cos(vrid), n = Math.sin(vrid), x = vecP.x * c + vecP.z * n; vecP.z = vecP.z * c - vecP.x * n; vecP.x = x; } vecP.multiplyScalar(bak); vecP.y *= 1 + musYm * .06; vecP.add(vecS);
    if (vecP.y < 16 * SM) vecP.y = 16 * SM;
    const avst = vecP.distanceTo(vecS), basFov = film_.fov, lx = vecS.x, ly = vecS.y, lz = vecS.z, az = Math.atan2(vecP.x - vecS.x, vecP.z - vecS.z);
    scen.fog.near = Math.max(.75, avst * .95); scen.fog.far = Math.max(3.4, avst * 3.4);
    kamera.position.copy(vecP); kamera.near = Math.min(.1, Math.max(.006, vecP.y * .3)); kamera.fov = basFov;
    const ror = drar || flyg.t0 || (flugit && flyg.drift) || senP.distanceTo(vecP) + senS.distanceTo(vecS) > avst * .0012;
    senP.copy(vecP); senS.copy(vecS);
    if (!filmLage && !(flugit && flyg.k >= 1)) kollaFart(t, !!ror); else matt.t = t;
    if (!filmLage) satSkarpa(t, !!ror);
    { let i = -1; if (!lugn && !flugit && innMjuk > .97 && utMjuk < .05) for (let q = 0; q < resan.kap.length; q++) if (p >= Math.max(.115, resan.kap[q].fran)) i = q; if (i === resan.kap.length - 1 && (p < .955 || e > .99 || egen)) i = p < .955 ? -1 : i; if (egen || i === resan.kap.length - 1) i = -1; satKap(i); }   // översikten har ingen kapiteltext, och då ingen toning i botten heller
    nal_.style.transform = `rotate(${(az * 180 / Math.PI).toFixed(1)}deg)`;
    kamera.lookAt(lx, ly, lz);
    kamera.updateProjectionMatrix();
    kamera.projectionMatrix.elements[8] = -fx;
    kamera.projectionMatrix.elements[9] = -fy - .22 * ub;   // plattan ligger alltid under rubriken, också medan avsnittet rullar in
    kamera.projectionMatrixInverse.copy(kamera.projectionMatrix).invert();
    if (flyg.t0 || flyg.k > 0) {
      let lamna = null;
      if (flyg.t0) {
        if (flyg.t0 < -1) { flyg.t0++; } else if (flyg.t0 < 0) flyg.t0 = t;   // ner: två bildrutor stilla först (LOD-bytet sker där)
        const ft = flyg.t0 < 0 ? 0 : Math.min(1, (t - flyg.t0) / flyg.tid);
        const kurva = flyg.ner ? nerKurva(ft, flyg.slut) : inUt3(ft);
        flyg.k = flyg.fran + (flyg.mal - flyg.fran) * kurva;
        if (ft >= 1) { flyg.k = flyg.mal; lamna = flyg.klar; flyg.klar = null; }
      }
      // efter överlämningen: kameran glider vidare i sin fart, som klingar av
      if (flyg.drift && !flyg.t0 && flyg.k >= 1) {
        const d = flyg.drift, dt = Math.min(.05, Math.max(0, (t - d.t) / 1000)), k = Math.exp(-dt / .9); d.t = t;
        // farten glider (τ 0,9 s) över i en långsam sväng runt siktpunkten: kameran står aldrig still innan
        // visaren tagit över (åt det håll den redan rörde sig i sidled)
        const rx = flyg.posW.x - flyg.siktW.x, rz = flyg.posW.z - flyg.siktW.z;
        if (d.sv === undefined) d.sv = (d.p.x * -rz + d.p.z * rx) >= 0 ? 1 : -1;
        const w = .07 * d.sv, mal = tmpD.set(-rz * w, 0, rx * w);
        flyg.posW.addScaledVector(d.p, dt); flyg.siktW.addScaledVector(d.m, dt);
        d.p.lerp(mal, 1 - k); d.m.multiplyScalar(k);
      }
      const fk = flyg.k, p8 = kamera.projectionMatrix.elements[8], p9 = kamera.projectionMatrix.elements[9];
      const vanlig = tmp.set(lx, ly, lz).clone();
      if (lamna) {
        // överlämning i farten: hastigheten och den exakta tiden då kameran står i fran.pos följer med till visaren
        flyg.fart = farten(kamera.position, flyg.posW, flyg.buge);
        flyg.malFart = farten(vanlig, flyg.siktW, 0);
        flyg.drift = { p: fartW(kamera.position, flyg.posW, flyg.buge), m: fartW(vanlig, flyg.siktW, 0), t: t };
        flyg.tSlut = flyg.t0 + flyg.tid;
        flyg.t0 = 0; flyg.efter = 12;
      }
      // lätt båge: kameran lyfter lite mitt i flygningen, mer ju längre den har kvar
      const rk = rKvar(fk);
      kamera.position.lerp(flyg.posW, 1 - rk); kamera.position.y += 2 * flyg.buge * rk * (1 - rk);   // lätt båge
      kamera.lookAt(vanlig.lerp(flyg.siktW, 1 - rk));
      kamera.near = THREE.MathUtils.lerp(kamera.near, .004, Math.min(1, fk * 1.6)); kamera.fov = THREE.MathUtils.lerp(basFov, flyg.fov, fk);
      kamera.updateProjectionMatrix();
      kamera.projectionMatrix.elements[8] = p8 * (1 - fk); kamera.projectionMatrix.elements[9] = p9 * (1 - fk);
      kamera.projectionMatrixInverse.copy(kamera.projectionMatrix).invert();
      if (lamna) lamna();
    }
    if (radhus) laddaRadhusUte();   // hämtas på ledig tid så fort kartan syns, långt innan filmen når raden
    if (radhusUte) {                                            // nära: detaljerad modell, långt bort: den enkla
      // på väg ner (och framme) visas den detaljerade raden direkt från flygningens första, stilla bildruta:
      // dess första bild kostar mest, och då står kameran still i stället för att hacka mitt i farten
      const vill = (flyg.ner && flugit) || kamera.position.distanceTo(radhus.position) < (radhusUte.grupp.visible ? .36 : .33), nara = vill && (radhusUte.grupp.visible || arVarm(radhusUte.grupp));
      // LOD-bytet: mitt i flygningen ritas skuggkartan (4096²) inte om – platshållaren och den detaljerade raden
      // kastar nästan samma skugga – utan först när kameran står still (annars ett hack precis i inflygningen)
      if (radhusUte.grupp.visible !== nara) { radhusUte.grupp.visible = nara; radhus.userData.enkel.forEach((m) => { m.visible = !nara; }); skuggaSen = true; }
    }
    // (inte heller i överlämningens sista bildrutor: då tonar visaren in över kartan)
    if (flyg.efter > 0) flyg.efter--;
    else if (skuggaSen && !flyg.t0 && t - skarpa.rort > 600) { /* hela skuggkartan: bara i verklig vila, aldrig mitt i filmen */ skuggaSen = false; renderer.shadowMap.needsUpdate = true; }
    // framme och visaren byggs: kameran svävar nästan stilla – var fjärde bildruta räcker, resten av tiden går till bygget
    if (vantar === 2 && flugit && flyg.k >= 1 && !flyg.t0 && flyg.efter <= 0 && (vilaN = (vilaN + 1) % 4)) return;
    kamera.updateMatrixWorld();
    { // låga vyer: havet, skogen och himlen fortsätter till horisonten; översikterna: plattan svävar som en modell
      const kf = resan.kap[resan.kap.length - 1].fran, a = Math.max(lugn ? 0 : THREE.MathUtils.smoothstep(p, .05, .12) * (1 - THREE.MathUtils.smoothstep(p, kf + (1 - kf) * .12, kf + (1 - kf) * .78)) * (1 - ub), THREE.MathUtils.smoothstep(flyg.k, .08, .62));
      himmel.kupol.visible = a > .01; himmel.uniforms.uAlfa.value = a; himmel.uniforms.uLyft.value = (1 - THREE.MathUtils.smoothstep(flyg.k, .1, .8)) * THREE.MathUtils.smoothstep(dygnTid, 6, 9) * (1 - THREE.MathUtils.smoothstep(dygnTid, 17, 19.5)); varld.sat(a); }
    // träden: full form när man är nära (zoom eller flygning), den lätta i översikten och i speglingen
    // (spegeln ritar samma urval av träd som duken, och aldrig i samma bildruta som skuggkartan)
    if (!window.__utanSpegel && ++spegelN >= (bytt ? [6, 3, 2][kvalitet] : 1e9) && (!renderer.shadowMap.needsUpdate || spegelN > 12)) { const sk = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; spegelN = 0; spegla(); renderer.shadowMap.needsUpdate = sk; }
    valjTrad(renderer.shadowMap.needsUpdate, tradNya); tradNya = false;   // när skuggkartan ritas om ska även träd utanför bild med
    renderer.render(scen, kamera);

    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const visaNal = framme && flyg.k < .02 && innMjuk > .97 && utMjuk < .03;   // nålarna först när plattan landat
    if (visaNal !== nalSyns) { nalSyns = visaNal; nalPunkter.forEach((n, i) => { n.el.style.transitionDelay = visaNal ? (i * .09).toFixed(2) + 's' : '0s'; }); }
    for (const n of nalPunkter) {
      tmp.copy(n.p).project(kamera);
      n.x = (tmp.x * .5 + .5) * cw; n.y = (-tmp.y * .5 + .5) * ch; n.fram = tmp.z < 1;
      n.el.style.transform = `translate3d(${n.x.toFixed(1)}px, ${n.y.toFixed(1)}px, 0)`;
    }
    nalKrockar(visaNal);
  }
  requestAnimationFrame(ram);
}
