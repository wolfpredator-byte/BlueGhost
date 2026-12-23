// Collezioni in the language of the Estetica page (#/collezioni-idee/galleria[/<node>]):
// the home is a full-screen carousel with the categories as its index, then a room per category;
// a section page has the map's header (title, what you have, Tutte / Sbloccate / Mancanti) and walls of icons
// with the bar at the bottom that follows the pointer, like the shader wall.
import { carousel } from './look-ideas.js';

const ITEM_TBL = 'DestinyInventoryItemDefinition';
const ROOT = { oggetti: '3790247699', distintivi: '498211331', catalizzatori: '2642502414', medaglie: '3901403713' };
const EXO_WEAPONS = '2214408526';
// The carousel and the rooms, in order. Colours from the site's element and class palette.
const CATS = [
  ['esotiche', 'Esotiche', '#e8c46a', 'Armi, armature e decori esotici: i pezzi unici del sistema.'],
  ['armi', 'Armi', '#f0631e', 'Primarie, speciali e pesanti, con i loro decori.'],
  ['armatura', 'Armatura', '#5cc3e8', 'Ogni set, per Titani, Cacciatori e Stregoni.'],
  ['equipaggiamento', 'Equipaggiamento', '#b185df', 'Spettri, navi, astori, manufatti e modifiche.'],
  ['stile', 'Stile', '#35e366', 'Emblemi, shader, transmat, mosse finali e tutto il resto.'],
  ['distintivi', 'Distintivi', '#4d88ff', 'Una stagione o un luogo completati per ogni classe.'],
  ['catalizzatori', 'Catalizzatori', '#46f0f5', 'Modelli da forgiare e catalizzatori esotici.'],
  ['medaglie', 'Medaglie', '#ee6a4f', 'Le imprese del Crogiolo, dell\'Azzardo e dell\'Avanguardia.'],
];
// Armi, Armatura e Stile aprono le pagine vere in modo collezione (collections-mode.js).
const TWIN = { armi: '#/collezioni-idee/armi', armatura: '#/collezioni-idee/armature', stile: '#/collezioni-idee/estetica' };
const TWIN_OF = { 1528930164: TWIN.armi, 1605042242: TWIN.armatura, 3066887728: TWIN.stile };
const KEY_OF = { Esotiche: 'esotiche', Armi: 'armi', Armatura: 'armatura', Equipaggiamento: 'equipaggiamento', Stile: 'stile' };
const TIER = { 6: ['Esotico', '#e8c46a'], 5: ['Leggendario', '#b185df'], 4: ['Raro', '#5c9ad6'], 3: ['Non comune', '#4fa36b'], 2: ['Comune', '#c3bcb4'] };
const pct = (got, total) => total ? Math.round(got / total * 100) : 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export async function galleria(hash, params, ctx) {
  return hash ? room(hash, params, ctx) : home(ctx);
}

