/* Radhusen i första etappen (Widerlöv: Hus 1–9, 5 rum, 140 m²), tolkade från
   planritningarna foto/widerlov/ritning1–3.jpg och renderingarna foto/widerlov/bild01–12.jpg.
   Ritningarna är ej skalenliga; måtten är avvägda så att planerna och fasaderna stämmer.

   GEMENSAMT KOORDINATSYSTEM (meter), delas av radhus-ute.js, radhus-inne.js och hus3d.js:
   - y uppåt. Marken/kajen vid husen: y = 0.
   - Raden går längs x. Enhet k (0..8 = Hus 1..9, vänster → höger sett från vattnet) ligger i
     x ∈ [k·B, (k+1)·B]. Lägenhetsskiljande väggar ligger mitt på gränserna, 0,3 m tjocka.
   - z tvärs: gatufasaden (entrén) i z = 0, vattenfasaden i z = D. Vattnet ligger åt +z.
   - Enhetens lokala system: u = x − k·B (0..B, mätt från vänster gräns SETT FRÅN VATTNET, dvs.
     u växer åt +x), z som ovan. Sett från gatan ligger u = 0 alltså till höger.
   - Ytterväggarna är T tjocka och ligger INNANFÖR konturen: gatufasadens insida z = T,
     vattenfasadens insida z = D − T. Gaveln vid Hus 1 och Hus 9 likaså (x = T resp. 9B − T).
   - Öppningar: { u: vänsterkant (lokalt u), b: bredd, sill: underkant över våningens golv,
     h: höjd, typ: 'f' fönster | 'd' dörr | 'dg' glasdörr | 'sk' skjutparti | 'rund' runt fönster (b = diameter) }. */

export const B = 5.6;          // enhetens bredd (gräns till gräns)
export const D = 12.4;         // husdjup, gatufasad → vattenfasad
export const T = 0.3;          // ytterväggens tjocklek
export const MV = 0.1;         // innerväggens tjocklek
export const ANTAL = 9;

// Våningarnas golv (färdigt golv) och bjälklagets tjocklek
export const PLAN = [
  { namn: 'Entréplan', golv: 0.15, takhojd: 2.6 },
  { namn: 'Övre plan', golv: 3.05, takhojd: 2.5 },
  { namn: 'Takvåning', golv: 5.95, takhojd: 2.45 },
];
export const BJALK = 0.3;      // golv till underliggande tak: golv(n+1) − (golv(n) + takhojd(n)) ≈ 0,3

// Takvåningen är indragen: allrummet ligger mellan z3a och z3b, terrasser på båda sidor
export const Z3A = 3.2;        // takvåningens gatuvägg (utsida)
export const Z3B = 8.5;        // takvåningens vattenvägg (utsida)
export const TAK = { nock: 9.05, fot: 8.75, utsprang: 0.35, lutning: 'mot vattnet' }; // låg pulpet över allrummet
export const RACKE = 1.1;      // glasräckenas höjd över terrassgolvet (y = PLAN[2].golv)

