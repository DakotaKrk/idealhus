// guide3d.js – den gemensamma guiden i 3D-vyerna (Bygg online, sammanfattningens 3D, offerten).
// Visar hur man styr vyn efter vad man har för skärm: pekskärm (dra, nyp med två fingrar, tryck)
// eller mus/styrplatta (håll in och dra, scrolla, dubbelklicka). Stegen byter av varandra i en pill uppe i
// mitten, ett varv (cirka 7–8 s), sedan tonar den bort. Den går att stänga med krysset och
// försvinner så fort man rör modellen. En tunn linje i underkanten visar hur länge den står kvar.
// Med "minska rörelse" står ikonerna still, stegen byts ändå.
//
//   const g = visaGuide3d(ram, { steg: guideSteg('vy'), tema: 'ljus' | 'mork', duk });
//   g.stang();   // tonar bort (också när man drar, scrollar eller trycker på duken)
//
// CSS:en läggs in en gång (ingen egen fil att ladda), klasserna börjar med g3d.

export const PEK = matchMedia('(pointer: coarse)').matches || (matchMedia('(hover: none)').matches && navigator.maxTouchPoints > 0);

const IKON = {
  dra: '<svg viewBox="0 0 24 24" aria-hidden="true"><g class="g3d__hand"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10l3.6.6a2 2 0 0 1 1.7 2.3l-.7 4.1A3 3 0 0 1 13.6 19.5H11a3 3 0 0 1-2.4-1.2L6 14.8a1.4 1.4 0 0 1 2-2z"/></g><path class="g3d__spar" d="M3 4.5h4M17 4.5h4M4.5 3 3 4.5 4.5 6M19.5 3 21 4.5 19.5 6"/></svg>',
  nyp: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="g3d__f1" cx="9" cy="15" r="2.2"/><circle class="g3d__f2" cx="15" cy="9" r="2.2"/><path class="g3d__spar" d="M4.5 19.5 7 17M19.5 4.5 17 7M4.5 16.5v3h3M19.5 7.5v-3h-3"/></svg>',
  mus: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="5"/><path class="g3d__hjul" d="M12 7v3"/></svg>',
  tryck: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="g3d__ring" cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6"/></svg>',
  dorr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M4 21h16"/><circle class="g3d__ring" cx="14.5" cy="12.5" r="2.6"/><circle cx="14.5" cy="12.5" r="0.9"/></svg>',
};

// stegen per vy: 'vy' (offerten, sammanfattningen: dubbelklick börjar om), 'ritare' (dörren går att öppna)
export function guideSteg(typ = 'vy') {
  const sista = typ === 'ritare'
    ? ['dorr', PEK ? 'Tryck på dörren för att gå in' : 'Klicka på dörren för att gå in']
    : ['tryck', PEK ? 'Tryck två gånger för att börja om' : 'Dubbelklicka för att börja om'];
  return PEK
    ? [['dra', 'Dra i sidled för att vrida'], ['nyp', 'Nyp med två fingrar för att zooma'], sista]
    : [['dra', 'Håll in musknappen och dra för att vrida'], ['mus', 'Scrolla med hjulet för att zooma'], sista];
}

