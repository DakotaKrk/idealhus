// Fototexturer för radhusvisaren, efter husritarens motor (idealhus: husritare.js och husritare-inne.js).
// Texturerna (tex/, Poly Haven CC0, 1024² webp: *-diff i sRGB och *-nor) laddas en gång per fil och
// delas; materialen går att använda direkt med en 1 × 1-platshållare (vit resp. plan normal), så att
// inget nytt program kompileras när fotot kommer. Geometrins UV ska vara i meter (meterUV); texturens
// repeat är 1 / meter, så att en ruta av fotot täcker `meter` meter.
//
//   texMaterial(THREE, namn, { meter, renderer, ton, k, nor, ...MeshStandardMaterial-egenskaper })
//     ton: hex – fotot normaliseras mot sitt eget medelvärde och tonas till den här färgen
//          (motorns fotoMaterial: samma foto, ljusare/dovare); k: kontrasten (0 = jämn ton, 1 = fotot).
//          Utan ton används fotot som det är (gånger color).
//     nor: normalkartans styrka (normalScale), standard 0,7. nor: 0 hoppar över normalkartan.
//   meterUV(geometry, { skala, byt, fas }) – boxprojektion i världsmeter efter ytans dominerande axel.
//   himmelMiljo(THREE, renderer) – PMREM-miljö (målad dagshimmel, se nedan).

const BAS = new URL('./tex/', import.meta.url).href;
const KALLA = new Map();     // fil -> { tex: [texturer som delar bilden], bild, snitt, lyss: [] }
const MATCACHE = new Map();

function platshallare(THREE, farg) {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const x = c.getContext('2d'); x.fillStyle = farg ? '#ffffff' : '#8080ff'; x.fillRect(0, 0, 1, 1);
  return new THREE.CanvasTexture(c);
}
// medelfärgen (linjär) ur en 16 × 16-nedskalning (motorns snittFarg)
function snittFarg(THREE, im) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data, s = [0, 0, 0];
    const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += lin(d[i + k]);
    return new THREE.Color(s[0] / 256, s[1] / 256, s[2] / 256);
  } catch (e) { return null; }
}
function kalla(THREE, fil, farg) {
  if (KALLA.has(fil)) return KALLA.get(fil);
  const k = { tex: [], bild: null, snitt: null, lyss: [], farg };
  KALLA.set(fil, k);
  const im = new Image();
  im.decoding = 'async';
  // avkodas utanför huvudtråden innan den blir textur (annars synkront i uppladdningen, 0,1–0,3 s per foto)
  im.onload = () => {
    const klar = () => {
      k.bild = im;
      if (farg) k.snitt = snittFarg(THREE, im);
      // platshållaren (1 × 1) släpps först: en ny storlek kräver en ny GL-textur
      for (const t of k.tex) { t.dispose(); t.image = im; t.needsUpdate = true; }
      k.lyss.forEach(f => f(k)); k.lyss.length = 0;
    };
    if (typeof im.decode === 'function') im.decode().then(klar, klar); else klar();
  };
  let forsok = 0;   // ett nytt försök efter en sekund (tillfälligt nätfel)
  im.onerror = () => { if (forsok++ < 1) setTimeout(() => { im.src = BAS + fil + '.webp?f=1'; }, 1000); else console.warn('radhus-material: texturen saknas', fil); };
  im.src = BAS + fil + '.webp';
  return k;
}
// en textur för (fil, meter): egen repeat, bilden delas med filens övriga texturer
function textur(THREE, fil, farg, meter, aniso) {
  const k = kalla(THREE, fil, farg);
  const t = k.bild ? new THREE.Texture(k.bild) : platshallare(THREE, farg);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = farg ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.repeat.set(1 / meter, 1 / meter);
  t.needsUpdate = true;
  k.tex.push(t);
  return t;
}

// Normalkartor som finns i tex/ (alla diff-filer utom himmel har en)
const UTAN_NOR = new Set(['himmel-dag']);