// Fasadöppningar per enhet. Samma för alla nio (Hus 9 har dessutom gavelfönster, Hus 1 ett enda högst upp).
export const OPPNINGAR = {
  vatten: [   // vattenfasaden z = D (plan 0, 1) och takvåningens vattenvägg z = Z3B (plan 2)
    // vardagsrummets glasparti mot terrassen: ett tvådelat fönster (bröstning 0,5 m), en mörk bred post och en
    // altandörr som öppnas utåt. u, b, h är hela partiets mått (typ 'sk' som förut); delarna ligger i fonster och dorr.
    { plan: 0, u: 1.08, b: 3.27, sill: 0, h: 2.3, typ: 'sk',
      fonster: { u: 1.08, b: 2.17, sill: 0.5, h: 1.8 }, dorr: { u: 3.35, b: 1.0 } },
    { plan: 1, u: 1.0, b: 1.05, sill: 0.95, h: 1.15, typ: 'f' },        // sovrum vänster
    { plan: 1, u: 3.45, b: 1.05, sill: 0.95, h: 1.15, typ: 'f' },       // sovrum höger
    { plan: 2, u: 2.8, b: 1.06, sill: 0, h: 2.15, typ: 'dg' },           // glasdörr ut till terrassen (ritning 3, bredvid trapphålet)
    { plan: 2, u: 0.75, b: 1.5, sill: 0.55, h: 1.5, typ: 'rund' },      // runt fönster över trapphålet (diameter 1,5 – stort som i renderingarna)
  ],
  gata: [     // gatufasaden z = 0 (plan 0, 1) och takvåningens gatuvägg z = Z3A (plan 2); u mätt som ovan
    { plan: 0, u: 0.85, b: 1.0, sill: 0, h: 2.1, typ: 'd' },            // entrédörr (hallen)
    { plan: 0, u: 3.1, b: 1.5, sill: 0.85, h: 1.3, typ: 'f' },          // matplatsen
    { plan: 1, u: 0.95, b: 1.45, sill: 0.9, h: 1.2, typ: 'f' },         // sovrum mot gatan
    { plan: 1, u: 3.6, b: 1.0, sill: 0.9, h: 1.2, typ: 'f' },
    { plan: 2, u: 0.95, b: 1.4, sill: 0.8, h: 1.3, typ: 'f' },
    { plan: 2, u: 3.6, b: 0.9, sill: 0, h: 2.1, typ: 'dg' },            // dörr ut till gatuterrassen
  ],
  // Gavlarna är olika (bild01, bild02, bild05 och ritningarna); här är u mätt längs z från gatan.
  // gavel = Hus 9:s gavel (x = 9B, kökssidan), gavel1 = Hus 1:s gavel (x = 0, trappsidan, nästan helt sluten).
  gavel: [
    { plan: 0, u: 1.0, b: 0.75, sill: 0.45, h: 1.75, typ: 'f' },        // matplatsen, två höga fönster
    { plan: 0, u: 3.1, b: 0.75, sill: 0.45, h: 1.75, typ: 'f' },
    { plan: 0, u: 7.0, b: 0.6, sill: 1.35, h: 0.75, typ: 'f' },         // litet högt fönster vid köket
    { plan: 0, u: 9.6, b: 2.1, sill: 0.15, h: 2.05, typ: 'f' },         // vardagsrummets stora tvådelade fönster
    { plan: 1, u: 1.0, b: 0.8, sill: 0.95, h: 1.15, typ: 'f' },
    { plan: 1, u: 3.0, b: 0.8, sill: 0.95, h: 1.15, typ: 'f' },
    { plan: 1, u: 7.6, b: 0.55, sill: 0.95, h: 1.15, typ: 'f' },
    { plan: 1, u: 10.1, b: 0.85, sill: 0.95, h: 1.15, typ: 'f' },
    { plan: 2, u: 5.2, b: 0.9, sill: 0.8, h: 1.2, typ: 'f' },
  ],
  gavel1: [
    { plan: 2, u: 6.9, b: 0.5, sill: 0.8, h: 1.2, typ: 'f' },
  ],
};

// Rummen (lokalt u, z), insida väggar. Från ritningarna; används av inredningen och för etiketter.
export const RUM = [
  // Entréplan
  { plan: 0, namn: 'Hall', u0: 0.15, u1: 2.2, z0: T, z1: 3.75 },
  { plan: 0, namn: 'Bad', u0: 0.15, u1: 2.15, z0: 3.75, z1: 6.0 },
  { plan: 0, namn: 'Trappa', u0: 0.15, u1: 2.3, z0: 6.1, z1: 8.2 },
  { plan: 0, namn: 'Matplats', u0: 2.3, u1: B - 0.15, z0: T, z1: 4.3 },
  { plan: 0, namn: 'Kök', u0: 2.3, u1: B - 0.15, z0: 4.3, z1: 8.5 },
  { plan: 0, namn: 'Vardagsrum', u0: 0.15, u1: B - 0.15, z0: 8.4, z1: D - T },
  // Övre plan
  { plan: 1, namn: 'Sovrum', u0: 0.15, u1: B - 0.15, z0: T, z1: 3.9 },
  { plan: 1, namn: 'Kilk', u0: 0.15, u1: 2.35, z0: 3.9, z1: 6.0 },
  { plan: 1, namn: 'Bad', u0: 3.5, u1: B - 0.15, z0: 3.9, z1: 6.1 },
  { plan: 1, namn: 'Trappa', u0: 0.15, u1: 2.35, z0: 6.1, z1: 8.2 },
  { plan: 1, namn: 'Tvätt', u0: 3.5, u1: B - 0.15, z0: 6.1, z1: 8.3 },
  { plan: 1, namn: 'Sovrum', u0: 0.15, u1: 2.75, z0: 8.4, z1: D - T },
  { plan: 1, namn: 'Sovrum', u0: 2.85, u1: B - 0.15, z0: 8.4, z1: D - T },
  // Takvåning
  { plan: 2, namn: 'Allrum', u0: 0.15, u1: B - 0.15, z0: Z3A + T, z1: Z3B - T },
  { plan: 2, namn: 'Trappa', u0: 0.15, u1: 2.35, z0: 6.0, z1: 8.0 },
];

