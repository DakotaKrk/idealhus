/* Terasshusen i 3D – som Bygg online: välj ett hus (Hus 1–9), kameran flyger fram till huset
   vid kajen, och man kan gå in (från terrassen eller via entrén) och röra sig mellan våningarna.
   Byggs i förväg på ledig tid när kartan närmar sig; kartan lämnar över med window.__hus3dOppna(nr, { fran }).
   Ute: radhus-ute.js. Inne: radhus-inne.js. Mått: radhus-data.js. Miljö: radhus-miljo.js.
   Ta isär: radhus-sprang.js. Gången, guiden och verktygen är tagna från Bygg online (idealhus/husritare*.js, guide3d.js). */
import * as THREE from './lib/three.module.min.js';
import { OrbitControls } from './lib/addons/controls/OrbitControls.js';
import * as RD from './radhus-data.js?v=2';
import { skapaUrval } from './hus3d-urval.js?v=1';
import { vattenFilm } from './vattenfilm.js';
import { sjoVatten, byggStrand } from './radhus-sjo.js?v=22';
import { skapaHimmel } from './radhus-himmel.js?v=10';
import { skapaVerktyg, planKlippMat, planSnitt, planDolda } from './radhus-verktyg.js?v=13';
import { skapaKort } from './hus3d-kort.js?v=2';
import { skapaFilm } from './hus3d-film.js?v=5';
import { forladda as bakatForladda, bygg as bakatBygg } from './radhus-bakat.js?v=2';
// den bakade omgivningen (verktyg/baka): hämtas och avkodas i en arbetare från det att modulen laddas; saknas den,
// är den inaktuell eller ?procedurell: byggs omgivningen i sidan som förut
const BAKAT = (typeof window !== 'undefined' && (window.__bakaUtanBakat || /[?&]procedurell/.test(location.search))) ? null : bakatForladda();

const PRIS = [3240000, 2880000, 2880000, 2880000, 2880000, 2880000, 2880000, 2880000, 2925000];
// status per hus: så som sajten visar dem i dag (alla nio bokade). 'ledig' | 'bokad' | 'sald'
const STATUS = ['bokad', 'bokad', 'bokad', 'bokad', 'bokad', 'bokad', 'bokad', 'bokad', 'bokad'];
const kr = (n) => n.toLocaleString('sv-SE') + ' kr';
const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobil = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
const VATTEN_Y = RD.UTE.kaj.vattenYta;
const MITT_X = RD.B * RD.ANTAL / 2;
const RAD_MITT = new THREE.Vector3(RD.B * RD.ANTAL / 2, 4, RD.D / 2 + 3);

let vy = null;           // allt som hör till den öppna visaren
let bygger = null;

/* ---------- Gränssnittet ---------- */
function byggUi() {
  const rot = document.createElement('div');
  rot.className = 'hus3d';
  rot.setAttribute('role', 'dialog');
  rot.setAttribute('aria-modal', 'true');
  rot.setAttribute('aria-label', 'Terasshusen i 3D');
  rot.innerHTML = `
    <canvas class="hus3d__duk" aria-label="3D-vy av Terasshusen"></canvas>
    <div class="hus3d__slöja"></div>
    <div class="hus3d__vantar glas" role="status" aria-live="polite"><span>Bygger upp Terasshusen</span><b aria-hidden="true"><i></i></b></div>
    <header class="hus3d__topp">
      <div class="hus3d__kort">
        <span class="hus3d__etikett">Karlholm Strand</span>
        <h2 class="hus3d__namn">Terasshusen</h2>
        <p class="hus3d__fakta"><span>9 radhus vid kajen</span><span>5 rum</span><span>140 m²</span></p>
      </div>
      <button type="button" class="hus3d__stang" aria-label="Stäng 3D-visningen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </header>
    <div class="hus3d__gang" aria-hidden="true"></div>
    <div class="hus3d__dip" aria-hidden="true"></div>
    <div class="hus3d__etiketter" aria-hidden="false"></div>
    <div class="hus3d__rum" hidden></div>
    <div class="hus3d__karta glas" hidden aria-label="Planlösning, du är här"><svg viewBox="0 0 1 1"></svg><span class="hus3d__karta-plan">Entréplan</span></div>
    <nav class="hus3d__verktyg" aria-label="Verktyg">
      <button type="button" data-verktyg="plan" aria-pressed="false" title="Planlösning (P)"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zM4 11h7M11 4v10M15 11h5M15 11v9"/></svg><span>Planlösning</span></button>
      <button type="button" data-verktyg="sprang" aria-pressed="false" title="Ta isär (X)"><svg viewBox="0 0 24 24"><path d="M12 3l8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4"/></svg><span>Ta isär</span></button>
      <button type="button" data-verktyg="tur" aria-pressed="false" title="Rundtur (R)"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg><span>Rundtur</span></button>
      <button type="button" data-verktyg="natt" aria-pressed="false" title="Dag och natt (N)"><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg><span>Kväll</span></button>
      <button type="button" data-verktyg="ren" aria-pressed="false" title="Ren vy (H)"><svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg><span>Ren vy</span></button>
      <button type="button" data-verktyg="hel" aria-pressed="false" title="Helskärm (F)"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg><span>Helskärm</span></button>
    </nav>
    <div class="hus3d__sprang glas" hidden>
      <div class="hus3d__sprang-steg" role="group" aria-label="Skikt"></div>
      <div class="hus3d__sprang-rad"><input type="range" min="0" max="1000" value="0" aria-label="Hur mycket huset är isärtaget"><button type="button" class="hus3d__sprang-ihop">Sätt ihop</button></div>
    </div>
    <details class="hus3d__kredit"><summary>Modeller och texturer</summary><ul></ul></details>
    <footer class="hus3d__fot">
      <div class="hus3d__plan" hidden role="group" aria-label="Våning">
        <button type="button" data-plan="0">Entréplan</button><button type="button" data-plan="1">Övre plan</button><button type="button" data-plan="2">Takvåning</button>
      </div>
      <div class="hus3d__rad">
        <div class="hus3d__husval" role="group" aria-label="Välj hus"><i class="hus3d__droppe" aria-hidden="true"></i>${PRIS.map((_, i) => `<button type="button" data-hus="${i + 1}">${i + 1}</button>`).join('')}</div>
        <div class="hus3d__inval">
          <button type="button" class="hus3d__in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10"/></svg><span>Gå in</span></button>
          <button type="button" class="hus3d__in-mer" aria-haspopup="menu" aria-expanded="false" aria-label="Välj väg in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></button>
          <div class="hus3d__inmeny glas" role="menu" hidden>
            <button type="button" role="menuitemradio" aria-checked="true" data-via="terrass"><b>Från terrassen</b><span>Genom altandörren mot vattnet</span></button>
            <button type="button" role="menuitemradio" aria-checked="false" data-via="entre"><b>Via entrén</b><span>Genom ytterdörren på gatusidan</span></button>
          </div>
        </div>
      </div>
      <label class="hus3d__tid"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <input type="range" min="360" max="1380" step="5" value="960" aria-label="Tid på dygnet"><output>16:00</output></label>
    </footer>`;
  document.body.appendChild(rot);
  return rot;
}

/* ---------- Himmel, vatten, ljus ---------- */
function himmelTextur(topp, mitt, horisont) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topp); g.addColorStop(.62, mitt); g.addColorStop(1, horisont);
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function malaHimmel(t, topp, mitt, horisont) {
  const c = t.image, x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topp); g.addColorStop(.62, mitt); g.addColorStop(1, horisont);
  x.fillStyle = g; x.fillRect(0, 0, 4, 256); t.needsUpdate = true;
}
function byggVatten(renderer, scen) {
  // sjöns egen skuggare (radhus-sjo.js: djup, botten, strandskum); speglingen tonas med uSpegelK
  const sjo = sjoVatten(THREE, { renderer }); const uni = sjo.uniforms; const mat = sjo.material;
  uni.uSpegelK = { value: 1 };
  {
    const fs = mat.fragmentShader, rad = 'vec4 sp = texture2D(uSpegel, clamp(su, vec2(.001), vec2(.999)));';
    if (fs.includes(rad)) mat.fragmentShader = fs.replace('uniform sampler2D uSpegel,', 'uniform float uSpegelK; uniform sampler2D uSpegel,').replace(rad, rad + ' sp.a *= uSpegelK;');
  }
  // Spegelmålet tonas och kodas som duken: då delar spegeln alla sina program med duken (annars länkas varje
  // material en gång till), och vattnet räknar tillbaka färgen till ljus där den läses.
  let delad = false;
  {
    const FS = mat.fragmentShader, TA = /textureLod\(uSpegel, (.+?), 0\.\)/g;
    if (TA.test(FS) && FS.includes('void main()')) {
      let f = FS.replace(TA, 'spegelTa($1)'); const i = f.lastIndexOf('\n', f.indexOf('void main()')) + 1;
      f = f.slice(0, i) + `uniform float uExpo;
// spegelbilden ritas med samma program som duken (tonad och kodad); här räknas den tillbaka till ljus
vec3 otona(vec3 c){ c = clamp(c, 0., 1.); c = mix(pow(c * .9478672986 + .0521327014, vec3(2.4)), c * .0773993808, vec3(lessThanEqual(c, vec3(.04045))));
  vec3 y = clamp(mat3(0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118) * c, 0., .93), p = .0245786 - y * .4329510, q = 1. - y * .983729;
  return max(mat3(1.764741, -0.147028, -0.036337, -0.675778, 1.160252, -0.162436, -0.088963, -0.013224, 1.198773) * ((sqrt(p * p + 4. * q * (.000090537 + y * .238081)) - p) / (2. * q)), 0.) * .6 / uExpo; }
vec4 spegelTa(vec2 u){ vec4 s = textureLod(uSpegel, u, 0.); return vec4(otona(s.a > .004 ? s.rgb / s.a : s.rgb) * s.a, s.a); }
` + f.slice(i);
      mat.fragmentShader = f; uni.uExpo = mat.uniforms.uExpo = { value: renderer.toneMappingExposure }; delad = true;
    }
  }
  const film = vattenFilm(THREE);   // spelas och pausas med visaren (delas med kartan)
  const geo = new THREE.PlaneGeometry(2400, 2400, 1, 1); geo.rotateX(-Math.PI / 2);
  const vatten = new THREE.Mesh(geo, mat); vatten.position.y = VATTEN_Y; vatten.receiveShadow = false;
  scen.add(vatten);
  // spegling som three.js Reflector, i lägre upplösning
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
  uni.uSpegel.value = rt.texture;
  if (delad) { rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; }
  const kam = new THREE.PerspectiveCamera(), rotM = new THREE.Matrix4(), vy0 = new THREE.Vector3(), mal = new THREE.Vector3();
  const plan = new THREE.Plane(), k = new THREE.Vector4(), q = new THREE.Vector4(), st = new THREE.Vector2(), UPPV = new THREE.Vector3(0, 1, 0), YP = new THREE.Vector3();
  let rensad = false;
  // styrka 0…1 tonar speglingen (ingen plötslig ändring när kvaliteten sänks); upplösningen är fast,
  // så målet skapas en gång och aldrig mitt i en åkning
  function spegla(kamera, styrka = 1) {
    uni.uSpegelK.value = styrka; if (delad) uni.uExpo.value = renderer.toneMappingExposure;
    if (styrka <= 0) {   // ingen spegling: töm målet en gång så att ingen gammal spegelbild ligger kvar och smetas ut
      if (!rensad) { const fore = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(fore); rensad = true; }
      return;
    }
    rensad = false;
    renderer.getDrawingBufferSize(st);
    const f = mobil ? .4 : .75, w = Math.max(2, Math.round(st.x * f)), hh = Math.max(2, Math.round(st.y * f));
    if (rt.width !== w || rt.height !== hh) rt.setSize(w, hh);
    const y = vatten.position.y;
    vy0.setFromMatrixPosition(kamera.matrixWorld); rotM.extractRotation(kamera.matrixWorld);
    mal.set(0, 0, -1).applyMatrix4(rotM).add(vy0);
    kam.position.set(vy0.x, 2 * y - vy0.y, vy0.z); mal.y = 2 * y - mal.y;
    kam.up.set(0, 1, 0).applyMatrix4(rotM); kam.up.y *= -1; kam.lookAt(mal);
    kam.near = kamera.near; kam.far = kamera.far; kam.updateMatrixWorld();
    kam.projectionMatrix.copy(kamera.projectionMatrix);
    uni.uSpegelM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(kam.projectionMatrix).multiply(kam.matrixWorldInverse);
    plan.setFromNormalAndCoplanarPoint(UPPV, YP.set(0, y, 0)).applyMatrix4(kam.matrixWorldInverse);
    k.set(plan.normal.x, plan.normal.y, plan.normal.z, plan.constant);
    const P = kam.projectionMatrix.elements;
    q.set((Math.sign(k.x) + P[8]) / P[0], (Math.sign(k.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    k.multiplyScalar(2 / k.dot(q)); P[2] = k.x; P[6] = k.y; P[10] = k.z + 1 - .0005; P[14] = k.w;
    vatten.visible = false;
    // spegelbilden ritas alltid utan planvyns snitt: då räcker en uppsättning program för spegelmålet
    const fore = renderer.getRenderTarget(), bg = scen.background, cp = renderer.clippingPlanes;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); scen.background = null; renderer.clear();
    if (cp.length) renderer.clippingPlanes = [];
    renderer.render(scen, kam);
    renderer.clippingPlanes = cp;
    scen.background = bg; renderer.setRenderTarget(fore); vatten.visible = true;
  }
  return { vatten, uni, spegla, film, rt, sjo, delad };
}

/* ---------- Kamerans flygningar ---------- */
// klockan (provning kan frysa den med window.__hus3dKlocka och stega bild för bild)
const klocka = () => (typeof window.__hus3dKlocka === 'number' ? window.__hus3dKlocka : performance.now());
const jamn = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
// Farten bärs över: varje ny åkning börjar med kamerans nuvarande hastighet (v.kfart, v.mfart i m/s) och
// låter den klinga av med Hermite-basen h(t) = t(1 − t)², medan själva förflyttningen följer en takt
// som börjar i vila (e′(0) = 0). Summan har exakt den gamla hastigheten i början – inga ryck när en
// åkning avbryts av en annan, när kartan lämnar över eller när man drar.
const barH = (t) => t * (1 - t) * (1 - t);
const NOLL = new THREE.Vector3();
function bar(v, ms) {
  // hastigheten som bärs; tak så att en hastig hand inte slungar kameran förbi målet
  const T = ms / 1000, v0 = (v.kfart || NOLL).clone(), m0 = (v.mfart || NOLL).clone(), tak = 14 / Math.max(.3, T);
  if (v0.length() > tak) v0.setLength(tak);
  if (m0.length() > tak) m0.setLength(tak);
  return { v0: v0.multiplyScalar(T), m0: m0.multiplyScalar(T) };
}
// opt.fov: synfältet glider dit; opt.takt: 'in' (accelererar, för att lämna)
function flyg(v, pos, mal, ms = 2200, bage = 0, opt = {}) {
  return new Promise((klar) => {
    if (v.flygning && v.flygning.klar) v.flygning.klar();
    v.glid = null;
    const p0 = v.kamera.position.clone(), m0 = v.styr.target.clone(), t0 = klocka(), f0 = v.kamera.fov;
    const tid = lugn ? 1 : ms, B = bar(v, tid);
    const ease = opt.takt === 'in' ? (t) => t * t * (3 - 2 * t) : jamn;
    const f = (nu) => {
      const t = Math.min(1, (nu - t0) / tid), e = ease(t), h = barH(t);
      v.kamera.position.lerpVectors(p0, pos, e).addScaledVector(B.v0, h);
      if (bage) v.kamera.position.y += Math.sin(Math.PI * e) * bage;     // svepande båge, som en drönare
      v.styr.target.lerpVectors(m0, mal, e).addScaledVector(B.m0, h);
      if (opt.fov) { v.kamera.fov = f0 + (opt.fov - f0) * e; v.kamera.updateProjectionMatrix(); }
      if (t >= 1) { v.flygning = null; klar(); }
    };
    f.klar = klar;
    v.flygning = f;
  });
}
// Från kartans kamera till kajvyn i en enda båge (Catmull–Rom) utan att stanna emellan. Kartan lämnar
// över sin hastighet (fran.fart); den bärs in i bågen och klingar av medan kameran bromsar in framför huset.
// opt.regi(t) körs varje bild med resans andel t (0…1) och svarar true när något den väntar på inte är klart:
// då saktar resan in mjukt (fart → 0,28, högst 2,4 s extra) i stället för att stanna – ingen tvärbroms, inget hopp.
function flygBage(v, pos, mal, ms = 2600, opt = {}) {
  return new Promise((klar) => {
    if (v.flygning && v.flygning.klar) v.flygning.klar();
    v.glid = null;
    const p0 = v.kamera.position.clone(), m0 = v.styr.target.clone(), f0 = v.kamera.fov, f1 = v.kamera.aspect < 1 ? 55 : 42;
    const mitt = p0.clone().lerp(pos, .5); mitt.y = Math.max(mitt.y, THREE.MathUtils.lerp(p0.y, pos.y, .35)); mitt.x = THREE.MathUtils.lerp(p0.x, pos.x, .65);
    if (opt.sving) mitt.addScaledVector(opt.sving, 1);
    const kurva = new THREE.CatmullRomCurve3([p0, mitt, pos], false, 'centripetal'); kurva.arcLengthDivisions = 300;
    const tid = lugn ? 1 : ms, B = bar(v, tid);
    // med fart in: takten börjar i vila och farten bärs av h(t); utan: en mjuk start i vila
    // kartans kamera stod still (ingen fart att bära in): helt mjuk start från vila, inget ryck till full fart
    const vila = !v.kfart || v.kfart.length() < .3;
    const ease = vila ? (t) => t * t * t * (t * (t * 6 - 15) + 10) * .55 + t * t * (3 - 2 * t) * .45 : (t) => t * t * t * (t * (t * 6 - 15) + 10) * .35 + jamn(t) * .65;
    let t = 0, forra = klocka(), fart = 1, extra = 0;
    const f = (nu) => {
      const dt = Math.min(.1, Math.max(0, (nu - forra) / 1000)); forra = nu;
      const bromsa = opt.regi ? opt.regi(t) : false;
      fart += ((bromsa && extra < 2.4 ? .28 : 1) - fart) * (1 - Math.exp(-dt / .3));
      if (fart < .999) extra += dt * (1 - fart);
      t = lugn ? 1 : Math.min(1, t + dt * fart * 1000 / tid);
      if (t >= 1 && opt.regi) opt.regi(1);
      const e = Math.min(1, Math.max(0, ease(t))), h = barH(t);
      kurva.getPointAt(e, v.kamera.position).addScaledVector(B.v0, h);
      v.styr.target.lerpVectors(m0, mal, e).addScaledVector(B.m0, h);
      v.kamera.fov = f0 + (f1 - f0) * e; v.kamera.updateProjectionMatrix();
      if (t >= 1) { v.flygning = null; klar(); }
    };
    f.klar = klar;
    v.flygning = f;
  });
}

/* ---------- Förvärmning: program, texturer och mål i förväg, på ledig tid ----------
   Allt som annars görs i första bilden efter ett klick (länkning av shaderprogram, uppladdning av
   texturer, skuggkartan, spegelmålet) görs här i förväg. Programmen länkas parallellt i drivrutinen
   (KHR_parallel_shader_compile) och används först när de är klara, så huvudtråden väntar aldrig på dem.
   Varje variant kompileras: duken, spegelmålet, planvyns snitt och sprängvyns egna klipplan. */
// väntar någon på visaren (klickat innan den hunnit bli klar: laddar) går stegen direkt i stället för på ledig tid
// (kartan tar annars all ledig tid, och varje steg väntade sin maxtid)
const ledigt = (fn, timeout = 2000) => (laddar ? setTimeout(() => fn({ timeRemaining: () => 8, didTimeout: true }), 0)
  : typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout }) : setTimeout(() => fn({ timeRemaining: () => 10, didTimeout: false }), 30));
let senastInput = 0, brad = false;   // brad: man har redan bett om visaren
['pointerdown', 'wheel', 'touchstart', 'keydown', 'scroll'].forEach((t) => addEventListener(t, () => { senastInput = performance.now(); }, { passive: true, capture: true }));
// en lugn stund för ett tungt steg: ledig tid, ingen inmatning på 350 ms (ett steg mitt i en rullning
// hackar sidan) och, med visaren öppen, ingen pågående åkning. Brådskar det (man vill gå in) går det direkt.
function lugnStund(v, max = 8000) {
  const t0 = performance.now();
  return new Promise((r) => {
    const f = () => {
      const nu = performance.now();
      const rorelse = v && v.oppen ? (v.flygning || v.anim) : nu - senastInput < 350;
      if ((!v && brad) || (v && v.bradska) || !rorelse || nu - t0 > max) r(); else setTimeout(() => ledigt(f, 600), 120);
    };
    if ((!v && brad) || (v && v.bradska)) r(); else ledigt(f, 1200);
  });
}
// väntar tills alla program är länkade (utan parallell länkning: en länkning per ledig stund) och hämtar
// sedan deras uniform- och attributlistor på ledig tid. Det är den första användningen av ett program som
// annars gör synkrona anrop till GPU-processen mitt i en bildruta – de väntar in allt som ligger i kö där.
function programKlara(r) {
  const P = r.info.programs || [], gl = r.getContext(), par = r.extensions.has('KHR_parallel_shader_compile');
  return new Promise((ok) => {
    const hamta = (d) => {
      const t0 = performance.now();
      for (const p of P) {
        if (p.__hamtad || !p.__klar) continue;
        if ((d && !d.didTimeout && d.timeRemaining() < 3) || performance.now() - t0 > 10) { ledigt(hamta, 300); return; }
        try { p.getUniforms(); p.getAttributes(); } catch (e) { /* görs vid första användningen */ }
        p.__hamtad = true;
      }
      ok();
    };
    const f = (d) => {
      let kvar = 0; const t0 = performance.now();
      for (const p of P) {
        if (p.__klar) continue;
        // högst ~8 ms frågor per varv: en fråga kan vänta på drivrutinen när många länkas samtidigt
        if (par) { if (performance.now() - t0 < 8 && p.isReady()) p.__klar = true; else kvar++; }
        else if (!kvar && (!d || d.didTimeout || d.timeRemaining() > 3)) { gl.getProgramParameter(p.program, gl.LINK_STATUS); p.__klar = true; }
        else kvar++;
      }
      if (!kvar) ledigt(hamta, 300); else if (par) setTimeout(f, 16); else ledigt(f, 300);
    };
    f();
  });
}
const tomScen = new THREE.Scene();
let mal1 = null, klippAtrapp = null;
// three.js läser klippningens antal plan ur sitt inre läge när ett program väljs. En tom ritning med
// planen som globala sätter det läget (antal = planen, inga skärningar); en atrapp med egna plan och
// clipIntersection sätter läget som sprängvyns material behöver.
function klippLage(v, globala, lokal = null) {
  const r = v.renderer; if (!mal1) mal1 = new THREE.WebGLRenderTarget(1, 1);
  const fore = r.getRenderTarget(), cp = r.clippingPlanes;
  r.clippingPlanes = globala; r.setRenderTarget(mal1);
  if (lokal) {
    if (!klippAtrapp) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); klippAtrapp = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); klippAtrapp.frustumCulled = false; tomScen.add(klippAtrapp); }
    const m = klippAtrapp.material;
    if (m.clippingPlanes !== lokal.planes || m.clipIntersection !== lokal.ci) { m.clippingPlanes = lokal.planes; m.clipIntersection = lokal.ci; m.needsUpdate = true; }
    klippAtrapp.visible = true;
  } else if (klippAtrapp) klippAtrapp.visible = false;
  r.render(tomScen, v.kamera);
  r.setRenderTarget(fore); r.clippingPlanes = cp;
}
// startar länkningen av alla program som objekten behöver, för duken och för spegelmålet
const DJUP = new Map(), SKUGG_SIDA = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
function djupVariant(m) {
  const alfa = !!(m.alphaMap || m.alphaTest > 0 || (m.map && m.alphaTest > 0)), sida = m.shadowSide ?? SKUGG_SIDA[m.side];
  const k = (alfa ? 'a' + (m.map ? 'm' : '') + (m.alphaMap ? 'A' : '') : '') + '|' + sida;
  let d = DJUP.get(k);
  if (!d) {
    d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.side = sida;
    if (alfa) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; }
    DJUP.set(k, d);
  }
  return d;
}
let skuggMalRt = null;
function skuggMal() { return (skuggMalRt ||= new THREE.WebGLRenderTarget(1, 1)); }
function kompilera(v, objekt = v.scen, { globala = [], spegel = true } = {}) {
  const r = v.renderer, fore = r.getRenderTarget();
  const rot = objekt.isObject3D ? objekt : { traverse: (f) => objekt.forEach((o) => o.traverse(f)), traverseVisible() {} };
  fokusAlla(v, rot);
  try {
    klippLage(v, globala);
    r.setRenderTarget(null); r.compile(rot, v.kamera, v.scen);
    if (spegel) {
      // spegelns variant bara för det spegeln faktiskt ritar: lager 0, inte inne, inte isärvyn (spegelUrval
      // klassar först) – inredningen och allt som spegeln hoppar över får ingen andra programuppsättning
      spegelUrval(v, true);
      const inne = v.inneMod && v.inneMod.grupp, sp = v.sprangObj && v.sprangObj.grupp;
      const iSpegeln = (o) => { if (o.userData.__spg === 1 || !(o.layers.mask & 3)) return false; for (let x = o; x; x = x.parent) if (x === inne || x === sp) return false; return true; };
      const srot = { traverse: (f) => rot.traverse((o) => { if (iSpegeln(o)) f(o); }), traverseVisible() {} };
      if (!v.vatten.delad) { r.setRenderTarget(v.vatten.rt); r.compile(srot, v.kamera, v.scen); }   // (delade program: inget att kompilera)
    }
    // skuggans djupprogram: three.js skuggpass ritar med egna djupmaterial (RGBA-packat, sidan vänd) som
    // compile() aldrig ser – annars länkas de synkront i första skuggritningen. Samma nyckel = samma program,
    // så ett eget djupmaterial med samma inställningar länkar exakt det program skuggpasset sedan använder.
    {
      const proxy = [];
      rot.traverse((o) => {
        if (!o.castShadow || !(o.isMesh) || !o.material || !o.geometry) return;
        [].concat(o.material).forEach((m) => { if (!m) return; const d = o.customDepthMaterial || djupVariant(m); const x = Object.create(o); x.material = d; proxy.push(x); });
      });
      if (proxy.length) { r.setRenderTarget(skuggMal()); r.compile({ traverse: (f) => proxy.forEach(f), traverseVisible() {} }, v.sol.shadow.camera, v.scen); }
    }
    // material med egna klipplan (sprängvyn): ett läge per sorts plan
    const grupper = new Map();
    rot.traverse((o) => { if (!o.material) return; [].concat(o.material).forEach((m) => { if (m.clippingPlanes && m.clippingPlanes.length) { const k = m.clippingPlanes.length + '|' + !!m.clipIntersection; if (!grupper.has(k)) grupper.set(k, { planes: m.clippingPlanes, ci: !!m.clipIntersection, o: new Set() }); grupper.get(k).o.add(o); } }); });
    grupper.forEach((g) => {
      const del = { traverse: (f) => g.o.forEach(f), traverseVisible() {} };
      klippLage(v, globala, g);
      r.setRenderTarget(null); r.compile(del, v.kamera, v.scen);   // spegeln ritas aldrig med klipplanen (planen, isär)
    });
    const P = r.properties;
    rot.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { if (m) P.get(m).__h3d = true; }); });
  } catch (e) { console.warn('hus3d kompilera', e); }
  finally { r.setRenderTarget(fore); klippLage(v, []); }
}
// samma kompilering i små bitar (ingen lång uppgift på huvudtråden): några nät i taget, storleken anpassas så att
// varje bit tar högst ~25 ms (programmens text byggs i JS; länkningen sker parallellt i drivrutinen)
async function kompileraStegvis(v, grupper, budget = 25) {
  const lista = [];
  [].concat(grupper).filter(Boolean).forEach((g) => g.traverse((o) => { if (o.material && o.geometry) lista.push({ traverse: (f) => f(o) }); }));
  let i = 0, n = 2;
  while (i < lista.length) {
    const t0 = performance.now(), del = lista.slice(i, i + n);
    kompilera(v, del); i += del.length;
    const dt = performance.now() - t0;
    n = dt < budget * .5 ? Math.min(64, n * 2) : dt > budget ? Math.max(1, n >> 1) : n;
    await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
  }
}
function texturer(objekt) {
  const s = new Set(), ta = (t) => { if (t && t.isTexture) s.add(t); };
  const varj = (o) => [].concat(o.material || []).forEach((m) => { for (const k in m) ta(m[k]); if (m.uniforms) for (const k in m.uniforms) ta(m.uniforms[k] && m.uniforms[k].value); });
  if (objekt.isObject3D) objekt.traverse(varj); else objekt.forEach((o) => o.traverse(varj));
  return s;
}
const uppladdad = new WeakSet();
// laddar upp texturerna en i taget på ledig tid (mipmaps görs samtidigt). Bilder avkodas först utanför
// huvudtråden (decode()), annars avkodas de synkront i uppladdningen. En bild som ännu laddas laddas upp
// när den kommit – inte i den bildruta där den först syns.
function laddaUpp(v, lista) {
  const kö = [...lista].filter((t) => !uppladdad.has(t) && !t.isVideoTexture && !t.isRenderTargetTexture && !t.isCubeTexture);
  const sen = [];
  const ladda = async (t) => {
    const img = t.image;
    if (img && typeof img.decode === 'function') { try { await img.decode(); } catch (e) { /* laddas ändå */ } }
    await new Promise((r) => ledigt(r, 60));   // (600 ms per textur blev sekunder när kartan tar all ledig tid)
    if (!t.image || t.version === 0) return;
    // skärpan i sned vinkel (mark, tak, fasader): full anisotropi på allt som har mipmappar (före uppladdningen)
    if (t.generateMipmaps !== false && t.minFilter >= THREE.NearestMipmapNearestFilter && t.minFilter !== THREE.LinearFilter && t.minFilter !== THREE.NearestFilter) t.anisotropy = Math.max(t.anisotropy || 1, Math.min(16, v.renderer.capabilities.getMaxAnisotropy()));
    try { v.renderer.initTexture(t); uppladdad.add(t); } catch (e) { /* laddas vid första bilden */ }
  };
  return (async () => {
    for (const t of kö) {
      const img = t.image;
      if (!img && !t.isDataTexture) continue;
      if (img && img.complete === false) {   // laddas fortfarande: upp när den är klar, utan att vänta här
        sen.push(new Promise((r) => img.addEventListener('load', () => r(ladda(t)), { once: true })));
        continue;
      }
      if (img && img.readyState !== undefined && img.readyState < 2) continue;
      await ladda(t);
    }
    void sen;
  })();
}
// en ritning i ett visst läge, på en liten yta, för det som inte går att kompilera i förväg
// (skuggkartans djupprogram, målen). Med visaren öppen görs den i nästa bildruta före den riktiga
// ritningen, som ritar över allt – den syns aldrig.
const vp0 = new THREE.Vector4();
function varmRitning(v, stall) {
  return new Promise((ok) => {
    const gor = () => {
      const r = v.renderer, tillbaka = stall ? stall() : null;
      try {
        r.getViewport(vp0); r.setViewport(0, 0, 16, 16);
        r.shadowMap.needsUpdate = true; r.render(v.scen, v.kamera);
        r.setViewport(vp0);
      } catch (e) { console.warn('hus3d förvärmning', e); }
      if (tillbaka) tillbaka();
      v.renderer.shadowMap.needsUpdate = true;
      ok();
    };
    if (v.oppen && v.ramId) (v.foreKo ||= []).push(gor); else gor();
  });
}
// Förvärmningen i små delar: första ritningen av ett nät laddar upp dess buffertar, länkar skuggans
// djupprogram och spegelns – gjort på en gång tog det över en sekund i en enda uppgift. Här ritas scenen
// del för del (högst ~60 000 hörn eller 24 nät per bildruta, på en 16 × 16-yta), med skuggan och spegeln,
// och delarna krymps om en del ändå tar för lång tid. Medan visaren syns görs det som en vanlig varmRitning.
async function varmDelvis(v, stall = null, delar = null) {
  if (v.oppen && v.ramId) return varmRitning(v, stall);
  const iDelar = delar ? (o) => { for (let x = o; x; x = x.parent) if (delar.includes(x)) return true; return false; } : () => true;
  const r = v.renderer;
  // bara det som redan har sina program (nyss inlästa nät – bilen, miljöns delar – väntar i skanna() på sin
  // egen kompilering; att rita dem här länkade programmen synkront, 200–400 ms per nät)
  const PR = r.properties, harProg = (m) => { const x = m && PR.get(m); return !!(x && x.programs && x.programs.size); };
  const ALLA = [], L = [];
  { const tb = stall ? stall() : null;
    v.scen.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o !== klippAtrapp) { ALLA.push(o); if ((o.layers.mask & 5) && [].concat(o.material).every(harProg) && iDelar(o)) L.push(o); } });
    if (tb) tb(); }
  const ror = (o) => (o.geometry && o.geometry.attributes && o.geometry.attributes.position ? o.geometry.attributes.position.count : 100) * (o.isInstancedMesh ? Math.min(o.count, 40) : 1);
  const vatten = v.vatten.vatten;
  // ett steg i taget, helt inom en uppgift: läget (stall), allt annat dolt, delen ritas, allt tillbaka –
  // mellan stegen är scenen orörd (visaren kan öppnas när som helst utan en tom bild)
  const steg = (del, spegel = true) => {
    const tb = stall ? stall() : null, syn = ALLA.map((o) => o.visible), vs = vatten.visible;
    ALLA.forEach((o) => { o.visible = false; }); del.forEach((o) => { o.visible = true; });
    try {
      r.getViewport(vp0); r.setViewport(0, 0, 16, 16);
      r.shadowMap.needsUpdate = true; r.render(v.scen, v.kamera);
      r.setViewport(vp0);
      if (spegel) v.vatten.spegla(v.kamera, 1);
    } catch (e) { console.warn('hus3d förvärmning', e); }
    finally { ALLA.forEach((o, k) => { o.visible = syn[k]; }); vatten.visible = vs; if (tb) tb(); }
  };
  const nasta = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
  // tomma ritningar först, var för sig: skuggkartans och spegelns mål och bakgrunden, utan något nät
  await nasta(); if (!(v.oppen && v.ramId)) steg([], false);
  await nasta(); if (!(v.oppen && v.ramId)) steg([], true);
  let maxH = 60000, maxN = 24, i = 0;
  while (i < L.length) {
    await nasta();
    if (v.oppen && v.ramId) break;   // visaren öppnades under tiden: resten i en vanlig ritning nedan
    const del = []; let h = 0;
    while (i < L.length && del.length < maxN && (h < maxH || !del.length)) { const o = L[i++]; del.push(o); h += ror(o); }
    const t0 = performance.now();
    steg(del);
    const dt = performance.now() - t0;
    if (dt > 45) { maxH = Math.max(8000, maxH / 2); maxN = Math.max(4, maxN >> 1); }
    else if (dt < 12) { maxH = Math.min(240000, maxH * 1.5); maxN = Math.min(80, maxN + 8); }
  }
  r.shadowMap.needsUpdate = true;
  if (i < L.length) return varmRitning(v, stall);
}
// Nya objekt (miljön fylls stegvis) och material som inte gått igenom kompilera(): helt nya döljs tills
// deras program är länkade och texturerna uppladdade; har de redan ett program för duken hålls de bara
// utanför spegeln (lager 1) tills spegelprogrammet finns. Inget program länkas mitt i en bildruta.
// fokusets och isoleringens tillsats i alla material som ännu inte har ett program (inget länkas om)
function fokusAlla(v, rot, tving = false) {
  const P = v.renderer.properties;
  rot.traverse((o) => {
    if (!o.material) return;
    [].concat(o.material).forEach((m) => { if (m && !m.userData.__fok && (tving || !P.get(m).currentProgram)) { const fore = !!P.get(m).currentProgram; fokusMaterial(m); if (fore && m.userData.__fok) m.needsUpdate = true; } });
    // radens egna nät: skuggan med samma ruta
    if (o.isMesh && !o.isInstancedMesh && o.castShadow && !o.customDepthMaterial && v.ute && isUte(v, o)) {
      const m = [].concat(o.material)[0];
      if (m && !m.alphaMap && !(m.alphaTest > 0) && !m.transparent) o.customDepthMaterial = fokusDjup();
    }
  });
}
function isUte(v, o) { for (let x = o; x; x = x.parent) if (x === v.ute.grupp) return true; return false; }
function skanna(v) {
  if (v.skannar) return;
  const nya = [], P = v.renderer.properties;
  v.scen.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material || o === klippAtrapp) return;
    if ([].concat(o.material).every((m) => !m || P.get(m).__h3d)) return;
    nya.push(o);
  });
  if (!nya.length) return;
  v.skannar = true;
  nya.forEach((o) => {
    const harProg = [].concat(o.material).every((m) => !m || P.get(m).currentProgram);
    o.userData.__lag = o.layers.mask; o.layers.set(1);
    if (!harProg && !o.userData.__vantar) { o.userData.__syns = o.visible; o.userData.__dold = true; o.visible = false; }
  });
  kompilera(v, nya);   // (fokusAlla inuti)
  programKlara(v.renderer).then(() => laddaUpp(v, texturer(nya))).then(() => {
    nya.forEach((o) => { o.layers.mask = o.userData.__lag; if (o.userData.__dold) { o.userData.__dold = false; if (!o.visible) o.visible = o.userData.__syns; } });
    v.skannar = false;
    v.renderer.shadowMap.needsUpdate = true;
  });
}
// Spegelns urval: vattnet speglar raden, kajen, båtarna, träden, marken och himlen. Bilar, småsaker,
// planteringar och stadens fönsterglas flyttas till lager 2 – duken och skuggan ser lager 2,
// spegelkameran (bara lager 0) gör det inte. Raden och inredningen rörs inte (deras klicklådor plockas i lager 0).
// Små ting långt från raden kastar ingen skugga (de hamnar ändå utanför skuggrutan).
const UTAN_SPEGEL = /^(volvo|laddkabel|karta-villabilar|karta-smadelar|karta-kvarter-glas|markvaxter|miljo-blomma|vaxt-gras|ute-sak-|strand-ting|strand-beslag|ph-(?!ocean))/;
const SPG_S = new THREE.Sphere(), SPG_R = new THREE.Vector3();
function spegelUrval(v, tvinga = false) {
  if (v.skannar && !tvinga) return;
  const inne = v.inneMod && v.inneMod.grupp, ute = v.ute && v.ute.grupp, sp = v.sprangObj && v.sprangObj.grupp;
  SPG_R.set(MITT_X, 0, RD.D / 2);
  v.scen.traverse((o) => {
    if (!(o.isMesh || o.isPoints) || o.userData.__spg !== undefined || o.layers.mask !== 1 || o.userData.__dold || !o.geometry) return;
    // växternas skuggnät (antalet är noll i duken och spegeln) och det osynliga växtnätet: bara i skuggkartan
    // respektive ingenstans – annars binds deras program i varje pass för inga trianglar
    if (/^vaxt-.+-skugga$/.test(o.name)) { o.userData.__spg = 1; o.layers.set(3); return; }
    if (o.name === 'vaxt-vaxer') { o.userData.__spg = 1; o.layers.set(5); return; }
    let rad = false; for (let x = o.parent; x; x = x.parent) if (x === inne || x === sp) { o.userData.__spg = 0; return; } else if (x === ute) rad = true;
    const namn = o.name || (o.parent && o.parent.name) || '';
    // vad vattnet aldrig visar (spegelpasset ≤ 70 anrop): det som står bakom raden (gatusidan, staden bakom),
    // marken (ligger platt, speglas inte synligt), småsaker, och det långt bort som inte står vid vattnet
    let liten = false, osynlig = false;
    {
      let bs = null;
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); bs = o.boundingSphere; }
      else { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); bs = g.boundingSphere; }
      if (bs) {
        SPG_S.copy(bs).applyMatrix4(o.matrixWorld);
        const c = SPG_S.center, r = SPG_S.radius, topp = c.y + r, havet = c.z - r > RD.D + 2;
        if (!o.isInstancedMesh) liten = r < (rad ? .9 : 2.5);
        if (!rad && !o.isInstancedMesh && o.castShadow && r < 2 && c.distanceTo(SPG_R) > 60) o.castShadow = false;
        if (rad) osynlig = /^ute-mark-(?!kajkant|brygga)/.test(namn) || /^(skymmare|entredorr|ute-sak-|brevlad|soptunn|cykel|ute-vaxt-|ute-gardin|ute-krans|ute-kajribbor)/.test(namn) || (c.z + r < RD.D * .45 && r < 8);
        else if (!/^himmel/.test(namn) && !havet) {
          const bakom = c.z + r < -2 && topp < 22;                    // bakom raden och inte högre än den
          const fjarr = c.distanceTo(SPG_R) > 220 && topp < 30;       // staden långt bort (inte vid stranden)
          const platt = topp < 1.2 && r > 3;                          // mark, vägar, gräsmattor
          osynlig = bakom || fjarr || platt;
        }
      }
    }
    const ut = UTAN_SPEGEL.test(namn) || liten || osynlig;
    o.userData.__spg = ut ? 1 : 0;
    if (ut) o.layers.set(2);
  });
}
function vakta(v) {
  const f = () => { skanna(v); setTimeout(() => ledigt(f, 800), v.oppen ? 350 : 1500); };
  ledigt(f, 800);
}

