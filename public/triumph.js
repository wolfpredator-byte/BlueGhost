// Triumph page, at #/trionfo/<hash> (record details land here too). Data: api trionfo/<hash>.
// The triumph is a medal ringed by one arc per objective; hovering an objective lights its arc.
// Returns false when the record has no triumph page, so the caller can fall back to the plain detail.
export async function viewTriumph(hash, { $app, api, esc, img, fmt, stale }) {
  const T = await api(`trionfo/${hash}`).catch(() => null);
  if (stale()) return true;
  if (!T) return false;
  render(T, { $app, esc, img, fmt });
  return true;
}

// ---------- the triumph section: landing (#/t/trionfi) and categories (#/n/<hash>) ----------
// Same language as the triumph page: activity art behind, gold medals, glass panels.

// A small medal: the icon in a ring of one arc per part (objectives, or a done/total fill).
export function ring({ parts = 1, done = 0, frac = null, size = 'sm' } = {}) {
  const pt = (deg, r = 46) => { const a = (deg - 90) * Math.PI / 180; return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`; };
  if (frac !== null) {
    const f = Math.max(0, Math.min(1, frac));
    const fill = f >= 1 ? `<circle class="arc done" cx="50" cy="50" r="46"/>` : f > 0 ? `<path class="arc done" d="M ${pt(0)} A 46 46 0 ${f > .5 ? 1 : 0} 1 ${pt(f * 360)}"/>` : '';
    return `<svg class="ring ${size}" viewBox="0 0 100 100" aria-hidden="true"><circle class="arc" cx="50" cy="50" r="46"/>${fill}</svg>`;
  }
  const n = Math.max(1, parts), gap = n > 1 ? 10 : 0;
  const arcs = Array.from({ length: n }, (_, i) => {
    const from = i * 360 / n + gap / 2, to = (i + 1) * 360 / n - gap / 2;
    return n === 1 ? `<circle class="arc${done ? ' done' : ''}" cx="50" cy="50" r="46"/>` : `<path class="arc${i < done ? ' done' : ''}" d="M ${pt(from)} A 46 46 0 ${to - from > 180 ? 1 : 0} 1 ${pt(to)}"/>`;
  }).join('');
  return `<svg class="ring ${size}" viewBox="0 0 100 100" aria-hidden="true">${arcs}</svg>`;
}
const pct = (p) => p && p.total ? p.done / p.total : null;

function sectionCrumbs(n, esc) {
  const rootLink = n.section === 'titoli' ? '#/t/trionfi?tab=titoli' : '#/t/trionfi';
  return `<nav class="tr-crumbs">${n.crumbs.map((c, i) => `${i ? '<i>/</i>' : ''}<a href="${i === 0 ? rootLink : `#/n/${c.hash}`}">${esc(c.name)}</a>`).join('')}</nav>`;
}

// A category as an art tile: its activity art, its medal, name and size.
function tile(c, { esc, img, fmt }, unit = 'sezioni') {
  const f = pct(c.progress);
  return `<a class="tr-tile" href="#/n/${c.hash}">
    <span class="art">${c.art ? `<img src="${img(c.art)}" alt="" loading="lazy">` : ''}</span>
    <span class="medal">${ring({ frac: f ?? 0 })}${c.icon ? `<img src="${img(c.icon)}" alt="" loading="lazy">` : ''}</span>
    <b>${esc(c.name)}</b><small>${f !== null ? `${fmt(c.progress.done)} / ${fmt(c.progress.total)} trionfi` : `${fmt(c.count)} ${c.leaf ? 'trionfi' : unit}`}</small></a>`;
}

// One triumph in a list: its medal ringed by its objectives, linking to its page.
function triumphRow(r, { esc, img, fmt }) {
  return `<a class="tr-row${r.done ? ' done' : ''}" href="#/trionfo/${r.hash}">
    <span class="medal">${ring({ parts: r.objectives || 1, done: r.done ? r.objectives || 1 : 0 })}${r.icon ? `<img src="${img(r.icon)}" alt="" loading="lazy">` : ''}</span>
    <span class="txt"><b>${esc(r.name)}</b>${r.description ? `<small>${esc(r.description)}</small>` : ''}${r.title ? `<em>Titolo: ${esc(r.title)}</em>` : ''}</span>
    ${r.score ? `<span class="pts">${fmt(r.score)}</span>` : ''}</a>`;
}
const rows = (list, ctx) => list.length ? `<div class="tr-rows">${list.map(r => triumphRow(r, ctx)).join('')}</div>` : '<p class="tr-note">Nessun trionfo visibile qui.</p>';

const bgOf = (art, img) => `<div class="tr-bg" aria-hidden="true"><img src="${img(art)}" alt=""></div>`;
// Cross-fade the backdrop to new art.
function swapArt(root, art, img) {
  const box = root.querySelector('.tr-bg'), old = box?.querySelector('img');
  if (!box || !old || old.dataset.art === art) return;
  const next = new Image(); next.alt = ''; next.dataset.art = art; next.src = img(art); next.className = 'in';
  next.onload = () => { box.appendChild(next); requestAnimationFrame(() => { next.classList.remove('in'); old.classList.add('out'); setTimeout(() => old.remove(), 600); }); };
}

export async function viewTriumphHome(params, { $app, api, esc, img, fmt, stale }) {
  const H = await api('trionfi').catch(() => null);
  if (stale()) return;
  if (!H?.trionfi) { $app.innerHTML = '<div class="empty">Trionfi non disponibili.</div>'; return; }
  const ctx = { esc, img, fmt };
  const titles = /^titoli/.test(params.get('tab') || '');
  if (titles) return titlesView(H, params, { $app, api, esc, img, fmt, stale });
  const all = pct(H.trionfi.progress);
  $app.innerHTML = `<article class="tr tr-home">${bgOf(H.art, img)}
    <header class="tr-home-hero">
      <p class="tr-label">Progressi</p>
      <h1 class="tr-title">Trionfi</h1>
      <p class="tr-desc">Le imprese di ogni Guardiano: luoghi, attività e leggende, una medaglia alla volta.</p>
      ${all !== null ? `<p class="tr-meta"><span class="tr-score">${fmt(H.trionfi.progress.done)} / ${fmt(H.trionfi.progress.total)} completati</span></p>` : ''}
      <nav class="tr-tabs"><a class="on" href="#/t/trionfi">Trionfi</a><a href="#/t/trionfi?tab=titoli">Titoli</a></nav>
    </header>
    ${`
      <section class="tr-block"><div class="tr-tiles">${H.trionfi.nodes.map(c => tile(c, ctx)).join('')}</div></section>
      <section class="tr-block"><h2 class="tr-label">Titoli <a href="#/t/trionfi?tab=titoli">Vedi tutti</a></h2>
        <div class="tr-sibrow">${H.titoli.nodes.map(c => `<a href="#/n/${c.hash}">${c.icon ? `<img src="${img(c.icon)}" alt="" loading="lazy">` : ''}<span>${esc(c.name)}</span></a>`).join('')}</div></section>
      ${H.storici?.nodes.length ? `<section class="tr-block"><h2 class="tr-label">Trionfi storici <small>non più ottenibili</small></h2><div class="tr-tiles small">${H.storici.nodes.map(c => tile(c, ctx)).join('')}</div></section>` : ''}`}
  </article>`;
}

// The Titoli tab: one seal featured over its own art, with the title it earns; the rail below
// (active titles, then the legacy ones) swaps it in place, art and all. Its triumphs sit beside it.
const FALLBACK_TITLE_ART = '/img/destiny_content/pgcr/tower.jpg';
// The picked seal lives in the address (?tab=titoli&sel=<hash>), so going back or sharing the link reopens it.
function titlesView(H, params, { $app, api, esc, img, fmt, stale }) {
  const all = [...H.titoli.nodes.map(s => ({ ...s, old: false })), ...(H.titoliStorici?.nodes || []).map(s => ({ ...s, old: true }))];
  const artOf = (s) => s.art || FALLBACK_TITLE_ART;
  const start = Math.max(0, all.findIndex(s => s.hash === params.get('sel')));
  const icon = (s) => s.icon ? `<img src="${img(s.icon)}" alt="" loading="lazy">` : '';
  const count = (s) => s.progress?.total ? `${fmt(s.progress.done)} / ${fmt(s.progress.total)} trionfi` : `${fmt(s.count)} trionfi`;
  $app.innerHTML = `<article class="tr ti-vet">${bgOf(artOf(all[start]), img)}
    <div class="ti-vet-top"><p class="tr-label">Progressi · Titoli</p><nav class="tr-tabs"><a href="#/t/trionfi">Trionfi</a><a class="on" href="#/t/trionfi?tab=titoli">Titoli</a></nav></div>
    <section class="ti-feature" aria-live="polite"></section>
    <div class="ti-rail-h"><h2 class="tr-label">${fmt(H.titoli.nodes.length)} titoli</h2><span class="tr-note">Scegli un sigillo</span></div>
    <div class="ti-rail">${all.map((s, i) => `${s.old && !all[i - 1]?.old ? '<span class="ti-rail-sep">Storici</span>' : ''}<button type="button" data-i="${i}" class="${s.old ? 'old' : ''}${i === start ? ' on' : ''}" title="${esc(s.name)}">${icon(s)}<span>${esc(s.name)}</span></button>`).join('')}</div>
  </article>`;
  $app.querySelector('.tr-bg img').dataset.art = artOf(all[start]);
  const box = $app.querySelector('.ti-feature');
  const show = (s) => {
    box.classList.add('swap');
    setTimeout(() => {
      box.innerHTML = `<div class="ti-disc">${icon(s)}</div>
        <div class="txt"><p class="eyebrow">${esc(s.name)}${s.old ? ' · non più ottenibile' : ''}</p>
          <h1>${esc(s.title || s.name)}</h1>${s.description ? `<p class="tr-desc">${esc(s.description)}</p>` : ''}
          <p class="tr-meta"><span class="tr-score">${count(s)}</span><a class="ti-go" href="#/n/${s.hash}">Pagina del titolo →</a></p></div>
        <aside class="ti-list"><h2 class="tr-label">Trionfi del sigillo</h2><ol><li class="ti-wait">Caricamento…</li></ol></aside>`;
      box.classList.remove('swap');
      fillList(s);
    }, box.innerHTML ? 180 : 0);
    swapArt($app, artOf(s), img);
  };
  // The seal's triumphs, each a small medal ringed by its objectives, linking to its page.
  const lists = new Map();
  let current = null;
  const fillList = async (s) => {
    current = s.hash;
    const n = lists.get(s.hash) || await api(`trionfi/${s.hash}`).catch(() => null);
    if (stale() || current !== s.hash) return;
    const ol = box.querySelector('.ti-list ol');
    if (!ol) return;
    if (!n) { ol.innerHTML = '<li class="ti-wait">Trionfi non disponibili.</li>'; return; }
    lists.set(s.hash, n);
    ol.innerHTML = n.records.map(r => `<li><a class="${r.done ? 'done' : ''}" href="#/trionfo/${r.hash}">
        <span class="medal">${ring({ parts: r.objectives || 1, done: r.done ? r.objectives || 1 : 0 })}${r.icon ? `<img src="${img(r.icon)}" alt="" loading="lazy">` : ''}</span>
        <span class="t"><b>${esc(r.name)}</b>${r.description ? `<small>${esc(r.description)}</small>` : ''}</span>${r.score ? `<em>${fmt(r.score)}</em>` : ''}</a></li>`).join('') || '<li class="ti-wait">Nessun trionfo visibile.</li>';
  };
  show(all[start]);
  centre($app.querySelector('.ti-rail button.on'));
  const rail = $app.querySelector('.ti-rail');
  rail.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    rail.querySelectorAll('.on').forEach(x => x.classList.remove('on')); b.classList.add('on');
    show(all[b.dataset.i]);
    history.replaceState(null, '', `#/t/trionfi?tab=titoli&sel=${all[b.dataset.i].hash}`);
  });
}

// A category or title. Categories of categories show art tiles; the last level shows, as in the game,
// a menu on the left and the chosen group's triumphs on the right, swapped in place with its art.
// Returns false for nodes outside the triumph section.
export async function viewTriumphNode(hash, params, { $app, api, esc, img, fmt, stale }) {
  const n = await api(`trionfi/${hash}`).catch(() => null);
  if (stale()) return true;
  if (!n) return false;
  const ctx = { esc, img, fmt };
  const allLeaf = n.nodes.length > 0 && n.nodes.every(c => c.leaf);
  const grouped = n.nodes.length > 0 && !allLeaf && n.nodes.every(c => c.leaf || (c.children || []).every(g => g.leaf));
  const f = pct(n.progress);
  const hero = `<header class="tr-cat-hero">${sectionCrumbs(n, esc)}
      <div class="tr-cat-id"><span class="medal lg">${ring({ frac: f ?? (n.section === 'titoli' ? 1 : 0), size: 'lg' })}${n.icon ? `<img src="${img(n.icon)}" alt="">` : ''}</span>
        <div><h1 class="tr-title">${esc(n.name)}</h1>${n.title ? `<p class="tr-titlebadge">Titolo: <b>${esc(n.title)}</b></p>` : ''}
        ${n.description ? `<p class="tr-desc">${esc(n.description)}</p>` : ''}
        <p class="tr-meta">${f !== null ? `<span class="tr-score">${fmt(n.progress.done)} / ${fmt(n.progress.total)} completati</span>` : n.progress ? '' : `<span class="tr-note">${n.signedIn ? '' : 'Accedi per vedere i tuoi progressi.'}</span>`}${n.legacy ? '<span class="tr-note">Non più ottenibile</span>' : ''}</p></div></div>
    </header>`;

  if (allLeaf || grouped) {
    const groups = allLeaf ? [{ items: n.nodes }] : n.nodes.map(c => c.leaf ? { items: [c] } : { name: c.name, items: c.children || [] });
    const items = groups.flatMap(g => g.items);
    const sel = items.find(i => i.hash === params.get('sel')) || items[0];
    $app.innerHTML = `<article class="tr tr-cat">${bgOf(sel.art || n.art, img)}${hero}
      <div class="tr-split">
        <nav class="tr-menu">${groups.map(g => `${g.name ? `<h4>${esc(g.name)}</h4>` : ''}${g.items.map(i => `
          <a href="#/n/${hash}?sel=${i.hash}" data-h="${i.hash}" data-art="${esc(i.art || n.art)}"${i.hash === sel.hash ? ' class="on"' : ''}>
            <span class="medal">${ring({ frac: pct(i.progress) ?? 0 })}${i.icon ? `<img src="${img(i.icon)}" alt="" loading="lazy">` : ''}</span>
            <span>${esc(i.name)}</span><small>${pct(i.progress) !== null ? `${i.progress.done}/${i.progress.total}` : fmt(i.count)}</small></a>`).join('')}`).join('')}</nav>
        <section class="tr-pane" id="trPane"><p class="tr-note">Caricamento…</p></section>
      </div></article>`;
    $app.querySelector('.tr-bg img').dataset.art = sel.art || n.art;
    const cache = new Map();
    const show = async (h) => {
      const pane = $app.querySelector('#trPane');
      pane.classList.add('swap');
      const leaf = cache.get(h) || await api(`trionfi/${h}`).catch(() => null);
      if (stale() || !leaf) return;
      cache.set(h, leaf);
      pane.innerHTML = `<header class="tr-pane-h"><h2>${esc(leaf.name)}</h2>${leaf.title ? `<span class="tr-titlebadge">Titolo: <b>${esc(leaf.title)}</b></span>` : ''}</header>
        ${leaf.description ? `<p class="tr-desc">${esc(leaf.description)}</p>` : ''}
        ${leaf.records.length ? rows(leaf.records, ctx) : leaf.nodes.length ? `<div class="tr-tiles">${leaf.nodes.map(c => tile(c, ctx)).join('')}</div>` : rows([], ctx)}`;
      requestAnimationFrame(() => pane.classList.remove('swap'));
    };
    // Picking a group swaps the list and the art in place, without leaving the page.
    $app.querySelectorAll('.tr-menu a').forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      $app.querySelectorAll('.tr-menu a.on').forEach(x => x.classList.remove('on'));
      a.classList.add('on');
      history.replaceState(null, '', a.getAttribute('href'));
      swapArt($app, a.dataset.art, img);
      show(a.dataset.h);
    }));
    await show(sel.hash);
    return true;
  }

  $app.innerHTML = `<article class="tr tr-cat">${bgOf(n.art, img)}${hero}
    ${n.nodes.length ? `<section class="tr-block"><div class="tr-tiles">${n.nodes.map(c => tile(c, ctx)).join('')}</div></section>` : ''}
    ${n.records.length || !n.nodes.length ? `<section class="tr-block">${rows(n.records, ctx)}</section>` : ''}
  </article>`;
  return true;
}

