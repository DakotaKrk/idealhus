/* Riktigt vatten: en kort, sömlöst loopad film av krusningar (film/vatten.mp4) spelas som textur.
   Vattenshadrarna läser ljusheten som höjd: lutningen ger normalerna (äkta krusningsrörelse) och
   topparna ger glitter. Speglas vid kanterna (MirroredRepeat) så att den kan läggas ut över hela ytan. */
let delad = null;

export function vattenFilm(THREE) {
  if (delad) return delad;
  const video = document.createElement('video');
  video.src = 'film/vatten.mp4?v=1';
  video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
  video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.crossOrigin = 'anonymous';
  const tex = new THREE.VideoTexture(video);
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;          // används som data (ljushet), inte som färg
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const redo = { value: 0 };                    // 0 tills första bildrutan finns – shadern faller då tillbaka på sin egen krusning
  video.addEventListener('playing', () => { redo.value = 1; });
  let anvandare = 0;
  delad = {
    tex, redo,
    spela() { anvandare++; if (video.paused) video.play().catch(() => {}); },
    pausa() { anvandare = Math.max(0, anvandare - 1); if (!anvandare) video.pause(); },
  };
  return delad;
}

// GLSL: ljushet och lutning ur filmen. 'k' är skalan (texturrutor per världsenhet).
export const FILM_GLSL = /* glsl */`
  uniform sampler2D uFilm; uniform float uFilmPa;
  float filmL(vec2 q){ return dot(texture2D(uFilm, q).rgb, vec3(.299, .587, .114)); }
  // returnerar (lutning x, lutning z, ljushet)
  vec3 filmVag(vec2 p, float k){
    vec2 q = p * k; float e = .0035;
    float l = filmL(q), lx = filmL(q + vec2(e, 0.)), lz = filmL(q + vec2(0., e));
    // ett andra lager i annan skala och vridning bryter upp upprepningen
    vec2 q2 = mat2(.8, .6, -.6, .8) * p * k * .43 + .37;
    float m = filmL(q2), mx = filmL(q2 + vec2(e, 0.)), mz = filmL(q2 + vec2(0., e));
    return vec3((lx - l) + (mx - m) * .6, (lz - l) + (mz - m) * .6, l * .65 + m * .35) * vec3(1. / e, 1. / e, 1.);
  }`;

// Förberäknad, sömlös vågtextur med mipmaps (samma som 3D-kartan): rg = lutning, b = långsam vind.
// Ger mjuka krusningar utan brus som flimrar på avstånd.
export function vagTextur(THREE, aniso = 8) {
    const N = 256, data = new Uint8Array(N * N * 4);
    let fro = 1234567; const rnd = () => ((fro = (fro * 16807) % 2147483647) / 2147483647);
    const vagor = [], lag = [];
    while (vagor.length < 30) {
      const kx = Math.round((rnd() * 2 - 1) * 14), ky = Math.round((rnd() * 2 - 1) * 14), kl = Math.hypot(kx, ky);
      if (kl < 2.5 || kl > 14) continue;
      vagor.push([kx, ky, 1 / Math.pow(kl, 1.5), rnd() * 6.2832]);
    }
    while (lag.length < 7) {
      const kx = Math.round((rnd() * 2 - 1) * 3), ky = Math.round((rnd() * 2 - 1) * 3), kl = Math.hypot(kx, ky);
      if (kl < 1 || kl > 3.2) continue;
      lag.push([kx, ky, 1 / kl, rnd() * 6.2832]);
    }
    const gx = new Float32Array(N * N), gy = new Float32Array(N * N), lo = new Float32Array(N * N);
    let max = 0, lmin = 1e9, lmax = -1e9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x;
      let sx = 0, sy = 0, l = 0;
      for (const [kx, ky, a, f] of vagor) { const sn = Math.sin(6.2832 * (kx * u + ky * v) + f) * a; sx -= sn * kx; sy -= sn * ky; }
      for (const [kx, ky, a, f] of lag) l += Math.cos(6.2832 * (kx * u + ky * v) + f) * a;
      gx[i] = sx; gy[i] = sy; lo[i] = l;
      max = Math.max(max, Math.abs(sx), Math.abs(sy)); lmin = Math.min(lmin, l); lmax = Math.max(lmax, l);
    }
    for (let i = 0; i < N * N; i++) {
      data[i * 4] = 127.5 + 127.5 * gx[i] / max; data[i * 4 + 1] = 127.5 + 127.5 * gy[i] / max;
      data[i * 4 + 2] = 255 * (lo[i] - lmin) / (lmax - lmin); data[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
    return t;
}
