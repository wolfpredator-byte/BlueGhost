// Il Direttore disegnato: riserva di direttore.js quando mancano le immagini del gioco o WebGL. Le sfere sono disegnate qui:
// una superficie di rumore generata una volta, poi fatta girare e illuminata a ogni fotogramma.
const TW = 384, TH = 192;
const hash = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 974634777); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const smooth = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
function noise(x, y, z, s) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = smooth(x - X), v = smooth(y - Y), w = smooth(z - Z);
  const row = (j, k) => mix(hash(X, Y + j, Z + k, s), hash(X + 1, Y + j, Z + k, s), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
const fbm = (x, y, z, s, n = 4) => { let a = .5, t = 0, m = 0; for (let i = 0; i < n; i++) { t += a * noise(x, y, z, s + i); m += a; a *= .5; x *= 2.03; y *= 2.03; z *= 2.03; } return t / m; };
// Sfumatura tra colori: [soglia, r, g, b]…
const ramp = (stops) => (v) => {
  let i = 1; while (i < stops.length - 1 && v > stops[i][0]) i++;
  const a = stops[i - 1], b = stops[i], t = clamp((v - a[0]) / (b[0] - a[0]));
  return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)];
};
const over = (c, d, t) => [mix(c[0], d[0], t), mix(c[1], d[1], t), mix(c[2], d[2], t)];
const vein = (x, y, z, s, w) => clamp(1 - Math.abs(fbm(x, y, z, s) - .5) / w); // linee sottili dove il rumore passa per metà

const earth = ramp([[.3, 8, 26, 62], [.5, 22, 66, 112], [.53, 128, 122, 84], [.58, 66, 92, 48], [.7, 96, 88, 60], [.8, 150, 142, 126]]);
const steppe = ramp([[.3, 12, 28, 48], [.46, 30, 58, 82], [.49, 142, 120, 86], [.58, 120, 92, 62], [.7, 92, 84, 78], [.8, 196, 200, 204]]);
const night = ramp([[.3, 4, 9, 24], [.5, 8, 18, 44], [.54, 20, 26, 40], [.8, 34, 38, 52]]);
const moon = ramp([[.25, 58, 60, 66], [.45, 104, 106, 110], [.6, 158, 158, 158], [.8, 206, 204, 198]]);
const nessus = ramp([[.25, 48, 16, 20], [.42, 132, 34, 26], [.55, 190, 74, 34], [.66, 206, 132, 74], [.8, 226, 206, 176]]);
const mars = ramp([[.25, 74, 28, 18], [.45, 142, 62, 34], [.6, 184, 98, 56], [.8, 222, 170, 124]]);
const ice = ramp([[.25, 128, 156, 178], [.5, 188, 208, 220], [.75, 240, 246, 250]]);
const dream = ramp([[.25, 26, 20, 58], [.45, 72, 58, 118], [.58, 116, 106, 160], [.7, 92, 150, 164], [.82, 206, 214, 236]]);
const swamp = ramp([[.25, 10, 18, 14], [.45, 30, 48, 32], [.6, 74, 92, 50], [.72, 128, 132, 84], [.82, 178, 176, 132]]);
const neptune = ramp([[.2, 14, 32, 96], [.45, 30, 74, 168], [.6, 54, 118, 212], [.8, 158, 202, 244]]);
const shell = ramp([[.2, 176, 176, 176], [.5, 214, 214, 212], [.8, 250, 250, 248]]);
const dust = ramp([[.25, 34, 44, 46], [.45, 74, 88, 84], [.6, 118, 122, 108], [.8, 176, 168, 146]]);

