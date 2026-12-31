// Pagina Estetica: #/s/estetica è la galleria (una sala per categoria), #/s/estetica/navi la mappa di una categoria.
// Restano come proposte #/w/est-pannelli (come Armi) e #/w/est-ventaglio (come Sottoclassi).
import { progress, markOwned } from './collections-mode.js';
import { viewMap } from './look-map.js';

const T = 'DestinyInventoryItemDefinition';
// kind dice che immagini ha la categoria: shot = foto grande, swatch = colori, banner = fascia, emote = solo icona su oro.
const CATS = [
  { id: 'spettri', name: 'Spettri', q: { tab: 'spettri', typeName: 'Involucro di Spettro' }, kind: 'shot', color: '#5b9dff', say: 'Un involucro nuovo per chi ti segue ovunque.',
    pick: ['443190218', '4031340274', '3775649487', '2680833851', '3733702441', '527607309'] },
  { id: 'astori', name: 'Astori', q: { tab: 'navi', typeName: 'Veicolo' }, kind: 'shot', color: '#ff5a9d', say: 'Per attraversare un pianeta senza passare inosservati.',
    pick: ['166080283', '3268592500', '1522633035', '3397132454', '2862488832', '1853085236'] },
  { id: 'navi', name: 'Navi', fem: true, q: { tab: 'navi', typeName: 'Nave' }, kind: 'shot', color: '#7cc8ff', say: 'Quello che si vede di te in orbita, fra una missione e l’altra.',
    pick: ['1165452712', '156845152', '430387802', '1966562412', '965145929', '1018723386'] },
  { id: 'decori', name: 'Decori', q: { tab: 'ornamenti' }, kind: 'shot', color: '#c286f2', say: 'La stessa arma o armatura, con un altro aspetto.',
    pick: ['2014761391', '1351606481', '3549553800', '301177215', '3303992972', '1970437989'] },
  { id: 'shader', name: 'Shader', q: { tab: 'shader', typeName: 'Shader' }, kind: 'swatch', color: '#4fe0b6', say: 'I colori da dare a ogni pezzo dell’equipaggiamento.',
    pick: ['2596352870', '87646118', '566732136', '2068046138', '1869315391', '2959387570'] },
  { id: 'emblemi', name: 'Emblemi', q: { tab: 'emblemi' }, kind: 'banner', color: '#ff7a68', say: 'La fascia dietro al tuo nome.',
    pick: ['4167011115', '1784442060', '2133500861', '1885107795', '4099900663', '2962058736', '1918663077', '1985773545', '3735294183', '769740915'] },
  { id: 'emote', name: 'Emote', fem: true, q: { tab: 'emote' }, kind: 'emote', color: '#e5c242', say: 'Per salutare, ballare o festeggiare dopo il boss.',
    pick: ['3233781546', '122185975', '4034060602', '1479573077', '339904227', '530754878'] },
  // Solo nella galleria: le altre due proposte sono disegnate per sette categorie.
  { id: 'finali', name: 'Mosse finali', only: 'est-galleria', q: { tab: 'finali' }, kind: 'finisher', color: '#9a7cff', say: 'L’ultimo colpo, quando il nemico è già quasi a terra.',
    pick: ['421047309', '637391773', '2495830694', '2163010787', '3431752854', '1391246437', '2842683239', '529541453', '2153662578', '3298761640', '1636358075', '3401563735', '1789308521', '3298761642', '2878428802', '323063799'] },
  // Solo mappa: ci si arriva dalla sala di Spettri e di Navi, o dal menu delle mappe.
  { id: 'ologrammi', name: 'Spettrologrammi', only: 'est-mappa', q: { tab: 'spettri', typeName: 'Spettrologramma' }, kind: 'icon', color: '#5fd7ff', pick: [] },
  { id: 'transmat', name: 'Effetti transmat', only: 'est-mappa', q: { tab: 'navi', typeName: 'Effetto transmat' }, kind: 'icon', color: '#8fb4ff', pick: [] },
];
const cat = (id) => CATS.find(c => c.id === id);
const VIEWS = { 'est-pannelli': pannelli, 'est-ventaglio': ventaglio, 'est-galleria': galleria };
export const isLookIdea = (v) => v in VIEWS;
export const lookName = (id) => cat(id).name;
export const isLook = (id) => !!cat(id);
// Categoria che corrisponde a scheda e tipo del vecchio elenco. Un tipo senza mappa propria (es. "Decoro arma") non ne ha.
export const lookFor = (tab, type) => (type ? CATS.find(c => c.q.typeName === type) : CATS.find(c => c.q.tab === tab && (tab !== 'navi' || c.id === 'navi')))?.id;

