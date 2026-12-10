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
import { vattenFilm, FILM_GLSL } from './vattenfilm.js';
import { skapaKartStil, byggKartHus, byggKartKvarter, tradFarg, svenskaHus } from './karta-stil.js?v=11';

const html = document.documentElement;
const sektion = document.getElementById('karta');
const canvas = document.getElementById('karta3d');
const nalar = [...document.querySelectorAll('#karta .nal')];
const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;

const laddaBild = (src) => new Promise((ok, fel) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fel; i.src = src; });

if (sektion && canvas && !html.classList.contains('stilla')) {
  starta().catch((e) => { window.__fel = String(e && e.stack || e); console.warn('3D-kartan kunde inte starta', e); });
}

async function starta() {
  const mobil = innerWidth < 820;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio || 1, mobil ? 1 : 1.5), mobil ? 2 : 2.5)); // skarpt på Retina- och 4K-skärmar
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;            // med radie: mjuka, naturliga skuggkanter

  const vagNatP = fetch('foto/karta-vagar.json?v=1').then((r) => (r.ok ? r.json() : null)).catch(() => null);   // gatunätet (verktyg/miljo/vagar.py)
  const [bas, vattenBild, modell, illBild] = await Promise.all([
    laddaBild('foto/karta-bas.jpg?v=97'), laddaBild('foto/karta-vatten.png?v=97'),
    fetch('foto/karta-modell.json?v=100').then((r) => r.json()),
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
  modell.hus = svenskaHus(modell);   // villor med sadeltak, pannor och målad panel – samma hus som visarens bakgrund
  modell.block = modell.block.filter((bl) => { for (let k = 0; k < bl.p.length; k += 2) if (!inom(bl.p[k], bl.p[k + 1], 8)) return false; return true; });
  modell.trad = modell.trad.filter(([px, py, rr]) => inom(px, py, rr * .8 + 2));
  const Z = (py) => (py / modell.h - .5) * H;

  const scen = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(30, 1, .1, 30);

  /* ---------- Himmel att spegla: kvällsljus ---------- */
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#22435f'); gr.addColorStop(.36, '#7e9bb4'); gr.addColorStop(.5, '#f1d3ab'); gr.addColorStop(.56, '#9aa7ad'); gr.addColorStop(1, '#13232f');
    x.fillStyle = gr; x.fillRect(0, 0, 512, 256);
    const sol = x.createRadialGradient(140, 118, 2, 140, 118, 70);
    sol.addColorStop(0, 'rgba(255,236,200,1)'); sol.addColorStop(1, 'rgba(255,236,200,0)');
    x.fillStyle = sol; x.fillRect(0, 0, 512, 256);
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer);
    scen.environment = pm.fromEquirectangular(t).texture;
    pm.dispose(); t.dispose();
  }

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
  const markUni = { uKlass: { value: null }, uGrasT: { value: null }, uPlattT: { value: null }, uStenT: { value: null }, uMark: { value: new THREE.Vector2(modell.b * MPB, modell.h * MPB) } };
  {
    const KS = 2, KW = Math.round(modell.b * KS), KH = Math.round(modell.h * KS);
    const lager = (farg, rita) => {
      const c = document.createElement('canvas'); c.width = KW; c.height = KH;
      const x = c.getContext('2d'); x.scale(KS, KS); x.lineCap = x.lineJoin = 'round'; x.fillStyle = x.strokeStyle = farg; rita(x); return c;
    };
    const nat = { ...(vagNat || { vagar: [], ytor: [] }) };
    nat.vagar = [...(nat.vagar || []), ...extraVagar];
    const gator = (x, extra) => nat.vagar.forEach((v) => {
      const p = v.p; x.lineWidth = (v.b + extra) / MPB; x.beginPath();
      for (let k = 0; k < p.length; k += 2) x[k ? 'lineTo' : 'moveTo'](p[k], p[k + 1]);
      x.stroke();
    });
    const ytor = (x, utat) => {
      x.beginPath();
      nat.ytor.forEach((r) => { for (let k = 0; k < r.length; k += 2) x[k ? 'lineTo' : 'moveTo'](r[k], r[k + 1]); x.closePath(); });
      x.fill('evenodd'); if (utat) { x.lineWidth = 2 * utat / MPB; x.stroke(); }
    };
    const R = lager('#f00', (x) => { gator(x, 0); ytor(x, 0); });
    const G = lager('#0f0', (x) => { gator(x, 5); ytor(x, 1); });
    const Bl = lager('#00f', (x) => {
      gator(x, 24);
      const d = 8 / MPB;
      modell.hus.forEach(([cx, cy, l, b, v]) => { x.save(); x.translate(cx, cy); x.rotate(v * Math.PI / 180); x.fillRect(-(l + d) / 2, -(b + d) / 2, l + d, b + d); x.restore(); });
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
        float skog = gron * (1. - smoothstep(.25, .34, lS));
        float n1 = texture2D(uVagM, m / 260.).b, n2 = texture2D(uVagM, m / 47. + .3).b, n3 = texture2D(uVagM, m / 9. + .7).b;
        // gräsmatta: dämpat svenskt gräs, fläckvis torrare och mörkare, fotot i två skalor
        vec3 gf = texture2D(uGrasT, m / 2.6).rgb / vec3(.31, .227, .1), gf2 = texture2D(uGrasT, m / 9.3 + .37).rgb / vec3(.31, .227, .1);
        vec3 Gr = mix(vec3(.05, .078, .028), vec3(.08, .088, .04), smoothstep(.35, .85, n1));
        Gr = mix(Gr, vec3(.046, .062, .028), smoothstep(.55, .9, n3) * .5);                 // mörkare, frodigare fläckar
        Gr *= (.8 + .38 * n2) * mix(vec3(1.), mix(gf, gf2, .4), .75);
        // skogsbotten: mossa, ris och barr; bildens skogsmönster ger variation under kronorna
        vec3 Fo = mix(vec3(.042, .05, .026), vec3(.068, .055, .034), smoothstep(.4, .75, n2)) * (.8 + .4 * n3);
        Fo = mix(Fo, kb * vec3(.5, .52, .42), .3) * mix(vec3(1.), gf, .3);
        vec3 c = mix(Gr, Fo, skog);
        // (sjö) sand: ren varm sand (tex/sand-diff, Poly Haven CC0) i två skalor, fuktig och mörkare närmast vattnet
        vec3 sdT = texture2D(uSandT, m / 1.8).rgb / vec3(.231, .176, .109), sdT2 = texture2D(uSandT, m / 6.3 + .41).rgb / vec3(.231, .176, .109);
        vec3 Sa = vec3(.43, .345, .22) * mix(vec3(1.), mix(sdT, sdT2, .35), .5) * (.92 + .16 * n2);
        float vatB = textureLod(uVatM, vMapUv, 2.5).r;
        Sa = mix(Sa, Sa * vec3(.56, .58, .62), smoothstep(.04, .3, vatB));
        c = mix(c, Sa, sand);
        vec3 st = texture2D(uStenT, m / 1.7).rgb / vec3(.168, .147, .105);
        vec3 Ah = mix(vec3(.085, .084, .08), vec3(.062, .062, .061), smoothstep(.3, .7, n2)) * mix(vec3(1.), st, .4) * (.9 + .2 * n3);   // gårdar: grå betong och äldre asfalt
        vec3 Pv = texture2D(uPlattT, m / 1.1).rgb / vec3(.136, .112, .086) * vec3(.17, .167, .16);   // trottoarens plattor
        vec3 As = vec3(.046, .048, .052) * mix(vec3(1.), st, .3) * (.88 + .24 * n3);         // asfalt
        c = mix(c, Ah, hard);
        c = mix(c, Pv, pav);
        c = mix(c, vec3(.34, .335, .325), kant);                                            // kantsten i granit
        c = mix(c, As, asf);
        // (sjö) under vattenbrynet (där vattnet är halvgenomskinligt) mörk våt sandbotten, inte illustrationens ljusa strandlinje
        c = mix(c, vec3(.1, .092, .066) * (.85 + .3 * n3), smoothstep(.08, .45, texture2D(uVatM, vMapUv).r) * (1. - asf) * (1. - pav));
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
  }).catch(() => {});
  const vattenGeo = new THREE.PlaneGeometry(B, H); vattenGeo.rotateX(-Math.PI / 2);
  const vatten = new THREE.Mesh(vattenGeo, new THREE.ShaderMaterial({
    uniforms: vattenUni, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      uniform mat4 uSpegelM; varying vec2 vUv; varying vec3 vW; varying vec4 vSp;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vSp = uSpegelM * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMask; uniform float uTid, uRadie, uNatt, uGyllen; uniform vec3 uGlans, uSolFarg; uniform vec2 uStorlek;
      uniform sampler2D uSpegel; varying vec4 vSp; uniform sampler2D uSjoDjup; uniform float uDjupPa;
      ${FILM_GLSL}
      varying vec2 vUv; varying vec3 vW;
      float kant(vec2 p){ vec2 q = abs(p) - uStorlek * .5 + uRadie; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadie; }
      uniform sampler2D uVag;
      const mat2 R1 = mat2(.8, .6, -.6, .8), R2 = mat2(.28, -.96, .96, .28);
      vec2 lut(vec2 uv){ return texture2D(uVag, uv).rg * 2. - 1.; }
      void main(){
        float k = kant(vW.xz);
        if (k > 0.) discard;
        float m = texture2D(uMask, vUv).r;
        if (m < .01) discard;
        float t = uTid;
        float avst = length(cameraPosition - vW);
        float fin = 1. - smoothstep(1.1, 2.6, avst);
        vec2 p = vW.xz;
        // tre lager krusningar som glider åt olika håll – formas om mjukt, högst ~0,3 Hz
        vec2 sl0 = lut(p * 2.2 + vec2(t * .010, t * .006));
        vec2 sl = sl0
                + lut(R1 * p * 5.3 - vec2(t * .016, -t * .010)) * .7
                + lut(R2 * p * 11.7 + vec2(-t * .022, t * .015)) * .45 * fin;
        // vindfält: stora, långsamt vandrande partier med krusning och blankare vatten emellan
        float vind = smoothstep(.2, .8, texture2D(uVag, p * .32 + vec2(t * .0016, t * .001)).b);
        float A = .085 * (.35 + .65 * vind) * mix(.5, 1., smoothstep(.25, .8, normalize(cameraPosition - vW).y));
        vec3 n = normalize(vec3(-sl.x * A, 1., -sl.y * A));
        // riktigt vatten från filmen: äkta krusningar och glitter, tonas in när filmen spelar
        vec3 fv = filmVag(p, 9.);
        float fp = uFilmPa * fin;
        n = normalize(n + vec3(-fv.x, 0., -fv.y) * .0016 * fp);
        vec3 v = normalize(cameraPosition - vW);
        float fres = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        // himlen som speglas: varm horisont, klar blå högre upp
        vec3 himmel = mix(mix(vec3(.93, .8, .66), vec3(1., .62, .38), uGyllen), vec3(.42, .56, .7), smoothstep(0., .3, r.y));
        himmel = mix(himmel, vec3(.2, .33, .48), smoothstep(.3, .95, r.y));
        // riktig spegling: hus, träd, båtar och tända fönster, krusad av vågorna
        vec4 sp = texture2D(uSpegel, vSp.xy / vSp.w + sl0 * .006 + n.xz * .03);
        vec3 spc = pow(clamp(sp.rgb, 0., 1.), vec3(1. / 2.2));
        himmel = mix(himmel, spc, sp.a * .9);
        float grunt = 1. - smoothstep(.45, .98, m);
        vec3 djup = mix(vec3(.05, .16, .26), vec3(.08, .22, .32), vind * .6 + texture2D(uVag, vW.xz * .6).b * .4);
        // Vid sjön: vattnets kropp efter djupet – i det grunda skymtar botten (sand, sten) genom vattnet, med
        // ljusets utsläckning per färg (rött först); ute på djupet illustrationens mörkblå
        float dj = uDjupPa > .5 ? texture2D(uSjoDjup, vUv).r * 8. : mix(.2, 6., 1. - grunt);
        vec3 ext = exp(-dj * vec3(1.7, 1.05, 1.3));
        vec3 bot = vec3(.40, .36, .27) * (.82 + .3 * texture2D(uVag, p * 3.1).b);
        djup = mix(djup, bot * vec3(.42, .6, .56), ext * .75);   // (sjö) grunt vatten: grönblått över sandbotten, inte en grå rand
        vec3 c = mix(djup, himmel, clamp(.1 + fres * 1.6 + sp.a * .32, 0., 1.));
        // krusningen syns som små ljusskiftningar mot solen
        vec3 sol = normalize(vec3(-.6, .7, -.35));
        c *= 1. + (dot(n, sol) - sol.y) * 2.4;
        float g = max(dot(r, uGlans), 0.);
        float glans = (pow(g, 160.) * .35 * fin + pow(g, 30.) * .09) * (.4 + .6 * vind);
        // gyllene timmen: bred, glittrande solgata i solens färg
        glans += (pow(g, 10.) * .35 + pow(g, 70.) * 1.1 * fin) * uGyllen * (.45 + .55 * vind);
        glans += pow(g, 7.) * .07 * (.5 + .5 * vind);   // mjuk gloria kring solglittret (som ett lätt bloom)
        c += mix(uSolFarg, vec3(1., .66, .32), uGyllen * .8) * glans;
        himmel = himmel;
        // skum: en smal, trasig rand mot stranden som andas med svallet (mjuka vågtexturer, inget hashbrus)
        float nb = texture2D(uVag, p * 9. + t * vec2(.010, -.007)).b, nb2 = texture2D(uVag, R2 * p * 23. - t * vec2(.008, .005)).b;
        float andas = .5 + .5 * sin(t * .8 + p.x * 140. + p.y * 110.);
        // (sjö) randen följer också vattenmaskens kant (några meter ut), så den syns även på avstånd
        float mB = textureLod(uMask, vUv, 1.).r;
        float nb3 = texture2D(uVag, R1 * p * 61. + t * vec2(.012, .009)).b;                   // finare trasighet (~10 m)
        // (sjö) smal rand som tonar ut i vattnet; längs stranden växlar den mellan tätare skum och nästan inget (~50 m)
        float langs = smoothstep(.3, .75, texture2D(uVag, p * 14. + .2).b * .6 + texture2D(uVag, R2 * p * 37. + .7).b * .4);
        float rand = pow(max(1. - smoothstep(0., .14 + .1 * andas, dj), 1. - smoothstep(.6, .82 + .04 * andas, mB)), 1.6) * smoothstep(.04, .3, m) * (.25 + .75 * langs);
        float skum = rand * smoothstep(.5, .72, nb * .25 + nb2 * .3 + nb3 * .45 + .18 * rand) * (1. - .85 * uNatt) * (1. - smoothstep(3.5, 6., avst));
        c = mix(c, vec3(.8, .84, .84) * (.55 + .45 * min(1., dot(uSolFarg, vec3(.33)))), skum * .75);
        // natt: mörkblått vatten med kallt månljus i krusningen
        c = mix(c, djup * vec3(.35, .42, .6) + vec3(.03, .05, .09) * fres + vec3(.7, .78, .95) * (pow(g, 220.) * .6 + pow(g, 40.) * .035) * (.3 + .7 * vind) + spc * sp.a * (.45 + fres), uNatt);
        float a = max(smoothstep(.04, .6, m) * clamp(.95 + fres * .1, 0., .995), skum * .85 * smoothstep(.02, .1, m)); // täcker målade linjer under ytan helt
        gl_FragColor = vec4(pow(max(c, 0.), vec3(2.2)), a * smoothstep(0., -.004, k));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  vatten.position.y = .0006;
  scen.add(vatten);
  const film = vattenFilm(THREE); vattenUni.uFilm.value = film.tex; vattenUni.uFilmPa = film.redo;
  let filmSpelar = false;
  // Spegelkamera (som three.js Reflector): scenen speglas i vattenytan i halv upplösning, sneda klipp tar bort allt under ytan
  let kvalitet = 2;                                  // 2 full, 1 lättare spegling, 0 ingen spegling – sänks automatiskt om kartan går trögt
  const spegelRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
  vattenUni.uSpegel.value = spegelRT.texture;
  const spegelKam = new THREE.PerspectiveCamera(), spegelRot = new THREE.Matrix4(), spegelVy = new THREE.Vector3(), spegelMal = new THREE.Vector3();
  const spegelPlan = new THREE.Plane(), spegelK = new THREE.Vector4(), spegelQ = new THREE.Vector4(), spegelStorlek = new THREE.Vector2();
  function spegla() {
    if (kvalitet < 1 || window.__utanSpegel) return;
    const h = vatten.position.y;
    renderer.getDrawingBufferSize(spegelStorlek);
    const f = (mobil ? .4 : .5) * (kvalitet > 1 ? 1 : .6), w = Math.max(2, Math.round(spegelStorlek.x * f)), hh = Math.max(2, Math.round(spegelStorlek.y * f));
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
    vatten.visible = false;
    const fore = renderer.getRenderTarget();
    renderer.setRenderTarget(spegelRT); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scen, spegelKam);
    renderer.setRenderTarget(fore);
    vatten.visible = true;
  }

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
        vec3 c = vec3(.17, .22, .11);                                                     // grästorv (dämpad, som marken ovanpå)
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
    gr.addColorStop(0, 'rgba(0,0,0,.72)'); gr.addColorStop(.45, 'rgba(0,0,0,.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    const sk = new THREE.Mesh(new THREE.PlaneGeometry(B * 1.5, H * 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    sk.rotation.x = -Math.PI / 2; sk.position.set(.07, -TJOCK - .11, .06);   // mjuk fallskugga: plattan svävar som en modell
    scen.add(sk);
  }

  /* ---------- Gemensamt: när en sak reser sig ---------- */
  const slump = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const fordrojning = (px, py, i) => (px / modell.b) * 1.05 + (py / modell.h) * .12 + slump(i) * .1;
  const studs = (t) => { if (t <= 0) return 0; if (t >= 1) return 1; const s = 1.7, u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
  const vaxt = (pop, d) => studs((pop - d) / .32);

  /* ---------- Hus, kvarter och hallar: illustrationens färger och takformer (karta-stil.js) ----------
     Varje hus har taket, fasaden, takformen och våningarna som illustrationen visar (verktyg/karta-stil.py).
     Skalenliga i höjd, som Terasshusen bredvid. */
  const stil = skapaKartStil(THREE, { renderer, illustration: illBild });
  const kartRam = { lok: (px, py) => [X(px), Z(py)], m: S, meter: SM, vrid: 0, y0: 0, b: modell.b, h: modell.h };
  const husB = byggKartHus(THREE, stil, modell.hus, kartRam);
  husB.mesher.forEach((m) => scen.add(m));
  const hus = husB.former.map((h, k) => ({ ...h, f: fordrojning(modell.hus[h.i][0], modell.hus[h.i][1], h.i), k }));
  const block = byggKartKvarter(THREE, stil, modell.block, kartRam).map(({ mesh, form, index }) => {
    mesh.scale.y = .001; scen.add(mesh);
    let sx = 0, sy = 0; const p = modell.block[index].p; for (let k = 0; k < p.length; k += 2) { sx += p[k]; sy += p[k + 1]; }
    return { m: mesh, f: fordrojning(sx / (p.length / 2), sy / (p.length / 2), index + 999), form, x: X(sx / (p.length / 2)), z: Z(sy / (p.length / 2)) };
  });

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
  function forvarm(rot) {
    ledig(() => {
      const tx = new Set();
      rot.traverse((o) => {
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        ms.forEach((m) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) tx.add(v); } });
      });
      try { tx.forEach((t) => renderer.initTexture(t)); } catch (e) { /* äldre three: laddas vid första bilden */ }
      const p = renderer.compileAsync ? renderer.compileAsync(rot, kamera, scen) : Promise.resolve(renderer.compile(rot, kamera, scen));
      p.then(() => { rot.userData.forvarmd = true; if (rot !== scen) ledig(() => provRita(rot)); }).catch(() => {});
    });
  }
  // En osynlig provbild (4 x 4 bildpunkter) med delen tänd och utan siktkontroll: geometrin laddas upp och
  // skuggprogrammen byggs nu, inte i första bildrutan där den detaljerade raden syns mitt i flygningen.
  function provRita(rot) {
    const rt = new THREE.WebGLRenderTarget(4, 4), fore = renderer.getRenderTarget(), syns = rot.visible, cull = [];
    rot.visible = true;
    rot.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) { cull.push([o, o.frustumCulled]); o.frustumCulled = false; } });
    renderer.shadowMap.needsUpdate = true;
    try { renderer.setRenderTarget(rt); renderer.render(scen, kamera); }
    finally {
      renderer.setRenderTarget(fore);
      cull.forEach(([o, c]) => { o.frustumCulled = c; });
      rot.visible = syns; renderer.shadowMap.needsUpdate = true; rt.dispose();
      rot.userData.provritad = true;
    }
  }

  // Den riktiga, detaljerade modellen (radhus-ute.js) laddas när kartan väl syns och ersätter
  // platshållaren nära håll. Den delar radens system, så den läggs direkt i samma grupp.
  let radhusUte = null, uteBegard = false;
  const laddaRadhusUte = () => {
    if (uteBegard || !radhus) return; uteBegard = true;
    const kor = () => import('./radhus-ute.js').then(({ byggRadhusUte }) => {
      const r = byggRadhusUte(THREE, { renderer });
      r.grupp.position.y = .32;                               // modellens kaj ligger på −0,30: lyft den till kartans mark
      r.grupp.traverse((o) => {
        if (!o.isMesh) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        if (o.isInstancedMesh || o.geometry.boundingSphere.radius < 4) o.castShadow = false;   // bara de stora volymerna kastar skugga
      });
      radhus.add(r.grupp);
      r.grupp.visible = false;                                // visas först nära (LOD-bytet i ram)
      radhusUte = r;
      window.__radhusUte = r;
      satDygn(tid0);
      renderer.shadowMap.needsUpdate = true;
      forvarm(r.grupp);
    }).catch((e) => console.warn('radhus-ute kunde inte laddas', e));
    (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(kor, { timeout: 2500 });
  };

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
      const g = ruff(new THREE.IcosahedronGeometry(r, k ? 0 : 1), k ? .4 : .32, k * 31);   // stora mittklumpen fin, sidoklumparna grova (mjuka normaler döljer kanterna): ~190 trianglar per träd
      const pp = g.attributes.position, nn = g.attributes.normal;   // mjuka normaler ut från klumpens mitt (inga facetter)
      for (let i = 0; i < pp.count; i++) { const l = Math.hypot(pp.getX(i), pp.getY(i), pp.getZ(i)) || 1; nn.setXYZ(i, pp.getX(i) / l, pp.getY(i) / l, pp.getZ(i) / l); }
      g.translate(cx, cy, cz);
      delar.push(tradDel(g, (x, y, z, i) => {
        const upp = THREE.MathUtils.clamp((y + .75) / 1.5, 0, 1), ut = Math.min(1, Math.hypot(x, y * .6, z) / .9);
        return (.42 + .62 * upp) * (.78 + .3 * ut) * (.86 + .26 * slump(Math.round(x * 40 + y * 60 + z * 80) + 7));
      }));
    });
    delar.push(stamGeo(...stam));
    const g = tradSla(delar);
    if (sx !== 1 || sy !== 1) { g.scale(sx, sy, sx); g.translate(0, (sy - 1) * .8, 0); }   // stammens fot kvar vid y = −0,8
    return g;
  };
  const tradGeos = [
    lovGeo([[0, .08, 0, .66], [.4, -.12, .1, .5], [-.34, -.06, .3, .52], [-.12, -.16, -.42, .5], [.18, .42, -.06, .5]], [.085, .05, -.8, -.45]),
    lovGeo([[0, .02, 0, .52], [.2, .38, .08, .42], [-.18, -.3, .12, .42], [.08, -.28, -.2, .4], [-.06, .66, -.04, .34]], [.06, .035, -.8, -.4], [.78, 1.08]),
    lovGeo([[0, .12, 0, .6], [.5, -.02, .12, .46], [-.48, .02, .22, .46], [.06, -.04, -.52, .46], [-.16, .18, .5, .44], [.26, .32, -.2, .42]], [.11, .07, -.8, -.25], [1.05, .82]),
  ];
  const tradGeo = tradGeos[0];
  const tallGeo = (() => {
    const delar = [];
    [[.86, .62, -.62], [.7, .6, -.3], [.52, .56, .02], [.32, .52, .34], [.14, .42, .62]].forEach(([r, h, y0], k) => {
      const g = new THREE.ConeGeometry(r, h, 9, 1, true).translate(0, y0 + h / 2, 0).toNonIndexed();
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {   // trasig kant: grenspetsarna olika långa
        const x = p.getX(i), z = p.getZ(i), y = p.getY(i); if (y > y0 + .01) continue;
        const kk = .78 + slump(Math.round(Math.atan2(z, x) * 9) + k * 17) * .4; p.setXYZ(i, x * kk, y - (kk - .78) * .12, z * kk);
      }
      const nn = g.attributes.normal;   // mjuka normaler: konens lutning, ingen facettering
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rho = Math.hypot(x, z); if (rho < 1e-4) { nn.setXYZ(i, 0, 1, 0); continue; } const v = new THREE.Vector3(x / rho * h, r, z / rho * h).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
      delar.push(tradDel(g, (x, y) => { const upp = THREE.MathUtils.clamp((y + .8) / 1.7, 0, 1), ner = THREE.MathUtils.clamp((y - y0) / h, 0, 1); return (.5 + .55 * upp) * (.62 + .45 * ner); }));
    });
    delar.push(stamGeo(.07, .04, -.8, -.55));
    return tradSla(delar);
  })();
  const paExtraVag = (x, y) => extraVagar.some((v) => { for (let k = 0; k < v.p.length; k += 2) if (Math.hypot(v.p[k] - x, v.p[k + 1] - y) < 4.6 / MPB) return true; return false; });
  const tradAlla = modell.trad.slice(0, mobil ? 700 : modell.trad.length).filter((t) => !(t[0] > 980 && t[1] < 380 && paExtraVag(t[0], t[1])));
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
    if (t[3]) return true;
    if (tathetVid(t[0], t[1]) < 14) return false;
    const [cx, cy] = [Math.floor(t[0] / 70), Math.floor(t[1] / 70)], bestand = slump(cx * 13.7 + cy * 71.3) < .45;
    return slump(i * 1.37 + 5) < (bestand ? .62 : .12);
  };
  const tallLista = [], lovListor = [[], [], []];
  tradAlla.forEach((t, i) => { if (arTall(t, i)) tallLista.push(t); else { const v = slump(i * 2.13 + 9); lovListor[v < .5 ? 0 : v < .75 ? 1 : 2].push(t); } });
  const lovLista = lovListor[0];
  const lovMesher = tradGeos.map((g, k) => { const m = new THREE.InstancedMesh(g, tradMat, Math.max(1, lovListor[k].length)); m.count = lovListor[k].length; return m; });
  const trad = lovMesher[0];
  const tallar = new THREE.InstancedMesh(tallGeo, tradMat, Math.max(1, tallLista.length));
  tallar.count = tallLista.length;
  const tradMesher = [...lovMesher, tallar];
  tradMesher.forEach((m) => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scen.add(m); });
  // naturliga kronfärger: bildens gröna dämpas (mindre mättat, mörkare); lövträden varierar mellan gulgrönt och
  // blågrönt, barrträden ligger nära granens och tallens mörka blågröna
  const hslT = {};
  const naturGron = (c, i, tall) => {
    c.getHSL(hslT, THREE.SRGBColorSpace);   // i sRGB (som en färgväljare), inte i linjärt ljus
    const h = tall ? .3 + slump(i + 91) * .05 : THREE.MathUtils.lerp(THREE.MathUtils.clamp(hslT.h, .2, .32), .23 + slump(i + 91) * .07, .6);
    const s_ = tall ? .16 + slump(i + 92) * .08 : .2 + slump(i + 94) * .12;
    const l = tall ? .13 + slump(i + 93) * .05 : .19 + slump(i + 95) * .08;
    return c.setHSL(h, s_, l, THREE.SRGBColorSpace);
  };
  const tradSats = (lista, mesh, tall, bas) => lista.map((tr, i) => {
    const [px, py, r] = tr, j = i + bas, rot = slump(j * .71 + 3) * 6.283;
    if (!tall) {   // samma lövträd som i den ursprungliga kartan
      mesh.setColorAt(i, naturGron(tradFarg(THREE, tr, j), j, false));   // kronans färg ur illustrationen, dämpad till naturlig ton
      const rr = r * S * 1.18 * (.88 + slump(j + 4) * .24);
      return { mesh, i, rot, x: X(px), z: Z(py), r: rr, rz: rr * (.88 + slump(j + 5) * .24), h: rr * (1.2 + slump(j + 6) * .45), f: fordrojning(px, py, j + 3000) };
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
    bryggData.push({ x: X((x0 + x1) / 2), z: Z((y0 + y1) / 2), w: Math.hypot(dx, dy) * S, d: bredd * S, rot: -Math.atan2(dy, dx), f: fordrojning((x0 + x1) / 2, (y0 + y1) / 2, 4100 + i) });
  });
  bryggor.count = bryggData.length;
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
    lm.makeScale(lH, lH, lH).setPosition(x, ly, z); lyktStolpe.setMatrixAt(i, lm);
    lm.makeScale(lH * .22, lH * .22, lH * .22).setPosition(x, ly + lH, z); lyktHuvud.setMatrixAt(i, lm);
  });
  lyktStolpe.count = lyktHuvud.count = lyktPos.length;
  lyktStolpe.castShadow = true; lyktStolpe.frustumCulled = lyktHuvud.frustumCulled = false;
  scen.add(lyktStolpe, lyktHuvud);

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
  const platta = (form, djup, y) => { const g = new THREE.ExtrudeGeometry(form, { depth: djup, bevelEnabled: false, curveSegments: 10 }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; };
  const lada = (w, h, d, x, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  function batGeo(lyx) {
    const skrovG = new THREE.ExtrudeGeometry(skrovForm(1), { depth: .1, bevelEnabled: true, bevelThickness: .025, bevelSize: .018, bevelSegments: 3, curveSegments: 12 });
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
  const arSegel = new Set(segelBatar);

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
      const kol = new THREE.Mesh(new THREE.PlaneGeometry(L * 3.2, L * 2.2), new THREE.MeshBasicMaterial({ map: kolCanvas, transparent: true, depthWrite: false, opacity: .8 }));
      kol.rotation.x = -Math.PI / 2; kol.position.set(-L * 2.05, .0002, 0); kol.renderOrder = 2;
      grupp.add(kropp2, kol);
      grupp.visible = false;
      scen.add(grupp);
      const riktning = ri % 2 ? 1 : -1;
      if (segla) { kol.material.opacity = .35; kol.scale.set(.6, .7, 1); kol.position.x = -L * 1.3; }
      kryssare.push({ grupp, kol, segla, cx: X(cx), cz: Z(cy), r: r * S, rz: r * S * .78, fas: j * Math.PI + ri * 1.7, w: riktning * (segla ? .006 : .014) / (r * S), f: fordrojning(cx, cy, ri + 900) + .1, gfas: slump(ri * 7 + j) * 6.28 });
    }
  });
  // Fiskmåsar högt över fjärden: kropp, huvud, gul näbb, grå vingar med svarta spetsar i två leder
  const masVit = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .55, emissive: 0x2a2a2a });
  const masGra = new THREE.MeshStandardMaterial({ color: 0xb9c2ca, roughness: .6, side: THREE.DoubleSide, emissive: 0x1a1a1a });
  const masSvart = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: .6, side: THREE.DoubleSide });
  const masGul = new THREE.MeshStandardMaterial({ color: 0xf2b630, roughness: .5 });
  const kroppG = new THREE.SphereGeometry(.5, 12, 8).scale(1, .38, .36);
  const huvudG = new THREE.SphereGeometry(.17, 10, 8);
  const nabbG = new THREE.ConeGeometry(.045, .16, 6).rotateZ(-Math.PI / 2);
  const stjartG = new THREE.ConeGeometry(.14, .3, 4).rotateZ(Math.PI / 2).scale(1, .3, 1);
  const vingForm = (pts) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([a, b]) => sh.lineTo(a, b)); const g = new THREE.ShapeGeometry(sh); g.rotateX(Math.PI / 2); return g; };
  const innerG = vingForm([[.18, 0], [.12, .55], [-.14, .55], [-.2, 0]]);
  const yttreG = vingForm([[.12, 0], [.02, .5], [-.05, .62], [-.14, 0]]);
  const spetsG = vingForm([[.02, .38], [-.05, .62], [-.12, .32]]);
  const masar = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const kropp3 = new THREE.Mesh(kroppG, masVit), huvud3 = new THREE.Mesh(huvudG, masVit), nabb = new THREE.Mesh(nabbG, masGul), stjart = new THREE.Mesh(stjartG, masVit);
    huvud3.position.set(.48, .08, 0); nabb.position.set(.7, .06, 0); stjart.position.set(-.6, .02, 0);
    g.add(kropp3, huvud3, nabb, stjart);
    const vingar = [1, -1].map((sid) => {
      const axel = new THREE.Group(); axel.position.set(.05, .05, .1 * sid); axel.scale.z = sid;
      const inner = new THREE.Mesh(innerG, masGra);
      const led = new THREE.Group(); led.position.z = .53;
      led.add(new THREE.Mesh(yttreG, masGra), new THREE.Mesh(spetsG, masSvart));
      axel.add(inner, led); g.add(axel);
      return { axel, led };
    });
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    // skalenlig fiskmås: vingbredd 0,6–0,8 m (modellens vingar spänner ~2,5 enheter); minst ~2,5 bildpunkter på skärmen
    g.userData.skala = (.6 + slump(i + 300) * .2) / 2.5 * SM; g.scale.setScalar(g.userData.skala); g.visible = false; scen.add(g);
    // tre små flockar lågt över marinan (6–18 m upp); i en flock samma cirkel och fart, jämnt utspridda – de kan aldrig krocka
    const flock = i % 3, nr = Math.floor(i / 3);
    masar.push({ m: g, vingar, cx: X([760, 690, 860][flock]), cz: Z([470, 540, 420][flock]), r: [45, 32, 38][flock] * SM,
      h: ([10, 7, 15][flock] + nr * 1.5) * SM, fas: flock * 1.3 + nr * 2.094, w: [.32, -.4, .28][flock], egen: slump(i + 350) * 6.28 });
  }
  /* ---------- Folk och cyklister vid marinan: små, instansade, skalenliga (1,75 m), byggs på ledig tid ----------
     Gångare på huvudbryggan och de långa bryggfingrarna, gångare och cyklister på kajvägarna väster om
     hamnbassängen (vägarna läses ur illustrationen, bildpunkter). Rör sig bara medan kartan syns. */
  const folkVagar = [
    ...(modell.bryggLinjer || []).filter(([x0, y0, x1, y1]) => Math.hypot(x1 - x0, y1 - y0) > 60).map(([x0, y0, x1, y1, br]) => ({ p: [[x0, y0], [x1, y1]], br: br * .6, cykel: false })),
    { p: [[590, 493], [660, 593]], br: 6, cykel: true },
    { p: [[595, 498], [740, 368]], br: 6, cykel: true },
  ].filter((v) => v.p.every(([x, y]) => inom(x, y, 4)));
  let folk = null;
  ledig(() => {
    if (!folkVagar.length) return;
    const N = mobil ? 24 : 46, fargL = [0x2b3a55, 0xc84b3c, 0xe8e2d6, 0x3d6b4a, 0x1d1f24, 0xd9a441, 0x6e88a8, 0x8a4f6d];
    const kroppG = new THREE.CapsuleGeometry(.24, 1.05, 2, 6).translate(0, .78, 0);
    const cykelG = new THREE.BoxGeometry(1.7, .75, .1).translate(0, .45, 0);
    const kroppar = new THREE.InstancedMesh(kroppG, new THREE.MeshStandardMaterial({ roughness: .8 }), N);
    const cyklar = new THREE.InstancedMesh(cykelG, new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: .5, metalness: .4 }), N);
    const lista = [];
    for (let i = 0; i < N; i++) {
      const v = folkVagar[Math.floor(slump(i + 900) * folkVagar.length)], cykel = v.cykel && slump(i + 901) < .35;
      const [[ax, ay], [bx, by]] = v.p, L = Math.hypot(bx - ax, by - ay);
      lista.push({ v, ax, ay, ux: (bx - ax) / L, uy: (by - ay) / L, L, s: slump(i + 902) * L, rikt: slump(i + 903) < .5 ? 1 : -1,
        fart: (cykel ? 4.2 + slump(i + 904) * 1.5 : 1.15 + slump(i + 905) * .4) / MPB, sid: (slump(i + 906) - .5) * v.br, cykel, fas: slump(i + 907) * 6.28 });
      kroppar.setColorAt(i, new THREE.Color(fargL[Math.floor(slump(i + 908) * fargL.length)]));
    }
    [kroppar, cyklar].forEach((m) => { m.castShadow = true; m.frustumCulled = false; m.visible = false; scen.add(m); if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    cyklar.count = 0;
    folk = { kroppar, cyklar, lista, t: 0 };
    [kroppar, cyklar].forEach((m) => { try { renderer.compileAsync(m, kamera, scen).catch(() => {}); } catch (e) { /* kompileras vid första bilden */ } });
  });
  const folkQ = new THREE.Quaternion(), folkUpp = new THREE.Vector3(0, 1, 0), folkS = new THREE.Vector3(), folkP = new THREE.Vector3(), folkM = new THREE.Matrix4();
  function rorFolk(pop, tid) {
    if (!folk) return;
    const syns = pop > 1.05;
    folk.kroppar.visible = folk.cyklar.visible = syns; if (!syns) { folk.t = tid; return; }
    const dt = Math.min(.1, Math.max(0, tid - folk.t)); folk.t = tid;
    let nc = 0;
    folk.lista.forEach((f, i) => {
      f.s += f.rikt * f.fart * dt;
      if (f.s > f.L) { f.s = f.L; f.rikt = -1; } else if (f.s < 0) { f.s = 0; f.rikt = 1; }
      const px = f.ax + f.ux * f.s - f.uy * f.sid * f.rikt, py = f.ay + f.uy * f.s + f.ux * f.sid * f.rikt;
      const vink = Math.atan2(-(f.uy * f.rikt), f.ux * f.rikt);
      folkQ.setFromAxisAngle(folkUpp, vink);
      const studs = f.cykel ? .55 : Math.abs(Math.sin(tid * 7.5 + f.fas)) * .05;     // gång: lätt guppande; cykel: sitter högre
      folkM.compose(folkP.set(X(px), .0011 + studs * SM, Z(py)), folkQ, folkS.setScalar(SM * (f.cykel ? .9 : 1)));
      folk.kroppar.setMatrixAt(i, folkM);
      if (f.cykel) { folkM.compose(folkP.set(X(px), .0011, Z(py)), folkQ, folkS.setScalar(SM)); folk.cyklar.setMatrixAt(nc++, folkM); }
    });
    folk.cyklar.count = nc;
    folk.kroppar.instanceMatrix.needsUpdate = folk.cyklar.instanceMatrix.needsUpdate = true;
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
    macken.add(kiosk, tank);
  }
  scen.add(macken);
  tradMesher.forEach((m) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });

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

  /* ---------- Resningen: uppdateras bara medan något rör sig ---------- */
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), skala = new THREE.Vector3(), upp = new THREE.Vector3(0, 1, 0);
  let senastPop = -1;
  // Sänkningen (resan till Terasshusen): raden och träden närmast den sjunker ner i sitt fotavtryck när man
  // klickat, och 3D-visaren bygger sedan upp dem igen under resans sista del (hus3d.js resa). sank.v 1 = stående.
  const nuT = () => (typeof window.__hus3dKlocka === 'number' ? window.__hus3dKlocka : performance.now());
  const sank = { v: 1, fran: 1, mal: 1, t0: 0, T: 600 };
  function stegSank(t) {
    if (sank.v === sank.mal) return false;
    const k = lugn ? 1 : Math.min(1, Math.max(0, (t - sank.t0) / sank.T)), e = k * k * (3 - 2 * k);
    sank.v = k >= 1 ? sank.mal : sank.fran + (sank.mal - sank.fran) * e;
    senastPop = -1;   // resningen räknas om med den nya sänkningen
    return true;
  }
  function resning(pop) {
    if (Math.abs(pop - senastPop) < .0005) return false;
    senastPop = pop;
    hus.forEach((h) => { const g0 = vaxt(pop, h.f) * (h.nara ? sank.v : 1); husB.sat(h.k, g0 < .02 ? 0 : g0); });
    husB.klar();
    block.forEach((b) => { const g = vaxt(pop, b.f) * (b.nara ? sank.v : 1); b.m.visible = g > .02; b.m.scale.y = Math.max(.02, g); });
    if (radhus) { const g = vaxt(pop, radhus.userData.f); radhus.userData.g = g; radhus.visible = g > .02; radhus.scale.set(SM, SM * Math.max(.02, g * sank.v), SM); }
    tradData.forEach((t) => {
      const g0 = vaxt(pop, t.f + .08) * (t.nara ? sank.v : 1), g = g0 < .02 ? 0 : g0;
      q.setFromAxisAngle(upp, t.rot);
      mtx.compose(pos.set(t.x, t.h * .8 * g, t.z), q, skala.set(t.r * g, t.h * g, t.rz * g)); t.mesh.setMatrixAt(t.i, mtx);
    });
    tradMesher.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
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
        if (mesh === batar && arSegel.has(i)) master.setMatrixAt(segelBatar.indexOf(i), mtx);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh === batar) master.instanceMatrix.needsUpdate = true;
    };
    satt(batar, batData); satBryggor(pop); rorFolk(pop, tid);
    macken.visible = pop > .9;
    bojar.forEach((b) => {
      b.m.visible = pop > .9;
      b.m.position.y = .001 + Math.sin(tid * 1.6 + b.fas) * .0008;
      b.m.rotation.set(Math.sin(tid * 1.2 + b.fas) * .12, 0, Math.cos(tid * 1.0 + b.fas) * .12);
    });
    flaggor.forEach((f) => {
      f.stang.visible = f.duk.visible = pop > .9; if (!f.stang.visible) return;
      const a = f.duk.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) { const x = f.bas[i * 3]; a.setZ(i, Math.sin(x * 7 - tid * 6 + f.fas) * .08 * x); }
      a.needsUpdate = true;
      f.duk.rotation.y = .6 + Math.sin(tid * .4 + f.fas) * .2;
    });
    masar.forEach((f) => {
      f.m.visible = pop > .9 && visa.faglar; if (!f.m.visible) return;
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
  const SOL_DAG = new THREE.Color(0xfff2e2), SOL_LAG = new THREE.Color(0xffb26a), SOL_KVALL = new THREE.Color(0xff8c55), MANE = new THREE.Color(0x9fb4d6), SOL_SOMMAR = new THREE.Color(0xffefd2);
  const HIM_DAG = new THREE.Color(0xcfdcea), HIM_SOMMAR = new THREE.Color(0xc4dcf4), HIM_GYLLEN = new THREE.Color(0xf4cfa6), HIM_KVALL = new THREE.Color(0x404a6e);
  const MARK_DAG = new THREE.Color(0x6e6a54), MARK_NATT = new THREE.Color(0x1c2030), maneRikt = new THREE.Vector3(), solRikt = new THREE.Vector3();
  function satDygn(tid) {
    const t = Math.min(1, Math.max(0, (tid - 6) / 16));
    const az = .1 + t * 4.75;                     // öst på morgonen, syd mitt på dagen (husen solbelysta), nordväst på kvällen – solgatan mot betraktaren
    const elev = .08 + Math.sin(Math.PI * Math.min(1, t * 1.1)) * .85;
    const kvall = Math.min(1, Math.max(0, (tid - 18.5) / 2.75));
    const lag = 1 - mjuk(elev, .1, .9);
    const gry = 1 - mjuk(tid, 6, 8.5);
    solRikt.set(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
    const varm = mjuk(lag, .5, 1) * (1 - mjuk(kvall, .4, .9));
    sol.color.copy(SOL_DAG).lerp(SOL_LAG, lag).lerp(SOL_LAG, mjuk(kvall, 0, .4)).lerp(SOL_KVALL, kvall * .5);
    let styrka = 3.4 * (.55 + .45 * mjuk(elev, .06, .6)) * (1 - mjuk(kvall, .35, 1) * .85);
    const mane = mjuk(kvall, .6, 1);
    const dag = 1 - mjuk(kvall, .3, .9);
    styrka *= 1 + .25 * dag; sol.color.lerp(SOL_SOMMAR, .55 * dag * (1 - lag * .6));   // somrigt ljus vid vattnet
    if (mane > 0) {
      maneRikt.set(Math.cos(Math.PI * 1.38) * .8, .57, Math.sin(Math.PI * 1.38) * .8).normalize();
      solRikt.lerp(maneRikt, mane).normalize(); sol.color.lerp(MANE, mane);
      styrka = styrka * (1 - mane) + .6 * mane;
    }
    sol.color.lerp(SOL_KVALL, varm * .35);
    sol.intensity = styrka; sol.position.copy(solRikt).multiplyScalar(1.8);
    himmelLjus.color.copy(HIM_DAG).lerp(HIM_SOMMAR, .8 * dag).lerp(HIM_GYLLEN, lag * .35 * (1 - kvall) + gry * .3).lerp(HIM_KVALL, kvall);
    himmelLjus.groundColor.copy(MARK_DAG).lerp(MARK_NATT, kvall);
    himmelLjus.intensity = THREE.MathUtils.lerp(.62, .2, kvall);
    fyll.intensity = THREE.MathUtils.lerp(.5, .12, kvall);
    renderer.toneMappingExposure = 1.08 - kvall * .12 + varm * .06;
    const sken = mjuk(kvall, .3, .65);
    stil.satKvall(sken);
    molnUni.uMoln.value = dag * (1 - lag * .5);   // molnskuggor bara i dagsljus
    if (radhusGlas) radhusGlas.emissiveIntensity = sken * 1.1;
    if (radhusUte) radhusUte.nattMaterial.forEach((m) => { if (m && 'emissiveIntensity' in m) m.emissiveIntensity = sken * 3; });
    if (kioskGlod) kioskGlod.emissiveIntensity = .2 + sken * 2.2;
    lyktHuvud.material.emissiveIntensity = 1.2 + sken * 5;
    const gyllen = mjuk(lag, .45, .95) * (1 - mjuk(kvall, .25, .7));
    vattenUni.uGlans.value.copy(solRikt).normalize();
    vattenUni.uSolFarg.value.copy(sol.color);
    vattenUni.uGyllen.value = gyllen;
    vattenUni.uNatt.value = mjuk(kvall, .3, 1) * .9;
    // himlen bakom plattan: ljus dag, varm solnedgång, mörk natt med stjärnor
    scen.fog.color.setRGB(.73, .79, .84).lerp(new THREE.Color(.96, .78, .6), gyllen * .6).lerp(new THREE.Color(.06, .09, .16), mjuk(kvall, .3, 1));
    kartSek.style.setProperty('--gyllen', gyllen.toFixed(3));
    kartSek.style.setProperty('--natt', mjuk(kvall, .4, 1).toFixed(3));
    kartSek.style.setProperty('--dag', (dag * (1 - lag * .7)).toFixed(3));
    kartSek.style.setProperty('--solx', (50 + Math.cos(az) * 40).toFixed(1) + '%');
    kartSek.style.setProperty('--stralar', (mjuk(elev, .02, .5) * (1 - mjuk(kvall, .2, .55)) * .55 + gyllen * .45).toFixed(3));
    kartSek.style.setProperty('--sken', mane.toFixed(3));
    kartSek.style.setProperty('--ljusfarg', `${Math.round(sol.color.r * 255)},${Math.round(sol.color.g * 235)},${Math.round(sol.color.b * 200)}`);
  }
  satDygn(16);
  const nal_ = verktyg.querySelector('svg'), knapp2d = verktyg.querySelector('[data-v="2d"]');
  if (/narbild/.test(location.search)) { window.__fokus = (v) => { fokusMal.copy(v); }; window.__r = renderer; window.__scen = scen; window.__kamera = kamera; }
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
    return { pos: r3([xc - a * .3, a * .4, RH.d + a * .88]), mal: r3([xc, 3.8, RH.d * .45]), fov: kamera.fov };
  }
  window.__kartaFlygTillRadhus = (nr = 1) => new Promise((klar) => {
    if (!radhus) { klar(null); return; }
    const v = radhusVy(nr);
    flyg.posW.set(...v.pos).applyMatrix4(radhusM); flyg.siktW.set(...v.mal).applyMatrix4(radhusM); flyg.fov = v.fov;
    document.querySelectorAll('#karta .nal.oppen').forEach((n) => n.classList.remove('oppen'));
    const svar = () => klar({ kamera: { ...v, fart: flyg.fart || [0, 0, 0], malFart: flyg.malFart || [0, 0, 0], t: flyg.tSlut || performance.now() }, plats: window.__radhusPlats });
    flyg.fart = flyg.malFart = null; flyg.tSlut = 0;
    if (!aktiv || lugn) { flyg.k = flyg.mal = 1; flyg.t0 = 0; flugit = true; svar(); return; }
    // tiden räknas från nästa bildruta (rAF-tidsstämpeln), så att första steget inte blir ett hopp
    flyg.fran = flyg.k; flyg.mal = 1; flyg.t0 = -3; flyg.tid = 2000 * (1 - flyg.fran * .6); flyg.klar = svar; flyg.ner = true; flugit = true;
    if (flyg.fran < .001) {
      const A = kamera.position, avst = A.distanceTo(flyg.posW), slutAvst = Math.max(1e-4, flyg.posW.distanceTo(flyg.siktW));
      flyg.lam = Math.log(Math.max(2, (avst + slutAvst) / slutAvst));
      // |dp/dfk| vid slutet ≈ |r'(1)| · |A − P| (lyftet ger lika mycket uppåt); farten = |dp/dfk| · slut / tid
      const dpdk = Math.abs(rDerivSlut()) * Math.hypot(avst, 2 * flyg.buge);
      flyg.slut = THREE.MathUtils.clamp(FART_SLUT * SM * (flyg.tid / 1000) / Math.max(1e-6, dpdk), .03, .9);
    }
  });
  const flygTillbaka = () => {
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
  const tmpK = new THREE.Vector3();
  const tillRad = (w) => { tmpK.copy(w).applyMatrix4(radhusMi); return [+tmpK.x.toFixed(3), +tmpK.y.toFixed(3), +tmpK.z.toFixed(3)]; };
  const fartRad = (w) => { tmpK.copy(w).applyMatrix4(radhusR).divideScalar(SM); return [+tmpK.x.toFixed(3), +tmpK.y.toFixed(3), +tmpK.z.toFixed(3)]; };
  window.__kartaKamera = () => {
    if (!radhus || !flugit || flyg.k < .999) return null;
    const d = flyg.drift;
    return { pos: tillRad(flyg.posW), mal: tillRad(flyg.siktW), fov: kamera.fov,
      fart: d ? fartRad(d.p) : [0, 0, 0], malFart: d ? fartRad(d.m) : [0, 0, 0], t: performance.now() };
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
  let genom = false;
  async function oppnaRadhus(nr) {
    // klicket: visarens bygge går före allt annat medan kameran flyger, och raden sjunker ner i sitt fotavtryck
    if (window.__hus3dForbered) window.__hus3dForbered();
    sank.fran = sank.v; sank.mal = .02; sank.t0 = nuT() + (lugn ? 0 : 120); sank.T = 650;
    const svar = await window.__kartaFlygTillRadhus(nr);
    // kartan ritar vidare (kameran svävar) tills visaren täcker den: då vilar den (hus3d:tackt)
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
  const vakna = () => { if (!pausad && !flugit) return; pausad = false; fpsT = 0; flygTillbaka(); };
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
  const forskjF = (e) => -.2 * (1 - Math.min(1, e * 1.6)) + .06 * Math.min(1, e * 1.6);
  let passning = 1, passningKlar = false, forskjX = 0, forskjY = 0, textBotten = 260;
  const hornen = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, -TJOCK]) hornen.push(new THREE.Vector3(sx * (B / 2 + .012), y, sz * (H / 2 + .012)));
  const kartText = sektion.querySelector('.karta__text');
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

  const tmp = new THREE.Vector3();
  const t0 = performance.now();
  let skuggaKlar = false, skuggaSen = false;
  renderer.shadowMap.autoUpdate = false;
  resning(0);
  forvarm(scen);   // kartans egna material (fasader med kvällsljus, kvarter, båtar ...) innan kartan reser sig
  // automatisk kvalitet: mät bildtakten när kartan syns och sänk stegvis om den går trögt (höjs aldrig, så inget fladder)
  let fpsN = 0, fpsT = 0, fpsVanta = 0;
  const filmLage = /film=/.test(location.search);
  function kollaFart(t) {
    if (!fpsT) { fpsT = t; return; }
    fpsN++;
    if (t - fpsT < 2000) return;
    const fps = fpsN * 1000 / (t - fpsT); fpsN = 0; fpsT = t;
    if (fpsVanta-- > 0 || fps >= 38 || kvalitet < 0) return;
    if (kvalitet === 2) kvalitet = 1;
    else if (kvalitet === 1) {
      kvalitet = 0;
      const fore = renderer.getRenderTarget(); renderer.setRenderTarget(spegelRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(fore);
    } else { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1)); storlek(); kvalitet = -1; }
    fpsVanta = 1;
  }
  function ram(t) {
    requestAnimationFrame(ram);
    if (typeof window.__hus3dKlocka === 'number') t = window.__hus3dKlocka;   // provning: samma frysta klocka som visaren
    if (!aktiv || document.hidden || pausad) { fpsT = 0; if (filmSpelar) { film.pausa(); filmSpelar = false; } return; }
    if (!filmSpelar) { film.spela(); filmSpelar = true; }
    if (!filmLage && !flyg.t0) kollaFart(t);
    const r = sektion.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    kMjuk += (k - kMjuk) * .075;                       // mjuk efterföljning av rullningen
    // Resan in och ut: medan avsnittet rullar in stiger plattan fram ur fjärran (lyfts, fälls och vrids till sin
    // hemmapose); när man rullat förbi glider den mjukt bort. Följer rullningen med dämpning, åt båda hållen.
    const vh = innerHeight;
    const inR = Math.min(1, Math.max(0, 1 - r.top / (vh * 1.15))), utR = Math.min(1, Math.max(0, (vh - r.bottom) / vh));
    innMjuk += (inR - innMjuk) * .09; utMjuk += (utR - utMjuk) * .09;
    const ia = 1 - innMjuk, ea = ia * ia * (3 - 2 * ia), ub = utMjuk * utMjuk * (3 - 2 * utMjuk);
    musXm += (musX - musXm) * .05; musYm += (musY - musYm) * .05;
    if (!drar) { azFart *= .94; azDrag += azFart; }
    const e = kMjuk;
    // Byggs upp när man rullar framåt, sjunker ner igen när man rullar tillbaka
    const pop = lugn ? 3 : Math.min(1, Math.max(0, (e - .03) / .55)) * 1.75;
    stegSank(t);
    if (resning(pop)) { renderer.shadowMap.needsUpdate = true; skuggaKlar = false; }
    else if (!skuggaKlar) { renderer.shadowMap.needsUpdate = true; skuggaKlar = true; }
    vattenUni.uTid.value = (t - t0) / 1000;
    guppa(pop, (t - t0) / 1000);

    zoom += (zoomMal - zoom) * .08; tvaD += (tvaDMal - tvaD) * .07; fokus.lerp(fokusMal, .06);
    verktyg.classList.toggle('synlig', pop > 1.1); dygn.classList.toggle('synlig', pop > 1.1);
    if (Math.abs(tidMal - tid0) > .002) { tid0 += (tidMal - tid0) * .1; satDygn(tid0); renderer.shadowMap.needsUpdate = true; }
    const asp = kamera.aspect;
    const hogkant = asp < .95; // mobil på höjden: långsidan står upp
    const lag = Math.min(1, e * 1.5);
    const polar = THREE.MathUtils.lerp(THREE.MathUtils.lerp(.22, 1.07, lag) + tiltDrag + musYm * .05 - .28 * ea - .18 * ub, .015, tvaD);
    const az = (hogkant ? -Math.PI / 2 : 0) + THREE.MathUtils.lerp(-.12, hogkant ? .14 : .42, e) + azDrag + musXm * .1 + .5 * ea - .3 * ub;
    const tanH = Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2));
    const [bredd, djup] = hogkant ? [H, B] : [B, H];
    const passa = Math.max((bredd * (hogkant ? .5 : .58)) / (tanH * asp), (djup * .62) / tanH);
    const bas = passa * THREE.MathUtils.lerp(1.42, hogkant ? 1.42 : 1.17, Math.min(1, e * 1.4));
    const lx = (hogkant ? .06 + .26 * (1 - Math.min(1, e * 1.6)) : 0) * (1 - tvaD), lz = (hogkant ? 0 : forskjF(e)) * (1 - tvaD);
    // Mät plattans hörn i bild: den ska rymmas med luft till kanterna (och till vågen nedtill),
    // och ligga mitt i fältet mellan rubriken och botten – då krockar den aldrig när man rullar
    const placera = (d) => {
      kamera.position.set(Math.sin(az) * Math.sin(polar) * d, Math.cos(polar) * d, Math.cos(az) * Math.sin(polar) * d);
      kamera.lookAt(lx, 0, lz); kamera.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const h of hornen) { tmp.copy(h).project(kamera); x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y); }
      return [x0, x1, y0, y1];
    };
    const ch0 = canvas.clientHeight || innerHeight;
    const toppGrans = 1 - 2 * THREE.MathUtils.lerp(textBotten, 84, THREE.MathUtils.smoothstep(e, .28, .62)) / ch0;   // under rubriken, sen under menyn
    // knapparna nedtill får egen plats (på mobil ligger klockan och knapparna under plattan); i ren vy får plattan hela ytan
    const knappPlats = dygn.classList.contains('synlig') && !kartSek.classList.contains('ren-vy');
    const bottenPx = hogkant ? (knappPlats ? 226 : 120) : (knappPlats ? Math.max(130, ch0 * .16) : 74);
    const bottenGrans = -1 + 2 * Math.max(bottenPx, e < .3 ? ch0 * (hogkant ? .23 : .16) : 0) / ch0;                                  // luft för vågen och texten nedtill
    const sidGrans = hogkant ? .96 : .92;
    let [x0, x1, y0, y1] = placera(bas);
    const behov = Math.max((x1 - x0) / (2 * sidGrans), (y1 - y0) / (toppGrans - bottenGrans));
    passning += (Math.max(.6, behov) - passning) * (passningKlar ? .12 : 1); passningKlar = true;
    [x0, x1, y0, y1] = placera(bas * passning);
    const malY = (toppGrans + bottenGrans) / 2 - (y0 + y1) / 2, malX = -(x0 + x1) / 2;
    forskjY += (malY - forskjY) * .12; forskjX += (malX - forskjX) * .12;
    const avst = bas * passning * zoom * (1 + .55 * ea + .3 * ub);
    scen.fog.near = avst * .95; scen.fog.far = avst * 3.4;
    kamera.position.set(fokus.x + Math.sin(az) * Math.sin(polar) * avst, Math.cos(polar) * avst, fokus.z + Math.cos(az) * Math.sin(polar) * avst);
    nal_.style.transform = `rotate(${(az * 180 / Math.PI).toFixed(1)}deg)`;
    kamera.lookAt(lx + fokus.x, 0, lz + fokus.z);
    kamera.updateProjectionMatrix();
    kamera.projectionMatrix.elements[8] = -forskjX * (1 - (zoom < .98 ? 1 - zoom : 0));
    kamera.projectionMatrix.elements[9] = -forskjY - .8 * Math.min(1.2, Math.max(0, r.top / innerHeight)) - .22 * ub;   // medan avsnittet rullar in följer plattan med till drygt hälften: syns tidigt och stiger lugnt   // stiger in underifrån, glider upp och bort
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
        flyg.posW.addScaledVector(d.p, dt); flyg.siktW.addScaledVector(d.m, dt); d.p.multiplyScalar(k); d.m.multiplyScalar(k);
      }
      const fk = flyg.k, p8 = kamera.projectionMatrix.elements[8], p9 = kamera.projectionMatrix.elements[9];
      const vanlig = tmp.set(lx + fokus.x, 0, lz + fokus.z).clone();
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
      kamera.near = THREE.MathUtils.lerp(.1, .004, Math.min(1, fk * 1.6)); kamera.fov = THREE.MathUtils.lerp(30, flyg.fov, fk);
      kamera.updateProjectionMatrix();
      kamera.projectionMatrix.elements[8] = p8 * (1 - fk); kamera.projectionMatrix.elements[9] = p9 * (1 - fk);
      kamera.projectionMatrixInverse.copy(kamera.projectionMatrix).invert();
      if (!flyg.t0 && fk === 0) { kamera.near = .1; kamera.updateProjectionMatrix(); }
      if (lamna) lamna();
    }
    if (radhus && pop > 1.1) laddaRadhusUte();
    if (radhusUte) {                                            // nära: detaljerad modell, långt bort: den enkla
      // på väg ner (och framme) visas den detaljerade raden direkt från flygningens första, stilla bildruta:
      // dess första bild kostar mest, och då står kameran still i stället för att hacka mitt i farten
      const nara = (flyg.ner && flugit) || kamera.position.distanceTo(radhus.position) < .55;
      // LOD-bytet: mitt i flygningen ritas skuggkartan (4096²) inte om – platshållaren och den detaljerade raden
      // kastar nästan samma skugga – utan först när kameran står still (annars ett hack precis i inflygningen)
      if (radhusUte.grupp.visible !== nara) { radhusUte.grupp.visible = nara; radhus.userData.enkel.forEach((m) => { m.visible = !nara; }); skuggaSen = true; }
    }
    // (inte heller i överlämningens sista bildrutor: då tonar visaren in över kartan)
    if (flyg.efter > 0) flyg.efter--;
    else if (skuggaSen && !flyg.t0) { skuggaSen = false; renderer.shadowMap.needsUpdate = true; }
    kamera.updateMatrixWorld(); spegla();
    renderer.render(scen, kamera);

    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const visaNal = pop > 1.15 && flyg.k < .02 && innMjuk > .97 && utMjuk < .03;   // nålarna först när plattan landat
    if (visaNal !== nalSyns) { nalSyns = visaNal; nalPunkter.forEach((n, i) => { n.el.style.transitionDelay = visaNal ? (i * .09).toFixed(2) + 's' : '0s'; }); }
    for (const n of nalPunkter) {
      tmp.copy(n.p).project(kamera);
      n.el.style.transform = `translate3d(${((tmp.x * .5 + .5) * cw).toFixed(1)}px, ${((-tmp.y * .5 + .5) * ch).toFixed(1)}px, 0)`;
      n.el.classList.toggle("synlig", visaNal && tmp.z < 1);
    }
  }
  requestAnimationFrame(ram);
}