// Fast inredning som ritningarna visar
export const INREDNING = {
  plan0: {
    garderober: { langs: 'u = 0.15', z0: 0.5, z1: 3.6, djup: 0.6, delar: ['G', 'G', 'L', 'G', 'G'] },
    kok: { banklangs: 'u = B − 0.15', z0: 4.4, z1: 7.6, djup: 0.62, spis: 5.2, diskho: 6.6,
           hogskap: { u0: 2.3, u1: 2.95, z0: 4.45, z1: 6.1, delar: ['M/U', 'K', 'F'] },
           bardisk: { u0: 3.6, u1: B - 0.15, z0: 7.7, z1: 8.4 } },
    bad: ['wc', 'handfat', 'dusch (hörn, kvartscirkel)'],
  },
  plan1: { bad: ['wc', 'handfat', 'dusch (hörn)'], tvatt: ['tvättmaskin', 'torktumlare', 'bänk'], sovrumGata: ['garderob med skjutdörrar längs u = 0.15'] },
};

// Utemiljön vid vattnet (från renderingarna)
export const UTE = {
  terrass: { z0: D, z1: D + 3.0, hojd: 0.45, golv: 'trädäck' },       // varje enhets uteplats, upphöjd
  skarm: { b: 0.08, h: 2.65, djup: 2.55, material: 'liggande träribbor' }, // träskärm mellan uteplatserna
  markis: { y: 2.7, djup: 1.2, b: 3.6 },                                  // tunt skärmtak över glaspartiet
  planteringar: true, lyktstolpar: 'var annan gräns, klassisk lykta', trappor: 'breda trappsteg ner till kajen',
  kaj: { z0: D + 3.0, z1: D + 7.0, kant: 'lodrät träpanel (gul ek) ner i vattnet', vattenYta: -0.9 },
  gata: { z0: -6, z1: 0, belaggning: 'ljus betong/plattor', grasPaGavlar: true },
  farger: { puts: '#c0b8ad', tak: '#5d6166', fonsterkarm: '#232527', tra: '#8f4628', glas: 'svagt blågrön', kaj: '#d9b27a', racke: 'glas med tunn ljus överliggare' },
};

// Kamerans standardvyer i världskoordinater ges av hus3d.js utifrån enhetens x0 = k·B.