const kept = new Map();
const once = (key, make) => { if (!kept.has(key)) { const p = make(); kept.set(key, p); p.catch(() => kept.delete(key)); } return kept.get(key); };

export const viewLookMap = (id, ctx) => viewMap({ ...ctx, swatch }, cat(id), CATS);

export async function viewLookIdea(view, ctx) {
  const { api, img } = ctx;
  const item = (id) => once(`i${id}`, async () => {
    const { def } = await api(`def/${T}/${id}`);
    return { id, name: def.displayProperties.name, type: def.itemTypeDisplayName, flavor: def.flavorText || '', icon: img(def.displayProperties.icon), shot: img(def.screenshot), band: img(def.secondarySpecial) };
  });
  const rows = (c, p = {}) => once(`r${c.id}${JSON.stringify(p)}`, async () => {
    const { rows, total } = await api(`section/estetica?${new URLSearchParams({ ...c.q, limit: 60, ...p })}`);
    return { total, rows: rows.map(r => ({ id: r.id, name: r.name, type: r.type_name, icon: img(r.icon), shot: img(r.image) })) };
  });
  const load = async (c) => ({ ...c, items: await Promise.all(c.pick.map(item)), n: (await rows(c)).total });
  const more = (c) => `${ctx.base || '#/s/estetica'}/${c.id}`;
  const cats = await Promise.all(CATS.filter(c => !c.only || c.only === view).map(load));
  if (ctx.stale()) return;
  await VIEWS[view]({ ...ctx, cats, rows, more, link: (i) => ctx.defLink(T, i.id) });
}

// ---------- colori presi dalle immagini ----------
const pixels = (src, w, h) => new Promise((ok, no) => {
  const im = new Image(); im.crossOrigin = 'anonymous'; im.onerror = no;
  im.onload = () => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); ok(g.getImageData(0, 0, w, h).data); };
  im.src = src;
});
function hsl(r, g, b) {
  const x = Math.max(r, g, b) / 255, n = Math.min(r, g, b) / 255, d = x - n, l = (x + n) / 2;
  const R = r / 255, G = g / 255, B = b / 255;
  const h = !d ? 0 : x === R ? ((G - B) / d + 6) % 6 : x === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l, d };
}
// La tinta più viva dell'immagine, portata a una luminosità leggibile.
const tone = (src, spare) => once(`t${src}`, async () => {
  const p = await pixels(src, 64, 36), bins = Array(24).fill(0);
  for (let i = 0; i < p.length; i += 4) { const c = hsl(p[i], p[i + 1], p[i + 2]); if (c.d > .16) bins[Math.floor(c.h / 15) % 24] += c.d * c.d; }
  const top = bins.indexOf(Math.max(...bins));
  return bins[top] > .5 ? `hsl(${top * 15 + 7} 82% 66%)` : spare;
}).catch(() => spare);
// I colori di uno shader: sinistra, alto, destra, basso e rombo al centro.
export const swatch = (src) => once(`s${src}`, async () => {
  const p = await pixels(src, 12, 12), at = (x, y) => { const i = (y * 12 + x) * 4; return [p[i], p[i + 1], p[i + 2]]; };
  const c = [at(0, 6), at(6, 0), at(11, 6), at(6, 11), at(6, 6)];
  // Per l'ordine sulla parete conta la tinta che occupa più spazio in tutta l'immagine, non il punto più acceso.
  const bins = Array.from({ length: 24 }, () => ({ w: 0, h: 0 }));
  let light = 0;
  let accent = c[4], chroma = .12;
  for (let i = 0; i < p.length; i += 4) {
    const color = hsl(p[i], p[i + 1], p[i + 2]), bin = bins[Math.floor(color.h / 15) % 24];
    bin.w += color.d; bin.h += color.d * color.h; light += color.l;
    const x = i / 4 % 12, y = Math.floor(i / 48);
    // Include the colored ring in the detail palette without using it to order the gallery.
    if (x >= 2 && x <= 9 && y >= 2 && y <= 9 && color.d > chroma) {
      accent = at(x, y); chroma = color.d;
    }
  }
  const top = bins.reduce((a, b) => (b.w > a.w ? b : a)), n = p.length / 4;
  const sort = { h: top.w ? top.h / top.w : 0, d: top.w / n, l: light / n };
  const vivid = c.map(v => ({ v, ...hsl(...v) })).sort((a, b) => b.d - a.d)[0];
  const hex = [...c.slice(0, 4), accent].map(rgb => '#' + rgb.map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase());
  return { css: c.map(v => `rgb(${v})`), hex, h: vivid.h, d: vivid.d, l: vivid.l, sort, main: vivid.d > .12 ? `hsl(${Math.round(vivid.h)} ${Math.round(Math.min(.9, vivid.s) * 100)}% 62%)` : '#dfe8f3' };
}).catch(() => ({ css: Array(5).fill('#334'), h: 0, d: 0, l: .2, sort: { h: 0, d: 0, l: .2 }, main: '#dfe8f3' }));
const vars = (s) => s.css.map((c, i) => `--c${i}:${c}`).join(';');

