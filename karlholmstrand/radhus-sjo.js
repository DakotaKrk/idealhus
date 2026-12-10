/* radhus-sjo.js – vattnet och stranden kring radhusen (Karlholm Strand): riktiga träbryggor med båtar i småbåtshamnen,
   stenar och block längs de naturliga stränderna, stenskoning vid kajerna, vass och näckrosor i grunda vikar, strandgräs
   och ängsblommor på land, bojar och sjömärken ute i vattnet – och vattnets egen skuggare med djup, botten och strandskum.

   Omskrivet ur Bygg online-miljön "Vid sjön" (idealhus/husritare-sjo.js: vattnet, vassen, näckrosorna, stenblocken;
   idealhus/husritare-miljo.js bryggaDel: brädor, bärlinor, stolpar, ok, kantbrädor) och placerat med 3D-kartans data
   (foto/karta-modell.json, foto/karta-vatten.png, foto/karta-bas.jpg) med samma placering av raden som radhus-miljo.js.

   API:
     import { sjoVatten, byggStrand, KREDIT } from './radhus-sjo.js';
     const sjo = sjoVatten(THREE, { renderer });      // { material, uniforms, uppdatera(t), natt(sken), satDjup(tex, M3) }
       – ShaderMaterial för vattenplanet. Uniformer som hus3d.js byggVatten: uTid, uSol, uSolFarg, uHimTopp, uHimHor,
         uNatt, uGyllen, uSpegel (spegelbild, alfa = täckning), uSpegelM (texturmatris: vSp = uSpegelM * världsläge).
         Valfritt djup: uDjup (r = (djup + 1) / 7, g = skum runt hinder) och uDjupM (mat3: (x, z, 1) i världen → uv).
     const strand = byggStrand(THREE, { renderer, vatten: sjo, scen, kamera });   // { grupp, uppdatera(t), natt(sken), klar, … }
       scene.add(strand.grupp);   // tom först, fylls i små steg (inget långt jobb)
       strand.klar                // Promise när allt ligger ute
       strand.djup                // { tex, M } när kartan är läst (sätts också i vatten om vatten skickas med)
       strand.hojd(x, z)          // markens höjd (kartans mark, som radhus-miljo) eller null där ingen mark finns
       strand.ersattKarta(miljo.grupp)   // döljer radhus-miljos lådbryggor och kartbåtar som strand ritar själv
     Valfria: vattenMask (url/bild), transform (Matrix4 radens ram → världen), radhus ({ mitt, xRikt, zRikt, meterPerBp }),
     kajBatar (false: båtarna som kartan har vid radens egen kaj ritas inte).
   Koordinater: radens ram (x längs raden från hus 1:s hörn, y upp, z från gatan 0 mot vattnet), kaj y −0,30, vatten −0,90.

   LICENSER (kopierade filer i 3d/):
     3d/ph/ph-rock_07.glb, ph-rock_09.glb, ph-stone_01.glb   Poly Haven (CC0)
     3d/ph/ph-ocean_buoy.glb, ph-lateral_sea_marker.glb       Poly Haven (CC0) (fanns redan)
     tex/brygga-*.webp (Poly Haven wood_planks_grey, CC0), tex/granit-diff.webp (CC0) (fanns redan)
   Bryggor, båtar, stenblock, vass, näckrosor, gräs och blommor är procedurella (ingen licens). */
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/addons/libs/meshopt_decoder.module.js';
import { vagTextur } from './vattenfilm.js';
import { B, D, ANTAL, PLAN, UTE } from './radhus-data.js';

const ROT = new URL('./', import.meta.url).href;
const W = ANTAL * B, VY = UTE.kaj.vattenYta, KAJ = PLAN[0].golv - UTE.terrass.hojd, MARK_Y = KAJ - 0.05;
const ZK1 = UTE.kaj.z1, ZG0 = UTE.gata.z0;
const MITT = [W / 2, D / 2];
const RADIE = 300, RADIE_B = 650;                 // bryggor och båtar: hela kartan (kartans släta lådor ersätts överallt)
//                                   // allt inom 300 m från radens mitt
const NG = 512, SG = 600, X0 = W / 2 - SG / 2, Z0 = 10 - SG / 2, CS = SG / NG;   // djupkartans rutnät (1,17 m)
const YD = VY + 0.57;                                // bryggdäckens ovansida (−0,33, i nivå med kartans mark)

export const KREDIT = [
  'Stenar, boj och sjömärke: Poly Haven (CC0)',
  'Bryggornas brädor: Poly Haven wood_planks_grey (CC0)',
];

const mjuk = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function fro(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// mjukt, lågfrekvent fält för fläckvisa bestånd (summa av sinusvågor, inget brus)
const falt = (x, z, k = 1) => 0.5 + 0.18 * (Math.sin(x * 0.043 * k + 1.3) * Math.cos(z * 0.037 * k - 0.7) + Math.sin((x * 0.6 + z * 0.8) * 0.071 * k + 2.1) + 0.7 * Math.cos((x * 0.8 - z * 0.6) * 0.113 * k + 0.4));

/* ================= vattnet ================= */
// mjuk, sömlös brustextur (summa av cosinusvågor med heltalsvågtal, fyra kanaler) med mipmaps – inget hashbrus
let BRUS = null;
function brusTex(THREE) {
  if (BRUS) return BRUS;
  const N = 128, d = new Uint8Array(N * N * 4), r = fro(4711);
  const kan = [];
  for (let c = 0; c < 4; c++) {
    const V = [];
    while (V.length < 16) { const kx = Math.round((r() * 2 - 1) * 10), ky = Math.round((r() * 2 - 1) * 10), kl = Math.hypot(kx, ky); if (kl < 1.5 || kl > 10.5) continue; V.push([kx, ky, 1 / Math.pow(kl, 0.8), r() * 6.283]); }
    kan.push(V);
  }
  const f = new Float32Array(N * N);
  for (let c = 0; c < 4; c++) {
    let lo = 1e9, hi = -1e9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0; const u = x / N, v = y / N;
      for (const [kx, ky, a, ph] of kan[c]) s += a * Math.cos(6.2832 * (kx * u + ky * v) + ph);
      f[y * N + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s);
    }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = 255 * (f[i] - lo) / (hi - lo);
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (BRUS = t);
}
// Bygg onlines (Vid sjön) vågkarta och brus, 256² RGBA (idealhus/husritare-sjo.js vagG och brusG, samma frön),
// förberäknade till tex/sjo-vag.bin och tex/sjo-brus.bin: inget tungt jobb i webbläsaren. Texturen finns direkt
// (plan yta, 128) och fylls när filen kommit – samma objekt, så inget program kompileras om.
const BIN = new Map();
function binTex(THREE, fil) {
  if (BIN.has(fil)) return BIN.get(fil);
  const N = 256, d = new Uint8Array(N * N * 4).fill(128);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  fetch(new URL('./tex/' + fil + '?v=1', import.meta.url)).then(r => r.arrayBuffer()).then(b => { if (b.byteLength === d.length) { d.set(new Uint8Array(b)); t.needsUpdate = true; } }).catch(() => {});
  BIN.set(fil, t); return t;
}
const tomTex = (THREE, v = 0) => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, v]), 1, 1); t.needsUpdate = true; return t; };