// ---------- uteplatsernas, takterrassernas och gatuterrassernas möblering, hus för hus ----------
// Husen är lika, men ingen möblerar lika. Allt är bestämt per husnummer (ingen slump) och ritas instansat av
// radhus-ute.js. x = lokalt u, z = världens z (mitt), rot runt y (0 = framsidan mot +z, vattnet), farg = textilen.
// Fri gång hålls överallt: uteplatsen u ≥ 3,35 framför altandörren, takterrassen z 8,5–9,6 för u 2,7–4,0,
// gatuterrassen z 2,2–3,2. FOTAVTRYCK ger golvytan [bredd, djup] (hinderrutorna för den som går).
export const TEXTIL = { sand: '#cbbfa9', krita: '#e4dccd', salvia: '#8f9c86', terra: '#a8694c', dis: '#75899a', skiffer: '#586167' };
export const FOTAVTRYCK = {
  matbord: [1.8, 0.8], stol: [0.5, 0.5], cafebord: [0.66, 0.66], soffa: [1.8, 0.82], fatolj: [0.78, 0.78], soffbord: [0.9, 0.55],
  solsang: [0.68, 1.95], parasoll: [0.5, 0.5], matta: null, olivtrad: [0.46, 0.46], lavendel: [0.36, 0.36], ortlada: [0.95, 0.38], lykta: [0.2, 0.2], pall: [0.4, 0.4],
};
const TX = TEXTIL, HV = Math.PI;
const matgrupp = (x, z, farg) => [{ typ: 'matbord', x, z, rot: 0 },
  ...[-0.6, 0, 0.6].flatMap(d => [{ typ: 'stol', x: x + d, z: z - 0.6, rot: 0, farg }, { typ: 'stol', x: x + d, z: z + 0.6, rot: HV, farg }])];