// Centre the current triumph in its strip by scrolling only the strip (scrollIntoView would move the page too).
const centre = (el) => { const row = el?.parentElement; if (row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2; };
const known = (o) => o.progress !== null;

function render(T, { $app, esc, img, fmt }) {
  const crumbs = `<nav class="tr-crumbs">${T.crumbs.map((c, i) => `${i ? '<i>/</i>' : ''}<a href="${i === 0 ? '#/t/trionfi' : `#/n/${c.hash}`}">${esc(c.name)}</a>`).join('')}</nav>`;
  const progress = (o) => known(o) ? `${fmt(Math.min(o.progress, o.target))} / ${fmt(o.target)}` : o.target > 1 ? `${fmt(o.target)}` : '';
  const reward = (r) => `<a class="tr-reward${r.tier === 6 ? ' is-exotic' : ''}" href="#/d/DestinyInventoryItemDefinition/${r.id}"><img src="${img(r.icon)}" alt="">
    <span><b>${esc(r.name)}${r.quantity > 1 ? ` × ${fmt(r.quantity)}` : ''}</b><small>${esc(r.type || 'Ricompensa')}</small></span></a>`;
  const note = T.signedIn ? '' : `<p class="tr-note">Accedi per vedere i tuoi progressi su questo trionfo.</p>`;
  const where = T.activity ? `<a href="#/d/DestinyActivityDefinition/${T.activity.hash}">${esc(T.activity.name)}</a>` : '';
  const sibs = T.siblings.filter(s => s.name);

  const n = Math.max(1, T.objectives.length), gap = n > 1 ? 6 : 0;
  const pt = (deg, r = 92) => { const a = (deg - 90) * Math.PI / 180; return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`; };
  const arcs = T.objectives.map((o, i) => {
    const from = i * 360 / n + gap / 2, to = (i + 1) * 360 / n - gap / 2, large = to - from > 180 ? 1 : 0;
    const d = n === 1 ? `M ${pt(0)} A 92 92 0 1 1 ${pt(359.9)}` : `M ${pt(from)} A 92 92 0 ${large} 1 ${pt(to)}`;
    return `<path class="arc${o.complete ? ' done' : ''}" data-i="${i}" d="${d}"/>`;
  }).join('');
  const done = T.objectives.filter(o => o.complete).length;
  const r = T.rewards.find(x => x.screenshot) || T.rewards[0];

  $app.innerHTML = `<article class="tr tr-sig"><div class="tr-bg" aria-hidden="true"><img src="${img(T.art)}" alt=""></div>
    <div class="tr-sig-top">${crumbs}</div>
    <header class="tr-sig-hero">
      <div class="tr-medal">
        <svg viewBox="0 0 200 200" aria-hidden="true"><defs><radialGradient id="trHalo"><stop offset="55%" stop-color="#e8c46a" stop-opacity=".18"/><stop offset="100%" stop-color="#e8c46a" stop-opacity="0"/></radialGradient></defs>
          <circle class="halo" cx="100" cy="100" r="100"/>${arcs}</svg>
        <div class="core">${T.icon ? `<img src="${img(T.icon)}" alt="">` : ''}</div>
        <span class="count">${T.complete === null ? `${n} ${n === 1 ? 'OBIETTIVO' : 'OBIETTIVI'}` : `${done} / ${n}`}</span>
      </div>
      <h1 class="tr-title">${esc(T.name)}</h1>
      <p class="tr-desc">${esc(T.description)}</p>
      <p class="tr-meta">${T.score ? `<span class="tr-score">${fmt(T.score)} punti</span>` : ''}${where ? `<span class="tr-note">${where}</span>` : ''}</p>
    </header>
    <div class="tr-sig-body">
      <div><h2 class="tr-label">Obiettivi</h2><ol class="tr-objs">${T.objectives.map((o, i) => `<li data-i="${i}" class="${o.complete ? 'done' : ''}"><span>${esc(o.text)}</span><em>${progress(o)}</em></li>`).join('')}</ol>${note}</div>
      ${r ? `<aside class="tr-pedestal"><h2 class="tr-label">Ricompensa</h2>${r.screenshot ? `<img class="shot" src="${img(r.screenshot)}" alt="">` : ''}${T.rewards.map(reward).join('')}${r.flavor ? `<q>${esc(r.flavor)}</q>` : ''}${T.title ? `<p class="tr-note" style="margin-top:14px">Titolo: <b style="color:var(--gold)">${esc(T.title)}</b></p>` : ''}</aside>` : ''}
    </div>
    ${sibs.length > 1 ? `<section class="tr-sibs"><h2 class="tr-label">Altri trionfi in ${esc(T.category?.name || 'questa categoria')}</h2>
      <div class="tr-sibrow">${sibs.map(s => `<a href="#/trionfo/${s.hash}"${s.hash === T.hash ? ' class="here"' : ''}>${s.icon ? `<img src="${img(s.icon)}" alt="" loading="lazy">` : ''}<span>${esc(s.name)}</span></a>`).join('')}</div></section>` : ''}
  </article>`;

  // Showpiece: an objective and its arc light up together.
  const arcsEl = [...$app.querySelectorAll('.tr-medal .arc')], rows = [...$app.querySelectorAll('.tr-objs li')];
  const light = (i) => { arcsEl.forEach(a => a.classList.toggle('on', a.dataset.i === i)); rows.forEach(r => r.classList.toggle('on', r.dataset.i === i)); };
  [...rows, ...arcsEl].forEach(el => { el.addEventListener('mouseenter', () => light(el.dataset.i)); el.addEventListener('mouseleave', () => light(null)); });
  // The arcs draw themselves in on arrival.
  arcsEl.forEach((a, i) => { const L = a.getTotalLength(); a.style.strokeDasharray = L; a.style.strokeDashoffset = L; a.style.transition = `stroke-dashoffset .9s ${.15 + i * .12}s cubic-bezier(.2,.8,.2,1), stroke .25s, stroke-width .25s`; });
  requestAnimationFrame(() => requestAnimationFrame(() => arcsEl.forEach(a => { a.style.strokeDashoffset = 0; })));
  centre($app.querySelector('.tr-sibrow .here'));
}
