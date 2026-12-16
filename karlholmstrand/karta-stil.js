/* karta-stil.js – kartans gemensamma byggnadsstil (3D-kartan karta3d.js och visarens bakgrund radhus-miljo.js).
   Följer originalillustrationen foto/Oversikt-illustration-20-08.jpg: varje hus och kvarter har sina färger och
   sin takform ur bilden (verktyg/karta-stil.py skriver dem i foto/karta-modell.json). Ingenting hittas på:
   vita och ljusgrå hus med ljusa tak, grå hallar med solceller (taket ÄR bilden), ockragula BRF-längor.

   API (allt är rena funktioner; THREE skickas in så att modulen fungerar med vilken three-instans som helst):

     import { skapaKartStil, byggKartHus, byggKartKvarter, tradFarg, husForm, kvarterForm, STIL } from './karta-stil.js';

     RAM – koordinatsystemet byggnaderna ska hamna i:
       ram = { lok(px, py) -> [x, z],   bildpunkt (1640 x 920, y söderut) -> ramens vågräta koordinater
               m,                       ramens enheter per bildpunkt (vågrätt)
               meter,                   ramens enheter per riktig meter (höjder, takfot, sockel) = m / meterPerBp
               vrid = 0,                extra vridning runt y (radianer) om ramen är vriden mot bilden:
                                        rot = −vinkel° · π/180 − vrid  (samma som karta3d.js och radhus-miljo.js)
               y0 = 0,                  markens höjd
               b = 1640, h = 920 }      bildens mått (för takens bildkoordinater)
       karta3d.js: { lok: (px, py) => [X(px), Z(py)], m: S, meter: S / meterPerBp }.

     const stil = skapaKartStil(THREE, { renderer, illustration })
       illustration: Image/Canvas med originalillustrationen (kvarterens och hallarnas tak visar bilden: solceller,
       takfönster). Utan den får taken illustrationens uppmätta färg (block.tak).
       stil.mat       { husVagg, husTak, sockel, kvarterVagg, hallVagg, bildTak, fargTak }  (MeshStandardMaterial)
       stil.satKvall(sken)   0..1: tända fönster (emissiveIntensity) i alla fasadmaterial
       stil.material  lista med alla material (för renderer.compile / dispose)

     const hus = byggKartHus(THREE, stil, modell.hus, ram, { filter })
       Instansade mesher: hus.mesher = [sockel, kropp, plattTak, sadelTak] (lägg till i scenen eller en grupp).
       hus.former[i]  husForm (ramens enheter): { x, z, rot, w, d, vH, tH, sockelH, taktyp, vagg, tak, i (index i listan) }
       hus.sat(i, g = 1)  sätter hus i:s instanser, g = 0..1 är resningen (karta3d.js animerar); hus.klar() efteråt.
       filter(entry, i, form) -> false hoppar över ett hus (t.ex. där radens egen modell står).

     const kv = byggKartKvarter(THREE, stil, modell.block, ram, { filter })
       kv = [{ mesh, form, entry }]  en Mesh per kvarter/hall, med grupperna [tak, vägg, sockel, krön].
       Byggs från ram.y0 och uppåt, så mesh.scale.y kan resa det. Block med typ 'mark' (ingen byggnad i bilden) hoppas över.

     tradFarg(THREE, trad, i) -> THREE.Color   kronans färg ur bilden (trad[4]), med lite variation.
     husForm / kvarterForm: formerna utan mesher (för egen geometri, kollision osv.).

   Mått (riktiga meter, Terasshusen är skalenliga och grannarna ska passa bredvid dem): våning 2,9 m för hus,
   3,1 m för kvarter, 4,6 m för hallar; sockel 0,45 m; platta tak har 0,3 m takfot och sadeltak 0,4 m. Våningarna
   kommer ur bildens snedvy (fasadbandets höjd), se verktyg/karta-stil.py. Inga skorstenar: bilden visar inga. */

export const STIL = {
  vaningHus: 2.9, vaningKvarter: 3.1, vaningHall: 4.6, sockel: .45, bjalklag: .25,
  takfotPlatt: .3, takskiva: .35, takfotSadel: .4, kron: .45,
  fonsterBredd: 11,                      // meter per fasadruta (fyra fönster)
  // reserv när en post saknar uppmätt stil (äldre karta-modell.json)
  vagg: '#ebe9e4', tak: '#eceeea', sockelFarg: '#8c8e8b', hallVagg: '#c9ccce',
};

const slump = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function duk(w, h, rita) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  rita(c.getContext('2d'), w, h); return c;
}

