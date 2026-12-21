import { GROUPS, tableInfo, CLASSES, TIER_COLORS, AMMO } from './labels.js';

const BNET = 'https://www.bungie.net';
const ITEM_TBL = 'DestinyInventoryItemDefinition';
const PAGE = 60;
const $app = document.getElementById('app');
// Modalità sviluppatore (#/dev): tabelle del manifest, dati grezzi e hash. Per chi gioca non servono.
let DEV = localStorage.getItem('bg-dev') === '1';

// ---------- utilità ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = (p) => p ? (p.startsWith('http') ? p : BNET + p) : '';
const fmt = (n) => Number(n).toLocaleString('it-IT');
const defLink = (tbl, id) => `#/d/${tbl}/${id}`;

async function api(path) {
  const res = await fetch('/api/' + path);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || res.statusText);
  return body;
}

function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [p, qs] = raw.split('?');
  return { parts: p.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(qs || '') };
}

function setParams(base, params) {
  const clean = new URLSearchParams();
  for (const [k, v] of params) if (v !== '' && v != null) clean.set(k, v);
  const s = clean.toString();
  location.hash = base + (s ? '?' + s : '');
}

function icon(e, cls = '') {
  return e.icon
    ? `<img class="ic ${cls}" loading="lazy" src="${img(e.icon)}" alt="">`
    : `<span class="ic ic-empty ${cls}"></span>`;
}

function card(e, opt = {}) {
  const info = tableInfo(e.tbl);
  const tierColor = e.tier_type != null ? TIER_COLORS[e.tier_type] : null;
  const name = (e.variants > 1 && e.base_name) ? e.base_name : e.name;
  const sub = e.sub || e.type_name || (e.tbl !== ITEM_TBL ? info.label : '');
  const thumb = opt.wide && e.image
    ? `<img class="thumb" loading="lazy" src="${img(e.image)}" alt="">${e.icon ? `<img class="thumb-ic" loading="lazy" src="${img(e.icon)}" alt="">` : ''}`
    : icon(e);
  return `<a class="card ${opt.wide ? 'card-wide' : ''}" href="${defLink(e.tbl, e.id)}" ${tierColor ? `style="--tier:${tierColor}"` : ''}>
    ${thumb}
    <span class="card-body">
      <span class="card-name">${esc(name || `#${e.id}`)}</span>
      <span class="card-sub">${esc(sub)}${e.tier_name ? ` · ${esc(e.tier_name)}` : ''}</span>
    </span>
    ${e.variants > 1 ? `<span class="badge" title="Versioni con lo stesso nome">×${e.variants}</span>` : ''}
    ${e.random ? '<span class="badge" title="Tiro casuale">casuale</span>' : ''}
  </a>`;
}

function pager(total, offset, base, params) {
  if (total <= PAGE) return '';
  const page = Math.floor(offset / PAGE) + 1, pages = Math.ceil(total / PAGE);
  const link = (o, label, dis) => {
    const p = new URLSearchParams(params); p.set('offset', o);
    return dis ? `<span class="pg dis">${label}</span>` : `<a class="pg" href="#${base}?${p}">${label}</a>`;
  };
  return `<div class="pager">${link(0, '«', page === 1)}${link(offset - PAGE, '‹ Prec.', page === 1)}
    <span class="pg cur">Pagina ${page} di ${fmt(pages)}</span>
    ${link(offset + PAGE, 'Succ. ›', page === pages)}${link((pages - 1) * PAGE, '»', page === pages)}</div>`;
}

function errorView(e) {
  $app.innerHTML = `<div class="empty"><h2>Qualcosa è andato storto</h2><p>${esc(e.message)}</p></div>`;
}

// ---------- viste ----------
let tablesCache = null;
const getTables = async () => tablesCache ||= await api('tables');

let sectionsCache = null;
const getSections = async () => sectionsCache ||= await api('sections');

// Link alla pagina di una radice d'albero (es. Trionfi › Titoli), se l'hash è una radice nota.
function treeLinkForRoot(hash, S) {
  for (const [tid, t] of Object.entries(S.trees)) {
    const tab = t.tabs.find(x => String(x.root) === String(hash));
    if (tab) return `#/t/${tid}?tab=${tab.id}`;
  }
  return `#/n/${hash}`;
}

// ---------- icone nel linguaggio del logo ----------
// Il logo è fatto di quattro archi interrotti sugli assi, coppie di lame speculari con un quadratino in punta
// e una stella a quattro punte al centro. Le icone riusano questi pezzi su una griglia 24×24:
// forme piene in currentColor, tratti (classe "s") da 1,5 con angoli vivi.
const r2 = (n) => +n.toFixed(2);
const pt = (cx, cy, r, deg) => `${r2(cx + r * Math.cos(deg * Math.PI / 180))} ${r2(cy + r * Math.sin(deg * Math.PI / 180))}`;
// Anello interrotto: quattro archi con un varco di `gap` gradi attorno a ogni asse.
const ring = (cx, cy, r, gap = 15) => `<path class="s" d="${[0, 90, 180, 270]
  .map(a => `M${pt(cx, cy, r, a + gap)} A${r} ${r} 0 0 1 ${pt(cx, cy, r, a + 90 - gap)}`).join(' ')}"/>`;
// Stella a quattro punte del logo, semi-ampiezza s.
const star = (cx, cy, s) => {
  const a = s / 6, b = s / 3;
  return `<path d="M${cx} ${cy - s}C${cx + a} ${cy - b} ${cx + b} ${cy - a} ${cx + s} ${cy}C${cx + b} ${cy + a} ${cx + a} ${cy + b} ${cx} ${cy + s}`
    + `C${cx - a} ${cy + b} ${cx - b} ${cy + a} ${cx - s} ${cy}C${cx - b} ${cy - a} ${cx - a} ${cy - b} ${cx} ${cy - s}Z"/>`;
};
// Coppia di lame del logo, che punta verso l'alto con la punta a 10 unità dal centro (scala k, rotazione rot).
const blades = (cx, cy, k = 1, rot = 0, tip = true) => `<g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${k})">`
  + '<path d="M-.25 -9.6-3.4-3.2-1.9-1.7-.25-3.7ZM.25 -9.6 3.4-3.2 1.9-1.7 .25-3.7Z"/>'
  + (tip ? '<rect x="-.55" y="-11.9" width="1.1" height="1.1"/>' : '') + '</g>';
const sq = (x, y, s = 1.4) => `<rect x="${r2(x - s / 2)}" y="${r2(y - s / 2)}" width="${s}" height="${s}"/>`;

const HOME_ICONS = {
  // Mirino: anello del logo, tacche sugli assi, stella al centro.
  armi: `${ring(12, 12, 8, 16)}<path class="s" d="M12 1.5v4.5M12 18v4.5M1.5 12H6M18 12h4.5"/>${star(12, 12, 2.4)}`,
  // Scudo a spigoli vivi con le lame che salgono al centro.
  armature: `<path class="s" d="M12 2.5 20 5.5v6.2c0 4.4-3.3 7.9-8 9.8-4.7-1.9-8-5.4-8-9.8V5.5Z"/>${blades(12, 17.4, 1.12, 0, false)}`,
  // Una stella grande, una piccola e un quadratino: il logo come scintilla.
  estetica: `${star(10, 13.5, 8)}${star(18.5, 5.5, 3.5)}${sq(19.5, 18.5, 1.8)}`,
  // Moneta esagonale con la stella incisa.
  valute: `<path class="s" d="m12 2.5 8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5Z"/>${star(12, 12, 4.4)}`,
  // Pianeta con l'orbita che gli passa dietro e una luna quadrata.
  attivita: `<circle class="s" cx="12" cy="12" r="4.6"/><g transform="translate(12 12) rotate(-22)">`
    + '<path class="s" d="M-10.5 0A10.5 3.8 0 0 0 10.5 0A10.5 3.8 0 0 0 5.4 -3.26M-5.4 -3.26A10.5 3.8 0 0 0 -10.5 0"/></g>' + sq(19.6, 7.2, 1.8),
  // Il cuore del logo: anello e stella.
  trionfi: `${ring(12, 12, 10, 14)}${star(12, 12, 6.2)}`,
  // Sigillo: anello e stella piccoli, con due nastri tagliati a punta.
  titoli: `${ring(12, 9, 6.8, 18)}${star(12, 9, 3.4)}<path d="M7.6 14.2 5.4 21.6l3.3-1.4 1.6 2.3 1.4-5.9ZM16.4 14.2l2.2 7.4-3.3-1.4-1.6 2.3-1.4-5.9Z"/>`,
  // Griglia di quattro tasselli, pieni e vuoti in diagonale, come i quadratini del logo.
  collezioni: '<rect x="3" y="3" width="7.5" height="7.5"/><rect class="s" x="14.25" y="3.75" width="6" height="6"/>'
    + '<rect class="s" x="3.75" y="14.25" width="6" height="6"/><rect x="13.5" y="13.5" width="7.5" height="7.5"/>',
  // Libro aperto con una stella sulla pagina.
  lore: '<path class="s" d="M12 6.2C9.6 4.6 6.6 4.1 2.8 4.3v14.4c3.8-.2 6.8.3 9.2 2 2.4-1.7 5.4-2.2 9.2-2V4.3c-3.8-.2-6.8.3-9.2 1.9Zm0 0v14.5"/>'
    + star(16.6, 11.8, 2.6),
  // Le quattro coppie di lame del logo, senza anello: la rosa delle sottoclassi.
  altro: `${[0, 90, 180, 270].map(r => blades(12, 12, .95, r)).join('')}${star(12, 12, 1.9)}`,
  // Pila di dischi con la stella del logo sul coperchio.
  tabelle: '<ellipse class="s" cx="12" cy="5.5" rx="8" ry="2.6"/><path class="s" d="M4 5.5v13c0 1.45 3.6 2.6 8 2.6s8-1.15 8-2.6v-13M4 12c0 1.45 3.6 2.6 8 2.6s8-1.15 8-2.6"/>'
    + star(12, 5.5, 1.7),
  // Lente fatta con l'anello del logo, stella dentro, manico pieno.
  // Tre cursori di regolazione con le manopole quadrate del logo.
  builder: '<path class="s" d="M3 6h18M3 12h18M3 18h18"/><rect x="6" y="4" width="4" height="4"/><rect x="14" y="10" width="4" height="4"/><rect x="9" y="16" width="4" height="4"/>',
  // Due anelli del logo che si intrecciano, con la stella dove si toccano.
  sinergie: `${ring(8.6, 12, 6.2, 20)}${ring(15.4, 12, 6.2, 20)}${star(12, 12, 2.6)}`,
  cerca: `${ring(10, 10, 7, 16)}${star(10, 10, 2.8)}<path d="m14.6 16.1 1.5-1.5 6 6-1.5 1.5Z"/>`,
};
const homeIcon = (k) => `<svg class="h-ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${HOME_ICONS[k]}</svg>`;

// Logo di BlueGhost in versione bianca (stessa geometria di favicon.svg).
const GHOST_GLYPH = `<svg class="h-glyph" viewBox="0 0 128 128" fill="currentColor" aria-hidden="true">${[0, 90, 180, 270].map(r => `<g transform="rotate(${r} 64 64)">
  <path d="M116.70966 69.54001A53 53 0 0 1 69.54001 116.70966" fill="none" stroke="currentColor" stroke-width="8"/>
  <path d="M101.48921 74.74986A39 39 0 0 1 74.74986 101.48921Q75.69487 102.25219 77.1204 102.1044A40.3 40.3 0 0 0 102.1044 77.1204Z"/>
  <path d="M63 16 48 47 55 54 63 44ZM65 16 80 47 73 54 65 44Z"/><rect x="62.3" y="4.5" width="3.4" height="3.4"/></g>`).join('')}
  <path d="M64 52C66 60 68 62 76 64 68 66 66 68 64 76 62 68 60 66 52 64 60 62 62 60 64 52Z"/></svg>`;
// Sfumatura del logo, usata dalle icone al passaggio del mouse.
const LOGO_GRADIENT = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="bg-grad" gradientUnits="userSpaceOnUse" x1="2" y1="22" x2="20" y2="3">'
  + '<stop stop-color="#0645E8"/><stop offset=".48" stop-color="#199BF5"/><stop offset="1" stop-color="#46F0F5"/></linearGradient></defs></svg>';
const ARROW = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 12h17M14 6l6 6-6 6"/></svg>';

async function viewHome() {
  const [S, status] = await Promise.all([getSections(), api('status')]);
  const exo = await api('section/armi?tab=armi&tier=6').catch(() => ({ total: 0, rows: [] }));
  const featured = exo.rows.filter(x => x.image).sort(() => Math.random() - .5).slice(0, 4);
  const shortVer = String(status.version || '').split('.')[0];

  const features = [
    ['armi', 'Armi', '#/s/armi', S.counts.armi, 'Ogni arma del gioco con statistiche, perk possibili e schemi di creazione.'],
    ['armature', 'Armature', '#/s/armature', S.counts.armature, 'Pezzi per Titano, Cacciatore e Stregone, esotici compresi.'],
    ['estetica', 'Estetica', '#/s/estetica', S.counts.estetica, 'Decori, shader, emote, navi, astori, spettri, emblemi e mosse finali.'],
    ['valute', 'Valute e materiali', '#/s/valute', S.counts.valute, 'Cosa serve per potenziare, acquistare e creare, e dove si trova.'],
    ['attivita', 'Attività', '#/s/attivita', S.counts.attivita, 'Assalti, incursioni, segrete, Crogiolo e missioni, con i loro modificatori.'],
    ['trionfi', 'Trionfi', '#/t/trionfi', null, 'Tutti i trionfi attivi e storici, con obiettivi e ricompense.'],
    ['titoli', 'Titoli', '#/t/trionfi?tab=titoli', null, 'I sigilli e i trionfi che servono per sbloccare ogni titolo.'],
    ['collezioni', 'Collezioni', '#/t/collezioni', null, "L'albero delle collezioni come nel gioco, con distintivi e catalizzatori."],
    ['lore', 'Lore', '#/t/lore', null, 'I libri di lore, pagina per pagina, da leggere con calma.'],
    ['altro', 'Sottoclassi', '#/s/sottoclassi', S.counts.sottoclassi, 'Super, aspetti, frammenti, granate, corpo a corpo e abilità di ogni classe.'],
    ['altro', 'Altro', '#/s/altro', S.counts.altro, 'Missioni, taglie, consumabili e artefatti stagionali.'],
    ['cerca', 'Ricerca', '#/search', null, 'Cerca qualsiasi cosa per nome. Premi / da qualsiasi pagina.'],
  ];
  // Ogni riga contiene due metà identiche: scorrendo di metà larghezza il giro si chiude senza salti.
  const half = '<i>BLUEGHOST</i>'.repeat(5);
  const rows = Array.from({ length: 9 }, (_, i) =>
    `<div class="h-row" style="--d:${80 + (i * 17) % 50}s;--o:-${(i * 23) % 60}s">${half}${half}</div>`).join('');

  $app.innerHTML = `${LOGO_GRADIENT}
    <section class="h-hero">
      <div class="h-words" aria-hidden="true">${rows}</div>
      <div class="h-words glint" aria-hidden="true">${rows}</div>
      <div class="h-meta h-anim" style="--i:3" aria-hidden="true">Manifest ${esc(shortVer)} // ${esc(String(status.locale).toUpperCase())}</div>
      <div class="h-center">
        ${GHOST_GLYPH}
        <h1 class="h-mark h-anim" style="--i:0">BlueGhost</h1>
        <p class="h-kicker h-anim" style="--i:1">Il database di Destiny 2</p>
      </div>
      <i class="h-tick l" aria-hidden="true"></i><i class="h-tick r" aria-hidden="true"></i>
    </section>

    <section class="h-band">
      <div class="h-wrap h-band-in">
        <p>Esplora Destiny 2 attraverso il manifest ufficiale di Bungie: ${fmt(status.total)} definizioni, tutte collegate tra loro.</p>
        <button class="h-btn h-find" type="button" data-focus-search>Cerca nel database <kbd>/</kbd></button>
      </div>
    </section>

    <section class="h-wrap h-about">
      <h2>BlueGhost</h2>
      <p>BlueGhost legge il manifest di Destiny 2 direttamente dall'API Bungie e lo rende navigabile come il gioco: armi, armature, estetica, attività, trionfi, collezioni e lore.
        Ogni scheda mostra anche <em>dove compare</em> quella voce: quali venditori la vendono, quali attività la danno e su quali armi può uscire un perk.</p>
      <p>Hai fretta? Premi <kbd>/</kbd> e inizia a scrivere: la ricerca è disponibile da ogni pagina.</p>
      <div class="h-grid">
        ${features.map(([ic, label, href, n, desc]) => `<a class="h-feat" href="${href}"${ic === 'cerca' ? ' data-focus-search' : ''}>
          ${homeIcon(ic)}
          <span><b>${esc(label)}${n != null ? ` <small>${fmt(n)}</small>` : ''}</b><span>${esc(desc)}</span></span>
        </a>`).join('')}
      </div>
    </section>

    ${featured.length ? `<section class="h-wrap h-exo">
      <div class="h-head"><h2>Armi esotiche</h2><a class="h-btn" href="#/s/armi?tab=armi&tier=6">Tutte le ${fmt(exo.total)} ${ARROW}</a></div>
      <div class="h-exo-grid">${featured.map(e => `<a class="h-exo-card" href="${defLink(e.tbl, e.id)}">
        <img loading="lazy" src="${img(e.image)}" alt="">
        <span><b>${esc(e.base_name || e.name)}</b><small>${esc(e.type_name || '')}</small></span>
      </a>`).join('')}</div>
    </section>` : ''}

    <section class="h-wrap h-cols">
      <div>
        <h2>Dove stiamo andando</h2>
        <p>Il database è il primo passo. L'idea è un compagno che parte da quello che hai già, non da una lista di pezzi ideali:
          guarda il tuo Guardiano e ti aiuta a mettere insieme una build che puoi giocare davvero, spiegandoti perché funziona.</p>
        <p class="muted">Inventario, confronto dei perk, guide per chi inizia e lore, tutto in un posto solo.</p>
      </div>
      <div>
        <h2>Aggiornamenti</h2>
        <dl class="h-status">
          <dt>Manifest</dt><dd class="mono">${esc(status.version)}</dd>
          <dt>Ultimo aggiornamento</dt><dd>${new Date(status.builtAt).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' })}</dd>
          <dt>Contenuto</dt><dd>${fmt(status.total)} definizioni in ${status.tables} tabelle</dd>
          <dt>Lingua</dt><dd>${esc(status.locale)}</dd>
        </dl>
        <p class="muted">Il server controlla ogni 6 ore se Bungie ha pubblicato un nuovo manifest e si aggiorna da solo.</p>
      </div>
    </section>`;

  $app.querySelectorAll('[data-focus-search]').forEach(el => { el.onclick = (ev) => { ev.preventDefault(); focusSearch(); }; });
}

