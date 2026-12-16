/* radhus-miljo.js – livet och omgivningen kring radhusen (Karlholm Strand): folk på kajen, gatan och terrassen,
   riktiga blommor i planteringarna, gräs på gräsmattorna, björkar, Poly Haven-rekvisita, spår av att folk bor här
   (cyklar, grillar, dynor, dörrmattor, krukor), skum längs kajkanten, vass vid kajens ändar och båtar i rörelse.

   GENERERAD FIL: byggs av scratchpad-verktyget miljo/bygg.mjs ur Bygg online-modulerna i idealhus/ (husritare-folk,
   -vaxter, -blommor, -fab, -ph, -bebott; sjöns delar är omskrivna ur husritare-sjo.js). Kopiorna står var och en i en
   egen fabrik längre ner; limkoden (placeringen kring radhusen) står sist i filen.

   API:
     import { byggRadhusMiljo } from './radhus-miljo.js';
     const miljo = byggRadhusMiljo(THREE, { renderer, ute });   // ute = byggRadhusUte(...) (enheter, nivaer); valfri
     scene.add(miljo.grupp);                                    // tom först: fylls stegvis efter första bilden
     miljo.uppdatera(tSek)    // varje bildruta: tiden i sekunder (folk går, båtar åker, vind, vågor, skum)
     miljo.natt(sken)         // 0 = dag … 1 = natt: lyktor tänds, växter och skum mörknar
     miljo.kredit             // krediteringstexter (CC BY m.m.) att visa på sidan
     miljo.klar               // Promise som löses när allt är utplacerat (och kompilerat)
     miljo.framsteg           // 0..1 hur långt bygget kommit
   Bygget körs i lediga stunder i bitar om ~6 ms, närmast först; nya delar hålls dolda tills deras program är
   kompilerade (compileAsync) och texturerna uppladdade. Mätning: grupp.userData.stat.
   Namn som andra moduler döljer: karta-bryggor, karta-batar, karta-master (radhus-sjo ersattKarta), miljo-vass,
   miljo-boj; växterna (radhus-vaxt): miljo-trad-*, miljo-buske-*, miljo-blomma-*.
   Gatorna kommer ur kartans vägnät foto/karta-vagar.json (verktyg/miljo/vagar.py: mittlinjer och parkerings-/kajytor ur
   kartbilden, ett sammanhängande nät; radens gata ansluten): asfalt, trottoar, kantsten, mittlinjer, infarter och
   brevlådor (karta-kantsten, karta-gatudetalj) inom 150 m. Villorna får sadel- eller valmtak, träpanel och trädgård
   (kartaForbered/naraHus); huset ytterst på udden blir ett kafé med terrass.
   Koordinater: som radhus-ute.js (x längs raden 0 … 9·B, z = 0 gatufasaden, z = D vattenfasaden, y uppåt);
   kaj y −0,30, vatten −0,90, däck 0,15, gata y 0 vid z < 0.

   LICENSER (kopierade filer i 3d/):
     3d/fab-eka.glb      "Wooden Boat 1 JFG" av JamyzGenius, Fab, CC BY 4.0 – förenklad och ändrad
     3d/folk-man.glb     "The Sound Guy – Animated" av Tony Flanagan, CC BY 4.0 – förenklad
     3d/folk-paket.bin   "City People Free Samples" av Denys Almaral, Fab Standard License: får inte spridas som
                         fristående filer, därför ihopslaget, gzippat och maskerat (avkodas i skapaFolk)
     3d/ph/*.glb         Poly Haven (CC0): gräs, svalört, vintergröna, lykta, boj, sjömärke, flytväst, vattenkanna,
                         gummistövlar, bänk
   Blommor, vass, båtar, skum, cyklar och grillar är procedurella (ingen licens).

   BAKGRUND: 3D-kartans data runt raden: foto/karta-modell.json, karta-bas.jpg, karta-vatten.png och illustrationen,
   placerade med kartans plats för raden (modell.radhus, annars window.__radhusPlats). Byggnaderna och trädfärgerna
   kommer ur karta-stil.js (samma stil som karta3d.js). Inom ~300 m: marken klassas ur kartbilden (gräs, asfalt,
   marksten, sand) och ritas med riktiga texturer och kantsten; de närmaste husen byggs med fönsteröppningar,
   dörrar, smygar, bleck och stuprör; de närmaste träden är riktiga kronor, längre bort kort. Marken sluttar ner
   under vattnet; stranden och sjön är radhus-sjo.js. Luftperspektiv mot himlen med avståndet. */
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/addons/libs/meshopt_decoder.module.js';
import { clone as klona } from './lib/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { B, D, ANTAL, PLAN, Z3B, OPPNINGAR, UTE } from './radhus-data.js?v=2';
import { skapaKartStil, byggKartHus, byggKartKvarter, husForm, tradFarg, STIL } from './karta-stil.js?v=17';
import { texMaterial } from './radhus-material.js';

const DIR = new URL('./3d/', import.meta.url).href;   // (fungerar från prov/ och från sajtens rot)

export const KREDIT = [
  '"Wooden Boat 1 JFG" av JamyzGenius (Fab), CC BY 4.0, förenklad och ändrad',
  '"The Sound Guy – Animated" av Tony Flanagan, CC BY 4.0, förenklad',
  'Personerna bygger på "City People Free Samples" av Denys Almaral (Fab Standard License)',
  'Gräs och rekvisita från Poly Haven (CC0)',
];


// ==== folk – kopia av idealhus/husritare-folk.js (Bygg online), anpassad: sökvägar till 3d/, inga importer ====
const skapaFolk = (() => {

  const URL_PAKET = DIR + 'folk-paket.bin?v=1', URL_MAN = DIR + 'folk-man.glb?v=1';
  const AV = (() => { try { return new URLSearchParams(location.search).get('folk') === '0'; } catch (e) { return false; } })();   // ?folk=0 stänger av
  const MOBIL = (() => { try { return matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 760; } catch (e) { return false; } })();
  const MAX_NARA = MOBIL ? 6 : 12;
  const TICK = {};   // tickrarnas delade osynliga nät (geometri och material)
  const KVINNA = new Set([0, 1, 4, 6]);

  function skapaFolk(THREE, { VU, LJUS }) {
    const P = { typer: null, klipp: null, pal: null, man: null, vant: [], laddar: false };

    // ---- avkodning ----
    async function hamta() {
      const u8 = new Uint8Array(await (await fetch(URL_PAKET)).arrayBuffer());
      let s = 0x7f4a7c15 ^ u8.length;
      for (let i = 0; i < u8.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; u8[i] ^= s & 255; }
      const raw = await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const len = new DataView(raw).getUint32(0, true);
      const H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len)));
      const bas = 4 + len + ((4 - ((4 + len) % 4)) % 4), bit = ([o, l]) => raw.slice(bas + o, bas + o + l);
      const L = new GLTFLoader();
      const typer = await Promise.all(H.k.map(async k => (await L.parseAsync(bit(k), '')).scene));
      const klipp = {};
      for (const a of H.a) {
        const g = await L.parseAsync(bit(a), ''), b = g.scene.getObjectByName('bip');
        klipp[a[2]] = { clip: g.animations[0], vila: b ? b.position.clone() : null };
      }
      const pal = await Promise.all(H.p.map(async p => {
        const t = new THREE.Texture(await createImageBitmap(new Blob([bit(p)], { type: 'image/webp' }), { imageOrientation: 'none' }));
        t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
      }));
      let man = null;
      if (!MOBIL) try { man = await L.loadAsync(URL_MAN); } catch (e) { console.warn('folk-man.glb', e); }   // (mobil: lågpolymannen i stället)
      return { typer, klipp, pal, man };
    }
    function ladda(cb) {
      if (P.typer) { cb(P); return; }
      P.vant.push(cb);
      if (P.laddar) return;
      P.laddar = true;
      const start = () => hamta().then(r => { Object.assign(P, r); forbered(); P.vant.splice(0).forEach(f => f(P)); })
        .catch(e => { console.warn('folk-paket', e); P.laddar = false; });
      setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(start, { timeout: 3000 }) : start()), 2000);
    }

    // ---- material: palett som karta, miljöns omgivningsljus ----
    const MAT = {};
    function lambert(nyckel, o) {
      if (MAT[nyckel]) return MAT[nyckel];
      const a = new THREE.MeshLambertMaterial(o);
      a.onBeforeCompile = s => { s.uniforms.miljoLjus = LJUS; s.fragmentShader = 'uniform vec3 miljoLjus;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse += diffuseColor.rgb * miljoLjus;'); };
      a.customProgramCacheKey = () => 'miljo-folk' + (o.alphaTest ? '-a' : '');
      return (MAT[nyckel] = a);
    }
    // mjuk kontaktskugga under fötterna (ingen riktig skugga)
    let FLACK = null;
    const flack = () => FLACK || (FLACK = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.6, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return { geo: new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
    })());

    // ---- förberedelse: material, klipp anpassade till varje persons skelett, steglängd och framåtriktning ----
    const BEN = { L: 'bip_L_Foot', R: 'bip_R_Foot', H: 'bip_Pelvis' };
    const MALL = {};            // typ -> { scen, skala, vrid, klipp: {kod: clip}, fart: {kod: m/s vid timeScale 1} }
    function forbered() {
      P.typer.forEach((sc, i) => {
        sc.traverse(o => { if (o.isMesh) { o.material = lambert('pal0', { map: P.pal[0] }); o.castShadow = false; o.receiveShadow = true; } });
        sc.updateMatrixWorld(true);
        const b = sc.getObjectByName('bip'), hojd = new THREE.Box3().setFromObject(sc).getSize(new THREE.Vector3()).y;
        MALL[i] = { scen: sc, skala: hojd > 20 ? 0.01 : 1, vila: b.position.clone(), klipp: {}, fart: {}, vrid: null, benL: BEN.L, benR: BEN.R, hoft: BEN.H };
      });
      if (P.man) {
        const sc = P.man.scene, ben = [];
        sc.traverse(o => {
          if (o.isBone && /foot/i.test(o.name) && !/toe|end/i.test(o.name)) ben.push(o.name);
          if (!o.isMesh) return;
          const m = o.material;
          o.material = lambert('man-' + m.name, { map: m.map, alphaTest: m.alphaTest || 0, side: m.side });
          o.castShadow = false; o.receiveShadow = true;
        });
        let hoft = null; sc.traverse(o => { if (!hoft && o.isBone && /hip|pelvis/i.test(o.name)) hoft = o.name; });
        const L = ben.find(n => /left|_l\b|\bl_|\.l\b|L$/i.test(n)) || ben[0], R = ben.find(n => n !== L) || ben[1];
        MALL.man = { scen: sc, skala: 1, klipp: { ga: P.man.animations.find(a => /walk/i.test(a.name)), sta: P.man.animations.find(a => /idle/i.test(a.name)) }, fart: {}, vrid: null, benL: L, benR: R, hoft };
      }
    }
    // klippet på ett annat skelett: höftens förflyttning skalas med höfthöjden, ryggens förflyttningar släpps,
    // och om höften glider framåt under cykeln (rotrörelse) tas glidningen bort (vi flyttar personen själva)
    function klippFor(typ, kod) {
      const M = MALL[typ]; if (!M) return null;
      if (M.klipp[kod] !== undefined) return M.klipp[kod];
      const K = P.klipp[kod]; if (!K) return (M.klipp[kod] = null);
      const ut = [];
      for (const tr of K.clip.tracks) {
        if (/bip_Spine1?\.position/.test(tr.name)) continue;
        if (tr.name === 'bip.position' && K.vila) {
          const v = tr.values.slice(), k = M.vila.z / K.vila.z, n = v.length / 3;
          for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) v[i * 3 + j] = M.vila.getComponent(j) + (v[i * 3 + j] - K.vila.getComponent(j)) * k;
          if (n > 1 && /^(ga|lugn|jogg|telga)/.test(kod)) {
            const T = tr.times[n - 1] || 1, dx = v[(n - 1) * 3] - v[0], dy = v[(n - 1) * 3 + 1] - v[1];
            for (let i = 0; i < n; i++) { const f = tr.times[i] / T; v[i * 3] -= dx * f; v[i * 3 + 1] -= dy * f; }
          }
          ut.push(new THREE.VectorKeyframeTrack(tr.name, tr.times, v));
        } else ut.push(tr);
      }
      return (M.klipp[kod] = new THREE.AnimationClip(kod, K.clip.duration, ut));
    }
    // steglängd: foten som står på marken glider bakåt i förhållande till höften med gångfarten
    const VA = new THREE.Vector3(), VB = new THREE.Vector3(), VH = new THREE.Vector3();
    function matGang(typ, kod) {
      const M = MALL[typ];
      if (M.fart[kod] !== undefined) return M.fart[kod];
      const clip = kod === 'ga' && typ === 'man' ? M.klipp.ga : klippFor(typ, kod);
      if (!clip) return (M.fart[kod] = 0);
      const o = klona(M.scen), mx = new THREE.AnimationMixer(o); mx.clipAction(clip).play();
      const fL = o.getObjectByName(M.benL), fR = o.getObjectByName(M.benR), h = o.getObjectByName(M.hoft);
      if (!fL || !fR || !h) return (M.fart[kod] = 1);
      const N = 48, dt = clip.duration / N, v = []; let fx = 0, fz = 0, fore = null;
      for (let i = 0; i <= N; i++) {
        mx.setTime(i * dt); o.updateMatrixWorld(true);
        fL.getWorldPosition(VA); fR.getWorldPosition(VB); h.getWorldPosition(VH);
        const vf = VA.y < VB.y ? 0 : 1, F = vf ? VB : VA, rel = [F.x - VH.x, F.z - VH.z];
        if (fore && fore.vf === vf) { const dx = rel[0] - fore.rel[0], dz = rel[1] - fore.rel[1]; v.push(Math.hypot(dx, dz) / dt); fx -= dx; fz -= dz; }
        fore = { vf, rel };
      }
      v.sort((a, b) => a - b);
      const sk = M.skala * (o.scale.x || 1);
      if (!M.vrid) M.vrid = Math.atan2(fx, fz);           // modellens framåt (i modellens rum) -> vridning så att framåt blir +z
      return (M.fart[kod] = v[Math.floor(v.length * 0.55)] * sk);
    }

    // ---- en person ----
    const KOD = (typ, k) => {
      if (typ === 'man') return k === 'ga' || k === 'lugn' ? 'ga' : 'sta';
      const kv = KVINNA.has(typ);
      if (k === 'ga') return typ === 4 ? 'lugn_k' : kv ? 'ga_k' : 'ga_m';
      if (k === 'lugn') return kv ? 'lugn_k' : 'lugn_m';
      if (k === 'jogg') return kv ? 'jogg_k' : 'jogg_m';
      if (k === 'telga') return 'telga_m';
      if (k === 'sta') return kv ? (typ % 2 ? 'sta_k2' : 'sta_k') : (typ % 2 ? 'sta_m2' : 'sta_m');
      return k;   // tel, vinka, varm
    };
    function person(post, i) {
      const typ = post.typ === 'man' && (!MALL.man || MOBIL) ? 2 : post.typ, M = MALL[typ];
      if (!M) return null;
      const rot = new THREE.Group(), o = klona(M.scen), s = post.s || 1;
      rot.name = 'folk-' + typ; rot.userData.egen = false;
      if (typ !== 'man') { const pi = (post.pal ?? i) % P.pal.length; o.traverse(m => { if (m.isMesh) { m.material = lambert('pal' + pi, { map: P.pal[pi] }); } }); }
      o.traverse(m => { if (m.isMesh) { m.userData.egen = false; m.frustumCulled = false; } });
      const gang = post.t !== 'sta', kod = KOD(typ, gang ? (post.klipp || 'ga') : (post.klipp || 'sta'));
      const fart = gang ? matGang(typ, kod) : 0;
      if (!M.vrid) matGang(typ, KOD(typ, 'ga'));
      o.scale.setScalar(M.skala * s); o.rotation.y = -(M.vrid || 0);
      rot.add(o);
      const f = flack(), sk = new THREE.Mesh(f.geo, f.mat); sk.position.y = 0.02; sk.scale.setScalar(s); sk.renderOrder = 1; sk.userData.egen = false; rot.add(sk);
      const mx = new THREE.AnimationMixer(o), clip = typ === 'man' ? M.klipp[kod] : klippFor(typ, kod);
      const act = clip ? mx.clipAction(clip) : null;
      if (act) { act.play(); act.time = (i * 0.37 % 1) * clip.duration; mx.update(0); }   // utgångsställning direkt (även när livet är avstängt)
      // stående med omväxling (vinka/värma upp några gånger, sedan stå en stund)
      let alt = null;
      if (!gang && (post.klipp === 'vinka' || post.klipp === 'varm') && typ !== 'man') {
        const c2 = klippFor(typ, KOD(typ, 'sta'));
        if (c2) alt = { a: act, b: mx.clipAction(c2), paA: true, nasta: clip.duration * (post.klipp === 'vinka' ? 2 : 2), tA: clip.duration * 2, tB: 5 + (i % 3) * 2 };
      }
      return { post, rot, o, mx, act, fart: fart * s, alt, ack: 0, typ };
    }

    // ---- rörelse längs rutter ----
    const TURN = 1.1;                                  // sekunder för att vända i en ände
    function banaAv(pts, hy, dy) {
      // runda hörnen (radie ~1,2 m) och sampla var 0,8 m med marken under
      const R = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i === 0 || i === pts.length - 1) { R.push(p); continue; }
        const a = pts[i - 1], b = pts[i + 1], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(1.2, la / 2, lb / 2);
        const p0 = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], p1 = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r];
        for (let k = 0; k <= 4; k++) { const t = k / 4, u = 1 - t; R.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p1[1]]); }
      }
      const ut = [[...R[0]]], cum = [0];
      for (let i = 1; i < R.length; i++) {
        const a = R[i - 1], b = R[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 0.8));
        for (let k = 1; k <= n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; cum.push(cum[cum.length - 1] + l / n); ut.push(q); }
      }
      return { p: ut.map(([x, z]) => [x, hy(x, z) + dy, z]), cum, L: cum[cum.length - 1] };
    }
    function langs(B, d, ut) {          // punkt och riktning på avståndet d
      let lo = 0, hi = B.cum.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B.cum[m] <= d) lo = m; else hi = m; }
      const a = B.p[lo], b = B.p[hi], l = B.cum[hi] - B.cum[lo] || 1, t = Math.min(1, Math.max(0, (d - B.cum[lo]) / l));
      ut[0] = a[0] + (b[0] - a[0]) * t; ut[1] = a[1] + (b[1] - a[1]) * t; ut[2] = a[2] + (b[2] - a[2]) * t; ut[3] = Math.atan2(b[0] - a[0], b[2] - a[2]);
      return ut;
    }
    const vinkel = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

    // ---- gruppen ----
    const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SF = new THREE.Sphere(new THREE.Vector3(), 3), VW = new THREE.Vector3();
    function grupp(poster, hy) {
      const g = new THREE.Group(); g.name = 'folk';
      if (AV) return g;
      poster = poster.filter(p => p && (!MOBIL || (p.prio || 1) < 2));
      if (MOBIL) poster = poster.slice(0, 10);
      if (!poster.length) return g;
      // rutterna samplas direkt (hy behövs inte sedan)
      poster.forEach(p => {
        if (p.t === 'ga') p.B = banaAv(p.bana, p.y0 !== undefined ? () => p.y0 : hy, p.dy ?? 0.03);   // y0: fast höjd (plan, brygga)
        if (p.t === 'sta' && p.p.length === 2) p.p = [p.p[0], hy(p.p[0], p.p[1]) + (p.dy ?? 0.03), p.p[1]];
      });
      ladda(() => {
        const F = poster.map((p, i) => person(p, i)).filter(Boolean);
        const tmp = [0, 0, 0, 0];
        F.forEach((q, i) => {
          const p = q.post;
          if (p.t === 'sta') { q.rot.position.set(...p.p); q.rot.rotation.y = Math.atan2(p.dir[0], p.dir[1]); }
          if (p.t === 'ga') {
            // farten följer steget (fötterna glider inte); fram och tillbaka med en kort vändning i ändarna
            q.v = q.fart > 0.2 ? q.fart : 1.2; q.off = (i * 0.618 % 1) * 2 * (p.B.L / q.v + TURN);
          }
          if (p.t === 'hund' && q.act && q.fart > 0.2) q.act.timeScale = p.sp / q.fart;
          g.add(q.rot);
        });
        // tickern: ett osynligt nät som alltid ritas; flyttar och animerar folket en gång per bildruta (VU.uTid)
        // (geometri och material delas av alla tickrar: förr fick varje miljöbyte ett nytt par som aldrig släpptes)
        if (!TICK.geo) { TICK.geo = new THREE.BufferGeometry(); TICK.geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); TICK.mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); }
        const tick = new THREE.Mesh(TICK.geo, TICK.mat);
        tick.frustumCulled = false; tick.userData.egen = false; tick.name = 'folk-tick';
        let tSist = null, ruta = 0;
        tick.onBeforeRender = (renderer, scene, camera) => {
          if ((camera.parent && camera.parent.isCubeCamera) || !camera.layers.isEnabled(0)) return;   // (spegelns kubkamera inne i huset; sjöns spegelkamera ser bara sitt lager – synligheten följer huvudkameran)
          const t = VU.uTid.value;
          // (körs vid varje ritning: synligheten följer kameran även när livet står still; tiden går bara med uTid)
          const dt = tSist === null ? 0 : Math.min(0.25, Math.max(0, t - tSist)); tSist = t; ruta++;
          FR.setFromProjectionMatrix(PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
          const cam = camera.getWorldPosition(VW).clone();
          const lista = [];
          for (const q of F) {
            const p = q.post;
            if (p.t === 'ga') {
              const L = p.B.L, T1 = L / q.v, per = 2 * (T1 + TURN), u = ((t + q.off) % per + per) % per;
              let d, yaw, gar = true;
              if (u < T1) { d = u * q.v; langs(p.B, d, tmp); yaw = tmp[3]; }
              else if (u < T1 + TURN) { langs(p.B, L - 0.01, tmp); const k = (u - T1) / TURN; yaw = vinkel(tmp[3], tmp[3] + Math.PI, k * k * (3 - 2 * k)); gar = false; }
              else if (u < 2 * T1 + TURN) { d = L - (u - T1 - TURN) * q.v; langs(p.B, d, tmp); yaw = tmp[3] + Math.PI; }
              else { langs(p.B, 0.01, tmp); const k = (u - 2 * T1 - TURN) / TURN; yaw = vinkel(tmp[3] + Math.PI, tmp[3] + 2 * Math.PI, k * k * (3 - 2 * k)); gar = false; }
              q.rot.position.set(tmp[0], tmp[1], tmp[2]);
              q.rot.rotation.y = q.yaw === undefined || !gar ? yaw : vinkel(q.yaw, yaw, Math.min(1, dt * 8));
              q.yaw = q.rot.rotation.y;
              if (q.act) q.act.timeScale = gar ? q.v / Math.max(q.fart, 0.2) : 0.55;   // i vändningen: små steg på stället
            } else if (p.t === 'hund') {
              // samma formel som omgivningens skuggare (typ 3) så att hunden och kopplet följer med
              const L = Math.max(p.L, 0.1), s = (((t * p.sp / (2 * L) + p.fas) % 1) + 1) % 1, d = s < 0.5 ? s * 2 : 2 - s * 2;
              q.rot.position.set(p.p0[0] + p.d[0] * L * d, p.p0[1], p.p0[2] + p.d[2] * L * d);
              q.rot.rotation.y = Math.atan2(p.d[0], p.d[2]) + (s < 0.5 ? 0 : Math.PI);
            } else if (q.alt) {
              const A = q.alt; A.nasta -= dt;
              if (A.nasta <= 0) { const fr = A.paA ? A.a : A.b, ti = A.paA ? A.b : A.a; ti.reset().play(); fr.crossFadeTo(ti, 0.6, false); A.paA = !A.paA; A.nasta = A.paA ? A.tA : A.tB; }
            }
            // synlighet och avstånd
            VW.copy(q.rot.position).applyMatrix4(g.matrixWorld);
            const avst = VW.distanceTo(cam);
            // (näten gallras inte av motorn – benen rör sig – så de som är utanför bilden eller långt bort döljs här;
            // sfären är tilltagen så att ingen poppar in i kanten när kameran vrids)
            SF.center.copy(VW); SF.center.y += 0.9;
            q.syns = avst < 170 && FR.intersectsSphere(SF);
            q.rot.visible = q.syns;
            q.rot.children[1].visible = avst < 45;     // kontaktskuggan bara nära
            q.avst = avst;
            if (q.syns && avst < 90) lista.push(q); else q.ack += dt;
          }
          lista.sort((a, b) => a.avst - b.avst);
          lista.forEach((q, k) => {
            if (k < MAX_NARA || (ruta + k) % 3 === 0) { q.mx.update(dt + q.ack); q.ack = 0; } else q.ack += dt;
          });
        };
        g.add(tick);
        console.info('miljö: folk', F.length, 'personer');
        try { if (/[?&]prov=1/.test(location.search)) (window.__folk = (window.__folk || []).filter(f => f.g.parent)).push({ g, F }); } catch (e) { /* utan fönster */ }   // för provbilder
        try { window.dispatchEvent(new Event('husritare:nytt')); } catch (e) { /* utan fönster */ }
      });
      return g;
    }
    return { grupp };
  }

  return skapaFolk;
})();

// ==== markväxter – kopia av idealhus/husritare-vaxter.js (Bygg online), anpassad: sökvägar till 3d/, inga importer ====
const skapaVaxtPaket = (() => {
  const TRI = [800, 400, 700, 800, 700, 900, 1500];
  const URL_PAKET = DIR + 'vaxt-paket.bin?v=3';
  const AV = (() => { try { return new URLSearchParams(location.search).get('vaxter') === '0'; } catch (e) { return false; } })();   // ?vaxter=0 stänger av (för jämförelser)
  const PH = (() => { try { return new URLSearchParams(location.search).get('gras') !== 'mx'; } catch (e) { return true; } })();
  const PH_FIL = { m01: 'grass_medium_01', m02: 'grass_medium_02', bm: 'grass_bermuda_01', cel: 'celandine_01', per: 'periwinkle_plant' };
  // PH-typerna (typ 10 + index): [art, variant, trianglar]; bm-lapparna sätts ihop av bermudastrån vid laddningen
  const PHT = [
    ['m02', 'c', 1000], ['m02', 'e', 1100],                                                   // 0–1 glest ängsgräs (medium_02 är tunna strå)
    ['m01', 'tall_a', 290], ['m01', 'tall_c', 340],                                           // 2–3 höga strå med ax
    ['m01', 'large_a', 1400], ['m01', 'mid_a', 900], ['m01', 'small_a', 833], ['m01', 'mid_b', 800],   // 4–7 täta tuvor
    ['bm', 'lapp0', 480], ['bm', 'lapp1', 480],                                               // 8–9 kort gräs (bermudalappar)
    ['cel', 'a', 622], ['cel', 'b', 599], ['per', '06', 1099],                                // 10–12 svalört, vintergröna
  ];
  const triTyp = t => (t >= 10 ? PHT[t - 10][2] : TRI[t]);
  // Maxtree-typ → [PH-index, vikt, breddfaktor]; MXB = Maxtree-tuvornas bredd (m)
  const MXB = [0.27, 0.16, 0.38, 0.5, 0.27, 0.3, 1.48];
  const TILL = [
    [[5, 3, 1.0], [7, 3, 1.0], [6, 2, 1.0], [0, 1, 1.1]],     // rajgräs → täta tuvor, lite ängsgräs
    [[8, 4, 1.3], [9, 4, 1.3], [6, 2, 0.9]],                   // rajgräs liten → bermudalappar, små tuvor
    [[2, 3, 1.0], [3, 3, 1.0], [1, 2, 0.9]],                   // kavelhirs (med ax) → höga strå
    [[4, 3, 1.0], [5, 2, 1.05]],                               // starr → stora tuvor
    [[6, 3, 1.0], [7, 3, 1.0], [8, 2, 1.2]],                   // fingerhirs → medelstora tuvor
    [[12, 3, 0.9], [10, 2, 0.6], [11, 2, 0.6]],                // tuvlilja → vintergröna och svalört
  ];
  const BLOM = [[10, 1, 0.55], [11, 1, 0.55]];                  // svalört (gul) som inslag i gräset
  // färgton per art (multipliceras på instansfärgen): mot friskt svenskt sommargrönt, som markens fotogräs
  // (linjärt; texturernas medelfärg: medium_01 mörkt oliv, medium_02 blekt med torra strå, bermuda mörkt; målet ca sRGB 105, 125, 50)
  const TON_PH = { m01: [1.8, 2.55, 1.45], m02: [0.8, 0.98, 0.55], bm: [2.0, 2.35, 1.25], cel: [0.78, 0.92, 0.66], per: [0.9, 1.05, 0.9] };
  // svaga enheter (pekskärm eller smal skärm): hälften så många markväxter (instanser och trianglar)
  const KVAL = (() => { try { return matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 760 ? 0.5 : 1; } catch (e) { return 1; } })();

  function skapaVaxtPaket(THREE, { VU, LJUS, ANISO = 4, renderer = null }) {
    // mjuka strånkanter med alpha-to-coverage när renderaren har MSAA, annars bara alfatest
    const MSAA = (() => { try { const g = renderer.getContext(), a = g.getContextAttributes(); return !!(a && a.antialias) && (g.getParameter(g.SAMPLES) || 0) > 1; } catch (e) { return false; } })();
    const P = { geo: null, mat: null, vant: [], laddar: false };

    // ---- avkodning ----
    async function hamta() {
      const u8 = new Uint8Array(await (await fetch(URL_PAKET)).arrayBuffer());
      let s = 0x9e3779b9 ^ u8.length;
      for (let i = 0; i < u8.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; u8[i] ^= s & 255; }
      const raw = await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const len = new DataView(raw).getUint32(0, true);
      const H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len)));
      const bas = 4 + len + ((4 - ((4 + len) % 4)) % 4);
      const geo = H.a.map(a => {
        const p = new Int16Array(raw, bas + a.p, a.nv * 3), n = new Int8Array(raw, bas + a.n, a.nv * 4);
        const pos = new Float32Array(a.nv * 3), nor = new Float32Array(a.nv * 3), hh = new Float32Array(a.nv);
        let hmax = 0.01;
        for (let i = 0; i < a.nv * 3; i++) pos[i] = p[i] * a.ps;
        for (let i = 0; i < a.nv; i++) hmax = Math.max(hmax, pos[i * 3 + 1]);
        for (let i = 0; i < a.nv; i++) {
          // normalerna dras mot uppåt: mjukt ljus över hela tuvan i stället för svarta baksidor
          const x = n[i * 4] / 127, y = n[i * 4 + 1] / 127, z = n[i * 4 + 2] / 127, nx = x * 0.45, ny = y * 0.45 + 0.75, nz = z * 0.45, l = Math.hypot(nx, ny, nz);
          nor[i * 3] = nx / l; nor[i * 3 + 1] = ny / l; nor[i * 3 + 2] = nz / l;
          hh[i] = Math.max(0, pos[i * 3 + 1] / hmax);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(raw.slice(bas + a.u, bas + a.u + a.nv * 4)), 2, true));
        g.setAttribute('aH', new THREE.BufferAttribute(hh, 1));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw.slice(bas + a.i, bas + a.i + a.ni * 2)), 1));
        g.computeBoundingSphere();
        return g;
      });
      const bild = await createImageBitmap(new Blob([new Uint8Array(raw, bas + H.b, H.bl)], { type: 'image/webp' }), { premultiplyAlpha: 'none', imageOrientation: 'none' });
      const t = new THREE.Texture(bild);
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
      return { geo, tex: t };
    }
    // px: texturens storlek (mipnivån för alfahöjningen); opak: utan alfatest (bermudastråna är modellerade)
    function material(tex, px = 2048, opak = false) {
      const a = new THREE.MeshLambertMaterial({ map: tex, alphaTest: opak ? 0 : 0.42, alphaToCoverage: MSAA && !opak, side: THREE.DoubleSide });
      a.onBeforeCompile = s => {
        Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind, miljoLjus: LJUS, uSSS: VU.uSSS, uNatt: VU.uNatt });
        s.vertexShader = 'uniform float uTid;\nuniform vec2 uVind;\nattribute float aH;\nvarying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          {
            vH = aH;
            float h = aH * aH;
            vec4 bas = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
            float fas = bas.x * 0.31 + bas.z * 0.23;
            float by = 0.55 + 0.45 * sin( uTid * 0.23 + fas * 0.8 ) * sin( uTid * 0.137 + fas * 0.5 + 1.3 );
            transformed.xz += ( uVind * ( 0.07 * by + 0.025 * sin( uTid * 1.6 + fas * 3.0 + position.x * 9.0 ) ) + 0.014 * vec2( sin( uTid * 2.3 + position.z * 11.0 + fas ), cos( uTid * 1.9 + position.x * 13.0 ) ) ) * h;
          }`);
        s.fragmentShader = 'uniform vec3 miljoLjus;\nuniform vec3 uSSS;\nuniform float uNatt;\nvarying float vH;\n' + s.fragmentShader
          // mipnivåerna tunnar annars ut stråna på avstånd (alfatestet äter dem): alfan höjs med nivån
          .replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec2 dd = max( abs( dFdx( vMapUv ) ), abs( dFdy( vMapUv ) ) ) * ${px.toFixed(1)};
            diffuseColor.a *= 1.0 + 0.35 * log2( max( max( dd.x, dd.y ), 1.0 ) );
          }`)
          .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.62 + 0.38 * smoothstep( 0.0, 0.55, vH );\n diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.26, 0.3, 0.42 ) ), uNatt * 0.8 );')
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse += diffuseColor.rgb * ( miljoLjus + uSSS * 0.7 * vH );');
      };
      a.customProgramCacheKey = () => 'miljo-vaxtpaket-' + px + (opak ? '-o' : '');
      return a;
    }

    // ---- Poly Haven-gräset ----
    const PHP = { geo: null, mat: null, vant: [], laddar: false };
    // kvantiserade attribut till float, nodens matris inbakad, foten på y = 0, mitten i x/z = 0, bredden 1;
    // aH = höjdandel (vinden), normalerna dras mot uppåt som paketets
    function forbered(geo, mw) {
      const g = new THREE.BufferGeometry(), n = geo.attributes.position.count;
      for (const namn of ['position', 'normal', 'uv']) {
        const a = geo.attributes[namn]; if (!a) continue;
        const s = a.itemSize, ut = new Float32Array(n * s);
        for (let i = 0; i < n; i++) { ut[i * s] = a.getX(i); ut[i * s + 1] = a.getY(i); if (s > 2) ut[i * s + 2] = a.getZ(i); }
        g.setAttribute(namn, new THREE.BufferAttribute(ut, s));
      }
      g.setIndex(geo.index ? Array.from(geo.index.array) : null);
      if (mw) g.applyMatrix4(mw);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.computeBoundingBox();
      const bb = g.boundingBox, k = 1 / Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, 1e-3);
      g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.scale(k, k, k);
      const pos = g.attributes.position, nor = g.attributes.normal, hh = new Float32Array(n);
      let hmax = 0.01;
      for (let i = 0; i < n; i++) hmax = Math.max(hmax, pos.getY(i));
      for (let i = 0; i < n; i++) {
        const nx = nor.getX(i) * 0.45, ny = nor.getY(i) * 0.45 + 0.75, nz = nor.getZ(i) * 0.45, l = Math.hypot(nx, ny, nz) || 1;
        nor.setXYZ(i, nx / l, ny / l, nz / l); hh[i] = Math.max(0, pos.getY(i) / hmax);
      }
      g.setAttribute('aH', new THREE.BufferAttribute(hh, 1));
      g.computeBoundingSphere();
      return g;
    }
    // en gräslapp (ca 0,3 m) av enstaka bermudastrån i verklig storlek, tills den når ungefär tri trianglar
    function lapp(stran, fro, tri) {
      const r = slumpFro(fro), P = [], N = [], U = [], I = [], M = new THREE.Matrix4(), Qq = new THREE.Quaternion(), Ee = new THREE.Euler(), Vv = new THREE.Vector3(), Ss = new THREE.Vector3(), Nm = new THREE.Matrix3();
      const L = Object.keys(stran).filter(k => !/seedling/.test(k));
      if (!L.length) return null;
      let t = 0, bas = 0;
      while (t < tri) {
        const k = r() < 0.08 ? 'seedling_' + 'abd'[(r() * 3) | 0] : L[(r() * L.length) | 0], { geo, mw } = stran[k] || {};
        if (!geo) continue;
        const a = r() * 6.283, d = Math.sqrt(r()) * 0.15, s = 0.5 + r() * 0.45;   // (små tuvor tätt: en matta, inte enstaka skott)
        M.compose(Vv.set(Math.cos(a) * d, 0, Math.sin(a) * d), Qq.setFromEuler(Ee.set((r() - 0.5) * 0.25, r() * 6.283, (r() - 0.5) * 0.25)), Ss.set(s, s * (0.9 + r() * 0.5), s)).multiply(mw);
        Nm.getNormalMatrix(M);
        const p = geo.attributes.position, nn = geo.attributes.normal, uu = geo.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          Vv.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(M); P.push(Vv.x, Vv.y, Vv.z);
          Vv.set(nn.getX(i), nn.getY(i), nn.getZ(i)).applyMatrix3(Nm).normalize(); N.push(Vv.x, Vv.y, Vv.z);
          U.push(uu.getX(i), uu.getY(i));
        }
        for (let i = 0; i < geo.index.count; i++) I.push(geo.index.getX(i) + bas);
        bas += p.count; t += geo.index.count / 3;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(I);
      return forbered(g, null);
    }
    function hamtaPH() {
      const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      return Promise.all(Object.entries(PH_FIL).map(([k, id]) => L.loadAsync(`${DIR}ph/ph-${id}-lod.glb`).then(g => [k, g]))).then(lista => {
        const nat = {}, mat = {};
        for (const [k, g] of lista) {
          g.scene.updateMatrixWorld(true);
          nat[k] = {};
          g.scene.traverse(o => {
            if (!o.isMesh) return;
            nat[k][o.name] = { geo: o.geometry, mw: o.matrixWorld.clone() };
            if (!mat[k]) { const t = o.material.map; if (t) { t.anisotropy = ANISO; t.colorSpace = THREE.SRGBColorSpace; } mat[k] = material(t, 1024); }
          });
        }
        const geo = PHT.map(([k, v], i) => (v.startsWith('lapp') ? lapp(nat.bm, 777 + i * 31, PHT[i][2]) : nat[k][v] ? forbered(nat[k][v].geo, nat[k][v].mw) : null));
        PHT.forEach(([k, v], i) => { if (geo[i]) PHT[i][2] = geo[i].index.count / 3; });   // de verkliga talen (för statistiken)
        return { geo, mat };
      });
    }
    function laddaPH(cb) {
      if (PHP.geo) { cb(PHP); return; }
      PHP.vant.push(cb);
      if (PHP.laddar) return;
      PHP.laddar = true;
      const start = () => hamtaPH().then(({ geo, mat }) => { PHP.geo = geo; PHP.mat = mat; PHP.vant.splice(0).forEach(f => f(PHP)); })
        .catch(e => { console.warn('ph-gras', e); PHP.laddar = false; if (!PHP.forsok) { PHP.forsok = 1; setTimeout(() => { if (PHP.vant.length) laddaPH(PHP.vant.pop()); }, 3000); } });   // ett nytt försök (upptagen server)
      setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(start, { timeout: 2500 }) : start()), 1200);
    }
    // Maxtree-tuva → Poly Haven-variant av samma bredd (fast val per läge); några av de korta blir svalört i gräset
    function tillPH(p) {
      if (p.typ > 5 || p.typ < 0) return p;
      const h = hash2(p.x * 1.73 + 0.5, p.z * 1.31 - 0.2);
      let A = TILL[p.typ];
      if ((p.typ === 0 || p.typ === 1 || p.typ === 4) && hash2(p.x + 3.1, p.z - 7.7) < (p.blom ?? 0.03)) A = BLOM;
      let s = 0; for (const a of A) s += a[1];
      let q = h * s, val = A[0]; for (const a of A) { q -= a[1]; if (q <= 0) { val = a; break; } }
      const i = val[0], ton = TON_PH[PHT[i][0]];
      return Object.assign({}, p, { typ: 10 + i, s: p.s * MXB[p.typ] * val[2], c: [p.c[0] * ton[0], p.c[1] * ton[1], p.c[2] * ton[2]] });
    }
    // laddas en gång, lat: först när en miljö bett om växter, och efter att huset hunnit visas
    function ladda(cb) {
      if (P.geo) { cb(P); return; }
      P.vant.push(cb);
      if (P.laddar) return;
      P.laddar = true;
      const start = () => hamta().then(({ geo, tex }) => { P.geo = geo; P.mat = material(tex); P.vant.splice(0).forEach(f => f(P)); })
        .catch(e => { console.warn('vaxt-paket', e); P.laddar = false; });
      setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(start, { timeout: 2500 }) : start()), 1200);
    }

    // poster: [{ x, y, z, s, sy, ry, typ, c: [r, g, b] }] → grupp som fylls med ett instansat nät per typ
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    // lod: [nära, långt, minsta andel] → posterna delas i rutor om 9 m (eget nät per ruta och art, så att rutor utanför bilden
    // gallras bort) och varje ruta ritar färre instanser ju längre bort kameran är (instanserna ligger i slumpad ordning)
    function grupp(poster, lod = null) {
      const g = new THREE.Group(); g.name = 'markvaxter';
      if (!poster.length || AV) return g;
      if (lod && KVAL < 1) lod = [lod[0] * 0.7, lod[1] * 0.75, lod[2] * 0.7];   // svaga enheter: glesare tidigare
      try { if (/[?&]prov=1/.test(location.search)) (window.__vaxt = window.__vaxt || []).push(g); } catch (e) { /* utan fönster */ }   // för provbilder
      if (PH) poster = poster.map(tillPH);
      console.info('miljö: markväxter', poster.length, 'st,', trianglar(poster), 'trianglar');
      const mx = poster.some(p => p.typ < 10), ph = poster.some(p => p.typ >= 10);
      let vant = (mx ? 1 : 0) + (ph ? 1 : 0);
      const klar = () => { if (--vant === 0) fyll(); };
      if (mx) ladda(klar);
      if (ph) laddaPH(klar);
      function fyll() {   // (deklaration: kan anropas direkt ovan om allt redan är laddat)
        const typer = [...new Set(poster.map(p => p.typ))].sort((a, b) => a - b);
        for (const t of typer) {
          const L0 = poster.filter(p => p.typ === t), gt = t >= 10 ? PHP.geo[t - 10] : P.geo[t], mat = t >= 10 ? PHP.mat[PHT[t - 10][0]] : P.mat;
          if (!L0.length || !gt) continue;
          const rutor = {};
          if (lod) for (const p of L0) { const k = Math.floor(p.x / 9) + ',' + Math.floor(p.z / 9); (rutor[k] || (rutor[k] = [])).push(p); }
          else rutor.alla = L0;
          for (const k in rutor) {
          const L = rutor[k];
          if (lod) L.sort((a, b) => hash2(a.x, a.z) - hash2(b.x, b.z));
          const m = new THREE.InstancedMesh(gt, mat, L.length);
          m.name = 'markvaxter-' + t;
          L.forEach((p, i) => {
            E.set(p.lx || 0, p.ry, p.lz || 0); Q.setFromEuler(E); V.set(p.x, p.y, p.z); S.set(p.s, p.s * (p.sy || 1), p.s);
            m.setMatrixAt(i, M4.compose(V, Q, S)); m.setColorAt(i, C.setRGB(p.c[0], p.c[1], p.c[2]));
          });
          m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
          m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false;
          m.userData.egen = false;              // geometrin delas mellan miljöerna och släpps inte vid miljöbyte
          m.computeBoundingSphere();
          if (lod) {
            const n = L.length, c = new THREE.Vector3(), rad = m.boundingSphere.radius;
            m.onBeforeRender = (ren, sc, cam) => {
              c.copy(m.boundingSphere.center).applyMatrix4(m.matrixWorld);
              const d = Math.max(0, cam.position.distanceTo(c) - rad * 0.6), f = d <= lod[0] ? 1 : Math.max(lod[2], 1 - (d - lod[0]) / (lod[1] - lod[0]) * (1 - lod[2]));
              m.count = Math.ceil(n * f);   // (0 långt bort: inga kvarlämnade enstaka tuvor)
            };
          }
          g.add(m);
          }
        }
        try { window.dispatchEvent(new Event('husritare:nytt')); } catch (e) { /* utan fönster */ }   // motorn ritar bara vid behov
      }
      return g;
    }

    // ---- utplacering ----
    const brus = (x, z) => {                 // mjukt värdebrus 0..1 (klumpar på ~4–8 m)
      const f = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
      const o = (x, z, k) => { const X = x * k, Z = z * k, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
        return (f(i, j) * (1 - su) + f(i + 1, j) * su) * (1 - sv) + (f(i, j + 1) * (1 - su) + f(i + 1, j + 1) * su) * sv; };
      return o(x, z, 0.17) * 0.65 + o(x + 9.1, z - 3.7, 0.45) * 0.35;
    };
    const hash2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
    const kantAv = (mal, x, z) => Math.hypot(Math.max(Math.abs(x) - mal.L / 2, 0), Math.max(Math.abs(z) - mal.W / 2, 0));
    const grundBredd = ({ L, W }) => Math.min(0.6, Math.max(0.35, 0.3 + 0.011 * (L + W)));
    // husgrundens fyra sidor som linjer (d m ut från väggen)
    const husLinjer = (mal, d) => { const a = mal.L / 2 + d, b = mal.W / 2 + d; return [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]; };
    // husets entrésida (den som dörren vetter mot) två gånger, så att framsidan får fler klumpar
    const framLinje = (mal, d) => { const H = husLinjer(mal, d), n = [[0, -1], [1, 0], [0, 1], [-1, 0]], i = n.reduce((b, v, k) => v[0] * mal.dorr.nx + v[1] * mal.dorr.nz > n[b][0] * mal.dorr.nx + n[b][1] * mal.dorr.nz ? k : b, 0); return [H[i], H[i]]; };
    // tomtgränsen (samma ram som tomtGrund i husritare-miljo.js): fram 8,5 m, bak 9 m, sidor 6,5 m
    function tomtLinjer(mal) {
      const { L, W, dorr } = mal, dn = [dorr.nx, dorr.nz], du = [-dorr.nz, dorr.nx];
      const hor = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * L / 2, b * W / 2]);
      const fA = (x, z) => x * dn[0] + z * dn[1], sA = (x, z) => x * du[0] + z * du[1];
      const f1 = Math.max(...hor.map(h => fA(...h))) + 8.5, f0 = Math.min(...hor.map(h => fA(...h))) - 9;
      const s0 = Math.min(...hor.map(h => sA(...h))) - 6.5, s1 = Math.max(...hor.map(h => sA(...h))) + 6.5;
      const P2 = (f, s) => [dn[0] * f + du[0] * s, dn[1] * f + du[1] * s];
      return [[...P2(f1, s0), ...P2(f1, s1)], [...P2(f1, s0), ...P2(f0, s0)], [...P2(f1, s1), ...P2(f0, s1)], [...P2(f0, s0), ...P2(f0, s1)]];
    }
    // färgvariation: grönt med lite gult/torrt; t = 0 frodigt, 1 torrare
    const ton = (r, t = 0.3) => { const d = r() < t ? 1 : 0, l = 0.86 + r() * 0.26; return [l * (1 + d * 0.2), l * (1 - d * 0.02), l * (0.92 - d * 0.3)]; };   // torr: varmare halmton
    const valj = (r, A) => { let s = 0; for (const [, w] of A) s += w; let q = r() * s; for (const [t, w] of A) { q -= w; if (q <= 0) return t; } return A[0][0]; };

    // allmän spridare: klumpar längs kanter (linjer och punkter) och glesare klumpar fritt i ytan där bruset är högt
    // o: { r, hy, fri(x, z, m), linjer, punkter: [[x, z, rad]], yta: [x0, z0, x1, z1], nK (klumpar), kantAndel,
    //      kantArter, ytArter: [[typ, vikt]], per: [min, max] plantor per klump, sprid: m, tri: max trianglar, torr, skala }
    function sprid(o) {
      const { r, hy, fri } = o, ut = [], per = o.per || [4, 10], sprid = o.sprid || 0.85, sk = o.skala || 1.9;
      let tri = 0;
      o = Object.assign({}, o, { tri: o.tri * KVAL });
      const linjer = o.linjer || [], punkter = o.punkter || [];
      const lLen = linjer.map(([a, b, c, d]) => Math.hypot(c - a, d - b)), lTot = lLen.reduce((s, v) => s + v, 0);
      for (let f = 0, k = 0; f < o.nK * 30 && k < o.nK && tri < o.tri; f++) {
        let cx, cz, kantK = false;
        if (r() < (o.kantAndel ?? 0.6) && (lTot || punkter.length)) {
          kantK = true;
          if (punkter.length && (!lTot || r() < 0.3)) { const [px, pz, pr] = punkter[(r() * punkter.length) | 0], a = r() * 6.283, d = pr * (1 + r() * 0.5); cx = px + Math.cos(a) * d; cz = pz + Math.sin(a) * d; }
          else {
            let q = r() * lTot, i = 0; while (i < linjer.length - 1 && q > lLen[i]) { q -= lLen[i]; i++; }
            const [a, b, c, d] = linjer[i], t = q / (lLen[i] || 1), nx = -(d - b) / (lLen[i] || 1), nz = (c - a) / (lLen[i] || 1), off = (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.6);
            cx = a + (c - a) * t + nx * off; cz = b + (d - b) * t + nz * off;
          }
        } else {
          if (o.fram && r() < 0.6) [cx, cz] = o.fram(r());   // gräsmattan framför huset (startvyn)
          else { const [x0, z0, x1, z1] = o.yta; cx = x0 + r() * (x1 - x0); cz = z0 + r() * (z1 - z0); }
          if (brus(cx, cz) < 0.42 + r() * 0.25) continue;
        }
        if (!fri(cx, cz, 0.3)) continue;
        const A = kantK ? (o.kantArter || o.ytArter) : o.ytArter, typ = valj(r, A), n = per[0] + ((r() * (per[1] - per[0] + 1)) | 0);
        k++;
        for (let j = 0; j < n && tri < o.tri; j++) {
          // tätast i mitten; ibland en annan art i klumpens kant
          const a = r() * 6.283, d = Math.sqrt(r()) * sprid * (0.5 + 0.5 * n / per[1]), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
          if (!fri(x, z, 0.12)) continue;
          const t = j > 1 && r() < 0.25 ? valj(r, o.ytArter) : typ;
          ut.push({ x, y: hy(x, z) - 0.02, z, s: sk * (kantK ? 1.12 : 0.9) * (0.75 + r() * 0.5) * (1 - 0.25 * d / sprid), sy: 0.85 + r() * 0.35, ry: r() * 6.283, lx: (r() - 0.5) * 0.12, lz: (r() - 0.5) * 0.12, typ: t, c: ton(r, o.torr ?? 0.25) });
          tri += TRI[t];
        }
      }
      return ut;
    }
    // gräsytor nära huset, gemensamt för miljöerna
    function bas(mal, extra = () => true) {
      const gb = grundBredd(mal);
      return (x, z, m) => !mal.blockerad(x, z, m + 0.25) && !(mal.trappa && mal.trappa(x, z, m + 0.25)) && !(mal.sidodorrar || []).some(d => Math.hypot(x - d.x, z - d.z) < 1.3 + m)
        && kantAv(mal, x, z) > gb + 0.75 && extra(x, z, m);
    }
    // slumpad punkt på gräsmattan framför entrén: 1,5–9 m ut från fasaden, husets bredd + 6 m åt sidorna
    const framYta = (mal, r) => () => { const { L, W, dorr } = mal, dn = [dorr.nx, dorr.nz], du = [-dorr.nz, dorr.nx], djup = Math.abs(dn[0]) > 0.5 ? L / 2 : W / 2, bred = Math.abs(dn[0]) > 0.5 ? W / 2 : L / 2, f = djup + 1.5 + r() * 7.5, s = (r() - 0.5) * 2 * (bred + 6); return [dn[0] * f + du[0] * s, dn[1] * f + du[1] * s]; };
    const GRAN = 22;   // hur långt ut från huset växterna sprids (m)
    const ytaRunt = (mal, d = GRAN) => [-mal.L / 2 - d, -mal.W / 2 - d, mal.L / 2 + d, mal.W / 2 + d];

    // trädgården: kantklumpar vid husgrunden, staketet/häckarna och stenarna; fria klumpar på gräsmattan
    function tradgard({ mal, hy, sten = [], r = slumpFro(4848) }) {
      const gb = grundBredd(mal), nara = (x, z) => kantAv(mal, x, z) < GRAN, T = tomtLinjer(mal);
      // framsidan (husets entrésida och staketet fram) syns i startvyn: de linjerna räknas dubbelt
      const ut = sprid({ r, hy, fri: bas(mal, nara), linjer: [...husLinjer(mal, gb + 1.15), ...framLinje(mal, gb + 1.15), ...T, T[0], T[0]], punkter: sten, yta: ytaRunt(mal, 14), fram: framYta(mal, r), nK: 64, kantAndel: 0.6,
        kantArter: [[2, 3], [3, 3], [0, 3], [5, 2], [4, 1]], ytArter: [[0, 4], [1, 3], [4, 3], [2, 1]], tri: 95000 });
      return PH ? ut.concat(matta({ hy, fri: bas(mal, nara), fram: framYta(mal, slumpFro(4747)), r: slumpFro(4646), n: 230 })) : ut;
    }
    // Poly Haven: kort gräs (bermudalappar, små tuvor, lite svalört) glest på gräsmattan framför huset, där startvyn
    // och närbilderna tittar; fotomarken bär resten. n = antal försök (före gallringen)
    function matta({ hy, fri, fram, r, n }) {
      const ut = [];
      for (let i = 0; i < n * KVAL; i++) {
        const [x, z] = fram(r());
        if (brus(x * 1.6 + 5, z * 1.6 - 2) < 0.3 + r() * 0.2 || !fri(x, z, 0.1)) continue;
        const typ = r() < 0.8 ? 1 : 4;
        ut.push({ x, y: hy(x, z) - 0.03, z, s: 2.6 + r() * 0.9, sy: 0.55 + r() * 0.25, ry: r() * 6.283, lx: (r() - 0.5) * 0.12, lz: (r() - 0.5) * 0.12, typ, c: ton(r, 0.06), blom: 0.05 });
      }
      return ut;
    }
    // skogen (inte vintern): glänta runt huset, starr och tuvor vid gärdsgården och stenblocken
    function skog({ mal, hy, sten = [], r = slumpFro(4949) }) {
      const gb = grundBredd(mal), nara = (x, z) => kantAv(mal, x, z) < 15;
      return sprid({ r, hy, fri: bas(mal, nara), linjer: [...husLinjer(mal, gb + 1.15), ...tomtLinjer(mal)], punkter: sten, yta: ytaRunt(mal, 15), nK: PH ? 26 : 36, kantAndel: 0.65,   // (Poly Haven: glesare i gläntan)
        kantArter: [[3, 4], [5, 3], [2, 2], [0, 1]], ytArter: [[3, 2], [0, 2], [5, 2], [1, 1]], tri: PH ? 50000 : 70000, torr: 0.35 });
    }
    // vid sjön: rajgräs och hirs på land, sandrör i strandkanten. strand(x, z) → 0 på land … 1 vid vattnet (null = utanför gräset)
    function kust({ mal, hy, strand, stig = null, r = slumpFro(5050) }) {
      const gb = grundBredd(mal), land = (x, z) => { const q = strand(x, z); return q !== null && q < 0.55 && kantAv(mal, x, z) < GRAN; };
      const ut = sprid({ r, hy, fri: bas(mal, land), linjer: [...husLinjer(mal, gb + 1.15), ...framLinje(mal, gb + 1.15)], yta: ytaRunt(mal), fram: framYta(mal, r), nK: 0, kantAndel: 0.55,
        kantArter: [[2, 3], [0, 3], [3, 2], [4, 1]], ytArter: [[0, 4], [1, 3], [4, 2], [2, 2]], tri: 60000, torr: 0.35 });
      const sand = (x, z) => { const q = strand(x, z); return q !== null && q > 0.45 && kantAv(mal, x, z) < GRAN + 6 && (!stig || stig(x, z) > 0.9); };   // (sandröret är upp till 1,7 m brett)   // (aldrig genom bryggor, boden, bastun)
      let tri = ut.reduce((s, p) => s + TRI[p.typ], 0);
      return ut.concat(sprid({ r, hy, fri: bas(mal, sand), yta: ytaRunt(mal, GRAN + 6), nK: 26, kantAndel: 0, ytArter: [[6, 5], [2, 1]], per: [2, 6], sprid: 1.0, skala: 1.15, tri: Math.max(0, 110000 - tri), torr: 0.5 }),
        kustAng({ mal, hy, strand, stig, r: slumpFro(5252) }));
    }
    // ängen vid sjön: ett tätt fält av riktiga tuvor över hela tomten (jitterrutnät, tätheten följer bruset i fläckar),
    // kort gräs nära huset och framför det, högre ängsgräs (kavelhirs, starr, sandrör) i tuvor mot stranden och glest vid stigarna.
    // Ritas med lod i grupp(): rutor nära kameran fulla, långt bort glesa.
    function kustAng({ mal, hy, strand, stig, r }) {
      const ut = [], gb = grundBredd(mal), steg = 0.64 / Math.sqrt(KVAL), R = 34;
      for (let x = -R; x < R; x += steg) for (let z = -R; z < R; z += steg) {
        const px = x + (r() - 0.5) * steg * 0.95, pz = z + (r() - 0.5) * steg * 0.95, k = kantAv(mal, px, pz);
        if (k > 30 || k < gb + 0.55) continue;
        const s = strand(px, pz);
        if (s === null) continue;
        // ut i sanden (s > 1, q 9,2–11,3): gräset glesnar ut till enstaka strandgräs- och sandrörstuvor
        if (s > 1.0) {
          const g = (1.29 - s) / 0.29;
          if (r() > g * g * 0.5 || mal.blockerad(px, pz, 0.12) || (stig && stig(px, pz) < 0.9)) continue;
          const typ = r() < 0.35 ? 6 : r() < 0.6 ? 2 : 0, sk = typ === 6 ? 0.6 + r() * 0.4 : 1.6 + r() * 0.7;
          ut.push({ x: px, y: hy(px, pz) - 0.03, z: pz, s: sk, sy: 0.9 + r() * 0.5, ry: r() * 6.283, lx: (r() - 0.5) * 0.2, lz: (r() - 0.5) * 0.2, typ, c: ton(r, 0.35).map((v, i) => v * [1.02, 1.04, 0.8][i]) });
          continue;
        }
        const b = brus(px, pz), b2 = brus(px * 2.7 + 31, pz * 2.7 - 17);
        if (r() > 0.86 + b * 0.14) continue;
        if (k < 5.5 && r() < 0.75) continue;   // klippt gräsmatta närmast huset: fotomarken bär den, bara enstaka låga tuvor   // nästan jämn täthet: en sammanhängande gräsmatta, inga glesa fläckar
        const st = stig ? stig(px, pz) : 99;
        if (st < 0.32) continue;
        if (mal.blockerad(px, pz, 0.12) || (mal.trappa && mal.trappa(px, pz, 0.25)) || (mal.sidodorrar || []).some(d => Math.hypot(px - d.x, pz - d.z) < 1.2)) continue;
        // högt: mot stranden (s), i tuvor (b2), aldrig närmast huset eller tätt vid stigen
        const hog = s > 0.3 && b2 > 0.7 - s * 0.45 && k > 6 && st > 1.1;   // (färre spridda höga tuvor: de lästes som ogräs)
        let typ, sk, sy;
        // (tuvornas egna mått: rajgräs 0,27 × 0,24 m, liten 0,16 × 0,16, kavelhirs 0,38 × 0,5, starr 0,5 × 0,38, sandrör 1,5 × 0,75)
        if (hog) { typ = valj(r, s > 0.55 ? [[6, 3], [3, 3], [2, 3]] : [[2, 4], [3, 3], [0, 3], [6, 1]]); sk = typ === 6 ? 0.9 + r() * 0.5 : 2.0 + r() * 0.9; sy = (typ === 6 ? 1.1 : 1.25) + r() * 0.5 + s * 0.3; }
        // klippt gräsmatta närmast huset (k < 7: låga, jämna tuvor), sedan mjukt högre ängsgräs utåt; inga mörka starrtuvor i mattan
        else { const ang = Math.min(1, Math.max(0, (k - 6) / 9)); typ = valj(r, k < 7 ? [[1, 8], [0, 2]] : [[1, 8], [0, 3], [4, 2]]); sk = ((typ === 1 || typ === 4) ? 2.7 + r() * 0.8 : 2.0 + r() * 0.5) * (st < 0.9 ? 0.75 : 1); sy = (0.5 + 0.12 * r()) * (1 - ang) + (0.85 + r() * 0.45) * ang; }
        ut.push({ x: px, y: hy(px, pz) - 0.03, z: pz, s: sk, sy, ry: r() * 6.283, lx: (r() - 0.5) * 0.16, lz: (r() - 0.5) * 0.16, typ, c: ton(r, hog ? 0.18 : 0.03).map((v, i) => (0.95 + 0.2 * v) * [1.04, 1.1, 0.74][i]) });   // (jämnare ton: inga enstaka mörka eller ljusa prickar)   // friskt gulgrönt sommargräs
      }
      return ut;
    }
    // villaområdet: vår tomt (husgrunden) och grannarnas tomter (husgrunder och staket mot gatan), aldrig på gata,
    // trottoar, uppfarter, gångar, altaner eller grus. V = data från villaNara (se anropet där).
    function villa({ mal, hy, ledig, iGata, svAv, latAv, pt, uppfarter, YT, husR, tomtD, ram = null, r = slumpFro(5151) }) {
      const gb = grundBredd(mal), R = 46;
      const ytor = YT.map(y => y.P.map(p => [p[0], p[2]]));
      // ytor: konvexa fyrhörningar (gångar, altaner, grus); valfri ordning på hörnen, marginal m
      const iYta = (x, z, m) => ytor.some(q => { let pos = true, neg = true; for (let i = 0; i < q.length; i++) { const [ax, az] = q[i], [bx, bz] = q[(i + 1) % q.length], ex = bx - ax, ez = bz - az, c = (ex * (z - az) - ez * (x - ax)) / (Math.hypot(ex, ez) || 1); if (c < -m) pos = false; if (c > m) neg = false; } return pos || neg; });
      const fri = (x, z, m) => {
        if (Math.hypot(x, z) > R) return false;
        const a = svAv(x, z), b = latAv(x, z);
        if (iGata(a, b, 0.6 + m)) return false;
        const k = kantAv(mal, x, z);
        if (k < 7) { if (mal.blockerad(x, z, m + 0.25) || (mal.trappa && mal.trappa(x, z, m + 0.25)) || k < gb + 0.75) return false; }
        else if (!ledig(a, b, m + 0.35)) return false;
        if (uppfarter.some(([a0, b0, a1, b1, w]) => segAv(a, b, a0, b0, a1, b1) < w / 2 + m + 0.3)) return false;
        return !iYta(x, z, m + 0.15);
      };
      const linjer = [...husLinjer(mal, gb + 1.15), ...framLinje(mal, gb + 1.15)];
      husR.forEach(h => {   // grannhusens grunder, 1 m ut
        const hl = h.L / 2 + 1, hw = h.W / 2 + 1, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => pt(h.sv + h.ax[0] * u * hl + h.f[0] * v * hw, h.lat + h.ax[1] * u * hl + h.f[1] * v * hw));
        if (Math.hypot(...c[0]) > R + 10) return;
        for (let i = 0; i < 4; i++) linjer.push([...c[i], ...c[(i + 1) % 4]]);
      });
      tomtD.forEach(d => {   // grannarnas staket mot gatan (insidan), där klipparen inte kommer åt
        const ZF = d.typ.W / 2 + 5.4 - 0.3, a = pt(...d.lok(-12, ZF)), b = pt(...d.lok(12, ZF));
        if (Math.hypot(...a) < R + 10) linjer.push([...a, ...b]);
      });
      // vår tomt först (egen budget, syns i startvyn), sedan grannarnas. Med ram (staketet från villaNara): klumpar längs
      // staketets insida, vid grinden och längs gången, i varmare och torrare toner (kavelhirs med ax) mot den klippta mattan
      let egen;
      if (ram && ram.svF !== undefined) {
        const { svF, svB, lat0, lat1, latG, svG0 } = ram, P = (a, b) => pt(a, b), L2 = (a0, b0, a1, b1) => [...P(a0, b0), ...P(a1, b1)];
        // rabatterna (villaNara) längs staketets insida (1,35 m) och längs gången från grinden (±1,6 m) får inga klumpar
        const iRabatt = (a, b) => a > svF - 1.35 || (latG !== null && Math.abs(b - latG) < 1.6 && a > (ram.s1 ?? svG0) - 0.2);
        const inne = (x, z, m) => { const a = svAv(x, z), b = latAv(x, z); return a < svF - 0.2 && a > svB + 0.3 && b > lat0 + 0.3 && b < lat1 - 0.3 && !iRabatt(a, b) && fri(x, z, m); };
        const stak = L2(svF - 1.6, lat0 + 0.6, svF - 1.6, lat1 - 0.6), lin = [...linjer.slice(4, 6), stak, stak, L2(svF - 0.6, lat0 + 0.6, svB + 0.6, lat0 + 0.6), L2(svF - 0.6, lat1 - 0.6, svB + 0.6, lat1 - 0.6)];
        const pkt = [];

        egen = sprid({ r, hy, fri: inne, linjer: lin, punkter: pkt, yta: ytaRunt(mal, 12), fram: framYta(mal, r), nK: 90, kantAndel: 0.9, per: [3, 7],
          kantArter: [[2, 6], [1, 2], [3, 1], [0, 1], [4, 1]], ytArter: [[1, 3], [2, 2], [0, 1]], tri: 60000, torr: 0.5 });
      } else egen = sprid({ r, hy, fri: (x, z, m) => kantAv(mal, x, z) < 14 && fri(x, z, m), linjer: [...linjer.slice(0, 6), ...framLinje(mal, grundBredd(mal) + 1.15), ...tomtLinjer(mal), tomtLinjer(mal)[0], tomtLinjer(mal)[0]], yta: ytaRunt(mal, 12), fram: framYta(mal, r), nK: 64, kantAndel: 0.55,
        kantArter: [[2, 3], [3, 2], [0, 3], [5, 2], [4, 1]], ytArter: [[0, 4], [1, 3], [4, 2]], tri: 70000, torr: 0.2 });
      return egen.concat(sprid({ r, hy, fri: (x, z, m) => kantAv(mal, x, z) > 10 && fri(x, z, m), linjer: linjer.slice(6), yta: [-R, -R, R, R], nK: 50, kantAndel: 0.8,
        kantArter: [[2, 3], [3, 2], [0, 3], [5, 2], [4, 1]], ytArter: [[0, 4], [1, 3], [4, 2]], tri: 62000 - trianglar(egen) / KVAL, torr: 0.2 }));   // (sprid gångrar med KVAL; grannarnas tomter syns knappt i diset)
    }
    const segAv = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); return Math.hypot(x - ax - ex * t, z - az - ez * t); };

    function slumpFro(fro) { let s = fro >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    const trianglar = poster => poster.reduce((s, p) => s + triTyp(p.typ), 0);
    return { grupp, tradgard, skog, kust, villa, trianglar };
  }

  return skapaVaxtPaket;
})();

// ==== blommor – kopia av idealhus/husritare-blommor.js (Bygg online), anpassad: sökvägar till 3d/, inga importer ====
function skapaBlommor(THREE, K) {
  let ATLAS = null, MAT = null, JMAT = null;
  const AV = (() => { try { return /[?&]blommor=0/.test(location.search); } catch (e) { return false; } })();
  const SVAG = (() => { try { return matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 760; } catch (e) { return false; } })();
  function slump(s) { s = (s >>> 0) % 2147483646 + 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  // ---- atlasens rutor: [kolumn, rad, bredd, höjd] i enheter om 256 px (8 × 8) ----
  const CELL = {
    lavAx: [0, 0, 1, 2], salAx: [1, 0, 1, 2], lupAx: [2, 0, 1, 2], lavBlad: [3, 0, 1, 2], gronTuva: [4, 0, 1, 2], katt: [5, 0, 2, 2],
    ros: [7, 0, 1, 1], rosKnopp: [7, 1, 1, 1],
    rosBlad: [0, 2, 2, 2], pion: [2, 2, 2, 2], pionBlad: [4, 2, 2, 2], funkia: [6, 2, 2, 2],
    prast: [0, 4, 1, 1], tagetes: [1, 4, 1, 1], ringbl: [2, 4, 1, 1], pelBlom: [3, 4, 1, 1], pelBlad: [4, 4, 1, 1], lupBlad: [5, 4, 1, 1],
    stjalk: [6, 4, 1, 1], tagBlad: [7, 4, 1, 1], salBlad: [0, 5, 1, 1], pionKnopp: [1, 5, 1, 1], grasTuva: [2, 5, 1, 2], vippa: [3, 5, 1, 2],
    kattTopp: [4, 5, 2, 2],
  };
  // stjälkrutans remsor (u-intervall inom rutan): grön, mörkt lila (salvia), gråáltal (lavendel), rödbrun (ros, pion)
  const STJ = { gron: [0.04, 0.2], lila: [0.29, 0.45], gra: [0.54, 0.7], rod: [0.79, 0.95] };

  // ---- målning ----
  const hx = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const css = (c, a = 1) => `rgba(${Math.max(0, Math.min(255, c[0])) | 0},${Math.max(0, Math.min(255, c[1])) | 0},${Math.max(0, Math.min(255, c[2])) | 0},${a})`;
  const ljus = (c, k) => c.map(v => v * k);
  // blad/kronblad längs en böjd mittlinje: bas (x, y), riktning ang (0 = uppåt), längd, halv bredd, profil p(t),
  // böj (sidledes, andel av längden), färg vid basen → spetsen; nerv: mittnerv och sidonerver; tand: sågtandad kant
  function blad(g, x, y, ang, len, wid, prof, bk, c0, c1, o = {}) {
    const dx = Math.sin(ang), dy = -Math.cos(ang), nx = -dy, ny = dx, n = 18, L = [], R = [], M = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, mx = x + dx * len * t + nx * bk * len * t * t, my = y + dy * len * t + ny * bk * len * t * t;
      let w = wid * prof(t);
      if (o.tand) w *= 1 + o.tand * (Math.abs(Math.sin(t * Math.PI * (o.tandN || 7))) - 0.5);
      if (o.flik) w *= 1 + o.flik * Math.sin(t * Math.PI * (o.flikN || 3));
      const tx = dx + 2 * nx * bk * t, ty = dy + 2 * ny * bk * t, tl = Math.hypot(tx, ty), px = -ty / tl, py = tx / tl;
      L.push([mx + px * w, my + py * w]); R.push([mx - px * w, my - py * w]); M.push([mx, my, px, py, w]);
    }
    const gr = g.createLinearGradient(x, y, x + dx * len, y + dy * len);
    gr.addColorStop(0, css(c0)); gr.addColorStop(1, css(c1));
    if (o.mitt) gr.addColorStop(0.5, css(o.mitt));
    g.fillStyle = gr; g.beginPath(); g.moveTo(...L[0]);
    for (const p of L) g.lineTo(p[0], p[1]);
    for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
    g.closePath(); g.fill();
    // kantljus (blanka blad) eller mörk kant
    if (o.kant) { g.strokeStyle = css(o.kant, 0.35); g.lineWidth = Math.max(0.8, wid * 0.08); g.stroke(); }
    if (o.nerv) {
      g.strokeStyle = css(o.nerv, o.nervA || 0.55); g.lineWidth = Math.max(0.7, wid * (o.nervB || 0.09)); g.beginPath();
      M.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
      if (o.sido) {
        g.lineWidth = Math.max(0.5, wid * 0.045); g.strokeStyle = css(o.nerv, (o.nervA || 0.55) * 0.6);
        for (let i = 2; i < n - 1; i += o.sidoSteg || 2) for (const s of [-1, 1]) {
          const p = M[i], q = M[Math.min(n, i + (o.sidoVinkel || 3))];
          g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0] + s * p[2] * p[4] * 0.5, p[1] + s * p[3] * p[4] * 0.5, q[0] + s * q[2] * q[4] * 0.9, q[1] + s * q[3] * q[4] * 0.9); g.stroke();
        }
      }
    }
  }
  const P = {
    lans: t => Math.pow(Math.sin(Math.PI * t), 0.8) * (1 - 0.35 * t),
    smal: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * (1 - 0.6 * t),
    oval: t => Math.pow(Math.sin(Math.PI * t), 0.6),
    agg: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.55),            // äggrund, bredast nära basen (funkia)
    kron: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 1.25)), 0.55),           // kronblad, bredast ute
    spets: t => (1 - t) * Math.pow(Math.min(1, t * 6), 0.5),
  };
  function ell(g, x, y, rx, ry, rot, fill) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, Math.max(0.3, rx), Math.max(0.3, ry), rot, 0, Math.PI * 2); g.fill(); }
  // kronblad som pekar ut från (cx, cy) i vinkel a: bas mörkare, spets ljus, fina ådror
  function kron(g, cx, cy, a, len, wid, c0, c1, r, adra = 0.12) {
    blad(g, cx, cy, a, len, wid, P.kron, (r() - 0.5) * 0.12, c0, c1, { kant: ljus(c1, 1.05) });
    if (adra) {
      g.strokeStyle = css(ljus(c0, 0.85), adra); g.lineWidth = 0.6;
      for (let k = -2; k <= 2; k++) { const b = a + k * wid / len * 0.35; g.beginPath(); g.moveTo(cx + Math.sin(a) * len * 0.1, cy - Math.cos(a) * len * 0.1); g.lineTo(cx + Math.sin(b) * len * 0.85, cy - Math.cos(b) * len * 0.85); g.stroke(); }
    }
  }

  const MALA = {
    // lavendel: kransar av små lila blommor med grålila foder, glesare nertill, spetsig topp
    lavAx(g, W, H, r) {
      for (let k = 0; k < 3; k++) {
        const x0 = W * (0.22 + k * 0.28), n = 10;
        g.strokeStyle = css(hx('#7d8a6c')); g.lineWidth = 3; g.beginPath(); g.moveTo(x0, H); g.lineTo(x0, H * 0.06); g.stroke();
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1), y = H * (0.97 - 0.9 * Math.pow(t, 0.85)) - (i === 0 ? 0 : H * 0.05), bw = W * 0.09 * (1 - 0.55 * t) + 3;
          for (let j = 0; j < 9; j++) {
            const u = (j / 8 - 0.5) * 2, x = x0 + u * bw + (r() - 0.5) * 3, yy = y + (r() - 0.5) * H * 0.03 - Math.abs(u) * 4;
            const fo = mix(hx('#4e3f6e'), hx('#66548a'), r()), bl = mix(hx('#6a3fb4'), hx('#9877da'), r());
            ell(g, x, yy + 5, 5, 9, u * 0.4, css(fo));
            ell(g, x + u * 2, yy - 3, 6.5 + r() * 2.5, 8, u * 0.5, css(bl));
            ell(g, x + u * 2 - 1, yy - 5, 2.2, 2.4, 0, css(ljus(bl, 1.18), 0.8));
          }
        }
      }
    },
    // stäppsalvia: mörklila stjälk med blåvioletta läppblommor parvis och rödlila högblad
    salAx(g, W, H, r) {
      for (let k = 0; k < 3; k++) {
        const x0 = W * (0.2 + k * 0.3), n = 13;
        g.strokeStyle = css(hx('#4a2f52')); g.lineWidth = 3.5; g.beginPath(); g.moveTo(x0, H); g.lineTo(x0, H * 0.03); g.stroke();
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1), y = H * (0.95 - 0.9 * t), s = 1 - 0.45 * t;
          ell(g, x0, y + 3, 7 * s, 4 * s, 0, css(hx('#6a2f6e')));
          for (const sd of [-1, 1]) {
            if (t > 0.85 && r() < 0.5) continue;
            const c = mix(hx('#4b36a6'), hx('#7a5ed6'), r()), a = sd * (0.9 + r() * 0.4);
            blad(g, x0 + sd * 3, y, a, 20 * s, 5.5 * s, P.oval, -sd * 0.15, ljus(c, 0.8), c, {});
            ell(g, x0 + sd * 15 * s, y - 2, 4 * s, 3 * s, 0, css(ljus(c, 1.15)));
          }
        }
      }
    },
    // lupin: konisk spira av ärtblommor (vit/grå, färgas per planta), gröna knoppar i toppen
    lupAx(g, W, H, r) {
      const x0 = W / 2, n = 15;
      g.strokeStyle = css(hx('#5a7a3a')); g.lineWidth = 6; g.beginPath(); g.moveTo(x0, H); g.lineTo(x0, H * 0.02); g.stroke();
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), y = H * (0.96 - 0.92 * t), bw = W * 0.36 * (1 - 0.72 * t) + 4, knopp = t > 0.78;
        for (let j = 0; j < 6; j++) {
          const u = (j / 5 - 0.5) * 2, x = x0 + u * bw + (r() - 0.5) * 4, s = (1 - 0.55 * t) * (0.9 + r() * 0.2);
          if (knopp) { ell(g, x, y, 7 * s, 9 * s, u * 0.3, css(mix(hx('#b7c49a'), hx('#d8dcc6'), r()))); continue; }
          ell(g, x, y + 8 * s, 15 * s, 11 * s, u * 0.2, css(hx('#9a9a9e')));              // kölen (skugga)
          ell(g, x, y - 2 * s, 17 * s, 15 * s, u * 0.3, css(mix(hx('#d6d4da'), hx('#f4f2f6'), r())));   // fanan
          ell(g, x - 2 * s, y - 5 * s, 5 * s, 4 * s, 0, css(hx('#ffffff'), 0.65));
        }
      }
    },
    // lavendelns blad: fontän av smala silvergröna blad
    lavBlad(g, W, H, r) {
      for (let i = 0; i < 110; i++) {
        const a = (r() - 0.5) * 1.7, len = H * (0.4 + r() * 0.55) * (1 - Math.abs(a) * 0.3), c = mix(hx('#56684c'), hx('#93a386'), r());
        blad(g, W / 2 + (r() - 0.5) * W * 0.3, H, a, len, 3.6 + r() * 2.2, P.smal, a * 0.35, ljus(c, 0.7), c, { nerv: ljus(c, 1.15), nervA: 0.35 });
      }
    },
    // basblad (prästkrage, salvia, margerit): mörkare gröna lansettlika blad
    gronTuva(g, W, H, r) {
      for (let i = 0; i < 26; i++) {
        const a = (r() - 0.5) * 1.8, len = H * (0.35 + r() * 0.45) * (1 - Math.abs(a) * 0.25), c = mix(hx('#3d6129'), hx('#6a9244'), r());
        blad(g, W / 2 + (r() - 0.5) * W * 0.3, H, a, len, 9 + r() * 6, P.lans, a * 0.4, ljus(c, 0.65), c, { nerv: ljus(c, 1.25), nervA: 0.4, tand: r() < 0.5 ? 0.25 : 0, tandN: 9 });
      }
    },
    // kattmynta: luftiga bågar av stjälkar med små gråaktiga hjärtblad och blålila blomkransar
    katt(g, W, H, r) {
      for (let i = 0; i < 34; i++) {
        const a = (r() - 0.5) * 2.2, len = H * (0.5 + r() * 0.45), x0 = W / 2 + (r() - 0.5) * 40, bk = (r() - 0.5) * 0.6 + a * 0.2;
        const pt = t => { const dx = Math.sin(a), dy = -Math.cos(a); return [x0 + dx * len * t - dy * bk * len * t * t, H + dy * len * t + dx * bk * len * t * t]; };
        g.strokeStyle = css(hx('#6d7d5c')); g.lineWidth = 2; g.beginPath();
        for (let k = 0; k <= 12; k++) { const p = pt(k / 12); k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
        g.stroke();
        for (let k = 1; k <= 12; k++) {
          const t = k / 12, p = pt(t);
          if (t < 0.5) for (const s of [-1, 1]) { const c = mix(hx('#6a7f60'), hx('#9aab8e'), r()); blad(g, p[0], p[1], a + s * 1.1, 17 + r() * 7, 8, P.oval, 0, ljus(c, 0.8), c, { tand: 0.3, tandN: 5 }); }
          else for (let j = 0; j < 9; j++) {
            const c = mix(hx('#6560c4'), hx('#a29ce8'), r());
            ell(g, p[0] + (r() - 0.5) * 20, p[1] + (r() - 0.5) * 14, 5 + r() * 2.5, 3.5 + r() * 1.5, r() * 3, css(c));
            ell(g, p[0] + (r() - 0.5) * 10, p[1] + (r() - 0.5) * 8, 2, 1.5, 0, css(hx('#5f6e58'), 0.7));
          }
        }
      }
    },
    // kattmyntan uppifrån: samma blomkransar i ett runt moln (lutade kort i toppen)
    kattTopp(g, W, H, r) {
      for (let i = 0; i < 380; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * W * 0.46, x = W / 2 + Math.cos(a) * d, y = H / 2 + Math.sin(a) * d;
        if (r() < 0.45) { const c = mix(hx('#728669'), hx('#a3b298'), r()); blad(g, x, y, r() * 6.28, 14 + r() * 6, 6.5, P.oval, 0, ljus(c, 0.8), c, { tand: 0.3, tandN: 5 }); }
        else for (let j = 0; j < 4; j++) ell(g, x + (r() - 0.5) * 12, y + (r() - 0.5) * 12, 3.5 + r() * 2, 2.6, r() * 3, css(mix(hx('#6e6ac0'), hx('#aaa4ea'), r())));
      }
    },
    // fylld ros uppifrån (ljus, färgas per planta): yttre breda kronblad, kupade inre kransar, mörk spiral i mitten
    ros(g, W, H, r) {
      const cx = W / 2, cy = H / 2, R = W * 0.46;
      for (let k = 0; k < 4; k++) {   // fyra kransar utifrån och in
        const n = [6, 7, 7, 6][k], rr = R * [1, 0.8, 0.6, 0.4][k], off = r() * 6.28;
        for (let i = 0; i < n; i++) kron(g, cx, cy, off + i / n * 6.283, rr, rr * 0.48, mix(hx('#a8999b'), hx('#c9bcbe'), k / 3), mix(hx('#f6f0f0'), hx('#fffafa'), k / 3), r, 0.1);
        g.fillStyle = css(hx('#6a5a5c'), 0.18); g.beginPath(); g.arc(cx, cy, rr * 0.35, 0, 6.283); g.fill();
      }
      g.strokeStyle = css(hx('#8a7a7c'), 0.7); g.lineWidth = 2.2;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(cx + (r() - 0.5) * 6, cy + (r() - 0.5) * 6, R * (0.05 + i * 0.045), r() * 6, r() * 6 + 3.6); g.stroke(); }
    },
    // halvöppen ros från sidan: kupa av kronblad, gröna foderblad under
    rosKnopp(g, W, H, r) {
      const cx = W / 2, by = H * 0.8;
      for (let i = 0; i < 5; i++) { const a = Math.PI + (i / 4 - 0.5) * 2.2; blad(g, cx, by - 6, a, H * 0.28, 7, P.smal, (r() - 0.5) * 0.5, hx('#2f4c22'), hx('#4f7536'), {}); }
      for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) {
        const a = (i / 4 - 0.5) * (1.6 - k * 0.4), c0 = mix(hx('#b5a8aa'), hx('#d8cdce'), k / 2), c1 = mix(hx('#f8f2f2'), hx('#fffcfc'), k / 2);
        blad(g, cx + (i / 4 - 0.5) * W * (0.35 - k * 0.1), by, a, H * (0.62 - k * 0.1), W * (0.2 - k * 0.03), P.oval, (r() - 0.5) * 0.2, c0, c1, { kant: hx('#ffffff') });
      }
    },
    // rosens blad: parbladiga med 5–7 sågtandade, blanka småblad, rödbruna skott
    rosBlad(g, W, H, r) {
      for (let i = 0; i < 26; i++) {
        const a = (r() - 0.5) * 2.6, x0 = W / 2 + (r() - 0.5) * W * 0.35, len = H * (0.25 + r() * 0.3), y0 = H - r() * H * 0.35;
        const dx = Math.sin(a), dy = -Math.cos(a), ung = r() < 0.06;
        g.strokeStyle = css(hx('#4a3a26')); g.lineWidth = 2.2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + dx * len, y0 + dy * len); g.stroke();
        for (let k = 0; k < 3; k++) {
          const t = 0.35 + k * 0.28, px = x0 + dx * len * t, py = y0 + dy * len * t;
          for (const s of [-1, 1]) {
            const c = ung ? mix(hx('#5a4a2a'), hx('#7a6a3a'), r()) : mix(hx('#22401c'), hx('#3f6a2e'), r());
            blad(g, px, py, a + s * 1.05, 30 + r() * 10, 12 + r() * 3, P.lans, s * 0.1, ljus(c, 0.75), c, { nerv: ljus(c, 1.35), nervA: 0.45, sido: true, tand: 0.22, tandN: 8, kant: hx('#c8d8b0') });
          }
        }
        const c = mix(hx('#22401c'), hx('#3f6a2e'), r());
        blad(g, x0 + dx * len, y0 + dy * len, a, 34 + r() * 8, 13, P.lans, 0, ljus(c, 0.75), c, { nerv: ljus(c, 1.35), nervA: 0.45, sido: true, tand: 0.22, tandN: 8, kant: hx('#c8d8b0') });
      }
    },
    // fylld pion uppifrån: breda skyddsblad ytterst och en kupol av krusiga, tätt packade kronblad
    pion(g, W, H, r) {
      const cx = W / 2, cy = H / 2, R = W * 0.47;
      for (let i = 0; i < 8; i++) kron(g, cx, cy, i / 8 * 6.283 + r() * 0.3, R, R * 0.5, hx('#a39a9c'), hx('#f4efef'), r, 0.14);
      for (let i = 0; i < 150; i++) {
        const t = Math.pow(i / 150, 0.8), a = r() * 6.283, d = R * 0.78 * (1 - t) * Math.sqrt(r() * 0.5 + 0.5), l = R * (0.32 - 0.16 * t) * (0.7 + r() * 0.5);
        const x = cx + Math.cos(a) * d * 0.5, y = cy + Math.sin(a) * d * 0.5, k = 0.72 + 0.28 * t;
        blad(g, x, y, a + Math.PI / 2 + (r() - 0.5) * 2, l, l * 0.5, P.kron, (r() - 0.5) * 0.6, ljus(hx('#c9bfc1'), k * 0.85), ljus(hx('#fffafa'), Math.min(1, k * 1.04)), { tand: 0.18, tandN: 6, kant: hx('#ffffff') });
      }
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.75, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,40,45,0.18)');
      g.fillStyle = gr; g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    },
    pionKnopp(g, W, H, r) {
      const cx = W / 2, cy = H * 0.55;
      for (let i = 0; i < 4; i++) blad(g, cx, cy + 30, Math.PI + (i / 3 - 0.5) * 2.4, 60, 16, P.oval, 0, hx('#3a5a28'), hx('#5d823e'), { nerv: hx('#7d9a5a') });
      const gr = g.createRadialGradient(cx - 20, cy - 25, 5, cx, cy, 80); gr.addColorStop(0, css(hx('#fff8f8'))); gr.addColorStop(1, css(hx('#b5a6a8')));
      ell(g, cx, cy, 72, 80, 0, gr);
      for (let i = 0; i < 6; i++) { g.strokeStyle = css(hx('#9a8a8c'), 0.4); g.lineWidth = 2; g.beginPath(); g.arc(cx, cy + 10, 30 + i * 8, Math.PI * 1.1 + r() * 0.3, Math.PI * 1.6 + r() * 0.4); g.stroke(); }
    },
    // pionens blad: djupt flikade, gröna med rödaktiga skaft
    pionBlad(g, W, H, r) {
      for (let i = 0; i < 16; i++) {
        const a = (r() - 0.5) * 2.4, x0 = W / 2 + (r() - 0.5) * W * 0.3, y0 = H - r() * H * 0.2, len = H * (0.3 + r() * 0.25), dx = Math.sin(a), dy = -Math.cos(a);
        g.strokeStyle = css(hx('#6a3a2c')); g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + dx * len, y0 + dy * len); g.stroke();
        for (const [da, l] of [[-0.75, 0.75], [0, 1], [0.75, 0.75], [-1.5, 0.55], [1.5, 0.55]]) {
          const c = mix(hx('#2f5a28'), hx('#4f7d3a'), r());
          blad(g, x0 + dx * len, y0 + dy * len, a + da, H * 0.22 * l * (0.8 + r() * 0.4), 14, P.lans, (r() - 0.5) * 0.3, ljus(c, 0.75), c, { nerv: ljus(c, 1.3), nervA: 0.5, kant: hx('#a0b890') });
        }
      }
    },
    // funkia: ett stort äggrunt blågrönt blad med djupa bågnerver och dagg
    funkia(g, W, H, r) {
      const c = hx('#4f6e62');
      blad(g, W / 2, H * 0.99, 0, H * 0.96, W * 0.42, P.agg, 0.02, ljus(c, 0.72), ljus(c, 1.08), { mitt: c, nerv: hx('#93b3aa'), nervA: 0.5, nervB: 0.05 });
      g.lineWidth = 2.4;
      for (let k = 1; k <= 7; k++) for (const s of [-1, 1]) {
        const w = W * 0.42 * k / 8;
        g.strokeStyle = css(hx('#3d625c'), 0.55); g.beginPath(); g.moveTo(W / 2 + s * 4, H * 0.95);
        g.bezierCurveTo(W / 2 + s * w * 1.25, H * 0.75, W / 2 + s * w * 1.1, H * 0.35, W / 2 + s * 2, H * 0.06 + k * 6); g.stroke();
        g.strokeStyle = css(hx('#b4d2c8'), 0.3); g.beginPath(); g.moveTo(W / 2 + s * 8, H * 0.95);
        g.bezierCurveTo(W / 2 + s * (w * 1.25 + 6), H * 0.75, W / 2 + s * (w * 1.1 + 6), H * 0.35, W / 2 + s * 6, H * 0.06 + k * 6); g.stroke();
      }
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 900; i++) ell(g, r() * W, r() * H, 1 + r() * 2, 1 + r() * 2, 0, css(hx('#c8dcd8'), 0.08));
      g.globalCompositeOperation = 'source-over';
    },
    // prästkrage: vita strålblommor (lätt tandad spets), gul upphöjd mitt med prickar
    prast(g, W, H, r) {
      const cx = W / 2, cy = H / 2, n = 22;
      for (let i = 0; i < n; i++) blad(g, cx, cy, i / n * 6.283 + r() * 0.08, W * (0.42 + r() * 0.05), W * 0.042, P.kron, (r() - 0.5) * 0.12, hx('#c8c8c0'), hx('#fbfbf6'), { nerv: hx('#d8d8d0'), nervA: 0.4, kant: hx('#ffffff') });
      const gr = g.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, W * 0.13); gr.addColorStop(0, css(hx('#f8d04a'))); gr.addColorStop(1, css(hx('#c4870e')));
      ell(g, cx, cy, W * 0.12, W * 0.12, 0, gr);
      for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * W * 0.11; ell(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.6, 1.6, 0, css(hx('#a86c08'), 0.6)); }
    },
    // tagetes: krusig, fylld orange blomma med rödorange bas
    tagetes(g, W, H, r) {
      const cx = W / 2, cy = H / 2;
      for (let k = 0; k < 4; k++) {
        const n = 14 - k * 2, rr = W * (0.46 - k * 0.09);
        for (let i = 0; i < n; i++) blad(g, cx, cy, i / n * 6.283 + k * 0.4 + r() * 0.2, rr, rr * 0.35, P.kron, (r() - 0.5) * 0.3, hx('#b8420e'), mix(hx('#f08a12'), hx('#ffb020'), r()), { tand: 0.3, tandN: 5, kant: hx('#ffd060') });
      }
      ell(g, cx, cy, W * 0.06, W * 0.06, 0, css(hx('#8a5010')));
    },
    // ringblomma: två kransar gulorange strålar, mörkbrun mitt
    ringbl(g, W, H, r) {
      const cx = W / 2, cy = H / 2;
      for (let k = 0; k < 2; k++) for (let i = 0, n = 18; i < n; i++) blad(g, cx, cy, i / n * 6.283 + k * 0.17, W * (0.46 - k * 0.1), W * 0.06, P.kron, (r() - 0.5) * 0.1, hx('#d8700a'), mix(hx('#f5a01a'), hx('#ffc23a'), r()), { nerv: hx('#e08a10'), nervA: 0.4, tand: 0.15, tandN: 3 });
      ell(g, cx, cy, W * 0.11, W * 0.11, 0, css(hx('#6a3a12')));
      for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * W * 0.1; ell(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.8, 1.8, 0, css(hx('#3a200a'), 0.6)); }
    },
    // pelargonens blomklase: 18 femtaliga blommor i en kupol (ljus, färgas röd eller rosa per planta)
    pelBlom(g, W, H, r) {
      const cx = W / 2, cy = H / 2;
      for (let i = 0; i < 18; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * W * 0.3, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, s = W * (0.1 + r() * 0.025), off = r() * 6.28;
        for (let p = 0; p < 5; p++) blad(g, x, y, off + p / 5 * 6.283, s, s * 0.62, P.kron, 0, hx('#9c9496'), mix(hx('#f0eaea'), hx('#fffcfc'), r()), { kant: hx('#ffffff') });
        ell(g, x, y, 2.5, 2.5, 0, css(hx('#d8e0b0')));
      }
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, W * 0.45); gr.addColorStop(0, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(40,30,30,0.25)');
      g.fillStyle = gr; g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    },
    // pelargonens blad: runt, njurformat med krusig kant, mörk hästskozon och strålande nerver
    pelBlad(g, W, H, r) {
      const cx = W / 2, cy = H / 2, R = W * 0.46, c = hx('#4f7d34');
      g.beginPath();
      for (let i = 0; i <= 96; i++) { const a = i / 96 * 6.283, k = Math.abs(Math.sin(a * 4.5)) * 0.06 + 0.94 - (Math.abs(((a + Math.PI / 2) % 6.283) - 0) < 0.25 ? 0.35 : 0); const x = cx + Math.cos(a) * R * k, y = cy + Math.sin(a) * R * k; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      const gr = g.createRadialGradient(cx, cy, 2, cx, cy, R); gr.addColorStop(0, css(ljus(c, 1.1))); gr.addColorStop(0.45, css(c)); gr.addColorStop(0.62, css(hx('#34502a'))); gr.addColorStop(0.75, css(c)); gr.addColorStop(1, css(ljus(c, 1.15)));
      g.fillStyle = gr; g.fill();
      g.strokeStyle = css(hx('#86ac62'), 0.5); g.lineWidth = 1.6;
      for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + 0.4 + i / 8 * (6.283 - 0.8); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9); g.stroke(); }
    },
    // lupinens blad uppifrån: nio smala småblad i en stjärna
    lupBlad(g, W, H, r) {
      const cx = W / 2, cy = H / 2;
      for (let i = 0; i < 9; i++) { const c = mix(hx('#3f6a2e'), hx('#5e8a42'), r()); blad(g, cx, cy, i / 9 * 6.283, W * 0.45, W * 0.06, P.lans, (r() - 0.5) * 0.1, ljus(c, 0.8), c, { nerv: ljus(c, 1.3), nervA: 0.5 }); }
    },
    // stjälkar: fyra lodräta remsor (grön, mörklila, gråaktig, rödbrun) med ljus mitt
    stjalk(g, W, H) {
      [['#3e6228', '#6a8c45'], ['#3a2440', '#6a4a70'], ['#6c7a5c', '#9aa88a'], ['#4a2c22', '#7a4c3a']].forEach(([a, b], i) => {
        const x0 = W * (i * 0.25 + 0.04), w = W * 0.16, gr = g.createLinearGradient(x0, 0, x0 + w, 0);
        gr.addColorStop(0, css(hx(a))); gr.addColorStop(0.5, css(hx(b))); gr.addColorStop(1, css(hx(a)));
        g.fillStyle = gr; g.fillRect(x0, 0, w, H);
      });
    },
    // tagetesens fjäderlika, mörkgröna blad
    tagBlad(g, W, H, r) {
      for (let i = 0; i < 14; i++) {
        const a = (r() - 0.5) * 2.6, x0 = W / 2 + (r() - 0.5) * 30, len = H * (0.4 + r() * 0.45), dx = Math.sin(a), dy = -Math.cos(a);
        g.strokeStyle = css(hx('#2f4f22')); g.lineWidth = 2; g.beginPath(); g.moveTo(x0, H); g.lineTo(x0 + dx * len, H + dy * len); g.stroke();
        for (let k = 2; k < 12; k++) for (const s of [-1, 1]) { const t = k / 12, c = mix(hx('#24421c'), hx('#3f6a2c'), r()); blad(g, x0 + dx * len * t, H + dy * len * t, a + s * 1.2, 12 * (1.1 - t * 0.5), 3.2, P.lans, 0, ljus(c, 0.8), c, { tand: 0.4, tandN: 4 }); }
      }
    },
    // salvians bladrosett uppifrån: skrynkliga lansettlika blad
    salBlad(g, W, H, r) {
      const cx = W / 2, cy = H / 2;
      for (let i = 0; i < 14; i++) { const c = mix(hx('#3c5a2c'), hx('#5f7f44'), r()); blad(g, cx + (r() - 0.5) * 10, cy + (r() - 0.5) * 10, i / 14 * 6.283 + r() * 0.3, W * (0.32 + r() * 0.14), W * 0.07, P.lans, (r() - 0.5) * 0.3, ljus(c, 0.75), c, { nerv: ljus(c, 1.3), nervA: 0.5, sido: true, sidoSteg: 1, tand: 0.25, tandN: 11 }); }
    },
    // prydnadsgräs (rörflen/ Karl Foerster): täta, upprätta smala blad
    grasTuva(g, W, H, r) {
      for (let i = 0; i < 70; i++) {
        const a = (r() - 0.5) * 0.9, len = H * (0.55 + r() * 0.43), c = mix(hx('#4a6a2c'), hx('#8a9a52'), r());
        blad(g, W / 2 + (r() - 0.5) * W * 0.3, H, a, len, 2.6 + r(), P.smal, a * 0.6 + (r() - 0.5) * 0.15, ljus(c, 0.6), mix(c, hx('#b8b070'), r() * 0.4), {});
      }
    },
    // gräsets vippor: smala, fjäriga, halmgula ax på tunna strån
    vippa(g, W, H, r) {
      for (let k = 0; k < 4; k++) {
        const x0 = W * (0.15 + k * 0.23) + (r() - 0.5) * 10;
        g.strokeStyle = css(hx('#a09060')); g.lineWidth = 2; g.beginPath(); g.moveTo(x0, H); g.lineTo(x0, H * 0.05); g.stroke();
        for (let i = 0; i < 90; i++) { const t = r(), y = H * (0.05 + t * 0.42); ell(g, x0 + (r() - 0.5) * 16 * (1 - t * 0.3), y, 1.6, 5, (r() - 0.5) * 0.6, css(mix(hx('#b49a62'), hx('#e8d8a8'), r()))); }
      }
    },
  };

  // ---- atlas: målas en gång, kanterna fylls med närliggande färg (inga mörka mipkanter), DataTexture ----
  // atlas() i ett svep; atlasG stegvis (en växt eller några rader per steg, se blommor.forberedG)
  let ATLAS_J = null;
  function atlas() {
    if (!ATLAS) { const j = ATLAS_J || (ATLAS_J = atlasG()); while (!j.next().done); }
    return ATLAS;
  }
  function* atlasG() {
    const S = SVAG ? 1024 : 2048, k = S / 2048, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d', { willReadFrequently: true }), r = slump(7171);
    g.scale(k, k);
    for (const [namn, [cx, cy, cw, ch]] of Object.entries(CELL)) {
      const f = MALA[namn]; if (!f) continue;
      g.save(); g.beginPath(); g.rect(cx * 256, cy * 256, cw * 256, ch * 256); g.clip(); g.translate(cx * 256 + 2, cy * 256 + 2);
      f(g, cw * 256 - 4, ch * 256 - 4, r);
      g.restore();
      yield;
    }
    try { if (/[?&]prov=1/.test(location.search)) window.__blomAtlas = cv; } catch (e) { /* */ }   // (provbilder)
    const id = g.getImageData(0, 0, S, S), d = id.data, B = 8, nb = S / B, bc = new Float32Array(nb * nb * 4);
    yield;
    for (let by = 0; by < nb; by++) for (let bx = 0; bx < nb; bx++) {
      if (!bx && !(by & 15)) yield;
      let sr = 0, sg = 0, sb = 0, sw = 0;
      for (let y = by * B; y < by * B + B; y++) for (let x = bx * B; x < bx * B + B; x++) { const i = (y * S + x) * 4, a = d[i + 3]; if (a > 60) { sr += d[i] * a; sg += d[i + 1] * a; sb += d[i + 2] * a; sw += a; } }
      const j = (by * nb + bx) * 4; if (sw > 0) { bc[j] = sr / sw; bc[j + 1] = sg / sw; bc[j + 2] = sb / sw; bc[j + 3] = 1; }
    }
    for (let pass = 0; pass < 6; pass++) {   // tomma block tar grannarnas färg
      const ny = bc.slice();
      for (let by = 0; by < nb; by++) for (let bx = 0; bx < nb; bx++) {
        const j = (by * nb + bx) * 4; if (bc[j + 3]) continue;
        let sr = 0, sg = 0, sb = 0, n = 0;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = bx + ox, y = by + oy; if (x < 0 || y < 0 || x >= nb || y >= nb) continue; const q = (y * nb + x) * 4; if (bc[q + 3]) { sr += bc[q]; sg += bc[q + 1]; sb += bc[q + 2]; n++; } }
        if (n) { ny[j] = sr / n; ny[j + 1] = sg / n; ny[j + 2] = sb / n; ny[j + 3] = 1; }
      }
      bc.set(ny);
      yield;
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (!x && !(y & 63)) yield;
      const i = (y * S + x) * 4; if (d[i + 3] > 8) continue;
      const j = ((y / B | 0) * nb + (x / B | 0)) * 4;
      if (bc[j + 3]) { d[i] = bc[j]; d[i + 1] = bc[j + 1]; d[i + 2] = bc[j + 2]; } else { d[i] = 70; d[i + 1] = 95; d[i + 2] = 50; }
    }
    const t = new THREE.DataTexture(new Uint8Array(d.buffer), S, S, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = K.ANISO || 4; t.flipY = false; t.needsUpdate = true;
    ATLAS = { t, S };
  }

  // ---- material: Lambert, tvåsidigt med normalen kvar på baksidan, vind, färgning av vita delar, genomlysning ----
  function material() {
    if (MAT) return MAT;
    const { VU, LJUS } = K, A = atlas();
    const m = new THREE.MeshLambertMaterial({ map: A.t, vertexColors: true, alphaTest: 0.45, alphaToCoverage: !!K.MSAA, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind, miljoLjus: LJUS, uSSS: VU.uSSS, uNatt: VU.uNatt });
      s.vertexShader = 'uniform float uTid;\nuniform vec2 uVind;\nattribute float aH;\nattribute float aV;\nattribute float aTon;\nvarying float vH;\nvarying float vTon;\n' + s.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          {
            vH = aH; vTon = aTon;
            float fas = position.x * 0.53 + position.z * 0.41;
            float by = 0.55 + 0.45 * sin( uTid * 0.23 + fas * 0.6 ) * sin( uTid * 0.137 + fas * 0.4 + 1.3 );
            transformed.xz += ( uVind * ( 0.7 * by + 0.3 * sin( uTid * 1.7 + fas * 2.3 ) ) + 0.35 * vec2( sin( uTid * 2.6 + fas * 5.1 ), cos( uTid * 2.2 + fas * 4.3 ) ) ) * aV;
          }`);
      s.fragmentShader = 'uniform vec3 miljoLjus;\nuniform vec3 uSSS;\nuniform float uNatt;\nvarying float vH;\nvarying float vTon;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec2 dd = max( abs( dFdx( vMapUv ) ), abs( dFdy( vMapUv ) ) ) * ${A.S.toFixed(1)};
            diffuseColor.a *= 1.0 + 0.3 * log2( max( max( dd.x, dd.y ), 1.0 ) );
          }`)
        .replace('#include <color_fragment>', `
          {
            // vita och grå delar (kronblad) färgas med plantans färg; gröna och färgade delar behåller sin
            vec3 c = diffuseColor.rgb; float mx = max( c.r, max( c.g, c.b ) ), mn = min( c.r, min( c.g, c.b ) );
            float vit = 1.0 - smoothstep( 0.1, 0.28, ( mx - mn ) / max( mx, 1e-3 ) );
            diffuseColor.rgb *= mix( vec3( 1.0 ), vColor, vit ) * vTon;
            diffuseColor.rgb *= 0.55 + 0.45 * smoothstep( 0.0, 0.6, vH );   // mörkare inne vid basen
            diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.26, 0.3, 0.42 ) ), uNatt * 0.8 );
          }`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );')   // baksidan behåller normalen (ingen svart baksida)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse += diffuseColor.rgb * ( miljoLjus + uSSS * 0.6 * vH );');
    };
    m.customProgramCacheKey = () => 'blommor-v1';
    return (MAT = m);
  }

  // ---- geometri: en planta byggs av kort i lokala koordinater (foten i origo, y uppåt) ----
  function bygg() {
    const B = { P: [], U: [], A: [] };   // A: [lokal höjd] per hörn (vindens och mörkrets andel räknas efteråt)
    const uvR = (namn, sub) => { const [cx, cy, cw, ch] = CELL[namn]; let u0 = cx / 8, u1 = (cx + cw) / 8; if (sub) { const w = u1 - u0; u1 = u0 + w * sub[1]; u0 = u0 + w * sub[0]; } return [u0, u1, cy / 8 + 0.002, (cy + ch) / 8 - 0.002]; };
    // fyrhörning: hörn a (nere vä), b (nere hö), c (uppe hö), d (uppe vä)
    B.quad = (a, b, c, d, namn, sub, vv) => {
      const [u0, u1, vt, vb] = uvR(namn, sub), [v0, v1] = vv || [vb, vt];
      B.P.push(...a, ...b, ...c, ...a, ...c, ...d);
      B.U.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    };
    // kort med foten mitt i p, bredd w längs vinkel ang (runt y), uppvektor up (längd = höjd)
    B.kort = (p, ang, w, up, namn, sub) => {
      const rx = Math.cos(ang) * w / 2, rz = -Math.sin(ang) * w / 2;
      B.quad([p[0] - rx, p[1], p[2] - rz], [p[0] + rx, p[1], p[2] + rz], [p[0] + rx + up[0], p[1] + up[1], p[2] + rz + up[2]], [p[0] - rx + up[0], p[1] + up[1], p[2] - rz + up[2]], namn, sub);
    };
    // lutat kort: höjd h, lutar vinkeln lut (0 = lodrätt) ut åt riktningen ang + π/2
    B.lut = (p, ang, w, h, lut, namn, sub) => { const fx = Math.sin(ang), fz = Math.cos(ang); B.kort(p, ang, w, [fx * Math.sin(lut) * h, Math.cos(lut) * h, fz * Math.sin(lut) * h], namn, sub); };
    B.kors = (p, ang, w, h, lut, namn) => { B.lut(p, ang, w, h, lut, namn); B.lut(p, ang + Math.PI / 2, w, h, lut, namn); };
    // blomhuvud: kvadrat med mitten i p som vänder sig mot riktningen n
    B.huvud = (p, n, s, namn) => {
      const l = Math.hypot(...n), N = n.map(v => v / l); let a = [N[2], 0, -N[0]]; const al = Math.hypot(...a);
      a = al < 1e-3 ? [1, 0, 0] : a.map(v => v / al);
      const b = [N[1] * a[2] - N[2] * a[1], N[2] * a[0] - N[0] * a[2], N[0] * a[1] - N[1] * a[0]], h = s / 2;
      const C = (i, j) => [p[0] + a[0] * h * i + b[0] * h * j, p[1] + a[1] * h * i + b[1] * h * j, p[2] + a[2] * h * i + b[2] * h * j];
      B.quad(C(-1, -1), C(1, -1), C(1, 1), C(-1, 1), namn);
    };
    // stjälk från p0 till p1 (smal remsa, vänd mot vinkel ang)
    B.stjalk = (p0, p1, w, ang, sub) => B.kort(p0, ang, w, [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], 'stjalk', STJ[sub]);
    // böjd remsa genom punkterna pts (från foten mot spetsen), bredd w(t), vänd mot vinkel ang
    B.remsa = (pts, wf, ang, namn) => {
      const rx = Math.cos(ang), rz = -Math.sin(ang), [u0, u1, vt, vb] = uvR(namn), n = pts.length - 1;
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[i + 1], w0 = wf(i / n) / 2, w1 = wf((i + 1) / n) / 2, v0 = vb + (vt - vb) * i / n, v1 = vb + (vt - vb) * (i + 1) / n;
        const a = [p[0] - rx * w0, p[1], p[2] - rz * w0], b = [p[0] + rx * w0, p[1], p[2] + rz * w0], c = [q[0] + rx * w1, q[1], q[2] + rz * w1], d = [q[0] - rx * w1, q[1], q[2] - rz * w1];
        B.P.push(...a, ...b, ...c, ...a, ...c, ...d);
        B.U.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      }
    };
    return B;
  }
  const rund = (r, R) => { const a = r() * 6.283, d = Math.sqrt(r()) * R; return [Math.cos(a) * d, Math.sin(a) * d, a]; };
  const rikt = (a, lut) => [Math.sin(a) * Math.sin(lut), Math.cos(lut), Math.cos(a) * Math.sin(lut)];
  const pl = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];

  // Arterna: H = höjd vid s = 1, R = radie, vind = svaj i toppen (m vid full vind); bygg(B, r, n) där n = detaljandel (1 eller ~0,55)
  const ARTER = {
    lavendel: { H: 0.55, R: 0.32, vind: 0.05, bygg(B, r, n) {
      B.kors([0, -0.02, 0], r() * 3, 0.34, 0.32, 0, 'lavBlad');
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + r() * 0.4; B.lut([Math.sin(a) * 0.1, -0.02, Math.cos(a) * 0.1], a, 0.3, 0.3, 0.5, 'lavBlad'); }
      for (let i = 0; i < 2; i++) B.lut([0, 0.13 + i * 0.05, 0], r() * 6.28, 0.36, 0.34, 1.2, 'lavBlad');
      for (let i = 0, m = Math.round(40 * n); i < m; i++) {
        const [x, z, a] = rund(r, 0.15), lut = 0.06 + Math.sqrt(r()) * 0.55, d = rikt(Math.atan2(x, z) + (r() - 0.5) * 0.6, lut), p0 = [x, 0.14, z], len = 0.24 + r() * 0.14, p1 = pl(p0, d, len);
        B.stjalk(p0, p1, 0.007, a, 'gra');
        const al = 0.1 + r() * 0.045, w = 0.042;
        const SUB = [[0.07, 0.37], [0.35, 0.65], [0.63, 0.93]], k = r() * 3 | 0;
        B.kort(pl(p1, d, -0.01), a, w, d.map(v => v * al), 'lavAx', SUB[k]);
        B.kort(pl(p1, d, -0.01), a + Math.PI / 2, w, d.map(v => v * al), 'lavAx', SUB[(k + 1) % 3]);
      }
    } },
    salvia: { H: 0.5, R: 0.25, vind: 0.05, bygg(B, r, n) {
      B.lut([0, 0.01, 0], r() * 3, 0.36, 0.34, 1.35, 'salBlad');
      B.kors([0, -0.02, 0], r() * 3, 0.26, 0.2, 0.1, 'gronTuva');
      for (let i = 0, m = Math.round(15 * n); i < m; i++) {
        const [x, z, a] = rund(r, 0.1), d = rikt(Math.atan2(x, z), 0.05 + r() * 0.3), p0 = [x, 0.1, z], len = 0.18 + r() * 0.1, p1 = pl(p0, d, len), al = 0.14 + r() * 0.07, w = 0.04;
        B.stjalk(p0, p1, 0.008, a, 'lila');
        const k = r() * 3 | 0, sub = [[0.04, 0.36], [0.35, 0.65], [0.64, 0.96]][k];
        B.kort(pl(p1, d, -0.01), a, w, d.map(v => v * al), 'salAx', sub);
        B.kort(pl(p1, d, -0.01), a + Math.PI / 2, w, d.map(v => v * al), 'salAx', sub);
      }
    } },
    kattmynta: { H: 0.42, R: 0.38, vind: 0.06, bygg(B, r, n) {
      B.kors([0, -0.02, 0], r() * 3, 0.5, 0.42, 0, 'katt');
      B.kors([0.05, -0.02, -0.04], r() * 3 + 0.7, 0.46, 0.38, 0.1, 'katt');
      for (let i = 0, m = Math.round(10 * n) + 1; i < m; i++) { const a = i / m * 6.283 + r() * 0.4; B.lut([Math.sin(a) * 0.12, -0.02, Math.cos(a) * 0.12], a, 0.42, 0.36 + r() * 0.06, 0.55 + r() * 0.2, 'katt'); }
      for (let i = 0; i < 3; i++) { const a = r() * 6.28; B.lut([Math.sin(a) * 0.08, 0.16 + i * 0.06, Math.cos(a) * 0.08], a, 0.6 - i * 0.08, 0.55 - i * 0.08, 1.3, 'kattTopp'); }
    } },
    ros: { H: 0.85, R: 0.4, vind: 0.03, bygg(B, r, n) {
      for (let i = 0; i < 4; i++) { const [x, z, a] = rund(r, 0.08); B.stjalk([x, 0, z], [x * 2, 0.45, z * 2], 0.012, a, 'rod'); }
      B.kors([0, 0, 0], r() * 3, 0.5, 0.6, 0, 'rosBlad');
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + r() * 0.5; B.lut([Math.sin(a) * 0.12, 0.05, Math.cos(a) * 0.12], a, 0.45, 0.5, 0.5, 'rosBlad'); }
      for (let i = 0; i < 3; i++) { const a = r() * 6.28; B.lut([Math.sin(a) * 0.1, 0.4 + i * 0.06, Math.cos(a) * 0.1], a, 0.5, 0.5, 1.3, 'rosBlad'); }
      for (let i = 0, m = Math.round(11 * n); i < m; i++) {
        const a = r() * 6.283, e = 0.35 + r() * 0.9, d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], R = 0.3 + r() * 0.05;
        const p = [d[0] * R, 0.4 + d[1] * 0.38, d[2] * R], s = 0.085 + r() * 0.03;
        if (r() < 0.25) { B.kort(pl(p, [0, 1, 0], -s * 0.5), a, s, [d[0] * 0.03, s, d[2] * 0.03], 'rosKnopp'); continue; }
        B.huvud(p, d, s, 'ros'); B.huvud(pl(p, d, -0.012), [d[0] * 0.3, 1, d[2] * 0.3], s * 0.92, 'ros');
      }
    } },
    pion: { H: 0.8, R: 0.42, vind: 0.04, bygg(B, r, n) {
      B.kors([0, 0, 0], r() * 3, 0.6, 0.58, 0, 'pionBlad');
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + r() * 0.5; B.lut([Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1], a, 0.5, 0.5, 0.55, 'pionBlad'); }
      B.lut([0, 0.3, 0], r() * 3, 0.6, 0.55, 1.3, 'pionBlad');
      for (let i = 0, m = Math.round(6 * n) + 1; i < m; i++) {
        const [x, z, a] = rund(r, 0.2), d = rikt(Math.atan2(x, z), 0.2 + r() * 0.5), p = [x * 1.2, 0.52 + r() * 0.18, z * 1.2], s = 0.15 + r() * 0.05;
        B.stjalk([x * 0.3, 0.2, z * 0.3], p, 0.01, a, 'rod');
        if (r() < 0.25) { B.huvud(p, [d[0], 0.6, d[2]], s * 0.45, 'pionKnopp'); continue; }
        B.huvud(pl(p, [0, 1, 0], 0.02), d, s, 'pion'); B.huvud(p, [d[0] * 0.4, 1, d[2] * 0.4], s * 0.9, 'pion');
      }
    } },
    prastkrage: { H: 0.6, R: 0.2, vind: 0.07, bygg(B, r, n) {
      B.kors([0, -0.02, 0], r() * 3, 0.26, 0.24, 0.15, 'gronTuva');
      B.lut([0, 0, 0], r() * 3, 0.24, 0.2, 0.7, 'gronTuva');
      for (let i = 0, m = Math.round(11 * n); i < m; i++) {
        const [x, z, a] = rund(r, 0.08), d = rikt(Math.atan2(x, z), 0.05 + r() * 0.3), p0 = [x, 0.04, z], p1 = pl(p0, d, 0.38 + r() * 0.2), s = 0.05 + r() * 0.014;
        B.stjalk(p0, p1, 0.005, a, 'gron');
        const v = r() * 6.28, f = 0.35 + r() * 0.5; B.huvud(pl(p1, [0, 1, 0], 0.004), [Math.sin(v) * f, 1, Math.cos(v) * f], s, 'prast');
      }
    } },
    margerit: { H: 0.42, R: 0.24, vind: 0.04, bygg(B, r, n) {
      B.kors([0, -0.02, 0], r() * 3, 0.32, 0.26, 0.2, 'gronTuva');
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); B.lut([0, 0.02, 0], a, 0.3, 0.24, 0.9, 'gronTuva'); }
      for (let i = 0, m = Math.round(20 * n); i < m; i++) {
        const [x, z, a] = rund(r, 0.14), d = rikt(Math.atan2(x, z), 0.15 + r() * 0.5), p0 = [x * 0.5, 0.1, z * 0.5], p1 = pl(p0, d, 0.2 + r() * 0.12), s = 0.06 + r() * 0.015;
        B.stjalk(p0, p1, 0.005, a, 'gron');
        B.huvud(pl(p1, [0, 1, 0], 0.004), [d[0] * 1.3, 1, d[2] * 1.3], s, 'prast');
      }
    } },
    pelargon: { H: 0.38, R: 0.24, vind: 0.025, bygg(B, r, n) {
      // bladkulle: inre blad högre och flackare, yttre lägre och lutade ut över krukkanten
      for (let i = 0; i < 24; i++) { const [x, z] = rund(r, 0.17), d = Math.hypot(x, z) / 0.17, y = 0.05 + (1 - d) * 0.13 + r() * 0.04, s = 0.11 + r() * 0.05, v = r() * 6.28; B.huvud([x, y, z], [x * 9 * d + Math.sin(v) * 0.25, 1, z * 9 * d + Math.cos(v) * 0.25], s, 'pelBlad'); }
      for (let i = 0, m = Math.round(7 * n) + 1; i < m; i++) {
        const [x, z, a] = rund(r, 0.1), d = rikt(Math.atan2(x, z), 0.1 + r() * 0.4), p0 = [x * 0.5, 0.1, z * 0.5], p1 = pl(p0, d, 0.2 + r() * 0.1), s = 0.12 + r() * 0.03;
        B.stjalk(p0, p1, 0.006, a, 'gron');
        B.kors(pl(p1, [0, 1, 0], -s * 0.4), a, s, s * 0.85, 0, 'pelBlom');
        B.huvud(pl(p1, [0, 1, 0], s * 0.2), [d[0] * 0.5, 1, d[2] * 0.5], s * 0.95, 'pelBlom');
      }
    } },
    funkia: { H: 0.42, R: 0.42, vind: 0.02, bygg(B, r, n) {
      for (let i = 0, m = Math.round(11 * n) + 2; i < m; i++) {
        const a = i / m * 6.283 + r() * 0.4, dx = Math.sin(a), dz = Math.cos(a), inre = i % 3 === 0, l = (inre ? 0.26 : 0.34) + r() * 0.06, h0 = (inre ? 0.2 : 0.13) + r() * 0.05;
        const pts = [[dx * 0.02, 0, dz * 0.02], [dx * 0.06, h0, dz * 0.06], [dx * (0.06 + l * 0.45), h0 + l * 0.28, dz * (0.06 + l * 0.45)], [dx * (0.06 + l * 0.8), h0 + l * 0.22, dz * (0.06 + l * 0.8)], [dx * (0.06 + l), h0 + l * 0.02, dz * (0.06 + l)]];
        // skaftet smalt, sedan bladet (rutans nedre del är bladets bas)
        B.remsa(pts, t => (t < 0.2 ? 0.03 : 0.04 + 0.28 * Math.pow(Math.sin(Math.PI * Math.min(1, (t - 0.2) / 0.8 * 0.92 + 0.04)), 0.7)) * (inre ? 0.85 : 1), a, 'funkia');
      }
    } },
    lupin: { H: 1.0, R: 0.3, vind: 0.07, bygg(B, r, n) {
      for (let i = 0; i < 6; i++) { const [x, z] = rund(r, 0.14), y = 0.12 + r() * 0.22, s = 0.17 + r() * 0.05; B.huvud([x, y, z], [x * 2 + (r() - 0.5) * 0.4, 1, z * 2 + (r() - 0.5) * 0.4], s, 'lupBlad'); }
      B.kors([0, -0.02, 0], r() * 3, 0.24, 0.3, 0.1, 'gronTuva');
      for (let i = 0, m = Math.round(3 * n + r() * 2); i < m; i++) {
        const [x, z, a] = rund(r, 0.08), d = rikt(Math.atan2(x, z), r() * 0.15), h = 0.7 + r() * 0.32, sh = h * (0.36 + r() * 0.1), p0 = [x, 0, z], p1 = pl(p0, d, h - sh);
        B.stjalk(p0, p1, 0.012, a, 'gron');
        B.kors(pl(p1, d, -0.02), a, 0.1 + r() * 0.02, sh, 0, 'lupAx');
      }
    } },
    tagetes: { H: 0.3, R: 0.18, vind: 0.02, bygg(B, r, n) {
      B.kors([0, -0.02, 0], r() * 3, 0.3, 0.24, 0.2, 'tagBlad');
      for (let i = 0; i < 2; i++) B.lut([0, 0.05, 0], r() * 6.28, 0.28, 0.22, 1.0, 'tagBlad');
      for (let i = 0, m = Math.round(8 * n) + 1; i < m; i++) { const [x, z] = rund(r, 0.11), v = r() * 6.28; B.huvud([x, 0.2 + r() * 0.08, z], [x * 3 + Math.sin(v) * 0.2, 1, z * 3 + Math.cos(v) * 0.2], 0.055 + r() * 0.015, 'tagetes'); }
    } },
    ringblomma: { H: 0.4, R: 0.2, vind: 0.04, bygg(B, r, n) {
      B.kors([0, -0.02, 0], r() * 3, 0.3, 0.26, 0.2, 'gronTuva');
      for (let i = 0, m = Math.round(7 * n) + 1; i < m; i++) {
        const [x, z, a] = rund(r, 0.1), d = rikt(Math.atan2(x, z), 0.1 + r() * 0.4), p1 = pl([x * 0.5, 0.08, z * 0.5], d, 0.2 + r() * 0.1);
        B.stjalk([x * 0.5, 0.08, z * 0.5], p1, 0.006, a, 'gron'); B.huvud(pl(p1, [0, 1, 0], 0.004), [d[0], 1, d[2]], 0.065 + r() * 0.015, 'ringbl');
      }
    } },
    gras: { H: 0.95, R: 0.3, vind: 0.09, bygg(B, r, n) {
      B.kors([0, -0.02, 0], r() * 3, 0.42, 0.65, 0, 'grasTuva');
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); B.lut([Math.sin(a) * 0.05, -0.02, Math.cos(a) * 0.05], a, 0.38, 0.55, 0.35, 'grasTuva'); }
      for (let i = 0, m = Math.round(4 * n) + 1; i < m; i++) { const a = r() * 6.28; B.lut([Math.sin(a) * 0.03, 0.3, Math.cos(a) * 0.03], a, 0.16, 0.62, 0.05 + r() * 0.12, 'vippa'); }
    } },
  };
  // tre varianter per art och detaljnivå: platta arrayer (position, uv, höjdandel)
  const VAR = {};
  function variant(art, v, lod) {
    const k = art + v + lod;
    if (VAR[k]) return VAR[k];
    const A = ARTER[art], B = bygg();
    A.bygg(B, slump(1000 + v * 97 + art.length * 13 + art.charCodeAt(0) * 7), lod ? 0.55 : 1);
    const n = B.P.length / 3, H = new Float32Array(n);
    let top = 0.05; for (let i = 0; i < n; i++) top = Math.max(top, B.P[i * 3 + 1]);
    for (let i = 0; i < n; i++) H[i] = Math.max(0, Math.min(1, B.P[i * 3 + 1] / top));
    return (VAR[k] = { P: new Float32Array(B.P), U: new Float32Array(B.U), H, n, top });
  }

  // ---- myllan: tålig, upprepad textur av mörk jord, klumpar, barkflis och några gruskorn ----
  function jordTex() {
    const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'), r = slump(4242);
    g.fillStyle = '#211710'; g.fillRect(0, 0, S, S);
    const runt = f => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };
    for (let i = 0; i < 4200; i++) { const x = r() * S, y = r() * S, rr = 0.8 + r() * 3.2, c = mix(hx('#140d08'), hx('#3e2d1f'), r()); runt(() => ell(g, x, y, rr, rr * (0.6 + r() * 0.4), r() * 3, css(c, 0.8))); }
    for (let i = 0; i < 150; i++) {   // barkflis: kantiga, avlånga flagor, ljusare ovansida och mörk kant
      const x = r() * S, y = r() * S, l = 5 + r() * 10, w = 2 + r() * 3.5, a = r() * 3.14, c = mix(hx('#3a2618'), hx('#6a4c34'), r());
      runt(() => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = css(ljus(c, 0.55)); g.beginPath(); g.moveTo(-l, -w * 0.4); g.lineTo(-l * 0.3, -w); g.lineTo(l, -w * 0.5); g.lineTo(l * 0.8, w); g.lineTo(-l * 0.6, w * 0.8); g.closePath(); g.fill();
        g.fillStyle = css(c); g.beginPath(); g.moveTo(-l * 0.9, -w * 0.35); g.lineTo(-l * 0.25, -w * 0.85); g.lineTo(l * 0.85, -w * 0.4); g.lineTo(l * 0.6, w * 0.6); g.closePath(); g.fill();
        g.strokeStyle = css(ljus(c, 1.25), 0.4); g.lineWidth = 0.8; g.beginPath(); g.moveTo(-l * 0.7, -w * 0.2); g.lineTo(l * 0.6, -w * 0.15); g.stroke(); g.restore(); });
    }
    for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S, rr = 1.5 + r() * 2.5, c = mix(hx('#6a645c'), hx('#a49c90'), r()); runt(() => ell(g, x, y, rr, rr * 0.8, r() * 3, css(c, 0.9))); }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = K.ANISO || 4;
    return t;
  }
  function jordMat() {
    if (JMAT) return JMAT;
    const { VU, LJUS } = K;
    const m = new THREE.MeshLambertMaterial({ map: jordTex(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { miljoLjus: LJUS, uNatt: VU.uNatt });
      s.vertexShader = 'attribute float aD;\nvarying float vD;\nvarying vec2 vXZ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vD = aD; vXZ = position.xz;');
      s.fragmentShader = 'uniform vec3 miljoLjus;\nuniform float uNatt;\nvarying float vD;\nvarying vec2 vXZ;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `
          vec4 jt = texture2D( map, vXZ * 1.45 ), jt2 = texture2D( map, vXZ * 0.53 + 0.37 );
          vec3 jc = mix( jt.rgb, jt2.rgb, 0.3 );
          // kornig kant: myllan smular ut i gräset (texturens ljushet + ett finare brus)
          float kn = dot( jc, vec3( 0.4 ) ) + 0.5 * texture2D( map, vXZ * 3.1 ).r;
          if ( vD + ( kn - 0.3 ) * 0.07 < 0.0 ) discard;
          diffuseColor.rgb *= jc * mix( 0.78, 1.0, smoothstep( 0.0, 0.2, vD ) );`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.26, 0.3, 0.42 ) ), uNatt * 0.8 );')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse += diffuseColor.rgb * miljoLjus;');
    };
    m.customProgramCacheKey = () => 'blommor-jord-v1';
    return (JMAT = m);
  }

  // ---- planteringen: drivor (grupper om 3–5 av samma art) i höjdskikt; djup 0 = framkant (lågt), 1 = bakkant (högt) ----
  const SKIKT = {
    sol: [   // [art, vikt, skala, avstånd] per skikt
      [['ros', 3.5, 0.95, 0.62], ['pion', 2.5, 1, 0.66], ['gras', 1.2, 1, 0.5], ['salvia', 1.2, 1.05, 0.38], ['lupin', 0.8, 0.95, 0.42]],
      [['lavendel', 2, 1, 0.42], ['salvia', 1.4, 1, 0.36], ['kattmynta', 1.5, 1, 0.55], ['prastkrage', 2.5, 1, 0.3], ['funkia', 0.8, 0.9, 0.55]],
      [['kattmynta', 2, 0.8, 0.48], ['lavendel', 2.6, 0.8, 0.38], ['tagetes', 0.8, 1, 0.26], ['ringblomma', 0.6, 1, 0.28]],
    ],
    gang: [   // längs gången: lavendel tätt mot plattorna, rosor och salvia bakom
      [['ros', 3, 0.9, 0.62], ['salvia', 1.6, 1, 0.38], ['pion', 1.2, 0.95, 0.66], ['prastkrage', 1, 1.05, 0.3]],
      [['lavendel', 5, 0.9, 0.36], ['kattmynta', 1.2, 0.85, 0.5]],
    ],
    rund: [
      [['ros', 3, 1, 0.62], ['gras', 1.2, 1.05, 0.5], ['pion', 2.5, 1, 0.66]],
      [['salvia', 1.5, 1, 0.36], ['lavendel', 1.3, 1, 0.42], ['prastkrage', 2.2, 1, 0.3], ['funkia', 1.2, 1, 0.55]],
      [['kattmynta', 2, 0.85, 0.5], ['lavendel', 1.5, 0.8, 0.38], ['tagetes', 0.6, 1, 0.26]],
    ],
    grann: [
      [['ros', 2, 0.95, 0.62], ['pion', 1.5, 1, 0.66], ['lupin', 0.8, 0.9, 0.42], ['gras', 1, 1, 0.5]],
      [['lavendel', 2, 1, 0.42], ['kattmynta', 2, 1, 0.55], ['salvia', 1.5, 1, 0.38], ['prastkrage', 1.5, 1, 0.3], ['funkia', 1, 1, 0.55]],
    ],
  };
  const ROSF = [[1.0, 0.42, 0.55], [1.0, 0.62, 0.7], [1.0, 0.97, 0.92], [0.95, 0.25, 0.3], [1.0, 0.78, 0.72]];
  const PIONF = [[1.0, 0.55, 0.68], [1.0, 0.75, 0.8], [1.0, 0.98, 0.95], [0.9, 0.3, 0.48]];
  const LUPF = [[0.3, 0.2, 0.92], [0.46, 0.18, 0.82], [0.92, 0.26, 0.58], [1.0, 0.48, 0.72], [1.0, 0.98, 0.95]];
  const PELF = [[1.0, 0.18, 0.16], [1.0, 0.32, 0.45], [1.0, 0.55, 0.7], [0.95, 0.12, 0.22]];
  function farg(art, r, k) {
    const v = 0.94 + r() * 0.12;
    if (art === 'ros') return ROSF[k % ROSF.length];
    if (art === 'pion') return PIONF[k % PIONF.length];
    if (art === 'lupin') return LUPF[k % LUPF.length];
    if (art === 'pelargon') return PELF[k % PELF.length];
    return [v, v, v];
  }
  // plantera(f, ram, stil): f(x, z) = avstånd in i bädden (m, > 0 inne); djup(x, z) 0..1; ledig(x, z) → bool
  function plantera({ f, djup, ram, stil, r, ledig, glesa = 1, lod = 0, yta }) {
    const sk = SKIKT[stil] || SKIKT.sol, ut = [], fria = [], nS = sk.length;
    const [x0, z0, x1, z1] = ram, ramYta = (x1 - x0) * (z1 - z0);
    // drivcentra: slumpade punkter i bädden, varje får ett skikt efter djupet och en art; plantorna placeras tätt runt
    const nDriv = Math.max(3, Math.round(yta * 3.4 * glesa));
    for (let i = 0, tries = 0; i < nDriv && tries < nDriv * 25 + ramYta * 20; tries++) {
      const cx = x0 + r() * (x1 - x0), cz = z0 + r() * (z1 - z0);
      if (f(cx, cz) < 0.12) continue;
      i++;
      const s = Math.min(nS - 1, Math.floor((1 - djup(cx, cz)) * nS * 0.999)), lista = sk[s], sum = lista.reduce((a, b) => a + b[1], 0);
      let q = r() * sum, val = lista[0]; for (const e of lista) { q -= e[1]; if (q <= 0) { val = e; break; } }
      const [art, , skala, avst] = val, fk = r() * 10 | 0, n = art === 'ros' || art === 'pion' || art === 'funkia' ? 1 + (r() * 2 | 0) : 3 + (r() * 3 | 0);
      for (let j = 0; j < n; j++) {
        const a = r() * 6.283, d = j ? avst * (0.75 + r() * 0.5) * Math.sqrt(j) : 0, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const s2 = skala * (0.82 + r() * 0.3), rad = ARTER[art].R * s2 * 0.75;
        if (f(x, z) < Math.min(0.1, rad * 0.35)) continue;
        if (fria.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < (pr + rad) * 0.52)) continue;
        if (ledig && !ledig(x, z, rad * 0.5)) continue;
        fria.push([x, z, rad]);
        ut.push({ art, x, z, s: s2, ry: r() * 6.283, f: farg(art, r, fk), lod });
      }
    }
    // luckor fylls med låga marktäckare (kattmynta) så att jorden inte syns i stora fläckar
    for (let i = 0, n = Math.round(ramYta * 3); i < n; i++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), rad = 0.2;
      if (f(x, z) < 0.1 || fria.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < (pr + rad) * 0.7)) continue;
      if (ledig && !ledig(x, z, 0.1)) continue;
      const lista = sk[Math.min(nS - 1, Math.floor((1 - djup(x, z)) * nS * 0.999))].filter(e => ARTER[e[0]].R < 0.4), art = lista.length ? lista[r() * lista.length | 0][0] : 'kattmynta';
      fria.push([x, z, rad]); ut.push({ art, x, z, s: 0.75 + r() * 0.2, ry: r() * 6.283, f: farg(art, r, 0), lod });
    }
    return ut;
  }

  const blommor = {
    klar: () => !!THREE && !AV,
    // atlasen i förväg, i små steg (miljöns stegvisa bygge); material() använder den sedan direkt
    *forberedG() { if (!THREE || AV || ATLAS) return; const j = ATLAS_J || (ATLAS_J = atlasG()); while (!j.next().done) yield; },
    av: () => AV,
    arter: () => Object.keys(ARTER),
    // poster [{ art, x, y, z, s, ry, f, lod }] → ett nät (eller null). Plantornas hörn transformeras till världen.
    grupp(poster, namn = 'blommor') {
      if (!THREE || AV) return null;
      const lista = poster.filter(p => ARTER[p.art] && (!SVAG || p.viktig || ((p.x * 7.3 + p.z * 3.1) % 1 + 1) % 1 > 0.4));   // svaga enheter: 60 %
      if (!lista.length) return null;
      let n = 0;
      const V = lista.map((p, i) => { const v = variant(p.art, i % 3, p.lod || (SVAG ? 1 : 0)); n += v.n; return v; });
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), aH = new Float32Array(n), aV = new Float32Array(n), aT = new Float32Array(n);
      let o = 0;
      lista.forEach((p, i) => {
        const v = V[i], A = ARTER[p.art], s = p.s || 1, c = Math.cos(p.ry || 0), sn = Math.sin(p.ry || 0), f = p.f || [1, 1, 1], ton = 0.88 + (((p.x * 12.9898 + p.z * 78.233) % 1 + 1) % 1) * 0.22, sy = s * (p.sy || 1);
        const R = A.R * s, Ht = v.top * sy;
        for (let k = 0; k < v.n; k++, o++) {
          const lx = v.P[k * 3] * s, ly = v.P[k * 3 + 1] * sy, lz = v.P[k * 3 + 2] * s, wx = lx * c + lz * sn, wz = -lx * sn + lz * c;
          pos[o * 3] = p.x + wx; pos[o * 3 + 1] = p.y + ly; pos[o * 3 + 2] = p.z + wz;
          // normalen: mjukt klot runt plantan, mest uppåt (ljus topp, lite skugga på sidorna)
          const nx = wx / Math.max(R, 0.05) * 0.55, ny = 0.75 + 0.35 * (ly / Math.max(Ht, 0.05)), nz = wz / Math.max(R, 0.05) * 0.55, l = Math.hypot(nx, ny, nz) || 1;
          nor[o * 3] = nx / l; nor[o * 3 + 1] = ny / l; nor[o * 3 + 2] = nz / l;
          uv[o * 2] = v.U[k * 2]; uv[o * 2 + 1] = v.U[k * 2 + 1];
          col[o * 3] = f[0]; col[o * 3 + 1] = f[1]; col[o * 3 + 2] = f[2];
          aH[o] = v.H[k]; aV[o] = v.H[k] * v.H[k] * A.vind * sy; aT[o] = ton;
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aH', new THREE.BufferAttribute(aH, 1)); g.setAttribute('aV', new THREE.BufferAttribute(aV, 1)); g.setAttribute('aTon', new THREE.BufferAttribute(aT, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material());
      m.name = namn; m.userData.egen = true; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.frustumCulled = true;
      try { console.info('blommor', namn, lista.length, 'plantor', n / 3 | 0, 'trianglar'); } catch (e) { /* */ }
      return m;
    },
    // Rabatt längs en linje: a, b = ändpunkterna [x, z]; br = bredd; lag = enhetsvektor [x, z] mot den låga framkanten;
    // rak = vilken långsida som är rak (−1 = baksidan mot staket/gång, +1 = framsidan mot gången, 0 = båda mjuka);
    // stil 'sol' | 'gang' | 'grann'; ledig(x, z, m) valfri. → { poster, badd, stenar }
    rabattRand({ a, b, br, lag, rak = -1, stil = 'sol', r, ledig, hy, glesa = 1, lod = 0, stenar = 0 }) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.6) return { poster: [], badd: null, stenar: [] };
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], fi = r() * 6.28, fi2 = r() * 6.28, h = br / 2;
      // lokala koordinater: t längs linjen, w tvärs (+ mot framkanten)
      const lok = (x, z) => { const dx = x - a[0], dz = z - a[1]; return [dx * u[0] + dz * u[1], dx * lag[0] + dz * lag[1]]; };
      const vag = t => 0.06 * Math.sin(t * 1.3 + fi) + 0.025 * Math.sin(t * 3.1 + fi2);
      const f = (x, z) => {
        const [t, w] = lok(x, z), fram = (rak === 1 ? h : h + vag(t)) - w, bak = w + (rak === -1 ? h : h + vag(t + 7)), ande = Math.min(t, len - t) + 0.12;
        // mjuka hörn: rundad sammanslagning av fram/bak och ändarna
        const m = Math.min(fram, bak), k = 0.18, e = Math.max(k - m, 0), q = Math.max(k - ande, 0);
        return Math.min(m, ande) > k ? Math.min(m, ande) : k - Math.hypot(e, q);
      };
      const djup = (x, z) => { const w = lok(x, z)[1]; return Math.max(0, Math.min(1, 0.5 - w / br)); };
      const xs = [a[0], b[0]], zs = [a[1], b[1]], m = h + 0.25, ram = [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m];
      const poster = plantera({ f, djup, ram, stil, r, ledig, glesa, lod, yta: len * br });
      if (hy) poster.forEach(p => { p.y = hy(p.x, p.z) - 0.015; });
      const st = [];
      for (let i = 0; i < stenar; i++) { const t = len * (0.2 + 0.6 * r()), w = (r() - 0.2) * h * 0.6, x = a[0] + u[0] * t + lag[0] * w, z = a[1] + u[1] * t + lag[1] * w; if (!ledig || ledig(x, z, 0.3)) st.push(sten(x, z, r, hy)); }
      return { poster, badd: { f, ram }, stenar: st };
    },
    // Rund rabatt: c = [x, z], R = radie; stenar = antal block i kanten
    rabattRund({ c, R, stil = 'rund', r, ledig, hy, stenar = 4, lod = 0 }) {
      const fi = r() * 6.28, fi2 = r() * 6.28;
      const f = (x, z) => { const dx = x - c[0], dz = z - c[1], v = Math.atan2(dz, dx); return R * (1 + 0.07 * Math.sin(v * 3 + fi) + 0.04 * Math.sin(v * 5 + fi2)) - Math.hypot(dx, dz); };
      const djup = (x, z) => Math.max(0, Math.min(1, 1 - Math.hypot(x - c[0], z - c[1]) / R));
      const ram = [c[0] - R * 1.2, c[1] - R * 1.2, c[0] + R * 1.2, c[1] + R * 1.2];
      const st = [];
      for (let i = 0; i < stenar; i++) {
        const v = fi + i / stenar * 6.283 * 0.8 + r() * 0.5, d = R * (0.62 + r() * 0.2), x = c[0] + Math.cos(v) * d, z = c[1] + Math.sin(v) * d;
        st.push(sten(x, z, r, hy, i === 0 ? 1.4 : 1));
      }
      const fri = (x, z, m) => !st.some(s => Math.hypot(s.x - x, s.z - z) < s.b * 0.55 + m) && (!ledig || ledig(x, z, m));
      const poster = plantera({ f, djup, ram, stil, r, ledig: fri, lod, yta: Math.PI * R * R });
      if (hy) poster.forEach(p => { p.y = hy(p.x, p.z) - 0.015; });
      return { poster, badd: { f, ram }, stenar: st };
    },
    // bäddarna som ett nät: rutnät (8 cm) över varje bädds ram, bara rutor nära eller i bädden; aD = avståndet in
    baddar(lista, hy, namn = 'rabatt-jord') {
      if (!THREE || AV) return null;
      const P = [], D = [], I = [], S = 0.14;   // (14 cm: kanten avgörs per pixel i skuggaren)
      for (const bd of lista) {
        if (!bd) continue;
        const [x0, z0, x1, z1] = bd.ram, nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S), bas = P.length / 3, idx = new Int32Array((nx + 1) * (nz + 1)).fill(-1), fv = new Float32Array((nx + 1) * (nz + 1));
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) fv[j * (nx + 1) + i] = bd.f(x0 + i * S, z0 + j * S);
        const vx = (i, j) => {
          const k = j * (nx + 1) + i; if (idx[k] >= 0) return idx[k];
          const x = x0 + i * S, z = z0 + j * S, d = fv[k];
          P.push(x, hy(x, z) + 0.008 + 0.035 * Math.min(1, Math.max(0, d) / 0.35), z); D.push(d);
          return (idx[k] = P.length / 3 - 1);
        };
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const k = j * (nx + 1) + i;
          if (Math.max(fv[k], fv[k + 1], fv[k + nx + 1], fv[k + nx + 2]) < -0.02) continue;
          const a = vx(i, j), b = vx(i + 1, j), c = vx(i + 1, j + 1), d = vx(i, j + 1);
          I.push(a, d, c, a, c, b);
        }
        void bas;
      }
      if (!I.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1));
      const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1;
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
      g.setIndex(I); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, jordMat());
      m.name = namn; m.userData.egen = true; m.receiveShadow = true; m.matrixAutoUpdate = false;
      return m;
    },
  };
  // ett granitblock (Poly Haven-skanning via husritare-natur.js): post { id, x, y, z, ry, s, lx, lz } och bredd b
  function sten(x, z, r, hy, k = 1) {
    const id = r() < 0.5 ? 'rock_07' : 'rock_09', B = id === 'rock_07' ? 0.9 : 1.1, b = (0.42 + r() * 0.25) * k;
    return { id, x, y: hy ? hy(x, z) - 0.02 : 0, z, ry: r() * 6.283, s: b / B, sy: 0.7 + r() * 0.25, lx: (r() - 0.5) * 0.2, lz: (r() - 0.5) * 0.2, b };
  }

  return blommor;
}

// ==== fab (CC BY 4.0) – kopia av idealhus/husritare-fab.js (Bygg online), anpassad: sökvägar till 3d/, inga importer ====
function skapaFab(THREE, K) {

  const AV = (() => { try { return /[?&]fab=0/.test(location.search); } catch (e) { return false; } })();   // ?fab=0 stänger av (för jämförelser)
  const FIL = { bjork: DIR + 'fab-bjorkar.glb', eka: DIR + 'fab-eka.glb' };   // (odling, uteplats, kantsten är inte kopierade)
  const LADDAT = {}, MAT = {};

  // { nätnamn: { geo, map, H } } per fil; laddas en gång
  function hamta(namn) {
    return LADDAT[namn] || (LADDAT[namn] = new Promise(ok => new GLTFLoader().load(FIL[namn], g => {
      const ut = {};
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        const geo = o.geometry; geo.computeBoundingBox();
        const map = o.material && o.material.map;
        if (map) { map.anisotropy = K.ANISO; map.colorSpace = THREE.SRGBColorSpace; }
        ut[o.name] = { geo, map, H: geo.boundingBox.max.y, alfa: o.material && o.material.alphaTest > 0 };
      });
      ok(ut);
    }, undefined, e => { console.warn('fab', namn, e); ok(null); })));
  }

  // Material: Lambert med karta, miljöns omgivningsljus och nattdämpning som de andra växterna.
  // typ: 'bark' | 'lov' (vind, löven fladdrar och lyses igenom), 'eka' (gungar), 'fast'
  function material(typ, del) {
    const nyckel = typ + '|' + del.map.uuid;
    if (MAT[nyckel]) return MAT[nyckel];
    const { VU, LJUS } = K;
    const m = new THREE.MeshLambertMaterial({ map: del.map, side: typ === 'kantsten' ? THREE.FrontSide : THREE.DoubleSide, alphaTest: del.alfa ? 0.42 : 0, alphaToCoverage: !!(del.alfa && K.MSAA) });
    if (typ === 'kantsten') { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; m.transparent = true; m.depthWrite = false; }   // ligger på marken; gräsdelen tonar ut mot gräsmattan
    const H = Math.max(del.H, 0.01).toFixed(3);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind, miljoLjus: LJUS, uSSS: VU.uSSS, uNatt: VU.uNatt, uVagA: VU.uVagA, uVagB: VU.uVagB });
      let v = '';
      if (typ === 'bark' || typ === 'lov') v = `
        {
          // instansens fot och skala; vinden räknas i världen och förs tillbaka till modellens rum
          vec4 bas = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
          mat3 im = mat3( instanceMatrix ); float s2 = max( dot( im[ 0 ], im[ 0 ] ), 1e-4 );
          float h = clamp( position.y / ${H}, 0.0, 1.0 );
          float fas = bas.x * 0.07 + bas.z * 0.05;
          float by = sin( uTid * 0.23 + fas * 0.8 ) * sin( uTid * 0.137 + fas * 0.5 + 1.3 ), g = 0.55 + 0.45 * by;
          float sv = h * h * 0.22 * ( g * 1.1 + 0.25 * sin( uTid * 1.35 + fas * 3.0 ) + 0.12 * sin( uTid * 2.9 + fas * 5.0 ) );
          vec3 w = vec3( uVind.x, 0.0, uVind.y ) * sv;
          ${typ === 'lov' ? 'vec3 q = position * 1.7; w += h * 0.05 * ( 0.45 + 0.8 * g ) * length( uVind ) * vec3( sin( uTid * 6.1 + q.x + q.y * 1.3 ), 0.5 * sin( uTid * 7.3 + q.z * 1.1 + q.y ), cos( uTid * 5.3 + q.y * 1.2 + q.z ) );' : ''}
          transformed += transpose( im ) * w / s2;
          if ( iVagF( bas.xz, 5.0 ) > 0.5 ) transformed = vec3( 0.0, -500.0, 0.0 );   // står i uppfartens glänta
        }`;
      if (typ === 'eka') v = `
        {
          vec4 bas = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
          float fas = bas.x * 0.3 + bas.z * 0.2;
          float rull = 0.03 * sin( uTid * 1.05 + fas ) + 0.012 * sin( uTid * 2.3 + fas * 2.0 );
          float stamp = 0.014 * sin( uTid * 0.8 + fas + 1.7 ), lyft = 0.03 * sin( uTid * 0.93 + fas + 0.6 );
          vec3 p = transformed;
          transformed.y += lyft + p.x * rull + p.z * stamp;
          transformed.x -= p.y * rull; transformed.z -= p.y * stamp;
        }`;
      s.vertexShader = (typ === 'bark' || typ === 'lov' ? K.VAG_GLSL : '') + 'uniform float uTid;\nuniform vec2 uVind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + v);
      s.fragmentShader = 'uniform vec3 miljoLjus;\nuniform vec3 uSSS;\nuniform float uNatt;\n' + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (typ === 'lov' ? ' diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), diffuseColor.rgb, 0.6 ) * vec3( 0.66, 0.72, 0.52 );   // dovare, mindre mättat grönt (neongrönt mot sanden)\n' : '') + (typ === 'kantsten' ? `
   {   // u: 0 = gräskanten mot tomten … 1 = rännstenen. Skanningens gräs dämpas mot gräsmattans ton och tonar ut mjukt,
       // så att villans gräsmatta syns igenom; kantstenen (u > ~0,62) står kvar som den är
     float u = vMapUv.x, sten = smoothstep( 0.56, 0.66, u );
     float l = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
     vec3 gras = mix( vec3( l ), diffuseColor.rgb, 0.7 ) * vec3( 0.86, 0.92, 0.74 );
     diffuseColor.rgb = mix( gras, diffuseColor.rgb, sten );
     diffuseColor.a = max( sten, smoothstep( 0.18, 0.6, u ) * 0.55 );
   }
  ` : '') + ' diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.26, 0.3, 0.42 ) ), uNatt * 0.8 );')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse += diffuseColor.rgb * ( miljoLjus' + (typ === 'lov' ? ' + uSSS * 0.45' : '') + ' );');
    };
    m.customProgramCacheKey = () => 'fab-' + typ;
    return (MAT[nyckel] = m);
  }

  const M4 = () => new THREE.Matrix4();
  const matris = (x, y, z, ry, sx, sy = sx, sz = sx) => M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

  // ett instansierat nät per del i filen (namnfilter), med givna matriser
  function fyll(g, namn, matriser, val) {
    if (!matriser.length) return g;
    hamta(namn).then(D => {
      if (!D) return;
      Object.entries(D).forEach(([n, del]) => {
        if (val.filter && !val.filter(n)) return;
        const M = (val.matriser ? val.matriser(n) : matriser);
        if (!M.length) return;
        const im = new THREE.InstancedMesh(del.geo, material(val.typ(n), del), M.length);
        M.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
        im.name = 'fab-' + n; im.castShadow = !!val.skugga; im.receiveShadow = true; im.matrixAutoUpdate = false; im.userData.egen = false;
        if (val.ordning) im.renderOrder = val.ordning;
        g.add(im);
      });
    });
    return g;
  }
  const grupp = namn => { const g = new THREE.Group(); g.name = namn; g.matrixAutoUpdate = false; return g; };

  const fab = {
    klar: () => !!THREE && !AV,
    // björkar: två sorter (bjork1, bjork2) växlar; skalan ur önskad höjd
    bjorkar(poster) {
      const g = grupp('fab-bjorkar');
      if (!poster.length) return g;
      const sort = [[], []];
      poster.forEach((p, i) => sort[i % 2].push(p));
      return fyll(g, 'bjork', poster, {
        skugga: true,
        typ: n => n.endsWith('lov') ? 'lov' : 'bark',
        matriser: n => sort[n.startsWith('bjork1') ? 0 : 1].map(p => matris(p.x, p.y, p.z, p.ry, p.h / (n.startsWith('bjork1') ? 10.78 : 11.66))),
      });
    },
    eka(x, y, z, ry) { return fyll(grupp('fab-eka'), 'eka', [matris(x, y, z, ry, 1)], { skugga: true, typ: () => 'eka' }); },
    odling(poster) { return fyll(grupp('fab-odling'), 'odling', poster.map(p => matris(p.x, p.y, p.z, p.ry, p.s || 1, p.sy || p.s || 1)), { skugga: true, typ: () => 'fast' }); },
    // för bebotts grupp: nätet finns direkt (tomt) och får geometri och material när filen laddats
    odlingNat(matriser) {
      const im = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ visible: false }), matriser.length);
      matriser.forEach((m, i) => im.setMatrixAt(i, m));
      im.name = 'fab-odling'; im.castShadow = true; im.receiveShadow = true; im.userData.egen = false; im.frustumCulled = false;
      hamta('odling').then(D => { const del = D && D.odling; if (!del) return; im.geometry = del.geo; im.material = material('fast', del); im.frustumCulled = true; im.computeBoundingSphere(); });
      return im;
    },
    uteplats(x, y, z, ry, s) { return fyll(grupp('fab-uteplats'), 'uteplats', [matris(x, y, z, ry, s)], { skugga: true, typ: () => 'fast' }); },
    // kantstenen följer marken: bitarna slås ihop till ett nät där varje hörn lyfts till hy(x, z) (ett ritanrop)
    kantsten(bitar, hy) {
      const g = grupp('fab-kantsten');
      if (!bitar.length) return g;
      hamta('kantsten').then(D => {
        const del = D && D.kantsten; if (!del) return;
        const P0 = del.geo.attributes.position, U0 = del.geo.attributes.uv, I0 = del.geo.index, n = P0.count;
        const P = new Float32Array(n * bitar.length * 3), U = new Float32Array(n * bitar.length * 2), I = new Uint32Array(I0.count * bitar.length);
        bitar.forEach((b, k) => {
          const c = Math.cos(b.ry), s = Math.sin(b.ry);
          for (let i = 0; i < n; i++) {
            const lx = P0.getX(i), lz = P0.getZ(i), x = b.x + c * lx + s * lz, z = b.z - s * lx + c * lz, j = (k * n + i);
            P[j * 3] = x; P[j * 3 + 1] = hy(x, z) + P0.getY(i) + (b.dy || 0); P[j * 3 + 2] = z;
            U[j * 2] = U0.getX(i); U[j * 2 + 1] = U0.getY(i);
          }
          for (let i = 0; i < I0.count; i++) I[k * I0.count + i] = I0.getX(i) + k * n;
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
        geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeVertexNormals(); geo.computeBoundingSphere();
        const m = new THREE.Mesh(geo, material('kantsten', del));
        m.name = 'fab-kantsten'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.egen = true; m.renderOrder = 1;
        g.add(m);
      });
      return g;
    },
  };

  return fab;
}

// ==== Poly Haven (CC0) – kopia av idealhus/husritare-ph.js (Bygg online), anpassad: sökvägar till 3d/, inga importer ====
function skapaPH(THREE) {
  const AV = (() => { try { return /[?&]ph=0/.test(location.search); } catch (e) { return false; } })();
  const PDIR = DIR + 'ph/ph-';
  let VU = null, REND = null;
  function phInit(k) { VU = k.VU || VU; REND = k.renderer || REND; }

  // modellernas mått i meter (ur filernas accessorer och noder; Poly Havens modeller står på y = 0)
  const MATT = {
    wooden_picnic_table: [-1.12, 1.12, 0, 0.74, -1.5, 1.52], outdoor_table_chair_set_01: [-0.5, 0.5, 0, 0.86, -0.85, 0.85],
    watering_can_metal_01: [-0.1, 0.1, 0, 0.2, -0.18, 0.28], wooden_bucket_01: [-0.18, 0.18, 0, 0.56, -0.17, 0.17],
    wooden_crate_02: [-0.26, 0.26, 0, 0.45, -0.58, 0.58], wooden_barrels_01: [-0.37, 0.37, 0, 0.92, -0.37, 0.37],
    rusted_spade_01: [-0.08, 0.08, -0.5, 0.6, -0.02, 0.02], wooden_axe: [-0.02, 0.02, -0.21, 0.42, -0.04, 0.18],
    stone_fire_pit: [-0.72, 0.72, 0, 0.39, -0.72, 0.72], life_jacket: [-0.35, 0.35, 0, 0.99, -0.09, 0.09],
    ocean_buoy: [-0.47, 0.6, 0, 2.65, -0.48, 0.48], lateral_sea_marker: [-1.5, 1.5, 0, 6.84, -1.5, 1.5],
    wooden_lantern_01: [-0.11, 0.11, 0, 0.53, -0.11, 0.13], folding_wooden_stool: [-0.26, 0.26, 0, 0.44, -0.27, 0.27],
    rubber_boots: [-0.45, 0.45, 0, 0.38, -0.13, 0.13], Rockingchair_01: [-0.35, 0.35, 0, 1.19, -0.4, 0.52],
    painted_wooden_bench: [-0.57, 0.59, 0, 0.88, -0.26, 0.24], garden_gloves_01: [-0.11, 0.11, 0, 0.08, -0.13, 0.17],
    fishermans_hat: [-0.16, 0.16, 0, 0.09, -0.18, 0.18],
  };
  // färgjustering per modell (multipliceras på texturens färg): ljusare, mindre mättat där fotot var för mörkt
  const TON = {
    rubber_boots: [1.25, 1.25, 1.25], Rockingchair_01: [1.4, 1.35, 1.3], painted_wooden_bench: [1.2, 1.15, 1.12], wooden_barrels_01: [1.15, 1.12, 1.08], wooden_crate_02: [1.08, 1.06, 1.04],
    stone_fire_pit: [1.1, 1.1, 1.1], wooden_axe: [1.1, 1.08, 1.05],
    shrub_02: [0.78, 1.08, 0.66],   // villans rabattbuskar: friskare grönt (skanningen är höstbrun)
  };

  // starten: efter första bilden (load + två bildrutor + vila)
  const START = new Promise(ok => {
    const k = () => requestAnimationFrame(() => requestAnimationFrame(() => (window.requestIdleCallback || (f => setTimeout(f, 60)))(ok, { timeout: 1200 })));
    try { if (document.readyState === 'complete') k(); else addEventListener('load', k, { once: true }); } catch (e) { setTimeout(ok, 500); }
  });
  let LOADER = null;
  const LADDAT = {};
  // { delar: [{ namn, geo, mat, nod: Matrix4 }] } per modell; laddas en gång
  function hamta(m) {
    return LADDAT[m] || (LADDAT[m] = START.then(() => new Promise(ok => {
      if (!LOADER) { LOADER = new GLTFLoader(); LOADER.setMeshoptDecoder(MeshoptDecoder); }
      LOADER.load(PDIR + m + '.glb', g => {
        const delar = [], aniso = REND ? Math.min(8, REND.capabilities.getMaxAnisotropy()) : 4, ton = TON[m];
        g.scene.updateMatrixWorld(true);
        g.scene.traverse(o => {
          if (!o.isMesh) return;
          const mat = o.material;
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(t => { if (mat[t]) mat[t].anisotropy = aniso; });
          if (ton) mat.color.multiply(new THREE.Color(...ton));
          if (mat.metalness > 0.4 && !mat.metalnessMap) mat.metalness = 0.4;     // utan miljökarta blir blank metall svart
          mat.envMapIntensity = 0.8;
          if (mat.transmission > 0) { mat.transmission = 0; mat.transparent = true; mat.opacity = Math.min(mat.opacity, 0.45); mat.depthWrite = false; }   // transmission ritar hela scenen två gånger
          if (/glass/i.test(mat.name)) lyktGlas(mat);
          let nod = o.parent && o.parent.isMesh ? o.parent.name : o.name, p = o;
          while (p && p.parent && p.parent !== g.scene && !p.name) p = p.parent;
          nod = p.name || nod;
          o.geometry.computeBoundingBox();
          delar.push({ namn: nod, geo: o.geometry, mat, nod: o.matrixWorld.clone() });
        });
        ok({ delar });
      }, undefined, e => { console.warn('ph', m, e); ok(null); });
    })));
  }
  // lyktans glas: varmt sken som tänds med lamporna (uLampa), matt glas på dagen
  function lyktGlas(mat) {
    mat.emissive = new THREE.Color('#ffb45a'); mat.emissiveIntensity = 2.4; mat.depthWrite = false;
    mat.onBeforeCompile = s => {
      s.uniforms.uLampa = VU ? VU.uLampa : { value: 0 };
      s.fragmentShader = 'uniform float uLampa;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= smoothstep( 0.05, 0.6, uLampa );');
    };
    mat.customProgramCacheKey = () => 'ph-glas';
  }
  // variant av ett material: flyt = guppar på vattnet (lyft och lutning i vertexskuggaren), gron = det röda
  // sjömärket omfärgat till styrbords gröna (röda texlar byter kanal, rost och smuts står kvar)
  const VAR = new Map();
  function variant(mat, flyt, gron) {
    if (!flyt && !gron) return mat;
    const k = mat.uuid + (flyt ? 'f' : '') + (gron ? 'g' : '');
    if (VAR.has(k)) return VAR.get(k);
    const m = mat.clone();
    m.onBeforeCompile = s => {
      if (gron) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float rod = smoothstep( 0.03, 0.12, c.r - max( c.g, c.b ) );
          diffuseColor.rgb = mix( c, vec3( c.g * 0.42, c.r * 0.52, c.r * 0.36 ), rod ); }`);
      if (!flyt) return;
      s.uniforms.uTid = VU ? VU.uTid : { value: 0 };
      s.vertexShader = 'uniform float uTid;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec4 bas = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
          mat3 im = mat3( instanceMatrix ); float sk = max( length( im[ 1 ] ), 1e-4 );
          float fas = bas.x * 0.31 + bas.z * 0.23;
          vec3 w = ( im * transformed );                       // läget i världens skala (från instansens fot)
          float lyft = 0.06 * sin( uTid * 0.9 + fas ) + 0.025 * sin( uTid * 2.1 + fas * 2.0 );
          float lx = 0.035 * sin( uTid * 1.1 + fas + 1.3 ), lz = 0.03 * sin( uTid * 0.77 + fas + 0.4 );
          vec3 d = vec3( w.y * lx, lyft - w.x * lx - w.z * lz, w.y * lz );
          transformed += inverse( im ) * d;
        }`);
    };
    m.customProgramCacheKey = () => 'ph-' + (flyt ? 'flyt' : '') + (gron ? 'gron' : '');
    VAR.set(k, m);
    return m;
  }

  const V3 = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = new THREE.Vector3();
  const HORN = [0, 1].flatMap(a => [0, 1].flatMap(b => [0, 1].map(c => [a, b, c])));
  const PH_LOGG = [];   // placerade föremål (för provbilder: window.__ph)
  try { window.__ph = PH_LOGG; } catch (e) { /* ingen window */ }

  const ph = {
    klar: () => !AV,
    mått: m => { const v = MATT[m]; return v && { x0: v[0], x1: v[1], y0: v[2], y1: v[3], z0: v[4], z1: v[5] }; },
    grupp(poster, namn = 'ph', opt = {}) {   // opt.lager: extra lager (sjöns spegling)
      const g = new THREE.Group(); g.name = namn; g.matrixAutoUpdate = false;
      if (AV || !poster.length) return g;
      const per = {};
      poster.forEach(p => { (per[p.m] || (per[p.m] = [])).push(p); PH_LOGG.push({ m: p.m, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) }); });
      Object.entries(per).forEach(([m, P]) => hamta(m).then(D => {
        if (!D) return;
        // grupper av poster med samma deluppsättning och flytflagga delar instansnät
        const sl = {};
        P.forEach(p => { const k = (p.del || '') + '|' + (p.flyt ? 1 : 0) + '|' + (p.farg || ''); (sl[k] || (sl[k] = [])).push(p); });
        Object.values(sl).forEach(PP => {
          const p0 = PP[0], delar = D.delar.filter(d => !p0.del || d.namn.includes(p0.del));
          if (!delar.length) return;
          // varje posts matris: placering × nod (delen ensam: noden flyttas till origo i x och z)
          const mats = PP.map(p => {
            const pl = new THREE.Matrix4().compose(V3.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ')), S3.setScalar(p.s || 1));
            const nm = delar.map(d => { const n = d.nod.clone(); if (p.del) { n.elements[12] = 0; n.elements[14] = 0; } return n; });
            let lag = Infinity;
            if (p.golv !== false) delar.forEach((d, i) => { const b = d.geo.boundingBox, M = new THREE.Matrix4().multiplyMatrices(pl, nm[i]); HORN.forEach(([a, bb, c]) => { V3.set(a ? b.max.x : b.min.x, bb ? b.max.y : b.min.y, c ? b.max.z : b.min.z).applyMatrix4(M); lag = Math.min(lag, V3.y); }); });
            const dy = Number.isFinite(lag) ? p.y - lag : 0;
            return nm.map(n => new THREE.Matrix4().multiplyMatrices(pl, n).premultiply(new THREE.Matrix4().makeTranslation(0, dy, 0)));
          });
          delar.forEach((d, i) => {
            const im = new THREE.InstancedMesh(d.geo, variant(d.mat, !!p0.flyt, p0.farg === 'gron'), PP.length);
            mats.forEach((ms, k) => im.setMatrixAt(k, ms[i]));
            im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox();
            im.name = 'ph-' + m; im.castShadow = !/glass/i.test(d.mat.name); im.receiveShadow = true; im.matrixAutoUpdate = false; im.userData.egen = false;
            if (/glass/i.test(d.mat.name)) im.renderOrder = 2;
            if (opt.lager) im.layers.enable(opt.lager);
            g.add(im);
          });
        });
        g.updateMatrixWorld(true);
        if (REND) REND.shadowMap.needsUpdate = true;
      }));
      return g;
    },
  };

  return { ph, phInit };
}

// ==== bebott – kopia av idealhus/husritare-bebott.js (Bygg online), anpassad: sökvägar till 3d/, inga importer ====
const skapaBebott = (() => {
  // Husens öppningar (som HUS i husritare.js, nyckel L×W): [sida, u från vänster sett utifrån, bredd,
  // underkant, dörr]. Bara för att inte ställa saker framför fönster och dörrar; okänt hus = bara dörrarna i mal.
  const OPP = {
    '7.5x4': [['S', 0.55, 0.78, 0], ['S', 4.05, 0.89, 0, 1], ['S', 5.08, 0.6, 0], ['N', 1.87, 0.78, 0, 1], ['N', 4.95, 0.61, 1.5], ['E', 0.87, 2.39, 0, 1]],
    '10x4': [['S', 0.35, 0.81, 0.13], ['S', 5.17, 0.87, 0, 1], ['S', 6.6, 1.62, 0.9], ['N', 4.02, 0.81, 0, 1], ['N', 7.33, 0.59, 1.5],
      ['W', 0.32, 0.91, 1.52], ['W', 2.86, 0.81, 0.12], ['E', 0.46, 3.02, 0]],
    '12.5x4': [['N', 2.12, 1.63, 0.89], ['N', 4.12, 0.8, 0, 1], ['N', 6.51, 0.6, 1.5], ['N', 8.47, 0.6, 1.5], ['W', 0.25, 0.81, 0.1], ['W', 2.93, 0.81, 0.1],
      ['E', 0.5, 3.02, 0], ['S', 0.25, 0.81, 0.13], ['S', 7.66, 0.89, 0, 1], ['S', 9.06, 3.01, 0]],
    '10x7': [['N', 3.66, 0.58, 0], ['N', 5.79, 0.58, 0], ['N', 9.14, 0.58, 0], ['S', 1.1, 2.1, 0], ['S', 4.82, 2.39, 0, 1], ['S', 7.48, 0.8, 0],
      ['E', 3.85, 1.0, 0, 1], ['E', 5.23, 0.58, 0], ['W', 4.0, 2.1, 0]],
    '12x7': [['N', 0.28, 1.59, 0], ['N', 3.91, 0.78, 0], ['N', 6.58, 2.39, 0, 1], ['N', 9.57, 1.62, 0], ['S', 0.31, 0.87, 0, 1], ['S', 5.13, 0.89, 0, 1],
      ['S', 8.16, 0.58, 0], ['S', 10.83, 0.78, 0], ['E', 5.15, 1.58, 0], ['W', 3.81, 2.82, 0]],
  };
  const VAG = { B: 3.0, kant: 0.15 };   // uppfartens bredd och kantsten (som husritare-bil.js)
  const mjuk = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const vagBoj = sv => 1.6 * mjuk(4, 16, sv);   // uppfartens böj (som husritare-bil.js)
  function slump(s) { s = (s >>> 0) % 2147483646 + 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function skapaBebott(THREE, rot, VU, fab, blommor, ph) {
    const grupp = new THREE.Group(); grupp.name = 'bebott'; rot.add(grupp);

    // ---- material (delas mellan husen, städas i dispose) ----
    const MAT = {};
    const mat = (hex, rough = 0.8, metal = 0, extra) => {
      const k = hex + rough + metal + (extra ? JSON.stringify(extra) : '');
      return MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: rough, metalness: metal }, extra || {})));
    };
    const snoMat = () => mat('#f4f7fb', 0.9, 0, { emissive: 0x1a2232 });
    // lyktans glas: varmt sken som tänds med lamporna (uLampa), svagt matt glas på dagen
    let glasMat = null;
    const lyktGlas = () => {
      if (glasMat) return glasMat;
      glasMat = new THREE.MeshStandardMaterial({ color: '#e8dcc4', roughness: 0.3, metalness: 0, emissive: '#ffb45a', emissiveIntensity: 2.2, transparent: true, opacity: 0.9 });
      glasMat.onBeforeCompile = s => {
        s.uniforms.uLampa = VU.uLampa;
        s.fragmentShader = 'uniform float uLampa;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= smoothstep( 0.05, 0.6, uLampa );');
      };
      return glasMat;
    };

    // ---- byggklossar: varje nät får egen geometri (userData.egen) och kastar skugga ----
    const nat = (g, m, p, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, skugga = true) => {
      const o = new THREE.Mesh(g, m); o.userData.egen = true; o.castShadow = skugga; o.receiveShadow = true;
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o;
    };
    const lada = (w, h, d, m, p, x, y, z, rx, ry, rz) => nat(new THREE.BoxGeometry(w, h, d), m, p, x, y, z, rx, ry, rz);
    const rund = (w, h, d, rr, m, p, x, y, z, rx, ry, rz) => nat(new RoundedBoxGeometry(w, h, d, 2, Math.min(rr, w / 2, h / 2, d / 2) * 0.999), m, p, x, y, z, rx, ry, rz);
    const cyl = (rt, rb, h, seg, m, p, x, y, z, rx, ry, rz) => nat(new THREE.CylinderGeometry(rt, rb, h, seg), m, p, x, y, z, rx, ry, rz);
    const klot = (r, m, p, x, y, z, det = 1) => nat(new THREE.IcosahedronGeometry(r, det), m, p, x, y, z);
    const UPP = new THREE.Vector3(0, 1, 0), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
    // stång mellan två punkter (lokala koordinater)
    const stang = (a, b, r, m, p, seg = 6, skugga = true) => {
      tmpA.set(...a); tmpB.set(...b); const l = tmpA.distanceTo(tmpB);
      const o = nat(new THREE.CylinderGeometry(r, r, l, seg), m, p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, 0, 0, skugga);
      o.quaternion.setFromUnitVectors(UPP, tmpB.sub(tmpA).normalize()); return o;
    };
    const ny = namn => { const g = new THREE.Group(); g.name = namn; return g; };

    // ---- föremålen (lokalt: origo på marken, x längs väggen/längden, +z ut från väggen) ----
    function brevlada(sno) {
      const g = ny('brevlåda'), stolpe = mat('#2c2e2f', 0.6, 0.2), kropp = mat('#56645b', 0.55, 0.25);
      lada(0.08, 1.12, 0.08, stolpe, g, 0, 0.56, -0.12);
      lada(0.06, 0.05, 0.3, stolpe, g, 0, 1.08, -0.02);                                   // konsol
      lada(0.26, 0.17, 0.46, kropp, g, 0, 1.19, 0.02);
      const tak = new THREE.CylinderGeometry(0.13, 0.13, 0.46, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
      nat(tak, kropp, g, 0, 1.275, 0.02);
      lada(0.012, 0.11, 0.035, mat('#a8392c', 0.6), g, 0.137, 1.3, -0.1);                 // flaggan
      lada(0.002, 0.06, 0.14, mat('#e9e6de', 0.7), g, -0.131, 1.2, 0.04);                 // namnskylten
      if (sno) rund(0.3, 0.05, 0.5, 0.02, snoMat(), g, 0, 1.41, 0.02);
      return g;
    }
    function sopkarl(sno) {
      const g = ny('sopkärl');
      [['#3f5b3f', '#344c35', -0.3], ['#56595b', '#46494b', 0.3]].forEach(([f, l, x]) => {
        const k = new THREE.BoxGeometry(0.5, 0.92, 0.56, 1, 1, 1), p = k.attributes.position;
        for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) * 0.86); p.setZ(i, p.getZ(i) * 0.88); }   // smalnar nedåt
        k.computeVertexNormals();
        nat(k, mat(f, 0.55), g, x, 0.53, 0.33);
        rund(0.54, 0.05, 0.63, 0.02, mat(l, 0.5), g, x, 1.01, 0.34);                      // lock
        lada(0.46, 0.03, 0.05, mat(l, 0.5), g, x, 0.97, 0.05);                            // handtag
        [-0.2, 0.2].forEach(h => cyl(0.1, 0.1, 0.05, 12, mat('#1b1c1d', 0.7), g, x + h, 0.1, 0.07, 0, 0, Math.PI / 2));
        if (sno) rund(0.5, 0.06, 0.58, 0.025, snoMat(), g, x, 1.06, 0.34);
      });
      // sopskärm: liggande bräder på baksidan och sidorna, stolpar i hörnen
      const tra = mat('#6a4e36', 0.85), stolp = mat('#5a4230', 0.85);
      for (let k = 0; k < 6; k++) {
        const y = 0.14 + k * 0.19;
        [-0.72, 0.72].forEach(x => lada(0.025, 0.13, 0.74, tra, g, x, y, 0.36));   // bara sidorna (en fristående bakvägg lästes som en lös skiva)
      }
      [[-0.72, -0.03], [0.72, -0.03], [-0.72, 0.72], [0.72, 0.72]].forEach(([x, z]) => lada(0.07, 1.2, 0.07, stolp, g, x, 0.6, z));
      lada(1.5, 0.05, 0.82, tra, g, 0, 1.22, 0.35);   // tak över kärlen
      return g;
    }
    function cykel() {
      const g = ny('cykel'), b = ny('ram'), ram = mat('#3d5866', 0.45, 0.3), svart = mat('#151617', 0.75), stal = mat('#9ea3a6', 0.35, 0.8);
      [-0.53, 0.53].forEach(x => {
        nat(new THREE.TorusGeometry(0.315, 0.024, 6, 28), svart, b, x, 0.34, 0);
        nat(new THREE.TorusGeometry(0.29, 0.006, 4, 24), stal, b, x, 0.34, 0, 0, 0, 0, false);
        cyl(0.03, 0.03, 0.08, 8, stal, b, x, 0.34, 0, Math.PI / 2);
      });
      const R = [-0.53, 0.34, 0], B = [-0.06, 0.3, 0], S = [-0.2, 0.84, 0], H = [0.38, 0.9, 0], Hb = [0.42, 0.7, 0], F = [0.53, 0.34, 0];
      [[B, S], [B, Hb], [R, B], [R, [-0.19, 0.78, 0]], [Hb, F], [H, Hb], [[0.08, 0.32, 0], [0.4, 0.74, 0]]].forEach(([a, c]) => stang(a, c, 0.017, ram, b));
      stang(H, [0.34, 1.0, 0], 0.014, stal, b);
      stang([0.31, 1.0, -0.23], [0.31, 1.0, 0.23], 0.012, stal, b);
      [-0.23, 0.23].forEach(z => cyl(0.018, 0.018, 0.1, 8, svart, b, 0.3, 1.0, z * 0.85, Math.PI / 2));
      rund(0.24, 0.06, 0.14, 0.025, svart, b, -0.22, 0.89, 0);
      lada(0.42, 0.018, 0.13, stal, b, -0.42, 0.72, 0);                                     // pakethållare
      // flätad korg på styret: öppen upptill (förr en sluten låda som såg ut som ett paket)
      const korg = mat('#8e6f4a', 0.9, 0, { side: THREE.DoubleSide });
      nat(new THREE.CylinderGeometry(0.16, 0.13, 0.19, 14, 1, true), korg, b, 0.62, 0.86, 0);
      cyl(0.13, 0.13, 0.01, 14, mat('#5e4a33', 0.95), b, 0.62, 0.77, 0);
      nat(new THREE.TorusGeometry(0.16, 0.012, 5, 18), mat('#7a5d3d', 0.85), b, 0.62, 0.955, 0, Math.PI / 2);
      cyl(0.09, 0.09, 0.025, 12, svart, b, -0.06, 0.3, 0.04, Math.PI / 2);                 // drevet
      stang([-0.1, 0.3, -0.03], [-0.24, 0.0, -0.16], 0.01, stal, b);                    // stödet
      b.position.z = 0.3; b.rotation.x = -0.07;                                             // står på stödet, lutar lite åt det
      g.add(b); return g;
    }
    function grill(sno) {
      const g = ny('grill'), svart = mat('#1c1d1f', 0.45, 0.35), stal = mat('#8d9295', 0.4, 0.8);
      nat(new THREE.SphereGeometry(0.29, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), svart, g, 0, 0.74, 0);
      nat(new THREE.SphereGeometry(0.29, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), svart, g, 0, 0.745, 0);
      lada(0.12, 0.03, 0.04, mat('#2a2b2c', 0.6), g, 0, 1.055, 0);
      [0, 2.094, 4.189].forEach(a => stang([Math.cos(a) * 0.2, 0.55, Math.sin(a) * 0.2], [Math.cos(a) * 0.33, 0.0, Math.sin(a) * 0.33], 0.014, stal, g));
      cyl(0.2, 0.2, 0.01, 18, mat('#4f5357', 0.6, 0.5), g, 0, 0.22, 0);                     // hyllan (mörk plåt: lyste vit förr)
      cyl(0.08, 0.06, 0.06, 10, stal, g, 0, 0.42, 0);                                     // askkoppen
      if (sno) nat(new THREE.SphereGeometry(0.297, 16, 4, 0, Math.PI * 2, 0, 0.85), snoMat(), g, 0, 0.75, 0);   // snömössa på locket
      return g;
    }
    function vedtrave(len, sno, r) {
      const g = ny('vedtrave'), tra = mat('#6a5a49', 0.9), virke = mat('#4d4a45', 0.85);
      const djup = 0.42, hojd = 1.02;
      // stockarna som en instans: bark på sidan, ljusa ändträn
      const st = [];
      for (let y = 0.15, rad = 0; y < hojd; rad++) {
        const rr = 0.06 + r() * 0.02;
        for (let x = -len / 2 + rr + (rad & 1 ? 0.04 : 0); x < len / 2 - rr; x += rr * 2 + 0.006) {
          const ri = rr * (0.85 + r() * 0.25);
          st.push([x, y + ri - rr, djup / 2 + 0.05 + (r() - 0.5) * 0.05, ri, djup * (0.92 + r() * 0.12), r() * 6.28]);
        }
        y += rr * 1.85;
      }
      const geo = new THREE.CylinderGeometry(1, 1, 1, 10);
      const m = new THREE.InstancedMesh(geo, [mat('#5f4d3c', 0.95), mat('#c7a77c', 0.9), mat('#c7a77c', 0.9)], st.length);
      const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
      st.forEach(([x, y, z, ri, l, v], i) => {
        M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(Math.PI / 2, 0, v)), S.set(ri, l, ri)); m.setMatrixAt(i, M4);
        const t = 0.82 + r() * 0.3; m.setColorAt(i, C.setRGB(t, t * (0.96 + r() * 0.06), t * (0.9 + r() * 0.1)));
      });
      m.userData.egen = true; m.castShadow = m.receiveShadow = true; g.add(m);
      // ställning: syllar, gavelstolpar och ett lutande tak av brädor
      [0.12, djup].forEach(z => lada(len + 0.1, 0.07, 0.07, tra, g, 0, 0.06, z));
      [-1, 1].forEach(s => [0.06, djup + 0.06].forEach(z => lada(0.06, hojd + 0.15, 0.06, tra, g, s * (len / 2 + 0.04), (hojd + 0.15) / 2, z)));
      lada(len + 0.3, 0.035, djup + 0.3, virke, g, 0, hojd + 0.17, djup / 2 + 0.12, 0.08);
      if (sno) rund(len + 0.3, 0.09, djup + 0.28, 0.04, snoMat(), g, 0, hojd + 0.23, djup / 2 + 0.12, 0.08);
      return g;
    }
    // ---- växter: varje planta är EN geometri med färg i hörnen, och alla delar samma material ----
    // Normalerna pekar uppåt/utåt ur plantan och vänds inte på baksidan (annars blir vartannat blad svart).
    const vaxtM = () => {
      const m = mat('#ffffff', 0.88, 0, { vertexColors: true, side: THREE.DoubleSide });
      if (!m.userData.vaxt) {
        m.userData.vaxt = true;
        m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );'); };
      }
      return m;
    };
    const LIN = {}, lin = hex => LIN[hex] || (LIN[hex] = (c => [c.r, c.g, c.b])(new THREE.Color(hex)));
    const bl = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const nrm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
    const pl = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
    function gronska() {
      const P = [], N = [], C = [];
      const v = (p, n, c) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); C.push(c[0], c[1], c[2]); };
      const G = {
        v,
        // strå eller stjälk: avsmalnande band som böjer sig utåt av sin egen tyngd. lut = lutning från lodlinjen
        // vid roten, boj = ökning per led. per(q, t, andel) anropas i varje led (småblad längs en nerv).
        stra(x, y, z, az, len, b, lut, boj, c0, c1, seg = 4, spets = 0, per) {
          const ca = Math.cos(az), sa = Math.sin(az), sx = -sa * b / 2, sz = ca * b / 2, n = nrm(ca * 0.45, 1, sa * 0.45), dl = len / seg;
          let p = [x, y, z], t = lut, pv = 1, cv = c0;
          for (let i = 1; i <= seg; i++) {
            const q = [p[0] + Math.sin(t) * ca * dl, p[1] + Math.cos(t) * dl, p[2] + Math.sin(t) * sa * dl];
            const w = i === seg ? spets : 1 - Math.pow(i / seg, 1.6) * (1 - spets), cq = bl(c0, c1, i / seg);
            const a0 = [p[0] - sx * pv, p[1], p[2] - sz * pv], a1 = [p[0] + sx * pv, p[1], p[2] + sz * pv];
            if (w <= 0.001) { v(a0, n, cv); v(a1, n, cv); v(q, n, cq); }
            else { const b0 = [q[0] - sx * w, q[1], q[2] - sz * w], b1 = [q[0] + sx * w, q[1], q[2] + sz * w]; v(a0, n, cv); v(a1, n, cv); v(b1, n, cq); v(a0, n, cv); v(b1, n, cq); v(b0, n, cq); }
            if (per) per(q, t, i / seg);
            p = q; pv = w; cv = cq; t += boj;
          }
          return p;
        },
        // spetsigt blad från p längs d, bredd åt s; ena halvan mörkare (mittnerv), vik lyfter kanterna
        lov(p, d, s, l, b, n, c, c2 = c, vik = 0) {
          const m = pl(pl(p, d, l * 0.45), n, vik * b), a = pl(m, s, b / 2), e = pl(m, s, -b / 2), tp = pl(p, d, l), ck = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
          v(p, n, c); v(a, n, c); v(tp, n, c2); v(p, n, ck); v(tp, n, c2); v(e, n, ck);
        },
        // runt, kupat blad (sallad, pelargon): solfjäder från basen
        rund(p, d, s, l, b, n, c, c2 = c, kupa = 0) {
          const m = pl(p, d, l * 0.5), kant = [-2, -1, 0, 1, 2].map(th => pl(pl(pl(m, d, l * 0.5 * Math.cos(th)), s, b / 2 * Math.sin(th)), [0, 1, 0], kupa * l * Math.abs(Math.sin(th))));
          for (let i = 0; i < 4; i++) { const f = i === 0 || i === 3 ? [c2[0] * 0.85, c2[1] * 0.85, c2[2] * 0.85] : c2; v(p, n, c); v(kant[i], n, f); v(kant[i + 1], n, f); }
        },
        nat(p, x = 0, y = 0, z = 0) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
          return nat(g, vaxtM(), p, x, y, z);
        },
      };
      return G;
    }
    function odlingslador(odling, sno, r) {
      const g = ny('odlingslådor'), tra = mat('#7c6b57', 0.9), kant = mat('#6d5e4c', 0.9), jord = mat('#35281e', 1);
      const SALLAD = ['#6a8c48', '#7f9c55', '#587c40'], BLAST = ['#3a5a2e', '#48693a'], V = gronska();
      const fo = fab.klar(), FM = [];   // fo: skannade odlingsbäddar (Fab, husritare-fab.js) i stället för lådorna; plantorna står kvar
      // Poly Havens odlingslåda i gammalt trä (planter_box_02, 1,31 × 0,47 × 0,49 m) före Fab-bädden: nedsänkt 10 cm så att
      // egen jord på 0,3 m (där plantorna står) ligger strax under kanten
      const pl = ph.klar(), PL = [];
      [-0.5, 0.5].forEach((z, j) => {
        if (pl) {
          PL.push({ m: 'planter_box_02', x: 0, y: -0.1, z, ry: j * Math.PI + (j ? 0.015 : -0.01), s: 1.05 });   // (slumpen dras som förut: 14 gånger per låda)
          lada(1.2, 0.02, 0.38, jord, g, 0, 0.3, z);
          for (let k = 0; k < 7; k++) { const dz = -0.24 + k * 0.08 + (r() - 0.5) * 0.01, rz = (r() - 0.5) * 0.03; if (Math.abs(dz) < 0.15) lada(1.16, 0.015, 0.03, jord, g, 0, 0.315, z + dz, 0, rz, 0); }   // krattade fåror
        } else if (fo) { FM.push(new THREE.Matrix4().compose(new THREE.Vector3(0, -0.01, z), new THREE.Quaternion().setFromAxisAngle(UPP, j * Math.PI), new THREE.Vector3(1.2, 1.6, 1.2))); for (let k = 0; k < 14; k++) r(); }   // (slumpen dras som förut)
        else {
        [-1, 1].forEach(s => { lada(1.24, 0.34, 0.045, tra, g, 0, 0.17, z + s * 0.3); lada(0.045, 0.34, 0.56, tra, g, s * 0.6, 0.17, z); });
        [-1, 1].forEach(s => { lada(1.3, 0.025, 0.08, kant, g, 0, 0.352, z + s * 0.29); lada(0.08, 0.025, 0.66, kant, g, s * 0.62, 0.352, z); });   // kantbräda att sitta på
        lada(1.16, 0.02, 0.56, jord, g, 0, 0.3, z);
        for (let k = 0; k < 7; k++) lada(1.12, 0.015, 0.03, jord, g, 0, 0.315, z - 0.24 + k * 0.08 + (r() - 0.5) * 0.01, 0, (r() - 0.5) * 0.03, 0);   // krattade fåror
        }
        if (sno) { rund(1.2, 0.09, 0.6, 0.04, snoMat(), g, 0, 0.37, z); return; }
        if (!odling) return;
        if (j === 0) {   // tomatplantor uppbundna vid käppar, några mogna tomater
          for (let i = 0; i < 3; i++) {
            const x = -0.38 + i * 0.38 + (r() - 0.5) * 0.05, zz = z + (r() - 0.5) * 0.1;
            stang([x + 0.04, 0.3, zz], [x + 0.04, 1.05, zz], 0.008, mat('#9c8456', 0.8), g, 4, false);
            stang([x, 0.3, zz], [x + 0.02, 0.95, zz + (r() - 0.5) * 0.04], 0.007, mat('#47663a', 0.85), g, 5, false);   // stjälken
            for (let k = 0; k < 11; k++) {   // parbladiga, hängande blad i spiral längs stjälken: en nerv med småblad i par
              const h = 0.36 + k * 0.052, a = k * 2.4 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a), l = 0.23 + r() * 0.05 - k * 0.009, lu = 0.95 + r() * 0.3;
              const f = lin(BLAST[k % 2]), f2 = bl(f, lin('#7d9a52'), 0.3 + r() * 0.3), n = nrm(ca * 0.4, 1, sa * 0.4), ut = t => [Math.sin(t) * ca, Math.cos(t), Math.sin(t) * sa];
              const sma = (q, t, an) => [-1, 1].forEach(si => V.lov(q, nrm(Math.sin(t) * ca * 0.5 - sa * si, Math.cos(t) * 0.5 - 0.25, Math.sin(t) * sa * 0.5 + ca * si), ut(t), l * (0.5 - 0.14 * an), l * 0.27, n, f, f2, 0.15));
              const sp = V.stra(x + 0.01, h, zz, a, l, 0.008, lu, 0.22, f, f, 3, 0.6, sma);
              V.lov(sp, ut(lu + 0.66), [-sa, 0, ca], l * 0.5, l * 0.3, n, f, f2, 0.15);
            }
            for (let k = 0; k < 3; k++) klot(0.024 + r() * 0.008, mat(k ? '#c2402e' : '#d8873a', 0.45), g, x + (r() - 0.5) * 0.1, 0.45 + r() * 0.3, zz + (r() - 0.5) * 0.1, 1);
          }
        } else {         // sallad i rader och en rad med dill
          for (let i = 0; i < 6; i++) {
            const x = -0.45 + i * 0.18 + (r() - 0.5) * 0.03, zz = z + (i % 2 ? 0.1 : -0.1);
            if (i === 4) { for (let k = 0; k < 6; k++) stang([x, 0.31, zz], [x + (r() - 0.5) * 0.1, 0.55 + r() * 0.15, zz + (r() - 0.5) * 0.1], 0.006, mat('#7aa055', 0.8), g, 4, false); continue; }
            // salladshuvud: sex yttre blad som ligger ut och fem ljusare, mer upprätta i mitten
            const f = lin(SALLAD[i % 3]), f0 = bl(f, lin('#2f4a24'), 0.5), s = 0.06 + r() * 0.025;
            for (let k = 0; k < 11; k++) {
              const inre = k > 5, a = k * 2.4 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a), lu = inre ? 0.9 + r() * 0.3 : 0.25 + r() * 0.25, st = s * (inre ? 1.1 : 1.7) * (0.9 + r() * 0.2);
              V.rund([x + ca * 0.008, 0.31, zz + sa * 0.008], [ca * Math.cos(lu), Math.sin(lu), sa * Math.cos(lu)], [-sa, 0, ca], st, st * 0.95, nrm(ca * 0.5, 1, sa * 0.5), f0, inre ? bl(f, lin('#b9cf7a'), 0.4) : f, 0.22);
            }
          }
        }
      });
      if (odling && !sno) V.nat(g);
      if (FM.length) g.add(fab.odlingNat(FM));
      g.userData.ph = PL;   // (lokala; läggs i PHP vid placeringen, eftersom slaIhop tömmer gruppen innan filen laddats)
      return g;
    }
    // skottkärra (lokalt: hjulet mot +x): galvat tråg, grönt rör, luftgummihjul; last = 'jord' | 'ved' | null
    function skottkarra(last, sno, r) {
      const g = ny('skottkärra'), plat = mat('#8f979b', 0.45, 0.6), ror = mat('#3d5a3e', 0.5, 0.3), svart = mat('#1b1c1d', 0.8);
      const trag = new THREE.CylinderGeometry(0.5, 0.36, 0.3, 4, 1, true).rotateY(Math.PI / 4), p = trag.attributes.position;
      for (let i = 0; i < p.count; i++) { p.setX(i, p.getX(i) * 1.15 + (p.getY(i) > 0 && p.getX(i) > 0 ? 0.12 : 0)); p.setZ(i, p.getZ(i) * 0.8); }
      trag.computeVertexNormals();
      nat(trag, mat('#8f979b', 0.45, 0.6, { side: THREE.DoubleSide }), g, 0, 0.55, 0);
      lada(0.6, 0.012, 0.42, plat, g, -0.02, 0.4, 0);                                       // botten
      [-1, 1].forEach(s => {
        stang([0.62, 0.3, s * 0.07], [-0.15, 0.42, s * 0.24], 0.016, ror, g);
        stang([-0.15, 0.42, s * 0.24], [-0.95, 0.62, s * 0.27], 0.016, ror, g);
        cyl(0.022, 0.022, 0.13, 8, svart, g, -0.98, 0.63, s * 0.27, 0, 0, Math.PI / 2 - 0.25);   // handtag
        stang([-0.35, 0.47, s * 0.25], [-0.42, 0.0, s * 0.25], 0.014, ror, g);               // stödben
      });
      nat(new THREE.TorusGeometry(0.15, 0.05, 8, 20), svart, g, 0.62, 0.2, 0);
      cyl(0.1, 0.1, 0.07, 12, mat('#c43a2c', 0.5), g, 0.62, 0.2, 0, Math.PI / 2);
      if (last === 'jord') {
        // kupad, knölig jordhög som sticker upp över trågkanten (förr en platt brun skiva)
        const jg = new THREE.SphereGeometry(0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), p = jg.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.12 * Math.sin(x * 23 + z * 17) * Math.sin(z * 19 - x * 7) * (y > 0.02 ? 1 : 0); p.setXYZ(i, x * k, y * k, z * k); }
        jg.computeVertexNormals();
        const o = nat(jg, mat('#3d2d20', 1), g, 0.04, 0.56, 0); o.scale.set(1.0, 0.78, 0.7);
      }
      if (last === 'ved') for (let i = 0; i < 6; i++) {
        // på längden i tråget (förut på tvären: 0,4 m långa i ett 0,5 m brett tråg, spridda längs sin egen axel,
        // så att de stack ut genom sidorna), fyra i botten och två ovanpå i skårorna. 2026-12-11
        const upp = i > 3, z = upp ? (i - 4.5) * 0.11 : (i - 1.5) * 0.105;
        const o = cyl(0.05, 0.05, 0.4, 7, mat(i % 2 ? '#c7a77c' : '#6a5544', 0.9), g, -0.04 + (r() - 0.5) * 0.12, upp ? 0.555 : 0.47, z, 0, (r() - 0.5) * 0.16, Math.PI / 2);
        o.rotation.order = 'YXZ';
      }
      if (sno) { const o = nat(new THREE.SphereGeometry(0.3, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), snoMat(), g, 0.04, 0.62, 0); o.scale.set(1.05, 0.4, 0.72); }
      return g;
    }
    // gummistövlar, ett par (lokalt: tårna mot +z)
    function stovlar(r) {
      const g = ny('stövlar'), m = mat(r() < 0.5 ? '#2f3d2e' : '#1f2122', 0.6), sula = mat('#141414', 0.85);
      [[-0.07, 0, 0], [0.08, 0.04, 0.2]].forEach(([x, dz, ry]) => {
        const b = ny('stövel'); b.position.set(x, 0, dz); b.rotation.y = ry; g.add(b);
        cyl(0.052, 0.058, 0.32, 12, m, b, 0, 0.19, -0.02);
        rund(0.11, 0.09, 0.27, 0.04, m, b, 0, 0.045, 0.04);
        lada(0.105, 0.02, 0.27, sula, b, 0, 0.01, 0.04);
      });
      return g;
    }
    // spark (sparkstötting): sits med ryggstöd, styre och två långa medar (lokalt: framåt mot +x)
    function spark() {
      const g = ny('spark'), stal = mat('#9ba2a6', 0.35, 0.8), rod = mat('#9b2f25', 0.5), tra = mat('#7a5a3c', 0.7);
      [-0.2, 0.2].forEach(z => {
        stang([-0.75, 0.02, z], [0.5, 0.02, z], 0.016, stal, g);
        stang([0.5, 0.02, z], [0.62, 0.1, z], 0.016, stal, g);
        stang([0.28, 0.02, z * 0.9], [0.32, 0.5, z * 0.9], 0.014, rod, g);
        stang([0.32, 0.5, z * 0.9], [0.08, 0.98, z * 0.9], 0.014, rod, g);
      });
      rund(0.42, 0.03, 0.42, 0.012, tra, g, 0.32, 0.52, 0);                                 // sitsen
      rund(0.03, 0.4, 0.4, 0.01, tra, g, 0.11, 0.74, 0, 0, 0, 0.08);                        // ryggstödet
      stang([0.08, 0.98, -0.24], [0.08, 0.98, 0.24], 0.014, rod, g);                        // styret
      [-0.25, 0.25].forEach(z => cyl(0.02, 0.02, 0.09, 8, mat('#1b1c1d', 0.8), g, 0.08, 0.98, z, Math.PI / 2));
      return g;
    }
    function tvattlina(r) {
      const g = ny('tvättlina'), stolpe = mat('#8f8a80', 0.7, 0.2), lina = mat('#d8d4cc', 0.8);
      const L2 = 1.6, Y = 1.72;
      [-L2, L2].forEach(x => { lada(0.07, 1.8, 0.07, stolpe, g, x, 0.9, 0); lada(0.06, 0.06, 0.62, stolpe, g, x, 1.75, 0); });
      [-0.24, 0, 0.24].forEach(z => stang([-L2, Y, z], [L2, Y, z], 0.005, lina, g, 4, false));
      const PLAGG = [['#f1eee6', 0.62, 0.8], ['#9fb5c6', 0.42, 0.55], ['#d6b268', 0.5, 0.7], ['#c4806c', 0.38, 0.5], ['#e6e2d8', 0.95, 1.0], ['#7e8f74', 0.42, 0.6]];
      let x = -L2 + 0.25, i = 0;
      while (i < PLAGG.length) {
        const [f, b, h] = PLAGG[i], z = [-0.24, 0.24, 0][i % 3];
        if (x + b > L2 - 0.15) { x = -L2 + 0.3 + r() * 0.3; if (i > 3) break; }
        const o = lada(b, h, 0.012, mat(f, 0.95, 0, { side: THREE.DoubleSide }), g, x + b / 2, Y - h / 2 - 0.01, z, (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.03);
        o.castShadow = true; x += b + 0.12 + r() * 0.15; i++;
      }
      return g;
    }
    function gunga() {
      const g = ny('gunga'), tra = mat('#866548', 0.85), rep = mat('#cfc6b4', 0.9);
      [-1.1, 1.1].forEach(x => [-0.72, 0.72].forEach(z => stang([x, 2.06, 0], [x * 1.12, 0, z], 0.045, tra, g, 8)));
      lada(2.6, 0.1, 0.1, tra, g, 0, 2.08, 0);
      [-0.45, 0.45].forEach((x, i) => {
        [-0.2, 0.2].forEach(d => stang([x + d, 2.03, 0], [x + d, 0.45, 0], 0.007, rep, g, 4, false));
        rund(0.44, 0.04, 0.18, 0.015, mat(i ? '#a8392c' : '#866548', 0.7), g, x, 0.44, 0);
      });
      return g;
    }
    function fotboll() {
      const g = ny('fotboll'), geo = new THREE.IcosahedronGeometry(0.11, 2), p = geo.attributes.position, f = [];
      const ik = new THREE.IcosahedronGeometry(1, 0).attributes.position, H = [];
      for (let i = 0; i < ik.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(ik, i); if (!H.some(h => h.distanceTo(v) < 1e-3)) H.push(v.normalize()); }
      const c = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.x += p.getX(i + k), c.y += p.getY(i + k), c.z += p.getZ(i + k);
        const svart = H.some(h => h.dot(c.normalize()) > 0.96), t = svart ? 0.05 : 0.86;
        for (let k = 0; k < 3; k++) f.push(t, t, svart ? 0.05 : 0.83);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(f, 3));
      nat(geo, mat('#ffffff', 0.55, 0, { vertexColors: true }), g, 0, 0.105, 0, 0.4, 0.7, 0);
      return g;
    }
    function kruka(rr, h, farg, typ, r) {
      // krukan: öppen mantel, rullad kant och jord tre centimeter ner; lerkrukor har krage. Växten är en
      // enda geometri (gronska) som börjar i jorden. typ: 'klot' | 'gras' | 'blommor' | 'ormbunke'
      const g = ny('kruka'), lera = typ === 'blommor' || typ === 'ormbunke', km = mat(farg, lera ? 0.9 : 0.7), yj = h - 0.03, y0 = yj + 0.004, V = gronska();
      nat(new THREE.CylinderGeometry(rr, rr * (lera ? 0.7 : 0.78), h, 18, 1, true), km, g, 0, h / 2, 0);
      if (lera) nat(new THREE.CylinderGeometry(rr * 1.07, rr * 1.05, h * 0.22, 18, 1, true), km, g, 0, h * 0.89, 0);
      nat(new THREE.TorusGeometry(rr * (lera ? 1.03 : 0.99), lera ? 0.02 : 0.016, 5, 18).rotateX(Math.PI / 2), km, g, 0, h - 0.012, 0);
      nat(new THREE.ConeGeometry(rr * 0.97, 0.02, 14), mat('#30251c', 1), g, 0, yj, 0, 0, 0, 0, false);
      if (typ === 'klot') {
        // buxbomsklot: mörk, lite knölig kärna och ett skal av små blad åt alla håll; ljusare nya skott upptill
        const R = rr * 1.05, cy = h + R * 0.78, fa = [r() * 6.28, r() * 6.28, r() * 6.28];
        const rad = (x, y, z) => R * (1 + 0.07 * Math.sin(x * 4.1 + fa[0]) * Math.cos(z * 3.7 + fa[1]) + 0.05 * Math.sin(y * 5.3 + fa[2]));
        const M0 = lin('#1c2c1c'), M1 = lin('#34502c'), L0 = lin('#2f4a2a'), L1 = lin('#4b6936'), NY = lin('#7c964c');
        const ik = new THREE.IcosahedronGeometry(1, 2), ip = ik.attributes.position;
        for (let i = 0; i < ip.count; i++) { const d = nrm(ip.getX(i), ip.getY(i), ip.getZ(i)), k = rad(d[0], d[1], d[2]) * 0.93; V.v([d[0] * k, cy + d[1] * k, d[2] * k], d, bl(M0, M1, 0.5 + 0.5 * d[1])); }
        ik.dispose();
        for (let i = 0, n = 720; i < n; i++) {
          const y = 1 - 1.88 * (i + r()) / n, a = i * 2.39996 + r() * 0.6, q = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.cos(a) * q, y, Math.sin(a) * q];
          const t1 = nrm(-d[2], 0, d[0]), t2 = [d[1] * t1[2], d[2] * t1[0] - d[0] * t1[2], -d[1] * t1[0]], v = r() * 6.283, cv = Math.cos(v), sv = Math.sin(v), ut = r() * r() * 0.7;
          const ld = nrm(t1[0] * cv + t2[0] * sv + d[0] * ut, t2[1] * sv + d[1] * ut + 0.12, t1[2] * cv + t2[2] * sv + d[2] * ut);
          const s = nrm(ld[1] * d[2] - ld[2] * d[1], ld[2] * d[0] - ld[0] * d[2], ld[0] * d[1] - ld[1] * d[0]);
          const dj = 0.92 + r() * 0.11, k = rad(d[0], d[1], d[2]) * dj, l = 0.032 + r() * 0.02, ho = 0.5 + 0.5 * y;
          let c = bl(L0, L1, ho * 0.6 + r() * 0.4);
          if (r() < 0.05 + 0.2 * ho) c = bl(c, NY, 0.5);
          if (dj < 0.96) c = bl(c, M1, 0.5);
          V.lov([d[0] * k, cy + d[1] * k, d[2] * k], ld, s, l, l * 0.62, nrm(d[0] + (r() - 0.5) * 0.5, d[1] + 0.3 + (r() - 0.5) * 0.5, d[2] + (r() - 0.5) * 0.5), c, bl(c, NY, 0.2), 0.1);
        }
      } else if (typ === 'gras') {
        // prydnadsgräs: många tunna strån i en fontän, några torra, och vippor på höga stjälkar
        const G0 = lin('#2c3d22'), G1 = lin('#6b7f45'), T0 = lin('#8a8656'), T1 = lin('#b5a673'), V0 = lin('#978763'), V1 = lin('#bdad86');
        for (let i = 0; i < 72; i++) {
          const a = r() * 6.283, ut = Math.sqrt(r()), d = ut * rr * 0.55, torr = r() < 0.1;
          V.stra(Math.cos(a) * d, y0, Math.sin(a) * d, a + (r() - 0.5) * 0.9, (0.42 + r() * 0.28) * (1 - 0.25 * ut), 0.01 + r() * 0.006, 0.04 + ut * 0.3 + r() * 0.12, 0.1 + r() * 0.2,
            torr ? T0 : G0, torr ? T1 : bl(G1, T0, r() * 0.35), 4);
        }
        for (let i = 0; i < 7; i++) {
          const a = r() * 6.283, d = r() * rr * 0.3, lu = 0.03 + r() * 0.1, bo = 0.04 + r() * 0.05;
          const p = V.stra(Math.cos(a) * d, y0, Math.sin(a) * d, a, 0.5 + r() * 0.2, 0.006, lu, bo, T0, T1, 3, 0.8);
          V.stra(p[0], p[1], p[2], a, 0.15 + r() * 0.07, 0.03, lu + bo * 3, 0.14, V0, V1, 3);
        }
      } else if (typ === 'ormbunke') {
        // ormbunke: bågade blad med flikar i par längs nerven, korta upprätta blad i mitten
        const O0 = lin('#263c1f'), O1 = lin('#4c6b33'), O2 = lin('#7f9a4e');
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a), len = (i < 3 ? 0.24 : 0.33) + r() * 0.1, c1 = bl(O1, O2, r() * 0.5), n = nrm(ca * 0.5, 1, sa * 0.5);
          const flik = (q, t, an) => {
            const fl = len * 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(an * 0.94, 0.7)), 0.8) + 0.01;
            [-1, 1].forEach(si => V.lov(q, nrm(Math.sin(t) * ca * 0.35 - sa * si, Math.cos(t) * 0.35 - 0.1, Math.sin(t) * sa * 0.35 + ca * si), [Math.sin(t) * ca, Math.cos(t), Math.sin(t) * sa], fl, len * 0.12, n, bl(O0, c1, an), c1, 0.1));
          };
          V.stra(ca * 0.02, y0, sa * 0.02, a, len, 0.006, (i < 3 ? 0.1 : 0.35) + r() * 0.25, 0.13 + r() * 0.05, O0, c1, 9, 0, flik);
        }
      } else if (blommor.klar()) {
        g.userData.blom = { y: y0, rr };   // riktig pelargon/margerit (husritare-blommor.js) läggs i satt() efter slaIhop
      } else {
        // sommarblommor: en kulle av runda blad som hänger över kanten och blomklasar på korta stjälkar
        const B0 = lin('#294020'), B1 = lin('#52703a'), B2 = lin('#7b9450'), FA = lin('#b55f76'), FB = lin('#dfa3ad'), FC = lin('#efe6da');
        for (let i = 0, n = 46; i < n; i++) {
          const a = i * 2.39996 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a), ut = Math.sqrt((i + 0.5) / n), d = ut * rr * 0.8, lu = 0.75 - ut * 1.1 + (r() - 0.5) * 0.3, l = 0.06 + r() * 0.03;
          V.rund([ca * d, y0 + 0.02 + (1 - ut) * 0.12 + r() * 0.03, sa * d], [ca * Math.cos(lu), Math.sin(lu), sa * Math.cos(lu)], [-sa, 0, ca], l, l * 1.05, nrm(ca * 0.6, 1, sa * 0.6), bl(B0, B1, 0.3 + r() * 0.4), bl(B1, B2, (1 - ut) * 0.5 + r() * 0.4), 0.12);
        }
        for (let i = 0; i < 9; i++) {
          const a = r() * 6.283, d = Math.sqrt(r()) * rr * 0.7, fa = r() < 0.25 ? FC : bl(FA, FB, r());
          const p = V.stra(Math.cos(a) * d, y0 + 0.08, Math.sin(a) * d, a, 0.14 + r() * 0.1, 0.007, 0.1 + r() * 0.3, 0.1, B1, B2, 2, 0.8);
          for (let k = 0; k < 8; k++) {
            const v = k * 0.785 + r() * 0.5, e = 0.2 + r() * 1.1, pd = [Math.cos(v) * Math.cos(e), Math.sin(e), Math.sin(v) * Math.cos(e)];
            V.lov(pl(p, pd, 0.008), pd, [-Math.sin(v), 0, Math.cos(v)], 0.03, 0.026, nrm(pd[0] * 0.5, 1, pd[2] * 0.5), bl(fa, FA, 0.35), bl(fa, FC, r() * 0.3));
          }
        }
      }
      V.nat(g);
      return g;
    }
    function vattenkanna() {
      const g = ny('vattenkanna'), m = mat('#5b7f6a', 0.5, 0.3);
      cyl(0.09, 0.1, 0.22, 14, m, g, 0, 0.11, 0);
      stang([0.07, 0.06, 0], [0.24, 0.24, 0], 0.012, m, g);
      cyl(0.025, 0.012, 0.03, 8, m, g, 0.245, 0.25, 0, 0, 0, -0.8);
      const h = nat(new THREE.TorusGeometry(0.08, 0.01, 4, 12, Math.PI), m, g, -0.02, 0.22, 0); h.rotation.z = 0.2;
      return g;
    }
    function lykta(sno) {
      const g = ny('lykta'), svart = mat('#1d1e1f', 0.5, 0.4);
      lada(0.18, 0.025, 0.18, svart, g, 0, 0.012, 0);
      nat(new THREE.BoxGeometry(0.13, 0.22, 0.13), lyktGlas(), g, 0, 0.135, 0, 0, 0, 0, false);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => lada(0.016, 0.24, 0.016, svart, g, a * 0.07, 0.135, b * 0.07));
      nat(new THREE.ConeGeometry(0.13, 0.08, 4), svart, g, 0, 0.29, 0, 0, Math.PI / 4);
      nat(new THREE.TorusGeometry(0.03, 0.006, 4, 10), svart, g, 0, 0.35, 0);
      if (sno) { const s = nat(new THREE.ConeGeometry(0.12, 0.05, 4), snoMat(), g, 0, 0.33, 0, 0, Math.PI / 4); s.scale.set(0.9, 1, 0.9); }
      return g;
    }
    function slangvinda() {
      const g = ny('slangvinda'), gra = mat('#3b3d3e', 0.6, 0.2), slang = mat('#3f7536', 0.6);
      lada(0.2, 0.26, 0.02, gra, g, 0, 0.55, 0.01);
      lada(0.04, 0.04, 0.14, gra, g, 0, 0.55, 0.08);
      [0.1, 0.27].forEach(z => cyl(0.19, 0.19, 0.015, 16, gra, g, 0, 0.55, z, Math.PI / 2));
      [0.14, 0.185, 0.23].forEach((z, i) => nat(new THREE.TorusGeometry(0.14 - i * 0.005, 0.03, 6, 18), slang, g, 0, 0.55, z));
      stang([0.12, 0.47, 0.2], [0.18, 0.03, 0.24], 0.018, slang, g, 6);
      stang([0.18, 0.03, 0.24], [0.5, 0.02, 0.27], 0.018, slang, g, 6);
      return g;
    }
    // origo 0,3 m från väggen: skaftet vilar mot väggen, bladets underkant står på marken
    function snoskyffel() {
      const g = ny('snöskyffel'), skaft = mat('#2a2b2c', 0.6, 0.2), blad = mat('#2f5a85', 0.55);
      rund(0.5, 0.025, 0.4, 0.01, blad, g, 0, 0.2, 0.25, 1.19);
      lada(0.5, 0.05, 0.03, mat('#9aa0a4', 0.4, 0.7), g, 0, 0.025, 0.33, 1.19);           // slitlist i underkant
      stang([0, 0.36, 0.19], [0, 1.22, -0.2], 0.017, skaft, g);
      stang([-0.075, 1.25, -0.22], [0.075, 1.25, -0.22], 0.014, skaft, g);
      rund(0.44, 0.05, 0.3, 0.02, snoMat(), g, 0, 0.27, 0.26, 1.19);                      // kramsnö kvar på bladet
      return g;
    }
    function pulka() {
      const g = ny('pulka'), rod = mat('#b83a2e', 0.45);
      rund(0.82, 0.1, 0.46, 0.04, rod, g, 0, 0.07, 0);
      rund(0.22, 0.1, 0.46, 0.04, rod, g, 0.47, 0.13, 0, 0, 0, 0.6);
      stang([0.55, 0.15, 0], [0.95, 0.02, 0.15], 0.008, mat('#d9d3c6', 0.9), g, 4, false);
      return g;
    }
    function snogubbe() {
      const g = ny('snögubbe'), sno = snoMat(), kol = mat('#1a1a1a', 0.9);
      [[0.36, 0.3], [0.27, 0.82], [0.19, 1.2]].forEach(([r, y]) => klot(r, sno, g, 0, y, 0, 2));
      nat(new THREE.ConeGeometry(0.035, 0.18, 8), mat('#d8742c', 0.7), g, 0, 1.2, 0.26, Math.PI / 2);
      [-0.07, 0.07].forEach(x => klot(0.022, kol, g, x, 1.26, 0.17, 0));
      [0.72, 0.84, 0.96].forEach((y, i) => klot(0.024, kol, g, 0, y, 0.26 - i * 0.015, 0));
      nat(new THREE.TorusGeometry(0.17, 0.04, 6, 16), mat('#a33a33', 0.85), g, 0, 1.04, 0, Math.PI / 2);
      lada(0.08, 0.2, 0.04, mat('#a33a33', 0.85), g, 0.1, 0.92, 0.16, 0.2, 0, 0.1);
      const brun = mat('#4a3a2c', 0.9);
      stang([0.24, 0.86, 0], [0.62, 1.12, 0.05], 0.015, brun, g, 4); stang([0.5, 1.04, 0.04], [0.6, 1.2, 0.02], 0.01, brun, g, 4);
      stang([-0.24, 0.86, 0], [-0.6, 1.02, -0.05], 0.015, brun, g, 4);
      cyl(0.12, 0.14, 0.18, 12, mat('#2e3134', 0.6, 0.3), g, 0, 1.43, 0, -0.12);   // en hink som hatt
      return g;
    }
    function yxkubbe(r, utanYxa = false) {   // utanYxa: Poly Havens yxa sätts i kubben i stället (husritare-ph.js)
      const g = ny('yxkubbe'), bark = mat('#5f4d3c', 0.95), ande = mat('#c7a77c', 0.9);
      nat(new THREE.CylinderGeometry(0.25, 0.27, 0.44, 10), [bark, ande, ande], g, 0, 0.22, 0);
      if (!utanYxa) {
        lada(0.16, 0.08, 0.025, mat('#3a3c3e', 0.4, 0.7), g, 0.02, 0.47, 0, 0, 0, -0.3);   // yxhuvudet i kubben
        stang([0.08, 0.5, 0], [0.48, 0.84, 0.05], 0.018, mat('#a98458', 0.7), g);
      }
      for (let i = 0; i < 4; i++) {   // kluvna vedträn på marken
        const a = r() * 6.28, d = 0.45 + r() * 0.25;
        lada(0.34, 0.08, 0.1, mat(i % 2 ? '#c7a77c' : '#8d7458', 0.9), g, Math.cos(a) * d, 0.04, Math.sin(a) * d, 0, r() * 3, 0);
      }
      return g;
    }
    function bank(sno) {
      const g = ny('bänk'), tra = mat('#7d6248', 0.85), ben = mat('#2c2d2e', 0.6, 0.3);
      [-0.1, 0.04].forEach(z => rund(1.4, 0.04, 0.13, 0.01, tra, g, 0, 0.45, z));
      [-0.55, 0.55].forEach(x => { lada(0.05, 0.45, 0.04, ben, g, x, 0.225, 0.08); lada(0.05, 0.82, 0.04, ben, g, x, 0.41, -0.17, -0.12); lada(0.05, 0.04, 0.34, ben, g, x, 0.42, -0.02); });
      [0.6, 0.76].forEach(y => rund(1.4, 0.1, 0.03, 0.01, tra, g, 0, y, -0.18 - (y - 0.45) * 0.12, -0.12));
      if (sno) rund(1.36, 0.05, 0.24, 0.02, snoMat(), g, 0, 0.49, -0.03);
      return g;
    }
    function hangmatta() {
      const g = ny('hängmatta'), tra = mat('#7d6248', 0.85), duk = mat('#ffffff', 0.95, 0, { side: THREE.DoubleSide, vertexColors: true });
      lada(2.6, 0.08, 0.1, tra, g, 0, 0.05, 0);
      [-1.25, 1.25].forEach(x => lada(0.1, 0.06, 0.8, tra, g, x, 0.03, 0));
      [-1, 1].forEach(s => { stang([s * 0.85, 0.08, 0], [s * 1.35, 0.7, 0], 0.045, tra, g); stang([s * 1.35, 0.7, 0], [s * 1.5, 1.2, 0], 0.045, tra, g); });
      // duken: randig bomullsväv längs hela längden (en färg per triangel, skarpa ränder)
      const pg = new THREE.PlaneGeometry(2.0, 0.8, 16, 9).rotateX(-Math.PI / 2), p = pg.attributes.position, tvars = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), q = x / 1.0, bag = 1 - q * q, zn = p.getZ(i) / 0.4;
        p.setY(i, 1.0 - 0.48 * bag - 0.06 * (1 - zn ** 2) * bag); p.setZ(i, p.getZ(i) * (0.25 + 0.75 * Math.sqrt(Math.max(0, bag))));
        tvars.push(zn, 0);                                                                    // läget tvärs över duken (−1..1) i uv
      }
      pg.computeVertexNormals();
      pg.setAttribute('uv', new THREE.Float32BufferAttribute(tvars, 2));
      const nd = pg.toNonIndexed(), u = nd.attributes.uv, col = [];
      const RAND = ['#d8ccb2', '#9c4a3c', '#d8ccb2', '#d8ccb2', '#3f5f6e', '#d8ccb2', '#c39a48', '#d8ccb2', '#9c4a3c'].map(h => new THREE.Color(h));
      for (let i = 0; i < u.count; i += 3) {
        const z = (u.getX(i) + u.getX(i + 1) + u.getX(i + 2)) / 3, c = RAND[Math.min(8, Math.max(0, Math.floor((z + 1) / 2 * 9)))];
        for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
      }
      nd.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); pg.dispose();
      nat(nd, duk, g);
      [-1, 1].forEach(s => stang([s * 1.0, 1.0, 0], [s * 1.48, 1.18, 0], 0.012, mat('#cfc6b4', 0.9), g, 4));
      rund(0.34, 0.09, 0.26, 0.04, mat('#8a9a83', 0.95), g, -0.74, 0.8, 0, 0, 0, -0.6);   // kudde: ligger i duken (förr stack den ut under)
      return g;
    }

    // Alla enkla nät med samma material (och skuggflagga) bakas till ett nät i gruppens rum:
    // ~150 små ritanrop blir 35–70. Instansade nät och nät med flera material står kvar som de är.
    const KARTOR = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'emissiveMap', 'aoMap', 'bumpMap', 'lightMap', 'envMap', 'displacementMap'];
    const enkel = m => m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.transparent && m.opacity === 1 && m.alphaTest === 0 && !m.flatShading && !m.wireframe
      && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile && KARTOR.every(t => !m[t]) && m.emissiveIntensity === 1;
    const hornMat = m => {
      const k = 'horn|' + m.roughness.toFixed(2) + '|' + m.metalness.toFixed(2) + '|' + m.emissive.getHexString() + '|' + m.side + '|' + m.envMapIntensity;
      return MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: m.roughness, metalness: m.metalness, emissive: m.emissive.clone(), side: m.side, envMapIntensity: m.envMapIntensity }));
    };
    function* slaIhop() {
      let _t = performance.now();
      const inv = new THREE.Matrix4().copy(grupp.matrixWorld).invert(), M = new THREE.Matrix4(), N3 = new THREE.Matrix3();
      const hinkar = new Map(), kvar = [];
      const _l = []; grupp.traverse(o => _l.push(o));
      for (const o of _l) {
        if (performance.now() - _t > 4) { yield; _t = performance.now(); }
        if (!o.isMesh) continue;
        M.multiplyMatrices(inv, o.matrixWorld);
        if (o.isInstancedMesh || Array.isArray(o.material)) { for (let a = o; a && a !== grupp; a = a.parent) if (a.userData.husFas) { o.userData.husFas = a.userData.husFas; break; } kvar.push([o, M.clone()]); continue; }
        // enkla material (bara färg, råhet, metall, glöd) delas efter råhet och metall: färgen bakas in som
        // hörnfärg, så att ~50 ritanrop blir ~10 (team-prestanda)
        const om = o.material, en = enkel(om), m = en ? hornMat(om) : om;
        let fas = null; for (let a = o; a && a !== grupp; a = a.parent) if (a.userData.husFas) { fas = a.userData.husFas; break; }
        const k = (en ? m.uuid : om.uuid) + (o.castShadow ? '+' : '-') + (fas || '');
        if (!hinkar.has(k)) hinkar.set(k, { m, kast: o.castShadow, fas, pos: [], nor: [], col: [] });
        const h = hinkar.get(k), g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, fc = en ? om.color : null;
        const P = g.attributes.position, Nn = g.attributes.normal, Cc = g.attributes.color, v = new THREE.Vector3();
        N3.getNormalMatrix(M);
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(M); h.pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(Nn, i).applyMatrix3(N3).normalize(); h.nor.push(v.x, v.y, v.z);
          if (h.m.vertexColors) {
            const cr = Cc && om.vertexColors ? Cc.getX(i) : 1, cg = Cc && om.vertexColors ? Cc.getY(i) : 1, cb = Cc && om.vertexColors ? Cc.getZ(i) : 1;
            if (fc) h.col.push(cr * fc.r, cg * fc.g, cb * fc.b); else h.col.push(cr, cg, cb);
          }
        }
        if (g !== o.geometry) g.dispose();
        if (o.userData.egen) o.geometry.dispose();
      }
      grupp.clear();
      hinkar.forEach(h => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(h.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(h.nor, 3));
        if (h.m.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(h.col, 3));
        g.computeBoundingSphere();
        const o = new THREE.Mesh(g, h.m); o.userData.egen = true; o.castShadow = h.kast; o.receiveShadow = true; if (h.fas) o.userData.husFas = h.fas; grupp.add(o);
      });
      kvar.forEach(([o, m]) => { m.decompose(o.position, o.quaternion, o.scale); grupp.add(o); });
    }

    return { grupp, mat, nat, lada, rund, cyl, stang, ny, cykel, grill, kruka, vattenkanna, stovlar, bank, slaIhop };
  }
  return skapaBebott;
})();

// =====================================================================================================================
// Limkoden: allt placeras kring radhusraden
// =====================================================================================================================
function frö(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function byggRadhusMiljo(THREE, { renderer = null, ute = null } = {}) {
  const grupp = new THREE.Group(); grupp.name = 'radhus-miljo';

  // ---- gemensamma uniformer (samma namn som i Bygg online) ----
  const VU = {
    uTid: { value: 0 }, uVind: { value: new THREE.Vector2(0.94, 0.33).multiplyScalar(0.8) },
    uSSS: { value: new THREE.Color(0.2, 0.24, 0.06) }, uNatt: { value: 0 }, uLampa: { value: 0 },
    uVagA: { value: new THREE.Vector4() }, uVagB: { value: new THREE.Vector4() },
  };
  const LJUS = { value: new THREE.Color(0.1, 0.1, 0.1) };          // extra omgivningsljus i växternas och folkets skuggare
  const LJUS_DAG = LJUS.value.clone(), LJUS_NATT = new THREE.Color(0.03, 0.04, 0.07);
  const ANISO = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const MSAA = (() => { try { const a = renderer.getContext().getContextAttributes(); return !!(a && a.antialias); } catch (e) { return false; } })();
  const VAG_GLSL = 'float iVagF( vec2 p, float r ) { return 0.0; }\n';   // (björkarnas glänta vid villans uppfart: finns inte här)

  // ---- nivåer och mått (ur ute om den finns, annars ur radhus-data) ----
  const nv = (ute && ute.nivaer) || {};
  const DACK = nv.dack ?? PLAN[0].golv, KAJ = nv.kaj ?? DACK - UTE.terrass.hojd, DT = nv.takterrass ?? PLAN[2].golv, VY = UTE.kaj.vattenYta;
  const W = ANTAL * B, ZK0 = UTE.kaj.z0, ZK1 = UTE.kaj.z1, ZDK = D + 2.2, ZG0 = UTE.gata.z0;
  const dorr = OPPNINGAR.gata.find(o => o.typ === 'd');
  const ENH = (ute && ute.enheter) || Array.from({ length: ANTAL }, (_, k) => ({ nr: k + 1, x0: k * B, x1: (k + 1) * B }));
  const entreX = k => (ENH[k].entre ? ENH[k].entre.x : k * B + dorr.u + dorr.b / 2);

  // ---- modulerna (kopiorna ovan) ----
  const FOLK = skapaFolk(THREE, { VU, LJUS });
  const VP = skapaVaxtPaket(THREE, { VU, LJUS, ANISO, renderer });
  const BL = skapaBlommor(THREE, { VU, LJUS, ANISO, MSAA });
  const FAB = skapaFab(THREE, { VU, LJUS, ANISO, MSAA, VAG_GLSL });
  const { ph: PH, phInit } = skapaPH(THREE); phInit({ VU, renderer });

  // ---- planteringarnas lägen (samma räkning som radhus-ute.js) ----
  const TB = 3.0, trappX = [1, 3, 5, 7].map(k => k * B).concat([W - 1.6]), lyktX = [0, 2, 4, 6, 8].map(k => k * B + (k === 0 ? 0.35 : 0)).concat([W - 0.35]);
  const fria = [], fria2 = [];
  {
    const h = [];
    trappX.forEach(x => h.push([x - TB / 2 - 0.25, x + TB / 2 + 0.25])); lyktX.forEach(x => h.push([x - 0.3, x + 0.3]));
    for (let k = 0; k <= ANTAL; k++) h.push([k * B - 0.1, k * B + 0.1]);
    h.sort((a, b) => a[0] - b[0]);
    let cur = 0.1; h.forEach(([a, b]) => { if (a - cur > 1.0) fria.push([cur + 0.05, a - 0.05]); cur = Math.max(cur, b); });
    if (W - 0.1 - cur > 1.0) fria.push([cur + 0.05, W - 0.15]);
    cur = -0.5; trappX.map(x => [x - TB / 2 - 0.35, x + TB / 2 + 0.35]).forEach(([a, b]) => { if (a - cur > 1.2) fria2.push([cur + 0.1, a - 0.1]); cur = b; });
    if (W + 0.5 - cur > 1.2) fria2.push([cur + 0.1, W + 0.4]);
  }

  // ======== 2. Poly Haven-rekvisita (CC0) ========
  function rekvisita() {
    const P = [];
    [1, 4, 7].forEach(k => P.push({ m: 'wooden_lantern_01', x: ENH[k].x0 + 4.75, y: DACK, z: ZDK - 0.22, ry: k }));        // lyktor vid däckets framkant
    [1, 5].forEach(k => P.push({ m: 'wooden_lantern_01', x: ENH[k].x0 + 2.2, y: DT + 0.76, z: (Z3B + D) / 2 + 0.1, ry: 1.1, s: 0.8 }));   // takterrassens långbord
    [2, 6].forEach(k => P.push({ m: 'watering_can_metal_01', x: ENH[k].x0 + 4.2, y: DACK, z: ZDK - 0.3, ry: 2.2 + k }));
    [].forEach(k => P.push({ m: 'rubber_boots', x: entreX(k) + 1.05, y: 0, z: -0.32, ry: Math.PI + 0.2 }));
    // (ingen flytväst på kajen: den låg kvar efter den borttagna figuren)
    // (inga parkbänkar på gavelgräsmattorna: de stod ensamma mitt på gräset)
    return PH.grupp(P, 'ph-radhus');
  }
  // på vattnet: bojar och sjömärken (guppar i skuggaren). Läget prövas mot kartans vattenmask med marginal:
  // en boj som hamnar på land eller närmare än 6 m från stranden flyttas utåt (+z) tills den ligger fritt.
  function* bojarG() {
    yield;
    const P = [
      { m: 'ocean_buoy', x: 19, y: VY - 0.32, z: 36, ry: 0.7, s: 0.7, golv: false, flyt: true },
      { m: 'ocean_buoy', x: 47, y: VY - 0.32, z: 31, ry: 2.1, s: 0.7, golv: false, flyt: true },
    ];
    const fritt = (x, z) => !PAAND.land || [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [4, 4], [-4, 4], [4, -4], [-4, -4]].every(([a, b]) => !PAAND.land(x + a, z + b));
    const ok = P.filter(p => { for (let k = 0; k < 40 && !fritt(p.x, p.z); k++) p.z += 3; return fritt(p.x, p.z); });
    STAT.bojar = ok.map(p => [p.m, Math.round(p.x), Math.round(p.z)]);
    const g = PH.grupp(ok, 'miljo-boj'); g.name = 'miljo-boj'; g.userData.miljo = 'bojar'; grupp.add(g);
  }

  // ======== fri golvyta: inget av radhus-utes eller miljöns egna föremål (planteringar, steg, skärmar, räcken, möbler,
  // rekvisita) får sticka upp inom ytan (lodräta strålar i ett 5 × 5-rutnät, från 2 m över golvet ner till 4 cm över det)
  const RAY = new THREE.Raycaster(), NED = new THREE.Vector3(0, -1, 0), O3 = new THREE.Vector3(), LAGT = [];
  let UTEM = null;
  const kandidater = (x0, x1, z0, z1, ylo, yhi, egna) => {
    if (!UTEM) { UTEM = []; if (ute && ute.grupp) { ute.grupp.updateMatrixWorld(true); ute.grupp.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && o.geometry) { const bb = new THREE.Box3().setFromObject(o); if (bb.max.x > -6 && bb.min.x < W + 6 && bb.max.z > -4 && bb.min.z < D + 8 && !bb.isEmpty()) UTEM.push([o, bb]); } }); } }
    const ut = UTEM.filter(([, bb]) => bb.max.x >= x0 && bb.min.x <= x1 && bb.max.z >= z0 && bb.min.z <= z1 && bb.max.y > ylo && bb.min.y < yhi).map(q => q[0]);
    for (const o of egna || []) { o.updateMatrixWorld(true); o.traverse(m => { if (m.isMesh && m.geometry) { const bb = new THREE.Box3().setFromObject(m); if (bb.max.x >= x0 && bb.min.x <= x1 && bb.max.z >= z0 && bb.min.z <= z1 && bb.max.y > ylo && bb.min.y < yhi) ut.push(m); } }); }
    return ut;
  };
  const fritt = (x0, x1, z0, z1, y, egna, hojd = 2.0) => {
    if (LAGT.some(q => q[0] < x1 && q[1] > x0 && q[2] < z1 && q[3] > z0)) return false;
    const K = kandidater(x0, x1, z0, z1, y + 0.04, y + hojd, egna); if (!K.length) return true;
    RAY.far = hojd - 0.04;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { O3.set(x0 + (x1 - x0) * i / 4, y + hojd, z0 + (z1 - z0) * j / 4); RAY.set(O3, NED); if (RAY.intersectObjects(K, false).length) return false; }
    return true;
  };
  // ett föremål (redan placerat): dess egen ruta + marginal på fri golvyta, annars tas det bort
  const passa = (o, y, m = 0.2, mz = m, egna) => {
    o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o);
    const r = [bb.min.x - m, bb.max.x + m, bb.min.z - mz, bb.max.z + mz];
    const par = o.parent; if (par) par.remove(o);   // (sig själv räknas inte)
    const fri = fritt(...r, y, egna); if (par) par.add(o);
    if (!fri) return false;
    LAGT.push([bb.min.x, bb.max.x, bb.min.z, bb.max.z]); return true;
  };
  // ======== 3. bebott: cyklar, grillar, dynor, dörrmattor, krukor (primitiver ur husritare-bebott.js) ========
  function* bebottG() {
    yield;
    const rot = new THREE.Group(); rot.name = 'bebott-rot';
    const BB = skapaBebott(THREE, rot, VU, FAB, BL, PH), g = BB.grupp, r = frö(77);
    yield;
    const stall = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };
    const MATTA = ['#5b4a3a', '#3d4a52', '#7a3e34', '#4c5a3e', '#6d6a62'], DYNA = ['#d9d2c3', '#8fa3a8', '#c7a46a', '#b8b7ae', '#9c6f5c', '#e3dccd', '#7b8f74', '#cdb9a0', '#a9b4bd'];
    for (let k = 0; k < ANTAL; k++) {
      const x0 = ENH[k].x0, cx = entreX(k);
      // dörrmatta på entrésteget (steget: cx ± 0,8, z −0,7 … 0, ovansida 0,15)
      { const mt = BB.rund(0.82, 0.016, 0.52, 0.006, BB.mat(MATTA[k % MATTA.length], 0.98), g, cx, DACK + 0.008, -0.36);
        if (mt && mt.isObject3D && !passa(mt, DACK, 0.03, 0.03, [g])) { g.remove(mt); STAT.bebottBort = (STAT.bebottBort || 0) + 1; } }
      yield;
      // varje föremål prövas på sina platser i tur och ordning (fri golvyta, 0,2 m till allt annat); får det inte plats tas det bort
      const prova = (o, y, platser, m, mz) => { for (const [x, z, ry] of platser) { stall(o, x, y, z, ry); if (passa(o, y, m, mz, [g])) return true; } g.remove(o); STAT.bebottBort = (STAT.bebottBort || 0) + 1; return false; };
      if ([0, 3, 5, 8].includes(k)) { prova(BB.cykel(), 0, [[cx - 1.75, -0.06, Math.PI], [cx + 1.75, -0.06, Math.PI]], 0.2, 0); yield; }   // cykel mot fasaden
      if ([1, 2, 4, 7].includes(k)) prova(BB.kruka(0.2, 0.46, '#55595b', 'klot', r), 0, [[cx + 1.12, -0.34, 0], [cx - 1.12, -0.34, 0]], 0.2, 0.2);
      if (k === 8) prova(BB.kruka(0.24, 0.5, '#4a4c4d', 'gras', r), 0, [[cx + 1.12, -0.34, 0], [cx - 1.12, -0.34, 0]], 0.2, 0.2);
      yield;
      if ([1, 4, 7].includes(k)) { const ry = r() * 6; prova(BB.grill(), DACK, [[x0 + 0.78, D + 1.95, ry], [x0 + 0.8, D + 0.7, ry], [x0 + 4.9, D + 0.7, ry], [x0 + 4.9, D + 1.95, ry]], 0.2, 0.2); yield; }
      // (inga dynor: terrassstolarna i radhus-ute har ingen sits där dynan skulle ligga – sitskollen tog bort alla 36)
      yield;
    }
    // färre material: råhet och metall i två steg, så att sammanslagningen blir få nät
    g.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && !o.material.transparent) { const m = o.material; m.roughness = m.roughness < 0.65 ? 0.5 : 0.92; m.metalness = m.metalness > 0.5 ? 0.7 : 0; } });
    rot.updateMatrixWorld(true);
    yield;
    yield* BB.slaIhop();
    rot.userData.miljo = 'bebott'; grupp.add(rot);
  }

  // ======== 4. markväxter (Poly Haven-gräs via husritare-vaxter.js) ========
  function markvaxter() {
    const r = frö(4848), P = [];
    const ton = () => { const d = r() < 0.05 ? 1 : 0, l = 0.86 + r() * 0.26, v = [l * (1 + d * 0.2), l * (1 - d * 0.02), l * (0.92 - d * 0.3)]; return v.map((q, i) => (0.95 + 0.2 * q) * [1.04, 1.1, 0.74][i]); };
    const tuva = (x, y, z, typ, s, sy, blom = 0.03) => P.push({ x, y: y - 0.03, z, s, sy, ry: r() * 6.283, lx: (r() - 0.5) * 0.16, lz: (r() - 0.5) * 0.16, typ, c: ton(), blom });
    const linje = (x0, z0, x1, z1, steg, y, ut, typer, s0 = 2.6) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / steg));
      for (let i = 0; i <= n; i++) { const t = (i + (r() - 0.5) * 0.6) / n, x = x0 + (x1 - x0) * t + (r() - 0.5) * ut, z = z0 + (z1 - z0) * t + (r() - 0.5) * ut;
        tuva(x, y, z, typer[(r() * typer.length) | 0], s0 + r() * 0.8, 0.55 + r() * 0.45); }
    };
    // längs gatans bortre kant (gräset z < ZG0 − 3), längs gavelgångarna och längs kajens stödkant vid gavlarna
    // (ingen rad längs gatans bortre kant: där går nu radens gata och trottoar)
    [[-2.35, -1], [W + 2.35, 1]].forEach(([x, s]) => {
      linje(x, ZG0 + 0.4, x, ZK0 - 0.6, 2.4, 0, 0.3, [1, 1, 4]);
      linje(x + s * 1.2, ZK0 - 0.45, x + s * 20, ZK0 - 0.45, 2.2, 0, 0.25, [1, 0, 4]);
    });
    // tuvor kring trädens fötter (radhus-ute: lövträd; här: björkarna)
    const trad = [[-9, -3], [-13, 3], [-9.5, 9.5], [-17, -4], [-14, 13], [-20, 8], [W + 9, -2], [W + 13, 5], [W + 9.5, 11], [W + 17, -5], [W + 15, 14], [W + 20, 8],
      [-4.6, 5.2], [-3.4, 11.6], [W + 4.4, 3.6], [W + 3.6, 11.8], [-14, -8]];
    trad.forEach(([x, z]) => { for (let i = 0; i < 1; i++) { const a = r() * 6.283, d = 0.35 + r() * 0.5; tuva(x + Math.cos(a) * d, 0, z + Math.sin(a) * d, r() < 0.5 ? 0 : 4, 2.4 + r(), 0.8 + r() * 0.5, 0.2); } });
    // glest över gavelgräsmattorna (några höga tuvor och svalört)
    for (let i = 0; i < 6; i++) {
      const v = r() < 0.5, x = v ? -2.8 - r() * 18 : W + 2.8 + r() * 18, z = ZG0 - 2 + r() * (ZK0 - ZG0 + 1);
      tuva(x, 0, z, r() < 0.7 ? 1 : 0, 2.6 + r(), 0.6 + r() * 0.4, 0.25);
    }
    if (KB.klass && KB.PL) for (let i = P.length - 1; i >= 0; i--) { const [px, py] = KB.PL.karta(P[i].x, P[i].z); if (KB.klass.f(px, py) > -2.8) P.splice(i, 1); }   // aldrig på gata eller trottoar
    const g = VP.grupp(P); g.name = 'miljo-buske-markvaxter';
    let k = 0; g.traverse(q => { if (q.isMesh) q.name = 'miljo-buske-' + k++; });
    return g;
  }

  // ======== 5. blommor i planteringarna (husritare-blommor.js) ========
  function* blommornaG() {
    yield* BL.forberedG();
    const r = frö(919), P = [];
    const plantera = (lista, z, djup, y, arter) => lista.forEach(([a, b]) => {
      let x = a + 0.18, art = arter[(r() * arter.length) | 0], kvar = 2 + ((r() * 3) | 0);
      while (x < b - 0.12) {
        if (--kvar < 0) { art = arter[(r() * arter.length) | 0]; kvar = 2 + ((r() * 3) | 0); }   // drivor om 2–4 av samma art
        const s = 0.85 + r() * 0.3;
        P.push({ art, x: x + (r() - 0.5) * 0.06, y, z: z + (r() - 0.5) * djup, s, ry: r() * 6.283, f: art === 'ros' ? [1.0, 0.62, 0.7] : art === 'pelargon' ? [1.0, 0.25, 0.3] : [0.97, 0.97, 0.97] });
        x += 0.26 + r() * 0.12;
      }
    });
    plantera(fria, (ZDK + ZK0) / 2, 0.3, DACK + 0.495, ['lavendel', 'kattmynta', 'gras', 'margerit', 'lavendel', 'salvia', 'ros']);
    plantera(fria2, ZK0 + 0.4, 0.34, KAJ + 0.415, ['lavendel', 'gras', 'salvia', 'kattmynta', 'prastkrage', 'lavendel']);
    yield;
    const o = BL.grupp(P, 'blommor-planteringar'); o.userData.miljo = 'blommor'; o.name = 'miljo-blomma-planteringar';
    o.traverse(q => { if (q.isMesh) q.name = 'miljo-blomma-' + (q.name || 'del'); }); grupp.add(o);
  }

  // ======== 6. stranden: skum längs kajkanten och vass vid kajens ändar (omskrivet ur husritare-sjo.js) ========
  const BRUS_GLSL = `
    float hs( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
    float vb( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
      return mix( mix( hs( i ), hs( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hs( i + vec2( 0.0, 1.0 ) ), hs( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`;
  // skummaterial: uv.y = 0 vid kanten … 1 utåt; kind 0 = kajkant, 1 = kölvatten (uv.x över bredden)
  function skumMat(kind) {
    return new THREE.ShaderMaterial({
      uniforms: { uTid: VU.uTid, uNatt: VU.uNatt },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTid; uniform float uNatt; varying vec2 vUv; varying vec3 vW; ${BRUS_GLSL}
        void main() {
          float a;
          ${kind === 0 ? `
          float d = vUv.y, sv = 0.5 + 0.5 * sin( uTid * 0.8 + vW.x * 0.33 ) * sin( uTid * 0.37 + vW.x * 0.11 + 1.3 );
          float n = vb( vec2( vW.x * 2.3 - uTid * 0.12, d * 5.0 + uTid * 0.35 ) ) * 0.6 + vb( vec2( vW.x * 7.5 + uTid * 0.3, d * 13.0 - uTid * 0.2 ) ) * 0.4;
          float band = 1.0 - smoothstep( 0.0, 0.25 + 0.55 * sv, d );
          a = band * smoothstep( 0.42, 0.78, n + 0.35 * band ) * 0.8 + smoothstep( 0.08, 0.0, d ) * 0.35 * ( 0.6 + 0.4 * n );`
          : `
          float x = abs( vUv.x - 0.5 ) * 2.0, l = vUv.y;
          float kil = smoothstep( 0.22, 0.0, abs( x - mix( 0.15, 1.0, sqrt( l ) ) ) );        // de två armarna (V)
          float mitt = smoothstep( 0.35, 0.0, x ) * ( 1.0 - smoothstep( 0.0, 0.7, l ) );          // propellerströmmen
          float n = vb( vec2( vW.x * 3.0, vW.z * 3.0 ) + uTid * 0.6 ) * 0.6 + vb( vec2( vW.x, vW.z ) * 9.0 - uTid ) * 0.4;
          a = max( kil * 0.75, mitt ) * smoothstep( 0.3, 0.7, n + 0.2 ) * ( 1.0 - l ) * smoothstep( 0.0, 0.03, l );`}
          gl_FragColor = vec4( vec3( 0.93, 0.95, 0.95 ) * ( 1.0 - 0.8 * uNatt ), clamp( a, 0.0, 1.0 ) );
          #include <colorspace_fragment>
        }`,
    });
  }
  function skum() {
    const L = W + 48, g = new THREE.PlaneGeometry(L, 1.1, 1, 1).rotateX(-Math.PI / 2);   // uv.y: 1 vid −z (kanten) → vänds nedan
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    g.translate(W / 2, VY + 0.006, ZK1 + 0.08 + 0.55);
    const m = new THREE.Mesh(g, skumMat(0)); m.name = 'skum-kajkant'; m.renderOrder = 3; m.matrixAutoUpdate = false;
    return m;
  }
  // vassen: strå (fyra led), hängande blad och vippa – formerna ur husritare-sjo.js, bakade till ett nät med vind
  function* vassG() {
    yield;
    const raw = P => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
    const STRA = (() => { const Y = [0, 0.3, 0.58, 0.82, 1], w = y => 0.5 * (1 - y * 0.75) * (y < 1 ? 1 : 0), b = y => 0.06 * y * y, P = [];
      for (let k = 0; k < 4; k++) { const y0 = Y[k], y1 = Y[k + 1], a0 = w(y0), a1 = w(y1); P.push(-a0, y0, b(y0), a0, y0, b(y0), a1, y1, b(y1)); if (a1 > 0) P.push(-a0, y0, b(y0), a1, y1, b(y1), -a1, y1, b(y1)); }
      return raw(P); })();
    const VBLAD = raw([0, 0, -0.5, 0, 0, 0.5, 0.5, 0.2, 0.32, 0, 0, -0.5, 0.5, 0.2, 0.32, 0.5, 0.2, -0.32, 0.5, 0.2, -0.32, 0.5, 0.2, 0.32, 1, 0.02, 0]);
    const VIPPA = raw([0, 0, 0, 0.5, 0.4, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, -0.5, 0.4, 0, 0, 0, 0, 0, 0.4, 0.5, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0.4, -0.5]);
    const pos = [], nor = [], col = [], vaj = [], M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), T = new THREE.Vector3();
    const Mx = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => M.compose(T.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
    const add = (geo, m, fc, fv) => {
      const p = geo.attributes.position, n = geo.attributes.normal; N3.getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i), ly = p.getY(i); v.set(lx, ly, p.getZ(i)).applyMatrix4(m); pos.push(v.x, v.y, v.z);
        v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(N3).normalize(); nor.push(v.x * 0.5, v.y * 0.5 + 0.6, v.z * 0.5);
        const c = typeof fc === 'function' ? fc(lx, ly) : fc; col.push(c[0], c[1], c[2]); vaj.push(fv(lx, ly));
      }
    };
    const lerp = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t), sk = (c, k) => c.map(q => q * k), mj = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const r = frö(5353);
    const bestand = (x, z, n, rad, el, rot, hmin, hmax) => {
      const cr = Math.cos(rot), sr = Math.sin(rot);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = Math.pow(r(), 0.65), u = Math.cos(a) * d * rad * el, w = Math.sin(a) * d * rad, px = x + u * cr - w * sr, pz = z + u * sr + w * cr, ry = r() * 6.283;
        if (pz < ZK1 + 0.35 || (PAAND.land && PAAND.land(px, pz))) continue;   // aldrig på land (kartans vattenmask)
        const h = (hmin + r() * (hmax - hmin)) * (1 - 0.45 * d * d), gammal = r() < 0.3;
        const c = gammal ? lerp([0.62, 0.55, 0.36], [0.74, 0.66, 0.46], r()) : lerp([0.3, 0.4, 0.14], [0.48, 0.54, 0.24], r());
        const lut = (r() - 0.5) * 0.28, lz = (r() - 0.5) * 0.2;
        const Ms = Mx(px, VY - 0.25, pz, 0.045, h + 0.25, h + 0.25, ry, lut, lz).clone();
        add(STRA, Ms, (lx, ly) => sk(lerp([0.3, 0.32, 0.18], c, mj(0, 0.25, ly)), 0.6 + 0.45 * ly), (lx, ly) => ly * ly * 0.11 * h);
        for (let k = 0, nb = gammal ? (r() < 0.5 ? 1 : 0) : 3 + (r() * 2.6 | 0); k < nb; k++) {
          const t = 0.3 + r() * 0.5, Lb = 0.34 + r() * 0.26, fp = T.set(0, t, 0.06 * t * t).applyMatrix4(Ms).clone();
          add(VBLAD, Mx(fp.x, fp.y, fp.z, Lb, Lb * (0.4 + r() * 0.5), 0.085, r() * 6.283, 0, -0.15 - r() * 0.35), lx => sk(c, 0.8 + 0.3 * lx), lx => (t * t * 0.11 + lx * 0.04) * h);
        }
        if (r() < (gammal ? 0.5 : 0.22)) {
          const vc = gammal ? [0.55, 0.48, 0.4] : lerp([0.33, 0.24, 0.22], [0.45, 0.36, 0.3], r()), vs = 0.16 + r() * 0.1, tp = T.set(0, 0.97, 0.056).applyMatrix4(Ms).clone();
          add(VIPPA, Mx(tp.x, tp.y - vs * 0.1, tp.z, vs * 0.17, vs * 1.15, vs * 0.17, ry, lut + 0.55, lz), (lx, ly) => sk(vc, 0.8 + 0.3 * ly), () => 0.11 * h);
        }
      }
    };
    // grunt vatten 2,5–6 m från planens strand (plan.py), utanför hamnen
    for (const b of [[-17, 25, 200, 3.0, 1.6, 0.2, 1.2, 2.1], [68, 25.5, 200, 3.0, 1.6, -0.3, 1.2, 2.1], [-47, 27, 240, 3.4, 1.7, 0.7, 1.3, 2.3], [-77, 12, 240, 3.4, 1.8, 0.4, 1.3, 2.3], [94, 39, 200, 3.2, 1.6, -0.6, 1.2, 2.2]]) { bestand(...b); yield; }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(vaj, 1));
    g.computeBoundingSphere();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind, miljoLjus: LJUS, uNatt: VU.uNatt });
      s.vertexShader = 'uniform float uTid;\nuniform vec2 uVind;\nattribute float aV;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float fas = position.x * 0.4 + position.z * 0.3, by = 0.55 + 0.45 * sin( uTid * 0.31 + fas ) * sin( uTid * 0.17 + fas * 0.6 + 1.3 );
          transformed.xz += ( uVind * ( 0.8 * by + 0.25 * sin( uTid * 1.9 + fas * 3.0 ) ) + 0.2 * vec2( sin( uTid * 2.7 + fas * 4.0 ), cos( uTid * 2.3 + fas * 5.0 ) ) ) * aV; }`);
      s.fragmentShader = 'uniform vec3 miljoLjus;\nuniform float uNatt;\n' + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.26, 0.3, 0.42 ) ), uNatt * 0.8 );')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse += diffuseColor.rgb * miljoLjus;');
    };
    m.customProgramCacheKey = () => 'radhus-vass';
    const o = new THREE.Mesh(g, m); o.name = 'miljo-vass'; o.receiveShadow = true; o.matrixAutoUpdate = false;
    o.userData.miljo = 'vass'; grupp.add(o);
  }

  // ======== 7. båtar: segelbåt långt ute, motorbåt med kölvatten, förtöjd eka (Fab, CC BY) ========
  const BATAR = [];
  // bakar delar med hörnfärg till ett nät
  function bakat(delar, namn, opt = {}) {
    const ut = delar.map(([geo, m, c]) => { const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m); ['uv', 'uv1'].forEach(a => g.deleteAttribute(a)); g.computeVertexNormals();
      const n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const p = g.attributes.position; const cc = typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i)) : c; C.set(cc, i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; });
    const pos = [], nor = [], col = []; ut.forEach(g => { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
    const o = new THREE.Mesh(g, luft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, side: THREE.DoubleSide, ...opt }), 'del')); o.name = namn; o.castShadow = true; o.receiveShadow = true;
    return o;
  }
  const Mt = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  // skrovet ur husritare-sjo.js: halvklot, smalare mot fören (+z)
  const skrovGeo = () => { const g = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const zz = p.getZ(i); p.setX(i, p.getX(i) * (1 - Math.max(0, zz) * 0.55)); } return g; };
  const segelGeo = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); return g; };
  function segelbat(forlaga = false) {
    const S = skrovGeo(), L = new THREE.BoxGeometry(1, 1, 1), C = new THREE.CylinderGeometry(1, 1, 1, 7).translate(0, 0.5, 0);
    const o = bakat([
      [S, Mt(0, 0.35, 0, 1.1, 0.7, 3.4), (x, y) => (y > 0.1 ? [0.92, 0.92, 0.9] : [0.15, 0.2, 0.32])],
      [L, Mt(0, 0.42, -0.6, 1.6, 0.12, 4.4), [0.62, 0.5, 0.36]],
      [L, Mt(0, 0.6, -0.4, 1.0, 0.35, 1.4), [0.9, 0.9, 0.88]],
      [C, Mt(0, 0.4, 0.4, 0.06, 9, 0.06), [0.85, 0.85, 0.85]],
      [segelGeo([0.15, 1.1, 0.35], [0.15, 9.2, 0.35], [0.5, 1.2, -3.2]), new THREE.Matrix4(), [0.95, 0.94, 0.9]],
      [segelGeo([0.05, 1.0, 0.5], [0.05, 8.2, 0.45], [0.4, 0.9, 3.1]), new THREE.Matrix4(), [0.93, 0.93, 0.9]],
    ], 'segelbat');
    if (forlaga) return o;
    const b = new THREE.Group(); b.add(o); b.name = 'segelbat'; b.rotation.order = 'YXZ';
    // en stor, långsam ellips långt ute (för i färdriktningen)
    BATAR.push({ g: b, rorelse: t => { const a = t * 0.02, cx = -200, cz = 265, rx = 75, rz = 55; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz, -Math.sin(a) * rx, Math.cos(a) * rz]; }, gung: 0.025, lut: 0.12 });
    return b;
  }
  function motorbat() {
    const S = skrovGeo(), L = new THREE.BoxGeometry(1, 1, 1);
    const o = bakat([
      [S, Mt(0, 0.38, 0, 1.0, 0.55, 2.7), (x, y) => (y > 0.18 ? [0.94, 0.94, 0.93] : y > 0.08 ? [0.12, 0.2, 0.34] : [0.3, 0.3, 0.32])],
      [L, Mt(0, 0.4, -0.2, 1.5, 0.08, 3.6), [0.7, 0.58, 0.44]],                 // däck (teak)
      [L, Mt(0, 0.68, 0.45, 0.7, 0.5, 0.6), [0.92, 0.92, 0.9]],                // styrpulpet
      [L, Mt(0, 1.02, 0.66, 0.72, 0.22, 0.03, 0, -0.5), [0.35, 0.45, 0.5]],     // vindruta
      [L, Mt(0, 0.62, -1.0, 1.2, 0.36, 0.5), [0.42, 0.44, 0.47]],             // soffa i aktern
      [L, Mt(0, 0.55, -1.75, 0.34, 0.55, 0.36), [0.18, 0.18, 0.2]],           // utombordaren
    ], 'motorbat', { roughness: 0.35 });
    const b = new THREE.Group(); b.add(o); b.name = 'motorbat'; b.rotation.order = 'YXZ';
    const k = new THREE.Mesh(new THREE.PlaneGeometry(7, 16).rotateX(-Math.PI / 2).translate(0, 0, -8), skumMat(1));   // kölvattnet bakom aktern
    k.position.set(0, 0.065, -1.1); k.renderOrder = 3; k.name = 'kolvatten'; b.add(k);   // (uv.y: 0 vid aktern … 1 längst bak)
    // en sluten slinga: förbi raden (mellan kajen och marinans bryggor, z ≈ 40) och ut på den öppna fjärden väster om marinan;
    // punkterna är lagda efter kartans vattenmask och bryggor (marinans västligaste brygga står vid x ≈ −45, z 65–185)
    const kurva = new THREE.CatmullRomCurve3([[34, 40], [-20, 43], [-90, 47], [-170, 66], [-255, 140], [-290, 255], [-205, 300], [-140, 205], [-112, 112], [-66, 54], [0, 39]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    const LK = kurva.getLength(), v = 5.0, P0 = new THREE.Vector3(), T0 = new THREE.Vector3();
    BATAR.push({ g: b, kol: k, rorelse: t => { const u = ((t * v) % LK) / LK; kurva.getPointAt(u, P0); kurva.getTangentAt(u, T0); return [P0.x, P0.z, T0.x, T0.z]; }, gung: 0.04, lut: 0.04, stampa: 0.06 });
    return b;
  }

  // ======== 8. folk (husritare-folk.js) ========
  function folket() {
    const P = [
    ];
    // ingen figur i något: kroppen (±0,25 m) + 0,2 m fritt mot utes möbler, steg, planteringar och räcken och miljöns rekvisita;
    // annars prövas närliggande platser på samma golv (golvet måste finnas där), annars tas figuren bort
    const golv = (x, z, y) => { const K = kandidater(x - 0.01, x + 0.01, z - 0.01, z + 0.01, y - 0.1, y + 0.3, [grupp]); RAY.far = 0.4; O3.set(x, y + 0.3, z); RAY.set(O3, NED); const h = RAY.intersectObjects(K, false)[0]; return !!h && Math.abs(h.point.y - y) < 0.07; };
    const OFF = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [1.2, 0.5], [-1.2, 0.5], [1.2, -0.5], [-1.2, -0.5]];
    const ok = [];
    for (const f of P) {
      const [x, y, z] = f.p, yg = y - 0.01, b = 0.45;
      const hit = OFF.find(([dx, dz]) => (dx === 0 && dz === 0 || golv(x + dx, z + dz, yg)) && fritt(x + dx - b, x + dx + b, z + dz - b, z + dz + b, yg, [grupp], 1.9));
      if (!hit) { STAT.folkBort = (STAT.folkBort || 0) + 1; continue; }
      LAGT.push([x + hit[0] - 0.25, x + hit[0] + 0.25, z + hit[1] - 0.25, z + hit[1] + 0.25]);
      ok.push({ ...f, p: [x + hit[0], y, z + hit[1]] });
    }
    STAT.folk = ok.map(f => f.p.map(v => +v.toFixed(2)));
    return ok.length ? FOLK.grupp(ok, () => 0) : null;   // (inga figurer alls nu: användarens önskan)
  }

  // ======== 0. bakgrunden: 3D-kartans egna data och stil (karta-stil.js) runt raden ========
  // Läser kartans filer (foto/karta-modell.json, karta-bas.jpg, karta-vatten.png och originalillustrationen för
  // kvarterens tak) och lägger dem runt raden med kartans placering av raden (modell.radhus, annars window.__radhusPlats).
  // Hus, kvarter, hallar och trädfärger byggs av karta-stil.js – samma funktioner som 3D-kartan, så visaren och kartan
  // är lika till form, färg och takform. Nära raden förfinas det som syns från kajen och drönaren:
  //   – de ~20 närmaste husen: putsfasad (radhus-material) tonad till husets kartfärg, riktiga fönster och dörrar med
  //     smyg, karm och bleck, sockel, takfot, hängrännor och stuprör (längre bort kartans instansade hus);
  //   – marken: gräsfoto, mörk asfalt med marksten och kantsten där kartan har väg (bara nära; längre bort kartans bild);
  //   – träden: grenade träd med lövkort i kartans kronfärg nära, kartans kronor längre bort och kort långt bort;
  //   – stranden: marken klipps efter vattenmasken och en stenkant går ner i vattnet (miljo-markkant).
  // Allt byggs stegvis i ledig tid (byggkön nedan), närmast först.
  const KARTA = new URL('./foto/', import.meta.url).href;
  const MARK_Y = KAJ - 0.05;                     // kartans mark: strax under kajen (radhus-ute täcker allt närmast)
  const iUte = (x, z, m = 0) => x > -26 - m && x < W + 26 + m && z > ZG0 - 24 - m && z < ZK1 + 2 + m;   // radhus-utes egen mark
  const MITT = [W / 2, D / 2], avst = (x, z) => Math.hypot(x - MITT[0], z - MITT[1]);
  const PAAND = { land: null };                  // landtest i radens meter när kartan har laddats
  const framfor = (x, z) => x > -30 && x < W + 30 && z > ZK1 - 1.5 && z < ZK1 + 80;   // vattnet framför raden: aldrig mark här
  const NARA_HUS = 30, NARA_TRAD = 64;
  // luftperspektiv: allt i bakgrunden tonar mot horisontens himmel med avståndet från kameran (kedjas efter materialets egen skuggarändring)
  const LUFT = { value: new THREE.Vector4(0.62, 0.74, 0.86, 1) }, LUFT_DAG = LUFT.value.clone(), LUFT_NATT = new THREE.Vector4(0.012, 0.02, 0.04, 1);
  function luft(m, namn, fore = null) {
    const f0 = m.onBeforeCompile, egen = f0 !== THREE.Material.prototype.onBeforeCompile, k0 = egen ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = (s, r) => {
      if (egen) f0.call(m, s, r);
      if (fore) fore(s);
      s.uniforms.uLuft = LUFT;
      s.fragmentShader = 'uniform vec4 uLuft;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', `{
          float dL = length( vViewPosition );
          gl_FragColor.rgb = mix( gl_FragColor.rgb, uLuft.rgb, clamp( 1.0 - exp( -max( dL - 320.0, 0.0 ) / 2600.0 ), 0.0, 0.38 ) * uLuft.a );
        }
        #include <tonemapping_fragment>`);
    };
    const nyckel = 'radhus-luft' + (fore ? '-' + namn : '') + k0;   // samma program för alla utan egen fore-patch
    m.customProgramCacheKey = () => nyckel;
    return m;
  }
  const slump = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };   // kartans slump
  const duk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

  // ---- kartans filer: hämtas direkt (nätet arbetar medan raden närmast byggs), bilderna avkodas utanför huvudtråden ----
  const laddaBild = src => new Promise((ok, fel) => { const i = new Image(); i.decoding = 'async'; i.onload = () => (i.decode ? i.decode().catch(() => 0) : Promise.resolve()).then(() => ok(i)); i.onerror = fel; i.src = src; });
  let DATA = null;
  const DATA_P = (() => {
    const ver = '?v=' + Math.floor(Date.now() / 3.6e6);   // kartans filer byts ut ibland: ny hämtning varje timme
    return Promise.all([fetch(KARTA + 'karta-modell.json' + ver).then(r => r.json()), laddaBild(KARTA + 'karta-bas.jpg' + ver), laddaBild(KARTA + 'karta-vatten.png' + ver), laddaBild(KARTA + 'Oversikt-illustration-20-08.jpg'), fetch(KARTA + 'karta-vagar.json' + ver).then(r => r.json()).catch(() => null)])
      .then(([modell, bas, vattenBild, ill, vagar]) => {
        // bitmappar (avkodade utanför huvudtråden) för läsningen i kartKlass och gräsprovet: drawImage blir kort
        const bm = b => (typeof createImageBitmap === 'function' ? createImageBitmap(b).catch(() => b) : Promise.resolve(b));
        // markens bild som texturbitmap, redan vänd (flipY i bitmappen): uppladdningen slipper vända och konvertera på huvudtråden
        const tbm = typeof createImageBitmap === 'function' ? createImageBitmap(bas, { imageOrientation: 'flipY' }).catch(() => null) : Promise.resolve(null);
        return Promise.all([bm(bas), bm(ill), tbm]).then(([basBM, illBM, basTexBM]) => (DATA = { modell, bas, vattenBild, ill, vagar, basBM, illBM, basTexBM }));
      })
      .catch(e => { console.warn('radhus-miljo: kartans data saknas', e); return null; });
  })();

  // kartans enheter -> radens meter
  function kartPlats(modell) {
    const RH = modell.radhus, m = modell.meterPerEnhet || modell.meterPerBp || (RH && RH.meterPerBp) || 1;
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
    const vrid = Math.atan2(-ex[1], ex[0]);   // kartans vridning (världen, runt y) -> radens: rot - vrid
    return { m, lok, karta, vrid };
  }

  // ---- hörnbuffertar: trianglar med normal, uv och färg, slås ihop till ett nät per material ----
  const buf = () => ({ p: [], n: [], u: [], c: [] });
  const tri3 = (B, a, b, c, n, ua, ub, uc, col) => { B.p.push(...a, ...b, ...c); B.n.push(...n, ...n, ...n); B.u.push(...ua, ...ub, ...uc); B.c.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b); };
  // natAv i bitar (generator: yield* natAvG(...) i stegen, så att stora nät inte blir en lång uppgift); natAv = allt på en gång
  // glasräcken: genomskinligt, samma program som kvarterens glas (inget nattsken)
  function rackGlas() { return KB.rackM || (KB.rackM = luft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.4, envMapIntensity: 1.2, transparent: true, opacity: 0.35, depthWrite: false, emissive: 0x000000, emissiveIntensity: 0 }), 'rack-glas')); }
  function natAv(...arg) { const it = natAvG(...arg); let r; while (!(r = it.next()).done); return r.value; }
  function* natAvG(B, mat, namn, skugga = true) {
    if (!B.p.length) return null;
    const g = new THREE.BufferGeometry(), stor = B.p.length > 600000;
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); if (stor) yield;
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); if (stor) yield;
    if (B.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
    if (B.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
    g.computeBoundingSphere(); if (stor) yield;
    // stora sammanslagna nät delas i rutor om 70 m (efter triangelns mitt), var och en med egen omslutande sfär:
    // då klipper kameran bort det som är utanför bilden (ett enda jättenät ritas alltid helt)
    // (bara stora nät: varje ruta kostar ett ritanrop, så små rutor samlas i en gemensam rest)
    if (g.boundingSphere.radius > 120 && B.p.length / 9 > 12000) {
      const R = 110, rut0 = new Map(), nt = B.p.length / 9;
      for (let t = 0, t0 = performance.now(); t < nt; t++) { if (!(t & 8191) && performance.now() - t0 > 12) { yield; t0 = performance.now(); } const q = t * 9, cx = (B.p[q] + B.p[q + 3] + B.p[q + 6]) / 3, cz = (B.p[q + 2] + B.p[q + 5] + B.p[q + 8]) / 3, k = Math.floor(cx / R) + ',' + Math.floor(cz / R); let L = rut0.get(k); if (!L) rut0.set(k, L = []); L.push(t); }
      const rut = new Map(), rest = [];
      for (const [k, L] of rut0) if (L.length < 2500) rest.push(...L); else rut.set(k, L);
      if (rest.length) rut.set('rest', rest);
      if (rut.size > 1) {
        const grp = new THREE.Group(); grp.name = namn; grp.matrixAutoUpdate = false; let i = 0;
        for (const L of rut.values()) {
          const P = new Float32Array(L.length * 9), N = new Float32Array(L.length * 9), U = B.u.length ? new Float32Array(L.length * 6) : null, C = B.c.length ? new Float32Array(L.length * 9) : null;
          L.forEach((t, j) => { for (let k = 0; k < 9; k++) { P[j * 9 + k] = B.p[t * 9 + k]; N[j * 9 + k] = B.n[t * 9 + k]; if (C) C[j * 9 + k] = B.c[t * 9 + k]; } if (U) for (let k = 0; k < 6; k++) U[j * 6 + k] = B.u[t * 6 + k]; });
          const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.BufferAttribute(P, 3)); gt.setAttribute('normal', new THREE.BufferAttribute(N, 3));
          if (U) gt.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (C) gt.setAttribute('color', new THREE.BufferAttribute(C, 3));
          gt.computeBoundingSphere();
          const o = new THREE.Mesh(gt, mat); o.name = namn + '-' + i++; o.matrixAutoUpdate = false; o.receiveShadow = true; o.castShadow = skugga; grp.add(o);
          yield;
        }
        g.dispose(); return grp;
      }
    }
    const o = new THREE.Mesh(g, mat); o.name = namn; o.matrixAutoUpdate = false; o.receiveShadow = true; o.castShadow = skugga;
    return o;
  }

  const KB = { g: null };   // kartans byggdelar (fylls stegvis av stegen nedan)
  grupp.userData.kb = KB;   // för felsökning

  // ---- steg: markslaget. Gatorna och de breda ytorna (parkering, kaj) kommer ur kartans vägnät (foto/karta-vagar.json,
  // byggt av verktyg/miljo/vagar.py ur kartbilden: mittlinjer med körbanans bredd, rensat till ett sammanhängande nät,
  // och ytornas mjukade konturer). Här blir de ett exakt avståndsfält s (meter, + på asfalten): gatorna har
  // trottoar 2,5 m utanför kantstenen, ytorna en 1 m kantremsa och minst ~3 m gräs mot gatan; allt slutar 4 m före
  // strandlinjen. Sand ur kartbilden. Resultatet: KB.klass.tex (R gräs, G s kodat 128 + 40·s, A sand) och
  // KB.klass.f(px, py) = s för kantstenen.
  const TROTT = 2.5;
  function* kartKlass() {
    if (!KB.PL) return;
    const { modell, PL } = KB, w = Math.round(modell.b), h = Math.round(modell.h), N = w * h, MP = PL.m;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    yield;
    // bilden ritas och läses i band (ett per steg: ingen enskild bit över ~50 ms)
    const px = new Uint8ClampedArray(N * 4), BAND0 = Math.ceil(h / 14);
    for (let j0 = 0; j0 < h; j0 += BAND0) { const hh = Math.min(BAND0, h - j0); const SB = DATA.basBM || DATA.bas; x.drawImage(SB, 0, j0 * SB.height / h, SB.width, hh * SB.height / h, 0, j0, w, hh); px.set(x.getImageData(0, j0, w, hh).data, j0 * w * 4); yield; }
    // sand ur bilden (kartKlass gamla regel: inte gräs, inte grått)
    const sand = new Uint8Array(N);
    for (let k = 0, q = 0; k < N; k++, q += 4) {
      const r = px[q], g = px[q + 1], b = px[q + 2], l = 0.3 * r + 0.59 * g + 0.11 * b, sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (g > r + 5 && g >= b + 2 && l < 200) continue; if (sat < 26 && l >= 60 && l <= 212) continue;
      if (r > b + 20 && r >= g && l > 120) sand[k] = 1;
    }
    yield;
    const V = DATA.vagar || { vagar: [], ytor: [] };
    // radens egen körbana (radhus-ute, z −9 … −6,2) räknas som asfalt: ingen kantsten mellan den och radens gata
    const ra = PL.karta(-2, -8.3), rb = PL.karta(W + 2, -8.3);
    const vagar = V.vagar.filter(v => !v.gang), gangar = V.vagar.filter(v => v.gang);   // gang: promenader (smala, plattlagda, ingen kantsten)   // (radens gata ligger nu själv rätt: ingen extra virtuell körbana som breddade den)
    for (let k = 0; k + 1 < (V.vand || []).length; k += 2) vagar.push({ b: 14, p: [V.vand[k], V.vand[k + 1], V.vand[k] + 0.01, V.vand[k + 1]], vand: 1 });   // vändplaner, 7 m radie
    // C: meter utanför närmaste körbana (− på den); E: meter till närmaste ytkant
    const C = new Float32Array(N).fill(1e3), E = new Float32Array(N).fill(1e3), BAND = 10;
    let t0 = performance.now();
    const seg = function* (ax, ay, bx, by, pad, ut, hw) {
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad)), i1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + pad));
      const j0 = Math.max(0, Math.floor(Math.min(ay, by) - pad)), j1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + pad));
      const dx = bx - ax, dy = by - ay, LL = dx * dx + dy * dy || 1e-9;
      for (let j = j0; j <= j1; j++) {
        const py = j + 0.5;
        for (let i = i0; i <= i1; i++) {
          const qx = i + 0.5 - ax, qy = py - ay, t = Math.max(0, Math.min(1, (qx * dx + qy * dy) / LL)), ex = qx - t * dx, ey = qy - t * dy;
          const d = Math.sqrt(ex * ex + ey * ey) * MP - hw, k = j * w + i; if (d < ut[k]) ut[k] = d;
        }
      }
      if (performance.now() - t0 > 6) { yield; t0 = performance.now(); }
    };
    // varje gata för sig (exakt avstånd längs den), sedan mjuk förening med de andra: hörnen i korsningarna rundas
    // med ~5 m radie (kantstenen svänger in i tvärgatan som på riktigt)
    const R1 = new Float32Array(N).fill(1e3), KR = 5;
    for (const v of vagar) {
      const p = v.p, hw = v.b / 2, pad = (hw + BAND) / MP;
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (let k = 0; k < p.length; k += 2) { bx0 = Math.min(bx0, p[k]); bx1 = Math.max(bx1, p[k]); by0 = Math.min(by0, p[k + 1]); by1 = Math.max(by1, p[k + 1]); }
      for (let k = 0; k + 3 < p.length; k += 2) yield* seg(p[k], p[k + 1], p[k + 2], p[k + 3], pad, R1, hw);
      const i0 = Math.max(0, Math.floor(bx0 - pad)), i1 = Math.min(w - 1, Math.ceil(bx1 + pad)), j0 = Math.max(0, Math.floor(by0 - pad)), j1 = Math.min(h - 1, Math.ceil(by1 + pad));
      for (let j = j0; j <= j1; j++) for (let i = i0, k = j * w + i0; i <= i1; i++, k++) {
        const a = C[k], b2 = R1[k]; if (b2 >= 1e3) continue; R1[k] = 1e3;
        const hh = Math.max(KR - Math.abs(a - b2), 0) / KR; C[k] = Math.min(a, b2) - hh * hh * KR * 0.25;
      }
      if (performance.now() - t0 > 6) { yield; t0 = performance.now(); }
    }
    // ytorna: inuti (jämnt-udda) ur en ritad mask, kantavståndet exakt
    // ytor som inte når en gata (närmaste punkt mer än 8 m från körbanan) tas bort: ingen asfaltsö mitt på gräset;
    // de övriga ansluter till gatan (kantstenen följer ytan och gatan tillsammans)
    const Cv = (px2, py2) => C[Math.max(0, Math.min(h - 1, Math.round(py2))) * w + Math.max(0, Math.min(w - 1, Math.round(px2)))];
    const YT = V.ytor.filter(r => { let m = 1e9; const n = r.length; for (let k = 0; k < n; k += 2) for (let u = 0; u < 1; u += 0.25) m = Math.min(m, Cv(r[k] + (r[(k + 2) % n] - r[k]) * u, r[k + 1] + (r[(k + 3) % n] - r[k + 1]) * u)); return m < 8; });
    STAT.ytorBort = V.ytor.length - YT.length;
    x.clearRect(0, 0, w, h); x.fillStyle = '#fff'; x.beginPath();
    for (const r of YT) { for (let k = 0; k < r.length; k += 2) x[k ? 'lineTo' : 'moveTo'](r[k], r[k + 1]); x.closePath(); }
    x.fill('evenodd');
    const inn = x.getImageData(0, 0, w, h).data;
    yield;
    for (const r of YT) { const n = r.length; for (let k = 0; k < n; k += 2) yield* seg(r[k], r[k + 1], r[(k + 2) % n], r[(k + 3) % n], (TROTT + 4) / MP, E, 0); }
    // ihop: s = max(gata, yta), ytan hålls ~6 m från körbanan (trottoar + gräsremsa), allt 4 m från stranden
    // promenaderna: avstånd utanför gångbanans kant (− på den)
    const Gd = new Float32Array(N).fill(1e3);
    for (const v of gangar) { const p = v.p, hw = v.b / 2; for (let k = 0; k + 3 < p.length; k += 2) yield* seg(p[k], p[k + 1], p[k + 2], p[k + 3], (hw + 4) / MP, Gd, hw); }
    const S = new Float32Array(N);
    const RB = (() => { const q = [[-31, -9.5], [W + 24, -9.5], [-31, -3], [W + 24, -3]].map(([x2, z2]) => PL.karta(x2, z2)); return [Math.min(...q.map(v => v[0])) - 1, Math.max(...q.map(v => v[0])) + 1, Math.min(...q.map(v => v[1])) - 1, Math.max(...q.map(v => v[1])) + 1]; })();
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const k = j * w + i, ytaIn = inn[k * 4 + 3] > 127;
        let sp = ytaIn ? Math.min(E[k], 8) : -E[k] * 2.5;
        let s = Math.max(-C[k], sp);
        if (s > -TROTT - 1.5) s = Math.min(s, KB.strand(i + 0.5, j + 0.5) - 4.0);
        // trottoar vid stranden (mindre än 5 m kvar till vattnet): gräs i stället, så att det blir asfalt, kantsten, gräs, sand, vatten
        if (s < 0 && s > -TROTT && KB.strand(i + 0.5, j + 0.5) < 5) s = -TROTT - 0.1;
        // radens gata: kantstenen mot radhus-utes plattor ligger rakt i z = ZG0, parallellt med husen (kartans linje böljade)
        if (i >= RB[0] && i <= RB[1] && j >= RB[2] && j <= RB[3]) { const [lx, lz] = PL.lok(i + 0.5, j + 0.5); if (lx > -31 && lx < W + 24 && lz > -9.5 && lz < -3) { const zk = ZG0 - 0.15, sA = lz - zk > -2 && lz - zk < 3.2 ? zk - lz : lz < zk ? Math.max(s, zk - lz) : Math.min(s, zk - lz); const u = Math.min(1, (lx + 31) / 7), t = u * u * (3 - 2 * u); s += (sA - s) * t; } }   // (kantlinjen = radhus-utes kantstens framsida)   // (exakt nära kanten: annars drar kartans större s kurvan i sågtand)
        if (Gd[k] < 3 && s < -0.5) s = Math.max(s, Math.min(-0.5, -2.5 - Gd[k]));   // promenaden: plattor (−2,5 < s < 0), mjuk linjär kant
        S[k] = s;
      }
      if (performance.now() - t0 > 15) { yield; t0 = performance.now(); }
    }
    // husen står aldrig i gatan: under varje fotavtryck (+0,6 m) hålls fältet under −0,8 (kantstenen går runt hörnet)
    for (const e of modell.hus) {
      if (e[9] && e[9].bort) continue;
      { const [lx, lz] = PL.lok(e[0], e[1]); if (iUte(lx, lz, 4) || framfor(lx, lz)) continue; }   // (husen som raden ersätter)
      const [cx, cy, l, b, v] = e, a = v * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), hl = l / 2 + 0.6 / MP, hb = b / 2 + 0.6 / MP, rr = Math.hypot(hl, hb);
      for (let j = Math.max(0, Math.floor(cy - rr)); j <= Math.min(h - 1, Math.ceil(cy + rr)); j++) for (let i = Math.max(0, Math.floor(cx - rr)); i <= Math.min(w - 1, Math.ceil(cx + rr)); i++) {
        const qx = i + 0.5 - cx, qy = j + 0.5 - cy, pu = qx * ux + qy * uy, pv = -qx * uy + qy * ux;
        if (Math.abs(pu) < hl && Math.abs(pv) < hb) { const k = j * w + i; if (S[k] > -0.8) S[k] = -0.8; }
      }
    }
    for (const bl of modell.block || []) {   // kvarteren likaså (block 28 gick 0,5 m ut i gatan)
      if (bl.typ === 'mark') continue;
      const P = bl.p, n = P.length / 2, mg = 0.6 / MP; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let k = 0; k < P.length; k += 2) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); y0 = Math.min(y0, P[k + 1]); y1 = Math.max(y1, P[k + 1]); }
      { const [lx, lz] = PL.lok((x0 + x1) / 2, (y0 + y1) / 2); if (iUte(lx, lz, 4) || framfor(lx, lz)) continue; }
      for (let j = Math.max(0, Math.floor(y0 - mg)); j <= Math.min(h - 1, Math.ceil(y1 + mg)); j++) for (let i = Math.max(0, Math.floor(x0 - mg)); i <= Math.min(w - 1, Math.ceil(x1 + mg)); i++) {
        const qx = i + 0.5, qy = j + 0.5; let inne = false, d = 1e9;
        for (let a = 0, b = n - 1; a < n; b = a++) {
          const ax = P[2 * a], ay = P[2 * a + 1], bx = P[2 * b], by = P[2 * b + 1];
          if ((ay > qy) !== (by > qy) && qx < ax + (qy - ay) * (bx - ax) / (by - ay)) inne = !inne;
          const ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((qx - ax) * ex + (qy - ay) * ey) / (ex * ex + ey * ey || 1)));
          d = Math.min(d, Math.hypot(qx - ax - t * ex, qy - ay - t * ey));
        }
        if (inne || d < mg) { const k = j * w + i; if (S[k] > -0.8) S[k] = -0.8; }
      }
    }
    yield;
    // texturen: R gräs, G avståndsfältet, B strandavståndet ((m + 4)·16), A sand (3×3 mjukad)
    const data = new Uint8Array(N * 4);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const k = j * w + i; let ss = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) ss += sand[Math.min(h - 1, Math.max(0, j + dj)) * w + Math.min(w - 1, Math.max(0, i + di))];
        const q = k * 4, s = S[k];
        const nv = KB.strand(i + 0.5, j + 0.5), sv = 1 - Math.min(1, Math.max(0, (nv - 14) / 8));   // sand bara vid stranden (inga sandfläckar mitt i gräsmattorna)
        data[q] = Gd[k] < 1.5 ? Math.round(255 * Math.min(1, Math.max(0, (Gd[k] + 0.5) / 2))) : 255; data[q + 1] = Math.max(0, Math.min(255, Math.round(128 + s * 40))); data[q + 2] = Math.max(0, Math.min(255, Math.round((nv + 4) * 16))); data[q + 3] = ss / 9 * 255 * sv;
      }
      if (performance.now() - t0 > 15) { yield; t0 = performance.now(); }
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = ANISO; tex.needsUpdate = true;
    const f = (bx, by) => {   // s bilinjärt i bildpunkter
      const x2 = Math.max(0, Math.min(w - 1.001, bx - 0.5)), y2 = Math.max(0, Math.min(h - 1.001, by - 0.5)), i = x2 | 0, j = y2 | 0, fx = x2 - i, fy = y2 - j, k = j * w + i;
      return (S[k] * (1 - fx) + S[k + 1] * fx) * (1 - fy) + (S[k + w] * (1 - fx) + S[k + w + 1] * fx) * fy;
    };
    const gata = (bx, by) => f(bx, by) > -TROTT;
    KB.klass = { tex, f, gata, w, h, vagar: V.vagar.filter(v => !v.gang) };
    STAT.radProbe = [-5, -6, -7, -8, -8.5, -9, -10, -12, -14, -15, -16, -17.5].map(z => { const [px, py] = PL.karta(20, z); return [z, Math.round(f(px, py) * 10) / 10]; });
    STAT.vagnat = { vagar: V.vagar.length, ytor: V.ytor.length };
  }

  // ---- steg: förbered (urval, plats, vattenmask, stil, texturer) ----
  function* kartaForbered() {
    if (!DATA) yield DATA_P;
    if (!DATA) return;
    const { modell } = DATA;
    // kartans urval (karta3d.js): bara det som ryms innanför plattans runda kant
    {
      const RADIE = 0.085, S = 1.78 / modell.b, rad = RADIE / S;
      const inom = (px, py, marg) => { const hx = modell.b / 2 - rad, hy = modell.h / 2 - rad, qx = Math.abs(px - modell.b / 2) - hx, qy = Math.abs(py - modell.h / 2) - hy; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad < -marg; };
      modell.hus = modell.hus.filter(([cx, cy, w]) => inom(cx, cy, w * 0.6 + 8));
      modell.block = (modell.block || []).filter(bl => { for (let k = 0; k < bl.p.length; k += 2) if (!inom(bl.p[k], bl.p[k + 1], 8)) return false; return true; });
      modell.trad = modell.trad.filter(([px, py, rr]) => inom(px, py, rr * 0.8 + 2));
    }
    // husen som riktiga svenska hus (illustrationen har nästan bara platta, vita tak): villor (inte BRF, under 260 m²)
    // får sadeltak – vart fjärde valmat – med tegel- eller betongpannor och målad träpanel (faluröd, vit, ljusgul,
    // gråblå, ljusgrå, grågrön); flerbostadshus och stora hus behåller platta tak med takpapp, puts eller tegel.
    // (Bara här i visaren: 3D-kartan, karta3d.js, ritar illustrationens stil.)
    {
      const mpb = modell.meterPerBp || 0.767;
      const val = (r, L) => { let q = r * L.reduce((a, b2) => a + b2[1], 0); for (const [v, w2] of L) { q -= w2; if (q <= 0) return v; } return L[L.length - 1][0]; };
      const VAGG = [['#f4f2ec', 30], ['#ebe7de', 25], ['#e2ddd2', 18], ['#d9d4c8', 12], ['#cbc1b2', 8], ['#d3d5d2', 7]];   // projektets nordiskt moderna familj (inga röda stugor eller gula villor)
      const TAK = [['#c9cdd0', 35], ['#b5babd', 30], ['#dfe2e3', 20], ['#a3a8ab', 15]], TAK_FALU = TAK;   // ljust gråa, släta sadeltak (bild12)
      const STORA = [['#efece5', 35], ['#e3ded3', 25], ['#d8d2c6', 20], ['#f5f4f0', 12], ['#cbc1b2', 8]];
      modell.hus = modell.hus.map(e => {
        const st = (e[9] && typeof e[9] === 'object') ? e[9] : {}, m2 = e[2] * e[3] * mpb * mpb, h0 = e[0] * 0.731 + e[1] * 1.37;
        const villa = !e[5] && m2 < 260 && (st.vaningar || 1) <= 2, ny = e.slice(); while (ny.length < 9) ny.push(0);
        if (villa) {
          const vagg = val(slump(h0 + 1), VAGG);
          ny[9] = { ...st, taktyp: 'sadel', nockRiktning: st.taktyp === 'sadel' ? st.nockRiktning : null, vagg, tak: val(slump(h0 + 2), vagg === '#7b2a21' ? TAK_FALU : TAK), valm: false, villa: true };
        } else ny[9] = { ...st, taktyp: 'platt', vagg: val(slump(h0 + 4), STORA), tak: '#c4c8ca', villa: false };
        return ny;
      });
      // villorna får aldrig gå ihop: minst 4 m mellan husen (krymp båda lite i taget, annars bort med det minsta)
      {
        const G = 2 / mpb, H = modell.hus;   // (2 m: illustrationens täta husgrupper ska stå kvar)
        const horn = e => { const a = e[4] * Math.PI / 180, c = Math.cos(a), s2 = Math.sin(a), l = e[2] / 2, b = e[3] / 2; return [[-l, -b], [l, -b], [l, b], [-l, b]].map(([u, v]) => [e[0] + u * c - v * s2, e[1] + u * s2 + v * c]); };
        const sd = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
        const inne = (p, P) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
        const glapp = (e1, e2) => { const A = horn(e1), B2 = horn(e2); if (A.some(p => inne(p, B2)) || B2.some(p => inne(p, A))) return 0; let m = 1e9; for (const p of A) for (let k = 0; k < 4; k++) m = Math.min(m, sd(p, B2[k], B2[(k + 1) % 4])); for (const p of B2) for (let k = 0; k < 4; k++) m = Math.min(m, sd(p, A[k], A[(k + 1) % 4])); return m; };
        const bort = new Set();
        for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) {
          if (bort.has(i) || bort.has(j)) continue;
          const a = H[i], b = H[j]; if (!(a[9] && a[9].villa) && !(b[9] && b[9].villa)) continue;
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) > (Math.hypot(a[2], a[3]) + Math.hypot(b[2], b[3])) / 2 + G) continue;
          for (let k = 0; k < 6 && glapp(a, b) < G; k++) for (const e of [a, b]) if (e[9] && e[9].villa) { e[2] *= 0.92; e[3] *= 0.92; }
          if (glapp(a, b) < G) bort.add(a[2] * a[3] < b[2] * b[3] ? i : j);
        }
        modell.hus = H.filter((_, i) => !bort.has(i)); STAT.husIhop = bort.size;
      }
      // kvarter och hallar (illustrationens vitgrå lådor): flerbostadshus i puts och tegel, hallar i faluröd eller
      // mörkgrå plåt och tjärat trä, mörka tak (taket ritas inte längre med illustrationens vita pixlar)
      const KVARTER = [['#efece5', 30], ['#e5e1d8', 24], ['#dad5ca', 18], ['#f5f4f0', 14], ['#cbc1b2', 7], ['#d4d6d3', 7]];   // projektets vita/benvita/gråbeige familj med lite ljust trä
      const HALL = [['#e4e6e6', 45], ['#eceeed', 35], ['#dcdfe0', 20]];   // de stora industrihallarna: ljusgrå
      // hallarnas gårdsplan: grus framför den längsta sidan (portarna), byggs med hallen (kvarterDetalj)
      if (DATA.vagar) for (const bl of modell.block) {
        if (bl.typ !== 'hall' || !bl.p || bl.p.length < 6) continue;
        const P = []; for (let k = 0; k + 1 < bl.p.length; k += 2) P.push([bl.p[k], bl.p[k + 1]]);
        const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length;
        let bi = 0, bL = 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > bL) { bL = L; bi = k; } });
        const a = P[bi], b = P[(bi + 1) % P.length], tx = (b[0] - a[0]) / bL, ty = (b[1] - a[1]) / bL; let nx = -ty, ny = tx;
        if ((a[0] + b[0]) / 2 * nx + (a[1] + b[1]) / 2 * ny < cx * nx + cy * ny) { nx = -nx; ny = -ny; }
        // hallens portsida flyttas bakåt (hallen blir grundare, minst 15 m djup) tills gårdsplanen framför får plats:
        // 16 m grus från porten till trottoarens ytterkant (gatans halva bredd + 2,5 m). Bakom hallarna går gatorna tätt, så hela hallen kan inte flyttas.
        const VV = (DATA.vagar.vagar || []).filter(v => !v.gang);
        const klar = (x, y) => { let m = 1e9; for (const v of VV) { const p = v.p; for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy || 1e-9))); m = Math.min(m, Math.hypot(x - p[k] - t * dx, y - p[k + 1] - t * dy) * mpb - v.b / 2 - 2.5); } } return m; };
        const nMin = Math.min(...P.map(p => p[0] * nx + p[1] * ny)), nMax = Math.max(...P.map(p => p[0] * nx + p[1] * ny)), dj = nMax - nMin;
        let fram = 1e9;
        for (let u = 0; u <= 1.001; u += 0.125) fram = Math.min(fram, klar(a[0] + (b[0] - a[0]) * u + nx * 0.3 / mpb, a[1] + (b[1] - a[1]) * u + ny * 0.3 / mpb));
        const sh = Math.max(0, Math.min(16 - fram, dj * mpb - 15));
        if (sh > 0.5) { const tak = nMax - sh / mpb; for (let k = 0; k + 1 < bl.p.length; k += 2) { const pr = bl.p[k] * nx + bl.p[k + 1] * ny; if (pr > tak) { bl.p[k] -= nx * (pr - tak); bl.p[k + 1] -= ny * (pr - tak); } } }
        (STAT.hallFlytt = STAT.hallFlytt || []).push([Math.round(sh), Math.round(fram), Math.round(dj * mpb)]);
        { const s2 = sh > 0.5 ? sh / mpb : 0, G = 18 / mpb, A = [a[0] - nx * s2, a[1] - ny * s2], Bq = [b[0] - nx * s2, b[1] - ny * s2], u = [tx * 3 / mpb, ty * 3 / mpb];   // gårdsplanen (för träden: inga träd på gården)
          (KB.hallGardar = KB.hallGardar || []).push([A[0] - u[0], A[1] - u[1], Bq[0] + u[0], Bq[1] + u[1], Bq[0] + u[0] + nx * G, Bq[1] + u[1] + ny * G, A[0] - u[0] + nx * G, A[1] - u[1] + ny * G]); }
      }
      // kvarteren som riktiga lamellhus: minst 2 våningar (3 för de långa), aldrig låga utdragna lådor med en fönsterrad
      const vaningar = (bl, i) => { if (bl.typ === 'hall' || bl.typ === 'symbol' || bl.typ === 'mark') return bl.vaningar; const n0 = bl.vaningar != null ? bl.vaningar : Math.max(1, Math.round((bl.h || 1) * 1.6)); let L = 0; for (let k = 0; k + 3 < bl.p.length; k += 2) L = Math.max(L, Math.hypot(bl.p[k + 2] - bl.p[k], bl.p[k + 3] - bl.p[k + 1]) * mpb); return Math.max(n0, L > 30 ? 3 : 2 + (slump(i * 5.1 + 3) > 0.5 ? 1 : 0)); };
      modell.block = modell.block.map((bl, i) => bl.typ === 'mark' ? bl : { ...bl, vaningar: vaningar(bl, i), vagg: val(slump(i * 7.3 + 11), bl.typ === 'hall' ? HALL : KVARTER), tak: bl.typ === 'hall' ? ['#f2f4f5', '#e6e9ea', '#ffffff'][i % 3] : ['#d8dcde', '#c9cdd0', '#e6e8e9', '#bfc3c6', '#d2d4d5', '#b2b6b9'][Math.floor(slump(i * 3.7 + 2) * 6)]   /* (grustexturen mörkar: ljusa tak i bilden) */ });
    }
    const PL = kartPlats(modell);
    if (!PL) { console.warn('radhus-miljo: kartan saknar radens plats (modell.radhus / __radhusPlats)'); return; }
    yield;
    // vattenmasken (255 = vatten) täcker kartans b × h enheter
    const vb = DATA.vattenBild, c = document.createElement('canvas'); c.width = vb.width; c.height = vb.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(vb, 0, 0);
    const vm = { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
    yield;
    // strandens avståndsfält: meter till närmaste vatten (+, på land) eller land (−, i vattnet); fasningsavstånd 3–4 (chamfer)
    {
      const w = vm.w, h = vm.h, N = w * h, dl = new Float32Array(N), dw = new Float32Array(N), BIG = 1e6;
      for (let k = 0; k < N; k++) { const v = vm.d[k * 4] > 127; dl[k] = v ? 0 : BIG; dw[k] = v ? BIG : 0; }
      const pass = function* (fram) {
        const D1 = 3, D2 = 4;
        for (let jj = 0; jj < h; jj++) {
          const j = fram ? jj : h - 1 - jj;
          for (let ii = 0; ii < w; ii++) {
            const i = fram ? ii : w - 1 - ii, k = j * w + i, sj = fram ? -1 : 1, si = fram ? -1 : 1, jn = j + sj, inn = i + si;
            if (inn >= 0 && inn < w) { const q = k + si; if (dl[q] + D1 < dl[k]) dl[k] = dl[q] + D1; if (dw[q] + D1 < dw[k]) dw[k] = dw[q] + D1; }
            if (jn >= 0 && jn < h) {
              const q = k + sj * w; if (dl[q] + D1 < dl[k]) dl[k] = dl[q] + D1; if (dw[q] + D1 < dw[k]) dw[k] = dw[q] + D1;
              for (const d of [-1, 1]) { const i2 = i + d; if (i2 < 0 || i2 >= w) continue; const q2 = q + d; if (dl[q2] + D2 < dl[k]) dl[k] = dl[q2] + D2; if (dw[q2] + D2 < dw[k]) dw[k] = dw[q2] + D2; }
            }
          }
          if (!(jj % 30)) yield;
        }
      };
      yield* pass(true); yield* pass(false);
      const mpp = modell.b / (w - 1) * PL.m / 3;   // fasningsenheter -> meter
      KB.strand = (px, py) => {   // bilinjärt prov i bildpunkter
        const x2 = Math.max(0, Math.min(w - 1.001, px / modell.b * (w - 1))), y2 = Math.max(0, Math.min(h - 1.001, py / modell.h * (h - 1))), i = x2 | 0, j = y2 | 0, fx = x2 - i, fy = y2 - j;
        const v = k => (dl[k] > 0 ? dl[k] - 1.5 : -(dw[k] - 1.5));
        const k = j * w + i; return ((v(k) * (1 - fx) + v(k + 1) * fx) * (1 - fy) + (v(k + w) * (1 - fx) + v(k + w + 1) * fx) * fy) * mpp;
      };
    }
    yield;
    const vatten = (px, py) => { const i = Math.round(px / modell.b * (vm.w - 1)), j = Math.round(py / modell.h * (vm.h - 1)); if (i < 0 || j < 0 || i >= vm.w || j >= vm.h) return true; return vm.d[(j * vm.w + i) * 4] > 127; };
    PAAND.land = (x2, z) => { const [px, py] = PL.karta(x2, z); return !vatten(px, py); };
    Object.assign(KB, { modell, PL, vm, vatten, ram: { lok: PL.lok, m: PL.m, meter: PL.m / (modell.meterPerBp || PL.m), vrid: PL.vrid, y0: MARK_Y, b: modell.b, h: modell.h } });
    // kartans stil (karta-stil.js) med luftperspektiv
    KB.stil = skapaKartStil(THREE, { renderer, illustration: DATA.ill, prov: DATA.illBM });
    KB.stil.material.forEach((m, k) => luft(m, 'stil' + k));
    natt(NATT);
    yield;
    // texturer: kartans bild (marken), fotona för marken nära (delade med radhus-ute via radhus-material)
    const tx = (im, srgb) => { const t = new THREE.Texture(im); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; return t; };
    KB.basTex = DATA.basTexBM ? (() => { const t = tx(DATA.basTexBM, true); t.flipY = false; return t; })() : tx(DATA.bas, true);
    KB.foto = n => texMaterial(THREE, n, { renderer }).map;
    KB.g = new THREE.Group(); KB.g.name = 'bakgrund'; KB.g.userData.miljo = 'bakgrund'; grupp.add(KB.g);
    KB.lagg = o => { if (o) KB.g.add(o); return o; };
  }
  // texturer laddas upp till grafikkortet i egna bitar (en stor bild per bit) i stället för i första bildrutan där de syns
  function* uppladdning(lista) { for (const t of lista()) { if (t && renderer && renderer.initTexture) { renderer.initTexture(t); yield; } } }

  // ---- steg: marken – kartans bild på ett rutnät där det finns land, klippt efter vattenmasken ----
  function* kartMark() {
    if (!KB.PL) return;
    const { modell, PL, vatten } = KB;
    // radhus-utes gräsplatta (y 0, x −24 … W + 24, z gata − 22 … D + 4,1): marken möter den i samma höjd och ton
    const REKT = [-24, W + 24, UTE.gata.z0, D + 4.1];   // (från parkeringens kantsten: trottoaren framför den är miljöns)   // gatan och gavelgångarna; bakom gatan tar kartans mark vid
    const RG = [REKT[0] - 10, REKT[1] + 10, UTE.gata.z0 - 12, REKT[3]];   // markens plana del: hela radens gata med båda trottoarerna (ingen lutning tvärs över körbanan)
    const rektAvst = (x, z) => Math.hypot(Math.max(RG[0] - x, 0, x - RG[1]), Math.max(RG[2] - z, 0, z - RG[3]));
    KB.REKT = REKT;
    const kajZ = D + 4.3;
    KB.markY = (x, z, sd) => {
      if (sd === undefined) { const [px, py] = PL.karta(x, z); sd = KB.strand(px, py); }
      const t = Math.min(1, Math.max(0, (sd + 3) / 6));
      let y = VY - 0.6 + (MARK_Y - VY + 0.6) * t * t * (3 - 2 * t);
      if (sd > 2) {
        // mot radens mark: upp till ~0 vid gavlarna, men 0,12 under radens gata (strax under radhus-utes körbana, y −0,1)
        const dr = rektAvst(x, z), u = Math.min(1, Math.max(0, dr / 20)), ex = Math.max(-6 - x, x - W - 6, 0);
        const sz = Math.min(1, Math.max(0, (ZG0 + 6.5 - z) / 1.0)), sx = 1 - Math.min(1, ex / 8), tgt = -0.02 - 0.1 * sz * sx * sx * (3 - 2 * sx);
        y = Math.max(y, tgt + (MARK_Y - tgt) * u * u * (3 - 2 * u));
      }
      // land (enligt strandavståndet) ligger alltid strax över vattenytan: ingen mark under vattennivån där vattnet inte ritas
      if (sd > 0.5) y = Math.max(y, VY + 0.06 + Math.min(0.2, (sd - 0.5) * 0.05));
      // mot radhus-utes kaj (promenaden y KAJ från z D + 4,3): gavelgräset sluttar ner till strax under kajens yta de sista 6 m
      if (x > -30 && x < W + 30 && z > kajZ - 6.3) { const u = Math.min(1, (z - kajZ + 6.3) / 6.3), e = u * u * (3 - 2 * u); y = Math.min(y, y + (KAJ - 0.04 - y) * e); }
      // utanför kajens yttre kant (och runt dess ändar): marken djupt under vattnet, så att ingen grön kil sticker ut under kajen
      { const ex = Math.max(-24 - x, x - W - 24, 0); if (z > ZK1 - 0.3 && z < ZK1 + 7 && ex < 0.01 && sd < 0.5) y = Math.min(y, VY - 1.6 - 1.4 * Math.max(0, 1 - (z - ZK1) / 7)); }   // bara närmast kajen (vattnets djup längre ut orört)
      return y;
    };
    const steg = Math.max(2, Math.round(6 / PL.m)), NX = Math.floor(modell.b / steg) + 1, NY = Math.floor(modell.h / steg) + 1;
    const pos = new Float32Array(NX * NY * 3), uv = new Float32Array(NX * NY * 2), land = new Uint8Array(NX * NY), idx = [];
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const px = Math.min(i * steg, modell.b), py = Math.min(j * steg, modell.h), k = j * NX + i, [x, z] = PL.lok(px, py);
        const kant = i === 0 || j === 0 || i === NX - 1 || j === NY - 1;
        const sd = kant ? -9 : KB.strand(px, py);
        land[k] = sd > -3 ? 1 : 0;
        pos.set([x, KB.markY(x, z, sd), z], k * 3); uv.set([px / modell.b, 1 - py / modell.h], k * 2);
      }
      if (!(j % 24)) yield;
    }
    for (let j = 0; j < NY - 1; j++) {
      for (let i = 0; i < NX - 1; i++) {
        const a = j * NX + i, b2 = a + 1, c = a + NX, d = c + 1;
        // rutor med land i ett hörn eller hos en granne (vattenmasken klipper sedan exakt i skuggaren)
        if (!(land[a] | land[b2] | land[c] | land[d])) continue;
        if ([a, b2, c, d].every(q => framfor(pos[q * 3], pos[q * 3 + 2]))) continue;
        idx.push(a, c, b2, b2, c, d);
      }
      if (!(j % 24)) yield;
    }
    // markens höjd exakt som nätet ritar den (trianglarna a-c-b, b-c-d i rutnätet): kantsten, linjer och infarter
    // ligger på den ritade marken, inte på den mjuka funktionen (ingen svävande eller nedsjunken bit)
    KB.gridY = (x, z) => {
      const [px, py] = PL.karta(x, z), gx = Math.max(0, Math.min(NX - 1.001, px / steg)), gy = Math.max(0, Math.min(NY - 1.001, py / steg));
      const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, a = j * NX + i, Y = q => pos[q * 3 + 1];
      const ya = Y(a), yb = Y(a + 1), yc = Y(a + NX), yd = Y(a + NX + 1);
      return fx + fy <= 1 ? ya + fx * (yb - ya) + fy * (yc - ya) : yd + (1 - fx) * (yc - yd) + (1 - fy) * (yb - yd);
    };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (idx.length) { const a = idx[0], c = idx[1], b2 = idx[2]; const ux = pos[c * 3] - pos[a * 3], uz = pos[c * 3 + 2] - pos[a * 3 + 2], vx = pos[b2 * 3] - pos[a * 3], vz = pos[b2 * 3 + 2] - pos[a * 3 + 2]; if (uz * vx - ux * vz < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } }
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    // på land nästan uppåt: rutnätets små höjdsteg (centimeter) gav ljusa diagonala ränder och rutor i gräset i låg sol
    { const nr = geo.attributes.normal.array; for (let k = 0; k < nr.length; k += 3) { if (pos[k + 1] < VY + 0.02) continue; nr[k] *= 0.25; nr[k + 2] *= 0.25; const l = Math.hypot(nr[k], nr[k + 1], nr[k + 2]) || 1; nr[k] /= l; nr[k + 1] /= l; nr[k + 2] /= l; } }
    yield;
    // kartbildens uv per meter (avbildningen är affin): för kantstenarnas grannprov
    const u0 = PL.karta(0, 0), ux = PL.karta(1, 0), uz = PL.karta(0, 1), du = (p, q) => [(q[0] - p[0]) / modell.b, -(q[1] - p[1]) / modell.h];
    const UVA = new THREE.Vector4(...du(u0, ux), ...du(u0, uz));
    const mat = new THREE.MeshStandardMaterial({ map: KB.basTex, roughness: 0.95, metalness: 0, envMapIntensity: 0.35 });
    const gras = KB.foto('grasfoto'), sten = KB.foto('sten'), platt = KB.foto('marksten');
    luft(mat, 'kartmark', s => {
      Object.assign(s.uniforms, { tKlass: { value: KB.klass ? KB.klass.tex : null }, tGras: { value: gras }, tSten: { value: sten }, tPlatt: { value: platt }, uMitt: { value: new THREE.Vector2(MITT[0], MITT[1]) }, uUvA: { value: UVA }, uRekt: { value: new THREE.Vector4(...KB.REKT) } });
      s.vertexShader = 'varying vec3 vVarld;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vVarld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      // kartans kant: marken tonar in i diset de yttersta 7 % (ingen grå kil eller kant mot himlen)
      s.fragmentShader = s.fragmentShader.replace('#include <tonemapping_fragment>', `{ vec2 eu = min( vMapUv, 1.0 - vMapUv ); float ek = 1.0 - smoothstep( 0.0, 0.07, min( eu.x, eu.y ) ); gl_FragColor.rgb = mix( gl_FragColor.rgb, uLuft.rgb, ek ); }
        #include <tonemapping_fragment>`);
      s.fragmentShader = `uniform sampler2D tKlass, tGras, tSten, tPlatt; uniform vec2 uMitt; uniform vec4 uUvA; uniform vec4 uRekt; varying vec3 vVarld;
        float brus( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float a = fract( sin( dot( i, vec2( 127.1, 311.7 ) ) ) * 43758.5 ), b = fract( sin( dot( i + vec2( 1, 0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5 ), c = fract( sin( dot( i + vec2( 0, 1 ), vec2( 127.1, 311.7 ) ) ) * 43758.5 ), d = fract( sin( dot( i + 1.0, vec2( 127.1, 311.7 ) ) ) * 43758.5 ); return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ); }
        const vec3 LUM = vec3( 0.3, 0.59, 0.11 );
        float satF( vec3 c ) { return max( c.r, max( c.g, c.b ) ) - min( c.r, min( c.g, c.b ) ); }
        float vagF( vec3 c ) { float l = dot( c, LUM ); return ( 1.0 - smoothstep( 0.03, 0.06, satF( c ) ) ) * smoothstep( 0.05, 0.09, l ) * ( 1.0 - smoothstep( 0.26, 0.33, l ) ) * ( 1.0 - smoothstep( 0.0, 0.03, c.g - max( c.r, c.b ) ) ); }
        float gRough = -1.0;
        float brusK( vec2 p ) { return fract( sin( dot( floor( p ), vec2( 12.9898, 78.233 ) ) ) * 43758.5 ); }
        float lada2( vec2 p, vec2 a, vec2 b ) { vec2 d = min( p - a, b - p ); vec2 f = fract( p / 6.0 ), q = f * f * ( 3.0 - 2.0 * f ); vec2 c = floor( p / 6.0 ); float n = mix( mix( brusK( c ), brusK( c + vec2( 1, 0 ) ), q.x ), mix( brusK( c + vec2( 0, 1 ) ), brusK( c + vec2( 1, 1 ) ), q.x ), q.y ); return smoothstep( -4.0, 4.0, min( d.x, d.y ) + ( n - 0.5 ) * 5.0 ); }   // mjuk, oregelbunden kant (ingen rak linje i gräset)
        float kajGras( vec2 p ) { return max( max( lada2( p, vec2( ${(W + 18).toFixed(2)}, ${(ZK1 - 12).toFixed(2)} ), vec2( ${(W + 50).toFixed(2)}, ${(D + 4.3).toFixed(2)} ) ), lada2( p, vec2( -50.0, ${(ZK1 - 12).toFixed(2)} ), vec2( -18.0, ${(D + 4.3).toFixed(2)} ) ) ),
          max( lada2( p, vec2( ${(W - 3).toFixed(2)}, ${(D - 1.7).toFixed(2)} ), vec2( ${(W + 18).toFixed(2)}, ${(D + 4.3).toFixed(2)} ) ), lada2( p, vec2( -18.0, ${(D - 1.7).toFixed(2)} ), vec2( 3.0, ${(D + 4.3).toFixed(2)} ) ) ) ); }   // (och remsan bakom promenadens ändar)
        vec3 fotoN( sampler2D t, vec2 p ) { return texture2D( t, p ).rgb / max( vec3( 0.01 ), texture2D( t, vec2( 0.5 ), 16.0 ).rgb ); }   // fotot delat med sitt medel
        ` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          {
            // markslaget ur kartKlass (husens fotavtryck redan fyllda med omgivningen): gata = asfalt (avståndsfält, mjuk kant),
            // trottoar 2,5 m in från gatustråkets kant, gräs, sand. Riktiga material i meterskala; kartbilden längre bort.
            float avM = length( vVarld.xz - uMitt );
            float nara = 1.0 - smoothstep( 230.0, 430.0, avM );
            vec4 Kl = texture2D( tKlass, vec2( vMapUv.x, 1.0 - vMapUv.y ) );
            // G: avståndsfältet s (128 + 40·s): asfalt s > 0, trottoar −2,5 < s < 0 (skarpa kanter, linjärt filtrerat)
            float asf = smoothstep( 0.49, 0.51, Kl.g );
            float pa = smoothstep( 0.1, 0.12, Kl.g ) - asf;
            // långt bort: kartbilden, men gatorna ur vägnätet (bildens grå stråk blir gräs, nätets gator läggs ovanpå)
            {
              vec3 kb = diffuseColor.rgb;
              float rest = 1.0 - asf - pa;
              float bg = smoothstep( 1.2, 1.45, kb.b / max( kb.r, 1e-3 ) ) * ( 1.0 - smoothstep( 2.6, 3.2, kb.b / max( kb.r, 1e-3 ) ) ) * step( kb.r, kb.g ) * ( 1.0 - smoothstep( 0.2, 0.3, dot( kb, LUM ) ) );   // blågrå stråk
              kb = mix( kb, vec3( 0.09, 0.125, 0.045 ) * ( 0.85 + 0.3 * brus( vVarld.xz / 17.0 ) ), max( vagF( kb ), bg ) * rest );
              diffuseColor.rgb = kb * rest + vec3( 0.075, 0.077, 0.08 ) * asf + mix( vec3( 0.19, 0.188, 0.18 ), vec3( 0.42, 0.4, 0.36 ), 1.0 - Kl.r ) * pa;   // (R < 1: promenadens ljusa plattor)
            }
            if ( nara > 0.001 ) {
              vec3 kb = diffuseColor.rgb;
              float sn = ( 1.0 - asf - pa ) * Kl.a * smoothstep( 80.0, 120.0, avM ), gr = 1.0 - asf - pa - sn;   // (nära raden: gräsmatta ända fram till strandkanten, ingen sandplätt ur bilden)
              // radens egen mark (radhus-ute): gräs innanför (radhus-ute ritar sin mark ovanpå)
              vec2 w = vVarld.xz;
              vec2 dq = max( max( uRekt.xz - w, w - uRekt.yw ), 0.0 );
              float om = ( 1.0 - smoothstep( 0.0, 0.15, length( dq ) ) ) * ( 1.0 - asf );
              gr = mix( gr, 1.0 - asf, om ); pa *= 1.0 - om; sn *= 1.0 - om;
              // gräsmatta: dämpat svenskt gräs, fläckvis torrare och mörkare, foto i två skalor
              float gv = brus( w / 13.0 ), gv2 = brus( w / 4.3 + 3.1 );
              vec3 Gt = mix( vec3( 0.083, 0.128, 0.036 ), vec3( 0.118, 0.13, 0.055 ), smoothstep( 0.45, 0.85, gv ) );
              Gt *= 0.86 + 0.24 * gv2;
              vec3 G = mix( vec3( 1.0 ), mix( fotoN( tGras, w / 3.0 ), fotoN( tGras, w / 11.0 + 0.37 ), 0.3 ), 0.7 ) * Gt;
              vec3 S = fotoN( tSten, w / 2.6 );
              // asfalt: mellangrå med stenmönster, lagningar, slitage i hjulspåren och ljusare närmast kantstenen
              vec3 A = vec3( 0.07, 0.072, 0.076 ) * mix( vec3( 1.0 ), S, 0.4 ) * ( 0.88 + 0.22 * brus( w / 5.0 ) ) * ( 0.94 + 0.12 * brus( w / 23.0 + 5.0 ) );
              A *= 1.0 + 0.18 * ( 1.0 - smoothstep( 0.51, 0.56, Kl.g ) );
              A = mix( A, vec3( 0.05, 0.051, 0.054 ), 0.5 * smoothstep( 0.72, 0.8, brus( w / 7.0 + 11.0 ) ) );   // lagningar
              // fin ballast (ljusa och mörka korn), tjärade sprickfogar, blankslitna hjulspår (s = meter in från körbanans kant)
              float px = length( fwidth( w ) );   // meter per bildpunkt: kornen tonas bort innan de ger moaré på avstånd
              float korn = brus( w * 9.0 ) * 0.6 + brus( w * 23.0 + 3.0 ) * 0.4;
              A *= 1.0 + ( korn - 0.5 ) * 0.36 * ( 1.0 - smoothstep( 0.03, 0.08, px ) );
              float sIn = ( Kl.g * 255.0 - 128.0 ) / 40.0;
              float spar = smoothstep( 0.55, 0.85, sIn ) * ( 1.0 - smoothstep( 1.15, 1.5, sIn ) ) + smoothstep( 1.85, 2.15, sIn ) * ( 1.0 - smoothstep( 2.45, 2.8, sIn ) );
              
              float fog = ( 1.0 - smoothstep( 0.006, 0.018, abs( brus( w / 6.0 + 21.0 ) - 0.5 ) ) ) * smoothstep( 0.55, 0.7, brus( w / 19.0 + 4.0 ) );
              A = mix( A, vec3( 0.025, 0.026, 0.028 ), 0.85 * fog );
              gRough = mix( 0.95, 0.75, fog ) * asf + 0.95 * ( 1.0 - asf );
              vec3 P = mix( vec3( 0.2, 0.198, 0.19 ), min( texture2D( tPlatt, w / 1.0 ).rgb, vec3( 0.8 ) ) * 0.5, 0.7 );   // trottoarens betongplattor
              P = mix( P, vec3( 0.44, 0.42, 0.38 ) * mix( vec3( 1.0 ), min( texture2D( tPlatt, w / 0.8 ).rgb, vec3( 0.9 ) ) * 1.6, 0.5 ), 1.0 - Kl.r );   // promenaden: ljus, varm plattsättning
              vec3 N = vec3( 0.26, 0.225, 0.165 ) * mix( vec3( 1.0 ), S, 0.35 );
              vec3 ut = G * gr + A * asf + P * pa + N * sn;
              // målad kantsten där den riktiga (kartKantsten, inom 150 m) inte finns
              float kant = ( 1.0 - smoothstep( 0.008, 0.02, abs( Kl.g - 0.5 ) ) ) * smoothstep( 220.0, 235.0, avM ) * ( 1.0 - om );
              ut = mix( ut, vec3( 0.3, 0.3, 0.29 ) * mix( vec3( 1.0 ), S, 0.3 ), kant );
              // strandkanten (som illustrationen): gräset går ända ner, bara en smal, oregelbunden stenkant med mörka, våta
              // stenar närmast vattnet (sjöns strandremsa lägger sin egen stenkant ovanpå); sand bara där kartbilden har sand
              float sdT = Kl.b * 15.9375 - 4.0, kvS = brus( vVarld.xz / 2.7 + 7.0 );
              float strK = 0.0 * kvS * sdT;   // (inga egna stenar vid strandkanten: sjöns smala stenkant ligger där; gräset går ner till den)
              vec3 Nv = mix( vec3( 0.045, 0.044, 0.04 ), vec3( 0.12, 0.115, 0.1 ), smoothstep( 0.0, 0.6, sdT ) ) * mix( vec3( 1.0 ), S, 0.6 );   // våta, mörka stenar
              ut = mix( ut, Nv, strK );
              // vid kajens ändar (bakom sjöns svängda stränder): alltid gräs, ingen ljus sandremsa eller grå kil
              float gz = kajGras( vVarld.xz );
              ut = mix( ut, G, gz * ( 1.0 - asf - pa ) );
              diffuseColor.rgb = mix( kb, ut, nara );
            }
            // strandbanken (marken sluttar ner under vattnet): grus och sten, mörkare och grönare under vattenytan
            {
              float sdB = Kl.b * 15.9375 - 4.0, under = ( 1.0 - smoothstep( -0.6, 0.2, sdB ) ) * ( 1.0 - kajGras( vVarld.xz ) );   // vatten enligt kartans mask (inte höjden: rutnätets sluttningar på land blir aldrig sten)
              float bank = smoothstep( ${(VY - 0.12).toFixed(2)}, ${(VY - 0.4).toFixed(2)}, vVarld.y ) * under * ( 1.0 - asf - pa );   // bara under vattenytan
              vec3 Sb = mix( vec3( 1.0 ), fotoN( tSten, vVarld.xz / 2.2 ), 0.25 ) * vec3( 0.12, 0.115, 0.085 );   // våt sandbotten (syns den där vattnet inte ritas är den sand, inte grå sten)
              diffuseColor.rgb = mix( diffuseColor.rgb, Sb, bank * max( nara, 0.6 ) );
              diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.72, 0.7, 0.62 ), smoothstep( ${(VY - 0.12).toFixed(2)}, ${(VY - 0.45).toFixed(2)}, vVarld.y ) * under );
            }
          }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if ( gRough >= 0.0 ) roughnessFactor = gRough;');
    });
    const m = new THREE.Mesh(geo, mat); m.name = 'karta-mark'; m.receiveShadow = true; m.matrixAutoUpdate = false; KB.lagg(m);
  }

  // ---- steg: de närmaste husen i detalj (karta-stil.js husForm: samma mått, färg och takform som kartan) ----
  let GLAS = null;
  function* naraHus() {
    if (!KB.PL) return;
    const { modell, vatten, ram, stil } = KB;
    // husens former och vilka som står i vattnet, i raden eller framför den (samma urval för instanserna)
    KB.former = modell.hus.map((e, i) => { const f = husForm(THREE, e, ram, i); f.dist = avst(f.x, f.z);
      { const st = e[9] || {}; if (f.taktyp === 'platt' && !st.villa && f.w * f.d > 180) { const n = Math.max(f.vaningar, Math.max(f.w, f.d) > 30 ? 3 : 2); if (n !== f.vaningar) { const ov = /^#(?:c|d|b)[0-9a-f]{5}$/i.test(st.vagg || '') && parseInt((st.vagg || '#000000').slice(1, 3), 16) > parseInt((st.vagg || '#000000').slice(3, 5), 16) * 1.25; e[9] = { ...st, vaningar: n, ...(ov ? { vagg: ['#8a4a3a', '#7f4434', '#94543f'][f.i % 3] } : {}) }; if (ov) f.vagg = new THREE.Color(e[9].vagg); f.vaningar = n;   /* (även de instansade husen längre bort, byggKartHus läser e[9]) */ f.vH = (STIL.sockel + n * STIL.vaningHus + STIL.bjalklag) * ram.meter; (STAT.husHojda = STAT.husHojda || []).push([Math.round(f.x), Math.round(f.z), n, Math.round(f.w), Math.round(f.d), Math.round(f.dist)]); } } }   // stora platta hus är lamellhus i 2–3 våningar, aldrig låga utdragna lådor
      // (bort bara där huset faktiskt går in i radhus-utes mark: x −25 … W + 25,5, z från gatans bortre trottoar −15 till kajen;
      //  husen på andra sidan radens gata och vid gavlarna står kvar som i illustrationen)
      { const c = Math.abs(Math.cos(f.rot)), s2 = Math.abs(Math.sin(f.rot)), hx = c * f.w / 2 + s2 * f.d / 2, hz = s2 * f.w / 2 + c * f.d / 2;
        f.bort = (f.x + hx > -25 && f.x - hx < W + 25.5 && f.z + hz > -15 && f.z - hz < ZK1 + 2) || framfor(f.x, f.z) || vatten(e[0], e[1]) || !!(e[9] && e[9].bort); }   // (bort i kartdatan: står i en gata, krock.py)
      return f; });
    const nara = KB.former.filter(f => !f.bort && f.dist < 340).sort((a, b2) => a.dist - b2.dist).slice(0, NARA_HUS);
    // de stora platta lamellhusen inom 220 m ritas alltid i detalj (tegel, fönster per våning), inte som enkla instanser
    for (const f of KB.former) if (!f.bort && f.dist < 220 && f.taktyp === 'platt' && f.w * f.d > 180 && !nara.includes(f)) nara.push(f);
    // paviljongen: det lilla huset ytterst på udden (flest håll med vatten inom 22 m) blir ett kafé; alltid detaljerat
    const vattenHall = f => { let n = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (!PAAND.land(f.x + Math.cos(a) * 22, f.z + Math.sin(a) * 22)) n++; } return n; };
    const pav = KB.former.filter(f => !f.bort && f.dist < 340 && f.w * f.d < 60 * ram.meter * ram.meter).map(f => [f, vattenHall(f)]).filter(([, n]) => n >= 3).sort((a, b2) => b2[1] - a[1] || a[0].dist - b2[0].dist).map(([f]) => f)[0] || null;
    if (pav) STAT.pav = [Math.round(pav.x), Math.round(pav.z)];
    if (pav && !nara.includes(pav)) nara.push(pav);
    KB.naraHus = new Set(nara.map(f => f.i));
    // paviljongen: det lilla huset ytterst på udden (litet, vatten nära) blir ett kafé med glasfasad och terrass
    KB.dorrar = [];
    KB.paviljong = pav ? [pav.x, pav.z] : null;
    STAT.paviljong = KB.paviljong && KB.paviljong.map(v => +v.toFixed(1));
    yield;
    const M = ram.meter, B = { vagg: buf(), panel: buf(), glas: buf(), detalj: buf(), tak: buf(), rack: buf() };
    // uddens tre lamellhus (platta tak, väster om raden) får takterrass, det närmaste också balkonger (bild12)
    { const T = nara.filter(f => f.taktyp === 'platt' && !(modell.hus[f.i][9] || {}).villa && f.w * f.d > 180 && f.x < -40 && f.w >= f.d); KB.terrass = new Set(T.map(f => f.i)); KB.terrassNarmast = T.length ? T.reduce((a, f) => (f.dist < a.dist ? f : a)).i : -1; }
    const TRALL = new THREE.Color('#a98a66'), BAGFARG = new THREE.Color('#e9e8e3'), KARM0 = new THREE.Color('#3c4247'), VITKARM = new THREE.Color('#eeede8'), HACK = [new THREE.Color('#2c4421'), new THREE.Color('#34502a'), new THREE.Color('#283d1f')], STAKET = new THREE.Color('#e9e7e0'), BLECK = new THREE.Color('#b8bcbe'), ROR = new THREE.Color('#5b6064'), SOCKEL = new THREE.Color(STIL.sockelFarg), Cv = new THREE.Color();
    for (const f of nara) {
      const c = Math.cos(f.rot), s = Math.sin(f.rot), y0 = MARK_Y, W2 = f.w / 2, D2 = f.d / 2, r = frö(1000 + f.i);
      const P = (lx, ly, lz) => [f.x + lx * c + lz * s, y0 + ly, f.z - lx * s + lz * c];
      const N = (nx, ny, nz) => [nx * c + nz * s, ny, -nx * s + nz * c];
      // fyrhörning i husets lokala koordinater; vänds så att den pekar åt normalen
      const quad = (Bk, q, n, uv, col) => {
        const [a, b2, cc, d] = q.map(v => P(...v)), nw = N(...n);
        const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
        const kr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const uvq = uv || [[0, 0], [0, 0], [0, 0], [0, 0]];
        if (kr[0] * nw[0] + kr[1] * nw[1] + kr[2] * nw[2] >= 0) { tri3(Bk, a, b2, cc, nw, uvq[0], uvq[1], uvq[2], col); tri3(Bk, a, cc, d, nw, uvq[0], uvq[2], uvq[3], col); }
        else { tri3(Bk, a, cc, b2, nw, uvq[0], uvq[2], uvq[1], col); tri3(Bk, a, d, cc, nw, uvq[0], uvq[3], uvq[2], col); }
      };
      const triL = (Bk, a, b2, cc, n, uv, col) => {   // triangel i lokala koordinater, vänd mot normalen
        const [A, Bq, Cq] = [P(...a), P(...b2), P(...cc)], nw = N(...n), e1 = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], e2 = [Cq[0] - A[0], Cq[1] - A[1], Cq[2] - A[2]];
        const kr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], u = uv || [[0, 0], [0, 0], [0, 0]];
        if (kr[0] * nw[0] + kr[1] * nw[1] + kr[2] * nw[2] >= 0) tri3(Bk, A, Bq, Cq, nw, u[0], u[1], u[2], col); else tri3(Bk, A, Cq, Bq, nw, u[0], u[2], u[1], col);
      };
      const lada = (Bk, x0, x1, ya, yb, z0, z1, col, utan = '') => {   // låda i lokala koordinater (utan: sidor som hoppas över, t.ex. 'u' = undersidan)
        const v = (x, y, z) => [x, y, z];
        quad(Bk, [v(x0, yb, z0), v(x1, yb, z0), v(x1, yb, z1), v(x0, yb, z1)], [0, 1, 0], null, col);
        if (!utan.includes('u')) quad(Bk, [v(x0, ya, z0), v(x1, ya, z0), v(x1, ya, z1), v(x0, ya, z1)], [0, -1, 0], null, col);
        quad(Bk, [v(x0, ya, z1), v(x1, ya, z1), v(x1, yb, z1), v(x0, yb, z1)], [0, 0, 1], null, col);
        quad(Bk, [v(x0, ya, z0), v(x1, ya, z0), v(x1, yb, z0), v(x0, yb, z0)], [0, 0, -1], null, col);
        quad(Bk, [v(x1, ya, z0), v(x1, ya, z1), v(x1, yb, z1), v(x1, yb, z0)], [1, 0, 0], null, col);
        quad(Bk, [v(x0, ya, z0), v(x0, ya, z1), v(x0, yb, z1), v(x0, yb, z0)], [-1, 0, 0], null, col);
      };
      if (f === pav) { paviljong(f, P, N, quad, lada, B); yield; continue; }
      const st = modell.hus[f.i][9] || {}, villa = !!st.villa, WB = villa ? B.panel : B.vagg, KARM = villa ? VITKARM : KARM0;   // villor: träpanel, vita foder
      const vagg = f.vagg, top = f.vH, sockH = f.sockelH, FH = STIL.vaningHus * M, n = f.vaningar;
      const fin = !(f.dist > 110);   // bågar, bleck, lampor och husnummer bara där kameran kan komma nära (den håller sig inom 160 m från raden)
      // fasaderna: o = vänstra hörnet sett utifrån, t = åt höger, nr = utåt
      const FAS = [
        { o: [-W2, 0, D2], t: [1, 0, 0], nr: [0, 0, 1], L: f.w }, { o: [W2, 0, -D2], t: [-1, 0, 0], nr: [0, 0, -1], L: f.w },
        { o: [W2, 0, D2], t: [0, 0, -1], nr: [1, 0, 0], L: f.d }, { o: [-W2, 0, -D2], t: [0, 0, 1], nr: [-1, 0, 0], L: f.d },
      ];
      // entrén på den fasad som vetter mot närmaste gata (uppfarten och gången går dit), annars på en långsida
      let dorrSida = f.w >= f.d ? (slump(f.i + 17) < 0.5 ? 0 : 1) : (slump(f.i + 17) < 0.5 ? 2 : 3);
      if (KB.klass) { let bast = -1e9; FAS.forEach((F, fi) => { const c = P(F.o[0] + F.t[0] * F.L / 2 + F.nr[0] * 6, 0, F.o[2] + F.t[2] * F.L / 2 + F.nr[2] * 6), [kx, ky] = KB.PL.karta(c[0], c[2]), v = KB.klass.f(kx, ky) + (F.L >= Math.max(f.w, f.d) - 0.1 ? 1.5 : 0); if (v > bast) { bast = v; dorrSida = fi; } }); }
      FAS.forEach((F, fi) => {
        const pt = (u, y, ut) => [F.o[0] + F.t[0] * u + F.nr[0] * ut, y, F.o[2] + F.t[2] * u + F.nr[2] * ut];
        const fq = (Bk, u0, u1, ya, yb, ut, nr, uv, col) => quad(Bk, [pt(u0, ya, ut), pt(u1, ya, ut), pt(u1, yb, ut), pt(u0, yb, ut)], nr, uv, col);
        const vq = (u0, u1, ya, yb) => { if (u1 - u0 > 0.01 && yb - ya > 0.01) fq(WB, u0, u1, ya, yb, 0, F.nr, [[u0, ya], [u1, ya], [u1, yb], [u0, yb]], vagg); };
        // fönster per våning: ett per ~2,7 m; dörr(ar) i bottenvåningen på entrésidan (en per ~12 m)
        const nw = Math.max(1, Math.floor((F.L - 0.6) / 2.7)), sp = F.L / nw, ww = Math.min(villa ? 1.9 : 1.25, sp * (villa ? 0.68 : 0.5));   // villorna: stora fönster
        const dorrar = new Set(); if (fi === dorrSida) { const nd = Math.max(1, Math.round(F.L / 12)); for (let k = 0; k < nd; k++) dorrar.add(Math.min(nw - 1, Math.floor((k + 0.5) * nw / nd))); }
        // sockeln: utstickande band runt huset
        fq(B.detalj, -0.06, F.L + 0.06, 0, sockH, 0.06, F.nr, null, SOCKEL);
        quad(B.detalj, [pt(-0.06, sockH, 0), pt(F.L + 0.06, sockH, 0), pt(F.L + 0.06, sockH, 0.06), pt(-0.06, sockH, 0.06)], [0, 1, 0], null, SOCKEL);
        for (let k = 0; k < n; k++) {
          const yA = k ? sockH + k * FH : sockH, yB = k === n - 1 ? top : sockH + (k + 1) * FH, op = [];
          for (let i = 0; i < nw; i++) {
            const uc = sp * (i + 0.5);
            if (!k && dorrar.has(i)) { op.push({ ua: uc - 0.55, ub: uc + 0.55, ya: sockH, yb: sockH + 2.15, dorr: true }); KB.dorrar.push({ p: P(...pt(uc, 0, 0.6)), n: N(...F.nr) }); }
            else op.push({ ua: uc - ww / 2, ub: uc + ww / 2, ya: yA + (villa ? 0.5 : 0.85), yb: Math.min(yB - 0.3, yA + 2.25), dorr: false });
          }
          let cur = 0;
          for (const o of op) {
            vq(cur, o.ua, yA, yB); vq(o.ua, o.ub, yA, o.ya); vq(o.ua, o.ub, o.yb, yB); cur = o.ub;
            const dj = 0.12, kb = 0.075;   // smygens djup, karmens bredd
            // glaset (atlas: 0 tänt fönster, 1 mörkt fönster, 2 dörr, 3 dörr med tänt glas) indraget i smygen
            const cell = o.dorr ? (slump(f.i * 7 + i0(fi, k)) < 0.5 ? 3 : 2) : (r() < 0.55 ? 0 : 1), U0 = cell / 4 + 0.004, U1 = (cell + 1) / 4 - 0.004;
            fq(B.glas, o.ua, o.ub, o.ya, o.yb, -dj, F.nr, [[U0, 0], [U1, 0], [U1, 1], [U0, 1]], Cv.setRGB(1, 1, 1));
            if (fin) {   // bågarna (fönster) eller dörrbladets ram, en bit framför glaset; mittpost i breda fönster; dörrhandtag
              const bb = o.dorr ? 0.09 : 0.055, ds = -dj + 0.035, BAGE = o.dorr ? KARM : BAGFARG;
              fq(B.detalj, o.ua, o.ub, o.ya, o.ya + bb, ds, F.nr, null, BAGE); fq(B.detalj, o.ua, o.ub, o.yb - bb, o.yb, ds, F.nr, null, BAGE);
              fq(B.detalj, o.ua, o.ua + bb, o.ya + bb, o.yb - bb, ds, F.nr, null, BAGE); fq(B.detalj, o.ub - bb, o.ub, o.ya + bb, o.yb - bb, ds, F.nr, null, BAGE);
              if (!o.dorr && o.ub - o.ua > 0.9) { const um = (o.ua + o.ub) / 2; fq(B.detalj, um - 0.035, um + 0.035, o.ya + bb, o.yb - bb, ds + 0.005, F.nr, null, BAGE); }
              if (o.dorr) { fq(B.detalj, o.ub - 0.26, o.ub - 0.1, o.ya + 1.0, o.ya + 1.035, ds + 0.06, F.nr, null, BLECK); fq(B.detalj, o.ub - 0.15, o.ub - 0.12, o.ya + 0.93, o.ya + 1.07, ds + 0.02, F.nr, null, BLECK); }
            }
            // smygen: fyra sidor i väggens färg, lite mörkare
            const sm = Cv.copy(vagg).multiplyScalar(0.82).clone();
            quad(WB, [pt(o.ua, o.ya, 0), pt(o.ua, o.yb, 0), pt(o.ua, o.yb, -dj), pt(o.ua, o.ya, -dj)], F.t, [[0, 0], [0, 1], [0.1, 1], [0.1, 0]], sm);
            quad(WB, [pt(o.ub, o.ya, 0), pt(o.ub, o.yb, 0), pt(o.ub, o.yb, -dj), pt(o.ub, o.ya, -dj)], F.t.map(q => -q), [[0, 0], [0, 1], [0.1, 1], [0.1, 0]], sm);
            quad(WB, [pt(o.ua, o.yb, 0), pt(o.ub, o.yb, 0), pt(o.ub, o.yb, -dj), pt(o.ua, o.yb, -dj)], [0, -1, 0], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], sm);
            if (!o.dorr) quad(WB, [pt(o.ua, o.ya, 0), pt(o.ub, o.ya, 0), pt(o.ub, o.ya, -dj), pt(o.ua, o.ya, -dj)], [0, 1, 0], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], sm);
            // karmen (kartans mörka karm) runt öppningen
            fq(B.detalj, o.ua - kb, o.ua, o.ya - (o.dorr ? 0 : kb), o.yb + kb, 0.015, F.nr, null, KARM);
            fq(B.detalj, o.ub, o.ub + kb, o.ya - (o.dorr ? 0 : kb), o.yb + kb, 0.015, F.nr, null, KARM);
            fq(B.detalj, o.ua, o.ub, o.yb, o.yb + kb, 0.015, F.nr, null, KARM);
            if (!o.dorr) {
              // fönsterbleck
              if (fin) {
              fq(B.detalj, o.ua - kb - 0.04, o.ub + kb + 0.04, o.ya - kb - 0.05, o.ya - kb, 0.08, F.nr, null, BLECK);
              quad(B.detalj, [pt(o.ua - kb - 0.04, o.ya - kb, 0), pt(o.ub + kb + 0.04, o.ya - kb, 0), pt(o.ub + kb + 0.04, o.ya - kb, 0.08), pt(o.ua - kb - 0.04, o.ya - kb, 0.08)], [0, 1, 0], null, BLECK);
              }
            } else {
              // trappsteg framför dörren, vägglampa bredvid dörren och en husnummerskylt
              const a0 = o.ua - 0.25, a1 = o.ub + 0.25, sh = sockH;
              if (fin) {
              fq(B.detalj, o.ub + kb + 0.18, o.ub + kb + 0.32, sh + 1.85, sh + 2.12, 0.1, F.nr, null, new THREE.Color('#2b2d30'));
              fq(B.detalj, o.ub + kb + 0.2, o.ub + kb + 0.3, sh + 1.9, sh + 2.06, 0.11, F.nr, null, new THREE.Color('#fff1cf'));
              fq(B.detalj, o.ua - kb - 0.5, o.ua - kb - 0.2, sh + 1.6, sh + 1.78, 0.03, F.nr, null, new THREE.Color('#1f3b63'));
              }
              fq(B.detalj, a0, a1, 0, sh, 0.55, F.nr, null, SOCKEL);
              quad(B.detalj, [pt(a0, sh, 0), pt(a1, sh, 0), pt(a1, sh, 0.55), pt(a0, sh, 0.55)], [0, 1, 0], null, SOCKEL);
              quad(B.detalj, [pt(a0, 0, 0), pt(a0, sh, 0), pt(a0, sh, 0.55), pt(a0, 0, 0.55)], F.t.map(q => -q), null, SOCKEL);
              quad(B.detalj, [pt(a1, 0, 0), pt(a1, sh, 0), pt(a1, sh, 0.55), pt(a1, 0, 0.55)], F.t, null, SOCKEL);
            }
          }
          vq(cur, F.L, yA, yB);
        }
      });
      // taket: sadeltak (eller valmat) med pannor, 0,5 m takfot, vit vindskiva och takfotsbräda, hängrännor och stuprör;
      // platta tak med uppstickande sarg (parapet), plåtkrön och takpapp
      if (f.taktyp === 'sadel') {
        const o = 0.5 * M, go = 0.4, tH = f.tH, xe = W2 + go, ze = D2 + o, e = tH * o / ze, valm = !!st.valm && f.w > f.d * 1.05;
        const xr = valm ? Math.max(0, xe - ze) : xe;   // nockens halva längd (valm: 45° i plan)
        const TAK = f.tak, UND = villa ? VITKARM : Cv.copy(f.tak).lerp(new THREE.Color(1, 1, 1), 0.5).clone();
        const sl = Math.hypot(ze, tH);
        for (const sd of [1, -1]) {
          const nn = [0, ze / sl, sd * tH / sl];
          quad(B.tak, [[-xe, top, sd * ze], [xe, top, sd * ze], [xr, top + tH, 0], [-xr, top + tH, 0]], nn, [[0, 0], [2 * xe, 0], [xe + xr, sl], [xe - xr, sl]], TAK);
          quad(B.detalj, [[-xe, top - 0.02, sd * ze], [xe, top - 0.02, sd * ze], [xr, top + tH - 0.02, 0], [-xr, top + tH - 0.02, 0]], [0, -nn[1], -nn[2]], null, UND);   // takfotens undersida
          quad(B.detalj, [[-xe, top - 0.2, sd * ze], [xe, top - 0.2, sd * ze], [xe, top, sd * ze], [-xe, top, sd * ze]], [0, 0, sd], null, UND);                       // takfotsbräda
          lada(B.detalj, -xe, xe, top - 0.3, top - 0.18, sd * (ze + 0.02), sd * (ze + 0.15), ROR);                                                                         // hängränna
          for (const sx of [-1, 1]) lada(B.detalj, sx * (W2 - 0.3) - 0.05, sx * (W2 - 0.3) + 0.05, 0.1, top - 0.2, sd * (D2 + 0.05), sd * (D2 + 0.15), ROR);           // stuprör
          // fris: väggen upp till takets undersida på långsidan (ingen glipa under takfoten)
          quad(WB, [[-W2, top, sd * D2], [W2, top, sd * D2], [W2, top + e, sd * D2], [-W2, top + e, sd * D2]], [0, 0, sd], [[0, top], [2 * W2, top], [2 * W2, top + e], [0, top + e]], vagg);
        }
        if (valm) {
          const sh = Math.hypot(xe - xr, tH);
          for (const sx of [1, -1]) {   // valmens ändar: trianglar, fris runt gaveln
            const nl = [sx * tH / sh, (xe - xr) / sh, 0];
            triL(B.tak, [sx * xe, top, -ze], [sx * xe, top, ze], [sx * xr, top + tH, 0], nl, [[0, 0], [2 * ze, 0], [ze, sh]], TAK);
            triL(B.detalj, [sx * xe, top - 0.02, -ze], [sx * xe, top - 0.02, ze], [sx * xr, top + tH - 0.02, 0], nl.map(q => -q), null, UND);
            quad(B.detalj, [[sx * xe, top - 0.2, -ze], [sx * xe, top - 0.2, ze], [sx * xe, top, ze], [sx * xe, top, -ze]], [sx, 0, 0], null, UND);
            quad(WB, [[sx * W2, top, -D2], [sx * W2, top, D2], [sx * W2, top + e, D2], [sx * W2, top + e, -D2]], [sx, 0, 0], [[0, top], [2 * D2, top], [2 * D2, top + e], [0, top + e]], vagg);
          }
        } else {
          for (const sx of [1, -1]) {   // gavelspetsarna
            const a = [sx * W2, top, -D2], b2 = [sx * W2, top, D2], cc = [sx * W2, top + e, D2], d = [sx * W2, top + tH, 0], ee = [sx * W2, top + e, -D2];
            const nn = N(sx, 0, 0), uvp = v => [v[2] * sx, v[1]];
            for (const [p1, p2, p3] of [[a, b2, cc], [a, cc, d], [a, d, ee]]) { triL(WB, p1, p2, p3, [sx, 0, 0], [uvp(p1), uvp(p2), uvp(p3)], vagg); if (0) { const [A, Bq, Cq] = [P(...p1), P(...p2), P(...p3)]; if (sx > 0) tri3(WB, A, Bq, Cq, nn, uvp(p1), uvp(p2), uvp(p3), vagg); else tri3(WB, A, Cq, Bq, nn, uvp(p1), uvp(p3), uvp(p2), vagg); } }
            quad(B.detalj, [[sx * xe, top - 0.15, -ze], [sx * xe, top + tH - 0.15, 0], [sx * xe, top + tH + 0.05, 0], [sx * xe, top + 0.05, -ze]], [sx, 0, 0], null, UND);   // vindskivor
            quad(B.detalj, [[sx * xe, top - 0.15, ze], [sx * xe, top + tH - 0.15, 0], [sx * xe, top + tH + 0.05, 0], [sx * xe, top + 0.05, ze]], [sx, 0, 0], null, UND);
            // gavelns undersida av utsprånget (syns underifrån)
            quad(B.detalj, [[sx * W2, top + e - 0.02, -ze], [sx * xe, top + e - 0.02, -ze], [sx * xe, top + tH - 0.02, 0], [sx * W2, top + tH - 0.02, 0]], [0, -1, 0], null, UND);
            quad(B.detalj, [[sx * W2, top + e - 0.02, ze], [sx * xe, top + e - 0.02, ze], [sx * xe, top + tH - 0.02, 0], [sx * W2, top + tH - 0.02, 0]], [0, -1, 0], null, UND);
          }
        }
        // nockpannor
        lada(B.tak, -xr - (valm ? 0 : 0.05), xr + (valm ? 0 : 0.05), top + tH - 0.04, top + tH + 0.1, -0.13, 0.13, Cv.copy(TAK).multiplyScalar(0.85).clone(), 'u');
        // skorsten (de flesta villor): murad eller svartplåt, strax bredvid nocken, med plåtkrön
        if (false) {   // (inga skorstenar: projektets moderna hus, bild12)
          const cx = (slump(f.i + 43) - 0.5) * xr * 1.2, sz = slump(f.i + 47) < 0.5 ? -1 : 1, SK = slump(f.i + 53) < 0.6 ? new THREE.Color('#8a4b3a') : new THREE.Color('#2f3133');
          lada(B.detalj, cx - 0.3, cx + 0.3, top + tH * 0.4, top + tH + 0.75, sz * 0.25, sz * 0.85, SK, 'u');
          lada(B.detalj, cx - 0.36, cx + 0.36, top + tH + 0.75, top + tH + 0.83, sz * 0.19, sz * 0.91, BLECK, 'u');
        }
      } else {
        // platt tak: sarg 0,5 m i fasadens färg, plåtkrön, takpapp innanför; stuprör i hörnen
        const sa = 0.5, tj = 0.22, KRON = new THREE.Color('#a7abad'), PAPP = new THREE.Color('#8a8e90');   // ljust tak som i illustrationen, inte svart papp
        for (const sd of [1, -1]) {
          const q = 0.012;   // sargens yttersida ligger strax innanför fasadens puts (som ritas nedan)
          lada(B.detalj, -W2 + q, W2 - q, top, top + sa, sd > 0 ? D2 - tj : -D2 + q, sd > 0 ? D2 - q : -D2 + tj, vagg, 'u');
          lada(B.detalj, sd > 0 ? W2 - tj : -W2 + q, sd > 0 ? W2 - q : -W2 + tj, top, top + sa, -D2 + tj, D2 - tj, vagg, 'u');
          lada(B.detalj, -W2 - 0.04, W2 + 0.04, top + sa, top + sa + 0.05, sd > 0 ? D2 - tj - 0.02 : -D2 - 0.04, sd > 0 ? D2 + 0.04 : -D2 + tj + 0.02, KRON, 'u');
          lada(B.detalj, sd > 0 ? W2 - tj - 0.02 : -W2 - 0.04, sd > 0 ? W2 + 0.04 : -W2 + tj + 0.02, top + sa, top + sa + 0.05, -D2 - 0.04, D2 + 0.04, KRON, 'u');
          for (const sx of [-1, 1]) lada(B.detalj, sx * (W2 - 0.25) - 0.05, sx * (W2 - 0.25) + 0.05, 0.08, top + sa - 0.1, sd * (D2 + 0.04), sd * (D2 + 0.14), ROR);
        }
        quad(B.detalj, [[-W2 + tj, top + 0.12, -D2 + tj], [W2 - tj, top + 0.12, -D2 + tj], [W2 - tj, top + 0.12, D2 - tj], [-W2 + tj, top + 0.12, D2 - tj]], [0, 1, 0], null, PAPP);
        // väggen upp till sargen (fasadens puts)
        quad(WB, [[-W2, top - 0.01, D2], [W2, top - 0.01, D2], [W2, top + sa, D2], [-W2, top + sa, D2]], [0, 0, 1], [[0, top], [2 * W2, top], [2 * W2, top + sa], [0, top + sa]], vagg);
        quad(WB, [[-W2, top - 0.01, -D2], [W2, top - 0.01, -D2], [W2, top + sa, -D2], [-W2, top + sa, -D2]], [0, 0, -1], [[0, top], [2 * W2, top], [2 * W2, top + sa], [0, top + sa]], vagg);
        quad(WB, [[W2, top - 0.01, -D2], [W2, top - 0.01, D2], [W2, top + sa, D2], [W2, top + sa, -D2]], [1, 0, 0], [[0, top], [2 * D2, top], [2 * D2, top + sa], [0, top + sa]], vagg);
        quad(WB, [[-W2, top - 0.01, -D2], [-W2, top - 0.01, D2], [-W2, top + sa, D2], [-W2, top + sa, -D2]], [-1, 0, 0], [[0, top], [2 * D2, top], [2 * D2, top + sa], [0, top + sa]], vagg);
        // uddens lamellhus (bild12): indragen takvåning i trä och glas med takterrass mot vattnet, glasräcken,
        // balkonger med glasräcke på vattensidan (det närmaste huset); billigt: några lådor och plan per hus
        if (KB.terrass && KB.terrass.has(f.i)) {
          const vid = s2 => { const p = P(0, 0, s2 * (D2 + 12)), [px, py] = KB.PL.karta(p[0], p[2]); return KB.strand(px, py); };
          const sw = vid(1) < vid(-1) ? 1 : -1, TRA = new THREE.Color('#b08a62'), TRAM = new THREE.Color('#8f6c4a'), RAM = new THREE.Color('#d9dbdc'), MORK = new THREE.Color('#33404a');
          const yT = top + 0.12, Hp = 3.0, inX = 2.2, ut = Math.min(3.6, D2 * 0.55);
          const x0 = -W2 + inX, x1 = W2 - inX, zv = sw * (D2 - ut), zb = -sw * (D2 - 0.9);   // takvåningens fasad mot terrassen resp. baksidan
          const zlo = Math.min(zv, zb), zhi = Math.max(zv, zb), uvW = (a0, a1, y0, y1) => [[a0, y0], [a1, y0], [a1, y1], [a0, y1]];
          // väggar: stående träpanel (panelmaterialet med träets färg)
          quad(B.panel, [[x0, yT, zv], [x1, yT, zv], [x1, yT + Hp, zv], [x0, yT + Hp, zv]], [0, 0, sw], uvW(x0, x1, yT, yT + Hp), TRA);
          quad(B.panel, [[x0, yT, zb], [x1, yT, zb], [x1, yT + Hp, zb], [x0, yT + Hp, zb]], [0, 0, -sw], uvW(x0, x1, yT, yT + Hp), TRA);
          for (const sx of [-1, 1]) { const xx = sx > 0 ? x1 : x0; quad(B.panel, [[xx, yT, zlo], [xx, yT, zhi], [xx, yT + Hp, zhi], [xx, yT + Hp, zlo]], [sx, 0, 0], uvW(zlo, zhi, yT, yT + Hp), TRA); }
          // glaspartier mot terrassen: höga skjutdörrar (mörkt glas med ljus ram) var 2,4 m, och band på baksidan
          for (let x = x0 + 0.6; x + 1.9 < x1 - 0.4; x += 2.4) {
            quad(B.detalj, [[x, yT + 0.05, zv + sw * 0.02], [x + 1.9, yT + 0.05, zv + sw * 0.02], [x + 1.9, yT + 2.45, zv + sw * 0.02], [x, yT + 2.45, zv + sw * 0.02]], [0, 0, sw], null, MORK);
            for (const [a0, a1, b0, b1] of [[x, x + 1.9, yT + 2.38, yT + 2.47], [x - 0.04, x + 0.05, yT + 0.05, yT + 2.47], [x + 1.85, x + 1.94, yT + 0.05, yT + 2.47], [x + 0.92, x + 0.98, yT + 0.05, yT + 2.4]])
              quad(B.detalj, [[a0, b0, zv + sw * 0.04], [a1, b0, zv + sw * 0.04], [a1, b1, zv + sw * 0.04], [a0, b1, zv + sw * 0.04]], [0, 0, sw], null, RAM);
          }
          for (let x = x0 + 1.2; x + 1.4 < x1 - 0.8; x += 3.6) quad(B.detalj, [[x, yT + 1.0, zb - sw * 0.02], [x + 1.4, yT + 1.0, zb - sw * 0.02], [x + 1.4, yT + 2.3, zb - sw * 0.02], [x, yT + 2.3, zb - sw * 0.02]], [0, 0, -sw], null, MORK);
          // tunt, ljust tak med utsprång över terrassen, och trätrall på terrassen
          lada(B.detalj, x0 - 0.3, x1 + 0.3, yT + Hp, yT + Hp + 0.22, Math.min(zb, zv + sw * 1.2) - (sw < 0 ? 0 : 0.3), Math.max(zb, zv + sw * 1.2) + (sw > 0 ? 0 : 0.3), RAM);
          const zt0 = Math.min(zv, sw * (D2 - 0.25)), zt1 = Math.max(zv, sw * (D2 - 0.25));
          quad(B.detalj, [[-W2 + 0.3, yT + 0.06, zt0], [W2 - 0.3, yT + 0.06, zt0], [W2 - 0.3, yT + 0.06, zt1], [-W2 + 0.3, yT + 0.06, zt1]], [0, 1, 0], null, TRA);
          for (let x = -W2 + 0.6; x < W2 - 0.5; x += 0.55) quad(B.detalj, [[x, yT + 0.065, zt0], [x + 0.025, yT + 0.065, zt0], [x + 0.025, yT + 0.065, zt1], [x, yT + 0.065, zt1]], [0, 1, 0], null, TRAM);
          // glasräcke runt takets kant (ovanpå sargen) på terrassens tre sidor, med smal ledstång
          const yr = top + sa + 0.05, zE = sw * (D2 - 0.1);
          quad(B.rack, [[-W2 + 0.1, yr, zE], [W2 - 0.1, yr, zE], [W2 - 0.1, yr + 1.0, zE], [-W2 + 0.1, yr + 1.0, zE]], [0, 0, sw], null, Cv.setRGB(0.78, 0.86, 0.9));
          lada(B.detalj, -W2 + 0.08, W2 - 0.08, yr + 1.0, yr + 1.05, zE - 0.03, zE + 0.03, RAM);
          for (const sx of [-1, 1]) { const xx = sx * (W2 - 0.1); quad(B.rack, [[xx, yr, zt0], [xx, yr, zt1], [xx, yr + 1.0, zt1], [xx, yr + 1.0, zt0]], [sx, 0, 0], null, Cv.setRGB(0.78, 0.86, 0.9)); lada(B.detalj, xx - 0.03, xx + 0.03, yr + 1.0, yr + 1.05, zt0, zt1, RAM); }
          // balkonger på vattensidan: platta 1,5 m ut, glasräcke, trägolv; två per våning ovanför bottenvåningen (bara det närmaste huset)
          if (KB.terrassNarmast === f.i) {
            const sockH2 = f.sockelH, FH2 = STIL.vaningHus * M;
            for (let k = 1; k < n; k++) {
              const yb = sockH2 + k * FH2 - 0.05;
              for (let x = -W2 + 3; x + 4.2 < W2 - 2; x += 8.5) {
                const za2 = sw * D2, zc = sw * (D2 + 1.5), zlo2 = Math.min(za2, zc), zhi2 = Math.max(za2, zc);
                lada(B.detalj, x, x + 4.2, yb - 0.18, yb, zlo2, zhi2, RAM);
                quad(B.detalj, [[x + 0.05, yb + 0.005, zlo2], [x + 4.15, yb + 0.005, zlo2], [x + 4.15, yb + 0.005, zhi2], [x + 0.05, yb + 0.005, zhi2]], [0, 1, 0], null, TRA);
                quad(B.rack, [[x, yb, zc], [x + 4.2, yb, zc], [x + 4.2, yb + 1.0, zc], [x, yb + 1.0, zc]], [0, 0, sw], null, Cv.setRGB(0.78, 0.86, 0.9));
                for (const xx of [x, x + 4.2]) quad(B.rack, [[xx, yb, zlo2], [xx, yb, zhi2], [xx, yb + 1.0, zhi2], [xx, yb + 1.0, zlo2]], [xx === x ? -1 : 1, 0, 0], null, Cv.setRGB(0.78, 0.86, 0.9));
                lada(B.detalj, x, x + 4.2, yb + 1.0, yb + 1.04, zc - 0.03, zc + 0.03, RAM);
              }
            }
          }
          STAT.terrass = (STAT.terrass || 0) + 1;
        }
      }
      // trädgården (villor): klippt häck eller vitt staket längs tomtgränsen bakom och vid sidorna, aldrig på gata,
      // trottoar, i vattnet eller i ett grannhus
      if (villa) {
        const bak = [1, 0, 3, 2][dorrSida], Fb = FAS[bak], av = 4.5, hack = true,   /* klippt häck, inga staket */ Ch = HACK[f.i % 3];
        const GRANN = KB.former.filter(g2 => g2 !== f && !g2.bort && Math.abs(g2.x - f.x) < 50 && Math.abs(g2.z - f.z) < 50);   // (grannarna en gång per hus, inte per staketstolpe)
        const fri = (lx, lz) => {
          const q = P(lx, 0, lz); if (!PAAND.land(q[0], q[2])) return false;
          const [kx, ky] = KB.PL.karta(q[0], q[2]); if (KB.klass && KB.klass.f(kx, ky) > -TROTT - 0.6) return false;
          for (const g2 of GRANN) { if (Math.abs(g2.x - q[0]) > 30 || Math.abs(g2.z - q[2]) > 30) continue; const c2 = Math.cos(g2.rot), s2 = Math.sin(g2.rot), dx = q[0] - g2.x, dz = q[2] - g2.z; if (Math.abs(dx * c2 - dz * s2) < g2.w / 2 + 1 && Math.abs(dx * s2 + dz * c2) < g2.d / 2 + 1) return false; }
          return true;
        };
        // tomtgränsen i husets lokala plan: bakom (fasaden Fb ut av m) och två sidor ut till fasadlinjen
        const ut = Fb.nr, tt = Fb.t, o0 = [Fb.o[0] + ut[0] * av - tt[0] * 2, Fb.o[2] + ut[2] * av - tt[2] * 2], L0 = Fb.L + 4;
        const strackor = [[o0, tt, L0], [o0, [-ut[0], 0, -ut[2]], av + 1.5], [[o0[0] + tt[0] * L0, o0[1] + tt[2] * L0], [-ut[0], 0, -ut[2]], av + 1.5]];
        // liten trätrall mot trädgården (bild12): 2,4 m ut från baksidan längs husets mittersta 60 %, 0,18 m hög
        { const u0 = Fb.L * 0.2, u1 = Fb.L * 0.8, q = [[Fb.o[0] + tt[0] * u0, Fb.o[2] + tt[2] * u0], [Fb.o[0] + tt[0] * u1 + ut[0] * 2.4, Fb.o[2] + tt[2] * u1 + ut[2] * 2.4]];
          const xa = Math.min(q[0][0], q[1][0]), xb = Math.max(q[0][0], q[1][0]), za = Math.min(q[0][1], q[1][1]), zb = Math.max(q[0][1], q[1][1]);
          if (fri((xa + xb) / 2 + ut[0] * 1.2, (za + zb) / 2 + ut[2] * 1.2)) lada(B.detalj, xa, xb, 0, 0.18, za, zb, TRALL, 'u'); }
        for (const [p0, r0, Ls] of strackor) {
          for (let u = 0; u < Ls - 0.05; u += 1.0) {
            const u1 = Math.min(Ls, u + 1.0), xa = p0[0] + r0[0] * u, za = p0[1] + r0[2] * u, xb = p0[0] + r0[0] * u1, zb = p0[1] + r0[2] * u1;
            if (!fri((xa + xb) / 2, (za + zb) / 2)) continue;
            const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.min(za, zb), z1 = Math.max(za, zb);
            if (hack) { const hh = 1.05 + slump(f.i * 13 + u) * 0.12; lada(B.detalj, x0 - 0.35, x1 + 0.35, 0, hh, z0 - 0.35, z1 + 0.35, Ch, 'u'); }
            else {
              lada(B.detalj, x0 - 0.04, x0 + 0.04, 0, 1.0, z0 - 0.04, z0 + 0.04, STAKET, 'u');                                // stolpe
              for (const yy of [0.25, 0.75]) lada(B.detalj, x0 - 0.02, x1 + 0.02, yy, yy + 0.07, z0 - 0.02, z1 + 0.02, STAKET, 'u');   // reglar
              for (let k = 0; k < 6; k++) { const t = (k + 0.5) / 6, px = xa + (xb - xa) * t, pz = za + (zb - za) * t; lada(B.detalj, px - 0.04, px + 0.04, 0.05, 0.9, pz - 0.04, pz + 0.04, STAKET, 'u'); }   // spjälor
            }
          }
        }
        // livet på tomten: trädgårdsmöbler på uteplatsen, ibland en studsmatta, en parasoll eller en lekstuga
        const ga = (u, d) => [Fb.o[0] + tt[0] * u + ut[0] * d, Fb.o[2] + tt[2] * u + ut[2] * d], rl = frö(f.i * 17 + 5);
        const TRAM = new THREE.Color('#2f3133'), RAM = [new THREE.Color('#2f6b45'), new THREE.Color('#2b4f7a'), new THREE.Color('#3a3c3e')][f.i % 3];
        const MOB = [new THREE.Color('#7a5a3c'), new THREE.Color('#3b3e40'), new THREE.Color('#e6e3db')][Math.floor(rl() * 3)];
        const skiva = (cx, cz, r, y, col, seg = 18) => { for (let k = 0; k < seg; k++) { const a1 = k / seg * 6.283, a2 = (k + 1) / seg * 6.283; quad(B.detalj, [[cx, y, cz], [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r], [cx + Math.cos(a2) * r, y, cz + Math.sin(a2) * r], [cx + Math.cos(a2) * r, y, cz + Math.sin(a2) * r]], [0, 1, 0], null, col); } };
        const ring = (cx, cz, r, y, h, col, seg = 18) => { for (let k = 0; k < seg; k++) { const a1 = k / seg * 6.283, a2 = (k + 1) / seg * 6.283, p1 = [cx + Math.cos(a1) * r, cz + Math.sin(a1) * r], p2 = [cx + Math.cos(a2) * r, cz + Math.sin(a2) * r], nm = [Math.cos((a1 + a2) / 2), 0, Math.sin((a1 + a2) / 2)]; quad(B.detalj, [[p1[0], y, p1[1]], [p2[0], y, p2[1]], [p2[0], y + h, p2[1]], [p1[0], y + h, p1[1]]], nm, null, col); quad(B.detalj, [[p1[0], y, p1[1]], [p2[0], y, p2[1]], [p2[0], y + h, p2[1]], [p1[0], y + h, p1[1]]], nm.map(q => -q), null, col); } };
        {
          const [cx, cz] = ga(Fb.L * 0.3, 2.2);
          if (fri(cx, cz)) {
            lada(B.detalj, cx - 0.8, cx + 0.8, 0.68, 0.74, cz - 0.45, cz + 0.45, MOB, '');  lada(B.detalj, cx - 0.06, cx + 0.06, 0, 0.68, cz - 0.06, cz + 0.06, MOB, 'u');
            for (const [ox, oz] of [[-0.45, -0.8], [0.45, -0.8], [-0.45, 0.8], [0.45, 0.8]]) { const sx = cx + ox, sz = cz + oz, bk = oz > 0 ? 0.2 : -0.2; lada(B.detalj, sx - 0.22, sx + 0.22, 0, 0.46, sz - 0.22, sz + 0.22, MOB, 'u'); lada(B.detalj, sx - 0.22, sx + 0.22, 0.46, 0.95, sz + bk - 0.03, sz + bk + 0.03, MOB, 'u'); }
            if (rl() < 0.45) { lada(B.detalj, cx - 0.025, cx + 0.025, 0.74, 2.2, cz - 0.025, cz + 0.025, TRAM, 'u'); skiva(cx, cz, 1.25, 2.2, [new THREE.Color('#e9e2cf'), new THREE.Color('#9b3b2f'), new THREE.Color('#4c6a58')][f.i % 3], 12); }
          }
        }
        if (rl() < 0.4) {
          const [cx, cz] = ga(Fb.L * 0.78, av - 2.0);
          if (fri(cx, cz) && fri(cx + 1.6, cz) && fri(cx - 1.6, cz)) {
            for (let k = 0; k < 4; k++) { const a1 = k / 4 * 6.283 + 0.4, lx = cx + Math.cos(a1) * 1.5, lz = cz + Math.sin(a1) * 1.5; lada(B.detalj, lx - 0.03, lx + 0.03, 0, 0.82, lz - 0.03, lz + 0.03, RAM, 'u'); }
            ring(cx, cz, 1.55, 0.78, 0.1, RAM); skiva(cx, cz, 1.35, 0.84, TRAM); skiva(cx, cz, 1.6, 0.885, RAM);
            skiva(cx, cz, 1.35, 0.89, TRAM);
          }
        } else if (rl() < 0.3) {   // lekstuga
          const [cx, cz] = ga(Fb.L * 0.8, av - 1.6);
          if (fri(cx, cz)) { const LK = new THREE.Color(['#b8342a', '#e3cf8a', '#8fa9b8'][f.i % 3]); lada(B.detalj, cx - 0.75, cx + 0.75, 0, 1.3, cz - 0.6, cz + 0.6, LK, 'u'); lada(B.detalj, cx - 0.85, cx + 0.85, 1.3, 1.42, cz - 0.7, cz + 0.7, new THREE.Color('#33363a'), ''); lada(B.detalj, cx - 0.25, cx + 0.25, 0.0, 0.95, cz - 0.62, cz - 0.6, VITKARM, 'u'); }
        }
      }
      yield;
    }
    function i0(fi, k) { return fi * 5 + k; }
    // materialen: putsfoto tonat (hörnfärgen = husets kartfärg), plåttak, karta-stilens färgmaterial för detaljerna, glas med kvällsljus
    // putsfasaderna; rödbruna/orange hus blir tegel: stenar 25 × 7,5 cm i förband, ljusgrå fogar, tonvariation (uv i meter)
    const putsM = luft(texMaterial(THREE, 'puts', { renderer, meter: 2.4, ton: '#ffffff', k: 0.55, nor: 0.6, vertexColors: true, roughness: 0.9, envMapIntensity: 0.5 }), 'nara-hus-puts', sh => {
      sh.vertexShader = 'varying vec2 vTg;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vTg = uv;');
      sh.fragmentShader = 'varying vec2 vTg;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { float rad = floor( vTg.y / 0.075 ), bxx = vTg.x / 0.25 + 0.5 * mod( rad, 2.0 );
          vec2 bf = vec2( fract( bxx ), fract( vTg.y / 0.075 ) ), bw = fwidth( vec2( bxx, vTg.y / 0.075 ) );
          float fade = 1.0 - smoothstep( 0.3, 0.7, max( bw.x, bw.y ) );
          float fogT = max( 1.0 - smoothstep( 0.0, 0.1 + bw.x, bf.x ), 1.0 - smoothstep( 0.0, 0.15 + bw.y, bf.y ) ) * fade;
          float tegel = step( vColor.g * 1.25, vColor.r );
          float nn = fract( sin( dot( vec2( floor( bxx ), rad ), vec2( 12.9898, 78.233 ) ) ) * 43758.5 );
          vec3 tg = diffuseColor.rgb * vec3( 0.82, 0.72, 0.7 ) * ( 0.84 + 0.3 * nn * fade + 0.15 * ( 1.0 - fade ) );   // rödbrunt, inte platt orange
          diffuseColor.rgb = mix( diffuseColor.rgb, mix( tg, vec3( 0.36, 0.34, 0.31 ), fogT * 0.8 ), tegel ); }`);
    });
    const detM = luft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, envMapIntensity: 0.5 }), 'nara-det');
    // villornas lockpanel (målad, hörnfärgen = husets färg) och takpannor: ritade dukar, 1,2 m per ruta
    const PANEL = duk(256, 256, (x, w, h) => {
      x.fillStyle = '#e4e4e2'; x.fillRect(0, 0, w, h);
      const r = frö(77);
      for (let i = 0; i < 6; i++) {
        const x0 = i * w / 6, bw = w / 6;
        x.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.04})`; x.fillRect(x0, 0, bw, h);                      // brädornas ton
        for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(255,255,255,${r() * 0.05})`; x.fillRect(x0 + r() * bw, 0, 1 + r() * 2, h); }   // ådring genom färgen
        x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(x0 + bw - 5, 0, 5, h);                                 // skugga vid locket
        x.fillStyle = '#f2f2f0'; x.fillRect(x0 + bw - 13, 0, 9, h);                                        // locket
        x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(x0 + bw - 13, 0, 2, h);
      }
    });
    PANEL.repeat.set(1 / 1.2, 1 / 1.2);
    const TEGEL = duk(256, 256, (x, w, h) => {
      x.fillStyle = '#cfcfcd'; x.fillRect(0, 0, w, h);
      const r = frö(91), rader = 4, per = 4, rh = h / rader, pw = w / per;
      for (let j = 0; j < rader; j++) for (let i = -1; i <= per; i++) {
        const x0 = i * pw + (j % 2) * pw / 2, y0 = j * rh, l = 0.82 + r() * 0.16;
        const g = x.createLinearGradient(0, y0, 0, y0 + rh); g.addColorStop(0, `rgb(${235 * l | 0},${235 * l | 0},${232 * l | 0})`); g.addColorStop(0.8, `rgb(${205 * l | 0},${205 * l | 0},${202 * l | 0})`); g.addColorStop(1, 'rgb(90,90,90)');
        x.fillStyle = g; x.fillRect(x0 + 1, y0, pw - 2, rh);
        x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(x0 + pw * 0.5 - 1, y0, 2, rh * 0.9);              // pannans våg
        x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(x0, y0, 2, rh);
      }
    });
    TEGEL.repeat.set(1 / 1.2, 1 / 1.2);
    const panelM = luft(new THREE.MeshStandardMaterial({ map: PANEL, bumpMap: PANEL, bumpScale: 1.2, vertexColors: true, roughness: 0.82, envMapIntensity: 0.45 }), 'panel');
    const tegelM = luft(new THREE.MeshStandardMaterial({ map: TEGEL, bumpMap: TEGEL, bumpScale: 1.5, vertexColors: true, roughness: 0.78, envMapIntensity: 0.4 }), 'tegel');
    yield;
    GLAS = new THREE.MeshStandardMaterial({ map: glasAtlas(false), emissiveMap: glasAtlas(true), emissive: 0xffb86a, emissiveIntensity: 0, roughness: 0.12, metalness: 0.35, envMapIntensity: 1.1 });
    KB.naraMat = [putsM, panelM, tegelM, detM, GLAS];
    natt(NATT);
    yield;
    const g = new THREE.Group(); g.name = 'karta-nara-hus';
    for (const [b2, m, nm] of [[B.vagg, putsM, 'nara-hus-vagg'], [B.panel, panelM, 'nara-hus-panel'], [B.tak, tegelM, 'nara-hus-tak'], [B.detalj, detM, 'nara-hus-detalj'], [B.glas, GLAS, 'nara-hus-glas'], [B.rack, rackGlas(), 'nara-hus-rack']]) { const o = yield* natAvG(b2, m, nm, !/glas|rack/.test(nm)); if (o) g.add(o); yield; }
    KB.lagg(g);
  }
  // ---- paviljongen/kaféet ytterst på udden: sockel, glasfasad med poster och tvärposter, dörr med handtag,
  // platt tak med 0,9 m utsprång och vit vindskiva, trädäck mot vattnet med räcke, bord, stolar och två parasoller ----
  function paviljong(f, P, N, quad, lada, B) {
    const M = KB.ram.meter, KARM = new THREE.Color('#2f3439'), SOCK = new THREE.Color('#8f918e'), VIT = new THREE.Color('#efeeea'), TAKF = new THREE.Color('#585d62');
    const TRA = new THREE.Color('#8c6a48'), STOL = new THREE.Color('#33373b'), BORD = new THREE.Color('#e6e4de'), PARA = new THREE.Color('#ece6d6'), ROR = new THREE.Color('#6a6f73'), VAGG = new THREE.Color('#f1efea');
    // vattensidan: den sida där marken tar slut först
    const sid = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([sx, sz]) => { let d = 0; for (; d < 30; d += 1.5) { const q = P(sx * (f.w / 2 + d), 0, sz * (f.d / 2 + d)); if (!PAAND.land(q[0], q[2])) break; } return d; });
    const vs = sid.indexOf(Math.min(...sid)), a = [0, Math.PI, Math.PI / 2, -Math.PI / 2][vs], ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a));
    const rl = v => [v[0] * ca + v[2] * sa, v[1], -v[0] * sa + v[2] * ca];
    const tvar = vs >= 2, Wp = Math.max((tvar ? f.d : f.w) / 2, 4), Dp = Math.max((tvar ? f.w : f.d) / 2, 2.6);
    const Q = (Bk, q, n, uv, col) => quad(Bk, q.map(rl), rl(n), uv, col);
    const L = (Bk, x0, x1, ya, yb, z0, z1, col) => { const p0 = rl([x0, 0, z0]), p1 = rl([x1, 0, z1]); lada(Bk, Math.min(p0[0], p1[0]), Math.max(p0[0], p1[0]), ya, yb, Math.min(p0[2], p1[2]), Math.max(p0[2], p1[2]), col); };
    const yS = 0.3, yT = 3.4, yD = 0.24, yG = yT - 0.12;
    L(B.detalj, -Wp - 0.08, Wp + 0.08, -0.3, yS, -Dp - 0.08, Dp + 0.08, SOCK);                                          // sockel
    // bakvägg (puts) och glasade sidor: front (+z) och gavlarna (±x)
    Q(B.vagg, [[Wp, yS, -Dp], [-Wp, yS, -Dp], [-Wp, yT, -Dp], [Wp, yT, -Dp]], [0, 0, -1], [[0, 0], [2 * Wp, 0], [2 * Wp, yT], [0, yT]], VAGG);
    const glasa = (o, t, nr, Lx, dorr) => {   // o: vänstra hörnet, t: riktning, nr: utåt; poster var ~1,2 m
      const pt = (u, y, ut) => [o[0] + t[0] * u + nr[0] * ut, y, o[2] + t[2] * u + nr[2] * ut];
      const fq = (Bk, u0, u1, ya, yb, ut, col, uv) => Q(Bk, [pt(u0, ya, ut), pt(u1, ya, ut), pt(u1, yb, ut), pt(u0, yb, ut)], nr, uv || null, col);
      fq(B.glas, 0, Lx, yS, yG, -0.06, Cv0, [[0.004, 0], [0.246, 0], [0.246, 1], [0.004, 1]]);
      const np = Math.max(2, Math.round(Lx / 1.2)), sp = Lx / np;
      for (let k = 0; k <= np; k++) { const u = k * sp, b = k === 0 || k === np ? 0.1 : 0.05; fq(B.detalj, Math.max(0, u - b), Math.min(Lx, u + b), yS, yG, 0.0, KARM); }
      for (const [ya, yb] of [[yS, yS + 0.12], [2.45, 2.52], [yG - 0.06, yG]]) fq(B.detalj, 0, Lx, ya, yb, 0.005, KARM);
      if (dorr) {   // dubbeldörr i mitten med ram och handtag
        const um = Lx / 2;
        for (const [u0, u1] of [[um - 1.0, um - 0.92], [um - 0.04, um + 0.04], [um + 0.92, um + 1.0]]) fq(B.detalj, u0, u1, yS, 2.45, 0.01, KARM);
        for (const s2 of [-1, 1]) fq(B.detalj, um + s2 * 0.12 - 0.02, um + s2 * 0.12 + 0.02, 0.95, 1.65, 0.06, ROR);
      }
    };
    const Cv0 = new THREE.Color(1, 1, 1);
    glasa([-Wp, 0, Dp], [1, 0, 0], [0, 0, 1], 2 * Wp, true);
    glasa([Wp, 0, Dp], [0, 0, -1], [1, 0, 0], 2 * Dp, false);
    glasa([-Wp, 0, -Dp], [0, 0, 1], [-1, 0, 0], 2 * Dp, false);
    L(B.detalj, -Wp, Wp, yG, yT, -Dp, Dp, VIT);                                                                           // överliggare runt om
    // taket: skiva med 0,9 m utsprång, vit vindskiva, takduk ovanpå, stuprör i bakhörnen
    L(B.detalj, -Wp - 0.9, Wp + 0.9, yT, yT + 0.38, -Dp - 0.9, Dp + 0.9, VIT);
    Q(B.detalj, [[-Wp - 0.75, yT + 0.385, -Dp - 0.75], [Wp + 0.75, yT + 0.385, -Dp - 0.75], [Wp + 0.75, yT + 0.385, Dp + 0.75], [-Wp - 0.75, yT + 0.385, Dp + 0.75]], [0, 1, 0], [[0, 0], [2 * Wp, 0], [2 * Wp, 2 * Dp], [0, 2 * Dp]], TAKF);
    for (const sx of [-1, 1]) L(B.detalj, sx * (Wp + 0.55) - 0.05, sx * (Wp + 0.55) + 0.05, 0, yT, -Dp - 0.55 - 0.05, -Dp - 0.55 + 0.05, ROR);
    // trädäcket mot vattnet, med räcke längs kanten och trappsteg upp
    const z0 = Dp + 0.08, z1 = Dp + 4.6, x0 = -Wp - 1.6, x1 = Wp + 1.6;
    L(B.detalj, x0, x1, -0.4, yD, z0, z1, TRA);
    for (let z = z0 + 0.15; z < z1; z += 0.15) Q(B.detalj, [[x0, yD + 0.002, z], [x1, yD + 0.002, z], [x1, yD + 0.002, z + 0.012], [x0, yD + 0.002, z + 0.012]], [0, 1, 0], null, STOL);   // springor
    for (let x = x0 + 0.05; x <= x1; x += 1.5) L(B.detalj, x - 0.04, x + 0.04, yD, yD + 1.0, z1 - 0.1, z1 - 0.02, KARM);
    L(B.detalj, x0, x1, yD + 0.96, yD + 1.02, z1 - 0.12, z1, KARM);
    L(B.detalj, x0, x1, yD + 0.45, yD + 0.48, z1 - 0.08, z1 - 0.05, KARM);
    // bord med två stolar var, och parasoller över två av dem
    const yB = yD, stol = (cx, cz, s2) => { L(B.detalj, cx - 0.21, cx + 0.21, yB + 0.43, yB + 0.47, cz - 0.21, cz + 0.21, STOL); L(B.detalj, cx - 0.21, cx + 0.21, yB + 0.47, yB + 0.9, cz + s2 * 0.19, cz + s2 * 0.23, STOL); L(B.detalj, cx - 0.03, cx + 0.03, yB, yB + 0.43, cz - 0.03, cz + 0.03, STOL); };
    const bordP = [[-Wp * 0.6, Dp + 1.6], [Wp * 0.6, Dp + 1.6], [-Wp * 0.6, Dp + 3.4], [Wp * 0.6, Dp + 3.4], [0, Dp + 3.4]];
    bordP.forEach(([cx, cz], k) => {
      L(B.detalj, cx - 0.38, cx + 0.38, yB + 0.72, yB + 0.76, cz - 0.38, cz + 0.38, BORD); L(B.detalj, cx - 0.03, cx + 0.03, yB, yB + 0.72, cz - 0.03, cz + 0.03, ROR);
      stol(cx, cz - 0.65, -1); stol(cx, cz + 0.65, 1);
      if (k === 2 || k === 3) {   // parasoll: stång och en låg pyramid (båda sidor)
        L(B.detalj, cx - 0.025, cx + 0.025, yB + 0.76, yB + 2.45, cz - 0.025, cz + 0.025, BORD);
        const top = [cx, yB + 2.65, cz], r = 1.35, y0 = yB + 2.2, hr = [[cx - r, y0, cz - r], [cx + r, y0, cz - r], [cx + r, y0, cz + r], [cx - r, y0, cz + r]];
        for (let e = 0; e < 4; e++) {
          const A = rl(hr[e]), Bq = rl(hr[(e + 1) % 4]), T = rl(top), Pw = v => P(...v);
          const nn = N(...rl([[0, 0.8, -0.6], [0.6, 0.8, 0], [0, 0.8, 0.6], [-0.6, 0.8, 0]][e]));
          tri3(B.detalj, Pw(A), Pw(T), Pw(Bq), nn, [0, 0], [0, 0], [0, 0], PARA);
          tri3(B.detalj, Pw(A), Pw(Bq), Pw(T), nn.map(q => -q), [0, 0], [0, 0], [0, 0], PARA);
        }
      }
    });
    KB.dorrar.push({ p: P(...rl([0, 0, Dp + 4.8])), n: N(...rl([0, 0, 1])), paviljong: true });
  }

  // glasets atlas: fyra rutor (tänt fönster, mörkt fönster, dörr, dörr med tänt glas); glod = kvällens ljuskarta
  function glasAtlas(glod) {
    return duk(512, 256, (x, w, h) => {
      const cw = w / 4;
      for (let k = 0; k < 4; k++) {
        const x0 = k * cw, dorr = k >= 2;
        if (glod) {
          x.fillStyle = '#000'; x.fillRect(x0, 0, cw, h);
          if (k === 0) { x.fillStyle = '#ffc47a'; x.fillRect(x0 + 6, 6, cw - 12, h - 12); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(x0 + 6, 6, 16, h - 12); }
          if (k === 3) { x.fillStyle = '#ffb468'; x.fillRect(x0 + 34, 26, cw - 68, h * 0.42); }
          continue;
        }
        if (!dorr) {
          const gl = x.createLinearGradient(x0, 0, x0 + cw * 0.4, h); gl.addColorStop(0, '#9fb5c4'); gl.addColorStop(0.42, '#3e5262'); gl.addColorStop(1, '#22303b');
          x.fillStyle = gl; x.fillRect(x0, 0, cw, h);
          x.fillStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.moveTo(x0, 0); x.lineTo(x0 + cw * 0.7, 0); x.lineTo(x0, h * 0.55); x.fill();
          x.fillStyle = k ? 'rgba(220,214,200,.32)' : 'rgba(240,226,200,.42)'; x.fillRect(x0 + 6, 6, 16, h - 12); x.fillRect(x0 + cw - 22, 6, 16, h - 12);   // gardiner
          x.fillStyle = '#3c4247'; x.fillRect(x0, 0, cw, 6); x.fillRect(x0, h - 6, cw, 6); x.fillRect(x0, 0, 6, h); x.fillRect(x0 + cw - 6, 0, 6, h);
          x.fillRect(x0 + cw / 2 - 3, 0, 6, h);                         // mittpost
          x.fillRect(x0, h * 0.3, cw, 4);                                // tvärpost
        } else {
          x.fillStyle = k === 2 ? '#40484f' : '#5a4636'; x.fillRect(x0, 0, cw, h);
          for (let i = 0; i < cw; i += 8) { x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(x0 + i, 0, 2, h); }
          const gl = x.createLinearGradient(x0, 26, x0 + cw, h * 0.5); gl.addColorStop(0, '#8ea5b4'); gl.addColorStop(1, '#2b3945');
          x.fillStyle = gl; x.fillRect(x0 + 34, 26, cw - 68, h * 0.42);
          x.fillStyle = '#c9ccce'; x.fillRect(x0 + cw - 30, h * 0.55, 18, 5);   // handtag
        }
      }
    });
  }

  // ---- steg: kartans instansade hus (alla utom de närmaste), karta-stil.js ----
  function* kartHus() {
    if (!KB.former) return;
    const hus = byggKartHus(THREE, KB.stil, KB.modell.hus, KB.ram, { filter: (e, i) => !KB.former[i].bort && !KB.naraHus.has(i) });
    // fjärran hus (de närmaste har egen detaljerad modell): takkanten med ett material i stället för sex, och dörrar,
    // nockplåt och hängrännor (under en bildpunkt på det avståndet) utelämnas – sparar åtta ritanrop
    hus.mesher.forEach(m => {
      if (m.name === 'karta-platt-tak') m.material = KB.stil.mat.plattTak;
      if (['karta-dorr', 'karta-nockplat', 'karta-hangranna', 'karta-kontaktskugga', 'karta-staket', 'karta-altan', 'karta-hack', 'karta-sockel'].includes(m.name)) { m.dispose?.(); return; }
      m.matrixAutoUpdate = false; m.frustumCulled = true; if (m.count) KB.lagg(m);
    });
    KB.antalHus = hus.former.length + KB.naraHus.size;
    yield;
  }

  // ---- steg: kantsten (granit, 12 cm, fasad), trottoar i ljusa betongplattor och infarter, inom 150 m ----
  // Nivåkurvan 2,5 m in i kartans gatustråk (kartKlass) spåras (marching squares), slätas (Chaikin) och läggs om var
  // 1,4 m; ett tvärsnitt dras längs den: kantstenens framsida mot gatan, fasen, ovansidan, trottoaren och en kjol ned i
  // marken. Från de närmaste husens dörrar går en plattlagd infart till gatan, och kantstenen sänks där.
  function* kartKantsten() {
    if (!KB.klass || !KB.markY) return;
    const MY = KB.gridY || KB.markY;
    const TRADN = (KB.modell.trad || []).map(t => { const [x, z] = KB.PL.lok(t[0], t[1]); return [x, z, Math.max(1.8, (t[2] || 3) * KB.PL.m)]; }).filter(([x, z]) => avst(x, z) < 260);   // kartans träd (växterna planteras ur dem)
    const { PL } = KB, { f, gata, w, h } = KB.klass, RK = 230, [cbx, cby] = PL.karta(MITT[0], MITT[1]), rbp = RK / PL.m + 4;
    const i0 = Math.max(0, Math.floor(cbx - rbp)), i1 = Math.min(w - 2, Math.ceil(cbx + rbp)), j0 = Math.max(0, Math.floor(cby - rbp)), j1 = Math.min(h - 2, Math.ceil(cby + rbp));
    const V = (i, j) => f(i + 0.5, j + 0.5);
    const pts = new Map(), adj = new Map(), seg = [];
    const pnt = (id, x, y) => { if (!pts.has(id)) pts.set(id, [x, y]); };
    let tq = performance.now();   // (bitarna hålls korta: yield efter ~15 ms)
    const kant = (id, s2) => { if (!adj.has(id)) adj.set(id, []); adj.get(id).push(s2); };
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1);
        if ((a > 0) === (b > 0) && (b > 0) === (c > 0) && (c > 0) === (d > 0)) continue;
        const e = [];
        const tq = (u, v) => u / (u - v);
        if ((a > 0) !== (b > 0)) { const id = (j * w + i) * 2; pnt(id, i + 0.5 + tq(a, b), j + 0.5); e[0] = id; }
        if ((b > 0) !== (c > 0)) { const id = (j * w + i + 1) * 2 + 1; pnt(id, i + 1.5, j + 0.5 + tq(b, c)); e[1] = id; }
        if ((d > 0) !== (c > 0)) { const id = ((j + 1) * w + i) * 2; pnt(id, i + 0.5 + tq(d, c), j + 1.5); e[2] = id; }
        if ((a > 0) !== (d > 0)) { const id = (j * w + i) * 2 + 1; pnt(id, i + 0.5, j + 0.5 + tq(a, d)); e[3] = id; }
        const ks = e.map((v, k) => (v === undefined ? -1 : k)).filter(k => k >= 0);
        const par = ks.length === 2 ? [[ks[0], ks[1]]] : ((a + b + c + d) / 4 > 0) === (a > 0) ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
        for (const [p1, p2] of par) { const sI = seg.length; seg.push([e[p1], e[p2]]); kant(e[p1], sI); kant(e[p2], sI); }
      }
      if (performance.now() - tq > 15) { yield; tq = performance.now(); }
    }
    // kedjor
    const anv = new Uint8Array(seg.length), kedjor = [];
    for (let s0 = 0; s0 < seg.length; s0++) {
      if (anv[s0]) continue;
      anv[s0] = 1; const ked = [seg[s0][0], seg[s0][1]];
      for (const rikt of [1, 0]) {
        for (;;) {
          const slut = rikt ? ked[ked.length - 1] : ked[0], nx = (adj.get(slut) || []).find(q => !anv[q]);
          if (nx === undefined) break;
          anv[nx] = 1; const [p1, p2] = seg[nx], ny = p1 === slut ? p2 : p1;
          if (rikt) ked.push(ny); else ked.unshift(ny);
        }
      }
      kedjor.push(ked.map(id => pts.get(id)));
      if (performance.now() - tq > 15) { yield; tq = performance.now(); }
    }
    yield;
    // Chaikin två gånger, till världen, omlagd var 1,4 m, delad där kurvan lämnar land eller kommer in i radens mark
    const radYta = (x, z) => x > -5 && x < W + 5 && z > ZG0 - 0.05 && z < ZK1 + 2;   // radhus-utes egen mark och körbana
    const okP = (x, z) => avst(x, z) < RK && !radYta(x, z) && !(x > -2.05 && x < W + 2.05 && z > ZG0 - 0.4 && z < ZK1 + 2) &&   // (radhus-utes kantsten tar vid i x −2)
       !framfor(x, z) && PAAND.land(x, z) && (() => { const [px, py] = PL.karta(x, z); return KB.strand(px, py) > 4; })();
    const linjer = [];
    for (let L0 of kedjor) {
      if (L0.length < 4) continue;
      if (performance.now() - tq > 15) { yield; tq = performance.now(); }
      for (let it = 0; it < 2; it++) { const L1 = [L0[0]]; for (let k = 0; k < L0.length - 1; k++) { const [ax, ay] = L0[k], [bx, by] = L0[k + 1]; L1.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]); } L1.push(L0[L0.length - 1]); L0 = L1; }
      const Wd = L0.map(([bx, by]) => PL.lok(bx, by));
      let acc = 0, cur = [];
      const flush = () => { if (cur.length > 4) linjer.push(cur); cur = []; };
      for (let k = 0; k < Wd.length; k++) {
        if (k) acc += Math.hypot(Wd[k][0] - Wd[k - 1][0], Wd[k][1] - Wd[k - 1][1]);
        if (k && acc < 1.4 && k < Wd.length - 1) continue;
        acc = 0; const [x, z] = Wd[k];
        if (okP(x, z)) cur.push([x, z]); else flush();
      }
      flush();
    }
    yield;
    // infarter: från dörren rakt ut tills gatustråket (trottoaren) nås
    const gatan = (x, z) => { const [px, py] = PL.karta(x, z); return gata(px, py); }, fv = (x, z) => { const [px, py] = PL.karta(x, z); return f(px, py); };
    const sank = [], B = buf(), Ci = new THREE.Color(0.36, 0.34, 0.31), lador = [];
    const STOLPE = new THREE.Color(0.16, 0.16, 0.16), BREV = ['#2d5b3c', '#e9e6dd', '#8a2a22', '#2f3e57', '#3a3c3e'].map(c => new THREE.Color(c));
    const quadW = (a, b, c, d, n, uv, col) => {
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], kr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (kr[0] * n[0] + kr[1] * n[1] + kr[2] * n[2] >= 0) { tri3(B, a, b, c, n, uv[0], uv[1], uv[2], col); tri3(B, a, c, d, n, uv[0], uv[2], uv[3], col); }
      else { tri3(B, a, c, b, n, uv[0], uv[2], uv[1], col); tri3(B, a, d, c, n, uv[0], uv[3], uv[2], col); }
    };
    for (const dr of KB.dorrar || []) {
      const [dx, , dz] = dr.p, nl = Math.hypot(dr.n[0], dr.n[2]), nx = dr.n[0] / nl, nz = dr.n[2] / nl;
      if (avst(dx, dz) > RK) continue;
      let s1 = -1, s2 = -1;
      for (let st = 0; st < 28; st += 0.4) { const x = dx + nx * st, z = dz + nz * st; if (!PAAND.land(x, z)) break; if (s1 < 0 && gatan(x, z)) s1 = st; if (s1 >= 0 && fv(x, z) > 0) { s2 = st; break; } if (s1 >= 0 && st - s1 > 8) break; }
      if (s1 < 0) continue;
      const tx = -nz, tz = nx, bw = dr.paviljong ? 1.3 : 1.4, sl = Math.max(0.05, s1 + 0.3), N1 = Math.max(1, Math.ceil(sl / 2));
      for (let k = 0; k < N1; k++) {   // i bitar om 2 m så att den följer markens höjd
        const sa = k * sl / N1, sb = (k + 1) * sl / N1, pa = [dx + nx * sa, dz + nz * sa], pb = [dx + nx * sb, dz + nz * sb];
        const ya = MY(...pa) + 0.035, yb = MY(...pb) + 0.035;
        quadW([pa[0] - tx * bw, ya, pa[1] - tz * bw], [pa[0] + tx * bw, ya, pa[1] + tz * bw], [pb[0] + tx * bw, yb, pb[1] + tz * bw], [pb[0] - tx * bw, yb, pb[1] - tz * bw], [0, 1, 0],
          [[pa[0] - tx * bw, pa[1] - tz * bw], [pa[0] + tx * bw, pa[1] + tz * bw], [pb[0] + tx * bw, pb[1] + tz * bw], [pb[0] - tx * bw, pb[1] - tz * bw]], Ci);
      }
      if (s2 >= 0) sank.push([dx + nx * s2, dz + nz * s2]);
      if (!dr.paviljong && s1 > 7 && slump(Math.round(dx * 3.1 + dz * 5.7)) < 0.7) {   // bil på uppfarten
        const sc = Math.min(s1 - 3.0, 4.2), cx = dx + nx * sc, cz = dz + nz * sc;
        (KB.bilar = KB.bilar || []).push([cx, MY(cx, cz) + 0.035, cz, Math.atan2(nx, nz) + (slump(dx) < 0.5 ? Math.PI : 0)]);
      }
      if (!dr.paviljong) {   // brevlåda på stolpe vid infartens ände, på tomtsidan av trottoaren
        const mx = dx + nx * Math.max(0.3, s1 - 0.5) + tx * (bw + 0.45), mz = dz + nz * Math.max(0.3, s1 - 0.5) + tz * (bw + 0.45), my = MY(mx, mz), rot = Math.atan2(nx, nz);
        if (fv(mx, mz) > -0.4) { /* (aldrig på körbanan) */ } else
        lador.push([mx, my, mz, rot, 0.07, 1.0, 0.07, STOLPE], [mx - nx * 0.12, my + 1.0, mz - nz * 0.12, rot, 0.32, 0.24, 0.45, BREV[Math.floor(slump(Math.round(dx * 7 + dz * 13)) * BREV.length)]]);
      }
    }
    yield;
    // tvärsnittet längs varje linje
    const GRANIT = new THREE.Color(0.3, 0.305, 0.31), GRANIT2 = new THREE.Color(0.24, 0.245, 0.25), TROTTF = new THREE.Color(0.25, 0.246, 0.236), KJOL = new THREE.Color(0.3, 0.3, 0.29);
    let nLin = 0, nLykt = 0; const LYKTA = new THREE.Color(0.13, 0.135, 0.14), LJUS = new THREE.Color(1.0, 0.96, 0.85);
    for (const L of linjer) {
      const n = L.length, Np = [], Hs = [], Gs = [], S = [0], PWs = [];
      for (let k = 0; k < n; k++) {
        const a = L[Math.max(0, k - 1)], b = L[Math.min(n - 1, k + 1)], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1;
        let nx = -tz / tl, nz = tx / tl;
        if (fv(L[k][0] + nx * 0.6, L[k][1] + nz * 0.6) > fv(L[k][0] - nx * 0.6, L[k][1] - nz * 0.6)) { nx = -nx; nz = -nz; }   // n pekar mot trottoaren
        Np.push([nx, nz]); Hs.push(MY(L[k][0], L[k][1]));
        PWs.push(fv(L[k][0] + nx * 1.7, L[k][1] + nz * 1.7) > -TROTT + 0.3 ? TROTT - 0.15 : 0.85);   // gatans trottoar resp. ytans kantremsa
        Gs.push(sank.some(([sx, sz]) => Math.hypot(sx - L[k][0], sz - L[k][1]) < 2.2) ? 0.22 : 1);
        if (k) S.push(S[k - 1] + Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1]));
      }
      const V3 = (k, o, dy) => { if (o < 0) o = PWs[k]; return [L[k][0] + Np[k][0] * o, Hs[k] + dy, L[k][1] + Np[k][1] * o]; };
      // gatlyktor på trottoarens yttre kant var 30:e meter (bara längs riktiga gator, inte infarter eller ytor)
      for (let k = 0, nast = 8; k < n; k++) {
        if (S[k] < nast) continue; nast = S[k] + 30;
        if (PWs[k] < 1 || Gs[k] < 1 || S[n - 1] < 40 || S[k] < 6 || S[n - 1] - S[k] < 6) continue;
        { // bara på en riktig trottoar: bakom den gräs (ingen ö mellan två gator), inte sand eller strand, ingen korsning intill
          const bx = L[k][0] + Np[k][0] * (PWs[k] + 2.5), bz = L[k][1] + Np[k][1] * (PWs[k] + 2.5), [qx, qy] = PL.karta(bx, bz);
          if (fv(bx, bz) > -TROTT - 0.5 || KB.strand(qx, qy) < 8) continue;
          const sx = L[k][0] - Np[k][0] * 12, sz = L[k][1] - Np[k][1] * 12; if (fv(sx, sz) < 0) { /* smal gata: ok */ }
          let kors = false; for (const d of [-8, 8]) { const tx = L[Math.max(0, Math.min(n - 1, k + Math.sign(d) * 4))]; if (fv(tx[0] + Np[k][0] * 3, tx[1] + Np[k][1] * 3) > -0.5) kors = true; } if (kors) continue;
        }
        const o = PWs[k] - 0.35, lx = L[k][0] + Np[k][0] * o, lz = L[k][1] + Np[k][1] * o, ly = Hs[k] + 0.12, rot = Math.atan2(-Np[k][0], -Np[k][1]);
        if (radYta(lx, lz) || lador.length > 4000 || TRADN.some(([tx2, tz2, tr]) => Math.hypot(tx2 - lx, tz2 - lz) < tr + 0.6)) continue;   // (ingen lykta i en trädkrona)
        (KB.lyktor = KB.lyktor || []).push([Math.round(lx * 100) / 100, Math.round(lz * 100) / 100]);   // (för växterna: inga träd i lyktornas ljus)
        lador.push([lx, ly, lz, rot, 0.13, 0.5, 0.13, LYKTA], [lx, ly, lz, rot, 0.09, 5.6, 0.09, LYKTA],
          [lx - Np[k][0] * 0.55, ly + 5.55, lz - Np[k][1] * 0.55, rot, 0.07, 0.07, 1.15, LYKTA],
          [lx - Np[k][0] * 1.05, ly + 5.42, lz - Np[k][1] * 1.05, rot, 0.26, 0.12, 0.55, LYKTA], [lx - Np[k][0] * 1.05, ly + 5.4, lz - Np[k][1] * 1.05, rot, 0.2, 0.03, 0.45, LJUS]);
        nLykt++;
      }
      for (let k = 0; k < n - 1; k++) {
        const g0 = Gs[k], g1 = Gs[k + 1], s0 = S[k], s1 = S[k + 1];
        const nU = [-(Np[k][0] + Np[k + 1][0]) / 2, 0, -(Np[k][1] + Np[k + 1][1]) / 2], nO = nU.map(q => -q), nF = [nU[0] * 0.7, 0.71, nU[2] * 0.7];
        const prof = [[0, -0.22, 0, 0.10], [0, 0.10, 0.03, 0.13], [0.03, 0.13, 0.15, 0.13], [0.15, 0.125, -1, 0.125], [-1, 0.125, -1, -0.22]];   // −1: trottoarens bredd i punkten
        const col = [GRANIT2, GRANIT, GRANIT, TROTTF, KJOL], nor = [nU, nF, [0, 1, 0], [0, 1, 0], nO];
        prof.forEach(([oa, ya, ob, yb], q) => {
          const h0a = ya > 0 ? ya * g0 : ya, h0b = yb > 0 ? yb * g0 : yb, h1a = ya > 0 ? ya * g1 : ya, h1b = yb > 0 ? yb * g1 : yb;
          const A = V3(k, oa, h0a), Bq = V3(k + 1, oa, h1a), C = V3(k + 1, ob, h1b), D2 = V3(k, ob, h0b);
          const uv = q >= 2 && q <= 3 ? [[A[0], A[2]], [Bq[0], Bq[2]], [C[0], C[2]], [D2[0], D2[2]]] : [[s0, h0a], [s1, h1a], [s1, h1b], [s0, h0b]];
          quadW(A, Bq, C, D2, nor[q], uv, col[q]);
        });
      }
      ++nLin; if (performance.now() - tq > 15) { yield; tq = performance.now(); }
    }
    const mat = luft(texMaterial(THREE, 'marksten', { renderer, meter: 1.0, ton: '#ffffff', k: 0.55, nor: 0.5, vertexColors: true, roughness: 0.85, envMapIntensity: 0.3 }), 'kantsten');
    const o = natAv(B, mat, 'karta-kantsten', false); if (o) KB.lagg(o);
    yield;
    // målade mittlinjer (3 m streck, 9 m mellanrum) på gator från 6 m bredd, brevlådorna: ett nät med hörnfärg
    const BL = buf(), VIT = new THREE.Color(0.86, 0.86, 0.84), up = [0, 1, 0];
    const lq = (a, b, c, d, col) => { tri3(BL, a, c, b, up, [0, 0], [0, 0], [0, 0], col); tri3(BL, a, d, c, up, [0, 0], [0, 0], [0, 0], col); };
    let nStreck = 0;
    for (const v of KB.klass.vagar || []) {
      if (v.b < 6) continue;
      const P = []; for (let k = 0; k < v.p.length; k += 2) P.push(PL.lok(v.p[k], v.p[k + 1]));
      const Sx = [0]; for (let k = 1; k < P.length; k++) Sx.push(Sx[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
      const Ltot = Sx[Sx.length - 1], at = sv => { let k = 1; while (k < P.length - 1 && Sx[k] < sv) k++; const t = (sv - Sx[k - 1]) / Math.max(1e-6, Sx[k] - Sx[k - 1]); return [P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t]; };
      for (let s0 = 9; s0 + 3 < Ltot - 9; s0 += 12) {
        const pa = at(s0), pb = at(s0 + 3), mx = (pa[0] + pb[0]) / 2, mz = (pa[1] + pb[1]) / 2;
        if (avst(mx, mz) > RK + 30 || radYta(mx, mz) || fv(mx, mz) < 1.5) continue;
        const dx = pb[0] - pa[0], dz = pb[1] - pa[1], l = Math.hypot(dx, dz) || 1, ox = -dz / l * 0.06, oz = dx / l * 0.06;
        const ya = MY(...pa) + 0.03, yb = MY(...pb) + 0.03;
        lq([pa[0] - ox, ya, pa[1] - oz], [pa[0] + ox, ya, pa[1] + oz], [pb[0] + ox, yb, pb[1] + oz], [pb[0] - ox, yb, pb[1] - oz], VIT); nStreck++;
      }
      yield;
    }
    KB.lador = lador;   // (granskning: krockkontroll)
    for (const [x0, y0, z0, r, sx, sy, sz, col] of lador) {   // lådor (vridna runt y) för brevlådorna
      const c = Math.cos(r), s_ = Math.sin(r), P = (lx, ly, lz) => [x0 + lx * c + lz * s_, y0 + ly, z0 - lx * s_ + lz * c], N = (nx, nz) => [nx * c + nz * s_, 0, -nx * s_ + nz * c];
      const a = sx / 2, b = sz / 2, f4 = (q, n) => { tri3(BL, q[0], q[1], q[2], n, [0, 0], [0, 0], [0, 0], col); tri3(BL, q[0], q[2], q[3], n, [0, 0], [0, 0], [0, 0], col); };
      f4([P(-a, sy, -b), P(-a, sy, b), P(a, sy, b), P(a, sy, -b)], up);
      f4([P(-a, 0, b), P(a, 0, b), P(a, sy, b), P(-a, sy, b)], N(0, 1)); f4([P(a, 0, -b), P(-a, 0, -b), P(-a, sy, -b), P(a, sy, -b)], N(0, -1));
      f4([P(a, 0, b), P(a, 0, -b), P(a, sy, -b), P(a, sy, b)], N(1, 0)); f4([P(-a, 0, -b), P(-a, 0, b), P(-a, sy, b), P(-a, sy, -b)], N(-1, 0));
    }
    const mL = luft(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'gatudetalj');
    const oL = natAv(BL, mL, 'karta-gatudetalj', false); if (oL) KB.lagg(oL);
    STAT.kantsten = { linjer: linjer.length, infarter: (KB.dorrar || []).length, sankta: sank.length, streck: nStreck, lyktor: nLykt };
  }

  // ---- steg: bilar på villornas uppfarter (samma förenklade Volvo som radens parkering: 3d/bil-lod.bin), en instansad modell ----
  // ---- vägmärken: gatunamn, väjningsplikt vid T-korsningar, 30 km/h, P vid radens parkering, Lekande barn i villagatorna ----
  // Skyltarna ritas på canvas i hög upplösning (skarpa), sitter på grå stolpar 0,5 m in på trottoaren med underkanten ~2 m
  // upp och vänder sig mot trafiken som kommer (högertrafik: skylten på höger sida i färdriktningen).
  function* kartSkyltar() {
    if (!KB.klass || !KB.PL) return;
    const { PL } = KB, V = KB.klass.vagar.filter(v => !v.vand && v.p && v.p.length >= 4), MY = KB.gridY || KB.markY;
    const lok = v => { const P = []; for (let k = 0; k + 1 < v.p.length; k += 2) P.push(PL.lok(v.p[k], v.p[k + 1])); return P; };
    const L = V.map(lok), langd = P => P.reduce((a, p, i) => i ? a + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0);
    const avstLinje = (q, P) => { let m = 1e9; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dz)); } return m; };
    const S = 4;   // canvasens skala (px per cm-ish): 512 px skyltar
    const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); f(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    const RUND = (x, w, h, r) => { x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.closePath(); };
    const TEX = {
      vajning: tex(512, 512, (x, w) => { const tri = (m, c) => { x.beginPath(); x.moveTo(m, m * 0.9); x.lineTo(w - m, m * 0.9); x.lineTo(w / 2, w - m * 0.9 - 40); x.closePath(); x.fillStyle = c; x.fill(); };
        x.lineJoin = 'round'; tri(8, '#c8102e'); tri(70, '#ffd200'); }),
      fart30: tex(512, 512, (x, w) => { x.fillStyle = '#c8102e'; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 4, 0, 7); x.fill(); x.fillStyle = '#ffd200'; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 70, 0, 7); x.fill();
        x.fillStyle = '#111'; x.font = 'bold 230px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('30', w / 2, w / 2 + 12); }),
      p: tex(512, 512, (x, w) => { x.fillStyle = '#fff'; RUND(x, w, w, 40); x.fill(); x.fillStyle = '#0a5bb5'; x.save(); x.translate(18, 18); RUND(x, w - 36, w - 36, 28); x.fill(); x.restore();
        x.fillStyle = '#fff'; x.font = 'bold 380px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', w / 2, w / 2 + 20); }),
      barn: tex(512, 512, (x, w) => { const tri = (m, c) => { x.beginPath(); x.moveTo(w / 2, m); x.lineTo(w - m, w - m * 0.9 - 20); x.lineTo(m, w - m * 0.9 - 20); x.closePath(); x.fillStyle = c; x.fill(); };
        x.lineJoin = 'round'; tri(8, '#c8102e'); tri(66, '#ffd200');
        // två barn som springer (siluetter)
        x.fillStyle = '#111'; const barn = (cx, cy, s) => { x.beginPath(); x.arc(cx, cy - 62 * s, 15 * s, 0, 7); x.fill(); x.lineCap = 'round'; x.strokeStyle = '#111'; x.lineWidth = 17 * s;
          x.beginPath(); x.moveTo(cx, cy - 42 * s); x.lineTo(cx - 6 * s, cy + 4 * s); x.moveTo(cx - 6 * s, cy + 4 * s); x.lineTo(cx - 30 * s, cy + 40 * s); x.moveTo(cx - 6 * s, cy + 4 * s); x.lineTo(cx + 18 * s, cy + 22 * s); x.lineTo(cx + 22 * s, cy + 46 * s);
          x.moveTo(cx - 2 * s, cy - 32 * s); x.lineTo(cx - 30 * s, cy - 10 * s); x.moveTo(cx - 2 * s, cy - 32 * s); x.lineTo(cx + 26 * s, cy - 22 * s); x.stroke(); };
        barn(w / 2 - 50, 330, 1.25); barn(w / 2 + 62, 350, 1.0); }),
      bak: tex(64, 64, (x) => { x.fillStyle = '#8d9196'; x.fillRect(0, 0, 64, 64); }),
    };
    yield;   // (skyltarnas dukar är ritade; resten i egna steg)
    const namnTex = namn => tex(1024, 256, (x, w, h) => { x.fillStyle = '#fff'; RUND(x, w, h, 26); x.fill(); x.fillStyle = '#0a5bb5'; x.save(); x.translate(12, 12); RUND(x, w - 24, h - 24, 18); x.fill(); x.restore();
      x.fillStyle = '#fff'; x.font = 'bold 132px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 132; while (x.measureText(namn).width > w - 90 && fs > 60) { fs -= 6; x.font = `bold ${fs}px Arial, Helvetica, sans-serif`; } x.fillText(namn, w / 2, h / 2 + 6); });
    const STOLPE = luft(new THREE.MeshStandardMaterial({ color: '#8a8e92', roughness: 0.45, metalness: 0.6 }), 'stolpe'), BAK = luft(new THREE.MeshStandardMaterial({ color: '#8d9196', roughness: 0.6, metalness: 0.4 }), 'bak');
    const stolpG = new THREE.CylinderGeometry(0.03, 0.03, 1, 10), plan = new THREE.PlaneGeometry(1, 1);
    const grp = new THREE.Group(); grp.name = 'karta-vagmarken';
    const baksida = new Map(), bakFor = m => { if (!baksida.has(m)) { const src = m.image, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#8d9196'; x.fillRect(0, 0, c.width, c.height);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; baksida.set(m, new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.6, metalness: 0.4 })); } return baksida.get(m); };
    const framsida = new Map(), framFor = m => { if (!framsida.has(m)) framsida.set(m, new THREE.MeshStandardMaterial({ map: m, roughness: 0.42, metalness: 0.05, alphaTest: 0.5 })); return framsida.get(m); };
    const platS = (m, w, h, y, x, z, ry, dy = 0) => { const fr = new THREE.Mesh(plan, framFor(m));
      fr.scale.set(w, h, 1); fr.position.set(x, y + dy, z); fr.rotation.y = ry; grp.add(fr);
      const bk = new THREE.Mesh(plan, bakFor(m)); bk.scale.set(w * 0.98, h * 0.98, 1); bk.position.set(x - Math.sin(ry) * 0.012, y + dy, z - Math.cos(ry) * 0.012); bk.rotation.y = ry + Math.PI; grp.add(bk); };
    // skylt vid (x, z) som möter trafik som färdas i riktning (tx, tz); typer uppifrån och ned
    const satt = new Set(), antal = { vajning: 0, fart30: 0, p: 0, barn: 0, namn: 0 };
    const skylt = (x, z, tx, tz, typer) => {
      const nyckel = Math.round(x / 4) + ',' + Math.round(z / 4); if (satt.has(nyckel)) return false; satt.add(nyckel);
      const [px, py] = PL.karta(x, z); if (KB.klass.f(px, py) > -0.3 || KB.klass.f(px, py) < -2.4) return false;   // bara på trottoaren
      const y0 = MY(x, z), ry = Math.atan2(-tx, -tz);   // planets framsida (+z lokalt) vänd mot den mötande trafiken
      let y = y0 + 2.0, topp = y;
      for (const t of typer.slice().reverse()) {
        const [w, h] = t.namn ? [1.6, 0.4] : t === 'p' ? [0.64, 0.64] : t === 'vajning' ? [0.9, 0.9] : [0.75, 0.75];
        platS(t.namn ? namnTex(t.namn) : TEX[t], w, h, y + h / 2, x + tx * -0.04, z + tz * -0.04, ry);
        y += h + 0.06; topp = y; antal[t.namn ? 'namn' : t]++;
      }
      (STAT.skyltPos = STAT.skyltPos || []).push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(tx * 100) / 100, Math.round(tz * 100) / 100, typer.map(t => t.namn || t).join('+')]);
      const st = new THREE.Mesh(stolpG, STOLPE); st.scale.y = topp - y0 + 0.02; st.position.set(x, y0 + (topp - y0) / 2, z); grp.add(st);
      return true;
    };
    const vid = (P, s) => { let a = 0; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (a + l >= s) { const t = (s - a) / l; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t, (P[i][0] - P[i - 1][0]) / l, (P[i][1] - P[i - 1][1]) / l]; } a += l; } const n = P.length - 1, l = Math.hypot(P[n][0] - P[n - 1][0], P[n][1] - P[n - 1][1]) || 1; return [P[n][0], P[n][1], (P[n][0] - P[n - 1][0]) / l, (P[n][1] - P[n - 1][1]) / l]; };
    const NAMN = ['Strandvägen', 'Kajgatan', 'Båtvägen', 'Sjöviksvägen', 'Hamngatan', 'Uddvägen', 'Vassvägen', 'Bryggvägen'];
    const namnFor = new Map(); let nNamn = 0; const gatnamn = i => { if (V[i].rad) return 'Kajgatan'; if (!namnFor.has(i)) namnFor.set(i, NAMN[(nNamn++ + 2) % NAMN.length]); return namnFor.get(i); };
    // T-korsningar inom 220 m: den mindre gatans ände ligger i den större gatans mittlinje
    const korsn = [];
    for (let i = 0; i < L.length; i++) {
      const P = L[i]; if (i % 6 === 5) yield;
      if (V[i].b > 12) continue;   // (breda ytor som vändplatsen på udden får ingen väjningsskylt)
      for (const ande of [0, 1]) {
        const E = ande ? P[P.length - 1] : P[0]; if (avst(E[0], E[1]) > 220) continue;
        let bj = -1, bd = 1e9; L.forEach((Q, j) => { if (j === i) return; const d = avstLinje(E, Q); if (d < bd) { bd = d; bj = j; } });
        if (bj < 0 || bd > 2.5) continue;
        korsn.push({ i, j: bj, ande, d: avst(E[0], E[1]) });
      }
    }
    korsn.sort((a, b) => a.d - b.d);
    for (const k of korsn.slice(0, 9)) {
      const P = L[k.i], Ln = langd(P), bi = V[k.i].b, bj = V[k.j].b;
      const s = k.ande ? Ln - (bj / 2 + 4.5) : bj / 2 + 4.5; if (s < 3 || s > Ln - 3) continue;
      let [x, z, tx, tz] = vid(P, s); if (!k.ande) { tx = -tx; tz = -tz; }   // färdriktning mot korsningen
      const rx = -tz, rz = tx, ut = bi / 2 + 0.5;   // höger sida
      skylt(x + rx * ut, z + rz * ut, tx, tz, [{ namn: gatnamn(k.j) }, 'vajning']);
      yield;
    }
    // 30 km/h där man kör in på radens gata (båda ändar), P vid parkeringen
    const ri = V.findIndex(v => v.rad);
    if (ri >= 0) {
      const P = L[ri], Ln = langd(P), b = V[ri].b;
      for (const [s, sg] of [[6, 1], [Ln - 6, -1]]) { let [x, z, tx, tz] = vid(P, s); tx *= sg; tz *= sg; skylt(x - tz * (b / 2 + 0.5), z + tx * (b / 2 + 0.5), tx, tz, ['fart30']); }
      { let [x, z, tx, tz] = vid(P, Math.max(8, Ln / 2 - W / 2 - 3)); if (tx < 0) { tx = -tx; tz = -tz; } const rx = -tz, rz = tx, sd = (rz > 0) === (0 > -11.75) ? 1 : 1; skylt(x + rx * (b / 2 + 0.5) * sd, z + rz * (b / 2 + 0.5) * sd, tx, tz, ['p']); }
    }
    // Lekande barn: mitt på de två närmaste smala villagatorna (minst 60 m långa)
    const villa = L.map((P, i) => ({ i, P, Ln: langd(P) })).filter(o => !V[o.i].rad && V[o.i].b < 6.1 && o.Ln > 60).map(o => ({ ...o, d: (() => { const [x, z] = vid(o.P, o.Ln / 2); return avst(x, z); })() })).filter(o => o.d < 240).sort((a, b) => a.d - b.d).slice(0, 2);
    for (const o of villa) { const [x, z, tx, tz] = vid(o.P, o.Ln * 0.35); skylt(x - tz * (V[o.i].b / 2 + 0.5), z + tx * (V[o.i].b / 2 + 0.5), tx, tz, ['barn']); }
    // ett nät per material (skyltarna var ~70 egna ritanrop: stolpar, fram- och baksidor)
    { const per = new Map(); grp.children.forEach(o => { o.updateMatrix(); if (!per.has(o.material)) per.set(o.material, []); per.get(o.material).push(o); });
      const ny = new THREE.Group(); ny.name = 'karta-vagmarken';
      // alla skyltbilder i en atlas (fram- och baksidor ett material var): uv läggs om till sin ruta
      const texter = [...new Set([...framsida.keys()])], AW = 2048, AH = 1024, ruta = new Map();
      { let x0 = 16, y0 = 16, radH = 0;
        for (const t of texter) { const kv = t.image.width === t.image.height, w2 = kv ? 256 : 512, h2 = kv ? 256 : 128;
          if (x0 + w2 > AW - 16) { x0 = 16; y0 += radH + 32; radH = 0; }
          ruta.set(t, [x0, y0, w2, h2]); x0 += w2 + 32; radH = Math.max(radH, h2); } }
      const atlasC = document.createElement('canvas'); atlasC.width = AW; atlasC.height = AH; { const x = atlasC.getContext('2d'); for (const [t, [x0, y0, w2, h2]] of ruta) x.drawImage(t.image, x0, y0, w2, h2); }
      const bakC = document.createElement('canvas'); bakC.width = AW; bakC.height = AH; { const x = bakC.getContext('2d'); x.drawImage(atlasC, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#8d9196'; x.fillRect(0, 0, AW, AH); }
      const atex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
      const FRAM = luft(new THREE.MeshStandardMaterial({ map: atex(atlasC), roughness: 0.42, metalness: 0.05, alphaTest: 0.5 }), 'fram'), BAKM = luft(new THREE.MeshStandardMaterial({ map: atex(bakC), roughness: 0.6, metalness: 0.4, alphaTest: 0.5 }), 'bakm');
      const tillAtlas = new Map(); for (const [t, m] of framsida) tillAtlas.set(m, [FRAM, t]); for (const [t, m] of baksida) tillAtlas.set(m, [BAKM, t]);
      const per2 = new Map();
      for (const [mat, L] of per) { const [m2, t] = tillAtlas.get(mat) || [mat, null]; if (!per2.has(m2)) per2.set(m2, []); for (const o of L) per2.get(m2).push([o, t]); }
      for (const [mat, L0] of per2) {
        const L = L0.map(q => q[0]), T = L0.map(q => q[1]);
        const P = [], Nn = [], U = [];
        L.forEach((o, q) => { const g2 = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); P.push(...g2.attributes.position.array); Nn.push(...g2.attributes.normal.array);
          if (g2.attributes.uv) { const uv = g2.attributes.uv.array, r = T[q] && ruta.get(T[q]); for (let k = 0; k < uv.length; k += 2) U.push(r ? (r[0] + uv[k] * r[2]) / AW : uv[k], r ? 1 - (r[1] + r[3] - uv[k + 1] * r[3]) / AH : uv[k + 1]); }
          g2.dispose(); });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); if (U.length === P.length / 3 * 2) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        g.computeBoundingSphere(); const mm = new THREE.Mesh(g, mat); mm.name = 'karta-vagmarke'; mm.castShadow = true; mm.receiveShadow = true; mm.matrixAutoUpdate = false; ny.add(mm);
      }
      KB.lagg(ny); }
    STAT.skyltar = antal;
  }
  function* kartBilar() {
    const L = KB.bilar || []; if (!L.length) return;
    let buf2 = null, fel = false;
    fetch(new URL('./3d/bil-lod.bin', import.meta.url).href).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => { buf2 = b; }).catch(e => { fel = true; console.warn('radhus-miljo: bil-lod.bin', e); });
    while (!buf2 && !fel) yield;
    if (fel) return;
    const jl = new DataView(buf2).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf2, 4, jl))), b0 = 4 + jl;
    const geoAv = d => { const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf2.slice(b0 + d.p, b0 + d.p + d.n * 12)), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf2.slice(b0 + d.nr, b0 + d.nr + d.n * 3)), 3, true));
      geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf2.slice(b0 + d.c, b0 + d.c + d.n * 4)), 4, true));
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf2.slice(b0 + d.ix, b0 + d.ix + d.i * 2)), 1)); return geo; };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3, envMapIntensity: 1.0 });
    luft(m, 'villabil', sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
 vColor = vec4( mix( color.rgb, instanceColor.rgb, color.a ), 1.0 );
#endif`);
    });
    // få bilar (högst 8, de närmaste; den lätta Volvon, 3k trianglar), två modeller och varierade färger: inga rader av likadana bilar, och lätt att rita
    const V2 = L.map(b => [b, avst(b[0], b[2])]).sort((a, b) => a[1] - b[1]).slice(0, 8).map(q => q[0]);
    const FARG = ['#e9e9e6', '#1d1f22', '#7d8288', '#2c3f5c', '#b9bcbf', '#5b5f63', '#8a2f2a', '#3a4a3c'].map(c => new THREE.Color(c));
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UPP = new THREE.Vector3(0, 1, 0);
    for (const [nyckel, del] of [[J['volvo-f'] ? 'volvo-f' : 'volvo', 0], ['tesla', 1]]) {
      if (!J[nyckel]) continue;
      const lista = V2.filter((_, k) => k % 2 === del); if (!lista.length) continue;
      const im = new THREE.InstancedMesh(geoAv(J[nyckel]), m, lista.length); im.name = 'karta-villabilar-' + nyckel;
      lista.forEach(([x, y, z, r], k) => { im.setMatrixAt(k, M4.compose(V.set(x, y, z), Q.setFromAxisAngle(UPP, r), S1)); im.setColorAt(k, FARG[Math.floor(slump(k * 7 + 3 + del * 11) * FARG.length)]); });
      im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
      KB.lagg(im);
    }
    STAT.villabilar = V2.length;
  }

  // ---- steg: kvarter och hallar, karta-stil.js; ihopslagna per material (ett ritanrop per material) ----
  function* kartKvarter() {
    if (!KB.PL) return;
    const { modell, ram, stil } = KB, ok = pts => !pts.some(([x, z]) => iUte(x, z, 2) || framfor(x, z));
    const per = new Map(), n = modell.block.length, former = [];
    // taket: mörk takpapp med hörnfärg i stället för illustrationens vita pixlar
    const takM = KB.kvTakM || (KB.kvTakM = luft(texMaterial(THREE, 'grus', { renderer, meter: 3, ton: '#ffffff', k: 0.35, nor: 0.4, vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 }), 'kvarter-tak'));
    // fasaderna: skarpa fönster i en procedurell shader (uv: x i fönsterbredder, y i våningar från marken) i stället för
    // den suddiga fasadbilden: karm, glas med himmelsreflex, fönsterbleck, sockelskugga nedtill, tända fönster på kvällen
    const kvM = KB.kvVaggM || (KB.kvVaggM = luft(texMaterial(THREE, 'puts', { renderer, meter: 2.4, ton: '#ffffff', k: 0.4, nor: 0.5, vertexColors: true, roughness: 0.9, envMapIntensity: 0.6 }), 'kvarter-vagg', sh => {
      sh.uniforms.uNattK = VU.uNatt;
      sh.vertexShader = 'varying vec2 vFas;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vFas = uv * vec2( 4.0, 1.0 );');
      sh.fragmentShader = 'uniform float uNattK;\nvarying vec2 vFas;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `
          vec2 cel = floor( vFas ), f = fract( vFas );
          float hs = fract( sin( dot( cel, vec2( 12.9898, 78.233 ) ) ) * 43758.5 );
          vec2 dw = fwidth( vFas ) * 0.75;
          float gy = step( 0.6, vFas.y );   // ingen fönsterrad i sockeln
          float bx = smoothstep( 0.24 - dw.x, 0.24 + dw.x, f.x ) * ( 1.0 - smoothstep( 0.76 - dw.x, 0.76 + dw.x, f.x ) );
          float by = smoothstep( 0.28 - dw.y, 0.28 + dw.y, f.y ) * ( 1.0 - smoothstep( 0.84 - dw.y, 0.84 + dw.y, f.y ) );
          float ram = bx * by * gy;
          float gx2 = smoothstep( 0.27 - dw.x, 0.27 + dw.x, f.x ) * ( 1.0 - smoothstep( 0.73 - dw.x, 0.73 + dw.x, f.x ) );
          float gy2 = smoothstep( 0.31 - dw.y, 0.31 + dw.y, f.y ) * ( 1.0 - smoothstep( 0.81 - dw.y, 0.81 + dw.y, f.y ) );
          float mitt = 1.0 - ( 1.0 - smoothstep( 0.49 - dw.x, 0.49 + dw.x, f.x ) * ( 1.0 - smoothstep( 0.51 - dw.x, 0.51 + dw.x, f.x ) ) ) * 0.0;
          float glas = gx2 * gy2 * gy * ( 1.0 - smoothstep( 0.49 - dw.x, 0.49 + dw.x, f.x ) * ( 1.0 - smoothstep( 0.515 - dw.x, 0.515 + dw.x, f.x ) ) );
          float bleck = bx * ( smoothstep( 0.25 - dw.y, 0.25 + dw.y, f.y ) - smoothstep( 0.28 - dw.y, 0.28 + dw.y, f.y ) ) * gy;
          vec3 himmel = mix( vec3( 0.05, 0.065, 0.08 ), vec3( 0.26, 0.31, 0.36 ), smoothstep( 0.31, 0.81, f.y ) * ( 0.55 + 0.45 * hs ) );
          vec3 gardin = mix( himmel, vec3( 0.55, 0.52, 0.47 ), step( 0.72, hs ) * smoothstep( 0.6, 0.81, f.y ) * 0.6 );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.88, 0.87, 0.84 ), ram );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.32, 0.33, 0.34 ), bleck );
          diffuseColor.rgb = mix( diffuseColor.rgb, gardin, glas );
          diffuseColor.rgb *= mix( 0.55, 1.0, smoothstep( 0.0, 0.45, vFas.y ) );   // skugga vid marken
          float kvGlas = glas;
          #include <color_fragment>`)   // texMaterial har redan bytt ut map_fragment, därför här
        .replace('#include <color_fragment>', `#include <color_fragment>
          {   // tegel (rödbruna väggar): stenar 25 × 7,5 cm i förband med ljusgrå fogar och tonvariation; vita fönsterkarmar
            vec2 mm = vec2( vFas.x * 2.75, vFas.y * 3.1 ); float rad = floor( mm.y / 0.075 ), bxx = mm.x / 0.25 + 0.5 * mod( rad, 2.0 );
            vec2 bf = vec2( fract( bxx ), fract( mm.y / 0.075 ) ), bw = fwidth( vec2( bxx, mm.y / 0.075 ) );
            float fade = 1.0 - smoothstep( 0.3, 0.7, max( bw.x, bw.y ) );
            float fogT = max( 1.0 - smoothstep( 0.0, 0.1 + bw.x, bf.x ), 1.0 - smoothstep( 0.0, 0.15 + bw.y, bf.y ) ) * fade;
            float tegel = step( vColor.g * 1.25, vColor.r ) * ( 1.0 - ram );
            float nn = fract( sin( dot( vec2( floor( bxx ), rad ), vec2( 12.9898, 78.233 ) ) ) * 43758.5 );
            diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb * ( 0.84 + 0.3 * nn * fade + 0.15 * ( 1.0 - fade ) ), vec3( 0.36, 0.34, 0.31 ), fogT * 0.8 ), tegel );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.85, 0.82 ), ram * ( 1.0 - glas ) * step( vColor.g * 1.25, vColor.r ) );
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, 0.08, kvGlas );')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3( 1.0, 0.72, 0.4 ) * 0.9 * kvGlas * uNattK * step( 0.45, fract( hs * 7.31 ) );');
    }));
    // hallarnas väggar: stående lockpanel (bräda 0,2 m, lock var 0,6 m) med skuggade fogar, uv x 3 m, y 12 m
    const hallM = KB.hallVaggM || (KB.hallVaggM = luft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.5 }), 'hall-vagg', sh => {
      sh.vertexShader = 'varying vec2 vHal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHal = vec2( uv.x * 3.0, uv.y * 12.0 );');
      sh.fragmentShader = 'varying vec2 vHal;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { float x = vHal.x / 0.6, f = fract( x ), dw = fwidth( x ) * 0.8;
          float lock = smoothstep( 0.0, 0.08 + dw, f ) * ( 1.0 - smoothstep( 0.2 - dw, 0.28, f ) );
          float fog = 1.0 - smoothstep( 0.0, 0.03 + dw, abs( f - 0.29 ) );
          float n = fract( sin( floor( x ) * 91.7 ) * 4375.5 );
          diffuseColor.rgb *= ( 0.9 + 0.12 * n ) * ( 1.0 + 0.12 * lock ) * ( 1.0 - 0.35 * fog );
          diffuseColor.rgb *= mix( 0.6, 1.0, smoothstep( 0.0, 0.8, vHal.y ) ); }`);
    }));
    for (let a = 0; a < n; a += 4) {
      const kv = byggKartKvarter(THREE, stil, modell.block, ram, { filter: (bl, bi, f) => { const j2 = bi >= a && bi < a + 4 && ok(f.pts); if (j2 && f.typ !== 'symbol') former.push({ f, bi }); return j2; } });
      for (const { mesh } of kv) {
        const g = mesh.geometry, A = g.attributes;
        for (const gr of g.groups) {
          let m = mesh.material[gr.materialIndex]; if (m === stil.mat.bildTak) m = takM; else if (m === stil.mat.kvarterVagg) m = kvM; else if (m === stil.mat.hallVagg) m = hallM;
          if (!per.has(m)) per.set(m, buf()); const B = per.get(m);
          for (let i = gr.start; i < gr.start + gr.count; i++) { B.p.push(A.position.getX(i), A.position.getY(i), A.position.getZ(i)); B.n.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); B.u.push(A.uv.getX(i), A.uv.getY(i)); B.c.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i)); }
        }
        g.dispose();
      }
      yield;
    }
    let k = 0; for (const [m, B] of per) { KB.lagg(yield* natAvG(B, m, 'karta-kvarter-' + k++)); yield; }
    yield* kvarterDetalj(former);
  }
  // detaljer på kvarter och hallar: balkonger med räcken, entréer med tak och lampa, stuprör, takfotsplåt och
  // takhuvar; hallarna får sockel, portar, gångdörr, fönsterband, hängränna och (vid vattnet) en skylt
  function* kvarterDetalj(former) {
    const D = buf(), GL = buf(), y0 = KB.ram.y0, r = frö(913);
    { let bast = 0; for (const { f } of former) { if (f.typ !== 'hall' || !f.pts) continue; let A = 0; f.pts.forEach(([x0, z0], q) => { const [x1, z1] = f.pts[(q + 1) % f.pts.length]; A += x0 * z1 - x1 * z0; }); if (Math.abs(A) > bast) { bast = Math.abs(A); KB.storstaHall = f; } } }
    const PLAT = new THREE.Color('#3a3e42'), RACK = new THREE.Color('#2b2f33'), BETONG = new THREE.Color('#9c9b96'), SOCKEL = new THREE.Color('#5d5f5e');
    const PORT = new THREE.Color('#5b6166'), DORR = new THREE.Color('#2e3a44'), TRA = new THREE.Color('#6b4a32'), VIT = new THREE.Color('#e8e6e0'), LAMPA = new THREE.Color('#f3e7c8'), GLASF = new THREE.Color('#9fb3c0');
    // låda med godtycklig riktning: mitt (x,y,z), halva mått längs t (tangent), n (normal), höjd, färg
    const lada = (B, cx, ya, cz, tx, tz, ht, hn, h, col) => {
      const nx = -tz, nz = tx, P = (a, b2, y) => [cx + tx * a + nx * b2, y, cz + tz * a + nz * b2];
      const yb = ya + h, sid = [[-ht, -hn, ht, -hn, [-nx, 0, -nz]], [ht, -hn, ht, hn, [tx, 0, tz]], [ht, hn, -ht, hn, [nx, 0, nz]], [-ht, hn, -ht, -hn, [-tx, 0, -tz]]];
      for (const [a1, b1, a2, b2, nn] of sid) { const A = P(a1, b1, ya), Bq = P(a2, b2, ya), C = P(a2, b2, yb), Dd = P(a1, b1, yb); kvad(B, A, Bq, C, Dd, nn, col); }
      kvad(B, P(-ht, -hn, yb), P(ht, -hn, yb), P(ht, hn, yb), P(-ht, hn, yb), [0, 1, 0], col);
    };
    const kvad = (B, a, b2, c, d, nn, col) => {
      const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], kr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const O = [0, 0];
      if (kr[0] * nn[0] + kr[1] * nn[1] + kr[2] * nn[2] >= 0) { tri3(B, a, b2, c, nn, O, O, O, col); tri3(B, a, c, d, nn, O, O, O, col); }
      else { tri3(B, a, c, b2, nn, O, O, O, col); tri3(B, a, d, c, nn, O, O, O, col); }
    };
    let nB = 0, nP = 0;
    for (const { f, bi } of former) {
      let A = 0; const P0 = f.pts; P0.forEach(([x0, z0], q) => { const [x1, z1] = P0[(q + 1) % P0.length]; A += x0 * z1 - x1 * z0; });
      const P = A > 0 ? P0 : P0.slice().reverse(), top = y0 + f.hojd, hall = f.typ === 'hall', rr = frö(bi * 31 + 7);
      if (avst(f.cx, f.cz) > 320) continue;   // (kameran är aldrig längre än 160 m från raden: detaljer längre bort syns inte)
      if (hall) (KB.hallLista = KB.hallLista || []).push([Math.round(f.cx), Math.round(f.cz), Math.round(avst(f.cx, f.cz))]);
      const kanter = P.map((p, q) => { const b2 = P[(q + 1) % P.length], L = Math.hypot(b2[0] - p[0], b2[1] - p[1]) || 1e-6, tx = (b2[0] - p[0]) / L, tz = (b2[1] - p[1]) / L; return { a: p, b: b2, L, tx, tz, nx: tz, nz: -tx }; });
      const langst = kanter.reduce((m, e) => e.L > m.L ? e : m, kanter[0]);
      if (hall) KB.hallLista[KB.hallLista.length - 1].push(Math.round(langst.nx * 100) / 100, Math.round(langst.nz * 100) / 100, Math.round((langst.a[0] + langst.b[0]) / 2), Math.round((langst.a[1] + langst.b[1]) / 2));
      for (const e of kanter) {   // takfotsplåt (hängränna på hallar), stuprör i hörnen
        const mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2;
        if (hall) lada(D, mx + e.nx * 0.12, top - 0.35, mz + e.nz * 0.12, e.tx, e.tz, e.L / 2 + 0.12, 0.12, 0.35, PLAT);
        lada(D, e.a[0] + e.nx * 0.1 + e.tx * 0.25, y0, e.a[1] + e.nz * 0.1 + e.tz * 0.25, e.tx, e.tz, 0.05, 0.05, top - y0 - 0.2, PLAT);
        if (hall) lada(D, mx + e.nx * 0.05, y0, mz + e.nz * 0.05, e.tx, e.tz, e.L / 2, 0.06, 0.6, SOCKEL);
      }
      if (hall) {
        const e = langst, mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2, np = Math.max(1, Math.min(3, Math.floor(e.L / 16)));
        for (let q = 0; q < np; q++) {   // portar 4,5 × 4,5 m med karm, gångdörr bredvid den första
          const o = (q - (np - 1) / 2) * 14, px = mx + e.tx * o + e.nx * 0.06, pz = mz + e.tz * o + e.nz * 0.06;
          lada(D, px, y0, pz, e.tx, e.tz, 2.45, 0.08, 4.7, VIT);
          if (q === 0 && np > 1) {   // öppen port: mörkt inre, porten uppfälld under taket, en båt på väg in
            lada(D, px + e.nx * 0.05, y0, pz + e.nz * 0.05, e.tx, e.tz, 2.25, 0.08, 4.5, new THREE.Color('#141617'));
            lada(D, px + e.nx * 0.12, y0 + 4.2, pz + e.nz * 0.12, e.tx, e.tz, 2.25, 0.05, 0.3, PORT);
          } else {
            lada(D, px + e.nx * 0.03, y0, pz + e.nz * 0.03, e.tx, e.tz, 2.25, 0.08, 4.5, PORT);
            for (let rad = 1; rad < 6; rad++) lada(D, px + e.nx * 0.08, y0 + rad * 0.75 - 0.02, pz + e.nz * 0.08, e.tx, e.tz, 2.25, 0.02, 0.04, new THREE.Color('#3f4448'));   // sektionernas fogar
            lada(GL, px + e.nx * 0.09, y0 + 3.2, pz + e.nz * 0.09, e.tx, e.tz, 1.9, 0.02, 0.45, GLASF);   // fönsterrad i porten
          }
          nP++;
        }
        const TAKLJUS = new THREE.Color('#5f7686'), SOL = new THREE.Color('#1c2838');
        // låglutande sadeltak (12°) över hallens rektangel längs den längsta sidan, 0,5 m takfot, gavelspetsar i väggfärg
        {
          let t0 = 1e9, t1 = -1e9, n0 = 1e9, n1 = -1e9; for (const [x, z] of P) { const t = x * e.tx + z * e.tz, nn = x * e.nx + z * e.nz; t0 = Math.min(t0, t); t1 = Math.max(t1, t); n0 = Math.min(n0, nn); n1 = Math.max(n1, nn); }
          const pt = (t, nn, y) => [e.tx * t + e.nx * nn, y, e.tz * t + e.nz * nn], nm = (n0 + n1) / 2, hd = (n1 - n0) / 2, rise = hd * 0.21, ov = 0.5;
          const TK = f.tak.clone ? f.tak.clone() : new THREE.Color('#3c4043');
          for (const sd of [1, -1]) {
            const ne = nm + sd * (hd + ov), ye = top - ov * 0.21;
            kvad(D, pt(t0 - ov, ne, ye), pt(t1 + ov, ne, ye), pt(t1 + ov, nm, top + rise), pt(t0 - ov, nm, top + rise), [e.nx * sd * 0.2, 0.98, e.nz * sd * 0.2], TK);
            kvad(D, pt(t0 - ov, ne, ye - 0.02), pt(t1 + ov, ne, ye - 0.02), pt(t1 + ov, nm, top + rise - 0.02), pt(t0 - ov, nm, top + rise - 0.02), [0, -1, 0], PLAT);
            lada(D, ...(() => { const c = pt((t0 + t1) / 2, ne + sd * 0.08, 0); return [c[0], ye - 0.18, c[2]]; })(), e.tx, e.tz, (t1 - t0) / 2 + ov, 0.08, 0.16, PLAT);   // hängränna
          }
          for (const [tg, sg] of [[t0, -1], [t1, 1]]) { const A = pt(tg, n0, top), Bq = pt(tg, n1, top), C = pt(tg, nm, top + rise), nn = [e.tx * sg, 0, e.tz * sg]; tri3(D, A, Bq, C, nn, [0, 0], [0, 0], [0, 0], f.vagg); tri3(D, A, C, Bq, nn, [0, 0], [0, 0], [0, 0], f.vagg); }
          lada(D, ...(() => { const c = pt((t0 + t1) / 2, nm, 0); return [c[0], top + rise - 0.02, c[2]]; })(), e.tx, e.tz, (t1 - t0) / 2 + ov, 0.18, 0.12, PLAT);   // nockplåt
          // falsat plåttak: mörka falsar var 1,2 m nerför båda takfallen, så att takfallen läses som tak på håll
          const FALS = new THREE.Color('#a4a9ac');   // (ljust tak: falsarna bara lite mörkare)
          for (const sd of [1, -1]) for (let t = t0 - ov + 0.6; t < t1 + ov - 0.3; t += 1.2) {
            const ne = nm + sd * (hd + ov), ye = top - ov * 0.21 + 0.03, yr = top + rise + 0.01;
            kvad(D, pt(t, ne, ye), pt(t + 0.07, ne, ye), pt(t + 0.07, nm, yr), pt(t, nm, yr), [e.nx * sd * 0.2, 0.98, e.nz * sd * 0.2], FALS);
          }
          // takljus: glasade band nerför takfallen var ~9 m; solpaneler (illustrationen) på den största hallens ena takfall
          const yAv = (sd, nn, lyft) => top + rise + (top - ov * 0.21 - top - rise) * Math.abs(nn - nm) / (hd + ov) + lyft;
          const band = (sd, ta, tb, fa, fb, lyft, C, BB = GL) => { const na = nm + sd * (hd + ov) * fa, nb = nm + sd * (hd + ov) * fb; kvad(BB, pt(ta, nb, yAv(sd, nb, lyft)), pt(tb, nb, yAv(sd, nb, lyft)), pt(tb, na, yAv(sd, na, lyft)), pt(ta, na, yAv(sd, na, lyft)), [e.nx * sd * 0.2, 0.98, e.nz * sd * 0.2], C); };
          for (const sd of [1, -1]) for (let t = t0 + 4.5; t < t1 - 4; t += 9) band(sd, t, t + 1.4, 0.12, 0.78, 0.06, TAKLJUS);
          if (f === KB.storstaHall) for (let r2 = 0; r2 < 4; r2++) { const fa = 0.18 + r2 * 0.17; for (let t = t0 + (t1 - t0) * 0.2; t < t0 + (t1 - t0) * 0.8 - 1; t += 1.75) band(1, t, t + 1.7, fa, fa + 0.15, 0.1, SOL, D); }
        }
        // livet på gården: båtar på trailer och bockar, en truck, lastpallar, bilar
        {
          const at = (o, d) => [mx + e.tx * o + e.nx * d, mz + e.tz * o + e.nz * d], BC = [VIT, new THREE.Color('#dfe3e6'), new THREE.Color('#1f3550'), new THREE.Color('#7a2b24')];
          const bat = (cx, ya, cz, L, Bb, col) => {   // skrov (spetsig för, akterspegel), däck, liten styrpulpet
            const H = 0.9, sp = [[-L / 2, -Bb / 2], [L * 0.15, -Bb / 2], [L * 0.42, -Bb * 0.3], [L / 2, 0], [L * 0.42, Bb * 0.3], [L * 0.15, Bb / 2], [-L / 2, Bb / 2]];
            const W3 = (u, v, y) => [cx + e.nx * u + e.tx * v, y, cz + e.nz * u + e.tz * v];
            for (let k = 0; k < sp.length; k++) { const p = sp[k], q = sp[(k + 1) % sp.length], mu = (p[0] + q[0]) / 2, mv = (p[1] + q[1]) / 2, l = Math.hypot(mu, mv) || 1;
              kvad(D, W3(p[0], p[1], ya + H), W3(q[0], q[1], ya + H), W3(q[0] * 0.8, q[1] * 0.35, ya), W3(p[0] * 0.8, p[1] * 0.35, ya), [(e.nx * mu + e.tx * mv) / l, -0.2, (e.nz * mu + e.tz * mv) / l], col); }
            for (let k = 1; k < sp.length - 1; k++) tri3(D, W3(sp[0][0], sp[0][1], ya + H), W3(sp[k][0], sp[k][1], ya + H), W3(sp[k + 1][0], sp[k + 1][1], ya + H), [0, 1, 0], [0, 0], [0, 0], [0, 0], new THREE.Color('#cdbb9a'));
            lada(D, ...W3(-L * 0.05, 0, ya + H), e.nx, e.nz, 0.45, Bb * 0.3, 0.55, VIT);
            lada(GL, ...W3(L * 0.12, 0, ya + H + 0.3), e.nx, e.nz, 0.03, Bb * 0.28, 0.35, GLASF);
          };
          // aldrig på gatan eller trottoaren: varje sak får en plats där inget av hörnen ligger på trottoaren
          const ledig = (x, z) => { const [px, py] = KB.PL.karta(x, z); return KB.klass.f(px, py) < -3.0; };   // 0,5 m utanför trottoaren (gården ligger nu framför porten)
          const fri = (o, d, ht, hn) => [[-ht, -hn], [ht, -hn], [ht, hn], [-ht, hn], [0, 0]].every(([u, v]) => ledig(...at(o + u, d + v)));
          const nb = 2 + Math.floor(rr() * 3);
          for (let q = 0; q < nb; q++) {
            const o = -e.L / 2 + 5 + q * Math.min(9, (e.L - 10) / Math.max(1, nb - 1)), dd = [7.5, 5.5, 10].find(d => fri(o, d, 1.6, 3.8)); if (dd === undefined) continue;
            const [bx, bz] = at(o, dd), ybot = y0; STAT.hallBatar = (STAT.hallBatar || 0) + 1;
            if (q % 2) { lada(D, bx, ybot, bz, e.nx, e.nz, 2.6, 0.5, 0.45, RACK); for (const s2 of [-0.9, 0.9]) lada(D, bx + e.tx * s2, ybot, bz + e.tz * s2, e.nx, e.nz, 0.3, 0.12, 0.5, new THREE.Color('#151515')); bat(bx, ybot + 0.55, bz, 6.2, 2.2, BC[q % 4]); }
            else { for (const s2 of [-1.6, 1.6]) lada(D, bx + e.nx * s2, ybot, bz + e.nz * s2, e.nx, e.nz, 0.12, 0.9, 0.85, TRA); bat(bx, ybot + 0.85, bz, 7.0, 2.5, BC[(q + 1) % 4]); }
          }
          if (fri(e.L / 2 - 4.5, 3.2, 3.5, 2.6)) { const [fx, fz] = at(e.L / 2 - 6, 5); const GUL = new THREE.Color('#d9a21b');   // truck och pallar
            STAT.hallTruck = (STAT.hallTruck || 0) + 1;
            lada(D, fx, y0, fz, e.tx, e.tz, 0.6, 1.2, 1.3, GUL); lada(D, fx + e.nx * 0.2, y0 + 1.3, fz + e.nz * 0.2, e.tx, e.tz, 0.55, 0.5, 0.8, RACK); lada(D, fx + e.nx * 1.3, y0, fz + e.nz * 1.3, e.tx, e.tz, 0.45, 0.08, 2.6, RACK);
            for (let q = 0; q < 3; q++) for (let h2 = 0; h2 < 1 + (q % 2) * 2; h2++) { const [px, pz] = at(e.L / 2 - 2 - q * 1.4, 1.6); lada(D, px, y0 + h2 * 0.15, pz, e.tx, e.tz, 0.6, 0.4, 0.14, TRA); } }
          for (let q = 0; q < 2 + Math.floor(rr() * 2); q++) { if (!fri(-e.L / 2 + 3 + q * 3, 11.5, 1.2, 2.6)) continue; const [cx, cz] = at(-e.L / 2 + 3 + q * 3, 11.5); (KB.bilar = KB.bilar || []).push([cx, y0 + 0.03, cz, Math.atan2(e.nx, e.nz)]); }
        }
        // staket runt gården (stolpar, överliggare, nät) med en öppning mot gatan; grusplan runt hallens övriga sidor
        {
          const fvW = (x, z) => { const [px, py] = KB.PL.karta(x, z); return KB.klass.f(px, py); };
          const at2 = (o, d) => [mx + e.tx * o + e.nx * d, mz + e.tz * o + e.nz * d], STOLP = new THREE.Color('#3b4043'), NAT = new THREE.Color('#7d8489');
          const Lh = e.L / 2 + 2;
          let Dg = 15; for (let d = 2; d <= 15; d += 0.5) if ([-Lh, -Lh / 2, 0, Lh / 2, Lh].some(o => fvW(...at2(o, d)) > -2.8)) { Dg = d - 0.5; break; }   // gården slutar 0,3 m före trottoaren
          // gårdsplanen: grus i rutor med varierande ton från porten ut till staketet (aldrig på trottoar eller gata)
          { const GA = new THREE.Color('#857d6d'), GB = new THREE.Color('#9d9481'), no = Math.max(1, Math.round(2 * Lh / 1.6)), nd = Math.max(1, Math.round(Dg / 1.6));
            for (let i2 = 0; i2 < no; i2++) for (let j2 = 0; j2 < nd; j2++) {
              const o0 = -Lh + 2 * Lh * i2 / no, o1 = -Lh + 2 * Lh * (i2 + 1) / no, d0 = 0.1 + (Dg - 0.1) * j2 / nd, d1 = 0.1 + (Dg - 0.1) * (j2 + 1) / nd;
              const c0 = at2(o0, d0), c1 = at2(o1, d0), c2 = at2(o1, d1), c3 = at2(o0, d1);
              if ([c0, c1, c2, c3].some(c => fvW(c[0], c[1]) > -2.6)) continue;
              kvad(D, [c0[0], y0 + 0.03, c0[1]], [c1[0], y0 + 0.03, c1[1]], [c2[0], y0 + 0.03, c2[1]], [c3[0], y0 + 0.03, c3[1]], [0, 1, 0], GA.clone().lerp(GB, rr()));
            } }
          STAT.hallGard = (STAT.hallGard || []).concat([+Dg.toFixed(1)]);
          const linjer = [[[-Lh, 0.5], [-Lh, Dg]], [[Lh, 0.5], [Lh, Dg]], [[-Lh, Dg], [-5, Dg]], [[5, Dg], [Lh, Dg]]];
          for (const [[o0, d0], [o1, d1]] of linjer) {
            const L = Math.hypot(o1 - o0, d1 - d0), ns = Math.max(1, Math.round(L / 2.5));
            const tx2 = ((o1 - o0) * e.tx + (d1 - d0) * e.nx) / L, tz2 = ((o1 - o0) * e.tz + (d1 - d0) * e.nz) / L;
            for (let k = 0; k < ns; k++) {
              const a0 = [o0 + (o1 - o0) * k / ns, d0 + (d1 - d0) * k / ns], a1 = [o0 + (o1 - o0) * (k + 1) / ns, d0 + (d1 - d0) * (k + 1) / ns];
              const [x0, z0] = at2(...a0), [x1, z1] = at2(...a1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
              if (fvW(x0, z0) > -2.6 || fvW(x1, z1) > -2.6 || fvW(cx, cz) > -2.6) continue;   // aldrig över gata eller trottoar
              lada(D, x0, y0, z0, tx2, tz2, 0.04, 0.04, 1.9, STOLP);
              lada(D, cx, y0 + 1.85, cz, tx2, tz2, L / ns / 2, 0.025, 0.05, STOLP);
              lada(GL, cx, y0 + 0.05, cz, tx2, tz2, L / ns / 2, 0.01, 1.8, NAT);
            }
          }
          // grus: 3 m runt de andra sidorna, rutor med varierande ton, betongkant ytterst
          const G1 = new THREE.Color('#8f897a'), G2 = new THREE.Color('#a8a190');
          for (const k2 of kanter) {
            if (k2 === e || k2.L < 3) continue;
            const nc = Math.max(1, Math.round(k2.L / 1.5));
            for (let q2 = 0; q2 < nc; q2++) for (let r2 = 0; r2 < 2; r2++) {
              const u0 = q2 / nc, u1 = (q2 + 1) / nc, w0 = 0.15 + r2 * 1.5, w1 = w0 + 1.5;
              const p = (u, w) => [k2.a[0] + (k2.b[0] - k2.a[0]) * u + k2.nx * w, y0 + 0.025, k2.a[1] + (k2.b[1] - k2.a[1]) * u + k2.nz * w];
              const c0 = p(u0, w0), c1 = p(u1, w0), c2 = p(u1, w1), c3 = p(u0, w1);
              if (fvW(c2[0], c2[2]) > -2.6 || fvW(c3[0], c3[2]) > -2.6) continue;
              kvad(D, c0, c1, c2, c3, [0, 1, 0], G1.clone().lerp(G2, rr()));
            }
            lada(D, (k2.a[0] + k2.b[0]) / 2 + k2.nx * 3.2, y0, (k2.a[1] + k2.b[1]) / 2 + k2.nz * 3.2, k2.tx, k2.tz, k2.L / 2, 0.06, 0.08, BETONG);
          }
        }
        const dx = mx + e.tx * (-(np - 1) / 2 * 14 - 4.2) + e.nx * 0.06, dz = mz + e.tz * (-(np - 1) / 2 * 14 - 4.2) + e.nz * 0.06;
        lada(D, dx, y0, dz, e.tx, e.tz, 0.55, 0.08, 2.2, DORR); lada(D, dx + e.nx * 0.5, y0 + 2.5, dz + e.nz * 0.5, e.tx, e.tz, 0.9, 0.5, 0.08, PLAT);
        lada(GL, dx + e.nx * 0.12, y0 + 2.3, dz + e.nz * 0.12, e.tx, e.tz, 0.1, 0.06, 0.16, LAMPA);
        for (const e2 of kanter) {   // fönsterband högt upp
          if (e2.L < 8) continue;
          const nf = Math.floor((e2.L - 4) / 3.2);
          for (let q = 0; q < nf; q++) { const o = -e2.L / 2 + 2 + 1.6 + q * 3.2, cx = (e2.a[0] + e2.b[0]) / 2 + e2.tx * o, cz = (e2.a[1] + e2.b[1]) / 2 + e2.tz * o; if (e2 === e && Math.abs(o) < np * 7 + 6) continue; lada(GL, cx + e2.nx * 0.04, top - 2.2, cz + e2.nz * 0.04, e2.tx, e2.tz, 1.2, 0.05, 1.0, GLASF); }
        }
        if (KB.strand) {   // båthall vid vattnet: skylt över portarna
          const [px, py] = KB.PL.karta(mx, mz);
          if (KB.strand(px, py) < 40) KB.skyltar = (KB.skyltar || []).concat([{ x: mx + e.nx * 0.12, y: y0 + 5.6, z: mz + e.nz * 0.12, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz }]);
        }
      } else {
        const vn = Math.max(1, f.vaningar || Math.round((f.hojd - 0.7) / 3.1));
        // balkonger på de två längsta sidorna, var 6:e meter, våning 2 och uppåt
        const sorter = kanter.slice().sort((a, b2) => b2.L - a.L).slice(0, 2);
        for (const e of sorter) {
          if (e.L < 10) continue;
          const nb = Math.floor((e.L - 4) / 6.2);
          for (let q = 0; q < nb; q++) {
            const o = -((nb - 1) / 2) * 6.2 + q * 6.2, cx = (e.a[0] + e.b[0]) / 2 + e.tx * o, cz = (e.a[1] + e.b[1]) / 2 + e.tz * o;
            for (let v = 1; v < vn; v++) {
              const yb = y0 + 0.45 + v * 3.1 - 0.05, bx = cx + e.nx * 0.75, bz = cz + e.nz * 0.75;
              lada(D, bx, yb - 0.18, bz, e.tx, e.tz, 1.4, 0.75, 0.18, BETONG);
              lada(GL, bx + e.nx * 0.72, yb, bz + e.nz * 0.72, e.tx, e.tz, 1.4, 0.025, 1.0, GLASF);
              lada(D, bx + e.nx * 0.72, yb + 1.0, bz + e.nz * 0.72, e.tx, e.tz, 1.42, 0.04, 0.05, RACK);
              lada(GL, bx - e.tx * 1.38, yb, bz - e.tz * 1.38, e.nx, e.nz, 0.75, 0.025, 1.0, GLASF); lada(GL, bx + e.tx * 1.38, yb, bz + e.tz * 1.38, e.nx, e.nz, 0.75, 0.025, 1.0, GLASF);
              if (rr() < 0.35) lada(D, bx - e.tx * 0.6, yb, bz - e.tz * 0.6, e.tx, e.tz, 0.3, 0.3, 0.55, [TRA, VIT, new THREE.Color('#3f6b48')][Math.floor(rr() * 3)]);   // möbler och krukor
              nB++;
            }
          }
        }
        // entré mitt på en kortare sida (eller den längsta om den är kort): dörr, skärmtak, lampa, trappsteg
        const e = kanter.slice().sort((a, b2) => b2.L - a.L)[Math.min(1, kanter.length - 1)], mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2;
        lada(D, mx + e.nx * 0.05, y0, mz + e.nz * 0.05, e.tx, e.tz, 0.95, 0.06, 2.4, DORR);
        lada(GL, mx + e.nx * 0.08, y0 + 0.9, mz + e.nz * 0.08, e.tx, e.tz, 0.6, 0.04, 1.2, GLASF);
        lada(D, mx + e.nx * 0.9, y0 + 2.7, mz + e.nz * 0.9, e.tx, e.tz, 1.6, 0.9, 0.12, PLAT);
        lada(D, mx + e.nx * 0.7, y0 - 0.1, mz + e.nz * 0.7, e.tx, e.tz, 1.4, 0.7, 0.25, BETONG);
        lada(GL, mx + e.nx * 0.12 + e.tx * 1.25, y0 + 2.2, mz + e.nz * 0.12 + e.tz * 1.25, e.tx, e.tz, 0.1, 0.06, 0.2, LAMPA);
        // trapphus: utskjutande torn på den längsta sidan var ~18 m, 0,6 m ut och 1,2 m över taket, glasband och entréparti
        {
          const e = langst, VF = f.vagg.clone().multiplyScalar(0.86), nt = Math.max(1, Math.floor(e.L / 18));
          for (let q = 0; q < nt; q++) {
            const o = -e.L / 2 + e.L * (q + 0.5) / nt, cx = (e.a[0] + e.b[0]) / 2 + e.tx * o + e.nx * 0.3, cz = (e.a[1] + e.b[1]) / 2 + e.tz * o + e.nz * 0.3;
            lada(D, cx, y0, cz, e.tx, e.tz, 1.7, 0.32, top - y0 + 1.2, VF);
            lada(D, cx, top + 1.2, cz, e.tx, e.tz, 1.85, 0.42, 0.12, PLAT);
            lada(GL, cx + e.nx * 0.33, y0 + 3.0, cz + e.nz * 0.33, e.tx, e.tz, 0.45, 0.02, top - y0 - 2.4, GLASF);
            lada(D, cx + e.nx * 0.34, y0, cz + e.nz * 0.34, e.tx, e.tz, 0.9, 0.03, 2.3, DORR);
          }
        }
        // takhuvar och ventilation
        const nh = 2 + Math.floor(rr() * 3);
        for (let q = 0; q < nh; q++) { const t = (q + 0.5) / nh, cx = langst.a[0] + (langst.b[0] - langst.a[0]) * t - langst.nx * 3, cz = langst.a[1] + (langst.b[1] - langst.a[1]) * t - langst.nz * 3; lada(D, cx, top, cz, langst.tx, langst.tz, 0.6, 0.6, 0.9, PLAT); }
      }
      if (!(++nB % 6)) yield;
    }
    const dm = luft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.5 }), 'kvarter-detalj');
    const o = yield* natAvG(D, dm, 'karta-kvarter-detalj'); if (o) KB.lagg(o); yield;
    const gm = luft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.4, envMapIntensity: 1.2, transparent: true, opacity: 0.55, emissive: 0xffd9a0, emissiveIntensity: 0 }), 'kvarter-glas');
    const og = yield* natAvG(GL, gm, 'karta-kvarter-glas', false); if (og) KB.lagg(og);
    KB.kvGlas = gm;
    if ((KB.skyltar || []).length) {   // båthallens skylt: vit text på mörkt trä, en planka 6 × 1 m
      const tex = (duk(512, 96, (x) => { x.fillStyle = '#2c2a27'; x.fillRect(0, 0, 512, 96); x.strokeStyle = '#d9d4c7'; x.lineWidth = 4; x.strokeRect(6, 6, 500, 84); x.fillStyle = '#efe9da'; x.font = 'bold 54px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('KARLHOLMS BÅTHALL', 256, 51); }));
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const sm = luft(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), 'skylt');
      for (const sk of KB.skyltar) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), sm); m.position.set(sk.x + sk.nx * 0.03, sk.y, sk.z + sk.nz * 0.03); m.rotation.y = Math.atan2(sk.nx, sk.nz); m.name = 'karta-skylt'; KB.lagg(m);
      }
    }
    STAT.kvarterDetalj = { hallar: KB.hallLista || [], former: former.length, balkonger: nB, portar: nP, skyltar: (KB.skyltar || []).length };
  }

  // ---- steg: träden. Nära: grenade träd med lövkort (kronfärgen ur kartan), längre bort kartans kronor, långt bort kort ----
  // kortens krona (långt bort): mjuk, klumpig rund siluett av överlappande klot, ljus upptill (ingen bladtextur: rent på avstånd)
  const LOV_TEX = () => KB.lovTex || (KB.lovTex = duk(256, 256, (x) => {
    const r = frö(4711), klot = [[128, 150, 70]];
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r() * 0.4, d = 52 + r() * 14; klot.push([128 + Math.cos(a) * d, 132 + Math.sin(a) * d * 0.85, 38 + r() * 12]); }
    klot.sort((a, b) => b[1] - a[1]);
    for (const [cx, cy, rr] of klot) {
      const g = x.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.1, cx, cy, rr);
      const l = 0.78 + 0.22 * (1 - cy / 256);
      g.addColorStop(0, `rgb(${Math.round(255 * l)},${Math.round(255 * l)},${Math.round(240 * l)})`); g.addColorStop(1, `rgb(${Math.round(170 * l)},${Math.round(176 * l)},${Math.round(160 * l)})`);
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.fill();
    }
  }));
  function lovMat(namn, extra = {}) {
    const m = new THREE.MeshStandardMaterial({ map: LOV_TEX(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.45, ...extra });
    return luft(m, namn, s => {
      Object.assign(s.uniforms, { uTid: VU.uTid, uVind: VU.uVind });
      s.vertexShader = 'uniform float uTid;\nuniform vec2 uVind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float h = max( 0.0, position.y - ${MARK_Y.toFixed(2)} ) * 0.012, fas = position.x * 0.21 + position.z * 0.17;
          transformed.xz += uVind * h * ( 0.6 + 0.4 * sin( uTid * 1.1 + fas ) ) + 0.04 * h * vec2( sin( uTid * 2.3 + fas * 3.0 ), cos( uTid * 1.9 + fas * 2.0 ) ); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );');   // kronans normal åt båda hållen
    });
  }
  function* kartTrad() {
    if (!KB.PL) return;
    const { modell, PL } = KB, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3();
    const L = { nara: [], mid: [], langt: [], kort: [], tall: [] };
    modell.trad.forEach((tr, i) => {
      const [px, py, r, typ] = tr, tall = !!typ;
      const [x, z] = PL.lok(px, py); if (iUte(x, z, 1) || framfor(x, z)) return;
      if (KB.klass && KB.klass.f(px, py) > -TROTT - 0.4) return;   // aldrig på gatan, ytorna eller trottoaren
      if ((KB.hallGardar || []).some(Q => { let c2 = false; for (let k = 0, j = Q.length - 2; k < Q.length; j = k, k += 2) if ((Q[k + 1] > py) !== (Q[j + 1] > py) && px < (Q[j] - Q[k]) * (py - Q[k + 1]) / (Q[j + 1] - Q[k + 1] || 1e-9) + Q[k]) c2 = !c2; return c2; })) return;   // inte på båthallarnas gårdar
      const rr = tall ? r * PL.m * 0.95 * (0.8 + slump(i + 8) * 0.4) : r * PL.m * 1.18;
      const t = { x, z, i, tall, r: rr, rz: tall ? rr * (0.85 + slump(i + 9) * 0.3) : rr, h: rr * (tall ? 2.1 + slump(i + 6) * 0.8 : 1.25 + slump(i + 6) * 0.4), d: avst(x, z), farg: tradFarg(THREE, tr, i) };
      L[tall ? 'tall' : t.d < 150 ? 'nara' : t.d < 260 ? 'mid' : t.d < 460 ? 'langt' : 'kort'].push(t);
    });
    L.nara.sort((a, b2) => a.d - b2.d); L.mid.unshift(...L.nara.splice(NARA_TRAD));
    // radens egna träd vid gavlarna och gatan (radhus-utes mark, y 0) i samma stil som kartans närmaste
    const rb = frö(31);
    [[-4.6, 5.2, 0], [-3.4, 11.6, 0], [W + 4.4, 3.6, 0], [W + 3.6, 11.8, 0], [10.5, -20.6, null], [33.5, -20.8, null], [-14, -4.5, 0]].forEach(([x, z, y], k) => {   // (bortom radens gata och trottoar)
      if (y === null) y = KB.markY ? KB.markY(x, z) : MARK_Y;
      const Ht = 8.5 + rb() * 3; L.nara.unshift({ x, z, y0: y, i: 90000 + k, r: Ht * (0.3 + rb() * 0.06), h: Ht / 1.8, d: 0, farg: new THREE.Color().setHSL(0.24 + rb() * 0.04, 0.42, 0.3 + rb() * 0.05) });
    });
    yield;
    // nära: stam, grenar, kärna (ikosaeder) och lövkort runt grenarnas klasar – bakade till två nät (bark, löv), närmast först
    const LOV = buf(), BARK = LOV, ik = new THREE.IcosahedronGeometry(1, 1).attributes.position, Cb = new THREE.Color(), Cl = new THREE.Color();
    const cyl = (a, b2, r0, r1, sid, col) => {
      const ax = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], ln = Math.hypot(...ax), u = ax.map(q => q / ln);
      const p = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e1n = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]], l1 = Math.hypot(...e1n), e1 = e1n.map(q => q / l1);
      const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
      const ring = (o, rr, k) => { const v = Math.cos(k / sid * 6.283), w = Math.sin(k / sid * 6.283), nn = [e1[0] * v + e2[0] * w, e1[1] * v + e2[1] * w, e1[2] * v + e2[2] * w]; return [[o[0] + nn[0] * rr, o[1] + nn[1] * rr, o[2] + nn[2] * rr], nn]; };
      for (let k = 0; k < sid; k++) {
        const [p0, n0] = ring(a, r0, k), [p1, n1] = ring(a, r0, k + 1), [q0] = ring(b2, r1, k), [q1] = ring(b2, r1, k + 1), nm = [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2, (n0[2] + n1[2]) / 2];
        tri3(BARK, p0, p1, q1, nm, [0, 0], [0, 0], [0, 0], col); tri3(BARK, p0, q1, q0, nm, [0, 0], [0, 0], [0, 0], col);
      }
    };
    let k0 = 0;
    for (const t of L.nara) {
      const r = frö(9000 + t.i), Ht = Math.max(5, t.h * 1.8), R = t.r, y0 = t.y0 ?? MARK_Y, cy = y0 + Ht * 0.62, ry = Ht * 0.38;
      const lut = [(r() - 0.5) * R * 0.15, (r() - 0.5) * R * 0.15], sr = Math.min(0.38, Math.max(0.12, R * 0.06));
      Cb.setHSL(0.08, 0.12, 0.2 + r() * 0.08);
      const topp = [t.x + lut[0], cy - ry * 0.1, t.z + lut[1]];
      cyl([t.x, y0 - 0.1, t.z], topp, sr, sr * 0.6, 7, Cb);
      const nk = Math.min(8, 5 + Math.floor(R / 2.5)), nb = Math.min(5, 3 + Math.floor(R / 3)), klasar = [];
      for (let k = 0; k < nk; k++) {
        const a = (k / nk) * 6.283 + r() * 0.7, up = k === 0 ? 1 : (r() * 1.4 - 0.45), hor = Math.sqrt(Math.max(0, 1 - up * up));
        klasar.push([t.x + lut[0] + Math.cos(a) * hor * R * 0.6, cy + up * ry * 0.58, t.z + lut[1] + Math.sin(a) * hor * R * 0.6, R * (0.5 + r() * 0.14)]);
      }
      for (let k = 0; k < nb; k++) { const kl = klasar[1 + (k * 2) % (nk - 1)], y = y0 + Ht * (0.3 + r() * 0.15), s0 = [t.x + lut[0] * 0.5, y, t.z + lut[1] * 0.5]; cyl(s0, [kl[0], kl[1] - kl[3] * 0.3, kl[2]], sr * 0.5, sr * 0.18, 5, Cb); }
      for (const [kx, ky, kz, rc] of klasar) {
        // klasen: ett slätt, lite knölig klot (ikosaeder 1); normalen blandas med hela kronans, så att kronan ljussätts som en helhet
        const sk = 0.82 + 0.3 * (ky - (cy - ry)) / (2 * ry);   // ljusare upptill
        Cl.copy(t.farg).multiplyScalar(sk);
        for (let q = 0; q < ik.count; q++) {
          const ox = ik.getX(q), oy = ik.getY(q), oz = ik.getZ(q), kn = 1 + (slump(Math.round(ox * 31 + oy * 47 + oz * 59) + t.i) - 0.5) * 0.24;
          const px = kx + ox * rc * kn, py = ky + oy * rc * 0.86 * kn, pz = kz + oz * rc * kn;
          const cx2 = (px - t.x - lut[0]) / R, cy3 = (py - cy) / ry, cz2 = (pz - t.z - lut[1]) / R, cl = Math.hypot(cx2, cy3, cz2) || 1;
          const nx = ox * 0.55 + cx2 / cl * 0.45, ny = oy * 0.55 + cy3 / cl * 0.45, nz = oz * 0.55 + cz2 / cl * 0.45, nl = Math.hypot(nx, ny, nz) || 1;
          const ao = 0.78 + 0.22 * Math.min(1, cl);   // mörkare inåt
          LOV.p.push(px, py, pz); LOV.n.push(nx / nl, ny / nl, nz / nl); LOV.c.push(Cl.r * ao, Cl.g * ao, Cl.b * ao);
        }
      }
      if (++k0 % 2 === 0) yield;
    }
    KB.lagg(natAv(LOV, lovMat('nara-lov', { map: null, alphaTest: 0, side: THREE.FrontSide, roughness: 0.95, envMapIntensity: 0.3 }), 'miljo-trad-nara'));
    yield;
    // längre bort: kartans kronor (ojämn ikosaeder, mindre detalj med avståndet); tallar som kartans
    const krona = n => { const t = new THREE.IcosahedronGeometry(1, n), p = t.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (slump(Math.round(p.getX(i) * 50 + p.getY(i) * 70 + p.getZ(i) * 90)) - 0.5) * 0.22; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } t.computeVertexNormals(); return t; };
    const tallGeo = () => { const a = new THREE.ConeGeometry(0.82, 1.25, 7).translate(0, -0.32, 0).toNonIndexed(), b2 = new THREE.ConeGeometry(0.6, 1.05, 7).translate(0, 0.45, 0).toNonIndexed(); const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b2.attributes.position.array], 3)); t.computeVertexNormals(); return t; };
    const mat = luft(new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.3 }), 'karttrad');
    for (const [namn, lista, geo] of [['miljo-trad-mid', L.mid, () => krona(1)], ['miljo-trad-langt', L.langt, () => krona(0)], ['miljo-trad-tall', L.tall, tallGeo]]) {
      if (!lista.length) continue;
      const im = new THREE.InstancedMesh(geo(), mat, lista.length);
      lista.forEach((t, k) => { im.setMatrixAt(k, M4.compose(V.set(t.x, MARK_Y + t.h * 0.8, t.z), Q.identity(), Sv.set(t.r, t.h, t.rz))); im.setColorAt(k, t.farg); });
      im.name = namn; im.matrixAutoUpdate = false; im.receiveShadow = true; im.castShadow = namn === 'miljo-trad-mid'; im.computeBoundingSphere(); KB.lagg(im);
      yield;
    }
    // långt bort: kort (två trianglar som vänder sig mot kameran) med hela kronan (ruta 2)
    if (L.kort.length) {
      const g = new THREE.PlaneGeometry(1, 1);
      const m = lovMat('kart-kort', { side: THREE.FrontSide, vertexColors: false });
      const f0 = m.onBeforeCompile;
      m.onBeforeCompile = (s, r) => {
        f0(s, r);
        s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
          vec4 mvC = modelViewMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
          vec4 mvPosition = mvC + vec4( position.x * length( instanceMatrix[0].xyz ), position.y * length( instanceMatrix[1].xyz ), 0.0, 0.0 );
          gl_Position = projectionMatrix * mvPosition;`).replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalize( vec3( position.x * 0.7, position.y * 0.7 + 0.35, 0.75 ) );');
      };
      const im = new THREE.InstancedMesh(g, m, L.kort.length);
      L.kort.forEach((t, k) => { im.setMatrixAt(k, M4.compose(V.set(t.x, MARK_Y + t.h * 0.8, t.z), Q.identity(), Sv.set(t.r * 2.1, t.h * 2.0, 1))); im.setColorAt(k, t.farg); });
      im.name = 'miljo-trad-kort'; im.matrixAutoUpdate = false; im.frustumCulled = false; KB.lagg(im);
    }
    KB.antalTrad = [L.nara.length, L.mid.length, L.langt.length, L.kort.length, L.tall.length];
  }

  // ---- steg: kartans bryggor och båtar ----
  function* kartBatar() {
    if (!KB.PL) return;
    const { modell, PL } = KB, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Cc = new THREE.Color();
    const BR = [];
    (modell.bryggor || []).forEach(([y, x0, x1]) => BR.push([x0, y + 0.5, x1 + 1, y + 0.5, 1.02]));
    (modell.bryggLinjer || []).forEach(l => BR.push(l));
    const ok = BR.map(([x0, y0, x1, y1, br]) => { const [a, b2] = PL.lok(x0, y0), [c, d] = PL.lok(x1, y1); return [a, b2, c, d, br * PL.m]; }).filter(([a, b2, c, d]) => !iUte((a + c) / 2, (b2 + d) / 2, -6));
    if (ok.length) {
      const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), luft(new THREE.MeshStandardMaterial({ color: 0xcdbb9c, roughness: 0.9, envMapIntensity: 0.4 }), 'kartbrygga'), ok.length);
      ok.forEach(([x0, z0, x1, z1, br], i) => bm.setMatrixAt(i, M4.compose(V.set((x0 + x1) / 2, VY + 0.45, (z0 + z1) / 2), Q.setFromAxisAngle(UP, Math.atan2(-(z1 - z0), x1 - x0)), Sv.set(Math.hypot(x1 - x0, z1 - z0), 0.3, br))));
      bm.name = 'karta-bryggor'; bm.matrixAutoUpdate = false; bm.receiveShadow = true; bm.computeBoundingSphere(); KB.lagg(bm);
    }
    yield;
    const sla = delar => { const pos = [], nor = [], col = []; delar.forEach(([gg, farg]) => { const n = gg.index ? gg.toNonIndexed() : gg; n.computeVertexNormals(); const c = new THREE.Color(farg), P = n.attributes.position, N = n.attributes.normal; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); } }); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return o; };
    const skrovForm = k => { const f = new THREE.Shape(), w = 0.17 * k, l = 0.5 * k; f.moveTo(-l, -w * 0.92); f.quadraticCurveTo(-l, -w, -l * 0.9, -w); f.lineTo(l * 0.2, -w); f.quadraticCurveTo(l * 0.82, -w * 0.85, l, 0); f.quadraticCurveTo(l * 0.82, w * 0.85, l * 0.2, w); f.lineTo(-l * 0.9, w); f.quadraticCurveTo(-l, w, -l, w * 0.92); f.lineTo(-l, -w * 0.92); return f; };
    const platta = (f, dj, y, cs = 3) => { const gg = new THREE.ExtrudeGeometry(f, { depth: dj, bevelEnabled: false, curveSegments: cs }); gg.rotateX(-Math.PI / 2); gg.translate(0, y, 0); return gg; };
    const lada = (w, h, d, x, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
    const batG = sla([[platta(skrovForm(1), 0.1, -0.03, 2), 0xfbfbf8], [platta(skrovForm(1.012), 0.016, -0.005, 2), 0x1f3550], [platta(skrovForm(0.9), 0.012, 0.093, 2), 0xb98a5b], [lada(0.36, 0.07, 0.24, -0.06, 0.1), 0xf7f7f4], [lada(0.3, 0.036, 0.25, -0.04, 0.13), 0x17232c], [lada(0.1, 0.045, 0.2, 0.15, 0.1), 0x22323d], [lada(0.38, 0.022, 0.26, -0.06, 0.168), 0xffffff]]);
    const batEnkel = sla([[platta(skrovForm(1), 0.13, -0.03, 1), 0xfbfbf8], [lada(0.36, 0.08, 0.24, -0.06, 0.1), 0xf2f2ef]]);   // långt bort: skrov och ruff
    const lista = (modell.batar || []).map(([px, py, vinkel, len], i) => { const [x, z] = PL.lok(px, py); return { x, z, rot: -vinkel * Math.PI / 180 - PL.vrid + (slump(i + 91) - 0.5) * 0.12, l: len * PL.m * 2.2, i, d: avst(x, z) }; }).filter(b => !iUte(b.x, b.z, -4) && !framfor(b.x, b.z));
    const mat = luft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.02, envMapIntensity: 0.9 }), 'kartbat');
    for (const [namn, del, geo] of [['karta-batar', lista.filter(b => b.d < 300), batG], ['karta-batar-langt', lista.filter(b => b.d >= 300), batEnkel]]) {
      if (!del.length) continue;
      const bi = new THREE.InstancedMesh(geo, mat, del.length);
      del.forEach((b, k) => { bi.setMatrixAt(k, M4.compose(V.set(b.x, VY + 0.02, b.z), Q.setFromAxisAngle(UP, b.rot), Sv.set(b.l, b.l, b.l))); bi.setColorAt(k, Cc.setHex(slump(b.i + 3) < 0.18 ? 0xc9d6e4 : slump(b.i + 4) < 0.12 ? 0xe8e0d0 : 0xffffff)); });
      bi.name = namn; bi.matrixAutoUpdate = false; bi.computeBoundingSphere(); KB.lagg(bi);
    }
    const segel = lista.filter(b => slump(b.i + 71) < 0.32 && b.d < 700);
    if (segel.length) {
      const mi = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.012, 1.15, 4).translate(0.04, 0.66, 0), luft(new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.4, metalness: 0.3 }), 'kartmast'), segel.length);
      segel.forEach((b, k) => mi.setMatrixAt(k, M4.compose(V.set(b.x, VY + 0.02, b.z), Q.setFromAxisAngle(UP, b.rot), Sv.set(b.l, b.l, b.l))));
      mi.name = 'karta-master'; mi.matrixAutoUpdate = false; mi.computeBoundingSphere(); KB.lagg(mi);
    }
    // egna båtar: färden prövas mot kartans vatten (4 m marginal) och bryggor (8 m); en båt vars väg korsar land eller en brygga göms
    const brL = ok.map(([x0, z0, x1, z1]) => [x0, z0, x1, z1]);
    const narBrygga = (x, z) => brL.some(([x0, z0, x1, z1]) => { const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < 8; });
    const narLand = (x, z) => PAAND.land(x, z) || PAAND.land(x + 4, z) || PAAND.land(x - 4, z) || PAAND.land(x, z + 4) || PAAND.land(x, z - 4);
    STAT.batRutter = BATAR.map(b => { for (let t = 0; t < 900; t += 2) { const [x, z] = b.rorelse(t); if (narLand(x, z) || narBrygga(x, z)) { b.g.visible = false; b.dold = true; return [b.g.name, 'dold', Math.round(x), Math.round(z)]; } } return [b.g.name, 'fri']; });
  }

  // ---- byggkön: allt byggs i ledig tid, i bitar om högst ~6 ms, närmast först ----
  // Varje steg är en generator: yield = en bit klar (fortsätt i nästa lediga stund), yield löfte = vänta på det (filer).
  const steg = (namn, fn) => [namn, function* () { yield; const o = fn(); if (o) { o.userData.miljo = namn; grupp.add(o); } }];
  const KO = [
    ['bebott', bebottG], ['blommor', blommornaG], steg('rekvisita', rekvisita), steg('markvaxter', markvaxter), steg('folk', folket),
    /* (inget skum längs kajen: inga skumlinjer) */ steg('eka', () => { const o = FAB.eka(44, VY + 0.02, ZK1 + 1.9, Math.PI / 2); o.visible = false; o.userData.visaMedStrand = true; return o; })   /* ekan visas först när stranden (radhus-sjo) visas */, steg('segelbat', segelbat), steg('motorbat', motorbat),
    ['karta', kartaForbered], ['klass', kartKlass], ['mark', kartMark], ['nara-hus', naraHus], ['kantsten', kartKantsten], ['skyltar', kartSkyltar], ['nara-trad', kartTrad], ['grasprov', function* () { const g = KB.stil && KB.stil.gras; if (g && g.forbered) yield* g.forbered(); }], ['hus', kartHus], ['kvarter', kartKvarter], ['bilar', kartBilar], ['batar', kartBatar],
    ['uppladdning', () => uppladdning(() => [KB.basTex, KB.lovTex, KB.stil && KB.stil.mat.bildTak.map, GLAS && GLAS.map, GLAS && GLAS.emissiveMap])],
    ['vass', vassG], ['bojar', bojarG], ['kompilera', kompilera],
  ];
  const STAT = { bitar: 0, maxBit: 0, over8: 0, over50: 0, langsta: [], start: 0, slut: 0, steg: {} };
  grupp.userData.stat = STAT;
  const tider = STAT.steg;
  let klarOk; const klar = new Promise(ok => (klarOk = ok));
  let kIdx = 0, aktiv = null, vantar = false;
  const ledig = f => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(() => f(null), 16));
  const BUDGET = 6;
  function kor(dl) {
    if (vantar) return;
    const t0 = performance.now(), budget = dl && !dl.didTimeout ? Math.max(1, Math.min(BUDGET, dl.timeRemaining() - 1)) : BUDGET;
    if (!STAT.start) STAT.start = t0;
    vaktKrok();
    do {
      if (!aktiv) {
        if (kIdx >= KO.length) { STAT.slut = performance.now(); grupp.userData.klar = true; grupp.userData.tider = tider; klarOk(grupp); return; }
        const [namn, gen] = KO[kIdx++]; aktiv = { namn, it: gen(), ms: 0, n: 0 }; (STAT.tidlinje || (STAT.tidlinje = [])).push([namn, Math.round(performance.now())]);
      }
      const s0 = performance.now(); let r;
      try { r = aktiv.it.next(); } catch (e) { console.warn('radhus-miljo:', aktiv.namn, e); r = { done: true }; }
      const dt = performance.now() - s0; aktiv.ms += dt;
      if (dt > 8) STAT.langsta.push([aktiv.namn, Math.round(dt), aktiv.n]);   // (n: vilken bit i steget)
      aktiv.n++;
      if (r.done) { tider[aktiv.namn] = Math.round(aktiv.ms); aktiv = null; }
      else if (r.value && typeof r.value.then === 'function') { vantar = true; r.value.then(() => 0, () => 0).then(() => { vantar = false; ledig(kor); }); break; }
    } while (performance.now() - t0 < budget);
    const bit = performance.now() - t0; STAT.bitar++; STAT.maxBit = Math.max(STAT.maxBit, Math.round(bit * 10) / 10); if (bit > 8) STAT.over8++; if (bit > 50) STAT.over50++;
    if (!vantar) ledig(kor);
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(() => ledig(kor))); else setTimeout(() => kor(null), 0);

  // ---- kompileringsvakten: ett nytt nät (eller ett som fått nytt material när dess glb laddats) visas först när dess
  // skuggare har kompilerats i förväg (compileAsync: parallellt där drivrutinen kan) och texturerna laddats upp, en per
  // ledig stund. Annars kompileras skuggaren mitt i en bildruta och bilden hackar (långa uppgifter på 100–1000 ms).
  // Vakten hakar i scenens onBeforeRender (före varje bild): nya nät göms innan bilden ritas, kompileras sedan utanför bilden.
  const KAM = new THREE.PerspectiveCamera(); KAM.position.set(MITT[0], 40, MITT[1] + 80); KAM.updateMatrixWorld();
  const KOMP = []; let SC = null, VAKT_TILL = Infinity;
  const nyttMat = o => (Array.isArray(o.material) ? o.material : [o.material]).some(m => m && !renderer.properties.get(m).currentProgram);
  function vaktDolj() {
    // dold grupp: värden (hus3d) lägger sin tillsats och kompilerar själv innan den visas, ett program per material i stället för två
    if (performance.now() > VAKT_TILL || !grupp.visible) return;
    grupp.traverse(o => {
      if (!(o.isMesh || o.isPoints || o.isLine) || o.userData.__vantar || !o.visible || !nyttMat(o)) return;
      o.visible = false; o.userData.__vantar = true; KOMP.push(o); STAT.vaktat = (STAT.vaktat || 0) + 1;
    });
    if (KOMP.length) setTimeout(vaktKompilera, 0);
  }
  function vaktKompilera() {
    while (KOMP.length) {
      const o = KOMP.shift(); let p;
      o.visible = true;
      try { p = renderer.compileAsync(o, KAM, SC); } catch (e) { p = Promise.resolve(); }
      o.visible = false;
      p.catch(() => 0).then(() => {
        const tex = []; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m && ['map', 'normalMap', 'emissiveMap', 'alphaMap', 'roughnessMap'].forEach(k => m[k] && m[k].image && tex.push(m[k])));
        const nasta = () => { const t = tex.shift(); if (t) { renderer.initTexture(t); ledig(nasta); } else { o.visible = true; o.userData.__vantar = false; } };
        ledig(nasta);
      });
    }
  }
  function vaktKrok() {
    if (SC || !renderer || !renderer.compileAsync || !renderer.properties) return;
    let sc = grupp; while (sc.parent) sc = sc.parent; if (!sc.isScene) return;
    SC = sc; const f0 = sc.onBeforeRender;
    sc.onBeforeRender = function (...a) { vaktDolj(); return f0.apply(this, a); };
  }
  klar.then(() => { VAKT_TILL = performance.now() + 60000; });   // glb som laddas sent fångas en minut till

  // skuggarna kompileras i förväg (parallellt där drivrutinen kan: KHR_parallel_shader_compile), med scenens ljus
  function* kompilera() {
    if (!renderer || !renderer.compileAsync || !grupp.visible) return;
    let s = grupp; while (s.parent) s = s.parent;
    const kam = new THREE.PerspectiveCamera(); kam.position.set(MITT[0], 40, MITT[1] + 80); kam.updateMatrixWorld();
    yield renderer.compileAsync(grupp, kam, s.isScene ? s : null).catch(e => console.warn('radhus-miljo: kompilering', e));
  }

  // ---- per bildruta ----
  function uppdatera(t) {
    VU.uTid.value = t;
    for (const b of BATAR) {
      const [x, z, dx, dz] = b.rorelse(t), yaw = Math.atan2(dx, dz);
      b.g.position.set(x, VY + b.gung * Math.sin(t * 1.3 + x * 0.1) - 0.05, z);
      b.g.rotation.set((b.stampa || 0) * -1 + 0.02 * Math.sin(t * 0.9), yaw, b.lut * (b.kol ? Math.sin(t * 1.1) * 0.5 : 1) + 0.03 * Math.sin(t * 1.7 + 1));
    }
  }
  let NATT = 0;
  function natt(sken) {
    const s = Math.min(1, Math.max(0, sken)); NATT = s;
    VU.uNatt.value = s; VU.uLampa.value = s;
    LJUS.value.copy(LJUS_DAG).lerp(LJUS_NATT, s);
    LUFT.value.copy(LUFT_DAG).lerp(LUFT_NATT, s);
    if (KB.stil) KB.stil.satKvall(s);                       // kartans fasader: tända fönster
    if (GLAS) GLAS.emissiveIntensity = s * 1.5;             // de närmaste husens fönster
  }
  // natten sätts om när stilen och glaset har byggts (visaren kan ha satt den tidigare)
  klar.then(() => natt(NATT));

  return {
    grupp, uppdatera, natt, kredit: KREDIT, klar, VU,
    get framsteg() { return Math.min(1, (kIdx - (aktiv ? 1 : 0)) / KO.length); },
  };
}
