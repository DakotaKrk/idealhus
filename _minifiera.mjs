// Minifierar sajtens CSS inför uppladdningen (2026-12-08, PageSpeed: "Minifiera CSS").
// Försiktig med flit: tar bara bort kommentarer och onödiga mellanrum (vid { } ; : , > ! och radbrytningar) och sista ; i en regel,
// skriver aldrig om regler eller värden, så att sidan ser exakt likadan ut. (lightningcss provades men
// slog ihop några regler så att marginaler och kantbilder ändrades.)
// Originalen här ändras aldrig; kopiorna hamnar i _min/ och publicera.ps1 laddar upp dem under originalens namn.
//   node _minifiera.mjs styles.css design.css ...
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createRequire } from 'module';

// Skripten minifieras med esbuild (2026-12-08, PageSpeed: "Minifiera JavaScript"), installerat i _bygg/
// (cd _bygg; npm install). Saknas det laddas skripten upp som de är. Bara minifiering: ingen buntning och
// inga nya språkfunktioner, och toppnivåns namn behålls (sidorna anropar t.ex. LegohusLogga.intro()).
let esbuild = null;
try { esbuild = createRequire(new URL('./_bygg/package.json', import.meta.url))('esbuild'); } catch (e) { /* inte installerat */ }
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
      // också efter kolon och komma, och runt > (barnväljare och mediaintervall) och före !important
      if (':,>'.includes(fore) || ',>!'.includes(efter)) continue;
    }
    // sista semikolonet i en regel behövs inte
    if (c === '}' && r[r.length - 1] === ';') r = r.slice(0, -1);
    r += c;
  }
  return r.trim() + '\n';
}

// Förkomprimering (2026-12-08): servern komprimerar själv med låg brotli-nivå (design.css 140 KB), här med
// högsta nivån (75 KB). _min/<fil>.br laddas upp bredvid filen och .htaccess skickar den till webbläsare som
// klarar brotli. Båda komprimeras från den minifierade kopian.
function brotli(buf) {
  return zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))) {
  for (const fil of process.argv.slice(2)) {
    if (!/\.(css|js)$/.test(fil) || !fs.existsSync(fil)) continue;
    const kod = fs.readFileSync(fil, 'utf8');
    const ut = path.join('_min', fil);
    fs.mkdirSync(path.dirname(ut), { recursive: true });
    let ny = kod;
    if (fil.endsWith('.css')) { ny = minifiera(kod); fs.writeFileSync(ut, ny); }
    else if (esbuild) {
      ny = esbuild.transformSync(kod, { minify: true, legalComments: 'none', charset: 'utf8', target: 'esnext', loader: 'js' }).code;
      fs.writeFileSync(ut, ny);
    } else if (fs.existsSync(ut)) fs.unlinkSync(ut);
    const br = brotli(Buffer.from(ny, 'utf8'));
    fs.writeFileSync(ut + '.br', br);
    console.log(`${fil}: ${Math.round(Buffer.byteLength(kod) / 1024)} KB -> ${Math.round(Buffer.byteLength(ny) / 1024)} KB, brotli ${Math.round(br.length / 1024)} KB`);
  }
}