// ---------- 1. pannelli ----------
async function pannelli({ $app, esc, fmt, cats, rows, more, link, ARROW, stale }) {
  const [sh, em] = await Promise.all([rows(cat('shader')), rows(cat('emote'), { tier: 6 })]);
  if (stale()) return;
  const fill = (list, n) => Array.from({ length: n }, (_, i) => list[i % list.length]);
  const art = (c) => {
    if (c.kind === 'shot') return `<img class="we-art" src="${c.items[0].shot}" alt="" style="--dx:-14cqw">`;
    const src = c.kind === 'swatch' ? fill(sh.rows, 110).map(r => r.icon) : c.kind === 'emote' ? fill(em.rows, 77).map(r => r.icon) : c.items.map(i => i.band);
    return `<div class="lk-tiles ${c.kind}" aria-hidden="true"><div>${src.map(s => `<img src="${s}" alt="">`).join('')}</div></div>`;
  };
  $app.innerHTML = `<div class="wx we lk lk-p"><header class="wx-top"><h1>Estetica</h1>
      <form><input type="search" name="q" placeholder="Cerca un oggetto" aria-label="Cerca un oggetto"></form><a class="wx-all" href="#/s/estetica/componi">Tutta l’estetica</a></header>
    <div class="we-row">${cats.map((c, i) => `<section class="we-p ${i ? '' : 'on'}" style="--el:${c.color}">${art(c)}
      <button class="we-tab" type="button" aria-expanded="${!i}"><b>${c.name}</b></button>
      <div class="we-in"><div class="we-title"><h2><a href="${more(c)}">${c.name}</a></h2></div><p class="we-say">${c.say}</p>
        <div class="we-rack">${c.items.slice(0, 6).map(x => `<a class="${c.kind === 'shot' ? '' : 'sq'}" href="${link(x)}"><img class="in" src="${x.shot || x.icon}" alt=""><span><b>${esc(x.name)}</b><small>${esc(x.type)}</small></span></a>`).join('')}</div>
        <a class="we-more" href="${more(c)}">Esplora ${fmt(c.n)} ${c.name.toLowerCase()} ${ARROW}</a></div></section>`).join('')}</div></div>`;
  const panels = [...$app.querySelectorAll('.we-p')];
  const open = (p) => panels.forEach(x => { x.classList.toggle('on', x === p); x.querySelector('.we-tab').setAttribute('aria-expanded', x === p); });
  let timer;
  panels.forEach(p => {
    p.querySelector('.we-tab').onclick = () => { open(p); p.querySelector('.we-title a').focus({ preventScroll: true }); };
    p.onpointerenter = (e) => { clearTimeout(timer); if (e.pointerType === 'mouse') timer = setTimeout(() => open(p), 160); };
    p.onpointerleave = () => clearTimeout(timer);
  });
  const form = $app.querySelector('form');
  form.onsubmit = (e) => { e.preventDefault(); location.hash = `#/s/estetica?${new URLSearchParams({ tab: 'tutto', q: form.q.value.trim() })}`; };
}

