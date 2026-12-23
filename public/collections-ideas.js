// Three studies for Collezioni and the pages under it (#/collezioni-idee/<view>[/<node>]):
// vetrine  — big art tiles with progress, then art cards where what you miss is dimmed;
// archivio — like the game: a tree on the left, an icon mosaic, the chosen item on the right;
// galleria — the Estetica page's language: a full-screen carousel, rooms with shelves, icon walls with a bar that follows the pointer;
// percorso — about completing: segmented progress per category, what is nearly done, and what you miss with where to get it.
// All read api collezione/<node>: progress, covers and, signed in or in the demo, what the player has unlocked.
const VIEWS = ['vetrine', 'archivio', 'percorso', 'galleria'];
import { galleria } from './collections-gallery.js';
const TABS = [['oggetti', 'Oggetti', '3790247699'], ['distintivi', 'Distintivi', '498211331'], ['catalizzatori', 'Modelli e catalizzatori', '2642502414'], ['medaglie', 'Medaglie', '3901403713']];
const ROOTS = new Set(TABS.map(t => t[2]));
const ITEM_TBL = 'DestinyInventoryItemDefinition';

export async function viewCollectionIdea(view, hash, params, ctx) {
  view = VIEWS.includes(view) ? view : 'vetrine';
  const { api, stale } = ctx;
  if (view === 'galleria') return galleria(hash, params, ctx);
  const get = (h) => api(`collezione/${h}`);
  const tab = TABS.find(t => t[0] === params.get('tab')) || (hash ? null : TABS[0]);
  let n = await get(hash || tab[2]);
  // A tab whose root holds a single section (Catalizzatori, Medaglie) opens on that section.
  if (n.nodes.length === 1 && !n.items.length && !n.records.length) n = { ...(await get(n.nodes[0].hash)), name: n.name, crumbs: n.crumbs, unwrapped: true };
  if (stale()) return;
  const h = { ...ctx, view, get, params, tab, base: `#/collezioni-idee/${view}` };
  h.href = (x) => `${h.base}/${x}`;
  h.tabHref = (id) => `${h.base}?tab=${id}`;
  h.link = (it) => it.hash ? ctx.defLink(it.tier !== undefined ? ITEM_TBL : 'DestinyRecordDefinition', it.hash) : '#';
  await ({ vetrine, archivio, percorso })[view](n, h);
}

// ---------- shared ----------
const pct = (got, total) => total ? Math.round(got / total * 100) : 0;
const done = (x) => x.got != null && x.total > 0 && x.got >= x.total;
const tierCls = (t) => t === 6 ? ' exo' : t === 5 ? ' leg' : '';
const prog = (x, fmt) => x.got != null ? `${fmt(x.got)}<small>/${fmt(x.total)}</small>` : `${fmt(x.total)}<small> voci</small>`;
const bar = (x) => x.got != null ? `<span class="cx-bar${done(x) ? ' full' : ''}"><i style="width:${pct(x.got, x.total)}%"></i></span>` : '';
const iconOf = (it, img, cls = '') => `<span class="cx-ic${tierCls(it.tier)}${it.owned === false ? ' miss' : ''} ${cls}">${it.icon ? `<img src="${img(it.icon)}" alt="" loading="lazy">` : ''}${it.watermark ? `<img class="wm" src="${img(it.watermark)}" alt="" loading="lazy">` : ''}</span>`;
const crumbsOf = (n, h) => {
  const list = n.crumbs.map(c => ROOTS.has(c.hash) ? `<a href="${h.tabHref(TABS.find(t => t[2] === c.hash)[0])}">${h.esc(c.name)}</a>` : `<a href="${h.href(c.hash)}">${h.esc(c.name)}</a>`);
  return `<nav class="cx-crumbs"><a href="${h.base}">Collezioni</a>${list.map(l => `<i>›</i>${l}`).join('')}</nav>`;
};
// Items filter shared by the views: all, owned, missing.
const SHOW = [['', 'Tutti'], ['ok', 'Ottenuti'], ['no', 'Mancanti']];
const shown = (list, f) => list.filter(it => !f || it.owned == null || (f === 'ok' ? it.owned : !it.owned));
const mineNote = (n) => n.mine ? '' : '<p class="cx-note">Accedi per vedere cosa hai già sbloccato.</p>';

