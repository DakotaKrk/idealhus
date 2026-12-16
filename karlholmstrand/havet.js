/* havet.js – ETT hav för hela sajten: 3D-kartan (karta3d.js) och radhusvisaren (hus3d.js via radhus-sjo.js)
   använder samma skuggare, samma vågor, samma färger och samma klocka.

   API:
     import { sjoVatten, HAV_VAG, HAV_KLOCKA, havKlocka } from './havet.js?v=1';
     const sjo = sjoVatten(THREE, { renderer, karta })   // { material, uniforms, uppdatera(t), natt(sken), satDjup(tex, M3), satKarta(M) }
       Visaren: världen = radens ram i meter (kaj y −0,30, vatten −0,90).
       Kartan (karta: { mask, djup, storlek, radie, tillM }): vattenplanet i kartans enheter; tillM (Matrix4) för
       kartans värld → radens ram i meter. Vågor, djup, kaj och sol räknas i meter i radens ram, så kartans vatten
       är samma hav, på samma ställe, som visarens.
     HAV_VAG: GLSL med havVag(p, t, fw, hg, var): höjd och lutning (hg = (h, dh/dx, dh/dz)) i meter. Båtarna
       (radhus-sjo.js gungV) flyter på samma funktion.
     HAV_KLOCKA: { value } sekunder, gemensam klocka (performance.now) – vågorna hoppar inte när visaren tar över.

   Vågorna: sex riktade vindvågor med djupvattnets dispersion (ω = √(g k): längre vågor går fortare), spetsiga
   kammar och långa dalar, plus krusningar ur vågtexturen (tex/sjo-vag.bin) i två skalor som korsar varandra.
   Varje skala tonas ut när den blir mindre än bildpunkten (fwidth), och det som tonas bort blir ytans ojämnhet
   (bredare, mattare solglitter och spegling): inget brus, inget vävmönster, inget flimmer på något avstånd. */

export const HAV_KLOCKA = { value: 0 };
// fast tid (film som stegar bild för bild): havSatTid(sekunder) låser klockan för kartan och visaren, havSatTid(null) släpper den
let FAST = null;
export function havSatTid(t) { FAST = t == null ? null : +t; if (FAST != null) HAV_KLOCKA.value = FAST; }
// visarens filmklocka (window.__hus3dKlocka, ms) styr också havet när den är satt
export const havKlocka = () => (HAV_KLOCKA.value = FAST != null ? FAST
  : (typeof window !== 'undefined' && typeof window.__hus3dKlocka === 'number' ? window.__hus3dKlocka / 1000 : performance.now() / 1000) % 7200);
if (typeof globalThis !== 'undefined') globalThis.__havSatTid = havSatTid;

// sex vindvågor: våglängd (m), amplitud (m), riktning (rad, från +z mot +x; vinden blåser från fjärden mot land), fas
export const HAV_VAG = /* glsl */`
  void havV(vec2 p, float t, float ang, float L, float A, float ph, float fw, inout vec3 hg, inout float var) {
    float k = 6.2832 / L;
    float f = 1. - smoothstep(L * .04, L * .16, fw);                // vågen ryms inte i bildpunkten: tona ut (inga ränder på avstånd)
    if (f <= 0.) { var += A * k * A * k * 1.2; return; }
    float w = sqrt(9.81 * k);
    vec2 D = vec2(sin(ang), cos(ang));                               // (konstant per våg: räknas av kompilatorn)
    float dp = dot(D, p), th = k * dp - w * t + ph;
    float u = .5 + .5 * sin(th), su = sqrt(max(u, 1e-4));
    // vågtåg: amplituden växlar snett längs kammen och i grupper som går med halva farten (inga raka, ändlösa ränder)
    A *= .6 + .4 * sin(k * (.13 * dot(p, vec2(D.y, -D.x)) + .085 * dp) - w * t * .5 + ph * 1.3);
    float hh = A * (2. * u * su - 1.);                               // spetsiga kammar, långa dalar (u^1,5)
    float dh = A * 1.5 * su * cos(th) * k;
    hg += vec3(hh * f, D * dh * f);
    var += (1. - f) * A * k * A * k * 1.2;                            // det som tonats bort blir ojämnhet
  }
  void havVag(vec2 p, float t, float fw, inout vec3 hg, inout float var) {
    havV(p, t, 3.40, 13.0, .13, 0.0, fw, hg, var);
    havV(p, t, 3.82, 8.4, .085, 1.7, fw, hg, var);
    havV(p, t, 3.02, 5.3, .055, 4.1, fw, hg, var);
  #ifndef HAV_LATT
    havV(p, t, 4.15, 3.4, .034, 2.6, fw, hg, var);
  #endif
  }
`;