// ---------- 2. ventaglio ----------
async function ventaglio({ $app, esc, fmt, cats, rows, more, link, ARROW, stale }) {
  $app.innerHTML = `<div class="wx lk lk-v"><section class="ev"><nav class="ev-cats" aria-label="Categoria">${cats.map(c => `<button type="button" data-c="${c.id}">${c.name}</button>`).join('')}</nav>
      <div class="ev-name" aria-live="polite"></div><div class="ev-fan" role="group" aria-label="Oggetti in vetrina"></div><button type="button" class="ev-more">Vedi gli altri</button></section>
    <section class="ev-rest"></section></div>`;
  const root = $app.querySelector('.lk-v'), stage = root.querySelector('.ev'), fan = root.querySelector('.ev-fan'), name = root.querySelector('.ev-name'), rest = root.querySelector('.ev-rest');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let c, turn = 0, timer;
  const paint = async (x) => c.kind === 'swatch' ? swatch(x.icon).then(s => ({ el: s.main, vars: vars(s) })) : { el: c.kind === 'emote' ? c.color : await tone(c.kind === 'banner' ? x.band : x.shot, c.color), vars: '' };

  async function show(x) {
    const mine = ++turn, kind = c.kind, look = await paint(x);
    if (mine !== turn || !root.isConnected) return;
    root.style.setProperty('--el', look.el);
    fan.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === x.id));
    const old = [...stage.querySelectorAll('.ev-bg')];
    const bg = document.createElement('div');
    bg.className = `ev-bg ${kind}`; bg.style.cssText = `--el:${look.el};${look.vars}`;
    bg.innerHTML = kind === 'shot' ? `<img class="shot" src="${x.shot}" alt="">` : kind === 'swatch' ? '<div class="lk-sw"></div>'
      : kind === 'banner' ? `<img class="soft" src="${x.band}" alt=""><img class="strip" src="${x.band}" alt="">` : `<img class="fig" src="${x.icon}" alt="">`;
    // In coda ai fondali: a parità di z-index l'ultimo sta davanti e copre il precedente mentre appare.
    if (old.length) old.at(-1).after(bg); else stage.prepend(bg);
    setTimeout(() => old.forEach(o => o.remove()), 750);
    name.innerHTML = `<h1>${esc(x.name)}</h1><p>${esc(x.flavor || c.say)}</p><a href="${link(x)}">Apri la scheda ${ARROW}</a>`;
  }

  async function choose(next) {
    c = next; clearTimeout(timer);
    const items = c.items.slice(0, 6);
    root.querySelectorAll('.ev-cats button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c.id));
    fan.innerHTML = items.map((x, i) => `<button type="button" class="ev-card ${c.kind}" data-id="${x.id}" aria-label="${esc(x.name)}" aria-pressed="${!i}" style="--o:${i - 2.5};--el:${c.color}"><span>${
      c.kind === 'shot' ? `<img class="shot" src="${x.shot}" alt="">` : c.kind === 'swatch' ? '<i class="lk-sw"></i>' : c.kind === 'banner' ? `<img class="band" src="${x.band}" alt=""><img class="ico" src="${x.icon}" alt="">` : `<img class="ico" src="${x.icon}" alt="">`}<b>${esc(x.name)}</b></span></button>`).join('');
    fan.querySelectorAll('button').forEach((b, i) => {
      const x = items[i], on = () => b.getAttribute('aria-pressed') === 'true';
      paint(x).then(l => { b.style.cssText += `;--el:${l.el};${l.vars}`; });
      b.onpointermove = (e) => { if (e.pointerType === 'mouse' && !on() && !timer) timer = setTimeout(() => { timer = 0; show(x); }, 90); };
      b.onpointerleave = () => { clearTimeout(timer); timer = 0; };
      b.onclick = () => { if (!on()) show(x); };
    });
    timer = 0;
    show(items[0]);
    const mine = c, r = await rows(c);
    if (mine !== c || stale()) return;
    const list = r.rows.filter(x => !c.pick.includes(x.id)).slice(0, c.kind === 'shot' ? 8 : 20);
    rest.innerHTML = `<header class="lk-h"><h2>${c.fem ? 'Altre' : 'Altri'} ${c.name.toLowerCase()}</h2><a href="${more(c)}">Vedi tutto (${fmt(c.n)})</a></header>`
      + (c.kind === 'shot' ? `<div class="wl-out"><div class="wl-wall">${list.map(x => `<a class="wl-gun" href="${link(x)}"><img class="art" loading="lazy" src="${x.shot}" alt=""><span class="wl-tag"><b>${esc(x.name)}</b><span><span>${esc(x.type)}</span></span></span></a>`).join('')}</div></div>`
        : `<div class="lk-icons">${list.map(x => `<a href="${link(x)}"><img loading="lazy" src="${x.icon}" alt=""><span>${esc(x.name)}</span></a>`).join('')}</div>`);
  }
  root.querySelector('.ev-cats').onclick = (e) => { const b = e.target.closest('button'); if (b) choose(cats.find(x => x.id === b.dataset.c)); };
  root.querySelector('.ev-more').onclick = () => rest.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' });
  choose(cats.find(x => x.id === 'navi'));
}

