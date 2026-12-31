// La pagina Sottoclassi unisce le proposte luce, orbite e carte. La scelta sta in coda (…/cacciatore-arco).
import { modeNav, keeper } from './collections-mode.js';
const ELS = [
  { slug: 'arco', name: 'Arco', c: '#86d6f2', deep: '#12303e' }, { slug: 'solare', name: 'Solare', c: '#ff8a4a', deep: '#46170a' },
  { slug: 'vuoto', name: 'Vuoto', c: '#b48cff', deep: '#24124c' }, { slug: 'stasi', name: 'Stasi', c: '#7f9bff', deep: '#0c1645' },
  { slug: 'telascura', name: 'Telascura', c: '#4be585', deep: '#052c13' }, { slug: 'prisma', name: 'Prisma', c: '#ff9ad6', deep: '#561b45' },
];
// hx/hy: dove sta la mano che tiene il potere, nell'immagine.
const CLS = [
  { slug: 'titano', name: 'Titano', hx: '79%', hy: '50%', ids: ['2932390016', '2550323932', '2842471112', '613647804', '242419885', '1616346845'] },
  { slug: 'cacciatore', name: 'Cacciatore', hx: '74%', hy: '50%', ids: ['2328211300', '2240888816', '2453351420', '873720784', '3785442599', '4282591831'] },
  { slug: 'stregone', name: 'Stregone', hx: '78%', hy: '54%', ids: ['3168997075', '3941205951', '2849050827', '3291545503', '4204413574', '3893112950'] },
];
const VIEWS = { 'sub-luce': luce, 'sub-orbite': orbite, 'sub-carte': carte, 'sub-mano': mano };
export const isSubIdea = (v) => v in VIEWS;
const DEFAULT_PICK = 'stregone-vuoto';

const cache = new Map();
const wait = (ms) => new Promise(r => setTimeout(r, ms));

export async function viewSubIdea(view, pick, ctx) {
  const { api, img, ITEM_TBL } = ctx;
  const [cs, es] = (pick || DEFAULT_PICK).split('-');
  const at = { c: Math.max(0, CLS.findIndex(x => x.slug === cs)), e: Math.max(0, ELS.findIndex(x => x.slug === es)) };
  const load = (id) => {
    if (!cache.has(id)) cache.set(id, api(`def/${ITEM_TBL}/${id}`).then(({ def, item }) => {
      // Il testo di gioco segna gli elementi con un simbolo tra parentesi quadre: qui basta la parola.
      const clean = (p) => ({ hash: String(p.hash), name: p.name, icon: img(p.icon), type: (p.type || '').split(' | ')[0], cap: p.cap,
        desc: (p.description || '').replace(/\[(Arco|Solare|Vuoto|Stasi|Telascura|Prismatico|Prisma)\]\s*/gi, '').trim() });
      const group = (n) => [...new Map((item.sockets || []).filter(x => x.category === n).flatMap(x => x.sockets).flatMap(s => s.plugs).map(p => [p.name, clean(p)])).values()];
      return { name: def.displayProperties.name, flavor: def.flavorText || '', icon: img(def.displayProperties.icon), shot: img(def.screenshot),
        supers: group('SUPER'), skills: [...group('ABILITÀ'), ...group('TRASCENDENZA')], aspects: group('NATURE'), fragments: group('FRAMMENTI') };
    }));
    return cache.get(id);
  };
  const isSubclassPage = view === 'sub-mano';
  const base = isSubclassPage ? '#/s/sottoclassi' : `#/w/${view}`;
  const remember = () => {
    const selection = `${CLS[at.c].slug}-${ELS[at.e].slug}`;
    const hash = isSubclassPage && selection === DEFAULT_PICK ? base : `${base}/${selection}`;
    if (location.hash !== hash) history.replaceState(history.state, '', hash);
  };
  // I sei di una classe insieme: cambiare potere dev'essere immediato.
  const six = (c) => Promise.all(CLS[c].ids.map(load));
  const first = await six(at.c);
  if (ctx.stale()) return;
  return VIEWS[view]({ ...ctx, at, six, first, remember });
}