// x, y e size sono percentuali del cielo; glow è il colore dell'atmosfera; paint colora un punto (vettore sulla sfera, -1…1).
const PLANETS = {
  torre: { x: 50, y: 13, size: 9, glow: '255, 176, 96', turn: 90, clouds: .35, paint: (x, y, z) => { const h = fbm(x * 1.7 + 4, y * 1.7, z * 1.7, 11, 5), c = night(h), l = h > .53 ? clamp((noise(x * 26, y * 26, z * 26, 5) - .72) * 5) * clamp((fbm(x * 4, y * 4, z * 4, 9) - .45) * 5) : 0; return over(c, [255, 190, 110], l); } },
  zme: { x: 38, y: 45, size: 21, glow: '96, 170, 255', turn: 70, clouds: 1, paint: (x, y, z) => { const h = fbm(x * 1.6, y * 1.6 + 7, z * 1.6, 1, 6), p = clamp((Math.abs(y) - .84 + (h - .5) * .5) * 9); return over(earth(h), [232, 240, 246], p); } },
  cosmodromo: { x: 61, y: 49, size: 16, glow: '150, 190, 226', turn: 80, clouds: .8, paint: (x, y, z) => { const h = fbm(x * 1.9 + 9, y * 1.9, z * 1.9, 21, 6), p = clamp((-y - .42 + (h - .5) * .9) * 5); return over(steppe(h), [226, 232, 238], p); } },
  luna: { x: 78, y: 23, size: 10, glow: '214, 90, 84', turn: 120, paint: (x, y, z) => { const c = moon(fbm(x * 2.6, y * 2.6, z * 2.6, 31, 6)), k = noise(x * 6, y * 6, z * 6, 33); const c2 = over(c, [66, 66, 72], clamp((k - .72) * 6)); return over(c2, [210, 40, 36], vein(x * 2, y * 2, z * 2, 35, .012) * .75); } },
  europa: { x: 21, y: 24, size: 11, glow: '168, 214, 244', turn: 100, paint: (x, y, z) => { const c = ice(fbm(x * 2.2, y * 2.2, z * 2.2, 41, 5)); return over(over(c, [142, 98, 74], vein(x * 1.5, y * 2.6, z * 1.5, 43, .018) * .75), [120, 92, 84], vein(x * 3.2, y * 1.6, z * 3.2, 47, .012) * .6); } },
  nessus: { x: 87, y: 56, size: 11, glow: '255, 132, 82', turn: 85, clouds: .25, paint: (x, y, z) => { const c = nessus(fbm(x * 2.3, y * 2.3, z * 2.3, 51, 6)); return over(c, [226, 222, 212], clamp((fbm(x * 5, y * 5, z * 5, 53) - .62) * 7)); } },
  frontiera: { x: 66, y: 22, size: 8, glow: '255, 140, 90', turn: 90, clouds: .2, paint: (x, y, z) => mars(fbm(x * 2.4, y * 2.4, z * 2.4, 111, 6)) },
  'citta-sognante': { x: 13, y: 57, size: 11, glow: '176, 152, 255', turn: 110, clouds: .7, paint: (x, y, z) => over(dream(fbm(x * 2, y * 2.8, z * 2, 61, 6)), [150, 226, 226], vein(x * 1.8, y * 1.8, z * 1.8, 63, .014) * .6) },
  neomuna: { x: 71, y: 80, size: 13, glow: '88, 150, 255', turn: 60, paint: (x, y, z) => { const w = fbm(x * 1.4, y * 1.4, z * 1.4, 71), c = neptune(clamp(.5 + .24 * Math.sin(y * 13 + w * 5) + (w - .5) * .5)); return over(c, [255, 120, 214], clamp((noise(x * 22, y * 22, z * 22, 73) - .8) * 7) * clamp((fbm(x * 3, y * 3, z * 3, 75) - .55) * 9)); } },
  tronomondo: { x: 28, y: 82, size: 10, glow: '150, 206, 116', turn: 95, clouds: .4, paint: (x, y, z) => over(swamp(fbm(x * 2.2, y * 2.2, z * 2.2, 81, 6)), [206, 232, 160], vein(x * 1.6, y * 1.6, z * 1.6, 83, .012) * .6) },
  'pallido-cuore': { x: 51, y: 83, size: 12, glow: '240, 236, 255', turn: 150, paint: (x, y, z) => { const c = shell(fbm(x * 2, y * 5, z * 2, 91, 5)); const hole = clamp((fbm(x * 1.7, y * 1.7, z * 1.7, 93, 5) - .6) * 12) * clamp((y - .1) * 4); return over(over(c, [48, 46, 52], hole), [196, 160, 214], vein(x * 1.3, y * 1.3, z * 1.3, 95, .01) * .5); } },
  kepler: { x: 89, y: 83, size: 8, glow: '120, 224, 190', turn: 105, paint: (x, y, z) => over(dust(fbm(x * 2.5, y * 2.5, z * 2.5, 101, 6)), [104, 236, 184], vein(x * 2.1, y * 2.1, z * 2.1, 103, .016) * .7) },
};