// Bygg onlines (Vid sjön) vågkarta och brus, 256² RGBA, förberäknade (tex/sjo-vag.bin, tex/sjo-brus.bin).
// Texturen finns direkt (plan, 128) och fylls när filen kommit – samma objekt, så inget program kompileras om.
const BIN = new Map();
export function binTex(THREE, fil) {
  if (BIN.has(fil)) return BIN.get(fil);
  const N = 256, d = new Uint8Array(N * N * 4).fill(128);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  fetch(new URL('./tex/' + fil + '?v=1', import.meta.url)).then(r => r.arrayBuffer()).then(b => { if (b.byteLength === d.length) { d.set(new Uint8Array(b)); t.needsUpdate = true; } }).catch(() => {});
  BIN.set(fil, t); return t;
}
// Förblandad krusningstextur (räknas här, ingen fil): 256², sömlös. RG = lutningen i det grova bandet (våglängder
// T/1,5 … T/10), BA = det fina bandet (T/10 … T/48). Ett enda uppslag ger båda skalorna; varje band tonas för sig.
let KRU = null;
export function kruTex(THREE) {
  if (KRU) return KRU;
  const N = 256, d = new Uint8Array(N * N * 4), sx = new Float32Array(N * N), sy = new Float32Array(N * N);
  let fro = 12345; const rnd = () => ((fro = (fro * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const cs = new Float32Array(N), sn = new Float32Array(N), cy = new Float32Array(N), sny = new Float32Array(N);
  const band = (k0, k1, antal, kanal) => {
    sx.fill(0); sy.fill(0);
    for (let c = 0; c < antal; c++) {
      let i, j, k;
      do {   // vinden från fjärden: komponenter samlade kring vindriktningen (cos²), heltal: sömlöst
        const kk = k0 * Math.pow(k1 / k0, rnd()), ang = (rnd() - .5) * Math.PI * (rnd() < .8 ? .9 : 1.8) + 3.3;
        i = Math.round(kk * Math.sin(ang)); j = Math.round(kk * Math.cos(ang)); k = Math.hypot(i, j);
      } while (k < k0 * .8 || k > k1 * 1.1);
      const a = 1 / k, ph = rnd() * 6.2832, w = 6.2832 / N;
      for (let x = 0; x < N; x++) { cs[x] = Math.cos(w * i * x + ph); sn[x] = Math.sin(w * i * x + ph); cy[x] = Math.cos(w * j * x); sny[x] = Math.sin(w * j * x); }
      const gx = -a * i, gy = -a * j;   // lutning = −a·k·sin(θ) (gemensam skala, normaliseras nedan)
      for (let y = 0; y < N; y++) { const c1 = cy[y], s1 = sny[y], o = y * N;
        for (let x = 0; x < N; x++) { const sv = sn[x] * c1 + cs[x] * s1; sx[o + x] += gx * sv; sy[o + x] += gy * sv; } }
    }
    let m = 0; for (let q = 0; q < N * N; q++) m += sx[q] * sx[q] + sy[q] * sy[q];
    const sk = 1 / (2.6 * Math.sqrt(m / (N * N * 2)));   // ±2,6 σ ryms i en byte
    for (let q = 0; q < N * N; q++) { d[q * 4 + kanal] = Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * sx[q] * sk))); d[q * 4 + kanal + 1] = Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * sy[q] * sk))); }
  };
  band(1.5, 10, 70, 0); band(10, 48, 110, 2);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (KRU = t);
}
// För bakade båtar och ekor (en färdig laddare): flyt på samma vågor. Anropa i materialets onBeforeCompile:
//   m.onBeforeCompile = s => havGung(s); m.customProgramCacheKey = () => 'hav-gung';
// Fungerar med och utan instanser; världen ska vara radens ram i meter (visaren).
export function havGung(s, { rull = 0.012 } = {}) {
  s.uniforms.uKlocka = HAV_KLOCKA;
  s.vertexShader = 'uniform float uKlocka;\n' + HAV_VAG + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { mat4 hm = modelMatrix;
      #ifdef USE_INSTANCING
      hm = modelMatrix * instanceMatrix;
      #endif
      vec2 bp = hm[3].xz; float ph = bp.x * 0.31 + bp.y * 0.17;
      float bs = length( hm[0].xyz ), by = max( length( hm[1].xyz ), 1e-4 );
      vec3 hg = vec3( 0.0 ); float vr = 0.0;
      havVag( bp, uKlocka, 1.6 + bs * 0.5, hg, vr );
      float rl = ${rull.toFixed(4)} * sin( uKlocka * 0.83 + ph ), c = cos( rl ), sn = sin( rl );
      transformed.yz = vec2( transformed.y * c - transformed.z * sn, transformed.y * sn + transformed.z * c );
      vec3 wo = mat3( hm ) * transformed;
      transformed.y += ( hg.x + dot( hg.yz, wo.xz ) * 0.85 ) / by; }`);
}
const tomTex = (THREE, v = 0) => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, v]), 1, 1); t.needsUpdate = true; return t; };

export function sjoVatten(THREE, { renderer = null, karta = null, latt = typeof innerWidth === 'number' && innerWidth < 820 } = {}) {   // latt: mobilens väg (färre vågor, en krusningsskala)
  const aniso = renderer ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8;
  const vag = binTex(THREE, 'sjo-vag.bin'), brus = binTex(THREE, 'sjo-brus.bin');
  vag.anisotropy = brus.anisotropy = Math.max(vag.anisotropy, aniso);
  const uniforms = {
    uTid: { value: 0 }, uKlocka: HAV_KLOCKA,
    uSol: { value: new THREE.Vector3(0.3, 0.5, 0.8).normalize() }, uSolFarg: { value: new THREE.Color(1, 0.9, 0.75) },
    uHimTopp: { value: new THREE.Color(0x5d8fc4) }, uHimHor: { value: new THREE.Color(0xdfe9f2) }, uNatt: { value: 0 }, uGyllen: { value: 0 },
    uSpegel: { value: tomTex(THREE) }, uSpegelM: { value: new THREE.Matrix4() }, uSpegelK: { value: 1 },
    uVag: { value: vag }, uBrusS: { value: brus }, uKru: { value: kruTex(THREE) },
    uDjup: { value: tomTex(THREE, 255) }, uDjupM: { value: new THREE.Matrix3() }, uDjupPa: { value: 0 },
    uKaj: { value: new THREE.Vector4(0, 0, 0, 0) },   // radens kaj: x0, x1, kajväggens z, på
    uTillM: { value: new THREE.Matrix4() }, uFranM: { value: new THREE.Matrix4() },   // värld → radens ram i meter och tillbaka
    uMask: { value: karta && karta.mask || tomTex(THREE, 255) }, uStorlek: { value: new THREE.Vector2(...(karta && karta.storlek || [1, 1])) }, uRadie: { value: karta ? karta.radie : 0 },
  };
  const defs = {}; if (karta) defs.KARTA = ''; if (latt) defs.HAV_LATT = '';
  const material = new THREE.ShaderMaterial({
    uniforms, fog: false, defines: defs, transparent: !!karta, depthWrite: !karta,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform mat4 uSpegelM, uTillM; varying vec3 vW, vL; varying vec4 vSp; varying vec2 vUv;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vL = (uTillM * w).xyz; vSp = uSpegelM * w; vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uKlocka, uNatt, uGyllen, uDjupPa, uSpegelK, uRadie; uniform vec4 uKaj; uniform vec3 uSol, uSolFarg, uHimTopp, uHimHor;
      uniform sampler2D uVag, uKru, uSpegel, uBrusS, uDjup, uMask; uniform mat3 uDjupM; uniform mat4 uTillM, uFranM; uniform vec2 uStorlek;
      varying vec3 vW, vL; varying vec4 vSp; varying vec2 vUv;
      ${HAV_VAG}
      // texturer med uttryckliga gradienter (räknade en gång, utanför grenarna): grenarna kan hoppas över på riktigt
      vec2 gDx, gDy;
      #define BR(uv, s) textureGrad(uBrusS, uv, gDx * (s), gDy * (s))
      #ifdef KARTA
      float kant(vec2 q){ vec2 r = abs(q) - uStorlek * .5 + uRadie; return length(max(r, 0.)) + min(max(r.x, r.y), 0.) - uRadie; }
      #endif
      void main(){
        #include <logdepthbuf_fragment>
        float alfa = 1.;
        #ifdef KARTA
          float kk = kant(vW.xz); if (kk > 0.) discard;
          float mk = texture2D(uMask, vUv).r; if (mk < .01) discard;
          alfa = smoothstep(.04, .6, mk) * smoothstep(0., -.004, kk);
        #endif
        vec2 p = vL.xz; float t = uKlocka;
        vec3 kamL = (uTillM * vec4(cameraPosition, 1.)).xyz;
        float avst = length(kamL - vL);
        vec3 v = normalize(kamL - vL);
        // bildpunktens storlek på ytan (m): bestämmer vilka vågor som syns
        vec2 dx = dFdx(p), dy = dFdy(p); gDx = dx; gDy = dy;
        float fw = max(length(dx), length(dy));
        float fwA = sqrt(length(dx) * length(dy));   // tvärs synlinjen: i flackt ljus syns krabbsjön fast avtrycket är långt (anisotropt filtrerat)
        // djupet: kartan (r · 8 m) eller visarens strandrutnät (r = (djup + 1) / 7, g = skum kring hinder)
        float djup = 6., hind = 0.;
        #ifdef KARTA
          if (uDjupPa > .5) djup = textureLod(uDjup, vUv, 0.).r * 8.;
          else djup = mix(.2, 6., smoothstep(.45, .98, mk));
        #else
          if (uDjupPa > .5) {
            vec2 du = (uDjupM * vec3(p, 1.)).xy;
            if (du.x > .001 && du.y > .001 && du.x < .999 && du.y < .999) { vec4 dt = textureLod(uDjup, du, 0.); djup = dt.r * 7. - 1.; hind = dt.g; }
          }
        #endif
        // hamnen vid radens kaj
        float kd = 1e3;
        if (uKaj.w > .5) { float ddx = max(max(uKaj.x - p.x, p.x - uKaj.y), 0.); kd = p.y < uKaj.z - .3 ? 1e3 : length(vec2(ddx, max(p.y - uKaj.z, 0.))); }
        float hamn = 1. - smoothstep(3., 26., kd);
        // vindbyar: stora, långsamt vandrande fält med kraftigare krusning (mörkare, mattare fläckar)
        float by = smoothstep(.2, .9, BR(p * vec2(1. / 150., 1. / 380.) + t * vec2(.0011, .0034), 1. / 150.).r);   // utdragna längs vinden
        float lugn = (.35 + .65 * smoothstep(0., 1.6, djup)) * (1. - .45 * hamn);     // grunt och i hamnen: lugnare
        vec3 hg = vec3(0.); float var = .0006;
        havVag(p, t, mix(fwA, fw, .5), hg, var);
        // krusningar: förblandad textur, ett uppslag ger det grova (8–1,2 m) och det fina (1,2–0,25 m) bandet
        vec3 hk = vec3(0.);
        {
          float fg = 1. - smoothstep(.06, .2, fwA), ff = 1. - smoothstep(.014, .045, fwA);
          vec4 k1 = textureGrad(uKru, p / 7. + vec2(.016, .05) * t, gDx / 7., gDy / 7.) * 2. - 1.;
          #ifndef HAV_LATT
          mat2 R = mat2(.8, .6, -.6, .8);
          vec4 k2 = textureGrad(uKru, R * p / 5.4 + .37 + vec2(-.036, .03) * t, R * gDx / 5.4, R * gDy / 5.4) * 2. - 1.;
          k2.xy = k2.xy * R; k2.zw = k2.zw * R;
          k1 = (k1 + k2) * .72;
          #endif
          hg.yz += k1.xy * .26 * fg;  hk.yz += k1.zw * .14 * ff;   // kort, krabb, korsande sjö (0,7–4,7 m) med fina krusningar
          var += (1. - fg) * .016 + (1. - ff) * .009;
        }
        hg *= lugn * (.8 + .35 * by);
        vec2 gR = hg.yz;                                                                  // speglingen bryts av de längre vågorna (krusningarna gav brus)
        hg.yz += hk.yz * (.45 + .9 * by) * (.55 + .45 * lugn);
        gR += (hg.yz - gR) * .3;
        var *= .6 + .8 * by;
        float rough = clamp(var, 0., .2);
        vec3 n = normalize(vec3(-hg.y, 1., -hg.z));
        float cv = max(dot(n, v), 0.);
        float fres = .02 + .98 * pow(1. - cv, 5.);
        fres *= 1. - .35 * smoothstep(.0, .06, rough) * (1. - v.y);                    // ojämn yta långt bort: lite mindre blank
        fres = min(fres, mix(.5, .32, smoothstep(120., 700., avst)));                  // kanalen och fjärran vatten: inte vitt av horisonten
        vec3 r = reflect(-v, n); r.y = max(r.y, 0.) + sqrt(rough) * .9; r = normalize(r);   // ojämnheten vänder speglingen mot högre, blåare himmel (som i flackt ljus över krabb sjö)
        // himlen: horisont mot zenit, ljusare och varmare mot solen
        // himlens zenit är kraftigt mättad (0,02; 0,13; 0,53): vattnet speglar en dovare, ljusare blå (Östersjön, inte marin)
        vec3 topp = mix(vec3(dot(uHimTopp, vec3(.3, .5, .2))), uHimTopp, .8) * 1.25 + uHimHor * .03;
        vec3 hor = mix(uHimHor * vec3(.76, .84, .94), topp, .5);                     // horisontens spegling dämpad: samma hav nära och långt bort
        vec3 himmel = mix(hor, topp * 1.1, smoothstep(0., .3, r.y));
        himmel = mix(himmel, topp * .8, smoothstep(.45, .95, r.y));                    // rakt upp: något djupare, så lutningen syns uppifrån
        // molnen speglas: ljusa fläckar som vågorna bryter (syns också uppifrån); följer vinden
        #ifndef HAV_LATT
        float mo = BR(r.xz / (r.y + .25) * .055 + p * .0045 + t * vec2(.0012, .0019), .0045).b;
        #else
        float mo = .5 + .5 * sin(dot(r.xz / (r.y + .25), vec2(2.1, 1.3)) + p.x * .03 + t * .01) * sin(r.x * 3. - p.y * .025);   // mobilen: utan uppslag
        #endif
        himmel = mix(himmel, mix(uHimHor, vec3(1.), .35) * .95, smoothstep(.45, .95, mo) * .12 * (1. - uNatt));
        himmel = mix(himmel, vec3(dot(himmel, vec3(.3, .5, .2))), .14);                 // mindre mättat: Östersjön, inte marinblått
        himmel += uSolFarg * pow(max(dot(r, uSol), 0.), 6.) * .18 * (1. - uNatt);
        // spegelbilden (kaj, båtar, hus, himlakupol), bruten av lutningen; framför raden rivs den mer längre ut
        vec3 nW = (uFranM * vec4(gR.x, 0., gR.y, 0.)).xyz;
        vec2 sv = (viewMatrix * vec4(nW, 0.)).xy;
        float kajN = 1. - smoothstep(0., 75., kd), riv = 1. + kajN * smoothstep(2., 30., kd) * 2.2;
        vec2 su = vSp.xy / vSp.w + vec2(sv.x * (.08 + .1 * kajN * smoothstep(3., 25., kd)), sv.y * .22 * riv) / (1. + avst * .012);
        vec4 sp = textureLod(uSpegel, clamp(su, .001, .999), 0.);
        #ifndef HAV_LATT
        if (kajN > .01) { float bo = .004 + .022 * kajN * smoothstep(3., 30., kd);       // mjukare och trasigare längre från kajen (en extra tapp)
          sp = (sp + textureLod(uSpegel, clamp(su - vec2(0., bo), vec2(.001), vec2(.999)), 0.)) * .5; }
        #endif
        sp.rgb /= max(sp.a, .004);                                                       // spegelmålet är förmultiplicerat (tom himmel = 0): inga mörka kanter
        sp.a *= uSpegelK;
        sp.a *= 1. - .6 * smoothstep(.08, .3, r.y - v.y);                                // fasetter som lutar mot betraktaren ser himlen ovanför: fasaden bryts i små vågräta flingor
        sp.rgb *= mix(vec3(1.), vec3(1.06, 1., .9), kajN * (1. - uNatt));
        sp.a *= 1. - .85 * smoothstep(4., 32., kd) * kajN * (1. - uNatt);
        { float gr = dot(sp.rgb, vec3(.33)); float tq = clamp((sp.g + sp.b) * .5 - sp.r, 0., 1.);   // turkost (räckets glas)
          sp.rgb = mix(sp.rgb, vec3(gr), min(1., .3 * smoothstep(2., 14., kd) + tq * 2.5)); }   // räckets turkosa glas: inte en klar strimma
        #ifndef UTAN_NATT
        if (uNatt > .04) {   // kväll och natt: ljusen (lampor, fönster) dras ut till mjuka, lodräta glitterstrimmor
          vec3 st = sp.rgb;
          for (int k = 1; k <= 2; k++) { float o = float(k) * .009 * (1. + .35 * sin(p.x * 3.1 + t * 1.7 + float(k))), w = 1. - float(k) * .25;
            st = max(st, textureLod(uSpegel, clamp(su + vec2(0., o), vec2(.001), vec2(.999)), 0.).rgb * w);
            st = max(st, textureLod(uSpegel, clamp(su - vec2(0., o * .7), vec2(.001), vec2(.999)), 0.).rgb * w * .8); }
          sp.rgb = mix(sp.rgb, st, smoothstep(.04, .2, uNatt) * smoothstep(.06, .3, dot(st - sp.rgb, vec3(.333))));
        }
        #endif
        himmel = mix(himmel, sp.rgb, sp.a * .93);
        // vattnets kropp: mörk blågrön volym; i det grunda skymtar en dämpad botten
        float ljus = .35 + .65 * min(1., dot(uSolFarg, vec3(.3333)));
        float dp = max(djup, 0.);
        vec3 ext = exp(-dp * vec3(2.6, 1.5, 1.7)) * (1. - .8 * smoothstep(60., 260., avst));
        vec3 bot = vec3(.30, .28, .22);
        if (dp < 3.) bot *= .85 + .3 * BR(p / 3.3, 1. / 3.3).g;
        vec3 kropp = vec3(.006, .025, .052) + topp * .012;                           // djupt: grå blågrön (Östersjön), lyst av himlen
        kropp = mix(kropp, bot * vec3(.45, .5, .42), ext * .8);                          // grunt: dämpad sand- och stenbotten
        kropp = mix(kropp, vec3(.03, .055, .05), hamn * .5 * (1. - ext.g));               // mot kajen: grundare, grönare
        kropp *= ljus * 2.3 * (1. - .22 * by);
        kropp *= 1. + clamp(dot(hg.yz, normalize(uSol.xz + 1e-4)) * -2.2, -.3, .3) * (1. - uNatt);   // vågsidorna mot solen ljusare
        // ljuset genom vågkammarna mot solen (turkos), mest när man ser mot solen
        vec2 sh = normalize(uSol.xz + 1e-4);
        float mot = pow(max(dot(-v.xz / max(length(v.xz), 1e-3), sh), 0.), 2.);
        float kam = smoothstep(.0, .09, hg.x) * (1. - smoothstep(.0, .5, v.y));
        kropp += vec3(.03, .15, .13) * uSolFarg * kam * (.35 + .65 * mot) * (1. - uNatt) * max(uSol.y, .15) * 1.6;
        // skum: en tunn, trasig rand mot stenar och strand som andas med svallet, inga linjer
        float skum = 0.;
        if (djup < .7 || hind > .01) {   // skum bara vid strand och hinder: en tunn, trasig rand som andas med svallet
          float jag = (BR(p * .23, .23).r - .5) * .16 + (BR(p * 1.1, 1.1).b - .5) * .06;
          #ifndef KARTA
          if (uDjupPa > .5 && djup + jag < 0.) discard;
          #endif
          float kant2 = djup + jag;
          float andas = .5 + .5 * sin(t * 1.1 + p.x * .6 + p.y * .4);
          float sv2 = BR(p * .9 + t * vec2(.03, -.02), .9).g;
          float lap = .05 + .05 * andas + .05 * BR(p * .045 + .3, .045).g;
          float rand = (1. - smoothstep(0., lap, kant2)) * step(1.2, kd);
          skum = rand * smoothstep(.45, .7, sv2 + .3 * rand) * .7;
          float nb = BR(p * .23 + t * vec2(.010, -.007), .23).g, nb2 = BR(mat2(.28, -.96, .96, .28) * p * .61 - t * vec2(.008, .005), .61).a;
          skum = max(skum, hind * smoothstep(.42, .7, nb2 * .7 + nb * .3) * .65);          // kring stolpar, skrov och stenar
          skum = clamp(skum, 0., 1.) * (1. - .8 * uNatt) * (1. - smoothstep(.05, .25, fw));
          fres *= .3 + .7 * smoothstep(0., .16, kant2);                                   // tunt vatten: botten rakt igenom
        }
        float glans = 1. - skum;
        float rv = clamp(fres * 1.25 + .035 + sp.a * .1, 0., 1.);                          // lite mer spegling än fysiken: bryggor och båtar syns
        vec3 c = kropp * (1. - rv) + himmel * rv * glans;
        c = mix(c, vec3(.74, .76, .74) * ljus * 1.1, skum);
        // solen: mikrofasettglitter – skarpa blänk där vågorna syns, en mjuk, bred solgata där de tonats bort
        vec3 hv = normalize(uSol + v);
        vec3 nS = normalize(vec3(-gR.x, 1., -gR.y));                                     // glittret från krabbsjön, inte de finaste krusningarna: tindrar mjukt
        float nh = max(dot(nS, hv), 0.), a2 = .0045 + rough * 1.4 + fw * .06 + uGyllen * .004;
        float Dg = a2 / (3.1416 * pow(nh * nh * (a2 - 1.) + 1., 2.));
        float Fs = .02 + .98 * pow(1. - max(dot(v, hv), 0.), 5.);
        float spec = min(Dg * Fs * .25 / max(cv, .08), 9.) * smoothstep(-.02, .08, uSol.y);
        #ifndef HAV_LATT
        spec *= .55 + .45 * smoothstep(.3, .7, BR(p * .7 + t * vec2(.05, -.03), .7).a);   // trasigt: glittret bryts upp i fläckar
        #endif
        c += uSolFarg * (1. + .6 * uGyllen) * spec * glans * .9;
        // kontaktlinjen mot kajväggen: skugga i vattnet närmast väggen
        c *= 1. - .35 * (1. - smoothstep(0., .9, kd));
        // natt: mörkt vatten, speglingarna (lampor, fönster) och en svag månstrimma
        float gm = max(dot(r, uSol), 0.);
        c = mix(c, c * vec3(.5, .58, .8) + sp.rgb * sp.a * fres * .5 + vec3(.6, .7, .95) * pow(gm, 220.) * .3, uNatt);
        gl_FragColor = vec4(c, alfa);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'sjo-vatten';
  material.onBeforeRender = () => { havKlocka(); };
  return {
    material, uniforms,
    uppdatera(t) { uniforms.uTid.value = t; havKlocka(); },
    natt(sken) { uniforms.uNatt.value = Math.min(1, Math.max(0, sken)) * 0.9; },
    satDjup(tex, M) { uniforms.uDjup.value = tex; uniforms.uDjupM.value.copy(M); uniforms.uDjupPa.value = 1; },
    satKarta(tillM) { uniforms.uTillM.value.copy(tillM); uniforms.uFranM.value.copy(tillM).invert(); },
  };
}