const CSS = `
.g3d { position: absolute; z-index: 4; top: 16px; left: 50%; display: flex; align-items: center; gap: 12px; max-width: calc(100% - 24px);
  padding: 8px 8px 8px 8px; border-radius: 999px; overflow: hidden; pointer-events: none; box-sizing: border-box;
  font: 600 0.875rem/1.2 var(--sans, "Manrope", system-ui, sans-serif); letter-spacing: 0;
  -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
  translate: -50% 0; opacity: 1; animation: g3d-in 420ms cubic-bezier(0.23, 1, 0.32, 1) 300ms backwards;
  transition: opacity 360ms ease-out, translate 360ms cubic-bezier(0.23, 1, 0.32, 1), filter 360ms ease-out; }
.g3d--ljus { background: rgba(255, 255, 255, 0.88); color: #2c2721; box-shadow: 0 10px 28px -14px rgba(27, 25, 21, 0.45), inset 0 0 0 1px rgba(255, 255, 255, 0.6); }
.g3d--mork { background: rgba(24, 22, 19, 0.62); color: #fff; box-shadow: 0 12px 30px -14px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(255, 255, 255, 0.12); }
.g3d--ut { opacity: 0; translate: -50% -8px; filter: blur(2px); }
.g3d__ikon { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: #8f5424; color: #fff; }
.g3d__ikon svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; overflow: visible; }
.g3d__text { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.g3d__ikon svg, .g3d__text { transition: opacity 200ms ease-out, transform 200ms cubic-bezier(0.23, 1, 0.32, 1), filter 200ms ease-out; }
.g3d--byt .g3d__text, .g3d--byt .g3d__ikon svg { opacity: 0; transform: translateY(3px); filter: blur(1.5px); }
.g3d__prickar { flex: none; display: flex; gap: 4px; }
.g3d__prickar i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: 0.2; transition: opacity 200ms ease, transform 200ms cubic-bezier(0.23, 1, 0.32, 1), background-color 200ms ease; }
.g3d__prickar i.pa { opacity: 1; background: #8f5424; transform: scale(1.2); }
.g3d--mork .g3d__prickar i.pa { background: #e0a46c; }
.g3d__stang { position: relative; flex: none; display: grid; place-items: center; width: 32px; height: 32px; margin: -4px -2px -4px 0; padding: 0; border: 0; border-radius: 50%;
  background: transparent; color: inherit; opacity: 0.6; cursor: pointer; pointer-events: auto; -webkit-tap-highlight-color: transparent;
  transition: opacity 160ms ease, background-color 160ms ease, transform 160ms cubic-bezier(0.23, 1, 0.32, 1); }
.g3d__stang::before { content: ""; position: absolute; width: 44px; height: 44px; }
.g3d__stang svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.g3d--ljus .g3d__stang:hover { opacity: 1; background: rgba(44, 39, 33, 0.08); }
.g3d--mork .g3d__stang:hover { opacity: 1; background: rgba(255, 255, 255, 0.14); }
.g3d__stang:active { transform: scale(0.92); }
.g3d__stang:focus-visible { opacity: 1; outline: 2px solid #8f5424; outline-offset: 1px; }
.g3d__tid { position: absolute; left: 22px; right: 22px; bottom: 0; height: 2px; border-radius: 2px; background: #8f5424; opacity: 0.55;
  transform-origin: left center; transform: scaleX(1); animation: g3d-tid var(--g3d-tid, 7800ms) linear 720ms forwards; }
.g3d--mork .g3d__tid { background: #e0a46c; }
.g3d__hand { animation: g3d-dra 1.6s cubic-bezier(0.77, 0, 0.175, 1) infinite; }
.g3d__f1 { animation: g3d-nyp1 1.6s cubic-bezier(0.77, 0, 0.175, 1) infinite; }
.g3d__f2 { animation: g3d-nyp2 1.6s cubic-bezier(0.77, 0, 0.175, 1) infinite; }
.g3d__hjul { animation: g3d-hjul 1.2s ease-in-out infinite; }
.g3d__ring { transform-box: fill-box; transform-origin: center; animation: g3d-ring 1.3s ease-out infinite; }
@keyframes g3d-in { from { opacity: 0; translate: -50% -8px; filter: blur(2px); } to { opacity: 1; translate: -50% 0; filter: blur(0); } }
@keyframes g3d-tid { to { transform: scaleX(0); } }
@keyframes g3d-dra { 0%, 100% { transform: translateX(-3px); } 50% { transform: translateX(3px); } }
@keyframes g3d-nyp1 { 0%, 100% { transform: translate(1.5px, -1.5px); } 50% { transform: translate(-1.5px, 1.5px); } }
@keyframes g3d-nyp2 { 0%, 100% { transform: translate(-1.5px, 1.5px); } 50% { transform: translate(1.5px, -1.5px); } }
@keyframes g3d-hjul { 0%, 100% { transform: translateY(0); opacity: 1; } 60% { transform: translateY(3px); opacity: 0.35; } }
@keyframes g3d-ring { 0% { transform: scale(0.75); opacity: 0.9; } 100% { transform: scale(1.15); opacity: 0; } }
@media (max-width: 480px) {
  .g3d { top: 12px; gap: 10px; padding: 6px; font-size: 0.8125rem; }
  .g3d__ikon { width: 32px; height: 32px; }
  .g3d__prickar { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .g3d { animation-name: g3d-in-lugn; }
  .g3d__hand, .g3d__f1, .g3d__f2, .g3d__hjul, .g3d__ring { animation: none; }
  .g3d--ut { translate: -50% 0; filter: none; }
  @keyframes g3d-in-lugn { from { opacity: 0; } to { opacity: 1; } }
}`;

