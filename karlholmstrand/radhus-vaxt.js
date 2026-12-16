/* radhus-vaxt.js – träd, buskar, häckar, gräs, blommor och strandsten kring Terasshusen (Karlholm Strand).

   GENERERAD FIL: byggs av verktyg/vaxt/bygg.mjs ur verktyg/vaxt/mall.js (och mark.json: markens höjd nära raden).
   Texturen tex/vaxt-atlas.webp byggs av verktyg/vaxt/atlas.py.

   API:
     import { byggVaxt } from './radhus-vaxt.js';
     const vaxt = byggVaxt(THREE, { renderer, scen, kamera, radhus, karta });
     scene.add(vaxt.grupp);     // tom först: fylls stegvis i lediga stunder
     vaxt.uppdatera(tSek)       // varje bildruta: vinden (skuggaren) och vilka träd som är nära (listorna)
     vaxt.natt(sken)            // 0 = dag … 1 = natt
     vaxt.klar                  // Promise: allt utplacerat och kompilerat
     vaxt.framsteg              // 0..1
     vaxt.kredit                // krediteringstexter

   SÅ FUNGERAR DET
   * Sex trädslag (lind, lönn, björk, gran, tall, litet trädgårdsträd) och en buske modelleras här: en krona av lober,
     varje lob en mörk kärna och ett skal av lövkort. Normalerna följer kronan (inte korten), så att ljuset läses som
     en rund, mjuk kropp, med mörkare undersida och insida i hörnfärgen och solen som lyser genom löven.
   * Nivåer efter avståndet till KAMERAN: full modell (< ~34 m), gles modell (< ~110 m), sedan kort bakade ur samma
     modell från 4 riktningar × 3 höjdvinklar (träden ser rätt ut också uppifrån). Övergången tonas bildpunkt för
     bildpunkt. Gränserna dras in av sig själva när det blir för många trianglar i bild (BUDGET).
   * Allt är instansat: ett ritanrop per modell och nivå och en enda textur.
   * Skuggorna kastas av egna osynliga nät (bara träden i solens skuggruta, utan vind): skuggkartan behöver aldrig
     ritas om för att det blåser eller för att kameran byter nivå. Utanför skuggrutan ritas en mjuk markskugga.
   * 'vaxt-vaxer' är ett osynligt InstancedMesh som visaren skalar när växterna växer fram (hus3d.js vaxtSteg);
     skalan läses härifrån till alla nät.
   Koordinater: som radhus-ute.js (x längs raden 0 … 9·B, z = 0 gatufasaden, z = D vattenfasaden, y uppåt).

   LICENSER: allt är eget utom stambarken i atlasen (ambientCG Bark012, CC0). */
import { B as BREDD, D as DJUP, ANTAL, PLAN, UTE } from './radhus-data.js?v=2';

const BAS = new URL('./', import.meta.url).href;
const TEXDIR = BAS + 'tex/', FOTO = BAS + 'foto/';
export const KREDIT_VAXT = ['Trädbark: ambientCG Bark012 (CC0, ambientcg.com)'];