export function sjoVatten(THREE, { renderer = null, vagTex = null } = {}) {
  const aniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 8;
  const uniforms = {
    uTid: { value: 0 }, uSol: { value: new THREE.Vector3(0.3, 0.5, 0.8).normalize() }, uSolFarg: { value: new THREE.Color(1, 0.9, 0.75) },
    uHimTopp: { value: new THREE.Color(0x5d8fc4) }, uHimHor: { value: new THREE.Color(0xdfe9f2) }, uNatt: { value: 0 }, uGyllen: { value: 0 },
    uSpegel: { value: tomTex(THREE) }, uSpegelM: { value: new THREE.Matrix4() },
    uVag: { value: vagTex || binTex(THREE, 'sjo-vag.bin') }, uBrus: { value: brusTex(THREE) }, uBrusS: { value: binTex(THREE, 'sjo-brus.bin') },
    uDjup: { value: tomTex(THREE, 255) }, uDjupM: { value: new THREE.Matrix3() }, uDjupPa: { value: 0 },
    uKaj: { value: new THREE.Vector4(0, 0, 0, 0) },   // radens kaj: x0, x1, kajväggens z, på
  };
  const material = new THREE.ShaderMaterial({
    uniforms, fog: false,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform mat4 uSpegelM; varying vec3 vW; varying vec4 vSp;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vSp = uSpegelM * w; gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTid, uNatt, uGyllen, uDjupPa; uniform vec4 uKaj; uniform vec3 uSol, uSolFarg, uHimTopp, uHimHor;
      uniform sampler2D uSpegel, uVag, uBrus, uBrusS, uDjup; uniform mat3 uDjupM;
      varying vec3 vW; varying vec4 vSp;
      vec2 lut(vec2 uv){ return texture2D(uVag, uv).rg * 2. - 1.; }
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz; float t = uTid;
        float avst = length(cameraPosition - vW);
        // djupet: r = (djup + 1) / 7 (land under −1 m), g = skum kring hinder
        float djup = 6., hind = 0.;
        if (uDjupPa > .5) {
          vec2 du = (uDjupM * vec3(p, 1.)).xy;
          if (du.x > .001 && du.y > .001 && du.x < .999 && du.y < .999) { vec4 dt = texture2D(uDjup, du); djup = dt.r * 7. - 1.; hind = dt.g; }
        }
        // hamnvattnet vid radens kaj: avstånd till kajväggen
        float kd = 1e3;
        if (uKaj.w > .5) { float dx = max(max(uKaj.x - p.x, p.x - uKaj.y), 0.); kd = p.y < uKaj.z - .3 ? 1e3 : length(vec2(dx, max(p.y - uKaj.z, 0.))); }   // bakom kajväggen (land, eller öppet vatten långt bort): ingen hamn
        float hamn = 1. - smoothstep(3., 26., kd);
        // vÃ¥gor exakt som Bygg online, Vid sjÃ¶n (husritare-sjo.js): fyra skalor som driver Ã¥t olika hÃ¥ll â€“ lÃ¥ng dyning,
        // vindvÃ¥gor, krusningar och (bara nÃ¤ra) fina krusningar; mipmapparna jÃ¤mnar ut lutningen mot horisonten
        float vs = 1.055;                                                                         // Vid sjÃ¶ns vind 1,1
        float nara = 1. / (1. + avst * .035), fin = smoothstep(40., 5., avst);
        vec2 s0 = mat2(.6, .8, -.8, .6) * lut(mat2(.6, -.8, .8, .6) * p / 36. + t * vec2(.0055, -.0085));
        vec2 s1 = lut(p / 8.5 + t * vec2(.026, .014));
        vec2 s2 = mat2(.8, .6, -.6, .8) * lut(mat2(.8, -.6, .6, .8) * p / 2.9 + t * vec2(-.042, .057));
        vec2 s3 = mat2(.28, .96, -.96, .28) * lut(mat2(.28, -.96, .96, .28) * p / .95 + t * vec2(.075, .048));
        float by = smoothstep(.2, .85, texture2D(uBrusS, p / 150. + t * vec2(.0028, .0018)).r);   // stora, svaga vindbyar
        float lugn = .3 + .7 * smoothstep(0., 1.4, djup);                                         // lugnare i det grunda
        vec2 sl = (s0 * .45 + s1 * .55 + s2 * .42 * nara + s3 * .3 * fin) * (.7 + .45 * by) * .17 * vs * lugn;
        // speglingen fÃ¶rskjuts bara av de lÃ¤ngre vÃ¥gorna (krusningarna nÃ¤ra kameran gav ett prickigt mÃ¶nster i den)
        vec2 slR = (s0 * .45 + s1 * .55 + s2 * .1 * nara) * (.7 + .45 * by) * .17 * vs * lugn;
        // vid radens kaj: krabbare smÃ¥krusning och svagare dyning (skyddat hamnvatten), spegelbilden darrar mer
        sl = mix(sl, (s1 * .3 + s2 * .6 + s3 * .35 * fin) * (.8 + .4 * by) * .15 * vs, hamn * .6);
        slR = mix(slR, (s1 * .4 + s2 * .45) * .2 * vs, hamn * .6);
        sl *= mix(1., .6, smoothstep(60., 300., avst));                                           // det vida planet: lugnare mot horisonten
        vec3 nn = normalize(vec3(-sl.x, 1., -sl.y));
        vec3 v = normalize(cameraPosition - vW);
        vec3 nF = normalize(vec3(-sl.x * .4, 1., -sl.y * .4));                                    // dÃ¤mpad normal fÃ¶r fresnel
        float cv = clamp(dot(nF, v), 0., 1.);
        float fres = .02 + .98 * pow(1. - cv, 5.);
        vec3 r = reflect(-v, nn); r.y = abs(r.y);
        vec3 himmel = mix(uHimHor * vec3(.86, .9, .96), uHimTopp, smoothstep(0., .35, r.y));
        // speglingen (himlakupolen, holmarna, husen, bÃ¥tarna) fÃ¶rskjuten av vÃ¥gorna: sidled mer Ã¤n hÃ¶jdled
        vec2 sv2 = (viewMatrix * vec4(slR.x, 0., slR.y, 0.)).xy;
        vec2 su = vSp.xy / vSp.w + vec2(sv2.x * .7, sv2.y * .35 + (slR.x + slR.y) * .12) * (.035 + .05 * nara);
        vec4 sp = texture2D(uSpegel, clamp(su, vec2(.001), vec2(.999)));
        himmel = mix(himmel, sp.rgb, sp.a * .95);
        // vattnets kropp: rÃ¶tt slÃ¤cks fÃ¶rst, sedan blÃ¥tt (grÃ¶nbrun skÃ¤rgÃ¥rdsvik); botten skymtar i det grunda
        // (sand, grus, mÃ¶rka tÃ¥ngflÃ¤ckar, ljusnÃ¤t frÃ¥n vÃ¥gorna), djupt blir det mÃ¶rkt blÃ¥grÃ¶nt-grÃ¥tt
        float dp = max(djup, 0.);
        vec3 ext = exp(-dp * vec3(1.8, 1.15, 1.6));
        vec3 bot = vec3(.44, .39, .29) * (.72 + .5 * texture2D(uBrusS, p / 1.3).g);
        bot = mix(bot, vec3(.34, .32, .28), smoothstep(.5, .7, texture2D(uBrusS, p / .45).r) * .6);                         // smÃ¥sten
        float tg = texture2D(uBrusS, p / 7.).b * .65 + texture2D(uBrusS, p / 1.7).r * .35;
        bot = mix(bot, vec3(.2, .23, .12), smoothstep(.52, .72, tg) * smoothstep(.1, .6, dp) * .45);                       // tÃ¥ng och dy
        float ka = texture2D(uBrusS, p / .8 + sl * 1.6 + t * vec2(.018, .012)).a;
        bot *= .84 + .42 * smoothstep(.5, .72, ka) * (1. - smoothstep(.3, 1.4, dp));                                         // ljusnÃ¤t pÃ¥ botten
        vec3 kropp = mix(vec3(.017, .04, .047), bot * vec3(.52, .6, .46), ext);
        kropp = mix(kropp, kropp * vec3(.9, 1., 1.05), by * .3);
        kropp = mix(kropp, kropp * vec3(.78, 1.04, .94), hamn);                                   // hamnbassÃ¤ngen: grÃ¶nare
        // vÃ¥gornas skuggning i himmelsljuset: sett uppifrÃ¥n syns krusningarna som ljusare och mÃ¶rkare sidor
        kropp *= 1. + clamp(dot(sl, vec2(.62, -.78)) * 3., -.3, .3) * (1. - smoothstep(.5, .95, 1. - cv));
        float dagsljus = .35 + .65 * min(1., dot(uSolFarg, vec3(.3333)));                        // (Bygg online: kroppen lyses av solen och himlen)
        kropp *= dagsljus * 2.4;
        // skum (Bygg online): en smal, trasig rand mot stranden som andas med svallet; den oregelbundna vattenlinjen
        // (smÃ¥sten och svackor) skÃ¤rs mot djupkartan. Randen Ã¤r bredare hÃ¤r: djupkartans rutor Ã¤r 1,2 m (Vid sjÃ¶n: finare).
        float jag = (texture2D(uBrusS, p * .23).r - .5) * .16 + (texture2D(uBrusS, p * 1.1).b - .5) * .06;
        if (uDjupPa > .5 && djup + jag < 0.) discard;
        float kant = djup + jag;
        float sv = texture2D(uBrusS, p * .9 + t * vec2(.03, -.02)).g;
        float andas = .5 + .5 * sin(t * 1.1 + p.x * .6 + p.y * .4);
        float lap = .06 + .05 * andas + .06 * texture2D(uBrusS, p * .045 + .3).g;
        float rand = (1. - smoothstep(0., lap, kant)) * step(1.2, kd);
        float skum = rand * smoothstep(.4, .68, sv + .3 * rand) * .75;
        float nb = texture2D(uBrus, p * .23 + t * vec2(.010, -.007)).g, nb2 = texture2D(uBrus, mat2(.28, -.96, .96, .28) * p * .61 - t * vec2(.008, .005)).a;
        skum = max(skum, hind * smoothstep(.4, .68, nb2 * .7 + nb * .3) * .7);                    // kring stolpar och stenar
        skum = clamp(skum, 0., 1.) * (1. - .8 * uNatt) * smoothstep(170., 40., avst);
        // strandkanten: det tunna vattnet visar botten nÃ¤stan rakt igenom och speglar mindre
        fres *= .3 + .7 * smoothstep(0., .16, kant);
        float glans = 1. - skum;
        vec3 c = kropp * (1. - fres) + himmel * fres * glans;
        c = mix(c, vec3(.74, .76, .74) * dagsljus * 1.1, skum);
        // solens glittervÃ¤g (Bygg online): skarpa blÃ¤nk dÃ¤r vÃ¥gornas normaler speglar solen; i gyllene timmen en bredare, varm solgata
        float k = max(dot(reflect(-v, nn), uSol), 0.);
        c += uSolFarg * (1. + .6 * uGyllen) * (pow(k, 900.) * 9. + pow(k, 220.) * 1.1 + pow(k, 60.) * .18 + (pow(k, 14.) * .12 + pow(k, 40.) * .3) * uGyllen) * glans;
        // kontaktlinjen mot kajvÃ¤ggen: skugga i vattnet nÃ¤rmast vÃ¤ggen och ett tunt, andande svall
        float kon = 1. - smoothstep(0., .9, kd);
        c *= 1. - .4 * kon;
        float svk = (1. - smoothstep(.02, .08 + .06 * andas, kd)) * smoothstep(.35, .7, nb2 * .6 + nb * .4);
        c = mix(c, vec3(.5, .55, .55) * dagsljus, svk * .18 * (1. - uNatt));
        // natt: mörkt vatten, speglingarna (lampor, fönster) och en svag månstrimma
        float gm = max(dot(r, uSol), 0.);
        c = mix(c, kropp * vec3(.25, .32, .48) + sp.rgb * sp.a * .9 + vec3(.6, .7, .95) * pow(gm, 220.) * .45 + skum * vec3(.06, .07, .09), uNatt);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'sjo-vatten';
  return {
    material, uniforms,
    uppdatera(t) { uniforms.uTid.value = t; },
    natt(sken) { uniforms.uNatt.value = Math.min(1, Math.max(0, sken)) * 0.9; },
    satDjup(tex, M) { uniforms.uDjup.value = tex; uniforms.uDjupM.value.copy(M); uniforms.uDjupPa.value = 1; },
  };
}

/* ================= stranden ================= */
export function byggStrand(THREE, { renderer = null, vattenMask = null, transform = null, radhus = null, vatten = null, scen = null, kamera = null, kajBatar = false } = {}) {
  const grupp = new THREE.Group(); grupp.name = 'radhus-strand';
  if (transform) { grupp.matrixAutoUpdate = false; grupp.matrix.copy(transform); grupp.matrixWorldNeedsUpdate = true; }
  const ANISO = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const TID = { value: 0 }, NATT = { value: 0 };
  const C = h => new THREE.Color(h);
  const tider = {};
  const ut = {
    grupp, tider, djup: null, hojd: () => null, bryggor: [], batar: [],
    uppdatera(t) { TID.value = t; if (lodF) lodF(); },
    natt(sken) { NATT.value = Math.min(1, Math.max(0, sken)); if (MAT.lampa) MAT.lampa.emissiveIntensity = 0.04 + NATT.value * 3.2; },
    ersattKarta, klar: null,
  };
  const MAT = {};
  // radens kaj: vattnet vet var kajväggen står (hamnvatten, kontaktlinje), och väggen får en våt, mörk rand
  // strax ovanför vattenlinjen som följer svallet. Kajväggens framsida (radhus-ute.js): z = ZK1 + 0,08, x −24 … W + 24.
  if (!transform) {
    const KX0 = -24, KX1 = W + 24, KZ = ZK1 + 0.08;
    if (vatten && vatten.uniforms && vatten.uniforms.uKaj) vatten.uniforms.uKaj.value.set(KX0, KX1, KZ, 1);
    const vg = new THREE.PlaneGeometry(KX1 - KX0, 0.6, 1, 1).translate((KX0 + KX1) / 2, VY + 0.18, KZ + 0.004);
    const vm = new THREE.ShaderMaterial({
      uniforms: { uTid: TID, uNatt: NATT }, transparent: true, depthWrite: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTid, uNatt; varying vec3 vW;
        void main(){
          float h = vW.y - (${VY.toFixed(3)});                                  // höjd över stillvattenytan
          float andas = .5 + .5 * sin(uTid * 1.1 + vW.x * .6 + vW.z * .4);
          float topp = .1 + .025 * sin(vW.x * 2.3 + 1.1) * sin(vW.x * .37) + .035 * andas;   // ojämn övre kant
          float vat = 1. - smoothstep(topp - .08, topp + .02, h);
          float alg = 1. - smoothstep(.0, .045 + .02 * andas, h);                  // grönt alg- och slembälte närmast vattnet
          vec3 c = mix(vec3(.05, .045, .035), vec3(.06, .085, .045), alg);
          gl_FragColor = vec4(c, vat * (.55 + .2 * alg) * step(-.12, h));
          #include <colorspace_fragment>
        }`,
    });
    const vband = new THREE.Mesh(vg, vm); vband.name = 'kaj-vat-rand'; vband.renderOrder = 2; vband.frustumCulled = true;
    grupp.add(vband);
  }
  let lodF = null;

  // ---- små steg: inget jobb längre än ~10 ms åt gången ----
  const ledig = () => new Promise(r => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 60 }) : setTimeout(r, 0)));
  async function kor(namn, gen) {
    const t0 = performance.now(); let it, arbete = 0, maxS = 0;
    for (;;) {
      const s = performance.now();
      do { const s1 = performance.now(); it = gen.next(); maxS = Math.max(maxS, performance.now() - s1); } while (!it.done && performance.now() - s < 9);
      arbete += performance.now() - s;
      if (it.done) break;
      await ledig();
    }
    tider[namn] = { arbete: Math.round(arbete), vagg: Math.round(performance.now() - t0), max: Math.round(maxS), start: Math.round(t0) };
    return it.value;
  }
  async function lagg(o) {   // kompilera skuggarna parallellt innan nätet syns (inget långt jobb vid första bilden)
    if (!o) return;
    o.updateMatrixWorld(true);
    if (renderer && scen && kamera && renderer.compileAsync) { try { await renderer.compileAsync(o, kamera, scen); } catch (e) { /* kompileras vid första bilden */ } }
    grupp.add(o); await ledig();
  }

  // ---- bitbyggare: sammanslagna, indexerade nät med hörnfärg (sRGB in, linjärt ut) och extra attribut ----
  const V3 = new THREE.Vector3(), NM = new THREE.Matrix3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = new THREE.Vector3(), T3 = new THREE.Vector3();
  const M = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(T3.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S3.set(sx, sy, sz));
  const UPP = new THREE.Vector3(0, 1, 0), D3 = new THREE.Vector3();
  const MAB = (a, b, r) => { D3.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = D3.length(); Q.setFromUnitVectors(UPP, D3.normalize()); return new THREE.Matrix4().compose(T3.set(a[0], a[1], a[2]), Q, S3.set(r, l, r)); };
  function bygg(extra = []) {
    const P = [], N = [], F = [], U = [], I = [], X = extra.map(() => []);
    const B2 = {
      add(g, m, farg, ex = null, { uppN = 0 } = {}) {
        const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, bas = P.length / 3;
        NM.getNormalMatrix(m);
        for (let i = 0; i < p.count; i++) {
          const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
          V3.set(lx, ly, lz).applyMatrix4(m); const wx = V3.x, wy = V3.y, wz = V3.z; P.push(wx, wy, wz);
          V3.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(NM).normalize();
          if (uppN) { V3.multiplyScalar(1 - uppN).y += uppN; V3.normalize(); }
          N.push(V3.x, V3.y, V3.z);
          const f = typeof farg === 'function' ? farg(lx, ly, lz, wx, wy, wz) : farg; F.push(f[0] ** 2.2, f[1] ** 2.2, f[2] ** 2.2);
          U.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
          for (let k = 0; k < X.length; k++) { const e = ex ? ex[k] : 0; X[k].push(typeof e === 'function' ? e(lx, ly, lz, wy) : e); }
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) I.push(bas + g.index.getX(i)); else for (let i = 0; i < p.count; i++) I.push(bas + i);
      },
      // fyrhörning a b c d (moturs sett från normalens sida) med uv
      quad(a, b, c, d, f, uv = [0, 0, 1, 0, 1, 1, 0, 1], ex = null) {
        const bas = P.length / 3; V3.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const e2 = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]); const nn = V3.clone().cross(e2).normalize();
        [a, b, c, d].forEach((q, k) => { P.push(q[0], q[1], q[2]); N.push(nn.x, nn.y, nn.z); F.push(f[0] ** 2.2, f[1] ** 2.2, f[2] ** 2.2); U.push(uv[k * 2], uv[k * 2 + 1]); X.forEach((arr, j) => arr.push(ex ? ex[j] : 0)); });
        I.push(bas, bas + 1, bas + 2, bas, bas + 2, bas + 3);
      },
      get n() { return I.length / 3; },
      geo() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(F, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        extra.forEach(([namn, n], k) => g.setAttribute(namn, new THREE.Float32BufferAttribute(X[k], n)));
        g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
        g.computeBoundingSphere(); return g;
      },
    };
    return B2;
  }
  // låda längs axlarna A = [a0, a1, a2] (enhetsvektorer), halva mått h; uv: ådringen längs den längsta axeln, en bräda ur fotot
  function lada(Bt, c, A, h, f, bord = 0, ex = null) {
    const L = h.indexOf(Math.max(...h)), uw = 0.17, u0 = (bord % 5) * 0.2 + 0.015, voff = (bord * 0.37) % 1;
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const n = A[i].map(v => v * s), ai = (i + 1) % 3, bi = (i + 2) % 3, a = A[ai], b = A[bi], ha = h[ai], hb = h[bi];
      const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sb]) => [c[0] + n[0] * h[i] + a[0] * ha * sa * s + b[0] * hb * sb, c[1] + n[1] * h[i] + a[1] * ha * sa * s + b[1] * hb * sb, c[2] + n[2] * h[i] + a[2] * ha * sa * s + b[2] * hb * sb]);
      // uv: v längs ådringen (den längsta axeln i ytans plan), u över brädan
      const vAx = ai === L ? 0 : bi === L ? 1 : (ha >= hb ? 0 : 1), len = [ha, hb][vAx] * 2, br = [ha, hb][1 - vAx] * 2;
      const uv = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([sa, sb]) => { const q = [(sa * s + 1) / 2, (sb + 1) / 2]; return [u0 + uw * q[1 - vAx] * Math.min(1, br / 0.145), voff + q[vAx] * len / 1.6]; });
      Bt.quad(P[0], P[1], P[2], P[3], f, uv, ex);
    }
  }

  // ---- material ----
  const tl = url => fetch(ROT + url).then(r => r.blob()).then(b => createImageBitmap(b)).then(bm => { const t = new THREE.Texture(bm); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; t.needsUpdate = true; return t; });
  // våt rand, alger och lav i vattenlinjen (stenar, stolpar, PH-stenar); tri: fotostenen triplanärt i världen
  function vat(m, namn, { tri = null, alg = 0.6, mork = 0.42, gung = false, triSkala = 0.42 } = {}) {
    const fore = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      if (fore) fore.call(m, s, r);
      s.uniforms.uTid = TID; if (tri) s.uniforms.tTri = { value: tri };
      s.vertexShader = 'varying vec3 vVw;\nvarying vec3 vNw;\n' + s.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 wq = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            wq = instanceMatrix * wq;
          #endif
          vVw = ( modelMatrix * wq ).xyz; vNw = normalize( mat3( modelMatrix ) * objectNormal ); }`);
      s.fragmentShader = `uniform float uTid;\nvarying vec3 vVw;\nvarying vec3 vNw;\nfloat vatF;\n${tri ? 'uniform sampler2D tTri;\n' : ''}` + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          ${tri ? `vec3 bw = pow( abs( normalize( vNw ) ), vec3( 4.0 ) ); bw /= dot( bw, vec3( 1.0 ) );
          vec3 tt = texture2D( tTri, vVw.zy * ${triSkala.toFixed(2)} ).rgb * bw.x + texture2D( tTri, vVw.xz * ${triSkala.toFixed(2)} + 0.3 ).rgb * bw.y + texture2D( tTri, vVw.xy * ${triSkala.toFixed(2)} + 0.6 ).rgb * bw.z;
          vec3 tl = pow( tt, vec3( 2.2 ) ); diffuseColor.rgb *= clamp( tl / max( 0.02, dot( pow( textureLod( tTri, vec2( 0.5 ), 10.0 ).rgb, vec3( 2.2 ) ), vec3( 0.33 ) ) ), 0.3, 1.8 );` : ''}
          float hv = vVw.y - ( ${VY.toFixed(3)} ) - 0.022 * sin( uTid * 1.05 + vVw.x * 0.8 + vVw.z * 0.6 );
          vatF = ( 1.0 - smoothstep( 0.0, 0.15 + 0.07 * sin( vVw.x * 2.1 + vVw.z * 1.7 ), hv ) ) * step( -0.6, hv );
          diffuseColor.rgb *= 1.0 - ${mork.toFixed(2)} * vatF;
          float al = 1.0 - smoothstep( 0.0, 0.085, abs( hv - 0.015 ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.06, 0.08, 0.03 ), al * ${alg.toFixed(2)} );
          diffuseColor.rgb *= 1.0 - 0.45 * ( 1.0 - smoothstep( -0.5, 0.0, hv ) );   // under ytan: mörkare
        }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix( roughnessFactor, 0.28, vatF * 0.75 );`);
      if (gung) gungV(s);
    };
    m.customProgramCacheKey = () => 'radhus-sjo-vat-' + namn;
    return m;
  }
  // båtar och bojar guppar (fas ur instansens läge); aHull: skrovsidan tar instansens färg; aLys: lanternor tänds på natten
  function gungV(s) {
    s.uniforms.uTid = TID; s.uniforms.uNatt = NATT;
    s.vertexShader = 'uniform float uTid;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
        float rl = 0.022 * sin( uTid * 0.83 + ph ) + 0.01 * sin( uTid * 1.9 + ph * 2.3 ), pt = 0.010 * sin( uTid * 0.67 + ph * 1.3 );
        float c = cos( rl ), sn = sin( rl ); transformed.yz = vec2( transformed.y * c - transformed.z * sn, transformed.y * sn + transformed.z * c );
        c = cos( pt ); sn = sin( pt ); transformed.xy = vec2( transformed.x * c - transformed.y * sn, transformed.x * sn + transformed.y * c );
        transformed.y += 0.03 * sin( uTid * 1.07 + ph * 0.7 ); }
      #endif`);
  }
  function batMat(namn, opt = {}) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0, envMapIntensity: 1, side: THREE.DoubleSide, ...opt });
    m.onBeforeCompile = s => {
      gungV(s);
      s.vertexShader = 'attribute float aHull;\nattribute float aLys;\nattribute float aTra;\nvarying float vLys;\nvarying float vHull;\nvarying float vTra;\nvarying vec3 vLok;\n' + s.vertexShader.replace('#include <color_vertex>', `
        vColor = vec3( 1.0 );
        #ifdef USE_COLOR
          vColor *= color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vColor = mix( vColor, vColor * instanceColor.rgb, clamp( aHull, 0.0, 1.0 ) );
        #endif
        vLys = aLys; vHull = aHull; vTra = aTra; vLok = position;`);
      s.fragmentShader = 'uniform float uNatt;\nvarying float vLys;\nvarying float vHull;\nvarying float vTra;\nvarying vec3 vLok;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if ( vHull > 1.5 ) {   // målat skrov: bottenfärg under vattenlinjen, mörk vattenlinjerand (2), lite smuts strax ovanför
          float y = vLok.y;
          if ( vHull < 2.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.02, 0.04 ), smoothstep( -0.012, -0.004, y ) * ( 1.0 - smoothstep( 0.062, 0.07, y ) ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.035, 0.03 ), 1.0 - smoothstep( -0.022, -0.012, y ) );
        }
        if ( vTra > 0.5 ) {
          if ( vTra < 1.5 ) {   // teak: bräder längs båten, svarta fogar, skarvar; fogarna tonas bort på avstånd (ingen moaré)
            float q = vLok.z / 0.075, pl = floor( q ), w = fract( q ), aa = fwidth( q );
            float fog = smoothstep( 0.0, 0.09, w ) * smoothstep( 1.0, 0.91, w ), sk = fract( vLok.x / 2.3 + fract( pl * 0.618 ) );
            fog *= smoothstep( 0.0, 0.004, sk );
            diffuseColor.rgb *= mix( mix( 0.32, 1.0, fog ), 0.82, smoothstep( 0.25, 0.6, aa ) ) * ( 0.9 + 0.1 * sin( pl * 12.9898 ) );
          } else {               // trä: ådring längs virket
            float g = sin( vLok.y * 150.0 + sin( vLok.x * 2.3 ) * 3.0 + vLok.z * 37.0 ) * sin( vLok.x * 9.0 + vLok.y * 20.0 );
            diffuseColor.rgb *= 0.93 + 0.07 * g;
          }
        }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vLys * ( 0.3 + uNatt * 6.0 );`);
    };
    m.customProgramCacheKey = () => 'radhus-sjo-bat-' + namn;
    return m;
  }
  // växter: dubbelsidiga, vinden i vertexskuggaren (aVaj = hur mycket vinden tar)
  function vaxtMat(namn) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    m.onBeforeCompile = s => {
      s.uniforms.uTid = TID;
      s.vertexShader = 'uniform float uTid;\nattribute float aVaj;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float f = position.x * 0.37 + position.z * 0.29;
          transformed.xz += aVaj * ( vec2( 0.55, 0.25 ) * ( 0.6 + 0.4 * sin( uTid * 0.9 + f * 0.3 ) ) + 0.35 * vec2( sin( uTid * 1.7 + f ), cos( uTid * 1.4 + f * 1.3 ) ) ); }`);
    };
    m.customProgramCacheKey = () => 'radhus-sjo-vaxt-' + namn;
    return m;
  }

  // ---- kartans placering (som radhus-miljo bakgrund) ----
  function kartPlats(modell) {
    const RH = radhus || modell.radhus, m = (RH && RH.meterPerBp) || modell.meterPerEnhet || modell.meterPerBp || 1;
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
  const iUte = (x, z, m = 0) => x > -26 - m && x < W + 26 + m && z > ZG0 - 24 - m && z < ZK1 + 2 + m;
  const framfor = (x, z) => x > -30 && x < W + 30 && z > ZK1 - 1.5 && z < ZK1 + 80;
  const avMitt = (x, z) => Math.hypot(x - MITT[0], z - MITT[1]);

  async function bitmapData(blobEllerBild, sx, sy, sw, sh, rw, rh) {
    const bm0 = blobEllerBild instanceof Blob ? await createImageBitmap(blobEllerBild, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) : blobEllerBild;
    const bm = await createImageBitmap(bm0, sx, sy, sw, sh, { resizeWidth: rw, resizeHeight: rh, resizeQuality: 'medium', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    await ledig();
    const c = document.createElement('canvas'); c.width = rw; c.height = rh;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0);
    await ledig();
    const d = x.getImageData(0, 0, rw, rh).data;
    bm.close && bm.close();
    return d;
  }

  /* ---------- allt byggs här, i ordning ---------- */
  async function allt() {
    await ledig();
    const KARTA = ROT + 'foto/';
    const ver = '?v=' + Math.floor(Date.now() / 3.6e6);   // samma cachenyckel som radhus-miljo
    const maskKalla = vattenMask && typeof vattenMask !== 'string' ? Promise.resolve(vattenMask) : fetch(vattenMask || KARTA + 'karta-vatten.png' + ver).then(r => r.blob());
    const [modell, maskB, basB] = await Promise.all([fetch(KARTA + 'karta-modell.json' + ver).then(r => r.json()), maskKalla, fetch(KARTA + 'karta-bas.jpg' + ver).then(r => r.blob())]);
    // texturer och modeller laddas medan rutnätet räknas
    const texP = Promise.all(['tex/brygga-diff.webp', 'tex/brygga-nor.webp', 'tex/granit-diff.webp'].map(tl)).catch(e => { console.warn('radhus-sjo: texturer', e); return [null, null, null]; });
    const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
    const glb = id => L.loadAsync(ROT + '3d/ph/ph-' + id + '.glb').catch(e => { console.warn('radhus-sjo: ' + id, e); return null; });
    const glbP = Promise.all(['rock_07', 'rock_09', 'stone_01', 'ocean_buoy', 'lateral_sea_marker'].map(glb));
    const ekaP = L.loadAsync(ROT + '3d/fab-eka.glb').catch(e => { console.warn('radhus-sjo: fab-eka', e); return null; });

    const PL = kartPlats(modell);
    if (!PL) { console.warn('radhus-sjo: kartan saknar radens plats'); return; }
    const t0 = performance.now();

    // --- kartans bilder, bara rutan kring raden (beskuren och läst i små steg) ---
    const hörn = [[X0, Z0], [X0 + SG, Z0], [X0, Z0 + SG], [X0 + SG, Z0 + SG]].map(([x, z]) => PL.karta(x, z));
    const cx0 = Math.max(0, Math.floor(Math.min(...hörn.map(p => p[0])) - 12)), cy0 = Math.max(0, Math.floor(Math.min(...hörn.map(p => p[1])) - 12));
    const cx1 = Math.min(modell.b, Math.ceil(Math.max(...hörn.map(p => p[0])) + 12)), cy1 = Math.min(modell.h, Math.ceil(Math.max(...hörn.map(p => p[1])) + 12));
    const cw = cx1 - cx0, ch = cy1 - cy0;
    const maskBm = maskB instanceof Blob ? await createImageBitmap(maskB, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) : maskB;
    const vw = maskBm.width, vh = maskBm.height, ms = vw / modell.b;
    const mx0 = Math.floor(cx0 * ms), my0 = Math.floor(cy0 * ms), mw = Math.min(vw - mx0, Math.ceil(cw * ms) + 2), mh = Math.min(vh - my0, Math.ceil(ch * ms) + 2);
    const maskD = await bitmapData(maskBm, mx0, my0, mw, mh, mw, mh);
    const basBm = await createImageBitmap(basB);
    const bs = basBm.width / modell.b;
    const basD = await bitmapData(basBm, Math.floor(cx0 * bs), Math.floor(cy0 * bs), Math.floor(cw * bs), Math.floor(ch * bs), cw, ch);
    basBm.close && basBm.close();
    // radhus-miljos vattentest (samma avrundning): utanför kartan är det vatten
    // (maskbilden har en 2 px ram av "land" runt kanten: den gav en spikrak sandremsa med stenar tvärs över fjärden; kanten läses därför som raden innanför)
    const vattenPx = (px, py) => { const i = Math.min(vw - 3, Math.max(2, Math.round(px / modell.b * (vw - 1)))), j = Math.min(vh - 3, Math.max(2, Math.round(py / modell.h * (vh - 1)))); const a = i - mx0, b2 = j - my0; if (a < 0 || b2 < 0 || a >= mw || b2 >= mh) return true; return maskD[(b2 * mw + a) * 4] > 127; };
    const basRgb = (x, z) => { const [px, py] = PL.karta(x, z), a = Math.floor(px - cx0), b2 = Math.floor(py - cy0); if (a < 1 || b2 < 1 || a >= cw - 1 || b2 >= ch - 1) return [0, 0, 0]; let r = 0, g = 0, b = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const k = ((b2 + dj) * cw + a + di) * 4; r += basD[k]; g += basD[k + 1]; b += basD[k + 2]; } return [r / 9, g / 9, b / 9]; };
    const gron = (x, z) => { const [r, g, b] = basRgb(x, z); return g - Math.max(r, b) > 6 && g > 40; };
    ut.basRgb = basRgb;
    // gatunätet (foto/karta-vagar.json, samma som radhus-miljo): körbana + trottoar som mask, så att sanden slutar
    // vid kantstenen och aldrig rinner ut över asfalten eller trottoaren
    let vagMask = () => false;
    try {
      const VG = await fetch(KARTA + 'karta-vagar.json' + ver).then(r => r.ok ? r.json() : null).catch(() => null);
      if (VG && VG.vagar) {
        const c = document.createElement('canvas'); c.width = modell.b; c.height = modell.h;
        const x = c.getContext('2d', { willReadFrequently: true }); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round';
        for (const v of VG.vagar) { x.lineWidth = (v.b + 2 * 2.5 + 0.8) / PL.m; x.beginPath(); for (let k = 0; k + 1 < v.p.length; k += 2) (k ? x.lineTo : x.moveTo).call(x, v.p[k], v.p[k + 1]); x.stroke(); }
        for (const y of VG.ytor || []) { x.beginPath(); for (let k = 0; k + 1 < y.length; k += 2) (k ? x.lineTo : x.moveTo).call(x, y[k], y[k + 1]); x.closePath(); x.fill('evenodd'); x.lineWidth = 2.4 * 2 / PL.m; x.stroke(); }
        const D = x.getImageData(0, 0, c.width, c.height).data;
        vagMask = (wx, wz) => { const [px, py] = PL.karta(wx, wz), i = Math.round(px), j = Math.round(py); if (i < 0 || j < 0 || i >= modell.b || j >= modell.h) return false; return D[(j * modell.b + i) * 4] > 127; };
      }
    } catch (e) { console.warn('radhus-sjo: karta-vagar', e); }
    await ledig();

    // --- kartans mark (exakt som radhus-miljo): hörn på land på MARK_Y, i vattnet VY − 0,35; rutor utan land saknas ---
    const steg = Math.max(2, Math.round(6 / PL.m)), NX = Math.floor(modell.b / steg) + 1, NY = Math.floor(modell.h / steg) + 1;
    const gi0 = Math.max(0, Math.floor(cx0 / steg) - 1), gj0 = Math.max(0, Math.floor(cy0 / steg) - 1), gi1 = Math.min(NX - 1, Math.ceil(cx1 / steg) + 1), gj1 = Math.min(NY - 1, Math.ceil(cy1 / steg) + 1);
    const GW = gi1 - gi0 + 1, GH = gj1 - gj0 + 1, gLand = new Uint8Array(GW * GH), gFram = new Uint8Array(GW * GH);
    await kor('mark', (function* () {
      for (let j = gj0; j <= gj1; j++) {
        for (let i = gi0; i <= gi1; i++) {
          const px = Math.min(i * steg, modell.b), py = Math.min(j * steg, modell.h), k = (j - gj0) * GW + (i - gi0);
          const kant = i === 0 || j === 0 || i === NX - 1 || j === NY - 1;
          gLand[k] = !kant && !vattenPx(px, py) ? 1 : 0;
          const [x, z] = PL.lok(px, py); gFram[k] = framfor(x, z) ? 1 : 0;
        }
        if (!(j & 7)) yield;
      }
    })());
    const markH = (x, z) => {
      if (iUte(x, z) && z < ZK1) return KAJ;   // radens egen kaj (radhus-ute)
      const [px, py] = PL.karta(x, z), fi = px / steg, fj = py / steg, i = Math.floor(fi), j = Math.floor(fj);
      if (i < gi0 || j < gj0 || i >= gi1 || j >= gj1) return null;
      const k = (j - gj0) * GW + (i - gi0), a = gLand[k], b2 = gLand[k + 1], c = gLand[k + GW], d = gLand[k + GW + 1];
      if (!(a | b2 | c | d) || gFram[k] | gFram[k + 1] | gFram[k + GW] | gFram[k + GW + 1]) return null;
      const h = q => (q ? MARK_Y : VY - 0.35), fx = fi - i, fy = fj - j;
      return fx + fy <= 1 ? h(a) + (h(b2) - h(a)) * fx + (h(c) - h(a)) * fy : h(d) + (h(c) - h(d)) * (1 - fx) + (h(b2) - h(d)) * (1 - fy);
    };
    ut.hojd = markH;
    // (sjö) kajhörnens strand: kajändens x och riktning utåt; vattenlinjens z längs stranden (u = meter ut från kajens ände)
    const XH = [[-24, -1], [W + 24, 1]];
    // vattenlinjen: tätt intill kajväggen, en liten mjuk udde vid kajens ände och sedan en vik tillbaka till den naturliga
    // strandlinjen (zNat, läses ur djupet efter 'jamn-falt' – innan dess antas den ligga vid kajens framkant)
    const zNat = [ZK1, ZK1];
    const hornZw = (u, e) => u < 0 ? ZK1 + 0.1 + 1.1 * mjuk(-5, 0, u) : ZK1 + 1.2 + (zNat[e] - ZK1 - 1.2) * mjuk(1.5, 17, u) + 0.35 * Math.sin(u * 0.5) * mjuk(2, 8, u) * (1 - mjuk(12, 18, u));
    const hornH = (x, z) => {
      for (let e = 0; e < 2; e++) {
        const [xe, sgn] = XH[e], u = (x - xe) * sgn;
        if (u < -14 || u > 26 || z < ZK1 - 7 || z > ZK1 + 16) continue;
        const s = hornZw(u, e) - z;   // + inåt land från vattenlinjen
        let h = s > 0 ? Math.min(MARK_Y, VY + 0.12 * s + 0.012 * s * s) : Math.max(VY - 4, VY + 0.18 * s + 0.32 * Math.min(0, s + 2.5));   // brant utanför 2,5 m: djupt igen nära stranden
        const g = markH(x, z); if (g !== null && g + 0.035 > h) h = g + 0.035;
        return { h, u, s };
      }
      return null;
    };

    // --- djupet på 1,17 m-rutnätet. Kartans mark (H) och vattenmasken (1 bp = 0,77 m) läses per ruta; avstånden till
    //     närmaste land och närmaste vatten (vektorspridning) ger en mjuk strandyta Y = max(H, strandlutning) som fyller
    //     markens 6 m-trappsteg där masken säger land. Grönt land = naturlig strand (grund hylla), annars kaj (brant). ---
    const NN = NG * NG, H = new Float32Array(NN), Y = new Float32Array(NN), landM = new Uint8Array(NN), land = new Uint8Array(NN), djup = new Float32Array(NN);
    const sx = new Int16Array(NN).fill(-1), sz = new Int16Array(NN).fill(-1), dd = new Float32Array(NN).fill(1e9);     // till land
    const wx = new Int16Array(NN).fill(-1), wz = new Int16Array(NN).fill(-1), dw = new Float32Array(NN).fill(1e9);     // till vatten
    const cellX = i => X0 + (i + 0.5) * CS, cellZ = j => Z0 + (j + 0.5) * CS;
    await kor('djup-hojd', (function* () {
      for (let j = 0; j < NG; j++) {
        for (let i = 0; i < NG; i++) {
          const k = j * NG + i, x = cellX(i), z = cellZ(j), h = markH(x, z); H[k] = h === null ? NaN : h;
          const [px, py] = PL.karta(x, z);
          landM[k] = (iUte(x, z) && z < ZK1) || (h !== null && h > VY) || !vattenPx(px, py) ? 1 : 0;
          if (landM[k]) { sx[k] = i; sz[k] = j; dd[k] = 0; } else { wx[k] = i; wz[k] = j; dw[k] = 0; }
        }
        if (!(j & 7)) yield;
      }
    })());
    function* sprid(ax, az, a2) {
      const prov = (k, i, j, n) => { if (ax[n] < 0) return; const qx = ax[n] - i, qz = az[n] - j, d2 = qx * qx + qz * qz; if (d2 < a2[k]) { a2[k] = d2; ax[k] = ax[n]; az[k] = az[n]; } };
      for (let j = 0; j < NG; j++) {
        for (let i = 0; i < NG; i++) { const k = j * NG + i; if (i > 0) prov(k, i, j, k - 1); if (j > 0) { prov(k, i, j, k - NG); if (i > 0) prov(k, i, j, k - NG - 1); if (i < NG - 1) prov(k, i, j, k - NG + 1); } }
        for (let i = NG - 2; i >= 0; i--) prov(j * NG + i, i, j, j * NG + i + 1);
        if (!(j & 15)) yield;
      }
      for (let j = NG - 1; j >= 0; j--) {
        for (let i = NG - 1; i >= 0; i--) { const k = j * NG + i; if (i < NG - 1) prov(k, i, j, k + 1); if (j < NG - 1) { prov(k, i, j, k + NG); if (i < NG - 1) prov(k, i, j, k + NG + 1); if (i > 0) prov(k, i, j, k + NG - 1); } }
        for (let i = 1; i < NG; i++) prov(j * NG + i, i, j, j * NG + i - 1);
        if (!(j & 15)) yield;
      }
    }
    await kor('djup-avstand', sprid(sx, sz, dd));
    await kor('djup-avstand-vatten', sprid(wx, wz, dw));
    const natCache = new Map();
    const natSite = k => { if (sx[k] < 0) return false; const s = sz[k] * NG + sx[k]; let v = natCache.get(s); if (v === undefined) { v = gron(cellX(sx[k]), cellZ(sz[k])); natCache.set(s, v); } return v; };
    const avstStrand = k => (landM[k] ? Math.sqrt(dw[k]) * CS : -Math.sqrt(dd[k]) * CS);   // + inåt land, − ut i vattnet
    const tex = new Uint8Array(NN * 4);
    await kor('djup-karta', (function* () {
      for (let j = 0; j < NG; j++) {
        for (let i = 0; i < NG; i++) {
          const k = j * NG + i, s = avstStrand(k);
          // strandytan: 15 % lutning från maskens strandlinje upp till kartans marknivå, aldrig under kartans mark
          const hs = Math.min(MARK_Y, Math.max(VY - 0.7, VY + 0.15 * (s - 0.55)));
          Y[k] = Number.isNaN(H[k]) ? hs : Math.max(H[k], hs);
          let dj;
          if (Y[k] > VY) { dj = VY - Y[k]; land[k] = 1; }
          else {
            // (längre ut ett jämnt sluttande djup: grund hylla vid naturliga stränder, brant vid kajer, djupt framför radens kaj)
            const x = cellX(i), z = cellZ(j), d = Math.sqrt(dd[k]) * CS;
            const ramp = framfor(x, z) || iUte(x, z, 4) ? 2.4 + 0.05 * d : natSite(k) ? Math.min(5, 0.1 * Math.max(0, d - 1.5)) : Math.min(6, 0.6 * Math.max(0, d - 1.5));
            dj = Math.max(VY - Y[k], ramp);
          }
          djup[k] = dj;
          tex[k * 4] = Math.max(0, Math.min(255, Math.round((dj + 1) / 7 * 255))); tex[k * 4 + 3] = 255;
        }
        if (!(j & 15)) yield;
      }
    })());
    // --- jämn strandlinje: kartans 6 m-rutor och maskens pixlar ger trappsteg i vattenbrynet. Avståndet till land
    //     (Y > VY) jämnas ut (gauss, σ ≈ 2,3 m) och flyttas 1,1 m utåt, så att nivåkurvan G = 0 ligger utanför alla
    //     trappsteg. Mellan kurvan och kartans land fylls stranden ut (Y lyfts längs en jämn lutning) och djupet följer
    //     kurvan; strandremsan byggs sedan längs kurvan (se 'remsa'). ---
    const G = new Float32Array(NN), utes = new Uint8Array(NN);
    {
      const ax = new Int16Array(NN).fill(-1), az = new Int16Array(NN).fill(-1), a2 = new Float32Array(NN).fill(1e9);
      const bx = new Int16Array(NN).fill(-1), bz = new Int16Array(NN).fill(-1), b2 = new Float32Array(NN).fill(1e9);
      for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const k = j * NG + i; if (land[k]) { ax[k] = i; az[k] = j; a2[k] = 0; } else { bx[k] = i; bz[k] = j; b2[k] = 0; } }
      await kor('jamn-avstand', sprid(ax, az, a2));
      await kor('jamn-avstand2', sprid(bx, bz, b2));
      const sd = new Float32Array(NN), tmp = new Float32Array(NN), RK = 5, KW = [];
      for (let q = -RK; q <= RK; q++) KW.push(Math.exp(-q * q / (2 * 2.0 * 2.0)));
      const ks = KW.reduce((a, b) => a + b, 0); for (let q = 0; q < KW.length; q++) KW[q] /= ks;
      await kor('jamn-falt', (function* () {
        for (let k = 0; k < NN; k++) sd[k] = Math.max(-14, Math.min(14, land[k] ? Math.sqrt(b2[k]) * CS : -Math.sqrt(a2[k]) * CS));
        yield;
        for (let j = 0; j < NG; j++) { for (let i = 0; i < NG; i++) { let v = 0; for (let q = -RK; q <= RK; q++) v += sd[j * NG + Math.min(NG - 1, Math.max(0, i + q))] * KW[q + RK]; tmp[j * NG + i] = v; } if (!(j & 31)) yield; }
        for (let j = 0; j < NG; j++) { for (let i = 0; i < NG; i++) { let v = 0; for (let q = -RK; q <= RK; q++) v += tmp[Math.min(NG - 1, Math.max(0, j + q)) * NG + i] * KW[q + RK]; G[j * NG + i] = v + 1.1; } if (!(j & 31)) yield; }
        let fyllda = 0;
        for (let j = 0; j < NG; j++) {
          for (let i = 0; i < NG; i++) {
            const k = j * NG + i, x = cellX(i), z = cellZ(j);
            if (framfor(x, z) || iUte(x, z, 3)) { utes[k] = 1; continue; }
            const g = G[k]; if (g < -6 || g > 12) continue;
            const lut = natSite(k) ? 0.12 : 0.35, pr = Math.min(MARK_Y, VY - 0.02 + lut * g);
            if (pr > Y[k]) { if (!land[k] && pr > VY) fyllda++; Y[k] = pr; }
            const dj = Y[k] > VY ? VY - Y[k] : Math.min(djup[k], VY - pr);
            land[k] = Y[k] > VY ? 1 : 0; djup[k] = dj;
            tex[k * 4] = Math.max(0, Math.min(255, Math.round((dj + 1) / 7 * 255)));
          }
          if (!(j & 15)) yield;
        }
        tider.fyllda = fyllda;
      })());
    }
    // --- (sjö) radens kajhörn: kajen slutar i en egen, liten sandstrand som går runt hörnet (väster och öster). Vattenlinjen
    //     är en mjuk kurva: tätt intill kajväggen vid hörnet, sedan ut i en svag udde och vidare längs stranden. Stranden
    //     ligger alltid över kartans mark (inga trappsteg eller raka snitt syns), djupet följer stranden (vattenbryn och
    //     skum i kurvan), och strandremsan tar vid först där stranden tonar ut. ---
    await kor('kajhorn', (function* () {
      // den naturliga strandlinjen 20 m bort från kajens ände (första land från vattnet in mot land)
      for (let e = 0; e < 2; e++) {
        const [xe, sgn] = XH[e], x = xe + sgn * 20, i = Math.max(0, Math.min(NG - 1, Math.floor((x - X0) / CS)));
        for (let z = ZK1 + 14; z > ZK1 - 12; z -= 0.5) { const j = Math.max(0, Math.min(NG - 1, Math.floor((z - Z0) / CS))); if (land[j * NG + i]) { zNat[e] = Math.max(ZK1 - 6, Math.min(ZK1 + 3, z)); break; } }
      }
      tider.kajhornZ = zNat.map(z => +(z - ZK1).toFixed(1));
      for (let j = 0; j < NG; j++) {
        for (let i = 0; i < NG; i++) {
          const x = cellX(i), z = cellZ(j), hh = hornH(x, z); if (!hh) continue;
          const k = j * NG + i;
          if (hh.u < 17) utes[k] = 1;
          // mjuk övergång till djupet runt omkring (inga rutor): aldrig djupare än förut, vikten tonar mot kanterna
          const w = mjuk(-14, -4, hh.u) * (1 - mjuk(17, 26, hh.u)) * mjuk(-7, -5.5, z - ZK1) * (1 - mjuk(12, 16, z - ZK1));
          const ny = VY - hh.h, dj = djup[k] + (Math.min(djup[k], ny) - djup[k]) * w;
          if (Math.abs(dj - djup[k]) < 1e-4) continue;
          Y[k] = VY - dj; land[k] = dj < 0 ? 1 : 0; djup[k] = dj;
          tex[k * 4] = Math.max(0, Math.min(255, Math.round((dj + 1) / 7 * 255)));
        }
        if (!(j & 31)) yield;
      }
    })());
    // --- (sjö) inga små holmar vid bryggorna: kartans vattenmask har små landfläckar (stenar, skär) som blev sandholmar
    //     med skumring halvvägs under en brygga. Små landområden (< 550 m²) inom 4 m från en brygga sänks till vatten,
    //     med en mjuk djupövergång runt om (ingen strandremsa, inget skum). ---
    await kor('holmar', (function* () {
      const seg = (modell.bryggLinjer || []).map(([a0, b0, a1, b1, br]) => { const [x0, z0] = PL.lok(a0, b0), [x1, z1] = PL.lok(a1, b1), bw = br * PL.m; return [x0, z0, x1, z1, (bw > 4 ? 3.0 : Math.min(2.4, Math.max(1.8, bw))) / 2]; });
      const bAv = (x, z) => { let m = 1e9; for (const [x0, z0, x1, z1, hb] of seg) { const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L2)); m = Math.min(m, Math.hypot(x0 + dx * t - x, z0 + dz * t - z) - hb); } return m; };
      const komp = new Int32Array(NN).fill(-1), ko = new Int32Array(NN); let nk = 0, sankta = 0;
      for (let s0 = 0; s0 < NN; s0++) {
        if (!land[s0] || komp[s0] >= 0) continue;
        let h = 0, t = 0, kant = false; ko[t++] = s0; komp[s0] = nk;
        while (h < t) { const k = ko[h++], i = k % NG, j = (k - i) / NG; if (i === 0 || j === 0 || i === NG - 1 || j === NG - 1) kant = true;
          for (const n of [i > 0 ? k - 1 : -1, i < NG - 1 ? k + 1 : -1, j > 0 ? k - NG : -1, j < NG - 1 ? k + NG : -1]) if (n >= 0 && land[n] && komp[n] < 0) { komp[n] = nk; ko[t++] = n; } }
        nk++;
        if (kant || t * CS * CS > 550 || !seg.length) continue;
        let nara = false; for (let q = 0; q < t && !nara; q++) { const k = ko[q], i = k % NG; if (bAv(cellX(i), cellZ((k - i) / NG)) < 4) nara = true; }
        if (!nara) continue;
        // sänk holmen: djupet i ytterkanten följer omgivningen, inåt minst 3 m; G hålls under noll (ingen remsa)
        let i0 = NG, i1 = 0, j0 = NG, j1 = 0; for (let q = 0; q < t; q++) { const k = ko[q], i = k % NG, j = (k - i) / NG; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
        const r = Math.ceil(10 / CS); i0 = Math.max(0, i0 - r); i1 = Math.min(NG - 1, i1 + r); j0 = Math.max(0, j0 - r); j1 = Math.min(NG - 1, j1 + r);
        const id = nk - 1;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const k = j * NG + i; if (land[k] && komp[k] !== id) continue;
          let d = 1e9; if (komp[k] === id) d = 0; else for (let q = 0; q < t; q++) { const kk = ko[q], ii = kk % NG; d = Math.min(d, Math.hypot(ii - i, (kk - ii) / NG - j) * CS); }
          if (d > 10) continue;
          const w = 1 - mjuk(2, 10, d), dj = Math.max(djup[k], 3 * w + Math.max(0, djup[k]) * (1 - w));
          Y[k] = VY - dj; land[k] = 0; djup[k] = dj; G[k] = Math.min(G[k], -3 - d);
          tex[k * 4] = Math.max(0, Math.min(255, Math.round((dj + 1) / 7 * 255)));
        }
        sankta++; yield;
      }
      tider.holmarSankta = sankta;
    })());
    const djupTex = new THREE.DataTexture(tex, NG, NG, THREE.RGBAFormat);
    djupTex.magFilter = THREE.LinearFilter; djupTex.minFilter = THREE.LinearFilter; djupTex.needsUpdate = true;
    // världen → uv (med transform: världen → radens ram först)
    const Mr = new THREE.Matrix3().set(1 / SG, 0, -X0 / SG, 0, 1 / SG, -Z0 / SG, 0, 0, 1);
    if (transform) { const inv = transform.clone().invert(), e = inv.elements; Mr.multiply(new THREE.Matrix3().set(e[0], e[8], e[12], e[2], e[10], e[14], 0, 0, 1)); }
    ut.djup = { tex: djupTex, M: Mr };
    if (vatten && vatten.satDjup) vatten.satDjup(djupTex, Mr);
    const djupVid = (x, z) => { const fi = (x - X0) / CS - 0.5, fj = (z - Z0) / CS - 0.5, i = Math.floor(fi), j = Math.floor(fj); if (i < 0 || j < 0 || i >= NG - 1 || j >= NG - 1) return 6; const fx = fi - i, fy = fj - j, k = j * NG + i; return (djup[k] * (1 - fx) + djup[k + 1] * fx) * (1 - fy) + (djup[k + NG] * (1 - fx) + djup[k + NG + 1] * fx) * fy; };
    const landVid = (x, z) => djupVid(x, z) < 0;
    const ytaH = (x, z) => { const fi = (x - X0) / CS - 0.5, fj = (z - Z0) / CS - 0.5, i = Math.floor(fi), j = Math.floor(fj); if (i < 0 || j < 0 || i >= NG - 1 || j >= NG - 1) return VY - 3; const fx = fi - i, fy = fj - j, k = j * NG + i; return (Y[k] * (1 - fx) + Y[k + 1] * fx) * (1 - fy) + (Y[k + NG] * (1 - fx) + Y[k + NG + 1] * fx) * fy; };
    ut.yta = ytaH;
    // hinderskum (g-kanalen): stämplas kring stolpar och stenar i vattenlinjen
    const stampla = (x, z, rr, v = 1) => {
      const R = rr + 1.3, i0 = Math.max(0, Math.floor((x - R - X0) / CS)), i1 = Math.min(NG - 1, Math.ceil((x + R - X0) / CS)), j0 = Math.max(0, Math.floor((z - R - Z0) / CS)), j1 = Math.min(NG - 1, Math.ceil((z + R - Z0) / CS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(cellX(i) - x, cellZ(j) - z), q = (1 - mjuk(rr * 0.6, R, d)) * v * 255, k = j * NG + i; if (q > tex[k * 4 + 1]) tex[k * 4 + 1] = q; }
    };

    // --- strandlinjen: punkter i vattenbrynet med normal ut mot vattnet, naturlig/kaj, vik (andel land runt om) ---
    const strand = [];
    await kor('strandlinje', (function* () {
      for (let j = 1; j < NG - 1; j++) {
        for (let i = 1; i < NG - 1; i++) {
          const k = j * NG + i; if (!land[k]) continue;
          if (land[k - 1] && land[k + 1] && land[k - NG] && land[k + NG]) continue;
          const x = cellX(i), z = cellZ(j);
          if (avMitt(x, z) > RADIE || iUte(x, z, 6) || framfor(x, z)) continue;
          let gx = djup[k + 1] - djup[k - 1], gz = djup[k + NG] - djup[k - NG]; const gl = Math.hypot(gx, gz); if (gl < 1e-4) continue; gx /= gl; gz /= gl;
          const sh = Math.min(CS, -djup[k] / (gl / (2 * CS))), px = x + gx * sh, pz = z + gz * sh;
          const nat = gron(px - gx * 4, pz - gz * 4);
          let l = 0; for (let a = 0; a < 16; a++) { const v = a * 0.3927; if (landVid(px + Math.cos(v) * 16, pz + Math.sin(v) * 16)) l++; if (landVid(px + Math.cos(v) * 28, pz + Math.sin(v) * 28)) l++; }
          strand.push({ x: px, z: pz, nx: gx, nz: gz, nat, vik: l / 32 });
        }
        if (!(j & 7)) yield;
      }
    })());
    tider.strandpunkter = strand.length;

    // --- bryggorna ur kartan (bryggLinjer [x0, y0, x1, y1, bredd]) inom radien ---
    const BRY = [];
    (modell.bryggLinjer || []).forEach(([a0, b0, a1, b1, br]) => {
      const [x0, z0] = PL.lok(a0, b0), [x1, z1] = PL.lok(a1, b1), Lg = Math.hypot(x1 - x0, z1 - z0);
      const dmin = (() => { let m = 1e9; for (let t = 0; t <= 1; t += 0.05) m = Math.min(m, avMitt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)); return m; })();
      if (dmin > RADIE_B || Lg < 3) return;   // (alla kartans bryggor ersätts, även de bortom radien: inga släta lådor kvar)
      const ux = (x1 - x0) / Lg, uz = (z1 - z0) / Lg, bw = br * PL.m, Wd = bw > 4 ? 3.0 : Math.min(2.4, Math.max(1.8, bw));
      BRY.push({ x0, z0, x1, z1, ux, uz, px: -uz, pz: ux, L: Lg, Wd, hb: Wd / 2, huvud: bw > 4 });
    });
    // fingrarna korsar huvudbryggan på kartan: dela dem så att varje del slutar rent mot huvudbryggans kant (T-skarv)
    for (const h of BRY.filter(b => b.huvud)) {
      for (let k = BRY.length - 1; k >= 0; k--) {
        const f = BRY[k]; if (f.huvud) continue;
        const den = f.ux * h.uz - f.uz * h.ux; if (Math.abs(den) < 0.3) continue;
        const dx = h.x0 - f.x0, dz = h.z0 - f.z0, t = (dx * h.uz - dz * h.ux) / den, th = (dx * f.uz - dz * f.ux) / den;
        if (th < -h.hb || th > h.L + h.hb || t < -h.hb - 1 || t > f.L + h.hb + 1) continue;
        const dt = h.hb / Math.abs(den) + 0.02, del = [];
        if (t - dt > 3) del.push([0, t - dt]);
        if (f.L - (t + dt) > 3) del.push([t + dt, f.L]);
        BRY.splice(k, 1, ...del.map(([a, b]) => ({ ...f, x0: f.x0 + f.ux * a, z0: f.z0 + f.uz * a, x1: f.x0 + f.ux * b, z1: f.z0 + f.uz * b, L: b - a, skarv: true })));
      }
    }
    ut.bryggor = BRY;
    const bryAv = (x, z) => { let m = 1e9, bb = null, tt = 0; for (const b of BRY) { const t = Math.max(0, Math.min(b.L, (x - b.x0) * b.ux + (z - b.z0) * b.uz)), d = Math.hypot(b.x0 + b.ux * t - x, b.z0 + b.uz * t - z) - b.hb; if (d < m) { m = d; bb = b; tt = t; } } return { d: m, b: bb, t: tt }; };

    // --- båtarna ur kartan (batar [x, y, vinkel, längd]) inom radien, förtöjda med fören mot bryggan ---
    const BAT = [];
    { const r = fro(91);
      // kajplatser: var 4,2 m på båda sidor av varje brygga; båten ligger vinkelrätt med fören mot bryggan
      const avOvrig = (x, z, o) => { let m = 1e9; for (const b of BRY) { if (b === o) continue; const t = Math.max(0, Math.min(b.L, (x - b.x0) * b.ux + (z - b.z0) * b.uz)); m = Math.min(m, Math.hypot(b.x0 + b.ux * t - x, b.z0 + b.uz * t - z) - b.hb); } return m; };
      const platser = [];
      for (const o of BRY) for (let t = 3.2; t <= o.L - 2.2; t += 4.2) for (const sd of [-1, 1]) platser.push({ o, t, sd, x: o.x0 + o.ux * t + o.px * sd * o.hb, z: o.z0 + o.uz * t + o.pz * sd * o.hb, ledig: true });
      const passar = (pl, Lb) => {
        const { o, sd } = pl, bh = Lb * 0.17 + 0.35;
        for (const k of [0.05, 0.35, 0.65, 1.0]) { const d = 0.55 + k * Lb, x = pl.x + o.px * sd * d, z = pl.z + o.pz * sd * d; if (avOvrig(x, z, o) < bh + 0.6 || landVid(x, z) || djupVid(x, z) < 0.7 || avMitt(x, z) > RADIE_B) return false; }
        return true;
      };
      (modell.batar || []).forEach(([px, py, vinkel, len], i) => {
        let [x, z] = PL.lok(px, py);
        if (avMitt(x, z) > RADIE_B || iUte(x, z, -4)) return;
        if (!kajBatar && framfor(x, z) && z < ZK1 + 25) return;   // radens egen kaj: inte här (se kajBatar)
        if (landVid(x, z)) return;
        const typ = r() < 0.42 ? 1 : r() < 0.8 ? 0 : 2;                  // 0 motorbåt, 1 segelbåt, 2 öppen snipa
        const Lb0 = len * PL.m * 2.2 * 0.86 * (typ === 2 ? 0.7 : 1), Lb = Math.min(Lb0, 10.5);
        let bast = null, bd = 22;
        for (const pl of platser) { if (!pl.ledig) continue; const d = Math.hypot(pl.x - x, pl.z - z); if (d < bd && passar(pl, Lb)) { bd = d; bast = pl; } }
        if (bast) {
          bast.ledig = false;
          const { o, sd } = bast, hx = -o.px * sd, hz = -o.pz * sd, c = 0.55 + Lb / 2;
          BAT.push({ x: bast.x - hx * c, z: bast.z - hz * c, rot: Math.atan2(-hz, hx) + (r() - 0.5) * 0.03, L: Lb, typ, i, bry: o, kx: bast.x, kz: bast.z });
        } else if (bryAv(x, z).d > 30) BAT.push({ x, z, rot: -vinkel * Math.PI / 180 - PL.vrid, L: Lb0, typ, i, bry: null });   // för ankare ute på fjärden
      });
      // inga båtar i varandra
      for (let a = BAT.length - 1; a >= 0; a--) for (let b2 = 0; b2 < a; b2++) { const A = BAT[a], Bq = BAT[b2]; if (Math.hypot(A.x - Bq.x, A.z - Bq.z) < Math.max(A.L, Bq.L) * 0.36 + 0.4) { BAT.splice(a, 1); break; } }
    }
    ut.batar = BAT;
    const batAv = (x, z) => { let m = 1e9; for (const b of BAT) m = Math.min(m, Math.hypot(b.x - x, b.z - z) - b.L * 0.5); return m; };
    const ledigtVatten = (x, z, marg) => bryAv(x, z).d > marg && batAv(x, z) > marg;

    const [tTra, tTraN, tGran] = await texP;

    /* ---------- bryggorna: tvärlagda brädor, kantbrädor, bärlinor, ok, pålar, knapar, stegar, elstolpar, livbojar ---------- */
    MAT.tra = vat(new THREE.MeshStandardMaterial({ map: tTra, normalMap: tTraN, vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 }), 'tra', { alg: 0.7, mork: 0.35 });
    if (tTra) tTra.colorSpace = THREE.SRGBColorSpace;
    MAT.metall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75, envMapIntensity: 1 });
    MAT.ting = vat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, envMapIntensity: 0.8 }), 'ting', { alg: 0.4, mork: 0.3 });
    MAT.lampa = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, emissive: 0xffd9a0, emissiveIntensity: 0.04, roughness: 0.4 });
    const Bt = bygg(), Bm = bygg(), Bp = bygg(), Bl = bygg();
    const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0), CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8, 1).translate(0, 0.5, 0), LADA = new THREE.BoxGeometry(1, 1, 1);
    const TORUS = new THREE.TorusGeometry(1, 0.22, 5, 12), KLOT = new THREE.SphereGeometry(1, 8, 6);
    const ringar = [];   // skumringar [x, z, radie]
    await kor('bryggor', (function* () {
      const r = fro(2024);
      for (let bi = 0; bi < BRY.length; bi++) { const b = BRY[bi];
        const A = [[b.px, 0, b.pz], [0, 1, 0], [-b.ux, 0, -b.uz]], pt = (s, t) => [b.x0 + b.ux * t + b.px * s, b.z0 + b.uz * t + b.pz * s];
        // däcket: tvärlagda brädor (fotots fem brädor över 0,725 m längs bryggan), kantbrädor och en ändbräda
        const off = r() * 9, k = 1.6 + r() * 0.2, f = [k * 1.1, k * 0.97, k * 0.8];   // (varmare trä)
        const [ax, az] = pt(-b.hb, -0.03), [bx, bz] = pt(b.hb, -0.03), [cx, cz] = pt(b.hb, b.L + 0.03), [dx, dz] = pt(-b.hb, b.L + 0.03);
        Bt.quad([ax, YD, az], [bx, YD, bz], [cx, YD, cz], [dx, YD, dz], f, [off, 0, off, b.Wd / 0.725, off + (b.L + 0.06) / 0.725, b.Wd / 0.725, off + (b.L + 0.06) / 0.725, 0]);
        for (const s of [-1, 1]) { const [mx, mz] = pt(s * (b.hb + 0.016), b.L / 2); lada(Bt, [mx, YD - 0.1, mz], A, [0.05, 0.1, b.L / 2 + 0.03], [0.62, 0.5, 0.38], (bi * 7 + (s + 1)) | 0); }   // mörk kantbräda: kanten syns på avstånd
        for (const t of [-0.045, b.L + 0.045]) { const [mx, mz] = pt(0, t); lada(Bt, [mx, YD - 0.1, mz], A, [b.hb + 0.032, 0.1, 0.05], [0.62, 0.5, 0.38], bi + 3); }
        // bärlinor och pålar med ok (var 2,6 m), alger i vattenlinjen; pålarna ner i botten
        for (const s of [-1, 1]) { const [mx, mz] = pt(s * (b.hb - 0.3), b.L / 2); lada(Bt, [mx, YD - 0.13, mz], A, [0.05, 0.08, b.L / 2], [0.95, 0.9, 0.82], bi + 1); }
        const n = Math.max(1, Math.round(b.L / 2.6));
        for (let q = 0; q <= n; q++) {
          const t = q / n * b.L;
          for (const s of [-1, 1]) {
            const [x, z] = pt(s * (b.hb - 0.09), t), g = markH(x, z), bot = g !== null && g > VY ? g - 0.2 : VY - 1.6;
            const rr = 0.1 + r() * 0.015;
            Bt.add(CYL6, M(x, bot, z, rr, YD - 0.05 - bot, rr, r() * 3), [0.82, 0.74, 0.62]);
            if (g === null || g < VY - 0.05) { ringar.push([x, z, rr]); if (avMitt(x, z) < 160) stampla(x, z, 0.3, 0.55); }
          }
          const [ox, oz] = pt(0, t); lada(Bt, [ox, YD - 0.26, oz], A, [b.hb + 0.02, 0.06, 0.05], [0.8, 0.76, 0.68], q);
          if (!(q & 15)) yield;
        }
        // stegar i de fria ändarna (inte där bryggan möter land eller en annan brygga), och längs huvudbryggan
        const fri = t => { const [x, z] = pt(0, t); if (landVid(x, z) || markH(x, z) > VY) return false; for (const o of BRY) if (o !== b) { const tt = Math.max(0, Math.min(o.L, (x - o.x0) * o.ux + (z - o.z0) * o.uz)); if (Math.hypot(o.x0 + o.ux * tt - x, o.z0 + o.uz * tt - z) < o.hb + 1.5) return false; } return true; };
        const stege = (x, z, ry) => {
          for (const s of [-0.22, 0.22]) {
            const sx2 = x + Math.cos(ry) * s, sz2 = z - Math.sin(ry) * s, ix = Math.sin(ry), iz = Math.cos(ry);   // (ix, iz) ut från bryggan
            Bm.add(CYL6, M(sx2 + ix * 0.06, VY - 1.1, sz2 + iz * 0.06, 0.022, YD + 0.75 - (VY - 1.1), 0.022), [0.78, 0.79, 0.8]);
            Bm.add(CYL6, MAB([sx2 + ix * 0.06, YD + 0.75, sz2 + iz * 0.06], [sx2 - ix * 0.35, YD + 0.62, sz2 - iz * 0.35], 0.022), [0.78, 0.79, 0.8]);
            Bm.add(CYL6, MAB([sx2 - ix * 0.35, YD + 0.62, sz2 - iz * 0.35], [sx2 - ix * 0.35, YD, sz2 - iz * 0.35], 0.022), [0.78, 0.79, 0.8]);
          }
          for (let y = VY - 0.9; y < YD - 0.05; y += 0.28) Bm.add(LADA, M(x + Math.sin(ry) * 0.06, y, z + Math.cos(ry) * 0.06, 0.46, 0.025, 0.05, ry), [0.74, 0.75, 0.76]);
        };
        for (const t of [0, b.L]) if (fri(t)) { const sgn = t ? 1 : -1, [x, z] = pt(0, t + sgn * 0.06); stege(x, z, Math.atan2(b.ux * sgn, b.uz * sgn)); }
        if (b.huvud) for (let t = 20; t < b.L - 10; t += 46) { const s = ((t / 46) | 0) % 2 ? 1 : -1, [x, z] = pt(s * (b.hb + 0.06), t); if (fri(t)) stege(x, z, Math.atan2(b.px * s, b.pz * s)); }
        // elstolpar (vita, med lampa) var 18:e m, livbojar var 45:e m på huvudbryggan och i de fria ändarna
        for (let t = 6, q = 0; t < b.L - 3; t += 18, q++) {
          const s = q % 2 ? 1 : -1, [x, z] = pt(s * (b.hb - 0.22), t);
          Bp.add(LADA, M(x, YD + 0.42, z, 0.24, 0.84, 0.2, Math.atan2(b.ux, b.uz)), [0.93, 0.93, 0.9]);
          Bp.add(LADA, M(x, YD + 0.86, z, 0.27, 0.04, 0.23, Math.atan2(b.ux, b.uz)), [0.25, 0.27, 0.3]);
          Bl.add(LADA, M(x, YD + 0.94, z, 0.18, 0.12, 0.15, Math.atan2(b.ux, b.uz)), [1, 1, 1]);
        }
        const livboj = t => {
          const s = 1, [x, z] = pt(s * (b.hb - 0.12), t), ry = Math.atan2(b.ux, b.uz);
          Bt.add(LADA, M(x, YD + 0.7, z, 0.09, 1.4, 0.09, ry), [0.85, 0.8, 0.72]);
          Bp.add(TORUS, M(x + b.px * 0.08, YD + 1.05, z + b.pz * 0.08, 0.36, 0.36, 0.36, ry + Math.PI / 2), (lx, ly) => (Math.floor((Math.atan2(ly, lx) + Math.PI) / (Math.PI / 2)) % 2 ? [0.95, 0.4, 0.12] : [0.96, 0.95, 0.92]));
        };
        if (b.huvud) for (let t = 12; t < b.L - 6; t += 45) livboj(t);
        else if (fri(b.L)) livboj(b.L - 1.2);
        yield;
      }
      // knapar och förtöjningslinor vid varje båt som ligger vid en brygga; Y-bom (galvad) längs ena sidan
      for (let bi2 = 0; bi2 < BAT.length; bi2++) { const bt = BAT[bi2];
        if (!(bi2 & 31)) yield;
        if (!bt.bry) continue;
        const b = bt.bry, hx = Math.cos(bt.rot), hz = -Math.sin(bt.rot), sx2 = -hz, sz2 = hx, bm = bt.L * 0.17;
        for (const s of [-1, 1]) {
          const kx = bt.kx + sx2 * s * bm * 0.7, kz = bt.kz + sz2 * s * bm * 0.7;
          Bm.add(LADA, M(kx, YD + 0.03, kz, 0.24, 0.05, 0.05, Math.atan2(b.ux, b.uz) + Math.PI / 2), [0.72, 0.73, 0.74]);
          const fx = bt.x + hx * (bt.L * 0.44) + sx2 * s * bm * 0.35, fz = bt.z + hz * (bt.L * 0.44) + sz2 * s * bm * 0.35, fy = VY + 0.75 * bt.L / 7;
          Bp.add(CYL6, MAB([kx, YD + 0.05, kz], [fx, fy, fz], 0.011), [0.86, 0.84, 0.78]);
        }
        const ys = bt.i % 2 ? 1 : -1, l = bt.L * 0.75, yx = bt.kx + sx2 * ys * (bm + 0.32) - hx * l / 2, yz = bt.kz + sz2 * ys * (bm + 0.32) - hz * l / 2;
        if (!landVid(yx - hx * l / 2, yz - hz * l / 2)) {
          Bm.add(LADA, M(yx, YD - 0.12, yz, 0.12, 0.16, l, Math.atan2(hx, hz)), [0.7, 0.71, 0.72]);
          Bp.add(CYL8, M(yx - hx * (l / 2 - 0.3), VY - 0.15, yz - hz * (l / 2 - 0.3), 0.2, 0.3, 0.2), [0.2, 0.22, 0.25]);   // flottören
          Bm.add(CYL6, M(yx - hx * (l / 2 - 0.3), YD - 0.3, yz - hz * (l / 2 - 0.3), 0.03, 0.75, 0.03), [0.7, 0.71, 0.72]);
        }
      }
    })());
    const nat = (Bx, mat, namn, kast = true) => { if (!Bx.n) return null; const o = new THREE.Mesh(Bx.geo(), mat); o.name = namn; o.castShadow = kast; o.receiveShadow = true; o.matrixAutoUpdate = false; o.userData.spegla = true; return o; };
    await lagg(nat(Bt, MAT.tra, 'strand-bryggor'));
    await lagg(nat(Bm, MAT.metall, 'strand-beslag'));
    await lagg(nat(Bp, MAT.ting, 'strand-ting'));
    await lagg(nat(Bl, MAT.lampa, 'strand-lampor', false));

    /* ---------- båtarna: tre skrov (motorbåt, segelbåt, öppen snipa), instansade, guppar; master för segelbåtarna ---------- */
    await kor('batar', (function* () {
      // skrovet lofts upp ur spant: halva bredden, relingshöjden och kölen längs båten (för +x), referenslängd 7 m
      const skrov = (Bs, { L = 7, bmax = 1.25, rel = 0.78, kol = 0.42, dack = [0.94, 0.93, 0.9], teak = false, oppen = false }) => {
        const NS = 12, K = 4, sek = [];
        for (let a = 0; a <= NS; a++) {
          const t = a / NS, x = -L / 2 + t * L;
          const bw = bmax * (t < 0.55 ? 0.86 + 0.14 * Math.sin(t / 0.55 * Math.PI / 2) : Math.pow(Math.max(0, Math.cos((t - 0.55) / 0.45 * Math.PI / 2)), 0.75)) + 0.015;
          const top = rel + 0.22 * mjuk(0.55, 1, t) * (oppen ? 0.6 : 1), bot = -kol * (t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2 * 0.85);
          const pts = [];
          for (let q = -K; q <= K; q++) { const u = Math.abs(q) / K, y = bot + (top - bot) * (1 - Math.cos(u * Math.PI / 2)) ** 0.8, z = Math.sign(q) * bw * Math.pow(Math.sin(u * Math.PI / 2), 0.55); pts.push([x, y, z]); }
          sek.push(pts);
        }
        const pos = [], col = [], hul = [], idx = [], R = 2 * K + 1;
        sek.forEach(pts => pts.forEach(([x, y, z]) => { pos.push(x, y, z); const c = y > 0.02 ? [0.96, 0.96, 0.95] : [0.35, 0.14, 0.12]; col.push(...c); hul.push(y > 0.02 ? 1 : 0); }));
        for (let a = 0; a < NS; a++) for (let q = 0; q < 2 * K; q++) { const i0 = a * R + q, i1 = (a + 1) * R + q; idx.push(i0, i1, i1 + 1, i0, i1 + 1, i0 + 1); }
        const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setIndex(idx); hg.computeVertexNormals();
        let vi = 0; Bs.add(hg, new THREE.Matrix4(), () => { const c = col.slice(vi * 3, vi * 3 + 3); vi++; return c; }, [() => hul[vi - 1], 0]);
        // akterspegeln och däcket (eller durken i en öppen båt)
        const s0 = sek[0]; for (let q = 0; q < K; q++) Bs.quad(s0[q], s0[q + 1], s0[2 * K - q - 1], s0[2 * K - q], [0.9, 0.9, 0.88], undefined, [1, 0]);
        const dy = oppen ? -0.25 : -0.04;
        for (let a = 0; a < NS; a++) { const l0 = sek[a][0], r0 = sek[a][2 * K], l1 = sek[a + 1][0], r1 = sek[a + 1][2 * K];
          Bs.quad([l0[0], l0[1] + dy, l0[2] * 0.97], [r0[0], r0[1] + dy, r0[2] * 0.97], [r1[0], r1[1] + dy, r1[2] * 0.97], [l1[0], l1[1] + dy, l1[2] * 0.97], teak ? [0.62, 0.47, 0.32] : dack, undefined, [0, 0]); }
        if (oppen) for (let a = 0; a < NS; a++) for (const q of [0, 2 * K]) { const p0 = sek[a][q], p1 = sek[a + 1][q], A0 = [p0[0], p0[1] + dy, p0[2] * 0.97], A1 = [p1[0], p1[1] + dy, p1[2] * 0.97], B1 = [p1[0], p1[1], p1[2] * 0.97], B0 = [p0[0], p0[1], p0[2] * 0.97]; if (q) Bs.quad(A0, B0, B1, A1, [0.85, 0.84, 0.8], undefined, [0, 0]); else Bs.quad(A0, A1, B1, B0, [0.85, 0.84, 0.8], undefined, [0, 0]); }
        return sek;
      };
      const boxB = (Bs, x, y, z, sx, sy, sz, c, ry = 0, rz = 0, lys = 0) => Bs.add(LADA, M(x, y, z, sx, sy, sz, ry, 0, rz), c, [0, lys]);
      const EX = [['aHull', 1], ['aLys', 1]];
      // motorbåt (daycruiser): ruff med vindruta, sittbrunn, utombordare; kapell på en del
      const Bmo = bygg(EX); skrov(Bmo, {}); boxB(Bmo, 0.3, 0.98, 0, 1.9, 0.42, 1.7, [0.95, 0.95, 0.94]); boxB(Bmo, -0.72, 1.3, 0, 0.16, 0.42, 1.55, [0.2, 0.26, 0.3], 0, -0.55);
      boxB(Bmo, 0.25, 1.21, 0, 1.6, 0.05, 1.5, [0.93, 0.93, 0.92]); boxB(Bmo, -1.75, 0.9, 0, 1.0, 0.28, 1.8, [0.62, 0.47, 0.32]); boxB(Bmo, -3.62, 0.75, 0, 0.32, 0.75, 0.36, [0.16, 0.16, 0.18]);
      boxB(Bmo, 0.95, 1.05, 0.5, 0.8, 0.06, 0.25, [0.22, 0.28, 0.33]); boxB(Bmo, 0.95, 1.05, -0.5, 0.8, 0.06, 0.25, [0.22, 0.28, 0.33]);
      for (const s of [-1, 1]) for (const x of [2.2, 1.2]) Bmo.add(CYL6, M(x, 0.2, s * 1.2, 0.1, 0.5, 0.1), [0.95, 0.95, 0.96], [0, 0]);   // fendrar
      // segelbåt: ruff med fönsterlist, sittbrunn i aktern med rorkult
      const Bse = bygg(EX); skrov(Bse, { bmax: 1.2, rel: 0.82, kol: 0.55, teak: true }); boxB(Bse, 0.2, 1.0, 0, 2.6, 0.36, 1.5, [0.95, 0.95, 0.94]); boxB(Bse, 0.2, 1.05, 0, 2.2, 0.08, 1.52, [0.18, 0.22, 0.26]);
      boxB(Bse, -2.0, 0.84, 0, 1.8, 0.08, 1.3, [0.62, 0.47, 0.32]); boxB(Bse, -3.0, 1.05, 0, 0.9, 0.04, 0.05, [0.5, 0.36, 0.22]);
      for (const s of [-1, 1]) for (const x of [2.2, 1.2]) Bse.add(CYL6, M(x, 0.2, s * 1.17, 0.1, 0.5, 0.1), [0.95, 0.95, 0.96], [0, 0]);
      // ======== närbåtarna (inom 60 m från kameran): riktiga skrovformer ========
      // Skrovet lofts ur spant: språng (relingen stiger mot fören), utfall i bogen (V-spant som vidgas uppåt), rak eller
      // omvänd akterspegel, lutande förstäv; snipan är dubbelstävad och klinkbyggd (bord som överlappar). aHull 2 = målat
      // skrov med bottenfärg och vattenlinjerand i skuggaren, 3 = bara bottenfärg; aTra 1 = teakdäck (fogar), 2 = trä.
      const EXN = [['aHull', 1], ['aLys', 1], ['aTra', 1]];
      const rutnat = (Bs, rader, farg, ex) => {
        const Cn = rader[0].length, P = [], I = [];
        for (const r of rader) for (const p of r) P.push(p[0], p[1], p[2]);
        for (let a = 0; a < rader.length - 1; a++) for (let c = 0; c < Cn - 1; c++) { const i0 = a * Cn + c, i1 = (a + 1) * Cn + c; I.push(i0, i1, i1 + 1, i0, i1 + 1, i0 + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
        Bs.add(g, new THREE.Matrix4(), farg, ex);
      };
      const fan = (Bs, mitt, kant, f, ex) => { for (let q = 0; q < kant.length - 1; q++) Bs.quad(mitt, kant[q], kant[q + 1], kant[q + 1], f, undefined, ex); };
      const skrovN = (Bs, { L = 7, B = 1.25, fri = 0.75, sprang = 0.25, kol = 0.45, rake = 0.8, spB = 0.82, spLut = -0.15, dubbel = false, NS = 22, K = 7, klink = 0, hull = 2, rund = 0.55 }) => {
        const bw = t => (dubbel ? B * Math.pow(Math.max(0, Math.sin(Math.PI * (0.03 + 0.94 * t))), 0.6)
          : B * (t < 0.42 ? spB + (1 - spB) * Math.sin(t / 0.42 * Math.PI / 2) : Math.pow(Math.max(0, Math.cos((t - 0.42) / 0.58 * Math.PI / 2)), 0.72))) + 0.01;
        const top = t => fri + sprang * Math.pow(t, 2.4) + (dubbel ? sprang * 0.75 * Math.pow(1 - t, 2.6) : 0);
        const bot = t => dubbel ? -kol * (1 - 0.85 * Math.pow(Math.abs(2 * t - 1), 3)) : -kol * (t < 0.7 ? 1 : 1 - 0.9 * Math.pow((t - 0.7) / 0.3, 1.3));
        const form = (t, u) => { const w = Math.max(mjuk(0.45, 1, t), dubbel ? mjuk(0.5, 1, 1 - t) : 0); return Math.pow(Math.sin(u * Math.PI / 2), rund) * (1 - w) + Math.pow(u, 1.25) * w; };
        const yAv = (t, u) => bot(t) + (top(t) - bot(t)) * Math.pow(1 - Math.cos(u * Math.PI / 2), 0.9);
        const P = (t, u, s, lap = 0) => {
          const y = yAv(t, u);
          let x = -L / 2 + t * L - rake * Math.pow(1 - u, 1.5) * mjuk(0.6, 1, t);
          if (dubbel) x += rake * 0.8 * Math.pow(1 - u, 1.5) * mjuk(0.6, 1, 1 - t); else x += spLut * Math.pow(1 - t, 8) * (y - bot(t));
          return [x, y - lap * 0.012, s * (bw(t) * form(t, u) + lap * 0.018)];
        };
        // spantens kolumner: babords reling → köl → styrbords reling (klink: varje bord har en undre, utstickande kant)
        const U = [];
        if (klink) { for (let k = 0; k < klink; k++) { const u0 = Math.pow(k / klink, 0.85), u1 = Math.pow((k + 1) / klink, 0.85); U.push([u0, 1], [u1, 0]); } }
        else for (let k = 0; k <= K; k++) U.push([k / K, 0]);
        const kol2 = [...U.slice().reverse().map(([u, l]) => [u, -1, l]), ...U.map(([u, l]) => [u, 1, l])];
        const rader = []; for (let a = 0; a <= NS; a++) { const t = a / NS; rader.push(kol2.map(([u, s, l]) => P(t, u, s, l))); }
        rutnat(Bs, rader, [1, 1, 1], [hull, 0, klink ? 2 : 0]);
        if (!dubbel) { const t0 = rader[0], m = [t0[0][0] - 0.01, (top(0) + bot(0)) / 2, 0]; fan(Bs, m, t0, [1, 1, 1], [hull, 0, 0]); }
        // scheerlist / relingslist utanpå relingen
        const lista = (s, f, h = 0.06, ut2 = 0.03, ex = [0, 0, 0]) => { const r = []; for (let a = 0; a <= NS; a++) { const t = a / NS, p = P(t, 1, s); r.push([[p[0], p[1] + 0.012, p[2] + s * ut2], [p[0], p[1] - h, p[2] + s * ut2]]); } rutnat(Bs, r, f, ex); };
        // insidan (öppna båtar): väggen från relingen ner till durken på höjden yF
        const uVid = (t, y) => { let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (yAv(t, m) < y) a = m; else b = m; } return (a + b) / 2; };
        const inre = (a0, a1, yF, f, ex, n = 4, ins = 0.94) => {
          for (const s of [-1, 1]) {
            const r = [];
            for (let a = a0; a <= a1; a++) { const t = a / NS, uF = uVid(t, yF), row = []; for (let j = 0; j <= n; j++) { const u = uF + (1 - uF) * j / n, p = P(t, u, s); row.push([p[0], Math.max(p[1], yF), p[2] * ins - s * 0.03]); } r.push(row); }
            rutnat(Bs, r, f, ex);
          }
        };
        const durk = (a0, a1, yF, f, ex) => { const r = []; for (let a = a0; a <= a1; a++) { const t = a / NS, uF = uVid(t, yF), p = P(t, uF, 1); const z = Math.max(0.02, p[2] * 0.94 - 0.03); r.push([[p[0], yF, -z], [p[0], yF, 0], [p[0], yF, z]]); } rutnat(Bs, r, f, ex); };
        const kapa = (a0, a1, f, ex, ins = 0.94) => { for (const s of [-1, 1]) { const r = []; for (let a = a0; a <= a1; a++) { const p = P(a / NS, 1, s); r.push([[p[0], p[1] + 0.012, p[2] + s * 0.03], [p[0], p[1] + 0.012, p[2] * ins - s * 0.03]]); } rutnat(Bs, r, f, ex); } };
        const dack = (a0, a1, f, ex, kam = 0.06, n = 6, bredd = 1) => { const r = []; for (let a = a0; a <= a1; a++) { const t = a / NS, p = P(t, 1, 1), row = []; for (let j = 0; j <= n; j++) { const z = (j / n * 2 - 1) * p[2] * bredd; row.push([p[0], p[1] + 0.01 + kam * (1 - (z / Math.max(0.01, p[2])) ** 2), z]); } r.push(row); } rutnat(Bs, r, f, ex); };
        return { P, bw, top, bot, NS, lista, inre, durk, kapa, dack, uVid, L };
      };
      const reling = (Bs, a, b, r, f = [0.86, 0.87, 0.89]) => Bs.add(CYL6, MAB(a, b, r), f, [0, 0, 0]);
      const boxN = (Bs, x, y, z, sx, sy, sz, c, ry = 0, rz = 0, ex = [0, 0, 0]) => Bs.add(LADA, M(x, y, z, sx, sy, sz, ry, 0, rz), c, ex);
      const VIT = [0.95, 0.95, 0.94], DYNA = [0.82, 0.74, 0.6], TEAK = [0.6, 0.44, 0.29], GLAS = [0.07, 0.1, 0.12], ROSTF = [0.86, 0.87, 0.89], MORK = [0.12, 0.13, 0.15];
      const TAPER = new THREE.CylinderGeometry(0.55, 1, 1, 8, 1).translate(0, 0.5, 0), TAPER2 = new THREE.CylinderGeometry(0.3, 1, 1, 8, 1).translate(0, 0.5, 0);
      // fendrar hänger i en lina från relingen, mot skrovsidan
      const fendrar = (Bs, S, ts) => { for (const s of [-1, 1]) for (const t of ts) { const p = S.P(t, 1, s), q = S.P(t, 0.55, s), z = s * (Math.max(Math.abs(p[2]), Math.abs(q[2])) + 0.1), y0 = Math.max(0.08, p[1] - 0.78);
        Bs.add(CYL8, M(p[0], y0, z, 0.1, 0.46, 0.1), [0.95, 0.95, 0.96], [0, 0, 0]); reling(Bs, [p[0], y0 + 0.46, z], [p[0], p[1] + 0.02, p[2] * 0.97], 0.006, [0.9, 0.9, 0.88]); } };
      const lanternor = (Bs, s0, xb, yb, zb) => { boxN(Bs, xb, yb, zb, 0.07, 0.05, 0.04, [0.9, 0.12, 0.1], 0, 0, [0, 1, 0]); boxN(Bs, xb, yb, -zb, 0.07, 0.05, 0.04, [0.1, 0.85, 0.3], 0, 0, [0, 1, 0]); };

      // --- motorbåt (bowrider med mittkonsol): vindruta, konsol med ratt, förarstol, akterbänk, solbädd, peke, utombordare ---
      const BmoN = bygg(EXN);
      { const S = skrovN(BmoN, { B: 1.25, fri: 0.72, sprang: 0.26, kol: 0.42, rake: 0.85, spB: 0.84, spLut: -0.18, rund: 0.42 }), NS = S.NS, aF = Math.round(0.64 * NS), yF = 0.24;
        S.lista(-1, MORK); S.lista(1, MORK);
        S.inre(1, aF, yF, VIT, [0, 0, 0]); S.durk(1, aF, yF, TEAK, [0, 0, 1]); S.kapa(0, aF, VIT);
        S.dack(aF, NS, [0.93, 0.93, 0.91], [0, 0, 0], 0.07);
        { const t = aF / NS, p = S.P(t, 1, 1), z = p[2] * 0.94; BmoN.quad([p[0], yF, -z], [p[0], yF, z], [p[0], p[1] + 0.05, z], [p[0], p[1] + 0.05, -z], VIT, undefined, [0, 0, 0]); }
        { const p0 = S.P(0.03, 1, 1), p1 = S.P(0.045, 0.35, 1); BmoN.quad([p0[0], yF, -p1[2]], [p0[0], yF, p1[2]], [p0[0], p0[1], p0[2] * 0.93], [p0[0], p0[1], -p0[2] * 0.93], VIT, undefined, [0, 0, 0]); }
        yield;
        // konsol med sned front, instrumentpanel, vindruta i rostfri ram, ratt
        const kx = 0.15, kh = 1.02;
        boxN(BmoN, kx, yF + (kh - yF) / 2, 0, 0.75, kh - yF, 0.82, VIT);
        BmoN.quad([kx + 0.375, kh, -0.41], [kx + 0.375, kh, 0.41], [kx + 0.08, kh + 0.14, 0.41], [kx + 0.08, kh + 0.14, -0.41], [0.2, 0.22, 0.24], undefined, [0, 0, 0]);
        BmoN.quad([kx - 0.375, kh, -0.41], [kx - 0.375, kh, 0.41], [kx + 0.08, kh + 0.14, 0.41], [kx + 0.08, kh + 0.14, -0.41], [0.16, 0.17, 0.19], undefined, [0, 0, 0]);
        BmoN.quad([kx + 0.375, kh, -0.43], [kx + 0.375, kh, 0.43], [kx + 0.18, kh + 0.42, 0.4], [kx + 0.18, kh + 0.42, -0.4], GLAS, undefined, [0, 0, 0]);
        reling(BmoN, [kx + 0.18, kh + 0.42, -0.4], [kx + 0.18, kh + 0.42, 0.4], 0.018, ROSTF);
        for (const s of [-1, 1]) reling(BmoN, [kx + 0.375, kh, s * 0.43], [kx + 0.18, kh + 0.42, s * 0.4], 0.015, ROSTF);
        BmoN.add(TORUS, M(kx - 0.3, kh + 0.02, 0.12, 0.15, 0.15, 0.15, Math.PI / 2, -0.5), MORK, [0, 0, 0]);
        // förarstol (lutstöd), akterbänk med dynor och ryggstöd mot spegeln, solbädd på fördäcket
        boxN(BmoN, -0.75, yF + 0.28, 0, 0.55, 0.56, 0.7, VIT); boxN(BmoN, -0.75, yF + 0.6, 0, 0.52, 0.09, 0.68, DYNA); boxN(BmoN, -0.98, yF + 0.82, 0, 0.12, 0.38, 0.66, DYNA);
        boxN(BmoN, -3.02, yF + 0.2, 0, 0.55, 0.4, 2.0, VIT); boxN(BmoN, -3.0, yF + 0.45, 0, 0.55, 0.1, 1.96, DYNA); boxN(BmoN, -3.26, yF + 0.72, 0, 0.1, 0.42, 1.9, DYNA);
        for (const s of [-1, 1]) boxN(BmoN, -1.9, yF + 0.2, s * 0.9, 1.1, 0.4, 0.32, VIT), boxN(BmoN, -1.9, yF + 0.44, s * 0.9, 1.08, 0.08, 0.3, DYNA);
        { const t = 0.76, p = S.P(t, 1, 1); boxN(BmoN, p[0], S.top(t) + 0.12, 0, 1.3, 0.1, p[2] * 1.15, DYNA); }
        // peke (rostfri räcke) runt fören
        { const pts = []; for (let t = 0.68; t <= 0.97; t += 0.058) { const p = S.P(t, 1, 1); pts.push([p[0], p[1] + 0.38, p[2] * 0.9]); } const sp = S.P(0.995, 1, 1); pts.push([sp[0] - 0.12, sp[1] + 0.38, 0]);
          for (const s of [-1, 1]) for (let q = 0; q < pts.length - 1; q++) reling(BmoN, [pts[q][0], pts[q][1], s * pts[q][2]], [pts[q + 1][0], pts[q + 1][1], s * pts[q + 1][2]], 0.016, ROSTF);
          for (const s of [-1, 1]) for (let q = 0; q < pts.length - 1; q += 2) { const p = pts[q]; reling(BmoN, [p[0], p[1] - 0.38, s * p[2]], [p[0], p[1], s * p[2]], 0.014, ROSTF); } }
        // utombordare: fäste, motorhuv, rigg ner i vattnet, propeller
        { const x = -3.68; boxN(BmoN, x + 0.08, 0.7, 0, 0.12, 0.26, 0.3, MORK); BmoN.add(KLOT, M(x - 0.12, 1.02, 0, 0.3, 0.36, 0.22), [0.86, 0.87, 0.88], [0, 0, 0]);
          boxN(BmoN, x - 0.12, 0.72, 0, 0.42, 0.22, 0.32, [0.2, 0.21, 0.22]); boxN(BmoN, x - 0.08, 0.2, 0, 0.16, 0.9, 0.1, [0.2, 0.21, 0.22]); boxN(BmoN, x - 0.12, -0.28, 0, 0.32, 0.12, 0.12, [0.2, 0.21, 0.22]); }
        // knapar, lanternor
        for (const t of [0.05, 0.62]) for (const s of [-1, 1]) { const p = S.P(t, 1, s); boxN(BmoN, p[0], p[1] + 0.04, p[2] * 0.93, 0.18, 0.04, 0.04, ROSTF); }
        { const p = S.P(0.9, 1, 1); lanternor(BmoN, 0, p[0], p[1] + 0.05, p[2] + 0.03); }
        reling(BmoN, [-3.3, yF + 0.5, 0.6], [-3.3, yF + 1.45, 0.6], 0.015, ROSTF); BmoN.add(KLOT, M(-3.3, yF + 1.48, 0.6, 0.04, 0.04, 0.04), [1, 0.97, 0.88], [0, 1, 0]);
        fendrar(BmoN, S, [0.72, 0.5, 0.28]);
      }
      yield;

      // --- segelbåt: teakdäck, ruff med fönster och handledare, sittbrunn med sargar och teaksittbrunn, rorkult, vinschar,
      //     mast, bom med blått segelkapell, rullfock, vant och stag, mantåg på stöttor, för- och akterpulpit ---
      const BseN = bygg(EXN);
      { const S = skrovN(BseN, { B: 1.2, fri: 0.8, sprang: 0.14, kol: 0.5, rake: 0.6, spB: 0.8, spLut: 0.3, rund: 0.62 }), NS = S.NS;
        S.lista(-1, TEAK, 0.045, 0.016, [0, 0, 2]); S.lista(1, TEAK, 0.045, 0.016, [0, 0, 2]);
        const a0 = 1, aC = Math.round(0.31 * NS), aR = Math.round(0.7 * NS), CW = 0.6;
        const kam = 0.05, dY = (t, z) => { const p = S.P(t, 1, 1); return p[1] + 0.01 + kam * (1 - (z / p[2]) ** 2); };
        // däck: aktern bakom sittbrunnen, sidodäcken längs den, framdäcket (under ruffen och för om den)
        S.dack(0, a0, TEAK, [0, 0, 1], kam); S.dack(aC, NS, TEAK, [0, 0, 1], kam);
        for (const s of [-1, 1]) { const r = []; for (let a = a0; a <= aC; a++) { const t = a / NS, p = S.P(t, 1, 1), row = []; for (let j = 0; j <= 2; j++) { const z = s * p[2] * (1 - (1 - CW) * j / 2); row.push([p[0], dY(t, z), z]); } r.push(row); } rutnat(BseN, r, TEAK, [0, 0, 1]); }
        // sittbrunnen: väggar, durk, sittbänkar i teak, sargar
        const yS = (t) => S.top(t) - 0.48;
        for (const s of [-1, 1]) { const r = []; for (let a = a0; a <= aC; a++) { const t = a / NS, p = S.P(t, 1, 1), z = s * p[2] * CW; r.push([[p[0], dY(t, z), z], [p[0], yS(t), z]]); } rutnat(BseN, r, VIT, [0, 0, 0]); }
        { const r = []; for (let a = a0; a <= aC; a++) { const t = a / NS, p = S.P(t, 1, 1), z = p[2] * CW; r.push([[p[0], yS(t), -z], [p[0], yS(t), z]]); } rutnat(BseN, r, TEAK, [0, 0, 1]); }
        for (const a of [a0, aC]) { const t = a / NS, p = S.P(t, 1, 1), z = p[2] * CW; BseN.quad([p[0], yS(t), -z], [p[0], yS(t), z], [p[0], dY(t, z), z], [p[0], dY(t, -z), -z], VIT, undefined, [0, 0, 0]); }
        for (const s of [-1, 1]) { const r = []; for (let a = a0; a <= aC; a++) { const t = a / NS, p = S.P(t, 1, 1), z = s * p[2] * CW; r.push([[p[0], dY(t, z), z], [p[0], dY(t, z) + 0.17, z * 1.01]]); } rutnat(BseN, r, TEAK, [0, 0, 2]); }
        for (const s of [-1, 1]) { const t0 = (a0 + 1) / NS, t1 = (aC - 1) / NS, p0 = S.P(t0, 1, 1), p1 = S.P(t1, 1, 1), z = s * (p0[2] * CW - 0.2);
          boxN(BseN, (p0[0] + p1[0]) / 2, yS(t0) + 0.3, z, p1[0] - p0[0], 0.05, 0.38, TEAK, 0, 0, [0, 0, 1]); boxN(BseN, (p0[0] + p1[0]) / 2, yS(t0) + 0.14, z + s * 0.02, p1[0] - p0[0], 0.28, 0.32, VIT); }
        // vinschar på sargarna, rorkult
        for (const s of [-1, 1]) { const t = (aC - 1) / NS, p = S.P(t, 1, 1); BseN.add(CYL8, M(p[0], dY(t, 0.6) + 0.17, s * p[2] * CW * 1.02, 0.07, 0.11, 0.07), [0.62, 0.64, 0.66], [0, 0, 0]); }
        { const p = S.P(0.02, 1, 1); BseN.add(LADA, MAB([p[0] + 0.05, S.top(0) + 0.05, 0], [p[0] + 1.05, S.top(0) + 0.32, 0], 1).multiply(new THREE.Matrix4().makeScale(0.05, 1, 0.06)).multiply(new THREE.Matrix4().makeTranslation(0, 0.5, 0)), TEAK, [0, 0, 2]); }
        yield;
        // ruffen: sidor med inåtlutning, välvt tak, sned front, nedgångslucka, fönster, handledare
        const cw = t => S.P(t, 1, 1)[2] * 0.66, hR = t => 0.46 * (1 - 0.72 * mjuk(0.72, 1, (t - aC / NS) / ((aR - aC) / NS)));
        { const r = [];
          for (let a = aC; a <= aR; a++) { const t = a / NS, x = S.P(t, 1, 1)[0], w = cw(t), y0 = dY(t, w), h = hR(t), row = [];
            row.push([x, y0 - 0.02, -w], [x, y0 + h, -w * 0.9]); for (const f of [-0.5, 0, 0.5]) row.push([x, y0 + h + 0.05 * (1 - f * f), f * w * 0.9]); row.push([x, y0 + h, w * 0.9], [x, y0 - 0.02, w]); r.push(row); }
          rutnat(BseN, r, VIT, [0, 0, 0]);
          fan(BseN, [r[r.length - 1][3][0], (r[r.length - 1][0][1] + r[r.length - 1][3][1]) / 2, 0], r[r.length - 1], VIT, [0, 0, 0]);
          fan(BseN, [r[0][3][0], (r[0][0][1] + r[0][3][1]) / 2, 0], r[0], VIT, [0, 0, 0]);
          const x0 = r[0][0][0] - 0.004, yb = r[0][0][1], yt = r[0][3][1];
          BseN.quad([x0, yb + 0.05, -0.27], [x0, yb + 0.05, 0.27], [x0, yt - 0.04, 0.27], [x0, yt - 0.04, -0.27], [0.5, 0.36, 0.24], undefined, [0, 0, 2]);
          for (const s of [-1, 1]) for (const [f0, f1] of [[0.1, 0.32], [0.38, 0.62]]) {
            const ia = Math.round(aC + (aR - aC) * f0), ib = Math.round(aC + (aR - aC) * f1), A0 = r[ia - aC], A1 = r[ib - aC], c0 = s < 0 ? 0 : 6, c1 = s < 0 ? 1 : 5;
            const lp = (A, k) => [A[c0][0], A[c0][1] + (A[c1][1] - A[c0][1]) * k, (A[c0][2] + (A[c1][2] - A[c0][2]) * k) * 1.012];
            BseN.quad(lp(A0, 0.38), lp(A1, 0.38), lp(A1, 0.78), lp(A0, 0.78), GLAS, undefined, [0, 0, 0]);
          }
          for (const s of [-1, 1]) { const A0 = r[1], A1 = r[r.length - 4]; boxN(BseN, (A0[3][0] + A1[3][0]) / 2, A0[3][1] + 0.08, s * 0.35, A1[3][0] - A0[3][0], 0.04, 0.04, TEAK, 0, 0, [0, 0, 2]); }
        }
        yield;
        // mast på ruffen, spridare, vant, förstag med rullfock, akterstag, bom med segelkapell
        const tM = 0.62, xM = S.P(tM, 1, 1)[0], yM = dY(tM, 0) + hR(tM) + 0.05, mh = 10.2, yT = yM + mh;
        BseN.add(CYL8, M(xM, yM, 0, 0.075, mh, 0.1), [0.8, 0.81, 0.83], [0, 0, 0]);
        BseN.add(LADA, M(xM, yM + mh * 0.6, 0, 0.05, 0.04, 1.75, 0, 0, 0), [0.8, 0.81, 0.83], [0, 0, 0]);
        for (const s of [-1, 1]) { const c = S.P(0.6, 1, s); reling(BseN, [c[0], c[1] + 0.05, c[2] * 0.97], [xM, yM + mh * 0.6, s * 0.86], 0.008, [0.35, 0.36, 0.38]); reling(BseN, [xM, yM + mh * 0.6, s * 0.86], [xM, yT - 0.4, 0], 0.008, [0.35, 0.36, 0.38]); reling(BseN, [c[0] - 0.3, c[1] + 0.05, c[2] * 0.95], [xM, yM + mh * 0.55, 0], 0.008, [0.35, 0.36, 0.38]); }
        const st = S.P(1, 1, 1), stv = [st[0] - 0.05, st[1] + 0.06, 0];
        reling(BseN, stv, [xM, yT - 0.25, 0], 0.008, [0.35, 0.36, 0.38]);
        BseN.add(TAPER2, MAB([stv[0] - 0.08, stv[1] + 0.25, 0], [xM + 0.25, yT - 0.6, 0], 0.06), [0.16, 0.24, 0.42], [0, 0, 0]);
        { const ak = S.P(0, 1, 1); reling(BseN, [ak[0] + 0.25, ak[1] + 0.05, 0], [xM, yT, 0], 0.008, [0.35, 0.36, 0.38]); }
        const yB = yM + 0.78, xB = S.P(0.1, 1, 1)[0];
        BseN.add(CYL8, MAB([xM - 0.05, yB, 0], [xB, yB + 0.05, 0], 0.055), [0.8, 0.81, 0.83], [0, 0, 0]);
        BseN.add(TAPER, MAB([xM - 0.12, yB + 0.1, 0], [xB + 0.3, yB + 0.12, 0], 0.17), [0.1, 0.2, 0.42], [0, 0, 0]);
        BseN.add(KLOT, M(xM, yT + 0.05, 0, 0.05, 0.05, 0.05), [1, 0.97, 0.88], [0, 1, 0]);
        // mantåg: stöttor längs relingen, två linor, förpulpit och akterpulpit
        { const sto = [0.07, 0.19, 0.31, 0.43, 0.55, 0.67, 0.79];
          for (const s of [-1, 1]) { let fore = null;
            for (const t of sto) { const p = S.P(t, 1, s), b = [p[0], p[1] + 0.02, p[2] * 0.96], tp = [b[0], b[1] + 0.62, b[2] * 0.985]; reling(BseN, b, tp, 0.013, ROSTF);
              if (fore) { reling(BseN, fore, tp, 0.006, [0.9, 0.9, 0.9]); reling(BseN, [fore[0], fore[1] - 0.3, fore[2]], [tp[0], tp[1] - 0.3, tp[2]], 0.006, [0.9, 0.9, 0.9]); }
              fore = tp; }
            const p8 = S.P(0.88, 1, s), pu = [p8[0], p8[1] + 0.64, p8[2] * 0.92];
            reling(BseN, fore, pu, 0.006, [0.9, 0.9, 0.9]); reling(BseN, [p8[0], p8[1], p8[2] * 0.95], pu, 0.016, ROSTF); reling(BseN, pu, [st[0] - 0.35, st[1] + 0.64, 0], 0.016, ROSTF);
            const pa = S.P(0.0, 1, s), pp = [pa[0] + 0.12, pa[1] + 0.64, pa[2] * 0.9]; reling(BseN, [pa[0] + 0.12, pa[1], pa[2] * 0.93], pp, 0.016, ROSTF); reling(BseN, pp, [pp[0], pp[1], 0], 0.016, ROSTF);
            reling(BseN, pp, (() => { const p = S.P(0.07, 1, s); return [p[0], p[1] + 0.64, p[2] * 0.946]; })(), 0.016, ROSTF);
          } }
        { const p = S.P(0.97, 1, 1); boxN(BseN, p[0], p[1] + 0.1, 0, 0.3, 0.12, 0.12, [0.3, 0.3, 0.32]); lanternor(BseN, 0, p[0] - 0.3, p[1] + 0.68, 0.18); }
        fendrar(BseN, S, [0.75, 0.55, 0.32]);
      }
      yield;

      // --- snipa: dubbelstävad, klinkbyggd (sju bord), oljad insida, durk, toftar, motorlåda, stävar, rorkult ---
      const snipaForm = { B: 1.32, fri: 0.6, sprang: 0.24, kol: 0.34, rake: 0.35, dubbel: true, rund: 0.6 };
      const BsnN = bygg(EXN);
      { const S = skrovN(BsnN, { ...snipaForm, klink: 7, hull: 3 }), NS = S.NS, yF = 0.06, OLJA = [0.56, 0.4, 0.25];
        S.inre(1, NS - 1, yF, OLJA, [0, 0, 2], 5, 0.955); S.durk(2, NS - 2, yF + 0.01, [0.62, 0.47, 0.32], [0, 0, 1]); S.kapa(0, NS, [0.42, 0.27, 0.16], [0, 0, 2], 0.955);
        for (const t of [0.3, 0.55, 0.78]) { const p = S.P(t, 1, 1); boxN(BsnN, p[0], p[1] - 0.18, 0, 0.26, 0.045, p[2] * 1.8, [0.6, 0.44, 0.28], 0, 0, [0, 0, 2]); }
        { const p = S.P(0.43, 1, 1); boxN(BsnN, p[0], yF + 0.28, 0, 0.75, 0.5, 0.66, [0.55, 0.4, 0.26], 0, 0, [0, 0, 2]); boxN(BsnN, p[0], yF + 0.55, 0, 0.8, 0.05, 0.72, [0.48, 0.34, 0.22], 0, 0, [0, 0, 2]); reling(BsnN, [p[0] - 0.2, yF + 0.55, 0.22], [p[0] - 0.2, yF + 0.95, 0.22], 0.025, [0.15, 0.15, 0.16]); }
        for (const t of [0, 1]) { const p = S.P(t, 1, 1), b = S.P(t, 0.15, 1), dx = t ? 1 : -1; BsnN.add(LADA, MAB([b[0], b[1], 0], [p[0] + dx * 0.05, p[1] + 0.14, 0], 1).multiply(new THREE.Matrix4().makeScale(0.07, 1, 0.06)).multiply(new THREE.Matrix4().makeTranslation(0, 0.5, 0)), [0.45, 0.3, 0.18], [0, 0, 2]); }
        { const p = S.P(0, 1, 1); boxN(BsnN, p[0] - 0.06, 0.1, 0, 0.32, 0.8, 0.05, [0.45, 0.3, 0.18], 0, 0, [0, 0, 2]); BsnN.add(LADA, MAB([p[0] - 0.05, p[1] + 0.12, 0], [p[0] + 0.9, p[1] + 0.25, 0], 1).multiply(new THREE.Matrix4().makeScale(0.045, 1, 0.045)).multiply(new THREE.Matrix4().makeTranslation(0, 0.5, 0)), [0.5, 0.35, 0.2], [0, 0, 2]); }
        fendrar(BsnN, S, [0.68, 0.36]);
      }
      // fjärrsnipan (bortom 60 m) med samma dubbelstävade form i låg upplösning
      const BsnF = bygg(EX);
      { const S = skrovN(BsnF, { ...snipaForm, NS: 10, K: 3, hull: 3 }); S.inre(1, 9, 0.06, [0.56, 0.4, 0.25], [0, 0, 0], 2, 0.955); S.durk(1, 9, 0.07, [0.6, 0.45, 0.3], [0, 0, 0]);
        for (const t of [0.3, 0.55, 0.78]) { const p = S.P(t, 1, 1); boxN(BsnF, p[0], p[1] - 0.18, 0, 0.26, 0.045, p[2] * 1.8, [0.6, 0.44, 0.28]); }
        { const p = S.P(0.43, 1, 1); boxN(BsnF, p[0], 0.34, 0, 0.75, 0.55, 0.66, [0.55, 0.4, 0.26]); } }
      yield;
      yield;
      const typer = [[Bmo, 'motorbat'], [Bse, 'segelbat'], [BsnF, 'snipa']];
      const SK = [0xffffff, 0xffffff, 0xffffff, 0xf2efe6, 0xffffff, 0x1d3a5f, 0xffffff, 0x2d4a3a, 0xffffff, 0xd8dde3, 0x7a1f1f, 0xffffff];
      MAT.bat = batMat('skrov');
      typer.forEach(([Bx, namn], typ) => {
        const lista = BAT.filter(b => b.typ === typ); if (!lista.length) return;
        const im = new THREE.InstancedMesh(Bx.geo(), MAT.bat, lista.length);
        const r = fro(300 + typ);
        lista.forEach((b, k) => {
          b.M = M(b.x, VY + 0.02, b.z, b.L / 7, b.L / 7, b.L / 7, b.rot); im.setMatrixAt(k, b.M);
          b.farg = typ === 2 ? (r() < 0.3 ? new THREE.Color(0.62, 0.42, 0.25).convertSRGBToLinear() : C([0xffffff, 0x6b8f9e, 0xb5462e, 0xe9e2d0][(r() * 4) | 0])) : C(SK[(r() * SK.length) | 0]);
          im.setColorAt(k, b.farg);
          ringar.push([b.x, b.z, b.L * 0.42]);
        });
        im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere();
        im.name = 'strand-' + namn; im.castShadow = true; im.receiveShadow = true; im.matrixAutoUpdate = false; im.userData.spegla = true;
        MAT['im' + typ] = im; MAT['lista' + typ] = lista;
        // närmodellen: samma instanser, visas för de närmaste båtarna (se lod())
        const nar = new THREE.InstancedMesh([BmoN, BseN, BsnN][typ].geo(), MAT.bat, lista.length);
        lista.forEach((b, k) => { nar.setMatrixAt(k, b.M); nar.setColorAt(k, b.farg); });
        nar.computeBoundingSphere(); nar.count = 0;
        nar.name = 'strand-' + namn + '-nara'; nar.castShadow = true; nar.receiveShadow = true; nar.matrixAutoUpdate = false; nar.userData.spegla = true;
        MAT['imN' + typ] = nar; tider['tri-nara-' + namn] = nar.geometry.index.count / 3;
      });
      // master: mast, spridare, bom med blått segelkapell, förstag och akterstag, ankarlanterna i toppen (lyser på natten)
      const Bma = bygg(EX), mh = 10.2;
      Bma.add(CYL6, M(0.9, 1.0, 0, 0.06, mh, 0.08), [0.82, 0.83, 0.85], [0, 0]);
      Bma.add(LADA, M(0.9, 1.0 + mh * 0.6, 0, 0.05, 0.04, 1.7), [0.8, 0.81, 0.83], [0, 0]);
      Bma.add(CYL6, MAB([0.9, 1.95, 0], [-2.6, 1.95, 0], 0.055), [0.8, 0.81, 0.83], [0, 0]);
      Bma.add(CYL8, MAB([0.75, 2.07, 0], [-2.5, 2.07, 0], 0.11), [0.12, 0.25, 0.48], [0, 0]);
      Bma.add(CYL6, MAB([0.9, 1.0 + mh, 0], [3.4, 0.95, 0], 0.012), [0.3, 0.3, 0.32], [0, 0]);
      Bma.add(CYL6, MAB([0.9, 1.0 + mh, 0], [-3.4, 1.0, 0], 0.012), [0.3, 0.3, 0.32], [0, 0]);
      for (const s of [-1, 1]) Bma.add(CYL6, MAB([0.9, 1.0 + mh * 0.88, 0], [0.75, 0.95, s * 1.12], 0.01), [0.3, 0.3, 0.32], [0, 0]);
      Bma.add(KLOT, M(0.9, 1.06 + mh, 0, 0.06, 0.06, 0.06), [1, 0.97, 0.88], [0, 1]);
      const seg = BAT.filter(b => b.typ === 1);
      if (seg.length) {
        const mi = new THREE.InstancedMesh(Bma.geo(), MAT.bat, seg.length);
        seg.forEach((b, k) => mi.setMatrixAt(k, M(b.x, VY + 0.02, b.z, b.L / 7, b.L / 7, b.L / 7, b.rot)));
        mi.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(seg.length * 3).fill(1), 3);
        mi.computeBoundingSphere(); mi.name = 'strand-master'; mi.castShadow = true; mi.matrixAutoUpdate = false; mi.userData.spegla = true;
        MAT.master = mi;
      }
    })());
    for (const k of ['im0', 'im1', 'im2', 'master', 'imN0', 'imN1', 'imN2']) await lagg(MAT[k]);
    // LOD: de närmaste båtarna (högst 18, inom 60 m från kameran, 64 m för att släppa) får närmodellen; övriga fjärrmodellen
    { const KP = new THREE.Vector3(), sist = new THREE.Vector3(1e9, 0, 0), invT = transform ? transform.clone().invert() : null, nara = new Set(), NMAX = 18;
      const seg = BAT.filter(b => b.typ === 1);
      lodF = (tvinga = false) => {
        if (!kamera) return;
        kamera.getWorldPosition(KP); if (invT) KP.applyMatrix4(invT);
        if (!tvinga && KP.distanceToSquared(sist) < 2.25) return; sist.copy(KP);
        const kand = [];
        for (const b of BAT) { const d = Math.hypot(b.x - KP.x, b.z - KP.z, KP.y - VY); if (d < (nara.has(b) ? 64 : 60)) kand.push([d, b]); }
        kand.sort((a, b) => a[0] - b[0]); nara.clear(); for (let q = 0; q < Math.min(NMAX, kand.length); q++) nara.add(kand[q][1]);
        for (let typ = 0; typ < 3; typ++) {
          const lista = MAT['lista' + typ], fj = MAT['im' + typ], nr = MAT['imN' + typ]; if (!lista) continue;
          let kf = 0, kn = 0;
          for (const b of lista) { if (nara.has(b)) { nr.setMatrixAt(kn, b.M); nr.setColorAt(kn++, b.farg); } else { fj.setMatrixAt(kf, b.M); fj.setColorAt(kf++, b.farg); } }
          fj.count = kf; nr.count = kn; fj.instanceMatrix.needsUpdate = nr.instanceMatrix.needsUpdate = true; fj.instanceColor.needsUpdate = nr.instanceColor.needsUpdate = true;
        }
        if (MAT.master) { let k = 0; for (const b of seg) if (!nara.has(b)) MAT.master.setMatrixAt(k++, b.M); MAT.master.count = k; MAT.master.instanceMatrix.needsUpdate = true; }
        ut.narbatar = nara.size;
      };
      lodF(true);
    }
    // ekor (Fab, "Wooden Boat 1 JFG" av JamyzGenius, CC BY 4.0) förtöjda längs bryggornas landfästen
    { const g = await ekaP; let geo = null, map = null;
      if (g) g.scene.traverse(o => { if (o.isMesh && !geo) { geo = o.geometry; map = o.material && o.material.map; } });
      if (geo) {
        if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = ANISO; }
        const pl = [], r = fro(515);
        for (const b of BRY) for (const [ax, az, ux, uz] of [[b.x0, b.z0, b.ux, b.uz], [b.x1, b.z1, -b.ux, -b.uz]]) {
          if (pl.length >= 6 || !landVid(ax - ux * 3, az - uz * 3) && !landVid(ax, az)) continue;
          for (const s2 of [1, -1]) {
            const d = 4 + r() * 3, x = ax + ux * d - uz * s2 * (b.hb + 0.95), z = az + uz * d + ux * s2 * (b.hb + 0.95);
            if (pl.length >= 6 || djupVid(x, z) < 0.3 || batAv(x, z) < 2.5 || framfor(x, z) || iUte(x, z, 4)) continue;
            pl.push(M(x, VY - 0.12, z, 1, 1, 1, Math.atan2(ux, uz) + (r() - 0.5) * 0.1)); ringar.push([x, z, 1.5]); break;
          }
        }
        if (pl.length) {
          const m = new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
          m.onBeforeCompile = s => gungV(s); m.customProgramCacheKey = () => 'radhus-sjo-eka';
          const im = new THREE.InstancedMesh(geo, m, pl.length); pl.forEach((q, k) => im.setMatrixAt(k, q)); im.computeBoundingSphere();
          im.name = 'strand-ekor'; im.castShadow = true; im.receiveShadow = true; im.matrixAutoUpdate = false; im.userData.spegla = true;
          tider.ekor = pl.length; await lagg(im);
        }
      }
    }

    /* ---------- stenar: naturliga stränder (rundade block, halvt i vattnet), stenskoning vid kajerna nära raden ---------- */
    const DYN = [];
    // kaj (stenskoning, grus) bara vid radens egen kaj; alla andra stränder (även där en brygga går ut) är sandstränder
    const kajNara = (x, z) => avMitt(x, z) < 70;
    // skum runt en sten bara när den står helt ute i vattnet (inte på land, inte halvt uppe i vattenbrynet)
    const ute = st => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a2, b2]) => djupVid(st.x + a2 * (st.s + 0.6), st.z + b2 * (st.s + 0.6)) > 0.3);
    const STEN = [], klung = [];   // { x, y, z, s, sy, ry, kantig }; klung: stengruppernas mitt
    await kor('stenar', (function* () {
      const r = fro(777);
      let n = 0;
      for (const p of strand) {
        if (++n % 64 === 0) yield;
        if (bryAv(p.x, p.z).d < 2.5 || batAv(p.x, p.z) < 1.5) continue;
        const dm = avMitt(p.x, p.z);
        const ci = Math.max(0, Math.min(NG - 1, Math.floor((p.x - p.nx * 3 - X0) / CS))), cj = Math.max(0, Math.min(NG - 1, Math.floor((p.z - p.nz * 3 - Z0) / CS)));
        let vagNara = false; for (let k = 1; k <= 25 && !vagNara; k += 2) if (vagMask(p.x - p.nx * k, p.z - p.nz * k) || vagMask(p.x + p.nx * k, p.z + p.nz * k)) vagNara = true;
        if (p.nat || vagNara || natSite(cj * NG + ci) || !kajNara(p.x, p.z)) {
          // naturliga stränder: stenarna ligger i grupper (ett större block och några mindre runt det, halvt nersjunkna i
          // sanden eller ute i vattnet), med glesa enstaka småstenar emellan; aldrig ett pärlband längs kanten
          const tat = falt(p.x * 1.3, p.z * 1.3, 1);
          if (r() < 0.08 * (0.4 + tat) && !klung.some(([kx, kz]) => Math.hypot(kx - p.x, kz - p.z) < 12)) {
            klung.push([p.x, p.z]);
            const n = 2 + (Math.pow(r(), 1.4) * 8 | 0), tx = p.nz, tz = -p.nx, u0 = (r() - 0.45) * 3;
            for (let q = 0; q < n; q++) {
              const ang = r() * 6.283, rad = q === 0 ? 0 : 0.6 + Math.pow(r(), 0.8) * (1.2 + n * 0.3);
              const u = u0 + Math.sin(ang) * rad * 0.7, v = Math.cos(ang) * rad, x = p.x + p.nx * u + tx * v, z = p.z + p.nz * u + tz * v;
              const s = q === 0 ? 0.45 + r() * 0.55 : 0.12 + Math.pow(r(), 2.2) * 0.45;
              const gy = ytaH(x, z), dj = VY - gy;
              if (dj > s * 0.9 || gy > VY + 0.3 || bryAv(x, z).d < 1.5 || vagMask(x, z)) continue;   // aldrig uppe på gräset eller gatan
              const sy = s * (0.45 + r() * 0.35), sj = 0.3 + r() * 0.22;
              STEN.push({ x, z, y: gy + sy * (1 - sj * 2), s, sy, ry: r() * 6.28, kantig: false, dm });
            }
          } else if (r() < 0.05) {
            const u = -2.5 + r() * 6, x = p.x + p.nx * u + (r() - 0.5) * 2 * p.nz, z = p.z + p.nz * u - (r() - 0.5) * 2 * p.nx, s = 0.1 + r() * 0.2, gy = ytaH(x, z);
            if (VY - gy < s * 0.9 && gy < VY + 0.3 && !vagMask(x, z)) { const sy = s * 0.6; STEN.push({ x, z, y: gy + sy * 0.3, s, sy, ry: r() * 6.28, kantig: false, dm }); }
          }
        } else if (dm < 140 && falt(p.x * 0.6 + 11, p.z * 0.6, 1) > 0.56) {
          // kajer: stenskoning i sammanhängande sträckor (tät, i flera storlekar), inte en sten per meter längs hela kanten
          for (let q = 0; q < 2; q++) {
            if (r() > 0.8) continue;
            const u = -0.8 + r() * 2.8, v = (r() - 0.5) * 1.2, x = p.x + p.nx * u + p.nz * v, z = p.z + p.nz * u - p.nx * v, gy = ytaH(x, z), s = 0.25 + Math.pow(r(), 1.5) * 0.5, sy = s * (0.55 + r() * 0.2);
            STEN.push({ x, z, y: gy + sy * 0.35, s, sy, ry: r() * 6.28, kantig: true, dm });
          }
        }
      }
      // (sjö) inga stenar mot bryggor eller båtar: minst 4 m fritt räknat från stenens kant (fotostenarna skalas upp 1,8 ×)
      for (let q = STEN.length - 1; q >= 0; q--) { const st = STEN[q], rr = st.s * 2; if (bryAv(st.x, st.z).d < 4 + rr || batAv(st.x, st.z) < 3 + rr) STEN.splice(q, 1); }
      tider.stenar = STEN.length;
    })());
    // de största stenarna närmast raden blir fotoskannade (Poly Haven), resten procedurella granitblock
    const [g07, g09, gS1, gBoj, gMark] = await glbP;
    const phGeo = gl => { if (!gl) return null; gl.scene.updateMatrixWorld(true); let o = null; gl.scene.traverse(c => { if (c.isMesh && !o) o = c; }); if (!o) return null; const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(o.geometry.attributes)) { const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } if (o.geometry.index) g.setIndex(o.geometry.index.clone()); g.applyMatrix4(o.matrixWorld); g.computeBoundingBox(); const bb = g.boundingBox, b = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z); g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.scale(1 / b, 1 / b, 1 / b); g.computeBoundingBox(); return { g, m: o.material, h: g.boundingBox.max.y }; };
    const PHS = [phGeo(g07), phGeo(g09), phGeo(gS1)];
    const phPlats = [[], [], []];
    { const st = STEN.filter(s => !s.kantig && s.s > 0.55).sort((a, b) => a.dm - b.dm), max = [2, 2, 0];
      let k = 0; for (const s of st) { const t = k % 3; if (PHS[t] && phPlats[t].length < max[t]) { phPlats[t].push(s); s.ph = true; } k++; if (phPlats.every((l, i) => !PHS[i] || l.length >= max[i])) break; } }
    MAT.sten = vat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'sten', { tri: tGran, alg: 0.55, mork: 0.45 });
    await kor('stenar-nat', (function* () {
      const KANT = [0, 1, 2, 3].map(v => {
        const g = new THREE.BoxGeometry(2, 2, 2, 3, 2, 3), p = g.attributes.position, rr = fro(900 + v), q = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const l = Math.pow(Math.abs(q.x) ** 4 + Math.abs(q.y) ** 4 + Math.abs(q.z) ** 4, 0.25); q.multiplyScalar(1 / l); p.setXYZ(i, q.x, q.y, q.z); }
        const pl = []; for (let k = 0, n = 5 + (rr() * 3 | 0); k < n; k++) { const a = rr() * 6.283, b = (rr() - 0.3) * 1.4; pl.push([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), 0.6 + rr() * 0.25]); }
        for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); for (const [a, b, c, d] of pl) { const t = q.x * a + q.y * b + q.z * c; if (t > d) q.set(q.x - (t - d) * a, q.y - (t - d) * b, q.z - (t - d) * c); } p.setXYZ(i, q.x, q.y, q.z); }
        g.deleteAttribute('uv'); const m = new THREE.BufferGeometry(); m.setAttribute('position', g.attributes.position); m.setIndex(g.index);
        const ut2 = m.toNonIndexed(); ut2.computeVertexNormals();
        // mjuka normaler (rundade block) för de naturliga stenarna
        const mj = new THREE.SphereGeometry(1, 8, 5), pp = mj.attributes.position; for (let i = 0; i < pp.count; i++) { q.fromBufferAttribute(pp, i); const k = 1 + 0.16 * Math.sin(q.x * 3.1 + v) * Math.cos(q.z * 2.7 - v) + 0.08 * Math.sin(q.y * 4.3 + v * 2); pp.setXYZ(i, q.x * k, q.y * k * 0.92, q.z * k); } mj.computeVertexNormals(); mj.deleteAttribute('uv');
        return { kant: ut2, rund: mj };
      });
      const Bs = bygg(), r = fro(55); let nst = 0;
      for (const s of STEN) {
        if (s.ph) continue;
        const v = KANT[(r() * 4) | 0], g = s.kantig ? v.kant : v.rund, FARG = [[0.56, 0.54, 0.52], [0.44, 0.43, 0.42], [0.63, 0.6, 0.56], [0.6, 0.49, 0.44], [0.36, 0.35, 0.34], [0.55, 0.5, 0.44]], rod = FARG[(r() * FARG.length) | 0].map(q => q * (0.88 + r() * 0.2));
        Bs.add(g, M(s.x, s.y, s.z, s.s * (0.9 + r() * 0.35), s.sy, s.s * (0.75 + r() * 0.35), s.ry, (r() - 0.5) * 0.25, (r() - 0.5) * 0.25), (lx, ly, lz, wx, wy, wz) => {
          const lav = mjuk(0.55, 0.85, falt(wx * 9, wz * 9 + wy * 5, 1)) * mjuk(0.2, 0.9, ly) * (wy > VY + 0.3 ? 0.5 : 0);
          const c = rod.map(q => q * (0.72 + 0.3 * (0.5 + 0.5 * ly)));
          return [c[0] + (0.66 - c[0]) * lav, c[1] + (0.68 - c[1]) * lav, c[2] + (0.6 - c[2]) * lav];
        });
        if (s.y - s.sy < VY && s.y + s.sy > VY && ute(s)) { if (s.s > 0.9) ringar.push([s.x, s.z, s.s * 0.85]); if (s.dm < 200) stampla(s.x, s.z, s.s * 0.8, 0.8); }
        if (++nst % 60 === 0) yield;
      }
      MAT.stenNat = nat(Bs, MAT.sten, 'strand-stenar');
      djupTex.needsUpdate = true;
    })());
    await lagg(MAT.stenNat);
    // strandremsan: ett band längs den jämna strandlinjen (nivåkurvan G = 0, se 'jamn-falt'), utjämnad (Chaikin) och
    // omsamplad var 1,2 m. Tvärs bandet: från 1,4 m ute i vattnet (vattenbrynet blir en mjuk kurva) till 5–10 m upp på
    // land, där det tonar ut med en oregelbunden kant över kartans trappsteg. Grus, sand och torrt gräs vid naturliga
    // stränder, stenkross vid kajerna. Bredden inåt land begränsas av kurvans krökning (inga veck i innerkurvor).
    {
      // (DYN: platser för strandråg i övergången sand–gräs, se 'gras')
      // sand och grus: Poly Haven coast_sand_01 / gravel (CC0, samma som Bygg online), samplade i världens xz i två skalor
      // (ingen synlig upprepning); sanden får vindrippel i ljus och normal, blir mörkare och blankare i vattenbrynet (aVat)
      const [tSand, tGrus] = await Promise.all(['tex/sand-diff.webp', 'tex/grus-diff.webp'].map(u => tl(u).catch(() => null)));
      MAT.remsa = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.94, metalness: 0, envMapIntensity: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      MAT.remsa.onBeforeCompile = sh => {
        sh.uniforms.tSand = { value: tSand }; sh.uniforms.tGrus = { value: tGrus };
        sh.vertexShader = `attribute float aVat;
attribute float aGrus;
varying float vVat;
varying float vGrus;
varying vec3 vVw;
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vVat = aVat; vGrus = aGrus; vVw = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
        sh.fragmentShader = `uniform sampler2D tSand;
uniform sampler2D tGrus;
varying float vVat;
varying float vGrus;
varying vec3 vVw;
` + sh.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 pw = vVw.xz; float avst = length( cameraPosition - vVw );
          vec3 sa = pow( texture2D( tSand, pw * 0.31 ).rgb, vec3( 2.2 ) ), sb = pow( texture2D( tSand, mat2( 0.8, -0.6, 0.6, 0.8 ) * pw * 0.083 + 0.37 ).rgb, vec3( 2.2 ) );
          vec3 sand = mix( sa, sb, 0.4 ), grus = pow( texture2D( tGrus, pw * 0.42 ).rgb, vec3( 2.2 ) );
          vec3 det = mix( sand * 1.55, grus * 1.25, vGrus );   // texturens egen färg (medel ≈ 0,23 0,18 0,11 linjärt)
          float rip = sin( dot( pw, vec2( 0.83, 0.55 ) ) * 6.5 + 2.2 * sin( pw.x * 0.29 + pw.y * 0.41 ) + 1.3 * sin( pw.y * 0.73 - pw.x * 0.21 ) );
          float ripF = ( 1.0 - vGrus ) * ( 1.0 - smoothstep( 25.0, 55.0, avst ) ) * smoothstep( 0.15, 0.6, 1.0 - vVat );
          diffuseColor.rgb *= det * ( 1.0 + 0.05 * rip * ripF );
          diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.5, 0.5, 0.53 ), vVat );`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 roughnessFactor = mix( roughnessFactor, 0.32, vVat );`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 g = vec2( 0.83, 0.55 ) * cos( dot( vVw.xz, vec2( 0.83, 0.55 ) ) * 6.5 + 2.2 * sin( vVw.x * 0.29 + vVw.z * 0.41 ) + 1.3 * sin( vVw.z * 0.73 - vVw.x * 0.21 ) ) * 0.16 * ripF;
            normal = normalize( normal + ( viewMatrix * vec4( -g.x, 0.0, -g.y, 0.0 ) ).xyz ); }`);
        // ripF behövs i normal_fragment_maps: räknas om där (deklareras globalt i color_fragment-blocket ovan)
      };
      MAT.remsa.customProgramCacheKey = () => 'radhus-sjo-remsa';
      const pos = [], col = [], idx = [], aVat = [], aGrus = [], r3 = fro(4242);
      const Gv = (x, z) => { const fi = Math.min(NG - 1.001, Math.max(0, (x - X0) / CS - 0.5)), fj = Math.min(NG - 1.001, Math.max(0, (z - Z0) / CS - 0.5)), i = Math.floor(fi), j = Math.floor(fj), fx = fi - i, fy = fj - j, k = j * NG + i; return (G[k] * (1 - fx) + G[k + 1] * fx) * (1 - fy) + (G[k + NG] * (1 - fx) + G[k + NG + 1] * fx) * fy; };
      const kurvor = [];
      await kor('remsa-kurva', (function* () {
        // marching squares: kantpunkter (id = ruta·2 + 0 vågrät / 1 lodrät) och grannar
        const ept = new Map(), nb = new Map();
        const pkt = (id, ka, kb, xa, za, xb, zb) => { if (!ept.has(id)) { const t = G[ka] / (G[ka] - G[kb]); ept.set(id, [xa + (xb - xa) * t, za + (zb - za) * t]); } return id; };
        const led = (e1, e2) => { (nb.get(e1) || nb.set(e1, []).get(e1)).push(e2); (nb.get(e2) || nb.set(e2, []).get(e2)).push(e1); };
        for (let j = 2; j < NG - 3; j++) {
          for (let i = 2; i < NG - 3; i++) {
            const k0 = j * NG + i, k1 = k0 + 1, k2 = k0 + NG + 1, k3 = k0 + NG;
            const s0 = G[k0] > 0, s1 = G[k1] > 0, s2 = G[k2] > 0, s3 = G[k3] > 0;
            if (s0 === s1 && s1 === s2 && s2 === s3) continue;
            if (utes[k0] || utes[k1] || utes[k2] || utes[k3]) continue;
            const x0 = cellX(i), z0 = cellZ(j), x1 = x0 + CS, z1 = z0 + CS;
            if (avMitt(x0, z0) > RADIE + 12) continue;
            const E = [];
            const eB = s0 !== s1 ? pkt(k0 * 2, k0, k1, x0, z0, x1, z0) : -1, eR = s1 !== s2 ? pkt(k1 * 2 + 1, k1, k2, x1, z0, x1, z1) : -1;
            const eT = s3 !== s2 ? pkt(k3 * 2, k3, k2, x0, z1, x1, z1) : -1, eL = s0 !== s3 ? pkt(k0 * 2 + 1, k0, k3, x0, z0, x0, z1) : -1;
            for (const e of [eB, eR, eT, eL]) if (e >= 0) E.push(e);
            if (E.length === 2) led(E[0], E[1]);
            else if (E.length === 4) { const c = (G[k0] + G[k1] + G[k2] + G[k3]) > 0; if (c === s0) { led(eB, eR); led(eT, eL); } else { led(eB, eL); led(eR, eT); } }
          }
          if (!(j & 31)) yield;
        }
        // kedja ihop kantpunkterna till linjer (öppna först, sedan slingor)
        const sedd = new Set();
        const folj = (start) => { const L = [start]; sedd.add(start); let prev = -1, cur = start; for (;;) { const n = (nb.get(cur) || []).find(e => e !== prev && !sedd.has(e)); if (n === undefined) break; L.push(n); sedd.add(n); prev = cur; cur = n; } return L; };
        const linjer = [];
        let nn = 0;
        for (const [e, l] of nb) { if (l.length === 1 && !sedd.has(e)) linjer.push({ id: folj(e), sluten: false }); if (!(++nn & 4095)) yield; }
        for (const e of nb.keys()) { if (!sedd.has(e)) linjer.push({ id: folj(e), sluten: true }); if (!(++nn & 4095)) yield; }
        yield;
        for (const { id, sluten } of linjer) {
          let P = id.map(e => ept.get(e));
          if (P.length < 6) continue;
          for (let it = 0; it < 3; it++) {   // Chaikin
            const Q = sluten ? [] : [P[0]], n = P.length;
            for (let q = 0; q < (sluten ? n : n - 1); q++) { const a2 = P[q], b2 = P[(q + 1) % n]; Q.push([a2[0] * 0.75 + b2[0] * 0.25, a2[1] * 0.75 + b2[1] * 0.25], [a2[0] * 0.25 + b2[0] * 0.75, a2[1] * 0.25 + b2[1] * 0.75]); }
            if (!sluten) Q.push(P[n - 1]); P = Q;
          }
          // omsampling var ~1,2 m
          const cum = [0]; for (let q = 1; q < P.length + (sluten ? 1 : 0); q++) { const a2 = P[q - 1], b2 = P[q % P.length]; cum.push(cum[q - 1] + Math.hypot(b2[0] - a2[0], b2[1] - a2[1])); }
          const Lt = cum[cum.length - 1]; if (Lt < 8) continue;
          const n = Math.max(4, Math.round(Lt / 1.2)), R = []; let q = 0;
          for (let m = 0; m < (sluten ? n : n + 1); m++) { const d = Lt * m / n; while (q < cum.length - 2 && cum[q + 1] < d) q++; const a2 = P[q % P.length], b2 = P[(q + 1) % P.length], t = (d - cum[q]) / Math.max(1e-6, cum[q + 1] - cum[q]); R.push([a2[0] + (b2[0] - a2[0]) * t, a2[1] + (b2[1] - a2[1]) * t, d]); }
          kurvor.push({ P: R, sluten });
          yield;
        }
      })());
      const O = [-1.4, -0.3, 0.3, 1.2, 2.5, 4.2, 6.2, 8.0, 9.6], NC = O.length, A = [1, 1, 1, 1, 1, 1, 0.85, 0.4, 0];
      await kor('remsa', (function* () {
        for (const { P, sluten } of kurvor) {
          const n = P.length, at = q => P[sluten ? (q + n) % n : Math.max(0, Math.min(n - 1, q))], Ltot = P[n - 1][2];
          // tangent, normal (inåt land), krökning, naturlig strand
          const T = [], Nn = [], kap = [], nt = [];
          for (let q = 0; q < n; q++) { const a2 = at(q - 1), b2 = at(q + 1), dx = b2[0] - a2[0], dz = b2[1] - a2[1], l = Math.hypot(dx, dz) || 1; T.push([dx / l, dz / l]); }
          let tecken = 0; for (let q = 0; q < n; q += 3) { const [x, z] = P[q], nx = -T[q][1], nz = T[q][0]; tecken += Gv(x + nx * 1.5, z + nz * 1.5) - Gv(x - nx * 1.5, z - nz * 1.5); }
          const sg = tecken >= 0 ? 1 : -1;
          for (let q = 0; q < n; q++) Nn.push([-T[q][1] * sg, T[q][0] * sg]);
          for (let q = 0; q < n; q++) {
            const t0 = T[(sluten ? (q - 1 + n) % n : Math.max(0, q - 1))], t1 = T[(sluten ? (q + 1) % n : Math.min(n - 1, q + 1))];
            const cr = (t0[0] * t1[1] - t0[1] * t1[0]) * sg, dot = t0[0] * t1[0] + t0[1] * t1[1], kk = Math.atan2(cr, dot) / 2.4;   // + = böjer in mot land
            kap.push(kk);
            const [x, z] = P[q], i = Math.max(0, Math.min(NG - 1, Math.floor((x + Nn[q][0] * 3 - X0) / CS))), j = Math.max(0, Math.min(NG - 1, Math.floor((z + Nn[q][1] * 3 - Z0) / CS)));
            nt.push(natSite(j * NG + i) || gron(x + Nn[q][0] * 4, z + Nn[q][1] * 4) || !kajNara(x, z) ? 1 : 0);
          }
          // hur långt inåt land kartans strandgrus (gråbeige, inte grönt, inte asfalt eller tak) räcker: sanden täcker det
          const sandIn = [];
          for (let q = 0; q < n; q++) { const [x, z] = P[q], [nx, nz] = Nn[q]; let d = 0;
            for (let k = 2; k <= 26; k += 1.5) { const [cr, cg, cb] = ut.basRgb(x + nx * k, z + nz * k), l = (cr + cg + cb) / 3; if (cg - Math.max(cr, cb) > 9 || l < 98 || l > 195 || cb - cr > 22) break; d = k; }
            sandIn.push(d); }
          const maxIn = [], maxUt = [], ntf = [];
          for (let q = 0; q < n; q++) {
            let mi = 99, mu = 99, sn = 0, c = 0;
            for (let w = -5; w <= 5; w++) { const qq = sluten ? (q + w + n) % n : q + w; if (qq < 0 || qq >= n) continue; const kk = kap[qq]; if (kk > 0.005) mi = Math.min(mi, 0.85 / kk); if (kk < -0.005) mu = Math.min(mu, 0.85 / -kk); sn += nt[qq]; c++; }
            maxIn.push(mi); maxUt.push(mu); ntf.push(sn / c);
          }
          // hur långt in sanden får gå: till 0,3 m före gatans trottoar/kantsten (vagMask)
          const tillVag = [];
          for (let q = 0; q < n; q++) { const [x, z] = P[q], [nx, nz] = Nn[q]; let d = 99; for (let k = 0.3; k <= 22; k += 0.5) if (vagMask(x + nx * k, z + nz * k)) { d = k; break; } tillVag.push(d); }
          for (let r = 0; r < 2; r++) for (let q = 0; q < n; q++) { let m2 = tillVag[q]; for (let w = -2; w <= 2; w++) { const qq = sluten ? (q + w + n) % n : q + w; if (qq >= 0 && qq < n) m2 = Math.min(m2, tillVag[qq] + Math.abs(w) * 0.6); } tillVag[q] = m2; }
          const karna = []; for (let q = 0; q < n; q++) { let m2 = 0, c = 0; for (let w = -4; w <= 4; w++) { const qq = sluten ? (q + w + n) % n : q + w; if (qq < 0 || qq >= n) continue; m2 += sandIn[qq]; c++; } karna.push(m2 / c); }
          // bandets punkter
          const bas = pos.length / 3;
          for (let q = 0; q < n; q++) {
            const [cx, cz, sArc] = P[q], [nx, nz] = Nn[q], f1 = tillVag[q] < 30 ? 1 : ntf[q];   // vid en gata: alltid naturlig sandstrand ända fram till kantstenen (aldrig kajens gråa remsa)
            const wn = 0.5 + 0.5 * Math.sin(sArc * 0.19 + cx * 0.01) * Math.sin(sArc * 0.071 + 1.3 + cz * 0.01);
            const wS = Math.min((0.55 + 0.45 * f1) * (0.78 + 0.44 * wn), maxIn[q] / O[NC - 1]), wU = Math.min(1, maxUt[q] / 1.4);
            const lut = 0.35 + (0.12 - 0.35) * f1;
            const core = Math.max(O[5] * wS, Math.min(karna[q] * f1, maxIn[q] - 5.6)), FADE = [0, 0, 0, 0, 0, 0, 2.0, 3.8, 5.4];
            for (let c = 0; c < NC; c++) {
              // vid en gata trycks hela bandet ihop (samma ordning och tona ut som annars) så att ytterkanten hamnar 0,3 m före trottoaren:
              // inga ihopklämda trianglar (sågtand) och ingen ogenomskinlig grågrön rand
              const oR = c2 => O[c2] < 0 ? O[c2] * wU : c2 >= 5 ? core + FADE[c2] : Math.min(O[c2] * wS, core * O[c2] / O[5]);
              const o0 = oR(c), oMx = oR(NC - 1), sk = oMx > tillVag[q] - 0.3 ? Math.max(0.02, tillVag[q] - 0.3) / oMx : 1, vagN = false;
              const o = o0 > 0 ? o0 * sk : o0, x = cx + nx * o, z = cz + nz * o;
              const pr = VY - 0.02 + lut * o, y = o <= 0 ? pr : Math.max(ytaH(x, z) + 0.035, Math.min(MARK_Y + 0.035, pr));
              pos.push(x, y, z);
              // nyans (texturen bär färgen): sanden ljusnar uppåt stranden, torrt strandgräs och grus i övergången mot marken,
              // fläckvis grus; kanten mot kartans mark är oregelbunden (fläckig alfa) – inget enhetligt band
              const f = falt(x * 1.9, z * 1.9 - 2, 1), fl = mjuk(0.42, 0.68, falt(x * 0.9 + 7, z * 0.9, 1)), up = o / Math.max(1, wS);
              const mx = (a2, b2, t) => a2.map((v, k) => v + (b2[k] - v) * t);
              let cn = mx([1.0, 0.91, 0.76], [1.08, 0.98, 0.82], mjuk(0.3, 2.5, o));   // varm sand (inte gråvit)
              cn = mx(cn, [0.86, 0.88, 0.64], mjuk(-1.5, 3.5, o - core) * (0.45 + 0.4 * f));
              const col3 = cn;   // alltid sandens ton (den gråa kajremsan såg ut som en betongkil vid kajerna)
              const al0 = sk < 1 ? 1 : A[c] < 1 ? Math.min(1, A[c] * (0.75 + 0.5 * falt(sArc * 0.08 + 3, cx * 0.02, 1))) : 1;
              const al = al0 * (sluten ? 1 : mjuk(0, 7, Math.min(sArc, Ltot - sArc)));   // (sjö) öppna ändar (vid kajhörnen) tonar in, ingen rak kant   // vid gatan: sand ända fram, skarp kant mot kantstenen; annars mjuk, långvågig kant (ingen sågtand)
              col.push(col3[0] ** 2.2, col3[1] ** 2.2, col3[2] ** 2.2, al);
              aVat.push(1 - mjuk(0.15, 2.0 + 0.9 * wn, o));   // (sjö) våt sand: ett synligt band på 2–3 m
              aGrus.push(0);   // (inget grått stenkross: fläckarna såg ut som smuts på gräset och sanden)
              if (c === 6 && f1 > 0.6 && (q & 1) && r3() < 0.55 * fl + 0.15) DYN.push([x, y, z, nx, nz, wS]);
            }
          }
          const segs = sluten ? n : n - 1;
          for (let q = 0; q < segs; q++) {
            const q1 = (q + 1) % n;
            for (let c = 0; c < NC - 1; c++) {
              const a2 = bas + q * NC + c, b2 = a2 + 1, d2 = bas + q1 * NC + c, c2 = d2 + 1;
              if (sg > 0) idx.push(a2, b2, c2, a2, c2, d2); else idx.push(a2, c2, b2, a2, d2, c2);
            }
          }
          yield;
        }
      })());
      if (idx.length) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('aVat', new THREE.Float32BufferAttribute(aVat, 1)); g.setAttribute('aGrus', new THREE.Float32BufferAttribute(aGrus, 1));
        g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
        const o = new THREE.Mesh(g, MAT.remsa); o.name = 'strand-remsa'; o.receiveShadow = true; o.matrixAutoUpdate = false; o.renderOrder = 1; o.userData.spegla = true;
        tider.remsa = idx.length / 3;
        await lagg(o);
      }
      // (sjö) kajhörnens sandstrand (se hornH): samma sand, våta band och mjuka kanter som remsan
      if (!transform) {
        const P2 = [], C2 = [], V2 = [], G2 = [], I2 = [], DX = 0.5, NU = 64, NZ = 46;
        for (const [xe, sgn] of XH) {
          const bas = P2.length / 3;
          for (let b2 = 0; b2 < NZ; b2++) for (let a2 = 0; a2 < NU; a2++) {
            const u = -5.5 + a2 * DX, z = ZK1 - 7 + b2 * DX, x = xe + sgn * u, hh = hornH(x, z);
            P2.push(x, hh.h + 0.012, z);
            const sv = hh.s, kant = 0.7 * Math.sin(x * 0.9 + z * 0.4) * Math.sin(x * 0.31 - z * 0.77 + 1.3) + 0.4 * Math.sin(x * 2.1 - z * 1.7);
            let cn = [1.0, 0.91, 0.76].map((q, k) => q + ([1.08, 0.98, 0.82][k] - q) * mjuk(0.3, 2.5, sv));
            const al = (1 - mjuk(6.2, 8.2, sv + kant)) * (1 - mjuk(16, 24, u + kant * 2)) * (z > ZK1 + 0.1 ? 1 : mjuk(-0.4, 1.2, u + 0.5 * kant));   // bakom kajen (gräsmattan vid promenadens ände): ingen sand
            C2.push(cn[0] ** 2.2, cn[1] ** 2.2, cn[2] ** 2.2, al);
            V2.push(1 - mjuk(0.15, 2.3, sv)); G2.push(0);
          }
          for (let b2 = 0; b2 < NZ - 1; b2++) for (let a2 = 0; a2 < NU - 1; a2++) {
            const i00 = bas + b2 * NU + a2, i10 = i00 + 1, i01 = i00 + NU, i11 = i01 + 1;
            if (sgn > 0) I2.push(i00, i01, i10, i10, i01, i11); else I2.push(i00, i10, i01, i10, i11, i01);
          }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C2, 4));
        g.setAttribute('aVat', new THREE.Float32BufferAttribute(V2, 1)); g.setAttribute('aGrus', new THREE.Float32BufferAttribute(G2, 1));
        g.setIndex(I2); g.computeVertexNormals(); g.computeBoundingSphere();
        const o = new THREE.Mesh(g, MAT.remsa); o.name = 'strand-kajhorn'; o.receiveShadow = true; o.matrixAutoUpdate = false; o.renderOrder = 1; o.userData.spegla = true;
        await lagg(o);
      }
    }
    for (let t = 0; t < 3; t++) {
      const ph = PHS[t], pl = phPlats[t]; if (!ph || !pl.length) continue;
      const m = ph.m.clone(); m.envMapIntensity = 0.8; if (m.normalScale) m.normalScale.multiplyScalar(0.7); vat(m, 'ph' + t, { alg: 0.5, mork: 0.4 });
      const im = new THREE.InstancedMesh(ph.g, m, pl.length);
      pl.forEach((s, k) => { const sk = s.s * 1.8, hh = ph.h * sk; im.setMatrixAt(k, M(s.x, Math.max(s.y - s.sy, ytaH(s.x, s.z) - hh * 0.3), s.z, sk, sk, sk, s.ry)); if (s.y - s.sy < VY && ute(s)) ringar.push([s.x, s.z, s.s * 0.9]); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.name = 'strand-phsten' + t; im.castShadow = true; im.receiveShadow = true; im.matrixAutoUpdate = false; im.userData.spegla = true;
      await lagg(im);
    }

    /* ---------- vass i grunda vikar, näckrosor utanför, strandgräs, ängsblommor och lupiner på land ---------- */
    const raw = P => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
    const STRA = (() => { const Y = [0, 0.3, 0.58, 0.82, 1], w = y => 0.5 * (1 - y * 0.75) * (y < 1 ? 1 : 0), b = y => 0.06 * y * y, P = []; for (let k = 0; k < 4; k++) { const y0 = Y[k], y1 = Y[k + 1], a0 = w(y0), a1 = w(y1); P.push(-a0, y0, b(y0), a0, y0, b(y0), a1, y1, b(y1)); if (a1 > 0) P.push(-a0, y0, b(y0), a1, y1, b(y1), -a1, y1, b(y1)); } return raw(P); })();
    const VBLAD = raw([0, 0, -0.5, 0, 0, 0.5, 0.5, 0.2, 0.32, 0, 0, -0.5, 0.5, 0.2, 0.32, 0.5, 0.2, -0.32, 0.5, 0.2, -0.32, 0.5, 0.2, 0.32, 1, 0.02, 0]);
    const VIPPA = raw([0, 0, 0, 0.5, 0.4, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, -0.5, 0.4, 0, 0, 0, 0, 0, 0.4, 0.5, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0.4, -0.5]);
    const BLAD = new THREE.CircleGeometry(1, 9, 0.35, Math.PI * 2 - 0.35).rotateX(-Math.PI / 2);
    const STJ = (() => { const P = []; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, b = a + 0.5236; P.push(0, 0, 0, Math.cos(a), 0, Math.sin(a), Math.cos(b) * 0.35, 0, Math.sin(b) * 0.35, 0, 0, 0, Math.cos(b) * 0.35, 0, Math.sin(b) * 0.35, Math.cos(a + 1.047), 0, Math.sin(a + 1.047)); } const g = raw(P); return g; })();   // sexuddig blomkrona
    const lerp = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t), skala = (c, k) => c.map(q => q * k);
    MAT.vaxt = vaxtMat('strand');
    const Bv = bygg([['aVaj', 1]]);
    await kor('vass', (function* () {
      const r = fro(5353), fro2 = fro(11);
      // bestånden: frön längs de naturliga stränderna, tätast i vikarna
      const fron = [];
      for (const p of strand) if (p.nat && fro2() < 0.06 && (p.vik > 0.52 || falt(p.x, p.z, 0.8) > 0.62) && bryAv(p.x, p.z).d > 6 && !fron.some(f => Math.hypot(f.x - p.x, f.z - p.z) < 14)) fron.push(p);
      tider.vassbestand = fron.length;
      let stran = 0;
      for (const f of fron) {
        const n = 70 + (r() * 110 | 0), langs = 5 + r() * 7, ut2 = 2 + r() * 4;
        for (let i = 0; i < n; i++) {
          const a = (r() * 2 - 1), d = Math.pow(r(), 0.7);
          // oregelbunden kontur: beståndets bredd ut i vattnet varierar längs stranden (tätast i mitten)
          if (d > 0.55 + 0.35 * Math.sin(a * 4.1 + f.x * 0.7) * Math.cos(a * 2.3 + f.z) || Math.abs(a) > 0.75 + 0.25 * Math.sin(d * 5 + f.z)) continue;
          const u = 0.3 + d * ut2, x = f.x + f.nx * u - f.nz * a * langs, z = f.z + f.nz * u + f.nx * a * langs, dj = djupVid(x, z);
          if (dj < 0.04 || dj > 0.85 || bryAv(x, z).d < 2 || batAv(x, z) < 1.5) continue;
          const h = (1.3 + r() * 1.0) * (1 - 0.4 * Math.abs(a) ** 2) * (1 - 0.3 * d), gammal = r() < 0.3, ry = r() * 6.283;
          const c = gammal ? lerp([0.62, 0.55, 0.36], [0.74, 0.66, 0.46], r()) : lerp([0.3, 0.4, 0.14], [0.48, 0.54, 0.24], r());
          const lut = (r() - 0.5) * 0.28, lz = (r() - 0.5) * 0.2, Ms = M(x, VY - 0.25, z, 0.045, h + 0.25, h + 0.25, ry, lut, lz);
          Bv.add(STRA, Ms, (lx, ly) => skala(lerp(lerp([0.16, 0.17, 0.1], c, mjuk(0, 0.25, ly)), [0.58, 0.45, 0.27], mjuk(0.72, 1, ly) * (gammal ? 0.8 : 0.55)), 0.6 + 0.45 * ly), [(lx, ly) => ly * ly * 0.11 * h], { uppN: 0.4 });   // mörk fot i vattnet, bruna torra toppar
          for (let k = 0, nb = gammal ? (r() < 0.4 ? 1 : 0) : 1 + (r() * 2 | 0); k < nb; k++) {
            const t = 0.3 + r() * 0.5, Lb = 0.34 + r() * 0.26, fp = new THREE.Vector3(0, t, 0.06 * t * t).applyMatrix4(Ms);
            Bv.add(VBLAD, M(fp.x, fp.y, fp.z, Lb, Lb * (0.4 + r() * 0.5), 0.085, r() * 6.283, 0, -0.15 - r() * 0.35), lx => skala(c, 0.8 + 0.3 * lx), [lx => (t * t * 0.11 + lx * 0.04) * h], { uppN: 0.4 });
          }
          if (r() < (gammal ? 0.5 : 0.25)) { const vc = gammal ? [0.55, 0.48, 0.4] : lerp([0.33, 0.24, 0.22], [0.45, 0.36, 0.3], r()), vs = 0.16 + r() * 0.1, tp = new THREE.Vector3(0, 0.97, 0.056).applyMatrix4(Ms); Bv.add(VIPPA, M(tp.x, tp.y - vs * 0.1, tp.z, vs * 0.17, vs * 1.15, vs * 0.17, ry, lut + 0.55, lz), (lx, ly) => skala(vc, 0.8 + 0.3 * ly), [() => 0.11 * h], { uppN: 0.3 }); }
          if (r() < 0.035) Bv.add(CYL6, M(x + 0.02, VY + h * 0.72, z, 0.022, 0.18, 0.022), [0.3, 0.18, 0.1], [() => 0.1 * h]);   // kaveldun
          if (++stran % 40 === 0) yield;
        }
      }
      tider.vasstran = stran;
      // näckrosor: några klungor i lugnt vatten (0,5–2 m) utanför vassen
      const nr = fro(808); let nk = 0;
      for (const f of fron) {
        if (nr() > 0.45 || nk > 7) continue; nk++;
        const cx = f.x + f.nx * (ut2Of(f) + 4), cz = f.z + f.nz * (ut2Of(f) + 4);
        for (let i = 0; i < 70; i++) {
          const a = nr() * 6.283, d = Math.sqrt(nr()) * 5, x = cx + Math.cos(a) * d * 1.4, z = cz + Math.sin(a) * d, dj = djupVid(x, z), s = 0.09 + nr() * 0.09;
          if (dj < 0.5 || dj > 2.4 || !ledigtVatten(x, z, 2)) continue;
          const t = nr(), c = t < 0.08 ? [0.36, 0.36, 0.13] : lerp([0.12, 0.23, 0.07], [0.18, 0.3, 0.1], nr()), kant = t < 0.25 ? [0.3, 0.16, 0.1] : c;
          Bv.add(BLAD, M(x, VY + 0.01 + nr() * 0.006, z, s, 1, s, nr() * 6.28), (lx, ly, lz) => { const rr = Math.hypot(lx, lz); return lerp(skala(c, 0.85 + 0.3 * rr), kant, mjuk(0.8, 1, rr) * 0.45); }, [0]);
          if (nr() < 0.12) { for (let k = 0; k < 2; k++) Bv.add(STJ, M(x, VY + 0.03 + k * 0.012, z, 0.07 - k * 0.02, 1, 0.07 - k * 0.02, k * 0.5, 0.25, 0), [0.97, 0.96, 0.92], [0]); Bv.add(KLOT, M(x, VY + 0.05, z, 0.016, 0.012, 0.016), [0.95, 0.78, 0.15], [0]); }
        }
        yield;
      }
    })());
    function ut2Of() { return 4; }
    await kor('gras', (function* () {
      const r = fro(4242); let n = 0;
      const KON = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), BLAD2 = raw([-0.5, 0, 0, 0.5, 0, 0, 0.05, 1, 0.12]);   // ett avsmalnande grässtrå
      const tuva = (x, y, z, s, torr) => {
        const nb = 5 + (r() * 4 | 0), bas = torr ? [0.66, 0.6, 0.38] : lerp([0.33, 0.45, 0.17], [0.46, 0.54, 0.24], r());
        for (let k = 0; k < nb; k++) { const a = r() * 6.283, h = s * (0.5 + r() * 0.6), lut = 0.15 + r() * 0.45, c = lerp(bas, [0.62, 0.6, 0.36], r() * 0.35);
          Bv.add(BLAD2, M(x + Math.cos(a) * 0.04, y - 0.02, z + Math.sin(a) * 0.04, 0.035 + r() * 0.02, h, h, a, lut, 0), (lx, ly) => skala(c, 0.55 + 0.55 * ly), [(lx, ly) => ly * ly * 0.12 * h], { uppN: 0.5 }); }
      };
      const blomma = (x, y, z, typ) => {
        const h = typ === 3 ? 0.75 + r() * 0.35 : 0.3 + r() * 0.35, a = r() * 6.283, lut = (r() - 0.5) * 0.3;
        Bv.add(CYL6, M(x, y - 0.02, z, 0.006, h, 0.006, 0, lut, 0), [0.3, 0.42, 0.18], [(lx, ly) => ly * 0.08 * h]);
        const tx = x + Math.sin(lut) * 0 , ty = y + h - 0.02;
        if (typ === 0) { Bv.add(STJ, M(tx, ty, z, 0.028, 1, 0.028, a, 0.35, 0), [0.97, 0.96, 0.93], [() => 0.08 * h], { uppN: 0.3 }); Bv.add(KLOT, M(tx, ty + 0.004, z, 0.009, 0.005, 0.009), [0.95, 0.75, 0.12], [() => 0.08 * h]); }   // prästkrage
        else if (typ === 1) Bv.add(STJ, M(tx, ty, z, 0.017, 1, 0.017, a, 0.3, 0), [0.98, 0.84, 0.1], [() => 0.08 * h], { uppN: 0.3 });                                // smörblomma
        else if (typ === 2) for (let k = 0; k < 2; k++) Bv.add(CYL6, M(tx + k * 0.03, ty - 0.06 - k * 0.05, z, 0.014, 0.035, 0.014, 0, 2.6, 0), [0.42, 0.45, 0.85], [() => 0.08 * h]);   // blåklocka
        else { Bv.add(KON, M(tx, ty - 0.26, z, 0.045, 0.32, 0.045), (lx, ly) => skala(r2(a), 0.7 + 0.4 * ly), [() => 0.1 * h]);   // lupin
          for (let k = 0; k < 2; k++) Bv.add(STJ, M(x, y + 0.18 + k * 0.1, z, 0.12, 1, 0.12, a + k, 0.1, 0), [0.25, 0.4, 0.17], [() => 0.03]); }
      };
      const r2 = a => (Math.sin(a * 3) > 0.3 ? [0.6, 0.38, 0.78] : Math.sin(a * 5) > 0.2 ? [0.86, 0.5, 0.7] : [0.42, 0.33, 0.75]);
      for (const p of strand) {
        if (!p.nat || bryAv(p.x, p.z).d < 2) continue;
        const tat = falt(p.x * 1.7, p.z * 1.7, 1);
        for (let q = 0, nq = 1 + (r() < 0.55 ? 1 : 0); q < nq; q++) {
          const u = -(0.2 + Math.pow(r(), 1.6) * 6), x = p.x + p.nx * u + p.nz * (r() - 0.5) * 1.2, z = p.z + p.nz * u - p.nx * (r() - 0.5) * 1.2, g = ytaH(x, z);
          if (g < VY + 0.04 || STEN.some(s => Math.abs(s.x - x) < s.s && Math.abs(s.z - z) < s.s)) continue;
          if (r() < 0.6) tuva(x, g, z, 0.35 + r() * 0.4 * (0.6 + tat), r() < 0.18);
          else if (r() < 0.85) blomma(x, g, z, r() < 0.4 ? 0 : r() < 0.5 ? 1 : r() < 0.6 ? 2 : 3);
        }
        if (++n % 50 === 0) yield;
      }
      // strandråg (blågröna, styva strån) i glesa tuvor där sanden går över i gräs
      const rag = [[0.5, 0.62, 0.55], [0.58, 0.66, 0.56], [0.66, 0.68, 0.5]];
      for (let q = 0; q < DYN.length && q < 320; q++) {
        const [x0, y0, z0, nx, nz] = DYN[q];
        for (let t = 0, nt = 1 + (r() < 0.6 ? 1 : 0) + (r() < 0.3 ? 1 : 0); t < nt; t++) {
          const u = (r() - 0.5) * 3, v = (r() - 0.5) * 2.5, x = x0 + nx * u - nz * v, z = z0 + nz * u + nx * v, g = ytaH(x, z) + 0.03;
          if (g < VY + 0.15) continue;
          const c0 = rag[(r() * 3) | 0], s2 = 0.55 + r() * 0.35;
          for (let k = 0, nb = 6 + (r() * 4 | 0); k < nb; k++) { const a = r() * 6.283, h = s2 * (0.6 + r() * 0.5), lut = 0.08 + r() * 0.35, c = lerp(c0, [0.72, 0.7, 0.52], r() * 0.3);
            Bv.add(BLAD2, M(x + Math.cos(a) * 0.05, g - 0.02, z + Math.sin(a) * 0.05, 0.022 + r() * 0.012, h, h, a, lut, 0), (lx, ly) => skala(c, 0.6 + 0.5 * ly), [(lx, ly) => ly * ly * 0.1 * h], { uppN: 0.45 }); }
        }
        if (!(q & 31)) yield;
      }
      tider.strandrag = Math.min(320, DYN.length);
    })());
    MAT.vaxtNat = nat(Bv, MAT.vaxt, 'strand-vaxter', false);
    if (MAT.vaxtNat) MAT.vaxtNat.userData.spegla = true;
    await lagg(MAT.vaxtNat);

    /* ---------- bojar och sjömärken: alltid i vattnet (minst 1,5 m djupt, fritt från bryggor och båtar) ---------- */
    await kor('bojar', (function* () {
      const plats = (kand, marg) => kand.filter(([x, z]) => avMitt(x, z) < RADIE && djupVid(x, z) > 1.5 && !landVid(x, z) && ledigtVatten(x, z, marg) && !iUte(x, z, 6));
      const sorter = BRY.length ? BRY.reduce((a, b) => (b.huvud ? b : a), BRY[0]) : null;
      const kandM = [];
      if (sorter) for (const t of [-14, sorter.L + 14]) for (const s of [-12, 12]) kandM.push([sorter.x0 + sorter.ux * t + sorter.px * s, sorter.z0 + sorter.uz * t + sorter.pz * s, s < 0]);
      const marken = plats(kandM, 6).slice(0, 4);
      const kandB = []; for (let a = 0; a < 40; a++) { const v = a * 2.4, d = 70 + (a * 37) % 160; kandB.push([MITT[0] + Math.cos(v) * d, MITT[1] + 40 + Math.sin(v) * d]); }
      const bojar = plats(kandB, 10).slice(0, 3);
      const forton = plats(kandB.map(([x, z]) => [x + 9, z - 6]), 8).slice(0, 8);
      const Bb = bygg([['aHull', 1], ['aLys', 1]]);
      Bb.add(KLOT, M(0, 0.05, 0, 0.32, 0.3, 0.32), (lx, ly) => (ly > 0.2 ? [0.96, 0.95, 0.93] : [0.9, 0.42, 0.15]), [0, 0]);
      Bb.add(TORUS, M(0, 0.34, 0, 0.08, 0.08, 0.08, 0, Math.PI / 2, 0), [0.7, 0.7, 0.72], [0, 0]);
      if (forton.length) { const im = new THREE.InstancedMesh(Bb.geo(), MAT.bat, forton.length); forton.forEach(([x, z], k) => { im.setMatrixAt(k, M(x, VY, z, 1, 1, 1)); im.setColorAt(k, C(0xffffff)); ringar.push([x, z, 0.4]); }); im.computeBoundingSphere(); im.name = 'strand-fortoningsbojar'; im.matrixAutoUpdate = false; im.userData.spegla = true; MAT.forton = im; }
      const phIm = (gl, lista, namn, sk, y0, farg) => {
        const p = phGeo(gl); if (!p || !lista.length) return null;
        const m = p.m.clone(); m.onBeforeCompile = s => gungV(s); m.customProgramCacheKey = () => 'radhus-sjo-gung-' + namn;
        const im = new THREE.InstancedMesh(p.g, m, lista.length);
        lista.forEach(([x, z, gr], k) => { im.setMatrixAt(k, M(x, VY + y0, z, sk, sk, sk, (k * 2.1) % 6.28)); ringar.push([x, z, sk * 0.45]); });
        if (farg) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(lista.flatMap(([, , gr]) => (gr ? [0.35, 1.25, 0.45] : [1, 1, 1]))), 3); }
        im.computeBoundingSphere(); im.name = 'strand-' + namn; im.castShadow = true; im.matrixAutoUpdate = false; im.userData.spegla = true; return im;
      };
      MAT.boj = phIm(gBoj, bojar, 'boj', 0.85, -0.4, false);
      MAT.mark = phIm(gMark, marken, 'sjomarke', 1.8, -0.55, true);
      tider.bojar = { sjomarken: marken.length, bojar: bojar.length, fortoning: forton.length };
    })());
    for (const k of ['forton', 'boj', 'mark']) await lagg(MAT[k]);

    /* ---------- skumringar kring allt som står i vattenlinjen (stolpar, stenar, båtar, bojar) ---------- */
    {
      const lista = ringar.filter(([x, z, rr]) => avMitt(x, z) < (rr > 0.3 ? 170 : 90));
      const g = new THREE.RingGeometry(0.7, 1.9, 8, 1).rotateX(-Math.PI / 2);
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false,
        uniforms: { uTid: TID, uNatt: NATT },
        vertexShader: `varying vec2 vL; varying vec3 vW; void main(){ vL = position.xz; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uTid, uNatt; varying vec2 vL; varying vec3 vW;
          void main(){
            float r = length(vL), a = atan(vL.y, vL.x), ph = vW.x * 1.7 + vW.z * 1.3;
            float br = 0.5 + 0.5 * sin(a * 5.0 + ph + uTid * 0.35) * sin(a * 3.0 - ph * 2.0 - uTid * 0.22);
            float ut = 1.0 + 0.12 * sin(uTid * 0.9 + ph);
            float al = smoothstep(0.7, 0.95, r) * (1.0 - smoothstep(0.95, 1.65 * ut, r)) * smoothstep(0.15, 0.65, br) * 0.62;
            al *= 1.0 - smoothstep(60.0, 160.0, length(cameraPosition - vW));
            gl_FragColor = vec4(vec3(0.8, 0.82, 0.81) * (1.0 - 0.85 * uNatt), al);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const im = new THREE.InstancedMesh(g, m, Math.max(1, lista.length));
      lista.forEach(([x, z, rr], k) => im.setMatrixAt(k, M(x, VY + 0.012, z, rr, 1, rr, k)));
      im.count = lista.length; im.computeBoundingSphere(); im.name = 'strand-skumringar'; im.renderOrder = 2; im.matrixAutoUpdate = false;
      djupTex.needsUpdate = true;
      await lagg(im);
    }
    tider.totalt = Math.round(performance.now() - t0);
    grupp.userData.klar = true;
  }

  // ---- radhus-miljos lådbryggor och kartbåtar inom radien döljs (strand ritar dem) ----
  // miljöns vass (vid kajens ändar, låg i öppet vatten) göms också om den byggs efter att kartans bryggor ersatts
  function ersattVass(miljoGrupp, forsok) {
    const o = miljoGrupp.getObjectByName('miljo-vass'); if (o) { o.visible = false; return; }
    if (forsok < 300) setTimeout(() => ersattVass(miljoGrupp, forsok + 1), 1000);
  }
  function ersattKarta(miljoGrupp, forsok = 0) {
    if (!miljoGrupp) return;
    const namn = ['karta-bryggor', 'karta-batar', 'karta-batar-langt', 'karta-master'], hittade = {};
    miljoGrupp.traverse(o => { if (namn.includes(o.name)) hittade[o.name] = o; });
    if (forsok === 0) ersattVass(miljoGrupp, 0);   // miljöns vass vid kajens ändar låg i öppet vatten; strandens vass (bara i det grunda) tar över
    if (!hittade['karta-bryggor'] || !ut.batar.length) { if (forsok < 120) setTimeout(() => ersattKarta(miljoGrupp, forsok + 1), 1000); return; }
    miljoGrupp.traverse(o => { if (o.userData && o.userData.visaMedStrand) o.visible = true; });   // radhus-miljos eka: visas tillsammans med stranden, inte före
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), noll = new THREE.Matrix4().makeScale(0, 0, 0);
    const inv = transform ? transform.clone().invert() : null;
    for (const o of Object.values(hittade)) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); m.decompose(p, q, s); if (inv) p.applyMatrix4(inv);
        const min = o.name === 'karta-bryggor' ? Math.min(...ut.bryggor.map(b => { const t = Math.max(0, Math.min(b.L, (p.x - b.x0) * b.ux + (p.z - b.z0) * b.uz)); return Math.hypot(b.x0 + b.ux * t - p.x, b.z0 + b.uz * t - p.z); })) : 0;
        const inom = o.name === 'karta-bryggor' ? min < 3 : avMitt(p.x, p.z) < RADIE_B;
        if (inom) o.setMatrixAt(i, noll);
      }
      o.instanceMatrix.needsUpdate = true;
    }
  }

  ut.klar = allt().catch(e => { console.warn('radhus-sjo: stranden', e); });
  return ut;
}