function laggInCss() {
  if (document.getElementById('g3d-stil')) return;
  const s = document.createElement('style');
  s.id = 'g3d-stil'; s.textContent = CSS;
  document.head.appendChild(s);
}

const STEG_TID = 2600;   // per steg; tre steg ≈ 7,8 s, sedan tonar guiden bort

export function visaGuide3d(ram, o = {}) {
  const steg = o.steg || guideSteg('vy');
  const g = { el: null, stang, oppen: true };
  if (!ram) { g.oppen = false; return g; }
  laggInCss();
  const el = document.createElement('div');
  el.className = 'g3d g3d--' + (o.tema === 'mork' ? 'mork' : 'ljus');
  el.setAttribute('role', 'note');
  el.setAttribute('aria-label', 'Så styr du 3D-vyn: ' + steg.map(x => x[1]).join(', ') + '.');
  el.style.setProperty('--g3d-tid', (steg.length * STEG_TID) + 'ms');
  el.innerHTML = '<span class="g3d__ikon" aria-hidden="true"></span><span class="g3d__text" aria-hidden="true"></span>' +
    '<span class="g3d__prickar" aria-hidden="true">' + steg.map(() => '<i></i>').join('') + '</span>' +
    '<button type="button" class="g3d__stang" aria-label="Stäng guiden"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
    '<span class="g3d__tid" aria-hidden="true"></span>';
  ram.appendChild(el);
  g.el = el;
  const ikon = el.querySelector('.g3d__ikon'), text = el.querySelector('.g3d__text'), prickar = [...el.querySelectorAll('.g3d__prickar i')];
  const knapp = el.querySelector('.g3d__stang');
  // krysset: stoppa klicket så att det inte når duken under (där vrider eller väljer det)
  ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'dblclick'].forEach(t => knapp.addEventListener(t, e => e.stopPropagation(), { passive: true }));
  knapp.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); stang(); if (o.nar) o.nar('stangd'); });
  let n = 0, tid = 0, byt = 0;
  const visa = () => {
    if (!g.oppen) return;
    const [typ, ord] = steg[n];
    el.classList.add('g3d--byt');
    byt = setTimeout(() => {
      if (!g.oppen) return;
      ikon.innerHTML = IKON[typ] || IKON.dra; text.textContent = ord;
      prickar.forEach((p, i) => p.classList.toggle('pa', i === n));
      el.classList.remove('g3d--byt');
      n++;
      tid = setTimeout(n >= steg.length ? () => { stang(); if (o.nar) o.nar('klar'); } : visa, STEG_TID);
    }, n ? 200 : 0);
  };
  visa();
  // rör man modellen går guiden undan direkt
  const duk = o.duk;
  const tagit = e => { if (e && e.target && e.target.closest && e.target.closest('.g3d')) return; stang(); if (o.nar) o.nar('tagit'); };
  if (duk) ['pointerdown', 'wheel'].forEach(t => duk.addEventListener(t, tagit, { passive: true }));
  function stang() {
    if (!g.oppen) return;
    g.oppen = false;
    clearTimeout(tid); clearTimeout(byt);
    if (duk) ['pointerdown', 'wheel'].forEach(t => duk.removeEventListener(t, tagit));
    // fokus på krysset: lämna det till duken, inte till sidans topp
    if (el.contains(document.activeElement) && duk && duk.focus) { try { duk.focus({ preventScroll: true }); } catch (x) { /* utan fokus */ } }
    el.classList.add('g3d--ut');
    setTimeout(() => el.remove(), 380);
  }
  return g;
}