const clouds = { map: null };
function surface(paint) {
  const t = new Uint8Array(TW * TH * 3);
  for (let j = 0, i = 0; j < TH; j++) {
    const la = (j + .5) / TH * Math.PI, y = -Math.cos(la), r = Math.sin(la); // y cresce verso il basso, come sullo schermo
    for (let k = 0; k < TW; k++) { const lo = k / TW * 2 * Math.PI, c = paint(Math.cos(lo) * r, y, Math.sin(lo) * r); t[i++] = c[0]; t[i++] = c[1]; t[i++] = c[2]; }
  }
  return t;
}
const cloudMap = () => clouds.map ??= surface((x, y, z) => { const w = fbm(x * 1.5, y * 1.5, z * 1.5, 201), v = clamp((fbm(x * 2.2 + w * 1.6, y * 4 + w, z * 2.2, 203, 6) - .52) * 4) * 255; return [v, v, v]; });

const LIGHT = [-.55, -.5, .67];
function sphere(canvas, p) {
  const n = canvas.width, R = n / 2 - 1, ctx = canvas.getContext('2d'), img = ctx.createImageData(n, n), tex = surface(p.paint), cl = p.clouds ? cloudMap() : null, tint = p.glow.split(',').map(Number);
  const at = [], row = [], col = [], lum = [], rim = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .5 - n / 2) / R, y = (j + .5 - n / 2) / R, d = x * x + y * y;
    if (d > 1.02) continue;
    const z = Math.sqrt(Math.max(0, 1 - d)), l = clamp((x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]) * 1.15 + .12), tilt = x * .3 + y * .954, xr = x * .954 - y * .3; // asse un po' inclinato
    at.push((j * n + i) * 4); row.push(Math.min(TH - 1, Math.acos(clamp(-tilt, -1, 1)) / Math.PI * TH | 0) * TW); col.push((Math.atan2(xr, z) / (2 * Math.PI) + 1) * TW);
    lum.push(.045 + l * 1.12); rim.push((1 - z) ** 3 * (.25 + l * .75) * .8);
    img.data[(j * n + i) * 4 + 3] = 255 * clamp((1 - Math.sqrt(d)) * R + .5);
  }
  return (sec) => {
    const turn = sec / p.turn * TW, drift = sec / p.turn * TW * 1.25, D = img.data;
    for (let q = 0; q < at.length; q++) {
      // Media tra i due punti vicini della superficie: senza, la rotazione lenta va a scatti.
      const o = at[q], u = (col[q] + turn) % TW, i = u | 0, k = u - i, t = (row[q] + i) * 3, s = (row[q] + (i + 1 === TW ? 0 : i + 1)) * 3, L = lum[q], e = rim[q];
      let r = tex[t] + (tex[s] - tex[t]) * k, g = tex[t + 1] + (tex[s + 1] - tex[t + 1]) * k, b = tex[t + 2] + (tex[s + 2] - tex[t + 2]) * k;
      if (cl) { const c = cl[(row[q] + ((col[q] + drift) % TW | 0)) * 3] / 255 * p.clouds; r += (238 - r) * c; g += (242 - g) * c; b += (248 - b) * c; }
      D[o] = r * L + tint[0] * e; D[o + 1] = g * L + tint[1] * e; D[o + 2] = b * L + tint[2] * e;
    }
    ctx.putImageData(img, 0, 0);
  };
}