const clsNav = (at) => `<nav class="sx-cls" aria-label="Classe">${CLS.map((c, i) => `<button type="button" data-c="${i}" aria-pressed="${i === at.c}">${c.name}</button>`).join('')}</nav>`;
const press = (root, key, i) => root.querySelectorAll(`[data-${key}]`).forEach(b => b.setAttribute('aria-pressed', +b.dataset[key] === i));
const tint = (root, e) => { root.style.setProperty('--c', ELS[e].c); root.style.setProperty('--deep', ELS[e].deep); };
const all = (s) => [...s.supers, ...s.skills, ...s.aspects, ...s.fragments];
const say = (p) => p.cap ? `${p.desc}\n\nApre ${p.cap} ${p.cap === 1 ? 'spazio' : 'spazi'} per i frammenti.` : p.desc;

// ---------- 1. luce ----------
// La posa è la stessa per ogni potere: il nuovo si apre dalla mano e inonda lo schermo.
function luce({ $app, esc, at, six, first, remember }) {
  let subs = first, busy = false, layers = [];
  $app.innerHTML = `<div class="sx lu"><section class="lu-stage"><div class="lu-top">${clsNav(at)}</div>
    <div class="lu-name"></div><nav class="lu-spec" aria-label="Potere">${ELS.map((e, i) => `<button type="button" data-e="${i}" style="--c:${e.c}" aria-pressed="${i === at.e}">${e.name}</button>`).join('')}</nav></section><section class="lu-kit"></section></div>`;
  const root = $app.querySelector('.lu'), stage = root.querySelector('.lu-stage'), nameBox = root.querySelector('.lu-name'), kit = root.querySelector('.lu-kit');
  const paint = () => {
    layers.forEach(i => i.remove());
    stage.style.setProperty('--hx', CLS[at.c].hx); stage.style.setProperty('--hy', CLS[at.c].hy);
    layers = subs.map((s, i) => { const im = new Image(); im.src = s.shot; im.alt = ''; if (i === at.e) im.className = 'base'; stage.prepend(im); return im; });
  };
  const words = () => {
    const s = subs[at.e];
    nameBox.innerHTML = `<p>${esc(s.flavor)}</p><h1>${esc(s.name)}</h1>`;
    // Il nome riempie la larghezza, ma i nomi corti non devono coprire la figura.
    const h = nameBox.querySelector('h1'), r = document.createRange();
    h.style.setProperty('--fit', '100px'); r.selectNodeContents(h);
    const room = nameBox.clientWidth - 2 * parseFloat(getComputedStyle(nameBox).paddingLeft);
    h.style.setProperty('--fit', `${Math.min(innerWidth * .098, 100 * room / r.getBoundingClientRect().width)}px`);
    nameBox.classList.remove('swap'); void nameBox.offsetWidth; nameBox.classList.add('swap');
    const list = all(s), g = (t, ps, small) => ps.length ? `<div class="lu-g"><p>${t}</p><div class="lu-words ${small ? 's' : ''}">${ps.map(p => `<button type="button" data-p="${list.indexOf(p)}">${esc(p.name)}</button>`).join('')}</div></div>` : '';
    kit.innerHTML = `<div>${g('La super', s.supers)}${g('Le nature: ne scegli due', s.aspects)}${g('Granate, corpo a corpo e movimento', s.skills, 1)}${g('I frammenti che le modificano', s.fragments, 1)}</div><aside class="lu-read"></aside>`;
    const read = (i) => { const p = list[i]; press(kit, 'p', i); kit.querySelector('.lu-read').innerHTML = `<img src="${p.icon}" alt=""><h2>${esc(p.name)}</h2><p class="t">${esc(p.type)}</p><p class="sx-desc">${esc(say(p))}</p>`; };
    kit.querySelectorAll('[data-p]').forEach(b => { b.onclick = b.onfocus = b.onpointerenter = () => read(+b.dataset.p); });
    read(0);
  };
  const go = async (e) => {
    if (e === at.e || busy) return;
    busy = true;
    const next = layers[e], prev = layers[at.e];
    at.e = e; press(root, 'e', e); remember();
    await next.decode().catch(() => 0);
    layers.forEach(l => { if (l !== next && l !== prev) l.className = ''; });
    next.style.zIndex = 3; void next.offsetWidth; next.className = 'flood';
    tint(root, e); words();
    await wait(1120);
    prev.className = ''; next.className = 'base'; next.style.zIndex = '';
    busy = false;
  };
  root.querySelectorAll('[data-e]').forEach(b => {
    const l = () => layers[+b.dataset.e];
    b.onclick = () => go(+b.dataset.e);
    b.onpointerenter = () => { if (!busy && +b.dataset.e !== at.e) { l().style.zIndex = 2; void l().offsetWidth; l().className = 'lens'; } };
    b.onpointerleave = () => { if (l().className === 'lens') l().className = 'out'; };
  });
  root.querySelectorAll('[data-c]').forEach(b => { b.onclick = async () => {
    if (busy) return;
    at.c = +b.dataset.c; press(root, 'c', at.c); subs = await six(at.c);
    if (!root.isConnected) return;
    remember(); paint(); words();
  }; });
  tint(root, at.e); paint(); words();
}

