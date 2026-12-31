import { GROUPS, tableInfo, CLASSES, TIER_COLORS, AMMO } from './labels.js';
import { viewWeaponIdeas, isGroup, hasPanels } from './weapons-ideas.js';
import { ownedIn, MODES, keeper, whereBox } from './collections-mode.js';
import { viewMint, viewBoard } from './world-pages.js';
import { viewLoadouts as viewDotazioni } from './loadouts.js';
import { applyBuilderLook, BUILDER_LOOKS } from './builder-idee.js';
import { viewGuide } from './builder-guida.js';
import { viewNuovo } from './builder-nuovo.js';
import { viewPartitura } from './partitura.js';
import { viewList } from './weapons-lists.js';
import { viewArmorPiece } from './armor-piece.js';
import { viewWeaponPiece } from './weapon-piece.js';
import { viewSubIdea, isSubIdea } from './subclass-ideas.js';
import { viewLookIdea, viewLookMap, isLookIdea, isLook, lookFor, lookName } from './look-ideas.js';
import { viewCosmo, isCosmo, cosmoUrl } from './cosmetics-modes.js';
import { SHADER_STUDIES, shaderHero, wireShaderPalette } from './shader-piece.js';
import { createChallenges } from './sfide.js';
import { viewHomeIdea, isHomeIdea } from './home-ideas.js';
import { viewSearchPage } from './search.js';
import { createMaps } from './mappe.js';
import { createClaude } from './claude.js';
import { viewGuardianIdea, isGuardianIdea } from './guardian-ideas.js';
import { viewSpettroIdea, isSpettroIdea } from './spettro-ideas.js';
import { mountGhostDock, setGhostContext } from './ghost-dock.js';
import { createLibrary } from './lore.js';
import { viewTriumph, viewTriumphHome, viewTriumphNode } from './triumph.js';
import { viewActivity } from './activity.js';
import { viewActivities } from './activities.js';
import { gradeBadge } from './roll-grade.js';
import { viewMarket } from './market.js';
import { viewRotations, viewEvents } from './now-pages.js';
import { USES, NEEDS, THREATS, SETS, SOURCE, ARTIFACT_USE, ART_SLOTS, needsFor, goals, reviewBuild, suggestMods, artFits, rolesOf, ROLE_LABEL, idlePerk } from './build-rules.js';
import { hold, sceneOf, rolesWhen } from './keyword-marks.js';
import { ARMOR_SLOTS, STAT_MOD_COST, ARMOR_ENERGY, optimizeArmor, tuneDelta } from './armor-optimizer.js';
import { createUpgradeWatch , followGoal, unfollowGoal, isFollowed, hasGoals, askNotify } from './upgrade-watch.js';
import { viewVaultPage } from './vault.js';
import { viewCleanup } from './cleanup.js';
import { UNDO } from './loadout.js';
import { viewCompanion } from './companion.js';
import { viewCollectionIdea } from './collections-ideas.js';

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

// Hero della home, uguale anche nelle proposte di home-ideas.js.
function homeHero(status) {
  const shortVer = String(status.version || '').split('.')[0];
  // Ogni riga contiene due metà identiche: scorrendo di metà larghezza il giro si chiude senza salti.
  const half = '<i>BLUEGHOST</i>'.repeat(5);
  const rows = Array.from({ length: 9 }, (_, i) =>
    `<div class="h-row" style="--d:${80 + (i * 17) % 50}s;--o:-${(i * 23) % 60}s">${half}${half}</div>`).join('');
  return `<section class="h-hero">
      <div class="h-words" aria-hidden="true">${rows}</div>
      <div class="h-words glint" aria-hidden="true">${rows}</div>
      <div class="h-meta h-anim" style="--i:3" aria-hidden="true">Manifest ${esc(shortVer)} // ${esc(String(status.locale).toUpperCase())}</div>
      <div class="h-center">
        ${GHOST_GLYPH}
        <h1 class="h-mark h-anim" style="--i:0">BlueGhost</h1>
        <p class="h-kicker h-anim" style="--i:1">Il database di Destiny 2</p>
      </div>
      <i class="h-tick l" aria-hidden="true"></i><i class="h-tick r" aria-hidden="true"></i>
    </section>`;
}

async function viewHome() {
  const [S, status] = await Promise.all([getSections(), api('status')]);
  const exo = await api('section/armi?tab=armi&tier=6').catch(() => ({ total: 0, rows: [] }));
  const featured = exo.rows.filter(x => x.image).sort(() => Math.random() - .5).slice(0, 4);

  const features = [
    ['armi', 'Armi', '#/s/armi', S.counts.armi, 'Ogni arma del gioco con statistiche, perk possibili e schemi di creazione.'],
    ['armature', 'Armature', '#/s/armature', S.counts.armature, 'Pezzi per Titano, Cacciatore e Stregone, esotici compresi.'],
    ['estetica', 'Estetica', '#/s/estetica', S.counts.estetica, 'Decori, shader, emote, navi, astori, spettri, emblemi e mosse finali.'],
    ['valute', 'Valute e materiali', '#/s/valute', S.counts.valute, 'Cosa serve per potenziare, acquistare e creare, e dove si trova.'],
    ['attivita', 'Attività', '#/s/attivita', S.counts.attivita, 'Assalti, incursioni, segrete, Crogiolo e missioni, con i loro modificatori.'],
    ['trionfi', 'Trionfi', '#/t/trionfi', null, 'Tutti i trionfi attivi e storici, con obiettivi e ricompense.'],
    ['titoli', 'Titoli', '#/t/trionfi?tab=titoli', null, 'I sigilli e i trionfi che servono per sbloccare ogni titolo.'],
    ['collezioni', 'Distintivi e medaglie', '#/collezioni', null, 'Distintivi, catalizzatori, medaglie, manufatti e modifiche: cosa hai e cosa ti manca.'],
    ['lore', 'Lore', '#/lore', null, 'Tutta la lore: libri, voci, uscite, categorie e la storia del mondo.'],
    ['altro', 'Sottoclassi', '#/s/sottoclassi', S.counts.sottoclassi, 'Super, aspetti, frammenti, granate, corpo a corpo e abilità di ogni classe.'],
    ['altro', 'Altro', '#/s/altro', S.counts.altro, 'Missioni, taglie, consumabili e artefatti stagionali.'],
    ['cerca', 'Ricerca', '#/search', null, 'Cerca qualsiasi cosa per nome. Premi / da qualsiasi pagina.'],
  ];
  $app.innerHTML = `${LOGO_GRADIENT}
    ${homeHero(status)}

    <section class="h-band">
      <div class="h-wrap h-band-in">
        <p>Esplora Destiny 2 attraverso il manifest ufficiale di Bungie: ${fmt(status.total)} definizioni, tutte collegate tra loro.</p>
        <button class="h-btn h-find" type="button" data-focus-search>Cerca nel database <kbd>/</kbd></button>
      </div>
    </section>

    <section class="h-wrap h-today" id="today"><h2>Cosa faccio oggi</h2><p class="muted">Carico le rotazioni di oggi…</p></section>

    <section class="h-wrap" id="homeSfide"></section>

    <section class="h-wrap h-about">
      <h2>BlueGhost</h2>
      <p>BlueGhost legge il manifest di Destiny 2 direttamente dall'API Bungie e lo rende navigabile come il gioco: armi, armature, estetica, attività, trionfi e lore.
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
  loadToday();
  challenges.homeBox();
}

function tabBar(base, tabs, current) {
  if (tabs.length < 2) return '';
  return `<nav class="tabs">${tabs.map(t => `<a href="#${base}?tab=${t.id}" class="${t.id === current ? 'on' : ''}">${esc(t.label)}</a>`).join('')}</nav>`;
}

const FILTER_LABELS = { typeName: 'Tipo', tier: 'Rarità', cls: 'Classe', dmg: 'Danno' };
// Colori degli elementi come in gioco, per hash del tipo di danno.
const ELEMENT_COLORS = { 2303181850: '#7aecf3', 1847026933: '#f0631e', 3454344768: '#b185df', 151347233: '#4d88ff', 3949783978: '#35e366' };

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

// Elenco semplice con il filtro per tabella: serve solo in modalità sviluppatore. La pagina di ricerca è in search.js.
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
  document.getElementById('tblSel').onchange = (e) => setParams('/search', [['q', q], ['tbl', e.target.value], ['vista', 'tabelle']]);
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
const rollLink = (it) => defLink(ITEM_TBL, it.hash) + (it.plugs?.length ? `?r=${it.plugs.map(p => `${p.i}:${p.hash}`).join(',')}${it.alt?.length ? `&v=${it.alt.map(x => x.hash).join('.')}` : ''}` : '');
const ownedTitle = (it) => [it.name, it.type, it.power ? `Potere ${it.power}` : '', it.element, it.masterwork ? 'Capolavoro' : '', it.crafted ? 'Forgiata' : ''].filter(Boolean).join(' · ');

function ownedCard(it, opt = {}) {
  const tierColor = it.tierType != null ? TIER_COLORS[it.tierType] : null;
  return `<a class="card owned" href="${rollLink(it)}" title="${esc(ownedTitle(it))}" ${tierColor ? `style="--tier:${tierColor}"` : ''}>
    ${icon(it)}<span class="card-t"><b>${esc(it.name)}${gradeBadge(it.grade, esc)}</b>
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
      <p class="muted">BlueGhost legge i dati del tuo profilo. Sposta ed equipaggia oggetti solo quando lo chiedi tu dal builder, dopo averti mostrato cosa cambia; non smonta mai niente. Il database del sito resta consultabile anche senza accesso.</p>
      ${setup}
      ${ME?.loginEnabled ? `<p><a class="btn" href="/auth/login">Accedi con Bungie</a></p>` : ''}
    </section>`;
}

async function loadProfile(refresh) {
  const p = await api(`me/profile${refresh ? '?refresh=1' : ''}`);
  setTimeout(() => upgrades.check(p).catch(() => {}), 1500); // dopo che la pagina si è disegnata
  return p;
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
      <a href="#/me/companion">Companion</a>
      <a href="#/me/pulizia">Pulizia</a>
      <a href="#/dotazioni">Dotazioni</a>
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

// Tutti gli oggetti: il deposito e quello che hanno addosso i personaggi (vault.js). I filtri stanno nell'indirizzo.
const SLOT_LABEL = { kinetic: 'Cinetiche', energy: 'Energetiche', power: 'Pesanti', helmet: 'Elmi', arms: 'Guanti', chest: 'Corazze', legs: 'Gambali', classItem: 'Oggetti di classe' };

// Loadout: build salvate sull'account e dotazioni del gioco (loadout.js).

// Companion (companion.js): loadout e oggetti appena ottenuti, da tenere aperto mentre si gioca.
async function viewCompanionPage(params) {
  if (!ME) await loadMe();
  if (!ME?.user && !ME?.demo) { $app.innerHTML = loginPanel(params); return; }
  const seq = routeSeq, [p, builds] = await Promise.all([loadProfile(), accountBuilds()]), first = await api('me/live');
  if (seq !== routeSeq) return;
  const post = async (path, body) => { const res = await postJson(path, body), r = await res.json(); if (!res.ok) throw new Error(r.error); return r; };
  viewCompanion(p, first, { $app, esc, img, defLink, api, post, send: sendLines, builds, equipFlow, armorArrived, who: ME.user?.name || 'prova' });
}

async function viewVault(params) {
  if (!ME) await loadMe();
  if (!ME?.user && !ME?.demo) { $app.innerHTML = loginPanel(params); return; }
  const seq = routeSeq;
  const [p, junk] = await Promise.all([loadProfile(), api('me/junk').catch(() => null)]);
  if (seq !== routeSeq) return;
  viewVaultPage(p, params, { $app, marks: junk?.marks || {}, esc, img, fmt, defLink, equipFlow, onRefresh: async () => { await loadProfile(true); route(); } });
}

// Risposta che arriva una riga JSON alla volta.
async function sendLines(path, body, onLine) {
  const res = await postJson(path, body);
  if (!res.ok) throw new Error((await res.json()).error);
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (let done = false; !done;) {
    const r = await reader.read();
    done = r.done;
    buf += dec.decode(r.value, { stream: !done });
    const lines = buf.split('\n');
    buf = done ? '' : lines.pop();
    for (const l of lines) if (l.trim()) onLine(JSON.parse(l));
  }
}

// Pulizia del deposito (cleanup.js): armi e armature da scartare in base a voto, livello, statistiche e filtri.
async function viewCleanupPage(params) {
  if (!ME) await loadMe();
  if (!ME?.user && !ME?.demo) { $app.innerHTML = loginPanel(params); return; }
  const seq = routeSeq, p = await loadProfile(), first = await api('me/junk');
  if (seq !== routeSeq) return;
  const post = async (path, body) => { const res = await postJson(path, body), r = await res.json(); if (!res.ok) throw new Error(r.error); return r; };
  viewCleanup(p, params, { $app, esc, img, defLink, first, post, send: sendLines, localBuilds: savedBuilds(), onRefresh: async () => { await loadProfile(true); route(); } });
}

// ---------- cosa faccio oggi (home) ----------
// Parte pubblica da /api/today, parte personale da /api/me/today. Si carica dopo la home, senza rallentarla.
const until = (iso) => {
  const m = Math.max(0, Math.round((new Date(iso) - Date.now()) / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d ? `${d} g ${h % 24} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
};
const whenIt = (iso) => new Date(iso).toLocaleString('it-IT', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
const todayPlug = (it, small, href) => `<a class="plug" href="${href || defLink(ITEM_TBL, it.hash)}">${icon(it, 'sm')}<span><b>${esc(it.name)}</b><small>${small}</small></span></a>`;
const priceOf = (it) => (it.costs || []).map(c => `${fmt(c.quantity)} ${esc(c.name)}`).join(' + ');

function todayDone(w) {
  if (!w) return '';
  if (w.challenges.total && w.challenges.done === w.challenges.total) return '<span class="tag ok">Sfida fatta</span>';
  return w.phases.total ? `<span class="tag">${w.phases.done} di ${w.phases.total} fasi</span>` : '';
}

async function loadToday(charId = '') {
  const box = document.getElementById('today');
  if (!box) return;
  if (!ME) await loadMe();
  const logged = !!(ME?.user || ME?.demo);
  const [t, mine] = await Promise.all([
    api('today').catch(e => ({ error: e.message })),
    logged ? api(`me/today${charId ? `?c=${encodeURIComponent(charId)}` : ''}`).catch(e => ({ error: e.message })) : null,
  ]);
  if (!box.isConnected) return; // nel frattempo si è cambiata pagina
  const me = mine && !mine.error && mine.character ? mine : null;
  const owned = new Set(me?.owned || []);
  const raids = t.raids || [], main = raids.filter(r => r.featured), rest = raids.filter(r => !r.featured);
  const pursuits = me ? [
    ['Pronte da riscuotere', me.ready], ['Scadono entro un giorno', me.expiring], ['Quasi finite', me.almost],
  ].filter(([, l]) => l.length) : [];

  box.innerHTML = `<div class="h-head"><h2>Cosa faccio oggi</h2>
      ${me && me.characters.length > 1 ? `<div class="tabs">${me.characters.map(c => `<button type="button" class="btn-sm ${c.id === me.character ? 'on' : ''}" data-today-char="${c.id}" aria-pressed="${c.id === me.character}">${esc(c.className)}</button>`).join('')}</div>` : ''}</div>
    ${mine?.demo ? '<p><span class="tag">Profilo di prova: i progressi qui sotto sono finti</span></p>' : ''}
    ${t.resets ? `<p class="muted">Reset giornaliero tra <b>${until(t.resets.daily)}</b> · settimanale tra <b>${until(t.resets.weekly)}</b> (${whenIt(t.resets.weekly)})</p>` : ''}
    ${t.error ? `<p class="muted">${esc(t.error)}</p>` : ''}
    ${mine?.error ? `<p class="muted">Dati del tuo profilo non disponibili: ${esc(mine.error)}</p>` : ''}
    ${!logged ? '<p class="muted"><a href="#/me">Accedi con Bungie</a> per vedere anche le attività in evidenza, le armi in vendita oggi e cosa hai già fatto questa settimana.</p>' : ''}
    <div class="today-grid">
      ${pursuits.length ? `<section class="panel"><h3>Le tue imprese</h3>${pursuits.map(([label, l]) => `<h4>${label}</h4>${l.map(p => `<div class="pursuit">
        <a href="${defLink(ITEM_TBL, p.hash)}">${icon(p, 'sm')}<b>${esc(p.name)}</b></a>${p.expires ? `<small class="muted">Scade tra ${until(p.expires)}</small>` : ''}${p.ready ? '' : progressList(p.objectives)}</div>`).join('')}`).join('')}</section>` : ''}
      ${me?.activities.length ? `<section class="panel"><h3>Attività con ricompense in evidenza</h3>${me.activities.map(a => `<div class="today-act${a.done ? ' done' : ''}">
        <a class="plug" href="${defLink('DestinyActivityDefinition', a.activity)}">${icon(a, 'sm')}<span><b>${esc(a.name)}</b><small>${esc(a.type)}${a.focused ? ' · in evidenza' : ''}${a.done ? ' · fatta' : ''}</small></span></a>
        ${a.done ? '' : progressList(a.objectives)}
        ${a.rewards.length ? `<div class="perk-icons">${a.rewards.map(r => `<a href="${defLink(ITEM_TBL, r.hash)}" title="${esc(r.name)}"><img class="ic xs" src="${img(r.icon)}" alt="${esc(r.name)}" loading="lazy"></a>`).join('')}</div>` : ''}</div>`).join('')}</section>` : ''}
      ${main.length ? `<section class="panel"><h3>Incursioni con sfida settimanale</h3>${main.map(r => `<div class="today-act">
        ${`<a class="plug" href="${defLink('DestinyActivityDefinition', r.activity)}">${icon(r, 'sm')}<span><b>${esc(r.name)}</b><small>${esc(r.challenges.join(' '))}</small></span></a>`} ${todayDone(me?.weekly[r.milestone])}</div>`).join('')}
        ${rest.length ? `<h4>Le altre incursioni</h4><div class="tags">${rest.map(r => { const w = me?.weekly[r.milestone]; return `<a class="tag" href="${defLink('DestinyActivityDefinition', r.activity)}">${esc(r.name)}${w?.phases.total ? ` <small>${w.phases.done}/${w.phases.total}</small>` : ''}</a>`; }).join('')}</div>` : ''}</section>` : ''}
      ${t.xur ? `<section class="panel"><h3>Xûr</h3>
        <p class="muted">${t.xur.here ? `È alla Torre ancora per <b>${until(t.xur.change)}</b>.` : `Torna tra <b>${until(t.xur.change)}</b> (${whenIt(t.xur.change)}).`}</p>
        ${t.xur.here ? (t.xur.items.length ? `<div class="today-items">${t.xur.items.map(it => todayPlug(it, [it.classType < 3 ? CLASSES[it.classType] : it.type, priceOf(it), me && [2, 3].includes(it.itemType) ? (owned.has(it.name) ? 'ce l\'hai' : '<b class="new">non ce l\'hai</b>') : ''].filter(Boolean).join(' · '))).join('')}</div>` : '<p class="muted">Bungie non ha ancora pubblicato le sue offerte.</p>') : ''}</section>` : ''}
      ${me?.vendors.length ? `<section class="panel"><h3>Armi in vendita oggi</h3>${me.vendors.map(v => `<h4>${esc(v.name)}</h4><div class="today-items">${v.items.map(it => todayPlug(it, `${esc(it.type || '')}${it.perks.length ? ` · ${it.perks.map(p => esc(p.name)).join(', ')}` : ''}${it.costs.length ? `<br>${priceOf(it)}` : ''}`, rollLink(it))).join('')}</div>`).join('')}</section>` : ''}
      ${me?.vendorsError ? `<section class="panel"><h3>Armi in vendita oggi</h3><p class="muted">Venditori non disponibili: ${esc(me.vendorsError)}</p></section>` : ''}
    </div>`;
  // Alcune icone di attività vecchie non esistono più sui server di Bungie: al loro posto il riquadro vuoto.
  box.querySelectorAll('img.ic').forEach(i => { i.onerror = () => { i.outerHTML = `<span class="ic ic-empty ${i.classList.contains('xs') ? 'xs' : 'sm'}"></span>`; }; });
  box.querySelectorAll('[data-today-char]').forEach(b => { b.onclick = () => { b.disabled = true; loadToday(b.dataset.todayChar); }; });
}

// ---------- equipaggia la build ----------
// Pezzi da equipaggiare: quelli del set scelto (ids), più le esotiche scelte nel builder se le possiedi.
// Un'esotica scelta prende il posto del pezzo nello stesso slot e di un'altra esotica dello stesso tipo.
// guns: le altre armi del builder; tra le tue copie si prende quella con più perk tra quelli scelti.
function buildPieces(profile, cls, ids, exoticNames, guns = [], prefer = () => 0) {
  const all = [...profile.vault, ...profile.characters.flatMap(c => [...c.weapons, ...c.armor, ...c.carried])]
    .filter(it => it.instanceId && SLOT_LABEL[it.slot] && (it.classType === cls || it.classType === 3));
  const byId = new Map(all.map(it => [it.instanceId, it]));
  let list = ids.map(id => byId.get(id)).filter(Boolean);
  const lost = ids.length - list.length;
  const strength = (it) => it.base ? it.base.reduce((a, v) => a + v, 0) : it.power || 0;
  for (const name of exoticNames) {
    if (!name || list.some(it => it.name === name)) continue;
    const best = all.filter(it => it.name === name).sort((a, b) => prefer(b) - prefer(a) || strength(b) - strength(a))[0];
    if (best) list = [...list.filter(it => it.slot !== best.slot && !(it.tierType === 6 && it.itemType === best.itemType)), best];
  }
  for (const g of guns) {
    if (list.some(it => it.name === g.name)) continue;
    const best = all.filter(it => it.name === g.name).sort((a, b) => perkMatch(g, b) - perkMatch(g, a) || (b.power || 0) - (a.power || 0))[0];
    if (best) list = [...list.filter(it => it.slot !== best.slot), best];
  }
  const order = Object.keys(SLOT_LABEL);
  return { list: list.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot)), lost };
}

