/* Verktygen i Terasshusen i 3D (hus3d.js): Planlösning (P), Ta isär (X), Rundtur (R), Kväll (N),
   Ren vy (H) och Helskärm (F). Formen och rörelserna är tagna från Bygg online (idealhus/husritare.js,
   husritare-plan.js, husritare-sprang.js):

   · EN tillståndsmaskin för lägena plan, isär och tur (de utesluter varandra). Ett tryck sätter bara
     önskat läge (mal); varje bildruta (ram) närmar sig det: det gamla läget lämnas mjukt, sedan går
     det nya in. Ett tryck mitt i en övergång vänder den från där den är – inga hopp, inga dubbeltryck.
     Kväll, ren vy och helskärm är oberoende av lägena och fungerar med alla.
   · Planlösningen: kameran glider från vyn man har (också inifrån) till rakt ovanifrån längs en bana i
     sfäriska koordinater med logaritmisk zoom (planKam), snittet sveper ned från taket till
     snitthöjden, och en ritning i SVG (väggarnas snitt, fönster, mått, rumsnamn med ytor) ritas upp
     ovanpå 3D-bilden som en ren funktion av t (planlager, portad från husritare-plan.js).
   · Ta isär: tiden t i radhus-sprang.js drivs av en fjäder med fartgräns (Glid) – etapperna följer på
     varandra, kan vändas mitt i och följer stegknapparna och reglaget.
   · Rundtur: en sammanhängande bana genom rummen (vägarna och trappan från gången), med en monoton
     Hermite-takt som bromsar in vid varje rum, blicken som vrids mot rummet och en text om var man är.
     Paus med mellanslag eller knappen; att dra, gå eller trycka på något annat avbryter.
   · Kväll: tiden på dygnet glider (Glid) – sol, himmel, lampor och fönster tonas i samma takt.
   · Ren vy: allt utom själva vyn tonas bort; en rörelse med musen eller en tangent tar fram det en stund.
   · Helskärm: Fullscreen API på visaren, storleken sätts om i samma bildruta.

   API: skapaVerktyg(A) där A är hus3d.js inre delar (v, THREE, RD, flyg, gaIn, gaUt, …), se hus3d.js. */

const klam = (x, a, b) => Math.min(b, Math.max(a, x));
const del = (t, a, b) => klam((t - a) / (b - a), 0, 1);
const utKub = (x) => 1 - (1 - x) ** 3;
const inUt = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const mjuk = (x) => x * x * (3 - 2 * x);
const sv = (v, n = 1) => String(Math.round(v * 10 ** n) / 10 ** n).replace('.', ',');
const NS = 'http://www.w3.org/2000/svg';

/* ---------- Planens klipplåda ----------
   Snittet gäller bara den valda enheten: fem egna klipplan med clipIntersection på materialen (ett
   fragment tas bort först när det ligger ovanför snittet OCH inom enhetens x-bredd OCH husdjupet).
   Grannarna behåller tak och fasader, träden runt om klipps inte. Snittet kan lutas (luta) så att
   taket och innertaket sveps bort från ena kanten i stället för att försvinna på en gång.
   Programvarianten kompileras i förväg av varmPlan (hus3d.js) med samma funktion. */
let KL = null;
function klippLada(THREE) {
  if (!KL) KL = { pl: [0, 1, 2, 3, 4].map(() => new THREE.Plane()), mat: new Map(), pa: false, box: new THREE.Box3(), sf: new THREE.Sphere(), THREE };
  return KL;
}
// snittets plan medan lådan är på (hus3d.js lägger samma snitt i fokusets tillsats: allt som inte kan klippas
// med materialens klipplan – vatten, partiklar, lampors sken – tas ändå bort ovanför snittet)
export function planSnitt() { return KL && KL.pa ? KL.pl[0] : null; }
export function planKlippMat(v, pa, THREE, RD, nr = v.nr) {
  const K = klippLada(THREE);
  if (!pa) {
    K.mat.forEach((f, m) => { m.clippingPlanes = f[0]; m.clipIntersection = f[1]; }); K.mat.clear(); K.pa = false;
    (K.dolda || []).forEach((o) => { o.visible = true; }); K.dolda = null;
    return;
  }
  const e = v.ute.enheter[nr - 1], z0 = -4.6, z1 = RD.D + 4.6;
  K.pl[1].set(new THREE.Vector3(-1, 0, 0), e.x0);    // klipps där x > x0
  K.pl[2].set(new THREE.Vector3(1, 0, 0), -e.x1);    // klipps där x < x1
  K.pl[3].set(new THREE.Vector3(0, 0, -1), z0);
  K.pl[4].set(new THREE.Vector3(0, 0, 1), -z1);
  if (K.pa) return;
  K.pa = true;
  K.box.min.set(e.x0 - 0.5, -2, z0 - 0.5); K.box.max.set(e.x1 + 0.5, 40, z1 + 0.5);
  K.dolda = [];
  v.scen.traverse((o) => {
    // det som varken klipps av materialens plan eller fokusets tillsats (partiklar, vattenstrålar, sken): döljs i planen
    if ((o.isPoints || o.isSprite || o.isLine || (o.isMesh && o.material && [].concat(o.material).some((m) => m && (m.isShaderMaterial || m.isRawShaderMaterial) && !m.clipping))) && o.visible && !o.userData.__vatten) {
      const g = o.geometry;
      if (g) { if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere) { K.sf.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (K.sf.radius < 60 && K.box.intersectsSphere(K.sf)) { o.visible = false; K.dolda.push(o); return; } } }
    }
    if (!o.isMesh || !o.material) return;
    const g = o.geometry; if (!g) return;
    if (!g.boundingSphere) { if (o.isInstancedMesh) o.computeBoundingSphere(); else g.computeBoundingSphere(); }
    const bs = o.isInstancedMesh && o.boundingSphere ? o.boundingSphere : g.boundingSphere; if (!bs) return;
    K.sf.copy(bs).applyMatrix4(o.matrixWorld);
    if (K.sf.radius > 300 || !K.box.intersectsSphere(K.sf)) return;
    [].concat(o.material).forEach((m) => {
      if (!m || K.mat.has(m) || (m.clippingPlanes && m.clippingPlanes.length) || (m.isShaderMaterial && !m.clipping)) return;
      K.mat.set(m, [m.clippingPlanes, m.clipIntersection]); m.clippingPlanes = K.pl; m.clipIntersection = true;
    });
  });
}
// snittet: höjden h där d·(p − mitt) = 0, lutning s längs den vågräta riktningen d (s = 0: vågrätt)
function satSnitt(h, s, d, mx, mz) {
  const n = KL.pl[0].normal.set(s * d.x, -1, s * d.z), L = n.length();
  n.multiplyScalar(1 / L); KL.pl[0].constant = (h - s * (d.x * mx + d.z * mz)) / L;
}

/* ---------- Glid: ett värde som närmar sig sitt mål med begränsad fart och inbromsning ----------
   Farten mot målet är min(fart, √(2·acc·avstånd)) och den faktiska farten följer den med en kort
   tidskonstant (tau). Ett nytt mål mitt i tar över från nuvarande värde och fart: inga ryck. */
class Glid {
  constructor(x = 0, fart = 1, acc = 3, tau = 0.08) { this.x = x; this.m = x; this.v = 0; this.fart = fart; this.acc = acc; this.tau = tau; }
  satt(x) { this.x = this.m = x; this.v = 0; }
  steg(dt) {
    const d = this.m - this.x;
    if (Math.abs(d) < 1e-4 && Math.abs(this.v) < 0.02) { if (this.x === this.m && this.v === 0) return false; this.x = this.m; this.v = 0; return true; }
    const vd = Math.sign(d) * Math.min(this.fart, Math.sqrt(2 * this.acc * Math.abs(d)));
    this.v += (vd - this.v) * (1 - Math.exp(-dt / this.tau));
    const nx = this.x + this.v * dt;
    if ((this.m - nx) * d <= 0) { this.x = this.m; this.v = 0; } else this.x = nx;
    return true;
  }
  get vilar() { return this.x === this.m && this.v === 0; }
}