export function skapaKartStil(THREE, { renderer = null, illustration = null, prov = null } = {}) {   // prov: samma bild för gräsprovet (t.ex. en ImageBitmap)
  const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const tex = (c, srgb = true) => {
    const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
  };
  // En fasadruta = en våning × 11 m (256 x 72 bp): puts med svag struktur, fyra fönster med ljus karm, mörk
  // båge, mittpost och bleck. Vit botten: instansens/hörnens färg (husets uppmätta väggfärg) färgar den.
  // Glaset har egen skrovlighetskarta (blankt), så fönstren speglar himlen (scenens environment).
  const W = 256, Hh = 72, fy = 14, fh = 40;
  const fonster = [[20, 30], [84, 30], [148, 30], [212, 26]];   // ~1,3 m breda fönster med vägg emellan (inte fönsterband)
  const puts = (x) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 1400; i++) { const v = slump(i * 7 + 3); x.fillStyle = v < .5 ? `rgba(0,0,0,${(v * .07).toFixed(3)})` : `rgba(255,255,255,${((v - .5) * .5).toFixed(3)})`; x.fillRect(slump(i * 7 + 4) * W, slump(i * 7 + 5) * Hh, 1 + slump(i) * 2, 1); }
    for (let i = 0; i < W; i += 16) { x.fillStyle = 'rgba(0,0,0,.022)'; x.fillRect(i, 0, 1, Hh); }   // svag skivfog
    x.fillStyle = 'rgba(0,0,0,.05)'; x.fillRect(0, 0, W, 2);                                        // bjälklagsband
  };
  const fasad = tex(duk(W, Hh, (x) => {
    puts(x);
    for (const [fx, fw] of fonster) {
      x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(fx - 4, fy - 4, fw + 8, fh + 8);    // smyg (skugga in i väggen)
      x.fillStyle = '#e9ebec'; x.fillRect(fx - 3, fy - 3, fw + 6, fh + 6);           // ljus karm
      const gl = x.createLinearGradient(fx, fy, fx, fy + fh);
      gl.addColorStop(0, '#5f7487'); gl.addColorStop(.5, '#24313c'); gl.addColorStop(1, '#1b252d');
      x.fillStyle = gl; x.fillRect(fx, fy, fw, fh);
      x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + fw * .5, fy); x.lineTo(fx, fy + fh * .55); x.fill();
      x.fillStyle = '#e9ebec'; x.fillRect(fx + fw / 2 - 1, fy, 2, fh); x.fillRect(fx, fy + fh * .62, fw, 2);   // post och tvärpost
      x.fillStyle = '#8a8f93'; x.fillRect(fx - 4, fy + fh + 3, fw + 8, 2);           // plåtbleck
      x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(fx - 4, fy + fh + 5, fw + 8, 2);   // bleckets skugga
    }
  }));
  const fasadRough = tex(duk(W, Hh, (x) => {
    x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, W, Hh);                               // puts: matt
    for (const [fx, fw] of fonster) { x.fillStyle = '#8c8c8c'; x.fillRect(fx - 3, fy - 3, fw + 6, fh + 6); x.fillStyle = '#141414'; x.fillRect(fx, fy, fw, fh); }   // glaset: blankt
  }), false);
  const fasadGlod = tex(duk(W, Hh, (x) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, W, Hh);
    fonster.forEach(([fx, fw], k) => { if (k === 1) return; x.fillStyle = k === 3 ? '#ffb468' : '#ffc77e'; x.fillRect(fx + 1, fy + 1, fw - 2, fh - 2); });
  }));
  // korrugerad plåt för hallarna (trapetsprofil med ljus och skugga), samma färgning
  const plat = tex(duk(64, 64, (x) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 8) {
      x.fillStyle = 'rgba(0,0,0,.13)'; x.fillRect(i, 0, 2, 64); x.fillStyle = 'rgba(0,0,0,.05)'; x.fillRect(i + 2, 0, 2, 64);
      x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(i + 5, 0, 1, 64);
    }
    x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(0, 0, 64, 1);
  }));
  // takpannor (sadeltak): ~34 vågformade pannor längs taket och 13 skift från takfot till nock, varje skift med
  // skuggad underkant, pannorna lite olika i ton (tegel/betong ger färgen via instansen); nocken ljusast
  const takTex = tex(duk(512, 256, (x) => {
    const NK = 34, NR = 13, tw = 512 / NK, th = 256 / NR;
    x.fillStyle = '#d9d9d9'; x.fillRect(0, 0, 512, 256);
    for (let r = 0; r < NR; r++) {
      const y0 = r * th, sk = (r % 2) * tw * .5;
      for (let c = -1; c <= NK; c++) {
        const x0 = c * tw + sk, v = slump(r * 97 + c * 13 + 5);
        const gr = x.createLinearGradient(x0, 0, x0 + tw, 0);   // vågen: ljus rygg, mörk dal
        const b0 = 200 + v * 40 | 0;
        gr.addColorStop(0, `rgb(${b0 - 70},${b0 - 70},${b0 - 70})`); gr.addColorStop(.35, `rgb(${b0 + 15},${b0 + 15},${b0 + 15})`);
        gr.addColorStop(.6, `rgb(${b0},${b0},${b0})`); gr.addColorStop(1, `rgb(${b0 - 85},${b0 - 85},${b0 - 85})`);
        x.fillStyle = gr; x.fillRect(x0, y0, tw, th);
      }
      x.fillStyle = 'rgba(0,0,0,.42)'; x.fillRect(0, y0 + th - 3, 512, 3);        // skiftets underkant kastar skugga
      x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, y0, 512, 2);
    }
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(40,45,30,${(slump(i + 700) * .1).toFixed(3)})`; x.fillRect(slump(i + 701) * 512, slump(i + 702) * 256, 3 + slump(i) * 8, 2); }   // lav och smuts
  }));
  // målad träpanel (gavelspetsar): stående lockpanel
  const panel = tex(duk(64, 64, (x) => {
    x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 8) { x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(i, 0, 1, 64); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(i + 1, 0, 1, 64); x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(i + 5, 0, 2, 64); }
  }));
  // betong (sockel) och takpapp/duk (platta tak): fin struktur så att ytorna inte blir plast
  const korn = (n, a) => tex(duk(64, 64, (x) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < n; i++) { x.fillStyle = `rgba(0,0,0,${(slump(i + n) * a).toFixed(3)})`; x.fillRect(slump(i + 1) * 64, slump(i + 2) * 64, 1 + slump(i + 3), 1 + slump(i + 4)); }
  }));
  const betong = korn(260, .06);
  const duken = tex(duk(64, 64, (x) => {          // takduk: våder med svetsfogar
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(0,0,0,${(slump(i + 9) * .04).toFixed(3)})`; x.fillRect(slump(i + 1) * 64, slump(i + 2) * 64, 2, 1); }
    for (let i = 0; i < 64; i += 16) { x.fillStyle = 'rgba(0,0,0,.05)'; x.fillRect(i, 0, 1, 64); }
  }));
  // vindskiva/fascia: plåt med droppnäsa nedtill
  const fascia = tex(duk(16, 16, (x) => { x.fillStyle = '#f4f5f5'; x.fillRect(0, 0, 16, 16); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 13, 16, 3); }));
  const trall = tex(duk(64, 64, (x) => {          // trätrall
    x.fillStyle = '#a88b6a'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 8) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, i, 64, 1); x.fillStyle = `rgba(255,255,255,${(slump(i) * .1).toFixed(3)})`; x.fillRect(0, i + 2, 64, 4); }
  }));
  const lov = tex(duk(64, 64, (x) => {            // klippt häck
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 700; i++) { const v = slump(i * 3 + 11); x.fillStyle = v < .55 ? `rgba(0,0,0,${(v * .5).toFixed(3)})` : `rgba(255,255,255,${((v - .55) * .5).toFixed(3)})`; x.beginPath(); x.arc(slump(i * 3 + 12) * 64, slump(i * 3 + 13) * 64, 1 + slump(i) * 2, 0, 6.3); x.fill(); }
  }));
  // kontaktskugga: mjuk rektangel (svart, alfa) som läggs under varje hus
  const kontakt = (() => {
    const c = duk(64, 64, (x) => {
      const id = x.createImageData(64, 64);
      for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
        const dx = Math.max(0, Math.abs(i - 31.5) - 18) / 14, dy = Math.max(0, Math.abs(j - 31.5) - 18) / 14;
        const a = Math.max(0, 1 - Math.hypot(dx, dy)); id.data[(j * 64 + i) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a));
      }
      x.putImageData(id, 0, 0);
    });
    const t = new THREE.CanvasTexture(c); return t;
  })();

  // instansade hus: fasadrutorna följer husets verkliga mått (meter) i stället för att töjas ut,
  // och väggarna mörknar mjukt mot marken (ambient ocklusion där vägg möter mark)
  const uni = { uRuta: { value: 1 }, uVaning: { value: 1 }, uMeter: { value: 1 } };
  const metrisk = (mat, nyckel) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uRuta = uni.uRuta; sh.uniforms.uVaning = uni.uVaning; sh.uniforms.uMeter = uni.uMeter;
      sh.vertexShader = 'uniform float uRuta; uniform float uVaning; uniform float uMeter; varying float vAoH;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        vAoH = 10.;
        #ifdef USE_INSTANCING
          vec3 skalaI = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          float breddI = abs(normal.x) > .5 ? skalaI.z : skalaI.x;
          float vanH = skalaI.y / uVaning;   // hela våningar uppifrån: resten (sockel, bjälklag) hamnar nedtill, inga halva fönster under takfoten
          float glesI = 1. + .55 * fract(sin(dot(instanceMatrix[3].xz, vec2(127.1, 311.7))) * 43758.5);   // olika fönstertäthet per hus
          vMapUv = vec2(uv.x * max(1., floor(breddI / (uRuta * glesI) + .5)), uv.y * vanH - fract(vanH));
          vAoH = position.y * skalaI.y / uMeter;
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv = vMapUv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = vMapUv;
          #endif
        #endif`);
      sh.fragmentShader = 'varying float vAoH;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= mix(.58, 1., smoothstep(0., 1.3, vAoH));`);
    };
    mat.customProgramCacheKey = () => 'kartstil-' + nyckel;
    return mat;
  };
  const husVagg = metrisk(new THREE.MeshStandardMaterial({ map: fasad, roughnessMap: fasadRough, roughness: 1, emissiveMap: fasadGlod, emissive: 0xffb86a, emissiveIntensity: 0, envMapIntensity: .9 }), 'vagg');
  // kvarteren: uv i rutor och våningar redan i geometrin; ocklusionen från uv.y (våningar)
  const kvarterVagg = new THREE.MeshStandardMaterial({ map: fasad, roughnessMap: fasadRough, roughness: 1, emissiveMap: fasadGlod, emissive: 0xffb86a, emissiveIntensity: 0, envMapIntensity: .85, vertexColors: true });
  kvarterVagg.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vAoV;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vAoV = uv.y;');
    sh.fragmentShader = 'varying float vAoV;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(.6, 1., smoothstep(0., .42, vAoV));');
  };
  kvarterVagg.customProgramCacheKey = () => 'kartstil-kvartervagg';
  const hallVagg = new THREE.MeshStandardMaterial({ map: plat, color: 0xa9adaf, roughness: .5, metalness: .25, envMapIntensity: .6, vertexColors: true });
  hallVagg.onBeforeCompile = (sh) => {   // samma mörkning nedtill (uv.y: 12 m per ruta)
    sh.vertexShader = 'varying float vAoV;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vAoV = uv.y;');
    sh.fragmentShader = 'varying float vAoV;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(.62, 1., smoothstep(0., .11, vAoV));');
  };
  hallVagg.customProgramCacheKey = () => 'kartstil-hallvagg';
  const husTak = new THREE.MeshStandardMaterial({ map: takTex, roughness: .78, metalness: 0, envMapIntensity: .45, side: THREE.DoubleSide });
  const gavelMat = new THREE.MeshStandardMaterial({ map: panel, roughness: .85, envMapIntensity: .5 });   // gavelspetsar i väggens färg
  const plattTak = new THREE.MeshStandardMaterial({ map: duken, roughness: .85, envMapIntensity: .45 });
  const fasciaMat = new THREE.MeshStandardMaterial({ map: fascia, roughness: .4, metalness: .35, envMapIntensity: .7 });
  const takkant = [fasciaMat, fasciaMat, plattTak, fasciaMat, fasciaMat, fasciaMat];   // BoxGeometry: +x −x +y −y +z −z
  const sockel = new THREE.MeshStandardMaterial({ color: STIL.sockelFarg, map: betong, roughness: .9, envMapIntensity: .3 });
  const kron = new THREE.MeshStandardMaterial({ map: betong, roughness: .6, metalness: .2, envMapIntensity: .6, vertexColors: true });
  const fargTak = new THREE.MeshStandardMaterial({ map: duken, roughness: .8, envMapIntensity: .5, vertexColors: true });
  const dorr = new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: .45, metalness: .3, envMapIntensity: .8 });
  const plat2 = new THREE.MeshStandardMaterial({ color: 0x55595d, roughness: .35, metalness: .7, envMapIntensity: .8 });   // nockplåt, hängrännor
  const trallMat = new THREE.MeshStandardMaterial({ map: trall, roughness: .85, envMapIntensity: .3 });
  const hackMat = new THREE.MeshStandardMaterial({ map: lov, color: 0xffffff, roughness: .95, envMapIntensity: .25 });   // färgen per häck (instansen)
  const stakMat = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: .7, envMapIntensity: .4 });
  const kontaktMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: kontakt, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  let bildTak = fargTak;
  if (illustration) {
    const t = new THREE.Texture(illustration); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true;
    bildTak = new THREE.MeshStandardMaterial({ map: t, color: 0x8e8e8c, roughness: .72, metalness: .04, envMapIntensity: .4 });   // bildens ljusa tak dämpas: inte vita skivor i solen
  }
  // gräsprov ur bilden: trädgårdarna (häck, staket, altan) läggs bara där illustrationen visar gräs
  let gras = () => false;
  const PB = prov || illustration;
  if (PB && typeof document !== 'undefined') {
    // (läses först när gras() anropas första gången: skapaKartStil blir kortare, ingen lång bit när visaren startar)
    let d = null, cw = 0, ch = 0, fel = false;
    gras = (px, py) => {
      if (!d && !fel) { try { const c = duk(PB.width || 1640, PB.height || 920, (x) => x.drawImage(PB, 0, 0)); d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; cw = c.width; ch = c.height; } catch (e) { fel = true; /* korsdomän: inga trädgårdar */ } }
      if (!d) return false;
      const i = Math.round(px), j = Math.round(py); if (i < 0 || j < 0 || i >= cw || j >= ch) return false;
      const k = (j * cw + i) * 4, r = d[k], g = d[k + 1], b = d[k + 2];
      return g > r + 8 && g > b + 4 && g > 60 && g < 200;
    };
    // i band (generator, för den som bygger stegvis): bilden läses i åtta bitar i stället för en lång
    gras.forbered = function* () {
      if (d || fel) return;
      try {
        const W = PB.width || 1640, H = PB.height || 920, c = document.createElement('canvas'); c.width = W; c.height = H;
        const x = c.getContext('2d', { willReadFrequently: true }), D = new Uint8ClampedArray(W * H * 4), BB = Math.ceil(H / 8);
        for (let j0 = 0; j0 < H; j0 += BB) { const hh = Math.min(BB, H - j0); x.drawImage(PB, 0, j0, W, hh, 0, j0, W, hh); D.set(x.getImageData(0, j0, W, hh).data, j0 * W * 4); yield; }
        if (!d) { d = D; cw = W; ch = H; }
      } catch (e) { /* gras() läser då allt på en gång */ }
    };
  }
  const mat = { husVagg, husTak, gavelMat, plattTak, fasciaMat, sockel, kvarterVagg, hallVagg, bildTak, fargTak, kron, dorr, plat2, trallMat, hackMat, stakMat, kontaktMat };
  const nattMat = [husVagg, kvarterVagg];
  return {
    mat, uni, takkant, gras, material: [...new Set(Object.values(mat))],
    satKvall(sken) { husVagg.emissiveIntensity = sken * 1.5; kvarterVagg.emissiveIntensity = sken * 1.3; },
    _ram: null, nattMat,
  };
}