// ---------- 3. galleria ----------
async function galleria({ $app, esc, fmt, cats, rows, more, link, ARROW, stale, own }) {
  const by = Object.fromEntries(cats.map(c => [c.id, c]));
  const [all, emo, fin, ...shelves] = await Promise.all([rows(cat('shader'), { limit: 500 }), rows(cat('emote'), { tier: 6 }), rows(cat('finali'), { tier: 5, limit: 150 }), ...['navi', 'astori', 'decori'].map(id => rows(cat(id), { tier: 6 }))]);
  const tail = await rows(cat('shader'), { limit: 500, offset: 500 });
  if (stale()) return;
  const shaders = [...new Map([...all.rows, ...tail.rows].map(s => [s.id, s])).values()];
  const also = (c) => { const x = cat({ spettri: 'ologrammi', navi: 'transmat' }[c.id]); return x ? `<a class="lk-also" href="${more(x)}">${x.name}</a>` : ''; };
  const head = (c, text) => `<header class="lk-h"><h2>${c.name}</h2><p>${text || c.say}</p>${also(c)}<a href="${more(c)}">Vedi tutto</a></header>`;
  const shelf = (c, list) => {
    const seen = new Set(c.pick), items = [...c.items, ...list.rows.filter(r => !seen.has(r.id))].slice(0, 12);
    return `<section class="ws-shelf eg-room" id="eg-${c.id}" style="--el:${c.color}"><div class="ws-say"><h2>${c.name}</h2><p>${c.say}</p><p><a href="${more(c)}">Vedi tutto</a>${also(c)}</p>
      <div class="ws-nav"><button type="button" data-dir="-1" aria-label="Indietro">${ARROW}</button><button type="button" data-dir="1" aria-label="Avanti">${ARROW}</button></div></div>
      <div class="ws-rail">${items.map(g => `<a class="ws-gun" href="${link(g)}"><img class="art" loading="lazy" src="${g.shot}" alt=""><span class="ws-tag"><b>${esc(g.name)}</b><span>${esc(g.type)}</span></span></a>`).join('')}</div></section>`;
  };
  // Una diapositiva per categoria: foto grande, oppure un muro fatto con le sue immagini.
  const fill = (list, n) => Array.from({ length: n }, (_, i) => list[i % list.length]);
  const slide = (c) => {
    const src = { swatch: () => fill(shaders, 289).map(x => x.icon), emote: () => fill([...c.items, ...emo.rows], 170).map(x => x.icon), finisher: () => fill(fin.rows, 190).map(x => x.icon), banner: () => c.items.map(x => x.band) }[c.kind]?.();
    return `<div class="eg-slide ${c.kind}" data-s="${c.id}" aria-hidden="true">${src ? `<div>${src.map(x => `<img src="${x}" alt="">`).join('')}</div>` : `<img src="${c.items[0].shot}" alt="">`}</div>`;
  };
  // Con l'accesso ogni categoria dice quante ne hai; per filtrarle c'è la sua mappa.
  const have = (c) => { const n = own && (c.q.typeName ? own.by.type?.[c.q.typeName] : own.by.tab?.[c.q.tab]); return n ? `${fmt(n[0])}/${fmt(n[1])}` : fmt(c.n); };
  const spots = [['50%', '50%', '30vw'], ['26%', '40%', '22vw'], ['75%', '42%', '22vw'], ['9%', '62%', '17vw'], ['92%', '64%', '17vw']];
  const order = ['shader', 'spettri', 'navi', 'astori', 'decori', 'emblemi', 'emote', 'finali'];
  $app.innerHTML = `<div class="wx lk lk-g">
    <section class="eg-open" aria-roledescription="carosello" aria-label="Categorie di Estetica">${order.map(id => slide(by[id])).join('')}
      <div class="eg-title"><h1>Estetica</h1>${own ? progress(own, fmt) : ''}
        <a class="eg-list" href="#/s/estetica/componi">Lista cosmetici ${ARROW}</a>
        <div class="eg-ctl"><button type="button" data-go="-1" aria-label="Precedente">${ARROW}</button><button type="button" class="eg-pause" aria-label="Ferma il carosello"><i></i></button><button type="button" data-go="1" aria-label="Successiva">${ARROW}</button></div></div><p></p>
      <nav class="eg-idx" aria-label="Categorie">${order.map(id => `<button type="button" data-to="${id}" style="--el:${by[id].color}">${by[id].name}<small>${have(by[id])}</small><i></i></button>`).join('')}</nav></section>
    <section class="eg-room eg-sh" id="eg-shader" style="--el:${by.shader.color}">${head(by.shader, 'Tutti in fila per colore. Passa sulla parete per scoprirli, clicca per fermarne uno.')}
      <div class="eg-spec wait" role="group" aria-label="Parete degli shader"></div>
      <div class="eg-say"><img class="eg-now" alt=""><div class="eg-who" aria-live="polite"></div><form role="search"><input type="search" placeholder="Cerca uno shader" aria-label="Cerca uno shader"></form></div></section>
    <section class="eg-room" id="eg-spettri" style="--el:${by.spettri.color}">${head(by.spettri)}<div class="eg-ghosts">${by.spettri.items.slice(0, 5).map((x, i) => `<a href="${link(x)}" style="--x:${spots[i][0]};--y:${spots[i][1]};--w:${spots[i][2]};--i:${i}"><img src="${x.shot}" alt=""><b>${esc(x.name)}</b></a>`).join('')}</div></section>
    <div class="ws">${['navi', 'astori', 'decori'].map((id, i) => shelf(by[id], shelves[i])).join('')}</div>
    <section class="eg-room" id="eg-emblemi" style="--el:${by.emblemi.color}">${head(by.emblemi)}<div class="eg-bans">${by.emblemi.items.map(x => `<a href="${link(x)}"><img class="band" src="${x.band}" alt=""><img class="ico" src="${x.icon}" alt=""><b>${esc(x.name)}</b></a>`).join('')}</div></section>
    <section class="eg-room eg-gold" id="eg-emote">${head(by.emote)}<div class="eg-emo">${[...by.emote.items, ...emo.rows.filter(r => !by.emote.pick.includes(r.id))].slice(0, 33).map(x => `<a href="${link(x)}"><img loading="lazy" src="${x.icon}" alt="">${esc(x.name)}</a>`).join('')}</div></section>
    <section class="eg-room eg-fin" id="eg-finali" style="--el:${by.finali.color}">${head(by.finali)}${[0, 8].map(n => `<div class="eg-cut">${by.finali.items.slice(n, n + 8).map(x => `<a href="${link(x)}"><img loading="lazy" src="${x.icon}" alt=""><b>${esc(x.name)}</b></a>`).join('')}</div>`).join('')}</section></div>`;
  const root = $app.querySelector('.lk-g'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  markOwned(root, own);
  root.querySelector('.eg-idx').onclick = (e) => { const b = e.target.closest('button'); if (b) root.querySelector(`#eg-${b.dataset.to}`).scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' }); };
  carousel(root.querySelector('.eg-open'), order.map(id => by[id]));
  root.querySelectorAll('.ws-nav button').forEach(b => { b.onclick = () => { const r = b.closest('.ws-shelf').querySelector('.ws-rail'); r.scrollBy({ left: b.dataset.dir * r.clientWidth * .7, behavior: calm.matches ? 'auto' : 'smooth' }); }; });

  // Senza await: la pagina si apre subito e la parete si accende quando i colori sono pronti.
  Promise.all(shaders.map(async x => ({ ...x, look: await swatch(x.icon) }))).then(looks => { if (root.isConnected) wall(root.querySelector('.eg-sh'), looks, { esc, link, ARROW }); });
}

// La linea sotto la categoria attiva è anche l'orologio: quando finisce di riempirsi si passa alla prossima.
export function carousel(box, list) {
  const tabs = [...box.querySelectorAll('.eg-idx button')], slides = [...box.querySelectorAll('.eg-slide')], text = box.querySelector(':scope > p'), pause = box.querySelector('.eg-pause');
  let at = -1, downX = null;
  const show = (i) => {
    const next = (i + list.length) % list.length;
    if (next === at) return;
    at = next;
    slides.forEach((x, n) => x.classList.toggle('on', n === at));
    tabs.forEach((x, n) => { x.classList.toggle('on', n === at); });
    text.textContent = list[at].say;
  };
  box.querySelector('.eg-idx').addEventListener('animationend', (e) => { if (e.target.matches('.on i')) show(at + 1); });
  box.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => show(at + Number(b.dataset.go)); });
  pause.onclick = () => { const off = box.classList.toggle('still'); pause.setAttribute('aria-label', off ? 'Avvia il carosello' : 'Ferma il carosello'); };
  tabs.forEach((b, i) => { b.onpointerenter = (e) => { if (e.pointerType === 'mouse') show(i); }; b.onfocus = () => { if (b.matches(':focus-visible')) show(i); }; });
  box.onpointerdown = (e) => { downX = e.pointerType === 'touch' ? e.clientX : null; };
  box.ontouchend = (e) => { const d = downX === null ? 0 : e.changedTouches[0].clientX - downX; downX = null; if (Math.abs(d) > 50) show(at + (d < 0 ? 1 : -1)); };
  // Fuori dallo schermo si ferma.
  new IntersectionObserver(([e]) => box.classList.toggle('away', !e.isIntersecting)).observe(box);
  show(0);
}