export function texMaterial(THREE, namn, { meter = 1, renderer = null, ton = null, k = 0.7, nor = 0.7, ...props } = {}) {
  const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 8;
  const nyckel = [namn, meter, ton, k, nor, JSON.stringify(props, (_, v) => (v && v.isColor ? '#' + v.getHexString() : v))].join('|');
  if (MATCACHE.has(nyckel) && MATCACHE.get(nyckel).__T === THREE) return MATCACHE.get(nyckel);
  const mt = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, ...props });
  mt.map = textur(THREE, namn + '-diff', true, meter, aniso);
  if (nor > 0 && !UTAN_NOR.has(namn)) {
    mt.normalMap = textur(THREE, namn + '-nor', false, meter, aniso);
    mt.normalScale = new THREE.Vector2(nor, nor);
  }
  if (ton) {
    // motorns tonade foto: diffuse = ton × mix(1, foto / fotots medel, kontrast); kontrasten 0 tills fotot finns
    const u = { snitt: { value: new THREE.Color(1, 1, 1) }, ton: { value: new THREE.Color(ton) }, kontrast: { value: 0 } };
    const kd = KALLA.get(namn + '-diff');
    const satt = kk => { if (kk.snitt) u.snitt.value.copy(kk.snitt); u.kontrast.value = k; };
    if (kd.bild) satt(kd); else kd.lyss.push(satt);
    mt.userData.foto = u;
    mt.onBeforeCompile = sh => {
      sh.uniforms.fSnitt = u.snitt; sh.uniforms.fTon = u.ton; sh.uniforms.fKontrast = u.kontrast;
      sh.fragmentShader = 'uniform vec3 fSnitt;\nuniform vec3 fTon;\nuniform float fKontrast;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  { vec4 sampledDiffuseColor = texture2D( map, vMapUv );
    vec3 fq = sampledDiffuseColor.rgb / max( fSnitt, vec3( 0.003 ) );
    diffuseColor.rgb *= fTon * mix( vec3( 1.0 ), fq, fKontrast ); }
#endif`);
    };
    mt.customProgramCacheKey = () => 'radhus-foto';
  }
  mt.userData.tex = namn;
  mt.__T = THREE;
  MATCACHE.set(nyckel, mt);
  return mt;
}

// Boxprojektion i världsmeter: varje hörn får UV efter sin normals dominerande axel
// (golv/tak: x,z; väggar mot x: z,y; väggar mot z: x,y). skala: meter per UV-enhet (1 = UV i meter).
// byt: u och v byter plats (t.ex. plankor längs den andra axeln). fas: förskjutning i u (meter).
// Indexerade geometrier görs om till icke-indexerade (hörn delas inte mellan ytor i olika riktningar).
export function meterUV(geometry, { skala = 1, byt = false, fas = 0 } = {}) {
  let g = geometry;
  if (g.index) {
    const ny = g.toNonIndexed();
    for (const n of Object.keys(ny.attributes)) g.setAttribute(n, ny.attributes[n]);
    g.setIndex(null);
    ny.dispose();
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position.array, nr = g.attributes.normal.array, n = g.attributes.position.count;
  let uv = g.attributes.uv;
  if (!uv || uv.count !== n || uv.itemSize !== 2) { uv = new (g.attributes.position.constructor)(new Float32Array(n * 2), 2); g.setAttribute('uv', uv); }
  const s = 1 / skala;
  for (let i = 0; i < n; i++) {
    const X = p[i * 3], Y = p[i * 3 + 1], Z = p[i * 3 + 2], ax = Math.abs(nr[i * 3]), ay = Math.abs(nr[i * 3 + 1]), az = Math.abs(nr[i * 3 + 2]);
    let a, b;
    if (ay >= ax && ay >= az) { a = X; b = Z; } else if (ax >= az) { a = Z; b = Y; } else { a = X; b = Y; }
    if (byt) { const t = a; a = b; b = t; }
    uv.setXY(i, (a + fas) * s, b * s);
  }
  uv.needsUpdate = true;
  return g;
}

// Miljökartan. tex/himmel-dag.webp är (trots namnet) ett nattpanorama i LDR – stjärnhimmel, måne och
// mörk gräsmark – och duger inte som dagsmiljö. I stället motorns målade himmel (himmelEnv: en sfär med
// zenit, horisont och mark i vertexfärger, PMREM), ljus nordisk sommardag. Cachas per renderer.
const MILJO = new WeakMap();
export function himmelMiljo(THREE, renderer) {
  if (!renderer) return null;
  if (MILJO.has(renderer)) return MILJO.get(renderer);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const geo = new THREE.SphereGeometry(10, 64, 32);
  const pos = geo.attributes.position, f = new Float32Array(pos.count * 3);
  const top = new THREE.Color('#9fbfdc'), hor = new THREE.Color('#e9eef0'), mark = new THREE.Color('#8d8a7c'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const yy = pos.getY(i) / 10;
    if (yy < 0) c.copy(hor).lerp(mark, Math.min(1, -yy * 7)); else c.copy(hor).lerp(top, Math.pow(yy, 0.55));
    f[i * 3] = c.r; f[i * 3 + 1] = c.g; f[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(f, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(geo, m));
  const rt = pmrem.fromScene(s, 0.03);
  geo.dispose(); m.dispose(); pmrem.dispose();
  MILJO.set(renderer, rt.texture);
  return rt.texture;
}