// ---------- 1. Vetrine ----------
async function vetrine(n, h) {
  const { $app, esc, img, fmt } = h;
  const root = !n.crumbs.length || n.unwrapped && n.crumbs.length <= 1;
  const tile = (c, big) => `<a class="cv-tile${big ? ' big' : ''}${done(c) ? ' full' : ''}" href="${h.href(c.hash)}">
      ${c.cover ? `<img class="art" src="${img(c.cover.screenshot)}" alt="" loading="lazy">` : ''}
      <span class="cv-tt">${c.icon ? `<img class="ic" src="${img(c.icon)}" alt="" loading="lazy">` : ''}<b>${esc(c.name)}</b>
        <span class="cv-num">${prog(c, fmt)}</span></span>${bar(c)}
      ${big && c.children ? `<span class="cv-kids">${c.children.slice(0, 5).map(k => `<span>${esc(k.name)}<small>${k.got != null ? `${pct(k.got, k.total)}%` : fmt(k.total)}</small></span>`).join('')}</span>` : ''}</a>`;
  const badge = (c) => `<a class="cv-badge${done(c) ? ' full' : ''}" href="${h.href(c.hash)}" style="--p:${pct(c.got || 0, c.total)}">
      <span class="ring">${c.icon ? `<img src="${img(c.icon)}" alt="" loading="lazy">` : ''}</span><b>${esc(c.name)}</b><small>${c.got != null ? `${c.got}/${c.total}` : `${c.total} voci`}</small></a>`;
  const head = root
    ? `<header class="cv-head"><div><p class="cx-eye">Il tuo archivio</p><h1>Collezioni</h1></div>
        ${n.got != null ? `<div class="cv-total"><b>${pct(n.got, n.total)}%</b><span>${fmt(n.got)} di ${fmt(n.total)} ${h.tab[0] === 'oggetti' ? 'oggetti' : 'voci'}</span>${bar(n)}</div>` : ''}</header>
      <nav class="cx-tabs">${TABS.map(([id, l]) => `<a href="${h.tabHref(id)}" class="${h.tab[0] === id ? 'on' : ''}">${l}</a>`).join('')}</nav>`
    : `<header class="cv-banner">${n.cover ? `<img class="art" src="${img(n.cover.screenshot)}" alt="">` : ''}
        <div>${crumbsOf(n, h)}<h1>${n.icon ? `<img src="${img(n.icon)}" alt="">` : ''}${esc(n.name)}</h1>
        ${n.description ? `<p class="cv-desc">${esc(n.description)}</p>` : ''}
        ${n.got != null ? `<div class="cv-total"><b>${pct(n.got, n.total)}%</b><span>${fmt(n.got)} di ${fmt(n.total)}</span>${bar(n)}</div>` : ''}</div></header>`;
  const allLeaf = n.nodes.length && n.nodes.every(c => c.leaf);
  let body = '';
  if (root && h.tab?.[0] === 'distintivi') body = `<div class="cv-badges">${n.nodes.map(badge).join('')}</div>`;
  else if (root) body = `<div class="cv-tiles top">${n.nodes.map(c => tile(c, true)).join('')}</div>`;
  else if (allLeaf) {
    // Like the game: the sub-sections as tabs, the items of the chosen one below.
    const sel = n.nodes.find(c => c.hash === h.params.get('sel')) || n.nodes[0];
    const leaf = await h.get(sel.hash);
    if (h.stale()) return;
    body = `<nav class="cv-sub">${n.nodes.map(c => `<a href="${h.href(n.hash)}?sel=${c.hash}" class="${c.hash === sel.hash ? 'on' : ''}${done(c) ? ' full' : ''}">${esc(c.name)}<small>${c.got != null ? `${c.got}/${c.total}` : c.total}</small></a>`).join('')}</nav>
      ${itemsBlock(leaf, h)}`;
  } else body = `${n.nodes.length ? `<div class="cv-tiles">${n.nodes.map(c => tile(c)).join('')}</div>` : ''}${itemsBlock(n, h)}`;
  $app.innerHTML = `<div class="cx cv">${head}${mineNote(n)}${body}</div>`;
  wireShow($app, h);
}