// ---------- home ----------
async function home(ctx) {
  const { $app, api, esc, img, fmt, ARROW, stale } = ctx;
  const get = (h) => api(`collezione/${h}`);
  const [obj, badges, cata, med, exo] = await Promise.all([get(ROOT.oggetti), get(ROOT.distintivi), get(ROOT.catalizzatori), get(ROOT.medaglie), get(EXO_WEAPONS)]);
  // Catalysts and medals sit one level down; their icons make the walls.
  const cataNode = cata.nodes[0] && await get(cata.nodes[0].hash), medNode = med.nodes[0] && await get(med.nodes[0].hash);
  const [exoLeaves, cataLeaves, medLeaves] = await Promise.all([Promise.all(exo.nodes.map(c => get(c.hash))),
    Promise.all((cataNode?.nodes || []).slice(-1).map(c => get(c.hash))), Promise.all((medNode?.nodes || []).map(c => get(c.hash)))]);
  if (stale()) return;
  const by = Object.fromEntries(obj.nodes.filter(c => KEY_OF[c.name]).map(c => [KEY_OF[c.name], c]));
  by.distintivi = { ...badges, nodes: badges.nodes };
  by.catalizzatori = { ...(cataNode || cata), name: 'Catalizzatori' };
  by.medaglie = { ...(medNode || med), name: 'Medaglie' };
  const cats = CATS.filter(([id]) => by[id]).map(([id, name, color, say]) => ({ id, name, color, say, node: by[id] }));
  const href = (h) => `#/collezioni-idee/galleria/${h}`;
  const nums = (x) => x.got != null ? `${fmt(x.got)}/${fmt(x.total)}` : fmt(x.total);
  const sayOf = (c) => c.node.got != null && c.node.total ? `${c.say} Ne hai ${fmt(c.node.got)} su ${fmt(c.node.total)}.` : c.say;
  // A slide: the best screenshot, or a wall of icons where there are none.
  const fill = (list, n) => list.length ? Array.from({ length: n }, (_, i) => list[i % list.length]) : [];
  const icons = { distintivi: badges.nodes.map(b => b.icon), catalizzatori: cataLeaves.flatMap(l => l.records.map(r => r.icon)), medaglie: medLeaves.flatMap(l => l.records.map(r => r.icon)) };
  const slide = (c) => {
    const wall = icons[c.id]?.filter(Boolean);
    return wall ? `<div class="eg-slide swatch cg-${c.id}" data-s="${c.id}" aria-hidden="true"><div>${fill(wall, 289).map(x => `<img src="${img(x)}" alt="">`).join('')}</div></div>`
      : `<div class="eg-slide" data-s="${c.id}" aria-hidden="true">${c.node.cover ? `<img src="${img(c.node.cover.screenshot)}" alt="">` : ''}</div>`;
  };
  const head = (c, more = true) => `<header class="lk-h"><h2>${esc(c.name)}</h2><p>${esc(sayOf(c))}</p>${more ? `<a href="${TWIN[c.id] || href(c.node.hash)}">Vedi tutto</a>` : ''}</header>`;
  const shelf = (c) => `<section class="ws-shelf eg-room" id="cg-${c.id}" style="--el:${c.color}"><div class="ws-say"><h2>${esc(c.name)}</h2><p>${esc(sayOf(c))}</p><p><a href="${TWIN[c.id] || href(c.node.hash)}">Vedi tutto</a></p>
      <div class="ws-nav"><button type="button" data-dir="-1" aria-label="Indietro">${ARROW}</button><button type="button" data-dir="1" aria-label="Avanti">${ARROW}</button></div></div>
      <div class="ws-rail">${(c.node.children || []).map(k => `<a class="ws-gun" href="${href(k.hash)}">${k.cover ? `<img class="art" loading="lazy" src="${img(k.cover.screenshot)}" alt="">` : '<span class="art cg-blank"></span>'}
        <span class="ws-tag"><b>${esc(k.name)}</b><span>${nums(k)}${k.got != null ? ` · ${pct(k.got, k.total)}%` : ''}</span>${k.got != null ? `<i class="cg-line" style="--p:${pct(k.got, k.total)}%"></i>` : ''}</span></a>`).join('')}</div></section>`;
  // Exotic weapons you miss, newest first: the room's shelf.
  const missing = exoLeaves.flatMap(l => l.items).filter(i => i.owned === false && i.screenshot).reverse()
    .filter((i, k, list) => list.findIndex(x => x.name === i.name) === k).slice(0, 18);
  const exoCat = cats.find(c => c.id === 'esotiche');
  const recWall = (c, leaves) => `<div class="cg-recs">${leaves.flatMap(l => l.records).slice(0, 40).map(r => `<a href="${ctx.defLink('DestinyRecordDefinition', r.hash)}" class="${r.owned ? 'ok' : ''}">${r.icon ? `<img loading="lazy" src="${img(r.icon)}" alt="">` : ''}<b>${esc(r.name)}</b></a>`).join('')}</div>`;
  $app.innerHTML = `<div class="wx lk lk-g cg">
    <section class="eg-open" aria-roledescription="carosello" aria-label="Collezioni">${cats.map(slide).join('')}
      <div class="eg-title"><h1>Collezioni</h1>
        <a class="eg-list" href="${href(EXO_WEAPONS)}?mostra=no">Cosa ti manca ${ARROW}</a>
        <div class="eg-ctl"><button type="button" data-go="-1" aria-label="Precedente">${ARROW}</button><button type="button" class="eg-pause" aria-label="Ferma il carosello"><i></i></button><button type="button" data-go="1" aria-label="Successiva">${ARROW}</button></div></div><p></p>
      <nav class="eg-idx" aria-label="Categorie">${cats.map(c => `<button type="button" data-to="${c.id}" style="--el:${c.color}">${esc(c.name)}<small>${nums(c.node)}</small><i></i></button>`).join('')}</nav></section>
    ${exoCat ? `<section class="eg-room" id="cg-esotiche" style="--el:${exoCat.color}">${head(exoCat)}
      ${missing.length ? `<div class="ws"><section class="ws-shelf"><div class="ws-say"><h2>Ti mancano</h2><p>Le armi esotiche che non hai ancora, dalle più recenti. Sotto ogni nome, dove si ottiene.</p><p><a href="${href(EXO_WEAPONS)}?mostra=no">Vedi tutte</a></p>
        <div class="ws-nav"><button type="button" data-dir="-1" aria-label="Indietro">${ARROW}</button><button type="button" data-dir="1" aria-label="Avanti">${ARROW}</button></div></div>
        <div class="ws-rail">${missing.map(g => `<a class="ws-gun" href="${ctx.defLink(ITEM_TBL, g.hash)}"><img class="art" loading="lazy" src="${img(g.screenshot)}" alt=""><span class="ws-tag"><b>${esc(g.name)}</b><span>${esc(g.source.replace(/^Fonte:\s*/, ''))}</span></span></a>`).join('')}</div></section></div>` : ''}</section>` : ''}
    <div class="ws">${cats.filter(c => ['armi', 'armatura', 'equipaggiamento', 'stile'].includes(c.id)).map(shelf).join('')}</div>
    ${by.distintivi ? `<section class="eg-room cg-badges" id="cg-distintivi" style="--el:#4d88ff">${head(cats.find(c => c.id === 'distintivi'))}
      <div class="cg-bwall">${badges.nodes.map(b => `<a href="${href(b.hash)}" class="${b.got != null && b.got >= b.total ? 'full' : ''}" style="--p:${pct(b.got || 0, b.total)}%" title="${esc(b.name)}">${b.icon ? `<img loading="lazy" src="${img(b.icon)}" alt="">` : ''}<span class="nm"><b>${esc(b.name)}</b><small>${nums(b)}</small></span><i></i></a>`).join('')}</div></section>` : ''}
    ${['catalizzatori', 'medaglie'].map(id => { const c = cats.find(x => x.id === id); return c ? `<section class="eg-room" id="cg-${id}" style="--el:${c.color}">${head(c)}${recWall(c, id === 'catalizzatori' ? cataLeaves : medLeaves)}</section>` : ''; }).join('')}
  </div>`;
  const root = $app.querySelector('.cg');
  root.querySelector('.eg-idx').onclick = (e) => { const b = e.target.closest('button'); if (b) root.querySelector(`#cg-${b.dataset.to}`)?.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' }); };
  carousel(root.querySelector('.eg-open'), cats);
  root.querySelectorAll('.ws-nav button').forEach(b => { b.onclick = () => { const r = b.closest('.ws-shelf').querySelector('.ws-rail'); r.scrollBy({ left: b.dataset.dir * r.clientWidth * .7, behavior: calm.matches ? 'auto' : 'smooth' }); }; });
}

// ---------- a section ----------
async function room(hash, params, ctx) {
  const { $app, api, esc, img, fmt, ARROW, defLink, stale } = ctx;
  if (TWIN_OF[hash]) return void location.replace(TWIN_OF[hash]); // queste sezioni hanno la loro pagina vera
  const get = (h) => api(`collezione/${h}`);
  const n = await get(hash);
  // Up to 8 sub-sections that hold items: all on one page, a wall each. Deeper or longer: cards to open.
  const leafKids = n.nodes.length && n.nodes.length <= 8 && n.nodes.every(c => c.leaf) ? n.nodes : [];
  const leaves = await Promise.all(leafKids.map(c => get(c.hash)));
  if (stale()) return;
  const href = (h) => `#/collezioni-idee/galleria/${h}`;
  const groups = [...(n.items.length || n.records.length ? [{ name: '', node: n }] : []), ...leaves.map((l, i) => ({ name: leafKids[i].name, node: l }))];
  const all = groups.flatMap(g => [...g.node.items, ...g.node.records.map(r => ({ ...r, rec: true }))]);
  const cards = leafKids.length ? [] : n.nodes;
  // A handful of sections reads like the Armi / Armature pages: one tall panel each, side by side.
  if (cards.length >= 2 && cards.length <= 8) return panels(n, cards, ctx);
  const st ={ own: params.get('mostra') || '', q: '' };
  const parent = n.crumbs.at(-1);
  const back = !parent || parent.hash === ROOT.oggetti ? ['#/collezioni-idee/galleria', 'Collezioni'] : [href(parent.hash), parent.name];
  const color = TIER[6][1];
  const own = n.got != null && n.total;
  $app.innerHTML = `<div class="wx lk cg cg-room" style="--el:${color}">
    <header class="cg-top">
      <div><a class="cg-back" href="${back[0]}">${ARROW}${esc(back[1])}</a><h1>${esc(n.name)}</h1>
        <p class="mp-say"><b>${fmt(n.total)}</b>${esc(n.description || (cards.length ? 'Scegli una sezione.' : 'Passa sulla parete per scoprirli, clicca per fermarne uno.'))}</p>
        ${own ? `<div class="mp-own"><p><b>${fmt(n.got)}</b> su ${fmt(n.total)} ${n.mine ? 'sbloccati' : ''}${n.mine && ctx.demo !== false ? ' nel tuo profilo' : ''}</p><div class="mp-bar"><i style="width:${pct(n.got, n.total)}%"></i></div>
          ${all.length ? `<div class="mp-seg" role="group" aria-label="Mostra">${[['', 'Tutti'], ['ok', 'Sbloccati'], ['no', 'Mancanti']].map(([v, l]) => `<button type="button" data-own="${v}" aria-pressed="${st.own === v}">${l}</button>`).join('')}</div>` : ''}</div>` : ''}</div>
      ${all.length ? `<form class="cg-find" role="search"><input type="search" placeholder="Cerca per nome" aria-label="Cerca per nome"></form>` : ''}
    </header>
    ${cards.length ? `<div class="cg-cards">${cards.map(k => `<a class="ws-gun" href="${href(k.hash)}">${k.cover ? `<img class="art" loading="lazy" src="${img(k.cover.screenshot)}" alt="">` : k.icon ? `<span class="art cg-blank"><img src="${img(k.icon)}" alt=""></span>` : '<span class="art cg-blank"></span>'}
      <span class="ws-tag"><b>${esc(k.name)}</b><span>${k.got != null ? `${fmt(k.got)}/${fmt(k.total)} · ${pct(k.got, k.total)}%` : `${fmt(k.total)} voci`}</span>${k.got != null ? `<i class="cg-line" style="--p:${pct(k.got, k.total)}%"></i>` : ''}</span></a>`).join('')}</div>` : ''}
    ${groups.map(g => `<section class="cg-group">${g.name ? `<header class="lk-h"><h2>${esc(g.name)}</h2><p>${g.node.got != null ? `${fmt(g.node.got)} su ${fmt(g.node.total)}` : `${fmt(g.node.total)} voci`}</p></header>` : ''}
      <div class="cg-wall">${[...g.node.items, ...g.node.records.map(r => ({ ...r, rec: true }))].map(it => `<button type="button" data-i="${all.indexOf(all.find(x => x === it) || it)}" class="${it.owned === false ? 'miss' : ''}" title="${esc(it.name)}">${it.icon ? `<img loading="lazy" src="${img(it.icon)}" alt="">` : ''}</button>`).join('')}</div></section>`).join('')}
    ${all.length ? `<div class="eg-say"><img class="eg-now" alt=""><div class="eg-who" aria-live="polite"></div></div>` : ''}
  </div>`;
  const root = $app.querySelector('.cg-room');
  // Each wall button points at its item in `all`, in the order they were drawn.
  root.querySelectorAll('.cg-wall button').forEach((b, i) => { b.dataset.i = i; });
  const bar = root.querySelector('.eg-say');
  if (!bar) return;
  const now = bar.querySelector('.eg-now'), who = bar.querySelector('.eg-who');
  let held = null;
  const show = (it) => {
    if (!it) return;
    const t = TIER[it.tier];
    bar.style.setProperty('--el', it.owned === false ? '#ffc27a' : t?.[1] || '#7fd4ff');
    now.src = it.icon ? img(it.icon) : '';
    now.classList.toggle('miss', it.owned === false);
    who.innerHTML = `<span class="cg-who"><small>${t ? `<i style="--c:${t[1]}"></i>${t[0]}` : it.rec ? 'Trionfo' : ''}${it.type ? ` · ${esc(it.type)}` : ''}</small><b>${esc(it.name)}</b>
      <em class="${it.owned === false ? 'no' : ''}">${it.owned == null ? '' : it.owned ? (it.rec ? 'Completato' : 'Sbloccato') : (it.rec ? 'Da completare' : 'Non ancora sbloccato')}${it.source ? ` <span>${esc(it.source.replace(/^Fonte:\s*/, ''))}</span>` : it.description ? ` <span>${esc(it.description)}</span>` : ''}</em></span>
      <a href="${it.rec ? defLink('DestinyRecordDefinition', it.hash) : it.hash ? defLink(ITEM_TBL, it.hash) : '#'}">Apri la scheda ${ARROW}</a>`;
  };
  const buttons = [...root.querySelectorAll('.cg-wall button')];
  const apply = () => {
    const q = st.q.trim().toLowerCase();
    buttons.forEach(b => { const it = all[b.dataset.i]; const ok = (!st.own || it.owned == null || (st.own === 'ok' ? it.owned : !it.owned)) && (!q || it.name.toLowerCase().includes(q)); b.classList.toggle('off', !ok); });
    root.classList.toggle('finding', !!q);
  };
  root.addEventListener('pointerover', (e) => { const b = e.target.closest('.cg-wall button'); if (b && !held) show(all[b.dataset.i]); });
  root.addEventListener('focusin', (e) => { const b = e.target.closest('.cg-wall button'); if (b) show(all[b.dataset.i]); });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('.cg-wall button');
    if (b) { const same = held === b; held?.setAttribute('aria-pressed', 'false'); held = same ? null : b; if (held) { held.setAttribute('aria-pressed', 'true'); show(all[b.dataset.i]); } return; }
    const o = e.target.closest('[data-own]');
    if (o) { st.own = o.dataset.own; root.querySelectorAll('[data-own]').forEach(x => x.setAttribute('aria-pressed', x === o)); apply();
      const p = new URLSearchParams(params); st.own ? p.set('mostra', st.own) : p.delete('mostra'); history.replaceState(null, '', `${href(hash)}${p.size ? `?${p}` : ''}`); }
  });
  root.addEventListener('dblclick', (e) => { const b = e.target.closest('.cg-wall button'); if (b) location.hash = bar.querySelector('.eg-who a').getAttribute('href'); });
  const find = root.querySelector('.cg-find');
  if (find) { find.onsubmit = (e) => e.preventDefault(); find.querySelector('input').oninput = (e) => { st.q = e.target.value; apply(); }; }
  apply();
  show(all.find(it => it.owned === false) || all[0]);
}