// Quanti dei perk scelti ha la tua copia (per nome: la versione migliorata vale come quella base).
const gunPerks = (g) => g.columns.map(c => c.plugs.find(p => p.hash === g.sel.get(c.i))).filter(Boolean);
// Contano anche i perk che la copia ha ma non sono attivi: si attivano equipaggiando la build.
const perkMatch = (g, it) => gunPerks(g).filter(p => [...(it.perks || []), ...(it.alt || [])].some(x => x.name === p.name)).length;

const postJson = (path, body) => fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// Prima il piano, poi la conferma: finché non si preme "Equipaggia adesso" non si sposta niente.
async function equipFlow(out, request, { go = 'Equipaggia adesso', busy = 'Sto equipaggiando…', done = 'Build equipaggiata', same = 'Hai già addosso tutta la build: non c\'è niente da cambiare.', note = 'Aspetti, frammenti e mod che sostituisci restano tuoi.', place = true } = {}) {
  out.innerHTML = '<p class="muted">Controllo dove sono i pezzi…</p>';
  let plan;
  try {
    const res = await postJson('me/equip/plan', request);
    plan = await res.json();
    if (!res.ok) throw new Error(plan.error);
  } catch (e) { out.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }
  out.innerHTML = `${plan.problems.length ? `<h4>Non si può fare da qui</h4><ul class="syn">${plan.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    ${plan.steps.length ? `<h4>Cosa cambia</h4><ol class="equip-steps">${plan.steps.map(s => `<li><span>${esc(s.text)}</span> <small></small></li>`).join('')}</ol>
      ${place ? `<p class="muted">Il personaggio deve essere in orbita, in uno spazio sociale o fuori dal gioco. ${note}</p>` : ''}
      <p><button type="button" class="btn" data-run>${go}</button> <button type="button" class="btn" data-cancel>Annulla</button></p>`
    : plan.problems.length ? '' : `<p>${same}</p>`}<div data-end aria-live="polite"></div>`;
  const run = out.querySelector('[data-run]'), cancel = out.querySelector('[data-cancel]'), end = out.querySelector('[data-end]');
  if (!run) return;
  cancel.onclick = () => { out.innerHTML = ''; };
  run.onclick = async () => {
    run.disabled = true; cancel.hidden = true; run.textContent = busy;
    const rows = [...out.querySelectorAll('.equip-steps li')];
    let bad = 0, last = null;
    const read = (line) => {
      if (!line.trim()) return;
      const m = JSON.parse(line);
      if (m.end) { last = m; return; }
      const li = rows[m.step];
      li.classList.add(m.ok ? 'ok' : 'no');
      li.querySelector('small').textContent = m.ok ? '✓ fatto' : `✗ ${m.message}`;
      if (!m.ok) bad++;
    };
    try {
      const res = await postJson('me/equip/run', { id: plan.id });
      if (!res.ok) throw new Error((await res.json()).error);
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        buf += dec.decode(value, { stream: !done });
        const lines = buf.split('\n');
        buf = done ? '' : lines.pop();
        lines.forEach(read);
        if (done) break;
      }
      if (!last) throw new Error('collegamento interrotto: controlla in gioco cosa è cambiato');
      if (last.error) throw new Error(last.error);
      end.innerHTML = last.demo ? '<p>Profilo di prova: ho solo simulato i passi, non si è spostato niente.</p>'
        : last.left == null ? '<p>Passi finiti, ma non sono riuscito a rileggere il profilo: controlla in gioco.</p>'
        : last.left.length ? `<p><b>${bad ? 'Non tutto è riuscito.' : 'Bungie risulta ancora indietro su qualche pezzo.'}</b> Manca ancora:</p><ul class="syn">${last.left.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="muted">Se in gioco è già a posto, è solo il profilo di Bungie che si aggiorna in ritardo.</p>`
        : `<p><b>${done}</b>: ho controllato sul tuo profilo.</p>`;
      if (last.undo) {
        end.insertAdjacentHTML('beforeend', '<p><button type="button" class="btn" data-undo>Torna a com\'era</button></p>');
        end.querySelector('[data-undo]').onclick = () => equipFlow(out, { character: request.character, undo: true }, UNDO);
      }
    } catch (e) { end.innerHTML = `<div class="error">${esc(e.message)}</div>`; }
    run.hidden = true;
  };
}

// ---------- builder ----------
// Tutta la build sta nell'indirizzo (#/b?c=classe&s=sottoclasse&p=plug&x=esotica armatura&w=esotica arma&t=obiettivi
// &g=altre armi con i perk scelti&d=mod da combattimento, uno slot dopo l'altro&r=caratteristiche del manufatto&a=pezzi posseduti scelti&m=mod da +10&k=calibrazioni
// &y=Spiriti dell'oggetto di classe esotico; per l'ottimizzatore &o=priorità&b=bonus dei set&h=capolavoro&f=pezzi bloccati&e=pezzi esclusi
// &tm=massimi&i=statistiche ignorate&am=niente mod automatiche&u=momento per cui serve&q=cosa chiede l'attività&v=minacce&z=manufatto),
// così si condivide con un link. "Salva" la tiene anche in questo browser (localStorage).
const BUILD_CLASSES = { 0: 'Titano', 1: 'Cacciatore', 2: 'Stregone' };
const ARMOR_STATS = ['2996146975', '392767087', '1943323491', '1735777505', '144602215', '4244567218'];
const ARMOR_STAT_NAMES = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
const SAVED_KEY = 'bg-builds';
const savedBuilds = () => { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } };

// Con l'accesso le build sono le dotazioni dell'account (pagina Dotazioni); senza, stanno in questo browser.
// Qui nella forma delle vecchie build: { id, name, q, info, items: [instanceId] }, solo quelle nate dal builder.
const accountBuilds = async () => {
  const data = await api('me/loadouts');
  return data.saved.filter(l => l.q).map(l => ({ id: l.id, name: l.name, q: l.q, info: l.notes || '', items: l.items.map(i => i.id) }));
};
async function changeBuilds(body) {
  const res = await postJson('me/loadouts', { action: body.op, id: body.id }), data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function profileOrNull() {
  if (!ME) await loadMe();
  if (!ME?.user && !ME?.demo) return null;
  try { return await loadProfile(); } catch { return null; }
}
// Avvisa quando un'armatura nuova avvicina una build al suo traguardo (upgrade-watch.js).
const upgrades = createUpgradeWatch({ esc, img, api, ITEM_TBL, ARMOR_STATS, ownedArmorOf: (p, cls) => ownedArmorOf(p, cls),
  builds: async () => [...await accountBuilds().catch(() => []), ...savedBuilds()] });
let upgradeTimer = 0;
const armorArrived = () => { clearTimeout(upgradeTimer); upgradeTimer = setTimeout(() => loadProfile(true).catch(() => {}), 5000); }; // più pezzi insieme, una lettura sola
// Chi segue un obiettivo sta giocando con BlueGhost aperto accanto: si rileggono gli oggetti ogni tre minuti, e quando torna sulla pagina.
let lastLook = Date.now();
const lookAgain = (min) => { if (ME?.user && !ME.demo && hasGoals() && Date.now() - lastLook > min) { lastLook = Date.now(); loadProfile(true).catch(() => {}); } };
setInterval(() => lookAgain(170e3), 180e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) lookAgain(60e3); });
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
  const guns = c.weapons.filter(w => w !== exw).map(w => [w.hash, (w.perks || []).map(p => p.hash).join('.')].filter(Boolean).join(':'));
  if (guns.length) q.set('g', guns.join(','));
  const mods = ARMOR_SLOTS.map(s => (c.armor.find(a => a.slot === s)?.mods || []).join('.'));
  if (mods.some(Boolean)) q.set('d', mods.join('-'));
  if (c.artifactId) { q.set('z', c.artifactId); q.set('r', c.artifact.join('.')); }
  const ids = [...c.weapons, ...c.armor].map(it => it.instanceId).filter(Boolean);
  if (ids.length) q.set('a', ids.join('.'));
  return `#/b?${q}`;
}

// Filtro dell'ottimizzatore: parole nel nome, nel tipo o nel set; "-parola" esclude. Uno slot senza corrispondenze resta intero.
function filterArmor(list, fq) {
  const words = (fq || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  const hay = (p) => [p.name, p.type, p.set?.name, p.tierType === 6 ? 'esotica' : 'leggendaria', p.masterwork ? 'capolavoro' : ''].join(' ').toLowerCase();
  const ok = (p) => words.every(w => w.startsWith('-') ? !hay(p).includes(w.slice(1)) : hay(p).includes(w));
  return ARMOR_SLOTS.flatMap(s => { const all = list.filter(p => p.slot === s), hit = all.filter(ok); return hit.length ? hit : all; });
}

function setBonusesOf(pieces) {
  const by = new Map();
  for (const p of pieces) if (p.set) by.set(p.set.hash, { ...p.set, n: (by.get(p.set.hash)?.n || 0) + 1 });
  return [...by.values()].filter(s => s.n >= 2);
}

// L'ultimo personaggio toccato (Home, Dotazioni, Personaggio, Builder): il Builder si apre su quello. Altrimenti il più recente in gioco.
const CHAR_KEY = 'bg-char';
const keepChar = (id) => { try { localStorage.setItem(CHAR_KEY, id); } catch { /* senza memoria vale il più recente */ } };
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-char], [data-today-char]'); if (b) keepChar(b.dataset.char || b.dataset.todayChar); }, true);
// Lo stesso equipaggiamento si può scrivere in più modi nell'indirizzo: si confrontano i pezzi, non il testo.
const wornKey = (q) => [q.get('c') || '', ...['s', 'p', 'x', 'w', 'g', 'a'].map(k => [...new Set(q.get(k)?.match(/\d{6,}/g))].sort().join('.')), q.get('m') || ''].join('|');
async function openWorn(params, route) {
  const seq = routeSeq, profile = await profileOrNull(); if (seq !== routeSeq) return;
  const cls = params.get('c');
  if (!profile?.characters.length) return location.replace(cls ? `${route}?c=${cls}` : '#/b-guida');
  let id = ''; try { id = localStorage.getItem(CHAR_KEY) || ''; } catch { /* idem */ }
  const recent = [...profile.characters].sort((a, b) => String(b.lastPlayed).localeCompare(String(a.lastPlayed))), of = recent.filter(c => cls == null || c.classType === Number(cls));
  const who = of.find(c => c.id === id) || of[0];
  if (!who) return location.replace(`${route}?c=${cls}`);
  const q = await postJson('me/loadouts', { action: 'peek', character: who.id }).then(async r => r.ok ? (await r.json()).equipped.q : '').catch(() => '');
  if (seq !== routeSeq) return;
  if (cls != null) keepChar(who.id);
  const p = new URLSearchParams(q || `c=${who.classType}`);
  sessionStorage.setItem('b-worn', q ? 'nuovo' : ''); // il Builder ci scrive la build come l'ha letta lui
  location.replace(`${route}?${p}`);
}

async function viewBuilder(params, look = '', base = '') {
  const B = base || (look ? `#/b-idee/${look}` : '#/b'); // le varianti di impaginazione (builder-idee.js) restano sul loro indirizzo
  const profile = await profileOrNull();
  const cls = params.has('c') ? Number(params.get('c')) : (profile?.characters[0]?.classType ?? 1);
  const data = await api(`builder?cls=${cls}`);
  const subHash = params.get('s');
  const sub = subHash ? (await api(`def/${ITEM_TBL}/${subHash}`)).item : null;
  if (sub) sub.name = data.subclasses.find(e => e.id === subHash)?.name || '';
  const owned = ownedNames(profile);
  // Senza obiettivi nell'indirizzo valgono quelli consigliati per lo scopo della build: un traguardo c'è sempre, e si cambia con + e −.
  const goalFor = USES[params.get('u')] && !params.get('t') ? goals(params.get('u'), params.get('q') || '') : null;
  const targets = (params.get('t') || goalFor?.t.join('.') || '').split('.').map(Number).concat(Array(6).fill(0)).slice(0, 6).map(v => Math.max(0, Math.min(200, v || 0)));
  // Massimi (tm): i primi link li tenevano in u, che ora è il momento.
  const maxText = [params.get('tm'), params.get('u')].find(v => /^\d+(\.\d+){5}$/.test(v || ''));
  const maxes = (maxText ? maxText.split('.').map(Number) : Array(6).fill(200)).map(v => Math.max(0, Math.min(200, v)));
  const ignored = new Set((params.get('i') || '').split('.').filter(v => /^[0-5]$/.test(v)).map(Number));
  const statOrder = /^[0-5]{6}$/.test(params.get('o') || '') && new Set(params.get('o')).size === 6 ? [...params.get('o')].map(Number) : [0, 1, 2, 3, 4, 5];
  const x = data.exoticArmor.find(e => e.id === params.get('x'));
  const w = data.exoticWeapons.find(e => e.id === params.get('w'));
  const onAccount = !!(ME?.user || ME?.demo);
  const saved = onAccount ? await accountBuilds().catch(() => []) : savedBuilds();
  // Altre armi: una per slot, e mai nello slot dell'arma esotica.
  const asGun = (gun, perks = []) => gun && { ...gun, sel: new Map(gun.columns.flatMap(c => { const p = c.plugs.find(p => perks.includes(p.hash) || (p.enhanced && perks.includes(p.enhanced))); return p ? [[c.i, p.hash]] : []; })) };
  const loadGun = (id, perks) => api(`builder-weapon/${id}`).then(g => asGun(g, perks), () => null);
  const guns = new Map();
  for (const g of await Promise.all((params.get('g') || '').split(',').filter(p => /^\d+(:[\d.]*)?$/.test(p)).slice(0, 3).map(p => loadGun(p.split(':')[0], (p.split(':')[1] || '').split('.'))))) {
    if (g?.slot && g.tier_type !== 6 && g.slot !== w?.slot) guns.set(g.slot, g);
  }
  // Mod da combattimento: fino a 3 per pezzo, anche ripetute.
  const modOf = (slot, h) => data.mods[slot].find(m => m.hashes.includes(h));
  const mods = Object.fromEntries(ARMOR_SLOTS.map((s, i) => [s, ((params.get('d') || '').split('-')[i] || '').split('.').map(h => modOf(s, h)).filter(Boolean).slice(0, 3)]));
  // Manufatto: se ne sceglie uno tra sette e ha sette posti. Si pianifica qui, ma si attiva solo in gioco.
  const wantedArt = (params.get('r') || '').split('.').filter(Boolean);
  const perksOf = (A) => (A?.tiers || []).flatMap(t => t.perks.map(p => ({ ...p, grade: t.grade })));
  // Senza manufatto nell'indirizzo (link vecchi) vale quello che ha più caratteristiche tra quelle indicate.
  const hits = (A) => perksOf(A).filter(p => wantedArt.includes(p.hash)).length;
  let relic = data.artifacts.find(A => A.id === params.get('z')) || [...data.artifacts].filter(hits).sort((a, b) => hits(b) - hits(a))[0] || null;
  const art = new Set();
  const gradeOf = (h) => perksOf(relic).find(p => p.hash === h)?.grade || 0;
  const artRoom = (h) => artFits([...art, h].map(gradeOf));
  for (const h of wantedArt) if (gradeOf(h) && !art.has(h) && artRoom(h)) art.add(h);
  const artOn = () => perksOf(relic).filter(p => art.has(p.hash));
  // Oggetto di classe esotico: due Spiriti per copia, diversi da una all'altra.
  const hasSpirits = x?.slot === 'classItem';
  const spirits = new Set(!hasSpirits ? [] : (params.get('y') || '').split('.').filter(h => data.spirits.some(s => s.hash === h)).slice(0, 2));
  const usedBy = (s) => mods[s].reduce((a, m) => a + m.cost, 0);

  const pickList = (list, key, current, filterId) => `<input type="search" class="pick-filter" data-filter="${filterId}" placeholder="Filtra per nome">
    <div class="cards pick-list" id="${filterId}">${list.map(e => `<button type="button" class="card pickable ${current?.id === e.id ? 'sel' : ''}" data-pick="${key}" data-id="${e.id}" data-name="${esc(e.name.toLowerCase())}" style="--tier:${TIER_COLORS[6]}">
      ${icon(e)}<span class="card-t"><b>${esc(e.name)}</b><small>${esc(e.type_name || '')}${owned.has(e.name) ? ' · ce l\'hai' : ''}</small></span></button>`).join('')}</div>`;

  const statRow = (i, n) => `<div class="bst ${ignored.has(i) ? 'off' : ''}" data-st="${i}"><input type="checkbox" name="k${i}" ${ignored.has(i) ? '' : 'checked'} aria-label="Considera ${ARMOR_STAT_NAMES[i]}" title="Se la togli, l'ottimizzatore fa finta che questa statistica non esista">
    <b>${ARMOR_STAT_NAMES[i]}</b><span class="bst-mv"><button type="button" data-st-mv="-1" data-n="${n}" ${n ? '' : 'disabled'} aria-label="Più importante">↑</button><button type="button" data-st-mv="1" data-n="${n}" ${n < 5 ? '' : 'disabled'} aria-label="Meno importante">↓</button></span>
    <input type="number" min="0" max="200" step="10" name="t${i}" value="${targets[i]}" aria-label="Minimo ${ARMOR_STAT_NAMES[i]}"><i class="bst-bar"><u style="left:${targets[i] / 2}%;right:${100 - maxes[i] / 2}%"></u></i><input type="number" min="0" max="200" step="10" name="u${i}" value="${maxes[i]}" aria-label="Massimo ${ARMOR_STAT_NAMES[i]}"></div>`;

  const prevGame = look ? $app.querySelector(':scope > .gx') : null; // la schermata attuale resta sopra mentre si prepara la nuova (vedi route)
  $app.innerHTML = `<h1 class="page-title">Builder</h1>
    <p class="muted">Parti da cosa ti chiede l'attività, poi scegli gli strumenti per rispondere: sottoclasse, armi, esotiche, mod e statistiche.
      Il builder controlla se la build copre quello che serve, segnala i posti sprecati e, se hai fatto l'accesso, cerca le armature giuste tra quelle che possiedi.
      Tutto resta nell'indirizzo: copialo per condividere la build.</p>
    ${saved.length ? `<section class="panel"><h3>Le tue build salvate</h3>${onAccount ? '<p class="muted">Sono sul tuo account. In <a href="#/dotazioni">Dotazioni</a> le confronti con quello che hai addosso.</p>' : ''}<div class="saved">${saved.map((b, i) => `<span class="saved-b"><a href="${B}?${b.q}${b.id ? `&l=${b.id}&n=${encodeURIComponent(b.name)}` : ''}">${esc(b.name)}</a>
      <small class="muted">${esc(b.info || '')}</small> <button class="btn-sm" data-del="${i}" title="Elimina dalla lista">×</button></span>`).join('')}</div></section>` : ''}
    <section class="panel"><h3>1 · Cosa ti chiede l'attività</h3><div id="bPlan"></div></section>
    <section class="panel"><h3>2 · Classe</h3>
      <div class="tabs">${Object.entries(BUILD_CLASSES).map(([k, l]) => `<a href="${B}?c=${k}" class="${Number(k) === cls ? 'on' : ''}">${l}</a>`).join('')}</div></section>
    <section class="panel"><h3>3 · Sottoclasse</h3>
      <div class="cards">${data.subclasses.map(s => `<a class="card ${s.id === subHash ? 'sel' : ''}" data-sub="${s.id}" href="${B}?c=${cls}&s=${s.id}">${icon(s)}<span class="card-t"><b>${esc(s.name)}</b></span></a>`).join('')}</div>
      ${sub ? `<div id="bSub">${socketBlock(sub)}</div><p id="bFrag" class="muted"></p>` : '<p class="muted">Scegli una sottoclasse per selezionare super, abilità, aspetti e frammenti.</p>'}</section>
    <section class="panel"><h3>4 · Armatura esotica</h3>
      ${x ? `<p>Scelta: <a href="${defLink(ITEM_TBL, x.id)}"><b>${esc(x.name)}</b></a> ${owned.has(x.name) ? '' : profile ? '<span class="tag">non ce l\'hai</span>' : ''} <button class="btn-sm" data-clear="x">Togli</button></p>` : ''}
      ${hasSpirits ? '<div id="bSpirits"></div>' : ''}
      ${pickList(data.exoticArmor, 'x', x, 'bExoA')}</section>
    <section class="panel"><h3>5 · Arma esotica</h3>
      ${w ? `<p>Scelta: <a href="${defLink(ITEM_TBL, w.id)}"><b>${esc(w.name)}</b></a> ${owned.has(w.name) ? '' : profile ? '<span class="tag">non ce l\'hai</span>' : ''} <button class="btn-sm" data-clear="w">Togli</button></p>` : ''}
      ${pickList(data.exoticWeapons, 'w', w, 'bExoW')}</section>
    <section class="panel"><h3>6 · Altre armi</h3>
      <p class="muted">Una per slot, oltre all'esotica. I perk che scegli contano nelle sinergie${profile ? ', e per equipaggiare il builder prende la tua copia che ne ha di più' : ''}.</p>
      <div id="bGuns"></div>
      <input type="search" id="bGunQ" class="pick-filter" placeholder="Cerca un'arma per nome" aria-label="Cerca un'arma per nome">
      <div class="cards pick-list" id="bGunList"></div></section>
    <section class="panel"><h3>7 · Mod delle armature</h3>
      <p class="muted">Fino a tre per pezzo, anche uguali. Ogni pezzo ha ${ARMOR_ENERGY} punti di energia quando è potenziato al massimo (11 se è di livello 5); una mod da +10 a una statistica ne usa ${STAT_MOD_COST}.</p>
      <div id="bMods"></div></section>
    <section class="panel"><h3>8 · Manufatto</h3><div id="bArt"></div></section>
    <section class="panel"><h3>9 · Controllo della build</h3><div id="bCheck"></div><h3>Sinergie</h3><div id="bSyn"><p class="muted">Scegli sottoclasse, armi, esotiche e mod per vedere come si collegano.</p></div></section>
    <section class="panel"><h3>10 · Statistiche e armature</h3>
      <p class="muted">Quanto vuoi in ogni statistica (0–200). I frammenti scelti sono già contati; il builder aggiunge fino a 5 mod da +10, una per pezzo, dove le mod da combattimento lasciano abbastanza energia. Se un'armatura di livello 5 si può calibrare, sceglie anche la calibrazione.</p>
      <form id="bTargets" class="bstats"><div class="bst-h"><span></span><span>Statistica</span><span>Ordine</span><span>Minimo</span><span></span><span>Massimo</span></div>${statOrder.map((i, n) => statRow(i, n)).join('')}</form>
      <p class="muted bst-note">Le più importanti in alto: contano di più quando non si arriva a tutto. Togli la spunta per ignorare una statistica; oltre il massimo i punti non valgono.</p><div id="bGoals"></div>
      ${profile ? `<div id="bOpts"></div><p><button class="btn" id="bOpt">Trova le armature tra le tue</button></p><div id="bOptOut"></div>`
        : `<p class="muted">Per cercare tra le tue armature <a href="#/me">accedi con Bungie</a>.</p>`}</section>
    ${profile ? `<section class="panel"><h3>11 · Equipaggia</h3><div id="bEq"></div><div id="bEqOut"></div></section>` : ''}
    <section class="panel"><h3>Salva e condividi</h3>
      <form id="bSave" class="filters bsave"><input name="name" placeholder="Nome della build (es. Cacciatore Vuoto invisibile) · #hashtag per raggrupparla" value="${esc(params.get('n') || '')}">
      ${profile ? '<textarea name="notes" maxlength="1000" placeholder="Note: per cosa la usi, cosa ricordarti…" aria-label="Note"></textarea>' : ''}
      <span class="bsave-acts">${profile && /^[0-9a-f-]{36}$/.test(params.get('l') || '') ? '<button class="btn">Salva cambiamenti</button><button type="button" class="btn" id="bSaveNew">Salva come nuova</button>' : `<button class="btn">${profile ? 'Salva tra le mie dotazioni' : 'Salva in questo browser'}</button>`}<button type="button" class="btn" id="bCopy">Copia link</button></span></form>
      <p class="muted" id="bSaveMsg" aria-live="polite">${profile ? 'Le dotazioni si salvano sul tuo account: le ritrovi in <a href="#/dotazioni">Dotazioni</a>, su ogni dispositivo.' : ''}</p></section>`;

  // Stato e indirizzo.
  const use = USES[params.get('u')] ? params.get('u') : '';
  const letters = (v, ok) => [...new Set(v || '')].filter(k => ok.includes(k)).join('');
  const state = { c: cls, u: use, q: use ? letters(params.get('q'), needsFor(use)) : '', v: letters(params.get('v'), Object.keys(THREATS)), z: relic?.id || '', s: subHash, p: params.get('p') || '', x: x?.id || '', w: w?.id || '', g: '', d: '', r: '', y: [...spirits].join('.'), t: targets.join('.'),
    o: /^[0-5]{6}$/.test(params.get('o') || '') && new Set(params.get('o')).size === 6 ? params.get('o') : goalFor?.order || '', h: params.get('h') === '1' ? '1' : '',
    b: (params.get('b') || '').split(',').filter(s => { const [h, n] = s.split(':'); return data.sets[h]?.perks.some(k => k.n === Number(n)); }).slice(0, 2).join(','),
    f: /^[\d.]+$/.test(params.get('f') || '') ? params.get('f') : '', e: /^[\d.]+$/.test(params.get('e') || '') ? params.get('e') : '',
    k: /^\d+(\.\d+){4}$/.test(params.get('k') || '') ? params.get('k') : '',
    a: /^[\d.]+$/.test(params.get('a') || '') ? params.get('a') : '', m: /^[0-5x](\.[0-5x]){0,4}$/.test(params.get('m') || '') && /\d/.test(params.get('m')) ? params.get('m') : '', // mod da +10, una per pezzo nell'ordine degli slot; x = nessuna
    tm: maxes.every(v => v === 200) ? '' : maxes.join('.'), i: [...ignored].sort().join('.'), xo: params.get('xo') === 'none' ? 'none' : '', am: params.get('am') === '1' || params.get('z') === '1' ? '1' : '',
    j: /^[a-z]:[\w:-]{1,60}$/.test(params.get('j') || '') ? params.get('j') : '', at: /^\d+$/.test(params.get('at') || '') ? params.get('at') : '', tg: /^\d+(\.\d+){5}$/.test(params.get('tg') || '') ? params.get('tg') : '',
    fq: (params.get('fq') || '').slice(0, 80), l: /^[0-9a-f-]{36}$/.test(params.get('l') || '') ? params.get('l') : '', n: (params.get('n') || '').slice(0, 60) };
  // Da dove è partita la build (j), l'attività (at) e il traguardo iniziale (tg) arrivano dalla guida e ci tornano. Cambiando qui gli obiettivi, tg non vale più.
  const firstTargets = state.t;
  // Le mod da +10 come lista di statistiche (senza i posti vuoti) e pezzo per pezzo (null dove non c'è).
  const statModList = () => (state.m ? state.m.split('.') : []).filter(v => v !== 'x').map(Number);
  const statModSlots = () => ARMOR_SLOTS.map((_, i) => { const v = (state.m ? state.m.split('.') : [])[i]; return v == null || v === 'x' ? null : Number(v); });
  // L'attività scelta nella guida: quali campioni e scudi dichiara Bungie per quella difficoltà (le pagine del gioco li confrontano con le armi).
  if (prevGame) { $app.classList.add('gx-pending'); $app.append(prevGame); }
  const activity = look && state.at ? await api(`brief/${state.at}`).then(a => { const lv = a?.levels?.find(l => l.hash === state.at); return lv ? { name: a.name, label: lv.label, champions: lv.champions || [], shields: lv.shields || [], hash: state.at, type: a.type || '', image: img(a.image || ''), size: lv.size || 0, levels: (a.levels || []).map(l => ({ hash: l.hash, label: l.label })) } : null; }, () => null) : null;
  const query = () => {
    const q = new URLSearchParams();
    if (state.t !== firstTargets) state.tg = '';
    for (const [k, v] of Object.entries(state)) if (v !== '' && v != null && !(k === 't' && !state.u && /^0(\.0)*$/.test(v))) q.set(k, v);
    return q.toString();
  };
  const gunsAndMods = () => {
    state.g = [...guns.values()].map(g => [g.id, [...g.sel.values()].join('.')].filter(Boolean).join(':')).join(',');
    state.r = [...art].join('.'); state.z = relic?.id || '';
    state.d = ARMOR_SLOTS.some(s => mods[s].length) ? ARMOR_SLOTS.map(s => mods[s].map(m => m.hash).join('.')).join('-') : '';
  };
  gunsAndMods();
  let onSync = null; // la variante di impaginazione aggiorna il suo riepilogo a ogni cambio
  // Annulla e ripeti: ogni stato della build è il suo indirizzo; la cronologia vive nella scheda del browser.
  const H = (() => { try { return JSON.parse(sessionStorage.getItem('b-hist')) || {}; } catch { return {}; } })();
  H.past ||= []; H.future ||= [];
  const record = (q) => {
    if (H.cur === q) return;
    if (H.cur != null) { H.past = [...H.past, H.cur].slice(-60); H.future = []; }
    H.cur = q;
    sessionStorage.setItem('b-hist', JSON.stringify(H));
  };
  const travel = (from, to) => {
    if (!H[from].length) return;
    H[to] = [...H[to], H.cur]; H.cur = H[from].pop();
    sessionStorage.setItem('b-hist', JSON.stringify(H));
    location.hash = `${B}?${H.cur}`;
  };
  const sync = () => { const q = query(); history.replaceState(null, '', `${B}?${q}`); record(q); onSync?.(); };
  // Abilità, aspetti e frammenti scelti per ogni sottoclasse (per classe, in questa scheda): cambiando sottoclasse si mettono da parte
  // e tornandoci si ritrovano. Una sottoclasse mai toccata parte da quelli di base.
  const PICKS_KEY = `b-picks-${cls}`;
  const readPicks = () => { try { return JSON.parse(sessionStorage.getItem(PICKS_KEY) || '{}'); } catch { return {}; } };
  const keepPicks = () => { if (!subHash) return; const all = readPicks(); if (state.p) all[subHash] = state.p; else delete all[subHash]; sessionStorage.setItem(PICKS_KEY, JSON.stringify(all)); };
  const picksOf = (id) => readPicks()[id] || '';
  // Cambiando sottoclasse resta tutto il resto della build.
  document.querySelectorAll('[data-sub]').forEach(a => a.onclick = (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (a.dataset.sub !== subHash) { keepPicks(); state.s = a.dataset.sub; state.p = picksOf(a.dataset.sub); }
    location.hash = `${B}?${query()}`;
  });
  // Elemento della super (quello a cui rispondono le mod armoniche): sul prismatico lo dice la super scelta, altrove è quello della sottoclasse.
  const superEl = () => {
    const kinds = [[/arco/i, 'arco'], [/solar/i, 'solare'], [/vuoto/i, 'vuoto'], [/stasi/i, 'stasi'], [/telascura/i, 'telascura']];
    const read = (l) => l.map(p => kinds.find(([re]) => re.test(p.type || ''))?.[1]).find(Boolean) || '', supers = chosen().filter(p => /^(super|abilità super)/i.test(p.type || ''));
    return read(supers) || (/prismatic/i.test(sub?.name || '') ? '' : read([...plugOf.values()]));
  };
  const chosenPieces = () => profile ? buildPieces(profile, cls, state.a ? state.a.split('.') : [], [x?.name, w?.name], [...guns.values()],
    (it) => (idsOf('f').includes(it.instanceId) ? 10 : 0) + (it.name === x?.name ? [...spirits].filter(h => it.perks?.some(k => k.hash === h)).length : 0)) : { list: [], lost: 0 };

  // Sottoclasse: stesse regole del calcolatore (i frammenti dipendono dagli slot dati dagli aspetti).
  const sockets = sub ? sub.sockets.flatMap(c => c.sockets).filter(s => pickable(sub, s)) : [];
  const byKey = new Map(sockets.map(s => [sockKey(s), s]));
  const plugOf = new Map(sockets.flatMap(s => s.plugs.map(p => [`${sockKey(s)}:${p.hash}`, p])));
  const groupOf = new Map(sockets.flatMap(s => (s.indexes || [s.index]).map(i => [String(i), sockKey(s)])));
  const sel = new Map();
  let touched = !!state.p;
  if (state.p) for (const part of state.p.split(',')) {
    const [i, hs] = part.split(':'), k = groupOf.get(i);
    if (k) sel.set(k, [...new Set([...(sel.get(k) || []), ...(hs || '').split('.').filter(h => plugOf.has(`${k}:${h}`))])].slice(0, byKey.get(k).count || 1));
  } else for (const s of sockets) if (s.initial) sel.set(sockKey(s), [s.initial]);
  const chosen = () => [...sel.entries()].flatMap(([k, hs]) => hs.map(h => plugOf.get(`${k}:${h}`)).filter(Boolean));
  const capacity = () => chosen().reduce((a, p) => a + (p.cap || 0), 0);
  const maxFor = (s) => s.limit === 'cap' ? Math.min(s.count, capacity()) : (s.count || 1);
  const bonus = () => ARMOR_STATS.map(h => chosen().reduce((a, p) => a + (p.stats?.[h] || 0), 0));

  // Spettro dock: questions about this build, with the build itself attached in plain words for Claude.
  if (sub) {
    const describe = () => {
      const byType = new Map();
      for (const p of chosen()) { const t = (p.type || 'Altro').split(' | ')[0]; byType.set(t, [...(byType.get(t) || []), p.name]); }
      const tg = (state.t || '').split('.').map(Number);
      const goals = ARMOR_STAT_NAMES.map((n, i) => tg[i] ? `${n} ${tg[i]}` : '').filter(Boolean);
      const b = bonus().map((v, i) => v ? `${ARMOR_STAT_NAMES[i]} ${signed(v)}` : '').filter(Boolean);
      return ['La mia build su BlueGhost:', `- Classe: ${BUILD_CLASSES[cls]}`, state.u ? `- Serve per: ${USES[state.u].label}${state.q ? ` (${[...state.q].map(k => NEEDS[k].toLowerCase()).join(', ')})` : ''}` : '', `- Sottoclasse: ${sub.name}`,
        ...[...byType].map(([t, ns]) => `- ${t}: ${ns.join(', ')}`),
        x ? `- Armatura esotica: ${x.name}${profile && !owned.has(x.name) ? ' (non ce l\'ho)' : ''}` : '- Armatura esotica: da scegliere',
        w ? `- Arma esotica: ${w.name}${profile && !owned.has(w.name) ? ' (non ce l\'ho)' : ''}` : '- Arma esotica: da scegliere',
        ...[...guns.values()].map(g => `- ${g.name} (${g.type_name})${gunPerks(g).length ? `: ${gunPerks(g).map(p => p.name).join(', ')}` : ''}`),
        ...ARMOR_SLOTS.filter(s => mods[s].length).map(s => `- Mod ${SLOT_LABEL[s].toLowerCase()}: ${mods[s].map(m => m.name).join(', ')}`),
        relic ? `- Manufatto: ${relic.name}${art.size ? ` (${artOn().map(p => p.name).join(', ')})` : ''}` : '',
        goals.length ? `- Statistiche che voglio: ${goals.join(', ')}` : '', b.length ? `- Effetto dei frammenti: ${b.join(', ')}` : '',
        `Link: ${location.href.split('#')[0]}#/b?${query()}`].filter(Boolean).join('\n');
    };
    const picks = () => chosen().length;
    setGhostContext({ route: 'b', title: `${sub.name} · ${BUILD_CLASSES[cls]}`, icon: img(sub.icon || data.subclasses.find(e => e.id === subHash)?.icon || ''),
      get sub() { return [`${picks()} scelte`, x?.name, w?.name].filter(Boolean).join(' · '); },
      attach: describe,
      questions: [
        { q: 'Migliora questa build: cosa cambieresti e perché?' },
        { q: 'Che aspetti e frammenti si abbinano meglio a questa build?' },
        { q: x ? `${x.name} è l'esotica giusta qui, o ne ho una migliore?` : 'Che armatura esotica tra le mie sceglieresti per questa build?' },
        { q: 'Quali armi del mio deposito vanno con questa build?' },
        { q: 'Con le armature che ho, arrivo a queste statistiche?' },
      ] });
  } else setGhostContext(null);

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
    state.p = !touched ? '' : [...sel.entries()].filter(([, hs]) => hs.length).map(([k, hs]) => `${k}:${hs.join('.')}`).join(',');
    sync();
    renderSynergies();
    const eq = document.getElementById('bEqOut');
    if (eq) eq.innerHTML = '';
  };
  document.querySelectorAll('#bSub [data-s][data-h]').forEach(b => b.onclick = () => {
    const s = byKey.get(b.dataset.s), k = b.dataset.s, list = [...(sel.get(k) || [])];
    const i = list.indexOf(b.dataset.h);
    if (i >= 0) list.splice(i, 1);
    else if (list.length < maxFor(s)) list.push(b.dataset.h);
    else if (maxFor(s) === 1) list.splice(0, 1, b.dataset.h);
    else return;
    sel.set(k, list);
    touched = true;
    renderSub();
  });

  // Spiriti: con l'accesso solo quelli delle tue copie, e scelto il primo solo quelli che ci vanno insieme.
  const renderSpirits = () => {
    const box = document.getElementById('bSpirits');
    if (!box) return;
    const copies = armor.filter(p => p.name === x.name).map(p => (p.perks || []).map(k => k.hash).filter(h => data.spirits.some(s => s.hash === h)));
    const ok = (h) => !copies.length || copies.some(c => c.includes(h) && [...spirits].every(s => c.includes(s)));
    const list = data.spirits.filter(s => spirits.has(s.hash) || !copies.length || copies.some(c => c.includes(s.hash)));
    box.innerHTML = `<p class="muted">Ogni copia ha due Spiriti. ${copies.length ? `Ne hai ${copies.length === 1 ? 'una' : copies.length}: ecco i loro.` : 'Scegli quelli che vuoi.'}</p>
      <p class="bopt-order">${list.map(s => `<button type="button" class="btn-sm ${spirits.has(s.hash) ? 'on' : ''}" data-spirit="${s.hash}" aria-pressed="${spirits.has(s.hash)}" ${!spirits.has(s.hash) && (spirits.size >= 2 || !ok(s.hash)) ? 'disabled' : ''}>${esc(s.name)}</button>`).join('')}</p>`;
    box.querySelectorAll('[data-spirit]').forEach(b => b.onclick = () => {
      if (!spirits.delete(b.dataset.spirit)) spirits.add(b.dataset.spirit);
      state.y = [...spirits].join('.');
      sync(); renderSpirits(); renderSynergies(); renderEquip();
    });
  };

  // Altre armi: quelle scelte, con le colonne di perk e le tue copie.
  const ownedGuns = profile ? [...profile.vault, ...profile.characters.flatMap(c => [...c.weapons, ...c.carried])].filter(it => it.itemType === 3 && it.instanceId && SLOT_LABEL[it.slot]) : [];
  const dropPiece = (slot) => { // toglie dai pezzi scelti quello dello slot
    if (!state.a || !profile) return;
    const inSlot = new Set(ownedGuns.filter(it => it.slot === slot).map(it => it.instanceId));
    state.a = state.a.split('.').filter(id => !inSlot.has(id)).join('.');
  };
  const gunsChanged = () => { gunsAndMods(); sync(); renderGuns(); renderMods(); renderArt(); renderSynergies(); renderEquip(); };
  const renderGuns = () => {
    const box = document.getElementById('bGuns');
    box.innerHTML = [...guns.values()].map(g => {
      const mine = ownedGuns.filter(it => it.name === g.name).sort((a, b) => perkMatch(g, b) - perkMatch(g, a) || (b.power || 0) - (a.power || 0));
      const n = gunPerks(g).length, inUse = chosenPieces().list.find(it => it.name === g.name);
      return `<div class="bgun" data-slot="${g.slot}"><div class="bgun-head">${icon(g)}<span><a href="${defLink(ITEM_TBL, g.id)}"><b>${esc(g.name)}</b></a>
        <small class="muted">${esc(g.type_name)} · ${SLOT_LABEL[g.slot]}${profile && !mine.length ? ' · non ce l\'hai' : ''}</small></span> <button type="button" class="btn-sm" data-gun-del>Togli</button></div>
        <div class="sockets">${g.columns.map(c => `<div class="socket"><div class="socket-head">${esc(c.plugs[0].type || 'Perk')}</div>${c.plugs.map(p => `<button type="button" class="plug ${g.sel.get(c.i) === p.hash ? 'sel' : ''} ${p.canRoll ? '' : 'retired'}" data-col="${c.i}" data-perk="${p.hash}" aria-pressed="${g.sel.get(c.i) === p.hash}" title="${esc(p.description || '')}">${icon(p, 'sm')}<span><b>${esc(p.name)}</b>${p.canRoll ? '' : '<small>non più ottenibile</small>'}</span></button>`).join('')}</div>`).join('')}</div>
        ${mine.length ? `<details><summary>Le tue copie: ${mine.length}${n ? ` · la migliore ha ${perkMatch(g, mine[0])} dei ${n} perk scelti` : ''}</summary>
          <div class="bgun-mine">${mine.map(it => `<div>${ownedCard(it, { where: n ? `${perkMatch(g, it)} perk su ${n}` : '' })}<button type="button" class="btn-sm" data-copy="${it.instanceId}">${it === inUse ? 'In uso · copia i perk' : 'Usa questa'}</button></div>`).join('')}</div></details>` : ''}</div>`;
    }).join('');
    box.querySelectorAll('.bgun').forEach(el => {
      const g = guns.get(el.dataset.slot), open = () => { const d = document.querySelector(`#bGuns [data-slot="${g.slot}"] details`); if (d) d.open = true; };
      el.querySelector('[data-gun-del]').onclick = () => { guns.delete(g.slot); dropPiece(g.slot); gunsChanged(); };
      el.querySelectorAll('[data-perk]').forEach(b => b.onclick = () => {
        const i = Number(b.dataset.col), was = el.querySelector('details')?.open, tops = [...el.querySelectorAll('.socket')].map(s => s.scrollTop);
        if (g.sel.get(i) === b.dataset.perk) g.sel.delete(i); else g.sel.set(i, b.dataset.perk);
        gunsChanged();
        if (was) open();
        const now = document.querySelector(`#bGuns [data-slot="${g.slot}"]`);
        now.querySelectorAll('.socket').forEach((s, k) => { s.scrollTop = tops[k]; });
        now.querySelector(`[data-perk="${b.dataset.perk}"][data-col="${i}"]`)?.focus({ preventScroll: true });
      });
      // La tua copia porta con sé i suoi perk (la versione può essere una ristampa diversa da quella cercata).
      el.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
        const it = ownedGuns.find(o => o.instanceId === b.dataset.copy), fresh = await loadGun(it.hash, (it.perks || []).map(p => p.hash));
        if (!fresh || !document.contains(el)) return;
        dropPiece(g.slot);
        guns.set(g.slot, fresh);
        state.a = [...(state.a ? state.a.split('.') : []), it.instanceId].join('.');
        gunsChanged(); open();
      });
    });
  };
  let gunTimer, gunAsk = 0;
  document.getElementById('bGunQ').oninput = (e) => {
    clearTimeout(gunTimer);
    const q = e.target.value.trim(), ask = ++gunAsk, out = document.getElementById('bGunList');
    if (q.length < 2) { out.innerHTML = ''; return; }
    gunTimer = setTimeout(async () => {
      const rows = (await api(`search?sec=armi&dedupe=1&limit=40&q=${encodeURIComponent(q)}`)).rows.filter(r => r.tier_type !== 6);
      if (ask !== gunAsk || !document.contains(out)) return;
      out.innerHTML = rows.map(r => `<button type="button" class="card pickable" data-gun="${r.id}" style="--tier:${TIER_COLORS[r.tier_type]}">${icon(r)}<span class="card-t"><b>${esc(r.name)}</b><small>${esc(r.type_name || '')}${owned.has(r.name) ? ' · ce l\'hai' : ''}</small></span></button>`).join('') || '<p class="muted">Nessuna arma non esotica con questo nome.</p>';
      out.querySelectorAll('[data-gun]').forEach(b => b.onclick = async () => {
        const g = await loadGun(b.dataset.gun);
        if (!g?.slot || !document.contains(out)) return;
        dropPiece(g.slot);
        guns.set(g.slot, g);
        gunsAndMods();
        if (w?.slot === g.slot) { state.w = ''; location.hash = `${B}?${query()}`; return; } // prende il posto dell'esotica
        e.target.value = ''; out.innerHTML = '';
        gunsChanged();
        document.querySelector(`#bGuns [data-slot="${g.slot}"]`).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }, 250);
  };

  // Prima domanda: cosa chiede il gioco. Da qui dipendono controllo, mod, statistiche e bonus consigliati.
  const weaponsOn = () => [...(w ? [w] : []), ...guns.values()].map(g => ({ ...g, exotic: g === w }));
  const toggles = (list, on, attr) => `<span class="bopt-order">${list.map(([k, l]) => `<button type="button" class="btn-sm ${on.includes(k) ? 'on' : ''}" ${attr}="${k}" aria-pressed="${on.includes(k)}">${esc(l)}</button>`).join('')}</span>`;
  // L'altra metà della coppia: stessa sottoclasse e stesse armi, il resto da rifare per l'altro momento.
  const pairLink = () => {
    const q = new URLSearchParams(query()), to = state.u === 'd' ? 'i' : 'd', needs = letters(state.q, needsFor(to)), g = goals(to, needs);
    for (const k of ['d', 'm', 'k', 'b', 'f', 'e', 'r', 'z', 'h', 'q']) q.delete(k);
    const guns = chosenPieces().list.filter(it => it.itemType === 3).map(it => it.instanceId);
    if (guns.length) q.set('a', guns.join('.')); else q.delete('a');
    q.set('u', to); if (needs) q.set('q', needs);
    q.set('t', g.t.join('.')); q.set('o', g.order);
    return `${B}?${q}`;
  };
  const renderPlan = () => {
    const box = document.getElementById('bPlan');
    box.innerHTML = `<p class="muted">Nessuna build va bene ovunque: dimmi per quale momento ti serve e cosa ti aspetta. Il resto della pagina si regola di conseguenza.</p>
      <div class="bopt"><b>Momento</b> ${toggles(Object.entries(USES).map(([k, x]) => [k, x.label]), state.u, 'data-use')}</div>
      ${state.u ? `<p class="muted">${esc(USES[state.u].hint)}</p>
        <div class="bopt"><b>Cosa ti aspetta</b> ${toggles(needsFor(state.u).map(k => [k, NEEDS[k]]), state.q, 'data-need')}</div>
        <div class="bopt"><b>Da cosa ti difendi</b> ${toggles(Object.entries(THREATS).map(([k, x]) => [k, x[0]]), state.v, 'data-threat')}</div>
        ${['i', 'd'].includes(state.u) ? `<p><button type="button" class="btn-sm" data-pair>${state.u === 'd' ? 'Prepara la versione per l\'incontro' : 'Prepara la versione per i danni al boss'}</button> <small class="muted">Tiene sottoclasse, esotiche e armi; mod, manufatto e statistiche si rifanno. Salva prima questa.</small></p>` : ''}` : ''}
      <details class="bmethod"><summary>Come ragiona il builder</summary><ol>
        <li><b>Prima la domanda, poi la risposta.</b> Cosa chiede l'attività: limiti, meccaniche, il tuo ruolo, i nemici. Poi si scelgono i pezzi.</li>
        <li><b>Parti da quello che è già forte.</b> Un pezzo eccellente da solo vale più di una combinazione che lo insegue.</li>
        <li><b>Chiediti cosa noterai davvero.</b> Due pezzi che parlano della stessa cosa non fanno per forza una build migliore.</li>
        <li><b>Ogni posto ha un prezzo.</b> La quinta fonte di una cosa che hai già in abbondanza occupa il posto di qualcosa che ti manca.</li>
        <li><b>Non pagare due volte lo stesso ruolo.</b> Un'arma che fa più lavori libera gli altri posti.</li>
        <li><b>Cambia un pezzo alla volta.</b> Dopo una sconfitta correggi quello che è mancato, senza rifare tutto.</li></ol>
        <p class="muted">Principi, soglie e consigli ripresi dal video <a href="${SOURCE.url}" target="_blank" rel="noopener">${SOURCE.title}</a> di ${SOURCE.author} (dicembre 2026): l'opinione di un giocatore esperto, non dati ufficiali.</p></details>`;
    const changed = (sel) => { sync(); renderPlan(); renderMods(); renderArt(); renderOpts(); renderGoals(); renderSynergies(); box.querySelector(sel)?.focus({ preventScroll: true }); };
    box.querySelectorAll('[data-use]').forEach(b => b.onclick = () => {
      state.u = state.u === b.dataset.use ? '' : b.dataset.use;
      state.q = state.u ? letters(state.q, needsFor(state.u)) : '';
      changed(`[data-use="${b.dataset.use}"]`);
    });
    for (const [attr, key] of [['need', 'q'], ['threat', 'v']]) box.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => {
      const k = b.dataset[attr];
      state[key] = state[key].includes(k) ? state[key].replace(k, '') : state[key] + k;
      changed(`[data-${attr}="${k}"]`);
    });
    const pair = box.querySelector('[data-pair]');
    if (pair) pair.onclick = () => { location.hash = pairLink(); };
  };
  // Obiettivi consigliati per il momento scelto.
  const renderGoals = () => {
    const box = document.getElementById('bGoals');
    if (!state.u) { box.innerHTML = '<p class="muted">Scegli il momento in Attività per avere degli obiettivi di partenza.</p>'; return; }
    const g = goals(state.u, state.q), text = g.t.map((v, i) => v ? `${ARMOR_STAT_NAMES[i]} ${v}` : '').filter(Boolean).join(' · ');
    box.innerHTML = `<p><button type="button" class="btn-sm" data-goals>Usa gli obiettivi consigliati</button> <small class="muted">${esc(USES[state.u].label)}: ${text}. Oltre 70 ogni punto rende meno; a 100 ci porti solo l'abilità che vuoi riavere in fretta. Dieci punti in più o in meno non si notano.</small></p>`;
    box.querySelector('[data-goals]').onclick = () => {
      state.o = g.order;
      g.t.forEach((v, i) => { tf[`t${i}`].value = v; if (Number(tf[`u${i}`].value) < v) tf[`u${i}`].value = 200; });
      sortStats([...g.order].map(Number)); tf.oninput(); renderOpts();
    };
  };

  // Mod delle armature, con l'energia di ogni pezzo.
  const renderMods = () => {
    const box = document.getElementById('bMods'), opened = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.slot));
    const tops = Object.fromEntries([...box.querySelectorAll('details')].map(d => [d.dataset.slot, d.querySelector('.bmod-list').scrollTop]));
    const list = chosenPieces().list;
    // Le mod consigliate riempiono solo i pezzi ancora vuoti.
    const free = ARMOR_SLOTS.filter(s => !mods[s].length), canFill = state.u && free.length;
    box.innerHTML = (canFill ? `<p><button type="button" class="btn-sm" data-fill>${free.length === 5 ? 'Parti dalle mod consigliate' : 'Riempi i pezzi vuoti con le mod consigliate'}</button> <small class="muted">${esc(USES[state.u].label)}${weaponsOn().length ? '' : ': scegli prima le armi, così le mod sono del loro elemento'}. È un punto di partenza da adattare.</small></p>` : '') + ARMOR_SLOTS.map(s => {
      const piece = list.find(it => it.slot === s), cap = Math.max(ARMOR_ENERGY, piece?.energy?.capacity || 0), used = usedBy(s);
      return `<details class="bmod" data-slot="${s}" ${opened.has(s) ? 'open' : ''}><summary><b>${SLOT_LABEL[s]}</b> <span class="muted">energia ${used} di ${cap}${cap - used < STAT_MOD_COST ? ' · niente spazio per una mod da +10' : ''}${piece?.energy && piece.energy.capacity < used ? ` · il tuo pezzo oggi ne ha ${piece.energy.capacity}` : ''}</span>
        <span class="bmod-sel">${mods[s].map((m, i) => `<button type="button" class="btn-sm" data-mod-del="${i}" title="Togli ${esc(m.name)}">${esc(m.name)} ×</button>`).join('')}</span></summary>
        <div class="bmod-list">${data.mods[s].map(m => { const why = mods[s].length >= 3 ? 'Hai già tre mod su questo pezzo' : used + m.cost > cap ? 'Energia insufficiente' : ''; return `<button type="button" class="plug ${mods[s].includes(m) ? 'sel' : ''}" data-mod="${m.hash}" ${why ? `disabled title="${why}"` : ''}>${icon(m, 'sm')}<span><b>${esc(m.name)}</b><small>${m.cost} energia${m.cheap ? ` · ${m.cheap} con il manufatto` : ''}</small><small class="plug-desc">${esc(m.description || '')}</small></span></button>`; }).join('')}</div></details>`;
    }).join('');
    const fill = box.querySelector('[data-fill]');
    if (fill) fill.onclick = () => {
      const want = suggestMods({ use: state.u, needs: state.q, threats: state.v, weapons: weaponsOn(), cls, element: superEl() });
      for (const s of free) for (const n of want[s]) { const m = data.mods[s].find(m => m.name === n); if (m && mods[s].length < 3 && usedBy(s) + m.cost <= ARMOR_ENERGY) mods[s].push(m); }
      gunsAndMods(); sync(); renderMods(); renderSynergies(); renderEquip();
    };
    box.querySelectorAll('details').forEach(d => {
      const s = d.dataset.slot, changed = () => { gunsAndMods(); sync(); renderMods(); renderSynergies(); renderEquip(); };
      if (d.open) d.querySelector('.bmod-list').scrollTop = tops[s] || 0;
      d.querySelectorAll('[data-mod-del]').forEach(b => b.onclick = (e) => { e.preventDefault(); mods[s].splice(Number(b.dataset.modDel), 1); changed(); });
      d.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => {
        mods[s].push(modOf(s, b.dataset.mod)); changed();
        document.querySelector(`#bMods [data-slot="${s}"] [data-mod="${b.dataset.mod}"]`)?.focus({ preventScroll: true });
      });
    });
  };

  // Manufatto: uno tra sette, con sette posti. I due di terzo grado sono i più contesi, quindi si parte da lì.
  const renderArt = () => {
    const box = document.getElementById('bArt');
    if (!data.artifacts.length) { box.innerHTML = '<p class="muted">Bungie non pubblica i manufatti in questo momento.</p>'; return; }
    const worn = profile?.characters.find(c => c.classType === cls), hint = (A) => state.u && ARTIFACT_USE[A.id] ? ARTIFACT_USE[A.id][state.u === 'd' ? 'd' : 'i'] : '';
    const on = new Set(worn?.artifactId === relic?.id ? worn?.artifact : []), off = [...art].filter(h => !on.has(h)).length, guns = weaponsOn();
    box.innerHTML = `<p class="muted">Se ne usa uno alla volta, con sette posti: ${ART_SLOTS.filter(g => g === 1).length} per il primo grado, ${ART_SLOTS.filter(g => g === 2).length} fino al secondo, ${ART_SLOTS.filter(g => g === 3).length} per qualsiasi grado. Si attiva solo in gioco, dal menu del personaggio.</p>
      <div class="cards">${data.artifacts.map(A => `<button type="button" class="card pickable ${A === relic ? 'sel' : ''}" data-relic="${A.id}" aria-pressed="${A === relic}">${icon(A)}<span class="card-t"><b>${esc(A.name)}</b><small>${[worn?.artifactId === A.id ? 'ce l\'hai addosso' : '', hint(A) ? `per ${esc(hint(A))}` : ''].filter(Boolean).join(' · ')}</small></span></button>`).join('')}</div>
      ${worn?.artifactId && worn.artifact.some(h => data.artifacts.some(A => perksOf(A).some(p => p.hash === h))) ? '<p><button type="button" class="btn-sm" data-art-mine>Copia quello che hai addosso</button></p>' : ''}
      ${relic ? `<p><b>${art.size} di 7 posti usati.</b> ${art.size && on.size ? (off ? `Da attivare in gioco: ${off}.` : 'Le hai già tutte attive.') : ''}</p>
      ${[...relic.tiers].reverse().map(t => `<h4>Grado ${t.grade}</h4>
        <div class="bmod-list bart">${t.perks.map(p => { const full = !art.has(p.hash) && !artRoom(p.hash), idle = idlePerk(p, guns);
          return `<button type="button" class="plug ${art.has(p.hash) ? 'sel' : ''}" data-art="${p.hash}" aria-pressed="${art.has(p.hash)}" ${full ? 'disabled title="Non ci sono più posti per questo grado"' : ''}>${icon(p, 'sm')}<span><b>${esc(p.name)}</b>${on.has(p.hash) ? '<small>attiva in gioco</small>' : ''}${idle ? `<small>${esc(idle)}</small>` : ''}<small class="plug-desc">${esc(p.description || '')}</small></span></button>`; }).join('')}</div>`).join('')}` : ''}`;
    const changed = () => { gunsAndMods(); sync(); renderArt(); renderSynergies(); };
    box.querySelectorAll('[data-relic]').forEach(b => b.onclick = () => {
      const next = data.artifacts.find(A => A.id === b.dataset.relic);
      relic = next === relic ? null : next; art.clear(); changed();
      box.querySelector(`[data-relic="${b.dataset.relic}"]`)?.focus({ preventScroll: true });
    });
    box.querySelectorAll('[data-art]').forEach(b => b.onclick = () => {
      if (!art.delete(b.dataset.art)) art.add(b.dataset.art);
      changed();
      box.querySelector(`[data-art="${b.dataset.art}"]`)?.focus({ preventScroll: true });
    });
    const mine = box.querySelector('[data-art-mine]');
    if (mine) mine.onclick = () => { relic = data.artifacts.find(A => A.id === worn.artifactId) || relic; art.clear(); for (const h of worn.artifact) if (gradeOf(h) && artRoom(h)) art.add(h); changed(); };
  };

  // Controllo: la build risponde a quello che chiede l'attività? E quali posti sono sprecati?
  const renderCheck = (parts = [], kws = {}) => {
    const box = document.getElementById('bCheck');
    if (!box) return;
    const guns = weaponsOn();
    const { cover, checks } = reviewBuild({ use: state.u, needs: state.q, threats: state.v, weapons: guns, mods, art: artOn(), targets: state.t.split('.').map(Number),
      parts: parts.map(p => ({ name: p.name, type: p.from, superLoop: p.name === x?.name && /\bsuper\b/i.test((x.effect || []).map(e => e.text).join(' ')), produces: (kws[p.id] || []).filter(k => k.roles.includes('genera')).map(k => k.id) })) });
    const row = (tag, cls, html) => `<li><span class="tag ${cls}">${tag}</span> <span>${html}</span></li>`;
    const jobs = guns.map(g => [g.name, rolesOf(g).map(r => ROLE_LABEL[r]).join(', ')]).filter(x => x[1]);
    box.innerHTML = `${!state.u ? '<p class="muted">Scegli il momento in Attività: il controllo sarà molto più preciso.</p>' : ''}
      ${jobs.length ? `<p class="muted">Le tue armi: ${jobs.map(([n, r]) => `<b>${esc(n)}</b> per ${esc(r)}`).join('; ')}.</p>` : ''}
      ${cover.length ? `<h4>Cosa ti serve</h4><ul class="bcheck">${cover.map(c => row(c.ok ? 'Coperto' : 'Scoperto', c.ok ? 'ok' : 'bad', `<b>${esc(c.label)}</b>${c.ok ? (c.by.length ? `: ${esc(c.by.slice(0, 6).join(', '))}` : '') : `. ${esc(c.text)}`}`)).join('')}</ul>` : ''}
      ${checks.length ? `<h4>Posti da rivedere</h4><ul class="bcheck">${checks.map(c => row(c.level === 'bad' ? 'Da cambiare' : 'Da valutare', c.level, esc(c.text))).join('')}</ul>` : parts.length ? '<p>Nessun posto sprecato tra le scelte fatte finora.</p>' : ''}`;
  };

  // Sinergie: per ogni parola chiave, chi nella build la genera e chi ne approfitta.
  let synTimer;
  const renderSynergies = () => {
    clearTimeout(synTimer);
    synTimer = setTimeout(async () => {
      const parts = [...chosen().map(p => ({ id: p.hash, name: p.name, from: p.type || 'Sottoclasse' })),
        ...(x ? [{ id: x.id, name: x.name, from: 'Armatura esotica' }] : []), ...data.spirits.filter(s => spirits.has(s.hash)).map(s => ({ id: s.hash, name: s.name, from: 'Armatura esotica' })), ...(w ? [{ id: w.id, name: w.name, from: 'Arma esotica' }] : []),
        ...[...guns.values()].flatMap(g => [{ id: g.id, name: g.name, from: 'Arma' }, ...gunPerks(g).map(p => ({ id: p.hash, name: p.name, from: g.name }))]),
        ...ARMOR_SLOTS.flatMap(s => [...new Set(mods[s])].map(m => ({ id: m.hash, name: m.name, from: 'Mod' }))),
        ...artOn().map(p => ({ id: p.hash, name: p.name, from: 'Manufatto' }))];
      const box = document.getElementById('bSyn');
      if (!box) return;
      if (!parts.length) { renderCheck(); box.innerHTML = '<p class="muted">Scegli sottoclasse, armi, esotiche e mod per vedere come si collegano.</p>'; return; } // nel frattempo la pagina può essere cambiata
      const kws = await api(`kwfor?ids=${parts.map(p => p.id).join(',')}`);
      const scene = sceneOf([...chosen(), ...(w ? [{ name: w.name, type: w.type_name, element: w.element }] : []), ...[...guns.values()], ...parts.map(p => ({ name: p.name, kws: kws[p.id] || [] }))]); // l'ultima parte serve alle condizioni su altre parole chiave
      for (const id in kws) kws[id] = hold({ kws: kws[id] }, scene).kws;
      renderCheck(parts, kws);
      const by = new Map();
      for (const p of parts) for (const k of kws[p.id] || []) {
        if (!k.roles.length) continue;
        if (!by.has(k.id)) by.set(k.id, { ...k, genera: [], sfrutta: [] });
        for (const r of k.roles) if (!by.get(k.id)[r].some(x => x.name === p.name)) by.get(k.id)[r].push(p);
      }
      const all = [...by.values()];
      const names = (l) => l.map(p => `<b>${esc(p.name)}</b>`).join(', ');
      const works = all.filter(k => k.genera.length && k.sfrutta.some(s => !k.genera.includes(s)));
      const missing = all.filter(k => !k.genera.length && k.sfrutta.length);
      const chip = (k) => kwChip({ ...k, roles: null });
      const unused = all.filter(k => k.genera.length && !k.sfrutta.some(s => !k.genera.includes(s)));
      box.innerHTML = `${works.length ? `<h4>Si alimentano a vicenda</h4><ul class="syn">${works.map(k => `<li>${chip(k)} ${names(k.genera)} la genera; ${names(k.sfrutta.filter(s => !k.genera.includes(s)))} ne approfitta.${k.genera.length > 2 ? ` <small class="muted">Hai già ${k.genera.length} fonti: un'altra si noterebbe poco.</small>` : ''}</li>`).join('')}</ul>` : ''}
        ${missing.length ? `<h4>Manca chi la genera</h4><ul class="syn">${missing.map(k => `<li>${chip(k)} ${names(k.sfrutta)} ne approfitta, ma niente nella build la genera. <a href="#/k/${k.id}">Cosa la genera →</a></li>`).join('')}</ul>` : ''}
        ${unused.length ? `<h4>Generate, senza altri pezzi che ne approfittano</h4><p class="muted">Non è un errore: molti effetti sono forti da soli. Aggiungi un pezzo solo se lo noteresti in gioco.</p><ul class="syn">${unused.map(k => `<li>${chip(k)} da ${names(k.genera)}. <a href="#/k/${k.id}">Cosa ne approfitta →</a></li>`).join('')}</ul>` : ''}
        ${!all.length ? '<p class="muted">Nessuna parola chiave trovata nei pezzi scelti.</p>' : ''}
        <p class="muted">Collegamenti ricavati dalle descrizioni di Bungie: un aiuto per orientarsi. Una build con meno sinergie ma che copre quello che ti serve è una build migliore.</p>`;
    }, 250);
  };

  // Esotiche.
  document.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { 
    if (b.dataset.pick === 'x') state.m = state.k = state.y = '';
    else { const slot = data.exoticWeapons.find(e => e.id === b.dataset.id)?.slot; guns.delete(slot); gunsAndMods(); } // l'esotica prende lo slot
    state[b.dataset.pick] = b.dataset.id; location.hash = `${B}?${query()}`; });
  document.querySelectorAll('[data-clear]').forEach(b => b.onclick = () => { state[b.dataset.clear] = ''; location.hash = `${B}?${query()}`; });
  document.querySelectorAll('.pick-filter[data-filter]').forEach(inp => inp.oninput = () => {
    const q = inp.value.trim().toLowerCase();
    document.querySelectorAll(`#${inp.dataset.filter} [data-name]`).forEach(c => { c.hidden = !!q && !c.dataset.name.includes(q); });
  });

  // Solo le calibrazioni da cambiare: le altre sono già sul pezzo.
  const tuningText = (pieces, hashes) => pieces.map((p, i) => hashes[i] && p.tuning && hashes[i] !== p.tuning.now ? `${esc(p.name)} (${data.tuning[hashes[i]].empty ? 'nessuna' : esc(data.tuning[hashes[i]].name)})` : '').filter(Boolean).join(', ');

  // Obiettivi e ottimizzatore.
  const tf = document.getElementById('bTargets');
  tf.oninput = () => {
    const mx = ARMOR_STAT_NAMES.map((_, i) => Math.max(0, Math.min(200, tf[`u${i}`].value === '' ? 200 : Number(tf[`u${i}`].value))));
    state.t = ARMOR_STAT_NAMES.map((_, i) => Math.max(0, Math.min(mx[i], Number(tf[`t${i}`].value) || 0))).join('.');
    state.tm = mx.every(v => v === 200) ? '' : mx.join('.');
    state.i = ARMOR_STAT_NAMES.map((_, i) => i).filter(i => !tf[`k${i}`].checked).join('.');
    const t = state.t.split('.').map(Number);
    tf.querySelectorAll('.bst').forEach(r => { const i = Number(r.dataset.st); r.classList.toggle('off', !tf[`k${i}`].checked); r.querySelector('u').style.cssText = `left:${t[i] / 2}%;right:${100 - mx[i] / 2}%`; });
    sync(); renderSynergies();
  };
  const sortStats = (order) => {
    const rows = Object.fromEntries([...tf.querySelectorAll('.bst')].map(r => [r.dataset.st, r]));
    order.forEach((i, k) => { tf.append(rows[i]); rows[i].querySelectorAll('[data-st-mv]').forEach(x => { x.dataset.n = k; x.disabled = x.dataset.stMv === '-1' ? !k : k === 5; }); });
  };
  // Ordine delle statistiche: è la priorità dell'ottimizzatore.
  tf.onclick = (e) => {
    const b = e.target.closest('[data-st-mv]');
    if (!b) return;
    const order = state.o ? [...state.o].map(Number) : [0, 1, 2, 3, 4, 5], n = Number(b.dataset.n), m = n + Number(b.dataset.stMv);
    [order[n], order[m]] = [order[m], order[n]];
    state.o = order.join('');
    sortStats(order);
    sync();
    if (document.getElementById('bOptOut')?.innerHTML) optBtn?.onclick();
  };
  const optBtn = document.getElementById('bOpt');
  const armor = ownedArmorOf(profile, cls), pieceById = new Map(armor.map(p => [p.instanceId, p]));
  const idsOf = (k) => (state[k] ? state[k].split('.') : []).filter(id => pieceById.has(id));
  const statsText = (p) => p.base.map((v, i) => v + ((state.h && p.grow?.[i]) || 0)).map((v, i) => v ? `${ARMOR_STAT_NAMES[i]} ${v}` : '').filter(Boolean).join(' ');
  const followId = () => [cls, state.s, state.w, state.x].join(':'), followName = () => state.n || [w?.name || x?.name, sub?.name].filter(Boolean).join(' · ') || BUILD_CLASSES[cls];
  const setsWanted = () => Object.fromEntries((state.b || '').split(',').filter(Boolean).map(s => s.split(':')).map(([h, n]) => [h, Number(n)]));
  // Bloccare un pezzo toglie il blocco a quello dello stesso slot e, se è esotico, all'altra esotica.
  const lockPiece = (id) => {
    const p = pieceById.get(id);
    state.f = [...idsOf('f').filter(o => pieceById.get(o).slot !== p.slot && !(p.tierType === 6 && pieceById.get(o).tierType === 6)), id].join('.');
    state.e = idsOf('e').filter(o => o !== id).join('.');
  };
  const renderOpts = () => {
    const box = document.getElementById('bOpts');
    if (!box) return;
    const order = state.o ? [...state.o].map(Number) : null, sets = setsWanted(), total = Object.values(sets).reduce((a, n) => a + n, 0);
    const bySet = new Map();
    for (const p of armor) if (p.set && data.sets[p.set.hash]) bySet.set(p.set.hash, (bySet.get(p.set.hash) || new Set()).add(p.slot));
    const choices = [...bySet].flatMap(([h, slots]) => data.sets[h].perks.filter(k => slots.size >= k.n && total - (sets[h] || 0) + k.n <= 5 && sets[h] !== k.n).map(k => ({ h, ...k, set: data.sets[h].name }))).sort((a, b) => a.set.localeCompare(b.set) || a.n - b.n);
    // I bonus adatti al momento scelto, tra i set di cui si hanno abbastanza pezzi.
    const fitting = (SETS[state.u] || []).map(([h, n, why]) => ({ ...choices.find(c => c.h === h && c.n === n), why })).filter(c => c.h);
    const chips = (k, label) => idsOf(k).map(id => `<button type="button" class="btn-sm" data-free="${k}" data-id="${id}" title="${esc(statsText(pieceById.get(id)))}">${label} ${esc(pieceById.get(id).name)} ×</button>`).join(' ');
    box.innerHTML = `<div class="bopt"><b>Esotica</b> <select data-xo aria-label="Armatura esotica"><option value="">${x ? esc(x.name) : 'Qualsiasi, se alza le statistiche'}</option><option value="none" ${state.xo ? 'selected' : ''}>Nessuna esotica</option></select></div>
      <div class="bopt"><label><input type="checkbox" data-auto ${state.am ? '' : 'checked'}> <b>Aggiungi le mod da +10 automaticamente</b></label> <small class="muted">Calibrazioni sempre scelte in automatico.</small></div>
      <div class="bopt"><b>Filtro</b> <input type="search" data-fq value="${esc(state.fq)}" placeholder="Nome o set; -parola per escludere" aria-label="Filtra le armature"> <small class="muted">Se in uno slot non corrisponde niente, vale tutto.</small></div>
      <div class="bopt"><b>Bonus dei set</b> ${Object.entries(sets).map(([h, n]) => `<button type="button" class="btn-sm" data-set-del="${h}" title="${esc(data.sets[h].perks.filter(k => k.n <= n).map(k => `${k.name}: ${k.description}`).join('\n'))}">${esc(data.sets[h].name)}, ${n} pezzi ×</button>`).join(' ')}
        ${choices.length ? `<select data-set-add aria-label="Bonus del set da ottenere"><option value="">Chiedi un bonus…</option>${choices.map(c => `<option value="${c.h}:${c.n}" title="${esc(c.description)}">${esc(c.set)} · ${c.n} pezzi · ${esc(c.name)}</option>`).join('')}</select>` : '<small class="muted">Nessun altro set con abbastanza pezzi.</small>'}
        ${fitting.length ? `<span class="bopt-line bopt-order"><small class="muted">Adatti a questo momento:</small> ${fitting.map(c => `<button type="button" class="btn-sm" data-set-fit="${c.h}:${c.n}" title="${esc(c.description)}">${esc(c.set)}, ${c.n} pezzi: ${esc(c.why)}</button>`).join('')}</span>` : ''}
        ${Object.entries(sets).map(([h, n]) => data.sets[h].perks.filter(k => k.n <= n).map(k => `<small class="muted bopt-line">${esc(k.name)}: ${esc(k.description)}</small>`).join('')).join('')}</div>
      <div class="bopt"><b>Pezzi</b> ${chips('f', 'Bloccato:')} ${chips('e', 'Escluso:')}
        <select data-lock-add aria-label="Blocca un pezzo"><option value="">Blocca un pezzo…</option>${ARMOR_SLOTS.map(s => `<optgroup label="${SLOT_LABEL[s]}">${armor.filter(p => p.slot === s && !idsOf('f').includes(p.instanceId)).sort((a, b) => a.name.localeCompare(b.name)).map(p => `<option value="${p.instanceId}">${esc(p.name)} · ${esc(statsText(p))}</option>`).join('')}</optgroup>`).join('')}</select></div>
      <div class="bopt"><label><input type="checkbox" data-grown ${state.h ? 'checked' : ''}> <b>Come se fossero già al capolavoro</b></label> <small class="muted">Conta i punti che le armature avranno una volta potenziate al massimo.</small></div>`;
    // Cambiando una regola, se c'è già un risultato lo si ricalcola.
    const changed = () => { sync(); renderOpts(); if (document.getElementById('bOptOut').innerHTML) optBtn.onclick(); };
    const on = (sel, fn) => box.querySelectorAll(sel).forEach(el => { el[el.matches('select, input') ? 'onchange' : 'onclick'] = () => { fn(el); changed(); }; });
    on('[data-xo]', (el) => { state.xo = el.value; });
    on('[data-auto]', (el) => { state.am = el.checked ? '' : '1'; });
    on('[data-fq]', (el) => { state.fq = el.value.trim().slice(0, 80); });
    const saveSets = (s) => { state.b = Object.entries(s).map(x => x.join(':')).join(','); };
    on('[data-set-add]', (el) => { const [h, n] = el.value.split(':'); if (h) saveSets({ ...setsWanted(), [h]: Number(n) }); });
    on('[data-set-fit]', (el) => { const [h, n] = el.dataset.setFit.split(':'); saveSets({ ...setsWanted(), [h]: Number(n) }); });
    on('[data-set-del]', (el) => { const s = setsWanted(); delete s[el.dataset.setDel]; saveSets(s); });
    on('[data-lock-add]', (el) => { if (el.value) lockPiece(el.value); });
    on('[data-free]', (el) => { state[el.dataset.free] = idsOf(el.dataset.free).filter(id => id !== el.dataset.id).join('.'); });
    on('[data-grown]', (el) => { state.h = el.checked ? '1' : ''; });
  };
  if (optBtn) optBtn.onclick = () => {
    const out = document.getElementById('bOptOut');
    const t = state.t.split('.').map(Number), locked = new Set(idsOf('f')), sets = setsWanted(), order = state.o ? [...state.o].map(Number) : null;
    // Un'esotica bloccata diversa da quella scelta: le due regole si escludono.
    const clash = x && [...locked].map(id => pieceById.get(id)).find(p => p.name !== x.name && (p.tierType === 6 || p.slot === x.slot));
    if (clash && owned.has(x.name)) { out.innerHTML = `<div class="empty">Hai scelto ${esc(x.name)} e bloccato ${esc(clash.name)}: non possono stare insieme. Togli una delle due.</div>`; return; }
    const started = performance.now();
    const pool = filterArmor(armor, state.fq), noExotic = state.xo === 'none';
    const { results, missing, exoticSlot } = optimizeArmor(pool, { targets: t, bonus: bonus(), exoticName: noExotic ? null : x?.name,
      maxes: state.tm ? state.tm.split('.').map(Number) : undefined, ignore: new Set(state.i ? state.i.split('.').map(Number) : []), noExotic, autoMods: !state.am, used: Object.fromEntries(ARMOR_SLOTS.map(s => [s, usedBy(s)])), tuning: data.tuning,
      order, grown: !!state.h, sets, locked, excluded: new Set(idsOf('e')), spirits: [...spirits] });
    const ms = Math.round(performance.now() - started);
    if (x && !noExotic && !exoticSlot) out.innerHTML = `<p class="muted">${owned.has(x.name) ? `Hai escluso tutte le tue copie di ${esc(x.name)}` : `Non hai ${esc(x.name)}`}: cerco senza esotica obbligata.</p>`;
    else out.innerHTML = '';
    if (missing.length) { out.innerHTML += `<div class="empty">${spirits.size && missing.includes(x?.slot) ? `Nessuna tua copia di ${esc(x.name)} ha gli Spiriti scelti.` : `Ti mancano pezzi per: ${missing.map(s => SLOT_LABEL[s]).join(', ')}.`}</div>`; return; }
    if (!results.length) { out.innerHTML += '<div class="empty">Con queste regole non c\'è nessuna combinazione: togli un bonus del set, un pezzo bloccato o l\'esotica.</div>'; return; }
    out.innerHTML += `<p class="muted">${fmt(pool.length)} armature${pool.length < armor.length ? ` (su ${fmt(armor.length)}, col filtro)` : ' di questa classe'} esaminate in ${ms} ms.
      ${results[0].feasible ? '' : `<b>Nessuna combinazione arriva a tutti gli obiettivi: ecco le più vicine${order ? ', secondo la tua priorità' : ''}.</b>`}</p>
      ${results.map((r, n) => { const toGrow = state.h ? r.pieces.filter(p => p.grow) : []; return `<div class="opt-set"><h4>Set ${n + 1} · ${r.feasible ? (r.mods ? `${r.mods} mod da +10` : 'senza mod') : `mancano ${r.final.map((v, i) => v < t[i] ? `${ARMOR_STAT_NAMES[i]} ${t[i] - v}` : '').filter(Boolean).join(', ')}`}</h4>
        <div class="opt-pieces">${r.pieces.map(p => `<div>${ownedCard(p, { where: statsText(p) })}<span><button type="button" class="btn-sm" data-lock="${p.instanceId}">${locked.has(p.instanceId) ? 'Sblocca' : 'Blocca'}</button> <button type="button" class="btn-sm" data-out="${p.instanceId}">Escludi</button></span></div>`).join('')}</div>
        <div class="opt-stats">${r.final.map((v, i) => `<span class="${v < t[i] ? 'low' : ''}"><small>${ARMOR_STAT_NAMES[i]}</small><b>${v}</b></span>`).join('')}</div>
        ${r.modList.length ? `<p class="muted">Mod: ${Object.entries(r.modList.reduce((a, i) => ({ ...a, [i]: (a[i] || 0) + 1 }), {})).map(([i, n]) => `${n} × ${ARMOR_STAT_NAMES[i]} +10`).join(', ')}.</p>` : ''}
        ${tuningText(r.pieces, r.tuning) ? `<p class="muted">Calibrazione: ${tuningText(r.pieces, r.tuning)}.</p>` : ''}
        ${toGrow.length ? `<p class="muted">Da portare al capolavoro per avere questi numeri: ${toGrow.map(p => esc(p.name)).join(', ')}.</p>` : ''}
        ${setBonusesOf(r.pieces).map(s => `<p class="muted">Set ${esc(s.name)}: ${s.n} pezzi${s.n >= 4 ? ' (bonus da 2 e da 4)' : ' (bonus da 2)'}.</p>`).join('')}
        <p class="opt-acts"><button type="button" class="btn-sm" data-set="${n}">Scegli questo set</button>${profile ? ` <button type="button" class="btn-sm" data-use="${n}">Usa</button> <button type="button" class="btn-sm" data-keep="${n}">Salva come dotazione</button> <button type="button" class="btn-sm" data-cmp="${n}">Confronta dotazioni</button>` : ''}</p><div class="opt-out"></div></div>`; }).join('')}`;
    const again = () => { sync(); renderOpts(); optBtn.onclick(); };
    out.querySelectorAll('[data-lock]').forEach(b => { b.onclick = () => { const id = b.dataset.lock; if (locked.has(id)) state.f = idsOf('f').filter(o => o !== id).join('.'); else lockPiece(id); again(); }; });
    out.querySelectorAll('[data-out]').forEach(b => { b.onclick = () => { const id = b.dataset.out; state.f = idsOf('f').filter(o => o !== id).join('.'); state.e = [...new Set([...idsOf('e'), id])].join('.'); again(); }; });
    // Il set scelto sostituisce le armature nella build; le armi già scelte restano.
    const applySet = (r) => {
      const weapons = buildPieces(profile, cls, state.a ? state.a.split('.') : [], []).list.filter(it => it.itemType === 3);
      state.a = [...weapons, ...r.pieces].map(it => it.instanceId).join('.');
      state.m = r.modList.join('.');
      state.k = r.tuning.some(Boolean) ? r.tuning.map(h => h || 0).join('.') : '';
      sync(); renderMods(); renderEquip();
    };
    out.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => {
      applySet(results[Number(b.dataset.set)]);
      b.textContent = 'Scelto: è nella build';
    }; });
    const boxOf = (b) => b.closest('.opt-set').querySelector('.opt-out');
    // Usa: lo indossa subito, con lo stesso piano da confermare di Equipaggia.
    out.querySelectorAll('[data-use]').forEach(b => { b.onclick = () => { applySet(results[Number(b.dataset.use)]); const rq = equipRequest(); if (rq) equipFlow(boxOf(b), rq); else boxOf(b).innerHTML = `<p class="muted">Non hai un personaggio ${BUILD_CLASSES[cls]}.</p>`; }; });
    out.querySelectorAll('[data-keep]').forEach(b => { b.onclick = async () => {
      applySet(results[Number(b.dataset.keep)]);
      b.disabled = true;
      try { await saveLoadout(true, `${state.n || `${BUILD_CLASSES[cls]} · ${sub?.name || 'build'}`} · set ${Number(b.dataset.keep) + 1}`); boxOf(b).innerHTML = '<p class="muted">Salvata tra le tue <a href="#/dotazioni">Dotazioni</a>.</p>'; }
      catch (err) { boxOf(b).innerHTML = `<div class="error">${esc(err.message)}</div>`; b.disabled = false; }
    }; });
    // Confronta: le sei statistiche del set contro una dotazione salvata della stessa classe.
    out.querySelectorAll('[data-cmp]').forEach(b => { b.onclick = async () => {
      const box = boxOf(b), r = results[Number(b.dataset.cmp)];
      box.innerHTML = '<p class="muted">Carico le tue dotazioni…</p>';
      const all = (await api('me/loadouts').catch(() => ({ saved: [] }))).saved.filter(l => (l.classType === cls || l.classType === 3) && l.totals?.pieces === 5);
      if (!all.length) { box.innerHTML = '<p class="muted">Nessuna dotazione di questa classe con cinque armature da confrontare.</p>'; return; }
      const draw = (id) => {
        const l = all.find(o => o.id === id) || all[0], v = l.totals.values, tot = (a) => a.reduce((s, n) => s + n, 0);
        box.innerHTML = `<div class="opt-cmp"><label>Confronta con <select>${all.map(o => `<option value="${o.id}" ${o === l ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
          <table><tr><th></th>${ARMOR_STAT_NAMES.map(n => `<th>${n}</th>`).join('')}<th>Totale</th></tr>
          <tr><th>Set ${Number(b.dataset.cmp) + 1}</th>${r.final.map(n => `<td>${n}</td>`).join('')}<td>${tot(r.final)}</td></tr>
          <tr><th>${esc(l.name)}</th>${v.map(n => `<td>${n}</td>`).join('')}<td>${tot(v)}</td></tr>
          <tr class="diff"><th>Differenza</th>${r.final.map((n, i) => `<td class="${n - v[i] > 0 ? 'up' : n - v[i] < 0 ? 'down' : ''}">${n - v[i] > 0 ? '+' : ''}${n - v[i]}</td>`).join('')}<td class="${tot(r.final) - tot(v) > 0 ? 'up' : 'down'}">${tot(r.final) - tot(v) > 0 ? '+' : ''}${tot(r.final) - tot(v)}</td></tr></table>
          <p class="muted">Pezzi diversi: ${r.pieces.filter(p => !l.items.some(i => i.id === p.instanceId)).map(p => esc(p.name)).join(', ') || 'nessuno'}.</p></div>`;
        box.querySelector('select').onchange = (e) => draw(e.target.value);
      };
      draw();
    }; });
  };

  // La richiesta per equipaggiare la build così com'è adesso.
  const equipRequest = (charId) => {
    const mine = (profile?.characters || []).filter(c => c.classType === cls);
    if (!mine.length) return null;
    const list = chosenPieces().list, statMods = statModList();
    const tuned = ARMOR_SLOTS.map((s, i) => [list.find(it => it.slot === s), (state.k || '').split('.')[i]]).filter(([it, h]) => it?.tuning?.options.includes(h));
    return { character: charId || mine[0].id, items: list.map(it => it.instanceId), mods: statMods,
      armorMods: Object.fromEntries(ARMOR_SLOTS.map(s => [s, mods[s].map(m => m.hash)])), tuning: Object.fromEntries(tuned.map(([it, h]) => [it.slot, h])),
      guns: [...guns.values()].map(g => ({ hash: g.id, perks: [...g.sel.values()] })),
      subclass: sub ? { hash: subHash, plugs: !touched ? [] : [...sel.entries()].filter(([, hs]) => hs.length).map(([i, hashes]) => ({ i, hashes })) } : null };
  };
  // Equipaggia: mostra i pezzi, poi il piano da confermare.
  const renderEquip = () => {
    const box = document.getElementById('bEq');
    if (!box) return;
    document.getElementById('bEqOut').innerHTML = '';
    const mine = profile.characters.filter(c => c.classType === cls);
    if (!mine.length) { box.innerHTML = `<p class="muted">Non hai un personaggio ${BUILD_CLASSES[cls]}.</p>`; return; }
    const { list, lost } = chosenPieces();
    const statMods = statModList();
    const tuned = ARMOR_SLOTS.map((s, i) => [list.find(it => it.slot === s), (state.k || '').split('.')[i]]).filter(([it, h]) => it?.tuning?.options.includes(h));
    const tunedText = tuningText(tuned.map(x => x[0]), tuned.map(x => x[1]));
    box.innerHTML = `${list.length ? `<div class="cards">${list.map(it => ownedCard(it)).join('')}</div>` : `<p class="muted">${sub ? 'Per ora solo la sottoclasse. ' : ''}Scegli un set qui sopra, oppure parti da <a href="#/me">Il mio Guardiano</a> con "Apri questa build nel builder".</p>`}
      ${lost ? `<p class="muted">${lost === 1 ? 'Un pezzo di questa build non è' : `${lost} pezzi di questa build non sono`} più tra i tuoi oggetti.</p>` : ''}
      ${statMods.length || ARMOR_SLOTS.some(s => mods[s].length) ? `<p class="muted">Mod da inserire: ${[...ARMOR_SLOTS.flatMap(s => mods[s].map(m => esc(m.name))), ...statMods.map(m => `${ARMOR_STAT_NAMES[m]} +10`)].join(', ')}.</p>` : ''}
      ${tunedText ? `<p class="muted">Calibrazione da inserire: ${tunedText}.</p>` : ''}
      ${art.size ? '<p class="muted">Il manufatto va impostato in gioco: da qui non si può.</p>' : ''}
      ${[...guns.values()].filter(g => !list.some(it => it.name === g.name)).map(g => `<p class="muted">${esc(g.name)}: non ce l'hai, quindi non si può equipaggiare.</p>`).join('')}
      ${list.length || sub ? `<p>${mine.length > 1 ? `<select id="bEqChar" aria-label="Personaggio">${mine.map(c => `<option value="${c.id}">${esc(c.className)} ◆ ${c.light}</option>`).join('')}</select> ` : ''}<button type="button" class="btn" id="bEqPlan">Controlla cosa cambia</button></p>` : ''}`;
    const btn = document.getElementById('bEqPlan');
    if (btn) btn.onclick = () => equipFlow(document.getElementById('bEqOut'), equipRequest(document.getElementById('bEqChar')?.value));
  };
  renderPlan();
  renderGuns();
  renderMods();
  renderArt();
  renderOpts();
  renderGoals();
  renderSpirits();
  renderEquip();

  // Salva e condividi.
  const saveForm = document.getElementById('bSave');
  saveForm.name.oninput = () => { state.n = saveForm.name.value.trim().slice(0, 60); sync(); };
  // Con l'accesso la build diventa una dotazione dell'account (loadouts.js): pezzi posseduti, sottoclasse, mod e l'indirizzo del builder.
  // Aperta da una dotazione (l=id) si salvano i cambiamenti su quella, oppure una nuova.
  const saveLoadout = async (asNew, nameOverride) => {
    const name = nameOverride || state.n || `${BUILD_CLASSES[cls]} · ${sub?.name || 'senza sottoclasse'}`;
    const info = [BUILD_CLASSES[cls], sub?.name, x?.name, w?.name, ...[...guns.values()].map(g => g.name)].filter(Boolean).join(' · ');
    const q = new URLSearchParams(query()); q.delete('l'); q.delete('n');
    const loadout = { id: asNew ? undefined : state.l || undefined, name, classType: cls, q: q.toString(), notes: saveForm.notes?.value.trim() || info,
      items: chosenPieces().list.map(it => ({ id: it.instanceId, hash: it.hash })),
      subclass: sub ? { hash: subHash, plugs: !touched ? [] : [...sel.entries()].filter(([, hs]) => hs.length).map(([i, hashes]) => ({ i, hashes })) } : null,
      armorMods: Object.fromEntries(ARMOR_SLOTS.map(s => [s, mods[s].map(m => m.hash)])), mods: statModList() };
    const r = await postJson('me/loadouts', { action: 'save', loadout }), out = await r.json();
    if (!r.ok) throw new Error(out.error);
    return out.saved;
  };
  const saveNow = async (asNew) => {
    const msg = document.getElementById('bSaveMsg');
    try {
      const saved = await saveLoadout(asNew);
      msg.innerHTML = `${asNew || !state.l ? 'Salvata' : 'Cambiamenti salvati'}: la trovi in <a href="#/dotazioni">Dotazioni</a>.`;
      if (!state.l || asNew) { state.l = saved.id; sync(); }
    } catch (err) { msg.textContent = err.message; }
  };
  const saveNewBtn = document.getElementById('bSaveNew');
  if (saveNewBtn) saveNewBtn.onclick = () => saveNow(true);
  saveForm.onsubmit = (e) => {
    e.preventDefault();
    if (profile) return saveNow(false);
    const name = e.target.name.value.trim() || `${BUILD_CLASSES[cls]} · ${sub?.name || 'senza sottoclasse'}`;
    const info = [BUILD_CLASSES[cls], sub?.name, x?.name, w?.name, ...[...guns.values()].map(g => g.name)].filter(Boolean).join(' · ');
    const list = savedBuilds().filter(b => b.name !== name);
    list.unshift({ name, q: query(), info, at: Date.now() });
    localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 50)));
    route();
  };
  document.getElementById('bCopy').onclick = async (e) => {
    const q = new URLSearchParams(query());
    q.delete('a'); q.delete('m'); q.delete('k'); q.delete('f'); q.delete('e'); // i pezzi posseduti valgono solo per te
    const ok = await navigator.clipboard?.writeText(`${location.origin}/#/b?${q}`).then(() => true, () => false);
    e.target.textContent = ok ? 'Link copiato' : 'Copia non riuscita';
  };
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (onAccount) { if (confirm(`Eliminare "${saved[b.dataset.del].name}" dal tuo account?`)) { try { await changeBuilds({ op: 'delete', id: saved[b.dataset.del].id }); route(); } catch (e) { alert(e.message); } } return; }
    const list = savedBuilds(); list.splice(Number(b.dataset.del), 1);
    localStorage.setItem(SAVED_KEY, JSON.stringify(list)); route();
  });

  if (sub) renderSub(); else renderSynergies();
  record(query());

  // Comandi dell'editor, come DIM: svuota una parte, riempi da quello che indossi, sincronizza, a caso.
  const go = () => { gunsAndMods(); location.hash = `${B}?${query()}`; };
  const CLEAR = {
    sotto: () => { state.s = ''; state.p = ''; },
    exoA: () => { state.x = ''; state.y = ''; state.m = ''; state.k = ''; },
    exoW: () => { state.w = ''; },
    armi: () => { for (const g of guns.keys()) dropPiece(g); guns.clear(); },
    mod: () => { for (const s of ARMOR_SLOTS) mods[s].length = 0; },
    piano: () => { state.u = ''; state.q = ''; state.v = ''; },
    manuf: () => { art.clear(); relic = null; },
    stat: () => { Object.assign(state, { t: '', tm: '', i: '', o: '', b: '', f: '', e: '', h: '', am: '', fq: '', xo: '', m: '', k: '' }); },
  };
  // Statistiche vere della build: armature (+ capolavoro se richiesto) + mod da +10 + frammenti. Le usano le pagine del gioco e le correzioni delle mod.
  const realStats = () => { const ps = chosenPieces().list.filter(it => it.base && ARMOR_SLOTS.includes(it.slot)), b = bonus(), ms = statModList();
          const sum = (f) => ARMOR_STAT_NAMES.map((_, i) => ps.reduce((n, p) => n + (f(p)[i] || 0), 0));
          // Con una calibrazione in programma contano i valori che il pezzo avrà, non quelli di oggi.
          const planned = (p) => { const h = (state.k || '').split('.')[ARMOR_SLOTS.indexOf(p.slot)]; return p.tuning?.options.includes(h) && data.tuning[h] ? p.tuning.plain.map((x, i) => x + tuneDelta(data.tuning[h], p.tuning.plain)[i]) : p.base; };
          const base = sum(planned), grow = sum(p => p.grow || []), armor = base.map((v, i) => v + (state.h ? grow[i] : 0)), mods = ARMOR_STAT_NAMES.map((_, i) => 10 * ms.filter(x => x === i).length);
          const fits = ARMOR_SLOTS.filter(sl => { const p = ps.find(it => it.slot === sl); return p && Math.max(ARMOR_ENERGY, p.energy?.capacity || 0) - usedBy(sl) >= STAT_MOD_COST; }).length;
          const clamp = (v) => Math.min(200, Math.max(0, v)); /* come in gioco: tra 0 e 200 */
          return { pieces: ps.length, armor, grow, grown: !!state.h, mods, modCount: ms.length, room: Math.max(0, Math.min(5, fits) - ms.length),
            total: armor.map((v, i) => clamp(v + mods[i] + (b[i] || 0))), full: base.map((v, i) => clamp(v + grow[i] + mods[i] + (b[i] || 0))) }; };
  const smRoom = (sl) => Math.max(ARMOR_ENERGY, chosenPieces().list.find(it => it.slot === sl)?.energy?.capacity || 0) - usedBy(sl) >= STAT_MOD_COST;
  const writeStatMods = (v) => { v = [...v]; while (v.length && v[v.length - 1] == null) v.pop(); state.m = v.some(x => x != null) ? v.map(x => x == null ? 'x' : x).join('.') : ''; };
  const actions = {
    canUndo: () => H.past.length > 0, canRedo: () => H.future.length > 0,
    undo: () => travel('past', 'future'), redo: () => travel('future', 'past'),
    clear: (k) => { (k === 'all' ? Object.values(CLEAR) : [CLEAR[k]]).forEach(f => f?.()); if (k === 'all') state.a = ''; go(); },
    // Cambio rapido di sottoclasse (menu sul rombo, come in gioco): resta tutto il resto della build, si azzerano solo abilità e frammenti.
    setSub: (id) => { if (!data.subclasses.some(e => e.id === id)) return; if (id !== subHash) { keepPicks(); state.s = id; state.p = picksOf(id); } location.hash = `${B}?${query()}`; },
    // Una scelta della sottoclasse nella sua casella: prende il posto di quella che c'era (old); ripremere quella in uso la toglie, dove si può.
    pickPlug: (k, hash, old = '') => {
      const s = byKey.get(k); if (!s || !plugOf.has(`${k}:${hash}`)) return;
      let list = [...(sel.get(k) || [])];
      if ((s.count || 1) === 1) list = [hash];
      else if (list.includes(hash)) { if (hash !== old) return; list = list.filter(h => h !== hash); }
      else if (list.includes(old)) list[list.indexOf(old)] = hash;
      else if (list.length < maxFor(s)) list.push(hash);
      else return;
      sel.set(k, list); touched = true; renderSub();
    },
    // Una mod nel suo posto (n): prende il posto di quella che c'era; ripremere quella in uso la toglie.
    pickMod: (slot, n, hash) => {
      const m = modOf(slot, hash), old = mods[slot]?.[n]; if (!m) return;
      if (old === m) mods[slot].splice(n, 1); else if (old) mods[slot][n] = m; else if (mods[slot].length < 3) mods[slot].push(m); else return;
      gunsAndMods(); sync(); renderMods(); renderSynergies(); renderEquip();
    },
    // Svuota una casella sola.
    clearSlot: (kind, slot) => {
      if (kind === 'arma') { dropPiece(slot); guns.delete(slot); if (w?.slot === slot) state.w = ''; }
      else { state.a = (state.a ? state.a.split('.') : []).filter(i => pieceById.get(i)?.slot !== slot).join('.'); if (x?.slot === slot) state.x = ''; }
      go();
    },
    // Un pezzo scelto a mano per il suo slot (pagine del gioco): toglie quello che c'era, e un'esotica diventa l'armatura esotica della build.
    // Ripremere il pezzo già scelto lo toglie.
    pickPiece: (slot, id) => {
      const p = pieceById.get(id); if (!p || p.slot !== slot) return;
      const now = chosenPieces().list.find(it => it.slot === slot);
      let ids = (state.a ? state.a.split('.') : []).filter(i => pieceById.get(i)?.slot !== slot);
      if (now?.instanceId === id) { if (p.tierType === 6) state.x = ''; }
      else {
        if (p.tierType === 6) { ids = ids.filter(i => pieceById.get(i)?.tierType !== 6); state.x = data.exoticArmor.find(e => e.name === p.name)?.id || ''; }
        else if (x?.slot === slot) state.x = '';
        ids.push(id);
      }
      state.a = ids.join('.'); go();
    },
    // Correzioni delle mod da +10 (pagina Modifiche).
    //  move: quelle che non ci stanno vanno sui pezzi con energia e senza mod da +10.
    //  drop: come move, ma quelle che non trovano posto si tolgono.
    //  fill: i posti liberi prendono la statistica più lontana dal suo obiettivo (le ignorate no), 10 punti alla volta.
    fixStatMods: (mode) => {
      const sv = statModSlots(), v = ARMOR_SLOTS.map((_, i) => sv[i] ?? null), room = ARMOR_SLOTS.map(smRoom);
      if (mode === 'move') for (let i = 0; i < v.length; i++) { if (v[i] == null || room[i]) continue; const j = v.findIndex((x, k) => x == null && room[k]); if (j < 0) break; v[j] = v[i]; v[i] = null; }
      // drop: dopo aver spostato quello che si può, toglie le altre che non ci stanno.
      if (mode === 'drop') { for (let i = 0; i < v.length; i++) { if (v[i] == null || room[i]) continue; const j = v.findIndex((x, k) => x == null && room[k]); if (j >= 0) { v[j] = v[i]; } v[i] = null; } }
      if (mode === 'fill') {
        const t = (state.t || '').split('.').map(Number), off = new Set(state.i ? state.i.split('.').map(Number) : []), order = state.o ? [...state.o].map(Number) : [0, 1, 2, 3, 4, 5], now = realStats().total;
        for (let i = 0; i < v.length; i++) { if (v[i] != null || !room[i]) continue;
          const k = order.filter(x => !off.has(x) && (t[x] || 0) - now[x] > 0).sort((a, b) => ((t[b] || 0) - now[b]) - ((t[a] || 0) - now[a]))[0];
          if (k == null) break; v[i] = k; now[k] += 10; }
      }
      writeStatMods(v); go();
    },
    // La mod da +10 di un pezzo (pagina Modifiche): stat 0–5, oppure null per toglierla.
    // L'attività (segreta o incursione, con la sua difficoltà): campioni e scudi entrano nel controllo. '' = nessuna in particolare.
    setActivity: (hash) => { state.at = /^\d+$/.test(hash || '') ? hash : ''; go(); },
    // Una build per incontro: va tra le build salvate in questo browser, legata all'attività e all'incontro ("enc").
    saveEnc: (act, i, name) => {
      const q = new URLSearchParams(query()); q.delete('l'); q.delete('n');
      const key = `${act}#${i}`, list = savedBuilds().filter(b => b.enc !== key);
      list.unshift({ name: `${act} · ${name}`, q: q.toString(), info: [BUILD_CLASSES[cls], sub?.name, x?.name, w?.name].filter(Boolean).join(' · '), at: Date.now(), enc: key });
      localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 50))); go();
    },
    dropEnc: (act, i) => { localStorage.setItem(SAVED_KEY, JSON.stringify(savedBuilds().filter(b => b.enc !== `${act}#${i}`))); go(); },
    // Ruolo ed esigenze insieme, per preparare la build a un incontro preciso.
    setPlan: (u, q = '') => { state.u = USES[u] ? u : ''; state.q = state.u ? letters(q, needsFor(state.u)) : ''; go(); },
    setStatMod: (slot, stat) => {
      const i = ARMOR_SLOTS.indexOf(slot); if (i < 0) return;
      const v = statModSlots(); v[i] = stat == null || stat === '' ? null : Number(stat);
      while (v.length && v[v.length - 1] == null) v.pop();
      state.m = v.some(x => x != null) ? v.map(x => x == null ? 'x' : x).join('.') : ''; go();
    },
    // "Avvisami": tiene d'occhio l'obiettivo di questa build (upgrade-watch.js).
    // Un set come traguardo: 0 lo toglie. Quattro posti in tutto (il quinto è dell'esotica): il più vecchio lascia il posto.
    setGoal: (h, n) => { const l = Object.entries(setsWanted()).filter(([k]) => k !== h); if (+n) { while (l.reduce((a, [, v]) => a + v, +n) > 4) l.shift(); l.push([h, +n]); } state.b = l.map(x => x.join(':')).join(','); go(); },
    follow: () => { const id = followId(); if (isFollowed(id)) return unfollowGoal(id); followGoal({ id, name: followName(), q: query() }); askNotify(); upgrades.check(profile, true).catch(() => {}); },
    // Un'arma tua al suo slot (pagine del gioco, per coprire uno scudo o un campione): la copia porta i suoi perk; un'esotica diventa l'arma esotica.
    pickGun: async (iid) => {
      const it = ownedGuns.find(o => o.instanceId === iid); if (!it) return;
      if (it.tierType === 6) { const e = data.exoticWeapons.find(e => e.name === it.name); if (!e) return; dropPiece(it.slot); guns.delete(it.slot); state.w = e.id; }
      else { const g = await loadGun(it.hash, (it.perks || []).map(p => p.hash)); if (!g?.slot) return; dropPiece(it.slot); guns.set(g.slot, g); if (w?.slot === g.slot) state.w = ''; }
      state.a = [...(state.a ? state.a.split('.') : []), iid].join('.'); go();
    },
    // Riempi: solo le parti vuote; sincronizza: tutto come il personaggio lo indossa adesso.
    fromEquipped: async (mode) => {
      const who = (profile?.characters || []).find(c => c.classType === cls);
      if (!who) throw new Error(profile ? `Non hai un personaggio ${BUILD_CLASSES[cls]}.` : 'Serve l\'accesso con Bungie.');
      const r = await postJson('me/loadouts', { action: 'peek', character: who.id }), out = await r.json();
      if (!r.ok) throw new Error(out.error);
      const snap = new URLSearchParams(out.equipped.q);
      const fill = (k) => mode === 'sync' || !state[k];
      if (fill('s')) { state.s = snap.get('s') || ''; state.p = snap.get('p') || ''; }
      for (const k of ['x', 'w']) if (fill(k)) state[k] = snap.get(k) || '';
      if (mode === 'sync') { state.y = ''; state.m = snap.get('m') || ''; state.k = ''; state.a = snap.get('a') || ''; }
      else state.a = [...new Set([...(state.a ? state.a.split('.') : []), ...(snap.get('a') || '').split('.').filter(Boolean)])].join('.');
      const q = new URLSearchParams(query());
      for (const k of ['g', 'd']) if (mode === 'sync' || !q.get(k)) { if (snap.get(k)) q.set(k, snap.get(k)); else q.delete(k); }
      location.hash = `${B}?${q}`;
    },
    // A caso tra quello che possiedi: sottoclasse, esotiche e un'arma per gli altri slot.
    randomize: () => {
      const pick = (l) => l[Math.floor(Math.random() * l.length)];
      const mineArmor = new Set(armor.filter(p => p.tierType === 6).map(p => p.name));
      const xa = pick(data.exoticArmor.filter(e => !profile || mineArmor.has(e.name)));
      const xw = pick(data.exoticWeapons.filter(e => !profile || owned.has(e.name)));
      const others = ['kinetic', 'energy', 'power'].filter(s => s !== xw?.slot).map(s => pick(ownedGuns.filter(g => g.slot === s && g.tierType !== 6))).filter(Boolean);
      Object.assign(state, { s: pick(data.subclasses).id, p: '', x: xa?.id || '', w: xw?.id || '', y: '', m: '', k: '',
        a: others.map(g => g.instanceId).join('.') });
      guns.clear(); for (const s of ARMOR_SLOTS) mods[s].length = 0; art.clear();
      gunsAndMods();
      const q = new URLSearchParams(query());
      if (others.length) q.set('g', others.map(g => g.hash).join(',')); else q.delete('g');
      location.hash = `${B}?${q}`;
    },
  };

  // Varianti di impaginazione: stessi pannelli, composti in un altro modo.
  if (look) {
    const subDef = data.subclasses.find(e => e.id === subHash);
    // Elemento di ogni sottoclasse (per i colori del cambio rapido): il catalogo non lo ha, la definizione del gioco sì (talentGrid.hudDamageType).
    const SUB_EL = { 2: 'arco', 3: 'solare', 4: 'vuoto', 6: 'stasi', 7: 'telascura' };
    const subEl = Object.fromEntries(await Promise.all(data.subclasses.map(e => api(`def/DestinyInventoryItemDefinition/${e.id}`).then(x => [e.id, SUB_EL[x?.def?.talentGrid?.hudDamageType] || '']).catch(() => [e.id, '']))));
    // Le tue armi con elemento e campione che fermano (weapon-info), per proporre quella che copre uno scudo o un campione scoperto. Una copia per arma, la più potente.
    const armory = await (async () => { if (!profile || !activity) return [];
      const best = new Map(); for (const it of ownedGuns) if (!best.has(it.name) || (it.power || 0) > (best.get(it.name).power || 0)) best.set(it.name, it);
      const list = [...best.values()], hashes = [...new Set(list.map(it => it.hash))], info = {};
      for (let i = 0; i < hashes.length; i += 200) Object.assign(info, await api(`weapon-info?ids=${hashes.slice(i, i + 200).join(',')}`).catch(() => ({})));
      return list.map(it => ({ id: it.instanceId, name: it.name, icon: img(it.icon || ''), slot: it.slot, type: it.type || '', exotic: it.tierType === 6, power: it.power || 0,
        element: info[it.hash]?.element || '', stops: info[it.hash]?.stops || 0 })); })();
    // Calibrare davvero (+5 e -5) si può solo sul grado 5: dal 2 al 4 il gioco offre solo quella bilanciata.
    const canTune = (it) => { const l = (it.tuning?.options || []).map(h => data.tuning[h]).filter(m => m && !m.empty); return l.some(m => !m.low) ? 2 : l.length ? 1 : 0; };
    // Potere e grado della copia che questa build usa davvero.
    const powerOn = (slot) => { const it = chosenPieces().list.find(p => p.slot === slot); return it ? { power: it.power || 0, tier: it.gearTier || 0, iid: it.instanceId } : {}; };
    const summary = () => ({
      cls, clsName: BUILD_CLASSES[cls], classes: BUILD_CLASSES, base: B, profile: !!profile, query: query(),
      sub: sub ? { name: sub.name, icon: img(subDef?.icon || sub.icon || ''), image: img(subDef?.image || '') } : null,
      // Tutte le sottoclassi della classe, nell'ordine del gioco (prismatica, arco, solare, vuoto, stasi, telascura), per il cambio rapido.
      subs: data.subclasses.map(e => ({ id: e.id, name: e.name, icon: img(e.icon || ''), cur: e.id === subHash,
        el: subEl[e.id] || (/prismatic/i.test(e.name) ? 'prismatico' : '') }))
        .sort((a, b) => ['prismatico', 'arco', 'solare', 'vuoto', 'stasi', 'telascura'].indexOf(a.el) - ['prismatico', 'arco', 'solare', 'vuoto', 'stasi', 'telascura'].indexOf(b.el)),
      picks: chosen().map(p => ({ name: p.name, icon: img(p.icon || ''), type: (p.type || '').split(' | ')[0] })),
      x: x && { name: x.name, icon: img(x.icon || ''), slot: x.slot }, w: w && { name: w.name, icon: img(w.icon || ''), slot: w.slot, ...powerOn(w.slot) },
      guns: [...guns.values()].map(g => ({ name: g.name, icon: img(g.icon || ''), slot: g.slot, type: g.type_name, ...powerOn(g.slot) })),
      // I set di cui indossi almeno due pezzi, con i bonus accesi e quelli che mancano.
      setBonus: (() => { const n = new Map(); for (const it of chosenPieces().list) if (it.set && data.sets[it.set.hash]) n.set(String(it.set.hash), (n.get(String(it.set.hash)) || 0) + 1);
        return [...n].filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1]).map(([h, k]) => ({ h, n: k, name: data.sets[h].name, perks: data.sets[h].perks, on: data.sets[h].perks.some(p => p.n <= k) })); })(),
      setGoal: Object.entries(setsWanted()).map(([h, want]) => ({ h, want, n: chosenPieces().list.filter(it => String(it.set?.hash) === h).length, name: data.sets[h].name, perks: data.sets[h].perks })),
      setPick: (() => { const want = setsWanted(), worn = new Map(); for (const it of chosenPieces().list) if (it.set && data.sets[it.set.hash]) worn.set(String(it.set.hash), (worn.get(String(it.set.hash)) || 0) + 1);
        const why = new Map((SETS[state.u] || []).map(([h, n, t]) => [h, `Adatto a questa build: ${t} (${n} pezzi)`])), near = [...new Set([...Object.keys(want), ...[...worn].filter(([, n]) => n > 1).map(([h]) => h), ...why.keys()])].filter(h => data.sets[h]);
        const one = (h) => ({ h, name: data.sets[h].name, perks: data.sets[h].perks, n: worn.get(h) || 0, want: want[h] || 0, why: why.get(h) || '' });
        return { near: near.map(one), rest: Object.keys(data.sets).filter(h => !near.includes(h)).map(one).sort((a, b) => a.name.localeCompare(b.name)) }; })(),
      follow: (() => { const can = !!profile && chosenPieces().list.filter(it => it.itemType === 2).length === 5 && state.t.split('.').some(Number), on = isFollowed(followId()); if (on && can) followGoal({ id: followId(), name: followName(), q: query() }); return { can, on }; })(),
      worn: (() => { const now = wornKey(new URLSearchParams(query())), was = sessionStorage.getItem('b-worn'); if (was === 'nuovo') sessionStorage.setItem('b-worn', now); return was === 'nuovo' || was === now; })(), // ancora com'è addosso
      mods: ARMOR_SLOTS.map(s => ({ slot: s, list: mods[s].map(m => ({ name: m.name, icon: img(m.icon || '') })) })),
      pieces: chosenPieces().list.map(it => ({ name: it.name, icon: img(it.icon || ''), slot: it.slot, power: it.power || 0, tier: it.gearTier || 0, tune: canTune(it) })),
      use: state.u ? USES[state.u].label : '', needs: [...state.q].map(k => NEEDS[k]), relic: relic?.name || '',
      // Per la scheda dell'attività: le scelte possibili e quelle accese (le chiavi sono quelle di build-rules.js).
      plan: { u: state.u, q: state.q, v: state.v, uses: Object.entries(USES).map(([k, x]) => ({ k, label: x.label, hint: x.hint })),
        needs: state.u ? needsFor(state.u).map(k => ({ k, label: NEEDS[k] })) : [], threats: Object.entries(THREATS).map(([k, x]) => ({ k, label: x[0] })), pair: ['i', 'd'].includes(state.u) ? state.u : '' },
      art: artOn().map(p => ({ name: p.name, icon: img(p.icon || '') })),
      targets: (state.t || '').split('.').map(Number), bonus: bonus(), statNames: ARMOR_STAT_NAMES,
      maxes: state.tm ? state.tm.split('.').map(Number) : Array(6).fill(200), ignored: new Set(state.i ? state.i.split('.').map(Number) : []),
      order: state.o ? [...state.o].map(Number) : [0, 1, 2, 3, 4, 5], canUndo: actions.canUndo(), canRedo: actions.canRedo(), name: state.n, saved: !!state.l,
      query: (() => { const q = new URLSearchParams(query()); q.delete('l'); q.delete('n'); return q.toString(); })(),
      // Per la scheda delle mod (schermate del gioco): per ogni pezzo energia, mod scelte e catalogo, con il motivo quando una mod non ci sta.
      modCat: (() => { const list = chosenPieces().list, sm = (state.m || '').split('.'), free = ARMOR_SLOTS.filter(s => !mods[s].length);
        return { fill: state.u && free.length ? { all: free.length === 5, use: USES[state.u].label, noGuns: !weaponsOn().length } : null, statCost: STAT_MOD_COST,
          slots: Object.fromEntries(ARMOR_SLOTS.map((s, i) => { const piece = list.find(it => it.slot === s), cap = Math.max(ARMOR_ENERGY, piece?.energy?.capacity || 0), used = usedBy(s);
            return [s, { label: SLOT_LABEL[s], piece: piece ? { name: piece.name, icon: img(piece.icon || ''), now: piece.energy?.capacity ?? null } : null, cap, used,
              stat: /^\d$/.test(sm[i] || '') ? ARMOR_STAT_NAMES[+sm[i]] : '',
              chosen: mods[s].map(m => ({ hash: m.hash, name: m.name, icon: img(m.icon || ''), cost: m.cost })),
              all: data.mods[s].map(m => ({ hash: m.hash, name: m.name, icon: img(m.icon || ''), cost: m.cost, cheap: m.cheap || 0, desc: m.description || '', n: mods[s].filter(x => x === m).length,
                why: mods[s].length >= 3 ? 'Hai già tre mod su questo pezzo' : used + m.cost > cap ? 'Energia insufficiente' : '' })) }]; })) }; })(),
      // Per la schermata "Equipaggia e salva": i personaggi della classe, i pezzi posseduti scelti e cosa resta da fare in gioco.
      fine: (() => { const { list, lost } = chosenPieces(), clsName = BUILD_CLASSES[cls];
        return { account: !!profile, clsName, editing: !!profile && /^[0-9a-f-]{36}$/.test(state.l || ''),
          chars: profile ? profile.characters.filter(c => c.classType === cls).map(c => ({ id: c.id, name: c.className, light: c.light, emblem: c.emblem ? img(c.emblem) : '', badge: c.emblemIcon ? img(c.emblemIcon) : '' })) : [],
          items: list.map(it => ({ name: it.name, icon: img(it.icon || ''), slot: it.slot, power: it.power || 0, type: it.type || '', exotic: it.tierType === 6 })),
          lost, missing: [...guns.values()].filter(g => !list.some(it => it.name === g.name)).map(g => g.name),
          mods: ARMOR_SLOTS.reduce((n, s) => n + mods[s].length, 0) + statModList().length, art: art.size > 0 }; })(),
      // I testi servono alle schede che si aprono al passaggio nelle pagine ispirate al gioco (builder-gioco.js).
      link: query(), // l'indirizzo completo, con la dotazione che si sta modificando (l, n): serve per passare da una schermata all'altra senza perderla
      more: {
        // I posti della sottoclasse, uno per uno, con le loro alternative: ogni casella apre solo le sue.
        sockets: sockets.map(s => { const k = sockKey(s), on = sel.get(k) || []; return { k, count: s.count || 1, max: maxFor(s), cap: s.limit === 'cap', label: (s.plugs[0]?.type || '').split(' | ')[0], on,
          plugs: s.plugs.map(p => ({ hash: p.hash, name: p.name, icon: img(p.icon || ''), desc: p.description || '', cap: p.cap || 0, on: on.includes(p.hash) })) }; }),
        // Senza accesso si sceglie tra le esotiche del gioco.
        catalog: profile ? null : Object.fromEntries([['w', data.exoticWeapons], ['x', data.exoticArmor]].map(([k, l]) => [k, l.map(e => ({ id: e.id, name: e.name, icon: img(e.icon || ''), slot: e.slot, type: e.type_name || '', desc: (e.effect || []).map(f => f.text).join('\n') || e.description || '' }))])),
        sub: sub ? { desc: subDef?.description || '', element: superEl() || (/prismatic/i.test(sub.name) ? 'prismatico' : '') } : null,
        picks: [...sel.entries()].flatMap(([k, hs]) => hs.map(h => ({ k, p: plugOf.get(`${k}:${h}`) })).filter(o => o.p)).map(({ k, p }) => ({ k, hash: p.hash, name: p.name, icon: img(p.icon || ''), type: (p.type || '').split(' | ')[0], desc: p.description || '' })),
        x: x && { type: x.type_name, desc: (x.effect || []).map(e => `${e.name}: ${e.text}`).join('\n\n') || x.description || '', image: img(x.image || '') },
        w: w && { type: w.type_name, element: w.element || '', ammo: w.ammo || 0, stops: w.stops || 0, desc: (w.effect || []).map(e => `${e.name}: ${e.text}`).join('\n\n') || w.description || '', image: img(w.image || '') },
        guns: [...guns.values()].map(g => ({ slot: g.slot, element: g.element || '', ammo: g.ammo || g.equippingBlock?.ammoType || 0, frame: g.frame || '', stops: g.stops || 0, perks: gunPerks(g).map(p => ({ name: p.name, icon: img(p.icon || ''), desc: p.description || '' })) })),
        mods: ARMOR_SLOTS.map(s => ({ slot: s, used: usedBy(s), list: mods[s].map(m => ({ name: m.name, icon: img(m.icon || ''), desc: m.description || '', cost: m.cost })) })),
        // Quanto danno davvero le armature scelte (punti di base, senza mod da +10), più i frammenti: lo confronta con gli obiettivi.
        // Armature + capolavoro (se nell'ottimizzatore è spuntato "come se fossero già al capolavoro") + mod da +10 scelte (m) + frammenti.
        // Posti per altre mod da +10: un pezzo ne regge una se dopo le mod da combattimento gli restano almeno STAT_MOD_COST punti di energia.
        real: realStats(),
        // Le armature tue per ogni slot, per sceglierle pezzo per pezzo: prima quella in uso, poi le esotiche, poi le più forti.
        owned: (() => { const on = new Set(chosenPieces().list.map(it => it.instanceId)), sum = (v) => (v || []).reduce((a, n) => a + n, 0);
          return Object.fromEntries(ARMOR_SLOTS.map(sl => [sl, armor.filter(p => p.slot === sl).map(p => ({ id: p.instanceId, name: p.name, icon: img(p.icon || ''), exotic: p.tierType === 6,
            base: p.base, total: sum(p.base), tier: p.gearTier || 0, power: p.power || 0, tune: canTune(p), shot: p.screenshot ? img(p.screenshot) : '', model: p.model || '', set: p.set?.name || '', setPerks: data.sets[p.set?.hash]?.perks || [], setWith: p.set ? chosenPieces().list.filter(it => it.slot !== sl && it.set?.hash === p.set.hash).length : 0, on: on.has(p.instanceId) }))
            .sort((a, b) => b.on - a.on || b.exotic - a.exotic || b.total - a.total || b.tier - a.tier || b.power - a.power)])); })(),
        activity, armory,
        // Le tue armi per l'armeria del Personaggio: una per nome (la copia più potente), con la foto, l'elemento e quante copie ne hai.
        rack: (() => { const best = new Map(), n = new Map(), used = new Set(chosenPieces().list.map(it => it.instanceId));
          // La copia in uso, poi il grado più alto (il potere si alza infondendo, il grado no), poi il potere.
          const worth = (it) => (used.has(it.instanceId) ? 1e6 : 0) + (it.gearTier || 0) * 1e4 + (it.power || 0);
          for (const it of ownedGuns) { n.set(it.name, (n.get(it.name) || 0) + 1); const b = best.get(it.name); if (!b || worth(it) > worth(b)) best.set(it.name, it); }
          return [...best.values()].map(it => ({ id: it.instanceId, name: it.name, icon: img(it.icon || ''), shot: it.screenshot ? img(it.screenshot) : '', slot: it.slot, type: it.type || '', exotic: it.tierType === 6,
            power: it.power || 0, element: it.element || '', elIcon: it.elementIcon ? img(it.elementIcon) : '', tier: it.gearTier || 0, grade: gradeBadge(it.grade, esc) || '', perks: (it.perks || []).map(p => p.name).filter(Boolean), copies: n.get(it.name) })); })(),
        // Mod da +10 pezzo per pezzo, con l'energia che resta dopo le mod da combattimento.
        statMods: (() => { const ps = chosenPieces().list, v = statModSlots();
          return ARMOR_SLOTS.map((sl, i) => { const p = ps.find(it => it.slot === sl), cap = Math.max(ARMOR_ENERGY, p?.energy?.capacity || 0), used = usedBy(sl);
            return { stat: v[i] ?? null, cap, used, room: cap - used >= STAT_MOD_COST, cost: STAT_MOD_COST }; }); })(),
        // Icone degli elementi (DestinyDamageTypeDefinition), per gli scudi dell'attività.
        elements: { cinetica: img('/common/destiny2_content/icons/DestinyDamageTypeDefinition_3385a924fd3ccb92c343ade19f19a370.png'), arco: img('/common/destiny2_content/icons/DestinyDamageTypeDefinition_092d066688b879c807c3b460afdd61e6.png'), solare: img('/common/destiny2_content/icons/DestinyDamageTypeDefinition_2a1773e10968f2d088b97c22b22bba9e.png'), vuoto: img('/common/destiny2_content/icons/DestinyDamageTypeDefinition_ceb2f6197dccf3958bb31cc783eb97a0.png'), stasi: img('/common/destiny2_content/icons/DestinyDamageTypeDefinition_530c4c3e7981dc2aefd24fd3293482bf.png'), telascura: img('/common/destiny2_content/icons/DestinyDamageTypeDefinition_b2fe51a94f3533f97079dfa0d27a4096.png') },
        // Icone dei campioni (DestinyBreakerTypeDefinition): 1 barriera, 2 sovraccarichi, 3 inarrestabili.
        champs: { 1: img('/common/destiny2_content/icons/DestinyBreakerTypeDefinition_07b9ba0194e85e46b258b04783e93d5d.png'), 2: img('/common/destiny2_content/icons/DestinyBreakerTypeDefinition_da558352b624d799cf50de14d7cb9565.png'), 3: img('/common/destiny2_content/icons/DestinyBreakerTypeDefinition_825a438c85404efd6472ff9e97fc7251.png') },
        relic: relic && { name: relic.name, icon: img(relic.icon || ''), tiers: relic.tiers.map(t => ({ grade: t.grade, perks: t.perks.map(p => ({ name: p.name, icon: img(p.icon || ''), desc: p.description || '', on: art.has(p.hash) })) })) },
      },
    });
    onSync = applyBuilderLook(look, { $app, summary, esc, actions, view: params.get('vista') }).refresh;
    $app.classList.remove('gx-pending');
  }
}