// ---------- 2. orbite ----------
let links = null; // parole chiave: chi le genera e chi le sfrutta, dalla sezione Sinergie
const loadLinks = (api) => links ??= api('keywords').then(ks => Promise.all(ks.filter(k => k.count).map(async k => {
  const d = await api(`keyword/${encodeURIComponent(k.id)}`), names = (gs) => new Set(gs.flatMap(g => g.rows.map(r => r.name)));
  return { label: k.label, gen: names(d.genera), use: names(d.sfrutta) };
})));

const RINGS = [['supers', 116, 62, 'Super', 164], ['skills', 212, 46, 'Abilità', 249], ['aspects', 306, 78, 'Nature', 359], ['fragments', 402, 50, 'Frammenti', 441]];

// Da sola è una pagina; con host e onPick è la seconda parte di sub-mano, che le passa la scelta con set().
function orbite({ $app, api, esc, at, six, first, remember, host, onPick, own, fmt }) {
  let mode = '';
  let subs = first, nodes = [], focus = null, kws = [];
  (host || $app).innerHTML = `<div class="sx or"><canvas></canvas><div class="or-side">${host ? '' : clsNav(at)}<nav class="or-el" aria-label="Potere"></nav><${host ? 'h2' : 'h1'} class="or-h"></${host ? 'h2' : 'h1'}><p class="or-fl"></p><div class="or-own"></div><div class="or-read" aria-live="polite"></div><div class="or-kw"></div></div>
    <div class="or-sky"><svg viewBox="-450 -450 900 900" aria-hidden="true">${RINGS.map(r => `<circle r="${r[1]}"/>`).join('')}<g></g></svg><div class="or-core"></div><div class="or-nodes"></div></div></div>`;
  const root = (host || $app).querySelector('.or'), $ = (s) => root.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = () => {
    const cv = $('canvas'), w = cv.width = root.clientWidth, h = cv.height = root.clientHeight, g = cv.getContext('2d');
    for (let i = 0; i < w * h / 3800; i++) { const r = Math.random() * 1.6; g.fillStyle = `rgba(255,255,255,${Math.random() ** 3 * .8})`; g.fillRect(Math.random() * w, Math.random() * h, r, r); }
    $('.or-sky').style.setProperty('--k', w <= 900 ? (w - 30) / 860 : Math.min((h - 10) / 900, w * .66 / 860, 1.15));
  };
  const read = (p) => { $('.or-read').innerHTML = p ? `<h2>${esc(p.name)}</h2><p class="t">${esc(p.type)}${own && missing(p) ? ' <em>Da sbloccare</em>' : ''}</p><p class="sx-desc">${esc(say(p))}</p>` : '<p class="sx-desc">Scegli un’abilità per leggerla e vedere con cosa lavora.</p>'; };
  // Con l'accesso: quante ne hai di questa sottoclasse, e il selettore per vedere solo quelle o solo le mancanti.
  const missing = (p) => keeper(own, 'no')(p.hash), have = (p) => keeper(own, 'ok')(p.hash);
  const drawOwn = (s) => {
    const list = all(s), n = { ok: list.filter(have).length, no: list.filter(missing).length };
    if (!own || !(n.ok + n.no)) { mode = ''; return void ($('.or-own').innerHTML = ''); }
    $('.or-own').innerHTML = modeNav(mode, n, fmt, (m) => `#${m}`);
    $('.or-own').onclick = (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); mode = a.getAttribute('href').slice(1); build(); };
  };
  const show = (f) => {
    focus = f;
    root.classList.toggle('focus', !!f);
    nodes.forEach(n => { n.el.classList.toggle('on', f?.node === n); n.el.classList.toggle('rel', !!f?.lines.some(l => l.a === n || l.b === n)); });
    root.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', !!f?.kw && f.kw === kws[+b.dataset.k]));
    $('.or-core').innerHTML = f?.kw ? `<b>${esc(f.kw.label)}</b>` : `<img src="${subs[at.e].icon}" alt="">`;
    $('svg g').innerHTML = (f?.lines || []).map(l => `<line class="${l.use ? 'use' : ''}"/>`).join('');
  };
  const pickNode = (n) => {
    if (focus?.node === n) { show(null); return read(null); }
    const lines = new Map();
    for (const k of kws) for (const m of nodes) if (m !== n) {
      if (k.gen.has(n.p.name) && k.use.has(m.p.name)) lines.set(m, { a: n, b: m, use: true });
      else if (k.use.has(n.p.name) && k.gen.has(m.p.name) && !lines.has(m)) lines.set(m, { a: m, b: n });
    }
    show({ node: n, lines: [...lines.values()] }); read(n.p);
  };
  const pickKw = (k) => {
    if (focus?.kw === k) { show(null); return read(null); }
    const gen = nodes.filter(n => k.gen.has(n.p.name)), use = nodes.filter(n => k.use.has(n.p.name));
    show({ kw: k, lines: [...gen.map(a => ({ a })), ...use.filter(n => !gen.includes(n)).map(b => ({ b, use: true }))] });
    $('.or-read').innerHTML = `<h2>${esc(k.label)}</h2><p class="sx-desc">Linea piena: chi la crea (${gen.length}).\nTratteggio: chi ne approfitta (${use.length}).</p>`;
  };
  const build = async () => {
    const s = subs[at.e]; tint(root, at.e); remember(); kws = [];
    $('.or-h').textContent = s.name; $('.or-fl').textContent = s.flavor;
    $('.or-el').innerHTML = subs.map((x, i) => `<button type="button" data-e="${i}" aria-pressed="${i === at.e}" title="${ELS[i].name}" aria-label="${ELS[i].name}"><img src="${x.icon}" alt=""></button>`).join('');
    root.querySelectorAll('[data-e]').forEach(b => { b.onclick = () => { if (onPick) return onPick(+b.dataset.e); at.e = +b.dataset.e; build(); }; });
    drawOwn(s);
    const box = $('.or-nodes'), keep = own ? keeper(own, mode) : () => true;
    box.innerHTML = RINGS.map(r => `<span class="or-tag" style="left:0;top:${r[4]}px">${r[3]}</span>`).join('');
    nodes = RINGS.flatMap(([key, r, sz], ri) => s[key].filter(p => keep(p.hash)).map((p, i, ps) => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = `or-n ${/png$/.test(p.icon) ? '' : 'rd'} ${own && !mode && missing(p) ? 'miss' : ''}`; el.title = p.name; el.setAttribute('aria-label', p.name);
      el.style.setProperty('--s', `${Math.min(sz, 2 * Math.PI * r / ps.length * .82)}px`);
      el.innerHTML = `<img src="${p.icon}" alt="">`; box.append(el);
      const n = { p, el, r, ri, a: 2 * Math.PI * (i + .5) / ps.length - Math.PI / 2, dir: ri % 2 ? -1 : 1 };
      el.onclick = () => pickNode(n);
      return n;
    }));
    show(null); read(null);
    if (!nodes.length) $('.or-read').innerHTML = `<p class="sx-desc">${mode === 'ok' ? 'Di questa sottoclasse non hai ancora niente.' : 'Di questa sottoclasse non ti manca niente.'}</p>`;
    $('.or-kw').innerHTML = '';
    const ls = await loadLinks(api);
    if (!root.isConnected || s !== subs[at.e]) return;
    kws = ls.map(k => ({ ...k, n: nodes.filter(n => k.gen.has(n.p.name) || k.use.has(n.p.name)).length })).filter(k => k.n >= 3).sort((a, b) => b.n - a.n).slice(0, 7);
    $('.or-kw').innerHTML = kws.length ? `<p>Segui un effetto</p><div>${kws.map((k, i) => `<button type="button" data-k="${i}" aria-pressed="false">${esc(k.label)}</button>`).join('')}</div>` : '';
    root.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => pickKw(kws[+b.dataset.k]); });
  };
  // Gli anelli girano piano e si fermano quando si punta o si sceglie qualcosa.
  let last = performance.now(), t = 0, speed = 1, over = false, seen = !host;
  if (host) new IntersectionObserver(([x]) => {
    seen = x.isIntersecting;
    if (seen) root.classList.add('seen');
  }, { rootMargin: '0px 0px -15% 0px' }).observe(root);
  $('.or-nodes').onpointerover = (e) => { over = !!e.target.closest('.or-n'); };
  $('.or-nodes').onpointerout = () => { over = false; };
  const tick = (now) => {
    if (!root.isConnected) return;
    if (!seen) { last = now; return requestAnimationFrame(tick); }
    speed += ((focus || over || still ? 0 : 1) - speed) * .08; t += Math.min(50, now - last) * speed; last = now;
    for (const n of nodes) {
      const a = n.a + n.dir * t * .00006 / (1 + n.ri * .5);
      n.x = Math.cos(a) * n.r; n.y = Math.sin(a) * n.r;
      n.el.style.transform = `translate(${n.x.toFixed(2)}px, ${n.y.toFixed(2)}px)`;
    }
    const ls = root.querySelectorAll('.or-sky line');
    focus?.lines.forEach((l, i) => { for (const [k, v] of [['x1', l.a?.x], ['y1', l.a?.y], ['x2', l.b?.x], ['y2', l.b?.y]]) ls[i]?.setAttribute(k, v ?? 0); });
    requestAnimationFrame(tick);
  };
  root.querySelectorAll('[data-c]').forEach(b => { b.onclick = async () => { at.c = +b.dataset.c; press(root, 'c', at.c); subs = await six(at.c); if (root.isConnected) build(); }; });
  new ResizeObserver(size).observe(root); build(); requestAnimationFrame(tick);
  return { set: (s) => { subs = s; build(); } };
}

