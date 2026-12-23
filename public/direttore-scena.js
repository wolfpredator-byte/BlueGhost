// La scena del Direttore, montata con i pezzi del gioco (scripts/mapdump/direttore.ps1) su uno schermo di 1920×1080.
// Posizioni e misure trovate confrontando ogni pezzo con lo screenshot ufficiale di Bungie: non arrotondarle.
export const W = 1920, H = 1080;
const SUN = [960, 0];
export const DEEP = (id) => SCENE.find(g => g.id === id).deep;
const WHITE = [1, 1, 1], BRONZE = [.86, .74, .62], PALE = [.86, .84, .8];

// Un pezzo: t immagine, x y centro, k scala, q=1 se è un quarto da specchiare, qx=1 se è una metà, c colore, a opacità,
// add=1 se somma luce, rot secondi per un giro (in senso orario; negativo: antiorario). Una sfera: r raggio, t superficie, cl nuvole,
// turn secondi per un giro (verso destra; negativo: verso sinistra), tilt e pitch inclinazione dell'asse, lit da dove arriva la luce (senza: dal Sole). Giri, assi e profondità sono
// misurati su una registrazione del gioco del 23/12/2026; Nettuno è quasi fermo e il suo giro è a occhio.
// deep: quanto un gruppo segue il puntatore, in rapporto alla barra in basso (1). Cielo e cornice stanno fermi.
const img = (t, x, y, a = 1, more) => ({ t, x, y, a, ...more });
const ball = (t, x, y, r, more) => ({ ball: 1, t, x, y, r, ...more });

// Le linee rosse della distorsione: si vedono solo sul pianeta distorto in quest'ora (draw: distort).
const RED = [.93, .12, .32], rift = (t, x, y, more) => img(t, x, y, 1, { c: RED, rift: 1, ...more });