/* ---------- Planlösningens ritning (husritare-plan.js, med hus3d:s knappar som hinder) ---------- */
function planlager(fore, hinderVal, vidRum) {
  const rot = document.createElement('div');
  rot.className = 'kplanvy'; rot.hidden = true;
  rot.setAttribute('role', 'group'); rot.setAttribute('aria-label', 'Planlösning');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'kplanvy__ritning');
  const gVagg = document.createElementNS(NS, 'g'), gGlas = document.createElementNS(NS, 'g'), gMatt = document.createElementNS(NS, 'g'), gTrappa = document.createElementNS(NS, 'g');
  gVagg.setAttribute('class', 'kplanvy__vaggar'); gGlas.setAttribute('class', 'kplanvy__glas'); gMatt.setAttribute('class', 'kplanvy__matt'); gTrappa.setAttribute('class', 'kplanvy__trappa');
  svg.append(gTrappa, gVagg, gGlas, gMatt);
  const lappar = document.createElement('div');
  lappar.className = 'kplanvy__lappar';
  rot.append(svg, lappar);
  fore.parentNode.insertBefore(rot, fore.nextSibling);
  rot.addEventListener('click', (e) => {
    const b = e.target.closest('[data-plan-rum]');
    if (b && typeof vidRum === 'function') vidRum(+b.getAttribute('data-plan-rum'));
  });

  let D = null, syns = false, ut = 1;
  let matB = 0, matH = 0, block = [], rumMatt = [], mattMatt = [], lage = [];
  const lador = [];
  const el = { vagg: [], glas: [], matt: [], rum: [], trappa: null };
  const p = [0, 0], q = [0, 0], r = [0, 0], s = [0, 0];
  const bana = (tag, grupp) => { const e = document.createElementNS(NS, tag); grupp.appendChild(e); return e; };

  function satt(data) {
    D = data; matB = 0;
    gVagg.textContent = ''; gGlas.textContent = ''; gMatt.textContent = ''; gTrappa.textContent = ''; lappar.textContent = '';
    el.vagg = [bana('path', gVagg), bana('path', gVagg)];
    el.vagg[0].setAttribute('class', 'kplanvy__kontur'); el.vagg[1].setAttribute('class', 'kplanvy__snitt');
    el.glas = D.glas.map(() => bana('path', gGlas));
    el.trappa = D.trappa ? bana('path', gTrappa) : null;
    el.matt = D.matt.map((m) => {
      const g = bana('g', gMatt), linje = bana('path', g);
      const lapp = document.createElement('span');
      lapp.className = 'kplanvy__mattal'; lapp.textContent = m.text;
      lappar.appendChild(lapp);
      return { g, linje, lapp };
    });
    el.rum = D.rum.map((R, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kplanvy__rum'; b.setAttribute('data-plan-rum', String(i));
      b.setAttribute('aria-label', R.namn + (R.yta ? ', ' + sv(R.yta) + ' kvadratmeter' : '') + '. Gå in i rummet');
      const n = document.createElement('b'); n.textContent = R.namn; b.appendChild(n);
      if (R.yta) { const y = document.createElement('span'); y.textContent = sv(R.yta) + ' m²'; b.appendChild(y); }
      lappar.appendChild(b);
      return b;
    });
  }

  function rekt(proj, o, k) {
    let { x0, z0, x1, z1 } = o;
    if (k < 1) { if (x1 - x0 >= z1 - z0) x1 = x0 + (x1 - x0) * k; else z1 = z0 + (z1 - z0) * k; }
    proj(x0, z0, p); proj(x1, z0, q); proj(x1, z1, r); proj(x0, z1, s);
    return 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + 'L' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + 'L' + r[0].toFixed(1) + ' ' + r[1].toFixed(1) + 'L' + s[0].toFixed(1) + ' ' + s[1].toFixed(1) + 'Z';
  }

  // t 0..1: väggarna ritas upp (0,36–0,78), fönstren (0,6–0,85), måtten (0,62–0,9), rumsnamnen ett i
  // taget (0,66–1). ut 0..1: hela ritningen tonas (när man lämnar planen mot ett rum).
  function rita(proj, t, B, H) {
    if (!D) return;
    const visa = t > 0.34 && ut > 0.01;
    if (visa !== syns) { syns = visa; rot.hidden = !visa; }
    if (!visa) return;
    rot.style.opacity = ut < 1 ? ut.toFixed(3) : '';
    if (matB !== B || matH !== H) matUpp(B, H);
    lador.length = 0;
    const skala = klam(Math.min(B / 820, H / 560), 0.84, 1);
    let vd = '';
    for (let i = 0; i < D.vaggar.length; i++) {
      const o = D.vaggar[i], a = 0.36 + 0.3 * (o.i / Math.max(1, D.nOrdning)), k = inUt(del(t, a, a + 0.12));
      if (k > 0) vd += rekt(proj, o, k);
    }
    el.vagg[0].setAttribute('d', vd); el.vagg[1].setAttribute('d', vd);
    const kg = utKub(del(t, 0.6, 0.85));
    gGlas.style.opacity = kg; gTrappa.style.opacity = kg * 0.9;
    if (kg > 0) {
      for (let i = 0; i < el.glas.length; i++) el.glas[i].setAttribute('d', rekt(proj, D.glas[i], 1));
      if (el.trappa) {
        // trappans steg som tunna linjer (U-trappan: två lopp och vändplanet)
        let td = rekt(proj, D.trappa.yta, 1);
        for (const [a, b] of D.trappa.linjer) { proj(a[0], a[1], p); proj(b[0], b[1], q); td += 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + 'L' + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }
        el.trappa.setAttribute('d', td);
      }
    }
    for (let i = 0; i < el.matt.length; i++) {
      const m = D.matt[i], E = el.matt[i], k = utKub(del(t, 0.62 + i * 0.05, 0.88 + i * 0.05));
      E.g.style.opacity = k; E.lapp.style.opacity = utKub(del(t, 0.74 + i * 0.05, 0.94 + i * 0.05));
      if (k <= 0) continue;
      const mx = (m.a[0] + m.b[0]) / 2, mz = (m.a[1] + m.b[1]) / 2;
      proj(mx + (m.a[0] - mx) * k, mz + (m.a[1] - mz) * k, p); proj(mx + (m.b[0] - mx) * k, mz + (m.b[1] - mz) * k, q);
      const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, nx = -dy / n * 6, ny = dx / n * 6;
      E.linje.setAttribute('d', 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + 'L' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) +
        'M' + (p[0] - nx).toFixed(1) + ' ' + (p[1] - ny).toFixed(1) + 'L' + (p[0] + nx).toFixed(1) + ' ' + (p[1] + ny).toFixed(1) +
        'M' + (q[0] - nx).toFixed(1) + ' ' + (q[1] - ny).toFixed(1) + 'L' + (q[0] + nx).toFixed(1) + ' ' + (q[1] + ny).toFixed(1));
      proj(mx + m.ut[0], mz + m.ut[1], r);
      const lw = (mattMatt[i] || [44, 22])[0] * skala, lh = (mattMatt[i] || [44, 22])[1] * skala;
      let lx = r[0], ly = r[1];
      if (!fri(lx, ly, lw, lh, B, H)) {
        proj(mx - m.ut[0] * 0.75, mz - m.ut[1] * 0.75, s);
        let hitt = false;
        for (const [bx, by] of [[r[0], r[1]], [s[0], s[1]]]) {
          for (const f of [0, 0.18, -0.18, 0.32, -0.32, 0.44, -0.44]) { if (fri(bx + dx * f, by + dy * f, lw, lh, B, H)) { lx = bx + dx * f; ly = by + dy * f; hitt = true; break; } }
          if (hitt) break;
        }
      }
      lx = klam(lx, lw / 2 + 4, B - lw / 2 - 4); ly = klam(ly, lh / 2 + 4, H - lh / 2 - 4);
      lador.push([lx - lw / 2, ly - lh / 2, lx + lw / 2, ly + lh / 2]);
      E.lapp.style.transform = 'translate(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px) translate(-50%,-50%) scale(' + skala.toFixed(3) + ')';
    }
    const nR = el.rum.length, steg = Math.min(0.045, 0.2 / Math.max(1, nR));
    for (let i = 0; i < nR; i++) {
      const R = D.rum[i], L = lage[i];
      proj(R.x, R.z, p); proj(R.x - R.w / 2, R.z - R.d / 2, q); proj(R.x + R.w / 2, R.z + R.d / 2, r);
      L.x = p[0]; L.y = p[1]; L.a = Math.abs(r[0] - q[0]) * Math.abs(r[1] - q[1]);
    }
    const mattLapp = (i) => [rumMatt[i][0] * skala, rumMatt[i][1] * skala];
    for (let varv = 0; varv < 8; varv++) {
      let krock = false;
      for (let i = 0; i < nR; i++) for (let j = i + 1; j < nR; j++) {
        const A = lage[i], C = lage[j], sa = mattLapp(i), sc = mattLapp(j);
        const ox = (sa[0] + sc[0]) / 2 + 4 - Math.abs(A.x - C.x), oy = (sa[1] + sc[1]) / 2 + 4 - Math.abs(A.y - C.y);
        if (ox <= 0 || oy <= 0) continue;
        krock = true;
        const fa = A.a <= C.a ? 0.7 : 0.3;
        if (ox < oy) { const d = (ox + 0.5) * (A.x < C.x ? -1 : 1); A.x += d * fa; C.x -= d * (1 - fa); }
        else { const d = (oy + 0.5) * (A.y < C.y ? -1 : 1); A.y += d * fa; C.y -= d * (1 - fa); }
      }
      if (!krock) break;
    }
    const hinder = block.concat(lador.map((l) => [l[0] - 3, l[1] - 3, l[2] + 3, l[3] + 3]));
    for (let i = 0; i < nR; i++) {
      const b = el.rum[i], L = lage[i], [w, h] = mattLapp(i), k = utKub(del(t, 0.66 + i * steg, 0.84 + i * steg));
      for (let varv = 0; varv < 3; varv++) {
        let flytt = false;
        for (const bl of hinder.concat(lador)) {
          const ox = Math.min(L.x + w / 2, bl[2]) - Math.max(L.x - w / 2, bl[0]), oy = Math.min(L.y + h / 2, bl[3]) - Math.max(L.y - h / 2, bl[1]);
          if (ox > 0 && oy > 0) { flytt = true; if (oy <= ox) L.y += (L.y < (bl[1] + bl[3]) / 2 ? -oy - 1 : oy + 1); else L.x += (L.x < (bl[0] + bl[2]) / 2 ? -ox - 1 : ox + 1); }
        }
        if (!flytt) break;
      }
      L.x = klam(L.x, w / 2 + 4, B - w / 2 - 4); L.y = klam(L.y, h / 2 + 4, H - h / 2 - 4);
      lador.push([L.x - w / 2, L.y - h / 2, L.x + w / 2, L.y + h / 2]);
      b.style.opacity = k;
      b.style.pointerEvents = k > 0.6 && ut > 0.9 ? '' : 'none';
      if (k > 0) b.style.transform = 'translate(' + L.x.toFixed(1) + 'px,' + (L.y + (1 - k) * 10).toFixed(1) + 'px) translate(-50%,-50%) scale(' + (skala * (0.94 + 0.06 * k)).toFixed(3) + ')';
    }
  }
  function fri(x, y, w, h, B, H) {
    const a = x - w / 2, b = y - h / 2, c = x + w / 2, d = y + h / 2;
    if (a < 4 || b < 4 || c > B - 4 || d > H - 4) return false;
    for (const l of block) if (a < l[2] && c > l[0] && b < l[3] && d > l[1]) return false;
    for (const l of lador) if (a < l[2] + 3 && c > l[0] - 3 && b < l[3] + 3 && d > l[1] - 3) return false;
    return true;
  }
  function matUpp(B, H) {
    matB = B; matH = H;
    const r0 = rot.getBoundingClientRect();
    block = [];
    rot.parentNode.querySelectorAll(hinderVal).forEach((e) => {
      if (e.closest('[hidden]')) return;
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const rr = e.getBoundingClientRect();
      if (rr.width > 1 && rr.height > 1) block.push([rr.left - r0.left - 6, rr.top - r0.top - 6, rr.right - r0.left + 6, rr.bottom - r0.top + 6]);
    });
    rumMatt = el.rum.map((b) => [b.offsetWidth, b.offsetHeight]);
    mattMatt = el.matt.map((E) => [E.lapp.offsetWidth, E.lapp.offsetHeight]);
    lage = el.rum.map(() => ({ x: 0, y: 0, a: 0 }));
  }
  function gom() { if (syns) { syns = false; rot.hidden = true; } rot.style.opacity = ''; }
  return { satt, rita, gom, rot, matOm() { matB = 0; }, set ut(x) { ut = x; }, get ut() { return ut; } };
}