const cafe = (x, z, farg) => [{ typ: 'cafebord', x, z, rot: 0 }, { typ: 'stol', x: x - 0.62, z, rot: HV / 2, farg }, { typ: 'stol', x: x + 0.62, z, rot: -HV / 2, farg }];
const o = (typ, x, z, rot = 0, farg = TX.krita) => ({ typ, x, z, rot, farg });
const U0 = D, TG = Z3B;   // däckets resp. takterrassens början
export const MOBLERING = [
  { // Hus 1: middag för sex, loungen på taket
    uteplats: [...matgrupp(2.1, U0 + 1.5, TX.sand), o('olivtrad', 5.1, U0 + 0.45), o('lavendel', 5.15, U0 + 1.0)],
    tak: [o('matta', 1.55, 10.3, 0, TX.sand), o('soffa', 1.5, 9.1, 0, TX.krita), o('soffbord', 1.5, 10.2), o('fatolj', 1.0, 11.3, HV - 0.2, TX.salvia), o('fatolj', 2.2, 11.3, HV + 0.2, TX.salvia), o('olivtrad', 5.05, 11.7), o('lykta', 3.1, 11.8)],
    gata: [...cafe(2.2, 1.2, TX.sand), o('ortlada', 4.85, 0.62)] },
  { // Hus 2: loungen på uteplatsen, långbordet på taket
    uteplats: [o('matta', 1.65, U0 + 1.45, 0, TX.dis), o('soffa', 1.5, U0 + 0.62, 0, TX.krita), o('soffbord', 1.55, U0 + 1.6), o('fatolj', 2.85, U0 + 1.65, -HV / 2 - 0.15, TX.dis), o('lavendel', 5.1, U0 + 0.4), o('lavendel', 5.15, U0 + 0.85)],
    tak: [...matgrupp(2.4, 10.55, TX.dis), o('ortlada', 4.85, 11.75), o('lavendel', 0.5, 11.75)],
    gata: [o('fatolj', 1.6, 1.0, 0.25, TX.krita), o('pall', 2.35, 0.95), o('lavendel', 5.1, 0.6)] },
  { // Hus 3: solstolarna under parasollen
    uteplats: [o('solsang', 0.95, U0 + 1.35, 0, TX.krita), o('solsang', 2.35, U0 + 1.35, 0, TX.krita), o('parasoll', 1.65, U0 + 1.5, 0, TX.terra), o('ortlada', 4.95, U0 + 0.35)],
    tak: [o('matta', 1.3, 10.6, 0, TX.terra), o('fatolj', 0.95, 10.0, 0.25, TX.terra), o('pall', 1.75, 10.15), o('olivtrad', 0.6, 11.7), o('lavendel', 5.1, 11.75), o('lavendel', 4.6, 11.75)],
    gata: [o('ortlada', 0.8, 0.6), o('ortlada', 1.85, 0.6), o('lavendel', 2.65, 0.6)] },
  { // Hus 4: matgrupp med lykta, två solsängar på taket
    uteplats: [...matgrupp(2.4, U0 + 1.45, TX.terra), o('lavendel', 5.1, U0 + 0.4), o('olivtrad', 0.55, U0 + 0.5)],
    tak: [o('solsang', 0.95, 10.75, 0, TX.sand), o('solsang', 2.05, 10.75, 0, TX.sand), o('pall', 2.75, 10.4), o('olivtrad', 5.05, 11.65)],
    gata: [...cafe(1.9, 1.1, TX.terra), o('lavendel', 5.1, 0.6), o('lavendel', 4.6, 0.6)] },
  { // Hus 5: nästan tomt, ett litet kaffebord
    uteplats: [...cafe(1.75, U0 + 1.1, TX.skiffer)],
    tak: [...matgrupp(2.3, 10.8, TX.krita), o('parasoll', 4.75, 11.2, 0, TX.krita)],
    gata: [o('olivtrad', 5.05, 0.65)] },
  { // Hus 6: lounge och örter, matgrupp på taket
    uteplats: [o('matta', 1.6, U0 + 1.5, 0, TX.terra), o('soffa', 0.72, U0 + 1.45, HV / 2, TX.salvia), o('soffbord', 1.75, U0 + 1.45, HV / 2), o('fatolj', 2.8, U0 + 1.4, -HV / 2, TX.krita), o('ortlada', 4.95, U0 + 0.35), o('lykta', 2.6, U0 + 2.35)],
    tak: [...matgrupp(2.4, 10.55, TX.salvia), o('olivtrad', 5.05, 11.7), o('lavendel', 4.5, 11.8)],
    gata: [o('matta', 1.9, 1.35, 0, TX.salvia), o('fatolj', 1.4, 1.2, 0.5, TX.salvia), o('fatolj', 2.5, 1.2, -0.5, TX.salvia), o('lavendel', 0.5, 0.6)] },
  { // Hus 7: kaffebord och parasoll, stor lounge på taket
    uteplats: [...cafe(1.65, U0 + 1.2, TX.dis), o('olivtrad', 5.1, U0 + 0.45), o('lykta', 0.45, U0 + 2.3)],
    tak: [o('matta', 1.65, 10.75, 0, TX.dis), o('soffa', 1.7, 11.66, HV, TX.dis), o('soffbord', 1.7, 10.75), o('fatolj', 0.75, 9.9, 0.45, TX.krita), o('parasoll', 4.7, 11.3, 0, TX.sand)],
    gata: [...cafe(2.1, 1.15, TX.dis)] },
  { // Hus 8: matgrupp med lykta, kaffehörna på taket
    uteplats: [...matgrupp(2.4, U0 + 1.45, TX.salvia), o('ortlada', 4.95, U0 + 0.35), o('lavendel', 5.15, U0 + 0.85)],
    tak: [...cafe(1.5, 10.7, TX.terra), o('ortlada', 0.8, 11.75), o('ortlada', 1.9, 11.75), o('olivtrad', 5.05, 11.7)],
    gata: [o('solsang', 1.3, 1.45, 0.1, TX.krita), o('lavendel', 5.1, 0.6)] },
  { // Hus 9: solstol och bok på uteplatsen, middag med parasoll på taket
    uteplats: [o('solsang', 1.3, U0 + 1.35, 0.12, TX.salvia), o('pall', 1.98, U0 + 1.0), o('fatolj', 2.75, U0 + 1.0, -0.35, TX.krita), o('olivtrad', 0.5, U0 + 0.45)],
    tak: [...matgrupp(2.3, 10.65, TX.terra), o('parasoll', 4.7, 11.3, 0, TX.terra), o('lavendel', 0.5, 11.75)],
    gata: [o('ortlada', 1.5, 0.6), o('olivtrad', 0.5, 0.65), o('lavendel', 2.3, 0.6)] },
];
// golvytan ett föremål tar (axelparallell ruta i enhetens system), för gångvägarna; null = man går över den
export function golvruta(m) {
  const f = FOTAVTRYCK[m.typ]; if (!f) return null;
  const c = Math.abs(Math.cos(m.rot)), s = Math.abs(Math.sin(m.rot)), w = (f[0] * c + f[1] * s) / 2, d = (f[0] * s + f[1] * c) / 2;
  return { u0: m.x - w, u1: m.x + w, z0: m.z - d, z1: m.z + d, typ: 'mobel', namn: m.typ };
}
