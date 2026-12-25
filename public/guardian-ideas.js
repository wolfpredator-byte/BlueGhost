// Il mio Guardiano: tre proposte (schermo, cambio classe, costellazione) e la loro fusione, 'me-unito'.
// Stessa scena a tutto schermo (l'arte della sottoclasse) e stesso flusso sotto; cambia solo il pezzo interattivo.
import { gradeBadge, gradeWhy } from './roll-grade.js';

const VIEWS = { 'me-schermo': screen, 'me-classi': classes, 'me-stelle': stars, 'me-unito': one };
export const isGuardianIdea = (v) => v in VIEWS;

// Colori degli elementi, come nella pagina Sottoclassi.
const ELS = [
  { key: 'arc', c: '#86d6f2', deep: '#12303e' }, { key: 'thermal', c: '#ff8a4a', deep: '#46170a' }, { key: 'solar', c: '#ff8a4a', deep: '#46170a' },
  { key: 'void', c: '#b48cff', deep: '#24124c' }, { key: 'stasis', c: '#7f9bff', deep: '#0c1645' },
  { key: 'strand', c: '#4be585', deep: '#052c13' }, { key: 'prism', c: '#ff9ad6', deep: '#561b45' },
];
// Cosa fa ogni statistica: fino a 100 l'effetto base, oltre 100 un bonus in più.
const STAT_TEXT = {
  'Armi': ['Ricarica e maneggevolezza più rapide, e più danni con le armi contro i nemici comuni.', 'Oltre 100 aumentano anche i danni contro boss e veicoli, e trovi più munizioni.'],
  'Salute': ['Recuperi più salute dai globi e resisti meglio al rinculo quando ti colpiscono.', 'Oltre 100 rigeneri lo scudo più in fretta.'],
  'Classe': ["L'abilità di classe si ricarica più in fretta.", "Oltre 100 usarla ti dà anche uno scudo extra."],
  'Granata': ['La granata si ricarica più in fretta.', 'Oltre 100 le granate fanno anche più danni.'],
  'Super': ["L'energia della Super cresce più in fretta.", 'Oltre 100 la Super fa anche più danni.'],
  'Corpo a corpo': ["L'attacco corpo a corpo si ricarica più in fretta.", 'Oltre 100 colpisce anche più forte.'],
};

const defs = new Map();
const wait = (ms) => new Promise(r => setTimeout(r, ms));

export async function viewGuardianIdea(view, params, ctx) {
  const { $app, api, esc } = ctx;
  // One retry: a slow server should not bounce you back to the old page.
  const me = await api('me').catch(() => api('me')).catch(() => null);
  if (!me?.user && !me?.demo) { ctx.fallback(); return; }
  const p = await api('me/profile').catch(() => api('me/profile'));
  if (ctx.stale()) return;
  const chars = p.characters;
  if (!chars.length) { ctx.fallback(); return; }
  const def = (hash) => {
    if (!defs.has(hash)) defs.set(hash, api(`def/${ctx.ITEM_TBL}/${hash}`).then(r => r.def).catch(() => null));
    return defs.get(hash);
  };
  // L'arte e l'elemento di ogni personaggio vengono dalla sua sottoclasse.
  const looks = await Promise.all(chars.map(async c => {
    const d = c.subclass && await def(c.subclass.hash);
    const build = d?.talentGrid?.buildName || '';
    const el = ELS.find(e => build.startsWith(e.key)) || ELS[3];
    return { el, shot: d?.screenshot ? ctx.img(d.screenshot) : '' };
  }));
  if (ctx.stale()) return;
  const at = Math.max(0, chars.findIndex(c => c.id === params.get('c')));
  const kit = { ...ctx, p, chars, looks, def, at, view, params };
  VIEWS[view](kit);
}

// ---------- pezzi condivisi ----------
const paint = (root, look) => {
  root.style.setProperty('--el', look.el.c);
  root.style.setProperty('--deep', look.el.deep);
};
const art = (src, focus = '') => `<div class="gd-art" data-want="${src}" ${focus ? `style="--focus:${focus}"` : ''}>${src ? `<img src="${src}" alt="">` : ''}</div>`;
// Dissolve verso una nuova immagine: la nuova entra sopra, la vecchia sparisce.
function swapArt(root, src) {
  const box = root.querySelector('.gd-art');
  // Only the latest request may land: a slow older image must never replace a newer one.
  if (!src || box.dataset.want === src) return;
  box.dataset.want = src;
  const next = new Image();
  next.alt = '';
  next.src = src;
  next.className = 'is-out';
  const show = () => {
    if (box.dataset.want !== src) return;
    box.append(next);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      next.classList.remove('is-out');
      box.querySelectorAll('img').forEach(i => { if (i !== next) { i.classList.add('is-out'); setTimeout(() => i.remove(), 900); } });
    }));
  };
  next.decode().then(show, show);
}
const hours = (c) => Math.round(c.minutesPlayed / 60);
const meta = ({ fmt, esc }, c) => `<p class="gd-meta"><b>${esc(c.race)}</b>${c.title ? ` · ${esc(c.title)}` : ''} · ${fmt(hours(c))} ore di gioco · ultima volta ${agoIt(c.lastPlayed)}</p>`;
function agoIt(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000), h = Math.round(m / 60), d = Math.round(m / 1440);
  return m < 60 ? `${m} min fa` : m < 1440 ? (h === 1 ? "un'ora fa" : `${h} ore fa`) : d === 1 ? 'ieri' : `${d} giorni fa`;
}
const pct = (o) => Math.max(0, Math.min(100, (o.progress / (o.total || 1)) * 100));
const progress = ({ fmt }, o) => `<span class="gd-prog"><i style="--p:${pct(o)}%"></i>${o.percent ? `${Math.round(pct(o))}%` : `${fmt(o.progress)}/${fmt(o.total)}`}</span>`;

