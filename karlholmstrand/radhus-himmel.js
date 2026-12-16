/* Himlen, horisonten och dygnets ljus för radhusvisaren (hus3d.js).
   – En himlakupol (ritas först, alltid längst bort): fysiskt tonad gradient från zenit till horisont, varmare åt
     solens håll (aprikos, rosa, lavendel i gyllene timmen), solskiva med halo, mjuka moln som lyses upp från
     solsidan, stjärnor på natten. Kupolen följer med i vattnets spegelbild, så vattnet speglar samma himmel.
   – Horisonten: låga skärgårdsholmar och en fjärran skogskust runt hela fjärden, i luftperspektiv (tonar in i
     horisontens färg), med en öppen havshorisont åt solnedgången.
   – satt(v, tid): solens höjd och riktning efter klockan (upp 04:30, ned ≈ 20:00, gyllene timme 18–20,
     skymning 20–21:30), solljusets färg och styrka, skuggornas riktning, halvsfärsljuset, exponeringen, diset,
     miljöljusets styrka och vattnets himmelsfärger. Bara uniformer och färger ändras: inga nya program, inga
     nya objekt per steg (alla färger och vektorer är förallokerade).
   Används av hus3d.js: v.himmelMod = skapaHimmel(THREE, { scen }) och satTid → v.himmelMod.satt(v, tid). */

const NYCKLAR = [   // solhöjd i grader → färger (sRGB) och ljus
  //  el    zenit     band(lavendel) hor bort  hor sol   solljus   moln ljus  moln skugga land(sil)  hemi himmel hemi mark  ljus  hemiI  exp   env   glöd
  // ljus nordisk sommarnatt (21–23): klar mjukblå himmel, persika-rosa lågt, varmt skymningsljus på fasaden – aldrig mörkt, aldrig lila
  [-8, 0x5f86c6, 0x9fb7dc, 0xe0c4b8, 0xf6bc9c, 0xffc89c, 0xf2cdb8, 0x9098b4, 0x4e5464, 0xc4c8dc, 0x86685a, 1.3, 0.86, 1.1, 0.62, 0.42],
  [-3, 0x4c78ba, 0x9cb4da, 0xdec6bc, 0xfab48a, 0xffb684, 0xf2c0a6, 0x888ca6, 0x484a58, 0xbcc0da, 0x6e5848, 1.35, 0.78, 1.08, 0.64, 0.75],
  [0, 0x4068aa, 0x97a8cc, 0xcac6cc, 0xffb474, 0xff9c58, 0xffc69c, 0x8c8698, 0x4a4650, 0xdcc4bc, 0x5a4a3a, 1.6, 0.64, 1.05, 0.66, 1.0],
  [5, 0x3f6db4, 0x9fb8dc, 0xe2d6ce, 0xffcc94, 0xffb46c, 0xffe2be, 0x9c9aa8, 0x5e5a5c, 0xf2d6c2, 0x625240, 2.5, 0.62, 1.04, 0.8, 0.85],
  [14, 0x3570c0, 0x86b0e0, 0xd6e3ee, 0xf6e2c6, 0xffe2c0, 0xffffff, 0xaab4c6, 0x6c726e, 0xdae2ee, 0x66694c, 3.2, 0.6, 1.05, 0.92, 0.5],
  [30, 0x2a66c0, 0x6ea4e0, 0xc6dbee, 0xe2ecf2, 0xfff4e6, 0xffffff, 0xaebccc, 0x6c7b74, 0xd2e2f4, 0x6b7350, 3.6, 0.62, 1.05, 1.0, 0.35],
];

// vattnets brustextur (tex/sjo-brus.bin, 256² RGBA, fyra fbm-kanaler som går runt sömlöst); finns direkt som plan 128
let BRUS = null;
function brusTex(THREE) {
  if (BRUS) return BRUS;
  const N = 256, d = new Uint8Array(N * N * 4).fill(128);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  fetch(new URL('./tex/sjo-brus.bin?v=1', import.meta.url)).then((r) => r.arrayBuffer()).then((b) => { if (b.byteLength === d.length) { d.set(new Uint8Array(b)); t.needsUpdate = true; } }).catch(() => {});
  return (BRUS = t);
}

