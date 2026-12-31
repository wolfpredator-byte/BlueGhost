// Componi, Per stagione e Da sbloccare leggono api/cosmetics.
import { swatch } from './look-ideas.js';

const T = 'DestinyInventoryItemDefinition';
const MODES = [['est-componi', 'Componi'], ['est-stagioni', 'Per stagione'], ['est-caccia', 'Da sbloccare']];
const VIEWS = { 'est-componi': compose, 'est-stagioni': seasons, 'est-caccia': hunt };
export const isCosmo = (v) => Object.hasOwn(VIEWS, v);
export const cosmoUrl = (view, params) => {
  const query = params?.toString();
  return `#/s/estetica/${view.slice(4)}${query ? '?' + query : ''}`;
};
// Senza accesso la terza pagina non parla di sblocchi: dice solo dove si ottiene ogni cosa.
function cosmoNav(view, own) {
  return `<nav class="cm-modes" aria-label="Modalità estetica">${MODES.map(([id, label]) =>
    `<a href="${cosmoUrl(id)}" ${id === view ? 'aria-current="page"' : ''}>${id === 'est-caccia' && !own.has ? 'Dove si ottiene' : label}</a>`).join('')}</nav>`;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let bank = null, mine = null, tints = null;

async function load(api, img) {
  bank ||= api('cosmetics').then(d => ({
    ...d,
    items: d.items.map(([id, name, type, tab, tier, cls, icon, big, mark, from, src]) => {
      const full = (p) => (p ? img(p.startsWith('/') ? p : d.icons + p) : '');
      const kind = tab === 'emblemi' ? 'band' : big ? 'shot' : 'icon';
      return { id, name, type, tab, tier, cls, icon: full(icon), big: full(big), mark, from, src, kind };
    }),
  })).catch(e => { bank = null; throw e; });
  mine ||= api('me').then(async me => {
    if (!me.user && !me.demo) return { login: me.loginEnabled };
    const o = await api('me/owned');
    return { demo: o.demo, has: new Set(o.owned), dark: new Set(o.unknown) };
  }).catch(() => ({ failed: true }));
  return Promise.all([bank, mine]);
}

export async function viewCosmo(view, params, ctx) {
  const [data, own] = await load(ctx.api, ctx.img);
  if (ctx.stale()) return;
  const top = `<header class="cm-top"><a class="wx-back" href="#/s/estetica">${ctx.ARROW}Estetica</a>
    ${cosmoNav(view, own)}</header>`;
  await VIEWS[view]({ ...ctx, params, data, own, top, link: (i) => ctx.defLink(T, i.id) });
}
const keepUrl = (view, p) => history.replaceState(null, '', cosmoUrl(view, p));
const drop = (el) => setTimeout(() => el.remove(), 700);

// ====================================================================================================
// 1. Componi: un look intero intorno a una tinta. Trascinando lo spettro cambia tutto ciò che non è bloccato.
// ====================================================================================================
const SLOTS = [
  { id: 'nave', label: 'Nave', test: (i) => i.type === 'Nave' },
  { id: 'spettro', label: 'Spettro', test: (i) => i.type === 'Involucro di Spettro' },
  { id: 'astore', label: 'Astore', test: (i) => i.type === 'Veicolo' },
  { id: 'emblema', label: 'Emblema', test: (i) => i.tab === 'emblemi' },
  { id: 'shader', label: 'Shader', test: (i) => i.type === 'Shader' },
  { id: 'emote', label: 'Emote', test: (i) => i.type === 'Emote', plain: true },
  { id: 'finale', label: 'Mossa finale', test: (i) => i.type === 'Mossa finale', plain: true },
];

async function compose({ $app, params, data, own, top, esc, fmt, link, ARROW, stale }) {
  tints ||= fetch('/cosmetic-colors.json').then(r => r.json()).catch(() => ({}));
  const colors = await tints;
  if (stale()) return;
  const byId = new Map(data.items.map(i => [i.id, i]));
  const pool = Object.fromEntries(SLOTS.map(s => [s.id, data.items.filter(i => s.test(i) && i.name)]));
  const tone = (i) => { const c = colors[i.id]; return c ? { h: c[0], s: c[1], l: c[2] } : { h: -1, s: 0, l: 50 }; };
  const away = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

  let hue = params.has('t') ? clamp(Number(params.get('t')) || 0, 0, 359) : 205, seed = Number(params.get('g')) || 0, open = '', find = '';
  let mineOnly = params.get('m') === '1' && !!own.has;
  const locked = new Map((params.get('b') || '').split('.').filter(Boolean).map(x => x.split('-')).filter(([s, id]) => SLOTS.some(z => z.id === s) && byId.has(id)));
  const look = {};

  $app.innerHTML = `<div class="wx cm cc">
    <div class="cc-stage" aria-hidden="true"><div class="cc-pic nave"></div><div class="cc-pic spettro"></div><div class="cc-pic astore"></div></div>
    ${top}
    <section class="cc-card"><h1>Il tuo look</h1><div class="cc-band"></div><p class="cc-have"></p>
      <div class="cc-do"><button type="button" class="cc-roll">Sorprendimi</button>${own.has ? '<label class="cc-mine"><input type="checkbox"> Solo ciò che ho</label>' : ''}<button type="button" class="cc-copy">Copia il link</button></div></section>
    <div class="cc-hue"><label for="ccHue">Trascina la tinta</label><input id="ccHue" type="range" min="0" max="359" step="1" value="${hue}"></div>
    <div class="cc-dock">${SLOTS.map(s => `<div class="cc-slot" data-s="${s.id}"><button type="button" class="cc-pick" aria-expanded="false"><i></i><span><small>${s.label}</small><b></b></span></button><button type="button" class="cc-lock" aria-pressed="false" aria-label="Blocca ${s.label.toLowerCase()}" title="Blocca"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="9" width="12" height="8" rx="1.5"/><path class="cc-arc" d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg></button></div>`).join('')}</div>
    <section class="cc-tray" hidden aria-label="Scelte"></section></div>`;
  const root = $app.querySelector('.cc'), $ = (s) => root.querySelector(s), range = $('#ccHue'), tray = $('.cc-tray');
  const slotEl = (id) => root.querySelector(`.cc-slot[data-s="${id}"]`);
  if (own.has) $('.cc-mine input').checked = mineOnly;

  // Le voci più vicine alla tinta. Quelle grigie valgono solo se non c'è altro.
  const near = (s, h) => pool[s.id].filter(i => !mineOnly || own.has.has(i.id)).map(i => { const c = tone(i); return { i, d: s.plain ? 0 : (c.h < 0 ? 200 : away(c.h, h) + Math.max(0, 14 - c.s) * 2) - (i.tier >= 5 ? 8 : 0) }; }).sort((a, b) => a.d - b.d);
  const choose = (s) => {
    const list = near(s, Math.round(hue / 10) * 10);
    if (!list.length) return null;
    const close = list.filter(x => x.d < 26).length; // tinte rare: meglio poche scelte che scelte sbagliate
    const few = s.plain ? list : list.slice(0, clamp(close, 2, 9));
    return few[Math.abs((seed * 7919 + (s.plain ? 131 * (seed + 3) : 0) + s.id.length * 37) % few.length)].i;
  };

  const wanted = {};
  function paint(s, item) {
    const cell = slotEl(s.id), box = root.querySelector(`.cc-pic.${s.id}`);
    cell.querySelector('b').textContent = item?.name || 'Niente di simile';
    cell.classList.toggle('none', !item);
    const i = cell.querySelector('i');
    i.innerHTML = item ? `<img src="${item.icon}" alt="">` : '';
    if (box && wanted[s.id] !== item?.id) {
      wanted[s.id] = item?.id;
      const pic = new Image();
      pic.alt = '';
      pic.onload = () => { if (wanted[s.id] !== item?.id) return; const old = [...box.children]; box.append(pic); pic.offsetWidth; pic.classList.add('on'); old.forEach(o => { o.classList.remove('on'); drop(o); }); };
      if (item) pic.src = item.big; else [...box.children].forEach(o => { o.classList.remove('on'); drop(o); });
    }
    if (s.id === 'emblema') $('.cc-band').innerHTML = item ? `<img src="${item.big}" alt="Emblema ${esc(item.name)}">` : '';
    if (s.id === 'shader' && item) swatch(item.icon).then(c => { if (look.shader === item) root.style.setProperty('--sh', c.main); });
  }
  function save() {
    const p = new URLSearchParams({ t: hue });
    if (seed) p.set('g', seed);
    if (locked.size) p.set('b', [...locked].map(x => x.join('-')).join('.'));
    if (mineOnly) p.set('m', 1);
    keepUrl('est-componi', p);
  }
  function tell() {
    const list = SLOTS.map(s => look[s.id]).filter(Boolean), have = own.has && list.filter(i => own.has.has(i.id)).length;
    $('.cc-have').textContent = own.has ? (have === list.length ? 'Hai già tutto quello che serve.' : `Ne hai ${have} su ${list.length}${own.demo ? ' nel profilo di prova' : ''}.`) : '';
  }
  function update() {
    root.style.setProperty('--hue', hue);
    for (const s of SLOTS) {
      const item = locked.has(s.id) ? byId.get(locked.get(s.id)) : choose(s);
      if (look[s.id] !== item) { look[s.id] = item; paint(s, item); }
      const lock = slotEl(s.id).querySelector('.cc-lock');
      lock.setAttribute('aria-pressed', locked.has(s.id));
      lock.title = locked.has(s.id) ? 'Sblocca' : 'Blocca';
    }
    tell(); save();
  }

  // ---------- vassoio con tutte le scelte di un posto ----------
  let shown = 60;
  function drawTray(keep) {
    const s = SLOTS.find(x => x.id === open);
    root.classList.toggle('tray', !!s);
    root.querySelectorAll('.cc-pick').forEach(b => b.setAttribute('aria-expanded', b.parentNode.dataset.s === open));
    tray.hidden = !s;
    if (!s) return;
    const all = near(s, hue).map(x => x.i).filter(i => !find || i.name.toLowerCase().includes(find.toLowerCase()));
    const cards = all.slice(0, shown).map(i => `<button type="button" class="cc-opt ${i.kind}" data-id="${i.id}" ${look[s.id] === i ? 'aria-current="true"' : ''}><img loading="lazy" src="${i.kind === 'icon' ? i.icon : i.big}" alt=""><b>${esc(i.name)}</b></button>`).join('') + (all.length > shown ? '<button type="button" class="cc-more">Altre scelte</button>' : '');
    if (!keep) {
      tray.innerHTML = `<div class="cc-thead"><h2>${s.label}</h2><p></p><input type="search" placeholder="Cerca per nome" aria-label="Cerca per nome" value="${esc(find)}"><a class="cc-page">Apri la scheda ${ARROW}</a><button type="button" class="cc-shut" aria-label="Chiudi">Chiudi</button></div><div class="cc-row"></div>`;
      tray.querySelector('input').oninput = (e) => { find = e.target.value.trim(); shown = 60; drawTray(true); };
    }
    tray.querySelector('p').textContent = `${fmt(all.length)} ${s.plain ? 'in tutto' : 'dalla tinta più vicina'}`;
    const page = tray.querySelector('.cc-page');
    page.hidden = !look[s.id]; if (look[s.id]) page.href = link(look[s.id]);
    tray.querySelector('.cc-row').innerHTML = cards || '<p class="cc-zero">Nessuna voce con questo nome.</p>';
  }
  tray.addEventListener('click', (e) => {
    const opt = e.target.closest('.cc-opt');
    if (opt) {
      locked.set(open, opt.dataset.id); update();
      tray.querySelectorAll('.cc-opt').forEach(o => o.toggleAttribute('aria-current', o === opt));
      tray.querySelector('.cc-page').href = link(look[open]);
    }
    if (e.target.closest('.cc-more')) { shown += 60; drawTray(true); }
    if (e.target.closest('.cc-shut')) shut();
  });
  // Passando sulle scelte si prova il pezzo sulla scena, senza sceglierlo.
  tray.addEventListener('pointerover', (e) => { const o = e.target.closest('.cc-opt'), s = SLOTS.find(x => x.id === open); if (o && s && e.pointerType === 'mouse') paint(s, byId.get(o.dataset.id)); });
  tray.addEventListener('pointerleave', () => { const s = SLOTS.find(x => x.id === open); if (s) paint(s, look[s.id]); });
  tray.addEventListener('wheel', (e) => { const r = e.target.closest('.cc-row'); if (r && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { r.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  const shut = () => { const was = open; open = ''; find = ''; drawTray(); if (was) { paint(SLOTS.find(x => x.id === was), look[was]); slotEl(was).querySelector('.cc-pick').focus(); } };
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) shut(); });

  $('.cc-dock').onclick = (e) => {
    const cell = e.target.closest('.cc-slot');
    if (!cell) return;
    const id = cell.dataset.s;
    if (e.target.closest('.cc-lock')) { if (locked.has(id)) locked.delete(id); else if (look[id]) locked.set(id, look[id].id); update(); return; }
    if (open === id) return shut();
    open = id; find = ''; shown = 60; drawTray();
  };
  range.oninput = () => { hue = Number(range.value); update(); };
  range.onchange = () => { if (open) drawTray(true); };
  $('.cc-roll').onclick = () => { seed = Math.floor(Math.random() * 9000) + 1; hue = Math.floor(Math.random() * 360); range.value = hue; update(); if (open) drawTray(true); };
  if (own.has) $('.cc-mine input').onchange = (e) => { mineOnly = e.target.checked; update(); if (open) drawTray(true); };
  $('.cc-copy').onclick = async (e) => {
    // Nel link il look è bloccato per intero: chi lo apre vede esattamente questo.
    const p = new URLSearchParams({ t: hue, b: SLOTS.filter(s => look[s.id]).map(s => `${s.id}-${look[s.id].id}`).join('.') });
    try { await navigator.clipboard.writeText(new URL(cosmoUrl('est-componi', p), location.href).href); e.target.textContent = 'Link copiato'; } catch { e.target.textContent = 'Copia non riuscita'; }
    setTimeout(() => { if (e.target.isConnected) e.target.textContent = 'Copia il link'; }, 1800);
  };
  update();
}

// ====================================================================================================
// 2. Per stagione: un unico fiume orizzontale, dall'ultima stagione alla prima. Lo sfondo cambia passando da una all'altra.
// ====================================================================================================
const SHORT_DATES = { 1: '2017-09', 2: '2017-12', 3: '2018-05', 4: '2018-09', 5: '2018-11', 6: '2019-03', 7: '2019-06' };
const FAMILIES = [['', 'Tutto'], ['navi', 'Navi e astori'], ['spettri', 'Spettri'], ['ornamenti', 'Decori'], ['shader', 'Shader'], ['emote', 'Emote'], ['emblemi', 'Emblemi'], ['finali', 'Mosse finali']];

function seasons({ $app, params, data, own, top, esc, fmt, link }) {
  const art = (id) => (data.sources.find(s => s.id === id) || data.sources.find(s => s.id === 'eventi')).art;
  const when = (s) => s.date?.slice(0, 7) || SHORT_DATES[s.n] || '';
  const month = (d) => { const [y, m] = d.split('-'); return new Date(y, m - 1, 2).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }); };
  const stops = [
    ...data.seasons.map(s => ({ key: s.n, name: s.name, note: when(s) ? month(when(s)) : '', year: when(s).slice(0, 4), art: s.art })),
    ...Object.entries(data.events).map(([key, name]) => ({ key, name, note: 'Torna ogni anno', year: 'Eventi', art: art(key) })),
    { key: 0, name: 'Senza data', note: 'Il gioco non dice quando sono usciti', year: 'Altro', art: art('eventi') },
  ];
  let family = FAMILIES.some(f => f[0] === params.get('f')) ? params.get('f') : '', at = -1, tiles = [], chunks = [], width = 0, H = 0, gone = false;

  $app.innerHTML = `<div class="wx cm cs"><div class="cs-art" aria-hidden="true"></div>${top}
    <nav class="cs-kinds" aria-label="Tipo">${FAMILIES.map(([v, l]) => `<button type="button" data-f="${v}" aria-pressed="${v === family}">${l}</button>`).join('')}</nav>
    <section class="cs-title" aria-live="polite"></section>
    <p class="cs-item"><span>Scorri per tornare indietro nel tempo.${own.has ? " In ombra quello che ti manca." : ""}</span></p>
    <div class="cs-river" tabindex="0" role="region" aria-label="Oggetti per stagione, dalla più recente"><div class="cs-bed"></div></div>
    <div class="cs-time" role="group" aria-label="Stagioni"></div></div>`;
  const root = $app.querySelector('.cs'), $ = (s) => root.querySelector(s), river = $('.cs-river'), bed = $('.cs-bed'), time = $('.cs-time'), say = $('.cs-item');
  const imgOf = (p) => (p.startsWith('http') ? p : `https://www.bungie.net${p}`);

  // Colonne: una foto grande, coppie di foto, quattro icone o cinque emblemi. Foto e icone si alternano fino alla fine della stagione.
  const GAP = 8;
  function build() {
    H = river.clientHeight;
    tiles = []; chunks = [];
    let x = Math.max(20, innerWidth * .048);
    const by = new Map(stops.map(s => [s.key, []]));
    for (const i of data.items) if (!family || i.tab === family) by.get(i.mark)?.push(i);
    const half = (H - GAP) / 2, q = (H - 3 * GAP) / 4, e = (H - 4 * GAP) / 5;
    const rank = (i) => (i.tab === 'navi' ? 0 : i.tab === 'spettri' ? 1 : i.type === 'Decoro arma' ? 2 : 3) - (i.tier === 6 ? 3 : 0);
    for (const s of stops) {
      const list = by.get(s.key), start = x;
      if (!list.length) { chunks.push({ s, x, w: 0, n: 0 }); continue; }
      const shots = list.filter(i => i.kind === 'shot').sort((a, b) => rank(a) - rank(b)), cols = [];
      const group = (arr, n, w, h) => { const out = []; for (let k = 0; k < arr.length; k += n) out.push({ w, h, items: arr.slice(k, k + n) }); return out; };
      const lead = shots.length > 2 && innerWidth > 1000 ? [{ w: H * 16 / 9, h: H, items: [shots.shift()] }] : [];
      const a = group(shots, 2, half * 16 / 9, half), b = [...group(list.filter(i => i.kind === 'icon'), 4, q, q), ...group(list.filter(i => i.kind === 'band'), 5, e * 474 / 96, e)];
      for (let i = 0, j = 0; i < a.length || j < b.length;) (j / (b.length || 1) < i / (a.length || 1) && j < b.length) || i >= a.length ? cols.push(b[j++]) : cols.push(a[i++]);
      for (const c of [...lead, ...cols]) { c.items.forEach((item, k) => tiles.push({ item, x, y: k * (c.h + GAP), w: c.w, h: c.h })); x += c.w + GAP; }
      chunks.push({ s, x: start, w: x - start, n: list.length });
      x += 110;
    }
    width = x + innerWidth * .3;
    bed.style.width = `${width}px`;
    bed.replaceChildren(); live.clear();
    const most = Math.sqrt(Math.max(...chunks.map(c => c.n)));
    let year = '';
    time.innerHTML = chunks.map((c, i) => { const y = c.s.year !== year ? (year = c.s.year) : ''; return `<button type="button" data-i="${i}" ${c.n ? '' : 'disabled'} aria-label="${esc(c.s.name)}, ${fmt(c.n)} oggetti" title="${esc(c.s.name)}"><i style="height:${c.n ? 8 + Math.sqrt(c.n) / most * 40 : 3}px"></i><small>${y}</small></button>`; }).join('');
    at = -1;
  }

  // Solo ciò che si vede (più un po' ai lati) esiste nella pagina.
  const live = new Map();
  function render() {
    if (gone) return;
    const from = river.scrollLeft - 700, to = river.scrollLeft + river.clientWidth + 700;
    let lo = 0, hi = tiles.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (tiles[m].x + 1200 < from) lo = m + 1; else hi = m; }
    const seen = new Set();
    for (let k = lo; k < tiles.length && tiles[k].x < to; k++) {
      const t = tiles[k];
      if (t.x + t.w < from) continue;
      seen.add(k);
      if (live.has(k)) continue;
      const a = document.createElement('a'), i = t.item;
      a.className = `cs-tile ${i.kind}${own.has && !own.has.has(i.id) && !own.dark.has(i.id) ? ' miss' : ''}`; a.href = link(i); a.dataset.k = k; a.draggable = false;
      a.style.cssText = `left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px`;
      a.innerHTML = `<img src="${i.kind === 'icon' ? i.icon : i.big}" alt="${i.kind === 'shot' ? '' : esc(i.name)}" draggable="false">${i.kind === 'shot' ? `<b>${esc(i.name)}</b>` : ''}`;
      a.firstChild.onerror = (ev) => { if (ev.target.src !== i.icon) ev.target.src = i.icon; };
      bed.append(a); live.set(k, a);
    }
    for (const [k, a] of live) if (!seen.has(k) && a !== document.activeElement) { a.remove(); live.delete(k); }

    const mid = river.scrollLeft + river.clientWidth * .3;
    let now = chunks.findLastIndex(c => c.n && c.x <= mid);
    if (now < 0) now = chunks.findIndex(c => c.n);
    if (now >= 0 && now !== at) enter(now);
    if (now >= 0) time.style.setProperty('--at', clamp((mid - chunks[now].x) / (chunks[now].w || 1), 0, 1));
  }
  function enter(i) {
    at = i;
    const { s, n } = chunks[i];
    $('.cs-title').innerHTML = `<h1>${esc(s.name)}</h1><p><span>${esc(s.note)}</span><span>${fmt(n)} ${n === 1 ? 'oggetto' : 'oggetti'}</span></p>`;
    time.querySelectorAll('button').forEach((b, k) => b.toggleAttribute('aria-current', k === i));
    time.children[i].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    const pic = new Image(), box = $('.cs-art');
    pic.alt = '';
    pic.onload = () => { if (at !== i) return; const old = [...box.children]; box.append(pic); pic.offsetWidth; pic.classList.add('on'); old.forEach(o => { o.classList.remove('on'); drop(o); }); };
    pic.src = imgOf(s.art);
    clearTimeout(enter.t);
    enter.t = setTimeout(() => { if (root.isConnected) { const p = new URLSearchParams({ s: s.key }); if (family) p.set('f', family); keepUrl('est-stagioni', p); } }, 250);
  }
  const goTo = (i, smooth) => river.scrollTo({ left: chunks[i].x - Math.max(20, innerWidth * .048), behavior: smooth && !calm.matches ? 'smooth' : 'instant' });

  let queued = false;
  river.onscroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render(); }); } };
  root.addEventListener('wheel', (e) => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; river.scrollLeft += e.deltaY * (e.deltaMode ? 40 : 1.4); e.preventDefault(); }, { passive: false });
  // Col mouse il fiume si trascina; un trascinamento non deve aprire la scheda sotto il puntatore.
  let grab = null, moved = false;
  river.onpointerdown = (e) => { if (e.pointerType === 'mouse' && e.button === 0) { grab = { x: e.clientX, left: river.scrollLeft }; moved = false; } };
  river.onpointermove = (e) => { if (!grab) return; const d = e.clientX - grab.x; if (Math.abs(d) > 5 && !moved) { moved = true; river.setPointerCapture(e.pointerId); root.classList.add('drag'); } if (moved) river.scrollLeft = grab.left - d * 1.3; };
  river.onpointerup = river.onpointercancel = () => { grab = null; root.classList.remove('drag'); };
  river.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  const point = (e) => {
    const a = e.target.closest?.('.cs-tile');
    if (!a) return;
    const i = tiles[a.dataset.k].item, has = own.has && !own.dark.has(i.id) ? (own.has.has(i.id) ? 'Ce l’hai' : 'Ti manca') : '';
    say.innerHTML = `<b>${esc(i.name)}</b><span>${[i.type, i.src, has].filter(Boolean).map(esc).join(', ')}</span>`;
  };
  river.addEventListener('pointerover', point); river.addEventListener('focusin', point);
  // La linea del tempo si clicca o si percorre tenendo premuto.
  const scrub = (e) => { const b = document.elementFromPoint(e.clientX, time.getBoundingClientRect().top + 20)?.closest?.('.cs-time button:not([disabled])'); if (b && Number(b.dataset.i) !== at) goTo(Number(b.dataset.i)); };
  let scrubbing = false;
  time.onpointerdown = (e) => { if (e.pointerType === 'mouse') { scrubbing = true; scrub(e); } };
  time.onpointermove = (e) => { if (scrubbing) scrub(e); };
  addEventListener('pointerup', function up() { if (!root.isConnected) return removeEventListener('pointerup', up); scrubbing = false; });
  time.onclick = (e) => { const b = e.target.closest('button'); if (b) goTo(Number(b.dataset.i)); };
  $('.cs-kinds').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const key = chunks[at]?.s.key;
    family = b.dataset.f;
    $('.cs-kinds').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    build(); land(key);
  };
  const land = (key) => { const i = chunks.findIndex(c => String(c.s.key) === String(key) && c.n), k = i < 0 ? chunks.findIndex(c => c.n) : i; if (k >= 0) goTo(k); render(); };
  const size = new ResizeObserver(() => { if (!root.isConnected) { gone = true; return size.disconnect(); } if (Math.abs(river.clientHeight - H) > 2) { const key = chunks[at]?.s.key; build(); land(key); } else render(); });
  build(); land(params.get('s') ?? data.seasons[0].n);
  size.observe(river);
}