function tabBar(base, tabs, current) {
  if (tabs.length < 2) return '';
  return `<nav class="tabs">${tabs.map(t => `<a href="#${base}?tab=${t.id}" class="${t.id === current ? 'on' : ''}">${esc(t.label)}</a>`).join('')}</nav>`;
}

const FILTER_LABELS = { typeName: 'Tipo', tier: 'Rarità', cls: 'Classe', dmg: 'Danno' };
// Colori degli elementi come in gioco, per hash del tipo di danno.
const ELEMENT_COLORS = { 2303181850: '#7aecf3', 1847026933: '#f0631e', 3454344768: '#b185df', 151347233: '#4d88ff', 3949783978: '#35e366' };

// Scheda di un'arma: icona, elemento e tipo; l'immagine grande (data-shot) si carica solo al passaggio del mouse.
function weaponCard(e, dmg, group) {
  const el = dmg.get(String(e.damage_type_hash));
  const name = (e.variants > 1 && e.base_name) ? e.base_name : e.name;
  const sub = [group === 'type' ? '' : e.type_name, group === 'tier' ? '' : e.tier_name].filter(Boolean).join(' · ');
  return `<a class="w-card" href="${defLink(e.tbl, e.id)}" data-shot="${esc(img(e.image))}" style="--tier:${TIER_COLORS[e.tier_type] || 'var(--line2)'};--el:${ELEMENT_COLORS[e.damage_type_hash] || '#dfe8f3'}">
    ${e.icon ? `<img class="w-ic" loading="lazy" src="${img(e.icon)}" alt="" width="72" height="72">` : '<span class="w-ic"></span>'}
    <span class="w-body">
      <b>${esc(name || `#${e.id}`)}</b>
      <span class="w-sub">${el?.icon ? `<img src="${img(el.icon)}" alt="${esc(el.name)}" title="${esc(el.name)}" width="16" height="16">` : ''}<span>${esc(sub)}</span></span>
    </span>
    ${e.variants > 1 ? `<span class="w-var" title="${e.variants} versioni con lo stesso nome">×${e.variants}</span>` : ''}
  </a>`;
}

// Armi divise in gruppi quando l'ordine lo permette (per rarità o per tipo).
function weaponGrid(rows, damageTypes, sort) {
  const dmg = new Map(damageTypes.map(d => [String(d.v), d]));
  const key = { tier: 'tier_name', type: 'type_name' }[sort];
  let last;
  return rows.map(e => {
    const head = key && e[key] !== last ? `<h2 class="w-group" style="--tier:${sort === 'tier' ? TIER_COLORS[e.tier_type] : 'var(--accent2)'}">${esc(e[key] || 'Altro')}</h2>` : '';
    last = e[key];
    return head + weaponCard(e, dmg, key ? sort : '');
  }).join('');
}

async function viewSection(secId, params) {
  const seq = routeSeq;
  const S = await getSections();
  const sec = S.sections[secId];
  if (!sec) { $app.innerHTML = '<div class="empty">Sezione sconosciuta.</div>'; return; }
  const offset = Number(params.get('offset') || 0);
  const tab = params.get('tab') || sec.tabs[0].id;
  const f = Object.fromEntries(['q', 'typeName', 'tier', 'cls', 'dmg', 'sort', 'all', 'variants'].map(k => [k, params.get(k) || '']));
  const data = await api(`section/${secId}?${new URLSearchParams({ tab, ...f, limit: PAGE, offset })}`);
  if (seq !== routeSeq) return; // nel frattempo è stato scelto un altro filtro
  const fc = data.facets;
  const options = {
    dmg: fc.damageTypes.map(t => ({ ...t, label: t.name || t.v })),
    cls: fc.classes.map(t => ({ ...t, label: CLASSES[t.v] || t.v })),
    tier: fc.tiers.map(t => ({ ...t, label: t.label || `Livello ${t.v}` })),
    typeName: fc.typeNames.map(t => ({ ...t, label: t.v })),
  };
  // Ogni filtro è un link alla stessa pagina con quel valore cambiato: scelto di nuovo, si toglie.
  const base = `/s/${secId}`;
  const href = (patch) => {
    const p = new URLSearchParams({ tab: data.tab });
    for (const [k, v] of Object.entries({ ...f, ...patch })) if (v !== '') p.set(k, v);
    return `#${base}?${p}`;
  };
  const opt = (name, o) => {
    const on = String(o.v) === f[name];
    const mark = name === 'dmg' ? (o.icon ? `<img src="${img(o.icon)}" alt="" width="26" height="26">` : '')
      : name === 'tier' ? `<i style="--tier:${TIER_COLORS[o.v] || 'var(--line2)'}"></i>` : '';
    return `<a href="${esc(href({ [name]: on ? '' : o.v }))}" data-k="${esc(`${name}:${o.v}`)}" class="${on ? 'on' : ''}" ${on ? 'aria-current="true"' : ''} ${name === 'dmg' ? `style="--el:${ELEMENT_COLORS[o.v] || '#dfe8f3'}"` : ''}>${mark}<span>${esc(o.label)}</span><small>${fmt(o.n)}</small></a>`;
  };
  const facet = (name) => !sec.filters.includes(name) || options[name].length < 2 ? ''
    : `<section class="b-facet"><h2>${FILTER_LABELS[name]}</h2><div class="${name === 'dmg' ? 'b-dmg' : 'b-opts'}">${options[name].map(o => opt(name, o)).join('')}</div></section>`;
  const sorts = sec.tbl === ITEM_TBL ? [['tier', 'Rarità'], ['name', 'Nome'], ['type', 'Tipo'], ['index', 'Più recenti']] : [['type', 'Tipo'], ['name', 'Nome']];
  const sort = f.sort || sec.sort;
  const active = ['q', 'dmg', 'cls', 'tier', 'typeName'].filter(k => f[k])
    .map(k => [k, k === 'q' ? `“${f.q}”` : options[k].find(o => String(o.v) === f[k])?.label ?? f[k]]);
  // Pannello, scorrimento e focus restano com'erano quando si cambia un filtro.
  const old = $app.querySelector('.b-side');
  const keep = old && { open: old.classList.contains('open'), top: old.scrollTop, k: $app.contains(document.activeElement) ? document.activeElement.dataset.k : null };
  $app.innerHTML = `
    <header class="b-head"><h1>${esc(sec.label)}</h1>${tabBar(base, sec.tabs, data.tab)}</header>
    <div class="b-browse">
      <aside class="b-side ${keep?.open ? 'open' : ''}" aria-label="Filtri">
        <button class="b-toggle" type="button" aria-expanded="${!!keep?.open}">Filtri${active.length ? ` <small>${active.length}</small>` : ''}<i class="nav-chev"></i></button>
        <form class="b-panel" id="filters">
          <input type="search" name="q" data-k="q" value="${esc(f.q)}" placeholder="Filtra per nome" aria-label="Filtra per nome">
          ${['dmg', 'cls', 'tier', 'typeName'].map(facet).join('')}
          <section class="b-facet"><h2>Mostra</h2>
            <label class="b-switch"><input type="checkbox" name="variants" data-k="variants" ${f.variants ? 'checked' : ''}><i></i>Ogni versione</label>
            <label class="b-switch"><input type="checkbox" name="all" data-k="all" ${f.all ? 'checked' : ''}><i></i>Voci nascoste</label>
          </section>
          <button class="b-done" type="button">Vedi i risultati (${fmt(data.total)})</button>
        </form>
      </aside>
      <div class="b-main">
        <div class="b-bar">
          <p><b>${fmt(data.total)}</b> ${data.total === 1 ? 'risultato' : 'risultati'}</p>
          <nav class="b-sort" aria-label="Ordina per"><span>Ordina</span>${sorts.map(([v, l]) => `<a href="${esc(href({ sort: v === sec.sort ? '' : v }))}" data-k="sort:${v}" class="${sort === v ? 'on' : ''}" ${sort === v ? 'aria-current="true"' : ''}>${l}</a>`).join('')}</nav>
        </div>
        ${active.length ? `<div class="b-active">${active.map(([k, l]) => `<a href="${esc(href({ [k]: '' }))}" aria-label="Togli il filtro ${esc(l)}">${esc(l)}<i></i></a>`).join('')}
          <a class="b-reset" href="${esc(href({ q: '', dmg: '', cls: '', tier: '', typeName: '' }))}">Azzera filtri</a></div>` : ''}
        ${!data.rows.length ? '<div class="empty">Nessun risultato con questi filtri.</div>'
          : secId === 'armi' ? `<div class="w-grid">${weaponGrid(data.rows, fc.damageTypes, sort)}</div>`
          : `<div class="cards ${sec.wide ? 'wide' : ''}">${data.rows.map(e => card(e, { wide: sec.wide })).join('')}</div>`}
        ${pager(data.total, offset, base, params)}
      </div>
    </div>`;
  const side = $app.querySelector('.b-side'), form = document.getElementById('filters'), toggle = side.querySelector('.b-toggle');
  if (keep) {
    side.scrollTop = keep.top;
    if (keep.k) $app.querySelector(`[data-k="${CSS.escape(keep.k)}"]`)?.focus({ preventScroll: true });
  }
  const setOpen = (open) => { side.classList.toggle('open', open); toggle.setAttribute('aria-expanded', open); };
  toggle.onclick = () => setOpen(!side.classList.contains('open'));
  side.querySelector('.b-done').onclick = () => { setOpen(false); window.scrollTo(0, 0); };
  const typed = () => ({ q: form.q.value.trim(), variants: form.variants.checked ? '1' : '', all: form.all.checked ? '1' : '' });
  const apply = () => { location.hash = href(typed()); };
  form.onchange = apply;
  form.onsubmit = (e) => { e.preventDefault(); apply(); };
  wireShots($app.querySelector('.w-grid'));
}

// Immagine dell'arma in gioco dietro la scheda: una alla volta, solo per quella sotto il mouse o col focus.
function wireShots(grid) {
  if (!grid) return;
  const show = (c) => {
    if (!c?.dataset.shot || c.querySelector('.w-shot')) return;
    const im = new Image();
    im.className = 'w-shot'; im.alt = '';
    im.onload = () => requestAnimationFrame(() => im.classList.add('in'));
    im.src = c.dataset.shot;
    c.prepend(im);
  };
  grid.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') show(e.target.closest('.w-card')); });
  grid.addEventListener('focusin', (e) => show(e.target.closest('.w-card')));
}

// ---------- alberi: Trionfi, Titoli, Collezioni, Distintivi, Lore ----------
function recordRow(r) {
  return `<a class="record" href="${defLink('DestinyRecordDefinition', r.hash)}">
    ${icon(r, 'sm')}
    <span class="record-body"><b>${esc(r.name)}</b>${r.description ? `<small>${esc(r.description)}</small>` : ''}</span>
    ${r.title ? `<span class="badge title">Titolo: ${esc(r.title)}</span>` : ''}
    ${r.score ? `<span class="score">${fmt(r.score)}</span>` : ''}
  </a>`;
}

function nodeTile(n) {
  return `<a class="node" href="#/n/${n.hash}">
    ${n.icon ? `<img src="${img(n.icon)}" alt="" loading="lazy">` : '<span class="ic-empty node-ic"></span>'}
    <span><b>${esc(n.name)}</b><small>${fmt(n.count)} ${n.leaf ? 'voci' : 'sezioni'}</small></span>
  </a>`;
}

// Contenuto finale di un nodo: trionfi, oggetti della collezione, metriche…
function leafContent(n) {
  const has = n.records.length + n.collectibles.length + n.craftables.length + n.metrics.length;
  if (!has) return '';
  return `${n.records.length ? `<div class="records">${n.records.map(recordRow).join('')}</div>` : ''}
    ${n.collectibles.length ? `<div class="cards">${n.collectibles.map(c => card({ ...c, sub: c.source })).join('')}</div>` : ''}
    ${n.craftables.length ? `<div class="cards">${n.craftables.map(card).join('')}</div>` : ''}
    ${n.metrics.length ? `<div class="cards">${n.metrics.map(card).join('')}</div>` : ''}`;
}

function nodeCrumbs(n, S) {
  return n.crumbs.length
    ? `<div class="crumbs">${n.crumbs.map((c, i) => `<a href="${i === 0 ? treeLinkForRoot(c.hash, S) : `#/n/${c.hash}`}">${esc(c.name)}</a>`).join(' › ')}</div>` : '';
}

function nodeHead(n, small) {
  return `<section class="node-head ${small ? 'small' : ''}">${n.icon ? `<img src="${img(n.icon)}" alt="">` : ''}<div>
    <h1>${esc(n.name)}</h1>${n.title ? `<div class="badge title">Titolo: ${esc(n.title)}</div>` : ''}
    ${n.description ? `<p class="muted">${esc(n.description)}</p>` : ''}</div></section>`;
}