function pursuits(k, list, empty) {
  const { esc, img, defLink, ITEM_TBL } = k;
  if (!list.length) return `<p class="gd-demo">${empty}</p>`;
  return `<div class="gd-pursuits">${list.map(x => {
    const o = (x.objectives || [])[0];
    return `<a class="gd-pursuit" href="${defLink(ITEM_TBL, x.hash)}"><img src="${img(x.icon)}" alt="" loading="lazy">
      <b>${esc(x.name)}</b><small>${x.expires ? `Scade ${new Date(x.expires).toLocaleString('it-IT', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</small>
      ${o ? progress(k, o) : ''}</a>`;
  }).join('')}</div>`;
}

// Il flusso sotto la scena: niente riquadri, solo sezioni che condividono la luce dell'elemento.
function flow(k, c) {
  const { p, esc, img, fmt, defLink, ITEM_TBL, builderLinkFor } = k;
  const t = p.triumphs || {};
  const tracked = t.tracked;
  return `<div class="gd-flow">
    <section class="gd-sec"><h2>Taglie <small>${c.bounties.length}</small></h2>${pursuits(k, c.bounties, 'Nessuna taglia attiva.')}</section>
    <section class="gd-sec"><h2>Missioni e imprese <small>${c.quests.length}</small></h2>${pursuits(k, c.quests, 'Nessuna missione in corso.')}</section>
    <section class="gd-sec"><h2>Trionfi</h2>
      <div class="gd-honors">
        <span class="gd-num"><b>${fmt(t.active ?? 0)}</b><span>Punteggio attivo</span></span>
        <span class="gd-num"><b>${fmt(t.legacy ?? 0)}</b><span>Punteggio storico</span></span>
        <span class="gd-num"><b>${fmt(t.lifetime ?? 0)}</b><span>Totale</span></span>
        ${tracked ? `<a class="gd-tracked" href="${defLink('DestinyRecordDefinition', tracked.hash)}"><img src="${img(tracked.icon)}" alt="">
          <em>Stai seguendo</em><b>${esc(tracked.name)}</b>${(tracked.objectives || []).slice(0, 1).map(o => progress(k, o)).join('')}</a>` : ''}
      </div></section>
    <section class="gd-sec"><h2>Valute</h2>
      <div class="gd-wallet">${p.currencies.map(x => `<a class="gd-coin" href="${defLink(ITEM_TBL, x.hash)}"><img src="${img(x.icon)}" alt=""><span><b>${fmt(x.quantity)}</b><small>${esc(x.name)}</small></span></a>`).join('')}</div></section>
    <section class="gd-cta">
      <a class="gd-btn is-main" href="${builderLinkFor(c)}">Apri questa build nel builder →</a>
      <a class="gd-btn" href="#/me/deposito">Tutti gli oggetti</a>
      <a class="gd-btn" href="#/dotazioni?c=${c.id}">Dotazioni</a>
      ${p.demo ? '<span class="gd-demo">Profilo di prova: dati finti generati dal manifest.</span>' : ''}
    </section>
  </div>`;
}

// ---------- 1 · Schermo del personaggio ----------
function screen(k) {
  const { $app, esc, img, fmt, chars, looks, at, TIER_COLORS } = k;
  const c = chars[at], look = looks[at];
  const slot = (it) => `<a class="gd-slot" href="${k.rollLink(it)}" data-id="${it.instanceId}" ${it.tierType != null ? `style="--tier:${TIER_COLORS[it.tierType]}"` : ''}>
    <img src="${img(it.icon)}" alt="" loading="lazy"><span><b>${esc(it.name)}${gradeBadge(it.grade, esc)}</b><small>${esc([it.type, it.element].filter(Boolean).join(' · '))}</small></span></a>`;
  const all = [...c.weapons, ...c.armor, ...c.extras];
  const sub = c.subclass;
  const intro = `<p class="gd-eyebrow">Sottoclasse</p><h4>${esc(sub?.name || c.className)}</h4>
    <div class="gd-perks">${(sub?.perks || []).slice(0, 6).map(x => `<span class="gd-perk"><img src="${img(x.icon)}" alt="">${esc(x.name)}</span>`).join('')}</div>
    <p class="gd-hint">Passa sopra un pezzo per vederlo da vicino.</p>`;
  $app.innerHTML = `<article class="gd gd-screen">
    <section class="gd-hero">${art(look.shot, '42% 30%')}
      <div class="gd-col is-left"><h3>Armi</h3>${c.weapons.map(slot).join('')}</div>
      <div class="gd-center">
        <div class="gd-sheet" data-empty>${intro}</div>
        <div><p class="gd-eyebrow">${esc([k.p.name, sub?.name].filter(Boolean).join(' · '))}</p>
          <h1 class="gd-name">${esc(c.className)}</h1>
          <span class="gd-light">${c.light}</span>${meta(k, c)}</div>
      </div>
      <div class="gd-col is-right"><h3>Armatura</h3>${[...c.armor, ...c.extras].map(slot).join('')}</div>
    </section>
    ${flow(k, c)}
  </article>`;
  const root = $app.querySelector('.gd');
  paint(root, look);
  const sheet = root.querySelector('.gd-sheet');
  let token = 0, leave;
  const focus = async (el) => {
    clearTimeout(leave);
    const it = all.find(x => x.instanceId === el.dataset.id);
    root.querySelectorAll('.gd-slot').forEach(s => s.classList.toggle('is-on', s === el));
    const stats = (it.stats || []).filter(s => s.value > 0).slice(0, 6);
    sheet.removeAttribute('data-empty');
    sheet.innerHTML = `<p class="gd-eyebrow">${esc([it.type, it.power ? `◆ ${it.power}` : '', it.masterwork ? 'Capolavoro' : ''].filter(Boolean).join(' · '))}</p>
      <h4>${esc(it.name)}${gradeBadge(it.grade, esc)}</h4>${it.grade ? `<p>${esc(gradeWhy(it.grade))}</p>` : ''}
      <div class="gd-perks">${(it.perks || []).slice(0, 6).map(x => `<span class="gd-perk"><img src="${img(x.icon)}" alt="">${esc(x.name)}</span>`).join('') || (it.set ? `<span class="gd-perk">Set · ${esc(it.set.name)}</span>` : '')}</div>
      ${stats.length ? `<div class="gd-bars">${stats.map(s => `<span>${esc(s.name)}</span><i style="--p:${Math.min(100, s.value)}%"></i><b>${s.value}</b>`).join('')}</div>` : ''}`;
    const my = ++token;
    const d = await k.def(it.hash);
    if (my === token && root.isConnected && d?.screenshot) swapArt(root, img(d.screenshot));
  };
  const reset = () => {
    leave = setTimeout(() => {
      token++;
      root.querySelectorAll('.gd-slot').forEach(s => s.classList.remove('is-on'));
      sheet.setAttribute('data-empty', '');
      sheet.innerHTML = intro;
      swapArt(root, look.shot);
    }, 260);
  };
  root.querySelectorAll('.gd-slot').forEach(el => {
    el.addEventListener('pointerenter', () => focus(el));
    el.addEventListener('focus', () => focus(el));
    el.addEventListener('pointerleave', reset);
    el.addEventListener('blur', reset);
  });
}

// ---------- 2 · Cambio classe ----------
function classes(k) {
  const { $app, esc, img, chars, looks, TIER_COLORS } = k;
  let at = k.at;
  const tiles = chars.map((c, i) => `<button type="button" class="gd-tile" aria-pressed="${i === at}" data-i="${i}" style="--shot:url('${looks[i].shot}');--tc:${looks[i].el.c}">
    <b>${esc(c.className)}</b><small>◆ ${c.light} · ${esc(c.subclass?.name || '')}</small></button>`).join('');
  const gear = (list) => `<div class="gd-gear">${list.map(it => `<a href="${k.rollLink(it)}" title="${esc(it.name)}" ${it.tierType != null ? `style="--tier:${TIER_COLORS[it.tierType]}"` : ''}><img src="${img(it.icon)}" alt="${esc(it.name)}" loading="lazy"></a>`).join('')}</div>`;
  const stage = (c) => `<p class="gd-eyebrow">${esc(c.subclass?.name || '')}</p>
    <h1 class="gd-name">${esc(c.className)}</h1>
    <div class="gd-row"><span class="gd-light">${c.light}</span>${gear(c.weapons)}${gear(c.armor)}</div>
    <div class="gd-statline">${c.stats.map(s => `<span>${esc(s.name)}<b>${s.value}</b><i style="--p:${Math.min(100, s.value / 2)}%"></i></span>`).join('')}</div>
    ${meta(k, c)}`;
  const render = (i) => `<section class="gd-hero">${art(looks[i].shot, '40% 30%')}
      <div class="gd-tiles" role="group" aria-label="Personaggi">${tiles}</div>
      <div class="gd-stage">${stage(chars[i])}</div>
    </section><div class="gd-below">${flow(k, chars[i])}</div>`;
  $app.innerHTML = `<article class="gd gd-classes">${render(at)}</article>`;
  const root = $app.querySelector('.gd');
  paint(root, looks[at]);
  const pick = async (i) => {
    if (i === at) return;
    at = i;
    history.replaceState(history.state, '', `${k.home}?c=${chars[i].id}`);
    root.querySelectorAll('.gd-tile').forEach(t => t.setAttribute('aria-pressed', String(Number(t.dataset.i) === i)));
    paint(root, looks[i]);
    swapArt(root, looks[i].shot);
    const box = root.querySelector('.gd-stage');
    box.classList.add('is-leaving');
    await wait(300);
    box.innerHTML = stage(chars[i]);
    root.querySelector('.gd-below').innerHTML = flow(k, chars[i]);
    box.classList.remove('is-leaving');
  };
  root.querySelectorAll('.gd-tile').forEach(t => t.addEventListener('click', () => pick(Number(t.dataset.i))));
}

// ---------- 3 · Costellazione delle statistiche ----------
function stars(k) {
  const { $app, esc, chars, looks, at } = k;
  const c = chars[at], look = looks[at];
  const S = c.stats, n = S.length, R = 240, C = 320;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [C + Math.cos(a) * R * v, C + Math.sin(a) * R * v]; };
  const poly = (f) => S.map((s, i) => pt(i, f(s)).map(x => x.toFixed(1)).join(',')).join(' ');
  const rings = [.25, .5, .75, 1].map(v => `<polygon class="gd-ring${v === .5 ? ' is-mid' : ''}" points="${poly(() => v)}"/>`).join('');
  const spokes = S.map((s, i) => { const [x, y] = pt(i, 1); return `<line class="gd-spoke" x1="${C}" y1="${C}" x2="${x}" y2="${y}"/>`; }).join('');
  const nodes = S.map((s, i) => {
    const [x, y] = pt(i, Math.min(1, s.value / 200)), [lx, ly] = pt(i, 1.17);
    const anchor = Math.abs(lx - C) < 20 ? 'middle' : lx > C ? 'start' : 'end';
    return `<g class="gd-star" tabindex="0" role="button" data-i="${i}" aria-label="${esc(s.name)} ${s.value}">
      <circle class="gd-hit" cx="${lx}" cy="${ly}" r="46"/><circle cx="${x}" cy="${y}" r="6"/>
      <text x="${lx}" y="${ly - 6}" text-anchor="${anchor}">${esc(s.name)}</text>
      <text class="gd-val" x="${lx}" y="${ly + 22}" text-anchor="${anchor}">${s.value}</text></g>`;
  }).join('');
  const readout = (i) => {
    const s = S[i], [base, more] = STAT_TEXT[s.name] || ['', ''];
    return `<p class="gd-eyebrow">Statistica</p><h4>${esc(s.name)} <span>${s.value} / 200</span></h4>
      <div class="gd-scale" style="--p:${Math.min(100, s.value / 2)}%"><i></i></div>
      <p>${esc(base)}</p><p>${esc(more)} ${s.value < 100 ? `Ti mancano ${100 - s.value} punti per arrivarci.` : s.value > 100 ? 'Il bonus è già attivo.' : 'Sei esattamente sulla soglia.'}</p>`;
  };
  const best = S.reduce((b, s, i) => s.value > S[b].value ? i : b, 0);
  $app.innerHTML = `<article class="gd gd-stars">
    <section class="gd-hero">${art(look.shot, '60% 30%')}
      <div>
        <p class="gd-eyebrow">${esc(c.subclass?.name || '')}</p>
        <h1 class="gd-name">${esc(c.className)}</h1>
        <span class="gd-light">${c.light}</span>${meta(k, c)}
        <div class="gd-readout" aria-live="polite">${readout(best)}</div>
      </div>
      <div class="gd-chart"><svg viewBox="-150 -30 940 700" aria-label="Statistiche del personaggio">
        ${rings}${spokes}<polygon class="gd-shape" points="${poly(s => Math.min(1, s.value / 200))}"/>${nodes}</svg></div>
    </section>
    ${flow(k, c)}
  </article>`;
  const root = $app.querySelector('.gd');
  paint(root, look);
  const box = root.querySelector('.gd-readout');
  const show = (i) => {
    root.querySelectorAll('.gd-star').forEach(g => g.classList.toggle('is-on', Number(g.dataset.i) === i));
    box.innerHTML = readout(i);
  };
  show(best);
  root.querySelectorAll('.gd-star').forEach(g => {
    const i = Number(g.dataset.i);
    g.addEventListener('pointerenter', () => show(i));
    g.addEventListener('focus', () => show(i));
  });
}

// ---------- 4 · Unito: schermo del personaggio, cambio classe in alto, costellazione accanto all'armatura ----------
// Compact radar (shape only) beside a readable list of all six stats: hovering either lights both.
function statPanel(esc, S) {
  const n = S.length, R = 62, C = 70;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [C + Math.cos(a) * R * v, C + Math.sin(a) * R * v]; };
  const poly = (f) => S.map((s, i) => pt(i, f(s)).map(x => x.toFixed(1)).join(',')).join(' ');
  const rings = [.5, 1].map(v => `<polygon class="gd-ring${v === .5 ? ' is-mid' : ''}" points="${poly(() => v)}"/>`).join('');
  const spokes = S.map((s, i) => { const [x, y] = pt(i, 1); return `<line class="gd-spoke" x1="${C}" y1="${C}" x2="${x}" y2="${y}"/>`; }).join('');
  const dots = S.map((s, i) => { const [x, y] = pt(i, Math.min(1, s.value / 200)); return `<circle class="gd-dot" data-stat="${i}" cx="${x}" cy="${y}" r="3.5"/>`; }).join('');
  const rows = S.map((s, i) => `<button type="button" class="gd-statrow" data-stat="${i}"><span>${esc(s.name)}</span><b>${s.value}</b>
    <i style="--p:${Math.min(100, s.value / 2)}%"></i></button>`).join('');
  return `<div class="gd-statgrid"><svg viewBox="0 0 140 140" aria-hidden="true">${rings}${spokes}
    <polygon class="gd-shape" points="${poly(s => Math.min(1, s.value / 200))}"/>${dots}</svg>
    <div class="gd-statlist">${rows}</div></div>`;
}

// ---------- subclass mode: only what you wear, alternatives one click away ----------
const kits = new Map();
const kitOf = (k, hash) => {
  if (!kits.has(hash)) kits.set(hash, k.api(`def/${k.ITEM_TBL}/${hash}`).catch(() => null));
  return kits.get(hash);
};
const STAT_NAMES = ['Armi', 'Salute', 'Classe', 'Granata', 'Super', 'Corpo a corpo'];
// Game text ends fragments with lines like "-10 salute ▼": pull those out as numbers, keep the rest as prose.
function splitDesc(text) {
  const deltas = [];
  const prose = (text || '').split('\n').filter(line => {
    const m = line.trim().match(/^([+\-−]\d+)\s+(.+?)\s*[▲▼]?$/);
    const stat = m && STAT_NAMES.find(s => s.toLowerCase() === m[2].toLowerCase());
    if (stat) { deltas.push({ stat, v: Number(m[1].replace('−', '-')) }); return false; }
    return true;
  }).join(' ');
  // "[Solare] solare" keeps one word; "[Granata] : lancia" becomes "Granata: lancia".
  const clean = prose.replace(/\[([^\]]+)\]\s*(?=\1)/gi, '').replace(/\[([^\]]+)\]/g, '$1').replace(/\s+:\s*/g, ': ').replace(/\s+/g, ' ').trim();
  return { text: clean, deltas };
}
// Equipped picks by role, enriched with the game's description; each knows the other options for its socket.
function readKit(sub, data) {
  const groups = data?.item?.sockets || [];
  const sockets = groups.flatMap(g => g.sockets.map(s => ({ ...s, category: g.category })));
  const plug = new Map(sockets.flatMap(s => s.plugs).map(p => [String(p.hash), p]));
  const role = (suffix) => [...new Map(sub.perks.filter(x => x.cat.endsWith('.' + suffix)).map(x => {
    const p = plug.get(String(x.hash)) || {};
    const socket = sockets.find(s => s.plugs.some(q => String(q.hash) === String(x.hash)));
    return [String(x.hash), { ...x, type: (p.type || '').split(' | ')[0], ...splitDesc(p.description), alts: socket?.plugs || [] }];
  })).values()];
  return {
    flavor: data?.def?.flavorText || '',
    supers: role('supers'), trans: [...role('transcendence'), ...role('prism_grenade')],
    skills: [...role('class_abilities'), ...role('movement'), ...role('melee'), ...role('grenades')],
    aspects: role('aspects'), fragments: role('fragments'),
  };
}

function one(k) {
  const { $app, esc, img, chars, looks, TIER_COLORS } = k;
  let at = k.at;
  let mode = k.params.get('vista') === 'sottoclasse' ? 'kit' : 'gear';
  const address = () => history.replaceState(history.state, '', `${k.home}?c=${chars[at].id}${mode === 'kit' ? '&vista=sottoclasse' : ''}`);
  const slot = (it, cls = '') => `<a class="gd-slot gd-glass ${cls}" href="${k.rollLink(it)}" data-id="${it.instanceId}" ${it.tierType != null ? `style="--tier:${TIER_COLORS[it.tierType]}"` : ''}>
    <img src="${img(it.icon)}" alt="" loading="lazy"><span><b>${esc(it.name)}${gradeBadge(it.grade, esc)}</b><small>${esc([it.type, it.element].filter(Boolean).join(' · '))}</small></span></a>`;
  const tiles = () => chars.map((c, i) => `<button type="button" class="gd-tile" aria-pressed="${i === at}" data-i="${i}" style="--shot:url('${looks[i].shot}');--tc:${looks[i].el.c}">
    <b>${esc(c.className)}</b><small>◆ ${c.light} · ${esc(c.subclass?.name || '')}</small></button>`).join('');
  const board = (c) => {
    const total = c.stats.reduce((t, s) => t + s.value, 0);
    const side = `<aside class="gd-side">
        <section class="gd-mini gd-glass"><p class="gd-label">Statistiche <small>${total}</small></p>${statPanel(esc, c.stats)}</section>
        <p class="gd-label">Armatura</p>${c.armor.map(a => slot(a)).join('')}
      </aside>`;
    if (mode === 'kit') return `<div class="gd-kit" aria-live="polite"><p class="gd-demo">Carico la sottoclasse…</p></div>${side}`;
    return `<div class="gd-col is-left">
        <p class="gd-label">Sottoclasse</p>${c.subclass ? slot({ ...c.subclass, type: 'Aspetti e frammenti' }, 'is-sub') : ''}
        <p class="gd-label">Armi</p>${c.weapons.map(w => slot(w)).join('')}
        ${c.extras.length ? `<p class="gd-label">Spettro</p>${c.extras.map(x => slot(x)).join('')}` : ''}
      </div>
      <div class="gd-center">
        <div class="gd-sheet gd-glass" data-empty aria-live="polite"></div>
        <div class="gd-nameplate">
          <p class="gd-eyebrow">${esc(c.subclass?.name || '')}</p>
          <h1 class="gd-name">${esc(c.className)}</h1>
          <span class="gd-light">${c.light}</span>${meta(k, c)}
        </div>
      </div>
      ${side}`;
  };
  $app.innerHTML = `<article class="gd gd-one">
    <section class="gd-hero">${art(looks[at].shot, '42% 28%')}
      <header class="gd-top">
        <div class="gd-tiles" role="group" aria-label="Personaggi">${tiles()}</div>
        <p class="gd-account"><b>${esc(k.p.name || 'Il mio Guardiano')}</b>${k.p.demo ? 'Profilo di prova' : `${chars.length} personaggi`}</p>
      </header>
      <div class="gd-board${mode === 'kit' ? ' is-kit' : ''}">${board(chars[at])}</div>
    </section>
    <div class="gd-below">${flow(k, chars[at])}</div>
  </article>`;
  const root = $app.querySelector('.gd');
  paint(root, looks[at]);

  // The centre card answers whatever you point at: a piece of gear or a stat.
  let token = 0, leave;
  const sheet = () => root.querySelector('.gd-sheet');
  const open = (html) => { clearTimeout(leave); const s = sheet(); s.removeAttribute('data-empty'); s.innerHTML = html; };
  const close = () => {
    leave = setTimeout(() => {
      token++;
      root.querySelectorAll('.gd-one .is-on').forEach(x => x.classList.remove('is-on'));
      sheet().setAttribute('data-empty', '');
      swapArt(root, looks[at].shot);
    }, 280);
  };
  const showItem = async (el) => {
    const c = chars[at];
    const it = [c.subclass, ...c.weapons, ...c.armor, ...c.extras].find(x => x?.instanceId === el.dataset.id);
    if (!it) return;
    root.querySelectorAll('.gd-slot, [data-stat]').forEach(x => x.classList.toggle('is-on', x === el));
    const stats = (it.stats || []).filter(s => s.value > 0).slice(0, 6);
    open(`<p class="gd-eyebrow">${esc([it.type, it.power ? `◆ ${it.power}` : '', it.masterwork ? 'Capolavoro' : ''].filter(Boolean).join(' · '))}</p>
      <h4>${esc(it.name)}${gradeBadge(it.grade, esc)}</h4>${it.grade ? `<p>${esc(gradeWhy(it.grade))}</p>` : ''}
      <div class="gd-perks">${(it.perks || []).slice(0, 8).map(x => `<span class="gd-perk"><img src="${img(x.icon)}" alt="">${esc(x.name)}</span>`).join('') || (it.set ? `<span class="gd-perk">Set · ${esc(it.set.name)}</span>` : '')}</div>
      ${stats.length ? `<div class="gd-bars">${stats.map(s => `<span>${esc(s.name)}</span><i style="--p:${Math.min(100, s.value)}%"></i><b>${s.value}</b>`).join('')}</div>` : ''}`);
    const my = ++token;
    const d = await k.def(it.hash);
    if (my === token && root.isConnected && d?.screenshot) swapArt(root, img(d.screenshot));
  };
  const showStat = (g) => {
    const idx = Number(g.dataset.stat), s = chars[at].stats[idx], [base, more] = STAT_TEXT[s.name] || ['', ''];
    token++;
    root.querySelectorAll('.gd-slot').forEach(x => x.classList.remove('is-on'));
    root.querySelectorAll('[data-stat]').forEach(x => x.classList.toggle('is-on', Number(x.dataset.stat) === idx));
    open(`<p class="gd-eyebrow">Statistica</p><h4>${esc(s.name)} · ${s.value}<small style="color:#8b9bb0;font-size:15px"> / 200</small></h4>
      <div class="gd-scale" style="--p:${Math.min(100, s.value / 2)}%"><i></i></div>
      <p class="gd-readtext">${esc(base)}</p>
      <p class="gd-readtext">${esc(more)} ${s.value < 100 ? `Ti mancano ${100 - s.value} punti per arrivarci.` : s.value > 100 ? 'Il bonus è già attivo.' : 'Sei esattamente sulla soglia.'}</p>`);
    swapArt(root, looks[at].shot);
  };
  // ---- subclass mode ----
  // Stat rows show what the fragments add or take away; hovering one fragment singles out its own effect.
  const markDeltas = (deltas, hot) => {
    root.querySelectorAll('.gd-statrow').forEach(row => {
      const name = chars[at].stats[Number(row.dataset.stat)].name;
      const v = deltas.filter(d => d.stat === name).reduce((t, d) => t + d.v, 0);
      row.querySelector('em')?.remove();
      row.classList.toggle('is-hit', !!(hot && v));
      if (v) row.querySelector('span').insertAdjacentHTML('beforeend', ` <em class="gd-delta ${v > 0 ? 'is-up' : 'is-down'}">${v > 0 ? '+' : ''}${v}</em>`);
    });
  };
  const card = (p, cls = '') => `<button type="button" class="gd-kcard gd-glass ${cls}" data-h="${p.hash}">
    <img src="${img(p.icon)}" alt=""><span><b>${esc(p.name)}</b><small>${esc(p.type)}</small>
    ${cls.includes('is-wide') || cls.includes('is-super') ? `<p>${esc(p.text)}</p>` : ''}</span></button>`;
  const chip = (p) => `<button type="button" class="gd-frag" data-h="${p.hash}" title="${esc(p.text)}">
    <img src="${img(p.icon)}" alt=""><span><b>${esc(p.name.replace(/^Aspetto (della |del |dello |dell')/i, '').replace(/^./, ch => ch.toUpperCase()))}</b>
    ${p.deltas.map(d => `<em class="gd-delta ${d.v > 0 ? 'is-up' : 'is-down'}">${d.v > 0 ? '+' : ''}${d.v} ${esc(d.stat)}</em>`).join('')}</span></button>`;
  const fillKit = async () => {
    const c = chars[at], box = root.querySelector('.gd-kit');
    if (!box || !c.subclass) return;
    const data = await kitOf(k, c.subclass.hash);
    if (!box.isConnected) return;
    const kit = readKit(c.subclass, data);
    // An aspect's socket text is lore; what it does lives in its perk.
    await Promise.all(kit.aspects.map(async a => {
      const r = await k.api(`def/${k.ITEM_TBL}/${a.hash}`).catch(() => null);
      const d = r?.item?.perks?.find(x => x.description)?.description;
      if (d) a.text = splitDesc(d).text;
    }));
    if (!box.isConnected) return;
    const picks = [...kit.supers, ...kit.trans, ...kit.skills, ...kit.aspects, ...kit.fragments];
    box.innerHTML = `<div class="gd-kit-head">
        <button type="button" class="gd-back">← Equipaggiamento</button>
        <div><p class="gd-eyebrow">Sottoclasse · ${esc(c.className)}</p><h2 class="gd-kit-title">${esc(c.subclass.name)}</h2>
        ${kit.flavor ? `<p class="gd-kit-flavor">${esc(kit.flavor)}</p>` : ''}</div>
      </div>
      <div class="gd-kit-grid">
        <section class="gd-kit-super">
          <p class="gd-label">Super</p>${kit.supers.map(p => card(p, 'is-super')).join('')}
          ${kit.trans.length ? `<p class="gd-label">Trascendenza</p><div class="gd-krow">${kit.trans.map(p => card(p)).join('')}</div>` : ''}
        </section>
        <section class="gd-kit-main">
          <p class="gd-label">Abilità</p><div class="gd-krow is-4">${kit.skills.map(p => card(p)).join('')}</div>
          <p class="gd-label">Nature</p><div class="gd-krow is-2">${kit.aspects.map(p => card(p, 'is-wide')).join('')}</div>
          <p class="gd-label">Frammenti <small>${kit.fragments.length}</small></p><div class="gd-frags">${kit.fragments.map(chip).join('')}</div>
        </section>
      </div>
      <div class="gd-alts gd-glass" hidden></div>
      <div class="gd-kit-foot">
        <a class="gd-btn is-main" href="${k.builderLinkFor(c)}">Cambia nel builder →</a>
        <a class="gd-btn" href="${k.rollLink(c.subclass)}">Tutte le opzioni della sottoclasse</a>
        <span class="gd-demo">Clicca un pezzo per confrontarlo con le alternative.</span>
      </div>`;
    const all = kit.fragments.flatMap(f => f.deltas);
    markDeltas(all, false);
    box.querySelector('.gd-back').onclick = () => setMode('gear');
    const alts = box.querySelector('.gd-alts');
    let openHash = '';
    // What an option does. Aspects keep their effect in a perk (the socket text is lore), so fetch it once.
    const effects = new Map();
    const effectOf = async (a, isAspect) => {
      const key = String(a.hash);
      if (!effects.has(key)) effects.set(key, (async () => {
        const base = splitDesc(a.description);
        if (!isAspect) return base;
        const r = await k.api(`def/${k.ITEM_TBL}/${a.hash}`).catch(() => null);
        const d = r?.item?.perks?.find(x => x.description)?.description;
        return d ? splitDesc(d) : base;
      })());
      return effects.get(key);
    };
    const deltaTags = (ds) => ds.map(d => `<em class="gd-delta ${d.v > 0 ? 'is-up' : 'is-down'}">${d.v > 0 ? '+' : ''}${d.v} ${esc(d.stat)}</em>`).join('');
    const side = (tag, a, fx, worn) => `<div class="gd-cmp-side${worn ? ' is-worn' : ''}">
        <p class="gd-cmp-tag">${tag}</p>
        <div class="gd-cmp-name"><img src="${img(a.icon)}" alt=""><b>${esc(a.name)}</b></div>
        ${fx.deltas.length ? `<div class="gd-cmp-deltas">${deltaTags(fx.deltas)}</div>` : ''}
        <p>${esc(fx.text || 'Nessuna descrizione disponibile.')}</p></div>`;
    box.querySelectorAll('[data-h]').forEach(el => {
      const p = picks.find(x => String(x.hash) === el.dataset.h);
      el.addEventListener('pointerenter', () => { if (p.deltas.length) markDeltas(p.deltas, true); });
      el.addEventListener('pointerleave', () => markDeltas(all, false));
      // Click: the other options for this slot, with the worn one marked. Read-only; changing happens in the builder.
      el.addEventListener('click', () => {
        box.querySelectorAll('[data-h].is-open').forEach(x => x.classList.remove('is-open'));
        if (openHash === el.dataset.h) { openHash = ''; alts.hidden = true; return; }
        openHash = el.dataset.h;
        el.classList.add('is-open');
        const worn = new Set(picks.map(x => String(x.hash)));
        const isAspect = kit.aspects.includes(p), isFrag = kit.fragments.includes(p);
        alts.innerHTML = `<p class="gd-label">Alternative per ${esc(p.type || p.name)} <small>${p.alts.length}</small></p>
          <div class="gd-alt-list">${p.alts.map(a => `<button type="button" class="gd-alt${worn.has(String(a.hash)) ? ' is-worn' : ''}" data-a="${a.hash}">
            <img src="${img(a.icon)}" alt=""><b>${esc(a.name)}</b>${worn.has(String(a.hash)) ? '<small>In uso</small>' : ''}</button>`).join('')}</div>
          <div class="gd-cmp">
            ${side('In uso', p, p, true)}
            <span class="gd-cmp-arrow" aria-hidden="true">→</span>
            <div class="gd-cmp-slot"></div>
          </div>`;
        alts.hidden = false;
        const slot = alts.querySelector('.gd-cmp-slot');
        const pickAlt = async (b) => {
          const a = p.alts.find(x => String(x.hash) === b.dataset.a);
          alts.querySelectorAll('.gd-alt.is-on').forEach(x => x.classList.remove('is-on'));
          b.classList.add('is-on');
          slot.dataset.want = b.dataset.a;
          const fx = await effectOf(a, isAspect);
          if (slot.dataset.want !== b.dataset.a) return;
          const same = String(a.hash) === String(p.hash);
          slot.innerHTML = side(same ? 'In uso' : worn.has(String(a.hash)) ? 'Anche in uso' : 'Alternativa', a, fx, same);
          // Fragments: preview the stats as if this option replaced the worn one.
          // One already worn elsewhere can't be equipped twice, so it changes nothing.
          const swap = !worn.has(String(a.hash));
          if (isFrag) markDeltas(swap ? [...all.filter(d => !p.deltas.includes(d)), ...fx.deltas] : all, swap);
        };
        alts.querySelectorAll('.gd-alt').forEach(b => {
          b.addEventListener('pointerenter', () => pickAlt(b));
          b.addEventListener('focus', () => pickAlt(b));
        });
        alts.querySelector('.gd-alt-list').addEventListener('pointerleave', () => { if (isFrag) markDeltas(all, false); });
        // Start on the first option you are not wearing, so the comparison is never empty.
        const first = alts.querySelector('.gd-alt:not(.is-worn)') || alts.querySelector('.gd-alt');
        if (first) pickAlt(first);
        box.querySelector('.gd-kit-foot').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    });
  };
  const setMode = async (next) => {
    if (next === mode) return;
    mode = next;
    token++;
    address();
    const box = root.querySelector('.gd-board');
    box.classList.add('is-leaving');
    await wait(300);
    box.classList.toggle('is-kit', mode === 'kit');
    box.innerHTML = board(chars[at]);
    wire();
    box.classList.remove('is-leaving');
  };
  const onKey = (e) => {
    if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.key === 'Escape' && mode === 'kit') setMode('gear');
  };
  document.addEventListener('keydown', onKey);

  const wire = () => {
    root.querySelectorAll('.gd-slot').forEach(el => {
      el.addEventListener('pointerenter', () => showItem(el));
      el.addEventListener('focus', () => showItem(el));
      el.addEventListener('pointerleave', close);
      el.addEventListener('blur', close);
    });
    // The subclass opens in place instead of leaving for the database page.
    root.querySelector('.gd-slot.is-sub')?.addEventListener('click', (e) => { e.preventDefault(); setMode('kit'); });
    root.querySelectorAll('.gd-statrow').forEach(g => {
      g.addEventListener('pointerenter', () => showStat(g));
      g.addEventListener('focus', () => showStat(g));
      g.addEventListener('pointerleave', close);
      g.addEventListener('blur', close);
    });
    if (mode === 'kit') fillKit();
  };
  wire();

  // Switching class rebuilds the board and the flow below, under the new character's light.
  root.querySelector('.gd-tiles').addEventListener('click', async (e) => {
    const t = e.target.closest('.gd-tile');
    const i = Number(t?.dataset.i);
    if (!t || i === at) return;
    at = i;
    token++;
    address();
    root.querySelectorAll('.gd-tile').forEach(x => x.setAttribute('aria-pressed', String(Number(x.dataset.i) === i)));
    paint(root, looks[i]);
    swapArt(root, looks[i].shot);
    const box = root.querySelector('.gd-board');
    box.classList.add('is-leaving');
    await wait(320);
    box.innerHTML = board(chars[i]);
    root.querySelector('.gd-below').innerHTML = flow(k, chars[i]);
    wire();
    box.classList.remove('is-leaving');
  });
}