// ---------- a category opened: the sections as accordion panels, like #/s/armi and #/s/armature ----------
const CLASS_COLOR = { Titani: '#ee6a4f', Cacciatori: '#5cc3e8', Stregoni: '#f0c04e' };

async function panels(n, kids, ctx) {
  const { $app, api, esc, img, fmt, ARROW, defLink, stale } = ctx;
  const href = (h) => `#/collezioni-idee/galleria/${h}`;
  const full = await Promise.all(kids.map(k => api(`collezione/${k.hash}`).catch(() => null)));
  if (stale()) return;
  const key = [n.name, ...n.crumbs.map(c => c.name)].map(x => KEY_OF[x]).find(Boolean);
  const cat = CATS.find(c => c[0] === key) || CATS[0];
  const palette = [cat[2], ...CATS.map(c => c[2]).filter(c => c !== cat[2])];
  const parent = n.crumbs.at(-1);
  const back = !parent || parent.hash === ROOT.oggetti ? ['#/collezioni-idee/galleria', 'Collezioni'] : [href(parent.hash), parent.name];
  const count = (x) => x.got != null ? `${fmt(x.got)} su ${fmt(x.total)}` : `${fmt(x.total)} voci`;
  // What each panel shows on its rack: the sub-sections with their cover, or for a leaf its best pieces.
  const rack = (k) => {
    if (!k) return [];
    if (k.nodes.length) return k.nodes.map(c => ({ name: c.name, shot: !!c.cover, art: c.cover?.screenshot || c.icons?.[0]?.wide, icon: c.icon || c.icons?.[0]?.icon, sub: count(c), p: c.got != null ? pct(c.got, c.total) : null, to: href(c.hash) }));
    return [...k.items].filter(i => i.screenshot).sort((a, b) => (b.tier || 0) - (a.tier || 0))
      .map(i => ({ name: i.name, shot: true, art: i.screenshot, sub: i.type || '', miss: i.owned === false, to: defLink(ITEM_TBL, i.hash) }));
  };
  const N = kids.length, open = N <= 3 ? 74 : N === 4 ? 64 : Math.max(44, 60 - (N - 5) * 4), shut = (100 - open) / (N - 1);
  const first = Math.max(0, kids.findIndex(k => k.cover));
  $app.innerHTML = `<div class="wx we cg-we" style="--el:${cat[2]}">
    <header class="wx-top"><a class="wx-back" href="${back[0]}">${ARROW}${esc(back[1])}</a><h1>${esc(n.name)}</h1>
      ${n.got != null ? `<p class="cg-wtot"><b>${fmt(n.got)}</b> su ${fmt(n.total)} sbloccati<i style="--p:${pct(n.got, n.total)}%"></i></p>` : `<p class="cg-wtot"><b>${fmt(n.total)}</b> voci</p>`}</header>
    <div class="we-row" style="--shut:${shut}cqw;--open:${open}cqw">${kids.map((k, i) => {
      const list = rack(full[i]).slice(0, 6), color = CLASS_COLOR[k.name] || palette[i % palette.length];
      const p = k.got != null ? pct(k.got, k.total) : null, on = i === first;
      const art = k.cover?.screenshot || list.find(x => x.shot)?.art;
      const icons = art ? [] : k.icons?.length ? k.icons : full[i] ? [...full[i].items, ...full[i].nodes].filter(x => x.icon).slice(0, 36) : [];
      const wide = icons.length && icons.every(x => x.wide);
      return `<section class="we-p ${on ? 'on' : ''}" data-to="${href(k.hash)}" style="--el:${color}">
        ${art ? `<img class="we-art" src="${img(art)}" alt="">` : icons.length ? `<div class="we-art cg-mosaic ${wide ? 'wide' : ''}">${icons.map(x => `<img loading="lazy" src="${img(wide ? x.wide : x.icon)}" alt="">`).join('')}</div>` : ''}
        <button class="we-tab" type="button" aria-expanded="${on}"><b>${esc(k.name)}</b>${p != null ? `<small>${p}%</small>` : ''}</button>
        <div class="we-in"><div class="we-title"><h2><a href="${href(k.hash)}">${esc(k.name)}</a></h2></div>
          <p class="we-say">${esc(k.description || '')}${k.description ? ' ' : ''}<b>${count(k)}</b>${p != null ? ` · ${p}%` : ''}${k.cover?.name ? ` <span>In copertina: ${esc(k.cover.name)}</span>` : ''}</p>
          ${p != null ? `<i class="cg-wbar" style="--p:${p}%"></i>` : ''}
          ${list.length ? `<div class="we-rack">${list.map(x => `<a href="${x.to}" class="${x.miss ? 'miss' : ''}">${x.art ? `<img data-src="${esc(img(x.art))}" alt="">` : x.icon ? `<img class="ic" data-src="${esc(img(x.icon))}" alt="">` : '<img alt="">'}${x.p != null ? `<i class="cg-line" style="--p:${x.p}%"></i>` : ''}<span><b>${esc(x.name)}</b><small>${esc(x.sub)}</small></span></a>`).join('')}</div>` : ''}
          <a class="we-more" href="${href(k.hash)}">Esplora ${k.name.toLowerCase()} ${ARROW}</a></div></section>`;
    }).join('')}</div></div>`;
  const row = $app.querySelector('.we-row'), all = [...row.querySelectorAll('.we-p')];
  const warm = (p) => p?.querySelectorAll('img[data-src]').forEach(i => { i.onload = () => i.classList.add('in'); i.src = i.dataset.src; i.removeAttribute('data-src'); });
  warm(all.find(p => p.classList.contains('on')));
  const show = (p) => { warm(p); all.forEach(x => { x.classList.toggle('on', x === p); x.querySelector('.we-tab').setAttribute('aria-expanded', x === p); }); };
  let timer;
  row.onclick = (e) => {
    const p = e.target.closest('.we-p');
    if (!p || e.target.closest('a')) return;
    if (!p.classList.contains('on') || e.target.closest('.we-tab')) { show(p); return; }
    location.hash = p.dataset.to; // the open panel's picture leads to its page
  };
  all.forEach(p => {
    p.onpointerenter = (e) => { clearTimeout(timer); if (e.pointerType === 'mouse') timer = setTimeout(() => show(p), 160); };
    p.onpointerleave = () => clearTimeout(timer);
  });
}