// Come in gioco: se i figli sono sottocategorie finali, menu a sinistra e contenuto a destra.
async function renderNode(hash, params = new URLSearchParams()) {
  const [n, S] = await Promise.all([api(`node/${hash}`), getSections()]);
  const allLeaf = n.nodes.length > 0 && n.nodes.every(c => c.leaf);
  const grouped = n.nodes.length > 0 && !allLeaf && n.nodes.every(c => c.leaf || (c.children || []).every(g => g.leaf));
  if (allLeaf || grouped) {
    const groups = allLeaf ? [{ items: n.nodes }]
      : n.nodes.map(c => c.leaf ? { items: [c] } : { name: c.name, items: c.children || [] });
    const items = groups.flatMap(g => g.items);
    const sel = items.find(i => i.hash === params.get('sel')) || items[0];
    $app.innerHTML = `${nodeCrumbs(n, S)}${nodeHead(n)}
      <div class="node-split">
        <nav class="node-menu">${groups.map(g => `${g.name ? `<h4>${esc(g.name)}</h4>` : ''}${g.items.map(i => `
          <a href="#/n/${hash}?sel=${i.hash}" class="${i.hash === sel.hash ? 'on' : ''}">
            ${i.icon ? `<img src="${img(i.icon)}" alt="" loading="lazy">` : '<span class="ic-empty"></span>'}
            <span>${esc(i.name)}</span><small>${fmt(i.count)}</small></a>`).join('')}`).join('')}
        </nav>
        <div class="node-content" id="nodeContent"><div class="loading">Caricamento…</div></div>
      </div>`;
    const leaf = await api(`node/${sel.hash}`);
    const box = document.getElementById('nodeContent');
    if (box) box.innerHTML = `${nodeHead(leaf, true)}${leafContent(leaf) || (leaf.nodes.length ? `<div class="nodes">${leaf.nodes.map(nodeTile).join('')}</div>` : '<div class="empty">Nessuna voce visibile.</div>')}`;
    return;
  }
  $app.innerHTML = `${nodeCrumbs(n, S)}${nodeHead(n)}
    ${n.nodes.length ? `<div class="nodes">${n.nodes.map(nodeTile).join('')}</div>` : ''}
    ${leafContent(n) || (n.nodes.length ? '' : '<div class="empty">Nessuna voce visibile in questa sezione.</div>')}`;
}

// Pagina principale di un albero, impaginata come nel gioco.
async function viewTree(treeId, params) {
  const S = await getSections();
  const tree = S.trees[treeId];
  if (!tree) { $app.innerHTML = '<div class="empty">Pagina sconosciuta.</div>'; return; }
  const tab = tree.tabs.find(t => t.id === params.get('tab')) || tree.tabs[0];
  const root = await api(`node/${tab.root}`);
  const round = treeId === 'trionfi' && tab.id === 'trionfi' || tab.id === 'storici';
  const seals = tab.id === 'titoli' || tab.id === 'titoli-storici';
  const big = (n) => `<a class="big-node ${round ? 'round' : ''}" href="#/n/${n.hash}">
      ${n.icon ? `<img src="${img(n.icon)}" alt="" loading="lazy">` : '<span class="ic-empty"></span>'}
      <b>${esc(n.name)}</b><small>${fmt(n.count)} ${n.leaf ? 'voci' : 'sezioni'}</small></a>`;
  const seal = (n) => `<a class="seal" href="#/n/${n.hash}" title="${esc(n.description || '')}">
      ${n.icon ? `<img src="${img(n.icon)}" alt="" loading="lazy">` : '<span class="ic-empty"></span>'}<b>${esc(n.name)}</b><small>${fmt(n.count)} trionfi</small></a>`;
  let extra = '';
  // Trionfi: la fila dei titoli sotto le categorie. Collezioni: i distintivi accanto.
  if (treeId === 'trionfi' && tab.id === 'trionfi') {
    const sealsRoot = await api(`node/${tree.tabs.find(t => t.id === 'titoli').root}`);
    extra = `<h2 class="sec">Titoli</h2><div class="seals strip">${sealsRoot.nodes.map(seal).join('')}</div>`;
  }
  // Come in gioco: storici in fondo alla pagina di quelli attivi.
  const legacy = tree.tabs.find(t => t.under === tab.id);
  if (legacy) {
    const lr = await api(`node/${legacy.root}`);
    extra += `<h2 class="sec">${esc(legacy.label)} <small class="muted">non più ottenibili</small></h2>
      ${tab.id === 'titoli' ? `<div class="seals">${lr.nodes.map(seal).join('')}</div>`
        : `<div class="big-nodes round">${lr.nodes.map(big).join('')}</div>`}`;
  }
  if (treeId === 'collezioni' && tab.id === 'oggetti') {
    const badges = await api(`node/${tree.tabs.find(t => t.id === 'distintivi').root}`);
    extra = `<h2 class="sec">Distintivi <small class="muted">${badges.nodes.length}</small></h2><div class="badges">${badges.nodes.map(b => `
      <a class="badge-tile" href="#/n/${b.hash}" title="${esc(b.description || '')}">${b.icon ? `<img src="${img(b.icon)}" alt="" loading="lazy">` : ''}<span>${esc(b.name)}</span></a>`).join('')}</div>`;
  }
  $app.innerHTML = `<h1 class="page-title">${esc(tree.label)}</h1>${tabBar(`/t/${treeId}`, tree.tabs.filter(t => !t.under || t.id === tab.id), tab.id)}
    ${seals ? `<div class="seals">${root.nodes.map(seal).join('')}</div>`
      : root.nodes.length ? `<div class="big-nodes ${round ? 'round' : ''}">${root.nodes.map(big).join('')}</div>` : ''}
    ${leafContent(root)}
    ${extra}`;
}

async function viewTables() {
  const tables = await getTables();
  const byGroup = {};
  for (const t of tables) { const i = tableInfo(t.name); (byGroup[i.group] ||= []).push({ ...t, ...i }); }
  $app.innerHTML = `<h1 class="page-title">Tutte le tabelle del manifest</h1>
    <p class="muted">Ogni definizione del gioco, divisa per tabella. ${tables.length} tabelle, ${fmt(tables.reduce((a, t) => a + t.total, 0))} voci.</p>
    ${GROUPS.filter(g => byGroup[g]).map(g => `<h2 class="sec">${g}</h2><div class="tbl-grid">
      ${byGroup[g].sort((a, b) => a.label.localeCompare(b.label)).map(t => `
        <a class="tbl-row" href="#/table/${t.name}"><span><b>${esc(t.label)}</b><small>${t.name}</small></span>
        <span class="num">${fmt(t.total)}${t.named !== t.total ? `<small>${fmt(t.named)} con nome</small>` : ''}</span></a>`).join('')}
    </div>`).join('')}`;
}

async function viewSearch(params) {
  const q = params.get('q') || '';
  document.querySelector('#topSearch input').value = q;
  if (!q) { $app.innerHTML = '<div class="empty">Scrivi qualcosa da cercare.</div>'; return; }
  const offset = Number(params.get('offset') || 0);
  const tbl = params.get('tbl') || '';
  const data = await api(`search?${new URLSearchParams({ q, tbl, limit: PAGE, offset })}`);
  // Conteggi per tabella per il filtro laterale.
  const tables = await getTables();
  $app.innerHTML = `<h1 class="page-title">Risultati per “${esc(q)}”</h1>
    <p class="muted">${fmt(data.total)} risultati${tbl ? ` in ${esc(tableInfo(tbl).label)} · <a href="#/search?q=${encodeURIComponent(q)}">tutte le tabelle</a>` : ''}</p>
    <div class="filters-inline" ${DEV ? '' : 'hidden'}>
      <label>Tabella <select id="tblSel"><option value="">Tutte</option>${tables.filter(t => t.named).map(t =>
        `<option value="${t.name}" ${t.name === tbl ? 'selected' : ''}>${esc(tableInfo(t.name).label)}</option>`).join('')}</select></label>
    </div>
    <div class="cards">${data.rows.map(card).join('') || '<div class="empty">Nessun risultato.</div>'}</div>
    ${pager(data.total, offset, '/search', params)}`;
  document.getElementById('tblSel').onchange = (e) => setParams('/search', [['q', q], ['tbl', e.target.value]]);
}

async function viewTable(tbl, params) {
  const offset = Number(params.get('offset') || 0);
  const q = params.get('q') || '', all = params.get('all') || '';
  const data = await api(`search?${new URLSearchParams({ tbl, q, all, sort: q ? 'relevance' : 'name', limit: PAGE, offset })}`);
  const info = tableInfo(tbl);
  $app.innerHTML = `
    <div class="crumbs"><a href="#/tables">Tabelle</a> › ${esc(info.group)}</div>
    <h1 class="page-title">${esc(info.label)} <small class="mono">${tbl}</small></h1>
    ${tbl === ITEM_TBL ? '<p class="muted">Per filtri avanzati usa la <a href="#/items">vista oggetti</a>.</p>' : ''}
    <form class="filters-inline" id="tf">
      <input type="search" name="q" value="${esc(q)}" placeholder="Filtra per nome o hash">
      <label class="check"><input type="checkbox" name="all" value="1" ${all ? 'checked' : ''}> Includi voci senza nome</label>
      <span class="muted">${fmt(data.total)} voci</span>
    </form>
    <div class="cards">${data.rows.map(card).join('') || `<div class="empty">Nessuna voce${all ? '' : ' con nome. Prova a includere le voci senza nome'}.</div>`}</div>
    ${pager(data.total, offset, `/table/${tbl}`, params)}`;
  const form = document.getElementById('tf');
  form.onsubmit = (e) => { e.preventDefault(); setParams(`/table/${tbl}`, [...new FormData(form).entries()]); };
  form.all.onchange = () => form.requestSubmit();
}

// ---------- dettaglio ----------
function refChip(id, refs) {
  const list = refs[String(id)];
  if (!list) return null;
  return list.map(r => `<a class="ref" href="${defLink(r.tbl, id)}" title="${esc(tableInfo(r.tbl).label)}">
    ${r.icon ? `<img src="${img(r.icon)}" alt="" loading="lazy">` : ''}<span>${esc(r.name || tableInfo(r.tbl).label)}</span></a>`).join(' ');
}

function jsonTree(v, refs, key = '', depth = 0) {
  if (v === null) return '<span class="j-null">null</span>';
  if (Array.isArray(v)) {
    if (!v.length) return '<span class="j-p">[]</span>';
    const inner = v.map((x, i) => `<li><span class="j-k">${i}</span>${jsonTree(x, refs, key, depth + 1)}</li>`).join('');
    return `<details ${depth < 2 && v.length <= 30 ? 'open' : ''}><summary class="j-p">[${v.length}]</summary><ul>${inner}</ul></details>`;
  }
  if (typeof v === 'object') {
    const ents = Object.entries(v);
    if (!ents.length) return '<span class="j-p">{}</span>';
    const inner = ents.map(([k, x]) => {
      const chip = /^\d{4,}$/.test(k) ? refChip(k, refs) : null;
      return `<li><span class="j-k">${esc(k)}</span>${chip ? `<span class="j-refkey">${chip}</span>` : ''}${jsonTree(x, refs, k, depth + 1)}</li>`;
    }).join('');
    return `<details ${depth < 2 ? 'open' : ''}><summary class="j-p">{${ents.length}}</summary><ul>${inner}</ul></details>`;
  }
  if (typeof v === 'number') {
    const chip = /hash(es)?$/i.test(key) ? refChip(v >>> 0, refs) : null;
    return `<span class="j-n">${v}</span>${chip ? ' ' + chip : ''}`;
  }
  if (typeof v === 'string') {
    if (/^\/(common|img)\/.*\.(png|jpe?g|gif)$/i.test(v)) return `<a href="${img(v)}" target="_blank" rel="noopener"><img class="j-img" src="${img(v)}" alt="" loading="lazy"></a>`;
    return `<span class="j-s">"${esc(v)}"</span>`;
  }
  return `<span class="j-b">${v}</span>`;
}

function statBlock(stats) {
  if (!stats?.length) return '';
  return `<section class="panel"><h3>Statistiche</h3><div class="stats">${stats.map(s => `
    <div class="stat" title="${esc(s.description)}"><span class="stat-n">${esc(s.name)}</span>
    ${s.bar ? `<span class="bar"><i style="width:${Math.min(100, (s.value / (s.max || 100)) * 100)}%"></i></span>` : '<span></span>'}
    <span class="stat-v">${fmt(s.value)}</span></div>`).join('')}</div></section>`;
}

// Socket dell'oggetto, una colonna per socket. Con il calcolatore i plug si scelgono con un clic
// (la scheda del plug si apre dal riepilogo); senza, sono collegamenti.
const sockKey = (s) => String(s.indexes?.[0] ?? s.index);
const pickable = (item, s) => !!item.calc && s.plugs.length > 0 && s.total <= 150;
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));

function socketBlock(item) {
  if (!item.sockets?.length) return '';
  const plugBody = (p, s) => `${icon(p, 'sm')}<span><b>${esc(p.name)}</b><small>${p.tiered ? 'Tutti i livelli' : esc(p.type || '')}${p.canRoll ? '' : ' · non più ottenibile'}${p.enhanced ? ' · migliorabile' : ''}</small>
        ${s.describe && p.description ? `<small class="plug-desc">${esc(p.description)}</small>` : ''}</span>
        ${p.description && !s.describe ? `<span class="tip">${esc(p.description)}</span>` : ''}`;
  const socket = (s) => {
    if (s.roll) return `<div class="socket"><div class="socket-head">${esc(s.label)}</div>
      <p class="muted">Casuale tra ${fmt(s.roll.min)} e ${fmt(s.roll.max)} punti in una statistica.</p></div>`;
    const pick = pickable(item, s);
    const head = s.limit === 'cap' ? `<div class="socket-head" data-cap="${sockKey(s)}">Fino a ${s.count}</div>`
      : s.count > 1 ? `<div class="socket-head">Scegline ${s.count}</div>` : '';
    return `<div class="socket" data-sock="${sockKey(s)}">${head}
      ${s.plugs.map(p => pick
        ? `<button type="button" class="plug ${p.canRoll ? '' : 'retired'}" title="${esc(p.description || '')}" data-s="${sockKey(s)}" data-h="${p.hash}" aria-pressed="false">${plugBody(p, s)}</button>`
        : `<a class="plug ${p.canRoll ? '' : 'retired'}" href="${defLink(ITEM_TBL, p.hash)}">${plugBody(p, s)}</a>`).join('')}
      ${s.total > s.plugs.length ? `<span class="muted more">+${fmt(s.total - s.plugs.length)} altri</span>` : ''}
    </div>`;
  };
  return item.sockets.map(cat => `<section class="panel"><h3>${esc(cat.category)}</h3>
    <div class="sockets">${cat.sockets.map(socket).join('')}</div></section>`).join('');
}

// Bonus del set di un'armatura (2 e 4 pezzi) e gli altri pezzi del set.
function setBlock(set) {
  return `<section class="panel"><h3>Set · ${esc(set.name)}</h3>
    ${set.perks.map(p => `<div class="plug">${icon(p, 'sm')}<span><b>${fmt(p.count)} pezzi · ${esc(p.name)}</b><small>${esc(p.description)}</small></span></div>`).join('')}
    ${set.compendium ? compendiumText(set.compendium) + COMPENDIUM_CREDIT : ''}
    ${set.items.length ? `<h4>Altri pezzi del set</h4><div class="cards">${set.items.map(card).join('')}</div>` : ''}</section>`;
}

// ---------- Clarity: descrizioni della community ----------
// Testo mostrato così com'è (inglese), con la fonte accanto come chiedono le condizioni d'uso di Clarity.
const CLARITY_CREDIT = `<small class="clarity-credit">Approfondimento della community di <a href="https://d2clarity.com" target="_blank" rel="noopener">Clarity</a>, fonte esterna, in inglese · <a href="https://d2clarity.com/discord" target="_blank" rel="noopener">segnala un errore</a></small>`;

