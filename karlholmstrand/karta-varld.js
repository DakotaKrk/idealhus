/* Karlholm Strand – världen runt kartans platta, för filmens låga vyer: skogen och kusten fortsätter utanför kanten,
   havet går vidare till en disig horisont med en fjärran skogskust. I översikterna är allt borta (uVid 0) och plattan
   svävar som en modell. Ett nät för landet (med gles skog närmast kanten) och ett för havet: två ritanrop.
   Landet utanför plattan är en stämningsfull fortsättning, inte en karta över verkligheten. */
export function byggVarld(THREE, { X, Z, SM, B, H, RADIE, hav, himmel, brus, mask, mobil, ram }) {
  const slump = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const uni = { uVid: { value: 0 }, uLyft: himmel.uniforms.uLyft, uHalv: { value: new THREE.Vector2(B / 2, H / 2) }, uRad: { value: ram }, uM: { value: SM }, uBrus: { value: brus },
    uHorB: himmel.uniforms.uHorB, uHorS: himmel.uniforms.uHorS, uHSol: himmel.uniforms.uSol };
  // gemensamt: diset mot himlens egen horisontfärg, och framtoningen (närmast plattan först, horisonten sist)
  const DIS = /* glsl */`
    uniform float uVid, uM, uLyft; uniform vec2 uHalv; uniform vec3 uHorB, uHorS, uHSol;
    vec3 disat(vec3 c, vec3 d, float m){   // d: blickriktning i radens ram, m: avstånd i meter
      float mot = max(.5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uHSol.xz + 1e-5)), 0.);
      return mix(c, mix(uHorB, uHorS, pow(mot, 2.2)) * mix(vec3(1.), vec3(1.3, 1.22, 1.1), uLyft), (1. - exp(-pow(m / 4300., 1.7))) * uVid);
    }
    float framme(vec2 w){ float d = length(max(abs(w) - uHalv, 0.)) / uM; return smoothstep(0., 1., uVid * 1.8 - .8 * (1. - exp(-d / 1300.))); }`;

  /* ---------- kusten: havets gräns i illustrationens bildpunkter, från plattans nedre vänstra hörn och från dess högra kant ---------- */
  const VAST = [[40, 920], [30, 965], [-12, 1010], [-95, 1046], [-150, 1130], [-290, 1185], [-410, 1330], [-690, 1400], [-900, 1620], [-1400, 1800], [-1700, 2300], [-2600, 2700], [-3400, 3900], [-5200, 5200], [-7000, 14000]];
  const OST = [[15000, 2600], [9000, 1500], [6200, 820], [4500, 800], [3500, 440], [2950, 520], [2520, 330], [2230, 385], [2010, 250], [1860, 305], [1760, 285], [1690, 318], [1640, 328]];
  const POLY = [...VAST, [15000, 14000], ...OST], KUST = [VAST, OST];
  const land = (x, y) => {   // meter till kusten, positivt på land
    let inne = false; for (let i = 0, j = POLY.length - 1; i < POLY.length; j = i++) { const a = POLY[i], b = POLY[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inne = !inne; }
    let d = 1e9; for (const K of KUST) for (let i = 0; i + 1 < K.length; i++) { const [ax, ay] = K[i], bx = K[i + 1][0] - ax, by = K[i + 1][1] - ay, t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by))); d = Math.min(d, Math.hypot(x - ax - bx * t, y - ay - by * t)); }
    return (inne ? -d : d) * .767;
  };
  const R2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => slump(a * 17.13 + b * 91.7);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  const fbm = (x, y) => R2(x, y) * .55 + R2(x * 2.1 + 31, y * 2.1 + 7) * .28 + R2(x * 4.3 + 77, y * 4.3 + 3) * .17;

  /* ---------- rutnätet: ringar ut från plattans rundade kant, tätt nära och glest långt bort ---------- */
  const N = mobil ? 300 : 400, D = [0]; while (D[D.length - 1] < 10000) D.push(D[D.length - 1] * 1.17 + 6);
  const kant = [];   // punkter på kanten, jämnt efter längd, medurs
  { const w = B / 2 - RADIE, h = H / 2 - RADIE, b = RADIE * Math.PI / 2, L = 4 * (w + h) + 4 * b;
    for (let i = 0; i < N; i++) { let s = i / N * L;
      const del = [[2 * w, (t) => [-w + t, -H / 2]], [b, (t) => [w + RADIE * Math.sin(t / RADIE), -h - RADIE * Math.cos(t / RADIE)]], [2 * h, (t) => [B / 2, -h + t]], [b, (t) => [w + RADIE * Math.cos(t / RADIE), h + RADIE * Math.sin(t / RADIE)]],
        [2 * w, (t) => [w - t, H / 2]], [b, (t) => [-w - RADIE * Math.sin(t / RADIE), h + RADIE * Math.cos(t / RADIE)]], [2 * h, (t) => [-B / 2, h - t]], [b, (t) => [-w - RADIE * Math.cos(t / RADIE), -h - RADIE * Math.sin(t / RADIE)]]];
      for (const [l, f] of del) { if (s <= l) { kant.push(f(s)); break; } s -= l; } } if (kant.length < N) kant.push([-B / 2 + RADIE, -H / 2]); }
  const bpX = (x) => (x - X(0)) / (X(1) - X(0)), bpY = (z) => (z - Z(0)) / (Z(1) - Z(0));
  const vid = (i, d) => { const [x, z] = kant[i], l = Math.hypot(x, z); return [x + x / l * d * SM, z + z / l * d * SM]; };
  const GRAS = [.075, .125, .036], SKOG = [.024, .07, .02], LJUS = [.036, .096, .024], STEN = [.2, .19, .165], bl = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), st = THREE.MathUtils.smoothstep;
  const skogTat = (x, y, d) => { const n = fbm(x / 210 + 5, y / 210 + 9); const ang = y < 0 && x > 660 && x < 1130 ? st(d, 90, 170) : 1; return st(n, .27, .36) * ang; };   // gläntor; kullens äng fortsätter en bit norrut
  const hojd = (bx, by, d, l, cell) => {   // meter över marken: strand, skog och låga höjder längre bort
    if (l < 0) return [Math.max(-5, l * .12), 0];
    const t = skogTat(bx, by, d) * st(l, 5, 26), kro = (9.5 + 3 * R2(bx / cell, by / cell) + 4 * fbm(bx / 70, by / 70)) * st(d, 8, 75);
    return [.6 + Math.min(1.5, l * .03) + t * kro + 58 * st(d, 420, 3400) * fbm(bx / 900 + 3, by / 900 + 1) * st(l, 10, 260), t];
  };
  const pos = [], col = [], idx = [], hPos = [], hIdx = [], fArt = [];
  D.forEach((d, k) => { const cell = Math.max(13, ((D[k + 1] || d * 1.2) - d) * 4.2);   /* ojämnheterna aldrig finare än rutnätet kan visa */ for (let i = 0; i < N; i++) {
    const [x, z] = vid(i, d), bx = bpX(x), by = bpY(z); let l = land(bx, by) + (k ? (fbm(bx / 60, by / 60) - .5) * Math.min(26, d * .25) : 0);
    if (!k) l = mask(bx, by) > .5 ? -3 : 3;
    const [h, t] = hojd(bx, by, d, l, cell), c = bl(bl(STEN, GRAS, st(l, 1, 9)), bl(SKOG, LJUS, R2(bx / cell / 2, by / cell / 2)), t);
    pos.push(x, h * SM, z); col.push(...c); fArt.push(t); hPos.push(x, 0, z);
    if (k + 1 < D.length) { const a = k * N + i, b = k * N + (i + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); if (k + 1 < D.length) hIdx.push(a, b, a + N, b, b + N, a + N); }
  } });
  // fjärran kuster och holmar ute på havet: skogsryggar på håll (ridåer, diset ger djupet)
  const rida = (x, y, halv, vinkel, hog, fro, n) => {
    const bas = pos.length / 3, c = Math.cos(vinkel), s = Math.sin(vinkel);
    for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, a = u * halv, px = x + a * c, py = y + a * s, m = Math.pow(1 - u * u, .55), h = hog * m * (.45 + .75 * fbm(u * halv / 420 + fro, fro)) + (m > .12 ? (slump(i * 3.1 + fro) - .4) * Math.min(6, hog * .16) : 0);
      pos.push(X(px), -2 * SM, Z(py), X(px), Math.max(0, h) * SM, Z(py)); col.push(...bl(SKOG, STEN, .3), ...SKOG); fArt.push(1, 1);
      if (i < n) idx.push(bas + i * 2, bas + i * 2 + 2, bas + i * 2 + 1, bas + i * 2 + 1, bas + i * 2 + 2, bas + i * 2 + 3); }
  };
  [[2750, 1500, 300, -.5, 20, 1, 70], [3900, 2350, 900, -.75, 40, 2, 150], [5600, 3000, 1700, -.9, 78, 3, 170], [2600, 3600, 1300, -.3, 46, 4, 150], [700, 2850, 420, .1, 24, 5, 80], [900, 5200, 2600, .05, 86, 6, 200], [-900, 3500, 800, .35, 44, 7, 110], [3700, 5200, 1900, -.4, 84, 8, 170], [1750, 2350, 130, -.2, 12, 9, 40], [7600, 2300, 1500, -1.2, 80, 10, 150]].forEach((a) => rida(...a));
  // skogen närmast kanten: enkla granar och lövkronor, så att plattans sista träd går över i skogen
  const sattTrad = (x, z, h, r, lov, fro) => {
    const bas = pos.length / 3, n = 6, c = bl(lov ? LJUS : SKOG, lov ? GRAS : LJUS, slump(fro) * .5), P = (a, rr, y, f) => { pos.push(x + Math.cos(a) * rr * SM, y * SM, z + Math.sin(a) * rr * SM); col.push(c[0] * f, c[1] * f, c[2] * f); fArt.push(1); };
    const varv = lov ? [[.62, .22, .55], [1, .5, .85], [.72, .82, 1.15]] : [[1, .08, .55], [.62, .42, .85], [.3, .72, 1.05]];
    varv.forEach(([rr, y, f], k) => { for (let i = 0; i < n; i++) P((i + k * .5) / n * 6.283 + fro, r * rr * (.8 + slump(fro + i + k * 9) * .4), h * y, f); }); P(0, 0, h, 1.2);
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const a = bas + k * n + i, b = bas + k * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
    for (let i = 0; i < n; i++) idx.push(bas + 2 * n + i, bas + 3 * n, bas + 2 * n + (i + 1) % n);
  };
  for (let i = 0, n = 0; i < 9000 && n < (mobil ? 800 : 1500); i++) {
    const k = Math.floor(slump(i + .3) * N), d = 3 + 330 * Math.pow(slump(i * 1.7 + 4), 1.7), [x, z] = vid(k, d), bx = bpX(x) , by = bpY(z);
    if (land(bx, by) < 12 || skogTat(bx, by, d) < .4 + slump(i + 8) * .4) continue; const lov = slump(i * 2.3) < .4; n++;
    sattTrad(x, z, lov ? 9 + slump(i + 1) * 6 : 12 + slump(i + 2) * 9, lov ? 3.6 + slump(i + 3) * 2 : 2.6 + slump(i + 3) * 1.4, lov, i * 1.37);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aSkog', new THREE.Float32BufferAttribute(fArt, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .3, transparent: true, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = `attribute float aSkog; varying float vSkog; varying vec3 vWv; ${DIS}\n` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSkog = aSkog; { float fr = smoothstep(.05, .6, framme(position.xz)), g0 = .8 * uM; transformed.y = min(position.y, g0) + max(position.y - g0, 0.) * fr * fr; } vWv = transformed;'   /* skogen växer upp och sjunker undan med toningen: inga genomskinliga trädspöken */);
    sh.fragmentShader = `varying float vSkog; varying vec3 vWv; uniform mat3 uRad; uniform sampler2D uBrus; ${DIS}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 mW = vWv.xz / uM; float pxW = sqrt(length(dFdx(mW)) * length(dFdy(mW)));
        vec2 kQ = mW + vWv.y / uM * vec2(.7, .4);   // kronornas mönster följer också höjden
        mat2 vr = mat2(.79, .61, -.61, .79); float sudd = smoothstep(3., 12., pxW);   // tre vridna skalor som bleknar med avståndet: inget upprepat mönster
        float k1 = mix(texture2D(uBrus, kQ / 46.).b * .55 + texture2D(uBrus, vr * kQ / 73. + .2).b * .45, .5, sudd * .8), k2 = mix(texture2D(uBrus, vr * kQ / 17. + .3).b, .5, sudd), k4 = mix(texture2D(uBrus, kQ / 7.3 + .7).b, .5, smoothstep(.6, 2.5, pxW)), k3 = texture2D(uBrus, mW / 910. + .6).b * .5 + texture2D(uBrus, vr * mW / 390.).b * .5;
        diffuseColor.rgb *= mix(.92 + .16 * k3, (-.06 + .5 * k1 + .4 * k2 + .34 * k4) * (.62 + .5 * k3), vSkog);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = 2.2, k0 = texture2D(uBrus, vr * kQ / 73. + .2).b, a = texture2D(uBrus, vr * (kQ + vec2(e, 0.)) / 73. + .2).b - k0, b = texture2D(uBrus, vr * (kQ + vec2(0., e)) / 73. + .2).b - k0;
          normal = normalize(normal - (viewMatrix * vec4(a, 0., b, 0.)).xyz * 5. * vSkog * (1. - smoothstep(1., 4., pxW))); }`)
      .replace('#include <tonemapping_fragment>', `{ vec3 dW = vWv - cameraPosition; gl_FragColor = vec4(disat(gl_FragColor.rgb, uRad * dW, length(dW) / uM), smoothstep(0., .6, framme(vWv.xz))); }
        #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => 'karta-varld-land';
  const landNat = new THREE.Mesh(g, mat); landNat.renderOrder = -3; landNat.frustumCulled = false; landNat.receiveShadow = false;

  /* ---------- havet: samma skuggare, vågor och klocka som plattans vatten ---------- */
  const F = hav.material.fragmentShader, KANT = 'smoothstep(0., -.004, kk)', DISV = '#include <tonemapping_fragment>';
  if (!F.includes(KANT) || !F.includes(DISV)) console.warn('karta-varld: havets skuggare har ändrats');
  Object.assign(hav.uniforms, uni);
  hav.material.fragmentShader = F.replace('void main(){', DIS + '\nvoid main(){').replace(KANT, `mix(${KANT}, 1., smoothstep(.3, .8, uVid))`)
    .replace(DISV, `gl_FragColor.rgb = disat(gl_FragColor.rgb, -v, avst);\n #ifdef VIDA\n gl_FragColor.a *= smoothstep(0., .6, framme(vW.xz));\n #endif\n ${DISV}`);
  hav.material.needsUpdate = true;
  const vit = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); vit.needsUpdate = true;
  const hm = new THREE.ShaderMaterial({ fog: false, transparent: true, depthWrite: false, defines: { ...hav.material.defines, VIDA: '' }, vertexShader: hav.material.vertexShader, fragmentShader: hav.material.fragmentShader });
  hm.uniforms = { ...hav.uniforms, uMask: { value: vit }, uStorlek: { value: new THREE.Vector2(1e4, 1e4) }, uRadie: { value: 0 }, uDjupPa: { value: 0 } };
  hm.onBeforeRender = hav.material.onBeforeRender; hm.name = 'karta-varld-hav';
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hPos, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(hPos.length / 3 * 2).fill(.5), 2)); hg.setIndex(hIdx);
  const havNat = new THREE.Mesh(hg, hm); havNat.position.y = .0006; havNat.renderOrder = -2; havNat.frustumCulled = false;
  hm.side = THREE.DoubleSide; hm.forceSinglePass = true;
  const grupp = new THREE.Group(); grupp.name = 'karta-varld'; grupp.add(landNat, havNat); grupp.visible = false;
  return { grupp, uni, sat(a) { uni.uVid.value = a; grupp.visible = a > .004; } };
}