// ---------- Destiny Data Compendium ----------
// Foglio della community senza licenza: il server lo carica solo in locale (COMPENDIUM=1) finché l'autore non dà il permesso.
const COMPENDIUM_CREDIT = `<small class="clarity-credit">Dati della community dal <a href="https://docs.google.com/spreadsheets/d/1WaxvbLx7UoSZaBqdFr1u32F2uWVLo-CJunJB4nlGUE4" target="_blank" rel="noopener">Destiny Data Compendium</a>, fonte esterna, in inglese · solo in sviluppo locale</small>`;
const compendiumText = (entries) => entries.map(e => `<div class="compendium">${entries.length > 1 ? `<b>${esc(e.name)}</b> <small class="muted">${esc(e.tab)}</small>` : ''}<p>${esc(e.text)}</p></div>`).join('');
const compendiumPanel = (entries) => entries?.length ? `<section class="panel"><h3>I numeri della community</h3>${compendiumText(entries)}${COMPENDIUM_CREDIT}</section>` : '';

// ---------- parole chiave e sinergie ----------
const ELEMENTS = { arco: 'Arco', solare: 'Solare', vuoto: 'Vuoto', stasi: 'Stasi', telascura: 'Telascura', prismatico: 'Prismatico' };
const kwChip = (k) => `<a class="tag kw kw-${esc(k.element || 'neutro')}" href="#/k/${k.id}"
  title="${k.possible ? `Non è fissa: dipende dal perk (${esc(k.via.join(', '))})` : k.roles ? (k.roles.includes('genera') ? 'La genera' : 'Ne approfitta') : ''}">${esc(k.label)}${k.roles ? ` <small>${k.roles.includes('genera') && k.roles.includes('sfrutta') ? 'genera e sfrutta' : k.roles.includes('genera') ? 'genera' : 'sfrutta'}${k.possible ? `, con ${esc(k.via.slice(0, 2).join(' o '))}${k.via.length > 2 ? ` e altri ${k.via.length - 2}` : ''}` : ''}</small>` : ''}</a>`;