function clarityText(blocks) {
  return `<div class="clarity">${blocks.map(line => line.length && !line.every(l => !l.text)
    ? `<p>${line.map(l => {
      const cls = (l.cls || []).map(c => `cl-${esc(c)}`).join(' ');
      return l.link ? `<a href="${esc(l.link)}" target="_blank" rel="noopener" class="${cls}">${esc(l.text)}</a>` : `<span class="${cls}">${esc(l.text)}</span>`;
    }).join('')}</p>` : '<p class="cl-gap"></p>').join('')}</div>`;
}

function clarityPanel(blocks) {
  return blocks?.length ? `<section class="panel"><h3>Come funziona davvero</h3>${clarityText(blocks)}${CLARITY_CREDIT}</section>` : '';
}

// ---------- il mio Guardiano (accesso con Bungie) ----------
// I dati arrivano da /api/me/profile: il server li legge da Bungie con la sessione e li traduce con il manifest.
let ME = null; // { loginEnabled, https, demo, user }
async function loadMe() {
  try { ME = await api('me'); } catch { ME = null; }
  const a = document.getElementById('account');
  if (a) a.textContent = ME?.user ? ME.user.name.split('#')[0] : ME?.demo ? 'Profilo di prova' : 'Accedi';
  return ME;
}
loadMe();

const ago = (iso) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  const h = Math.round(m / 60), d = Math.round(m / 1440);
  return m < 60 ? `${m} min fa` : m < 1440 ? (h === 1 ? "un'ora fa" : `${h} ore fa`) : d === 1 ? 'ieri' : `${d} giorni fa`;
};
// Link alla pagina dell'oggetto con i plug che hai davvero: il calcolatore li mostra come combinazione scelta.
const rollLink = (it) => defLink(ITEM_TBL, it.hash) + (it.plugs?.length ? `?r=${it.plugs.map(p => `${p.i}:${p.hash}`).join(',')}` : '');
const ownedTitle = (it) => [it.name, it.type, it.power ? `Potere ${it.power}` : '', it.element, it.masterwork ? 'Capolavoro' : '', it.crafted ? 'Forgiata' : ''].filter(Boolean).join(' · ');

function ownedCard(it, opt = {}) {
  const tierColor = it.tierType != null ? TIER_COLORS[it.tierType] : null;
  return `<a class="card owned" href="${rollLink(it)}" title="${esc(ownedTitle(it))}" ${tierColor ? `style="--tier:${tierColor}"` : ''}>
    ${icon(it)}<span class="card-t"><b>${esc(it.name)}</b>
    <small>${esc([it.type, it.power ? `◆ ${it.power}` : '', it.element, it.masterwork ? 'Capolavoro' : '', opt.where].filter(Boolean).join(' · '))}</small>
    ${it.perks?.length ? `<span class="perk-icons">${it.perks.slice(0, opt.perks || 8).map(p => `<img class="ic xs" src="${img(p.icon)}" alt="${esc(p.name)}" title="${esc(p.name)}" loading="lazy">`).join('')}</span>` : ''}</span></a>`;
}

const progressList = (objs) => (objs || []).map(o => {
  const pct = Math.max(0, Math.min(100, (o.progress / (o.total || 1)) * 100));
  return `<div class="obj${o.complete ? ' done' : ''}"><span>${esc(o.label || 'Progresso')}</span><small>${o.percent ? `${Math.round(pct)}%` : `${fmt(o.progress)}/${fmt(o.total)}`}</small><div class="bar"><i style="width:${pct}%"></i></div></div>`;
}).join('');

function pursuitList(list, empty) {
  if (!list.length) return `<div class="empty">${empty}</div>`;
  return `<div class="pursuits">${list.map(p => `<div class="pursuit">
    <a href="${defLink(ITEM_TBL, p.hash)}">${icon(p, 'sm')}<b>${esc(p.name)}</b></a>
    ${p.expires ? `<small class="muted">Scade ${new Date(p.expires).toLocaleString('it-IT', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</small>` : ''}
    ${progressList(p.objectives)}</div>`).join('')}</div>`;
}

function loginPanel(params) {
  const err = params.get('errore');
  const setup = !ME?.loginEnabled ? `<p><b>L'accesso non è ancora configurato su questo server.</b> Servono una chiave API e un'applicazione OAuth di Bungie:
      le istruzioni sono nel README, alla voce "Accesso con Bungie".</p>` : '';
  return `<h1 class="page-title">Il mio Guardiano</h1>
    ${err ? `<div class="error">${esc(err)}</div>` : ''}
    <section class="panel">
      <p>Accedi con il tuo account Bungie per vedere qui i tuoi personaggi: la build che hai addosso, le statistiche, le taglie e le missioni in corso,
        il punteggio dei trionfi e tutto il deposito, con i perk reali di ogni arma.</p>
      <p class="muted">BlueGhost legge solo i dati del tuo profilo: non sposta oggetti e non cambia niente nel gioco. Il database del sito resta consultabile anche senza accesso.</p>
      ${setup}
      ${ME?.loginEnabled ? `<p><a class="btn" href="/auth/login">Accedi con Bungie</a></p>` : ''}
    </section>`;
}

async function loadProfile(refresh) {
  return api(`me/profile${refresh ? '?refresh=1' : ''}`);
}

async function logoutMe() {
  await fetch('/api/me/logout', { method: 'POST' });
  await loadMe();
  location.hash = '#/me';
}

function meHeader(p, active) {
  return `<div class="me-head">
    <h1 class="page-title">${esc(p.name || 'Il mio Guardiano')}</h1>
    ${p.demo ? '<span class="tag">Profilo di prova: dati finti generati dal manifest</span>' : ''}
    <nav class="tabs">
      <a href="#/me" class="${active === 'me' ? 'on' : ''}">Personaggi</a>
      <a href="#/me/deposito" class="${active === 'vault' ? 'on' : ''}">Tutti gli oggetti</a>
    </nav>
    <span class="me-actions">
      <button class="btn-sm" id="meRefresh">Aggiorna</button>
      ${ME?.user ? '<button class="btn-sm" id="meLogout">Esci</button>' : ''}
    </span></div>`;
}
function wireMeHeader() {
  document.getElementById('meRefresh').onclick = async () => { await loadProfile(true); route(); };
  const out = document.getElementById('meLogout');
  if (out) out.onclick = logoutMe;
}

async function viewMe(params) {
  if (!ME) await loadMe();
  if (!ME?.user && !ME?.demo) { $app.innerHTML = loginPanel(params); return; }
  const p = await loadProfile();
  const id = params.get('c') || p.characters[0]?.id;
  const c = p.characters.find(x => x.id === id) || p.characters[0];
  if (!c) { $app.innerHTML = meHeader(p, 'me') + '<div class="empty">Nessun personaggio su questo account.</div>'; wireMeHeader(); return; }
  const hours = Math.round(c.minutesPlayed / 60);
  $app.innerHTML = `${meHeader(p, 'me')}
    <div class="tabs chars">${p.characters.map(x => `<a href="#/me?c=${x.id}" class="${x.id === c.id ? 'on' : ''}">${esc(x.className)} <small>◆ ${x.light}</small></a>`).join('')}</div>
    <section class="char-banner" ${c.emblem ? `style="background-image:url('${img(c.emblem)}')"` : ''}>
      <b>${esc(c.className)}</b> <span>${esc(c.race)}${c.title ? ` · ${esc(c.title)}` : ''}</span>
      <span class="light">◆ ${c.light}</span>
      <small>${fmt(hours)} ore di gioco · ultima volta ${ago(c.lastPlayed)}</small>
    </section>
    <div class="detail-grid">
      <div>
        <section class="panel"><h3>Statistiche</h3>
          <div class="stats">${c.stats.map(s => `<div class="stat"><span>${esc(s.name)}</span><span class="stat-v">${s.value}</span>
            <div class="bar"><i style="width:${Math.min(100, s.value / 2)}%"></i></div></div>`).join('')}</div>
          <p class="muted">Valori del personaggio, con armatura e mod che hai addosso (massimo 200).</p></section>
        <section class="panel"><h3>La build che hai addosso</h3>
          ${c.subclass ? `<h4>Sottoclasse</h4><a class="card owned" href="${rollLink(c.subclass)}">${icon(c.subclass)}<span class="card-t"><b>${esc(c.subclass.name)}</b><small>Apri con i tuoi aspetti e frammenti</small></span></a>
            <div class="plugs-list">${(c.subclass.perks || []).map(x => `<a class="plug" href="${defLink(ITEM_TBL, x.hash)}">${icon(x, 'sm')}<span><b>${esc(x.name)}</b></span></a>`).join('')}</div>` : ''}
          <h4>Armi</h4><div class="cards">${c.weapons.map(w => ownedCard(w)).join('')}</div>
          <h4>Armatura</h4><div class="cards">${c.armor.map(w => ownedCard(w)).join('')}</div>
          ${c.extras.length ? `<h4>Altro equipaggiamento</h4><div class="cards">${c.extras.map(w => ownedCard(w)).join('')}</div>` : ''}
          <p class="muted">Apri un oggetto per vedere i tuoi perk nel calcolatore, con le statistiche che ne risultano.</p>
          <p><a class="btn" href="${builderLinkFor(c)}">Apri questa build nel builder</a></p>
        </section>
        <section class="panel"><h3>Taglie <small class="muted">${c.bounties.length}</small></h3>${pursuitList(c.bounties, 'Nessuna taglia attiva.')}</section>
        <section class="panel"><h3>Missioni e imprese <small class="muted">${c.quests.length}</small></h3>${pursuitList(c.quests, 'Nessuna missione in corso.')}</section>
      </div>
      <aside>
        <section class="panel"><h3>Trionfi</h3>
          <div class="kv"><span>Punteggio attivo</span><b>${fmt(p.triumphs.active ?? 0)}</b><span>Punteggio storico</span><b>${fmt(p.triumphs.legacy ?? 0)}</b><span>Totale</span><b>${fmt(p.triumphs.lifetime ?? 0)}</b></div>
          ${p.triumphs.tracked ? `<h4>Trionfo che stai seguendo</h4><a class="plug" href="${defLink('DestinyRecordDefinition', p.triumphs.tracked.hash)}">${icon(p.triumphs.tracked, 'sm')}<span><b>${esc(p.triumphs.tracked.name)}</b><small>${esc(p.triumphs.tracked.description || '')}</small></span></a>${progressList(p.triumphs.tracked.objectives)}` : ''}
        </section>
        <section class="panel"><h3>Valute</h3>
          <div class="plugs-list">${p.currencies.map(x => `<a class="plug" href="${defLink(ITEM_TBL, x.hash)}">${icon(x, 'sm')}<span><b>${fmt(x.quantity)}</b><small>${esc(x.name)}</small></span></a>`).join('')}</div></section>
        ${c.carried.length ? `<section class="panel"><h3>Nello zaino <small class="muted">${c.carried.length}</small></h3><div class="cards">${c.carried.map(w => ownedCard(w, { perks: 4 })).join('')}</div></section>` : ''}
      </aside>
    </div>`;
  wireMeHeader();
}

// Tutti gli oggetti: deposito + zaini dei personaggi, con ricerca e filtri. Le scelte stanno nell'indirizzo.
const VAULT_KINDS = { armi: 'Armi', armature: 'Armature', altro: 'Altro' };
const kindOf = (it) => it.itemType === 3 ? 'armi' : it.itemType === 2 ? 'armature' : 'altro';
const SLOT_LABEL = { kinetic: 'Cinetiche', energy: 'Energetiche', power: 'Pesanti', helmet: 'Elmi', arms: 'Guanti', chest: 'Corazze', legs: 'Gambali', classItem: 'Oggetti di classe' };

async function viewVault(params) {
  if (!ME) await loadMe();
  if (!ME?.user && !ME?.demo) { $app.innerHTML = loginPanel(params); return; }
  const p = await loadProfile();
  const classNames = Object.fromEntries(p.characters.map(c => [c.classType, c.className]));
  const all = [
    ...p.vault.map(it => ({ ...it, where: 'Deposito' })),
    ...p.characters.flatMap(c => [...c.weapons, ...c.armor].map(it => ({ ...it, where: `${c.className} (equipaggiato)` }))),
    ...p.characters.flatMap(c => c.carried.map(it => ({ ...it, where: c.className }))),
  ];
  const q = (params.get('q') || '').toLowerCase(), kind = params.get('tipo') || '', cls = params.get('classe') || '', tier = params.get('rarita') || '';
  const list = all.filter(it => (!kind || kindOf(it) === kind) && (!cls || String(it.classType) === cls) && (!tier || String(it.tierType) === tier)
    && (!q || [it.name, it.type, it.element, ...(it.perks || []).map(x => x.name)].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.power || 0) - (a.power || 0));
  const groups = Object.entries(SLOT_LABEL).map(([k, label]) => ({ label, rows: list.filter(it => it.slot === k) }))
    .concat([{ label: 'Altro', rows: list.filter(it => !SLOT_LABEL[it.slot]) }]).filter(g => g.rows.length);
  const opt = (v, label, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(label)}</option>`;
  $app.innerHTML = `${meHeader(p, 'vault')}
    <form class="filters" id="vaultForm">
      <input type="search" name="q" value="${esc(params.get('q') || '')}" placeholder="Nome, tipo, elemento o perk (es. Adagio)">
      <select name="tipo">${opt('', 'Tutti i tipi', kind)}${Object.entries(VAULT_KINDS).map(([k, l]) => opt(k, l, kind)).join('')}</select>
      <select name="classe">${opt('', 'Tutte le classi', cls)}${Object.entries(classNames).map(([k, l]) => opt(k, l, cls)).join('')}</select>
      <select name="rarita">${opt('', 'Tutte le rarità', tier)}${opt('6', 'Esotiche', tier)}${opt('5', 'Leggendarie', tier)}</select>
    </form>
    <p class="muted">${fmt(list.length)} oggetti${list.length !== all.length ? ` su ${fmt(all.length)}` : ''}. Il perk cercato trova le armi che ce l'hanno davvero.</p>
    ${groups.map(g => `<h2 class="sec">${esc(g.label)} <small class="muted">${g.rows.length}</small></h2>
      <div class="cards">${g.rows.map(it => ownedCard(it, { where: it.where })).join('')}</div>`).join('') || '<div class="empty">Nessun oggetto con questi filtri.</div>'}`;
  wireMeHeader();
  const f = document.getElementById('vaultForm');
  const apply = () => setParams('/me/deposito', [...new FormData(f)]);
  f.onchange = apply;
  f.onsubmit = (e) => { e.preventDefault(); apply(); };
  let t; f.q.oninput = () => { clearTimeout(t); t = setTimeout(() => { apply(); }, 400); };
}

// ---------- builder ----------
// Tutta la build sta nell'indirizzo (#/b?c=classe&s=sottoclasse&p=plug&x=esotica armatura&w=esotica arma&t=obiettivi),
// così si condivide con un link. "Salva" la tiene anche in questo browser (localStorage).
const BUILD_CLASSES = { 0: 'Titano', 1: 'Cacciatore', 2: 'Stregone' };
const ARMOR_STATS = ['2996146975', '392767087', '1943323491', '1735777505', '144602215', '4244567218'];
const ARMOR_STAT_NAMES = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
const ARMOR_SLOTS = ['helmet', 'arms', 'chest', 'legs', 'classItem'];
const SAVED_KEY = 'bg-builds';
const savedBuilds = () => { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } };

async function profileOrNull() {
  if (!ME) await loadMe();
  if (!ME?.user && !ME?.demo) return null;
  try { return await loadProfile(); } catch { return null; }
}
const ownedArmorOf = (p, cls) => !p ? [] : [
  ...p.vault, ...p.characters.flatMap(c => [...c.armor, ...c.carried]),
].filter(it => it.base && ARMOR_SLOTS.includes(it.slot) && (it.classType === cls || it.classType === 3));
const ownedNames = (p) => new Set(!p ? [] : [...p.vault, ...p.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried])].map(it => it.name));

// Dal profilo: apre nel builder la build che il personaggio ha addosso.
function builderLinkFor(c) {
  const q = new URLSearchParams({ c: c.classType });
  if (c.subclass) {
    q.set('s', c.subclass.hash);
    if (c.subclass.plugs?.length) q.set('p', c.subclass.plugs.map(x => `${x.i}:${x.hash}`).join(','));
  }
  const exo = c.armor.find(a => a.tierType === 6), exw = c.weapons.find(w => w.tierType === 6);
  if (exo) q.set('x', exo.hash);
  if (exw) q.set('w', exw.hash);
  return `#/b?${q}`;
}

