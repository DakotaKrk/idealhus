/* Karlholm Strand – rörelse, 3D och smarta verktyg */
(() => {
  const html = document.documentElement;
  const stilla = html.classList.contains('stilla');
  const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const klamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const pek = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Intro ---------- */
  const namn = $('[data-bokstaver]');
  if (namn) namn.innerHTML = [...namn.textContent].map((c, i) => `<span style="animation-delay:${.15 + i * .04}s">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  const intro = $('.intro');
  const visa = () => { html.classList.add('visad'); intro && intro.classList.add('klar'); setTimeout(() => intro && intro.remove(), 1600); };
  if (stilla || lugn || sessionStorage.getItem('ks-intro')) { intro && intro.remove(); requestAnimationFrame(() => html.classList.add('visad')); }
  else { sessionStorage.setItem('ks-intro', '1'); setTimeout(visa, 1700); }

  /* ---------- Mjuk rullning ---------- */
  let lenis = null;
  if (!stilla && !lugn && window.Lenis) {
    lenis = new Lenis({ duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true });
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const mal = $(a.getAttribute('href'));
    if (!mal) return;
    e.preventDefault();
    stangMeny();
    if (a.dataset.amne) valjAmne(a.dataset.amne);
    lenis ? lenis.scrollTo(mal, { offset: -10 }) : mal.scrollIntoView({ behavior: lugn ? 'auto' : 'smooth' });
  }));

  /* ---------- Meny ---------- */
  const meny = $('.meny');
  const mmeny = $('.mmeny');
  const ham = $('.hamburgare');
  function stangMeny() { mmeny.classList.remove('oppen'); ham.setAttribute('aria-expanded', 'false'); }
  // tryck utanför arket stänger det (som på iPhone)
  document.addEventListener('click', (e) => { if (mmeny.classList.contains('oppen') && !mmeny.contains(e.target) && !ham.contains(e.target)) stangMeny(); });
  ham.addEventListener('click', () => {
    const o = mmeny.classList.toggle('oppen');
    ham.setAttribute('aria-expanded', String(o));
    meny.classList.add('fast');
  });

  /* ---------- Sidfotens namn: bokstav för bokstav ---------- */
  $$('[data-glid]').forEach((el) => { el.innerHTML = [...el.textContent].map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</span>`).join(''); el.classList.add('upp-namn'); });

  /* ---------- Avslöjanden ---------- */
  const io = new IntersectionObserver((poster) => poster.forEach((p) => {
    if (p.isIntersecting) { p.target.classList.add('syns'); io.unobserve(p.target); }
  }), { rootMargin: '0px 0px -8% 0px', threshold: .08 });
  $$('.upp, .bildmask, [data-glid]').forEach((el) => io.observe(el));

  /* ---------- Ord för ord ---------- */
  const citat = $('[data-ord]');
  let ord = [];
  if (citat) {
    const dela = (nod) => {
      [...nod.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((t) => {
            if (!t) return;
            if (/^\s+$/.test(t)) frag.appendChild(document.createTextNode(t));
            else { const s = document.createElement('span'); s.className = 'o'; s.textContent = t; frag.appendChild(s); }
          });
          n.replaceWith(frag);
        } else dela(n);
      });
    };
    dela(citat);
    ord = $$('.o', citat);
  }

  /* ---------- Räknare ---------- */
  const fmt = (v, dec) => dec ? v.toFixed(dec).replace('.', ',') : Math.round(v).toLocaleString('sv-SE');
  const raknaIO = new IntersectionObserver((poster) => poster.forEach((p) => {
    if (!p.isIntersecting) return;
    raknaIO.unobserve(p.target);
    const el = p.target, mal = +el.dataset.tal, dec = +(el.dataset.dec || 0);
    if (stilla || lugn) { el.textContent = fmt(mal, dec); return; }
    const t0 = performance.now(), tid = 2000;
    const steg = (t) => { const k = klamp((t - t0) / tid); el.textContent = fmt(mal * (1 - Math.pow(1 - k, 4)), dec); if (k < 1) requestAnimationFrame(steg); };
    requestAnimationFrame(steg);
  }), { threshold: .5 });
  $$('[data-tal]').forEach((el) => raknaIO.observe(el));

  /* ---------- 3D-lutning på kort ---------- */
  if (false) $$('[data-tilt]').forEach((k) => {
    k.addEventListener('pointermove', (e) => {
      const r = k.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      k.style.setProperty('--ry', `${(x - .5) * 12}deg`);
      k.style.setProperty('--rx', `${(.5 - y) * 10}deg`);
      k.style.setProperty('--px', x - .5); k.style.setProperty('--py', y - .5);
      k.style.setProperty('--gx', `${x * 100}%`); k.style.setProperty('--gy', `${y * 100}%`);
    });
    k.addEventListener('pointerleave', () => ['--rx', '--ry', '--px', '--py'].forEach((p) => k.style.removeProperty(p)));
  });

  /* ---------- Kartnålar (platt reserv tills 3D-modellen tar över) ---------- */
  const kartplan = $('#kartplan');
  $$('#kartnalar .nal').forEach((n) => {
    n.style.left = (+n.dataset.u * 100) + '%'; n.style.top = (+n.dataset.v * 100) + '%';
    n.classList.add('synlig'); kartplan && kartplan.appendChild(n);
  });
  $$('.nal__knapp').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const n = b.parentElement, oppen = n.classList.contains('oppen');
    $$('.nal').forEach((x) => x.classList.remove('oppen'));
    if (!oppen) n.classList.add('oppen');
  }));
  document.addEventListener('click', () => $$('.nal').forEach((x) => x.classList.remove('oppen')));

  /* ---------- Bostadsfilter med glidande kula ---------- */
  const kula = $('.filter__kula');
  const flyttaKula = () => { const v = $('.filter button.vald'); if (!v || !kula) return; kula.style.left = v.offsetLeft + 'px'; kula.style.width = v.offsetWidth + 'px'; kula.style.top = v.offsetTop + 'px'; kula.style.height = v.offsetHeight + 'px'; };
  flyttaKula(); addEventListener('resize', flyttaKula); document.fonts && document.fonts.ready.then(flyttaKula);
  $$('.filter button').forEach((b) => b.addEventListener('click', () => {
    $$('.filter button').forEach((x) => x.classList.toggle('vald', x === b));
    flyttaKula();
    const f = b.dataset.f;
    $$('.proj').forEach((p) => p.classList.toggle('borta', f !== 'alla' && !p.dataset.typ.split(' ').includes(f)));
  }));

  /* ---------- Mjuk markör och magnetknappar ---------- */
  const markor = $('.markor');
  if (false && markor) {                               // muspekarringen är borttagen
    let mx = -100, my = -100, cx = -100, cy = -100;
    addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; markor.classList.add('pa'); }, { passive: true });
    document.addEventListener('pointerleave', () => markor.classList.remove('pa'));
    document.addEventListener('pointerover', (e) => { const t = e.target; markor.classList.toggle('stor', !!t.closest('a, button, [data-tilt]')); markor.classList.toggle('gom', !!t.closest('#karta3d, .film__ram')); });
    const folj = () => { cx += (mx - cx) * .2; cy += (my - cy) * .2; markor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`; requestAnimationFrame(folj); };
    requestAnimationFrame(folj);
    $$('[data-magnet]').forEach((k) => {
      k.addEventListener('pointermove', (e) => { const r = k.getBoundingClientRect(); k.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px, ${(e.clientY - r.top - r.height / 2) * .28}px)`; });
      k.addEventListener('pointerleave', () => { k.style.transform = ''; });
    });
  } else if (markor) markor.style.display = 'none';

  /* ---------- Nyhetsbrev ---------- */
  const brev = $('#brev');
  brev && brev.addEventListener('submit', (e) => {
    e.preventDefault();
    const ep = $('input', brev).value.trim();
    if (!/\S+@\S+\.\S+/.test(ep)) { $('input', brev).focus(); return; }
    location.href = `mailto:kontakt@karlholmstrand.se?subject=${encodeURIComponent('Nyhetsbrev')}&body=${encodeURIComponent('Jag vill prenumerera på nyhetsbrevet: ' + ep)}`;
    brev.innerHTML = '<span class="brev__tack">Tack! Skicka mejlet som öppnas, så är du med.</span>';
  });

  /* ---------- Film ---------- */
  const modal = $('#filmmodal');
  const stangFilm = () => { modal.classList.remove('oppen'); modal.setAttribute('aria-hidden', 'true'); setTimeout(() => { $('.modal__ram', modal).innerHTML = ''; }, 500); lenis && lenis.start(); };
  $$('[data-film]').forEach((b) => b.addEventListener('click', () => {
    $('.modal__ram', modal).innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/jstC9gLR3-k?autoplay=1&rel=0&modestbranding=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="Film om Karlholm Strand"></iframe>';
    modal.classList.add('oppen'); modal.setAttribute('aria-hidden', 'false'); lenis && lenis.stop();
  }));
  modal.addEventListener('click', (e) => { if (e.target === modal || e.target.classList.contains('modal__stang')) stangFilm(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { stangFilm(); stangMeny(); } });

  /* ---------- Intresseguide ---------- */
  const guide = $('#guide');
  const svar = {};
  let steg = 1;
  const nasta = $('.nasta', guide), bak = $('.tillbaka', guide);
  function visaSteg(n) {
    steg = n;
    $$('.guide__vy', guide).forEach((v) => v.classList.toggle('aktiv', +v.dataset.steg === n));
    $$('.guide__steg i', guide).forEach((s, i) => s.classList.toggle('pa', i < n));
    bak.hidden = n === 1 || n === 4;
    nasta.hidden = n === 4;
    nasta.innerHTML = (n === 3 ? 'Skicka anmälan' : 'Nästa') + ' <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    kollaKlar();
  }
  function kollaKlar() {
    if (steg === 1) nasta.disabled = !svar.amne;
    else if (steg === 2) nasta.disabled = !svar.tid;
    else if (steg === 3) nasta.disabled = !(guide.namn.value.trim() && /\S+@\S+\.\S+/.test(guide.epost.value));
  }
  function valjAmne(v) {
    const map = { batplats: 'Båtplats' };
    const knapp = $(`[data-grupp="amne"] [data-v="${map[v] || v}"]`, guide);
    knapp && knapp.click();
  }
  $$('.val', guide).forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', g).forEach((x) => x.classList.toggle('vald', x === b));
    svar[g.dataset.grupp] = b.dataset.v;
    kollaKlar();
    const fran = steg;                                   // stega bara om ingen redan har stegat (dubbeltryck)
    if (fran < 3) setTimeout(() => { if (steg === fran) visaSteg(fran + 1); }, 380);
  }));
  guide.addEventListener('input', kollaKlar);
  bak.addEventListener('click', () => visaSteg(steg - 1));
  nasta.addEventListener('click', () => {
    if (steg < 3) return visaSteg(steg + 1);
    const amne = svar.amne === 'Båtplats' || svar.amne === 'Vinterförvaring' ? 'hamn@karlholmstrand.se' : 'kontakt@karlholmstrand.se';
    const text = `Intresse: ${svar.amne}\nTidsplan: ${svar.tid}\n\nNamn: ${guide.namn.value}\nE-post: ${guide.epost.value}\nTelefon: ${guide.tel.value}\n\n${guide.medd.value}`;
    location.href = `mailto:${amne}?subject=${encodeURIComponent('Intresseanmälan – ' + svar.amne)}&body=${encodeURIComponent(text)}`;
    visaSteg(4);
  });

  /* ---------- Rullningsdrivna effekter ---------- */
  const hero = $('.hero'), heroBild = $('[data-parallax]');
  const karta = $('#karta'), plan = $('#kartplan');
  const triptyk = $('#triptyk'), tidslinje = $('#tidslinje');
  const film = $('#filmram');
  const hist = $('#historik'), spar = $('#historikspar'), histMat = $('.historik__matare');
  const matare = $('.matare');
  const mobil = () => innerWidth < 820;
  let senast = -1, senastY = 0, hHojd = innerHeight;
  addEventListener('resize', () => { hHojd = innerHeight; senast = -1; });

  const andel = (el, start = 1, slut = 0) => {
    // 0 när elementets topp är vid start*vh, 1 när botten är vid slut*vh
    const r = el.getBoundingClientRect();
    return klamp((hHojd * start - r.top) / (r.height + hHojd * (start - slut)));
  };

  function uppdatera() {
    const y = scrollY;
    if (y === senast) return;
    const ned = y > senastY;
    senastY = y; senast = y;
    const max = document.documentElement.scrollHeight - hHojd;
    matare.style.setProperty('--s', (y / max).toFixed(4));
    meny.classList.toggle('fast', y > 40 || mmeny.classList.contains('oppen'));
    meny.classList.toggle('dold', ned && y > hHojd * 1.2 && !mmeny.classList.contains('oppen'));

    if (!stilla) document.documentElement.style.setProperty('--hk', Math.min(1, y / (hHojd * .9)).toFixed(4));
    if (y < hHojd * 1.1 && !stilla) {
      heroBild.style.transform = `translate3d(0, ${y * .32}px, 0) scale(${1 + y / hHojd * .08})`;
    }
    if (ord.length) {
      const r = citat.getBoundingClientRect();
      const k = klamp((hHojd * .85 - r.top) / (hHojd * .55));
      const n = Math.round(k * ord.length);
      ord.forEach((o, i) => o.classList.toggle('pa', i < n));
    }
    // Kartan: lägg ner planet medan avsnittet är fast
    {
      const r = karta.getBoundingClientRect();
      const k = klamp(-r.top / (r.height - hHojd) * 1.6);
      plan.style.setProperty('--k', (stilla ? 1 : k).toFixed(4));
      karta.querySelector('.karta__text').style.setProperty('--k', (stilla ? 0 : k).toFixed(4));
      karta.style.setProperty('--k', (stilla ? 1 : k).toFixed(4));
    }
    if (triptyk) triptyk.style.setProperty('--p', andel(triptyk).toFixed(4));
    if (tidslinje) tidslinje.style.setProperty('--t', klamp((hHojd * .7 - tidslinje.getBoundingClientRect().top) / tidslinje.offsetHeight).toFixed(4));
    if (film) film.style.setProperty('--p', andel(film).toFixed(4));
    // Historik: vågrät rullning
    {
      const r = hist.getBoundingClientRect();
      const k = klamp(-r.top / (r.height - hHojd));
      if (innerWidth <= 760 && spar.children.length > 1) {
        // mobil: stannar på ett helt kort i taget och glider mjukt till nästa
        const n = spar.children.length, steg = spar.children[1].offsetLeft - spar.children[0].offsetLeft;
        const pos = k * (n - 1), i = Math.min(n - 2, Math.floor(pos)), f = pos - i;
        const u = klamp((f - .2) / .6), e = u * u * (3 - 2 * u);
        spar.style.transform = `translate3d(${-(i + e) * steg}px, 0, 0)`;
      } else {
        const vag = spar.scrollWidth - innerWidth + Math.max(24, (innerWidth - 1240) / 2) * 2;
        spar.style.transform = `translate3d(${-k * Math.max(0, vag)}px, 0, 0)`;
      }
      histMat.style.setProperty('--h', k.toFixed(4));
    }
  }

  // Medan 3D-visningen av husen är öppen (html.hus3d-oppen, satt av hus3d.js) står sidan stilla bakom den:
  // ingen rullning eller effekt att räkna – då vilar slingan helt, och sidan räknas om direkt när visningen stängs.
  function ram(t) {
    requestAnimationFrame(ram);
    if (html.classList.contains('hus3d-oppen')) { senast = -1; return; }
    if (lenis) lenis.raf(t);
    uppdatera();
  }
  requestAnimationFrame(ram);

  /* ---------- Levande vatten i hero (WebGL) ---------- */
  const canvas = $('#vatten'), bild = $('#heroBild');
  if (canvas && !stilla && !lugn) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
    const start = () => {
      if (!gl) return;
      const vs = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
      const fs = `precision mediump float;varying vec2 v;uniform sampler2D u_img;uniform vec2 u_res,u_bild,u_mus;uniform float u_t,u_kraft,u_grans;
      void main(){
        float rs=u_res.x/u_res.y, ri=u_bild.x/u_bild.y;
        vec2 sc = rs>ri ? vec2(1.0, ri/rs) : vec2(rs/ri, 1.0);
        vec2 b=(v-.5)*sc+.5;
        b.x+=((rs<.8?.04:.5)-.5)*(1.-sc.x); // på mobil på höjden: visa vänstra delen så flaggan inte hamnar bakom rubriken
        float grans=u_grans;
        float vatten=smoothstep(grans,grans+.04,b.y);
        float t=u_t, djup=.55+(b.y-.5)*1.4;
        vec2 d=vec2(sin(b.y*95.+t*1.5)*.0015+sin(b.y*41.-t*1.05)*.0011, sin(b.x*26.+t*.85)*.0016+sin(b.y*150.+t*2.1)*.0007)*vatten*djup;
        vec2 a=vec2(rs,1.);
        float dist=distance(v*a,u_mus*a);
        float ring=sin(dist*70.-t*5.5)*exp(-dist*6.)*.0065*u_kraft*vatten;
        d+=normalize(v-u_mus+.0001)*ring;
        vec3 c=texture2D(u_img,b+d).rgb;
        vec2 cell=floor(b*vec2(520.,340.)); float sl=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
        float glitter=step(.993,sl)*pow(.5+.5*sin(t*2.2+sl*60.),8.)*vatten*.35;
        gl_FragColor=vec4(c+glitter,1.);
      }`;
      const sh = (typ, kod) => { const s = gl.createShader(typ); gl.shaderSource(s, kod); gl.compileShader(s); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bild);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((w) => gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      const u = (n) => gl.getUniformLocation(prog, n);
      const uRes = u('u_res'), uBild = u('u_bild'), uT = u('u_t'), uMus = u('u_mus'), uKraft = u('u_kraft');
      gl.uniform2f(uBild, bild.naturalWidth, bild.naturalHeight);
      gl.uniform1f(u('u_grans'), +(canvas.dataset.grans || .5));
      const dpr = Math.min(devicePixelRatio || 1, 1.25);
      const storlek = () => { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(uRes, canvas.width, canvas.height); };
      storlek(); addEventListener('resize', storlek);
      let mus = [.5, .8], musMal = [.5, .8], kraft = 0;
      hero.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); musMal = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; kraft = 1; });
      const t0 = performance.now();
      let synlig = true;
      new IntersectionObserver(([p]) => { synlig = p.isIntersecting; }).observe(hero);
      const rita = (t) => {
        requestAnimationFrame(rita);
        if (!synlig || document.hidden) return;
        mus[0] += (musMal[0] - mus[0]) * .08; mus[1] += (musMal[1] - mus[1]) * .08; kraft *= .985;
        gl.uniform1f(uT, (t - t0) / 1000); gl.uniform2f(uMus, mus[0], mus[1]); gl.uniform1f(uKraft, kraft);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      requestAnimationFrame(rita);
      canvas.classList.add('igang');
    };
    const sakerStart = () => { try { start(); } catch (e) { canvas.remove(); } }; // file:// ger inte WebGL tillgång till bilden
    bild.complete ? sakerStart() : bild.addEventListener('load', sakerStart, { once: true });
  }
})();

