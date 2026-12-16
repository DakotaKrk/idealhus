/* Karlholm Strand – kartans film: kamerans väg när man rullar genom avsnittet.
   Ren matematik (ingen three.js), så att vägen kan provas för sig: verktyg i node eller i sidan.
   Nycklarna står i illustrationens bildpunkter (x österut, y söderut) och meter över marken. Vägen läggs genom nycklarna,
   slätas ut och delas upp så att den upplevda farten (flyttning i förhållande till avståndet + vridning) är jämn hela vägen.
   Samma rullningsläge ger alltid samma bild: baklänges är exakt samma film. */
export const KAPITEL = [
  { id: 'bruket', namn: 'Bruket', text: 'Eventhall, garage, verkstäder, hotell och restaurang.' },
  { id: 'kanalen', namn: 'Kanalen', text: 'Hus på båda sidor om vattnet.' },
  { id: 'marinan', namn: 'Marinan', text: 'Upp till 500 båtplatser och 260 m betongbryggor.' },
  { id: 'terasshusen', namn: 'Terasshusen', text: 'Nio radhus i tre plan, direkt vid vattnet.' },
  { id: 'utforska', namn: 'Utforska själv', text: 'Dra för att snurra. Tryck på en punkt.' },
];
// [kamera x, y, höjd m, siktpunkt x, y, höjd m, bildvinkel, kapitel]
const VAG = [
  [60, 690, 170, 280, 410, 8, 34, 'bruket'],
  [185, 590, 74, 320, 410, 8, 40, 'bruket'],
  [290, 560, 52, 420, 490, 6, 42, 'bruket'],
  [385, 500, 40, 500, 600, 4, 42, 'kanalen'],
  [480, 580, 30, 580, 700, 4, 42, 'kanalen'],
  [565, 690, 34, 680, 760, 6, 42, 'kanalen'],
  [690, 800, 56, 800, 690, 5, 42, 'marinan'],
  [830, 735, 36, 850, 590, 3, 42, 'marinan'],
  [862, 640, 25, 800, 520, 3, 42, 'marinan'],
  [815, 560, 24, 725, 575, 5, 42, 'terasshusen'],
  [778, 556, 22, 702, 618, 5, 42, 'terasshusen'],
];
const UT_LIGG = [[850, 600, 52, 694, 606, 5, 41, 'terasshusen'], [985, 770, 200, 720, 520, 0, 36, 'utforska']];
const UT_STA = [[762, 480, 62, 694, 600, 5, 41, 'terasshusen'], [570, 250, 240, 700, 500, 0, 36, 'utforska']];

/* o: { X, Z (bildpunkt -> värld), SM (världen per meter), hogkant, start, slut: { pos, sikt, fov, fx, fy } }
   start/slut är översiktens vyer (räknade av karta3d.js, de beror på skärmens form). */