/**
 * Ottimizzatore: sceglie un pezzo per slot tra le armature possedute. Le statistiche di ogni pezzo sono quelle di base
 * (senza mod); a queste si aggiungono i bonus dei frammenti e fino a 5 mod da +10 (una per pezzo) per raggiungere gli obiettivi.
 * Ordine: prima i set che raggiungono gli obiettivi con meno mod, poi quelli con più punti totali (fino a 200 per statistica).
 */
function optimizeArmor(pieces, { targets, bonus, exoticName }) {
  const exoticSlot = exoticName ? pieces.find(p => p.name === exoticName)?.slot : null;
  const weight = targets.map(t => (t > 0 ? 1 : 0.15));
  const slots = ARMOR_SLOTS.map(slot => {
    let list = pieces.filter(p => p.slot === slot);
    if (exoticName) list = slot === exoticSlot ? list.filter(p => p.name === exoticName) : list.filter(p => p.tierType !== 6);
    // Via i pezzi dominati: un altro pezzo dello stesso slot (ed entrambi esotici o no) è almeno pari in ogni statistica.
    list = list.filter(a => !list.some(b => b !== a && (b.tierType === 6) === (a.tierType === 6)
      && b.base.every((v, i) => v >= a.base[i]) && b.base.some((v, i) => v > a.base[i])));
    // Al massimo 18 per slot (i più forti sulle statistiche che ti interessano): 18^5 combinazioni restano veloci.
    return list.sort((a, b) => b.base.reduce((s, v, i) => s + v * weight[i], 0) - a.base.reduce((s, v, i) => s + v * weight[i], 0)).slice(0, 18);
  });
  if (slots.some(s => !s.length)) return { results: [], missing: ARMOR_SLOTS.filter((_, i) => !slots[i].length), exoticSlot };
  const best = [];
  const keep = 8;
  const sum = new Array(6);
  const visit = (chosen) => {
    if (chosen.filter(p => p.tierType === 6).length > 1) return;
    for (let i = 0; i < 6; i++) sum[i] = bonus[i];
    for (const p of chosen) for (let i = 0; i < 6; i++) sum[i] += p.base[i];
    let mods = 0;
    const modList = [];
    for (let i = 0; i < 6; i++) {
      const n = Math.ceil(Math.max(0, targets[i] - sum[i]) / 10);
      mods += n;
      for (let k = 0; k < n; k++) modList.push(i);
    }
    const feasible = mods <= 5;
    const final = sum.map((v, i) => v + modList.filter(m => m === i).length * 10);
    const score = (feasible ? 1e6 : 0) - mods * 1e4 + final.reduce((s, v) => s + Math.min(v, 200), 0);
    if (best.length === keep && score <= best[keep - 1].score) return;
    best.push({ score, feasible, mods, modList, final, pieces: [...chosen] });
    best.sort((a, b) => b.score - a.score);
    if (best.length > keep) best.pop();
  };
  const [H, A, C, L, K] = slots;
  for (const h of H) for (const a of A) for (const c of C) for (const l of L) for (const k of K) visit([h, a, c, l, k]);
  return { results: best, missing: [], exoticSlot };
}

function setBonusesOf(pieces) {
  const by = new Map();
  for (const p of pieces) if (p.set) by.set(p.set.hash, { ...p.set, n: (by.get(p.set.hash)?.n || 0) + 1 });
  return [...by.values()].filter(s => s.n >= 2);
}

async function viewBuilder(params) {
  const profile = await profileOrNull();
  const cls = params.has('c') ? Number(params.get('c')) : (profile?.characters[0]?.classType ?? 1);
  const data = await api(`builder?cls=${cls}`);
  const subHash = params.get('s');
  const sub = subHash ? (await api(`def/${ITEM_TBL}/${subHash}`)).item : null;
  if (sub) sub.name = data.subclasses.find(e => e.id === subHash)?.name || '';
  const owned = ownedNames(profile);
  const targets = (params.get('t') || '').split('.').map(Number).concat(Array(6).fill(0)).slice(0, 6).map(v => Math.max(0, Math.min(200, v || 0)));
  const x = data.exoticArmor.find(e => e.id === params.get('x'));
  const w = data.exoticWeapons.find(e => e.id === params.get('w'));
  const saved = savedBuilds();

  const pickList = (list, key, current, filterId) => `<input type="search" class="pick-filter" data-filter="${filterId}" placeholder="Filtra per nome">
    <div class="cards pick-list" id="${filterId}">${list.map(e => `<button type="button" class="card pickable ${current?.id === e.id ? 'sel' : ''}" data-pick="${key}" data-id="${e.id}" data-name="${esc(e.name.toLowerCase())}" style="--tier:${TIER_COLORS[6]}">
      ${icon(e)}<span class="card-t"><b>${esc(e.name)}</b><small>${esc(e.type_name || '')}${owned.has(e.name) ? ' · ce l\'hai' : ''}</small></span></button>`).join('')}</div>`;

  $app.innerHTML = `<h1 class="page-title">Builder</h1>
    <p class="muted">Componi una build: classe, sottoclasse con aspetti e frammenti, esotiche e statistiche che vuoi raggiungere.
      Il builder mostra come i pezzi si alimentano a vicenda e, se hai fatto l'accesso, cerca le armature giuste tra quelle che possiedi.
      Tutto resta nell'indirizzo: copialo per condividere la build.</p>
    ${saved.length ? `<section class="panel"><h3>Le tue build salvate</h3><div class="saved">${saved.map((b, i) => `<span class="saved-b"><a href="#/b?${b.q}">${esc(b.name)}</a>
      <small class="muted">${esc(b.info || '')}</small> <button class="btn-sm" data-del="${i}" title="Elimina dalla lista">×</button></span>`).join('')}</div></section>` : ''}
    <section class="panel"><h3>1 · Classe</h3>
      <div class="tabs">${Object.entries(BUILD_CLASSES).map(([k, l]) => `<a href="#/b?c=${k}" class="${Number(k) === cls ? 'on' : ''}">${l}</a>`).join('')}</div></section>
    <section class="panel"><h3>2 · Sottoclasse</h3>
      <div class="cards">${data.subclasses.map(s => `<a class="card ${s.id === subHash ? 'sel' : ''}" href="#/b?c=${cls}&s=${s.id}${params.get('t') ? `&t=${params.get('t')}` : ''}">${icon(s)}<span class="card-t"><b>${esc(s.name)}</b></span></a>`).join('')}</div>
      ${sub ? `<div id="bSub">${socketBlock(sub)}</div><p id="bFrag" class="muted"></p>` : '<p class="muted">Scegli una sottoclasse per selezionare super, abilità, aspetti e frammenti.</p>'}</section>
    <section class="panel"><h3>3 · Armatura esotica</h3>
      ${x ? `<p>Scelta: <a href="${defLink(ITEM_TBL, x.id)}"><b>${esc(x.name)}</b></a> ${owned.has(x.name) ? '' : profile ? '<span class="tag">non ce l\'hai</span>' : ''} <button class="btn-sm" data-clear="x">Togli</button></p>` : ''}
      ${pickList(data.exoticArmor, 'x', x, 'bExoA')}</section>
    <section class="panel"><h3>4 · Arma esotica</h3>
      ${w ? `<p>Scelta: <a href="${defLink(ITEM_TBL, w.id)}"><b>${esc(w.name)}</b></a> ${owned.has(w.name) ? '' : profile ? '<span class="tag">non ce l\'hai</span>' : ''} <button class="btn-sm" data-clear="w">Togli</button></p>` : ''}
      ${pickList(data.exoticWeapons, 'w', w, 'bExoW')}</section>
    <section class="panel"><h3>5 · Sinergie della build</h3><div id="bSyn"><p class="muted">Scegli sottoclasse ed esotiche per vedere come si collegano.</p></div></section>
    <section class="panel"><h3>6 · Statistiche e armature</h3>
      <p class="muted">Quanto vuoi in ogni statistica (0–200). I frammenti scelti sono già contati; il builder aggiunge fino a 5 mod da +10, una per pezzo.</p>
      <form id="bTargets" class="targets">${ARMOR_STAT_NAMES.map((n, i) => `<label>${n}<input type="number" min="0" max="200" step="10" name="t${i}" value="${targets[i]}"></label>`).join('')}</form>
      ${profile ? `<p><button class="btn" id="bOpt">Trova le armature tra le tue</button></p><div id="bOptOut"></div>`
        : `<p class="muted">Per cercare tra le tue armature <a href="#/me">accedi con Bungie</a>.</p>`}</section>
    <section class="panel"><h3>Salva e condividi</h3>
      <form id="bSave" class="filters"><input name="name" placeholder="Nome della build (es. Cacciatore Vuoto invisibile)" value="${esc(params.get('n') || '')}">
      <button class="btn">Salva in questo browser</button><button type="button" class="btn" id="bCopy">Copia link</button></form></section>`;

  // Stato e indirizzo.
  const state = { c: cls, s: subHash, p: params.get('p') || '', x: x?.id || '', w: w?.id || '', t: targets.join('.') };
  const query = () => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(state)) if (v !== '' && v != null && !(k === 't' && /^0(\.0)*$/.test(v))) q.set(k, v);
    return q.toString();
  };
  const sync = () => history.replaceState(null, '', `#/b?${query()}`);

  // Sottoclasse: stesse regole del calcolatore (i frammenti dipendono dagli slot dati dagli aspetti).
  const sockets = sub ? sub.sockets.flatMap(c => c.sockets).filter(s => pickable(sub, s)) : [];
  const byKey = new Map(sockets.map(s => [sockKey(s), s]));
  const plugOf = new Map(sockets.flatMap(s => s.plugs.map(p => [`${sockKey(s)}:${p.hash}`, p])));
  const groupOf = new Map(sockets.flatMap(s => (s.indexes || [s.index]).map(i => [String(i), sockKey(s)])));
  const sel = new Map();
  if (state.p) for (const part of state.p.split(',')) {
    const [i, hs] = part.split(':'), k = groupOf.get(i);
    if (k) sel.set(k, [...new Set([...(sel.get(k) || []), ...(hs || '').split('.').filter(h => plugOf.has(`${k}:${h}`))])].slice(0, byKey.get(k).count || 1));
  } else for (const s of sockets) if (s.initial) sel.set(sockKey(s), [s.initial]);
  const chosen = () => [...sel.entries()].flatMap(([k, hs]) => hs.map(h => plugOf.get(`${k}:${h}`)).filter(Boolean));
  const capacity = () => chosen().reduce((a, p) => a + (p.cap || 0), 0);
  const maxFor = (s) => s.limit === 'cap' ? Math.min(s.count, capacity()) : (s.count || 1);
  const bonus = () => ARMOR_STATS.map(h => chosen().reduce((a, p) => a + (p.stats?.[h] || 0), 0));

  const renderSub = () => {
    for (const s of sockets) { const k = sockKey(s), l = sel.get(k) || []; if (l.length > maxFor(s)) sel.set(k, l.slice(0, maxFor(s))); }
    document.querySelectorAll('#bSub [data-s][data-h]').forEach(b => {
      const on = (sel.get(b.dataset.s) || []).includes(b.dataset.h);
      b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on);
    });
    for (const s of sockets.filter(s => s.limit === 'cap')) {
      const el = document.querySelector(`#bSub [data-cap="${sockKey(s)}"]`);
      if (el) el.textContent = capacity() ? `${(sel.get(sockKey(s)) || []).length} di ${maxFor(s)} slot (dagli aspetti)` : 'Scegli prima gli aspetti: danno gli slot per i frammenti';
    }
    const b = bonus();
    const fr = document.getElementById('bFrag');
    if (fr) fr.textContent = b.some(Boolean) ? `Effetto sulle statistiche: ${b.map((v, i) => v ? `${ARMOR_STAT_NAMES[i]} ${signed(v)}` : '').filter(Boolean).join(' · ')}` : 'Nessun effetto sulle statistiche con queste scelte.';
    // Indirizzo: indice del primo socket del gruppo e hash scelti.
    state.p = [...sel.entries()].filter(([, hs]) => hs.length).map(([k, hs]) => `${k}:${hs.join('.')}`).join(',');
    sync();
    renderSynergies();
  };
  document.querySelectorAll('#bSub [data-s][data-h]').forEach(b => b.onclick = () => {
    const s = byKey.get(b.dataset.s), k = b.dataset.s, list = [...(sel.get(k) || [])];
    const i = list.indexOf(b.dataset.h);
    if (i >= 0) list.splice(i, 1);
    else if (list.length < maxFor(s)) list.push(b.dataset.h);
    else if (maxFor(s) === 1) list.splice(0, 1, b.dataset.h);
    else return;
    sel.set(k, list);
    renderSub();
  });

  // Sinergie: per ogni parola chiave, chi nella build la genera e chi ne approfitta.
  let synTimer;
  const renderSynergies = () => {
    clearTimeout(synTimer);
    synTimer = setTimeout(async () => {
      const parts = [...chosen().map(p => ({ id: p.hash, name: p.name, from: p.type || 'Sottoclasse' })),
        ...(x ? [{ id: x.id, name: x.name, from: 'Armatura esotica' }] : []), ...(w ? [{ id: w.id, name: w.name, from: 'Arma esotica' }] : [])];
      const box = document.getElementById('bSyn');
      if (!parts.length) return;
      const kws = await api(`kwfor?ids=${parts.map(p => p.id).join(',')}`);
      const by = new Map();
      for (const p of parts) for (const k of kws[p.id] || []) {
        if (!by.has(k.id)) by.set(k.id, { ...k, genera: [], sfrutta: [] });
        for (const r of k.roles) if (!by.get(k.id)[r].some(x => x.name === p.name)) by.get(k.id)[r].push(p);
      }
      const all = [...by.values()];
      const names = (l) => l.map(p => `<b>${esc(p.name)}</b>`).join(', ');
      const works = all.filter(k => k.genera.length && k.sfrutta.some(s => !k.genera.includes(s)));
      const missing = all.filter(k => !k.genera.length && k.sfrutta.length);
      const chip = (k) => kwChip({ ...k, roles: null });
      const unused = all.filter(k => k.genera.length && !k.sfrutta.some(s => !k.genera.includes(s)));
      box.innerHTML = `${works.length ? `<h4>Si alimentano a vicenda</h4><ul class="syn">${works.map(k => `<li>${chip(k)} ${names(k.genera)} la genera; ${names(k.sfrutta.filter(s => !k.genera.includes(s)))} ne approfitta.</li>`).join('')}</ul>` : ''}
        ${missing.length ? `<h4>Manca chi la genera</h4><ul class="syn">${missing.map(k => `<li>${chip(k)} ${names(k.sfrutta)} ne approfitta, ma niente nella build la genera. <a href="#/k/${k.id}">Cosa la genera →</a></li>`).join('')}</ul>` : ''}
        ${unused.length ? `<h4>Generate ma non sfruttate</h4><ul class="syn">${unused.map(k => `<li>${chip(k)} da ${names(k.genera)}. <a href="#/k/${k.id}">Cosa ne approfitta →</a></li>`).join('')}</ul>` : ''}
        ${!all.length ? '<p class="muted">Nessuna parola chiave trovata nei pezzi scelti.</p>' : ''}
        <p class="muted">Collegamenti ricavati dalle descrizioni di Bungie: un aiuto per orientarsi, non una regola del gioco.</p>`;
    }, 250);
  };

  // Esotiche.
  document.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { state[b.dataset.pick] = b.dataset.id; location.hash = `#/b?${query()}`; });
  document.querySelectorAll('[data-clear]').forEach(b => b.onclick = () => { state[b.dataset.clear] = ''; location.hash = `#/b?${query()}`; });
  document.querySelectorAll('.pick-filter').forEach(inp => inp.oninput = () => {
    const q = inp.value.trim().toLowerCase();
    document.querySelectorAll(`#${inp.dataset.filter} [data-name]`).forEach(c => { c.hidden = !!q && !c.dataset.name.includes(q); });
  });

  // Obiettivi e ottimizzatore.
  const tf = document.getElementById('bTargets');
  tf.oninput = () => { state.t = ARMOR_STAT_NAMES.map((_, i) => Math.max(0, Math.min(200, Number(tf[`t${i}`].value) || 0))).join('.'); sync(); };
  const optBtn = document.getElementById('bOpt');
  if (optBtn) optBtn.onclick = () => {
    const out = document.getElementById('bOptOut');
    const t = state.t.split('.').map(Number);
    const pieces = ownedArmorOf(profile, cls);
    const started = performance.now();
    const { results, missing, exoticSlot } = optimizeArmor(pieces, { targets: t, bonus: bonus(), exoticName: x?.name });
    const ms = Math.round(performance.now() - started);
    if (x && !exoticSlot) out.innerHTML = `<p class="muted">Non hai ${esc(x.name)}: cerco senza esotica obbligata.</p>`;
    else out.innerHTML = '';
    if (missing.length) { out.innerHTML += `<div class="empty">Ti mancano pezzi per: ${missing.map(s => SLOT_LABEL[s]).join(', ')}.</div>`; return; }
    out.innerHTML += `<p class="muted">${fmt(pieces.length)} armature di questa classe esaminate in ${ms} ms.
      ${results[0]?.feasible ? '' : '<b>Nessuna combinazione arriva a tutti gli obiettivi: ecco le più vicine.</b>'}</p>
      ${results.map((r, n) => `<div class="opt-set"><h4>Set ${n + 1} ${r.feasible ? `· ${r.mods ? `${r.mods} mod` : 'senza mod'}` : `· mancano ${r.mods - 5} mod oltre le 5`}</h4>
        <div class="cards">${r.pieces.map(p => ownedCard(p, { where: p.base.map((v, i) => v ? `${ARMOR_STAT_NAMES[i]} ${v}` : '').filter(Boolean).join(' ') })).join('')}</div>
        <div class="opt-stats">${r.final.map((v, i) => `<span class="${v < t[i] ? 'low' : ''}"><small>${ARMOR_STAT_NAMES[i]}</small><b>${v}</b></span>`).join('')}</div>
        ${r.modList.length ? `<p class="muted">Mod: ${Object.entries(r.modList.reduce((a, i) => ({ ...a, [i]: (a[i] || 0) + 1 }), {})).map(([i, n]) => `${n} × ${ARMOR_STAT_NAMES[i]} +10`).join(', ')}.</p>` : ''}
        ${setBonusesOf(r.pieces).map(s => `<p class="muted">Set ${esc(s.name)}: ${s.n} pezzi${s.n >= 4 ? ' (bonus da 2 e da 4)' : ' (bonus da 2)'}.</p>`).join('')}</div>`).join('')}`;
  };

  // Salva e condividi.
  document.getElementById('bSave').onsubmit = (e) => {
    e.preventDefault();
    const name = e.target.name.value.trim() || `${BUILD_CLASSES[cls]} · ${sub?.name || 'senza sottoclasse'}`;
    const list = savedBuilds().filter(b => b.name !== name);
    list.unshift({ name, q: query(), info: [BUILD_CLASSES[cls], sub?.name, x?.name, w?.name].filter(Boolean).join(' · '), at: Date.now() });
    localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 50)));
    route();
  };
  document.getElementById('bCopy').onclick = async (e) => {
    await navigator.clipboard?.writeText(location.href).catch(() => {});
    e.target.textContent = 'Link copiato';
  };
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const list = savedBuilds(); list.splice(Number(b.dataset.del), 1);
    localStorage.setItem(SAVED_KEY, JSON.stringify(list)); route();
  });

  if (sub) renderSub(); else renderSynergies();
}