const farg = (THREE, hex, reserv) => new THREE.Color(typeof hex === 'string' && hex[0] === '#' ? hex : reserv);

// Ett hus ur karta-modell.json ([cx, cy, l, b, vinkel, brf, r, g, b, stil?]) i ramens enheter
export function husForm(THREE, entry, ram, i = 0) {
  const [cx, cy, l0, b0, v0] = entry;
  const st = (entry[9] && typeof entry[9] === 'object') ? entry[9] : {};
  const M = ram.meter;
  const taktyp = st.taktyp === 'sadel' ? 'sadel' : 'platt';
  // sadeltak: nocken går i nockRiktning; annars längs långsidan (platt tak: längs l)
  let l = l0, b = b0, v = v0;
  const nock = taktyp === 'sadel' && st.nockRiktning != null ? st.nockRiktning : (b0 > l0 * 1.05 ? v0 + 90 : v0);
  const skill = Math.abs(((nock - v0) % 180 + 270) % 180 - 90);   // 0 = nock längs l, 90 = tvärs
  if (skill > 45) { l = b0; b = l0; }
  v = nock;
  const [x, z] = ram.lok(cx, cy);
  const n = Math.max(1, Math.min(3, st.vaningar || (1 + (slump(i + 1) < .4 ? 1 : 0))));
  const vH = (STIL.sockel + n * STIL.vaningHus + STIL.bjalklag) * M;
  const d = b * ram.m;
  return {
    i, x, z, rot: -v * Math.PI / 180 - (ram.vrid || 0), w: l * ram.m, d,
    vH, tH: taktyp === 'sadel' ? Math.min(d / M * .32, 3.2) * M : 0, sockelH: STIL.sockel * M, taktyp,
    vagg: farg(THREE, st.vagg, STIL.vagg), tak: farg(THREE, st.tak, STIL.tak), vaningar: n, brf: !!entry[5],
  };
}