// ---- små hjälpare ----
function slump(fro) {
  let a = fro >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mjuk = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const klamp = (v, a, b) => Math.min(b, Math.max(a, v));
// platsbundet slumptal och mjukt värdebrus (klungor, arter)
const h2 = (i, j, k = 0) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function brus(x, z, skala, k) {
  const u = x / skala, v = z / skala, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h2(i, j, k), b = h2(i + 1, j, k), c = h2(i, j + 1, k), d = h2(i + 1, j + 1, k);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
// markens höjd (cm över −2 m, 0 = inte planterbart) i ett 1 m-nät nära raden: mätt i visaren (verktyg/vaxt/mark.json)
const MARKNAT = {"X0":-50,"Z0":-30,"NX":155,"NZ":62,"b64":"pqanp6ioqQAAAAAAAACwsbEAsbEAAAAAALIAALGxsbGxsgAAAAAAAAAAAAAAAAAAAAAAAAAAra2tra2uAAAAra2tra0AAAAAAAAAAACtrQAAAAAAAACtAK0AAAAAAAAArQAAAAAAAACtrgAAAAAAAAAAsACysrGxsbGxsbEAAAAAAAAAAACxALAAsAAAAAAAAKmoAAAAAAAAAAAAAACoqKmrAAAAAAAAsrKzswAAAAAAAAC0AAAAs7OzswC0tLOzAAAAAAAAsK+vrwAAAAAAAACvr6+vr68AAK+vr6+vrwAAAAAAAAAAAK+vAAAAAAAAAK+vrwAAAAAAAACvAAAAAAAAAK+vrwAAAAAAAACzs7S0s7Ozs7Ozs7MAAAAAAAAAALOzsrKyAAAAAAAAqqkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALUAtgAAAAAAAAAAAAC1tbW1ALa2tgAAAAAAAACxsbGwsLCwsAAAALCwsLCwsAAAsLGxsbCwsAAAAAAAAAAAsLAAAAAAAAAAsLCwAAAAAAAAALCwAAAAAAAAsLEAAAAAAAAAALW1tba2tra2tra2tgAAAAAAAAAAALW1tLQAAAAAAACrqgAAAAAAAAAAAAAAAAAAAAAAAAAAALa3twC4AAAAAAAAAAAAALi3t7gAAAC4t7e2tgAAALOysrKysrKysgAAsrKysrKyAACysrKysrKyAAAAAAAAAAAAsgAAAAAAAACysrIAAAAAAAAAsrIAAAAAAACysgAAAAAAAAAAt7e4uLi4uLi4uLi3AAAAAAAAAAAAt7e2tgAAAAAAAACqAAAAAAAAAACmp6iqAAAAAAAAAAAAuLm5ALoAAAAAAAAAAAC6urq6urq6uroAALi4t7a1tLS0tLS0tLSzAAC0tLS0tLQAALS0tLS0tLMAAAAAAAAAAACzswAAAAAAALOztAAAAAAAAACztAAAAAAAALS0AAAAAAAAAAC5urq5urq6urq6urkAAAAAAAAAAAC5ubi4AAAAAAAAAKwAAAAAAAAAAKaoqaqsrgAAAAAAALm6u7sAAAAAAAAAAAAAALy8vLy8vLy8vLu7urq5uLa1tba1tbW1tbUAALW1tbW1tQAAtbW1tbW1tQAAAAAAAAAAALW1AAAAAAAAtbW1AAAAAAAAALW1AAAAAAAAtbUAAAAAAAAAALy8u7u8vLy8vLy8uwAAAAAAAAAAALu7uroAAAAAAACvrQAAAAAAAAAAp6iqq62vAAAAAAAAu7y8vb4AAAAAAAAAAAAAvr6+vr6+vr29vb28vLu6uLa2t7e3t7e2AAAAtre3t7a2AAC2tre3t7a2AAAAAAAAAAAAtrYAAAAAAAC2trYAAAAAAAAAtrcAAAAAAAC3twAAAAAAAAAAAL29vb2+vr+/vr69AAAAAAAAAAAAvb28vAAAAAAAAACuAAAAAAAAAACoqausrgAAAAAAAAAAAL4AvwAAAAAAAAAAAADAwMDAwMC/v76+v7++vLu5t7e4uLi4uLcAAAC4uLi4uLcAALi4uLi4uLgAAAAAAAAAAAC4uAAAAAAAAAC4uAAAAAAAAAC4uAAAAAAAALi4AAAAAAAAAAAAv7+/v8DAwMDAwL8AAAAAAAAAAAC/v769AAAAAAAAAK8AAAAAAAAAAKiqrK2uAAAAAAAAvQAAwADAAAAAAAAAAAAAwMHBwsLCwcHAwMDAwMC+vLq4uLm5ubm5uQAAALm5ubm5uQAAubm4uLm5uQAAAAAAAAAAALm5AAAAAAAAALm5AAAAAAAAALm5AAAAAAAAuboAAAAAAAAAAADBwcDBwcLBwcLCwQAAAAAAAAAAAMHBv74AAAAAAAAAr60AAAAAAAAAqKqsrq8AAAAAAAC+wMLCAAAAAAAAAAAAAADBwsLDw8PDwsLBwcHBwL+9u7m5urq6urq6AAAAurq5ubq6AAC6urm5ubq6AAAAAAAAAAAAuroAAAAAubq6uroAAAAAAAAAuroAuQC5ALq6ursAAAAAAAAAAMPCwsPDwsLCw8PDAAAAAAAAAAAAw8LAv728AAAAtbOwrQAAAAAAAACoqqyusLK0trgAAL/Bw8PCAAAAAAAAAAAAAMLDxMTExMTEw8PDw8HAv768u7q7urq6ursAAAC6urq6ursAALu6urm6ursAAAAAAAAAAAC7u7q6AAAAu7u7uwAAAAAAAAC6u7q6AAAAurq7uwAAAAAAAAAAw8TExMTDw8PDxMUAAAAAAAAAAADEw8HAvr0AAAC2s7CuAAAAAAAAAKiqrK6ws7W3uLu9v8HDAMQAAAAAAAAAAAAAxMTFxMTExcXExMTDwsHAvr28vLu7urq7uwAAu7u6urq7uwAAu7u6urq7uwAAAAAAAAAAALu7u7sAAAC7u7u7AAAAAAAAALu7u7sAAAC7uru8AAAAAAAAAADExcbFxcTDw8TFxQAAAAAAAAAAAMXEwsG/vrwAALa0sa4AAAAAAAAAqKqsrrCztbe5AAAAwsMAxMQAAAAAAAAAAMXFxcXFxMXFxcbFxMPCwcC/vr28vLu7u7u7AAC8vLu7u7u8AAC8vLu6u7u8AAAAAAAAAAAAu7u8AAAAALu7u7sAAAAAAAAAu7u7AAAAALu7u7wAAAAAAAAAAMXFxsbFxcTExcXGAAAAAAAAAAAAxQAAAAAAAAAAtrSxrwAAAAAAAACoqqyusLO1uLq8vsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALy8vLu7vLwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALi2tLKvrauqqAAAAKiqrK6xs7W4urwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC8vLy8vLy8vLwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMLCAAAAALa0sq+tq6qoAAAAqKqsr7Gztbi6AAAAAMTExcXGAAAAAAAAAAAAAADGxsbGxsbGAAAAAAAAAAAAAAAAvLy8vLy8vLy8vLy8vLy8vAAAAAAAAAAAvLy8vLy8vLy8vLy8vLy8vAAAAAAAALy8vLy8vLy8vLy8vAAAAAAAAAAAAMbGxsbGxsbGAAAAAAAAAAAAAADGxcTEw8G/vQAAALSyr62rqqgAAACoqq2vsbO1uAAAAMDCxMTFxcbGxsbGxsbGxsbGxsbGxsbGxsbFxMPCwcC+vby8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vb2+vsDCw8XGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxcTDwcC9uwAAtLKvrauqqAAAAKmqra+xs7W4AAAAwMLExcXFxsbGxsbGxsbGxsbGxsbGxsbGxsXEw8PBwL69vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy9vb6+wMLDxcbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxMLBwL27AAAAsq+tq6qoAAAAqaqtr7GztrgAAL7AwsTFxcXGxsbGxsbGxsbGxsbGxsbGxsbGxcTEwsHAv728vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL29vr7AwsPFxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsXEwsHAvbu5AACyr62rAAAAAACpqqyvsbO1uAAAvsDCxMXFxcbGxsbGxsbGxsbGxsbGxsbGxsbFxMPCwcC/vby8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vb2+v8DCw8XGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxcTCwcC9u7kAAAAAAAAAAAAAAKmqrK+xs7W4AAAAwMLExcXFxsbGxsbGxsbGxsbGxsbGxsbGxsXEw8LBwL+9vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy9vb6/wMLDxcbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxMLBwL27AAAAAAAAAAAAAACmqaqsr7Gztbi6AAAAwsTFxcXGxsbGxsbGxsbGxsbGxsbGxsbGxcTDwsHAv728vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL29vr/AwsPFxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsXEwsHAvbu5AAAAr62rqqinpqapqqyvsbO1uLoAAAAAAAAAAAAAAADGxsbGxsbGxsbGxsbGxsbFxMPCwcC+vby8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vb2+v8DCw8XGxsbGxsbGxsbGxgAAAAAAAAAAAMbGxcTCwcC9u7m2tLKvrauqqKempamqrK+xs7W4ur2/AAAAAAAAAAAAAAAAAMbGxsbGxsbGxsbGxsXEw8LBwL69vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vby8vLy8vLy8vby8vLy8vLy8vLy8vLy9vb6/wMLDxcbGxsbGxsbGxsbGAAAAAAAAAAAAAMbFxMLBwL27uba0sq+rqaqop6YAqaqsr7Gztbi6vb/AwsTFxcbGxsYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAADGxsbGxsbGAAAAAMXEwsHAvbu5trSyrqilp6inpqWpqqyvsbO1uLq9v8DCxMXFxsbGxsbGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAMbGxsbGxsbGxgAAxcTCwcC9u7m2tLCqpKGjpaempamqrK+xs7W4ur2/wMLExcXGxsbGxsbGxsYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAADGxsbGxsbGxsbGAAAAxMLBwL27ubazraehnZ+ho6Slqaqsr7Gztbi6vb/AwsTFxcbGxsbGxsbGxsbGxsbGxsbGxsbGxsXDw8LBv768vLy9AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMC9vr6+vr/AwsPExsbGxsbGxsbGxsbGxsbGxsbGxsbGAAAAwsHAvbu5trCqAAAAAAAAAACpqqyvsbO1uLq9v8DCxMXFxsbGxsbGxsbGxsbGxsbGxsbGxsbGxcTDw8HAvr28vb4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwL6/wL+/v8DCw8TGxsbGxsbGxsbGxsbGxsbGxsbGxsYAAAAAwcC9u7kAAACgmpWXmQAAAKmqrK+xs7W4ur2/wMLExcXGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxMTDwsC/vby+vwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAv8DBwMDAwMLDxMbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFAAAAAAAAAK6nop2XkZORjYmOqaqsr7Gztbi6vL/AwsPFxcbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxcTDwb++vr/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDAwcLCwsHBwsPExsbGxsbGxsbGxsbGxsbGxsbGxsbGxsXEAAAAAACwqaKdmJONjIiEf4SpqqyvsbO1uLq8v8DCw8XFxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxcPCwL+/wMEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwMHCw8PDwsHCw8TGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxcTCwcC7tKylnpmUjoiDf3p2eamqrK+xs7a4ury/wMLDxcXGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxMLBwMDBwgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADBwsPExMPDwsPExMbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxMLBurSvqKCalI+JAAB1cW1vqaerr7Gztri6vL/AwsPFxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxMLBwcLDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMLDxMXFxMTDxMTFxsbGxsbGxsbGxsbGxsbGxsbGxsbGxcXEwr6vp6ejnJWQioIAAG5oZACmoKOssbO2uLq8v8DCw8XGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxMPCw8QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAw8TGxsbFxMTExcbGxsbGxsbGxsbGxsbGxsbGxsbGxsbFxcTBsqSbmpqYkIuDewAAAAAAAKCanKSts7a4ury/wMLDxcbGxsbGxsbGxsbGxsbGxsbGxcbGxsbGxsbGxcbFxMPExQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADExcbFxsbFxMXGxsbFxsbGxsbGxsbGxsbGxsbGxsbGxsXFxLanmI+Ojo2MhHx0AAAAAAAAmpOUnaavtri6vL/AwsPFxcbGxsbGxsbFxcbGxsbGxsXExcbGxsbGxsXExcbFxMXGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMXGxcTFxsbFxcbGxcXFxsbGxsbGxsbGxsbGxsbGxsbGxcW5qpyNgoKBgYJ9dQAAAAAAAACTjYyVnqequLq8v8DCw726xMbGxsbGxcPDxcbGxsbFxMLExcbGxsbFxMPExcbFxsUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAxsXExMTFxsbGxsXFxcXFxsbGxsbGxsbGxsPGxsbGxsbFuKqfkIJ2dnV2eHMAAAAAAE1LSYyGhY6Xmpuqury/wMK+tLC5wsbGxsXDwcHDxcbGxsTDwcLDxcbGxcTDwsPExcbGxQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADFxMTDw8TFxcbFxcXExcXFw8XGxsbGxsbBvcPGxsbGxrqomo+FdgAAAAAAAAAAAABLSUdFhoB9houMjQCrur/BvrSrpa64wcbFw8G/v8HDxMbEw8HAwcLDxMTEw8LBwsPEwsPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMTEw8LDw8TCwsXFxMTExcLAwcTGxsbGwry3vMLGxsa9q5iKfwAAAAAAAAAAAAAAAEdFREIAAAAAAAAAAACru760q6GapK22v8TCwL69v8HCusPCwL+/wMK9u8HCwcDBwsG+wMIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwsPCwsLCwb6+wcTExMTCv7y+wcTFxcK8trC2u8HGwK2biXkAAAAAAAAAAAAAAAAAREJAPgAAAAAAAAAAAACrsquhmJCZoqyut8C+vLu9v7astr+/vb6/u7Wzub7AwMC/vbu8vgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAwMLBwcC9u7q9wMLDwr+8ubq9wMPDvbewqq+1ur6wnot5aQAAAAAAAAAAAABAAABBPjw6AAAAAAAAAAAAAJqhnpiPhY6Ympylsby6ubu0qqCosbq8vLm0rquwtru/vry6uLi6AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMC8vsC/vLq4t7m8v7O/vLm2t7q9tp+3saulqa+zraCOfGpZTgAAS0hDQkRCPD0AAD47OTd0dHR0AAAAAAAAiJGOio2WoKampqamq7e3sq+vr6+vr7a3sqymo6ius6y6uLa0tLYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwLi6rrG5trSztriyi6S5trOztrWvr6+vqqqqqqampqKakImDfXh1dHR0dHR0dAAAPDk2M2RkZGRkAAAAAAB7gX56foWPmqampqampq+vr6+vr6+vnp+qpZ+aoKajhpa1s7CwswAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAtK6Ihqazsa+ysYpjd5izsK+yr6+vr6+nqqqmpqagk4mAenVvamZkZGRkZGRkAAA5NjQAUlJSUlJSUgAAZnB1bWpwdn+Jl6OmpqamrK+vr6+vr695d42dmJKYmX1gbIyrrayzAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMCtiGJbe5utq66JYjxKa42vr6+vr6+vr6anpqalnY6DeXJsZV5YVFJSUlJSUlIAADc0AAA9QklGQT09PVBbZGpiWl9ncQCFk6Cmpqasr6+vr6+vr1RPZnyQipBzVjpCYYGgqLMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwKZhPDBQcJCniGE6FB0+YK+vr6+vr6+vpqampJmLf3RrYlpTTEZAPj09PT09PQAANAAAADQ7QUA6Nzg4N0VZYFNMUllgbHeDj5mhpayvr6+vr6+vAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAr6+vr6+vr6+lpJ2TiHtxZVlQRjwyMjY1CwsLCwsLAAAAAAAAADM6OTU2Nzc2NTQ/PkRLUlBaaHR/iI+Up6+vr6+vr68AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACvr6+vr6+vr5WRi4N5bWBTRjYyMjIyMgAAAAAAAAAAAAAAAAAAADIzNDU2NjU0MzI2PURKSkZWZHF5f4ORngAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJ6ehIF8dWpcTjwyMjIyMjIyAAAAAAAAAAAAAAAAAAAAAAAzNDU1NDMyAAA2PENDPD5SYGtxdXd3d3ZxbGhmAAAAAAwzIQAAAAAAABVCEAAAAAAAAAsdAAAAAAAAAAAAAAAAAAAAAAANITQAACgOAAAAFAAAAAAAAAAADTZTJAAAAAAADDc6CAAAAAAAAi8UAAAAAAAAZmdqb3R3d3d2c21lWEowDDIyMjIyMgAAAAAAAAAAAAAAAAAAAAAAAAAzNDQzMgAAAAA1Oz01MjhOWWBlZ2hoZmFbVlQAAAAAABoOAAAAAAAAACIAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGz4PAAAAAAAAGSIAAAAAAAAADwAAAAAAAABUVVlfZGdoaGZjXFNGJQAAADIyMjIAAAAAAAAAAAAAAAAAAAAAAAAAAAAyMzIAAAAAAAA0NjIyMjJFTlNVVlZUT0hAPAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKQAAAAAAAAAACwAAAAAAAAAAAAAAAAAAADw9RU1SVVZWVFBKPRsAAAAAADIyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAyAAAAAAAAAAAyMjIyMjIyO0BCQj0xIxcRAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBMdKjdAQkE+NTgMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMjIyMjIMFBUVEAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAChMVFREGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMjIyMgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMjIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","lyktor":[[248.8,-6.6],[245.3,3.1],[240.3,-23.7],[237.2,-55.2],[206,-55.1],[175.3,-56.5],[143.9,-56.5],[112.7,-57.4],[81.7,-57],[21.6,-64.4],[12.1,-38],[18.3,-17],[48.4,-17],[79.7,-17],[136.6,-9.9],[165.5,-1.1],[195.6,0.5],[217,20.1],[230.6,69.8],[215.6,92],[213.5,123],[201.7,137.5],[204.5,107.3],[207.3,76.3],[206.8,45.4],[203.9,15.8],[177.5,9.7],[154.7,20.1],[151.8,82],[156.3,142.3],[183.6,153.4],[180.3,163.9],[152.3,153.1],[86.7,-0.9],[61,-4.2],[-11.9,-4.2],[-42.1,-13.1],[-10.5,-17],[1.8,-34.7],[9.6,-65.7],[-5.5,-83.9],[-35.8,-92.2],[-37.8,-72.8],[-55.6,-57.7],[-65.4,-117.8],[-44,-123],[27.1,-75.8],[55.8,-68.9],[86.7,-68.2],[118.1,-68.2],[149,-67.8],[180,-67.5],[210.7,-66.1],[28.2,-158.7],[55.5,-146.4],[86.7,-143.8],[115.1,-152.1],[142.5,-141.5],[173.3,-144.4],[144.6,-169.6],[127.5,-154.6],[111.3,-201.9],[82.2,-194.4],[53.6,-183.1],[36.6,-164.1],[61.4,-156.1],[88.6,-154.7],[116.5,-166.1],[144.6,-179.9]],"bilar":[[-2.7,-30.3],[-24.4,-26.4],[-6.3,-43.4],[-48.4,-27.9],[338.8,-33.9],[338.7,-30.9],[158.1,126],[158.2,123]]};

export function byggVaxt(THREE, { renderer = null, scen = null, kamera = null, radhus = null, karta = null, markY = null } = {}) {
  const grupp = new THREE.Group(); grupp.name = 'radhus-vaxt';
  const MSAA = (() => { try { const a = renderer.getContext().getContextAttributes(); return !!(a && a.antialias); } catch (e) { return false; } })();
  const ANISO = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const MOBIL = (() => { try { return matchMedia('(pointer: coarse)').matches || innerWidth < 760; } catch (e) { return false; } })();
  const BUDGET = MOBIL ? 42000 : 66000;   // trianglar i de nära och glesa träden tillsammans
  const U = {
    uTid: { value: 0 }, uVind: { value: new THREE.Vector2(0.94, 0.33).multiplyScalar(0.7) }, uNatt: { value: 0 },
    uLod: { value: new THREE.Vector4(34, 7, 108, 14) },   // gräns 1, bredd, gräns 2, bredd (m, gånger zoomen)
    uZoom: { value: 1 }, uSkR: { value: new THREE.Vector4(1, 0, 0, 0) }, uSkU: { value: new THREE.Vector4(0, 0, 1, 0) }, uSkH: { value: 1 },
    uSolR: { value: new THREE.Vector3(-0.4, 0.6, 0.7).normalize() }, uMark: { value: 0.4 },
  };
  const STAT = { start: performance.now(), bitar: 0, maxBit: 0, over50: 0, langa: [], etikett: '', steg: {}, trad: {}, vaxter: {}, lod: {} };
  grupp.userData.stat = STAT;

  // ======== atlasen (4 × 4 rutor, tex/vaxt-atlas.webp) ========
  const T_LOV = 0, T_LOV2 = 1, T_HANG = 2, T_GRAN = 3, T_TALL = 4, T_BUSKE = 5, T_BLOM = 6, T_GRAS = 7, T_PRYD = 8, T_SALVIA = 9, T_KRAGE = 10, T_PLYM = 11, T_BARK = 12, T_NAVER = 13, T_STEN = 14, T_VAGG = 15;
  // ruta + (u åt höger, w uppåt från basen) → uv (bilden laddas utan vändning: v växer nedåt)
  const uvA = (t, u, w) => [((t & 3) + 0.008 + u * 0.984) / 4, ((t >> 2) + 1 - (0.008 + w * 0.984)) / 4];
  let ATLAS = null;
  const laddaAtlas = async () => {
    const r = await fetch(TEXDIR + 'vaxt-atlas.webp?v=2'); if (!r.ok) throw new Error('vaxt-atlas ' + r.status);
    const bm = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' });
    const t = new THREE.Texture(bm); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  };

  // ======== modellerna ========
  // P läge, N normal, U uv, F färg (ljus/skugga), V: x = böjning i vinden, y = löv (fladder och genomlysning), z = blomma (≥ 1) + kortets slumptal 0–0,45 (ordningen de försvinner i)
  const del = () => ({ P: [], N: [], U: [], F: [], V: [], I: [] });
  const hp = (D, p, n, uv, f, v) => { D.P.push(p[0], p[1], p[2]); D.N.push(n[0], n[1], n[2]); D.U.push(uv[0], uv[1]); D.F.push(f[0], f[1], f[2]); D.V.push(v[0], v[1], v[2]); return D.P.length / 3 - 1; };
  // ett kort: c = mitten (eller mitten av foten), upp och sid = enhetsvektorer; nf(p) normal, ff(p, w) ljus
  function kort(D, c, upp, sid, b, h, ruta, nf, ff, v, mitt = true, flip = false) {
    const bas = D.P.length / 3, rk = 0.01 + h2(bas, 17) * 0.44;
    for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const a = (u - 0.5) * b, k = (mitt ? w - 0.5 : w) * h, p = [c[0] + sid[0] * a + upp[0] * k, c[1] + sid[1] * a + upp[1] * k, c[2] + sid[2] * a + upp[2] * k];
      hp(D, p, nf(p), uvA(ruta, flip ? 1 - u : u, w), ff(p, w), [...(typeof v === 'function' ? v(p, w) : v)].map((q, i) => (i === 2 ? q + rk : q)));
    }
    D.I.push(bas, bas + 1, bas + 2, bas, bas + 2, bas + 3);
  }
  // rör (stam, grenar): pts = [x, y, z, r]; barkrutan speglas varvet runt och längs stammen
  function ror(D, pts, sid, ruta, ff, boj) {
    const bas = D.P.length / 3;
    pts.forEach((p, i) => {
      const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], d = norm([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      const a1 = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), a2 = cross(d, a1), w = i & 1 ? Math.min(1, Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) / 3) : 0;
      for (let k = 0; k <= sid; k++) {
        const a = k / sid * 6.2832, c = Math.cos(a), s = Math.sin(a), n = [a1[0] * c + a2[0] * s, a1[1] * c + a2[1] * s, a1[2] * c + a2[2] * s], u0 = k / sid * 2, u = u0 > 1 ? 2 - u0 : u0;
        hp(D, [p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]], n, uvA(ruta, u, w), ff(p), [boj(p[1]), 0, 0]);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sid; k++) { const a = bas + i * (sid + 1) + k, b = a + sid + 1; D.I.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  // mörk, sluten kärna (klot av lövväggsrutan): inget ljus rakt igenom kronan, och korten slipper ligga så tätt
  function klot(D, c, r, f, boj, sx = 8, sy = 4, ruta = T_VAGG) {
    const bas = D.P.length / 3;
    for (let j = 0; j <= sy; j++) for (let i = 0; i <= sx; i++) {
      const a = i / sx * 6.2832, e = (j / sy - 0.5) * Math.PI, n = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], u = i / sx * 2, g = f * (0.75 + 0.35 * (n[1] * 0.5 + 0.5));
      hp(D, [c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[0]], n, uvA(ruta, u > 1 ? 2 - u : u, j / sy), [g, g, g], [boj(c[1]), 0.35, 0]);
    }
    for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { const a = bas + j * (sx + 1) + i, b = a + sx + 1; if (j) D.I.push(a, b, a + 1); if (j < sy - 1) D.I.push(a + 1, b, b + 1); }
  }
  const riktning = r => { const z = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z); return [q * Math.cos(a), z, q * Math.sin(a)]; };
  // två enhetsvektorer i kortets plan: normal ≈ ut (lutad slumpvis), upp så nära 'mot' som möjligt, vriden lite
  function plan(r, ut, lut, mot, vrid) {
    const s = riktning(r), n = norm([ut[0] + s[0] * lut, ut[1] + s[1] * lut, ut[2] + s[2] * lut]);
    let sid = cross(mot, n); if (Math.hypot(...sid) < 0.05) sid = cross([1, 0, 0.2], n); sid = norm(sid);
    const up = cross(n, sid), a = (r() - 0.5) * vrid, c = Math.cos(a), q = Math.sin(a);
    return [[up[0] * c + sid[0] * q, up[1] * c + sid[1] * q, up[2] * c + sid[2] * q], [sid[0] * c - up[0] * q, sid[1] * c - up[1] * q, sid[2] * c - up[2] * q]];
  }

  // lövträd och tall: o = mått (se ART); g = andel kort (1 full, ~0,3 gles)
  function lovtrad(o, fro, g) {
    const r = slump(fro), D = del(), boj = y => Math.pow(klamp(y / o.H, 0, 1.1), 1.6) * 0.1 * (o.vek || 1);
    // loberna: jämnt på kronans ellipsoid (gyllene vinkeln) med slump, plus en i mitten och en i toppen
    const L = [{ c: [0, o.yc, 0], r: [o.R * 0.62, o.Ry * 0.62] }, { c: [(r() - 0.5) * o.R * 0.25, o.yc + o.Ry * 0.6, (r() - 0.5) * o.R * 0.25], r: [o.R * o.lr * 0.95, o.Ry * o.lr * 0.95] }];
    for (let i = 0; i < o.lober; i++) {
      const y = 0.78 - 1.5 * (i + 0.5) / o.lober, a = i * 2.39996 + (r() - 0.5) * 0.7, q = Math.sqrt(Math.max(0, 1 - y * y)), k = 0.6 + r() * 0.2, s = 0.8 + r() * 0.4, smal = o.form ? o.form(y) : 1;
      L.push({ c: [Math.cos(a) * q * o.R * k * smal, o.yc + y * o.Ry * k * 1.05, Math.sin(a) * q * o.R * k * smal], r: [o.R * o.lr * s, o.Ry * o.lr * s * 0.92] });
    }
    const ljus = p => {   // självskuggning: inne i kronan och på undersidan mörkt, ytterst och upptill ljust
      const q = Math.hypot(p[0] / o.R, (p[1] - o.yc) / o.Ry, p[2] / o.R), h = (p[1] - o.yc) / o.Ry;
      return (0.34 + 0.66 * mjuk(0.35, 1.0, q)) * (0.6 + 0.44 * mjuk(-0.95, 0.55, h));
    };
    const krn = p => norm([p[0] / o.R, (p[1] - o.yc) / o.Ry + 0.12, p[2] / o.R]);
    // stam och grenar
    const lut = (r() - 0.5) * 0.25, top = Math.min(o.yc + o.Ry * 0.35, o.H * 0.8), st = t => [Math.sin(t * 2.6 + fro) * lut * t, t * top, Math.cos(t * 2.1 + fro) * lut * t], gl = g < 0.6;
    const barkF = p => { const f = (p[1] > o.yc - o.Ry * 0.75 ? 0.62 : 1) * (o.barkton || 1) * (0.6 + 0.4 * mjuk(0, 0.6, p[1])); return [f, f, f]; };
    const n0 = o.stammar || 1;
    for (let k = 0; k < n0; k++) {
      const a = k / n0 * 6.28 + r(), u = n0 > 1 ? 0.5 : 0, rr = o.stamr * (n0 > 1 ? 0.62 : 1);
      ror(D, (gl ? [-0.03, 0.35, 1] : [-0.03, 0.03, 0.12, 0.35, 0.65, 1]).map(t => { const p = st(Math.max(t, 0)), v = u * (t * t * 1.4 + 0.12); return [p[0] + Math.cos(a) * v, t * top, p[2] + Math.sin(a) * v, rr * (1 + 0.75 * Math.pow(1 - klamp(t * 9, 0, 1), 2)) * (1 - 0.72 * klamp(t, 0, 1))]; }), gl ? 6 : 8, o.bark, barkF, boj);
    }
    if (!gl && n0 === 1) for (let i = 0; i < Math.min(6, o.lober); i++) {
      const l = L[2 + i * 2 % o.lober], p0 = st(klamp((l.c[1] - o.Ry * 0.75) / top, 0.35, 0.85)), p1 = l.c;
      ror(D, [[...p0, o.stamr * 0.36], [p0[0] * 0.45 + p1[0] * 0.55, p0[1] * 0.4 + p1[1] * 0.6, p0[2] * 0.45 + p1[2] * 0.55, o.stamr * 0.22], [...p1, o.stamr * 0.07]], 4, o.bark, barkF, boj);
    }
    if (o.karna) for (const l of L) klot(D, l.c, [l.r[0] * o.karna, l.r[1] * o.karna], o.karnf * (0.55 + 0.45 * ljus([l.c[0] * 1.35, l.c[1], l.c[2] * 1.35])), boj, gl ? 6 : 8, gl ? 3 : 4);
    // lövkorten: på lobernas yta, inte djupt inne i en annan lob
    const antal = Math.round(o.kort * g), sk = Math.pow(g, -0.4), ytor = L.map(l => l.r[0] * (l.r[0] + l.r[1])), sum = ytor.reduce((a, b) => a + b, 0);
    for (let i = 0, j = 0; i < antal && j < antal * 6; j++) {
      let q = r() * sum, k = 0; while (q > ytor[k] && k < L.length - 1) q -= ytor[k++];
      const l = L[k], d = riktning(r); if (d[1] < -0.75 && r() < 0.6) continue;
      const e = 0.8 + r() * 0.26, p = [l.c[0] + d[0] * l.r[0] * e, l.c[1] + d[1] * l.r[1] * e, l.c[2] + d[2] * l.r[0] * e];
      if (L.some(m => m !== l && Math.hypot((p[0] - m.c[0]) / m.r[0], (p[1] - m.c[1]) / m.r[1], (p[2] - m.c[2]) / m.r[0]) < 0.72)) continue;
      i++;
      const hang = o.hang && r() < o.hang * (1 - 0.6 * mjuk(0, 0.8, (p[1] - o.yc) / o.Ry)), f0 = 0.84 + r() * 0.32, gul = (r() - 0.5) * 0.22;
      const nf = v => { const a = norm([(v[0] - l.c[0]) / l.r[0], (v[1] - l.c[1]) / l.r[1], (v[2] - l.c[2]) / l.r[0]]), b = krn(v); return norm([a[0] * 0.75 + b[0] * 0.55, a[1] * 0.75 + b[1] * 0.55 + 0.1, a[2] * 0.75 + b[2] * 0.55]); };
      const ff = v => { const f = ljus(v) * f0; return [f * (1 + gul), f, f * (1 - gul)]; }, vv = v => [boj(v[1]), 1, 0];
      if (hang) {
        const s = o.b * sk * (0.8 + r() * 0.4), ut = norm([d[0] + (r() - 0.5), 0.05, d[2] + (r() - 0.5)]), sid = norm(cross([0, 1, 0], ut));
        kort(D, [p[0], p[1] - s * 0.35, p[2]], norm([-ut[0] * 0.16, 1, -ut[2] * 0.16]), sid, s * 0.8, s * 1.3, T_HANG, nf, ff, vv, true, r() < 0.5);
      } else {
        const s = o.b * sk * (0.78 + r() * 0.44), [up, sid] = plan(r, d, 1.0, norm([d[0] * 0.5, 1, d[2] * 0.5]), 2.4);
        kort(D, p, up, sid, s, s, o.rutor[(r() * o.rutor.length) | 0], nf, ff, vv, true, r() < 0.5);
      }
    }
    return { D, H: o.yc + o.Ry * 1.06, R: o.R };
  }
  // gran: grenvåningar med nedåtböjda skott runt en mörk kon
  function granTrad(o, fro, g) {
    const r = slump(fro), D = del(), H = o.H, gl = g < 0.6, boj = y => Math.pow(klamp(y / H, 0, 1), 1.8) * 0.07;
    ror(D, [[0, -0.3, 0, o.stamr * 1.25], [0, 1.2, 0, o.stamr], [0, H * 0.94, 0, 0.03]], gl ? 6 : 8, T_BARK, () => [0.72, 0.68, 0.62], boj);
    const bas = D.P.length / 3, sx = gl ? 6 : 10;
    [[0.1, 0.2], [0.07, 0.72], [0.55, 0.4], [0.95, 0.03]].forEach(([h, q], j) => { for (let i = 0; i <= sx; i++) { const a = i / sx * 6.2832, f = 0.2 + 0.16 * h, u = i / sx * 2; hp(D, [Math.cos(a) * q * o.R * 0.5, h * H, Math.sin(a) * q * o.R * 0.5], norm([Math.cos(a), 0.35, Math.sin(a)]), uvA(T_VAGG, u > 1 ? 2 - u : u, j / 3), [f * 0.72, f * 0.86, f * 0.95], [boj(h * H), 0.3, 0]); } });
    for (let j = 0; j < 3; j++) for (let i = 0; i < sx; i++) { const a = bas + j * (sx + 1) + i, b = a + sx + 1; D.I.push(a, b, a + 1, a + 1, b, b + 1); }
    const nf = p => norm([p[0] / o.R, 0.42, p[2] / o.R]), nv = Math.round(o.vaningar * (gl ? 0.6 : 1));
    for (let k = 0; k < nv; k++) {
      const t = (k + 0.2) / nv, y = H * (0.085 + 0.87 * t), R = o.R * Math.pow(1 - t, 0.82) * (0.9 + r() * 0.2) + 0.28, n = Math.max(gl ? 4 : 5, Math.round((gl ? 6 : 9) * Math.pow(1 - t, 0.4)));
      for (let i = 0; i < n; i++) {
        const a = (i + (r() - 0.5) * 0.55) / n * 6.2832 + k * 2.4, ca = Math.cos(a), sa = Math.sin(a), l = R * (0.84 + r() * 0.3), ned = 0.3 + 0.22 * (1 - t) + (r() - 0.5) * 0.16 - 0.25 * mjuk(0.75, 1, t), upp = norm([ca, -ned, sa]), f0 = 0.84 + r() * 0.3, br = l * (gl ? 1.15 : 0.92) * (0.75 + 0.35 * t);
        const ff = p => { const q = Math.hypot(p[0], p[2]) / (R + 0.1), f = (0.3 + 0.75 * mjuk(0.15, 1, q)) * (0.74 + 0.34 * t) * f0; return [f * (0.94 + 0.12 * q), f, f * (1.04 - 0.1 * q)]; }, vv = p => [boj(p[1]), 0.55 * klamp(Math.hypot(p[0], p[2]) / o.R, 0, 1), 0];
        const sid0 = norm(cross(upp, [0, 1, 0])), n1 = cross(sid0, upp);
        for (const roll of (gl ? [i % 2 ? 0.5 : -0.5] : [0.42, -0.5])) { const c = Math.cos(roll), s = Math.sin(roll); kort(D, [ca * l * 0.06, y + l * 0.05, sa * l * 0.06], upp, [sid0[0] * c + n1[0] * s, sid0[1] * c + n1[1] * s, sid0[2] * c + n1[2] * s], br, l, T_GRAN, nf, ff, vv, false, r() < 0.5); }
        if (!gl && r() < 0.75) { const q = 0.5 + r() * 0.3, h = l * 0.5; kort(D, [ca * l * q, y - ned * l * q * 0.75, sa * l * q], norm([ca * 0.2, -1, sa * 0.2]), [-sa, 0, ca], h, h, T_GRAN, nf, p => ff(p).map(v => v * 0.72), vv, false); }
      }
    }
    for (let k = 0; k < 2; k++) { const a = k * 1.57; kort(D, [0, H * 0.9, 0], [0, 1, 0], [Math.cos(a), 0, Math.sin(a)], 0.6, H * 0.1, T_GRAN, nf, () => [0.95, 1, 0.95], [0.07, 0.4, 0], false); }
    return { D, H, R: o.R };
  }
  // buske: några lober tätt mot marken; blomkorten (V.z = 1) döljs per instans när busken inte blommar
  function buskModell(o, fro, g) {
    const r = slump(fro), D = del(), L = [], gl = g < 0.6, boj = y => klamp(y / o.H, 0, 1) * 0.05;
    for (let i = 0; i < o.lober; i++) { const a = i / o.lober * 6.28 + r() * 0.6, q = i ? o.R * (0.42 + r() * 0.1) : 0, h = i ? o.H * (0.34 + r() * 0.12) : o.H * 0.52; L.push({ c: [Math.cos(a) * q, h, Math.sin(a) * q], r: [o.R * (i ? 0.52 : 0.6), h * (i ? 0.98 : 0.92)] }); }
    const ljus = p => (0.4 + 0.62 * mjuk(0.05, 0.9, p[1] / o.H)) * (0.6 + 0.4 * mjuk(0.3, 0.95, Math.hypot(p[0] / o.R, p[2] / o.R, p[1] / o.H * 0.9)));
    for (const l of L) klot(D, l.c, [l.r[0] * 0.8, l.r[1] * 0.82], 0.5 * ljus([l.c[0] * 1.4, l.c[1] * 1.3, l.c[2] * 1.4]) + 0.12, boj, gl ? 6 : 8, gl ? 3 : 4);
    const satt = (n, b, ruta, e0, blom) => {
      for (let i = 0, j = 0; i < n && j < n * 6; j++) {
        const l = L[(r() * L.length) | 0], d = riktning(r); if (d[1] < -0.65 || (blom && d[1] < -0.05)) continue;
        const p = [l.c[0] + d[0] * l.r[0] * e0, l.c[1] + d[1] * l.r[1] * e0, l.c[2] + d[2] * l.r[0] * e0];
        if (p[1] < b * 0.12 || L.some(m => m !== l && Math.hypot((p[0] - m.c[0]) / m.r[0], (p[1] - m.c[1]) / m.r[1], (p[2] - m.c[2]) / m.r[0]) < (blom ? 0.92 : 0.75))) continue;
        i++;
        const f0 = blom ? 0.95 + r() * 0.15 : 0.86 + r() * 0.28, [up, sid] = plan(r, d, blom ? 0.25 : 0.7, norm([d[0] * 0.4, 1, d[2] * 0.4]), 2), s = b * (0.8 + r() * 0.4);
        kort(D, p, up, sid, s, s, ruta, v => norm([v[0] / o.R + d[0] * 0.5, v[1] / o.H + d[1] * 0.5, v[2] / o.R + d[2] * 0.5]), v => { const f = blom ? (0.72 + 0.3 * ljus(v)) * f0 : ljus(v) * f0; return [f, f, f]; }, v => [boj(v[1]), blom ? 0.5 : 0.9, blom ? 1 : 0], true, r() < 0.5);
      }
    };
    satt(Math.round(o.kort * g), o.b * Math.pow(g, -0.45), T_BUSKE, 0.97, false);
    satt(Math.round(o.blom * g), o.bb * Math.pow(g, -0.4), T_BLOM, 1.1, true);
    return { D, H: o.H, R: o.R };
  }
  // häckmodul 2 m: en låda med lövväggsrutan (alltid) och lösa löv längs kanterna (bara nära)
  function hackLada() {
    const D = del(), L = 2.04, b = 0.7, v = y => [0.004 * y, 0.5, 0];
    const yta = (p0, du, dw, n, u0, u1, w0, w1, f0, f1) => { const bas = D.P.length / 3; for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const f = f0 + (f1 - f0) * w; hp(D, [p0[0] + du[0] * u + dw[0] * w, p0[1] + du[1] * u + dw[1] * w, p0[2] + du[2] * u + dw[2] * w], norm(n(u, w)), uvA(T_VAGG, u0 + (u1 - u0) * u, w0 + (w1 - w0) * w), [f, f, f], v(w)); } D.I.push(bas, bas + 1, bas + 2, bas, bas + 2, bas + 3); };
    for (const s of [1, -1]) {
      yta([-s * L / 2, -0.1, s * b / 2], [s * L, 0, 0], [0, 1.04, 0], (u, w) => [0, 0.1 + w * 0.5, s], 0, 1, 0, 0.55, 0.45, 0.9);
      yta([-s * L / 2, 0.94, s * b / 2], [s * L, 0, 0], [0, 0.06, -s * b * 0.12], () => [0, 0.8, s * 0.6], 0, 1, 0.55, 0.62, 0.92, 1);
      yta([s * L / 2, -0.1, s * b / 2], [0, 0, -s * b], [0, 1.1, 0], () => [s, 0.2, 0], 0, 0.4, 0, 0.55, 0.45, 0.95);
    }
    yta([-L / 2, 1, b * 0.38], [L, 0, 0], [0, 0, -b * 0.76], () => [0, 1, 0], 0, 1, 0.6, 1, 1, 1);
    return { D, H: 1.1, R: 1.05 };
  }
  function hackBlad() {
    const r = slump(77), D = del();
    for (let i = 0; i < 40; i++) {
      const topp = r() < 0.5, s = r() < 0.5 ? 1 : -1, p = topp ? [(r() - 0.5) * 2, 1.0, (r() - 0.5) * 0.7] : [(r() - 0.5) * 2, 0.12 + r() * 0.85, s * 0.35], ut = topp ? [0, 1, s * 0.5] : [0, 0.2, s], [up, sid] = plan(r, ut, 0.8, [0, 1, 0.1], 3), f = (0.55 + 0.5 * p[1]) * (0.9 + r() * 0.2);
      kort(D, p, up, sid, 0.42, 0.42, T_BUSKE, () => norm(ut), () => [f, f, f], [0.004, 0.6, 0]);
    }
    return { D, H: 1.1, R: 1.05 };
  }
  // tuva/perenn: fem kort i kryss som lutar lite utåt; rutan väljs per instans (uv = ruta 0 + förskjutning i skuggaren)
  function tuvModell() {
    const r = slump(99), D = del();
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + r() * 0.4, ut = [Math.cos(a), 0, Math.sin(a)], q = i ? 0.2 : 0, s = 0.82 + r() * 0.3;
      kort(D, [ut[0] * q, -0.03, ut[2] * q], norm([ut[0] * 0.2, 1, ut[2] * 0.2]), [-ut[2], 0, ut[0]], s, s, 0, () => norm([ut[0] * 0.35, 1, ut[2] * 0.35]), (p, w) => { const f = w > 0.5 ? 1.05 : 0.5; return [f, f, f]; }, (p, w) => [w * w * 0.09, w * 0.8, 0], false, i % 2 === 1);
    }
    return { D, H: 1, R: 0.7 };
  }
  // sten: ett klot som huggits av slumpade plan, mjuka normaler
  function stenModell() {
    const r = slump(131), D = del(), hugg = []; for (let i = 0; i < 11; i++) hugg.push([riktning(r), 0.66 + r() * 0.24]);
    klot(D, [0, 0.28, 0], [1, 1], 1, () => 0, 10, 5, T_STEN);
    for (let i = 0; i < D.P.length; i += 3) {
      const n = [D.N[i], D.N[i + 1], D.N[i + 2]]; let k = 1; for (const [h, d] of hugg) { const q = n[0] * h[0] + n[1] * h[1] + n[2] * h[2]; if (q > 0.05) k = Math.min(k, d / q); }
      k = k * 0.93 + 0.05 + 0.03 * Math.sin(n[0] * 9 + n[2] * 7); D.P[i] = n[0] * k * 0.62; D.P[i + 1] = 0.2 + n[1] * k * 0.42; D.P[i + 2] = n[2] * k * 0.5;
      const f = 0.62 + 0.42 * mjuk(-0.2, 0.5, D.P[i + 1]); D.F[i] = D.F[i + 1] = D.F[i + 2] = f; D.V[i] = D.V[i + 1] = D.V[i + 2] = 0;
    }
    return { D, H: 0.62, R: 0.62 };
  }

  const ART = {
    lind: { f: g => lovtrad({ H: 10, yc: 5.75, R: 3.75, Ry: 4.0, lober: 13, lr: 0.44, kort: 430, b: 1.5, rutor: [T_LOV, T_LOV2], karna: 0.8, karnf: 0.62, stamr: 0.24, bark: T_BARK }, 121, g), ton: [0.86, 0.93, 0.9] },
    lonn: { f: g => lovtrad({ H: 11.4, yc: 6.5, R: 3.35, Ry: 4.6, lober: 13, lr: 0.45, kort: 430, b: 1.5, rutor: [T_LOV2, T_LOV, T_BUSKE], karna: 0.8, karnf: 0.6, stamr: 0.23, bark: T_BARK, form: y => 1.08 - 0.28 * y }, 167, g), ton: [0.71, 0.86, 0.82] },
    bjork: { f: g => lovtrad({ H: 12.5, yc: 7.4, R: 2.65, Ry: 5.0, lober: 15, lr: 0.43, kort: 420, b: 1.25, rutor: [T_LOV2, T_BUSKE], karna: 0.62, karnf: 0.66, stamr: 0.16, bark: T_NAVER, hang: 0.34, vek: 1.5, form: y => 1.05 - 0.3 * y }, 911, g), ton: [0.92, 0.97, 0.88] },
    gran: { f: g => granTrad({ H: 14, R: 3.3, vaningar: 20, stamr: 0.2 }, 711, g), ton: [0.92, 1.12, 1.06] },
    tall: { f: g => lovtrad({ H: 13.4, yc: 9.8, R: 2.9, Ry: 3.5, lober: 9, lr: 0.5, kort: 330, b: 1.5, rutor: [T_TALL], karna: 0.74, karnf: 0.42, stamr: 0.2, bark: T_BARK, barkton: 1.15, vek: 0.6 }, 733, g), ton: [1.2, 1.2, 1.1] },
    litet: { f: g => lovtrad({ H: 4.6, yc: 2.85, R: 1.95, Ry: 1.75, lober: 9, lr: 0.5, kort: 250, b: 0.95, rutor: [T_BUSKE, T_LOV2], karna: 0.78, karnf: 0.62, stamr: 0.09, stammar: 3, bark: T_BARK }, 193, g), ton: [0.82, 0.92, 0.84] },
    buske: { f: g => buskModell({ H: 1.5, R: 1.15, lober: 5, kort: 80, b: 0.62, blom: 44, bb: 0.44 }, 71, g), ton: [0.76, 0.89, 0.82] },
  };
  const ARTER = Object.keys(ART), NIMP = ARTER.length + 1;   // sista raden: buske utan blommor
  const GLES = { lind: 0.3, lonn: 0.3, bjork: 0.34, gran: 0.3, tall: 0.34, litet: 0.32, buske: 0.4 };

  // ======== skuggarna ========
  const V_U = `uniform float uTid; uniform vec2 uVind; uniform vec4 uLod; uniform float uZoom;
    attribute vec4 iP; attribute vec4 iR; attribute vec3 iC; attribute vec3 iB; attribute vec3 aV;
    varying vec3 vTon; varying float vTona; varying float vLov;
    vec3 vaxtVrid( vec3 p ) { return vec3( iR.y * p.x + iR.x * p.z, p.y, -iR.x * p.x + iR.y * p.z ); }\n`;
  const V_N = 'vec3 objectNormal = vaxtVrid( vec3( normal.x, normal.y / iR.z, normal.z ) );';
  const V_TONA = {
    full: 'clamp( 2.0 - 2.0 * ( dk - uLod.x ) / uLod.y, 0.0, 1.0 )',
    gles: 'min( clamp( 2.0 * ( dk - uLod.x ) / uLod.y, 0.0, 1.0 ), clamp( 2.0 - 2.0 * ( dk - uLod.z ) / uLod.w, 0.0, 1.0 ) )',
    tuv: 'clamp( ( 150.0 - dk ) / 30.0, 0.0, 1.0 )', sten: 'clamp( ( 210.0 - dk ) / 40.0, 0.0, 1.0 )', hack: '1.0', djup: '1.0',
  };
  // vinden: hela trädet gungar långsamt i byarna, grenarna i egen takt och löven darrar lite; varje träd har egen fas
  const V_P = typ => `
    vec3 vq = position * iP.w; vq.y *= iR.z;
    ${typ === 'tuv' ? '' : 'if ( aV.z > 0.5 && iB.x < 0.0 ) vq = vec3( 0.0 );'}
    vec3 transformed = iP.xyz + vaxtVrid( vq );
    ${typ === 'djup' || typ === 'sten' ? '' : `{
      float fas = iP.x * 0.11 + iP.z * 0.083, by = 0.55 + 0.45 * sin( uTid * 0.31 + fas ) * sin( uTid * 0.173 + fas * 0.6 + 1.3 );
      float gr = position.x * 0.9 + position.z * 1.1 + fas * 7.0;
      transformed.xz += uVind * iP.w * aV.x * 1.4 * ( by * 1.2 + 0.3 * sin( uTid * 1.05 + fas * 3.0 ) + 0.22 * sin( uTid * 1.7 + gr ) );
      float fl = min( aV.y, 1.0 ) * aV.x * iP.w * ( 0.12 + 0.3 * by );
      transformed += fl * vec3( sin( uTid * 2.7 + gr * 2.3 + position.y * 2.1 ), 0.6 * sin( uTid * 3.1 + gr * 1.7 ), cos( uTid * 2.3 + gr * 1.9 + position.y * 1.7 ) );
    }`}
    vTon = ${typ === 'tuv' ? 'iC' : 'mix( iC, max( iB, vec3( 0.0 ) ), step( 0.5, aV.z ) )'}; vLov = aV.y;
    float dk = distance( cameraPosition, iP.xyz ) * iR.w * uZoom;
    vTona = ${V_TONA[typ]};
    ${typ === 'full' ? '{ float hk = 9.5 / iR.w; vTona *= smoothstep( 0.3 * hk, 0.52 * hk, distance( cameraPosition, iP.xyz + vec3( 0.0, 0.55 * hk, 0.0 ) ) ); }   // kameran inne i kronan: löven viker undan' : ''}
    ${typ === 'full' || typ === 'gles' ? 'if ( vTona <= fract( aV.z ) * 2.2 ) vTona = 0.0; else vTona = 1.0;   // nivåskiftet: hela lövkort försvinner i tur och ordning, stam och kärna sist' : ''}
    if ( vTona <= 0.0 ) transformed = iP.xyz;\n`;
  const F_U = 'uniform float uNatt; uniform vec3 uSolR;\nvarying vec3 vTon; varying float vTona; varying float vLov;\n';
  // tuvor och stenar tonas bort långt bort i små klungor (rutor i atlasen)
  const F_KARTA = `
    if ( vTona < 0.999 && fract( sin( dot( floor( vMapUv * 72.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) >= vTona ) discard;
    vec4 tx = texture2D( map, vMapUv );
    { vec2 dd = fwidth( vMapUv ) * 2048.0; tx.a *= 1.0 + 0.22 * max( log2( max( max( dd.x, dd.y ), 1e-3 ) ), 0.0 ); }
    // kort som ses från kanten tonas bort (annars syns de som utdragna streck)
    if ( vLov > 0.85 ) { vec3 pl = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ); tx.a *= smoothstep( 0.1, 0.38, abs( dot( pl, normalize( vViewPosition ) ) ) ); }
    diffuseColor *= tx;`;
  const F_FARG = `
    diffuseColor.rgb *= vColor * vTon;
    diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.2, 0.24, 0.32 ) ), uNatt * 0.7 );`;
  // mjukt ljus i lövverket: en skugga som viker runt kronan (ingen hård gräns) och sol som lyser genom löven
  const F_LJUS = lov => `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    { vec3 sL = directionalLights[ 0 ].direction; float nl = dot( normal, sL ), vik = clamp( ( nl + 0.6 ) / 1.6, 0.0, 1.0 );
      float igen = pow( max( dot( -normalize( vViewPosition ), sL ), 0.0 ), 3.0 );
      reflectedLight.directDiffuse += directionalLights[ 0 ].color * RECIPROCAL_PI * diffuseColor.rgb * ${lov} * ( 0.5 * max( vik * vik - max( nl, 0.0 ), 0.0 ) + vec3( 1.05, 1.12, 0.6 ) * ( 0.04 + 0.36 * igen ) );
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.17, 0.185, 0.15 ) * ( 1.0 + 1.3 * ( 1.0 - smoothstep( 0.12, 0.5, uSolR.y ) ) ) * ( 1.0 - uNatt * 0.5 ); }
    #endif`;
  const F_NORMAL = 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;';
  const MATS = {};
  function material(typ) {
    if (MATS[typ]) return MATS[typ];
    const m = new THREE.MeshLambertMaterial({ map: ATLAS, vertexColors: true, alphaTest: 0.4, alphaToCoverage: MSAA, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      for (const k of ['uTid', 'uVind', 'uLod', 'uZoom', 'uNatt', 'uSolR']) s.uniforms[k] = U[k];
      s.vertexShader = V_U + s.vertexShader.replace('#include <beginnormal_vertex>', V_N).replace('#include <begin_vertex>', V_P(typ))
        .replace('#include <uv_vertex>', typ === 'tuv' ? '#include <uv_vertex>\n vMapUv += vec2( mod( iB.x, 4.0 ), floor( iB.x / 4.0 + 0.01 ) ) * 0.25;' : '#include <uv_vertex>');
      s.fragmentShader = F_U + s.fragmentShader.replace('#include <map_fragment>', F_KARTA).replace('#include <color_fragment>', F_FARG).replace('#include <normal_fragment_begin>', F_NORMAL).replace('#include <lights_fragment_end>', F_LJUS('min( vLov, 1.0 )'));
    };
    m.customProgramCacheKey = () => 'vaxt2-' + typ;
    return (MATS[typ] = m);
  }
  let DJUP_M = null;
  const djupMat = () => DJUP_M || (DJUP_M = (() => {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: ATLAS, alphaTest: 0.42, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { for (const k of ['uTid', 'uVind', 'uLod', 'uZoom']) s.uniforms[k] = U[k]; s.vertexShader = V_U + s.vertexShader.replace('#include <begin_vertex>', V_P('djup')); };
    m.customProgramCacheKey = () => 'vaxt2-djup'; return m;
  })());

  // ---- geometri + instansattribut ----
  // (rutan når inte raden: visaren gömmer då växterna och deras skuggor när ett hus står ensamt)
  const STOR = g => { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(25, 0, 0), 2500); g.boundingBox = new THREE.Box3(new THREE.Vector3(-900, -2, -900), new THREE.Vector3(900, 20, -40)); return g; };
  function basGeo(D) {
    const g = new THREE.BufferGeometry(), n = D.P.length / 3;
    for (const [k, a, s] of [['position', D.P, 3], ['normal', D.N, 3], ['uv', D.U, 2], ['color', D.F, 3], ['aV', D.V, 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(D.I) : new Uint16Array(D.I), 1)); return g;
  }
  const NATRI = g => g.index.count / 3, IATTR = ['iP', 'iR', 'iC', 'iB'];
  function instGeo(bas, n, dyn) {
    const g = new THREE.InstancedBufferGeometry(); for (const k in bas.attributes) g.setAttribute(k, bas.attributes[k]); g.setIndex(bas.index);
    for (const k of IATTR) { const s = k < 'iP' ? 3 : 4, a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); if (dyn) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    g.instanceCount = 0; return STOR(g);
  }
  // skriver ett föremål på plats k i ett nät
  function skriv(g, k, t) {
    const A = g.attributes, p = A.iP.array, r = A.iR.array, c = A.iC.array, b = A.iB.array, k4 = k * 4, k3 = k * 3;
    p[k4] = t.x; p[k4 + 1] = t.y; p[k4 + 2] = t.z; p[k4 + 3] = t.s * t.g; r[k4] = t.sn; r[k4 + 1] = t.cs; r[k4 + 2] = t.sy; r[k4 + 3] = t.k;
    c[k3] = t.ton[0]; c[k3 + 1] = t.ton[1]; c[k3 + 2] = t.ton[2]; b[k3] = t.blom[0]; b[k3 + 1] = t.blom[1]; b[k3 + 2] = t.blom[2];
  }
  const skicka = (g, n) => { for (const k of IATTR) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = true; } g.instanceCount = n; };
  function natet(namn, g, m) { const o = new THREE.Mesh(g, m); o.name = namn; o.frustumCulled = false; o.matrixAutoUpdate = false; o.raycast = () => {}; o.castShadow = false; o.receiveShadow = false; return o; }

  // ======== korten långt bort: bakas ur de fulla modellerna ========
  const CELL = 168, NAZ = 4, KOL = NAZ * 3, EL = [0.1, 0.66, 1.22], IW = CELL * KOL, IH = CELL * NIMP;
  let RT = null; const BOX = new Float32Array(NIMP * 4);
  function* bakaG() {
    RT = new THREE.WebGLRenderTarget(IW, IH, { type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    RT.texture.anisotropy = 2;
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, KOL, NIMP, 0, 0.1, 10); cam.position.z = 5; cam.updateMatrixWorld();
    const M = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: ATLAS }, uBl: { value: 1 } }, vertexColors: true,
      vertexShader: 'attribute vec3 aV; uniform float uBl; varying vec2 vU; varying vec3 vC; void main(){ vU = uv; vC = color; vec3 p = position; if ( aV.z > .5 && uBl < .5 ) p = vec3( 0. ); gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. ); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying vec3 vC; void main(){ vec4 t = texture2D( map, vU ); if ( t.a < .45 ) discard; gl_FragColor = vec4( sqrt( clamp( t.rgb * vC, 0., 1. ) ), 1. ); }' });
    const iMal = f => { const rt = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear, cp = renderer.clippingPlanes; renderer.clippingPlanes = []; renderer.setRenderTarget(RT); renderer.setClearColor(0x000000, 0); renderer.autoClear = false; const ut = f(); renderer.setRenderTarget(rt); renderer.setClearColor(cc, ca); renderer.autoClear = ac; renderer.clippingPlanes = cp; return ut; };
    sc.add(new THREE.Mesh(BASG.lind.full, M));
    yield iMal(() => renderer.compileAsync(sc, cam).catch(() => 0)); sc.clear();
    const V3 = THREE.Vector3;
    for (let a = 0; a < NIMP; a++) {
      const namn = ARTER[Math.min(a, ARTER.length - 1)], bas = BASG[namn].full, MOD = MODELL[namn], P = bas.attributes.position;
      // sfären kring modellen ovan mark, med mitten på stammen
      let y1 = 0, rr = 0; for (let i = 0; i < P.count; i++) y1 = Math.max(y1, P.getY(i)); const yc = y1 / 2; for (let i = 0; i < P.count; i++) if (P.getY(i) >= 0) rr = Math.max(rr, Math.hypot(P.getX(i), P.getY(i) - yc, P.getZ(i))); rr *= 1.08;
      BOX.set([yc, rr, MOD.R / rr, yc / rr], a * 4);
      const m = M.clone(); m.uniforms.map.value = ATLAS; m.uniforms.uBl.value = a === NIMP - 1 ? 0 : 1;
      for (let e = 0; e < 3; e++) for (let z = 0; z < NAZ; z++) {
        const az = z / NAZ * 6.2831853, se = Math.sin(EL[e]), ce = Math.cos(EL[e]), F = new V3(Math.sin(az) * ce, se, Math.cos(az) * ce), R = new V3(Math.cos(az), 0, -Math.sin(az)), Up = new V3().crossVectors(F, R), k = 0.5 / rr, kx = e * NAZ + z + 0.5, ky = NIMP - a - 0.5;
        const o = new THREE.Mesh(bas, m); o.frustumCulled = false; o.matrixAutoUpdate = false;
        o.matrix.set(R.x * k, R.y * k, R.z * k, kx - R.y * yc * k, Up.x * k, Up.y * k, Up.z * k, ky - Up.y * yc * k, F.x * k, F.y * k, F.z * k, -F.y * yc * k, 0, 0, 0, 1); sc.add(o);
      }
      iMal(() => { if (!a) renderer.clear(); RT.texture.generateMipmaps = a === NIMP - 1; renderer.render(sc, cam); });
      sc.clear(); m.dispose(); yield;
    }
    M.dispose();
  }
  function impMaterial() {
    const m = new THREE.MeshLambertMaterial({ map: RT.texture, alphaTest: 0.45, alphaToCoverage: MSAA, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      for (const k of ['uTid', 'uVind', 'uLod', 'uZoom', 'uNatt', 'uSolR']) s.uniforms[k] = U[k]; s.uniforms.uBox = { value: BOX };
      s.vertexShader = `uniform float uTid; uniform vec2 uVind; uniform vec4 uLod; uniform float uZoom; uniform vec4 uBox[ ${NIMP} ];
        attribute vec4 iP; attribute vec4 iR; attribute vec3 iC; attribute vec3 iB; attribute float iA;
        varying vec3 vTon; varying vec3 vBlT; varying float vTona; varying vec2 vI; varying vec3 vK; varying vec2 vKf; varying vec3 vR; varying vec3 vUp; varying vec3 vF; varying vec2 vForm;\n` + s.vertexShader
        .replace('#include <begin_vertex>', `
        vec4 bx = uBox[ int( iA + 0.5 ) ]; float sk = iP.w;
        vec3 mitt = iP.xyz + vec3( 0.0, bx.x * sk * iR.z, 0.0 ), tk = cameraPosition - mitt; float lk = max( length( tk ), 0.01 );
        vec3 F = tk / lk; float el = asin( clamp( F.y, 0.0, 0.999 ) );
        vec3 R = normalize( vec3( F.z, 0.0, -F.x ) ), Up = cross( F, R );
        float hoj = mix( iR.z, 1.0, clamp( el, 0.0, 1.0 ) );
        vec2 lf = vec2( iR.y * F.x - iR.x * F.z, iR.x * F.x + iR.y * F.z );
        float fr = fract( atan( lf.x, lf.y ) / 6.2831853 ) * ${NAZ}.0, ev = clamp( ( el - ${EL[0]} ) / ${(EL[1] - EL[0]).toFixed(3)}, 0.0, 2.0 );
        float a0 = floor( fr ), e0 = min( floor( ev ), 1.0 );
        vK = vec3( a0 + e0 * ${NAZ}.0, mod( a0 + 1.0, ${NAZ}.0 ) + e0 * ${NAZ}.0, ${NIMP - 1}.0 - iA ); vKf = vec2( fr - a0, ev - e0 );
        float dk = distance( cameraPosition, iP.xyz ) * iR.w * uZoom; vTona = clamp( 2.0 * ( dk - uLod.z ) / uLod.w, 0.0, 1.0 );
        float hs = vTona > 0.0 ? bx.y * sk : 0.0;
        vec3 transformed = mitt + R * position.x * 2.0 * hs + Up * position.y * 2.0 * hs * hoj;
        { float fas = iP.x * 0.11 + iP.z * 0.083, hn = position.y + 0.5; transformed.xz += uVind * hn * hn * hs * 0.02 * ( 0.6 + 0.4 * sin( uTid * 0.31 + fas ) + 0.25 * sin( uTid * 1.05 + fas * 3.0 ) ); }
        vI = position.xy + 0.5; vR = R; vUp = Up; vF = F; vTon = iC; vBlT = iB; vForm = bx.zw;`);
      const lasa = (k, e) => `texture2D( map, ( vec2( ${k} + ${e}, vK.z ) + iq ) * ics )`;
      s.fragmentShader = 'uniform float uNatt; uniform vec3 uSolR; varying vec3 vTon; varying vec3 vBlT; varying float vTona; varying vec2 vI; varying vec3 vK; varying vec2 vKf; varying vec3 vR; varying vec3 vUp; varying vec3 vF; varying vec2 vForm;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `
        if ( vTona < 0.999 && fract( sin( dot( floor( vI * 90.0 ) + vTon.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) >= vTona ) discard;
        vec2 ics = vec2( ${(1 / KOL).toFixed(8)}, ${(1 / NIMP).toFixed(8)} ), iq; { vec2 dd = fwidth( vI ); float mg = clamp( 1.6 * max( dd.x, dd.y ), 0.012, 0.16 ); iq = clamp( vI, mg, 1.0 - mg ); } float ka = smoothstep( 0.2, 0.8, vKf.x ), ke = smoothstep( 0.15, 0.85, vKf.y );
        vec4 tI = mix( mix( ${lasa('vK.x', '0.0')}, ${lasa('vK.y', '0.0')}, ka ), mix( ${lasa('vK.x', NAZ + '.0')}, ${lasa('vK.y', NAZ + '.0')}, ka ), ke );
        if ( tI.a < 0.1 ) discard;
        tI.rgb /= max( tI.a, 0.05 ); tI.rgb *= tI.rgb * mix( 0.82, 1.0, smoothstep( 0.2, 0.8, tI.a ) );
        { vec2 dd = fwidth( vI ) * ${CELL}.0; tI.a *= 1.0 + 0.25 * max( log2( max( max( dd.x, dd.y ), 1e-3 ) ), 0.0 ); }
        { float mn = min( tI.r, min( tI.g, tI.b ) ), mx = max( tI.r, max( tI.g, tI.b ) ), vit = vBlT.x >= 0.0 ? smoothstep( 0.55, 0.8, mn / max( mx, 1e-3 ) ) : 0.0; tI.rgb *= mix( vTon, max( vBlT, vec3( 0.0 ) ), vit ); }
        diffuseColor = vec4( tI.rgb, tI.a );`)
        // kanten skärps till ungefär en bildpunkt, så att mipnivåernas suddiga alfa inte blir en bred halvgenomskinlig rand
        .replace('#include <alphatest_fragment>', `{
          float ta = clamp( ( diffuseColor.a - 0.5 ) / max( fwidth( diffuseColor.a ) * 1.2, 0.05 ) + 0.5, 0.0, 1.0 );
          #ifdef ALPHA_TO_COVERAGE
            diffuseColor.a = ta; if ( ta < 0.02 ) discard;
          #else
            if ( ta < 0.5 ) discard; diffuseColor.a = 1.0;
          #endif
        }`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb, vec3( 0.2, 0.24, 0.32 ) ), uNatt * 0.7 );')
        .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
        vec2 nk = ( vI - 0.5 ) * 2.0 / max( vForm, vec2( 0.2 ) ); float nl0 = min( dot( nk, nk ), 1.0 );
        vec3 nW = normalize( vR * nk.x * 0.85 + vUp * ( nk.y * 0.75 + 0.1 ) + vF * ( sqrt( 1.0 - nl0 ) * 0.9 + 0.12 ) + vec3( 0.0, 0.18, 0.0 ) );
        vec3 normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz ); vec3 nonPerturbedNormal = normal;`)
        .replace('#include <lights_fragment_end>', F_LJUS('1.0'));
    };
    m.customProgramCacheKey = () => 'vaxt2-kort';
    return m;
  }
  // markskuggan: en mjuk ellips bort från solen under träden utanför solens skuggruta (där skuggkartan inte når)
  function markMaterial() {
    const m = new THREE.MeshBasicMaterial({ color: 0x0b1408, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.BackSide });   // (syns bara uppifrån, inte i vattenspegeln)
    m.onBeforeCompile = s => {
      for (const k of ['uSkR', 'uSkU', 'uSkH', 'uSolR', 'uMark']) s.uniforms[k] = U[k]; s.uniforms.uBox = { value: BOX };
      s.vertexShader = `uniform vec3 uSolR; uniform vec4 uBox[ ${NIMP} ]; attribute vec4 iP; attribute vec4 iR; attribute float iA; varying vec2 vQ; varying vec3 vSkW;\n` + s.vertexShader.replace('#include <begin_vertex>', `
        vec4 bx = uBox[ int( iA + 0.5 ) ]; float rk = bx.z * bx.y * iP.w * 1.12, hk = bx.x * iP.w * iR.z; vec2 sh = uSolR.xz; float ls = max( length( sh ), 1e-3 ), tl = min( ls / max( uSolR.y, 0.12 ), 1.9 ); sh /= -ls;
        vec2 tv = vec2( -sh.y, sh.x ), q2 = position.xy; float ax = rk + hk * tl * 0.5;
        vec2 gl = iP.xz + sh * ( hk * tl * 0.5 + q2.x * 2.0 * ax ) + tv * q2.y * 2.0 * rk;
        vec3 transformed = vec3( gl.x, iP.y + 0.16, gl.y ); vQ = q2 * 2.0; vSkW = transformed;`);
      s.fragmentShader = 'uniform vec4 uSkR; uniform vec4 uSkU; uniform float uSkH; uniform float uMark; varying vec2 vQ; varying vec3 vSkW;\n' + s.fragmentShader.replace('#include <color_fragment>', `
        { float q = dot( vQ, vQ ); vec2 l = abs( vec2( dot( uSkR.xyz, vSkW ) - uSkR.w, dot( uSkU.xyz, vSkW ) - uSkU.w ) ); diffuseColor.a = uMark * ( 1.0 - smoothstep( 0.25, 1.0, q ) ) * smoothstep( uSkH * 0.88, uSkH, max( l.x, l.y ) ); if ( diffuseColor.a < 0.004 ) discard; }`);
    };
    m.customProgramCacheKey = () => 'vaxt2-mark';
    return m;
  }

  // ======== mått och kartan ========
  const W = ANTAL * BREDD, D = DJUP, ZK1 = UTE.kaj.z1, ZG0 = UTE.gata.z0;
  const nv = (radhus && radhus.nivaer) || {};
  const DACK = nv.dack ?? PLAN[0].golv, KAJ = nv.kaj ?? DACK - UTE.terrass.hojd;
  const MARK_Y = markY ?? KAJ - 0.05;
  const MITT = [W / 2, D / 2], avst = (x, z) => Math.hypot(x - MITT[0], z - MITT[1]);
  const iUte = (x, z, m = 0) => x > -30 - m && x < W + 30 + m && z > ZG0 - 5 - m && z < ZK1 + 2 + m;   // radens gräsmattor: planteras för hand
  const framfor = (x, z) => x > -24 && x < W + 24 && z > D - 0.5 && z < ZK1 + 90;                      // radens vattensida, kajen och vattnet framför
  // höjden i marknätet (null = inte planterbart)
  const MK = MARKNAT && (() => { const s = atob(MARKNAT.b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return { ...MARKNAT, a }; })();
  const iMark = (x, z) => !!MK && x >= MK.X0 && z >= MK.Z0 && x <= MK.X0 + MK.NX - 1 && z <= MK.Z0 + MK.NZ - 1;
  const markH = (x, z) => {
    if (!iMark(x, z)) return MARK_Y;
    const u = x - MK.X0, v = z - MK.Z0, i = Math.min(MK.NX - 2, Math.floor(u)), j = Math.min(MK.NZ - 2, Math.floor(v)), fx = u - i, fz = v - j;
    const a = MK.a[j * MK.NX + i], b = MK.a[j * MK.NX + i + 1], c = MK.a[(j + 1) * MK.NX + i], d = MK.a[(j + 1) * MK.NX + i + 1]; if (!a || !b || !c || !d) return null;
    return ((a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz) / 100 - 2;
  };
  // höjden för ett träd: marknätet, eller närmaste kända ruta intill
  const fotH = (x, z) => { const h = markH(x, z); if (h !== null) return h; let m = 1e9; for (const [a, b] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [2.5, 2.5], [-2.5, 2.5], [2.5, -2.5], [-2.5, -2.5]]) { const q = markH(x + a, z + b); if (q !== null) m = Math.min(m, q); } return m < 1e8 ? m : MARK_Y; };
  // fria blickar: drönarvyn, översikten och raden från vattnet – inget träd mellan kameran och husen
  const OGON = [[W / 2 + 70, 55, D + 120], [-0.6, 25.5, 50.4], [W / 2, 4, 78]], MAL = [[0, 1, D], [W / 2, 4, D], [W, 1, D], [W / 2, 9.5, D / 2], [0.5, 9, 4], [W - 0.5, 9, 4], [0, 1, D + 6], [W, 1, D + 6]];
  const iBlicken = (x, z, y0, H, R) => OGON.some(o => MAL.some(m => { const dx = m[0] - o[0], dz = m[2] - o[2], t = ((x - o[0]) * dx + (z - o[2]) * dz) / (dx * dx + dz * dz); return t > 0.03 && t < 0.99 && Math.hypot(o[0] + dx * t - x, o[2] + dz * t - z) < R + 0.4 && o[1] + (m[1] - o[1]) * t < y0 + H + 0.5; }));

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
    const vrid = Math.atan2(-ex[1], ex[0]);
    return { m, lok, karta, vrid };
  }
  const laddaBild = src => new Promise((ok, fel) => { const i = new Image(); i.decoding = 'async'; i.onload = () => (i.decode ? i.decode().catch(() => 0) : Promise.resolve()).then(() => ok(i)); i.onerror = fel; i.src = src; });
  const DATA = { modell: null };
  const DATA_P = (async () => {
    const ver = '?v=' + Math.floor(Date.now() / 3.6e6);
    const [modell, vb, vagar] = await Promise.all([
      karta && karta.modell ? karta.modell : karta && karta.trad ? karta : fetch(FOTO + 'karta-modell.json' + ver).then(r => r.json()),
      karta && karta.vattenBild ? karta.vattenBild : laddaBild(FOTO + 'karta-vatten.png' + ver),
      fetch(FOTO + 'karta-vagar.json' + ver).then(r => (r.ok ? r.json() : null)).catch(() => null)]);   // kartans vägnät (som radhus-miljo)
    Object.assign(DATA, { modell, vattenBild: vb, vagar });
  })().catch(e => { console.warn('radhus-vaxt: kartans data saknas', e); });

  // ======== planen: vad som står var (allt ur fasta frön) ========
  const PLANEN = { trad: [], hack: [], tuv: [], sten: [] };
  const VIT = [1.0, 1.0, 0.98], ROSA = [1.0, 0.5, 0.64], LILA = [0.7, 0.52, 0.95], AV = [-1, 0, 0], LJUSROSA = [1.0, 0.72, 0.78], KREM = [1.0, 0.94, 0.74];
  const lagg = (art, x, z, H, o = {}) => {
    const M = MODELL[art], h = k => h2(Math.round(x * 31), Math.round(z * 31), k), s = H / M.H, varm = (h(1) - 0.5) * 0.2, l = 0.88 + h(2) * 0.24, tn = ART[art].ton, ry = h(3) * 6.2832;
    const t = { art, a: ARTER.indexOf(art), x, z, y: fotH(x, z) - (art === 'buske' ? 0.1 * H : 0.08), s, H, R: M.R * s, sy: 0.93 + h(4) * 0.16, sn: Math.sin(ry), cs: Math.cos(ry), k: art === 'buske' ? 2.6 : klamp(9.5 / H, 0.75, 1.9), ton: [tn[0] * l * (1 + varm), tn[1] * l, tn[2] * l * (1 - varm * 0.9)], blom: o.blom || AV, g: 1, d: avst(x, z), i: PLANEN.trad.length, kalla: o.kalla || 'karta' };
    PLANEN.trad.push(t); return t;
  };
  const tuva = (typ, x, z, h, o = {}) => {
    const y = o.y ?? markH(x, z); if (y === null) return;
    const q = k => h2(Math.round(x * 41), Math.round(z * 41), k), ry = q(1) * 6.2832, l = 0.9 + q(2) * 0.2;
    PLANEN.tuv.push({ x, z, y: y - 0.02, s: h * (0.85 + q(3) * 0.3), sy: 0.92 + q(4) * 0.2, sn: Math.sin(ry), cs: Math.cos(ry), k: 1, ton: [l * (0.97 + q(5) * 0.08), l, l * 0.96], blom: [typ, 0, 0], g: 1 });
  };
  const sten = (x, z, s) => {
    const y = markH(x, z); if (y === null || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => markH(x + a * s * 1.1, z + b * s * 1.1) === null)) return;   // (fri från kajen och vägkanten)
    const q = k => h2(Math.round(x * 53), Math.round(z * 53), k), ry = q(1) * 6.2832, l = 0.95 + q(2) * 0.4;
    PLANEN.sten.push({ x, z, y: y - 0.16 * s, s: s * 1.5, sy: 0.7 + q(3) * 0.5, sn: Math.sin(ry), cs: Math.cos(ry), k: 1, ton: [l * 0.9, l * (0.95 + q(4) * 0.04), l * (1.0 + q(5) * 0.08)], blom: [0, 0, 0], g: 1 });
  };

  // lyktorna och bilarna som radhus-miljo ställt ut (userData.kb, klart när kb.lador finns); dröjer de tas de som mättes när
  // mark.json gjordes, så att planteringen blir densamma
  const MILJO = { lyktor: (MARKNAT && MARKNAT.lyktor) || [], bilar: (MARKNAT && MARKNAT.bilar) || [], kalla: 'mark.json' };
  const miljoKB = () => { const s = SCEN(); let kb = null; if (s) for (const o of s.children) if (o.userData && o.userData.kb) kb = o.userData.kb; return kb; };
  const vantaMiljo = async () => {
    const tal = v => Number.isFinite(v[0]) && Number.isFinite(v[v.length - 1]);
    for (let i = 0; i < 80; i++) { const kb = miljoKB(); if (!kb && i > 12) break; if (kb && kb.lador) { if (Array.isArray(kb.lyktor) && kb.lyktor.length) { MILJO.lyktor = kb.lyktor.filter(tal).map(l => [l[0], l[1]]); MILJO.kalla = 'kb'; } if (Array.isArray(kb.bilar)) MILJO.bilar = kb.bilar.filter(b => Number.isFinite(b[0]) && Number.isFinite(b[2])).map(b => [b[0], b[2]]); break; } await new Promise(ok => setTimeout(ok, 150)); }
  };

  function* planera() {
    yield vantaMiljo().catch(() => 0);
    if (!DATA.modell) yield DATA_P;
    STAT.etikett = 'karta'; const modell = DATA.modell; if (!modell) return;
    const PL = kartPlats(modell);
    if (!PL) { console.warn('radhus-vaxt: kartan saknar radens plats'); return; }
    // vattenmasken (255 = vatten) och en grov strandsträcka (ringprov)
    let vatten = () => false;
    if (DATA.vattenBild) {
      const vb = DATA.vattenBild, w = vb.width, h = vb.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(vb, 0, 0);
      yield; STAT.etikett = 'plan-1';
      const d = new Uint8Array(w * h); STAT.etikett = 'vatten';
      for (let y0 = 0; y0 < h; y0 += 80) { const hh = Math.min(80, h - y0), q = x.getImageData(0, y0, w, hh).data; for (let i = 0; i < w * hh; i++) d[y0 * w + i] = q[i * 4]; yield; }
      vatten = (lx, lz) => { const [px, py] = PL.karta(lx, lz), i = Math.round(px / modell.b * (w - 1)), j = Math.round(py / modell.h * (h - 1)); if (i < 0 || j < 0 || i >= w || j >= h) return true; return d[j * w + i] > 127; };
    }
    // vägnätet (foto/karta-vagar.json, samma gator som radhus-miljo ritar) som exakt avstånd i meter till asfaltens kant
    // (kantstenen): varje gata för sig, mjukt förenade med 5 m radie i korsningarna (som radhus-miljo), vändplanerna
    // (7 m radie), radens egen körbana; ytorna (parkering/kaj) med jämnt-udda och kantavstånd. Trädstammar hålls
    // TROTT + 1 m från kantstenen (1 m utanför trottoaren), buskar och gräs utanför trottoaren.
    const TROTT = 2.5, STAM = TROTT + 1.0, PLANTA = TROTT + 0.25, KR = 5, CELL = 16;
    let vagAvst = () => 1e3, ytaAvst = () => 1e3;   // ytaAvst < 0: inne i en yta
    if (DATA.vagar) {
      const V = DATA.vagar, VG = [];
      const lok = (a, b) => PL.lok(a, b);
      for (const v of V.vagar) { const q = []; for (let k = 0; k < v.p.length; k += 2) q.push(lok(v.p[k], v.p[k + 1])); VG.push({ hw: v.b / 2 - (v.gang ? 1.6 : 0), q }); /* gang: promenaden har ingen trottoar, träden får stå 2 m från kanten */ }
      for (let k = 0; k + 1 < (V.vand || []).length; k += 2) { const c = lok(V.vand[k], V.vand[k + 1]); VG.push({ hw: 7, q: [c, [c[0] + 0.01, c[1]]] }); }
      VG.push({ hw: 4.7 / 2, q: [[-2, -8.3], [W + 2, -8.3]] });   // radens körbana (radhus-ute)
      const nat = new Map(), nyck = (i, j) => i * 100003 + j;
      VG.forEach((v, n) => {
        for (let k = 0; k + 1 < v.q.length; k++) {
          const [ax, az] = v.q[k], [bx, bz] = v.q[k + 1], m = v.hw + KR + STAM + 2;
          for (let i = Math.floor((Math.min(ax, bx) - m) / CELL); i <= Math.floor((Math.max(ax, bx) + m) / CELL); i++)
            for (let j = Math.floor((Math.min(az, bz) - m) / CELL); j <= Math.floor((Math.max(az, bz) + m) / CELL); j++) {
              const key = nyck(i, j); let L0 = nat.get(key); if (!L0) nat.set(key, L0 = []); L0.push([n, ax, az, bx, bz]);
            }
        }
      });
      const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, LL = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / LL)); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
      vagAvst = (x, z) => {
        const L0 = nat.get(nyck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!L0) return 1e3;
        const per = new Map();
        for (const [n, ax, az, bx, bz] of L0) { const d = segD(x, z, ax, az, bx, bz) - VG[n].hw, o = per.get(n); if (o === undefined || d < o) per.set(n, d); }
        let C = 1e3;
        for (const d of per.values()) { const hh = Math.max(KR - Math.abs(C - d), 0) / KR; C = Math.min(C, d) - hh * hh * KR * 0.25; }
        return C;
      };
      const YT = (V.ytor || []).map(r => { const q = []; for (let k = 0; k < r.length; k += 2) q.push(lok(r[k], r[k + 1])); return q; });
      ytaAvst = (x, z) => {
        let inne = false, d = 1e3;
        for (const q of YT) for (let k = 0, n = q.length; k < n; k++) {
          const [ax, az] = q[k], [bx, bz] = q[(k + 1) % n];
          if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) inne = !inne;
          d = Math.min(d, segD(x, z, ax, az, bx, bz));
        }
        return inne ? -d : d;
      };
      yield;
    }
    // stammen fri från gator och ytor; annars flyttas den upp till 4 m (närmaste fria punkt), eller strycks (null)
    // båthallarnas inhägnade grusgårdar (radhus-miljo bygger dem: grus framför hallens längsta sida, portarna, 18 m ut
    // och 3 m förbi hörnen, staket runt; 3 m grus runt övriga sidor). Samma härledning som radhus-miljos KB.hallGardar,
    // ur kartans hallblock (längsta kanten, normalen bort från mitten), i meter. Ingen stam på gården, i hallen eller
    // i gruset runt den. Hallens portsida kan flyttas bakåt i radhus-miljo: gården räknas därför 16 m in i hallen också.
    const HALLG = [];
    for (const bl of modell.block || []) {
      if (bl.typ !== 'hall' || !bl.p || bl.p.length < 6) continue;
      const P = []; for (let k = 0; k + 1 < bl.p.length; k += 2) P.push(PL.lok(bl.p[k], bl.p[k + 1]));
      const cx = P.reduce((s2, p) => s2 + p[0], 0) / P.length, cz = P.reduce((s2, p) => s2 + p[1], 0) / P.length;
      let bi = 0, bL = 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length], Lk = Math.hypot(q[0] - p[0], q[1] - p[1]); if (Lk > bL) { bL = Lk; bi = k; } });
      const a = P[bi], b = P[(bi + 1) % P.length], tx = (b[0] - a[0]) / bL, tz = (b[1] - a[1]) / bL; let nx = -tz, nz = tx;
      if ((a[0] + b[0]) / 2 * nx + (a[1] + b[1]) / 2 * nz < cx * nx + cz * nz) { nx = -nx; nz = -nz; }
      HALLG.push({ P, a, tx, tz, nx, nz, L: bL });
    }
    const inPoly = (P, x, z) => { let c = false; for (let k = 0, j = P.length - 1; k < P.length; j = k++) if ((P[k][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[k][0]) * (z - P[k][1]) / (P[j][1] - P[k][1]) + P[k][0]) c = !c; return c; };
    const polyAvst = (P, x, z) => { let m = 1e9; for (let k = 0, j = P.length - 1; k < P.length; j = k++) { const [ax, az] = P[j], [bx, bz] = P[k], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return m; };
    const iGard = (x, z, m = 1.5) => HALLG.some(g => {
      const o = (x - g.a[0]) * g.tx + (z - g.a[1]) * g.tz, d = (x - g.a[0]) * g.nx + (z - g.a[1]) * g.nz;
      if (o > -3 - m && o < g.L + 3 + m && d > -16 && d < 18 + m) return true;   // gården framför portarna
      return inPoly(g.P, x, z) || polyAvst(g.P, x, z) < 3 + m;                   // hallen och gruset runt den
    });
    STAT.hallGardar = HALLG.map(g => [g.a[0] + g.tx * g.L / 2 + g.nx * 9, g.a[1] + g.tz * g.L / 2 + g.nz * 9, g.nx, g.nz].map(v => +v.toFixed(1)));
    const stamOk = (x, z) => vagAvst(x, z) >= STAM && ytaAvst(x, z) >= 1.5 && !iGard(x, z);
    const flyttStam = (x, z) => {
      if (stamOk(x, z)) return [x, z];
      for (const dd of [1, 2, 3, 4]) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, px = x + Math.cos(a) * dd, pz = z + Math.sin(a) * dd; if (stamOk(px, pz)) return [px, pz]; }
      return null;
    };
    STAT.vag = { stammar: 0, flyttade: 0, strukna: 0, tak: 0 };
    const strand = (x, z) => { for (const rr of [3, 6, 10, 16, 25]) for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; if (vatten(x + Math.cos(a) * rr, z + Math.sin(a) * rr)) return rr; } return 40; };
    yield; STAT.etikett = 'plan-2';
    // husen och kvarteren: avståndet till närmaste vägg (rutnät om 20 m)
    const BORT = [], HUS = (modell.hus || []).filter(h => !(h[9] && h[9].bort && BORT.push(PL.lok(h[0], h[1])))).map(hu => { const [cx, cy, l0, b0, v0] = hu, [x, z] = PL.lok(cx, cy), rot = -(v0 || 0) * Math.PI / 180 - PL.vrid; return { x, z, c: Math.cos(rot), s: Math.sin(rot), l: l0 * PL.m / 2, b: b0 * PL.m / 2, yta: l0 * b0 * PL.m * PL.m }; });
    const KVART = (modell.block || []).filter(b => (b.typ || 'kvarter') !== 'mark').map(b => { const P = []; for (let k = 0; k + 1 < b.p.length; k += 2) P.push(PL.lok(b.p[k], b.p[k + 1])); const X = P.map(p => p[0]), Z = P.map(p => p[1]); return { P, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; });
    const HN = new Map(); HUS.forEach(H => { const m = Math.hypot(H.l, H.b) + 14; for (let i = Math.floor((H.x - m) / 20); i <= Math.floor((H.x + m) / 20); i++) for (let j = Math.floor((H.z - m) / 20); j <= Math.floor((H.z + m) / 20); j++) { const k = i * 100003 + j; if (!HN.has(k)) HN.set(k, []); HN.get(k).push(H); } });
    const husRak = (H, px, pz) => { const dx = px - H.x, dz = pz - H.z, u = H.c * dx - H.s * dz, v = H.s * dx + H.c * dz; return Math.hypot(Math.max(Math.abs(u) - H.l, 0), Math.max(Math.abs(v) - H.b, 0)); };
    const husAvst = (px, pz) => {
      let m = 14; for (const H of HN.get(Math.floor(px / 20) * 100003 + Math.floor(pz / 20)) || []) m = Math.min(m, husRak(H, px, pz));
      for (const b of KVART) if (px > b.x0 - 14 && px < b.x1 + 14 && pz > b.z0 - 14 && pz < b.z1 + 14) { if (inPoly(b.P, px, pz)) return 0; m = Math.min(m, polyAvst(b.P, px, pz)); }
      const ux = Math.max(-px, px - W, 0), uz = Math.max(-0.2 - pz, pz - D - 3, 0); return Math.min(m, Math.hypot(ux, uz));   // och raden själv
    };
    Object.assign(PLANEN, { husAvst, vatten, vagAvst, ytaAvst, iGard });
    // bilar och småsaker på tomterna som annars hamnar i en buske eller häck (radhus-miljos platser: x, z, radie)
    const SAK = [[41.6, -35.5, 1.8], [-51.3,-76.7,1.3],[-21.4,-81.0,1.3],[101.8,-82.0,1.3],[185.1,202.3,1.3],[105,-25.9,1.8],[105.0,-24.2,1.8],[105.1,-22.6,1.8],[75.7,-48.3,1.8],[74.5,-50.6,1.8],[54.5,-49.6,1.8],[54.6,-48.0,1.8],[27.6,-45.8,1.8],[-12.6,-35.8,1.8],[-13.0,-34.2,1.8],[-9.1,-66.3,1.8],[-27.5,-30,1.8], [36.8, -52.4, 1.4], [-6.7, -59.1, 1.8], [-83.5,-33.0,1.3],[-24.4,-26.4,2.8],[69.2,-84.0,1.3],[86.5,-76.5,1.3],[111.5,-50.8,1.3],[123.6,-25.2,1.3],[130.2,-49.7,1.3],[140.3,-22.4,1.3],[191.9,-162.3,1.3],[248.7,227.9,1.3]], friSak = (x, z) => SAK.every(s => Math.hypot(s[0] - x, s[1] - z) > s[2] + 0.5) && MILJO.bilar.every(b => Math.hypot(b[0] - x, b[1] - z) > 3.4);
    const lyktAvst = (x, z) => { let m = 99; for (const l of MILJO.lyktor) m = Math.min(m, Math.hypot(l[0] - x, l[1] - z)); return m; };
    const friVag = (x, z, m = PLANTA) => friSak(x, z) && vagAvst(x, z) >= m && ytaAvst(x, z) >= 0.8 && !iGard(x, z, 0.5);
    yield; STAT.etikett = 'plan-3';
    // kartans urval som karta3d.js (innanför plattans runda kant)
    const RADIE = 0.085, S = 1.78 / modell.b, rad = RADIE / S;
    const inom = (px, py, marg) => { const hx = modell.b / 2 - rad, hy = modell.h / 2 - rad, qx = Math.abs(px - modell.b / 2) - hx, qy = Math.abs(py - modell.h / 2) - hy; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad < -marg; };
    const T = modell.trad, N = T.length, TX = new Float32Array(N), TZ = new Float32Array(N), TN = new Map();
    for (let i = 0; i < N; i++) { const [x, z] = PL.lok(T[i][0], T[i][1]); TX[i] = x; TZ[i] = z; const k = Math.floor(x / 14) * 100003 + Math.floor(z / 14); TN.set(k, (TN.get(k) || 0) + 1); }
    yield; STAT.etikett = 'plan-4';
    // platser som redan är tagna
    const TAG = new Map(), tag = t => { const k = Math.floor(t.x / 8) * 100003 + Math.floor(t.z / 8); if (!TAG.has(k)) TAG.set(k, []); TAG.get(k).push(t); return t; };
    const ledig = (x, z, m) => { const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of TAG.get((i + a) * 100003 + j + b) || []) if (Math.hypot(t.x - x, t.z - z) < m) return false; return true; };
    // ett träd som får plats: kronan når inte in över taken; annars mindre, eller ett litet träd, eller inget
    const plats = (art, x, z, H, o) => {
      const M = MODELL[art], R0 = H * M.RV / M.H;   // (RV: kronans verkliga radie, med de yttersta löven)
      if (lyktAvst(x, z) < R0 + 0.65) {   // en lykta i kronan: flytta trädet upp till 4 m, annars blir det mindre
        let ny = null; for (const dd of [1.5, 2.5, 4]) for (let k = 0; k < 12 && !ny; k++) { const a = k / 12 * 6.283, px = x + Math.cos(a) * dd, pz = z + Math.sin(a) * dd; if (stamOk(px, pz) && lyktAvst(px, pz) >= R0 + 0.65 && husAvst(px, pz) >= Math.min(husAvst(x, z), R0 + 1) && !vatten(px, pz) && strand(px, pz) > 3 && !iUte(px, pz) && !framfor(px, pz) && ledig(px, pz, 3)) ny = [px, pz]; }
        if (ny) { [x, z] = ny; STAT.vag.lykta = (STAT.vag.lykta || 0) + 1; }
      }
      const max = Math.min(husAvst(x, z) - 0.7, lyktAvst(x, z) - 0.65) / M.RV * M.R; let R = H * M.R / M.H;
      let max2 = 0; if (R > max) { STAT.vag.tak++; H *= max / R; R = max; if (H < M.H * 0.62) { const L = MODELL.litet; max2 = max / M.R * M.RV / L.RV * L.R; if (max2 < 1.25) return null; art = 'litet'; H = klamp(max2 * L.H / L.R, 2.9, 5.2); R = H * MODELL.litet.R / MODELL.litet.H; } }
      if (iBlicken(x, z, MARK_Y, H, R)) return null;
      return tag(lagg(art, x, z, H, o));
    };

    // ---- 1. raden: gavlarnas gräsmattor, promenadens kant och kajhörnen (handplacerat) ----
    const r = slump(2026), strykna = [];
    // [trädslag, m från gaveln, z, höjd]
    const GAVEL = { o: [['lind', 7.2, -1.3, 6.2], ['lonn', 16.2, 0.4, 8.6], ['litet', 21.4, -2.4, 4.8], ['bjork', 24.5, 4.4, 9.6], ['lind', 29, -2, 8.6]], v: [['lonn', 7.6, -1.4, 6.6], ['lonn', 17, 0.6, 8.8], ['litet', 12.6, 0.8, 4.4], ['lind', 25.5, 5.4, 8.8], ['bjork', 22.6, -1.8, 9.8]] };
    for (const sida of ['o', 'v']) for (const [art, dx, z, H] of GAVEL[sida]) { const x = sida === 'o' ? W + dx : -dx; if (markH(x, z) === null || !friVag(x, z, TROTT + 0.7) || husAvst(x, z) < H * MODELL[art].R / MODELL[art].H * 0.9 || lyktAvst(x, z) < H * MODELL[art].RV / MODELL[art].H + 0.6) { strykna.push(art + ' ' + x.toFixed(1) + ',' + z); continue; } tag(lagg(art, x, z, H, { kalla: 'raden' })); }
    // grupper av buskar med perenner framför: [sida, m från gaveln, z, riktning framåt, buskar [höjd, färg], perenner]
    const B = (h, f) => [h, f];
    const GRUPPER = [
      ['o', 5.6, 13.0, [0.3, -1], [B(1.15, VIT), B(1.5, ROSA), B(1.0, VIT)], [T_SALVIA, T_GRAS, T_SALVIA]], ['o', 14.6, 12.0, [-0.2, -1], [B(1.3, LILA), B(1.7, AV), B(1.1, LILA), B(1.35, VIT)], [T_PLYM, T_KRAGE, T_PRYD, T_SALVIA]],
      ['o', 13.6, 4.2, [-1, 0.5], [B(1.5, VIT), B(1.9, AV), B(1.6, LJUSROSA), B(1.2, VIT), B(1.7, AV)], [T_KRAGE, T_SALVIA, T_PLYM, T_KRAGE]], ['o', 4.6, -2.2, [0.6, 1], [B(1.2, ROSA), B(1.5, AV), B(1.0, VIT)], [T_SALVIA, T_KRAGE]],
      ['o', 23.6, 11.4, [-1, -0.4], [B(1.5, AV), B(1.2, VIT), B(1.6, ROSA), B(1.1, AV)], [T_SALVIA, T_GRAS, T_KRAGE]], ['o', 26.5, 2.5, [-1, 0.3], [B(1.9, AV), B(1.6, VIT), B(2.0, AV), B(1.5, LILA)], [T_GRAS, T_KRAGE, T_PLYM]],
      ['v', 5.4, 13.0, [-0.3, -1], [B(1.1, ROSA), B(1.5, VIT), B(1.2, AV)], [T_SALVIA, T_PLYM, T_GRAS]], ['v', 14.2, 11.8, [0.2, -1], [B(1.4, VIT), B(1.7, AV), B(1.2, LILA), B(1.0, VIT)], [T_KRAGE, T_GRAS, T_SALVIA, T_PLYM]],
      ['v', 14.2, 3.6, [1, 0.6], [B(1.6, LILA), B(1.9, AV), B(1.5, VIT), B(1.8, AV), B(1.2, ROSA)], [T_SALVIA, T_KRAGE, T_PRYD, T_SALVIA]], ['v', 4.4, -2.0, [-0.6, 1], [B(1.3, VIT), B(1.6, AV), B(1.1, LJUSROSA)], [T_PLYM, T_SALVIA]],
      ['v', 22.6, 11.0, [1, -0.4], [B(1.6, AV), B(1.3, ROSA), B(1.5, VIT), B(1.1, AV)], [T_PRYD, T_KRAGE, T_GRAS]], ['v', 26.0, 1.5, [1, 0.3], [B(1.8, VIT), B(2.0, AV), B(1.6, LILA), B(1.9, AV)], [T_PLYM, T_GRAS, T_KRAGE]],
    ];
    const HOJT = { [T_GRAS]: 0.62, [T_PRYD]: 1.25, [T_SALVIA]: 0.72, [T_KRAGE]: 0.62, [T_PLYM]: 0.85 };
    const fram = (x, z) => { const h = markH(x, z); return h !== null && h > -0.82 && friVag(x, z) && husAvst(x, z) > 1.6; };
    for (const [sida, dx, gz, [fx, fz], BU, PE] of GRUPPER) {
      const gx = sida === 'o' ? W + dx : -dx, fl = Math.hypot(fx, fz), ux = fx / fl, uz = fz / fl, tx = -uz, tz = ux;
      BU.forEach(([h, f], i) => { const u = (i - (BU.length - 1) / 2) * 1.35 + (r() - 0.5) * 0.4, v = -(i % 2) * 0.95 - r() * 0.3, x = gx + tx * u + ux * v, z = gz + tz * u + uz * v; if (fram(x, z) && ledig(x, z, 0.85)) tag(lagg('buske', x, z, h, { blom: f, kalla: 'raden' })); });
      const n = BU.length * 4 + 4;
      for (let i = 0; i < n; i++) { const u = ((i + r()) / n - 0.5) * (BU.length * 1.5 + 1.2), v = 0.75 + r() * 0.85 - Math.abs(u) * 0.12, x = gx + tx * u + ux * v, z = gz + tz * u + uz * v, typ = PE[Math.min(PE.length - 1, Math.floor((i + r() * 0.8) / n * PE.length))]; if (fram(x, z) && ledig(x, z, 0.45)) tuva(typ, x, z, HOJT[typ] * (0.85 + r() * 0.3)); }
    }
    // rabatten längs promenaden: drivor av gräs och perenner i mjuka bågar, med öppningar mot vattnet
    for (const sg of [1, -1]) for (let s = 3.6; s < 21; s += 0.4) {
      const o = brus(s + (sg > 0 ? 0 : 50), 3, 3.4, 9); if (o < 0.42) continue;
      const x = sg > 0 ? W + s : -s, b = 0.5 + 1.0 * mjuk(0.42, 0.75, o), typ = [T_SALVIA, T_GRAS, T_PLYM, T_KRAGE, T_SALVIA, T_PRYD][Math.floor(brus(s, 7 + sg, 2.6, 13) * 5.99)];
      for (let z = 14.55; z > 14.55 - b; z -= 0.5) { const px = x + (r() - 0.5) * 0.3, pz = z + (r() - 0.5) * 0.25; if (fram(px, pz) && ledig(px, pz, 0.6)) tuva(typ, px, pz, HOJT[typ] * (0.8 + r() * 0.3) * (typ === T_PRYD ? 0.8 : 1)); }
    }
    yield; STAT.etikett = 'plan-5';
    // kajhörnen och stranden intill: stenar i vattenbrynet, strandgräs ovanför, blommor mot gräsmattan (ur markens höjd)
    if (MK) for (let j = 1; j < MK.NZ - 1; j++) for (let i = 1; i < MK.NX - 1; i++) {
      if (!(i % 40)) yield;
      const gx = MK.X0 + i, gz = MK.Z0 + j; if (gz < 4 || (gx > -23 && gx < W + 19.5 && gz > 12)) continue;
      const h = markH(gx, gz); if (h === null || h > -0.2 || h < -1.05 || strand(gx, gz) > 6 || husAvst(gx, gz) < 1.5) continue;
      const lu = Math.max(...[[1, 0], [0, 1], [-1, 0]].map(([a, b]) => Math.abs((markH(gx + a, gz + b) ?? h) - h))), kl = brus(gx, gz, 4.2, 21), q = k => h2(gx, gz, 60 + k);
      const nh = Math.abs(gx - (W + 21)) < 14 || Math.abs(gx + 28) < 14;   // kajhörnen: tätare
      if (h < -0.5 && q(0) < (nh ? 0.85 : 0.25) * (0.5 + kl)) { const s = 0.22 + Math.pow(q(1), 2.4) * 0.68; sten(gx + q(2) * 0.8 - 0.4, gz + q(3) * 0.8 - 0.4, s); if (nh && q(7) < 0.7) sten(gx + q(8) - 0.5, gz + q(9) - 0.5, 0.14 + q(4) * 0.2); if (q(4) < 0.6) sten(gx + q(5) - 0.5 + s * 0.7, gz + q(6) - 0.5, s * 0.45); }
      if (h > -0.86 && h < -0.24 && lu > 0.015 && kl > 0.3) for (let k = 0; k < (nh ? 4 : 2); k++) {
        const x = gx + q(10 + k) - 0.5, z = gz + q(20 + k) - 0.5, hh = markH(x, z); if (hh === null || hh < -0.7 || !friVag(x, z) || husAvst(x, z) < 1 || vatten(x, z) && hh < -0.6 || q(30 + k) > 0.35 + kl) continue;
        const bl = brus(x, z, 3, 33), typ = hh > -0.5 && bl > 0.66 ? T_PLYM : hh > -0.6 && bl < 0.3 ? T_KRAGE : bl > 0.58 && hh > -0.55 ? T_SALVIA : T_GRAS;
        tuva(typ, x, z, typ === T_GRAS ? 0.5 + q(40 + k) * 0.5 : HOJT[typ] * 0.8);
      }
    }
    STAT.raden = { stenar: PLANEN.sten.length, tuvor: PLANEN.tuv.length, strykna };
    yield; STAT.etikett = 'plan-6';

    // ---- 2. trädrader längs gatorna: jämna avstånd på ena sidan ----
    let tt = performance.now(), nGata = 0;
    for (const [vi, v] of (DATA.vagar ? DATA.vagar.vagar : []).entries()) {
      const P = []; for (let k = 0; k < v.p.length; k += 2) P.push(PL.lok(v.p[k], v.p[k + 1]));
      const art = h2(vi, 5) < 0.55 ? 'lonn' : 'lind', H = 6.6 + h2(vi, 6) * 1.2, sida = h2(vi, 7) < 0.5 ? 1 : -1, off = v.b / 2 + (v.gang ? 2.4 : TROTT + 1.35); let gick = 6;
      for (let k = 0; k + 1 < P.length; k++) {
        const [ax, az] = P[k], [bx, bz] = P[k + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue;
        for (; gick <= l; gick += 11.5) {
          const t = gick / l, nx = -(bz - az) / l * sida, nz = (bx - ax) / l * sida, x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off;
          if (avst(x, z) > 330 || iUte(x, z) || framfor(x, z) || !friVag(x, z, TROTT + 0.9) || vatten(x, z) || strand(x, z) <= 6 || !ledig(x, z, 7) || husAvst(x, z) < 2.6) continue;
          if (plats(art, x, z, H, { kalla: 'gata' })) nGata++;
        }
        gick -= l;
        if (performance.now() - tt > 5) { yield; tt = performance.now(); }
      }
    }

    // ---- 3. kartans träd: skogen tät, trädgårdarna luftiga ----
    for (let i = 0; i < N; i++) {
      if (performance.now() - tt > 5) { yield; tt = performance.now(); }
      const [px, py, r0] = T[i]; if (!inom(px, py, r0 * 0.8 + 2)) continue;
      let x = TX[i], z = TZ[i]; if (iUte(x, z) || framfor(x, z)) continue;
      if (!stamOk(x, z)) { STAT.vag.stammar++; const ny = flyttStam(x, z); if (!ny) { STAT.vag.strukna++; continue; } STAT.vag.flyttade++; [x, z] = ny; if (iUte(x, z) || framfor(x, z)) continue; }
      if (vatten(x, z)) continue;
      const d = avst(x, z), sd = strand(x, z); if (sd <= 3) continue;
      const ki = Math.floor(x / 14), kj = Math.floor(z / 14); let tat = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) tat += TN.get((ki + a) * 100003 + kj + b) || 0;   // träd inom ~20 m
      const ha = husAvst(x, z), skog = tat >= 20 && ha > 6, h = k => h2(i, k);
      // trädgårdar och stränder: luftigare, i klungor
      if (!skog) { let p = 0.62 + 0.5 * mjuk(0.3, 0.7, brus(x, z, 26, 11)); if (ha < 9) p *= 0.8; if (sd <= 6) p *= 0.35; else if (sd <= 10) p *= 0.6; if (h(31) > p) continue; }
      if (!ledig(x, z, skog ? 1.9 : 3.4)) continue;
      const v = brus(x, z, 42, 5) * 0.6 + h(77) * 0.4; let art, H;
      if (skog) { art = v < 0.34 ? 'gran' : v < 0.46 ? 'tall' : v < 0.6 ? 'bjork' : v < 0.8 ? 'lind' : 'lonn'; H = { gran: 12 + h(41) * 5.5, tall: 12 + h(41) * 4, bjork: 10.5 + h(41) * 3.5, lind: 9.5 + h(41) * 3.5, lonn: 10 + h(41) * 3.5 }[art]; }
      else if (ha < 10 || r0 * PL.m < 2.4) { art = h(43) < 0.42 ? 'litet' : v < 0.45 ? 'lonn' : v < 0.72 ? 'lind' : 'bjork'; H = art === 'litet' ? 3.6 + h(41) * 1.6 : 6 + h(41) * 2.6; }
      else { art = v < 0.3 ? 'bjork' : v < 0.64 ? 'lind' : v < 0.93 ? 'lonn' : d > 110 ? 'tall' : 'lind'; H = 7.5 + h(41) * 4 + (art === 'tall' ? 3 : 0); }
      plats(art, x, z, H);
    }
    STAT.trad = { kartan: N, gata: nGata, valda: PLANEN.trad.length };
    yield; STAT.etikett = 'plan-7';

    // där hus har tagits bort: en liten dunge, ett eller två lövträd med blommande buskar
    for (const [n, [x, z]] of BORT.entries()) {
      if (avst(x, z) > 420 || iUte(x, z) || framfor(x, z)) continue;
      for (let k = 0; k < 6; k++) {
        const a = h2(n, k, 91) * 6.283, d = k ? 2 + h2(n, k, 92) * 4 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!stamOk(px, pz) || !friSak(px, pz) || vatten(px, pz) || strand(px, pz) <= 3) continue;
        if (k < 2) { if (ledig(px, pz, 4.5)) plats(k ? 'litet' : h2(n, 93) < 0.5 ? 'lind' : 'lonn', px, pz, k ? 4.4 : 7.5 + h2(n, 94) * 2, { kalla: 'frigjord' }); } else if (ledig(px, pz, 1.5) && husAvst(px, pz) > 1.6) tag(lagg('buske', px, pz, 1 + h2(n, k, 95) * 0.6, { blom: [VIT, ROSA, AV, LILA][k - 2], kalla: 'frigjord' }));
      }
    }
    STAT.lyktor = [MILJO.kalla, MILJO.lyktor.length, MILJO.bilar.length]; STAT.frigjorda = BORT.length;

    // ---- 4. trädgårdarna: häck i tomtgränsen, blommande buskar vid hörnen, rabatter vid husväggen ----
    const HK = PLANEN.hack, FARGER = [VIT, ROSA, LILA, AV, VIT, KREM, AV, LJUSROSA]; let nh = 0;
    for (const [i, H] of HUS.entries()) {
      if (performance.now() - tt > 5) { yield; tt = performance.now(); }
      const d = avst(H.x, H.z); if (H.yta < 40 || H.yta > 420 || d > 330 || iUte(H.x, H.z, 2) || framfor(H.x, H.z)) continue;
      const P2 = (u, v) => [H.x + H.c * u + H.s * v, H.z - H.s * u + H.c * v], h = k => h2(i, k), ry = Math.atan2(H.s, H.c); nh++;   // (husets längdriktning: (c, −s))
      // häcken: moduler om 2 m längs en långsida och ibland en kortsida, bara där det är fritt
      const hojd = 0.95 + h(17) * 0.35, rad = (u0, v0, u1, v1, ry2) => {
        const n = Math.floor(Math.hypot(u1 - u0, v1 - v0) / 2);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n, [x, z] = P2(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t), ca = Math.cos(ry2), sa = -Math.sin(ry2); let ok = true;
          for (const e of [-1.1, 0, 1.1]) { const px = x + ca * e, pz = z + sa * e; if (!friVag(px, pz, TROTT + 0.5) || husAvst(px, pz) < 1.3 || vatten(px, pz) || strand(px, pz) <= 3 || iUte(px, pz)) ok = false; }
          if (!ok || !ledig(x, z, 1.0) || HK.some(q => Math.abs(q.x - x) < 1.5 && Math.abs(q.z - z) < 1.5)) continue;
          const l = 0.9 + h2(i, k, 3) * 0.14; HK.push({ x, z, y: fotH(x, z) - 0.02, s: 1, sy: hojd, sn: Math.sin(ry2), cs: Math.cos(ry2), k: 1.4, ton: [0.8 * l, 0.95 * l, 0.78 * l], blom: [0, 0, 0], g: 1 });
        }
      };
      if (d < 240 && h(9) < 0.72) { const sd = h(13) < 0.5 ? 1 : -1, v = sd * (H.b + 2.6); rad(-H.l - 1.5, v, H.l + 1.5, v, ry); if (h(14) < 0.5) { const u = (h(15) < 0.5 ? 1 : -1) * (H.l + 2.3); rad(u, v - sd * 1.2, u, v - sd * (H.b * 2 + 2), ry + Math.PI / 2); } }
      // buskar i hörnen och vid väggen
      const hrn = [[H.l + 1.3, H.b + 1.2], [-H.l - 1.3, H.b + 1.1], [H.l + 1.2, -H.b - 1.2], [-H.l - 1.1, -H.b - 1.3], [H.l * 0.45, H.b + 1.25], [-H.l * 0.4, -H.b - 1.25]];
      hrn.forEach(([u, v], k) => { if (h(20 + k) > (d < 160 ? 0.62 : 0.4)) return; const [x, z] = P2(u, v); if (!friVag(x, z, TROTT + 0.8) || vatten(x, z) || strand(x, z) <= 3 || iUte(x, z) || husAvst(x, z) < 0.95 || !ledig(x, z, 1.3) || HK.some(q => Math.hypot(q.x - x, q.z - z) < 1.5)) return; tag(lagg('buske', x, z, 0.95 + h(30 + k) * 0.65, { blom: FARGER[Math.floor(h(40 + k) * 8)], kalla: 'tomt' })); });
      // en rabatt längs väggen
      if (d < 130 && h(50) < 0.75) { const sd = h(51) < 0.5 ? 1 : -1, u0 = (h(52) - 0.5) * H.l, typ = [T_SALVIA, T_KRAGE, T_PLYM, T_GRAS]; for (let k = 0; k < 7; k++) { const [x, z] = P2(u0 + (k - 3) * 0.55, sd * (H.b + 0.75 + h2(i, k, 8) * 0.35)); if (friVag(x, z) && !vatten(x, z) && !iUte(x, z) && husAvst(x, z) > 0.55 && ledig(x, z, 0.8)) tuva(typ[(Math.floor(h(53) * 4) + (k > 3 ? 1 : 0)) % 4], x, z, 0.5 + h2(i, k, 9) * 0.3, { y: fotH(x, z) }); } }
    }
    yield; STAT.etikett = 'plan-8';
    // en buske här och där under träden i dungarna nära raden
    for (const t of PLANEN.trad.slice()) {
      if (performance.now() - tt > 5) { yield; tt = performance.now(); }
      if (t.art === 'buske' || t.kalla !== 'karta' || t.d > 190 || h2(t.i, 21) > 0.2) continue;
      const a = h2(t.i, 22) * 6.283, dd = t.R * (0.7 + h2(t.i, 23) * 0.5), x = t.x + Math.cos(a) * dd, z = t.z + Math.sin(a) * dd;
      if (friVag(x, z, TROTT + 0.8) && !vatten(x, z) && strand(x, z) > 3 && !iUte(x, z) && !framfor(x, z) && husAvst(x, z) > 1.3 && ledig(x, z, 1.2)) tag(lagg('buske', x, z, 0.9 + h2(t.i, 24) * 0.8, { blom: h2(t.i, 25) < 0.4 ? VIT : AV, kalla: 'dunge' }));
    }
    STAT.vaxter = { buskar: PLANEN.trad.filter(t => t.art === 'buske').length, hack: HK.length, tuvor: PLANEN.tuv.length, stenar: PLANEN.sten.length, hus: nh };
    yield; STAT.etikett = 'plan-9';
    PLANEN.trad.sort((a, b) => a.d - b.d);   // närmast raden först (korten ritas då ungefär framifrån och bakåt)
    yield; STAT.etikett = 'plan-10';
  }

  // ======== bygget ========
  const SCEN = () => { if (scen) return scen; let s = grupp; while (s.parent) s = s.parent; return s.isScene ? s : null; };
  const MODELL = {}, BASG = {}, NAT = { full: [], gles: [], sk: [], hb: null }, KLARA = [];
  let VAXER = null, VAXV = -1, VLIST = [], IMPG = null, FAST = [], klarByggt = false;
  function* modellG() {
    STAT.etikett = 'atlas'; ATLAS = yield laddaAtlas();
    STAT.tri = {};
    for (const a of ARTER) {
      STAT.etikett = 'modell-' + a; const A = ART[a].f(1); yield; const B = ART[a].f(GLES[a]); yield;
      { const V = []; for (let i = 0; i < A.D.P.length; i += 3) V.push(Math.hypot(A.D.P[i], A.D.P[i + 2])); V.sort((p, q) => p - q); MODELL[a] = { H: A.H, R: A.R, RV: V[Math.floor(V.length * 0.995)] }; } BASG[a] = { full: basGeo(A.D), gles: basGeo(B.D) }; STAT.tri[a] = [NATRI(BASG[a].full), NATRI(BASG[a].gles)]; yield;
    }
    if (renderer && renderer.initTexture) { STAT.etikett = 'atlas-upp'; renderer.initTexture(ATLAS); yield; }
    STAT.etikett = 'bakning'; yield* bakaG();
  }
  const fast = (namn, modell, L, typ) => {   // nät med fasta platser (häck, tuvor, sten)
    if (!L.length) return null;
    const g = instGeo(basGeo(modell.D), L.length, false); L.forEach((t, k) => { skriv(g, k, t); t.nat = g; t.nk = k; }); g.instanceCount = L.length;
    const o = natet(namn, g, material(typ)); FAST.push(g); KLARA.push(o); STAT.tri[namn] = NATRI(g) * L.length; return o;
  };
  function* natG() {
    const L = PLANEN.trad; if (!L.length) return;
    STAT.etikett = 'nat';
    for (const [i, a] of ARTER.entries()) {
      const n = Math.max(1, L.reduce((s, t) => s + (t.a === i ? 1 : 0), 0)), n1 = Math.min(n, 60), n2 = Math.min(n, 420);
      const f = instGeo(BASG[a].full, n1, true), g = instGeo(BASG[a].gles, n2, true), s = instGeo(BASG[a].gles, n2, true);
      const o1 = natet('vaxt-' + a + '-nara', f, material('full')), o2 = natet('vaxt-' + a + '-glest', g, material('gles')), o3 = natet('vaxt-' + a + '-skugga', s, material('gles'));
      o1.visible = o2.visible = false; NAT.full.push({ o: o1, g: f, max: n1, n: 0, tri: NATRI(f) }); NAT.gles.push({ o: o2, g, max: n2, n: 0, tri: NATRI(g) });
      // skuggnätet ritas bara i skuggkartan: i duken och spegeln är antalet noll
      const S = { o: o3, g: s, max: n2, n: 0 }; NAT.sk.push(S); o3.castShadow = true; o3.customDepthMaterial = djupMat();
      o3.onBeforeRender = () => { s.instanceCount = 0; }; o3.onAfterRender = () => { s.instanceCount = S.n; }; o3.onBeforeShadow = () => { s.instanceCount = S.n; }; o3.onAfterShadow = () => {};
      KLARA.push(o1, o2, o3); yield;
    }
    // korten: alla träd och buskar i ett nät (skuggaren visar dem som är längre bort än de glesa modellerna)
    const pl = new THREE.PlaneGeometry(1, 1), gi = instGeo(pl, L.length, false), iA = new Float32Array(L.length);
    L.forEach((t, k) => { skriv(gi, k, t); t.nk = k; iA[k] = t.art === 'buske' && t.blom[0] < 0 ? NIMP - 1 : t.a; }); gi.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 1)); gi.instanceCount = L.length;
    IMPG = gi; const im = natet('vaxt-kort', gi, impMaterial()); yield;
    const gm = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) gm.setAttribute(k, pl.attributes[k]); gm.setIndex(pl.index); for (const k of ['iP', 'iR', 'iA']) gm.setAttribute(k, gi.attributes[k]); gm.instanceCount = L.length; STOR(gm);
    const mo = natet('vaxt-gras-markskugga', gm, markMaterial()); mo.renderOrder = 1; KLARA.push(im, mo); yield;
    fast('vaxt-hack', hackLada(), PLANEN.hack, 'hack'); yield;
    { const n = Math.min(60, Math.max(1, PLANEN.hack.length)), g = instGeo(basGeo(hackBlad().D), n, true), o = natet('vaxt-hack-blad', g, material('full')); o.visible = false; NAT.hb = { o, g, max: n, n: 0, tri: NATRI(g) }; KLARA.push(o); yield; }
    const tu = fast('vaxt-gras-tuvor', tuvModell(), PLANEN.tuv, 'tuv'); if (tu) tu.receiveShadow = true; yield;
    const st = fast('vaxt-sten', stenModell(), PLANEN.sten, 'sten'); if (st) st.receiveShadow = true; yield;
    // det osynliga nät som visaren skalar när växterna växer fram
    VLIST = [...L, ...PLANEN.hack, ...PLANEN.tuv, ...PLANEN.sten].filter(t => avst(t.x, t.z) < 90);
    const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); STOR(vg);
    const nV = VLIST.length; VAXER = new THREE.InstancedMesh(vg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), nV); VAXER.name = 'vaxt-vaxer'; VAXER.boundingSphere = vg.boundingSphere.clone(); VAXER.boundingBox = vg.boundingBox.clone(); VAXER.frustumCulled = false; VAXER.matrixAutoUpdate = false; VAXER.raycast = () => {};
    const M4 = new THREE.Matrix4(); VLIST.forEach((t, k) => VAXER.setMatrixAt(k, M4.makeTranslation(t.x, t.y, t.z))); VAXER.onBeforeRender = () => { VAXER.count = 0; }; VAXER.onAfterRender = () => { VAXER.count = nV; };
    VAXV = VAXER.instanceMatrix.version; KLARA.push(VAXER);
    klarByggt = true;
  }
  // nya nät: kompileras innan de syns
  function* visa() {
    if (!KLARA.length) return;
    uppdatera(0);
    const ny = new THREE.Group(), syn = KLARA.map(o => o.visible), lista = KLARA.slice(); lista.forEach(o => { ny.add(o); o.visible = true; });
    STAT.etikett = 'kompilera';
    if (renderer && renderer.compileAsync) yield renderer.compileAsync(ny, kamera || new THREE.PerspectiveCamera(), SCEN()).catch(e => console.warn('radhus-vaxt: kompilering', e));
    lista.forEach((o, i) => { o.visible = syn[i]; grupp.add(o); }); KLARA.length = 0; KAMF.fill(NaN);
  }
  const KO = [['modeller', modellG], ['planera', planera], ['nat', natG], ['visa', visa]];
  let framsteg = 0;
  const klar = new Promise(ok => {
    let k = 0, gen = null, namn = '';
    const steg = () => {
      const t0 = performance.now();
      try {
        while (performance.now() - t0 < 6) {
          if (!gen) {
            if (k >= KO.length) { framsteg = 1; STAT.slut = performance.now(); STAT.tid = Math.round(STAT.slut - STAT.start); ok(api); return; }
            [namn, gen] = [KO[k][0], KO[k][1]()]; STAT.steg[namn] = performance.now();
          }
          const b0 = performance.now(), { value, done } = gen.next(), bit = performance.now() - b0;
          STAT.bitar++; if (bit > STAT.maxBit) { STAT.maxBit = Math.round(bit); STAT.maxSteg = namn + '/' + STAT.etikett; } if (bit > 50) { STAT.over50++; STAT.langa.push(namn + '/' + STAT.etikett + ' ' + Math.round(bit)); }
          if (done) { STAT.steg[namn] = Math.round(performance.now() - STAT.steg[namn]); gen = null; k++; framsteg = k / KO.length; continue; }
          if (value && typeof value.then === 'function') {
            value.then(v => { vanta(v); }, e => { console.warn('radhus-vaxt', namn, e); gen = null; k++; vanta(); });
            return;
          }
        }
      } catch (e) { console.warn('radhus-vaxt', namn, e); gen = null; k++; }
      vanta();
    };
    // ett löfte som gav ett värde lämnas tillbaka till generatorn (yield phFil(...) ger filen)
    let svar;
    const vanta = (v) => { svar = v; const f = () => { if (gen && svar !== undefined) { const s = svar; svar = undefined; try { const { value, done } = gen.next(s); if (done) { STAT.steg[namn] = Math.round(performance.now() - STAT.steg[namn]); gen = null; k++; framsteg = k / KO.length; } else if (value && typeof value.then === 'function') { value.then(vv => vanta(vv), e => { console.warn('radhus-vaxt', namn, e); gen = null; k++; vanta(); }); return; } } catch (e) { console.warn('radhus-vaxt', namn, e); gen = null; k++; } } steg(); };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(f, { timeout: 150 }); else setTimeout(f, 16); };
    // första biten först när huset hunnit visas (två bildrutor)
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(() => vanta())); else vanta();
  });

  // ======== per bildruta: vilka träd som ritas som modeller ========
  let solLjus = null, solN = 0, skala = 1;
  const KAMF = new Float64Array(19).fill(NaN), SOLF = new Float64Array(8).fill(NaN), PV = new THREE.Matrix4(), RV = new THREE.Vector3(), UV = new THREE.Vector3(), SV = new THREE.Vector3();
  function vaxer() {   // visarens skala (växterna växer fram) → våra nät
    if (!VAXER || VAXER.instanceMatrix.version === VAXV) return false;
    VAXV = VAXER.instanceMatrix.version; const a = VAXER.instanceMatrix.array;
    for (let i = 0; i < VLIST.length; i++) { const t = VLIST[i], g = a[i * 16]; if (g === t.g) continue; t.g = g; (t.nat || IMPG).attributes.iP.array[t.nk * 4 + 3] = t.s * g; }
    IMPG.attributes.iP.needsUpdate = true; for (const g of FAST) g.attributes.iP.needsUpdate = true; return true;
  }
  function listor(kam) {
    const L = PLANEN.trad, e = PV.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse).elements, w = kam.matrixWorld.elements, cx = w[12], cy = w[13], cz = w[14];
    const zoom = 2.605 / Math.max(kam.projectionMatrix.elements[5], 0.2); U.uZoom.value = zoom;   // 42° = 1
    // vänster och höger plan (lika för spegelkameran under vattnet); upp och ned klipps inte
    let ax = e[3] + e[0], ay = e[7] + e[4], az = e[11] + e[8], aw = e[15] + e[12], bx = e[3] - e[0], by = e[7] - e[4], bz = e[11] - e[8], bw = e[15] - e[12];
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz); ax /= la; ay /= la; az /= la; aw /= la; bx /= lb; by /= lb; bz /= lb; bw /= lb;
    const l = U.uLod.value; l.set(34 * skala, 7 * skala, 108 * skala, 14 * skala);
    const g1 = (l.x + l.y) ** 2, g2 = (l.z + l.w) ** 2, g0 = l.x * l.x, HB = NAT.hb, alla = [...NAT.full, ...NAT.gles, HB]; for (const n of alla) n.n = 0;
    const synlig = (t, yy, m) => api.tvinga || (ax * t.x + ay * yy + az * t.z + aw > -m && bx * t.x + by * yy + bz * t.z + bw > -m);
    for (let i = 0; i < L.length; i++) {
      const t = L[i], dx = t.x - cx, dy = t.y - cy, dz = t.z - cz, q = t.k * zoom, d2 = (dx * dx + dy * dy + dz * dz) * q * q; if (d2 > g2) continue;
      if (!synlig(t, t.y + t.H * 0.5, t.R + t.H * 0.5 + 1.5)) continue;
      if (d2 < g1) { const n = NAT.full[t.a]; if (n.n < n.max) skriv(n.g, n.n++, t); }
      if (d2 > g0) { const n = NAT.gles[t.a]; if (n.n < n.max) skriv(n.g, n.n++, t); }
    }
    for (const t of PLANEN.hack) { const dx = t.x - cx, dy = t.y - cy, dz = t.z - cz, q = t.k * zoom; if ((dx * dx + dy * dy + dz * dz) * q * q > g1 || HB.n >= HB.max || !synlig(t, t.y + 0.5, 3)) continue; skriv(HB.g, HB.n++, t); }
    let tri = 0, anrop = 0; for (const n of alla) { n.o.visible = n.n > 0; if (n.n) { skicka(n.g, n.n); tri += n.n * n.tri; anrop++; } else n.g.instanceCount = 0; }
    STAT.lod = { tri, anrop, skala };
  }
  function skuggor(S) {
    const tp = S.target.position; SV.copy(S.position).sub(tp); if (SV.lengthSq() < 1e-6) return; SV.normalize();
    RV.set(0, 1, 0).cross(SV); if (RV.lengthSq() < 1e-6) RV.set(1, 0, 0); RV.normalize(); UV.copy(SV).cross(RV).normalize();
    const h = S.shadow.camera.right, r0 = RV.dot(tp), u0 = UV.dot(tp); U.uSolR.value.copy(SV); U.uSkR.value.set(RV.x, RV.y, RV.z, r0); U.uSkU.value.set(UV.x, UV.y, UV.z, u0); U.uSkH.value = h; U.uMark.value = 0.46 * klamp(S.intensity / 2.2, 0, 1) * (1 - U.uNatt.value * 0.6);
    for (const n of NAT.sk) n.n = 0;
    for (const t of PLANEN.trad) { const y = t.y + t.H * 0.5, m = h + t.R + t.H * 0.5; if (Math.abs(RV.x * t.x + RV.y * y + RV.z * t.z - r0) > m || Math.abs(UV.x * t.x + UV.y * y + UV.z * t.z - u0) > m) continue; const n = NAT.sk[t.a]; if (n.n < n.max) skriv(n.g, n.n++, t); }
    for (const n of NAT.sk) skicka(n.g, n.n);
  }
  function uppdatera(t) {
    U.uTid.value = t; if (!klarByggt) return;
    if ((solN++ & 31) === 0) { const s = SCEN(); if (s && (!solLjus || !solLjus.parent)) { solLjus = null; s.traverse(o => { if (!solLjus && o.isDirectionalLight && o.castShadow) solLjus = o; }); } }
    const vx = vaxer();
    if (kamera) {
      kamera.updateMatrixWorld(); const a = kamera.matrixWorld.elements, b = kamera.projectionMatrix.elements; let ny = vx || api.tvinga || KAMF[18] !== skala || !(Math.abs(b[0] - KAMF[16]) < 1e-3) || !(Math.abs(b[8] - KAMF[17]) < 1e-3);
      for (let i = 0; i < 16 && !ny; i++) if (!(Math.abs(a[i] - KAMF[i]) < (i < 12 ? 2e-3 : 0.08))) ny = true;
      if (ny) { for (let i = 0; i < 16; i++) KAMF[i] = a[i]; KAMF[16] = b[0]; KAMF[17] = b[8]; KAMF[18] = skala; listor(kamera); }
      // för många trianglar: gränserna dras in mjukt; gott om plats: ut igen
      const tri = STAT.lod.tri || 0; if (tri > BUDGET && skala > 0.45) skala = Math.max(0.45, skala * (tri > BUDGET * 1.5 ? 0.95 : 0.985)); else if (tri < BUDGET * 0.8 && skala < 1) skala = Math.min(1, skala * 1.006);
    }
    if (solLjus) {
      const p = solLjus.position, q = solLjus.target.position, F = [p.x, p.y, p.z, q.x, q.z, solLjus.shadow.camera.right, solLjus.intensity, U.uNatt.value]; let ny = vx;
      for (let i = 0; i < 8 && !ny; i++) if (!(Math.abs(F[i] - SOLF[i]) < 1e-4)) ny = true;
      if (ny) { SOLF.set(F); skuggor(solLjus); }
    }
  }
  function natt(sken) { U.uNatt.value = klamp(+sken || 0, 0, 1); }
  const api = {
    grupp, uppdatera, natt, klar: null, kredit: KREDIT_VAXT, tvinga: false,
    get framsteg() { return framsteg; },
    stat: STAT, plan: PLANEN, atlas: () => ATLAS, kortbild: () => RT, modeller: () => BASG,   // (granskning)
    vagAvst: (x, z) => (PLANEN.vagAvst ? PLANEN.vagAvst(x, z) : null), ytaAvst: (x, z) => (PLANEN.ytaAvst ? PLANEN.ytaAvst(x, z) : null),
  };
  api.klar = klar;
  return api;
}