// ---------- Destiny Data Compendium ----------
// Foglio della community senza licenza: il server lo carica solo in locale (COMPENDIUM=1) finché l'autore non dà il permesso.
const COMPENDIUM_CREDIT = `<small class="clarity-credit">Dati della community dal <a href="https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4" target="_blank" rel="noopener">Destiny Data Compendium</a>, fonte esterna, in inglese · solo in sviluppo locale</small>`;
const compendiumText = (entries) => entries.map(e => `<div class="compendium">${entries.length > 1 ? `<b>${esc(e.name)}</b> <small class="muted">${esc(e.tab)}</small>` : ''}<p>${esc(e.text)}</p></div>`).join('');
const compendiumPanel = (entries) => entries?.length ? `<section class="panel"><h3>I numeri della community</h3>${compendiumText(entries)}${COMPENDIUM_CREDIT}</section>` : '';

// ---------- parole chiave e sinergie ----------
const ELEMENTS = { arco: 'Arco', solare: 'Solare', vuoto: 'Vuoto', stasi: 'Stasi', telascura: 'Telascura', prismatico: 'Prismatico' };
const kwChip = (k) => `<a class="tag kw kw-${esc(k.element || 'neutro')}" href="#/k/${k.id}"
  title="${k.roles ? (k.roles.includes('genera') ? 'La genera' : 'Ne approfitta') : ''}">${esc(k.label)}${k.roles ? ` <small>${k.roles.includes('genera') && k.roles.includes('sfrutta') ? 'genera e sfrutta' : k.roles.includes('genera') ? 'genera' : 'sfrutta'}</small>` : ''}</a>`;

async function viewKeywords() {
  const list = await api('keywords');
  const groups = [...Object.keys(ELEMENTS), null].map(el => ({ el, items: list.filter(k => k.element === el && k.count) })).filter(g => g.items.length);
  $app.innerHTML = `<h1 class="page-title">Sinergie</h1>
    <p class="muted">Le parole chiave del gioco: per ognuna, cosa la genera e cosa ne approfitta tra aspetti, frammenti, abilità, esotiche, perk delle armi, mod e artefatto.
      Il collegamento è ricavato in automatico dalle descrizioni di Bungie: è un aiuto per orientarsi, non una regola del gioco.</p>
    ${groups.map(g => `<h2 class="sec">${esc(g.el ? ELEMENTS[g.el] : 'Generali')}</h2>
      <div class="tags">${g.items.map(k => `${kwChip(k).replace('</a>', ` <small>${fmt(k.count)}</small></a>`)}`).join('')}</div>`).join('')}`;
}

async function viewKeyword(id) {
  const k = await api(`keyword/${encodeURIComponent(id)}`);
  const col = (title, hint, groups) => `<section class="panel"><h3>${title}</h3><p class="muted">${hint}</p>
    ${groups.length ? groups.map(g => `<h4>${esc(g.label)} <small class="muted">${fmt(g.rows.length)}</small></h4>
      <div class="cards">${g.rows.map(card).join('')}</div>`).join('') : '<div class="empty">Nessuna voce.</div>'}</section>`;
  $app.innerHTML = `<div class="crumbs"><a href="#/k">Sinergie</a>${k.element ? ` › ${esc(ELEMENTS[k.element] || k.element)}` : ''}</div>
    <h1 class="page-title">${esc(k.label)}</h1>
    <div class="kw-cols">
      ${col('Cosa la genera', `Aspetti, frammenti, abilità, esotiche, perk e mod che applicano o creano ${esc(k.label)}.`, k.genera)}
      ${col('Cosa ne approfitta', `Cosa si attiva o diventa più forte grazie a ${esc(k.label)}.`, k.sfrutta)}
    </div>`;
}

// ---------- calcolatore ----------
// Come il gioco: valore interno dell'arma + valori dei plug scelti, poi conversione con la tabella del gruppo di statistiche.
function interpolate(points, v) {
  if (!points?.length) return v;
  if (v <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [v1, w1] = points[i];
    if (v <= v1) {
      const [v0, w0] = points[i - 1];
      return Math.round(w0 + (v - v0) * (w1 - w0) / (v1 - v0));
    }
  }
  return points.at(-1)[1];
}

function calcPanel(item) {
  const head = `<h3>Statistiche <label class="b-switch calc-enh" hidden><input type="checkbox" id="calcEnh"><i></i>Perk migliorati</label></h3>`;
  if (item.calc.kind === 'interp') return `<section class="panel" id="calcStats">${head}<div class="stats">${item.stats.map(s => `
    <div class="stat" title="${esc(s.description)}" data-stat="${s.hash}"><span class="stat-n">${esc(s.name)}</span>
    ${s.bar ? `<span class="bar"><i style="width:${Math.min(100, (s.value / (s.max || 100)) * 100)}%"></i></span>` : '<span></span>'}
    <span class="stat-v">${fmt(s.value)}</span></div>`).join('')}</div></section>`;
  return `<section class="panel" id="calcStats">${head}<p class="muted" id="calcSum">Scegli i plug qui sotto per vedere come cambiano le statistiche.</p></section>`;
}

// Tempo di tensione e tempo di carica: più bassi sono, meglio è.
const LOWER_IS_BETTER = new Set(['447667954', '2961396640']);

function wireCalc(item, base, params) {
  const sockets = item.sockets.flatMap(c => c.sockets).filter(s => pickable(item, s));
  const byKey = new Map(sockets.map(s => [sockKey(s), s]));
  const plugOf = new Map(sockets.flatMap(s => s.plugs.map(p => [`${sockKey(s)}:${p.hash}`, p])));
  const enhBox = document.getElementById('calcEnh');
  if (sockets.some(s => s.plugs.some(p => p.enhanced))) enhBox.closest('label').hidden = false;

  // Scelte: dall'indirizzo (?r=socket:hash.hash,…) se c'è, altrimenti i plug di serie.
  const sel = new Map();
  const fromUrl = params.get('r');
  // Un indice che fa parte di un gruppo di socket uguali (es. frammenti) conta per il gruppo: così funzionano anche i link dal profilo.
  const groupOf = new Map(sockets.flatMap(s => (s.indexes || [s.index]).map(i => [String(i), sockKey(s)])));
  if (fromUrl) for (const part of fromUrl.split(',')) {
    const [i, hs] = part.split(':'), k = groupOf.get(i);
    if (k) sel.set(k, [...(sel.get(k) || []), ...(hs || '').split('.').filter(h => plugOf.has(`${k}:${h}`))].slice(0, byKey.get(k).count || 1));
  } else for (const s of sockets) if (s.initial) sel.set(sockKey(s), [s.initial]);
  enhBox.checked = params.get('e') === '1';

  const chosen = () => [...sel.entries()].flatMap(([k, hs]) => hs.map(h => plugOf.get(`${k}:${h}`)).filter(Boolean));
  const statsOf = (p) => (enhBox.checked && p.enhanced?.stats) || p.stats || {};
  // Frammenti: tanti quanti gli slot dati dagli aspetti scelti.
  const capacity = () => chosen().reduce((a, p) => a + (p.cap || 0), 0);
  const maxFor = (s) => s.limit === 'cap' ? Math.min(s.count, capacity()) : (s.count || 1);

  const render = () => {
    for (const s of sockets) {
      const k = sockKey(s), list = sel.get(k) || [];
      if (list.length > maxFor(s)) sel.set(k, list.slice(0, maxFor(s)));
    }
    const picked = chosen();
    const totals = {};
    for (const p of picked) for (const [h, v] of Object.entries(statsOf(p))) totals[h] = (totals[h] || 0) + v;

    document.querySelectorAll('[data-s][data-h]').forEach(b => {
      const on = (sel.get(b.dataset.s) || []).includes(b.dataset.h);
      b.classList.toggle('sel', on);
      b.setAttribute('aria-pressed', on);
    });
    for (const s of sockets.filter(s => s.limit === 'cap')) {
      const el = document.querySelector(`[data-cap="${sockKey(s)}"]`);
      if (el) el.textContent = capacity() ? `${(sel.get(sockKey(s)) || []).length} di ${maxFor(s)} slot (dagli aspetti)` : 'Scegli prima gli aspetti: danno gli slot per i frammenti';
    }

    if (item.calc.kind === 'interp') {
      for (const s of item.stats) {
        const row = document.querySelector(`[data-stat="${s.hash}"]`);
        if (!row) continue;
        const c = item.calc.stats[s.hash] || {}, add = totals[s.hash] || 0;
        const value = c.invest == null ? (add ? interpolate(c.points, add) : s.value) : interpolate(c.points, c.invest + add);
        const delta = value - s.value;
        row.querySelector('.stat-v').innerHTML = `${fmt(value)}${delta ? ` <small class="delta ${(delta > 0) !== LOWER_IS_BETTER.has(String(s.hash)) ? 'up' : 'down'}">${signed(delta)}</small>` : ''}`;
        const bar = row.querySelector('.bar i');
        if (bar) {
          const pct = (v) => Math.max(0, Math.min(100, (v / (s.max || 100)) * 100));
          bar.style.width = `${pct(value)}%`;
          const box = bar.parentElement;
          box.classList.toggle('up', delta > 0); box.classList.toggle('down', delta < 0);
          box.style.setProperty('--from', `${pct(Math.min(value, s.value))}%`);
          box.style.setProperty('--len', `${Math.abs(pct(value) - pct(s.value))}%`);
        }
      }
    } else {
      const parts = Object.entries(totals).filter(([, v]) => v).map(([h, v]) => `<b>${esc(item.statNames[h] || h)}</b> ${signed(v)}`);
      document.getElementById('calcSum').innerHTML = parts.length ? parts.join(' · ') : 'Nessun effetto sulle statistiche con questi plug.';
    }

    const box = document.getElementById('calcPicked');
    if (box) box.innerHTML = picked.length ? `<h3>La tua combinazione</h3><div class="plugs-list">${picked.map(p => {
      const h = enhBox.checked && p.enhanced ? p.enhanced.hash : p.hash;
      return `<article class="pick"><a class="plug" href="${defLink(ITEM_TBL, h)}">${icon(p, 'sm')}<span><b>${esc(p.name)}${enhBox.checked && p.enhanced ? ' (migliorato)' : ''}</b>
        <small>${esc(p.type || '')}${Object.keys(statsOf(p)).length ? ' · ' + Object.entries(statsOf(p)).map(([s, v]) => `${esc(item.statNames[s] || s)} ${signed(v)}`).join(', ') : ''}</small>
        ${(enhBox.checked && p.enhanced?.description) || p.description ? `<small>${esc((enhBox.checked && p.enhanced?.description) || p.description)}</small>` : ''}</span></a>
        ${(enhBox.checked && p.enhanced?.clarity) || p.clarity ? clarityText((enhBox.checked && p.enhanced?.clarity) || p.clarity) : ''}
        ${p.compendium ? compendiumText(p.compendium) : ''}</article>`;
    }).join('')}</div>${picked.some(p => p.clarity) ? CLARITY_CREDIT : ''}${picked.some(p => p.compendium) ? COMPENDIUM_CREDIT : ''}` : '';
    box?.toggleAttribute('hidden', !picked.length);

    // L'indirizzo tiene la combinazione, così si può condividere.
    const q = new URLSearchParams();
    const r = [...sel.entries()].filter(([, hs]) => hs.length).map(([k, hs]) => `${k}:${hs.join('.')}`).join(',');
    if (r) q.set('r', r);
    if (enhBox.checked) q.set('e', '1');
    history.replaceState(null, '', `#${base}${q.toString() ? '?' + q : ''}`);
  };

  document.querySelectorAll('[data-s][data-h]').forEach(b => b.onclick = () => {
    const s = byKey.get(b.dataset.s), k = b.dataset.s, list = [...(sel.get(k) || [])];
    const i = list.indexOf(b.dataset.h);
    if (i >= 0) list.splice(i, 1);
    else if (list.length < maxFor(s)) list.push(b.dataset.h);
    else if (maxFor(s) === 1) list.splice(0, 1, b.dataset.h);
    else return;
    sel.set(k, list);
    render();
  });
  enhBox.onchange = render;
  render();
}