// ====================================================================================================
// 3. Da sbloccare: ogni provenienza è un capitolo con la sua scena. In grande ciò che manca, in piccolo ciò che c'è già.
// ====================================================================================================
const KINDS = [['', 'Tutto'], ['attivita', 'Giocando'], ['evento', 'Eventi'], ['negozio', 'Negozi e pass']];

function hunt({ $app, params, data, own, top, esc, fmt, link, img, stale }) {
  let kind = KINDS.some(k => k[0] === params.get('k')) ? params.get('k') : '', family = FAMILIES.some(f => f[0] === params.get('f')) ? params.get('f') : '', sort = params.get('o') === 'tante' ? 'tante' : 'vicine';
  const has = (i) => !!own.has?.has(i.id), dark = (i) => !!own.dark?.has(i.id);
  const wide = new Map(); // capitoli aperti → quante voci mostrano
  $app.innerHTML = `<div class="wx cm ch">${top}<section class="ch-head"><div class="ch-lead" aria-hidden="true"></div><h1></h1><p></p><p class="ch-tag"></p></section>
    <div class="ch-bar"><div class="ch-set" role="group" aria-label="Come si ottiene">${KINDS.map(([v, l]) => `<button type="button" data-k="${v}">${l}</button>`).join('')}</div>
      <label>Tipo <select data-f>${FAMILIES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      ${own.has ? '<label>Prima <select data-o><option value="vicine">quelle quasi finite</option><option value="tante">quelle con più da prendere</option></select></label>' : ''}</div>
    <div class="ch-list"></div></div>`;
  const root = $app.querySelector('.ch'), $ = (s) => root.querySelector(s), list = $('.ch-list');
  $('[data-f]').value = family; if (own.has) $('[data-o]').value = sort;

  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const tile = (i) => `<a class="ch-tile ${i.kind}" href="${link(i)}"><img loading="lazy" src="${i.kind === 'icon' ? i.icon : i.big}" alt=""><span><b>${esc(i.name)}</b><small>${esc(cap(i.src || i.type))}</small></span></a>`;
  const order = (i) => (i.kind === 'shot' ? 0 : i.kind === 'band' ? 1 : 2) * 10 - i.tier;
  let books = [];
  function chapter(b) {
    const { s, miss, have } = b, all = miss.length + have.length, pct = all ? Math.round(have.length / all * 100) : 0, n = wide.get(s.id);
    const say = !own.has ? `${fmt(all)} da collezionare` : !miss.length ? 'Completata' : miss.length === 1 ? 'Ne manca uno solo' : `Ne mancano ${fmt(miss.length)} su ${fmt(all)}`;
    return `<section class="ch-book ${miss.length ? '' : 'done'}" data-s="${s.id}"><img class="ch-art" loading="lazy" src="${img(s.art)}" alt="">
      <div class="ch-text"><h2>${esc(s.name)}</h2><p>${say}</p>${own.has ? `<div class="ch-bar2" role="img" aria-label="${pct}% completato"><i style="width:${pct}%"></i></div>` : ''}
        ${have.length ? `<div class="ch-have"><span>Hai già</span>${have.slice(0, 9).map(i => `<a href="${link(i)}" title="${esc(i.name)}"><img loading="lazy" src="${i.icon}" alt="${esc(i.name)}"></a>`).join('')}${have.length > 9 ? `<span>e altri ${fmt(have.length - 9)}</span>` : ''}</div>` : ''}</div>
      ${miss.length ? `<div class="ch-shelf" tabindex="-1">${miss.slice(0, 14).map(tile).join('')}${miss.length > 14 && !n ? `<button type="button" class="ch-all">Vedi tutti i ${fmt(miss.length)}</button>` : ''}</div>` : ''}
      ${n ? `<div class="ch-wall">${miss.slice(14, n).map(tile).join('')}</div><p class="ch-foot">${miss.length > n ? '<button type="button" class="ch-next">Mostra altri</button>' : ''}<button type="button" class="ch-less">Chiudi</button></p>` : ''}</section>`;
  }
  function draw() {
    const by = new Map(data.sources.map(s => [s.id, { s, miss: [], have: [] }]));
    for (const i of data.items) if (i.from && !dark(i) && (!family || i.tab === family)) by.get(i.from)[has(i) ? 'have' : 'miss'].push(i);
    books = [...by.values()].filter(b => b.miss.length + b.have.length && (!kind || b.s.kind === kind));
    books.forEach(b => b.miss.sort((x, y) => order(x) - order(y)));
    books.sort((a, b) => !a.miss.length - !b.miss.length || (own.has && sort === 'vicine' ? a.miss.length - b.miss.length : b.miss.length - a.miss.length));
    const miss = books.reduce((n, b) => n + b.miss.length, 0), have = books.reduce((n, b) => n + b.have.length, 0);
    $('h1').textContent = own.has ? (miss ? `Ti mancano ${fmt(miss)} oggetti` : 'Hai preso tutto') : `${fmt(miss)} oggetti da trovare`;
    $('.ch-head p').innerHTML = own.has ? `Ne hai già ${fmt(have)}${own.demo ? ' nel profilo di prova' : ''}. Ogni capitolo è un posto dove cercare.`
      : 'Ogni capitolo è un posto dove cercare.';
    // In testa la novità più bella che manca ancora.
    const star = books.flatMap(b => b.miss).filter(i => i.kind === 'shot' && i.tier === 6 && ['navi', 'spettri', 'ornamenti'].includes(i.tab)).sort((a, b) => (a.tab !== 'navi') - (b.tab !== 'navi') || data.items.indexOf(a) - data.items.indexOf(b))[0];
    $('.ch-lead').innerHTML = star ? `<img src="${star.big}" alt="">` : '';
    $('.ch-tag').innerHTML = star ? `Fra gli ultimi arrivati<a href="${link(star)}">${esc(star.name)}</a>` : '';
    root.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind));
    list.innerHTML = books.length ? books.map(chapter).join('') : '<p class="ch-none">Nessuna provenienza con questi filtri.</p>';
    const p = new URLSearchParams();
    if (kind) p.set('k', kind); if (family) p.set('f', family); if (sort !== 'vicine') p.set('o', sort);
    keepUrl('est-caccia', p);
  }
  const redo = (id, focus) => { const old = list.querySelector(`[data-s="${id}"]`), box = document.createElement('div'), left = old.querySelector('.ch-shelf')?.scrollLeft; box.innerHTML = chapter(books.find(b => b.s.id === id)); const now = box.firstElementChild; old.replaceWith(now); if (left) now.querySelector('.ch-shelf').scrollLeft = left; now.querySelector(focus)?.focus({ preventScroll: true }); return now; };
  root.addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]'), id = e.target.closest('.ch-book')?.dataset.s;
    if (k) { kind = k.dataset.k; draw(); }
    if (e.target.closest('.ch-all')) { wide.set(id, 86); redo(id, '.ch-wall a').querySelector('.ch-wall').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' }); }
    if (e.target.closest('.ch-next')) { const was = wide.get(id); wide.set(id, was + 96); redo(id, `.ch-wall a:nth-child(${was - 13})`); }
    if (e.target.closest('.ch-less')) { wide.delete(id); redo(id, '.ch-all').scrollIntoView({ block: 'start' }); }
  });
  root.addEventListener('change', (e) => { if ('f' in e.target.dataset) family = e.target.value; if ('o' in e.target.dataset) sort = e.target.value; wide.clear(); draw(); });
  if (!stale()) draw();
}