/* =================================================================================== */
export function skapaVerktyg(A) {
  const { v, THREE, RD, GOLV } = A;
  const rot = v.rot, k = v.kamera;
  const lugn = !!A.lugn;
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const knapp = (n) => rot.querySelector(`[data-verktyg="${n}"]`);
  const TANG = { plan: 'P', sprang: 'X', tur: 'R', natt: 'N', ren: 'H', hel: 'F' };
  const NAMN = { plan: 'Planlösning', sprang: 'Ta isär', tur: 'Rundtur', natt: 'Kväll', ren: 'Ren vy', hel: 'Helskärm' };

  // knapparnas etiketter med kortkommandot (verktygstips), och ett mjukt tryck
  rot.querySelectorAll('[data-verktyg]').forEach((b) => {
    const n = b.dataset.verktyg, sp = b.querySelector('span');
    b.title = ''; b.setAttribute('aria-keyshortcuts', TANG[n]);
    b.setAttribute('aria-label', NAMN[n]);
    if (sp) sp.innerHTML = `<em>${NAMN[n]}</em><kbd>${TANG[n]}</kbd>`;
    b.addEventListener('pointerdown', () => { b.classList.remove('tryck'); void b.offsetWidth; b.classList.add('tryck'); });
    b.addEventListener('animationend', () => b.classList.remove('tryck'));
  });
  const etikett = (n, text) => {
    const b = knapp(n); if (!b) return;
    const sp = b.querySelector('span'); let e = sp && sp.querySelector('em');
    if (sp && !e) { sp.innerHTML = '<em></em><kbd>' + TANG[n] + '</kbd>'; e = sp.querySelector('em'); }
    if (e && e.textContent !== text) e.textContent = text;
    if (b.getAttribute('aria-label') !== text) b.setAttribute('aria-label', text);
  };

  // ---- tillståndet ----
  const S = { lage: 'fri', mal: 'fri', internt: 0, ren: false, titt: false };
  const inom = (f) => { S.internt++; try { return f(); } finally { S.internt--; } };

  /* ================= Planlösningen ================= */
  const P = { t: 0, fart: 0, rikt: 0, kv: [0.06, 0.5], A: null, B: null, plan: 0, retur: null, ritT: new Glid(1, 1.4, 4, 0.06), klipp: new Glid(0, 9, 30, 0.06), data: [], fov: 18 };
  const PLAN_IN = 1.05, PLAN_UT = 0.85;   // in och ut på knappt en sekund, med inUt-takt (användarens önskan 0,6–0,9 s för själva bytet)
  const SNITT_H = 1.25;
  const lager = planlager(rot.querySelector('.hus3d__duk'), '.hus3d__verktyg, .hus3d__kort, .hus3d__stang, .hus3d__fot > :not([hidden]), .hus3d__tur:not([hidden]), .g3d', (i) => {
    const R = P.data[P.plan] && P.data[P.plan].rum[i];
    if (!R || !R.R || S.lage !== 'plan' || P.t < 0.6) return;
    A.planTillRum(v, P.plan, R.R);
  });
  const pS = new THREE.Spherical(), pV = V3(), pP = V3();
  function pose() {
    pS.setFromVector3(pV.copy(k.position).sub(v.styr.target));
    return { mal: v.styr.target.clone(), theta: pS.theta, phi: pS.phi, halv: Math.max(1e-3, pS.radius) * Math.tan(THREE.MathUtils.degToRad(k.fov) / 2), fov: k.fov };
  }
  // ritningens data per våning, i enhetens lokala system (u, z)
  function planData(p) {
    if (P.data[p]) return P.data[p];
    const { B, D, T, Z3A, Z3B, OPPNINGAR } = RD;
    const vaggar = [], glas = [];
    const L = (x0, x1, z0, z1) => vaggar.push({ x0, x1, z0, z1, i: vaggar.length });
    if (p < 2) {
      L(0, 0.15, 0, D); L(B - 0.15, B, 0, D);
      const fasad = (z0, z1, opp) => {
        const luckor = opp.filter((o) => o.typ === 'd').map((o) => [o.u, o.u + o.b]).sort((a, b) => a[0] - b[0]);
        let u = 0.15;
        luckor.forEach(([a, b]) => { if (a > u) L(u, a, z0, z1); u = Math.max(u, b); });
        if (u < B - 0.15) L(u, B - 0.15, z0, z1);
        opp.filter((o) => o.typ !== 'd').forEach((o) => glas.push({ x0: o.u, x1: o.u + o.b, z0: z0 + 0.09, z1: z1 - 0.09 }));
      };
      fasad(0, T, OPPNINGAR.gata.filter((o) => o.plan === p));
      fasad(D - T, D, OPPNINGAR.vatten.filter((o) => o.plan === p));
    } else {
      L(0, 0.15, Z3A, Z3B); L(B - 0.15, B, Z3A, Z3B);
      OPPNINGAR.gata.filter((o) => o.plan === 2).forEach((o) => glas.push({ x0: o.u, x1: o.u + o.b, z0: Z3A + 0.09, z1: Z3A + T - 0.09 }));
      OPPNINGAR.vatten.filter((o) => o.plan === 2).forEach((o) => glas.push({ x0: o.u, x1: o.u + o.b, z0: Z3B - T + 0.09, z1: Z3B - 0.09 }));
    }
    // innerväggarna (de tunna lådorna i gångens väggar; tjocka lådor är inredning och trappa)
    (A.VAGG[p] || []).forEach((R) => { if (Math.min(R[1] - R[0], R[3] - R[2]) <= 0.31) L(R[0], R[1], R[2], R[3]); });
    const rum = RD.RUM.filter((r) => r.plan === p).map((r) => {
      const trappa = r.namn === 'Trappa';
      return { namn: r.namn, yta: trappa ? 0 : (r.u1 - r.u0) * (r.z1 - r.z0), x: (r.u0 + r.u1) / 2, z: (r.z0 + r.z1) / 2, w: r.u1 - r.u0, d: r.z1 - r.z0, R: r };
    });
    if (p === 2) {
      // takterrasserna på båda sidor om den indragna takvåningen
      [[Z3B, D, 'Takterrass'], [0, Z3A, 'Terrass mot gatan']].forEach(([z0, z1, namn]) => {
        const R = { plan: 2, namn, u0: 0.15, u1: B - 0.15, z0: z0 + 0.1, z1: z1 - 0.1 };
        rum.push({ namn, yta: (R.u1 - R.u0) * (R.z1 - R.z0), x: B / 2, z: (z0 + z1) / 2, w: R.u1 - R.u0, d: R.z1 - R.z0, R: Object.assign(R, { terrass: true }) });
      });
    }
    // U-trappan: två lopp längs u och vändplanet vid gaveln (radhus-inne.js)
    const tr = RD.RUM.find((r) => r.plan === Math.min(p, 1) && r.namn === 'Trappa');
    let trappa = null;
    if (tr) {
      const linjer = [], zm = (tr.z0 + tr.z1) / 2;
      for (let u = tr.u0 + 0.7; u < tr.u1 - 0.05; u += 0.26) { linjer.push([[u, tr.z0 + 0.05], [u, zm - 0.03]]); linjer.push([[u, zm + 0.03], [u, tr.z1 - 0.05]]); }
      linjer.push([[tr.u0 + 0.7, zm], [tr.u1 - 0.05, zm]]);
      trappa = { yta: { x0: tr.u0 + 0.05, x1: tr.u1 - 0.05, z0: tr.z0 + 0.05, z1: tr.z1 - 0.05 }, linjer };
    }
    const ut = 0.85;
    const matt = [
      { a: [0, -ut], b: [B, -ut], text: sv(B, 2) + ' m', ut: [0, -0.55] },
      { a: [B + ut, 0], b: [B + ut, D], text: sv(D, 2) + ' m', ut: [0.75, 0] },
    ];
    return (P.data[p] = { vaggar, nOrdning: vaggar.length, glas, rum, matt, trappa });
  }
  // läget rakt ovanifrån: huset mitt i den fria ytan (bilden minus korten, verktygsraden och foten);
  // på en liggande skärm vrids huset ett kvarts varv om det blir tydligt större så
  function planTopp(p) {
    const W = v.W || innerWidth, H = v.H || innerHeight, r0 = rot.getBoundingClientRect();
    const fyrk = (sel) => { const e = rot.querySelector(sel); if (!e || e.closest('[hidden]')) return null; const r = e.getBoundingClientRect(); return r.width > 1 ? r : null; };
    let mL = 14, mR = 14, mT = 14, mB = 14;
    const vk = fyrk('.hus3d__verktyg'), kort = fyrk('.hus3d__topp'), fot = fyrk('.hus3d__fot');
    if (vk) mR = Math.max(mR, r0.right - vk.left + 10);
    if (kort) mT = Math.max(mT, kort.bottom - r0.top + 10);
    if (fot) mB = Math.max(mB, r0.bottom - fot.top + 10);
    if (W < 560) mL = Math.max(mL, mR * 0.35);
    const fW = Math.max(120, W - mL - mR), fH = Math.max(120, H - mT - mB);
    const { B, D } = RD, M = 2.3;
    const sP = Math.min(fW / (B + M), fH / (D + M)), sL = Math.min(fW / (D + M), fH / (B + M));
    const ligg = sL > sP * 1.12, s = Math.max(3, ligg ? sL : sP);
    const halv = H / (2 * s);
    // vridningen närmast kamerans nuvarande (inget onödigt varv); vattnet uppåt eller åt höger
    pS.setFromVector3(pV.copy(k.position).sub(v.styr.target));
    const kand = ligg ? [-Math.PI / 2, Math.PI / 2] : [Math.PI, 0];
    const avst = (a) => { let d = a - pS.theta; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };
    const theta = avst(kand[0]) <= avst(kand[1]) + 0.35 ? kand[0] : kand[1];
    const e = A.enhet(v), upp = V3(-Math.sin(theta), 0, -Math.cos(theta)), hoger = V3(Math.cos(theta), 0, -Math.sin(theta));
    const cx = mL + fW / 2 - W / 2, cy = mT + fH / 2 - H / 2;
    const mal = V3(e.x0 + B / 2, GOLV[p] + SNITT_H, D / 2).addScaledVector(hoger, -cx / s).addScaledVector(upp, cy / s);
    return { mal, theta, phi: 0.0007, halv, fov: P.fov };
  }
  function planKam(e) {
    const a = P.A, b = P.B; if (!a || !b) return;
    let dth = b.theta - a.theta; if (dth > Math.PI) dth -= Math.PI * 2; if (dth < -Math.PI) dth += Math.PI * 2;
    const fov = a.fov + (b.fov - a.fov) * e, halv = a.halv * Math.pow(b.halv / a.halv, e);
    v.styr.target.lerpVectors(a.mal, b.mal, e);
    pS.set(halv / Math.tan(THREE.MathUtils.degToRad(fov) / 2), a.phi + (b.phi - a.phi) * e, a.theta + dth * e);
    k.position.setFromSpherical(pS).add(v.styr.target);
    if (Math.abs(k.fov - fov) > 1e-4) { k.fov = fov; k.updateProjectionMatrix(); }
    k.lookAt(v.styr.target); k.updateMatrixWorld();
  }
  const snittPlan = () => A.snitt(P.plan)[0];
  const LUTA = Math.tan(THREE.MathUtils.degToRad(11)), LUTA_UT = (RD.B / 2) + (RD.D / 2);
  function satKlipp(c, f = 0) {
    const e = A.enhet(v), s = LUTA * f, d = P.d || V3(0, 0, 1);
    satSnitt(c, s, d, e.x0 + RD.B / 2, RD.D / 2);
    const lagst = c - s * (Math.abs(d.x) * RD.B / 2 + Math.abs(d.z) * RD.D / 2);
    const I = v.inneMod;
    if (I && I.vaningar) I.vaningar.forEach((vn, i) => { const syns = i <= P.plan || lagst > GOLV[i] - 0.4; if (vn.grupp.visible !== syns) vn.grupp.visible = syns; });
  }
  const planGa = {
    kan() {
      if (!v.inneMod) { v.bradska = true; return false; }
      if (!v.planKlar) { v.bradska = true; if (!P.varmar) { P.varmar = true; A.varmPlan(v).catch(() => {}); } return false; }
      return !v.anim && !v.sprang;
    },
    ga() {
      if (v.planVy) { P.rikt = 1; P.mot = null; return; }
      const k0 = k.fov;
      v.flygning = null; v.glid = null; v.iFramVy = false;
      const inne = v.inne;
      P.retur = inne ? { inne: true, plan: v.plan } : { inne: false };
      P.plan = inne ? v.plan : 0;
      if (inne) { v.inne = false; v.inneLage = false; rot.classList.remove('inne'); v.karta.visa(false); }
      else A.visaInne(v);
      A.styrInne(v, false);
      k.fov = k0; k.updateProjectionMatrix();
      v.styr.enabled = false;
      v.planVy = { plan: P.plan, retur: P.retur };
      rot.classList.add('planvy');
      rot.querySelector('.hus3d__rum').hidden = true;
      rot.querySelector('.hus3d__plan').hidden = false;
      A.satPlanKnappar(v, P.plan); v.plan = P.plan;
      P.A = pose(); P.B = planTopp(P.plan);
      // inifrån: vridpunkten 3 m framför ögat, så att kameran lyfter i en båge upp genom (det bortsvepta) innertaket
      // i stället för att vrida sig ned mot närmaste bänk; snittet sveper fortare
      if (inne) {
        const f = k.getWorldDirection(V3()), mal = k.position.clone().addScaledVector(f, 3);
        pS.setFromVector3(pV.copy(k.position).sub(mal));
        P.A = { mal, theta: pS.theta, phi: pS.phi, halv: 3 * Math.tan(THREE.MathUtils.degToRad(k.fov) / 2), fov: k.fov };
      }
      P.kv = inne ? [0, 0.3] : [0.06, 0.5];
      // snittet sveper ned från taket (inifrån: från strax över ögat)
      // lutningen följer blicken: den bortre kanten sveps först, kanten vandrar mot betraktaren
      k.getWorldDirection(P.d = V3()); P.d.y = 0; if (P.d.lengthSq() < 1e-4) P.d.set(0, 0, 1); P.d.normalize();
      const PL = RD.PLAN[P.plan], bas = inne ? PL.golv + PL.takhojd + 0.03 : RD.TAK.nock + 0.4;
      const topp = bas + LUTA * LUTA_UT;
      P.topp = topp; P.klipp.satt(GOLV[P.plan] + SNITT_H);
      v.renderer.clippingPlanes = []; planKlippMat(v, true, THREE, RD); satKlipp(topp, 1);
      lager.satt(planData(P.plan)); lager.ut = 1; P.ritT.satt(1);
      P.t = 0; P.fart = 0; P.rikt = 1; P.mot = null;
    },
    lamna(mot) {
      if (!v.planVy) return;
      if (P.rikt > 0 && P.t >= 1) { const a = P.A; P.B = pose(); P.A = a; }
      // mot rundturen: ned i vardagsrummet direkt i stället för tillbaka och in genom dörren
      if (mot === 'tur' && P.t > 0.6 && !lugn) {
        const R = RD.RUM.find((r) => r.plan === 0 && r.namn === 'Vardagsrum');
        if (R) { P.plan = 0; A.planTillRum(v, 0, R); return; }
      }
      P.rikt = -1; v.styr.enabled = false;
    },
    borta() { return !v.planVy; },
    lamnar() { return !!v.planVy && P.rikt < 0; },
    // allt återställs direkt (andra delar av visaren tar över kameran)
    tvinga() {
      if (!v.planVy) return;
      const retur = P.retur;
      stadaPlan();
      if (retur && retur.inne) { P.t = 0; planKam(0); A.bliInne(v, retur.plan); }
      else A.bliUte(v);
      v.styr.enabled = true;
    },
    steg(dt) {
      if (!v.planVy) return;
      const rikt = P.rikt;
      const tau = P.fart * rikt < 0 ? 0.16 : 0.08;
      P.fart += (rikt - P.fart) * (1 - Math.exp(-dt / tau));
      if (P.t === 0 && rikt > 0 && P.fart < 0.5) P.fart = 1;
      const T = lugn ? 0.2 : (P.fart >= 0 ? PLAN_IN : PLAN_UT);
      const fore = P.t;
      P.t = klam(P.t + P.fart * dt / T, 0, 1);
      const rör = P.t !== fore || (P.t > 0 && P.t < 1);
      if (rör) planKam(inUt(del(P.t, 0, 0.6)));
      // snittet: från toppen ned till våningens snitthöjd (som glider vid byte av våning)
      P.klipp.steg(dt);
      const kv = inUt(del(P.t, P.kv[0], P.kv[1]));
      satKlipp(P.topp + (P.klipp.x - P.topp) * kv, 1 - kv);
      if (P.t >= 1 && rikt > 0 && !v.styr.enabled) {
        v.styr.enabled = true;
        const r = k.position.distanceTo(v.styr.target);
        v.styr.minDistance = r * 0.4; v.styr.maxDistance = r * 1.8; v.styr.minPolarAngle = 0; v.styr.maxPolarAngle = Math.PI * 0.32;
      }
      if (P.t <= 0 && rikt < 0) {
        const retur = P.retur;
        stadaPlan();
        if (retur && retur.inne) { planKam(0); A.bliInne(v, retur.plan); }
        else { A.bliUte(v); planKam(0); }
        v.styr.enabled = true;
      }
    },
  };
  function stadaPlan() {
    v.planVy = null; P.rikt = 0; P.fart = 0; P.t = 0;
    lager.gom();
    rot.classList.remove('planvy');
    v.renderer.clippingPlanes = []; planKlippMat(v, false, THREE, RD);
    const I = v.inneMod;
    if (I) { I.vaningar && I.vaningar.forEach((vn) => { vn.grupp.visible = true; }); if (I.yttak) I.yttak.visible = true; }
  }
  // våningsbyte i planen: snittet glider, kameran följer med i höjd och ritningen ritas om
  function vaning(p) {
    if (!v.planVy || p === P.plan) return;
    const fore = P.plan;
    P.plan = p; v.plan = p; v.planVy.plan = p; A.satPlanKnappar(v, p);
    A.snitt(p);   // samma plan, ny höjd sätts av satKlipp
    P.klipp.fart = 9; P.klipp.m = GOLV[p] + SNITT_H;
    if (p > fore) P.klipp.satt(P.klipp.x);   // uppåt: våningarna ovanför syns innan snittet når dem
    lager.satt(planData(p)); P.ritT.satt(0.34); P.ritT.m = 1;
    const dy = GOLV[p] - GOLV[fore];
    if (P.B) P.B.mal.y += dy;
    if (P.t >= 1 && P.rikt > 0) A.flyg(v, k.position.clone().setY(k.position.y + dy), v.styr.target.clone().setY(v.styr.target.y + dy), 700);
  }
  function planRam() {
    if (!v.planVy) return;
    const W = v.W, H = v.H, e = A.enhet(v), y = P.klipp.x, pt = pP;
    const proj = (x, z, ut) => { pt.set(e.x0 + x, y, z).project(k); ut[0] = (pt.x * 0.5 + 0.5) * W; ut[1] = (-pt.y * 0.5 + 0.5) * H; };
    try { lager.rita(proj, Math.min(P.t, P.ritT.x), W, H); } catch (x) { console.warn('planvy', x); }
  }

  /* ================= Ta isär ================= */
  const SP = { glid: new Glid(0, 0.55, 0.9, 0.1), mal: 1, nr: 0, laddar: false, flog: 0 };
  function sprangVy() {
    const e = A.enhet(v), mx = (e.x0 + e.x1) / 2, kk = Math.max(1, Math.pow(0.95 / k.aspect, 0.6)), mal = V3(mx, k.aspect < 1 ? 6.2 : 9.4, RD.D / 2);
    return [mal.clone().add(V3(0.52, 0.36, 0.77).normalize().multiplyScalar(36 * kk)), mal];
  }
  const sprangGa = {
    kan() { if (!v.inneMod) { v.bradska = true; return false; } return !v.anim && !v.planVy; },
    ga() {
      if (v.sprang) {
        SP.glid.m = SP.mal || 1;
        if (SP.flog !== 1) { SP.flog = 1; const [pos, mal] = sprangVy(); A.flyg(v, pos, mal, 1400, 0, { fov: A.fovUte(v) }); }
        etikett('sprang', 'Sätt ihop');
        return;
      }
      if (v.inne) inom(() => A.gaUt(v, true));
      if (v.guide) v.guide.stang();
      SP.flog = 1; SP.mal = 1;
      { const [pos, mal] = sprangVy(); A.flyg(v, pos, mal, 1500, 0, { fov: A.fovUte(v) }); }
      if (SP.laddar) return;
      SP.laddar = true;
      A.varmSprang(v).then((Sm) => {
        SP.laddar = false;
        if (S.lage !== 'sprang' || v.sprang) return;
        if (!Sm) { A.toast(v, 'Ta isär kommer snart'); S.lage = S.mal = 'fri'; synka(); return; }
        if (!v.oppen || v.inne || v.planVy) { S.lage = S.mal = 'fri'; synka(); return; }
        startaSprang(Sm);
      }, () => { SP.laddar = false; S.lage = S.mal = 'fri'; synka(); });
    },
    lamna() {
      if (!v.sprang) { S.lage = 'fri'; return; }
      SP.glid.m = 0;
      // mot planlösningen: huset sätts ihop där kameran är, planens åkning tar sedan vid
      if (SP.flog !== -1) {
        SP.flog = -1;
        if (S.mal !== 'plan') { const e = A.enhet(v), [pos, mal] = A.framVy(v, (e.x0 + e.x1) / 2); A.flyg(v, pos, mal, 1700, 1.5, { fov: A.fovUte(v) }); }
      }
      etikett('sprang', 'Ta isär');
    },
    borta() { return !v.sprang; },
    lamnar() { return !!v.sprang && SP.flog === -1; },
    tvinga() { if (v.sprang) { try { v.sprang.S.satT(0); } catch (e) { /* */ } stadaSprang(); } },
    steg(dt) {
      const s = v.sprang; if (!s) return;
      // reglaget (eller något annat) har satt t direkt: glidet tar över därifrån
      if (Math.abs(s.t - SP.glid.x) > 1e-6) { SP.glid.satt(s.t); SP.mal = s.t; }
      const g = SP.glid;
      if (lugn) g.satt(g.m);
      const rorde = g.steg(dt);
      s.t = g.x; s.mal = g.m;
      s.t0 = rorde ? 0 : undefined;   // hus3d ritar om skuggan varje bild medan delarna rör sig
      if (rorde) { try { s.S.satT(g.x); } catch (e) { console.warn(e); } }
      const inp = v.sprangInp; if (inp && document.activeElement !== inp) inp.value = Math.round(g.x * 1000);
      const st = v.sprangKnappar || [];
      if (st.length && s.vald !== Math.round(g.x * 100)) { s.vald = Math.round(g.x * 100); let b = null; st.forEach((x) => { if (+x.dataset.t <= g.x + 0.02) b = x; }); st.forEach((x) => x.classList.toggle('vald', x === b)); }
      if (g.vilar && g.x <= 0 && S.mal !== 'sprang') stadaSprang();
    },
  };
  function startaSprang(Sm) {
    const e = A.enhet(v);
    if (SP.nr && SP.nr !== v.nr) { const [pos, mal] = sprangVy(); A.flyg(v, pos, mal, 1200, 0, { fov: A.fovUte(v) }); }
    SP.nr = v.nr; void e;
    v.sprang = { t: 0, mal: 1, S: Sm };
    SP.glid.satt(0); SP.glid.m = SP.mal || 1;
    try { Sm.starta(v.nr); } catch (x) { console.warn(x); }
    const panel = rot.querySelector('.hus3d__sprang'), steg = panel.querySelector('.hus3d__sprang-steg');
    steg.innerHTML = (Sm.steg || []).map((s, i) => `<button type="button" data-t="${s.t}" style="--i:${i}" title="${s.text || ''}">${s.namn}</button>`).join('');
    v.sprangKnappar = [...steg.querySelectorAll('button')]; v.sprangInp = panel.querySelector('input');
    panel.hidden = false; requestAnimationFrame(() => { if (v.sprang) panel.classList.add('syns'); });
    rot.classList.add('sprangvy');
    etikett('sprang', 'Sätt ihop');
    const lapp = rot.querySelector('.hus3d__etiketter'); lapp.innerHTML = '';
    v.etiketter = (Sm.etiketter || []).map((et, i) => {
      const s = document.createElement('span'); s.className = 'hus3d__lapp hus3d__lapp--sprang dold'; s.textContent = et.text; s.style.setProperty('--i', i);
      lapp.appendChild(s); return { el: s, p: et.punkt, n: et.normal, fran: et.fran ?? 0, syns: false };
    });
    lapp.classList.add('syns');
  }
  function stadaSprang() {
    const s = v.sprang; if (!s) return;
    try { s.S.stoppa(); } catch (e) { console.warn(e); }
    v.sprang = null; v.etiketter = null; SP.flog = 0;
    const panel = rot.querySelector('.hus3d__sprang'); panel.classList.remove('syns');
    setTimeout(() => { if (!v.sprang) panel.hidden = true; }, 360);
    rot.classList.remove('sprangvy');
    etikett('sprang', 'Ta isär');
    const lapp = rot.querySelector('.hus3d__etiketter'); lapp.classList.remove('syns');
    setTimeout(() => { if (!v.sprang && !v.planVy) lapp.innerHTML = ''; }, 420);
    if (!v.inne && !v.planVy && !v.anim && !v.inneLage) A.doljInne(v);
    if (S.lage === 'sprang') S.lage = 'fri';
  }
  function sprangMal(t) {
    if (!v.sprang) return;
    t = klam(+t || 0, 0, 1);
    SP.mal = t; SP.glid.m = t;
    if (S.mal !== 'sprang') { S.mal = 'sprang'; synka(); }
  }

  /* ================= Rundturen ================= */
  const TUR_LISTA = ['vardagsrum', 'kok', 'entre', 'plan2', 'sovrum', 'takvaning', 'terrass'];
  const TUR_TEXT = {
    vardagsrum: ['Vardagsrum', 'Glasparti mot terrassen och fjärden'],
    kok: ['Kök och matplats', 'Öppet mot vardagsrummet'],
    entre: ['Entré', 'Hall med garderober mot gatan'],
    plan2: ['Övre plan', 'Hallen mellan sovrummen'],
    sovrum: ['Sovrum', 'Mot gatan, med garderob'],
    takvaning: ['Takvåning', 'Allrum under det låga taket'],
    terrass: ['Takterrass', 'Utsikt över kajen och vattnet'],
  };
  const TU = { fas: '', t: 0, T: 0, fart: 0, paus: false, bana: null, stopp: [], namn: -1 };
  const turEl = document.createElement('div');
  turEl.className = 'hus3d__tur glas'; turEl.hidden = true; turEl.setAttribute('role', 'status'); turEl.setAttribute('aria-live', 'polite');
  turEl.innerHTML = '<div class="hus3d__tur-text"><b></b><span></span></div><button type="button" class="hus3d__tur-paus" aria-label="Pausa rundturen" aria-keyshortcuts="Space"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="paus" d="M9 6v12M15 6v12"/><path class="spela" d="M8.5 6.2v11.6L18 12z"/></svg></button><button type="button" class="hus3d__tur-stang" aria-label="Avsluta rundturen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button><i class="hus3d__tur-tid" aria-hidden="true"></i>';
  rot.appendChild(turEl);
  const turB = turEl.querySelector('.hus3d__tur-text b'), turS = turEl.querySelector('.hus3d__tur-text span'), turTid = turEl.querySelector('.hus3d__tur-tid'), turPaus = turEl.querySelector('.hus3d__tur-paus');
  turPaus.addEventListener('click', () => pausa(!TU.paus));
  turEl.querySelector('.hus3d__tur-stang').addEventListener('click', () => { S.mal = 'fri'; synka(); });
  function visaTurText(rubrik, under) {
    turEl.hidden = false;
    if (turB.textContent === rubrik && turS.textContent === under) { requestAnimationFrame(() => turEl.classList.add('syns')); return; }
    turEl.classList.add('byt');
    clearTimeout(turEl._t);
    turEl._t = setTimeout(() => { turB.textContent = rubrik; turS.textContent = under; turEl.classList.remove('byt'); }, turEl.classList.contains('syns') ? 160 : 0);
    requestAnimationFrame(() => turEl.classList.add('syns'));
  }
  function gomTurText() { turEl.classList.remove('syns', 'paus'); clearTimeout(turEl._g); turEl._g = setTimeout(() => { if (!turEl.classList.contains('syns')) turEl.hidden = true; }, 380); }
  function pausa(pa) {
    if (S.lage !== 'tur' || TU.fas !== 'kor') return;
    TU.paus = pa; turEl.classList.toggle('paus', pa);
    turPaus.setAttribute('aria-label', pa ? 'Fortsätt rundturen' : 'Pausa rundturen');
  }
  const turGa = {
    kan() { if (!v.inneMod || !v.inneMod.vyer) { v.bradska = true; return false; } return !v.anim && !v.planVy && !v.sprang; },
    ga() {
      if (TU.fas) return;
      TU.paus = false; turEl.classList.remove('paus');
      v.tur = { stopp: false };
      rot.classList.add('turvy');
      if (v.inne) { borja(); return; }
      TU.fas = 'in';
      visaTurText('Rundtur', 'Vi går in genom terrassdörren');
      const pr = inom(() => A.gaIn(v, v.via || 'terrass'));
      Promise.resolve(pr).then((ok) => {
        if (S.lage !== 'tur' || TU.fas !== 'in') return;
        if (ok === false || !v.inne) { S.mal = 'fri'; turGa.tvinga(); synka(); return; }
        borja();
      });
    },
    lamna() { turGa.tvinga(); },
    borta() { return !TU.fas; },
    lamnar() { return false; },
    tvinga() {
      if (!TU.fas && !v.tur) return;
      TU.fas = ''; TU.bana = null; v.tur = null;
      rot.classList.remove('turvy');
      gomTurText();
      if (v.inne) { A.satKamera(v, k.position.clone(), v.styr.target.clone().sub(k.position).normalize(), null, true); A.byggRumKnappar(v); A.satPlanKnappar(v, v.plan); }
      if (S.lage === 'tur') S.lage = 'fri';
      if (S.mal === 'tur') S.mal = 'fri';
      synka();
    },
    steg(dt) {
      if (TU.fas && v.guide && v.guide.oppen) v.guide.stang();   // guiden skymmer inte rundturens text
      if (TU.fas !== 'kor' || !TU.bana) return;
      if (v.anim || !v.inne) { turGa.tvinga(); return; }
      TU.fart += ((TU.paus ? 0 : 1) - TU.fart) * (1 - Math.exp(-dt / 0.28));
      TU.t = Math.min(TU.T, TU.t + TU.fart * dt * (lugn ? 4 : 1));
      evalTur(TU.t);
      turTid.style.transform = `scaleX(${(TU.t / TU.T).toFixed(4)})`;
      if (TU.t >= TU.T) { S.mal = 'fri'; turGa.tvinga(); }
    },
  };
  // banan: från där man står genom alla rummen (vägarna och trappan från gången), en enda kurva
  function borja() {
    const I = v.inneMod, vy = I.vyer, e = A.enhet(v);
    const namn = TUR_LISTA.filter((n) => vy[n]);
    const P0 = k.position.clone();
    let plan = v.plan, fran = A.lokal(v, P0);
    const pkt = [P0], stopp = [];
    namn.forEach((n, i) => {
      const q = vy[n], pl = A.VY_PLAN[n] ?? 0, till = { x: q.pos.x, z: q.pos.z, y: q.pos.y ?? GOLV[pl] + A.OGA };
      const R = A.rutt(plan, fran, pl, till);
      const varld = V3(till.x + e.x0, till.y, till.z);
      if (i === 0 && varld.distanceTo(P0) < 1.2) { stopp.push({ n, p: P0, plan: pl, nara: true }); plan = pl; fran = till; return; }
      const trapp = R.some((x) => x.trapp);
      R.slice(1, -1).forEach((x) => pkt.push(V3(x.x + e.x0, x.y, x.z)));
      pkt.push(varld);
      stopp.push({ n, p: varld, plan: pl, trapp });
      plan = pl; fran = till;
    });
    const B = A.bana(pkt);
    const knut = [[0, 0]];
    let t = 0, fForra = 0;
    const r0 = v.styr.target.clone().sub(P0).normalize();
    stopp.forEach((s, i) => {
      const f = s.nara ? 0 : B.fVid(s.p);
      const L = Math.max(0, f - fForra) * B.L;
      const resa = s.nara ? 0 : Math.max(1.8, 0.9 + L / (s.trapp ? 0.5 : 0.8));
      s.fram = t + resa; s.f = f;
      const mal = vy[s.n].mal;
      s.rikt = V3(mal.x + e.x0, mal.y, mal.z).sub(s.p).normalize();
      s.lamna = s.fram + (i === stopp.length - 1 ? 2.2 : 2.8);
      if (s.fram > t) knut.push([s.fram, f]);
      knut.push([s.lamna, f + (i === stopp.length - 1 ? 0 : 1e-6)]);
      t = s.lamna; fForra = f;
    });
    TU.T = t; TU.t = 0; TU.fart = 1; TU.bana = B; TU.takt = A.takt(knut); TU.stopp = stopp; TU.r0 = r0; TU.namn = -1;
    TU.fas = 'kor';
    v.styr.enabled = true;
  }
  const tPos = V3(), tFram = V3(), tR = V3(), tR2 = V3(), UPP = V3(0, 1, 0);
  function evalTur(t) {
    const B = TU.bana, st = TU.stopp, f = TU.takt(t);
    B.punkt(f, tPos);
    B.punkt(Math.min(1, f + 2.0 / B.L), tFram);
    tFram.sub(tPos);
    if (tFram.lengthSq() < 1e-6) tFram.copy(st[st.length - 1].rikt);
    tFram.y *= 0.5; tFram.normalize(); tFram.y -= 0.07; tFram.normalize();
    // stoppet före och efter: blicken vrids mot rummet nära stoppen (femtegradsform via mjuk)
    let i = 0; while (i < st.length && st[i].fram <= t) i++;
    const fore = i > 0 ? st[i - 1] : null, nasta = i < st.length ? st[i] : null;
    const rForeT = fore ? fore.lamna : 0, rFore = fore ? fore.rikt : TU.r0;
    let wF = 1 - mjuk(del(t, rForeT, rForeT + 1.3));
    if (fore && t < fore.lamna) wF = 1;
    const wN = nasta ? mjuk(del(t, nasta.fram - 1.5, nasta.fram)) : 0;
    A.riktMellan(tFram, rFore, wF, tR);
    if (nasta) A.riktMellan(tR, nasta.rikt, wN, tR2); else tR2.copy(tR);
    // en lugn vridning medan man står kvar i rummet
    if (fore && t < fore.lamna) { const a = 0.11 * Math.sin(Math.PI * del(t, fore.fram, fore.lamna)); tR2.applyAxisAngle(UPP, a); }
    A.satKamera(v, tPos, tR2, A.fovInne(v), true);
    const y = tPos.y - A.OGA, p = y > (GOLV[1] + GOLV[2]) / 2 ? 2 : y > (GOLV[0] + GOLV[1]) / 2 ? 1 : 0;
    if (p !== v.plan) { v.plan = p; A.satPlanKnappar(v, p); }
    // texten: rummet man är på väg till eller står i
    const vis = fore && t < fore.lamna ? i - 1 : Math.min(st.length - 1, i);
    if (vis !== TU.namn && vis >= 0) {
      TU.namn = vis;
      const [rub, under] = TUR_TEXT[st[vis].n] || [st[vis].n, ''];
      visaTurText(rub, `${under} · ${vis + 1} av ${st.length}`);
    }
  }

  /* ================= Kväll ================= */
  const inpTid = rot.querySelector('.hus3d__tid input'), utTid = rot.querySelector('.hus3d__tid output');
  const N = { glid: new Glid(+inpTid.value, 600, 2400, 0.07), pa: +inpTid.value > 1140, dag: 780, egen: false };
  const KVALL = 1290;
  function nattVaxla(pa = !N.pa) {
    if (pa === N.pa && !N.glid.vilar) return;
    if (pa && !N.pa) N.dag = N.glid.x <= 1140 ? N.glid.m <= 1140 ? N.glid.m : N.glid.x : 780;
    N.pa = pa;
    const mal = pa ? KVALL : (N.dag <= 1140 ? N.dag : 780);
    const d = Math.abs(mal - N.glid.x);
    N.glid.fart = Math.max(200, d / (lugn ? 0.05 : 0.62)); N.glid.acc = N.glid.fart / (lugn ? 0.02 : 0.28);
    N.glid.m = mal;
    synka();
  }
  function nattSteg(dt) {
    if (!N.glid.steg(dt)) return;
    const m = N.glid.x;
    A.satTid(v, m / 60);
    inpTid.value = Math.round(m);
    const h = Math.floor(m / 60), mi = Math.floor(m - h * 60);
    utTid.textContent = String(h).padStart(2, '0') + ':' + String(Math.round(mi / 5) * 5 % 60).padStart(2, '0');
  }
  inpTid.addEventListener('input', () => {
    // man drar i tidsreglaget: kvällen följer handen
    N.glid.satt(+inpTid.value); N.pa = +inpTid.value > 1140; setTimeout(synka, 0);
  });

  /* ================= Ren vy ================= */
  let tittTimer = 0;
  function renVaxla(pa = !S.ren) {
    S.ren = pa; rot.classList.toggle('ren', pa);
    if (!pa) { rot.classList.remove('titt'); clearTimeout(tittTimer); }
    synka();
  }
  function titt() {
    if (!S.ren) return;
    rot.classList.add('titt'); clearTimeout(tittTimer);
    tittTimer = setTimeout(() => rot.classList.remove('titt'), 2400);
  }
  rot.addEventListener('pointermove', (e) => { if (S.ren && e.pointerType === 'mouse' && !e.buttons) titt(); });
  let tryck = null;
  rot.addEventListener('pointerdown', (e) => { tryck = { x: e.clientX, y: e.clientY }; });
  rot.addEventListener('pointerup', (e) => { if (S.ren && e.pointerType !== 'mouse' && tryck && Math.hypot(e.clientX - tryck.x, e.clientY - tryck.y) < 10) titt(); tryck = null; });

  /* ================= Helskärm ================= */
  const helEl = rot;
  const kanHel = !!(helEl.requestFullscreen || helEl.webkitRequestFullscreen) && document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false;
  if (!kanHel && knapp('hel')) knapp('hel').hidden = true;
  const arHel = () => (document.fullscreenElement || document.webkitFullscreenElement) === helEl;
  function helVaxla() {
    if (arHel()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch?.(() => {}); return; }
    try {
      const p = (helEl.requestFullscreen || helEl.webkitRequestFullscreen).call(helEl, { navigationUI: 'hide' });
      if (p && p.catch) p.catch(() => A.toast(v, 'Helskärm stöds inte här'));
    } catch (e) { A.toast(v, 'Helskärm stöds inte här'); }
  }
  const helByte = () => {
    // storleken sätts om direkt (ingen utsträckt bild en ruta), planen ramas in på nytt
    v.storlek && v.storlek();
    synka();
  };
  document.addEventListener('fullscreenchange', helByte);
  document.addEventListener('webkitfullscreenchange', helByte);
  addEventListener('resize', () => {
    lager.matOm();
    if (!v.planVy || !v.oppen) return;
    clearTimeout(P.omT);
    P.omT = setTimeout(() => {
      if (!v.planVy) return;
      const B = planTopp(P.plan);
      if (P.t >= 1 && P.rikt > 0) {
        pS.set(B.halv / Math.tan(THREE.MathUtils.degToRad(B.fov) / 2), B.phi, B.theta);
        A.flyg(v, B.mal.clone().add(V3().setFromSpherical(pS)), B.mal, 600, 0, { fov: B.fov });
      }
      if (P.rikt > 0) P.B = B;
    }, 120);
  });

  /* ================= Tillståndsmaskinen ================= */
  const M = { plan: planGa, sprang: sprangGa, tur: turGa };
  function tick() {
    for (let varv = 0; varv < 3; varv++) {
      if (S.lage !== 'fri') {
        const c = M[S.lage];
        // självläkning: planläget utan planvy (någon annan släppte den) börjar om från fri
        if (S.lage === 'plan' && !v.planVy) { S.lage = 'fri'; synka(); continue; }
        if (S.mal === S.lage) { if (c.lamnar()) { c.ga(); synka(); } return; }
        if (c.borta()) { S.lage = 'fri'; synka(); continue; }
        c.lamna(S.mal);
        if (c.borta()) { S.lage = 'fri'; synka(); continue; }
        return;
      }
      if (S.mal === 'fri') return;
      const n = M[S.mal];
      if (!n.kan()) return;
      S.lage = S.mal; n.ga(); synka();
      return;
    }
  }
  // knapparnas läge: tryckt = önskat läge; "byter" medan övergången pågår
  function synka() {
    const sat = (n, pa, byter) => {
      const b = knapp(n); if (!b) return;
      b.setAttribute('aria-pressed', String(!!pa)); b.classList.toggle('pa', !!pa); b.classList.toggle('byter', !!byter);
    };
    sat('plan', S.mal === 'plan', S.mal === 'plan' ? S.lage !== 'plan' || P.t < 1 : S.lage === 'plan');
    sat('sprang', S.mal === 'sprang', S.lage !== S.mal && (S.lage === 'sprang' || S.mal === 'sprang'));
    sat('tur', S.mal === 'tur', S.mal === 'tur' && TU.fas !== 'kor');
    sat('natt', N.pa, !N.glid.vilar);
    sat('ren', S.ren, false);
    sat('hel', arHel(), false);
    etikett('natt', N.pa ? 'Dag' : 'Kväll');
    etikett('ren', S.ren ? 'Visa allt' : 'Ren vy');
    etikett('hel', arHel() ? 'Lämna helskärm' : 'Helskärm');
    etikett('tur', S.mal === 'tur' ? 'Avsluta rundtur' : 'Rundtur');
  }
  let forraByter = '';
  function ram(nu, dt) {
    try {
      tick();
      planGa.steg(dt);
      // planTillRum släppte planen: lådan tas bort när kameran har landat i rummet
      if (KL && KL.pa && !v.planVy && !v.flygning && !v.anim) planKlippMat(v, false, THREE, RD);
      sprangGa.steg(dt);
      turGa.steg(dt);
      nattSteg(dt);
      planRam();
      if (P.ritT.steg(dt) && v.planVy) { /* ritningen ritas om efter våningsbyte */ }
      const b = S.lage + S.mal + (P.t >= 1) + TU.fas + N.glid.vilar;
      if (b !== forraByter) { forraByter = b; synka(); }
    } catch (e) { console.warn('verktyg', e); }
  }

  // tangenter: mellanslag pausar rundturen, Esc lämnar ren vy först; i ren vy tar en tangent fram knapparna
  addEventListener('keydown', (e) => {
    if (!v.oppen) return;
    const t = e.target, skriv = t && t.tagName === 'INPUT' && t.type !== 'range';
    if (S.ren && e.key !== 'Escape' && e.key.toLowerCase() !== 'h') titt();
    if (e.key === 'Escape' && S.ren && S.lage === 'fri' && S.mal === 'fri' && !v.anim) { e.stopImmediatePropagation(); renVaxla(false); return; }
    if (skriv || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && S.lage === 'tur' && TU.fas === 'kor' && !(t && (t.tagName === 'BUTTON' || t.tagName === 'INPUT'))) { e.preventDefault(); e.stopImmediatePropagation(); pausa(!TU.paus); }
  }, true);
  // hjulet inne medan rundturen går: den avbryts (hjulet tar ett kliv)
  v.renderer.domElement.addEventListener('wheel', () => { if (S.lage === 'tur') { S.mal = 'fri'; turGa.tvinga(); } }, { passive: true, capture: true });

  synka();

  /* ================= Utåt ================= */
  return {
    get lage() { return S.lage; },
    get mal() { return S.mal; },
    tillstand() { return { lage: S.lage, mal: S.mal, planT: P.t, sprangT: v.sprang ? v.sprang.t : 0, tur: TU.fas, natt: N.pa, tid: N.glid.x, ren: S.ren, hel: arHel(), klipp: v.renderer.clippingPlanes.length + (KL && KL.pa ? 1 : 0) }; },
    vaxla(n) {
      if (n === 'natt') return nattVaxla();
      if (n === 'ren') return renVaxla();
      if (n === 'hel') return helVaxla();
      if (!M[n]) return;
      S.mal = S.mal === n ? 'fri' : n;
      if (n === 'tur' && S.mal === 'fri') turGa.tvinga();
      synka(); tick();
    },
    // lämna ett läge: tyst = direkt (en annan del av visaren tar över), annars mjukt
    lamna(n, tyst = false) {
      if (S.internt) return Promise.resolve();
      if (n === 'tur') { if (S.mal === 'tur' || S.lage === 'tur') { S.mal = 'fri'; turGa.tvinga(); } return Promise.resolve(); }
      const c = M[n]; if (!c) return Promise.resolve();
      if (S.mal === n) S.mal = 'fri';
      if (tyst) { c.tvinga(); if (S.lage === n) S.lage = 'fri'; synka(); return Promise.resolve(); }
      synka(); tick();
      return new Promise((r) => { const f = () => (c.borta() || S.mal === n ? r() : requestAnimationFrame(f)); f(); });
    },
    vaning,
    sprangMal,
    // planTillRum (hus3d.js) tar över kameran: ritningen tonas bort och planläget släpps
    tillRum() {
      const t0 = performance.now(), ut0 = lager.ut;
      const tona = () => { const k2 = Math.min(1, (performance.now() - t0) / 320); lager.ut = ut0 * (1 - k2); planRam(); if (k2 < 1 && !v.planVy && lager.ut > 0) requestAnimationFrame(tona); else if (!v.planVy) lager.gom(); };
      const kvar = P.klipp.x;
      v.planVy = null; P.rikt = 0; P.fart = 0; P.t = 0;
      rot.classList.remove('planvy');
      if (S.lage === 'plan') S.lage = 'fri';
      if (S.mal === 'plan') S.mal = 'fri';
      if (KL && KL.pa) satSnitt(kvar, 0, V3(0, 0, 1), 0, 0);
      requestAnimationFrame(tona);
      synka();
    },
    ram,
  };
}