// Titoli dei gruppi "dove compare" in base alla tabella che cita la definizione.
const USED_BY_TITLES = {
  DestinyVendorDefinition: 'Venduto o offerto da',
  DestinyActivityDefinition: 'Nelle attività',
  DestinyCollectibleDefinition: 'Collezionabili',
  DestinyRecordDefinition: 'Trionfi e record',
  DestinyInventoryItemDefinition: 'Citato da oggetti',
  DestinyPresentationNodeDefinition: 'Nei nodi di presentazione',
  DestinyMilestoneDefinition: 'Traguardi',
  DestinyPlugSetDefinition: 'Nei set di plug',
  DestinyObjectiveDefinition: 'Obiettivi',
  DestinySeasonDefinition: 'Stagioni',
  DestinySeasonPassDefinition: 'Pass stagionali',
  DestinyEventCardDefinition: 'Carte evento',
};

async function loadUsedBy(tbl, id, limit) {
  const box = document.getElementById('usedBy');
  if (!box) return;
  let data;
  try { data = await api(`usedby/${tbl}/${id}?limit=${limit}`); } catch { return; }
  if (!document.body.contains(box)) return;
  const more = (shown, total) => total > shown
    ? `<button class="more-btn" data-more>Mostra tutti (${fmt(total)})</button>` : '';
  const parts = [];
  if (data.rollsOn) {
    const r = data.rollsOn;
    parts.push(`<section class="panel"><h3>Può comparire su <small class="muted">${fmt(r.total)} oggetti · tramite ${r.plugSets} set di plug</small></h3>
      <div class="cards">${r.rows.map(card).join('')}</div>
      ${more(r.rows.length, r.total)}</section>`);
  }
  if (data.groups.length) {
    parts.push(`<section class="panel"><h3>Dove compare</h3>${data.groups.map(g => `
      <div class="ub-group"><h4>${esc(USED_BY_TITLES[g.tbl] || `In ${tableInfo(g.tbl).label}`)}
        <small class="muted">${fmt(g.total)}${DEV ? ` · ${g.keys.map(k => `<span class="mono">${esc(k)}</span>`).join(', ')}` : ''}</small></h4>
        <div class="cards">${g.rows.map(card).join('')}</div>${more(g.rows.length, g.total)}</div>`).join('')}</section>`);
  }
  box.innerHTML = parts.join('') || '';
  box.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { b.textContent = 'Caricamento…'; loadUsedBy(tbl, id, 1000); });
}