const ring = (i) => `<svg class="dir-ring" viewBox="-50 -50 100 100" aria-hidden="true"><g><circle r="48" stroke-dasharray="${['.4 1.1', '14 3 1 3', '.5 2.2', '30 6'][i % 4]}"/><circle r="45.500" stroke-width=".25"/><path d="M0-49.500V-46M0 49.500V46M-49.500 0H-46M49.500 0H46"/></g></svg>`;

export async function drawnDirector({ $app, api, esc, found }) {
  const [maps, done] = await Promise.all([api('maps'), found()]);
  const info = (m) => {
    const got = done ? m.finds.filter(k => done[k]).length : 0;
    return done && m.finds.length ? `${got} di ${m.finds.length} trovati` : m.placed ? `${m.placed} punti` : 'Punti da mettere';
  };
  $app.innerHTML = `<div class="dir"><canvas class="dir-stars" aria-hidden="true"></canvas>
    <svg class="dir-lines" viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="80" cy="47" rx="38" ry="27"/><ellipse cx="80" cy="47" rx="62" ry="41"/><ellipse cx="80" cy="47" rx="86" ry="58"/><path d="M30 20 125 23 139 56 117 80 82 83 45 82 21 57Z"/></svg>
    <h1 class="dir-title">Direttore</h1><p class="dir-sub">Scegli una destinazione per aprire la sua mappa.</p>
    <ul class="dir-list">${maps.map((m, i) => { const p = PLANETS[m.id] || { x: 50, y: 50, size: 10, glow: '160, 180, 200' }; return `<li style="--x:${p.x}%;--y:${p.y}%;--s:${p.size};--g:${p.glow}"><a class="dir-p" href="#/mappe/${m.id}" data-id="${m.id}"><span class="dir-globe">${ring(i)}<canvas width="8" height="8" aria-hidden="true"></canvas></span>
      <b>${esc(m.name)}</b><small>${esc(m.body)}<i> · ${esc(info(m))}</i></small></a></li>`; }).join('')}</ul></div>`;
  const root = $app.querySelector('.dir'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Stelle: ferme, disegnate una volta per dimensione.
  const stars = root.querySelector('.dir-stars');
  const sky = () => {
    const w = stars.width = root.clientWidth, h = stars.height = root.clientHeight, c = stars.getContext('2d');
    for (let i = 0; i < w * h / 2600; i++) { const a = hash(i, 1, 1, 7); c.fillStyle = `rgba(${a > .8 ? '255,214,180' : '206,222,255'},${.15 + a * a * .75})`; const s = a > .97 ? 2 : 1; c.fillRect(hash(i, 2, 1, 7) * w, hash(i, 3, 1, 7) * h, s, s); }
  };
  sky();
  const ro = new ResizeObserver(() => { if (!root.isConnected) return ro.disconnect(); if (stars.width !== root.clientWidth || stars.height !== root.clientHeight) sky(); });
  ro.observe(root);

  // Una sfera per fotogramma, così la pagina risponde subito; poi se ne ridisegnano poche alla volta: girano piano e basta.
  const todo = [...root.querySelectorAll('.dir-p')], live = [];
  let next = 0;
  const frame = (t) => {
    if (!root.isConnected) return;
    const a = todo.shift();
    if (a) {
      const p = PLANETS[a.dataset.id], c = a.querySelector('canvas');
      if (p) { c.width = c.height = Math.round(clamp(c.clientWidth * Math.min(devicePixelRatio || 1, 1.5), 64, 300)); const draw = sphere(c, p); draw(t / 1000); live.push(draw); c.classList.add('on'); }
    } else if (still) return;
    if (!still) for (const end = performance.now() + 5, stop = next + live.length; next < stop && performance.now() < end; next++) live[next % live.length](t / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Il pianeta scelto viene incontro prima che si apra la mappa.
  root.addEventListener('click', (e) => {
    const a = e.target.closest('.dir-p');
    if (!a || still || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (root.classList.contains('leaving')) return;
    root.classList.add('leaving'); a.classList.add('go');
    setTimeout(() => { if (root.isConnected) location.hash = a.getAttribute('href'); }, 380);
  });
}
