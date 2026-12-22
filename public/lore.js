// Lore (#/lore/...): the whole archive laid out like the Ishtar Collective. Books, every entry
// (book chapters and item lore), releases, categories of people, factions and places, and the
// history of the world. Data comes from the server (lorearchivio, lorevoce, lorecategorie, lorestoria).
const PER_PAGE = 60;
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

export function createLibrary({ $app, api, esc, img, fmt }) {
  let archive = null, cats = null;
  const A = () => archive || (archive = api('lorearchivio').then(a => {
    const where = new Map();
    for (const b of a.books) b.chapters.forEach((c, i) => c.lore && where.set(c.lore, { book: b, n: i + 1 }));
    const byRelease = new Map();
    const add = (n, kind, x) => { if (!n) return; const r = byRelease.get(n) || byRelease.set(n, { books: [], entries: [], chapters: 0 }).get(n); r[kind].push(x); };
    for (const b of a.books) { add(b.season, 'books', b); if (byRelease.get(b.season)) byRelease.get(b.season).chapters += b.count; }
    for (const e of a.entries) add(e.season, 'entries', e);
    const rel = new Map(a.releases.map(r => [r.n, r]));
    return { ...a, where, byRelease, rel, book: new Map(a.books.map(b => [b.hash, b])) };
  }).catch(e => { archive = null; throw e; }));
  const C = () => cats || (cats = api('lorecategorie').catch(e => { cats = null; throw e; }));
  const docs = (r) => r ? r.chapters + r.entries.length : 0;

  // ---------- shared pieces ----------
  const TABS = [['', 'Home'], ['libri', 'Libri'], ['voci', 'Voci'], ['uscite', 'Uscite'], ['categorie', 'Categorie'], ['storia', 'Storia']];
  const nav = (on, q = '') => `<div class="lr-nav"><div class="lr-wrap">
    <a class="lr-brand" href="#/lore">Archivio della Lore</a>
    <nav>${TABS.map(([id, name]) => `<a href="#/lore${id ? '/' + id : ''}"${id === on ? ' class="on"' : ''}>${name}</a>`).join('')}</nav>
    <form class="lr-find" role="search"><input name="q" type="search" placeholder="Cerca nella lore" value="${esc(q)}" aria-label="Cerca nella lore"></form></div></div>`;
  const page = (on, body, q) => {
    $app.innerHTML = `<div class="lr">${nav(on, q)}${body}</div>`;
    $app.querySelector('.lr-find').onsubmit = (e) => { e.preventDefault(); const v = e.target.q.value.trim(); location.hash = `#/lore/voci${v ? `?q=${encodeURIComponent(v)}` : ''}`; };
  };
  const relName = (r) => r ? esc(r.name) : 'Uscita sconosciuta';
  const paragraphs = (t) => esc(t).split(/\n\s*\n/).map(p => `<p>${p.trim().replace(/\n/g, '<br>')}</p>`).join('');
  const bookDoc = (b) => `<a class="lr-doc" href="#/lore/libro/${b.hash}">${b.cover ? `<img class="cv" src="${img(b.cover)}" alt="" loading="lazy">` : '<i></i>'}
    <span><b>${esc(b.name)}</b><small>Libro · ${b.count} voci</small></span></a>`;
  const entryDoc = (e) => `<a class="lr-doc${e.tier === 6 ? ' is-exotic' : ''}" href="#/lore/voce/${e.lore}">${e.icon ? `<img src="${img(e.icon)}" alt="" loading="lazy">` : '<i></i>'}
    <span><b>${esc(clean(e.name))}</b><small>${esc(e.type || 'Voce')}${e.item && clean(e.item) !== clean(e.name) ? ` · ${esc(e.item)}` : ''}</small></span></a>`;
  const chapterDoc = (c) => `<a class="lr-doc" href="#/lore/voce/${c.lore}">${c.cover ? `<img class="cv" src="${img(c.cover)}" alt="" loading="lazy">` : '<i></i>'}
    <span><b>${esc(clean(c.name || c.chapter))}</b><small>${esc(clean(c.where || c.bookName))} · ${c.n}</small></span></a>`;
  const relLink = (r) => `#/lore/uscita/${r.n}`;
  const pager = (total, at, href) => {
    const pages = Math.ceil(total / PER_PAGE);
    if (pages < 2) return '';
    const show = [...new Set([1, at - 2, at - 1, at, at + 1, at + 2, pages])].filter(p => p >= 1 && p <= pages).sort((x, y) => x - y);
    return `<nav class="lr-pages">${show.map(p => `<a href="${href(p)}"${p === at ? ' class="on"' : ''}>${p}</a>`).join('')}</nav>`;
  };
  // In-page jumps without touching the hash router.
  const jumps = () => $app.querySelectorAll('[data-jump]').forEach(a => a.onclick = (e) => { e.preventDefault(); document.getElementById(a.dataset.jump)?.scrollIntoView({ behavior: 'smooth' }); });

  // ---------- Home: featured books, then what each release added ----------
  async function home(stale) {
    const [a, cl] = await Promise.all([A(), C().catch(() => [])]);
    if (stale()) return;
    const feat = [...a.books].filter(b => b.cover).sort((x, y) => (y.season || 0) - (x.season || 0) || y.words - x.words).slice(0, 6);
    const latest = a.releases.filter(r => a.byRelease.get(r.n)).slice(0, 4);
    page('', `<section class="lr-hero">${feat.map((b, i) => `<div class="lr-slide${i ? '' : ' on'}">
        <img class="bg" src="${img(b.cover)}" alt=""><img class="art" src="${img(b.cover)}" alt="">
        <div class="lr-wrap"><small>Libro · ${relName(a.rel.get(b.season))}</small><h2>${esc(b.name)}</h2>
          <p>${b.count} voci, ${fmt(b.words)} parole. ${esc(b.shelf)}.</p><a class="lr-btn" href="#/lore/libro/${b.hash}">Leggi il libro</a></div></div>`).join('')}
        <div class="lr-dots"><div class="lr-wrap">${feat.map((b, i) => `<button type="button" data-i="${i}"${i ? '' : ' class="on"'} aria-label="${esc(b.name)}"></button>`).join('')}</div></div></section>
      <div class="lr-wrap"><div class="lr-head"><p class="lr-kicker">Destiny 2 · in italiano</p><h1>Archivio della Lore</h1>
        <p>Tutta la lore del gioco in un posto solo: ${fmt(a.books.length)} libri con ${fmt(a.books.reduce((s, b) => s + b.count, 0))} voci e ${fmt(a.entries.length)} testi di armi, armature, navi e Spettri, ordinati per uscita e per categoria.</p></div>
      <div class="lr-cols"><aside class="lr-side">
        <div><h4>Esplora</h4><ul>
          <li><a href="#/lore/libri"><span>Libri</span><small>${a.books.length}</small></a></li>
          ${a.kinds.filter(k => k.id !== 'libri').map(k => `<li><a href="#/lore/voci?tipo=${k.id}"><span>${esc(k.name)}</span><small>${fmt(k.count)}</small></a></li>`).join('')}
          <li><a href="#/lore/storia"><span>La storia di Destiny</span></a></li></ul></div>
        ${cl.length ? `<div><h4>Categorie</h4><ul>${[...cl].sort((x, y) => y.count - x.count).slice(0, 8).map(c => `<li><a href="#/lore/categoria/${c.id}"><span>${esc(c.name)}</span><small>${c.count}</small></a></li>`).join('')}</ul><a class="lr-more" href="#/lore/categorie">Tutte le categorie</a></div>` : ''}
      </aside><div><h3 class="lr-label">Aggiornamenti</h3>
        ${latest.map(r => { const x = a.byRelease.get(r.n); const list = [...x.books.map(bookDoc), ...x.entries.slice().sort((p, q) => q.tier - p.tier).map(entryDoc)];
          return `<section class="lr-upd"><header>${r.icon ? `<img src="${img(r.icon)}" alt="">` : ''}<div><h3>${esc(r.name)}</h3><small>${esc(r.era)}${r.start ? ` · ${new Date(r.start).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}` : ''} · ${docs(x)} documenti</small></div>
            <a class="lr-more" href="${relLink(r)}">Vedi tutto</a></header><div class="lr-list">${list.slice(0, 9).join('')}</div></section>`; }).join('')}
        <a class="lr-more" href="#/lore/uscite" style="margin-top:22px">Tutte le uscite</a></div></div></div>`);
    const slides = [...$app.querySelectorAll('.lr-slide')], dots = [...$app.querySelectorAll('.lr-dots button')];
    let at = 0;
    const show = (i) => { at = (i + slides.length) % slides.length; slides.forEach((s, j) => s.classList.toggle('on', j === at)); dots.forEach((d, j) => d.classList.toggle('on', j === at)); };
    dots.forEach(d => d.onclick = () => { show(+d.dataset.i); clearInterval(timer); });
    const timer = setInterval(() => { if (stale() || !slides[0].isConnected) return clearInterval(timer); show(at + 1); }, 6500);
  }

  // ---------- Books by release ----------
  async function books(stale) {
    const a = await A();
    if (stale()) return;
    const rels = a.releases.filter(r => a.byRelease.get(r.n)?.books.length);
    const undated = a.books.filter(b => !a.rel.get(b.season));
    page('libri', `<div class="lr-wrap"><div class="lr-head"><h1>Libri di lore</h1>
      <p>I libri del gioco, raccolti nei Trionfi sotto Leggende. Ogni libro esce con una stagione o un’espansione e racconta una storia in più voci.</p></div>
      <div class="lr-cols"><aside class="lr-side"><div><h4>Libri per uscita</h4>
        <ul>${rels.map(r => `<li><a href="#" data-jump="rel-${r.n}">${r.icon ? `<img src="${img(r.icon)}" alt="">` : ''}<span>${esc(r.name)}</span><small>${a.byRelease.get(r.n).books.length}</small></a></li>`).join('')}</ul></div></aside>
      <div>${[...rels.map(r => [r, a.byRelease.get(r.n).books]), ...(undated.length ? [[null, undated]] : [])].map(([r, list]) => `<section class="lr-rel" id="rel-${r ? r.n : 'x'}">
        <header class="lr-rel-h">${r?.icon ? `<img src="${img(r.icon)}" alt="">` : ''}<div><h2>${relName(r)}</h2><small>${r ? esc(r.era) + ' · ' : ''}${list.length} ${list.length === 1 ? 'libro' : 'libri'}</small></div></header>
        <div class="lr-books">${list.map(b => `<a class="lr-book" href="#/lore/libro/${b.hash}"><img src="${img(b.cover || b.icon)}" alt="" loading="lazy"><b>${esc(b.name)}</b><small>${b.count} voci <em>Leggi</em></small></a>`).join('')}</div></section>`).join('')}</div></div></div>`);
    jumps();
  }

  // ---------- One book ----------
  async function book(hash, stale) {
    const [a, full] = await Promise.all([A(), api(`lore/${hash}`).catch(() => null)]);
    if (stale()) return;
    const b = a.book.get(String(hash));
    if (!b) { page('libri', '<div class="lr-wrap"><p class="lr-empty">Libro non trovato.</p></div>'); return; }
    const r = a.rel.get(b.season);
    const named = new Map();
    for (const c of full?.chapters || []) for (const it of c.items || []) named.set(it.id, it);
    const desc = clean(full?.description) || `${b.count} voci dallo scaffale ${b.shelf}.`;
    page('libri', `<section class="lr-banner"><img class="bg" src="${img(b.cover || b.icon)}" alt=""><img class="art" src="${img(b.cover || b.icon)}" alt="">
        <div class="lr-wrap"><small>Libro · ${esc(b.shelf)}</small><h1>${esc(b.name)}</h1></div></section>
      <div class="lr-band"><div class="lr-wrap"><dl><dt>Voci</dt><dd>${b.count}</dd><dt>Parole</dt><dd>${fmt(b.words)}</dd><dt>Lettura</dt><dd>${Math.max(1, Math.round(b.words / 220))} min</dd></dl><p>${esc(desc)}</p></div></div>
      <div class="lr-wrap" style="padding-top:44px"><div class="lr-cols"><aside class="lr-side">
        <div><h4>Uscita</h4><ul><li><a href="${r ? relLink(r) : '#/lore/uscite'}">${r?.icon ? `<img src="${img(r.icon)}" alt="">` : ''}<span>${relName(r)}</span></a></li></ul></div>
        <div><h4>Scaffale</h4><ul><li><a href="#/lore/libri"><span>${esc(b.shelf)}</span></a></li></ul></div>
        ${named.size ? `<div><h4>Riferimenti</h4><ul>${[...named.values()].slice(0, 12).map(it => `<li><a href="#/d/DestinyInventoryItemDefinition/${it.id}">${it.icon ? `<img src="${img(it.icon)}" alt="">` : ''}<span>${esc(it.name)}</span></a></li>`).join('')}</ul></div>` : ''}
      </aside><div><h3 class="lr-label">Voci di lore <small>${b.count}</small></h3>
        <div class="lr-tiles" style="--art:url('${img(b.cover || b.icon)}')">${b.chapters.map((c, i) => `<a class="lr-tile" href="#/lore/voce/${c.lore}"><em>${i + 1}</em><span><b>${esc(c.name)}</b><small>${fmt(c.words)} parole</small></span></a>`).join('')}</div>
      </div></div></div>`);
  }

  // ---------- One entry ----------
  async function entry(lore, stale) {
    const e = await api(`lorevoce/${lore}`).catch(() => null);
    if (stale()) return;
    if (!e) { page('voci', '<div class="lr-wrap"><p class="lr-empty">Voce non trovata.</p></div>'); return; }
    const isCh = e.kind === 'capitolo', r = e.release;
    const name = clean(e.name) || clean(e.item?.name);
    const up = isCh ? { href: `#/lore/libro/${e.book.hash}`, label: `Libro: ${esc(e.book.name)}` } : { href: `#/lore/voci?tipo=${e.kind}`, label: esc(e.kindName || 'Voci') };
    const step = (x, dir) => x ? `<a class="${dir === 'next' ? 'nx' : 'pv'}" href="#/lore/voce/${x.lore}">${dir === 'next' ? `<span>${x.n ? x.n + '. ' : ''}${esc(clean(x.name))}</span><i class="ar">→</i>` : `<i class="ar">←</i><span>${x.n ? x.n + '. ' : ''}${esc(clean(x.name))}</span>`}</a>` : '<span></span>';
    page(isCh ? 'libri' : 'voci', `<div class="lr-wrap"><article class="lr-entry">
      <header class="lr-head"><p class="lr-kicker">${isCh ? `${esc(e.book.name)} · voce ${e.n} di ${e.total}` : esc(e.item?.type || e.kindName || 'Voce')}</p><h1>${esc(name)}</h1></header>
      <aside class="lr-side">
        ${isCh ? `<div><h4>Libro</h4><a class="lr-src" href="#/lore/libro/${e.book.hash}"><img class="cv" src="${img(e.book.cover || e.book.icon)}" alt=""><span><b>${esc(e.book.name)}</b><small>${esc(e.book.shelf)}</small></span></a></div>`
          : `<div><h4>Oggetto</h4><a class="lr-src" href="#/d/DestinyInventoryItemDefinition/${e.item.id}"><img src="${img(e.item.icon)}" alt=""><span><b>${esc(e.item.item)}</b><small>${esc(e.item.type || '')}</small></span></a></div>`}
        ${e.categories?.length ? `<div><h4>Categorie</h4><div class="lr-chips">${e.categories.map(c => `<a class="lr-chip" href="#/lore/categoria/${c.id}">${esc(c.name)}</a>`).join('')}</div></div>` : ''}
        <div><h4>Aggiunta in</h4><ul><li><a href="${r ? relLink(r) : '#/lore/uscite'}">${r?.icon ? `<img src="${img(r.icon)}" alt="">` : ''}<span>${relName(r)}</span></a></li></ul></div>
        ${e.items?.length ? `<div><h4>Nominati</h4><ul>${e.items.map(it => `<li><a href="#/d/DestinyInventoryItemDefinition/${it.id}">${it.icon ? `<img src="${img(it.icon)}" alt="">` : ''}<span>${esc(it.name)}</span></a></li>`).join('')}</ul></div>` : ''}
      </aside>
      <div class="lr-text">${!isCh && e.item?.screenshot ? `<img class="lr-shot" src="${img(e.item.screenshot)}" alt="" loading="lazy">` : ''}
        ${e.subtitle ? `<p class="sub">${esc(e.subtitle)}</p>` : ''}${paragraphs(e.text)}</div>
    </article></div>
    <div class="lr-bar"><div class="lr-wrap">${step(e.prev, 'prev')}<a class="up" href="${up.href}">${up.label} <i>↑</i></a>${step(e.next, 'next')}</div></div>`);
  }

  // ---------- Every entry: filter by kind, sort, search, pages ----------
  async function voci(params, stale) {
    const a = await A();
    if (stale()) return;
    const tipo = params.get('tipo') || '', ord = params.get('ordine') || 'uscita', q = clean(params.get('q')).toLowerCase(), at = Math.max(1, +params.get('p') || 1);
    const chapters = a.books.flatMap(b => b.chapters.map((c, i) => ({ ...c, kind: 'libri', type: 'Voce di libro', where: b.name, cover: b.cover, n: i + 1, season: b.season })));
    let list = tipo === 'libri' ? chapters : tipo ? a.entries.filter(e => e.kind === tipo) : [...chapters, ...a.entries];
    if (q) list = list.filter(e => clean(e.name).toLowerCase().includes(q) || clean(e.item).toLowerCase().includes(q) || clean(e.where).toLowerCase().includes(q));
    const sorts = { uscita: (x, y) => (y.season || 0) - (x.season || 0) || clean(x.name).localeCompare(clean(y.name), 'it'), az: (x, y) => clean(x.name).localeCompare(clean(y.name), 'it'), lunghezza: (x, y) => y.words - x.words };
    list = list.slice().sort(sorts[ord] || sorts.uscita);
    const href = (o) => { const p = new URLSearchParams({ ...(tipo && { tipo }), ...(ord !== 'uscita' && { ordine: ord }), ...(q && { q }), ...o }); for (const [k, v] of [...p]) if (!v || v === '1' && k === 'p') p.delete(k); return `#/lore/voci${p.size ? '?' + p : ''}`; };
    const kinds = [{ id: '', name: 'Tutte', count: chapters.length + a.entries.length }, { id: 'libri', name: 'Voci di libri', count: chapters.length }, ...a.kinds.filter(k => k.id !== 'libri')];
    const shown = list.slice((at - 1) * PER_PAGE, at * PER_PAGE);
    page('voci', `<div class="lr-wrap"><div class="lr-head"><h1>${q ? `Cerca: “${esc(params.get('q'))}”` : 'Voci di lore'}</h1>
      <p>${q ? `${fmt(list.length)} voci trovate.` : 'Ogni testo di lore del gioco: le voci dei libri e la lore stampata su armi, armature, navi, Spettri e il resto.'}</p></div>
      <div class="lr-tools">${kinds.map(k => `<a href="${href({ tipo: k.id, p: '' })}"${k.id === tipo ? ' class="on"' : ''}>${esc(k.name)} ${fmt(k.count)}</a>`).join('')}</div>
      <div class="lr-tools">${[['uscita', 'Per uscita'], ['az', 'A–Z'], ['lunghezza', 'Più lunghe']].map(([id, n]) => `<a href="${href({ ordine: id === 'uscita' ? '' : id, p: '' })}"${id === ord ? ' class="on"' : ''}>${n}</a>`).join('')}<span>${fmt(list.length)} voci</span></div>
      ${shown.length ? `<div class="lr-grid">${shown.map(e => e.kind === 'libri' ? chapterDoc(e) : entryDoc(e)).join('')}</div>` : '<p class="lr-empty">Nessuna voce.</p>'}
      ${pager(list.length, at, (p) => href({ p: String(p) }))}</div>`, params.get('q') || '');
  }

  // ---------- Releases ----------
  async function uscite(stale) {
    const a = await A();
    if (stale()) return;
    const rels = a.releases.filter(r => a.byRelease.get(r.n));
    page('uscite', `<div class="lr-wrap"><div class="lr-head"><h1>Uscite</h1><p>Ogni stagione ed espansione, dalla più recente, con la lore che ha portato nel gioco.</p></div>
      <div class="lr-rels">${rels.map(r => `<a class="lr-reltile" href="${relLink(r)}"${r.art ? ` style="--art:url('${img(r.art)}')"` : ''}>${r.icon ? `<img src="${img(r.icon)}" alt="">` : '<i></i>'}
        <span><b>${esc(r.name)}</b><small>${esc(r.era)} · ${docs(a.byRelease.get(r.n))} documenti</small></span><em>${r.n}</em></a>`).join('')}</div></div>`);
  }
  async function uscita(n, params, stale) {
    const a = await A();
    if (stale()) return;
    const r = a.rel.get(+n), x = a.byRelease.get(+n);
    if (!r || !x) { page('uscite', '<div class="lr-wrap"><p class="lr-empty">Uscita senza lore.</p></div>'); return; }
    const at = Math.max(1, +params.get('p') || 1);
    const entries = x.entries.slice().sort((p, q) => q.tier - p.tier || clean(p.name).localeCompare(clean(q.name), 'it'));
    const byKind = a.kinds.filter(k => k.id !== 'libri').map(k => [k, entries.filter(e => e.kind === k.id).length]).filter(([, c]) => c);
    page('uscite', `<section class="lr-relhead"${r.art ? ` style="--art:url('${img(r.art)}')"` : ''}><div class="lr-wrap"><div class="lr-head">${r.icon ? `<img src="${img(r.icon)}" alt="">` : '<i></i>'}
        <div><p class="lr-kicker">${esc(r.era)} · uscita ${r.n}${r.start ? ` · ${new Date(r.start).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</p><h1>${esc(r.name)}</h1>
        <div class="lr-counts"><span><b>${x.books.length}</b>libri</span><span><b>${x.chapters}</b>voci di libri</span>${byKind.map(([k, c]) => `<span><b>${c}</b>${esc(k.name.toLowerCase())}</span>`).join('')}</div></div></div></div></section>
      <div class="lr-wrap">${x.books.length && at === 1 ? `<h3 class="lr-label">Libri</h3><div class="lr-books" style="margin-bottom:56px">${x.books.map(b => `<a class="lr-book" href="#/lore/libro/${b.hash}"><img src="${img(b.cover || b.icon)}" alt="" loading="lazy"><b>${esc(b.name)}</b><small>${b.count} voci <em>Leggi</em></small></a>`).join('')}</div>` : ''}
        ${entries.length ? `<h3 class="lr-label">Lore degli oggetti <small>${entries.length}</small></h3><div class="lr-grid">${entries.slice((at - 1) * PER_PAGE, at * PER_PAGE).map(entryDoc).join('')}</div>${pager(entries.length, at, (p) => `#/lore/uscita/${r.n}${p > 1 ? `?p=${p}` : ''}`)}` : ''}</div>`);
  }

  // ---------- Categories ----------
  async function categorie(stale) {
    const cl = await C();
    if (stale()) return;
    const groups = [...new Set(cl.map(c => c.group))];
    page('categorie', `<div class="lr-wrap"><div class="lr-head"><h1>Categorie</h1><p>Personaggi, fazioni e luoghi. Ogni categoria raccoglie tutte le voci che li nominano.</p></div>
      <div class="lr-cats">${groups.map(g => { const list = cl.filter(c => c.group === g).sort((x, y) => x.name.localeCompare(y.name, 'it'));
        return `<section><h3 class="lr-label">${esc(g)} <small>${list.length}</small></h3><ul>${list.map(c => `<li><a href="#/lore/categoria/${c.id}"><span>${esc(c.name)}</span><small>${c.count}</small></a></li>`).join('')}</ul></section>`; }).join('')}</div></div>`);
  }
  async function categoria(id, params, stale) {
    const c = await api(`lorecategoria/${id}`).catch(() => null);
    if (stale()) return;
    if (!c) { page('categorie', '<div class="lr-wrap"><p class="lr-empty">Categoria non trovata.</p></div>'); return; }
    const chapters = c.entries.filter(e => e.type === 'Capitolo'), rest = c.entries.filter(e => e.type !== 'Capitolo');
    const byBook = new Map();
    for (const ch of chapters) (byBook.get(ch.where) || byBook.set(ch.where, []).get(ch.where)).push(ch);
    const types = new Map();
    for (const e of rest) (types.get(e.type) || types.set(e.type, []).get(e.type)).push(e);
    const typeList = [...types].sort((x, y) => y[1].length - x[1].length);
    page('categorie', `<div class="lr-wrap"><div class="lr-head"><p class="lr-kicker">Categoria · ${esc(c.group)}</p><h1>${esc(c.name)}</h1><p>${esc(c.d)}</p></div>
      <div class="lr-cols"><aside class="lr-side"><div><h4>In questa categoria</h4><ul>
        ${byBook.size ? `<li><a href="#" data-jump="cat-libri"><span>Voci di libri</span><small>${chapters.length}</small></a></li>` : ''}
        ${typeList.map(([t, l], i) => `<li><a href="#" data-jump="cat-${i}"><span>${esc(t)}</span><small>${l.length}</small></a></li>`).join('')}</ul></div>
        <div><a class="lr-more" href="#/lore/categorie">Tutte le categorie</a></div></aside>
      <div>${byBook.size ? `<section class="lr-rel" id="cat-libri"><h3 class="lr-label">Voci di libri <small>${chapters.length}</small></h3>
          <div class="lr-grid">${chapters.sort((x, y) => (y.season || 0) - (x.season || 0)).map(chapterDoc).join('')}</div></section>` : ''}
        ${typeList.map(([t, l], i) => `<section class="lr-rel" id="cat-${i}"><h3 class="lr-label">${esc(t)} <small>${l.length}</small></h3><div class="lr-grid">${l.map(entryDoc).join('')}</div></section>`).join('')}</div></div></div>`);
    jumps();
  }

  // ---------- The history of the world ----------
  async function storia(stale) {
    const T = await api('lorestoria');
    if (stale()) return;
    const n = T.eras.reduce((s, e) => s + e.events.length, 0);
    const words = T.eras.reduce((s, e) => s + e.events.reduce((a, ev) => a + ev.d.split(/\s+/).length, 0), 0);
    page('storia', `<div class="lr-wrap"><div class="lr-head"><p class="lr-kicker">Cronologia</p><h1>La storia di Destiny</h1>
      <p>Tutta la storia del mondo di Destiny, dal Giardiniere e il Vagliatore fino a oggi: ${T.eras.length} ere, ${n} capitoli, circa ${Math.max(1, Math.round(words / 220))} minuti di lettura. Ogni capitolo porta alle voci di lore che lo raccontano dall’interno.</p></div>
      <div class="lr-cols"><aside class="lr-side lr-toc"><div><h4>Indice</h4><ol>${T.eras.map(e => `<li data-era="${e.id}" style="--acc:${e.acc}"><a href="#" data-jump="era-${e.id}">${esc(e.name)}</a>
          <ul>${e.events.map((ev, i) => `<li><a href="#" data-jump="ev-${e.id}-${i}">${esc(ev.t)}</a></li>`).join('')}</ul></li>`).join('')}</ol></div></aside>
      <div class="lr-story">${T.eras.map((e, k) => `<section class="lr-era" id="era-${e.id}" style="--acc:${e.acc}"><header class="lr-eraband">${e.art ? `<img src="${img(e.art)}" alt="" loading="${k < 2 ? 'eager' : 'lazy'}">` : ''}
          <em>${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII'][k] || k + 1}</em><h2><small>${esc(e.when)}</small>${esc(e.name)}</h2></header><p class="lr-intro">${esc(e.intro)}</p>
        ${e.events.map((ev, i) => `<article class="lr-ev" id="ev-${e.id}-${i}"><h3>${esc(ev.t)}</h3>${paragraphs(ev.d)}
          ${ev.chapters.length || ev.items.length ? `<div class="lr-read"><h4>Leggi nella lore</h4><div class="lr-list">${ev.chapters.map(c => chapterDoc({ ...c, name: c.chapter })).join('')}${ev.items.map(entryDoc).join('')}</div></div>` : ''}</article>`).join('')}</section>`).join('')}
        <p class="lr-end">La storia continua.</p></div></div></div>`);
    jumps();
    // The index follows the reading: the era on screen opens and lights up.
    const toc = [...$app.querySelectorAll('.lr-toc li[data-era]')];
    const spy = new IntersectionObserver((list) => {
      for (const x of list) if (x.isIntersecting) x.target.classList.add('seen'), toc.forEach(li => li.classList.toggle('on', li.dataset.era === x.target.id.slice(4)));
    }, { rootMargin: '-140px 0px -60% 0px' });
    $app.querySelectorAll('.lr-era').forEach(s => spy.observe(s));
  }

  // ---------- Integration with the rest of the site ----------
  const owns = async (hash) => {
    const a = await A().catch(() => null);
    return !!a && (a.book.has(String(hash)) || a.nodes.some(x => x.hash === String(hash)));
  };
  async function fromRecord(recordHash) {
    const a = await A().catch(() => null);
    const c = a?.books.flatMap(b => b.chapters).find(c => c.record === String(recordHash));
    if (!c?.lore) return false;
    location.replace(`#/lore/voce/${c.lore}`);
    return true;
  }
  async function fromLore(loreHash) {
    const a = await A().catch(() => null);
    if (!a || !(a.where.has(String(loreHash)) || a.entries.some(e => e.lore === String(loreHash)))) return false;
    location.replace(`#/lore/voce/${loreHash}`);
    return true;
  }

  // On an item page: the book entries that name this item.
  async function mountCited(id, stale) {
    const [list, a] = await Promise.all([api(`lorefor/${id}`).catch(() => []), A().catch(() => null)]);
    if (stale() || !list.length) return;
    const mark = (s) => { const t = esc(s.snippet), n = esc(s.name); const at = t.indexOf(n); return at < 0 ? t : `${t.slice(0, at)}<mark>${n}</mark>${t.slice(at + n.length)}`; };
    const nBooks = new Set(list.map(c => c.book)).size;
    const body = `<div class="lr-cited">${list.map(c => { const b = a?.book.get(String(c.book)); return `<a class="lr-cite" href="${c.lore ? `#/lore/voce/${c.lore}` : `#/lore/libro/${c.book}`}">
      ${b?.cover ? `<img src="${img(b.cover)}" alt="" loading="lazy">` : '<i></i>'}
      <span><b>${esc(clean(c.chapter))}</b><small>${esc(clean(c.bookName))} · voce ${c.n}</small><q>${mark(c)}</q></span></a>`; }).join('')}</div>`;
    const say = `Nominato in ${list.length === 1 ? 'una voce' : `${list.length} voci`}${nBooks > 1 ? ` di ${nBooks} libri` : ''} dell’archivio della lore.`;
    const where = $app.querySelector('#usedBy'), row = where?.closest('.ap-row');
    const html = row
      ? `<section class="ap-row"><div class="ap-say"><h2>Nella lore</h2><p>${say}</p></div><div class="ap-body">${body}</div></section>`
      : `<section class="panel"><h3>Nella lore</h3><p class="muted">${say}</p>${body}</section>`;
    (row || where)?.insertAdjacentHTML('beforebegin', html);
  }

  return {
    owns, fromRecord, fromLore, mountCited,
    async view(p1, p2, params, stale) {
      if (!p1) return home(stale);
      if (p1 === 'libri') return books(stale);
      if (p1 === 'libro' && p2) return book(p2, stale);
      if (p1 === 'voce' && p2) return entry(p2, stale);
      if (p1 === 'voci') return voci(params, stale);
      if (p1 === 'uscite') return uscite(stale);
      if (p1 === 'uscita' && p2) return uscita(p2, params, stale);
      if (p1 === 'categorie') return categorie(stale);
      if (p1 === 'categoria' && p2) return categoria(p2, params, stale);
      if (p1 === 'storia') return storia(stale);
      // Old addresses: #/lore/<book>, #/lore/<book>/<n>, #/lore/<book>?c=<record>, #/lore/studio/...
      if (/^\d+$/.test(p1)) {
        const a = await A(), b = a.book.get(p1);
        if (!b) return location.replace('#/lore/libri');
        const c = p2 ? b.chapters[+p2 - 1] : params.get('c') ? b.chapters.find(x => x.record === params.get('c')) : null;
        return location.replace(c?.lore ? `#/lore/voce/${c.lore}` : `#/lore/libro/${p1}`);
      }
      return location.replace('#/lore');
    },
    // A lore node under #/n/: books go to their page, shelves to the books index.
    async fromNode(hash) {
      const a = await A();
      location.replace(a.book.has(String(hash)) ? `#/lore/libro/${hash}` : '#/lore/libri');
    },
  };
}