function detailCrumbs(tbl, data, S) {
  const info = tableInfo(tbl);
  const sec = data.item?.section;
  if (sec) {
    const s = S.sections[sec[0]], t = s.tabs.find(x => x.id === sec[1]);
    return `<a href="#/s/${sec[0]}">${esc(s.label)}</a>${t && s.tabs.length > 1 ? ` › <a href="#/s/${sec[0]}?tab=${t.id}">${esc(t.label)}</a>` : ''}`;
  }
  if (data.activity) return `<a href="#/s/attivita">Attività</a>${data.activity.type?.name ? ` › <a href="#/s/attivita?typeName=${encodeURIComponent(data.activity.type.name)}">${esc(data.activity.type.name)}</a>` : ''}`;
  if (data.crumbs?.length) return data.crumbs.map((c, i) => `<a href="${i === 0 ? treeLinkForRoot(c.hash, S) : `#/n/${c.hash}`}">${esc(c.name)}</a>`).join(' › ');
  return DEV ? `<a href="#/tables">Tabelle</a> › <a href="#/table/${tbl}">${esc(info.label)}</a>` : esc(info.label);
}

function variantsBlock(list, title, wide) {
  if (!list?.length) return '';
  const visible = list.filter(v => !v.redacted);
  if (!visible.length) return '';
  return `<section class="panel"><h3>${title} <small class="muted">${visible.length}</small></h3>
    <div class="cards ${wide ? 'wide' : ''}">${visible.map(v => card(v, { wide })).join('')}</div></section>`;
}

function activityBlock(a) {
  const rows = [];
  if (a.type?.name) rows.push(`<dt>Tipo</dt><dd>${esc(a.type.name)}</dd>`);
  if (a.destination?.name) rows.push(`<dt>Destinazione</dt><dd><a href="${defLink('DestinyDestinationDefinition', a.destination.id)}">${esc(a.destination.name)}</a></dd>`);
  if (a.place?.name && a.place.name !== a.destination?.name) rows.push(`<dt>Luogo</dt><dd><a href="${defLink('DestinyPlaceDefinition', a.place.id)}">${esc(a.place.name)}</a></dd>`);
  return `${rows.length ? `<section class="panel"><h3>Attività</h3><dl>${rows.join('')}</dl></section>` : ''}
    ${a.modifiers.length ? `<section class="panel"><h3>Modificatori</h3><div class="plugs-list">${a.modifiers.map(m => `<a class="plug" href="${defLink('DestinyActivityModifierDefinition', m.id)}">${icon(m, 'sm')}<span><b>${esc(m.name)}</b><small>${esc(m.description)}</small></span></a>`).join('')}</div></section>` : ''}
    ${a.rewards.length ? `<section class="panel"><h3>Ricompense</h3><div class="cards">${a.rewards.map(card).join('')}</div></section>` : ''}`;
}

function recordBlock(r) {
  return `${r.title ? `<section class="panel"><h3>Titolo</h3><div class="badge title big">${esc(r.title)}</div></section>` : ''}
    ${r.objectives.length ? `<section class="panel"><h3>Obiettivi${r.score ? ` <small class="muted">${fmt(r.score)} punti trionfo</small>` : ''}</h3>
      <ul class="objectives">${r.objectives.map(o => `<li><span>${esc(o.text || 'Completa')}</span><b>${fmt(o.value)}</b></li>`).join('')}</ul></section>` : ''}
    ${r.rewards.length ? `<section class="panel"><h3>Ricompense</h3><div class="cards">${r.rewards.map(card).join('')}</div></section>` : ''}`;
}

// ---------- scheda arma ----------
// Immagine dell'arma in testa, perk a colonne come nel gioco, statistiche sempre visibili a lato mentre si scelgono.
const SOCKETS_PERKS = '4241085061', SOCKETS_INTRINSIC = '3956125808', SOCKETS_COSMETIC = '2048875504';

function weaponSockets(item) {
  const plug = (p, s, tile) => {
    const notes = [p.tiered ? 'Tutti i livelli' : '', p.canRoll ? '' : 'Non più ottenibile'].filter(Boolean).join(' · ');
    const body = `${icon(p, 'sm')}<span><b>${esc(p.name)}</b>${notes ? `<small>${notes}</small>` : ''}</span>${p.enhanced ? '<i class="wp-enh" title="Ha una versione migliorata"></i>' : ''}`;
    const cls = `wp-plug ${tile ? 'tile' : ''} ${p.canRoll ? '' : 'retired'}`;
    return pickable(item, s)
      ? `<button type="button" class="${cls}" title="${esc(p.description || '')}" data-s="${sockKey(s)}" data-h="${p.hash}" aria-pressed="false">${body}</button>`
      : `<a class="${cls}" href="${defLink(ITEM_TBL, p.hash)}" title="${esc(p.description || '')}">${body}</a>`;
  };
  const more = (s) => s.total > s.plugs.length ? `<p class="muted wp-more">e altri ${fmt(s.total - s.plugs.length)}</p>` : '';
  const kind = (s) => { const t = new Set(s.plugs.map(p => p.type)); return t.size === 1 ? [...t][0] : s.label; };
  const PICKED = '<section class="panel" id="calcPicked" hidden></section>';
  // Nel manifest i nomi delle categorie sono tutti maiuscoli.
  const title = (cat) => { const t = String(cat.category || '').toLocaleLowerCase('it'); return esc(t.charAt(0).toLocaleUpperCase('it') + t.slice(1)); };
  // Telaio, perk, spiegazione dei perk scelti, modifiche e per ultima l'estetica.
  const rank = (c) => [SOCKETS_INTRINSIC, SOCKETS_PERKS].indexOf(String(c.categoryHash)) + 1 || (String(c.categoryHash) === SOCKETS_COSMETIC ? 4 : 3);
  const out = [...item.sockets].sort((a, b) => rank(a) - rank(b)).map(cat => {
    const h = String(cat.categoryHash), sockets = cat.sockets.filter(s => s.plugs?.length);
    if (!sockets.length) return '';
    if (h === SOCKETS_INTRINSIC) return `<section class="panel wp-frame"><h3>${title(cat)}</h3>
      ${sockets.flatMap(s => s.plugs.map(p => `<div class="wp-intr">${plug(p, s)}${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>`)).join('')}</section>`;
    if (h === SOCKETS_PERKS) return `<section class="panel"><h3>${title(cat)}</h3>
      <div class="wp-cols">${sockets.map(s => `<div class="wp-col"><h4>${esc(kind(s) || '')}</h4>${s.plugs.map(p => plug(p, s)).join('')}${more(s)}</div>`).join('')}</div></section>${PICKED}`;
    return `<section class="panel"><h3>${title(cat)}</h3>
      ${sockets.map(s => `<div class="wp-tiles">${s.plugs.map(p => plug(p, s, true)).join('')}</div>${more(s)}`).join('')}</section>`;
  }).join('');
  return out.includes(PICKED) ? out : out + PICKED;
}

function weaponStats(item) {
  const attr = (s) => `title="${esc(s.description)}" data-stat="${s.hash}"`;
  const nums = item.stats.filter(s => !s.bar), bars = item.stats.filter(s => s.bar);
  return `<section class="wp-stats" id="calcStats"><h3>Statistiche <label class="b-switch calc-enh" hidden><input type="checkbox" id="calcEnh"><i></i>Perk migliorati</label></h3>
    ${nums.length ? `<div class="wp-nums">${nums.map(s => `<div ${attr(s)}><span class="stat-v">${fmt(s.value)}</span><span>${esc(s.name)}</span></div>`).join('')}</div>` : ''}
    <div class="wp-bars">${bars.map(s => `<div class="stat" ${attr(s)}><span class="stat-n">${esc(s.name)}</span>
      <span class="bar"><i style="width:${Math.min(100, (s.value / (s.max || 100)) * 100)}%"></i></span><span class="stat-v">${fmt(s.value)}</span></div>`).join('')}</div></section>`;
}

async function weaponPage(id, { def, item, refs }, params) {
  const dp = def.displayProperties || {}, tier = def.inventory?.tierType, type = def.itemTypeDisplayName || 'Arma';
  const dmg = item.damageType, el = ELEMENT_COLORS[dmg?.id ?? dmg?.hash ?? def.defaultDamageTypeHash] || '#dfe8f3';
  const facts = [
    dmg?.name && `<span class="wp-el">${dmg.icon ? `<img src="${img(dmg.icon)}" alt="" width="22" height="22">` : ''}${esc(dmg.name)}</span>`,
    def.inventory?.tierTypeName && `<span class="wp-tier">${esc(def.inventory.tierTypeName)}</span>`,
    def.equippingBlock?.ammoType && AMMO[def.equippingBlock.ammoType] && `<span>Munizioni ${AMMO[def.equippingBlock.ammoType].toLowerCase()}</span>`,
    item.breakerType?.name && `<span>${esc(item.breakerType.name)}</span>`,
    item.season?.name && `<span>${esc(item.season.name)}</span>`,
  ].filter(Boolean);
  const src = item.collectible?.source;
  $app.innerHTML = `<div class="wp" style="--tier:${TIER_COLORS[tier] || 'var(--line2)'};--el:${el}">
    <header class="wp-hero">
      ${def.screenshot ? `<img class="wp-art" src="${img(def.screenshot)}" alt="">` : ''}
      <div class="wp-hero-in">
        <div class="crumbs"><a href="#/s/armi">Armi</a> › <a href="#/s/armi?tab=armi&typeName=${encodeURIComponent(type)}">${esc(type)}</a></div>
        <div class="wp-title">
          ${dp.icon ? `<img class="wp-ic" src="${img(dp.icon)}" alt="" width="84" height="84">` : ''}
          <div><h1>${esc(dp.name || `#${id}`)}</h1><p>${esc(type)}</p></div>
        </div>
        <div class="wp-facts">${facts.join('')}</div>
        ${def.flavorText ? `<p class="wp-flavor">${esc(def.flavorText)}</p>` : ''}
        ${src ? `<a class="wp-src" href="${defLink('DestinyCollectibleDefinition', item.collectible.hash)}">${esc(src)}</a>` : ''}
      </div>
    </header>
    <div class="wp-grid">
      <aside class="wp-side"><div>${weaponStats(item)}
        ${item.keywords?.length ? `<section class="wp-kw"><h3>Sinergie</h3><div class="tags">${item.keywords.map(kwChip).join('')}</div></section>` : ''}</div>
      </aside>
      <div class="wp-main">
        ${weaponSockets(item)}
        ${clarityPanel(item.clarity)}
        ${compendiumPanel(item.compendium)}
        ${item.perks?.length ? `<section class="panel"><h3>Perk intrinseci</h3>${item.perks.map(p => `<a class="plug" href="${defLink('DestinySandboxPerkDefinition', p.id)}">${icon(p, 'sm')}<span><b>${esc(p.name)}</b><small>${esc(p.description)}</small></span></a>`).join('')}</section>` : ''}
        ${item.lore ? `<section class="panel"><h3><a href="${defLink('DestinyLoreDefinition', item.lore.hash)}">Lore</a></h3>${item.lore.subtitle ? `<p class="muted">${esc(item.lore.subtitle)}</p>` : ''}<p class="lore">${esc(item.lore.text)}</p></section>` : ''}
        ${variantsBlock(item.variants, 'Altre versioni')}
        <div id="usedBy"></div>
        ${item.categories?.length ? `<section class="panel"><h3>Categorie</h3><div class="tags">${item.categories.map(c => `<a class="tag" href="${defLink('DestinyItemCategoryDefinition', c.id)}">${esc(c.name || c.id)}</a>`).join('')}</div></section>` : ''}
        <section class="panel" id="sameHash" hidden></section>
        ${DEV ? `<section class="panel"><h3>Tutti i dati <small class="muted">hash ${esc(id)}</small></h3><div class="json">${jsonTree(def, refs)}</div></section>` : ''}
      </div>
    </div></div>`;
  wireCalc(item, `/d/${ITEM_TBL}/${id}`, params);
  loadUsedBy(ITEM_TBL, id, 60);
  // Voci collegate: senza nome (icone, schemi interni) servono solo a chi sviluppa; il lore è già nella pagina.
  const same = (await api(`lookup/${id}`)).filter(e => e.tbl !== ITEM_TBL && (DEV || (e.name && !(item.lore && e.tbl === 'DestinyLoreDefinition'))));
  const box = document.getElementById('sameHash');
  if (same.length && box) { box.hidden = false; box.innerHTML = `<h3>Voci collegate</h3><div class="cards">${same.map(card).join('')}</div>`; }
}

async function viewDetail(tbl, id, params = new URLSearchParams()) {
  const data = await api(`def/${tbl}/${id}`);
  const { def, refs, item, activity, record } = data;
  const S = await getSections();
  const dp = def.displayProperties || {};
  const info = tableInfo(tbl);
  const name = (activity && def.originalDisplayProperties?.name && activity.variants.length ? dp.name : null) || dp.name || def.progressDescription || def.statName || def.title || `#${id}`;
  const tier = def.inventory?.tierType;
  const banner = def.screenshot || def.pgcrImage || def.secondarySpecial || def.backgroundImagePath || def.secondaryIcon;
  const facts = [];
  if (def.itemTypeAndTierDisplayName) facts.push(def.itemTypeAndTierDisplayName);
  if (item?.damageType?.name) facts.push(`${item.damageType.icon ? `<img class="inline-ic" src="${img(item.damageType.icon)}" alt="">` : ''}${esc(item.damageType.name)}`);
  if (def.equippingBlock?.ammoType) facts.push(`Munizioni ${AMMO[def.equippingBlock.ammoType] || ''}`);
  if (def.classType != null && def.classType !== 3 && tbl === ITEM_TBL) facts.push(CLASSES[def.classType]);
  if (item?.breakerType?.name) facts.push(esc(item.breakerType.name));
  if (item?.season?.name) facts.push(esc(item.season.name));

  if (item?.section?.[0] === 'armi' && item.calc?.kind === 'interp') return weaponPage(id, data, params);

  $app.innerHTML = `
    <div class="crumbs">${detailCrumbs(tbl, data, S)}</div>
    <section class="detail-head" style="${tier != null ? `--tier:${TIER_COLORS[tier]};` : ''}${banner ? `--banner:url('${img(banner)}')` : ''}">
      ${dp.icon || def.iconPath ? `<img class="big-ic" src="${img(dp.icon || def.iconPath)}" alt="">` : ''}
      <div>
        <h1>${esc(name)}</h1>
        <div class="sub">${esc(def.itemTypeDisplayName || info.label)}${def.inventory?.tierTypeName ? ` · ${esc(def.inventory.tierTypeName)}` : ''}</div>
        ${facts.length ? `<div class="facts">${facts.map(f => `<span>${f}</span>`).join('')}</div>` : ''}
        ${def.flavorText ? `<p class="flavor">${esc(def.flavorText)}</p>` : ''}
        ${dp.description ? `<p class="desc">${esc(dp.description)}</p>` : ''}
      </div>
    </section>
    <div class="detail-grid">
      <div class="col-main">
        ${activity ? activityBlock(activity) : ''}
        ${record ? recordBlock(record) : ''}
        ${item && item.calc?.kind !== 'interp' && item.stats.some(s => s.value) ? statBlock(item.stats) : ''}
        ${clarityPanel(item?.clarity)}
        ${compendiumPanel(item?.compendium)}
        ${item?.calc ? calcPanel(item) : ''}
        ${item?.perks?.length ? `<section class="panel"><h3>Perk intrinseci</h3>${item.perks.map(p => `<a class="plug" href="${defLink('DestinySandboxPerkDefinition', p.id)}">${icon(p, 'sm')}<span><b>${esc(p.name)}</b><small>${esc(p.description)}</small></span></a>`).join('')}</section>` : ''}
        ${item?.set ? setBlock(item.set) : ''}
        ${item ? socketBlock(item) : ''}
        ${item?.calc ? '<section class="panel" id="calcPicked" hidden></section>' : ''}
        ${item?.lore ? `<section class="panel"><h3>Lore · <a href="${defLink('DestinyLoreDefinition', item.lore.hash)}">${esc(item.lore.name || '')}</a></h3>${item.lore.subtitle ? `<p class="muted">${esc(item.lore.subtitle)}</p>` : ''}<p class="lore">${esc(item.lore.text)}</p></section>` : ''}
        ${variantsBlock(item?.variants || activity?.variants, tbl === ITEM_TBL ? 'Altre versioni' : 'Varianti', !!activity)}
        <div id="usedBy"></div>
        ${DEV ? `<section class="panel"><h3>Tutti i dati <small class="muted">(i riferimenti sono cliccabili)</small></h3><div class="json">${jsonTree(def, refs)}</div></section>` : ''}
      </div>
      <aside class="col-side">
        <section class="panel"><h3>Informazioni</h3><dl>
          ${DEV ? `<dt>Hash</dt><dd class="mono">${esc(id)}</dd>
          <dt>Tabella</dt><dd><a href="#/table/${tbl}">${esc(info.label)}</a></dd>
          ${def.index != null ? `<dt>Indice</dt><dd>${def.index}</dd>` : ''}` : `<dt>Categoria</dt><dd>${esc(info.label)}</dd>`}
          ${item?.collectible?.source ? `<dt>Provenienza</dt><dd><a href="${defLink('DestinyCollectibleDefinition', item.collectible.hash)}">${esc(item.collectible.source)}</a></dd>` : ''}
          ${def.redacted ? '<dt>Stato</dt><dd>Oscurato</dd>' : ''}
        </dl></section>
        ${item?.keywords?.length ? `<section class="panel"><h3>Sinergie</h3><div class="tags">${item.keywords.map(kwChip).join('')}</div></section>` : ''}
        ${item?.categories?.length ? `<section class="panel"><h3>Categorie</h3><div class="tags">${item.categories.map(c => `<a class="tag" href="${defLink('DestinyItemCategoryDefinition', c.id)}">${esc(c.name || c.id)}</a>`).join('')}</div></section>` : ''}
        <section class="panel" id="sameHash"></section>
      </aside>
    </div>`;
  if (item?.calc) wireCalc(item, `/d/${tbl}/${id}`, params);
  loadUsedBy(tbl, id, 60);
  // Altre definizioni con lo stesso hash (es. oggetto ↔ collezionabile ↔ lore).
  const same = (await api(`lookup/${id}`)).filter(e => e.tbl !== tbl);
  const box = document.getElementById('sameHash');
  if (same.length && box) box.innerHTML = `<h3>${DEV ? 'Stesso hash in altre tabelle' : 'Voci collegate'}</h3><div class="cards one">${same.map(card).join('')}</div>`;
  else box?.remove();
}

// ---------- schermata di caricamento ----------
// È già nell'HTML. Qui la teniamo aggiornata mentre il server prepara il database e la togliamo
// alla prima pagina pronta: sulla home il logo vola al posto di quello dell'hero.
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const boot = {
  el: document.getElementById('boot'),
  text: document.getElementById('bootText'),
  bar: document.querySelector('.boot-bar'),
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  set(msg, progress = null) {
    if (!this.el) return;
    if (this.text.textContent !== msg) this.text.textContent = msg;
    this.bar.classList.toggle('det', progress != null);
    if (progress != null) this.bar.style.setProperty('--p', `${(progress * 100).toFixed(1)}%`);
  },
  async finish() {
    const el = this.el;
    if (!el || this.finishing) return;
    this.finishing = true;
    // Lascia finire l'animazione d'ingresso (le animazioni finite, non quelle che girano in loop)
    // e aspetta il font del marchio, così niente cambia sotto gli occhi.
    const intro = el.getAnimations({ subtree: true }).filter(a => a.effect?.getTiming().iterations !== Infinity);
    await Promise.all([Promise.race([document.fonts.ready, wait(1500)]), ...intro.map(a => a.finished.catch(() => {}))]);
    await wait(this.reduced ? 0 : 350);
    const logo = el.querySelector('.boot-logo svg');
    const target = document.querySelector('.h-glyph');
    el.classList.add('out');
    document.body.classList.remove('booting');
    if (target && !this.reduced) {
      const a = logo.getBoundingClientRect(), b = target.getBoundingClientRect();
      target.style.opacity = '0';
      logo.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${b.width / a.width})`;
      await wait(1000);
      target.style.transition = 'opacity .3s';
      target.style.opacity = '';
      logo.style.opacity = '0';
      await wait(350);
      target.style.transition = '';
    } else {
      el.classList.add('fade');
      await wait(this.reduced ? 300 : 900);
    }
    el.remove();
    this.el = null;
  },
};

// Testo e avanzamento per la schermata di caricamento, dalla fase che riferisce il server.
function bootMessage(st) {
  if (st.error && !st.updating) return [`Non riesco a preparare il database. ${st.error}`, null];
  const p = st.phase;
  const mb = (n) => (n / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 });
  switch (p?.name) {
    case 'check': return ['Controllo la versione del manifest', null];
    case 'download':
      if (p.total && p.got >= p.total) return ['Estraggo il database', null];
      return p.total ? [`Scarico il manifest · ${mb(p.got)} di ${mb(p.total)} MB`, p.got / p.total] : ['Scarico il manifest', null];
    case 'extract': return ['Estraggo il database', null];
    case 'catalog': return ['Costruisco il catalogo e i collegamenti', null];
    default: return ['Contatto Bungie', null];
  }
}

// ---------- router ----------
// Estrazione e catalogo tengono occupato il server, che intanto non risponde: se dopo il download
// la risposta tarda, la schermata di caricamento passa da sola alla fase successiva.
let bootPhase = null;

let routeSeq = 0, routePath = '';
async function route() {
  const seq = ++routeSeq;
  const { parts, params } = parseHash();
  // Cambiando un filtro nella stessa sezione l'elenco resta a schermo, attenuato, finché arriva quello nuovo.
  const samePage = parts[0] === 's' && routePath === parts.join('/') && $app.querySelector('.b-main');
  routePath = parts.join('/');
  window.scrollTo(0, 0);
  document.body.classList.toggle('is-home', !parts.length);
  $app.classList.toggle('busy', !!samePage);
  if (!samePage) $app.innerHTML = '<div class="loading">Caricamento…</div>';
  markNav();
  try {
    const slow = boot.el && ['download', 'extract', 'catalog'].includes(bootPhase)
      ? setTimeout(() => boot.set('Costruisco il catalogo e i collegamenti'), 1500) : null;
    const st = await api('status');
    clearTimeout(slow);
    if (seq !== routeSeq) return;
    bootPhase = st.phase?.name ?? null;
    if (!st.ready) {
      const [msg, progress] = bootMessage(st);
      if (boot.el) boot.set(msg, progress);
      else $app.innerHTML = `<div class="empty"><h2>Preparazione del database</h2><p>${esc(msg)}</p></div>`;
      setTimeout(route, st.error && !st.updating ? 5000 : 1000);
      return;
    }
    boot.set('Carico i dati');
    document.getElementById('foot').innerHTML = `Dati dal manifest Bungie <span class="mono">${esc(st.version)}</span> · lingua ${esc(st.locale)} · aggiornato ${new Date(st.builtAt).toLocaleString('it-IT')}. Descrizioni della community da <a href="https://d2clarity.com" target="_blank" rel="noopener">Clarity</a> (<a href="https://d2clarity.com/discord" target="_blank" rel="noopener">Discord</a>). BlueGhost non è affiliato a Bungie.`;
    await dispatch(parts, params);
  } catch (e) { errorView(e); }
  if (seq === routeSeq) $app.classList.remove('busy');
  boot.finish();
}

async function dispatch(parts, params) {
  const [p0, p1, p2] = parts;
  if (!p0) return viewHome();
  if (p0 === 'dev') {
    DEV = p1 !== 'off';
    localStorage.setItem('bg-dev', DEV ? '1' : '0');
    if (!DEV) { location.hash = '#/'; return; }
    return viewTables();
  }
  if (p0 === 'k') return p1 ? viewKeyword(p1) : viewKeywords();
  if (p0 === 'b') return viewBuilder(params);
  if (p0 === 'me') return p1 === 'deposito' ? viewVault(params) : viewMe(params);
  if (p0 === 'accesso') return viewMe(params);
  if (p0 === 'tables') return viewTables();
  if (p0 === 'search') return viewSearch(params);
  if (p0 === 's' && p1) return viewSection(p1, params);
  if (p0 === 't' && p1) return viewTree(p1, params);
  if (p0 === 'n' && p1) return renderNode(p1, params);
  if (p0 === 'items') { location.hash = { 3: '#/s/armi', 2: '#/s/armature' }[params.get('type')] || '#/s/estetica'; return; }
  if (p0 === 'table' && p1) return viewTable(p1, params);
  if (p0 === 'd' && p1 && p2) return viewDetail(p1, p2, params);
  $app.innerHTML = '<div class="empty">Pagina non trovata.</div>';
}

// ---------- ricerca con suggerimenti ----------
const form = document.getElementById('topSearch');
const box = document.getElementById('suggest');
let timer;
form.onsubmit = (e) => { e.preventDefault(); box.hidden = true; setParams('/search', [['q', form.q.value]]); };
form.q.oninput = () => {
  clearTimeout(timer);
  const q = form.q.value.trim();
  if (q.length < 2) { box.hidden = true; return; }
  timer = setTimeout(async () => {
    const { rows } = await api(`search?${new URLSearchParams({ q, limit: 10 })}`);
    box.innerHTML = rows.map(r => `<a href="${defLink(r.tbl, r.id)}">${icon(r, 'sm')}<span><b>${esc(r.name)}</b><small>${esc(r.type_name || tableInfo(r.tbl).label)}</small></span></a>`).join('')
      + `<a class="all" href="#/search?q=${encodeURIComponent(q)}">Tutti i risultati per “${esc(q)}” →</a>`;
    box.hidden = false;
  }, 180);
};
document.addEventListener('click', (e) => { if (!form.contains(e.target) || e.target.closest('.suggest a')) box.hidden = true; });

// "/" porta alla ricerca da qualsiasi pagina.
function focusSearch() { form.q.focus(); form.q.select(); }
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  e.preventDefault(); focusSearch();
});
// ---------- barra superiore: menu a gruppi e versione compatta ----------
const topbar = document.querySelector('.topbar');
const navGroups = [...document.querySelectorAll('.nav-g')];
document.querySelectorAll('.mainnav [data-ic]').forEach(el => { el.outerHTML = homeIcon(el.dataset.ic); });
const closeNav = (except) => navGroups.forEach(g => { if (g !== except) { g.classList.remove('open'); g.querySelector('.nav-t').setAttribute('aria-expanded', 'false'); } });
navGroups.forEach(g => {
  const t = g.querySelector('.nav-t');
  t.onclick = () => { const open = !g.classList.contains('open'); closeNav(g); g.classList.toggle('open', open); t.setAttribute('aria-expanded', open); };
  // Uscito il mouse, il menu aperto col clic si richiude da solo.
  g.addEventListener('mouseleave', () => { if (matchMedia('(hover: hover)').matches) closeNav(); });
});
document.addEventListener('click', (e) => { if (!e.target.closest('.nav-g') || e.target.closest('.nav-m a')) closeNav(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeNav(); document.activeElement?.closest?.('.nav-g')?.querySelector('.nav-t').focus(); } });
// Voce attiva: il link che corrisponde meglio all'indirizzo, e il suo gruppo.
function markNav() {
  closeNav();
  const links = [...document.querySelectorAll('.nav-m a')];
  links.forEach(a => a.classList.remove('on'));
  const best = links.filter(a => { const h = a.getAttribute('href'); return location.hash === h || location.hash.startsWith(h.includes('?') ? h : h + '?') || location.hash.startsWith(h + '/'); })
    .sort((a, b) => b.getAttribute('href').length - a.getAttribute('href').length)[0];
  best?.classList.add('on');
  navGroups.forEach(g => g.classList.toggle('on', !!best && g.contains(best)));
}

// Scorrendo in giù la barra lascia solo la ricerca, che resta in alto; scorrendo in su torna intera.
// Sulla home, in cima, la barra è trasparente sopra l'hero.
const searchEl = document.getElementById('topSearch');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let lastY = window.scrollY, compact = false;
function setCompact(on) {
  if (on === compact) return;
  compact = on;
  const before = searchEl.getBoundingClientRect();
  if (on) closeNav();
  document.body.classList.toggle('tb-compact', on);
  if (calm.matches) return;
  // FLIP: la ricerca parte da dov'era e scivola nel nuovo posto.
  const after = searchEl.getBoundingClientRect();
  const dx = before.left - after.left, dy = before.top - after.top;
  if (Math.abs(dx) + Math.abs(dy) > 1) searchEl.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
    { duration: 520, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}
const onScroll = () => {
  const y = window.scrollY, dy = y - lastY;
  document.body.classList.toggle('scrolled', y > 40);
  if (y < Math.max(120, topbar.offsetHeight)) setCompact(false);
  else if (dy > 4) setCompact(true);
  else if (dy < -8 && !searchEl.contains(document.activeElement)) setCompact(false);
  if (Math.abs(dy) > 4 || y < 120) lastY = y;
};
window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

window.addEventListener('hashchange', route);
route();