// ---------- 3. carte ----------
// Un mazzo per classe. La carta scelta resta grande a sinistra e sul retro si legge ogni abilità.
function carte({ $app, esc, at, six, first, remember }) {
  let subs = first, open = false;
  $app.innerHTML = `<div class="sx ca"><div class="ca-top">${clsNav(at)}</div><div class="ca-title"><h1>Scegli una carta</h1><p>Sei poteri per ogni classe. Aprine uno per vedere cosa sa fare.</p></div><div class="ca-deck"></div><section class="ca-kit"></section></div>`;
  const root = $app.querySelector('.ca'), deck = root.querySelector('.ca-deck'), kit = root.querySelector('.ca-kit');
  const close = () => { open = false; root.classList.remove('open'); deck.querySelectorAll('.sel').forEach(x => x.classList.remove('sel', 'flip')); };
  const deal = () => {
    deck.innerHTML = subs.map((s, i) => `<button type="button" class="ca-card" data-e="${i}" style="--i:${i};--o:${i - 2.5};--cc:${ELS[i].c};--d:${ELS[i].deep}${i === 5 ? `;--px:${[82, 14, 74][at.c]}%` : ''}" aria-label="${esc(s.name)}"><span class="ca-in">
      <span class="ca-f"><img class="a" src="${s.shot}" alt=""><img class="i" src="${s.icon}" alt=""><span class="n"><b>${esc(s.name)}</b><small>${ELS[i].name}</small></span></span><span class="ca-b"></span></span></button>`).join('');
    deck.querySelectorAll('.ca-card').forEach(b => {
      const i = +b.dataset.e;
      b.onpointerenter = () => { if (!open) tint(root, i); };
      b.onclick = () => {
        if (!open || i !== at.e) return choose(i);
        if (!b.classList.contains('flip')) return close();
        b.classList.remove('flip'); press(kit, 'p', -1);
      };
    });
  };
  const choose = (i) => {
    at.e = i; open = true; tint(root, i); remember(); root.classList.add('open');
    const cards = [...deck.children], s = subs[i], list = all(s);
    cards.forEach((c, j) => { c.classList.toggle('sel', j === i); c.classList.remove('flip'); });
    let j = 0;
    const row = (t, ps, wide) => ps.length ? `<div class="ca-row ${wide ? 'w' : ''}"><p>${t}</p><div class="ca-hand">${ps.map(p => `<span><button type="button" class="ca-s" data-p="${list.indexOf(p)}" style="--j:${j++}" aria-pressed="false"><img src="${p.icon}" alt=""><b>${esc(p.name)}</b></button></span>`).join('')}</div></div>` : '';
    kit.innerHTML = `<h2>${esc(s.name)}</h2><p class="ca-fl">${esc(s.flavor)}</p><div class="ca-rows">${row('Super', s.supers)}${row('Nature', s.aspects)}${row('Abilità', s.skills, 1)}${row('Frammenti', s.fragments, 1)}</div>`;
    kit.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => {
      const p = list[+b.dataset.p], c = cards[i];
      press(kit, 'p', +b.dataset.p);
      c.querySelector('.ca-b').innerHTML = `<img src="${p.icon}" alt=""><b>${esc(p.name)}</b><span class="t">${esc(p.type)}</span><span class="sx-desc">${esc(say(p))}</span>`;
      c.classList.add('flip');
    }; });
  };
  root.querySelectorAll('[data-c]').forEach(b => { b.onclick = async () => { at.c = +b.dataset.c; press(root, 'c', at.c); subs = await six(at.c); if (!root.isConnected) return; close(); remember(); deal(); }; });
  tint(root, at.e); deal();
}