// gaveltak: enhetsprisma (bredd 1 längs x, djup 1 längs z, höjd 1) med takfot över långsidorna och gavlarna
function sadelGeo(THREE, utskjut = .54, gavel = .5) {
  const o = utskjut, gx = gavel;
  const v = [
    gx, 0, -o, -gx, 0, -o, gx, 1, 0, gx, 1, 0, -gx, 0, -o, -gx, 1, 0,
    -gx, 0, o, gx, 0, o, -gx, 1, 0, -gx, 1, 0, gx, 0, o, gx, 1, 0,
  ];   // (normalerna utåt och uppåt)   // gavelspetsarna är en egen mesh (gavelGeo) i väggens färg
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  const uv = [1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1];
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// gavelspetsarna (x = ±0,5, under taket), samma enhetsmått som sadelGeo; panelen står lodrätt (uv i ~meter via instansen)
function gavelGeo(THREE) {
  const v = [-.5, 0, -.5, -.5, 0, .5, -.5, 1, 0, .5, 0, .5, .5, 0, -.5, .5, 1, 0];   // utåtvända (förr inåt: bortskurna utifrån, man såg takets undersida)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 4, 0, 2, 1.5, 0, 0, 4, 0, 2, 1.5], 2));
  return g;
}

// valmat tak: samma enhetsmått som sadelGeo, men nocken är kortare och gavlarna blir takfall (inga gavelspetsar)
function valmGeo(THREE, utskjut = .54, gavel = .52, r = .2) {
  const o = utskjut, gx = gavel;
  const v = [
    -gx, 0, -o, gx, 0, -o, r, 1, 0, -gx, 0, -o, r, 1, 0, -r, 1, 0,
    gx, 0, o, -gx, 0, o, -r, 1, 0, gx, 0, o, -r, 1, 0, r, 1, 0,
    gx, 0, o, gx, 0, -o, r, 1, 0, -gx, 0, -o, -gx, 0, o, -r, 1, 0,
  ];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  const ux = (x) => (x + gx) / (2 * gx), uz = (z) => (z + o) / (2 * o);
  const uv = [];
  for (let i = 0; i < v.length; i += 3) uv.push(i < 36 ? ux(v[i]) : uz(v[i + 2]) * .6, v[i + 1]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// Svenska hus: illustrationen har nästan bara platta, vita tak. Villorna (inte BRF, under 260 m², högst två våningar)
// får sadeltak med tegel- eller betongpannor och målad träpanel (faluröd, vit, ljusgul, gråblå, ljusgrå, grågrön);
// flerbostadshus och stora hus behåller platta tak med mörk takpapp och puts- eller teglade fasader.
// Exakt samma regler och slump som visarens bakgrund (radhus-miljo.js kartaForbered), så kartan och visaren visar
// samma hus vid överlämningen. Ger en ny lista; posterna kopieras.
export function svenskaHus(modell) {
  const mpb = modell.meterPerBp || 0.767;
  const val = (r, L) => { let q = r * L.reduce((a, b2) => a + b2[1], 0); for (const [v, w2] of L) { q -= w2; if (q <= 0) return v; } return L[L.length - 1][0]; };
  // projektets nordiskt moderna familj (illustrationen och mäklarbilderna): vitt, benvitt och ljust gråbeige med lite ljust trä,
  // ljust eller mellangrått tak – inga röda stugor, gula villor eller orange tegel
  const VAGG = [['#f4f2ec', 30], ['#ebe7de', 25], ['#e2ddd2', 18], ['#d9d4c8', 12], ['#cbc1b2', 8], ['#d3d5d2', 7]];
  const TAK = [['#c9cdd0', 35], ['#b5babd', 30], ['#dfe2e3', 20], ['#a3a8ab', 15]], TAK_FALU = TAK;   // ljust gråa, släta sadeltak (bild12)
  const STORA = [['#efece5', 35], ['#e3ded3', 25], ['#d8d2c6', 20], ['#f5f4f0', 12], ['#cbc1b2', 8]];
  // långa, smala villalängor i underlaget (flera hus som ritats ihop) delas i en rad fristående villor
  const delade = [];
  for (const e of modell.hus) {
    const st = (e[9] && typeof e[9] === 'object') ? e[9] : {}, lL = e[2] * mpb, bL = e[3] * mpb;
    const lang = Math.max(lL, bL), kort = Math.min(lL, bL);
    if (e[5] || (st.vaningar || 1) > 2 || lang < 22 || lang / kort < 2.3 || kort > 13) { delade.push(e); continue; }
    const n = Math.max(2, Math.round(lang / 12.5)), v = e[4] * Math.PI / 180, langsL = lL >= bL;
    const ax = langsL ? Math.cos(v) : -Math.sin(v), ay = langsL ? Math.sin(v) : Math.cos(v), del = e[2 + (langsL ? 0 : 1)] / n;
    for (let k = 0; k < n; k++) {
      const t = (k + .5) / n - .5, ny = e.slice(), j = slump(e[0] * 3.1 + k * 7.7);
      ny[0] = e[0] + ax * t * e[2 + (langsL ? 0 : 1)] + ay * (j - .5) * 1.2 / mpb; ny[1] = e[1] + ay * t * e[2 + (langsL ? 0 : 1)] - ax * (j - .5) * 1.2 / mpb;
      ny[langsL ? 2 : 3] = del - (3 + j * 2) / mpb;                       // 3–5 m mellan husen
      ny[langsL ? 3 : 2] = e[langsL ? 3 : 2] * (.86 + slump(e[1] + k * 3.3) * .14);
      if (st.nockRiktning != null) ny[9] = { ...st, nockRiktning: null };
      delade.push(ny);
    }
  }
  return delade.map((e) => {
    const st = (e[9] && typeof e[9] === 'object') ? e[9] : {}, m2 = e[2] * e[3] * mpb * mpb, h0 = e[0] * 0.731 + e[1] * 1.37;
    const villa = !e[5] && m2 < 260 && (st.vaningar || 1) <= 2, ny = e.slice(); while (ny.length < 9) ny.push(0);
    if (villa) {
      const vagg = val(slump(h0 + 1), VAGG);
      ny[9] = { ...st, taktyp: 'sadel', nockRiktning: st.taktyp === 'sadel' ? st.nockRiktning : null, vagg, tak: val(slump(h0 + 2), vagg === '#7b2a21' ? TAK_FALU : TAK), valm: false, villa: true };
    } else ny[9] = { ...st, taktyp: 'platt', vagg: val(slump(h0 + 4), STORA), tak: '#c4c8ca', villa: false };
    return ny;
  });
}

export function byggKartHus(THREE, stil, lista, ram, { filter = null, tradgard = true } = {}) {
  const M = ram.meter, y0 = ram.y0 || 0;
  stil.uni.uRuta.value = STIL.fonsterBredd * M; stil.uni.uVaning.value = STIL.vaningHus * M; stil.uni.uMeter.value = M;
  const former = [];
  lista.forEach((e, i) => { if (e[9] && e[9].bort) return; const f = husForm(THREE, e, ram, i); if (!filter || filter(e, i, f) !== false) former.push(f); });   // bort: står i en gata/på en plan (verktyg: krock.py)
  const N = Math.max(1, former.length);
  const lada = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const platt = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const sadel = former.filter((f) => f.taktyp === 'sadel'), plattF = former.filter((f) => f.taktyp !== 'sadel');
  const im = (geo, m, n, namn, skugga = true) => { const o = new THREE.InstancedMesh(geo, m, Math.max(1, n)); o.count = n; o.name = namn; o.castShadow = skugga; o.receiveShadow = true; o.frustumCulled = false; return o; };
  const M_ = stil.mat;
  // trädgårdar: villor (inte BRF-längorna, inte stora hus) med gräs i bilden runt sig – altan på ena långsidan,
  // klippt häck eller vitt staket längs tomtgränsen bakom den
  const villa = (f) => !f.brf && f.w * f.d / (M * M) < 260;
  const bp = (f, lx, lz) => {    // husets lokala meter -> bildpunkt (för gräsprovet)
    const c = Math.cos(f.rot + (ram.vrid || 0)), s_ = Math.sin(f.rot + (ram.vrid || 0)), e = lista[f.i];
    const mx = lx * c + lz * s_, mz = -lx * s_ + lz * c, mpb = ram.m / M;
    return [e[0] + mx / mpb, e[1] + mz / mpb];
  };
  former.forEach((f) => {
    f.sida = slump(f.i + 21) < .5 ? 1 : -1;                     // altan/trädgård på den här långsidan, dörren på den andra
    f.vH *= .97 + slump(f.i + 31) * .08;                         // lite olika bjälklag och takhöjd
    f.altan = f.hack = f.staket = false;
    if (!tradgard || !villa(f)) return;
    const dm = f.d / M, wm = f.w / M, ute = dm / 2 + 1.6, grans = dm / 2 + 5.2;
    const ok = (lz, frac) => [-.45, 0, .45].every((u) => stil.gras(...bp(f, u * wm * frac, lz * f.sida)));
    f.altan = ok(ute, .7);
    if (ok(grans, 1.1)) { f.hack = true;   /* klippt häck, inga staket (projektets moderna hus) */ }
  });
  const nA = former.filter((f) => f.altan).length, nH = former.filter((f) => f.hack).length, nS = former.filter((f) => f.staket).length;
  const kontakt = im(platt, M_.kontaktMat, former.length, 'karta-kontaktskugga', false); kontakt.receiveShadow = false; kontakt.renderOrder = -1;
  const sockel = im(lada, M_.sockel, former.length, 'karta-sockel', false);
  const kropp = im(lada, M_.husVagg, former.length, 'karta-hus');
  const dorr = im(lada, M_.dorr, former.length, 'karta-dorr', false);
  const plattTak = im(lada, stil.takkant, plattF.length, 'karta-platt-tak');
  const sadelTak = im(sadelGeo(THREE), M_.husTak, sadel.length, 'karta-sadeltak');
  const gavel = im(gavelGeo(THREE), M_.gavelMat || M_.husVagg, sadel.length, 'karta-gavel', false);
  const valmTak = im(valmGeo(THREE), M_.husTak, sadel.length, 'karta-valmtak');
  // smådelar på villorna, sex lådor per hus: farstutak, trappsteg, takkupa, kupans tak, skorsten, kupans fönster
  const SMA = 6, sma = im(lada, new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0, envMapIntensity: .6 }), sadel.length * SMA, 'karta-smadelar');
  const nock = im(lada, M_.plat2, sadel.length, 'karta-nockplat', false);
  const ranna = im(lada, M_.plat2, sadel.length * 2, 'karta-hangranna', false);
  const altan = im(lada, M_.trallMat, nA, 'karta-altan', false);
  const hack = im(lada, M_.hackMat, nH, 'karta-hack');
  const staket = im(lada, M_.stakMat, nS, 'karta-staket', false);
  const idx = new Map(), ia = new Map(), ih = new Map(), is = new Map();
  plattF.forEach((f, k) => idx.set(f, k)); sadel.forEach((f, k) => idx.set(f, k));
  let a_ = 0, h_ = 0, s_ = 0;
  former.forEach((f, k) => {
    if (f.altan) ia.set(f, a_++); if (f.hack) ih.set(f, h_++); if (f.staket) is.set(f, s_++);
    kropp.setColorAt(k, f.vagg);
    (f.taktyp === 'sadel' ? sadelTak : plattTak).setColorAt(idx.get(f), f.tak);
    if (f.taktyp === 'sadel') {
      const j = idx.get(f), sl = (n) => slump(f.i * 1.7 + n);
      gavel.setColorAt(j, f.vagg); valmTak.setColorAt(j, f.tak);
      f.valm = !!(lista[f.i][9] && lista[f.i][9].valm);
      f.farstu = sl(81) < .55; f.kupa = false; f.skorsten = false;   /* projektets hus: inga skorstenar */   // takkupor borttagna: lådan i takfallet såg ut som svarta hål bakifrån
      const vit = new THREE.Color(0xeeece6);
      const sk = sl(84) < .55 ? new THREE.Color(0x8a4535) : new THREE.Color(0x8d8f91);   // tegel eller plåtklädd (ljus nog att läsas som låda, inte hål)
      [vit, new THREE.Color(0x8e8c86), f.vagg, f.tak, sk, new THREE.Color(0x1c1f22)].forEach((c, n) => sma.setColorAt(j * SMA + n, c));
    }
    if (f.hack) hack.setColorAt(ih.get(f), new THREE.Color().setHSL(.26 + slump(f.i + 51) * .04, .24, .17 + slump(f.i + 52) * .06, THREE.SRGBColorSpace));   // mörkgrön klippt häck (färgen i sRGB)
  });
  const mesher = [kontakt, sockel, kropp, dorr, plattTak, sadelTak, valmTak, gavel, nock, ranna, altan, hack, staket, sma];
  mesher.forEach((m) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), upp = new THREE.Vector3(0, 1, 0), lok = new THREE.Vector3();
  // ställ en låda i husets eget system: (lx, ly, lz) meter från mitten vid marken, mått (sx, sy, sz) meter
  const stall = (mesh, k, f, lx, ly, lz, sx, sy, sz, g) => {
    lok.set(lx * M, ly * M * g, lz * M).applyQuaternion(q);
    const sk = g > 0 && sx > 0 && sy > 0 && sz > 0 ? 1 : 0;   // en enda nolldimension ger en platt, svart skiva: allt eller inget
    mtx.compose(p.set(f.x + lok.x, y0 + lok.y, f.z + lok.z), q, s.set(sx * M * sk, sy * M * g * sk, sz * M * sk)); mesh.setMatrixAt(k, mtx);
  };
  const sat = (k, g = 1) => {
    const f = former[k]; const sk = g > 0 ? 1 : 0;
    q.setFromAxisAngle(upp, f.rot);
    const wm = f.w / M, dm = f.d / M, vm = f.vH / M;
    stall(kontakt, k, f, 0, .03 / Math.max(g, 1e-3), 0, wm + 3.2, 1, dm + 3.2, g);
    stall(sockel, k, f, 0, 0, 0, wm + .16, STIL.sockel, dm + .16, g);
    mtx.compose(p.set(f.x, y0, f.z), q, s.set(f.w * sk, f.vH * g, f.d * sk)); kropp.setMatrixAt(k, mtx);
    const dx = (slump(f.i + 71) - .5) * wm * .5;
    stall(dorr, k, f, dx, STIL.sockel - .05, -f.sida * (dm / 2 + .03), 1.1, 2.2, .14, g);
    if (f.taktyp === 'sadel') {
      const o = STIL.takfotSadel * M;
      const j = idx.get(f), sv = f.valm ? 0 : 1;
      mtx.compose(p.set(f.x, y0 + f.vH * g, f.z), q, s.set((f.w + .1 * M) * sk * sv, f.tH * g * sv, f.d * sk * sv)); sadelTak.setMatrixAt(j, mtx);   // (bara 5 cm utsprång över gavlarna: inget mörkt takundersida i gavelns spets)
      mtx.compose(p.set(f.x, y0 + f.vH * g, f.z), q, s.set((f.w + o) * sk * (1 - sv), f.tH * g * (1 - sv), f.d * sk * (1 - sv))); valmTak.setMatrixAt(j, mtx);
      mtx.compose(p.set(f.x, y0 + f.vH * g, f.z), q, s.set(f.w * sk * sv, f.tH * g * sv, f.d * sk * sv)); gavel.setMatrixAt(j, mtx);
      const tm = f.tH / M, sd = -f.sida, yt = (lz) => vm + tm * (1 - Math.abs(lz) / (.54 * dm)), noll = f.farstu ? 1 : 0;
      // farstutak och trappsteg vid dörren
      stall(sma, j * SMA, f, dx, STIL.sockel + 2.35, sd * (dm / 2 + .65), 2.1 * noll, .14, 1.3, g);
      stall(sma, j * SMA + 1, f, dx, 0, sd * (dm / 2 + .45), 1.7, STIL.sockel - .05, .9, g);
      // takkupa på dörrsidan: vägg i husets färg, plåttak, mörkt fönster
      const kb = f.kupa ? Math.min(2.6, wm * .3) : 0, kz = sd * dm * .2, kx = -dx * .5, ky = yt(dm * .2 + .9);
      stall(sma, j * SMA + 2, f, kx, ky - .2, kz, kb, 1.55, 1.8, g);
      stall(sma, j * SMA + 3, f, kx, ky + 1.35, kz - sd * .1, kb ? kb + .3 : 0, .12, 2.2, g);
      stall(sma, j * SMA + 5, f, kx, ky + .15, kz + sd * .92, kb * .62, .95, .06, g);
      // skorsten nära nocken
      const sx = f.skorsten ? .62 : 0, slx = (slump(f.i + 91) - .5) * wm * (f.valm ? .25 : .55), slz = -sd * dm * .14;
      stall(sma, j * SMA + 4, f, slx, vm - .2, slz, sx, yt(slz) - vm + 1.25, sx, g);
      stall(nock, j, f, 0, vm + tm - .05, 0, (wm + .1) * (f.valm ? .4 : 1) + .06, .16, .32, g);
      stall(ranna, 2 * j, f, 0, vm - .08, dm * .54 + .06, wm + .1, .14, .16, g);
      stall(ranna, 2 * j + 1, f, 0, vm - .08, -dm * .54 - .06, wm + .1, .14, .16, g);
    } else {
      // platt tak med uppstickande sargkant (bröstning) i plåt, jäms med fasaden: mörk takpapp innanför
      const o = .06, t = .62;
      stall(plattTak, idx.get(f), f, 0, vm - .12, 0, wm + 2 * o, t, dm + 2 * o, g);
    }
    if (f.altan) stall(altan, ia.get(f), f, 0, 0, f.sida * (dm / 2 + 1.6), Math.min(wm * .7, 9), .28, 3, g);
    if (f.hack) stall(hack, ih.get(f), f, 0, 0, f.sida * (dm / 2 + 5.2), wm + 4, 1.15, .8, g);
    if (f.staket) stall(staket, is.get(f), f, 0, 0, f.sida * (dm / 2 + 5.2), wm + 4, .95, .06, g);
  };
  const klar = () => mesher.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  former.forEach((f, k) => sat(k, 1)); klar();
  mesher.forEach((m) => m.computeBoundingSphere());
  return { mesher, former, sat, klar };
}

// Ett kvarter/hall i ramens enheter
export function kvarterForm(THREE, bl, ram) {
  const pts = []; for (let k = 0; k < bl.p.length; k += 2) pts.push(ram.lok(bl.p[k], bl.p[k + 1]));
  const typ = bl.typ || (bl.t === 'hall' ? 'hall' : 'kvarter');
  const M = ram.meter;
  const n = bl.vaningar != null ? bl.vaningar : Math.max(1, Math.round((bl.h || 1) * 1.6));
  const hojd = typ === 'symbol' ? .6 * M : typ === 'hall' ? (n * STIL.vaningHall + .5) * M : (STIL.sockel + n * STIL.vaningKvarter + STIL.bjalklag) * M;
  const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cz = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  return { pts, typ, hojd, cx, cz, vagg: farg(THREE, bl.vagg, typ === 'hall' ? STIL.hallVagg : STIL.vagg), tak: farg(THREE, bl.tak, STIL.tak), vaningar: n };
}

export function byggKartKvarter(THREE, stil, block, ram, { filter = null } = {}) {
  const M = ram.meter, y0 = ram.y0 || 0, bw = ram.b || 1640, bh = ram.h || 920;
  const ut = [];
  block.forEach((bl, bi) => {
    if (bl.typ === 'mark') return;
    const f = kvarterForm(THREE, bl, ram);
    if (filter && filter(bl, bi, f) === false) return;
    const { pts } = f; if (pts.length < 3) return;
    // moturs i (x, z) så att normalerna pekar utåt
    let A = 0; pts.forEach(([x0, z0], k) => { const [x1, z1] = pts[(k + 1) % pts.length]; A += x0 * z1 - x1 * z0; });
    const ordn = A > 0 ? [...pts.keys()] : [...pts.keys()].reverse();
    const P = ordn.map((k) => pts[k]), BP = ordn.map((k) => [bl.p[2 * k], bl.p[2 * k + 1]]);
    const grupper = [[], [], [], []].map(() => ({ p: [], n: [], u: [], c: [] }));   // tak, vägg, sockel, krön
    const hall = f.typ === 'hall', sym = f.typ === 'symbol';
    const vaggF = f.vagg, ljusF = f.vagg.clone().lerp(new THREE.Color(1, 1, 1), .35);
    // en triangel med rätt varv mot normalen n (framsidan utåt)
    const tri3 = (gr, A, B, C, n, uA, uB, uC, c) => {
      const cy = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]);
      const cyy = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
      const cz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (cy * n[0] + cyy * n[1] + cz * n[2] < 0) { [B, C] = [C, B]; [uB, uC] = [uC, uB]; }
      for (const [V, U] of [[A, uA], [B, uB], [C, uC]]) { gr.p.push(...V); gr.n.push(...n); gr.u.push(...U); gr.c.push(c.r, c.g, c.b); }
    };
    const fyra = (gr, A, B, C, D, n, uA, uB, uC, uD, c) => { tri3(gr, A, B, C, n, uA, uB, uC, c); tri3(gr, A, C, D, n, uA, uC, uD, c); };
    const kant = (k, utat) => {
      const [xa, za] = P[k], [xb, zb] = P[(k + 1) % P.length], L = Math.hypot(xb - xa, zb - za) || 1e-6;
      const nx = (zb - za) / L, nz = -(xb - xa) / L;   // utåt (moturs ordning)
      return { a: [xa + nx * utat, za + nz * utat], b: [xb + nx * utat, zb + nz * utat], L, nx, nz };
    };
    const ring = (gr, ya, yb, utat, c, uSkala, vSkala) => {
      let u = 0;
      P.forEach((_, k) => {
        const { a, b, L, nx, nz } = kant(k, utat);
        const u0 = u / uSkala, u1 = (u + L) / uSkala, v0 = (ya - y0) / vSkala, v1 = (yb - y0) / vSkala;
        fyra(gr, [a[0], ya, a[1]], [b[0], ya, b[1]], [b[0], yb, b[1]], [a[0], yb, a[1]], [nx, 0, nz], [u0, v0], [u1, v0], [u1, v1], [u0, v1], c);
        u += L;
      });
    };
    const top = y0 + f.hojd;
    // väggar: en fasadruta per våning och 11 m (hallar: plåt i 3 x 12 m)
    if (hall) ring(grupper[1], y0, top, 0, vaggF, 3 * M, 12 * M);
    else ring(grupper[1], y0, top, 0, vaggF, STIL.fonsterBredd * M, (sym ? 1e3 : STIL.vaningKvarter) * M);
    if (!sym) {
      ring(grupper[2], y0, y0 + STIL.sockel * M, .08 * M, new THREE.Color(1, 1, 1), 2 * M, 2 * M);         // sockel
      const yt = top + STIL.kron * M, ute = .06 * M, inn = .25 * M, mork = ljusF.clone().multiplyScalar(.8);
      ring(grupper[3], top - .05 * M, yt, ute, ljusF, 2 * M, 2 * M);                                       // krönets utsida
      P.forEach((_, k) => {                                                                                // ovansida och insida
        const y = kant(k, ute), i = kant(k, -inn), O = [0, 0];
        fyra(grupper[3], [y.a[0], yt, y.a[1]], [y.b[0], yt, y.b[1]], [i.b[0], yt, i.b[1]], [i.a[0], yt, i.a[1]], [0, 1, 0], O, O, O, O, ljusF);
        fyra(grupper[3], [i.a[0], top, i.a[1]], [i.b[0], top, i.b[1]], [i.b[0], yt, i.b[1]], [i.a[0], yt, i.a[1]], [-y.nx, 0, -y.nz], O, O, O, O, mork);
      });
    }
    // taket: illustrationens egna pixlar (bildkoordinater) - samma tak som i bilden
    const tri = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
    tri.forEach(([q0, q1, q2]) => {
      const V = (q) => [P[q][0], top, P[q][1]], U = (q) => [BP[q][0] / bw, 1 - BP[q][1] / bh];
      tri3(grupper[0], V(q0), V(q1), V(q2), [0, 1, 0], U(q0), U(q1), U(q2), f.tak);
    });
    const geo = new THREE.BufferGeometry();
    const allt = { p: [], n: [], u: [], c: [] };
    let start = 0;
    grupper.forEach((g, k) => {
      ['p', 'n', 'u', 'c'].forEach((key) => allt[key].push(...g[key]));
      const cnt = g.p.length / 3; if (cnt) geo.addGroup(start, cnt, k); start += cnt;
    });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(allt.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(allt.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(allt.u, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(allt.c, 3));
    geo.computeBoundingSphere();
    const tak = stil.mat.bildTak;
    const mesh = new THREE.Mesh(geo, [tak, hall ? stil.mat.hallVagg : stil.mat.kvarterVagg, stil.mat.sockel, stil.mat.kron]);
    mesh.name = 'karta-' + f.typ; mesh.castShadow = true; mesh.receiveShadow = true;
    ut.push({ mesh, form: f, entry: bl, index: bi });
  });
  return ut;
}

// Trädkronans färg ur illustrationen (trad[4]), lite variation så att skogen inte blir enfärgad
export function tradFarg(THREE, t, i) {
  const c = new THREE.Color(typeof t[4] === 'string' ? t[4] : '#4a6a3c');
  const hsl = {}; c.getHSL(hsl);
  // alltid ett naturligt grönt (verktyg/karta-stil.py tar redan bort träd där bilden inte visar växtlighet)
  hsl.h = Math.min(Math.max(hsl.h, .2), .36); hsl.s = Math.max(hsl.s, .25); hsl.l = Math.min(Math.max(hsl.l, .12), .4);
  return c.setHSL(hsl.h + (slump(i * 3 + 1) - .5) * .025, Math.min(1, hsl.s * (.92 + slump(i * 3 + 2) * .16)), Math.min(.8, hsl.l * (1.02 + slump(i * 3 + 3) * .14)));
}