// Flytande intresseknapp på mobilen: syns efter toppbilden, göms vid formuläret och sidfoten
(() => {
  const cta = document.querySelector('.ios-cta');
  const hero = document.querySelector('.hero'), mal = [document.querySelector('#kontakt'), document.querySelector('.sidfot')].filter(Boolean);
  if (!cta || !hero) return;
  let forbiHero = false; const synligaMal = new Set();
  const uppdatera = () => cta.classList.toggle('syns', forbiHero && synligaMal.size === 0);
  new IntersectionObserver(([e]) => { forbiHero = !e.isIntersecting; uppdatera(); }, { threshold: .05 }).observe(hero);
  const io = new IntersectionObserver((es) => { es.forEach((e) => e.isIntersecting ? synligaMal.add(e.target) : synligaMal.delete(e.target)); uppdatera(); }, { threshold: 0 });
  mal.forEach((m) => io.observe(m));
})();

// Kort som lutar mot muspekaren med en mjuk ljusglans (bara med mus, inte på mobil)
(() => {
  return;                                            // lutning och ljusglans borttagna: lugnare och renare
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || document.documentElement.classList.contains('stilla')) return;
  document.querySelectorAll('.proj, .lok__ruta, .nyhet figure, .vag, .upplev__kort, .lok__stor').forEach((kort) => {
    if (getComputedStyle(kort).position === 'static') kort.style.position = 'relative';
    const g = document.createElement('span'); g.className = 'glans-lager'; kort.appendChild(g);
    kort.classList.add('lutar');
    let raf = 0;
    kort.addEventListener('pointermove', (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = kort.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        kort.style.transform = `perspective(1100px) rotateX(${((.5 - y) * 6).toFixed(2)}deg) rotateY(${((x - .5) * 7).toFixed(2)}deg) translateY(-4px)`;
        kort.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); kort.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      });
    });
    kort.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); kort.style.transform = ''; });
  });
})();


// Bostadskorten får en tydlig knapp som tar kunden direkt till intresseanmälan för bostad
document.querySelectorAll('.proj__inne').forEach((inne) => {
  const a = document.createElement('a');
  a.className = 'proj__cta'; a.href = '#kontakt'; a.dataset.amne = 'bostad';
  a.innerHTML = 'Jag är intresserad <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  inne.appendChild(a);
});