/* ---------- Uppbyggnaden (första öppningen): raden växer fram ur grunden ----------
   Ett lutande klipplan på radens egna material stiger från grunden till taket och vandrar längs raden
   (hus 1 först), med mjuk in-ut-takt under åkningens sista del. Programvarianten (ett eget klipplan,
   också i skuggan) kompileras i förväg; är den inte klar, eller går det trögt, hoppas uppbyggnaden över. */
const BYGG = new THREE.Plane(new THREE.Vector3(-.25, -1, 0).normalize(), 0), BYGG_PL = [BYGG], BYGG_LUT = .25;
function byggHojd(h) { BYGG.constant = (h) * Math.hypot(BYGG_LUT, 1); }   // synligt där y ≤ h − 0,25·x
// omgivningen (radhus-miljo, radhus-sjo): ett vågrätt plan som bara gäller inom NARA meter från radens mitt
// (clipIntersection: bortklippt bara där fragmentet är ovanför planet OCH inne i rutan). Samma område som
// kartan sänker (karta3d.js naraOm): det kartan lät sjunka reser sig här, allt utanför står kvar som på kartan.
const NARA = RD.B * RD.ANTAL / 2 + 55;
const BYGG_M = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
const BYGG_MPL = [BYGG_M, new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)];
{ const cx = RD.B * RD.ANTAL / 2, cz = RD.D / 2; BYGG_MPL[1].constant = cx - NARA; BYGG_MPL[2].constant = -(cx + NARA); BYGG_MPL[3].constant = cz - NARA; BYGG_MPL[4].constant = -(cz + NARA); }
function byggHojdM(h) { BYGG_M.constant = h; }   // synligt där y ≤ h (inom rutan)
function uteMaterial(v) { const s = new Set(); v.ute.grupp.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => m && s.add(m)); }); return s; }
function byggKlippSats(lista, PL, ci, pa) {
  for (const m of lista || []) {
    if (pa) { if (m.clippingPlanes === PL) continue; m.userData.__klipp = [m.clippingPlanes, m.clipShadows, m.clipIntersection]; m.clippingPlanes = PL; m.clipShadows = true; m.clipIntersection = ci; }
    else if (m.clippingPlanes === PL) { const [cp, cs, cI] = m.userData.__klipp || [null, false, false]; m.clippingPlanes = cp; m.clipShadows = cs; m.clipIntersection = !!cI; }
  }
}
function byggKlipp(v, pa) { byggKlippSats(v.byggMat, BYGG_PL, false, pa); }
function byggKlippM(v, pa) { byggKlippSats(v.byggMatM, BYGG_MPL, true, pa); }
// bara det som reser sig klipps: material vars alla ytor ligger lågt (kajen, däcken, gatan, gräset) är grunden
// och står kvar hela tiden – som kartans fotavtryck i samma ögonblick
function reserSig(v, grupper = [v.ute.grupp], grans = 1.25) {
  const max = new Map(), bb = new THREE.Box3();
  grupper.forEach((g) => g.updateMatrixWorld(true));
  grupper.forEach((g) => g.traverse((o) => {
    if (!o.isMesh || !o.material || !o.geometry) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    const y = o.isInstancedMesh ? 9 : bb.max.y;   // instanser (dörrar, båtar): räknas som hus
    [].concat(o.material).forEach((m) => { if (m) max.set(m, Math.max(max.get(m) ?? -1e9, y)); });
  }));
  return (m) => (max.get(m) ?? 9) > grans;
}
// omgivningens uppbyggnad förbereds när miljön och stranden är klara: materialen som reser sig får sin
// klippvariant kompilerad (också skuggans), innan något av det någonsin syns
async function varmMiljoBygg(v) {
  if (!UPPBYGGNAD) { v.byggMatM = []; return; }   // ingen uppbyggnad: inga klippvarianter (2 av 5 program per material)
  const G = [v.miljo && v.miljo.grupp, v.strand && v.strand.grupp].filter(Boolean);
  if (!G.length) return;
  const reser = reserSig(v, G, 1.0), s = new Set();
  G.forEach((g) => g.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => m && s.add(m)); }));
  v.byggMatM = [...s].filter((m) => !(m.clippingPlanes && m.clippingPlanes.length) && !((m.isShaderMaterial || m.isRawShaderMaterial) && !m.clipping) && !m.isPointsMaterial && reser(m));
  byggHojdM(1e4);
  byggKlippM(v, true); kompilera(v, G); byggKlippM(v, false);
  await programKlara(v.renderer);
  await varmRitning(v, () => { const syn = G.map((g) => g.visible); G.forEach((g) => { g.visible = true; }); byggKlippM(v, true); return () => { byggKlippM(v, false); G.forEach((g, i) => { g.visible = syn[i]; }); }; });
}
async function varmBygg(v) {
  if (!UPPBYGGNAD) { v.byggMat = []; v.byggKlar = true; return; }
  const reser = reserSig(v);
  v.byggMat = [...uteMaterial(v)].filter((m) => !(m.clippingPlanes && m.clippingPlanes.length) && reser(m));
  byggHojd(100);
  byggKlipp(v, true); kompilera(v, v.ute.grupp); byggKlipp(v, false);
  await programKlara(v.renderer);
  await varmRitning(v, () => { byggKlipp(v, true); return () => byggKlipp(v, false); });
  v.byggKlar = true;
}
// styrd: resan sätter v.bygg.k (0…1) varje bild; annars egen tid
// allt i sin slutliga form direkt: pågående uppbyggnad (husen, omgivningen, växterna, båtarna) avslutas
function klarByggt(v) {
  v.byggd = true;
  if (v.bygg) { byggHojd(1e4); byggKlipp(v, false); v.bygg = null; }
  if (v.byggM) { byggHojdM(1e4); byggKlippM(v, false); v.byggM = null; }
  if (v.vxv) vaxtSteg(v, 1);
  if (v.batUpp && !v.batUpp.klar && v.batar) { v.batar.forEach((o) => { o.visible = true; o.position.y = o.userData.y0; }); v.batUpp.klar = true; }
  v.renderer.shadowMap.needsUpdate = true;
}
// Uppbyggnaden (husen reser sig, omgivningen stiger, träden växer) visas inte längre: platsen står färdig
// från visarens första bild, så att kartans svep fortsätter utan att något försvinner och kommer tillbaka.
const UPPBYGGNAD = false;
function startaBygg(v, flygMs, styrd = false) {
  if (!UPPBYGGNAD || v.byggd || !v.byggKlar || lugn) { v.byggd = true; return false; }
  v.byggd = true;
  const T = 2300, t0 = klocka() + Math.max(0, flygMs - T - 250);
  v.bygg = { t0, T, styrd, k: 0 };
  byggHojd(.15); byggKlipp(v, true);
  return true;
}
const HOJD_M = 34;   // högsta i omgivningen (kyrktorn, master)
function stegByggM(v, nu) {
  const b = v.byggM; if (!b) return;
  const k = b.styrd ? b.k : Math.min(1, Math.max(0, (nu - b.t0) / b.T));
  const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  byggHojdM(.12 + e * HOJD_M);
  v.renderer.shadowMap.needsUpdate = true;
  if (k >= 1 || v.planVy || v.sprang || v.inne) { byggHojdM(1e4); byggKlippM(v, false); v.byggM = null; }
}
// båtarna: dolda tills porten är öppen och omgivningen hunnit en bit, sedan stiger de mjukt upp ur vattnet
function stegBatar(v, nu) {
  const B = v.batUpp; if (!B || B.klar || !v.batar || !v.batar.length) return;
  if (!B.t0) {
    if (!v.portKlar || (v.byggM && (v.byggM.styrd ? v.byggM.k : (nu - v.byggM.t0) / v.byggM.T) < .3)) return;
    B.t0 = nu; v.batar.forEach((o) => { o.visible = true; });
  }
  const k = lugn || !UPPBYGGNAD ? 1 : Math.min(1, (nu - B.t0) / 1500), e = 1 - Math.pow(1 - k, 3);
  v.batar.forEach((o) => { o.position.y = o.userData.y0 - 1.6 * (1 - e); });
  v.renderer.shadowMap.needsUpdate = true;
  if (k >= 1) B.klar = true;
}
function batarNer(v) {
  if (!v.batar || !v.batar.length || lugn) return;
  v.batar.forEach((o) => { o.visible = false; o.position.y = o.userData.y0; });
  v.batUpp = { t0: 0, klar: false };
}
function startaByggM(v, styrd, T = 2200) {
  if (!UPPBYGGNAD || lugn || !v.byggMatM || !v.byggMatM.length) return false;
  batarNer(v);
  v.byggM = { styrd, k: 0, t0: klocka(), T };
  byggHojdM(.12); byggKlippM(v, true);
  return true;
}
function stegBygg(v, nu) {
  const b = v.bygg; if (!b) return;
  const k = b.styrd ? b.k : Math.min(1, Math.max(0, (nu - b.t0) / b.T));
  // grunden syns direkt; vågen går från hus 1 till hus 9 och upp till taket
  const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  byggHojd(.15 + e * (RD.TAK.nock + 1 + BYGG_LUT * RD.B * RD.ANTAL));
  v.renderer.shadowMap.needsUpdate = true;
  if (k >= 1 || v.anim || v.sprang || v.planVy || v.inne) { byggHojd(1e4); byggKlipp(v, false); v.bygg = null; }
}

/* ---------- Växterna växer fram (efter husen): instansernas skala, från raden och utåt ----------
   radhus-vaxt.js ritar träden som InstancedMesh med basen i instansens origo (skuggaren läser skalan ur
   instansmatrisen), så en skala på matrisens tre första kolumner växer trädet ur marken. Inget program byts. */
const VAXT_R = 75;
function vaxtStart(v, styrd) {
  const vx = v.vaxt; if (!UPPBYGGNAD || lugn || !vx || !vx.grupp || !vx.grupp.visible) return false;
  const L = [], p = V3(), bred = RD.B * RD.ANTAL / 2;
  vx.grupp.updateMatrixWorld(true);
  vx.grupp.traverse((o) => {
    if (!o.isInstancedMesh || !o.count) return;
    const a = o.instanceMatrix.array, idx = [], d = [];
    for (let i = 0; i < o.count; i++) {
      p.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]).applyMatrix4(o.matrixWorld);
      const dd = Math.hypot(p.x - MITT_X, p.z - RD.D / 2);
      if (dd < NARA) { idx.push(i); d.push(Math.max(0, dd - bred) / (NARA - bred)); }
    }
    if (idx.length) L.push({ o, orig: Float32Array.from(a), idx, d });
  });
  if (!L.length) return false;
  v.vxv = { L, styrd, k: 0, t0: klocka() };
  vaxtSteg(v, 0);
  return true;
}
const utBak = (x) => { const c = 1.25, u = x - 1; return 1 + (c + 1) * u * u * u + c * u * u; };   // lätt översväng
function vaxtSteg(v, k) {
  const G = v.vxv; if (!G) return;
  G.k = k;
  for (const { o, orig, idx, d } of G.L) {
    const a = o.instanceMatrix.array;
    if (k >= 1) a.set(orig);
    else for (let j = 0; j < idx.length; j++) {
      const x = Math.min(1, Math.max(0, (k - d[j] * .5) / .5)), s = Math.max(.001, x <= 0 ? 0 : utBak(x)), b = idx[j] * 16;
      for (const c of [0, 1, 2, 4, 5, 6, 8, 9, 10]) a[b + c] = orig[b + c] * s;
    }
    o.instanceMatrix.needsUpdate = true;
  }
  if (!(v.ritat & 3) || k >= 1) v.renderer.shadowMap.needsUpdate = true;   // träden som växer: skuggan följer med
  if (k >= 1) v.vxv = null;
}

/* ---------- Fokus: valt hus i ljus, grannarna stilla nedtonade ----------
   Radens material får (före första kompileringen, så att inget program byts sedan) en liten tillsats i
   skuggaren: allt utanför valt hus (x-intervallet uFokA.xy, och uFokB.xy för jämförelsen) avmättas och
   tonas mot diset med styrkan uFokA.z; valt hus får ett varmt kantljus (fresnel) med styrkan uFokA.w.
   Intervallen glider mellan husen i ram(), så fokuset följer kameran när man byter hus. */
const FOK = { a: { value: new THREE.Vector4(-50, -49, 0, 0) }, b: { value: new THREE.Vector4(-50, -49, 0, 0) }, farg: { value: new THREE.Color(0xdfe9f2) },
  // c: (höjden över vilken allt utanför enhetens ruta tas bort, dis 0…1, x0, x1); d: (z0, z1, mitt x, mitt z);
  // s: planens snitt (normal, konstant) – inom rutan tas allt bort där n·p + c < 0
  c: { value: new THREE.Vector4(1e4, 0, 1e4, -1e4) }, d: { value: new THREE.Vector4(1e4, -1e4, 0, 0) }, s: { value: new THREE.Vector4(0, 0, 0, 1) } };
const ISO_Z = 4.6;   // rutan runt enheten: hela djupet och 4,6 m ut åt gatan och vattnet (isärtagna fasader, fönster)
const FOK_GLSL = `
      bool fInn = vFokW.x > uFokC.z - .02 && vFokW.x < uFokC.w + .02 && vFokW.z > uFokD.x && vFokW.z < uFokD.y;
      if ( fInn && dot( uFokS.xyz, vFokW ) + uFokS.w < 0.0 ) discard;
      if ( !fInn && uFokL < .5 && vFokW.y > uFokC.x ) discard;`;
