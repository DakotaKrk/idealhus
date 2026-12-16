/* Arbetaren för den bakade omgivningen (radhus-bakat.js): hämtar bakat/omgivning.json och dess .bin.gz-filer
   parallellt, packar upp (DecompressionStream), avkodar geometrin (meshopt) och kontrollerar att källorna inte
   ändrats sedan bakningen (hash på modulernas text). Allt tungt görs här, utanför huvudtråden; bitarna skickas
   över som egna ArrayBuffer (överförda, inga kopior). */
import { MeshoptDecoder } from './lib/addons/libs/meshopt_decoder.module.js';

const fnv = (buf) => { let h = 0x811c9dc5; for (let i = 0; i < buf.length; i++) { h ^= buf[i]; h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const gunzip = async (svar) => new Uint8Array(await new Response(svar.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const STL = { Float32Array: 4, Uint32Array: 4, Int32Array: 4, Uint16Array: 2, Int16Array: 2, Uint8Array: 1, Int8Array: 1 };

self.onmessage = async (e) => {
  const { bas, rot } = e.data, t0 = performance.now(), tider = {};
  try {
    const jsonP = fetch(bas + 'omgivning.json.gz', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('ingen bakning'); return gunzip(r); }).then((u) => JSON.parse(new TextDecoder().decode(u)));
    const json = await jsonP; tider.json = performance.now() - t0;
    // källorna: samma text som vid bakningen?
    const kontroll = Promise.all(Object.entries(json.kalla || {}).map(async ([fil, h]) => {
      const text = await (await fetch(rot + fil, { cache: 'no-cache' })).text();
      const h2 = fnv(new TextEncoder().encode(text.replace(/\r\n/g, '\n')));
      return h2 === h ? null : fil;
    }));
    const filer = json.filer.map((f) => fetch(bas + f.namn).then((r) => { if (!r.ok) throw new Error(f.namn); return gunzip(r); }));
    const andrade = (await kontroll).filter(Boolean); tider.kontroll = performance.now() - t0;
    if (andrade.length) { self.postMessage({ inaktuell: andrade }); return; }
    const data = await Promise.all(filer); tider.filer = performance.now() - t0;
    await MeshoptDecoder.ready;
    // varje bit i sin egen buffert (typen och längden står i json: geometrins attribut, index, instanser …)
    const typ = new Map();
    const not = (d) => { if (d && typeof d === 'object' && 'b' in d && 'typ' in d && 'n' in d) typ.set(d.b, d); };
    for (const g of json.geo) { for (const k in g.a) not(g.a[k].d); not(g.i); }
    for (const o of json.obj) { not(o.im); not(o.ic); }
    for (const s of Object.values(json.spar || {})) not(s.data);
    const ut = new Array(json.plats.length), overfor = [];
    json.plats.forEach((p, i) => {
      const kalla = data[p.f].subarray(p.o, p.o + p.l);
      let buf;
      if (p.kod === 'mv') { const u = new Uint8Array(p.n * p.st); MeshoptDecoder.decodeVertexBuffer(u, p.n, p.st, kalla); buf = u.buffer; }
      else if (p.kod === 'mi' || p.kod === 'ms') { const u = new Uint8Array(p.n * p.st); (p.kod === 'mi' ? MeshoptDecoder.decodeIndexBuffer : MeshoptDecoder.decodeIndexSequence)(u, p.n, p.st, kalla); buf = u.buffer; }
      else buf = kalla.slice().buffer;
      ut[i] = buf; overfor.push(buf);
    });
    tider.avkodat = performance.now() - t0;
    self.postMessage({ json, bitar: ut, tider }, overfor);
  } catch (fel) { self.postMessage({ fel: String(fel && fel.message || fel) }); }
};