export const SCENE = [
  { id: 'cielo', deep: 0, parts: [img('81334FF1', 960, 952), img('8133509A', 960, 540, .1, { qx: 1, add: 1 })] },
  { id: 'gigante', deep: .15, parts: [ball(null, -275, -36, 447, { c: [.35, .31, .27], dark: .97, amb: .03, z: -.72 })] },
  { id: 'europa', deep: .18, x: 239, y: 262, parts: [
    img('813350C7', 239, 261, .6, { c: BRONZE, rot: 200, sun: .12 }), img('80C235E0', 239, 262, .5, { c: BRONZE, rot: -200, sun: .15 }),
    ball('813350C0', 239, 262, 89, { c: [.42, .45, .54], turn: 70, tilt: 0, pitch: -.26, dark: .7, amb: .1, z: -.02, tint: [.07, .07, .14] }),
    img('813350C3', 239, 262, 1, { c: [.78, .8, .98], sun: .4 }),
    rift('813350B9', 239, 262, { q: 1, k: 1.62 })] },
  { id: 'nessus', deep: .18, x: 687, y: 198, parts: [
    img('813350CA', 735, 168, .22, { k: .55, c: [.6, .8, .7], add: 1 }),
    img('80C23554', 687, 198, .6, { c: BRONZE, rot: 48, sun: .15 }),
    ball('813350AB', 687, 198, 53, { cl: '813350AD', clouds: .12, c: [1, .6, .62], turn: -108, tilt: .35, lit: [.66, -.75], dark: .55, amb: .06, z: -.22, tint: [.1, .1, .1] }),
    img('813350C3', 687, 198, 1, { k: .595, c: [.74, 1, .88], sun: .22 }),
    rift('813350B9', 687, 198, { q: 1 })] },
  { id: 'neomuna', deep: .55, x: 511, y: 444, parts: [
    img('81335107', 511, 445, .55, { c: BRONZE, rot: 100, sun: .12 }), img('80C235DF', 511, 444, .55, { c: BRONZE, rot: 100, sun: .12 }), img('80C235E0', 511, 444, .7, { c: BRONZE, rot: -100, sun: .2 }),
    ball('813350EC', 511, 444, 117, { c: [.82, .72, .86], turn: 600, lit: [.56, -.83], dark: .3, amb: .1, z: -.5, tilt: .12, tint: [.1, .17, .25] }),
    img('813350F6', 511, 444, .75, { q: 1, c: [.45, .68, .9], sun: .12 }),
    img('813350F3', 511, 446, 1), img('813350F2', 447, 492, 1, { sway: 1 })] },
  { id: 'pallido-cuore', deep: .36, x: 960, y: 406, parts: [
    img('80C235C7', 960, 405, 1), img('80C2368B', 960, 404, .1, { k: .93, add: 1 }),
    img('80C23688', 960, 406, .97, { k: .905, c: [.92, .9, .94], fade: [436, 490] }), img('813350E0', 960, 555, .8, { sway: 1 }),
    img('813350C3', 960, 404, .9, { sun: .2 }), img('813350CA', 960, 408, .95, { k: .82, c: [.86, .3, .72] }),
    { tri: 1, t: '81335091', x: 960, y: 397, w: 49, h: 49, a: 1 }, img('813350CA', 960, 480, .1, { k: .8, add: 1 })] },
  { id: 'citta-sognante', deep: .18, x: 1385, y: 197, parts: [
    { disc: 1, x: 1385, y: 197, r: 60, c: [.09, .075, .2], a: .85, fade: [195, 262] },
    img('80C2364F', 1385, 197, 1, { k: .86, c: PALE, rot: 84, sun: .1 }), img('80C23528', 1385, 197, .4, { c: PALE, rot: 84, sun: .1 }), img('813350C3', 1385, 197, 1, { k: .68, c: [.95, .92, 1], sun: .06 }),
    img('813350BB', 1381, 288, 1),
    rift('813350BE', 1385, 180, { qx: 1 })] },
  { id: 'kepler', deep: .18, x: 1666, y: 265, parts: [
    img('813350D8', 1666, 265, .3, { q: 1, c: PALE, rot: -200, sun: .2 }), img('813350CA', 1625, 235, .22, { k: .95, c: [.1, .5, .38], add: 1 }),
    ball('813350CD', 1666, 265, 77, { c: [.6, .86, .68], swap: 1, turn: 164, tilt: 0, pitch: .44, lit: [-.66, -.75], dark: .5, amb: .02, z: -.24, tint: [.16, .1, .25] }),
    img('813350D4', 1666, 265, 1, { q: 1, k: .5, c: [.86, .55, .82], sun: .12 }), img('813350D6', 1666, 265, .6, { q: 1, k: .5, c: [.3, .9, .7], sun: .3 }),
    img('813350DB', 1666, 266, .72, { k: .76, add: .6, pulse: 3.1 })] },
  { id: 'eterno', deep: .36, x: 1276, y: 427, parts: [
    img('813350E4', 1276, 427, .95, { q: 1, c: [.5, .54, .86], flick: 1, fade: [432, 462] }), img('813350E2', 1276, 427, .28, { c: [.7, .72, 1], add: 1, flick: 2, fade: [436, 466] }),
    img('813350E6', 1276, 427, .7, { q: 1, c: [.7, .74, 1], fade: [440, 466] }), img('813350E8', 1276, 427, .85, { q: 1, c: [.66, .7, .96], fade: [440, 466] })] },
  { id: 'tronomondo', deep: .54, x: 1573, y: 462, parts: [
    img('813350CA', 1573, 440, .42, { k: 1.2, c: [.3, .32, .1] }),
    img('80C23658', 1573, 462, .95, { k: .83, c: [.98, .98, 1], fade: [478, 510] }),
    img('80C2365D', 1573, 462, 1, { k: .83 }), img('80C23652', 1573, 462, .3, { k: .83, fade: [462, 500] }),
    rift('8133510B', 1573, 410, { qx: 1 })] },
  { id: 'frontiera', deep: .54, x: 1574, y: 674, parts: [
    img('81335105', 1574, 674, .6, { q: 1, c: PALE, rot: 100, sun: -.18 }), img('80C2367B', 1574, 674, .2, { k: .64, c: BRONZE, rot: -500, sun: -.3 }),
    ball('813350FC', 1574, 674, 124, { cl: '813350FE', clouds: .75, c: [.74, .49, .46], turn: -145, tilt: 0, pitch: -.28, lit: [-.6, -.8], dark: .72, amb: .16, z: -.15, tint: [.12, .085, .09] }),
    img('81335104', 1574, 674, .75, { c: [.85, .32, .32] }), img('81335101', 1574, 674, .8, { q: 1, k: .344, c: [.92, .6, .32], sun: .06 })] },
  { id: 'luna', deep: .64, x: 323, y: 960, parts: [
    img('80C2366A', 312, 862), img('8133510F', 275, 766, .8),
    rift('81335112', 268, 847)] },
  { id: 'terra', deep: .65, parts: [
    { earth: 1, t: '80C2366E', cl: '80C23671', x: 960, y: 1760, r: 1040, a: 1 }] },
  { id: 'zme', deep: .9, x: 670, y: 731, parts: [
    { disc: 1, x: 670, y: 731, r: 51, c: [.42, .48, .56], a: .45 }, img('81335120', 670, 730), img('81335121', 670, 731, .9, { q: 1, c: PALE, rot: 90 }), img('81335115', 670, 731, .8, { q: 1, c: [.55, .62, .42] }),
    rift('813350B9', 670, 731, { q: 1 })] },
  { id: 'cosmodromo', deep: .9, x: 1249, y: 731, parts: [
    { disc: 1, x: 1249, y: 731, r: 51, c: [.55, .6, .7], a: .7 }, img('81335118', 1249, 731), img('81335119', 1249, 731, .55, { q: 1, c: PALE, rot: -90 }), img('81335115', 1249, 731, .7, { q: 1, c: [.8, .66, .6] }),
    rift('813350B9', 1249, 731, { q: 1 })] },
  { id: 'torre', deep: .9, x: 960, y: 687, parts: [
    img('80C2367B', 960, 688, .42, { c: PALE, rot: -100, fade: [660, 745] }), img('80C23682', 960, 687, 1, { k: .64, rot: 60 }), img('8133529E', 960, 687, 1, { k: .695 })] },
  { id: 'fascia', deep: 1, parts: [img('81335143', 960, 947, 1)] },
  { id: 'lato', deep: 0, parts: [img('80C236DA', 1830, 537, .55)] },
];