// ---------- 4. mano: le carte accendono la luce, le orbite la spiegano ----------
function mano(ctx) {
  const { $app, esc, at, six, first } = ctx;
  let subs = first, hoverTimer, classRequest = 0;
  $app.innerHTML = `<div class="sx lu mx">
    <section class="lu-stage">
      <div class="mx-light" aria-hidden="true"></div>
      <div class="lu-top">${clsNav(at)}</div>
      <div class="lu-name"></div>
      <div class="mx-fan" role="group" aria-label="Poteri"></div>
      <button type="button" class="mx-scroll">Esplora le orbite<span aria-hidden="true"></span></button>
    </section>
    <div class="mx-transfer" aria-hidden="true" hidden><img alt=""></div>
    <section class="mx-orbits" aria-label="Orbite delle abilità" tabindex="-1"></section>
  </div>`;
  const root = $app.querySelector('.mx');
  const light = root.querySelector('.mx-light');
  const nameBox = root.querySelector('.lu-name');
  const fan = root.querySelector('.mx-fan');
  const below = root.querySelector('.mx-orbits');
  const header = document.querySelector('.topbar');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const cancelHover = () => {
    clearTimeout(hoverTimer);
    hoverTimer = undefined;
  };
  const scrollToOrbits = () => {
    below.focus({ preventScroll: true });
    below.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth' });
  };
  const words = () => {
    const s = subs[at.e];
    nameBox.innerHTML = `<h1>${esc(s.name)}</h1><p>${esc(s.flavor)}</p>`;
    nameBox.classList.remove('swap'); void nameBox.offsetWidth; nameBox.classList.add('swap');
  };
  const paint = () => {
    light.style.setProperty('--hx', CLS[at.c].hx);
    light.style.setProperty('--hy', CLS[at.c].hy);
    light.innerHTML = subs.map((s, i) => `<div class="${i === at.e ? 'on' : ''}" style="--cc:${ELS[i].c};--d:${ELS[i].deep}"><img src="${s.shot}" alt=""></div>`).join('');
    // Nella carta si inquadra il potere nella mano; i prismatici hanno un'altra posa.
    const px = [[96, 77], [88, 12], [95, 75]][at.c];
    fan.innerHTML = subs.map((s, i) => `<button type="button" class="mx-card" data-e="${i}" style="--i:${i};--o:${i - 2.5};--cc:${ELS[i].c};--d:${ELS[i].deep};--px:${px[+(i === 5)]}%" aria-pressed="${i === at.e}" aria-label="${esc(s.name)}, ${ELS[i].name}"><span><img class="a" src="${s.shot}" alt=""><img class="i" src="${s.icon}" alt=""><b>${ELS[i].name}</b></span></button>`).join('');
    fan.querySelectorAll('button').forEach(b => {
      const e = +b.dataset.e;
      // Serve un movimento del puntatore: lo scorrimento può spostare le carte sotto un mouse fermo.
      b.onpointermove = (ev) => {
        if (ev.pointerType === 'touch' || e === at.e || hoverTimer !== undefined) return;
        hoverTimer = setTimeout(() => { cancelHover(); shine(e); }, 80);
      };
      b.onpointerleave = cancelHover;
      b.onfocus = () => { if (b.matches(':focus-visible')) shine(e); };
      // Al tocco la prima volta accende, la seconda scende alle orbite; col mouse la carta è già accesa.
      b.onclick = (ev) => {
        const selected = at.e === e;
        shine(e);
        if (selected || ev.pointerType !== 'touch') scrollToOrbits();
      };
    });
  };
  const shine = (e) => {
    cancelHover();
    if (!root.isConnected || e === at.e) return;
    at.e = e;
    press(fan, 'e', e);
    Array.from(light.children).forEach((layer, i) => layer.classList.toggle('on', i === e));
    tint(root, e);
    words();
    orbits.set(subs);
    queueFlight();
  };
  root.querySelectorAll('[data-c]').forEach(b => { b.onclick = async () => {
    cancelHover();
    const request = ++classRequest;
    const c = +b.dataset.c;
    if (c === at.c) return;
    const next = await six(c);
    if (!root.isConnected || request !== classRequest) return;
    cancelHover();
    at.c = c;
    subs = next;
    press(root, 'c', c);
    paint(); words(); orbits.set(subs);
    queueFlight();
  }; });
  root.querySelector('.mx-scroll').onclick = () => { cancelHover(); scrollToOrbits(); };
  tint(root, at.e); paint(); words();
  const orbits = orbite({ ...ctx, host: below, onPick: shine });

  const flight = root.querySelector('.mx-transfer');
  const flightIcon = flight.querySelector('img');
  const sky = below.querySelector('.or-sky');
  let flightFrame = 0;
  const drawFlight = () => {
    flightFrame = 0;
    if (!root.isConnected) return;
    root.classList.toggle('mx-scroll-linked', !motion.matches);
    if (motion.matches) {
      flight.hidden = true;
      root.classList.remove('mx-icon-away');
      return;
    }

    // L'icona torna nella carta risalendo. Atterra quando il centro delle orbite è ben visibile.
    const viewport = document.documentElement;
    const height = viewport.clientHeight;
    const start = height * .08;
    const destination = sky.getBoundingClientRect();
    const landing = scrollY + destination.top - height * .65;
    const end = Math.min(landing, viewport.scrollHeight - height);
    const progress = Math.max(0, Math.min(1, (scrollY - start) / Math.max(1, end - start)));
    const eased = progress * progress * (3 - 2 * progress);
    root.style.setProperty('--orbit-entry', eased);
    root.classList.toggle('mx-icon-away', progress > 0);
    flight.hidden = progress === 0 || progress === 1;
    if (flight.hidden) return;

    const card = fan.querySelector('[aria-pressed=true]');
    const icon = card.querySelector('.i');
    const from = icon.getBoundingClientRect();
    const origin = root.getBoundingClientRect();
    const startX = from.left + from.width / 2;
    const startY = from.top + from.height / 2;
    const arc = Math.sin(progress * Math.PI);
    const side = destination.left >= startX ? 1 : -1;
    const x = startX + (destination.left - startX) * eased + side * arc * Math.min(48, viewport.clientWidth * .1);
    const y = startY + (destination.top - startY) * eased - arc * Math.min(92, height * .12);
    const orbitScale = Number(sky.style.getPropertyValue('--k')) || 1;
    const cardScale = icon.offsetWidth / 104;
    const scale = cardScale + (orbitScale - cardScale) * eased + arc * .12;
    const matrix = new DOMMatrixReadOnly(getComputedStyle(card).transform);
    const angle = Math.atan2(matrix.b, matrix.a) * (1 - eased);
    if (flightIcon.src !== icon.src) flightIcon.src = icon.src;
    flight.style.transform = `translate3d(${x - origin.left}px, ${y - origin.top}px, 0) translate(-50%, -50%) rotate(${angle}rad) scale(${scale})`;
    flight.style.setProperty('--flight-glow', arc);
  };
  function queueFlight() {
    if (!flightFrame) flightFrame = requestAnimationFrame(drawFlight);
  }
  const listeners = new AbortController();
  addEventListener('scroll', queueFlight, { passive: true, signal: listeners.signal });
  addEventListener('resize', queueFlight, { signal: listeners.signal });
  motion.addEventListener('change', queueFlight, { signal: listeners.signal });
  const layout = new ResizeObserver(() => {
    if (!root.isConnected) {
      listeners.abort();
      layout.disconnect();
      cancelAnimationFrame(flightFrame);
      return;
    }
    if (header) root.style.setProperty('--header-height', `${header.offsetHeight}px`);
    queueFlight();
  });
  layout.observe(root);
  layout.observe(below);
  if (header) layout.observe(header);
  queueFlight();
}