// Nelle schede, accanto alla parola: a quale condizione vale.
const kwLine = (k) => { const l = rolesWhen(k).filter(x => x.when); return `<span class="kw-line">${kwChip(k)}${l.map(x => ` <span class="kw-when">${k.roles.length > x.roles.length ? `${x.roles.join(' e ')}: ` : ''}${esc(x.when)}</span>`).join('')}</span>`; };
const PROOF_FROM = { clarity: ' <small>(Clarity, misurato in gioco)</small>', compendium: ' <small>(Compendium della community)</small>', manuale: ' <small>(verificato a mano)</small>' };
const proven = (e) => !e.fonte ? card(e) : `<div class="kw-row">${card(e)}<p class="kw-proof">${e.prova ? `${esc(e.prova)}${PROOF_FROM[e.fonte] || ''}`   : ''}${e.condizione ? ` <span class="kw-when">Condizione: ${esc(e.condizione)}</span>` : ''}</p></div>`;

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
      <div class="cards">${g.rows.map(proven).join('')}</div>`).join('') : '<div class="empty">Nessuna voce.</div>'}</section>`;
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

function wireCalc(item, base, params, onPick) {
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
  // Un perk migliorato (dal profilo) vale come quello normale.
  const baseOf = new Map(sockets.flatMap(s => s.plugs.filter(p => p.enhanced?.hash).map(p => [`${sockKey(s)}:${p.enhanced.hash}`, p.hash])));
  if (fromUrl) for (const part of fromUrl.split(',')) {
    const [i, hs] = part.split(':'), k = groupOf.get(i);
    if (k) sel.set(k, [...(sel.get(k) || []), ...(hs || '').split('.').map(h => baseOf.get(`${k}:${h}`) || h).filter(h => plugOf.has(`${k}:${h}`))].slice(0, byKey.get(k).count || 1));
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
    onPick?.(picked, enhBox.checked);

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
    const [section, tab] = sec;
    const s = S.sections[section];
    const link = `<a href="#/s/${section}">${esc(s.label)}</a>`;
    if (section === 'sottoclassi') return link;
    const look = section === 'estetica' && lookFor(tab, tab === 'navi' || tab === 'spettri' ? data.def.itemTypeDisplayName : '');
    if (look) return `${link} › <a href="#/s/estetica/${look}">${esc(lookName(look))}</a>`;
    const t = s.tabs.find(x => x.id === tab);
    return `${link}${t && s.tabs.length > 1 ? ` › <a href="#/s/${section}?tab=${t.id}">${esc(t.label)}</a>` : ''}`;
  }
  if (data.activity) return `<a href="#/s/attivita">Attività</a>${data.activity.type?.name ? ` › ${esc(data.activity.type.name)}` : ''}`;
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

// Navi, astori e Spettri: shader, transmat e mod sono uguali per tutti e allungavano la scheda senza dire niente del pezzo.
const PLAIN_TYPES = [21, 22, 24];
const PLAIN_SOCKETS = ['4265082475', '4243480345', '2549160099', '3886482628', '446880883'];

// A chi ha fatto l'accesso e non ha ancora il pezzo, la scheda dice in alto dove si ottiene.
async function showWhere(id, item, seq) {
  const sec = item?.section?.[0];
  if (!item?.collectible || !['armi', 'armature', 'estetica'].includes(sec)) return;
  const own = await ownedIn(api, sec);
  if (seq !== routeSeq || !own || !keeper(own, 'no')(id)) return;
  const box = whereBox(own.where(id) || item.collectible.where, esc, true), old = $app.querySelector('.cm-where, .sh-source');
  if (old) old.outerHTML = box;
  else $app.querySelector('.wv-info h1, .sh-intro h1, .detail-head h1')?.insertAdjacentHTML('afterend', box);
}

async function viewDetail(tbl, id, params = new URLSearchParams(), study) {
  const seq = routeSeq;
  const data = await api(`def/${tbl}/${id}`);
  const { def, refs, item, activity, record } = data;
  if (tbl === ITEM_TBL && item && PLAIN_TYPES.includes(def.itemType)) {
    item.sockets = (item.sockets || []).filter(s => !PLAIN_SOCKETS.includes(String(s.categoryHash)));
    delete item.calc;
  }
  const S = await getSections();
  if (seq !== routeSeq) return;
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

  const isWeapon = item?.section?.[0] === 'armi' && item.calc?.kind === 'interp';
  // Weapons and armor: the library chapters that name them, once the page is drawn.
  const cited = tbl === ITEM_TBL && [2, 3].includes(def.itemType) ? () => library.mountCited(id, () => seq !== routeSeq) : () => {};
  if (isWeapon || item?.section?.[0] === 'armature') {
    await (isWeapon ? viewWeaponPiece : viewArmorPiece)(id, data, params, { $app, api, esc, img, fmt, signed, defLink, ARROW, ITEM_TBL, TIER_COLORS, ELEMENT_COLORS, AMMO, sockKey, pickable, clarityText, CLARITY_CREDIT, compendiumText, COMPENDIUM_CREDIT, kwChip: kwLine, card, wireCalc, loadUsedBy, compendiumPanel, clarityPanel, jsonTree, DEV, stale: () => seq !== routeSeq });
    showWhere(id, item, seq);
    return cited();
  }

  const isShader = tbl === ITEM_TBL && def.plug?.plugCategoryIdentifier === 'shader';
  const crumbs = detailCrumbs(tbl, data, S);
  if (isShader) {
    const layout = study ?? 'immersivo';
    $app.innerHTML = `<article class="sh-page sh-${layout}">${shaderHero({ def, item, name, crumbs, esc, img, study: layout })}</article>`;
    wireShaderPalette($app.querySelector('.sh-page'), { api, img, esc, study, id });
    showWhere(id, item, seq);
    return;
  }
  const header = `
    <div class="crumbs">${crumbs}</div>
    <section class="detail-head" style="${tier != null ? `--tier:${TIER_COLORS[tier]};` : ''}${banner ? `--banner:url('${img(banner)}')` : ''}">
      ${dp.icon || def.iconPath ? `<img class="big-ic" src="${img(dp.icon || def.iconPath)}" alt="">` : ''}
      <div>
        <h1>${esc(name)}</h1>
        <div class="sub">${esc(def.itemTypeDisplayName || info.label)}${def.inventory?.tierTypeName ? ` · ${esc(def.inventory.tierTypeName)}` : ''}</div>
        ${facts.length ? `<div class="facts">${facts.map(f => `<span>${f}</span>`).join('')}</div>` : ''}
        ${def.flavorText ? `<p class="flavor">${esc(def.flavorText)}</p>` : ''}
        ${dp.description ? `<p class="desc">${esc(dp.description)}</p>` : ''}
        ${item?.section?.[0] === 'estetica' && item.collectible?.where ? whereBox(item.collectible.where, esc) : ''}
      </div>
    </section>`;
  $app.innerHTML = `
    ${header}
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
          ${item?.collectible?.source && item.section?.[0] !== 'estetica' ? `<dt>Provenienza</dt><dd><a href="${defLink('DestinyCollectibleDefinition', item.collectible.hash)}">${esc(item.collectible.source)}</a></dd>` : ''}
          ${def.redacted ? '<dt>Stato</dt><dd>Oscurato</dd>' : ''}
        </dl></section>
        ${item?.keywords?.length ? `<section class="panel"><h3>Sinergie</h3><div class="tags">${item.keywords.map(kwLine).join('')}</div></section>` : ''}
        ${item?.categories?.length ? `<section class="panel"><h3>Categorie</h3><div class="tags">${item.categories.map(c => `<a class="tag" href="${defLink('DestinyItemCategoryDefinition', c.id)}">${esc(c.name || c.id)}</a>`).join('')}</div></section>` : ''}
        <section class="panel" id="sameHash"></section>
      </aside>
    </div>`;
  if (item?.calc) wireCalc(item, `/d/${tbl}/${id}`, params);
  showWhere(id, item, seq);
  loadUsedBy(tbl, id, 60);
  cited();
  // Altre definizioni con lo stesso hash (es. oggetto ↔ collezionabile ↔ lore).
  const box = document.getElementById('sameHash');
  const same = (await api(`lookup/${id}`)).filter(e => e.tbl !== tbl);
  if (!box?.isConnected) return;
  if (same.length) box.innerHTML = `<h3>${DEV ? 'Stesso hash in altre tabelle' : 'Voci collegate'}</h3><div class="cards one">${same.map(card).join('')}</div>`;
  else box.remove();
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
const isTableSearch = (params) => params.has('tbl') || params.get('vista') === 'tabelle';
async function route() {
  const seq = ++routeSeq;
  const { parts, params } = parseHash();
  // Cambiando un filtro nella stessa sezione l'elenco resta a schermo, attenuato, finché arriva quello nuovo.
  const samePage = parts[0] === 's' && routePath === parts.join('/') && $app.querySelector('.b-main, .wl-out');
  // Nelle schermate del gioco (#/b e #/b-idee/…) un cambio della build lascia a schermo quella attuale finché la nuova è pronta: niente pagina di caricamento.
  const sameGame = (parts[0] === 'b-idee' || parts[0] === 'b') &&routePath === parts.join('/') && $app.querySelector(':scope > .gx');
  routePath = parts.join('/');
  window.scrollTo(0, 0);
  document.body.classList.toggle('is-home', !parts.length || (parts[0] === 'w' && (parts[1] === 'home-prima' || isHomeIdea(parts[1]))));
  document.body.classList.toggle('is-search', parts[0] === 'search' && !isTableSearch(params));
  if (document.body.classList.contains('is-search')) setCompact(false);
  $app.classList.toggle('busy', !!samePage);
  if (!samePage && !sameGame) { $app.classList.remove('gx-pending'); $app.innerHTML = '<div class="loading">Caricamento…</div>'; }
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

// Cosa ha sbloccato chi ha fatto l'accesso e cosa vuole vedere (?mostra=ok o no); senza accesso il filtro non conta.
async function mineIn(sec, params) {
  const own = await ownedIn(api, sec), mode = params?.get('mostra');
  return { own, mode: own && MODES.includes(mode) ? mode : '' };
}
async function weaponIdeas(sec, view, params) {
  const seq = routeSeq;
  const mine = await mineIn(sec, params);
  if (seq !== routeSeq) return;
  return viewWeaponIdeas(sec, view, { ...mine, $app, api, esc, img, fmt, defLink, ARROW, ELEMENT_COLORS, stale: () => seq !== routeSeq });
}

// ---------- sfide (sfide.js) ----------
const challenges = createChallenges({ $app, api, esc, icon, defLink, ITEM_TBL, loggedIn: () => !!(ME?.user || ME?.demo),
  profile: async (fresh) => fresh ? loadProfile(true) : profileOrNull() });

// ---------- mappe (mappe.js) ----------
const maps = createMaps({ $app, api, esc, loggedIn: () => !!(ME?.user || ME?.demo),
  found: async () => { if (!ME) await loadMe(); return ME?.user || ME?.demo ? api('me/found').catch(() => null) : null; } });

// ---------- Claude come Spettro (claude.js) ----------
const claude = createClaude({ $app, api, esc });
const library = createLibrary({ $app, api, esc, img, fmt });

// ---------- home (home-ideas.js, home-fusion.js) ----------
function homeIdea(id) {
  const seq = routeSeq;
  return viewHomeIdea(id, { $app, api, esc, img, fmt, until, whenIt, priceOf, rollLink, defLink, ITEM_TBL, CLASSES, ARROW, homeIcon, hero: homeHero, gradient: LOGO_GRADIENT, challenges, focusSearch,
    sections: getSections, logged: async () => { if (!ME) await loadMe(); return !!(ME?.user || ME?.demo); }, stale: () => seq !== routeSeq });
}

async function dispatch(parts, params) {
  const [p0, p1, p2] = parts;
  if (!p0) return homeIdea('home-fusione');
  // La home di prima resta qui per confronto.
  if (p0 === 'w' && p1 === 'home-prima') return viewHome();
  if (p0 === 'w' && p1 === 'home-fusione') return location.replace('#/');
  if (p0 === 'dev') {
    DEV = p1 !== 'off';
    localStorage.setItem('bg-dev', DEV ? '1' : '0');
    if (!DEV) { location.hash = '#/'; return; }
    return viewTables();
  }
  if (p0 === 'k') return p1 ? viewKeyword(p1) : viewKeywords();
  // Il Builder si apre su quello che il personaggio indossa adesso; senza accesso, dalla creazione guidata.
  if ((p0 === 'b' && !params.size) || (['b', 'b-idee'].includes(p0) && params.has('indosso'))) return openWorn(params, p0 === 'b' ? '#/b' : `#/b-idee/${p1}`);
  if (p0 !== 'b' && p0 !== 'b-idee') sessionStorage.removeItem('bx-last');
  if (p0 === 'partitura') { const seq = routeSeq; return viewPartitura(params, { $app, api, esc, img, profileOrNull, ownedArmorOf, optimizeArmor, ARMOR_STATS, stale: () => seq !== routeSeq }); } // la build letta a momenti dello scontro (partitura.js)
  if (p0 === 'b-nuovo') { const seq = routeSeq; return viewNuovo(params, { $app, api, esc, img, ITEM_TBL, profileOrNull, sockKey, pickable, ownedArmorOf, optimizeArmor, tuneDelta, ARMOR_STATS, stale: () => seq !== routeSeq }); } // il Builder rifatto: solo scheletro, vedi builder-nuovo.js
  if (p0 === 'b-guida' || p0 === 'b-banco') { const seq = routeSeq; return viewGuide(params, { $app, api, esc, img, ITEM_TBL, sockKey, pickable, profileOrNull, ownedArmorOf, optimizeArmor, ARMOR_SLOTS, ARMOR_STATS, BUILD_CLASSES, gradeBadge, look: p0 === 'b-banco' ? 'banco' : '', stale: () => seq !== routeSeq }); }
  if (p0 === 'b') return viewBuilder(params, 'personaggio', '#/b'); // il Builder usa le schermate del gioco, a partire da Personaggio
  if (p0 === 'b-idee' && BUILDER_LOOKS.includes(p1)) return viewBuilder(params, p1);
  // Dotazioni: slot del gioco e dotazioni salvate sull'account (loadouts.js).
  if (p0 === 'dotazioni' || p0 === 'loadout') { const seq = routeSeq; return viewDotazioni(params, { $app, api, esc, img, postJson, equipFlow, localBuilds: savedBuilds, clearLocal: () => localStorage.removeItem(SAVED_KEY), stale: () => seq !== routeSeq }); }
  // Adesso: rotazioni, eventi e venditori, aperti a tutti.
  if (['rotazioni', 'eventi', 'venditori', 'negozi'].includes(p0)) {
    const seq = routeSeq, ctx = { $app, api, esc, img, until, whenIt, priceOf, rollLink, defLink, ITEM_TBL, CLASSES, stale: () => seq !== routeSeq };
    return p0 === 'rotazioni' ? viewRotations(ctx) : p0 === 'eventi' ? viewEvents(ctx) : viewMarket(params, ctx);
  }
  if (p0 === 'sfide') return challenges.view(p1);
  if (p0 === 'mappe-idee') return maps.view(p2, p1);
  if (p0 === 'mappe') return maps.view(p1);
  // Claude come Spettro: the living Ghost page. The old setup page stays at #/claude/classica.
  if (p0 === 'claude' && p1 === 'classica') return claude.view();
  const spettro = (v) => { const seq = routeSeq; return viewSpettroIdea(v, { $app, api, esc, img, stale: () => seq !== routeSeq }); };
  if (p0 === 'claude') return spettro('spettro-vivo');
  if (p0 === 'w' && isSpettroIdea(p1)) return spettro(p1);
  // Il mio Guardiano: schermo del personaggio con cambio classe e statistiche. Senza accesso, o senza personaggi, resta la vista classica.
  const guardian = (view, home) => {
    const seq = routeSeq;
    return viewGuardianIdea(view, params, { $app, api, esc, img, fmt, defLink, rollLink, builderLinkFor, ITEM_TBL, TIER_COLORS,
      home, fallback: () => viewMe(params), stale: () => seq !== routeSeq });
  };
  if (p0 === 'w' && isGuardianIdea(p1)) return guardian(p1, `#/w/${p1}`);
  // Collezioni (collections-gallery.js): #/collezioni è la galleria, #/collezioni/<nodo> una sezione.
  // I primi indirizzi (l'albero e le proposte) portano qui.
  if (p0 === 't' && p1 === 'collezioni' && !params.size) return location.replace('#/collezioni');
  if (p0 === 'collezioni-idee' && (p1 === 'galleria' || ['armi', 'armature', 'estetica'].includes(p1))) {
    return location.replace(['#/collezioni', ...(p1 === 'galleria' ? [] : [p1]), ...parts.slice(2)].join('/') + (params.size ? `?${params}` : ''));
  }
  // Armi, armature ed estetica stanno in Equipaggiamento, con sopra cosa hai sbloccato (collections-mode.js).
  if (p0 === 'collezioni' && ['armi', 'armature', 'estetica'].includes(p1)) {
    return location.replace(`#/s/${p1}${p2 ? `/${p2}` : ''}${params.size ? `?${params}` : ''}`);
  }
  if (p0 === 'collezioni') { const seq = routeSeq; return viewCollectionIdea('galleria', p1, params, { $app, api, esc, img, fmt, defLink, ARROW, stale: () => seq !== routeSeq }); }
  if (p0 === 'collezioni-idee') { const seq = routeSeq; return viewCollectionIdea(p1, parts[2], params, { $app, api, esc, img, fmt, defLink, ARROW, stale: () => seq !== routeSeq }); }
  if (p0 === 'me' && p1 === 'deposito') return viewVault(params);
  if (p0 === 'me' && p1 === 'pulizia') return viewCleanupPage(params);
  if (p0 === 'me' && p1 === 'companion') return viewCompanionPage(params);
  // La vecchia pagina Loadout ora è Dotazioni.
  if (p0 === 'me' && p1 === 'loadout') return location.replace(`#/dotazioni${params.get('p') ? `?c=${params.get('p')}` : ''}`);
  if (p0 === 'me' && p1 === 'pannelli') return viewMe(params);
  if (p0 === 'me') return guardian('me-unito', '#/me');
  if (p0 === 'accesso') return viewMe(params);
  if (p0 === 'tables') return viewTables();
  if (p0 === 'search') {
    if (isTableSearch(params)) return viewSearch(params);
    const seq = routeSeq;
    return viewSearchPage(params, { $app, api, esc, img, fmt, defLink, tableInfo, ARROW, ITEM_TBL, AMMO, DEV, stale: () => seq !== routeSeq });
  }
  // The activities list is a console-style dashboard (activities.js): ?q= searches, ?modo= opens one mode with all its activities.
  if (p0 === 's' && p1 === 'attivita') { const seq = routeSeq; return viewActivities(params, { $app, api, esc, img, stale: () => seq !== routeSeq }); }
  // Armi apre sugli elementi e Armature sulle classi; con un filtro o una scheda nell'indirizzo mostra l'elenco.
  if (p0 === 's' && hasPanels(p1) && (isGroup(p1, p2) || (!p2 && [...params.keys()].every(k => k === 'mostra')))) return weaponIdeas(p1, p2 || 'elementi', params);
  if (p0 === 's' && hasPanels(p1)) {
    const seq = routeSeq, mine = await mineIn(p1, params);
    if (seq !== routeSeq) return;
    return viewList(p1, params, { ...mine, $app, api, esc, img, fmt, defLink, pager, PAGE, ARROW, ELEMENT_COLORS, TIER_COLORS, stale: () => seq !== routeSeq });
  }
  const subclasses = p0 === 's' && p1 === 'sottoclassi';
  if (subclasses || (p0 === 'w' && isSubIdea(p1))) {
    const seq = routeSeq, { own } = await mineIn('sottoclassi');
    if (seq !== routeSeq) return;
    await viewSubIdea(subclasses ? 'sub-mano' : p1, p2, { own, fmt, $app, api, esc, img, ITEM_TBL, stale: () => seq !== routeSeq });
    if (seq === routeSeq && p0 === 'w' && p1 === 'sub-mano') markNav();
    return;
  }
  const look = p0 === 's' && p1 === 'estetica';
  if (p0 === 'w' && isCosmo(p1)) return location.replace(cosmoUrl(p1, params));
  if (look && !p2 && params.size === 1 && params.get('tab') === 'tutto') return location.replace(cosmoUrl('est-componi'));
  if (look && p2 === 'catalogo') return location.replace(cosmoUrl('est-componi'));
  if (look && isCosmo(`est-${p2}`)) {
    const seq = routeSeq;
    return viewCosmo(`est-${p2}`, params, { $app, api, esc, img, fmt, defLink, ARROW, stale: () => seq !== routeSeq });
  }
  // I primi indirizzi di galleria e mappe portano a quelli definitivi.
  if (p0 === 'w' && p1 === 'est-galleria') return location.replace('#/s/estetica');
  if (p0 === 'w' && p1 === 'est-mappa') return location.replace(`#/s/estetica${isLook(p2) ? `/${p2}` : ''}`);
  // Estetica apre la galleria e ogni categoria la sua mappa.
  if (look && !p2 && params.size && [...params.keys()].every(k => k === 'tab' || k === 'typeName')) {
    const id = lookFor(params.get('tab'), params.get('typeName'));
    if (id) return location.replace(`#/s/estetica/${id}`);
  }
  if ((look && (isLook(p2) || !params.size)) || (p0 === 'w' && isLookIdea(p1))) {
    const seq = routeSeq;
    const ctx = { TIERS: TIER_COLORS, $app, api, esc, img, fmt, defLink, ARROW, stale: () => seq !== routeSeq };
    if (look && !isLook(p2)) { ctx.own = await ownedIn(api, 'estetica'); if (seq !== routeSeq) return; }
    return look && isLook(p2) ? viewLookMap(p2, ctx) : viewLookIdea(look ? 'est-galleria' : p1, ctx);
  }
  if (p0 === 'w' && isHomeIdea(p1)) return homeIdea(p1);
  // Valute e Altro aprono la Zecca e la Bacheca (world-pages.js); con un filtro nell'indirizzo mostrano l'elenco.
  if (p0 === 's' && (p1 === 'valute' || p1 === 'altro') && !p2 && !params.size) {
    const seq = routeSeq, ctx = { $app, api, esc, img, fmt, defLink, ARROW, TIERS: TIER_COLORS, profile: profileOrNull, stale: () => seq !== routeSeq };
    return p1 === 'valute' ? viewMint(params, ctx) : viewBoard(params, ctx);
  }
  if (p0 === 's' && p1) return viewSection(p1, params);
  if (p0 === 'w' && p1) return weaponIdeas('armi', p1);
  // Lore: books, entries, releases, categories and history. Old lore addresses land here too.
  if (p0 === 'lore') { const seq = routeSeq; return library.view(p1, p2, params, () => seq !== routeSeq); }
  if (p0 === 't' && p1 === 'lore') return location.replace('#/lore');
  // Activity page (activity.js); the old study addresses land on it.
  if (p0 === 'attivita' && p1) return location.replace(`#/d/DestinyActivityDefinition/${p2 || p1}`);
  if (p0 === 'd' && p1 === 'DestinyActivityDefinition' && p2) { const seq = routeSeq; if (await viewActivity(p2, { $app, api, esc, img, fmt, stale: () => seq !== routeSeq })) return; }
  if (p0 === 'titoli') return location.replace('#/t/trionfi?tab=titoli');
  // The triumph section has its own pages (triumph.js); other trees keep the generic view.
  if (p0 === 't' && p1 === 'trionfi') { const seq = routeSeq; return viewTriumphHome(params, { $app, api, esc, img, fmt, stale: () => seq !== routeSeq }); }
  if (p0 === 't' && p1) return viewTree(p1, params);
  if (p0 === 'n' && p1 && await library.owns(p1)) return library.fromNode(p1);
  if (p0 === 'n' && p1) { const seq = routeSeq; if (await viewTriumphNode(p1, params, { $app, api, esc, img, fmt, stale: () => seq !== routeSeq })) return; }
  if (p0 === 'n' && p1) return renderNode(p1, params);
  if (p0 === 'd' && p1 === 'DestinyRecordDefinition' && p2 && await library.fromRecord(p2)) return;
  if (p0 === 'd' && p1 === 'DestinyLoreDefinition' && p2 && await library.fromLore(p2)) return;
  if (p0 === 'items') { location.hash = { 3: '#/s/armi', 2: '#/s/armature' }[params.get('type')] || '#/s/estetica'; return; }
  if (p0 === 'table' && p1) return viewTable(p1, params);
  if (p0 === 'shader' && SHADER_STUDIES.includes(p1) && p2) return viewDetail(ITEM_TBL, p2, params, p1);
  // Triumph page: #/trionfo/<hash>. Record details open it too; records outside the triumph tree keep the plain detail.
  if (p0 === 'trionfo' && ['sigillo', 'scheda', 'cammino'].includes(p1) && p2) return location.replace(`#/trionfo/${p2}`);
  if (p0 === 'trionfo' && p1) { const seq = routeSeq; if (await viewTriumph(p1, { $app, api, esc, img, fmt, stale: () => seq !== routeSeq })) return; $app.innerHTML = '<div class="empty">Trionfo non trovato.</div>'; return; }
  if (p0 === 'd' && p1 === 'DestinyRecordDefinition' && p2) { const seq = routeSeq; if (await viewTriumph(p2, { $app, api, esc, img, fmt, stale: () => seq !== routeSeq })) return; }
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
    box.innerHTML = rows.map(r => `<a href="${defLink(r.tbl, r.id)}">${icon(r, 'sm')}<span><b>${esc(r.name)}</b><small>${esc(r.name_en ? `${r.name_en} · ` : '')}${esc(r.type_name || tableInfo(r.tbl).label)}</small></span></a>`).join('')
      + `<a class="all" href="#/search?q=${encodeURIComponent(q)}">Tutti i risultati per “${esc(q)}” →</a>`;
    box.hidden = false;
  }, 180);
};
document.addEventListener('click', (e) => { if (!form.contains(e.target) || e.target.closest('.suggest a')) box.hidden = true; });

// "/" porta alla ricerca da qualsiasi pagina.
function focusSearch() { const el = document.getElementById('bigSearch') || form.q; el.focus(); el.select(); }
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
  if (document.body.classList.contains('is-search')) on = false; // lì la ricerca è già nella pagina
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
// Anche chi apre il sito su una pagina senza profilo viene avvisato delle armature nuove: una lettura sola, quando la pagina è ferma.
setTimeout(() => profileOrNull(), 8000);
mountGhostDock({ api, esc, img });