const VS = `#version 300 es
in vec2 p; uniform vec4 box; uniform vec2 spin; uniform vec4 view; out vec2 s0; out vec2 q;
void main() { s0 = p; vec2 d = p * box.zw; d = vec2(d.x * spin.x - d.y * spin.y, d.x * spin.y + d.y * spin.x); q = box.xy + d; gl_Position = vec4(q * view.xy + view.zw, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 s0; in vec2 q; out vec4 o;
uniform sampler2D tex, cloud; uniform vec4 box; uniform vec2 swap;
uniform int kind; uniform vec4 col, tint; uniform vec2 mir, off, fade; uniform vec3 light; uniform vec4 opt; uniform float add, time, sun, flick, px, pitch;
const float PI = 3.14159265;
vec3 turn(vec3 n, float a) { vec3 m = vec3(n.x * cos(a) + n.y * sin(a), n.y * cos(a) - n.x * sin(a), n.z); return vec3(m.x, m.y * cos(pitch) - m.z * sin(pitch), m.z * cos(pitch) + m.y * sin(pitch)); }
vec2 map(vec3 n, float spin) { return vec2(atan(n.x, n.z) / (2. * PI) + spin, .5 + asin(clamp(n.y, -1., 1.)) / PI); }
// Il bordo in cui la longitudine riparte da zero sbaglierebbe il livello di dettaglio: si danno i gradienti a mano.
vec4 wrap(sampler2D t, vec2 u) { vec2 v = vec2(fract(u.x + .5) - .5, u.y); vec2 a = dFdx(u), b = dFdx(v), c = dFdy(u), d = dFdy(v); return textureGrad(t, u, abs(a.x) < abs(b.x) ? a : b, abs(c.x) < abs(d.x) ? c : d); }
void main() {
  vec2 s = kind == 4 ? s0 * 1.35 : s0;
  float r = length(s), edge = 1. - smoothstep(1. - 1.5 * px, 1., r);
  vec4 c;
  if (kind == 0) {
    vec2 u = s;
    if (flick > 0.) u += vec2(sin(s.y * 9. + time * .9 * flick), cos(s.x * 7. - time * .7 * flick)) * .008;
    u = u * .5 + .5;
    if (mir.x > 0.) u.x = 1. - abs(u.x * 2. - 1.);
    if (mir.y > 0.) u.y = 1. - abs(u.y * 2. - 1.);
    c = texture(tex, u + off);
    c = vec4(c.rgb * col.rgb, c.a) * col.a;
    if (tint.w > 0.) c *= edge;
    if (sun != 0.) c *= mix(abs(sun), 1., smoothstep(-.6, .75, dot(normalize(q - box.xy), light.xy) * sign(sun))); // più acceso verso il Sole, o dal lato opposto
    if (flick > 0.) { float w = atan(s.y, s.x); c *= .84 + .16 * sin(w * 23. + sin(w * 7. + time * .12) * 2.) * sin(w * 11. - time * .15) + .06 * sin(time * .8 * flick); } // raggi della corona
  } else if (kind == 1) {
    if (r > 1.) discard;
    vec3 n = vec3(s, sqrt(max(0., 1. - r * r)));
    float l = dot(n, light), lit = opt.y + (1. - opt.y) * smoothstep(-.2, .95, l);
    vec3 k = vec3(1.);
    if (opt.w > 0.) { vec3 m = turn(n, opt.z); vec2 e = map(m, off.x); vec4 t = swap.x > 0. ? texture(tex, vec2(e.y, e.x)) : wrap(tex, e); k = t.rgb; if (off.y > 0.) { vec4 w = wrap(cloud, map(m, off.x * 1.18)); k = mix(k, vec3(1.), w.a * off.y); } }
    vec3 rgb = k * col.rgb * lit * 1.25 + tint.rgb * (1. - .6 * lit);
    c = vec4(rgb, 1.) * mix(opt.x, 1., smoothstep(.1, .6, lit)) * edge * col.a;
  } else if (kind == 2) {
    c = vec4(col.rgb, 1.) * col.a * edge * (.75 + .25 * r);
  } else if (kind == 3) {
    // Il portale: triangolo con la superficie viola ripetuta a caleidoscopio, che scorre verso il centro.
    float y = s.y * .5 + .5, side = y - abs(s.x), in1 = min(side * .447 * 2., 1. - y);
    if (in1 < -.02) discard;
    vec2 g = (s - vec2(0., .28)); float a = atan(g.y, g.x), d = length(g); a = abs(mod(a, PI / 4.) - PI / 8.);
    float go = d * (1. + .1 * cos(a * 8.)) + time * .065;
    vec3 p = texture(tex, vec2(a * .22 + .1, go * .5)).rgb, p2 = texture(tex, vec2(a * .5 * (.3 + d) + .6, go * 1.1 + .3)).rgb;
    float w = p.r * .6 + p2.r * .4;
    vec3 v = mix(vec3(.52, .24, .68), vec3(.95, .82, .98), smoothstep(.5, .74, w)); v = mix(v, vec3(.68, .6, .96), .5 * smoothstep(.0, .3, p2.b - p2.r - .18)); v = mix(v, vec3(.98, .74, .86), .55 * smoothstep(.55, .72, p.r) * exp(-d * 2.2));
    v = mix(v, vec3(.72, .26, .56), .8 - .8 * smoothstep(.0, .06, in1));
    c = vec4(v + .06 * exp(-d * 2.6), 1.) * smoothstep(-.02, .01, in1);
  } else {
    // La Terra: una grande sfera, con l'alba dietro la Torre e la notte in basso.
    float X = s.x * 1040., h = (r - 1.) * 1040., under = max(0., -h), up = max(0., h);
    float mid = exp(-pow(X / 330., 2.)), wide = exp(-pow(X / 470., 2.));
    vec3 cream = vec3(.74, .72, .65), dawn = vec3(.56, .3, .15), blue = vec3(.09, .27, .45);
    float a1 = exp(-up / 15.) * mix(.55, .97, mid) * wide, a2 = exp(-up / 46.) * .95 * mid, a3 = exp(-up / 130.) * exp(-pow(X / 520., 4.));
    vec4 air = vec4(blue * a3, a3 * .55); air = vec4(dawn * a2, a2) + air * (1. - a2); vec3 lip = mix(vec3(.3, .44, .58), cream, mid); air = vec4(lip * a1, a1) + air * (1. - a1);
    vec3 n = vec3(s, sqrt(max(0., 1. - r * r)));
    // La telecamera guarda l'Europa e il Nord Africa radenti all'orizzonte.
    float t = .3; vec3 m = vec3(n.x, n.y * cos(t) + n.z * sin(t), n.z * cos(t) - n.y * sin(t)); vec2 u = map(m, off.x);
    vec3 land = wrap(tex, u).rgb; float w = wrap(cloud, vec2(u.x + time * .0002, u.y)).r;
    float night = 1. - smoothstep(85., 250., under + abs(X) * .16), side = exp(-pow(X / 520., 4.));
    vec3 g = mix(mix(land, vec3(dot(land, vec3(.33))), .3) * .62 + vec3(.2, .22, .22), vec3(.8, .79, .74), w * .85);
    g = mix(g, mix(vec3(.46, .56, .62), cream, exp(-pow(X / 400., 2.))), min(1., 1.02 * exp(-under / 105.) + .06));
    float a = night * mix(.7, .95, wide) * side;
    float in0 = 1. - smoothstep(-2.5, .5, h);
    c = mix(air, vec4(g * a, a), in0) * col.a;
  }
  if (fade.y > 0.) c *= 1. - smoothstep(fade.x, fade.y, q.y);
  o = vec4(c.rgb, c.a * (1. - add));
}`;