// Parete degli shader: ogni colonna è una fetta di tinta, dal chiaro in alto allo scuro in basso.
// Sotto il puntatore i tasselli si gonfiano; un clic ne ferma uno e la barra in basso resta sui suoi colori.
function wall(room, looks, { esc, link, ARROW }) {
  const grid = room.querySelector('.eg-spec'), bar = room.querySelector('.eg-say'), who = bar.querySelector('.eg-who'), find = bar.querySelector('input');
  const cols = Math.max(12, Math.round(room.clientWidth / 56)), rowsN = Math.ceil(looks.length / cols);
  const vivid = looks.filter(x => x.look.sort.d > .035).sort((a, b) => a.look.sort.h - b.look.sort.h), grey = looks.filter(x => x.look.sort.d <= .035).sort((a, b) => b.look.sort.l - a.look.sort.l);
  const sorted = [...vivid, ...grey], out = [];
  for (let i = 0; i < sorted.length; i += rowsN) out.push(...sorted.slice(i, i + rowsN).sort((a, b) => b.look.sort.l - a.look.sort.l));
  grid.style.setProperty('--rows', rowsN);
  grid.innerHTML = out.map((x, i) => `<button type="button" data-i="${i}" data-id="${x.id}" tabindex="-1" aria-pressed="false" aria-label="${esc(x.name)}"><img src="${x.icon}" alt="" draggable="false"></button>`).join('');
  grid.classList.remove('wait');
  const tiles = [...grid.children];
  let pinned = -1, shown = -1, big = [];

  const tell = (i) => {
    if (i === shown) return;
    shown = i;
    const x = out[i];
    bar.querySelector('.eg-now').src = x.icon;
    room.style.setProperty('--el', x.look.main);
    who.innerHTML = `<b>${esc(x.name)}</b><a href="${link(x)}">Apri la scheda ${ARROW}</a>`;
  };
  const flat = () => { big.forEach(t => t.style.removeProperty('--s')); big = []; };
  const swell = (i) => {
    flat();
    const c = Math.floor(i / rowsN), r = i % rowsN;
    for (let x = Math.max(0, c - 3); x <= Math.min(cols - 1, c + 3); x++) for (let y = Math.max(0, r - 3); y <= Math.min(rowsN - 1, r + 3); y++) {
      const t = tiles[x * rowsN + y], k = 1 - Math.hypot(x - c, y - r) / 3.4;
      if (t && k > 0) { t.style.setProperty('--s', (1 + k * k * 1.15).toFixed(2)); big.push(t); }
    }
  };
  const pin = (i) => {
    const same = i === pinned;
    tiles[pinned]?.setAttribute('aria-pressed', 'false');
    pinned = same ? -1 : i;
    if (!same) tiles[i].setAttribute('aria-pressed', 'true');
    tiles.forEach(t => { t.tabIndex = -1; }); tiles[i].tabIndex = 0;
    tell(i);
  };
  grid.onpointerover = (e) => { const t = e.target.closest('button'); if (!t || e.pointerType === 'touch') return; swell(+t.dataset.i); tell(+t.dataset.i); };
  grid.onpointerleave = () => { flat(); if (pinned >= 0) tell(pinned); };
  grid.onclick = (e) => { const t = e.target.closest('button'); if (t) pin(+t.dataset.i); };
  // Un solo passo di tabulazione per tutta la parete, poi si gira con le frecce.
  grid.onkeydown = (e) => {
    const i = tiles.indexOf(document.activeElement), to = i + ({ ArrowUp: -1, ArrowDown: 1, ArrowLeft: -rowsN, ArrowRight: rowsN }[e.key] || 0);
    if (i < 0 || to === i || !tiles[to]) return;
    e.preventDefault(); tiles[i].tabIndex = -1; tiles[to].tabIndex = 0; tiles[to].focus(); swell(to); tell(to);
  };
  grid.onfocusout = (e) => { if (!grid.contains(e.relatedTarget)) flat(); };
  const search = () => {
    const q = find.value.trim().toLowerCase(), hits = out.map((x, i) => (x.name.toLowerCase().includes(q) ? i : -1)).filter(i => i >= 0);
    grid.classList.toggle('found', !!q);
    tiles.forEach((t, i) => t.classList.toggle('hit', !!q && hits.includes(i)));
    if (q && hits.length) tell(hits[0]);
    else if (q) { shown = -1; who.innerHTML = '<b>Nessuno shader con questo nome</b>'; }
  };
  find.oninput = search;
  bar.querySelector('form').onsubmit = (e) => { e.preventDefault(); search(); };
  const first = Math.max(0, out.findIndex(x => x.id === '2068046138'));
  tiles[first].tabIndex = 0; tell(first);
}
