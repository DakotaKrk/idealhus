// Minifierar sajtens CSS inför uppladdningen (2026-12-08, PageSpeed: "Minifiera CSS").
// Försiktig med flit: tar bara bort kommentarer och onödiga mellanrum (vid { } ; och radbrytningar),
// skriver aldrig om regler eller värden, så att sidan ser exakt likadan ut. (lightningcss provades men
// slog ihop några regler så att marginaler och kantbilder ändrades.)
// Originalen här ändras aldrig; kopiorna hamnar i _min/ och publicera.ps1 laddar upp dem under originalens namn.
//   node _minifiera.mjs styles.css design.css ...
import fs from 'fs';
import path from 'path';
const BS = String.fromCharCode(92);   // omvänt snedstreck

export function minifiera(css) {
  let ut = '', i = 0, n = css.length;
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {                 // kommentar
      const slut = css.indexOf('*/', i + 2);
      i = slut < 0 ? n : slut + 2;
      ut += ' ';
      continue;
    }
    if (c === '"' || c === "'") {                          // sträng: orörd
      let j = i + 1;
      while (j < n && css[j] !== c) { if (css[j] === BS) j++; j++; }
      ut += css.slice(i, j + 1); i = j + 1; continue;
    }
    if (/\s/.test(c)) { ut += ' '; while (i < n && /\s/.test(css[i])) i++; continue; }
    ut += c; i++;
  }
  // mellanrum som aldrig betyder något: runt { } ; och i början/slutet
  ut = ut.replace(/ +/g, ' ');
  let r = '';
  for (let k = 0; k < ut.length; k++) {
    const c = ut[k];
    if (c === '"' || c === "'") {
      let j = k + 1;
      while (j < ut.length && ut[j] !== c) { if (ut[j] === BS) j++; j++; }
      r += ut.slice(k, j + 1); k = j; continue;
    }
    if (c === ' ') {
      const fore = r[r.length - 1], efter = ut[k + 1];
      if (fore === undefined || '{};'.includes(fore) || '{};'.includes(efter)) continue;
    }
    r += c;
  }
  return r.trim() + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))) {
  for (const fil of process.argv.slice(2)) {
    if (!fil.endsWith('.css') || !fs.existsSync(fil)) continue;
    const kod = fs.readFileSync(fil, 'utf8');
    const min = minifiera(kod);
    const ut = path.join('_min', fil);
    fs.mkdirSync(path.dirname(ut), { recursive: true });
    fs.writeFileSync(ut, min);
    console.log(`${fil}: ${Math.round(Buffer.byteLength(kod) / 1024)} KB -> ${Math.round(Buffer.byteLength(min) / 1024)} KB`);
  }
}