// Items as art cards (missing ones dimmed, with where they come from) and records as rows.
function itemsBlock(n, h) {
  const { esc, img } = h;
  const f = h.params.get('mostra') || '';
  const got = n.items.filter(i => i.owned).length;
  const cards = shown(n.items, f);
  return `${n.items.length ? `<div class="cx-tools">${n.mine ? `<div class="cx-chips">${SHOW.map(([v, l]) => `<button type="button" data-show="${v}" class="${f === v ? 'on' : ''}">${l}<small>${v === 'ok' ? got : v === 'no' ? n.items.length - got : n.items.length}</small></button>`).join('')}</div>` : ''}</div>
    <div class="cv-grid">${cards.map(it => `<a class="cv-card${tierCls(it.tier)}${it.owned === false ? ' miss' : ''}" href="${h.link(it)}">
      <span class="shot">${it.screenshot ? `<img src="${img(it.screenshot)}" alt="" loading="lazy">` : ''}${it.owned === false ? '<em>Mancante</em>' : it.owned ? '<em class="ok">Ottenuto</em>' : ''}</span>
      <span class="row">${iconOf(it, img)}<span class="t"><b>${esc(it.name)}</b><small>${esc(it.type)}</small></span></span>
      ${it.source ? `<span class="src">${esc(it.source.replace(/^Fonte:\s*/, ''))}</span>` : ''}</a>`).join('') || '<p class="cx-none">Niente da mostrare con questo filtro.</p>'}</div>` : ''}
    ${n.records.length ? `<div class="cx-recs">${n.records.map(r => `<a class="cx-rec${r.owned ? ' ok' : ''}" href="${h.link(r)}">${r.icon ? `<img src="${img(r.icon)}" alt="" loading="lazy">` : '<span></span>'}<span><b>${esc(r.name)}</b><small>${esc(r.description)}</small></span>${r.owned != null ? `<i>${r.owned ? 'Completato' : 'Da fare'}</i>` : ''}</a>`).join('')}</div>` : ''}`;
}
function wireShow($app, h) {
  $app.querySelectorAll('[data-show]').forEach(b => b.onclick = () => {
    const p = new URLSearchParams(h.params); b.dataset.show ? p.set('mostra', b.dataset.show) : p.delete('mostra');
    location.hash = location.hash.split('?')[0] + (p.size ? `?${p}` : '');
  });
}

