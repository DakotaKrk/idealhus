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

// Fasadöppningar per enhet. Samma för alla nio (Hus 1 och 9 har dessutom gavelfönster).
export const OPPNINGAR = {
  vatten: [   // vattenfasaden z = D (plan 0, 1) och takvåningens vattenvägg z = Z3B (plan 2)
    { plan: 0, u: 1.1, b: 3.2, sill: 0, h: 2.35, typ: 'sk' },           // vardagsrummets glasparti mot terrassen
    { plan: 1, u: 1.0, b: 1.05, sill: 0.95, h: 1.15, typ: 'f' },        // sovrum vänster
    { plan: 1, u: 3.45, b: 1.05, sill: 0.95, h: 1.15, typ: 'f' },       // sovrum höger
    { plan: 2, u: 2.65, b: 0.9, sill: 0, h: 2.15, typ: 'dg' },           // glasdörr ut till terrassen (ritning 3: u 2,65–3,55, bredvid trapphålet)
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
  gavel: [    // gavlarna (x = 0 för Hus 1, x = 9B för Hus 9); här är u mätt längs z från gatan
    { plan: 0, u: 6.0, b: 0.9, sill: 0.9, h: 1.2, typ: 'f' },
    { plan: 1, u: 5.0, b: 0.9, sill: 0.9, h: 1.2, typ: 'f' },
    { plan: 2, u: 4.6, b: 1.2, sill: 0.75, h: 1.2, typ: 'rund' },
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
  skarm: { b: 0.08, h: 2.3, djup: 2.6, material: 'liggande träribbor' }, // träskärm mellan uteplatserna
  markis: { y: 2.7, djup: 1.2, b: 3.6 },                                  // tunt skärmtak över glaspartiet
  planteringar: true, lyktstolpar: 'var annan gräns, klassisk lykta', trappor: 'breda trappsteg ner till kajen',
  kaj: { z0: D + 3.0, z1: D + 7.0, kant: 'lodrät träpanel (gul ek) ner i vattnet', vattenYta: -0.9 },
  gata: { z0: -6, z1: 0, belaggning: 'ljus betong/plattor', grasPaGavlar: true },
  farger: { puts: '#f1efea', tak: '#5d6166', fonsterkarm: '#2b2e31', tra: '#a0612f', glas: 'svagt blågrön', kaj: '#d9b27a', racke: 'glas med tunn ljus överliggare' },
};

// Kamerans standardvyer i världskoordinater ges av hus3d.js utifrån enhetens x0 = k·B.