// Carica i pezzi e restituisce { draw(secondi, stato), size(...) }, oppure null se manca qualcosa (WebGL o le immagini).
export async function createScene(canvas) {
  const list = await fetch('/direttore/pezzi.json').then(r => r.ok ? r.json() : null).catch(() => null);
  const gl = list && canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(sh)); return null; }
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const U = {}; for (let i = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(prog, i).name; U[n] = gl.getUniformLocation(prog, n); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(U.tex, 0); gl.uniform1i(U.cloud, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const all = SCENE.flatMap(g => g.parts), names = [...new Set(all.flatMap(p => [p.t, p.cl]).filter(Boolean))], tex = {};
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE), phone = matchMedia('(max-width: 860px)').matches;
  const ok = await Promise.all(names.map(async (n) => {
    if (!list[n]) return false;
    const im = new Image(); im.src = `/direttore/${n}.${list[n]}`;
    try { await im.decode(); } catch { return false; }
    let src = im; const lim = Math.min(max, phone ? 2048 : 4096), k = lim / Math.max(im.width, im.height);
    if (k < 1) { src = document.createElement('canvas'); src.width = im.width * k; src.height = im.height * k; src.getContext('2d').drawImage(im, 0, 0, src.width, src.height); }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const loop = all.some(p => (p.t === n || p.cl === n) && (p.ball || p.earth || p.tri || p.scroll)) ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, loop); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, loop);
    tex[n] = { t, w: im.width, h: im.height }; return true;
  }));
  if (ok.includes(false)) return null;

  let view = { s: 1, x: 0, y: 0 };
  const bind = (unit, n) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, n ? tex[n].t : null); };
  return {
    // w h della tela; il palco di 1920×1080 sta al centro, il cielo continua ai lati.
    size(w, h, dpr) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); gl.viewport(0, 0, canvas.width, canvas.height);
      const s = Math.min(w / W, h / H); view = { s, x: (w - W * s) / 2, y: (h - H * s) / 2, w, h, px: s * dpr };
    },
    // pan: spostamento con il puntatore. zoom: verso il pianeta scelto. distort: quello distorto. Come nel gioco, il pianeta puntato non cambia.
    draw(time, { pan = [0, 0], zoom = null, distort = null } = {}) {
      const { s, x, y, w, h, px } = view, z = zoom ? 1 + zoom.k * 1.6 : 1, S = s * z;
      gl.clearColor(.012, .014, .026, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(U.time, time);
      for (const g of SCENE) {
        const depth = g.deep, ox = (pan[0] * depth * s + x) * z + (zoom ? (zoom.x * s + x) * (1 - z) : 0), oy = (pan[1] * depth * s + y) * z + (zoom ? (zoom.y * s + y) * (1 - z) : 0);
        gl.uniform4f(U.view, 2 * S / w, -2 * S / h, 2 * ox / w - 1, 1 - 2 * oy / h);
        for (const p of g.parts) {
          if (p.rift && distort !== g.id) continue;
          const T = p.t && tex[p.t], k = p.k || 1, cx = p.x, cy = p.y;
          const kind = p.ball ? 1 : p.disc ? 2 : p.tri ? 3 : p.earth ? 4 : 0;
          let bw = kind === 3 ? p.w : p.r, bh = kind === 3 ? p.h : bw;
          if (kind === 0) { bw = T.w * k * (p.q || p.qx ? 1 : .5); bh = T.h * k * (p.q ? 1 : .5); }
          if (kind === 4) bw = bh = p.r * 1.35;
          const sway = p.sway ? Math.sin(time * .16 + p.x) * 5 : 0, a = p.rot ? time / p.rot * 6.28318 : 0;
          gl.uniform1i(U.kind, kind); gl.uniform4f(U.box, cx + sway, cy, bw, bh); gl.uniform2f(U.spin, Math.cos(a), Math.sin(a));
          const c = p.c || WHITE; gl.uniform4f(U.col, c[0], c[1], c[2], (p.a ?? 1) * (p.pulse ? 1.1 + .15 * Math.sin(time / p.pulse * 6.28318) : 1));
          gl.uniform2f(U.mir, p.q || p.qx ? 1 : 0, p.q ? 1 : 0); gl.uniform1f(U.add, p.add || 0); gl.uniform1f(U.sun, p.sun || 0); gl.uniform1f(U.flick, p.flick || 0); gl.uniform2f(U.swap, p.swap || 0, 0);
          gl.uniform2f(U.fade, ...(p.fade || [0, 0])); gl.uniform1f(U.px, 1 / Math.max(1, bw * px));
          let [lx, ly] = p.lit || [SUN[0] - p.x, SUN[1] - p.y]; const n = Math.hypot(lx, ly) || 1, lz = p.z || 0, f = Math.sqrt(1 - lz * lz); gl.uniform3f(U.light, lx / n * f, ly / n * f, lz);
          const t = p.tint || [0, 0, 0]; gl.uniform4f(U.tint, t[0], t[1], t[2], p.round || 0);
          if (kind === 1) { gl.uniform4f(U.opt, p.dark ?? 1, p.amb || 0, p.tilt ?? .2, T ? 1 : 0); gl.uniform1f(U.pitch, p.pitch || 0); gl.uniform2f(U.off, -time / (p.turn || 1e9) % 1, p.clouds || 0); }
          else gl.uniform2f(U.off, kind === 4 ? .53 + Math.sin(time / 240) * .04 : p.scroll ? time / p.scroll % 1 : 0, 0);
          bind(0, p.t); bind(1, p.cl); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
    },
    free() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