// ---------- 2. Archivio ----------
async function archivio(n, h) {
  const { $app, esc, img, fmt } = h;
  // Sidebar: every tab with its sections; the branch you are in opens one level more.
  const roots = await Promise.all(TABS.map(t => h.get(t[2])));
  const path = new Set([...n.crumbs.map(c => c.hash), n.hash]);
  const curTab = h.tab?.[0] || TABS.find(t => path.has(t[2]))?.[0] || 'oggetti';
  const side = TABS.map(([id, label], i) => {
    let kids = roots[i].nodes;
    if (kids.length === 1 && kids[0].children) kids = kids[0].children;
    return `<section class="ca-grp${id === curTab ? ' open' : ''}"><a class="ca-root" href="${h.tabHref(id)}"><b>${label}</b><small>${roots[i].got != null && roots[i].total ? `${pct(roots[i].got, roots[i].total)}%` : ''}</small></a>
      ${id === curTab ? `<ul>${kids.map(c => `<li class="${path.has(c.hash) ? 'on' : ''}"><a href="${h.href(c.hash)}">${c.icon ? `<img src="${img(c.icon)}" alt="" loading="lazy">` : '<span></span>'}<span>${esc(c.name)}</span><small>${c.got != null ? `${c.got}/${c.total}` : c.total}</small></a>${bar(c)}
        ${path.has(c.hash) && c.children ? `<ul>${c.children.map(k => `<li class="${path.has(k.hash) ? 'on' : ''}"><a href="${h.href(k.hash)}"><span>${esc(k.name)}</span><small>${k.got != null ? `${k.got}/${k.total}` : k.total}</small></a></li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>` : ''}</section>`;
  }).join('');
  // Main: sections that hold items become mosaics; deeper ones become folders.
  const leafKids = n.nodes.filter(c => c.leaf);
  const leaves = leafKids.length && leafKids.length <= 12 ? await Promise.all(leafKids.map(c => h.get(c.hash))) : [];
  if (h.stale()) return;
  const all = [...n.items, ...leaves.flatMap(l => l.items)];
  const f = h.params.get('mostra') || '';
  const mosaic = (list) => `<div class="ca-mosaic">${shown(list, f).map(it => `<button type="button" class="ca-cell" data-i="${all.indexOf(it)}" title="${esc(it.name)}">${iconOf(it, img)}</button>`).join('')}</div>`;
  const folders = n.nodes.filter(c => !c.leaf || leafKids.length > 12);
  const total = n.got != null ? `<span class="ca-prog">${prog(n, fmt)} · ${pct(n.got, n.total)}%</span>${bar(n)}` : '';
  $app.innerHTML = `<div class="cx ca"><div class="ca-cols">
    <aside class="ca-side"><p class="cx-eye">Collezioni</p>${side}</aside>
    <main class="ca-main">
      ${n.crumbs.length ? crumbsOf(n, h) : ''}
      <header class="ca-head">${n.icon ? `<img src="${img(n.icon)}" alt="">` : ''}<div><h1>${esc(n.name)}</h1>${total}</div>
        ${all.length && n.mine ? `<div class="cx-chips">${SHOW.map(([v, l]) => `<button type="button" data-show="${v}" class="${f === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}</header>
      ${mineNote(n)}
      ${folders.length ? `<div class="ca-folders">${folders.map(c => `<a class="ca-folder${done(c) ? ' full' : ''}" href="${h.href(c.hash)}">${c.icon ? `<img src="${img(c.icon)}" alt="" loading="lazy">` : (c.cover ? `<img class="shot" src="${img(c.cover.screenshot)}" alt="" loading="lazy">` : '<span></span>')}
          <span><b>${esc(c.name)}</b><small>${c.got != null ? `${c.got}/${c.total}` : `${c.total} voci`}</small>${bar(c)}</span></a>`).join('')}</div>` : ''}
      ${n.items.length ? mosaic(n.items) : ''}
      ${leaves.map((l, i) => `<section class="ca-sec"><h2><a href="${h.href(leafKids[i].hash)}">${esc(leafKids[i].name)}</a><small>${leafKids[i].got != null ? `${leafKids[i].got}/${leafKids[i].total}` : leafKids[i].total}</small></h2>${mosaic(l.items)}${l.records.length ? recRows(l.records, h) : ''}</section>`).join('')}
      ${n.records.length ? recRows(n.records, h) : ''}
    </main>
    <aside class="ca-insp"></aside></div></div>`;
  const insp = $app.querySelector('.ca-insp');
  const show = (it) => {
    if (!it) { insp.innerHTML = '<p class="cx-none">Passa sopra a un oggetto per vederlo qui.</p>'; return; }
    insp.innerHTML = `<div class="ca-card${tierCls(it.tier)}">
      <div class="shot">${it.screenshot ? `<img src="${img(it.screenshot)}" alt="">` : ''}</div>
      <div class="ca-name">${iconOf(it, img)}<div><h2>${esc(it.name)}</h2><p>${esc(it.type)}</p></div></div>
      ${it.owned != null ? `<p class="ca-state${it.owned ? ' ok' : ''}">${it.owned ? 'Nella tua collezione' : 'Non ancora ottenuto'}</p>` : ''}
      ${it.source ? `<h3>Dove si ottiene</h3><p class="ca-src">${esc(it.source.replace(/^Fonte:\s*/, ''))}</p>` : ''}
      <a class="ca-open" href="${h.link(it)}">Apri la scheda →</a></div>`;
  };
  $app.querySelectorAll('.ca-cell').forEach(b => {
    b.onmouseenter = b.onfocus = () => show(all[b.dataset.i]);
    b.onclick = () => { $app.querySelectorAll('.ca-cell.on').forEach(x => x.classList.remove('on')); b.classList.add('on'); show(all[b.dataset.i]); };
    b.ondblclick = () => { location.hash = h.link(all[b.dataset.i]); };
  });
  show(all.find(it => it.owned === false && it.screenshot) || all[0]);
  wireShow($app, h);
}
const recRows = (recs, h) => `<div class="cx-recs">${recs.map(r => `<a class="cx-rec${r.owned ? ' ok' : ''}" href="${h.link(r)}">${r.icon ? `<img src="${h.img(r.icon)}" alt="" loading="lazy">` : '<span></span>'}<span><b>${h.esc(r.name)}</b><small>${h.esc(r.description)}</small></span>${r.owned != null ? `<i>${r.owned ? 'Completato' : 'Da fare'}</i>` : ''}</a>`).join('')}</div>`;

// ---------- 3. Percorso ----------
async function percorso(n, h) {
  const { $app, esc, img, fmt } = h;
  const root = !n.crumbs.length || n.unwrapped && n.crumbs.length <= 1;
  // A row per section: a bar split by its sub-sections, each filled by what you have.
  const row = (c) => {
    const parts = c.children?.length ? c.children : [c];
    return `<a class="cp-row${done(c) ? ' full' : ''}" href="${h.href(c.hash)}">
      <span class="cp-name">${c.icon ? `<img src="${img(c.icon)}" alt="" loading="lazy">` : '<span></span>'}<b>${esc(c.name)}</b></span>
      <span class="cp-seg">${parts.filter(k => k.total).map(k => `<span style="flex:${k.total}" title="${esc(k.name)}: ${k.got ?? '–'}/${k.total}"><i style="width:${pct(k.got || 0, k.total)}%"></i><small>${esc(k.name)}</small></span>`).join('')}</span>
      <span class="cp-num">${c.got != null ? `<b>${pct(c.got, c.total)}%</b><small>${fmt(c.got)}/${fmt(c.total)}</small>` : `<b>${fmt(c.total)}</b><small>voci</small>`}</span></a>`;
  };
  let body;
  if (root) {
    // Nearly done: sub-sections between 60% and 99%, closest first.
    const near = n.nodes.flatMap(c => (c.children || [c]).map(k => ({ ...k, parent: c.name }))).filter(k => k.got != null && k.total >= 3 && k.got < k.total)
      .sort((a, b) => (b.got / b.total) - (a.got / a.total) || (a.total - a.got) - (b.total - b.got)).slice(0, 6);
    body = `<div class="cp-rows">${n.nodes.map(row).join('')}</div>
      ${near.length ? `<h2 class="cp-h">Quasi completi</h2><div class="cp-near">${near.map(k => `<a href="${h.href(k.hash)}" class="cp-nc" style="--p:${pct(k.got, k.total)}">
        <span class="ring"><b>${pct(k.got, k.total)}%</b></span><span><small>${esc(k.parent)}</small><b>${esc(k.name)}</b><em>Ne mancano ${k.total - k.got}</em></span></a>`).join('')}</div>` : ''}`;
  } else if (n.nodes.length) {
    body = `<div class="cp-rows">${n.nodes.map(row).join('')}</div>${n.items.length || n.records.length ? hunt(n, h) : ''}`;
  } else body = hunt(n, h);
  const head = `<header class="cp-head">
      <div>${n.crumbs.length ? crumbsOf(n, h) : '<p class="cx-eye">Il tuo archivio</p>'}<h1>${root ? 'Collezioni' : esc(n.name)}</h1>
        ${root ? `<nav class="cx-tabs">${TABS.map(([id, l]) => `<a href="${h.tabHref(id)}" class="${h.tab?.[0] === id ? 'on' : ''}">${l}</a>`).join('')}</nav>` : ''}</div>
      ${n.got != null && n.total ? `<div class="cp-big" style="--p:${pct(n.got, n.total)}"><span class="ring"><b>${pct(n.got, n.total)}%</b></span><span><b>${fmt(n.got)}</b> di ${fmt(n.total)}<small>${n.total - n.got ? `ne mancano ${fmt(n.total - n.got)}` : 'completo'}</small></span></div>` : ''}
    </header>`;
  $app.innerHTML = `<div class="cx cp">${head}${mineNote(n)}${body}</div>`;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// What you miss, with where it comes from; then what you have, as a strip of icons.
function hunt(n, h) {
  const { esc, img } = h;
  const miss = n.items.filter(i => i.owned === false), have = n.items.filter(i => i.owned !== false);
  const bySource = Object.entries(miss.reduce((m, it) => { const s = cap((it.source || 'Fonte sconosciuta').replace(/^Fonte:\s*/, '').replace(/\.$/, '')); const l = (m[s] ||= []); const same = l.find(x => x.name === it.name); same ? same.n++ : l.push({ ...it, n: 1 }); return m; }, {}))
    .sort((a, b) => b[1].length - a[1].length);
  return `${miss.length ? `<h2 class="cp-h">Ti mancano ${miss.length}<small>raggruppati per dove si ottengono</small></h2>
      <div class="cp-hunt">${bySource.map(([s, list]) => `<section class="cp-src"><h3>${esc(s)}<small>${list.reduce((a, x) => a + x.n, 0)}</small></h3>
        ${list.map(it => `<a class="cp-item${tierCls(it.tier)}" href="${h.link(it)}">${iconOf(it, img)}<span><b>${esc(it.name)}${it.n > 1 ? ` <i>×${it.n}</i>` : ''}</b><small>${esc(it.type)}</small></span></a>`).join('')}</section>`).join('')}</div>` : ''}
    ${have.length ? `<h2 class="cp-h">${miss.length || n.mine ? 'Già tuoi' : 'Voci'} ${have.length}</h2><div class="cp-have">${have.map(it => `<a href="${h.link(it)}" title="${esc(it.name)}">${iconOf(it, img)}</a>`).join('')}</div>` : ''}
    ${n.records.length ? recRows(n.records, h) : ''}`;
}