// solens skugga: three.js PCF med stor radie har 17 glesa prov, så en smal ljusglipa ritas som fem streck och en
// kant i släpljus som ett tegelmönster. Här 4 × 4 täta prov med B-spline-vikter i stället (ett prov färre): jämn, mjuk kant.
let SKUGG_PCF = null;
function mjukSkugga(fs) {
  if (SKUGG_PCF === null) {
    const ch = THREE.ShaderChunk.shadowmap_pars_fragment, a = ch.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = ch.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
    SKUGG_PCF = a > 0 && b > a ? ch.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 sP = shadowCoord.xy * shadowMapSize - 0.5, sF = fract( sP ), sG = 1.0 - sF, sF2 = sF * sF, sG2 = sG * sG;
      vec2 sB = ( floor( sP ) + 0.5 ) / shadowMapSize, sT = 1.0 / shadowMapSize;
      vec4 wX = vec4( sG2.x * sG.x, 3.0 * sF2.x * sF.x - 6.0 * sF2.x + 4.0, 3.0 * sG2.x * sG.x - 6.0 * sG2.x + 4.0, sF2.x * sF.x ) / 6.0;
      vec4 wY = vec4( sG2.y * sG.y, 3.0 * sF2.y * sF.y - 6.0 * sF2.y + 4.0, 3.0 * sG2.y * sG.y - 6.0 * sG2.y + 4.0, sF2.y * sF.y ) / 6.0;
      shadow = 0.0;
      for ( int sy = 0; sy < 4; sy ++ ) {
        float rY = ( float( sy ) - 1.0 ) * sT.y;
        shadow += wY[ sy ] * dot( wX, vec4(
          texture2DCompare( shadowMap, sB + vec2( - sT.x, rY ), shadowCoord.z ), texture2DCompare( shadowMap, sB + vec2( 0.0, rY ), shadowCoord.z ),
          texture2DCompare( shadowMap, sB + vec2( sT.x, rY ), shadowCoord.z ), texture2DCompare( shadowMap, sB + vec2( 2.0 * sT.x, rY ), shadowCoord.z ) ) );
      }
    ` + ch.slice(b) : '';
  }
  return SKUGG_PCF ? fs.replace('#include <shadowmap_pars_fragment>', SKUGG_PCF) : fs;
}
// himlens reflexljus (IBL) följer solskuggan: utan detta lyser radens material (Standard, med himlen som
// omgivning) nästan lika ljust i skugga som i sol, medan miljöns mark (Lambert, ingen IBL) blir mörk – en söm
// mellan kajens plattor och gatan. Skuggvärdet från solens skuggkarta dämpar IBL i skuggan.
let SKUGG_RAD = null;
function skuggaIbl(fs) {
  if (!fs.includes('#include <lights_fragment_begin>') || !fs.includes('#include <lights_fragment_end>')) return fs;
  if (SKUGG_RAD === null) {
    const ch = THREE.ShaderChunk.lights_fragment_begin, re = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*);/;
    SKUGG_RAD = re.test(ch) ? ch.replace(re, '{ float fsv = $1; directLight.color *= fsv; fSkugg = min( fSkugg, fsv ); }') : '';
  }
  if (!SKUGG_RAD) return fs;
  return fs.replace('#include <lights_fragment_begin>', 'float fSkugg = 1.0;\n' + SKUGG_RAD)
    .replace('#include <lights_fragment_end>', '#if defined( RE_IndirectSpecular )\n iblIrradiance *= mix( 1.0, fSkugg, .3 ); radiance *= mix( 1.0, fSkugg, .3 );\n#endif\n#include <lights_fragment_end>');
}
// tillsatsens kod som nyckel: materialets egen onBeforeCompile körs på three.js egen källtext för materialets
// sort, och resultatet (källtext + defines) hashas. null = kunde inte avgöras (då gäller modulens egen nyckel).
const SORT_LIB = { MeshStandardMaterial: 'standard', MeshPhysicalMaterial: 'physical', MeshLambertMaterial: 'lambert', MeshBasicMaterial: 'basic', MeshPhongMaterial: 'phong', MeshToonMaterial: 'toon', MeshMatcapMaterial: 'matcap' };
function fnv(str, h = 2166136261) { for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function tillsatsNyckel(m, f0) {
  if (!f0 || f0 === THREE.Material.prototype.onBeforeCompile) return '';
  const lib = THREE.ShaderLib[SORT_LIB[m.type]]; if (!lib) return null;
  try {
    const s = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: {}, defines: {} };
    f0.call(m, s, vy ? vy.renderer : undefined);
    const t = s.vertexShader + '\u0000' + s.fragmentShader + '\u0000' + JSON.stringify(s.defines || {});
    return 'h' + fnv(t) + fnv(t, 5381) + t.length.toString(36);
  } catch (e) { return null; }
}
const FOK_FORE = new WeakMap();
window.__hus3dFore = (m) => FOK_FORE.get(m) || null;
function fokusMaterial(m) {
  if (!m || m.userData.__fok || m.isShaderMaterial || m.isRawShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial) return;
  m.userData.__fok = true;
  const f0 = m.onBeforeCompile, k0 = m.customProgramCacheKey;
  FOK_FORE.set(m, { f0, k0 });   // materialets egen krok och nyckel (bakningen, verktyg/baka, tar dem utan tillsatsen)
  // nyckeln: materialets egen (eller dess egen onBeforeCompile), aldrig omslagets text (då delade olika tillsatser program)
  const egenNyckel = k0 !== THREE.Material.prototype.customProgramCacheKey;
  const fText = f0 && f0 !== THREE.Material.prototype.onBeforeCompile ? f0.toString() : '';
  const L = m.userData.__fokL = { value: 0 };
  m.onBeforeCompile = function (s, r) {
    if (f0) f0.call(this, s, r);
    const fs = s.fragmentShader;
    if (!s.vertexShader.includes('#include <project_vertex>') || !fs.includes('#include <tonemapping_fragment>')) return;
    s.uniforms.uFokA = FOK.a; s.uniforms.uFokB = FOK.b; s.uniforms.uFokFarg = FOK.farg; s.uniforms.uFokC = FOK.c; s.uniforms.uFokD = FOK.d; s.uniforms.uFokS = FOK.s; s.uniforms.uFokL = L;
    s.vertexShader = 'varying vec3 vFokW;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 fw = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        fw = instanceMatrix * fw;
      #endif
        vFokW = ( modelMatrix * fw ).xyz; }`);
    const kant = fs.includes('vViewPosition') && fs.includes('normal_fragment_begin') ? 'pow( 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 2.5 )' : '0.3';
    // kantljuset hör till husen: marken i gatuplan (låg och vågrät) får inget, annars syns en rak färgsöm i asfalten vid radens ände
    const mark = kant === '0.3' ? '1.0' : 'smoothstep( .7, .95, abs( dot( normalize( normal ), normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) ) )';
    s.fragmentShader = 'varying vec3 vFokW; uniform vec4 uFokA; uniform vec4 uFokB; uniform vec3 uFokFarg; uniform vec4 uFokC; uniform vec4 uFokD; uniform vec4 uFokS; uniform float uFokL;\n' + fs.replace('#include <tonemapping_fragment>', `{${FOK_GLSL}
      float fA = smoothstep( uFokA.x - .3, uFokA.x + .08, vFokW.x ) * ( 1.0 - smoothstep( uFokA.y - .08, uFokA.y + .3, vFokW.x ) );
      float fB = smoothstep( uFokB.x - .3, uFokB.x + .08, vFokW.x ) * ( 1.0 - smoothstep( uFokB.y - .08, uFokB.y + .3, vFokW.x ) );
      float fI = max( fA, fB ), fU = ( 1.0 - fI ) * uFokA.z;
      vec3 fc = gl_FragColor.rgb; float fl = dot( fc, vec3( .2126, .7152, .0722 ) );
      fc = mix( fc, mix( vec3( fl ), uFokFarg * fl * 1.5, .2 ) * .84, fU * .6 );
      fc += fI * uFokA.w * ( 1.0 - ${mark} * ( 1.0 - smoothstep( .3, .42, vFokW.y ) ) ) * ( ( .08 + .92 * ${kant} ) * vec3( 1.0, .80, .52 ) * .14 + fc * .03 );
      // dis utanför rutan: marken runt huset blir en ren, ljus skiva
      // planen och isär: utanför huset en lugn, ljus sandgrå mark; bara kajen och gatan närmast huset anas
      if ( !fInn && uFokC.y > 0.0 ) {
        float fbx = max( max( uFokC.z - vFokW.x, vFokW.x - uFokC.w ), 0.0 ), fbz = max( max( uFokD.x - vFokW.z, vFokW.z - uFokD.y ), 0.0 );
        float fbd = length( vec2( fbx, fbz ) ), hz = smoothstep( 0.3, 5.0, fbd );
        // platt ljus mark ur materialets egen färg (inga skuggor från grannarna, inget mörkt gräs): bara en aning av kajen och gatan
        float fla = dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) );
        // längre bort helt jämn (inga mönster ur markens textur), närmast huset en aning av kajen och gatan
        vec3 fplatt = vec3( .93, .91, .87 ) * mix( .86 + .14 * clamp( fla * 3.0, 0.0, 1.0 ), .95, hz ) * mix( vec3( 1.0 ), diffuseColor.rgb / max( fla, .02 ), .1 * ( 1.0 - hz ) );
        fc = mix( fc, fplatt, uFokC.y * smoothstep( 0.0, vFokW.y < .4 ? ( vFokW.z > 16.4 ? .03 : .22 ) : .6, fbd ) );   // inga skuggstrimmor utanför huset
      }
      gl_FragColor.rgb = fc;
    }
    #include <tonemapping_fragment>`);
    s.fragmentShader = mjukSkugga(skuggaIbl(s.fragmentShader));
  };
  // nyckeln är tillsatsens faktiska text: två material vars tillsatser ger samma skuggarkod delar program,
  // också när modulen gett var sitt namn i nyckeln (t.ex. luftperspektivet, ett namn per material)
  let nyckel = null;
  m.customProgramCacheKey = function () {
    if (nyckel === null) nyckel = tillsatsNyckel(this, f0) ?? (egenNyckel ? k0.call(this) : fText);
    return nyckel + '|fok11';
  };
  m.needsUpdate = true;
}
// fokusets läge varje bild: mål ur visarens tillstånd, glid med en tidskonstant (inga hopp mellan husen)
let FOK_DJUP = null;
function fokusDjup() {
  if (FOK_DJUP) return FOK_DJUP;
  const m = FOK_DJUP = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const L = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uFokC = FOK.c; s.uniforms.uFokD = FOK.d; s.uniforms.uFokS = FOK.s; s.uniforms.uFokL = L;
    s.vertexShader = 'varying vec3 vFokW;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 fw = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        fw = instanceMatrix * fw;
      #endif
        vFokW = ( modelMatrix * fw ).xyz; }`);
    s.fragmentShader = 'varying vec3 vFokW; uniform vec4 uFokC; uniform vec4 uFokD; uniform vec4 uFokS; uniform float uFokL;\n' + s.fragmentShader.replace('void main() {', `void main() {${FOK_GLSL}`);
  };
  m.customProgramCacheKey = () => 'fokDjup1';
  return m;
}
// planen och isär: allt utom den valda enheten sjunker bort (ett vågrätt snitt som går ned till marken, utan
// prickar), marken runt huset tonas till en ljus skiva; tillbaka när man lämnar. Inget program byts: tillsatsen
// finns i alla material från början, bara uniformerna ändras. Skuggorna från det som försvinner släcks mitt i.
// ACES (samma som three.js ACESFilmicToneMapping): markens ljusa skiva efter tonmappningen, så att dimman och
// bakgrunden i plan- och isärvyn får exakt samma färg som marken – ingen horisont, ingen blå kant
function acesTm(c, exp) {
  const x = [c.r * exp / .6, c.g * exp / .6, c.b * exp / .6];
  const I = [[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]], O = [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]];
  const m = (M, a) => M.map((r) => r[0] * a[0] + r[1] * a[1] + r[2] * a[2]);
  const f = (a) => a.map((v) => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081));
  const o = m(O, f(m(I, x))).map((v) => Math.min(1, Math.max(0, v)));
  return new THREE.Color(o[0], o[1], o[2]);
}
const ISO_MARK = new THREE.Color(.93 * .95, .91 * .95, .87 * .95);
function isoBakgrund(v, e) {
  const I = v.iso, f = v.scen.fog; if (!f) return;
  if (e > 0) {
    if (!I.fog) I.fog = f.color.clone();
    I.tm = acesTm(ISO_MARK, v.renderer.toneMappingExposure);
    f.color.copy(I.fog).lerp(I.tm, e);
    const pa = e >= .5;
    if (pa !== !!I.himlaPa) {
      I.himlaPa = pa;
      if (pa) { I.bg = v.scen.background; v.scen.background = I.tm.clone(); I.himlar = []; v.scen.traverse((o) => { if (/^himmel/.test(o.name) && o.visible) { o.visible = false; I.himlar.push(o); } }); }
      else { v.scen.background = I.bg; (I.himlar || []).forEach((o) => { o.visible = true; }); I.himlar = null; }
    } else if (pa && v.scen.background && v.scen.background.isColor) v.scen.background.copy(I.tm);
  } else if (I.fog) {
    f.color.copy(I.fog); I.fog = null;
    if (I.himlaPa) { I.himlaPa = false; v.scen.background = I.bg; (I.himlar || []).forEach((o) => { o.visible = true; }); I.himlar = null; }
  }
}
function stegIso(v, dt) {
  const I = v.iso || (v.iso = { k: 0, dolda: null });
  const vk = v.verktyg, mal = !v.inne && !!vk && (vk.mal === 'plan' || vk.mal === 'sprang' || (vk.lage === 'plan' && !!v.planVy)) ? 1 : 0;
  if (mal && I.k === 0) isoKlassa(v);
  const fore = I.k;
  I.k = Math.min(1, Math.max(0, I.k + (mal ? 1 : -1) * dt / (lugn ? .05 : .8)));
  const e = I.k < .5 ? 4 * I.k ** 3 : 1 - (-2 * I.k + 2) ** 3 / 2;
  const enh = enhet(v);
  if (I.k > 0 || planSnitt()) {
    FOK.c.value.set(e >= 1 ? -50 : 38 * (1 - e) - .3, e, enh.x0, enh.x1);
    FOK.d.value.set(-ISO_Z, RD.D + ISO_Z, (enh.x0 + enh.x1) / 2, RD.D / 2);
  } else { FOK.c.value.set(1e4, 0, 1e4, -1e4); FOK.d.value.set(1e4, -1e4, 0, 0); }
  const pl = planSnitt();
  if (pl) FOK.s.value.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); else FOK.s.value.set(0, 0, 0, 1);
  isoBakgrund(v, e);
  if (I.k !== fore) {
    v.renderer.shadowMap.needsUpdate = true;
    // skuggorna: av när hälften har sjunkit, på igen när hälften är tillbaka
    if (fore < .5 && I.k >= .5 && I.skugga) I.skugga.forEach((o) => { o.castShadow = false; });
    if (fore >= .5 && I.k < .5 && I.skugga) I.skugga.forEach((o) => { o.castShadow = true; });
    // skuggkameran tätt kring huset medan det står ensamt: skarpare skuggor, inga ränder eller glapp
    if (fore < .5 && I.k >= .5) solTat(v, true); else if (fore >= .5 && I.k < .5) solTat(v, false);
    if (fore < .5 && I.k >= .5 && I.dolj && !I.doljPa) { I.dolj.forEach((o) => { o.visible = false; }); I.doljPa = true; }
    if (fore >= .5 && I.k < .5 && I.dolj && I.doljPa) { I.dolj.forEach((o) => { o.visible = true; }); I.doljPa = false; }
    if (I.k >= 1 && I.gom && !I.gomPa) { I.gom.forEach((o) => { o.visible = false; }); I.gomPa = true; }
    if (I.k < 1 && I.gom && I.gomPa) { I.gom.forEach((o) => { o.visible = true; }); I.gomPa = false; }
  }
  // planens snittlåda visar sina gömda nät igen när planen lämnas; står huset kvar ensamt (plan → isär) ska de förbli gömda
  if (I.doljPa && !v.planVy) for (const o of I.dolj) if (o.visible) o.visible = false;
  const gp = I.k >= .5 && !!v.planVy;
  if (gp && I.gata && !I.gataPa) { I.gata.forEach((o) => { o.visible = false; }); I.gataPa = true; }
  if (!gp && I.gata && I.gataPa) { I.gata.forEach((o) => { o.visible = true; }); I.gataPa = false; }
}
// skuggkameran följer blicken: en tät ruta kring det man tittar på (storleken i steg efter avståndet), mitten
// låst till skuggkartans rutnät så att kanterna inte kryper när kameran glider. Ritas om bara när rutan flyttar sig.
const SOL_H = new THREE.Vector3(), SOL_U = new THREE.Vector3(), SOL_R = new THREE.Vector3(), SOL_M = new THREE.Vector3();
function stegSol(v) {
  const S = v.sol, C = S.shadow.camera, t = v.styr && v.styr.target;
  if (!S || !t || (v.iso && v.iso.sol)) return;
  const avst = v.kamera.position.distanceTo(t);
  // låg kamera som ser längs marken (gatan, kajen): rutan täcker långt framåt, annars slutar skuggorna i en rak kant
  v.kamera.getWorldDirection(SOL_U); const lag = !v.inne && Math.abs(SOL_U.y) < .3 && v.kamera.position.y < 12;
  const halv = lag ? 48 : Math.min(64, Math.max(mobil ? 18 : 14, Math.ceil(avst * .8 / 6) * 6));
  if (lag) { SOL_M.copy(SOL_U).setY(0).normalize().multiplyScalar(halv * .7).add(v.kamera.position).setY(0); SOL_M.x = Math.round(SOL_M.x / 4) * 4; SOL_M.z = Math.round(SOL_M.z / 4) * 4; }
  else {
    // mittpunkten: lite framför målet mot kameran (förgrunden får mest upplösning), på marken
    SOL_M.copy(v.kamera.position).sub(t).setY(0); const l = SOL_M.length(); if (l > 1e-3) SOL_M.multiplyScalar(Math.min(halv * .25, l * .3) / l);
    SOL_M.add(t).setY(0);
  }
  // ljusets riktning och dess plan (höger/upp) för att låsa mitten till en texel
  SOL_H.copy(S.position).sub(S.target.position); const hl = SOL_H.length() || 120; SOL_H.divideScalar(hl);
  SOL_R.set(0, 1, 0).cross(SOL_H); if (SOL_R.lengthSq() < 1e-6) SOL_R.set(1, 0, 0); SOL_R.normalize(); SOL_U.copy(SOL_H).cross(SOL_R).normalize();
  const tx = 2 * halv / S.shadow.mapSize.x;
  const a = Math.round(SOL_M.dot(SOL_R) / tx) * tx, b = Math.round(SOL_M.dot(SOL_U) / tx) * tx, c = SOL_M.dot(SOL_H);
  SOL_M.copy(SOL_R).multiplyScalar(a).addScaledVector(SOL_U, b).addScaledVector(SOL_H, c);
  if (C.right === halv && SOL_M.distanceToSquared(S.target.position) < 1e-8) return;
  S.target.position.copy(SOL_M); S.target.updateMatrixWorld();
  S.position.copy(SOL_M).addScaledVector(SOL_H, hl);
  if (C.right !== halv) { Object.assign(C, { left: -halv, right: halv, top: halv, bottom: -halv, near: 1, far: hl + 100 }); C.updateProjectionMatrix(); }
  v.renderer.shadowMap.needsUpdate = true;
}
function solTat(v, pa) {
  const S = v.sol, C = S.shadow.camera, I = v.iso;
  if (pa && !I.sol) {
    const enh = enhet(v), mitt = V3((enh.x0 + enh.x1) / 2, 0, RD.D / 2), d = mitt.sub(S.target.position);
    I.sol = { d: d.clone(), c: [C.left, C.right, C.top, C.bottom], b: S.shadow.bias, nb: S.shadow.normalBias, r: S.shadow.radius };
    S.target.position.add(d); S.position.add(d); S.target.updateMatrixWorld();
    Object.assign(C, { left: -14, right: 14, top: 14, bottom: -14 }); C.updateProjectionMatrix();
    S.shadow.bias = -.0002; S.shadow.normalBias = .02; S.shadow.radius = 3;
    I.sol.i = S.shadow.intensity; S.shadow.intensity = .72;   // huset ensamt på ljus mark: mjukare skuggor
  } else if (!pa && I.sol) {
    const o = I.sol; I.sol = null;
    S.target.position.sub(o.d); S.position.sub(o.d); S.target.updateMatrixWorld();
    [C.left, C.right, C.top, C.bottom] = o.c; C.updateProjectionMatrix();
    S.shadow.bias = o.b; S.shadow.normalBias = o.nb; S.shadow.radius = o.r;
    if (o.i !== undefined) S.shadow.intensity = o.i;
  }
  v.renderer.shadowMap.needsUpdate = true;
}
// vilka material som är mark (står kvar, tonas) och vilka utanför-objekt som kastar skugga
function isoKlassa(v) {
  const enh = enhet(v), bb = new THREE.Box3(), ruta = new THREE.Box3(V3(enh.x0 - .05, -50, -ISO_Z), V3(enh.x1 + .05, 200, RD.D + ISO_Z));
  const hog = new Set(), alla = new Set(), skugga = [], dolj = [], gom = [], gata = [];
  if (v.iso.gata && v.iso.gataPa) { v.iso.gata.forEach((o) => { o.visible = true; }); v.iso.gataPa = false; }
  if (v.iso.gom && v.iso.gomPa) { v.iso.gom.forEach((o) => { o.visible = true; }); v.iso.gomPa = false; }
  if (v.iso.dolj && v.iso.doljPa) { v.iso.dolj.forEach((o) => { o.visible = true; }); v.iso.doljPa = false; }
  const inne = v.inneMod && v.inneMod.grupp, sp = v.sprangObj && v.sprangObj.grupp;
  const plan = planDolda();   // gömda av planens snittlåda just nu: räknas som synliga här
  v.scen.updateMatrixWorld(true);
  v.scen.traverse((o) => {
    if (!o.isMesh || !o.material || !o.geometry) return;
    for (let x = o; x; x = x.parent) if (x === inne || x === sp) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    const hojd = bb.max.y - bb.min.y, vidd = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
    const lag = !o.isInstancedMesh && ((hojd < .45 && bb.max.y < 1.1) || (vidd > 60 && hojd < 6));
    [].concat(o.material).forEach((m) => { if (m && m.userData.__fokL) { alla.add(m); if (!lag) hog.add(m); } });
    if (o.castShadow && !lag && !bb.intersectsBox(ruta)) skugga.push(o);
    // det som shadern inte kan tona (vatten, skum, avlägsna trädkort, sent laddade bilar): göms när huset står ensamt
    const vatten = /masar/.test(o.name) || vidd > 200 && hojd < 1 && [].concat(o.material).some((m) => m && m.isShaderMaterial);
    const bil = /^(volvo|laddkabel|bil)/.test(o.name) || (o.parent && /^(volvo|bil)/.test(o.parent.name));
    if ((o.visible || plan.has(o)) && !/^himmel/.test(o.name) && (vatten || bil || ((o.isInstancedMesh || !bb.intersectsBox(ruta)) && [].concat(o.material).some((m) => m && !harFokus(v, m))))) dolj.push(o);
    // helt utanför rutan och inte mark: shadern tar bort det helt när huset står ensamt (snitt −50 m) – då ritas det inte alls
    else if (o.visible && !lag && bb.max.z < .6 && vidd < 10 && bb.intersectsBox(ruta) && !(inne && o.parent === inne)) gata.push(o);   // gatusidans saker (bil, kärra, cykel, kärl): inte halvt snittade i planen
    else if (o.visible && !lag && !o.isInstancedMesh && !bb.intersectsBox(ruta) && !/^himmel/.test(o.name) && [].concat(o.material).every((m) => m && m.userData.__fokL)) gom.push(o);
  });
  alla.forEach((m) => { m.userData.__fokL.value = hog.has(m) ? 0 : 1; });
  if (v.iso.skugga && v.iso.k >= .5) v.iso.skugga.forEach((o) => { o.castShadow = true; });
  v.iso.skugga = skugga; v.iso.dolj = dolj; v.iso.gom = gom; v.iso.gata = gata;
}
// har materialets program fokusets tillsats? (läses ur shaderkällan en gång per program)
const FOK_HAR = new WeakMap();
function harFokus(v, m) {
  if (m.isShaderMaterial || m.isRawShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial) return false;
  if (!m.userData.__fok) return false;
  const pr = v.renderer.properties.get(m).currentProgram; if (!pr) return true;
  if (FOK_HAR.has(pr)) return FOK_HAR.get(pr);
  const gl = v.renderer.getContext(); let ja = false;
  try { ja = gl.getAttachedShaders(pr.program).some((x) => (gl.getShaderSource(x) || '').includes('uFokC')); } catch (e) { ja = true; }
  FOK_HAR.set(pr, ja); return ja;
}
// material som kommit till efter porten (bilarna, laddkablarna): får fokusets tillsats i lugnt läge, aldrig mitt i planen
function fokusSena(v, nu) {
  if (!v.portKlar || (v.iso && v.iso.k > 0) || v.anim || v.flygning || nu - (v.fokSenT || 0) < 1500) return;
  v.fokSenT = nu;
  const P = v.renderer.properties, nya = [];
  v.scen.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    [].concat(o.material).forEach((m) => {
      if (!m || m.userData.__fok || m.isShaderMaterial || m.isRawShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial) return;
      const fore = !!P.get(m).currentProgram; fokusMaterial(m); if (m.userData.__fok) { if (fore) m.needsUpdate = true; nya.push(o); }
    });
  });
  if (nya.length) { try { kompilera(v, nya); } catch (e) { /* */ } }
}
function stegFokus(v, dt) {
  const F = v.fok || (v.fok = { x0: 0, x1: RD.B * RD.ANTAL, y0: -50, y1: -49, dim: 0, kant: 0 });
  const helt = RD.B * RD.ANTAL;
  let x0 = 0, x1 = helt, y0 = -50, y1 = -49, dim = 0, kant = 0;
  const fritt = !(v.inne || v.inneLage || v.planVy || v.sprang || v.tur || (v.anim && v.anim.typ !== 'glid'));
  if (fritt && v.lage === 'hus') { const e = enhet(v); x0 = e.x0; x1 = e.x1; dim = 1; kant = 1; }
  else if (fritt && v.lage === 'jamfor' && v.jamfor) { const a = v.ute.enheter[v.nr - 1], b = v.ute.enheter[v.jamfor - 1]; x0 = a.x0; x1 = a.x1; y0 = b.x0; y1 = b.x1; dim = 1; kant = 1; }
  else if (fritt && v.lage === 'rad') {
    if (v.hovNr) { const e = v.ute.enheter[v.hovNr - 1]; x0 = e.x0; x1 = e.x1; dim = .45; kant = 1; }
    else { kant = v.radLjus ? .75 : 0; }
  }
  const k = 1 - Math.exp(-dt / (lugn ? .05 : .26)), kd = 1 - Math.exp(-dt / (lugn ? .05 : .4));
  F.x0 += (x0 - F.x0) * k; F.x1 += (x1 - F.x1) * k;
  // det andra intervallet dyker upp där det ska (inget svep från −50)
  if (y0 < -40) { F.y0 = -50; F.y1 = -49; } else if (F.y0 < -40) { F.y0 = y0; F.y1 = y1; } else { F.y0 += (y0 - F.y0) * k; F.y1 += (y1 - F.y1) * k; }
  F.dim += (dim - F.dim) * kd; F.kant += (kant - F.kant) * kd;
  FOK.a.value.set(F.x0, F.x1, F.dim, F.kant); FOK.b.value.set(F.y0, F.y1, 0, 0);
  if (v.scen.fog) FOK.farg.value.copy(v.scen.fog.color);
}

/* ---------- Bygg scenen: raden ute först, sedan miljön, inne, sprängvyn och planvyns snitt ---------- */
// upplösningen i vila: skärmens pixeltäthet, högst 2 och högst 3840×2160 bildpunkter ut (sänks bara under snabb rörelse)
function dprMal(w = innerWidth, h = innerHeight) {
  const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3840 * 2160 / Math.max(1, w * h)));
  return Math.max(1, Math.round(d * 100) / 100);
}
const TIDER = window.__hus3dTider = {};   // laddningens steg (ms sedan sidans start), för mätningar
const tid = (k) => { TIDER[k] = Math.round(performance.now()); };
async function bygg(rot) {
  tid('bygg');
  const duk = rot.querySelector('.hus3d__duk');
  const renderer = new THREE.WebGLRenderer({ canvas: duk, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dprMal());   // skärpan: skärmens egna pixeltäthet (högst 2, och högst 4K-utdata)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  // PCF följer shadow.radius (PCFSoft gör det inte): mjuk kant utan trappsteg där låg sol drar ut texlarna
  renderer.localClippingEnabled = true;   // sprängvyn klipper sina egna material
  renderer.getContext().getExtension('KHR_parallel_shader_compile');
  // utan felkontroll: tre synkrona anrop färre per nytt program (och inga D3D-varningar i konsolen); ?debug slår på
  renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
  const scen = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(42, 1, .1, 1500);
  kamera.layers.enable(1);   // lager 1: objekt vars spegelprogram ännu länkas (syns, men inte i spegeln)
  kamera.layers.enable(2);   // lager 2: syns i duken och skuggan men inte i spegeln (spegelUrval)
  const styr = new OrbitControls(kamera, duk);
  styr.enableDamping = true; styr.dampingFactor = .08; styr.maxPolarAngle = Math.PI * .49; styr.minDistance = 4; styr.maxDistance = 160;
  styr.target.set(MITT_X, 3, RD.D);

  // miljöljus för glas och vatten: Legohus dagshimmel (radhus-material.js); annars en mjuk himmel här.
  // Den sätts före första kompileringen, så att inget program behöver göras om när den kommer.
  let env = null;
  try { const m = await import('./radhus-material.js'); env = typeof m.himmelMiljo === 'function' ? await m.himmelMiljo(THREE, renderer) : null; } catch (e) { /* reservhimlen */ }
  if (!(env && env.isTexture)) {
    const pm = new THREE.PMREMGenerator(renderer), himScen = new THREE.Scene();
    const himMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(0x6f9dd0) }, b: { value: new THREE.Color(0xeef3f6) }, c: { value: new THREE.Color(0x8a8f7a) } },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 a, b, c; varying vec3 p; void main(){ vec3 col = p.y > 0. ? mix(b, a, pow(p.y, .6)) : mix(b, c, pow(-p.y, .4)); gl_FragColor = vec4(col, 1.); }' });
    himScen.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), himMat));
    env = pm.fromScene(himScen, .02).texture; pm.dispose();
  }
  scen.environment = env; tid('himmel');
  // dis för fokuset på raden (avstånden sätts per bild); finns från början så att inget program byts
  scen.fog = new THREE.Fog(0xdfe9f2, 1e4, 2e4);
  // platshållare för inredningens fyra poolade punktljus (radhus-inne inne.ljus): antalet ljus ingår i varje
  // programs nyckel, så de finns från första kompileringen och byts mot de riktiga utan omkompilering
  const ljusPlats = new THREE.Group(); ljusPlats.name = 'inne-ljus-plats';
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffc890, 0, 6, 2); l.castShadow = false; ljusPlats.add(l); }
  scen.add(ljusPlats);

  const hem = new THREE.HemisphereLight(0xdfe8f2, 0x6b7350, .55); scen.add(hem);
  const sol = new THREE.DirectionalLight(0xfff2e2, 3.2);
  sol.castShadow = true; sol.shadow.camera.layers.enable(2); sol.shadow.camera.layers.enable(3); sol.shadow.mapSize.set(mobil ? 2048 : 4096, mobil ? 2048 : 4096);
  Object.assign(sol.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 });
  // bias: gavlar och innerväggar nästan parallella med ljuset fick fina lodräta ränder (skuggakne) med .03
  sol.shadow.bias = -.0004; sol.shadow.normalBias = .035; sol.shadow.radius = 3.4;   // 3,4: bladens texlar i planteringarna blev tegelmönster med 2,5
  sol.target.position.set(MITT_X, 0, RD.D * .5); scen.add(sol, sol.target);
  // himmelsljus mot gatusidan: fasaden i skugga ska vara samma varma ljusa greige, inte mörkt gråbrun.
  // Ingen skugga, ingen ny ljustyp att kompilera om; släcks inne (styrkan, aldrig synligheten).
  const fyll = new THREE.DirectionalLight(0xf3e9dc, 0);
  fyll.position.set(MITT_X, 26, -70); fyll.target.position.set(MITT_X, 2, RD.D * .5); scen.add(fyll, fyll.target);

  const v = { rot, renderer, scen, kamera, styr, sol, hem, fyll, fyllI: 0, nr: 1, inne: false, plan: 0, flygning: null, kvalitet: 2, spegelK: 1, natt: 0, lampor: [], nattMat: [],
    kfart: V3(), mfart: V3(), fokus: 1, forraP: V3(), forraM: V3(), W: 1, H: 1, ritat: 0 };
  const vatten = byggVatten(renderer, scen); v.vatten = vatten;
  v.himmelMod = skapaHimmel(THREE, { scen });
  // den bakade omgivningen byggs och kompileras redan nu, samtidigt som raden (radhus-ute) byggs
  v.bakatP = BAKAT ? BAKAT.then((D) => (D ? bakatTidigt(v, D) : null)).catch((e) => { console.warn('radhus-bakat', e); return null; }) : null;

  // raden ute (radhus-ute.js; reservform om modulen saknas)
  let ute = null;
  await lugnStund(null, 1500);   // (radens bygge går i bitar om 12 ms: en kort lugn stund räcker)
  tid('lugn');
  try { const m = await import('./radhus-ute.js?v=12'); ute = await m.byggRadhusUteLugnt(THREE, { renderer, budget: 7 }); } catch (e) { console.warn('radhus-ute', e); }
  tid('ute');
  if (!ute) {
    const g = new THREE.Group();
    const kropp = new THREE.Mesh(new THREE.BoxGeometry(RD.B * RD.ANTAL, RD.PLAN[2].golv, RD.D), new THREE.MeshStandardMaterial({ color: 0xf1efea }));
    kropp.position.set(MITT_X, RD.PLAN[2].golv / 2, RD.D / 2); kropp.castShadow = kropp.receiveShadow = true; g.add(kropp);
    const kaj = new THREE.Mesh(new THREE.BoxGeometry(RD.B * RD.ANTAL + 20, 1, 12), new THREE.MeshStandardMaterial({ color: 0xcfc8bb }));
    kaj.position.set(MITT_X, -.5, RD.D + 2); kaj.receiveShadow = true; g.add(kaj);
    ute = { grupp: g, enheter: PRIS.map((_, i) => ({ nr: i + 1, x0: i * RD.B, x1: (i + 1) * RD.B, framfor: new THREE.Vector3((i + .5) * RD.B, 1.6, RD.D + 6), entre: new THREE.Vector3((i + .15) * RD.B, 1.6, -3) })), nattMaterial: [] };
  }
  vaktaGamla(ute.grupp); scen.add(ute.grupp); v.ute = ute;
  try { v.urval = skapaUrval(THREE, v, RD); } catch (e) { console.warn('hus3d-urval', e); }
  // husets egna båtar vid kajen väntar under ytan och kommer fram med stranden (porten, sedan omgivningens uppbyggnad)
  v.batar = []; ute.grupp.traverse((o) => { if (o.name === 'ute-bat') { o.userData.y0 = o.position.y; o.visible = false; v.batar.push(o); } });
  v.batUpp = { t0: 0, klar: false }; v.nattMat = ute.nattMaterial || []; v.ljusPoler = ute.ljusPoler || null; v.fonsterGlas = ute.fonsterGlas || null;
  v.inneMod = null;
  v.inneKlar = new Promise((ok) => { v.inneOk = ok; });

  v.gangEl = rot.querySelector('.hus3d__gang');

  // startvy: högt ute över fjärden
  kamera.position.set(MITT_X + 70, 55, RD.D + 120); styr.target.set(MITT_X, 2, RD.D);
  // dra mitt i en åkning: åkningen släpper och farten klingar av (v.glid) i stället för att tvärstanna
  v.renderer.domElement.addEventListener('pointerdown', () => {
    v.iFramVy = false;
    if (v.flygning && !v.inne && !v.anim) { v.flygning = null; v.glid = { p: v.kfart.clone(), m: v.mfart.clone() }; }
  });
  return v;
}
// steg 2–5 i bakgrunden, i prioritetsordning; varje steg väntar på en lugn stund
// de gamla träden: miljöns lager och radens bollträd (radhus-ute, namnen ute-trad-krona / ute-trad-stam)
// (på prefix: miljön döper om och lägger till lager; blommorna i planteringarna står kvar)
const GAMLA_TRAD = /^(miljo-trad-|miljo-buske-markvaxter|markvaxter$|ute-trad-)/;
// de gamla träden (miljöns och radens bollträd) ska aldrig synas: de döljs redan när de läggs till
function vaktaGamla(g) {
  if (!g || g.userData.__vakt) return;
  g.userData.__vakt = true;
  const add0 = g.add;
  g.add = function (...ob) {
    ob.forEach((o) => o && o.traverse && o.traverse((x) => { if (GAMLA_TRAD.test(x.name)) x.visible = false; if (!x.isMesh && x !== o) vaktaGamla(x); }));
    ob.forEach((o) => { if (o && !o.isMesh) vaktaGamla(o); });
    return add0.apply(this, ob);
  };
  g.traverse((x) => { if (GAMLA_TRAD.test(x.name)) x.visible = false; if (x !== g && !x.isMesh) vaktaGamla(x); });
}
const KARTA_ERSATT = ['karta-bryggor', 'karta-batar', 'karta-batar-langt', 'karta-master'];
// EN port för allt som visaren visar utöver raden: miljön (mark, gator, hus), växterna och stranden. Den öppnas
// när alla är klara (eller efter maxMs): kartans bryggor och båtar är ersatta, de gamla träden dolda, omgivningens
// uppbyggnad förkompilerad. Först då blir något av det synligt – aldrig en mellanform.
async function oppnaPort(v, maxMs = 90000) {
  const vanta = (p) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, maxMs))]);
  await vanta(Promise.all([v.miljo && v.miljo.klar, v.strand && v.strand.klar, v.vaxtKlar]));
  tid('portVantat');
  const strandOk = !!(v.strand && v.miljo);
  if (strandOk && typeof v.strand.ersattKarta === 'function') { try { v.strand.ersattKarta(v.miljo.grupp); } catch (e) { console.warn(e); } }
  else if (v.miljo) v.miljo.grupp.traverse((o) => { if (KARTA_ERSATT.includes(o.name)) o.visible = false; });
  gomGamlaTrad(v);
  // fokusets och isoleringens tillsats också i de material som modulerna redan kompilerat själva: länkas om här,
  // medan allt fortfarande är dolt (aldrig när planen eller isär öppnas)
  try {
    const G = [v.miljo && v.miljo.grupp, v.strand && v.strand.grupp, v.vaxt && v.vaxtRedo && v.vaxt.grupp].filter(Boolean);
    if (G.length) {
      fokusAlla(v, { traverse: (f) => G.forEach((g) => g.traverse(f)) }, true);
      await kompileraStegvis(v, G);
      tid('portKompilerat');
      await programKlara(v.renderer);
      tid('portProgram');
      await varmDelvis(v, () => { const syn = G.map((g) => g.visible); G.forEach((g) => { g.visible = true; }); return () => G.forEach((g, i) => { g.visible = syn[i]; }); }, G);
    }
  } catch (e) { console.warn('hus3d fokus', e); }
  try { await varmMiljoBygg(v); } catch (e) { console.warn('hus3d omgivningen', e); }
  // visas: under en resa eller med visaren öppen reser sig omgivningen och träden växer; annars syns de bara
  const synlig = v.oppen && v.ramId;
  if (synlig && !v.resaPagar) startaByggM(v, false, 2200);
  if (v.miljo) v.miljo.grupp.visible = true;
  if (v.strand) v.strand.grupp.visible = true;
  if (v.vaxt && v.vaxtRedo) {
    v.vaxt.grupp.visible = true;
    if (synlig && !v.resaPagar && !lugn) { if (vaxtStart(v, false)) v.vxv.t0 += 900; }
  }
  if (synlig && v.resaPagar) { startaByggM(v, false, 1800); if (vaxtStart(v, false)) v.vxv.t0 += 700; }
  v.renderer.shadowMap.needsUpdate = true;
  v.portKlar = true;
  // kartan kan förlänga sin flygning tills visaren är redo (window.__hus3dRedo / händelsen hus3d:redo)
  if (karnaKlar(v)) dispatchEvent(new Event('hus3d:redo'));
  // det som inte hann (bara på mycket långsamma datorer): visas när det är klart, och växer då fram
  if (!v.vaxtRedo && v.vaxtKlar) v.vaxtKlar.then(() => {
    if (!v.vaxtRedo || !v.vaxt) return;
    v.vaxt.grupp.visible = true;
    if (v.oppen && !lugn && vaxtStart(v, false)) v.vxv.t0 += 200;
  });
  if (!strandOk && v.strand && v.strand.klar && v.miljo) Promise.resolve(v.strand.klar).then(() => {
    try { v.strand.ersattKarta(v.miljo.grupp); } catch (e) { /* */ }
    v.miljo.grupp.traverse((o) => { if (KARTA_ERSATT.includes(o.name)) o.visible = true; });
  });
}
function gomGamlaTrad(v) {
  const gom = (o) => { if (o.visible && GAMLA_TRAD.test(o.name)) o.visible = false; };
  if (v.miljo && v.miljo.grupp) v.miljo.grupp.traverse(gom);
  if (v.ute && v.ute.grupp) v.ute.grupp.traverse(gom);
  v.gamlaTradBorta = true; v.renderer.shadowMap.needsUpdate = true;
}
// krediteringen (CC BY kräver namn): miljöns och växternas listor i visarens lilla ruta
function visaKrediter(v) {
  const ul = v.rot.querySelector('.hus3d__kredit ul'); if (!ul) return;
  const rader = [...new Set([...((v.miljo && v.miljo.kredit) || []), ...((v.vaxt && v.vaxt.kredit) || [])])];
  ul.textContent = '';
  rader.forEach((t) => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
  ul.closest('details').hidden = !rader.length;
}
// tidigt (medan raden byggs): grupperna skapas och deras program kompileras i bitar, länkas parallellt i drivrutinen
async function bakatTidigt(v, D) {
  const t0 = performance.now();
  const B = await bakatBygg(THREE, D, { vatten: v.vatten.sjo });
  const G = ['miljo', 'strand', 'vaxt'].map((k) => B[k] && B[k].grupp).filter(Boolean);
  for (const k of ['miljo', 'strand', 'vaxt']) { const a = B[k]; if (a) try { a.natt(v.natt || 0); a.uppdatera(klocka() / 1000); } catch (e) { /* */ } }
  if (B.miljo) vaktaGamla(B.miljo.grupp);
  // spegelns urval (vad vattnet speglar) görs med grupperna i scenen, dolda; sedan ut igen tills porten
  G.forEach((g) => { g.visible = false; v.scen.add(g); }); spegelUrval(v, true); G.forEach((g) => v.scen.remove(g));
  fokusAlla(v, { traverse: (f) => G.forEach((g) => g.traverse(f)) }, true);
  tid('bakatByggt');
  const p0 = (v.renderer.info.programs || []).length;
  await kompileraStegvis(v, G);
  tid('bakatKompilerat');
  B.tid = { avkodat: D.tider, byggt: performance.now() - t0, program: (v.renderer.info.programs || []).length - p0 };
  return B;
}
// den bakade omgivningen in i scenen: samma grupper, namn, lager och material som modulernas (radhus-bakat.js)
function byggBakat(v, B) {
  for (const k of ['miljo', 'strand', 'vaxt']) { const a = B[k]; if (a) { a.grupp.visible = false; v.scen.add(a.grupp); try { a.natt(v.natt || 0); } catch (e) { /* */ } } }
  v.miljo = B.miljo || null; v.vaxt = B.vaxt || null; v.bakat = B; v.bakatTid = B.tid;
  // kartans bryggor och båtar syns tills stranden (byggs i sidan, strandLevande) tar över dem
  if (v.miljo) v.miljo.grupp.traverse((o) => { if (KARTA_ERSATT.includes(o.name)) o.visible = true; });
  strandLevande(v);
  if (v.vaxt) {
    const vx = v.vaxt;
    v.vaxtKlar = (async () => {
      await kompileraStegvis(v, vx.grupp);   // (redan kompilerat: bara kontrollen)
      await programKlara(v.renderer);
      await laddaUpp(v, texturer(vx.grupp));
      await varmDelvis(v, () => { vx.grupp.visible = true; return () => { vx.grupp.visible = false; }; }, [vx.grupp]);
      gomGamlaTrad(v);
      v.vaxtRedo = true;
    })().catch((e) => { v.vaxtFel = true; console.warn('radhus-bakat växter', e); });
  } else v.vaxtFel = true;
}
// stranden med den bakade omgivningen: byggs i sidan (radhus-sjo.js, flyter på havets våg) utan att porten väntar
// på den; när den är klar och kompilerad ersätter den kartans bryggor och båtar
async function strandLevande(v) {
  try {
    const strand = await byggStrand(THREE, { renderer: v.renderer, vatten: v.vatten.sjo, scen: v.scen, kamera: v.kamera });
    if (!strand || !strand.grupp) return;
    strand.grupp.visible = false; v.scen.add(strand.grupp);
    if (typeof strand.natt === 'function') strand.natt(v.natt || 0);
    await strand.klar;
    fokusAlla(v, { traverse: (f) => strand.grupp.traverse(f) }, true);
    await kompileraStegvis(v, strand.grupp);
    await programKlara(v.renderer);
    await laddaUpp(v, texturer(strand.grupp));
    if (typeof strand.uppdatera === 'function') strand.uppdatera(klocka() / 1000);
    if (typeof strand.natt === 'function') strand.natt(v.natt || 0);
    v.strand = strand;
    if (v.miljo && typeof strand.ersattKarta === 'function') strand.ersattKarta(v.miljo.grupp);
    strand.grupp.visible = true;
    v.renderer.shadowMap.needsUpdate = true;
  } catch (e) { console.warn('radhus-sjo (med bakningen)', e); }
}
// de bakade växterna har detaljnivån (nära modeller, glesa, kort) från översikten; de levande (radhus-vaxt.js)
// väljer den efter kameran. De byggs dolda på ledig tid efter allt annat och tar över när de är förvärmda
// (samma plantering: i översikten samma bild).
async function levandeVaxt(v) {
  try {
    await lugnStund(v);
    const { byggVaxt } = await import('./radhus-vaxt.js?v=9');
    const vx = byggVaxt(THREE, { renderer: v.renderer, scen: v.scen, kamera: v.kamera, radhus: v.ute });
    if (!vx || !vx.grupp) return;
    vx.grupp.visible = false; v.scen.add(vx.grupp);
    if (typeof vx.natt === 'function') vx.natt(v.natt || 0);
    await vx.klar;
    await lugnStund(v);
    fokusAlla(v, { traverse: (f) => vx.grupp.traverse(f) }, true);
    await kompileraStegvis(v, vx.grupp);
    await programKlara(v.renderer);
    await laddaUpp(v, texturer(vx.grupp));
    await varmDelvis(v, () => { vx.grupp.visible = true; return () => { vx.grupp.visible = false; }; }, [vx.grupp]);
    const gammal = v.vaxt;
    vx.grupp.visible = !!(gammal && gammal.grupp.visible);
    if (gammal && gammal.grupp) { gammal.grupp.visible = false; v.scen.remove(gammal.grupp); }
    v.vaxt = vx; v.vaxtLevande = true;
    v.renderer.shadowMap.needsUpdate = true;
  } catch (e) { console.warn('radhus-vaxt (efter bakningen)', e); }
}
async function byggResten(v) {
  const { renderer } = v;
  await lugnStund(v);
  try { await varmBygg(v); } catch (e) { console.warn('hus3d uppbyggnad', e); }
  // den bakade omgivningen: miljön, växterna och stranden färdiga (inga lugna stunder att vänta på, byggs i korta bitar)
  const bak = v.bakatP ? await v.bakatP : null;
  if (bak) { try { byggBakat(v, bak); } catch (e) { console.warn('radhus-bakat', e); } }
  if (!v.bakat) {
  // närmaste miljön (radhus-miljo.js fyller själv stegvis på ledig tid; skanna() håller nya delar dolda
  // tills de är kompilerade)
  await lugnStund(v);
  try {
    const m = await import('./radhus-miljo.js?v=16');
    if (typeof m.byggRadhusMiljo === 'function') {
      const r = m.byggRadhusMiljo(THREE, { renderer, ute: v.ute });
      if (r && r.grupp) { r.grupp.visible = false; vaktaGamla(r.grupp); v.scen.add(r.grupp); v.miljo = r; if (typeof r.natt === 'function') r.natt(v.natt || 0); }
    }
  } catch (e) { if (!/Failed to fetch|Importing a module|404/.test(String(e))) console.warn('radhus-miljo', e); }
  // växterna (radhus-vaxt.js): Bygg onlines träd, buskar och gräs, glesade; fylls själv i lediga bitar, närmast
  // först. De gamla träden (miljöns och radens bollträd) göms först när de nya är klara och förvärmda,
  // så att det aldrig finns en stund helt utan träd.
  await lugnStund(v);
  try {
    const { byggVaxt } = await import('./radhus-vaxt.js?v=9');
    const vx = byggVaxt(THREE, { renderer, scen: v.scen, kamera: v.kamera, radhus: v.ute });
    if (vx && vx.grupp) {
      // dold tills miljöns mark finns (annars står träden på bar beige mark en stund)
      vx.grupp.visible = false;
      v.scen.add(vx.grupp); v.vaxt = vx;
      if (typeof vx.natt === 'function') vx.natt(v.natt || 0);
      const vMiljo = (v.miljo && v.miljo.klar) ? Promise.resolve(v.miljo.klar).catch(() => {}) : Promise.resolve();
      v.vaxtKlar = Promise.all([vx.klar, vMiljo]).then(async () => {
        await lugnStund(v);
        kompilera(v, vx.grupp);              // duken, spegeln och planvyns snitt (radhus-vaxt gör bara duken)
        await programKlara(renderer);
        await laddaUpp(v, texturer(vx.grupp));
        await varmDelvis(v, () => { vx.grupp.visible = true; return () => { vx.grupp.visible = false; }; }, [vx.grupp]);   // skuggans djupvarianter
        gomGamlaTrad(v);
        v.vaxtRedo = true;
        // miljön kan fortfarande lägga till lager efter sin klar: göm de gamla träden när de dyker upp
        if (v.miljo && v.miljo.klar) Promise.resolve(v.miljo.klar).then(() => gomGamlaTrad(v)).catch(() => {});
      }).catch((e) => { v.vaxtFel = true; console.warn('radhus-vaxt', e); });
    } else v.vaxtFel = true;
  } catch (e) { v.vaxtFel = true; console.warn('radhus-vaxt', e); }
  }
  visaKrediter(v);
  // stranden och sjön (radhus-sjo.js): bryggor, stenar, vass; fylls själv i små lediga bitar. Kartans plats,
  // vattenmask och radens läge tas som i radhus-miljo (modell.radhus / window.__radhusPlats). Nya delar
  // kompileras i förväg av skanna() innan de syns.
  if (!v.bakat) {
  await lugnStund(v);
  try {
    const strand = await byggStrand(THREE, { renderer, vatten: v.vatten.sjo, scen: v.scen, kamera: v.kamera });
    if (strand && strand.grupp) {
      strand.grupp.visible = false; v.scen.add(strand.grupp); v.strand = strand;
      if (v.miljo && typeof strand.ersattKarta === 'function') strand.ersattKarta(v.miljo.grupp);
      if (typeof strand.natt === 'function') strand.natt(v.natt || 0);
    }
  } catch (e) { console.warn('radhus-sjo', e); }
  }
  // porten: omgivningen visas först när allt den ska visa är i sin slutliga form (se oppnaPort)
  v.port = oppnaPort(v);
  // inne
  await lugnStund(v);
  let inne = null;
  try { const m = await import('./radhus-inne.js?v=5'); inne = m.byggRadhusInne(THREE, { renderer, idle: true }); await inne.klar; satNav(inne); } catch (e) { console.warn('radhus-inne', e); }
  if (inne) {
    inne.grupp.visible = false; v.scen.add(inne.grupp); v.lampor = inne.lampor || null;
    // de poolade ljusen alltid i scenen (samma antal som platshållarna: inga program byts in/ut)
    if (inne.ljus) { const pl = v.scen.getObjectByName('inne-ljus-plats'); if (pl) v.scen.remove(pl); v.scen.add(inne.ljus); }
    v.navVer = inne.nav ? inne.nav.version : 0;
    kompilera(v, inne.grupp);
    await programKlara(renderer);
    await laddaUpp(v, texturer(inne.grupp));
    v.inneMod = inne;
    if (v.natt) satTid(v, (+v.rot.querySelector('.hus3d__tid input').value) / 60);
    // djupprogrammen och skuggan med inne synligt, från en plats inne
    await varmDelvis(v, () => {
      const s = inne.grupp.visible, p = v.kamera.position.clone(), q = v.kamera.quaternion.clone();
      inne.grupp.position.x = enhet(v).x0; inne.grupp.visible = true;
      v.kamera.position.set(enhet(v).x0 + 3.5, GOLV[0] + OGA, 10.4); v.kamera.lookAt(enhet(v).x0 + 3.7, 1, 4.6); v.kamera.updateMatrixWorld();
      return () => { inne.grupp.visible = s; v.kamera.position.copy(p); v.kamera.quaternion.copy(q); v.kamera.updateMatrixWorld(); };
    }, [inne.grupp]);
  }
  v.inneOk(inne);
  // sprängvyn och planvyns snitt
  await lugnStund(v);
  await varmSprang(v);
  await lugnStund(v);
  await varmPlan(v);
  // stranden och bakgrunden fyller på sig själva efter hand: när de är klara kompileras planvyns snitt-
  // varianter (globalt klipplan) för deras material också, annars länkas de mitt i planvyns första bild
  const vanta = (p) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, 20000))]);
  await vanta(Promise.all([v.strand && v.strand.klar, v.miljo && v.miljo.klar, v.vaxtKlar]));
  // (planvyns snitt är snittlådan i materialen – varmPlan – inte ett globalt klipplan: ingen tredje variant
  // av varje program behövs längre)
  await lugnStund(v);
  await programKlara(v.renderer);
  v.varm = true;
  if (v.bakat && v.vaxt && v.vaxt.bakad && !/[?&]bakatbara/.test(location.search)) levandeVaxt(v);
}
/* ---------- Dag och natt (samma motor som kartan och Bygg online) ---------- */
const mjuk = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const C = (h) => new THREE.Color(h);
const SOL_DAG = C(0xfff2e2), SOL_LAG = C(0xffb26a), SOL_KVALL = C(0xff8c55), MANE = C(0x9fb4d6), SOL_SOMMAR = C(0xffefd2);
function satTid(v, tid) {
  const t = Math.min(1, Math.max(0, (tid - 6) / 16));
  // solen: morgon i öst, eftermiddag och kväll över vattnet (vattensidan är +z) – solgatan syns från kajen
  const az = Math.PI * (.05 + t * .9) + Math.PI * .5;
  const elev = .07 + Math.sin(Math.PI * Math.min(1, t * 1.1)) * .8;
  const kvall = Math.min(1, Math.max(0, (tid - 18.5) / 2.75)), lag = 1 - mjuk(elev, .1, .9), mane = mjuk(kvall, .6, 1), dag = 1 - mjuk(kvall, .3, .9);
  const r = new THREE.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
  if (r.z < 0) r.z *= .35;
  v.sol.color.copy(SOL_DAG).lerp(SOL_LAG, lag).lerp(SOL_KVALL, kvall * .5).lerp(SOL_SOMMAR, .5 * dag * (1 - lag * .6));
  let styrka = 3.6 * (.55 + .45 * mjuk(elev, .06, .6)) * (1 - mjuk(kvall, .35, 1) * .85);
  if (mane > 0) { r.lerp(new THREE.Vector3(-.5, .6, .62).normalize(), mane).normalize(); v.sol.color.lerp(MANE, mane); styrka = styrka * (1 - mane) + .55 * mane; }
  v.sol.intensity = styrka;
  v.sol.position.copy(r).multiplyScalar(120).add(v.sol.target.position);
  v.hem.color.set(0xd7e4f2).lerp(C(0xf4cfa6), lag * .35 * (1 - kvall)).lerp(C(0x3c4870), kvall);
  v.hem.groundColor.set(0x6b7350).lerp(C(0x1c2030), kvall);
  v.hem.intensity = THREE.MathUtils.lerp(.6, .18, kvall);
  v.renderer.toneMappingExposure = 1.05 - kvall * .12;
  const gyllen = mjuk(lag, .45, .95) * (1 - mjuk(kvall, .25, .7));
  const topp = C(0x4f86c6).lerp(C(0x6a7fb5), gyllen).lerp(C(0x0b1530), mjuk(kvall, .3, 1));
  const hor = C(0xe4edf3).lerp(C(0xffc89a), gyllen).lerp(C(0x2a3350), mjuk(kvall, .3, 1));
  // samma lilla himmelstextur målas om (ingen ny duk och textur per steg i kvällsövergången)
  if (!v.himmel) { v.himmel = himmelTextur('#000', '#000', '#000'); v.scen.background = v.himmel; }
  malaHimmel(v.himmel, '#' + topp.getHexString(), '#' + topp.clone().lerp(hor, .5).getHexString(), '#' + hor.getHexString());
  if (v.scen.fog) v.scen.fog.color.copy(hor).lerp(topp, .22);
  const u = v.vatten.uni;
  u.uSol.value.copy(r); u.uSolFarg.value.copy(v.sol.color); u.uHimTopp.value.copy(topp); u.uHimHor.value.copy(hor);
  u.uNatt.value = mjuk(kvall, .3, 1) * .9; u.uGyllen.value = gyllen;
  const sken = mjuk(kvall, .3, .65); v.natt = sken;
  v.scen.environmentIntensity = 1 - mjuk(kvall, .2, .9) * .82;   // dagshimlens reflexer släcks på kvällen
  v.nattMat.forEach((m, i) => { if (m && m.userData.natt === undefined) m.userData.natt = i === 0 ? 3 : 4.2; });
  v.nattMat.forEach((m) => { if (m) m.emissiveIntensity = (m.userData.dag ?? 0) + sken * (m.userData.natt ?? 2); });
  if (v.fonsterGlas) { const g = v.fonsterGlas; g.userData.env0 ??= g.envMapIntensity; g.userData.op0 ??= g.opacity; g.envMapIntensity = g.userData.env0 * (1 - .75 * sken); g.opacity = g.userData.op0 * (1 - .82 * sken); }   // kväll: rummens ljus syns genom glaset
  if (v.ljusPoler) { v.ljusPoler.visible = sken > .01; v.ljusPoler.material.opacity = .38 * sken; }   // lyktornas varma pölar på kaj och terrasser
  if (v.lampor && typeof v.lampor.tand === 'function') v.lampor.tand(sken);
  if (Array.isArray(v.lampor)) v.lampor.forEach((m) => { if (m && m.isMaterial) m.emissiveIntensity = (m.userData.dag ?? .1) + sken * (m.userData.natt ?? 2.5); else if (m && m.isLight) m.intensity = (m.userData.max ?? 1) * sken; });
  if (v.miljo && typeof v.miljo.natt === 'function') { try { v.miljo.natt(sken); } catch (e) { console.warn(e); } }
  if (v.strand && typeof v.strand.natt === 'function') { try { v.strand.natt(sken); } catch (e) { console.warn(e); } }
  if (v.vaxt && typeof v.vaxt.natt === 'function') { try { v.vaxt.natt(sken); } catch (e) { console.warn(e); } }
  if (v.himmelMod) v.himmelMod.satt(v, tid);   // radhus-himmel.js: himmel, horisont, sol, ljus och dis efter klockan
  if (v.iso && v.iso.fog) v.iso.fog = v.scen.fog.color.clone();   // tiden ändrad i planvyn: ny bas att återgå till
  v.spegelNu = true;   // ny tid: spegelbilden ritas om direkt
  v.ljusBas = { hem: v.hem.color.clone(), hemG: v.hem.groundColor.clone(), hemI: v.hem.intensity, exp: v.renderer.toneMappingExposure, env: v.scen.environmentIntensity };
  v.ljusK = -1;   // ljusInne() lägger på inomhusljuset igen
  // gatusidans himmelsljus följer dagen (solens styrka); på kvällen ger lamporna ljuset
  if (v.fyll) { v.fyllI = Math.min(1.1, v.sol.intensity * .3) * (1 - (v.natt || 0)); v.fyll.color.copy(v.hem.color).lerp(C(0xffdcb6), .85); v.fyll.intensity = v.inneLage ? 0 : v.fyllI; }
  v.renderer.shadowMap.needsUpdate = true;
}

// Inomhus: rummen varmvita och ljusa men med djup – himmelsljuset blir varmare (studs från ekgolv och vita
// väggar), lite mer av det och en aning högre exponering; dagshimlens kalla reflexer dämpas. Glider in och ut.
const INNE_HIM = C(0xfff0de), INNE_MARK = C(0xdcbc98);
function ljusInne(v, dt) {
  const B = v.ljusBas; if (!B) return;
  const mal = v.inneLage ? 1 : 0, k0 = v.inneK || 0;
  v.inneK = Math.abs(mal - k0) < .002 ? mal : k0 + (mal - k0) * (1 - Math.exp(-dt / .35));
  if (v.inneK === v.ljusK) return;
  const k = v.ljusK = v.inneK, dag = 1 - (v.natt || 0) * .7;
  v.hem.color.copy(B.hem).lerp(INNE_HIM, .45 * k); v.hem.groundColor.copy(B.hemG).lerp(INNE_MARK, .55 * k);
  v.hem.intensity = B.hemI * (1 + .4 * k * dag);
  v.renderer.toneMappingExposure = B.exp + .08 * k * dag;
  v.scen.environmentIntensity = B.env * (1 - .2 * k);
}

/* ---------- Hus, gå in, våningar ---------- */
function visaHusInfo(v) {
  // vald knapp bara när ett hus är i fokus (översikten: raden, inget valt); kortet visar resten (hus3d-kort.js)
  const fokus = !!(v.lage === 'hus' || v.lage === 'jamfor' || v.lage === 'utsikt' || v.inne || v.planVy || v.sprang);
  v.rot.querySelectorAll('.hus3d__husval button').forEach((b) => { const pa = fokus && +b.dataset.hus === v.nr; b.classList.toggle('vald', pa); b.setAttribute('aria-pressed', String(pa)); });
  droppe(v);
  if (v.kort) v.kort.visa();
}
// glasdroppen bakom valt hus: glider med fjädern och töjs medan den flyttar sig
function droppe(v) {
  const d = v.rot.querySelector('.hus3d__droppe'), b = v.rot.querySelector('.hus3d__husval button.vald');
  if (!d) return;
  if (!b || !b.offsetParent) { d.classList.remove('syns'); return; }
  const x = b.offsetLeft, w = b.offsetWidth;
  if (d.classList.contains('syns') && d._x !== x) {
    d.style.setProperty('--tojning', '1.22'); clearTimeout(d._t);
    d._t = setTimeout(() => d.style.setProperty('--tojning', '1'), 170);
  }
  d._x = x; d.style.setProperty('--x', x + 'px'); d.style.setProperty('--w', w + 'px');
  requestAnimationFrame(() => d.classList.add('syns'));
}
function enhet(v) { return v.ute.enheter[v.nr - 1]; }
// kajvyn framför huset; på stående skärmar backar kameran så att hela huset får plats
// gatusidans vy: samma inramning från gatan (dit man kommer när man går ut genom entrén)
function gataVy(v, mx) { const k = Math.max(1, 1.15 / v.kamera.aspect); return [new THREE.Vector3(mx + 7.5 * k, 4.2 + 2 * (k - 1), -16 * k), new THREE.Vector3(mx, 3.4 + (k - 1) * .8, 1)]; }
// Översikten när visaren landar: hela raden med terrasser och kaj, från vattensidan snett (≈30° åt sidan,
// 28° ovanifrån, brantare på högkant). Avståndet och målet räknas fram ur radens lådas hörn och skärmens
// format, så att raden fyller bilden diagonalt med marginal – mer överst (kortet, märket) och nederst (knapparna).
const RAD_LADA = [[-.6, -.3, -.6], [RD.B * RD.ANTAL + .6, RD.TAK.nock + .4, RD.UTE.kaj.z1 + .4]];
const overKam = new THREE.PerspectiveCamera(), overP = new THREE.Vector3();
function overVy(v) {
  const asp = v.kamera.aspect || 1.6, hog = asp < 1, fov = fovUte(v);
  const el = THREE.MathUtils.degToRad(hog ? 30 : 28), az = THREE.MathUtils.degToRad(hog ? 56 : -30);   // på högkant mer längs raden, så att den fyller höjden
  const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const [a, b] = RAD_LADA, mal = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const mx = hog ? .04 : .07, mt = hog ? .36 : .3, mb = hog ? .5 : .24;
  overKam.fov = fov; overKam.aspect = asp; overKam.near = .1; overKam.far = 2000; overKam.updateProjectionMatrix();
  const ram = (dist) => {
    overKam.position.copy(mal).addScaledVector(d, dist); overKam.lookAt(mal); overKam.updateMatrixWorld();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let i = 0; i < 8; i++) {
      overP.set(i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]).project(overKam);
      x0 = Math.min(x0, overP.x); x1 = Math.max(x1, overP.x); y0 = Math.min(y0, overP.y); y1 = Math.max(y1, overP.y);
    }
    return { x0, x1, y0, y1 };
  };
  let dist = 80;
  for (let varv = 0; varv < 4; varv++) {
    // kortaste avstånd där lådan ryms innanför marginalerna (bisektion), sedan målet förskjutet så att den centreras
    let lo = 10, hi = 600;
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, r = ram(m); const ok = (r.x1 - r.x0) <= 2 - 2 * mx && (r.y1 - r.y0) <= 2 - mt - mb; if (ok) hi = m; else lo = m; }
    dist = hi;
    const r = ram(dist), cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, onskY = (mb - mt) / 2;
    const h = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * dist;
    const hoger = new THREE.Vector3().setFromMatrixColumn(overKam.matrixWorld, 0), upp = new THREE.Vector3().setFromMatrixColumn(overKam.matrixWorld, 1);
    mal.addScaledVector(hoger, cx * h * asp).addScaledVector(upp, (cy - onskY) * h);
  }
  return [mal.clone().addScaledVector(d, dist), mal];
}
function framVy(v, mx) { const k = Math.max(1, 1.15 / v.kamera.aspect); return [new THREE.Vector3(mx + 7.5 * k, 4.2 + 2 * (k - 1), RD.D + 17 * k), new THREE.Vector3(mx, 3.6 + (k - 1) * .8, RD.D - 1)]; }

// lage: 'rad' (översikten, raden i ljus), 'hus' (ett hus i fokus med kortet), 'jamfor', 'utsikt'
async function tillHus(v, nr, { forsta = false, fran = false, over = false, utsikt = false } = {}) {
  stoppaTur(v);
  if (v.sprang) await stangSprang(v, true);
  if (v.planVy) lamnaPlan(v, true);
  if (v.inne || v.anim) await gaUt(v, true);
  v.nr = nr;
  if (v.lage !== 'jamfor' || over) v.jamfor = 0;
  v.lage = over ? 'rad' : utsikt ? 'utsikt' : v.jamfor ? 'jamfor' : 'hus';
  visaHusInfo(v);
  const e = enhet(v), mx = (e.x0 + e.x1) / 2;
  // framför huset på kajen, lite snett så att fasaden får djup – som Bygg onlines entrévy
  const [pos, mal] = over ? overVy(v) : utsikt ? utsiktVy(v) : v.lage === 'jamfor' ? jamforVy(v) : framVy(v, mx);
  flyger(v, true);
  v.iFramVy = false;
  if (over) startaBygg(v, fran ? 2800 : 3800);
  const id = v.husId = (v.husId || 0) + 1;   // ett nytt husval mitt i åkningen tar över
  if (fran) await flygBage(v, pos, mal, 2800);
  // mellan två hus bredvid varandra: en kort glidning utan båge; längre bort en låg båge
  else { const s = v.kamera.position.distanceTo(pos); await flyg(v, pos, mal, forsta ? 3800 : Math.min(2400, 1100 + s * 38), forsta ? 0 : Math.min(6, s * .12), { fov: utsikt ? 62 : fovUte(v) }); }
  if (id !== v.husId) return;
  if (!v.anim) flyger(v, false);
  // står kvar i kajvyn: vrids skärmen ramas huset in på nytt (storlek())
  if (!v.flygning && !v.anim && !v.inne) v.iFramVy = over ? 'over' : v.lage === 'hus' ? nr : false;
}
// utsikten från takterrassen mot vattnet (ögonhöjd), blicken ut över fjärden
function utsiktVy(v) {
  // stående på terrassdäcket (1,6 m över golvet) en bit innanför räcket: räcket, kajen och båtarna i förgrunden,
  // horisonten i övre tredjedelen
  const e = enhet(v), mx = (e.x0 + e.x1) / 2, y = RD.PLAN[2].golv + OGA;
  return [V3(mx + .5, y, RD.D - 1.25), V3(mx - 4, y - 8.4, RD.D + 30)];
}
// två hus i samma bild: avståndet efter avståndet mellan dem
function jamforVy(v) {
  const a = v.ute.enheter[v.nr - 1], b = v.ute.enheter[(v.jamfor || v.nr) - 1];
  const x0 = Math.min(a.x0, b.x0), x1 = Math.max(a.x1, b.x1), mx = (x0 + x1) / 2, s = (x1 - x0) / RD.B;
  const k = Math.max(1, 1.15 / v.kamera.aspect) * (.75 + s * .28);
  return [V3(mx + 6 * k, 4.4 + 1.8 * k, RD.D + 15 * k), V3(mx, 3.6, RD.D - 1)];
}
// nästa och förra huset (pilarna, svep, kortets knappar)
function bladdra(v, steg) {
  if (!v.oppen || v.inne || v.anim || v.planVy || v.sprang) return;
  const n = Math.min(RD.ANTAL, Math.max(1, (v.lage === 'rad' ? (steg > 0 ? 0 : RD.ANTAL + 1) : v.nr) + steg));
  if (n === v.nr && v.lage === 'hus') { if (v.kort) v.kort.stot(steg); return; }
  if (v.lage === 'jamfor') v.lage = 'hus';
  tillHus(v, n);
}

/* =====================================================================================
   Gången – tekniken från Bygg online (idealhus/husritare.js):
   · en enda centripetal Catmull–Rom-bana ute → framför dörren → genom öppningens mitt → in,
     längs båglängden (flygBana); farten styrs av en monoton kubisk Hermite genom knutar
     (flygTakt), så att kameran bromsar mjukt framför dörren och glider vidare genom den
   · dörren öppnas medan kameran närmar sig och stängs bakom en (sO0/sO1/sC0)
   · blicken går genom dörrens mitt mot en punkt långt bakom och vrids sedan mot vyns riktning
     med femtegradskurvan (ingen fart och ingen acceleration i början och slutet av vridningen)
   · synfältet glider från ute till inne mellan knuten framför dörren och tröskeln
   · vinjetten tätnar kring dörröppningen och släpper när man är inne (vidFlyg)
   · allt är en ren funktion av tiden t: åkningen kan vändas mitt i, farten närmar sig
     den nya riktningen med en tidskonstant (stegFlyg)
   · inne: OrbitControls runt en punkt 1 cm framför ögat (inneRakt), dämpning per sekund,
     klick på golvet glider dit (glidTill: in-ut på 0,45 s + 0,17 s per meter), WASD med
     FART 1,25, start τ 0,14 s, inbromsning τ 0,11 s, Q/E vrider, Skift ×1,6 (stegGang)
   ===================================================================================== */
const OGA = 1.6, RADIE = .2, FART = 1.25;
const GOLV = RD.PLAN.map((p) => p.golv);
const VY_PLAN = { entre: 0, kok: 0, vardagsrum: 0, plan2: 1, sovrum: 1, takvaning: 2, terrass: 2 };
const del = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const mj = (a, b, x) => { const t = del(x, a, b); return t * t * (3 - 2 * t); };
const kvint = (g) => g * g * g * (g * (g * 6 - 15) + 10);
const inUt = (x) => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const inUtSin = (x) => .5 - .5 * Math.cos(Math.PI * x);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UPP = V3(0, 1, 0);
const fovUte = (v) => (v.kamera.aspect < 1 ? 55 : 42);
const fovInne = (v) => (v.kamera.aspect < 1 ? 72 : 60);

// Väggarna inne som 2D-lådor (u0, u1, z0, z1) per våning, från radhus-inne.js (vaggR) och radhus-data.js.
// Dörröppningarna är luckor mellan lådorna; trappan och fast inredning är också lådor.
const VAGG = [
  [[2.55, 2.65, .3, 1.35], [.15, 1.0, 3.65, 3.75], [1.85, 2.3, 3.65, 3.75], [2.15, 2.3, 3.75, 6.0], [.15, 2.3, 6.0, 6.1], [2.3, 2.4, 6.0, 7.1], [.15, 2.4, 8.2, 8.4],
    [.15, .75, .5, 3.6], [2.3, 2.95, 4.45, 6.1], [3.6, 5.45, 7.7, 8.4], [4.83, 5.45, 4.4, 7.6], [.15, 2.3, 6.1, 8.2]],
  [[.15, 2.5, 3.9, 4.0], [3.4, 5.45, 3.9, 4.0], [2.35, 2.45, 4.0, 4.55], [2.35, 2.45, 5.4, 6.1], [.15, 2.45, 6.0, 6.1], [3.4, 3.5, 4.0, 5.0], [3.4, 3.5, 5.85, 7.1], [3.4, 3.5, 7.95, 8.35],
    [3.5, 5.45, 6.1, 6.2], [3.45, 5.45, 8.3, 8.4], [.15, 2.0, 8.2, 8.4], [2.75, 2.85, 9.15, 12.1], [2.78, 2.82, 9.0, 9.15], [.15, 2.35, 6.1, 8.2]],
  [[.15, 3.6, 3.2, 3.5], [4.5, 5.45, 3.2, 3.5], [.15, 2.65, 8.2, 8.5], [3.55, 5.45, 8.2, 8.5], [.15, 2.35, 6.0, 8.0]],
];
const GRANS = [.15, RD.B - .15, .3, RD.D - .3];
// knutpunkter för vägarna (dörröppningar, gångstråk), lokalt (u, z)
const NOD = [
  [[1.5, 2.0], [3.1, 1.9], [3.15, 3.2], [3.15, 5.2], [3.0, 7.9], [3.0, 9.6], [2.75, 7.65], [1.42, 3.3], [1.42, 4.4]],
  [[2.75, 6.6], [2.75, 7.65], [2.9, 4.5], [2.95, 4.35], [2.95, 3.4], [1.9, 4.97], [2.9, 4.97], [3.9, 5.4], [3.9, 7.5], [2.9, 7.95], [2.8, 8.5], [2.3, 8.8], [3.3, 8.8], [1.6, 9.8], [4.0, 9.8]],
  [[2.75, 6.6], [3.5, 5.6], [3.1, 7.9], [3.1, 9.0], [4.05, 3.8], [4.05, 2.8], [3.0, 4.5]],
];
const FOT = { x: 2.75, z: 7.65 }, ANK = { x: 2.75, z: 6.6 };
// U-trappan (radhus-inne.js TR): vattenloppet uppåt mot −u (z 7,7), svängda steg vid gaveln, gatuloppet mot +u (z 6,6)
function trappa() {
  const P = [{ x: 2.75, z: 7.65 }, { x: 2.3, z: 7.7 }];
  // bågen runt vändplanet vid gaveln (centrum 1,0 / 7,15, radie 0,55) börjar i 1,0 / 7,7
  for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + Math.PI * i / 10; P.push({ x: 1.0 + Math.cos(a) * .55, z: 7.15 + Math.sin(a) * .55 }); }
  P.push({ x: 2.3, z: 6.6 }, { x: 2.75, z: 6.6 });
  // höjdandel längs trappans egen längd (från u 2,3 på vattenloppet till u 2,3 på gatuloppet)
  const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const a = s[1], b = s[P.length - 2];
  return P.map((p, i) => ({ x: p.x, z: p.z, h: Math.min(1, Math.max(0, (s[i] - a) / (b - a))) }));
}
const TRAPPA = trappa();

function iLada(R, x, z, r) { return x > R[0] - r && x < R[1] + r && z > R[2] - r && z < R[3] + r; }
// Gånghindren kommer från radhus-inne.js (inne.nav: väggar med dörrluckor OCH möblerna, rutnät + A*).
// Tabellerna ovan (VAGG från en äldre ritning) är bara reserven tills interiören är byggd; planvyn räknas om när de byts; satNav() byter till nav och uppdaterar
// VAGG (väggarna, för planvyn) och VY_PLAN på plats så att verktygen ser samma sak.
let NAV = null;
function satNav(inne) {
  const N = inne && inne.nav; if (!N) return;
  NAV = N;
  N.plan.forEach((P, p) => { VAGG[p] = P.lador.filter((R) => R.typ === 'vagg').map((R) => [R.u0, R.u1, R.z0, R.z1]); });
  for (const [id, q] of Object.entries(inne.vyer || {})) VY_PLAN[id] = q.plan;
  if (N.trappa) {
    Object.assign(FOT, N.trappa.fot); Object.assign(ANK, N.trappa.ank);
    if (N.trappa.bana && N.trappa.bana.length) TRAPPA.splice(0, TRAPPA.length, ...N.trappa.bana);
  }
}
function narmastFri(plan, x, z) {
  if (NAV) return NAV.narmastFri(plan, x, z) || { x, z };
  if (fri(plan, x, z)) return { x, z };
  const n = NOD[plan].reduce((b, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? q : b));
  return { x: n[0], z: n[1] };
}
function fri(plan, x, z, r = RADIE) {
  if (NAV) return NAV.fri(plan, x, z, r);
  if (x < GRANS[0] + r || x > GRANS[1] - r || z < GRANS[2] + r || z > GRANS[3] - r) return false;
  return !VAGG[plan].some((R) => iLada(R, x, z, r));
}
// skär sträckan a→b lådan (uppblåst med r)? (Liang–Barsky)
function skar(ax, az, bx, bz, R, r) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  const p = [-dx, dx, -dz, dz], q = [ax - (R[0] - r), (R[1] + r) - ax, az - (R[2] - r), (R[3] + r) - az];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) { if (q[i] < 0) return false; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
function siktFri(plan, a, b, r = .14) { if (NAV) return NAV.siktFri(plan, a, b, r); return !VAGG[plan].some((R) => !iLada(R, a.x, a.z, r) && !iLada(R, b.x, b.z, r) && skar(a.x, a.z, b.x, b.z, R, r)); }
// kortaste vägen a → b på en våning genom knutpunkterna (Dijkstra); bara mellanpunkterna
// null = ingen väg (målet ligger i en ficka, t.ex. mellan säng och vägg); då går man inte dit alls
function vag(plan, a, b) {
  if (NAV) return NAV.vag(plan, a, b);
  if (siktFri(plan, a, b)) return [];
  const N = [a, ...NOD[plan].map(([x, z]) => ({ x, z })), b], n = N.length;
  const dist = new Array(n).fill(Infinity), fore = new Array(n).fill(-1), klar = new Array(n).fill(false);
  dist[0] = 0;
  for (;;) {
    let i = -1; for (let k = 0; k < n; k++) if (!klar[k] && dist[k] < Infinity && (i < 0 || dist[k] < dist[i])) i = k;
    if (i < 0 || i === n - 1) break;
    klar[i] = true;
    for (let k = 0; k < n; k++) {
      if (klar[k] || k === i) continue;
      const d = dist[i] + Math.hypot(N[k].x - N[i].x, N[k].z - N[i].z);
      if (d < dist[k] && siktFri(plan, N[i], N[k])) { dist[k] = d; fore[k] = i; }
    }
  }
  if (fore[n - 1] < 0) return [];
  const ut = []; for (let k = fore[n - 1]; k > 0; k = fore[k]) ut.unshift(N[k]);
  return ut;
}
// hela vägen (lokala punkter med y) mellan två platser, också mellan våningarna via U-trappan
function rutt(pa, a, pb, b) {
  const P = [{ x: a.x, z: a.z, y: GOLV[pa] + OGA }];
  const lagg = (plan, lista) => lista.forEach((q) => P.push({ x: q.x, z: q.z, y: GOLV[plan] + OGA }));
  let plan = pa, fran = a;
  while (plan !== pb) {
    const upp = pb > plan, start = upp ? FOT : ANK, w = vag(plan, fran, start);
    if (!w) return null;
    lagg(plan, w); lagg(plan, [start]);
    const nedre = upp ? plan : plan - 1, steg = upp ? TRAPPA : [...TRAPPA].reverse();
    steg.forEach((q) => P.push({ x: q.x, z: q.z, y: GOLV[nedre] + (GOLV[nedre + 1] - GOLV[nedre]) * q.h + OGA, trapp: true }));
    plan = upp ? plan + 1 : plan - 1; fran = upp ? ANK : FOT;
  }
  const w = vag(pb, fran, b);
  if (!w) return null;
  lagg(pb, w);
  P.push({ x: b.x, z: b.z, y: b.y ?? GOLV[pb] + OGA });
  // tätare punkter längs raka sträckor (högst 0,45 m) så att kurvan genom hörnen inte skär möbler och väggar
  const T = [P[0]];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], c = P[i], n = a.trapp || c.trapp ? 1 : Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / .45);
    for (let k = 1; k < n; k++) T.push({ x: a.x + (c.x - a.x) * k / n, z: a.z + (c.z - a.z) * k / n, y: a.y + (c.y - a.y) * k / n });
    T.push(c);
  }
  return T;
}

// monoton kubisk Hermite genom knutarna [[t, f], …] (husritare flygTakt, för fler knutar)
function takt(K) {
  const n = K.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((K[i + 1][1] - K[i][1]) / Math.max(1e-6, K[i + 1][0] - K[i][0]));
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) continue;
    const h0 = K[i][0] - K[i - 1][0], h1 = K[i + 1][0] - K[i][0], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return (t) => {
    if (t <= K[0][0]) return K[0][1];
    if (t >= K[n - 1][0]) return K[n - 1][1];
    let i = 0; while (t > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], s = (t - K[i][0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * K[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * K[i + 1][1] + (s3 - s2) * h * m[i + 1];
  };
}
// banan: centripetal Catmull–Rom längs båglängden; fVid(p) = andelen vid en av punkterna
function bana(P) {
  const Q = [];
  P.forEach((p) => { if (!Q.length || Q[Q.length - 1].distanceTo(p) > .12) Q.push(p); });
  if (Q.length < 2) Q.push(Q[0].clone().add(V3(0, 0, .001)));
  const kurva = new THREE.CatmullRomCurve3(Q, false, 'centripetal');
  // båglängdstabellen tät nog för långa banor (Upplevelsen): högst 4 cm per steg, annars rycker farten
  let Lp = 0; for (let i = 1; i < Q.length; i++) Lp += Q[i].distanceTo(Q[i - 1]);
  const DIV = Math.min(16000, Math.max(600, Math.ceil(Lp / .04))); kurva.arcLengthDivisions = DIV;
  const lg = kurva.getLengths(DIV), L = lg[DIV] || 1;
  const fVid = (p) => {
    let i = Q.indexOf(p);
    if (i < 0) { let b = Infinity; Q.forEach((q, k) => { const d = q.distanceToSquared(p); if (d < b) { b = d; i = k; } }); }
    return lg[Math.round(i / (Q.length - 1) * DIV)] / L;
  };
  return { kurva, L, fVid, punkt: (f, ut) => kurva.getPointAt(Math.min(1, Math.max(0, f)), ut) };
}
// tiden då andelen f passeras (bisektion i takten)
function tidVid(tk, f, T) { let a = 0, b = T; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (tk(m) < f) a = m; else b = m; } return (a + b) / 2; }
// blickens riktning som sfär: theta/phi tolkas utan roll (husritare glidTill: sF, sT, dth)
const sfA = new THREE.Spherical(), sfB = new THREE.Spherical();
// tecken: vid en halv vändning (±180°) bestäms vridningens håll en gång, så att den aldrig slår om
function riktMellan(a, b, k, ut, tecken = 0) {
  sfA.setFromVector3(a); sfB.setFromVector3(b);
  let dth = sfB.theta - sfA.theta; if (dth > Math.PI) dth -= Math.PI * 2; if (dth < -Math.PI) dth += Math.PI * 2;
  if (tecken && Math.abs(dth) > 2.2 && Math.sign(dth) !== tecken) dth += tecken * Math.PI * 2;
  return ut.setFromSpherical(sfA.set(1, sfA.phi + (sfB.phi - sfA.phi) * k, sfA.theta + dth * k));
}

// blicken längs banan (m meter fram), som en drönare; lutningen hålls mellan 10° och 40° nedåt
const frP = V3();
function framat(B, f, pos, m, ut) { B.punkt(Math.min(1, f + m / B.L), frP); ut.copy(frP).sub(pos); if (ut.lengthSq() < 1e-8) ut.set(0, 0, -1); return lutning(ut.normalize()); }
function lutning(r) { sfA.setFromVector3(r); sfA.phi = Math.min(Math.PI * .72, Math.max(Math.PI * .56, sfA.phi)); sfA.radius = 1; return r.setFromSpherical(sfA); }
// en båge över taket, från sidan s (+1 vattnet, −1 gatan) till dörrens sida (n)
function overTaket(mx, dx, s, n, oy, D) {
  const H = RD.TAK.nock;
  return [V3(mx + 2.5, H + 4, RD.D / 2 + s * (RD.D / 2 + 5)), V3(mx + 1.2, H + 7, RD.D / 2), V3(dx + .6, H + 3.5, RD.D / 2 + n.z * (RD.D / 2 + 5)), D.clone().addScaledVector(n, 8).setY(oy + 2)];
}

function dorrInfo(v, via) {
  const e = enhet(v), d = v.ute.dorrar && v.ute.dorrar[v.nr - 1] && v.ute.dorrar[v.nr - 1][via === 'entre' ? 'entre' : 'skjut'];
  if (d && d.mitt && d.normal) { const n = d.normal.clone(); n.y = 0; return { mitt: d.mitt.clone(), n: n.normalize() }; }
  const g = RD.OPPNINGAR.gata.find((o) => o.plan === 0 && o.typ === 'd'), s = RD.OPPNINGAR.vatten.find((o) => o.plan === 0 && o.typ === 'sk');
  return via === 'entre'
    ? { mitt: V3(e.x0 + (g ? g.u + g.b / 2 : 1.35), GOLV[0], 0), n: V3(0, 0, -1) }
    : { mitt: V3(e.x0 + (s ? s.u + s.b / 2 : 2.7), GOLV[0], RD.D), n: V3(0, 0, 1) };
}
function satDorr(v, via, t) {
  // en dörr som besökaren själv har öppnat (klick, radhus-ute vaxla) står kvar öppen genom åkningen
  if (v.ute.oppen && v.ute.oppen(v.nr, via === 'entre' ? 'entre' : 'skjut')) return;
  const f = via === 'entre' ? v.ute.entredorr : v.ute.skjutdorr;
  if (typeof f === 'function') { try { f.call(v.ute, v.nr, t); } catch (e) { console.warn(e); } }
}
// landningen inne: terrassen → vardagsrummet; entrén → en bit in i hallen med blicken mot köket
function landning(v, via) {
  const vy = v.inneMod && v.inneMod.vyer;
  // (vyerna entre och vardagsrum tittar mot dörren man just kom in genom; landningen tittar in i huset,
  // förbi hallens pendel mot köket respektive genom vardagsrummet mot köket)
  void vy;
  if (via === 'entre') return { pos: V3(2.0, GOLV[0] + OGA, 2.4), mal: V3(4.0, GOLV[0] + 1.05, 6.0) };
  return { pos: V3(3.5, GOLV[0] + OGA, 10.4), mal: V3(3.7, GOLV[0] + 1.05, 4.6) };
}
const lokal = (v, p) => ({ x: p.x - enhet(v).x0, z: p.z, y: p.y });
const varld = (v, p) => V3(p.x + enhet(v).x0, p.y, p.z);

/* ---------- Spelaren för åkningarna (en ren funktion av t, vändbar) ---------- */
function spela(v, A) {
  if (v.anim && v.anim.klar) v.anim.klar(false);
  return new Promise((r) => {
    A.t = A.rikt > 0 ? 0 : A.T; A.fart = 0; A.klar = r; A.rikt = A.rikt || 1;
    // kamerans fart (en åkning eller WASD som avbryts) bärs in och klingar av under den första biten
    if (!lugn && A.rikt > 0) { const Tb = Math.min(1.2, A.T * .5), B = bar(v, Tb * 1000); if (B.v0.lengthSq() > 1e-6) A.bar = { T: Tb, v0: B.v0 }; }
    v.flygning = null; v.glid = null; v.iFramVy = false;
    v.anim = A; v.styr.enabled = false;
    if (!A.ui) v.rot.classList.add('gar');
    if (lugn && !A.egenLugn) { A.t = A.rikt > 0 ? A.T : 0; dippa(v); }
    A.eval(A.t);
  });
}
function stegAnim(v, dt) {
  const A = v.anim;
  if (A.paus) { A.eval(A.t); return; }   // provning: tiden sätts utifrån
  // farten närmar sig riktningen mjukt (en vändning mitt i rycker inte): τ 0,085 s fram, 0,2 s vid vändning
  A.fart += (A.rikt - A.fart) * (1 - Math.exp(-dt / (A.fart * A.rikt < 0 ? .2 : .085)));
  if (A.t === 0 && A.rikt > 0 && A.fart < .5) A.fart = A.rikt;   // första rutan: ingen startsträcka
  A.t = Math.min(A.T, Math.max(0, A.t + A.fart * dt));
  A.eval(A.t);
  if (A.bar && A.t < A.bar.T) { const h = barH(A.t / A.bar.T); v.kamera.position.addScaledVector(A.bar.v0, h); v.styr.target.addScaledVector(A.bar.v0, h); }
  if ((A.rikt > 0 && A.t >= A.T) || (A.rikt < 0 && A.t <= 0)) {
    v.anim = null; v.rot.classList.remove('gar');
    vinjett(v, 0);
    const fram = A.rikt > 0;
    try { A.slut && A.slut(fram); } catch (e) { console.warn(e); }
    v.styr.enabled = true;
    A.klar(fram);
  }
}
function satKamera(v, pos, rikt, fov, inneMal) {
  const k = v.kamera;
  k.position.copy(pos);
  v.styr.target.copy(pos).addScaledVector(rikt, inneMal ? .01 : 4);
  k.lookAt(v.styr.target);
  if (fov && Math.abs(k.fov - fov) > 1e-3) { k.fov = fov; k.updateProjectionMatrix(); }
}
function vinjett(v, k) { const t = k.toFixed(3); if (v.vinj !== t) { v.vinj = t; v.gangEl.style.opacity = t; } }
function flyger(v, pa) { v.flyger = pa; v.rot.classList.toggle('flyger', pa); }
function dippa(v) { const d = v.rot.querySelector('.hus3d__dip'); d.classList.remove('pa'); void d.offsetWidth; d.classList.add('pa'); }

function visaInne(v) {
  const inne = v.inneMod, e = enhet(v);
  inne.grupp.position.x = e.x0; inne.grupp.visible = true;
  inne.vaningar?.forEach((vn) => { vn.grupp.visible = true; });
  if (inne.yttak) inne.yttak.visible = true;
  // skymmarna bakom fönstren bort (dolj(nr, false)) – annars står de som en mörk vägg inne
  if (v.ute.dolj) for (let n = 1; n <= RD.ANTAL; n++) v.ute.dolj(n, n !== v.nr);
}
function doljInne(v) {
  if (v.inneMod) { v.inneMod.grupp.visible = false; v.inneMod.vaningar?.forEach((vn) => { vn.grupp.visible = true; }); }
  if (v.ute.dolj) for (let n = 1; n <= RD.ANTAL; n++) v.ute.dolj(n, true);
}

/* ---------- Gå in: genom altandörren från terrassen eller ytterdörren från gatan ---------- */
async function gaIn(v, via = v.via || 'terrass') {
  if (!v.inneMod) {
    // inne byggs fortfarande (man klickade mycket tidigt): det går före allt annat, sedan går man in
    if (v.gaInVantar) return; v.gaInVantar = true; v.bradska = true;
    try { await v.inneKlar; } finally { v.gaInVantar = false; }
    if (!v.inneMod || !v.oppen || v.inne || v.anim) return;
  }
  const inne = v.inneMod;
  if (v.anim) { v.anim.rikt = v.anim.typ === 'in' ? 1 : -1; return; }
  stoppaTur(v, true);
  if (v.planVy) lamnaPlan(v, true);
  if (v.sprang) await stangSprang(v, true);
  v.flygning = null; v.via = via;
  if (v.guide) v.guide.stang();
  visaInne(v);
  flyger(v, true);
  const k = v.kamera, e = enhet(v), mx = (e.x0 + e.x1) / 2;
  const { mitt, n } = dorrInfo(v, via), oy = GOLV[0] + OGA;
  const D = mitt.clone(); D.y = oy;
  const A1 = D.clone().addScaledVector(n, 3.2), A2 = D.clone().addScaledVector(n, 2.0), A3 = D.clone().addScaledVector(n, .9), A4 = D.clone().addScaledVector(n, -.7);
  const land = landning(v, via), inneP = varld(v, land.pos), inneMal = varld(v, land.mal);
  const P0 = k.position.clone(), M0 = v.styr.target.clone();
  const P = [P0];
  // står kameran på andra sidan huset: en båge över taket (som drönaren i Bygg online)
  const over = Math.sign(P0.z - RD.D / 2) !== Math.sign(n.z);
  if (over) P.push(...overTaket(mx, D.x, Math.sign(P0.z - RD.D / 2), n, oy, D));
  else if (P0.distanceTo(A1) > 2) {
    // en mjuk böj ned mot ögonhöjd: sidled först, höjden sist (ingen rak linje)
    const m = P0.clone().lerp(A1, .55); m.x = A1.x + (P0.x - A1.x) * .3; m.y = A1.y + (P0.y - A1.y) * .5 + .6;
    P.push(m);
  }
  P.push(A1, A2, A3, D, A4);
  const in0 = lokal(v, A4);
  (vag(0, in0, lokal(v, inneP)) || []).forEach((q) => P.push(V3(q.x + e.x0, oy, q.z)));
  P.push(inneP);
  const B = bana(P), fA1 = B.fVid(A1), fA2 = B.fVid(A2), fD = B.fVid(D), fA4 = B.fVid(A4);
  const Lute = fA1 * B.L, Linne = (1 - fD) * B.L;
  // tiderna: fram till knuten, en kort andning medan dörren går upp (1,1 s), genom öppningen, in
  const T1 = lugn ? 1 : Math.min(3.4, Math.max(1.9, 1.3 + Lute * .05));
  const tA2 = T1 + 1.15, tD = tA2 + .8, tE = tD + Math.max(1.1, .45 + Linne * .3);
  const tk = takt([[0, 0], [T1, fA1], [tA2, fA2], [tD, fD], [tE, 1]]);
  const tO0 = T1 + .1, tO1 = tO0 + 1.1;
  const tC0 = tidVid(tk, Math.min(.999, fA4 + .6 / B.L), tE), tC1 = tC0 + 1.0;
  const T = Math.max(tE, tC1);
  const sikte = D.clone().addScaledVector(n, -9);
  const rInne = inneMal.clone().sub(inneP).normalize(), fu = fovUte(v), fi = fovInne(v);
  const pos = V3(), mal = V3(), r1 = V3(), r2 = V3(), r = V3();
  const A = {
    typ: 'in', T, rikt: 1,
    eval(t) {
      const f = tk(t);
      B.punkt(f, pos);
      if (over) {
        // över taket: blicken framåt längs bågen, sist genom dörren
        r1.copy(M0).sub(pos).normalize(); framat(B, f, pos, 5, r2);
        riktMellan(r1, r2, mj(0, T1 * .3, t), r1);
        riktMellan(r1, mal.copy(sikte).sub(pos).normalize(), mj(T1 * .42, T1 * .9, t), r1);
      } else {
        mal.copy(M0).lerp(sikte, mj(0, T1 * .92, t));
        r1.copy(mal).sub(pos).normalize();
      }
      riktMellan(r1, rInne, kvint(del(t, tD - .35, tE - .05)), r);
      const fov = (fu + (fu * .9 - fu) * mj(0, T1, t)) + (fi - fu * .9) * mj(tA2, tD + .5, t);
      satKamera(v, pos, r, fov, t > tD);
      satDorr(v, via, Math.min(inUtSin(del(t, tO0, tO1)), 1 - inUtSin(del(t, tC0, tC1))));
      vinjett(v, mj(T1, tD, t) * (1 - mj(tD, tD + .7, t)) * .9);
      v.inneLage = t > tD;
    },
    slut(fram) {
      satDorr(v, via, 0);
      flyger(v, false);
      if (fram) { bliInne(v, 0); satKamera(v, inneP, rInne, fi, true); visaGuideInne(v); }
      else { v.styr.target.copy(M0); k.position.copy(P0); k.fov = fu; k.updateProjectionMatrix(); bliUte(v); }
    },
  };
  v.rot.querySelector('.hus3d__in span').textContent = 'Gå ut';
  v.rot.classList.add('inne-pa');
  return spela(v, A);
}

function bliInne(v, plan) {
  v.inne = true; v.inneLage = true; v.plan = plan;
  v.rot.classList.add('inne', 'inne-pa');
  v.rot.querySelector('.hus3d__in span').textContent = 'Gå ut';
  v.rot.querySelector('.hus3d__plan').hidden = false;
  v.renderer.clippingPlanes = [];
  styrInne(v, true);
  satPlanKnappar(v, plan);
  byggRumKnappar(v);
  v.karta.visa(true);
}
function bliUte(v) {
  v.inne = false; v.inneLage = false;
  v.rot.classList.remove('inne', 'inne-pa');
  v.rot.querySelector('.hus3d__in span').textContent = 'Gå in';
  v.rot.querySelector('.hus3d__plan').hidden = true;
  v.rot.querySelector('.hus3d__rum').hidden = true;
  v.renderer.clippingPlanes = [];
  styrInne(v, false);
  v.karta.visa(false);
  v.ring.visible = false;
  doljInne(v);
}

/* ---------- Gå ut: samma väg tillbaka som man kom in ---------- */
async function gaUt(v, tyst = false) {
  if (v.anim) {
    if (tyst) { const A = v.anim; v.anim = null; v.rot.classList.remove('gar'); flyger(v, false); A.klar(false); satDorr(v, v.via, 0); bliUte(v); v.styr.enabled = true; vinjett(v, 0); return; }
    v.anim.rikt = v.anim.typ === 'in' ? -1 : 1; return;
  }
  stoppaTur(v, true);
  if (v.planVy) lamnaPlan(v, true);
  if (!v.inne) return;
  const k = v.kamera, e = enhet(v), mx = (e.x0 + e.x1) / 2;
  if (tyst || lugn) {
    // ett hopp ut (med en kort dipp), aldrig en åkning genom väggarna
    dippa(v);
    bliUte(v);
    const [pos, mal] = framVy(v, mx);
    k.position.copy(pos); v.styr.target.copy(mal);
    k.fov = fovUte(v); k.updateProjectionMatrix();
    return;
  }
  const via = v.via || 'terrass';
  const { mitt, n } = dorrInfo(v, via), oy = GOLV[0] + OGA;
  const D = mitt.clone(); D.y = oy;
  const A4 = D.clone().addScaledVector(n, -.7), A3 = D.clone().addScaledVector(n, .9), A1 = D.clone().addScaledVector(n, 3.2);
  const [slutP, slutM] = via === 'entre' ? gataVy(v, mx) : framVy(v, mx);
  const P0 = k.position.clone(), rikt0 = v.styr.target.clone().sub(P0).normalize();
  // inne: vägen (också nedför trappan) till öppningen
  const R = rutt(v.plan, lokal(v, P0), 0, lokal(v, A4)) || [lokal(v, P0), lokal(v, A4)];
  const P = R.map((q, i) => (i === 0 ? P0 : V3(q.x + e.x0, q.y, q.z)));
  P[P.length - 1] = A4;
  P.push(D, A3, A1);
  { const m = A1.clone().lerp(slutP, .45); m.x = A1.x + (slutP.x - A1.x) * .3; m.y = A1.y + (slutP.y - A1.y) * .5 + .6; P.push(m); }
  P.push(slutP);
  const B = bana(P), fA4 = B.fVid(A4), fD = B.fVid(D), fA1 = B.fVid(A1);
  const trapp = R.some((q) => q.trapp);
  const tA4 = Math.max(1.1, Math.min(trapp ? 5 : 2.6, .5 + fA4 * B.L * (trapp ? .42 : .3)));
  const tD = tA4 + .55, tA1 = tD + .95, T = tA1 + 1.9;
  const tk = takt([[0, 0], [tA4, fA4], [tD, fD], [tA1, fA1], [T, 1]]);
  const tO0 = Math.max(0, tA4 - 1.15), tO1 = tO0 + 1.1, tC0 = tD + .95, tC1 = tC0 + 1.0;
  const sikteUt = D.clone().addScaledVector(n, 14);
  const fu = fovUte(v), fi = k.fov;
  const pos = V3(), fram = V3(), mal = V3(), r1 = V3(), r2 = V3(), r = V3();
  // vändningen mot huset ute: håll bestäms en gång (från blicken ut genom dörren till kajvyns mål)
  const ha = n.clone(), hb = slutM.clone().sub(slutP).normalize();
  sfA.setFromVector3(ha); sfB.setFromVector3(hb);
  let d0 = sfB.theta - sfA.theta; if (d0 > Math.PI) d0 -= Math.PI * 2; if (d0 < -Math.PI) d0 += Math.PI * 2;
  const tecken = Math.sign(d0) || 1;
  const A = {
    typ: 'ut', T, rikt: 1,
    eval(t) {
      const f = tk(t);
      B.punkt(f, pos);
      // blicken: längs vägen (1,4 m fram), genom öppningen ut, sist mot kajvyns mål
      B.punkt(Math.min(1, f + 1.4 / B.L), fram);
      if (!trapp) fram.y = pos.y;
      mal.copy(fram).lerp(sikteUt, mj(tA4 * .45, tA4 + .1, t));
      r1.copy(mal).sub(pos).normalize();
      // ute: blicken vänds mjukt runt (som en drönare) mot huset medan kameran stiger;
      // från entrén följer den bågen över taket och vänds mot huset sist
      r2.copy(slutM).sub(pos).normalize();
      riktMellan(r1, r2, kvint(del(t, tA1 - .55, T)), r1, tecken);
      riktMellan(rikt0, r1, inUt(Math.min(1, t / Math.max(.6, tA4 * .55))), r);
      satKamera(v, pos, r, fi + (fu - fi) * mj(tD - .4, tA1 + .3, t), t < tD);
      if (t >= T - 1e-4) v.styr.target.copy(slutM);
      satDorr(v, via, Math.min(inUtSin(del(t, tO0, tO1)), 1 - inUtSin(del(t, tC0, tC1))));
      vinjett(v, mj(tA4 - .4, tD, t) * (1 - mj(tD, tD + .7, t)) * .9);
      v.inneLage = t < tD;
    },
    slut(framat) {
      satDorr(v, via, 0); flyger(v, false);
      if (framat) { bliUte(v); v.styr.target.copy(slutM); k.lookAt(slutM); }
      else { bliInne(v, v.plan); satKamera(v, P0, rikt0, fi, true); }
    },
  };
  if (v.guide) v.guide.stang();
  v.inne = false; flyger(v, true); v.rot.classList.remove('inne');
  v.karta.visa(false);
  v.rot.querySelector('.hus3d__in span').textContent = 'Gå in';
  v.rot.querySelector('.hus3d__plan').hidden = true; v.rot.querySelector('.hus3d__rum').hidden = true;
  styrInne(v, false);
  return spela(v, A);
}

/* ---------- Inne: glida mellan rummen (glidTill), också uppför och nedför trappan ---------- */
function glid(v, plan, mal, malBlick, opt = {}) {
  const k = v.kamera, e = enhet(v);
  const fran = lokal(v, k.position), till = { x: mal.x, z: mal.z, y: mal.y ?? GOLV[plan] + OGA };
  const R = rutt(v.plan, fran, plan, till);
  if (!R) return Promise.resolve(false);   // inte nåbart: stå kvar hellre än att gå genom något
  const P = R.map((q, i) => (i === 0 ? k.position.clone() : V3(q.x + e.x0, q.y, q.z)));
  const B = bana(P), trapp = R.some((q) => q.trapp);
  if (B.L < .05 && !malBlick) return Promise.resolve(true);
  // in-ut på 0,45 s + 0,17 s per meter, högst 1,3 s; i trappan 0,7 + 0,28 s per meter (husritare)
  const T = opt.tid || (trapp ? Math.min(4.2, .7 + .28 * B.L) : Math.min(1.6, .55 + .19 * B.L));
  const r0 = v.styr.target.clone().sub(k.position).normalize();
  let rSlut;
  if (malBlick) rSlut = varld(v, malBlick).sub(varld(v, till)).normalize();
  else if (R.length > 2) { const a = P[P.length - 2], b = P[P.length - 1]; rSlut = b.clone().sub(a).setY(0).normalize(); if (rSlut.lengthSq() < .5) rSlut = r0.clone(); }
  else rSlut = r0.clone();
  const pos = V3(), fram = V3(), r1 = V3(), r2 = V3(), r = V3();
  const fov = fovInne(v);
  const A = {
    typ: 'glid', T, rikt: 1, ui: true, mal: { plan, mal, malBlick, opt },
    eval(t) {
      const u = t / T, f = inUtSin(u);
      B.punkt(f, pos);
      if (trapp) {
        // blicken följer vägen (1,4 m fram) och vrids mot målet på slutet
        B.punkt(Math.min(1, f + 1.4 / B.L), fram); r1.copy(fram).sub(pos).normalize();
        riktMellan(r0, r1, inUt(Math.min(1, u * 4)), r2); riktMellan(r2, rSlut, inUt(del(u, .62, 1)), r);
      } else riktMellan(r0, rSlut, inUt(Math.min(1, u * 1.1)), r);
      satKamera(v, pos, r, fov, true);
      if (trapp) {
        const y = pos.y - OGA, p = y > (GOLV[1] + GOLV[2]) / 2 ? 2 : y > (GOLV[0] + GOLV[1]) / 2 ? 1 : 0;
        if (p !== v.plan) { v.plan = p; satPlanKnappar(v, p); }
      }
    },
    slut() { v.plan = plan; satPlanKnappar(v, plan); byggRumKnappar(v); },
  };
  return spela(v, A);
}
async function gaTillVy(v, namn) {
  const inne = v.inneMod; if (!inne || !inne.vyer || !inne.vyer[namn]) return;
  if (!v.inne) return;
  let { pos } = inne.vyer[namn], smalMal = null;
  // stående skärm: köket ses längs bänken från matplatsen, inte rakt på bänkskivan
  if (namn === 'kok' && v.W < v.H * .8 && pos.clone) { pos = pos.clone(); pos.x = 3.3; pos.z = 4.6; smalMal = pos.clone(); smalMal.set(4.8, GOLV[0] + .95, 7.0); }
  // blicken högst 20° nedåt (badrummen och tvätten tittade 27–39° ner i golvet): målet lyfts längs samma riktning
  const mal = smalMal || (inne.vyer[namn].mal.clone ? inne.vyer[namn].mal.clone() : { ...inne.vyer[namn].mal });
  { const dx = mal.x - pos.x, dz = mal.z - pos.z, h = Math.hypot(dx, dz), y0 = pos.y ?? (GOLV[inne.vyer[namn].plan ?? 0] + OGA), min = y0 - h * Math.tan(20 * Math.PI / 180);
    if (h > .05 && mal.y < min) mal.y = min; }
  markeraRum(v, namn);
  await glid(v, inne.vyer[namn].plan ?? VY_PLAN[namn] ?? 0, pos, mal);
}

/* ---------- Gå med tangenterna (stegGang) och hjulet ---------- */
const gBl = V3(), gH = V3();
const TANGENT = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'v', ArrowLeft: 'v', KeyD: 'h', ArrowRight: 'h', KeyQ: 'q', KeyE: 'e' };
function stegGang(v, dt) {
  const g = v.gang, k = v.kamera, P = k.position, e = enhet(v);
  const T = g.tangent;
  const fw = (T.has('f') ? 1 : 0) - (T.has('b') ? 1 : 0), st = (T.has('h') ? 1 : 0) - (T.has('v') ? 1 : 0), q = (T.has('e') ? 1 : 0) - (T.has('q') ? 1 : 0);
  if (!fw && !st && !q && Math.abs(g.vx) + Math.abs(g.vz) < .004 && Math.abs(g.vrid) < .003 && Math.abs(g.hjul) < .002) { g.vx = g.vz = g.vrid = 0; return; }
  const ka = 1 - Math.exp(-dt / (fw || st ? .14 : .11)), kv = 1 - Math.exp(-dt / (q ? .12 : .15));
  const fart = FART * (g.snabb ? 1.6 : 1);
  const bl = gBl.copy(v.styr.target).sub(P), h = gH.set(bl.x, 0, bl.z); if (h.lengthSq() < 1e-10) h.set(0, 0, -1); h.normalize();
  let tx = h.x * fw - h.z * st, tz = h.z * fw + h.x * st;
  const tl = Math.hypot(tx, tz); if (tl > 1) { tx /= tl; tz /= tl; }
  g.vx += (tx * fart - g.vx) * ka; g.vz += (tz * fart - g.vz) * ka;
  g.vrid += (q * 1.9 - g.vrid) * kv;
  let hx = 0, hz = 0;
  if (Math.abs(g.hjul) > .002) { const s = g.hjul * (1 - Math.exp(-dt / .18)); g.hjul -= s; hx = h.x * s; hz = h.z * s; } else g.hjul = 0;
  if (Math.abs(g.vrid) > .003) { const a = g.vrid * dt, c = Math.cos(a), sn = Math.sin(a), x = bl.x * c - bl.z * sn; bl.z = bl.x * sn + bl.z * c; bl.x = x; }
  // delsteg om högst 7 cm med krock i vart och ett (glider längs väggen)
  const dx = g.vx * dt + hx, dz = g.vz * dt + hz, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .07));
  let x = P.x - e.x0, z = P.z;
  for (let i = 0; i < n; i++) {
    const sx = dx / n, sz = dz / n;
    if (fri(v.plan, x + sx, z + sz)) { x += sx; z += sz; continue; }
    // glid längs hindret: axlarna först, sedan vridet ±35°/±65° (sneda väggar och de diagonala dörrarna)
    if (fri(v.plan, x + sx, z)) { x += sx; g.vz *= .5; continue; }
    if (fri(v.plan, x, z + sz)) { z += sz; g.vx *= .5; continue; }
    let gick = false;
    for (const a of [.61, -.61, 1.13, -1.13]) {
      const c = Math.cos(a) * Math.cos(a), sn = Math.sin(a) * Math.cos(a), rx = sx * c - sz * sn, rz = sx * sn + sz * c;
      if (fri(v.plan, x + rx, z + rz)) { x += rx; z += rz; g.vx *= .85; g.vz *= .85; gick = true; break; }
    }
    if (!gick) { g.vx = g.vz = 0; break; }
  }
  P.x = x + e.x0; P.z = z;
  v.styr.target.copy(P).add(bl);
  // trappan: går man in mot den följer man U-trappan upp eller ned
  // bara när man går framåt (pil upp, W, hjulet) och rakt mot trappan: backar, sidsteg och glid längs möbler byter aldrig våning
  const gfart = Math.hypot(g.vx, g.vz), fram = (T.has('f') && !T.has('b')) || g.hjul > .05;
  const mot = (S) => { const dx = S.x - x, dz = S.z - z, d = Math.hypot(dx, dz); return fram && gfart > .3 && d < .5 && (d < .08 || (g.vx * dx + g.vz * dz) > .6 * gfart * d); };
  if (v.plan < 2 && mot(FOT)) { g.vx = g.vz = 0; T.clear(); glid(v, v.plan + 1, { x: 3.1, z: 6.0 }, null); }
  else if (v.plan > 0 && mot(ANK)) { g.vx = g.vz = 0; T.clear(); glid(v, v.plan - 1, { x: 3.1, z: 8.0 }, null); }
}

/* ---------- Golvringen: visar var man hamnar, glider mjukt efter pekaren ---------- */
function byggRing(v) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(.2, .24, 56), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, depthTest: false, toneMapped: false }));
  const sken = new THREE.Mesh(new THREE.CircleGeometry(.2, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .16, depthWrite: false, depthTest: false, toneMapped: false }));
  [ring, sken].forEach((m) => { m.rotation.x = -Math.PI / 2; m.renderOrder = 10; g.add(m); });
  g.visible = false; g.userData = { mal: V3(), puls: 0, ring, sken };
  v.scen.add(g);
  return g;
}
const golvPlan = new THREE.Plane(), golvTraff = V3(), ndc = new THREE.Vector2(), stral = new THREE.Raycaster();
function golvUnder(v, cx, cy) {
  const r = v.renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  stral.setFromCamera(ndc, v.kamera);
  golvPlan.set(UPP, -GOLV[v.plan]);
  if (!stral.ray.intersectPlane(golvPlan, golvTraff)) return null;
  const e = enhet(v), x = golvTraff.x - e.x0, z = golvTraff.z;
  if (golvTraff.distanceTo(v.kamera.position) > 14 || x < 0 || x > RD.B || z < 0 || z > RD.D) return null;
  // på en möbel eller vid en vägg: närmaste fria plats (inne.nav); rött om den inte går att nå
  const q = fri(v.plan, x, z) ? { x, z } : NAV ? NAV.narmastFri(v.plan, x, z) : null;
  if (!q || Math.hypot(q.x - x, q.z - z) > 1.2) return { x, z, ok: false };
  return { x: q.x, z: q.z, ok: true };
}

/* ---------- Kartan: planlösningen i miniatyr med var man står och åt vilket håll man tittar ---------- */
function byggKarta(v) {
  const el = v.rot.querySelector('.hus3d__karta'), svg = el.querySelector('svg'), namn = el.querySelector('.hus3d__karta-plan');
  const NS = 'http://www.w3.org/2000/svg', M = .25;
  svg.setAttribute('viewBox', `${-M} ${-M} ${RD.B + 2 * M} ${RD.D + 2 * M}`);
  let plan = -1, pkt = null, kon = null, rumEl = [];
  const rK = V3();
  const pa = { x: 0, z: 0, a: 0 };
  const y = (z) => RD.D - z;   // vattnet uppåt
  function rita(p) {
    plan = p; svg.textContent = '';
    const g = (tag, attr) => { const e = document.createElementNS(NS, tag); Object.entries(attr).forEach(([a, b]) => e.setAttribute(a, b)); svg.appendChild(e); return e; };
    g('rect', { x: 0, y: 0, width: RD.B, height: RD.D, rx: .12, class: 'k-yta' });
    rumEl = RD.RUM.filter((r) => r.plan === p).map((r, i) => {
      const e = g('rect', { x: r.u0, y: y(r.z1), width: r.u1 - r.u0, height: r.z1 - r.z0, class: 'k-rum', 'data-i': i });
      e.dataset.namn = r.namn;
      return { e, R: r, har: false };
    });
    if (NAV && NAV.plan[p]) {   // väggarna och möblerna (inne.nav), möblerna ljusare
      NAV.plan[p].lador.forEach((R) => g('rect', { x: R.u0, y: y(R.z1), width: R.u1 - R.u0, height: R.z1 - R.z0, class: R.typ === 'vagg' ? 'k-vagg' : 'k-mobel' }));
    } else VAGG[p].forEach((R) => g('rect', { x: R[0], y: y(R[3]), width: R[1] - R[0], height: R[3] - R[2], class: 'k-vagg' }));
    g('rect', { x: 0, y: 0, width: RD.B, height: RD.D, rx: .12, class: 'k-kant' });
    RD.RUM.filter((r) => r.plan === p && r.namn !== 'Trappa' && (r.u1 - r.u0) > 1.6).forEach((r) => {
      const t = g('text', { x: (r.u0 + r.u1) / 2, y: y((r.z0 + r.z1) / 2) + .15, class: 'k-namn' }); t.textContent = r.namn;
    });
    kon = g('path', { d: 'M0 0 L-1.25 -2.4 A2.7 2.7 0 0 1 1.25 -2.4 Z', class: 'k-kon' });
    pkt = g('circle', { r: .32, class: 'k-pkt' });
    namn.textContent = RD.PLAN[p].namn;
  }
  svg.addEventListener('click', (ev) => {
    if (!v.inne || v.anim) return;
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    let x = q.x, z = RD.D - q.y;
    const rum = RD.RUM.find((r) => r.plan === plan && x > r.u0 && x < r.u1 && z > r.z0 && z < r.z1);
    if (rum && rum.namn === 'Trappa') { glid(v, plan < 2 ? plan + 1 : plan - 1, plan < 2 ? { x: 3.1, z: 6.0 } : { x: 3.1, z: 8.0 }, null); return; }
    if (!fri(plan, x, z)) { const q = NAV ? narmastFri(plan, x, z) : (rum ? { x: (rum.u0 + rum.u1) / 2, z: (rum.z0 + rum.z1) / 2 } : null); if (!q) return; x = q.x; z = q.z; }
    if (!fri(plan, x, z)) return;
    // når man inte dit (ficka bakom en säng): rummets ståplats från inne.rum i stället
    if (NAV && plan === v.plan && NAV.vag(plan, lokal(v, v.kamera.position), { x, z }) === null) {
      const r = (v.inneMod.rum || []).find((m) => m.plan === plan && NAV.rumVid(plan, x, z) && NAV.rumVid(plan, m.pos.x, m.pos.z) === NAV.rumVid(plan, x, z));
      if (!r) return; x = r.pos.x; z = r.pos.z;
    }
    stoppaTur(v);
    glid(v, plan, { x, z }, null);
  });
  return {
    visa(p) { el.hidden = !p; if (p) { plan = -1; this.uppdatera(true); } },
    ogiltig() { plan = -1; if (!el.hidden) this.uppdatera(true); },   // en dörr eller lucka har flyttat sig (nav.version)
    uppdatera(tvinga) {
      if (el.hidden) return;
      if (v.plan !== plan) rita(v.plan);
      const k = v.kamera, x = k.position.x - enhet(v).x0, z = k.position.z;
      const r = rK.copy(v.styr.target).sub(k.position), a = Math.atan2(r.x, r.z) * 180 / Math.PI;
      if (!tvinga && Math.abs(x - pa.x) + Math.abs(z - pa.z) < .005 && Math.abs(a - pa.a) < .3) return;
      pa.x = x; pa.z = z; pa.a = a;
      pkt.setAttribute('cx', x.toFixed(3)); pkt.setAttribute('cy', y(z).toFixed(3));
      // svg: y nedåt = mot gatan; blickens vinkel mot vattnet (−z i världen är +y i kartan)
      kon.setAttribute('transform', `translate(${x.toFixed(3)} ${y(z).toFixed(3)}) rotate(${a.toFixed(1)})`);
      for (const q of rumEl) { const R = q.R, har = x > R.u0 && x < R.u1 && z > R.z0 && z < R.z1; if (har !== q.har) { q.har = har; q.e.classList.toggle('har', har); if (har && !v.anim) { const id = rumHar(v); if (id && id !== v.vyNu) markeraRum(v, id); } } }
    },
  };
}

/* ---------- Våningarna ---------- */
function satPlanKnappar(v, plan) {
  v.rot.querySelectorAll('.hus3d__plan button').forEach((b) => b.classList.toggle('vald', String(plan) === b.dataset.plan));
}
const RUMVYER = [['entre', 'Entré', 0], ['kok', 'Kök', 0], ['vardagsrum', 'Vardagsrum', 0], ['plan2', 'Hallen uppe', 1], ['sovrum', 'Sovrum', 1], ['takvaning', 'Allrum', 2], ['terrass', 'Takterrass', 2]];
function byggRumKnappar(v) {
  const ruta = v.rot.querySelector('.hus3d__rum');
  if (!v.inne || !v.inneMod || !v.inneMod.vyer || v.planVy) { ruta.hidden = true; return; }
  // rumsmålen från radhus-inne (inne.rum), bara den våning man står på
  const lista = (v.inneMod.rum && v.inneMod.rum.length ? v.inneMod.rum.map((r) => [r.id, r.namn, r.plan]) : RUMVYER).filter(([k, , p]) => p === v.plan && v.inneMod.vyer[k]);
  const nu = lista.map(([k]) => k).join();
  if (ruta.dataset.nu !== nu) { ruta.dataset.nu = nu; ruta.innerHTML = lista.map(([k, n], i) => `<button type="button" data-vy="${k}" style="--i:${i}">${n}</button>`).join(''); }
  ruta.hidden = !lista.length;
  markeraRum(v, rumHar(v), true);
}
// rummet man är i: knappen vald och rullad till mitten av raden (på mobilen går raden att dra i sidled)
function markeraRum(v, id, direkt = false) {
  v.vyNu = id;
  const ruta = v.rot.querySelector('.hus3d__rum'); let vald = null;
  ruta.querySelectorAll('button').forEach((b) => { const pa = b.dataset.vy === id; b.classList.toggle('vald', pa); if (pa) vald = b; });
  if (vald && !ruta.hidden && ruta.scrollWidth > ruta.clientWidth + 2) {
    const l = vald.offsetLeft + vald.offsetWidth / 2 - ruta.clientWidth / 2;
    ruta.scrollTo({ left: l, behavior: direkt || lugn ? 'auto' : 'smooth' });
  }
}
// rumsmålet i det rum där kameran står (null i trappan)
function rumHar(v) {
  const I = v.inneMod; if (!I || !I.rum) return null;
  const { x, z } = lokal(v, v.kamera.position), i = (r, q) => q.x > r.u0 && q.x < r.u1 && q.z > r.z0 && q.z < r.z1;
  const R = RD.RUM.find((r) => r.plan === v.plan && r.namn !== 'Trappa' && i(r, { x, z }));
  // hallen uppe och terrasserna har ingen egen ruta i RUM: närmaste mål, högst 2 m bort
  const L = R ? I.rum.filter((m) => m.plan === v.plan && i(R, m.pos)) : I.rum.filter((m) => m.plan === v.plan && Math.hypot(m.pos.x - x, m.pos.z - z) < 2 && !RD.RUM.some((r) => r.plan === v.plan && i(r, m.pos)));
  return L.length ? (L.find((m) => m.id === v.vyNu) || L[0]).id : null;
}
async function valjPlan(v, p) {
  if (v.planVy) { satPlanVy(v, p); return; }
  if (!v.inne || v.anim) return;
  stoppaTur(v);
  const vy = ['vardagsrum', 'plan2', 'takvaning'][p];
  satPlanKnappar(v, p);
  await gaTillVy(v, vy);
}

function styrInne(v, pa) {
  const s = v.styr;
  if (pa) { s.minDistance = .005; s.maxDistance = .02; s.enableZoom = false; s.enablePan = false; s.rotateSpeed = .42; s.minPolarAngle = .35; s.maxPolarAngle = Math.PI - .45; }
  else { s.minDistance = 4; s.maxDistance = 160; s.enableZoom = true; s.maxPolarAngle = Math.PI * .49; s.minPolarAngle = 0; s.rotateSpeed = .8; s.enablePan = true; s.zoomSpeed = 1; }
  v.kamera.fov = pa ? fovInne(v) : fovUte(v); v.kamera.updateProjectionMatrix();
}

/* ---------- Verktygen: radhus-verktyg.js (en tillståndsmaskin för plan, isär och rundtur; kväll, ren vy, helskärm) ---------- */
function visaPlan(v) { return v.verktyg && v.verktyg.vaxla('plan'); }
function lamnaPlan(v, tyst = false) { return v.verktyg && v.verktyg.lamna('plan', tyst); }
function satPlanVy(v, p) { return v.verktyg && v.verktyg.vaning(p); }
// från planen ned i ett rum: kameran sänks från ovan till ögonhöjd och blicken reser sig
async function planTillRum(v, p, r) {
  const e = enhet(v);
  let x = (r.u0 + r.u1) / 2, z = (r.z0 + r.z1) / 2;
  if (r.namn === 'Trappa') { x = ANK.x; z = ANK.z; }
  if (!fri(p, x, z)) ({ x, z } = narmastFri(p, x, z));
  if (v.verktyg) v.verktyg.tillRum();
  v.flygning = null;
  const k = v.kamera, P0 = k.position.clone(), r0 = v.styr.target.clone().sub(P0).normalize();
  // blicken: mot rummets fönster (fasaden) när rummet ligger mot gatan eller vattnet, och kameran
  // en bit in från motsatta sidan; annars längs rummets längsta håll
  let rSlut;
  const motGata = r.z0 < .6, motVatten = r.z1 > RD.D - .6 || (p === 2 && r.z1 > RD.Z3B - .6);
  if ((motGata || motVatten) && r.namn !== 'Trappa') {
    const zz = motGata ? r.z0 + (r.z1 - r.z0) * .72 : r.z1 - (r.z1 - r.z0) * .72;
    if (fri(p, x, zz)) z = zz;
    rSlut = V3(0, -.1, motGata ? -1 : 1).normalize();
  } else rSlut = (r.u1 - r.u0 > r.z1 - r.z0 ? V3(x < RD.B / 2 ? 1 : -1, -.08, 0) : V3(0, -.08, z < RD.D / 2 ? 1 : -1)).normalize();
  const mal = V3(e.x0 + x, GOLV[p] + OGA, z);
  const B = bana([P0, V3(mal.x, GOLV[p] + 6, mal.z + .01), V3(mal.x, GOLV[p] + 2.2, mal.z + .005), mal]);
  const T = 2.0, fu = k.fov, fi = fovInne(v), pos = V3(), rr = V3();
  const A = {
    typ: 'ned', T, rikt: 1,
    eval(t) {
      B.punkt(inUt(t / T), pos);
      riktMellan(r0, rSlut, kvint(del(t, .5, T)), rr);
      satKamera(v, pos, rr, fu + (fi - fu) * mj(.6, T, t), t > T * .7);
      const klipp = t < T * .62;
      // snittlådan från planen är kvar och klipper redan; ett globalt plan ovanpå gav en ny programvariant
      if (!planSnitt() && klipp !== v.renderer.clippingPlanes.length > 0) v.renderer.clippingPlanes = klipp ? snitt(p) : [];
      if (t > T * .62) v.inneMod.vaningar?.forEach((vn) => { vn.grupp.visible = true; });
    },
    slut() { if (v.inneMod.yttak) v.inneMod.yttak.visible = true; bliInne(v, p); satKamera(v, mal, rSlut, fi, true); },
  };
  styrInne(v, false);
  return spela(v, A);
}

/* ---------- Ta isär (radhus-sprang.js) ---------- */
let sprangMod = null;
function laddaSprang() {
  if (!sprangMod) sprangMod = import('./radhus-sprang.js?v=5').then((m) => (typeof m.byggSprang === 'function' ? m : null)).catch(() => { sprangMod = null; return null; });
  return sprangMod;
}
// sprängvyns program (egna klipplan, också i skuggan) i förväg: starta, kompilera och stoppa i samma
// uppgift (ingen bild ritas däremellan), sedan en dold ritning för skuggans djupprogram
function varmSprang(v) {
  if (v.sprangVarm) return v.sprangVarm;
  v.sprangVarm = (async () => {
    const m = await laddaSprang();
    if (!m) { v.rot.querySelector('[data-verktyg="sprang"]').classList.add('vantar'); return null; }
    if (!v.inneMod) await v.inneKlar;
    if (!v.sprangObj) {
      try { v.sprangObj = m.byggSprang(THREE, { renderer: v.renderer, scen: v.scen, ute: v.ute, inne: v.inneMod, RD }); } catch (e) { console.warn('radhus-sprang', e); return null; }
      if (v.sprangObj.grupp && !v.sprangObj.grupp.parent) v.scen.add(v.sprangObj.grupp);
    }
    const S = v.sprangObj, I = v.inneMod;
    const prova = () => {
      if (v.sprang) return null;   // redan isärtaget: programmen finns
      const syns = I && I.grupp.visible;
      S.starta(v.nr);
      return () => { S.stoppa(); if (I) I.grupp.visible = syns; };
    };
    try { const t = prova(); if (t) { kompilera(v); t(); } } catch (e) { console.warn('radhus-sprang', e); }
    await programKlara(v.renderer);
    await laddaUpp(v, texturer(S.grupp || v.scen));
    await varmRitning(v, () => { const t = prova(); if (t) { try { S.satT(.6); } catch (e) { /* */ } } return t; });
    return S;
  })();
  return v.sprangVarm;
}
// planvyns snitt: ett globalt klipplan byter program för alla material
const SNITT = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.25);
const snitt = (p) => { SNITT.constant = GOLV[p] + 1.25; return [SNITT]; };
function varmPlan(v) {
  if (v.planVarm) return v.planVarm;
  v.planVarm = (async () => {
    if (!v.inneMod) await v.inneKlar;
    planKlippMat(v, true, THREE, RD); kompilera(v, v.scen); planKlippMat(v, false, THREE, RD);   // snittlådan: bara den valda enheten klipps
    await programKlara(v.renderer);
    await varmRitning(v, () => {
      const r = v.renderer, I = v.inneMod, cp = r.clippingPlanes, s = I && I.grupp.visible, y = I && I.yttak && I.yttak.visible;
      if (I) { I.grupp.position.x = enhet(v).x0; I.grupp.visible = true; }
      r.clippingPlanes = cp; planKlippMat(v, true, THREE, RD);
      return () => { planKlippMat(v, false, THREE, RD); if (I) { I.grupp.visible = s; if (I.yttak) I.yttak.visible = y; } };
    });
    v.planKlar = true;
  })();
  return v.planVarm;
}
function visaSprang(v) { return v.verktyg && v.verktyg.vaxla('sprang'); }
function stangSprang(v, tyst = false) { return v.verktyg ? v.verktyg.lamna('sprang', tyst) : Promise.resolve(); }
function satSprang(v, mal) { return v.verktyg && v.verktyg.sprangMal(mal); }
function stegSprang() { /* radhus-verktyg.js stegar isär i ram() */ }
function rundtur(v) { return v.verktyg && v.verktyg.vaxla('tur'); }
function stoppaTur(v, tyst = false) { return v.verktyg && v.verktyg.lamna('tur', tyst); }
function natt(v) { return v.verktyg && v.verktyg.vaxla('natt'); }
function renVy(v) { return v.verktyg && v.verktyg.vaxla('ren'); }
function helskarm(v) { return v.verktyg && v.verktyg.vaxla('hel'); }
function verktygPa(v, namn, pa) { const b = v.rot.querySelector(`[data-verktyg="${namn}"]`); if (b) { b.setAttribute('aria-pressed', String(!!pa)); b.classList.toggle('pa', !!pa); } }
function toast(v, text) {
  let t = v.rot.querySelector('.hus3d__toast');
  if (!t) { t = document.createElement('div'); t.className = 'hus3d__toast glas'; t.setAttribute('role', 'status'); v.rot.appendChild(t); }
  t.textContent = text; t.classList.add('syns'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('syns'), 2200);
}

/* ---------- Guiden (guide3d.js från Bygg online, inbyggd här) ---------- */
const PEK = matchMedia('(pointer: coarse)').matches || (matchMedia('(hover: none)').matches && navigator.maxTouchPoints > 0);
const G_IKON = {
  dra: '<svg viewBox="0 0 24 24" aria-hidden="true"><g class="g3d__hand"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10l3.6.6a2 2 0 0 1 1.7 2.3l-.7 4.1A3 3 0 0 1 13.6 19.5H11a3 3 0 0 1-2.4-1.2L6 14.8a1.4 1.4 0 0 1 2-2z"/></g><path class="g3d__spar" d="M3 4.5h4M17 4.5h4M4.5 3 3 4.5 4.5 6M19.5 3 21 4.5 19.5 6"/></svg>',
  nyp: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="g3d__f1" cx="9" cy="15" r="2.2"/><circle class="g3d__f2" cx="15" cy="9" r="2.2"/><path class="g3d__spar" d="M4.5 19.5 7 17M19.5 4.5 17 7M4.5 16.5v3h3M19.5 7.5v-3h-3"/></svg>',
  mus: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="5"/><path class="g3d__hjul" d="M12 7v3"/></svg>',
  tryck: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="g3d__ring" cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6"/></svg>',
  dorr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M4 21h16"/><circle class="g3d__ring" cx="14.5" cy="12.5" r="2.6"/><circle cx="14.5" cy="12.5" r="0.9"/></svg>',
  tangent: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="6" rx="1.4"/><rect x="2.5" y="12" width="6" height="6" rx="1.4"/><rect x="9" y="12" width="6" height="6" rx="1.4"/><rect x="15.5" y="12" width="6" height="6" rx="1.4"/></svg>',
};
const STEG_TID = 2600;
function visaGuide3d(ram, steg, duk) {
  const g = { oppen: true };
  const el = document.createElement('div');
  el.className = 'g3d g3d--ljus'; el.setAttribute('role', 'note');
  el.setAttribute('aria-label', 'Så styr du 3D-vyn: ' + steg.map((x) => x[1]).join(', ') + '.');
  el.style.setProperty('--g3d-tid', (steg.length * STEG_TID) + 'ms');
  el.innerHTML = '<span class="g3d__ikon" aria-hidden="true"></span><span class="g3d__text" aria-hidden="true"></span><span class="g3d__prickar" aria-hidden="true">' + steg.map(() => '<i></i>').join('') + '</span><button type="button" class="g3d__stang" aria-label="Stäng guiden"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><span class="g3d__tid" aria-hidden="true"></span>';
  ram.appendChild(el);
  // aldrig ovanpå huskortet: krockar de flyttas guiden ner under kortet
  const kort = ram.querySelector('.hus3d__info .hi__glas') || ram.querySelector('.hus3d__info'), kc = kort && getComputedStyle(kort.closest('.hus3d__info'));
  if (kort && kort.offsetParent && kc.visibility !== 'hidden' && +kc.opacity > .1) {
    const a = el.getBoundingClientRect(), k = kort.getBoundingClientRect(), r = ram.getBoundingClientRect();
    if (a.left < k.right && a.right > k.left && a.top < k.bottom && a.bottom > k.top) el.style.top = Math.round(k.bottom - r.top + 12) + 'px';
  }
  const ikon = el.querySelector('.g3d__ikon'), text = el.querySelector('.g3d__text'), prickar = [...el.querySelectorAll('.g3d__prickar i')];
  const knapp = el.querySelector('.g3d__stang');
  ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'dblclick'].forEach((t) => knapp.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
  knapp.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); stang(); });
  let n = 0, tid = 0, byt = 0;
  const visa = () => {
    if (!g.oppen) return;
    const [typ, ord] = steg[n];
    el.classList.add('g3d--byt');
    byt = setTimeout(() => {
      if (!g.oppen) return;
      ikon.innerHTML = G_IKON[typ] || G_IKON.dra; text.textContent = ord;
      prickar.forEach((p, i) => p.classList.toggle('pa', i === n));
      el.classList.remove('g3d--byt');
      n++;
      tid = setTimeout(n >= steg.length ? stang : visa, STEG_TID);
    }, n ? 200 : 0);
  };
  visa();
  const tagit = (e) => { if (e && e.target && e.target.closest && e.target.closest('.g3d')) return; stang(); };
  ['pointerdown', 'wheel'].forEach((t) => duk.addEventListener(t, tagit, { passive: true }));
  function stang() {
    if (!g.oppen) return;
    g.oppen = false; clearTimeout(tid); clearTimeout(byt);
    ['pointerdown', 'wheel'].forEach((t) => duk.removeEventListener(t, tagit));
    el.classList.add('g3d--ut');
    setTimeout(() => el.remove(), 380);
  }
  g.stang = stang;
  return g;
}
// Guiden visas bara vid första besöket, aldrig under resan, visningen eller i ?film=-läge, och först när
// besökaren stått still en stund (8 s) utan att röra duken. Den som redan dragit eller zoomat behöver den inte.
const FILMLAGE = /[?&]film=/.test(location.search);
const sett = (n) => { try { return !!localStorage.getItem(n); } catch (e) { return false; } };
const markSett = (n) => { try { localStorage.setItem(n, '1'); } catch (e) { /* */ } };
const upptagen = (v) => !!(v.flygning || v.anim || v.planVy || v.sprang || document.hidden || document.documentElement.classList.contains('ksfilm-pa'));
function planeraGuideUte(v) {
  if (v.guideUte || v.guidePlan || FILMLAGE || sett('kh-guide3d-ute')) return;
  v.guidePlan = true;
  const duk = v.renderer.domElement;
  let senast = performance.now(), timer = 0;
  const rord = () => { markSett('kh-guide3d-ute'); stopp(); };
  const stopp = () => { clearTimeout(timer); v.guidePlan = false; ['pointerdown', 'wheel'].forEach((t) => duk.removeEventListener(t, rord)); };
  ['pointerdown', 'wheel'].forEach((t) => duk.addEventListener(t, rord, { passive: true }));
  const koll = () => {
    if (!v.oppen || v.inne) { stopp(); return; }
    if (upptagen(v)) senast = performance.now();
    if (performance.now() - senast > 8000) { stopp(); markSett('kh-guide3d-ute'); visaGuideUte(v); return; }
    timer = setTimeout(koll, 500);
  };
  timer = setTimeout(koll, 500);
}
function visaGuideUte(v) {
  if (v.guideUte || FILMLAGE || upptagen(v)) return; v.guideUte = true;
  const steg = PEK ? [['dra', 'Dra för att vrida runt husen'], ['nyp', 'Nyp med två fingrar för att zooma'], ['dorr', 'Tryck på Gå in för att kliva in']]
    : [['dra', 'Håll in musknappen och dra för att vrida'], ['mus', 'Scrolla med hjulet för att zooma'], ['dorr', 'Klicka på Gå in för att kliva in']];
  v.guide = visaGuide3d(v.rot, steg, v.renderer.domElement);
}
function visaGuideInne(v) {
  if (v.guideInne || FILMLAGE || document.documentElement.classList.contains('ksfilm-pa') || sett('kh-guide3d-inne')) return; v.guideInne = true; markSett('kh-guide3d-inne');
  if (v.guide) v.guide.stang();
  const steg = PEK ? [['dra', 'Dra för att se dig om'], ['tryck', 'Tryck på golvet för att gå dit'], ['tryck', 'Tryck i kartan för att byta rum']]
    : [['dra', 'Håll in och dra för att se dig om'], ['tryck', 'Klicka på golvet för att gå dit'], ['tangent', 'Gå med W A S D eller pilarna']];
  setTimeout(() => { if (v.inne && !upptagen(v)) v.guide = visaGuide3d(v.rot, steg, v.renderer.domElement); }, 1500);
}
const G3D_CSS = `
.g3d { position: absolute; z-index: 4; top: 16px; left: 50%; display: flex; align-items: center; gap: 12px; max-width: calc(100% - 24px); padding: 8px; border-radius: 999px; overflow: hidden; pointer-events: none; box-sizing: border-box; font: 600 0.875rem/1.2 var(--sans, "Manrope", system-ui, sans-serif); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); translate: -50% 0; opacity: 1; animation: g3d-in 420ms cubic-bezier(0.23, 1, 0.32, 1) 300ms backwards; transition: opacity 360ms ease-out, translate 360ms cubic-bezier(0.23, 1, 0.32, 1), filter 360ms ease-out; }
.g3d--ljus { background: rgba(255, 255, 255, 0.88); color: #2c2721; box-shadow: 0 10px 28px -14px rgba(27, 25, 21, 0.45), inset 0 0 0 1px rgba(255, 255, 255, 0.6); }
.g3d--ut { opacity: 0; translate: -50% -8px; filter: blur(2px); }
.g3d__ikon { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: #8f5424; color: #fff; }
.g3d__ikon svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; overflow: visible; }
.g3d__text { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.g3d__ikon svg, .g3d__text { transition: opacity 200ms ease-out, transform 200ms cubic-bezier(0.23, 1, 0.32, 1), filter 200ms ease-out; }
.g3d--byt .g3d__text, .g3d--byt .g3d__ikon svg { opacity: 0; transform: translateY(3px); filter: blur(1.5px); }
.g3d__prickar { flex: none; display: flex; gap: 4px; }
.g3d__prickar i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: 0.2; transition: opacity 200ms ease, transform 200ms cubic-bezier(0.23, 1, 0.32, 1), background-color 200ms ease; }
.g3d__prickar i.pa { opacity: 1; background: #8f5424; transform: scale(1.2); }
.g3d__stang { position: relative; flex: none; display: grid; place-items: center; width: 32px; height: 32px; margin: -4px -2px -4px 0; padding: 0; border: 0; border-radius: 50%; background: transparent; color: inherit; opacity: 0.6; cursor: pointer; pointer-events: auto; -webkit-tap-highlight-color: transparent; transition: opacity 160ms ease, background-color 160ms ease, transform 160ms cubic-bezier(0.23, 1, 0.32, 1); }
.g3d__stang::before { content: ""; position: absolute; width: 44px; height: 44px; }
.g3d__stang svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.g3d__stang:hover { opacity: 1; background: rgba(44, 39, 33, 0.08); }
.g3d__stang:active { transform: scale(0.92); }
.g3d__tid { position: absolute; left: 22px; right: 22px; bottom: 0; height: 2px; border-radius: 2px; background: #8f5424; opacity: 0.55; transform-origin: left center; animation: g3d-tid var(--g3d-tid, 7800ms) linear 720ms forwards; }
.g3d__hand { animation: g3d-dra 1.6s cubic-bezier(0.77, 0, 0.175, 1) infinite; }
.g3d__f1 { animation: g3d-nyp1 1.6s cubic-bezier(0.77, 0, 0.175, 1) infinite; }
.g3d__f2 { animation: g3d-nyp2 1.6s cubic-bezier(0.77, 0, 0.175, 1) infinite; }
.g3d__hjul { animation: g3d-hjul 1.2s ease-in-out infinite; }
.g3d__ring { transform-box: fill-box; transform-origin: center; animation: g3d-ring 1.3s ease-out infinite; }
@keyframes g3d-in { from { opacity: 0; translate: -50% -8px; filter: blur(2px); } to { opacity: 1; translate: -50% 0; filter: blur(0); } }
@keyframes g3d-tid { to { transform: scaleX(0); } }
@keyframes g3d-dra { 0%, 100% { transform: translateX(-3px); } 50% { transform: translateX(3px); } }
@keyframes g3d-nyp1 { 0%, 100% { transform: translate(1.5px, -1.5px); } 50% { transform: translate(-1.5px, 1.5px); } }
@keyframes g3d-nyp2 { 0%, 100% { transform: translate(-1.5px, 1.5px); } 50% { transform: translate(1.5px, -1.5px); } }
@keyframes g3d-hjul { 0%, 100% { transform: translateY(0); opacity: 1; } 60% { transform: translateY(3px); opacity: 0.35; } }
@keyframes g3d-ring { 0% { transform: scale(0.75); opacity: 0.9; } 100% { transform: scale(1.15); opacity: 0; } }
@media (max-width: 480px) { .g3d { gap: 10px; padding: 6px; font-size: 0.8125rem; } .g3d__ikon { width: 32px; height: 32px; } .g3d__prickar { display: none; } }
@media (prefers-reduced-motion: reduce) { .g3d { animation-name: g3d-in-lugn; } .g3d__hand, .g3d__f1, .g3d__f2, .g3d__hjul, .g3d__ring { animation: none; } .g3d--ut { translate: -50% 0; filter: none; } @keyframes g3d-in-lugn { from { opacity: 0; } to { opacity: 1; } } }`;
function laggInG3dCss() { if (document.getElementById('g3d-stil')) return; const s = document.createElement('style'); s.id = 'g3d-stil'; s.textContent = G3D_CSS; document.head.appendChild(s); }

/* ---------- Ritslingan ---------- */
const vandV = V3(), tmpF = V3();
function starta(v) {
  const tmp = V3();
  let fpsN = 0, forra = 0;
  v.fpsT = 0;
  const storlek = () => {
    // måtten läses här (vid storleksändring), aldrig i bildrutan: ingen tvingad layout per bild
    const w = v.rot.clientWidth || innerWidth, h = v.rot.clientHeight || innerHeight;
    v.W = w; v.H = h;
    if (v.kamM) { const d = dprMal(w, h); if (d !== v.dprBas) { v.dprBas = d; v.renderer.setPixelRatio(d * v.skala); } }
    v.renderer.setSize(w, h, false); v.kamera.aspect = w / h;
    if (!v.anim && !v.flygning) v.kamera.fov = v.inne ? fovInne(v) : v.planVy || v.sprang ? v.kamera.fov : fovUte(v);
    v.kamera.updateProjectionMatrix();
    if ((v.iFramVy === v.nr || v.iFramVy === 'over') && v.oppen && !v.inne && !v.anim && !v.flygning && !v.planVy && !v.sprang) {
      const e = enhet(v), typ = v.iFramVy, [pos, mal] = typ === 'over' ? overVy(v) : framVy(v, (e.x0 + e.x1) / 2);
      if (pos.distanceTo(v.kamera.position) > .5) flyg(v, pos, mal, 900).then(() => { v.iFramVy = typ; });
    }
  };
  storlek(); addEventListener('resize', storlek); v.storlek = storlek;
  // vridning av telefonen: måtten ändras ibland först en stund efter händelsen
  addEventListener('orientationchange', () => { setTimeout(storlek, 120); setTimeout(storlek, 450); });
  const t0 = klocka();
  const ram = (nu) => {
    if (!v.oppen) { v.ramId = 0; return; }
    nu = klocka();
    v.ramId = requestAnimationFrame(ram);
    const dt = Math.min(.05, forra ? (nu - forra) / 1000 : .016); forra = nu;
    if (v.anim) stegAnim(v, dt);
    else {
      if (v.flygning) v.flygning(nu);
      else if (v.glid) {
        // farten från en avbruten åkning klingar av (τ 0,16 s) medan styrningen tar över
        const g = v.glid, k = Math.exp(-dt / .16);
        v.kamera.position.addScaledVector(g.p, dt); v.styr.target.addScaledVector(g.m, dt);
        g.p.multiplyScalar(k); g.m.multiplyScalar(k);
        if (g.p.lengthSq() + g.m.lengthSq() < 1e-4) v.glid = null;
      }
      if (v.tur && v.tur.vila) v.tur.vila(nu);
      // dämpningen per sekund i stället för per ruta: samma glid vid 30 och 60 bilder/s (DEMP_UTE / DEMP_INNE)
      v.styr.dampingFactor = 1 - Math.pow(1 - (v.inne ? .085 : .055), dt * 60);
      v.styr.update();
      if (v.inne) stegGang(v, dt);
    }
    if (v.sprang) stegSprang(v, nu);
    if (v.bygg) stegBygg(v, nu);
    if (v.byggM) stegByggM(v, nu);
    stegBatar(v, nu);
    fokusSena(v, nu);
    stegSol(v);
    kontaktSkuggor(v);
    // reglaget för tiden: fyllningen följer värdet, vem som än satt det (kortets sol, filmen, kvällsknappen)
    if (v.tidInp && v.tidInp.value !== v.tidV) { v.tidV = v.tidInp.value; const I = v.tidInp; I.style.setProperty('--p', ((I.value - I.min) / (I.max - I.min) * 100).toFixed(1) + '%'); }
    if (v.vxv && !v.vxv.styrd) vaxtSteg(v, Math.min(1, (nu - v.vxv.t0) / 1700));
    stegIso(v, dt);
    stegFokus(v, dt);
    // bilden förskjuts (setViewOffset) så att valt hus står bredvid kortet: åt vänster på datorn, uppåt på
    // telefonen (där kortet är ett blad nedtill). Glider; perspektivet ändras inte.
    {
      const kortPa = !!(v.kort && v.kort.syns()) && !v.inne && !v.inneLage && !v.planVy && !v.sprang && !v.tur && v.lage !== 'utsikt';
      const smal = v.W < 760;
      const sx = kortPa && !smal ? (v.lage === 'jamfor' ? .1 : .13) : 0, sy = kortPa && smal ? .2 : 0;
      const S = v.skift || (v.skift = { x: 0, y: 0 }), kk = 1 - Math.exp(-dt / (lugn ? .02 : .38));
      S.x += (sx - S.x) * kk; S.y += (sy - S.y) * kk;
      if (Math.abs(S.x - sx) < 1e-4) S.x = sx; if (Math.abs(S.y - sy) < 1e-4) S.y = sy;
      const kam = v.kamera, ox = S.x * v.W, oy = S.y * v.H;
      if (S.x || S.y) { const w = kam.view; if (!w || !w.enabled || w.offsetX !== ox || w.offsetY !== oy || w.fullWidth !== v.W || w.fullHeight !== v.H) kam.setViewOffset(v.W, v.H, ox, oy, v.W, v.H); }
      else if (kam.view && kam.view.enabled) kam.clearViewOffset();
    }
    // fokus på raden: bakgrunden (kartans hus, skogen, bortre stranden) tonas mot horisontens dis med avståndet,
    // raden, terrasserna, kajen och vattnet nära förblir skarpa. Inne och i planvyn släpper effekten mjukt.
    {
      const mal = (v.inne || v.inneLage || v.planVy) ? 0 : 1;
      v.fokus += (mal - v.fokus) * (1 - Math.exp(-dt / .45));
      const avst = Math.max(20, v.kamera.position.distanceTo(RAD_MITT));
      const f = v.scen.fog, k = Math.max(.001, v.fokus);
      f.near = (Math.max(avst, 560) + 18) / k; f.far = f.near + 900 / k;   // staden behåller färgen till ca 600 m
    }
    // kamerans hastighet (för att bära farten in i nästa åkning); ett hopp (> 4 m på en bild) är ingen fart
    const k = v.kamera;
    if (k.position.distanceToSquared(v.forraP) > 16) v.kfart.set(0, 0, 0);
    else v.kfart.lerp(tmpF.subVectors(k.position, v.forraP).divideScalar(dt), .6);
    if (v.styr.target.distanceToSquared(v.forraM) > 16) v.mfart.set(0, 0, 0);
    else v.mfart.lerp(tmpF.subVectors(v.styr.target, v.forraM).divideScalar(dt), .6);
    v.forraP.copy(k.position); v.forraM.copy(v.styr.target);
    const sek = (nu - t0) / 1000;
    v.vatten.uni.uTid.value = sek;
    // fönster, dörrar och inredningens saker (klick): ett steg per bild; rör sig något ritas skuggan varje bild
    v.rorSak = false;
    utOppet(v);
    if (v.gamlaTradBorta && (v.ritat % 90) === 45) gomGamlaTrad(v);   // nya lager från miljön (sällan, billigt)
    if (v.ute.gangDorr) v.ute.gangDorr(v.inne && !v.planVy ? v.nr : 0, k.position);
    if (v.ute.uppdatera) { try { if (v.ute.uppdatera(dt)) v.rorSak = true; } catch (e) { console.warn(e); v.ute.uppdatera = null; } }
    if (v.inneMod && v.inneMod.uppdatera) {   // också när inne är dolt: då släcks ljuspoolen
       try { if (v.inneMod.uppdatera(dt, k)) v.rorSak = true; } catch (e) { console.warn(e); v.inneMod.uppdatera = null; } }
    if (v.miljo && v.miljo.uppdatera) { try { v.miljo.uppdatera(sek); } catch (e) { console.warn(e); v.miljo.uppdatera = null; } }
    if (v.strand && v.strand.uppdatera) { try { v.strand.uppdatera(sek); } catch (e) { console.warn(e); v.strand.uppdatera = null; } }
    if (v.vaxt && v.vaxt.uppdatera) { try { v.vaxt.uppdatera(sek); } catch (e) { console.warn(e); v.vaxt.uppdatera = null; } }
    // automatisk kvalitet, mildast först: rör sig kameran och tar bilderna över 33 ms i 2 s sänks upplösningen
    // i steg (högst till 70 %) – bara medan något rör sig; står bilden still i 0,3 s ritas den åter i full
    // upplösning (stillbilder och filmning är alltid skarpa). Först om det ändå går under 24 bilder/s två
    // mätningar i rad tonas speglingen till varannan bild, sedan bort (0,7 s).
    if (!v.kamM) { v.kamM = new THREE.Matrix4(); v.dprBas = dprMal(v.W, v.H); v.skala = 1; v.stillT = nu; }
    if (!v.kamM.equals(k.matrixWorld)) { v.kamM.copy(k.matrixWorld); v.stillT = nu; }
    const still = nu - v.stillT > 300, filmas = typeof window.__hus3dKlocka === 'number';
    const satSkala = (x) => { if (x === v.skala) return; v.skala = x; v.renderer.setPixelRatio(v.dprBas * x); };
    if ((still || filmas) && v.skala < 1) satSkala(1);
    if (!v.fpsT) { v.fpsT = nu; fpsN = 0; }
    fpsN++;
    if (nu - v.fpsT > 2000) {
      const fps = fpsN * 1000 / (nu - v.fpsT);
      // inte medan något laddas, kompileras eller åker (då mäts inte ritningen utan uppstarten)
      if (!document.hidden && !filmas && !v.skannar && !v.flygning && !v.anim && v.ritat > 240) {
        if (fps < 30 && !still && v.skala > .7) satSkala(Math.max(.7, Math.round((v.skala - .15) * 100) / 100));
        else if (fps > 50 && !still && v.skala < 1) satSkala(Math.min(1, v.skala + .15));
        if (fps < 24 && v.kvalitet > 0 && (still || v.skala <= .7)) { v.trog = (v.trog || 0) + 1; if (v.trog >= 2) { v.kvalitet--; v.trog = 0; } } else v.trog = 0;
        // och tillbaka när det går lätt igen (tre mätningar i rad över 40 bilder/s)
        if (v.kvalitet < 2 && fps > 40) { v.latt = (v.latt || 0) + 1; if (v.latt >= 3) { v.kvalitet++; v.latt = 0; } } else v.latt = 0;
      }
      fpsN = 0; v.fpsT = nu;
    }
    if (v.ritat % 120 === 60) spegelUrval(v);
    v.spegelK += ((v.kvalitet > 0 ? 1 : 0) - v.spegelK) * (1 - Math.exp(-dt / .25));
    if (v.kvalitet === 0 && v.spegelK < .01) v.spegelK = 0;
    k.updateMatrixWorld();
    if (v.verktyg) v.verktyg.ram(nu, dt);
    // golvringen: glider efter pekaren, pulserar ut vid klick
    const R = v.ring, rd = R.userData;
    if (R.visible) {
      R.position.lerp(rd.mal, 1 - Math.exp(-dt / .06));
      if (rd.puls > 0) { rd.puls = Math.max(0, rd.puls - dt / .45); const s = 1 + .3 * (1 - rd.puls); R.scale.set(s, 1, s); rd.ring.material.opacity = .9 * rd.puls; rd.sken.material.opacity = .16 * rd.puls; if (!rd.puls) R.visible = false; }
    }
    // förvärmningar som väntar (görs före den riktiga ritningen, som ritar över dem)
    if (v.foreKo && v.foreKo.length) v.foreKo.shift()();
    // skuggkartan (4096² med mjuka kanter, över en miljon trianglar) ritas bara om när något ändrats: ljuset,
    // skuggrutan (stegSol), uppbyggnaden och sprängvyn sätter needsUpdate själva; dörrar och gående var tredje
    // bild; annars aldrig (solen, skuggrutan och huset sätter den själva). Förr var åttonde bild.
    if ((v.sprang && v.sprang.t0 !== undefined) || (v.anim && v.anim.typ !== 'glid') || (v.rorSak && v.ritat % 3 === 0)) v.renderer.shadowMap.needsUpdate = true;
    if (v.fyll) v.fyll.intensity = v.inneLage ? 0 : v.fyllI;
    ljusInne(v, dt);
    // inne på en våning: våningen två steg bort (plan 2 från entréplan och tvärtom) syns inte genom bjälklagen
    // – 30 k trianglar och 10–50 anrop mindre; trappan visar bara närmaste våning
    {
      const I = v.inneMod, pa = !!(I && I.vaningar && v.inne && !v.planVy && !(v.film && v.film.spelar()) && (!v.anim || v.anim.typ === 'glid'));
      const trp = pa && k.position.z > 6 && k.position.z < 8.35 && k.position.x - enhet(v).x0 < 2.75;   // i trappan syns alla tre
      if (pa) { I.vaningar.forEach((vn, i) => { const s = trp || Math.abs(i - v.plan) <= 1; if (vn.grupp.visible !== s) vn.grupp.visible = s; }); v.vanDold = true; }
      else if (v.vanDold) { v.vanDold = false; if (I && I.vaningar && !v.planVy) I.vaningar.forEach((vn) => { vn.grupp.visible = true; }); }
    }
    // inne i husets havshalva syns inte gatan: bilarna (21 anrop) ritas inte där
    if (v.ute && v.ute.grupp) {
      if (!v.bilar || (!v.bilar.length && !v.bilarDolda && v.ritat % 240 === 0)) { v.bilar = []; v.ute.grupp.traverse((o) => { if (/^volvo/.test(o.name) && o.parent && !/^volvo/.test(o.parent.name)) v.bilar.push(o); }); }
      const d = !!(v.inneLage && v.kamera.position.z > RD.D * .5);
      if (d !== !!v.bilarDolda) { v.bilarDolda = d; v.bilar.forEach((o) => { if (d) { o.userData.__bilSyns = o.visible; o.visible = false; } else if (o.userData.__bilSyns !== undefined) { o.visible = o.userData.__bilSyns; } }); }
    }
    // inne: stadens småsaker (bilar, fönsterglas, planteringar, gräs – spegelurvalets lager 2 utanför raden) syns
    // knappt genom fönstren och ritas inte; ute tillbaka
    if (!!v.inneLage !== !!v.smaDolda) {
      v.smaDolda = !!v.inneLage;
      const ute = v.ute && v.ute.grupp;
      v.scen.traverse((o) => { if (o.userData.__spg !== 1 || o.layers.mask === 0 && !o.userData.__inneDold) return; let rad = false; for (let x = o.parent; x; x = x.parent) if (x === ute) { rad = true; break; } if (rad) return;
        if (v.smaDolda && o.layers.mask === 4) { o.layers.mask = 0; o.userData.__inneDold = true; } else if (!v.smaDolda && o.userData.__inneDold) { o.layers.mask = 4; o.userData.__inneDold = false; } });
    }
    // spegeln: inte inne och inte när huset står ensamt (vattnet är då gömt)
    // stilla kamera (en halv sekund utan rörelse): spegelbilden ändras bara av båtarnas gung och träden, så den
    // ritas var tredje bild (samma projektion – inget hack i vattnet); i rörelse varje bild
    const spStill = v.stillT !== undefined && nu - v.stillT > 500 && !v.spegelNu && typeof window.__hus3dKlocka !== 'number';
    v.spegelNu = false;
    if (v.urval) v.urval.ram();   // vad duken, skuggan och spegeln ska rita (hus3d-urval.js)
    if (!v.inneLage && !(v.iso && v.iso.k >= 1) && !(v.iso && v.iso.doljPa) && !(v.kvalitet === 1 && (v.ritat & 1)) && !(spStill && v.ritat % 3)) v.vatten.spegla(k, v.spegelK);
    v.renderer.render(v.scen, k);
    v.ritat++;
    // inredningens dörrar ändrar gånghindren: minikartan ritas om och en pågående gång planeras om
    if (NAV && NAV.version !== v.navVer) {
      v.navVer = NAV.version;
      v.karta.ogiltig();
      const A = v.anim;
      if (A && A.typ === 'glid' && A.mal && v.inne) {
        const m = A.mal;
        glid(v, m.plan, m.mal, m.malBlick, m.opt).then((ok) => {
          if (ok !== false || v.anim !== A) return;
          // vägen är stängd: stanna mjukt där man står
          v.anim = null; v.rot.classList.remove('gar'); v.styr.enabled = true; A.klar(false);
        });
      }
    }
    if (v.inne) v.karta.uppdatera();
    const W = v.W, H = v.H;
    // etiketterna (planen, sprängvyn) följer sina punkter; bara transform, klassen ändras bara vid byte
    if (v.etiketter) {
      const st = v.sprang ? v.sprang.t : 1, E = v.etiketter;
      // 1. var lapparna vill vara (punkten på skärmen), 2. de knuffas isär så att inga två överlappar och ingen går
      // utanför bilden (knapparna räknas också), 3. de glider mjukt dit (inget hack när de flyttas)
      for (const et of E) {
        tmp.copy(et.p).project(k);
        const vand = !et.n || vandV.copy(k.position).sub(et.p).dot(et.n) > 0;
        et.vill = tmp.z < 1 && vand && st >= (et.fran || 0) - 1e-3 && !(et.steg && W < 760 && st > .74 && et.steg !== 'vaningar');   // smal skärm: helt isär visas bara våningarnas namn
        et.mx = et.ax = (tmp.x * .5 + .5) * W; et.my = et.ay = (-tmp.y * .5 + .5) * H;
        if (!et.w) { et.w = et.el.offsetWidth || 90; et.h = et.el.offsetHeight || 26; }
        if (et.led === undefined) et.led = et.el.classList.contains('hus3d__lapp--sprang');
      }
      const S = E.filter((et) => et.vill);
      // sprängvyns lappar står en bit ut från sin punkt (bort från husets mitt) med en tunn linje tillbaka
      const LS = S.filter((et) => et.led);
      if (LS.length) {
        const cx = LS.reduce((a, et) => a + et.ax, 0) / LS.length, ut = W < 760 ? 30 : 46;
        // smal skärm: alla lappar i en spalt till vänster (stapeln står till höger om den), aldrig över huset
        if (W < 760) {
          // smal skärm: taket får sin lapp strax ovanför huset, väggar och fönster strax under det, och våningarna
          // var sin lapp till vänster, i luften ovanför våningens framkant
          const e = enhet(v), pY = (x, y, z) => (-LEDP.set(x, y, z).project(k).y * .5 + .5) * H, takE = LS.find((q) => q.steg === 'tak');
          const under = Math.max(pY(e.x0, 0, RD.D + 3), pY(e.x1, 0, RD.D + 3)) + 26, over = takE ? Math.min(...[e.x0, e.x1].map((x) => pY(x, takE.p.y + .5, RD.Z3A - .4))) - 20 : 0;
          for (const et of LS) {
            et.sida = -1; et.vert = true;
            if (et.steg === 'tak') { et.mx = et.ax; et.my = over; }
            else if (et.steg === 'fonster') { et.mx = 10 + et.w / 2; et.my = under; }
            else if (et.steg === 'fasad') { et.mx = et.ax + 40; et.my = under; }
            else if (et.n && Math.abs(et.p.z - (RD.D - 2.4)) < .1 || /vägg/.test(et.el.textContent)) { et.mx = W; et.my = under; }
            else { et.vert = false; et.mx = 10 + et.w / 2; et.my = /terrass/.test(et.el.textContent) ? pY(et.p.x, et.p.y - 1.3, RD.D) + 18 : pY(et.p.x, et.p.y + 1.75, et.p.z) - 20; }
          }
        }
        else {
          // lapparna står utanför husets kontur i höjd med sin punkt, aldrig över det
          const e = enhet(v);
          for (const et of LS) {
            const sx = et.ax >= cx ? 1 : -1, y = et.p.y, lag = y < 3; let kant = sx > 0 ? -1e9 : 1e9;
            for (const x of [e.x0, e.x1]) for (const z of [-.6, RD.D + (lag ? 3.4 : 2.2)]) for (const dy of [-1.4, 1.2]) { LEDP.set(x, y + dy, z).project(k); const px = (LEDP.x * .5 + .5) * W; kant = sx > 0 ? Math.max(kant, px) : Math.min(kant, px); }
            et.sida = sx; et.mx = (sx > 0 ? Math.max(kant, et.ax) : Math.min(kant, et.ax)) + sx * (18 + et.w / 2); et.my = et.ay - 14;
          }
        }
      }
      // sprängvyns lappar håller sig fria från verktygsraden, kortet uppe till vänster och panelen nedtill;
      // gränserna gäller i varje varv, så att knuffen aldrig trycker in en lapp under panelen igen
      let hg = W - 8, ng = H - 8, vg = 8, tg = 8;
      if (LS.length) {
        const nu = performance.now();
        if (!v.ledKant || nu - v.ledKant.t > 400) {
          const rr = v.rot.getBoundingClientRect(), vr = v.rot.querySelector('.hus3d__verktyg'), pn = v.rot.querySelector('.hus3d__sprang'), kt = v.rot.querySelector('.hus3d__info');
          const rv = vr && vr.getBoundingClientRect(), rp = pn && !pn.hidden ? pn.getBoundingClientRect() : null, rk0 = kt && kt.offsetWidth ? kt.getBoundingClientRect() : null, rk = rk0 && rk0.bottom - rr.top < H * .4 ? rk0 : W < 760 ? (v.rot.querySelector('.hus3d__topp') || v.rot).getBoundingClientRect() : null;   // bara kortet uppe (mobilens nedre ark räknas inte)
          v.ledKant = { t: nu, h: rv && rv.width ? rv.left - rr.left - 10 : W - 8, n: rp && rp.height ? rp.top - rr.top - 10 : H - 8, k: rk ? rk.bottom - rr.top + 8 : 8, kh: rk ? rk.right - rr.left + 8 : 0 };
        }
        hg = v.ledKant.h; ng = v.ledKant.n; tg = v.ledKant.k;
      }
      const kortH = (v.ledKant && v.ledKant.kh) || 0;
      const klamra = (et) => {
        const hk = et.led ? hg : W - 8, nk = et.led ? ng : H - 8, tk = et.led && et.mx - et.w / 2 < kortH ? tg : 8;
        et.mx = Math.min(hk - et.w / 2, Math.max(et.w / 2 + vg, et.mx)); et.my = Math.min(nk - et.h / 2, Math.max(et.h / 2 + tk, et.my));
      };
      for (let varv = 0; varv < 14; varv++) {
        S.forEach(klamra);
        let krock = false;
        for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
          const a = S[i], b = S[j], ox = (a.w + b.w) / 2 + 6 - Math.abs(a.mx - b.mx), oy = (a.h + b.h) / 2 + 5 - Math.abs(a.my - b.my);
          if (ox <= 0 || oy <= 0) continue;
          krock = true;
          if (oy < ox) { const d = (oy / 2 + .5) * (a.my < b.my ? -1 : 1); a.my += d; b.my -= d; }
          else { const d = (ox / 2 + .5) * (a.mx < b.mx ? -1 : 1); a.mx += d; b.mx -= d; }
        }
        if (!krock) break;
      }
      const kk = 1 - Math.exp(-dt / .12);
      for (const et of E) {
        klamra(et);
        if (et.sx === undefined || !et.syns) { et.sx = et.mx; et.sy = et.my; } else { et.sx += (et.mx - et.sx) * kk; et.sy += (et.my - et.sy) * kk; }
        if (et.vill) et.el.style.transform = `translate3d(${et.sx.toFixed(1)}px, ${et.sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        if (et.syns !== et.vill) { et.syns = et.vill; et.el.classList.toggle('dold', !et.vill); }
      }
      ledLinjer(v, E);
    }
    // kortet och husens nålar i översikten (hus3d-kort.js) följer kameran
    if (v.kort) v.kort.ram(k, W, H, dt);
  };
  v.ram = ram;
}

// sprängvyn: en mjuk kontaktskugga under varje lyft våning, på golvet under (följer fjädern; tätast nära)
const LEDP = new THREE.Vector3();
function kontaktSkuggor(v) {
  const S = v.sprangObj, pa = !!(v.sprang && S && S.lyft);
  if (!pa && !v.kontakt) return;
  if (!v.kontakt) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.filter = 'blur(14px)'; x.fillStyle = '#fff'; x.fillRect(26, 26, 76, 76);
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    v.kontakt = [1, 2].map(() => {
      const m = new THREE.MeshBasicMaterial({ color: 0x0b1a24, transparent: true, opacity: 0, alphaMap: tex, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const me = new THREE.Mesh(geo, m); me.visible = false; me.renderOrder = 1; me.name = 'kontaktskugga'; v.scen.add(me); return me;
    });
  }
  const t = pa ? (v.sprang.t || 0) : 0, e = enhet(v);
  v.kontakt.forEach((me, k) => {
    const i = k + 1;
    if (!pa) { me.visible = false; return; }
    const ner = S.lyft(i - 1, t), gap = S.lyft(i, t) - ner;
    const styrka = gap < .03 ? 0 : Math.min(1, gap / .6) * (.34 * (1 - Math.min(1, gap / 9)) + .1);
    me.visible = styrka > .005;
    if (!me.visible) return;
    const s = 1.55 + gap * .035;   // texturens kant är mjuk: planet något större än golvet, växer med avståndet
    me.scale.set((RD.B - .2) * s, 1, (RD.D - .2) * s);
    me.position.set((e.x0 + e.x1) / 2, RD.PLAN[i - 1].golv + ner + .025, RD.D / 2);
    me.material.opacity = styrka;
  });
}
// linjerna från sprängvyns lappar till sina skikt (en svg över duken; bara attribut ändras varje bild)
function ledLinjer(v, E) {
  let svg = v.ledSvg;
  if (!svg) {
    const lag = v.rot.querySelector('.hus3d__etiketter'); if (!lag) return;
    svg = v.ledSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'hus3d__ledare'); svg.setAttribute('aria-hidden', 'true');
    lag.prepend(svg);
  } else if (!svg.isConnected) { svg.textContent = ''; const lag = v.rot.querySelector('.hus3d__etiketter'); if (lag) lag.prepend(svg); }   // (lapparna byts för varje hus)
  for (const et of E) {
    if (!et.led) continue;
    if (!et.linje) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.innerHTML = '<path/><circle r="2.6"/>'; svg.appendChild(g);
      et.linje = g; et.linjeP = g.firstChild; et.linjeC = g.lastChild;
    }
    const pa = !!et.syns && !!v.sprang;
    if (pa !== et.linjePa) { et.linjePa = pa; et.linje.classList.toggle('syns', pa); }
    if (!pa) continue;
    // till lappens närmaste kant (mot punkten), med en liten knyck i lappens höjd
    if (et.vert && v.W < 760) {   // lappen rakt ovanför eller under huset
      const y = et.sy + (et.ay > et.sy ? 1 : -1) * et.h / 2, x = Math.min(et.sx + et.w / 2 - 14, Math.max(et.sx - et.w / 2 + 14, et.ax));
      et.linjeP.setAttribute('d', `M${et.ax.toFixed(1)} ${et.ay.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`);
      et.linjeC.setAttribute('cx', et.ax.toFixed(1)); et.linjeC.setAttribute('cy', et.ay.toFixed(1)); continue;
    }
    const ex = et.sx - (et.sida || 1) * et.w / 2, ey = et.sy, kx = ex - (et.sida || 1) * 10;
    et.linjeP.setAttribute('d', `M${et.ax.toFixed(1)} ${et.ay.toFixed(1)}L${kx.toFixed(1)} ${ey.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
    et.linjeC.setAttribute('cx', et.ax.toFixed(1)); et.linjeC.setAttribute('cy', et.ay.toFixed(1));
  }
}

/* ---------- Öppna och stänga ---------- */
// Visaren byggs i förväg (osynlig) så snart sidan är ledig efter laddningen: raden ute först, sedan
// miljön, inne, sprängvyn och planvyns snitt (byggResten). Handen från kartan väntar därför aldrig.
let rotEl = null;
// Stäng, Esc och webbläsarens bakåt fungerar alltid, också medan visaren laddar ("Bygger upp …"): öppnandet
// har ett nummer, och avbryts det slutar oppnaHus3d tyst vid nästa väntan. Visaren lägger en rad i historiken
// när den öppnas, så att bakåt stänger den i stället för att lämna sidan.
let oppnaNr = 0, laddar = null, egenBack = false;
function avbrytOppna() {
  if (!laddar) return false;
  const L = laddar; laddar = null; oppnaNr++;
  clearTimeout(L.vT); clearInterval(L.vI);
  const rot = rotEl;
  rot.classList.remove('oppen', 'klar', 'vantar', 'fran', 'frankarta');
  document.documentElement.classList.remove('hus3d-oppen');
  if (vy) vy.bradska = false;
  dispatchEvent(new Event('hus3d:stang'));
  setTimeout(() => { if (!laddar && !(vy && vy.oppen)) rot.hidden = true; }, 520);
  if (L.fokus && L.fokus.focus) L.fokus.focus({ preventScroll: true });
  lamnaHistorik();
  return true;
}
function lamnaHistorik() { if (history.state && history.state.hus3d) { egenBack = true; history.back(); } }
function forbered() {
  if (bygger) return bygger;
  laggInG3dCss();
  rotEl = byggUi(); rotEl.classList.add('vilar');
  rotEl.querySelector('.hus3d__stang').addEventListener('click', () => { avbrytOppna(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && laddar) { e.preventDefault(); avbrytOppna(); } });
  addEventListener('popstate', () => {
    if (history.state && history.state.hus3d) return;
    if (egenBack) { egenBack = false; return; }
    if (laddar) avbrytOppna();
    else if (vy && vy.oppen) { if (vy.film && vy.film.spelar()) vy.film.stopp(); stang(vy, true); }
  });
  bygger = (async () => {
    const rot = rotEl;
    const v = await bygg(rot);
    v.via = 'terrass'; v.plan = 0; v.lage = 'rad';
    v.bradska = brad && !v.oppen;
    v.gang = { tangent: new Set(), vx: 0, vz: 0, vrid: 0, hjul: 0, snabb: false };
    v.ring = byggRing(v);
    v.karta = byggKarta(v);
    v.verktyg = skapaVerktyg({ v, THREE, RD, lugn, GOLV, OGA, VAGG, VY_PLAN, enhet, framVy, fovUte, fovInne, flyg, satKamera, bana, takt, rutt, riktMellan, lokal,
      gaIn, gaUt, bliInne, bliUte, visaInne, doljInne, styrInne, satPlanKnappar, byggRumKnappar, planTillRum, varmPlan, varmSprang, snitt, satTid, toast });
    // fokusets tillsats i radens material: före den första kompileringen, så att inget program byts sedan
    v.ute.grupp.traverse((o) => { if (o.material) [].concat(o.material).forEach(fokusMaterial); });
    v.kort = skapaKort({ v, THREE, RD, PRIS, STATUS, lugn, kr, enhet, tillHus, bladdra, gaIn, visaPlan: (x) => visaPlan(x), satTid, toast, stang: (x) => stang(x), fovUte });
    v.film = skapaFilm({ v, THREE, RD, lugn, OGA, rutt, bana, takt, lokal, riktMellan, satKamera, satDorr, dorrInfo, visaInne, doljInne, styrInne, flyger, dippa,
      spela, inUtSin, fovUte, fovInne, kr, PRIS, tillHus, visaHusInfo, stang: (x) => stang(x), oppna: (n) => oppnaHus3d(n, {}) });
    kopplaUi(v);
    satTid(v, 16);
    starta(v);
    // raden ute: alla program (duken och spegeln) länkas parallellt, texturerna laddas upp, sedan en dold
    // ritning för skuggkartan, spegelmålet och det som inte går att kompilera i förväg
    tid('forberett');
    await kompileraStegvis(v, v.scen);
    tid('kompilerat');
    await programKlara(v.renderer);
    tid('programKlara');
    await laddaUpp(v, texturer(v.scen));
    tid('uppladdat');
    await varmDelvis(v);
    tid('varmDelvis');
    vy = v;
    vakta(v);
    byggResten(v).catch((e) => console.warn('hus3d', e));
    return v;
  })();
  return bygger;
}
// Klicket i kartan: bygget går före allt annat (ingen väntan på lugna stunder) medan kartan flyger ner
function brattom() {
  brad = true; forbered();
  bygger.then((v) => { if (!v.oppen) v.bradska = true; });
  return bygger;
}

// hur långt bygget har kommit (för väntan, om man klickar innan det hunnit klart)
function framsteg(v) {
  if (!v) return .08;
  const s = [true, !!v.byggKlar, !!v.miljo, !!(v.vaxtRedo || v.vaxtFel), !!v.strand, !!v.byggMatM, !!v.portKlar];
  return s.filter(Boolean).length / s.length;
}
// det resan bygger upp ska finnas när den börjar: uppbyggnadens program och växterna (de växer fram under
// resan). Högst maxMs – det som inte hunnit dyker upp mjukt när det är klart.
function karnaKlar(v) { return !!v.byggKlar && !!v.portKlar; }
window.__hus3dRedo = () => ({ redo: !!(vy && karnaKlar(vy)), framsteg: framsteg(vy || null) });
async function vantaKarna(v, maxMs) {
  const t0 = performance.now();
  while (!karnaKlar(v) && performance.now() - t0 < maxMs) await new Promise((r) => setTimeout(r, 60));
}

// Resan från kartan: EN bana från kartans kamera (dess läge och fart just nu) till översikten över raden.
// Under resan byggs platsen upp: grunden finns (kajen, däcken, gatan – som kartans fotavtryck), sedan reser
// sig husen från hus 1 till hus 9, sedan växer träden fram från raden och utåt, och sist tänds raden.
// Saknas något saktar resan in (flygBage regi) i stället för att stanna.
async function resa(v, nr) {
  // raden, omgivningen och växterna står färdiga från första bilden (ingen uppbyggnad vid ankomsten): kartans
  // sista bild och visarens första är samma plats – en enda sammanhängande svep
  v.nr = nr; v.lage = 'rad'; v.jamfor = 0; v.radLjus = true; v.hovNr = 0;
  visaHusInfo(v);
  const [pos, mal] = overVy(v);
  flyger(v, true); v.iFramVy = false;
  klarByggt(v);
  v.resaPagar = true;
  const id = v.husId = (v.husId || 0) + 1;
  // svingen: banans mitt läggs åt sidan, så att kameran svänger in mot raden i stället för att glida rakt
  const d = pos.clone().sub(v.kamera.position); d.y = 0;
  const sving = V3(d.z, 0, -d.x).normalize().multiplyScalar(Math.min(14, d.length() * .16)).setY(-Math.min(6, d.length() * .05));
  await flygBage(v, pos, mal, lugn ? 1 : 3400, { sving, regi: (t) => {
    // porten är inte öppen (långsam dator, maxtiden nådd): resan saktar in före omgivningens del
    return !v.portKlar && t > .3 && t < .5;
  } });
  v.resaPagar = false;
  if (v.bygg && v.bygg.styrd) v.bygg.k = 1;
  if (v.byggM && v.byggM.styrd) v.byggM.k = 1;
  if (v.vxv && v.vxv.styrd) vaxtSteg(v, 1);
  v.radLjus = true;
  if (id !== v.husId) return;
  if (!v.anim) flyger(v, false);
  if (!v.flygning && !v.anim && !v.inne) v.iFramVy = 'over';
}

// Från kartan: fran = { pos, mal, fov, fart?, malFart? } i radens system (samma som här). Kameran börjar där
// kartans kamera är JUST NU (window.__kartaKamera: kartan svävar vidare i sin fart tills visaren täcker den),
// med samma fart. Visarens duk tonas in över kartan som fortfarande rör sig (ingen frusen bild, ingen oskärpa),
// och först när duken täcker kartan vilar kartan (händelsen hus3d:tackt).
// Utan fran (kortets knappar): visaren tonas in över sidan.
export async function oppnaHus3d(nr = 1, { inne = false, via, fran = null, fokus = false } = {}) {
  const harFran = !!(fran && Array.isArray(fran.pos) && Array.isArray(fran.mal));
  brattom();
  const rot = rotEl;
  rot.hidden = false; rot.classList.remove('vilar', 'stanger');
  rot.classList.add('fran'); if (!(vy && vy.oppen)) rot.classList.remove('klar');
  rot.classList.toggle('frankarta', harFran);   // från kartan: kartan syns (och svävar) bakom väntan, ingen mörk ruta
  document.documentElement.classList.add('hus3d-oppen');
  requestAnimationFrame(() => rot.classList.add('oppen'));
  // väntan (bara om man klickat innan bygget hunnit): en liten glasruta med hur långt det kommit
  const vEl = rot.querySelector('.hus3d__vantar'), vBar = vEl && vEl.querySelector('i');
  const vT = setTimeout(() => rot.classList.add('vantar'), 6000);   // rutan bara om det dröjer (kartan svävar vidare under tiden)
  const vI = setInterval(() => { if (vBar) vBar.style.transform = `scaleX(${framsteg(vy || null).toFixed(3)})`; }, 120);
  const mitt = ++oppnaNr;
  if (!(vy && vy.oppen)) laddar = { vT, vI, fokus: document.activeElement };
  if (!(history.state && history.state.hus3d)) { try { history.pushState({ ...(history.state || {}), hus3d: 1 }, ''); } catch (e) { /* */ } }
  const v = await bygger;
  if (mitt !== oppnaNr) return null;
  v.stangId = (v.stangId || 0) + 1;   // ett pågående stängande avbryts
  const varOppen = v.oppen;
  // ingenting visas förrän porten är öppen (raden, miljön, växterna och stranden i sin slutliga form)
  if (!varOppen) { v.bradska = true; await vantaKarna(v, 120000); }
  if (mitt !== oppnaNr) return null;
  laddar = null;
  clearTimeout(vT); clearInterval(vI); rot.classList.remove('vantar');
  v.bradska = !!v.gaInVantar;   // resten (inne, isär, planen) på lugna stunder igen: ingen tung uppgift mitt i resan
  v.oppen = true; v.fokusFore = varOppen ? v.fokusFore : document.activeElement;
  if (!varOppen) v.vatten.film.spela();
  v.storlek();
  v.fran = null; v.fpsT = 0;
  if (harFran) {
    const L = (window.__kartaKamera && window.__kartaKamera()) || fran;
    v.fran = { pos: V3(...L.pos), mal: V3(...L.mal), fov: +L.fov || fovUte(v) };
    if (v.sprang) await stangSprang(v, true);
    if (v.planVy) lamnaPlan(v, true);
    if (v.inne || v.anim) await gaUt(v, true);
    v.flygning = null; v.glid = null;
    v.kamera.position.copy(v.fran.pos); v.styr.target.copy(v.fran.mal); v.kamera.fov = v.fran.fov; v.kamera.updateProjectionMatrix();
    v.kamera.lookAt(v.fran.mal); v.harFlugit = true;
    // kartans hastighet bärs in (m/s i radens system); utan den började kartans kamera i vila
    v.kfart.set(...(Array.isArray(L.fart) ? L.fart : [0, 0, 0]));
    v.mfart.set(...(Array.isArray(L.malFart) ? L.malFart : [0, 0, 0]));
    v.forraP.copy(v.kamera.position); v.forraM.copy(v.styr.target);
    // samma klockslag (sol, himmel, exponering) som kartans sista bild
    if (typeof L.tid === 'number' && v.tidInp && Math.abs(L.tid * 60 - v.tidInp.value) > 2) { v.tidInp.value = Math.round(L.tid * 60); v.tidInp.dispatchEvent(new Event('input')); }
  }
  const forsta = !v.harFlugit; v.harFlugit = true;
  if (forsta) { v.kamera.position.set(MITT_X + 70, 55, RD.D + 120); v.styr.target.set(MITT_X, 2, RD.D); v.kfart.set(0, 0, 0); v.mfart.set(0, 0, 0); v.forraP.copy(v.kamera.position); v.forraM.copy(v.styr.target); }
  // åkningen startar nu, i samma bild som den första ritningen (ingen stillastående bild emellan)
  // landningen: översikten över hela raden i ljus; ett hus väljs sedan (knapparna, nålarna, pilarna)
  let res;
  if (harFran) res = resa(v, nr);
  else {
    if (!varOppen) { v.jamfor = 0; v.radLjus = true; }
    res = tillHus(v, nr, { forsta, over: true });
    if (forsta) { startaByggM(v, false, 2400); if (vaxtStart(v, false)) v.vxv.t0 += 1900; }
  }
  if (!v.ramId) v.ramId = requestAnimationFrame(v.ram);
  // duken tonas in först när en bild verkligen är ritad – aldrig en svart eller tom bild
  const r0 = v.ritat;
  await new Promise((r) => { const f = () => (v.ritat > r0 || !v.oppen ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  rot.classList.add('oppen', 'klar');
  // när duken täcker kartan: kartan vilar, och tillbakavägen tar kartans sista bild (där den faktiskt står)
  setTimeout(() => {
    if (!v.oppen) return;
    dispatchEvent(new Event('hus3d:tackt'));
    const L = harFran && window.__kartaKamera && window.__kartaKamera();
    if (L && v.fran) v.fran = { pos: V3(...L.pos), mal: V3(...L.mal), fov: +L.fov || v.fran.fov };
  }, lugn ? 0 : 460);
  v.rot.querySelector('.hus3d__stang').focus({ preventScroll: true });
  await res;
  if (inne) await gaIn(v, via || v.via);
  else {
    if (fokus && v.oppen && v.lage === 'rad') { await new Promise((r) => setTimeout(r, lugn ? 0 : 380)); if (v.oppen && v.lage === 'rad' && !v.anim) tillHus(v, nr); }
    planeraGuideUte(v);
  }
  return v;
}

function stang(v, franBakat = false) {
  if (avbrytOppna()) return;
  if (v.film && v.film.spelar()) { v.film.stopp(); return; }
  stoppaTur(v);
  if (!v.oppen || v.rot.classList.contains('stanger')) return;
  if (!franBakat) lamnaHistorik();
  if (document.fullscreenElement) document.exitFullscreen?.();
  if (v.guide) v.guide.stang();
  const id = v.stangId = (v.stangId || 0) + 1;
  const F = v.fran; v.fran = null;
  const sidan = () => {
    document.documentElement.classList.remove('hus3d-oppen');
    dispatchEvent(new Event('hus3d:stang'));
    if (v.fokusFore && v.fokusFore.focus) v.fokusFore.focus({ preventScroll: true });
  };
  const klart = (efterTona) => {
    if (id !== v.stangId) return;
    v.rot.classList.remove('oppen');
    if (!efterTona) sidan();
    // visaren tonas bort (0,5 s) och ritar under tiden; sedan vilar den dold
    setTimeout(() => {
      if (id !== v.stangId) return;
      v.oppen = false; v.vatten.film.pausa();
      v.rot.hidden = true; v.rot.classList.remove('stanger', 'klar'); v.ramId && cancelAnimationFrame(v.ramId); v.ramId = 0;
      while (v.foreKo && v.foreKo.length) v.foreKo.shift()();   // väntande förvärmningar görs nu, dolt
      if (efterTona) sidan();
    }, 520);
  };
  // tillbaka till kartan: kameran stiger till kartans bild och stannar där; visaren tonas bort över
  // kartans sista bild (samma vy), och först därefter flyger kartan vidare – ingen dubbelbild
  if (F && !lugn) {
    v.rot.classList.add('stanger');
    (async () => {
      if (v.sprang) await stangSprang(v, true);
      if (v.planVy) lamnaPlan(v, true);
      if (v.inne || v.anim) await gaUt(v, true);
      if (id !== v.stangId) return;
      await flyg(v, F.pos, F.mal, 1300, 0, { fov: F.fov, takt: 'in' });
      klart(true);
    })();
    return;
  }
  klart(false);
}

/* ---------- Klickbara saker: fönster och dörrar (radhus-ute), inredningen (radhus-inne) ----------
   En gemensam plockning: källorna ger var sin träff, den närmaste vinner. Ny källa = en rad i PLOCK.
   Hovring: pekare och en svag ljus ruta (Bygg onlines toning) – inga allokeringar per rörelse. */
const plockTraffar = [], HL_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .16, depthWrite: false, toneMapped: false });
const PLOCK = [
  // radhus-inne: egen peka() (bara synliga våningar, inte genom väggar), bara inne
  (v, ray) => { const I = v.inneMod; if (!v.inne || !I || !I.peka) return null; const e = I.peka(ray, 6); return e ? { kalla: 'inne', e, d: 0 } : null; },
  // radhus-ute: osynliga klicklådor (raycast träffar dem ändå)
  (v, ray) => {
    const L = v.ute && v.ute.interaktiva; if (!L || !L.length) return null;
    plockTraffar.length = 0; const far = ray.far; ray.far = v.inne ? 5 : 90;
    ray.intersectObjects(L, false, plockTraffar); ray.far = far;
    const h = plockTraffar[0]; return h ? { kalla: 'ute', obj: h.object, d: h.distance } : null;
  },
];
function plocka(v, cx, cy) {
  const r = v.renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  stral.setFromCamera(ndc, v.kamera);
  let bast = null;
  for (const f of PLOCK) { const t = f(v, stral); if (t && (!bast || t.d < bast.d)) bast = t; }
  return bast;
}
function hovraSak(v, t) {
  const I = v.inneMod;
  if (I && I.hovra) I.hovra(t && t.kalla === 'inne' ? t.e : null);
  let hl = v.hl;
  if (!hl) { hl = v.hl = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), HL_MAT); hl.matrixAutoUpdate = false; hl.visible = false; hl.renderOrder = 4; v.scen.add(hl); }
  const o = t && t.kalla === 'ute' ? t.obj : null;
  if (o) { if (o.geometry !== hl.geometry) hl.geometry = o.geometry; o.updateWorldMatrix(true, false); hl.matrix.copy(o.matrixWorld); hl.matrix.scale(HL_SKALA); hl.matrixWorldNeedsUpdate = true; }
  hl.visible = !!o;
  const c = t ? 'pointer' : '';
  const st = v.renderer.domElement.style; if (st.cursor !== c) st.cursor = c;
}
const HL_SKALA = new THREE.Vector3(1.02, 1.02, .25);
// inne syns genom ett öppnat fönster eller en öppnad dörr också utifrån (bara valt hus); räknas i paVaxla
function utOppet(v) {
  if (v.inne || v.anim || v.planVy || v.sprang || !v.inneMod || !v.utOppna) return;   // planvyn och isär styr inne själva (våningarna ska vara möblerade)
  const nagot = (v.utOppna[v.nr] || 0) > 0;
  if (nagot && (!v.inneMod.grupp.visible || v.inneVisNr !== v.nr)) { visaInne(v); v.inneVisNr = v.nr; }
  else if (!nagot && v.inneMod.grupp.visible) { doljInne(v); v.inneVisNr = 0; }
}
// vilket hus (1–9) ligger under pekaren? Strålen mot radens låda (husen, inte kajen)
const radLada = new THREE.Box3(new THREE.Vector3(0, -.3, 0), new THREE.Vector3(RD.B * RD.ANTAL, RD.TAK.nock, RD.D + .3)), radTraff = new THREE.Vector3();
function radUnder(v, cx, cy) {
  const r = v.renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  stral.setFromCamera(ndc, v.kamera);
  if (!stral.ray.intersectBox(radLada, radTraff)) return 0;
  return Math.min(RD.ANTAL, Math.max(1, Math.floor(radTraff.x / RD.B) + 1));
}
function klickSak(v, t) {
  if (t.kalla === 'inne') {
    const k = lokal(v, v.kamera.position);
    if (v.inneMod.vaxla(t.e, { plan: v.plan, x: k.x, z: k.z })) v.renderer.shadowMap.needsUpdate = true;
    return true;
  }
  const d = t.obj.userData.ute, U = v.ute;
  // utifrån: genom en öppen dörr till valt hus = gå in den vägen
  if (!v.inne && d.nr === v.nr && (d.typ === 'skjut' || d.typ === 'entre') && U.oppen(d.nr, d.typ) && !v.anim) {
    gaIn(v, d.typ === 'entre' ? 'entre' : 'terrass'); return true;
  }
  if (d.nr === v.nr && U.dolj) U.dolj(d.nr, false);   // rummet bakom syns
  U.vaxla(t.obj);
  return true;
}
// inne: klick på terrassen (eller gatan) utanför en öppen dörr = gå ut den vägen
const utPlan = new THREE.Plane(), utTraff = V3();
function klickUt(v, cx, cy) {
  if (!v.inne || v.anim || !v.ute.enheter || !v.ute.oppen) return false;
  const r = v.renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  stral.setFromCamera(ndc, v.kamera);
  const E = v.ute.enheter[v.nr - 1];
  for (const [typ, via, p, ute] of [['skjut', 'terrass', E.terrass, (z) => z > RD.D + .1], ['entre', 'entre', E.entre, (z) => z < -.1]]) {
    if (!v.ute.oppen(v.nr, typ)) continue;
    utPlan.set(UPP, -p.y);
    if (!stral.ray.intersectPlane(utPlan, utTraff) || !ute(utTraff.z) || Math.abs(utTraff.x - (E.x0 + E.x1) / 2) > RD.B / 2 + .5 || utTraff.distanceTo(v.kamera.position) > 16) continue;
    v.via = via; gaUt(v); return true;
  }
  return false;
}

function kopplaUi(v) {
  const r = v.rot, duk = v.renderer.domElement;
  const meny = r.querySelector('.hus3d__inmeny'), mer = r.querySelector('.hus3d__in-mer');
  const menyPa = (pa) => {
    mer.setAttribute('aria-expanded', String(pa));
    if (pa) { meny.hidden = false; requestAnimationFrame(() => meny.classList.add('syns')); meny.querySelector('[aria-checked="true"]').focus({ preventScroll: true }); }
    else { meny.classList.remove('syns'); setTimeout(() => { if (mer.getAttribute('aria-expanded') === 'false') meny.hidden = true; }, 220); }
  };
  r.querySelector('.hus3d__stang').addEventListener('click', () => stang(v));
  addEventListener('keydown', (e) => {
    if (v.film && v.film.spelar()) {
      // Upplevelsen: Esc tillbaka dit man var, mellanslag paus, pil höger nästa kapitel; inget annat styr kameran
      if (e.key === 'Escape') { e.preventDefault(); v.film.stopp(); }
      else if (e.key === ' ' && !(e.target && /^(BUTTON|INPUT|TEXTAREA)$/.test(e.target.tagName))) { e.preventDefault(); v.film.paus(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); v.film.hoppa(); }
      return;
    }
    if (!v.oppen) return;
    const t = e.target, skriv = t && (t.tagName === 'INPUT' && t.type !== 'range');
    if (e.key === 'Escape') {
      if (mer.getAttribute('aria-expanded') === 'true') { menyPa(false); mer.focus(); return; }
      if (v.tur) { stoppaTur(v); return; }
      if (v.anim && v.anim.typ === 'in') { v.anim.rikt = -v.anim.rikt; return; }
      if (v.sprang) { stangSprang(v); return; }
      if (v.planVy) { lamnaPlan(v); return; }
      if (v.kort && v.kort.esc()) return;   // kortets egna lägen (jämförelsen, utsikten, solstudien) först
      if (v.inne) gaUt(v);
      else if (v.lage !== 'rad' && !v.anim) tillHus(v, v.nr, { over: true });   // från ett hus tillbaka till raden
      else stang(v);
      return;
    }
    if (skriv || e.ctrlKey || e.metaKey || e.altKey) return;
    if (v.inne && !v.anim && TANGENT[e.code]) {
      if (t && t.tagName === 'INPUT') return;
      e.preventDefault(); stoppaTur(v);
      v.gang.tangent.add(TANGENT[e.code]); v.gang.snabb = e.shiftKey; return;
    }
    // ute: pilarna bläddrar mellan husen (inte i tidsreglaget)
    if (!v.inne && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(t && t.tagName === 'INPUT')) { e.preventDefault(); bladdra(v, e.key === 'ArrowRight' ? 1 : -1); return; }
    if (t && (t.tagName === 'BUTTON' || t.tagName === 'INPUT') && (e.key === 'Enter' || e.key === ' ')) return;
    const k = e.key.toLowerCase();
    if (k === 'p') visaPlan(v); else if (k === 'x') visaSprang(v); else if (k === 'r') rundtur(v); else if (k === 'n') natt(v);
    else if (k === 'h') renVy(v); else if (k === 'f') helskarm(v); else if (k === 'g' || k === 'i') knappIn();
    else if (/^[123]$/.test(k) && (v.inne || v.planVy)) valjPlan(v, +k - 1);
  });
  addEventListener('keyup', (e) => { if (TANGENT[e.code]) v.gang.tangent.delete(TANGENT[e.code]); v.gang.snabb = e.shiftKey; });
  addEventListener('blur', () => v.gang.tangent.clear());
  r.querySelector('.hus3d__husval').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) tillHus(v, +b.dataset.hus); });
  const knappIn = () => { stoppaTur(v); if (v.planVy) { lamnaPlan(v); return; } if (v.anim) { if (v.anim.typ === 'in' || v.anim.typ === 'ut') v.anim.rikt = -v.anim.rikt; return; } return v.inne ? gaUt(v) : gaIn(v, v.via); };
  r.querySelector('.hus3d__in').addEventListener('click', knappIn);
  mer.addEventListener('click', (e) => { e.stopPropagation(); menyPa(mer.getAttribute('aria-expanded') !== 'true'); });
  meny.addEventListener('click', (e) => {
    const b = e.target.closest('[data-via]'); if (!b) return;
    v.via = b.dataset.via;
    meny.querySelectorAll('[data-via]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    menyPa(false);
    if (v.inne) gaUt(v).then(() => gaIn(v, v.via)); else gaIn(v, v.via);
  });
  meny.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); const l = [...meny.querySelectorAll('[data-via]')], i = l.indexOf(document.activeElement);
    l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus();
  });
  document.addEventListener('pointerdown', (e) => { if (mer.getAttribute('aria-expanded') === 'true' && !e.target.closest('.hus3d__inval')) menyPa(false); });
  r.querySelector('.hus3d__plan').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) valjPlan(v, +b.dataset.plan); });
  r.querySelector('.hus3d__rum').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { stoppaTur(v); gaTillVy(v, b.dataset.vy); } });
  r.querySelector('.hus3d__verktyg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-verktyg]'); if (!b) return;
    ({ plan: visaPlan, sprang: visaSprang, tur: rundtur, natt, ren: renVy, hel: helskarm })[b.dataset.verktyg]?.(v);
  });
  document.addEventListener('fullscreenchange', () => verktygPa(v, 'hel', !!document.fullscreenElement));
  const sp = r.querySelector('.hus3d__sprang');
  sp.querySelector('input').addEventListener('input', (e) => { if (!v.sprang) return; v.sprang.t0 = undefined; v.sprang.t = e.target.value / 1000; try { v.sprang.S.satT(v.sprang.t); } catch (x) { /* */ } });
  sp.querySelector('.hus3d__sprang-ihop').addEventListener('click', () => stangSprang(v));
  sp.querySelector('.hus3d__sprang-steg').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) satSprang(v, +b.dataset.t, 2.2); });

  // klickbara saker (fönster, dörrar, inredning) och ut genom en öppen dörr; före golvklicket
  if (v.ute && 'paVaxla' in v.ute) {
    v.utOppna = {};
    v.ute.paVaxla = ({ nr, oppen }) => { v.utOppna[nr] = Math.max(0, (v.utOppna[nr] || 0) + (oppen ? 1 : -1)); v.renderer.shadowMap.needsUpdate = true; };
  }
  let sakNer = null;
  duk.addEventListener('pointerdown', (e) => { sakNer = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; }, { capture: true });
  duk.addEventListener('pointerup', (e) => {
    if (v.film && v.film.spelar()) return;
    const n = sakNer; sakNer = null; v.sakTog = false;
    if (!n || n.id !== e.pointerId || !v.oppen || v.anim || v.flygning || v.planVy || v.sprang) return;
    if (Math.hypot(e.clientX - n.x, e.clientY - n.y) > (e.pointerType === 'touch' ? 10 : 5) || performance.now() - n.t > 600) return;
    // ute: ett klick på ett annat hus i raden väljer det (i översikten vilket hus som helst)
    if (!v.inne) {
      const n = radUnder(v, e.clientX, e.clientY);
      if (n && (v.lage === 'rad' || v.lage === 'jamfor' || n !== v.nr)) { v.sakTog = true; hovraSak(v, null); v.hovNr = 0; if (v.lage === 'jamfor' && v.kort) v.kort.jamforMed(n); else tillHus(v, n); return; }
    }
    const t = plocka(v, e.clientX, e.clientY);
    if (t) { v.sakTog = klickSak(v, t); hovraSak(v, null); return; }
    if (klickUt(v, e.clientX, e.clientY)) v.sakTog = true;
  }, { capture: true });
  duk.addEventListener('pointermove', (e) => {
    if (v.film && v.film.spelar()) return;
    if (e.pointerType !== 'mouse' || sakNer || !v.oppen || v.anim || v.flygning || v.planVy || v.sprang) { if (v.hl && v.hl.visible) hovraSak(v, null); v.hovNr = 0; return; }
    // översikten: huset under pekaren lyser upp (fokusets kantljus), pekaren blir en hand
    if (v.lage === 'rad' && !v.inne) { const n = radUnder(v, e.clientX, e.clientY); v.hovNr = n; hovraSak(v, null); const st = duk.style; const c = n ? 'pointer' : ''; if (st.cursor !== c) st.cursor = c; return; }
    v.hovNr = 0;
    hovraSak(v, plocka(v, e.clientX, e.clientY));
  });
  duk.addEventListener('pointerleave', () => { hovraSak(v, null); v.hovNr = 0; });
  hovraSak(v, null);   // markeringsrutan finns från början (kompileras i förväg)

  // inne: tryck på golvet = gå dit; dra = se dig om (på pekskärm dras bilden, −0,38); hjulet = ett kliv
  let ner = null;
  duk.addEventListener('pointerdown', (e) => {
    if (v.tur) stoppaTur(v);
    ner = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    if (v.inne) v.styr.rotateSpeed = e.pointerType === 'touch' ? -.38 : .42;
  });
  duk.addEventListener('pointerup', (e) => {
    const n = ner; ner = null;
    if (v.sakTog) return;   // klicket tog en sak (eller gick ut genom dörren)
    if (!n || n.id !== e.pointerId || !v.inne || v.anim) return;
    const slop = e.pointerType === 'touch' ? 10 : 5;
    if (Math.hypot(e.clientX - n.x, e.clientY - n.y) > slop || performance.now() - n.t > 600) return;
    const g = golvUnder(v, e.clientX, e.clientY);
    if (!g || !g.ok) return;
    if (NAV && NAV.vag(v.plan, lokal(v, v.kamera.position), g) === null) return;   // en ficka man inte når
    const R = v.ring, rd = R.userData;
    rd.mal.set(g.x + enhet(v).x0, GOLV[v.plan] + .012, g.z); R.position.copy(rd.mal); R.visible = true; rd.puls = 1;
    glid(v, v.plan, { x: g.x, z: g.z }, null);
  });
  duk.addEventListener('pointermove', (e) => {
    if (v.renderer.domElement.style.cursor === 'pointer') { if (!v.ring.userData.puls) v.ring.visible = false; return; }   // över en sak: ingen golvring
    if (!v.inne || v.anim || e.pointerType !== 'mouse' || ner) { if (v.ring.userData.puls === 0 && (ner || !v.inne)) v.ring.visible = false; return; }
    const g = golvUnder(v, e.clientX, e.clientY), R = v.ring, rd = R.userData;
    if (rd.puls > 0) return;
    if (!g) { R.visible = false; return; }
    rd.mal.set(g.x + enhet(v).x0, GOLV[v.plan] + .012, g.z);
    if (!R.visible) R.position.copy(rd.mal);
    R.visible = true; R.scale.set(1, 1, 1);
    rd.ring.material.color.set(g.ok ? 0xffffff : 0xff8a7a); rd.ring.material.opacity = g.ok ? .9 : .7; rd.sken.material.opacity = g.ok ? .16 : .08;
  });
  duk.addEventListener('pointerleave', () => { if (!v.ring.userData.puls) v.ring.visible = false; });
  duk.addEventListener('wheel', (e) => { if (!v.inne || v.anim) return; e.preventDefault(); v.gang.hjul = Math.max(-1.2, Math.min(1.2, v.gang.hjul - e.deltaY * .0025)); }, { passive: false });
  const inp = r.querySelector('.hus3d__tid input'), ut = r.querySelector('.hus3d__tid output');
  v.tidInp = inp;
  addEventListener('resize', () => droppe(v));
  inp.addEventListener('input', () => {
    const t = inp.value / 60, h = Math.floor(t), m = Math.round((t - h) * 12) * 5;
    ut.textContent = String(h).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    satTid(v, t);
    const kvall = inp.value > 1140; verktygPa(v, 'natt', kvall);
    const nb = r.querySelector('[data-verktyg="natt"] span'); if (nb) nb.textContent = kvall ? 'Dag' : 'Kväll';
  });
  // fokus stannar i dialogen
  r.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...r.querySelectorAll('button:not([hidden]), input')].filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
}

// Knappar på sidan: allt med data-hus3d öppnar visaren (värdet är husets nummer)
document.addEventListener('click', (e) => {
  const k = e.target.closest('[data-hus3d]');
  if (!k) return;
  e.preventDefault();
  const nr = Math.min(9, Math.max(1, +k.dataset.hus3d || 1));
  // ett nummer (kortets knappar 1–9): fram till det huset efter översikten; Utforska i 3D: översikten
  oppnaHus3d(nr, { inne: k.hasAttribute('data-inne'), via: k.dataset.via, fokus: k.classList.contains('proj__hus3d-nr') });
});
if (/[?&]hus3d=(\d)/.test(location.search)) oppnaHus3d(+RegExp.$1, { inne: /[?&]inne/.test(location.search), via: /[?&]via=entre/.test(location.search) ? 'entre' : undefined });
// delningslänken ?hus=3: visaren öppnas med hus 3 i fokus och kortet framme
else if (/[?&]hus=([1-9])/.test(location.search)) { const n = +RegExp.$1; addEventListener('load', () => setTimeout(() => oppnaHus3d(n, { fokus: true }), 400), { once: true }); }
window.__hus3d = () => vy;
window.__hus3dOppna = (nr, opts) => oppnaHus3d(nr, opts);
window.__hus3dForbered = () => brattom();
// Upplevelsen (showcasens ▶): kartan, resan, huset inifrån, takterrassen och ett varv runt området
window.__hus3dUpplevelse = async (styr = 'spela') => {
  const v = await brattom();
  if (styr === 'spela') return v.film.spela({ kartan: true });
  if (styr === 'paus') return v.film.paus();
  if (styr === 'hoppa') return v.film.hoppa();
  if (styr === 'stopp') return v.film.stopp();
  return v.film.spelar();
};
// husets fakta för andra delar av sidan (showcasen)
window.__hus3dHus = (nr) => ({ nr, pris: PRIS[nr - 1], prisText: kr(PRIS[nr - 1]), status: STATUS[nr - 1] });
// bygg visaren i förväg så snart sidan är ledig efter laddningen (inte först när kartan närmar sig);
// närmar sig kartan eller projektets 3D-knappar innan dess börjar bygget direkt
if (!/[?&](hus3d|hus)=/.test(location.search)) {
  const tidigt = () => setTimeout(() => lugnStund(null, 8000).then(() => forbered()), 1200);
  if (document.readyState === 'complete') tidigt(); else addEventListener('load', tidigt, { once: true });
  const mal = document.getElementById('karta') || document.querySelector('.proj__hus3d');
  if (mal && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((poster) => { if (poster.some((p) => p.isIntersecting)) { io.disconnect(); ledigt(() => forbered(), 1500); } }, { rootMargin: '900px 0px' });
    io.observe(mal);
  }
}