export function byggResa(o) {
  const bred = o.hogkant ? 1.42 : 1;                       // på högkant: större bildvinkel, annars blir det ett kikarsikte
  const nyckel = (n) => [o.X(n[0]), Math.log(n[2] * o.SM), o.Z(n[1]), o.X(n[3]), n[5] * o.SM, o.Z(n[4]), n[6] * bred, 0, o.hogkant ? .36 : .1];   // bilden skjuts uppåt: mindre tom himmel, mer område
  const vy = (v) => [v.pos[0], Math.log(v.pos[1]), v.pos[2], v.sikt[0], v.sikt[1], v.sikt[2], v.fov, v.fx, v.fy];
  const lista = [...VAG, ...(o.hogkant ? UT_STA : UT_LIGG)], N = [vy(o.start), ...lista.map(nyckel), vy(o.slut)];
  const avst = (a, b) => {
    const ya = Math.exp(a[1]), yb = Math.exp(b[1]), d = (Math.hypot(a[0] - a[3], ya - a[4], a[2] - a[5]) + Math.hypot(b[0] - b[3], yb - b[4], b[2] - b[5])) / 2;
    const f = (q, y) => { const v = [q[3] - q[0], q[4] - y, q[5] - q[2]], l = Math.hypot(...v); return v.map((x) => x / l); };
    const u = f(a, ya), w = f(b, yb), vinkel = Math.acos(Math.min(1, u[0] * w[0] + u[1] * w[1] + u[2] * w[2]));
    const flytt = Math.hypot(a[0] - b[0], ya - yb, a[2] - b[2]), sikt = Math.hypot(a[3] - b[3], a[4] - b[4], a[5] - b[5]);
    return Math.hypot(Math.max(flytt, sikt) / d, vinkel * 1.5) + 1e-6;
  };
  // ojämnt Catmull-Rom (centripetalt efter upplevt avstånd): inga översläng mellan glesa och täta nycklar
  const t = [0]; for (let i = 1; i < N.length; i++) t.push(t[i - 1] + Math.sqrt(avst(N[i - 1], N[i])));
  const M = 1600, K = N[0].length, T = t[t.length - 1], R = [];
  const lut = (i, k) => { const a = Math.max(0, i - 1), b = Math.min(N.length - 1, i + 1);
    if (a === i) return (N[b][k] - N[i][k]) / (t[b] - t[i]); if (b === i) return (N[i][k] - N[a][k]) / (t[i] - t[a]);
    const d0 = (N[i][k] - N[a][k]) / (t[i] - t[a]), d1 = (N[b][k] - N[i][k]) / (t[b] - t[i]), w0 = t[b] - t[i], w1 = t[i] - t[a];
    return (d0 * w0 + d1 * w1) / (w0 + w1); };
  for (let s = 0, i = 0; s <= M; s++) {
    const u = T * s / M; while (i < N.length - 2 && u > t[i + 1]) i++;
    const h = t[i + 1] - t[i], q = (u - t[i]) / h, q2 = q * q, q3 = q2 * q, r = [];
    for (let k = 0; k < K; k++) r.push((2 * q3 - 3 * q2 + 1) * N[i][k] + (q3 - 2 * q2 + q) * h * lut(i, k) + (3 * q2 - 2 * q3) * N[i + 1][k] + (q3 - q2) * h * lut(i + 1, k));
    r.push(u); R.push(r);
  }
  // utslätning (fyra svep glidande medel, speglat runt ändarna så att de ligger fast)
  const slata = (A, b, kol) => { for (let v = 0; v < 4; v++) { const C = A.map((r) => r.slice()); for (let k = 0; k < kol; k++) for (let s = 0; s < A.length; s++) {
    const w = Math.min(b, s, A.length - 1 - s); let sum = 0; for (let j = -w; j <= w; j++) sum += C[s + j][k]; A[s][k] = sum / (2 * w + 1); } } };
  slata(R, 34, K);
  // jämn upplevd fart: rullningen räknas om till väglängd. Mjukare i början och slutet, lite lugnare vid Terasshusen
  const L = [0]; for (let s = 1; s <= M; s++) L.push(L[s - 1] + avst(R[s - 1], R[s]));
  const FART = (p) => { const u = Math.min(1, Math.max(0, (p - .7) / .12)); return (.55 + .45 * Math.min(1, p / .08) * Math.min(1, (1 - p) / .1)) * (1 - .45 * u * u * (3 - 2 * u)); };   // återfärden till översikten går i nästan halva farten
  const FI = 800, W = [0]; for (let j = 1; j <= FI; j++) W.push(W[j - 1] + FART((j - .5) / FI));
  const P = []; for (let j = 0, s = 0; j <= FI; j++) { const l = L[M] * W[j] / W[FI]; while (s < M - 1 && L[s + 1] < l) s++; const f = Math.min(1, (l - L[s]) / (L[s + 1] - L[s])); P.push(R[s].map((x, k) => x + (R[s + 1][k] - x) * f)); }
  slata(P, 8, K);
  // kapitlens gränser: en bit in på vägen mellan sista nyckeln i ett kapitel och första i nästa
  const vid = (u) => { let j = 0; while (j < FI && P[j][K] < u) j++; return j / FI; };
  const kap = KAPITEL.map((c) => { const i = lista.findIndex((n) => n[7] === c.id); return { ...c, fran: vid(t[i] + (t[i + 1] - t[i]) * .3) }; });
  return {
    kap,
    // p 0..1 -> ut: { pos, sikt, fov, fx, fy }
    vid(p, ut) {
      const x = Math.min(1, Math.max(0, p)) * FI, j = Math.min(FI - 1, Math.floor(x)), f = x - j, a = P[j], b = P[j + 1], g = (k) => a[k] + (b[k] - a[k]) * f;
      ut.pos[0] = g(0); ut.pos[1] = Math.exp(g(1)); ut.pos[2] = g(2); ut.sikt[0] = g(3); ut.sikt[1] = g(4); ut.sikt[2] = g(5); ut.fov = g(6); ut.fx = g(7); ut.fy = g(8);
      return ut;
    },
  };
}
