// CSS per sida (2026-12-08, PageSpeed på mobilen: "Reducera CSS som inte används").
// Sajtens fem gemensamma stilmallar (styles, design, nya-hus, ios, glas) innehåller stilar för alla sidor.
// Inför uppladdningen får varje sida en egen, sammanslagen fil (sida-<namn>.css) där bara de regler tas
// bort som aldrig kan gälla på sidan. Originalen och sidorna här ändras aldrig: kopiorna hamnar i _min/
// och publicera.ps1 laddar upp dem (sidan under sitt vanliga namn).
//
// Försiktigt med flit, så att sidan ser exakt likadan ut i alla lägen:
//  - Ordningen behålls (filerna i sidans ordning, reglerna i sin ordning), så kaskaden blir densamma.
//  - En regel tas bort bara om VARJE väljare i den kräver en klass eller ett id som inte finns någonstans
//    i sidans HTML, i något av sajtens skript (.js) eller i PHP-filerna. Klasser som skripten lägger till
//    (menyer, mörkt läge, animationer) finns i skripten och behålls därför.
//  - Klassnamn som skripten bygger ihop ('g3d--' + tema) behålls via prefixet.
//  - Det som står inom :not(), :is(), :where(), :has() och [attribut] kräver ingenting (behålls hellre).
//  - @font-face, @keyframes, @property och regler utan klass/id behålls alltid.
//  - Sidor där de fem filerna inte står i följd (rita-hus) lämnas helt orörda.
//   node _delacss.mjs index.html kupa-30.html ...
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { minifiera } from './_minifiera.mjs';

const GEMENSAMMA = ['styles', 'design', 'nya-hus', 'ios', 'glas'];
const BLOCK = /(?:<link rel="stylesheet" href="(?:styles|design|nya-hus|ios|glas)\.css\?v=\w+">\s*)+/;

function allaFiler(mapp, ext) {
  return fs.readdirSync(mapp).filter(f => ext.some(e => f.endsWith(e))).map(f => path.join(mapp, f));
}
// skripten och PHP-filerna: deras ord gäller på alla sidor
const skript = allaFiler('.', ['.js', '.php']).filter(f => !f.startsWith('_')).map(f => fs.readFileSync(f, 'utf8')).join('\n');
// prefix som skripten bygger klassnamn av: 'g3d--' + x, `bsteg--${id}`
// (även sidans egna inbyggda skript läses, per sida: 'tv__stat tv__stat--' + x)
const prefix = new Set();
function prefixLas(text, mal) {
  for (const m of text.matchAll(/([A-Za-z][\w-]*[-_])['"`]\s*\+/g)) mal.add(m[1]);
  for (const m of text.matchAll(/([A-Za-z][\w-]*[-_])\$\{/g)) mal.add(m[1]);
  return mal;
}
prefixLas(skript, prefix);

function ord(text) { return new Set(text.match(/[\w-]+/g) || []); }

// en väljares krav: klasser och id utanför funktionella pseudoklasser och attribut
function krav(valjare) {
  let s = valjare.replace(/\\./g, '_');
  s = s.replace(/\[[^\]]*\]/g, '');
  let forra;
  do { forra = s; s = s.replace(/:{1,2}[\w-]+\([^()]*\)/g, ''); } while (s !== forra);
  return [...s.matchAll(/[.#]([A-Za-z_][\w-]*)/g)].map(m => m[1]);
}
let sidPrefix = prefix;
function finns(namn, ordSet) {
  if (ordSet.has(namn)) return true;
  for (const p of sidPrefix) if (namn.startsWith(p)) return true;
  return false;
}
// delar en väljarlista vid kommatecken på toppnivå (inte inne i parenteser)
function dela(lista) {
  const ut = []; let djup = 0, start = 0;
  for (let i = 0; i < lista.length; i++) {
    const c = lista[i];
    if (c === '(' || c === '[') djup++;
    else if (c === ')' || c === ']') djup--;
    else if (c === ',' && djup === 0) { ut.push(lista.slice(start, i)); start = i + 1; }
  }
  ut.push(lista.slice(start));
  return ut;
}
export function rensa(css, ordSet) {
  // bara de innersta reglerna (väljare { deklarationer }); @-regler och nästlade block lämnas
  return css.replace(/([^{}@;]+)\{([^{}]*)\}/g, (hel, valjare) => {
    const v = valjare.trim();
    if (!v || /^((from|to|[\d.]+%)\s*,?\s*)+$/.test(v) || v.startsWith('font-face') || v.startsWith('property') || v.startsWith('page')) return hel;
    for (const del of dela(v)) {
      const k = krav(del);
      if (!k.length || k.every(n => finns(n, ordSet))) return hel;
    }
    return '';
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))) {
  const min = {};
  for (const f of GEMENSAMMA) min[f] = minifiera(fs.readFileSync(f + '.css', 'utf8'));
  fs.mkdirSync('_min', { recursive: true });
  for (const sida of process.argv.slice(2)) {
    if (!sida.endsWith('.html') || sida.includes('/') || !fs.existsSync(sida)) continue;
    const html = fs.readFileSync(sida, 'utf8');
    const namn = sida.replace(/\.html$/, '');
    const utHtml = path.join('_min', sida), utCss = path.join('_min', 'sida-' + namn + '.css');
    const blk = html.match(BLOCK);
    const antal = (html.match(/href="(?:styles|design|nya-hus|ios|glas)\.css\?v=/g) || []).length;
    const iBlock = blk ? (blk[0].match(/<link/g) || []).length : 0;
    if (!blk || iBlock !== antal) {
      for (const f of [utHtml, utCss, utCss + '.br']) if (fs.existsSync(f)) fs.unlinkSync(f);
      console.log(`${sida}: orörd (stilmallarna står inte i följd)`);
      continue;
    }
    const ordSet = new Set([...ord(html), ...ord(skript)]);
    sidPrefix = prefixLas(html, new Set(prefix));
    const filer = [...blk[0].matchAll(/href="([\w-]+)\.css/g)].map(m => m[1]);
    const fore = filer.map(f => min[f]).join('');
    const css = filer.map(f => rensa(min[f], ordSet)).join('');
    const hash = crypto.createHash('sha1').update(css).digest('hex').slice(0, 10);
    const indrag = (blk[0].match(/^\s*/) || [''])[0];
    const slut = blk[0].match(/\s*$/)[0];
    const nyHtml = html.replace(BLOCK, `<link rel="stylesheet" href="sida-${namn}.css?v=${hash}">` + slut);
    fs.writeFileSync(utCss, css);
    const br = zlib.brotliCompressSync(Buffer.from(css), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
    fs.writeFileSync(utCss + '.br', br);
    fs.writeFileSync(utHtml, nyHtml);
    console.log(`${sida}: ${filer.join('+')} ${Math.round(fore.length / 1024)} KB -> ${Math.round(css.length / 1024)} KB, brotli ${Math.round(br.length / 1024)} KB`);
    void indrag;
  }
}