export function skapaHimmel(THREE, { scen }) {
  const C = () => new THREE.Color();
  const U = {
    uSol: { value: new THREE.Vector3(0, 0.5, 0.8).normalize() },
    uZen: { value: C() }, uBand: { value: C() }, uHorB: { value: C() }, uHorS: { value: C() },
    uSolFarg: { value: C() }, uMoLj: { value: C() }, uMoSk: { value: C() }, uLand: { value: C() },
    uGlod: { value: 0.4 }, uSkiva: { value: 1 }, uNatt: { value: 0 },
    uAlfa: { value: 1 },   // kartan tonar in kupolen när den flyger ned (visaren: alltid 1)
    uSpeg: { value: 0 },   // 1 när kupolen ritas i vattnets spegling (mjukt ljus i stället för moln)
    uMoln: { value: brusTex(THREE) },   // sömlöst, mipmappat brus (samma som vattnets): moln utan skarvar
  };

  // ---------- himlakupolen (ritas vid bortre klipplanet, utan djup) ----------
  const kupMat = new THREE.ShaderMaterial({
    uniforms: U, depthWrite: false, depthTest: false, fog: false, side: THREE.BackSide,
    vertexShader: /* glsl */`
      varying vec3 vD;
      void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }   // alltid längst bort, även i speglingens sneda projektion`,
    fragmentShader: /* glsl */`
      uniform vec3 uSol, uZen, uBand, uHorB, uHorS, uSolFarg, uMoLj, uMoSk; uniform float uGlod, uSkiva, uNatt, uSpeg, uAlfa; uniform sampler2D uMoln;
      varying vec3 vD;
      float molnD(vec2 q){
        float m = texture2D(uMoln, q * .016 + vec2(.31, .17)).r;
        float n = texture2D(uMoln, q * .055 + vec2(.6, .2)).g * .5 + texture2D(uMoln, q * .15 + vec2(.1, .7)).b * .36 + texture2D(uMoln, q * .42 + vec2(.4, .9)).a * .10 + texture2D(uMoln, q * 1.2 + vec2(.8, .3)).r * .06;   // finaste oktaven: krispiga blomkålskanter
        return m * .5 + n * .75;
      }
      void main(){
        vec3 d = normalize(vD);
        float y = d.y, h = max(y, 0.);
        vec2 dh = normalize(d.xz + 1e-5), sh = normalize(uSol.xz + 1e-5);
        float mot = max(.5 + .5 * dot(dh, sh), 0.);                                   // 1 = mot solen, 0 = bort från den
        vec3 hor = mix(uHorB, uHorS, pow(mot, 2.2));
        vec3 band = mix(uBand, mix(uBand, uHorS, .35), pow(mot, 3.));
        vec3 c = mix(hor, band, smoothstep(.0, .16, h));
        c = mix(c, uZen, smoothstep(.06, .62, h));
        c = mix(c, hor, (1. - smoothstep(0., .035, h)) * .6);                   // mjuk dimmig horisontlinje, ingen kant
        float cs = dot(d, uSol);
        // solens halo (Mie-liknande), bredare och varmare när solen står lågt
        c += uSolFarg * (pow(max(cs, 0.), 6.) * .22 + pow(max(cs, 0.), 48.) * .45 + pow(max(cs, 0.), 600.) * 1.2) * uGlod;
        // moln: utbredda stackmoln/altocumulus på ett tänkt molntak, glesare mot zenit, ljusa på solsidan
        if (y > 0.) {
          // stackmoln (cumulus): få, mjuka, runda moln med blå himmel emellan. Tätheten är flera oktaver brus; ljuset
          // skuggas mot solen (två steg genom molnet) och undersidan (mot horisonten sett) är grå och platt, kanterna lysa
          // och mjukt genomskinliga. I speglingen (uSpeg) bara ett brett, mjukt ljus utan former.
          vec2 q = d.xz / (y + .3) * 1.1;   // (större, färre moln; mindre tillplattade lågt över horisonten: runda stackmoln)
          float hor = smoothstep(0., .1, y) * (1. - smoothstep(.6, .98, y) * .45);
          if (uSpeg > .5) {
            float m = texture2D(uMoln, q * .016 + vec2(.31, .17)).r;
            c = mix(c, mix(uMoSk, uMoLj, .8), smoothstep(.5, .85, m) * .35 * hor);
          } else {
            // fler stackmoln lågt över horisonten, mest bakom raden (sett från sjön) – högt upp förblir himlen klarblå
            float fler = (.15 * smoothstep(.3, -.8, dh.y) + .02) * (1. - smoothstep(.12, .55, y));
            float dens = molnD(q) + fler;
            float tack = smoothstep(.735, .768, dens) * hor;                       // skarp kant, inte ett sudd
            if (tack > .001) {
              vec2 sv = normalize(uSol.xz + 1e-5) * .45;
              float s1 = molnD(q - sv) + fler, s2 = molnD(q * .95 - sv * 2.2) + fler;
              float lj = exp(-(max(s1 - .72, 0.) * 8. + max(s2 - .72, 0.) * 5.5));             // självskugga mot solen
              float bas = smoothstep(.76, .9, molnD(q * .9));                                  // massan ovanför: grå, platt bas
              float ljus = clamp(lj * (1.12 - bas * .72) * (1. - .3 * smoothstep(.78, .95, dens)) + mot * .08 + (1. - smoothstep(.745, .775, dens)) * .3, 0., 1.);   // lysande toppar, grå bas   // tunna kanter lysa
              vec3 mc = mix(uMoSk, uMoLj, ljus);
              mc += uSolFarg * pow(max(cs, 0.), 8.) * .5 * uGlod * (1. - smoothstep(.75, .85, dens));   // silverkant kring solen
              c = mix(c, mc, tack * .97);
            }
          }
        }
        // solskivan
        c += uSolFarg * smoothstep(.99955, .99975, cs) * 7. * uSkiva * step(0., y + .01);
        // stjärnor
        // under horisonten (syns bara bortom vattnets kant): horisontens färg, lite mörkare
        if (y < 0.) c = hor * mix(1., .9, smoothstep(0., .1, -y));
        gl_FragColor = vec4(c, uSpeg > .5 ? 0. : uAlfa);   // i vattnets spegelmål: genomskinlig, vattnet räknar själv himlen (med vågornas ojämnhet)
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const kupol = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), kupMat);
  kupol.onBeforeRender = (r) => { const sp = r.getRenderTarget() ? 1 : 0; if (U.uSpeg.value !== sp) { U.uSpeg.value = sp; kupMat.uniformsNeedUpdate = true; } };
  kupol.name = 'himmel-kupol'; kupol.frustumCulled = false; kupol.renderOrder = -1000; kupol.matrixAutoUpdate = false;
  scen.add(kupol);

  // ---------- horisonten: skärgårdsholmar och en fjärran kust i luftperspektiv ----------
  let fro = 4711; const r = () => ((fro = (fro * 16807) % 2147483647) / 2147483647);
  const brus1 = (() => { const N = 512, a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = r(); return (x) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return a[((i % N) + N) % N] * (1 - k) + a[(((i + 1) % N) + N) % N] * k; }; })();
  const fbm1 = (x) => brus1(x) * 0.55 + brus1(x * 2.1 + 31) * 0.28 + brus1(x * 4.3 + 77) * 0.17;
  const VY = -0.9;
  // solnedgångens bäring (från +z mot +x) ≈ 55°: öppet hav där, så solen går ned i havet
  const oppen = (th) => { const d = Math.atan2(Math.sin(th - 0.96), Math.cos(th - 0.96)); return Math.abs(d) < 0.32 ? 1 - Math.pow(Math.abs(d) / 0.32, 3) : 0; };
  const pos = [], fj = [], hh = [], idx = [];
  const ring = (R, N, hojd, fjarr) => {
    const bas = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const th = i / N * Math.PI * 2, x = Math.sin(th) * R, z = Math.cos(th) * R;
      let h = hojd(th); h *= 1 - oppen(th);
      if (h < 0.15) h = 0;
      pos.push(x, VY - 2, z, x, VY + h, z); fj.push(fjarr, fjarr); hh.push(0, h > 0 ? 1 : 0);
      if (i < N) { const a = bas + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  };
  // fjärran kust: lång, låg skogsklädd fastlandsrygg med gläntor och uddar, ojämn trädkant
  ring(1185, 2400, (th) => { const k = fbm1(th * 7); const m = Math.max(0, k - 0.32) / 0.68; return m > 0 ? 3.5 + m * 11 + (brus1(th * 320) - 0.5) * 0.9 + (brus1(th * 90) - 0.5) * 1.6 : 0; }, 1);
  // skärgården närmare: holmar och kobbar, några med skog
  ring(1060, 2400, (th) => { const k = fbm1(th * 19 + 40); if (k < 0.58) return 0; const m = (k - 0.58) / 0.42, skog = brus1(th * 3 + 9) > 0.5; return (skog ? 2.5 + m * 7 : 0.8 + m * 2.5) + (skog ? (brus1(th * 380) - 0.5) * 0.7 : 0); }, 0);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('aF', new THREE.Float32BufferAttribute(fj, 1));
  sg.setAttribute('aH', new THREE.Float32BufferAttribute(hh, 1));
  sg.setIndex(idx);
  const silMat = new THREE.ShaderMaterial({
    uniforms: U, fog: false,
    vertexShader: /* glsl */`
      attribute float aF, aH; varying float vF, vH; varying vec3 vW;
      void main(){ vF = aF; vH = aH; vec4 w = modelMatrix * vec4(position, 1.); w.xz += cameraPosition.xz; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSol, uHorB, uHorS, uLand, uSolFarg; uniform float uNatt;
      varying float vF, vH; varying vec3 vW;
      void main(){
        vec3 d = normalize(vW - cameraPosition);
        float mot = max(.5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSol.xz + 1e-5)), 0.);
        vec3 hor = mix(uHorB, uHorS, pow(mot, 2.2));
        // luftperspektiv: kusten längst bort nästan helt i horisontens dis, holmarna tydligare; foten i diset över vattnet
        float dis = mix(.5, .7, vF) + (1. - vH) * .18;
        vec3 l = mix(uLand * 1.35, uLand * .7, smoothstep(.35, .9, vH));                  // ljusare klippfot, mörk skog upptill
        vec3 c = mix(l, hor, clamp(dis, 0., .95));
        c = mix(c, c * .78 + uSolFarg * .05, pow(mot, 4.) * (1. - uNatt));   // motljus: siluetter mörkare mot solen
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sil = new THREE.Mesh(sg, silMat);
  sil.name = 'himmel-horisont'; sil.frustumCulled = false; sil.matrixAutoUpdate = false; sil.renderOrder = -900;
  scen.add(sil);

  // ---------- dygnet ----------
  const K = NYCKLAR.map((k) => ({ el: k[0], f: k.slice(1, 11).map((h) => new THREE.Color(h)), n: k.slice(11) }));
  const ut = Array.from({ length: 10 }, () => new THREE.Color()), un = new Float32Array(5);
  const MANE = new THREE.Vector3(-0.5, 0.6, 0.62).normalize(), riktning = new THREE.Vector3(), ljusR = new THREE.Vector3();
  const mjuk = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function satt(v, tid) {
    // solens höjd: upp 04:30, ned 20:00 (svensk högsommar, något tidigarelagd), högst ≈ 48° mitt på dagen
    const dag = (tid - 4.5) / 15.5;
    const el = dag > 0 && dag < 1 ? Math.sin(Math.PI * dag) * 0.84 : -Math.min(0.14, (dag >= 1 ? tid - 20 : 4.5 - tid) * 0.11);
    // bäring från +z (vattensidan) mot +x: morgon −80°, kväll +60° (solen går ned över fjärden, något åt höger)
    const fi = (-80 + 140 * Math.min(1.05, Math.max(-0.05, dag))) * Math.PI / 180;
    riktning.set(Math.sin(fi) * Math.cos(el), Math.sin(el), Math.cos(fi) * Math.cos(el));
    const eg = el * 180 / Math.PI;
    let i = 0; while (i < K.length - 2 && eg > K[i + 1].el) i++;
    const a = K[i], b = K[i + 1], t = Math.min(1, Math.max(0, (eg - a.el) / (b.el - a.el)));
    for (let k = 0; k < 10; k++) ut[k].copy(a.f[k]).lerp(b.f[k], t);
    for (let k = 0; k < 5; k++) un[k] = a.n[k] + (b.n[k] - a.n[k]) * t;
    const [zen, band, horB, horS, solF, moLj, moSk, land, hemH, hemM] = ut;
    U.uSol.value.copy(riktning); U.uZen.value.copy(zen); U.uBand.value.copy(band); U.uHorB.value.copy(horB); U.uHorS.value.copy(horS);
    U.uSolFarg.value.copy(solF); U.uMoLj.value.copy(moLj); U.uMoSk.value.copy(moSk); U.uLand.value.copy(land);
    U.uGlod.value = un[4]; U.uSkiva.value = mjuk(eg, -1.2, 0.6); const natt = 1 - mjuk(eg, -11, -4); U.uNatt.value = natt;
    // solljuset: följer solen ned till horisonten, sedan tar månen över (som tidigare i hus3d)
    const mane = mjuk(eg, 1, -6);
    ljusR.copy(riktning); if (ljusR.y < 0.05) { ljusR.y = 0.05; ljusR.normalize(); }
    ljusR.lerp(MANE, mane).normalize();
    if (v.sol) {
      v.sol.color.copy(solF);
      v.sol.intensity = un[0];
      v.sol.position.copy(ljusR).multiplyScalar(120).add(v.sol.target.position);
    }
    if (v.hem) { v.hem.color.copy(hemH); v.hem.groundColor.copy(hemM); v.hem.intensity = un[1]; }
    if (v.renderer) v.renderer.toneMappingExposure = un[2];
    if (v.scen) {
      v.scen.environmentIntensity = un[3];
      if (v.scen.fog) v.scen.fog.color.copy(horB).lerp(horS, 0.2).lerp(zen, 0.3).multiplyScalar(0.86);   // diset framför land: mörkare och blåare än himlen vid horisonten
    }
    const gyllen = mjuk(eg, 16, 6) * mjuk(eg, -4, 1);
    const u = v.vatten && v.vatten.uni;
    if (u) {
      ljusR.copy(riktning); if (ljusR.y < 0.02) { ljusR.y = 0.02; ljusR.normalize(); }
      u.uSol.value.copy(ljusR); u.uSolFarg.value.copy(solF).multiplyScalar(mjuk(eg, -2, 2) * (1 - mane) + 0.001 + 0.22 * mane);   // natt: svaga varma glimtar
      u.uHimTopp.value.copy(zen); u.uHimHor.value.copy(horB).lerp(horS, 0.3);
      u.uGyllen.value = gyllen;
      u.uNatt.value = natt * 0.4;   // ljus sommarnatt: vattnet blir aldrig svart (inga stjärnor: de gav vita prickar i vattnet)
    }
  }

  return { kupol, horisont: sil, uniforms: U, satt };
}
